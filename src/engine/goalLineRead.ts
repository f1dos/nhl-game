import type { Dot } from "./rink";
import { RINK } from "./rink";
import { GOAL_HALF_WIDTH, GOAL_HEIGHT, PUCK_RADIUS, POST_RADIUS } from "./goalGeometry";

type Puck = Dot & { y: number };

/** Crossing is a geometric property of a flight, including a rebound.
 * The far edge of the disc must travel through the mouth from the ice.
 * Starting behind the plane or passing through the side mesh never counts.
 * The caller resolves earlier post, bar, blocker and stick contacts first. */
export function readGoalLine(from: Puck, to: Puck) {
  const end = Math.sign(to.x);
  const x = end * (RINK.goalLine + PUCK_RADIUS);
  if (!end || (to.x - x) * end < 0 || (from.x - x) * end >= 0) return;
  const t = (x - from.x) / (to.x - from.x);
  const z = from.z + (to.z - from.z) * t;
  const y = from.y + (to.y - from.y) * t;
  if (
    Math.abs(z) >= GOAL_HALF_WIDTH - POST_RADIUS - PUCK_RADIUS ||
    y >= GOAL_HEIGHT - POST_RADIUS - 0.0127 ||
    y < 0
  )
    return;
  return { x, y, z, t, end };
}
