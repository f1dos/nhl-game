// node --import tsx tests/officialRig.mjs
// Measure the rendered hand bones on real staff and official meshes.
import {strict as assert} from "node:assert";
import {readFile} from "node:fs/promises";
import * as T from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {MatchNightFactory} from "../src/ui/matchNightRig.ts";

const ctx=new Proxy({}, {get:(target,key)=>target[key]||(()=>ctx)});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
const factory=new MatchNightFactory();
for(const role of ["official","coach"]){
  const bytes=await readFile(new URL("../src/assets/match-night/"+role+".glb",import.meta.url));
  const loader=new GLTFLoader().register(()=>({name:"skip",loadTexture:()=>Promise.resolve(new T.Texture())}));
  factory.models.set(role,loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),""));
}
const packed=await readFile(new URL("../src/assets/match-night/player-heads.bin",import.meta.url));
const count=packed.readUInt16LE(0),tri=packed.readUInt16LE(2);
globalThis.Image=class {async decode(){}};
factory.heads=Promise.resolve({count,
  triangles:new Uint16Array(packed.buffer,packed.byteOffset+4,tri),
  vertices:packed.subarray(4+tri*2)});
factory.faces=new T.Texture();
const line=factory.official("linesman");
const staff=["Head coach","Forwards coach","Defence coach","Athletic trainer","Equipment manager"].map((name,k)=>{
  const coach=factory.coach("#254578");
  coach.setIdentity({id:"staff-"+k,name,number:0},"C");
  return coach;
});
await factory.whenLoaded();
await new Promise(resolve=>setTimeout(resolve,5));
const point=(p,n)=>p.bones.get(n).getWorldPosition(new T.Vector3());
const base={x:0,z:0,tracked:true,vx:0,vz:0,puckX:2,puckZ:6,face:0,hasPuck:false};
let handGap=Infinity,maxTravel=0,display=0;
for(const hz of [30,60,120])for(const direction of [-1,1]){
  const dt=1/hz;
  line.place(0,0,0);
  line.setState("official-drop");
  for(let i=0;i<hz;i++){
    line.update(dt,dt,{...base,holdingPuck:true,drawIn:1.55-i*dt});
    const disc=new T.Vector3();
    assert.ok(line.handPoint(disc));
    assert(disc.distanceTo(point(line,"Hand.R"))<.14);
    assert(disc.distanceTo(point(line,"Hand.L"))>.18);
  }
  line.trigger("drop");
  let prev;
  for(let i=0;i<2*hz;i++){
    const t=i*dt;
    line.setState(t<.44?"official-drop":"play");
    const speed=t<.44?0:4;
    line.update(dt,dt,{...base,z:Math.max(0,t-.44)*4,vz:speed,leavingDot:t<.94,
      evade:direction*Math.max(0,1-Math.abs(1.35-t)*2.5),whistle:t>1.8});
    const hands=["Hand.L","Hand.R"].map(k=>point(line,k));
    handGap=Math.min(handGap,hands[0].distanceTo(hands[1]));
    if(prev && t>1 && t<1.8)maxTravel=Math.max(maxTravel,...hands.map((h,k)=>h.distanceTo(prev[k])*hz));
    prev=hands;
    for(const side of ["L","R"]){
      const reach=point(line,"Hand."+side).distanceTo(point(line,"UpperArm."+side));
      assert(reach<.75 && reach>.09);
    }
  }
}
for(const [k,coach] of staff.entries()){
  coach.place(0,0,0);
  const pivot=coach.bones.get("Head");
  assert(coach.head.mesh.parent===pivot && coach.head.mesh.visible);
  for(const name of ["Staff skin","Staff hair",...(k?[]:["Staff frames"])]){
    const part=pivot.getObjectByName(name);
    assert(part?.visible && part.geometry.attributes.position.array.every(Number.isFinite));
  }
  const pos=coach.head.mesh.geometry.attributes.position;
  const chin=new T.Vector3().fromBufferAttribute(pos,152).applyMatrix4(coach.head.mesh.matrix);
  assert(chin.y>.036 && chin.y<.093,"chin must clear the collar");
  assert(pivot.children.filter(n=>n.visible).every(n=>n===coach.head.mesh||n.name.startsWith("Staff ")));
  let tablet;
  coach.visual.traverse(node=>{if(/Video tablet/.test(node.userData.name??node.name))tablet=node});
  assert(tablet);
  assert.equal(tablet.visible,k===1||k===2);
  if(tablet.visible)display++;
  for(const [i,state] of ["coach-idle","coach-point","coach-clap","coach-despair"].entries()){
    coach.setState(state);
    for(let j=0;j<90;j++){
      coach.update(1/60,1/60,{...base,puckX:i%2?-6:6});
      if(tablet.visible){
        const d=tablet.getWorldPosition(new T.Vector3()).distanceTo(point(coach,"Hand.R"));
        assert(d>.03 && d<.16);
      }
      for(const side of ["L","R"])assert(point(coach,"Hand."+side).y>.58);
    }
  }
}
console.log({display,handGap,maxTravel});
assert.equal(display,2);
assert(handGap>.16 && maxTravel<10);
for(const rig of [...staff,line])rig.dispose();
factory.dispose();