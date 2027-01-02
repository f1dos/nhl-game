import {checkedExtras,type Extras} from "./contractExtras";
import {agreeProtection,type TradeProtection} from "./tradeProtection";
import {clauseWage,validateClause,type ReleaseClause} from "./releaseClauses";
import {wageRound} from "./europePay";
import {canBudgetDeal} from "./payrollPlan";
import {tx} from "./text";
import {signingCap,base,depthRank,contractMinimum,signingCharge,termLimit} from "./dealRules";
import { blockedRegistration,tradeDeadlineDate } from "./leagueMarket";
import { domesticRole, domesticLevel, marketRank } from "./domesticBalance";
import { autoLines } from "./database";
import { askingSalary, signingPayroll, signContract, CONTRACT_RULES, maxContractSalary } from "./contracts";
import {loanConflict} from "./nhlReserve";
import type { Game, Player, Team } from "./types";
import { scoutPersuasion } from "./staff";

export type PromisedRole = "depth" | "middle-six" | "top-six" | "star";
export interface RoleCommitment {
  club:string;
  role:PromisedRole;
  games:number;
  met:number;
}
export function promiseRole(team:Team,p:Player,role:PromisedRole){
  p.roleCommitment={club:team.id,role,games:0,met:0};
}

export function requiredGames(p:Player,role:PromisedRole){
  return p.pos==="G"?({star:6,"top-six":5,"middle-six":3,depth:1})[role]:role==="depth"?3:6;
}

// Count actual deployment, not roster rank. Injuries pause the ten-game trial.
export function reviewSigning(g:Game,team:Team,sheet:Team){
  if(g.phase!=="regular"||team.id!==g.user)return;
  for(const p of [...team.players,...team.farm??[]]){
    const deal=p.roleCommitment;
    if(!deal||deal.club!==team.id||p.injury>0||p.loan)continue;
    const goal=p.pos==="G",pair=p.pos==="D";
    const line=(pair?sheet.defense:sheet.lines).findIndex(row=>row.includes(p.id));
    const maxUnit=deal.role==="star"?0:deal.role==="top-six"?1:deal.role==="middle-six"?2:3;
    if(goal?sheet.goalie===p.id:line>=0&&line<=maxUnit)deal.met++;
    if(++deal.games<10)continue;
    const required=requiredGames(p,deal.role);
    const kept=deal.met>=required;
    p.morale=Math.max(0,Math.min(100,p.morale+(kept?4:-10)));
    p.relationship=Math.max(0,Math.min(100,(p.relationship??50)+(kept?3:-8)));
    const note=p.name+" · "+deal.met+"/10 · "+(kept?tx(g,"Роль в команде соответствует договорённости","Agreed role delivered"):tx(g,"Игрок недоволен ролью после подписания","Player unhappy with deployment since signing"));
    g.news.unshift(note);
    if(!kept && deal.role!=="depth" && deal.met<2)p.tradeRequest??={year:g.year,reason:"meeting"};
    delete p.roleCommitment;
  }
}
export function roleLabel(g:Game,p:Player,role:PromisedRole){
  const values=p.pos==="G"
    ? [["Резерв","Depth"],["Второй вратарь","Backup"],["Ротация 1А / 1Б","Tandem"],["Основной вратарь","Starter"]]
    :p.pos==="D"?[["Ротация","Depth"],["Третья пара","Third pair"],["Топ-4","Top four"],["Первая пара","First pair"]]
    :[["Ротация","Depth"],["Третье звено","Third line"],["Топ-6","Top six"],["Первое звено","First line"]];
  const [ru,en]=values[OFFER_ROLES.indexOf(role)]??values[0];
  return tx(g,ru,en);
}

export type FreeAgentOfferStatus =
  | "pending" | "countered" | "accepted" | "rejected"
  | "signed-elsewhere" | "withdrawn" | "expired";
