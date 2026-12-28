import { test } from "node:test";
import assert from "node:assert/strict";
import { openingRatings, revisionFiveRatings, revisionSixRatings, revisionSevenRatings, revisionEightRatings, revisionNineRatings, revisionTenRatings, rosterUpdate } from "../src/data/opening-ratings";
import { applyOpeningRatings, newGame } from "../src/engine/database";
import { allPlayers, scoutedPotentialFor, stableHash } from "../src/engine/potential";
import { advance } from "../src/engine/season";
import { overall, setPlayerOverall } from "../src/engine/ratings";
import { trainTeam } from "../src/engine/training";
import { validateSave } from "../src/engine/saves";

test("opening roster adjustments reach real players and survive a save round trip", () => {
  assert.equal(Object.keys(openingRatings).length, 445);
  for (const seed of [1, 17, 260027]) {
    const game = validateSave(JSON.parse(JSON.stringify(newGame("NYR", seed))));
    const players = allPlayers(game);
    for (const [id, entry] of Object.entries(openingRatings)) {
      const matches = players.filter((p) => p.externalId === Number(id));
      assert.equal(matches.length, 1, id);
      const p = matches[0];
      if (entry.overall !== undefined)
        assert.equal(p.ovr, entry.overall, p.name);
      assert.equal(overall(p.pos, p.attributes, p.archetype), p.ovr, p.name);
      if (revisionTenRatings[Number(id)]?.potential || revisionNineRatings[Number(id)]?.potential || revisionEightRatings[Number(id)]?.potential || revisionSevenRatings[Number(id)]?.potential || revisionSixRatings[Number(id)]?.potential || revisionFiveRatings[Number(id)]?.potential || rosterUpdate[Number(id)]?.potential) {
        const { low, high } = scoutedPotentialFor(game, p);
        assert.deepEqual([low, high], entry.potential, p.name);
      }
      if (entry.potential) {
        assert(
          p.potential >= entry.potential[0] &&
            p.potential <= entry.potential[1],
          p.name,
        );
      }
    }
  }
});

test("Shesterkin receives the stored recovery outcome once", () => {
  for (const target of [87, 88]) {
    let seed = 1;
    while (
      (stableHash(seed + ":8478048:opening") % 20 === 0 ? 87 : 88) !== target
    )
      seed++;
    const game = validateSave(JSON.parse(JSON.stringify(newGame("NYR", seed))));
    const team = game.teams.find((t) => t.id === "NYR")!;
    const p = team.players.find((p) => p.externalId === 8478048)!;
    assert(p.injury > 0);
    while (p.injury > 0) {
      assert.equal(p.ovr, 89);
      trainTeam(team);
    }
    assert.equal(p.ovr, target);
    assert.equal(p.openingInjuryResolved, true);
    p.injury = 1;
    p.attributes = Object.fromEntries(
      Object.keys(p.attributes).map((key) => [key, 85]),
    );
    p.ovr = 85;
    trainTeam(team);
    assert.equal(p.ovr, 85);
  }
});

test("Bobrovsky ages in stages on the regular season calendar", () => {
  const outcomes = new Set<number>();
  for (const seed of [1, 2]) {
    const game = newGame("FLA", seed);
    const p = allPlayers(game).find((p) => p.externalId === 8475683)!;
    assert.equal(p.ovr, 75);
    for (const round of [31, 67]) {
      game.round = round;
      advance(game);
      assert.equal(p.ovr, round === 31 ? 74 : p.openingAgeingTarget);
    }
    outcomes.add(p.ovr);
  }
  assert.deepEqual(outcomes, new Set([73, 74]));
});

test("the database revision updates an existing opening-season save exactly once", () => {
  const game = newGame("BOS", 19);
  delete game.openingRatingsRevision;
  const byId = (id: number) => allPlayers(game).find(p => p.externalId === id)!;
  const kulikov = byId(8475179);
  kulikov.ovr = 85;
  const fowler = byId(8484170);
  setPlayerOverall(fowler, 84);
  fowler.potential = 96;
  const imported = validateSave(game);
  assert.equal(imported.openingRatingsRevision, 15);
  assert.equal(kulikov.ovr, 76);
  assert.equal(fowler.ovr, 84);
  assert(fowler.potential >= 87 && fowler.potential <= 93);
  setPlayerOverall(kulikov, 79);
  const reloaded = validateSave(JSON.parse(JSON.stringify(imported)));
  assert.equal(allPlayers(reloaded).find(p => p.externalId === 8475179)?.ovr, 79);
});

