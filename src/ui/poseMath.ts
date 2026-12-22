import * as THREE from "three";

// The IK solvers repeatedly request world space up the same chain, changing
// just one or two joints in between. Three calls updateMatrix even for a
// clean ancestor. Keep its dirty-flag and traversal semantics, but avoid
// composing and multiplying the same transform again. Rig nodes use TRS
// exclusively; never install on scene, camera, or manually driven meshes.
export function cachePoseTransforms(root:THREE.Object3D,joints:Iterable<THREE.Object3D>){
  const chain=new Set<THREE.Object3D>();
  for(const joint of joints){
    // Leave the root untouched. Its normal world traversal forces even
    // fixed attachments (e.g. the face) to follow a previously solved bone.
    for(let node:THREE.Object3D|null=joint;node && node!==root && !chain.has(node);node=node.parent){
      chain.add(node);
    }
  }
  for(const node of chain){
    if(!node.matrixAutoUpdate || node.updateMatrix!==THREE.Object3D.prototype.updateMatrix)continue;
    const pos=new THREE.Vector3(),rot=new THREE.Quaternion(),scale=new THREE.Vector3();
    const parentWorld=new THREE.Matrix4();
    let valid=false;
    node.updateMatrix=function(){
      if(this.pivot || !this.matrixAutoUpdate || !this.matrixWorldAutoUpdate){
        valid=false;
        THREE.Object3D.prototype.updateMatrix.call(this);
        return;
      }
      const parent=this.parent?.matrixWorld;
      if(!valid || !pos.equals(this.position) || !rot.equals(this.quaternion) || !scale.equals(this.scale)){
        pos.copy(this.position);
        rot.copy(this.quaternion);
        scale.copy(this.scale);
        this.matrix.compose(pos,rot,scale);
        this.matrixWorldNeedsUpdate=true;
      }
      // A parent may have moved during a query on another branch.
      if(parent && (!valid || !parentWorld.equals(parent))){
        parentWorld.copy(parent);
        this.matrixWorldNeedsUpdate=true;
      }
      valid=!!parent;
    };
  }
}

// During a two-link solve both the target and the joints are expressed in
// model space. Walking TRS directly avoids visiting the arena hierarchy and
// inverting its world matrix every time an elbow or ankle changes.
export function jointOrigin(model:THREE.Object3D,bone:THREE.Object3D,out=new THREE.Vector3()){
  out.set(0,0,0);
  for(let n:THREE.Object3D|null=bone;n && n!==model;n=n.parent){
    if(!n.matrixAutoUpdate)out.applyMatrix4(n.matrix);
    else if(n.pivot){n.updateMatrix();out.applyMatrix4(n.matrix);}
    else out.multiply(n.scale).applyQuaternion(n.quaternion).add(n.position);
  }
  return out;
}

// Inverse of the TRS walk above. Only the two-link arm solver calls this,
// on descendants of the model. Reuse its target through the short chain.
const jointInverse=new THREE.Quaternion();
const pivotInverse=new THREE.Matrix4();
export function jointLocal(model:THREE.Object3D,node:THREE.Object3D,point:THREE.Vector3):THREE.Vector3{
  if(node===model)return point;
  if(node.parent)jointLocal(model,node.parent,point);
  if(!node.matrixAutoUpdate || node.pivot){
    if(node.matrixAutoUpdate)node.updateMatrix();
    return point.applyMatrix4(pivotInverse.copy(node.matrix).invert());
  }
  return point.sub(node.position).applyQuaternion(jointInverse.copy(node.quaternion).invert()).divide(node.scale);
}

// A runner, boot or goalie pad has hundreds of static local samples. Keep
// exact coordinates and their original order (including both rail ends).
// Skip a block only when its entire box lies above an existing contact.
type Block={start:number;end:number;lo:THREE.Vector3;hi:THREE.Vector3};
const boxes=new WeakMap<readonly THREE.Vector3[],Block[]>();
function contactBoxes(points:readonly THREE.Vector3[]){
  const blocks:Block[]=[];
  for(let start=0;start<points.length;start+=48){
    const end=Math.min(start+48,points.length);
    const lo=points[start].clone(),hi=lo.clone();
    for(let i=start+1;i<end;i++){
      lo.min(points[i]);
      hi.max(points[i]);
    }
    blocks.push({start,end,lo,hi});
  }
  boxes.set(points,blocks);
  return blocks;
}

// The footprint is the weighted mean of samples within 14 mm of the lowest
// point. The bounds and every matrix here are affine, so test height first
// and transform only contributing samples. Preserve the original point order.
export function runnerCentre(points:readonly THREE.Vector3[],matrix:THREE.Matrix4,lowest:number,out:THREE.Vector3){
  const e=matrix.elements,x=e[1],y=e[5],z=e[9],offset=e[13];
  let total=0,sx=0,sy=0,sz=0;
  for(const b of boxes.get(points)??contactBoxes(points)){
    const low=x*(x<0?b.hi.x:b.lo.x)+y*(y<0?b.hi.y:b.lo.y)+z*(z<0?b.hi.z:b.lo.z)+offset;
    if(low>lowest+.014)continue;
    for(let i=b.start;i<b.end;i++){
      const p=points[i],h=x*p.x+y*p.y+z*p.z+offset;
      const weight=1-(h-lowest)/.014;
      if(weight<=0)continue;
      sx+=(e[0]*p.x+e[4]*p.y+e[8]*p.z+e[12])*weight;
      sy+=h*weight;
      sz+=(e[2]*p.x+e[6]*p.y+e[10]*p.z+e[14])*weight;
      total+=weight;
    }
  }
  if(!total)return false;
  out.set(sx,sy,sz).divideScalar(total);
  return true;
}

export function lowestContact(points:readonly THREE.Vector3[],matrix:THREE.Matrix4){
  const e=matrix.elements,x=e[1],y=e[5],z=e[9],offset=e[13];
  let lowest=Infinity;
  for(const b of boxes.get(points)??contactBoxes(points)){
    const low=x*(x<0?b.hi.x:b.lo.x)+y*(y<0?b.hi.y:b.lo.y)+z*(z<0?b.hi.z:b.lo.z)+offset;
    if(low>=lowest)continue;
    for(let i=b.start;i<b.end;i++){
      const p=points[i];
      lowest=Math.min(lowest,x*p.x+y*p.y+z*p.z+offset);
    }
  }
  return lowest;
}

// Imported skeletal clips, arm IK and skinned rendering all use quaternions.
// Avoid running three inverse trig functions on every intermediate rotation.
// If a consumer ever reads bone.rotation restore Three's normal live Euler
// object permanently (including updates to a retained Euler reference).
export function deferBoneEuler(joints:Iterable<THREE.Object3D>){
  for(const node of joints){
    if(!(node instanceof THREE.Bone))continue;
    const desc=Object.getOwnPropertyDescriptor(node,"rotation");
    if(!desc?.configurable || !desc.value)continue;
    const q=node.quaternion, sync=q._onChangeCallback;
    q._onChange(ignoreJointEuler);
    Object.defineProperty(node,"rotation",{
      configurable:true,enumerable:desc.enumerable,
      get(){
        Object.defineProperty(node,"rotation",desc);
        q._onChange(sync);
        sync.call(q);
        return desc.value;
      }
    });
  }
}
function ignoreJointEuler(){}
