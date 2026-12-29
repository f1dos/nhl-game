import {hostedNhlPlayer} from "./nhlReserve";
import {developmentAge} from "./expandedRules";
import {agentProtection,agreeProtection,minorVeto,type TradeProtection} from "./tradeProtection";
import {aiReleaseClause,clauseWage,setClause,validateClause,type ReleaseClause} from "./releaseClauses";
import {funds} from "./europePay";
import {localPay, payrollLimit, clubCost, roundMoney, wageRound, firstTeamTarget, wageMarkets} from "./europePay";
import { canBudgetDeal, depthQuota, nhlAI, payrollYear, readyForCall } from "./payrollPlan";
import { juniorRestriction } from "./dealRules";
import {termLimit,wageFloor, nextCap, signingCap} from "./dealRules";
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
export const salaryTotal = (t: Team) => rosterCharge(t.players) + fixedCharge(t);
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
    const value=localPay(competition,rating-level,p.age,skillFactor*fit*means);
    // Do not turn the entire first line into maximum earners at renewal.
    if(p.euroOpening&&p.years>0&&team?.players.includes(p)){
      const growth=Math.max(-4,Math.min(6,rating-(p.seasonOpeningOverall??rating)));
      const reference=clubCost(p)*(p.age>=36?.86:p.age<=25?1.06:1)*(1+growth*.055);
      const blended=wageRound(reference*.7+value*.3,competition);
      return Math.max(wageFloor(g!),Math.min(roundMoney(cap*.2),blended));
    }
    return Math.min(roundMoney(cap*.2),value);
  }
  const min=g?wageFloor(g):CONTRACT_RULES.minimumSalary;
  if(rating<=62)return min;
  const quality=(rating-62)/33;
  const salary = 0.8 + cap * 0.145 * quality ** 2.45 * skillFactor * ageFactor * fit;
  const minimum = nhlStarFloor(rating, cap);
  return Math.min(maxContractSalary(cap), Math.round(Math.max(salary, minimum, min) * 100) / 100);
}
export function nextSeasonCost(g:Game,p:Player) {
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
  if(p.age>=(developmentAge(g.competition)??Infinity))return false;
  if(p.loan||hostedNhlPlayer(g,p)||p.extension||p.firstPaidSeason===g.year+1)return false;
  return p.years === 1 || !!g.playerRequests?.requests.some(r => r.playerId === p.id &&
    r.type === "contract" && r.context.askingAav && r.season === g.year && ["open","accepted"].includes(r.status) && p.salary < r.context.askingAav);
}

