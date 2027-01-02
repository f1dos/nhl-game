import {assignmentBlock} from "./nhlReserve";
import {protectKhlWage} from "./khlWage";
import {checkedExtras,paySigningFee,type Extras} from "./contractExtras";
import {summerRoom} from "./offerSheets";
import {leaveRoom} from "./playerOutlook";
import {khlRolePrice,khlTarget,khlPayroll,regulatedKhl} from "./khlFinance";
import {campFit} from "./proReadiness";
import {europeanSenior} from "./europeMinutes";
import {promote,firstWage,academyPath} from "./academy";
import {hostedNhlPlayer,loanConflict} from "./nhlReserve";
import {developmentAge} from "./expandedRules";
import {agentProtection,agreeProtection,minorVeto,type TradeProtection} from "./tradeProtection";
import {aiReleaseClause,clauseWage,setClause,validateClause,type ReleaseClause} from "./releaseClauses";
import {funds,developmentSupport} from "./europePay";
import {localPay, payrollLimit, clubCost, roundMoney, wageRound, firstTeamTarget, wageMarkets} from "./europePay";
import { canBudgetDeal, depthQuota, europeanAI, europeanPlan, independentProAI, nhlAI, payrollYear, readyForCall, nhlPayrollFloor, fullStrengthPay } from "./payrollPlan";
import { juniorRestriction } from "./dealRules";
import {termLimit,contractMinimum,signingCharge,wageFloor, nextCap, signingCap} from "./dealRules";
import {licenceBlock,noteMove} from "./registration";
import {tx} from "./text";
import {blockedRegistration,chargeFor} from "./leagueMarket";
import {domesticLevel} from "./domesticBalance";
import {fixedCharge} from "./cap";
import { leagues } from "./worldRules";
import { retainedByClub } from "../data/annual-contracts";
import { applyAnnualContract } from "./annualContract";
import {recordContract} from "./contractLedger";
import { capCharge, rosterCharge } from "./cap";
import type { Game, Player, Team, Position } from "./types";
import { autoLines } from "./database";
import { contractStrategyFactor } from "./strategy";
export const CONTRACT_RULES = {
  minimumSalary: 0.8,
  maxYears: 7,
  maxRoster: 30,
};
export const salaryTotal = (t: Team) => rosterCharge(t.players,t.khlYear) + fixedCharge(t);
export const maxContractSalary = (cap: number) => cap<20 ? roundMoney(cap*.2) : Math.floor(cap * 20 + 1e-8) / 100;

// The two largest opening NHL cap hits are $18M and $17M on a $104M cap.
// Price the *next* contract as a share of the cap. A signed deal, a hot
// streak or a club overpaying for one player should not move the whole market.
function nhlStarFloor(rating: number, cap: number) {
  if (rating < 90) return 0;
  const atOpeningCap = rating < 92 ? 14 + (rating - 90) * 1.5
    : rating < 93 ? 17 + (rating - 92)
    : 18 + (rating - 93) * 0.5;
  return atOpeningCap * cap / 104;
}

export function askingSalary(p: Player, g?: Game, teamId?: string, cap = g?.rules.cap ?? 104, competition = g?.competition) {
  const rating = p.ovr - (p.formAdjustment ?? 0);
  const skills = p.attributes;
  const specialist = p.pos === "G" ? skills.reflexes : p.pos === "D" ? skills.defensivePosition : skills.shooting;
  const skillFactor = 1 + Math.max(-0.04, Math.min(0.04, ((specialist ?? rating) - rating) / 200));
  const ageFactor = p.age < 25 ? 0.95 : p.age > 34 ? 0.90 : 1;
  const fit = g && teamId ? contractStrategyFactor(g, teamId, p.age) : 1;
  if(competition){
    const level=leagues[competition].level-(g?.teams[0]?.leagueRatingOffset??0);
    const team=g?.teams.find(t=>t.id===teamId);
    const means=team?Math.pow(firstTeamTarget(team,competition)*1000/wageMarkets[competition][3],.3):1;
    const local=localPay(competition,rating-level,p.age,skillFactor*fit*means);
    const value=competition==="KHL"&&team&&g ? khlRolePrice(team,p,local,g.year):local;
    // Do not turn the entire first line into maximum earners at renewal.
    if(p.euroOpening&&p.years>0&&team?.players.includes(p)){
      const growth=Math.max(-4,Math.min(6,rating-(p.seasonOpeningOverall??rating)));
      const reference=clubCost(p)*(p.age>=36?.86:p.age<=25?1.06:1)*(1+growth*.055);
      const blended=wageRound(reference*.7+value*.3,competition);
      return Math.max(contractMinimum(g!,p),Math.min(roundMoney(cap*.2),blended));
    }
    return Math.max(contractMinimum(g!,p),Math.min(roundMoney(cap*.2),value));
  }
  const min=g?wageFloor(g):CONTRACT_RULES.minimumSalary;
  if(rating<=62)return min;
  const quality=(rating-62)/33;
  // Scale veteran and middle-six bids with the cap as well as star deals.
  // Entry-level contracts are quoted separately.
  // Depth players command part of the rising cap as well. Peak leverage
  // is in the market for proven regulars. Avoid carrying an ELC discount
  // through a player's entire prime, or compounding the premium on stars.
  const leverage=Math.max(0,Math.min(1,(rating-64)/9,(89-rating)/9));
  const service=p.age<23?.32:p.age<=25?.75:p.age>=35?.58:1;
  const salary = min + cap * (0.145 * quality ** 2.05 + .0096*leverage*service) * skillFactor * ageFactor * fit;
  const minimum = nhlStarFloor(rating, cap);
  return Math.min(maxContractSalary(cap), Math.round(Math.max(salary, minimum, min) * 100) / 100);
}
export function nextSeasonCost(g:Game,p:Player,cash=false) {
  if(!cash&&!signingCharge(g,p,1,true))return 0;
  const next=g.year+1;
  if(p.loan)return 0;
  if(p.extension)return p.extension.salary;
  if(p.years<=1 && p.firstPaidSeason!==next)return 0;
  if(!g.competition && p.contractSource==="capwages" && p.annualContractKey){
    const projection={...p};
    if(applyAnnualContract(projection,p.annualContractKey,next))return capCharge({...projection,injury:0});
  }
  return clubCost(p);
}
export function committedNextSeason(g:Game,team:Team){
  const next=g.year+1;
  const retained=g.realTradeSnapshot?(retainedByClub[team.id]?.[next]??0)/1e6:0;
  let committed=(team.returningCharge??0)+chargeFor(team,next)+retained;
  for(const p of team.players)committed+=nextSeasonCost(g,p);
  return Math.round(committed*1e6)/1e6;
}

