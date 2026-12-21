import assert from "node:assert/strict";
import { test } from "node:test";
import { newGame } from "../src/engine/database";
import { createClubMatch } from "../src/engine/careerMatch";
import { boardSlots, compileStations, emptyOrders, shapeSupport } from "../src/engine/benchShape";
import { applyIceTimePreset } from "../src/engine/iceTime";
import { RINK } from "../src/engine/rink";
import { SPECIAL_TEAM_STYLES, ensureSpecialTeams } from "../src/engine/tactics";
import type { SpecialTeamsSituation } from "../src/engine/types";
import { KeyPlays } from "../src/engine/keyPlays";

const game = newGame("TOR", 260027);
const match = () => createClubMatch(game.teams[0], game.teams[1], 27, false, false);

test("bench slots follow a line and pair independently, across all combinations", () => {
  const team = match().teams[0];
  const orders = emptyOrders();
  const forwards = boardSlots(team, "5v5", 2, 0)[0];
  const defender = boardSlots(team, "5v5", 1, 1)[4];
  orders.stations[forwards.key] = { x: 88, y: 51 };
  orders.stations[defender.key] = { x: 44, y: 28 };
  const routes = compileStations(team, orders).get("5v5")!;
  assert.equal(routes.size, 2);
  assert.deepEqual(routes.get(forwards.id), { x: 88, y: 51 });
  assert.deepEqual(routes.get(defender.id), { x: 44, y: 28 });
  assert.equal(boardSlots(team, "5v5", 2, 1)[4].key, defender.key);
  assert.equal(boardSlots(team, "5v5", 2, 1)[0].key, forwards.key);
  const old = team.lines[2][0];
  [team.lines[2][0], team.lines[3][0]] = [team.lines[3][0], team.lines[2][0]];
  const changed = compileStations(team, orders).get("5v5")!;
  assert.ok(changed.has(team.lines[2][0]) && !changed.has(old));
});

test("special team shapes use the matching strength, independent of other units", () => {
  const team = match().teams[0];
  const units = ensureSpecialTeams(team);
  for (const key of Object.keys(SPECIAL_TEAM_STYLES) as SpecialTeamsSituation[]) {
    const orders = emptyOrders();
    orders.systems[key] = true;
    for (const style of SPECIAL_TEAM_STYLES[key]) {
      units[key]!.style = style;
      const all = compileStations(team, orders);
      assert.equal(all.size, 1);
      const routes = all.get(key)!;
      assert.equal(routes.size, Number(key[0]));
      assert.ok(!routes.has(team.goalie));
      for (const { id, base } of boardSlots(team, key, 0, 0)) assert.deepEqual(routes.get(id), base);
    }
  }
});

test("manual stations mirror at end changes, keep the line and never move the carrier", () => {
  const mark = { x: 83, y: 78 };
  const left = shapeSupport({ x: -10, z: -1 }, mark, -1, 0, true, false);
  const right = shapeSupport({ x: 10, z: 1 }, mark, 1, 0, true, false);
  assert.ok(right.x < RINK.blueLine && right.z > 2);
  assert.deepEqual(left, { x: -right.x, z: -right.z });
  for (const side of [0, 1]) {
    const m = match(),
      team = m.teams[side],
      line = m.deployedLine(side);
    const [carrier, wing] = team.lines[line].map((id) => m.frame.bodies.find((b) => b.id === id)!);
    const puck = { x: 0, z: 0 };
    const baseline = m["positions"](carrier, puck);
    const calls = emptyOrders();
    calls.stations["F" + line + "-0"] = mark;
    calls.stations["F" + line + "-1"] = { x: 58, y: 12 };
    const before = structuredClone(m.frame.bodies);
    m.setPlan(team, calls);
    calls.stations["F" + line + "-1"].y = 78;
    const updated = m["positions"](carrier, puck);
    assert.deepEqual(m.frame.bodies, before);
    assert.deepEqual(updated.get(carrier.id), baseline.get(carrier.id));
    assert.notDeepEqual(updated.get(wing.id), baseline.get(wing.id));
    assert.equal(m.benchOrders[side].stations["F" + line + "-1"].y, 12);
    assert.equal(m["stations"][1 - side].size, 0);
    m.setPlan(team, emptyOrders());
    assert.deepEqual(m["positions"](carrier, puck).get(wing.id), baseline.get(wing.id));
  }
});

