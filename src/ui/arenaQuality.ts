import {readGrooves} from "./bladeTrails";
import * as THREE from "three";
import {broadcastLighting} from "./broadcastLighting";
import { GOAL_HALF_WIDTH } from "../engine/goalGeometry";
import { readSurface } from "./iceSheet";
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
  if(value==="low" || value==="medium" || value==="high")return value;
  const touch=window.matchMedia?.("(pointer: coarse)").matches;
  return touch ? "medium" : "high";
}

/** The static diffuse paths are integrated offline. Moving skaters contribute
 * a short diffuse bounce on the ice using torso proxies in the live frame. */
export function rinkLighting(scene:THREE.Scene, ice:THREE.Mesh, quality:ArenaQuality, colors:string[],homeId?:string){
  const bodies=Array.from({length:12},()=>new THREE.Vector3(1e4,0,1e4));
  const banks=Array.from({length:12},()=>new THREE.Vector4());
  // One 12-bit occupancy mask per four-metre square, packed to stay well
  // under the WebGL2 fragment uniform budget on integrated GPUs.
  const cells=new Int32Array(16*8);
  const mat=ice.material as THREE.MeshStandardMaterial;
  const originalShader=mat.onBeforeCompile,originalRoughness=mat.roughness,opacity=mat.opacity;
  const key=scene.getObjectByProperty("type","DirectionalLight") as THREE.DirectionalLight|undefined;
  const keyPos=key?.position.clone(),keyColor=key?.color.clone(),keyPower=key?.intensity;
  const controller=new AbortController();
  let surface:THREE.DataTexture|undefined;
  let cuts:THREE.CanvasTexture|undefined,rim:THREE.DirectionalLight|undefined;
  let probe:THREE.DataTexture|undefined, detail:THREE.DataTexture|undefined,disposed=false;
  let ready:Promise<void>=Promise.resolve();
  let finishProbe=()=>{};
  if(quality!=="low"){
    ready=new Promise<void>(resolve=>{finishProbe=resolve;});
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
    mat.opacity=high?.824:.925;
    if(key){key.position.set(high?-14:-9,31,high?11:7);key.color.set(0xfff8ef);key.intensity=high?2.59:1.12;}
    rim=new THREE.DirectionalLight(high?0xc7dfff:0xd2e3ff,high?1.86:.48);
    rim.position.set(11,high?8:5,-18);scene.add(rim);
    probe=new HDRLoader().load(probeUrl,tex=>{
      finishProbe();
      if(disposed){tex.dispose();return;}
      tex.mapping=THREE.EquirectangularReflectionMapping;
      scene.environment=tex;scene.environmentIntensity=quality==="high"?.39:.29;
    },undefined,finishProbe);
  }
  if(quality==="high"){
    cuts=skateCuts();
    const sheet={value:cuts as THREE.Texture},unique={value:0};
    if(homeId&&quality==="high"){
      const load=readSurface(homeId,controller.signal).then(tex=>{
        if(!tex)return;
        if(disposed){tex.dispose();return;}
        surface=tex;
        sheet.value=tex;
        unique.value=1;
      }).catch(()=>{ /* Missing or damaged optional pack. Keep the procedural surface. */ });
      ready=Promise.all([ready,load]).then(()=>{});
    }
    mat.onBeforeCompile=shader=>{
      shader.uniforms.bladeWear={value:ice.userData.bladeWear};
      shader.uniforms.cutSheet={value:cuts};
      shader.uniforms.rinkSheet=sheet;
      shader.uniforms.uniqueSheet=unique;
      shader.uniforms.onIce={value:bodies};
      shader.uniforms.nearbySkates={value:cells};
      shader.uniforms.bankShade={value:banks};
      shader.uniforms.sweaters={value:colors.map(c=>new THREE.Color(c))};
      shader.vertexShader="varying vec3 sheetWorld;\n"+shader.vertexShader.replace("#include <project_vertex>",
        "#include <project_vertex>\nsheetWorld=(modelMatrix*vec4(transformed,1.)).xyz;");
      shader.fragmentShader=readGrooves+`varying vec3 sheetWorld; uniform sampler2D cutSheet,bladeWear,rinkSheet; uniform float uniqueSheet; uniform vec3 onIce[12]; uniform vec3 sweaters[2]; uniform ivec4 nearbySkates[32]; uniform vec4 bankShade[12];
 
      `+shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
        vec2 iceUV=sheetWorld.xz/8.7;
        vec2 cuts=texture2D(rinkSheet,mix(iceUV,sheetWorld.xz/vec2(61.,26.4)+.5,uniqueSheet)).rg;
        vec2 crossUV=mat2(.8,.6,-.6,.8)*iceUV*.71+vec2(.31,.17);
        cuts=max(cuts,.58*texture2D(cutSheet,crossUV).rg);
        float polish=.5+.5*cos(sheetWorld.x*.91+.65*sin(sheetWorld.z*.33));
        float track=abs(fract(sheetWorld.z*.41+.012*sin(sheetWorld.x*.35))-.50);
        float frost=smoothstep(.42,.51,track);
        // Overlapping cones of the actual six truss banks plus the
        // diffuse field. Keep the centre logo and both creases in light.
        vec2 bankAxis=abs(sheetWorld.xz);
        vec2 fromLamp=vec2(min(bankAxis.x,abs(bankAxis.x-19.)),bankAxis.y-4.8);
        float poolLight=exp(-dot(fromLamp,fromLamp)*.021);
        float wingShade=smoothstep(7.5,13.4,bankAxis.y);
        float endShade=smoothstep(24.,30.6,bankAxis.x);
        // A wear mask in sheet coordinates persists across cuts, clears
        // at intermission. Fresh turns frost the granular surface.
        vec4 scuff=rinkWear(texture2D(bladeWear,iceUV*vec2(8.7/61.,-8.7/26.4)+.5));
        float scraped=scuff.a*(.32+.68*scuff.r);
        vec2 sideDist=abs(sheetWorld.xz)-vec2(22.,4.7);
        float railDist=8.5-length(max(sideDist,vec2(0.)));
        float dust=1.-smoothstep(.07,.53,railDist);
        vec2 creasePoint=(abs(sheetWorld.xz)-vec2(25.15,.22))*vec2(.80,.68);
        float crease=exp(-dot(creasePoint,creasePoint));
        float haze=clamp(.05*frost+.22*dust+.12*crease+.88*scraped,.0,.79);
        diffuseColor.rgb*=mix(vec3(.87,.916,.97),vec3(1.,.992,1.),polish*.41+.43);
        diffuseColor.rgb*=.974+.206*poolLight+.035*frost-.26*cuts.r;
        diffuseColor.rgb*=mix(vec3(1.),vec3(.69,.768,.88),max(wingShade,endShade));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.98,.995,1.05),.37*cuts.g+haze*.67);
        diffuseColor.rgb*=1.-.34*(1.-smoothstep(.0,.52,railDist));
        // Fine, feathered edges of the resurfacer passes. Never mask a line.
        float grain=texture2D(cutSheet,iceUV*4.2).g;
        float scar=sin(49.*sheetWorld.z+sin(sheetWorld.x*.84)*.5);
        diffuseColor.rgb*=1.+(.016*scar*frost-.11*grain)*(1.-haze);
      `).replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
        // The channel and its bank catch opposite sides of the overhead light.
        // Screen derivatives fade into the mip chain at broadcast distance.
        float height=.00245*(cuts.g-cuts.r)+.0041*scraped;
        vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
        vec3 rx=cross(sy,normal),ry=cross(normal,sx);
        float area=dot(sx,rx);
        normal=normalize(normal-sign(area)*(dFdx(height)*rx+dFdy(height)*ry)/max(abs(area),1e-8));
      `).replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
        roughnessFactor=clamp(.38+.16*polish+.23*cuts.r+.35*haze,.34,.85);
      `).replace("#include <lights_fragment_end>",`#include <lights_fragment_end>
        // Project the roof strips through the reflected view ray. Their
        // soft lobes break up at skate cuts instead of sliding with the lens.
        vec3 eye=normalize(cameraPosition-sheetWorld);
        vec2 roof=sheetWorld.xz-eye.xz*13./max(.045,eye.y);
        vec2 bank=vec2(max(0.,abs(roof.x)-23.),abs(abs(roof.y)-8.));
        float streak=exp(-dot(bank,bank)*.049);
        float bulbs=.62+.38*cos(roof.x*1.98)*exp(-length(fwidth(roof)));
        float fresnel=pow(1.-clamp(eye.y,0.,1.),3.);
        float gloss=(.255+.54*fresnel)*streak*bulbs*(1.-.72*cuts.r);
        // Long lens reflections of the lower dasher lighting, broken by
        // the roughness lobes of the skates (at grazing angles only).
        vec2 railHit=sheetWorld.xz-eye.xz*1.12/max(.05,eye.y);
        vec2 excess=max(abs(railHit)-vec2(22.,4.7),vec2(0.));
        float dasher=abs(length(excess)-8.5);
        gloss+=.68*fresnel*exp(-dasher*dasher*1.03)*(.84-.50*cuts.r);
        // A separate rail of horizontal lamps reflects at low lenses.
        vec2 lower=sheetWorld.xz-eye.xz*4.8/max(.085,eye.y);
        float rail=abs(abs(lower.y)-14.8);
        gloss+=exp(-rail*rail*.82)*(.18+.21*fresnel)*(.74+.26*cos(lower.x*1.7))*(1.-.84*cuts.r);
        reflectedLight.indirectSpecular+=vec3(.78,.89,1.)*gloss*(1.-.72*haze);
        vec3 bounce=vec3(0.);
        // The planar mirror already contains the full animated silhouettes.
        // Approximate only local occlusion and light returned from the jersey.
        float contact=0.;
        ivec2 tile=clamp(ivec2(floor(sheetWorld.xz*.25))+ivec2(8,4),ivec2(0),ivec2(15,7));
        int mask=nearbySkates[tile.y*4+tile.x/4][tile.x%4];
        if(mask!=0)for(int k=0;k<12;k++){
          if((mask&(1<<k))==0)continue;
          vec2 offset=sheetWorld.xz-onIce[k].xz;
          float d2=dot(offset,offset);
          float falloff=max(0.,1.-d2*.37);
          float occ=falloff*falloff/(1.+d2*4.8);
          bounce+=sweaters[int(onIce[k].y)]*.125*occ;
          // Two broad penumbrae, one from each row of roof lights. The
          // goalie fills more of each bank than an upright skater.
          vec4 shade=bankShade[k];
          vec2 left=offset-shade.xy;
          vec2 right=offset-vec2(shade.x,shade.z);
          vec2 pool=max(vec2(0.),1.-vec2(dot(left,left),dot(right,right))*shade.w);
          contact+=.92*occ+dot(pool*pool,vec2(.24,.21));
        }
        reflectedLight.indirectDiffuse+=bounce*diffuseColor.rgb;
        // A curved bank of packed snow and soft occlusion inside
        // the back of the net anchor the white padding on white ice.
        vec2 baseNet=(abs(sheetWorld.xz)-vec2(26.,0.))/vec2(1.12,${GOAL_HALF_WIDTH});
        float skirt=abs(length(baseNet)-1.);
        float shadeSkirt=(1.-smoothstep(.03,.18,skirt))*smoothstep(-.06,.08,baseNet.x);
        float ao=1.-min(.71,.55*contact+.66*shadeSkirt);
        reflectedLight.indirectSpecular*=ao;
        reflectedLight.directDiffuse*=ao;
        reflectedLight.indirectDiffuse*=ao;
        reflectedLight.directSpecular*=.46*ao;
      `).replace("#include <opaque_fragment>",`
        // Fresnel fades the moving reflections under a top-down lens.
        diffuseColor.a=clamp(.872-.182*fresnel+.093*cuts.r+.13*haze,.65,.98);
        #include <opaque_fragment>
      `);
    };
    mat.needsUpdate=true;
  }
  const broadcast=quality==="high" && key && rim ? broadcastLighting(scene,key,rim) : undefined;
  return {
    broadcast,ready,
    update(players:{side:number;x:number;z:number;id:string;goalie?:boolean}[],posed:ReadonlyMap<string,{root:THREE.Object3D}>){
      if(quality!=="high")return;
      cells.fill(0);
      for(let i=0;i<bodies.length;i++){
        const p=players[i],rig=p&&posed.get(p.id);
        if(rig?.root.visible){
          const pos=rig.root.position;
          bodies[i].set(pos.x,p.side,pos.z);
          const x=pos.x,z=pos.z;
          // Centroid of the banks that illuminate this end of the rink.
          // A smooth crossfade across the neutral zone prevents a shadow pop.
          const bank=19*THREE.MathUtils.clamp(x/13,-1,1);
          banks[i].set((x-bank)*.048,(z-8)*.047,(z+8)*.047,p.goalie?.69:.96);
          // Maximum centre shift < 1.2 m, support radius < 1.21 m.
          const left=Math.max(0,8+Math.floor((x-2.6)/4)),right=Math.min(15,8+Math.floor((x+2.6)/4));
          const bottom=Math.max(0,4+Math.floor((z-2.6)/4)),top=Math.min(7,4+Math.floor((z+2.6)/4));
          for(let row=bottom;row<=top;row++)for(let col=left;col<=right;col++)
            cells[row*16+col]|=1<<i;
        }else bodies[i].set(1e4,0,1e4);
      }
    },
    dispose(){broadcast?.dispose();disposed=true;controller.abort();surface?.dispose();finishProbe();scene.environment=null;probe?.dispose();detail?.dispose();cuts?.dispose();
      if(rim)scene.remove(rim);
      if(key && keyPos && keyColor && keyPower!==undefined){key.position.copy(keyPos);key.color.copy(keyColor);key.intensity=keyPower;}
      mat.opacity=opacity;
      mat.onBeforeCompile=originalShader;mat.roughness=originalRoughness;mat.bumpMap=null;mat.needsUpdate=true;}
  };
}
