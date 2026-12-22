import assert from "node:assert/strict";
import { test } from "node:test";
import { newGame } from "../src/engine/database";
import { advance, dateForRound } from "../src/engine/season";
import { simulateMatch } from "../src/engine/match";
import { RNG } from "../src/engine/random";
import { validateSave } from "../src/engine/saves";
import {
  rotationPlan,
  withRotation,
  logGoalieUse,
  gameGoalieLoad,
  finishGoalieShift,
  scheduleStarter,
  goalieWork,
} from "../src/engine/creaseRotation";
import { creationSkill, lastAssists } from "../src/engine/playmaking";
import { ensureManagementState } from "../src/engine/management";

function setup() {
  const g = newGame("TOR", 12345);
  ensureManagementState(g);
  const t = g.teams.find((t) => t.id === g.user)!;
  const a = t.players.find((p) => p.id === t.goalie)!;
  const b = t.players.find((p) => p.pos === "G" && p !== a && !p.injury)!;
  for (const p of t.players)
    if (p.pos === "G" && p !== a && p !== b) p.injury = 10;
  a.fatigue = b.fatigue = 0;
  a.ovr = 87;
  b.ovr = 80;
  const fixture = (day: number) => ({
    date: "2026-11-" + String(day).padStart(2, "0"),
    kind: "regular",
    home: t.id,
    away: "MTL",
  });
  return { g, t, a, b, fixture };
}

test("rest, relief and bookings replace the starter for one night, not the depth chart", () => {
  const { g, t, a, b, fixture } = setup();
  const next = fixture(6);
  logGoalieUse(a, {
    date: fixture(5).date,
    minutes: 8,
    shots: 4,
    start: false,
  });
  assert.equal(withRotation(g, t, next).goalie, a.id);
  logGoalieUse(a, {
    date: fixture(5).date,
    minutes: 65,
    shots: 49,
    start: true,
  });
  assert.equal(withRotation(g, t, next).goalie, b.id);
  assert.equal(rotationPlan(g, t, [next, fixture(10)])[1], a);
  assert.equal(t.goalie, a.id);
  assert.equal(t.creaseLoad, undefined);
  scheduleStarter(g, next, a.id);
  const forced = withRotation(g, t, next);
  assert.equal(forced.goalie, a.id);
  assert.ok(forced.creaseLoad![a.id] > 0.5);
  a.injury = 1;
  assert.equal(withRotation(g, t, next).goalie, b.id);
});

test("rotation uses prior workload in spread-out schedules, honours playoffs and rests tired goalies", () => {
  const { g, t, a, b, fixture } = setup();
  for (const day of [1, 4, 7, 10])
    logGoalieUse(a, {
      date: fixture(day).date,
      minutes: 60,
      shots: 30,
      start: true,
    });
  const f = fixture(13);
  assert.equal(rotationPlan(g, t, [f])[0], b);
  assert.equal(rotationPlan(g, t, [{ ...f, kind: "playoffs" }])[0], a);
  assert.equal(rotationPlan(g, t, [fixture(26)])[0], a);
  a.fatigue = 97;
  assert.equal(rotationPlan(g, t, [fixture(26)])[0], b);
  b.injury = 1;
  assert.equal(rotationPlan(g, t, [fixture(26)])[0], a);
});

test("calendar simulation records both workloads, preserves the first choice and saves the real date", () => {
  const g = newGame("TOR", 862);
  ensureManagementState(g);
  const team = g.teams.find((t) => t.id === g.user)!;
  const primary = team.goalie;
  const reserve = team.players.find(
    (p) => p.pos === "G" && p.id !== primary && !p.injury,
  )!;
  const f = g.schedule.find(
    (f) => f.round === 0 && [f.home, f.away].includes(g.user),
  )!;
  const date = dateForRound(g, 0).toISOString().slice(0, 10);
  scheduleStarter(g, { ...f, date, kind: "regular" }, reserve.id);
  advance(g);
  assert.equal(reserve.stats.gp, 1);
  assert.equal(team.goalie, primary);
  assert.equal(g.netBookings!.length, 0);
  const loaded = validateSave(JSON.parse(JSON.stringify(g)));
  for (const t of loaded.teams) {
    const used = t.players.filter((p) => p.goalieUse?.[0]?.date === date);
    assert.equal(used.length, 1);
    const p = used[0],
      log = p.goalieUse![0];
    assert.equal(log.shots, p.stats.sa);
    assert.equal(log.minutes, p.stats.toi);
    assert.ok(log.start && log.minutes > 50);
    assert.equal(goalieWork(p, "2026-10-08").starts, 1);
    assert.equal(t.creaseLoad, undefined);
  }
});

test("load grows with shots and overtime, and relief never inherits the prior goalie's wear", () => {
  const { a, b } = setup();
  assert.equal(gameGoalieLoad(0, 10, 5), 0);
  assert.ok(gameGoalieLoad(0.2, 60, 45) > gameGoalieLoad(0.2, 60, 22));
  assert.ok(gameGoalieLoad(0.2, 80, 40) > gameGoalieLoad(0.2, 60, 40));
  assert.equal(gameGoalieLoad(0.8, 170, 100), 1);
  finishGoalieShift(a, 63, 46);
  finishGoalieShift(b, 12, 4);
  assert.ok(a.fatigue > b.fatigue * 4 && b.fatigue > 0);
});

test("only the last two different non-scorers get credit when a playmaker gets the puck back", () => {
  assert.deepEqual(lastAssists(["a", "b", "c", "a", "shot"], "shot"), [
    "a",
    "c",
  ]);
  assert.deepEqual(lastAssists(["shot", "b", "b", "shot"], "shot"), ["b"]);
  assert.deepEqual(lastAssists(["shot"], "shot"), []);
});

test("elite creators earn more assists than goals and every point reconciles with an on-ice play", () => {
  const g = newGame("EDM", 12345);
  const edm = g.teams.find((t) => t.id === "EDM")!;
  const star = edm.players.find((p) => p.externalId === 8478402)!;
  const sniper = {
    ...star,
    externalId: undefined,
    id: "new",
    archetype: "Sniper" as const,
    attributes: { ...star.attributes, passing: 76, decisions: 78 },
  };
  assert.ok(creationSkill(star) > creationSkill(sniper) + 0.4);
  let goals = 0,
    assists = 0;
  for (let i = 0; i < 120; i++) {
    const home = structuredClone(edm);
    const away = structuredClone(g.teams.filter((t) => t !== edm)[i % 31]);
    const r = simulateMatch(home, away, new RNG(72 + i * 103));
    const p = home.players.find((x) => x.id === star.id)!;
    const scores = r.events.filter(
      (e) => e.team === home.id && e.type === "goal",
    );
    for (const goal of scores) {
      const helpers = goal.assists ?? [];
      assert.ok(
        helpers.length <= 2 && new Set(helpers).size === helpers.length,
      );
      assert.ok(!helpers.includes(goal.player));
      for (const helper of helpers)
        assert.ok(
          home.players.some(
            (x) => x.name === helper && goal.skaters![0].includes(x.id),
          ),
        );
    }
    assert.equal(
      p.stats.a,
      scores.filter((e) => e.assists?.includes(star.name)).length,
    );
    assists += p.stats.a;
    goals += p.stats.g;
  }
  assert.ok(assists > goals * 1.25, JSON.stringify({ goals, assists }));
});
