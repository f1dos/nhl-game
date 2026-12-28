// Run with node --import tsx tests/contactRig.mjs from the Key Plays root.
// Load the game's actual rig and clips under Node without canvas textures.
// Browser-only registries live in this isolated test process.
import {strict as assert} from "node:assert";
import * as T from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {readFileSync as file} from "node:fs";
import {MatchNightFactory} from "../src/ui/matchNightRig.ts";
import {StickTraffic} from "../src/ui/stickTraffic.ts";
import {PadSeparation} from "../src/ui/padSeparation.ts";
import {RINK} from "../src/engine/rink.ts";
import {samplePass} from "../src/ui/stickSample.ts";
const ctx=new Proxy({}, {get:(target,key)=>target[key]||(()=>ctx)});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
const factory=new MatchNightFactory(), bytes=file("src/assets/match-night/skater.glb");
const glb=await new GLTFLoader().register(()=>({name:"skip",loadTexture:()=>Promise.resolve(new T.Texture())})).parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),"");
factory.models.set("skater",Promise.resolve(glb));
factory.heads=Promise.resolve(undefined);factory.faces=new T.Texture();
const kit={jersey:"#dd2211",trim:"#ffffff",pants:"#121212",socks:"#ffffff",helmet:"#080808"};
const a=factory.skater(kit), b=factory.skater(kit);
await factory.whenLoaded();await new Promise(r=>setTimeout(r,5));
const point=(p,n)=>p.bones.get(n).getWorldPosition(new T.Vector3());
const stance=(p)=>[point(p,"Foot.L"),point(p,"Foot.R")];
const clearance=(p)=>p.runners.map(({bone,points})=>{
  bone.updateWorldMatrix(true,false);
  return Math.min(...points.map(pt=>pt.clone().applyMatrix4(bone.matrixWorld).y));
});
const head=(p)=>point(p,"Head");
// Measure the rendered endpoints after all IK and contact passes. The
// cuff pivot is offset from the upper palm socket on the GLB.
let shortest=Infinity,longest=0,poses=0;
function measureStick(p,heel,toe){
  assert(p.bladeEnds(heel,toe));
  const size=point(p,"StickKnob").distanceTo(heel)/Math.abs(p.visual.scale.y);
  shortest=Math.min(shortest,size);
  longest=Math.max(longest,size);
  poses++;
}
const pack=[];
for(const hz of [30,60,120])for(const direction of [1,-1])for(const [boards,z] of [[false,0],[true,0],[true,12]]) {
 // A pin in open ice tests the impact by itself. At the boards, the
 // second pressure phase and the counter-rotation must also be smooth.
 const dt=1/hz;
 const first=direction>0?a:b;
 for(const [k,p] of [a,b].entries()) {p.place((k?1:-1)*.42,z,0);p.setState("play");}
 const report={hz,direction,boards,closest:9,widest:0,skates:9,iceError:0,rootError:0,headStep:0,headGap:9,stumble:0};
 for(let i=-Math.floor(hz*.65);i<hz*1.1;++i){
   const t=i/hz;
   for(const [k,p] of [a,b].entries()){
     const side=k?-1:1;
     const checking=p===first, before=head(p);
     if(i===0)p.trigger(checking?"check":"checked",{x:side,z:0},1.12,boards);
     p.update(dt,dt,{x:-side*.42,z,tracked:true,vx:0,vz:0,puckX:0,puckZ:z+3,face:0,
       pressure:.84,padContact:t>=-.17&&t<.29?{x:side*.42,z,checking,load:1}:undefined,hasPuck:false});
     if(i<0)continue;
     const feet=clearance(p);
     report.iceError=Math.max(report.iceError,Math.abs(Math.min(...feet)-.002));
     if(!checking && t<.58)report.stumble=Math.max(report.stumble,...feet);
     report.rootError=Math.max(report.rootError,Math.hypot(p.root.position.x+side*.42,p.root.position.z-z));
     report.headStep=Math.max(report.headStep,before.distanceTo(head(p)));
   }
   if(i<0)continue;
   if(t<.18){
     const gap=point(a,"UpperArm.L").distanceTo(point(b,"UpperArm.R"))-.3;
     report.closest=Math.min(report.closest,gap);
     report.widest=Math.max(report.widest,gap);
   }
   report.skates=Math.min(report.skates,...stance(a).flatMap(v=>stance(b).map(w=>v.distanceTo(w))));
   report.headGap=Math.min(report.headGap,head(a).distanceTo(head(b)));
 }
 pack.push(report);
}
for(const k of Object.keys(pack[0]).slice(3)){
 const v=pack.map(r=>r[k]);console.log(k,Math.min(...v).toFixed(4),Math.max(...v).toFixed(4));
}
for(const r of pack){
 assert(r.iceError<.0005 && r.rootError<.0005,"contact must follow the ice and the physics track");
 assert(r.closest>-.025 && r.closest<.025 && r.widest<.13,"pads must meet once before rebound");
 assert(r.skates>.18 && r.headGap>.36 && r.headStep<.085,"stable separation and helmet travel");
 assert(r.boards?r.stumble<.02:r.stumble>.03,"a board pin must not throw a recovery step");
}

