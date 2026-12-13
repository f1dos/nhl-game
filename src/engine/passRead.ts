import type { SkaterBody } from "./spatialMatch";
import { insideRink, type Dot } from "./rink";
import { clamp } from "./random";
import { ICE_DRAG } from "./puckPhysics";

type Skater = Dot & { vx: number; vz: number };

/** Project the glide a skater can actually carry through the release.
 * Lead a straight route further than a player checking up at the wall.
 * We have no knowledge of the next simulation ticks. */
export function delivery(
  origin: Dot,
  receiver: Skater,
  blade: Dot,
  speed: number,
  delay: number,
  route?: Dot,
) {
  const pace = Math.hypot(receiver.vx, receiver.vz);
  let forward = 1;
  if (route && pace > 0.35) {
    const dx = route.x - receiver.x,
      dz = route.z - receiver.z;
    const run = (dx * receiver.vx + dz * receiver.vz) / pace;
    forward = clamp(run / Math.max(1.2, pace * 0.68), 0, 1);
  }
  let x = blade.x,
    z = blade.z,
    flight = 0;
  // Two iterations: leading a rush increases the distance the pass travels.
  for (let i = 0; i < 2; i++) {
    const length = Math.hypot(x - origin.x, z - origin.z);
    const first = length / speed;
    const average = speed - 0.5 * first * (ICE_DRAG + 0.12 * speed);
    flight = clamp(length / Math.max(average, speed * 0.62), 0.06, 2.4);
    const t = delay + flight;
    const horizon = Math.min(t, 0.31 + forward * 0.55);
    const glide = horizon * (1 - (0.11 + 0.31 * (1 - forward)) * Math.min(1, horizon / 0.38));
    x = blade.x + receiver.vx * glide;
    z = blade.z + receiver.vz * glide;
  }
  return { aim: insideRink(x, z, 0.64), flight };
}

/** Relative motion between the pass and the competing stick. Pay
 * attention to a checker crossing the lane on the next stride, not one
 * stationed there now but already leaving. The release delay matters.
 */
export function readSeam(origin: Dot, aim: Dot, flight: number, delay: number, opponents: SkaterBody[]) {
  let laneGap = 5,
    space = 6;
  for (const b of opponents) {
    const run = clamp(0.65 - delay, 0, flight);
    const portion = run / flight;
    const x = b.x + b.vx * delay - origin.x,
      z = b.z + b.vz * delay - origin.z;
    const sx = aim.x - origin.x,
      sz = aim.z - origin.z;
    // The defender keeps full velocity over the predictable part of a
    // route. Limiting velocity over the whole pass misses early crossings.
    const dx = sx * portion - b.vx * run,
      dz = sz * portion - b.vz * run;
    const t = clamp((x * dx + z * dz) / (dx * dx + dz * dz || 1), 0, 1);
    laneGap = Math.min(laneGap, Math.hypot(x - dx * t, z - dz * t));
    const bx = x + b.vx * run,
      bz = z + b.vz * run;
    if (portion < 1) {
      const late = clamp((bx * sx + bz * sz) / (sx * sx + sz * sz || 1), portion, 1);
      laneGap = Math.min(laneGap, Math.hypot(bx - sx * late, bz - sz * late));
    }
    space = Math.min(space, Math.hypot(bx - sx, bz - sz));
  }
  return { space, laneGap };
}
