// Fetch the public NHL roster in one pass. No changes written if a club fails.
// Pass a directory of saved {club}.json responses to reproduce an offline build.
import { readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { barzal } from "../src/data/opening-ratings.ts";
import { NHL_ROSTERS } from "../src/data/nhl-2026-27.ts";
import { addedTradePlayers } from "../src/data/season-trades.ts";
import { AHL_ROSTERS } from "../src/data/minor-leagues-2026-27.ts";
const key = (name, date) =>
  name
    .normalize("NFD")
    .toLowerCase()
    .replace(/[^a-z]/g, "") +
  "|" +
  date;
const minors = new Map(
  AHL_ROSTERS.map((p) => [key(p.name, p.birthDate), p.id]),
);
const known = new Set(
  [
    barzal,
    ...Object.values(NHL_ROSTERS).flat(),
    ...addedTradePlayers.map((e) => e.identity),
  ].map((p) => p.id),
);
const players = {},
  assignments = {},
  additions = [];
for (const team of Object.keys(NHL_ROSTERS).sort()) {
  const json = process.argv[2]
    ? await readFile(process.argv[2] + "/" + team + ".json", "utf8")
    : execFileSync(
        "curl",
        [
          "-fsSL",
          "--retry",
          "2",
          "--max-time",
          "25",
          "https://api-web.nhle.com/v1/roster/" + team + "/current",
        ],
        { encoding: "utf8" },
      );
  const data = JSON.parse(json);
  const roster = [...data.forwards, ...data.defensemen, ...data.goalies];
  if (roster.length < 18) throw Error(team + " roster incomplete");
  for (const p of roster) {
    const firstName = p.firstName.default,
      lastName = p.lastName.default,
      id = p.id;
    if (
      players[id] ||
      !p.birthDate ||
      !p.sweaterNumber ||
      !p.heightInCentimeters ||
      !p.weightInKilograms ||
      !["R", "L"].includes(p.shootsCatches)
    )
      throw Error("Check " + team + " #" + id);
    players[id] = [
      team,
      p.sweaterNumber,
      p.shootsCatches,
      p.heightInCentimeters,
      p.weightInKilograms,
    ];
    if (known.has(id)) continue;
    const affiliate = minors.get(key(firstName + " " + lastName, p.birthDate));
    if (affiliate) {
      assignments[affiliate] = id;
      continue;
    }
    const position = { R: "RW", L: "LW" }[p.positionCode] ?? p.positionCode;
    additions.push({
      id,
      firstName,
      lastName,
      position,
      number: p.sweaterNumber,
      birthDate: p.birthDate,
      nation: p.birthCountry,
      age:
        2026 -
        Number(p.birthDate.slice(0, 4)) -
        Number(p.birthDate.slice(5) > "09-15"),
      headshot: p.headshot,
    });
  }
}
const lines = Object.entries(players).map(
  ([id, row]) => '  "' + id + '": ' + JSON.stringify(row),
);
const out =
  '{"players":{\n' +
  lines.join(",\n") +
  '\n},"assignments":' +
  JSON.stringify(assignments) +
  ',"additions":' +
  JSON.stringify(additions) +
  "}\n";
await writeFile("src/data/nhl-details.json", out);
console.log(
  Object.keys(players).length,
  Object.keys(assignments).length,
  additions.map((x) => x.lastName),
);
