import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PlayerHead} from "../src/ui/playerHead";
import * as THREE from "three";
import {cachePoseTransforms,lowestContact} from "../src/ui/poseMath";
import {SkinnedBounds} from "../src/ui/skinnedBounds";

test("cached world-space IK stays identical across branches, scale flips and fixed attachments",()=>{
  function rig(cached:boolean){
    const root=new THREE.Group(), shoulder=new THREE.Bone();
    const wrist=new THREE.Bone(),elbow=new THREE.Bone(),face=new THREE.Mesh();
    shoulder.position.set(.03,1.34,.08);
    wrist.position.set(.4,0,.25);
    elbow.position.set(-.35,0,0);
    face.matrixAutoUpdate=false;
    face.matrix.makeTranslation(.01,.21,.03);
    root.add(shoulder);
    shoulder.add(wrist,elbow,face);
    if(cached)cachePoseTransforms(root,[elbow,wrist]);
    return (t:number)=>{
      root.position.x=Math.sin(t);
      root.scale.x=t%2 ? 1 : -1;
      shoulder.rotation.set(.7,t/13,-.24);
      shoulder.scale.y=1+t/2000;
      const a=wrist.getWorldPosition(new THREE.Vector3());
      wrist.position.z+=.001;
      shoulder.rotation.x+=.025;
      const b=elbow.worldToLocal(a.clone());
      const c=wrist.getWorldQuaternion(new THREE.Quaternion());
      shoulder.quaternion.multiply(c);
      wrist.updateWorldMatrix(true,false);
      root.updateMatrixWorld();
      return [a,b,c,face.matrixWorld,wrist.matrixWorld,elbow.matrixWorld];
    };
  }
  const reference=rig(false),fast=rig(true);
  for(let i=0;i<200;i++)assert.deepEqual(fast(i),reference(i));
});

test("ice support pruning preserves the lowest sampled point even on rolled pads",()=>{
  const points=Array.from({length:617},(_,i)=>new THREE.Vector3(Math.cos(i)*.12,i/617,Math.sin(i)*.08));
  for(let i=0;i<250;i++){
    const m=new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(i/7,i/31,-i/23));
    m.setPosition(3,Math.sin(i),8);
    const exact=Math.min(...points.map(p=>p.clone().applyMatrix4(m).y));
    assert.equal(lowestContact(points,m),exact);
  }
  assert.equal(lowestContact([],new THREE.Matrix4()),Infinity);
});

for(const relative of [true,false]){
  test("skinned bound covers combined "+(relative?"relative":"absolute")+" morphs, mirrored and sheared joints",()=>{
    const body=new THREE.Bone(),foot=new THREE.Bone();
    foot.position.set(.2,.3,-.08);
    body.add(foot);
    const geometry=new THREE.BufferGeometry();
    const vertices=[0,.2,.3,.2,.65,.1,.3,.23,-.04,-.23,-.1,.2];
    geometry.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
    geometry.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(Array(4).fill([0,1,0,0]).flat(),4));
    geometry.setAttribute("skinWeight",new THREE.Float32BufferAttribute(Array(4).fill([.25,.75,0,0]).flat(),4));
    geometry.morphTargetsRelative=relative;
    geometry.morphAttributes.position=[.16,.22].map(d=>new THREE.Float32BufferAttribute(
      vertices.map((x,i)=>(relative?0:x)+d*Math.sin(i+d)),3));
    const mesh=new THREE.SkinnedMesh(geometry,new THREE.MeshBasicMaterial());
    mesh.add(body);
    mesh.bind(new THREE.Skeleton([body,foot]));
    const bounds=new SkinnedBounds();
    bounds.add(mesh);
    for(let i=0;i<80;i++){
      body.scale.set(1.5,.75,.9);
      foot.scale.x=i%2 ? 1 : -1;
      foot.rotation.set(i/8,1.7,-i/14);
      mesh.morphTargetInfluences![0]=Math.sin(i);
      mesh.morphTargetInfluences![1]=Math.cos(i);
      mesh.updateMatrixWorld();
      bounds.update();
      assert.equal(mesh.frustumCulled,true);
      for(let j=0;j<4;j++)assert.ok(mesh.boundingSphere!.containsPoint(mesh.getVertexPosition(j,new THREE.Vector3())));
    }
    mesh.morphTargetInfluences![0]=-1.1;
    bounds.update();
    assert.equal(mesh.frustumCulled,false);
    mesh.morphTargetInfluences![0]=0;
    bounds.update();
    assert.equal(mesh.frustumCulled,true);
  });
}

test("re-entering the camera, reflection and shadow pass see the full current facial pose",t=>{
  if(typeof Image==="undefined"){
    Object.defineProperty(globalThis,"Image",{configurable:true,value:class {async decode(){}}});
    t.after(()=>{Reflect.deleteProperty(globalThis,"Image");});
  }
  const bytes=readFileSync(new URL("../src/assets/match-night/player-heads.bin",import.meta.url));
  const count=bytes.readUInt16LE(0),n=bytes.readUInt16LE(2);
  const triangles=Uint16Array.from({length:n},(_,i)=>bytes.readUInt16LE(4+i*2));
  const vertices=Uint8Array.from(bytes.subarray(4+n*2));
  const atlas=new THREE.Texture(),kit=new THREE.SkinnedMesh();
  kit.bind(new THREE.Skeleton([new THREE.Bone()]));
  const full=new PlayerHead({count,triangles,vertices},atlas,kit,0);
  const lazy=new PlayerHead({count,triangles,vertices},atlas,kit,0);
  t.after(()=>{full.dispose();lazy.dispose();atlas.dispose();});
  const visible=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().makeScale(.1,.1,.1));
  const hidden=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().makeTranslation(100,0,0));
  const xyz=(h:PlayerHead)=>h.mesh.geometry.getAttribute("position").array;
  for(const head of [full,lazy])head.assign(1,undefined,false);
  lazy.prepareView(hidden);
  for(let i=0;i<120;i++){
    for(const head of [full,lazy]){
      if(i===65)head.assign(2,undefined,true);
      head.update(i/60,.78,Math.sin(i/15),.13,i>50?.7:0,i===18?1:0);
    }
    lazy.mesh.castShadow=i===46;
    lazy.prepareView(hidden);
    if(i===46)assert.deepEqual(xyz(lazy),xyz(full));
    if(i===34 || i===74 || i===119){
      assert.notDeepEqual(xyz(lazy),xyz(full));
      lazy.prepareView(visible);
      assert.deepEqual(xyz(lazy),xyz(full));
    }
  }
});
