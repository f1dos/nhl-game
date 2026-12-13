import test from "node:test";
import { strict as assert } from "node:assert";
import { newGame } from "../src/engine/database";
import { SpatialMatch, type SkaterBody } from "../src/engine/spatialMatch";
import { RINK, type Dot } from "../src/engine/rink";
import { tipVelocity,behindKeeper,guardPost } from "../src/engine/puckPhysics";
import { readGoalLine } from "../src/engine/goalLineRead";
import { groundRecovery,netContact,PUCK_RADIUS, POST_RADIUS, GOAL_HALF_WIDTH, GOAL_HEIGHT } from "../src/engine/goalGeometry";
import { delivery, readSeam } from "../src/engine/passRead";
import { looseRoute, readRace, nextTouch } from "../src/engine/puckRace";
import { OutletSupport } from "../src/engine/outletSupport";

const body = (id: string, x: number, z: number, vx = 0, vz = 0): SkaterBody => ({
  id,
  x,
  z,
  vx,
  vz,
  side: 0,
  goalie: false,
});
test("a clean draw leaves both centres on their edges until the puck sweeps back", () => {
  const game = newGame("TOR", 260027);
  let clean = 0;
  for (let seed = 1; seed < 16; seed++) {
    const m = new SpatialMatch(game.teams[0], game.teams[1], seed);
    if (!m.frame.carrierId) continue;
    const cue = m.frame.cues.find((c) => c.kind === "faceoff")!;
    const winner = m.frame.bodies.find((p) => p.id === cue.id)!;
    const rival = m.frame.bodies.find((p) => p.id === cue.target)!;
    m.step();
    m.step();
    assert(m.frame.passTarget && !m.frame.carrierId);
    assert(Math.abs(winner.x - rival.x) > 1.5);
    m.step();
    assert.notEqual(m.frame.carrierId, rival.id);
    clean++;
  }
  assert(clean >= 4);
});

test("lead an accelerating wing, check the lead at a stop and account for a crossing checker", () => {
  for (const d of [1, -1]) {
    const from = { x: -d * 4, z: 0 };
    const wing = body("W", d * 5, 0, d * 5);
    const blade = { x: d * 5.45, z: -0.6 };
    const move = delivery(from, wing, blade, 14, 0.2, { x: d * 16, z: 0 });
    const stop = delivery(from, wing, blade, 14, 0.2, { x: d * 4, z: 0 });
    assert(d * move.aim.x > d * stop.aim.x + 1.5);
    assert(move.flight > stop.flight);
    const cross = body("X", d * 2, -2.5, 0, 5);
    const away = { ...cross, vz: -5 };
    const target = { x: d * 8, z: 0 };
    assert(readSeam(from, target, 0.6, 0.2, [cross]).laneGap < 0.1);
    assert(readSeam(from, target, 0.6, 0.2, [away]).laneGap > 2);
  }
});

test("one retriever reads the ricochet and support stays out of the race", () => {
  for (const wing of [1, -1]) {
    const puck = { x: 0, z: 12.6 * wing, y: 0.018 };
    const speed = { vx: 6, vz: 6 * wing };
    const path = looseRoute(puck, speed);
    assert.deepEqual(puck, { x: 0, z: 12.6 * wing, y: 0.018 });
    assert.equal(speed.vz, 6 * wing);
    assert(path.at(-1)!.z * wing < 12.5);
    const near = body("near", -0.9, 12 * wing, -6);
    const ahead = body("ahead", 3, 10 * wing, 0, 2 * wing);
    for (const order of [
      [ahead, near],
      [near, ahead],
    ]) {
      const read = readRace(order, path)!;
      assert.equal(read.player, ahead);
      const help = nextTouch(read.at, 1, wing);
      assert(Math.hypot(help.x - read.at.x, help.z - read.at.z) > 3);
    }
  }
});

test("breakout triangle holds the wall, a low swing and a weak stretch on both flanks", () => {
  for (const d of [1, -1])
    for (const w of [1, -1]) {
      const near = body("near", -d * 15, 9 * w),
        swing = body("low", -d * 16, w * 2),
        far = body("far", -d * 9, -w * 7);
      const point = body("D", -d * 23, -w * 4);
      const puck = { x: -d * 20, z: 7 * w };
      const routes = new OutletSupport(),
        spots = new Map<string, Dot>();
      routes.breakout(spots, [far, swing, near], [point], puck, d, w, []);
      const a = spots.get("near")!,
        b = spots.get("low")!,
        c = spots.get("far")!;
      assert(a.z * w > 7 && Math.abs(b.z) < 3 && c.z * w < -4);
      assert((c.x - a.x) * d > 3);
      routes.breakout(spots, [swing, near, far], [point], puck, d, w, [body("seal", -d * 17, 8 * w)]);
      assert((spots.get("low")!.x - b.x) * d < 0);
      assert((spots.get("near")!.x - a.x) * d > 0);
    }
});

