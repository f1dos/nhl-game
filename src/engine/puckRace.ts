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
