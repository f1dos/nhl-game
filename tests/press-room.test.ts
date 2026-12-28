import test from "node:test";
import assert from "node:assert/strict";
import { newGame } from "../src/engine/database";
import { advance } from "../src/engine/season";
import { ensureManagementState } from "../src/engine/management";
import { validateSave } from "../src/engine/saves";
import {
  metThisRound,
  mediaPact,
  recentRemark,
} from "../src/engine/mediaMemory";
import {
  openConversation,
  conversationContext,
  continueConversation,
  concludeConversation,
  conversationFollowUps,
} from "../src/engine/conversations";
import {
  buildPressConference,
  answerPressQuestion,
  pressConferenceComplete,
  pressAppearances,
  skipMedia,
  type PressConference,
} from "../src/engine/press";
import type { Game } from "../src/engine/types";
function setup() {
  const g = newGame("TOR", 991, "en");
  ensureManagementState(g);
  const own = g.teams.find((t) => t.id === g.user)!;
  return { g, own };
}
function slot(g: Game, when: "pre-match" | "post-match" = "pre-match") {
  for (let i = 10; i < 30; i++) {
    const c = buildPressConference(g, when, "2026-10-" + i);
    if (c.questions.at(-1)?.topic === "spotlight") return c;
  }
  throw Error("No reactive interview");
}
const afterSave = (g: Game) => validateSave(JSON.parse(JSON.stringify(g)));
test("the last question follows the actual pledge, including after reload", () => {
  const { g } = setup(),
    c = slot(g);
  for (const [target, number] of [
    ["volume", "34"],
    ["contain", "30"],
    ["power", "power"],
    ["private", "tied"],
  ]) {
    const branch = structuredClone(g);
    answerPressQuestion(branch, c, "pre-match:pledge", target);
    branch.seed += 7;
    const fresh = buildPressConference(afterSave(branch), "pre-match", c.date);
    assert.deepEqual(
      fresh.questions.map((q) => q.id),
      c.questions.map((q) => q.id),
    );
    assert.ok(fresh.questions.at(-1)!.text.en.includes(number));
    assert.equal(
      fresh.questions.at(-1)!.journalist.id,
      c.questions.at(-1)!.journalist.id,
    );
  }
});
test("skipping a half-finished interview costs one point once and keeps the pledge", () => {
  const { g } = setup(),
    c = slot(g);
  answerPressQuestion(g, c, "pre-match:pledge", "volume");
  const before = g.fans![g.user].happiness;
  skipMedia(g, c.date);
  const s = afterSave(g);
  skipMedia(s, c.date);
  assert.equal(s.fans![s.user].happiness, before - 1);
  assert.ok(pressConferenceComplete(s, c));
  assert.equal(pressAppearances(s, c.date, "pre-match").length, 2);
  assert.equal(
    answerPressQuestion(s, c, c.questions[0].id, c.questions[0].answers[0].id),
    undefined,
  );
  assert.ok(s.pressHistory!.find((e) => e.pledge)?.pledge?.target === "volume");
});
test("criticism carries into a private meeting and a promise is settled once", () => {
  const { g, own } = setup(),
    c = slot(g);
  const entry = answerPressQuestion(
    g,
    c,
    "pre-match:spotlight",
    "spotlight:ambitious",
  )!;
  const p = own.players.find((x) => x.id === entry.playerId)!;
  assert.equal(recentRemark(g, p), entry);
  const talk = openConversation(g, p.id, "morale", "supportive");
  assert.ok(
    talk.score > openConversation(g, p.id, "morale", "demanding").score,
  );
  const listen = continueConversation(g, talk, "listen");
  assert.notEqual(listen.mood, "positive");
  assert.ok(!conversationFollowUps(g, listen).some((o) => o.kind === "listen"));
  const promise = continueConversation(g, listen, "promise");
  concludeConversation(g, promise);
  assert.equal(recentRemark(g, p), undefined);
  assert.equal(mediaPact(g, p.id)?.privatePact, "open");
  const old = structuredClone(g);
  old.pressHistory!.unshift(
    ...Array.from({ length: 160 }, (_, i) => ({
      ...entry,
      date: "2026-09-10",
      questionId: "archived-" + i,
      privatePact: undefined,
    })),
  );
  skipMedia(old, "2026-11-18");
  assert.equal(mediaPact(old, p.id)?.privatePact, "open");
  for (const [tone, delta] of [
    ["ambitious", -6],
    ["protective", 3],
  ] as const) {
    const saved = afterSave(g);
    const player = saved.teams
      .find((t) => t.id === saved.user)!
      .players.find((t) => t.id === p.id)!;
    const before = player.relationship!;
    const next: PressConference = { ...c, date: "2026-11-07" };
    const name = "spotlight:" + tone;
    const a = answerPressQuestion(saved, next, "pre-match:spotlight", name)!;
    assert.equal(a.relationshipDelta, delta);
    assert.equal(player.relationship, before + delta);
    assert.equal(mediaPact(saved, p.id), undefined);
    assert.equal(
      answerPressQuestion(saved, next, "pre-match:spotlight", name),
      undefined,
    );
    assert.equal(player.relationship, before + delta);
    assert.ok(afterSave(saved));
  }
});
test("new match dates unlock private talks during the same round and season rollover clears legacy lock", () => {
  const { g, own } = setup(),
    p = own.players[0];
  p.lastConversationRound = g.round;
  assert.equal(metThisRound(g, p), true);
  p.conversationHistory = [
    {
      year: g.year - 1,
      round: g.round,
      topic: "form",
      tone: "direct",
      response: "OK",
      moraleDelta: 0,
      relationshipDelta: 0,
    },
  ];
  assert.equal(metThisRound(g, p), false);
  p.conversationHistory[0].year = g.year;
  p.lastMeetingGame = "2026-10-10";
  g.last = { date: "2026-10-10" } as any;
  assert.ok(metThisRound(g, p));
  g.last!.date = "2026-10-12";
  assert.ok(!metThisRound(g, p));
});
test("a shootout and an empty net goal aren't charged to the backup", () => {
  const { g, own } = setup();
  advance(g);
  const match = g.last!;
  assert.match(match.date!, /^2026-/);
  const goalie = own.players.find((p) => p.pos === "G" && p.id !== own.goalie)!;
  const side = match.home === g.user ? 0 : 1;
  match.startingGoalies![side] = goalie.id;
  match.goals[side] = 2;
  match.goals[1 - side] = 3;
  match.shots[1 - side] = 34;
  match.so = true;
  match.events = [
    { type: "goal", emptyNet: true, team: side ? match.home : match.away },
  ] as any;
  const q = buildPressConference(g, "post-match", match.date).questions.find(
    (q) => q.topic === "goalie",
  );
  assert.ok(q);
  assert.ok(q.text.en.includes(goalie.name));
  assert.match(q.text.en, /32 of 33/);
});

