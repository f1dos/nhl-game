import {capCharge} from "./cap";
import {readyForCall} from "./payrollPlan";
import { autoLines, rankTeams } from "./database";
import { reserveMove } from "./roster";
import { needsWaivers, emergencyRecall, endEmergency, listWaiver } from "./waivers";
import { eligibleLineup } from "./registration";
import { baseOverall } from "./potential";
import { juniorRestriction } from "./dealRules";
import { tx } from "./text";
import type { Game, Player, Team } from "./types";

export type CoverSpell = {
  team: string; year: number; date: string;
  player: string; name: string; pos: Player["pos"];
  forId: string; forName: string;
  returned?: string;
  sentDown?: string;
};
const group = (p: Player) => p.pos==="D" || p.pos==="G" ? p.pos : "F";
const places = {G:2,D:6,F:12};
const available = (p: Player) => !p.injury;
const value = (p:Player) => baseOverall(p) - p.fatigue*.07;

// Matchday licence checks can replace an import with another local skater.
// Never spend cap space on a call-up who would be ineligible to dress.
function canDress(g:Game, t:Team, p:Player) {
  if (reserveMove(g,t,undefined,p).issue) return false;
  if (!t.competition) return !juniorRestriction(p,g.year);
  const draft={...t,players:[...t.players,p],farm:t.farm?.filter(x=>x!==p),tactics:{...t.tactics}};
  autoLines(draft);
  return eligibleLineup(draft,g.year).players.includes(p);
}

// A club at the cap can exchange an unused healthy scratch for a call-up.
// Protect starters and paid commitments; approve both transactions first.
function clearSpot(g:Game,t:Team,options:Player[]){
  if(!options.length)return;
  const protectedIds=new Set([t.captainId,...(t.alternateCaptainIds??[]),
    ...(g.coverLog??[]).filter(s=>!s.returned&&s.team===t.id).map(s=>s.player)]);
  const spares=t.players.filter(p=>!protectedIds.has(p.id)&&!p.extension&&!p.roleCommitment&&
    baseOverall(p)<76&&readyForCall(g,p)&&!p.loan&&!needsWaivers(g,p)&&!reserveMove(g,t,p).issue&&
    t.players.filter(x=>x!==p&&group(x)===group(p)&&available(x)&&x.ovr>=p.ovr).length>=places[group(p)])
    .sort((a,b)=>a.ovr-b.ovr||b.salary-a.salary);
  for(const spare of spares){
    const proposal={...t,players:t.players.filter(p=>p!==spare)};
    const pick=options.find(p=>canDress(g,proposal,p));
    if(pick)return {spare,pick};
  }
}


// A third simultaneous injury can leave only cents under the cap. A cheaper
// reserve can take over an earlier recall, but only if both lineups are legal.
function reassignCover(g:Game,t:Team,active:CoverSpell[],choices:Player[],date:string) {
  if(g.competition || !choices.length || t.players.length>=30)return;
  let best:{old:CoverSpell;out:Player;incoming:Player;pick:Player;score:number}|undefined;
  for(const old of active){
    if(old.returned)continue;
    const out=t.players.find(p=>p.id===old.player);
    if(!out||!readyForCall(g,out)||needsWaivers(g,out,date)||out.roleCommitment||out.extension||out.id===t.captainId||
      t.alternateCaptainIds?.includes(out.id))continue;
    for(const incoming of t.farm??[]){
      if(group(incoming)!==group(out)||!readyForCall(g,incoming)||capCharge(incoming)>=capCharge(out)||
        reserveMove(g,t,out,incoming).issue)continue;
      const proposal={...t,players:t.players.map(p=>p===out?incoming:p),farm:t.farm!.filter(p=>p!==incoming)};
      const pick=choices.find(p=>p!==incoming&&canDress(g,proposal,p));
      if(!pick)continue;
      const score=value(pick)+value(incoming)-value(out);
      if(!best||best.score<score)best={old,out,incoming,pick,score};
    }
  }
  if(!best)return;
  const {old,out,incoming,pick}=best;
  endEmergency(g,out,date);
  out.league="AHL";
  emergencyRecall(g,incoming,date);
  t.players=t.players.map(p=>p===out?incoming:p);
  t.farm=t.farm!.map(p=>p===incoming?out:p);
  old.returned=date;
  const entry:CoverSpell={...old,date,player:incoming.id,name:incoming.name,pos:incoming.pos,returned:undefined};
  (g.coverLog??=[]).unshift(entry);
  active.push(entry);
  return pick;
}