// Probe the actual posed GLB in both handedness combinations. Distances
// below use conservative sleeve / glove / helmet capsules in metres.
// The referee can still see pad contact; the wrists may not pass through
// one another to make it happen.
const separate=new PadSeparation();
const snapshot=p=>{
  const joint=n=>point(p,n);
  const arms=[],sleeves=[],body=[[head(p),.153],[joint("Chest"),.223]];
  body.push([body[1][0].clone().lerp(joint("Pelvis"),.55),.198]);
  for(const side of ["L","R"]){
    const upper=joint("UpperArm."+side),elbow=joint("Forearm."+side),palm=joint("Hand."+side);
    body.push([upper,.144]);
    sleeves.push([elbow,.096],[palm,.088]);
    arms.push([new T.Line3(upper,elbow),.115],[new T.Line3(elbow,palm),.092]);
  }
  for(const [line,radius] of arms)sleeves.push([line.getCenter(new T.Vector3()),radius]);
  const heel=new T.Vector3(),toe=new T.Vector3();
  assert(p.bladeEnds(heel,toe));
  const knob=joint("StickKnob");
  return {arms,sleeves,body,feet:stance(p),stick:[[new T.Line3(knob,heel),.012],[new T.Line3(heel,toe),.035]]};
};
const closestPoint=new T.Vector3();
const probe=(segments,pads,label)=>{
  for(const [line,radius] of segments)for(const [p,size] of pads){
    const gap=line.closestPointToPoint(p,true,closestPoint).distanceTo(p)-radius-size;
    assert(gap>-.022,label+" penetrated by "+(-100*gap).toFixed(1)+" cm");
  }
};
const phase=(t,a,b,c)=>T.MathUtils.smoothstep(t,a,b)*(1-T.MathUtils.smoothstep(t,b,c));
const encounters=[
  ["screen",0,0],["screen",.58,-.58],["screen",1.1,-.38],["screen",1.57,-1.57],
  ["screen",0,Math.PI],["boards",.50,.10],["puck",0,0],
  ["hit",1.57,-1.57],["hit",0,0],["hit",1.23,.17],["hit",.82,-.79],["pin",1.18,.05],
];
let samples=0;
for(const [zone,left,right] of encounters)for(const hand of [1,-1])for(const other of [1,-1]){
  const traffic=new StickTraffic();
  const hit=zone==="hit"||zone==="pin",pair=[a,b];
  for(const [k,p] of pair.entries()){
    p.place((k?1:-1)*.42,0,k?right:left);p.setState("play");p.driver.hs=k?other:hand;
  }
  let previous;
  for(let i=-39;i<60*(hit?.83:1.55);++i){
    const t=i/60,near=t>=-.20&&t<(hit?.31:1.18);
    const drive=.94*phase(t,0,.2,.46),counter=.85*phase(t,.36,.57,.97);
    const players=[];
    for(const [k,p] of pair.entries()){
      const side=k?-1:1,checking=!k,rival={x:side*.42,z:0,goalie:false};
      if(i===0&&hit)p.trigger(checking?"check":"checked",{x:side,z:0},1.12,zone==="pin");
      p.update(1/60,1/60,{x:-side*.42,z:0,tracked:true,vx:0,vz:0,puckX:0,puckZ:3,face:k?right:left,
        pressure:.84,pressureBearing:side*Math.PI/2,stickObstacles:[rival],hasPuck:false,
        padContact:near?{...rival,checking,load:1}:undefined,
        insideFight:t>=0&&near&&!hit?{angle:side*Math.PI/2,lean:1,zone,box:checking,
          drive:k?counter:drive,counter:k?drive:counter,phase:t,elbow:side,
          exitLoad:.94*phase(t,.5,.75,1.05),compression:.7*phase(t,0,.1,.36)}:undefined
      });
      players.push({x:-side*.42,z:0,massKg:k?86:94,rig:p,goalie:false});
    }
    if(i<0)continue;
    separate.resolve(players);
    for(const p of players)p.rig.root.position.x=p.x;
    // Measure the exact pose displayed by the match after contact resolution.
    for(const body of players)body.rig.refitStrike?.();
    traffic.resolve(players,undefined,1/60);
    const pose=pair.map(snapshot);
    for(const k of [0,1]){
      const p=pose[k],q=pose[1-k],label=[zone,left,right,hand,other,k,i].join("/");
      const pads=[...q.body,...q.sleeves];
      probe(p.arms,pads,"sleeve "+label);
      probe(p.stick,pads,"shaft "+label);
      for(const [v,r] of pads)assert(v.distanceTo(p.body[0][0])>.153+r-.022,"helmet "+label);
      for(const v of p.feet)for(const w of q.feet)assert(v.distanceTo(w)>.19,"boot "+label);
      if(previous){
        assert(previous[k].body[0][0].distanceTo(p.body[0][0])<.08,"helmet travel "+label);
        for(const limb of [1,3])assert(previous[k].arms[limb][0].end.distanceTo(p.arms[limb][0].end)<.08,"hand travel "+label);
      }
    }
    previous=pose;
    samples++;
  }
}
console.log(samples,"paired GLB poses with both grips passed");