export type AgentResponse =
  | "reviewing" | "salary" | "role" | "term"
  | "club-fit" | "accepted" | "competitor"
  | "cap" | "unavailable" | "withdrawn" | "expired";

export interface FreeAgentOffer {
  releaseClause?:ReleaseClause;
  tradeProtection?:TradeProtection;
  contractExtras?:Extras;
  id: string;
  playerId: string;
  teamId: string;
  salary: number;
  years: number;
  role: PromisedRole;
  submittedDate: string;
  decisionDate: string;
  status: FreeAgentOfferStatus;
  agentResponse: AgentResponse;
  counterSalary?: number;
  counterYears?: number;
  counterRole?: PromisedRole;
  competingTeamId?: string;
  attempts: number;
  replyTo?: string;
}

export const OFFER_ROLES: PromisedRole[] = ["depth", "middle-six", "top-six", "star"];
const round2 = (g:Game,n: number) => wageRound(n,g.competition);
const hash = (s: string) => {
  let v = 2166136261;
  for (const c of s) v = Math.imul(v ^ c.charCodeAt(0), 16777619) >>> 0;
  return v >>> 0;
};
const datePlus = (date: string, days: number) => {
  const dt = new Date(date + "T00:00:00Z");
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
};
const dateOf = (g: Game) => g.calendar?.date ?? `${g.year}-10-07`;
const roleRank = (role: PromisedRole) => OFFER_ROLES.indexOf(role);
export function desiredFreeAgentRole(p: Player,team?:Team): PromisedRole {
  if(team?.competition){
    const role=domesticRole(team,p.ovr-(p.formAdjustment??0));
    return role==="top"?"top-six":role==="rotation"?"middle-six":role;
  }
  const rating=base(p);
  return rating >= 84 ? "star" : rating >= 78 ? "top-six" : rating >= 72 ? "middle-six" : "depth";
}
export function desiredFreeAgentYears(p: Player): number {
  return p.age <= 25 ? 3 : p.age <= 31 ? 2 : 1;
}
export function freeAgentInterest(g: Game, p: Player, team: Team): number {
  const rank = marketRank(team,g.teams.length);
  const facilities = g.operations?.club===team.id ? g.operations.levels : undefined;
  const development = facilities && p.age<=23 && p.ovr<p.potential ? facilities.academy*2 : 0;
  const recovery = facilities && (p.injury>0 || p.age>=32) ? facilities.medical : 0;
  const temperament = (hash(p.id + ":" + team.id) % 21) - 10;
  const veteran = p.age >= 29 ? (17 - rank) * 0.75 : (rank - 17) * 0.30;
  const rosterFit = depthRank(team,p)-1;
  return Math.max(0, Math.min(100, Math.round(55 + temperament + veteran + development + recovery - rosterFit * 4)));
}
function cannotJoin(g: Game, p: Player, team: Team): boolean {
  // A subset of established veterans categorically refuses a struggling club.
  // Deterministic and based on player/team identity so reloading cannot reroll it.
  return p.age >= 27 && p.ovr >= (team.competition?domesticLevel(team)+4:80) && (team.strengthRank ?? 16) >= (team.competition?Math.ceil(g.teams.length*.75):24) &&
    hash(p.id + ":club-preference:" + team.id) % 5 === 0;
}
function competingTeam(g: Game, p: Player, user: Team): {team: Team; salary: number; years: number} | null {
  const chance = hash(p.id + ":rival-market:" + g.year) % 100;
  if (chance >= 45) return null;
  const options = g.teams.filter((team) => team.id !== user.id && !blockedRegistration(g,team,p) &&
    team.players.length < CONTRACT_RULES.maxRoster &&
    signingPayroll(g,team) + signingCharge(g,p,Math.min(maxContractSalary(g.rules.cap), askingSalary(p, g, team.id) * 1.2)) <= signingCap(g,team) &&
    canBudgetDeal(g,team,p,Math.min(maxContractSalary(g.rules.cap),askingSalary(p,g,team.id)*1.2),desiredFreeAgentYears(p)));
  if (!options.length) return null;
  options.sort((a,b) => freeAgentInterest(g,p,b) - freeAgentInterest(g,p,a) || a.id.localeCompare(b.id));
  const team = options[0];
  const salary = round2(g,askingSalary(p,g,team.id)*(1.04+(hash(p.id + team.id) % 16)/100));
  return {team,salary:Math.min(maxContractSalary(g.rules.cap),salary),years:desiredFreeAgentYears(p)};
}

