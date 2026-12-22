import type { SkaterBody } from "./spatialMatch";
import type { Dot } from "./rink";
import { RINK } from "./rink";
import { clamp } from "./random";

const net = RINK.goalLine;

/** When the penalty killer closes on the half wall, turn along the
 * wall on the open side of his shoulder. Keep travelling once the
 * checker is level rather than reversing on consecutive reads. */
export function wallEscape(
  carrier: SkaterBody,
  d: number,
  opponents: SkaterBody[],
) {
  const depth = carrier.x * d,
    side = Math.sign(carrier.z);
  if (depth < 15.2 || depth > 24.4 || Math.abs(carrier.z) < 4.4) return;
  let gap = 3.45,
    checker: SkaterBody | undefined;
  for (const other of opponents) {
    if (other.goalie || other.side === carrier.side) continue;
    const distance = Math.hypot(carrier.x - other.x, carrier.z - other.z);
    if (distance < gap) {
      gap = distance;
      checker = other;
    }
  }
  if (!checker) return;
  const delta = (checker.x - carrier.x) * d;
  const step =
    Math.abs(delta) < 0.94 && Math.abs(carrier.vx) > 0.85
      ? Math.sign(carrier.vx) * d
      : delta > 0
        ? -1
        : 1;
  return {
    x: d * clamp(depth + step * 3.1, 14.7, 24.6),
    z:
      side *
      clamp(
        Math.abs(carrier.z) +
          (checker.z * side < Math.abs(carrier.z) ? 0.96 : -1.55),
        5.4,
        10.45,
      ),
  };
}

/** Read the approaching shot, not the eventual save result. The low
 * defender guards the edge of the pad while the other ties up a stick. */
export function padLane(
  puck: Dot,
  flight: { vx: number; vz: number },
  keeper: SkaterBody,
  d: number,
): Dot {
  const t = clamp((keeper.x - puck.x) / (flight.vx || d), 0, 0.45);
  const lateral = puck.z + flight.vz * t - keeper.z;
  return {
    x: d * 22.9,
    z: clamp(keeper.z + clamp(lateral * 2.9, -2.35, 2.35), -3.1, 3.1),
  };
}

/** Once a central carrier gets below the circles, the screen peels off to
 * the opposite post. Start the turn a stride early on a fast rush. */
export function leaveShootingLane(
  route: Dot,
  carrier: SkaterBody | undefined,
  d: number,
  flank: number,
): Dot {
  if (!carrier) return route;
  const entry = d * carrier.x + clamp(d * carrier.vx * 0.39, 0, 3.2);
  const centre = Math.abs(carrier.z + carrier.vz * 0.19);
  const drive =
    clamp((entry - 18.4) / 3.3, 0, 1) * clamp((5.1 - centre) / 2.5, 0, 1);
  const loaded = drive * drive * (3 - 2 * drive);
  return {
    x: route.x + (d * 22.25 - route.x) * loaded,
    z: route.z + (-flank * 3.52 - route.z) * loaded,
  };
}

/** Arrive as the half-wall player comes below the dots. A winger assigned
 * the seam waits outside the box on a high cycle; if the back door is
 * sealed, stop above the checker for a return instead of running past him. */
export function weakSideCut(
  lane: Dot,
  screen: Dot,
  puck: Dot,
  d: number,
  flank: number,
  defenders: SkaterBody[],
  force: boolean,
  possession: boolean,
): Dot {
  const lateral = clamp((Math.abs(puck.z) - 2.65) / 2.65, 0, 1);
  const low = clamp((d * puck.x - (possession ? 17 : 13.25)) / 4.7, 0, 1);
  const entry = low * lateral;
  if (!entry && !force) return lane;
  const closed = defenders.some((b) => {
    const x = d * (b.x + b.vx * 0.24);
    const z = -flank * (b.z + b.vz * 0.24);
    return x > 20.25 && x < net && z > 1.15 && z < 4.65;
  });
  const below = d * puck.x > net - 4.3;
  const wide = screen.z * flank < -1.05;
  // Arrive behind the marker as the pass arrives. If the defender
  // holds that post, stop above the hash marks for a cutback instead.
  const aimX = closed ? 19.35 : wide ? 20.25 : 23.65;
  const aimZ =
    below && !lateral ? flank * 4.4 : -flank * (closed || wide ? 4.05 : 2.12);
  const t = force ? 1 : entry * entry * (3 - 2 * entry);
  return {
    x: lane.x + (d * aimX - lane.x) * t,
    z: lane.z + (aimZ - lane.z) * t,
  };
}

/** Take the goal-side shoulder, not the attacker's centre. Keep skates
 * out of the paint. Slide the stick into a lateral feed as it arrives. */
export function lowShoulder(
  threat: SkaterBody,
  keeper: Dot,
  puck: Dot,
  d: number,
  flank: number,
  feed: boolean,
): Dot {
  const t = feed ? 0.23 : 0.16;
  const x = d * (threat.x + threat.vx * t);
  const z = threat.z + threat.vz * t;
  const inward = Math.sign(z || -flank);
  const weak = z * flank < -0.8 && Math.abs(puck.z) > 3.8;
  const depth = clamp(x + (weak && feed ? 0.51 : 0.89), 19.55, net - 1.22);
  const offset = clamp(Math.abs(z) * 0.32, 0.29, weak ? 0.82 : 0.64);
  const central = clamp((1.6 - Math.abs(z)) / 0.9, 0, 1);
  const lateral = clamp(
    z - inward * offset * (1 - central) + flank * 0.41 * central,
    -4.18,
    4.18,
  );
  const outsidePad = Math.abs(lateral - keeper.z) < 1.02;
  return {
    x: d * (outsidePad ? Math.min(depth, d * keeper.x - 0.96) : depth),
    z: lateral,
  };
}

/** An actual screen must cut off the view from the mask to the release.
 * The shooter, players behind the goalie's pads and players standing to
 * the side of a sharp-angle shot cannot screen the goalie. */
export function releaseScreen(
  keeper: SkaterBody | undefined,
  shooter: SkaterBody,
  puck: Dot,
  players: SkaterBody[],
  d: number,
): boolean {
  if (!keeper) return false;
  const x = keeper.x - puck.x,
    z = keeper.z - puck.z;
  const distance = Math.hypot(x, z);
  if (distance < 1.6 || x * d < 0.8) return false;
  return players.some((b) => {
    if (b.goalie || b === shooter) return false;
    const dx = keeper.x - b.x,
      dz = keeper.z - b.z;
    const depth = (x * dx + z * dz) / distance;
    return (
      depth > 0.28 &&
      depth < Math.min(5.5, distance - 1.1) &&
      Math.abs(dx * z - dz * x) < 0.62 * distance
    );
  });
}
