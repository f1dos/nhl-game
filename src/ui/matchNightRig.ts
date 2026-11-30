import clubCrests from "../assets/scoreboard-crests.json";
import {WRIST_LOAD,WRIST_RELEASE,WRIST_END} from "../engine/wristShot";
import faceData from "../assets/match-night/player-faces.json";
import { stableHash } from "../engine/potential";
import benchMotion from "../assets/match-night/bench-motion.json";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import {
  HockeyRig,
  RigFactory,
  type RigActionKind,
  type RigIdentity,
  type RigInput,
  type RigState,
  type TeamKit,
} from "./hockeyRig";
import type { RigLike } from "./skinnedRig";

const urls = {
  skater: new URL("../assets/match-night/skater.glb", import.meta.url).href,
  goalie: new URL("../assets/match-night/goalie.glb", import.meta.url).href,
  official: new URL("../assets/match-night/official.glb", import.meta.url).href,
  coach: new URL("../assets/match-night/coach.glb", import.meta.url).href,
};
type Role = keyof typeof urls;
/** Dye the continuous panels in bind space so a colour boundary can cross a
 * triangle. The original interlock normal map keeps its own fabric UVs. */
function markSweaterPanels(mesh:THREE.SkinnedMesh){
  const geometry=mesh.geometry;
  if(geometry.hasAttribute("torsoWeight"))return;
  const {skinIndex,skinWeight}=geometry.attributes;
  const torso=mesh.skeleton.bones.map(b=>/^(Spine|Pelvis|Chest)$/.test(b.userData.name??b.name));
  const weights=new Float32Array(skinIndex.count);
  for(let i=0;i<weights.length;i++){
    for(let j=0;j<4;j++){
      if(torso[skinIndex.getComponent(i,j)])weights[i]+=skinWeight.getComponent(i,j);
    }
  }
  geometry.setAttribute("torsoWeight",new THREE.BufferAttribute(weights,1));
}
function jerseyPanels(material:THREE.MeshStandardMaterial,kit:TeamKit,finish:{value:number},crest?:THREE.Texture) {
  material.color.set(0xffffff);
  material.roughness=.94;
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{
      knitFinish:finish,
      clubBody:{value:new THREE.Color(kit.jersey)},
      clubEdge:{value:new THREE.Color(kit.trim)},
      clubYoke:{value:new THREE.Color(kit.pants)},
    });
    shader.vertexShader="attribute float torsoWeight; varying float bodyPanel; varying vec3 patternPoint;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\npatternPoint=position; bodyPanel=torsoWeight;");
    shader.fragmentShader="varying float bodyPanel; varying vec3 patternPoint;uniform vec3 clubBody,clubEdge,clubYoke;\n"+shader.fragmentShader.replace("#include <color_fragment>",`
      #include <color_fragment>
      float lateral=abs(patternPoint.x);
      float hem=patternPoint.y-.82;
      float sleeve=1.-smoothstep(.12,.76,bodyPanel);
      float band=mix(hem,patternPoint.y-1.04,sleeve);
      vec3 dye=mix(clubBody,clubYoke,smoothstep(1.465,1.469,patternPoint.y+.24*lateral));
      float edge=smoothstep(.033,.037,band)*(1.-smoothstep(.133,.137,band));
      float inset=smoothstep(.051,.055,band)*(1.-smoothstep(.108,.112,band));
      dye=mix(dye,clubEdge,edge);
      dye=mix(dye,mix(vec3(.87),clubYoke,.16),inset);
      diffuseColor.rgb*=dye;
    `);
    shader.fragmentShader="uniform float knitFinish;\n"+shader.fragmentShader.replace("diffuseColor.rgb*=dye;",`
      if(knitFinish>0.){
        vec2 cloth=vec2(patternPoint.x+patternPoint.z*.54,patternPoint.y);
        // Raglan seam arcs from the neck to the armpit over the shoulder panel.
        float raglan=patternPoint.y+.48*abs(patternPoint.x+.03)-1.505;
        float seam=1.-smoothstep(.0025,.008,abs(raglan));
        float hemStitch=1.-smoothstep(.0015,.004,abs(band-.045));
        float stitch=.5+.5*cos(500.*cloth.x);
        float knit=cos(cloth.x*820.)*cos(cloth.y*610.)*(1.-smoothstep(.18,1.6,length(fwidth(cloth))*145.));
        float fold=sin(46.*cloth.y+3.*sin(13.*cloth.x)+cloth.x*19.);
        float belly=1.-smoothstep(.85,1.31,patternPoint.y);
        dye*=1.+knitFinish*(.095*knit+.12*fold*(.24+.76*belly));
        dye=mix(dye,mix(clubEdge,vec3(.65),.16),knitFinish*(seam*(.48+.28*stitch)+hemStitch*.36));
      }
      diffuseColor.rgb*=dye;`);
    if(crest){
      shader.uniforms.clubCrest={value:crest};
      shader.vertexShader="varying float frontPanel;\n"+shader.vertexShader.replace("patternPoint=position;","patternPoint=position;frontPanel=normal.z;");
      shader.fragmentShader="uniform sampler2D clubCrest; varying float frontPanel;\n"+shader.fragmentShader.replace("diffuseColor.rgb*=dye;",`
        diffuseColor.rgb*=dye;
        vec2 crestUV=vec2(.5+(patternPoint.x+.03)/.29,.5+(patternPoint.y-1.31)/.29);
        if(bodyPanel>.5 && patternPoint.z>.16 && all(greaterThan(crestUV,vec2(0.))) && all(lessThan(crestUV,vec2(1.)))){
          vec4 badge=texture2D(clubCrest,crestUV);
          diffuseColor.rgb=mix(diffuseColor.rgb,badge.rgb,badge.a*.97);
        }`);
    }
  };
}
function uniformTexture(kit: TeamKit, kind: string) {
  const size = 256,
    rgba = new Uint8Array(size * 4);
  const body = new THREE.Color(kit.jersey),
    trim = new THREE.Color(kit.trim);
  const dark = new THREE.Color(kit.pants).lerp(
    new THREE.Color("#132334"),
    0.45,
  );
  const chalk = new THREE.Color("#e8ece9");
  for (let row = 0; row < size; row++) {
    // glTF converts the Blender vertical fabric coordinate to top-down UVs.
    const h = 1 - row / (size - 1);
    const color =
      kind === "Official stripes"
        ? Math.floor(h * 28) % 2
          ? dark
          : chalk
        : kind === "Sock"
          ? h < 0.08 || (h > 0.32 && h < 0.35)
            ? dark
            : h > 0.18 && h < 0.31
              ? body
              : h > 0.15 && h < 0.18
                ? trim
                : chalk
          : h > 0.79 || h < 0.04
            ? dark
            : h < 0.077 || (h > 0.128 && h < 0.14)
              ? trim
              : body;
    rgba.set([color.r * 255, color.g * 255, color.b * 255, 255], row * 4);
  }
  const texture = new THREE.DataTexture(rgba, 1, size);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
const shotClips: Partial<Record<RigActionKind, string>> = {
  wrist: "Wrist",
  shot: "Wrist",
  snap: "Wrist",
  slap: "One-timer",
  pass: "Wrist",
  check: "Shoulder pressure",
  checked: "Brace",
  fall: "Brace",
  block: "Brace",
  celebrate: "Celebrate",
  draw: "Draw",
  "tie-up": "Contest",
  receive: "Contest",
  poke: "Contest",
  deke: "Contest",
  protest: "Rise at goal",
  "stick-tap": "Draw",
};

// Each vertex is a weighted average of points transformed by its joints.
// Bound those points in joint space once per shared geometry; their union
// bounds every subsequent pose, including procedural IK and one-shot clips.
type JointEnvelope = { bind: THREE.Matrix4; inverses: THREE.Matrix4[]; radii: number[] };
const envelopes = new WeakMap<THREE.BufferGeometry, JointEnvelope>();
const soleContacts=new WeakMap<THREE.BufferGeometry,Map<number,THREE.Vector3[]>>();
// Bone world matrices are affine. Ice contact needs just the vertical coordinate.
function lowestContact(points: readonly THREE.Vector3[], matrix: THREE.Matrix4) {
  const e=matrix.elements;
  let lowest=Infinity;
  for (const p of points) lowest=Math.min(lowest,e[1]*p.x+e[5]*p.y+e[9]*p.z+e[13]);
  return lowest;
}
type BladeProfile={ forehand:number; sections:THREE.Vector3[][]; sole:THREE.Vector3[] };
const bladeProfiles=new WeakMap<THREE.BufferGeometry,BladeProfile>();
function bladeProfile(mesh:THREE.SkinnedMesh,heel:number,toe:number,joint:number){
  const geo=mesh.geometry,cached=bladeProfiles.get(geo);
  if(cached)return cached;
  const p=geo.attributes.position;
  const vertices=Array.from({length:p.count},(_,i)=>new THREE.Vector3().fromBufferAttribute(p,i));
  const shape=vertices.filter(v=>v.x>.70 && v.y<.13);
  const toBone=mesh.skeleton.boneInverses[joint].clone().multiply(mesh.bindMatrix);
  const axis=vertices[toe].clone().sub(vertices[heel]);
  const span=axis.length();axis.normalize();
  const sections=Array.from({length:45},(_,i)=>{
    const cut=vertices[heel].dot(axis)+span*(.12+.02*i),edges:THREE.Vector3[]=[];
    const index=geo.index!;
    for(let j=0;j<index.count;j+=3){
      const tri=[0,1,2].map(k=>vertices[index.getX(j+k)]);
      if(tri.some(v=>v.x<.70 || v.y>.13))continue;
      const hits:THREE.Vector3[]=[];
      for(let k=0;k<3;k++){
        const a=tri[k],b=tri[(k+1)%3],da=a.dot(axis)-cut,db=b.dot(axis)-cut;
        if((da<0)!==(db<0))hits.push(a.clone().lerp(b,da/(da-db)).applyMatrix4(toBone));
      }
      if(hits.length===2)edges.push(...hits);
    }
    return edges;
  });
  const supports=new Set<THREE.Vector3>();
  for(const x of [-1,-.5,0,.5,1])for(const z of [-1,-.5,0,.5,1]){
    const dir=new THREE.Vector3(x,-1,z);
    supports.add(shape.reduce((a,b)=>a.dot(dir)>b.dot(dir)?a:b));
  }
  // Record the playing face once in the authored pose. Re-evaluating it
  // against the skater's hips during a crossover switches sides mid-carry.
  const forehand=Math.sign(axis.x)||1; // The forehand pushes forward (+Z) in bind space.
  const result={forehand,sections,sole:[...supports].map(v=>v.clone().applyMatrix4(toBone))};
  bladeProfiles.set(geo,result);return result;
}
function jointRadii(mesh: THREE.SkinnedMesh) {
  const geometry = mesh.geometry, inverses = mesh.skeleton.boneInverses;
  const cached = envelopes.get(geometry);
  if (cached?.inverses === inverses && cached.bind.equals(mesh.bindMatrix)) return cached.radii;
  const {position, skinIndex, skinWeight} = geometry.attributes;
  const radii = inverses.map(() => -1);
  const point = new THREE.Vector3(), bound = new THREE.Vector3();
  for (let i=0; i<position.count; i++) {
    bound.fromBufferAttribute(position,i).applyMatrix4(mesh.bindMatrix);
    for (let k=0; k<4; k++) {
      if (skinWeight.getComponent(i,k) === 0) continue;
      const joint = skinIndex.getComponent(i,k);
      radii[joint] = Math.max(radii[joint],point.copy(bound).applyMatrix4(inverses[joint]).lengthSq());
    }
  }
  for (let i=0; i<radii.length; i++) if (radii[i]>=0) radii[i]=Math.sqrt(radii[i]);
  envelopes.set(geometry,{bind:mesh.bindMatrix.clone(),inverses,radii});
  return radii;
}

// Batch only parts authored with the same shading and motion. Do this on the
// template so all lineup slots and bench players reuse the packed buffers.
function batchMatchModel(model:GLTF,role:Role){
  const groups=new Map<THREE.Object3D,Map<string,THREE.Mesh[]>>();
  model.scene.traverse(node=>{
    if(!(node instanceof THREE.Mesh) || !node.parent || Array.isArray(node.material))return;
    const mat=node.material as THREE.MeshStandardMaterial;
    const cloth=node instanceof THREE.SkinnedMesh && mat.name.startsWith(role+" Cloth ");
    const rigid=role==="coach" && /^(Finger|Thumb|Palm|Pocket welt|Horn jacket button|Notched lapel|Trouser leg|Derby)/.test(node.name);
    if(!cloth && !rigid)return;
    let byMaterial=groups.get(node.parent);
    if(!byMaterial)groups.set(node.parent,byMaterial=new Map());
    const key=cloth ? "club cloth" : mat.uuid;
    let siblings=byMaterial.get(key);
    if(!siblings)byMaterial.set(key,siblings=[]);
    siblings.push(node);
  });
  for(const groupsByMaterial of groups.values())for(const parts of groupsByMaterial.values()){
    if(parts.length<2)continue;
    const first=parts[0], skin=first instanceof THREE.SkinnedMesh;
    if(skin && parts.some(p=>!(p instanceof THREE.SkinnedMesh) || p.skeleton!==first.skeleton ||
      !p.bindMatrix.equals(first.bindMatrix) || !p.matrix.equals(first.matrix)))continue;
    const geometries=parts.map(p=>skin ? p.geometry : p.geometry.clone().applyMatrix4(p.matrix));
    const merged=mergeGeometries(geometries);
    if(!merged)continue;
    first.geometry=merged;
    if(!skin){first.position.set(0,0,0);first.quaternion.identity();first.scale.setScalar(1);first.updateMatrix();}
    for(const p of parts.slice(1))p.removeFromParent();
  }
  return model;
}

export class MatchNightFactory {
  readonly knitFinish={value:0};
  private readonly drivers = new RigFactory();
  private readonly loader = new GLTFLoader();
  private readonly palettes = new Map<string, Map<THREE.Material, THREE.Material>>();
  whenLoaded(){return Promise.allSettled(this.models.values());}
  private readonly models = new Map<Role, Promise<GLTF>>();
  private readonly uniforms = new Map<string, THREE.Texture>();
  private faces?: THREE.Texture;
  private crests=new Map<string,THREE.Texture>();
  private disposed = false;
  private player(driver: HockeyRig, kit: TeamKit, role: Role) {
    let model = this.models.get(role);
    if (!model) {
      model = this.loader.loadAsync(urls[role]).then(g=>batchMatchModel(g,role));
      this.models.set(role, model);
    }
    const fabric = (kind: string) => {
      const key = [kit.jersey, kit.trim, kit.pants, kind].join("/");
      let tex = this.uniforms.get(key);
      if (!tex) {
        tex = uniformTexture(kit, kind);
        this.uniforms.set(key, tex);
      }
      return tex;
    };
    const key = [role, kit.abbr, kit.jersey, kit.trim, kit.pants, kit.socks, kit.helmet].join("/");
    let palette = this.palettes.get(key);
    if (!palette) this.palettes.set(key, palette = new Map());
    if (!this.faces && role!=="official") {
      this.faces=new THREE.TextureLoader().load(new URL("../assets/match-night/player-faces.webp",import.meta.url).href);
      this.faces.colorSpace=THREE.SRGBColorSpace;
      this.faces.flipY=false;
    }
    const mark=kit.abbr && clubCrests[kit.abbr as keyof typeof clubCrests];
    if(mark && !this.crests.has(mark)){
      const tex=new THREE.TextureLoader().load(mark);
      tex.colorSpace=THREE.SRGBColorSpace;
      this.crests.set(mark,tex);
    }
    return new MatchNightPlayer(driver, role, kit, model, fabric, palette,this.knitFinish,this.faces,mark ? this.crests.get(mark) : undefined);
  }
  skater(kit: TeamKit) {
    return this.player(this.drivers.skater(kit), kit, "skater");
  }
  goalie(kit: TeamKit) {
    return this.player(this.drivers.goalie(kit), kit, "goalie");
  }
  official(role: "referee" | "linesman") {
    const kit = {
      jersey: "#fff",
      trim: role === "referee" ? "#f70" : "#111",
      socks: "#111",
      pants: "#111",
      helmet: "#111",
    };
    return this.player(this.drivers.official(role), kit, "official");
  }
  coach(color: string, suit = "#1d2633") {
    return this.player(
      this.drivers.coach(color, suit),
      { jersey: suit, trim: color, socks: suit, pants: suit, helmet: suit },
      "coach",
    );
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.faces?.dispose();this.crests.forEach(t=>t.dispose());
    this.drivers.dispose();
    this.palettes.forEach(palette => palette.forEach(material => material.dispose()));
    this.uniforms.forEach((texture) => texture.dispose());
    for (const model of this.models.values())
      void model.then(
        (g) => {
          g.scene.traverse((obj) => {
            if (!(obj instanceof THREE.Mesh)) return;
            obj.geometry.dispose();
            for (const mat of ([] as THREE.Material[]).concat(obj.material))
              mat.dispose();
          });
        },
        () => {},
      );
  }
}

class MatchNightPlayer implements RigLike {
  readonly root: THREE.Group;
  private visual?: THREE.Object3D;
  private mixer?: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private skeletons = new Set<THREE.Skeleton>();
  private active?: THREE.AnimationAction;

  private bounds = new Map<THREE.Skeleton, {meshes: THREE.SkinnedMesh[]; radii: number[]}>();
  private jointMatrix = new THREE.Matrix4();
  private heel=0;
  private toe=0;
  private wristAge=WRIST_END;
  private wristAim=0;
  private bladeRoll=0;
  private bladeAnchors:{bone:THREE.Bone;local:THREE.Vector3;weight:number}[][]=[];
  private bladeSample=new THREE.Vector3();
  private bladeToe=new THREE.Vector3();
  private profile?:BladeProfile;
  private lipA=new THREE.Vector3();
  private lipB=new THREE.Vector3();
  private bones=new Map<string,THREE.Object3D>();
  private previousRotations=new Map<THREE.Object3D,THREE.Quaternion>();
  private rotationSlots=new Map<THREE.Object3D,THREE.Quaternion>();
  private saveRotation(bone:THREE.Object3D){
    if(this.previousRotations.has(bone))return;
    let slot=this.rotationSlots.get(bone);
    if(!slot){slot=new THREE.Quaternion();this.rotationSlots.set(bone,slot);}
    this.previousRotations.set(bone,slot.copy(bone.quaternion));
  }
  private pelvisRest?: THREE.Vector3;
  private edgeLean = 0;
  private previousSpeed = 0;
  private previousYaw = 0;
  private glide = 0;
  private gliding = false;
  private motionTime=0;
  private shieldLean=0;
  private challengeWeight=0;
  private challengeSide=0;
  private stickCycle=0;
  private setTimer=0;
  private setWeight=0;
  prepareForShot(){this.setTimer=.42}
  private saveSide=1;
  private saveHeight=0;
  private officialRelease=0;
  private palmSocket?:THREE.Vector3;
  private palmSurface:{mesh:THREE.SkinnedMesh;points:number[]}|undefined;
  private palmSample=new THREE.Vector3();
  private palmBasis?:THREE.Quaternion;
  private gripFold=0;
  private carryBlend=0;
  private upperGrip?:THREE.Vector3;
  private displayedPose=new Map<THREE.Object3D,THREE.Quaternion>();
  private filteredJoints:THREE.Object3D[]=[];
  private drawTime=0;
  private drawWinner=false;
  private drawDot=new THREE.Vector3();
  private drawYaw=0;
  private impact=0;
  private absorbingHit=false;
  private contactWeight=1;
  private wristCuff?: THREE.CylinderGeometry;
  private wristFabric?: THREE.MeshStandardMaterial;
  private overlay?: keyof typeof benchMotion;
  private overlayTime=0;
  private overlayWeight=1;
  private fadeRemaining=0;
  private overlayRotation=new THREE.Quaternion();
  private overlayNext=new THREE.Quaternion();
  signalLine(){this.startOverlay("lineCall")}
  private startOverlay(name:keyof typeof benchMotion,weight=1){
    this.overlay=name;
    this.overlayTime=0;
    this.overlayWeight=weight;
    this.fadeRemaining=0;
  }
  finishSave(direction?: {x:number;z:number}, height=this.saveHeight){
    if(!direction){
      this.startOverlay(height<.35?"coverLow":"cradle");
      return;
    }
    const lateral=direction.x*Math.cos(this.motion.yaw)-direction.z*Math.sin(this.motion.yaw);
    this.reboundAge=0;this.reboundSide=lateral;
    this.startOverlay(lateral>0?"pushLeft":"pushRight",.18+.82*Math.min(1,Math.abs(lateral)));
  }
  private updateOverlay(dt:number){
    if(!this.overlay)return;
    const clip=benchMotion[this.overlay];
    this.overlayTime+=dt;
    const frame=this.overlayTime*clip.fps;
    if(frame>=clip.frames-1){this.overlay=undefined;return}
    let weight=this.overlayWeight;
    if(this.fadeRemaining>0){
      this.fadeRemaining=Math.max(0,this.fadeRemaining-dt);
      weight*=this.fadeRemaining/.14;
      if(!this.fadeRemaining){this.overlay=undefined;return}
    }
    const index=Math.floor(frame)*4;
    for(const [name,keys] of Object.entries(clip.bones)){
      const bone=this.bones.get(name);
      if(!bone)continue;
      this.saveRotation(bone);
      this.overlayRotation.fromArray(keys,index).slerp(this.overlayNext.fromArray(keys,index+4),frame%1);
      this.overlayNext.identity().slerp(this.overlayRotation,weight);
      bone.quaternion.multiply(this.overlayNext);
    }
  }
  private impactSide=1;
  private identity?: RigIdentity;
  private faceMaterial?: THREE.Material;
  private jawAndBridge=new THREE.Vector2();
  private cheekColor=new THREE.Color();
  private faceProfile=new THREE.Vector4(0,0,1,1);
  private personalMaterials:THREE.Material[]=[];
  private jerseyInk:{value:THREE.Texture|null}={value:null};
  private inkMirror={value:1};
  private lettering?: THREE.MeshStandardMaterial;
  private letteringMap?: THREE.CanvasTexture;
  private catchTime=0;
  private catchSide=0;
  private backhandAge=1;
  turnBladeOver(){this.backhandAge=0;}
  private tieWeight=0;
  private tieSide=0;
  private maskLean=0;
  private postSeal=0;
  private refRetreat=0;
  private outletAge=1;
  private reboundAge=1;
  private reboundSide=0;
  private blockTime=0;
  private runners: {bone:THREE.Bone;points:THREE.Vector3[]}[]=[];
  private gripOffset?:THREE.Vector3;
  private gripRotation?:THREE.Quaternion;
  private shaftRest?:THREE.Vector3;
  private toeRest?:THREE.Vector3;
  private palmRest?:THREE.Quaternion;
  private gripBearing?:number;
  private gripTurnRate=0;
  private stridePhase=0;
  private shaftRoll?:number;
  private armRest=new Map<THREE.Object3D,THREE.Quaternion>();
  private shotTime = 0;
  private shotLength = .45;
  private shotTurn = 0;
  private passTime = 0;
  private passDirection = new THREE.Vector3();
  private busy = 0;
  private offset = 0;
  private released = false;
  constructor(
    private driver: HockeyRig,
    private role: Role,
    private kit: TeamKit,
    model: Promise<GLTF>,
    fabric: (kind: string) => THREE.Texture,
    palette: Map<THREE.Material, THREE.Material>,
    knitFinish:{value:number},
    faces?: THREE.Texture,
    crest?: THREE.Texture,
  ) {
    this.root = driver.root;
    void model
      .then((g) => {
        if (this.released) return;
        this.visual = clone(g.scene);
        this.visual.name = "Match Night " + role;

        this.visual.traverse((o) => {
          if(o instanceof THREE.Bone){
            // GLTFLoader sanitizes periods for its animation binding paths.
            this.bones.set(o.userData.name ?? o.name,o);
            this.bones.set(o.name.replace(/^(UpperArm|Forearm|Hand|Thigh|Shin|Foot)([LR])$/, "$1.$2"),o);
          }
          if (!(o instanceof THREE.Mesh)) return;
          // SkeletonUtils clones a skeleton per material primitive. Share the
          // bone texture only when the bind pose and every bone match.
          if (o instanceof THREE.SkinnedMesh) {
            const current = o.skeleton;
            const shared = [...this.skeletons].find(other =>
              current.boneInverses === other.boneInverses &&
              current.bones.length === other.bones.length &&
              current.bones.every((bone,i) => bone === other.bones[i]));
            if (shared) o.skeleton = shared;
            else {
              this.skeletons.add(current);
              // Reflection and depth passes use the same final bone matrices as the main camera.
              const update=current.update.bind(current);
              let uploadedPose=-1;
              current.update=()=>{
                if(this.renderPoseVersion!==0 && uploadedPose===this.renderPoseVersion)return;
                update();uploadedPose=this.renderPoseVersion;
              };
            }
          }
          if(role==="official" && o instanceof THREE.SkinnedMesh && !Array.isArray(o.material) && o.material.name==="official Equipment"){
            const hand=o.skeleton.bones.findIndex(b=>(b.userData.name??b.name).replace(".","")==="HandR");
            const joints=o.geometry.attributes.skinIndex;
            const points=[...new Set<number>(o.geometry.index?.array)].filter(i=>joints.getX(i)===hand);
            this.palmSurface={mesh:o,points};
          }
          if(o instanceof THREE.SkinnedMesh && !Array.isArray(o.material) && o.material.name.endsWith("Blade tape")){
            const pos=o.geometry.attributes.position;
            let best=Infinity;
            for(let i=0;i<pos.count;i++){
              const score=Math.abs(pos.getX(i)-.80)+Math.abs(pos.getY(i)-.025)*4;
              if(pos.getY(i)<.055 && pos.getX(i)>pos.getX(this.toe))this.toe=i;
              if(score<best){best=score;this.heel=i;}
            }
            const weights=o.geometry.attributes.skinWeight,indices=o.geometry.attributes.skinIndex;
            this.profile=bladeProfile(o,this.heel,this.toe,indices.getX(this.heel));
            this.bladeAnchors=[this.heel,this.toe].map(vertex=>{
              const anchors=[];
              for(let i=0;i<4;i++){
                const weight=weights.getComponent(vertex,i);
                if(weight===0)continue;
                const joint=indices.getComponent(vertex,i);
                anchors.push({weight,bone:o.skeleton.bones[joint],local:new THREE.Vector3()
                  .fromBufferAttribute(pos,vertex).applyMatrix4(o.bindMatrix).applyMatrix4(o.skeleton.boneInverses[joint])});
              }
              return anchors;
            });
          }
          if(role==="skater" && o instanceof THREE.SkinnedMesh && !Array.isArray(o.material) && o.material.name==="skater Equipment"){
            const {position,skinWeight,skinIndex}=o.geometry.attributes;
            let contacts=soleContacts.get(o.geometry);
            if(!contacts){contacts=new Map();soleContacts.set(o.geometry,contacts);}
            for(const side of ["L","R"]){
              const joint=o.skeleton.bones.findIndex(b=>(b.userData.name??b.name).replace(".","")==="Foot"+side);
              if(joint<0)continue;
              const cached=contacts.get(joint);
              if(cached){this.runners.push({bone:o.skeleton.bones[joint],points:cached});continue;}
              // Keep sole contacts in bone space. Four points cover both ends and the rocker.
              const bins=new Map<number,THREE.Vector3>();
              for(let i=0;i<position.count;i++){
                if(skinIndex.getX(i)!==joint || skinWeight.getX(i)<.98 || position.getY(i)>.065)continue;
                const pt=new THREE.Vector3().fromBufferAttribute(position,i), bin=Math.floor(pt.z/.055);
                if(!bins.has(bin) || pt.y<bins.get(bin)!.y)bins.set(bin,pt);
              }
              const points=[...bins.values()].map(pt=>pt.applyMatrix4(o.bindMatrix).applyMatrix4(o.skeleton.boneInverses[joint]));
              contacts.set(joint,points);
              if(points.length)this.runners.push({bone:o.skeleton.bones[joint],points});
            }
          }
          if(o instanceof THREE.SkinnedMesh && !Array.isArray(o.material) && o.material.name.includes("Cloth "))markSweaterPanels(o);
          const tint = (m: THREE.MeshStandardMaterial) => {
            if(faces && m.name.endsWith("Cornea")){
              // The photograph already carries the catchlight from the eyes.
              o.visible=false;
            }
            if (m.name.endsWith("Roster lettering")) {
              this.lettering = m.clone();
              this.lettering.opacity = 1;
              this.paintLettering();
              if(role==="skater")o.visible=false;
              return this.lettering;
            }
            let copy = palette.get(m);
            if (!copy) {
              const local = m.clone();
              if(m.name.includes("Cloth ")) jerseyPanels(local,kit,knitFinish,crest);
              if (m.name.endsWith("Jersey")) local.color.set(kit.jersey);
              if (m.name.endsWith("Trim")) local.color.set(kit.trim);
              if (m.name === "skater Equipment") {
                // The pearl shell shares a vertex-painted primitive with skin,
                // hardware and hair. Re-dye only its original paint swatch.
                local.onBeforeCompile = shader => {
                  shader.uniforms.helmetPaint = {value:new THREE.Color(kit.helmet)};
                  const primary=new THREE.Color(kit.jersey),trim=new THREE.Color(kit.trim);
                  const brightness=(c:THREE.Color)=>.2126*c.r+.7152*c.g+.0722*c.b;
                  shader.uniforms.gloveShell={value:brightness(primary)<brightness(trim)?primary:trim};
                  shader.vertexShader = "uniform vec3 gloveShell; uniform vec3 helmetPaint;\n"+shader.vertexShader.replace("#include <color_vertex>",`
                    #include <color_vertex>
                    if(distance(color.rgb,vec3(.037,.051,.076))<.0001) vColor.rgb=.016+.47*gloveShell;
                    if(distance(color.rgb,vec3(.061,.081,.111))<.0001) vColor.rgb=.024+.63*gloveShell;
                    if(position.y>1.57 && distance(color.rgb,vec3(.738,.791,.799))<.003) vColor.rgb=helmetPaint;
                  `);
                };
              }
              if(m.name.endsWith("Blade tape")){
                local.roughness=.96;
                local.onBeforeCompile=shader=>{
                  shader.vertexShader="varying vec3 tapePoint;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\ntapePoint=position;");
                  shader.fragmentShader="varying vec3 tapePoint;\n"+shader.fragmentShader.replace("#include <color_fragment>",`
                    #include <color_fragment>
                    float wrap=tapePoint.x*75.+tapePoint.y*20.+tapePoint.z*24.;
                    float detail=1.-smoothstep(.08,.48,fwidth(wrap));
                    float overlap=1.-smoothstep(.02,.14,abs(fract(wrap)-.5));
                    diffuseColor.rgb*=1.-.19*overlap*detail;
                  `);
                };
              }
              if(m.name.endsWith("Ref shell")){local.color.set("#15191d");local.roughness=.44;}
              if(m.name.endsWith("Official stripes")){
                local.color.set(0xffffff);
                local.onBeforeCompile=shader=>{
                  shader.uniforms.armband={value:new THREE.Color(kit.trim)};
                  shader.vertexShader="varying vec3 refereePanel;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nrefereePanel=position;");
                  shader.fragmentShader="varying vec3 refereePanel;uniform vec3 armband;\n"+shader.fragmentShader.replace("#include <color_fragment>",`
                    #include <color_fragment>
                    float stripe=smoothstep(.47,.53,fract(refereePanel.x*22.));
                    vec3 cloth=mix(vec3(.015,.019,.023),vec3(.84),stripe);
                    float sleeve=smoothstep(.22,.27,abs(refereePanel.x));
                    float band=smoothstep(1.23,1.24,refereePanel.y)*(1.-smoothstep(1.35,1.36,refereePanel.y));
                    diffuseColor.rgb*=mix(cloth,armband,sleeve*band);
                  `);
                };
              }
              if (/Knit|Sock|Jersey|Trim|Official stripes/.test(m.name)){local.roughness=.95;local.metalness=0;}
              const fabricName = m.name.slice(role.length + 1);
              if (["Knit", "Sock"].includes(fabricName))
                local.map = fabric(fabricName);
              copy = local;
              palette.set(m, copy);

            }
            if(role==="skater" && m.name.includes("Cloth ")){
              const cloth=copy.clone() as THREE.MeshStandardMaterial;
              const base=copy.onBeforeCompile.bind(copy);
              cloth.customProgramCacheKey=()=>"knit-with-roster-"+Boolean(crest);
              cloth.onBeforeCompile=(shader,renderer)=>{
                base(shader,renderer);
                shader.uniforms.rosterInk=this.jerseyInk;
                shader.uniforms.readDirection=this.inkMirror;
                shader.fragmentShader=shader.fragmentShader.replace("(patternPoint.x+.03)/.29","(patternPoint.x+.03)*readDirection/.29");
                shader.vertexShader="varying float backFacing;\n"+shader.vertexShader.replace("patternPoint=position;","patternPoint=position; backFacing=-normal.z;");
                shader.fragmentShader="uniform sampler2D rosterInk; uniform float readDirection; varying float backFacing;\n"+shader.fragmentShader.replace("diffuseColor.rgb*=dye;",`
                  diffuseColor.rgb*=dye;
                  vec2 uvInk=vec2(.5-(patternPoint.x+.037)*readDirection/.39,(1.52-patternPoint.y)/.42);
                  if(all(greaterThanEqual(uvInk,vec2(0.))) && all(lessThanEqual(uvInk,vec2(1.))) && bodyPanel>.5 && patternPoint.z<.065){
                    vec4 ink=texture2D(rosterInk,uvInk);
                    diffuseColor.rgb=mix(diffuseColor.rgb,ink.rgb,ink.a);
                  }`);
              };
              this.personalMaterials.push(cloth);
              return cloth;
            }
            if(role==="coach"){
              const mat=copy.clone() as THREE.MeshStandardMaterial;
              const seed=stableHash(this.identity?.id ?? "staff");
              const profile=faceData.profiles[("r"+seed%180) as keyof typeof faceData.profiles];
              const skin=new THREE.Color().setRGB(profile[5],profile[6],profile[7]);
              mat.metalness=0;
              if(/wool|trousers|worsted lapel/.test(m.name)){
                mat.color.set(kit.jersey);
                mat.color.multiplyScalar(m.name.endsWith("lapel") ? 1.4 : 1);
                mat.roughness=.92;
              }
              if(m.name.endsWith("teal"))mat.color.set(kit.trim);
              if(m.name.includes("Skin |") || m.name.endsWith("hands"))mat.color.copy(skin);
              else if(/Espresso|hair|Hair|Eyebrows|cropped/.test(m.name))mat.color.set(["#393331","#574033","#817770","#302721"][seed%4]);
              else if(m.name.endsWith("collar") || m.name.includes("sclera"))mat.color.set("#d5dadc");
              else if(m.name.endsWith("teal"))mat.color.set(kit.trim);
              else mat.color.set(m.name.endsWith("wool") || m.name.endsWith("lapel") ? kit.jersey : "#262931");
              if(m.name.includes("Corneal")){mat.transparent=true;mat.opacity=.09;mat.depthWrite=false;}
              if(m.name.includes("Skin |") && faces){
                mat.onBeforeCompile=shader=>{
                  shader.uniforms.portraits={value:faces};
                  shader.uniforms.staffTile={value:new THREE.Vector2(profile[0]%faceData.columns,Math.floor(profile[0]/faceData.columns))};
                  shader.vertexShader="varying vec3 headPos;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nheadPos=position;");
                  shader.fragmentShader="varying vec3 headPos; uniform sampler2D portraits; uniform vec2 staffTile;\n"+shader.fragmentShader.replace("#include <color_fragment>",`
                    #include <color_fragment>
                    vec2 uv=vec2(.5+(headPos.x-.002)/.17,.354+(.21-headPos.y)/.20);
                    float mask=(1.-smoothstep(.7,1.,length((uv-vec2(.5,.50))*vec2(2.,1.7))))*smoothstep(.025,.083,headPos.z);
                    diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(portraits,(staffTile+clamp(uv,.01,.99))/vec2(${faceData.columns}.0,${faceData.rows}.0)).rgb,mask*.9);`);
                };
              }
              this.personalMaterials.push(mat);
              return mat;
            }
            if(faces && (m.name==="skater Equipment" || m.name==="goalie Equipment")){
              const material=copy.clone() as THREE.MeshStandardMaterial;
              const base=copy.onBeforeCompile.bind(copy);
              material.customProgramCacheKey=()=>"portrait-"+role;
              material.onBeforeCompile=(shader,renderer)=>{
                base(shader,renderer);
                shader.uniforms.faceAtlas={value:faces};
                shader.uniforms.faceProfile={value:this.faceProfile};
                shader.uniforms.jawAndBridge={value:this.jawAndBridge};
                shader.uniforms.cheekColor={value:this.cheekColor};
                shader.vertexShader="uniform vec2 jawAndBridge; uniform vec3 cheekColor; uniform vec4 faceProfile; varying vec3 portraitUV; varying float skinSide; varying float iris;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
                  #include <begin_vertex>
                  float skin=float(color.r>color.g*1.16 && color.g>color.b*1.035);
                  // The original sclera and iris share the equipment primitive. Project
                  // the same aligned portrait across the eye opening and its lids.
                  float eyeZone=(1.-smoothstep(.018,.025,abs(abs(position.x+.037)-.031)))
                    *(1.-smoothstep(.010,.016,abs(position.y-1.705)))
                    *smoothstep(.348,.363,position.z)*(1.-smoothstep(.385,.395,position.z));
                  iris=eyeZone*(1.-smoothstep(.02,.07,distance(color.rgb,vec3(.0194,.0232,.0232))));
                  skin=max(skin,eyeZone);
                  float front=smoothstep(.23,.31,position.z);
                  float cheek=skin*front*smoothstep(1.55,1.59,position.y)*(1.-smoothstep(1.724,1.76,position.y));
                  vec2 face=vec2(.5+(position.x+.037)/.17,.354+(1.705-position.y)/.19);
                  portraitUV=vec3(face,cheek);
                  skinSide=skin*smoothstep(.09,.21,color.r)*smoothstep(1.50,1.58,position.y)*(1.-smoothstep(1.73,1.76,position.y));
                  float jaw=exp(-pow(abs(position.y-1.617)/.037,2.));
                  float chin=exp(-pow(abs(position.y-1.601)/.026,2.)-pow(abs(position.x+.037)/.047,2.));
                  float bridge=exp(-pow(abs(position.x+.037)/.020,2.)-pow(abs(position.y-1.672)/.034,2.));
                  transformed.x+=(position.x+.037)*.32*jawAndBridge.x*jaw*cheek;
                  transformed.z+=(.023*jawAndBridge.y*bridge+.013*jawAndBridge.x*jaw+.008*chin*(faceProfile.w-1.)/.14)*cheek;
                  transformed.x+=(position.x+.037)*(faceProfile.z-1.)*cheek;
                  transformed.y+=(position.y-1.705)*(faceProfile.w-1.)*cheek;
                `);
                shader.fragmentShader="uniform sampler2D faceAtlas; uniform vec2 jawAndBridge; uniform vec3 cheekColor; uniform vec4 faceProfile; varying vec3 portraitUV; varying float skinSide; varying float iris;\n"+shader.fragmentShader.replace("#include <color_fragment>",`
                  #include <color_fragment>
                  vec2 uvFace=portraitUV.xy;
                  float blend=(1.-smoothstep(.77,1.,length((uvFace-vec2(.5,.49))*vec2(2.,1.7))))*portraitUV.z;
                  vec2 tile=(faceProfile.xy+clamp(uvFace,.012,.988))/vec2(${faceData.columns}.0,${faceData.rows}.0);
                  diffuseColor.rgb=mix(diffuseColor.rgb,cheekColor,skinSide*.78);
                  diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(faceAtlas,tile).rgb,blend*.94);
                  diffuseColor.rgb*=1.-.74*iris;
                `);
              };
              this.faceMaterial=material;
              return material;
            }
            return copy;
          };
          o.material = Array.isArray(o.material)
            ? o.material.map(tint)
            : tint(o.material);
          if (o instanceof THREE.SkinnedMesh && !o.geometry.morphAttributes.position?.length) {
            const radii = jointRadii(o);
            let group = this.bounds.get(o.skeleton);
            if (!group) this.bounds.set(o.skeleton, group = { meshes: [], radii: radii.slice() });
            else for (let i=0; i<radii.length; i++) group.radii[i] = Math.max(group.radii[i],radii[i]);
            group.meshes.push(o);
          }
          o.frustumCulled = !(o instanceof THREE.SkinnedMesh);
          o.userData.shared = true;
        });
        if(role==="goalie"){
          // Anchor the underglove to the distal forearm so extension cannot
          // expose daylight between the jersey sleeve and the catching cuff.
          this.wristCuff=new THREE.CylinderGeometry(.059,.073,.25,16);
          this.wristFabric=new THREE.MeshStandardMaterial({color:0x222e39,roughness:.93});
          for(const side of ["L","R"]){
            const fore=this.bones.get("Forearm."+side), hand=this.bones.get("Hand."+side);
            if(!fore||!hand)continue;
            const cuff=new THREE.Mesh(this.wristCuff,this.wristFabric);
            cuff.position.copy(hand.position).multiplyScalar(.85);
            cuff.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),hand.position.clone().normalize());
            fore.add(cuff);
          }
        }
        if(role==="coach"){
          // The coach uses rigid GLB pivots. The free hand is opposite the tablet.
          this.visual.traverse(node=>{
            const name:string=node.userData.name??node.name;
            if(name.startsWith("Coach head pivot")){
              this.bones.set("Head",node);
              const traits=stableHash(this.identity?.id ?? "staff");
              node.scale.multiply(new THREE.Vector3(.90+(traits&255)/1200,.94+((traits>>>8)&255)/2000,.92+((traits>>>16)&255)/1550));
            }
            const support=this.identity?.name==="Athletic trainer" || this.identity?.name==="Equipment manager";
            if(support && /tablet|Woven club tie/i.test(name))node.visible=false;
            if(name.startsWith("Coach shoulder") && node.position.x>0){
              this.bones.set("UpperArm.R",node);
              node.traverse(child=>{
                const label:string=child.userData.name??child.name;
                if(label.startsWith("Coach elbow"))this.bones.set("Forearm.R",child);
                if(label.startsWith("Coach hand"))this.bones.set("Hand.R",child);
              });
            }
          });
        }
        const top=this.bones.get("Hand.R"), lower=this.bones.get("Hand.L");
        if(role==="official" && top?.parent){
          // Same longitudinal axis and palm face used to build the bare hand.
          const wrist=top.getWorldPosition(new THREE.Vector3());
          const finger=wrist.clone().sub(top.parent.getWorldPosition(new THREE.Vector3())).normalize();
          const across=new THREE.Vector3(0,1,0).cross(finger).normalize().negate();
          const normal=finger.clone().cross(across).normalize();
          if(normal.z<0)normal.negate();
          this.palmSocket=top.worldToLocal(wrist.addScaledVector(finger,.024).addScaledVector(normal,.03015));
          const inverse=top.getWorldQuaternion(new THREE.Quaternion()).invert();
          normal.applyQuaternion(inverse);finger.applyQuaternion(inverse);
          this.palmBasis=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4()
            .makeBasis(normal.clone().cross(finger),normal,finger)).invert();
        }
        if(role==="skater" && top && lower){
          this.gripOffset=top.worldToLocal(lower.getWorldPosition(new THREE.Vector3()));
          this.gripRotation=top.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(lower.getWorldQuaternion(new THREE.Quaternion()));
          const heel=new THREE.Vector3();
          if(this.bladePoint(heel)){
            this.bladeRoll=1;const toe=new THREE.Vector3();this.bladePoint(toe);this.bladeRoll=0;
            this.toeRest=toe.sub(heel).normalize();
            this.shaftRest=heel.sub(top.getWorldPosition(new THREE.Vector3()));
            this.palmRest=top.getWorldQuaternion(new THREE.Quaternion());
            for(const side of ["L","R"])for(const joint of ["UpperArm","Forearm","Hand"]){
              const bone=this.bones.get(joint+"."+side);
              if(bone)this.armRest.set(bone,bone.quaternion.clone());
            }
          }
        }
        if(role==="skater"){
          for(const name of ["Pelvis","Spine","Chest","Head","Thigh.L","Thigh.R","Shin.L","Shin.R","Foot.L","Foot.R","UpperArm.L","UpperArm.R","Forearm.L","Forearm.R"]){
            const bone=this.bones.get(name);
            if(bone)this.filteredJoints.push(bone);
          }
        }
        driver.useModelJoints();
        this.root.add(this.visual);
        this.mixer = new THREE.AnimationMixer(this.visual);
        for (const clip of g.animations)
          this.actions.set(clip.name, this.mixer.clipAction(clip));
        this.root.userData.matchNight = role;
        this.play("Watching play");
      })
      .catch((error) =>
        console.error("Could not load Match Night " + role, error),
      );
  }
  // Two-link reach for the referee: keep the elbow on its natural side and
  // bring one glove onto the opposite wrist for the holding signal.
  private reachArm(side:"L"|"R", target:THREE.Vector3, pole:THREE.Vector3) {
    const upper=this.bones.get("UpperArm."+side),fore=this.bones.get("Forearm."+side),hand=this.bones.get("Hand."+side);
    if(!upper || !fore || !hand || !this.visual)return;
    this.visual.updateWorldMatrix(true,false);
    const inverse=this.jointMatrix.copy(this.visual.matrixWorld).invert();
    const point=(bone:THREE.Object3D)=>bone.getWorldPosition(new THREE.Vector3()).applyMatrix4(inverse);
    const origin=point(upper),elbow=point(fore),end=point(hand);
    const chest=this.bones.get("Chest");
    if(chest && (this.role==="skater" || this.role==="goalie")){
      const sternum=point(chest),sign=side==="L"?1:-1;
      const clearance=THREE.MathUtils.clamp(1-Math.abs(target.y-sternum.y)/.34,0,1);
      if(clearance>0 && Math.abs(target.x-sternum.x)<.23){
        target.z=Math.max(target.z,sternum.z+(.19-Math.abs(target.x-sternum.x)*.28)*clearance);
      }
      pole.x=sternum.x+sign*Math.max(.23,sign*(pole.x-sternum.x));
    }
    const l1=origin.distanceTo(elbow),l2=elbow.distanceTo(end),axis=target.clone().sub(origin);
    const d=THREE.MathUtils.clamp(axis.length(),Math.abs(l1-l2)+.001,(l1+l2)*(this.role==="skater"?.91:.994));
    if(axis.lengthSq()<1e-8)return;
    axis.normalize();
    const x=(l1*l1-l2*l2+d*d)/(2*d);
    const bend=pole.sub(origin);bend.addScaledVector(axis,-bend.dot(axis)).normalize();
    const joint=origin.clone().addScaledVector(axis,x).addScaledVector(bend,Math.sqrt(Math.max(0,l1*l1-x*x)));
    const turn=(bone:THREE.Object3D,child:THREE.Object3D,to:THREE.Vector3)=>{
      const localTarget = bone.parent!.worldToLocal(to.clone().applyMatrix4(this.visual!.matrixWorld));
      const from = child.position.clone().applyQuaternion(bone.quaternion).normalize();
      const direction = localTarget.sub(bone.position).normalize();
      this.saveRotation(bone);
      bone.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(from, direction));
    };
    turn(upper,fore,joint);turn(fore,hand,origin.clone().addScaledVector(axis,d));
  }
  releaseWrist(){if(this.wristAge<WRIST_END)this.wristAge=Math.max(this.wristAge,WRIST_RELEASE);}
  // Both arms reach one rigid shaft. Solve in the unmirrored model basis:
  // extracting world quaternions past a negative scale reverses wrist twist.
  private modelRotation(bone:THREE.Object3D){
    const q=bone.quaternion.clone();
    for(let p=bone.parent;p && p!==this.visual;p=p.parent)q.premultiply(p.quaternion);
    return q;
  }
  private playingGrip(target:THREE.Vector3,faceoff:boolean,carry:boolean,lift:number,input:RigInput,dt:number){
    const visual=this.visual,top=this.bones.get("Hand.R"),shoulder=this.bones.get("UpperArm.R");
    if(!visual || !top?.parent || !shoulder || !this.shaftRest || !this.palmRest)return;
    for(const [bone,rest] of this.armRest){
      this.saveRotation(bone);
      bone.quaternion.copy(rest);
    }
    const origin=visual.worldToLocal(shoulder.getWorldPosition(new THREE.Vector3()));
    this.carryBlend=THREE.MathUtils.damp(this.carryBlend,carry?1:0,9,dt);
    const age=this.wristAge;
    const windup=age<WRIST_END ? THREE.MathUtils.smoothstep(age,0,WRIST_LOAD) : 0;
    const release=THREE.MathUtils.smoothstep(age,WRIST_LOAD,WRIST_RELEASE);
    const finish=1-THREE.MathUtils.smoothstep(age,WRIST_RELEASE+.10,WRIST_END);
    const catchPhase=1-this.catchTime/.36;
    const cushion=Math.sin(Math.PI*catchPhase)**2;
    const sweep=this.carryBlend*(1-windup)*Math.sin(this.stickCycle+this.offset*6);
    const pulse=Math.sin(this.motionTime*4+this.offset*6)*.018;
    const desiredFold=faceoff ? .30 : this.wristAge<WRIST_END ? .86*(1-THREE.MathUtils.smoothstep(this.wristAge,WRIST_LOAD,WRIST_RELEASE))
      : carry ? .5+.40*sweep+.18*cushion : .28+.17*Math.sin(this.motionTime*3+this.offset*6);
    this.gripFold=THREE.MathUtils.damp(this.gripFold,desiredFold,12,dt);
    const load=windup*(1-release);
    const drive=release*finish;
    const hand=origin.clone().add(new THREE.Vector3(.12+sweep*.034+.035*cushion*this.catchSide*this.driver.skeletonSource().hs,faceoff?-.24:-.17+pulse,faceoff?.29:.32-.12*this.gripFold+sweep*.014-.075*cushion-.16*load+.17*drive));
    if(this.upperGrip)this.upperGrip.lerp(hand,1-Math.exp(-16*dt));
    else this.upperGrip=hand;
    this.reachArm("R",this.upperGrip.clone(),origin.clone().add(new THREE.Vector3(-.27,-.23,.035)));
    const palm=visual.worldToLocal(top.getWorldPosition(new THREE.Vector3()));
    const local=visual.worldToLocal(target.clone());
    const puckBearing=THREE.MathUtils.clamp(Math.atan2(local.x-palm.x,Math.max(.12,local.z-palm.z)),-.52,1.02);
    // After reception the puck follows the blade. Aiming back at its independent
    // ten-Hz simulation position makes the stick chase it on every tick.
    const carryLane=.78+.12*this.edgeLean*visual.scale.x/Math.abs(visual.scale.x);
    const targetBearing=input.hasPuck && !faceoff ? carryLane : puckBearing;
    let aim=THREE.MathUtils.lerp(.55,targetBearing,faceoff?1:this.carryBlend);
    if(age<WRIST_END){
      const relative=this.wristAim-this.motion.yaw;
      const lane=THREE.MathUtils.clamp(Math.atan2(Math.sin(relative),Math.cos(relative))*this.driver.skeletonSource().hs,-.5,1);
      aim=THREE.MathUtils.lerp(aim,lane,windup*finish);
    }
    // Draw the heel outside the rear hip, then sweep through the shooting lane.
    const skatingBearing=aim+(faceoff?0:sweep*.16);
    const shotBearing=THREE.MathUtils.lerp(1.75,.16,release);
    let desired=THREE.MathUtils.lerp(skatingBearing,shotBearing,windup*finish);
    // Keep the shaft outside a nearby opponent's padded silhouette.
    if(input.stickObstacles){
      for(const body of input.stickObstacles){
        if(Math.hypot(body.x-input.x,body.z-input.z)>2)continue;
        const rival=visual.worldToLocal(new THREE.Vector3(body.x,.7,body.z));
        const dx=rival.x-palm.x,dz=rival.z-palm.z;
        const along=dx*Math.sin(desired)+dz*Math.cos(desired);
        if(along<=0 || along>1.22)continue;
        const across=dx*Math.cos(desired)-dz*Math.sin(desired);
        const radius=body.goalie?.44:.34;
        if(Math.abs(across)<radius){
          const turn=Math.asin(Math.min(.95,radius/Math.max(radius,Math.hypot(dx,dz))));
          desired+=Math.atan2(Math.sin(Math.atan2(dx,dz)+(across>=0?-turn:turn)-desired),Math.cos(Math.atan2(dx,dz)+(across>=0?-turn:turn)-desired))*(1-windup*finish);
        }
      }
    }
    // A forehand carry keeps the toe across the skating lane even when
    // the simulation target swings past the inside hip in a tight turn.
    if(carry && !faceoff)desired=THREE.MathUtils.clamp(desired,.48,1.8);
    const prev=this.gripBearing??desired;
    const delta=Math.atan2(Math.sin(desired-prev),Math.cos(desired-prev));
    // Critically damp angle and angular velocity together when the lane changes.
    const rate=faceoff?32:age<WRIST_END?38:15;
    const decay=Math.exp(-rate*dt);
    const drift=this.gripTurnRate-rate*delta;
    const bearing=prev+delta*(1-decay)+drift*dt*decay;
    this.gripTurnRate=(this.gripTurnRate-rate*drift*dt)*decay;
    this.gripBearing=bearing;
    const full=this.shaftRest.length(),slider=this.bones.get("StickSlide");
    const lie=this.toeRest ? this.toeRest.dot(this.shaftRest)/full : .6;
    const flatLength=(palm.y-local.y-lift)/Math.sqrt(Math.max(.1,1-lie*lie))+.025;
    const length=slider ? Math.min(full,Math.max(input.hasPuck?full:local.distanceTo(palm),flatLength,full-.065)) : full;
    if(slider)slider.position.copy(this.shaftRest).multiplyScalar(length/full-1).applyQuaternion(this.palmRest.clone().invert());
    const dy=THREE.MathUtils.clamp(local.y+lift-palm.y,-length+.001,length-.001);
    const reach=Math.sqrt(length*length-dy*dy);
    const direction=new THREE.Vector3(Math.sin(bearing)*reach,dy,Math.cos(bearing)*reach).normalize();
    const axis=this.shaftRest.clone().normalize();
    const turn=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),bearing-Math.atan2(axis.x,axis.z));
    turn.premultiply(new THREE.Quaternion().setFromUnitVectors(axis.applyQuaternion(turn),direction));
    if(this.toeRest){
      const tangent=this.toeRest.clone().applyQuaternion(turn);
      const axial=direction.dot(tangent);
      const perpendicular=tangent.addScaledVector(direction,-axial);
      const a=perpendicular.y,b=direction.clone().cross(perpendicular).y;
      const phase=Math.atan2(b,a),amplitude=Math.hypot(a,b);
      if(amplitude>.001){
        const theta=Math.acos(THREE.MathUtils.clamp((.035-direction.y*axial)/amplitude,-1,1));
        const choices=[phase-theta,phase+theta].map(v=>Math.atan2(Math.sin(v),Math.cos(v)));
        const previous=this.shaftRoll??0;
        const deltas=choices.map(v=>Math.atan2(Math.sin(v-previous),Math.cos(v-previous)));
        // Of the two flat-blade solutions keep the toe on the stick side.
        // The mirrored rig applies the same choice to the opposite hand.
        const toe=tangent.copy(this.toeRest).applyQuaternion(turn);
        const first=toe.clone().applyAxisAngle(direction,choices[0]).x;
        const second=toe.applyAxisAngle(direction,choices[1]).x;
        const nearest=Math.abs(first-second)<.01 ? (Math.abs(deltas[0])<Math.abs(deltas[1])?deltas[0]:deltas[1]) : deltas[first>second?0:1];
        const roll=previous+nearest*(this.shaftRoll===undefined?1:1-Math.exp(-18*dt));
        this.shaftRoll=roll;
        turn.premultiply(new THREE.Quaternion().setFromAxisAngle(direction,roll));
      }
    }
    top.quaternion.copy(this.modelRotation(top.parent).invert().multiply(turn).multiply(this.palmRest));
    this.followShaft();
    if(slider?.parent && this.profile){
      slider.updateWorldMatrix(true,false);
      const floor=lowestContact(this.profile.sole,slider.matrixWorld);
      if(floor<.001 || (input.hasPuck && lift<.001 && floor>.005)){
        slider.getWorldPosition(this.bladeSample);this.bladeSample.y+=.001-floor;
        slider.position.copy(slider.parent.worldToLocal(this.bladeSample));
      }
    }
  }
  private followShaft() {
    const top=this.bones.get("Hand.R"),lower=this.bones.get("Hand.L"),elbow=this.bones.get("Forearm.L");
    if(!top || !lower || !elbow || !this.visual || !this.gripOffset || !this.gripRotation)return;
    const target=this.visual.worldToLocal(top.localToWorld(this.gripOffset.clone()));
    const upper=this.bones.get("UpperArm.L");
    if(upper && this.shaftRest && this.palmRest){
      const shoulder=this.visual.worldToLocal(upper.getWorldPosition(new THREE.Vector3()));
      const fore=this.visual.worldToLocal(elbow.getWorldPosition(new THREE.Vector3()));
      const wrist=this.visual.worldToLocal(lower.getWorldPosition(new THREE.Vector3()));
      const axis=this.shaftRest.clone().normalize().applyQuaternion(this.palmRest.clone().invert()).applyQuaternion(this.modelRotation(top));
      target.addScaledVector(axis,.085-.17*this.gripFold);
      const offset=target.clone().sub(shoulder),along=offset.dot(axis);
      const reach=(.915-.16*this.gripFold)*(shoulder.distanceTo(fore)+fore.distanceTo(wrist));
      const available=Math.sqrt(Math.max(0,reach*reach-offset.lengthSq()+along*along));
      target.addScaledVector(axis,THREE.MathUtils.clamp(-along+available,-.20,0));
    }
    const current=this.visual.worldToLocal(lower.getWorldPosition(new THREE.Vector3()));
    if(target.distanceToSquared(current)>.000025){
      this.reachArm("L",target,new THREE.Vector3(.43,1.08,.24));
    }
    // Resolve relative rotations in model space so mirrored left shots carry the same grip.
    this.saveRotation(lower);
    lower.quaternion.copy(this.modelRotation(elbow).invert().multiply(this.modelRotation(top)).multiply(this.gripRotation));
  }
  /** Move the hips while keeping each animated skate's position and edge angle. */
  private adjustHipHeight(metres: number, trail=0, stride=0, bank=0, transfer=0, hipPitch=0) {
    const pelvis = this.bones.get("Pelvis");
    const basis = pelvis?.parent;
    if (!pelvis || !basis || Math.max(Math.abs(metres),trail,stride,Math.abs(bank),transfer,hipPitch) < .002) return;
    basis.updateWorldMatrix(true,false);
    const inverse=this.jointMatrix.copy(basis.matrixWorld).invert();
    const point=(bone:THREE.Object3D)=>bone.getWorldPosition(new THREE.Vector3()).applyMatrix4(inverse);
    const rotation = (bone: THREE.Object3D) => {
      bone.updateWorldMatrix(true, false);
      const relative = new THREE.Matrix4().multiplyMatrices(inverse,bone.matrixWorld);
      return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(relative));
    };
    const feet = ["Foot.L","Foot.R"].map(name => this.bones.get(name));
    const stagger = stride && feet[0] && feet[1] ? point(feet[0]).z-point(feet[1]).z : 0;
    const support = THREE.MathUtils.clamp(stagger/.24,-1,1);
    const legs = (["L", "R"] as const).flatMap(side => {
      const thigh = this.bones.get("Thigh."+side), shin = this.bones.get("Shin."+side), foot = this.bones.get("Foot."+side);
      if (!thigh || !shin || !foot) return [];
      const hip = point(thigh), knee = point(shin), ankle = point(foot);
      const upper = hip.distanceTo(knee), lower = knee.distanceTo(ankle);
      const sign = side === "L" ? 1 : -1;
      const pushing = stride*Math.max(0,-sign*support);
      ankle.x += sign*.095*pushing;
      ankle.z -= .11*pushing;
      ankle.y += .015*pushing;
      if(stride>0){
        ankle.y=Math.min(ankle.y,hip.y-.55*(upper+lower));
        ankle.x=hip.x+sign*Math.max(.035,sign*(ankle.x-hip.x));
      }
      if(side==="R" && trail>0){ankle.z-=.29*trail;ankle.x-=.085*trail;ankle.y+=.045*trail;}

      const reach = upper + lower - .006;
      const lateral = Math.hypot(hip.x-ankle.x, hip.z-ankle.z);
      const lift = Math.sqrt(Math.max(0, reach*reach - lateral*lateral)) - (hip.y-ankle.y);
      return [{ thigh, shin, foot, knee, ankle, upper, lower, lift, edge: rotation(foot) }];
    });
    if (legs.length !== 2) return;
    this.pelvisRest ??= pelvis.position.clone();
    pelvis.position.x += .062*stride*support + .055*bank + .064*transfer;
    pelvis.position.z += .082*transfer;
    pelvis.position.y += metres < 0 ? metres : Math.max(0, Math.min(metres, ...legs.map(leg => leg.lift)));
    // Pitch the whole trunk from the hips, then solve both legs back to the planted skates.
    if(hipPitch){
      this.saveRotation(pelvis);
      pelvis.rotateX(hipPitch);
    }
    const turn = (joint: THREE.Object3D, child: THREE.Object3D, target: THREE.Vector3) => {
      const localTarget = joint.parent!.worldToLocal(target.clone().applyMatrix4(basis.matrixWorld));
      const from = child.position.clone().applyQuaternion(joint.quaternion).normalize();
      const to = localTarget.sub(joint.position).normalize();
      this.saveRotation(joint);
      joint.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(from, to));
    };
    for (const { thigh, shin, foot, knee, ankle, upper, lower, edge } of legs) {
      const hip = point(thigh);
      const axis = ankle.clone().sub(hip);
      const distance = Math.min(axis.length(), upper + lower - .004);
      axis.normalize();
      const bend = knee.sub(hip);
      bend.addScaledVector(axis, -bend.dot(axis)).normalize();
      const along = (upper*upper - lower*lower + distance*distance) / (2*distance);
      const joint = hip.clone().addScaledVector(axis, along)
        .addScaledVector(bend, Math.sqrt(Math.max(0, upper*upper - along*along)));
      turn(thigh, shin, joint);
      turn(shin, foot, ankle);
      this.saveRotation(foot);
      foot.quaternion.copy(rotation(shin).invert().multiply(edge));
    }
  }
  private renderPoseVersion=0;
  private readonly poseAngles=new THREE.Euler();
  private readonly poseRotation=new THREE.Quaternion();
  updateRenderBounds() {
    this.renderPoseVersion++;
    if (!this.root.visible) return;
    for (const [skeleton,{meshes,radii}] of this.bounds) {
      const reference = meshes[0];
      let radius = 0;
      for (let i=0; i<radii.length; i++) {
        if (radii[i]<0) continue;
        const e = this.jointMatrix.multiplyMatrices(reference.bindMatrixInverse,skeleton.bones[i].matrixWorld).elements;
        // Frobenius norm bounds the stretch even for sheared joint matrices.
        const stretch = Math.sqrt(e[0]**2+e[1]**2+e[2]**2+e[4]**2+e[5]**2+e[6]**2+e[8]**2+e[9]**2+e[10]**2);
        radius = Math.max(radius,Math.hypot(e[12],e[13]-1,e[14])+stretch*radii[i]);
      }
      for (const mesh of meshes) {
        mesh.frustumCulled = mesh.bindMatrixInverse.equals(reference.bindMatrixInverse);
        // Keep the original primitive centre for transparent depth sorting.
        if (!mesh.boundingSphere) mesh.computeBoundingSphere();
        const sphere = mesh.boundingSphere!;
        sphere.radius = radius + Math.hypot(sphere.center.x,sphere.center.y-1,sphere.center.z) + .01;
      }
    }
  }
  handPoint(target:THREE.Vector3){
    const hand=this.bones.get("Hand.R");
    if(!hand)return false;
    if(!this.palmSocket)return false;
    hand.localToWorld(target.copy(this.palmSocket));
    if(this.palmSurface){
      const {mesh,points}=this.palmSurface;
      let support=-Infinity;
      for(const i of points){
        const v=mesh.getVertexPosition(i,this.palmSample).applyMatrix4(mesh.matrixWorld);
        if((v.x-target.x)**2+(v.z-target.z)**2<.0381**2)support=Math.max(support,v.y);
      }
      if(Number.isFinite(support))target.y=support;
    }
    target.y+=.0128;
    return true;
  }
  bladePoint(target:THREE.Vector3) {
    if(!this.bladeAnchors.length)return false;
    for(let i=0;i<(this.bladeRoll>0 ? 2 : 1);i++){
      const result=i===0 ? target : this.bladeToe;
      result.set(0,0,0);
      for(const {bone,local,weight} of this.bladeAnchors[i]){
        bone.updateWorldMatrix(true,false);
        result.addScaledVector(this.bladeSample.copy(local).applyMatrix4(bone.matrixWorld),weight);
      }
    }
    if(this.bladeRoll>0)target.lerp(this.bladeToe,this.bladeRoll);
    return true;
  }
  puckContact(target:THREE.Vector3,normal?:THREE.Vector3){
    if(!this.bladeAnchors.length)return false;
    target.set(0,0,0);this.bladeToe.set(0,0,0);
    for(const [i,anchors] of this.bladeAnchors.entries())for(const a of anchors){
      a.bone.updateWorldMatrix(true,false);
      (i?this.bladeToe:target).addScaledVector(this.bladeSample.copy(a.local).applyMatrix4(a.bone.matrixWorld),a.weight);
    }
    const dx=this.bladeToe.x-target.x,dz=this.bladeToe.z-target.z,span=Math.hypot(dx,dz);
    if(span<.001)return false;
    const side=(this.profile?.forehand??1)*(this.visual && this.visual.scale.x<0?-1:1);
    const section=14+this.bladeRoll*23;
    target.lerp(this.bladeToe,.12+.02*section);
    const nx=-side*dz/span,nz=side*dx/span;
    normal?.set(nx,0,nz);
    const sections=this.profile?.sections,bone=this.bladeAnchors[0][0].bone;
    let face=-Infinity;
    // A curved blade may touch the circular rim slightly ahead of the
    // chosen centre section. Include the width of the entire puck.
    if(sections)for(let j=Math.max(0,Math.floor(section)-9);j<=Math.min(sections.length-1,Math.ceil(section)+9);j++){
      const rim=sections[j];
      for(let i=0;i<rim.length;i+=2){
        const a=this.lipA.copy(rim[i]).applyMatrix4(bone.matrixWorld);
        const b=this.lipB.copy(rim[i+1]).applyMatrix4(bone.matrixWorld);
        if(Math.max(a.y,b.y)<.0053 || Math.min(a.y,b.y)>.0307)continue;
        for(const y of [.0053,.0307]){
          const t=THREE.MathUtils.clamp((y-a.y)/(b.y-a.y || 1e-9),0,1);
          const x=a.x+(b.x-a.x)*t-target.x,z=a.z+(b.z-a.z)*t-target.z;
          const along=(x*dx+z*dz)/span;
          if(Math.abs(along)<.0381)face=Math.max(face,x*nx+z*nz+Math.sqrt(.0381**2-along*along));
        }
      }
    }
    const offset=.0012+(Number.isFinite(face)?face:.0381);
    target.x+=nx*offset;target.z+=nz*offset;
    return true;
  }
  private play(name: string, once = false) {
    const next = this.actions.get(name);
    if (!next || (!once && this.active === next && next.isRunning())) return;
    const blend=once?.16:.28;
    if (this.active && this.active !== next) this.active.fadeOut(blend);
    next
      .reset()
      .setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    next.clampWhenFinished = once;
    next.timeScale = 1;
    next.time = once ? 0 : (name==="Stride" ? this.stridePhase : this.offset) * next.getClip().duration;
    next.fadeIn(blend).play();
    this.active = next;
    this.busy = once ? Math.max(0, next.getClip().duration - 0.12) : 0;
  }
  get currentState() {
    return this.driver.currentState;
  }
  get motion() {
    const s = this.driver.skeletonSource();
    return {
      speed: s.speed,
      stopping: s.stopping,
      x: this.driver.x,
      z: this.driver.z,
      yaw: s.yaw,
    };
  }
  private paintLettering() {
    const material=this.lettering, id=this.identity;
    if (!material) return;
    material.visible=!!id;
    if (!id) return;
    const canvas=this.letteringMap?.image ?? document.createElement("canvas");
    canvas.width=canvas.height=256;
    const ctx=canvas.getContext("2d")!;
    const light=new THREE.Color(this.kit.jersey).getHSL({h:0,s:0,l:0}).l>.62;
    ctx.fillStyle=light ? this.kit.pants : "#f8f5eb";
    ctx.strokeStyle=light ? "#f8f5eb" : this.kit.pants;
    ctx.lineJoin="round"; ctx.textAlign="center"; ctx.textBaseline="middle";
    const surname=id.name.trim().split(/\s+/).at(-1)!.toUpperCase();
    ctx.font="bold 28px Arial";ctx.lineWidth=2;
    ctx.save();ctx.fillStyle="#faf8f2";ctx.strokeStyle="#17202b";ctx.lineWidth=3;
    ctx.strokeText(surname,128,30,236);ctx.fillText(surname,128,30,236);ctx.restore();
    ctx.font="bold 158px Arial";ctx.lineWidth=7;
    ctx.strokeText(String(id.number),128,144,194);ctx.fillText(String(id.number),128,144,194);
    if (!this.letteringMap) {
      this.letteringMap=new THREE.CanvasTexture(canvas);
      this.letteringMap.colorSpace=THREE.SRGBColorSpace;
      this.letteringMap.flipY=false;
      material.map=this.letteringMap;
      material.needsUpdate=true;
    }
    const mirrored=this.role==="skater" && this.driver.hs<0;
    this.letteringMap.repeat.x=mirrored ? -1 : 1;
    this.letteringMap.offset.x=mirrored ? 1 : 0;
    this.letteringMap.needsUpdate=true;
    this.jerseyInk.value=this.letteringMap;this.inkMirror.value=mirrored ? -1 : 1;
  }
  setIdentity(id: RigIdentity, pos: string) {
    if (this.root.userData.playerId === id.id) return;
    this.driver.setIdentity(id, pos);
    this.identity=id;
    if(this.role==="skater" || this.role==="goalie"){
      const seed=stableHash(id.id);
      const nhlId=id.externalId ?? id.id.match(/^nhl-.*-(\d+)$/)?.[1];
      const profiles:Record<string,number[]>=faceData.profiles;
      const natural=profiles[String(nhlId)];
      const [tile,width,length,jaw,bridge,r,g,b]=natural ?? profiles["r"+(id.portraitIndex??seed%180)] ?? profiles.r0;
      this.jawAndBridge.set(jaw,bridge);
      this.cheekColor.setRGB(r,g,b);
      const variation=natural ? .012 : .065;
      this.faceProfile.set(tile%faceData.columns,Math.floor(tile/faceData.columns),
        width+((seed&255)/255-.5)*variation,length+((seed>>>8&255)/255-.5)*variation);
    }
    this.paintLettering();
    this.wristAge=WRIST_END;this.bladeRoll=0;this.gripBearing=undefined;this.gripTurnRate=0;this.gripFold=0;this.carryBlend=0;this.upperGrip=undefined;this.displayedPose.clear();this.shaftRoll=undefined;this.stridePhase=0;
    this.blockTime=this.drawTime=this.impact=0;
    this.mixer?.stopAllAction();
    this.active = undefined;
    this.overlay=undefined;
    this.shotTime = this.busy = this.catchTime = this.passTime = this.glide = 0;
    this.gliding = false;
    this.edgeLean = 0;
    this.shieldLean=this.tieWeight=this.tieSide=this.maskLean=this.postSeal=this.refRetreat=0;
    this.outletAge=this.reboundAge=this.backhandAge=1;
    this.offset = (id.number * 0.61803398875) % 1;
    this.root.userData.playerId = id.id;
  }
  place(x: number, z: number, yaw: number) {
    this.driver.place(x, z, yaw);
  }
  setState(state: RigState, variant?: number, side?: number) {
    this.driver.setState(state, variant, side);
  }
  setVisible(v: boolean) {
    if(!v && this.root.visible){this.displayedPose.clear();this.upperGrip=undefined;}
    this.driver.setVisible(v);
  }
  trigger(
    kind: RigActionKind,
    toward?: { x: number; z: number },
    height?: number,
  ) {
    if(this.role==="skater" && (kind==="draw" || kind==="tie-up")){
      if(toward) this.drawDot.set(toward.x,.038,toward.z);
      this.drawTime=.44;
      this.drawWinner=kind==="draw";
      this.drawYaw=this.motion.yaw;
      return;
    }
    if(this.role==="official" && kind==="drop"){
      this.officialRelease=.55;
      return;
    }
    if(this.role==="goalie" && kind==="pass"){this.outletAge=0;return;}
    // A trapped pass can report first contact and secured possession on consecutive ticks.
    if(this.role==="skater" && kind==="receive" && this.catchTime>.19)return;
    this.driver.trigger(kind, toward, height);
    if(this.role==="skater" && (kind==="wrist" || kind==="shot")){
      this.wristAge=0;
      this.wristAim=toward?Math.atan2(toward.x,toward.z):this.motion.yaw;
      this.blockTime=this.catchTime=this.passTime=this.shotTime=0;
      // Keep the skating cycle underneath the upper-body shot.
      if(this.active && ![this.actions.get("Stride"),this.actions.get("Brake")].includes(this.active)){
        this.active.fadeOut(.20);this.active=undefined;
      }
      this.busy=WRIST_END;
      return;
    }
    if(this.wristAge<WRIST_END && ["checked","fall","poke","receive","pass","slap","snap"].includes(kind)){
      this.wristAge=WRIST_END;this.bladeRoll=0;this.busy=0;
    }
    if (kind==="block" && this.role==="skater"){
      this.blockTime=.98;
      return;
    }
    if (["wrist","shot","slap","snap"].includes(kind) && this.role === "skater") {
      this.shotLength = kind === "slap" ? .65 : kind === "snap" ? .3 : .47;
      this.shotTime = this.shotLength;
      this.shotTurn = toward ? Math.sin(Math.atan2(toward.x,toward.z)-this.motion.yaw) : 0;
    }
    if (kind === "pass" && this.role === "skater") {
      this.passTime = .46;
      const yaw = this.motion.yaw;
      this.passDirection.set(toward?.x ?? Math.sin(yaw), 0, toward?.z ?? Math.cos(yaw)).normalize();
      return;
    }
    if(kind==="receive"){
      this.catchTime=.36;
      const yaw=this.motion.yaw;
      this.catchSide=THREE.MathUtils.clamp((toward?.x??0)*Math.cos(yaw)-(toward?.z??0)*Math.sin(yaw),-1,1);
      return;
    }
    if(kind==="check" || kind==="checked"){
      const yaw=this.motion.yaw;
      const lateral=(toward?.x??0)*Math.cos(yaw)-(toward?.z??0)*Math.sin(yaw);
      this.impactSide=Math.sign(lateral || 1)*(kind==="check" ? 1 : -1);
      this.absorbingHit=kind==="checked";
      this.contactWeight=height ?? 1;
      this.impact=this.absorbingHit ? .68 : .5;
    }
    if(this.overlay && (kind==="save" || kind==="beaten"))this.fadeRemaining=.14;
    if(kind==="save"){
      this.saveHeight=height??0;
      const yaw=this.motion.yaw;
      this.saveSide=Math.sign((toward?.x??0)*Math.cos(yaw)-(toward?.z??0)*Math.sin(yaw) || 1);
      if(this.busy>0 && ["Glove sweep","Butterfly"].includes(this.active?.getClip().name??"")) return;
    }
    const clip =
      this.role === "goalie"
        ? kind === "save" && (height ?? 0) > 0.48
          ? "Glove sweep"
          : "Butterfly"
        : shotClips[kind];
    if (clip) {
      this.play(clip, true);
      if(this.active && this.shotTime>0 && ["shot","slap","wrist","snap"].includes(kind)){
        const duration=this.shotLength+.22;
        this.active.timeScale=this.active.getClip().duration/duration;
        this.busy=duration;
      }
    }
  }
  update(dt: number, animDt: number, input: RigInput) {
    this.officialRelease=Math.max(0,this.officialRelease-animDt);
    this.setTimer=Math.max(0,this.setTimer-animDt);
    this.setWeight=THREE.MathUtils.damp(this.setWeight,this.setTimer>0 ? 1 : 0,10,animDt);
    this.drawTime=Math.max(0,this.drawTime-animDt);
    const drawing=this.drawTime>0;
    this.driver.update(dt, animDt, drawing ? {...input,face:this.drawYaw} :
      this.wristAge<WRIST_END ? {...input,shotFacing:this.wristAim} : input);
    if (!this.visual || !this.mixer || !this.root.visible) return;
    const source = this.driver.skeletonSource();
    const speedChange = (source.speed-this.previousSpeed) / Math.max(dt, .016);
    const angularSpeed = Math.sin(source.yaw-this.previousYaw) / Math.max(dt,.016);
    const turnRate = Math.abs(angularSpeed);
    this.previousSpeed = source.speed;
    this.previousYaw = source.yaw;
    const longitudinal=input.vx*Math.sin(source.yaw)+input.vz*Math.cos(source.yaw);
    const retreat=input.face!==undefined && this.role==="skater" && this.currentState==="play"
      ? THREE.MathUtils.smoothstep(-longitudinal,.45,2.4) : 0;
    const settled = 1-THREE.MathUtils.smoothstep(speedChange, .3, 3.3);
    const straight = 1-THREE.MathUtils.smoothstep(turnRate, .35, 2.15);
    const clearIce = THREE.MathUtils.smoothstep(input.pressure ?? 8, 1.2, 3.4);
    this.blockTime=Math.max(0,this.blockTime-animDt);
    this.wristAge=Math.min(WRIST_END,this.wristAge+animDt);
    const wrist=this.wristAge<WRIST_END;
    const handling=wrist || this.passTime>0 || this.catchTime>0 || this.blockTime>0 || this.shotTime>0;
    const upright = this.role === "skater" && this.currentState === "play" && !source.stopping && !handling && this.busy<=0
      ? THREE.MathUtils.smoothstep(source.speed,.65,2)* (1-THREE.MathUtils.smoothstep(source.speed,4.2,6.2))*settled * straight * clearIce * (1-.68*retreat) * (input.hasPuck ? .58 : 1)
      : 0;
    this.glide += (upright-this.glide) * (1-Math.exp(-dt*6));
    this.gliding = this.glide > (this.gliding ? .47 : .66);
    this.visual.scale.copy(source.build.scale);
    if (this.role === "skater") this.visual.scale.x *= source.hs;
    this.visual.rotation.copy(source.build.rotation);
    this.busy -= animDt;
    if (this.busy <= 0 || wrist) {
      const state = this.currentState;
      let clip = state==="play" && this.role==="skater" ? "" : "Watching play";
      if (this.role === "official") {
        clip =
          state === "official-washout"
            ? "Washout"
            : state === "official-point"
              ? "Goal point"
              : state === "official-arm"
                ? "Signal"
                : source.speed > 0.5
                  ? "Stride"
                  : "";
      }
      if (this.role === "coach")
        clip = state === "coach-review" ? "Coach challenge" : "";
      if (this.role === "skater") {
        if (state === "celebrate" || state === "hug" || state === "fist-bump")
          clip = "Celebrate";
        else if (state === "bench-cheer" || state === "bench-stand")
          clip = "Rise at goal";
        else if (state === "faceoff-stance" || drawing) clip = "Brace";
        else if (state === "play" && source.stopping) clip = "Brake";
        else if (state === "play" && source.speed > 0.45 && !this.gliding) clip = "Stride";
      }
      if (clip==="Brace" && (state==="faceoff-stance" || drawing)){
        if(this.active!==this.actions.get(clip) || !this.active?.paused){
          this.play(clip);
          if(this.active){
            this.active.time=this.active.getClip().duration*.32;
            this.active.paused=true;
          }
        }
      } else if (clip) this.play(clip);
      else if (this.active) {
        this.active.fadeOut(0.18);
        this.active = undefined;
      }
      if (clip === "Stride" && this.active)
        this.active.timeScale = THREE.MathUtils.damp(this.active.timeScale,THREE.MathUtils.clamp(
          source.speed / 4.8 * (1-.52*this.glide)*(1-.22*retreat),
          0.32,
          1.65,
        ) * (1-2*THREE.MathUtils.smoothstep(retreat,.38,.62)),8,animDt);
    }
    if(wrist)this.busy=Math.max(this.busy,WRIST_END-this.wristAge);
    for(const [bone,q] of this.previousRotations) bone.quaternion.copy(q);
    this.previousRotations.clear();
    this.bones.get("StickSlide")?.position.set(0,0,0);
    if (this.pelvisRest !== undefined) {
      const pelvis = this.bones.get("Pelvis");
      if (pelvis) pelvis.position.copy(this.pelvisRest);
      this.pelvisRest = undefined;
    }
    this.mixer.update(animDt);
    if(this.active?.getClip().name==="Stride")this.stridePhase=this.active.time/this.active.getClip().duration;
    this.motionTime+=animDt;
    const pose=(name:string,x:number,y:number,z:number)=>{
      const bone=this.bones.get(name);
      if(!bone || (x===0 && y===0 && z===0))return;
      this.saveRotation(bone);
      this.poseAngles.set(x,y,z,"XYZ");
      bone.quaternion.multiply(this.poseRotation.setFromEuler(this.poseAngles));
    };
    const ease=THREE.MathUtils.smoothstep;
    this.backhandAge=Math.min(1,this.backhandAge+animDt/.56);
    if(this.backhandAge<1){
      const roll=Math.sin(Math.PI*this.backhandAge);
      const follow=ease(this.backhandAge,.05,.48)*(1-ease(this.backhandAge,.55,1));
      pose("Pelvis",.08*roll,-.24*source.hs*roll,0);
      pose("Chest",-.1*follow,-.32*source.hs*follow,-.12*source.hs*roll);
      pose("Forearm.R",-.27*follow,.38*source.hs*roll,0);
      pose("Hand.R",-.23*follow,.44*source.hs*roll,.19*follow);
    }
    const age=this.wristAge;
    const load=ease(age,0,WRIST_LOAD)*(1-ease(age,WRIST_LOAD,WRIST_RELEASE));
    const drive=ease(age,WRIST_LOAD,WRIST_RELEASE)*(1-ease(age,.65,WRIST_END));
    this.bladeRoll=ease(age,WRIST_LOAD,WRIST_RELEASE)*(1-ease(age,.65,WRIST_END));
    if(wrist){
      const finish=ease(age,WRIST_LOAD+.05,WRIST_RELEASE+.10)*(1-ease(age,.67,WRIST_END));
      this.adjustHipHeight(-.065*load-.045*drive,.84*finish,0,0,finish);
      pose("Pelvis",.025*load,.14*source.hs*(drive-load),source.hs*(.055*load-.085*drive));
      pose("Chest",.085*load,source.hs*(.23*drive-.20*load),0);
      pose("Head",-.04*load,-source.hs*.09*(drive-load),0);
      pose("UpperArm.R",.10*load-.17*drive,0,-.065*drive);
    }
    this.shotTime = Math.max(0,this.shotTime-animDt);
    if (this.shotTime>0) {
      const t=1-this.shotTime/this.shotLength;
      const follow=Math.sin(Math.PI*t);
      const weight=THREE.MathUtils.smoothstep(t,0,.45)*(1-THREE.MathUtils.smoothstep(t,.58,1));
      pose("Pelvis",0,.09*source.hs*weight,.075*source.hs*weight);
      const coil=Math.sin(Math.PI*THREE.MathUtils.clamp(t/.32,0,1));
      const drive=Math.sin(Math.PI*THREE.MathUtils.clamp((t-.22)/.78,0,1));
      const support=source.hs>0?"L":"R";
      pose("Thigh."+support,-.17*drive+.06*coil,0,source.hs*.055*drive);
      pose("Shin."+support,.16*drive,0,0);
      pose("Chest",.08*coil,source.hs*(.27*drive-.19*coil),0);
      pose("Forearm.R",-.10*weight,0,.055*source.hs*weight);
      pose("Chest",-.08*follow,(this.shotTurn*.24+source.hs*.12)*follow,0);
      pose("Spine",0,0,source.hs*.09*follow);
    }
    this.impact=Math.max(0,this.impact-animDt);
    if(this.impact>0){
      const elapsed=1-this.impact/(this.absorbingHit ? .68 : .5);
      const brace=this.contactWeight*THREE.MathUtils.smoothstep(elapsed,0,.22)*(1-THREE.MathUtils.smoothstep(elapsed,.32,1));
      const recovery=Math.sin(Math.PI*THREE.MathUtils.smoothstep(elapsed,.45,1));
      pose("Pelvis",.06*brace,-.09*this.impactSide*brace,this.impactSide*(.07*brace-.055*recovery));
      pose("Spine",this.absorbingHit ? .12*brace : -.055*brace,.12*this.impactSide*brace,0);
      pose("Thigh."+(this.impactSide>0 ? "L" : "R"),-.14*brace,0,.055*this.impactSide*recovery);
      pose("Chest",.12*brace,0,.18*this.impactSide*brace);
      pose("Shin."+(this.impactSide>0?"L":"R"),.22*brace,0,0);
      pose("UpperArm."+(this.impactSide>0?"R":"L"),-.10*brace,.10*brace,0);
      pose("Head",-.08*brace,0,-.10*this.impactSide*brace);
    }
    const vault = input.vault ?? 0;
    const lift = Math.sin(Math.PI*THREE.MathUtils.smoothstep(vault,0,1));
    this.visual.position.y = lift * .91;
    // The helmet projects beyond the hips in the crouch. Set the skates
    // back on approach, then carry the weight forward through the draw.
    const setBack=this.currentState==="faceoff-stance" ? 1 : drawing ?
      THREE.MathUtils.smoothstep(this.drawTime,0,.44) : 0;
    this.visual.position.z=THREE.MathUtils.damp(this.visual.position.z,-.48*setBack,18,dt);
    if (lift>.001) {
      for (const [side,offset] of [["L",.12],["R",-.12]] as const) {
        const knee=Math.sin(Math.PI*THREE.MathUtils.clamp(vault+offset,0,1))*lift;
        pose("Thigh."+side,-.83*knee,0,side==="L"?.32*knee:-.32*knee);
        pose("Shin."+side,1.09*knee,0,0);
      }
      this.visual.rotateY(.69*lift);
      pose("Chest",.32*lift,0,.16*lift);
      const freeHand = this.bones.get("Hand.L");
      if (freeHand) {
        const hand=this.visual.worldToLocal(freeHand.getWorldPosition(new THREE.Vector3()));
        const rail=this.visual.worldToLocal(new THREE.Vector3(input.x+.26,1.12,-13.24));
        this.reachArm("L",hand.lerp(rail,lift),new THREE.Vector3(.5,1.05,.21));
      }
    }
    this.catchTime=Math.max(0,this.catchTime-animDt);
    this.passTime = Math.max(0, this.passTime-animDt);
    if (this.passTime > 0 && this.currentState === "play") {
      const age = .46-this.passTime;
      const load = Math.sin(Math.PI*age/.46);
      const shift = age<.2 ? -Math.sin(Math.PI*age/.2)*.08 : Math.sin(Math.PI*(age-.2)/.26)*.12;
      pose("Spine",0,0,shift*source.hs);
      pose("Pelvis",0,shift*source.hs*.85,0);
      pose("Forearm.R",-.09*load,shift*source.hs*.62,0);
      const towardStick = this.passDirection.x*Math.cos(source.yaw)-this.passDirection.z*Math.sin(source.yaw);
      pose("Chest", .08*load, .16*load*towardStick*source.hs, 0);
      const sweep=THREE.MathUtils.smoothstep(age,0,.17)*-.16+
        THREE.MathUtils.smoothstep(age,.14,.31)*.46-THREE.MathUtils.smoothstep(age,.31,.46)*.30;
      pose("UpperArm.R",-.12*load,.12*sweep,0);
      pose("Hand.R",0,.35*sweep,.22*sweep);

    }
    if(this.catchTime>0){
      const give=Math.sin(this.catchTime/.36*Math.PI);
      pose("Chest",.09*give,.18*this.catchSide*give,0);
      pose("Hand.R",0,.26*this.catchSide*give,.11*give);
      pose("Forearm.L",.18*give,0,.14*give);pose("Forearm.R",.14*give,0,.10*give);
    }
    const st=this.currentState;
    if(this.blockTime>0 && st==="play"){
      const age=.98-this.blockTime;
      const seal=THREE.MathUtils.smoothstep(age,0,.29)*(1-THREE.MathUtils.smoothstep(age,.56,.98));
      this.adjustHipHeight(-.32*seal,seal);
      pose("Spine",.15*seal,0,-.13*seal);
      pose("Chest",.07*seal,.16*seal,0);
      pose("Head",-.12*seal,0,.08*seal);
      pose("UpperArm.R",-.16*seal,.12*seal,0);
    }
    if (this.role === "skater" && st === "play" && !drawing && (this.busy <= 0 || wrist)) {
      const forward=(1-retreat)*ease(source.speed,.7,4);
      const stroke=this.active?.getClip().name.endsWith("Stride") ? .84*forward*(1-this.glide)*this.active.getEffectiveWeight() : 0;
      const bank=THREE.MathUtils.clamp(angularSpeed*source.hs*.35,-1,1)*forward;
      this.edgeLean=THREE.MathUtils.damp(this.edgeLean,bank,7,animDt);
      if (lift < .001 && (!handling || this.catchTime>0)) {
        this.adjustHipHeight(.075*this.glide+.038*stroke-.035*Math.abs(this.edgeLean),0,stroke,this.edgeLean,0,.045*stroke);
        pose("Spine",.045*stroke,0,-.18*this.edgeLean);
        pose("Chest",-.06*stroke,0,0);
        pose("Head",-.055*stroke,0,.09*this.edgeLean);
      }
      const cross = THREE.MathUtils.clamp(angularSpeed,-2,2)*Math.min(1,source.speed/4);
      const stride=this.active?.getClip();
      const edge=stride && stride.name.endsWith("Stride") && this.active
        ? Math.sin(2*Math.PI*this.active.time/stride.duration)*(1-this.glide)*Math.min(1,source.speed/3) : 0;
      // On a sustained turn the outside skate crosses the inside runner.
      // Phase-lock the transfer to the loaded stride rather than wall time.
      const tilt=this.edgeLean;
      const transfer=stroke*Math.abs(tilt);
      const swing=.5+.5*edge;
      const outside=tilt>0 ? "L" : "R";
      const inside=tilt>0 ? "R" : "L";
      pose("Thigh."+outside,-.18*transfer*swing,.12*tilt*swing,.32*tilt*swing);
      pose("Shin."+outside,.29*transfer*swing,0,0);
      pose("Foot."+outside,-.18*transfer*swing,0,-.13*tilt*swing);
      pose("Thigh."+inside,.16*transfer*swing,0,-.19*tilt*stroke);
      pose("Chest",-.06*transfer,.16*tilt,-.14*tilt);
      pose("Pelvis",.045*retreat,.055*edge,.065*edge);
      if(retreat>.01) {
        // Keep the knees out in a backward C-cut, with one skate recovering under the hip.
        const arc=.065*retreat;
        pose("Thigh.L",-.11*retreat,-arc*(1+edge),arc);
        pose("Thigh.R",-.11*retreat,arc*(1-edge),-arc);
        pose("Head",-.055*retreat,0,0);
      }
      pose("Chest",0,-cross*.055-.04*edge,-.045*edge);
      pose("Head",-.045*this.glide, cross*.08,0);
      pose("Spine", -.23*this.glide, 0, THREE.MathUtils.clamp(angularSpeed*.035,-.12,.12)*Math.min(1,source.speed/3));
    }
    // Read the carrier's projected lane. Load the inside edge before contact,
    // then extend the stick while the opposite shoulder counterbalances.
    const free=this.role==="skater" && st==="play" && this.busy<=0 && !handling && lift<.001;
    const angle=(input.challengeBearing??source.yaw)-source.yaw;
    const close=1-ease(input.challengeGap??8,.95,4.4);
    const facing=ease(Math.cos(angle),-.35,.65);
    this.challengeWeight=THREE.MathUtils.damp(this.challengeWeight,free ? close*facing : 0,8,animDt);
    this.challengeSide=THREE.MathUtils.damp(this.challengeSide,Math.sin(angle)*source.hs,9,animDt);
    if(free && this.challengeWeight>.008){
      const w=this.challengeWeight, side=this.challengeSide;
      this.adjustHipHeight(-.095*w);
      pose("Spine",.13*w,.17*side*w,0);
      pose("Chest",-.04*w,.22*side*w,-.14*side*w);
      pose("Head",-.18*w,.11*side*w,0);
      pose("UpperArm.R",-.27*w,.18*side*w,0);
      pose("Forearm.R",-.16*w,0,.11*side*w);
      pose("Thigh.L",-.12*w,0,.13*w);
      pose("Thigh.R",-.12*w,0,-.13*w);
    }
    if(this.role==="skater" && st==="play")this.stickCycle+=animDt*(4.8+Math.min(3,source.speed*.36));
    if(free && input.hasPuck){
      const sweep=Math.sin(this.stickCycle+this.offset*6);
      pose("Chest",.045,-.13*sweep,.055*sweep);
      pose("UpperArm.R",-.06,.16*sweep,.10*sweep);
      pose("Hand.R",.04,.18*sweep,-.08*sweep);
    }
    const crowding=1-THREE.MathUtils.smoothstep(input.pressure??4,.85,2.5);
    const shield=input.hasPuck && st==="play" && input.pressureBearing!==undefined
      ? -Math.sin(input.pressureBearing-source.yaw)*crowding*(input.nearBoards?1:.64) : 0;
    this.shieldLean=THREE.MathUtils.damp(this.shieldLean,shield,9,animDt);
    if(Math.abs(this.shieldLean)>.008 && this.role==="skater" && this.busy<=0){
      pose("Pelvis",0,.08*this.shieldLean,.07*this.shieldLean);
      pose("Chest",.085*Math.abs(this.shieldLean),-.17*this.shieldLean,-.12*this.shieldLean);
      pose("Head",-.055*Math.abs(this.shieldLean),.12*this.shieldLean,.045*this.shieldLean);
    }
    if(this.role==="skater"){
      const close=1-ease(input.pressure??3,.85,1.65);
      const engaged=free && (input.creaseDuel || input.nearBoards);
      this.tieWeight=THREE.MathUtils.damp(this.tieWeight,engaged ? close : 0,9,animDt);
      this.tieSide=THREE.MathUtils.damp(this.tieSide,Math.sin((input.pressureBearing??source.yaw)-source.yaw)*source.hs,8,animDt);
      if(this.tieWeight>.015 && free){
        const w=this.tieWeight,side=this.tieSide;
        // Widen the base, lead with the near shoulder, then free the lower hand.
        const shift=w*(.78+.22*Math.cos(this.motionTime*5+this.offset));
        pose("Thigh.L",-.17*w,0,.14*w);
        pose("Thigh.R",-.17*w,0,-.14*w);
        pose("Shin.L",.19*w,0,0);pose("Shin.R",.19*w,0,0);
        pose("Chest",.16*w,.18*side*shift,.21*side*w);
        pose("UpperArm."+ (side>0?"L":"R"),-.24*shift,.14*side*w,.16*side*w);
        pose("Head",-.14*w,-.13*side*w,-.12*side*w);
      }
    }
    if(this.role==="official" && st==="play"){
      this.refRetreat=THREE.MathUtils.damp(this.refRetreat,input.leavingDot?1:0,7,animDt);
      const bearing=Math.atan2(input.puckX-input.x,input.puckZ-input.z)-source.yaw;
      pose("Head",-.04,.52*Math.sin(bearing),0);
      pose("Chest",.07+.13*this.refRetreat,.18*Math.sin(bearing),0);
      if(this.refRetreat>.01){
        const push=this.refRetreat*Math.sin(this.motionTime*8.5);
        pose("Thigh.L",-.13*push,0,.13*this.refRetreat);
        pose("Thigh.R",.13*push,0,-.13*this.refRetreat);
        pose("UpperArm.R",.26*this.refRetreat,0,0);
      }
    }
    if(this.role==="goalie" && st==="play"){
      this.reboundAge=Math.min(1,this.reboundAge+animDt);
      this.outletAge=Math.min(1,this.outletAge+animDt);
      const post=Math.sign(input.x)*input.puckX>25 && Math.abs(input.puckZ)<7 && Math.abs(input.x)>22;
      this.postSeal=THREE.MathUtils.damp(this.postSeal,post ? 1 : 0,8,animDt);
      this.maskLean=THREE.MathUtils.damp(this.maskLean,input.screened ? Math.sign(input.puckZ-input.z||1) : 0,6,animDt);
      const side=Math.sign((input.puckZ-input.z)*Math.sign(input.x)||1);
      pose("Head",-.07*this.postSeal,.24*this.maskLean,-.23*this.maskLean);
      pose("Chest",.10*this.postSeal,0,-.17*this.maskLean);
      if(this.postSeal>.01){
        const w=this.postSeal;
        pose("Thigh."+(side>0?"L":"R"),-.27*w,0,.22*side*w);
        pose("Shin."+(side>0?"L":"R"),.44*w,0,0);
        pose("UpperArm."+(side>0?"L":"R"),.14*w,0,-.12*side*w);
      }
      if(this.reboundAge<1){
        const drive=Math.sin(Math.PI*this.reboundAge)*(1-this.reboundAge);
        pose("Pelvis",.09*drive,0,-.2*this.reboundSide*drive);
        pose("Thigh."+(this.reboundSide>0?"R":"L"),-.4*drive,0,0);
        pose("Shin."+(this.reboundSide>0?"R":"L"),.50*drive,0,0);
      }
      if(this.outletAge<1){
        const sweep=Math.sin(2*Math.PI*this.outletAge)*(1-this.outletAge);
        pose("Chest",.12*Math.abs(sweep),.35*sweep,0);
        pose("UpperArm.R",-.27*sweep,0,0);pose("Hand.R",0,.22*sweep,0);
      }
    }
    if(st==="official-holding" || st==="official-roughing"){
      const holding=st==="official-holding";
      this.reachArm("R",new THREE.Vector3(holding?-.035:-.17,holding?1.28:1.54,.43),new THREE.Vector3(-.50,1.09,.32));
      if(holding)this.reachArm("L",new THREE.Vector3(.046,1.26,.42),new THREE.Vector3(.48,1.07,.31));
      pose("Head",.035*Math.sin(this.motionTime*5),0,0);
    } else if(st==="official-drop" || input.holdingPuck || st==="faceoff-stance" || drawing){
      if(st==="official-drop" || input.holdingPuck){
        pose("Spine",st==="official-drop"?.23:.04,0,-.045);
        const release=this.officialRelease>0 ? 1-this.officialRelease/.55 : 0;
        const down=Math.sin(Math.PI*release);
        this.reachArm("R",new THREE.Vector3(-.14-.16*down,1.01-.14*down,.50-.07*down),new THREE.Vector3(-.35,1.16,.30));
        const wrist=this.bones.get("Hand.R");
        if(wrist?.parent && this.palmBasis){
          this.saveRotation(wrist);
          const fingerLine=wrist.getWorldPosition(new THREE.Vector3()).sub(wrist.parent.getWorldPosition(new THREE.Vector3()));
          const handYaw=Math.atan2(fingerLine.x,fingerLine.z);
          const level=new THREE.Quaternion().setFromEuler(new THREE.Euler(.42*down,handYaw,-.48*down,"YXZ"));
          const fore=wrist.parent;
          const local=fore.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(level).multiply(this.palmBasis);
          const axis=wrist.position.clone().normalize();
          const delta=local.clone().multiply(wrist.quaternion.clone().invert());
          if(delta.w<0)delta.set(-delta.x,-delta.y,-delta.z,-delta.w);
          const twist=2*Math.atan2(delta.x*axis.x+delta.y*axis.y+delta.z*axis.z,delta.w);
          this.saveRotation(fore);
          fore.rotateOnAxis(axis,THREE.MathUtils.clamp(twist*.58,-1.1,1.1));
          wrist.quaternion.copy(fore.getWorldQuaternion(new THREE.Quaternion()).invert()).multiply(level).multiply(this.palmBasis);
        }
      } else {
        if(!drawing) this.drawDot.set(input.puckX,.038,input.puckZ);
        const phase=drawing ? 1-this.drawTime/.44 : 0;
        const pull=THREE.MathUtils.smoothstep(phase,.08,.64);
        const recover=THREE.MathUtils.smoothstep(phase,.62,1);
        const load=1-recover;
        this.adjustHipHeight(-.085*load,0,0,0,0,.16*load);
        const anchor=source.hs>0?"R":"L";
        pose("Thigh."+anchor,-.12*load,source.hs*.07*pull*load,0);
        pose("Shin."+anchor,.13*load,0,0);
        pose("Pelvis",0,source.hs*.12*pull*load,0);
        pose("Spine",.075*load,0,0);
        pose("Chest",-.065*load,source.hs*(.14+.23*pull)*load,0);
        const readyLean=(.18+.055*this.offset)*load;
        pose("Spine",0,0,source.hs*.105*pull*load);
        pose("Head",readyLean*.32+.08*pull*load,source.hs*(.12-.20*pull)*load,0);
        pose("UpperArm.R",-.10*pull*load,0,-.09*pull*load);

      }
    } else if(st==="faceoff-ready" && this.role==="skater"){
      const near=1-THREE.MathUtils.smoothstep(Math.hypot(input.puckX-input.x,input.puckZ-input.z),3,10);
      pose("Spine",.12*near,0,0);
      pose("Chest",0,.09*source.hs*near,0);
      pose("Head",-.08*near,0,0);
    } else if(this.role==="skater" && (st==="bench-reach" || st==="fist-bump")){
      const rail=this.visual.worldToLocal(new THREE.Vector3(input.x,1.24,-13.2));
      const side=rail.x>0 ? "L" : "R";
      this.reachArm(side,rail,new THREE.Vector3(side==="L" ? .56 : -.56,1.03,.21));
    } else if(this.role==="skater" && st==="hug"){
      this.reachArm("L",new THREE.Vector3(.24,1.52,.49),new THREE.Vector3(.5,1.39,.16));
      pose("Chest",.075,0,0);
    } else if(this.role==="skater" && st==="bench-ready"){
      const track=THREE.MathUtils.clamp(Math.atan2(input.puckX-input.x,Math.max(2,input.puckZ-input.z)),-1,1);
      pose("Spine",.08,0,0);
      pose("Head",-.10,.32*track,0);
      pose("UpperArm.L",-.16,0,.10);
    } else if(this.role==="skater" && st==="seated"){
      const track=Math.atan2(input.puckX-input.x,Math.max(2,input.puckZ-input.z));
      const breath=Math.sin(this.motionTime*1.4+this.offset*9);
      pose("Chest",.12+.035*breath,.13*track,0);
      pose("Head",-.08,.34*track,0);
      pose("UpperArm.L",-.08-.04*this.offset,0,.04);
      pose("Forearm.R",.10+.035*breath,0,0);
    } else if(this.role==="coach" && st!=="coach-review"){
      const scan=Math.atan2((input.lookX??input.puckX)-input.x,Math.max(1,(input.lookZ??input.puckZ)-input.z));
      pose("Head",.025,.48*scan,0);
      pose("Chest",.045,.15*scan,0);
      if(st==="coach-point"){
        this.reachArm("R",new THREE.Vector3(-.22+.28*Math.sin(scan),1.32,.55),new THREE.Vector3(-.48,1.08,.12));
      }else if(st==="coach-clap"){
        const apart=.055+.095*(.5+.5*Math.cos(this.motionTime*11));
        for(const hand of ["L","R"] as const){
          const sign=hand==="L"?1:-1;
          this.reachArm(hand,new THREE.Vector3(sign*apart,1.29,.36),new THREE.Vector3(sign*.42,1.06,.11));
        }
      }
    } else if(this.role==="goalie" && this.busy<=0){
      const depth=Math.hypot(input.puckX-input.x,input.puckZ-input.z);
      const set=1-THREE.MathUtils.smoothstep(depth,6,21);
      const slide=THREE.MathUtils.clamp((input.vx*Math.cos(source.yaw)-input.vz*Math.sin(source.yaw))/3,-1,1);
      const weight=Math.abs(slide)*set;
      const square=Math.sin(Math.atan2(input.puckX-input.x,input.puckZ-input.z)-source.yaw);
      pose("Head",-.06*set,.32*square,0);
      pose("Forearm.L",-.09*set,.045*square,.075*set);
      pose("Pelvis",.04*set,0,-.065*slide*set);
      pose("Thigh."+(slide>0 ? "R" : "L"),-.12*weight,0,.065*slide*set);
      pose("Spine",.12*set,0,-.09*slide);
      pose("UpperArm.L",-.07*set,0,.09*set);
      pose("UpperArm.R",-.05*set,0,-.07*set);
    } else if(this.role==="goalie" && this.busy>0){
      const a=this.active, u=a ? a.time/a.getClip().duration : 0;
      const extension=Math.sin(Math.PI*THREE.MathUtils.clamp(u,0,1));
      pose("Spine",.06*extension,0,this.saveSide*.19*extension);
      const reaching=this.saveSide>0 ? "L" : "R";
      const pushLeg=this.saveSide>0?"R":"L";
      const low=1-THREE.MathUtils.smoothstep(this.saveHeight,.28,.76);
      pose("Thigh."+pushLeg,-.19*extension*low,0,-this.saveSide*.12*extension);
      pose("Shin."+pushLeg,.20*extension*low,0,0);
      pose("Chest",.12*low*extension,.08*this.saveSide*extension,0);
      pose("UpperArm."+reaching,-(.07+.17*this.saveHeight)*extension,0,this.saveSide*.13*extension);
      pose("Head",-.08*extension,.10*this.saveSide*extension,0);
    }
    if(this.role==="goalie" && st==="play" && this.setWeight>.005){
      // Narrow the five-hole and present both gloves as the shooter loads.
      const w=this.setWeight;
      this.adjustHipHeight(-.11*w);
      pose("Chest",.14*w,0,0);
      pose("Head",-.12*w,0,0);
      pose("UpperArm.L",-.19*w,0,.13*w);
      pose("UpperArm.R",-.15*w,0,-.10*w);
      pose("Forearm.L",-.17*w,0,.07*w);
    }
    this.updateOverlay(animDt);
    // Clearance for authored clips as well as procedural grip corrections.
    if ((this.role==="skater" || this.role==="goalie") && (st==="play" || drawing || this.busy>0)) {
      const chest=this.bones.get("Chest");
      if(chest){
        const center=this.visual.worldToLocal(chest.getWorldPosition(new THREE.Vector3()));
        for(const side of ["L","R"] as const){
          const hand=this.bones.get("Hand."+side);
          if(!hand)continue;
          const glove=this.visual.worldToLocal(hand.getWorldPosition(new THREE.Vector3()));
          const dy=(glove.y-center.y)/.30,dx=(glove.x-center.x)/.22;
          const front=Math.sqrt(Math.max(0,1-dy*dy-dx*dx))*.18;
          if(front>.025 && glove.z>center.z-.10 && glove.z<center.z+front){
            glove.z=center.z+front;
            this.reachArm(side,glove,new THREE.Vector3(center.x+(side==="L"?.34:-.34),glove.y-.09,center.z+.11));
          }
        }
      }
    }
    // Filter clip and procedural rotations before planting skates and solving
    // the two-hand grip. The equipment then follows the displayed pose exactly.
    const smoothing=1-Math.exp(-animDt*(handling?25:16));
    for(const joint of this.filteredJoints){
      const previous=this.displayedPose.get(joint);
      if(!previous)this.displayedPose.set(joint,joint.quaternion.clone());
      else{
        this.saveRotation(joint);
        previous.slerp(joint.quaternion,smoothing);
        joint.quaternion.copy(previous);
      }
    }
    if(this.role==="skater" && (st==="play" || st==="faceoff-ready" || st==="faceoff-stance") && lift<.001 && this.runners.length){
      let lowest=Infinity;
      for(const runner of this.runners){
        runner.bone.updateWorldMatrix(true,false);
        lowest=Math.min(lowest,lowestContact(runner.points,runner.bone.matrixWorld));
      }
      this.visual.position.y+=THREE.MathUtils.clamp(.002-lowest,-.25,.25);
    }
    if(this.role==="skater" && (st==="faceoff-stance" || st==="faceoff-ready" || drawing ||
      st==="play" && lift<.001 && (this.busy<=0 || handling || input.hasPuck))){
      const faceoff=st==="faceoff-stance" || drawing;
      const target=drawing ? this.drawDot.clone() : new THREE.Vector3(input.puckX,.026,input.puckZ);
      target.y=.026;
      if(faceoff){
        const yaw=drawing?this.drawYaw:source.yaw;
        target.x+=.22*Math.cos(yaw)-.22*Math.sin(yaw);
        target.z-=.22*Math.sin(yaw)+.22*Math.cos(yaw);
      }
      const shotLift=wrist ? .30*ease(age,WRIST_RELEASE,.68)*(1-ease(age,.68,WRIST_END)) :
        this.shotTime>0 ? .28*Math.sin(Math.PI*(1-this.shotTime/this.shotLength)) : 0;
      if(drawing)target.z-=.16*Math.sin(Math.PI*this.drawTime/.44)*Math.cos(this.drawYaw);
      this.playingGrip(target,faceoff,input.hasPuck || !!input.expectingPass,shotLift,input,dt);
    }
    if (this.role === "skater" && st === "play" && !drawing && this.busy <= 0) {
      const look = Math.atan2(input.puckX-input.x, input.puckZ-input.z)-source.yaw;
      pose("Head", .1*this.glide, input.hasPuck ? 0 : Math.sin(look)*.36, 0);
    }
  }
  dispose() {
    this.released = true;
    this.faceMaterial?.dispose();
    this.personalMaterials.forEach(m=>m.dispose());
    this.wristCuff?.dispose();
    this.wristFabric?.dispose();
    this.letteringMap?.dispose();
    this.lettering?.dispose();
    if (this.visual) {
      this.mixer?.stopAllAction();
      this.mixer?.uncacheRoot(this.visual);
      this.skeletons.forEach(skeleton => skeleton.dispose());
      this.visual.removeFromParent();
    }

    this.driver.dispose();
  }
}