// July signings use the same payroll year in the offer, approval and signing steps.
export function signingPayroll(g:Game,team:Team){
  return g.phase==="offseason"?committedNextSeason(g,team):salaryTotal(team);
}

export function canRenew(p: Player, g: Game) {
  if(g.summerMarket?.sheets.some(s=>!s.result&&s.player===p.id))return false;
  if(g.waivers?.some(w=>w.player===p.id))return false;
  if(p.age>=(developmentAge(g.competition)??Infinity))return false;
  if(p.extension||p.firstPaidSeason===g.year+1||assignmentBlock(g,p)||hostedNhlPlayer(g,p))return false;
  return p.years === 1 || !!g.playerRequests?.requests.some(r => r.playerId === p.id &&
    r.type === "contract" && r.context.askingAav && r.season === g.year && ["open","accepted"].includes(r.status) && p.salary < r.context.askingAav);
}

export function negotiationAsk(g: Game, t: Team, p: Player) {
  const request = g.playerRequests?.requests.find(r=>r.type==="contract" && r.playerId===p.id && r.season===g.year && ["open","accepted"].includes(r.status));
  const track=g.competition?Math.min(roundMoney(g.rules.cap*.2),wageRound(clubCost(p)*(p.age>=35?.76:p.age<=25?1.03:.91),g.competition)):0;
  return Math.max(track,askingSalary(p,g,t.id),contractMinimum(g,p,p.years===1),request?.context.askingAav??0);
}

