import type {Game,Player} from "./types";
import {earlyListDates,openingProtection} from "../data/nhl-protection";
import service from "../data/nhl-service.json";
import {stableHash} from "./potential";
import {tradeDeadlineDate} from "./leagueMarket";
import {tx} from "./text";

export interface TradeProtection {
  kind:"NTC"|"NMC"|"M-NTC";
  // A negotiated list always means excluded clubs. Keep the actual IDs after a trade.
  teams:string[];
  starts:number;
}
export interface ProtectionView {
  kind:TradeProtection["kind"];
  noMinors:boolean;
  allowed:boolean;
  teams:string[];
  simulated:boolean;
  unknownCount?:boolean;
}

function listYear(key:string,year:number,date?:string){
  if(date&&earlyListDates[key]?.some(d=>Number(d.slice(0,4))===year+1&&date>=d))return year+1;
  return year;
}

function code(p:Player,year:number,date?:string){
  if(p.years<=0||p.contractSource!=="capwages"||!p.annualContractKey)return;
  const key=p.annualContractKey;
  const rule=openingProtection[key]?.[listYear(key,year,date)-2026];
  if(!rule||rule==="-")return;
  // Mid-season changes depend on league time and on results in this career.
  const day=date??year+"-09-01";
  if(key==="CAR|taylor hall"&&year===2027){
    const last=p.history.find(x=>x.year===2026&&x.stage!=="playoffs")?.stats;
    if(last && last.g+last.a>=35)return "M";
  }
  if(key==="CAR|eric robinson"&&year===2028){
    const last=p.history.find(x=>x.year===2027&&x.stage!=="playoffs")?.stats;
    if(last&&(last.gp<63||last.toi<last.gp*12))return;
  }
  if(key==="CAR|jordan staal"&&day<"2026-08-15")return "M";
  if(key==="FLA|matthew tkachuk"&&day<"2028-08-01")return "M";
  if(key==="NYI|alexander romanov"&&day>"2030-06-30"&&day<"2030-07-30")return;
  if(key==="TBL|yanni gourde"&&day>"2031-06-15")return;
  if(key==="UTA|anders lee"&&day>="2028-06-01"){
    if(day<"2028-07-05"||day>=tradeDeadlineDate(2028))return "M10";
    return "M";
  }
  if(key==="PIT|evgeni malkin"&&day<"2027-01-15")return "M";
  if(key==="CGY|mikael backlund"&&day>="2028-01-01")return "10";
  if(key==="STL|cam fowler"&&day>="2029-01-02")return "15";
  if(key==="STL|connor mcmichael"&&day>="2032-02-01")return;
  if(key==="COL|martin necas"&&day<"2034-01-15")return "M";
  if(day>=year+"-09-01"){
    const left=(Date.parse(tradeDeadlineDate(year))-Date.parse(day))/86400000;
    if(key==="DET|ben chiarot"&&year===2027&&left<=28)return "10";
    if(key==="NYR|mika zibanejad"&&year===2029&&left<=7)return "21";
    if(left<=15&&((year===2033&&(key==="CAR|logan stankoven"||key==="CAR|jackson blake"))||
      (year===2032&&key==="CAR|k andre miller")))return;
  }
  return rule;
}

export function minorVeto(p:Player,year=p.contractExpiryYear!==undefined?p.contractExpiryYear-p.years:p.contractSalaryYear??2026,date?:string){
  if(!p.years)return false;
  return !!(p.tradeProtection?.kind==="NMC"&&p.tradeProtection.starts<=year ||
    code(p,year,date)?.startsWith("M"));
}

const seed=(g:Game)=>g.openingRatingsSeed??g.marketSeed??0;
// Lists are usually private. Use a stable order, independent of the current
// standings, roster ordering and RNG state. An accepted trade cannot redraw it.
const listCache=new WeakMap<Game,Map<string,string[]>>();
function destinations(g:Game,p:Player,origin:string,n:number,salt:string){
  const prefix=[seed(g),p.id,salt].join("/")+"/";
  let lists=listCache.get(g);
  if(!lists){lists=new Map();listCache.set(g,lists)}
  const key=prefix+origin+"/"+n;
  const saved=lists.get(key);
  if(saved)return saved.slice();
  const ids=g.teams.filter(t=>t.id!==origin).map(t=>({id:t.id,key:stableHash(prefix+t.id+"!"+prefix)}))
    .sort((a,b)=>a.key-b.key||a.id.localeCompare(b.id)).slice(0,n).map(x=>x.id);
  lists.set(key,ids);
  return ids.slice();
}

export function protectionFor(g:Game,p:Player,date=g.calendar?.date):ProtectionView|undefined{
  if(g.competition||p.years<=0)return;
  const custom=p.tradeProtection;
  if(custom&&custom.starts<=g.year)return {kind:custom.kind,noMinors:custom.kind==="NMC",
    teams:custom.teams,allowed:false,simulated:false};
  const rule=code(p,g.year,date);
  if(!rule)return;
  const noMinors=rule.startsWith("M");
  if(rule==="M"||rule==="T")return {kind:noMinors?"NMC":"NTC",noMinors,teams:[],allowed:false,simulated:false};
  const allowed=rule.includes("+");
  const count=rule==="*"?10:Number(rule.replace(/^M?\+?/,""));
  const origin=p.annualContractKey!.split("|")[0];
  return {kind:"M-NTC",allowed,noMinors,simulated:true,unknownCount:rule==="*",
    teams:destinations(g,p,origin,count,"opening/"+listYear(p.annualContractKey!,g.year,date))};
}

