import test from "node:test";
import assert from "node:assert/strict";
import {receiveGive,ReleaseFootwork} from "../src/ui/releaseFootwork";
import {SkatingEdges,SkatingStroke} from "../src/ui/skatingEdges";
import {saveMotion} from "../src/ui/goalieSave";

test("the hands give first, the knee absorbs the pass and the edge drives through the shot",()=>{
  assert(receiveGive(.28)>.99 && receiveGive(.17)<.6);
  for(const hz of [30,60,120])for(const reverse of [false,true]){
    const f=new ReleaseFootwork(),edges=new SkatingEdges(),s=new SkatingStroke();
    const dt=1/hz;
    for(let i=-hz;i<=hz;i++){
      const age=i*dt,side=reverse?-1:1;
      const shot=age>=-.2 && age<=.34 ? {age,tip:false,slap:false,reverse,wind:Math.max(0,1-Math.abs(age+.08)*10)}:undefined;
      const contact=age>=-.15?Math.max(0,.21-age):0;
      f.advance(dt,age<-.15?1:0,contact,.95,-side,undefined,1,shot);
      edges.advance(0,6,0,1,false,0,dt);
      s.advance(6,.5,0,0,edges,1,f.set,f.load,f.finish,dt);
      const left=s.runner(1),right=s.runner(-1);
      assert.equal(Math.min(left.lift,right.lift),0);
      assert(Math.hypot(left.x-right.x,left.z-right.z)>.22);
      if(i===0)assert(f.sink>.033 && f.set>.87 && s.drive<.32);
      if(i===Math.round(hz*.14)){
        assert(side*f.finish>.68);
        assert(s.runner(-side).lift>s.runner(side).lift);
        assert(side*s.transfer>0 && s.forward>0);
        const snapshot=JSON.stringify(f);
        f.advance(0,0,0,0,0,undefined,1,undefined);
        assert.equal(JSON.stringify(f),snapshot);
      }
    }
    assert(f.set<.001 && f.sink<.001 && s.drive>.7);
    f.reset();
    assert.equal(f.set+f.finish+f.sink+f.load,0);
  }
});
test("tip keeps both feet close to the ice, pass and slap have distinct follow-throughs",()=>{
  function step(type:string){
    const f=new ReleaseFootwork();
    for(let i=-18;i<8;i++){
      const age=i/60;
      const common={age,wind:Number(i<0)};
      f.advance(1/60,0,0,0,1,type==="pass"?common:undefined,1,
        type==="pass"?undefined:{...common,tip:type==="tip",slap:type==="slap",reverse:false});
    }
    return f.finish;
  }
  assert(step("tip")<.12 && step("pass")>.29 && step("pass")<.55 && step("slap")>.82);
});
test("a goalie's eyes lead the outside pad and a rebound doesn't reopen the butterfly",()=>{
  for(const side of [-.9,.9]){
    const motion=(age:number,drop=0)=>saveMotion(age,.2,side,.12,1,1,false,drop);
    assert(motion(.061).compression>.95);
    assert(motion(.10).read>motion(.10).drop && motion(.10).slide>.5);
    assert.equal(motion(.2).flare,1);
    assert.equal(motion(.2).slide,0);
    assert.equal(motion(.10,1).compression+motion(.1,1).slide,0);
  }
});