test("coach updates a legal draw without changing the prior snapshot, opponent, or icing lock", () => {
  for (const side of [0, 1]) {
    for (const icing of [true, false]) {
      const m = match(),
        key = new KeyPlays(m);
      const sample = key.next(),
        previous = structuredClone(sample);
      const team = structuredClone(m.teams[side]),
        line = m.deployedLine(side);
      const a = team.lines[line],
        b = team.lines[(line + 1) % 4],
        incoming = b[0];
      [a[0], b[0]] = [b[0], a[0]];
      if (icing) Object.assign(m.frame.stoppage!, { kind: "icing", side });
      applyIceTimePreset(team, "short");
      m.setPlan(team, emptyOrders());
      assert.equal(
        m.frame.bodies.some((p) => p.id === incoming),
        !icing,
      );
      assert.deepEqual(sample, previous);
      assert.deepEqual(m["shiftShares"][side], [37, 35, 28, 0]);
      const visitor = (b: { side: number }) => b.side !== side;
      assert.deepEqual(m.frame.bodies.filter(visitor), sample.frame.bodies.filter(visitor));
      assert.equal(new Set(m.frame.bodies.map((p) => p.id)).size, 12);
    }
  }
});

test("special unit substitutions respect the box and never dress a seventh skater", () => {
  const m = match();
  const team = structuredClone(m.teams[0]);
  const unit = ensureSpecialTeams(team)["4v5"]!;
  const penalty = unit.players[0];
  m["penalties"].push({ side: 0, id: penalty, until: 120 });
  const replacement = team.lines[3].find((id) => !unit.players.includes(id))!;
  unit.players[1] = replacement;
  const calls = emptyOrders();
  calls.systems["4v5"] = true;
  m.setPlan(team, calls);
  const home = () => m.frame.bodies.filter((p) => p.side === 0);
  assert.equal(home().length, 5);
  assert.ok(!home().some((b) => b.id === penalty));
  assert.ok(home().some((b) => b.id === replacement));
  m["penalties"] = [];
  m.setPlan(team, calls, true);
  assert.equal(home().length, 6);
  assert.ok(!home().some((b) => b.goalie));
  m.setPlan(team, calls, false);
  assert.equal(home().length, 6);
  assert.equal(home().filter((b) => b.goalie).length, 1);
});

test("defence instructions change routes, while loose puck retrieval still takes priority", () => {
  const m = match(),
    team = m.teams[0];
  const forward = (side: number) =>
    m.frame.bodies.find((b) => b.side === side && m.teams[side].lines.flat().includes(b.id))!;
  const own = forward(0),
    visitor = forward(1);
  const loose = m["positions"](undefined, { x: 0, z: 1 });
  const read = (points: "hold" | "pinch" | "exchange", coverage: "slot" | "walls") => {
    m.setPlan(team, { ...emptyOrders(), points, coverage });
    const attack = m["positions"](own, { x: 19, z: 9 });
    const defense = m["positions"](visitor, { x: -19, z: 9 });
    const unit = m.frame.bodies.filter((b) => !b.goalie && b.side === 0);
    return {
      points: unit.filter((b) => team.defense.flat().includes(b.id)).map((b) => attack.get(b.id)!.x),
      lanes: unit.map((b) => defense.get(b.id)),
    };
  };
  const safe = read("hold", "slot"),
    pressure = read("pinch", "walls");
  assert.ok(Math.max(...pressure.points) > Math.max(...safe.points) + 3);
  const exchange=read("exchange","slot");
  assert.ok(Math.max(...exchange.points)>Math.max(...safe.points)+2);
  assert.ok(Math.min(...exchange.points)<11);
  assert.ok(Math.max(...exchange.points)<Math.max(...pressure.points));
  assert.notDeepEqual(safe.lanes, pressure.lanes);
  assert.deepEqual(m["positions"](undefined, { x: 0, z: 1 }), loose);
});
