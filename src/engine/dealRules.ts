import {assignmentBlock,nhlBlock} from "./nhlReserve";
import {khlMinimum} from "./khlWage";
import {wageMin, payrollLimit} from "./europePay";
import {khlCap,regulatedKhl} from "./khlFinance";
import type { Game, Player, Team } from "./types";
import { fixedCharge, khlAge, rosterCharge, underKhlCap } from "./cap";
import { recordContract } from "./contractLedger";
import { tx } from "./text";

// CBA 2026–30, articles 8, 9 and 11. Hold the last published floor beyond 2029/30.
// The European leagues use the game's own normalised payroll units.
export const nhlMinimum = (year: number) =>
  (85 + 5 * Math.min(3, Math.max(0, year - 2026))) / 100;
export const wageFloor = (g: Game, next = false) =>
  g.competition
    ? wageMin(g.competition)
    : nhlMinimum(g.year + Number(next || g.phase === "offseason"));
// Published increases only. Preserve custom caps and individual club budgets.
export const nextCap = (g: Game) =>
  regulatedKhl(g) ? khlCap(g.year+1) :
  !g.competition && g.year === 2026 && g.rules.cap === 104
    ? 113.5
    : g.rules.cap;
export const signingCap = (g: Game, team?:Team) =>
  team&&g.competition&&!regulatedKhl(g) ? payrollLimit(g,team) :
  g.phase === "offseason" ? nextCap(g) : g.rules.cap;
export const termLimit = (g: Game, owned = false) =>
  g.competition ? 4 : owned ? 7 : 6;
export const base = (p: Player) => p.ovr - (p.formAdjustment ?? 0);
export const depthRank = (team: Team, p: Player) =>
  1 +
  team.players.filter(
    (x) => x.id !== p.id && x.pos === p.pos && base(x) > base(p),
  ).length;

export function signingAge(p: Player, year: number) {
  if (p.birthDate)
    return (
      year -
      Number(p.birthDate.slice(0, 4)) -
      Number(p.birthDate.slice(5) > "09-15")
    );
  return p.birthYear ? year - p.birthYear : p.age;
}

export function juniorRestriction(p: Player, year: number) {
  return (
    ["OHL", "WHL", "QMJHL"].includes(p.draftLeague ?? "") &&
    signingAge(p, year) < 20
  );
}

export function rookieTerms(p: Player, year: number) {
  const age = signingAge(p, year);
  const years = age <= 21 ? 3 : age <= 23 ? 2 : 1;
  // A single cap hit represents the average of the permitted annual schedule.
  const premium =
    (p.draftOverall ?? 225) <= 32
      ? 0.175
      : (p.draftOverall ?? 225) <= 96
        ? 0.125
        : 0.075;
  const total = Array.from(
    { length: years },
    (_, i) => nhlMinimum(year + i) + premium,
  ).reduce((a, b) => a + b, 0);
  return {
    age,
    years,
    salary: Math.round((total / years) * 1000) / 1000,
    total: Math.round(total * 1000) / 1000,
  };
}

export function unsignedRights(p: Player) {
  const year = p.draftYear ?? Number(/^draft-(\d{4})-/.exec(p.id)?.[1]);
  if (!year) return;
  return { year, through: p.rightsThrough ?? year + 4 };
}
export function entryQuote(
  g: Game,
  team: Team,
  p: Player,
  target: "NHL" | "AHL",
) {
  const terms = rookieTerms(p, g.year);
  const rights = unsignedRights(p);
  let issue = assignmentBlock(g,p)||nhlBlock(g,p,team.id);
  if (issue) return { ...terms, issue };
  if (
    g.competition ||
    !team.prospects?.includes(p) ||
    p.years > 0 ||
    !p.draftOverall
  )
    issue = tx(g, "Нет прав на игрока", "No draft rights");
  else if (
    g.phase !== "regular" ||
    terms.age < 18 ||
    terms.age > 24 ||
    (rights && rights.year > g.year)
  )
    issue = tx(
      g,
      "Подписание доступно в новом сезоне",
      "Sign during the regular season or camp",
    );
  else if (
    rights &&
    (rights.through < g.year ||
      (g.calendar?.date ?? "") > rights.through + "-06-01")
  )
    issue = tx(g, "Права на игрока истекли", "Draft rights expired");
  else if (p.holdoutUntil && g.year < p.holdoutUntil)
    issue = tx(
      g,
      "Агент отложил переговоры до следующего лета",
      "Agent will reopen talks next summer",
    );
  else if (target === "AHL" && juniorRestriction(p, g.year))
    issue = tx(
      g,
      "До 20 лет доступна только основа или юниорская команда",
      "NHL or junior team only before age 20",
    );
  else if (target === "AHL" && (team.farm?.length ?? 0) >= 30)
    issue = tx(g, "Резерв заполнен", "Affiliate roster full");
  else if (target === "NHL" && team.players.length >= 30)
    issue = tx(g, "Состав заполнен", "Roster full");
  else if (
    target === "NHL" &&
    rosterCharge(team.players) + fixedCharge(team) + terms.salary >
      g.rules.cap + 1e-8
  )
    issue = tx(g, "Недостаточно места под потолком", "Insufficient cap room");
  return { ...terms, issue };
}

