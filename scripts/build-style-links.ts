// node --import tsx scripts/build-style-links.ts
// Keep ranks, jersey numbers and club IDs out of cross-registration matching.
// No fuzzy matching: skip unresolved namesakes, approximate DOBs and conflicting units.
import {writeFileSync} from "node:fs";
import {newGame} from "../src/engine/database";
import {leagueTeams} from "../src/engine/worldDatabase";
import {leagueIds} from "../src/engine/worldRules";
import {allPlayers} from "../src/engine/potential";
import draft from "../src/data/draft-prospects.json";
import goalieUsage from "../src/data/goalie-usage-2026-27.json";
import samples from "../src/data/style-samples-2026-27.json";
import nhl from "../src/data/nhl-styles-2026-27.json";
import type {Player} from "../src/engine/types";
import {styleIdentity} from "../src/engine/playingStyle";

type Registration = Pick<Player,"id"|"name"|"externalId"|"birthDate"|"weightKg"|"identitySource"> & {pos: string};
const pool = new Map<string,Map<string,Registration>>();
function add(p: Registration) {
  if (!p.birthDate || p.identitySource === "generated") return;
  const key = styleIdentity(p.name,p.birthDate);
  const items = pool.get(key) ?? new Map<string,Registration>();
  const id = p.id.replace(/^draft-\d{4}-/,"");
  items.set(id,{...p,id});
  pool.set(key,items);
}
for (const p of allPlayers(newGame("SJS",103))) add(p);
for (const id of leagueIds) for (const team of leagueTeams(id)) {
  for (const p of [...team.players,...team.farm??[],...team.prospects??[]]) add(p);
}
for (const row of draft) add({id:row.key,name:row.name,pos:row.position,birthDate:row.birth,weightKg:row.weight});

const lines = samples as unknown as Record<string, [string,number,number,number]>;
const nets = goalieUsage as unknown as Record<string, [string,string,number,number]>;
const links: Record<string,[string | number, number]> = {};
for (const [key,items] of [...pool.entries()].sort(([a],[b])=>a<b?-1:1)) {
  if (items.size < 2) continue;
  const group = [...items.values()];
  if (new Set(group.map(p=>p.pos==="D"||p.pos==="G"?p.pos:"F")).size>1) continue;
  const ids = new Set(group.flatMap(p=>p.externalId && Object.hasOwn(nhl,p.externalId) ? [p.externalId] : []));
  if (ids.size>1) continue;
  // A personal profile wins. Otherwise take one sample with the strongest
  // evidence. Pooling two box scores might double-count the same games.
  const quality = (id:string) => {
    if (nets[id]) return nets[id][3];
    const [,gp,g] = lines[id] ?? ["",0,-1];
    return (g>=0 && gp>=10 ? 1000 : 0) + gp;
  };
  const id = group.map(p=>p.id).sort((a,b)=>quality(b)-quality(a)||a.localeCompare(b))[0];
  const source = [...ids][0] ?? (lines[id] || nets[id] ? id : undefined);
  if (source) links[key] = [source,group.find(p=>p.weightKg)?.weightKg ?? 0];
}
writeFileSync("src/data/style-links-2026-27.json","{\n"+Object.entries(links).map(([k,v])=>"  "+JSON.stringify(k)+":"+JSON.stringify(v)).join(",\n")+"\n}\n");
console.log(Object.keys(links).length,"linked identities");