import { closestOnPath, OPENING_WIDTH, netContact } from "./goalGeometry";
import { clamp } from "./random";
import { RINK, type Dot } from "./rink";

type Moving = Dot & { vx: number; vz: number };
type Option = {
  target: Dot;
  mate: { id: string };
  space: number;
  laneGap: number;
  length: number;
};

// On a controlled reception, look beyond the player who sent the puck.
// The third man must have space both to collect the feed and to get his
// stick through a real shooting lane. Never turn down an open close shot.
export function insideRelay<T extends Option>(
  lanes: readonly T[], from: Dot, d: number, keeper: Moving,
  defence: readonly Moving[], passer: string, shootingLane: number,
) {
  const depth=RINK.goalLine-from.x*d;
  const range=Math.hypot(depth,from.z);
  if (range<4 || (shootingLane>.78 && range<8.5 && Math.abs(from.z)<3.8)) return;
  let best: T|undefined, score=0;
  for (const lane of lanes) {
    const {target:p,mate,length,laneGap,space}=lane;
    const goal=RINK.goalLine-p.x*d;
    if (mate.id===passer || length<2.1 || length>13.5 || laneGap<1.17 || space<1.57 ||
        goal<1.35 || goal>8.6 || Math.abs(p.z)>4.3 || Math.abs(p.z)>goal*1.35 ||
        netContact(from,p) || closestOnPath(from,p,keeper).gap<1.22) continue;
    const seam=p.z*from.z<0 && Math.abs(p.z-from.z)>3;
    const gain=range-Math.hypot(goal,p.z);
    if (!seam && gain<1.35) continue;
    const post={x:d*RINK.goalLine,z:-Math.sign(keeper.z || 1)*.52};
    const arrival=.24+length/16;
    let room=2;
    for(const b of defence){
      const cover=closestOnPath(p,post,{x:b.x+arrival*b.vx,z:b.z+arrival*b.vz});
      if(cover.t<.98) room=Math.min(room,cover.gap);
    }
    if(room<.67)continue;
    const value=room+Math.min(3,space)*.38+.23*gain+(seam?1.6:0)-length*.11;
    if(value>score){score=value;best=lane}
  }
  return best;
}

// A set penalty-kill goalie expects the puck on the perimeter. The read
// breaks down as he slides or the view through his own box closes.
export function boxRead(square:number, lateralSpeed:number, movement:number) {
  const set=clamp(1-Math.abs(lateralSpeed)/3.6,0,1);
  return (.71+.29*square)*(.5+.5*set)*(1-.32*clamp(movement-1,0,1));
}

// A goalie can follow the first pass with one push. A second touch
// inside the recovery window exposes the far pad. A slow return up
// the boards, a stationary catch and a set keeper erase that advantage.
export function lateralRecovery(movement:number, quality:number, square:number, speed:number) {
  const follow=clamp((movement-1)/.53,0,1);
  const displaced=Math.max(1-square,clamp(Math.abs(speed)/3.2,0,1));
  return follow*clamp(quality*3.1,0,1)*(.51+.49*displaced);
}

// Extra time lost by the short-handed goalie when the puck changes lanes.
// One screen and one rebound can coincide, but there is only one recovery.
export function powerFinish(angle:number, control:number, recovery:number,
  screen:boolean, rebound:boolean, clockRate:1|2) {
  const seam=.105*angle*control+.15*recovery;
  const traffic=(screen?.038:0)+(rebound?.034:0);
  if(clockRate===1)return (seam+traffic)*.45;
  return seam+traffic+Math.min(.095,.53*seam+(screen?.032:0)+(rebound?.032:0));
}

