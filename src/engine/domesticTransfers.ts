import {leaveRoom} from "./playerOutlook";
import {aiReleaseClause,applicableClause,clauseWage,setClause,isReleaseClause,type ReleaseClause} from "./releaseClauses";
import {funds} from "./europePay";
import {contractMinimum,signingCharge} from "./dealRules";
import {payrollLimit, transferScale} from "./europePay";
import {preservesKhlPlan} from "./khlFinance";
import {canBudgetDeal} from "./payrollPlan";
import { leagueOutlook, buyerWeight } from "./leagueOutlook";
import {waiverWindow} from "./leagueMarket";
import {localBlock,noteMove} from "./registration";
import type { Game, Player, Team } from "./types";
import { autoLines, rankTeams } from "./database";
import { capCharge } from "./cap";
import { askingSalary, rosterFit, salaryTotal, signingPayroll } from "./contracts";
import {checkedExtras} from "./contractExtras";
import { recordContract } from "./contractLedger";
import { detachPlayer, coverFor } from "./buyouts";
import { domesticLevel } from "./domesticBalance";
import { leagues } from "./worldRules";
import { tx } from "./text";
import {
  blockedRegistration,
  cents,
  closedForSeason,
  recordTransfer,
  transferAccount,
  type ClubBid,
} from "./leagueMarket";

const rating = (p: Player) => p.ovr - (p.formAdjustment ?? 0);
const core = (t: Team, p: Player) =>
  p.id === t.captainId || t.alternateCaptainIds?.includes(p.id);
const spots = (p: Player) => (p.pos === "G" ? 1 : p.pos === "D" ? 6 : 4);
function ahead(t: Team, p: Player) {
  return t.players.filter(
    (x) => x.pos === p.pos && x.id !== p.id && rating(x) > rating(p),
  ).length;
}

