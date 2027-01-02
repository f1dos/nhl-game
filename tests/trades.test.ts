import { test } from "node:test";
import assert from "node:assert/strict";
import { newGame } from "../src/engine/database";
import { counterOffer } from "../src/engine/careerDesk";
import { evaluateTrade, executeTrade, tradeValue } from "../src/engine/trades";
import { validateSave } from "../src/engine/saves";
import { ensureManagementState } from "../src/engine/management";
test("84–85 base OVR needs a real centerpiece and a first even during a slump", () => {
  const g = newGame("BOS");
  g.rules.cap = 300;
  const a = g.teams[0].players[0], b = g.teams[1].players[0];
  // Use unrestricted replacement contracts to isolate trade value from player consent.
  a.contractSource = b.contractSource = "generated";
  const second = g.draftAssets!.find(p => p.currentTeam === "BOS" && p.round === 2 && p.year === g.year + 3)!;
  second.value = 1000; // A high aggregate value cannot bypass the package floor.
  a.ovr = 78;
  a.formAdjustment = 0;
  for (const rating of [84, 85]) {
    b.ovr = rating - 2;
    b.formAdjustment = -2;
    const args: Parameters<typeof evaluateTrade> = [g, "BUF", [a.id], [b.id], { givePicks: [second.id] }];
    assert.match(evaluateTrade(...args).reason, /OVR/);
    assert.throws(() => executeTrade(...args));
    // An eligible centerpiece still needs a first, even with an inflated second.
    a.ovr = 79;
    assert.match(evaluateTrade(...args).reason, /OVR/);
    a.ovr = 78;
  }
});
test("accepted trade transfers ownership, refreshes lines and survives save/load", () => {
  const g = newGame("BOS");
  const a = g.teams[0].players[0],
    b = g.teams[1].players[0];
  a.contractSource = b.contractSource = "generated";
  a.ovr = 95;
  a.potential = 98;
  a.age = 21;
  // Keep the offer salary-neutral so Buffalo retains its legal payroll.
  a.salary = b.salary = 1;
  b.ovr = 60;
  b.potential = 60;
  b.age = 34;
  assert(evaluateTrade(g, "BUF", [a.id], [b.id]).accepted);
  executeTrade(g, "BUF", [a.id], [b.id]);
  assert(g.teams[1].players.includes(a));
  assert(g.teams[0].players.includes(b));
  const organizationPlayers = g.teams.flatMap((t) => [
    ...t.players,
    ...(t.farm || []),
  ]);
  assert.equal(
    new Set(organizationPlayers.map((p) => p.id)).size,
    organizationPlayers.length,
  );
  assert.equal(
    organizationPlayers.filter((p) => p.identitySource === "nhl-api").length,
    812, // 804 in the baseline and eight additional December signings
  );
  assert.equal(
    validateSave(JSON.parse(JSON.stringify(g))).transactions?.filter(t => !t.historical).length,
    1,
  );
  assert.throws(() => executeTrade(g, "BUF", [a.id], [b.id]));
});
test("invalid, underpriced and over-cap deals leave state unchanged", () => {
  const g = newGame("BOS");
  const a = g.teams[0].players[0],
    b = g.teams[1].players[0];
  a.contractSource = b.contractSource = "generated";
  a.ovr = 40;
  b.ovr = 99;
  g.rules.cap = 300;
  assert(!evaluateTrade(g, "BUF", [a.id], [b.id]).accepted);
  assert(!evaluateTrade(g, "BUF", [a.id, a.id], [b.id]).accepted);
  g.rules.cap = 1;
  const before = JSON.stringify(g);
  assert.throws(() => executeTrade(g, "BUF", [a.id], [b.id]));
  assert.equal(JSON.stringify(g), before);
});
test("draft picks transfer in GM negotiations and rival clubs demand a premium", () => {
  const g = newGame("EDM");
  ensureManagementState(g);
  g.rules.cap = 300;
  const edmPick = g.draftAssets!.find((pick) => pick.currentTeam === "EDM")!;
  const cgyPick = g.draftAssets!.find((pick) => pick.currentTeam === "CGY")!;
  const edm = g.teams.find((team) => team.id === "EDM")!.players[0];
  const cgy = g.teams.find((team) => team.id === "CGY")!.players.at(-1)!;
  edm.contractSource = cgy.contractSource = "generated";
  edm.ovr = 99;
  edm.potential = 99;
  edm.salary = 1;
  cgy.ovr = 40;
  cgy.potential = 40;
  cgy.salary = 1;
  const offer = { givePicks: [edmPick.id], takePicks: [cgyPick.id] };
  const evaluation = evaluateTrade(g, "CGY", [edm.id], [cgy.id], offer);
  assert(evaluation.rivalry);
  assert(evaluation.threshold > 1.08);
  assert(evaluation.accepted);
  executeTrade(g, "CGY", [edm.id], [cgy.id], offer);
  assert.equal(edmPick.currentTeam, "CGY");
  assert.equal(cgyPick.currentTeam, "EDM");
});
test("AHL assets can be negotiated and remain in the receiving farm system", () => {
  const g = newGame("BOS");
  ensureManagementState(g);
  g.rules.cap = 300;
  const bosFarm = g.teams.find((team) => team.id === "BOS")!.farm![0];
  const bufFarm = g.teams.find((team) => team.id === "BUF")!.farm![0];
  bosFarm.ovr = 90;
  bosFarm.potential = 95;
  bosFarm.salary = 1;
  bufFarm.ovr = 50;
  bufFarm.potential = 50;
  bufFarm.salary = 1;
  assert(evaluateTrade(g, "BUF", [bosFarm.id], [bufFarm.id]).accepted);
  executeTrade(g, "BUF", [bosFarm.id], [bufFarm.id]);
  assert(g.teams.find((team) => team.id === "BUF")!.farm!.includes(bosFarm));
  assert(g.teams.find((team) => team.id === "BOS")!.farm!.includes(bufFarm));
});

