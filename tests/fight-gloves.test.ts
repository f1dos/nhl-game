import {test} from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {releaseGloves} from "../src/ui/fightGloves";

test("the fight drops both gloves independently without moving the real wrists, then restores the original uniform",()=>{
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute([-.3,1,0,.3,1,0],3));
  geometry.setAttribute("skinIndex",new THREE.Uint16BufferAttribute([0,0,0,0,1,0,0,0],4));
  const top=new THREE.Group(),lining=new THREE.Group();
  const wrists=["L","R"].map((side,i)=>{
    const fore=new THREE.Bone(),wrist=new THREE.Bone(),cuff=new THREE.Group();
    cuff.name="Floating glove cuff "+side;
    wrist.name="Hand"+side;
    fore.position.set(i?.3:-.3,.74,0);
    wrist.position.y=.26;
    top.add(fore);
    fore.add(wrist,cuff);
    return wrist;
  });
  top.updateMatrixWorld(true);
  const original=new THREE.Skeleton([...wrists,...wrists.map(w=>w.parent as THREE.Bone)]);
  const rest=original.boneInverses.map(m=>m.clone());
  const suit=new THREE.SkinnedMesh(geometry,new THREE.MeshStandardMaterial());
  suit.bind(original);
  for(let n=0;n<2;n++){
    const gear=releaseGloves(suit,lining,new THREE.Color(.4,.25,.13))!;
    assert.notEqual(suit.skeleton,original);
    assert.equal(lining.visible,false);
    for(const wrist of wrists){
      assert.ok(wrist.parent!.children.some(c=>c.name==="Clenched hand"));
      assert.equal(wrist.parent!.children[1].visible,false);
    }
    const step=(t:number)=>gear.move({t,index:n,style:1,angle:0,otherX:0,otherZ:0,dropX:1,dropZ:0});
    step(.46);
    for(let i=0;i<2;i++)assert.deepEqual(suit.skeleton.bones[i].matrixWorld,wrists[i].matrixWorld);
    step(2);
    const centres=suit.skeleton.bones.map(b=>new THREE.Vector3().setFromMatrixPosition(b.matrixWorld));
    assert.ok(centres[0].distanceTo(centres[1])>1);
    // The wrist roll is weighted to both the palm and its supporting forearm.
    const transform=(j:number)=>suit.skeleton.bones[j].matrixWorld.clone().multiply(suit.skeleton.boneInverses[j]);
    for(let i=0;i<2;i++)assert.deepEqual(transform(i),transform(i+2));
    assert.deepEqual(original.boneInverses,rest);
    top.position.x+=1;
    top.updateMatrixWorld(true);
    step(6);
    for(let i=0;i<2;i++){
      assert.ok(centres[i].y>=0 && centres[i].y<.01);
      assert.deepEqual(new THREE.Vector3().setFromMatrixPosition(suit.skeleton.bones[i].matrixWorld),centres[i]);
      assert.equal(wrists[i].matrixWorld.elements[13],1);
      assert.equal(original.bones[i],wrists[i]);
    }
    gear.restore();
    assert.equal(suit.skeleton,original);
    assert.ok(lining.visible);
    for(const wrist of wrists){
      assert.equal(wrist.parent!.children.length,2);
      assert.equal(wrist.parent!.children[1].visible,true);
    }
  }
});
