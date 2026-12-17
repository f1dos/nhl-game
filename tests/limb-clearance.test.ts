import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {segmentGap} from '../src/ui/limbClearance';
import {JerseyPanels} from '../src/ui/jerseyPanels';
import {ElbowRoom} from '../src/ui/elbowRoom';
import {TorsoBalance} from '../src/ui/torsoBalance';
import {RinkExpression} from '../src/ui/rinkExpression';
import {PadSeparation} from '../src/ui/padSeparation';
import type {RigLike} from '../src/ui/skinnedRig';

const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const close=(a:number,b:number,eps=1e-6)=>assert(Math.abs(a-b)<eps,`${a} vs ${b}`);
test('off-centre sleeve crossing missed by endpoint and midpoint tests',()=>{
  const delta=v();
  close(segmentGap(v(),v(1),v(.23,-.27,.05),v(.23,.73,.05),delta),.0025);
  close(delta.z,.05);
  close(segmentGap(v(.23,-.27,.05),v(.23,.73,.05),v(),v(1),delta),.0025);
  close(delta.z,-.05);
});
test('parallel, zero-length and translated contact features',()=>{
  const delta=v();
  close(segmentGap(v(),v(2),v(.3,.3),v(.7,.3),delta),.09);
  close(segmentGap(v(),v(),v(-1),v(1),delta,0,.2),.04);
  close(segmentGap(v(1),v(),v(.6,.4),v(.6,.4),delta),.16);
  close(segmentGap(v(),v(),v(),v(),delta,1,1),2);
  close(segmentGap(v(),v(1),v(2,1),v(2,3),delta),2);
});
test('entangled arms separate even on the same team, without drifting at rest',()=>{
  const actor=(x:number,sign:number)=>{
    const root=new T.Group();root.position.x=x;
    const rig={root,contactJoint(name:string,target:T.Vector3){
      target.set(x,1,0);
      if(name==='UpperArm.R')target.set(x+.29*sign,1.3,0);
      if(name==='Forearm.R')target.set(x+.49*sign,1.01,0);
      if(name==='Hand.R')target.set(x+.53*sign,.88,.12);
      return true;
    }} as RigLike;
    return {rig,x,z:0,goalie:false,massKg:90};
  };
  const pair=[actor(-.413,1),actor(.413,-1)];
  const solver=new PadSeparation();
  solver.resolve(pair);
  assert(pair[1].x-pair[0].x>1.17);
  close(pair[1].x,-pair[0].x);
  const a=pair[1].x;
  solver.resolve(pair);close(pair[1].x,a);
});
test('a pole swivel on the shoulder-hand circle preserves both arm lengths',()=>{
  const room=new ElbowRoom(),visual=new T.Group();
  room.prepare([{x:.38,z:.25}],0,0,visual);
  const chest=new T.Object3D(),hip=new T.Object3D();
  const arm=v(.2,1,0),axis=v(0,0,1),bend=v(1),before=bend.clone();
  for(let i=0;i<24;i++){
    const prev=bend.clone();
    room.correct(bend,prev,axis,arm,.5,.25,.18,chest,hip,new T.Matrix4(),1/60);
    close(bend.length(),1);close(bend.dot(axis),0);
    assert(bend.angleTo(prev)<=11/60+.00001);
    const elbow=arm.clone().addScaledVector(axis,.25).addScaledVector(bend,.18);
    close(elbow.distanceTo(arm),Math.hypot(.25,.18));
    close(elbow.distanceTo(arm.clone().addScaledVector(axis,.5)),Math.hypot(.25,.18));
  }
  assert(before.angleTo(bend)>.3);
});
test('tension travels down a diagonal, mirrored at either shoulder, then resets',()=>{
  const cloth=new JerseyPanels(),arms=[v(.2,.48),v(.2,.18),v(-.2,.48),v(-.2,.18)];
  const hands=[v(.15,.16),v(-.15,.16)],legs=[v(.1),v(),v(-.1),v()];
  cloth.step(1/60,arms,hands,legs);
  const s=cloth.strain.value;
  close(s.x,s.y);close(s.z,s.w);
  arms[1].y=.69;cloth.step(1/60,arms,hands,legs);
  assert(s.x>s.z&&s.z>s.w);
  cloth.reset();close(s.length(),0);
});
test('turning the head is not a collision, impulse decays during a pin',()=>{
  for(const fps of [30,60,120]){
    const body=new TorsoBalance();
    for(let i=0;i<fps;i++)body.advance(1/fps,4,-3,i/fps,1,0,0);
    close(body.roll,0);close(body.nod,0);
    body.advance(1/fps,0,0,1,1,1,1);
    assert(body.brace>.1);
    for(let i=0;i<2*fps;i++)body.advance(1/fps,0,0,1,1,1,1);
    close(body.roll,0);close(body.nod,0);close(body.brace,0);
  }
});
test('shout and recovery vs focus, pause and reset',()=>{
  const f=new RinkExpression();f.reset(.4);
  const a={drive:0,pressureSide:0,read:1,call:0};
  for(let i=0;i<45;i++)f.advance(1/60,.6,0,0,0,a);
  assert(f.focus>.7);close(f.shout,0);
  for(let i=0;i<17;i++)f.advance(1/60,0,1,0,0,a);
  assert(f.shout>.75);
  const pose=JSON.stringify(f);f.advance(0,.8,0,1,1,a);
  assert.equal(pose,JSON.stringify(f));
  for(let i=0;i<120;i++)f.advance(1/60,0,0,0,0,a);
  assert(f.shout<.002);
  f.reset(.8);close(f.shout,0);close(f.focus,0);
});