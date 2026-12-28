import assert from "node:assert/strict";
import type { SpatialMatch } from "../src/engine/spatialMatch";
import { wallOffer } from "../src/engine/pointExchange";

// Start from a set offensive zone. Only the first pass is called here.
// Skating, interceptions, return decisions, shots, saves and replay are live.
export function setZoneDelivery(match: SpatialMatch, play: "switch" | "exchange") {
  const pp = play === "switch";
  const f = match.frame;
  const d = match["direction"](0);
  if (pp) {
    for (let i=0; f.stoppage && i<400; i++) match.step();
    assert.ok(!f.stoppage);
  } else f.stoppage = undefined;
  const skaters = f.bodies.filter(b=>!b.goalie && !b.side);
  const defence = (id:string) => Number(match["player"](id).pos === "D");
  skaters.sort((a,b)=>defence(b.id)-defence(a.id));
  const checkers = f.bodies.filter(b=>!b.goalie && b.side);
  const attack = pp ? [[18,6],[12,-2],[22,-3],[24,1],[17,-7]] : [[16,2],[12,-3],[19,8],[23,-2],[19,-6]];
  const coverage = pp ? [[13,5],[16,-6],[24,6],[12,-3]] : [[10,2],[13,-7],[21,-7],[25,-3],[25,7]];
  assert.equal(skaters.length,attack.length);
  assert.equal(checkers.length,coverage.length);
  for (const [i,b] of [...skaters,...checkers].entries()) {
    const [x,z] = i<5 ? attack[i] : coverage[i-5];
    Object.assign(b,{x:x*d,z,vx:0,vz:0});
  }
  const [sender,,receiver] = skaters;
  Object.assign(f.puck,{x:sender.x+.58*d,z:sender.z});
  match["takePuck"](sender);
  const at = match["skatingTime"] + (pp ? .4 : .3);
  match["pendingPass"] = {
    passer:sender.id, target:receiver.id, aim:{x:receiver.x,z:receiver.z}, speed:16, at,
    offer:pp ? undefined : wallOffer(sender,receiver,match["stickSides"].get(receiver.id)!),
  };
  match["decision"] = at;
  match["nextShot"][0] = 0;
}
