import archive from "../data/pre-career-stats.json";
import priorFarm from "../data/affiliate-service.json";
import {nhlBreakdown} from "./nhlTerms";
import leagueArchive from "../data/club-archive-nhl.json";
import {keepsPayrollFloor, fitsPlan, readyForCall} from "./payrollPlan";
import type { Game, Player, Team } from "./types";
import { autoLines, rankTeams } from "./database";
import { salaryTotal,committedNextSeason,nextSeasonCost } from "./contracts";
import { capCharge } from "./cap";
import { dateForRound, defaultCalendarDate } from "./seasonCalendar";
import { reserveMove, completeMove } from "./roster";
import { signingAge,nextCap } from "./dealRules";
import { buyOut,buyoutDate,quoteBuyout,detachPlayer, unitOf } from "./buyouts";
import { tx } from "./text";
import {recordWaiverBreach} from "./playerRequests";

export interface WireEntry {
  buyout?:true;
  player:string; owner:string; recall?:string; opened:string; deadline:string;
  claims:string[]; order:string[];
}
export interface Clearance {
  games:number; days:number; checked:string;
  emergencyGames?:number; emergencyStart?:number;
}
const records:Record<string,(string|number|null)[][]>=archive;
const farmArchive=priorFarm as unknown as Record<string,[string,string,[number,number][]]>;
const dateAfter=(d:string,n:number)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10);
export const wireDate=(g:Game)=>!g.competition&&g.phase==="offseason"?buyoutDate(g):
  g.calendar?.date??(g.round?dateForRound(g).toISOString().slice(0,10):defaultCalendarDate(g));

// CBA 13.4. Where the first SPC isn't published, use the earliest recorded
// professional season, never a later renewal date as a new exemption.
export function proRecord(g:Game,p:Player) {
  const ageNow=signingAge(p,g.year);
  const rows=p.externalId?records[p.externalId]??[]:[];
  let first=p.firstProYear??p.firstPaidSeason??g.year;
  const seasons=new Map<number,number>();
  const pro=new Map<number,number>();
  for(const [year,league,,,gp] of rows){
    if(Number(year)>=2026||!Number(gp)||!["AHL","NHL","ECHL"].includes(String(league)))continue;
    first=Math.min(first,Number(year));
    pro.set(Number(year),(pro.get(Number(year))??0)+Number(gp));
    if(league==="NHL")seasons.set(Number(year),(seasons.get(Number(year))??0)+Number(gp));
  }
  const prior=farmArchive[p.id];
  if(prior&&prior[0]===p.name&&prior[1]===p.birthDate&&!rows.length)
    for(const [year,gp] of prior[2]){
      if(gp>0){first=Math.min(first,year);pro.set(year,gp)}
    }
  for(const h of p.history)if(h.year>=2026&&h.stats.gp){
    first=Math.min(first,h.year);
    seasons.set(h.year,(seasons.get(h.year)??0)+h.stats.gp);
  }
  if(p.stats.gp)seasons.set(g.year,(seasons.get(g.year)??0)+p.stats.gp);
  for(const [year,gp] of seasons)if(year>=2026)pro.set(year,gp);
  for(const [y,n] of Object.entries(p.affiliateGames??{})){
    const year=Number(y);
    if(n){first=Math.min(first,year);pro.set(year,(pro.get(year)??0)+n)}
  }
  if(!p.firstProYear&&!p.firstPaidSeason&&first===g.year&&p.contractSource!=="generated")
    first=Math.min(first,2026-Math.max(0,Math.min(3,ageNow-(g.year-2026)-21)));
  const age=Math.max(18,ageNow-(g.year-first));
  return {first,age,seasons,pro,games:[...seasons.values()].reduce((s,x)=>s+x,0)};
}
// The affiliated team has a 72-game season. Dress 12F/6D and a rotating
// starter. Do not book a professional appearance for an injured scratch, a
// CHL prospect or an AHL-only contract. NHL games are counted separately.
export function affiliateRound(g:Game){
  if(g.competition||g.phase!=="regular")return;
  const rounds=1+g.schedule.at(-1)!.round;
  const game=Math.floor((g.round+1)*72/rounds);
  if(game===Math.floor(g.round*72/rounds))return;
  for(const t of g.teams){
    const used={F:0,D:0,G:0};
    const score=(p:Player)=>p.ovr-(p.affiliateGames?.[g.year]??0)*(p.pos==="G"?.6:.08);
    const order=(t.farm??[]).filter(p=>!p.injury&&p.years>0&&!p.loan).sort((a,b)=>score(b)-score(a));
    for(const p of order){
      const u=unitOf(p);
      if(++used[u]>{G:1,D:6,F:12}[u]||p.contractType==="AHL")continue;
      const games=p.affiliateGames??={};
      games[g.year]=Math.min(72,(games[g.year]??0)+1);
    }
  }
}
const skaters=[[5,160],[4,160],[3,160],[3,80],[3,70],[3,60],[2,60],[1,Infinity]];
const goalies=[[6,80],[5,80],[4,80],[4,60],[4,60],[3,60],[2,60],[1,Infinity]];
export function needsWaivers(g:Game,p:Player,date=wireDate(g)){
  if(g.competition||g.phase!=="regular"||p.contractType==="AHL"||
      date<dateAfter(dateForRound(g,0).toISOString().slice(0,10),-12))return false;
  const {first,age:estimate,seasons,games}=proRecord(g,p);
  const age=nhlBreakdown(p,g.year)?.waiverAge??estimate;
  const goalie=p.pos==="G";
  const [length,limit]=(goalie?goalies:skaters)[Math.min(7,age-18)];
  let end=first+length;
  if(age<20)for(const [year,gp] of seasons)
    if(gp>=11)end=Math.min(end,year+(goalie?4:3));
  if(g.year<end&&games<limit)return false;
  const c=p.clearance;
  if(!c)return true;
  const current=c.emergencyStart===undefined?0:Math.max(0,games-c.emergencyStart);
  return games-c.games-current>=10||c.days>=30||(c.emergencyGames??0)+current>=10;
}