export function signContract(
  g: Game,
  teamId: string,
  playerId: string,
  years: number,
  salary: number,
  renewal = false,
  date = g.calendar?.date,
  releaseClause?: ReleaseClause,
  protection?: TradeProtection,
  extras?:Extras,
) {
  const t = g.teams.find((t) => t.id === teamId);
  if (!t) throw Error("Unknown team");
  const owned = t.players.find((p) => p.id === playerId),
    free = g.freeAgents?.find((p) => p.id === playerId),
    p = owned || free;
  if (!p) throw Error("Player unavailable");
  if(free||assignmentBlock(g,p,date)||hostedNhlPlayer(g,p)){
    const lock=loanConflict(g,p,date);
    if(lock)throw Error(lock);
  }
  if(free){
    const reason=blockedRegistration(g,t,p,[],date);
    if(reason)throw Error(reason);
  }
  if (
    !Number.isInteger(years) ||
    years < 1 ||
    years > termLimit(g,!!owned||renewal) ||
    !Number.isFinite(salary) ||
    salary < contractMinimum(g,p,owned?.years===1) ||
    salary > g.rules.cap * 0.2 + 1e-8
  )
    throw Error("Invalid contract terms");
  if (owned && (!canRenew(owned,g) || (owned.years > 1 && years < owned.years)))
    throw Error("Only expiring contracts can be renewed");
  if (!owned && t.players.length >= CONTRACT_RULES.maxRoster)
    throw Error("Roster is full");
  const deferred=owned?.years===1;
  const contractExtras=checkedExtras(g,t,p,salary,extras,deferred);
  if(!g.competition&&(deferred||g.phase==="offseason")&&g.summerMarket&&summerRoom(g,t)<salary-1e-8)
    throw Error(tx(g,"Часть бюджета зарезервирована под оффер-шит","Cap room is reserved for an offer sheet"));
  if(deferred && committedNextSeason(g,t)+signingCharge(g,p,salary,true)>(g.competition&&!regulatedKhl(g)?payrollLimit(g,t):nextCap(g))+1e-8)
    throw Error(tx(g,"Превышен бюджет следующего сезона","Next season payroll exceeded"));
  if (!deferred &&
    (owned ? salaryTotal(t) - capCharge(owned,owned.salary,t.khlYear) + capCharge(p,salary,t.khlYear) : signingPayroll(g,t) + signingCharge(g,p,salary)) >
    (owned?payrollLimit(g,t):signingCap(g,t)) + 1e-8
  )
    throw Error("Salary cap exceeded");
  const tradeProtection=agreeProtection(g,p,t.id,years,g.year+Number(deferred||g.phase==="offseason"),protection);
  const clause=releaseClause??aiReleaseClause(g,t,p,years,salary);
  validateClause(g,teamId,clause);
  const baseAsk=owned ? negotiationAsk(g,t,p) : askingSalary(p,g,teamId);
  const ask=clauseWage(g,p,years,baseAsk,contractMinimum(g,p,!!deferred),clause);
  if (salary < ask) throw Error(`Counteroffer: ${funds(ask,g)}`);
  paySigningFee(g,t,p,contractExtras);
  if(deferred){
    p.extension={...(tradeProtection?{tradeProtection}:{}),...(clause?{releaseClause:{...clause}}:{}),start:g.year+1,salary:g.competition?roundMoney(salary):wageRound(salary),years};
    if(contractExtras)p.extension.contractExtras=contractExtras;
    recordContract(g,t.id,{...p,tradeProtection,contractExtras,releaseClause:clause,salary:p.extension.salary,years},"extend",date);
    g.news.unshift(teamId+" · "+p.name+" · "+tx(g,"Продление с ","Extension from ")+(g.year+1)+" · "+years+" × "+funds(p.extension.salary,g));
    return;
  }
  p.tradeProtection=tradeProtection;
  p.contractExtras=contractExtras;
  setClause(p,clause);
  delete p.euroOpening;
  p.salary = g.competition?roundMoney(salary):wageRound(salary);
  p.years = years;
  p.contractSource = "generated";
  p.firstPaidSeason = g.year+Number(g.phase==="offseason");
  p.contractExpiryYear = p.firstPaidSeason + years;
  // The card shows the status at expiry. Keep non-NHL league rules separate.
  const ageAtExpiry = p.age + years + Number(g.phase==="offseason");
  p.contractStatus = !g.competition && ageAtExpiry < 27 ? "RFA" : "UFA";
  p.contractRemainingValue = roundMoney(p.salary * years);
  if (free) {
    delete p.unsignedSeasons;
    p.currentClub=t.id;
    leaveRoom(p);
    p.contractType = g.competition ? "international" : "NHL";
    p.league=g.competition?t.players[0]?.league??p.league:"NHL";
    const taken=new Set([...t.players,...t.farm??[]].map(x=>x.number));
    if(!p.number||taken.has(p.number))p.number=Array.from({length:98},(_,i)=>i+1).find(n=>!taken.has(n))??1;
    g.freeAgents = g.freeAgents!.filter((x) => x.id !== p.id);
    t.players.push(p);
    if(!renewal)noteMove(g,t,[],[p]);
  }
  recordContract(g,t.id,p,owned || renewal ? "extend" : "sign",date);
  g.news.unshift(`${teamId}: ${p.name} — ${years} yr / ${funds(p.salary,g)}`);
}
// Value a player against the club's actual positional depth and competitive window.
export function rosterFit(team: Team, p: Player, plan = team.aiProfile?.strategy) {
  const rating = p.ovr - (p.formAdjustment ?? 0);
  const peers = team.players.filter(x => x.id !== p.id && x.pos === p.pos)
    .map(x => x.ovr - (x.formAdjustment ?? 0)).sort((a,b)=>b-a);
  const slots = p.pos === "G" ? 2 : p.pos === "D" ? 6 : 4;
  const level=team.competition?domesticLevel(team):75;
  const baseline = peers[Math.min(peers.length,slots)-1] ?? (team.competition?level-4:65);
  const need = Math.min(5,Math.max(0,slots-peers.length)*2) + (rating-baseline)*0.45;
  const rebuilding = plan === "draft-lottery" || (team.record.gp >= (team.competition?8:20) &&
    team.record.pts < team.record.gp*.425*(team.competition?leagues[team.competition].points:2));
  const upside = p.age < 26 ? Math.min(10,Math.max(0,p.potential-rating)) : 0;
  if (rebuilding) return need + upside*0.8 + (p.age < 26 ? 4 : -Math.max(0,p.age-28));
  return need + upside*0.25 + (rating-level)*(plan === "stanley-cup" ? 0.55 : 0.25);
}

