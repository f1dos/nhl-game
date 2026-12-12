import {strict as assert} from "node:assert";
import {challengeDepth,creaseAngle,shotSet} from "../src/engine/creaseRead";
import {readFlight,saveMotion} from "../src/ui/goalieSave";

// Projection, screens and a wraparound must mirror at either end of the rink.
for(const end of [-1,1]){
  const keeper={x:end*25,z:0};
  const travel={vx:end*20,vz:3};
  const lane={x:end*18,z:-.18};
  const clear=shotSet(keeper,lane,travel,82);
  const blind=shotSet(keeper,lane,{...travel,screened:true},82);
  assert(clear>blind && blind>=0);
  assert.equal(shotSet(keeper,{x:end*24,z:1},travel,75),0);
  assert.equal(shotSet(keeper,lane,{...travel,vx:0},75),0);
  assert.equal(shotSet(keeper,{x:end*25.4,z:1},travel,75),0);
  assert.equal(shotSet(keeper,{x:lane.x,z:-lane.z},{...travel,vz:-travel.vz},82),-clear);
}
for(const z of [-8,-3,-.6,0,.4,1.3,5]){
  let last=creaseAngle(-2,z,1.13,.37);
  for(let i=-199;i<=800;i++){
    const current=creaseAngle(i/100,z,1.13,.37);
    const mirror=creaseAngle(i/100,-z,1.13,-.37);
    assert(Math.abs(current.z+mirror.z)<1e-8 && Math.abs(current.out-mirror.out)<1e-8);
    assert(current.out>=.55 && current.out<1.6 && Math.abs(current.z)<=1.081);
    assert(Math.hypot(current.z-last.z,current.out-last.out)<.025,"snapped across the goal line");
    last=current;
  }
}
const aggressive=challengeDepth(70,"Hybrid",85,false);
assert(aggressive>challengeDepth(77,"Hybrid",85,false));
assert(aggressive>challengeDepth(70,"Butterfly",85,false));
assert(aggressive*.5>challengeDepth(70,"Hybrid",85,true));
const path={x:-24.2,z:.7,y:.6096,ticks:3,goal:false};
const open=readFlight(path,false), traffic=readFlight(path,true);
assert(traffic.window<open.window && traffic.seconds===open.seconds);
assert.equal(traffic.height,.5);
assert.deepEqual(path,{x:-24.2,z:.7,y:.6096,ticks:3,goal:false});

for(const height of [.09,.59,.98]){
  const seal=saveMotion(.18,.18,.81,height,1,1,false,0);
  const follow=saveMotion(.33,.18,.81,height,.15,1,false,0);
  const covered=saveMotion(1,.18,.81,height,1,1,true,0);
  const idle=saveMotion(1,.18,.81,height,1,1,false,0);
  assert.equal(seal.reach,1);
  assert(follow.turn>.98 && follow.drop===seal.drop);
  assert.equal(covered.settle,1);
  assert.equal(idle.drop+idle.load+idle.settle+idle.reach,0);
  assert(height>.9?seal.drop<.2:seal.drop>.95);
  const next=saveMotion(0,.1,-.82,height,1,1,false,follow.drop);
  assert.equal(next.drop,follow.drop,"second shot reset the stance");
}
console.log("Screened releases, mirrored crease angles, wraparounds and second saves passed.");
