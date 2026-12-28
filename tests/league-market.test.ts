import { projectedPayroll } from "../src/engine/careerDesk";
import {
  replyToRequest,
  sendPlayerRequest,
  processPlayerRequests,
} from "../src/engine/playerRequests";
import { suggestedTopic } from "../src/engine/conversations";
import test from "node:test";
import assert from "node:assert/strict";
import { newGame } from "../src/engine/database";
import { validateSave } from "../src/engine/saves";
import {
  ensureManagementState,
  advanceDeadline,
  answerDeadlineOffer,
  processRoundTrades,
} from "../src/engine/management";
import { tradeWindowOpen } from "../src/engine/trades";
import { buyOut, quoteBuyout } from "../src/engine/buyouts";
import {
  chargeFor,
  transferAccount,
  tradeDeadlineDate,
  internationalDeadline,
  blockedRegistration,
} from "../src/engine/leagueMarket";
import {
  askingSalary,
  canRenew,
  expireContracts,
  salaryTotal,
  signContract,
} from "../src/engine/contracts";
import {
  completeTransfer,
  domesticQuote,
  settleDomesticBid,
} from "../src/engine/domesticTransfers";
import {
  submitInternationalOffer,
  resolveInternationalOffers,
  internationalFee,
} from "../src/engine/international";
import { orderTeams } from "../src/engine/tableOrder";
import { leagueIds } from "../src/engine/worldRules";
import { worldClubs } from "../src/engine/worldDatabase";
import type { Game } from "../src/engine/types";
function open(club = "KOM") {
  const g = newGame(club, 4321, "en");
  ensureManagementState(g);
  return g;
}
const own = (g: Game) => g.teams.find((t) => t.id === g.user)!;
const reload = (g: Game) => validateSave(JSON.parse(JSON.stringify(g)));

test("separate holiday, registration and closing-hour rules in every division", () => {
  assert.equal(internationalDeadline(2030), "2031-02-17");
  assert.equal(tradeDeadlineDate(2026, "ELH"), "2027-01-31");
  assert.equal(tradeDeadlineDate(2026, "KHL"), "2027-01-25");
  assert.equal(tradeDeadlineDate(2026, "HA"), "2027-02-15");
  const nhl = open("TOR");
  assert.equal(tradeWindowOpen(nhl, "2026-12-22"), false);
  for (const id of leagueIds) {
    const g = open(worldClubs.find((c) => c.league === id)!.id);
    // Both Dutch waiver periods end before the NHL holiday freeze begins.
    assert.equal(tradeWindowOpen(g, "2026-12-22"),id!=="NED");
    if(id==="NED"){
      assert.equal(tradeDeadlineDate(g.year,id),"2026-11-14");
      assert.ok(tradeWindowOpen(g,"2026-11-08"));
      assert.ok(!tradeWindowOpen(g,"2026-11-15"));
    }
    g.calendar!.date = tradeDeadlineDate(g.year, id);
    assert.ok(tradeWindowOpen(g));
    advanceDeadline(g, true);
    assert.ok(!tradeWindowOpen(g));
    const resumed = reload(g);
    assert.ok(!tradeWindowOpen(resumed));
    assert.equal(resumed.deadlineMarket?.hour, 15);
  }
});

