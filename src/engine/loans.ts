import {hostedNhlPlayer,assignmentBlock} from "./nhlReserve";
import {clubCost, payrollLimit} from "./europePay";
import {preservesKhlPlan} from "./khlFinance";
import { dateForRound, defaultCalendarDate, preseasonStart } from "./seasonCalendar";
import { waiverWindow } from "./leagueMarket";
import { localBlock, noteMove } from "./registration";
import type { Game, Player, Team } from "./types";
import { rankTeams, autoLines } from "./database";
import { capCharge,underKhlCap } from "./cap";
import { salaryTotal, rosterFit } from "./contracts";
import {
  blockedRegistration,
  closedForSeason,
  tradeDeadlineDate,
} from "./leagueMarket";
import { tx } from "./text";
import { coverFor, detachPlayer } from "./buyouts";
import { domesticLevel } from "./domesticBalance";
import { seeded } from "./names";
import { sheetFor } from "./registration";

export type Loan = {
  parent: string;
  club: string;
  year: number;
  start: number;
  /** Only old saves use a positive end round. */
  end: number;
  startedOn?: string;
  returnDate?: string;
  share: number;
  reserve: boolean;
  number: number;
  gp: number;
};
export const loanMonths = [1, 2, 3, 6] as const;

// Dates are ISO calendar days. Clamp the original day once, so e.g.
// Jan 31 + 1 month lands on Feb 28/29 and Jan 31 + 2 on Mar 31.
export function loanReturnDate(start: string, months: number) {
  if (!loanMonths.some(n => n === months) || !/^\d{4}-\d{2}-\d{2}$/.test(start)) return;
  const d = new Date(start + "T00:00:00Z");
  if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0, 10) !== start) return;
  const day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + months + 1, 0);
  d.setUTCDate(Math.min(day, d.getUTCDate()));
  return d.toISOString().slice(0, 10);
}

function lastRegularDate(g: Game) {
  return dateForRound(g, g.schedule.at(-1)!.round).toISOString().slice(0, 10);
}

function validLoanTerm(g: Game, d: Loan) {
  if (d.startedOn === undefined && d.returnDate === undefined)
    return d.end === 0 || (Number.isInteger(d.end) && d.end > d.start && d.end <= g.schedule.at(-1)!.round + 1);
  const { startedOn, returnDate } = d;
  return d.end === 0 && typeof startedOn === "string" && typeof returnDate === "string" &&
    (startedOn >= preseasonStart(g) || startedOn >= g.year + "-09-01") && returnDate <= lastRegularDate(g) &&
    loanMonths.some(n => loanReturnDate(startedOn, n) === returnDate);
}

