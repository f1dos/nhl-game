import type {Player,Team} from "../engine/types";

// Projection of the nine straight bays and the two returns on either
// side. The same coordinates drive the upper signs and hit areas.
const front=[7,5,3,1,0,2,4,6,8].map((n,i)=>({
  n, x:1200+195.94*(i-4),y:516,dx:1200+198.65*(i-4),dy:335,
  width:154,sy:1,
}));
// Physical UV slots 10,11,12,13 are inner left, inner right, outer
// left, outer right. Keep slots stable even in a short-handed save.
const corners=[0,1].flatMap(j=>[-1,1].map(s=>({
  n:9+2*j+(s>0?1:0),x:1200+s*(j?1103.74:965.24),y:j?527:520,
  dx:1200+s*(j?1090.17:951.35),dy:j?304:325,width:j?117:97,
  sy:j?1.19:1.04,
})));
const layout=[...front,...corners];
export function roomBays(team:Pick<Team,"players"|"captainId">){
  const captain=team.players.find(p=>p.id===team.captainId)??team.players[0];
  const roster=[captain,...team.players.filter(p=>p!==captain)];
  return layout.map((bay,slot)=>({...bay,slot,player:roster[bay.n]})).filter(b=>b.player);
}
export function roomSlots(bays:ReturnType<typeof roomBays>){
  const players:(Player|undefined)[]=Array(layout.length).fill(undefined);
  for(const bay of bays)players[bay.slot]=bay.player;
  return players;
}
export function lockerRoster(players:Player[],bays:ReturnType<typeof roomBays>){
  const visible=[...bays].sort((a,b)=>a.x-b.x).map(b=>b.player);
  return [...visible,...players.filter(p=>!visible.includes(p))];
}
