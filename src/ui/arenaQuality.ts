import * as THREE from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
const probeUrl=new URL("../assets/match-night/arena-light.hdr",import.meta.url).href;

export type ArenaQuality = "low" | "medium" | "high";
// A repeatable patch of resurfaced ice. The red channel stores grooves and
// the green channel stores the powder collected along their raised edges.
function skateCuts(){
  const canvas=document.createElement("canvas");canvas.width=canvas.height=1024;
  const c=canvas.getContext("2d")!;
  c.fillStyle="black";c.fillRect(0,0,1024,1024);
  let seed=9023;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<420;i++){
    const x=rand()*1024,y=rand()*1024,a=rand()*Math.PI*2;
    const length=28+rand()**2*410,bend=(rand()-.5)*length*.62;
    const dx=Math.cos(a),dy=Math.sin(a),w=.6+rand()*1.5;
    for(const ox of [-1024,0,1024])for(const oy of [-1024,0,1024]){
      const px=x+ox,py=y+oy;
      if(px+length+5<0||px-length-5>1024||py+length+5<0||py-length-5>1024)continue;
      for(const ridge of [false,true]){
        const k=ridge?w:0;
        c.strokeStyle=ridge?"rgba(0,255,0,.56)":"rgba(255,0,0,.80)";c.lineWidth=ridge?w*.68:w;
        c.beginPath();c.moveTo(px-dy*k,py+dx*k);
        c.quadraticCurveTo(px+dx*length*.5-dy*(bend+k),py+dy*length*.5+dx*(bend+k),px+dx*length-dy*k,py+dy*length+dx*k);c.stroke();
      }
    }
  }
  const tex=new THREE.CanvasTexture(canvas);tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.anisotropy=8;return tex;
}
export function initialArenaQuality():ArenaQuality {
  const query=new URLSearchParams(location.search).get("quality");
  let value=query;
  if(!value)try { value=localStorage.getItem("nhl.arena.quality"); } catch {}
  return value==="medium" || value==="high" ? value : "low";
}

/** The static diffuse paths are integrated offline. Moving skaters contribute
 * a short diffuse bounce on the ice using torso proxies in the live frame. */
