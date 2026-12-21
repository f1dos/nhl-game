import test from "node:test";
import assert from "node:assert/strict";
import {boardEdge, RINK, separateSkaters} from "../src/engine/rink";
import {PadResponse} from "../src/ui/padResponse";

test("the glass takes a normal check and leaves both skaters moving along the boards",()=>{
  for(const order of [false,true])for(const angle of [0,.45,Math.PI/2]){
    const nx=Math.cos(angle),nz=Math.sin(angle);
    const x=RINK.boardsX-RINK.cornerRadius+nx*(RINK.cornerRadius-.47);
    const z=RINK.boardsZ-RINK.cornerRadius+nz*(RINK.cornerRadius-.47);
    const pinned={x,z,vx:-2*nz,vz:2*nx,massKg:81,goalie:false};
    const hit={x:x-.61*nx,z:z-.61*nz,vx:6*nx-2*nz,vz:6*nz+2*nx,massKg:103,goalie:false};
    separateSkaters(order?[hit,pinned]:[pinned,hit],undefined,pinned);
    assert.ok(boardEdge(pinned.x,pinned.z).distance>=.46999);
    assert.ok(Math.hypot(pinned.x-hit.x,pinned.z-hit.z)>.8399);
    for(const body of [pinned,hit]){
      assert.ok(Math.abs(body.vx*nx+body.vz*nz)<1e-6);
      assert.ok(Math.abs(body.vz*nx-body.vx*nz-2)<1e-6);
    }
  }
});

test("a shoulder takes a short load, the head lags, and the knees stay bent in a double pin",()=>{
  function step(fps:number,side:number,double=false){
    const pose=new PadResponse();
    for(let i=0;i<Math.round(fps*.1);i++){
      pose.touch(1,0,.92);
      if(double)pose.touch(-1,0,.92);
      pose.advance(1/fps,0,side,true);
    }
    const roll=pose.roll;
    assert.ok(pose.sink>.4&&pose.sink<1);
    if(!double){
      assert.ok(roll*side>.52);
      assert.ok(Math.abs(pose.lag)<Math.abs(roll));
    }else assert.equal(roll,0);
    pose.advance(0,0,side,true);assert.equal(pose.roll,roll);
    for(let i=0;i<fps;i++)pose.advance(1/fps,0,side,true);
    assert.ok(Math.abs(pose.sink)+Math.abs(pose.roll)<.0001);
    return roll;
  }
  assert.ok(Math.abs(step(30,1)-step(120,1))<.055);
  assert.ok(Math.abs(step(60,-1)+step(60,1))<.00001);
  step(60,1,true);
});

test("a cut, change or stoppage discards the old load",()=>{
  const pose=new PadResponse();
  pose.touch(0,1,.85);pose.advance(.033,0,1,true);
  assert.ok(pose.fold>.02);
  pose.advance(.017,0,1,false);
  assert.equal(pose.fold,0);
  pose.touch(1,0,.9);pose.advance(.25,0,1,true);
  assert.equal(pose.sink,0);
});