// One skater slot is recycled for a line change. Starting the next clip
// after skating for a while used to re-bind the incoming player's pelvis
// to the outgoing player's procedural crouch. Feet stayed at ice height,
// so checking blades alone missed the torso sinking below the surface.
let lowestHead=Infinity,lowestHips=Infinity;
const shifts=20;
for(let i=0;i<shifts*168;i++){
  const tick=i%168,shift=Math.floor(i/168);
  const x=3*Math.sin(i/23),z=5*Math.cos(i/25),vx=4*Math.cos(i/23),vz=-7*Math.sin(i/25);
  if(!tick){
    a.setIdentity({id:"line-"+shift,name:"Test Player",number:47,shoots:shift%2?"R":"L"},shift%3?"C":"D");
    a.place(x,z,Math.atan2(vx,vz));
    a.setState("play");
  }
  if(tick===19)a.trigger("checked",{x:1,z:0},1,false);
  if(tick===57)a.trigger("slap",{x:1,z:0});
  if(tick===84)a.setState("faceoff-stance");
  if(tick===115)a.setState("play");
  if(tick===130)a.trigger("block",{x:1,z:0});
  const pair=tick>=6&&tick<=24;
  a.update(1/30,1/30,{x,z,vx,vz,tracked:true,puckX:0,puckZ:3,pressure:pair?.87:3,
    hasPuck:false,padContact:pair?{x:x+.86,z,checking:false,load:1}:undefined});
  lowestHead=Math.min(lowestHead,head(a).y);
  lowestHips=Math.min(lowestHips,point(a,"Pelvis").y);
}
assert(lowestHead>1 && lowestHips>.54,"a replaced skater inherited a bent or submerged pose");
console.log(shifts,"line changes, lowest helmet/hip (m)",lowestHead.toFixed(3),lowestHips.toFixed(3));
// A lane change at the boards used to take the shortest arc behind
// the skater. Check the actual shaft against the full length of each
// shin and the curved blade against both kick plates as he pivots.
const shaftGap=p=>{
  const knob=point(p,"StickKnob");
  const axis=p.shaftRest.clone().applyQuaternion(p.palmRest.clone().invert());
  const ray=new T.Ray(knob,p.bones.get("StickSlide").localToWorld(axis).sub(knob).normalize());
  let closest=Infinity;
  for(const side of ["L","R"]){
    const gap=ray.distanceSqToSegment(point(p,"Shin."+side),point(p,"Foot."+side));
    closest=Math.min(closest,Math.sqrt(Math.max(0,gap)));
  }
  return closest;
};
let shinGap=Infinity,wallGap=Infinity;
for(const hz of [30,60,120])for(const hand of [1,-1])for(const z of [-12.65,12.41,12.65]){
  const dt=1/hz;
  b.setIdentity({id:"rail-"+hand,name:"Test Player",number:22,shoots:hand>0?"L":"R"},"D");
  b.driver.hs=hand;
  b.place(-15,z,Math.PI*.5);b.setState("play");
  let x=-15;
  for(let i=-hz/2;i<5.4*hz;i++){
    const t=i/hz;
    const vx=t<0?0:t<1?8*t:t<1.6?8:t<2.2?Math.max(0,8-14*(t-1.6)):Math.min((t-2.2)*8,6);
    const face=Math.PI*.5+(z<0?2*t:z>12.5?.93*Math.sin(t*5.2):t<3.12?0:t<4.64?Math.PI:0);
    x+=dt*vx;
    b.update(dt,dt,{x,z,vx,vz:0,tracked:true,face,hasPuck:false,puckX:x+7,puckZ:z-2,
      stickObstacles:[{x:x+.78,z:z+.25},{x:x+.29,z:z-1.11}]});
    if(t<0)continue;
    const heel=new T.Vector3(),toe=new T.Vector3();
    measureStick(b,heel,toe);
    wallGap=Math.min(wallGap,RINK.boardsZ-Math.max(Math.abs(heel.z),Math.abs(toe.z)));
    shinGap=Math.min(shinGap,shaftGap(b));
  }
}
console.log("Board pivots, minimum shin and wall clearances (m)",shinGap.toFixed(3),wallGap.toFixed(3));
assert(shinGap>.115,"shaft crossed the skater's shin");
assert(wallGap>-.015,"the free blade must stay inside the boards");
// Sweep across both skates. The engine's puck slides beyond the stroke
// between touches. Guide the actual taped edge to the stroke without
// attaching the puck or measuring the blade only at its midpoint.
const bladeDistance=(heel,toe,x,z)=>{
  const ray=toe.clone().sub(heel),wanted=new T.Vector3(x,0,z).sub(heel);
  ray.y=wanted.y=0;
  const f=T.MathUtils.clamp(ray.dot(wanted)/ray.lengthSq(),0,1);
  return wanted.addScaledVector(ray,-f).length();
};
const quantile=(arr,f)=>arr.sort((a,b)=>a-b)[Math.round(f*(arr.length-1))];
for(const live of [false,true])for(const hz of [30,60,120])for(const [hand,p] of [[1,a],[-1,b]]){
  p.driver.hs=hand;p.place(0,0,0);p.setState("play");
  let prev,dragGap=Infinity,dragSpeed=0;
  const miss=[],glide=[],gaps=[];
  const dt=1/hz;
  for(let i=-Math.floor(hz/3);i<6*hz;i++){
    const t=i/hz,z=2.5*t;
    const x=hand*.62*Math.cos(5.1*t),ahead=z+.28+.18*Math.sin(t*2.73);
    const puckZ=ahead+.24*Math.max(0,Math.sin(t*5.1));
    p.update(dt,dt,{x:0,z,vx:0,vz:2.5,tracked:true,face:0,
      hasPuck:true,puckX:x,puckZ,bladeAim:{x,z:ahead,lift:0},
      liveDisc:live?{x,z:puckZ,impact:1-T.MathUtils.smoothstep(puckZ-ahead,.01,.07)}:undefined});
    p.refitStrike?.();
    if(i<0)continue;
    const heel=new T.Vector3(),toe=new T.Vector3();
    measureStick(p,heel,toe);
    dragGap=Math.min(dragGap,shaftGap(p));
    if(prev)dragSpeed=Math.max(dragSpeed,toe.distanceTo(prev)*hz);
    prev=toe;
    miss.push(bladeDistance(heel,toe,x,ahead));
    if(puckZ-ahead>.21)glide.push(bladeDistance(heel,toe,x,puckZ));
    const grip=p.bones.get("StickSlide").localToWorld(p.gripOffset.clone());
    const axis=p.shaftRest.clone().applyQuaternion(p.palmRest.clone().invert());
    const shaft=p.bones.get("StickSlide").localToWorld(axis).sub(point(p,"Hand.R")).normalize();
    const diff=point(p,"Hand.L").sub(grip);
    gaps.push(diff.addScaledVector(shaft,-diff.dot(shaft)).length());
  }
  const label=`${live?"live ":""}toe drag ${hz} Hz, grip ${hand}`;
  console.log(label,"shin / peak speed / stroke p90 / glove p90 / glide median",
    [dragGap,dragSpeed,quantile(miss,.9),quantile(gaps,.9),quantile(glide,.5)].map(v=>v.toFixed(3)));
  assert(dragGap>.107 && dragSpeed<13,label+" crossed the pad or snapped across the body");
  assert(quantile(miss,.9)<.10,label+" missed the requested stroke");
  assert(quantile(gaps,.9)<.019,label+" left the lower glove off the shaft");
  assert(quantile(glide,.5)>.15,label+" pursued the puck past the end of the stroke");
}
// The simulation publishes the carrier change one interpolation interval
// before the visible puck leaves the blade. Exercise the skinned mesh in
// that interval, at the exact release and after the disc is out of reach.
for(const hz of [30,60,120])for(const [hand,p] of [[1,a],[-1,b]]){
  p.setIdentity({id:"pass-"+hand,name:"Passer",number:7,shoots:hand>0?"L":"R"},"RW");
  p.driver.hs=hand;p.place(-3.6,0,Math.PI/2);p.setState("play");
  const pass={id:"wing",target:"point",dx:.55,dz:-hand*.54,vx:1.16,vz:-hand*13.75};
  const dist=[],sweep=[];
  for(let i=-Math.round(.6*hz);i<=.2*hz;i++){
    const t=i/hz,x=6*t,z=0;
    const age=Math.ceil(t*10)/10;
    const puck={x:pass.dx+(t<=0?x:pass.vx*t),z:pass.dz+(t<=0?0:pass.vz*t)};
    const sampled=samplePass({...pass,age},1-(age-t)*10,puck,{x,z,vx:6,vz:0});
    p.update(1/hz,1/hz,{x,z,vx:6,vz:0,tracked:true,hasPuck:age<0,
      puckX:puck.x,puckZ:puck.z,passDelivery:sampled?.phase,liveDisc:age<0?{...puck,impact:0}:undefined,
      bladeAim:sampled?.blade??(t<0?{...puck,lift:0}:undefined)});
    p.refitStrike?.();
    if(i===-hz/10 || i===0 || i===hz/10){
      const heel=new T.Vector3(),toe=new T.Vector3();
      measureStick(p,heel,toe);
      const centre=new T.Vector3(puck.x,.018,puck.z);
      const contact=new T.Line3(heel,toe).closestPointToPoint(centre,true,new T.Vector3());
      dist.push(contact.distanceTo(centre));
      sweep.push(-hand*(heel.z+toe.z)/2);
    }
  }
  const label="feed "+hz+" Hz, grip "+hand;
  console.log(label,"release distance",dist[1].toFixed(3));
  assert(dist[1]<.065 && dist[1]<dist[0],label+" missed the puck at release");
  assert(sweep[1]-sweep[0]>.04 && sweep[2]-sweep[1]>.22,label+" lost the push or follow-through");
  assert(dist[2]>.5,label+" chased the free puck");
}
// Follow the same physical shaft from its toe up to the taped knob.
// Checking only the blade missed the handle passing through the back.
let drawFrames=0, lineClear=Infinity, chestGap=Infinity;
for(const hz of [30,60,120])for(const hs of [-1,1])for(const dir of [-1,1]){
  const yaw=dir*Math.PI/2, step=1/hz;
  a.driver.hs=hs;
  a.place(-dir*.84,0,yaw);a.setState("faceoff-stance");
  for(let i=hz*2;i>=0;i--){
    a.update(step,step,{x:-dir*.84,z:0,tracked:true,vx:0,vz:0,face:yaw,
      puckX:0,puckZ:0,hasPuck:false,drawIn:i*step});
    if(i>hz*1.35)continue;
    const heel=new T.Vector3(),toe=new T.Vector3();
    measureStick(a,heel,toe);
    const knob=point(a,"StickKnob");
    const line=new T.Line3(heel,knob);
    const gap=n=>line.closestPointToPoint(point(a,n),true,new T.Vector3()).distanceTo(point(a,n));
    lineClear=Math.min(lineClear,-dir*heel.x,-dir*toe.x);
    chestGap=Math.min(chestGap,gap("Chest"));
    assert(gap("Hand.L")<.055,"lower glove slipped off the draw grip");
    assert(gap("Head")>.15 && gap("UpperArm.R")>.13,"shaft passed through the helmet or shoulder");
    assert(Math.min(heel.y,toe.y)<.064,"blade floated above the dot");
    if(i===0)assert(Math.hypot(toe.x,toe.z)<.10,"toe did not get near the dropping puck");
    drawFrames++;
  }
}
console.log("Loaded draw poses",drawFrames,"minimum clearance (m): dot",lineClear.toFixed(3),"chest",chestGap.toFixed(3));
assert(lineClear>.005,"shaft crossed the dot before the drop");
assert(chestGap>.235,"grip came through the chest");
// Measure both sockets on the final skinned pose. Requested handle span
// alone cannot catch an IK pass collapsing the grip or twisting a glove.
for(const [hand,p] of [[1,a],[-1,b]]){
  p.setIdentity({id:"carry-"+hand,name:"Carrier",number:22,shoots:hand>0?"L":"R"},"C");
  p.driver.hs=hand;
  p.place(0,0,0);
  p.setState("play");
  const spacing=[],length=[],angles=[];
  const heel=new T.Vector3(),toe=new T.Vector3();
  for(let i=-48;i<144;i++){
    const t=i/60,z=5*t;
    const x=hand*(.52+.22*Math.sin(6*t)),ahead=z+.68+.13*Math.cos(t*9);
    p.update(1/60,1/60,{x:0,z,vx:0,vz:5,tracked:true,face:0,
      hasPuck:true,puckX:x,puckZ:ahead,bladeAim:{x,z:ahead,lift:0}});
    if(i<0)continue;
    measureStick(p,heel,toe);
    const top=point(p,"Hand.R"),low=point(p,"Hand.L");
    const shaft=p.shaftRest.clone().applyQuaternion(p.palmRest.clone().invert())
      .transformDirection(p.bones.get("StickSlide").matrixWorld);
    for(const link of p.wristLinks){
      const socket=link.handle.clone().transformDirection(link.hand.matrixWorld);
      angles.push(socket.angleTo(shaft));
    }
    assert(top.y>low.y && hand*(low.x-top.x)>0,"mirrored carrying grip");
    const stick=p.bones.get("StickSlide");
    const axis=p.shaftRest.clone().normalize().applyQuaternion(p.palmRest.clone().invert()).applyQuaternion(stick.quaternion);
    assert(Math.abs(stick.position.dot(axis))<.0001,"tape slipped along the handle");
    const tape=p.tapeCentre.clone().multiplyScalar(stick.scale.x).applyQuaternion(stick.quaternion).add(stick.position);
    assert(tape.sub(p.buttSocket).cross(axis).length()<.0001,"stick slipped across the palm");
    assert(point(p,"StickKnob").distanceTo(top)<.045,"taped end escaped top hand");
    spacing.push(top.distanceTo(low));
    length.push(top.distanceTo(heel));
  }
  const percentile=(xs,q)=>xs.sort((a,b)=>a-b)[Math.floor(q*xs.length)];
  console.log("carry",hand,"span / length median (m)",percentile(spacing,.5),percentile(length,.5));
  assert(percentile(spacing,.05)>.32 && percentile(spacing,.95)<.49,"hands bunched or overextended");
  assert(percentile(length,.05)>1.30,"stick collapsed on ordinary forehand carry");
  assert(percentile(angles,.95)<.07,"glove lost the shaft");
}

