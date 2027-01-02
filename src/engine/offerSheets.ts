import type { Game, Player, Team, DraftAsset } from "./types";
import { annualContracts, openingPickOwners } from "../data/annual-contracts";
import { negotiationAsk, committedNextSeason } from "./contracts";
import { recordContract } from "./contractLedger";
import { contractMinimum, nextCap, termLimit } from "./dealRules";
import { pledgedDraftPick } from "./pledgedDraftPick";
import { autoLines, rankTeams } from "./database";
import { detachPlayer, unitOf } from "./buyouts";
import { closeBuyoutDay,proRecord } from "./waivers";
import {nhlBreakdown} from "./nhlTerms";
import { protectionYear } from "./tradeProtection";
import { tx } from "./text";
import { checkedExtras } from "./contractExtras";

export interface OfferSheet {
  player:string; name:string; owner:string; bidder:string;
  years:number; salary:number; bonus?:number; picks:string[]; opened:number; due:number;
  result?:"matched"|"released"|"cancelled";
}
export interface SummerMarket {
  year:number; day:number; sheets:OfferSheet[]; qualified:string[]; index:number;
}
export function liveBid(g:Game,id:string){
  return g.summerMarket?.sheets.find(x=>x.player===id&&!x.result);
}
export function compensation(salary:number,years:number,index=1){
  const dollars=Math.round(salary*1e6*years/Math.min(5,years));
  const bands=[1575969,2387832,4775666,7163498,9551332,11939166];
  const tier=bands.filter(x=>dollars>Math.round(x*index)).length;
  return {value:dollars/1e6,rounds:[[],[3],[2],[1,3],[1,2,3],[1,1,2,3],[1,1,1,1]][tier]};
}
export function qualifyingOffer(g:Game,p:Player) {
  const prior=p.contractSource==="capwages"&&p.annualContractKey?annualContracts[p.annualContractKey]?.[2][g.year-2026]:null;
  const base=prior!=null?(nhlBreakdown(p,g.year)?.base??prior)/1e6:p.salary-(p.contractExtras?.bonus??0);
  const target=base<=1.25?base*1.10:base<1.75?Math.min(1.75,base*1.05):base;
  return Math.round(Math.max(contractMinimum(g,p,true),Math.min(p.salary*1.2,target))*1e6)/1e6;
}

export function groupTwo(g:Game,p:Player){
  if(g.competition||p.years!==1||p.loan||p.extension||p.contractType==="AHL"||
      p.firstPaidSeason===g.year+1||p.contractStatus!=="RFA"||protectionYear(g,p,g.year+1)<=g.year+1)return false;
  const {age,first,seasons,pro}=proRecord(g,p);
  let service=0;
  for(let y=first;y<=g.year;y++){
    const senior=age+y-first>=20||(y===first&&p.birthDate&&y-Number(p.birthDate.slice(0,4))===20);
    if(((senior?pro:seasons).get(y)??0)>=10)service++;
  }
  return service>=(age<=21?3:age<=23?2:1);
}

