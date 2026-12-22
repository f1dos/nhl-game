import {test} from "node:test";
import assert from "node:assert/strict";
import {EntryLane} from "../src/engine/scoringLane";
import {validTransition,transitionRoutes,transitionMatchup,patternPass} from "../src/engine/transition";
import type {SkaterBody} from "../src/engine/spatialMatch";
import type {Team} from "../src/engine/types";
import {RINK} from "../src/engine/rink";

test("the five-on-five plan survives validation and influences both simulations",()=>{
  const plan={rush:"middle",regroup:"hinge",finish:"pull"} as const;
  assert.ok(validTransition(plan));
  assert.ok(validTransition({}));
  assert.ok(!validTransition({...plan,finish:"automaticGoal"}));
  const team=(transition:unknown)=>({tactics:{transition,forecheck:"1-3-1"}} as Team);
  assert.deepEqual(transitionMatchup(team({}),team({})),{control:0,volume:0,danger:0});
  assert.ok(transitionMatchup(team(plan),team({})).danger>0);
  assert.ok(patternPass(plan,0,4,-3,true,-2,false)>0);
  assert.ok(patternPass(plan,0,4,-3,true,-2,true)<0);
});
for(const d of [1,-1]){
  const body=(x:number,z:number,id:string)=>({id,x:x*d,z,vx:7*d,vz:0,side:0,goalie:false} as SkaterBody);
  test("support stays onside then separates F2 and F3 "+d,()=>{
    const wing=body(2,-7,"f1"),center=body(0,0,"f2"),trailer=body(-3,6,"f3"),def=body(1,5,"D");
    const spots=new Map();
    transitionRoutes({regroup:"hinge"},spots,wing,[center,trailer],[def],d,center,true);
    assert.ok(spots.get("D").x*d<wing.x*d);
    assert.ok([...spots.values()].every(s=>s.x*d<RINK.blueLine));
    wing.x=14*d;
    assert.equal(transitionRoutes({rush:"delay"},spots,wing,[center,trailer],[def],d,center,true),"f2");
    assert.ok(spots.get("f2").x*d>20 && spots.get("f3").x*d<14);
    assert.ok(spots.get("f1").z< -7);
  });
  test("skater shows one side and pulls across a goalie without driving through the pad "+d,()=>{
    const skater=body(14,1.3,"forward"),keeper={...body(25,.65,"goalie"),goalie:true,side:1 as const,vx:0};
    for(const mode of ["read","pull","early"] as const){
      const lane=new EntryLane();
      skater.x=14*d;
      lane.read(0,skater,d,[keeper],true,84,1,mode);
      skater.x=19.4*d;
      lane.read(.72,skater,d,[keeper],true,84,1,mode);
      if(mode==="early"){assert.equal(lane.move(skater.id),undefined);continue}
      const first=lane.target(skater,d)!;
      skater.x=22.5*d;
      lane.read(1.25,skater,d,[keeper],true,84,1,mode);
      const late=lane.target(skater,d)!;
      assert.ok(first.z>0 && late.z<0 && late.x*d<keeper.x*d-1.25);
      assert.ok(lane.shoulder(skater.id)<0);
      lane.read(1.4,undefined,d,[],false,84,1,mode);
      assert.equal(lane.move(skater.id),undefined);
    }
  });
  test("inside stick pressure and an empty net both cancel the move "+d,()=>{
    for(const opp of [[],[{...body(25,0,"g"),goalie:true,side:1 as const},{...body(20,1,"D"),side:1 as const}]]){
      const lane=new EntryLane(),s=body(15,.8,"carrier");
      lane.read(0,s,d,opp,true,87,1);
      s.x=19*d;
      lane.read(.6,s,d,opp,true,87,1);
      assert.equal(lane.move(s.id),undefined);
    }
  });
}