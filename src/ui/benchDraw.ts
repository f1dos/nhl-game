import * as THREE from "three";

// The bench is animated every frame. Batch only identical opaque parts without
// private maps or shadow casters. Supported morphs and tape travel in a
// per-draw texture in exactly the same order as the bones. Each instance retains its
// own bone palette, handedness, team colour, per-eye visibility and world pose.
type Part=THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
type Entry={part:Part; root:THREE.Object3D};
type Draw={group:THREE.InstancedMesh; palette?:THREE.DataTexture};
type Batch={parts:Entry[]; positive:Draw; negative?:Draw; geometry:THREE.BufferGeometry};

function makeDraw(scene:THREE.Scene,parts:Entry[],flip:boolean):Draw{
  const {part}=parts[0],source=part.material;
  const mat=source.clone();
  mat.onBeforeCompile=source.onBeforeCompile;
  const skin=part instanceof THREE.SkinnedMesh;
  const group=new THREE.InstancedMesh(part.geometry,mat,parts.length);
  group.name="Bench • "+(mat.name||part.name);
  group.frustumCulled=false;
  group.matrixAutoUpdate=false;
  group.receiveShadow=part.receiveShadow;
  group.layers.mask=part.layers.mask;
  group.matrixWorldAutoUpdate=false;
  if(flip)group.matrixWorld.makeScale(-1,1,1);
  group.count=0;
  group.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(group);
  if(!skin){
    mat.color.set(0xffffff);
    group.setColorAt(0,source.color);
    return {group};
  }
  // One RGBA32F row per rig. The inverse bind matrix occupies column 0..3.
  const tape=!!source.userData.seatTape;
  if(part.morphTargetInfluences?.length){
    // Three allocates the texture for the current count on the first write.
    group.count=parts.length;
    group.setMorphAt(0,part);
    group.count=0;
  }
  const width=4*(1+part.skeleton.bones.length)+Number(tape);
  const palette=new THREE.DataTexture(new Float32Array(width*4*parts.length),width,parts.length,THREE.RGBAFormat,THREE.FloatType);
  mat.customProgramCacheKey=()=>"bench-bones/"+source.customProgramCacheKey();
  mat.onBeforeCompile=(shader,renderer)=>{
    source.onBeforeCompile(shader,renderer);
    if(tape){
      shader.vertexShader="flat varying float seatWax;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
        #include <begin_vertex>
        seatWax=texelFetch(seatBones,ivec2(${width-1},gl_InstanceID),0).x;
      `);
      shader.fragmentShader=shader.fragmentShader.replace("uniform float tapeShade;","flat varying float seatWax;").replace(/\btapeShade\b/g,"seatWax");
    }
    shader.uniforms.seatBones={value:palette};
    shader.uniforms.bindMatrix={value:part.bindMatrix};
    shader.vertexShader=shader.vertexShader.replace("#include <skinning_pars_vertex>",`
      #define USE_SKINNING
      attribute vec4 skinIndex;
      attribute vec4 skinWeight;
      uniform highp sampler2D seatBones;
      uniform mat4 bindMatrix;
      mat4 seatMatrix(int x){
        int y=gl_InstanceID;
        return mat4(texelFetch(seatBones,ivec2(x,y),0),texelFetch(seatBones,ivec2(x+1,y),0),
                    texelFetch(seatBones,ivec2(x+2,y),0),texelFetch(seatBones,ivec2(x+3,y),0));
      }
      #define bindMatrixInverse seatMatrix(0)
      mat4 getBoneMatrix(const in float i){return seatMatrix(4+int(i)*4);}
    `);
  };
  return {group,palette};
}

export class BenchDraw {
  private batches:Batch[]=[];
  private hidden:Part[]=[];
  private flip=new THREE.Matrix4().makeScale(-1,1,1);
  private local=new THREE.Matrix4();

  constructor(scene:THREE.Scene,roots:THREE.Object3D[]){
    const groups=new Map<string,Entry[]>();
    for(const root of roots)root.traverse(obj=>{
      if(!(obj instanceof THREE.Mesh) || obj.children.length || obj.castShadow ||
          !(obj.material instanceof THREE.MeshStandardMaterial) || obj.material.transparent ||
          !obj.visible || obj instanceof THREE.InstancedMesh)return;
      const mat=obj.material,name=mat.name;
      const skin=obj instanceof THREE.SkinnedMesh;
      let key:string;
      if(obj.geometry.morphAttributes.position?.length && !(skin && (name==="skater Sock" || name==="skater Composite shaft")))return;
      if(skin && name==="skater Blade tape" && mat.userData.seatTape){
        key="tape:"+obj.geometry.uuid;
      }else if(skin && /^skater (Jersey|Trim|Knit collar|Wrist gusset|Sock|Composite shaft)$/.test(name)){
        key="skin:"+mat.uuid;
      }else if(!skin && /^Game staff Bench \| (wool|trousers|worsted lapel|collar|hands|teal|earpiece)$/.test(name)){
        key="staff:"+obj.geometry.uuid+":"+name;
      }else if(!skin && obj.name.startsWith("Floating glove cuff")){
        // makeCuff uses a fixed profile and paints the two team colours per vertex.
        if(!obj.geometry.userData.cuffKey) return;
        key="cuff:"+obj.geometry.userData.cuffKey;
      }else return;
      key+=":"+obj.layers.mask+":"+obj.receiveShadow;
      const list=groups.get(key)??[];
      list.push({part:obj,root});
      groups.set(key,list);
    });
    for(const parts of groups.values()){
      if(parts.length<3)continue;
      const first=parts[0].part;
      if(first instanceof THREE.SkinnedMesh && !parts.every(({part})=>part instanceof THREE.SkinnedMesh &&
        first.geometry===part.geometry && first.bindMatrix.equals(part.bindMatrix) &&
        first.skeleton.bones.length===part.skeleton.bones.length))continue;
      const positive=makeDraw(scene,parts,false);
      const negative=first.material.name.startsWith("Game staff")?undefined:makeDraw(scene,parts,true);
      this.batches.push({parts,positive,negative,geometry:first.geometry});
    }
  }

  prepare(view:THREE.Frustum,camera:THREE.Camera){
    this.restore();
    for(const {parts,positive,negative,geometry} of this.batches){
      positive.group.count=0;
      if(negative)negative.group.count=0;
      for(const {part,root} of parts){
        if(!root.visible || !part.visible || !part.material.visible || !part.layers.test(camera.layers) ||
           part.castShadow || (part instanceof THREE.SkinnedMesh && part.geometry.attributes!==geometry.attributes))continue;
        let parent=part.parent;
        while(parent && parent!==root && parent.visible)parent=parent.parent;
        if(parent!==root || (part.frustumCulled && !view.intersectsObject(part)))continue;
        const world=part.matrixWorld,flip=world.determinant()<0;
        const draw=flip?negative:positive;
        if(!draw)continue;
        const {group,palette}=draw;
        // ProjectedKit swaps only the index buffer. Keep the chosen topology
        // and leave any mismatched close skater on the normal draw path.
        if(palette && group.geometry!==part.geometry){
          if(group.count)continue;
          group.geometry=part.geometry;
        }
        const i=group.count++;
        group.setMatrixAt(i,flip?this.local.multiplyMatrices(this.flip,world):world);
        if(palette && part instanceof THREE.SkinnedMesh){
          const offset=i*palette.image.width*4;
          const values=palette.image.data as Float32Array;
          part.skeleton.update();
          part.bindMatrixInverse.toArray(values,offset);
          values.set(part.skeleton.boneMatrices!.subarray(0,part.skeleton.bones.length*16),offset+16);
          if(group.morphTexture)group.setMorphAt(i,part);
          if(part.material.userData.seatTape)values[offset+palette.image.width*4-4]=part.material.userData.seatTape.value;
        }else group.setColorAt(i,part.material.color);
        part.visible=false;
        this.hidden.push(part);
      }
      this.finish(positive);
      if(negative)this.finish(negative);
    }
  }
  private finish({group,palette}:Draw){
    group.visible=group.count>0;
    if(!group.visible)return;
    group.instanceMatrix.needsUpdate=true;
    if(group.instanceColor)group.instanceColor.needsUpdate=true;
    if(palette)palette.needsUpdate=true;
    if(group.morphTexture)group.morphTexture.needsUpdate=true;
  }
  restore(){
    for(const part of this.hidden)part.visible=true;
    this.hidden.length=0;
  }
  dispose(){
    this.restore();
    for(const batch of this.batches)for(const draw of [batch.positive,batch.negative]){
      if(!draw)continue;
      draw.group.removeFromParent();
      draw.group.dispose();
      (draw.group.material as THREE.Material).dispose();
      draw.palette?.dispose();
    }
    this.batches.length=0;
  }
}
