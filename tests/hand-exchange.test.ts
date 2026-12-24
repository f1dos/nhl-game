import {test} from 'node:test';
import assert from 'node:assert/strict';
import {transportBend} from '../src/ui/elbowRoom';
import {WristMotion, WristFit} from '../src/ui/gloveFit';
import {BladeApproach,clearGrip,endGrip,braceHandle, HandExchange,releasePocket,liveDrawGrip,settleBlade,sweepBearing,sweepPickup} from '../src/ui/handLeverage';
import {Object3D, Quaternion, Vector3} from 'three';
import type {RigInput} from '../src/ui/hockeyRig';

test('the top glove clears the visor without stretching the shaft or moving a loaded edge',()=>{
  const upper=new Vector3(-.24,1.19,.31),other=new Vector3(.19,1.19,.26);
  const head=new Vector3(-.03,1.3,.39);
  for(const free of [false,true]){
    const edge=new Vector3(-.30,.025,1.10),initial=edge.clone();
    const top=head.clone();
    const length=top.distanceTo(edge);
    clearGrip(top,upper,other,head,edge,length,.65,.65,free);
    assert.ok(top.distanceTo(head)>.2);
    assert.ok(top.y<head.y);
    assert.ok(top.distanceTo(upper)<=.650001);
    assert.ok(Math.abs(top.distanceTo(edge)-length)<1e-6);
    assert.equal(edge.y,initial.y);
    if(!free)assert.ok(edge.equals(initial));
  }
});

test('the blade coasts with the skater, eases a reversal and does not lag a live pass',()=>{
  const blade=new BladeApproach(),origin=new Vector3(),edge=new Vector3(0,.014,1);
  blade.follow(edge,origin,1/60,false);
  origin.x=.14;
  edge.x=.14;
  blade.follow(edge,origin,1/60,false);
  assert.equal(edge.x,origin.x);
  edge.x+=.30;
  blade.follow(edge,origin,1/60,false);
  assert.ok(edge.x>origin.x && edge.x-origin.x<=6.6/60+1e-7);
  const outbound=edge.x;
  edge.x=origin.x-.30;
  blade.follow(edge,origin,1/60,false);
  assert.ok(Math.abs(edge.x-outbound)<=6.6/60+1e-7);
  assert.equal(edge.y,.014);
  const catchPoint=new Vector3(-.23,.041,.65);
  blade.follow(edge.copy(catchPoint),origin,1/60,true);
  assert.ok(edge.equals(catchPoint));
  blade.reset();
  edge.set(.25,.02,1.08);
  const next=edge.clone();
  blade.follow(edge,origin,1/60,false);
  assert.ok(edge.equals(next));
});

test('the end of a rigid handle stays reachable on the forehand and the backhand',()=>{
  const sh=new Vector3(-.2,1.35,.2), other=new Vector3(.2,1.35,.2);
  for(const z of [.3,.64,1.1])for(const x of [-.38,.05,.38]){
    const edge=new Vector3(x,.025,z);
    const wrist=endGrip(new Vector3(-.23,1.14,.47),sh,other,edge,1.44,.64,.26,.63);
    assert.ok(Math.abs(wrist.distanceTo(edge)-1.44)<1e-6);
    assert.ok(wrist.distanceTo(sh)<=.64+1e-6);
  }
});
test('a close snap shot opens the top elbow instead of lifting the glove beside the helmet',()=>{
  const high=new Vector3(-.21,1.26,.20), other=new Vector3(.18,1.21,.05);
  for(const z of [.86,.90,.96,1]){
    const edge=new Vector3(-.14,.043,z);
    const top=endGrip(new Vector3(-.096,1.10,.37),high,other,edge,1.47,.65,.27,.65);
    assert.ok(top.x<high.x-.15);
    assert.ok(top.y<high.y+.06);
    assert.ok(top.distanceTo(high)>.24);
    assert.ok(Math.abs(top.distanceTo(edge)-1.47)<1e-6);
  }
});
test('either centre can anticipate the recovery before the draw clip finishes',()=>{
  const receive={hasPuck:false,receiving:true,bladeAim:{x:.5,z:.2,lift:0}};
  for(const won of [true,false]){
    assert.ok(liveDrawGrip(receive,won));
    assert.ok(!liveDrawGrip({...receive,bladeAim:undefined},won));
    assert.ok(!liveDrawGrip({...receive,receiving:false},won));
    assert.ok(liveDrawGrip({...receive,hasPuck:true,receiving:false,liveDisc:{x:.48,z:.2,impact:.7}},won));
  }
});