// The pivot is a third man rather than a return to the last passer.
// Read the bench call on every decision. A blank lane is a cue to hold
// the puck, not permission to force a pass through the nearest defender.
export function findPivot<T extends Option>(
  lanes: T[], from: Dot, d: number, plan: import("./coaching").AttackPlan,
  previous: string | undefined, risk: number, defender: (id:string)=>boolean,
) {
  let best: T | undefined, score = 0;
  for (const lane of lanes) {
    const {mate, target, space, length, laneGap} = lane;
    const x = target.x*d, width = Math.abs(target.z);
    if (mate.id===previous || x<RINK.blueLine+1.6 || x>RINK.goalLine-.75 ||
        length<3.2 || length>12.5+3*risk || space<2.55-risk ||
        laneGap<1.78-risk*.56 || netContact(from,target)) continue;
    const hinge = defender(mate.id) && x<18;
    const inside = x>17.5 && width<4.6;
    const switchSide = from.z*target.z<0 && Math.abs(from.z-target.z)>5;
    const flank = width>5.6 && x>14;
    // A winger sealed against the boards can drop to the third forward
    // above the hash marks, then peel off the wall for a return feed.
    const shortCycle = Math.abs(from.z)>4.6 && width>3.5 && from.z*target.z>0 &&
      length<9 && x<from.x*d-1.6 && x>13;
    const scoreCall = plan==="high" && hinge ? 6 :
      plan==="wide" && flank ? 5 : plan==="slot" && inside ? 6 : 0;
    if (!scoreCall && !inside && !switchSide && !shortCycle && !(hinge && from.x*d>15)) continue;
    const value = scoreCall + (inside ? 3 : 0) + (switchSide ? 2 : 0) +
      Math.min(laneGap,3) + .6*Math.min(space,4) - length*.16;
    if(value>score){score=value;best=lane}
  }
  return best;
}

// The same read is used both before a pass (predicted blade) and at
// reception (actual contact). A bad pass can cost the shooting window.
export function finishRoute(
  from: Dot,
  target: Dot,
  d: number,
  returning: boolean,
) {
  const x = target.x * d,
    side = Math.abs(target.z),
    depth = RINK.goalLine - x;
  if (depth < 1.1 || depth > 9.5 || side > 5.6 || side > depth * 1.65) return;
  const lateral = Math.abs(from.z - target.z);
  const gain = (target.x - from.x) * d;
  if (from.z * target.z < 0 && (lateral >= 4 ||
      (lateral >= 1.95 && depth < 5.2 && from.x * d > RINK.goalLine - 6.5 &&
       Math.abs(target.z) > .6 && gain > -2.2))) return "seam";
  // A low pivot can slip a short pass back out to the hash marks, even
  // when both sticks remain on the same side of the crease.
  if (from.x * d > RINK.goalLine - 1.65 && Math.abs(from.z) > 2.3 &&
      side < 2.4 && gain < -1.6 && lateral > 1.3 && depth < 6.8)
    return "cutback";
  if (side < 4.2 && gain < -1.35 && Math.abs(from.z) > side + 1.25)
    return "cutback";
  if (returning && side < 4.6 && (gain > 1.3 || lateral > 2.65))
    return "return";
  if (
    side < 3.65 &&
    (gain > 2.4 || lateral >= 2.8) &&
    Math.abs(from.z) > side + 1
  )
    return "slot";
}

// A two-on-one can finish with a very short slip pass across the paint.
// Only give up the carrier's own shot once the goalie commits to his post.
// Check the actual low lane as well as the projected shot at the far post.
export function backDoor<T extends Option>(
  lanes: readonly T[], origin: Dot, d: number, keeper: Moving, defence: readonly Moving[],
) {
  const depth = RINK.goalLine - origin.x * d;
  if (depth < .4 || depth > 7 || Math.abs(origin.z) < .9 ||
      (keeper.z + .1 * keeper.vz) * Math.sign(origin.z) < .29) return;
  let best: T | undefined, top = 0;
  for (const lane of lanes) {
    const p = lane.target;
    if (p.z * origin.z >= 0 || Math.abs(p.z) > 3.25 || lane.space < 1.28 ||
        lane.laneGap < 1 || lane.length > 10 || RINK.goalLine - p.x * d > 5.2 ||
        finishRoute(origin, p, d, false) !== "seam" ||
        closestOnPath(origin, p, keeper).gap < 1.16 || netContact(origin, p)) continue;
    const post = { x: d * RINK.goalLine, z: Math.sign(p.z) * .58 };
    const arrival = lane.length / 17 + .09;
    let room = 2;
    for (const b of defence) {
      const t = arrival + .1 * closestOnPath(p, post, b).t;
      const cover = closestOnPath(p, post, { x: b.x + t*b.vx, z: b.z + t*b.vz });
      room = Math.min(room, cover.gap);
    }
    const value = room + Math.min(lane.space, 3) * .4 - lane.length * .12;
    if (room >= .64 && value > top) { top = value; best = lane; }
  }
  return best;
}

