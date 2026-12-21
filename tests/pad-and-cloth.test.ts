import test from "node:test";
import assert from "node:assert/strict";
import {Vector4} from "three";
import {HemChain} from "../src/ui/hemChain";
import {PadFriction} from "../src/ui/contactStance";
import {PadSlide} from "../src/ui/goalieSave";
import {DiscTilt} from "../src/ui/iceTimeline";
import {deflectShot,receptionContact,surfaceImpulse} from "../src/engine/puckPhysics";
import {PUCK_RADIUS} from "../src/engine/goalGeometry";

test("moving contacts conserve or dissipate relative energy, including spin",()=>{
  const energy=(v:{vx:number,vz:number,spin:number})=>
    (v.vx-2)**2+(v.vz+1)**2+.5*(v.spin*PUCK_RADIUS)**2;
  for(const vx of [-34,-10,-1,0,1,2.1])for(const vz of [-21,0,7])for(const spin of [-150,0,150]){
    const v={vx,vz,spin},before=energy(v);
    surfaceImpulse(v,1,0,2,-1,.59,.19);
    assert.ok(energy(v)<=before+1e-8);
    if(vx>=2)assert.deepEqual(v,{vx,vz,spin});
    else assert.ok(v.vx>2);
  }
  const v={vx:4,vz:3,spin:100};
  deflectShot({x:1,y:.04,z:0},v,{x:0,z:0},{vx:0,vz:0},true,.8);
  assert.deepEqual(v,{vx:4,vz:3,spin:100});
  const plus={vx:-8,vz:0,spin:90},minus={...plus,spin:-90};
  for(const p of [plus,minus])surfaceImpulse(p,1,0,0,0,.4,.32);
  assert.ok(plus.vz<0 && minus.vz===-plus.vz);
});

test("receiving across the shaft uses the actual contact centre and recognises an outgoing bounce",()=>{
  const a={x:0,z:-.59},b={x:0,z:.59};
  const hit=receptionContact({x:-.55,y:.018,z:0},{x:.55,y:.018,z:0},a,a,b,b,false);
  assert.ok(hit && !hit.bodyHit && hit.offsetX<0 && Math.abs(hit.offsetZ)<1e-6);
  assert.equal(hit.separating,false);
  const leaving=receptionContact({x:-.28,y:.018,z:0},{x:-1,y:.018,z:0},a,a,b,b,false);
  assert.equal(leaving?.separating,true);
});

test("a loaded leg catches the loose hem on its own side, goalie padding lifts it further",()=>{
  const s=new HemChain(),k=new HemChain(),v=new Vector4(0,0,0,0);
  for(let i=0;i<60;i++){
    s.advance(1/60,v,v,v,0,0,1,0);
    k.advance(1/60,v,v,v,0,0,1,0,true,1);
  }
  assert.ok(s.hem.value[1].y>s.hem.value[3].y+.005);
  assert.ok(k.hem.value[1].y>s.hem.value[1].y+.008);
  assert.ok(k.belt.value[1].x>s.belt.value[1].x+.006);
  const before=s.hem.value[0].y;
  const arm=new Vector4(1,0,0,0);
  s.advance(.05,v,v,arm,0,0,1,0);
  assert.ok(s.belt.value[0].y>s.hem.value[0].y-before-.014);
  for(let i=0;i<180;i++){
    s.advance(1/60,v,v,arm,0,0,1,0);
    for(let n=0;n<8;n++)assert.ok(s.belt.value[n].y-s.hem.value[n].y<=.046001);
  }
  s.reset();
  for(const band of [s.hem,s.belt])assert.ok(band.value.every(p=>p.lengthSq()===0));
});

test("cloth phase and waist shear agree between 30 and 120 fps",()=>{
  const v=new Vector4(0,0,0,0);
  const run=(fps:number)=>{
    const chain=new HemChain();
    chain.advance(1/fps,v,v,v,0,0);
    for(let i=0;i<fps/6;i++)chain.advance(1/fps,v,v,v,.68,.8,.2,.9,true,.9);
    return chain;
  };
  const a=run(30),b=run(120);
  for(let i=0;i<8;i++){
    assert.ok(a.belt.value[i].clone().sub(b.belt.value[i]).length()<.003);
    assert.ok(a.hem.value[i].clone().sub(b.hem.value[i]).length()<.004);
  }
});

test("a goalie glides on the lead knee, brakes after the stop and does not drift through the post",()=>{
  const mover=new PadSlide(),pin=new PadSlide();
  for(let i=0;i<16;i++){
    mover.step(1/60,-3,.96,0);
    pin.step(1/60,-3,.96,-1);
  }
  assert.ok(mover.travel<-.85);
  assert.equal(pin.travel,0);
  mover.step(1/30,0,1,0);
  assert.ok(mover.load<-.6 && mover.brake<-.2);
  for(let i=0;i<120;i++)mover.step(1/60,0,0,0);
  assert.ok(Math.abs(mover.load)+Math.abs(mover.brake)<.001);
});

test("pad drag depends on relative closing and sliding, unwinds after separation",()=>{
  const a=new PadFriction(),b=new PadFriction(),c=new PadFriction();
  for(let i=0;i<12;i++){
    a.step(1/60,.64,0,3,-2,1);b.step(1/60,.64,0,-1,2,1);c.step(1/60,.64,0,0,0,1);
  }
  assert.ok(a.crush>.6 && a.shear<-.4 && b.shear>.4);
  assert.equal(b.crush+c.crush+c.shear,0);
  for(let i=0;i<100;i++)a.step(1/60,0,0,0,0,0);
  assert.equal(a.crush,0);
});

test("only airborne pucks nutate, spin stabilises and the disc settles on the ice",()=>{
  const flat=new DiscTilt(),slow=new DiscTilt(),fast=new DiscTilt();
  for(let i=0;i<24;i++){
    flat.advance(.018,80,1/60);
    slow.advance(.32,1,1/60);
    fast.advance(.32,100,1/60);
  }
  assert.equal(flat.angle,0);
  assert.ok(slow.angle>fast.angle && fast.angle>.08);
  slow.advance(.018,30,1/60);
  assert.ok(slow.floor>.0127);
  for(let i=0;i<60;i++)slow.advance(.018,30,1/60);
  assert.ok(Math.abs(slow.angle)<.0001);
});