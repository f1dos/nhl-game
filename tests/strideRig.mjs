// Run with node --import tsx tests/strideRig.mjs from the Key Plays root.
// Load the game's actual rig and clips under Node without canvas textures.
// Browser-only registries live in this isolated test process.
import {strict as assert} from "node:assert";
import * as T from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {readFileSync as file} from "node:fs";
import {railZ,enterIce,benchStep,vaultTime} from "../src/ui/benchChange.ts";
import {MatchNightFactory} from "../src/ui/matchNightRig.ts";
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

// Measure the rendered steel and the shaft in world space, including
// the mirrored rig and the final forearm twist. This catches problems
// that inspecting the unmounted GLB animation alone cannot expose.
function clearance(skater) {
  return skater.runners.map(({bone,points})=>{
    bone.updateWorldMatrix(true,false);
    const m=bone.matrixWorld.elements;
    let low=Infinity;
    for(const p of points)low=Math.min(low,p.x*m[1]+p.y*m[5]+p.z*m[9]+m[13]);
    return low;
  });
}
function handErrors(skater,upper,lower) {
  const slide=skater.bones.get('StickSlide'), start=slide.getWorldPosition(new T.Vector3());
  const knob=skater.bones.get('StickKnob');
  // Wrist origin and the thumb web are different bind points in this GLB.
  // Check rigid equipment first, then test the tape against the actual socket.
  assert.ok(knob && point(skater,"StickKnob").distanceTo(start)<.0001,'butt tape separated from shaft');
  assert.ok(start.distanceTo(upper)<.055,'shaft slipped through the palm');
  assert.ok(knob.quaternion.angleTo(slide.quaternion)<.001,'wrist roll cannot kink a sliding shaft');
  const axis=skater.shaftRest.clone().normalize().applyQuaternion(skater.palmRest.clone().invert());
  const offset=skater.gripOffset.clone().addScaledVector(axis,-axis.dot(skater.gripOffset));
  const socket=slide.localToWorld(offset);
  slide.localToWorld(axis).sub(start).normalize();
  const off=(p,c)=>{const v=p.clone().sub(c);return v.addScaledVector(axis,-v.dot(axis)).length()};
  const thumb=skater.bones.get('Hand.R').localToWorld(skater.buttSocket.clone());
  const tape=slide.localToWorld(skater.tapeCentre.clone());
  assert.ok(Math.abs(start.clone().sub(upper).dot(axis))<.003,'axial slip under the upper glove');
  return [off(thumb,tape),off(lower,socket)];
}
const span=v=>Math.max(...v)-Math.min(...v);
function skateTrack(skater) {
  const feet=clearance(skater);
  return skater.runners.map(({bone,points},j)=>{
    const heel=points[0].clone().applyMatrix4(bone.matrixWorld);
    const toe=points.at(-1).clone().applyMatrix4(bone.matrixWorld);
    const mid=heel.clone().lerp(toe,.5);
    return {mid,direction:toe.sub(heel).normalize(),ground:feet[j]<.008};
  });
}
function lateralSlip(skater,hz,turn,speed) {
  skater.place(0,0,0);
  let x=0,z=0,last;
  const slip=[],rise=[];
  for(let i=0;i<3*hz;i++){
    const yaw=turn*i/hz, vx=speed*Math.sin(yaw), vz=speed*Math.cos(yaw);
    x+=vx/hz;z+=vz/hz;
    skater.update(1/hz,1/hz,{x,z,vx,vz,face:yaw,tracked:true,hasPuck:false,puckX:x+1,puckZ:z+1});
    if(i<hz)continue;
    const feet=skateTrack(skater);
    rise.push(...clearance(skater));
    if(last)for(const j of [0,1]){
      if(!last[j].ground || !feet[j].ground)continue;
      const step=feet[j].mid.clone().sub(last[j].mid).multiplyScalar(hz);
      const steel=feet[j].direction.clone().lerp(last[j].direction,.5);
      slip.push(Math.abs(step.x*steel.z-step.z*steel.x));
    }
    last=feet;
  }
  assert(slip.length>hz,'must ride a loaded edge');
  if(speed<0){
    assert(Math.max(...rise)<.035,'reverse C-cuts must stay close to the ice');
    assert(skater.edges.reverse>.98,'reverse skating test did not engage');
  }
  return slip.sort((a,b)=>a-b)[Math.floor(.95*slip.length)];
}
const reports=[];
for(const hz of [30,60,120])for(const hand of [-1,1]){
  const skater=hand>0?a:b;
  const dt=1/hz;
  skater.driver.hs=hand;
  for(const carry of [false,true]){
    skater.place(0,0,0);
    skater.setState('play');
    const head=[],strikes=[];
    let before=0;
    for(let i=0;i<hz*3;i++){
      const z=8*i*dt;
      skater.update(dt,dt,{x:0,z,vx:0,vz:8,face:0,tracked:true,hasPuck:carry,puckX:.52*hand,puckZ:z+.8});
      if(i<hz)continue;
      head.push(point(skater,'Head').y);
      const feet=clearance(skater);
      assert(Math.abs(Math.min(...feet)-.002)<.0006,'one runner must stay on the ice');
      const free=feet[0]>.04?1:feet[1]>.04?-1:0;
      if(free&&free!==before){strikes.push(free);before=free}
    }
    assert(strikes.length>=4,'sustained speed must alternate the two edges');
    assert(span(head)<.074,'moving the hips must not cause a second head bob');
    reports.push({hz,hand,carry,changes:strikes.length,bob:span(head)});
  }

  assert(lateralSlip(skater,hz,0,8)<.4,'the planted skate must follow the straight track');
  assert(lateralSlip(skater,hz,hand*1.3,10)<.9,'the outside runner must not skid into a turn');
  assert(lateralSlip(skater,hz,0,-6)<.4,'the inside edge must guide a backwards stride');
  // Carry the stick in one glove on an open chase. A receiver must
  // have both gloves back on the shaft before the puck reaches him.
  skater.place(0,0,0);
  let release=0;
  for(let i=0;i<2.3*hz;i++){
    const time=i/hz,z=8*time;
    const distance=Math.max(.87,9-(time-1)*8);
    skater.update(dt,dt,{x:0,z,vx:0,vz:8,face:0,tracked:true,puckX:.48*hand,puckZ:z+distance,
      hasPuck:distance<1,expectingPass:distance<4,receiving:distance<2.3,
      bladeAim:distance<2.3?{x:.48*hand,z:z+.87,lift:0}:undefined});
    const [upper,lower]=handErrors(skater,point(skater,'Hand.R'),point(skater,'Hand.L'));
    assert(upper<.003,'top hand must keep the stick through an open stride');
    if(time<1)release=Math.max(release,lower);
    if(distance<1.6)assert(lower<.026,'free hand must be back on the shaft to receive');
  }
  assert(release>.29,'the lower hand should be free to swing in open ice');
  // A fast turn changes the direction but not the speed. Filtering its
  // velocity vector must not trigger the half-second braking animation.
  skater.place(0,0,0);
  for(let i=0;i<2*hz;i++){
    const t=i*dt, v=t<1?8:0, w=t<1?0:8;
    skater.update(dt,dt,{x:8*Math.max(0,t-1),z:8*Math.min(t,1),vx:w,vz:v,tracked:true,
      hasPuck:false,puckX:8,puckZ:8});
    assert(!skater.driver.skeletonSource().stopping,'turning at speed is not a stop');
  }
  for(const [speed,lane] of [[0,0],[8,0],[8,-.85],[8,.66]]){
    skater.place(0,0,0);
    let last,releaseStep=0;
    for(let i=-hz;i<hz*1.12;i++){
      const t=i*dt,z=speed*t;
      const smooth=T.MathUtils.smoothstep;
      const load=smooth(t,0,.3)*(1-smooth(t,.3,.5)), drive=smooth(t,.3,.5);
      const carrying=t<.5;
      const x=hand*(.54+.062*load-.07*drive+.069*Math.sin(t*12)*(1-smooth(t,0,.3)));
      const ahead=z+.827-.423*load+.28*drive+Math.max(0,t-.5)*18;
      const aim={x:hand*Math.sin(lane),z:Math.cos(lane)};
      if(i===0)skater.trigger('wrist',aim);
      if(i===hz/2)skater.releaseWrist(aim);
      skater.update(dt,dt,{x:0,z,vx:0,vz:speed,face:0,tracked:true,puckX:x,puckZ:ahead,hasPuck:carrying,
        windupAge:t>=0?Math.min(t,.9):undefined,bladeAim:carrying?{x,z:ahead,lift:0}:undefined});
      if(t<-.35)continue;
      const top=point(skater,'Hand.R'),low=point(skater,'Hand.L');
      assert(top.distanceTo(point(skater,'Head'))>.233,'knob glove must clear the chin');
      assert(top.distanceTo(low)>.208,'gloves must stay separated');
      const [knobError,shaftError]=handErrors(skater,top,low);
      assert(knobError<.003 && shaftError<.026,'lift and roll the blade without detaching the hands');
      const feet=clearance(skater);
      if(t>.5 && t<.72)releaseStep=Math.max(releaseStep,...feet);
      assert(Math.abs(Math.min(...feet)-.002)<.0006,'plant the lead runner before the release');
      const palms=[top,low].map(p=>p.sub(skater.root.position));
      if(last)for(const j of [0,1]) {
        assert(palms[j].distanceTo(last[j])*hz<8.5,'grip must persist through the shot and its last frame');
      }
      last=palms;
    }
    assert(releaseStep>(speed?.08:.024),'the rear heel follows through after the shot');
  }
}
// Keep the torso open to a pass, stop, then transition onto the back edges.
// The GLB is needed here: a planted ankle does not imply planted steel if
// the boot has been rolled or the pelvis is pulling a leg past its reach.
const records=[];
for(const hz of [30,60,120])for(const hand of [-1,1]){
  const skater=hand>0?a:b;
  const dt=1/hz;
  skater.driver.hs=hand;
  skater.place(0,0,0);skater.setState('play');
  let z=0,last,peakStop=0,stopSamples=0,peakTwist=0,angular=0;
  const slip=[],pivot=[];
  for(let i=0;i<6*hz;i++){
    const t=i/hz;
    const vz=t<2?8:t<3?Math.max(0,8-14*(t-2)):Math.min(5,(t-3)*9);
    const face=t<1.6?.98:t<4.2?0:Math.PI;
    z+=dt*vz;
    skater.update(dt,dt,{x:0,z,vx:0,vz,face,tracked:true,hasPuck:false,puckX:2,puckZ:z+7});
    const feet=skateTrack(skater),height=clearance(skater);
    assert(Math.abs(Math.min(...height)-.002)<.0006,'support edge left the ice');
    if(t>2.42&&t<2.75){
      stopSamples++;
      peakStop=Math.max(peakStop,...height);
    }
    if(last&&t>.54)for(const j of [0,1]){
      const {mid,direction,ground}=feet[j],side=skater.runners[j].side;
      angular=Math.max(angular,direction.angleTo(last[j].direction)*hz);
      if(t<1.56&&ground&&last[j].ground){
        const step=mid.clone().sub(last[j].mid).multiplyScalar(hz);
        const steel=direction.clone().lerp(last[j].direction,.5);
        slip.push(Math.abs(step.x*steel.z-step.z*steel.x));
      }
      if(t>4.24&&t<4.67&&height[j]>.042&&pivot.at(-1)!==side)pivot.push(side);
      if(t>1.6&&t<4.1)continue;
      const hip=point(skater,'Thigh.'+side);
      const axis=point(skater,'Foot.'+side).sub(hip).normalize();
      const knee=point(skater,'Shin.'+side).sub(hip).projectOnPlane(axis);
      const steel=direction.clone().projectOnPlane(axis);
      peakTwist=Math.max(peakTwist,knee.angleTo(steel)*180/Math.PI);
    }
    last=feet;
  }
  const slipMean=slip.reduce((a,b)=>a+b,0)/slip.length;
  records.push({hz,hand,slipMean,peakStop,peakTwist,angular,pivot});
  assert(slip.length>hz*.8&&slipMean<.21,'the skates must glide along the path while the torso is open');
  assert(peakStop<.018&&stopSamples>.24*hz,'both skates should bite in a hockey stop');
  assert(new Set(pivot).size===2,'a transition must lift both feet in turn');
  assert(peakTwist<26,'a loaded knee must follow the toe');
  assert(angular<24,'a pivot must not snap through a half turn in one frame');
}
// Follow each runner through the board volume, including the leading
// toe. Testing just the ankle misses the first frame of a mirrored vault.
let minSteel=Infinity,minStick=Infinity;
for(const hz of [30,60,120])for(const grip of [-1,1])for(const direction of [-1,1]){
  const dt=1/hz;
  a.driver.hs=grip;
  a.setState("bench-ready");
  a.place(0,railZ,0);
  let railSamples=0, braced=0, apex=0;
  const crossed=new Map();
  let lastPalm;
  for(let i=-hz;i<=Math.ceil(vaultTime*hz);i++){
    const t=i*dt;
    const {x,z,progress:v}=enterIce(t,0,railZ,direction*1.9,-9.6,0);
    a.setState(t<=0?"bench-ready":"play");
    a.update(dt,dt,{x,z,face:0,tracked:true,vx:direction*2,vz:3,puckX:2,puckZ:7,hasPuck:false,
      vault:v,railStep:benchStep*(1-T.MathUtils.smoothstep(v*2,0,1))});
    if(v>0&&v<1){
      apex=Math.max(apex,point(a,"Pelvis").y);
      const hand=point(a,"Hand.L");
      if(Math.abs(hand.z+13.25)<.065 && Math.abs(hand.y-1.19)<.055)braced+=dt;
      if(lastPalm)assert(lastPalm.distanceTo(hand)/dt<5.7,"glove snapped away from the rail");
      lastPalm=hand;
      for(const side of ['R','L']){
        if(!crossed.has(side)&&point(a,"Foot."+side).z>-13.25)crossed.set(side,t);
      }
    }
    for(const runner of a.runners){
      runner.bone.updateWorldMatrix(true,false);
      for(const sample of runner.points){
        const p=sample.clone().applyMatrix4(runner.bone.matrixWorld);
        if(t>=0)assert(p.y>-.001,"landing below ice");
        if(Math.abs(p.z+13.25)<.11){
          railSamples++;
          minSteel=Math.min(minSteel,p.y);
        }
      }
    }
    const heel=new T.Vector3(),toe=new T.Vector3();
    a.bladeEnds(heel,toe);
    assert(Math.min(heel.y,toe.y)>-.005,"blade swept through the ice during a change");
    const hand=point(a,'Hand.R');
    for(let j=0;j<=32;j++){
      const p=hand.clone().lerp(heel,j/32);
      if(Math.abs(p.z+13.25)<.11)minStick=Math.min(minStick,p.y);
    }
  }
  assert(railSamples>0,"did not see the blades cross the rail");
  assert(crossed.get('L')-crossed.get('R')>.33,"both legs hopped over the boards");
  assert(braced>.5 && apex<1.30,"transfer weight through the glove and hip");
}
assert(minSteel>1.12 && minStick>1.12 && Number.isFinite(minStick),"gear passes through the rail");
console.log("12 mirrored line changes, steel / shaft height (m)",minSteel.toFixed(3),minStick.toFixed(3));
// A forecheck turns one shoulder into the lane before the hit. Once
// separated, both grips open again, without losing the lower socket.
let peakHandError=0,minReopen=1;
for(const hz of [30,60,120])for(const grip of [-1,1])for(const receiving of [true,false]){
  const dt=1/hz;
  a.driver.hs=grip;
  a.place(0,0,0);
  a.setState("play");
  let approach=Infinity,clear=0;
  for(let i=-Math.floor(hz*.65);i<=hz;i++){
    const t=i/hz;
    const gap=.84+Math.min(1.7,Math.abs(t)*4.9);
    const rival={x:gap*.8,z:gap*.6,goalie:false};
    if(i===0)a.trigger(receiving?"checked":"check",rival,1.15,false);
    a.update(dt,dt,{x:0,z:0,tracked:true,vx:0,vz:0,face:0,puckX:2,puckZ:4,hasPuck:false,
      loadCheck:t<0 && t>=-.3?{bearing:Math.atan2(.8,.6),weight:1,receiving}:undefined,
      pressure:gap,pressureBearing:Math.atan2(.8,.6),closing:t<0?4.9:0,
      padContact:gap<1.6?{...rival,checking:!receiving,load:1}:undefined,stickObstacles:[rival]});
    const right=point(a,'Hand.R'),left=point(a,'Hand.L');
    peakHandError=Math.max(peakHandError,...handErrors(a,right,left));
    const gapNow=right.distanceTo(left);
    if(t>=0 && t<=.18)approach=Math.min(approach,gapNow);
    if(t>.34 && t<.69)clear=Math.max(clear,gapNow);
  }
  minReopen=Math.min(minReopen,clear-approach);
}
console.log("12 moving contacts, maximum socket error / minimum reopening (m)",peakHandError,minReopen);
// Allow sub-centimetre skinning error and require at least two
// centimetres of additional leverage after the contact has cleared.
assert(peakHandError<.01 && minReopen>=.02);
console.table(records);
// Scorer's edge and stick flip use the same clock during a replay. Check
// the rendered joints, including cancellation during the airborne phase.
for(const hz of [30,60,120])for(const hand of [-1,1])for(const variant of [.41,.57,.13]){
  const skater=hand>0?a:b,dt=1/hz;
  skater.place(0,0,0);skater.driver.hs=hand;skater.setState("play");
  let maxFoot=0,maxLoft=0,air=0,minShaft=Infinity,maxShaft=0,maxDrift=0;
  let previous;
  const frame=(t,age)=>skater.update(dt,dt,{x:0,z:t*2,vx:0,vz:2,face:0,tracked:true,
    puckX:1,puckZ:5,hasPuck:false,goalAge:age,goalVariant:variant,goalGroup:[]});
  for(let i=0;i<.35*hz;i++)frame(i/hz-.35,undefined);
  skater.setState('celebrate');
  for(let i=0;i<=2.4*hz;i++){
    const t=i/hz;
    frame(t,Math.floor(t*10)/10);
    const age=skater.reactionTime;
    const glove=point(skater,'Hand.R'),butt=point(skater,'StickKnob');
    const gap=glove.distanceTo(butt);
    if(age<1.04||age>=1.79||variant!==.41)assert(gap<.001,"unintended stick release");
    if(age>1.10&&age<1.70&&variant===.41){
      const blade=new T.Vector3(),toe=new T.Vector3();
      assert(skater.bladeEnds(blade,toe));
      maxLoft=Math.max(maxLoft,butt.y,blade.y);
      minShaft=Math.min(minShaft,butt.distanceTo(blade));maxShaft=Math.max(maxShaft,butt.distanceTo(blade));
      if(previous)maxDrift=Math.max(maxDrift,blade.distanceTo(previous)*hz);
      previous=blade;
      assert(butt.distanceTo(point(skater,'Head'))>.31,"butt crossed helmet");
      if(gap>.21)air++;
    }
    if(age>1.12&&age<1.57&&variant!==.13){
      maxFoot=Math.max(maxFoot,point(skater,"Foot.L").y);
      assert(Math.abs(Math.min(...clearance(skater)))<.017,"support lost contact with ice");
      assert(point(skater,"Foot.R").y<.32,"pivot foot lifted");
    }
  }
  if(variant!==.13)assert(maxFoot>.62,"skate never extended");
  if(variant===.41){
    console.log("Flip",hz,hand,{maxFoot,maxLoft,minShaft,maxShaft,maxDrift,air});
    assert(air>.32*hz && maxLoft>2.65 && maxLoft<4);
    assert(maxShaft-minShaft<.045 && maxDrift<22,"stick must rotate rigidly without a jump");
    skater.place(0,0,0);skater.setState("celebrate");frame(0,1.4);
    assert(point(skater,"Hand.R").distanceTo(point(skater,"StickKnob"))>.6);
    skater.place(0,0,0);skater.setState("play");frame(0,undefined);
    const [seated]=handErrors(skater,point(skater,'Hand.R'),point(skater,'Hand.L'));
    assert(seated<.001,"cut left a detached stick");
  }
}
// Compare the actual pelvis, spine and hands, not just the requested
// posture weight. Accelerating and preparing for a catch are different.
for(const hz of [30,60,120])for(const hand of [-1,1]){
  const skater=hand>0?a:b,dt=1/hz;
  skater.place(0,0,0);skater.driver.hs=hand;skater.setState("play");
  let standing=0,ready=0,previous,fastest=0;
  for(let i=0;i<2.6*hz;i++){
    const t=i/hz,z=3.6*t,dist=Math.max(.87,9-18*Math.max(0,t-2));
    skater.update(dt,dt,{x:0,z,vx:0,vz:3.6,face:0,tracked:true,
      hasPuck:false,puckX:.52*hand,puckZ:z+dist,expectingPass:t>=2,receiving:dist<2.3});
    if(t<1.6)continue;
    const glove=point(skater,"Hand.L"),upper=point(skater,"Hand.R");
    const [,gap]=handErrors(skater,upper,glove);
    const head=point(skater,"Head").y;
    const axis=point(skater,"Neck").sub(point(skater,"Pelvis"));
    if(t<2){
      standing=Math.max(standing,head);
      assert(Math.atan2(Math.hypot(axis.x,axis.z),axis.y)<.38,"should relax on a clear glide");
      assert(head-upper.y>.34,"grip rode up to the chin");
      assert(gap>.16,"off hand never released during glide");
    }
    if(t>2.32){
      ready=Math.max(ready,head);
      assert(gap<.025,"off hand missed the catch");
    }
    assert(Math.abs(Math.min(...clearance(skater)))<.009,"tall stance lifted the skates");
    glove.z-=z;
    if(previous && t<2.32)fastest=Math.max(fastest,glove.distanceTo(previous)*hz);
    previous=glove;
  }
  assert(standing>ready+.08 && fastest<8,"hand or torso snapped on a pass");
}
console.log("6 mirrored glides with a pass and re-grip");

