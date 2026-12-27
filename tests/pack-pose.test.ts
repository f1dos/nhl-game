import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {cacheModelQueries, cachePoseTransforms, shareSkinFrame} from "../src/ui/poseMath";

test("reused inverse keeps contact points identical across pose changes, mirrors and swaps",()=>{
  function build(optimized:boolean){
    const stage=new THREE.Scene();
    stage.matrixAutoUpdate=false;
    stage.matrixWorldAutoUpdate=false;
    const player=new THREE.Group(),model=new THREE.Group(),arm=new THREE.Bone();
    stage.add(player);player.add(model);model.add(arm);
    if(optimized){
      cachePoseTransforms(player,[arm]);
      cacheModelQueries(player,model);
    }
    return {player,model,arm,stage};
  }
  const a=build(false),b=build(true);
  for(let i=0;i<130;i++){
    for(const {player,model,arm,stage} of [a,b]){
      if(i===90){
        stage.matrixWorldAutoUpdate=true;
        stage.matrixAutoUpdate=true;
      }
      if(i===100)stage.remove(player);
      if(i===102)stage.add(player);
      if(i%11===2)stage.matrixWorld.makeTranslation(1.3,-1.2,i/30);
      if(i%3===0)player.rotation.y=i/4;
      if(i%4===0)player.position.set(Math.sin(i),0,Math.cos(i));
      if(i%5===0)model.scale.x*=-1;
      if(i%7===0)model.position.y=i/100;
      if(i%13===0)player.updateWorldMatrix(true,true,true);
      if(i%9===0)stage.updateMatrixWorld();
      arm.rotation.z=-i/70;
      arm.position.set(.13,.21,.03);
    }
    const query=(rig:typeof a)=>rig.model.worldToLocal(rig.arm.localToWorld(new THREE.Vector3(.08,-.18,.52)));
    for(let n=0;n<6;n++)assert.deepEqual(query(a).toArray(),query(b).toArray());
    assert.deepEqual(b.arm.matrixWorld.elements,a.arm.matrixWorld.elements);
  }
});


test("shared skin inverses follow parent motion, mirror, local offset and reparenting",()=>{
  const root=new THREE.Object3D(),a=new THREE.SkinnedMesh(),b=new THREE.SkinnedMesh(),pivot=new THREE.Object3D();
  root.add(a,b,pivot);
  shareSkinFrame(root);
  for(const x of [1,-1,1]){
    root.scale.set(x,.96,1.08);root.position.x+=1;
    root.rotation.y+=.4;
    pivot.position.y=2; pivot.add(b);b.position.z=x===-1?.4:0;
    root.updateMatrixWorld(true);
    for(const obj of [a,b]){
      const world=new THREE.Matrix4().multiplyMatrices(obj.parent!.matrixWorld,obj.matrix);
      assert.ok(world.equals(obj.matrixWorld));
      assert.ok(world.invert().equals(obj.bindMatrixInverse));
    }
  }
});
