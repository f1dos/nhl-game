import {test} from "node:test";
import assert from "node:assert/strict";
import {coverMotion,coverRoute,planCover} from "../src/engine/coverRush";
import type {SkaterBody} from "../src/engine/spatialMatch";

const body=(id:string,side:number,x:number,z:number,vx=0,goalie=false):SkaterBody=>({
  id,side,x,z,vx,goalie,vz:0
});
const d=(id:string)=>id.startsWith("D");

test("a covered puck draws near forwards, protected on each post without a swarm",()=>{
  const keeper=body("K",0,25,.15,0,true);
  const five=[keeper,body("D1",0,22,-.8),body("D2",0,22,1),body("C",0,19,-1),
    body("D3",1,23,1.2),body("F1",1,22.3,1,6),body("F2",1,22,-1.7),body("F3",1,17,1.5)];
  const plan=planCover(five,keeper,d);
  assert.deepEqual(plan.lanes.map(r=>r.id),["D2","F1","D1","F2"]);
  for(const lane of plan.lanes){
    const paired=plan.lanes.find(r=>r.id===lane.rival)!;
    assert.equal(paired.rival,lane.id);
    assert.equal(paired.lane,lane.lane);
    assert.notEqual(paired.guard,lane.guard);
    const stop=coverRoute(plan,lane,1.53);
    assert.ok(Math.hypot(stop.x-plan.x,stop.z-plan.z)>1.02);
    const exit=coverRoute(plan,lane,2.7);
    assert.ok(exit.x<stop.x);
    assert.ok(Math.abs(exit.z-plan.z)>Math.abs(stop.z-plan.z));
    if(lane.guard)assert.ok(stop.x>coverRoute(plan,paired,1.53).x);
  }
  const mirrored=five.map(b=>({...b,x:-b.x,vx:-b.vx}));
  const mirror=planCover(mirrored,mirrored[0],d);
  assert.deepEqual(mirror.lanes,plan.lanes);
  for(const t of [0,.5,1.6,2.5]){
    const target=coverRoute(plan,plan.lanes[1],t);
    assert.deepEqual(coverRoute(mirror,mirror.lanes[1],t),{...target,x:-target.x});
  }
});

test("no reaching into empty space, late cross-ice chase or pursuit by a goalie",()=>{
  const k=body("K",0,-25,-.2,0,true);
  const plan=planCover([k,body("K2",1,-23,.1,0,true),body("F1",1,-2,.15),
    body("D3",1,-22,.3),body("C",0,-22,-1)],k,d);
  assert.deepEqual(plan.lanes.map(r=>r.id),["C"]);
  const guard=plan.lanes[0];
  assert.equal(coverMotion(guard,1.2,4,1.3).contact,0);
  assert.equal(coverMotion(guard,0,.84,1.3).contact,0);
  assert.equal(coverMotion(guard,2.7,.84,1.3).contact,0);
  assert.ok(coverMotion(guard,1.1,.84,1.3).contact>.98);
  assert.equal(planCover([k],k,d).lanes.length,0);
});
