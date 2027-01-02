import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyOfficialRatingsSnapshot,
  newGame,
  teamOverall,
} from "../src/engine/database";
import { overall } from "../src/engine/ratings";
import { validateSave } from "../src/engine/saves";
import { nextSeason } from "../src/engine/season";

test("McDavid is the unique top-rated player and ratings match attributes", () => {
  const g = newGame("EDM", 260027);
  const players = g.teams.flatMap((team) => [
    ...team.players,
    ...(team.farm ?? []),
  ]);
  const mcdavid = players.find((player) => player.externalId === 8478402)!;
  assert.equal(mcdavid.name, "Connor McDavid");
  assert.equal(mcdavid.ovr, 97);
  assert.equal(mcdavid.ratingRank, 1);
  assert.equal(Math.max(...players.map((player) => player.ovr)), 97);
  assert.equal(players.filter((player) => player.ovr === 97).length, 1);
  assert.equal(
    overall(mcdavid.pos, mcdavid.attributes, mcdavid.archetype),
    mcdavid.ovr,
  );
  assert.equal(g.dataSource?.ratingModel, "nhl-stats-v2-role-and-sample");
});

test("opening power rankings use the updated active roster averages", () => {
  const g = newGame("CAR", 260027);
  const carolina = g.teams.find((team) => team.id === "CAR")!;
  const average = (team: typeof carolina) =>
    team.players.reduce((sum, player) => sum + player.ovr, 0) / team.players.length;
  const ranked = [...g.teams].sort((a, b) => average(b) - average(a) || a.id.localeCompare(b.id));
  ranked.forEach((team, index) => {
    assert.equal(team.strengthRank, index + 1);
    assert.equal(teamOverall(team), Math.round(average(team)) + 8);
  });
  assert.deepEqual(carolina.realWorldForm, {
    date: "2026-12-29", gamesPlayed:39, pointPct:0.807692,
    goalDifferential:79, lastTen:[8,2,0],
  });
  assert.equal(g.teams.reduce((n,t)=>n+t.realWorldForm!.goalDifferential,0),0);
  for(const t of g.teams)
    assert.equal(t.realWorldForm!.lastTen!.reduce((n,x)=>n+x,0),10);
});

test("goalie ratings regress tiny samples and preserve the Boston starter hierarchy", () => {
  const game = newGame("BOS", 260027);
  const boston = game.teams.find((team) => team.id === "BOS")!;
  const swayman = [...boston.players, ...(boston.farm ?? [])].find(
    (player) => player.name === "Jeremy Swayman",
  )!;
  const dipietro = [...boston.players, ...(boston.farm ?? [])].find(
    (player) => player.name === "Michael DiPietro",
  )!;
  assert(swayman.ovr >= dipietro.ovr + 4);
  assert.equal(boston.goalie, swayman.id);
});

test("version-5 careers can apply ratings without losing results or contracts", () => {
  const g = newGame("TOR", 71);
  const mcdavid = g.teams
    .flatMap((team) => [...team.players, ...(team.farm ?? [])])
    .find((player) => player.externalId === 8478402)!;
  const contract = { salary: mcdavid.salary, years: mcdavid.years };
  g.dataSource!.kind = "official-identities-demo-ratings";
  mcdavid.ovr = 70;
  mcdavid.attributes = Object.fromEntries(
    Object.keys(mcdavid.attributes).map((key) => [key, 70]),
  );
  g.teams.forEach((team) => {
    team.strengthRating = undefined;
    team.strengthRank = undefined;
  });
  applyOfficialRatingsSnapshot(g);
  assert.equal(mcdavid.ovr, 97);
  assert.deepEqual({ salary: mcdavid.salary, years: mcdavid.years }, contract);
  for (const team of g.teams)
    assert.equal(team.strengthRating, Math.round(team.players.reduce((sum, p) => sum + p.ovr, 0) / team.players.length) + 8);
  assert.equal(g.dataSource?.kind, "official-identities-modeled-ratings");
  assert(validateSave(JSON.parse(JSON.stringify(g))));
});

test("team power ratings become career-dynamic after the opening season", () => {
  const g = newGame("CAR", 144);
  const anaheim = g.teams.find((team) => team.id === "ANA")!;
  anaheim.record.gp = 82;
  anaheim.record.w = 82;
  anaheim.record.pts = 164;
  g.phase = "offseason";
  nextSeason(g);
  assert.equal(g.year, 2027);
  assert(g.teams.every((team) => !team.realWorldForm));
  assert.equal(new Set(g.teams.map((team) => team.strengthRank)).size, 32);
  assert.equal(anaheim.strengthRating, teamOverall(anaheim));
});
