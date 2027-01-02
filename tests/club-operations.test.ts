import test from "node:test";
import assert from "node:assert/strict";
import { newGame } from "../src/engine/database";
import { ensureManagementState } from "../src/engine/management";
import { validateSave } from "../src/engine/saves";
import {
  improve,
  operations,
  gateQuote,
  gateBaseline,
  premiumMinimumCrowd,
  venueCapacity,
  setTariff,
  recordGate,
  nominate,
  nextBudget,
  academyGrowth,
  academyEligible,
  validOperations,
} from "../src/engine/clubOperations";
import {
  validClosingPlan,
  gameStatePressure,
  lateSystem,
} from "../src/engine/closingPlan";
import { SpatialMatch } from "../src/engine/spatialMatch";
import { eligible } from "../src/engine/promotion";
import { treatmentDay, trainTeam } from "../src/engine/training";
import { freeAgentInterest } from "../src/engine/freeAgency";
import {
  calculateTeamNeeds,
  supporterScale,
} from "../src/engine/franchiseWorld";
import { leagues } from "../src/engine/worldRules";

function setup(club = "TOR") {
  const g = newGame(club, 33275, "en");
  ensureManagementState(g);
  const team = g.teams.find((t) => t.id === club)!;
  return { g, team };
}
test("The ticket desk and gate share one premium attendance threshold after expansion", () => {
  const { g, team } = setup("IKO");
  assert.equal(venueCapacity({ ...team, arenaCapacity: 7700 }, 1), 8047);
  const baseline = gateBaseline(team);
  assert.ok(baseline);
  improve(g, "arena");
  setTariff(g, "premium");
  const away = g.teams.find(t => t.id !== g.user)!.id;
  const fans = g.fans![g.user];
  for (const demand of [40, 100]) {
    fans.attendance = demand;
    const before = fans.happiness;
    const quote = gateQuote(g, away);
    const threshold = premiumMinimumCrowd(team, quote.capacity);
    assert.equal(threshold, Math.ceil(baseline * 4 / 5));
    assert.equal(quote.attendance < threshold, demand === 40);
    recordGate(g, g.user, away, demand === 40 ? "2026-10-12" : "2026-10-19", false);
    assert.equal(fans.happiness, before - Number(quote.attendance < threshold));
  }
});

