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
