import {nhlBlock,hostedNhlPlayer,assignmentBlock} from "./nhlReserve";
import {developmentAge} from "./expandedRules";
import {roundMoney, payrollLimit} from "./europePay";
import {khlFundDue} from "./khlFinance";
import {isImport,licenceBlock,movementBlock} from "./registration";
import type { Game, Player, Team } from "./types";
import type { LeagueId } from "./worldRules";
import { tx } from "./text";

// Local registration cutoffs are season templates. Where no earlier domestic
// date is modelled, use the Northern Hemisphere IIHF transfer window.
export function internationalDeadline(year: number) {
  const end = new Date(Date.UTC(year + 1, 1, 15));
  const day = end.getUTCDay();
  if (day === 0 || day === 6) end.setUTCDate(15 + (day === 0 ? 1 : 2));
  return end.toISOString().slice(0, 10);
}
export function tradeDeadlineDate(year: number, id?: LeagueId) {
  if (!id) return year + 1 + "-03-05";
  if (id === "NED") return year + "-11-14";
  if (id === "METAL" || id === "DIV1") return year+1+"-01-31";
  if (id === "KHL") return year + 1 + "-01-25";
  if (id === "ELH" || id === "MAXA" || id === "POL2") return year + 1 + "-01-31";
  if (id === "SHL" || id === "HA" || id === "LIIGA" || id === "MESTIS") return year + 1 + "-02-15";
  return internationalDeadline(year);
}
export function closedForSeason(g: Game, date = g.calendar?.date) {
  const end = tradeDeadlineDate(g.year, g.competition);
  if(g.competition==="NED"&&g.phase==="regular"&&date&&date>g.year+"-09-14"&&date<g.year+"-11-07")return true;
  return (
    g.phase === "playoffs" ||
    (g.phase === "regular" &&
      ((!!date && date > end) ||
        (date === end &&
          g.deadlineMarket?.year === g.year &&
          g.deadlineMarket.hour >= 15)))
  );
}
export function blockedRegistration(g: Game, team: Team, p: Player, leaving:Player[]=[],date=g.calendar?.date) {
  const rights=p.exitRights;
  if(rights&&g.year<rights.through&&(rights.club===team.id||rights.league===g.competition&&!!rights.league))
    return tx(g,"Ограничение после выкупа до ","Exit restriction until ")+rights.through+" · "+rights.club;
  const rental=assignmentBlock(g,p,date);
  if(rental)return rental;
  if(!g.competition||hostedNhlPlayer(g,p)){
    const hold=nhlBlock(g,p,team.id,date);
    // An NHL club can trade the existing contract after recall. Only a
    // free signing (or a sale by the loan host) needs the reserve check.
    if(hold && (g.competition || !g.teams.some(t=>t.players.includes(p)||t.farm?.includes(p))))return hold;
  }
  const max=developmentAge(g.competition);
  if(max&&p.age+Number(g.phase==="offseason")>max)return tx(g,"Возраст игрока выше лимита лиги","Over the league age limit");
  if((g.competition==="NL"||g.competition==="SL")&&g.phase==="regular"&&date&&
      date>g.year+1+"-02-01"&&!isImport(team,p))
    return tx(g,"Регистрация игроков со швейцарским статусом завершилась 1 февраля","Registration for Swiss-status players closed on 1 February");
  if (g.competition && closedForSeason(g,date))
    return tx(
      g,
      "Регистрация закрыта до межсезонья",
      "Registration closed until the offseason",
    );
  if (
    team.terminations?.some(
      (b) => b.playerId === p.id && b.noReturnThrough >= g.year,
    )
  )
    return tx(
      g,
      "Нельзя вернуть игрока в период запрета после выкупа",
      "This club cannot re-sign the player during the buyout restriction",
    );
  return movementBlock(g,team,p,leaving,date)||licenceBlock(g,team,p,leaving);
}

export interface Settlement {
  playerId: string;
  name: string;
  year: number;
  noReturnThrough: number;
  model: "nhl" | "khl" | "agreement";
  payments: { year: number; cash: number; cap: number }[];
}
export interface TransferEntry {
  releaseTriggered?: boolean;
  year: number;
  round: number;
  date?: string;
  name: string;
  playerId: string;
  from: string;
  to: string;
  fee: number;
  bonus: number;
}
export interface ClubBid {
  year: number;
  round: number;
  buyer: string;
  playerId: string;
  fee: number;
}
export const cents = roundMoney;
export const chargeFor = (t: Team, year: number) =>
  (t.terminations ?? []).reduce(
    (sum, item) => sum + (item.payments.find((p) => p.year === year)?.cap ?? 0),
    0,
  );

