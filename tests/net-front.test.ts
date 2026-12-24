import test from "node:test";
import assert from "node:assert/strict";
import { lateSupport, SlotCoverage, type SlotRead } from "../src/engine/slotCoverage";
import {
  leaveShootingLane,
  lowShoulder,
  padLane,
  releaseScreen,
  wallEscape,
  weakSideCut,
} from "../src/engine/netFront";
import { SpatialMatch, type SkaterBody } from "../src/engine/spatialMatch";
import { newGame } from "../src/engine/database";
import { shotContacts } from "../src/engine/shotLane";

const skater = (
  id: string,
  x: number,
  z: number,
  side = 0,
  vx = 0,
  vz = 0,
): SkaterBody => ({ id, x, z, vx, vz, side, goalie: false });

test("the late man on a rush fills the slot, delays above coverage or leaves a closed lane",()=>{
  for(const d of [1,-1])for(const w of [1,-1]){
    const puck={x:d*21,z:w*4.2}, post={x:d*23,z:-w*2};
    const closing=skater("D1",d*18.4,-w*3.9,1,0,w*6);
    const second=skater("D2",d*17,w*2,1);
    const free=lateSupport(puck,post,d,[]);
    const delayed=lateSupport(puck,post,d,[closing]);
    assert.ok(free && free.z*w<0 && free.x*d<21);
    assert.ok(delayed && delayed.z*w>0 && delayed.x*d<free.x*d);
    assert.equal(lateSupport(puck,post,d,[closing,second]),undefined);
    assert.equal(lateSupport({...puck,z:0},post,d,[]),undefined);
    assert.equal(lateSupport(puck,{...post,x:d*19},d,[]),undefined);
  }
});

function unit(d: number, wing: number) {
  const carrier = skater("wall", d * 19, wing * 7.6);
  const keeper = { ...skater("G", d * 24.8, wing * 0.36, 1), goalie: true };
  const players = [
    carrier,
    keeper,
    skater("screen", d * 22.65, wing * 0.9),
    skater("weak", d * 20, -wing * 3.65),
    skater("high", d * 12, -wing * 2.7),
    skater("bumper", d * 17.6, wing * 0.3),
    skater("frontD", d * 23.4, wing * 1.35, 1),
    skater("backD", d * 21.05, -wing * 3.1, 1),
    skater("press", d * 18.5, wing * 6.2, 1),
    skater("top", d * 15.25, wing * 2, 1),
  ];
  const stations = () =>
    new Map(players.map((b) => [b.id, { x: b.x, z: b.z }]));
  const c: SlotRead = {
    players,
    mode: "carry",
    attack: 0,
    puck: carrier,
    dir: d,
    side: wing,
    owner: carrier.id,
    spots: stations(),
    pressers: ["press"],
    allowScreen: true,
    blade: (b) => b,
    powerPlay: { net: "screen", seam: "weak" },
    isScreen: (id) => id === "screen",
    isDefender: (id) => ["high", "frontD", "backD"].includes(id),
    unavailable: () => false,
  };
  c.spots.set("weak", { x: d * 18, z: -wing * 8 });
  return { c, carrier, players, keeper, stations };
}

test("a real screen lies between the release and the mask at either end", () => {
  for (const d of [1, -1]) {
    const keeper = { ...skater("G", d * 24.8, 0, 1), goalie: true };
    const shooter = skater("Q", d * 16, 0),
      puck = { x: d * 16.5, z: 0 };
    for (const side of [0, 1]) {
      const inLane = skater("F", d * 23, 0.34, side);
      assert.equal(
        releaseScreen(keeper, shooter, puck, [shooter, keeper, inLane], d),
        true,
      );
      for (const [x, z] of [
        [25.5, 0],
        [24.75, 0],
        [21, 1.1],
        [16.4, 0.1],
        [17.1, 0],
      ]) {
        assert.equal(
          releaseScreen(
            keeper,
            shooter,
            puck,
            [shooter, keeper, skater("outside", d * x, z, side)],
            d,
          ),
          false,
        );
      }
    }
    assert.equal(releaseScreen(undefined, shooter, puck, [shooter], d), false);
  }
});

test("a half-wall carrier turns off the checking shoulder, a low defender covers the pad edge", () => {
  for (const d of [1, -1])
    for (const wing of [1, -1]) {
      const owner = skater("carrier", d * 19.7, wing * 7.9);
      const behind = skater("D", d * 18.6, wing * 7.1, 1);
      const below = skater("D", d * 20.85, wing * 7.4, 1);
      assert(wallEscape(owner, d, [behind])!.x * d > owner.x * d + 2);
      assert(wallEscape(owner, d, [below])!.x * d < owner.x * d - 2);
      assert.equal(
        wallEscape(owner, d, [skater("mate", d * 20.4, wing * 7.3)]),
        undefined,
      );
      const keeper = skater("G", d * 24.8, 0, 1);
      const shot = padLane(
        { x: d * 21, z: wing * 1.2 },
        { vx: d * 24, vz: -wing * 3 },
        keeper,
        d,
      );
      assert(shot.x * d > 22 && shot.x * d < 24 && shot.z * wing > 1.3);
    }
});