test("media use recent game facts without replacing the lead, pledge or a published answer", () => {
  const { g } = setup();
  advance(g);
  const m = g.last!;
  const side = m.home === g.user ? 0 : 1;
  const other = 1 - side;
  m.ppo = [1, 1];
  m.pp = [0, 0];
  m.so = false;
  m.ot = false;
  for (const [a, b, topic] of [
    [3, 0, "clean-sheet"],
    [0, 2, "finishing"],
    [3, 2, "shootout"],
    [3, 1, "discipline"],
  ] as const) {
    m.goals[side] = a;
    m.goals[other] = b;
    m.so = topic === "shootout";
    m.ppo[other] = topic === "discipline" ? 5 : 1;
    g.pressHistory = [];
    let c: PressConference | undefined;
    for (let i = 10; i < 30; i++) {
      m.date = "2026-10-" + i;
      const test = buildPressConference(g, "post-match", m.date);
      if (test.questions.some((q) => q.topic === topic)) {
        c = test;
        break;
      }
    }
    assert.ok(c, topic);
    assert.equal(c.questions[0].topic, "result");
    const q = c.questions.find((q) => q.topic === topic)!;
    assert.equal(q.answers.length, 3);
    const saved = answerPressQuestion(g, c, q.id, q.answers[1].id)!;
    assert.deepEqual(saved.reaction, q.answers[1].reaction);
    assert.deepEqual(
      buildPressConference(g, c.type, c.date).questions.map((x) => x.id),
      c.questions.map((x) => x.id),
    );
  }
  g.pressHistory = [];
  m.date = "2026-10-10";
  const next = buildPressConference(
    g,
    "pre-match",
    "2026-10-11",
    side ? m.home : m.away,
  );
  assert.ok(next.questions.some((q) => q.topic === "pledge"));
  assert.ok(
    next.questions.some((q) =>
      ["rest", "rematch", "discipline"].includes(q.topic),
    ),
  );
});
test("a player who averages 25 minutes discusses workload, and $10M stays $10M", () => {
  const { g, own } = setup();
  const player = own.players.find((x) => x.pos !== "G")!;
  player.stats.gp = 10;
  player.stats.toi = 250;
  player.salary = 10;
  assert.equal(conversationContext(player, own, g).salary, "$10.00M");
  const talk = openConversation(g, player.id, "ice-time", "supportive");
  assert.match(talk.turns[0].text.en, /rest/);
  assert.ok(!conversationFollowUps(g, talk).some((q) => q.kind === "promise"));
  player.salary = 10.5;
  assert.equal(conversationContext(player, own, g).salary, "$10.50M");
});
test("a private apology is distinct from a promise and a recent scorer remembers a second goal", () => {
  const { g, own } = setup();
  const c = slot(g);
  const entry = answerPressQuestion(
    g,
    c,
    "pre-match:spotlight",
    "spotlight:ambitious",
  )!;
  const p = own.players.find((x) => x.id === entry.playerId)!;
  const talk = openConversation(g, p.id, "morale", "calm");
  const next = continueConversation(g, talk, "compromise");
  assert.ok(next.finished);
  concludeConversation(g, next);
  assert.ok(!mediaPact(g, p.id));
  advance(g);
  const last = g.last!;
  g.calendar!.date = last.date!;
  last.events = [0, 1].map((time) => ({
    team: g.user,
    playerId: p.id,
    time,
    type: "goal",
  })) as any;
  const response = openConversation(g, p.id, "form", "supportive");
  assert.match(response.turns[1].text.en, /second goal/);
});
