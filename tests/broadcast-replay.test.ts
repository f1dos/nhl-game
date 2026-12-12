import { test } from "node:test";
import assert from "node:assert/strict";
import { PerspectiveCamera, Vector3 } from "three";
import { BroadcastDirector } from "../src/ui/broadcastDirector";
import type { RecordedPlay, SpatialFrame, SpatialStoppage } from "../src/engine/spatialMatch";

test("broadcast replay follows the capture timestamps and moves between publications", () => {
  const replay: RecordedPlay[] = [0, .1, 1].map(at => ({
    at, bodies: [], puck: { x: 10 * at, y: at, z: 0 }, save: false, cues: [],
  }));
  const stoppage: SpatialStoppage = { kind: "goal", phase: "celebrate", t: 0,
    length: 5, side: 0, actor: "scorer", dot: {x: 0, z: 0}, variant: 0, replay };
  const frame: SpatialFrame = { tick: 1, stoppage, bodies: [], puck: replay[0].puck,
    cues: [], penaltyBox: [], dot: stoppage.dot };
  const director = new BroadcastDirector();
  director.update(.016, "broadcast", frame, new Vector3(), 0, () => undefined);
  stoppage.t = 1.125;
  const mid = director.frameFor(frame, .1)!;
  assert.equal(mid.puck.x, 5);
  assert.equal(mid.puck.y, .5);
  stoppage.t += .1;
  const next = director.frameFor(frame, .016)!.puck.x;
  assert(next > 5 && director.frameFor(frame, .016)!.puck.x > next);
});

test("the broadcast opens up for a cross-ice pass and centres between the wings", () => {
  const view = (passTarget?:string) => {
    const receiver = {id:"wing", side:0, goalie:false, x:9,z:-9,vx:0,vz:0};
    const puck = new Vector3(7,.018,9);
    const frame: SpatialFrame = { tick:100, bodies:[receiver], passTarget,
      puck:{x:7,y:.018,z:9}, dot:{x:0,z:0}, cues:[], penaltyBox:[] };
    return new BroadcastDirector().update(.016,"broadcast",frame,puck,2,()=>undefined);
  };
  const pass=view("wing"), carry=view();
  assert(pass.fov > carry.fov + 3);
  assert(pass.pos.y > carry.pos.y + 1);
  assert(Math.abs(pass.look.z) < Math.abs(carry.look.z) / 2);
});

test("side replay keeps the shooter and both posts in view after the puck reaches goal", () => {
  for (const end of [-1, 1]) for (const aspect of [1, 16/9]) {
    const shooter = {id:"scorer",side:0,goalie:false,x:8*end,z:7,vx:0,vz:0};
    const release = {x:shooter.x,y:.018,z:shooter.z};
    const net = {x:26*end,y:.3,z:.5};
    const frames:RecordedPlay[]=[
      {at:0,save:false,bodies:[shooter],puck:release,cues:[{kind:"shot",id:"scorer",seq:1,time:0}]},
      {at:1,save:false,bodies:[],puck:net,cues:[]}
    ];
    const frame:SpatialFrame={tick:100,puck:net,bodies:[],cues:[],penaltyBox:[],dot:net,
      stoppage:{kind:"goal",phase:"celebrate",side:0,actor:"scorer",dot:net,t:0,length:5,variant:0,replay:frames}};
    const view=new BroadcastDirector().update(.016,"broadcast",frame,new Vector3(net.x,net.y,net.z),1,()=>undefined,aspect);
    assert.equal(view.shot,"replay-side");
    const camera=new PerspectiveCamera(view.fov,aspect,.1,100);
    camera.position.copy(view.pos); camera.lookAt(view.look); camera.updateMatrixWorld();
    for(const point of [new Vector3(shooter.x,1.8,shooter.z),new Vector3(shooter.x,0,shooter.z),
      new Vector3(net.x,1.2,-1),new Vector3(net.x,.02,1)]){
      point.project(camera);
      assert(Math.abs(point.x)<.97 && Math.abs(point.y)<.97);
    }
  }
});
