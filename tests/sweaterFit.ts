import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {SweaterDynamics} from '../src/ui/sweaterDynamics';
import {fitEquipment} from '../src/ui/equipmentFit';

// Test the shipping meshes, with images omitted for the Node renderer.
async function check(role:string){
  const buf=readFileSync('src/assets/match-night/'+role+'.glb');
  const end=20+buf.readUInt32LE(12);
  const model=JSON.parse(buf.toString('utf8',20,end));
  model.materials=model.materials.map(({name}:{name:string})=>({name}));
  const header=Buffer.from(JSON.stringify(model));
  const size=(header.length+3)&~3;
  const bytes=new Uint8Array(20+size+buf.length-end);
  bytes.set(buf.subarray(0,20));
  bytes.fill(32,20,20+size);bytes.set(header,20);
  bytes.set(buf.subarray(end),20+size);
  const view=new DataView(bytes.buffer);
  view.setUint32(8,bytes.byteLength,true);view.setUint32(12,size,true);
  const gltf=await new GLTFLoader().parseAsync(bytes.buffer,'');
  const before=new THREE.Box3(),after=new THREE.Box3(),waist=new THREE.Box3(),base=new THREE.Box3();
  let count=0;
  // Production merges the panels before fitting. Test that path too:
  // skinning, print coordinates and every imported morph target must
  // follow the turned inside faces of the two cuffs and waist.
  const pieces:THREE.SkinnedMesh[]=[];
  gltf.scene.traverse(obj=>{
    if(!(obj instanceof THREE.SkinnedMesh))return;
    if(obj.material.name.includes('Cloth '))pieces.push(obj);
    if(obj.material.name.endsWith(' Sock')){
      fitEquipment(obj,false);
      const chart=obj.geometry.attributes.shinChart;
      assert.equal(chart.count,obj.geometry.attributes.position.count);
      assert(chart.array.every(Number.isFinite));
    }
    if(!obj.material.name.endsWith(' Equipment'))return;
    const attr=obj.geometry.attributes,raw=attr.position.clone();
    const triangles=obj.geometry.index!.count;
    fitEquipment(obj,role==='goalie');
    const after=obj.geometry.index!.count;
    assert.equal(after%3,0);
    if(role==='skater')assert(after<triangles && after>triangles*.95);
    // Only the two sets of loose goalie pant strips (144 / 136 faces)
    // and the five obsolete web cards may leave the submission.
    else assert.equal(triangles-after,3*(144+136+5));
    const chart=attr._relief,cut=attr._shell_cut,skel=obj.skeleton;
    let blades=0,pads=0;
    for(let i=0;i<raw.count;i++){
      const bone=skel.bones[attr.skinIndex.getX(i)].name;
      if(/^Foot/.test(bone)){
        for(let k=0;k<3;k++)assert.equal(raw.getComponent(i,k),attr.position.getComponent(i,k));
        if(chart.getW(i)===7)blades++;
      }
      if(/^Pad/.test(bone)){assert.equal(chart.getW(i),5);pads++}
      if(/^Thigh/.test(bone))assert(Number.isFinite(cut.getX(i)) && cut.getZ(i)>.5);
    }
    assert(blades>0);
    assert.equal(pads>0,role==='goalie');
  });
  const joined=pieces[0].clone();
  joined.geometry=mergeGeometries(pieces.map(m=>m.geometry));
  const beforeJoin=joined.geometry.getAttribute("position").count;
  fitEquipment(joined,role==='goalie',true);
  const a=joined.geometry.attributes,turned=a.position.count-beforeJoin;
  // 64 hem vertices, 82 per cuff, two inside layers per boundary.
  assert.equal(turned,2*(64+82+82));
  for(const [name,v] of Object.entries(a)){
    assert.equal(v.count,a.position.count,name);
    assert(v.array.every(Number.isFinite),name);
  }
  for(let i=beforeJoin;i<a.position.count;i++){
    const total=a.skinWeight.getX(i)+a.skinWeight.getY(i)+a.skinWeight.getZ(i)+a.skinWeight.getW(i);
    assert(Math.abs(total-1)<.001);
  }
  const bones=new Map(joined.skeleton.bones.map(b=>[b.userData.name??b.name,b]));
  const lining=Array.from({length:turned},(_,i)=>a._relief.getW(beforeJoin+i));
  assert.equal(lining.filter(w=>w===1).length,64);
  // Both sleeve welts should sit behind the raised glove rim, including
  // on the stick hand whose imported sleeve stopped 5 cm earlier.
  const restPoint=(bone:THREE.Object3D)=>{
    const i=joined.skeleton.bones.indexOf(bone as THREE.Bone);
    const inverse=joined.skeleton.boneInverses[i];
    return new THREE.Vector3().setFromMatrixPosition(
      inverse.clone().invert().premultiply(joined.bindMatrix.clone().invert()));
  };
  for(const side of ['L','R']){
    const fore=bones.get('Forearm.'+side)!;
    const hand=restPoint(bones.get('Hand.'+side)!);
    const axis=hand.clone().sub(restPoint(fore)).normalize();
    const point=new THREE.Vector3();
    let rim=0;
    for(let i=beforeJoin;i<a.position.count;i+=2){
      if(joined.skeleton.bones[a.skinIndex.getX(i)]!==fore)continue;
      point.fromBufferAttribute(a.position,i).sub(hand);
      const depth=-point.dot(axis);
      assert(depth>.089 && depth<.11);
      const radius=point.addScaledVector(axis,depth).length();
      assert(radius>.048 && radius<(role==='goalie'?.086:.074));
      rim++;
    }
    assert.equal(rim,82);
  }
  const cloth=new SweaterDynamics();
  cloth.fitHem(joined,bones);
  for(let i=0;i<60;i++)cloth.step(1/60,.2,.3,-.1,.2);
  assert(cloth.flex.value.x>0 && cloth.flex.value.y>0);
  assert(cloth.flex.value.x<=1 && cloth.flex.value.y<=1);
  cloth.reset();
  assert.equal(cloth.flex.value.lengthSq(),0);
  assert(cloth.yokes.value.every(y=>y.lengthSq()===0));
  gltf.scene.traverse(obj=>{
    if(!(obj instanceof THREE.SkinnedMesh)||!obj.material.name.includes('Cloth '))return;
    const g=obj.geometry,attr=g.attributes;
    const rest=attr.position.clone(),bones=obj.skeleton.bones;
    fitEquipment(obj,role==='goalie');
    const {position:p,skinIndex:j,skinWeight:w,clothPrint:ink}=attr;
    const point=new THREE.Vector3();
    for(let i=0;i<p.count;i++){
      const level=attr.uv.getY(i)*.2;
      const body=/^(Pelvis|Chest|Spine)$/.test(bones[j.getX(i)].name);
      assert(Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)<.001);
      assert.equal(ink.getX(i),rest.getX(i));
      assert.equal(ink.getY(i),rest.getZ(i));
      point.fromBufferAttribute(p,i);
      assert(Number.isFinite(point.lengthSq()));
      if(body&&level<.85){
        after.expandByPoint(point);before.expandByPoint(point.fromBufferAttribute(rest,i));
      }
      if(body&&level>1.045&&level<1.135){
        waist.expandByPoint(point);base.expandByPoint(point.fromBufferAttribute(rest,i));
      }
      count++;
    }
    const fitted=p.array.slice();
    fitEquipment(obj,role==='goalie');
    assert.deepEqual(p.array,fitted);
  });
  const drop=before.min.y-after.min.y;
  const width=(b:THREE.Box3)=>b.max.x-b.min.x;
  assert(count>7000 && drop>.037 && drop<.132);
  assert(width(waist)>width(base)+.075 && width(waist)<.75);
  console.log(role,{count,turned,drop,waist:width(waist),raw:width(base)});
}
// With the stick moving across the chest, only the loaded shoulder
// should travel. Test the final IK read at three update frequencies.
for(const fps of [30,60,120]){
  const mesh=new THREE.SkinnedMesh(),bones=new Map<string,THREE.Object3D>();
  for(const [side,x] of [['L',.2],['R',-.2]] as const){
    const place=(name:string,px:number,y:number,z:number)=>{
      const bone=new THREE.Bone();
      bone.position.set(px,y,z);
      bones.set(name+"."+side,bone);
    };
    place("Thigh",x*.5,.96,0);place("Shin",x*.6,.5,.1);
    place("UpperArm",x,1.43,0);
    place("Forearm",x,1.12,0);place("Hand",x,.85,0);
  }
  const cloth=new SweaterDynamics();
  const settle=()=>{
    cloth.fitHem(mesh,bones);
    for(let i=0;i<fps;i++)cloth.step(1/fps,0,0,0,0);
  };
  settle();
  assert(cloth.yokes.value.every(p=>p.length()<1e-6));
  bones.get("Forearm.L")!.position.set(.09,1.38,.29);
  bones.get("Hand.L")!.position.set(-.05,1.16,.19);
  settle();
  const [left,right]=cloth.yokes.value;
  assert(left.z>.036 && left.x<0 && left.length()<.06);
  assert(right.length()<1e-6 && cloth.flex.value.x>.48 && cloth.flex.value.y===0);
}
check("skater").then(()=>check("goalie")).catch(e=>{console.error(e);process.exitCode=1});
