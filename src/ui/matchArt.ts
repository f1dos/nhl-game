import {IceCone} from "./iceAperture";
import { strFromU8, unzlibSync } from "fflate";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { housePoint, type HomeRink } from "./homeRinks";
import { PanelResponse } from "./panelResponse";
import { BENCH, RINK } from "../engine/rink";
import {crowdDetail,crowdColours,crowdPortraits,rinksideFan} from "./rinksideFans";
import {CrowdGoal,crowdPoses,goalMotionShader} from "./crowdGoal";
import bowlData from "../assets/match-night.json";
import architectureData from "../assets/match-night/architecture.json";
import dugout from "../assets/match-night/dugout.json";
import rinkData from "../assets/match-night/rink.json";

export function unpack<T>(encoded: string): T {
  const compressed = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
  return JSON.parse(strFromU8(unzlibSync(compressed))) as T;
}

type Batch = Record<string, [number[], number[]]>;
interface Venue {
  bowl: Batch;
  ceiling: Batch;
  seat: number[];
  attendance: number[];
  fans: string;
  chair: [number[], number[]];
}

export function buildMatchNight(
  own: <T extends { dispose(): void }>(x: T) => T,
  homeColor:string,awayColor:string,high:boolean,house:HomeRink,
) {
  const data = unpack<Venue>(bowlData);
  const panelsInPlay=new PanelResponse();
  const shell = (batch: Batch, name: string, units = 100, layer = 1) => {
    const group = new THREE.Group();
    group.name = name;
    const opaque: THREE.BufferGeometry[]=[];
    for (const [rgb, [position, index]] of Object.entries(batch)) {
      const values = rgb.split(",").map(Number);
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(
          position.map((x) => x / units),
          3,
        ),
      );
      geometry.setIndex(index);
      geometry.computeVertexNormals();
      // The opaque shell uses one finish. Retain the original normals and
      // linear colours at each vertex, including both sides of every panel.
      if((values[3]??255)===255){
        const colors=new Float32Array(position.length);
        const seating=batch===data.bowl,roof=batch===data.ceiling;
        for(let i=0;i<colors.length;i+=3){
          const y=position[i+1]/units;
          const illumination=seating?.019+.089*Math.exp(-y*.208):roof?.029:1;
          colors[i]=values[0]/255*illumination;
          colors[i+1]=values[1]/255*illumination;
          colors[i+2]=values[2]/255*illumination;
        }
        geometry.setAttribute("color",new THREE.BufferAttribute(colors,3));
        opaque.push(geometry);
        continue;
      }
      own(geometry);
      const material = own(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(
            values[0] / 255,
            values[1] / 255,
            values[2] / 255,
          ),
          roughness: 0.78,
          side: THREE.DoubleSide,
          transparent: values.length === 4 && values[3] < 255,
          opacity: (values[3] ?? 255) / 255,
          depthWrite: (values[3] ?? 255) === 255,
        }),
      );
      // The clear rink panels are closed slabs. Draw one interface only;
      // double compositing both faces obscures the first rows and adds haze
      // between the lens and a near-board hit.
      if(layer===0){
        material.side=THREE.FrontSide;
        material.roughness=.29;
        material.color.setRGB(.37,.465,.52);
        material.opacity=.118;
        material.onBeforeCompile=shader=>{
          shader.uniforms.panelKick=panelsInPlay.flex;
          const header="varying vec3 paneAt; uniform vec4 panelKick;\n";
          shader.vertexShader=header+shader.vertexShader.replace(
            "#include <begin_vertex>",`#include <begin_vertex>
            paneAt=position;
            if(panelKick.z!=0.){
              vec2 radial=position.xz-clamp(position.xz,-vec2(22.0,4.7),vec2(22.0,4.7));
              float weight=1.-smoothstep(.0,panelKick.w,length(position.xz-panelKick.xy));
              transformed.xz+=radial*(1./max(length(radial),.1))*panelKick.z*weight*smoothstep(1.02,2.52,position.y);
            }`);
          shader.fragmentShader=header+shader.fragmentShader.replace("#include <opaque_fragment>",`
            vec3 seen=normalize(vViewPosition);
            float f=1.-abs(dot(normal,seen));
            vec3 ray=inverseTransformDirection(reflect(-seen,normal),viewMatrix);
            // The changing slope of the pane moves the reflections.
            if(panelKick.z!=0.){
              float falloff=1.-smoothstep(.0,panelKick.w,length(paneAt.xz-panelKick.xy));
              ray.y+=falloff*panelKick.z*2.7*smoothstep(.94,1.51,paneAt.y);
            }
            // Reflected strips from the balcony. The marks just above the
            // dasher stay on the pane instead of travelling with the lens.
            vec2 around=vec2(dot(paneAt.xz,vec2(.839,.831)),paneAt.y);
            float lower=1.-smoothstep(1.09,1.31,around.y);
            float rim=smoothstep(2.626,2.669,around.y);
            float edgeLight=exp(-92.*abs(ray.y-.238));
            float band=exp(-155.*abs(ray.y-.091));
            float smear=sin(around.x*46.+1.8*sin(around.y*10.));
            float wipeMarks=sin(around.x*4.+.91*smear+1.6*around.y);
            float buffed=(lower+.036)*(1.+smear*.12+wipeMarks*.23);
            outgoingLight=mix(outgoingLight,vec3(.46,.79,1.02),.44*f);
            outgoingLight+=vec3(.875,.939,1.)*(2.5*edgeLight+1.3*band+.8*rim+.25*buffed);
            // View from the camera side of the glass remains clear. On
            // the opposite pane the dark bowl reflects skyboxes and ice.
            vec3 outward=normalize(vec3(paneAt.x,0.,paneAt.z));
            vec3 toLens=normalize(cameraPosition-paneAt);
            float across=1.-smoothstep(-.30,.04,dot(outward,toLens));
            float lowerIce=1.-smoothstep(-.33,.012,ray.y);
            float railGlare=exp(-18.*abs(ray.y-.045));
            float panelEdge=1.-smoothstep(.002,.016,abs(fract(around.x*.51)-.5));
            outgoingLight=mix(outgoingLight,vec3(.117,.173,.216)+vec3(.153,.199,.23)*lowerIce,across*.56);
            outgoingLight+=across*(.55*edgeLight+.56*band+.16*railGlare+.29*panelEdge);
            diffuseColor.a+=.054*buffed+.21*rim+.143*f*f+.081*edgeLight+.046*band+
              across*(.077+.037*lowerIce+.17*panelEdge);
            #include <opaque_fragment>
          `);
        };
      }
      const mesh = new THREE.Mesh(geometry, material);
      mesh.layers.set(layer);
      group.add(mesh);
    }
    if(opaque.length){
      const surface=own(new THREE.MeshStandardMaterial({vertexColors:true,roughness:batch===data.bowl?.98:.78,side:THREE.DoubleSide}));
      const mesh=new THREE.Mesh(own(mergeGeometries(opaque)),surface);
      mesh.layers.set(layer);group.add(mesh);
      for(const geometry of opaque)geometry.dispose();
    }
    return group;
  };
  // Paint and displace the static shell before batching. Do not scale the
  // rink, glass, door hinges or player space to fit a smaller building.
  for(const [positions] of Object.values(data.bowl)){
    for(let i=0;i<positions.length;i+=3){
      const p=housePoint(house,positions[i]/100,positions[i+1]/100,positions[i+2]/100);
      for(let j=0;j<3;j++)positions[i+j]=100*p[j];
    }
  }
  const bowl = shell(data.bowl, "Match Night | seating bowl");
  const ceiling = shell(data.ceiling, "Match Night | roof and luminaires");
  // NHL simulation coordinates use 61 x 26.4 m. The source sheet is 60 x 26 m.
  bowl.scale.set(61 / 60, 1, 26.4 / 26);
  ceiling.scale.copy(bowl.scale);
  const dummy = new THREE.Object3D();
  // Read the wide landings in the source seating plan before warping the bowl.
  // Regular stairs have much smaller gaps. Skip the narrower staircases.
  const landings: {x:number; z:number; dx:number; dz:number}[]=[];
  // Geometry is ordered by section, so the adjacent point in the same row
  // can be several hundred indices away, especially at a corner.
  const row:number[]=[];
  for(let i=0;i<data.seat.length;i+=4)if(data.seat[i+1]===910)row.push(i);
  for(let k=0;k<row.length;k++){
    const i=row[k],j=row[(k+1)%row.length];
    const dx=data.seat[i]-data.seat[j],dz=data.seat[i+2]-data.seat[j+2];
    const d=Math.hypot(dx,dz);
    if(d>300&&d<420)landings.push({x:(data.seat[j]+dx*.5)/100,z:(data.seat[j+2]+dz*.5)/100,dx:dx/d,dz:dz/d});
  }
  const occupied = new Set<string>();
  const atlas = own(
    new THREE.DataTexture(
      crowdPoses(crowdColours(Uint8Array.from(atob(data.fans),(c)=>c.charCodeAt(0)),homeColor,awayColor)),
      512,
      512,
    ),
  );
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.magFilter = THREE.LinearFilter;
  atlas.minFilter = THREE.LinearMipmapLinearFilter;
  atlas.generateMipmaps = true;
  atlas.needsUpdate = true;

  const crowdGeometry = own(new THREE.PlaneGeometry(0.89, 1.68));
  const phase = {value:0}, reaction={value:0}, visitors={value:0};
  const crowdGoal=new CrowdGoal();
  const wave={value:new THREE.Vector3()},attention={value:new THREE.Vector2()};
  let lastClock=-1;
  const crowdMaterial = own(
    new THREE.MeshBasicMaterial({
      map: atlas,
      alphaTest: 0.38,
      color: 0x888c9f,
    }),
  );
  crowdMaterial.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      crowdGoal,
      fanTime: phase,
      fanReaction: reaction,
      fanGuests: visitors,
      fanWave: wave,
    });
    shader.vertexShader = goalMotionShader+
      "varying float spill; uniform float fanTime,fanReaction,fanGuests; uniform vec3 fanWave;\n" +
      shader.vertexShader
        .replace(
          "#include <uv_vertex>",
          `#include <uv_vertex>
          float tile=floor(instanceMatrix[0].y*16.+.5);
          vec4 seat=modelMatrix*instanceMatrix[3];
          float seatNoise=fract(dot(seat.xz,vec2(1.901,.823))+seat.y*.39);
          float flipUV=mix(vMapUv.x,1.-vMapUv.x,step(.49,seatNoise));
          vMapUv.x=(clamp(flipUV,.016,.984)+tile)/8.;`,
        )
        .replace(
          "#include <project_vertex>",
          `
        float support=tile==5.?fanGuests:fanReaction;
        float waveFront=smoothstep(.911,.998,dot(normalize(seat.xz),fanWave.xy))*fanWave.z;
        float delay=.45+.21*seatNoise;
        float surge=goalMotion(seat.xyz,seatNoise,tile==5.);
        float cheer=max(max(surge,waveFront),smoothstep(delay,delay+.31,support)*(1.-crowdGoal.w));
        float breath=sin(fanTime*(1.71+seatNoise)+tile+seatNoise*18.);
        float rise=cheer*(.26+.098*seatNoise+.048*breath)+.051*support+.098*min(0.,surge);
        // Keep a fraction of supporters clapping at chest height.
        float gesture=step(.24,cheer)*step(.12,seatNoise);
        float elbow=step(.69,cheer)*step(.29,seatNoise);
        float pose=gesture+elbow*(1.+step(.29,breath));
        vMapUv.y=.25*(clamp(vMapUv.y,.009,.991)+pose);
        float width=.89+.23*fract(seatNoise*7.9);
        float height=.939+.116*seatNoise;
        float sway=uv.y*uv.y*(.018+.046*cheer)*breath;
        vec3 right=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0])+vec3(.00001,0.,0.));
        vec3 card=right*(position.x*width+sway);
        card.y=-.84+(position.y+.84)*height+uv.y*rise;
        // Upper rows remain in shadow. Light falls from the LED lips,
        // with occasional open boxes and a little bounce off the ice.
        float edge=min(abs(seat.y-4.4),abs(seat.y-9.2));
        float aisle=.54+.46*sin(atan(seat.z,seat.x)*18.);
        spill=(.066+.42*exp(-.184*seat.y)+.185*exp(-edge*.85)+.094*aisle+.15*cheer)
          *(.65+.35*seatNoise)*(.64+.36*uv.y);
        vec4 mvPosition=viewMatrix*vec4(seat.xyz+card,1.);
        gl_Position=projectionMatrix*mvPosition;
      `,
        );
    shader.fragmentShader="varying float spill;\n"+shader.fragmentShader.replace("#include <opaque_fragment>",
      "outgoingLight*=spill;\n#include <opaque_fragment>");
  };
  // Billboards use only the translation. Keep their atlas column in an
  // unused matrix channel so one compact draw can serve all eight outfits.
  const upper:THREE.Matrix4[]=[];
  crowdGeometry.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,.27,0),1.52);
  const lower = Array.from({ length: 8 }, () => [] as THREE.Matrix4[]);
  // The expanded bench has a glass wall at z = -17 m. Leave room for
  // a cheering fan's arms, tapering the setback over four rows. Use
  // the source coordinates for the occupancy lookup on both passes.
  const bowlDepth = (x:number, z:number) => {
    const behindBench = z < 0 && Math.abs(x) < 1550;
    return z / 100 - (behindBench ? .44 * THREE.MathUtils.clamp((2033 + z) / 324, 0, 1) : 0);
  };
  for (let i = 0; i < data.attendance.length / 4; i++) {
    const j = i * 4,
      a = data.attendance;
    const x = a[j],
      y = a[j + 1],
      z = a[j + 2];
    occupied.add([x, y - 2, z].join(","));
    if (y < 220) {
      dummy.position.set(x / 100, y / 100, bowlDepth(x,z));
      dummy.rotation.y = Math.atan2(-x, -z);
      dummy.updateMatrix();
      lower[a[j + 3]].push(dummy.matrix.clone());
      continue;
    }
    dummy.rotation.y = 0;
    const [xx,yy,zz]=housePoint(house,x/100,y/100-.02,z/100);
    dummy.position.set(xx,yy+.82,zz);
    dummy.updateMatrix();
    const seat=dummy.matrix.clone();
    seat.elements[1]=a[j+3]/16;
    upper.push(seat);
  }
  // Follow the glass through the corners. Build in source-bowl metres.
  const railSeats: THREE.Matrix4[] = [], decks: THREE.Matrix4[] = [];
  for (let row = 0; row < 2; row++) {
    const radius = 8.4 + .96 + row * .89;
    let section = 0;
    const sectionSeats = (length: number, sample: (t:number) => number[]) => {
      const count = Math.floor(length / .67);
      for (let i = 0; i < count; i++) {
        const [x,z,nx,nz] = sample((i+.5)/count);
        if ((z < -12 && Math.abs(x)<16.4) || (z>12 && Math.abs(x)<7.8)) continue;
        const height = .24 + .26*row;
        dummy.rotation.y = Math.atan2(-nx,-nz);
        dummy.position.set(x,height/2,z);
        dummy.scale.set(length/count+.018,height,.92);
        dummy.updateMatrix();
        decks.push(dummy.matrix.clone());
        dummy.scale.setScalar(1);
        if (i===0 || i%19===18) continue;
        dummy.position.y = height;
        dummy.updateMatrix();
        railSeats.push(dummy.matrix.clone());
        let seatId=i+row*151+section*431;
        seatId=Math.imul(seatId^(seatId>>>7),0x7feb352d);
        seatId=(seatId^(seatId>>>13))>>>0;
        if(seatId%17!==0)lower[seatId%lower.length].push(dummy.matrix.clone());
      }
      section++;
    };
    for (const sign of [-1,1]) {
      sectionSeats(43.2,t=>[(t-.5)*43.2,sign*(4.6+radius),0,sign]);
      sectionSeats(9.2,t=>[sign*(21.6+radius),(t-.5)*9.2,sign,0]);
      for (const end of [-1,1]) sectionSeats(radius*Math.PI/2,t=>{
        const nx=sign*Math.cos(t*Math.PI/2), nz=end*Math.sin(t*Math.PI/2);
        return [sign*21.6+nx*radius,end*4.6+nz*radius,nx,nz];
      });
    }
  }
  const risers = new THREE.InstancedMesh(own(new THREE.BoxGeometry()),own(new THREE.MeshStandardMaterial({color:0x292f39,roughness:.96})),decks.length);
  decks.forEach((m,i)=>risers.setMatrixAt(i,m));
  risers.layers.set(1);
  bowl.add(risers);
  // Cull at the original 12-sector granularity, then draw matching
  // sections together. Repack only when a sector enters/leaves a view
  // or crosses the original 21 m LOD threshold (14% hysteresis).
  const views:((eye:THREE.Camera,clip:THREE.Frustum,mirror:boolean)=>void)[]=[];
  const cone=new IceCone();
  let detailed=high;
  function seatSections(geometry:THREE.BufferGeometry,material:THREE.Material,matrices:THREE.Matrix4[],name:string,detail?:THREE.BufferGeometry){
    if(!matrices.length)return;
    const sections=new Map<number,THREE.Matrix4[]>();
    for(const matrix of matrices){
      const e=matrix.elements;
      const sector=Math.floor((Math.atan2(e[14],e[12])+Math.PI)*6/Math.PI)%12;
      const section=sections.get(sector);
      if(section)section.push(matrix);
      else sections.set(sector,[matrix]);
    }
    // Keep the original sector radii for LOD/hysteresis. Within a sector
    // use smaller spatial cells only to reject fully invisible seats.
    const cells:{sphere:THREE.Sphere;data:Float32Array}[]=[];
    const chunks=Array.from(sections.values(),section=>{
      const mesh=new THREE.InstancedMesh(geometry,material,section.length);
      const groups=new Map<number,THREE.Matrix4[]>();
      section.forEach((m,i)=>{
        mesh.setMatrixAt(i,m);
        const e=m.elements,id=128*Math.floor(e[12]/4)+Math.floor(e[14]/4);
        const items=groups.get(id);
        if(items)items.push(m);else groups.set(id,[m]);
      });
      mesh.computeBoundingSphere();
      const bounds=mesh.boundingSphere!;
      if(detail){bounds.center.y+=.17;bounds.radius+=.47}
      const start=cells.length;
      const base=new THREE.Sphere();
      if(!geometry.boundingSphere)geometry.computeBoundingSphere();
      base.copy(geometry.boundingSphere!);
      if(detail){
        if(!detail.boundingSphere)detail.computeBoundingSphere();
        base.union(detail.boundingSphere!);
        base.radius+=.68; // head turn, both sleeves and raised hands
      }
      const scratch=new THREE.Sphere();
      for(const group of groups.values()){
        const sphere=new THREE.Sphere(),data=new Float32Array(group.length*16);
        group.forEach((m,i)=>{
          m.toArray(data,i*16);
          sphere.union(scratch.copy(base).applyMatrix4(m));
        });
        cells.push({sphere,data});
      }
      return {bounds,start,end:cells.length};
    });
    const pass=(geo:THREE.BufferGeometry,suffix:string)=>{
      const mesh=own(new THREE.InstancedMesh(geo,material,matrices.length));
      mesh.layers.set(1);
      mesh.name=name+suffix;
      mesh.frustumCulled=false;
      mesh.visible=false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      bowl.add(mesh);
      const list=new Uint16Array(cells.length);
      let count=0,lastCount=0,dirty=false;
      return {
        hide(){mesh.visible=false},
        add(index:number){
          if(list[count]!==index)dirty=true;
          list[count++]=index;
        },
        flush(){
          mesh.visible=count!==0;
          if(count && (dirty || lastCount!==count)){
            let offset=0;
            for(let i=0;i<count;i++){
              const data=cells[list[i]].data;
              mesh.instanceMatrix.array.set(data,offset);
              offset+=data.length;
            }
            mesh.count=offset/16;
            mesh.instanceMatrix.clearUpdateRanges();
            mesh.instanceMatrix.addUpdateRange(0,offset);
            mesh.instanceMatrix.needsUpdate=true;
          }
          lastCount=count;
          count=0;dirty=false;
        }
      };
    };
    // The reflected bowl and the camera alternate every frame. Sharing one
    // instance buffer between them dirties both even on a stationary shot.
    // Allocate the mirror only when the game actually uses reflections.
    const makeEye=()=>({near:detail?pass(detail,""):undefined,far:pass(geometry,detail?" | compact":"")});
    const main=makeEye();
    let reflected:ReturnType<typeof makeEye>|undefined;
    const sphere=new THREE.Sphere(), eyePosition=new THREE.Vector3();
    const previous=[0,0];
    views.push((eye,clip,mirror)=>{
      const {near,far}=mirror ? reflected??=makeEye() : main;
      const hidden=mirror?main:reflected;
      hidden?.near?.hide();
      hidden?.far.hide();
      eyePosition.setFromMatrixPosition(eye.matrixWorld);
      const zoom=(eye as THREE.PerspectiveCamera).zoom||1;
      const pass=mirror?1:0;
      let close=0;
      for(let i=0;i<chunks.length;i++){
        const bit=1<<i,chunk=chunks[i];
        sphere.copy(chunk.bounds).applyMatrix4(bowl.matrixWorld);
        const limit=zoom*21*(previous[pass]&bit?1:.86);
        if(!clip.intersectsSphere(sphere) || mirror && !cone.intersects(sphere))continue;
        const full=near && detailed && sphere.center.distanceToSquared(eyePosition)<limit*limit;
        if(full)close|=bit;
        const draw=full?near:far;
        for(let j=chunk.start;j<chunk.end;j++){
          sphere.copy(cells[j].sphere).applyMatrix4(bowl.matrixWorld);
          if(clip.intersectsSphere(sphere) && (!mirror || cone.intersects(sphere)))draw.add(j);
        }
      }
      previous[pass]=close;
      near?.flush();
      far.flush();
    });
  }
  const nearMat = own(
    new THREE.MeshStandardMaterial({vertexColors:true,color:0x838388,roughness:.92}),
  );
  const portraits=own(crowdPortraits());
  // One shared two-tile print for the entire lower bowl. No per-seat
  // textures or material variants when a club crest becomes available.
  const print=document.createElement("canvas");
  print.width=256;print.height=128;
  const emblems=own(new THREE.CanvasTexture(print));
  emblems.colorSpace=THREE.SRGBColorSpace;
  function setFanCrest(road:boolean,image:HTMLImageElement){
    const c=print.getContext("2d");
    if(!c||!image.naturalWidth||!image.naturalHeight)return;
    const k=119/Math.max(image.naturalWidth,image.naturalHeight);
    const w=image.naturalWidth*k,h=image.naturalHeight*k,offset=road?128:0;
    c.clearRect(offset,0,128,128);
    c.drawImage(image,offset+64-w/2,64-h/2,w,h);
    emblems.needsUpdate=true;
  }
  nearMat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{
      crowdGoal,crowdRise:reaction,crowdVisitors:visitors,crowdFocus:attention,crowdClock:phase,crowdWave:wave,
      crowdPrint:{value:portraits},crowdEmblems:{value:emblems},crowdHome:{value:new THREE.Color(homeColor)},crowdRoad:{value:new THREE.Color(awayColor)},
    });
    crowdDetail(shader);
  };
  const fanScale=new THREE.Vector3();
  lower.forEach((matrices,i)=>{
    for(const matrix of matrices){
      const e=matrix.elements;
      const seed=THREE.MathUtils.euclideanModulo(e[12]*1.6963+e[14]*.9731,1);
      const width=.906+.173*seed;
      matrix.scale(fanScale.set(width,.921+.151*THREE.MathUtils.euclideanModulo(seed*6.79,1),width));
    }
    const compact=own(rinksideFan(i,homeColor,awayColor,false));
    const full=own(rinksideFan(i,homeColor,awayColor));
    seatSections(compact,nearMat,matrices,"Match Night | lower bowl fans "+i,full);
  });
  seatSections(crowdGeometry,crowdMaterial,upper,"Match Night | upper bowl fans");
  // Occupied seats are covered by spectator portraits. Draw the original
  // three-dimensional seat shells in the visible gaps.
  const chair = own(new THREE.BufferGeometry());
  chair.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      data.chair[0].map((x) => x / 1000),
      3,
    ),
  );
  chair.setIndex(data.chair[1]);
  chair.computeVertexNormals();
  const chairMaterial=own(new THREE.MeshStandardMaterial({color:house.seats,roughness:.71}));
  const emptySeats:THREE.Matrix4[]=[];
  // These backs face the concourse. From a high camera the nearest rows
  // used to show standing cards on bare concrete. A curved vinyl back,
  // padded top edge and dark footing share one buffer across the building.
  const backs=own(new THREE.BufferGeometry());
  backs.setAttribute("position",new THREE.Float32BufferAttribute([
    -.207,.12,-.20, .207,.12,-.20, -.239,.82,-.323, .239,.82,-.323,
    -.205,.928,-.328, .205,.928,-.328, -.205,.928,-.258, .205,.928,-.258,
    -.218,.445,.156, .218,.445,.156,
  ],3));
  backs.setIndex([0,2,1,1,2,3,2,4,3,3,4,5,4,6,5,5,6,7,8,2,9,9,2,3]);
  backs.computeVertexNormals();
  const backMat=own(new THREE.MeshStandardMaterial({color:new THREE.Color(house.seats).multiplyScalar(.71),
    roughness:.58,side:THREE.DoubleSide}));
  const filledSeats:THREE.Matrix4[]=[];
  for (let i = 0; i < data.seat.length; i += 4) {
    const x = data.seat[i],
      y = data.seat[i + 1],
      z = data.seat[i + 2];
    let filled = false;
    for (let dx = -1; dx <= 1 && !filled; dx++)
      for (let dz = -1; dz <= 1 && !filled; dz++)
        filled = occupied.has([x + dx, y, z + dz].join(","));
    dummy.position.set(...housePoint(house,x/100,y/100,bowlDepth(x,z)));
    dummy.rotation.y = data.seat[i + 3] / 1000;
    dummy.updateMatrix();
    (filled?filledSeats:emptySeats).push(dummy.matrix.clone());
  }
  seatSections(backs,backMat,filledSeats,"Home seats • "+house.name);
  seatSections(chair,chairMaterial,emptySeats.concat(railSeats),"Match Night | seats");
  // Replace the three continuous bench-side strips with fixed panels and
  // hinged leaves. Keep the bench floors and the corner panels from Blender.
  const panels = unpack<Batch>(rinkData);
  // Give the coaches their own step in front of the rear glass. The
  // original back wall cut through them at shoulder height.
  for(const [xyz] of Object.values(panels)){
    for(let i=0;i<xyz.length;i+=3){
      if(xyz[i+2] <= -16065 && Math.abs(xyz[i])<15100)xyz[i+2]-=865;
    }
  }
  // Merge the Blender kit, including its team-coloured trim, into the
  // arena surface. Both benches share the existing opaque draw.
  for(const [key,[xyz,tri]] of Object.entries(unpack<Batch>(dugout))){
    for(const side of [0,1]){
      const color=new THREE.Color(side?awayColor:homeColor);
      const paint=key==="0,0,1"?color.toArray().map(c=>Math.round(c*255)).join(","):key;
      const [points,faces]=panels[paint+",255"]??=[[],[]];
      const first=points.length/3;
      for(let j=0;j<xyz.length;j+=3)points.push(xyz[j]+BENCH.centerX[side]*1000,xyz[j+1],xyz[j+2]);
      for(const index of tri)faces.push(index+first);
    }
  }
  // Dark vinyl cushion instead of a bare plywood slab.
  const cushion=panels["125,84,46,255"];
  if(cushion){delete panels["125,84,46,255"];panels["22,30,39,255"]=cushion;}
  const strips = [
    { key:"209,217,217,255", y:.625, h:.91, z:-13.2, depth:.07 },
    { key:"240,135,5,255", y:.09, h:.18, z:-13.191, depth:.075 },
    { key:"9,12,15,255", y:1.09, h:.035, z:-13.296, depth:.193 },
  ];
  for (const strip of strips) {
    const [points, indices] = panels[strip.key];
    const keep = [];
    for (let i=0; i<indices.length; i+=3) {
      const face=indices.slice(i,i+3);
      const xs=face.map(v=>points[v*3]);
      if (Math.min(...xs)<-22000 && Math.max(...xs)>22000 &&
          face.every(v=>Math.abs(points[v*3+2]+13200)<210)) continue;
      keep.push(...face);
    }
    panels[strip.key][1]=keep;
  }
  const rink = shell(
    panels,
    "Match Night | boards, glass, benches and goals",
    1000,
    0,
  );
  const doorWidth = 1.35;
  const doors = BENCH.centerX.map(x => {
    const pivot = new THREE.Group();
    pivot.position.set(x-doorWidth/2,0,-RINK.boardsZ);
    rink.add(pivot);
    return pivot;
  });
  for (const strip of strips) {
    const rgb=strip.key.split(",").map(Number);
    const material=own(new THREE.MeshStandardMaterial({color:new THREE.Color(rgb[0]/255,rgb[1]/255,rgb[2]/255),roughness:.78}));
    const panel=(parent:THREE.Group,left:number,right:number,z:number) => {
      const mesh=new THREE.Mesh(own(new THREE.BoxGeometry(right-left,strip.h,strip.depth)),material);
      mesh.position.set((left+right)/2,strip.y,z);
      parent.add(mesh);
    };
    let left=-22.367;
    doors.forEach((door,i)=>{
      panel(rink,left,door.position.x,strip.z);
      panel(door,0,doorWidth,strip.z+RINK.boardsZ);
      left=BENCH.centerX[i]+doorWidth/2;
    });
    panel(rink,left,22.367,strip.z);
  }
  const architecture = unpack<Record<string,[number[],number[],string[]]>>(architectureData);
  const overhead = new THREE.Group(), gallery = new THREE.Group();
  const palette = new Map<string,THREE.Color>();
  for (const [name,[positions,indices,swatches]] of Object.entries(architecture)) {
    // The full-colour fascias in the house replace the neutral ribbon.
    if(name==="ribbon" || name==="luminaires")continue;
    if(name!=="soffit"){
      for(let i=0;i<positions.length;i+=3){
        const p=housePoint(house,positions[i],positions[i+1],positions[i+2]);
        for(let j=0;j<3;j++)positions[i+j]=p[j];
      }
    }
    const vertices = new Float32Array(indices.length*3), colors = new Float32Array(vertices.length);
    indices.forEach((index,i)=>{
      const swatch = swatches[Math.floor(i/3)];
      let color = palette.get(swatch);
      if (!color) { color = new THREE.Color(swatch); palette.set(swatch,color); }
      color.toArray(colors,i*3);
      for (let axis=0;axis<3;axis++) vertices[i*3+axis]=positions[index*3+axis];
    });
    const geo=own(new THREE.BufferGeometry());
    geo.setAttribute("position",new THREE.BufferAttribute(vertices,3));
    geo.setAttribute("color",new THREE.BufferAttribute(colors,3));
    geo.computeVertexNormals();
    const parameters={vertexColors:true,side:THREE.DoubleSide};
    const material=name==="concourse"
      ? new THREE.MeshStandardMaterial({...parameters,roughness:.88})
      : new THREE.MeshBasicMaterial(parameters);
    if (name==="soffit" || name==="suite lights") {
      const roof=name==="soffit";
      material.onBeforeCompile=shader=>{
        shader.vertexShader="varying vec3 buildingPoint;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nbuildingPoint=position;");
        const light=roof ? `
          vec2 q=buildingPoint.xz/vec2(68.,51.);
          float radial=length(q);
          float seam=cos(atan(q.y,q.x)*64.);
          float bounce=.042+.15*exp(-12.*(radial-.48)*(radial-.48))+.055*(1.-seam);
          diffuseColor.rgb *= vec3(.80,.73,.86)*bounce;
        ` : `
          float along=buildingPoint.x*.81+buildingPoint.z*.43;
          float mullion=smoothstep(.05,.14,fract(along));
          float sill=smoothstep(.05,.20,fract(buildingPoint.y*1.8));
          float interior=.30+.70*smoothstep(-.5,.75,sin(floor(along)*7.81));
          diffuseColor.rgb *= (.25+.75*mullion)*(.28+.72*sill)*interior;
        `;
        shader.fragmentShader="varying vec3 buildingPoint;\n"+shader.fragmentShader.replace("#include <color_fragment>","#include <color_fragment>\n"+light);
      };
      material.customProgramCacheKey=()=>name;
    }
    const mesh=new THREE.Mesh(geo,own(material));
    mesh.name=name;
    (name==="soffit" ? overhead : gallery).add(mesh);
  }
  return {
    doors, overhead, gallery, landings, panelsInPlay, setFanCrest,
    prepareSeats(eye:THREE.Camera,clip:THREE.Frustum,mirror:boolean){
      if(mirror)cone.set(eye);
      for(const draw of views)draw(eye,clip,mirror);
    },
    setCrowdDetail(high:boolean){detailed=high},
    bowl,
    ceiling,
    rink,
    react(clock:number,goal:boolean,danger:boolean,playing:boolean,puckX:number,puckZ:number,scored=goal){
      const dt=clock-lastClock;
      if(lastClock<0||dt<0){
        attention.value.set(puckX,puckZ);
        reaction.value=visitors.value=wave.value.z=0;
      }else{
        attention.value.x=THREE.MathUtils.damp(attention.value.x,puckX,6,dt);
        attention.value.y=THREE.MathUtils.damp(attention.value.y,puckZ,6,dt);
      }
      phase.value=clock;
      crowdGoal.update(clock,scored?(goal?1:-1):0,puckX);
      const chance=danger ? .48 : 0;
      const dtSafe=Math.max(0,dt);
      const localTarget=scored ? (goal ? 1 : .1) : chance;
      const guestTarget=scored ? (goal ? .1 : 1) : chance;
      // Standing and sitting have different time courses. A lull or a cut to
      // the replay must not snap several hundred people down in a few frames.
      reaction.value=THREE.MathUtils.damp(reaction.value,localTarget,reaction.value>localTarget?1.34:2.54,dtSafe);
      visitors.value=THREE.MathUtils.damp(visitors.value,guestTarget,visitors.value>guestTarget?1.34:2.54,dtSafe);
      lastClock=clock;
      const t=(clock+37)%92;
      const front=playing&&!danger&&!scored&&t<9;
      const arc=(t/9)*Math.PI*2-Math.PI;
      const strength=THREE.MathUtils.damp(wave.value.z,front?1:0,5.2,dtSafe);
      if(strength>.001)wave.value.set(Math.cos(arc),Math.sin(arc),strength);
      else wave.value.set(0,0,0);
    },
  };
}
