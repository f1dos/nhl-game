import { strict as assert } from "node:assert";
import { newGame } from "../src/engine/database";
import { SpatialMatch } from "../src/engine/spatialMatch";
import { RINK, type Dot } from "../src/engine/rink";
import {
  closestOnPath,
  netDepth,
  GOAL_HALF_WIDTH,
  PUCK_RADIUS,
  POST_RADIUS,
  GOAL_HEIGHT,
} from "../src/engine/goalGeometry";

// Optional multi-game probe of actual skater positions, not AI targets.
// Run: node --import tsx tests/netFrontObservations.ts 12 2
const pairs = [
  "TOR MTL",
  "EDM COL",
  "NYR CAR",
  "WPG MIN",
  "PIT NYI",
  "DAL NSH",
  "FLA TBL",
  "BUF BOS",
  "WSH NJD",
  "CHI SJS",
  "DET VGK",
  "VAN ANA",
];
const games = Number(process.argv[2] ?? 3);
const rate = Number(process.argv[3] ?? 2) as 1 | 2;
assert(Number.isInteger(games) && games > 0 && [1, 2].includes(rate));
const group = () => ({
  control: 0,
  settled: 0,
  front: 0,
  boxed: 0,
  far: 0,
  marked: 0,
  sight: 0,
  reads: 0,
  openFar: 0,
  windows: 0,
  attempts: 0,
  screened: 0,
  tip: 0,
  close: 0,
  block: 0,
  cross: 0,
  received: 0,
  openReceipts: 0,
  fastShots: 0,
  spills: 0,
  defenceFirst: 0,
  retained: 0,
  clean: 0,
  slotFree: 0,
  delayTicks: 0,
  repeat: 0,
  saved: 0,
  goals: 0,
});
const ev = group(),
  pp = group(),
  sh = group();
