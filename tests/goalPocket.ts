import { strict as assert } from "node:assert";
import { insideNet, netDepth, nylonDeflection, PUCK_RADIUS } from "../src/engine/goalGeometry";
import { RINK } from "../src/engine/rink";

let count=0, deepest=0, fastest=0;
for(const end of [-1,1]) for(const y of [.013,.045,.099,.19,.3,.44,.60,.78,.96,1.08,1.17])
  for(const z of [-.84,-.63,-.21,0,.18,.39,.61,.84]){
    const entry={x:end*(RINK.goalLine+PUCK_RADIUS),y,z};
    let previous=entry;
    for(let i=0;i<361;i++){
      const t=i/240, position=insideNet(entry,t);
      const depth=end*position.x-RINK.goalLine;
      const mesh=netDepth(position.y,position.z);
      const offset=Math.hypot(position.y-y,position.z-z);
      const limit=mesh+nylonDeflection(mesh,position.y,offset,t);
      const v=240*Math.hypot(position.x-previous.x,position.y-previous.y,position.z-previous.z);
      assert.ok(v<26, "no single step faster than the launch");
      assert.ok(depth>=PUCK_RADIUS-1e-8 && depth<=limit-PUCK_RADIUS+1e-8,"between the goal line and the moving net");
      assert.ok(position.y>=.0127 && position.y<=entry.y+1e-8,"ice clearance");
      assert.ok(Math.abs(position.z)<=Math.abs(z)+1e-8);
      assert.equal(position.y,insideNet({...entry,x:-entry.x},t).y);
      if(!i)assert.ok(v<.000001);
      if(i===360)assert.ok(position.y<.014);
      deepest=Math.max(deepest,depth);
      fastest=Math.max(fastest,v);
      previous=position;count++;
    }
  }
console.log({count,deepest,fastest});
