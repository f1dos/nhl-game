import * as THREE from "three";

// The largest row sum of A^T A bounds its largest eigenvalue, even with
// non-uniform scales and shear. For a rotation this gives 1, not sqrt(3).
function stretch(m: THREE.Matrix4) {
  const e=m.elements;
  const xy=Math.abs(e[0]*e[4]+e[1]*e[5]+e[2]*e[6]);
  const xz=Math.abs(e[0]*e[8]+e[1]*e[9]+e[2]*e[10]);
  const yz=Math.abs(e[4]*e[8]+e[5]*e[9]+e[6]*e[10]);
  return Math.sqrt(Math.max(
    e[0]**2+e[1]**2+e[2]**2+xy+xz,
    e[4]**2+e[5]**2+e[6]**2+xy+yz,
    e[8]**2+e[9]**2+e[10]**2+xz+yz));
}

type Reach = { joint:number; radius:number };
type Envelope = { bind:THREE.Matrix4; inverses:THREE.Matrix4[]; reach:Reach[] };
const partReach=new WeakMap<THREE.SkinnedMesh,Reach[]>();
const envelopes = new WeakMap<THREE.BufferGeometry, Envelope>();

// With normalized skin weights the final point is inside the convex hull
// of its joint transforms. Include every concurrent morph, including
// negative stick flex and the independent left/right fabric channels.
function envelope(mesh: THREE.SkinnedMesh) {
  const g=mesh.geometry, inverses=mesh.skeleton.boneInverses;
  const cached=envelopes.get(g);
  if(cached?.inverses===inverses && cached.bind.equals(mesh.bindMatrix))return cached.reach;
  const {position,skinWeight,skinIndex}=g.attributes;
  const radii=inverses.map(()=>-1);
  const local=inverses.map(inv=>new THREE.Matrix4().multiplyMatrices(inv,mesh.bindMatrix));
  const scales=local.map(stretch);
  const p=new THREE.Vector3(),v=new THREE.Vector3();
  const targets=g.morphAttributes.position??[];
  for(let i=0;i<position.count;i++){
    p.fromBufferAttribute(position,i);
    let extent=0;
    for(const attr of targets){
      v.fromBufferAttribute(attr,i);
      if(!g.morphTargetsRelative)v.sub(p);
      extent+=v.length();
    }
    for(let k=0;k<4;k++){
      if(!skinWeight.getComponent(i,k))continue;
      const j=skinIndex.getComponent(i,k);
      const distance=v.copy(p).applyMatrix4(local[j]).length()+extent*scales[j];
      radii[j]=Math.max(radii[j],distance);
    }
  }
  const reach=radii.map((radius,joint)=>({joint,radius})).filter(r=>r.radius>=0);
  envelopes.set(g,{bind:mesh.bindMatrix.clone(),inverses,reach});
  return reach;
}

type Part = {mesh:THREE.SkinnedMesh;reach:Reach[]};
type Group = {used:number[];parts:Part[];transforms:THREE.Matrix4[];scales:number[]};
function outsideEnvelope(weight:number){return Math.abs(weight)>1}

// Camera-independent bounds for all passes. Transparent surfaces keep
// Three's sort centre. Solid equipment follows the current pose so a
// swinging shaft does not keep its old location in the frustum.
export class SkinnedBounds {
  private groups=new Map<THREE.Skeleton,Group>();
  add(mesh:THREE.SkinnedMesh){
    const skeleton=mesh.skeleton;
    let group=this.groups.get(skeleton);
    if(!group){
      group={used:[],parts:[],transforms:skeleton.bones.map(()=>new THREE.Matrix4()),scales:[]};
      this.groups.set(skeleton,group);
    }
    const reach=envelope(mesh);
    partReach.set(mesh,reach);
    for(const {joint} of reach)if(!group.used.includes(joint))group.used.push(joint);
    group.parts.push({mesh,reach});
  }
  update(){
    for(const [skeleton,{used,parts,transforms,scales}] of this.groups){
      const inverse=parts[0].mesh.bindMatrixInverse;
      for(const j of used){
        scales[j]=stretch(transforms[j].multiplyMatrices(inverse,skeleton.bones[j].matrixWorld));
      }
      for(const {mesh,reach} of parts){
        mesh.frustumCulled=mesh.bindMatrixInverse.equals(inverse) && reach.length>0 &&
          !mesh.morphTargetInfluences?.some(outsideEnvelope);
        if(!mesh.frustumCulled)continue;
        // A first draw of a line used to skin every vertex on the CPU
        // just to choose a centre. Joint bounds already include every
        // bind offset and morph, so use their box for solid materials.
        if(!Array.isArray(mesh.material) && !mesh.material.transparent){
          const c=(mesh.boundingSphere??=new THREE.Sphere()).center;
          if(reach.length===1){
            c.setFromMatrixPosition(transforms[reach[0].joint]);
          }else{
            let l=Infinity,b=Infinity,n=Infinity,r=-Infinity,t=-Infinity,f=-Infinity;
            for(const {joint,radius} of reach){
              const e=transforms[joint].elements,h=scales[joint]*radius;
              l=Math.min(l,e[12]-h);r=Math.max(r,e[12]+h);
              b=Math.min(b,e[13]-h);t=Math.max(t,e[13]+h);
              n=Math.min(n,e[14]-h);f=Math.max(f,e[14]+h);
            }
            c.set(.5*(l+r),.5*(b+t),.5*(n+f));
          }
        }else if(!mesh.boundingSphere)mesh.computeBoundingSphere();
        const sphere=mesh.boundingSphere!, c=sphere.center;
        let size=0;
        for(const {joint,radius} of reach){
          const e=transforms[joint].elements;
          const d=Math.sqrt((e[12]-c.x)**2+(e[13]-c.y)**2+(e[14]-c.z)**2);
          size=Math.max(size,d+scales[joint]*radius);
        }
        // Padding for vertex shader displacement (sweater, chin strap, etc).
        sphere.radius=size+(mesh.morphTargetInfluences?.length ? .11 : .01);
      }
    }
  }
}