// Clubs must agree to a release and the player must accept the offered role.
// A buyer cannot force a sale simply by meeting the wage demand.
export function domesticQuote(
  g: Game,
  from: Team,
  to: Team,
  p: Player,
  date = g.calendar?.date,
  bonusNegotiable = false,
) {
  const level = domesticLevel(from),
    relative = rating(p) - level;
  const leaving =
    !!p.tradeRequest ||
    !!g.playerRequests?.listed.some((x) => x.playerId === p.id);
  const buried = ahead(from, p) >= spots(p),
    crowded = ahead(to, p) >= spots(p);
  const expiry = p.years === 1;
  const { required, replacement } = coverFor(from, p);
  const upgrade = rosterFit(to, p) - rosterFit(from, p);
  const competing =
    from.record.gp >= 6 &&
    from.record.pts / Math.max(1, from.record.gp) >=
      (g.competition ? leagues[g.competition].points : 2) * 0.55;
  const price =
    (0.24 +
      Math.max(0, relative + 3) * 0.1 +
      Math.max(0, relative - 3) ** 2 * 0.045 +
      Math.max(0, p.potential - rating(p)) * (p.age < 25 ? 0.055 : 0)) *
    (expiry ? 0.78 : 1 + 0.16 * Math.min(4, p.years - 1)) *
    (leaving ? 0.65 : buried ? 0.8 : competing ? 1.26 : 1);
  const waiver=waiverWindow(g,date);
  const release = !waiver && g.competition ? applicableClause(p,g.competition,to.id) : undefined;
  const regularFee=cents(price*transferScale(g.competition));
  // Do not turn a cheaper voluntary transfer into a mandatory premium.
  const protectedPlayer=core(from,p)||(!leaving&&!buried&&from.id!==g.user&&
    ((relative>=6&&(!expiry||competing))||(!expiry&&relative>=3)));
  const triggered=!!release&&(protectedPlayer || release.fee<=regularFee);
  const fee=waiver?0:triggered?release!.fee:regularFee;
  const years = waiver?p.years:expiry ? (p.age >= 33 ? 1 : 2) : p.years;
  const salary = waiver?p.salary:cents(
    Math.max(p.salary, askingSalary(p, g, to.id)) * (crowded ? 1.13 : 1),
  );
  // A transfer can still fit if a cash bonus replaces part of the annual demand.
  // Keep the default quote strict for AI clubs that never adjust the offer.
  const cashRoom = bonusNegotiable && !waiver ? Math.max(0,transferAccount(g,to).available-fee) : 0;
  const lowest = cents(salary-Math.min(cashRoom/Math.max(1,years),salary*.15,Math.max(0,salary-contractMinimum(g,p))));
  let issue = "";
  if (
    !g.competition ||
    from === to ||
    !from.players.includes(p) ||
    p.injury > 0 ||
    !p.years
  )
    issue = tx(g, "Игрок недоступен", "Player unavailable");
  else if(waiver&&!leaving&&!buried)issue=tx(g,"Нет согласия на драфт отказов","No consent for waivers");
  else if (closedForSeason(g, date))
    issue = tx(g, "Окно закрыто", "Window closed");
  else if(localBlock(g,from,[p],replacement?[replacement]:[]))issue=localBlock(g,from,[p],replacement?[replacement]:[]);
  else if (blockedRegistration(g, to, p,[],date)) issue = blockedRegistration(g, to, p,[],date);
  else if (
    p.loan || p.extension ||
    (core(from, p)&&!triggered) ||
    g.transferBook?.some((x) => x.playerId === p.id && x.year === g.year&&x.from!=="@bonus")
  )
    issue = tx(g, "Клуб не рассматривает продажу", "Club will not sell");
  else if (
    protectedPlayer&&!triggered
  )
    issue = tx(g, "Ключевой игрок клуба", "Core player");
  else if (!leaving && !buried && crowded && (relative >= 1 || p.age < 25))
    issue = tx(
      g,
      "Агент требует больше игрового времени",
      "Agent wants more ice time",
    );
  else if (required && !replacement)
    issue = tx(g, "В клубе нет замены", "No replacement available");
  else if (!release&&!waiver&&!preservesKhlPlan(g,from,(replacement?capCharge(replacement):0)-capCharge(p)))
    issue = tx(g,"Продавец не готов снижать расходы ниже пола зарплат КХЛ","Selling club needs to protect its KHL payroll floor");
  else if (to.players.length >= 30)
    issue = tx(g, "Основной состав заполнен", "Active roster is full");
  else if (
    lowest > g.rules.cap * 0.2 + 1e-8 ||
    signingPayroll(g,to) + signingCharge(g,p,lowest) > payrollLimit(g,to) + 1e-8 ||
    (replacement &&
      salaryTotal(from) - capCharge(p,p.salary,from.khlYear) + capCharge(replacement,replacement.salary,from.khlYear) >
        payrollLimit(g,from) + 1e-8)
  )
    issue = tx(g, "Превышен бюджет зарплат", "Payroll limit exceeded");
  else if(!canBudgetDeal(g,to,p,lowest,years))
    issue=tx(g,"Покупатель оставляет деньги на комплектование состава","Buyer needs room to fill remaining roster spots");
  else if (transferAccount(g, to).available < fee)
    issue = tx(
      g,
      "Недостаточно денег на переход",
      "Insufficient transfer funds",
    );
  return {
    salary,
    years,
    fee,
    issue,
    replacement,
    triggered,
    waiver,
    upgrade,
    buried,
    expiry,
    leaving,
    crowded,
  };
}

export function transferTerms(
  g: Game,
  from: Team,
  to: Team,
  p: Player,
  fee: number,
  years: number,
  salary: number,
  date = g.calendar?.date,
  bonus=0,
  clause?:ReleaseClause,
  playerExit?:number,
) {
  const q = domesticQuote(g, from, to, p, date, true);
  const premium =
    years === q.years
      ? 0
      : (p.age >= 31 && years < q.years) || (p.age < 25 && years > q.years)
        ? 0.12
        : 0.05;
  const guaranteed=clauseWage(g,p,years,cents(q.salary*(1+premium)),contractMinimum(g,p),clause);
  const maxBonus=q.waiver?0:cents(Math.min(guaranteed*.15,Math.max(0,guaranteed-contractMinimum(g,p)))*years);
  const ask=Math.max(contractMinimum(g,p),cents(guaranteed-bonus/Math.max(1,years)));
  let issue=q.issue;
  if(playerExit!==undefined){
    if(q.waiver&&playerExit)issue=tx(g,"Сохраните условия контракта","Claim the existing contract");
    else try{checkedExtras(g,to,p,salary,{playerExit})}catch(e){issue=(e as Error).message}
  }
  if(clause!==undefined&&(q.waiver||!isReleaseClause(g,clause)||(clause.scope==="club"&&clause.target===to.id)))
    issue=tx(g,"Недопустимые отступные","Invalid release clause");
  if(!issue&&q.waiver&&(salary!==p.salary||years!==p.years||fee!==0))issue=tx(g,"Сохраните условия контракта","Claim the existing contract");
  if(!issue&&(!Number.isFinite(bonus)||bonus<0||bonus>maxBonus))issue=tx(g,"Слишком большой подписной бонус","Signing bonus too high");
  if (
    !issue &&
    (!Number.isFinite(fee) ||
      fee < q.fee || (q.triggered && fee!==q.fee) ||
      cents(fee+bonus) > transferAccount(g, to).available)
  )
    issue = tx(g, "Проверьте сумму компенсации", "Check the transfer fee");
  if (
    !issue &&
    (!Number.isInteger(years) ||
      years < 1 ||
      years > Math.max(4, q.years) ||
      !Number.isFinite(salary) ||
      salary < ask ||
      salary > g.rules.cap * 0.2 + 1e-8 ||
      signingPayroll(g,to) + signingCharge(g,p,salary) > payrollLimit(g,to) + 1e-8)
  )
    issue = tx(g, "Проверьте срок и зарплату", "Check the term and salary");
  return { issue, ask, maxBonus };
}

