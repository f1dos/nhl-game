import {test} from "node:test";
import {strict as assert} from "node:assert";
import {RushSupport} from "../src/engine/supportRoutes";
import {prepareBlock,advanceBlock,blockReach} from "../src/engine/shotBlock";
import {RINK,type Dot} from "../src/engine/rink";
import {shotContacts} from "../src/engine/shotLane";
import {padRebound} from "../src/engine/puckPhysics";
import {reboundSet} from "../src/engine/creaseRead";
import {saveMotion} from "../src/ui/goalieSave";
import type {SkaterBody,SpatialFrame} from "../src/engine/spatialMatch";
import {Vector3} from "three";
import {freeStickArc,cageGap} from "../src/ui/stickClearance";
import {readLane} from "../src/engine/cameraLane";
import {PassingView} from "../src/ui/rinkFraming";

test("a loose stick sweeps around either post but can reach into the open mouth",()=>{
  for(const sign of [-1,1]){
    const p=(x:number,y:number,z:number)=>({x:sign*(RINK.goalLine+x),y,z});
    const knob=p(-.73,1.14,1.46),heel=p(.18,.03,.87),toe=p(.47,.03,.73);
    let angle=0;
    for(let i=0;i<30;i++){
      const next=freeStickArc(knob,heel,toe,angle,1/60);
      assert.ok(Math.abs(next-angle)<.114);
      angle=next;
    }
    assert.ok(Math.abs(angle)>.1);
    assert.equal(freeStickArc(knob,heel,toe,angle,0),angle);
    const x=toe.x-knob.x,z=toe.z-knob.z;
    assert.ok(cageGap(sign*(knob.x+Math.cos(angle)*x+Math.sin(angle)*z)-RINK.goalLine,
      toe.y,knob.z+Math.cos(angle)*z-Math.sin(angle)*x)>.042);
    assert.equal(freeStickArc(p(-.71,1,.05),p(.18,.01,.1),p(.39,.01,.33),0,1/60),0);
  }
});

test("the lens follows a broken pass only as far as the interception",()=>{
  const sample=(x:number,z:number,carrierId?:string,passTarget?:string)=>
    ({puck:{x,z},bodies:[],cues:[],carrierId,passTarget} as unknown as SpatialFrame);
  const start=sample(16,-4,"passer");
  const path=[start,sample(18,-2,undefined,"wing"),sample(20,1,"defender"),sample(23,6,"defender")];
  const {relay}=readLane(start,path,1,{rake:.2,rail:1});
  assert.deepEqual(relay,{x:4,z:5});
  const view=new PassingView();
  const compose=(flight?:Dot,dt=1/60,cut=false)=>{
    const eye=new Vector3(0,6,9),target=new Vector3();
    view.compose(eye,target,new Vector3(),flight,16/9,dt,cut);
    return {eye,target};
  };
  const pass=compose(relay,1/60,true);
  assert.ok(pass.eye.y>6 && pass.target.x>0);
  assert.deepEqual(compose(undefined,0),pass);
  const received=compose();
  assert.ok(received.eye.y<pass.eye.y && received.eye.y>6);
  assert.ok(received.target.x>0 && received.target.x<pass.target.x);
  view.reset();
  assert.deepEqual(compose(),{eye:new Vector3(0,6,9),target:new Vector3()});
});

const skater=(id:string,x:number,z:number,side=0,vx=0,vz=0):SkaterBody=>({id,x,z,vx,vz,side,goalie:false});
const near=(a:number,b:number)=>assert(Math.abs(a-b)<1e-6,`${a} vs ${b}`);

test("a wide entry holds the blue line, then drives the middle with a high outlet",()=>{
  for(const d of [1,-1])for(const w of [1,-1]){
    const rush=new RushSupport();
    const bodies=[skater("C",4*d,1*w,0,6*d),skater("W",4*d,-7*w,0,5*d)];
    const owner=skater("R",6*d,5*w,0,6*d);
    const spots=new Map<string,Dot>();
    assert.equal(rush.set(spots,bodies,owner,owner,d,[],6.5),"C");
    assert(spots.get("C")!.x*d<RINK.blueLine);
    owner.x=11*d;
    assert.equal(rush.set(spots,bodies.reverse(),owner,owner,d,[],6.5),"C");
    const high=spots.get("W")!,inside=spots.get("C")!;
    assert(inside.x*d>12 && Math.abs(inside.z)<2.1);
    assert(high.x*d<11 && high.z*w<-4);
    assert.equal(rush.set(spots,bodies,{...owner,vx:-4*d},owner,d,[],6.5),undefined);
  }
});

