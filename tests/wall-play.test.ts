import {test} from "node:test";
import assert from "node:assert/strict";
import type { SkaterBody } from "../src/engine/spatialMatch";
import type { InsideDuel } from "../src/engine/insideBattle";
import { boardEdge, RINK } from "../src/engine/rink";
import { wallRead, steerWall } from "../src/engine/wallRead";
import { SkateWake } from "../src/ui/skateWake";
import { drawStance } from "../src/ui/dotStance";

const duel:InsideDuel={zone:"boards",inside:"pin",outside:"puck",
  drive:.69,counter:.3,age:.43,lean:.89,nx:0,nz:1,side:1,phase:0,cycle:0};
const player=(id:string,x:number,z:number,side=0):SkaterBody=>({
  id,x,z,side,vx:0,vz:0,goalie:false
});
const defender=(b:SkaterBody)=>b.id.startsWith("D");

test("a pin opens a single outlet and an inside check, leaving the slot, point and shift intact",()=>{
  for(const dir of [-1,1]) for(const wall of [-1,1]){
    const puck=player("puck",dir*14,wall*12.23);
    const actors=[puck,player("pin",dir*14,wall*11.36,1),player("out",dir*19,wall*9),
      player("change",dir*17,wall*10),player("guard",dir*17,wall*7,1),
      player("D1",dir*18,wall*7,1),player("D2",dir*12,wall*8),player("screen",dir*20,wall*2)];
    const original=structuredClone(actors);
    const read=wallRead(duel,puck,actors,dir,new Set(["change"]),defender);
    assert.ok(read);
    assert.equal(read.outlet,"out");
    assert.equal(read.guard,"guard");
    assert.ok(read.shade && Math.abs(read.shade.z)<Math.abs(read.pocket.z));
    assert.ok(boardEdge(read.pocket.x,read.pocket.z).distance>1);
    const spots=new Map(actors.map(b=>[b.id,{x:b.x,z:b.z}]));
    steerWall(spots,read);
    assert.deepEqual(actors,original);
    assert.deepEqual([...spots.keys()].filter((id,i)=>spots.get(id)!.x!==original[i].x),["out","guard"]);
  }
});
test("no support across the blue line, through a closing player or after a change of ownership",()=>{
  const puck=player("puck",6.9,-12), option=player("wing",2,-8);
  const read=wallRead(duel,puck,[puck,option],1,new Set(),defender);
  assert.ok(read && read.pocket.x<RINK.blueLine && !read.guard);
  const close=player("mark",read.pocket.x,read.pocket.z+1.65,1);
  close.vz=-6;
  assert.equal(wallRead(duel,puck,[puck,option,close],1,new Set(),defender),undefined);
  assert.equal(wallRead(duel,option,[puck,option],1,new Set(),defender),undefined);
  assert.equal(wallRead({...duel,age:.02},puck,[puck,option],1,new Set(),defender),undefined);
  assert.equal(wallRead(duel,puck,[puck,option],1,new Set(["wing"]),defender),undefined);
});
test("a skater does not animate a faceoff win before the puck reaches the dot",()=>{
  for(const seed of [.2,.42,.8]){
    for(let i=0;i<120;i++)assert.deepEqual(drawStance(-i/60,seed,true),drawStance(-i/60,seed,false));
    assert.ok(drawStance(.21,seed,true).torque>drawStance(.21,seed,false).torque);
    assert.equal(drawStance(.44,seed,true).planted,0);
  }
});
test("edge spray follows the loaded skate and cuts immediately on a jump",()=>{
  for(const hz of [30,60,120]){
    const load=new SkateWake(),glide=new SkateWake(),free=new SkateWake();
    let chips=0,light=0;
    for(let i=0;i<hz;i++){
      const z=4*i/hz,x=2.3*i/hz;
      chips+=load.update(i,1/hz,x,z,0,false,.94);
      light+=free.update(i,1/hz,x,z,0,false,0);
      assert.equal(glide.update(i,1/hz,0,z,0,false,1),0);
    }
    assert.ok(chips>light*2 && chips>60 && load.along>3.9);
    assert.equal(load.update(hz,1/hz,13,6,0,true,1),0);
    assert.equal(load.along,0);
  }
});