export function completeTransfer(
  g: Game,
  from: Team,
  to: Team,
  p: Player,
  fee: number,
  date = g.calendar?.date,
  terms?: { salary: number; years: number;bonus?:number;releaseClause?:ReleaseClause;playerExit?:number },
) {
  const q = domesticQuote(g, from, to, p, date);
  const { salary, years } = terms ?? q;
  const bonus=terms?.bonus??0;
  const clause=terms?.releaseClause??(q.waiver?undefined:aiReleaseClause(g,to,p,years,salary));
  const check = transferTerms(g, from, to, p, fee, years, salary, date,bonus,clause,terms?.playerExit);
  if (check.issue) throw Error(check.issue);
  noteMove(g,from,[p],[],date);noteMove(g,to,[],[p],date);
  detachPlayer(g, from, p, q.replacement);
  p.currentClub = to.id;
  delete p.roleCommitment;
  if(!q.waiver){
  setClause(p,clause);
  p.contractExtras=bonus||terms?.playerExit?{bonus:bonus||undefined,playerExit:terms?.playerExit||undefined}:undefined;
  p.firstPaidSeason = g.year + Number(g.phase === "offseason");
  delete p.euroOpening;
  p.salary = cents(salary);
  p.years = years;
  p.contractExpiryYear = p.firstPaidSeason + years;
  p.contractRemainingValue = cents(p.salary * years);
  p.contractSource = "generated";
  p.contractType = "international";
  p.contractStatus = "UFA";
  }
  const used = new Set(
    [...to.players, ...(to.farm ?? [])].map((x) => x.number),
  );
  if (used.has(p.number))
    p.number =
      Array.from({ length: 99 }, (_, i) => i + 1).find((n) => !used.has(n)) ??
      p.number;
  leaveRoom(p);
  to.players.push(p);
  if (to.id !== g.user) autoLines(to);
  rankTeams(g);
  recordTransfer(g, p, from.id, to.id, fee, bonus, date, q.triggered);
  if(!q.waiver)recordContract(g, to.id, p, "sign");
  const message =
    (q.triggered?tx(g,"Отступные · ","Release clause · "):"") + from.id +
    " → " +
    to.id +
    " · " +
    p.name +
    " · " + funds(cents(fee),g)+(q.waiver?" · Waivers":bonus?tx(g," · бонус "," · bonus ")+funds(bonus,g):"");
  (g.transactions ??= []).push({
    year: g.year,
    round: g.round,
    date,
    kind: "trade",
    mechanism: "fee",
    playerIds: [p.id],
    moves: [{ id: p.id, from: from.id, to: to.id, ovr: rating(p) }],
    message,
  });
  g.news.unshift(message);
  return message;
}

export function settleDomesticBid(g: Game, bid: ClubBid, accept: boolean) {
  const current = g.clubBids?.find(
    (x) =>
      x.playerId === bid.playerId &&
      x.year === bid.year &&
      x.round === bid.round &&
      x.buyer === bid.buyer,
  );
  const from = g.teams.find((t) => t.id === g.user)!,
    to = g.teams.find((t) => t.id === bid.buyer);
  const player = from.players.find((p) => p.id === bid.playerId);
  if (
    !current ||
    !to ||
    !player ||
    g.year !== current.year ||
    g.round > current.round + 2
  )
    throw Error(tx(g, "Предложение истекло", "Offer expired"));
  if (accept)
    completeTransfer(g, from, to, player, current.fee);
  else g.clubBids = g.clubBids!.filter((x) => x !== current);
}