export function expireContracts(g: Game, previousPlan = g.franchiseStrategy, slides?:ReadonlySet<string>) {
  const owners = new Map<Player,Team>();

  g.freeAgents ??= [];
  for (const t of g.teams) {
    t.buyoutCharge=chargeFor(t,g.year);
    if (g.realTradeSnapshot) t.retainedSalary = (retainedByClub[t.id]?.[g.year] ?? 0) / 1e6;
    t.farm ??= [];
    for (const p of [...t.players, ...t.farm]) {
      if(p.firstPaidSeason===g.year)continue;
      if(slides?.has(p.id)){
        p.contractExpiryYear=g.year+p.years;
        continue;
      }
      if(p.extension && p.extension.start<=g.year){
        const {salary,years}=p.extension;
        delete p.euroOpening;
        p.firstPaidSeason=g.year;p.years=years;p.salary=salary;p.contractExpiryYear=g.year+years;
        p.contractSource="generated";p.contractStatus=!g.competition&&p.age+years<27?"RFA":"UFA";
        p.contractType=g.competition?"international":"NHL";
        p.contractRemainingValue=roundMoney(salary*years);
        p.tradeProtection=p.extension.tradeProtection;
        p.contractExtras=p.extension.contractExtras;
        setClause(p,p.extension.releaseClause);
        delete p.extension;
        continue;
      }
      if (p.contractSource === "capwages" && p.annualContractKey && applyAnnualContract(p, p.annualContractKey, g.year)) continue;
      p.years = Math.max(0, p.years - 1);
      if(!p.years){delete p.releaseClause;delete p.tradeProtection;delete p.contractExtras;}
      p.contractRemainingValue = roundMoney(p.salary * p.years);
    }
    for (const p of t.players.filter(p => !p.years)) {
      owners.set(p,t);
      g.freeAgents.push(p);
    }
    t.players = t.players.filter((p) => p.years > 0);
    // Retain affiliate depth before exposing excess players to the open market.
    for (const unit of units) {
      const depth = t.farm.filter((p) => group(p) === unit);
      const signed = depth.filter((p) => p.years > 0).length;
      let need=nhlAI(g,t) ? depthQuota[unit]-depth.filter(p=>readyForCall(g,p)).length : 0;
      for (const p of depth
        .filter((p) => !p.years && !p.loan && !hostedNhlPlayer(g,p) && p.ovr < (g.competition?domesticLevel(t)+2:75))
        .sort(rank)
        .slice(0, Math.max(0, (g.competition ? reserve[unit] : affiliate[unit]) - signed))) {
        const cover=need>0 && !p.injury && !juniorRestriction(p,g.year);
        affiliateContract(p, g, cover);
        if(cover)need--;
        recordContract(g,t.id,p,"extend");
      }
    }
    g.freeAgents.push(...t.farm.filter((p) => !p.years));
    t.farm = t.farm.filter((p) => p.years > 0);
    if(g.competition==="KHL")for(const p of [...t.players,...t.farm])protectKhlWage(p,g.year);
    registerRoster(t, g.rules.cap);
  }
  if(g.competition){
    // Local transfer decisions follow squad needs, not the NHL renewal quota.
    // The manager explicitly renews their own expiring players.
    const renewalPool=[...owners].filter(([p,t])=>t.id!==g.user && !p.tradeRequest &&
      (p.ovr>=domesticLevel(t) || p.age<25 || p.id===t.captainId));
    const eligible=new Set(renewalPool.map(([p])=>p));
    recruit(g,owners,renewalPool.length,previousPlan,eligible);
    for(const t of g.teams)autoLines(t);
    return;
  }
  // Estimate actual demand using the same cap and roster rules as live bidding.
  // A player still on the market is neither an extension nor a club change.
  const early = new Set((g.contractHistory ?? []).filter(h => h.year === g.year-1 &&
    h.action === "extend" && h.date && h.date >= `${g.year-1}-10-01` && h.playerId &&
    g.teams.some(t=>t.players.some(p=>p.id===h.playerId))).map(h=>h.playerId)).size;
  let quota = Math.max(0,Math.round(owners.size * 0.34 - early*0.55));
  for (let pass = 0; pass < 2 && owners.size; pass++) {
    const trial = {...g, news:[], contractHistory:[], teams:g.teams.map(t=>({
      ...t, players:[...t.players], farm:[...t.farm!]
    })), freeAgents:g.freeAgents.map(p=>({...p}))};
    const trialOwners = new Map<Player,Team>();
    g.freeAgents.forEach((p,i)=>{
      const owner = owners.get(p);
      if (owner) trialOwners.set(trial.freeAgents[i],trial.teams[g.teams.indexOf(owner)]);
    });
    recruit(trial,trialOwners,quota,previousPlan);
    const unsigned = trial.freeAgents.filter(p=>trialOwners.has(p)).length;
    const target = Math.max(0,Math.round((owners.size-unsigned+early)*0.45-early));
    if (target === quota) break;
    quota = target;
  }
  recruit(g,owners,quota,previousPlan);
  for (const t of g.teams) autoLines(t);
}

