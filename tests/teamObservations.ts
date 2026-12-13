import { strict as assert } from "node:assert";
import { newGame } from "../src/engine/database";
import { SpatialMatch } from "../src/engine/spatialMatch";
import { RINK, type Dot } from "../src/engine/rink";
import { netDepth, GOAL_HALF_WIDTH, PUCK_RADIUS, POST_RADIUS, GOAL_HEIGHT } from "../src/engine/goalGeometry";
import { closestOnPath } from "../src/engine/goalGeometry";

// Optional long-run probe: node --import tsx tests/teamObservations.ts 12 2
// Read only public frames. A direct pass requires the intended receiver
// to take possession at first contact (a deflection or bounce doesn't count).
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
const total = {
  games,
  rate,
  goals: 0,
  sog: 0,
  passes: 0,
  complete: 0,
  intercept: 0,
  chains: 0,
  longest: 0,
  draws: 0,
  drawComplete: 0,
  live: 0,
  looseFar: 0,
  swarm: 0,
  clash: 0,
  stalls: 0,
  inNetLive: 0,
  inNetSegments: 0,
  controlled: 0,
  short: 0,
  exit: 0,
  noShort: 0,
  offside: 0,
  trapped: 0,
};
const gap = (a: Dot, b: Dot) => Math.hypot(a.x - b.x, a.z - b.z);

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
  let inside = false,
    to = "",
    team = -1,
    chain = 0,
    stopped = false,
    clean = false,
    previous = "",
    live = 0;
  let anchor: Dot | undefined,
    start = 0;
  while (!match.done) {
    if (match.intermission) match.resume();
    match.step();
    const f = match.frame,
      players = f.bodies,
      p = f.puck,
      owner = players.find((b) => b.id === f.carrierId);
    if (f.stoppage || match.intermission || match.done) {
      if (!stopped) {
        if (f.stoppage?.kind === "offside") total.offside++;
        if (f.stoppage?.kind === "trapped") total.trapped++;
      }
      inside = false;
      stopped = true;
      anchor = undefined;
      to = "";
      previous = "";
      chain = 0;
      continue;
    }
    stopped = false;
    live++;
    total.live++;
    assert(live < 50000, "simulation did not finish");
    const inNet =
      Math.abs(p.x) > RINK.goalLine + PUCK_RADIUS &&
      Math.abs(p.z) < GOAL_HALF_WIDTH - PUCK_RADIUS - POST_RADIUS &&
      p.y < GOAL_HEIGHT - POST_RADIUS &&
      Math.abs(p.x) < RINK.goalLine + netDepth(p.y, p.z) - 0.02;
    if (inNet) {
      total.inNetLive++;
      if (!inside) total.inNetSegments++;
    }
    inside = inNet;
    if (!anchor || gap(p, anchor) > 1.5) {
      anchor = { x: p.x, z: p.z };
      start = live;
    }
    if (live - start === 60) total.stalls++;
    if (f.passTarget && !to) {
      const target = players.find((b) => b.id === f.passTarget);
      assert(target, "pass sent to a player no longer on ice");
      total.passes++;
      to = target.id;
      if (team !== target.side) chain = 0;
      team = target.side;
      clean = f.cues.some(
        (c) => c.kind === "faceoff" && c.id === previous && match.time - c.time < 0.31 * rate,
      );
      if (clean) total.draws++;
    }
    if (!f.passTarget && to) {
      if (owner?.id === to) {
        total.complete++;
        if (clean) total.drawComplete++;
        if (++chain === 3) total.chains++;
        total.longest = Math.max(total.longest, chain);
      } else {
        chain = 0;
        if (owner && owner.side !== team) total.intercept++;
      }
      to = "";
    } else if (!to && (!owner || owner.id !== previous)) chain = 0;
    previous = owner?.id ?? "";
    const active = players.filter((b) => !b.goalie);
    if (active.filter((b) => gap(b, p) < 2.7).length >= 4) total.swarm++;
    if (active.some((b, i) => active.some((o, j) => j > i && o.side === b.side && gap(b, o) < 1.15)))
      total.clash++;
    if (!owner && !f.passTarget && active.every((b) => gap(b, p) > 3.5)) total.looseFar++;
    if (!owner || owner.goalie || active.length !== 10 || f.penaltyBox.length) continue;
    const d = (owner.side === 0 ? 1 : -1) * (match.time >= 1200 && match.time < 2400 ? -1 : 1);
    total.controlled++;
    const def = active.filter((b) => b.side !== owner.side);
    const open = active.some(
      (a) =>
        a.side === owner.side &&
        a !== owner &&
        gap(a, p) > 2 &&
        gap(a, p) < 9 &&
        def.every((b) => closestOnPath(p, a, b).gap > 1 && gap(b, a) > 1.85),
    );
    if (open) total.short++;
    if (p.x * d < -12) {
      total.exit++;
      if (!open) total.noShort++;
    }
  }
  for (const s of [0, 1]) {
    total.goals += match.result.goals[s];
    total.sog += match.result.shots[s];
  }
}
console.log(total);
