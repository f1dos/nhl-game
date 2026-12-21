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
type Group = {parts:Part[];transforms:THREE.Matrix4[];scales:number[]};
function outsideEnvelope(weight:number){return Math.abs(weight)>1}

// Camera-independent bounds for all passes. Keep Three's original centre
// for depth sorting. A long stick must not keep every jersey in view.
export class SkinnedBounds {
  private groups=new Map<THREE.Skeleton,Group>();
  add(mesh:THREE.SkinnedMesh){
    const skeleton=mesh.skeleton;
    let group=this.groups.get(skeleton);
    if(!group){
      group={parts:[],transforms:skeleton.bones.map(()=>new THREE.Matrix4()),scales:[]};
      this.groups.set(skeleton,group);
    }
    group.parts.push({mesh,reach:envelope(mesh)});
  }
  update(){
    for(const [skeleton,{parts,transforms,scales}] of this.groups){
      const inverse=parts[0].mesh.bindMatrixInverse;
      for(let j=0;j<transforms.length;j++){
        scales[j]=stretch(transforms[j].multiplyMatrices(inverse,skeleton.bones[j].matrixWorld));
      }
      for(const {mesh,reach} of parts){
        mesh.frustumCulled=mesh.bindMatrixInverse.equals(inverse) && reach.length>0 &&
          !mesh.morphTargetInfluences?.some(outsideEnvelope);
        if(!mesh.frustumCulled)continue;
        if(!mesh.boundingSphere)mesh.computeBoundingSphere();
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