// Compare the projected opening roster with the floor, excluding temporary
// LTIR relief. Unfilled seats are valued as depth contracts, not at zero.
export function marketNeed(g:Game,t:Team){
  if(regulatedKhl(g)&&g.user!==t.id){
    const vacancies=Math.max(0,20-t.players.length);
    return Math.max(0,khlTarget(g,t)-khlPayroll(t.players)-vacancies*.26);
  }
  if(!nhlAI(g,t))return 0;
  const committed=fullStrengthPay(t);
  // Only 20 players dress. Project the price of an empty line spot
  // separately from the last three reserves, often on entry deals.
  // Keep the equivalent of one minimum deal above the floor so sending
  // down a reserve in camp does not undo the whole summer plan.
  const vacancies=Math.max(0,20-t.players.length);
  const reserves=Math.min(3,Math.max(0,23-t.players.length));
  const minimum=wageFloor(g);
  return Math.max(0,nhlPayrollFloor(g.rules.cap)+minimum-committed-
    vacancies*g.rules.cap*.024-reserves*minimum*1.35);
}
export function marketBid(g:Game,p:Player,base:number,need:number,available:number){
  if(regulatedKhl(g)&&need>0&&available>base&&p.age>=21&&p.age<36){
    const premium=Math.min(need*.21,base*(p.ovr>=67?.22:.13),available-base);
    return Math.max(base,Math.min(available,1.1,wageRound(base+premium,"KHL")));
  }
  if(g.competition || !need || p.ovr<68 || p.age<23 || p.age>=36 || base>available)return base;
  // Only for experienced players with genuine bargaining leverage. Keep the
  // premium inside the remaining budget, the 20% limit and a share of the gap.
  const premium=Math.min(need*.19,base*(p.ovr>=74?.185:.115),available-base,
    Math.max(0,maxContractSalary(g.rules.cap)-base));
  return Math.max(base,Math.floor((base+premium)*100+1e-8)/100);
}
function recruit(g:Game, owners:Map<Player,Team>, quota:number, previousPlan:Game["franchiseStrategy"], eligible?:Set<Player>) {
  g.freeAgents ??= [];
  const fit = (t:Team,p:Player) => rosterFit(t,p,t.id === g.user ? previousPlan : t.aiProfile?.strategy)
    - (nhlAI(g,t)?campFit(t,p,g.year):0);
  // Fill indispensable positions first, reserving enough room for the remaining vacancies.
  const recruitingOrder = [...g.teams].sort(
    (a, b) => a.record.pts - b.record.pts || a.id.localeCompare(b.id),
  );
  for (const t of g.teams) {
    const vacancies = units.reduce((sum, unit) =>
      sum + Math.max(0, minimum[unit] - t.players.filter(p => group(p) === unit).length), 0);
    registerRoster(t, payrollLimit(g,t) - vacancies * wageFloor(g));
  }
  // Reserve the projected share of NHL contracts for extensions before opening bidding.
  const retained = new Map<Team,number>();
  const needs=new Map(g.teams.map(t=>[t,marketNeed(g,t)]));
  const candidates = [...owners].filter(([p,t])=>t.id!==g.user && (!eligible||eligible.has(p))).map(([p,t]) => ({p,t,score:fit(t,p)
    + (p.id === t.captainId ? 6 : 0) - (p.tradeRequest ? 18 : 0)}));

  let renewed = 0;
  while (renewed < quota && candidates.length) {
    const priority = (x:typeof candidates[number]) => x.score - 3*(retained.get(x.t) ?? 0)
      + (x.p.ovr>=73 && !x.p.tradeRequest ? Math.min(5,(needs.get(x.t)??0)*.35):0);
    candidates.sort((a,b)=>priority(a)-priority(b));
    const {p,t} = candidates.pop()!;
    const reserve = units.reduce((sum,u)=>sum+Math.max(0,minimum[u]-
      t.players.filter(x=>group(x)===u).length-Number(group(p)===u)),0);
    const salary = marketBid(g,p,askingSalary(p,g,t.id),needs.get(t)??0,
      payrollLimit(g,t)-salaryTotal(t)-reserve*wageFloor(g));
    if (t.players.length + reserve >= CONTRACT_RULES.maxRoster ||
        salaryTotal(t)+signingCharge(g,p,salary)+reserve*wageFloor(g) > payrollLimit(g,t)+1e-8) continue;
    const term=academyPath(t.competition)?(p.age<25?2:1):p.age >=34 ? 1 : p.age <28 ? 4 : 3;
    if(blockedRegistration(g,t,p)||!canBudgetDeal(g,t,p,salary,term))continue;
    signContract(g,t.id,p.id,term,salary,true,undefined,undefined,agentProtection(g,p,t.id,term,g.year+Number(g.phase==="offseason")));
    retained.set(t,(retained.get(t) ?? 0)+1);
    needs.set(t,marketNeed(g,t));
    renewed++;
  }
  // The first wave of veteran offers is a league-wide market. If clubs
  // simply fill F, D and G one at a time, a cheap recall can close the
  // last vacant slot before an under-budget team bids on a top free agent.
  const khl=regulatedKhl(g);
  if(!g.competition||khl){
    for (const p of g.freeAgents.filter(x=>x.ovr>=(khl?leagues.KHL.level:73) && x.age>=23 && x.age<=35 &&
      !x.loan && !x.injury).sort(rank)) {
      const u=group(p);
      let winner:{t:Team;offer:number;term:number;score:number}|undefined;
      for (const t of recruitingOrder) {
        if(t===owners.get(p)||t.id===g.user || t.players.length>=23)continue;
        const need=needs.get(t)??0;
        if(need<(khl ? .25 : 1) || t.players.filter(x=>group(x)===u).length>=rotation[u] ||
          blockedRegistration(g,t,p))continue;
        const cost=askingSalary(p,g,t.id);
        const term=p.age>=33?1:p.age<29?4:2;
        const room=khl?europeanPlan(g,t,0).room:payrollYear(g,t,0).room;
        const offer=marketBid(g,p,cost,need,room+wageFloor(g));
        if(offer+salaryTotal(t)>g.rules.cap || !canBudgetDeal(g,t,p,offer,term))continue;
        const score=Math.min(need,cost*1.6)+fit(t,p)*.25+offer*1.5+(khl?Math.min(3,need)*1.8:0);
        if(!winner||winner.score<score)winner={t,offer,term,score};
      }
      if(!winner)continue;
      const {t,offer,term}=winner;
      signContract(g,t.id,p.id,term,offer,false,undefined,undefined,agentProtection(g,p,t.id,term,g.year));
      needs.set(t,marketNeed(g,t));
    }
  }
  let signedThisRound: boolean;
  do {
    signedThisRound = false;
    // Let rebuilding clubs that still need to spend compete for scarce
    // free agents before teams already close to the upper limit.
    if(!g.competition||regulatedKhl(g)){
      for(const t of recruitingOrder)needs.set(t,marketNeed(g,t));
      recruitingOrder.sort((a,b)=>(needs.get(b)!-needs.get(a)!)||a.record.pts-b.record.pts||a.id.localeCompare(b.id));
    }
    for (const t of recruitingOrder) {
      for (const unit of units) {
        if (t.players.filter((p) => group(p) === unit).length < minimum[unit]) {
          const vacancies = units.reduce(
            (n, u) =>
              n +
              Math.max(
                0,
                minimum[u] - t.players.filter((p) => group(p) === u).length,
              ),
            0,
          );
          const max = payrollLimit(g,t)-salaryTotal(t)-(vacancies-1)*wageFloor(g);
          const safe=nhlAI(g,t)? Math.min(max,Math.max(wageFloor(g),payrollYear(g,t,0).room+wageFloor(g))) :
            (europeanAI(g,t)||independentProAI(g,t)||europeanSenior(t))?Math.min(max,Math.max(wageFloor(g),europeanPlan(g,t,0).room+wageFloor(g))):max;
          // Prefer the best affordable option. Only dip into recall funds
          // when there is no way to ice a legal roster otherwise.
          const candidates=t.farm!.filter(p=>group(p)===unit && !licenceBlock(g,t,p) &&
              p.contractType!=="AHL" && capCharge(p,p.salary,t.khlYear)<=max+1e-8);
          const fitPenalty=new Map(nhlAI(g,t)?candidates.map(p=>[p,campFit(t,p,g.year)] as const):[]);
          const local=europeanSenior(t)&&europeanAI(g,t);
          const readiness=(p:Player)=>p.ovr-(fitPenalty.get(p)??0)+
            (local&&p.age<=22&&readyForCall(g,p)?
              Math.min(academyPath(t.competition)?3:2,1+Math.max(0,p.potential-p.ovr)*.4):0);
          const reserves=candidates.sort((a,b)=>readiness(b)-readiness(a)||rank(a,b));
          const market=g.freeAgents.filter(p=>owners.get(p)!==t && group(p)===unit && !blockedRegistration(g,t,p))
            .map(p=>({p,price:askingSalary(p,g,t.id),score:p.ovr+fit(t,p)}))
            .filter(x=>signingCharge(g,x.p,x.price)<=max+1e-8).sort((a,b)=>b.score-a.score);
          let signed:Player|undefined,free:Player|undefined;
          for(const limit of [safe,max]){
            signed=reserves.find(p=>capCharge(p,p.salary,t.khlYear)<=limit+1e-8);
            free=market.find(x=>signingCharge(g,x.p,x.price)<=limit+1e-8)?.p;
            if(signed||free)break;
          }
          if (signed && (!free || readiness(signed) >= free.ovr)) {
            t.farm = t.farm!.filter((p) => p !== signed);
            t.players.push(signed);
          } else if (free) {
            const salary=marketBid(g,free,askingSalary(free,g,t.id),needs.get(t)??0,safe);
            const term=canBudgetDeal(g,t,free,salary,2)&&!(europeanAI(g,t)&&free.age>=34)?2:1;
            signContract(g,t.id,free.id,term,salary,false,undefined,undefined,agentProtection(g,free,t.id,term,g.year+Number(g.phase==="offseason")));
          } else if(!coverVacancy(g,t,unit,max)) {
            throw Error("Cannot fill " + t.id + " under salary cap");
          }
          signedThisRound = true;
          break;
        }
      }
    }
  } while (signedThisRound);
  // Match a graduate to an open rotation role before a veteran is signed
  // for the bench. An experienced upgrade can still win a spot on merit.
  for(const t of recruitingOrder){
    if(!europeanAI(g,t) || !europeanSenior(t) || !t.farm)continue;
    const development=academyPath(t.competition)||t.aiProfile?.strategy==="draft-lottery";
    let signedJunior=false;
    for(const u of units){
      if(t.players.length>=23)break;
      const active=t.players.filter(p=>group(p)===u).sort(rank);
      if(active.length>=rotation[u])continue;
      const floor=(active.at(-1)?.ovr??domesticLevel(t))-(development?3:2);
      const rookie:Player|undefined=t.farm.filter(p=>group(p)===u && p.age<=22 && p.ovr>=floor &&
        readyForCall(g,p)&&!licenceBlock(g,t,p)).sort(rank)
        .find(p=>canBudgetDeal(g,t,p,capCharge(p),p.years));
      // The best U20s need not wait for compulsory graduation. A real deal
      // is required and the same player cannot also remain in the school.
      if(!signedJunior&&t.school){
        const junior=t.school.players.filter(j=>j.age>=17&&j.age<=19&&j.ovr>=floor&&
          (j.pos==="G"?"G":j.pos==="D"?"D":"F")===u && (!rookie||j.ovr>=rookie.ovr))
          .sort((a,b)=>b.ovr-a.ovr||b.potential-a.potential)[0];
        if(junior){
          const candidate=promote(t,junior,g.year);
          if(!blockedRegistration(g,t,candidate)&&canBudgetDeal(g,t,candidate,candidate.salary,candidate.years)){
            t.school.players=t.school.players.filter(j=>j!==junior);
            t.players.push(candidate);
            recordContract(g,t.id,candidate,"sign");
            signedJunior=true;
            continue;
          }
        }
      }
      if(!rookie)continue;
      t.farm=t.farm.filter(p=>p!==rookie);
      t.players.push(rookie);
    }
  }
  // Give a young player the last rotation spot before going back to
  // market. Never cut a veteran's deal or displace a protected contract.
  for(const t of g.teams)if(nhlAI(g,t) && t.farm && t.players.length<23){
    for(const u of units){
      if(t.players.length>=23)break;
      const active=t.players.filter(p=>group(p)===u).sort(rank);
      if(active.length>=rotation[u])continue;
      const floor=active.at(-1)?.ovr??70;
      const ready=t.farm.filter(p=>group(p)===u && p.age<=22 && p.ovr>=Math.max(66,floor-1) && campFit(t,p,g.year)===0
        && readyForCall(g,p) && !licenceBlock(g,t,p)).sort(rank);
      const rookie=ready.find(p=>capCharge(p)<=payrollYear(g,t,0).room+wageFloor(g) &&
        canBudgetDeal(g,t,p,capCharge(p),p.years));
      if(!rookie)continue;
      t.farm=t.farm.filter(p=>p!==rookie);
      t.players.push(rookie);
    }
  }
  // Each free agent considers clubs where his arrival improves a real lineup spot.
  // Cache the weakest occupied role for each club until a signing changes it.
  // Avoid checking thousands of unsigned juniors against all 32 full rosters.
  const byClub = new Map<Team,Map<ReturnType<typeof group>,Player[]>>();
  const depthChart=(t:Team,u:ReturnType<typeof group>)=>{
    let chart=byClub.get(t);
    if(!chart){chart=new Map();byClub.set(t,chart)}
    let row=chart.get(u);
    if(!row){row=t.players.filter(x=>group(x)===u).sort(rank);chart.set(u,row)}
    return row;
  };
  for (const p of [...g.freeAgents].sort(rank)) {
    const u = group(p);
    let best:
      { t: Team; replace?: Player; score: number; offer: number } | undefined;
    for (const t of g.teams) {
      if (owners.get(p) === t || t.id===g.user) continue;
      const depth = depthChart(t,u);
      const replace = depth.at(-1)!;
      const extra = depth.length < rotation[u] && t.players.length < 23;
      const gain = p.ovr - replace.ovr;
      const needsRegular=(needs.get(t)??0)>1 && p.age>=23 && p.age<=34 &&
        p.ovr>=68 && !p.loan && !p.injury && !replace.injury && !replace.loan &&
        !replace.extension && !replace.roleCommitment && replace.id!==t.captainId &&
        !t.alternateCaptainIds?.includes(replace.id) && !juniorRestriction(replace,g.year);
      if ((!extra && gain < (needsRegular?1:3)) || (extra && gain < -3)) continue;
      if(!extra&&minorVeto(replace,g.year) || blockedRegistration(g,t,p))continue;
      const base = askingSalary(p, g, t.id);
      // A low payroll helps attract a regular with a competitive offer.
      // No fictitious charges, and no rewriting a signed deal to meet a target.
      const room =
        payrollLimit(g,t) - salaryTotal(t) + (extra ? 0 : capCharge(replace,replace.salary,t.khlYear));
      const need=marketNeed(g,t);
      const offer=gain>=0?marketBid(g,p,base,need,room):base;
      if(!extra && gain<3 && offer<=capCharge(replace,replace.salary,t.khlYear))continue;
      const premium=offer-base;
      if (offer > room + 1e-8 || offer > g.rules.cap * 0.2) continue;
      const score = fit(t,p) + gain + (extra ? 5 : 0) + Math.min(2, room / 25)
        + Math.min(4,need*.28) + 2*premium;
      if ((!best || score>best.score) && canBudgetDeal(g,t,p,offer,p.age<30?3:2,extra?undefined:replace))
        best = { t, score, offer, replace: extra ? undefined : replace };
    }
    if (!best) continue;
    byClub.delete(best.t);
    if (best.replace) {
      best.t.players = best.t.players.filter((x) => x !== best.replace);
      best.t.farm!.push(best.replace);
    }
    signContract(g, best.t.id, p.id, p.age < 30 ? 3 : 2, best.offer);
    if(nhlAI(g,best.t)||regulatedKhl(g))needs.set(best.t,marketNeed(g,best.t));
  }
  // Underfunded KHL teams may use two extra rotation spots. Select only
  // players close to the match sheet, rather than buying unused contracts.
  if(khl)for(const t of recruitingOrder){
    if(t.id===g.user)continue;
    while(t.players.length<25 && marketNeed(g,t)>.1){
      const need=marketNeed(g,t),room=europeanPlan(g,t,0).room;
      const cut={F:0,D:0,G:0};
      for(const u of units){
        const row=t.players.filter(p=>group(p)===u).sort(rank);
        cut[u]=row.length>=rotation[u]+(u==="G"?0:1)?Infinity:(row[minimum[u]-1]?.ovr??domesticLevel(t))-2;
      }
      const candidate=g.freeAgents.filter(p=>owners.get(p)!==t && !p.loan && !p.injury && p.age<=34 &&
        p.ovr>=cut[group(p)] && !blockedRegistration(g,t,p))
        .sort((a,b)=>fit(t,b)-fit(t,a)||rank(a,b))
        .find(p=>askingSalary(p,g,t.id)<=room);
      if(!candidate)break;
      const salary=marketBid(g,candidate,askingSalary(candidate,g,t.id),need,room);
      signContract(g,t.id,candidate.id,1,salary);
    }
  }
  for (const t of g.teams) {
    for (const u of units) {
      let need=nhlAI(g,t)? Math.max(0,depthQuota[u]-t.farm!.filter(p=>group(p)===u&&readyForCall(g,p)).length):0;
      const slots = Math.max(
        Math.min(need,Math.max(0,affiliate[u]-t.farm!.filter(p=>group(p)===u).length)),
        (g.competition?reserve[u]:minimum[u]) - t.farm!.filter((p) => group(p) === u).length,
      );
      for (const p of g.freeAgents
        .filter((p) => owners.get(p) !== t && !blockedRegistration(g,t,p) && group(p) === u && p.ovr < (g.competition?domesticLevel(t)+2:75))
        .sort(rank)
        .slice(0, slots)) {
        g.freeAgents.splice(g.freeAgents.indexOf(p), 1);
        const cover=need>0 && !p.injury && !juniorRestriction(p,g.year);
        affiliateContract(p,g,cover);
        delete p.unsignedSeasons;
        if(cover)need--;
        p.currentClub=t.id;
        recordContract(g,t.id,p,"sign");
        t.farm!.push(p);
      }
    }
  }
}
// Registration has to be possible even when the last affordable free
// agent was taken during an earlier club's turn. A graduate keeps his
// identity, development and draft rights. No contract is torn up or repriced.
function coverVacancy(g:Game,t:Team,unit:"F"|"D"|"G",room:number){
  if(!g.competition || !t.school || t.players.length>=CONTRACT_RULES.maxRoster)return false;
  const league=g.competition;
  const eligible=t.school.players
    .filter(j=>j.age>=18 && (j.pos==="G"?"G":j.pos==="D"?"D":"F")===unit)
    .sort((a,b)=>b.ovr-a.ovr || b.age-a.age)
    .filter(j=>{
      const candidate=promote(t,j,g.year);
      return !blockedRegistration(g,t,candidate) && !licenceBlock(g,t,candidate);
    });
  const affordable=eligible.find(j=>league==="KHL"&&j.age<=19||firstWage(j,league)<=room+1e-8);
  // Amateur development leagues pay support allowances. When a club has
  // only the minimum left, offer a one-season place to a local graduate.
  // No reduction of an existing contract, professional wage or licence.
  const local=developmentSupport(league)&&room+1e-8>=wageFloor(g)
    ?eligible.slice().sort((a,b)=>firstWage(a,league)-firstWage(b,league)||b.ovr-a.ovr)[0]:undefined;
  const junior=affordable??local;
  if(junior){
    const player=promote(t,junior,g.year);
    if(!affordable){
      player.salary=roundMoney(room);
      player.years=1;
    }
    t.school.players=t.school.players.filter(j=>j!==junior);
    t.players.push(player);
    const term=Math.min(player.years,termLimit(g,false),(developmentAge(league)??Infinity)-player.age+1);
    player.years=term;
    player.contractExpiryYear=g.year+term;
    player.contractRemainingValue=roundMoney(player.salary*term);
    noteMove(g,t,[],[player]);
    recordContract(g,t.id,player,"sign");
    if(t.id===g.user)g.news.unshift(tx(g,"Выпускник закрыл вакансию в составе","Academy call-up filled a roster spot")+
      " · "+player.name+" · "+term+" × "+funds(player.salary,g));
    return true;
  }
  // Release only enough payroll to make another offer on the next pass.
  // Never send a protected player or a loanee down to the reserve squad.
  const swaps=t.players.filter(p=>!assignmentBlock(g,p)&&!minorVeto(p,g.year))
    .flatMap(out=>(t.farm??[]).filter(p=>group(p)===group(out) && !assignmentBlock(g,p) &&
      capCharge(out,out.salary,t.khlYear)-capCharge(p,p.salary,t.khlYear)>1e-8 && !licenceBlock(g,t,p,[out]))
      .map(p=>({p,out})));
  const move=swaps.sort((a,b)=>(a.out.ovr-a.p.ovr)-(b.out.ovr-b.p.ovr))[0];
  if(!move)return false;
  t.players[t.players.indexOf(move.out)]=move.p;
  t.farm![t.farm!.indexOf(move.p)]=move.out;
  return true;
}
const units = ["F", "D", "G"] as const;
const minimum = { F: 12, D: 6, G: 2 },
  rotation = { F: 13, D: 7, G: 3 },
  reserve = { F: 4, D: 2, G: 1 },
  affiliate = { F: 15, D: 8, G: 3 };