function assertOfferTerms(g: Game, team: Team, player: Player, years: number, salary: number, role: PromisedRole) {
  if (!OFFER_ROLES.includes(role) ||
      !Number.isInteger(years) || years < 1 || years > termLimit(g) ||
      !Number.isFinite(salary) || salary < contractMinimum(g,player) ||
      salary > g.rules.cap * .2 + 1e-8)
    throw Error("Invalid free-agent offer terms");
  if (team.players.length >= CONTRACT_RULES.maxRoster)
    throw Error("Roster is full");
  if (signingPayroll(g,team) + signingCharge(g,player,salary) > signingCap(g,team) + 1e-8)
    throw Error("Salary cap exceeded");
  if (!g.freeAgents?.some(p => p.id === player.id))
    throw Error("Player is no longer a free agent");
}

export function meetFreeAgent(g: Game, playerId: string) {
  if (!g.freeAgents?.some(p => p.id === playerId)) throw Error("Free agent unavailable");
  (g.freeAgentMeetings ??= {})[playerId] = { year: g.year, team: g.user };
}

export function hasMetFreeAgent(g: Game, playerId: string) {
  const meeting = g.freeAgentMeetings?.[playerId];
  return meeting?.year === g.year && meeting.team === g.user;
}

export function counterDeadline(g:Game,offer:FreeAgentOffer){
  const end=datePlus(offer.decisionDate,7);
  const close=tradeDeadlineDate(g.year,g.competition);
  return g.competition && g.phase==="regular"&&end>close?close:end;
}

export function offerAssessment(g:Game,team:Team,p:Player,role:PromisedRole,years:number,clause?:ReleaseClause){
  const interest=freeAgentInterest(g,p,team);
  const ask=clauseWage(g,p,years,askingSalary(p,g,team.id),contractMinimum(g,p),clause);
  const desired=desiredFreeAgentRole(p,team);
  const rank=depthRank(team,p);
  const longTerm=Math.max(0,years-desiredFreeAgentYears(p));
  const shortTerm=Math.max(0,desiredFreeAgentYears(p)-years);
  const premium=p.age<=25?longTerm*.035:p.age>=30?shortTerm*.05:0;
  const crowded=rank>(p.pos==="G"?2:p.pos==="D"?6:4);
  const value=ask*(1+Math.max(0,55-interest)/160+premium+(crowded?.04:0));
  return {interest,ask,rank,desired,crowded,roleGap:roleRank(desired)-roleRank(role),
    target:Math.min(maxContractSalary(g.rules.cap),round2(g,value))};
}

