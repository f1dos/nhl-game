import * as THREE from "three";
import {complexion} from "./equipmentFinish";
import {FacialRelief} from "./facialRelief";
import {contours,sculpt,fairSkin} from "./facialContours";
import {RinkExpression,type FaceAction} from "./rinkExpression";
import {formJaw,jawLayout,moveJaw} from "./jawSurface";
import faceData from "../assets/match-night/player-faces.json";
import pages from "../assets/match-night/face-pages.json";

// Keep only the four-face pages used by live rigs in GPU memory. The small
// atlas remains visible until a replacement has decoded, even mid-change.
const resident=new Map<number,{texture:THREE.Texture;loaded:Promise<THREE.Texture>;refs:number}>();
function acquire(page:number){
  let slot=resident.get(page);
  if(!slot){
    const texture=new THREE.Texture();
    texture.flipY=false;texture.colorSpace=THREE.SRGBColorSpace;
    texture.anisotropy=4;
    const img=new Image();
    img.src=pages[page];
    const loaded=img.decode().then(()=>{
      texture.image=img;texture.needsUpdate=true;
      return texture;
    });
    slot={texture,loaded,refs:0};
    resident.set(page,slot);
  }
  slot.refs++;
  return slot;
}
function release(page:number){
  const slot=resident.get(page);
  // The ice and bench swap slots in one JS task. Keep the decoded page
  // until both sides of that change have claimed their new player.
  if(slot && --slot.refs===0)queueMicrotask(()=>{
    if(!slot.refs && resident.get(page)===slot){slot.texture.dispose();resident.delete(page)}
  });
}
import {surfaceLayout,refineHead,animateEdges,skinDetail} from './headDetail';

// The same topology fits every player. Five bytes per vertex encode bind-space
// XYZ and portrait UV. Only the players currently in the arena are expanded.
export async function loadHeadSurfaces() {
  const response = await fetch(new URL("../assets/match-night/player-heads.bin", import.meta.url));
  if (!response.ok) throw new Error("Could not load player head geometry");
  const data = await response.arrayBuffer();
  const header = new DataView(data);
  const count = header.getUint16(0, true), indexCount = header.getUint16(2, true);
  const triangles = new Uint16Array(data, 4, indexCount);
  const vertices = new Uint8Array(data, 4 + indexCount * 2);
  if (vertices.length !== Object.keys(faceData.profiles).length * count * 5)
    throw new Error("Player head geometry does not match the portrait atlas");
  return {count, triangles, vertices};
}
export type HeadSurfaces = Awaited<ReturnType<typeof loadHeadSurfaces>>;

// Upper / lower lid pairs in the same topology used to bake the head atlas.
const eyelids = [
  [246,7],[161,163],[160,144],[159,145],[158,153],[157,154],[173,155],
  [466,249],[388,390],[387,373],[386,374],[385,380],[384,381],[398,382],
] as const;

const tones:THREE.Color[]=[];
for(const [tile,r,g,b] of Object.values(faceData.profiles))tones[tile]=new THREE.Color().setRGB(r,g,b,THREE.SRGBColorSpace);

const apertureRim=[
  [191,95,-.875],[80,88,-.684],[81,178,-.474],[82,87,-.236],[13,14,0],
  [312,317,.236],[311,402,.474],[310,318,.684],[415,324,.875],
] as const;

const lipCorners=[[78,61,191],[308,291,415]] as const;
const apertureSamples=apertureRim.map(([a,b,t])=>({
  a,b,k:Math.abs(t),commissure:t<0?78:308,
  edge:THREE.MathUtils.smoothstep(Math.abs(t),.16,1),
  radius:Math.pow(1-t*t,1.26),
}));

// A line change reassigns ice slots, but each dressed player already had
// their surface fitted for the bench. Share only the immutable neutral fit.
// The atlas belongs to a single match. No resident career-wide geometry.
type RestFace={
  positions:Float32Array; normals:Float32Array; uv:Float32Array; gloss:Float32Array; feature:Float32Array;
  lip:THREE.Vector3; eyes:THREE.Vector4; orbit:THREE.Vector4; uvEye:THREE.Vector4; brow:THREE.Vector4;
  eyeWidth:number; eyeHeight:number; sphere:THREE.Sphere; edges:Float32Array;
  lids:{vertex:number;open:THREE.Vector3;travel:THREE.Vector3}[]; expression:Float64Array;
};
const fitted=new WeakMap<HeadSurfaces,Map<string,RestFace>>();

export class PlayerHead {
  private readonly jawLayout:ReturnType<typeof jawLayout>;
  private readonly jawTone=new THREE.Color();
  // Signed drop of the live chin, including the individual rest profile.
  get chinDrop(){
    return THREE.MathUtils.clamp(1.59-this.positions.getY(152),-.004,.018);
  }
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly positions: THREE.BufferAttribute;
  private readonly uv: THREE.BufferAttribute;
  private readonly finish: THREE.BufferAttribute;
  private readonly rest: THREE.BufferAttribute;
  private readonly feature: THREE.BufferAttribute;
  private readonly browLine=new THREE.Vector4();
  private readonly orbit=new THREE.Vector4();
  private readonly eyeUV=new THREE.Vector4();
  private readonly tension=new THREE.Vector4();
  private lastBrace=0;
  private winceAge=1;
  private lids:RestFace['lids']=[];
  private expression=new Float64Array(0);
  private expressionSize=0;
  private readonly reaction=new RinkExpression();
  private readonly faceLoad=new THREE.Vector4();
  private breath=0;
  private jawSet=0;
  private cheekDrag=0;
  private flareDelay=0;
  private cheekSettle=0;
  private gazeLead=0;
  private jawShift=0;
  private glanceTimer=0;
  private glanceBias=0;
  private blinkIn=0;
  private microSeed=0;
  private readonly lipLine=new THREE.Vector3();
  private readonly strain=new THREE.Vector2();
  private squint=0;
  private cheer=0;
  private effort=0;
  private gazeX=0;
  private gazeY=0;
  private eyeWidth=0;
  private eyeHeight=0;
  private readonly eyes=new THREE.Vector4();
  private readonly glance=new THREE.Vector2();
  private readonly traits=new THREE.Vector4();
  private edges:Float32Array=new Float32Array();
  private lastTime:number|undefined;
  private blink=0;
  private blinkPeriod=4;
  private blinkPhase=0;
  private readonly bindToHead: THREE.Matrix4;
  private readonly mirror = new THREE.Matrix4().makeScale(-1, 1, 1).setPosition(-.074, 0, 0);

