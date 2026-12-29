import {outfits,kitUniforms,type RosterInk} from "./kitInstances";
import * as THREE from "three";

// Each skater used to submit its own black radial alpha stamp. All stamps
// share the exact same texture, depth state and order. Black over black
// commutes, so the stamps can share one draw, including in the mirror.
export function collectContactShadows(scene:THREE.Scene,roots:THREE.Object3D[]){
  const stamps:THREE.Mesh[]=[];
  for(const root of roots){
    const part=root.children.find(p=>p.name==="Ice • contact");
    if(!(part instanceof THREE.Mesh)||!part.visible)continue;
    if(stamps.length&&(part.material!==stamps[0].material||part.geometry!==stamps[0].geometry))continue;
    stamps.push(part);
    part.visible=false;
  }
  if(!stamps.length)return;
  const original=stamps[0];
  const mesh=new THREE.InstancedMesh(original.geometry,original.material,stamps.length);
  mesh.name="Ice • contact batch";
  mesh.renderOrder=original.renderOrder;
  mesh.layers.mask=original.layers.mask;
  mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.matrixAutoUpdate=false;
  mesh.count=0;
  scene.add(mesh);
  return {
    update(){
      mesh.count=0;
      for(const part of stamps){
        if(part.parent?.visible)mesh.setMatrixAt(mesh.count++,part.matrixWorld);
      }
      mesh.instanceMatrix.needsUpdate=true;
    },
    dispose(){
      mesh.removeFromParent();
      mesh.dispose();
      for(const part of stamps)part.visible=true;
    }
  }
}

// The bench and both lines animate every frame. Batch identical opaque parts
// with no private maps. Supported morphs and tape travel in a
// per-draw texture in exactly the same order as the bones. Each instance retains its
// own bone palette, handedness, team colour, per-eye visibility and world pose.
type Part=THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
type Entry={part:Part; root:THREE.Object3D};
type Draw={personal?:ReturnType<typeof kitUniforms>;group:THREE.InstancedMesh; palette?:THREE.DataTexture; bones?:{value:THREE.DataTexture}; frame:number; order:Part[]; changed:boolean};
type Batch={parts:Entry[]; positive:Draw; negative?:Draw; geometry:THREE.BufferGeometry;onIce:boolean};

