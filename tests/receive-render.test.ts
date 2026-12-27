import {test} from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {ReceiveLoad} from "../src/ui/unitPosture";
import {shareFramePalettes, updateArenaTransforms} from "../src/ui/poseMath";

test("a reception opens to the inlet, yields to a hard pass, and does not flinch on an interception",()=>{
  function catchPass(hz:number,hs:number,speed:number,success:boolean){
    const r=new ReceiveLoad();
    for(let i=0;i<hz/2;i++)r.advance({x:1.75,z:0,speed},false,true,0,hs,3,1/hz);
    for(let i=0;i<hz/15;i++)r.advance(undefined,success,true,0,hs,3,1/hz);
    return r;
  }
  const a=catchPass(30,1,25,true),b=catchPass(120,-1,25,true);
  assert.ok(a.open>.4 && a.plant>.4 && a.side>.9 && b.side<-.9);
  assert.ok(a.give>.8 && Math.abs(a.give-b.give)<.00001);
  assert.ok(a.give>catchPass(30,1,8,true).give);
  assert.equal(catchPass(30,1,25,false).give,0);
  b.advance(undefined,false,false,0,1,0,1/60);
  assert.equal(b.give+b.open+b.plant,0);
});

test("the mirror, shadow and main view reuse one skin palette only inside a single settled frame",()=>{
  const root=new THREE.Group(),joint=new THREE.Bone();
  const skin=new THREE.Skeleton([joint]);
  let count=0;
  const compute=skin.update.bind(skin);
  const original=skin.update=()=>{count++;compute()};
  for(let i=0;i<2;i++){
    const mesh=new THREE.SkinnedMesh();
    mesh.bind(skin,new THREE.Matrix4());
    root.add(mesh);
  }
  const pass=shareFramePalettes([root]);
  pass.begin();skin.update();skin.update();skin.update();
  assert.equal(count,1);
  skin.computeBoneTexture();skin.update();assert.equal(count,2);
  pass.end();
  joint.position.x=2;joint.updateMatrixWorld(true);
  pass.begin();skin.update();skin.update();pass.end();
  assert.equal(skin.boneMatrices![12],2);
  assert.equal(count,3);
  skin.update();assert.equal(count,4);
  pass.dispose();assert.equal(skin.update,original);
  skin.dispose();
});

test("hidden bench roots sleep, hidden shoulder chains inside dressed actors always move",()=>{
  const arena=new THREE.Scene();
  arena.matrixAutoUpdate=arena.matrixWorldAutoUpdate=false;
  const actor=new THREE.Group(),shoulder=new THREE.Bone(),actors=new Set<THREE.Object3D>([actor]);
  arena.add(actor);actor.add(shoulder);shoulder.visible=false;
  actor.visible=false;actor.position.x=4;
  updateArenaTransforms(arena,actors);
  assert.equal(actor.matrixWorld.elements[12],0);
  actor.visible=true;shoulder.position.x=2;
  updateArenaTransforms(arena,actors);
  assert.equal(shoulder.matrixWorld.elements[12],6);
});