// CBA 13.5: time on an emergency recall is a separate, cumulative
// ten-game allowance. Never spend the same game against both thresholds.
export function emergencyRecall(g:Game,p:Player,date:string){
  if(g.competition)return;
  p.league="NHL";
  if(!p.clearance&&!needsWaivers(g,p,date))return;
  const games=proRecord(g,p).games;
  const c=p.clearance??={games,days:0,checked:date};
  c.emergencyStart??=games;
  c.checked=date;
}
export function endEmergency(g:Game,p:Player,date:string){
  const c=p.clearance;
  if(!c||c.emergencyStart===undefined)return;
  const played=Math.max(0,proRecord(g,p).games-c.emergencyStart);
  c.emergencyGames=(c.emergencyGames??0)+played;
  c.games+=played;
  c.checked=date;
  delete c.emergencyStart;
}

function priority(g:Game,date:string){
  const prior=date<g.year+"-11-01"?(g.history.find(h=>h.year===g.year-1)?.clubs??leagueArchive.find(h=>h.y===g.year-1)?.clubs):undefined;
  const score=(t:Team)=>prior?.find(c=>c.code===t.id)??t.record;
  return g.teams.slice().sort((a,b)=>{
    const x=score(a),y=score(b);
    return x.pts/Math.max(1,x.gp)-y.pts/Math.max(1,y.gp)||x.w-y.w||a.id.localeCompare(b.id);
  }).map(t=>t.id);
}
function report(g:Game,message:string){
  (g.transactions??=[]).push({year:g.year,round:g.round,message});
  g.news.unshift(message);
}
export function listWaiver(g:Game,team:Team,p:Player,recall?:Player,date=wireDate(g)){
  const issue=reserveMove(g,team,p,recall).issue;
  if(issue||!needsWaivers(g,p,date))throw Error(issue||tx(g,"Отказы не требуются","Waivers not required"));
  const entry:WireEntry={owner:team.id,player:p.id,opened:date,deadline:dateAfter(date,1),order:priority(g,date),claims:[],recall:recall?.id};
  (g.waivers??=[]).push(entry);
  if(team.id===g.user)recordWaiverBreach(g,p);
  report(g,team.id+" · "+p.name+" · "+tx(g,"Драфт отказов до ","On waivers until ")+entry.deadline);
  return entry;
}

