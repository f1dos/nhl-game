import assert from "node:assert/strict";
import type { SpatialMatch } from "../src/engine/spatialMatch";

// Begin with a settled attack, not a scramble after an opening faceoff.
// Coordinates are in the attacking team's frame. All motion, touches, shots
// and the replay itself are still computed by SpatialMatch.step().
export function startAttack(match: SpatialMatch, home: number[][], away: number[][], carrier: number) {
  const f = match.frame;
  const d = match["direction"](0);
  function place(side: number, spots: number[][]) {
    const unit = f.bodies.filter(b => b.side === side && !b.goalie);
    assert.equal(unit.length, spots.length);
    unit.forEach((b, i) => Object.assign(b, { x: spots[i][0] * d, z: spots[i][1], vx: 0, vz: 0 }));
    return unit;
  }
  const attack = place(0, home);
  place(1, away);
  f.stoppage = undefined;
  const owner = attack[carrier];
  Object.assign(f.puck, { x: owner.x + .53 * d, z: owner.z, vx: 0, vz: 0 });
  match["takePuck"](owner);
  match["trackShift"](0);
  match["decision"] = .1;
  return attack;
}
