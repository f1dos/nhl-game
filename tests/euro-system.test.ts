import { movementBlock, noteMove } from "../src/engine/registration";
import test from "node:test";
import assert from "node:assert/strict";
import { newGame } from "../src/engine/database";
import { validateSave } from "../src/engine/saves";
import { worldClubs } from "../src/engine/worldDatabase";
import { leagueIds } from "../src/engine/worldRules";
import {
  eligibleLineup,
  limits,
  isImport,
  recordLicences,
  sheetFor,
  licenceBlock,
  slotCost,
} from "../src/engine/registration";
import {
  advanceDay,
  ensureManagementState,
  selectFranchiseStrategy,
} from "../src/engine/management";
import {
  closedForSeason,
  internationalClosed,
  transferAccount,
} from "../src/engine/leagueMarket";
import {
  agreeLoan,
  loanQuote,
  loanReturnDate,
  loanLabel,
  settleLoans,
  recallAllowed,
  recallLoan,
  currentLoans,
} from "../src/engine/loans";
import {
  eligibleDOB,
  youthAction,
  youthRound,
  europeanDraft,
  draftWatch,
  levels,
} from "../src/engine/academy";
import { canRenew } from "../src/engine/contracts";
import { capCharge } from "../src/engine/cap";
import { reserveMove } from "../src/engine/roster";
import { quoteBuyout } from "../src/engine/buyouts";
import {
  domesticQuote,
  completeTransfer,
  transferTerms,
} from "../src/engine/domesticTransfers";
import { advance, dateForRound, nextSeason } from "../src/engine/season";
import { ensureDraft } from "../src/engine/draft";
import { applyClubMatch } from "../src/engine/careerMatch";
import type { Game } from "../src/engine/types";
function start(id = "KOM") {
  const g = newGame(id, 14491, "en");
  ensureManagementState(g);
  selectFranchiseStrategy(g, "wild-card-hunt");
  return g;
}
const reload = (g: Game) => validateSave(JSON.parse(JSON.stringify(g)));
test("all European opening sheets are legal and include two goalies, with no loss of players", () => {
  let checked = 0;
  for (const league of leagueIds) {
    const g = newGame(
      worldClubs.find((c) => c.league === league)!.id,
      14491,
      "en",
    );
    for (const t of g.teams) {
      const s = sheetFor(t, g.year);
      assert(!s.excess, t.id);
      const team = eligibleLineup(t, g.year);
      assert.equal(
        team.players.filter((x) => x.pos === "G").length >= 2,
        true,
        t.id,
      );
      assert.equal(
        new Set([...team.lines.flat(), ...team.defense.flat(), team.goalie])
          .size,
        19,
        t.id,
      );
      assert(team.players.some((x) => x.id === team.goalie));
      if (s.rule.match) assert(s.used <= s.rule.match);
      assert.equal(t.school?.players.length, 72);
      checked++;
    }
  }
  assert.equal(checked, worldClubs.length);
});
test("rules distinguish trained status, goalie bans, points, annual licences, waivers and transfer windows", () => {
  const g = start("ZSC"),
    t = g.teams.find((x) => x.id === g.user)!,
    p = t.players[0];
  const foreign = {
    ...p,
    nation: "CAN",
    secondNation: undefined,
    trainedIn: undefined,
  };
  assert.equal(isImport(t, foreign), true);
  assert.equal(isImport(t, { ...foreign, trainedIn: "SUI" }), false);
  assert.equal(isImport(t, { ...foreign, secondNation: "SUI" }), false);
  assert(
    licenceBlock(g, { ...t, competition: "VHL" }, { ...foreign, pos: "G" }),
  );
  for (const [year, cost] of [
    [2007, 1],
    [2005, 2],
    [2004, 4],
  ])
    assert.equal(
      slotCost(
        { competition: "ALPS", id: "KIT" },
        { ...foreign, birthDate: year + "-04-04" },
        2026,
      ),
      cost,
    );
  assert.equal(limits({ competition: "METAL", id: "ESB" }, 2026).match, 9);
  assert.equal(limits({ competition: "METAL", id: "ESB" }, 2027).match, 8);
  recordLicences(
    t,
    g.year,
    Array.from({ length: 10 }, (_, i) => ({ ...foreign, id: "import-" + i })),
  );
  assert(licenceBlock(g, t, foreign));
  assert(!licenceBlock(g, t, { ...foreign, id: "import-0" }));
  assert(!licenceBlock({ ...g, year: g.year + 1 }, t, foreign));
  const ned = { ...g, competition: "NED" as const };
  assert(closedForSeason(ned, "2026-10-12"));
  assert(!closedForSeason(ned, "2026-11-07"));
  assert(internationalClosed(ned, "2026-10-02"));
  assert(!internationalClosed(ned, "2026-10-01"));
});
test("a match with a restricted lineup cannot remove scratched players from the save", () => {
  const g = start("SIE"),
    a = g.teams.find((t) => t.id === g.user)!,
    b = g.teams.find((t) => t !== a)!;
  const ids = (t: typeof a) =>
    [...t.players, ...t.farm!].map((x) => x.id).sort();
  const before = ids(a),
    after = eligibleLineup(a, g.year);
  assert(after.matchSelection);
  applyClubMatch(
    g,
    {
      teams: [after, eligibleLineup(b, g.year)],
      result: {},
      rng: { seed: g.seed },
    } as Parameters<typeof applyClubMatch>[1],
    false,
  );
  assert.deepEqual(ids(g.teams.find((t) => t.id === a.id)!), before);
  reload(g);
});
function deal(term: number) {
  const g = start();
  const to = g.teams.find((t) => t.id === g.user)!;
  for (const from of g.teams.filter((x) => x !== to)) {
    for (const p of [...from.players, ...from.farm!]) {
      if (loanQuote(g, from, to, p, 75, term).issue) continue;
      const salary = p.salary;
      agreeLoan(g, from.id, to.id, p.id, 75, term);
      return { g, p, to, from, salary };
    }
  }
  throw Error("No suitable loan");
}
test("loan months stay on the original day, capped by the target month", () => {
  assert.equal(loanReturnDate("2027-01-31", 1), "2027-02-28");
  assert.equal(loanReturnDate("2028-01-31", 1), "2028-02-29");
  assert.equal(loanReturnDate("2027-01-31", 2), "2027-03-31");
  assert.equal(loanReturnDate("2026-12-30", 3), "2027-03-30");
  assert.equal(loanReturnDate("2026-02-29", 1), undefined);
  for (const n of [5, 10, -1, 1.5]) assert.equal(loanReturnDate("2026-09-15", n), undefined);
  const g = start();
  const to = g.teams.find(t => t.id === g.user)!;
  const from = g.teams.find(t => t !== to && [...t.players, ...t.farm!].some(p => !loanQuote(g, t, to, p, 75, 1).issue))!;
  const p = [...from.players, ...from.farm!].find(p => !loanQuote(g, from, to, p, 75, 1).issue)!;
  assert.equal(g.calendar!.date,"2026-08-24");
  for (const [term, due] of [[1,"2026-09-24"], [2,"2026-10-24"], [3,"2026-11-24"], [6,"2027-02-24"]] as const) {
    const q = loanQuote(g, from, to, p, 75, term);
    assert(!q.issue, q.issue);
    assert.equal(q.returnDate, due);
  }
  assert(loanQuote(g, from, to, p, 75, 6, "2026-12-01").issue);
  assert.throws(() => agreeLoan(g, from.id, to.id, p.id, 75, 10));
});
test("daily calendar returns a loanee once on the due date after a save", () => {
  const { g, p, from } = deal(2);
  assert.match(loanLabel(g, p.loan!), /Oct 24, 2026/);
  const invalid = structuredClone(g);
  currentLoans(invalid)[0].deal.returnDate = "2026-10-25";
  assert.throws(() => reload(invalid));
  const saved = reload(g);
  while (saved.calendar!.date < "2026-10-23") advanceDay(saved);
  assert(currentLoans(saved).some(x => x.p.id === p.id));
  advanceDay(saved);
  assert.equal(saved.calendar!.date, "2026-10-24");
  assert(!currentLoans(saved).some(x => x.p.id === p.id));
  const owner = saved.teams.find(t => t.id === from.id)!;
  assert([...owner.players, ...owner.farm!].some(x => x.id === p.id));
  advanceDay(saved);
  assert.deepEqual(saved.transactions!.filter(x => x.mechanism === "return" && x.playerIds?.includes(p.id)).map(x => x.date), ["2026-10-24"]);
});
test("round-based agreements from existing saves retain their old expiry", () => {
  for (const end of [5, 10]) {
    const {g, p} = deal(0);
    p.loan!.end = end;
    const saved = reload(g);
    saved.round = end - 1;
    settleLoans(saved);
    assert.equal(loanLabel(saved, currentLoans(saved)[0].deal), "Through round " + end);
    saved.round++;
    settleLoans(saved);
    assert.equal(currentLoans(saved).length, 0);
  }
});
test("loan holds parent rights, wage split, locks, save migration and automatic return", () => {
  const { g, p, to, from, salary } = deal(1);
  assert.equal(p.loan!.returnDate, "2026-09-24");
  assert.equal(capCharge(p) + from.loanCharge!, salary);
  assert(quoteBuyout(g, to, p).reason);
  assert(!canRenew(p, g));
  assert(reserveMove(g, to, p).issue);
  assert(domesticQuote(g, to, from, p).issue);
  assert(loanQuote(g, to, from, p, 100, 0).issue);
  const invalid = structuredClone(g);
  currentLoans(invalid)[0].deal.share = -1;
  assert.throws(() => reload(invalid));
  const saved = reload(g);
  while (dateForRound(saved).toISOString().slice(0, 10) < "2026-09-24") advance(saved);
  assert(currentLoans(saved).some(x => x.p.id === p.id));
  advance(saved);
  assert.equal(saved.transactions!.find(x=>x.mechanism==="return" && x.playerIds?.includes(p.id))?.date, "2026-09-24");
  assert.equal(
    currentLoans(saved).some((x) => x.p.id === p.id),
    false,
  );
  const owner = saved.teams.find((x) => x.id === from.id)!;
  assert(
    [...owner.players, ...owner.farm!].some((x) => x.id === p.id && !x.loan),
  );
  assert.equal(
    saved.teams
      .flatMap((t) => [...t.players, ...t.farm!])
      .filter((x) => x.id === p.id).length,
    1,
  );
  reload(saved);
});
test("unused loanees can be recalled, full-season loans return before a change of division", () => {
  const { g, p, from } = deal(0);
  g.user = from.id;
  assert(!recallAllowed(g, p));
  g.round = 3;
  assert(recallAllowed(g, p));
  recallLoan(g, p.id);
  assert(!p.loan);
  const second = deal(0);
  settleLoans(second.g, true);
  assert(!second.p.loan);
});
test("junior competitions, progression, senior contract and graduation preserve identity", () => {
  const g = start(),
    t = g.teams.find((t) => t.id === g.user)!;
  const junior = t.school!.players.find((p) => p.age === 15 && p.pos === "D")!;
  assert.throws(() => youthAction(g, junior.id, "contract"));
  youthAction(g, junior.id, "up");
  assert.equal(junior.level, 18);
  youthAction(g, junior.id, "skill");
  const senior = t.school!.players.find((p) => p.age === 17)!;
  youthAction(g, senior.id, "contract");
  assert(
    t.farm!.some(
      (p) => p.id === senior.id && p.name === senior.name && p.years === 3,
    ),
  );
  assert.throws(() => youthAction(g, senior.id, "contract"));
  for (; g.round <= g.schedule.at(-1)!.round; g.round++) youthRound(g);
  for (const l of levels) {
    assert.equal(t.school!.table[l].gp, (g.teams.length - 1) * 2);
    const tables = g.teams.map((x) => x.school!.table[l]);
    assert.equal(
      tables.reduce((sum, x) => sum + x.gf - x.ga, 0),
      0,
    );
  }
  const grads = t.school!.players.filter((p) => p.age === 19).map((p) => p.id);
  g.phase = "offseason";
  nextSeason(g);
  const next = g.teams.find((x) => x.id === t.id)!;
  assert([...next.farm!, ...next.players].some((p) => grads.includes(p.id)));
  assert(
    next.school!.players.find((x) => x.id === junior.id)!.ovr >= junior.ovr,
  );
  assert.equal(next.school!.players.filter((p) => p.birthDate.startsWith(String(g.year - 14) + "-")).length, 12);
  reload(g);
});
test("draft screens respect the cutoff and players keep their club contract", () => {
  assert(eligibleDOB("2009-09-15", 2027));
  assert(!eligibleDOB("2009-09-16", 2027));
  assert(!eligibleDOB("2005-12-31", 2027));
  const g = start(),
    watch = draftWatch(g);
  assert(watch.length > 0);
  const ids = watch.map((x) => x.p.id);
  europeanDraft(g);
  const history = structuredClone(g.europeanDraft!);
  assert(history.length > 0 && history.every((x) => ids.includes(x.playerId)));
  europeanDraft(g);
  assert.deepEqual(g.europeanDraft, history);
  assert.equal(new Set(history.map((x) => x.pick)).size, history.length);
  assert(
    !draftWatch(g).some((x) => history.some((y) => y.playerId === x.p.id)),
  );
  const nhl = newGame("TOR", 14491, "en");
  const draft = ensureDraft(nhl);
  assert.ok(draft.prospects.length > 224);
  assert(
    draft.prospects.some(
      (x) =>
        x.player.identitySource === "league-roster" &&
        x.source === "real" &&
        x.club,
    ),
  );
  assert(draft.prospects.some((x) => x.player.id.includes("-school-")));
  reload(nhl);
});
test("signing bonus is charged once from cash, never credited to the selling club", () => {
  const g = start(),
    to = g.teams.find((t) => t.id === g.user)!;
  for (const team of g.teams.filter((t) => t !== to))
    for (const p of team.players) {
      const q = domesticQuote(g, team, to, p);
      if (q.issue || q.salary < 0.05) continue;
      const a = transferAccount(g, team).available,
        b = transferAccount(g, to).available;
      const offer = transferTerms(
        g,
        team,
        to,
        p,
        q.fee,
        q.years,
        q.salary,
        undefined,
        0.005,
      );
      if (offer.issue) continue;
      assert(offer.ask < q.salary);
      assert.throws(() =>
        completeTransfer(g, team, to, p, q.fee, undefined, {
          years: q.years,
          salary: q.salary,
          bonus: -0.005,
        }),
      );
      completeTransfer(g, team, to, p, q.fee, undefined, {
        years: q.years,
        salary: offer.ask,
        bonus: 0.005,
      });
      assert.equal(transferAccount(g, team).available, +(a + q.fee).toFixed(6));
      assert.equal(
        transferAccount(g, to).available,
        +(b - q.fee - 0.005).toFixed(6),
      );
      reload(g);
      return;
    }
  assert.fail("No suitable transfer");
});
test("Swiss local and import windows diverge and Danish net arrivals are counted by age", () => {
  const g = start("ZSC"),
    t = g.teams.find((x) => x.id === g.user)!;
  const p = {
    ...t.players[0],
    age: 24,
    nation: "SUI",
    trainedIn: undefined,
    secondNation: undefined,
  };
  assert(!movementBlock(g, t, p, [], "2027-02-01"));
  assert(movementBlock(g, t, p, [], "2027-02-02"));
  assert(!movementBlock(g, t, { ...p, nation: "USA" }, [], "2027-02-02"));
  const den = { ...t, competition: "METAL" as const };
  noteMove(g, den, [], Array(5).fill(p), "2026-10-12");
  assert(movementBlock(g, den, p, [], "2026-10-12"));
  assert(!movementBlock(g, den, { ...p, age: 20 }, [], "2026-10-12"));
  noteMove(g, den, [p], [], "2026-10-14");
  assert(!movementBlock(g, den, p, [], "2026-10-15"));
});
test("older saves reconstruct played youth fixtures exactly once", () => {
  const g = start();
  for (let i = 0; i < 6; i++) advance(g);
  for (const t of g.teams) delete t.school;
  const restored = reload(g);
  assert(restored.teams[0].school!.table[16].gp > 0);
  assert.deepEqual(restored.teams[0].school, reload(restored).teams[0].school);
});
test("Dutch clubs can still enter the next preseason with a legal roster", () => {
  const g = start("AMS");
  assert.equal(g.calendar!.date, "2026-09-01");
  g.phase = "offseason";
  nextSeason(g);
  assert.equal(g.calendar!.date, "2027-09-01");
  assert(g.teams.every((t) => t.players.length >= 20));
  reload(g);
});

test("Czech Extraliga guidance is not the Maxa hard cap, and training matters in Britain", () => {
  assert.equal(limits({ competition: "MAXA", id: "ZLN" }, 2026).match, 3);
  assert.equal(
    limits({ competition: "ELH", id: "KOM" }, 2026).match,
    undefined,
  );
  const p = start().teams[0].players[0];
  assert(
    isImport(
      { competition: "EIHL", id: "BEL" },
      { ...p, nation: "GBR", trainedIn: "CAN" },
    ),
  );
  assert(
    !isImport(
      { competition: "EIHL", id: "BEL" },
      { ...p, nation: "CAN", trainedIn: "GBR" },
    ),
  );
});