test("one low penalty killer boxes out, another covers the diagonal while the top stays high", () => {
  for (const d of [1, -1])
    for (const wing of [1, -1]) {
      const { c, stations } = unit(d, wing);
      const coverage = new SlotCoverage();
      const read = coverage.plan(c);
      assert.deepEqual(read, {
        phase: "screen",
        finisher: "screen",
        marker: "frontD",
        farPost: "backD",
      });
      assert(coverage.screening(0) === "screen" && !coverage.screening(1));
      for (const id of ["top", "press", "high", "wall", "bumper"])
        assert.deepEqual(c.spots.get(id), stations().get(id));
      const front = c.spots.get("frontD")!,
        far = c.spots.get("backD")!;
      assert(d * front.x > 22.65 && d * front.x < 24.75 && wing * front.z > 0);
      assert(wing * far.z < 0 && d * far.x > 20);
      const target = { x: d * 21.4, z: -wing * 3.1 };
      const spots = stations();
      spots.set("weak", target);
      coverage.plan({
        ...c,
        spots,
        mode: "pass",
        owner: undefined,
        receiver: "weak",
      });
      assert.equal(
        spots.get("weak"),
        target,
        "do not drag the receiver away from a real pass",
      );
      coverage.reset();
      assert.equal(coverage.screening(0), undefined);
    }
});

test("three-man kill keeps the high outlet covered and a requested matchup takes precedence", () => {
  for (const d of [1, -1]) {
    const { c, players, stations } = unit(d, 1);
    const coverage = new SlotCoverage();
    const read = coverage.plan({
      ...c,
      players: players.filter((b) => b.id !== "backD"),
    });
    assert(read?.marker && !read.farPost);
    assert.deepEqual(c.spots.get("top"), stations().get("top"));
    const orders = stations();
    coverage.plan({ ...c, markPlayer: "weak", spots: orders });
    for (const id of ["top", "press", "frontD", "backD"])
      assert.deepEqual(orders.get(id), stations().get(id));
  }
});

test("seam winger brakes when covered, screen peels off before a central rush", () => {
  for (const d of [1, -1])
    for (const wing of [1, -1]) {
      const screen = { x: d * 23, z: wing * 0.5 },
        lane = { x: d * 18.2, z: -wing * 8 };
      const wide = { x: d * 21, z: wing * 7.5 };
      const open = weakSideCut(lane, screen, wide, d, wing, [], false, false);
      const cut = weakSideCut(
        lane,
        screen,
        wide,
        d,
        wing,
        [skater("D", d * 21.7, -wing * 2.15, 1)],
        false,
        false,
      );
      assert(
        open.x * d > 23 && cut.x * d < 20 && Math.abs(open.z) < Math.abs(cut.z),
      );
      assert.deepEqual(
        weakSideCut(
          lane,
          screen,
          { x: d * 13, z: wing * 8 },
          d,
          wing,
          [],
          false,
          false,
        ),
        lane,
      );
      const carrier = skater("F", d * 19, wing * 0.4, 0, d * 8.2);
      const off = leaveShootingLane(screen, carrier, d, wing);
      assert(off.z * wing < -3 && off.x * d < 23);
      const keeper = skater("G", d * 24.8, 0, 1);
      const guard = lowShoulder(
        skater("F", d * 24, 0.3),
        keeper,
        wide,
        d,
        wing,
        false,
      );
      assert(Math.hypot(guard.x - keeper.x, guard.z - keeper.z) >= 0.95);
    }
});

test("the two assigned retrievers keep their routes through a live rebound", () => {
  for (const d of [1, -1])
    for (const wing of [1, -1]) {
      const { c, stations } = unit(d, wing);
      const read = new SlotCoverage();
      read.plan(c);
      const spots = stations(),
        puck = { x: d * 23, z: -wing * 1.7 };
      const race = read.plan({
        ...c,
        mode: "rebound",
        puck,
        spots,
        owner: undefined,
        pressers: [],
        flight: { shooter: "G", vx: -d * 4, vz: -wing * 6 },
        retrievers: ["weak", "backD"],
      });
      assert.equal(race?.phase, "rebound");
      assert.equal(race?.finisher, "weak");
      assert.equal(race?.marker, "backD");
      assert.notEqual(race?.farPost, race?.marker);
      assert.deepEqual(
        c.players.filter((p) => read.pursuing(p.id)).map((p) => p.id),
        ["weak", "backD"],
      );
      for (const id of ["weak", "backD"])
        assert.deepEqual(spots.get(id), stations().get(id));
      read.plan({ ...c, spots: stations() });
      assert(!c.players.some((b) => read.pursuing(b.id)));
    }
});

