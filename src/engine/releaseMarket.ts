import {leaveRoom} from "./playerOutlook";
import {nhlBlock,assignmentBlock} from "./nhlReserve";
import {openMarket,developmentAge} from "./expandedRules";
import type {Game,Player,Team} from "./types";
import {clubLeague,destinationClubs,applicableClause,reportedExit,setClause,aiReleaseClause} from "./releaseClauses";
import {autoLines, rankTeams} from "./database";
import {salaryTotal,askingSalary} from "./contracts";
import {coverFor,detachPlayer} from "./buyouts";
import {capCharge} from "./cap";
import {internationalClosed,recordTransfer,transferAccount,tradeDeadlineDate,waiverWindow} from "./leagueMarket";
import {licenceBlock,localBlock,noteMove} from "./registration";
import {funds,localPay,payrollLimit,usdPerEuro,roundMoney,foreignDemand} from "./europePay";
import {leagueIds,leagues,playingLeague,type LeagueId} from "./worldRules";
import {stableHash} from "./potential";
import {tx} from "./text";

// Other leagues use the same roster snapshots as the international market.
// Leave a real player record there, so he can be followed or approached later.
export function foreignExit(g:Game,from:Team,p:Player,id:string,date:string){
  const league=clubLeague(g,id);
  if(!g.competition || !league || !openMarket(league,g.competition) || p.age>(developmentAge(league)??Infinity) || !g.teams.includes(from) ||
    !from.players.includes(p)||assignmentBlock(g,p)||p.injury>0||p.extension||!p.years||
    g.contractHistory?.some(h=>h.playerId===p.id&&h.date===date)||
    g.phase!=="regular"||internationalClosed(g,date)||waiverWindow(g,date)||
    date>tradeDeadlineDate(g.year,league==="NHL"?undefined:league)||
    g.transferBook?.some(x=>x.year===g.year&&x.playerId===p.id&&x.from!=="@bonus"))return;
  const nhl=league==="NHL";
  const clause=applicableClause(p,league,nhl?id.slice(4):id);
  if(!clause&&!(nhl&&reportedExit(p,g.year)))return;
  const dest=destinationClubs(g,league).find(c=>c.id===id);
  if(!dest)return;
  const {required,replacement}=coverFor(from,p);
  if(required&&!replacement || localBlock(g,from,[p],replacement?[replacement]:[]) ||
    replacement&&salaryTotal(from)-capCharge(p)+capCharge(replacement)>payrollLimit(g,from)+1e-8)return;
  const rating=p.ovr-(p.formAdjustment??0);
  const relative=rating-(nhl?77:leagues[league].level);
  if(relative < (p.age<=23?-3:-1))return;
  if((nhl&&p.age<20)||nhlBlock(g,p,nhl?id.slice(4):id,date,nhl))return;
  const next=nhl?roundMoney(Math.max(.9,.95+.16*relative)):localPay(league,relative,p.age);
  const euros=nhl?next/usdPerEuro:next;
  // The agent must want the move and the buyer must be able to justify the fee.
  const fee=clause?.fee??0;
  if(!nhl&&fee>leagues[league].cap*.1)return;
  if(euros<p.salary*(p.tradeRequest?.93:1.04)||fee>euros*(p.age<25?1.9:1.4))return;
  const partner=g.pyramid?.other.find(t=>t.id===id);
  if(partner&&(partner.players.length>=30||licenceBlock(g,partner,p)||localBlock(g,partner,[],[p])||
    salaryTotal(partner)+next>payrollLimit(g,partner)||transferAccount(g,partner).available<fee))return;
  const years=p.age<29?2:1;
  noteMove(g,from,[p],[],date);
  detachPlayer(g,from,p,replacement);
  delete p.euroOpening;delete p.contractExtras;leaveRoom(p);
  p.currentClub=partner?id:dest.name;
  p.league=nhl?"NHL":playingLeague(league);
  p.firstPaidSeason=g.year;p.contractSource="generated";p.contractType=nhl?"NHL":"international";
  p.contractStatus=nhl&&p.age+years<27?"RFA":"UFA";
  p.salary=next;p.years=years;p.contractExpiryYear=g.year+years;p.contractRemainingValue=roundMoney(next*years);
  setClause(p,nhl?undefined:aiReleaseClause(g,partner??{id},p,years,next));
  if(partner){
    const used=new Set([...partner.players,...partner.farm??[]].map(x=>x.number));
    if(used.has(p.number))p.number=Array.from({length:99},(_,i)=>i+1).find(n=>!used.has(n))??p.number;
    partner.players.push(p);autoLines(partner);
  }else{
    (g.internationalMarket??=[]).unshift({
      departedTo:id,player:p,club:dest.name,league:p.league,contractUntil:p.contractExpiryYear,
      transferStatus:"rights-restricted",desiredSalary:foreignDemand(g,p,askingSalary(p,g),euros,false),
      releaseRate:1,desiredYears:years,desiredRole:"rotation",adaptationRisk:12,agentLeverage:50,
      competingOffers:1,scouted:15
    });
  }
  recordTransfer(g,p,from.id,partner?id:"@"+dest.name,fee,0,date,true);
  rankTeams(g);
  const message=p.name+" · "+from.name+" → "+dest.name+" · "+
    (clause?tx(g,"Отступные ","Release clause ")+funds(fee,g):tx(g,"Опция перехода в НХЛ","NHL exit option"));
  g.news.unshift(message);
  return message;
}

// Review each player's market a few times per season. Stable rolls make a reload
// or a second call on the same date unable to manufacture a different destination.
export function reviewForeignExits(g:Game,date:string){
  if(!g.competition || g.round<4 || g.round%6!==4 || internationalClosed(g,date))return;
  for(const t of g.teams){
    for(const p of t.players){
      const c=p.releaseClause, option=reportedExit(p,g.year);
      if(!c&&!option)continue;
      const hash=stableHash([g.seed,p.id,g.year,g.round,"foreign-release"].join(":"));
      if(hash%1000>=(p.tradeRequest?115:option?35:18))continue;
      let id:string|undefined;
      if(c?.scope==="club")id=c.target;
      else {
        const choices=leagueIds.filter(l=>openMarket(l,g.competition)&&p.age<=(developmentAge(l)??Infinity)&&leagues[l].level>=leagues[g.competition!].level);
        const league:LeagueId|"NHL"=option?"NHL":c?.scope==="league"?c.target:
          choices[Math.floor(hash/1000)%choices.length]??"NHL";
        if(league===g.competition)continue;
        const teams=destinationClubs(g,league);
        id=teams[Math.floor(hash/10000)%teams.length]?.id;
      }
      if(!id)continue;
      const message=foreignExit(g,t,p,id,date);
      if(message)return {club:t.id,message};
    }
  }
}
