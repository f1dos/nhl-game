import test from "node:test";
import assert from "node:assert/strict";
import {newGame} from "../src/engine/database";
import {SpatialMatch,type SkaterBody} from "../src/engine/spatialMatch";
import {blendAction,shotLoad,unitAxis,runOn,type BladeAction} from "../src/engine/bladeAction";
import {supportLane,reachIn,type PuckContest} from "../src/engine/puckContest";
import {followThrough,quickRelease} from "../src/ui/iceTimeline";
import {sampleStrike,tipPosition,strikeFit,tapeOffset,tapeYaw} from "../src/ui/strikeMotion";
import {readScrum} from "../src/ui/scrumMotion";
import type {InsideDuel} from "../src/engine/insideBattle";

const point={x:19,y:.018,z:-8};
const action:BladeAction={id:"wing",kind:"snap",load:.3,age:0,point,low:true,axis:unitAxis(3,4)};

test("the shaft turns only enough to close a near miss during the release",()=>{
  const hand={x:0,z:0},heel={x:0,y:.016,z:.7},toe={x:0,y:.016,z:.94};
  for(const side of [-1,1]){
    const puck={x:.055*side,y:.018,z:.82};
    const shot=sampleStrike({...action,point:puck,axis:unitAxis(side,0)},1,puck)!;
    const yaw=tapeYaw(heel,toe,hand,shot);
    assert.ok(yaw*side>0 && Math.abs(yaw)<=.025);
    const gap=Math.abs(puck.x*Math.cos(yaw)-puck.z*Math.sin(yaw));
    assert.ok(gap<=.045 && gap>=.043);
    assert.equal(tapeYaw(heel,toe,hand,{...shot,age:.05}),0);
    assert.equal(tapeYaw(heel,toe,hand,{...shot,tip:true}),0);
    assert.equal(tapeYaw({...heel,y:.22},toe,hand,shot),0);
    assert.equal(tapeYaw(heel,toe,hand,{...shot,blade:{...shot.blade,x:0}}),0);
    assert.equal(tapeYaw(heel,toe,hand,{...shot,blade:{...shot.blade,z:1.2}}),0);
  }
});

test("single-tick releases never rewind the guide hand or chase a departing puck",()=>{
  for(const hz of [30,60,120]){
    let prior=-Infinity;
    for(let i=0;i<=hz*.3;i++){
      const time=10*i/hz, tick=Math.floor(time), u=time-tick;
      const frame=quickRelease(u,{x:18+u,z:-8,y:.018},point);
      const age=tick+(tick===0 ? frame.progress:followThrough(tick,u))-1;
      assert.ok(age>prior);
      if(!tick && age>=0)assert.deepEqual(frame.disc,point);
      prior=age;
    }
  }
  assert.equal(followThrough(1,0),.5);
  assert.equal(followThrough(3,.25),.25);
  for(const tip of [false,true]){
    assert.equal(strikeFit(-.16,tip),0);
    assert.equal(strikeFit(0,tip),1);
    assert.equal(strikeFit(.15,tip),0);
  }
});
test("the tape rolls on the rim on either hand and clears after release",()=>{
  for(const sign of [-1,1]){
    const correction=tapeOffset(0,sign*.24,1,0,0);
    assert.ok(Math.abs(.0381-correction.x-.044)<1e-6);
    assert.equal(Math.abs(correction.z),0);
    assert.equal(Math.abs(tapeOffset(0,sign*.24,1,0,.1).x),0);
    const across=tapeOffset(.24,0,1,0,0);
    assert.equal(Math.hypot(across.x,across.z),0);
  }
});

test("a reverse feed takes an edge, plays through the disc once and follows independently",()=>{
  assert.equal(shotLoad("snap",true,-8),.3);
  assert.ok(shotLoad("snap",false,4)<.3);
  const a=sampleStrike(action,0,point)!;
  const hit=sampleStrike(action,1,point)!;
  const next=runOn(action,.1)!;
  assert.ok(a.wind>.95 && a.blade.x<hit.blade.x);
  assert.ok(Math.abs(Math.hypot(hit.blade.x-19,hit.blade.z+8)-.0381)<1e-6);
  assert.deepEqual(hit,sampleStrike(next,0,{x:45,z:-20}));
  assert.ok(sampleStrike(next,.8,point)!.blade.z>point.z);
  assert.equal(blendAction(action,next,.4)?.age,.1*.4);
  assert.equal(runOn({...action,age:-.1},.1),undefined);
  assert.equal(runOn({...action,age:.5},.1),undefined);
});

