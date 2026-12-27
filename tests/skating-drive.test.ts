import test from "node:test";
import assert from "node:assert/strict";
import { newGame } from "../src/engine/database";
import { SpatialMatch } from "../src/engine/spatialMatch";
import { SkatingEdges, SkatingStroke } from "../src/ui/skatingEdges";
import { separateSkaters } from "../src/engine/rink";

const g = newGame("TOR", 260027);
function run(acceleration = 80, fatigue = 0, clockRate: 1 | 2 = 1) {
  const m = new SpatialMatch(g.teams[0], g.teams[1], 187, false, { clockRate });
  const b = m.frame.bodies.find((b) => !b.goalie)!;
  const p = m.teams[b.side].players.find((p) => p.id === b.id)!;
  p.attributes.acceleration = acceleration;
  p.fatigue = fatigue;
  Object.assign(b, { x: -18, z: 0, vx: 0, vz: 0 });
  let ticks = 0;
  function tick() {
    m.time = (++ticks * clockRate) / 10;
    m["skate"](b, 22, 0, 10, 0.1);
    return b.vx;
  }
  return { m, b, tick };
}

test("a standing skater builds speed over multiple pushes without reducing the top speed", () => {
  const { tick, b } = run();
  const v = Array.from({ length: 30 }, tick);
  assert.ok(v[0] < 1 && v[0] > 0.4);
  assert.ok(v[4] > 3 && v[4] < 4.5 && v[9] > 5 && v[9] < 7.5);
  assert.ok(v[14] > 7.5 && v[14] < 9 && v[29] === 10);
  assert.ok(v.every((x, i) => !i || (x >= v[i - 1] && x - v[i - 1] < 1)));
  assert.equal(b.push, 0);
  const a = run(),
    fastClock = run(80, 0, 2);
  for (let i = 0; i < 20; i++) assert.equal(a.tick(), fastClock.tick());
});

test("acceleration and fatigue change the first strides independently of the speed ceiling", () => {
  const distance = (skill: number, fatigue = 0) => {
    const { tick, b } = run(skill, fatigue);
    for (let i = 0; i < 10; i++) tick();
    return b.x + 18;
  };
  assert.ok(distance(94) > distance(52) + 0.55);
  assert.ok(distance(80) > distance(80, 70) + 0.5);
});

test("a pinned carrier needs to plant again after release and can still accelerate away", () => {
  const { m, b, tick } = run();
  m["boardContact"] = { hitter: "checker", carrier: b.id, until: 0.51 };
  for (let i = 0; i < 5; i++) tick();
  assert.ok(b.vx < 1);
  m["boardContact"] = undefined;
  const start = b.vx;
  const first = tick() - start,
    second = tick() - start - first;
  assert.ok(first > 0 && first < 0.3 && second > first);
  for (let i = 0; i < 10; i++) tick();
  assert.ok(b.vx > 5 && b.vx < 8);
});

test("a check away from the puck loads both skaters, a brush retains tangent speed", () => {
  function step(approach: number) {
    const { b, m, tick } = run();
    const other = m.frame.bodies.find((a) => !a.goalie && a.side !== b.side)!;
    Object.assign(b, { vx: 5, vz: approach, massKg: 90 });
    Object.assign(other, { x: b.x, z: 0.77, vx: 5, vz: -approach, massKg: 90 });
    separateSkaters([b, other], undefined, undefined, m["onImpact"]);
    assert.equal(b.vx, 5);
    assert.equal(other.vx, 5);
    tick();
    return b.vx;
  }
  assert.ok(step(5) < step(0.25) - 0.12);
});

test("a sharp pivot cannot spend the full braking budget as forward power", () => {
  const { b, tick } = run();
  b.vx = -1.52;
  assert.ok(tick() >= 0 && b.vx < 0.2);
  assert.ok(tick() < 1.1);
});

test("the end of a board tie clears the tactical lock without waiting for the whistle", () => {
  const { m, b } = run();
  m["boardContact"] = { hitter: "other", carrier: b.id, until: 0.05 };
  m.step();
  assert.equal(m["boardContact"], undefined);
});

test("low-speed pushing starts a short step before cruising, with one runner down", () => {
  for (const hz of [30, 60, 120]) {
    const edges = new SkatingEdges(),
      stroke = new SkatingStroke();
    const dt = 1 / hz;
    let lift = 0,
      previous = 0;
    for (let i = 1; i <= hz; i++) {
      const v = (i / hz) * 3;
      edges.advance(0, v, 0, 1, false, 0, dt);
      stroke.advance(v, 0.85, 0, 0, edges, 1, 0, 0, 0, dt);
      const left = stroke.runner(1),
        right = stroke.runner(-1);
      assert.equal(Math.min(left.lift, right.lift), 0);
      if (i < hz * 0.48) lift = Math.max(lift, left.lift, right.lift);
      assert.ok(Math.abs(left.z - previous) < 0.22);
      previous = left.z;
    }
    assert.ok(lift > 0.012);
  }
});
