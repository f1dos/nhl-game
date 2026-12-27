import * as THREE from 'three';
import data from '../assets/match-night/player-faces.json';
import {asset,mounted} from './contentLibrary';

const ids:string[]=[];
for(const [id,[tile]] of Object.entries(data.profiles))ids[tile]=id;

type Layer={refs:number, ready:Promise<THREE.Texture|null>, abort:AbortController};
const active=new Map<number,Layer>();
async function decode(tile:number,signal:AbortSignal){
  try{
    const response=await fetch(asset('Gear','relief/'+ids[tile]+'.png'),{signal});
    if(!response.ok)return null;
    // The alpha plane contains surface oil. Premultiplication damages the slopes.
    const bitmap=await createImageBitmap(await response.blob(),{premultiplyAlpha:'none',colorSpaceConversion:'none'});
    if(signal.aborted){bitmap.close();return null}
    const texture=new THREE.Texture(bitmap);
    texture.name='Skin • '+ids[tile];
    texture.flipY=false;
    texture.needsUpdate=true;
    texture.anisotropy=4;
    return texture;
  }catch{return null}
}

// Share a texture across the bench and active rig. Never hold the career's
// entire set in GPU memory or bind a previous player's plate after a line change.
export class FacialRelief {
  private slot=-1;
  private tile=-1;
  private readonly plate={value:null as THREE.Texture|null};
  private readonly layout={value:new THREE.Vector4(0,0,-2,-2)};
  private readonly enabled=mounted('Gear');
  assign(tile:number){
    if(this.tile===tile)return;
    const old=this.slot,prev=active.get(old);
    // A skater can leave the ice and occupy a seat during this very
    // frame. Keep at most one shift's worth of unclaimed plates.
    if(prev && --prev.refs===0)queueMicrotask(()=>{
      if(prev.refs || active.get(old)!==prev)return;
      active.delete(old);
      prev.abort.abort();
      void prev.ready.then(tex=>{
        if(tex){tex.dispose();(tex.image as ImageBitmap).close()}
      });
    });
    this.slot=-1;
    this.tile=tile;
    this.plate.value=null;
    this.layout.value.set(0,0,-2,-2);
  }
  project(density:number){
    const tile=this.tile;
    if(!this.enabled || density<185 || this.slot===tile || !ids[tile])return;
    this.slot=tile;
    let layer=active.get(tile);
    if(!layer){
      const abort=new AbortController();
      layer={refs:0,ready:decode(tile,abort.signal),abort};
      active.set(tile,layer);
    }
    ++layer.refs;
    void layer.ready.then(texture=>{
      if(!texture || this.slot!==tile || active.get(tile)!==layer)return;
      const col=tile%data.columns,row=Math.floor(tile/data.columns);
      const k=128*511/(127*512);
      this.plate.value=texture;
      this.layout.value.set(k*data.columns,k*data.rows,.5/512-k*(col+.5/128),.5/512-k*(row+.5/128));
    });
  }
  install(shader:THREE.WebGLProgramParametersWithUniforms){
    if(!this.enabled)return;
    shader.uniforms.skinPlate=this.plate;
    shader.uniforms.chartScale=this.layout;
    shader.vertexShader='varying vec2 chartUV; uniform vec4 chartScale;\n'+shader.vertexShader
      .replace('#include <uv_vertex>','#include <uv_vertex>\n chartUV=uv*chartScale.xy+chartScale.zw;');
    shader.fragmentShader='varying vec2 chartUV; uniform sampler2D skinPlate;\n'+shader.fragmentShader
      .replace('/* registered surface */',`
      vec2 chartDx=dFdx(chartUV),chartDy=dFdy(chartUV);
      vec2 reliefSlope=vec2(0.);
      if(chartUV.x>=0. && resolve>.001){
        vec4 field=textureGrad(skinPlate,chartUV,chartDx,chartDy);
        float attenuation=follicles*(1.-.72*lip);
        vec2 slope=(field.rg*255.-128.)/476.;
        reliefSlope=vec2(dot(slope,chartDx),dot(slope,chartDy))*(512.*.00044)*attenuation;
        float recess=clamp(field.b-.749,-.58,.23);
        diffuseColor.rgb*=1.+attenuation*recess*vec3(.69,.78,.85);
        roughnessFactor=clamp(roughnessFactor-.39*(field.a-.43)*attenuation,.255,.93);
      }`)
      .replace('/* registered normal */','grad+=tx*reliefSlope.x+ty*reliefSlope.y;');
  }
}
