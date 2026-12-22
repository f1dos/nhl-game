import {BufferAttribute,BufferGeometry,SkinnedMesh,type Object3D} from "three";
import {MeshoptSimplifier as simplify} from "meshoptimizer";

// Only the triangle list changes. All attributes, skin weights, bone indices,
// cloth deformation, maps, contact samples and animation rates are shared.
// Build once per GLTF template, never in the render loop.
const kits=new WeakMap<BufferGeometry,BufferGeometry>();
export async function prepareKit(root:Object3D){
  if(!simplify.supported)return;
  await simplify.ready;
  root.traverse(mesh=>{
    if(!(mesh instanceof SkinnedMesh))return;
    const g:BufferGeometry=mesh.geometry;
    const p=g.attributes.position, idx=g.index;
    if(!idx || idx.count<6000 || g.groups.length || kits.has(g) || !p || p.itemSize!==3)return;
    const pos=new Float32Array(p.count*3);
    const normals=new Float32Array(pos.length);
    const n=g.attributes.normal;
    for(let i=0;i<p.count;i++){
      pos[3*i]=p.getX(i); pos[3*i+1]=p.getY(i); pos[3*i+2]=p.getZ(i);
      if(n){
        normals[3*i]=n.getX(i); normals[3*i+1]=n.getY(i); normals[3*i+2]=n.getZ(i);
      }
    }
    // Preserve seams between panels and hard surface edges. With a 0.005 m
    // bind-space error and a 70 px/m cutoff the deviation is subpixel.
    const [indices]=simplify.simplifyWithAttributes(new Uint32Array(idx.array),pos,3,
      normals,3,[.004,.004,.004],null,3*Math.floor(idx.count*.23/3),.005,["ErrorAbsolute"]);
    if(indices.length>=idx.count*.94)return;
    const far=new BufferGeometry();
    // Sleeve cuts, crest UVs and torso weights are attached when the
    // lineup is dressed, after the template was prepared.
    far.attributes=g.attributes;
    far.setIndex(new BufferAttribute(p.count<65536?new Uint16Array(indices):indices,1));
    far.boundingBox=g.boundingBox; far.boundingSphere=g.boundingSphere;
    kits.set(g,far);
    g.addEventListener("dispose",()=>{kits.delete(g);far.dispose()});
  });
}

export class ProjectedKit {
  private parts:{mesh:SkinnedMesh;full:BufferGeometry;wide:BufferGeometry}[]=[];
  private distant=false;
  bind(root:Object3D){
    root.traverse(mesh=>{
      if(!(mesh instanceof SkinnedMesh))return;
      const wide=kits.get(mesh.geometry);
      if(!wide)return;
      // Dressing creates morph targets from custom attributes after preparing
      // the alternate index buffer. Preserve all cloth and pad deltas.
      wide.morphAttributes=mesh.geometry.morphAttributes;
      wide.morphTargetsRelative=mesh.geometry.morphTargetsRelative;
      this.parts.push({mesh,full:mesh.geometry,wide});
    });
  }
  update(pixelsPerMetre:number){
    const distant=pixelsPerMetre<(this.distant?70:60);
    if(this.distant===distant)return;
    this.distant=distant;
    for(const part of this.parts)part.mesh.geometry=distant?part.wide:part.full;
  }
}