test("a redirection passes through the contact along two distinct segments",()=>{
  const from={x:18,y:.018,z:-9},end={x:19.4,z:-7,y:.15};
  for(const turn of [.03,.37,.5229,.94]){
    const a:BladeAction={...action,kind:"tip",load:.22,age:(1-turn)*.1,from,turn};
    assert.deepEqual(tipPosition(a,0,end),from);
    assert.deepEqual(tipPosition(a,turn,end),point);
    assert.deepEqual(tipPosition(a,1,end),end);
    assert.ok(Math.abs(sampleStrike(a,turn,point)!.age)<1e-7);
    assert.equal(runOn(a,.1)?.turn,undefined);
    assert.equal(runOn(a,.1)?.from,undefined);
  }
});

test("a third body blocks the supporting stick without moving the disc",()=>{
  const sk=(id:string,x:number,z:number,side:number)=>({x,z,id,side,vx:0,vz:0} as SkaterBody);
  const h=sk("h",0,0,0),b=sk("b",.73,.02,1),p={x:1.13,z:0};
  const bodies=[h,b,sk("a",1.3,1,0)];
  const group:PuckContest={a:"a",b:"b",helpers:[{job:"dig",id:"h",lane:1,target:p,previous:h,blade:h,sweep:0,load:0}]};
  const duel={inside:"b",outside:"a",lean:.8} as InsideDuel;
  reachIn(group,bodies,p,.72);
  assert.equal(group.helpers[0].sweep,0);
  assert.ok(group.helpers[0].blade.x<.6);
  assert.ok(readScrum(h,bodies,p,duel,group)!.block>.8);
  assert.equal(readScrum(sk("away",2,3,1),bodies,p,duel,group),undefined);
  b.z=1;
  assert.equal(supportLane(h,bodies,p,1).obstruction,0);
  reachIn(group,bodies,p,.72);
  assert.ok(group.helpers[0].sweep>.8);
  assert.deepEqual(p,{x:1.13,z:0});
});

test("full TOR–MTL game prepares live strokes and records the actual tip instant",()=>{
  const g=newGame("TOR",260027,"en"),team=(id:string)=>g.teams.find(t=>t.id===id)!;
  // A clean shot need not get redirected. Exercise both an unobstructed
  // shooting game and net-front traffic, keeping the release checks in both.
  let tips=0;
  // A changed outlet can eliminate a tip opportunity in an earlier game.
  // Keep those release paths and include the screened deflections in seed 3.
  for(const seed of [6,1,2,0,3]){
    const match=new SpatialMatch(team("TOR"),team("MTL"),seed,false,{presentation:true,clockRate:2,recordReplay:true});
    let previous:BladeAction|undefined,shots=0;
    while(!match.done && match.frame.tick<50000){
      if(match.intermission)match.resume();
      match.step();
      const f=match.frame,a=f.strike;
      if(a?.age===0){
        assert.equal(previous?.id,a.id);
        assert.ok(Math.abs(previous!.age+.1)<1e-6);
        assert.ok(Math.hypot(a.point.x-f.puck.x,a.point.z-f.puck.z)<.001);
        shots++;
      }
      const tip=f.tipPlay;
      if(tip?.turn!==undefined){
        assert.ok(tip.from);
        assert.ok(tip.turn>=0&&tip.turn<=1);
        assert.ok(Math.abs(tip.age-(1-tip.turn)*.1)<1e-6);
        tips++;
      }
      previous=a;
    }
    assert.ok(match.done,`did not finish by tick ${match.frame.tick}`);
    assert.ok(shots>0,`no releases in game ${seed}`);
  }
  assert.ok(tips>0,"no tip contacts exercised");
});
