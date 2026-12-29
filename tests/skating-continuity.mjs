// Run with node --import tsx tests/skating-continuity.mjs from the Key Plays root.
// Load the game's actual rig and clips under Node without canvas textures.
// Browser-only registries live in this isolated test process.
import {strict as assert} from "node:assert";
import * as T from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {readFileSync as file} from "node:fs";
import {TrackSmoother} from "../src/ui/motionSmoothing.ts";
import {MatchNightFactory} from "../src/ui/matchNightRig.ts";
const ctx=new Proxy({}, {get:(target,key)=>target[key]||(()=>ctx)});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
const factory=new MatchNightFactory(), bytes=file("src/assets/match-night/skater.glb");
const glb=await new GLTFLoader().register(()=>({name:"skip",loadTexture:()=>Promise.resolve(new T.Texture())})).parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),"");
factory.models.set("skater",Promise.resolve(glb));
factory.heads=Promise.resolve(undefined);factory.faces=new T.Texture();
const kit={jersey:"#dd2211",trim:"#ffffff",pants:"#121212",socks:"#ffffff",helmet:"#080808"};
const a=factory.skater(kit);
await factory.whenLoaded();await new Promise(r=>setTimeout(r,5));
const point=(p,n)=>p.bones.get(n).getWorldPosition(new T.Vector3());

// Sprint into an arc, brake, then push onto the opposite edge. Sample the
// final skeleton after IK, including the 10 Hz publication clock.
for(const hz of [30,60,120]){
 const track=new TrackSmoother();
 let x=0,z=-13,dx=0,dz=0,a0=0,tick=-1,prev,vel,hip,up,eps=[];
 a.place(x,z,0);a.setState("play");
 let hipAccel=[],yawAccel=[],height=[];
 for(let i=0;i<5.7*hz;i++){
   let t=i/hz;
   let n=Math.floor(t*10+1e-8);
   if(tick!==n){
     tick=n;
     const v=Math.max(.15,Math.min(8,n*.76,(35-n)*1.41))+Math.max(0,Math.min(7,(n-39)*.93));
     a0=Math.max(0,Math.min(2,(n-14)*.17))-Math.max(0,Math.min(2.4,(n-40)*.34));
     dx=v*Math.sin(a0);dz=v*Math.cos(a0);x+=dx*.1;z+=dz*.1;
     track.push(n,x,z,100*tick,0,undefined,true,true,{vx:dx,vz:dz});
   }
   track.sample(t*1000);
   a.update(1/hz,1/hz,{x:track.x,z:track.z,vx:dx,vz:dz,puckX:track.x+3,puckZ:track.z+2,tracked:true,hasPuck:false});
   const h=point(a,'Head'),body=point(a,'Pelvis'),yaw=a.root.rotation.y;
   let v=prev?(h.y-prev.y)*hz:0,w=hip?(body.y-hip.y)*hz:0;
   let rate=up!=null?Math.atan2(Math.sin(yaw-up),Math.cos(yaw-up))*hz:0;
   if(i>hz*.4){
    eps.push(Math.abs(v-vel)*hz);
    hipAccel.push(Math.abs(w-hip.w)*hz);
    yawAccel.push(Math.abs(rate-hip.rate)*hz);
    height.push(h.y)
   }
   prev=h;vel=v;up=yaw;hip=body;hip.w=w;hip.rate=rate;
 }
 const stats=A=> [Math.sqrt(A.reduce((s,v)=>s+v*v,0)/A.length),Math.max(...A)].map(x=>+x.toFixed(2));
 const head=stats(eps),hips=stats(hipAccel),rotation=stats(yawAccel);
 console.log(hz,{head,hips,rotation});
 assert.ok(head[1]<44 && hips[1]<33, "hard height snap at "+hz);
 assert.ok(rotation[1]<120 && rotation[0]<24, "instant change of heading at "+hz);
 assert.ok(Math.max(...height)-Math.min(...height)>.35, "flattened the stride at "+hz);
}
factory.dispose()
