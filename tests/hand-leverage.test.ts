import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { carryPocket, fitHandle, handleSpan, seatGuide, slideStation } from "../src/ui/handLeverage";
import { bladeReach, receivePocket } from "../src/ui/stickSample";
import { shotGrip } from "../src/ui/strikeMotion";

test("the final re-ground cannot spend a second frame of grip travel",()=>{
  for(const hz of [30,60,120]){
    let gap=.42;
    for(let i=0;i<hz/10;i++){
      const before=gap;
      gap=slideStation(gap,.21,1/hz);
      assert.ok(before-gap<=1.55/hz+1e-8);
      assert.equal(slideStation(gap,.48,0),gap);
    }
    assert.ok(Math.abs(gap-.265)<1e-6);
    assert.ok(slideStation(gap,.47,1/hz)-gap<=1.32/hz+1e-8);
  }
});

test("board pressure and a reverse catch keep the lower palm reachable without raising the knob",()=>{
  for(const d of [1,-1])for(const x of [-.49,.06,.36]){
    const butt=new Vector3(-.39*d,1.14,.65);
    const near=new Vector3(-.31*d,1.18,.28),far=new Vector3(.07*d,1.28,.17);
    const end=new Vector3(x*d,0,1.06);
    const heel=end.clone(),offset=new Vector3(.019*d,0,0);
    seatGuide(butt,heel,near,far,.24,.65,.65,offset,.38,1,1.09);
    const rod=heel.clone().sub(butt).normalize();
    const low=butt.clone().add(offset).addScaledVector(rod,.38-offset.dot(rod));
    assert.deepEqual(heel,end);
    assert.ok(butt.y<=1.09 && butt.distanceTo(near)<=.651);
    assert.ok(low.distanceTo(far)<=.65);
  }
});

test("dragging across the skates never exchanges hands or sends the knob through the visor",()=>{
  for(const sign of [-1,1])for(const yaw of [-1.4,0,.7]){
    const up=new Vector3(0,1,0);
    const front=new Vector3(0,0,1).applyAxisAngle(up,yaw);
    const outside=new Vector3(sign,0,0).applyAxisAngle(up,yaw);
    const centre=new Vector3(.06,1.33,.26);
    let last:Vector3|undefined;
    for(let i=-100;i<=100;i++){
      const end=centre.clone().addScaledVector(outside,i/200).addScaledVector(front,.33);
      end.y=.035;
      const knob=centre.clone(), copy=end.clone();
      carryPocket(knob,centre,outside,front,end,1.51,{guide:-.03,roll:.5+i/200},1);
      const delta=knob.clone().sub(centre);
      assert.ok(delta.dot(outside)>.20 && delta.dot(front)>.19 && delta.y<-.11);
      assert.deepEqual(end,copy);
      if(last)assert.ok(last.distanceTo(knob)<.012);
      last=knob;
    }
  }
});

test("a receiver absorbs the last part of the pass without moving its flight",()=>{
  for(const s of [-1,1]){
    const flying=Object.freeze({x:1+s*.76,z:2});
    const waiting=receivePocket(1,2,flying);
    assert.deepEqual(waiting,{x:1,z:2,lift:0,ready:false});
    const touch=Object.freeze({x:1+s*.24,z:2});
    const cradle=receivePocket(1,2,touch);
    assert.equal(cradle.ready,true);
    assert.ok(Math.abs(Math.abs(cradle.x-touch.x)-.048)<1e-6);
    assert.equal(receivePocket(1,2,{x:1,z:2}).x,1);
  }
});

test("the playable edge reaches the rim on impact but allows the puck to coast",()=>{
  const heel={x:1,z:0}, toe={x:1.26,z:0};
  const disc=Object.freeze({x:1.21,z:.19,impact:1});
  const aim={x:1.21,z:.1,lift:.019};
  const hit=bladeReach(heel,toe,disc,aim)!;
  assert.ok(Math.abs(hit.x)<1e-6 && Math.abs(hit.z-.144)<1e-6);
  const reverse=bladeReach(toe,heel,disc,aim)!;
  assert.ok(Math.hypot(reverse.x-hit.x,reverse.z-hit.z)<1e-8);
  const rim=bladeReach(heel,toe,{...disc,z:.021},{...aim,lift:0})!;
  assert.ok(Math.abs(.021-rim.z-.043)<1e-6);
  assert.equal(bladeReach(heel,toe,{...disc,z:.021,impact:0},{...aim,lift:.029}),undefined);
  const free=bladeReach(heel,toe,{...disc,impact:0},aim)!;
  assert.ok(free.z<hit.z-.03);
  assert.equal(bladeReach(heel,toe,{...disc,z:.085,impact:0},{...aim,z:0}),undefined);
  assert.equal(bladeReach(heel,toe,{...disc,x:2},aim),undefined);
  const end=bladeReach(heel,toe,{...disc,x:1.34},aim)!;
  assert.ok(end.x>0 && end.z>0);
});

test("guide hand slides down to load the shot and yields in contact",()=>{
  const cruise=handleSpan(0,0,0,0,0,0,0,0);
  const carry=handleSpan(1,0,0,0,0,0,0,0);
  const press=handleSpan(1,0,1,1,0,0,0,0);
  const pass=handleSpan(1,0,0,0,1,0,0,0);
  const load=(kind:"slap"|"wrist")=>{
    const {weight,span}=shotGrip(kind,-.028,.24);
    return handleSpan(1,0,0,0,0,0,weight,span);
  };
  assert.ok(press<cruise&&cruise<carry&&carry<pass&&pass<load("wrist")&&load("wrist")<load("slap"));
  assert.equal(shotGrip("wrist",.33,.24).weight,0);
});

test("two-handed reach is mirrored and never drags the puck along with the wrists",()=>{
  const solve=(hand:number)=>{
    const guide=new Vector3(.21*hand,1.44,.05),top=new Vector3(-.21*hand,1.44,.05);
    const end=new Vector3(.68*hand,0,1.12),target=end.clone();
    const knob=new Vector3(-.28*hand,1.18,.46);
    const low=()=>knob.clone().lerp(end,.42/knob.distanceTo(end));
    const before=low().distanceTo(guide);
    fitHandle(knob,guide,top,new Vector3(),end,.42,.68,1);
    assert.deepEqual(end,target);
    assert.ok(knob.distanceTo(top)<.68);
    assert.ok(low().distanceTo(guide)<before);
    return knob;
  };
  assert.deepEqual(solve(1),solve(-1).multiply(new Vector3(-1,1,1)));
});
