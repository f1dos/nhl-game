import {assignmentBlock} from "./nhlReserve";
import {clubCost,payrollLimit,wageMarkets,wageMin} from "./europePay";
import {northCareer} from "./expandedRules";
import {regulatedKhl} from "./khlFinance";
import type { Game, Player, Team } from "./types";
import { retainedByClub } from "../data/annual-contracts";
import { applyAnnualContract } from "./annualContract";
import { capCharge, fixedCharge, underKhlCap } from "./cap";
import { chargeFor } from "./leagueMarket";
import { juniorRestriction, nextCap, nhlMinimum } from "./dealRules";

// Millions of USD. The published lower limits go with the default
// upper limits. For a custom cap the planning line scales proportionally.
export function nhlPayrollFloor(cap:number){
  return Math.round(cap * (cap===104?76.9/104:83.9/113.5)*100)/100;
}

// Replacement relief changes the spending ceiling temporarily. It is not
// a reason to commit to another permanent contract to reach the lower limit.
const fullCharge=(p:Player)=>capCharge(p.injuryStatus==="LTIR"?{...p,injury:0}:p);
const fullCost=(players:Player[])=>players.reduce((sum,p)=>sum+fullCharge(p),0);
export function fullStrengthPay(t:Team){
  return Math.round(1e6*(fullCost(t.players)+fixedCharge(t)))/1e6;
}

export const unitOf=(p:Player)=>p.pos==="D"||p.pos==="G"?p.pos:"F";
export const nhlAI=(g:Game,t:Team)=>!g.competition && t.id!==g.user;
export const europeanAI=(g:Game,t:Team)=>!!g.competition&&!northCareer(g.competition)&&t.id!==g.user;
// In a standalone AHL career the roster is not the NHL affiliate pool.
// Senior clubs still have to budget their own emergency replacements.
export const independentProAI=(g:Game,t:Team)=>t.id!==g.user&&
  (g.competition==="AHL"||g.competition==="ECHL"||g.competition==="LNAH"||g.competition==="PWHL");

// Only permanent salaries can fund a reduction at the deadline. Temporary
// call-ups leave when the injured player returns, even if the club has
// already spent their cap hit in a trade. Traded arrivals stay on the roster.
export function keepsPayrollFloor(g:Game,t:Team,outgoing:Player[],incoming:Player[]){
  if(!nhlAI(g,t) || g.phase!=="regular")return true;
  const saved=fullCost(outgoing)-fullCost(incoming);
  if(saved<=1e-6)return true;
  const temporary=new Set<string>();
  for(const s of g.coverLog??[]){
    if(!s.returned && s.year===g.year && s.team===t.id)temporary.add(s.player);
  }
  const permanent=(p:Player)=>!temporary.has(p.id);
  const reduction=temporary.size?fullCost(outgoing.filter(permanent))-fullCost(incoming):saved;
  if(reduction<=1e-6)return true;
  const roster=temporary.size?t.players.filter(permanent):t.players;
  return fullCost(roster)+fixedCharge(t)-reduction>=nhlPayrollFloor(g.rules.cap)-1e-6;
}
// Plan two defence pairs, one forward line plus a spare, and a goalie.
// This affects new deals and renewals only. AHL-only deals remain in force.
export const depthQuota={F:4,D:4,G:1};
export const readyForCall=(g:Game,p:Player)=>!p.loan&&!p.injury&&p.years>0&&p.contractType!=="AHL"&&!juniorRestriction(p,g.year)&&!assignmentBlock(g,p);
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
  const year=g.year+offset,cap=g.competition&&!regulatedKhl(g)?payrollLimit(g,t):offset?nextCap(g):g.rules.cap;
  const minimum=g.competition?wageMin(g.competition):nhlMinimum(year);
  const counts={F:0,D:0,G:0};
  let committed=offset ? chargeFor(t,year)+
    (g.realTradeSnapshot?(retainedByClub[t.id]?.[year]??0)/1e6:0) : fixedCharge(t);
  if(offset && (t.returningCharge||t.khlYear)){
    // Count the returning player as well as his cost. A deal with one year
    // left after the loan does not tie up the following summer as well.
    for(const host of g.teams)for(const p of host.players){
      if(p.loan?.parent!==t.id||p.loan.reserve||p.years<=offset)continue;
      committed+=underKhlCap(p,t.khlYear?year:undefined,clubCost(p));
      counts[unitOf(p)]++;
    }
  }
  for(const p of players){
    const salary=projectedCharge(p,year,offset);
    if(salary===undefined)continue;
    counts[unitOf(p)]++;
    committed+=underKhlCap(p,t.khlYear?year:undefined,salary);
  }
  const holes=units.reduce((s,u)=>s+Math.max(0,floorSeats[u]-counts[u]),0);
  const extra=Number(counts.F<13)+Number(counts.D<7);
  const fill=round((holes+extra)*minimum);
  return {year,cap,committed:round(committed),counts,holes,fill,buffer,
    room:round(cap-committed-fill-buffer)};
}

/** Project actual commitments, replacement wages and emergency room separately.
 * The replacement allowance is a planning estimate, not a second cap charge. */
export function europeanPlan(g:Game,t:Team,offset:number,players=t.players){
  const id=g.competition!;
  const plan=payrollYear(g,t,offset,players,0);
  const median=wageMarkets[id][1]/1000;
  const low=wageMin(id);
  const depthWage=Math.max(low,Math.min(median*.48,plan.cap/45));
  const buffer=round(independentProAI(g,t)
    ?Math.min(plan.cap*.085,Math.max(2*low,2*median))
    :Math.min(plan.cap*.045,Math.max(2*low,median*.8)));
  const fill=round(plan.holes*depthWage);
  return {...plan,buffer,fill,room:round(plan.cap-plan.committed-buffer-fill)};
}

// Compare like for like. Teams already short of space may shed salary, but
// cannot worsen an existing shortfall. No future increase is assumed beyond
// the game's published cap. A mandatory vacancy may use the last of the room.
export function reservePressure(g:Game,t:Team,proposed:Player[],start=0){
  if(europeanAI(g,t)||independentProAI(g,t)){
    let pressure=0;
    for(let offset=start;offset<=2;offset++){
      const after=europeanPlan(g,t,offset,proposed);
      if(after.room>=-1e-6)continue;
      const before=europeanPlan(g,t,offset);
      const loss=Math.min(0,before.room)-after.room;
      if(loss>1e-6)pressure=Math.max(pressure,loss/Math.max(.000001,after.buffer));
    }
    return Math.min(1,pressure);
  }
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
  if(!nhlAI(g,t)&&!europeanAI(g,t)&&!independentProAI(g,t))return true;
  const start=Number(renewal||g.phase==="offseason");
  const proposed=t.players.filter(x=>x!==replace && x.id!==p.id);
  proposed.push({...p,salary,years,extension:undefined,firstPaidSeason:g.year+start,
    euroOpening:undefined,contractSource:"generated",contractType:g.competition?"international":"NHL"});
  return fitsPlan(g,t,proposed,start);
}
