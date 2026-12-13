import { strict as assert } from "node:assert";
import {celebrationLane,clearLane,railFacing,type LaneBody} from "../src/ui/stickLane";
import {InsideBattle} from "../src/engine/insideBattle";
import type { SkaterBody } from "../src/engine/spatialMatch";

// The forward-facing celebration used to put the shaft within 1 cm
// of the next teammate. The outside lane must settle without snapping.
for(const hz of [30,60,120]){
  const near={x:-.7,z:.45,r:.48},other={x:.3,z:.89,r:.48};
  const aim=-1;
  let yaw=aim;
  for(let i=0;i<hz;i++){
    const next=celebrationLane(aim,yaw,1.3,[near,other],undefined,1/hz);
    assert.equal(next,celebrationLane(aim,yaw,1.3,[other,near],undefined,1/hz));
    assert(Math.abs(next-yaw)<4.801/hz);
    yaw=next;
  }
  assert(Math.abs(near.x*Math.cos(yaw)-near.z*Math.sin(yaw))>.46);
  for(let i=0;i<hz;i++)yaw=celebrationLane(aim,yaw,1.3,[],undefined,1/hz);
  assert(Math.abs(aim-yaw)<.001);
}

const a={x:0,z:.83,r:.39},b={x:.62,z:.48,r:.32};
assert.equal(clearLane(.4,.1,1.3,[]),.4);
assert.equal(railFacing(0,0,3,7,0,0),undefined);
for(const sign of [-1,1]){
  const along=railFacing(10,12.4*sign,5,0,Math.PI/2,sign>0?0:Math.PI);
  assert(along && sign*Math.cos(along.angle)<0,"open the chest towards the ice");
  assert.equal(along.stop,sign);
  const corner=railFacing(27,10*sign,7,0,0,Math.PI/2);
  assert(corner && Number.isFinite(corner.angle),"take the rounded corner into account");
}
const lane=clearLane(.12,.2,1.25,[a,b]);
assert.equal(lane,clearLane(.12,.2,1.25,[b,a]));
for(const body of [a,b])assert(Math.abs(body.x*Math.cos(lane)-body.z*Math.sin(lane))>body.r-.02);
const wall:LaneBody={x:1,z:0,r:.19};
assert(Math.sin(clearLane(1.3,.3,1.25,[a],wall))*1.25<.22);
for(let n=0;n<360;n++){
 const theta=n*Math.PI/180,edge={x:Math.sin(theta),z:Math.cos(theta),r:.11};
 const value=clearLane(.48,-.3,1.32,[a,b,{x:.18,z:.53,r:.51}],edge);
 assert(Number.isFinite(value)&&Math.abs(value)<2.06);
 const free=clearLane(.48,-1.31,1.32,[a,b],edge,1.32);
 assert(Math.abs(free)<=1.32,"keep a free stick on the near side of the shin pads");
}
const fight=new InsideBattle();
const skaters=[{id:"screen",x:23,z:0,side:1},{id:"back",x:23.86,z:0,side:0}] as SkaterBody[];
const times:number[]=[],edges=new Set<number>();
let push=0,reply=0,cycle=-1;
for(let n=0;n<65;n++){
 for(const b of skaters)b.vx=b.vz=0;
 const duel=fight.step(skaters,{x:16,z:n<23?4:-4},1,n/10,()=>80,()=>false)!;
 assert.equal(duel.zone,'screen');
 if(cycle!==duel.cycle){cycle=duel.cycle;times.push(n);edges.add(duel.side)}
 if(duel.drive>.55)push++;
 if(duel.counter>.55)reply++;
}
assert.equal(edges.size,2);
assert(push>0&&reply>0);
assert(new Set(times.slice(1).map((t,i)=>t-times[i])).size>1);
assert.equal(fight.step(skaters,{x:16,z:0},1,7,()=>80,id=>id==="back"),undefined);
console.log("Lane and screen tests passed");
