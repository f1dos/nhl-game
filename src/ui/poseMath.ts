import * as THREE from "three";

// Grip, puck and leg solvers frequently convert several points in the same
// model frame. Share the inverse, but always let Three update the hierarchy.
// The matrix comparison also covers reparenting and reflected left-hand rigs.
export function cacheModelQueries(root:THREE.Object3D,model:THREE.Object3D){
  const inverse=new THREE.Matrix4(),saved=new THREE.Matrix4();
  model.worldToLocal=function(point){
    this.updateWorldMatrix(true,false);
    if(!saved.equals(this.matrixWorld)){
      saved.copy(this.matrixWorld);
      inverse.copy(saved).invert();
    }
    return point.applyMatrix4(inverse);
  };
  // The actual arena root is fixed. A read inside the IK solver can reuse
  // the last root transform until translation, yaw or scale changes. Keep
  // updateMatrixWorld() unmodified: rendering must still visit attachments.
  const update=root.updateWorldMatrix;
  const last=new THREE.Matrix4(),stage=new THREE.Matrix4();
  const offset=new THREE.Vector3(),turn=new THREE.Quaternion(),scale=new THREE.Vector3();
  let valid=false;
  root.updateWorldMatrix=function(parents,children,force){
    const world=this.parent;
    if(force||children||!parents||!this.matrixAutoUpdate||!this.matrixWorldAutoUpdate||
       this.pivot||!world||world.parent||world.matrixWorldAutoUpdate||world.matrixAutoUpdate){
      valid=false;
      return update.call(this,parents,children,force);
    }
    if(valid&&!this.matrixWorldNeedsUpdate&&offset.equals(this.position)&&turn.equals(this.quaternion)&&
       scale.equals(this.scale)&&last.equals(this.matrixWorld)&&stage.equals(world.matrixWorld))return;
    update.call(this,parents,children,force);
    offset.copy(this.position);
    turn.copy(this.quaternion);
    scale.copy(this.scale);
    last.copy(this.matrixWorld);
    stage.copy(world.matrixWorld);
    valid=true;
  };
}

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
  // Children in a solved chain only need a parent revision. Retain the
  // full matrix comparison at the boundary, where an arena or imported
  // transform can change without running a cached joint's update.
  const versions=new Map<THREE.Object3D,{value:number}>();
  for(const node of chain)if(node.matrixAutoUpdate &&
    node.updateMatrix===THREE.Object3D.prototype.updateMatrix)versions.set(node,{value:0});
  for(const node of chain){
    if(!node.matrixAutoUpdate || node.updateMatrix!==THREE.Object3D.prototype.updateMatrix)continue;
    const pos=new THREE.Vector3(),rot=new THREE.Quaternion(),scale=new THREE.Vector3();
    const parentWorld=new THREE.Matrix4();
    const version=versions.get(node)!;
    const upstream=node.parent;
    const tick=upstream&&versions.get(upstream);
    let at=-1;
    let valid=false;
    node.updateMatrix=function(){
      if(this.pivot || !this.matrixAutoUpdate || !this.matrixWorldAutoUpdate){
        valid=false;
        version.value++;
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
      if(tick && this.parent===upstream && upstream!.matrixAutoUpdate && upstream!.matrixWorldAutoUpdate){
        if(!valid || at!==tick.value)this.matrixWorldNeedsUpdate=true;
        at=tick.value;
      }else if(parent && (!valid || at!==-1 || !parentWorld.equals(parent))){
        at=-1;
        parentWorld.copy(parent);
        this.matrixWorldNeedsUpdate=true;
      }
      if(this.matrixWorldNeedsUpdate)version.value++;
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

// Body pads and skates are exported in triangle order. Spatial tiles
// give much tighter rejection bounds than consecutive source vertices.
// Keep runnerCentre on the original sequence for bit-identical accumulation.
type Footprint={xyz:Float64Array;boxes:Block[];last:number};
const soles=new WeakMap<readonly THREE.Vector3[],Footprint>();
function footprint(points:readonly THREE.Vector3[]){
  const xyz=new Float64Array(points.length*3);
  const a=points.slice(),boxes:Block[]=[];
  const split=(start:number,end:number)=>{
    const lo=a[start].clone(),hi=lo.clone();
    for(let i=start+1;i<end;i++){lo.min(a[i]);hi.max(a[i])}
    if(end-start<=28){
      boxes.push({start:start*3,end:end*3,lo,hi});
      for(let i=start;i<end;i++)a[i].toArray(xyz,3*i);
      return;
    }
    const dx=hi.x-lo.x,dy=hi.y-lo.y,dz=hi.z-lo.z;
    const axis=dy>dx&&dy>dz?'y':dx>dz?'x':'z';
    const sorted=a.slice(start,end).sort((l,r)=>l[axis]-r[axis]);
    for(let i=0;i<sorted.length;i++)a[start+i]=sorted[i];
    const mid=(start+end)>>>1;
    split(start,mid);split(mid,end);
  };
  split(0,a.length);
  const data={xyz,boxes,last:0};
  soles.set(points,data);
  return data;
}

export function lowestContact(points:readonly THREE.Vector3[],matrix:THREE.Matrix4){
  const e=matrix.elements,x=e[1],y=e[5],z=e[9],offset=e[13];
  if(points.length>=112){
    const support=soles.get(points)??footprint(points);
    const a=support.xyz,previous=support.last;
    let lowest=x*a[previous]+y*a[previous+1]+z*a[previous+2]+offset;
    for(const b of support.boxes){
      const low=x*(x<0?b.hi.x:b.lo.x)+y*(y<0?b.hi.y:b.lo.y)+z*(z<0?b.hi.z:b.lo.z)+offset;
      if(low>=lowest)continue;
      for(let i=b.start;i<b.end;i+=3){
        const h=x*a[i]+y*a[i+1]+z*a[i+2]+offset;
        if(h<lowest){lowest=h;support.last=i}
      }
    }
    return lowest;
  }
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

// A GLTF skater has many material primitives attached at the same model
// origin. Three normally recomposes, multiplies and inverts the same affine
// transform for every primitive. Share only identical identity-local leaves.
export function shareSkinFrame(root:THREE.Object3D){
  const local=new THREE.Matrix4(),world=new THREE.Matrix4(),inverse=new THREE.Matrix4();
  const standard=THREE.SkinnedMesh.prototype.updateMatrixWorld;
  root.traverse(obj=>{
    if(!(obj instanceof THREE.SkinnedMesh) || obj.updateMatrixWorld!==standard)return;
    obj.updateMatrixWorld=function(force){
      const p=this.parent, t=this.position, q=this.quaternion, s=this.scale;
      if(!p || this.children.length || this.pivot || this.bindMode!==THREE.AttachedBindMode ||
         !this.matrixWorldAutoUpdate || !this.matrixAutoUpdate ||
         t.x || t.y || t.z || q.x || q.y || q.z || q.w!==1 ||
         s.x!==1 || s.y!==1 || s.z!==1)return standard.call(this,force);
      if(!world.equals(p.matrixWorld)){
        world.copy(p.matrixWorld);
        inverse.copy(world).invert();
      }
      if(!this.matrix.equals(local))this.matrix.identity();
      this.matrixWorld.copy(world);
      this.matrixWorldNeedsUpdate=false;
      this.bindMatrixInverse.copy(inverse);
    };
  });
}

// A frame has one final pose, but the palette batch, mirror, shadow and
// camera can each ask the same Skeleton for bone matrices. Only share the
// result between begin() and end(), after all IK and contact corrections.
export function shareFramePalettes(roots: THREE.Object3D[]) {
  const originals=new Map<THREE.Skeleton, THREE.Skeleton["update"]>();
  let ticket=0, drawing=false;
  for(const root of roots)root.traverse(part=>{
    if(!(part instanceof THREE.SkinnedMesh))return;
    const skin=part.skeleton;
    if(originals.has(skin))return;
    const update=skin.update;
    originals.set(skin,update);
    let submitted=-1;
    let buffer=skin.boneMatrices;
    skin.update=function(){
      // Three can allocate a padded texture buffer after the first update.
      if(drawing && submitted===ticket && buffer===this.boneMatrices)return;
      update.call(this);
      buffer=this.boneMatrices;
      submitted=drawing?ticket:-1;
    };
  });
  return {
    begin(){ ticket++;drawing=true },
    end(){drawing=false},
    dispose(){
      drawing=false;
      for(const [skin,update] of originals)skin.update=update;
      originals.clear();
    }
  };
}

/** Only entire hidden actors are dormant. A visible actor may have hidden
 * bone chains, so never use traverseVisible here. The next visible frame
 * must incorporate parent motion during a line change or a camera cut. */
export function updateArenaTransforms(scene:THREE.Scene,actors:ReadonlySet<THREE.Object3D>){
  if(scene.matrixAutoUpdate || scene.matrixWorldAutoUpdate || scene.matrixWorldNeedsUpdate){
    scene.updateMatrixWorld();
    return;
  }
  for(const node of scene.children){
    if(!node.visible && actors.has(node)){
      node.matrixWorldNeedsUpdate=true;
      continue;
    }
    node.updateMatrixWorld();
  }
}

// Three recursively projects even bones that have no renderable descendants,
// once per camera and again for shadows. Matrices and skinning still use
// the full hierarchy. Suppress only plain transform branches during drawing.
// Adding a glove, a staff prop or an accessory invalidates its branch cache.
export function transformBranches(actors:ReadonlySet<THREE.Object3D>){
  let dirty=true;
  const watched=new Set<THREE.Object3D>(),branches:THREE.Object3D[]=[],hidden:THREE.Object3D[]=[];
  const invalidate=()=>{dirty=true};
  function clear(){
    for(const node of watched){
      node.removeEventListener("childadded",invalidate);
      node.removeEventListener("childremoved",invalidate);
    }
    watched.clear();branches.length=0;
  }
  function visit(node:THREE.Object3D):boolean{
    watched.add(node);
    node.addEventListener("childadded",invalidate);
    node.addEventListener("childremoved",invalidate);
    const start=branches.length;
    let plain=node instanceof THREE.Bone || node.constructor===THREE.Object3D;
    for(const child of node.children)if(!visit(child))plain=false;
    if(plain && !actors.has(node)){
      branches.length=start;
      if(node instanceof THREE.Bone && node.children.length)branches.push(node);
    }
    return plain;
  }
  function release(){
    for(const node of hidden)node.visible=true;
    hidden.length=0;
  }
  return {
    begin(){
      if(dirty){clear();for(const root of actors)visit(root);dirty=false}
      for(const node of branches)if(node.visible){node.visible=false;hidden.push(node)}
    },
    end:release,dispose(){release();clear()}
  };
}
