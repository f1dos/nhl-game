import { strict as assert } from "node:assert";
import {clearLane,type LaneBody} from "../src/ui/stickLane";
import {InsideBattle} from "../src/engine/insideBattle";
import type { SkaterBody } from "../src/engine/spatialMatch";

const a={x:0,z:.83,r:.39},b={x:.62,z:.48,r:.32};
assert.equal(clearLane(.4,.1,1.3,[]),.4);
const lane=clearLane(.12,.2,1.25,[a,b]);
assert.equal(lane,clearLane(.12,.2,1.25,[b,a]));
for(const body of [a,b])assert(Math.abs(body.x*Math.cos(lane)-body.z*Math.sin(lane))>body.r-.02);
const wall:LaneBody={x:1,z:0,r:.19};
assert(Math.sin(clearLane(1.3,.3,1.25,[a],wall))*1.25<.22);
for(let n=0;n<360;n++){
 const theta=n*Math.PI/180,edge={x:Math.sin(theta),z:Math.cos(theta),r:.11};
 const value=clearLane(.48,-.3,1.32,[a,b,{x:.18,z:.53,r:.51}],edge);
 assert(Number.isFinite(value)&&Math.abs(value)<2.06);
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
