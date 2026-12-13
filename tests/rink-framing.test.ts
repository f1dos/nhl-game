import {test} from "node:test";
import {strict as assert} from "node:assert";
import {PerspectiveCamera, Vector3} from "three";
import {BroadcastDirector} from "../src/ui/broadcastDirector";
import {RINK} from "../src/engine/rink";
import {PanelResponse} from "../src/ui/panelResponse";
import {SkateWake} from "../src/ui/skateWake";
import {IceTimeline,drawFall,ShotClock,FlightFinish,landsAtDot} from "../src/ui/iceTimeline";
import {RinkFraming} from "../src/ui/rinkFraming";

test("manual camera changes are visible on the first paused frame and leave no spring momentum",()=>{
  const director=new BroadcastDirector(),puck=new Vector3(19,.02,6);
  for(const mode of ["broadcast","follow","stands","overhead","close","follow"] as const){
    const view=director.update(0,mode,undefined,puck,2,()=>undefined);
    assert.ok(view.cut);
    const start=view.pos.clone(),aim=view.look.clone();
    const reference=new BroadcastDirector().update(0,mode,undefined,puck,2,()=>undefined);
    assert.ok(reference.pos.equals(start) && reference.look.equals(aim));
    const next=director.update(.016,mode,undefined,puck,2.016,()=>undefined);
    assert.ok(!next.cut && next.pos.distanceTo(start)<1e-6 && next.look.distanceTo(aim)<1e-6);
  }
});

test("tactical view includes both end boards after resizing while paused",()=>{
  const director=new BroadcastDirector();
  for(const aspect of [21/9,16/9,4/3,1,9/16,.4]){
    const view=director.update(0,"overhead",undefined,new Vector3(),1,()=>undefined,aspect);
    const lens=new PerspectiveCamera(view.fov,aspect,.1,260);
    lens.position.copy(view.pos);lens.lookAt(view.look);lens.updateMatrixWorld();
    for(const x of [-RINK.boardsX,RINK.boardsX])for(const z of [-RINK.boardsZ,RINK.boardsZ]){
      const corner=new Vector3(x,1.3,z).project(lens);
      assert.ok(Math.abs(corner.x)<.96 && Math.abs(corner.y)<.8 && corner.z<1);
    }
  }
});

test("opening tactics, resuming and cutting to a new play do not consume motion",()=>{
  const clock=new IceTimeline();
  assert.equal(clock.advance(400,true),0);
  assert.equal(clock.advance(415,true),15);
  assert.equal(clock.advance(421,false),15);
  assert.equal(clock.advance(80000,false),15);
  assert.equal(clock.advance(85000,true),15);
  assert.equal(clock.advance(85018,true),33);
  assert.equal(clock.advance(90400,true,true),33);
  assert.equal(clock.advance(90416,true),49);
  assert.equal(clock.advance(99999,true),174);
});

test("a draw stays in the glove, falls with gravity and lands on the dot",()=>{
  for(const height of [.62,.81,1.05]){
    const time=Math.sqrt((height-.018)*2/9.81);
    assert.deepEqual(drawFall(height,time+.1),{height,fraction:0});
    assert.ok(Math.abs((height-drawFall(height,time/2).height)/(height-.018)-.25)<1e-6);
    assert.ok(Math.abs(drawFall(height,-.1).height-.018)<1e-6);
  }
});

test("the puck stays in the unobstructed part of the actual perspective projection",()=>{
  const framing=new RinkFraming();
  for(const aspect of [9/16,4/3,16/9,21/9]){
    const camera=new PerspectiveCamera(38,aspect,.01,100);
    const target=new Vector3(22,.6,1);
    const eye=new Vector3(17,5,8);
    framing.reset();
    for(let i=0;i<240;i++){
      const point=new Vector3(19+9*Math.sin(i/40),.018+Math.sin(i/15)**2,11*Math.cos(i/27));
      framing.follow(eye,target,point,aspect,camera.fov,1/60);
      camera.position.copy(framing.position);
      camera.lookAt(framing.look);
      camera.updateMatrixWorld();
      const p=point.project(camera);
      assert.ok(Math.abs(p.x)<.811 && Math.abs(p.y-.012)<.681 && Math.abs(p.z)<1);
    }
    framing.reset();
    framing.follow(eye,target,target,aspect,camera.fov,0);
    assert.ok(framing.position.distanceTo(eye)<1e-7);
  }
});

