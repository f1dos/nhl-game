import test from "node:test";
import assert from "node:assert/strict";
import {Group,Quaternion,Vector3,Vector4} from "three";
import {StickTraffic} from "../src/ui/stickTraffic";
import {segmentGap} from "../src/ui/limbClearance";
import {JerseyInertia} from "../src/ui/jerseyInertia";
import type {RigLike} from "../src/ui/skinnedRig";

// Mirrored sticks approach the same loose puck. The holder must finish
// the touch unchanged; only the second stick can turn about the top hand.
function stick(id:string,side:number){
  const root=new Group();
  root.userData.playerId=id;
  const knob=new Vector3(.69*side,1.08,-.03);
  const heel=new Vector3(.09*side,.025,.91);
  const toe=new Vector3(-.133*side,.025,1.06);
  const base=heel.clone(),end=toe.clone();
  const arm=new Vector3(1.33*side,.81,-.25);
  const rig={
    root, currentState:"play",
    contactJoint:(name:string,p:Vector3)=>{p.copy(name==="Hand.R"?knob:arm);return true},
    bladeEnds:(h:Vector3,t:Vector3)=>{h.copy(heel);t.copy(toe);return true},
    yieldStick:(origin:Vector3,from:Vector3,goal:Vector3)=>{
      const q=new Quaternion().setFromUnitVectors(from.clone().sub(origin).normalize(),goal.clone().sub(origin).normalize());
      heel.sub(origin).applyQuaternion(q).add(origin);
      toe.sub(origin).applyQuaternion(q).add(origin);
    }
  } as unknown as RigLike;
  return {x:.74*side,z:0,rig,goalie:false,knob,heel,toe,base,end,restore(){heel.copy(base);toe.copy(end)}};
}

test("dropping a stick removes an active clearance correction until a replacement is held",()=>{
  const carrier=stick("puck",1), defender=stick("check",-1);
  const solve=new StickTraffic();
  const body={...defender,unarmed:false};
  for(let i=0;i<42;i++){
    body.unarmed=i>=14 && i<28;
    carrier.restore();defender.restore();
    solve.resolve([carrier,body],"puck",1/60);
    if(body.unarmed)assert.ok(defender.base.equals(defender.heel)&&defender.end.equals(defender.toe));
    if(i===13 || i===41)assert.ok(defender.toe.distanceTo(defender.end)>.02);
  }
});

test("a stick check clears the carrier without changing tool length, hand or handedness",()=>{
  for(const side of [1,-1])for(const fps of [30,60,120]){
    const a=stick("puck",side),b=stick("check",-side),solve=new StickTraffic();
    const length=b.knob.distanceTo(b.heel);
    const previous=b.heel.clone();
    for(let i=0;i<fps*.25;i++){
      a.restore();b.restore();
      solve.resolve(i%2?[a,b]:[b,a],"puck",1/fps);
      assert.ok(a.base.equals(a.heel) && a.end.equals(a.toe));
      assert.ok(Math.abs(length-b.knob.distanceTo(b.heel))<1e-6);
      assert.ok(Math.abs(b.toe.distanceTo(b.heel)-b.end.distanceTo(b.base))<1e-6);
      assert.ok(b.heel.y>=0 && b.toe.y>=0);
      assert.ok(previous.distanceTo(b.heel)<.30);
      previous.copy(b.heel);
    }
    assert.ok(segmentGap(a.heel,a.toe,b.heel,b.toe,new Vector3())>.05**2);
    a.x=8;solve.reset();b.restore();solve.resolve([a,b],"puck",1/fps);
    assert.ok(b.base.equals(b.heel));
  }
});

