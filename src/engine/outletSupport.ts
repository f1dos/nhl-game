import type { SkaterBody as Body } from "./spatialMatch";
import { insideRink, RINK, type Dot } from "./rink";
import { clamp } from "./random";
import { closestOnPath, netContact } from "./goalGeometry";

const dist = (a: Dot, b: Dot) => Math.hypot(a.x - b.x, a.z - b.z);
const lead = (a: Body, t: number) => ({ x: a.x + a.vx * t, z: a.z + a.vz * t });
function closest(players: Body[], to: Dot, prior?: string) {
  let cost = Infinity,
    winner: Body | undefined;
  for (const p of players) {
    const c = dist(to, lead(p, 0.32)) - (p.id === prior ? 1.95 : 0);
    if (c < cost || (c === cost && winner && p.id < winner.id)) {
      winner = p;
      cost = c;
    }
  }
  return winner;
}

/** One skater shows on the half-wall, another swings low through the dots,
 * and only the weak wing stretches. Do not recall the bench or override
 * coach assignments. Keep a role until another player has a clear head start. */
export class OutletSupport {
  private low?: string;
  private swing?: string;
  private high?: string;
  private shadow?: string;
  reset() {
    this.low = this.swing = this.high = this.shadow = undefined;
  }
  breakout(
    spots: Map<string, Dot>,
    forwards: Body[],
    defence: Body[],
    puck: Dot,
    d: number,
    side: number,
    opponents: Body[],
  ) {
    if (forwards.length < 2) return;
    const at = (x: number, z: number) => insideRink(x * d, z * side, 0.88);
    const x = puck.x * d,
      wall = Math.abs(puck.z);
    const open = at(Math.max(-21, x + 5.4), clamp(wall + 2.6, 6.45, 9.7));
    const centre = at(Math.max(-19, x + 4.1), clamp(wall - 4.9, -1.7, 3.8));
    const near = closest(forwards, open, this.low)!;
    this.low = near.id;
    const support = closest(
      forwards.filter((b) => b !== near),
      centre,
      this.swing,
    )!;
    this.swing = support.id;
    const far = forwards.find((b) => b !== near && b !== support);
    const closed = opponents.some((o) => closestOnPath(puck, open, lead(o, 0.24)).gap < 1.6);
    // If forecheck seals the wall, curl underneath the near winger
    // instead of expecting a pass straight through that forechecker.
    if (closed && x > -24) {
      open.x += d * 1.9;
      centre.x -= d * 1.25;
    }
    spots.set(near.id, open);
    spots.set(support.id, centre);
    if (far) spots.set(far.id, at(Math.max(-12, x + 11.5), -6.7));
    const weak = closest(defence, at(x, -6.8));
    if (weak) {
      // A low D-to-D reverse stays off the back of the cage.
      let back = at(Math.max(-24, x - 3.85), -5.3);
      if (netContact(puck, back)) back = at(-28.5, -4.1);
      spots.set(weak.id, back);
    }
    const strong = defence.find((b) => b !== weak);
    if (strong) spots.set(strong.id, at(Math.max(-23, x - 4.2), 3.7));
  }

  /** The strong point above the dots is the safe return if the opposing D takes
   * the inside lane. The weak point slides toward the middle for cover. */
  halfWall(spots: Map<string, Dot>, defence: Body[], puck: Dot, d: number, side: number) {
    if (defence.length !== 2) return;
    const x = d * puck.x;
    const t = clamp((x - 13) / 5, 0, 1) * clamp((Math.abs(puck.z) - 4) / 3, 0, 1);
    if (!t) return;
    const rim = { x: d * clamp(x - 5, 10.2, 17), z: side * 8.15 };
    const near = closest(defence, rim, this.high)!;
    const cover = defence.find((b) => b !== near)!;
    this.high = near.id;
    const high = spots.get(near.id)!,
      weak = spots.get(cover.id)!;
    high.x += (rim.x - high.x) * t;
    high.z += (rim.z - high.z) * t;
    weak.x += (d * 12.3 - weak.x) * t;
    weak.z += (-side * 3.2 - weak.z) * t;
  }

  /** On the defending side, one high forward gets inside the likely
   * release man. Stay above the dots instead of joining a crease battle. */
  seam(spots: Map<string, Dot>, forwards: Body[], attackers: Body[], puck: Dot, d: number) {
    if (forwards.length < 2 || Math.abs(puck.z) < 3 || puck.x * d < 13) return;
    let best = Infinity,
      at: Dot | undefined;
    for (const a of attackers) {
      const target = lead(a, 0.22),
        x = target.x * d;
      if (x < 8 || x > 18.6 || target.z * puck.z < 0 || dist(target, puck) < 4.4) continue;
      const score = dist(puck, target) - 0.5 * x;
      if (score >= best) continue;
      best = score;
      const f = clamp(2.6 / dist(target, puck), 0.16, 0.41);
      at = {
        x: d * clamp(x + (puck.x * d - x) * f, 12, 18.3),
        z: clamp(target.z + (puck.z - target.z) * f, -8.4, 8.4),
      };
    }
    if (!at) return;
    const wing = closest(forwards, at, this.shadow)!;
    if (dist(wing, at) > 8.1) return;
    this.shadow = wing.id;
    const centre = spots.get(forwards[0].id)!;
    if (wing === forwards[0]) spots.set(forwards[1].id, centre);
    spots.set(wing.id, at);
  }
}
