import { test } from "node:test";
import assert from "node:assert/strict";
import { newGame } from "../src/engine/database";
import { simulateMatch } from "../src/engine/match";
import { RNG } from "../src/engine/random";
import type { Team } from "../src/engine/types";

const { teams } = newGame("VAN", 270630, "en");
const home = teams.find(t => t.id === "VAN")!;
const visitor = teams.find(t => t.id === "CGY")!;

// Reset fatigue, form and injuries between trials. Use the same calendar
// of random seeds on both sides of each comparison.
function series(team: Team) {
  let allowed = 0, differential = 0;
  for (let seed = 0; seed < 144; seed++) {
    const result = simulateMatch(
      structuredClone(team), structuredClone(visitor), new RNG(9137 + seed * 1013),
    );
    allowed += result.goals[1];
    differential += result.xg[0] - result.xg[1];
  }
  return { allowed, differential };
}

test("goalies with equal reflexes differ in positioning and rebound control", () => {
  function withTechnique(value: number) {
    const team = structuredClone(home);
    const starter = team.players.find(p => p.id === team.goalie)!;
    starter.attributes.goaliePosition = value;
    starter.attributes.reboundControl = value;
    return series(team);
  }
  assert.ok(withTechnique(94).allowed < withTechnique(57).allowed);
});

test("third pair and bottom six affect chance balance even with an unchanged starter", () => {
  function withDepth(value: number) {
    const team = structuredClone(home);
    const depth = new Set([...team.lines.slice(2).flat(), ...team.defense[2]]);
    for (const p of team.players) if (depth.has(p.id)) p.ovr = value;
    return series(team);
  }
  assert.ok(withDepth(80).differential > withDepth(61).differential);
});