export function requestBuyout(g:Game,id:string){
  const t=g.teams.find(t=>t.id===g.user)!;
  const p=t.players.find(q=>q.id===id)??t.farm?.find(q=>q.id===id);
  if(!p)throw Error(tx(g,"Игрок недоступен","Player unavailable"));
  const q=quoteBuyout(g,t,p);
  if(q.reason)throw Error(q.reason);
  if(!q.unconditional){buyOut(g,id);return}
  const opened=buyoutDate(g);
  const w:WireEntry={owner:t.id,player:id,opened,deadline:dateAfter(opened,1),order:priority(g,opened),claims:[],buyout:true};
  (g.waivers??=[]).push(w);
  report(g,t.id+" · "+p.name+" · "+tx(g,"Безусловные отказы до ","Unconditional waivers through ")+w.deadline);
}
export function closeBuyoutDay(g:Game){
  if(g.competition||g.phase!=="offseason"||!g.waivers?.some(w=>w.buyout))return;
  const date=dateAfter(buyoutDate(g),1);
  processWaivers(g,date);
  g.buyoutDate=date;
}
export function waiverPlayer(g:Game,w:WireEntry){
  const t=g.teams.find(t=>t.id===w.owner);
  return t?.players.find(p=>p.id===w.player)??(w.buyout?t?.farm?.find(p=>p.id===w.player):undefined);
}
export function claimBlock(g:Game,w:WireEntry,club:string,reserve=true){
  const t=g.teams.find(t=>t.id===club),p=waiverPlayer(g,w);
  if(!t||!p||g.competition||club===w.owner||!g.waivers?.includes(w)||p.injury>0)
    return tx(g,"Игрок недоступен","Player unavailable");
  const held=reserve?g.waivers.filter(x=>x!==w&&x.claims.includes(club)).map(x=>waiverPlayer(g,x)).filter((q):q is Player=>!!q):[];
  if(t.players.length+held.length>=30)return tx(g,"Состав заполнен","Roster full");
  const cost=w.buyout?committedNextSeason(g,t):salaryTotal(t);
  const charge=(q:Player)=>w.buyout?nextSeasonCost(g,q):capCharge(q);
  if(cost+charge(p)+held.reduce((n,q)=>n+charge(q),0)>(w.buyout?nextCap(g):g.rules.cap)+1e-8)
    return tx(g,"Недостаточно места под потолком","Not enough cap space");
  return "";
}
export function claimWaiver(g:Game,player:string){
  const w=g.waivers?.find(x=>x.player===player);
  if(!w||w.deadline<=wireDate(g)||w.claims.includes(g.user))throw Error(tx(g,"Заявка недоступна","Claim unavailable"));
  const issue=claimBlock(g,w,g.user);
  if(issue)throw Error(issue);
  w.claims.push(g.user);
}
function interested(p:Player,t:Team){
  const pos=unitOf(p);
  const group=t.players.filter(q=>q.injury<=0&&unitOf(q)===pos).sort((a,b)=>b.ovr-a.ovr);
  const n={G:2,F:12,D:6}[pos];
  const depth=group[n-1]?.ovr??56;
  return group.length<=n+2 && p.ovr>=depth+2+Math.min(6,p.salary*.7) && (p.age<33||p.ovr>=depth+5);
}
export function waiverAlert(g:Game){
  if(!g.waiverWatch||g.waiverWatch==="off")return false;
  const team=g.teams.find(t=>t.id===g.user);
  return !!team&&g.waivers?.some(w=>{
    if(w.owner===g.user||w.opened!==wireDate(g)||w.claims.includes(g.user))return false;
    const p=waiverPlayer(g,w);
    return !!p&&(g.waiverWatch==="all"||(!claimBlock(g,w,g.user)&&interested(p,team)));
  });
}
function resolve(g:Game,w:WireEntry,date:string){
  const team=g.teams.find(t=>t.id===w.owner)!;
  const p=waiverPlayer(g,w);
  g.waivers=g.waivers!.filter(x=>x!==w);
  if(!p)return;
  const exit=w.buyout?quoteBuyout(g,team,p):undefined;
  const recall=exit?.replacement??team.farm?.find(q=>q.id===w.recall);
  if(exit?exit.reason:((w.recall&&!recall)||reserveMove(g,team,p,recall).issue||!keepsPayrollFloor(g,team,[p],recall?[recall]:[]))){
    report(g,p.name+" · "+tx(g,"Перевод отменён, состав изменился","Assignment cancelled after a roster change"));
    return;
  }
  g.waivers.push(w);
  const buyer=w.order.map(id=>g.teams.find(t=>t.id===id)!).find(t=>t&&t!==team&&
    (w.claims.includes(t.id)||(t.id!==g.user&&interested(p,t)&&fitsPlan(g,t,[...t.players,p])))&&!claimBlock(g,w,t.id,false));
  g.waivers=g.waivers.filter(x=>x!==w);
  if(buyer){
    delete p.clearance;
    detachPlayer(g,team,p,recall);
    if(recall?.clearance)recall.clearance.checked=date;
    const numbers=new Set([...buyer.players,...buyer.farm??[]].map(q=>q.number));
    if(numbers.has(p.number))p.number=Array.from({length:98},(_,i)=>i+1).find(n=>!numbers.has(n))??p.number;
    p.currentClub=buyer.id;p.league="NHL";
    buyer.players.push(p);autoLines(buyer);rankTeams(g);
    report(g,p.name+" · "+team.id+" → "+buyer.id+" · "+tx(g,"Забран с драфта отказов","Claimed on waivers"));
  }else if(w.buyout){
    buyOut(g,p.id,team.id,w.deadline);
  }else{
    p.clearance={games:proRecord(g,p).games,days:0,checked:date};
    completeMove(g,team,p,recall);
  }
}

