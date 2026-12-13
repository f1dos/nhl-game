import * as THREE from "three";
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
  return slot.loaded;
}
function release(page:number){
  const slot=resident.get(page);
  if(slot && --slot.refs===0){slot.texture.dispose();resident.delete(page)}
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
  private readonly tension=new THREE.Vector4();
  private lastBrace=0;
  private winceAge=1;
  private lids:{vertex:number;open:THREE.Vector3;travel:THREE.Vector3}[]=[];
  private expression:{vertex:number;x:number;y:number;z:number;dy:number;dz:number;cheer:number;open:number;flare:number}[]=[];
  private breath=0;
  private jawSet=0;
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
  private readonly uvDetail=new THREE.Vector4(1,1,0,0);
  constructor(private readonly data: HeadSurfaces, private readonly atlas: THREE.Texture, equipment: THREE.SkinnedMesh, joint: number) {
    const geometry = new THREE.BufferGeometry();
    const layout=surfaceLayout(data.triangles,data.count);
    this.jawLayout=jawLayout(layout.faces,data.count+layout.pairs.length/2);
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
    geometry.setIndex(new THREE.BufferAttribute(this.jawLayout.faces,1));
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
      shader.uniforms.pageTransform={value:this.uvDetail};
      shader.uniforms.jawTone={value:this.jawTone};
      shader.vertexShader="uniform vec4 pageTransform;\n"+shader.vertexShader.replace("#include <uv_vertex>",
        "#include <uv_vertex>\nvMapUv=vMapUv*pageTransform.xy+pageTransform.zw;");
      skinDetail(shader,this.eyes,this.glance,this.traits,this.lipLine,this.strain,this.browLine,this.tension);
    };
    this.mesh = new THREE.Mesh(geometry,material);
    this.mesh.receiveShadow=true;
    this.mesh.name = "Player likeness";
    this.mesh.visible = false;
    this.mesh.matrixAutoUpdate = false;
    this.bindToHead = equipment.skeleton.boneInverses[joint].clone().multiply(equipment.bindMatrix);
    equipment.skeleton.bones[joint].add(this.mesh);
  }

  assign(tile: number, variation: number | undefined, mirrored: boolean) {
    const {count, vertices} = this.data;
    const vary = (shift:number) => variation === undefined ? 0 : (((variation >>> shift) & 255) / 255 - .5);
    const breadth = vary(0)*.076, length = vary(8)*.052, nose = vary(16)*.010, jaw = vary(24)*.114;
    this.jawTone.copy(tones[tile]);
    const col = tile % faceData.columns, row = Math.floor(tile / faceData.columns);
    if(this.tile!==tile){
      this.tile=tile;
      const old=this.page;
      this.page=Math.floor(tile/4);
      this.mesh.material.map=this.atlas;
      this.uvDetail.set(1,1,0,0);
      acquire(this.page).then(tex=>{
        if(this.tile!==tile)return;
        const k=128*255/(127*512);
        this.uvDetail.set(k*faceData.columns,k*faceData.rows,
          (tile%2)*.5+.5/512-k*(col+.5/128),Math.floor((tile%4)/2)*.5+.5/512-k*(row+.5/128));
        this.mesh.material.map=tex;
      }).catch(()=>{/* WebP decode failure retains the compatible atlas. */});
      release(old);
    }
    this.blink=this.lastBrace=0;this.winceAge=1;
    this.tension.set(0,0,0,0);
    this.effort=this.breath=this.squint=0;
    this.gazeX=this.gazeY=0;this.glance.set(0,0);
    const tint=(tile*.754877666)%1;
    const cool=THREE.MathUtils.smoothstep(tint,.42,.87);
    this.traits.set(.090-.047*cool,.047+.071*cool,.023+.125*cool,.048+.69*((tile*.618034)%1));
    this.lastTime=undefined;
    this.blinkPeriod=3.45+(tile%17)*.09;
    this.blinkPhase=(tile*.61803398875%1)*this.blinkPeriod;
    this.microSeed=(tile+1)*277;
    this.glanceTimer=.33+.2*tint;this.glanceBias=this.jawSet=0;
    this.blinkIn=.5+this.blinkPhase;
    this.strain.set(0,0);
    for(let i=0, j=tile*count*5; i<count; i++,j+=5) {
      const x = -.145 + vertices[j] * .216/255;
      const y = 1.55 + vertices[j+1] * .26/255;
      const z = .235 + vertices[j+2] * .23/255;
      const chin = 1-THREE.MathUtils.smoothstep(y,1.605,1.665);
      const bridge = 1-THREE.MathUtils.smoothstep(Math.hypot(x+.037,y-1.669),.008,.038);
      const underHelmet = THREE.MathUtils.smoothstep(y,1.732,1.763);
      this.finish.setX(i,i===468 || i===469 ? 1 : .10+.29*bridge+.12*underHelmet);
      const cheek=Math.exp(-(((Math.abs(x+.037)-.048)/.023)**2+((y-1.673)/.021)**2));
      const brow=Math.exp(-(((Math.abs(x+.037)-.03)/.026)**2+((y-1.719)/.009)**2));
      const chinTip=Math.exp(-(((x+.037)/.029)**2+((y-1.603)/.017)**2));
      const temple=THREE.MathUtils.smoothstep(Math.abs(x+.037),.035,.069);
      const hollow=Math.exp(-(((y-1.641)/.019)**2))*temple;
      const bone=chin*(.044+.042*tint);
      const socket=Math.exp(-(((Math.abs(x+.037)-.033)/.021)**2+((y-1.703)/.011)**2));
      this.positions.setXYZ(i,x+(x+.037)*(breadth+jaw*chin+.032*cheek-bone-.048*hollow),
        y+(y-1.705)*length-.0035*chinTip,
        z+nose*bridge-.036*underHelmet+.004*cheek+.0044*brow+.005*chinTip-.0024*socket-.002*hollow);
      // Half-texel inset keeps the outermost points inside their own tile.
      this.uv.setXY(i,(col+(.5+127*vertices[j+3]/255)/128)/faceData.columns,
        (row+(.5+127*vertices[j+4]/255)/128)/faceData.rows);
    }
    const mesh = this.mesh;
    this.relaxPortrait();
    mesh.matrix.copy(this.bindToHead);
    if(mirrored) mesh.matrix.multiply(this.mirror);
    mesh.matrixWorldNeedsUpdate = true;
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
    const [lb,rb]=[point(105),point(334)].sort((u,v)=>u.x-v.x);
    this.browLine.set(lb.x,lb.y,rb.x,rb.y);
    this.edges=refineHead(mesh.geometry,this.data.triangles,count,new Set([...this.lids,...this.expression].map(q=>q.vertex)));
    // Interpolate an aperture only inside the 3 triangle fans. The painted
    // iris never needs to stretch when the player looks over his shoulder.
    const {pairs}=surfaceLayout(this.data.triangles,count);
    this.feature.setX(468,1);this.feature.setX(469,1);this.feature.setX(470,-1);
    for(let i=0;i<pairs.length;i+=2)
      this.feature.setX(count+i/2,(this.feature.getX(pairs[i])+this.feature.getX(pairs[i+1]))*.5);
    this.feature.needsUpdate=true;
    formJaw(mesh.geometry,this.jawLayout);
    this.rest.copyArray(this.positions.array);this.rest.needsUpdate=true;
    this.finish.needsUpdate=true;
    mesh.geometry.computeBoundingSphere();
    mesh.visible = true;
  }

  private relaxPortrait() {
    const point=(i:number)=>new THREE.Vector3().fromBufferAttribute(this.positions,i);
    // Neutral posing for a compressed portrait. Keep the canthi in place.
    // The apex of the cornea belongs just behind the plane of the eyelids.
    for(const [j,[top,base]] of eyelids.entries()){
      const a=point(top),b=point(base),d=a.y-b.y;
      const target=[.003,.0056,.0077,.0086,.0081,.0062,.0033][j%7];
      const adjust=THREE.MathUtils.clamp((target-d)*.75,-.00165,.0025);
      this.positions.setY(top,a.y+.71*adjust);
      this.positions.setY(base,b.y-.29*adjust);
    }
    for(const [iris,up,down] of [[468,159,145],[469,386,374]]){
      const p=point(iris),a=point(up),b=point(down);
      this.positions.setXYZ(iris,p.x,.53*a.y+.47*b.y,(a.z+b.z)*.5-.00055);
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
      const tuck=Math.sign(lateral)*Math.min(.004,widthExcess)*horizontal*lowerFace;
      const closure=Math.max(-.5,Math.min(.5,height/Math.max(.0001,gap)))*gap*
        Math.exp(-Math.pow(lateral/.75,4)-Math.pow(height/.012,2));
      this.positions.setXY(i,x-tuck,y-Math.min(.019,rise+.0027)*horizontal*cheek-closure);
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
        const target=midY-.0039*d*d-.00025*Math.sin(5.3*Math.abs(d));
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
      seam.y=THREE.MathUtils.lerp(seam.y,midY-.0039*d*d-.00025*Math.sin(5.3*Math.abs(d)),.78);
      this.positions.setXYZ(a,seam.x,seam.y+.00008,seam.z);
      this.positions.setXYZ(b,seam.x,seam.y-.00008,seam.z);
    }
    const center=point(13).lerp(point(14),.5);
    this.lipLine.set(center.x,center.y,halfWidth);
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
    this.expression=[];this.cheer=0;
    const brows=[point(107),point(336)].sort((a,b)=>a.x-b.x);
    const eyelidHeight=Math.max(point(468).y,point(469).y)+.009;
    for(let i=0;i<this.data.count;i++){
      const {x,y,z}=point(i);
      const brow=brows[x<lip.x?0:1];
      const browPress=Math.exp(-Math.pow((x-brow.x)/.020,2)-Math.pow((y-brow.y)/.009,2));
      const jaw=Math.exp(-Math.pow((Math.abs(x-lip.x)-halfWidth*1.35)/.015,2)-Math.pow((y-lip.y+.018)/.011,2));
      const corner=Math.exp(-Math.pow((Math.abs(x-lip.x)-halfWidth*.93)/.014,2)-Math.pow((y-lip.y)/.015,2));
      const cheek=Math.exp(-Math.pow((Math.abs(x-lip.x)-halfWidth*1.35)/.02,2)-Math.pow((y-lip.y-.018)/.011,2));
      const cheer=.0062*corner+.0033*cheek+(y>eyelidHeight?.0024*browPress:0);
      // Lower lip translates with the jaw. Give its centre more travel
      // than the corners and roll the upper lip slightly outwards.
      const mid=Math.exp(-Math.pow((x-center.x)/(halfWidth*.78),2));
      const low=1-THREE.MathUtils.smoothstep(y,center.y-.006,center.y+.0001);
      const jawDrop=low*(.55+.45*mid)*(1-THREE.MathUtils.smoothstep(Math.abs(x-center.x),.028,.065));
      const arc=1-THREE.MathUtils.smoothstep(Math.abs(x-center.x),halfWidth*.16,halfWidth*.98);
      const open=i===470?.43:lowerRim.has(i)?.95*arc:upperRim.has(i)?-.10*arc:
        i===78 || i===308 || i===61 || i===291?0:jawDrop;
      const flare=Math.sign(x-center.x)*Math.exp(-Math.pow((Math.abs(x-center.x)-.014)/.009,2)
        -Math.pow((y-center.y-.029)/.007,2));
      if((browPress>.04 && y>eyelidHeight) || jaw>.04 || cheer>.0001 || Math.abs(open)>.001 || Math.abs(flare)>.04)
        this.expression.push({vertex:i,x,y,z,dy:(y>eyelidHeight?-.0027*browPress:0)+.0014*jaw+.0023*cheek-.0019*corner,
          dz:.0025*jaw+.0015*cheek,cheer,open,flare});
    }
  }

  update(time:number, targetEffort=0, lookSide=0, lookUp=0,joy=0,contact=0){
    if(!this.lids.length)return;
    const dt=this.lastTime===undefined?0:THREE.MathUtils.clamp(time-this.lastTime,0,.1);
    this.lastTime=time;
    const effort=THREE.MathUtils.damp(this.effort,targetEffort,targetEffort>this.effort?12:5,dt);
    const smile=THREE.MathUtils.damp(this.cheer,joy,joy>this.cheer?8:4,dt);
    const phase=time+this.blinkPhase;
    const inhale=.5-.5*Math.cos((3.58+this.blinkPhase*.27)*phase+.71*Math.sin(1.91*phase));
    const brace=THREE.MathUtils.clamp(contact,0,1);
    // Close the jaw during the hit, then let the breath out. The cheeks
    // and lower lip recover more slowly than the lids.
    const jaw=THREE.MathUtils.damp(this.jawSet,brace,brace>this.jawSet?26:6,dt);
    this.strain.set(effort,jaw);
    const gap=(.00038+.0082*effort)*(.27+.73*inhale)*(1-.96*jaw)
        +smile*(.008+.0024*inhale);
    const breath=THREE.MathUtils.damp(this.breath,gap,brace>.45?24:12,dt);
    if(Math.abs(jaw-this.jawSet)>.001||Math.abs(effort-this.effort)>.001 || (targetEffort===0 && this.effort>0) || Math.abs(smile-this.cheer)>.001 || (!joy && this.cheer>0) || Math.abs(breath-this.breath)>.00004){
      this.jawSet=jaw;
      this.breath=breath;
      this.cheer=smile<.004?0:smile;
      this.effort=effort<.003?0:effort;
      for(const {vertex,x,y,z,dy,dz,cheer,open,flare} of this.expression){
        const side=THREE.MathUtils.clamp((x-this.lipLine.x)/.034,-1,1);
        const lateral=side*(.0014*jaw+.0008*effort);
        const tension=Math.min(1.09,effort*(.64-.42*smile)+.68*jaw);
        // Masseter bulge precedes recovery. At rest the two sides of the
        // lower jaw do not move in perfectly mirrored lockstep.
        const sideLead=side*(.24*Math.sin(this.blinkPhase*13.9)+.12*Math.sin(phase*2.7));
        const masseter=(1.+sideLead)*jaw*dz;
        const underLip=Math.min(1,Math.max(0,(this.lipLine.y-y+.003)*64));
        this.positions.setXYZ(vertex,x+flare*(.0014*effort+.18*breath)+lateral*Math.abs(dz)*432+masseter*side*.53,
          y+dy*tension+cheer*smile*(1+.14*side)-open*breath*(1.+sideLead*.18),
          z+dz*tension-open*breath*(.18+.31*underLip)+.47*masseter);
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
    const narrow=.021+.068*effort+.13*jaw+.15*smile+.49*flinch;
    this.squint=THREE.MathUtils.damp(this.squint,narrow,narrow>this.squint?24:8,dt);
    const amount=blink+(1-blink)*this.squint;
    // The local mirror already compensates the left-shot skeleton's
    // negative X scale. Both eyes follow the same world-space target.
    const horizontal=THREE.MathUtils.damp(this.gazeX,THREE.MathUtils.clamp(lookSide+this.glanceBias,-.87,.87),27,dt);
    const vertical=THREE.MathUtils.damp(this.gazeY,THREE.MathUtils.clamp(lookUp-.15,-.83,.56),17,dt);
    this.tension.set(amount,breath,smile,flinch);
    if(amount===this.blink && Math.abs(horizontal-this.gazeX)+Math.abs(vertical-this.gazeY)<.001){
      if(this.positions.version!==this.edgeVersion)this.updateEdges();
      return;
    }
    this.glance.set(horizontal*this.eyeWidth*1.22,vertical*this.eyeHeight*1.06);
    this.gazeX=horizontal;this.gazeY=vertical;
    this.blink=amount;
    for(const {vertex,open,travel} of this.lids){
      const top=travel.y<0 && vertex!==468 && vertex!==469;
      const glide=(top?.29:.11)*vertical*this.eyeHeight*(1-amount);
      this.positions.setXYZ(vertex,open.x+amount*travel.x,
        open.y+amount*travel.y+glide,open.z+amount*travel.z);
    }
    this.positions.needsUpdate=true;
    this.updateEdges();
  }

  private edgeVersion=-1;
  private updateEdges(){
    animateEdges(this.positions.array as Float32Array,this.edges);
    moveJaw(this.positions.array as Float32Array,this.rest.array as Float32Array,this.jawLayout);
    this.edgeVersion=this.positions.version;
  }

  dispose() {
    release(this.page);this.page=this.tile=-1;
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
