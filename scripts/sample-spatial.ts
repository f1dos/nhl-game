import { newGame } from "../src/engine/database";
import { SpatialMatch } from "../src/engine/spatialMatch";

// tsx scripts/sample-spatial.ts <games per clock rate> <first seed>
const games = Number(process.argv[2] ?? 128);
const firstSeed = Number(process.argv[3] ?? 90500);
if (!Number.isSafeInteger(games) || games < 2 || !Number.isSafeInteger(firstSeed)) {
  throw new Error("Expected at least two games per rate and an integer first seed");
}
const {teams} = newGame();
for (const clockRate of [1, 2] as const) {
  let goals = 0, shots = 0, squares = 0, shootouts = 0, ppGoals = 0, opportunities = 0;
  for (let i = 0; i < games; i++) {
    const home = (i * 7) % teams.length;
    const away = (home + 1 + (i + Math.floor(i / teams.length)) % (teams.length - 1)) % teams.length;
    const broadcast = clockRate === 2;
    const m = new SpatialMatch(teams[home], teams[away], firstSeed+i, false, {
      clockRate, presentation:broadcast, openingDraw:broadcast,
    });
    while (!m.done) { m.resume(); m.step(); }
    const score = m.result.goals[0] + m.result.goals[1];
    goals += score;
    squares += score * score;
    shots += m.result.shots[0] + m.result.shots[1];
    ppGoals += m.result.pp[0] + m.result.pp[1];
    opportunities += m.result.ppo[0] + m.result.ppo[1];
    if (m.result.so) shootouts++;
  }
  const mean = goals / games;
  console.log(JSON.stringify({clockRate, games, firstSeed, goals, shots, shootouts, ppGoals, opportunities, mean,
    shotsPerGame:shots/games, margin95:1.96*Math.sqrt((squares-games*mean*mean)/(games-1)/games)}));
}
