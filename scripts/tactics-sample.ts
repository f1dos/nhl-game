// node --import tsx scripts/tactics-sample.ts 10 [start-pair] [deadline-ISO]
// HM27_SAMPLE=career runs the same clock, draw and whistles as a watched fixture.
// One cohort = same teams and seed with all five plans, both match engines.
import { newGame } from "../src/engine/database";
import { createClubMatch } from "../src/engine/careerMatch";
import { SpatialMatch } from "../src/engine/spatialMatch";
import { simulateMatch } from "../src/engine/match";
import type { Tactics, Result } from "../src/engine/types";
import { RNG } from "../src/engine/random";
import { strict as assert } from "node:assert";
const game = newGame("SJS", 103),
  start = Date.now();
const [size = "10", offset = "0", end, only] = process.argv.slice(2);
const scenarios: Partial<Tactics>[] = [
  {},
  { width: 86, passingRisk: 80, forecheck: "2-1-2", pace: 74 },
  { width: 20, passingRisk: 18, forecheck: "1-3-1", pace: 32 },
  { width: 86, passingRisk: 80 },
  { width: 20, passingRisk: 18 },
];
const stats = (r: Result) => {
  for (let i = 0; i < 2; i++) {
    assert.ok(r.goals[i] <= r.shots[i] + Number(r.so));
    assert.ok(Number.isFinite(r.xg[i]) && r.xg[i] >= 0);
    assert.ok(r.goals[i] >= r.pp[i]);
  }
  assert.notEqual(r.goals[0], r.goals[1]);
  return [...r.goals, ...r.shots, ...r.xg, ...r.pp, ...r.ppo];
};
const n = game.teams.length;
for (let k = Number(offset); k < Number(offset) + Number(size); k++) {
  if (end && Date.now() > Date.parse(end)) break;
  const a = game.teams[k % n],
    b = game.teams[(k + 1 + (Math.floor(k / n) % (n - 1))) % n],
    seed = 44997 + k;
  for (const [i, plan] of scenarios.entries()) {
    if (only && !only.split(",").includes(String(i))) continue;
    const h = { ...a, tactics: { ...a.tactics, ...plan } };
    const m = process.env.HM27_SAMPLE === "career"
      ? createClubMatch(h, b, seed, false, false)
      : new SpatialMatch(h, b, seed);
    let ticks = 0;
    while (!m.done) {
      m.resume();
      m.step();
      if (++ticks > 350000) throw Error("Stalled " + seed);
    }
    const fast = simulateMatch(
      structuredClone(h),
      structuredClone(b),
      new RNG(seed),
    );
    const assists = (r: Result) =>
      r.events
        .filter((e) => e.type === "goal" && e.team === h.id)
        .reduce((n, e) => n + (e.assists?.length ?? 0), 0);
    const row = [
      k * scenarios.length + i,
      a.id,
      b.id,
      ...stats(m.result),
      ...stats(fast),
      ticks,
      Date.now() - start,
      assists(m.result),
      assists(fast),
    ];
    // Keep the 27-column shot audit compatible with existing runs.
    if(process.env.HM27_SPECIAL==="1"){
      for(const result of [m.result,fast]) {
        const calls=result.events.filter(e=>e.type==="penalty");
        const majors=calls.filter(e=>e.infraction==="fighting").length;
        row.push(calls.length-majors,majors,calls.filter(e=>e.infraction==="holding").length);
      }
    }
    console.log(row.join(","));
  }
}