const all = {
  games,
  rate,
  goals: 0,
  sog: 0,
  xg: 0,
  ppo: 0,
  ppg: 0,
  live: 0,
  stalls: 0,
  inNet: 0,
  swarm: 0,
  slotSwarm: 0,
  overload: 0,
  contacts: 0,
  sequences: 0,
  swaps: 0,
};
const gap = (a: Dot, b: Dot) => Math.hypot(a.x - b.x, a.z - b.z);
const net = RINK.goalLine;
for (let i = 0; i < games; i++) {
  const [home, away] = pairs[i % pairs.length].split(" ");
  const game = newGame(home, 260027 + 7919 * i);
  const match = new SpatialMatch(
    game.teams.find((t) => t.id === home)!,
    game.teams.find((t) => t.id === away)!,
    game.seed,
    false,
    { presentation: true, openingDraw: true, clockRate: rate },
  );
  let seq = 0,
    live = 0,
    previous = -1,
    pressure = 0,
    anchor: Dot | undefined,
    start = 0,
    last = "";
  let windowId = "",
    windowTick = -1,
    duration = 0;
  let spill:
    | {
        side: number;
        tick: number;
        g: typeof ev;
        kept?: number;
        fired?: boolean;
      }
    | undefined;
  let diagonal: { g: typeof ev; to: string } | undefined;
  let chance: { g: typeof ev; skater: string; receipt: number } | undefined;
  while (!match.done) {
    if (match.intermission) match.resume();
    match.step();
    const f = match.frame,
      players = f.bodies,
      p = f.puck,
      owner = players.find((b) => b.id === f.carrierId);
    const strength = players.reduce(
      (n, b) => n + (b.goalie ? 0 : b.side === 0 ? 1 : -1),
      0,
    );
    const groupFor = (side: number) =>
      !strength ? ev : strength > 0 === (side === 0) ? pp : sh;
    if (spill && live - spill.tick > 25) spill = undefined;
    for (const cue of f.cues) {
      if (cue.seq <= seq) continue;
      seq = cue.seq;
      const body = players.find((b) => b.id === cue.id);
      if (!body) continue;
      const side = body.side;
      if (
        chance &&
        (live + 1 - chance.receipt > 3 ||
          cue.kind === "pass" ||
          (cue.kind === "receive" && cue.id !== chance.skater))
      )
        chance = undefined;
      if (cue.kind === "tip") groupFor(side).tip++;
      if (cue.kind === "block") groupFor(1 - side).block++;
      if (cue.kind === "shot") {
        const g = groupFor(side);
        g.attempts++;
        if (chance?.skater === cue.id) {
          chance.g.fastShots++;
          chance = undefined;
        }
        if (cue.screened) g.screened++;
        if (Math.hypot(net - Math.abs(p.x), p.z) < 6) g.close++;
        if (spill && spill.side === side && !spill.fired) {
          spill.fired = true;
          spill.g.repeat++;
          if (spill.kept !== undefined)
            spill.g.delayTicks += live + 1 - spill.kept;
        }
      }
      if (spill?.fired && cue.kind === "goal") spill.g.goals++;
      if (cue.kind === "save") {
        if (spill?.fired) spill.g.saved++;
        if (cue.saveOutcome === "rebound") {
          const g = groupFor(1 - side);
          g.spills++;
          spill = { side: 1 - side, tick: live, g };
        }
      }
    }
    if (f.stoppage || match.intermission || match.done) {
      assert.equal(f.slotRead, undefined);
      pressure = 0;
      previous = -1;
      anchor = undefined;
      spill = undefined;
      last = "";
      diagonal = undefined;
      chance = undefined;
      duration = 0;
      continue;
    }
    live++;
    all.live++;
    assert(live < 50000, "simulation did not finish");
    if (
      Math.abs(p.x) > net + PUCK_RADIUS &&
      Math.abs(p.z) < GOAL_HALF_WIDTH - PUCK_RADIUS - POST_RADIUS &&
      p.y < GOAL_HEIGHT - POST_RADIUS &&
      Math.abs(p.x) < net + netDepth(p.y, p.z) - 0.02
    )
      all.inNet++;
    if (!anchor || gap(p, anchor) > 1.5) {
      anchor = { x: p.x, z: p.z };
      start = live;
    }
    if (live - start === 60) all.stalls++;
    const near = players.filter((b) => !b.goalie && gap(p, b) < 2.7);
    if (near.length >= 4) {
      all.swarm++;
      if (Math.abs(p.x) > 19 && Math.abs(p.z) < 4.5) all.slotSwarm++;
      const a = near.filter((b) => b.side === 0).length;
      if (a > 2 || near.length - a > 2) all.overload++;
    }
    if (f.slotRead) {
      const r = f.slotRead;
      const ids = [r.finisher, r.marker, r.farPost].filter((id) => id);
      assert(ids.length && ids.length === new Set(ids).size);
      const attack =
        Math.sign(p.x) === (match.time >= 1200 && match.time < 2400 ? -1 : 1)
          ? 0
          : 1;
      groupFor(attack).reads++;
      for (const id of ids) {
        const skater = players.find((b) => b.id === id);
        assert(skater && !skater.goalie);
        assert.equal(skater.side, id === r.finisher ? attack : 1 - attack);
      }
      if (owner) assert.equal(owner.side, attack);
    }
    if (owner && chance && owner.id !== chance.skater) chance = undefined;
    if (!f.passTarget) {
      if (diagonal && diagonal.to === owner?.id) {
        diagonal.g.received++;
        if (
          !players.some(
            (b) => b.side !== owner.side && !b.goalie && gap(owner, b) < 1.9,
          )
        )
          diagonal.g.openReceipts++;
        // A quick shot is the receiver's own release within 0.3 s,
        // without a subsequent pass or another player's control.
        chance = { g: diagonal.g, skater: owner.id, receipt: live };
      }
      diagonal = undefined;
    } else if (!diagonal) {
      const rec = players.find((b) => b.id === f.passTarget);
      if (
        rec &&
        Math.abs(rec.x) > 19.5 &&
        Math.abs(rec.x) < 25 &&
        Math.abs(rec.z) < 5.4 &&
        p.z * rec.z < 0 &&
        Math.abs(p.z) > 4.4 &&
        p.x * Math.sign(rec.x) > 17 &&
        rec.side ===
          (Math.sign(p.x) === (match.time >= 1200 && match.time < 2400 ? -1 : 1)
            ? 0
            : 1)
      ) {
        diagonal = { g: groupFor(rec.side), to: rec.id };
        diagonal.g.cross++;
      }
    }
    if (spill && owner) {
      if (owner.side !== spill.side) {
        if (spill.kept === undefined) spill.g.defenceFirst++;
        spill = undefined;
      } else if (spill.kept === undefined) {
        spill.kept = live;
        spill.g.retained++;
        if (
          !players.some(
            (b) => !b.goalie && b.side !== owner.side && gap(b, owner) <= 2,
          )
        ) {
          spill.g.clean++;
          if (Math.hypot(net - Math.abs(owner.x), owner.z) < 6)
            spill.g.slotFree++;
        }
      }
    }
    if (f.duel?.zone === "screen") {
      const id = f.duel.inside + "-" + f.duel.outside;
      all.contacts++;
      if (!last) all.sequences++;
      else if (last !== id) all.swaps++;
      last = id;
    } else last = "";
    const side =
      owner?.side ?? players.find((b) => b.id === f.passTarget)?.side;
    const d =
      (side === 0 ? 1 : -1) *
      (match.time >= 1200 && match.time < 2400 ? -1 : 1);
    if (side === undefined) {
      pressure = 0;
      continue;
    }
    const g = groupFor(side);
    if (owner && !owner.goalie) g.control++;
    if (d * p.x < 9) {
      pressure = 0;
      continue;
    }
    if (previous !== side) pressure = 0;
    previous = side;
    pressure++;
    if (pressure < 7 || p.x * d < 11 || !owner || owner.goalie) continue;
    g.settled++;
    const off = players.filter(
      (b) => b.side === side && b !== owner && !b.goalie,
    );
    const defence = players.filter((b) => b.side !== side && !b.goalie);
    const keeper = players.find((b) => b.side !== side && b.goalie);
    const inside = off.filter(
      (b) => b.x * d > 21.5 && b.x * d < 25.1 && Math.abs(b.z) < 3.15,
    );
    if (inside.length) g.front++;
    if (
      inside.some((a) =>
        defence.some((b) => gap(a, b) < 1.9 && d * (b.x - a.x) > 0),
      )
    )
      g.boxed++;
    if (
      keeper &&
      inside.some(
        (a) =>
          (a.x - p.x) * d > 1 &&
          (keeper.x - a.x) * d > 0.3 &&
          closestOnPath(p, keeper, a).gap < 0.72,
      )
    )
      g.sight++;
    if (Math.abs(p.z) <= 4.4 || p.x * d <= 17) continue;
    const weak = off.find(
      (b) =>
        b.x * d > 19.75 &&
        b.x * d < 25.1 &&
        Math.abs(b.z) < 5.4 &&
        b.z * p.z < 0,
    );
    if (!weak) continue;
    g.far++;
    if (defence.some((b) => gap(weak, b) < 2.35 && (b.x - weak.x) * d > -0.3))
      g.marked++;
    // At least three consecutive ticks with room to take a diagonal,
    // not simply a skater on the opposite side of the rink. Check the
    // defender's glide to the pass and space to receive near the circle.
    const aim = { x: weak.x + weak.vx * 0.2, z: weak.z + weak.vz * 0.2 };
    const travel = gap(p, aim) / 14;
    const closed = players.some((b) => {
      if (b.side === side) return false;
      const { t } = closestOnPath(p, aim, b);
      const lead = Math.min(travel * t, 0.32);
      const at = { x: b.x + b.vx * lead, z: b.z + b.vz * lead };
      return (
        closestOnPath(p, aim, at).gap < (b.goalie ? 0.98 : 0.83) ||
        gap(at, aim) < 1.5
      );
    });
    if (closed) continue;
    g.openFar++;
    duration =
      windowId === weak.id && windowTick === live - 1 ? duration + 1 : 1;
    windowId = weak.id;
    windowTick = live;
    if (duration === 3) g.windows++;
  }
  for (const s of [0, 1]) {
    all.goals += match.result.goals[s];
    all.sog += match.result.shots[s];
    all.ppg += match.result.pp[s];
    all.ppo += match.result.ppo[s];
    all.xg += match.result.xg[s];
  }
}
console.log(JSON.stringify({ all, ev, pp, sh }, null, 2));
assert(!all.inNet && !all.stalls);
