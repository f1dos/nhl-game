import * as THREE from "three";
import type {SweaterDynamics} from "./sweaterDynamics";

type Ink={value:THREE.Texture|null};
type Scalar={value:number};
type Vector=THREE.Vector3|THREE.Vector4;
type Outfit={
  key:string;ink:Ink;sign:Scalar;
  fabric?:Vector[];
  shell?:{tone:THREE.Color;beard:Scalar;strap:Scalar;face:Scalar};
};
export const outfits=new WeakMap<THREE.Material,Outfit>();

// Keep the original program for individual players, e.g. a fighter with
// a private loose-glove skeleton. In instanced draws read exactly the same
// uniform objects in the same order as the bone texture rows.
export function registerCloth(mat:THREE.Material,base:string,ink:Ink,sign:Scalar,model:SweaterDynamics){
  const fabric:Vector[]=[];
  const fields:Record<string,{value:Vector|THREE.Vector3[]|THREE.Vector4[]}>={};
  model.bindFields(fields);
  const p=model.panels;
  Object.assign(fields,{diagonalPull:p.strain,rinkPlane:p.plane,padSegment:p.shoulder,hemRing:p.drape.hem,beltRing:p.drape.belt});
  for(const name of Object.keys(weave)){
    const value=fields[name].value;
    if(Array.isArray(value))fabric.push(...value);else fabric.push(value);
  }
  outfits.set(mat,{ink,sign,key:base,fabric});
}
export function registerShell(mat:THREE.Material,base:string,ink:Ink,sign:Scalar,shell:NonNullable<Outfit["shell"]>){
  outfits.set(mat,{ink,sign,key:base,shell});
}

// Each layer has the original size, colour space, anisotropy and independent
// mip chain. Both teams, bench and on-ice passes share the immutable prints.
const edge=512, pixels=edge*edge*4;
export class RosterInk {
  private layers=new WeakMap<THREE.Texture,number>();
  private next=0;
  readonly map:THREE.DataArrayTexture;
  constructor(private capacity=56){
    const map=this.map=new THREE.DataArrayTexture(new Uint8Array(capacity*pixels),edge,edge,capacity);
    map.colorSpace=THREE.SRGBColorSpace;
    map.magFilter=THREE.LinearFilter;
    map.minFilter=THREE.LinearMipmapLinearFilter;
    map.generateMipmaps=true;
    map.anisotropy=8;
  }
  layer(print:THREE.Texture|null){
    if(!print)return -1;
    const prev=this.layers.get(print);
    if(prev!==undefined)return prev;
    if(this.next>=this.capacity)return -1;
    const image=print.image as HTMLCanvasElement;
    if(!image||image.width!==edge||image.height!==edge)return -1;
    const actual=image.getContext("2d");
    if(!actual)return -1;
    const index=this.next++;
    this.map.image.data!.set(actual.getImageData(0,0,edge,edge).data,index*pixels);
    this.layers.set(print,index);
    this.map.addLayerUpdate(index);
    this.map.needsUpdate=true;
    return index;
  }
  dispose(){this.map.dispose()}
}

const weave:Record<string,number>={
  seamTravel:1,sleeveGather:1,sleeveRate:1,fabricForces:1,sleeveTension:1,fabricWake:1,sleeveFlex:1,fabricRipple:1,
  padUp:1,legAxes:4,armAxes:4,wristAxes:2,yokeTravel:2,sleeveSlip:2,
  diagonalPull:1,rinkPlane:1,padSegment:12,hemRing:8,beltRing:8
};
const vector3=new Set(["padUp","legAxes","armAxes","wristAxes","yokeTravel","sleeveSlip"]);
const fieldsPerPlayer=1+Object.values(weave).reduce((a,b)=>a+b,0);

export function kitUniforms(source:Outfit,atlas:RosterInk,count:number){
  const fabric=!!source.fabric;
  const stride=fabric?fieldsPerPlayer:2;
  const data=new Float32Array(count*stride*4);
  return {
    key:(fabric?"fabric":"shell")+count,
    update(n:number,material:THREE.Material){
      const o=outfits.get(material)!;
      const base=n*stride*4;
      data[base]=atlas.layer(o.ink.value);
      data[base+1]=o.sign.value;
      if(o.shell){
        data[base+2]=o.shell.face.value;
        data[base+3]=o.shell.strap.value;
        o.shell.tone.toArray(data,base+4);
        data[base+7]=o.shell.beard.value;
      }else if(o.fabric){
        let j=base+4;
        for(const v of o.fabric){v.toArray(data,j);j+=4}
      }
    },
    install(shader:THREE.WebGLProgramParametersWithUniforms){
      shader.uniforms.iceKit={value:data};
      shader.uniforms.iceLetters={value:atlas.map};
      let vs=shader.vertexShader,fs=shader.fragmentShader;
      const ink=fabric?"rosterInk":"helmetDigits";
      fs=fs.replace("uniform sampler2D "+ink+";","")
        .replaceAll("texture2D("+ink+",","readIceInk(");
      let extra="",assign="";
      if(fabric){
        vs=vs.replace(/uniform vec4 seamTravel,[^;]*;|uniform vec3 padUp,[^;]*;|uniform vec4 diagonalPull,[^;]*;/g,"");
        let p=1;
        for(const [name,n] of Object.entries(weave)){
          const sample="iceKit["+stride+"*gl_InstanceID+"+p;
          const tail=vector3.has(name)?".xyz":"";
          if(n===1)vs=vs.replace(new RegExp("\\b"+name+"\\b","g"),"("+sample+"]"+tail+")");
          else vs=vs.replace(new RegExp("\\b"+name+"\\[([^\\]]+)\\]","g"),"("+sample+"+($1)]"+tail+")");
          p+=n;
        }
        fs=fs.replace("uniform float readDirection,contrastArm;","uniform float contrastArm;").replace(/\breadDirection\b/g,"printKey.y");
      }else{
        vs=vs.replace("uniform float hasSurface,strapDrop;","").replace(/\bhasSurface\b/g,"printKey.z").replace(/\bstrapDrop\b/g,"printKey.w");
        extra="flat varying vec4 iceSkin;\n";
        assign="iceSkin=iceKit[2*gl_InstanceID+1];";
        fs=fs.replace("uniform float digitDirection;","").replace("uniform vec3 cheekColor; uniform float beardDensity;","")
          .replace(/\bdigitDirection\b/g,"printKey.y").replace(/\bcheekColor\b/g,"iceSkin.rgb").replace(/\bbeardDensity\b/g,"iceSkin.a");
      }
      const shared=extra+"flat varying vec4 printKey;\n";
      shader.vertexShader=shared+"uniform vec4 iceKit["+stride*count+"];\n"+vs.replace(/void main\s*\(\s*\)\s*\{/,
        "void main(){printKey=iceKit["+stride+"*gl_InstanceID];"+assign);
      shader.fragmentShader=shared+"uniform highp sampler2DArray iceLetters;\nvec4 readIceInk(vec2 p){return texture(iceLetters,vec3(p,printKey.x));}\n"+fs;
    }
  };
}
