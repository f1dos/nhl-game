import {strict as assert} from "node:assert";
import {SupportRoutes,rotatePoints,scorePressure} from "../src/engine/supportRoutes";
import {chooseLane,readLane} from "../src/engine/cameraLane";
import {refStation} from "../src/ui/officialRoute";
import type {SkaterBody,SpatialFrame} from "../src/engine/spatialMatch";

const skater=(id:string,x:number,z:number,side=0,vx=0,vz=0)=>
  ({id,x,z,side,vx,vz,goalie:false} as SkaterBody);
const routes=new SupportRoutes();
assert.equal(Math.abs(scorePressure(2500,-1)),0);
assert.equal(scorePressure(3600,-2),0);
assert.equal(scorePressure(3510,0),0);
assert(scorePressure(3310,-2)>scorePressure(3310,-1));
assert(scorePressure(3540,1)<-.9);
for(const direction of [1,-1]){
  for(const z of [-1,1]){
    for(let i=-120;i<=120;i++){
      const puck={x:22*direction,z:i*.1};
      const lead=refStation(direction,z,puck),trail=refStation(-direction,-z,puck);
      assert(lead.x*direction>=25.9 && lead.z*z>=4.69);
      assert(Math.abs(trail.x)<5 && trail.z*z<0);
    }
    const cover=skater("cover",15*direction,z*6),weak=skater("weak",17*direction,-z*6);
    const setup=()=>new Map([["cover",{x:17*direction,z:z*6}],["weak",{x:17*direction,z:-z*6}]]);
    const p={x:direction*23,z:z*7};
    const early=setup();
    rotatePoints(early,[weak,cover],p,direction,1);
    assert.equal(early.get("weak")!.x,17*direction);
    cover.z=z*2;
    const attack=setup(),defend=setup();
    rotatePoints(attack,[cover,weak],p,direction,1);
    rotatePoints(defend,[weak,cover],p,direction,-1);
    assert(attack.get("weak")!.x*direction>21 && attack.get("cover")!.x*direction<15);
    assert([...defend.values()].every(o=>o.x*direction<14));
  }
  const a=skater("A",19*direction,.3,0,6*direction),b=skater("B",23*direction,-.3,0,-6*direction);
  const target={x:22*direction,z:0};
  const reroute=(team:SkaterBody[],receiver?:string,change=false)=>{
    routes.reset();
    const spots=new Map(team.map(p=>[p.id,{...target}]));
    routes.plan(team,spots,a,a,receiver,change?["B"]:[],[],false);
    assert.deepEqual(spots.get("A"),target);
    return spots.get("B")!;
  };
  const detour=reroute([a,b]);
  assert(detour.z<-.4);
  assert.deepEqual(reroute([b,a]),detour);
  assert.deepEqual(reroute([a,b],"B"),target);
  assert.deepEqual(reroute([a,b],undefined,true),target);
  assert.deepEqual(reroute([a,{...b,side:1}]),target);
  const trailer=skater("B",20*direction,3),guard=skater("C",15*direction,0,1);
  const point=skater("A",9*direction,0);
  const spots=new Map([["B",{x:21*direction,z:0}]]);
  routes.reset();
  routes.plan([point,trailer,guard],spots,point,point,undefined,[],[],false);
  assert(Math.abs(spots.get("B")!.z)>.4,"clear the lane past the defender");
  const frame={puck:{x:direction*19,z:0},bodies:[skater("mask",18.65*direction,1)],cues:[]} as unknown as SpatialFrame;
  const lane=chooseLane([frame],direction);
  assert.equal(lane.rail,-1);
  const approach={...frame,puck:{...frame.puck,x:direction*24}};
  const look=readLane(frame,[frame,frame,approach],direction,lane);
  assert(look.leadX*direction>0 && Math.abs(look.leadX)<=1.58);
  assert.equal(look.traffic,0);
  assert(readLane(frame,[frame],direction,{...lane,rail:1}).traffic>0);
}
console.log("Support routes, lane priority, camera blocking and lead passed");
