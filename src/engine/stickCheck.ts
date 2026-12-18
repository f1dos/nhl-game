import type { SkaterBody } from "./spatialMatch";
import { insideRink, type Dot } from "./rink";
import { bladeSweep, rimImpulse } from "./bladeCarry";
import { netContact, PUCK_RADIUS } from "./goalGeometry";
import { supportLane } from "./puckContest";

export type PokePlay = {
  id: string;
  opponent: string;
  from: Dot;
  blade: Dot;
  load: number;
  touch?: boolean;
  side: number;
};

// On the first beat extend along the ice. Only a second, uninterrupted
// stroke can take the puck. Measure reach relative to the moving skates.
export function probeStick(
  player: SkaterBody, previous: Dot, opponent: string, rest: Dot, puck: Dot,
  bodies: SkaterBody[], prior: PokePlay | undefined, dt: number,
): PokePlay | undefined {
  const d = Math.hypot(puck.x-player.x, puck.z-player.z);
  if (d < .32 || d > 1.65 || netContact(player, puck)) return;
  const old = prior?.id === player.id && prior.opponent === opponent && !prior.touch ? prior : undefined;
  const side = old?.side ?? (Math.sign((puck.x-player.x)*(rest.z-player.z)-(puck.z-player.z)*(rest.x-player.x)) || 1);
  const {nx,nz,obstruction,stop} = supportLane(player,bodies,puck,side);
  if (obstruction > .18 && stop < d-.13) return;
  const from = old?.blade ?? {x:rest.x+previous.x-player.x,z:rest.z+previous.z-player.z};
  const reach = Math.min(1.19,d-(old ? PUCK_RADIUS-.001 : .215));
  const across = old ? 0 : .045*side;
  const x = player.x+reach*nx-across*nz, z = player.z+reach*nz+across*nx;
  const ax = from.x+player.x-previous.x, az = from.z+player.z-previous.z;
  const k = Math.min(1,(old ? 5.2 : 4.35)*dt/Math.max(.001,Math.hypot(x-ax,z-az)));
  const blade = insideRink(ax+(x-ax)*k,az+(z-az)*k,.022);
  const load = Math.min(1,(old?.load??0)+dt*5);
  return {id:player.id,opponent,from,blade,load,side};
}

// Only a closing rim can receive an impulse. The release happens at the
// tick boundary, so reject glancing passes that have already flown clear.
export function pokeContact(play:PokePlay, player:Dot, puck:Dot, before:Dot,
                            incoming:{vx:number;vz:number;spin:number}, dt:number) {
  const x=puck.x-player.x,z=puck.z-player.z,d=Math.hypot(x,z);
  if(play.load<.99 || d<.32 || d>1.23 || Math.hypot(play.blade.x-puck.x,play.blade.z-puck.z)>.068)return;
  const dx=play.blade.x-play.from.x,dz=play.blade.z-play.from.z;
  const touch=bladeSweep(before.x-play.from.x,before.z-play.from.z,
    puck.x-before.x-dx,puck.z-before.z-dz,x/d,z/d);
  if(!touch)return;
  const out={...incoming};
  if(!rimImpulse(out,{vx:dx/dt,vz:dz/dt},touch.nx,touch.nz))return;
  return out;
}