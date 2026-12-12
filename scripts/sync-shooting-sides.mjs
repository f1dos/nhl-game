import {writeFile} from "node:fs/promises";
import {NHL_ROSTERS} from "../src/data/nhl-2026-27.ts";

const roster = Object.values(NHL_ROSTERS).flat().filter(p => p.position !== "G");
const ids = new Set(roster.map(p => p.id));
const sides = {};
for (const season of [20262027, 20252026, 20242025]) {
  for (let start = 0; ; start += 100) {
    const url = new URL("https://api.nhle.com/stats/rest/en/skater/bios");
    url.search = new URLSearchParams({start: String(start), limit: "100", sort: "playerId", cayenneExp: "seasonId="+season+" and gameTypeId=2"});
    const response = await fetch(url);
    if (!response.ok) throw Error(response.status+" "+url);
    const {data, total} = await response.json();
    for (const {playerId, shootsCatches} of data) {
      if (ids.has(playerId) && ["L","R"].includes(shootsCatches)) sides[playerId] = shootsCatches;
    }
    if (start + data.length >= total || !data.length) break;
  }
}
for (const id of ids) {
  if (sides[id]) continue;
  const response = await fetch("https://api-web.nhle.com/v1/player/"+id+"/landing");
  if (!response.ok) throw Error("Missing NHL bio for "+id+": "+response.status);
  const {shootsCatches} = await response.json();
  if (!["L","R"].includes(shootsCatches)) throw Error("Missing shooting side for "+id);
  sides[id] = shootsCatches;
}
await writeFile(new URL("../src/data/shooting-sides.json", import.meta.url), JSON.stringify(sides)+"\n");
console.log("Verified skaters:", Object.keys(sides).length);