export function rinkLighting(scene:THREE.Scene, ice:THREE.Mesh, quality:ArenaQuality, colors:string[]){
  const bodies=Array.from({length:12},()=>new THREE.Vector3(1e4,0,1e4));
  const mat=ice.material as THREE.MeshStandardMaterial;
  const originalShader=mat.onBeforeCompile,originalRoughness=mat.roughness,opacity=mat.opacity;
  const key=scene.getObjectByProperty("type","DirectionalLight") as THREE.DirectionalLight|undefined;
  const keyPos=key?.position.clone(),keyColor=key?.color.clone(),keyPower=key?.intensity;
  let cuts:THREE.CanvasTexture|undefined,rim:THREE.DirectionalLight|undefined;
  let probe:THREE.DataTexture|undefined, detail:THREE.DataTexture|undefined,disposed=false;
  if(quality!=="low"){
    const size=quality==="high"?512:256, data=new Uint8Array(size*size);
    let seed=148233;
    for(let i=0;i<data.length;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      data[i]=116+(seed>>>27);
    }
    for(let i=0;i<size*3;i++){
      const x=(i*109)%size,y=(i*53)%size;
      for(let j=0;j<8+i%47;j++)data[((y+Math.floor(j*.27))%size)*size+(x+j)%size]=75+i%30;
    }
    detail=new THREE.DataTexture(data,size,size,THREE.RedFormat);
    detail.wrapS=detail.wrapT=THREE.RepeatWrapping;
    detail.repeat.set(24,10);detail.generateMipmaps=true;detail.minFilter=THREE.LinearMipmapLinearFilter;
    detail.magFilter=THREE.LinearFilter;detail.anisotropy=8;detail.needsUpdate=true;
    mat.bumpMap=detail;mat.bumpScale=.011;mat.roughness=quality==="high"?.38:.52;
    const high=quality==="high";
    mat.opacity=high?.81:.925;
    if(key){key.position.set(high?-14:-7,31,high?11:6);key.color.set(high?0xffe5c8:0xfff4e7);key.intensity=high?1.50:1.06;}
    rim=new THREE.DirectionalLight(high?0xaecaff:0xd2e3ff,high?1.18:.45);
    rim.position.set(9,7,-15);scene.add(rim);
    probe=new HDRLoader().load(probeUrl,tex=>{
      if(disposed){tex.dispose();return;}
      tex.mapping=THREE.EquirectangularReflectionMapping;
      scene.environment=tex;scene.environmentIntensity=quality==="high"?.63:.29;
    });
  }
  if(quality==="high"){
    cuts=skateCuts();
    mat.onBeforeCompile=shader=>{
      shader.uniforms.cutSheet={value:cuts};
      shader.uniforms.onIce={value:bodies};
      shader.uniforms.sweaters={value:colors.map(c=>new THREE.Color(c))};
      shader.vertexShader="varying vec3 sheetWorld;\n"+shader.vertexShader.replace("#include <project_vertex>",
        "#include <project_vertex>\nsheetWorld=(modelMatrix*vec4(transformed,1.)).xyz;");
      shader.fragmentShader=`varying vec3 sheetWorld; uniform sampler2D cutSheet; uniform vec3 onIce[12]; uniform vec3 sweaters[2];
        float torsoHit(vec3 ray,vec3 relativeCentre){
          vec3 invRadius=vec3(3.4,1.48,3.65);
          vec3 origin=-relativeCentre*invRadius,dir=ray*invRadius;
          float a=dot(dir,dir),b=dot(origin,dir),c=dot(origin,origin)-1.;
          float h=b*b-a*c;
          if(h<=0. || b>=0.)return 1e4;
          return (-b-sqrt(h))/a;
        }
      `+shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
        vec2 cuts=texture2D(cutSheet,sheetWorld.xz/8.7).rg;
        float polish=.5+.5*cos(sheetWorld.x*.91+.65*sin(sheetWorld.z*.33));
        diffuseColor.rgb*=mix(vec3(.73,.84,.92),vec3(.94,.97,1.),polish*.44+.33);
        diffuseColor.rgb*=1.-.25*cuts.r;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95,.98,1.),.32*cuts.g);
      `).replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
        roughnessFactor=clamp(.20+.17*polish+.39*cuts.r,.16,.82);
      `).replace("#include <lights_fragment_end>",`#include <lights_fragment_end>
        vec3 bounce=vec3(0.);
        vec3 reflected=reflect(normalize(sheetWorld-cameraPosition),vec3(0.,1.,0.));
        vec3 incoming=vec3(0.);
        float weights=0.;
        for(int pathIndex=0;pathIndex<2;pathIndex++){
          float signX=pathIndex==0 ? -1. : 1.;
          vec3 ray=normalize(reflected+signX*vec3(.028,.011,-.018));
          float nearest=8.; int hitTeam=0;
          for(int j=0;j<12;j++){
            vec3 centre=vec3(onIce[j].x-sheetWorld.x,.94,onIce[j].z-sheetWorld.z);
            if(dot(centre.xz,centre.xz)>72.)continue;
            float hit=torsoHit(ray,centre);
            if(hit>0. && hit<nearest){nearest=hit;hitTeam=int(onIce[j].y);}
          }
          if(nearest<8.){
            float w=.5*(1.-smoothstep(5.,8.,nearest));
            incoming+=sweaters[hitTeam]*w;
            weights+=w;
          }
        }
        for(int k=0;k<12;k++){
          vec2 delta=onIce[k].xz-sheetWorld.xz;
          if(dot(delta,delta)>6.25)continue;
          // Four stratified paths to a diffuse torso; solid angle supplies
          // the distance and projected-area weights of the second vertex.
          vec3 centre=vec3(delta.x,.92,delta.y);
          for(int s=0;s<4;s++){
            vec3 path=centre+vec3((float(s%2)-.5)*.28,(float(s/2)-.5)*.38,0.);
            float rr=dot(path,path);
            float form=path.y*.055/(rr*sqrt(rr));
            bounce+=form*(sweaters[int(onIce[k].y)]*.52-vec3(.47));
          }
        }
        reflectedLight.indirectDiffuse=max(vec3(0.),reflectedLight.indirectDiffuse+bounce*diffuseColor.rgb);
        float fresnel=.025+.12*pow(1.-clamp(reflected.y,0.,1.),4.);
        reflectedLight.indirectSpecular+=fresnel*incoming;
        reflectedLight.indirectDiffuse*=1.-weights*fresnel;
      `);
    };
    mat.needsUpdate=true;
  }
  return {
    update(players:{side:number;x:number;z:number}[]){
      if(quality!=="high")return;
      for(let i=0;i<bodies.length;i++){
        const p=players[i];if(p)bodies[i].set(p.x,p.side,p.z);else bodies[i].set(1e4,0,1e4);
      }
    },
    dispose(){disposed=true;scene.environment=null;probe?.dispose();detail?.dispose();cuts?.dispose();
      if(rim)scene.remove(rim);
      if(key && keyPos && keyColor && keyPower!==undefined){key.position.copy(keyPos);key.color.copy(keyColor);key.intensity=keyPower;}
      mat.opacity=opacity;
      mat.onBeforeCompile=originalShader;mat.roughness=originalRoughness;mat.bumpMap=null;mat.needsUpdate=true;}
  };
}