// The horizontal mirror sees seated players from below. The solid portion
// of the dasher, unlike the glass, is a guaranteed occluder. Test the live
// pose rather than a fixed seat height so a raised glove is still reflected.
// A partly open gate exempts only objects whose rays could pass through it.
export class BenchRail {
  private parts=new WeakMap<THREE.Object3D,THREE.Mesh[]>();
  private sphere=new THREE.Sphere();
  private slope=0;
  private length=0;
  private enabled=false;
  private openings:number[]=[];
  private eyeX=0;
  private eyeZ=0;

  begin(camera:THREE.Camera,doors:readonly THREE.Object3D[]){
    const {x,y,z}=camera.position;
    this.enabled=z>-12 && y>.1 && Math.abs(x)<22;
    this.eyeX=x;this.eyeZ=z;
    this.openings.length=0;
    for(const door of doors)if(Math.abs(door.rotation.y)>.0001)
      this.openings.push(door.position.x+.675);
    // 1.08 m opaque rail, leaving 8 cm of margin for the edge and filtering.
    this.slope=(y+.024+1)/(z+13.27);
    this.length=Math.hypot(1,this.slope);
  }
  private hidden(x:number,y:number,z:number,r:number){
    if(Math.abs(x)+r>=22 || z+r>=-13.27 ||
       y+this.slope*(z+13.27)+r*this.length>=1)return false;
    if(this.openings.length){
      // Project the sphere on the rail, enlarging it for grazing angles,
      // the board depth, and the difference between front and back faces.
      const dz=this.eyeZ-z;
      const slope=(x-this.eyeX)/dz;
      const hit=this.eyeX+slope*(this.eyeZ+13.2);
      const width=1.03+.24*Math.abs(slope)+r*(1+Math.abs(slope))*dz/(dz-r);
      for(const gap of this.openings)if(Math.abs(hit-gap)<width)return false;
    }
    return true;
  }
  private blocked(mesh:THREE.Mesh){
    if(mesh instanceof THREE.SkinnedMesh){
      const reach=partReach.get(mesh);
      if(!reach || !reach.length || mesh.bindMode!==THREE.AttachedBindMode ||
        mesh.morphTargetInfluences?.some(outsideEnvelope))return false;
      const margin=mesh.morphTargetInfluences?.length?.13:.04;
      for(const {joint,radius} of reach){
        const world=mesh.skeleton.bones[joint].matrixWorld, e=world.elements;
        if(!this.hidden(e[12],e[13],e[14],radius*stretch(world)+margin))return false;
      }
      return true;
    }
    const g=mesh.geometry;
    if(!g.boundingSphere)g.computeBoundingSphere();
    const ball=this.sphere.copy(g.boundingSphere!).applyMatrix4(mesh.matrixWorld);
    const c=ball.center;
    return this.hidden(c.x,c.y,c.z,ball.radius+.12);
  }
  mask(root:THREE.Object3D,masked:THREE.Object3D[]){
    if(!this.enabled || !root.visible)return;
    let list=this.parts.get(root);
    if(!list){
      list=[];
      root.traverse(obj=>{
        if(obj instanceof THREE.Mesh && !(obj instanceof THREE.InstancedMesh) && !obj.children.length)list!.push(obj);
      });
      this.parts.set(root,list);
    }
    for(const obj of list){
      if(!obj.visible || !obj.parent || obj.castShadow || !obj.frustumCulled || !this.blocked(obj))continue;
      obj.visible=false;
      masked.push(obj);
    }
  }
}