test("buyout cost uses age on the signing day, excludes earned season, lasts twice the term and cannot be bypassed", () => {
  const g = open("TOR"),
    t = own(g);
  const p = t.players.find(
    (x) =>
      x.pos === "D" &&
      !x.injury &&
      x.id !== t.captainId &&
      !t.alternateCaptainIds?.includes(x.id),
  )!;
  Object.assign(p, {
    age: 25,
    salary: 6,
    years: 4,
    contractSource: "generated",
  });
  assert.throws(() => buyOut(g, p.id), /offseason/);
  g.phase = "offseason";
  assert.equal(quoteBuyout(g, t, p).total, 6);
  p.age = 26;
  const b = buyOut(g, p.id);
  assert.equal(b.payments.length, 6);
  assert.equal(chargeFor(t, 2026), 0);
  assert.equal(chargeFor(t, 2027), 2);
  assert.equal(chargeFor(t, 2032), 2);
  assert.equal(chargeFor(t, 2033), 0);
  assert.ok(g.freeAgents!.includes(p));
  assert.equal(p.years, 0);
  assert.throws(() => signContract(g, t.id, p.id, 2, 10), /restriction/);
  assert.ok(blockedRegistration({ ...g, year: 2027 }, t, p));
  assert.equal(blockedRegistration({ ...g, year: 2028 }, t, p), "");
  assert.throws(() => buyOut(g, p.id));
});

test("European exit is paid in cash, respects the minimum squad, and reloading keeps the bill", () => {
  const g = open(),
    t = own(g);
  const p = t.players.find((x) => !quoteBuyout(g, t, x).reason)!;
  const original = transferAccount(g, t),
    cap = salaryTotal(t);
  const offer = quoteBuyout(g, t, p);
  assert.ok(offer.total > 0);
  buyOut(g, p.id);
  const loaded = reload(g),
    club = own(loaded);
  assert.equal(
    transferAccount(loaded, club).available,
    +(original.available - offer.settlement.payments[0].cash).toFixed(6),
  );
  assert.ok(Math.abs(cap - offer.room - salaryTotal(club)) < 1e-6);
  assert.equal(loaded.freeAgents!.filter((x) => x.id === p.id).length, 1);
  assert.ok(!club.lines.flat().includes(p.id));
  const copy = structuredClone(loaded);
  own(copy).terminations![0].payments[0].cash = -1;
  assert.throws(() => validateSave(copy), /buyout/);
});

test("KHL timing and remaining schedule affect severance", () => {
  const g = open("CSK"),
    t = own(g),
    p = t.players[0];
  p.salary = 2;
  p.years = 3;
  assert.equal(quoteBuyout(g, t, p).total, 1.3);
  t.record.gp = 34;
  g.calendar!.date = "2026-12-01";
  assert.equal(quoteBuyout(g, t, p).total, 1.3);
  g.calendar!.date = "2027-01-20";
  assert.equal(quoteBuyout(g, t, p).total, 1.8);
});

test("contract extension takes effect on rollover, paid once and preserved after reload", () => {
  const g = open(),
    t = own(g);
  const p = t.players.find((x) => x.years === 1)!;
  const wage = askingSalary(p, g, g.user) + 0.45,
    old = p.salary;
  signContract(g, g.user, p.id, 3, wage);
  assert.equal(p.salary, old);
  assert.equal(canRenew(p, g), false);
  assert.throws(() => buyOut(g, p.id), /Extension/);
  const h = reload(g);
  h.year++;
  expireContracts(h);
  const member = own(h).players.find((x) => x.id === p.id)!;
  assert.equal(member.salary, +wage.toFixed(6));
  assert.equal(member.years, 3);
  assert.equal(member.extension, undefined);
  assert.equal(h.contractHistory?.filter((x) => x.playerId === p.id).length, 1);
});

test("domestic fee cannot be underpaid or spent twice and does not add to payroll", () => {
  const g = open(),
    t = own(g);
  const from = g.teams.find((x) => x.id !== g.user)!;
  const p = from.players.find((x) => !domesticQuote(g, from, t, x).issue)!;
  const q = domesticQuote(g, from, t, p),
    prior = salaryTotal(t);
  const snap = JSON.stringify(g);
  assert.throws(() => completeTransfer(g, from, t, p, q.fee - 0.01));
  assert.equal(JSON.stringify(g), snap);
  completeTransfer(g, from, t, p, q.fee);
  assert.ok(Math.abs(salaryTotal(t) - prior - q.salary) < 1e-6);
  assert.equal(transferAccount(g, from).income, q.fee);
  assert.equal(transferAccount(g, t).fees, q.fee);
  const saved = reload(g);
  assert.equal(
    saved.teams.flatMap((c) => c.players).filter((x) => x.id === p.id).length,
    1,
  );
  assert.throws(() => completeTransfer(g, t, from, p, q.fee));
});