test("one defender plants before contact and the blade faces the shooter",()=>{
  for(const d of [1,-1]){
    const shooter=skater("S",15*d,0);
    const defence=[skater("D",18*d,.16,1),skater("D2",20*d,-.3,1),skater("W",18*d,3,1)];
    const block=prepareBlock([shooter,...defence],shooter,shooter,d,()=>false,()=>83)!;
    assert.equal(block.player.id,"D");
    const a=advanceBlock(block.read,true,.1)!;
    const b=advanceBlock(a,true,.1)!;
    const c=advanceBlock(b,false,.1)!;
    assert(0<a.weight && a.weight<b.weight && c.weight===1);
    assert.equal(a.previous,0);
    assert.equal(c.previous,b.weight);
    assert(c.depth>.88 && blockReach(c).x*d<0);
    assert.equal(advanceBlock(c,false,.7),undefined);
    assert.equal(prepareBlock(defence,shooter,shooter,d,()=>true,()=>95),undefined);
    assert.equal(prepareBlock([{...defence[0],vx:9*d}],shooter,shooter,d,()=>false,()=>94),undefined);
    const trailer=prepareBlock([{...defence[0],vx:6.4*d}],shooter,shooter,d,()=>false,()=>94)!;
    assert.equal(trailer.read.depth,0);
  }
});

test("a trailing blade cannot block a rising or receding shot from a distance",()=>{
  for(const sign of [-1,1]){
    const b=skater("D",18,sign*1.1,1);
    const hits=(start:number,y:number,z:number)=>{
      const blade={x:18,z:sign*z};
      return shotContacts({x:start,z:0,y},{x:20,z:0,y},
        {side:0,shooter:"S"},[b],[b],[blade],()=>blade);
    };
    assert.equal(hits(16,.04,.14)[0].kind,"stick");
    assert.equal(hits(16,.04,.24).length,0);
    assert.equal(hits(16,.32,0).length,0);
    assert.equal(hits(18.07,.04,.03).length,0);
  }
});

test("a planted shin covers a low shot, not a rising puck or a team mate",()=>{
  const shoot=skater("S",15,0),b=skater("D",18,.30,1);
  const blk=prepareBlock([b],shoot,shoot,1,()=>false,()=>94)!;
  const path=(y:number)=>shotContacts({x:16,z:0,y},{x:20,z:0,y},
    {side:0,shooter:"S"},[b],[b],[{x:17,z:1}],()=>({x:17,z:1}));
  assert.equal(path(.1).length,0);
  b.brace=advanceBlock(blk.read,true,.3);
  assert.equal(path(.1)[0].kind,"body");
  assert.equal(path(.95).length,0);
  b.side=0;
  assert.equal(path(.1).length,0);
});

test("pad angle, incoming velocity and pad movement change the rebound",()=>{
  for(const d of [1,-1]){
    const k={x:25*d,z:0,vx:0,vz:0};
    const draw=(z:number,vz:number,shift=0)=>padRebound({...k,vz:shift},
      {x:26*d,z:z+vz*1.24/26,y:.19},{vx:26*d,vz,vy:0,spin:40},80);
    const centre=draw(0,0),left=draw(-.72,0),right=draw(.72,0);
    near(left.vz,-right.vz);near(left.vx,right.vx);
    assert(centre.vx*d<0 && Math.abs(centre.vz)<.001);
    assert(right.vz>0 && right.vx*d<0);
    assert(draw(.72,5).vz>draw(.72,-5).vz);
    assert(draw(.72,0,1.4).vz!==right.vz);
    for(const z of [.15,.3,.62,.75,.81])for(const v of [-10,-5,0,5,10]){
      const r=draw(z,v);
      assert(Math.hypot(r.vx,r.vz)<=11.00001 && r.vx*d<0 && Math.abs(r.spin)<=125);
    }
  }
});

test("a lateral rebound leads the pads without pulling a held save out of the crease",()=>{
  const a=reboundSet(2.4,.15,{vx:-4,vz:7},-1,0,.1,80);
  const b=reboundSet(2.4,-.15,{vx:4,vz:-7},1,0,.1,80);
  near(a.z,-b.z);near(a.out,b.out);
  assert(a.z>.35 && a.z<=1.07 && a.out>.5);
  const low=saveMotion(.48,.18,.7,.08,.3,1,false,0);
  const held=saveMotion(.48,.18,.7,.08,1,.3,true,0);
  assert(low.push>.9 && low.drop>.95);
  assert.equal(held.push,0);
  assert.equal(saveMotion(1,.18,.7,.08,.82,1,false,0).drop,0);
});