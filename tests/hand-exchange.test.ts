import {test} from 'node:test';
import assert from 'node:assert/strict';
import {HandExchange,settleBlade} from '../src/ui/handLeverage';
import {Vector3} from 'three';
import type {RigInput} from '../src/ui/hockeyRig';

test('roll seats the toe on either side without twisting at the vertical singularity',()=>{
  for(const s of [-1,1]){
    const shaft=new Vector3(.8*s,-.6,0);
    const flat=new Vector3(.7*s,0,.7).normalize();
    const toe=flat.clone().applyAxisAngle(shaft,s*.45);
    const angle=settleBlade(shaft,toe);
    const corrected=toe.clone().applyAxisAngle(shaft,angle);
    assert.ok(Math.abs(corrected.y)<.026);
    assert.ok(Math.abs(corrected.dot(shaft)-toe.dot(shaft))<1e-8);
    const lifted=flat.clone().applyAxisAngle(shaft,-s*.45);
    const back=settleBlade(shaft,lifted);
    assert.ok(Math.abs(lifted.applyAxisAngle(shaft,back).y)<.026);
    assert.equal(settleBlade(shaft,flat),0);
    assert.equal(settleBlade(new Vector3(0,-1,0),toe),0);
  }
});

const lane:RigInput={x:0,z:0,puckX:.2,puckZ:3,vx:0,vz:-3,challengeGap:2.9,hasPuck:false};

function sample(pose:HandExchange, opts:Partial<RigInput>, side=1, frames=30, hz=60, soften=0){
  let reach=0;
  for(let i=0;i<frames;i++)reach=pose.update(1/hz,{...lane,...opts},0,side,soften,true,0,0);
  return reach;
}

test('forehand extension, backhand pull and a soft catch use different grip stations on both sides',()=>{
  for(const s of [-1,1]){
    const pose=new HandExchange();
    const back={hasPuck:true,puckX:-.4*s,puckZ:.35};
    sample(pose,{hasPuck:true,puckX:.66*s,puckZ:1.10},s);
    const fore=pose.guide;
    assert.ok(fore>.035);
    sample(pose,back,s,1);
    assert.ok(pose.guide>0 && pose.roll<.32);
    sample(pose,back,s);
    assert.ok(pose.roll>.95 && fore-pose.guide>.105);
    sample(pose,{receiving:true},s,20,60,1);
    assert.ok(pose.guide<0);
    pose.reset();
    assert.equal(pose.guide,0);
    assert.equal(pose.roll,0);
  }
});

test('one-handed lane closure has a dwell and anticipates hand return before a steal or reception',()=>{
  const pose=new HandExchange();
  assert.equal(sample(pose,{},1,4),0);
  assert.equal(sample(pose,{}),1);
  assert.ok(pose.cover>.95);
  assert.equal(sample(pose,{challengeGap:1.48},1,1),0);
  assert.equal(sample(pose,{expectingPass:true}),0);
  assert.ok(pose.cover<.01);
  assert.equal(sample(pose,{puckZ:-3}),0);
  assert.equal(sample(pose,{loadCheck:{bearing:0,weight:.8,receiving:false}}),0);
  sample(pose,{challengeGap:1.45,nearBoards:true,puckX:-1.6,puckZ:.7});
  assert.ok(pose.wall>.96 && pose.cover<.02);
  pose.reset();
  assert.equal(pose.wall,0);
});

test('a set pass loads short and releases long at 30, 60 and 120 fps',()=>{
  for(const hz of [30,60,120]){
    const pose=new HandExchange();
    const pass={age:-.08,wind:1,drive:0,x:1,z:0};
    sample(pose,{passDelivery:pass},1,hz/5,hz);
    assert.ok(pose.guide<-.046);
    sample(pose,{passDelivery:{...pass,age:.05,wind:0,drive:1}},1,hz/10,hz);
    assert.ok(pose.guide>.028 && pose.guide<.038);
    assert.equal(pose.cover,0);
  }
});