test("an approach for a player can be declined or accepted but never duplicated", () => {
  const g = open();
  for (let i = 2; i < 23 && !g.clubBids?.length; i += 5) {
    g.round = i;
    processRoundTrades(g, "2026-12-03");
  }
  assert.ok(g.clubBids?.length);
  const copy = structuredClone(g),
    bid = copy.clubBids![0];
  settleDomesticBid(copy, bid, false);
  assert.equal(copy.clubBids!.length, 0);
  settleDomesticBid(g, bid, true);
  assert.ok(!own(g).players.some((p) => p.id === bid.playerId));
  assert.throws(() => settleDomesticBid(g, bid, true));
  assert.equal(transferAccount(g, own(g)).income, bid.fee);
});

test("bonus and international fee draw on the same limited cash account at decision time", () => {
  const g = open(),
    t = own(g);
  const entry = g.internationalMarket!.find(
    (c) => c.transferStatus === "release-required",
  )!;
  entry.contactedBy = t.id;
  const terms = {
    salary: .51,
    years: 2,
    signingBonus: .055,
    transferFee: internationalFee(entry),
    role: "top-six" as const,
    developmentPlan: true,
  };
  assert.throws(
    () =>
      submitInternationalOffer(g, entry.player.id, {
        ...terms,
        transferFee: 100,
      }),
    /funds/,
  );
  const a = submitInternationalOffer(g, entry.player.id, terms);
  a.score = 99;
  g.round = 2;
  resolveInternationalOffers(g);
  assert.equal(a.status, "accepted");
  assert.equal(transferAccount(g, t).bonus, terms.signingBonus);
  assert.equal(transferAccount(g, t).fees, terms.transferFee);
  resolveInternationalOffers(g);
  assert.equal(g.transferBook?.length, 1);
});

test("equal points use goal difference in Sweden and a head-to-head table in Britain", () => {
  const [a, b] = open("KOM").teams;
  a.record.rw = 5;
  b.record.gf = 8;
  a.competition = b.competition = "SHL";
  assert.equal(orderTeams([a, b])[0], b);
  a.competition = b.competition = "EIHL";
  a.record.rw = 0;
  const away = { pts: 0, rw: 0, w: 0 };
  a.record.splits = {
    away,
    pim: 0,
    opponents: { [b.id]: { pts: 3, rw: 1, w: 1 } },
  };
  b.record.splits = {
    away,
    pim: 0,
    opponents: { [a.id]: { pts: 1, rw: 0, w: 0 } },
  };
  assert.equal(orderTeams([b, a])[0], a);
});

test("summer signing starts next autumn without losing a season", () => {
  const g = open(),
    t = own(g);
  g.phase = "offseason";
  const from = g.teams.find((x) => x.id !== t.id)!;
  const p = from.players.find((x) => !domesticQuote(g, from, t, x).issue)!;
  const q = domesticQuote(g, from, t, p);
  completeTransfer(g, from, t, p, q.fee);
  assert.equal(p.firstPaidSeason, g.year + 1);
  assert.equal(canRenew(p, g), false);
  assert.throws(() => buyOut(g, p.id), /Extension/);
  const h = reload(g);
  h.year++;
  expireContracts(h);
  const signed = [...own(h).players, ...own(h).farm!].find(
    (x) => x.id === p.id,
  )!;
  assert.equal(signed.years, q.years);
  assert.equal(signed.contractExpiryYear, h.year + q.years);
});

