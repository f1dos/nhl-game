import { test } from "node:test";
import assert from "node:assert/strict";
import { BoardRelease } from "../src/ui/skatingEdges";
import { bladeReach, samplePass } from "../src/ui/stickSample";

function skate(hz:number, side:number, hand:number, ticks:number, speed=2, checking=false) {
  const exit=new BoardRelease();
  let peak=0, hip=0, shoulder=0, shoulderAt=0, hipAt=0;
  for(let i=-ticks;i<hz;i++){
    exit.advance(1/hz,i<0?1:0,side*.8,0,checking,0,hand,speed,speed>0?1:0,1);
    if(i<0) assert.equal(exit.drive,0);
    peak=Math.max(peak,exit.drive);
    if(Math.abs(exit.hip)>Math.abs(hip)){hip=exit.hip;hipAt=i/hz;}
    if(Math.abs(exit.shoulder)>Math.abs(shoulder)){shoulder=exit.shoulder;shoulderAt=i/hz;}
  }
  assert.equal(exit.drive,0);
  return {peak,hip,shoulder,hipAt,shoulderAt};
}

test("escaping a board pin leads with the hip on either grip and either wall",()=>{
  for(const hz of [30,60,120])for(const side of [-1,1])for(const hand of [-1,1]){
    const a=skate(hz,side,hand,hz/2);
    const b=skate(hz,side,hand,hz/2,2,true);
    assert.ok(a.peak>.7 && a.hipAt>.12 && a.hipAt<.25);
    assert.ok(a.shoulderAt>a.hipAt && a.shoulderAt<.34);
    assert.equal(Math.sign(a.shoulder),hand*side);
    assert.equal(Math.sign(b.hip),-Math.sign(a.hip));
    assert.deepEqual(a,skate(hz,-side,-hand,hz/2));
  }
});

test("no extra kick after a brush, a stationary hold, a flyby or a recycled shift",()=>{
  assert.equal(skate(60,1,1,2).peak,0);
  assert.equal(skate(60,1,1,30,0).peak,0);
  assert.equal(skate(60,1,1,30,8).peak,0);
  const exit=new BoardRelease();
  for(let i=0;i<22;i++)exit.advance(1/60,1,1,0,false,0,1,0,0,1);
  exit.reset();
  exit.advance(.1,0,0,0,false,0,1,2,1,1);
  assert.equal(exit.drive,0);
});

test("a blade leaving the puck alone during a coast still meets the rim on the next tap",()=>{
  const heel={x:0,z:0},toe={x:.25,z:0},target={x:.14,z:0,lift:0};
  const disc={x:.14,z:.24,impact:0};
  const free=bladeReach(heel,toe,disc,target);
  assert.ok(Math.abs(free?.z??0)<.015);
  const hit=bladeReach(heel,toe,{...disc,impact:1},target)!;
  assert.ok(Math.abs(hit.z-.194)<1e-6);
});

test("a firm delivery has a longer load than a touch but releases at the same spot",()=>{
  const feed=(vx:number,t:number)=>samplePass({id:"a",target:"b",dx:.71,dz:.3,vx,vz:0,age:0},t,
    {x:.71,z:.3},{x:0,z:0,vx:0,vz:0})!.blade;
  assert.ok(feed(5,0).x-feed(14,0).x>.08);
  assert.deepEqual(feed(5,1),feed(14,1));
});
