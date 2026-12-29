import {hostedNhlPlayer} from "./nhlReserve";
import {funds} from "./europePay";
import {localBlock} from "./registration";
import type { Game, Player, Team } from "./types";
import { annualContracts } from "../data/annual-contracts";
import { autoLines, rankTeams } from "./database";
import { capCharge } from "./cap";
import { clubGames } from "./worldRules";
import { domesticLevel } from "./domesticBalance";
import { tx } from "./text";
import {
  cents,
  chargeFor,
  transferAccount,
  tradeDeadlineDate,
  type Settlement,
} from "./leagueMarket";

export const unitOf = (p: Player) =>
  p.pos === "G" ? "G" : p.pos === "D" ? "D" : "F";
export function coverFor(team: Team, p: Player) {
  const pos = unitOf(p);
  const required =
    !p.loan && team.players.filter((x) => !x.loan && unitOf(x) === pos).length <=
    { F: 12, D: 6, G: 2 }[pos];
  const replacement = required
    ? (team.farm ?? [])
        .filter(
          (x) => unitOf(x) === pos && x.injury <= 0 && x.contractType !== "AHL",
        )
        .sort((a, b) => b.ovr - a.ovr)[0]
    : undefined;
  return { required, replacement };
}

export function detachPlayer(
  g: Game,
  t: Team,
  p: Player,
  replacement?: Player,
) {
  const active = t.players.includes(p);
  if (active) t.players = t.players.filter((x) => x !== p);
  t.farm = (t.farm ?? []).filter((x) => x !== p && x !== replacement);
  if (replacement) t.players.push(replacement);
  if(t.alternateCaptainIds?.includes(p.id))
    t.alternateCaptainIds=t.alternateCaptainIds.filter(id=>id!==p.id);
  if(t.captainId===p.id){
    const deputy=t.alternateCaptainIds?.find(id=>t.players.some(x=>x.id===id&&x.pos!=="G"));
    const replacementId=deputy??(t.id===g.user?undefined:t.players.find(x=>x.pos!=="G")?.id);
    t.captainId=replacementId;
    if(deputy)t.alternateCaptainIds=t.alternateCaptainIds?.filter(id=>id!==deputy);
  }
  if (t.tactics.iceTime?.doubleShift === p.id)
    delete t.tactics.iceTime.doubleShift;
  if (active) autoLines(t);
  if (g.user === t.id && g.playerRequests) {
    const inbox = g.playerRequests;
    inbox.listed = inbox.listed.filter((x) => x.playerId !== p.id);
    for (const x of inbox.requests)
      if (
        x.playerId === p.id &&
        (x.status === "open" || x.status === "accepted")
      )
        x.status = "expired";
    for (const x of inbox.promises)
      if (x.playerId === p.id && x.status === "active") x.status = "void";
  }
  g.clubBids = g.clubBids?.filter((b) => b.playerId !== p.id);
  delete p.tradeRequest;
}