export function negotiationAsk(g: Game, t: Team, p: Player) {
  const request = g.playerRequests?.requests.find(r=>r.type==="contract" && r.playerId===p.id && r.season===g.year && ["open","accepted"].includes(r.status));
  const track=g.competition?Math.min(roundMoney(g.rules.cap*.2),wageRound(clubCost(p)*(p.age>=35?.76:p.age<=25?1.03:.91),g.competition)):0;
  return Math.max(track,askingSalary(p,g,t.id),wageFloor(g,p.years===1),request?.context.askingAav??0);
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
) {
  const t = g.teams.find((t) => t.id === teamId);
  if (!t) throw Error("Unknown team");
  const owned = t.players.find((p) => p.id === playerId),
    free = g.freeAgents?.find((p) => p.id === playerId),
    p = owned || free;
  if (!p) throw Error("Player unavailable");
  if(free){
    const reason=blockedRegistration(g,t,p);
    if(reason)throw Error(reason);
  }
  if (
    !Number.isInteger(years) ||
    years < 1 ||
    years > termLimit(g,!!owned||renewal) ||
    !Number.isFinite(salary) ||
    salary < wageFloor(g) ||
    salary > g.rules.cap * 0.2 + 1e-8
  )
    throw Error("Invalid contract terms");
  if (owned && (!canRenew(owned,g) || (owned.years > 1 && years < owned.years)))
    throw Error("Only expiring contracts can be renewed");
  if (!owned && t.players.length >= CONTRACT_RULES.maxRoster)
    throw Error("Roster is full");
  const deferred=owned?.years===1;
  if(deferred && committedNextSeason(g,t)+salary>(g.competition?payrollLimit(g,t):nextCap(g))+1e-8)
    throw Error(tx(g,"Превышен бюджет следующего сезона","Next season payroll exceeded"));
  if (!deferred &&
    (owned ? salaryTotal(t) - capCharge(owned) + capCharge(p,salary) : signingPayroll(g,t) + salary) >
    (owned?payrollLimit(g,t):signingCap(g,t)) + 1e-8
  )
    throw Error("Salary cap exceeded");
  const tradeProtection=agreeProtection(g,p,t.id,years,g.year+Number(deferred||g.phase==="offseason"),protection);
  const clause=releaseClause??aiReleaseClause(g,t,p,years,salary);
  validateClause(g,teamId,clause);
  const baseAsk=owned ? negotiationAsk(g,t,p) : askingSalary(p,g,teamId);
  const ask=clauseWage(g,p,years,baseAsk,wageFloor(g,!!deferred),clause);
  if (salary < ask) throw Error(`Counteroffer: ${funds(ask,g)}`);
  if(deferred){
    p.extension={...(tradeProtection?{tradeProtection}:{}),...(clause?{releaseClause:{...clause}}:{}),start:g.year+1,salary:g.competition?roundMoney(salary):wageRound(salary),years};
    recordContract(g,t.id,{...p,tradeProtection,releaseClause:clause,salary:p.extension.salary,years},"extend",date);
    g.news.unshift(teamId+" · "+p.name+" · "+tx(g,"Продление с ","Extension from ")+(g.year+1)+" · "+years+" × "+funds(p.extension.salary,g));
    return;
  }
  p.tradeProtection=tradeProtection;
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
    p.currentClub=t.id;
    delete p.roleCommitment;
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
        setClause(p,p.extension.releaseClause);
        delete p.extension;
        continue;
      }
      if (p.contractSource === "capwages" && p.annualContractKey && applyAnnualContract(p, p.annualContractKey, g.year)) continue;
      p.years = Math.max(0, p.years - 1);
      if(!p.years){delete p.releaseClause;delete p.tradeProtection;}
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
        .filter((p) => !p.years && p.ovr < (g.competition?domesticLevel(t)+2:75))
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

