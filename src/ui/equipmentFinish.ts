import * as THREE from "three";
import {picture} from "./contentLibrary";

type Surface="interlock"|"shell"|"complexion"|"keeper";
export type FinishMaps=Partial<Record<Surface,THREE.Texture>>;

// One set per arena (including officials and both benches), not per material.
// These are packed *linear data*, so no sRGB transform or texture flipping.
export class EquipmentFinish {
  private maps:FinishMaps={};
  readonly byClub=new Map<string,Promise<FinishMaps>>();
  private disposed=false;
  forGoalie(code?:string){
    if(!code||!/^[A-Z0-9]{2,4}$/.test(code))return this.ready;
    let result=this.byClub.get(code);
    if(!result){
      result=Promise.all([this.ready,picture("Gear","keeper/"+code+".png")]).then(([common,image])=>{
        if(!image||this.disposed)return common;
        const keeper=new THREE.Texture(image);
        keeper.name="Airbrush / "+code;
        keeper.flipY=false;
        keeper.needsUpdate=true;
        return {...common,keeper};
      });
      this.byClub.set(code,result);
    }
    return result;
  }
  readonly ready=Promise.all((["interlock","shell","complexion"] as const).map(async name=>{
    const image=await picture("Gear",name+".png");
    if(!image || this.disposed)return;
    const texture=new THREE.Texture(image);
    texture.name="Material / "+name;
    texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
    texture.flipY=false;
    texture.needsUpdate=true;
    this.maps[name]=texture;
  })).then(()=>this.maps);
  dispose() {
    this.disposed=true;
    for(const tex of Object.values(this.maps))tex.dispose();
    for(const entry of this.byClub.values())void entry.then(m=>m.keeper?.dispose());
    this.byClub.clear();
    this.maps={};
  }
}

type Shader=Parameters<THREE.MeshStandardMaterial["onBeforeCompile"]>[0];
// Use the actual view-space derivative of the relief after skinning. The
// lighting stays attached to bent fabric, moving jaw and rotating gloves.
function surface(shader:Shader,map:THREE.Texture,name:string,field:string,amplitude:string){
  shader.uniforms[name]={value:map};
  shader.fragmentShader="uniform sampler2D "+name+";\n"+shader.fragmentShader
    .replace("#include <normal_fragment_maps>",`
      #include <normal_fragment_maps>
      float topography=(${field})*(${amplitude});
      vec3 dp1=dFdx(-vViewPosition), dp2=dFdy(-vViewPosition);
      vec3 du=cross(dp2,normal),dv=cross(normal,dp1);
      float volume=dot(dp1,du);
      vec3 tilt=du*dFdx(topography)+dv*dFdy(topography);
      normal=normalize(normal-sign(volume)*tilt/max(abs(volume),1e-8));
    `);
}
export function knitSurface(shader:Shader,tex:THREE.Texture) {
  shader.fragmentShader=shader.fragmentShader
    .replace("if(knitFinish>0.){",`
      vec3 loops=texture2D(interlockMap,vec2(patternPoint.x+.54*patternPoint.z,patternPoint.y)/.96).rgb-.502;
      float textile=0.;
      if(knitFinish>0.){`)
    .replace("float loop=cos(yarn.x+.48*sin(yarn.y))*cos(yarn.y);","float loop=loops.r*3.;")
    .replace("float meshZone=taper*bodyPanel*smoothstep(-.012,.013,gusset);",`
      float meshZone=taper*bodyPanel*smoothstep(-.012,.013,gusset);
      float shoulders=smoothstep(1.37,1.42,patternPoint.y);
      textile=loops.r+loops.g*max(meshZone,.56*shoulders)+.24*loops.b;
      dye*=1.+.45*textile-.044*meshZone;
    `);
  surface(shader,tex,"interlockMap","textile",".00084");
}
export function hardSurface(shader:Shader,tex:THREE.Texture) {
  shader.fragmentShader=shader.fragmentShader
    .replace("#include <roughnessmap_fragment>",`
      #include <roughnessmap_fragment>
      float quarterBoot=1.-step(.1,abs(gearMap.w-2.));
      vec2 hardChart=vec2(bindPoint.z+bindPoint.x*.88,bindPoint.y-.38*bindPoint.x);
      vec3 finishLayer=texture2D(equipmentMap,hardChart*3.1).rgb-.502;
      float padded=max(gloveLeather,step(7.7,gearMap.w));
      float laminate=finishLayer.r*padded+.68*finishLayer.g*quarterBoot;
      diffuseColor.rgb*=1.+.84*laminate+shellSurface.x*finishLayer.b*.75;
      // Dual club-colour piping at the heel and brushed carbon quarter.
      float angleLine=gearMap.z+.28*gearMap.y;
      float ribbon=1.-smoothstep(.004,.006+fwidth(angleLine),abs(angleLine-.155));
      float heel=1.-smoothstep(-.036,.075,gearMap.y);
      diffuseColor.rgb=mix(diffuseColor.rgb,padTrim,.76*quarterBoot*ribbon*heel);
    `).replace("if(abs(gearMap.w-7.)<.1)roughnessFactor=.227;",`
      if(abs(gearMap.w-7.)<.1)roughnessFactor=.227;
      roughnessFactor=clamp(roughnessFactor-.33*laminate+.42*finishLayer.b*shellSurface.x,.17,1.);
    `);
  surface(shader,tex,"equipmentMap","laminate+.25*shellSurface.x*finishLayer.b",".00047");
}
export function complexion(shader:Shader,tex:THREE.Texture){
  // Use undeformed coordinates, not atlas coordinates. Detail stays at
  // the same scale when changing between the atlas and a close portrait.
  shader.fragmentShader=shader.fragmentShader.replace("#include <roughnessmap_fragment>",`
    #include <roughnessmap_fragment>
    vec2 poreUV=vec2(faceBind.x+.48*faceBind.z,faceBind.y-.15*faceBind.z);
    vec3 dermis=texture2D(poreMap,poreUV*6.2).rgb-.51;
    float skinMask=1.-smoothstep(.48,.84,skinGloss);
    float beardZone=1.-smoothstep(1.611,1.654,faceBind.y);
    float textureSkin=skinMask*(dermis.x+.46*beardZone*dermis.z);
    diffuseColor.rgb*=1.+skinMask*dermis.y*vec3(.39,-.06,-.10)+textureSkin*.32;
  `).replace("roughnessFactor=mix(.69,.20,max(0.,skinGloss));",`
    roughnessFactor=clamp(mix(.64,.20,max(0.,skinGloss))+.48*textureSkin,.18,.83);
  `);
  surface(shader,tex,"poreMap","textureSkin",".00019");
}

