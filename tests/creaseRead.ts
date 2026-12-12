import {strict as assert} from "node:assert";
import {screenSide,seamRead} from "../src/engine/creaseRead";

for(const direction of [1,-1]){
  const keeper={x:-25*direction,z:0},puck={x:-16*direction,z:0};
  const skater=(depth:number,lateral:number)=>({x:keeper.x+direction*depth,z:-direction*lateral,goalie:false});
  assert.equal(screenSide(keeper,puck,[],direction,0),0);
  assert.equal(screenSide(keeper,puck,[skater(-.6,.1),skater(8.7,.1),skater(2,1.3)],direction,0),0);
  const mask=screenSide(keeper,puck,[skater(1.7,-.22)],direction,0);
  assert(mask>.65 && mask<1);
  assert.equal(screenSide(keeper,puck,[skater(1.7,.22)],direction,0),-mask);
  assert(screenSide(keeper,puck,[skater(1.7,.01)],direction,mask)>0);
  const pass={vx:-direction*2,vz:12,remaining:.45};
  const open=seamRead(5,-1.7,pass,direction,86,0);
  const screened=seamRead(5,-1.7,pass,direction,86,mask);
  assert(open.transfer===1 && open.z>0 && open.depth<5);
  assert(screened.z<open.z && screened.depth>=open.depth);
  assert(seamRead(5,-1.7,pass,direction,55,0).z<open.z);
  assert.equal(seamRead(5,-1.7,{...pass,vz:2},direction,86,0).transfer,0);
  assert.equal(seamRead(17,-1.7,pass,direction,86,0).transfer,0);
  assert.equal(seamRead(5,-1.7,{...pass,remaining:0},direction,86,0).z,-1.7);
  for(let i=0;i<80;i++){
    const v=(i-40)*.75;
    const seam=seamRead(4,0,{...pass,vz:v},direction,86,0);
    assert(Math.abs(seam.z)<=2.381);
    assert(Math.abs(v)<.001 || Math.sign(seam.z)===Math.sign(v));
  }
}
console.log("Screen clearance, mirrored sightlines, handoff load and 160 bounded pass reads passed.");