const group = (p: Player) => (p.pos === "G" ? "G" : p.pos === "D" ? "D" : "F");
const rank = (a: Player, b: Player) =>
  b.ovr - a.ovr || a.age - b.age || a.id.localeCompare(b.id);
function affiliateContract(p: Player, g: Game, recallEligible=false) {
  const year = g.year;
  delete p.euroOpening;
  delete p.tradeProtection;
  delete p.contractExtras;
  delete p.releaseClause;
  p.salary = askingSalary(p,g);
  p.years = 2;
  p.firstPaidSeason = year;
  p.contractExpiryYear = year + 2;
  p.contractSource = "generated";
  p.contractRemainingValue = p.salary * p.years;
  p.contractType = g.competition ? "international" : recallEligible || p.ovr >= 70 ? "NHL" : "AHL";
  if(g.competition)p.contractStatus="UFA";
}
// Choose a legal active roster from signed players without rewriting contracts.
export function registerRoster(t: Team, cap: number) {
  t.farm ??= [];
  while (salaryTotal(t) > cap + 1e-8) {
    const extras = t.players.filter(
      (p) =>
        !p.loan && !minorVeto(p) && t.players.filter((x) => !x.loan && group(x) === group(p)).length >
        minimum[group(p)],
    );
    const option = extras.sort(
      (a, b) => a.ovr - b.ovr || b.salary - a.salary,
    )[0];
    if (option) {
      t.players = t.players.filter((x) => x !== option);
      t.farm.push(option);
      continue;
    }
    const swaps = t.players.filter(p=>!p.loan&&!minorVeto(p))
      .flatMap((out) =>
        t
          .farm!.filter(
            (p) =>
              group(p) === group(out) &&
              p.contractType !== "AHL" &&
              capCharge(p,p.salary,t.khlYear) < capCharge(out,out.salary,t.khlYear),
          )
          .map((p) => ({ out, p })),
      )
      .sort(
        (a, b) =>
          a.out.ovr - a.p.ovr - (b.out.ovr - b.p.ovr) ||
          b.out.salary - a.out.salary,
      );
    const swap = swaps[0];
    if (!swap) throw Error("Cannot register " + t.id + " under salary cap");
    t.players[t.players.indexOf(swap.out)] = swap.p;
    t.farm[t.farm.indexOf(swap.p)] = swap.out;
  }
}