test("Larkin starts at 88 and the revision preserves season progress on reload", () => {
  const game = newGame("MTL", 19);
  const player = game.teams.find(t=>t.id==="MTL")!.players.find(p=>p.externalId===8477946)!;
  assert.equal(player.ovr, 88);
  game.openingRatingsRevision = 10;
  player.seasonOpeningOverall = 86;
  setPlayerOverall(player, 87);
  validateSave(game);
  assert.equal(player.ovr, 89);
  assert.equal(player.seasonOpeningOverall, 88);
  validateSave(game);
  assert.equal(player.ovr, 89);
});

test("Calgary rating corrections preserve progress and apply only once", () => {
  const game = newGame("CGY", 19);
  const players = allPlayers(game);
  const changes = [
    [8484860, 74, 75, 2],
    [8483495, 77, 78, -1],
    [8481068, 69, 71, 0],
    [8480860, 71, 73, 0],
    [8481692, 79, 79, 0],
  ];
  game.openingRatingsRevision = 11;
  for (const [id, oldRating, newRating, progress] of changes) {
    const player = players.find(p => p.externalId === id)!;
    assert.equal(player.ovr, newRating);
    player.seasonOpeningOverall = oldRating;
    setPlayerOverall(player, oldRating + progress);
  }
  for (let load = 0; load < 2; load++) {
    validateSave(game);
    for (const [id, , newRating, progress] of changes) {
      const player = players.find(p => p.externalId === id)!;
      assert.equal(player.seasonOpeningOverall, newRating);
      assert.equal(player.ovr, newRating + progress);
    }
  }
});

test("Hughes, Makar and MacKinnon keep their season progress across the 2026 roster update", () => {
  const game = newGame("COL", 272727, "en");
  const changes = [
    [8480800, 93, 92, 1],
    [8480069, 91, 92, -1],
    [8477492, 93, 94, 2],
  ];
  const byId = (id: number) => allPlayers(game).find(p => p.externalId === id)!;
  const beforeReapply = changes.map(([id]) => ({ ...byId(id).attributes }));
  applyOpeningRatings(game, 272727);
  assert.deepEqual(changes.map(([id]) => byId(id).attributes), beforeReapply);
  game.openingRatingsRevision = 14;
  for (const [id, before, after, progress] of changes) {
    const p = byId(id);
    assert.equal(p.ovr, after);
    p.seasonOpeningOverall = p.trainingStartOverall = before;
    setPlayerOverall(p, before + progress);
  }
  const unchanged = changes.map(([id]) => {
    const { acceleration, leadership, reflexes } = byId(id).attributes;
    return { id, acceleration, leadership, reflexes };
  });
  const mackinnon = byId(8477492);
  mackinnon.formAdjustment = 2;
  mackinnon.potentialBeforeForm = 93;
  mackinnon.potential = 95;
  const other = byId(8475760);
  setPlayerOverall(other, 69);
  for (let load = 0; load < 2; load++) {
    validateSave(game);
    assert.equal(game.openingRatingsRevision, 15);
    assert.equal(other.ovr, 69);
    assert.equal(mackinnon.potentialBeforeForm, 94);
    for (const { id, ...expected } of unchanged) {
      const { acceleration, leadership, reflexes } = byId(id).attributes;
      assert.deepEqual({ acceleration, leadership, reflexes }, expected);
    }
    for (const [id, , after, progress] of changes) {
      const p = byId(id);
      assert.equal(p.seasonOpeningOverall, after);
      assert.equal(p.trainingStartOverall, after);
      assert.equal(p.ovr, after + progress);
      assert.equal(overall(p.pos, p.attributes, p.archetype), p.ovr);
      assert.ok(p.potential >= p.ovr);
    }
  }
});
