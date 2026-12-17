import * as THREE from "three";
import {unpack} from "./matchArt";
import sculpt from "../assets/match-night/staff.json";

type Sculpt=Record<"skin"|"hair"|"frames",[number[],number[]]>;
let shapes:Sculpt|undefined;

// Blender exports tenths of a millimetre in the local head-pivot space.
// Keep each staff member's complexion and cut on his own rig.
export function staffHead(pivot:THREE.Object3D,tone:THREE.Color,seed:number,lead:boolean){
  const data=shapes??=unpack<Sculpt>(sculpt.mesh);
  const iron=(lead && (seed&8)===0) || seed%5===0;
  const glasses=lead?(seed&2)===0:seed%7===2;
  const hair=new THREE.Color((iron?["#73716c","#746559","#5c5754","#766e62"]:
    ["#403632","#613c25","#332920","#544436"])[(seed>>>11)%4]);
  const skin=tone.clone().multiplyScalar(.86);
  const parts:THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>[]=[];
  for(const key of ["skin","hair","frames"] as const){
    if(key==="frames" && !glasses)continue;
    const [coords,index]=data[key];
    const g=new THREE.BufferGeometry();
    const xyz=new THREE.BufferAttribute(new Float32Array(coords.length/4*3),3);
    const color=new THREE.BufferAttribute(new Float32Array(xyz.count*3),3);
    const tint=new THREE.Color(),temple=new THREE.Color(.36,.337,.30),flush=new THREE.Color(1.05,.86,.81);
    for(let i=0;i<xyz.count;i++){
      const x=coords[4*i]*.0001,y=coords[4*i+1]*.0001,z=coords[4*i+2]*.0001;
      const shade=coords[4*i+3]*.01;
      xyz.setXYZ(i,x,y,z);
      if(key==="hair"){
        const grey=THREE.MathUtils.smoothstep(Math.abs(x),.049,.082)*(1-THREE.MathUtils.smoothstep(y,.201,.266));
        tint.copy(hair).lerp(temple,grey*(iron?.57:.125));
        const lift=.004*((seed>>>5)%4-1);
        const style=(seed>>>8)%3;
        const high=THREE.MathUtils.smoothstep(y,.166,.236);
        const parting=Math.sin((z+.027)*26)*high;
        const front=THREE.MathUtils.smoothstep(z,.02,.08);
        const templeLift=THREE.MathUtils.smoothstep(Math.abs(x),.019,.063);
        const sweep=(iron?.009:.004*style)*front*high*templeLift;
        const ridge=front*THREE.MathUtils.smoothstep(y,.21,.258);
        const crown=THREE.MathUtils.smoothstep(y,.213,.276);
        xyz.setXYZ(i,(seed%2?-x:x)*(1+.052*high)+.006*crown*parting,
          y+lift*crown+.003*high+.006*crown*parting+sweep+.0025*style*ridge,
          z*(1+.022*high)-sweep*.54+.003*style*ridge);
      }else if(key==="skin"){
        tint.copy(skin);
        if(Math.abs(x)>.075)tint.multiply(flush);
        if(y>.19 && z<.019)xyz.setX(i,x*(1-.055*THREE.MathUtils.smoothstep(y,.19,.218)));
      }else tint.set(0x302b2a);
      color.setXYZ(i,tint.r*shade,tint.g*shade,tint.b*shade);
    }
    g.setAttribute("position",xyz);g.setAttribute("color",color);g.setIndex(index);
    if(key==="hair" && seed%2 && g.index){
      const arr=g.index.array;
      for(let j=0;j<arr.length;j+=3)[arr[j+1],arr[j+2]]=[arr[j+2],arr[j+1]];
    }
    g.computeVertexNormals();
    const mat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,
      roughness:key==="frames"?.28:key==="skin"?.71:.66,metalness:key==="frames"?.43:0});
    if(key==="hair")mat.onBeforeCompile=shader=>{
      shader.vertexShader="varying vec3 scalp;\n"+shader.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\nscalp=position;");
      shader.fragmentShader="varying vec3 scalp;\n"+shader.fragmentShader.replace("#include <color_fragment>",`
        #include <color_fragment>
        float temples=smoothstep(.04,.081,abs(scalp.x));
        float flow=mix(scalp.x-.59*scalp.y+.25*scalp.z,scalp.z+.22*scalp.y,temples);
        float fibre=flow*4800.+1.2*sin(flow*925.+scalp.y*134.);
        float resolved=1.-smoothstep(1.,4.,fwidth(fibre));
        diffuseColor.rgb*=1.+resolved*(.21*sin(fibre)+.16*sin(fibre*1.41));
      `);
    };
    const part=new THREE.Mesh(g,mat);
    part.name="Staff "+key;
    part.receiveShadow=true;
    pivot.add(part);parts.push(part);
  }
  return ()=>{for(const p of parts){p.removeFromParent();p.geometry.dispose();p.material.dispose();}};
}

// The cloth must turn under the lapels and pass in front of the jacket.
// The old flat polygon clipped alternately through the knot and the chest.
export function staffShirt(node:THREE.Mesh,label:string){
  const placket=label.startsWith("Shirt placket"),knot=label.startsWith("Woven club tie");
  if(label.startsWith("Collar point")){
    const a=node.geometry.attributes.position;
    for(let i=0;i<a.count;i++){
      const sign=Math.sign(a.getX(i)),y=a.getY(i);
      if(y>1.42)a.setXYZ(i,sign*.066,1.444,.078);
      else if(y>1.41)a.setXYZ(i,sign*.008,1.422,.135);
      else if(y>1.38)a.setXYZ(i,sign*.068,1.405,.137);
      else a.setXYZ(i,sign*.035,1.361,.17);
    }
    node.geometry.computeVertexNormals();
    node.geometry.computeBoundingSphere();
    return;
  }
  if(!knot&&!placket)return;
  // y, half-width, depth, crown. Measurements relative to the staff GLB.
  const profile=knot?[
    [1.416,.015,.145,.004],[1.408,.021,.154,.005],[1.397,.017,.161,.004],
    [1.382,.011,.168,.002],[1.378,.011,.164,.002],[1.368,.012,.165,.003],
    [1.324,.016,.166,.003],[1.24,.022,.162,.003],[1.212,.001,.16,.001]
  ]:[
    [1.432,.066,.102,.008],[1.416,.069,.132,.007],[1.394,.071,.149,.006],
    [1.372,.064,.155,.005],[1.313,.054,.155,.005],[1.24,.03,.153,.004],
    [1.183,.001,.155,.001]
  ];
  const xyz:number[]=[],tri:number[]=[],uv:number[]=[];
  for(const [i,[y,w,z,curve]] of profile.entries()){
    for(let j=0;j<=8;j++){
      const f=j/4-1;
      const dimple=knot && i===5?.0021*Math.exp(-f*f*19):0;
      xyz.push(f*w,y,z+curve*(1-f*f)-dimple);uv.push(j/8,y);
      if(i && j){
        const k=xyz.length/3-1;
        tri.push(k-10,k-1,k,k-10,k,k-9);
      }
    }
  }
  node.position.set(0,0,0);
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(tri);g.computeVertexNormals();
  node.geometry.dispose();node.geometry=g;
}