  private page=-1;
  private tile=-1;
  private readonly relief=new FacialRelief();
  private readonly uvDetail=new THREE.Vector4(1,1,0,0);
  constructor(private readonly data: HeadSurfaces, private readonly atlas: THREE.Texture, equipment: THREE.Object3D, joint: number,private readonly staff=false, pores?:THREE.Texture) {
    const geometry = new THREE.BufferGeometry();
    const layout=surfaceLayout(data.triangles,data.count);
    const details=contours(data.triangles,data.count);
    this.jawLayout=jawLayout(details.faces,data.count+(layout.pairs.length+details.pairs.length)/2);
    const size=this.jawLayout.size;
    this.positions = new THREE.BufferAttribute(new Float32Array(size * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.uv = new THREE.BufferAttribute(new Float32Array(size * 2), 2);
    geometry.setAttribute("position", this.positions);
    geometry.setAttribute("uv", this.uv);
    this.finish=new THREE.BufferAttribute(new Float32Array(size),1);
    geometry.setAttribute("faceGloss",this.finish);
    this.rest=new THREE.BufferAttribute(new Float32Array(size*3),3);
    this.feature=new THREE.BufferAttribute(new Float32Array(size),1);
    geometry.setAttribute('restSkin',this.rest);
    geometry.setAttribute('openingId',this.feature);
    geometry.setIndex(new THREE.BufferAttribute(this.drawIndices(),1));
    geometry.setDrawRange(0,this.jawLayout.faces.length);
    const material=new THREE.MeshStandardMaterial({map:atlas,roughness:.63});
    material.onBeforeCompile=shader=>{
      shader.vertexShader="varying vec3 faceBind;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nfaceBind=position;");
      shader.fragmentShader="varying vec3 faceBind;\n"+shader.fragmentShader.replace("#include <color_fragment>",`
        #include <color_fragment>
        float temple=smoothstep(.04,.087,abs(faceBind.x+.037));
        float shade=smoothstep(1.678,1.744,faceBind.y+temple*.018);
        float neck=1.-smoothstep(1.565,1.608,faceBind.y);
        diffuseColor.rgb*=1.-.32*shade-.275*neck-.115*temple;
        diffuseColor.rgb*=vec3(1.027,.963,.917);
      `);
      shader.vertexShader="attribute float faceGloss; varying float skinGloss;\n"+shader.vertexShader
        .replace("#include <begin_vertex>","#include <begin_vertex>\nskinGloss=faceGloss;");
      shader.fragmentShader="varying float skinGloss;\n"+shader.fragmentShader
        .replace("#include <roughnessmap_fragment>","#include <roughnessmap_fragment>\nroughnessFactor=mix(.69,.20,max(0.,skinGloss));");
      shader.uniforms.faceLoad={value:this.faceLoad};
      shader.uniforms.pageTransform={value:this.uvDetail};
      shader.uniforms.jawTone={value:this.jawTone};
      shader.uniforms.maturity={value:this.staff?1:0};
      shader.vertexShader="uniform vec4 pageTransform;\n"+shader.vertexShader.replace("#include <uv_vertex>",
        "#include <uv_vertex>\nvMapUv=vMapUv*pageTransform.xy+pageTransform.zw;");
      shader.uniforms.orbitSize={value:this.orbit};
      shader.uniforms.eyeSamples={value:this.eyeUV};
      shader.uniforms.eyeOffset={value:.014/faceData.columns};
      if(pores)complexion(shader,pores);
      skinDetail(shader,this.eyes,this.glance,this.traits,this.lipLine,this.strain,this.browLine,this.tension);
      this.relief.install(shader);
    };
    this.mesh = new THREE.Mesh(geometry,material);
    this.mesh.receiveShadow=true;
    this.mesh.name = "Player likeness";
    this.mesh.renderOrder=-.71; // Keep opaque face programs contiguous across both teams.
    this.mesh.onBeforeRender=()=>{if(!this.deferSurface)this.relief.project(1000)};
    this.mesh.visible = false;
    this.mesh.matrixAutoUpdate = false;
    if(staff){
      this.bindToHead=new THREE.Matrix4().makeTranslation(.037,-1.528,-.303);
      equipment.add(this.mesh);
    }else{
      const carrier=equipment as THREE.SkinnedMesh;
      this.bindToHead = carrier.skeleton.boneInverses[joint].clone().multiply(carrier.bindMatrix);
      carrier.skeleton.bones[joint].add(this.mesh);
    }
  }

  assign(tile: number, variation: number | undefined, mirrored: boolean) {
    const {count, vertices} = this.data;
    const vary = (shift:number) => variation === undefined ? 0 : (((variation >>> shift) & 255) / 255 - .5);
    const breadth = vary(0)*.076, length = vary(8)*.052, nose = vary(16)*.010, jaw = vary(24)*.114;
    this.jawTone.copy(tones[tile]);
    const col = tile % faceData.columns, row = Math.floor(tile / faceData.columns);
    if(this.tile!==tile){
      this.tile=tile;
      this.relief.assign(tile);
      const old=this.page;
      this.page=Math.floor(tile/4);
      this.mesh.material.map=this.atlas;
      this.uvDetail.set(1,1,0,0);
      const page=acquire(this.page);
      const attach=(tex:THREE.Texture)=>{
        if(this.tile!==tile || resident.get(this.page)!==page)return;
        const k=128*255/(127*512);
        this.uvDetail.set(k*faceData.columns,k*faceData.rows,
          (tile%2)*.5+.5/512-k*(col+.5/128),Math.floor((tile%4)/2)*.5+.5/512-k*(row+.5/128));
        this.mesh.material.map=tex;
      };
      if(page.texture.image)attach(page.texture);
      else page.loaded.then(attach).catch(()=>{/* Keep the atlas if decoding fails. */});
      release(old);
    }
    this.blink=this.lastBrace=0;this.winceAge=1;
    this.tension.set(0,0,0,0);
    this.effort=this.breath=this.squint=0;
    this.gazeX=this.gazeY=0;this.glance.set(0,0);
    const tint=(tile*.754877666)%1;
    // These channels are sampled from both eyes and the chin on import.
    // The slot number controls blink timing only, never the iris or beard.
    const [beard,cast,value,smile]=faceData.features[tile];
    const warm=cast/255,light=.36+value/145;
    this.traits.set((.049+.081*warm)*light,(.14-.067*warm)*light,(.187-.15*warm)*light,beard/255);
    const grin=smile/255;
    const hair=beard/255;
    const mandibularSpan=Math.abs(vertices[tile*count*5+397*5]-vertices[tile*count*5+172*5])*.216/255;
    this.lastTime=undefined;
    this.blinkPeriod=3.45+(tile%17)*.09;
    this.blinkPhase=(tile*.61803398875%1)*this.blinkPeriod;
    this.reaction.reset(this.blinkPhase);
    this.cheekSettle=this.gazeLead=this.cheekDrag=this.flareDelay=this.jawShift=0;
    this.faceLoad.set(0,0,0,0);
    this.microSeed=(tile+1)*277;
    this.glanceTimer=.33+.2*tint;this.glanceBias=this.jawSet=0;
    this.blinkIn=.5+this.blinkPhase;
    this.strain.set(0,0);
    this.cheer=0;
    const mesh=this.mesh;
    this.denseVersion=this.edgeVersion=-1;
    this.positions.clearUpdateRanges();
    mesh.matrix.copy(this.bindToHead);
    if(mirrored)mesh.matrix.multiply(this.mirror);
    mesh.matrixWorldNeedsUpdate=true;
    let fits=fitted.get(this.data);
    if(!fits)fitted.set(this.data,fits=new Map());
    const key=tile+"/"+(variation??"original")+"/"+Number(this.staff);
    const fit=fits.get(key);
    if(fit){
      this.useFit(fit);
      return;
    }
    for(let i=0, j=tile*count*5; i<count; i++,j+=5) {
      const x = -.145 + vertices[j] * .216/255;
      const y = 1.55 + vertices[j+1] * .26/255;
      const z = .235 + vertices[j+2] * .23/255;
      const chin = 1-THREE.MathUtils.smoothstep(y,1.605,1.665);
      const bridge = 1-THREE.MathUtils.smoothstep(Math.hypot(x+.037,y-1.669),.008,.038);
      const underHelmet = this.staff?0:THREE.MathUtils.smoothstep(y,1.732,1.763);
      this.finish.setX(i,i===468 || i===469 ? 1 : .10+.29*bridge+.12*underHelmet);
      const cheek=Math.exp(-(((Math.abs(x+.037)-.048)/.023)**2+((y-1.673)/.021)**2));
      const brow=Math.exp(-(((Math.abs(x+.037)-.03)/.026)**2+((y-1.719)/.009)**2));
      const chinTip=Math.exp(-(((x+.037)/.029)**2+((y-1.603)/.017)**2));
      const temple=THREE.MathUtils.smoothstep(Math.abs(x+.037),.035,.069);
      const hollow=Math.exp(-(((y-1.641)/.019)**2))*temple;
      // Keep width at the mandibular angles. The chin travels on an
      // arc under the lower lip instead of stretching the tip downwards.
      const bone=chin*(-.014+THREE.MathUtils.clamp((mandibularSpan-.123)*.91,-.022,.032))-.031*chinTip;
      // Preserve the photographed cheekbone width but release the masseter
      // and the raised cheek pad of a broad media-day smile.
      const relaxed=grin*THREE.MathUtils.smoothstep(Math.abs(x+.037),.018,.067)
        *Math.exp(-(((y-1.651)/.041)**2));
      const whiskers=hair*(1-THREE.MathUtils.smoothstep(y,1.598,1.636));
      const socket=Math.exp(-(((Math.abs(x+.037)-.033)/.021)**2+((y-1.703)/.011)**2));
      const orbitalRim=Math.exp(-(((Math.abs(x+.037)-.041)/.022)**2+((y-1.696)/.007)**2));
      const alar=Math.exp(-(((Math.abs(x+.037)-.013)/.006)**2+((y-1.661)/.007)**2));
      const jawAngle=temple*Math.exp(-(((y-1.621)/.018)**2));
      // Fit the jaw independently of helmet width, narrowing towards
      // the chin. Preserve the zygomatic arch and the sides of the nose.
      const taper=THREE.MathUtils.smoothstep(Math.abs(x+.037),.013,.064)*
        (1-THREE.MathUtils.smoothstep(y,1.595,1.677));
      const philtrum=Math.exp(-(((x+.037)/.009)**2+((y-1.648)/.009)**2));
      const fold=Math.exp(-(((Math.abs(x+.037)-.018-(1.659-y)*.57)/.006)**2+((y-1.649)/.017)**2));
      this.positions.setXYZ(i,x+(x+.037)*(breadth+jaw*chin+.018*cheek+.023*jawAngle-bone-.033*hollow-.017*temple-.093*relaxed-.032*taper-.009*whiskers),
        y+(y-1.705)*length+.0024*chinTip+.0007*chin-.0042*relaxed-.0005*whiskers,
        z+nose*bridge-.036*underHelmet+.0044*cheek+.0046*brow+.0038*chinTip-.0032*socket-.0038*hollow+.0019*alar+.0016*orbitalRim-.0034*relaxed-.0014*fold-.001*philtrum+.0014*whiskers);
      // Half-texel inset keeps the outermost points inside their own tile.
      this.uv.setXY(i,(col+(.5+127*vertices[j+3]/255)/128)/faceData.columns,
        (row+(.5+127*vertices[j+4]/255)/128)/faceData.rows);
    }
    fairSkin(this.positions,this.data.triangles,count);
    sculpt(this.positions,count);
    this.relaxPortrait();
    this.positions.needsUpdate = this.uv.needsUpdate = true;
    const dense=mesh.geometry.index;
    mesh.geometry.setIndex(new THREE.BufferAttribute(this.data.triangles,1));
    mesh.geometry.computeVertexNormals();
    mesh.geometry.setIndex(dense);
    // The headshot already contains soft shadows under the brows, lip and nose.
    // Retain broad arena lighting without shading those small folds twice.
    const normals=mesh.geometry.getAttribute("normal");
    const broad=new THREE.Vector3(), normal=new THREE.Vector3();
    for(let i=0;i<count;i++){
      broad.set((this.positions.getX(i)+.037)/.095,(this.positions.getY(i)-1.672)/.19,1).normalize();
      normal.fromBufferAttribute(normals,i).lerp(broad,.235).normalize();
      normals.setXYZ(i,normal.x,normal.y,normal.z);
    }
    normals.needsUpdate=true;
    this.lids=[];
    const point=(i:number)=>new THREE.Vector3().fromBufferAttribute(this.positions,i);
    this.eyeWidth=Math.min(point(33).distanceTo(point(133)),point(263).distanceTo(point(362)))*.14;
    this.eyeHeight=Math.min(point(159).distanceTo(point(145)),point(386).distanceTo(point(374)))*.19;
    for(const [up,down] of eyelids){
      this.finish.setX(up,.36);this.finish.setX(down,.44);
      const top=point(up),bottom=point(down),delta=bottom.clone().sub(top);
      this.lids.push({vertex:up,open:top,travel:delta.clone().multiplyScalar(.82)},
        {vertex:down,open:bottom,travel:delta.clone().multiplyScalar(-.18)});
    }
    for(const [iris,up,down] of [[468,159,145],[469,386,374]]){
      const open=point(iris);
      this.lids.push({vertex:iris,open,travel:point(up).lerp(point(down),.82).sub(open)});
    }
    const [a,b]=[point(468),point(469)].sort((u,v)=>u.x-v.x);
    this.eyes.set(a.x,a.y,b.x,b.y);
    // Each side keeps its own natural eyelid span. Track iris colour
    // in the original portrait UVs even after switching to a detail page.
    const span=(i:number,j:number)=>THREE.MathUtils.clamp(Math.abs(point(i).x-point(j).x),.023,.036);
    const height=(i:number,j:number)=>THREE.MathUtils.clamp(point(i).y-point(j).y,.005,.011);
    this.orbit.set(span(33,133),height(159,145),span(263,362),height(386,374));
    this.eyeUV.set(this.uv.getX(468),this.uv.getY(468),this.uv.getX(469),this.uv.getY(469));
    const [lb,rb]=[point(105),point(334)].sort((u,v)=>u.x-v.x);
    this.browLine.set(lb.x,lb.y,rb.x,rb.y);
    const moving=new Set(this.lids.map(q=>q.vertex));
    for(let i=0;i<this.expressionSize;i+=16)moving.add(this.expression[i]);
    const coarse=refineHead(mesh.geometry,this.data.triangles,count,moving);
    for(let i=2;i<coarse.length;i+=6)moving.add(coarse[i]/3);
    const detail=contours(this.data.triangles,count);
    const start=count+surfaceLayout(this.data.triangles,count).pairs.length/2;
    const fine=refineHead(mesh.geometry,this.data.triangles,start,moving,detail);
    // Edges at the lip aperture and eyelids depend on the first ring.
    // Evaluate coarse first to avoid one frame of lag at a blink.
    this.edges=new Float32Array(coarse.length+fine.length);
    this.edges.set(coarse);this.edges.set(fine,coarse.length);
    // Interpolate an aperture only inside the 3 triangle fans. The painted
    // iris never needs to stretch when the player looks over his shoulder.
    const {pairs}=surfaceLayout(this.data.triangles,count);
    this.feature.setX(468,1);this.feature.setX(469,1);this.feature.setX(470,-1);
    for(let i=0;i<pairs.length;i+=2)
      this.feature.setX(count+i/2,(this.feature.getX(pairs[i])+this.feature.getX(pairs[i+1]))*.5);
    for(let i=0;i<detail.pairs.length;i+=2)
      this.feature.setX(start+i/2,(this.feature.getX(detail.pairs[i])+this.feature.getX(detail.pairs[i+1]))*.5);
    this.feature.needsUpdate=true;
    // Normal accumulation must see each surface only once.
    const allIndices=mesh.geometry.index;
    mesh.geometry.setIndex(new THREE.BufferAttribute(this.jawLayout.faces,1));
    formJaw(mesh.geometry,this.jawLayout,this.staff);
    mesh.geometry.setIndex(allIndices);
    this.rest.copyArray(this.positions.array);this.rest.needsUpdate=true;
    this.finish.needsUpdate=true;
    mesh.geometry.computeBoundingSphere();
    mesh.visible = true;
    if(fits.size<64 && !this.staff){
      fits.set(key,{
        positions:new Float32Array(this.rest.array),normals:new Float32Array(normals.array),
        uv:new Float32Array(this.uv.array),gloss:new Float32Array(this.finish.array),
        feature:new Float32Array(this.feature.array),sphere:mesh.geometry.boundingSphere!.clone(),
        eyes:this.eyes.clone(),orbit:this.orbit.clone(),uvEye:this.eyeUV.clone(),lip:this.lipLine.clone(),
        brow:this.browLine.clone(),eyeWidth:this.eyeWidth,eyeHeight:this.eyeHeight,
        expression:this.expression.slice(0,this.expressionSize),lids:this.lids,edges:this.edges
      });
    }
  }

  private useFit(f:RestFace){
    const g=this.mesh.geometry;
    if(!g.hasAttribute('normal'))g.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(f.normals.length),3));
    const normal=g.getAttribute('normal') as THREE.BufferAttribute;
    normal.copyArray(f.normals);normal.needsUpdate=true;
    this.positions.copyArray(f.positions);this.rest.copyArray(f.positions);
    this.finish.copyArray(f.gloss);this.feature.copyArray(f.feature);this.uv.copyArray(f.uv);
    this.positions.needsUpdate=this.rest.needsUpdate=this.finish.needsUpdate=this.feature.needsUpdate=this.uv.needsUpdate=true;
    this.lipLine.copy(f.lip);this.eyes.copy(f.eyes);this.orbit.copy(f.orbit);
    this.eyeUV.copy(f.uvEye);this.browLine.copy(f.brow);
    this.eyeWidth=f.eyeWidth;this.eyeHeight=f.eyeHeight;
    this.lids=f.lids;this.edges=f.edges;
    if(this.expression.length<f.expression.length)this.expression=new Float64Array(this.data.count*16);
    this.expression.set(f.expression);this.expressionSize=f.expression.length;
    (g.boundingSphere??=new THREE.Sphere()).copy(f.sphere);
    this.mesh.visible=true;
  }

  private relaxPortrait() {
    const point=(i:number)=>new THREE.Vector3().fromBufferAttribute(this.positions,i);
    // Neutral posing for a compressed portrait. Keep the canthi in place.
    // The apex of the cornea belongs just behind the plane of the eyelids.
    for(const [j,[top,base]] of eyelids.entries()){
      const a=point(top),b=point(base),d=a.y-b.y;
      const target=[.0035,.0066,.0087,.0098,.0092,.0071,.0039][j%7];
      const adjust=THREE.MathUtils.clamp((target-d)*.51,-.0015,.0021);
      this.positions.setY(top,a.y+.71*adjust);
      this.positions.setY(base,b.y-.29*adjust);
    }
    for(const [iris,up,down] of [[468,159,145],[469,386,374]]){
      const p=point(iris),a=point(up),b=point(down);
      this.positions.setXYZ(iris,p.x,.53*a.y+.47*b.y,(a.z+b.z)*.5+.00083);
    }
    const upper=point(13), lower=point(14), left=point(61), right=point(291);
    const lip=upper.clone().lerp(lower,.5);
    const halfWidth=Math.max(.018,Math.abs(right.x-left.x)*.5);
    const eyeSpan=Math.abs(point(468).x-point(469).x);
    // The lifted corners in a media-day smile also lift the outer cheek.
    // Unwind them separately, retaining the player's natural asymmetry.
    const leftHigh=Math.max(0,left.y-lip.y+.0036);
    const rightHigh=Math.max(0,right.y-lip.y+.0036);
    const leftIsNegative=left.x<right.x;
    const gap=Math.max(0,upper.y-lower.y);
    // The atlas keeps each player's own lip texture. Roll the raised corners
    // and adjacent cheek tissue down together; closing just the inner lip
    // leaves a photographic grin running sideways through the cheeks.
    for(let i=0;i<this.data.count;i++){
      const x=this.positions.getX(i), y=this.positions.getY(i);
      const lateral=(x-lip.x)/halfWidth;
      const height=y-lip.y;
      const rise=(lateral<0)===leftIsNegative ? leftHigh : rightHigh;
      const horizontal=Math.exp(-Math.pow((Math.abs(lateral)-.96)/.57,2));
      const cheek=Math.exp(-Math.pow((height-rise)/.021,2));
      const lowerFace=Math.exp(-Math.pow(height/.021,2));
      const widthExcess=Math.max(0,halfWidth-eyeSpan*.39);
      const tuck=Math.sign(lateral)*Math.min(.0065,widthExcess)*horizontal*lowerFace;
      const closure=Math.max(-.5,Math.min(.5,height/Math.max(.0001,gap)))*gap*
        Math.exp(-Math.pow(lateral/.75,4)-Math.pow(height/.012,2));
      this.positions.setXY(i,x-tuck,y-Math.min(.02,rise+.0026)*horizontal*cheek-closure);
    }
    // No exposed strip of teeth between the two inner lip edges at rest.
    const upperLip=[191,80,81,82,13,312,311,310,415];
    const lowerLip=[95,88,178,87,14,317,402,318,324];
    // Both sides of the vermilion must travel with the inner rim. A
    // different falloff on the lower outer loop can invert the lip when
    // the jaw opens, especially on a narrow mouth.
    const lowerRim=new Set([...lowerLip,146,91,181,84,17,314,405,321,375,
      77,90,180,85,16,315,404,320,307,96,89,179,86,15,316,403,319,325]);
    const upperRim=new Set([...upperLip,185,40,39,37,0,267,269,270,409,
      184,74,73,72,11,302,303,304,408,183,42,41,38,12,268,271,272,407]);
    // A smile can remain on the inner lip contour even with the corners
    // relaxed. Redistribute the correction over all four lip loops, not
    // just the edge, so a breath cannot turn the lower lip inside out.
    const midY=(point(13).y+point(14).y)*.5;
    for(const rim of [[191,80,81,82,13,312,311,310,415],[95,88,178,87,14,317,402,318,324]]){
      const rows=rim[0]===191 ? [[185,40,39,37,0,267,269,270,409],[184,74,73,72,11,302,303,304,408],[183,42,41,38,12,268,271,272,407]]
        : [[146,91,181,84,17,314,405,321,375],[77,90,180,85,16,315,404,320,307],[96,89,179,86,15,316,403,319,325]];
      for(let j=0;j<rim.length;j++){
        const d=(j-4)*.25;
        const target=midY-.00275*d*d-.00032*Math.sin(5.3*Math.abs(d));
        const lift=THREE.MathUtils.clamp(target-.5*(point(upperLip[j]).y+point(lowerLip[j]).y),-.004,.003);
        for(let k=0;k<rows.length;k++){
          const idx=rows[k][j];
          this.positions.setY(idx,this.positions.getY(idx)+lift*(.41+.20*k));
        }
      }
    }
    for(let i=0;i<upperLip.length;i++){
      const a=upperLip[i],b=lowerLip[i],seam=point(a).lerp(point(b),.5);
      const d=(i-4)*.25;
      seam.y=THREE.MathUtils.lerp(seam.y,midY-.00275*d*d-.00032*Math.sin(5.3*Math.abs(d)),.78);
      this.positions.setXYZ(a,seam.x,seam.y+.00008,seam.z);
      this.positions.setXYZ(b,seam.x,seam.y-.00008,seam.z);
    }
    const center=point(13).lerp(point(14),.5);
    this.lipLine.set(center.x,center.y,Math.max(.018,Math.abs(point(61).x-point(291).x)*.5));
    this.positions.setXYZ(470,center.x,center.y,center.z);
    // A separate fan of triangles closes the mouth. Its negative gloss
    // marks the interior, avoiding stretched portrait pixels on inhalation.
    this.finish.setX(470,-2);
    // A little tension at the inner brow reads as attention on the ice.
    // Follow the player's own eye line so the tissue underneath stays still.
    for(const [brow,eye] of [[107,468],[336,469]]){
      const inner=point(brow), lid=point(eye);
      for(let i=0;i<this.data.count;i++){
        const x=this.positions.getX(i), y=this.positions.getY(i);
        if(y<=lid.y+.004)continue;
        const influence=Math.exp(-Math.pow((x-inner.x)/.020,2)-Math.pow((y-inner.y)/.012,2))*
          THREE.MathUtils.smoothstep(y,lid.y+.004,lid.y+.010);
        this.positions.setXY(i,x+Math.sign(lip.x-inner.x)*.0004*influence,y+.0010*influence);
      }
    }
    this.expressionSize=0;
    if(this.expression.length<this.data.count*16)this.expression=new Float64Array(this.data.count*16);
    const brows=[point(107),point(336)].sort((a,b)=>a.x-b.x);
    const eyelidHeight=Math.max(point(468).y,point(469).y)+.009;
    for(let i=0;i<this.data.count;i++){
      const {x,y,z}=point(i);
      const brow=brows[x<lip.x?0:1];
      const browPress=Math.exp(-Math.pow((x-brow.x)/.020,2)-Math.pow((y-brow.y)/.009,2));
      const jaw=Math.exp(-Math.pow((Math.abs(x-lip.x)-halfWidth*1.35)/.015,2)-Math.pow((y-lip.y+.018)/.011,2));
      const corner=Math.exp(-Math.pow((Math.abs(x-lip.x)-halfWidth*.93)/.014,2)-Math.pow((y-lip.y)/.015,2));
      const cheek=Math.exp(-Math.pow((Math.abs(x-lip.x)-halfWidth*1.35)/.02,2)-Math.pow((y-lip.y-.018)/.011,2));
      const cheer=.0054*corner+.0033*cheek+(y>eyelidHeight?.0024*browPress:0);
      // Lower lip translates with the jaw. Give its centre more travel
      // than the corners and roll the upper lip slightly outwards.
      const mid=Math.exp(-Math.pow((x-center.x)/(halfWidth*.78),2));
      const low=1-THREE.MathUtils.smoothstep(y,center.y-.006,center.y+.0001);
      const hinge=THREE.MathUtils.smoothstep(center.y-y,.008,.039);
      const jawDrop=low*(.63+.37*mid)*(1-THREE.MathUtils.smoothstep(Math.abs(x-center.x),.034,.073))*(1-.38*hinge);
      // Roll the lip into the corner over several rings. Use the same
      // angular coordinate on each ring even on asymmetric scans.
      const distance=Math.abs(x-center.x)/Math.max(.014,halfWidth);
      const arc=Math.sqrt(Math.max(0,1-Math.min(1,distance)**2))*
        (1-THREE.MathUtils.smoothstep(distance,.58,.986));
      const open=i===470?.43:lowerRim.has(i)?.95*arc:upperRim.has(i)?-.19*arc:
        i===78 || i===308 || i===61 || i===291?0:jawDrop;
      const flare=Math.sign(x-center.x)*Math.exp(-Math.pow((Math.abs(x-center.x)-.014)/.009,2)
        -Math.pow((y-center.y-.029)/.007,2));
      const bridge=Math.exp(-((x-lip.x)**2/.00029+(y-eyelidHeight)**2/.00027));
      if(bridge>.045 || (browPress>.04 && y>eyelidHeight) || jaw>.04 || cheer>.0001 || Math.abs(open)>.001 || Math.abs(flare)>.04)
      {
        // Store the few hundred active channels in a contiguous buffer.
        // Float64 keeps the original solver's precision until the GPU upload.
        this.expression.set([i,x,y,z,(y>eyelidHeight?-.0035*browPress:0)+.0015*jaw+.0028*cheek-.0014*corner,
          .0025*jaw+.0015*cheek,cheer,open,flare,cheek,corner,bridge,y>eyelidHeight?browPress:0,
          THREE.MathUtils.clamp((x-this.lipLine.x)/.034,-1,1),
          Math.min(1,Math.max(0,(this.lipLine.y-y+.003)*64)),Math.min(1,Math.abs(open)*1.6)],this.expressionSize);
        this.expressionSize+=16;
      }
    }
  }

  update(time:number, targetEffort=0, lookSide=0, lookUp=0,joy=0,contact=0,speaking=false,action?:FaceAction){
    if(!this.lids.length)return;
    const dt=this.lastTime===undefined?0:THREE.MathUtils.clamp(time-this.lastTime,0,.1);
    this.lastTime=time;
    const effort=THREE.MathUtils.damp(this.effort,targetEffort,targetEffort>this.effort?12:5,dt);
    const smile=THREE.MathUtils.damp(this.cheer,joy,joy>this.cheer?8:4,dt);
    const phase=time+this.blinkPhase;
    const inhale=.5-.5*Math.cos((3.58+this.blinkPhase*.27)*phase+.71*Math.sin(1.91*phase));
    const r=this.reaction;
    r.advance(dt,effort,joy,contact,lookSide,action);
    const brace=THREE.MathUtils.clamp(contact,0,1);
    this.faceLoad.set(r.focus,r.flare,r.cheek,r.shout);
    // Close the jaw during the hit, then let the breath out. The cheeks
    // and lower lip recover more slowly than the lids.
    const jaw=THREE.MathUtils.damp(this.jawSet,Math.max(brace,r.seal),brace>this.jawSet?26:6,dt);
    this.strain.set(effort,jaw);
    // The lip seal leads the cheek pad. A lateral hit displaces the
    // soft tissue and then the jaw recovers under the chin strap.
    const recoil=THREE.MathUtils.clamp(action?.pressureSide??0,-1,1)*brace;
    const drag=this.cheekDrag=THREE.MathUtils.damp(this.cheekDrag,recoil,26,dt);
    const shift=this.jawShift=THREE.MathUtils.damp(this.jawShift,drag,13,dt);
    // An eye shift precedes the brow. Track the residual, so the two
    // brows relax again once the head has caught up with the new target.
    const leadTarget=THREE.MathUtils.clamp(lookSide-this.gazeX,-.58,.58);
    this.gazeLead=THREE.MathUtils.damp(this.gazeLead,leadTarget,15,dt);
    const intake=inhale*effort*(1-jaw)*(1-r.shout);
    const muscle=THREE.MathUtils.clamp(.56*jaw+.43*r.cheek+.34*r.exhale-.37*intake,-.42,1);
    const cheekLag=this.cheekSettle=THREE.MathUtils.damp(this.cheekSettle,muscle,10,dt);
    const flareLag=this.flareDelay=THREE.MathUtils.damp(this.flareDelay,r.flare,9,dt);
    const vent=THREE.MathUtils.smoothstep(this.winceAge,.085,.20)*(1-THREE.MathUtils.smoothstep(this.winceAge,.25,.49));
    // A call to a linemate or instructions from the bench have a
    // faster cadence than exhaling between strides.
    const call=speaking?(.48+.32*Math.sin(phase*23)+.2*Math.sin(phase*31.7))*
      (.009+.006*Math.sin(phase*5.2)):0;
    // A shout replaces the exhale. Summing both at full strength
    // produces an impossible separation between the two lip rims.
    const air=(.00068+.00178*r.focus+.0039*effort*inhale+.0078*r.exhale+.0036*r.jawRelease+.004*vent)*(1-.96*jaw);
    const gap=Math.min(.0164,Math.max(call,.0178*r.shout+.0024*smile,
        air*(1-.64*smile-.31*Number(speaking))+.0033*smile));
    const breath=THREE.MathUtils.damp(this.breath,gap,speaking?29:brace>.45?24:12,dt);
    if((dt>0 && (r.focus+r.shout+r.flare+r.cheek>.008 || action)) || Math.abs(jaw-this.jawSet)>.001||Math.abs(effort-this.effort)>.001 || (targetEffort===0 && this.effort>0) || Math.abs(smile-this.cheer)>.001 || (!joy && this.cheer>0) || Math.abs(breath-this.breath)>.00004){
      this.jawSet=jaw;
      this.breath=breath;
      this.cheer=smile<.004?0:smile;
      this.effort=effort<.003?0:effort;
      const scan=THREE.MathUtils.clamp(lookSide,-1,1);
      const lead=.24*Math.sin(this.blinkPhase*13.9)+.12*Math.sin(phase*2.7);
      const tension=Math.min(1.12,effort*(.84-.38*smile)+.73*jaw);
      const jawWidth=.0014*jaw+.0008*effort;
      const purse=.0028*r.round-.0014*r.shout;
      const lift=.0039*r.shout+.0024*r.seal+.0018*r.exhale*inhale;
      // Compute muscle displacements once per pose. Each landmark just
      // blends those terms with its own influence and left/right phase.
      const archX=-.0016*tension-.0023*r.focus;
      const nostrilX=.0016*effort+.16*breath+.0023*r.flare+.0011*(r.flare-flareLag);
      const jawX=432*jawWidth+.53*jaw, leadX=.53*lead*jaw;
      const lipX=.0028*r.shout-.0072*r.round-.0016*r.seal;
      const cheekX=.0018*r.shout-.0011*inhale*r.focus, dragX=-.0039*drag, shiftX=-.0024*shift;
      const archY=.10*call-.0013*tension+.0076*r.surprise-.0024*r.focus-.0023*r.browSet-.0022*r.shout;
      const archScan=.0014*scan+.0036*r.asymmetry+.0037*r.browLead+.0028*this.gazeLead;
      const sealY=.0019*r.seal,lipY=.0028*r.shout-.0037*r.round-sealY;
      const lipTilt=.0021*r.asymmetry+.0012*drag, cheekY=.0022*r.cheek+lift-.0014*r.jawRelease+.0023*cheekLag, lidTilt=.0014*r.cheek*r.asymmetry;
      const flareY=.0019*r.flare, bridgeY=-.001*r.focus;
      const jawZ=tension+.47*jaw, leadZ=.47*lead*jaw;
      const archZ=.0016*tension+.0013*r.focus+.0015*r.browSet, cheekZ=.0037*r.cheek+.0022*cheekLag, dragZ=.0017*drag;
      const bridgeZ=.0014*r.focus, lipZ=.0022*r.round-.0014*r.seal;
      const jawArc=-.17*breath-.0017*r.jawRelease;
      const puff=.0012*r.round+.00093*r.exhale-.0008*r.seal;
      const dst=this.positions.array;
      const e=this.expression;
      for(let j=0;j<this.expressionSize;j+=16){
        const i=e[j]*3,x=e[j+1],y=e[j+2],z=e[j+3],dy=e[j+4],dz=e[j+5];
        const cheer=e[j+6],open=e[j+7],flare=e[j+8],cheek=e[j+9],corner=e[j+10],bridge=e[j+11];
        const arch=e[j+12],side=e[j+13],underLip=e[j+14],lipTravel=e[j+15];
        // dz is a positive sum of cheek and jaw weights. Keep the
        // masseter lead asymmetrical even in a mirrored skating pose.
        dst[i]=x+side*(arch*archX+dz*(jawX+side*leadX)+corner*lipX+cheek*cheekX)
          +flare*nostrilX+cheek*(dragX+side*puff)+underLip*shiftX;
        dst[i+1]=y+dy*tension+cheer*smile*(1+.14*side)-open*breath*(1+side*lead*.18)
          +arch*(archY+side*archScan)+corner*(lipY+side*lipTilt+underLip*sealY)
          +cheek*(cheekY+side*lidTilt)+Math.abs(flare)*flareY+bridge*bridgeY;
        dst[i+2]=z+dz*(jawZ+side*leadZ)-open*breath*(.18+.31*underLip)+arch*archZ
          +cheek*(cheekZ+side*dragZ+puff)+bridge*bridgeZ+purse*lipTravel+corner*lipZ
          +underLip*open*jawArc;
      }
      // Constrain the inner aperture last. The original scan has a
      // single centre vertex. Pull it inside and follow the moving
      // corners so a shout doesn't fold out a triangular black seam.
      const p=this.positions;
      if(breath>.00001){
        const half=this.lipLine.z, gape=breath*(1.09-.12*r.round);
        const mid=.5*(p.getY(13)+p.getY(14)),high=mid+.5*gape;
        // Continue the dark seam into a rounded commissure. The corners
        // close together, keeping the outer lip under the cheek pad.
        const cornerWeight=THREE.MathUtils.smoothstep(breath,.001,.012);
        const w=THREE.MathUtils.smoothstep(breath,.0004,.007);
        for(const [inner,outer,near] of lipCorners){
          const height=.55*p.getY(near)+.45*mid;
          const tension=cornerWeight;
          const cy=p.getY(inner)+(height-p.getY(inner))*tension;
          p.setY(inner,cy);
          p.setY(outer,p.getY(outer)+(cy-p.getY(outer))*.78*tension);
        }
        for(const {a,b,k,edge,commissure,radius} of apertureSamples){
          const y=high+(p.getY(commissure)-high)*edge;
          const z=.5*(p.getZ(a)+p.getZ(b));
          const width=(p.getX(a)+p.getX(b))*.5;
          const x=width*.74+.26*(p.getX(13)*(1-k)+p.getX(commissure)*k);
          const lo=gape*radius;
          const tilt=THREE.MathUtils.clamp((p.getY(a)-p.getY(b))*.18,.0001,.0034);
          p.setXYZ(a,x,p.getY(a)+(y-p.getY(a))*w,z+tilt*.61);
          p.setXYZ(b,x,p.getY(b)+(y-lo-p.getY(b))*w,z-tilt*.61);
        }
        p.setXYZ(470,p.getX(13),.5*(p.getY(13)+p.getY(14)),p.getZ(13)-Math.min(half*.24,breath*.48));
      }
      this.positions.needsUpdate=true;
    }
    // Independent deterministic fixations. Do not animate the eyes while paused.
    this.glanceTimer-=dt; this.blinkIn-=dt;
    const sample=()=>((this.microSeed=(Math.imul(this.microSeed,1664525)+1013904223)>>>0)/4294967296);
    if(this.glanceTimer<=0){
      this.glanceTimer=.32+sample()*.69;
      this.glanceBias=(sample()-.5)*(.22-.11*effort);
    }
    if(this.blinkIn<-.19)this.blinkIn=this.blinkPeriod*(.61+.84*sample());
    const t=-this.blinkIn;
    // Close quickly and reopen more slowly. At rest the vertex buffer stays on the GPU.
    const blink=t<.19 ? THREE.MathUtils.smoothstep(t,0,.055)*(1-THREE.MathUtils.smoothstep(t,.077,.19)) : 0;
    // A reflex begins on the leading edge. Holding a battle for a second
    // should not leave both eyes shut until the two bodies separate.
    this.winceAge=brace>.52 && this.lastBrace<=.52 && this.winceAge>.42 ? 0:this.winceAge+dt;
    this.lastBrace=brace;
    const flinch=THREE.MathUtils.smoothstep(this.winceAge,0,.043)*
      (1-THREE.MathUtils.smoothstep(this.winceAge,.052,.154));
    const narrow=THREE.MathUtils.clamp(.038+.039*effort+.076*r.lidFollow+.154*jaw+.088*smile+
      .086*Math.max(0,-lookUp)-.126*r.track+.083*cheekLag+
      .53*flinch+.106*r.focus+.061*r.cheek+.133*r.shout-.31*r.surprise,.004,.88);
    this.squint=THREE.MathUtils.damp(this.squint,narrow,narrow>this.squint?24:8,dt);
    const amount=blink+(1-blink)*this.squint;
    // The local mirror already compensates the left-shot skeleton's
    // negative X scale. Both eyes follow the same world-space target.
    const saccade=THREE.MathUtils.smoothstep(Math.abs(leadTarget),.105,.43);
    const horizontal=THREE.MathUtils.damp(this.gazeX,
      THREE.MathUtils.clamp(lookSide+this.glanceBias*(1-.82*r.focus),-.87,.87),17+20*r.track+24*saccade,dt);
    const vertical=THREE.MathUtils.damp(this.gazeY,THREE.MathUtils.clamp(lookUp-.09,-.78,.53),19+9*r.track,dt);
    this.tension.set(amount,breath,smile,flinch);
    if(amount===this.blink && Math.abs(horizontal-this.gazeX)+Math.abs(vertical-this.gazeY)<.001){
      if(!this.deferSurface)this.updateEdges();
      return;
    }
    this.glance.set(horizontal*this.eyeWidth*.98,vertical*this.eyeHeight*.98);
    this.gazeX=horizontal;this.gazeY=vertical;
    this.blink=amount;
    const asymmetry=(.108*r.asymmetry+.115*drag)*(1-amount);
    const left=THREE.MathUtils.clamp(amount-asymmetry,0,1);
    const right=THREE.MathUtils.clamp(amount+asymmetry,0,1);
    const cheekGlide=(.00128*r.cheek+.0011*r.shout+.00065*r.lidFollow)*(1-amount);
    for(const {vertex,open,travel} of this.lids){
      const top=travel.y<0 && vertex!==468 && vertex!==469;
      const glide=(top?.59:.16)*vertical*this.eyeHeight*(1-amount);
      // Raise the lower lid and cheek together. Both rims converge at
      // the same line at full closure, including a one-sided flinch.
      const pinch=open.x<this.lipLine.x?left:right;
      // The lids wrap over the globe. Both rims meet at the same
      // depth when closed and cannot recede into the eyeball.
      const curve=(vertex===468||vertex===469?0:.00175)*4*pinch*(1-pinch);
      this.positions.setXYZ(vertex,open.x+pinch*travel.x,
        open.y+pinch*travel.y+glide+cheekGlide,open.z+pinch*travel.z+curve);
    }
    this.positions.needsUpdate=true;
    if(!this.deferSurface)this.updateEdges();
  }

  private edgeVersion=-1;
  // The directly animated landmarks already describe the eyes, mouth
  // and cheek. Under twelve projected pixels across the entire face,
  // draw that control surface and the matching rings of the same jaw.
  private projectedSmall=false;
  private wideCount=0;
  private denseVersion=-1;
  project(density:number){
    if(this.mesh.visible)this.relief.project(density);
    const small=density<(this.projectedSmall?69:58);
    if(!this.wideCount || small===this.projectedSmall)return;
    const g=this.mesh.geometry,full=this.jawLayout.faces.length;
    this.projectedSmall=small;
    if(!small && !this.deferSurface)this.updateEdges();
    g.setDrawRange(small?full:0,small?this.wideCount:full);
  }
  private drawIndices(){
    const simple=jawLayout(this.data.triangles,this.data.count),full=this.jawLayout;
    if(!simple.rim.length || !full.rim.length)return full.faces;
    const anchors=simple.rim.map(i=>full.rim.indexOf(i));
    if(anchors.some(i=>i<0))return full.faces;
    const packed=new Uint16Array(full.faces.length+simple.faces.length);
    packed.set(full.faces);
    this.wideCount=simple.faces.length;
    packed.set(simple.faces.map(i=>{
      if(i<simple.start)return i;
      if(i===simple.size-1)return full.size-1;
      const j=i-simple.start;
      return full.start+Math.floor(j/anchors.length)*full.rim.length+anchors[j%anchors.length];
    }),full.faces.length);
    return packed;
  }
  private deferSurface=false;
  // Animation, gaze and all control points always advance. Only densify the
  // surface on demand when the arena manages visibility for every pass.
  prepareView(view:THREE.Frustum){
    this.deferSurface=true;
    const mesh=this.mesh;
    if(mesh.visible && (mesh.castShadow || !mesh.frustumCulled || view.intersectsObject(mesh)))this.updateEdges();
  }
  private updateEdges(){
    // Wide draws read only the original landmarks and their jaw columns.
    // Upload these two non-contiguous regions once per pose, even with a mirror.
    const attr=this.positions;
    if(this.projectedSmall){
      if(this.edgeVersion===attr.version)return;
      moveJaw(attr.array as Float32Array,this.rest.array as Float32Array,this.jawLayout,this.data.count);
      if(this.edgeVersion>=0){
        attr.clearUpdateRanges();
        attr.addUpdateRange(0,this.data.count*3);
        attr.addUpdateRange(this.jawLayout.start*3,(this.jawLayout.size-this.jawLayout.start)*3);
      }
    }else{
      if(this.denseVersion===attr.version)return;
      // Switching back to a close lens can happen while paused.
      if(this.edgeVersion===attr.version)attr.needsUpdate=true;
      attr.clearUpdateRanges();
      animateEdges(attr.array as Float32Array,this.edges);
      moveJaw(attr.array as Float32Array,this.rest.array as Float32Array,this.jawLayout);
      this.denseVersion=attr.version;
    }
    this.edgeVersion=attr.version;
  }

  dispose() {
    this.relief.assign(-1);
    release(this.page);this.page=this.tile=-1;
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