function rights(g:Game,player:string){
  const owner=g.teams.find(t=>t.players.some(p=>p.id===player)||t.farm?.some(p=>p.id===player));
  const p=owner?.players.find(p=>p.id===player)??owner?.farm?.find(p=>p.id===player);
  return {owner,p};
}
function originalPicks(g:Game,club:string,rounds:number[]){
  const assets:DraftAsset[]=[];
  for(const round of new Set(rounds)){
    const count=rounds.filter(x=>x===round).length;
    let left=count;
    for(let i=0;i<count+Number(count>1)&&left;i++){
      const year=g.year+2+i,id=year+"-"+round+"-"+club;
      const pick=g.draftAssets?.find(a=>a.year===year&&a.round===round&&a.originalTeam===club);
      if(pledgedDraftPick(g,pick?.id??id))continue;
      if(pick?pick.currentTeam!==club:year<=g.year+3||g.realTradeSnapshot&&openingPickOwners[id]&&openingPickOwners[id]!==club)continue;
      assets.push(pick??{id,year,round,currentTeam:club,originalTeam:club,projectedOverall:16,value:Math.round(100/round),history:[]});
      left--;
    }
  }
  return assets;
}
export function summerRoom(g:Game,t:Team,except?:OfferSheet){
  const held=g.summerMarket?.sheets.filter(s=>!s.result&&s!==except&&s.bidder===t.id).reduce((n,s)=>n+s.salary,0)??0;
  return nextCap(g)-committedNextSeason(g,t)-held;
}
export const summerDate=(g:Game,day=g.summerMarket?.day??0)=>new Date(Date.UTC(g.year+1,6,1+day)).toISOString().slice(0,10);
export function sheetQuote(g:Game,owner:Team,p:Player,salary:number,years:number,bidder=g.user,bonus=0){
  const market=g.summerMarket;
  const t=g.teams.find(t=>t.id===bidder);
  const ask=Math.ceil(Math.max(qualifyingOffer(g,p),negotiationAsk(g,owner,p)*(p.tradeRequest?1:1.04))*1000)/1000;
  const {rounds,value}=compensation(salary,years,market?.index);
  const picks=originalPicks(g,bidder,rounds);
  let issue="";
  if(!market||g.phase!=="offseason"||market.year!==g.year||g.draft?.status!=="complete"||!t||t===owner||
    !(owner.players.includes(p)||owner.farm?.includes(p))||!market.qualified.includes(p.id)||!groupTwo(g,p)||market.sheets.some(s=>s.player===p.id))
    issue=tx(g,"Оффер-шит недоступен","Not eligible for an offer sheet");
  else if(!Number.isInteger(years)||years<1||years>termLimit(g)||!Number.isFinite(salary)||salary<ask||salary>nextCap(g)*.2)
    issue=tx(g,"Агент не согласен на эти условия","Agent will not sign these terms");
  else if(summerRoom(g,t)+1e-8<salary||t.players.length>=30)
    issue=tx(g,"Нет места в составе или под потолком","Insufficient roster or cap room");
  else if(rounds.length!==picks.length)
    issue=tx(g,"Не хватает собственных пиков для компенсации","Not enough original picks for compensation");
  if(!issue&&t){
    try { checkedExtras(g,t,p,salary,{bonus},true) }
    catch(e){ issue=(e as Error).message }
  }
  return {ask,issue,picks,rounds,value};
}

