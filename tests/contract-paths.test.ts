import {payrollLimit} from "../src/engine/europePay";
import test from "node:test";
import assert from "node:assert/strict";
import { newGame } from "../src/engine/database";
import {
  advanceDay,
  ensureManagementState,
  selectFranchiseStrategy,
} from "../src/engine/management";
import { agreeLoan, loanQuote, settleLoans } from "../src/engine/loans";
import { validateSave } from "../src/engine/saves";
import { nextSeason } from "../src/engine/season";
import {
  domesticQuote,
  transferTerms,
  completeTransfer,
} from "../src/engine/domesticTransfers";
import {
  entryQuote,
  signProspect,
  rookieTerms,
  nhlMinimum,
  slideAllowance,
  entrySlides,
} from "../src/engine/dealRules";
import {
  promiseRole,
  reviewSigning,
  proposeFreeAgentContract,
  meetFreeAgent,
  processFreeAgentOffers,
} from "../src/engine/freeAgency";
import { sendToFarm } from "../src/engine/roster";
import { projectedRound } from "../src/engine/academy";
import {
  canRenew,
  signContract,
  signingPayroll,
  expireContracts,
} from "../src/engine/contracts";

function start(id = "KOM") {
  const g = ensureManagementState(newGame(id, 14491, "en"));
  selectFranchiseStrategy(g, "wild-card-hunt");
  return g;
}

test("AI skips the best renewal candidate when his contract belongs to the loan parent", () => {
  const g = start();
  const from = g.teams.find((t) => t.id === g.user)!;
  const to = g.teams.find((t) => t !== from)!;
  for (const t of g.teams)
    for (const p of t.players) {
      p.years = 2;
      p.salary = 0.05;
    }
  const p = [...from.players, ...from.farm!].find(
    (x) => !loanQuote(g, from, to, x, 100, 1).issue,
  )!;
  assert.ok(p);
  p.years = 1;
  p.age = 21;
  p.ovr = 80;
  p.potential = 88;
  agreeLoan(g, from.id, to.id, p.id, 100, 1);
  const own = to.players.find((x) => x !== p && !x.tradeRequest)!;
  own.age = 25;
  own.years = 1;
  own.ovr = 55;
  assert.equal(canRenew(p, g), false);
  assert.throws(() => signContract(g, to.id, p.id, 2, 1));
  g.calendar!.day = 11;
  advanceDay(g);
  assert.equal(g.calendar!.day, 12);
  assert.ok(own.extension);
  assert.equal(p.extension, undefined);
  assert.equal(p.years, 1);
  const loaded = validateSave(JSON.parse(JSON.stringify(g)));
  settleLoans(loaded, true);
  const back = loaded.teams.find((t) => t.id === from.id)!;
  const returned = [...back.players, ...back.farm!].find((x) => x.id === p.id)!;
  assert.equal(returned.years, 1);
  assert.equal(returned.loan, undefined);
  assert.equal(canRenew(returned, loaded), true);
});

test("NHL draft rights survive a reload, protect a holdout and cannot be used twice", () => {
  const game = start("TOR");
  game.phase = "offseason";
  nextSeason(game);
  const g = validateSave(
    JSON.parse(JSON.stringify(ensureManagementState(game))),
  );
  const team = g.teams.find((t) => t.id === g.user)!;
  const p = team.prospects!.find((p) => p.draftLeague === "OHL")!;
  assert.ok(p);
  assert.equal(g.rules.cap, 113.5);
  assert.equal(p.draftYear, g.year);
  assert.equal(p.rightsThrough, g.year + 4);
  assert.equal(p.age, 18);
  p.holdoutUntil = g.year + 1;
  assert.throws(() => signProspect(g, g.user, p.id, "NHL"), /next summer/);
  delete p.holdoutUntil;
  assert.throws(() => signProspect(g, g.user, p.id, "AHL"), /before age 20/);
  const saved = g.calendar!.date;
  g.calendar!.date = p.rightsThrough + "-06-02";
  assert.match(entryQuote(g, team, p, "NHL").issue, /expired/);
  g.calendar!.date = saved;
  assert.equal(entryQuote(g, team, p, "NHL").issue, "");
  signProspect(g, g.user, p.id, "NHL");
  assert.equal(p.years, 3);
  assert.equal(p.contractType, "ELC");
  assert.equal(p.firstPaidSeason, g.year);
  assert.equal(p.contractExpiryYear, g.year + 3);
  assert.throws(() => sendToFarm(g, p.id), /before age 20/);
  assert.throws(() => signProspect(g, g.user, p.id, "NHL"), /unavailable/);
  const loaded = validateSave(JSON.parse(JSON.stringify(g)));
  const club = loaded.teams.find((x) => x.id === loaded.user)!;
  assert.equal(club.players.find((x) => x.id === p.id)?.years, 3);
  assert.ok(!club.prospects!.find((x) => x.id === p.id));
  const other = club.prospects!.find((x) => x.draftLeague === "Liiga")!;
  signProspect(loaded, club.id, other.id, "AHL");
  assert.ok(club.farm!.includes(other));
  assert.equal(other.league, "AHL");
});

test("entry-level terms use September 15, with age-dependent term and season floor", () => {
  const p = start("TOR").teams[0].players[0];
  assert.deepEqual(
    [2026, 2027, 2028, 2029, 2030].map(nhlMinimum),
    [0.85, 0.9, 0.95, 1, 1],
  );
  p.birthDate = "2005-09-16";
  assert.equal(rookieTerms(p, 2027).years, 3);
  p.birthDate = "2005-09-15";
  assert.equal(rookieTerms(p, 2027).years, 2);
  assert.equal(rookieTerms(p, 2029).years, 1);
  assert.deepEqual([86, 82, 75, 63, 62].map(projectedRound), [1, 2, 4, 7, 0]);
});

