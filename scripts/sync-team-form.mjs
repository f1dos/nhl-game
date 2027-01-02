// node scripts/sync-team-form.mjs [local-api-response.json]
// Import actual standings as context only. No simulated record or OVR edits.
import { readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const source = "https://api-web.nhle.com/v1/standings/";
const raw = process.argv[2]
  ? await readFile(process.argv[2], "utf8")
  : execFileSync("curl", ["-fsSL", "--max-time", "45", source + "now"], {
      encoding: "utf8",
    });
const { standings } = JSON.parse(raw);
assert.equal(standings.length, 32);
const date = standings[0].date;
const records = {};
let sum = 0;
for (const t of standings) {
  const id = t.teamAbbrev.default;
  assert.match(id, /^[A-Z]{3}$/);
  assert.equal(t.date, date);
  assert.equal(t.seasonId, 20262027);
  assert.equal(t.gameTypeId, 2);
  assert.equal(t.wins + t.losses + t.otLosses, t.gamesPlayed);
  assert.equal(t.wins * 2 + t.otLosses, t.points);
  assert.ok(Math.abs(t.pointPctg - t.points / (2 * t.gamesPlayed)) < 1e-5);
  assert.equal(t.goalFor - t.goalAgainst, t.goalDifferential);
  assert.equal(t.l10Wins + t.l10Losses + t.l10OtLosses, 10);
  assert.equal(records[id], undefined);
  sum += t.goalDifferential;
  records[id] = [
    t.gamesPlayed,
    t.pointPctg,
    t.goalDifferential,
    t.l10Wins,
    t.l10Losses,
    t.l10OtLosses,
  ];
}
assert.equal(sum, 0);
const rows = Object.keys(records)
  .sort()
  .map((id) => '    "' + id + '": ' + JSON.stringify(records[id]));
const output =
  '{"date":"' +
  date +
  '","source":"' +
  source +
  date +
  '","teams":{\n' +
  rows.join(",\n") +
  "\n}}\n";
await writeFile("src/data/nhl-standings.json", output);
console.log(date, Object.keys(records).length);
