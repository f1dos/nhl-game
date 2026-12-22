// node --import tsx scripts/compare-playmaking.mjs [number of fixtures] [first fixture]
// Run the actual broadcast controller without WebGL. Each game starts with
// identical, fresh rosters, not the injuries/form produced by another run.
import { newGame } from "../src/engine/database.ts";
import { simulateMatch } from "../src/engine/match.ts";
import { createClubMatch } from "../src/engine/careerMatch.ts";
import { RNG } from "../src/engine/random.ts";

const g = newGame("EDM", 12345);
const count = Number(process.argv[2] ?? 32),
  first = Number(process.argv[3] ?? 0);
const total = () => ({
  games: 0,
  shots: 0,
  goals: 0,
  assisted: 0,
  twoAssists: 0,
  empty: 0,
  pp: 0,
  ppo: 0,
});
const live = {
    ...total(),
    feeds: 0,
    receipts: 0,
    quickShots: 0,
    quickGoals: 0,
    crossShots: 0,
    crossGoals: 0,
    cornerGoals: 0,
  },
  fast = total();
function add(t, r) {
  const goals = r.events.filter((e) => e.type === "goal");
  t.games++;
  t.shots += r.shots[0] + r.shots[1];
  t.goals += goals.length;
  t.assisted += goals.filter((e) => e.assists?.length).length;
  t.twoAssists += goals.filter((e) => e.assists?.length === 2).length;
  t.pp += r.pp[0] + r.pp[1];
  t.ppo += r.ppo[0] + r.ppo[1];
  t.empty += goals.filter(
    (e) =>
      e.text === "Гол в пустые ворота" ||
      e.skaters?.[e.team === r.home ? 1 : 0]?.length === 6,
  ).length;
}
for (let i = first; i < first + count; i++) {
  const h = i % 32,
    v = (h + 11 + 2 * Math.floor(i / 32)) % 32;
  const seed = 8912 + 71 * i;
  const [a, b] = [g.teams[h], g.teams[v]];
  add(
    fast,
    simulateMatch(structuredClone(a), structuredClone(b), new RNG(seed)),
  );
  const m = createClubMatch(a, b, seed, false, false);
  let reception,
    goalShot,
    events = 0;
  while (!m.done) {
    if (m.intermission) m.resume();
    const prev = m.flight,
      pass = prev?.kind === "pass";
    m.step();
    const f = m.flight;
    if (f !== prev && f?.kind === "pass") live.feeds++;
    if (pass && prev.target === m.owner && prev.releasePoint) {
      live.receipts++;
      reception = { id: m.owner, at: m.skatingTime, z: prev.releasePoint.z };
    }
    if (f !== prev && f?.shot && f.releasePoint) {
      goalShot = undefined;
      const p = f.releasePoint;
      const goalie = m.frame.bodies.find((b) => b.goalie && b.side !== f.side);
      // A quick shot follows a controlled reception within 1.2 skating
      // seconds. A cross-slot pass travels at least four metres laterally.
      if (
        goalie &&
        reception?.id === f.shooter &&
        m.skatingTime - reception.at <= 1.20001
      ) {
        const cross =
          reception.z * p.z < 0 &&
          Math.abs(reception.z - p.z) >= 4 &&
          Math.abs(p.x) >= 17;
        live.quickShots++;
        if (cross) live.crossShots++;
        goalShot = { f, cross, keeperZ: goalie.z, releaseZ: p.z };
      }
    }
    if (!m.owner || m.owner !== reception?.id) reception = undefined;
    while (events < m.result.events.length) {
      const e = m.result.events[events++];
      if (e.type === "goal" && e.assists?.length && goalShot?.f === prev) {
        live.quickGoals++;
        if (goalShot.cross) {
          live.crossGoals++;
          // The puck crossed on the receiver's side, away from the goalie.
          const z = m.frame.puck.z;
          if (
            z * goalShot.releaseZ > 0 &&
            Math.abs(z) > 0.32 &&
            Math.abs(z - goalShot.keeperZ) > 0.55
          )
            live.cornerGoals++;
        }
      }
    }
  }
  add(live, m.result);
  if ((i - first + 1) % 4 === 0 || i === first + count - 1)
    console.log(JSON.stringify({ live, fast }));
}
