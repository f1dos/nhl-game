import { test } from "node:test";
import assert from "node:assert/strict";
import { autoLines, newGame, teamOverall } from "../src/engine/database";
import { overall, setPlayerOverall, syncGoalieRole } from "../src/engine/ratings";
import { validateSave } from "../src/engine/saves";
import { simulateMatch } from "../src/engine/match";
import { SpatialMatch } from "../src/engine/spatialMatch";
import { RNG } from "../src/engine/random";
import { recordPlayerPerformance } from "../src/engine/performance";

test("goalie rating edits and hot streaks don't boost finishing or faceoffs", () => {
  const g = newGame("TOR", 260027);
  const goalie = g.teams.flatMap(t => t.players).find(p => p.name === "Connor Hellebuyck")!;
  const skills = () => ["accuracy", "shooting", "faceoffs", "passing"].map(k => goalie.attributes[k]);
  const before = skills();
  assert.equal(goalie.ovr, 89);
  assert.ok(goalie.attributes.shooting < 65 && goalie.attributes.faceoffs < 50);
  setPlayerOverall(goalie, 95);
  assert.equal(goalie.ovr, 95);
  recordPlayerPerformance(goalie, 90);
  assert.deepEqual(skills(), before);
  assert.equal(goalie.ovr, overall("G", goalie.attributes, goalie.archetype));
});

test("old goalie profiles migrate only once, including goalies already moved to wing", () => {
  const game = newGame("TOR", 72);
  const team = game.teams.find(t => t.id === "TOR")!;
  const goalie = team.players.find(p => p.pos === "G")!;
  const { ovr, potential } = goalie;
  delete goalie.goalieRatedAt;
  goalie.attributes.shooting = goalie.attributes.accuracy = 98;
  goalie.pos = "RW";
  const load = (data: typeof game) => validateSave(JSON.parse(JSON.stringify(data)));
  const first = load(game);
  const find = (data: typeof game) => data.teams.flatMap(t => t.players).find(p => p.id === goalie.id)!;
  const winger = find(first);
  assert.ok(winger.ovr < 68 && winger.attributes.shooting < 65);
  assert.equal(winger.ovr, overall("RW", winger.attributes));
  assert.equal(winger.seasonOpeningOverall, winger.ovr);
  const again = find(load(first));
  assert.deepEqual(again.attributes, winger.attributes);
  assert.equal(again.ovr, winger.ovr);
  again.pos = "G";
  syncGoalieRole(again);
  assert.equal(again.ovr, ovr);
  assert.equal(again.potential, potential);
});

test("a lineup of top goalies is rated by its actual skater roles in both engines", () => {
  const g = newGame("TOR", 260027);
  const home = structuredClone(g.teams.find(t => t.id === "TOR")!);
  const away = g.teams.find(t => t.id === "ANA")!;
  home.players = structuredClone(g.teams.flatMap(t => t.players)
    .filter(p => p.pos === "G").sort((a, b) => b.ovr - a.ovr).slice(0, 20));
  const top = home.players[0].ovr;
  home.players.slice(2).forEach((p, i) => {
    p.pos = i >= 12 ? "D" : i % 3 === 0 ? "C" : i % 3 === 1 ? "LW" : "RW";
  });
  const unprepared = structuredClone(home.players);
  autoLines(home);
  assert.ok(teamOverall(home) < 75);
  assert.equal(home.strengthRating, teamOverall(home));
  assert.equal(home.players[0].ovr, top);
  assert.ok(home.players.slice(2).every(p => p.ovr === overall(p.pos, p.attributes) && p.ovr < 70));
  const expected = home.players.map(p => p.ovr);
  home.players = unprepared;
  const live = new SpatialMatch(home, away, 9, false);
  assert.deepEqual(live.teams[0].players.map(p => p.ovr), expected);
  assert.equal(home.players[2].ovr, top);
  simulateMatch(home, away, new RNG(9));
  assert.ok(home.players.slice(2).every(p => p.ovr < 70 && p.goalieRatedAt === p.pos));
});