test('forearm IK twist is shared across all fits, preserving the glove target and both bone endpoints',()=>{
  const up=new Vector3(0,1,0);
  for(const sign of [-1,1]){
    const axis=new Vector3(.4*sign,.14,-.3).normalize();
    const m=new WristMotion();
    m.begin(1/60,1,false);
    m.transportArm(new Quaternion(),axis,new Quaternion(),new Quaternion());
    m.constrain(new Quaternion());
    m.begin(1/60,1,false);
    for(let i=0;i<4;i++){
      const turn=new Quaternion().setFromAxisAngle(axis,sign*2.7);
      const g=new Quaternion().setFromAxisAngle(up,-.3);
      const goal=turn.clone().multiply(g);
      const model=turn.clone();
      if(i%2)model.set(-model.x,-model.y,-model.z,-model.w);
      m.transportArm(model,axis,turn,g);
      assert.ok(turn.angleTo(new Quaternion())<=8/60+1e-6);
      assert.ok(axis.clone().applyQuaternion(turn).distanceTo(axis)<1e-6);
      assert.ok(turn.multiply(g).angleTo(goal)<1e-6);
    }
    m.reset();
    m.begin(1/60,1,false);
    const fresh=new Quaternion().setFromAxisAngle(axis,2.4);
    m.transportArm(fresh.clone(),axis,fresh,new Quaternion());
    assert.ok(fresh.angleTo(new Quaternion())>2.39);
  }
});

test('the blade crosses a reversal on a fixed-length arc without flipping or digging into the ice',()=>{
  for(const sign of [-1,1]) for(const hz of [30,60,120]){
    const radius=1.58;
    const goal=new Vector3(.69*sign,-.72,.016).normalize();
    const previous=goal.clone();previous.x*=-1;
    for(let i=0;i<hz;i++){
      const aim=goal.clone();
      sweepBearing(previous,aim,radius,7.8/hz);
      assert.ok(Math.abs(aim.length()-1)<1e-8);
      assert.equal(aim.y,goal.y);
      assert.ok(previous.distanceTo(aim)*radius<=7.8/hz+1e-8);
      previous.copy(aim);
    }
    assert.ok(previous.equals(goal));
  }
});

test('the guide turns in before touching the stick and slides along it on recovery',()=>{
  const ex=new HandExchange();
  ex.closing=1;
  let previous=0;
  for(let i=0;i<=100;i++){
    const pose=ex.recovery(i/100);
    assert.ok(pose.travel>=previous && pose.travel<=1);
    assert.ok(pose.align>=0 && pose.align<=pose.travel);
    assert.ok(pose.slide<=.06 && pose.slide>=0);
    previous=pose.travel;
  }
  assert.equal(ex.recovery(0).slide,0);
  assert.equal(ex.recovery(.97).travel,1);
  assert.ok(ex.recovery(.6).travel<.5);
  ex.reset();
  assert.ok(ex.recovery(.6).travel>.6);
});

test('the high elbow stays bent across the chest with the blade in the same backhand pocket',()=>{
  const shoulder=new Vector3(-.2,1.35,0),other=new Vector3(.2,1.35,0);
  const blade=new Vector3(-.43,.04,.26),start=new Vector3(.25,1.32,.49);
  const palm=start.clone();
  releasePocket(palm,shoulder,other,blade,true,0);
  assert.ok(palm.distanceTo(start)<1e-8);
  releasePocket(palm,shoulder,other,blade,true,1);
  assert.ok(palm.distanceTo(shoulder)<.50 && palm.y<1.28 && palm.z>.25);
  assert.deepEqual(blade.toArray(),[-.43,.04,.26]);
});

test('the guide glove anticipates contact, brakes on reversal and closes before impact',()=>{
  for(const hz of [30,60,120]){
    const exchange=new HandExchange();
    let at=0;
    for(let i=0;i<hz*.6;i++){
      const next=exchange.exchangeGrip(at,1,1/hz,false,false);
      assert.ok(next>=at && next-at<=4.35/hz+1e-8);at=next;
    }
    assert.ok(at>.94);
    assert.equal(exchange.exchangeGrip(at,0,0,true,true),at);
    for(let i=0;i<hz*.23;i++){
      const next=exchange.exchangeGrip(at,0,1/hz,true,true);
      assert.ok(next<=at && at-next<=8.3/hz+1e-8);at=next;
    }
    assert.ok(at<.055);
    exchange.reset();assert.equal(exchange.closing,0);
  }
});

