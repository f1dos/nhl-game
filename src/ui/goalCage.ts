import * as THREE from "three";
import frame from "../assets/match-night/post-assembly.json";
import { RINK } from "../engine/rink";
import { GOAL_HALF_WIDTH, GOAL_HEIGHT, NET_ROOF, netDepth } from "../engine/goalGeometry";
import { unpack } from "./matchArt";

// Generated in Blender by goal-frame.py. The original tube axes sit on
// the opening dimensions, rather than one radius outside the opening.
const [points,tints,indices]=unpack<number[][]>(frame);

// Expand the straight spans only. Preserve the pipe diameter, the
// rolled top corners, the floor contacts and the top-mounted bottle.
function framePoint(p:number,index:number){
  const n=p/1e4;
  if(index%3===2)return n+(GOAL_HALF_WIDTH-.9144)*THREE.MathUtils.clamp(n/.8,-1,1);
  if(index%3===1)return n+(GOAL_HEIGHT-1.2192)*THREE.MathUtils.clamp((n-.09)/.98,0,1);
  return n;
}

function netSurface(){
  const p:number[]=[],uv:number[]=[],faces:number[]=[];
  // UVs in knot units. Draped side panels meet a shallow roof over the bar.
  for(const roof of [false,true]){
    const nx=72,ny=roof?10:28;
    for(let i=0;i<=nx;i++){
      const a=i*Math.PI/nx,s=Math.sin(a),z=GOAL_HALF_WIDTH*Math.cos(a);
      for(let j=0;j<=ny;j++){
        const f=j/ny;
        const slack=s*Math.sin(f*Math.PI);
        const y=roof?NET_ROOF-.024*slack:.073+(NET_ROOF-.073)*f;
        const x=roof?.019+f*.542*s:netDepth(y,z);
        const k=p.length/3;
        p.push(x,y,z+(roof?0:z*.021*slack));
        if(roof)uv.push(z*24,x*24);
        else uv.push(i*(77-16*f)/nx,28*f);
        if(i*j)faces.push(k-ny-2,k-1,k,k,k-ny-1,k-ny-2);
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(p,3));
  geo.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(faces);geo.computeVertexNormals();
  // Bounds also cover the peak impulse of the nylon.
  geo.computeBoundingSphere();geo.boundingSphere!.radius+=.31;
  return geo;
}

export function installGoals(parent:THREE.Group,own:<T extends {dispose():void}>(item:T)=>T){
  const pipe=own(new THREE.BufferGeometry());
  pipe.setAttribute('position',new THREE.Float32BufferAttribute(points.map(framePoint),3));
  const color=new THREE.Color();
  const linear=new Float32Array(tints.length);
  for(let i=0;i<tints.length;i+=3)color.setRGB(tints[i]/255,tints[i+1]/255,tints[i+2]/255,THREE.SRGBColorSpace).toArray(linear,i);
  pipe.setAttribute('color',new THREE.BufferAttribute(linear,3));pipe.setIndex(indices);pipe.computeVertexNormals();
  const paint=own(new THREE.MeshStandardMaterial({vertexColors:true,metalness:.09,roughness:.36}));
  paint.onBeforeCompile=shader=>{
    shader.vertexShader="varying vec3 pipePoint;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\npipePoint=position;");
    shader.fragmentShader="varying vec3 pipePoint;\n"+shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
      float paintNoise=fract(sin(dot(floor(pipePoint*vec3(280.,270.,163.)),vec3(8.15,61.7,30.01)))*2415.);
      float frost=1.-smoothstep(.0,.13,pipePoint.y);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.59,.62,.65),.74*frost*frost);
      diffuseColor.rgb*=1.-.31*frost-.07*paintNoise;
    `);
  };
  const sheet=own(netSurface());
  const ends=[-1,1].map(side=>{
    const group=new THREE.Group();
    group.rotation.y=side<0?Math.PI:0;
    group.position.x=side*RINK.goalLine;
    group.name="Goal • "+side;
    const steel=new THREE.Mesh(pipe,paint);
    steel.castShadow=true;steel.receiveShadow=true;group.add(steel);
    const age={value:2},point={value:new THREE.Vector2()};
    const weave=own(new THREE.ShaderMaterial({
      uniforms:{age,point},
      transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,
      vertexShader:`
      uniform float age;uniform vec2 point;
      varying vec2 knots; varying float edge;
      void main(){
        vec3 p=position;
        float d=distance(p.zy,point);
        float flight=max(0.,age-.047-.092*d);
        float freeNet=smoothstep(.04,.40,p.x)*smoothstep(.095,.33,p.y)*(1.-smoothstep(.91,${GOAL_HEIGHT},p.y));
        float pluck=freeNet*exp(-4.8*flight-1.6*d)*sin(26.*flight);
        p.x+=.345*pluck;
        p.zy+=.059*pluck*(p.zy-point);
        knots=uv;edge=freeNet;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
      fragmentShader:`
      varying vec2 knots;varying float edge;
      void main(){
        vec2 d=abs(fract(knots+.5)-.5);
        vec2 span=max(fwidth(knots),vec2(.0001));
        vec2 coverage=1.-smoothstep(vec2(.051)-span*.53,vec2(.051)+span*.53,d);
        coverage*=min(vec2(1.),.149/span);
        vec2 resolved=mix(coverage,vec2(.071),smoothstep(.40,1.03,span));
        float knot=resolved.x*resolved.y;
        float strand=resolved.x+resolved.y-knot;
        float distFade=1.-.48*smoothstep(.42,1.4,max(span.x,span.y));
        float twist=.5+.5*cos(knots.y*17.+knots.x*21.);
        // A shaded underside to each woven strand preserves its outline
        // over either white ice or a dark far-side advertisement.
        float relief=.5+.5*cos(knots.y*6.283-1.8);
        float reflectance=.193+.073*edge+.91*strand*relief+.29*knot+.11*twist*(1.-smoothstep(.06,.32,max(span.x,span.y)));
        gl_FragColor=vec4(vec3(.985,1.,1.)*reflectance,clamp((strand+.27*knot)*distFade,.0,.98));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
    }));
    const net=new THREE.Mesh(sheet,weave);
    net.renderOrder=2;
    group.add(net);parent.add(group);
    return {age,point};
  });
  return {
    impact(x:number,z:number,height:number){
      const end=ends[x<0?0:1];
      end.point.value.set(THREE.MathUtils.clamp(z*Math.sign(x),-.90,.90),THREE.MathUtils.clamp(height,.06,1.18));
      end.age.value=0;
    },
    sync(side:number,elapsed:number){
      ends[side<0?0:1].age.value=Math.max(0,elapsed);
    },
    clear(){for(const end of ends)end.age.value=2;},
    advance(dt:number){for(const end of ends)end.age.value=Math.min(3,end.age.value+dt);}
  };
}
