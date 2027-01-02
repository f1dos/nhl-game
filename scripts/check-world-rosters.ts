// node --import tsx scripts/check-world-rosters.ts
// Inspect the starting club squads, not the combined pool of other-league
// affiliates, call-ups and reserved rights. Matching names alone are not IDs.
import { newGame } from "../src/engine/database";
import { leagueTeams, worldClubs } from "../src/engine/worldDatabase";
import { leagueIds } from "../src/engine/worldRules";
import type { Team } from "../src/engine/types";
import { strict as assert } from "node:assert";
import { writeFileSync } from "node:fs";
const unconfirmed = [["League", "Club", "Career ID", "Name", "Team roster source"]];
const sources = new Map(worldClubs.map(c => [c.id, c.source]));
function inspect(league: string, teams: Team[]) {
  const seen = new Set<string>(),
    births = new Map<string, string>();
  const collisions: string[] = [];
  let generated = 0,
    estimatedAge = 0,
    yearOnly = 0,
    estimatedNation = 0,
    exactBirth = 0,
    headshot = 0;
  for (const t of teams) {
    const sweaters = new Set<number>();
    for (const p of t.players) {
      assert.ok(!seen.has(p.id), league + " duplicate " + p.id);
      seen.add(p.id);
      assert.ok(
        Number.isInteger(p.number) &&
          p.number >= 1 &&
          p.number <= 99 &&
          !sweaters.has(p.number),
        league + " " + t.id + " #" + p.number + " " + p.name,
      );
      sweaters.add(p.number);
      if (p.identitySource === "generated") {
        generated++;
        continue;
      }
      if (p.estimatedAge) estimatedAge++;
      if (p.estimatedAge && !p.birthYear && !p.birthDate)
        unconfirmed.push([league,t.id,p.id,p.name,sources.get(t.id) ?? ""]);
      if (p.estimatedAge && p.birthYear && !p.birthDate) yearOnly++;
      if (p.estimatedNation) estimatedNation++;
      if (p.headshot) headshot++;
      if (!p.birthDate) continue;
      exactBirth++;
      const key =
        p.name
          .toLowerCase()
          .normalize("NFD")
          .replace(/\p{Mark}|[^\p{Letter}]/gu, "") + p.birthDate;
      const former = births.get(key);
      if (former)
        collisions.push(
          former + " / " + t.id + " " + p.name + " " + p.birthDate,
        );
      births.set(key, t.id);
    }
  }
  console.log(
    JSON.stringify({
      league,
      clubs: teams.length,
      players: seen.size,
      generated,
      estimatedAge,
      yearOnly,
      estimatedNation,
      exactBirth,
      headshot,
      collisions,
    }),
  );
}
inspect("NHL", newGame("SJS", 103).teams);
for (const league of leagueIds) inspect(league, leagueTeams(league));
if (process.argv.includes("--unconfirmed")) {
  const csv = (s: string) => /[",\r\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
  writeFileSync("docs/unconfirmed-ages-2026-27.csv", unconfirmed.map(r => r.map(csv).join(",")).join("\n")+"\n");
}
