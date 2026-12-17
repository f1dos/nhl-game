import test from "node:test";
import assert from "node:assert/strict";
import {Object3D,Quaternion,Vector4} from "three";
import {RINK} from "../src/engine/rink";
import {EntryLane,cleanPointShot,inLowSlot} from "../src/engine/scoringLane";
import type {SkaterBody} from "../src/engine/spatialMatch";
import {PoseHandoff} from "../src/ui/poseHandoff";
import {HemChain} from "../src/ui/hemChain";
import {helmetCut} from "../src/ui/helmetProfiles";

test("a point attempt requires real traffic, a touch, a loose play or no goalie",()=>{
  for(const d of [1,-1]){
    for(const z of [-8,0,8]){
      const blue={x:d*RINK.blueLine,z};
      assert.equal(cleanPointShot(blue,d,false,false,false,true),true);
      assert.equal(cleanPointShot(blue,d,false,false,false,false),false);
      assert.equal(cleanPointShot(blue,d,true,false,false,true),false);
      assert.equal(cleanPointShot(blue,d,false,true,false,true),false);
      assert.equal(cleanPointShot(blue,d,false,false,true,true),false);
      assert.equal(cleanPointShot({x:d*22,z},d,false,false,false,true),false);
    }
  }
});
test("wide entry beats a marker and crosses the mask without flipping the initial wing",()=>{
  for(const d of [1,-1])for(const w of [1,-1]){
    const entry=new EntryLane();
    const a={id:"a",x:10*d,z:4*w,vx:d*6,vz:0,side:0} as SkaterBody;
    const b={id:"b",x:14*d,z:4*w,vz:0,side:1} as SkaterBody;
    const update=(time:number)=>entry.read(time,a,d,[a,b],true,90,1);
    update(0);update(.1);
    assert.ok(entry.active(a.id));
    assert.ok(entry.target(a,d)!.z*w<3);
    assert.equal(entry.wing(a.id),w);
    a.x=16*d;a.z=2*w;update(1);
    assert.ok(entry.beaten(a.id));
    a.x=23*d;a.z=-.2*w;update(2);
    assert.equal(entry.wing(a.id),w);
    assert.ok(entry.crossed(a.id)&&inLowSlot(23,a.z));
    assert.ok(entry.target(a,d)!.z*w<0);
    entry.read(2.1,undefined,d,[a,b],true,90,1);
    assert.equal(entry.target(a,d),undefined);
    assert.equal(entry.settled(0,3.3),true);
    entry.reset();assert.equal(entry.settled(0,3.3),false);
  }
});
test("short or untagged profiles do not get helmet strands",()=>{
  assert.equal(helmetCut("missing"),"short");
  assert.equal(helmetCut(""),"short");
  assert.equal(helmetCut("r17"),"swept");
});
test("a pinned seam gathers, hangs after release and converges at different render rates",()=>{
  const results=[];
  for(const fps of [30,60,120]){
    const sim=new HemChain(),idle=new Vector4(0,0,0,0),pin=new Vector4(1,0,1,0);
    const tick=(load:Vector4)=>sim.advance(1/fps,idle,idle,load,0,0);
    tick(idle);
    for(let i=0;i<fps;i++)tick(pin);
    const points=sim.hem.value;
    assert.ok(points[0].y>points[4].y+.02);
    tick(idle);
    assert.ok(points[0].y>points[4].y+.01);
    for(let i=1;i<fps/2;i++)tick(idle);
    assert.ok(Math.abs(points[0].y-points[4].y)<.003);
    results.push(points[0].y);
    sim.reset();
    assert.ok(points.every(v=>v.length()===0));
  }
  assert.ok(Math.max(...results)-Math.min(...results)<.001);
});
test("a new clip preserves the short rotation, bounded angular speed and pause",()=>{
  const f=new PoseHandoff(),joint=new Object3D(),q=new Quaternion();
  joint.name="Head";
  for(let i=0;i<90;i++){
    const prev=q.clone(),dt=1/60;
    joint.rotation.y=i<10?.04*i:1.55;
    f.begin(i<10?"turn":"carry",dt);
    f.filter(joint,q,.26,dt,false);
    assert.ok(prev.angleTo(q)<=7.3*dt+.0001);
  }
  assert.ok(q.angleTo(joint.quaternion)<.001);
  const still=q.clone();joint.rotation.y=0;
  f.begin("idle",0);f.filter(joint,q,.7,0,false);
  assert.deepEqual(still,q);
})