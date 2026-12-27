import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PlayerHead} from "../src/ui/playerHead";
import * as THREE from "three";
import {BenchDraw} from "../src/ui/benchDraw";
import {SweaterDynamics} from "../src/ui/sweaterDynamics";
import {cachePoseTransforms,lowestContact,runnerCentre,jointOrigin,jointLocal} from "../src/ui/poseMath";
import {SkinnedBounds} from "../src/ui/skinnedBounds";
import {prepareKit,ProjectedKit} from "../src/ui/projectedKit";

test("the wide kit keeps late jersey attributes and never changes the close player's mesh",async()=>{
  const geometry=new THREE.PlaneGeometry(1,1,44,44);
  const a=new THREE.SkinnedMesh(geometry),b=new THREE.SkinnedMesh(geometry);
  const count=geometry.index!.count;
  await prepareKit(a);
  const patch=new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count),1);
  geometry.setAttribute("torsoWeight",patch);
  geometry.morphAttributes.position=[new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count*3),3)];
  geometry.morphTargetsRelative=true;
  const kit=new ProjectedKit();
  kit.bind(a);
  kit.update(22);
  assert.notEqual(a.geometry,geometry);
  assert.equal(a.geometry.morphAttributes.position,geometry.morphAttributes.position);
  assert.equal(a.geometry.morphTargetsRelative,true);
  assert.equal(a.geometry.getAttribute("torsoWeight"),patch);
  assert.equal(a.geometry.getAttribute("position"),geometry.getAttribute("position"));
  assert.ok(a.geometry.index!.count<count);
  assert.equal(b.geometry.index!.count,count);
  kit.update(66);
  assert.notEqual(a.geometry,geometry);
  kit.update(144);
  assert.equal(a.geometry,geometry);
  geometry.dispose();
});

test("local joint solves agree with arena transforms on a mirrored non-uniform skeleton",()=>{
  const rig=new THREE.Group(),arm=new THREE.Bone(),elbow=new THREE.Bone(),hand=new THREE.Bone();
  rig.add(arm);arm.add(elbow);elbow.add(hand);
  rig.scale.set(-1.07,1.08,.96);
  arm.position.set(.103,1.44,.05);elbow.position.set(.05,-.36,0);hand.position.z=.29;
  arm.scale.set(1.04,.97,.99);
  for(let i=0;i<60;i++){
    rig.position.set(17-i/4,.22,6);rig.rotation.y=i/11;
    arm.rotation.z=-i/57;elbow.rotation.x=i/29;
    const target=rig.worldToLocal(hand.getWorldPosition(new THREE.Vector3()));
    assert.ok(jointOrigin(rig,hand).distanceTo(target)<1e-10);
    assert.ok(jointLocal(rig,elbow,target).distanceTo(hand.position)<1e-10);
  }
});

test("bench draws preserve handedness, hidden staff and per-camera selection",()=>{
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera();
  const view=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4());
  const geometry=new THREE.BoxGeometry(.1,.1,.1);
  geometry.userData.cuffKey="test";
  const roots=Array.from({length:5},(_,i)=>{
    const root=new THREE.Group(),m=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial());
    m.name="Floating glove cuff L";
    root.add(m);scene.add(root);
    root.scale.x=i%2?-1:1;
    root.position.x=i===4?8:i*.12;
    return root;
  });
  const pass=new BenchDraw(scene,roots);
  scene.updateMatrixWorld(true);
  const groups=scene.children.filter(g=>g instanceof THREE.InstancedMesh);
  pass.prepare(view,camera);
  assert.deepEqual(groups.map(g=>g.count),[2,2]);
  const matrix=new THREE.Matrix4();
  groups[1].getMatrixAt(0,matrix);
  assert.ok(matrix.determinant()>0);
  assert.ok(Math.abs(matrix.premultiply(groups[1].matrixWorld).elements[12]-.12)<1e-6);
  assert.ok(roots[4].children[0].visible);
  pass.restore();
  assert.ok(roots.every(root=>root.children[0].visible));
  roots[0].visible=false;
  roots[1].children[0].visible=false;
  pass.prepare(view,camera);
  assert.deepEqual(groups.map(g=>g.count),[1,1]);
  pass.dispose();
  assert.equal(scene.children.length,5);
  assert.ok(!roots[1].children[0].visible);
  geometry.dispose();
});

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
    const mean=new THREE.Vector3(),fast=new THREE.Vector3();
    let sum=0;
    for(const point of points){
      const world=point.clone().applyMatrix4(m);
      const weight=Math.max(0,1-(world.y-exact)/.014);
      mean.addScaledVector(world,weight);
      sum+=weight;
    }
    assert.ok(runnerCentre(points,m,exact,fast));
    assert.deepEqual(fast,mean.divideScalar(sum));
  }
  assert.equal(lowestContact([],new THREE.Matrix4()),Infinity);
});