// Under shoulder pressure the high glove should stay by the ribs. Check
// the solved bones, including the mirrored rig and a change of side.
for(const [hand,p] of [[1,a],[-1,b]]){
  p.place(0,0,0);p.driver.hs=hand;p.setState("play");
  const heights=[];
  for(let i=0;i<120;i++){
    const t=i/60,z=t*6,x=hand*(.46+.2*Math.cos(t*6)),ahead=z+.67;
    p.update(1/60,1/60,{x:0,z,vx:0,vz:6,tracked:true,face:0,
      pressure:.94,hasPuck:true,puckX:x,puckZ:ahead,bladeAim:{x,z:ahead,lift:0}});
    if(i>20)heights.push(point(p,"UpperArm.R").y-point(p,"Hand.R").y);
  }
  console.log("rib clearance",hand,Math.min(...heights),quantile(heights,.05));
  assert(quantile(heights,.05)>.1,"upper glove rose to the shoulder under pressure");
}
// A secondary clip used to restore its old socket partway through
// recovery. Check the actual glove after the mixer, IK and wrist fitting.
let worstFlex=0,offShaft=0,checks=0;
for(const [hand,p] of [[1,a],[-1,b]])for(const kind of ["drag","snap","slap","fall","deke","tie-up","pickup"]){
  p.setIdentity({id:kind+hand,name:"Grip",number:13,shoots:hand>0?"L":"R"},"C");
  p.place(0,0,0);p.driver.hs=hand;p.setState("play");
  const heel=new T.Vector3(),toe=new T.Vector3();
  for(let i=-25;i<96;i++){
    const t=i/60,z=4*t,pickup=kind==="pickup",x=hand*(pickup?-.2:.76*Math.cos(6*t));
    const aim={x,z:z+(pickup?.19:.68+.13*Math.cos(t*9)),lift:0};
    const carry=pickup||kind==="drag";
    if(i===2 && !carry)p.trigger(kind,{x:.18,z:1});
    p.update(1/60,1/60,{x:0,z,vx:0,vz:4,tracked:true,face:0,
      hasPuck:carry,puckX:x,puckZ:aim.z,bladeAim:carry?aim:undefined});
    if(i<0)continue;
    measureStick(p,heel,toe);
    const knob=point(p,"StickKnob");
    const shaft=heel.clone().sub(knob).normalize();
    for(const link of p.wristLinks){
      const local=link.hand.quaternion.clone().multiply(link.inverse);
      const flex=link.axis.angleTo(link.axis.clone().applyQuaternion(local));
      const gap=link.hand.getWorldPosition(new T.Vector3()).sub(knob).cross(shaft).length();
      assert(flex<.525,kind+" bent the wrist back through the sleeve");
      assert(gap<.059,kind+" reverted to the old grip");
      worstFlex=Math.max(worstFlex,flex);
      offShaft=Math.max(offShaft,gap);
      checks++;
    }
  }
}
console.log("Live grip",checks,"wrists, max flex (deg)",(worstFlex*180/Math.PI).toFixed(2),"max gap (cm)",(offShaft*100).toFixed(1));
// Pull the puck across the body with a defender in checking range.
for(const [hand,p] of [[1,a],[-1,b]]){
  p.setIdentity({id:"check-"+hand,name:"Grip",number:13,shoots:hand>0?"L":"R"},"C");
  p.place(0,0,0);p.driver.hs=hand;p.setState("play");
  let previous=0;
  const rates=[],slips=[],clearance=[],dist=[],high=[];
  for(let i=-30;i<180;i++){
    const t=i/60,z=t*4,x=hand*(.17-.58*Math.sin(t*5)),ahead=z+.59+.195*Math.cos(t*7);
    p.update(1/60,1/60,{x:0,z,vx:0,vz:4,tracked:true,face:0,
      pressure:.83,hasPuck:true,puckX:x,puckZ:ahead,bladeAim:{x,z:ahead,lift:0}});
    const top=point(p,"Hand.R"),knob=point(p,"StickKnob");
    const slip=top.distanceTo(knob);
    if(i>=0){
      const heel=new T.Vector3(),toe=new T.Vector3();
      measureStick(p,heel,toe);
      high.push(top.y-point(p,"UpperArm.R").y);
      dist.push(bladeDistance(heel,toe,x,ahead));
      rates.push(Math.abs(slip-previous)*60);
      slips.push(slip);clearance.push(shaftGap(p));
    }
    previous=slip;
  }
  assert(quantile(dist,.90)<.13,"top hand constraint swept the stick past a contested carry");
  assert(Math.min(...clearance)>.11,"shaft cut across the shin under pressure");
  assert(Math.max(...high)<-.03,"wrist rose past shoulder under pressure");
  assert(Math.max(...rates)<4 && Math.max(...slips)<.35,"hands lost the knob crossing the body");
}
// A checking defender should still hold across the torso. Test in
// shoulder space, so turning and mirrored bodies share the same rule.
for(const [hand,p] of [[1,a],[-1,b]]){
  p.setIdentity({id:"defend-"+hand,name:"Defender",number:22,shoots:hand>0?"L":"R"},"D");
  p.place(0,0,0);p.driver.hs=hand;p.setState("play");
  const width=[],height=[],elbows=[],span=[];
  for(let i=-45;i<150;i++){
    const t=i/60,z=t*4;
    const rival={x:hand*(.68+.24*Math.cos(4*t)),z:z+.28};
    p.update(1/60,1/60,{x:0,z,vx:0,vz:4,tracked:true,face:.34*Math.sin(3*t),
      hasPuck:false,puckX:rival.x,puckZ:rival.z+.52,pressure:.77,stickObstacles:[rival]});
    if(i<0)continue;
    const top=point(p,"Hand.R"),low=point(p,"Hand.L"),shoulder=point(p,"UpperArm.R");
    const across=point(p,"UpperArm.L").sub(shoulder);across.y=0;across.normalize();
    height.push(shoulder.y-top.y);
    elbows.push(shoulder.y-point(p,"Forearm.R").y);
    span.push(top.distanceTo(low));
    width.push(low.sub(top).dot(across));
  }
  console.log("checking defender",hand,...[width,height,elbows,span].map(a=>[.05,.5,.95].map(q=>quantile(a,q).toFixed(3)).join('/')));
  assert(quantile(width,.5)>.12, "defender stacked the hands on the same side of the chest");
  assert(quantile(height,.05)>.135 && quantile(elbows,.05)>.11, "defender lifted his glove or elbow");
  assert(quantile(span,.05)>.25, "defender lost the sliding hand in traffic");
}
assert(poses>2500 && shortest>1.3 && longest<1.6 && longest-shortest<.00005,
  "the shaft changed length across carry, drag, pass or draw");
console.log("Fixed shaft",poses,"poses, maximum spread (mm)",(1000*(longest-shortest)).toFixed(4));
factory.dispose();
console.log(pack.length,"GLB shoulder and planted edge checks passed");
