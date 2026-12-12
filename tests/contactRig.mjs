// Run with node --import tsx tests/contactRig.mjs from the Key Plays root.
// Load the game's actual rig and clips under Node without canvas textures.
// Browser-only registries live in this isolated test process.
import {strict as assert} from "node:assert";
import * as T from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {readFileSync as file} from "node:fs";
import {MatchNightFactory} from "../src/ui/matchNightRig.ts";
import {PadSeparation} from "../src/ui/padSeparation.ts";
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
const pack=[];
for(const hz of [30,60,120])for(const direction of [1,-1])for(const boards of [false,true]) {
 const dt=1/hz;
 const first=direction>0?a:b;
 for(const [k,p] of [a,b].entries()) {p.place((k?1:-1)*.42,0,0);p.setState("play");}
 const report={hz,direction,boards,closest:9,widest:0,skates:9,iceError:0,rootError:0,headStep:0,headGap:9,stumble:0};
 for(let i=-Math.floor(hz*.65);i<hz*1.1;++i){
   const t=i/hz;
   for(const [k,p] of [a,b].entries()){
     const side=k?-1:1;
     const checking=p===first, before=head(p);
     if(i===0)p.trigger(checking?"check":"checked",{x:side,z:0},1.12,boards);
     p.update(dt,dt,{x:-side*.42,z:0,tracked:true,vx:0,vz:0,puckX:0,puckZ:3,face:0,
       pressure:.84,padContact:t>=-.17&&t<.29?{x:side*.42,z:0,checking,load:1}:undefined,hasPuck:false});
     if(i<0)continue;
     const feet=clearance(p);
     report.iceError=Math.max(report.iceError,Math.abs(Math.min(...feet)-.002));
     if(!checking && t<.58)report.stumble=Math.max(report.stumble,...feet);
     report.rootError=Math.max(report.rootError,Math.hypot(p.root.position.x+side*.42,p.root.position.z));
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
  const top=joint("Hand.R");
  const knob=top.clone().addScaledVector(top.clone().sub(heel).normalize(),p.lastSlide+.046);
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
factory.dispose();
console.log(pack.length,"GLB shoulder and planted edge checks passed");