export function proposeFreeAgentContract(g: Game, playerId: string, years: number, salary: number, role: PromisedRole,releaseClause?:ReleaseClause,protection?:TradeProtection,extras?:Extras) {
  validateClause(g,g.user,releaseClause);
  const p = g.freeAgents?.find(player => player.id === playerId);
  const team = g.teams.find(club => club.id === g.user);
  if (!p || !team) throw Error("Free agent unavailable");
  const loan=loanConflict(g,p);if(loan)throw Error(loan);
  const issue=blockedRegistration(g,team,p);
  if(issue)throw Error(issue);
  if (!hasMetFreeAgent(g, playerId)) throw Error(g.language === "ru" ? "Сначала обсудите интерес игрока к клубу" : "Discuss the player's interest first");
  assertOfferTerms(g,team,p,years,salary,role);
  const contractExtras=checkedExtras(g,team,p,salary,extras);
  const tradeProtection=agreeProtection(g,p,team.id,years,g.year+Number(g.phase==="offseason"),protection);
  g.freeAgentOffers ??= [];
  const prior = [...g.freeAgentOffers].reverse().find(o=>o.playerId===playerId && o.teamId===g.user);
  if (prior?.status === "pending") throw Error("Agent is already reviewing your offer");
  if (prior?.status === "countered" && prior.attempts >= 3) throw Error("Agent has ended negotiations");
  if (prior?.status === "countered" && prior.decisionDate < dateOf(g)) {
    // A counter is valid for seven calendar days, not indefinitely.
    if (counterDeadline(g,prior) < dateOf(g)) throw Error("Agent counteroffer has expired");
  }
  const current = dateOf(g);
  const attempts = (prior?.status==="countered" ? prior.attempts : 0) + 1;
  const offer: FreeAgentOffer = {
    id: `fa-${g.year}-${g.freeAgentOffers.length + 1}-${playerId}`,
    ...(releaseClause?{releaseClause:{...releaseClause}}:{}),
    ...(tradeProtection?{tradeProtection}:{}),
    ...(contractExtras?{contractExtras}:{}),
    playerId,teamId:g.user,salary:round2(g,salary),years,role,
    submittedDate:current,
    decisionDate:datePlus(current,2+(hash(playerId+":"+attempts) % 3)),
    status:"pending",agentResponse:"reviewing",attempts,
  };
  if(g.competition && g.phase==="regular" && offer.decisionDate>tradeDeadlineDate(g.year,g.competition))
    offer.decisionDate=tradeDeadlineDate(g.year,g.competition);
  if (prior?.status==="countered") {
    offer.replyTo=prior.id;
    closeAgentLetter(g,prior);
    prior.status="withdrawn";
    prior.agentResponse="withdrawn";
  }
  g.freeAgentOffers.push(offer);
  return offer;
}

function closeAgentLetter(g:Game,o:FreeAgentOffer){
  for(const event of g.events??[])if(event.category==="contract"&&event.playerId===o.playerId&&event.action==="contracts"&&event.date===o.decisionDate&&event.requiresResponse){
    event.resolved=true; event.read=true;
  }
}
export function withdrawFreeAgentOffer(g: Game, id: string) {
  const offer = g.freeAgentOffers?.find(o=>o.id===id && o.teamId===g.user);
  if (!offer || !["pending","countered"].includes(offer.status)) throw Error("Offer cannot be withdrawn");
  closeAgentLetter(g,offer);
  offer.status="withdrawn";
  offer.agentResponse="withdrawn";
}

