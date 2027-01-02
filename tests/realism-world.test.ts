import { test } from "node:test";
import { talkToPlayer, openConversation, conversationFollowUps, suggestedTopic, playerConcerns } from "../src/engine/conversations";
import { offerTrial, prepareBench } from "../src/engine/benchWorld";
import { simulateMatch } from "../src/engine/match";
import { translateEnglish } from "../src/i18n/englishMatch";
import assert from "node:assert/strict";
import { newGame } from "../src/engine/database";
import {
  rememberUsage,
  leaveRoom,
  outlookStage,
} from "../src/engine/playerOutlook";
import {
  processPlayerRequests,
  replyToRequest,
  sendPlayerRequest,
} from "../src/engine/playerRequests";
import { addDays, ensureManagementState } from "../src/engine/management";
import { validateSave } from "../src/engine/saves";
import { salaryTotal, expireContracts } from "../src/engine/contracts";
import { wageFloor } from "../src/engine/dealRules";
import { firstWage } from "../src/engine/academy";
import { iceTimeFactor, annualGrowth } from "../src/engine/lifecycle";
import {
  execution,
  routePreference,
  skatingLoad,
} from "../src/engine/systemFit";
import { RNG } from "../src/engine/random";
import { LOCALES } from "../src/i18n/locales";
import { reviewingTrade } from "../src/engine/playerOutlook";
import { outlookCopy } from "../src/i18n/outlook";
import details from "../src/data/nhl-details.json";
import type { Result } from "../src/engine/types";
test("December roster feed has one active or affiliated identity per player with the right club and measurements", () => {
  const g = newGame("SJS", 349),
    seen = new Set<number>();
  for (const t of g.teams) {
    assert.ok(salaryTotal(t) <= g.rules.cap + 1e-8, t.id);
    assert.equal(
      new Set(t.players.map((p) => p.number)).size,
      t.players.length,
    );
    for (const p of [...t.players, ...(t.farm ?? [])]) {
      const id = p.externalId;
      if (!id || !Object.hasOwn(details.players, id)) continue;
      assert.ok(!seen.has(id), p.name);
      seen.add(id);
      const [club, num, side, height, weight] =
        details.players[String(id) as keyof typeof details.players];
      assert.deepEqual(
        [t.id, p.number, p.shoots, p.heightCm, p.weightKg],
        [club, num, side, height, weight],
        p.name,
      );
      assert.equal(p.contractSource, "capwages", p.name);
    }
  }
  assert.equal(seen.size, Object.keys(details.players).length);
  for (const [id, club] of [
    ["2027-4-FLA", "LAK"],
    ["2027-5-LAK", "PHI"],
    ["2027-6-NYR", "VAN"],
  ])
    assert.equal(g.draftAssets!.find((p) => p.id === id)?.currentTeam, club);
  assert.equal(
    g.teams
      .find((t) => t.id === "WPG")!
      .players.find((p) => p.name === "Ilya Lyubushkin")?.salary,
    3.25,
  );
  validateSave(JSON.parse(JSON.stringify(g)));
});