test("a check reversing across the shaft shares a single movement budget at all render rates",()=>{
  for(const side of [-1,1])for(const hz of [30,60,120]){
    const guard=stick("defender",side),carrier=stick("carrier",-side),solve=new StickTraffic();
    const previous=guard.heel.clone();
    const obstacle=guard.knob.clone().lerp(guard.heel,.62);
    const centre=obstacle.clone(),far=new Vector3(-1.6*side,.8,-1.2);
    carrier.knob.copy(far);
    carrier.base.set(-side*1.72,.03,-.83);
    carrier.end.set(-side*1.46,.03,-.78);
    carrier.rig.contactJoint=(name,target)=>{
      target.copy(name==="Shin.R"||name==="Foot.R"?obstacle:far);return true;
    };
    guard.rig.protectGrip=()=>{};
    for(let i=0;i<hz;i++){
      obstacle.x=centre.x+.18*Math.sin(i/hz*19);
      carrier.restore();guard.restore();
      solve.resolve([guard,carrier],"carrier",1/hz);
      assert.ok(guard.heel.distanceTo(previous)<15/hz);
      assert.ok(guard.heel.y>=0 && guard.toe.y>=0);
      assert.ok(carrier.base.equals(carrier.heel));
      previous.copy(guard.heel);
    }
  }
});

test("shot, keeper paddle and paused frame are not displaced by a check",()=>{
  const solve=new StickTraffic(),a=stick("keeper",1),b=stick("wrist",-1);
  a.goalie=true;b.rig.stickPriority=()=>3;
  solve.resolve([a,b],undefined,1/60);
  assert.ok(a.base.equals(a.heel) && b.end.equals(b.toe));
  b.rig.stickPriority=()=>0;
  solve.resolve([a,b],undefined,0);
  assert.ok(a.base.equals(a.heel) && b.end.equals(b.toe));
});

test("the elbow gathers cloth independently and a dropping keeper's apron lags the pads",()=>{
  function step(fps:number){
    const jersey=new JerseyInertia(),pads=new Vector4(0,0,0,0),flex=pads.clone();
    jersey.advance(1/fps,flex,pads,true,0,0);
    for(let i=1;i<=fps/2;i++){
      flex.x=Math.min(1,i/fps*4);
      jersey.advance(1/fps,flex,pads,true,Math.min(1,i/fps*4),.7);
    }
    const {x,y,z,w}=jersey.shape.value;
    assert.ok(x>y+.4 && z>.023 && z<.055 && w===1);
    const snapshot=jersey.shape.value.clone();
    jersey.advance(0,pads,pads,false,0,0);
    assert.ok(jersey.shape.value.equals(snapshot));
    for(let i=0;i<fps;i++)jersey.advance(1/fps,pads,pads,false,0,0);
    assert.ok(jersey.shape.value.lengthSq()<1e-5);
    jersey.reset();
    assert.equal(jersey.rates.value.lengthSq(),0);
    return snapshot;
  }
  assert.ok(step(30).sub(step(120)).length()<.03);
});

test("a loaded hand and a shin crossing the shaft force clearance while the puck carrier holds",()=>{
  for(const limb of ["Hand.L","Shin.R"]){
    for(const side of [-1,1]){
      const guard=stick("defender",side),carrier=stick("carrier",-side);
      const solve=new StickTraffic();
      const p=guard.knob.clone().lerp(guard.heel,limb==="Hand.L"?.41:.78);
      const end=p.clone();end.y-=limb==="Hand.L"?.15:.31;
      const far=new Vector3(1.7*-side,1.08,-1.7);
      carrier.knob.copy(far);
      carrier.base.set(-side*1.72,.03,-.83);
      carrier.end.set(-side*1.46,.03,-.78);
      carrier.rig.contactJoint=(name,target)=>{
        const distal=limb==="Hand.L"?"Forearm.L":"Foot.R";
        target.copy(name===limb?p:name===distal?end:far);return true;
      };
      guard.rig.protectGrip=()=>{};
      for(let i=0;i<15;i++){
        carrier.restore();guard.restore();
        solve.resolve([guard,carrier],"carrier",1/60);
        assert.ok(guard.toe.y>=0);
        assert.ok(carrier.heel.equals(carrier.base));
      }
      const gap=Math.sqrt(segmentGap(guard.knob,guard.heel,p,end,new Vector3()));
      assert.ok(gap>(limb==="Hand.L"?.093:.108),limb+" "+gap);
    }
  }
});
