import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { newGame } from '../src/engine/database';
import { homeRink } from '../src/ui/homeRinks';
import { worldClubs } from '../src/engine/worldDatabase';
const uniforms=Object.fromEntries(Array.from(readFileSync('src/ui/teamKit.ts','utf8').matchAll(/([A-Z]{3}):\["(#[\da-f]+)","(#[\da-f]+)","(#[\da-f]+)"\]/gi),m=>[m[1],m.slice(2)]));
const clubs=newGame("TOR",260027,"en").teams.map((club)=>{
 const rink=homeRink(club.id);
 const players=club.players.filter(p=>p.number).map(p=>p.number);
 return {id:club.id,league:"NHL",name:club.name,city:club.city,colors:uniforms[club.id]||[club.color,rink.trim],rink,players};
});
const all=[...clubs,...worldClubs.map(c=>({id:c.id,league:c.league,name:c.name,city:c.city,colors:[c.color,c.accent],rink:homeRink(c.id),players:[...new Set(c.players.map(p=>Number(p[2])).filter(n=>n>0&&n<100))]}))];
if (new Set(all.map(c=>c.id.toUpperCase())).size!==all.length) throw Error("Conflicting pack IDs");
const existing = new Set<string>(process.argv[3] ? JSON.parse(readFileSync(process.argv[3],"utf8")).map((c:{id:string})=>c.id) : []);
writeFileSync(join(process.argv[2],"clubs.json"),JSON.stringify(all.filter(c=>!existing.has(c.id))));
