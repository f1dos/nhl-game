import test from "node:test";
import {strict as assert} from "node:assert";
import * as THREE from "three";
import {RINK} from "../src/engine/rink";
import {crossbarContact, GOAL_HALF_WIDTH, GOAL_HEIGHT, netContact, POST_RADIUS, PUCK_RADIUS} from "../src/engine/goalGeometry";
import {readGoalLine} from "../src/engine/goalLineRead";
import {installGoals} from "../src/ui/goalCage";

test("the puck clears the inside of a six by four foot opening at either end",()=>{
  assert(Math.abs(2*(GOAL_HALF_WIDTH-POST_RADIUS)-1.8288)<1e-8);
  assert(Math.abs(GOAL_HEIGHT-POST_RADIUS-1.2192)<1e-8);
  for(const end of [-1,1]) for(const lane of [-1,1]){
    const shot=(z:number,y:number)=>[-.3,.04].map(dx=>({x:end*(RINK.goalLine+dx),z:lane*z,y}));
    const side=.9144-PUCK_RADIUS, top=1.2192-.0127;
    const [a,b]=shot(side-.002,.5);
    assert(!netContact(a,b) && readGoalLine(a,b));
    const [c,d]=shot(side+.002,.5);
    assert(netContact(c,d) && !readGoalLine(c,d));
    const [e,f]=shot(0,top-.002);
    assert(!crossbarContact(e,f,end) && readGoalLine(e,f));
    const [g,h]=shot(0,top+.002);
    assert(crossbarContact(g,h,end) && !readGoalLine(g,h));
  }
});

test("straight sections of both rendered frames align with the physical opening",()=>{
  const rink=new THREE.Group();
  installGoals(rink,item=>item);
  assert.equal(rink.children.length,2);
  for(const group of rink.children){
    const steel=group.children[0] as THREE.Mesh;
    const {position:p,color:c}=steel.geometry.attributes;
    let upright=Infinity,bar=Infinity;
    // Only edges spanning mid-height or centre ice are straight.
    // Including the bevels measures the rounded corners instead.
    const index=steel.geometry.index!;
    for(let i=0;i<index.count;i+=3)for(let k=0;k<3;k++){
      const a=index.getX(i+k),b=index.getX(i+(k+1)%3);
      if(c.getX(a)<.5 || c.getY(a)>.1 || Math.abs(p.getX(a))>.035)continue;
      if((p.getY(a)-.6)*(p.getY(b)-.6)<0)
        upright=Math.min(upright,Math.abs(p.getZ(a)),Math.abs(p.getZ(b)));
      if(p.getZ(a)*p.getZ(b)<0)
        bar=Math.min(bar,p.getY(a),p.getY(b));
    }
    assert(Math.abs(2*upright-1.8288)<.002,"post spacing "+2*upright);
    assert(Math.abs(bar-1.2192)<.002,"under bar "+bar);
  }
});