export function processWaivers(g:Game,date:string,finish=false){
  if(g.competition)return;
  for(const w of [...g.waivers??[]])if(finish||w.deadline<=date)resolve(g,w,date);
  if(finish||g.phase!=="regular"||g.wireChecked===date)return;
  g.wireChecked=date;
  for(const t of g.teams)for(const p of t.players){
    const c=p.clearance;
    if(!c||date<=c.checked)continue;
    if(c.emergencyStart===undefined)c.days+=Math.round((Date.parse(date)-Date.parse(c.checked))/86400000);
    c.checked=date;
    if(c.days>=30)delete p.clearance;
  }
  if(date<dateAfter(dateForRound(g,0).toISOString().slice(0,10),-12))return;
  // Rotate through the league. Give the user a full day to react.
  const day=Math.trunc(Date.parse(date)/86400000);
  const team=g.teams[day%g.teams.length];
  if(team.id===g.user||team.players.length<21||g.waivers?.some(w=>w.owner===team.id))return;
  const out=team.players.filter(p=>p.age>=23&&!p.extension&&!p.roleCommitment&&p.id!==team.captainId&&!team.alternateCaptainIds?.includes(p.id)&&
    p.injury<=0&&p.ovr<73&&needsWaivers(g,p,date)).sort((a,b)=>a.ovr-b.ovr||b.salary-a.salary);
  for(const p of out){
    if(g.coverLog?.some(x=>!x.returned&&x.player===p.id))continue;
    // A prospect who has passed an incumbent can win his job even on a
    // short roster. Reserve both legs until the waiver period has ended.
    const recall=team.farm?.filter(q=>unitOf(q)===unitOf(p)&&readyForCall(g,q)&&
      q.ovr>=p.ovr+2&&(!q.clearance||q.clearance.checked<dateAfter(date,-10)))
      .sort((a,b)=>b.ovr-a.ovr||a.salary-b.salary).find(q=>!reserveMove(g,team,p,q).issue&&
        keepsPayrollFloor(g,team,[p],[q])&&fitsPlan(g,team,team.players.map(x=>x===p?q:x)));
    if(recall){listWaiver(g,team,p,recall,date);break}
    if(team.players.length<24||reserveMove(g,team,p).issue||!keepsPayrollFloor(g,team,[p],[]))continue;
    if(team.players.length>24||salaryTotal(team)>g.rules.cap*.942){
      listWaiver(g,team,p,undefined,date);break;
    }
  }
}