test("stopping play or losing possession clears a net-front assignment", () => {
  const game = newGame("TOR", 260027);
  const match = new SpatialMatch(
    game.teams[0],
    game.teams[1],
    game.seed,
    false,
    { presentation: true },
  );
  const setup = match as unknown as {
    positions: (owner: SkaterBody, puck: SkaterBody) => void;
    stopPlay: (
      kind: "save",
      side: number,
      actor: string,
      dot: { x: number; z: number },
    ) => void;
  };
  const attacker = match.frame.bodies.find((b) => b.side === 0 && !b.goalie)!;
  const guard = match.frame.bodies.find((b) => b.side === 1 && !b.goalie)!;
  const keeper = match.frame.bodies.find((b) => b.side === 1 && b.goalie)!;
  const face = {
    phase: "shot" as const,
    finisher: attacker.id,
    marker: guard.id,
  };
  match.frame.slotRead = face;
  Object.assign(guard, { x: 22, z: 3 });
  setup.positions(guard, guard);
  assert.equal(match.frame.slotRead, undefined);
  match.frame.slotRead = face;
  setup.stopPlay("save", keeper.side, keeper.id, { x: 20, z: 6 });
  assert.equal(match.frame.slotRead, undefined);
});

test("a tip beats a later block, but not a defender who got there first or a full goal", () => {
  for (const d of [1, -1]) {
    const point = (x: number, z = 0) => ({ x: d * x, y: 0.1, z });
    const tipper = skater("F", d * 23.45, 0.8);
    const guard = skater("D", d * 24.4, 0, 1);
    const flight = { shooter: "Q", side: 0, tipTarget: "F" };
    const blade = (b: SkaterBody) =>
      b === tipper ? point(23.45) : point(24.4, 1.8);
    const players = [guard, tipper];
    const touches = () =>
      shotContacts(
        point(22),
        point(25.3),
        flight,
        players,
        players,
        players.map(blade),
        blade,
      );
    assert.deepEqual(
      touches().map((t) => t.kind),
      ["tip", "body"],
    );
    guard.x = d * 22.65;
    assert.deepEqual(
      touches().map((t) => t.kind),
      ["body", "tip"],
    );
    guard.x = d * 26.49;
    assert.deepEqual(
      shotContacts(
        point(25.3),
        point(26.9),
        flight,
        [guard],
        [guard],
        [blade(guard)],
        blade,
      ),
      [],
    );
  }
});

function creaseGame() {
  const game = newGame("TOR", 260027);
  const match = new SpatialMatch(game.teams[0], game.teams[1], 91, false, {
    presentation: true,
  });
  const state = match as unknown as {
    owner: string;
    pendingPass?: unknown;
    flight: Record<string, unknown>;
    skate: () => void;
    rng: { next: () => number };
    blade: (b: SkaterBody) => { x: number; z: number };
    touches: string[];
    reboundUntil: number;
    decision: number;
    takePuck: (b: SkaterBody) => void;
  };
  const bodies = match.frame.bodies;
  const [shooter, tipper] = bodies.filter((b) => b.side === 0 && !b.goalie);
  const guard = bodies.find((b) => b.side === 1 && !b.goalie)!;
  const goalie = bodies.find((b) => b.side === 1 && b.goalie)!;
  bodies.forEach((b, i) => Object.assign(b, { x: i - 6, z: 7, vx: 0, vz: 0 }));
  Object.assign(goalie, { x: 25.6, z: 0 });
  Object.assign(shooter, { x: 19, z: 0 });
  state.owner = "";
  state.pendingPass = undefined;
  state.skate = () => {};
  state.touches = [shooter.id];
  state.flight = {
    shot: true,
    side: 0,
    shooter: shooter.id,
    vx: 31,
    vz: 0,
    vy: 0,
    remaining: 1,
  };
  return { state, match, shooter, tipper, guard };
}

test("a defender on the discarded path cannot erase the earlier blade redirect", () => {
  const { match, state, tipper, guard } = creaseGame();
  Object.assign(tipper, { x: 23.45, z: 0.88 });
  Object.assign(guard, { x: 24.41, z: 0 });
  state.flight.tipTarget = tipper.id;
  state.rng.next = () => 0.94;
  state.blade = (b) => ({ x: b.x, z: b === tipper ? 0 : b.z + 1.6 });
  Object.assign(match.frame.puck, { x: 22.5, y: 0.09, z: 0 });
  match.step();
  assert(match.frame.cues.some((c) => c.kind === "tip" && c.id === tipper.id));
  assert(!match.frame.cues.some((c) => c.kind === "block"));
  assert(match.frame.puck.z > 0.32);
});

test("a rebound preserves the shooter for the assist until actual defensive possession", () => {
  const { match, state, tipper, shooter, guard } = creaseGame();
  const dice = [0.99, 0];
  state.rng.next = () => dice.shift() ?? 0.65;
  Object.assign(match.frame.puck, { x: 25.55, y: 0.22, z: 0.11 });
  match.step();
  assert(match.frame.cues.some((c) => c.saveOutcome === "rebound"));
  assert.deepEqual(state.touches, [shooter.id]);
  Object.assign(tipper, { x: 23, z: 0.4 });
  state.takePuck(tipper);
  assert.deepEqual(state.touches, [shooter.id, tipper.id]);
  assert(state.decision - match.time < 0.25);
  Object.assign(guard, { x: 22, z: 1.55 });
  state.takePuck(guard);
  assert.deepEqual(state.touches, [guard.id]);
  assert.equal(state.reboundUntil, -1);
});
