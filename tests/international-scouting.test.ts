import {reportPrice} from "../src/engine/scouting";
import assert from "node:assert/strict";
import { test } from "node:test";
import { newGame, refreshInternationalMarket } from "../src/engine/database";
import { ensureManagementState } from "../src/engine/management";
import { ensureDraft } from "../src/engine/draft";
import { RNG } from "../src/engine/random";
import { validateSave } from "../src/engine/saves";
import { marketRoster, reportedPlayers } from "../src/engine/marketDirectory";
import { transferAccount } from "../src/engine/leagueMarket";
import {
  coverage,
  fileKey,
  scoutReport,
  scoutingGrade,
  draftEstimate,
  isOutsideLeague,
} from "../src/engine/scouting";
import {
  internationalPoints,
  internationalFee,
  scoutInternationalPlayer,
  contactInternationalPlayer,
  submitInternationalOffer,
  resolveInternationalOffers,
} from "../src/engine/international";
import type { Game } from "../src/engine/types";

function career(team = "KOM") {
  const g = ensureManagementState(newGame(team, 14491, "en"));
  if (!g.competition) ensureDraft(g);
  return g;
}
function target(g: Game) {
  return g.internationalMarket!.find(
    (x) => x.transferStatus === "release-required",
  )!;
}
function funds(g: Game) {
  return transferAccount(
    g,
    g.teams.find((t) => t.id === g.user)!,
  );
}

test("unobserved players disclose no attributes, terms or potential and scouting never modifies talent", () => {
  const g = career(),
    c = target(g),
    p = c.player,
    original = structuredClone(p);
  const blind = scoutReport(g, p, c);
  assert.match(blind.ovr, /^\d+–\d+$/);
  const [lo, hi] = blind.ovr.split("–").map(Number);
  assert.ok(lo <= p.ovr && p.ovr <= hi);
  assert.deepEqual(blind.skills, {});
  assert.equal(blind.potential, "—");
  for (const v of [
    blind.fee,
    blind.salary,
    blind.years,
    blind.role,
    blind.risk,
    blind.leverage,
    blind.rivals,
  ])
    assert.equal(v, undefined);
  assert.throws(() => contactInternationalPlayer(g, p.id));
  const balance = funds(g).available,
    seed = g.seed;
  scoutInternationalPlayer(g, p.id, "local");
  const local = scoutReport(g, p, c);
  assert.equal(local.level, 40);
  assert.equal(Object.keys(local.skills).length, 3);
  assert.ok(
    Object.entries(local.skills).some(([k, v]) => v !== p.attributes[k]),
  );
  assert.equal(local.fee, undefined);
  assert.equal(local.pot, undefined);
  assert.ok(local.salary);
  assert.equal(g.seed, seed);
  const cost=reportPrice(g,"local"),full=+(cost+reportPrice(g,"regional")+reportPrice(g,"expert")).toFixed(6);
  assert.equal(funds(g).available, +(balance - cost).toFixed(6));
  assert.equal(internationalPoints(g), 8);
  const saved = validateSave(JSON.parse(JSON.stringify(g)));
  const loaded = target(saved);
  assert.deepEqual(scoutReport(saved, loaded.player, loaded), local);
  assert.equal(funds(saved).scouting, cost);
  assert.throws(() => scoutInternationalPlayer(g, p.id, "local"));
  assert.equal(internationalPoints(g), 8);
  assert.equal(funds(g).scouting, cost);
  scoutInternationalPlayer(g, p.id, "regional");
  const regional = scoutReport(g, p, c);
  assert.equal(regional.level, 70);
  assert.ok(regional.fee && regional.role && regional.pot);
  assert.equal(regional.risk, undefined);
  assert.equal(Object.keys(regional.skills).length, 9);
  for (const key of Object.keys(local.skills))
    assert.ok(key in regional.skills);
  scoutInternationalPlayer(g, p.id, "expert");
  const expert = scoutReport(g, p, c);
  assert.equal(expert.ovr, String(p.ovr));
  assert.equal(expert.potential, String(p.potential));
  assert.equal(expert.salary, c.desiredSalary);
  assert.equal(expert.fee, internationalFee(c));
  assert.equal(expert.role, c.desiredRole);
  assert.equal(expert.years, c.desiredYears);
  assert.equal(expert.risk, c.adaptationRisk);
  assert.equal(expert.rivals, c.competingOffers);
  assert.equal(expert.leverage, c.agentLeverage);
  assert.equal(Object.keys(expert.skills).length, p.pos === "G" ? 14 : 25);
  for (const [k, v] of Object.entries(expert.skills))
    assert.equal(p.attributes[k], v);
  assert.equal(internationalPoints(g), 0);
  assert.equal(funds(g).scouting, full);
  assert.deepEqual(original, p);
  assert.equal(
    funds(validateSave(JSON.parse(JSON.stringify(g)))).scouting,
    full,
  );
});

