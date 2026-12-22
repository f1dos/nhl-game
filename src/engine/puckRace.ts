import type { SkaterBody } from "./spatialMatch";
import { insideRink, RINK, type Dot } from "./rink";
import { netContact } from "./goalGeometry";
import { stepPuck, bounceAtBoards, PUCK_ICE_Y } from "./puckPhysics";
import { clamp } from "./random";

type Flight = { vx: number; vz: number; vy?: number };
type RacePoint = Dot & { t: number; y: number };

/** Short lookahead, in skating seconds. Reuse the game's ice and rounded
 * rail response on copies. Cut the read at the net or at the second hop.
 * Opponent contacts and actual possession remain unknown. */
export function looseRoute(puck: Dot & { y: number }, flight?: Flight) {
  const disc = { ...puck },
    v = flight ? { ...flight } : { vx: 0, vz: 0 };
  const out: RacePoint[] = [];
  let bounced = false;
  for (let n = 1; n <= 9; n++) {
    const last = { x: disc.x, z: disc.z };
    stepPuck(disc, v, 0.1);
    if (netContact(last, disc)) break;
    if (bounceAtBoards(disc, v, last, 0.1)) {
      if (bounced) break;
      bounced = true;
    }
    out.push({ x: disc.x, z: disc.z, y: disc.y, t: n * 0.1 });
    if (Math.hypot(v.vx, v.vz) < 0.26 && disc.y <= PUCK_ICE_Y && !v.vy) break;
  }
  if (!out.length) out.push({ ...puck, t: 0.1 });
  return out;
}

/** Commit one eligible skater per side to the first reachable point.
 * The closest player to the puck now is often travelling away from it.
 * A small handoff margin avoids changing the retrieval pair each tick. */
export function readRace(bodies: SkaterBody[], path: RacePoint[], prior?: string) {
  let cost = Infinity,
    winner: SkaterBody | undefined,
    at: RacePoint | undefined;
  for (const b of bodies) {
    for (let i = 0; i < path.length; i++) {
      const p = path[i],
        t = p.t;
      const glide = t * (1 - 0.5 * t);
      const gap = Math.hypot(p.x - b.x - glide * b.vx, p.z - b.z - glide * b.vz);
      const reach = 0.85 + 5.25 * t * t;
      if ((gap > reach || p.y > 0.28) && i < path.length - 1) continue;
      const score = t + 0.145 * Math.max(0, gap - reach) + 0.024 * gap - (prior === b.id ? 0.125 : 0);
      if (score < cost || (score === cost && winner && b.id < winner.id)) {
        winner = b;
        cost = score;
        at = p;
      }
      break;
    }
  }
  return winner && at ? { player: winner, at } : undefined;
}

/** Get free for the next touch, outside the retrieval race. In the
 * defensive end leave the goalie his crease and protect the near post.
 * On the opposite side the late forward stays inside the dots for a return. */
export function nextTouch(at: Dot, d: number, side: number) {
  const adv = at.x * d;
  if (adv < -RINK.dotX) return { x: -d * 22, z: side * clamp(Math.abs(at.z) * 0.36, 1.9, 3.8) };
  const inside = side * clamp(Math.abs(at.z) - 3.4, -3.1, 7.8);
  return insideRink(at.x - d * (adv > RINK.blueLine ? 3.7 : 2.4), inside, 0.74);
}


// A loose puck in front of goal takes precedence over screening and boxing
// out. Keep one blade from each side on the recovery, with one outlet per
// side. The other skaters retain their normal lanes.
export type CreaseReach = {
  from: Dot;
  blade: Dot;
  target: Dot;
  load: number;
  defending: boolean;
};

export function inScramble(puck: Dot & {y:number}) {
  const depth=RINK.goalLine-Math.abs(puck.x);
  return depth>=0 && depth<=4.9 && Math.abs(puck.z)<3.65 && puck.y<.46;
}

export function chaseCrease(bodies:SkaterBody[], spots:Map<string,Dot>, puck:Dot & {y:number},
    flight:Flight|undefined, defending:number, eligible:(b:SkaterBody)=>boolean) {
  const end=Math.sign(puck.x);
  const path=looseRoute(puck,flight).slice(0,4);
  const leads=new Map<SkaterBody,Dot>();
  for(const side of [0,1]){
    const skaters=bodies.filter(b=>!b.goalie && b.side===side && eligible(b));
    // A skater on the back of the cage needs to round the post first.
    const clear=skaters.filter(b=>!netContact(b,puck));
    const pool=clear.length?clear:skaters;
    const race=readRace(pool,path,pool.find(b=>b.creaseReach)?.id);
    if(!race)continue;
    const {player:b,at}=race;
    const dx=b.x-at.x,dz=b.z-at.z,dist=Math.hypot(dx,dz);
    const seal=side===defending;
    const flank=Math.sign(dz||puck.z||1);
    // Brake outside the pad, with the blade in front of the skates.
    const radius=.68/Math.max(.18,dist);
    const x=end*Math.min(RINK.goalLine-.52,end*(at.x+dx*radius));
    spots.set(b.id,insideRink(x,at.z+dz*radius,.68));
    leads.set(b,at);
    const watch=skaters.filter(o=>o!==b).sort((a,b)=>
      Math.hypot(a.x-at.x,a.z-at.z)-Math.hypot(b.x-at.x,b.z-at.z))[0];
    if(!watch)continue;
    // The second forward attacks the far post, the second defender
    // stays goal-side between that stick and the keeper.
    const weak=-Math.sign(Math.abs(at.z)>.38?at.z:flank);
    const lane=seal?1.12:1.9;
    spots.set(watch.id,{x:end*(RINK.goalLine-lane),z:weak*(seal?1.06:1.51)});
  }
  return leads;
}

// The physical sweep and the animation use the same two world-space
// samples. A reaching stick cannot tunnel through the back of the net.
export function reachCrease(b:SkaterBody, old:Dot, from:Dot, target:Dot, defending:boolean, dt:number):CreaseReach|undefined {
  const dx=target.x-b.x,dz=target.z-b.z;
  const gap=Math.hypot(dx,dz);
  if(gap>2.65 || netContact(b,target))return;
  const load=clamp((2.65-gap)/1.34,0,1);
  const extent=Math.min(1,(.74+.39*load)/Math.max(.001,gap));
  const ax=from.x-old.x,az=from.z-old.z;
  const sx=dx*extent-ax,sz=dz*extent-az;
  const travel=Math.min(1,dt*5.7/Math.max(.001,Math.hypot(sx,sz)));
  const blade={x:b.x+ax+sx*travel,z:b.z+az+sz*travel};
  if(netContact(b,blade) || netContact(from,blade))return;
  return {from,blade,target:{x:target.x,z:target.z},load,defending};
}
