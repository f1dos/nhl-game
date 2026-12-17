import * as THREE from "three";
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Close-up fittings are in the same bind space as the face. The LOD and
// shared vertex buffer keep all the hardware to one near-camera draw.
let fittings:{geometry:THREE.BufferGeometry;material:THREE.MeshStandardMaterial;users:number}|undefined;
function build(){
  const parts:THREE.BufferGeometry[]=[];
  function part(g:THREE.BufferGeometry,hex:number){
    const c=new THREE.Color(hex),tint=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<tint.length;i+=3)c.toArray(tint,i);
    g.deleteAttribute('uv');
    g.setAttribute('color',new THREE.BufferAttribute(tint,3));
    parts.push(g);
  }
  const rubber=0x1e2026, grey=0x747c82, pearl=0xd7dce2,fastener=0xa9b6c1;
  for(const s of [-1,1]){
    const x=(d:number)=>-.0388+s*d;
    const stud=(w:number,y:number,z:number,r:number,deep:number,col:number)=>{
      const geo=new THREE.CylinderGeometry(r*.94,r,deep,12).rotateZ(-s*Math.PI/2);
      part(geo.translate(x(w),y,z),col);
    };
    // Hinged size adjustment, recessed track and slotted screws.
    const inset=(w:number,y:number,z:number,dy:number,dz:number,hex:number)=>{
      part(new THREE.BoxGeometry(.004,dy,dz).rotateY(-s*.22).rotateX(-.11).translate(x(w),y,z),hex);
    };
    inset(.107,1.719,.244,.017,.041,rubber);
    inset(.109,1.719,.244,.013,.037,grey);
    inset(.111,1.718,.245,.008,.025,rubber);
    for(let i=0;i<4;i++)inset(.113+(i-1)*.0011,1.718,.239+.005*i,.006,.0016,fastener);
    // visor bracket and steel washers
    part(new THREE.BoxGeometry(.009,.017,.041).rotateX(-.055).translate(x(.106),1.724,.312),rubber);
    part(new THREE.BoxGeometry(.003,.012,.038).rotateX(-.055).translate(x(.1105),1.724,.313),grey);
    for(const z of [.301,.324]){
      stud(.1124,1.724,z,.0068,.0022,0x353942);
      stud(.1139,1.724,z,.005,.0028,fastener);
      stud(.1153,1.724,z,.002,.0012,0x222326);
    }
    // Raised rim of the ear opening, moulded strap slider and rivet.
    const arc:THREE.Vector3[]=[];
    for(let i=0;i<17;i++){
      const a=i/16*Math.PI*1.72-.93;
      arc.push(new THREE.Vector3(x(.102),1.681+.029*Math.sin(a),.279+.026*Math.cos(a)));
    }
    part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arc),18,.0024,6,false),grey);
    part(new THREE.BoxGeometry(.005,.024,.017).rotateX(-.32).translate(x(.101),1.657,.303),grey);
    part(new THREE.BoxGeometry(.004,.019,.012).rotateX(-.32).translate(x(.104),1.657,.303),rubber);
    stud(.105,1.668,.303,.005,.005,pearl);
    stud(.108,1.668,.303,.0028,.001,grey);
    for(const [w,y,z] of [[.099,1.727,.226],[.104,1.745,.254]]){
      stud(w,y,z,.0058,.004,0x38393d);
      stud(w+.0025,y,z,.0042,.0027,fastener);
      stud(w+.004,y,z,.0019,.0006,rubber);
    }
  }
  const geometry=mergeGeometries(parts);
  for(const g of parts)g.dispose();
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.37,metalness:.31});
  return {geometry,material,users:0};
}
export function attachHelmetFittings(parent:THREE.Object3D){
  const pool=fittings??=build();
  ++pool.users;
  const lod=new THREE.LOD();
  const mesh=new THREE.Mesh(pool.geometry,pool.material);
  mesh.userData.shared=true;mesh.receiveShadow=true;
  const centre=new THREE.Vector3(-.0388,1.698,.28);
  mesh.position.copy(centre).negate();lod.position.copy(centre);
  lod.addLevel(mesh,0);lod.addLevel(new THREE.Group(),5.8,.13);
  lod.name="Visor fittings";lod.layers.set(1);mesh.layers.set(1);
  parent.add(lod);
  return ()=>{
    lod.removeFromParent();
    if(--pool.users===0){
      pool.geometry.dispose();pool.material.dispose();fittings=undefined;
    }
  };
}