// Article 9.1(d). An 18-year-old may slide twice, but only in consecutive
// seasons. A 19-year-old turning 20 by Dec 31 does not qualify.
export function slideAllowance(p: Player, year: number) {
  const age = signingAge(p, year);
  if (age === 18) return 2;
  const born = p.birthDate ? Number(p.birthDate.slice(0, 4)) : p.birthYear;
  return age === 19 && (!born || year - born === 19) ? 1 : 0;
}

export function rookieGames(p: Player, season: number) {
  // The regular season is archived at the start of the playoffs.
  return (
    p.stats.gp +
    (p.history.find((h) => h.year === season && !h.stage)?.stats.gp ?? 0)
  );
}

export function entrySlides(g: Game) {
  const slides = new Set<string>();
  if (g.competition) return slides;
  for (const t of g.teams)
    for (const p of [...t.players, ...(t.farm ?? [])]) {
      if (!p.elcSlidesLeft) continue;
      if (
        p.contractType === "ELC" &&
        p.firstPaidSeason !== undefined &&
        p.firstPaidSeason <= g.year &&
        p.years === 3 &&
        rookieGames(p, g.year) < 10
      ) {
        slides.add(p.id);
        if (t.id === g.user)
          g.news.unshift(
            p.name +
              " · " +
              tx(
                g,
                "Контракт новичка продлён на год",
                "Entry-level contract extended one year",
              ),
          );
        p.elcSlidesLeft--;
      } else delete p.elcSlidesLeft;
    }
  return slides;
}

export function registerRookie(
  g: Game,
  team: Team,
  p: Player,
  target: "NHL" | "AHL",
) {
  const unavailable=assignmentBlock(g,p)||nhlBlock(g,p,team.id);
  if(unavailable)throw Error(unavailable);
  const { salary, years, total } = rookieTerms(p, g.year);
  const used = new Set(
    [...team.players, ...(team.farm ?? [])].map((x) => x.number),
  );
  if (!p.number || used.has(p.number))
    p.number =
      Array.from({ length: 98 }, (_, i) => i + 1).find((n) => !used.has(n)) ??
      1;
  Object.assign(p, {
    salary,
    years,
    firstPaidSeason: g.year,
    firstProYear: p.firstProYear??g.year,
    contractSource: "generated",
    contractType: "ELC",
    contractExpiryYear: g.year + years,
    contractStatus: "RFA",
    contractRemainingValue: total,
    currentClub: team.id,
    league: target,
  });
  p.elcSlidesLeft = slideAllowance(p, g.year);
  delete p.rightsThrough;
  delete p.holdoutUntil;
  recordContract(g, team.id, p, "sign");
}

export function signProspect(
  g: Game,
  clubId: string,
  id: string,
  target: "NHL" | "AHL",
) {
  const team = g.teams.find((t) => t.id === clubId);
  const p = team?.prospects?.find((x) => x.id === id);
  if (!team || !p || !["NHL", "AHL"].includes(target))
    throw Error("Prospect unavailable");
  const q = entryQuote(g, team, p, target);
  if (q.issue) throw Error(q.issue);
  registerRookie(g, team, p, target);
  team.prospects = team.prospects!.filter((x) => x.id !== id);
  (target === "NHL" ? team.players : (team.farm ??= [])).push(p);
  const camp =
    team.id === g.user &&
    g.preseason?.year === g.year &&
    g.preseason.candidates.find((c) => c.playerId === p.id);
  if (camp) {
    camp.source = target === "AHL" ? "farm" : "nhl";
    camp.status = target === "AHL" ? "farm" : "made";
  }
  if (team.id === g.user)
    g.news.unshift(
      team.id +
        " · " +
        p.name +
        " · ELC · " +
        target +
        " · " +
        q.years +
        " × $" +
        q.salary.toFixed(3) +
        "M",
    );
}
// Main roster minimum in RUB, converted at the same rate as the KHL
// ceiling and rounded up to a whole euro. Do not reprice existing deals.
export function contractMinimum(g:Game,p:Player,next=false){
  if(g.competition!=="KHL")return wageFloor(g,next);
  const year=g.year+Number(next||g.phase==="offseason");
  return khlMinimum(p,year);
}
export function signingCharge(g:Game,p:Player,salary:number,next=false){
  return underKhlCap(p,g.competition==="KHL"?g.year+Number(next||g.phase==="offseason"):undefined,salary);
}
