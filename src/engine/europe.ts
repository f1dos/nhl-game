const eligibleLeague=(id:LeagueId)=>leagueIds.includes(id as typeof leagueIds[number]);
import {newSpengler,validateSpengler,type Spengler} from "./spengler";
import type {Game,Result,Team} from "./types";
import {worldClub,worldClubs,visitingClub,openingClubOverall} from "./worldDatabase";
import {teamOverall} from "./ratings";
import {firstDivisionIds,isSecondDivision,leagues,type LeagueId} from "./worldRules";
import {independentIds} from "./expandedRules";
export const leagueIds=[...firstDivisionIds,...independentIds];
const entrants=(id?:LeagueId)=>leagueIds.filter(l=>id==="HUN"||id==="ROU"?l!=="ERSTE":l!=="HUN"&&l!=="ROU");
// Cup rounds use the same timeline regardless of the number of domestic matchdays.
// Even the shortest seasons must have room for the final before their own playoffs.
export function cupRound(g:Game,round:number){
  const last=g.competition==="ROU"?25:g.schedule.at(-1)!.round;
  return Math.max(1,Math.ceil(round*Math.min(44,last)/44));
}
import {stableHash} from "./potential";
import {RNG} from "./random";
import {simulateMatch} from "./match";
import {recordGate} from "./clubOperations";
import {dateForRound} from "./seasonCalendar";
import {logGoalieUse} from "./creaseRotation";

export type CupId="chl"|"ihl";
export type CupStage=0|1|2|3|4;
export interface EuropeanGame {
  round:number; // Window between domestic rounds round - 1 and round
  stage:CupStage;
  leg:0|1|2;
  home:string;
  away:string;
  goals?:[number,number];
  ot?:boolean;
  so?:boolean;
  shots?:[number,number];
  // Only for the active club, only until the next domestic round.
  usage?:{club:string;minutes:Record<string,number>;starter?:string};
  loadSettled?:boolean;
}
export function cupDate(g:Game,round:number){
  const slot=cupRound(g,round);
  const prev=dateForRound(g,slot-1).getTime(),next=dateForRound(g,slot).getTime();
  // Play on a free night after the previous league round, before any break.
  return new Date(prev+Math.min(2,Math.max(1,Math.floor((next-prev)/172800000)))*86400000).toISOString().slice(0,10);
}
interface Competition {
  id:CupId;
  field:string[];
  games:EuropeanGame[];
  champion?:string;
}
export interface EuropeanSeason {
  spengler?:Spengler;
  year:number;
  seed:number;
  chl:Competition;
  ihl:Competition;
  past:{year:number;chl:string;ihl:string}[];
}
export const cupTitle=(id:CupId,ru:boolean)=>id==="chl"?
  ru?"Лига чемпионов":"Champions Hockey League":ru?"Международная лига":"International League";
export const stageName=(s:CupStage,ru:boolean)=>(ru?
  ["Общий этап","1/8 финала","Четвертьфинал","Полуфинал","Финал"]:
  ["League phase","Round of 16","Quarterfinal","Semifinal","Final"])[s];