test("sleeve contacts and arm lift match world sampling under a mirrored moving parent",()=>{
  const rig=new THREE.Group(),parent=new THREE.Group(),shirt=new THREE.SkinnedMesh();
  parent.add(rig);rig.add(shirt);
  parent.scale.set(-1.07,1.08,.94);
  shirt.position.set(.03,-.12,.2);
  shirt.rotation.set(.04,-.11,.2);
  const bones=new Map<string,THREE.Object3D>();
  for(const side of ["L","R"]){
    for(const chain of [["UpperArm","Forearm","Hand"],["Thigh","Shin"]]){
      let joint:THREE.Object3D=rig;
      for(const name of chain){
        const next=new THREE.Bone();
        next.position.set(side==="L"?.21:-.21,name==="Thigh"?-.9:-.19,.08);
        bones.set(name+"."+side,next);joint.add(next);joint=next;
      }
    }
  }
  const old=new SweaterDynamics(),now=new SweaterDynamics();
  for(let i=0;i<80;i++){
    rig.rotation.set(.12,i*.08,.1);
    parent.position.set(6,1,i*.05);
    for(const [key,b] of bones)b.rotation.set(Math.sin(i*.27+key.length),i/23,.27);
    now.fitHem(shirt,bones,rig);
    old.fitHem(shirt,bones);
    for(const field of ["wrists","arms","legs"] as const){
      old[field].value.forEach((v,j)=>assert.ok(now[field].value[j].distanceTo(v)<1e-10));
    }
    for(const side of [0,1] as const){
      const suffix=side?".R":".L";
      const delta=bones.get("Forearm"+suffix)!.matrixWorld.elements[13]-bones.get("UpperArm"+suffix)!.matrixWorld.elements[13];
      assert.ok(Math.abs(now.armRise(shirt,side)-delta)<1e-10);
    }
  }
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
  const denseCount=lazy.mesh.geometry.drawRange.count;
  lazy.project(31);
  const remoteCount=lazy.mesh.geometry.drawRange.count;
  assert.ok(remoteCount>0 && remoteCount<denseCount);
  assert.equal(lazy.mesh.geometry.drawRange.start,denseCount);
  lazy.project(65);
  assert.equal(lazy.mesh.geometry.drawRange.count,remoteCount);
  lazy.project(144);
  assert.equal(lazy.mesh.geometry.drawRange.count,denseCount);
  assert.equal(lazy.mesh.geometry.drawRange.start,0);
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
  lazy.project(31);
  for(let i=120;i<160;i++){
    if(i===136)for(const head of [full,lazy])head.assign(1,undefined,false);
    for(const head of [full,lazy])head.update(i/60,.76,.53,.19,.3);
    lazy.prepareView(visible);
    const {index,drawRange}=lazy.mesh.geometry;
    const a=xyz(full),b=xyz(lazy);
    for(let k=0;k<drawRange.count;k++){
      const n=index!.getX(drawRange.start+k)*3;
      assert.equal(a[n],b[n]);assert.equal(a[n+1],b[n+1]);assert.equal(a[n+2],b[n+2]);
    }
  }
  // Zoom while paused. The dense buffer must be current without a new pose tick.
  lazy.project(200);lazy.prepareView(visible);
  assert.deepEqual(xyz(lazy),xyz(full));
});

test("gear shares a pose upload only while the same skaters are visible in the same order",()=>{
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(),view=new THREE.Frustum();
  const geometry=new THREE.BoxGeometry(.1,.1,.1);
  const materials=["skater Trim","skater Sock"].map(name=>new THREE.MeshStandardMaterial({name}));
  const rigs=[0,1,2,3].map(i=>{
    const root=new THREE.Group(),joint=new THREE.Bone();
    root.add(joint);
    const skeleton=new THREE.Skeleton([joint]);
    const kit=materials.map(material=>{
      const part=new THREE.SkinnedMesh(geometry,material);
      root.add(part);part.frustumCulled=false;
      part.bind(skeleton,new THREE.Matrix4());
      return part;
    });
    joint.position.x=i;
    scene.add(root);
    return {root,kit};
  });
  const pass=new BenchDraw(scene,rigs.map(r=>r.root),true);
  scene.updateMatrixWorld(true);
  pass.prepare(view,camera,1);
  const [trim,sock]=scene.children.filter(g=>g instanceof THREE.InstancedMesh && g.visible)
    .map(g=>{
      const shader={vertexShader:"",uniforms:{}} as THREE.WebGLProgramParametersWithUniforms;
      g.customDepthMaterial!.onBeforeCompile(shader,{} as THREE.WebGLRenderer);
      return shader.uniforms.seatBones as {value:THREE.DataTexture};
    });
  assert.equal(trim.value,sock.value);
  pass.restore();
  rigs[1].kit[0].visible=false;
  rigs[2].kit[1].visible=false;
  pass.prepare(view,camera,1); // different lists of the same length for the mirror
  assert.notEqual(trim.value,sock.value);
  assert.ok(trim.value.image.data && sock.value.image.data);
  assert.equal(trim.value.image.data[32+16+12],2);
  assert.equal(sock.value.image.data[32+16+12],1);
  pass.restore();
  rigs[1].kit[0].visible=rigs[2].kit[1].visible=true;
  pass.prepare(view,camera,2);
  assert.equal(trim.value,sock.value);
  pass.dispose();
});