const money = (n: number) => Math.round(n * 1e6) / 1e6;
export function quoteBuyout(g: Game, team: Team, p: Player) {
  const off = g.phase === "offseason",
    skip = Number(off && p.firstPaidSeason !== g.year + 1);
  const left = Math.max(0, p.years - skip),
    start = g.year + skip;
  const active = team.players.includes(p);
  const { required, replacement } = active
    ? coverFor(team, p)
    : { required: false, replacement: undefined };
  const model: Settlement["model"] =
    g.competition === "KHL"
      ? "khl"
      : g.competition || p.contractType === "AHL"
        ? "agreement"
        : "nhl";
  const payments: Settlement["payments"] = [];
  let reason = "";
  if (!active && !team.farm?.includes(p))
    reason = tx(g, "Игрок недоступен", "Player unavailable");
  else if (p.loan||hostedNhlPlayer(g,p))reason=tx(g,"Контракт принадлежит другому клубу","Parent club holds the contract");
  else if(active&&localBlock(g,team,[p],replacement?[replacement]:[]))reason=localBlock(g,team,[p],replacement?[replacement]:[]);
  else if (p.injury > 0)
    reason = tx(
      g,
      "Дождитесь восстановления игрока",
      "Wait for medical clearance",
    );
  else if (p.extension || p.firstPaidSeason === g.year + 1)
    reason = tx(g, "Уже подписано продление", "Extension already signed");
  else if (!left)
    reason = tx(
      g,
      "Контракт истекает этим летом",
      "Contract expires this summer",
    );
  else if (g.phase === "playoffs" || (!off && model === "nhl"))
    reason = tx(
      g,
      "Выкуп доступен в межсезонье",
      "Buyouts open in the offseason",
    );
  else if (team.captainId === p.id || team.alternateCaptainIds?.includes(p.id))
    reason = tx(
      g,
      "Сначала переназначьте капитана или ассистента",
      "Reassign the captain or alternate first",
    );
  else if (required && !replacement)
    reason = tx(
      g,
      "Сначала найдите замену на этой позиции",
      "Find a replacement at this position first",
    );
  else if (model === "nhl" && capCharge(p) < p.salary - 1e-6)
    reason = tx(
      g,
      "Часть оклада удерживает другой клуб",
      "Salary retained by another team",
    );

  if (model === "nhl" && left) {
    // Offseason follows the completed season, so exclude its earned salary.
    const deal =
      p.contractSource === "capwages" && p.annualContractKey
        ? annualContracts[p.annualContractKey]
        : undefined;
    const annual = Array.from({ length: left }, (_, i) => {
      const index = start + i - 2026;
      const cap = deal?.[1][index] ?? Math.round(p.salary * 1e6);
      return { cap, cash: deal?.[2][index] ?? cap };
    });
    const total = Math.round(
      (annual.reduce((n, x) => n + x.cash, 0) * (p.age < 26 ? 1 : 2)) / 3,
    );
    const count = left * 2;
    for (let i = 0; i < count; i++) {
      const cash = Math.floor(total / count) + Number(i < total % count);
      const offset = annual[i] ? annual[i].cap - annual[i].cash : 0;
      payments.push({
        year: start + i,
        cash: cash / 1e6,
        cap: (cash + offset) / 1e6,
      });
    }
  } else if (left) {
    const played =
      team.record.gp /
      Math.max(1, g.competition ? clubGames(g.competition, team) : 82);
    const unpaid = off ? 1 : Math.max(0, 1 - played);
    const near =
      Date.parse(tradeDeadlineDate(g.year, g.competition)) -
        Date.parse(g.calendar?.date ?? g.year + "-09-15") <=
      14 * 86400000;
    const early =
      off || (!team.record.gp && (g.calendar?.date ?? "") < g.year + "-09-23");
    const current = early ? 0.25 : near ? 1 : 0.5;
    // Outside the KHL model a negotiated settlement. A player asking out
    // accepts less, while a veteran has fewer alternatives on the market.
    const fraction =
      p.tradeRequest?.year === g.year
        ? 0.25
        : p.age >= 33
          ? 0.72
          : p.ovr >= domesticLevel(team) + 5
            ? 0.62
            : 0.5;
    let accrued = 0;
    for (let i = 0; i < left; i++) {
      const rate = model === "khl" ? (i === 0 ? current : 0.2) : fraction;
      const before = cents(accrued);
      accrued += p.salary * (i === 0 ? unpaid : 1) * rate;
      payments.push({
        year: start + i,
        cash: cents(cents(accrued) - before),
        cap: 0,
      });
    }
  }
  const settlement: Settlement = {
    name: p.name,
    playerId: p.id,
    model,
    year: g.year,
    noReturnThrough: start,
    payments,
  };
  const room = money(
    (active ? capCharge(p) : 0) -
      (replacement ? capCharge(replacement) : 0) -
      (payments.find((x) => x.year === g.year)?.cap ?? 0),
  );
  if (
    !reason &&
    model !== "nhl" &&
    payments.some(
      (x) => x.cash > transferAccount(g, team, x.year).available + 1e-8,
    )
  )
    reason = tx(
      g,
      "Не хватает трансферного бюджета для выплаты",
      "Insufficient transfer funds for settlement",
    );
  if (
    !reason &&
    replacement &&
    team.players.reduce((n, x) => n + capCharge(x), 0) +
      (team.retainedSalary ?? 0) +
      (team.buyoutCharge ?? 0) -
      room >
      g.rules.cap + 1e-8
  )
    reason = tx(
      g,
      "Замена не помещается под потолок",
      "Replacement would exceed the cap",
    );
  const total = money(payments.reduce((n, x) => n + x.cash, 0));
  return { settlement, total, room, reason, replacement };
}

export function buyOut(g: Game, playerId: string) {
  const t = g.teams.find((x) => x.id === g.user)!;
  const p = [...t.players, ...(t.farm ?? [])].find((x) => x.id === playerId);
  if (!p) throw Error("Player unavailable");
  const { settlement, total, reason, replacement } = quoteBuyout(g, t, p);
  if (reason) throw Error(reason);
  detachPlayer(g, t, p, replacement);
  (t.terminations ??= []).push(settlement);
  t.buyoutCharge = chargeFor(t, g.year);
  delete p.releaseClause;
  delete p.tradeProtection;
  p.years = 0;
  p.salary = 0;
  p.contractExpiryYear = g.year;
  p.contractRemainingValue = 0;
  p.contractStatus = "UFA";
  p.contractSource = "generated";
  delete p.firstPaidSeason;
  delete p.contractSalaryYear;
  delete p.annualContractKey;
  delete p.currentClub;
  (g.freeAgents ??= []).push(p);
  rankTeams(g);
  const message =
    t.id +
    " · " +
    p.name +
    " · " +
    tx(g, "Выкуп контракта", "Contract buyout") +
    " · " + funds(cents(total),g);
  (g.transactions ??= []).push({
    year: g.year,
    round: g.round,
    date: g.calendar?.date,
    mechanism: "buyout",
    playerIds: [p.id],
    message,
  });
  g.news.unshift(message);
  return settlement;
}
