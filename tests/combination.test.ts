import { test } from "node:test";
import assert from "node:assert/strict";
import {
  findRelay,
  findTriangle,
  findSetup,
  finishAim,
  finishRoute,
  bladeMiss,
  uncoveredLane,
} from "../src/engine/combination";
import { seamRead } from "../src/engine/creaseRead";
import { newGame } from "../src/engine/database";
import { createClubMatch } from "../src/engine/careerMatch";
import { KeyPlays } from "../src/engine/keyPlays";

const keeper = { x: 25, z: 0, vx: 0, vz: 0 };
const lane = (x: number, z: number, id = "B") => ({
  target: { x, z },
  length: 8,
  laneGap: 2,
  space: 2,
  mate: { id },
});
test("a seam requires an open pass AND room for the shot, from either end", () => {
  for (const d of [1, -1])
    for (const w of [1, -1]) {
      const origin = { x: 19 * d, z: w * 6 };
      const to = lane(22 * d, -w * 2);
      const g = { ...keeper, x: d * 25, z: w * 0.72 };
      const read = (candidate: typeof to, defenders: (typeof keeper)[] = []) =>
        findSetup([candidate], origin, d, g, defenders, "A", 0.7);
      assert.equal(finishRoute(origin, to.target, d, false), "seam");
      assert.equal(read(to), to);
      assert.equal(read({ ...to, laneGap: 0.4 }), undefined);
      assert.equal(read({ ...to, space: 0.91 }), undefined);
      assert.equal(
        read(to, [{ ...keeper, x: d * 24, z: -w * 1.31 }]),
        undefined,
      );
      assert.equal(
        finishRoute(origin, { x: d * 26.2, z: -w * 2 }, d, true),
        undefined,
      );
      assert.equal(
        findSetup([to], { x: d * 23, z: w }, d, g, [], undefined, 1),
        undefined,
      );
      const aim = finishAim(to.target, d, g, [], 85, 3, 0);
      assert.ok(aim * w < -0.36 && Math.abs(aim) < 0.86);
      assert.ok(
        finishAim(
          { x: 20 * d, z: -w },
          d,
          { ...g, z: -w * 0.9 },
          [],
          85,
          3,
          0,
        ) *
          w >
          0.35,
      );
    }
});
test("a return, a low cutback and a relay around a closed lane have distinct reads", () => {
  assert.equal(
    finishRoute({ x: 17, z: 3 }, { x: 20, z: 3 }, 1, true),
    "return",
  );
  assert.equal(
    finishRoute({ x: 24, z: 4.5 }, { x: 20, z: 1 }, 1, false),
    "cutback",
  );
  const origin = { x: 15, z: 4 },
    wall = { ...lane(20, 6), space: 3 },
    inside = { ...lane(22, -2, "C"), laneGap: 0.3 };
  const read = (blockers: (typeof keeper)[], prior?: string) =>
    findRelay([wall], origin, 1, keeper, blockers, prior, [wall, inside]);
  assert.equal(read([]), wall);
  assert.equal(read([], "B"), undefined);
  assert.equal(read([{ ...keeper, x: 21, z: 2 }]), undefined);
});
test("a high triangle or a low pivot only works until the defence closes the second leg",()=>{
  for(const d of [1,-1])for(const w of [1,-1]){
    const goalie={...keeper,x:25*d};
    const origin={x:14*d,z:0};
    const pivot=lane(18*d,5*w);
    const runner={...lane(22*d,-2*w,"C"),laneGap:.35};
    const choose=(defence:typeof keeper[],prior?:string)=>
      findTriangle([pivot],origin,d,goalie,defence,prior,[pivot,runner]);
    assert.equal(choose([]),pivot);
    assert.equal(choose([],"B"),undefined);
    assert.equal(choose([{x:20*d,z:4.7*w,vx:0,vz:-4*w}]),undefined);
    const low=lane(25*d,3*w);
    const inside={...lane(22*d,1.4*w,"D"),laneGap:.27};
    assert.equal(finishRoute(low.target,inside.target,d,false),"cutback");
    assert.equal(findTriangle([low],{x:19*d,z:7*w},d,goalie,[],undefined,[inside]),low);
    assert.equal(findTriangle([low],{x:19*d,z:7*w},d,goalie,[],undefined,[{...inside,space:.6}]),undefined);
  }
});

test("read the actual crossing, not the intended recipient or a stationary angle", () => {
  const pass = { vx: 0, vz: 14, remaining: 0.7 };
  assert.equal(seamRead(5, -3, pass, 1, 78, 0, -3).z, -3);
  const early = seamRead(5, -1.6, pass, 1, 78, 0, -3);
  assert.ok(early.z < -1.6 && early.z >= -3.001);
  const settled = seamRead(5, 2, pass, 1, 78, 0, -10);
  assert.ok(settled.z > 2);
  assert.equal(uncoveredLane(0.16, 0.3, 4), 0);
  assert.ok(uncoveredLane(0.6, 0.4, 3) > uncoveredLane(0.6, 0.4, 0));
  assert.equal(uncoveredLane(1.05, 0.4, 0), 1);
});
test("a centered feed and a glancing pass first touch the same reception radius", () => {
  assert.equal(bladeMiss(0, -0.58, 0, 15), 0);
  assert.ok(bladeMiss(0.56, -0.15, 0, 15) > 0.55);
  assert.equal(bladeMiss(0, 0.58, 0, 15), 0.58);
});
test("a first-touch chance shows the pass before it, and respects goals-only mode", () => {
  const game = newGame("TOR", 12345);
  for (const level of [1, 2] as const) {
    const m = createClubMatch(game.teams[0], game.teams[1], 34, false, false);
    const f = m.frame,
      source = new KeyPlays(m);
    source.setFrequency(level);
    const shooter = f.bodies.find((b) => b.side === 0 && !b.goalie)!;
    const feeder = f.bodies.find(
      (b) => b.side === 0 && !b.goalie && b !== shooter,
    )!;
    const g = f.bodies.find((b) => b.side === 1 && b.goalie)!;
    f.stoppage = undefined;
    f.cues = [];
    Object.assign(shooter, { x: 22, z: 2 });
    Object.assign(g, { x: 25, z: -0.45 });
    let tick = 0;
    m.step = () => {
      f.tick = ++tick;
      if (tick === 31) m["cue"]("pass", feeder.id, shooter.id);
      if (tick === 80)
        m["cue"]("shot", shooter.id, undefined, {
          firstTouch: true,
          height: 0.4,
          z: 0.56,
        });
      if (tick === 82) m["cue"]("save", g.id, shooter.id);
    };
    const frames = Array.from({ length: 160 }, () => source.next()).filter(
      (s) => s.show,
    );
    const kinds = frames.flatMap((s) => s.frame.cues.map((c) => c.kind));
    if (level === 2) assert.deepEqual(kinds, ["pass", "shot", "save"]);
    else assert.deepEqual(kinds, []);
  }
});