// Evaluate the second leg too. An open stick on the far side is little
// help if the only way to get the shot through is over a defender's feet.
export function findSetup<T extends Option>(
  lanes: readonly T[],
  origin: Dot,
  d: number,
  keeper: Moving,
  defence: readonly Moving[],
  prior: string | undefined,
  creator: number,
) {
  const depth = RINK.goalLine - origin.x * d;
  if (depth > 15 || (depth > 0 && depth < 4 && Math.abs(origin.z) < 2.05))
    return;
  let best: T | undefined,
    top = 0;
  for (const l of lanes) {
    if (l.length > 16.5 || l.space < 1.2 || l.laneGap < 1.04 - 0.18 * creator)
      continue;
    const route = finishRoute(origin, l.target, d, l.mate.id === prior);
    if (!route || closestOnPath(origin, l.target, keeper).gap < 1.2) continue;
    const toNet = RINK.goalLine - l.target.x * d;
    const post = { x: d * RINK.goalLine, z: Math.sign(l.target.z || 1) * 0.62 };
    const range = Math.hypot(toNet, l.target.z);
    const angle = toNet / range;
    if (
      angle < 0.58 ||
      (Math.abs(origin.z) < 2.6 && depth > 0 && toNet >= depth - 1.5)
    )
      continue;
    let room = 2;
    for (const b of defence) {
      const cover = closestOnPath(l.target, post, {
        x: b.x + 0.35 * b.vx,
        z: b.z + 0.35 * b.vz,
      });
      if (cover.t < 0.96) room = Math.min(room, cover.gap);
    }
    if (room < 0.45) continue;
    const shift =
      route === "seam"
        ? 1.5 + clamp(-Math.sign(l.target.z) * keeper.z, -0.6, 1)
        : 0;
    const value =
      shift +
      (prior === l.mate.id ? 0.75 : 0) +
      (8 - range) * 0.43 +
      angle * 2 +
      room * 0.55 +
      Math.min(l.space, 3) * 0.35 +
      Math.min(l.laneGap, 2) * 0.55 -
      l.length * 0.075;
    if (value > top) {
      top = value;
      best = l;
    }
  }
  return best;
}

// High triangle or low cycle. Read the next lane at the time the
// *second* pass could reach it. The receiver makes a fresh decision
// after the catch; this never books a pass or grants a free assist.
export function findTriangle<T extends Option>(
  lanes: readonly T[], origin: Dot, d: number, keeper: Moving,
  defence: readonly Moving[], prior: string | undefined, runners: readonly T[],
) {
  const high = origin.x*d < 17 && Math.abs(origin.z)<6;
  const low = origin.x*d >= 17 && Math.abs(origin.z)>4;
  if (!high && !low) return;
  let best: T | undefined, score=0;
  for (const pivot of lanes) {
    const p=pivot.target;
    if (pivot.mate.id===prior || pivot.length>13.5 || pivot.space<1.85 ||
        pivot.laneGap<1.15 || Math.abs(p.z)<3 || Math.abs(p.z)>9 ||
        (high ? p.x*d<16 || p.x*d>21 : p.x*d<23.5 || p.z*origin.z<0)) continue;
    for (const runner of runners) {
      const to=runner.target;
      if (runner.mate.id===pivot.mate.id || runner.space<1.35 ||
          Math.abs(to.z)>3.5 || to.x*d<19.2 || to.x*d>24.6 ||
          (high && p.z*to.z>=0) || !finishRoute(p,to,d,false) ||
          closestOnPath(p,to,keeper).gap<1.28 || netContact(p,to)) continue;
      const length=Math.hypot(p.x-to.x,p.z-to.z);
      if (length<2.2 || length>11.8) continue;
      const wait=Math.min(.57,.12+pivot.length/17);
      let clear=3;
      for (const b of defence) {
        const t=wait+closestOnPath(p,to,b).t*length/17;
        const defender={x:b.x+t*b.vx,z:b.z+t*b.vz};
        clear=Math.min(clear,closestOnPath(p,to,defender).gap);
      }
      if (clear<1.08 || clear<Math.min(2.4,runner.laneGap+.28)) continue;
      const value=clear+Math.min(pivot.space,3)*.65+Math.min(runner.space,3)*.5
        +Number(p.z*to.z<0)-.12*(pivot.length+length);
      if (value>score) { score=value; best=pivot; }
    }
  }
  return best;
}

