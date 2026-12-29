import {BladeTrails} from "../src/ui/bladeTrails";
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {readLowPlay} from "../src/engine/lowRotation";
import {exitSpeed} from "../src/ui/benchChange";
import {fist} from "../src/ui/fightGloves";
import {SeatMotion} from "../src/ui/seatMotion";
import {BenchRail} from "../src/ui/skinnedBounds";
import {transformBranches} from "../src/ui/poseMath";

test("the return lane and far post separate while a defender takes the inside shoulder at either end",()=>{
  for(const d of [1,-1])for(const w of [-1,1]){
    const skater=(id:string,x:number,z:number,side=0)=>({id,x:x*d,z:z*w,side,vx:0,vz:0,goalie:false});
    const carrier=skater("puck",26,7);
    const players=[carrier,skater("F2",21,-3),skater("F3",18,3),skater("D1",25,6,1),skater("D2",23,-1,1)];
    const spots=new Map(players.map(b=>[b.id,{x:b.x,z:b.z}]));
    const input={carrier,players,spots,dir:d,wing:w,defender:(id:string)=>id.startsWith("D"),unavailable:()=>false};
    const result=readLowPlay(input)!;
    assert.equal(result.far,"F2");assert.equal(result.high,"F3");assert.equal(result.cover,"D2");
    const a=spots.get("F2")!,b=spots.get("F3")!,m=spots.get("D2")!;
    assert.ok(a.x*d>b.x*d && a.z*w<0 && b.z*w>0);
    assert.ok(m.x*d>a.x*d && Math.abs(m.z)<Math.abs(a.z));
    assert.deepEqual(spots.get("D1"),{x:25*d,z:6*w});
    assert.equal(readLowPlay({...input,unavailable:()=>true})?.far,undefined);
    assert.equal(readLowPlay({...input,carrier:skater("puck",8,5)}),undefined);
    const protectedScreen=readLowPlay({...input,occupied:"F2",marker:"D2"});
    assert.equal(protectedScreen?.cover,undefined);
    assert.equal(protectedScreen?.far,undefined);
  }
});

test("exit braking stays bounded through door, queue and seat",()=>{
  for(const dt of [1/30,1/60,1/144]){
    let v=4,d=4;
    for(let i=0;i<5/dt;i++){
      const n=exitSpeed(v,d,2,true,dt);
      assert.ok(n>=0 && Math.abs(n-v)<=4.701*dt);
      d=Math.max(0,d-n*dt);v=n;
    }
    assert.ok(d<.002 && v<.01);
    assert.ok(exitSpeed(2,0,2.7,false,dt)>1.5);
  }
});

test("transform-only branches never suppress an accessory attached during a fight",()=>{
  const rig=new THREE.Group(),arm=new THREE.Bone(),wrist=new THREE.Bone(),mesh=new THREE.Mesh();
  rig.add(arm);arm.add(wrist);
  const pass=transformBranches(new Set([rig]));
  pass.begin();assert.equal(arm.visible,false);pass.end();
  wrist.add(mesh);pass.begin();
  const drawn:THREE.Object3D[]=[];
  rig.traverseVisible(o=>drawn.push(o));
  assert.ok(drawn.includes(mesh));pass.end();
  wrist.remove(mesh);pass.begin();assert.equal(arm.visible,false);
  pass.dispose();assert.equal(arm.visible,true);
});

test("an open gate does not disable masking at the other bench",()=>{
  const camera=new THREE.PerspectiveCamera(),root=new THREE.Group(),door=new THREE.Group();
  camera.position.set(0,16,29);door.position.set(7.5,0,-13.2);door.rotation.y=1;
  const a=new THREE.Mesh(new THREE.BoxGeometry(.2,.2,.2)),b=a.clone();
  a.position.set(8.35,.57,-15.4);b.position.set(-8.35,.57,-15.4);
  root.add(a,b);root.updateMatrixWorld();
  const rail=new BenchRail(),masked:THREE.Object3D[]=[];
  rail.begin(camera,[door]);rail.mask(root,masked);
  assert.deepEqual(masked.map(m=>m.id),[b.id]);assert.ok(a.visible);
  a.geometry.dispose();
});

test("a bench interpolation cut returns the rig to live time without snapping to a stale key",()=>{
  const root=new THREE.Group(),b=new THREE.Bone();root.add(b);b.add(new THREE.Bone());
  const motion=new SeatMotion();
  let time=0,count=0;
  const step=(dt:number)=>{b.position.x=time+=dt;b.rotation.y=time;count++};
  for(let n=0;n<120;n++){
    motion.sample(root,n,1/60,.77,step);
    assert.ok(b.position.x<=time+.0001 && b.position.x>=time-.07);motion.endFrame();
    assert.equal(b.position.x,time);
  }
  assert.ok(count<40 && time>1.92);
  motion.sample(root,128,1/60,.77,step);assert.equal(b.position.x,time);
});

test("bare fists mirror precisely, keep the wrist fixed and flex at the fingers",()=>{
  const a=fist(1),b=fist(-1);
  const p=a.attributes.position,q=b.attributes.position,r=a.morphAttributes.position![0];
  let moves=0;
  for(let i=0;i<p.count;i++){
    assert.ok(Math.abs(p.getX(i)+q.getX(i))<1e-6);
    if(p.getY(i)<-.06)assert.equal(p.getZ(i),r.getZ(i));
    if(p.getZ(i)-r.getZ(i)>.001)moves++;
  }
  assert.ok(moves>100);a.dispose();b.dispose();
});

test("skate marks keep both stop strokes, survive buffer growth and clear between periods",()=>{
  const trail=new BladeTrails();
  let active:THREE.WebGLRenderTarget|null=null,cleared=0;
  const submitted:number[]=[];
  const gl={
    getRenderTarget:()=>active, setRenderTarget:(rt:THREE.WebGLRenderTarget|null)=>active=rt,
    autoClear:true,shadowMap:{needsUpdate:true},
    getClearColor:(c:THREE.Color)=>c,getClearAlpha:()=>1,setClearColor:()=>{},
    clear:()=>cleared++,
    render:(s:THREE.Scene)=>{
      assert.equal(active,trail.target);
      const mesh=s.children[0] as THREE.Mesh<THREE.InstancedBufferGeometry>;
      submitted.push(mesh.geometry.instanceCount);
    }
  };
  const upload=()=>trail.upload(gl as unknown as THREE.WebGLRenderer);
  assert.equal(trail.target.width,2048);assert.equal(trail.target.height,896);
  upload();
  for(let i=0;i<320;i++)trail.stroke([5,i],[8,i],true);
  trail.advance(.24);upload();
  trail.advance(.02);upload();
  trail.stroke([0,2],[9,9],false);
  trail.reset();upload();
  assert.equal(active,null);assert.ok(gl.autoClear);assert.equal(cleared,2);
  assert.deepEqual(submitted,[0,640,0]);
  trail.dispose();
});
