import type {Game,Player,Team} from "./types";
import {clubs} from "./database";
import {leagueIds,leagues,type LeagueId} from "./worldRules";
import {worldClub,worldClubs} from "./worldDatabase";
import {roundMoney} from "./europePay";
import {stableHash} from "./potential";
import {tx} from "./text";
import {assignmentBlock,hostedNhlPlayer} from "./nhlReserve";

// Fixed compensation is expressed in millions of EUR, never in the buyer's currency.
// A league follows promotion/relegation. A named club retains its own identity.
export type ReleaseClause =
  | {scope:"any";fee:number;target?:never}
  | {scope:"league";fee:number;target:LeagueId|"NHL"}
  | {scope:"club";fee:number;target:string};

export function destinationClubs(g:Game,league:LeagueId|"NHL"){
  if(league==="NHL")return clubs.map(([id,city,name])=>({id:"NHL-"+id,name:city+" "+name}));
  const active=g.competition===league ? g.teams : g.pyramid?.other.filter(t=>t.competition===league);
  const items=active?.length?active:worldClubs.filter(c=>c.league===league);
  return items.map(({id,name})=>({id,name})).sort((a,b)=>a.name.localeCompare(b.name));
}
export function clubLeague(g:Game,id:string){
  if(id.startsWith("NHL-"))return clubs.some(([code])=>"NHL-"+code===id)?"NHL" as const:undefined;
  return g.teams.find(t=>t.id===id)?.competition??g.pyramid?.other.find(t=>t.id===id)?.competition??worldClub(id)?.league;
}
export function isReleaseClause(g:Game,c:ReleaseClause):boolean{
  if(!c||!Number.isFinite(c.fee)||c.fee<=0||c.fee>1000||roundMoney(c.fee)!==c.fee)return false;
  if(c.scope==="any")return c.target===undefined;
  if(typeof c.target!=="string")return false;
  if(c.scope==="league")return c.target==="NHL"||leagueIds.includes(c.target);
  return c.scope==="club"&&!!clubLeague(g,c.target);
}
export function validateClause(g:Game,owner:string,c?:ReleaseClause){
  if(c===undefined)return;
  if(!g.competition || !isReleaseClause(g,c) || (c.scope==="club"&&c.target===owner))
    throw Error(tx(g,"Проверьте сумму и адресата отступных","Check the release fee and destination"));
}
export function applicableClause(p:Player,league:LeagueId|"NHL",club:string){
  const c=p.releaseClause;
  if(!c || !(p.years>0) || p.loan)return;
  if(c.scope==="any" || (c.scope==="league"?c.target===league:c.target===(league==="NHL"?"NHL-"+club:club)))return c;
}

// A documented right to leave for the NHL is not evidence of a fixed price.
// Never carry the original option into a replacement contract or a generated player.
const exits:Record<string,{name:string;until:number;source:string}>={
  "world-NL-LAU-29":{name:"Philipp Kurashev",until:2027,source:"https://lausannehc.ch/actualites-evenements/philipp-kurashev-rejoint-le-lausanne-hockey-club-pour-la-saison-2026-27"},
  "world-NL-GSH-22":{name:"Jesse Puljujärvi",until:2030,source:"https://www.nhlsuomi.com/2026/10/27/il-jesse-puljujarvelta-suorat-sanat-nhl-paluusta-en-tyydy-tahan-liigaan/"}
};
export function reportedExit(p:Player,year:number){
  const entry=exits[p.id];
  if(entry&&entry.name===p.name&&p.years>0&&year<entry.until&&p.contractSource!=="generated"&&!p.releaseClause)return entry;
}

// A mobile player can trade part of his guaranteed pay for flexibility. Clauses
// priced far above market value, or restricted to an implausible move, have little value.
export function clauseDiscount(g:Game,p:Player,years:number,wage:number,c?:ReleaseClause){
  if(!c || !g.competition || !(wage>0) || !isReleaseClause(g,c))return 0;
  const destination=c.scope==="club"?clubLeague(g,c.target):c.scope==="league"?c.target:undefined;
  const attainable=destination==="NHL" ? Math.min(1,Math.max(.05,(p.potential-65)/15)) :
    destination && leagues[destination].level<leagues[g.competition].level-3 ? .4:1;
  const value=Math.max(0,1-c.fee/(wage*2.5));
  const freedom=c.scope==="any"?1:c.scope==="league"?.76:.5;
  return Math.round(1000*value*attainable*freedom*(years>1?.07:.035)*(p.age>32?.6:1))/1000;
}
export function clauseWage(g:Game,p:Player,years:number,wage:number,min:number,c?:ReleaseClause){
  if(!c)return wage;
  return Math.max(min,roundMoney(wage*(1-clauseDiscount(g,p,years,wage,c))));
}

export function aiReleaseClause(g:Game,team:Pick<Team,"id">,p:Player,years:number,wage:number):ReleaseClause|undefined{
  if(!g.competition || team.id===g.user || !(wage>0) || assignmentBlock(g,p) || hostedNhlPlayer(g,p))return;
  const home=clubLeague(g,team.id)??g.competition;
  const domestic=home==="NHL"?g.competition:home;
  const roll=(slot:string)=>stableHash([g.seed,g.year,team.id,p.id,slot].join(":"))%1000;
  const rising=p.age<=25&&p.potential>p.ovr+2, leading=p.ovr>=leagues[domestic].level+3;
  const chance=(rising?425:leading?325:p.age>=34?70:170)*(years===1?.6:1);
  if(roll("exit")>=chance)return;
  const fee=roundMoney(Math.max(.001,wage*((leading?1.12:.58)+roll("cost")/1400+Math.min(3,years)*.08)));
  const kind=roll("scope");
  if(kind<360)return {scope:"any",fee};
  const stronger=leagueIds.filter(id=>leagues[id].level>leagues[domestic].level);
  const league=(p.potential>=78&&p.age<30&&roll("nhl")<600)?"NHL":
    stronger.length&&roll("abroad")<500?stronger[roll("league")%stronger.length]:domestic;
  if(kind<740)return {scope:"league",target:league,fee};
  const options=destinationClubs(g,league).filter(t=>t.id!==team.id);
  if(options.length)return {scope:"club",target:options[roll("team")%options.length].id,fee};
}

export function setClause(p:Player,c?:ReleaseClause){
  if(c)p.releaseClause={...c};
  else delete p.releaseClause;
}

export function validateReleaseClauses(g:Game){
  for(const t of [...g.teams,...g.pyramid?.other??[]])for(const p of [...t.players,...t.farm??[]]){
    // A trade, promotion or loan can change the current club after the deal.
    for(const c of [p.releaseClause,p.extension?.releaseClause])
      if(c!==undefined&&(!g.competition||!isReleaseClause(g,c)))throw Error("Invalid contract release clause");
  }
  for(const o of [...g.internationalOffers??[],...g.freeAgentOffers??[]])
    validateClause(g,"teamId" in o?o.teamId:o.team,o.releaseClause);
  for(const entry of g.internationalMarket??[]){
    const c=entry.player.releaseClause;
    if(c!==undefined&&!isReleaseClause(g,c))throw Error("Invalid foreign release clause");
  }
}