test("quick games retain the actual starting unit and do not infer it from ice time", () => {
  const g = newGame("SJS", 204);
  const [home, away] = g.teams;
  const result = simulateMatch(home, away, new RNG(43), false, "2026-10-10");
  for (const t of [home, away])
    for (const units of [t.lines, t.defense])
      for (const [index, line] of units.entries())
        for (const id of line)
          assert.equal(result.startingUnits?.[id], index + 1);
});
test("an AI coach gives a healthy underused player a fair trial without rewriting the GM's lineup", () => {
  const { g, t } = room();
  const list = t.defense.map((row) => [...row]);
  const p = t.players.find((x) => x.id === t.defense[2][0])!;
  const q = t.players.find((x) => x.id === t.defense[1][0])!;
  p.outlook = {
    club: t.id,
    year: g.year,
    date: "2026-10-20",
    usage: [40, 50, 45, 65, 58],
    strain: 6,
    target: 14,
    restored: 0,
  };
  p.ovr = q.ovr + 1;
  p.fatigue = 0;
  const sheet = { ...t };
  assert.equal(offerTrial(sheet, g.year), p.id);
  assert.deepEqual(t.defense, list);
  assert.equal(sheet.defense[1][0], p.id);
  assert.equal(sheet.defense[2][0], q.id);
  assert.equal(
    prepareBench(g, t, {
      home: t.id,
      away: "MTL",
      kind: "regular",
      date: "2026-10-24",
    }),
    t,
  );
  p.injury = 3;
  assert.equal(offerTrial({ ...t }, g.year), undefined);
  p.injury = 0;
  p.outlook.year--;
  assert.equal(offerTrial({ ...t }, g.year), undefined);
});
test("older news translations keep wages, club strategy, related dates and all return assets", () => {
  for (const [input, detail] of [
    [
      "С сезона 2027 · 2 года · $4.27M за сезон We covered the player's contract outlook on 2026-11-09.",
      "$4.27M per season",
    ],
    [
      "Из-за травмы нам нужна замена на позиции C. Готовы отдать Ryan McLeod + 2027 R7 (NYR). Ждём ответа до 2026-11-20.",
      "Ryan McLeod + 2027 R7 (NYR)",
    ],
    ["NYR предлагает обмен за Jack Roslovic", "Jack Roslovic"],
    ["BOS меняет ориентир — Борьба за Кубок Стэнли", "Stanley Cup Contender"],
    ["Результат 12–6–3. Задача на старте — Борьба за уайлд-кард.", "12–6–3"],
  ]) {
    const output = translateEnglish(input);
    assert.doesNotMatch(output, /[А-Яа-яЁё]/);
    assert.ok(output.includes(detail), output);
  }
});
test("a budget-constrained European team can graduate an affordable academy goalie instead of failing rollover", () => {
  const g = newGame("CAE", 45105, "en");
  const t = g.teams.find((t) => t.id === g.user)!;
  assert.equal(g.competition, "FRA2");
  assert.ok(t.school);
  const junior = t.school.players.find((j) => j.pos === "G" && j.age >= 18)!;
  junior.ovr = 36;
  t.school.players = t.school.players.filter(
    (j) => j.pos !== "G" || j === junior,
  );
  const signed = t.players.find((p) => p.pos === "G")!;
  t.players = t.players.filter((p) => p.pos !== "G" || p === signed);
  t.farm = t.farm?.filter((p) => p.pos !== "G");
  g.freeAgents = [];
  g.teams = [t];
  g.year++;
  for (const p of [...t.players, ...(t.farm ?? [])]) p.firstPaidSeason = g.year;
  const budget =
    salaryTotal(t) + Math.max(wageFloor(g), firstWage(junior, g.competition!));
  g.rules.cap = budget;
  expireContracts(g);
  assert.ok(
    t.players.some(
      (p) => p.id === junior.id && p.name === junior.name && p.years > 0,
    ),
  );
  assert.ok(!t.school.players.includes(junior));
  assert.ok(salaryTotal(t) <= budget + 0.0000001);
});
function room() {
  const g = ensureManagementState(newGame("TOR", 71, "en"));
  const t = g.teams.find((x) => x.id === g.user)!;
  const p = t.players.find((x) => x.name === "Auston Matthews")!;
  g.calendar!.date = "2026-10-24";
  g.calendar!.day = 39;
  for (const x of t.players) x.injury = 0;
  processPlayerRequests(g);
  const night = (minutes: number, start = t.goalie) => {
    g.calendar!.date = addDays(g.calendar!.date, 2);
    g.calendar!.day += 2;
    t.record.gp++;
    const r = {
      date: g.calendar!.date,
      home: t.id,
      away: "MTL",
      startingGoalies: [start, ""],
      iceMinutes: Object.fromEntries(
        t.players.map((x) => [x.id, x === p ? minutes : 20]),
      ),
    } as Result;
    g.last = r;
    rememberUsage(g, t, r, g.calendar!.date);
    processPlayerRequests(g);
  };
  return { g, t, p, night };
}
test("a healthy scratch describes missing shifts, not a fictional average", () => {
  const { g, p, night } = room();
  for (let n = 0; n < 10; n++) night(0);
  const note = g.playerRequests!.requests.find(
    (q) => q.playerId === p.id && q.context.usage,
  )!;
  assert.equal(note.type, "scratched");
  assert.match(note.letter.en, /single shift/);
  assert.match(note.letter.ru, /ни разу не вышел/);
});
test("a private concern is voiced before a trade request and can be resolved on the ice", () => {
  const { g, t, p, night } = room();
  for (let n = 0; n < 10; n++) night(6);
  const note = g.playerRequests!.requests.find(
    (q) => q.playerId === p.id && q.context.usage,
  )!;
  assert.ok(note);
  assert.equal(note.type, "ice-time");
  assert.match(note.letter.en, /6.0 minutes/);
  replyToRequest(g, note.id, "refuse");
  for (
    let n = 0;
    n < 10 &&
    !g.playerRequests!.requests.some(
      (q) => q.playerId === p.id && q.type === "trade",
    );
    n++
  )
    night(6);
  const demand = g.playerRequests!.requests.find(
    (q) => q.playerId === p.id && q.type === "trade",
  )!;
  assert.ok(demand);
  replyToRequest(g, demand.id, "accept");
  assert.equal(p.tradeRequest?.reason, "usage");
  p.morale = 80;
  p.relationship = 70;
  for (let n = 0; n < 12; n++) night(21);
  assert.ok(!g.playerRequests!.listed.some((x) => x.playerId === p.id));
  assert.equal(p.tradeRequest, undefined);
  assert.equal(outlookStage(p, t.id, g.year), "recovered");
});
test("a private talk only settles a trade dispute after a real return to the lineup", () => {
  const { g, p, t } = room();
  p.outlook = {
    club: t.id,
    year: g.year,
    date: g.calendar!.date,
    usage: [0, 0, 0, 0, 0, 0, 0, 0],
    strain: 17,
    target: 15,
    restored: 0,
  };
  const q = sendPlayerRequest(g, p.id, "trade", {
    reason: "unhappy",
    usage: { games: 8, average: 0, starts: 0, target: 15 },
  })!;
  replyToRequest(g, q.id, "accept");
  const listing = g.playerRequests!.listed.find((l) => l.playerId === p.id)!;
  const before = structuredClone(g);
  talkToPlayer(before, p.id, "future", "supportive");
  assert.equal(before.playerRequests!.listed[0].roleTalk, undefined);
  p.morale = 41;
  p.relationship = 47;
  p.outlook.usage.fill(190);
  p.outlook.restored = 7;
  p.outlook.strain = 0;
  g.calendar!.date = addDays(listing.since, 25);
  g.calendar!.day += 25;
  processPlayerRequests(g);
  assert.equal(listing.reviewOffered, true);
  assert.ok(p.tradeRequest);
  assert.equal(reviewingTrade(g, p), true);
  assert.equal(suggestedTopic(p), "future");
  assert.ok(playerConcerns(p, "en").includes("trade request"));
  const meeting = openConversation(g, p.id, "future", "supportive");
  assert.match(meeting.turns[1].text.en, /staying/);
  const responses = conversationFollowUps(g, meeting);
  assert.ok(responses.length >= 2 && !responses.some(r => r.kind === "promise"));
  listing.public = true;
  assert.equal(reviewingTrade(g, p), false);
  listing.public = false;
  talkToPlayer(g, p.id, "future", "supportive");
  assert.equal(listing.roleTalk, "positive");
  processPlayerRequests(g);
  assert.equal(p.tradeRequest, undefined);
  assert.equal(
    g.playerRequests!.promises.find((q) => q.playerId === p.id)!.status,
    "void",
  );
});
test("old frustration cannot produce a contradictory letter when recent shifts already reached the target", () => {
  const { p, t, g, night } = room();
  p.outlook = {
    club: t.id,
    year: g.year,
    date: "2026-10-25",
    target: 15,
    strain: 9,
    restored: 2,
    settled: true,
    usage: [152, 127, 180, 150, 165, 165, 205, 111],
  };
  night(17);
  assert.equal(outlookStage(p, t.id, g.year), "recovered");
  assert.ok(
    !g.playerRequests!.requests.some(
      (q) => q.playerId === p.id && q.context.usage,
    ),
  );
});
test("promising minutes needs actual usage twice and pauses for injury", () => {
  const { g, t, p, night } = room();
  const q = sendPlayerRequest(g, p.id, "ice-time", {
    usage: { target: 15, games: 8, starts: 0, average: 7 },
  })!;
  replyToRequest(g, q.id, "accept");
  const promise = g.playerRequests!.promises[0];
  const initial = promise.deadline;
  p.injury = 2;
  night(0);
  processPlayerRequests(g);
  assert.equal(promise.deadline, addDays(initial, 1));
  p.injury = 0;
  night(8);
  night(16);
  processPlayerRequests(g);
  assert.equal(promise.progress, 1);
  night(15);
  assert.equal(promise.status, "kept");
  const saved = validateSave(
    JSON.parse(JSON.stringify({ ...g, last: undefined })),
  );
  assert.deepEqual(
    saved.teams.find((x) => x.id === t.id)!.players.find((x) => x.id === p.id)!
      .outlook,
    p.outlook,
  );
});
test("a replacement appearance is not a goalie start, and loaned players don't demand moves", () => {
  const { g, t, p, night } = room();
  p.loan = {} as typeof p.loan;
  const goalie = t.players.find((q) => q.pos === "G" && q.id !== t.goalie)!;
  const q = sendPlayerRequest(g, goalie.id, "goalie-starts")!;
  replyToRequest(g, q.id, "accept");
  const promise = g.playerRequests!.promises[0];
  goalie.stats.gp += 2;
  night(0);
  night(0);
  assert.equal(promise.status, "active");
  night(0, goalie.id);
  night(0, goalie.id);
  assert.equal(promise.status, "kept");
  assert.ok(!p.outlook);
});
test("AI usage disputes are not permanent or inherited after moving", () => {
  const { g, t, p, night } = room();
  g.user = "MTL";
  p.relationship = 35;
  for (let i = 0; i < 26; i++) night(2);
  assert.equal(p.tradeRequest?.reason, "usage");
  for (let i = 0; i < 24; i++) night(21);
  assert.ok(!p.tradeRequest);
  leaveRoom(p);
  assert.ok(!p.outlook);
  for (const l of LOCALES)
    assert.ok(Object.values(outlookCopy(l)).every((s) => s.length > 1));
});
test("actual workload, not just GP, drives development, without unlimited leaps", () => {
  const { p, t } = room();
  p.age = 19;
  p.ovr = 64;
  p.potential = 94;
  p.stats.gp = 65;
  p.stats.toi = 400;
  const bench = iceTimeFactor(p, { kind: "nhl", team: t }, 2026);
  p.stats.toi = 1100;
  const regular = iceTimeFactor(p, { kind: "nhl", team: t }, 2026);
  assert.ok(regular > bench + 0.38);
  assert.ok(annualGrowth(p, 1, regular, t, new RNG(1)) <= 6);
  assert.equal(iceTimeFactor(p, { kind: "farm", team: t }, 2026), regular);
});
test("width exploits a trap while high-risk play needs passers and costs recovery", () => {
  const t = {
    pace: 50,
    physical: 50,
    shooting: 50,
    forecheck: "1-2-2" as const,
  };
  const wide = { ...t, width: 90, passingRisk: 80, pace: 80 };
  assert.equal(execution(t, "1-2-2", 70, 70).danger, 0);
  assert.ok(
    execution(wide, "1-3-1", 80, 70).control >
      execution(wide, "2-1-2", 80, 70).control,
  );
  assert.ok(
    execution(wide, "2-1-2", 60, 80).counter >
      execution(wide, "2-1-2", 90, 80).counter,
  );
  assert.ok(skatingLoad(wide) > skatingLoad(t));
  assert.ok(
    routePreference(wide, "1-3-1", 80, 14, 9, 3, 2, true, true) >
      routePreference(t, "1-3-1", 80, 14, 9, 3, 2, true, true),
  );
});
