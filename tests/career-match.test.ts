import { test } from "node:test";
import assert from "node:assert/strict";
import { scheduleStarter } from "../src/engine/creaseRotation";
import { newGame } from "../src/engine/database";
import { advanceDay, ensureManagementState, fixtureDate } from "../src/engine/management";
import { nextClubFixture, upcomingClubFixtures, clubMatchTeams, createClubMatch, quickClubMatch, applyClubMatch } from "../src/engine/careerMatch";

test("club calendar resolves off days, exhibitions, league games and playoff home ice", () => {
  const g = newGame("TOR", 41);
  ensureManagementState(g);
  const first = nextClubFixture(g)!;
  assert.ok(first.date > g.calendar!.date);
  assert.equal(first.kind, "preseason");
  const agenda=upcomingClubFixtures(g,12);
  assert.equal(agenda.length,12);
  assert.deepEqual(agenda[0],first);
  assert.deepEqual(agenda.map(f=>f.date),agenda.map(f=>f.date).sort());
  assert.ok(agenda.some(f=>f.kind==="regular"));
  g.calendar!.date = first.date;
  advanceDay(g);
  assert.equal(g.last?.date, first.date);
  assert.deepEqual(g.last, g.preseasonFixtures!.find(f => f.date === first.date)!.result);
  g.calendar!.date = fixtureDate(g, 0);
  const opener = nextClubFixture(g)!;
  assert.equal(opener.kind, "regular");
  advanceDay(g);
  const stored = g.schedule.find(f => f.round === 0 && f.home === opener.home && f.away === opener.away)!.result!;
  assert.deepEqual(stored.goals, g.last!.goals);
  assert.equal(stored.date, opener.date);
  assert.deepEqual(g.clubMatchHistory!.map(m => m.date), [first.date, opener.date]);
  const archived=g.clubMatchHistory![1];
  assert.deepEqual(g.clubMatchHistory!.map(m=>m.kind),["preseason","regular"]);
  assert.equal(archived.club,"TOR");
  for(const field of ["shots","xg","pp","ppo","goals"] as const){
    assert.deepEqual(archived[field],stored[field]);
    assert.notEqual(archived[field],stored[field]);
  }
  g.phase = "playoffs";
  g.playoffRound = 0;
  g.bracket = [[{a: "TOR", b: "MTL", wins: [1, 1], games: []}]];
  g.calendar!.day = 3;
  const next = nextClubFixture(g)!;
  assert.ok(next.date > g.calendar!.date);
  assert.equal(next.home, "MTL");
  assert.equal(next.away, "TOR");
  assert.deepEqual(upcomingClubFixtures(g),[next]);
  g.bracket[0][0].winner="MTL";
  assert.deepEqual(upcomingClubFixtures(g),[]);
  g.phase="offseason";
  assert.deepEqual(upcomingClubFixtures(g),[]);
});

for (const rotate of [false, true]) test(`quick and broadcast produce the same events, shots, special teams and player stats (${rotate ? "scheduled" : "regular"} starter)`, () => {
  const g = newGame("TOR", 51);
  ensureManagementState(g);
  g.calendar!.date = fixtureDate(g, 0);
  const due = nextClubFixture(g)!;
  const club = g.teams.find(t => t.id === g.user)!;
  const starter = rotate ? club.players.find(p => p.pos === "G" && !p.injury && p.id !== club.goalie)!.id : club.goalie;
  if (rotate) scheduleStarter(g, due, starter);
  const televised = structuredClone(g);
  const [home, away] = clubMatchTeams(televised, due);
  const live = createClubMatch(home, away, g.seed, false, true);
  while (!live.done) {
    if (live.intermission) live.resume();
    live.step();
  }
  const quick = quickClubMatch(g, due);
  assert.deepEqual(quick, live.result);
  // Workload and the one-night assignment are committed when the
  // broadcast returns to the calendar, after the last frame.
  assert.deepEqual(quick, applyClubMatch(televised, live, false));
  assert.deepEqual(g.teams, televised.teams);
  assert.equal(g.seed, televised.seed);
  assert.deepEqual(g.netBookings, televised.netBookings);
  const saved = g.teams.find(t => t.id === g.user)!;
  assert.equal(saved.goalie, club.goalie);
  const log = saved.players.find(p => p.id === starter)!.goalieUse!;
  assert.equal(log.length, 1);
  assert.deepEqual(log[0], {date: due.date, start: true,
    minutes: quick.iceMinutes![starter], shots: quick.deployment!.shotsFaced![starter]});
});