test("Matchday gate is credited once at home and independent of salary cap", () => {
  const { g } = setup();
  const initial = operations(g).budget,
    cap = g.rules.cap;
  assert.equal(g.operations, undefined);
  const family = gateQuote(g, "MTL", false, "family");
  const premium = gateQuote(g, "MTL", false, "premium");
  assert.ok(
    family.attendance > premium.attendance && family.ticket < premium.ticket,
  );
  setTariff(g, "family");
  recordGate(g, "MTL", "TOR", "2026-10-12", false);
  assert.equal(operations(g).budget, initial);
  for (let i = 0; i < 2; i++) recordGate(g, "TOR", "MTL", "2026-10-13", false);
  assert.equal(operations(g).budget, initial + family.credit);
  assert.equal(operations(g).games, 1);
  recordGate(g, "TOR", "MTL", "2027-04-20", true);
  assert.equal(operations(g).games, 2);
  improve(g, "scouts");
  assert.throws(() => improve(g, "medical"));
  assert.equal(g.rules.cap, cap);
  assert.ok(validOperations(g));
  const saved = validateSave(JSON.parse(JSON.stringify(g)));
  assert.deepEqual(saved.operations, g.operations);
  saved.operations!.levels.arena = 5;
  assert.throws(() => validateSave(saved));
});
test("The academy counts healthy reserve appearances and pays once across rollover", () => {
  const { g, team } = setup();
  const p = team.farm!.find(academyEligible)!;
  assert.ok(p);
  assert.ok(academyEligible({...p,age:22}));
  assert.ok(!academyEligible({...p,age:23}));
  const before = freeAgentInterest(g, p, team);
  improve(g, "academy");
  assert.ok(freeAgentInterest(g, p, team) > before);
  nominate(g, p.id);
  const s = operations(g);
  p.injury = 2;
  recordGate(g, "TOR", "MTL", "2026-10-11", false);
  p.injury = 0;
  recordGate(g, "TOR", "MTL", "2027-05-01", true);
  assert.equal(s.prospects[0].games, 0);
  for (let i = 0; i < s.target!; i++)
    recordGate(
      g,
      "TOR",
      "MTL",
      "2026-11-" + String(1 + i).padStart(2, "0"),
      false,
    );
  assert.equal(s.prospects[0].games, s.target);
  assert.throws(() => nominate(g, p.id));
  assert.equal(academyGrowth(g, p, team), 0);
  g.year++;
  assert.equal(academyGrowth(g, p, team), 1);
  assert.equal(
    academyGrowth(
      g,
      p,
      g.teams.find((t) => t !== team),
    ),
    0,
  );
  nextBudget(g);
  nextBudget(g);
  assert.equal(operations(g).history.length, 1);
  assert.equal(operations(g).levels.academy, 1);
  assert.equal(operations(g).prospects.length, 0);
  assert.equal(operations(g).budget, s.budget + s.unit * 6);
  assert.equal(academyGrowth(g, p, team), 0);
});
test("Medical facilities shorten scheduled treatment, including reserve injuries", () => {
  const { team } = setup();
  const p = team.players[0],
    q = team.farm![0];
  p.injury = q.injury = 8;
  p.fatigue = 50;
  treatmentDay(team, 2);
  assert.equal(p.fatigue, 44);
  assert.equal(p.injury, 7);
  assert.equal(q.injury, 7);
  team.trainingTicks = 11;
  trainTeam(team, undefined, 1);
  assert.equal(p.injury, 5);
  assert.equal(q.injury, 5);
});
test("Venue works affect the next application window and demand uses local league scale", () => {
  const { g, team } = setup("BIE");
  assert.equal(g.competition, "DEL2");
  assert.equal(eligible(g, team.id), false);
  const before = gateQuote(g, undefined).capacity;
  improve(g, "arena");
  assert.ok(gateQuote(g, undefined).capacity > before);
  assert.equal(eligible(g, team.id), false);
  g.year++;
  nextBudget(g);
  assert.ok(eligible(g, team.id));
  assert.ok(supporterScale(team) < 0.25);
  team.players.forEach((p) => (p.ovr = leagues.DEL2.level));
  assert.equal(calculateTeamNeeds(g, team)[0].priority, "high");
});
test("Late 5v5 systems ramp in, respect explicit line calls and clear for extra attackers", () => {
  const { team, g } = setup();
  const t = team.tactics;
  t.closing = { protect: 7, chase: 12 };
  assert.equal(gameStatePressure(t, 2880, -1), 0);
  assert.ok(gameStatePressure(t, 2890, -1) < 0.1);
  assert.equal(gameStatePressure(t, 3599, 0), 0);
  assert.equal(gameStatePressure(t, 3600, -1), 0);
  assert.equal(lateSystem(t, gameStatePressure(t, 3360, 1)), "1-3-1");
  const m = new SpatialMatch(
    team,
    g.teams.find((x) => x.id === "MTL")!,
    24,
    false,
  );
  m.step();
  m.time = 3340;
  m.result.goals = [0, 1];
  assert.equal(m.currentForecheck(0), "2-1-2");
  for (let i = 0; i < 4; i++) m.orderLine(0, i, "1-2-2");
  assert.equal(m.currentForecheck(0), "1-2-2");
  for (let i = 0; i < 4; i++) m.clearLineOrder(0, i);
  assert.equal(m.currentForecheck(0), "2-1-2");
  m.pullGoalie[0] = true;
  assert.equal(m.canUseClosingPlan(0), false);
  assert.equal(m.currentForecheck(0), t.forecheck);
  t.closing.chase = 0;
  assert.equal(gameStatePressure(t, 3599, -2), 0);
  assert.ok(validClosingPlan({ protect: 3, chase: 0 }));
  assert.ok(!validClosingPlan({ chase: 95 }));
  assert.ok(!validClosingPlan({ chase: 12, protect: "3" }));
});
