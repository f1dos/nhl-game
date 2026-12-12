import {strict as assert} from "node:assert";
import {SkatingEdges,arcStep} from "../src/ui/skatingEdges.ts";

const banks:number[]=[];
for(const hz of [30,60,120]){
  for(const mirror of [1,-1]){
    const skater=new SkatingEdges();
    const dt=1/hz;
    for(let i=0;i<2*hz;++i)skater.advance(0,8,Math.sin(i*dt*5)*.8,mirror,false,0,dt);
    assert.equal(skater.bank,0,"looking across the ice must not initiate a curve");
    assert(skater.coast>.96);
    for(let i=1;i<=hz;++i){
      const theta=i*dt;
      skater.advance(8*Math.sin(theta),8*Math.cos(theta),theta,mirror,false,0,dt);
    }
    const bank=mirror*skater.bank;
    assert(bank>.61&&bank<.75);
    banks.push(bank);
    const free=arcStep(-mirror,skater.bank,.85,.115);
    const ice=arcStep(-mirror,skater.bank,.85,0);
    assert(free.lead>.095 && free.lift>.016 && free.inward>.07);
    assert.equal(ice.inward+ice.lift,0);
    let peak=0;
    for(let i=1;i<hz/2;++i){
      const v=8-16*i*dt;
      skater.advance(v*Math.sin(1),v*Math.cos(1),1+.2*Math.sin(i),mirror,true,0,dt);
      assert(skater.skid*mirror>=0);
      peak=Math.max(peak,Math.abs(skater.skid));
    }
    assert(peak>.8);
    skater.reset();
    for(let i=0;i<hz;++i)skater.advance(0,-5,0,mirror,false,0,dt);
    assert(skater.reverse>.99);
    assert.equal(skater.skid,0);
    skater.reset();assert.equal(skater.reverse,0);
  }
}
assert(Math.max(...banks)-Math.min(...banks)<.015);
console.log("Steady glide, mirrored arc, skating backwards, stop direction, outside blade recovery at 30/60/120 Hz",banks);