test('closing speed prepares a loose-puck pickup before possession on either hand',()=>{
  for(const hand of [-1,1]) for(const hz of [30,60,120]){
    const ex=new HandExchange();
    const update=(z:number)=>ex.update(1/hz,{x:0,z:0,puckX:0,puckZ:z,vx:0,vz:3,hasPuck:false},0,hand,0,true,0,0);
    update(4.5);
    assert.equal(ex.gathering,false);
    update(4.5-16/hz);
    assert.equal(ex.gathering,true);
    for(let i=0;i<hz*.3;i++)update(6);
    assert.equal(ex.gathering,false);
    ex.reset();
    update(2.4);
    assert.equal(ex.gathering,false);
  }
});

test('receiving across the body and preparing a tip preserve the blade plane during the sweep',()=>{
  for(const sign of [-1,1])for(const lift of [.026,.085])for(const hz of [30,60,120]){
    const knob=new Vector3(-.25*sign,1.08,.32);
    const previous=new Vector3(-.36*sign,-.9,.18).normalize();
    const target=new Vector3(.9*sign,lift,.95);
    let at=knob.clone().addScaledVector(previous,(knob.y-lift)/-previous.y);
    for(let i=0;i<hz*.24;i++){
      const end=target.clone();
      sweepPickup(end,knob,previous,1.62,10.4/hz);
      assert.equal(end.y,lift);
      assert.ok(at.distanceTo(end)<=10.4/hz+1e-8);
      previous.subVectors(end,knob).normalize();
      at=end;
    }
    assert.ok(at.equals(target));
  }
});

test('folding the arm through a right angle transports the elbow without a pole flip',()=>{
  for(const sign of [-1,1]){
    const from=new Vector3(0,0,1),bend=new Vector3(sign,0,0);
    for(const angle of [1.50,Math.PI/2,1.63,2.4,2.8]){
      const rotation=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),sign*angle);
      const to=from.clone().applyQuaternion(rotation);
      const result=transportBend(bend.clone(),from,to);
      assert.ok(Math.abs(result.dot(to))<1e-8);
      assert.ok(result.distanceTo(bend.clone().applyQuaternion(rotation))<1e-8);
      assert.ok(transportBend(result,to,from).distanceTo(bend)<1e-8);
    }
    assert.ok(transportBend(bend.clone(),from,from.clone().negate()).equals(bend));
  }
});

test('roll seats the toe on either side without twisting at the vertical singularity',()=>{
  for(const s of [-1,1]){
    const shaft=new Vector3(.8*s,-.6,0);
    const flat=new Vector3(.7*s,0,.7).normalize();
    const toe=flat.clone().applyAxisAngle(shaft,s*.45);
    const angle=settleBlade(shaft,toe);
    const corrected=toe.clone().applyAxisAngle(shaft,angle);
    assert.ok(Math.abs(corrected.y)<.026);
    assert.ok(Math.abs(corrected.dot(shaft)-toe.dot(shaft))<1e-8);
    const lifted=flat.clone().applyAxisAngle(shaft,-s*.45);
    const back=settleBlade(shaft,lifted);
    assert.ok(Math.abs(lifted.applyAxisAngle(shaft,back).y)<.026);
    assert.equal(settleBlade(shaft,flat),0);
    assert.equal(settleBlade(new Vector3(0,-1,0),toe),0);
  }
});

test('a late clearance correction shares the wrist budget and preserves the rigid stick',()=>{
  const axis=new Vector3(0,1,0), bind=new Quaternion();
  for(const hz of [30,60,120])for(const side of [1,-1]){
    const motion=new WristMotion(), fit=new WristFit(), palm=new Object3D(), stick=new Object3D();
    palm.add(stick);
    stick.position.set(.03,.07,.02);
    motion.begin(1/hz,0,false);
    motion.constrain(palm.quaternion);
    for(let i=0;i<8;i++){
      const before=palm.quaternion.clone();
      motion.begin(1/hz,1,false);
      for(const roll of [.86,-.68,1.4]){
        palm.quaternion.setFromAxisAngle(axis,roll*side);
        const heel=new Vector3(0,-1.56,0),end=stick.localToWorld(heel.clone());
        const butt=stick.getWorldPosition(new Vector3());
        fit.apply(palm,axis,bind,stick,0,undefined,motion);
        assert.ok(palm.quaternion.angleTo(before)<=4.3/hz+1e-6);
        assert.ok(stick.localToWorld(heel).distanceTo(end)<1e-6);
        assert.ok(stick.getWorldPosition(new Vector3()).distanceTo(butt)<1e-6);
      }
    }
    motion.reset();
    motion.begin(1/hz,1,false);
    const fresh=new Quaternion().setFromAxisAngle(axis,-.55*side),goal=fresh.clone();
    motion.constrain(fresh);
    assert.ok(goal.angleTo(fresh)<1e-6);
  }
});