test("scouting an unavailable junior costs real NHL cash without acquiring rights or duplicating him", () => {
  const g = career("TOR"),
    count = g.internationalMarket!.length;
  const c = marketRoster(g, "OHL")[0],
    id = c.player.id;
  assert.equal(coverage(g, id, c), 0);
  assert.equal(c.transferStatus, "rights-restricted");
  const points = internationalPoints(g);
  const own = g.teams.find((t) => t.id === g.user)!;
  assert.equal(isOutsideLeague(g, own.farm![0]), false);
  assert.equal(
    isOutsideLeague(g, g.teams.find((t) => t.id !== g.user)!.farm![0]),
    true,
  );
  assert.ok(
    draftEstimate(g, g.draft!.prospects[0].player)?.ovr.startsWith("≈"),
  );
  scoutInternationalPlayer(g, id, "expert", c.player);
  assert.equal(internationalPoints(g), points - 4);
  assert.equal(funds(g).scouting, 0.08);
  assert.equal(g.internationalMarket!.length, count);
  const fresh = marketRoster(g, "OHL").find((e) => e.player.id === id)!;
  assert.equal(
    scoutingGrade(g, fresh.player, fresh).ovr,
    String(fresh.player.ovr),
  );
  assert.equal(scoutReport(g, fresh.player, fresh).salary, undefined);
  assert.throws(() => contactInternationalPlayer(g, id));
  const save = validateSave(JSON.parse(JSON.stringify(g)));
  assert.equal(coverage(save, id), 100);
  assert.deepEqual(
    reportedPlayers(save).map((c) => c.player.id),
    [id],
  );
  save.user = "NYR";
  assert.equal(coverage(save, id), 0);
  assert.deepEqual(reportedPlayers(save), []);
  assert.equal(funds(save).scouting, 0);
  save.user = g.user;
  save.year++;
  refreshInternationalMarket(save, new RNG(1000));
  assert.equal(coverage(save, id), 0);
  assert.equal(funds(save).scouting, 0);
});

test("insufficient funds or capacity fails atomically and invalid receipts fail import", () => {
  const g = career(),
    c = target(g),
    id = c.player.id;
  const cap = g.rules.cap;
  g.rules.cap = 0.02;
  assert.throws(() => scoutInternationalPlayer(g, id, "expert"), /funds/);
  assert.equal(internationalPoints(g), 12);
  assert.equal(coverage(g, id), 0);
  g.rules.cap = cap;
  g.internationalScouting = 3;
  assert.throws(() => scoutInternationalPlayer(g, id, "local"), /points/);
  assert.equal(funds(g).scouting, 0);
  g.internationalScouting = 8;
  scoutInternationalPlayer(g, id, "local");
  g.internationalReports![fileKey(g, id)].spent = -1;
  assert.throws(() => validateSave(g), /scouting report/);
});

test("an unknown release threshold cannot be read from a bid, or evaded by waiting for a decision", () => {
  const g = career("TOR"),
    c = target(g),
    id = c.player.id;
  scoutInternationalPlayer(g, id, "local");
  contactInternationalPlayer(g, id);
  const terms = {
    salary: 2,
    years: 2,
    transferFee: 0.01,
    role: "rotation" as const,
    developmentPlan: true,
    signingBonus: 0.1,
  };
  const offer = submitInternationalOffer(g, id, terms);
  assert.equal(offer.status, "pending");
  g.round = offer.decisionRound;
  resolveInternationalOffers(g);
  assert.equal(offer.status, "rejected");
  assert.doesNotMatch(offer.message, /\$/);
  assert.equal(funds(g).fees, 0);
  assert.equal(funds(g).scouting, 0.01);
  assert.ok(g.internationalMarket!.includes(c));
});