// Use an unmarked wall player as the middle leg when the direct seam
// is closed. This is a read, not a queued second pass: on receipt the
// winger must check that the runner and both lanes are still open.
export function findRelay<T extends Option>(
  lanes: readonly T[],
  origin: Dot,
  d: number,
  keeper: Moving,
  defence: readonly Moving[],
  prior: string | undefined,
  runners: readonly T[],
) {
  if (origin.x * d < 10 || origin.x * d > 22 || Math.abs(origin.z) < 2.5)
    return;
  let best: T | undefined,
    score = 0;
  for (const wall of lanes) {
    const p = wall.target;
    if (
      wall.mate.id === prior ||
      wall.laneGap < 1.38 ||
      wall.space < 2.1 ||
      wall.length > 12.5 ||
      Math.abs(p.z) < 3.9 ||
      p.x * d < 14 ||
      p.x * d > 25
    )
      continue;
    for (const runner of runners) {
      if (
        runner === wall ||
        runner.target.x * d < 18 ||
        runner.space < 1.45 ||
        Math.abs(runner.target.z) > 4.1 ||
        runner.target.x * d > 24.5
      )
        continue;
      const to = runner.target;
      const route = finishRoute(p, to, d, false);
      if (!route || closestOnPath(p, to, keeper).gap < 1.35) continue;
      let gap = 3;
      for (const b of defence) {
        gap = Math.min(
          gap,
          closestOnPath(p, to, { x: b.x + 0.45 * b.vx, z: b.z + 0.45 * b.vz })
            .gap,
        );
      }
      if (gap < 1.28 || (runner.laneGap > 1.3 && gap < runner.laneGap + 0.6))
        continue;
      const value =
        gap +
        Math.min(3, wall.space) +
        Number(route === "seam") -
        wall.length * 0.13;
      if (value > score) {
        best = wall;
        score = value;
      }
    }
  }
  return best;
}

// Swept contact reports the radius at first entry, even on a pass
// that is heading straight at the middle of the receiver's blade.
// Use the remaining lateral error in the receiver's moving frame.
export function bladeMiss(
  offsetX: number,
  offsetZ: number,
  vx: number,
  vz: number,
) {
  const closing = offsetX * vx + offsetZ * vz < 0;
  return closing
    ? Math.abs(offsetX * vz - offsetZ * vx) /
        Math.max(0.001, Math.hypot(vx, vz))
    : Math.hypot(offsetX, offsetZ);
}

// Outside the padded body a moving keeper has only the extremities
// left. Allow a full extension down low, less reach above the pads.
export function uncoveredLane(gap: number, height: number, slide: number) {
  const reach = height < 0.24 ? 0.95 : height < 0.92 ? 0.87 : 0.78;
  const extension = clamp((gap - 0.31) / (reach - 0.31), 0, 1);
  return (
    extension *
    (0.28 +
      0.72 * extension +
      0.32 * (1 - extension) * clamp(Math.abs(slide) / 2, 0, 1))
  );
}

// Pick a post by measuring the gap at the keeper's actual depth. A
// cross-crease feed can leave the short side wide open; a goalie who
// pushed across too early can instead get beaten against the slide.
export function finishAim(
  origin: Dot,
  d: number,
  keeper: Moving,
  defenders: readonly Dot[],
  accuracy: number,
  pressure: number,
  error: number,
) {
  const depth = Math.max(0.1, RINK.goalLine - d * origin.x);
  const travel = clamp(((keeper.x - origin.x) * d) / depth, 0, 1);
  const slide = keeper.z + clamp(keeper.vz * 0.09, -0.29, 0.29);
  const corner = OPENING_WIDTH / 2 - 0.29;
  const score = (z: number) => {
    const lane = origin.z + (z - origin.z) * travel;
    let gap = Math.abs(lane - slide);
    const post = { x: d * RINK.goalLine, z };
    for (const b of defenders) {
      const cover = closestOnPath(origin, post, b);
      if (cover.t > 0.02 && cover.t < 0.98)
        gap -= Math.max(0, 0.63 - cover.gap) * 2;
    }
    return gap;
  };
  const diff = score(corner) - score(-corner);
  const side =
    Math.abs(diff) < 0.04 ? Math.sign(origin.z || 1) : Math.sign(diff);
  const spread = clamp(
    0.55 +
      (82 - accuracy) * 0.016 +
      0.048 * depth +
      0.55 * Math.max(0, 2 - pressure),
    0.5,
    2.35,
  );
  // With the goalie stranded at the other post, leave room for
  // error inside the iron rather than trying to pick the very edge.
  const exposed = clamp((Math.abs(diff) - 0.35) / 0.8, 0, 1);
  return (
    side * (corner - 0.105 * exposed) + error * spread * (1 - 0.22 * exposed)
  );
}