// One loan-free, paid reserve per missing position. Keep the injured
// player on the books and track temporary replacements by actual identity.
export function arrangeCover(g:Game,date:string,finish=false) {
  if (g.phase==="offseason" && !finish) return;
  const open=new Map<string,CoverSpell[]>();
  for (const entry of g.coverLog??[]) {
    if (entry.returned || entry.year!==g.year) continue;
    if (!open.has(entry.team)) open.set(entry.team,[]);
    open.get(entry.team)!.push(entry);
  }
  let changed=false;
  for (const t of g.teams) {
    const active=open.get(t.id)??[];
    const managed=t.id===g.user, allowCalls=!managed||g.injuryCoverClub===t.id;
    if(!allowCalls&&!active.length)continue;
    const injured=t.players.filter(p=>p.injury>0);
    if (!active.length && (finish || !injured.length)) continue;
    let moved=false;
    for (const entry of active) {
      const replacement=t.players.find(p=>p.id===entry.player);
      if (!replacement || replacement.loan) { entry.returned=date; continue; }
      if (!finish && replacement.injury) continue;
      const unit=group(replacement);
      // A second injury can keep the same player up. Do not recall and
      // return the same player on each injury/recovery tick.
      const needed=t.players.filter(p=>p!==replacement&&group(p)===unit&&available(p)).length<places[unit];
      if (!finish && needed && !replacement.injury && injured.some(p=>group(p)===unit)) continue;
      if (replacement.id===t.captainId || t.alternateCaptainIds?.includes(replacement.id) ||
          reserveMove(g,t,replacement).issue) {
        if(finish){endEmergency(g,replacement,date);entry.returned=date}
        continue;
      }
      endEmergency(g,replacement,date);
      if(needsWaivers(g,replacement,date)){
        if(!managed)listWaiver(g,t,replacement,undefined,date);
        else g.news.unshift(replacement.name+" · "+tx(g,"Для возврата в АХЛ нужен драфт отказов. Решение за вами.","Waivers required for reassignment. Player stays up pending your decision."));
        entry.returned=date;
        continue;
      }
      if(managed)g.news.unshift(replacement.name+" · "+tx(g,"Временный вызов завершён","Injury cover ended"));
      if(!g.competition)replacement.league="AHL";
      t.players=t.players.filter(p=>p!==replacement);
      (t.farm??=[]).push(replacement);
      const spare=entry.sentDown && t.farm.find(p=>p.id===entry.sentDown);
      if(spare && readyForCall(g,spare) && canDress(g,t,spare)){
        if(!g.competition)spare.league="NHL";
        if(spare.clearance)spare.clearance.checked=date;
        t.farm=t.farm.filter(p=>p!==spare);
        t.players.push(spare);
      }
      entry.returned=date;
      moved=true;
    }
    const competing=g.phase!=="playoffs" || g.bracket[g.playoffRound]?.some(s=>
      s.winner?s.winner===t.id:s.a===t.id||s.b===t.id);
    if (allowCalls && !finish && competing && t.farm?.length) {
      for (const unit of ["G","D","F"] as const) {
        let missing=places[unit]-t.players.filter(p=>group(p)===unit&&available(p)).length;
        if (missing<=0) continue;
        const gaps=injured.filter(p=>group(p)===unit && p.injury>=2 &&
          !active.some(e=>!e.returned && e.forId===p.id)).sort((a,b)=>b.injury-a.injury||b.ovr-a.ovr);
        for (const absent of gaps) {
          if (missing<=0) break;
          const priority=(p:Player)=>value(p)+(p.pos===absent.pos?2:0);
          const choices:Player[]=t.farm.filter(p=>group(p)===unit && p.years>0 && !p.loan && !p.injury && p.contractType!=="AHL")
            .sort((a,b)=>priority(b)-priority(a)||a.id.localeCompare(b.id));
          const direct=choices.find(p=>canDress(g,t,p));
          const swap=direct||managed?undefined:clearSpot(g,t,choices);
          const pick=direct??swap?.pick??(managed?undefined:reassignCover(g,t,active,choices,date));
          if(!pick)continue;
          t.farm=t.farm.filter(p=>p!==pick);
          if(swap){
            if(!g.competition)swap.spare.league="AHL";
            t.players=t.players.filter(p=>p!==swap.spare);
            t.farm.push(swap.spare);
          }
          emergencyRecall(g,pick,date);
          t.players.push(pick);
          if(managed)g.news.unshift(pick.name+" · "+tx(g,"Временная замена","Injury cover")+" · "+absent.name);
          const spell:CoverSpell={year:g.year,date,team:t.id,player:pick.id,name:pick.name,pos:pick.pos,
            forId:absent.id,forName:absent.name,sentDown:swap?.spare.id};
          (g.coverLog??=[]).unshift(spell);
          active.push(spell);
          moved=true;
          missing--;
        }
      }
    }
    if(moved){ autoLines(t); changed=true; }
    else if(active.length) {
      const lineup=new Set([...t.lines.flat(),...t.defense.flat(),t.goalie]);
      const missing=t.players.some(p=>!p.injury && !lineup.has(p.id) &&
        active.some(e=>e.forId===p.id && lineup.has(e.player)) &&
        t.players.some(other=>lineup.has(other.id)&&group(p)===group(other)&&(other.injury||other.ovr<p.ovr)));
      if(missing)autoLines(t);
    }
  }
  if(changed) rankTeams(g);
  if(g.coverLog && g.coverLog.length>128)g.coverLog=g.coverLog.filter((s,i)=>i<128 || !s.returned);
}