test("NHL cap penalty reaches payroll after loading and changing season", () => {
  const g = open("TOR"),
    t = own(g);
  g.phase = "offseason";
  const p = t.players.find((x) => !quoteBuyout(g, t, x).reason)!;
  Object.assign(p, {
    age: 27,
    salary: 6,
    years: 3,
    contractSource: "generated",
  });
  buyOut(g, p.id);
  const h = reload(g);
  h.year++;
  expireContracts(h);
  const club = own(h);
  assert.equal(club.buyoutCharge, 2);
  assert.ok(
    Math.abs(
      salaryTotal(club) - salaryTotal({ ...club, buyoutCharge: 0 }) - 2,
    ) < 1e-6,
  );
  assert.ok(![...club.players, ...club.farm!].some((x) => x.id === p.id));
});

test("European deadline offers cash without picks, survives a reload, and registers a sale once", () => {
  let g = open();
  g.calendar!.date = tradeDeadlineDate(g.year, g.competition);
  const untouched = structuredClone(g);
  while (!g.deadlineMarket?.offers.length && (g.deadlineMarket?.hour ?? 9) < 15)
    advanceDeadline(g);
  g = reload(g);
  const b = g.deadlineMarket!.offers[0];
  assert.ok(b.fee && b.fee > 0);
  assert.ok(!b.take && !b.takePicks);
  const invalid = structuredClone(g);
  const inj = own(invalid).players.find((p) => p.id === b.give)!;
  inj.injury = 10;
  answerDeadlineOffer(invalid, b.hour, true);
  assert.equal(invalid.deadlineMarket!.offers[0].status, "expired");
  assert.ok(own(invalid).players.includes(inj));
  answerDeadlineOffer(g, b.hour, true);
  answerDeadlineOffer(g, b.hour, true);
  assert.equal(b.status, "accepted");
  assert.ok(
    g.teams.find((t) => t.id === b.team)!.players.some((x) => x.id === b.give),
  );
  assert.equal(transferAccount(g, own(g)).income, b.fee);
  advanceDeadline(g, true);
  advanceDeadline(untouched, true);
  assert.ok(
    untouched.deadlineMarket!.offers.every((x) => x.status === "expired"),
  );
  assert.equal(transferAccount(untouched, own(untouched)).income, 0);
});

test("signing an extension fulfils a salary promise immediately without replacing this year's pay", () => {
  const g = open(),
    t = own(g);
  const p = t.players.find((x) => x.years === 1 && !x.injury)!;
  const before = p.salary,
    ask = Math.max(before + 0.1, askingSalary(p, g, g.user)) + 0.1;
  const preview = projectedPayroll(
    t,
    undefined,
    "",
    p.id,
    ask,
    1,
    undefined,
    g.year,
  );
  processPlayerRequests(g);
  const r = sendPlayerRequest(g, p.id, "contract", { askingAav: ask })!;
  replyToRequest(g, r.id, "accept");
  signContract(g, t.id, p.id, 1, ask);
  processPlayerRequests(g);
  assert.equal(
    g.playerRequests!.promises.find((x) => x.playerId === p.id)?.status,
    "kept",
  );
  assert.notEqual(suggestedTopic(p), "contract");
  assert.equal(p.salary, before);
  const actual = projectedPayroll(
    t,
    undefined,
    "",
    "",
    0,
    2,
    undefined,
    g.year,
  );
  assert.ok(Math.abs(preview.summer - actual.summer) < 0.006);
  assert.equal(preview.today, actual.today);
});

test("European clubs seek a fee before a swap and do not trade the same pair twice on one day", () => {
  const g = open();
  g.calendar!.date = tradeDeadlineDate(g.year, g.competition);
  advanceDeadline(g, true);
  const trades = g.transactions!.filter(
    (x) => x.kind === "trade" && x.date === g.calendar!.date,
  );
  const pairs = trades.map((x) =>
    [x.moves![0].from, x.moves![0].to].sort().join("/"),
  );
  assert.equal(new Set(pairs).size, pairs.length);
  assert.ok(trades.some((x) => x.mechanism === "fee"));
  assert.ok(trades.every((x) => !x.pickIds?.length));
});
