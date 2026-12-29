import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as T from "three";
import { IceMicrophones } from "../src/ui/iceMicrophones";
import { broadcastLighting } from "../src/ui/broadcastLighting";
import { PoseBlend } from "../src/ui/poseBlend";
import { attackingEnd } from "../src/ui/rinkFraming";
import { TrackSmoother } from "../src/ui/motionSmoothing";

test("edge microphones follow independent blades, select one close contact and release the glide",()=>{
  const mic=new IceMicrophones();
  mic.begin(0);
  mic.touch("centreL",.03,.86,.06,7,1,-.4,true);
  mic.touch("centreR",.53,.86,.06,7,1,-.4,true);
  assert.equal(mic.finish(),undefined);
  mic.begin(.08);
  mic.touch("centreL",.21,.86,.09,7,1,-.4,true);
  assert.equal(mic.finish(),"drive");
  assert.equal(mic.finish(),undefined);
  assert.ok(mic.glide>.6);
  mic.begin(.12);
  mic.touch("otherL",.31,.86,.74,6,.5,.5,false);
  assert.equal(mic.finish(),undefined);
  mic.begin(.34);
  mic.touch("centreR",.22,.91,.07,6,1,-.4,true);
  mic.touch("otherL",.16,.83,.68,5,.3,.5,false);
  assert.equal(mic.finish(),"brake");
  assert.equal(mic.pan,.5);
  mic.begin(.65);
  mic.touch("farR",.35,.86,.86,6,22,-.4,false);
  assert.equal(mic.finish(),undefined);
  mic.reset();mic.begin(.7);
  assert.equal(mic.glide,0);
  assert.equal(mic.finish(),undefined);
});

test("base game carries decodable rink sample containers without an optional pack",()=>{
  for(const name of "seats roar chance hit pass trap shot stride drive push carve brake stop glide horn wall glass mitt net draw pad bench".split(" ")){
    const wave=readFileSync(new URL("../src/assets/rink/"+name+".wav",import.meta.url));
    assert.equal(wave.toString("ascii",0,4),"RIFF",name);
    assert.equal(wave.toString("ascii",8,12),"WAVE",name);
    assert.ok(wave.length>1500,name);
  }
});

test("high lighting follows a close shot, refreshes the shadow atomically and lights the scoring end",()=>{
  const scene=new T.Scene(),hem=new T.HemisphereLight(),key=new T.DirectionalLight(),rim=new T.DirectionalLight();
  const east=new T.SpotLight(),west=new T.SpotLight();
  east.position.set(22,16,2);west.position.set(-22,16,2);
  scene.add(key,key.target,rim,hem,east,west);
  const control=broadcastLighting(scene,key,rim);
  const camera=new T.PerspectiveCamera(12,1.5,.1,120);
  const gl={shadowMap:{needsUpdate:false}} as T.WebGLRenderer;
  const frame=(x:number,cut:boolean,goal=0)=>{
    camera.position.set(x,1,10);camera.lookAt(x,.87,0);camera.updateMatrixWorld();
    control.frame(gl,camera,10,1/60,cut,goal,true);
  };
  frame(24,true);
  assert.ok(gl.shadowMap.needsUpdate);
  assert.ok(rim.intensity>=6 && key.intensity>3.7);
  assert.equal(key.shadow.camera.right,5);
  assert.ok(east.intensity>west.intensity);
  const prior=key.position.clone();
  gl.shadowMap.needsUpdate=false;
  frame(20,false);
  assert.ok(prior.equals(key.position));
  gl.shadowMap.needsUpdate=true;
  const axis=key.position.clone().sub(key.target.position);
  frame(-20,false);
  assert.ok(axis.angleTo(key.position.clone().sub(key.target.position))<.03);
  frame(24,true,1);
  assert.ok(east.color.g<west.color.g);
  camera.fov=65;camera.updateProjectionMatrix();frame(0,true);
  assert.ok(key.shadow.camera.right>12 && gl.toneMappingExposure>.97);
  control.dispose();
  assert.equal(hem.intensity,1);
  assert.equal(east.intensity,1);
  assert.equal(rim.target.parent,null);
});

test("interrupting a partial fade does not pop back to a full pose",()=>{
  const root=new T.Object3D(),mixer=new T.AnimationMixer(root);
  const pose=(name:string,x:number)=>mixer.clipAction(new T.AnimationClip(name,1,[
    new T.NumberKeyframeTrack(".position[x]",[0,1],[x,x])
  ]));
  const brace=pose("Brace",1),pass=pose("Pass",2),blend=new PoseBlend();
  blend.to(brace,.2);
  blend.advance(.1);mixer.update(.1);
  assert.equal(root.position.x,.5);
  blend.to(pass,.2);mixer.update(0);
  assert.equal(root.position.x,.5);
  blend.advance(.1);mixer.update(.1);
  assert.equal(root.position.x,1.25);
  blend.to(undefined,.15);mixer.update(0);
  assert.equal(root.position.x,1.25);
  blend.advance(.15);mixer.update(.15);
  assert.equal(root.position.x,0);
});

test("a counterattack reframes the correct crease while centre-ice traffic keeps its heading",()=>{
  for(const end of [-1,1]){
    let view=end;
    for(const x of [3,-7,4,-8,0]){
      view=attackingEnd(view,x);
      assert.equal(view,end);
    }
    view=attackingEnd(view,-end*10);
    assert.equal(view,-end);
    assert.equal(attackingEnd(view,-end*26),-end);
  }
});

test("skaters ease to the stop without overshoot, then reverse",()=>{
  const path=new TrackSmoother();
  const publish=(n:number,x:number,vx:number)=>path.push(n,x,0,n*100,0,undefined,true,true,{vx,vz:0});
  publish(0,0,0);publish(1,.7,7);publish(2,1.05,0);
  let prev=.7;
  for(let t=200;t<=300;t++){
    const {x}=path.sample(t);
    assert.ok(x>=prev && x<=1.05);
    if(t===299)assert.ok(1.05-x<.0002);
    prev=x;
  }
  publish(3,.8,-5);
  assert.ok(path.sample(301).x<=1.05 && path.sample(395).x<1);
});
