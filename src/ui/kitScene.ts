import * as THREE from "three";
import {OrbitControls} from "three/addons/controls/OrbitControls.js";
import {MatchNightFactory} from "./matchNightRig";
import {kitFor} from "./teamKit";
import type {Team} from "../engine/types";
import type {RigLike} from "./skinnedRig";

export interface TryOn {
  road:boolean; goalie:boolean; name:string; number:number;
}

// One context per visit. Switching the strip reuses loaded models and material maps.
export function kitScene(el:HTMLDivElement,team:Team,onReady:()=>void,onFail:()=>void) {
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.75));
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFShadowMap;
  const canvas=renderer.domElement;
  el.appendChild(canvas);
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(31,1,.05,30);
  camera.layers.enable(1);
  const orbit=new OrbitControls(camera,canvas);
  orbit.enableDamping=true;
  orbit.enablePan=false;
  orbit.dampingFactor=.15;
  orbit.minPolarAngle=.88;
  orbit.maxPolarAngle=Math.PI*.493;
  orbit.minDistance=1.36;orbit.maxDistance=5.95;
  function cameraPosition(back=false,detail=false){
    camera.position.set(back?-.36:1.04,detail?1.46:1.31,(back?-1:1)*(detail?2.44:4.31));
    orbit.target.set(0,detail?1.28:.865,.07);
    orbit.update();
  }
  cameraPosition();
  const size=()=>{
    if(!el.clientWidth||!el.clientHeight)return;
    camera.aspect=el.clientWidth/el.clientHeight;
    camera.updateProjectionMatrix();renderer.setSize(el.clientWidth,el.clientHeight);
  };
  const observer=new ResizeObserver(size);
  observer.observe(el);size();
  scene.add(new THREE.HemisphereLight("#e3efff","#77768c",1.01));
  const key=new THREE.DirectionalLight("#fff5ef",2.3);
  key.position.set(3.2,6,4.7);
  key.castShadow=true;key.shadow.mapSize.set(1024,1024);
  key.shadow.normalBias=.012;
  Object.assign(key.shadow.camera,{top:2.7,right:2.7,left:-2.7,bottom:-2.7,near:.2,far:16});
  key.shadow.camera.updateProjectionMatrix();
  const rim=new THREE.DirectionalLight("#c6dfff",2.02);
  rim.position.set(-2.2,2,-4.1);
  const fill=new THREE.DirectionalLight("#d3e2ff",1.06);
  fill.position.set(-3,1.8,4.2);
  const ground=new THREE.Mesh(new THREE.CircleGeometry(5,48),new THREE.ShadowMaterial({opacity:.55}));
  ground.rotation.x=-Math.PI*.5;ground.receiveShadow=true;
  scene.add(key,rim,fill,ground);
  const factory=new MatchNightFactory();
  let active:RigLike|undefined;
  const variants=new Map<string,RigLike>();
  let generation=0,ended=false,last=0,frame=0,goalie=false;
  function tick(time:number){
    const dt=Math.max(.001,Math.min(.04,(time-last)/1000));
    last=time;
    if(active && !document.hidden){
      active.update(dt,dt,{x:0,z:0,vx:0,vz:0,puckX:.38,puckZ:3.2,hasPuck:false,face:0});
      orbit.update();
      renderer.render(scene,camera);
    }
    frame=requestAnimationFrame(tick);
  }
  canvas.addEventListener("webglcontextlost",onFail);
  frame=requestAnimationFrame(tick);
  function dress(p:TryOn) {
    const id=++generation;
    const tag=String(+p.road)+String(+p.goalie);
    let next=variants.get(tag);
    if(!next){
      const kit=kitFor(team,p.road);
      next=p.goalie?factory.goalie(kit):factory.skater(kit);
      next.setVisible(false);
      scene.add(next.root);
      variants.set(tag,next);
    }
    const model=next;
    void factory.whenLoaded().then(results=>{
      if(ended||id!==generation)return;
      if(results.some(res=>res.status==="rejected")){onFail();return}
      if(active!==model)active?.setVisible(false);
      active=model;
      goalie=p.goalie;
      model.setVisible(true);
      model.setIceShadows?.("high");
      model.setIdentity({id:["studio",team.id,p.number,p.name].join("-"),name:p.name,number:p.number},goalie?"G":"C");
      model.place(0,0,0);
      model.setState(goalie?"goalie-hold":"play",.2,1);
      // Let the loaded rig settle into its stance before the first displayed frame.
      for(let n=0;n<12;n++)
        model.update(1/45,1/45,{x:0,z:0,vx:0,vz:0,puckX:.38,puckZ:3.2,hasPuck:false,face:0});
      onReady();
    }).catch(()=>{if(!ended)onFail()});
  }
  return {dress,cameraPosition,dispose(){
    ended=true;
    cancelAnimationFrame(frame);
    canvas.removeEventListener("webglcontextlost",onFail);
    observer.disconnect();orbit.dispose();
    for(const rig of variants.values())rig.dispose();
    variants.clear();
    factory.dispose();key.shadow.dispose();ground.geometry.dispose();ground.material.dispose();
    renderer.dispose();renderer.forceContextLoss();canvas.remove();
  }};
}