export function submitSheet(g:Game,id:string,salary:number,years:number,bidder=g.user,bonus=0){
  const {p,owner}=rights(g,id);
  if(!owner||!p)throw Error("Missing RFA");
  salary=Math.round(salary*1e6)/1e6;
  const {issue,picks}=sheetQuote(g,owner,p,salary,years,bidder,bonus);
  if(issue)throw Error(issue);
  const m=g.summerMarket!;
  for(const pick of picks)if(!g.draftAssets?.some(a=>a.id===pick.id))(g.draftAssets??=[]).push(pick);
  const sheet:OfferSheet={owner:owner.id,bidder,name:p.name,player:id,salary,years,picks:picks.map(x=>x.id),opened:m.day,due:m.day+7};
  if(bonus>0)sheet.bonus=Math.round(bonus*1e6)/1e6;
  m.sheets.push(sheet);
  g.news.unshift(bidder+" → "+owner.id+" · "+p.name+" · "+tx(g,"Срок ответа до ","Match by ")+summerDate(g,sheet.due));
  return sheet;
}
function decide(g:Game,s:OfferSheet,match:boolean){
  const {owner,p}=rights(g,s.player);
  const bidder=g.teams.find(t=>t.id===s.bidder)!;
  const picks=s.picks.map(id=>g.draftAssets?.find(a=>a.id===id));
  if(!owner||owner.id!==s.owner||!p||p.extension||!bidder||picks.some(x=>x?.currentTeam!==bidder.id)||
     !match&&(summerRoom(g,bidder,s)+1e-8<s.salary||bidder.players.length>=30)){
    s.result="cancelled";
    g.news.unshift(s.name+" · "+tx(g,"Оффер-шит аннулирован","Offer sheet void"));
    return;
  }
  if(match&&summerRoom(g,owner)<s.salary-1e-8)throw Error(tx(g,"Недостаточно места под потолком","Not enough cap space"));
  const date=summerDate(g),t=match?owner:bidder;
  if(match){
    const anniversary=new Date(date);
    anniversary.setUTCFullYear(anniversary.getUTCFullYear()+1);
    anniversary.setUTCDate(anniversary.getUTCDate()-1);
    p.matchedThrough=anniversary.toISOString().slice(0,10);
  }else{
    for(const pick of picks){
      pick!.currentTeam=owner.id;
      pick!.history.push({date,from:bidder.id,to:owner.id});
    }
    detachPlayer(g,owner,p);
    const used=new Set([...t.players,...t.farm??[]].map(q=>q.number));
    if(used.has(p.number))p.number=Array.from({length:98},(_,i)=>i+1).find(n=>!used.has(n))??p.number;
    p.currentClub=t.id;p.league="NHL";t.players.push(p);autoLines(t);rankTeams(g);
  }
  const contractExtras=s.bonus?{bonus:s.bonus}:undefined;
  p.extension={start:g.year+1,years:s.years,salary:s.salary,contractExtras};
  recordContract(g,t.id,{...p,years:s.years,salary:s.salary,tradeProtection:undefined,releaseClause:undefined,contractExtras},match?"extend":"sign",date);
  s.result=match?"matched":"released";
  const message=s.name+" · "+s.owner+(match?tx(g," повторил предложение "," matched "):" → ")+s.bidder+" · "+s.years+" × $"+s.salary+"M";
  (g.transactions??=[]).push({year:g.year,round:g.round,date,message,playerIds:[p.id],pickIds:match?[]:s.picks});
  g.news.unshift(message);
}
export function answerSheet(g:Game,player:string,match:boolean){
  const s=liveBid(g,player);
  if(!s||s.owner!==g.user)throw Error("No matching right");
  decide(g,s,match);
}
export function nextMarketDay(g:Game){
  const m=g.summerMarket;
  if(!m||m.year!==g.year||g.phase!=="offseason"||!m.sheets.some(x=>!x.result))return;
  m.day++;
  for(const s of m.sheets){
    if(s.result||s.due>m.day)continue;
    const {owner,p}=rights(g,s.player);
    const match=!!owner&&!!p&&owner.id!==g.user&&summerRoom(g,owner)>=s.salary&&
      s.salary<=negotiationAsk(g,owner,p)*(p.tradeRequest?1.02:p.age<=23?1.23:1.11);
    decide(g,s,match);
  }
}
export function prepareSummer(g:Game){
  if(g.competition||g.phase!=="offseason"||g.draft?.status!=="complete"||g.summerMarket?.year===g.year)return;
  closeBuyoutDay(g);
  const wages=g.teams.flatMap(t=>t.players.map(p=>p.salary));
  const average=wages.reduce((s,n)=>s+n,0)/Math.max(1,wages.length);
  g.offerBase??=Math.max(.1,average);
  const m:SummerMarket={year:g.year,day:0,index:Math.max(1,average/g.offerBase),qualified:[],sheets:[]};
  g.summerMarket=m;
  // Model qualifying tenders in the compressed offseason. Do not spend
  // next season's room twice on a roster full of expiring deals.
  for(const team of g.teams){
    let available=summerRoom(g,team);
    const candidates=[...team.players,...team.farm??[]].filter(p=>groupTwo(g,p)).sort((a,b)=>b.ovr-a.ovr);
    for(const p of candidates){
      const qo=qualifyingOffer(g,p);
      if(qo>available||qo>Math.max(negotiationAsk(g,team,p)*1.25,1.3)||p.ovr<60)continue;
      available-=qo;m.qualified.push(p.id);
    }
  }
  // Rare, targeted hostile bid when a young top-six or top-four player
  // would actually improve another club. Never use an acquired pick.
  if((g.seed>>>0)%5!==0)return;
  const targets=m.qualified.map(id=>rights(g,id)).filter(x=>x.p&&x.p.ovr>=76&&x.p.age<=25).sort((a,b)=>b.p!.ovr-a.p!.ovr);
  for(const {owner,p} of targets){
    if(!owner||!p)continue;
    for(const team of g.teams){
      if(team===owner||team.id===g.user)continue;
      const unit=unitOf(p);
      const depth=team.players.filter(q=>unitOf(q)===unit).sort((a,b)=>b.ovr-a.ovr)[{G:0,D:3,F:5}[unit]];
      if(depth&&p.ovr<depth.ovr+4)continue;
      const salary=Math.ceil(negotiationAsk(g,owner,p)*1.14*100)/100;
      if(!sheetQuote(g,owner,p,salary,3,team.id).issue){submitSheet(g,p.id,salary,3,team.id);return}
    }
  }
}
export function finishSummer(g:Game){
  prepareSummer(g);
  const market=g.summerMarket;
  if(!market)return;
  for(let i=0;i<7&&market.sheets.some(s=>!s.result);i++)nextMarketDay(g);
  for(const id of market.qualified){
    const {owner,p}=rights(g,id);
    if(!owner||!p||!groupTwo(g,p))continue;
    const salary=qualifyingOffer(g,p);
    if(salary>summerRoom(g,owner)+1e-8)continue;
    p.extension={start:g.year+1,years:1,salary};
    recordContract(g,owner.id,{...p,salary,years:1,contractExtras:undefined,tradeProtection:undefined},"extend",summerDate(g));
  }
  g.summerMarket=undefined;
}