export function loanLabel(g: Game, deal: { returnDate?: string; end?: number }) {
  if (deal.returnDate) {
    const day = new Date(deal.returnDate + "T00:00:00Z");
    return tx(g, "Возврат · ", "Returns · ") +
      day.toLocaleDateString(g.language ?? "ru", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
  }
  if (deal.end) return tx(g, "До конца тура ", "Through round ") + deal.end;
  return tx(g, "До конца сезона", "Season end");
}

const money = (n: number) => Math.round(n * 1e6) / 1e6;
const all = (t: Team) => [...t.players, ...(t.farm ?? [])];
export function currentLoans(g: Game) {
  return g.teams.flatMap((t) =>
    all(t)
      .filter((p) => p.loan)
      .map((p) => ({ p, t, deal: p.loan! })),
  );
}
export function rebuildLoans(g: Game) {
  if (!g.competition) return;
  const teams = new Map(g.teams.map((t) => [t.id, t]));
  for (const t of g.teams) t.loanCharge = t.returningCharge = 0;
  for (const { p, t, deal: d } of currentLoans(g)) {
    const owner = teams.get(d.parent);
    if (
      !owner ||
      t.id !== d.club ||
      owner === t ||
      d.year !== g.year ||
      !Number.isInteger(d.start) ||
      d.start < 0 ||
      d.start > g.round ||
      !validLoanTerm(g, d) ||
      ![50, 75, 100].includes(d.share) ||
      typeof d.reserve !== "boolean" ||
      !Number.isInteger(d.number) ||
      !Number.isInteger(d.gp) ||
      d.gp < 0 ||
      p.extension ||
      !t.players.includes(p) ||
      !(p.salary > 0)
    )
      throw Error("Invalid loan contract");
    if (!d.reserve && p.years > 1)
      owner.returningCharge = money((owner.returningCharge ?? 0) + underKhlCap(p,owner.khlYear?g.year+1:undefined,clubCost(p)));
    owner.loanCharge = money(
      (owner.loanCharge ?? 0) + (underKhlCap(p,owner.khlYear,clubCost(p)) * (100 - d.share)) / 100,
    );
  }
}
export function loanQuote(
  g: Game,
  from: Team,
  to: Team,
  p: Player,
  share = 75,
  term = 0,
  date = g.calendar?.date,
) {
  const active = from.players.includes(p);
  const cover = active
    ? coverFor(from, p)
    : { required: false, replacement: undefined };
  const startedOn = date ?? defaultCalendarDate(g);
  const returnDate = loanReturnDate(startedOn, term);
  const base = p.ovr - (p.formAdjustment ?? 0);
  const group = to.players
    .filter((x) => x.pos === p.pos && !x.injury)
    .sort((a, b) => b.ovr - a.ovr);
  const slot = p.pos === "G" ? 1 : p.pos === "D" ? 6 : 4;
  const depth = group.filter((x) => x.ovr-(x.formAdjustment??0) > base).length;
  const involved =
    from.goalie === p.id ||
    [...from.lines.flat(), ...from.defense.flat()].includes(p.id);
  const senior = involved && base >= domesticLevel(from) + 3;
  const wantsOut =
    !!p.tradeRequest ||
    !!g.playerRequests?.listed.some((x) => x.playerId === p.id);
  const minimum = senior || p.age > 27 ? 100 : active && involved ? 75 : 50;
  const borrower = money((clubCost(p) * share) / 100),
    owner = money(clubCost(p) - borrower);
  let issue = "";
  if (
    !g.competition ||
    !g.teams.includes(from) ||
    !g.teams.includes(to) ||
    from === to ||
    !all(from).includes(p) ||
    !p.years ||
    p.injury > 0 ||
    p.age < 16
  )
    issue = tx(g, "Игрок недоступен", "Player unavailable");
  else if (
    g.phase !== "regular" ||
    closedForSeason(g, date) ||
    waiverWindow(g, date)
  )
    issue = tx(
      g,
      "Аренда закрыта до следующего сезона",
      "Loans closed until next season",
    );
  else if (
    assignmentBlock(g,p) || hostedNhlPlayer(g,p) ||
    p.lastLoanYear === g.year ||
    p.extension ||
    p.id === from.captainId ||
    from.alternateCaptainIds?.includes(p.id) ||
    g.transferBook?.some((x) => x.playerId === p.id && x.year === g.year&&x.from!=="@bonus") ||
    (senior && !wantsOut && from.id !== g.user)
  )
    issue = tx(
      g,
      "Клуб не готов отдать игрока в аренду",
      "Club will not release this player on loan",
    );
  else if (
    active &&
    localBlock(g, from, [p], cover.replacement ? [cover.replacement] : [])
  )
    issue = localBlock(
      g,
      from,
      [p],
      cover.replacement ? [cover.replacement] : [],
    );
  else if (blockedRegistration(g, to, p, [], date))
    issue = blockedRegistration(g, to, p, [], date);
  else if (cover.required && !cover.replacement)
    issue = tx(g, "У клуба нет замены", "No replacement available");
  else if (
    to.players.length >= 30 ||
    to.players.filter((x) => x.loan).length >= 3
  )
    issue = tx(g, "Нет места для аренды", "No loan slot available");
  else if (
    term !== 0 && (!returnDate || returnDate > lastRegularDate(g) || startedOn < preseasonStart(g))
  )
    issue = tx(
      g,
      "Срок превышает остаток регулярного чемпионата",
      "Term exceeds remaining regular season",
    );
  else if (![50, 75, 100].includes(share) || share < minimum)
    issue =
      tx(g, "Клуб просит оплатить не менее ", "Club requires at least ") +
      minimum +
      "%";
  else if (!wantsOut && depth > slot)
    issue = tx(
      g,
      "Агент сомневается в игровой практике",
      "Agent doubts there will be enough ice time",
    );
  else if (
    to.id !== g.user &&
    depth >= slot &&
    base < domesticLevel(to) - 2 &&
    !to.players.some((x) => x.injury > 0 && x.pos === p.pos)
  )
    issue = tx(
      g,
      "Нет потребности на этой позиции",
      "No need at this position",
    );
  else if (active&&!preservesKhlPlan(g,from,(cover.replacement?capCharge(cover.replacement):0)-capCharge(p)))
    issue=tx(g,"Аренда оставит клуб ниже пола зарплат КХЛ","Parent club needs to protect its KHL payroll floor");
  else if (
    salaryTotal(to) + underKhlCap(p,to.khlYear,borrower) > payrollLimit(g,to) + 1e-8 ||
    salaryTotal(from) -
      (active ? capCharge(p,p.salary,from.khlYear) : 0) +
      underKhlCap(p,from.khlYear,owner) +
      (cover.replacement ? capCharge(cover.replacement,cover.replacement.salary,from.khlYear) : 0) >
        payrollLimit(g,from) + 1e-8
  )
    issue = tx(
      g,
      "Недостаточно места в ведомости",
      "Insufficient payroll space",
    );
  return {
    issue,
    borrower,
    owner,
    startedOn,
    returnDate,
    minimum,
    cover: cover.replacement,
    active,
    depth,
  };
}
function number(t: Team, p: Player, preferred: number) {
  const used = new Set(
    all(t)
      .filter((x) => x !== p)
      .map((x) => x.number),
  );
  return used.has(preferred)
    ? (Array.from({ length: 99 }, (_, i) => i + 1).find((n) => !used.has(n)) ??
        preferred)
    : preferred;
}
function announce(
  g: Game,
  p: Player,
  from: Team,
  to: Team,
  returning: boolean,
  date = g.calendar?.date,
) {
  const message =
    tx(
      g,
      returning ? "Возврат из аренды" : "Аренда",
      returning ? "Loan return" : "Loan",
    ) +
    " · " +
    p.name +
    " · " +
    from.id +
    " → " +
    to.id +
    (p.loan ? " · " + p.loan.share + "% · " + loanLabel(g, p.loan) : "");
  g.news.unshift(message);
  (g.transactions ??= []).push({
    year: g.year,
    round: g.round,
    date,
    mechanism: returning ? "return" : "loan",
    message,
    playerIds: [p.id],
    moves: [{ id: p.id, from: from.id, to: to.id, ovr: p.ovr }],
  });
}
export function agreeLoan(
  g: Game,
  fromId: string,
  toId: string,
  pid: string,
  share: number,
  term: number,
  date = g.calendar?.date,
) {
  const from = g.teams.find((t) => t.id === fromId),
    to = g.teams.find((t) => t.id === toId);
  const p = from && all(from).find((x) => x.id === pid);
  if (!from || !to || !p) throw Error("Player unavailable");
  const q = loanQuote(g, from, to, p, share, term, date);
  if (q.issue) throw Error(q.issue);
  noteMove(g, from, [p], [], q.startedOn);
  noteMove(g, to, [], [p], q.startedOn);
  detachPlayer(g, from, p, q.cover);
  p.loan = {
    parent: from.id,
    club: to.id,
    year: g.year,
    start: g.round,
    end: 0,
    ...(q.returnDate && { startedOn: q.startedOn, returnDate: q.returnDate }),
    share,
    reserve: !q.active,
    number: p.number,
    gp: p.stats.gp,
  };
  p.number = number(to, p, p.number);
  p.currentClub = to.id;
  to.players.push(p);
  rebuildLoans(g);
  autoLines(to);
  rankTeams(g);
  announce(g, p, from, to, false, q.startedOn);
}
export function loanGames(p:Player){
  const deal=p.loan;
  if(!deal)return 0;
  const regular=p.history.find(x=>x.year===deal.year&&!x.stage);
  return Math.max(0,(regular?.stats.gp??0)+p.stats.gp-deal.gp);
}
export function recallAllowed(g: Game, p: Player) {
  const d = p.loan;
  return (
    !!d &&
    d.parent === g.user &&
    g.round >= d.start + 3 &&
    g.phase === "regular" &&
    !closedForSeason(g) &&
    loanGames(p) < (g.round - d.start) * 0.5
  );
}
function returnOne(g: Game, t: Team, p: Player, final: boolean, date = g.calendar?.date) {
  const d = p.loan!,
    owner = g.teams.find((x) => x.id === d.parent)!;
  const cover = coverFor(t, p);
  if (cover.required && !cover.replacement && !final)
    throw Error("No replacement for loanee");
  noteMove(g, t, [p], [], date);
  noteMove(g, owner, [], [p], date);
  detachPlayer(g, t, p, cover.replacement);
  delete p.loan;
  p.lastLoanYear = g.year;
  p.currentClub = owner.id;
  p.number = number(owner, p, d.number);
  rebuildLoans(g);
  if (
    !d.reserve &&
    owner.players.length < 30 &&
    salaryTotal(owner) + capCharge(p,p.salary,owner.khlYear) <= payrollLimit(g,owner) + 1e-8
  )
    owner.players.push(p);
  else (owner.farm ??= []).push(p);
  autoLines(owner);
  announce(g, p, t, owner, true, date);
}
export function recallLoan(g: Game, id: string) {
  const entry = currentLoans(g).find((x) => x.p.id === id);
  if (!entry || !recallAllowed(g, entry.p))
    throw Error(
      tx(g, "Досрочный отзыв недоступен", "Early recall unavailable"),
    );
  returnOne(g, entry.t, entry.p, false);
  rankTeams(g);
}
export function settleLoans(g: Game, final = false, date = g.calendar?.date) {
  if (!g.competition) return;
  const list = currentLoans(g).filter(
    ({ deal }) => final || (deal.returnDate ? !!date && deal.returnDate <= date : deal.end > 0 && deal.end <= g.round),
  );
  for (const { t, p, deal } of list) {
    const due = deal.returnDate;
    returnOne(g, t, p, final, due && date && due <= date ? due : date);
  }
  if (list.length) rankTeams(g);
}
export function loanDay(g: Game, date: string) {
  if (
    !g.competition ||
    g.phase !== "regular" ||
    g.round % 6 !== 3 ||
    date >= tradeDeadlineDate(g.year, g.competition) ||
    closedForSeason(g, date)
  )
    return;
  const pool = g.teams.filter((x) => x.id !== g.user);
  const start =
    seeded(g.year + ":" + g.round + ":" + g.marketSeed) % pool.length;
  for (let i = 0; i < pool.length; i++) {
    const to = pool[(start + i) % pool.length];
    if (to.players.length >= 26 || to.players.some((p) => p.loan)) continue;
    const needs = to.players.filter((p) => p.injury >= 3);
    const candidates = pool
      .filter((x) => x !== to)
      .flatMap((from) =>
        (from.farm ?? [])
          .filter(
            (p) =>
              p.age <= 25 &&
              !p.injury &&
              !p.loan &&
              !p.extension &&
              p.ovr >= domesticLevel(to) - 6,
          )
          .map((p) => ({
            from,
            p,
            score:
              rosterFit(to, p) +
              p.ovr -
              domesticLevel(to) +
              (needs.some((x) => p.pos === x.pos) ? 10 : 0),
          })),
      )
      .sort((a, b) => b.score - a.score)
      .slice(0, 8);
    for (const { from, p } of candidates) {
      const q = loanQuote(g, from, to, p, 75, 0, date);
      if (q.issue || q.depth >= (p.pos === "G" ? 2 : p.pos === "D" ? 6 : 4))
        continue;
      const projected = {
        ...to,
        players: [...to.players, p],
        lines: to.lines.map((row) => [...row]),
        defense: to.defense.map((row) => [...row]),
      };
      autoLines(projected);
      if (!sheetFor(projected, g.year).selected.includes(p)) continue;
      agreeLoan(g, from.id, to.id, p.id, 75, 0, date);
      return;
    }
  }
}