test("only the full puck crossing the mouth in the forward direction qualifies", () => {
  for (const d of [1, -1]) {
    const at = (x: number, y = 0.2, z = 0.25) => ({ x: x * d, y, z });
    const line = RINK.goalLine + PUCK_RADIUS;
    const entry = readGoalLine(at(25), at(27))!;
    assert.equal(entry.end, d);
    assert.equal(entry.x, line * d);
    assert(!readGoalLine(at(25), at(line - 0.001)));
    assert(!readGoalLine(at(27), at(25)));
    assert(!readGoalLine(at(26.3), at(26.7)));
    const post = GOAL_HALF_WIDTH - POST_RADIUS - PUCK_RADIUS + 0.005;
    assert(!readGoalLine(at(25, 0.2, post), at(27, 0.2, post)));
    assert(!readGoalLine(at(25, GOAL_HEIGHT), at(27, GOAL_HEIGHT)));
  }
});

function goalFixture(d: number, empty: boolean, own = false) {
  const game = newGame("TOR", 260027);
  const match = new SpatialMatch(game.teams[0], game.teams[1], 91, false, { presentation: true });
  const state = match as unknown as {
    owner: string;
    pendingPass?: unknown;
    flight: Record<string, unknown>;
    lastSkaterTouch: (string | undefined)[];
  };
  const attack = d === 1 ? 0 : 1;
  if (empty) match.frame.bodies = match.frame.bodies.filter((b) => !b.goalie || b.side === attack);
  const shooter = match.frame.bodies.find((b) => !b.goalie && b.side === attack)!;
  const defender = match.frame.bodies.find((b) => !b.goalie && b.side !== attack)!;
  state.owner = "";
  state.pendingPass = undefined;
  state.lastSkaterTouch[attack] = shooter.id;
  state.flight = {
    shot: false,
    kind: "loose",
    shooter: own ? defender.id : shooter.id,
    side: own ? 1 - attack : attack,
    vx: 8 * d,
    vz: 0,
    remaining: 1,
  };
  Object.assign(match.frame.puck, { x: d * 25.8, y: 0.018, z: 0.22 });
  return { match, state, attack, shooter };
}

test("loose pucks into either empty net are resolved once, even on a defensive deflection", () => {
  for (const d of [1, -1])
    for (const own of [true, false]) {
      const { match, attack, shooter } = goalFixture(d, true, own);
      match.step();
      assert.equal(match.frame.stoppage?.kind, "goal");
      assert.equal(match.frame.stoppage?.crossing?.x, d * (RINK.goalLine + PUCK_RADIUS));
      assert.equal(match.result.goals[attack], 1);
      assert.equal(match.result.shots[attack], 1);
      assert.equal(match.result.events.at(-1)?.playerId, shooter.id);
      assert.equal(match.frame.cues.filter((c) => c.kind === "goal").length, 1);
      match.step();
      assert.equal(match.result.goals[attack], 1);
    }
});

test("a low catch off the sloping mesh cannot start inside the bottom rail",()=>{
  for(const d of [1,-1])for(const side of [1,-1]){
    const p={x:d*26.96,z:side*.53};
    const atIce=groundRecovery(p);
    assert(Math.hypot(atIce.x-p.x,atIce.z-p.z)<.06);
    assert(netContact(atIce,{x:d*26.5,z:0}),"a sweep back into the goal must meet the base");
    const slot={x:25.89*d,z:.21};
    assert.equal(groundRecovery(slot),slot);
  }
});

test("a reachable shot aimed at the pipe meets the pads first at either end",()=>{
  for(const d of [1,-1]){
    const goalie={x:d*25,z:.27};
    const shot=(x:number,z=GOAL_HALF_WIDTH)=>({x:x*d,z,y:.25});
    const save=guardPost(goalie,shot(24),shot(26.5));
    assert(save && Math.abs(save.x-d*24.76)<.001 && save.z===GOAL_HALF_WIDTH);
    assert(!guardPost(goalie,shot(25.2),shot(26.5)),"already behind");
    assert(!guardPost(goalie,shot(24.6),shot(23.8)),"outbound");
    assert(!guardPost(goalie,shot(24,-GOAL_HALF_WIDTH),shot(26.5,-GOAL_HALF_WIDTH)),"unreachable");
    assert(!guardPost(goalie,shot(24,.18),shot(26.5,.18)),"ordinary shot");
    assert(!guardPost(goalie,shot(24),shot(26.5),true),"limited reach through traffic");
  }
});