function recruit(g:Game, owners:Map<Player,Team>, quota:number, previousPlan:Game["franchiseStrategy"], eligible?:Set<Player>) {
  g.freeAgents ??= [];
  const fit = (t:Team,p:Player) => rosterFit(t,p,t.id === g.user ? previousPlan : t.aiProfile?.strategy);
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
  const candidates = [...owners].filter(([p,t])=>t.id!==g.user && (!eligible||eligible.has(p))).map(([p,t]) => ({p,t,score:fit(t,p)
    + (p.id === t.captainId ? 6 : 0) - (p.tradeRequest ? 18 : 0)}));

  let renewed = 0;
  while (renewed < quota && candidates.length) {
    const priority = (x:typeof candidates[number]) => x.score - 3*(retained.get(x.t) ?? 0);
    candidates.sort((a,b)=>priority(a)-priority(b));
    const {p,t} = candidates.pop()!;
    const reserve = units.reduce((sum,u)=>sum+Math.max(0,minimum[u]-
      t.players.filter(x=>group(x)===u).length-Number(group(p)===u)),0);
    const salary = askingSalary(p,g,t.id);
    if (t.players.length + reserve >= CONTRACT_RULES.maxRoster ||
        salaryTotal(t)+salary+reserve*wageFloor(g) > payrollLimit(g,t)+1e-8) continue;
    const term=p.age >=34 ? 1 : p.age <28 ? 4 : 3;
    if(blockedRegistration(g,t,p)||!canBudgetDeal(g,t,p,salary,term))continue;
    signContract(g,t.id,p.id,term,salary,true,undefined,undefined,agentProtection(g,p,t.id,term,g.year+Number(g.phase==="offseason")));
    retained.set(t,(retained.get(t) ?? 0)+1);
    renewed++;
  }
  let signedThisRound: boolean;
  do {
    signedThisRound = false;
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
          const safe=nhlAI(g,t)? Math.min(max,Math.max(wageFloor(g),payrollYear(g,t,0).room+wageFloor(g))) : max;
          // Prefer the best affordable option. Only dip into recall funds
          // when there is no way to ice a legal roster otherwise.
          const reserves=t.farm!.filter(p=>group(p)===unit && !licenceBlock(g,t,p) &&
              p.contractType!=="AHL" && capCharge(p)<=max+1e-8).sort(rank);
          const market=g.freeAgents.filter(p=>owners.get(p)!==t && group(p)===unit && !blockedRegistration(g,t,p))
            .map(p=>({p,price:askingSalary(p,g,t.id),score:p.ovr+fit(t,p)}))
            .filter(x=>x.price<=max+1e-8).sort((a,b)=>b.score-a.score);
          let signed:Player|undefined,free:Player|undefined;
          for(const limit of [safe,max]){
            signed=reserves.find(p=>capCharge(p)<=limit+1e-8);
            free=market.find(x=>x.price<=limit+1e-8)?.p;
            if(signed||free)break;
          }
          if (signed && (!free || signed.ovr >= free.ovr)) {
            t.farm = t.farm!.filter((p) => p !== signed);
            t.players.push(signed);
          } else if (free) {
            const salary=askingSalary(free,g,t.id);
            const term=canBudgetDeal(g,t,free,salary,2)?2:1;
            signContract(g,t.id,free.id,term,salary,false,undefined,undefined,agentProtection(g,free,t.id,term,g.year+Number(g.phase==="offseason")));
          } else throw Error("Cannot fill " + t.id + " under salary cap");
          signedThisRound = true;
          break;
        }
      }
    }
  } while (signedThisRound);
  // Each free agent considers clubs where his arrival improves a real lineup spot.
  for (const p of [...g.freeAgents].sort(rank)) {
    const u = group(p);
    let best:
      { t: Team; replace?: Player; score: number; offer: number } | undefined;
    for (const t of g.teams) {
      if (owners.get(p) === t || blockedRegistration(g,t,p) || t.id===g.user) continue;
      const depth = t.players.filter((x) => group(x) === u).sort(rank);
      const replace = depth.at(-1)!;
      const extra = depth.length < rotation[u] && t.players.length < 23;
      if(!extra&&minorVeto(replace,g.year))continue;
      const gain = p.ovr - replace.ovr;
      if ((!extra && gain < 3) || (extra && gain < -3)) continue;
      const offer = askingSalary(p, g, t.id);
      const room =
        payrollLimit(g,t) - salaryTotal(t) + (extra ? 0 : capCharge(replace));
      if (offer > room + 1e-8 || offer > g.rules.cap * 0.2) continue;
      const score = fit(t,p) + gain + (extra ? 5 : 0) + Math.min(2, room / 25);
      if ((!best || score>best.score) && canBudgetDeal(g,t,p,offer,p.age<30?3:2,extra?undefined:replace))
        best = { t, score, offer, replace: extra ? undefined : replace };
    }
    if (!best) continue;
    if (best.replace) {
      best.t.players = best.t.players.filter((x) => x !== best.replace);
      best.t.farm!.push(best.replace);
    }
    signContract(g, best.t.id, p.id, p.age < 30 ? 3 : 2, best.offer);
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
        if(cover)need--;
        p.currentClub=t.id;
        recordContract(g,t.id,p,"sign");
        t.farm!.push(p);
      }
    }
  }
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
  p.salary = askingSalary(p,g);
  p.years = 2;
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
              capCharge(p) < capCharge(out),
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