export function processFreeAgentOffers(g: Game): FreeAgentOffer[] {
  const now = dateOf(g);
  const done: FreeAgentOffer[] = [];
  for (const offer of g.freeAgentOffers ?? []) {
    if (offer.status==="countered" && (now>counterDeadline(g,offer) || !g.freeAgents?.some(p=>p.id===offer.playerId))) {
      closeAgentLetter(g,offer);offer.status="expired";offer.agentResponse="expired";done.push(offer);
      continue;
    }
    if (offer.status!=="pending" || offer.decisionDate>now) continue;
    const p = g.freeAgents?.find(player=>player.id===offer.playerId);
    const team = g.teams.find(club=>club.id===offer.teamId);
    if (!p || !team) {
      offer.status="signed-elsewhere";offer.agentResponse="unavailable";done.push(offer);continue;
    }
    if(loanConflict(g,p)||blockedRegistration(g,team,p) || offer.years>termLimit(g) || offer.salary<contractMinimum(g,p)){
      offer.status="expired";offer.agentResponse="expired";done.push(offer);continue;
    }
    if (signingPayroll(g,team)+signingCharge(g,p,offer.salary)>signingCap(g,team)+1e-8 || team.players.length>=CONTRACT_RULES.maxRoster) {
      offer.status="rejected";offer.agentResponse="cap";done.push(offer);continue;
    }
    if (cannotJoin(g,p,team)) {
      offer.status="rejected";offer.agentResponse="club-fit";done.push(offer);continue;
    }
    const {ask,roleGap,interest,target:needed}=offerAssessment(g,team,p,offer.role,offer.years,offer.releaseClause);
    const maximum=maxContractSalary(g.rules.cap);
    const yearsNeeded=desiredFreeAgentYears(p);
    const prior=(g.freeAgentOffers??[]).find(o=>o.id===offer.replyTo&&o.teamId===team.id&&o.playerId===p.id&&o.status==="withdrawn"&&o.counterSalary!==undefined&&o.attempts===offer.attempts-1&&o.decisionDate<=offer.submittedDate&&datePlus(o.decisionDate,7)>=offer.submittedDate);
    const matched=prior && offer.salary>=prior.counterSalary! && offer.years===prior.counterYears && roleGap<=0;
    const score = (offer.salary/Math.max(ask,contractMinimum(g,p)))*76 + Math.min(5,8*(offer.contractExtras?.bonus??0)/Math.max(.0001,offer.salary)) +
      (offer.years >= yearsNeeded ? 8 : -8) -
      Math.max(0,roleGap)*14 + (interest-50)*.35 +
      scoutPersuasion(team);
    const rival=competingTeam(g,p,team);
    const rivalPrefers = rival &&
      (rival.salary > offer.salary * 1.06) &&
      (freeAgentInterest(g,p,rival.team) > freeAgentInterest(g,p,team)+3);
    if (rivalPrefers) {
      try {
        signContract(g,rival.team.id,p.id,rival.years,rival.salary);
        autoLines(rival.team);
        offer.status="signed-elsewhere";
        offer.agentResponse="competitor";
        offer.competingTeamId=rival.team.id;
        done.push(offer);
        continue;
      } catch { /* Agent keeps negotiating if rival offer is no longer legal */ }
    }
    // At the league maximum there is no further raise to offer. A suitable
    // club can still close the deal by meeting the requested term and role.
    const maxDeal = offer.salary === maximum && offer.years >= yearsNeeded && freeAgentInterest(g,p,team) >= 50;
    if ((matched || score>=90 || maxDeal) && offer.salary>=Math.max(ask, matched?0:needed*.96) && roleGap<=0) {
      try {
        signContract(g,team.id,p.id,offer.years,offer.salary,false,undefined,offer.releaseClause,offer.tradeProtection,offer.contractExtras);
        promiseRole(team,p,offer.role);
        // Preserve custom lines; the manager assigns newly signed players manually.
        offer.status="accepted";offer.agentResponse="accepted";done.push(offer);continue;
      } catch {
        offer.status="rejected";offer.agentResponse="cap";done.push(offer);continue;
      }
    }
    if ((g.competition&&g.phase==="regular"&&now>=tradeDeadlineDate(g.year,g.competition)) || offer.attempts>=3 || offer.salary<ask*.56 || (offer.salary===maximum && roleGap<=0 && offer.years>=yearsNeeded)) {
      offer.status="rejected";
      offer.agentResponse=offer.salary<ask*.56?"salary":"club-fit";
    } else {
      offer.status="countered";
      offer.agentResponse=roleGap>0?"role":offer.years<yearsNeeded?"term":"salary";
      offer.counterSalary=Math.min(maximum,round2(g,Math.max(needed,roleGap>0 || offer.years<yearsNeeded?offer.salary:offer.salary*1.05)));
      offer.counterYears=Math.max(offer.years,yearsNeeded);
      offer.counterRole=desiredFreeAgentRole(p,team);
    }
    done.push(offer);
  }
  return done;
}
