import test from "node:test";
import {strict as assert} from "node:assert";
import {boardEdge} from "../src/engine/rink";
import {goalStyle,goalLens,flight,SEND,RECEIVE,clearGoalView} from "../src/ui/goalGlide";

test("Only a subset of confirmed goals gets the flip and a wider lens",()=>{
  assert.equal(goalStyle(undefined),"normal");
  assert.equal(goalStyle(.41),"flip");
  assert.equal(goalStyle(.57),"stride");
  assert.equal(goalStyle(.8),"normal");
  assert.equal(goalLens(.41,1.3),1);
  assert.equal(goalLens(.41,3.8),0);
  assert.equal(goalLens(.8,1.3),0);
});

test("The airborne interval is replay-stable and ends before the hug",()=>{
  assert.equal(flight(SEND),undefined);
  assert.equal(flight(RECEIVE),undefined);
  assert(RECEIVE<2.2);
  const mid=(SEND+RECEIVE)/2;
  for(const t of [mid,mid+.14,mid-.14]){
    const a=flight(t)!,dt=1/120;
    const acceleration=(flight(t+dt)!.rise-2*a.rise+flight(t-dt)!.rise)/dt**2;
    assert(Math.abs(acceleration+9.81)<1e-8);
    assert.deepEqual(flight(t),a);
  }
  assert(Math.abs(flight(mid)!.angle+Math.PI)<1e-8);
});

test("Both ends, either side glass and narrow screens clear the goal camera",()=>{
  for(const s of [-1,1])for(const w of [-1,1])for(const r of [4,6.43,10]){
    for(let i=0;i<80;i++){
      const target={x:s*(23-5*i/80),z:w*(2+8*i/80)};
      const eye={x:target.x-s*r*.6,z:target.z+w*r*.8};
      clearGoalView(eye,target);
      assert(boardEdge(eye.x,eye.z).distance>.81);
      assert(Math.abs(Math.hypot(eye.x-target.x,eye.z-target.z)-r)<.01);
    }
  }
});