test("the hand track ends on tied draws as well as clean wins",()=>{
  assert(landsAtDot([{kind:"faceoff"}],false));
  assert(!landsAtDot([{kind:"faceoff"}],true));
  assert(!landsAtDot([{kind:"pass"}],false));
});
test("an early save finishes at the real contact before following the glove",()=>{
  const flight=new FlightFinish();
  let prior=new Vector3(23.57,.52,-2.53);
  const glove=new Vector3(24.45,.50,-1.89);
  const next=glove.clone();
  flight.step(prior,next,1/60,true);
  assert(Math.abs(prior.distanceTo(next)-.6)<1e-6);
  prior=next.clone();
  next.x+=.1;
  flight.step(prior,next,1/60,false);
  assert(next.equals(glove));
  flight.reset();
  const far=new Vector3(24.6,.5,-1.85);
  flight.step(glove,far,1/60,false);
  assert.equal(far.x,24.6);
});

test("a shot travels at a steady speed through uneven presentation ticks",()=>{
  const flight=new ShotClock();
  flight.start(300);
  for(const speed of [1,100/92]){
    flight.start(300);
    for(let i=1;i<30;i++){
      const now=300+i*1000/60;
      const frame=Math.floor(i*speed/6+(i%2?.08:0));
      const u=flight.progress(now,frame,6,speed,false);
      assert.ok(Math.abs(u-i*speed/36)<.00001);
      assert.equal(flight.progress(now,frame,6,speed,false),u);
    }
    assert.ok(flight.progress(1200,5,6,speed,true)<1);
  }
  flight.start(1200);
  assert.equal(flight.progress(1200,0,3,1,false),0);
});

test("near-board checks flex a local pane and a cut clears its motion",()=>{
  const a=new PanelResponse(),b=new PanelResponse();
  for(const [x,z,nx,nz] of [[20,3,1,0],[1,12.5,1,0],[1,12.5,0,-1]]){
    a.hit(x,z,1,nx,nz);
    a.advance(.05);
    assert.equal(a.flex.value.z,0);
  }
  a.hit(1,12.5,1,0,1);
  b.hit(1,12.5,1,0,1);
  a.advance(.05);
  for(let i=0;i<6;i++)b.advance(1/120);
  assert(Math.abs(a.flex.value.z-b.flex.value.z)<1e-8);
  assert(a.flex.value.z>.025 && a.flex.value.z<.05);
  assert.equal(a.flex.value.y,13.2);
  a.advance(0);
  a.advance(.07);
  assert(a.flex.value.z<0);
  a.advance(.6);
  assert.equal(a.flex.value.z,0);
  b.reset();
  assert.equal(b.flex.value.z,0);
});

test("only skidding steel throws snow, with independent wakes and no teleport spray",()=>{
  const a=new SkateWake(),b=new SkateWake(),c=new SkateWake();
  let count=0;
  for(let i=0;i<60;i++){
    const z=5*i/60;
    assert.equal(a.update(i,1/60,0,z,0,false,0),0);
    const wake=b.update(i,1/60,0,z,Math.PI/2,true,0);
    assert.equal(wake,c.update(i,1/60,0,z,-Math.PI/2,true,0));
    if(wake)assert.equal(b.edge,-c.edge);
    count+=wake;
  }
  assert.ok(count>130);
  assert.equal(b.update(60,1/60,0,-12,Math.PI/2,true,0),0);
  assert.equal(b.update(63,1/60,0,-11.89,Math.PI/2,true,0),0);
});
