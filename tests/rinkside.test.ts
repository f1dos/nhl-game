import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {BenchDraw,collectContactShadows} from '../src/ui/benchDraw';
import {HemChain} from '../src/ui/hemChain';
import {MotionLayer,unpackMotion} from '../src/ui/motionLibrary';
import {readFileSync} from 'node:fs';
import {PlayerHead} from '../src/ui/playerHead';

test('switching lines restores exact head geometry, independent expressions and the new stick side',()=>{
  const raw=Uint8Array.from(readFileSync(new URL('../src/assets/match-night/player-heads.bin',import.meta.url)));
  const header=new DataView(raw.buffer), count=header.getUint16(0,true);
  const triangles=new Uint16Array(raw.buffer,4,header.getUint16(2,true));
  const data={count,triangles,vertices:raw.subarray(4+triangles.byteLength)};
  const make=()=>{
    const body=new THREE.SkinnedMesh(),joint=new THREE.Bone();
    body.add(joint);body.bind(new THREE.Skeleton([joint]));
    return new PlayerHead(data,new THREE.Texture(),body,0);
  };
  const previous=Object.getOwnPropertyDescriptor(globalThis,'Image');
  Object.defineProperty(globalThis,'Image',{value:class {async decode(){}},configurable:true});
  const a=make(),b=make();
  try{
    const same=()=>{
      const source=a.mesh.geometry,other=b.mesh.geometry;
      for(const field of Object.keys(source.attributes)){
        const x=source.getAttribute(field),y=other.getAttribute(field);
        assert.notEqual(x.array,y.array);
        assert.deepEqual(x.array,y.array,field);
      }
      assert.deepEqual(source.boundingSphere,other.boundingSphere);
    };
    a.assign(6,1234,false); b.assign(6,1234,true);
    same();
    assert.ok(a.mesh.matrix.determinant()*b.mesh.matrix.determinant()<0);
    b.update(0);b.update(.03,.81,.65,0,.7,.25);
    assert.notDeepEqual(a.mesh.geometry.attributes.position.array,b.mesh.geometry.attributes.position.array);
    b.assign(23,undefined,false);
    b.update(.5,.4);
    b.assign(6,1234,false);
    same();
    for(let i=0;i<70;i++){
      for(const head of [a,b])head.update(i/30,.8,.2,.3,.2,.1);
    }
    same();
  }finally{
    a.dispose();b.dispose();
    if(previous)Object.defineProperty(globalThis,'Image',previous);
    else Reflect.deleteProperty(globalThis,'Image');
  }
});

test('skinned instancing preserves the light frustum and handedness, independent of mirror order',()=>{
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera();
  const view=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4());
  const geometry=new THREE.BoxGeometry(.1,.1,.1);
  const material=new THREE.MeshStandardMaterial();
  material.name='skater Sock';
  const parts=[0,.23,-.71,2].map(x=>{
    const mesh=new THREE.SkinnedMesh(geometry,material);
    const bone=new THREE.Bone();
    mesh.bind(new THREE.Skeleton([bone]),new THREE.Matrix4());
    mesh.boundingSphere=new THREE.Sphere(new THREE.Vector3(),.09);
    mesh.castShadow=true;
    const root=new THREE.Group();
    root.position.x=x;
    root.scale.x=x<0?-1:1;
    root.add(mesh,bone);
    scene.add(root);
    return mesh;
  });
  const batch=new BenchDraw(scene,parts.map(p=>p.parent!),true);
  scene.updateMatrixWorld(true);
  const groups=scene.children.filter(g=>g instanceof THREE.InstancedMesh);
  batch.prepare(view,camera,1);
  assert.deepEqual(groups.map(g=>g.count),[2,1]);
  const old=groups[0].instanceMatrix.version;
  batch.prepare(view,camera,1);
  assert.equal(groups[0].instanceMatrix.version,old);
  batch.prepare(view,camera,1,true);
  assert.deepEqual(groups.map(g=>g.count),[3,1]);
  assert.ok(groups.every(g=>g.customDepthMaterial && g.castShadow));
  assert.ok(parts.every(p=>!p.visible));
  batch.restore();
  parts.forEach(p=>p.castShadow=false);
  batch.prepare(view,camera,2,true);
  assert.ok(groups.every(g=>!g.castShadow));
  assert.deepEqual(groups.map(g=>g.count),[2,1]);
  batch.dispose();
  assert.ok(parts.every(p=>p.visible));
  assert.ok(groups.every(g=>!g.parent));
});

test('ice contacts are batched only for matching materials, preserving position after a substitution',()=>{
  const scene=new THREE.Scene(),geometry=new THREE.PlaneGeometry(),material=new THREE.MeshBasicMaterial();
  const roots=[1,2,3].map(x=>{
    const p=new THREE.Mesh(geometry,x===3?material.clone():material);
    p.name="Ice • contact";
    const g=new THREE.Group();
    g.position.set(x,0,x);
    g.add(p);scene.add(g);return g;
  });
  const draw=collectContactShadows(scene,roots)!;
  const batch=scene.children.find(n=>n instanceof THREE.InstancedMesh)!;
  scene.updateMatrixWorld();
  draw.update();
  assert.equal(batch.count,2);
  assert.ok(roots[2].children[0].visible);
  roots[0].visible=false;
  draw.update();
  assert.equal(batch.count,1);
  const m=new THREE.Matrix4();
  batch.getMatrixAt(0,m);
  assert.equal(m.elements[12],2);
  draw.dispose();
  assert.ok(roots.every(g=>g.children[0].visible));
});

test('loaded thigh lifts the near hem and abrupt braking cannot tear the bias seam',()=>{
  const cloth=new HemChain(),idle=new THREE.Vector4(0,0,0,0),air=idle.clone();
  for(let i=0;i<240;i++){
    const s=i<120?1:-1;
    air.set(s*.8,-s,.9,0);
    cloth.advance(1/60,idle,air,idle,s,.5,1,0,true,.8);
    for(let n=0;n<8;n++){
      const p=cloth.hem.value[n],b=cloth.belt.value[n];
      assert.ok(Math.abs(p.z-b.z)<=.033001 && Math.abs(p.z)<=.047001);
      assert.ok(p.x<=.064 && p.y<=.083);
    }
  }
  // Isolate thigh support from the opposing crosswind and turn above.
  for(let i=0;i<60;i++)cloth.advance(1/60,idle,idle,idle,0,0,1,0,true,.8);
  assert.ok(cloth.hem.value[1].y>cloth.hem.value[3].y+.006);
  const a=cloth.hem.value[1].clone();
  cloth.advance(0,idle,idle,idle,0,0);
  assert.ok(a.equals(cloth.hem.value[1]));
});

test('upper body changes direction continuously at clip boundaries and retains the same cadence at 30 and 120 fps',()=>{
  const data=new Int16Array(48);
  data[0]=data[12]=700;data[24]=data[36]=-700;
  const run=(rate:number)=>{
    const l=new MotionLayer();
    l.bank=unpackMotion({channels:12,samples:2,profiles:1,actions:['take','offer']},data.buffer);
    let angle=0;
    const pose=(name:string,x:number)=>{if(name==='Pelvis')angle=x};
    for(let i=0;i<rate/3;i++)l.blend(pose,1/rate,'take',.4);
    l.blend(pose,0,'offer',0);
    assert.ok(angle>.069);
    for(let i=0;i<rate/30;i++)l.blend(pose,1/rate,'offer',.1);
    return angle;
  };
  assert.ok(Math.abs(run(30)-run(120))<.00001);
});