function makeDraw(scene:THREE.Scene,parts:Entry[],flip:boolean,onIce:boolean,atlas?:RosterInk):Draw{
  const {part}=parts[0],source=part.material;
  const mat=source.clone();
  mat.onBeforeCompile=source.onBeforeCompile;
  const skin=part instanceof THREE.SkinnedMesh;
  const group=new THREE.InstancedMesh(part.geometry,mat,parts.length);
  group.name=(onIce?"Ice • ":"Bench • ")+(mat.name||part.name);
  const draw:Draw={group,frame:-1,order:[],changed:true};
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
    return draw;
  }
  // One RGBA32F row per rig. The inverse bind matrix occupies column 0..3.
  const own=outfits.get(source);
  const personal=own&&atlas?kitUniforms(own,atlas,Math.ceil(parts.length/4)*4):undefined;
  if(personal){draw.personal=personal;group.renderOrder=part.renderOrder}
  const tape=!!source.userData.seatTape;
  if(part.morphTargetInfluences?.length){
    // Three allocates the texture for the current count on the first write.
    group.count=parts.length;
    group.setMorphAt(0,part);
    group.count=0;
  }
  const width=4*(1+part.skeleton.bones.length)+Number(tape);
  const bind=part.bindMatrix;
  const palette=new THREE.DataTexture(new Float32Array(width*4*parts.length),width,parts.length,THREE.RGBAFormat,THREE.FloatType);
  const bones=draw.bones={value:palette};
  mat.customProgramCacheKey=()=>"bench-bones/"+(personal?.key??"")+"/"+source.customProgramCacheKey();
  mat.onBeforeCompile=(shader,renderer)=>{
    source.onBeforeCompile(shader,renderer);
    personal?.install(shader);
    if(tape){
      shader.vertexShader="flat varying float seatWax;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
        #include <begin_vertex>
        seatWax=texelFetch(seatBones,ivec2(${width-1},gl_InstanceID),0).x;
      `);
      shader.fragmentShader=shader.fragmentShader.replace("uniform float tapeShade;","flat varying float seatWax;").replace(/\btapeShade\b/g,"seatWax");
    }
    bindBones(shader);
  };
  // The key light uses the same pose texture, handedness and morph targets
  // as the camera. The unmodified Three depth shader otherwise draws the
  // entire line in its bind pose.
  if(onIce){
    const depth=group.customDepthMaterial=new THREE.MeshDepthMaterial();
    depth.onBeforeCompile=shader=>bindBones(shader);
    depth.customProgramCacheKey=()=>"ice-palette-depth";
  }
  function bindBones(shader:THREE.WebGLProgramParametersWithUniforms){
    shader.uniforms.seatBones=bones;
    shader.uniforms.bindMatrix={value:bind};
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
  draw.palette=palette;
  return draw;
}

export class BenchDraw {
  private batches:Batch[]=[];
  private hidden:Part[]=[];
  // Collar, cuffs, jersey, socks and shaft may all use the same pose.
  // Match by actual skeletons in visible draw order, not team or player ID.
  private poses=new Map<THREE.Skeleton,Draw>();
  private flip=new THREE.Matrix4().makeScale(-1,1,1);
  private local=new THREE.Matrix4();

  constructor(scene:THREE.Scene,roots:THREE.Object3D[],onIce=false,private atlas?:RosterInk){
    const groups=new Map<string,Entry[]>();
    for(const root of roots)root.traverse(obj=>{
      if(!(obj instanceof THREE.Mesh) || obj.children.length || (obj.castShadow&&!onIce) ||
          !(obj.material instanceof THREE.MeshStandardMaterial) || obj.material.transparent ||
          !obj.visible || obj instanceof THREE.InstancedMesh)return;
      const mat=obj.material,name=mat.name;
      const skin=obj instanceof THREE.SkinnedMesh;
      let key:string;
      const outfit=atlas&&skin?outfits.get(mat):undefined;
      if(!outfit && obj.geometry.morphAttributes.position?.length && !(skin && (name==="skater Sock" || name==="skater Composite shaft")))return;
      if(outfit)key="print:"+name+":"+outfit.key;
      else if(skin && name==="skater Blade tape" && mat.userData.seatTape){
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
      const positive=makeDraw(scene,parts,false,onIce,atlas);
      const negative=first.material.name.startsWith("Game staff")?undefined:makeDraw(scene,parts,true,onIce,atlas);
      this.batches.push({parts,positive,negative,geometry:first.geometry,onIce});
    }
  }

  prepare(view:THREE.Frustum,camera:THREE.Camera,frame=NaN,shadowPass=false){
    this.restore();
    this.poses.clear();
    for(const {parts,positive,negative,geometry,onIce} of this.batches){
      positive.group.count=0;
      if(negative)negative.group.count=0;
      positive.changed=false;
      if(negative)negative.changed=false;
      for(const {part,root} of parts){
        if(!root.visible || !part.visible || !part.material.visible || !part.layers.test(camera.layers) ||
           (!onIce && part.castShadow) || (part instanceof THREE.SkinnedMesh && part.geometry.attributes!==geometry.attributes))continue;
        let parent=part.parent;
        while(parent && parent!==root && parent.visible)parent=parent.parent;
        if(parent!==root || (!(part.castShadow&&shadowPass) && part.frustumCulled && !view.intersectsObject(part)))continue;
        const world=part.matrixWorld,flip=world.determinantAffine()<0;
        const draw=flip?negative:positive;
        if(!draw)continue;
        const {group,palette}=draw;
        if(group.count===0){
          group.castShadow=part.castShadow;
          group.receiveShadow=part.receiveShadow;
        }else if(group.castShadow!==part.castShadow || group.receiveShadow!==part.receiveShadow)continue;
        // ProjectedKit swaps only the index buffer. Keep the chosen topology
        // and leave any mismatched close skater on the normal draw path.
        if(palette && group.geometry!==part.geometry){
          if(group.count)continue;
          group.geometry=part.geometry;
        }
        if(draw.personal && this.atlas!.layer(outfits.get(part.material)!.ink.value)<0)continue;
        const i=group.count++;
        part.visible=false;
        this.hidden.push(part);
        // The reflection pass has often already copied this exact row.
        // Only reuse rows actually written this frame and in this slot.
        if(draw.frame===frame && draw.order[i]===part)continue;
        draw.changed=true;
        draw.order[i]=part;
        draw.personal?.update(i,part.material);
        group.setMatrixAt(i,flip?this.local.multiplyMatrices(this.flip,world):world);
        if(palette && part instanceof THREE.SkinnedMesh){
          if(group.morphTexture)group.setMorphAt(i,part);
        }else group.setColorAt(i,part.material.color);
      }
      this.finish(positive,frame);
      if(negative)this.finish(negative,frame);
    }
  }
  private finish(draw:Draw,frame:number){
    const {group,palette}=draw;
    draw.order.length=group.count;
    draw.frame=frame;
    group.visible=group.count>0;
    if(!group.visible)return;
    const first=draw.order[0];
    const borrowed=draw.bones && draw.bones.value!==palette;
    if(palette && draw.bones && first instanceof THREE.SkinnedMesh && !first.material.userData.seatTape){
      const previous=this.poses.get(first.skeleton);
      let same=!!previous && previous.group.count===group.count;
      if(previous && same){
        for(let i=0;i<group.count;i++){
          const a=draw.order[i],b=previous.order[i];
          if(!(a instanceof THREE.SkinnedMesh) || !(b instanceof THREE.SkinnedMesh) || a.skeleton!==b.skeleton || !a.bindMatrixInverse.equals(b.bindMatrixInverse)){
            same=false;
            break;
          }
        }
      }
      if(previous && same)draw.bones.value=previous.palette!;
      else{
        this.poses.set(first.skeleton,draw);
        draw.bones.value=palette;
      }
    }
    // Resolve matching skeleton rows BEFORE copying the pose. If two
    // views diverge, rebuild a previously borrowed palette even when this
    // draw's own order did not change.
    if(palette && draw.bones?.value===palette && (draw.changed || borrowed)){
      const values=palette.image.data as Float32Array;
      const stride=palette.image.width*4;
      for(let i=0;i<group.count;i++){
        const part=draw.order[i];
        if(!(part instanceof THREE.SkinnedMesh))continue;
        const offset=i*stride;
        part.skeleton.update();
        part.bindMatrixInverse.toArray(values,offset);
        const bones=part.skeleton.boneMatrices!;
        const used=part.skeleton.bones.length*16;
        values.set(bones.length===used?bones:bones.subarray(0,used),offset+16);
        const tape=part.material.userData.seatTape;
        if(tape)values[offset+stride-4]=tape.value;
      }
      palette.needsUpdate=true;
    }
    if(!draw.changed)return;
    group.instanceMatrix.needsUpdate=true;
    if(group.instanceColor)group.instanceColor.needsUpdate=true;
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
      draw.group.customDepthMaterial?.dispose();
      draw.palette?.dispose();
    }
    this.poses.clear();
    this.batches.length=0;
  }
}
