import type {Material} from "three";

const fitted=new WeakSet<Material>();
/**
 * Most vertices on the hard shell, boot, facemask and blade follow one
 * joint. Three's default shader reads four matrices even for zero weights.
 * Keep the original accumulation order for both position and normals,
 * including non-contiguous weights on sleeve and cloth seams.
 */
export function skipEmptyBones(material:Material){
  if(fitted.has(material))return;
  fitted.add(material);
  const key=material.customProgramCacheKey(),apply=material.onBeforeCompile;
  material.customProgramCacheKey=()=>"joint-fetch/"+key;
  material.onBeforeCompile=function(shader,renderer){
    apply.call(this,shader,renderer);
    shader.vertexShader=shader.vertexShader.replace("#include <skinbase_vertex>",`
      #ifdef USE_SKINNING
        mat4 boneMatX=getBoneMatrix(skinIndex.x);
        mat4 boneMatY=mat4(0.),boneMatZ=mat4(0.),boneMatW=mat4(0.);
        if(skinWeight.y!=0.)boneMatY=getBoneMatrix(skinIndex.y);
        if(skinWeight.z!=0.)boneMatZ=getBoneMatrix(skinIndex.z);
        if(skinWeight.w!=0.)boneMatW=getBoneMatrix(skinIndex.w);
      #endif
    `);
  };
}