export function solicitClubBid(g: Game, date: string) {
  const from = g.teams.find((t) => t.id === g.user)!;
  g.clubBids = (g.clubBids ?? []).filter(
    (b) =>
      b.year === g.year &&
      b.round + 2 >= g.round &&
      from.players.some((p) => p.id === b.playerId),
  );
  if (g.clubBids.length || closedForSeason(g, date) || g.round % 5 !== 2)
    return;
  // Shortlist a different club each time. Youth, performance and a vacant
  // position matter more than a random choice from the full team sheet.
  const rivals = g.teams.filter((t) => t.id !== g.user);
  const start = (Math.floor(g.round / 5) + g.year) % rivals.length;
  const named=new Set(from.players.flatMap(p=>p.releaseClause?.scope==="club"?[p.releaseClause.target]:[]));
  const buyers=new Set([...rivals.slice(start),...rivals.slice(0,start)].slice(0,3));
  for(const t of rivals)if(named.has(t.id))buyers.add(t);
  const bids = [...buyers]
    .flatMap(buyer=>{
      const bid=bestClubBid(g,from,buyer,date);
      return bid ? [{buyer,...bid}] : [];
    }).sort((a,b)=>b.best.score-a.best.score);
  if (!bids.length) return;
  const { buyer, best, fee } = bids[0];
  if(best.q.triggered)return completeTransfer(g,from,buyer,best.p,fee,date);
  g.clubBids.push({
    year: g.year,
    round: g.round,
    buyer: buyer.id,
    playerId: best.p.id,
    fee,
  });
  const message =
    buyer.name + " · " + best.p.name + " · " + funds(fee,g);
  g.news.unshift(message);
  return message;
}

// The same agent and club requirements apply to ordinary and deadline bids.
function bestClubBid(
  g: Game,
  from: Team,
  buyer: Team,
  date: string,
  eligible: (p: Player) => boolean = () => true,
  premium = 1.1,
) {
  const plan = leagueOutlook(g).get(buyer.id)!;
  const targets = from.players
    .filter((p) => (!core(from,p)||!!p.releaseClause) && p.injury <= 0 && eligible(p))
    .map((p) => {
      const q = domesticQuote(g, from, buyer, p, date);
      const score =
        q.upgrade + buyerWeight(plan,buyer,p)*.45 +
        Math.max(0, 25 - p.age) * 0.25 +
        (q.leaving ? 5 : 0) +
        (q.buried ? 2 : 0) -
        (q.crowded ? 6 : 0);
      return { p, q, score };
    })
    .filter((x) => !x.q.issue && x.score > 0)
    .sort((a, b) => b.score - a.score);
  const best = targets[0];
  if (!best) return;
  const fee = best.q.triggered ? best.q.fee : Math.min(
    transferAccount(g, buyer).available,
    cents(best.q.fee * premium),
  );
  return { best, fee };
}

export function approachOnDeadline(
  g: Game,
  buyer: Team,
  hour: number,
  eligible: (p: Player) => boolean,
) {
  const state = g.deadlineMarket!,
    seller = g.teams.find((t) => t.id === g.user)!;
  const bid = bestClubBid(
    g,
    seller,
    buyer,
    g.calendar!.date,
    (p) =>
      eligible(p) &&
      !state.offers.some((o) => o.give === p.id) &&
      !g.clubBids?.some((b) => b.playerId === p.id),
    1.1 + 0.025 * (hour - 9),
  );
  if (!bid) return false;
  const { best, fee } = bid;
  if(best.q.triggered){
    completeTransfer(g,seller,buyer,best.p,fee,g.calendar!.date);
    state.offers.push({hour,team:buyer.id,give:best.p.id,fee,incoming:funds(fee,g),outgoing:best.p.name,status:"accepted"});
    return true;
  }
  state.offers.push({
    hour,
    team: buyer.id,
    give: best.p.id,
    fee,
    incoming: funds(fee,g),
    outgoing: best.p.name,
    status: "pending",
  });
  return true;
}

export function checkDeadlineSale(
  g: Game,
  offer: import("./types").DeadlineOffer,
) {
  const from = g.teams.find((t) => t.id === g.user)!;
  const to = g.teams.find((t) => t.id === offer.team);
  const p = from.players.find((x) => x.id === offer.give);
  const fee = offer.fee;
  if (!g.competition || !to || !p || fee === undefined) return;
  const q = domesticQuote(g, from, to, p);
  if (!transferTerms(g, from, to, p, fee, q.years, q.salary).issue)
    return { from, to, p, fee };
}