export function transferAccount(g: Game, t: Team, year = g.year) {
  // Cash for registration, signing bonuses and negotiated exits. This is a
  // separate owner allocation, not payroll space or the stadium account.
  const opening = cents(
    payrollLimit(g,t) * (0.105 + Math.min(0.055, (t.arenaCapacity ?? 7000) / 350000)),
  );
  let scouting = 0;
  for (const file of Object.values(g.internationalReports ?? {}))
    if (file.year === year && file.club === t.id) scouting += file.spent;
  let income = 0,
    fees = 0,
    bonus = 0,
    exits = 0;
  for (const entry of g.transferBook ?? []) {
    if (entry.year !== year) continue;
    if (entry.to === t.id) {
      fees += entry.fee;
      bonus += entry.bonus;
    }
    if (entry.from === t.id) income += entry.fee;
  }
  for (const b of t.terminations ?? [])
    if (b.model !== "nhl")
      exits += b.payments.find((p) => p.year === year)?.cash ?? 0;
  // The owner pays the assessment. Reduce the following transfer grant,
  // never create negative starting cash or an artificial salary-cap charge.
  const fund=g.competition==="KHL"?Math.min(opening,khlFundDue(t,year)):0;
  const development=t.oberDevelopment;
  const youthFee=development?.paidYear===year?development.fee??0:0;
  const youthAward=development?.paidYear===year?development.award??0:0;
  return {
    opening,
    income: cents(income),
    fees: cents(fees),
    bonus: cents(bonus),
    exits: cents(exits),
    fund,
    youthFee,youthAward,
    scouting: cents(scouting),
    available: cents(opening + income - fees - bonus - exits - scouting - fund - youthFee + youthAward),
  };
}
export function recordTransfer(
  g: Game,
  p: Player,
  from: string,
  to: string,
  fee: number,
  bonus = 0,
  date = g.calendar?.date,
  releaseTriggered = false,
) {
  (g.transferBook ??= []).push({
    year: g.year,
    round: g.round,
    date,
    name: p.name,
    ...(releaseTriggered?{releaseTriggered:true}:{}),
    playerId: p.id,
    from,
    to,
    fee: cents(fee),
    bonus: cents(bonus),
  });
}

export function validateMarket(g: Game) {
  const valid = (n: number) => Number.isFinite(n) && n >= 0 && n <= 1000;
  const validYear = (n: number) => Number.isSafeInteger(n) && n >= 0;
  if (
    g.transferBook !== undefined &&
    (!Array.isArray(g.transferBook) ||
      g.transferBook.some(
        (x) =>
          !x ||
          !validYear(x.year) ||
          !valid(x.bonus) ||
          !valid(x.fee) ||
          typeof x.to !== "string" ||
          typeof x.from !== "string" ||
          typeof x.playerId !== "string" ||
          typeof x.name !== "string",
      ))
  )
    throw Error("Invalid transfer account");
  if (
    g.clubBids !== undefined &&
    (!Array.isArray(g.clubBids) ||
      g.clubBids.some(
        (x) =>
          !x ||
          !validYear(x.year) ||
          !validYear(x.round) ||
          !valid(x.fee) ||
          typeof x.buyer !== "string" ||
          typeof x.playerId !== "string",
      ))
  )
    throw Error("Invalid transfer bid");
  for (const t of g.teams) {
    if (
      t.terminations !== undefined &&
      (!Array.isArray(t.terminations) ||
        t.terminations.some(
          (b) =>
            !b ||
            !["nhl", "khl", "agreement"].includes(b.model) ||
            typeof b.playerId !== "string" ||
            typeof b.name !== "string" ||
            !validYear(b.year) ||
            !validYear(b.noReturnThrough) ||
            !Array.isArray(b.payments) ||
            !b.payments.length ||
            b.payments.length > 40 ||
            b.payments.some(
              (x, i) =>
                !x ||
                !validYear(x.year) ||
                !valid(x.cash) ||
                !Number.isFinite(x.cap) ||
                Math.abs(x.cap) > 200 ||
                (i > 0 && x.year !== b.payments[i - 1].year + 1),
            ),
        ))
    )
      throw Error("Invalid buyout schedule");
    t.buyoutCharge = chargeFor(t, g.year);
    for (const p of [...t.players, ...(t.farm ?? [])]) {
      if (
        p.firstPaidSeason !== undefined &&
        (!validYear(p.firstPaidSeason) || p.firstPaidSeason > g.year + 1)
      )
        throw Error("Invalid contract start");
      const ext = p.extension;
      if (
        ext !== undefined &&
        (!ext ||
          !validYear(ext.start) ||
          !valid(ext.salary) ||
          (g.competition ? ext.salary<=0 : ext.salary < 0.8) ||
          !Number.isInteger(ext.years) ||
          ext.years < 1 ||
          ext.years > 7)
      )
        throw Error("Invalid extension");
    }
  }
}

export const waiverWindow=(g:Game,date=g.calendar?.date)=>g.competition==="NED"&&g.phase==="regular"&&!!date&&date>g.year+"-09-01";
export function internationalClosed(g:Game,date=g.calendar?.date){
 if(g.competition==="NED"&&g.phase==="regular"&&date)return date>g.year+"-10-01";
 return closedForSeason(g,date);
}