test("elite pricing starts at 90 base OVR, scales with skill and ignores form", () => {
  const player = newGame("TOR", 18761).teams[0].players[0];
  const value = (rating: number, form = 0) =>
    tradeValue({
      ...player, ovr: rating + form, formAdjustment: form,
      age: 28, potential: rating, salary: 10, years: 2,
    });
  // For this contract the unadjusted values at 89, 90, 95 and 99 are 237, 253, 333 and 397.
  assert.equal(value(89, 2), 237);
  assert.equal(value(90, -2), 253 * 1.075);
  assert.equal(value(95), 333 * 1.15);
  assert.equal(value(99), 397 * 1.18);
});

test("McDavid costs more than Nylander and two firsts, and the pick counteroffer closes the deal", () => {
  const g = newGame("TOR", 18761);
  ensureManagementState(g);
  const player = (club: string, name: string) =>
    g.teams.find(t => t.id === club)!.players.find(p => p.name.includes(name))!;
  const give = [player("TOR", "Nylander").id];
  const take = [player("EDM", "McDavid").id];
  const assets = { givePicks: ["2029-1-TOR", "2027-1-COL"] };
  assert.throws(() => executeTrade(g, "EDM", give, take, assets), /NMC|NTC/);
  // Price the counterfactual on unrestricted contracts.
  player("TOR", "Nylander").contractSource = player("EDM", "McDavid").contractSource = "generated";
  const offer = evaluateTrade(g, "EDM", give, take, assets);
  assert(offer.ratio > 0 && offer.ratio < offer.threshold);
  assert.throws(() => executeTrade(g, "EDM", give, take, assets));
  const counter = counterOffer(g, "EDM", give, take, assets, "pick");
  assert(counter?.pick);
  const picks = [...assets.givePicks, counter.pick];
  executeTrade(g, "EDM", give, take, { givePicks: picks });
  assert.equal(player("TOR", "McDavid").id, take[0]);
  assert(picks.every(id => g.draftAssets!.find(p => p.id === id)?.currentTeam === "EDM"));
});
