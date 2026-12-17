import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { BENCH, RINK, insideRink } from "../src/engine/rink";
import { getReady, enterIce, glideFromRail, railZ, vaultTime } from "../src/ui/benchChange";
import { clearOfficial, blueLineStation, yieldLane } from "../src/ui/officialRoute";
import { BroadcastDirector } from "../src/ui/broadcastDirector";
import type { SpatialFrame } from "../src/engine/spatialMatch";

test("the called player clears the seated unit and leaves the door lane free",()=>{
  for(const side of [0,1]) for(const dir of [-1,1]) for(const fps of [30,60,120]){
    const seat=BENCH.centerX[side]-dir*4.4;
    let pos={x:seat,z:Number(BENCH.seatZ)};
    for(let i=0;i<fps*3;i++){
      const next=getReady(pos.x,pos.z,seat,side,dir,true,false,1/fps);
      if(pos.z<BENCH.seatZ+.30)assert.equal(next.x,seat);
      assert.ok(next.z<=railZ);
      pos=next;
    }
    assert.ok(Math.abs(pos.x-BENCH.centerX[side]-dir*1.35)<.01);
    assert.equal(pos.z,railZ);
    for(let i=0;i<fps*4;i++)pos=getReady(pos.x,pos.z,seat,side,dir,false,false,1/fps);
    assert.deepEqual(pos,{x:seat,z:BENCH.seatZ});
  }
});

test("clearing the boards has a finite landing and a speed-limited handoff to a moving skater",()=>{
  for(const fps of [30,60,120]){
    const dt=1/fps,wait=.28;
    let pos={x:0,z:Number(BENCH.seatZ)},settled=false,progress=0;
    for(let i=1;i<=fps*5;i++){
      const t=i*dt,tx=Math.min(14,7*t);
      const next=enterIce(t,0,BENCH.seatZ,tx,-9,wait);
      const step=glideFromRail(pos,next,dt);
      assert.ok(next.progress>=progress && next.progress<=1);
      assert.ok(Math.hypot(step.x-pos.x,step.z-pos.z)<=11.15*dt+1e-8);
      if(t<wait)assert.ok(next.onRail && next.z<=railZ);
      if(t>wait+vaultTime)assert.equal(next.progress,1);
      progress=next.progress;
      pos=step;
      if(next.done && step.settled){
        assert.equal(step.x,tx);
        assert.equal(step.z,-9);
        settled=true;break;
      }
    }
    assert.ok(settled);
  }
  assert.equal(glideFromRail({x:1,z:0},{x:5,z:2},0).x,1);
});

test("officials sidestep a direct rush and stay inside the rounded boards",()=>{
  for(const side of [-1,1]){
    const o={x:0,z:12*side,vx:0,vz:0};
    const b={x:-3,z:o.z,vx:8,vz:0};
    const step=yieldLane(o,[b],1/30);
    assert.ok(step.z*side<0 && o.vz*side<0);
    const corner={x:29*side,z:12*side};
    const safe=insideRink(corner.x,corner.z,.7);
    assert.ok(clearOfficial(corner));
    assert.deepEqual(corner,safe);
    const before={...o};
    yieldLane(o,[{...b,vx:-8}],1/30);
    assert.deepEqual(o,before);
  }
});

test("linesmen keep opposite blue lines through a turnover",()=>{
  for(const end of [-1,1])for(const x of [-27,-1,1,27]){
    const position=blueLineStation(end,-end,{x,z:4},-6);
    assert.ok(Math.abs(position.x*end-RINK.blueLine)<1.5);
    assert.ok(position.z*end<-10);
  }
});

test("icing frames the correct bench and never holds the bench shot over live play",()=>{
  for(const side of [0,1] as const){
    const director=new BroadcastDirector();
    const dot={x:0,z:0};
    const f:SpatialFrame={tick:232,puck:{...dot,y:0},dot,cues:[],bodies:[],penaltyBox:[],
      stoppage:{kind:"icing",side,t:.3,length:2,phase:"whistle",actor:"ice",variant:0,dot}};
    const next=()=>director.update(1/60,"broadcast",f,new Vector3(),1,()=>undefined);
    const shot=next();
    assert.equal(shot.shot,"bench");
    assert.equal(shot.look.x,BENCH.centerX[side]);
    f.stoppage=undefined;
    assert.equal(next().shot,"main");
  }
});