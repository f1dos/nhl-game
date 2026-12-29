import test from "node:test";
import assert from "node:assert/strict";
import { newGame } from "../src/engine/database";
import { ageOnDate, syncPlayerAges } from "../src/engine/playerAge";
import { advanceDay, ensureManagementState } from "../src/engine/management";
import { eligibleDOB, youthAction } from "../src/engine/academy";
import { ensureDraft } from "../src/engine/draft";
import { validateSave } from "../src/engine/saves";
import { nextSeason } from "../src/engine/season";

test("age changes on the birthday, including New Year and leap birthdays", () => {
  const leap = { age: 99, birthDate: "2008-02-29" };
  assert.equal(ageOnDate(leap, "2024-02-28"), 15);
  assert.equal(ageOnDate(leap, "2024-02-29"), 16);
  assert.equal(ageOnDate(leap, "2027-02-28"), 18);
  assert.equal(ageOnDate(leap, "2027-03-01"), 19);
  assert.equal(
    ageOnDate({ age: 17, birthDate: "2009-01-01" }, "2027-01-01"),
    18,
  );
  assert.equal(ageOnDate({ age: 34 }, "2027-01-01"), 34);
});

test("HV71 signing turns 18 on February 3, including in an old save and after rollover", () => {
  const g = newGame("HV7", 787815, "en");
  ensureManagementState(g);
  const t = g.teams.find((x) => x.id === g.user)!;
  const kid = t.school!.players.find((p) => p.id === "school-HV7-2009-6")!;
  assert.equal(kid.birthDate, "2009-02-03");
  assert.equal(kid.age, 17);
  youthAction(g, kid.id, "contract");
  const signed = t.farm!.find((p) => p.id === kid.id)!;
  const mate = t.school!.players.find((p) => p.level === 18)!;
  mate.birthDate = kid.birthDate;
  g.calendar!.date = "2027-02-02";
  syncPlayerAges(g);
  assert.equal(signed.age, 17);
  advanceDay(g);
  assert.equal(g.calendar!.date, "2027-02-03");
  const current = g.teams.find((x) => x.id === g.user)!;
  const onRoster = current.farm!.find((p) => p.id === kid.id)!;
  const inSchool = current.school!.players.find((p) => p.id === mate.id)!;
  assert.equal(onRoster.age, 18);
  assert.equal(inSchool.age, 18);
  assert.equal(inSchool.level, 18);
  onRoster.age = 17;
  const saved = validateSave(JSON.parse(JSON.stringify(g)));
  const signedPlayer = () =>
    saved.teams
      .flatMap((t) => t.players.concat(t.farm ?? []))
      .find((p) => p.id === kid.id)!;
  assert.equal(signedPlayer().age, 18);
  saved.phase = "offseason";
  nextSeason(saved);
  assert.equal(signedPlayer().age, 18);
  assert.equal(
    saved.teams
      .find((x) => x.id === t.id)!
      .school!.players.find((p) => p.id === mate.id)!.level,
    20,
  );
});

test("NHL roster and prospect pools share the calendar, not the draft eligibility date", () => {
  const g = newGame("TOR", 910, "en");
  ensureManagementState(g);
  const draft = ensureDraft(g);
  const t = g.teams[0];
  const cohort = [
    t.players[0],
    t.farm![0],
    g.freeAgents![0],
    g.juniorPlayers![0],
    g.internationalMarket![0].player,
    draft.prospects[0].player,
  ];
  for (const p of cohort) p.birthDate = "2009-09-15";
  syncPlayerAges(g, "2027-06-30");
  assert.ok(cohort.every((p) => p.age === 17));
  assert.ok(eligibleDOB("2009-09-15", 2027));
  assert.ok(!eligibleDOB("2009-09-16", 2027));
  syncPlayerAges(g, "2027-09-15");
  syncPlayerAges(g, "2027-09-15");
  assert.ok(cohort.every((p) => p.age === 18));
});
