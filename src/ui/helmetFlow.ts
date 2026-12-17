import * as THREE from "three";
import type {Cut} from "./helmetProfiles";

// Open, curved ribbons in head bind space. Undercoat and the finer outer
// locks share a draw, with the highest point of every lock inside the shell.
function cut(seed:number,style:Cut){
  let state=seed>>>0;
  const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const position:number[]=[],color:number[]=[],uv:number[]=[],index:number[]=[];
  const base=new THREE.Color([0x33231e,0x513b2c,0x281e19,0x624737,0x3c2a22,0x976f48,0x281916][seed%7]);
  const flow=(style==="long"?.064:style==="flow"?.049:.031)+.012*rand();
  const wave=(style==="swept"?.008:.004)+rand()*.004,lick=rand()-.5;
  for(let layer=0;layer<3;layer++){
    const count=[22,41,54][layer];
    for(let i=0;i<count;i++){
      const angle=-1.42+2.84*(i+.48+.64*(rand()-.5))/count;
      const side=Math.abs(angle)/1.44;
      const length=(flow+.014+(.015*rand()-.006)*layer+.004*Math.sin(5*angle)+.0036*Math.cos(13*angle))*(1-.46*side**4);
      const width=[.125,.069,.024][layer]*(.87+rand()*.37);
      const curl=lick*.13+(rand()-.5)*.24;
      const shade=.56+.57*rand()+.17*layer;
      const start=position.length/3,grain=rand()*11;
      const ribs=layer===2?2:4;
      for(let j=0;j<=7;j++){
        const t=j/7;
        for(let k=0;k<=ribs;k++){
          const u=2*k/ribs-1;
          const phi=angle+u*width*(1-.975*t**(layer?2:6))+
            curl*t*t-.055*angle*t+.03*Math.sin(5*t+angle*7);
          const crown=1-u*u;
          const depth=.003*layer+.003*crown+.004*t+wave*t**3+Math.sin(4*t+angle*3)*.002;
          const a=Math.sin(phi),b=Math.cos(phi);
          position.push(-.0388+a*(.086+depth),1.688-.009*Math.sin(Math.PI*t)-length*t-.024*t+.001*u,
            .268-b*(.095+depth)-.003*t*t);
          const light=shade*(.31+.46*t+.26*crown+.17*Math.sin(6*t-1.6*angle));
          color.push(base.r*light,base.g*light,base.b*light);
          uv.push(grain+k/ribs,t);
          if(j&&k){
            const q=start+j*(ribs+1)+k;
            index.push(q-ribs-2,q-ribs-1,q,q-ribs-2,q,q-1);
          }
        }
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(position,3));
  geo.setAttribute("color",new THREE.Float32BufferAttribute(color,3));
  geo.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(index);geo.computeVertexNormals();
  return geo;
}

export class HelmetFlow {
  private sway={value:new THREE.Vector3()};
  private lod=new THREE.LOD();
  private mat=new THREE.MeshStandardMaterial({roughness:.71,vertexColors:true,side:THREE.DoubleSide});
  private mesh=new THREE.Mesh(new THREE.BufferGeometry(),this.mat);
  private identity?:number;
  private style:Cut="short";
  private prev?:number;
  constructor(parent:THREE.Object3D){
    this.mat.onBeforeCompile=shader=>{
      shader.uniforms.flow=this.sway;
      shader.vertexShader="uniform vec3 flow; varying vec2 locks;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
        #include <begin_vertex>
        locks=uv;
        float freeEnd=uv.y*uv.y;
        transformed.x+=freeEnd*(flow.x+.0014*sin(flow.z+position.x*50.));
        transformed.z-=freeEnd*flow.y;
        transformed.y+=freeEnd*(.38*flow.y+.001*sin(flow.z*1.41+position.x*80.));
      `);
      shader.fragmentShader="varying vec2 locks;\n"+shader.fragmentShader.replace("#include <color_fragment>",`
        #include <color_fragment>
        float strand=locks.x+.036*sin(locks.y*5.+locks.x);
        float fine=1.-smoothstep(.032,.21,fwidth(strand));
        diffuseColor.rgb*=1.+fine*(.25*sin(39.*strand)+.19*sin(82.*strand));
      `);
    };
    this.mesh.userData.shared=true;
    this.mesh.receiveShadow=true;
    this.lod.position.set(-.0388,1.66,.19);
    this.mesh.position.copy(this.lod.position).negate();
    this.lod.addLevel(this.mesh,0);this.lod.addLevel(new THREE.Group(),12,.16);
    this.lod.layers.set(1);this.mesh.layers.set(1);this.lod.name="Helmet flow";
    this.lod.visible=false;
    parent.add(this.lod);
  }
  assign(seed:number,style:Cut="short"){
    if(seed===this.identity&&this.style===style)return;
    this.identity=seed;this.style=style;this.prev=undefined;
    this.lod.visible=style!=="short";
    this.sway.value.set(0,0,seed%20);
    // A lineup slot is reused. Discard its old cut even if the
    // replacement won't draw a single strand.
    this.mesh.geometry.dispose();
    this.mesh.geometry=this.lod.visible?cut(seed,style):new THREE.BufferGeometry();
  }
  update(dt:number,yaw:number,speed:number,load:number){
    if(!this.lod.visible)return;
    const turn=this.prev===undefined||dt<=0?0:Math.sin(yaw-this.prev)/dt;
    this.prev=yaw;
    const s=this.sway.value,step=Math.min(.09,Math.max(dt,0));
    s.x=THREE.MathUtils.damp(s.x,THREE.MathUtils.clamp(turn*.002,-.009,.009),13,step);
    const length=this.style==="swept"?.61:this.style==="flow"?.82:1;
    s.y=THREE.MathUtils.damp(s.y,length*Math.min(.016,speed*.00123+.003*load),10,step);
    s.z+=step*(5+speed*.79);
  }
  dispose(){
    this.lod.removeFromParent();this.mesh.geometry.dispose();this.mat.dispose();
  }
}