test("a post ricochet behind the keeper cannot teleport forward into his glove", () => {
  for (const d of [1,-1]){
    const {match,attack}=goalFixture(d,false);
    const goalie=match.frame.bodies.find(b=>b.goalie && b.side!==attack)!;
    Object.assign(goalie,{x:d*24.4,z:.55});
    match.frame.puck.y=.62;
    match.rng.next=()=>.995;
    match.step();
    assert.equal(match.frame.stoppage?.kind,"goal");
    assert.equal(match.result.goals[attack],1);
    assert.ok(!match.frame.cues.some(c=>c.kind==="save"));
    const end={x:d*26.04,z:0,y:.12};
    assert.ok(!behindKeeper({x:d*25.4,z:0},{x:d*25.51,z:.8,y:.08},end));
  }
});

test("a tip beside the post cannot create an arbitrarily fast lateral shot",()=>{
  for(const d of [1,-1])for(const dx of [.015,.63,2.1]){
    const out=tipVelocity({vx:17*d,vz:3},dx*d,-3.3,1.3);
    assert.ok(Math.hypot(out.vx,out.vz)<18);
    assert.ok(Math.abs(out.vx*out.time-dx*d)<1e-8);
    assert.ok(Math.abs(out.vz*out.time+3.3)<1e-8);
  }
});

test("a goalie can reach back and freeze a deflected puck before it crosses", () => {
  for (const d of [1, -1]) {
    const { match, attack } = goalFixture(d, false);
    match.rng.next = () => 0.995;
    match.step();
    assert.equal(match.frame.stoppage?.kind, "save");
    assert.equal(match.result.goals[attack], 0);
    assert.equal(match.result.shots[attack], 1);
    assert(d * match.frame.puck.x < RINK.goalLine);
    assert(d * match.frame.puck.x >= 25.79);
  }
});

test("a post or the outside of the mesh wins the race against an apparent goal", () => {
  for (const d of [1, -1]) {
    for (const entry of ["post", "rear", "side", "bar"]) {
      const { match, state } = goalFixture(d, true);
      if (entry === "post") Object.assign(match.frame.puck, { x: 25.85 * d, z: GOAL_HALF_WIDTH });
      if (entry === "bar") Object.assign(match.frame.puck, { x: 25.85 * d, z: 0, y: GOAL_HEIGHT });
      if (entry === "rear") {
        Object.assign(match.frame.puck, { x: 27.5 * d, z: 0 });
        state.flight.vx = -20 * d;
      }
      if (entry === "side") {
        Object.assign(match.frame.puck, { x: 26.3 * d, z: 1.55 });
        Object.assign(state.flight, { vx: d, vz: -11 });
      }
      match.step();
      assert.equal(match.frame.postContact, true, entry);
      assert.equal(match.frame.stoppage, undefined);
      assert.deepEqual(match.result.goals, [0, 0]);
      assert.deepEqual(match.result.shots, [0, 0]);
      match.step();
      assert.notEqual(match.frame.postContact, true, "stale post contact");
    }
  }
});

test("a skater gets the first touch on a centering pass before the goal line", () => {
  for (const d of [1, -1]) {
    const { match, attack, state, shooter } = goalFixture(d, true);
    const receiver = match.frame.bodies.find((p) => p.side === attack && p !== shooter && !p.goalie)!;
    Object.assign(receiver, { x: d * 25, z: 0, vx: 0, vz: 0 });
    Object.assign(match.frame.puck, { x: d * 24.4, z: 0 });
    Object.assign(state.flight, { kind: "pass", target: receiver.id, vx: d * 24 });
    match.step();
    assert.equal(match.frame.stoppage, undefined);
    assert.deepEqual(match.result.goals, [0, 0]);
    assert.deepEqual(match.result.shots, [0, 0]);
    assert(match.frame.cues.some((c) => c.kind === "receive" && c.id === receiver.id));
  }
});

test("strong-side point offers a return and one high forward shadows it on defence", () => {
  for (const d of [1, -1])
    for (const w of [1, -1]) {
      const shape = new OutletSupport(),
        p = { x: d * 22, z: w * 9 };
      const near = body("near", d * 16, w * 8),
        cover = body("weak", d * 15, -w * 7);
      const attack = new Map([
        [near.id, { x: d * 17, z: w * 6 }],
        [cover.id, { x: d * 17, z: -w * 6 }],
      ]);
      shape.halfWall(attack, [near, cover], p, d, w);
      const a = attack.get(near.id)!,
        b = attack.get(cover.id)!;
      assert(a.z * w > 7 && b.z * w < 0 && (a.x - b.x) * d > 3);
      const centre = body("centre", d * 20, 0),
        checker = body("checker", d * 17, w * 7);
      const defence = new Map([
        [centre.id, { x: centre.x, z: centre.z }],
        [checker.id, { x: checker.x, z: checker.z }],
      ]);
      shape.seam(defence, [centre, checker], [near, cover], p, d);
      const shade = defence.get(checker.id)!;
      assert((shade.x - near.x) * d > 0 && (shade.x - p.x) * d < 0 && shade.z * w > 6);
      assert.deepEqual(defence.get(centre.id), { x: centre.x, z: centre.z });
    }
});