// An old .41 route once forced a toss. Only an explicit flip may let go.
// Sample all the new poses through the rendered skeleton.
for(const hz of [30,60,120])for(const hand of [-1,1]){
  const skater=hand>0?a:b,dt=1/hz;
  for(const style of ["wings","roar","salute","pump","nod","crest","listen"]){
    skater.place(0,0,0);skater.driver.hs=hand;skater.setState("play");
    let last,travel=0,top=0,wide=0,high=0,low=2;
    for(let i=-Math.floor(hz*.4);i<=hz*2.2;i++){
      const t=i*dt;
      if(i===0)skater.setState("celebrate");
      skater.update(dt,dt,{x:0,z:2*t,vx:0,vz:2,face:0,tracked:true,puckX:1,puckZ:5,
        hasPuck:false,goalAge:t>=0?Math.floor(i*10/hz)/10:undefined,goalVariant:.41,goalReaction:style,goalGroup:[]});
      if(t<.08)continue;
      const knob=point(skater,"StickKnob"),free=point(skater,"Hand.L"),head=point(skater,"Head");
      const blade=new T.Vector3(),toe=new T.Vector3();
      assert(skater.bladeEnds(blade,toe));
      assert(knob.distanceTo(point(skater,"Hand.R"))<.001,"stick escaped during "+style);
      assert(Math.abs(Math.min(...clearance(skater)))<.015,"support skate left the ice during "+style);
      if(last)travel=Math.max(travel,blade.distanceTo(last)*hz);
      last=blade;
      top=Math.max(top,blade.y);
      wide=Math.max(wide,knob.distanceTo(free));
      high=Math.max(high,free.y);
      low=Math.min(low,head.y);
    }
    assert(travel<15,"blade whipped during "+style+": "+travel);
    if(style==="wings")assert(wide>1.3);
    if(style==="salute")assert(top>2.75);
    if(style==="roar")assert(low<1.53 && high>1.58);
    if(style==="nod")assert(high<1.4 && top<.52);
    if(style==="pump")assert(high>1.8);
  }
}
console.log("42 new celebration sequences with both shooting sides");
factory.dispose();
console.log('Passed',reports.length,'GLB stride and mirrored wrist-shot sequences. Maximum head travel (cm)',
  (100*Math.max(...reports.map(r=>r.bob))).toFixed(2));
