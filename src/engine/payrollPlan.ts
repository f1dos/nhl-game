import {clubCost,payrollLimit,wageMin} from "./europePay";
import type { Game, Player, Team } from "./types";
import { retainedByClub } from "../data/annual-contracts";
import { applyAnnualContract } from "./annualContract";
import { capCharge, fixedCharge } from "./cap";
import { chargeFor } from "./leagueMarket";
import { juniorRestriction, nextCap, nhlMinimum } from "./dealRules";

export const unitOf=(p:Player)=>p.pos==="D"||p.pos==="G"?p.pos:"F";
export const nhlAI=(g:Game,t:Team)=>!g.competition && t.id!==g.user;
// Plan two defence pairs, one forward line plus a spare, and a goalie.
// This affects new deals and renewals only. AHL-only deals remain in force.
export const depthQuota={F:4,D:4,G:1};
export const readyForCall=(g:Game,p:Player)=>!p.loan&&!p.injury&&p.years>0&&p.contractType!=="AHL"&&!juniorRestriction(p,g.year);
const units=["F","D","G"] as const;
const floorSeats={F:12,D:6,G:2};
const round=(n:number)=>Math.round(n*1e6)/1e6;

// A planning target, never a new cap rule. Budget for two simultaneous recalls
// at real affiliate costs, with a fallback while the farm roster is incomplete.
export function recallFund(g:Game,t:Team,offset=0){
  if(g.competition)return 0;
  const min=nhlMinimum(g.year+offset);
  const costs=units.map(u=>{
    const suitable=t.farm?.filter(p=>unitOf(p)===u && readyForCall(g,p)&&p.years>offset);
    const cheapest=Math.min(...(suitable??[]).map(p=>capCharge(p)));
    return Math.max(min,Math.min(min*1.65,cheapest));
  }).sort((a,b)=>b-a);
  return round(Math.max(2.4*min,costs[0]+costs[1]));
}

// The current-season cap includes actual LTIR treatment. A lasting commitment
// must also work when that player returns and the replacement allowance ends.
function projectedCharge(p:Player,year:number,offset:number){
  if(!offset)return p.firstPaidSeason && p.firstPaidSeason>year ? undefined :
    capCharge(p.injuryStatus==="LTIR"?{...p,injury:0}:p);
  if(p.loan)return;
  if(p.extension && p.extension.start<=year)
    return year<p.extension.start+p.extension.years?p.extension.salary:undefined;
  const deferred=p.firstPaidSeason!==undefined&&p.firstPaidSeason>year-offset;
  if(p.years<=offset-Number(deferred))return;
  if(p.contractSource==="capwages"&&p.annualContractKey){
    const future={...p,injury:0};
    if(applyAnnualContract(future,p.annualContractKey,year))return capCharge(future);
  }
  return clubCost(p);
}

export function payrollYear(g:Game,t:Team,offset:number,players=t.players,buffer=recallFund(g,t,offset)){
  const year=g.year+offset,cap=g.competition?payrollLimit(g,t):offset?nextCap(g):g.rules.cap;
  const minimum=g.competition?wageMin(g.competition):nhlMinimum(year);
  const counts={F:0,D:0,G:0};
  let committed=offset ? (t.returningCharge??0)+chargeFor(t,year)+
    (g.realTradeSnapshot?(retainedByClub[t.id]?.[year]??0)/1e6:0) : fixedCharge(t);
  for(const p of players){
    const salary=projectedCharge(p,year,offset);
    if(salary===undefined)continue;
    counts[unitOf(p)]++;
    committed+=salary;
  }
  const holes=units.reduce((s,u)=>s+Math.max(0,floorSeats[u]-counts[u]),0);
  const extra=Number(counts.F<13)+Number(counts.D<7);
  const fill=round((holes+extra)*minimum);
  return {year,cap,committed:round(committed),counts,holes,fill,buffer,
    room:round(cap-committed-fill-buffer)};
}

// Compare like for like. Teams already short of space may shed salary, but
// cannot worsen an existing shortfall. No future increase is assumed beyond
// the game's published cap. A mandatory vacancy may use the last of the room.
export function reservePressure(g:Game,t:Team,proposed:Player[],start=0){
  if(!nhlAI(g,t))return 0;
  let pressure=0;
  for(let offset=start;offset<=2;offset++){
    const buffer=recallFund(g,t,offset);
    const next=payrollYear(g,t,offset,proposed,buffer);
    if(next.room>=-1e-6)continue;
    const previous=payrollYear(g,t,offset,t.players,buffer).room;
    const loss=Math.min(0,previous)-next.room;
    if(loss>1e-6)pressure=Math.max(pressure,loss/buffer);
  }
  return Math.min(1,pressure);
}

export function fitsPlan(g:Game,t:Team,proposed:Player[],start=0){
  return reservePressure(g,t,proposed,start)===0;
}

export function canBudgetDeal(g:Game,t:Team,p:Player,salary:number,years:number,
    replace?:Player,renewal=false){
  if(!nhlAI(g,t))return true;
  const start=Number(renewal||g.phase==="offseason");
  const proposed=t.players.filter(x=>x!==replace && x.id!==p.id);
  proposed.push({...p,salary,years,extension:undefined,firstPaidSeason:g.year+start,
    contractSource:"generated",contractType:"NHL"});
  return fitsPlan(g,t,proposed,start);
}