test("healthy appearances and actual starts determine whether the GM kept his word", () => {
  const g = start("TOR");
  const t = g.teams.find((x) => x.id === g.user)!;
  const d = t.players.find((x) => x.id === t.defense[0][0])!;
  const goalie = t.players.find((x) => x.pos === "G" && x.id !== t.goalie)!;
  for (const p of [d, goalie]) {
    promiseRole(t, p, "star");
    p.injury = 2;
    p.morale = 70;
    delete p.tradeRequest;
  }
  reviewSigning(g, t, t);
  assert.equal(d.roleCommitment?.games, 0);
  d.injury = goalie.injury = 0;
  for (let i = 0; i < 9; i++) reviewSigning(g, t, t);
  assert.equal(d.roleCommitment?.met, 9);
  assert.equal(goalie.roleCommitment?.met, 0);
  reviewSigning(g, t, t);
  assert.equal(d.morale, 74);
  assert.equal(goalie.morale, 60);
  assert.equal(d.roleCommitment, undefined);
  assert.ok(goalie.tradeRequest);
});

test("offseason signing respects next payroll and does not lose a year at rollover", () => {
  const g = start("TOR");
  const t = g.teams.find((x) => x.id === g.user)!;
  g.phase = "offseason";
  const p = g.freeAgents!.find((x) => x.ovr < 65)!;
  for (const x of t.players) {
    x.years = 1;
    x.salary = 5;
  }
  assert.ok(signingPayroll(g, t) < g.rules.cap - 1);
  signContract(g, g.user, p.id, 2, 1.3);
  assert.equal(p.firstPaidSeason, g.year + 1);
  assert.equal(p.contractExpiryYear, g.year + 3);
  g.year++;
  g.phase = "regular";
  expireContracts(g);
  assert.equal(p.years, 2);
});

test("international and domestic league free agents face different wage and term rules", () => {
  for (const id of ["TOR", "KOM"]) {
    const g = start(id);
    const p = g.freeAgents![0];
    meetFreeAgent(g, p.id);
    assert.throws(
      () =>
        proposeFreeAgentContract(g, p.id, g.competition ? 5 : 7, 1, "depth"),
      /Invalid/,
    );
    assert.throws(
      () =>
        proposeFreeAgentContract(
          g,
          p.id,
          2,
          g.competition ? 0.009 : 0.84,
          "depth",
        ),
      /Invalid/,
    );
    const o = proposeFreeAgentContract(
      g,
      p.id,
      2,
      g.competition ? 0.01 : 0.85,
      "depth",
    );
    g.calendar!.date = o.decisionDate;
    processFreeAgentOffers(g);
    assert.notEqual(o.status, "pending");
  }
});

test("entry-level slide counts playoffs and applies only to consecutive seasons below ten games", () => {
  const g = start("TOR");
  g.phase = "offseason";
  nextSeason(g);
  const t = g.teams.find((x) => x.id === g.user)!;
  const [a, b] = t.prospects!;
  for (const p of [a, b]) {
    delete p.holdoutUntil;
    p.birthDate = "2009-01-11";
    signProspect(g, g.user, p.id, "NHL");
    p.history.push({ year: g.year, ovr: p.ovr, stats: { ...p.stats, gp: 8 } });
  }
  a.stats.gp = 1;
  b.stats.gp = 2;
  const slides = entrySlides(g);
  assert.ok(slides.has(a.id));
  assert.ok(!slides.has(b.id));
  assert.equal(a.elcSlidesLeft, 1);
  assert.equal(b.elcSlidesLeft, undefined);
  g.year++;
  expireContracts(g, undefined, slides);
  assert.equal(a.years, 3);
  assert.equal(a.contractExpiryYear, g.year + 3);
  assert.equal(b.years, 2);
  assert.ok(entrySlides(g).has(a.id));
  assert.equal(a.elcSlidesLeft, 0);
  assert.ok(!entrySlides(g).has(a.id));
  const december = { ...a, birthDate: "2008-11-18" };
  assert.equal(slideAllowance(december, 2028), 0);
  assert.equal(slideAllowance({ ...a, birthDate: "2009-01-01" }, 2028), 1);
});

test("European bonus can bridge a small payroll gap but cash and salary are still checked separately", () => {
  const g = start();
  const t = g.teams.find((x) => x.id === g.user)!;
  const seller = g.teams.find(
    (x) =>
      x.id !== t.id &&
      x.players.some((p) => !domesticQuote(g, x, t, p).issue && p.salary > 0.1),
  )!;
  const p = seller.players.find(
    (x) => !domesticQuote(g, seller, t, x).issue && x.salary > 0.1,
  )!;
  const q = domesticQuote(g, seller, t, p);
  // Fill the buying club's payroll to within €5k of the asking price.
  t.players.find(x=>x.nation==="CZE")!.salary += payrollLimit(g,t) - signingPayroll(g, t) - q.salary + 0.005;
  assert.ok(domesticQuote(g, seller, t, p).issue);
  assert.equal(
    domesticQuote(g, seller, t, p, g.calendar?.date, true).issue,
    "",
  );
  const bonus = q.years * 0.006;
  const terms = transferTerms(
    g,
    seller,
    t,
    p,
    q.fee,
    q.years,
    q.salary - 0.006,
    undefined,
    bonus,
  );
  assert.ok(terms.ask < q.salary);
  assert.equal(terms.issue, "");
  completeTransfer(g, seller, t, p, q.fee, undefined, {
    years: q.years,
    salary: terms.ask,
    bonus,
  });
  assert.ok(t.players.includes(p));
  assert.ok(signingPayroll(g, t) <= g.rules.cap);
});
