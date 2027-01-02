import type {Game} from "./types";
import type {Extras} from "./contractExtras";
import {compensation,prepareSummer} from "./offerSheets";
import {focusOptions} from "./training";
import {waiverPlayer} from "./waivers";

const iso=(s:string)=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const nonnegative=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const unique=(a:string[])=>Array.isArray(a)&&a.every(s=>typeof s==="string")&&new Set(a).size===a.length;
const validExtras=(x:Extras|undefined,eu:boolean,salary:number)=>x===undefined||!!x&&typeof x==="object"&&!Array.isArray(x)&&
  [x.playerExit,x.bonus].every(v=>v===undefined||Number.isFinite(v)&&v>=0&&v<=1000)&&
  (x.agreedSalary===undefined||eu&&Number.isFinite(x.agreedSalary)&&x.agreedSalary>0&&x.agreedSalary<=1000)&&
  (!x.playerExit||eu&&x.playerExit<=(x.agreedSalary??salary)*4+1e-6)&&
  (!x.bonus||x.bonus<=(eu?1:.6)*(x.agreedSalary??salary)+1e-6);

export function validateDeals(g:Game){
  for(const offer of g.internationalOffers??[]){
    if(offer.playerExit!==undefined&&!validExtras({playerExit:offer.playerExit},!!g.competition,offer.salary))
      throw Error("Invalid international exit fee");
  }
  const clubs=new Set(g.teams.map(t=>t.id)), players=new Set<string>();
  if(g.injuryCoverClub!==undefined&&typeof g.injuryCoverClub!=="string")throw Error("Invalid injury cover preference");
  for(const t of g.teams){
    if(t.personalTraining!==undefined){
      if(!t.personalTraining||Array.isArray(t.personalTraining)||typeof t.personalTraining!=="object")throw Error("Invalid training plan");
      for(const [id,focus] of Object.entries(t.personalTraining)){
        const p=t.players.find(x=>x.id===id)??t.farm?.find(x=>x.id===id);
        if(!p)delete t.personalTraining[id];
        else if(!focusOptions(p).includes(focus))throw Error("Invalid individual focus");
      }
    }
    for(const p of [...t.players,...t.farm??[]]){
      players.add(p.id);
      if(!validExtras(p.contractExtras,!!g.competition,p.salary)||!validExtras(p.extension?.contractExtras,!!g.competition,p.extension?.salary??0))throw Error("Invalid player clauses");
      if(p.firstProYear!==undefined&&(!Number.isSafeInteger(p.firstProYear)||p.firstProYear<1900||p.firstProYear>g.year+1))throw Error("Invalid pro year");
      if(p.matchedThrough!==undefined&&!iso(p.matchedThrough))throw Error("Invalid matching restriction");
      const c=p.clearance;
      if(p.affiliateGames!==undefined&&(!p.affiliateGames||typeof p.affiliateGames!=="object"||Array.isArray(p.affiliateGames)||
        Object.entries(p.affiliateGames).some(([y,n])=>!/^\d{4}$/.test(y)||Number(y)<2026||Number(y)>g.year||!nonnegative(n)||n>72)))
        throw Error("Invalid affiliate service");
      if(c!==undefined&&(!c||!nonnegative(c.games)||!nonnegative(c.days)||!iso(c.checked)||!!g.competition||
        [c.emergencyStart,c.emergencyGames].some(n=>n!==undefined&&!nonnegative(n))))throw Error("Invalid waiver clearance");
    }
  }
  for(const p of g.freeAgents??[]){
    if(p.exitRights!==undefined&&(!p.exitRights||!clubs.has(p.exitRights.club)&&!g.competition||!nonnegative(p.exitRights.through)))throw Error("Invalid exit restriction");
  }
  if(g.wireChecked!==undefined&&!iso(g.wireChecked))throw Error("Invalid waiver day");
  if(g.buyoutDate!==undefined&&(!iso(g.buyoutDate)||g.competition||g.phase!=="offseason"||
    g.buyoutDate<(g.year+1)+"-06-15"||g.buyoutDate>(g.year+1)+"-06-30"))throw Error("Invalid buyout date");
  if(g.waiverWatch!==undefined&&!["off","fit","all"].includes(g.waiverWatch))throw Error("Invalid waiver watch");
  if(g.waivers!==undefined){
    const wire=g.waivers;
    if(!Array.isArray(wire)||wire.length&&g.competition||!unique(wire.map(w=>w?.player))||
      wire.some(w=>!w||!clubs.has(w.owner)||!waiverPlayer(g,w)||!iso(w.opened)||!iso(w.deadline)||Date.parse(w.deadline)-Date.parse(w.opened)!==86400000||
        w.buyout!==undefined&&(w.buyout!==true||g.phase!=="offseason"||!!w.recall||w.opened<(g.year+1)+"-06-15"||w.deadline>(g.year+1)+"-06-30")||
        !unique(w.claims)||!unique(w.order)||w.order.length!==clubs.size||w.order.some(c=>!clubs.has(c))||
        w.claims.some(c=>c===w.owner||!clubs.has(c))||w.recall&&!g.teams.find(t=>t.id===w.owner)?.farm?.some(p=>p.id===w.recall)))
      throw Error("Invalid waiver wire");
  }
  if(g.offerBase!==undefined&&(!Number.isFinite(g.offerBase)||g.offerBase<=0))throw Error("Invalid salary index");
  const m=g.summerMarket;
  if(m!==undefined){
    if(!m||g.competition||m.year!==g.year||g.phase!=="offseason"||g.draft?.status!=="complete"||!nonnegative(m.day)||
      !Number.isFinite(m.index)||m.index<1||!unique(m.qualified)||!Array.isArray(m.sheets)||!unique(m.sheets.map(s=>s?.player)))
      throw Error("Invalid RFA market");
    const reserved=new Set<string>();
    for(const s of m.sheets){
      if(!s||s.bidder===s.owner||!clubs.has(s.owner)||!clubs.has(s.bidder)||!m.qualified.includes(s.player)||
         !nonnegative(s.opened)||s.opened>m.day||s.due!==s.opened+7||!Number.isFinite(s.salary)||s.salary<=0||
         !validExtras({bonus:s.bonus},false,s.salary)||
         !nonnegative(s.years)||s.years<1||s.years>6||!unique(s.picks)||s.result!==undefined&&!["matched","released","cancelled"].includes(s.result))throw Error("Invalid offer sheet");
      if(s.result)continue;
      const owner=g.teams.find(t=>t.id===s.owner)!;
      if(!players.has(s.player)||![...owner.players,...owner.farm??[]].some(p=>p.id===s.player&&!p.extension)||s.due<=m.day)throw Error("Invalid RFA");
      const rounds=compensation(s.salary,s.years,m.index).rounds.slice();
      for(const id of s.picks){
        const pick=g.draftAssets?.find(a=>a.id===id);
        if(!pick||pick.originalTeam!==s.bidder||pick.currentTeam!==s.bidder||reserved.has(id)||!rounds.includes(pick.round))throw Error("Invalid compensation");
        reserved.add(id);rounds.splice(rounds.indexOf(pick.round),1);
      }
      if(rounds.length)throw Error("Missing compensation");
    }
  }
  prepareSummer(g);
}
