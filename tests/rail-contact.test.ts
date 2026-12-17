import {test} from "node:test";
import {strict as assert} from "node:assert";
import {bladeSweep,BladeCarry} from "../src/engine/bladeCarry";
import {boardEdge,RINK} from "../src/engine/rink";
import {joinContest,pryRim,reachIn} from "../src/engine/puckContest";
import type {InsideDuel} from "../src/engine/insideBattle";
import type {SkaterBody} from "../src/engine/spatialMatch";
import {PanelResponse} from "../src/ui/panelResponse";

test("the rounded toe catches a lateral sweep on both sides, the back does not",()=>{
  for(const s of [-1,1]){
    const touch=bladeSweep(.022,.18*s,0,-.14*s,1,0)!;
    assert.ok(touch&&touch.time>0&&touch.time<1&&touch.nz*s>0);
    assert.ok(Math.abs(Math.hypot(touch.nx,touch.nz)-1)<1e-8);
    assert.equal(bladeSweep(.022,.18*s,0,.14*s,1,0),undefined);
    assert.equal(bladeSweep(-.02,.18*s,0,-.14*s,1,0),undefined);
  }
});

test("reception conserves shared travel and keeps all blade samples inside the kick plate",()=>{
  for(const s of [-1,1]){
    const b={x:-3,z:s*(RINK.boardsZ-.51),vx:3.1,vz:0};
    const puck={x:b.x+.4,z:s*(RINK.boardsZ-.048),y:.018};
    const carry=new BladeCarry();
    carry.start(b,puck,b);
    assert.equal(carry.vx,b.vx);assert.equal(carry.vz,b.vz);
    for(let i=0;i<14;i++){
      const before={x:b.x+.4,z:b.z+.71*s};
      b.x+=.31;
      const {path}=carry.advance(puck,b,before,{x:before.x+.31,z:before.z},.1,83,-s,false,.75);
      for(let k=0;k<path.length;k+=5){
        assert.ok(boardEdge(path[k+2],path[k+3]).distance>=.011999);
        if(k)assert.ok(Math.abs(path[k+4]-path[k-1])<=.00801);
      }
    }
  }
});

test("an inside pin has at most two helpers on distinct lanes, clear of the line change",()=>{
  const make=(id:string,x:number,z:number,side:number)=>({id,x,z,vx:0,vz:0,side,goalie:false} as SkaterBody);
  const a=make("a",0,12.6,0),b=make("b",0,11.73,1),puck={x:.15,z:12.33};
  const bodies=[a,b,make("c",1.3,12.16,0),make("d",-1.27,11.8,1),
    make("e",.75,11.75,0),{...make("g",.6,12.3,1),goalie:true}];
  const pair={inside:"b",outside:"a",age:.72,lean:.88,zone:"boards",side:1} as InsideDuel;
  const join=(p:InsideDuel)=>joinContest(p,bodies,puck,new Set(["e"]),()=>false);
  assert.equal(join({...pair,zone:"screen"}),undefined);
  assert.equal(join({...pair,age:.05}),undefined);
  const group=join(pair)!;
  assert.deepEqual(group.helpers.map(h=>h.id),["c","d"]);
  const [dig,close]=group.helpers;
  assert.equal(dig.lane,-close.lane);
  reachIn(group,bodies,puck,pair.age);
  for(const h of group.helpers){
    assert.ok(boardEdge(h.blade.x,h.blade.z).distance>0);
    assert.notEqual(h.previous,bodies.find(b=>b.id===h.id));
  }
  const push={...dig,previous:{x:.23,z:12.33},blade:{x:.157,z:12.33},sweep:.89};
  const v={vx:0,vz:0,spin:0};
  assert.equal(pryRim(push,make("far",4,12.3,0),puck,puck,v,.1),undefined);
  assert.equal(pryRim({...push,sweep:0},make("near",1.1,12.33,0),puck,puck,v,.1),undefined);
  const shot=pryRim({...push,previous:{x:.31,z:12.33}},make("near",1.1,12.33,0),puck,puck,v,.1);
  assert.ok(shot&&shot.vx<0);
  assert.equal(v.vx,0);
});

test("a sustained shoulder load relaxes and a camera reset clears it",()=>{
  const p=new PanelResponse();
  for(let i=0;i<25;i++){p.press(0,12.7,.8);p.advance(1/30)}
  assert.ok(p.flex.value.z>.01&&p.flex.value.z<.025);
  for(let i=0;i<90;i++)p.advance(1/30);
  assert.equal(p.flex.value.z,0);
  p.press(0,12.7,.7);p.advance(1/30);p.reset();
  assert.equal(p.flex.value.length(),0);
});