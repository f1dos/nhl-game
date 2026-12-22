import {test} from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {IceAperture,IceCone} from "../src/ui/iceAperture";
import {RINK} from "../src/engine/rink";
import {BenchRail} from "../src/ui/skinnedBounds";
import {deferBoneEuler} from "../src/ui/poseMath";

test("the mirror scissor retains ice samples, lens roll and clamp edges",()=>{
  const area=new IceAperture();
  const eye=new THREE.PerspectiveCamera(54,16/9,.1,260);
  const target=new THREE.WebGLRenderTarget(540,320);
  let savings=0;
  for(const [x,y,z] of [[0,16,29],[-10,4.66,20.72],[0,2,-11],[13,.9,23],[0,44,32]]){
    eye.position.set(x,y,z);
    eye.lookAt(0,0,0);
    eye.rotateZ(.035);
    eye.updateMatrixWorld();
    area.set(eye,target,-.012);
    const s=target.scissor;
    if(!target.scissorTest)continue;
    savings++;
    for(let i=0;i<41;i++)for(let j=0;j<21;j++){
      const p=new THREE.Vector3((i/20-1)*RINK.boardsX,-.012,(j/10-1)*RINK.boardsZ).project(eye);
      const u=THREE.MathUtils.clamp((1-p.x)*270,.5,539.5);
      const v=THREE.MathUtils.clamp((1+p.y)*160,.5,319.5);
      assert.ok(u>=s.x && u<s.x+s.z && v>=s.y && v<s.y+s.w);
    }
  }
  assert.ok(savings>1);
  target.dispose();
});

test("reflected seat bounds never suppress rays crossing the ice",()=>{
  const eye=new THREE.PerspectiveCamera(),cone=new IceCone();
  eye.position.set(1,-16.024,28);
  eye.updateMatrixWorld();cone.set(eye);
  for(const x of [-30.5,0,30.5])for(const z of [-13.2,0,13.2]){
    for(const factor of [1,1.08,1.45]){
      const ray=eye.position.clone().lerp(new THREE.Vector3(x,-.012,z),factor);
      assert.ok(cone.intersects(new THREE.Sphere(ray,.08)));
    }
  }
  assert.equal(cone.intersects(new THREE.Sphere(new THREE.Vector3(1,.5,-20),1)),false);
});

test("the reflection masks only fully screened parts with the bench doors shut",()=>{
  const camera=new THREE.PerspectiveCamera(),door=new THREE.Group(),bench=new THREE.Group();
  camera.position.set(0,16,29);
  const guard=new BenchRail(),masked:THREE.Object3D[]=[];
  const low=new THREE.Mesh(new THREE.BoxGeometry(.2,.2,.2));
  low.position.set(2,.58,-15.4);
  const raised=low.clone();raised.position.y=2.2;
  const caster=low.clone();caster.castShadow=true;
  const open=low.clone();open.position.z=-12.6;
  bench.add(low,raised,caster,open);bench.updateMatrixWorld();
  door.rotation.y=.6;
  guard.begin(camera,[door]);guard.mask(bench,masked);
  assert.equal(masked.length,0);
  door.rotation.y=0;
  guard.begin(camera,[door]);guard.mask(bench,masked);
  assert.deepEqual(masked.map(m=>m.id),[low.id]);
  assert.ok(raised.visible && caster.visible && open.visible);
  low.geometry.dispose();
});

test("quaternion-only clips keep the first Euler read and later live bindings exact",()=>{
  const bone=new THREE.Bone();
  deferBoneEuler([bone]);
  const v=new THREE.Vector3(1,2,-1).normalize();
  for(let i=0;i<32;i++)bone.quaternion.setFromAxisAngle(v,i*.01);
  const e=bone.rotation;
  assert.ok(new THREE.Quaternion().setFromEuler(e).angleTo(bone.quaternion)<1e-7);
  bone.quaternion.setFromAxisAngle(v,.79);
  assert.ok(new THREE.Quaternion().setFromEuler(e).angleTo(bone.quaternion)<1e-7);
  e.y=.44;
  assert.ok(new THREE.Quaternion().setFromEuler(e).angleTo(bone.quaternion)<1e-7);
});
