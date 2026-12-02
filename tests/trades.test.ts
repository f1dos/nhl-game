import { test } from "node:test";
import assert from "node:assert/strict";
import { newGame } from "../src/engine/database";
import { evaluateTrade, executeTrade } from "../src/engine/trades";
import { validateSave } from "../src/engine/saves";
import { ensureManagementState } from "../src/engine/management";
test("84–85 base OVR needs a real centerpiece and a first even during a slump", () => {
  const g = newGame("BOS");
  g.rules.cap = 300;
  const a = g.teams[0].players[0], b = g.teams[1].players[0];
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
  g.rules.cap = 300;
  const a = g.teams[0].players[0],
    b = g.teams[1].players[0];
  a.ovr = 95;
  a.potential = 98;
  a.age = 21;
  a.salary = 1;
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
    804,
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