// The game's eleven associations share the 24 places. These slots and the
// second competition are game rules, separate from real CHL invitations.
// 2026/27 qualifiers announced by CHL, 13 May 2026. A fourth Swedish
// place belongs to the reigning champion, not to the league in perpetuity.
export const slots:Record<typeof leagueIds[number],number>={KHL:0,SHL:3,LIIGA:3,ELH:3,NL:3,DEL:3,ICE:3,SVK:1,EIHL:0,METAL:1,NED:0,NOR:1,FRA:1,POL:1,ERSTE:0,HUN:0,ROU:0,BELR:0,KAZ:0,OHLV:0};
export const openingChampionsLeague=["FHC","SAI","VLA","RBK","G99","KAC","RBS","PAR","PLZ","LIB","TAP","KOO","FSA","EBB","KEC","MAN","FRG","HCD","GSH","HER","BOR","STS","TYH","NIT"];
const league=(id:string):typeof leagueIds[number]=>{
  const l=worldClub(id)!.league;
  let domestic:LeagueId=l;
  while(isSecondDivision(domestic))domestic=leagues[domestic].parent;
  return domestic as typeof leagueIds[number];
};
const form=(id:string)=>{
  const [gp,gf,ga]=worldClub(id)!.sample;
  return (gf-ga)/(gp+12);
};
// Use the very same unit for domestic and visiting clubs in every draw
// and off-screen match. A domestic goal differential is not a cross-league OVR.
function cupOverall(g:Game,id:string){
  const active=g.teams.find(t=>t.id===id);
  return active?teamOverall(active):openingClubOverall(id);
}
function shuffle<T>(xs:T[],r:RNG){
  for(let i=xs.length-1;i>0;i--){
    const j=r.int(0,i);
    [xs[i],xs[j]]=[xs[j],xs[i]];
  }
  return xs;
}
function drawCup(id:CupId,field:string[],r:RNG):Competition{
  const games:EuropeanGame[]=[];
  const book=(round:number,home:string,away:string)=>games.push({round,stage:0,leg:0,home,away});
  if(id==="chl"){
    // Two opponents from each other pot. Rotate pairings so each
    // opponent is unique, with no domestic rematches in the league phase.
    const pots=Array.from({length:4},(_,i)=>field.slice(i*6,i*6+6));
    const days=[[[0,1],[2,3]],[[0,2],[1,3]],[[0,3],[1,2]]];
    days.forEach((pairs,d)=>pairs.forEach(([a,b])=>{
      const home=pots[a],away=pots[b];
      function matching(previous:string[]=[]){
        const plan:string[]=[];
        const solve=(i:number):boolean=>{
          if(i===6)return true;
          for(const opponent of shuffle([...away],r)){
            if(opponent===previous[i]||league(opponent)===league(home[i])||plan.includes(opponent))continue;
            plan.push(opponent);
            if(solve(i+1))return true;
            plan.pop();
          }
          return false;
        };
        if(!solve(0))throw Error("Invalid European draw");
        return plan;
      }
      const one=matching(),two=matching(one);
      for(let i=0;i<6;i++){
        book(1+6*d,home[i],one[i]);
        book(4+6*d,two[i],home[i]);
      }
    }));
  }else{
    // All remaining clubs, including the lowest seeds. Build a ring so
    // that the three next and previous neighbours are foreign opponents.
    const buckets=new Map(leagueIds.map(l=>[l,shuffle(field.filter(c=>league(c)===l),r)]));
    let ring:string[]=[];
    for(let trial=0;trial<100;trial++){
      const left=new Map([...buckets].map(([l,ids])=>[l,ids.slice()]));
      ring=[];
      for(let i=0;i<field.length;i++){
        const allowed=leagueIds.filter(l=>left.get(l)!.length && !ring.slice(-3).some(c=>league(c)===l)
          && !ring.slice(0,Math.max(0,i+4-field.length)).some(c=>league(c)===l));
        if(!allowed.length)break;
        const best=shuffle(allowed,r).sort((a,b)=>left.get(b)!.length-left.get(a)!.length)[0];
        ring.push(left.get(best)!.pop()!);
      }
      if(ring.length===field.length)break;
    }
    if(ring.length!==field.length)throw Error("Invalid International League draw");
    // An odd cycle leaves a spare tie. Put those on day seven, with
    // a different first club per offset to avoid double bookings.
    for(let offset=1;offset<=3;offset++){
      const visited=new Set<number>(),n=ring.length;
      for(let first=offset*8;visited.size<n;first++){
        let at=first%n,i=0;
        while(!visited.has(at)){
          visited.add(at);
          const next=(at+offset)%n;
          const day=visited.has(next)&&i%2===0?6:(offset-1)*2+i%2;
          book(1+3*day,ring[at],ring[next]);
          at=next;i++;
        }
      }
    }
    games.sort((a,b)=>a.round-b.round);
  }
  return {id,games,field};
}
export function europeSeason(g:Game,domestic?:string[]){
  if(!g.competition || !eligibleLeague(g.competition) || g.europe?.year===g.year)return;
  const old=g.europe;
  const past=old?.past.slice(-19)??[];
  if(old?.chl.champion && old.ihl.champion)
    past.push({year:old.year,chl:old.chl.champion,ihl:old.ihl.champion});
  const seed=stableHash([g.marketSeed??g.seed,g.year,"europe"].join("/"));
  const r=new RNG(seed),top:string[]=[],rest:string[]=[];
  const holder=old?.chl.champion;
  for(const l of entrants(g.competition)){
    const rank=l===g.competition && (domestic||g.pyramid) ? domestic??g.teams.map(t=>t.id) :
      worldClubs.filter(c=>c.league===l).map(c=>({id:c.id,score:form(c.id)+(g.year===2026?0:r.next()*.87)}))
        .sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)).map(c=>c.id);
    const seeded=g.year===2026?rank.filter(id=>openingChampionsLeague.includes(id)):
      [...rank.filter(id=>id===holder),...rank.filter(id=>id!==holder).slice(0,slots[l])];
    top.push(...seeded);
    rest.push(...rank.filter(id=>!seeded.includes(id)));
  }
  // A relegated champion cannot be entered from outside the active pyramid.
  if(top.length===23){
    const reserve=rest.filter(c=>league(c)==="SHL").sort((a,b)=>cupOverall(g,b)-cupOverall(g,a))[0];
    top.push(reserve);rest.splice(rest.indexOf(reserve),1);
  }
  if(top.length!==24)throw Error("Invalid CHL field");
  // Draw in bands of six from the seeded field.
  top.sort((a,b)=>cupOverall(g,b)-cupOverall(g,a)||form(b)-form(a));
  g.europe={year:g.year,seed,past,spengler:newSpengler(g.year,seed,top,old?.spengler),chl:drawCup("chl",top,r),ihl:drawCup("ihl",rest,r)};
}
export function europeanTable(c:Competition,includePlayoffs=false){
  const table=new Map(c.field.map(id=>[id,{id,gp:0,w:0,rw:0,gf:0,ga:0,pts:0,awayPts:0,awayGoals:0}]));
  for(const f of c.games){
    if((f.stage&&!includePlayoffs) || !f.goals)continue;
    for(const i of [0,1]){
      const row=table.get(i?f.away:f.home)!;
      const a=f.goals[i],b=f.goals[1-i];
      row.gp++;row.gf+=a;row.ga+=b;
      const points=a===b?1:a>b?(f.ot?2:3):f.ot?1:0;
      if(a>b){row.w++;if(!f.ot)row.rw++}
      row.pts+=points;
      if(i){row.awayPts+=points;row.awayGoals+=a}
    }
  }
  const seed=new Map(c.field.map((id,i)=>[id,i]));
  return [...table.values()].sort((a,b)=>b.pts-a.pts||b.rw-a.rw||b.w-a.w||
    (b.gf-b.ga)-(a.gf-a.ga)||b.gf-a.gf||
    (c.id==="chl"?b.awayPts-a.awayPts||b.awayGoals-a.awayGoals||seed.get(a.id)!-seed.get(b.id)!:a.id.localeCompare(b.id)));
}
export function cupRules(c:Competition,f:EuropeanGame):import("./worldRules").AggregateLeg|undefined{
  if(c.id!=="chl")return;
  return {first:f.leg===1,lead:aggregateLead(c,f),chl:f.stage===0?"league":f.stage===4?"final":"tie"};
}
export function aggregateLead(c:Competition,f:EuropeanGame){
  if(f.leg!==2)return 0;
  const first=c.games.find(m=>m.stage===f.stage && m.home===f.away && m.away===f.home && m.leg===1);
  if(!first?.goals)throw Error("First leg missing");
  return first.goals[1]-first.goals[0];
}
export function winnerOf(c:Competition,f:EuropeanGame){
  if(!f.goals||f.leg===1)return;
  return f.goals[0]+aggregateLead(c,f)>f.goals[1]?f.home:f.away;
}
function progress(c:Competition){
  if(c.champion||c.games.some(m=>!m.goals))return;
  const last=c.games.at(-1)!;
  const rank=europeanTable(c).map(t=>t.id);
  const winners=last.stage===0 ? [0,15,7,8,3,12,4,11,1,14,6,9,2,13,5,10].map(i=>rank[i]) :
    c.games.filter(f=>f.stage===last.stage && f.leg!==1).map(f=>winnerOf(c,f)!);
  if(last.stage===4){c.champion=winners[0];return}
  const stage=(last.stage+1) as CupStage;
  const round=c.id==="chl"?[0,21,28,35,44][stage]:[0,23,30,37,44][stage];
  const two=c.id==="chl" && stage<4;
  const hostOrder=c.id==="chl"&&stage===4?europeanTable(c,true).map(t=>t.id):rank;
  const returns:EuropeanGame[]=[];
  for(let i=0;i<winners.length;i+=2){
    let a=winners[i],b=winners[i+1];
    if(hostOrder.indexOf(b)<hostOrder.indexOf(a))[a,b]=[b,a];
    if(two){
      c.games.push({round,stage,home:b,away:a,leg:1});
      returns.push({round:round+3,stage,home:a,away:b,leg:2});
    }else c.games.push({round,stage,home:a,away:b,leg:0});
  }
  c.games.push(...returns);
}

