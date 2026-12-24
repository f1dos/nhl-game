import type { SkaterBody } from "./spatialMatch";
import { RINK, type Dot } from "./rink";
import { sweptTouch } from "./puckPhysics";
import {
  netContact,
  crossbarContact,
  GOAL_HEIGHT,
  PUCK_RADIUS,
  POST_RADIUS,
} from "./goalGeometry";
import { readGoalLine } from "./goalLineRead";

type Puck = Dot & { y: number };
type Flight = { shooter: string; side: number; tipTarget?: string };
type Touch = {
  kind: "body" | "stick" | "tip";
  player: SkaterBody;
  t: number;
  centre: Dot;
};
const along = (a: Dot, b: Dot, t: number) => ({
  x: a.x + (b.x - a.x) * t,
  z: a.z + (b.z - a.z) * t,
});

/** Order competing contacts within a single skating tick. The route
 * beyond a successful tip no longer exists: test the deflected leg
 * against the remaining motion of the skaters, starting at 'elapsed'. */
export function shotContacts(
  from: Puck,
  to: Puck,
  flight: Flight,
  players: SkaterBody[],
  previous: Dot[],
  blades: Dot[],
  blade: (skater: SkaterBody) => Dot,
  elapsed = 0,
) {
  const events: Touch[] = [];
  for (let i = 0; i < players.length; i++) {
    const player = players[i];
    if (player.goalie || player.id === flight.shooter) continue;
    const start = elapsed ? along(previous[i], player, elapsed) : previous[i];
    // A knee-down block seals a little more ice, leaving room over
    // the shin. The added coverage follows the same pose as the rig.
    const seal = player.brace && player.side!==flight.side
      ? player.brace.weight * player.brace.depth : 0;
    const hit = sweptTouch(from, to, start, player, 0.24 + .094*seal, 0.76 - .064*seal);
    if (hit)
      events.push({
        kind: "body",
        player,
        t: hit.t,
        centre: along(start, player, hit.t),
      });
    const tip = player.id === flight.tipTarget;
    if (!tip && player.side === flight.side) continue;
    const end = blade(player);
    const begin = elapsed ? along(blades[i], end, elapsed) : blades[i];
    // A defender trailing a shot has only the taped edge and the toe.
    // The larger active reach is reserved for an intended, lifted tip.
    // A stick separating from an existing overlap cannot block it again.
    const stick = sweptTouch(
      from,
      to,
      begin,
      end,
      tip ? 0.46 : .116 + PUCK_RADIUS + .018,
      tip ? 0.48 : .14 + .07*seal,
    );
    if (stick && !stick.separating && (!hit || stick.t < hit.t)) {
      events.push({
        kind: tip ? "tip" : "stick",
        player,
        t: stick.t,
        centre: along(begin, end, stick.t),
      });
    }
  }
  if (!events.length) return events;
  // No stick can redirect a puck after its trailing edge has crossed,
  // nor after contact with the steel on the approach.
  const extent = Math.max(Math.abs(from.x), Math.abs(to.x));
  if (extent >= RINK.goalLine - POST_RADIUS - PUCK_RADIUS) {
    const net = netContact(from, to);
    const hitsRail =
      net &&
      from.y + (to.y - from.y) * net.t <= GOAL_HEIGHT + POST_RADIUS + 0.013;
    const stop = Math.min(
      hitsRail ? net.t : Infinity,
      crossbarContact(from, to, Math.sign(to.x))?.t ?? Infinity,
      readGoalLine(from, to)?.t ?? Infinity,
    );
    for (let i = events.length - 1; i >= 0; i--)
      if (events[i].t >= stop) events.splice(i, 1);
  }
  return events.sort((a, b) => a.t - b.t);
}