export function vetoes(v:ProtectionView|undefined,destination:string){
  return !!v&&(v.kind!=="M-NTC"||v.teams.includes(destination)!==v.allowed);
}
export function blockedTrade(g:Game,p:Player,to:string,date=g.calendar?.date){
  if(g.summerMarket?.sheets.some(s=>!s.result&&s.player===p.id))return tx(g,"Ожидание решения по оффер-шиту","Offer sheet pending");
  if(g.waivers?.some(w=>w.player===p.id||w.recall===p.id))return tx(g,"Драфт отказов","Waivers pending");
  if(p.matchedThrough&&(date??g.year+"-09-15")<=p.matchedThrough)return tx(g,"Нельзя обменять после повторения оффер-шита до ","Offer sheet matched · no trade through ")+p.matchedThrough;
  const v=protectionFor(g,p,date);
  if(!v||!vetoes(v,to))return "";
  return p.name+" · "+v.kind+" · "+(v.kind==="M-NTC"
    ?tx(g,"Обмен в "+to+" запрещён","Trade to "+to+" is blocked")
    :tx(g,"Игрок не разрешает обмен","Player has not consented to a trade"));
}
export function protectionYear(g:Game,p:Player,firstYear:number){
  // Group 3: 27 by June 30 or seven accrued seasons. Roster days aren't
  // recorded historically, so count regular seasons of at least 40 games.
  const accrued=(p.externalId?(service as Record<number,number>)[p.externalId]??0:0)+
    p.history.filter(h=>h.stage!=="playoffs"&&h.year>=2026&&h.year<g.year&&h.stats.gp>=40).length;
  const ageYear=p.birthDate&&/^\d{4}-\d{2}-\d{2}$/.test(p.birthDate)
    ? Number(p.birthDate.slice(0,4))+27+Number(p.birthDate.slice(5)>"06-30")
    : g.year+27-p.age;
  const serviceYear=g.year+Math.max(0,7-accrued);
  return Math.max(firstYear,Math.min(ageYear,serviceYear));
}

export function agentProtection(g:Game,p:Player,club:string,years:number,firstYear:number):TradeProtection|undefined{
  if(g.competition||p.contractType==="ELC"&&p.age<22)return;
  const starts=protectionYear(g,p,firstYear);
  if(starts>=firstYear+years)return;
  const level=p.ovr-(p.formAdjustment??0);
  const preference=stableHash([seed(g),p.id,firstYear,"veto"].join("/"))%100;
  const loyal=p.years>0&&!p.tradeRequest&&g.teams.find(t=>t.id===club)?.captainId===p.id;
  const value=level+(loyal?2:0)-(p.tradeRequest?4:0);
  if(value>=91||value>=87&&preference<50)return {kind:"NTC",teams:[],starts};
  if(value<79||preference>=(value>=85?90:value>=82?55:20))return;
  const n=value>=86?15:value>=83?10:5;
  return {kind:"M-NTC",teams:destinations(g,p,club,n,"request/"+firstYear),starts};
}

export function meetsProtection(request?:TradeProtection,offer?:TradeProtection){
  if(!request)return true;
  if(!offer||offer.starts>request.starts)return false;
  return offer.kind==="NMC"||offer.kind==="NTC"&&request.kind!=="NMC"||
    request.kind==="M-NTC"&&request.teams.every(id=>offer.teams.includes(id));
}
function valid(g:Game,v:TradeProtection,owner?:string){
  return !g.competition&&!!v&&Number.isInteger(v.starts)&&Array.isArray(v.teams)&&
    (v.kind==="M-NTC"?v.teams.length>0&&v.teams.length<g.teams.length-1&&
     new Set(v.teams).size===v.teams.length&&v.teams.every(id=>id!==owner&&g.teams.some(t=>t.id===id)):
     (v.kind==="NTC"||v.kind==="NMC")&&v.teams.length===0);
}
export function agreeProtection(g:Game,p:Player,club:string,years:number,firstYear:number,offer?:TradeProtection){
  const wanted=agentProtection(g,p,club,years,firstYear);
  const proposed=offer??(club!==g.user?wanted:undefined);
  if(proposed&&(!valid(g,proposed,club)||proposed.starts<protectionYear(g,p,firstYear)||proposed.starts>=firstYear+years))
    throw Error(tx(g,"Проверьте срок и список клубов в запрете на обмен","Check protection dates and the list of clubs"));
  if(!meetsProtection(wanted,proposed))throw Error(wanted!.kind==="NTC"?
    tx(g,"Игрок требует полного запрета на обмен","Player requires a full no-trade clause"):
    tx(g,"Игрок запрещает обмен в следующие клубы","Player requires a no-trade list")+" · "+wanted!.teams.join(", "));
  return proposed?structuredClone(proposed):undefined;
}
export function validateTradeProtection(g:Game){
  const check=(v?:TradeProtection)=>{
    if(v!==undefined&&!valid(g,v))throw Error("Invalid no-trade clause");
  };
  for(const t of g.teams)for(const p of [...t.players,...t.farm??[]]){
    check(p.tradeProtection);check(p.extension?.tradeProtection);
  }
  for(const offer of g.internationalOffers??[])check(offer.tradeProtection);
  for(const offer of g.freeAgentOffers??[])check(offer.tradeProtection);
}