export function cupFor(season:EuropeanSeason,club:string){
  return season.chl.field.includes(club)?season.chl:season.ihl;
}
export function pendingCupMatch(g:Game){
  if(!g.competition || !g.europe || g.phase!=="regular")return;
  return cupFor(g.europe,g.user).games.find(f=>cupRound(g,f.round)===g.round&&!f.goals &&
    (f.home===g.user || f.away===g.user));
}
export function validateEurope(g:Game){
  const e=g.europe;
  if(e===undefined)return; // A career created before the first European draw.
  const fail=()=>{throw Error("Invalid European competitions")};
  if(!g.competition||!eligibleLeague(g.competition)||!e||e.year!==g.year||!Number.isInteger(e.seed)||!Array.isArray(e.past)||
    e.past.some(h=>!h||!Number.isInteger(h.year)||!worldClub(h.chl)||!worldClub(h.ihl)))fail();
  // Preserve the complete field of an existing draw. New associations
  // enter next season. A missing team in a current draw is still invalid.
  const fieldSize=(e.ihl?.field?.length??0)+24;
  const current=entrants(g.competition);
  const expandedSize=current.reduce((sum,id)=>sum+(id===g.competition?g.teams.length:leagues[id].clubs),0);
  const fullField=firstDivisionIds.reduce((sum,id)=>sum+(id===g.competition?g.teams.length:leagues[id].clubs),0);
  const beforeDutch=fullField-leagues.NED.clubs;
  const beforeDanish=beforeDutch-leagues.METAL.clubs;
  if(fieldSize!==expandedSize && fieldSize!==fullField && fieldSize!==beforeDutch && fieldSize!==beforeDanish)fail();
  const excluded=(l:LeagueId)=>isSecondDivision(l)||!eligibleLeague(l)||
    !(fieldSize===expandedSize?current:firstDivisionIds).some(x=>x===l) || l==="NED" && fieldSize<=beforeDutch || l==="METAL" && fieldSize===beforeDanish;
  if(g.competition && excluded(g.competition))fail();
  const ids=new Set<string>();
  for(const id of ["chl","ihl"] as const){
    const c=e[id];
    if(!c||c.id!==id||!Array.isArray(c.field)||c.field.length!==(id==="chl"?24:fieldSize-24)||
      !Array.isArray(c.games)||!c.games.length)fail();
    const clubs=new Set(c.field);
    for(const club of clubs){
      if(!worldClub(club)||ids.has(club)||excluded(league(club))||
         (league(club)===g.competition?!g.teams.some(t=>t.id===club):worldClub(club)!.league!==league(club)))fail();
      ids.add(club);
    }
    const seen=new Set<string>();
    const score=(n:number[])=>Array.isArray(n)&&n.length===2&&n.every(v=>Number.isInteger(v)&&v>=0);
    for(const f of c.games){
      if(!f || !clubs.has(f.home)||!clubs.has(f.away)||!Number.isInteger(f.round)||f.round<1||f.round>44||
        ![0,1,2,3,4].includes(f.stage)||![0,1,2].includes(f.leg)||
        (f.goals!==undefined&&!score(f.goals))||(f.shots!==undefined&&!score(f.shots)))fail();
      const u=f.usage;
      if(f.loadSettled!==undefined && (typeof f.loadSettled!=="boolean"||!f.goals))fail();
      if(u!==undefined&&(!u||!f.goals||![f.home,f.away].includes(u.club)||
        (u.starter!==undefined&&typeof u.starter!=="string")||
        !u.minutes||typeof u.minutes!=="object"||Array.isArray(u.minutes)||
        Object.values(u.minutes).some(n=>!Number.isFinite(n)||n<0)))fail();
      for(const club of [f.home,f.away]){
        const key=club+"/"+f.round;
        if(seen.has(key))fail();
        seen.add(key);
      }
    }
    const last=c.games.at(-1)!;
    if(c.champion!==undefined && (last.stage!==4||!clubs.has(c.champion)||winnerOf(c,last)!==c.champion))fail();
  }
  if(ids.size!==fieldSize)fail();
  validateSpengler(g);
}
export function cupSeed(g:Game,f:EuropeanGame){
  return stableHash([g.europe!.seed,f.round,f.home,f.away].join("/"));
}
export function cupTeams(g:Game,f:EuropeanGame):[Team,Team]{
  const side=(id:string)=>{
    const team=structuredClone(g.teams.find(t=>t.id===id)??visitingClub(g,id));
    team.strengthRating=teamOverall(team);
    return team;
  };
  return [side(f.home),side(f.away)];
}
const goals=(r:RNG,strength:number)=>{
  let n=0;
  for(let i=0;i<13;i++)if(r.next()<Math.max(.09,Math.min(.36,strength/13)))n++;
  return n;
};
function play(g:Game,c:Competition,f:EuropeanGame,result?:Result,silent=false){
  if(f.goals)return;
  const r=new RNG(cupSeed(g,f)),own=f.home===g.user || f.away===g.user;
  const lead=aggregateLead(c,f);
  if(own && !result && !silent){
    const teams=cupTeams(g,f);
    result=simulateMatch(teams[0],teams[1],r,!!f.stage,undefined,cupRules(c,f));
  }
  const advantage=Math.max(-1.3,Math.min(1.3,.16+.088*(cupOverall(g,f.home)-cupOverall(g,f.away))));
  const score:[number,number]=result?[result.goals[0],result.goals[1]]:[goals(r,2.77+advantage),goals(r,2.77-advantage)];
  if(f.leg!==1 && score[0]+lead===score[1]){
    score[r.next()<.5+advantage*.1?0:1]++;
    f.ot=true;
    if((!f.stage && r.next()<.48)||(c.id==="chl"&&f.leg===2&&r.next()<.23))f.so=true;
  }
  if(result?.ot)f.ot=true;
  if(result?.so)f.so=true;
  if(own && result)f.shots=[result.shots[0],result.shots[1]];
  f.goals=score;
  if(own && !silent){
    recordGate(g,f.home,f.away,cupDate(g,f.round),!!f.stage,c.id);
    if(result?.iceMinutes)f.usage={club:g.user,minutes:{...result.iceMinutes},starter:result.startingGoalies?.[f.home===g.user?0:1]};
    const ru=g.language==="ru";
    g.news.unshift(cupTitle(c.id,ru)+" · "+stageName(f.stage,ru)+" · "+f.home+" "+score.join(" – ")+" "+f.away);
    g.news.length=Math.min(80,g.news.length);
  }
}
export function playEuropeanFixture(g:Game,id:CupId,expected:EuropeanGame,result?:Result){
  const c=g.europe?.[id];
  const fixture=c?.games.find(f=>f.home===expected.home && f.away===expected.away && f.round===expected.round);
  if(!c||!fixture||fixture.goals||!g.competition || g.phase!=="regular"||g.round!==cupRound(g,fixture.round)||
     g.strategySeason!==g.year || g.managerEmployment?.status==="fired" ||
     ![fixture.home,fixture.away].includes(g.user) || (result && (result.home!==fixture.home||result.away!==fixture.away)))
    throw Error(g.language==="ru"?"Этот матч сейчас недоступен":"This fixture is not available");
  play(g,c,fixture,result);
  progress(c);
  if(c.champion)g.news.unshift(cupTitle(c.id,g.language==="ru")+" · 🏆 "+worldClub(c.champion)!.name);
  // Complete the same cup night, leaving the domestic calendar untouched.
  advanceEurope(g,g.round,false,fixture.round);
}
export function advanceEurope(g:Game,through:number,silent=false,until=Infinity){
  if(!g.competition||!eligibleLeague(g.competition))return;
  europeSeason(g);
  for(const c of [g.europe!.chl,g.europe!.ihl]){
    while(!c.champion){
      const due=c.games.filter(f=>!f.goals && f.round<=until&&cupRound(g,f.round)<=through);
      if(!due.length)break;
      for(const fixture of due)play(g,c,fixture,undefined,silent);
      progress(c);
      if(c.champion && !silent)g.news.unshift(cupTitle(c.id,g.language==="ru")+" · 🏆 "+worldClub(c.champion)!.name);
    }
  }
}
// Charge a cup night once, on entry to the domestic round. Match stats,
// appearances, goalie records and standings stay separate across competitions.
export function settleCupWork(g:Game,leagueDate:string){
  if(!g.europe||g.europe.year!==g.year)return;
  for(const c of [g.europe.chl,g.europe.ihl])for(const f of c.games){
    if(!f.goals||f.loadSettled||cupRound(g,f.round)!==g.round)continue;
    for(const id of [f.home,f.away]){
      const team=g.teams.find(t=>t.id===id);
      if(!team)continue;
      const date=cupDate(g,f.round);
      const rest=Math.max(0,(Date.parse(leagueDate)-Date.parse(date))/86400000-1);
      const usage=f.usage?.club===id?f.usage:undefined;
      const starter=usage?.starter??team.goalie;
      const dressed=new Set([...team.lines.flat(),...team.defense.flat()]);
      for(const player of team.players){
        const net=player.pos==="G";
        const minutes=usage?.minutes[player.id]??(net&&player.id===starter?60:!usage&&dressed.has(player.id)?16:0);
        if(!minutes||(!usage&&player.injury))continue;
        const travel=f.away===id?1.5:0;
        const load=Math.min(16,minutes*(net ? .15 : .46)+travel)-3*rest;
        if(load>0)player.fatigue=Math.min(100,player.fatigue+load);
        if(net&&rest<14){
          const shots=f.shots?.[f.home===id?1:0]??28;
          logGoalieUse(player,{date,minutes,shots:Math.round(shots*Math.min(1,minutes/60)),start:player.id===starter});
        }
      }
    }
    delete f.usage;
    f.loadSettled=true;
  }
}
export function restoreEurope(g:Game){
  const e=g.europe;
  if(e?.year===g.year && !e.spengler && g.phase==="regular" && (g.calendar?g.calendar.date<g.year+"-12-26":!g.round))
    e.spengler=newSpengler(e.year,e.seed,e.chl.field);
  if(!g.competition||!eligibleLeague(g.competition)||g.europe?.year===g.year)return;
  europeSeason(g);
  if(g.round>0 || g.phase!=="regular")advanceEurope(g,g.phase==="regular"?g.round-1:Infinity,true);
}