test('the handle stays below the shoulder and in front of the chest while braced',()=>{
  const top=new Vector3(-.25,1.45,0),guide=new Vector3(.25,1.45,0);
  const butt=new Vector3(.32,1.58,-.34),heel=new Vector3(.09,.04,-1.25);
  braceHandle(butt,heel,top,guide,1);
  assert.ok(butt.x<0 && butt.y<1.25 && butt.z>=.279);
  assert.ok(heel.z>butt.z && heel.x>butt.x);
});

const lane:RigInput={x:0,z:0,puckX:.2,puckZ:3,vx:0,vz:-3,challengeGap:2.9,hasPuck:false};

function sample(pose:HandExchange, opts:Partial<RigInput>, side=1, frames=30, hz=60, soften=0){
  let reach=0;
  for(let i=0;i<frames;i++)reach=pose.update(1/hz,{...lane,...opts},0,side,soften,true,0,0);
  return reach;
}

test('forehand extension, backhand pull and a soft catch use different grip stations on both sides',()=>{
  for(const s of [-1,1]){
    const pose=new HandExchange();
    const back={hasPuck:true,puckX:-.4*s,puckZ:.35};
    sample(pose,{hasPuck:true,puckX:.66*s,puckZ:1.10},s);
    const fore=pose.guide;
    assert.ok(fore>.035);
    sample(pose,back,s,1);
    assert.ok(pose.guide>0 && pose.roll<.32);
    sample(pose,back,s);
    assert.ok(pose.roll>.95 && fore-pose.guide>.105);
    sample(pose,{receiving:true},s,20,60,1);
    assert.ok(pose.guide<0);
    pose.reset();
    assert.equal(pose.guide,0);
    assert.equal(pose.roll,0);
  }
});

test('one-handed lane closure has a dwell and anticipates hand return before a steal or reception',()=>{
  const pose=new HandExchange();
  assert.equal(sample(pose,{},1,4),0);
  assert.equal(sample(pose,{}),1);
  assert.ok(pose.cover>.95);
  assert.equal(sample(pose,{challengeGap:1.48},1,1),0);
  assert.equal(sample(pose,{expectingPass:true}),0);
  assert.ok(pose.cover<.01);
  assert.equal(sample(pose,{puckZ:-3}),0);
  assert.equal(sample(pose,{loadCheck:{bearing:0,weight:.8,receiving:false}}),0);
  sample(pose,{challengeGap:1.45,nearBoards:true,puckX:-1.6,puckZ:.7});
  assert.ok(pose.wall>.96 && pose.cover<.02);
  pose.reset();
  assert.equal(pose.wall,0);
});

test('the guide glove gathers ahead of a closing hit and stays on through recovery',()=>{
  for(const hz of [30,60,120]){
    const hands=new HandExchange();
    sample(hands,{},1,hz/2,hz);
    assert.ok(hands.cover>.94);
    // A close approach is already visible to the simulation before
    // another sample comes in at the next tick.
    sample(hands,{challengeGap:2.36,challengeClearance:.92},1,hz/6,hz);
    assert.ok(hands.gathering && hands.cover<.4);
    sample(hands,{loadCheck:{bearing:0,weight:1,receiving:false}},1,1,hz);
    sample(hands,{},1,hz/5,hz);
    assert.ok(hands.gathering && hands.cover<.01);
    sample(hands,{},1,hz/2,hz);
    assert.ok(!hands.gathering && hands.cover>.94);
  }
});

test('a set pass loads short and releases long at 30, 60 and 120 fps',()=>{
  for(const hz of [30,60,120]){
    const pose=new HandExchange();
    const pass={age:-.08,wind:1,drive:0,x:1,z:0};
    sample(pose,{passDelivery:pass},1,hz/5,hz);
    assert.ok(pose.guide<-.046);
    sample(pose,{passDelivery:{...pass,age:.05,wind:0,drive:1}},1,hz/10,hz);
    assert.ok(pose.guide>.028 && pose.guide<.038);
    assert.equal(pose.cover,0);
  }
});
