import {transformBranches} from "./poseMath";
import {SeatMotion} from "./seatMotion";
import {RosterInk} from "./kitInstances";
import { displayText } from "../i18n/runtime";
import { BenchRail } from "./skinnedBounds";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import {shareFramePalettes,updateArenaTransforms} from "./poseMath";
import {BenchDraw,collectContactShadows} from "./benchDraw";
import {LINE_START,fightAxis,ramp} from "../engine/afterWhistle";
import {clearGoalView,goalLens} from "./goalGlide";
import {exitSpeed,enterIce,getReady,railZ,benchStep,glideFromRail} from "./benchChange";
import {readLane} from "./lanePosture";
import {blockReach} from "../engine/shotBlock";
import {readCrease} from "./creaseMotion";
import type { Event, Team } from "../engine/types";
import { coverMotion } from "../engine/coverRush";
import { DRAW_SECONDS, type SkaterBody, type SpatialCue, type SpatialFrame, type SpatialStoppage } from "../engine/spatialMatch";
import {relievePostPressure} from "../engine/goalGeometry";
import { BENCH, PENALTY_BOX, RINK, boardEdge, separateSkaters } from "../engine/rink";
import { clearSkaterNet, skaterNetRoute, insideNet, PUCK_RADIUS, GOAL_HEIGHT, GOAL_HALF_WIDTH } from "../engine/goalGeometry";
import type { RigState } from "./hockeyRig";
import { type RigLike } from "./skinnedRig";
import {attackingEnd,PassingView,RinkFraming} from "./rinkFraming";
import {quickRelease,followThrough,changeSkaterRigs,IceTimeline,drawFall,ShotClock,DiscTilt,FlightFinish,landsAtDot,poseCues,passPocket,padLoad} from "./iceTimeline";
import {receivePocket,sampleCarry,samplePass} from "./stickSample";
import {stickSide} from "../engine/handedness";
import {readScrum} from "./scrumMotion";
import {sampleStrike,tipPosition,wristSweep} from "./strikeMotion";
import {WRIST_RELEASE} from "../engine/wristShot";
import { TrackSmoother } from "./motionSmoothing";
import { buildArena, insideBoards } from "./arenaScene";
import { vulcanizedDisc } from "./rubberStamp";
import {SkateWake} from "./skateWake";
import {StickTraffic} from "./stickTraffic";
import {PadSeparation} from "./padSeparation";
import { MatchNightFactory } from "./matchNightRig";
import {routeOfficial,clearOfficial,refStation,blueLineStation,yieldLane} from './officialRoute';
import { CAMERA_MODES, type CameraMode } from "./cameraModes";
import { gameAudio } from "./audio";
import { buildIceFx, buildPost, enableShadows, paintArenaProgress, tickShadows } from "./arenaFx";
import { initialArenaQuality, rinkLighting, type ArenaQuality } from "./arenaQuality";
import { BrokenStick } from "./brokenStick";
import { MatchView } from "./matchView";
import { BroadcastDirector } from "./broadcastDirector";
import Select from "./Select";
export { CAMERA_MODES, type CameraMode };

export { kitFor } from "./teamKit";
import { kitFor } from "./teamKit";

const refereeAudio={
  ru:{holding:new URL("../assets/match-night/ru-holding.wav",import.meta.url).href,roughing:new URL("../assets/match-night/ru-roughing.wav",import.meta.url).href},
  en:{holding:new URL("../assets/match-night/en-holding.wav",import.meta.url).href,roughing:new URL("../assets/match-night/en-roughing.wav",import.meta.url).href}
};
const _focusTarget = new THREE.Vector3();
const _v = new THREE.Vector3();

/** Players dressed for the game: four lines, three pairs and the goalies. */
function dressed(team: Team) {
  const ids = [...team.lines.flat(), ...team.defense.flat()];
  const goalies = team.players.filter((p) => p.pos === "G" && !p.injury)
    .sort((a,b)=>Number(b.id===team.goalie)-Number(a.id===team.goalie))
    .slice(0,2).map(p=>p.id);
  const list = [...new Set([...ids, ...goalies])]
    .map((id) => team.players.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => !!p && !p.injury);
  return list.sort((a, b) => Number(a.pos === "G") - Number(b.pos === "G") || Number(a.pos === "D") - Number(b.pos === "D"));
}

/** A referee or linesman who skates after play and runs faceoffs. */
interface Official {
  evade?:number;
  rig: RigLike;
  role: "referee" | "linesman";
  x: number;
  z: number;
  vx: number;
  vz: number;
}

/**
 * Event-driven presentation layer for the live match: it renders what the
 * simulation reports and never invents or changes a result.
 */
export default function MatchArena3D({ home, away, event, running, spatial, playback = 1, camera: cameraProp, onCamera, reviewMode=false, height, language = "ru", scoreboard, visible=true, sequence=0, cutEnd, presented, onFailure, onProgress }: {
  onProgress?:(percent:number)=>void;
  visible?:boolean; sequence?:number; cutEnd?:number; presented?:(seq:number)=>void; onFailure?:()=>void;
  home: Team; away: Team; event?: Event; running: boolean; spatial?: SpatialFrame; playback?: number;
  /** Controlled camera; when omitted the arena shows its own camera menu. */
  reviewMode?:boolean;
  camera?: CameraMode; onCamera?: (mode: CameraMode) => void;
  /** CSS height of the view; defaults to a responsive panel height. */
  height?: string; language?: "ru" | "en";
  /** Live score for the centre-hung scoreboard. */
  scoreboard?: { home: number; away: number; clock: string; period: string };
}) {
  const host = useRef<HTMLDivElement>(null);
  const sceneState=useRef({visible,sequence,cutEnd,presented});
  sceneState.current={visible,sequence,cutEnd,presented};
  const wake=useRef<()=>void>(()=>{});
  const scoreRef = useRef(scoreboard);
  scoreRef.current = scoreboard;
  const current = useRef({ event, running, spatial, playback, reviewMode });
  current.current = { event, running, spatial, playback, reviewMode };
  const [ownCamera, setOwnCamera] = useState<CameraMode>("broadcast");
  const cameraMode = cameraProp ?? ownCamera;
  const mode = useRef(cameraMode);
  mode.current = cameraMode;
  const [unavailable, setUnavailable] = useState(false);
  const [initialize,setInitialize]=useState(false);
  useEffect(()=>{
    // Show the loading screen before constructing the WebGL scene.
    onProgress?.(5);
    let frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(()=>setInitialize(true));});
    return ()=>cancelAnimationFrame(frame);
  },[onProgress]);
  const [quality,setQuality]=useState<ArenaQuality>(initialArenaQuality);
  const applyQuality=useRef<((q:ArenaQuality)=>void)|undefined>(undefined);
  useEffect(() => {
    const container = host.current;
    if (!initialize || !container) return;
    const data0 = current.current.spatial;
    let renderer: THREE.WebGLRenderer;
    // The canvas only receives the final full-screen triangle. MSAA belongs
    // on the HDR scene target in buildPost, before depth and colour resolve.
    try { renderer = new THREE.WebGLRenderer({ antialias:false,powerPreference:"high-performance" }); }
    catch { setUnavailable(true); onFailure?.(); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = quality==="high" ? THREE.AgXToneMapping : THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.appendChild(renderer.domElement);
    const contextLost=()=>onFailure?.();
    renderer.domElement.addEventListener("webglcontextlost",contextLost);
    const scene = new THREE.Scene();
    const debris=new BrokenStick();scene.add(debris.root);
    scene.matrixAutoUpdate=false;
    scene.matrixWorldAutoUpdate=false;
    // All match cameras and quality settings use the same hand sockets.
    // The primitive rig is a motion driver, never a playable second grip.
    let factory:MatchNightFactory;
    try { factory=new MatchNightFactory(); }
    catch {
      renderer.domElement.removeEventListener("webglcontextlost",contextLost);
      renderer.dispose();
      renderer.domElement.remove();
      setUnavailable(true);
      onFailure?.();
      return;
    }
    factory.knitFinish.value=quality==="high"?1:quality==="medium"?.38:0;
    const arena = buildArena(scene, home, away,quality==="high"?1.65:quality==="medium"?1.3:1);
    renderer.toneMappingExposure = arena.preset.exposure;
    const iceFx = buildIceFx(scene,arena.ice,quality==="high"?.42:quality==="medium"?.36:.28);
    let activeQuality=quality;
    let lighting=rinkLighting(scene,arena.ice,quality,[home.color,away.color],home.id);
    enableShadows(renderer,scene,Math.min(renderer.capabilities.maxTextureSize,quality==="high"?4096:quality==="medium"?3072:2048));
    applyQuality.current=q=>{
      if(q===activeQuality)return;
      activeQuality=q;
      factory.knitFinish.value=q==="high"?1:q==="medium"?.38:0;
      lighting.dispose();
      renderer.toneMappingExposure=arena.preset.exposure;
      renderer.toneMapping=q==="high"?THREE.AgXToneMapping:THREE.ACESFilmicToneMapping;
      arena.setIceScale(q==="high"?1.65:q==="medium"?1.3:1);
      iceFx.setReflectionScale(q==="high"?.42:q==="medium"?.36:.28);
      lighting=rinkLighting(scene,arena.ice,q,[home.color,away.color],home.id);
      enableShadows(renderer,scene,Math.min(renderer.capabilities.maxTextureSize,q==="high"?4096:q==="medium"?3072:2048));
      for(const {rig} of actors)rig.setIceShadows?.(q);
    };
    let lastPeriod = "";
    let frameNo = 0;
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 260);
    camera.layers.enable(1);
    const kits = [kitFor(home, false), kitFor(away, true)];
    const teams = [home, away];
    const rosters = teams.map(team => new Map(team.players.map(player => [player.id, player])));
    const playerOf = (side: number, id: string) => rosters[side].get(id);

    // --- on-ice actors: up to six skaters (6v5 with the goalie pulled) + goalie
    const actors: { rig: RigLike; side: number; slot: number }[] = [];
    const runnerContact=new THREE.Vector3(),runnerAxis=new THREE.Vector3();
    const iceContacts:Parameters<typeof iceFx.skate>[0]=[];
    teams.forEach((_team, side) => {
      for (let slot = 0; slot < 7; slot++) {
        const rig:RigLike = slot === 6 ? factory.goalie(kits[side]) : factory.skater(kits[side]);
        rig.setIceShadows?.(quality);
        rig.setVisible(false);
        scene.add(rig.root); actors.push({ rig, side, slot });
      }
    });
    // --- benches: every dressed player has a seat and a full figure. Players
    // skate between the ice, their bench gate and the penalty box.
    type Spot = { x: number; z: number };
    interface Member { rig: RigLike; id: string; side: number; seatX: number; mode: "seat" | "moving" | "box"; x: number; z: number; vx: number; vz: number; path: Spot[]; boxSeat?: Spot }
    const bench: Member[] = [];
    const breath=new WeakMap<RigLike,SeatMotion>(),sampled:SeatMotion[]=[];
    const memberOf = new Map<string, Member>();
    teams.forEach((team, side) => {
      const list = dressed(team);
      const span = BENCH.halfLength * 2 - 0.8;
      list.forEach((p, i) => {
        const rig = p.pos === "G" ? factory.goalie(kits[side]) : factory.skater(kits[side]);
        rig.setIdentity(p, p.pos);
        const seatX = BENCH.centerX[side] - span / 2 + (span * i) / Math.max(1, list.length - 1);
        rig.place(seatX, BENCH.seatZ, 0);
        rig.setState("seated", (i * 0.37) % 1);
        scene.add(rig.root);
        const m: Member = { rig, id: p.id, side, seatX, mode: "seat", x: seatX, z: BENCH.seatZ, vx: 0, vz: 0, path: [] };
        bench.push(m);
        memberOf.set(p.id, m);
      });
    });
    const benchDoor = (m: Member): Spot => ({ x: BENCH.centerX[m.side], z: BENCH.doorZ });
    const boxDoor = (side: number): Spot => ({ x: PENALTY_BOX.centerX[side], z: PENALTY_BOX.doorZ });
    // --- coaches: head coach and assistant behind each bench, on the step
    const coaches = teams.flatMap((team, side) => ["Head coach","Forwards coach","Defence coach","Athletic trainer","Equipment manager"].map((role,k) => {
      const rig:RigLike = factory.coach(team.color, ["#202a38","#353b48","#27364a","#364e5a","#2e3239"][k]);
      rig.setIdentity({ id: `${team.id}-coach-${k}`, name: role, number: 0 }, "C");
      const x = BENCH.centerX[side] + [0,-2.2,2.3,-4.8,4.9][k];
      rig.root.position.y = .31;
      rig.place(x, BENCH.seatZ - .81, 0);
      scene.add(rig.root);
      return { rig, side, head: k === 0, assistant:k===1 || k===2, trainer:k===3, x };
    }));
    const prevOnIce = new Set<string>();
    const coasting = new Set<string>();
    let icePrimed = false;
    const lastIce = new Map<string, Spot & {pace:number}>();
    const padSeparation=new PadSeparation();
    const stickTraffic=new StickTraffic();
    type VisualBody = Spot & {unarmed?:boolean;massKg?:number;rig: RigLike; goalie: boolean; vx: number; vz: number};
    const bodyForRig = new Map<RigLike, VisualBody>();
    const visibleSkaters: VisualBody[] = [];
    function addVisualBody(rig: RigLike, goalie: boolean) {
      let body = bodyForRig.get(rig);
      if (!body) {
        body = {rig, goalie, x:0, z:0, vx:0, vz:0};
        bodyForRig.set(rig, body);
      }
      body.x = rig.root.position.x;
      body.z = rig.root.position.z;
      body.vx = body.vz = 0;
      visibleSkaters.push(body);
    }
    const entering = new Map<string, { dx: number; dz: number; t: number; vaultX?: number; startZ?:number;wait:number;landing?:Spot }>();
    // --- officials: two referees (orange armbands) and two linesmen
    const officials: Official[] = (["referee", "referee", "linesman", "linesman"] as const).map((role, i) => {
      const rig = factory.official(role);
      rig.setIdentity({ id: `official-${i}`, name: role, number: [12, 27, 64, 91][i] }, "C");
      const o: Official = { rig, role, x: [-14, 14, -9, 9][i], z: [10, -10, 11, -11][i], vx: 0, vz: 0 };
      rig.place(o.x, o.z, 0);
      scene.add(rig.root);
      return o;
    });
    const figures: RigLike[] = [...actors, ...bench, ...officials, ...coaches].map(({rig}) => rig);
    const actorRoots=new Set(figures.map(r=>r.root));
    const branches=transformBranches(actorRoots);
    const contactShadows=collectContactShadows(scene,[...actorRoots]);
    const view=new THREE.Frustum(), clipMatrix=new THREE.Matrix4();
    // The main and mirrored cameras use the same lens. Reflect the bounding
    // box instead of projecting it through the mirror's oblique near plane.
    // Conservative bounds include the seat, both shoulders and the stick
    // envelope. Staff don't carry sticks. Keep the mirrored volume too.
    const spectatorBounds=new THREE.Box3();
    const inCoverage=(x:number,z:number,staff=false,viewField=view)=>{
      const w=staff?1.18:2.33,d=staff?1.17:2.61,h=staff?2.75:3.64;
      spectatorBounds.min.set(x-w,-.18,z-d);
      spectatorBounds.max.set(x+w,h,z+d);
      if(viewField.intersectsBox(spectatorBounds))return true;
      spectatorBounds.min.y=-h-.024;
      spectatorBounds.max.y=.156;
      return viewField.intersectsBox(spectatorBounds);
    };
    const delayed: (()=>void)[]=[];
    const masked:THREE.Object3D[]=[];
    const railMask=new BenchRail();
    for(const rig of figures){
      const update=rig.root.updateMatrixWorld;
      rig.root.updateMatrixWorld=function(force){
        if(this.visible)update.call(this,force);
      };
    }
    let palettes:ReturnType<typeof shareFramePalettes>|undefined;
    let numbers:RosterInk|undefined;
    let benchDraw:BenchDraw|undefined,iceDraw:BenchDraw|undefined;
    scene.onAfterRender=()=>{benchDraw?.restore();iceDraw?.restore()};
    scene.onBeforeRender = (_renderer,_scene,eye) => {
      // World matrices are now current. The reflection camera and shadow pass
      // reuse these camera-independent bounds for the same animation frame.
      if (!frameNo) return; // pipeline warm-up, no animated pose yet
      // Run before Three uploads the visible geometry, including the
      // reflection view. Shadow casters are prepared regardless of view.
      view.setFromProjectionMatrix(clipMatrix.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse));
      if(eye!==camera && eye.matrixWorld.elements[13]<0){
        railMask.begin(camera,arena.doors);
        for(const m of bench)if(m.mode==="seat" && m.rig.currentState==="seated")
          railMask.mask(m.rig.root,masked);
        for(const c of coaches)railMask.mask(c.rig.root,masked);
      }
      arena.prepareSeats(eye,view,eye!==camera);
      for(const rig of figures)rig.prepareView?.(view);
      benchDraw?.prepare(view,eye,frameNo);
      iceDraw?.prepare(view,eye,frameNo,_renderer.shadowMap.needsUpdate);
    };
    const [refA, refB, lineA, lineB] = officials;
    let refEnd=1, refRail=-1;
    // Keep the puck and the centres' hands between the lens and the
    // linesman. Choose his side once on a cut, then back out on that
    // same side to avoid skating back through the faceoff.
    let drawRail=1, drawEnd=1;
    // Keep the three observing officials in their own lanes throughout the
    // draw. Only the administering linesman occupies the circle.
    const drawStation = (o:Official,d:Spot):Spot => {
      const end=d.x<0 ? -1 : 1;
      if(o===lineA) return {x:d.x,z:d.z-.78*drawRail};
      if(o===lineB) return {x:d.x-end*7,z:10.9*drawRail};
      const lead=(o===refA)===(end===refEnd);
      return {x:THREE.MathUtils.clamp(d.x+end*(lead?12:-13),-26,26),z:(o===refA?refRail:-refRail)*10.4};
    };
    if(data0?.stoppage?.phase==="lineup"){
      const dot=data0.stoppage.dot;
      for(const o of officials){
        Object.assign(o,drawStation(o,dot));
        o.rig.place(o.x,o.z,Math.atan2(dot.x-o.x,dot.z-o.z));
      }
    }
    let retreat:Spot|undefined;

    const byBody = new Map<string, RigLike>();
    let incoming: { keeper:string; shooter:string; vx:number; targetZ:number; height:number; started:boolean } | undefined;
    let replayCue=0,previousAngle=-1;
    let tickCues:readonly SpatialCue[]=[];
    let filmCue=0, filmTick=0;
    let seenCue = data0?.cues.at(-1)?.seq ?? 0;
    const microphone=new Audio();
    let penaltyRoute:{stop:SpatialStoppage;x:number;z:number;wingX:number;wingZ:number}|undefined;
    let calledPenalty="";
    let reviewAnnounced=false;
    const dropFrom=new THREE.Vector3();
    const catchPocket=new THREE.Vector3();
    let dropReleased = false;
    let flightToSave:SpatialFrame["catchPath"];
    const releasePoint=new THREE.Vector3();
    const flightClock=new ShotClock();
    let saveStartTick=0,saveStartMs=0,saveGuardUntil=-1;
    let bladeDelay=0;
    let fastStroke:{id:string;tick:number}|undefined;
    let contactPoint:THREE.Vector3|undefined;
    const lastShown=new THREE.Vector3();
    const finishFlight=new FlightFinish(),tilt=new DiscTilt();
    let hasShown=false;
    let lastSave: "glove" | "other" = "other";
    const disc=vulcanizedDisc(home.id);
    const puck=disc.object;
    puck.position.y = 0.04; scene.add(puck);
    // Keep an ice contact under the puck even between shadow map refreshes.
    const discShadow=new THREE.Mesh(new THREE.PlaneGeometry(.18,.15),new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,uniforms:{strength:{value:.65}},
      vertexShader:"varying vec2 at;void main(){at=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader:"uniform float strength;varying vec2 at;void main(){gl_FragColor=vec4(.008,.015,.029,strength*(1.-smoothstep(.13,1.,dot(at,at))));}"
    }));
    discShadow.rotation.x=-Math.PI/2;discShadow.renderOrder=5;scene.add(discShadow);
    const post = buildPost(renderer, scene, camera, arena.preset.bloom);
    let labelWidth=0,labelHeight=0;
    const resize = () => {
      labelWidth=container.clientWidth;labelHeight=container.clientHeight;
      const width=Math.max(1,labelWidth),h=Math.max(240,labelHeight);
      renderer.setSize(width, h); post.setSize(width, h); camera.aspect = width / h; camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(() => {
      resize();
      // A paused canvas also loses its drawing buffer on resize.
      wake.current();
    });
    observer.observe(container); resize();
    let frame = 0, previous = 0;
    const timeline=new IceTimeline();
    const framing=new RinkFraming();
    const passingView=new PassingView();
    let wasRunning: boolean | undefined;
    const benchUp = [0, 0];
    const spray = new SnowSpray(scene);
    const stamp=new THREE.Object3D();
    // Two contact patches per skater, batched into one draw, including the goalies.
    const runnerShadows=new THREE.InstancedMesh(new THREE.PlaneGeometry(.41,.59),new THREE.ShaderMaterial({
      depthWrite:false, transparent:true, polygonOffset:true, polygonOffsetFactor:-1,polygonOffsetUnits:-1,
      vertexShader:`varying vec2 v;void main(){v=2.*uv-1.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 v;void main(){
        float r=dot(v,v);
        float contact=(1.-smoothstep(.0,1.,r))*(.24+.52*exp(-abs(v.x)*10.));
        gl_FragColor=vec4(.023,.043,.069,contact);
      }`
    }),112);
    runnerShadows.count=0;runnerShadows.frustumCulled=false;runnerShadows.renderOrder=4;
    runnerShadows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(runnerShadows);
    // Broad penumbra cast by the roof banks. Project the posed shin and
    // thigh separately, so a lifted boot never leaves a planted footprint.
    const limbShade=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),
      new THREE.ShaderMaterial({
        transparent:true,depthWrite:false,
        vertexShader:`attribute float intensity;varying vec2 v; varying float density;
          void main(){
            v=2.*uv-1.;density=intensity;
            gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
          }`,
        fragmentShader:`varying vec2 v;varying float density;
          void main(){float k=max(0.,1.-dot(v,v));gl_FragColor=vec4(.019,.032,.055,density*k*k);}`
      }),64);
    limbShade.frustumCulled=false;limbShade.renderOrder=3;
    const density=new THREE.InstancedBufferAttribute(new Float32Array(64),1);
    limbShade.geometry.setAttribute("intensity",density);
    limbShade.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(limbShade);
    const boot=new THREE.Vector3(),knee=new THREE.Vector3(),hips=new THREE.Vector3();
    const shadeStamp=new THREE.Object3D();
    const bladeHeel=new THREE.Vector3(),bladeEnd=new THREE.Vector3();
    function shadeLimb(a:THREE.Vector3,b:THREE.Vector3,blade=false){
      if(limbShade.count>=64)return;
      const h=Math.max(0,(a.y+b.y)*.5), width=blade?.091+.45*h:.33+.85*h;
      const dx=b.x-a.x+.29*(b.y-a.y),dz=b.z-a.z-.23*(b.y-a.y);
      shadeStamp.position.set((a.x+b.x)*.5+.29*h,.007,(a.z+b.z)*.5-.23*h);
      shadeStamp.rotation.set(-Math.PI/2,Math.atan2(dx,dz),0,"YXZ");
      shadeStamp.scale.set(width,width+Math.hypot(dx,dz)*1.6,1);
      shadeStamp.updateMatrix();
      density.setX(limbShade.count,blade?.45*Math.max(0,1-h/.34)/(1+10*h):.26/(1+2.6*h));
      limbShade.setMatrixAt(limbShade.count++,shadeStamp.matrix);
    }
    let lastStop = "";
    const leaveArena = gameAudio.enterArena(home.id);
    const matchView=new MatchView();
    const resting=new Set<RigLike>();
    let director = new BroadcastDirector();
    const replayBadge = document.createElement("div");
    replayBadge.textContent = language === "en" ? displayText("REPLAY") : "ПОВТОР";
    Object.assign(replayBadge.style, { position: "absolute", top: "15%", left: "50%", transform:"translateX(-50%)", zIndex:"3", padding: "6px 14px", background: "#c8102e", color: "white", font: "800 14px Inter, Arial, sans-serif", letterSpacing: "0.14em", borderRadius: "3px", display: "none", pointerEvents: "none", boxShadow: "0 6px 18px #0008" });
    container.appendChild(replayBadge);
    const lookAt = new THREE.Vector3(), desired = new THREE.Vector3();
    // Cameras follow a smoothed focus point, never the raw puck, so the view
    // stays steady while the simulation publishes coarse steps.
    const focus = new THREE.Vector3(), lookSmooth = new THREE.Vector3(0, 0, 0);
    let zoom = 0;
    let cameraReady = false;
    const tracks = new Map<string, TrackSmoother>();
    // All equipment solvers have a reach below 2.8 m. Reuse the same
    // neighbourhood across the hands, shoulder and blade of each actor.
    const nearby=new Map<RigLike,{x:number;z:number;goalie?:boolean}[]>();
    let puckTrack = new TrackSmoother();
    let lastTick = -1;
    const label = document.createElement("div");
    Object.assign(label.style, { position: "absolute", padding: "4px 9px", borderRadius: "4px", background: "#0b1624e6", color: "white", fontSize: "12px", fontWeight: "700", pointerEvents: "none", whiteSpace: "nowrap", top: "0", left: "0", willChange: "transform", borderLeft: "3px solid #f1c958", display: "none" });
    container.appendChild(label);

    /** Attack direction of a side, read from where its goalie stands. */
    const attack = (frameData: SpatialFrame, side: number) => {
      const g = frameData.bodies.find(b => b.side === side && b.goalie);
      if (g) return g.x > 0 ? -1 : 1;
      const other = frameData.bodies.find(b => b.side !== side && b.goalie);
      return other ? (other.x > 0 ? 1 : -1) : side ? -1 : 1;
    };
    /** Bench lies on the -z side: +1 if it is on the skater's left. */
    const benchSide = (vx: number, vz: number) => (Math.atan2(vx, vz) > 0 ? 1 : -1);
    const drawTaker=(frameData:SpatialFrame,side:number)=>
      frameData.bodies.find(b=>b.side===side && playerOf(side,b.id)?.pos==="C") ??
      frameData.bodies.find(b=>b.side===side && !b.goalie);

    const skaterState = (body: SkaterBody, s: SpatialStoppage | undefined, frameData: SpatialFrame): { state: RigState; variant?: number; side?: number; face?: number } => {
      if (!s) {
        if (body.goalie) {
          const forward=attack(frameData,body.side);
          const angle=Math.atan2(frameData.puck.z-body.z,Math.max(1.4,forward*(frameData.puck.x-body.x)));
          return {state:"play",face:forward*(Math.PI/2-THREE.MathUtils.clamp(angle,-1.15,1.15))};
        }
        // A defender giving ground inside the rush stays square to the carrier.
        const carrier = frameData.bodies.find(p => p.id === frameData.carrierId);
        if (carrier && carrier.side !== body.side && !body.goalie) {
          const dx = carrier.x - body.x, dz = carrier.z - body.z;
          const range = playerOf(body.side, body.id)?.pos === "D" ? 12 : 7;
          if (dx * attack(frameData, body.side) > 0 && Math.hypot(dx, dz) < range &&
              body.vx * dx + body.vz * dz < 0)
            return { state: "play", face: Math.atan2(dx, dz) };
        }
        if (frameData.passTarget === body.id) {
          const dx = frameData.puck.x - body.x, dz = frameData.puck.z - body.z;
          const gap = Math.hypot(dx, dz), speed = Math.hypot(body.vx, body.vz);
          if (gap > .65 && gap < 12) {
            // Open the hips to the pass while preserving the skating direction.
            const glide = Math.min(.7, speed / 8) / Math.max(speed, .1);
            return { state: "play", face: Math.atan2(dx / gap + body.vx * glide, dz / gap + body.vz * glide) };
          }
        }
        return { state: "play" };
      }
      if (s.phase === "lineup" || s.phase === "drop") {
        const taker = drawTaker(frameData, body.side);
        const dirX = attack(frameData, body.side);
        if (taker?.id===body.id && Math.hypot(body.x-s.dot.x,body.z-s.dot.z)<2.1)
          return { state: "faceoff-stance", face: Math.atan2(s.dot.x - body.x, s.dot.z - body.z) };
        return { state: "faceoff-ready", face: Math.atan2(s.dot.x-body.x+dirX*1.5,s.dot.z-body.z) };
      }
      if(s.fight && !body.goalie && s.t<8.5){
        const f=s.fight;
        const id=f.a===body.id?f.b:f.b===body.id?f.a:undefined;
        const other=(id && frameData.bodies.find(b=>b.id===id))||f;
        return {state:"play",face:Math.atan2(other.x-body.x,other.z-body.z)};
      }
      if (s.phase === "review") return {state:"faceoff-ready"};
      if (s.kind === "goal") {
        if (body.side === s.side) {
          if (body.goalie) return { state: "play" };
          const scorer=frameData.bodies.find(b=>b.id===s.actor);
          if(s.t>=LINE_START) {
            const atRail=body.z < -RINK.boardsZ+1.45 && Math.abs(body.x-BENCH.centerX[s.side])<BENCH.halfLength+.75;
            return atRail ? {state:"fist-bump",side:benchSide(body.vx,body.vz),face:Math.sign(body.vx||1)*1.78} : {state:"play"};
          }
          const partner = scorer===body ? frameData.bodies.find(b=>b.side===body.side && b!==body && !b.goalie && Math.hypot(b.x-body.x,b.z-body.z)<1.4) : scorer;
          if (s.t >= 2.2 && partner && Math.hypot(body.x-partner.x,body.z-partner.z)<1.55)
            return { state:"hug", face:Math.atan2(partner.x-body.x,partner.z-body.z) };
          return body.id === s.actor ? { state: "celebrate", variant: s.variant } : { state: "play" };
        }
        if(s.t>3.1)return {state:"play"};
        return body.goalie ? { state: "goalie-beaten", variant: s.variant } : { state: "dejected" };
      }
      if (s.kind === "save" && body.id === s.actor) return { state: "goalie-hold", variant: lastSave === "glove" ? 1 : 0 };
      return { state: "play" };
    };

    let traffic:readonly SkaterBody[]=[];
    const moveOfficial = (o: Official, tx: number, tz: number, dt: number, maxSpeed = 8.5) => {
      const route=routeOfficial(o,tx,tz);
      const dx=route.x-o.x,dz=route.z-o.z,d=Math.hypot(dx,dz);
      const speed = Math.min(maxSpeed, d * 1.4);
      const k = Math.min(1, dt * 3);
      o.vx += ((d > 0.05 ? (dx / d) * speed : 0) - o.vx) * k;
      o.vz += ((d > 0.05 ? (dz / d) * speed : 0) - o.vz) * k;
      const slip=yieldLane(o,traffic,dt);
      const yaw=o.rig.motion?.yaw??0;
      o.evade=THREE.MathUtils.damp(o.evade??0,slip.x*Math.cos(yaw)-slip.z*Math.sin(yaw),10,dt);
      o.x = Math.max(-29.5, Math.min(29.5, o.x + o.vx * dt));
      o.z = Math.max(-12.4, Math.min(12.4, o.z + o.vz * dt));
      const x=o.x,z=o.z;
      if(clearOfficial(o)){
        if(o.x!==x)o.vx=0;
        if(o.z!==z)o.vz=0;
      }
    };

    let newCut=true,loaded=false,disposed=false;
    let firstIceTick=-1;
    const lensAt=new THREE.Vector3(),lensPos=new THREE.Vector3();
    const lensNext=new THREE.Vector3(),eyeNext=new THREE.Vector3();
    const browAt=new THREE.Vector3(),browDir=new THREE.Vector3();
    let scorerAngle=0;
    let resetLens=true,rail=1,axis=1,cutIn=false,lockId="",entryAngle=.91;
    let collision:{a:string;b:string;tick:number;load:number}|undefined;
    // Keep the last check relative to the moving skates through recovery.
    const retractions=new Map<string,{tick:number;dx:number;dz:number;load:number;side:number}>();
    // Simulation publishes end-of-tick positions while the skaters are
    // still approaching. Fire the response on the visible pad contact.
    let pendingHit:{a:string;b:string;tick:number;impulse:number;pinned:boolean;toward:{x:number;z:number}}|undefined;
    let followDuel=0;
    let sightHeight=0, cameraRake=.32, skatingRake=.32, netWeight=0, creaseLift=0;
    const anticipation=new THREE.Vector2();
    const battleLook=new THREE.Vector3(),battleEye=new THREE.Vector3();
    let catchView: {x:number; z:number; height:number} | undefined;
    // Mix against the screen, including reverse-angle cameras and end views.
    const soundPan=(x:number,z:number)=>{
      const listener=camera.matrixWorldInverse.elements;
      const right=listener[0]*x+listener[8]*z+listener[12];
      const depth=-(listener[2]*x+listener[10]*z+listener[14]);
      if(depth<.1)return 0;
      return THREE.MathUtils.clamp(right*camera.projectionMatrix.elements[0]/Math.max(depth,3),-.74,.74);
    };
    const animate = (wallMs: number) => {
      frame=0;
      const state=sceneState.current;
      if(disposed || !state.visible || !loaded)return;
      const cameraReset=newCut;
      const now=timeline.advance(wallMs,current.current.running,newCut);
      if(newCut){
        stickTraffic.reset();debris.reset();
        finishFlight.reset();
        firstIceTick=current.current.spatial?.tick??-1;
        spray.clear();arena.panelsInPlay.reset();arena.goals.clear();iceFx.cut();saveGuardUntil=-1;contactPoint=undefined;calledPenalty="";reviewAnnounced=false;
        matchView.reset();resting.clear();
        tracks.clear();puckTrack=new TrackSmoother();director=new BroadcastDirector();
        resetLens=true;cutIn=false;lockId="";catchView=undefined;collision=undefined;retractions.clear();pendingHit=undefined;followDuel=0;retreat=undefined;penaltyRoute=undefined;
        framing.reset();
        passingView.reset();
        const start=current.current.spatial?.puck;
        axis=state.cutEnd||Math.sign(start?.x||1);
        const lane=current.current.spatial?.laneView;
        rail=lane?.rail??((start?.z??0)>5?-1:1);
        drawRail=lane?.rail??1;
        drawEnd=(start?.x??0)<0?-1:1;
        cameraRake=lane?.rake??.32;
        skatingRake=axis*cameraRake;
        sightHeight=lane?.traffic??0;
        creaseLift=0;
        netWeight=lane?.threat??0;
        anticipation.set(lane?.leadX??0,lane?.leadZ??0);
        refEnd=axis;
        refRail=(start?.z??0)<-2.25?1:-1;
        officials.forEach((o,i)=>{
          o.x=axis*[25.6,4,10,-1.5][i];o.z=[-8.3,10.4,-11.2,11.2][i];
          o.evade=0;
          if(i<2&&start)Object.assign(o,refStation(i?-refEnd:refEnd,i?-refRail:refRail,start));
          const stop=current.current.spatial?.stoppage;
          const dot=stop && (stop.phase==="lineup"||stop.phase==="drop") ? stop.dot : undefined;
          if(dot)Object.assign(o,drawStation(o,dot));
          o.vx=o.vz=0;o.rig.place(o.x,o.z,dot?Math.atan2(dot.x-o.x,dot.z-o.z):0);
        });
        fastStroke=undefined;incoming=undefined;seenCue=0;lastTick=-1;hasShown=false;dropReleased=false;
        lastStop="";flightToSave=undefined;
        icePrimed=false;prevOnIce.clear();entering.clear();lastIce.clear();
        for(const id of coasting)memberOf.get(id)?.rig.setIceShadows?.("low");
        coasting.clear();
        for(const m of bench){
          m.path=[];m.mode="seat";m.vx=m.vz=0;m.x=m.seatX;m.z=BENCH.seatZ;
          m.rig.place(m.x,m.z,0);
        }
        for(const a of actors){a.rig.setVisible(false);delete a.rig.root.userData.playerId}
        previous=now-16;newCut=false;
      }
      const wallDt = Math.max(0,(now - previous)/1000);
      const dt = current.current.running ? Math.min(.066, wallDt) : 0; previous = now;
      const data = current.current;
      // Stride cadence tracks playback speed up to a readable limit.
      const animDt = data.running ? dt * Math.min(Math.max(1, data.playback), 2.5) : 0;
      // Stoppage choreography always plays at a natural speed.
      const showDt = data.running ? dt * Math.min(Math.max(1, data.playback), 1.6) : 0;
      let releasedShot:SpatialCue|undefined;
      byBody.clear();
      const liveFrame = data.spatial;
      // The highlight buffer provides the lead-in; do not replay the same scoring sequence.
      // During a goal replay the figures show recorded frames.
      const frameData = liveFrame;
      let wide:ReturnType<MatchView["update"]>;
      let offIce=0,offOfficials=0,brokenAge=0;
      const published=frameData && frameData.tick!==lastTick;
      const stoppage = frameData?.stoppage;
      if (stoppage?.phase === "lineup") dropReleased = false;
      const liveStop = liveFrame?.stoppage;
      const bout=liveStop?.phase==="whistle" ? liveStop.fight : undefined;
      const line=liveStop?.phase==="celebrate" && liveStop.t>=LINE_START ? liveStop : undefined;
      let showAge=liveStop?.t??0;
      const review = liveStop?.review;
      if(!review)reviewAnnounced=false;
      if(liveStop?.phase==="review" && liveStop.t>=5.6 && !reviewAnnounced && data.running){
        reviewAnnounced=true;
        if(review==="confirmed" && !director.replaying && !data.reviewMode)gameAudio.react("goal",{home:liveStop.side===0});
      }
      const showReview = review && liveStop?.phase !== "lineup" && liveStop?.phase !== "drop";
      replayBadge.classList.remove("referee-announcement");
      const replayCaption = showReview
        ? liveStop?.phase === "review" && liveStop.t < 5.6
          ? (language==="en" ? "VIDEO REVIEW" : "ВИДЕОПРОСМОТР")
          : review==="confirmed" ? (language==="en" ? "GOOD GOAL" : "ГОЛ ЗАСЧИТАН") : (language==="en" ? "NO GOAL · INTERFERENCE" : "ГОЛ ОТМЕНЁН · ПОМЕХА ВРАТАРЮ")
        : (language==="en" ? "REPLAY" : "ПОВТОР");
      const localizedCaption=displayText(replayCaption);
      if(replayBadge.textContent!==localizedCaption)replayBadge.textContent=localizedCaption;
      replayBadge.style.display = director.replaying || showReview ? "block" : "none";
      if (data.running !== wasRunning) { wasRunning = data.running; gameAudio.setRunning(data.running); }
      const stopKey = stoppage ? `${stoppage.kind}:${stoppage.phase}:${stoppage.actor}` : "";
      if (stopKey !== lastStop) {
        lastStop = stopKey;
        if (data.running && stoppage?.phase === "lineup") gameAudio.react("lineup");
      }
      const drawIn=stoppage && (stoppage.phase==="lineup" || stoppage.phase==="drop") ?
        (stoppage.phase==="lineup"?DRAW_SECONDS:0)+stoppage.length-stoppage.t-
        (published?0:Math.min(.1,(now-saveStartMs)*.001*data.playback)) : undefined;
      if (frameData) {
        const stamp = now;
        const newTick=frameData.tick!==lastTick;
        if (newTick) {
          lastTick = frameData.tick;
          tickCues=poseCues(frameData.cues,lastTick,!!data.reviewMode || director.replaying);
          for(const [id,p] of retractions){
            if(stoppage||lastTick<=p.tick||lastTick>p.tick+2||id===frameData.carrierId)retractions.delete(id);
          }
          const check=frameData.pokePlay;
          if(check&&!stoppage){
            const b=frameData.bodies.find(b=>b.id===check.id);
            if(b)retractions.set(check.id,{tick:lastTick,dx:check.blade.x-b.x,dz:check.blade.z-b.z,load:check.load,side:check.side});
          }
          const bump=tickCues.find(c=>c.kind==="check" && c.target && c.impact && c.contact!=="stick");
          if(bump?.target)collision={a:bump.id,b:bump.target,tick:lastTick,load:bump.impact?.load??1};
          if(stoppage||collision&&(lastTick<collision.tick||lastTick-collision.tick>2))collision=undefined;
          saveStartMs=now;
          const draw=landsAtDot(tickCues,!!stoppage);
          if(draw)puckTrack=new TrackSmoother();
          const railHit=frameData.railContact;
          if(railHit && data.running && !director.replaying && !data.reviewMode)gameAudio.puckWall(railHit.x,frameData.puck.y>1.07,soundPan(railHit.x,railHit.z));
          if(railHit && frameData.puck.y>1.07)arena.panelsInPlay.hit(railHit.x,railHit.z,1,0,0,true);
          puckTrack.push(frameData.tick,frameData.puck.x,frameData.puck.z,
            stamp,draw?.018:frameData.puck.y,frameData.railContact,false,true);
          frameData.bodies.forEach(b => {
            let track = tracks.get(b.id);
            if (!track) { track = new TrackSmoother(); tracks.set(b.id, track); }
            track.push(frameData.tick, b.x, b.z, stamp,0,undefined,true,true,b.goalie?undefined:b);
          });
        }
        puckTrack.sample(stamp);
        if(!data.reviewMode)wide=matchView.update(camera,mode.current,dt,frameData,puckTrack);
        else matchView.reset();
        const stroke=frameData.stickPlay;
        const progress=frameData.tick===firstIceTick?1:puckTrack.progress(stamp);
        if(frameData.brokenShaft){
          const broken=frameData.brokenShaft;
          brokenAge=(frameData.tick-broken.tick+progress-(broken.mode==="battle"?0:.72))*.1;
        }
        if(stoppage)showAge=Math.max(0,stoppage.t-.1*(1-progress));
        // A shot clears possession at the simulation boundary. The last
        // tenth of the shooting motion still belongs to the interpolated
        // skating track. On an explicit flight the disc launches directly
        // from the last displayed point instead, on the very first frame.
        // A recorded stroke already contains the approach to a redirection.
        // Reconstruct only the outgoing flight from the timed touch.
        const cleanFlight=frameData.catchPath??(frameData.strike?.age===0?undefined:frameData.redirectPath);
        const wrist=frameData.bodies.find(b=>b.shooting?.kind==="wrist" && b.shooting.age===0);
        const release=!stoppage && !frameData.carrierId && (!cleanFlight || newTick || wrist)
          ? tickCues.find(c=>(c.kind==="shot" || c.kind==="stick-break") && c.release==="wrist" &&
              (wrist?c.id===wrist.id:!director.replaying && !frameData.bodies.find(b=>b.id===c.id)?.shooting)) : undefined;
        const releasePuck=cleanFlight && !wrist ? (hasShown?lastShown:puck.position) :
          director.replaying?frameData.puck:puckTrack;
        const carrySample=stroke?.path?.length && frameData.carrierId && !stoppage
          ?sampleCarry(stroke,progress,puckTrack):undefined;
        // Use the physical contact sample for a redirect. Resetting the
        // interpolation track to the touch would throw away the incoming
        // leg and give the disc a teleport on a slow-motion replay.
        const actionU=director.replaying?1:progress;
        const tip=frameData.tipPlay;
        const turnPoint=tip&&tip.turn!==undefined&&!director.replaying
          ?tipPosition(tip,progress,frameData.puck):undefined;
        // A close-range shot can reach the goalie within one simulation
        // tick. FlightFinish spends the first half on the release. Move
        // the stick, shooting posture and rolling disc on that same clock.
        const timed=frameData.strike?.age===0 && frameData.strike.kind!=="tip" ? frameData.strike : undefined;
        const shortShot=!director.replaying && cleanFlight?.ticks===1 && (timed || wrist)
          ? quickRelease(actionU,puckTrack,timed?.point??frameData.puck) : undefined;
        if(shortShot)fastStroke={id:timed?.id??wrist!.id,tick:frameData.tick};
        else if(stoppage || director.replaying || fastStroke && (frameData.tick-fastStroke.tick>2 ||
          frameData.tick<fastStroke.tick || timed || wrist))fastStroke=undefined;
        const sweepDisc=turnPoint??carrySample??shortShot?.disc??puckTrack;
        const displayed=director.replaying?frameData.puck:sweepDisc;
        // A handoff is authoritative at the END of this tick. While the
        // incoming pass is still in flight, show the target but don't let
        // the grip solver chase the disc. Cushion the final few centimetres.
        const arriving=!stroke && !!frameData.carrierId && !stoppage;
        const impact=stroke?.contact ? 1-THREE.MathUtils.smoothstep(Math.abs(actionU-stroke.hitTime),.07,.34) :
          arriving ? THREE.MathUtils.smoothstep(actionU,.54,.97) : 0;
        // --- skaters on the ice
        const skaters: SkaterBody[][] = [[], []];
        const goalies: (SkaterBody | undefined)[] = [];
        for (const body of frameData.bodies) {
          if (body.goalie) goalies[body.side] = body;
          else skaters[body.side].push(body);
        }
        // Stick clearance uses the same interpolated positions as the rendered skaters.
        const traffic=frameData.bodies.map(b=>{
          const p=(!director.replaying && tracks.get(b.id)?.sample(stamp))||b;
          return {id:b.id,x:p.x,z:p.z,goalie:b.goalie,side:b.side};
        });
        const carrier=frameData.bodies.find(b=>b.id===frameData.carrierId);
        const looseAtNet=!stoppage && !carrier && frameData.bodies.some(b=>b.creaseReach);
        // A broken play has no assigned receiver. Start reaching on the
        // approach, before possession flips. At most one stick per side,
        // never override the tracked catch, crease scoop or a shot.
        const pickup = !stoppage && !carrier && !looseAtNet && !frameData.passTarget &&
          !frameData.receiveLead && !frameData.tipPlay &&
          !cleanFlight && !flightToSave && frameData.puck.y<.09 ? skaters.map(line=>{
            // Even in a scrum a loose puck can roll right under a third
            // player's feet. Within stick range let one skater per side
            // gather it. Helpers already have a timed dig of their own.
            let nearest:SkaterBody|undefined, gap=frameData.contest?1.12:1.68;
            for(const b of line){
              // A committed hit locks both arms through impact. A glancing
              // bump still leaves time to line up the blade for a recovery.
              if(frameData.contest?.helpers.some(h=>h.id===b.id && h.load>.08))continue;
              const check=frameData.checkLead;
              if((collision && collision.load>=.72 && (collision.a===b.id || collision.b===b.id)) ||
                 (check && check.load>=.72 && (check.hitter===b.id || check.receiver===b.id)))continue;
              const d=Math.hypot(frameData.puck.x-b.x,frameData.puck.z-b.z);
              if(d<gap){nearest=b;gap=d;}
            }
            return nearest;
          }):undefined;
        const wall=boardEdge(frameData.puck.x,frameData.puck.z).distance<3.2;
        const help=frameData.wallRead;
        // Face the real target while loading a pass. At the wall, the
        // close support route takes precedence over an open point.
        const called=frameData.passPlay && frameData.passPlay.age<0 && frameData.passPlay.id===carrier?.id
          ?frameData.passPlay.target:help?.outlet??frameData.cutting;
        let outlet=carrier && called?skaters[carrier.side].find(b=>b.id===called):undefined;
        if(carrier && !stoppage && !outlet){
          let best=-Infinity;
          for(const mate of skaters[carrier.side]){
            const dx=mate.x-carrier.x,dz=mate.z-carrier.z,length=Math.hypot(dx,dz);
            if(length<2 || length>19)continue;
            let clearance=4;
            for(const rival of skaters[1-carrier.side]){
              const t=((rival.x-carrier.x)*dx+(rival.z-carrier.z)*dz)/(length*length);
              if(t>.08 && t<=1.12)clearance=Math.min(clearance,Math.hypot(rival.x-carrier.x-t*dx,rival.z-carrier.z-t*dz));
            }
            const goal=goalies[1-carrier.side];
            const advance=goal ? dx*Math.sign(goal.x) : 0;
            const score=clearance+.11*advance-.09*length;
            if(score>best){best=score;outlet=mate;}
          }
        }
        // A draw changes the whole stance. Trigger it before posing either
        // centre so there is no intervening upright skating frame at release.
        if(director.replayAngle!==previousAngle){replayCue=0;incoming=undefined;previousAngle=director.replayAngle;}
        if(data.reviewMode && (frameData.tick>filmTick || frameData.tick===-1 && filmTick!==-1))filmCue=0;
        filmTick=data.reviewMode?frameData.tick:0;
        const consumed=data.reviewMode?filmCue:director.replaying?replayCue:seenCue;
        const drop=frameData.cues.find(c=>c.kind==="faceoff" && c.seq>consumed);
        if(published && icePrimed && !director.replaying && !data.reviewMode){
          changeSkaterRigs(actors,skaters,memberOf,(id,spare)=>{
            coasting.add(id);
            spare.setIceShadows?.(activeQuality);
          });
        }
        actors.forEach(({ rig, side, slot }) => {
          const body = slot === 6 ? goalies[side] : skaters[side][slot];
          if (!body){rig.setVisible(false);resting.delete(rig);return}
          const player = playerOf(side, body.id);
          const swapped = rig.root.userData.playerId !== body.id || !prevOnIce.has(body.id);
          byBody.set(body.id, rig);
          const track = director.replaying ? undefined : tracks.get(body.id);
          let x = track?.x ?? body.x, z = track?.z ?? body.z;
          // A player stepping on mid-play comes over the boards from his gate
          // (or the penalty box) and skates into his logical position.
          if (!director.replaying && !data.reviewMode && icePrimed && !prevOnIce.has(body.id) && !body.goalie) {
            const m = memberOf.get(body.id);
            const from=m?.mode==="box" ? boxDoor(m.side) : undefined;
            if (from) entering.set(body.id, { dx: from.x - x, dz: from.z - z, t: 0,wait:0 });
            else if(m){
              const startZ=m.rig.root.position.z;
              entering.set(body.id,{dx:0,dz:0,t:stoppage?-.13*(slot%5):0,
                vaultX:m.rig.root.position.x,startZ,wait:Math.max(.055,(railZ-startZ)/3.3)});
            }
          }
          const enter = data.reviewMode || director.replaying ? undefined : entering.get(body.id);
          let vault:number|undefined,atBench=false;
          if (enter) {
            const delta=(data.running ? dt : 0) * Math.min(Math.max(1, data.playback), 2.5);
            enter.t+=delta;
            const k = 1 - smoothstep(enter.t / 1.3);
            if (enter.vaultX !== undefined) {
              const step=enterIce(enter.t,enter.vaultX,enter.startZ??BENCH.seatZ,x,z,enter.wait);
              const landing=glideFromRail(enter.landing??step,step,delta);
              enter.landing=landing;
              x=landing.x;z=landing.z;vault=step.progress;atBench=step.onRail;
              if(step.done && landing.settled)entering.delete(body.id);
            } else {
              x+=enter.dx*k;z+=enter.dz*k;
              if(enter.t>=1.3)entering.delete(body.id);
            }
          }
          const onWall=frameData.duel?.zone==="boards"&&frameData.duel.outside===body.id;
          const inside = enter?.vaultX !== undefined ? {x,z} : insideBoards(x,z,onWall?.47:.70);
          const safe = clearSkaterNet(swapped ? inside : lastIce.get(body.id) ?? inside, inside);

          // Track substitutions, body centres and possession everywhere. Do
          // not run cloth, face, full skeletal IK or skinning for a player
          // outside BOTH views. The guard band includes an extended stick.
          if(wide && !enter && !bout && !body.shooting && !body.missingStick &&
             body.id!==drop?.id && body.id!==drop?.target &&
             body.id!==frameData.carrierId && body.id!==frameData.passTarget &&
             body.id!==frameData.strike?.id && body.id!==stoppage?.actor &&
             !inCoverage(safe.x,safe.z,false,matchView.visible)){
            if(!resting.has(rig)){rig.setVisible(false);resting.add(rig)}
            rig.root.position.x=safe.x;rig.root.position.z=safe.z;
            offIce++;
            return;
          }
          const wakeOnIce=resting.delete(rig);
          // Defer portrait decoding, lettering and rig assignment too.
          // An unseen substitute can leave before the next camera swing.
          rig.setVisible(true);
          if (swapped && player) {
            rig.setIdentity(player, player.pos);
            rig.root.userData.playerId = body.id;
          }
          if(drop && (body.id===drop.id || body.id===drop.target))
            rig.trigger(body.id===drop.id?"draw":"tie-up",frameData.dot);
          const look = skaterState(body, stoppage, frameData);
          rig.setState(atBench ? "bench-ready" : look.state==="fist-bump"?"play":look.state,look.variant??0,look.side??1);
          const play=frameData.passPlay??frameData.chipPlay;
          const delivery=play?.id===body.id && !stoppage && !body.goalie && !enter &&
            (play.age<=0 || frameData.carrierId!==body.id)
            ? samplePass(play,director.replaying?1:progress,director.replaying?frameData.puck:carrySample??puckTrack,
              {x:safe.x,z:safe.z,vx:body.vx,vz:body.vz}) : undefined;
          const playAction=tip?.id===body.id?tip:frameData.strike?.id===body.id?frameData.strike:undefined;
          const edgeU=fastStroke?.id===body.id && !tip
            ? shortShot?.progress??followThrough(frameData.tick-fastStroke.tick,actionU) : actionU;
          const strike=playAction&&!enter&&!stoppage&&!body.goalie&&!delivery&&
            !(frameData.carrierId===body.id&&playAction.age>0)
            ? sampleStrike(playAction,edgeU,sweepDisc):undefined;
          const edge=!enter && !stoppage ? body.shooting : undefined;
          const stance=edge && {...edge,yaw:edge.from+(edge.yaw-edge.from)*Math.min(1,edgeU),age:edge.age-.1*(1-edgeU)};
          const wristSet=stance?.kind==="wrist" && stance.age>=-stance.load-1e-6?stance:undefined;
          const wristContact=wristSet?wristSweep(wristSet,director.replaying?frameData.puck:sweepDisc):undefined;
          const shooting=release?.id===body.id;
          const carrying=shooting || frameData.carrierId===body.id;
          const lead=frameData.receiveLead?.id===body.id?frameData.receiveLead:
            !stoppage && !enter && !strike && !delivery && !carrying && !body.goalie &&
            frameData.passTarget===body.id && frameData.passPlay?.target===body.id
              ?passPocket(body,frameData.puck,frameData.passPlay):undefined;
          const reaching=pickup?.[body.side]===body && !enter && !strike && !delivery;
          const catchAim=lead?{x:safe.x+lead.dx,z:safe.z+lead.dz,lift:0}:reaching?{
            x:sweepDisc.x,z:sweepDisc.z,lift:0,
            weight:1-THREE.MathUtils.smoothstep(Math.hypot(safe.x-sweepDisc.x,safe.z-sweepDisc.z),1.01,1.67)
          }:undefined;
          // On the handoff tick the puck is still in flight. Its end point
          // belongs to the end-of-tick body, not the interpolated skates.
          // Preserve the catch offset used on approach until the first
          // real carry substep takes over. Never move the disc to the hands.
          const pocket=shooting ? {x:releasePuck.x,z:releasePuck.z,lift:0} : carrying && !carrySample && !stoppage
            ? receivePocket(safe.x+(frameData.puck.x-body.x),safe.z+(frameData.puck.z-body.z),displayed)
            : undefined;
          const rush=stoppage?.phase==="whistle" ? stoppage.coverRush:undefined;
          const lane=rush && !enter ? rush.lanes.find(l=>l.id===body.id):undefined;
          const keeper=rush?frameData.bodies.find(b=>b.id===stoppage?.actor):undefined;
          const mark=lane?.rival?frameData.bodies.find(b=>b.id===lane.rival):undefined;
          const reach=mark?(director.replaying?mark:tracks.get(mark.id)):undefined;
          const meet=lane && keeper?coverMotion(lane,showAge,
            reach?Math.hypot(reach.x-safe.x,reach.z-safe.z):Infinity,
            Math.hypot(keeper.x-safe.x,keeper.z-safe.z)):undefined;
          const lookAtPuck=keeper??stoppage?.dot??carrySample??pocket??frameData.puck;
          if(keeper && meet && showAge<2.28){
            const outward=-Math.sign(keeper.x);
            const dx=meet.guard?(reach?reach.x-safe.x:outward):keeper.x-safe.x;
            const dz=meet.guard?(reach?reach.z-safe.z:meet.edge*.24):keeper.z-safe.z;
            // Keep the near shoulder inside. The defender sets across the
            // lane rather than turning his back on an arriving opponent.
            look.face=Math.atan2(dx,dz)+outward*meet.edge*(meet.guard?.49:.29)*meet.scan;
          }
          if(keeper===body && keeper)look.face=-Math.sign(keeper.x)*Math.PI/2;
          if(lead || delivery || strike)look.face=undefined;
          if(swapped || wakeOnIce){
            // A cut may start with a player already on his backhand or
            // receiving while gliding backwards. Set his feet on frame one.
            const aim=catchAim??(carrying&&!stoppage?frameData.puck:undefined);
            const yaw=aim&&player&&Math.hypot(aim.x-safe.x,aim.z-safe.z)>.24?
              Math.atan2(aim.x-safe.x,aim.z-safe.z)-stickSide(player)*.54:
              look.face??Math.atan2(body.vx,body.vz||.01);
            rig.place(safe.x,safe.z,vault!==undefined?0:stance?.yaw??yaw);
          }
          const puckGap=Math.hypot(frameData.puck.x-body.x,frameData.puck.z-body.z);
          const waiting=frameData.passTarget===body.id && puckGap>2.1 && puckGap<7;
          let attention=carrying ? outlet : undefined;
          if(stoppage?.phase==="celebrate" && !body.goalie && body.id!==stoppage.actor)
            attention=frameData.bodies.find(r=>r.id===stoppage.actor);
          if(waiting && wall)attention=skaters[1-side].find(r=>Math.hypot(r.x-body.x,r.z-body.z)<2.8);
          if(meet && meet.weight>.02)attention=meet.guard && mark?mark:keeper;
          const liveThreat=looseAtNet || carrier?.side===1-side || body.goalie && incoming?.keeper===body.id ||
            !!frameData.passTarget &&
            skaters[1-side].some(r=>r.id===frameData.passTarget);
          const threat=body.goalie && !stoppage && liveThreat ?
            (1-THREE.MathUtils.smoothstep(puckGap,6,22))*(1-.63*THREE.MathUtils.smoothstep(Math.abs(frameData.puck.z),5,13)) : 0;
          // Only a live carrier can draw the keeper down early. An airborne
          // shot, a crossing pass and play behind the goal use their own reads.
          let closingRush=0;
          if(body.goalie && !stoppage && carrier?.side===1-side && !carrier.goalie &&
             Math.abs(body.x)>21 && (body.x-carrier.x)*Math.sign(body.x)>.15 && puckGap<7){
            const speed=carrier.vx*Math.sign(body.x);
            closingRush=(1-THREE.MathUtils.smoothstep(puckGap,1.9,6.6))*
              (1-THREE.MathUtils.smoothstep(Math.abs(carrier.z),1.85,4.4))*
              THREE.MathUtils.smoothstep(speed,.7,4.8);
          }
          let pressure: number | undefined, pressureBearing: number | undefined, closing=0;
          const creaseDuel=!!meet || !body.goalie && !stoppage && Math.abs(body.x)>20 && Math.abs(body.z)<4.2 &&
            Math.sign(body.x)===Math.sign(frameData.puck.x) && Math.abs(frameData.puck.x)>10;
          if(carrying || creaseDuel || Math.hypot(frameData.puck.x-body.x,frameData.puck.z-body.z)<3){
            let closest:SkaterBody|undefined, best=Infinity;
            for(const rival of skaters[1-side]){
              const d=(rival.x-body.x)**2+(rival.z-body.z)**2;
              if(d<best){best=d;closest=rival}
            }
            if(closest){
              const dx=closest.x-body.x,dz=closest.z-body.z;
              pressure=Math.sqrt(best);pressureBearing=Math.atan2(dx,dz);
              closing=((body.vx-closest.vx)*dx+(body.vz-closest.vz)*dz)/Math.max(.01,pressure);
            }
          }
          const opponent = !stoppage && !body.goalie && !carrying
            ? skaters[1-side].find(rival => rival.id===frameData.carrierId) : undefined;
          const chase=!stoppage&&(looseAtNet||carrying)&&!enter&&!strike&&!delivery&&!lead?body.creaseReach:undefined;
          // Turn the shoulders into the scoop, keeping the blade on the
          // correct side for this shooter. Avoid a yaw flip at the feet.
          if(chase && player && puckGap>.34)
            look.face=Math.atan2(chase.target.x-safe.x,chase.target.z-safe.z)-stickSide(player)*.46;
          const support=!chase&&!stoppage&&!carrying&&!enter&&!lead?frameData.contest?.helpers.find(h=>h.id===body.id):undefined;
          // A reach starts before possession changes. Keep the glove on
          // the simulation's actual sweep, including on the steal tick.
          const probe=!stoppage&&!enter&&!strike&&!delivery && frameData.pokePlay?.id===body.id
            ?frameData.pokePlay:undefined;
          const u=director.replaying?1:progress;
          const back=!probe&&!support&&!stoppage&&!enter&&!strike&&!delivery&&!carrying&&!lead?retractions.get(body.id):undefined;
          const weight=back?1-THREE.MathUtils.smoothstep(lastTick-back.tick-1+u,0,2):0;
          const dig=chase?{load:chase.load,sweep:chase.load*(.58+.42*chase.load),
            lane:Math.sign(chase.target.z-safe.z)||1,defending:chase.defending}:probe?{load:probe.load,sweep:probe.load*THREE.MathUtils.smoothstep(u,0,.92),
            lane:probe.side,defending:true}:back?{load:back.load*weight,sweep:back.load*weight,
            lane:back.side,defending:true}:support?{load:support.load,sweep:support.sweep,lane:support.lane,defending:support.job==="close"}:undefined;
          const finish=chase && carrying ? frameData.puck:chase?.blade;
          const digAim=chase && finish?{
            x:chase.from.x+(finish.x-chase.from.x)*u,
            z:chase.from.z+(finish.z-chase.from.z)*u,lift:.012*(1-chase.load),weight:carrying?1:chase.load
          }:probe?{
            x:probe.from.x+(probe.blade.x-probe.from.x)*u,
            z:probe.from.z+(probe.blade.z-probe.from.z)*u,lift:.019*(1-probe.load)
          }:back?{
            x:safe.x+back.dx,z:safe.z+back.dz,lift:.019*(1-back.load)+.045*(1-weight),weight
          }:support&&support.load>.08?{
            x:support.previous.x+(support.blade.x-support.previous.x)*u,
            z:support.previous.z+(support.blade.z-support.previous.z)*u,lift:.019*(1-support.load)}:undefined;
          const battle=frameData.duel, box=battle?.inside===body.id;
          const insideFight=battle&&!chase&&!stoppage&&(box||battle.outside===body.id)?{
            angle:Math.atan2(battle.nx,battle.nz)+(box?0:Math.PI),box,
            lean:battle.lean,drive:box?battle.drive:battle.counter,counter:box?battle.counter:battle.drive,
            elbow:battle.side*(box?1:-1),zone:battle.zone,exitLoad:battle.exitLoad,
            phase:battle.phase,compression:battle.compression
          }:undefined;
          const scrum=!chase&&!stoppage&&!enter&&!strike&&!delivery&&battle&&frameData.contest?
            readScrum(body,frameData.bodies,frameData.puck,battle,frameData.contest):undefined;
          const pair=frameData.challenge;
          const engaged=pair && (body.id===pair.a || body.id===pair.b);
          const shoulder=engaged?{angle:Math.atan2(pair.nx,pair.nz)+(body.id===pair.b?Math.PI:0),
            strength:pair.load,carrier:body.id===pair.b}:undefined;
          const slotRead=!chase && !stoppage && !enter && !carrying && !lead && !waiting && !body.goalie
            && frameData.slotRead && (!insideFight || insideFight.zone==="screen")
            ? readCrease(frameData.slotRead,{id:body.id,side,goalie:false,x:safe.x,z:safe.z},traffic,lookAtPuck):undefined;
          const slotPair=slotRead?.opponent && slotRead.contact>.005 && !entering.has(slotRead.opponent)
            ? slotRead.role==="box" ? {a:body.id,b:slotRead.opponent} : {a:slotRead.opponent,b:body.id}
            : undefined;
          const block=body.brace;
          const brace=block && !stoppage && !enter && !body.goalie && !carrying &&
            !insideFight && !shoulder && !lead && !digAim && !strike && !delivery
            ? {...block,weight:THREE.MathUtils.lerp(block.previous??block.weight,block.weight,actionU)} : undefined;
          const cover=brace && blockReach(brace);
          const contact=frameData.checkLead;
          const receiving=contact?.receiver===body.id;
          const hitPair=collision??(contact?{a:contact.hitter,b:contact.receiver}:undefined);
          const tie=meet && meet.contact>.01 && mark ?
            meet.guard?{a:body.id,b:mark.id}:{a:mark.id,b:body.id}:undefined;
          const linking=tie??(hitPair&&(body.id===hitPair.a||body.id===hitPair.b)?hitPair:
            insideFight&&battle?{a:battle.inside,b:battle.outside}:engaged?pair:slotPair);
          const rivalId=linking&&(body.id===linking.a?linking.b:linking.a);
          const rivalTrack=rivalId && !enter && !entering.has(rivalId) && (!stoppage || tie) ? (director.replaying?frameData.bodies.find(b=>b.id===rivalId):tracks.get(rivalId)):undefined;
          const rivalMotion=rivalTrack?frameData.bodies.find(b=>b.id===rivalId):undefined;
          const approachForce=contact ? padLoad(contact.load,contact.ticks,receiving) : 0;
          const padContact=rivalTrack&&linking?{x:rivalTrack.x,z:rivalTrack.z,
            vx:rivalMotion?.vx,vz:rivalMotion?.vz,checking:body.id===linking.a,
            load:linking===tie?.46*meet!.contact:linking===hitPair?(collision?.load??approachForce):linking===slotPair?slotRead!.contact:insideFight?.lean??pair?.load??0}:undefined;
          const loadCheck=contact && (receiving || contact.hitter===body.id) ? {
            bearing:Math.atan2(contact.nx,contact.nz)+(receiving?Math.PI:0),
            weight:approachForce,
            receiving
          }:undefined;
          const relX=opponent ? opponent.vx-body.vx : 0, relZ=opponent ? opponent.vz-body.vz : 0;
          const dx = opponent ? opponent.x-body.x+.25*relX : 0;
          const dz = opponent ? opponent.z-body.z+.25*relZ : 0;
          // The simulation holds a sample over several rendered frames.
          // Predict the closest pass from relative velocity instead of a
          // noisy frame difference. Allow time to gather the guide glove.
          const ahead=THREE.MathUtils.clamp(-(dx*relX+dz*relZ)/Math.max(.001,relX*relX+relZ*relZ),-.25,.17);
          const challengeClearance=opponent ? Math.hypot(dx+ahead*relX,dz+ahead*relZ) : undefined;
          const opponentId=bout && (bout.a===body.id?bout.b:bout.b===body.id?bout.a:undefined);
          const other=opponentId && (director.replaying?frameData.bodies.find(b=>b.id===opponentId):tracks.get(opponentId));
          const scrap=bout && other ? {t:showAge,index:Number(body.id===bout.b),style:bout.style,
            otherX:other.x,otherZ:other.z,dropX:bout.x,dropZ:bout.z,angle:bout.angle} : undefined;
          const railTap=line && look.state==="fist-bump" ? {x:safe.x+Math.sign(body.vx||1)*.38,
            y:1.475+.026*Math.sin(safe.x*3),z:-RINK.boardsZ+.084,
            weight:ramp((BENCH.halfLength+.73-Math.abs(safe.x-BENCH.centerX[side]))/1.1)*
              ramp((-safe.z-RINK.boardsZ+1.38)/.56)} : undefined;
          if(railTap && railTap.weight>.64 && data.running && !director.replaying && !data.reviewMode)
            gameAudio.react("bench",{pan:soundPan(safe.x,safe.z)});
          let obstacles=nearby.get(rig);
          if(!obstacles)nearby.set(rig,obstacles=[]);
          obstacles.length=0;
          for(const rival of traffic)if(rival.id!==body.id &&
            (rival.x-safe.x)**2+(rival.z-safe.z)**2<=2.85**2)obstacles.push(rival);
          rig.update(dt, stoppage ? showDt : animDt, { scrap,railTap,brokenAge:body.missingStick?brokenAge:undefined,push:stoppage||enter?undefined:body.push,x: safe.x, z: safe.z, vx: body.vx, vz: body.vz, puckX: lookAtPuck.x, puckZ: lookAtPuck.z, puckY:frameData.puck.y, hasPuck: carrying, vault, railStep:vault===undefined?0:benchStep*(1-smoothstep(vault*2)), face:vault!==undefined && vault<.89?0:look.face, coverMotion:meet, stickObstacles:body.goalie||stoppage&&!meet?undefined:obstacles, pressure, pressureBearing, closing, creaseDuel, insideFight, padContact, loadCheck, shoulder, goalAge:stoppage?.phase==="celebrate"?showAge:undefined,
            goalGroup:stoppage?.phase==="celebrate" && !body.goalie && stoppage.side===side ?
              traffic.filter(b=>b.id!==body.id && (b.x-safe.x)**2+(b.z-safe.z)**2<6.25):undefined,
            goalVariant:stoppage?.variant, goalReaction:stoppage?.reaction, screened:body.goalie && !stoppage && skaters[1-side].some(b=>{
            const dx=frameData.puck.x-safe.x,dz=frameData.puck.z-safe.z;
            const t=((b.x-safe.x)*dx+(b.z-safe.z)*dz)/(dx*dx+dz*dz||1);
            return t>.02 && t<.92 && Math.hypot(b.x-safe.x,b.z-safe.z)<5 &&
              Math.hypot(b.x-safe.x-t*dx,b.z-safe.z-t*dz)<.62;
          }), incomingPuck: !stoppage && !enter && !body.goalie && !carrying && frameData.passTarget===body.id
              ? {x:sweepDisc.x-safe.x,z:sweepDisc.z-safe.z,speed:frameData.passPlay?.target===body.id?
                Math.hypot(frameData.passPlay.vx-body.vx,frameData.passPlay.vz-body.vz):undefined}
              :undefined, expectingPass: !stoppage && frameData.passTarget===body.id, challengeClearance, challengeGap: opponent ? Math.hypot(dx,dz) : undefined, challengeBearing: opponent ? Math.atan2(dx,dz) : undefined,
            // The cover routes arrive one tick after the whistle. Stay on
            // the interpolated track throughout, otherwise the first player
            // to join the scrum suddenly catches up by a full skate stride.
            tracked:!!meet || !!scrap || !!railTap || vault!==undefined ||
              (!stoppage || stoppage.phase==="whistle" && stoppage.kind==="save") && !enter, receiving:!!catchAim||!!digAim||!!strike||!!wristContact,dig,strike,scrum,
            shooting:stance,shotFacing:stance?.yaw,wristContact,
            brace,
            unitRoute:stoppage||body.goalie||enter||vault!==undefined||carrying||brace||loadCheck||shoulder ?
              undefined:frameData.routes?.[body.id],
            slotRead:brace || loadCheck || shoulder ? undefined : slotRead,
            laneRead:carrier && !brace && !dig && !stoppage && !body.goalie && !carrying && !enter && !lead && !padContact && !slotRead
              ? help && help.guard===body.id
                ? {duty:"deny",x:help.pocket.x,z:help.pocket.z,weight:help.load}
                : readLane(body,carrier,skaters[carrier.side],side!==carrier.side,body===outlet)
              : undefined,
            keeperLook:body.goalie ? body.keeperLook : undefined,closingRush,
            showingStick:!stoppage && !enter && !delivery && !strike && !brace && !loadCheck &&
              frameData.cutting===body.id && !carrying && !shoulder && !padContact,
            drawIn,passDelivery:delivery?.phase,
            // Finish a crease scoop on the receiving edge. Ease the blade to the
            // expected trap first, then let the live sample take over on contact.
            liveDisc:!stoppage && frameData.carrierId===body.id && !shooting && !strike && !tip &&
              displayed.y<.078 && (!delivery || delivery.phase.age<=0) ?
              arriving && chase && digAim && pocket ?
                {x:pocket.x,z:pocket.z,impact,catchPhase:u} :
              !digAim && (!arriving || pocket && 'ready' in pocket && pocket.ready) ?
              {x:displayed.x,z:displayed.z,impact}:undefined:undefined,
            bladeAim:cover && brace?{x:safe.x+cover.x,z:safe.z+cover.z,lift:.003,weight:brace.weight}:
              delivery?.blade??strike?.blade??wristContact??digAim??(carrying?(carrySample?.blade??pocket??{x:frameData.puck.x,z:frameData.puck.z,lift:0}):catchAim),
            stroke:carrying?frameData.stickPlay?.stroke:undefined,
            stickImpulse:carrying&&stroke?.impact&&stroke.contact?
              {...stroke.impact,age:(progress-stroke.hitTime)*.1}:undefined,
            windupAge:wristSet ? Math.max(0,WRIST_RELEASE+wristSet.age) : shooting ? WRIST_RELEASE-(cleanFlight || director.replaying?0:.1*(1-progress)) :
              carrying && !stoppage && frameData.windupAge!==undefined ?
              Math.max(0,frameData.windupAge-.1*(1-progress)) : undefined,
            nearBoards: !stoppage && wall && puckGap<3, lookX:railTap?safe.x+Math.sign(body.vx||1)*1.25:scrap?.otherX??chase?.target.x??attention?.x,lookZ:railTap?railZ:scrap?.otherZ??chase?.target.z??attention?.z,shotThreat:threat });
        });
        const meetPads=()=>{
          if(!pendingHit)return;
          const {a,b,tick,impulse,pinned,toward}=pendingHit;
          const hitter=byBody.get(a),receiver=byBody.get(b);
          if(stoppage || !hitter || !receiver || frameData.tick<tick || frameData.tick>tick+1){
            pendingHit=undefined;return;
          }
          const hp=hitter.root.position, rp=receiver.root.position;
          if(tick===frameData.tick && Math.hypot(hp.x-rp.x,hp.z-rp.z)>1.035 && progress<.96)return;
          arena.panelsInPlay.hit(rp.x,rp.z,impulse,toward.x,toward.z);
          if(data.running && !director.replaying && !data.reviewMode){
            gameAudio.react("check",{pan:soundPan(rp.x,rp.z),danger:impulse});
            if(pinned)gameAudio.puckWall(rp.x,false,soundPan(rp.x,rp.z));
          }
          hitter.trigger("check",toward,impulse,pinned);
          receiver.trigger("checked",{x:-toward.x,z:-toward.z},impulse,pinned);
          pendingHit=undefined;
        };
        if(pendingHit)meetPads();
        // --- one-shot animations raised by the simulation (each cue plays once)
        for (const cue of frameData.cues) {
          if(data.reviewMode){if(cue.seq<=filmCue)continue;filmCue=cue.seq;}
          else if(director.replaying){if(cue.seq<=replayCue)continue;replayCue=cue.seq;}
          else {if(cue.seq<=seenCue)continue;seenCue=cue.seq;}
          if(cue.kind==="line-call"){
            const coach=coaches.find(c=>c.head && teams[c.side].id===cue.id);
            coach?.rig.signalLine?.();
            continue;
          }
          if (!data.running && cue.kind !== "faceoff") continue;
          const actor = byBody.get(cue.id), other = cue.target ? byBody.get(cue.target) : undefined;
          const at = (id?: string) => frameData.bodies.find(b => b.id === id);
          const actorSide = at(cue.id)?.side;
          // The building cheers for the home side (side 0).
          const homeActs = cue.kind === "save" ? actorSide === 0 : actorSide !== 1;
          if (data.running && !director.replaying && !data.reviewMode) {
            const shooter = cue.kind === "shot" ? at(cue.id) : undefined;
            const danger = shooter ? Math.max(0, 1 - Math.hypot(Math.abs(shooter.x) - 26, shooter.z) / 18) : 0;
            if (shooter && danger > 0.45) { benchUp[shooter.side] = now+2600; benchUp[1-shooter.side]=now+1550; }
            const where=cue.kind==="goal"?frameData.puck:actor?.root.position??frameData.puck;
            const pan=soundPan(cue.x??where.x,cue.z??where.z);
            if(cue.kind==="goal")gameAudio.react("net",{pan});
            // A body check sounds at rendered shoulder contact. Stick checks
            // use the short stick sample and never play a second body thump.
            if(cue.kind==="check"){
              if(cue.contact==="stick")gameAudio.react("poke",{pan});
            }else if(cue.kind!=="goal" || !review)gameAudio.react(cue.kind, { home: cue.kind === "goal" ? at(cue.id)?.side !== 1 : homeActs, danger, pan, rebound:cue.saveOutcome==="rebound" });
          }
          if(cue.kind==="windup"){
            const body=at(cue.id);
            const keeper=body && frameData.bodies.find(b=>b.goalie && b.side!==body.side);
            if(keeper) byBody.get(keeper.id)?.prepareForShot?.();
            if(body)actor?.trigger("wrist",{x:(cue.x??body.x)-body.x,z:(cue.z??0)-body.z});
          }else if (cue.kind === "shot") {
            releasedShot=cue;
            flightToSave=cleanFlight;
            bladeDelay=frameData.strike?.age===0 || wrist ? 1:0;
            saveGuardUntil=-1;contactPoint=undefined;
            saveStartTick=frameData.tick;
            flightClock.start(now);
            if(frameData.strike?.age===0 && frameData.strike.id===cue.id){
              const {x,y,z}=frameData.strike.point;
              releasePoint.set(x,y,z);
            }else if(wrist?.shooting?.contact){
              releasePoint.set(wrist.shooting.contact.x,.018,wrist.shooting.contact.z);
            }else if(hasShown)releasePoint.copy(lastShown);
            else releasePoint.set(frameData.puck.x,Math.max(.018,frameData.puck.y),frameData.puck.z);
            incoming=undefined;
            const shooterBody = at(cue.id);
            const keeperBody = frameData.bodies.find(b=>b.goalie && b.side!==actorSide);
            // Legacy tapes without a stroke still use the old shot clip.
            // A timed stroke already has its load, hit and recovery.
            if(frameData.strike?.id===cue.id || wrist?.id===cue.id){
              if(cue.release==="backhand")actor?.turnBladeOver?.();
            }else if(cue.release==="backhand"){
              actor?.trigger("snap");actor?.turnBladeOver?.();
            }else if(cue.release==="wrist" && actor?.releaseWrist)actor.releaseWrist(shooterBody && keeperBody ? {x:keeperBody.x-shooterBody.x,z:(cue.z??0)-shooterBody.z} : undefined);
            else if(cue.release!=="wrist" || !frameData.cues.some(c=>c.kind==="windup" && c.id===cue.id))actor?.trigger(cue.release ?? "shot", shooterBody && keeperBody ? {x:keeperBody.x-shooterBody.x,z:(cue.z ?? 0)-shooterBody.z} : undefined);
            if(keeperBody && cue.launchVelocity && frameData.catchPath){
              // Read the flight once. Contact and a crossing behind the
              // keeper have different timing and hand targets.
              const path=frameData.catchPath, keeperRig=byBody.get(keeperBody.id);
              keeperRig?.prepareForShot?.(path,cue.screened);
              incoming={keeper:keeperBody.id,shooter:cue.id,vx:cue.launchVelocity.x,
                targetZ:path.z,height:path.y/GOAL_HEIGHT,started:!!keeperRig?.prepareForShot};
            }else if(keeperBody && !cue.screened && cue.launchVelocity && cue.height!==undefined && cue.z!==undefined){
              byBody.get(keeperBody.id)?.prepareForShot?.();
              incoming={keeper:keeperBody.id,shooter:cue.id,vx:cue.launchVelocity.x,targetZ:cue.z,height:cue.height,started:false};
            }
          }
          else if (cue.kind === "pass" || cue.kind === "receive") {
            const body = at(cue.id);
            const toward = body && cue.x !== undefined && cue.z !== undefined
              ? { x: cue.x-body.x, z: cue.z-body.z } : undefined;
            if(cue.kind==="receive" && cue.reception && actor?.receivePuck)
              actor.receivePuck(cue.reception.vx,cue.reception.vz,cue.reception.contact);
            else if(cue.kind!=="pass" || (frameData.passPlay??frameData.chipPlay)?.id!==cue.id)actor?.trigger(cue.kind, toward);
          }
          else if (cue.kind === "check") {
            if (cue.contact === "stick") {
              // Don't start a second generic swipe after the actual contact.
              if(frameData.pokePlay?.id!==cue.id && !frameData.contest?.helpers.some(h=>h.id===cue.id))
                actor?.trigger("poke");
            }
            else {
              const hitter=at(cue.id), opponent=at(cue.target);
              const toward=cue.impact ? {x:cue.impact.nx,z:cue.impact.nz} : hitter && opponent ? {x:opponent.x-hitter.x,z:opponent.z-hitter.z} : undefined;
              const gap=toward ? Math.hypot(toward.x,toward.z) : 0;
              const closing=hitter && opponent && toward && gap>.01
                ? ((hitter.vx-opponent.vx)*toward.x+(hitter.vz-opponent.vz)*toward.z)/gap : 0;
              const impulse=cue.impact?.load ?? (cue.contact==="pin" ? .46 : .65+.51*THREE.MathUtils.smoothstep(closing,0,6));
              if(opponent && toward && gap>.001 && !stoppage){
                pendingHit={a:cue.id,b:opponent.id,tick:frameData.tick,impulse,pinned:cue.contact==="pin",
                  toward:{x:toward.x/gap,z:toward.z/gap}};
                meetPads();
              }else{
                if(data.running && !director.replaying && !data.reviewMode)gameAudio.react("check",{pan:soundPan(cue.x??frameData.puck.x,cue.z??frameData.puck.z),danger:impulse});
                actor?.trigger("check",toward,impulse,cue.contact==="pin");
                other?.trigger("checked",toward && {x:-toward.x,z:-toward.z},impulse,cue.contact==="pin");
              }
            }
          }
          else if(cue.kind==="tip" || cue.kind==="block"){
            if(cue.kind==="block")actor?.trigger(cue.contact==="stick"?"poke":"block");
            else if(tip?.id!==cue.id)actor?.trigger("poke");
            incoming=undefined;
            bladeDelay=tip?.turn??0;
            flightToSave=cleanFlight;saveStartTick=frameData.tick;flightClock.start(now);
            if(flightToSave && frameData.catchPath){
              // The tipper owns the new flight. Keeping the original shooter
              // here restarted the arm reach at contact on every deflection.
              const keeper=frameData.bodies.find(b=>b.goalie && Math.sign(b.x)===Math.sign(frameData.catchPath!.x));
              if(keeper){
                const rig=byBody.get(keeper.id);
                rig?.prepareForShot?.(flightToSave,true);
                const vx=(flightToSave.x-(cue.x??frameData.puck.x))/(.1*Math.max(1,flightToSave.ticks));
                incoming={keeper:keeper.id,shooter:cue.id,vx,
                  targetZ:flightToSave.z,height:flightToSave.y/GOAL_HEIGHT,started:!!rig?.prepareForShot};
              }
            }
            releasePoint.set(cue.x??frameData.puck.x,Math.max(.018,(cue.height??0)*GOAL_HEIGHT),cue.z??frameData.puck.z);
            if(!flightToSave && !turnPoint){
              puckTrack=new TrackSmoother();
              puckTrack.push(frameData.tick,releasePoint.x,releasePoint.z,now,releasePoint.y);
            }
          }
          else if (cue.kind === "goal") {
            const keeper = at(cue.target);
            arena.goals.impact(cue.x ?? keeper?.x ?? frameData.puck.x, cue.z ?? frameData.puck.z, (cue.height??.15)*GOAL_HEIGHT);
            flightToSave=undefined;contactPoint=undefined;saveGuardUntil=-1;
            other?.trigger("beaten", keeper && cue.x !== undefined ? { x: cue.x - keeper.x, z: (cue.z ?? 0) - keeper.z } : undefined, cue.height);
            if (!frameData.stoppage) actor?.trigger("celebrate");
          } else if (cue.kind === "penalty") actor?.trigger("protest");
          else if (cue.kind === "faceoff") {
            if(!dropReleased)lineA.rig.trigger("drop");
          } else if (cue.kind === "save") {
            const keeper = at(cue.id);
            const toward = keeper && cue.x !== undefined ? { x: cue.x - keeper.x, z: (cue.z ?? 0) - keeper.z } : undefined;
            // A clean sightline allows anticipation at release. A screen delays
            // the move until contact; avoid restarting the same save twice.
            if(!incoming?.started || incoming.keeper!==cue.id || incoming.shooter!==cue.target)
              actor?.trigger("save", toward, cue.height);
            incoming=undefined;
            actor?.finishSave?.(cue.reboundDirection,cue.height,toward);
            // Reset history at the contact even for tips or a mid-flight cut.
            contactPoint=new THREE.Vector3(cue.x??frameData.puck.x,Math.max(.018,(cue.height??0)*GOAL_HEIGHT),cue.z??frameData.puck.z);
            saveGuardUntil=frameData.tick+3;
            flightToSave=undefined;
            puckTrack=new TrackSmoother();
            puckTrack.push(frameData.tick,contactPoint.x,contactPoint.z,now,contactPoint.y);
            lastSave = cue.saveOutcome!=="rebound" && (cue.height ?? 0) >= 0.35 && toward && Math.abs(toward.z) > 0.15 ? "glove" : "other";
          }
        }
        if (stoppage || frameData.carrierId && !releasedShot) incoming=undefined;
        if (incoming && !incoming.started) {
          const keeper=frameData.bodies.find(b=>b.id===incoming?.keeper);
          if (keeper && Math.abs(incoming.vx)>.1) {
            const seconds=(keeper.x-frameData.puck.x)/incoming.vx;
            if (seconds < -.1) incoming=undefined;
            else if (seconds <= .20) {
              byBody.get(keeper.id)?.trigger("save",{x:0,z:incoming.targetZ-keeper.z},incoming.height);
              incoming.started=true;
            }
          }
        }
        // --- puck: in the linesman's hand before a drop, then falls to the ice
        const px = displayed.x, pz = displayed.z, py = Math.max(.018, displayed.y);
        const pIn = insideBoards(px, pz, 0.0381);
        puck.position.set(pIn.x, py, pIn.z);
      } else if (data.running && data.event) {
        // Event replay (no spatial frames): a simple read of the event position.
        const x = (data.event.x / 100 - 0.5) * 56, z = (data.event.y / 100 - 0.5) * 23;
        puck.position.lerp(_v.set(x, 0.04, z), Math.min(1, dt * 5));
        actors.forEach(({ rig, side, slot }) => {
          const ids = data.event?.skaters?.[side];
          rig.setVisible(slot === 6 ? (ids?.length ?? 5) < 6 : slot < (ids?.length ?? 5));
          const id = ids?.[slot];
          const player = id ? playerOf(side, id) : slot === 6 ? teams[side].players.find(p => p.id === teams[side].goalie) : undefined;
          if (player) rig.setIdentity(player, player.pos);
          const carrier = data.event?.team === teams[side].id && id === data.event.playerId;
          const tx = slot === 6 ? (side ? 25 : -25) : carrier ? x : Math.max(-27, Math.min(27, x * 0.55 + (side ? 1 : -1) * (slot < 3 ? 5 : 12)));
          const tz = slot === 6 ? z * 0.07 : carrier ? z + 0.6 : (slot % 3 - 1) * 6 + z * 0.25;
          const here = rig.root.position;
          rig.update(dt, animDt, { x: here.x + (tx - here.x) * Math.min(1, dt * 2), z: here.z + (tz - here.z) * Math.min(1, dt * 2), vx: (tx - here.x) * 0.8, vz: (tz - here.z) * 0.8, puckX: puck.position.x, puckZ: puck.position.z, hasPuck: carrier });
        });
      }

      spray.update(animDt);
      // --- benches: seated, standing and cheering, reaching out for the line;
      // players going off skate to their gate (or the box) and sit down.
      const onIce = new Set(frameData?.bodies.map(b => b.id) ?? []);
      const boxed = new Map<string, number>();
      frameData?.penaltyBox.forEach((p, i) => boxed.set(p.id, i));
      const scorer = stoppage?.kind === "goal" && stoppage.phase === "celebrate" ? frameData?.bodies.find(b => b.id === stoppage.actor) : undefined;
      const moveDt = data.running ? dt * Math.min(Math.max(1, data.playback), 2.5) : 0;
      const gateOpen = [false,false];
      // Give a skater already crossing the threshold room to finish.
      const gateUser=[0,1].map(side=>bench.find(m=>m.side===side && m.mode==="moving" && m.path[0]?.x===BENCH.centerX[side] &&
        Math.abs(m.x-BENCH.centerX[side])<.7 && Math.abs(m.z+RINK.boardsZ)<.78));
      delayed.length=0;
      bench.forEach((m) => {
        const { rig, id, side, seatX } = m;
        let tapX=Infinity;
        if (onIce.has(id)) {
          if(coasting.delete(id))rig.setIceShadows?.("low");
          rig.setVisible(false);m.mode="seat";m.path.length=0;return;
        }
        rig.setVisible(true);
        const inBox = boxed.has(id);
        const boxSeat = { x: PENALTY_BOX.centerX[side] + ((boxed.get(id) ?? 0) % 2 ? 0.7 : -0.7), z: PENALTY_BOX.seatZ };
        const seat = { x: seatX, z: BENCH.seatZ };
        if (icePrimed && prevOnIce.has(id)) {
          // Just came off the ice.
          const last = lastIce.get(id) ?? {...benchDoor(m),pace:1.4};
          const gate=benchDoor(m);
          m.x=last.x;m.z=last.z;
          // The outgoing player finishes his glide through the open door.
          // The replacement clears the rail beside him.
          const behind={x:gate.x,z:-RINK.boardsZ-1.27};
          m.path=inBox ? [boxDoor(side),boxSeat] : [gate,behind,{x:seat.x,z:behind.z},seat];
          m.vx=0;m.vz=-Math.min(4.5,last.pace);
          // Keep the previous skate angle and turn towards the door in
          // update(). place() discards the grip and snaps both arms shut.
          if(!coasting.has(id))rig.place(m.x,m.z,Math.atan2(gate.x-m.x,gate.z-m.z));
          m.mode = "moving";
          tracks.delete(id);
        } else if (m.mode === "box" && !inBox) {
          // A returning penalty killer has an on-ice actor when selected.
          // For a non-deployed player resume the bench representation directly.
          m.path=[]; m.x=seat.x; m.z=seat.z; m.vx=m.vz=0; m.mode="seat";
          rig.place(m.x,m.z,0);
        } else if (m.mode === "seat" && inBox) {
          // Already serving when the view opened: sit him straight in the box.
          m.x = boxSeat.x; m.z = boxSeat.z; m.path = [];
          m.mode = "box";
          rig.place(m.x, m.z, Math.PI);
        }
        if (m.mode==="moving" && (data.reviewMode || (!stoppage && inBox))) {
          m.x=inBox?boxSeat.x:seat.x; m.z=inBox?boxSeat.z:seat.z;
          m.mode=inBox?"box":"seat"; m.path=[];m.vx=m.vz=0;rig.place(m.x,m.z,0);
        }
        if (m.mode === "moving") {
          const destination = m.path[0];
          const target = skaterNetRoute(m, destination);
          const dx = target.x - m.x, dz = target.z - m.z, d = Math.hypot(dx, dz);
          const crossing = !inBox && Math.abs(m.z+RINK.boardsZ)<1.4;
          if (!inBox && Math.abs(m.z+RINK.boardsZ)<2.6 && Math.abs(m.x-BENCH.centerX[side])<1.5) gateOpen[side]=true;
          const waiting=!inBox && destination.z===BENCH.doorZ && gateUser[side] && gateUser[side]!==m;
          const remaining=waiting?Math.max(0,d-1.10):d;
          const limit=m.z < -RINK.boardsZ ? 2.0 : crossing ? 2.7 : 6.4;
          const speed=exitSpeed(Math.hypot(m.vx,m.vz),remaining,limit,!!waiting || m.path.length===1,moveDt);
          const step=Math.min(remaining,speed*moveDt);
          const pace=moveDt>0?step/moveDt:speed;
          m.vx = d > 0.01 ? (dx / d) * pace : 0; m.vz = d > 0.01 ? (dz / d) * pace : 0;
          if (d > 0.01) { m.x += (dx / d) * step; m.z += (dz / d) * step; }
          if (!waiting && d-step < 0.025 && target === destination) {
            m.path.shift();
            if (!m.path.length) { m.mode = inBox ? "box" : "seat"; m.vx = m.vz = 0; }
          }
        }
        if(m.mode!=="moving" && coasting.delete(id))rig.setIceShadows?.("low");
        let state: RigState = m.mode === "box" ? "box" : "seated";
        if (m.mode === "moving") state = "play";
        else if (m.mode === "seat" && !stoppage && now < benchUp[side]) {
          const reaction=Math.abs(Math.sin(seatX*4.7));
          if(reaction>.22 && now < benchUp[side]-reaction*680) state="bench-stand";
        }
        else if (m.mode === "seat" && stoppage?.kind === "goal" && stoppage.phase === "celebrate") {
          if (side === stoppage.side) {
            // Find the actual nearest passing glove, including the trailers.
            if(line && frameData)for(const b of frameData.bodies){
              if(b.goalie || b.side!==side)continue;
              const p=byBody.get(b.id)?.root.position;
              if(!p || p.z>-RINK.boardsZ+1.15)continue;
              const x=p.x+Math.sign(b.vx||1)*.38;
              if(Math.abs(x-seatX)<Math.abs(tapX-seatX))tapX=x;
            }
            const near=Math.abs(tapX-seatX)<1.32;
            const delay=.16+Math.abs(Math.sin(seatX*7.1))*.78;
            state = near ? "bench-reach" : stoppage.t < delay ? "seated" : stoppage.t < 3.9+delay ? "bench-cheer" : "bench-stand";
          } else state = "bench-dejected";
        }
        if(m.mode==="seat"){
          const changing=!stoppage && frameData?.nextOverBoards?.includes(id);
          const meetLine=scorer && stoppage?.side===side && stoppage.t>=2.6;
          const defending=frameData?.bodies.find(b=>b.goalie && b.side===side);
          const heading=defending?-Math.sign(defending.x):(side?-1:1);
          const station=getReady(m.x,m.z,seatX,side,heading,!!changing,!!meetLine,moveDt);
          m.vx=moveDt?(station.x-m.x)/moveDt:0;m.vz=moveDt?(station.z-m.z)/moveDt:0;
          m.x=station.x;m.z=station.z;
          if(changing || !meetLine && state==="seated" && Math.abs(m.z-BENCH.seatZ)>.10)state="bench-ready";
        }
        rig.setState(state, rig.currentState === state ? undefined : (seatX * 0.37 + 5) % 1);
        const face = m.mode === "seat" ? THREE.MathUtils.clamp(Math.atan2(puck.position.x-m.x,Math.max(2,puck.position.z-m.z)),-.55,.55)
          : m.mode === "box" ? Math.PI : Math.atan2(m.vx,m.vz);
        const close=1-THREE.MathUtils.smoothstep(Math.hypot(puck.position.x-m.x,puck.position.z-m.z),3,14);
        const cheer=stoppage?.kind==="goal" && side===stoppage.side && stoppage.phase==="celebrate";
        const up=benchStep*THREE.MathUtils.smoothstep(Math.abs(m.z),RINK.boardsZ-.36,RINK.boardsZ+.39);
        const solve=(delta=moveDt)=>rig.update(moveDt?dt*delta/moveDt:dt,delta,{x:m.x,z:m.z,vx:m.vx,vz:m.vz,puckX:puck.position.x,puckZ:puck.position.z,
          hasPuck:false,face:state==="bench-ready"?Math.atan2(m.vx*.27,1):state==="seated"?face*.46:line && line.side===side?
            Math.atan2(THREE.MathUtils.clamp((Number.isFinite(tapX)?tapX:scorer?.x??m.x)-m.x,-1,1)*.25,1):face,
          railTap:state==="bench-reach"?{x:seatX+THREE.MathUtils.clamp((tapX-seatX)*.53,-.25,.25),
            y:1.475+.026*Math.sin(seatX*3),z:-RINK.boardsZ-.084,
            weight:ramp((1.32-Math.abs(tapX-seatX))/.83)}:undefined,
          tracked:m.mode!=="box",railStep:up,benchLean:close,
          stickTap:cheer?1:!stoppage && now<benchUp[side]?.52:0});
        // Only defer figures with no physical contacts or shadows on the ice.
        // Changes, trips to the penalty box and actual glove contacts always tick.
        if(wide && m.mode!=="moving" && state!=="bench-reach" &&
           !inCoverage(m.x,m.z,false,matchView.visible)){
          rig.root.visible=false;
        }else if(m.mode!=="seat" || state==="bench-reach" || state==="bench-ready" || Math.abs(m.vz)>.01 || Math.abs(m.vx)>.01)solve();
        else delayed.push(()=>{
          if(!inCoverage(m.x,m.z)){rig.root.visible=false;return}
          if(!wide || state!=="seated" || m.mode!=="seat" || now<benchUp[side] ||
             camera.position.distanceToSquared(rig.root.position)<22*22 || !moveDt){solve();return}
          let motion=breath.get(rig);
          if(!motion){motion=new SeatMotion();breath.set(rig,motion)}
          motion.sample(rig.root,frameNo,moveDt,Math.abs(seatX*1.613)%1,solve);
          sampled.push(motion);
        });
      });
      arena.doors.forEach((door,i)=>{
        const angle=gateOpen[i] ? 1.48 : 0;
        door.rotation.y=THREE.MathUtils.damp(door.rotation.y,angle,gateOpen[i]?14:5,moveDt);
      });
      prevOnIce.clear(); onIce.forEach(id => prevOnIce.add(id));
      if (frameData) icePrimed = true;

      // --- coaches react to the game
      coaches.forEach((c) => {
        let state: RigState = "coach-idle";
        let variant = c.head ? 0.2 : 0.8;
        const own = stoppage?.side === c.side;
        if (liveStop?.phase === "review" && c.head) state="coach-review";
        else if (stoppage?.kind === "goal" && stoppage.phase === "celebrate") state = own ? (c.head ? "coach-clap" : "coach-point") : c.head ? "coach-despair" : "coach-idle";
        else if (stoppage?.kind === "penalty" && stoppage.phase === "whistle" && own && c.head) state = "coach-point";
        else if (!stoppage && c.head && Math.floor((now / 1000 + c.side * 5) / 9) % 3 === 0) { variant = 0.8; }
        else if (!stoppage && c.assistant && bench.some(m=>m.side===c.side && m.mode==="moving")) state = "coach-point";
        c.rig.setState(state, variant);
        // Every so often the assistant and the head coach turn to talk.
        const talk = (c.head || c.assistant) && state==="coach-idle" && !!stoppage && stoppage.phase==="lineup";
        const partner = coaches.find(o => o.side === c.side && (c.head ? o.assistant : o.head));
        const relief=bench.find(m=>m.side===c.side && m.mode==="moving" && m.z < -12);
        const target=talk?partner:c.trainer?relief:undefined;
        const yaw=target?Math.sign(target.x-c.x)*.69:THREE.MathUtils.clamp(Math.atan2(puck.position.x-c.x,puck.position.z+16),-.47,.47);
        delayed.push(()=>{
          c.rig.root.visible=inCoverage(c.x,BENCH.seatZ-.81,true);
          if(c.rig.root.visible){
            const solve=(delta=moveDt)=>c.rig.update(moveDt?dt*delta/moveDt:dt,delta,{x:c.x,z:BENCH.seatZ-.81,vx:0,vz:0,puckX:puck.position.x,puckZ:puck.position.z,
              hasPuck:false,face:yaw,lookX:target?.x,lookZ:target?BENCH.seatZ:undefined});
            if(!wide || !moveDt || state!=="coach-idle" || target || camera.position.distanceToSquared(c.rig.root.position)<22*22){solve();return}
            let idle=breath.get(c.rig);
            if(!idle){idle=new SeatMotion();breath.set(c.rig,idle)}
            idle.sample(c.rig.root,frameNo,moveDt,Math.abs(c.x*2.731)%1,solve);
            sampled.push(idle);
          }
        });
      });

      // --- officials: follow play, run faceoffs, signal goals and penalties
      let px = puck.position.x, pz = puck.position.z;
      const zone = px >= 0 ? 1 : -1;
      traffic=frameData?.bodies??[];
      const odt = data.running ? dt * Math.min(Math.max(1, data.playback), 2) : 0;
      if (stoppage && (stoppage.phase === "lineup" || stoppage.phase === "drop")) {
        const d = stoppage.dot;
        if(Math.abs(d.x)>1)drawEnd=Math.sign(d.x);
        for(const o of officials){
          const station=drawStation(o,d);
          moveOfficial(o,station.x,station.z,odt,o===lineA ? 12 : 8.5);
        }
        retreat={x:d.x,z:d.z-3.2*drawRail};
      } else if(bout){
        const angle=fightAxis(bout,Math.min(showAge+.35,7.3));
        const spacing=2.86-2.26*ramp((showAge-6.64)/1.12);
        for(const [i,o] of [lineA,lineB].entries()){
          // Approach from either shoulder rather than skating across the camera lane.
          const sign=i?1:-1;
          const enter=ramp((showAge-6.28)/1.38);
          const arc=angle+(.92*(1-enter));
          const offset=sign*spacing;
          const back=1.38*ramp((showAge-8.16)/1.84)*sign;
          moveOfficial(o,bout.x-Math.sin(arc)*offset+back,bout.z+Math.cos(arc)*offset+Math.abs(back),odt,8);
        }
        moveOfficial(refA,bout.x+4.4,bout.z*.56,odt);
        moveOfficial(refB,bout.x-4.4,bout.z*.56,odt);
      } else {
        // Back away from the dot on the drop side before tracking the blue line.
        if(retreat && (lineA.z-retreat.z)*drawRail<=.18) retreat=undefined;
        const velocity=traffic.find(b=>b.id===frameData?.carrierId)?.vx??0;
        const lead=blueLineStation(drawEnd,-drawRail,puck.position,velocity);
        const trail=blueLineStation(-drawEnd,drawRail,puck.position,velocity);
        moveOfficial(lineA,retreat?.x ?? lead.x,retreat?.z ?? lead.z,odt,retreat ? 3.8 : 8.5);
        moveOfficial(lineB,trail.x,trail.z,odt);
        // At the goal line the referee slides across to keep the posts
        // in view and stays on the far side of the puck lane.
        const near=refStation(refEnd,refRail,puck.position),far=refStation(-refEnd,-refRail,puck.position);
        moveOfficial(refA,near.x,near.z,odt);
        if(liveStop?.kind==="penalty" && liveStop.phase==="whistle"){
          if(!penaltyRoute || penaltyRoute.stop.actor!==liveStop.actor || penaltyRoute.stop.t>liveStop.t)penaltyRoute={stop:liveStop,x:refB.x,z:refB.z,wingX:lineA.x,wingZ:lineA.z};
          // Give the official time to settle on both edges before going tight.
          const age=liveStop.t+Math.min(.1,(now-saveStartMs)*.001*data.playback);
          const u=Math.min(1,age/3.05),travel=1-smoothstep(u),v=-6*u*(1-u)/3.05;
          refB.x=penaltyRoute.x*travel;refB.z=penaltyRoute.z*travel;
          refB.vx=penaltyRoute.x*v;refB.vz=penaltyRoute.z*v;
          lineA.x=THREE.MathUtils.lerp(zone*9,penaltyRoute.wingX,travel);
          lineA.z=THREE.MathUtils.lerp(10.3,penaltyRoute.wingZ,travel);
          lineA.vx=(penaltyRoute.wingX-zone*9)*v;lineA.vz=(penaltyRoute.wingZ-10.3)*v;
        }
        else moveOfficial(refB,far.x,far.z,odt);
      }
      if(odt>0)for(const o of officials){
        for(const b of traffic){
          const pos=lastIce.has(b.id) && byBody.has(b.id) ? byBody.get(b.id)!.root.position : b;
          const dx=o.x-pos.x,dz=o.z-pos.z,gap=Math.hypot(dx,dz);
          if(gap>=.89)continue;
          const nx=gap>.001 ? dx/gap : 0,nz=gap>.001 ? dz/gap : -1;
          o.x=THREE.MathUtils.clamp(o.x+nx*(.89-gap),-29.5,29.5);
          o.z=THREE.MathUtils.clamp(o.z+nz*(.89-gap),-12.4,12.4);
          const inward=Math.min(0,o.vx*nx+o.vz*nz);
          o.vx-=nx*inward;o.vz-=nz*inward;
        }
      }
      const goalNet = stoppage?.kind === "goal" ? (frameData?.puck.x ?? 0) : 0;
      officials.forEach(o => {
        let state: RigState = "play";
        let face: number | undefined = o===lineA && retreat && !stoppage ? (drawRail<0?Math.PI:0) : undefined;
        if(bout)face=Math.atan2(bout.x-o.x,bout.z-o.z);
        if(!bout && o===refB && liveStop?.kind==="penalty" && liveStop.phase==="whistle" && !director.replaying && liveStop.t>=2.95 && Math.hypot(o.x,o.z)<1.3){
          face=0;state=liveStop.infraction==="holding"?"official-holding":"official-roughing";
          const team=teams[liveStop.side],player=playerOf(liveStop.side,liveStop.actor);
          const holding=liveStop.infraction==="holding";
          const announcement=language==="en" ? team.id+", number "+player?.number+", two minutes for "+(holding?"holding":"roughing") : team.id+", номер "+player?.number+", две минуты за "+(holding?"задержку соперника":"грубость");
          replayBadge.classList.add("referee-announcement");
          replayBadge.textContent=displayText(announcement);replayBadge.style.display="block";
          if(data.running && calledPenalty!==liveStop.actor){
            calledPenalty=liveStop.actor;
            gameAudio.announce(microphone,refereeAudio[language][holding?"holding":"roughing"]);
          }
        } else if (o===refA && liveStop?.phase==="review" && liveStop.t>=5.6) state=liveStop.review==="confirmed" ? "official-point" : "official-washout";
        else if (o === lineA && stoppage && (stoppage.phase === "lineup" || stoppage.phase === "drop")) {
          const gap=Math.hypot(o.x-stoppage.dot.x,o.z-stoppage.dot.z+.78*drawRail);
          face=gap<1.4 ? (drawRail<0?Math.PI:0) : Math.atan2(stoppage.dot.x-o.x,stoppage.dot.z-o.z);
          if(gap<1.4 || stoppage.phase==="drop")state="official-drop";
        } else if (o === (goalNet*refEnd>=0?refA:refB) && stoppage?.kind === "goal" && stoppage.phase === "celebrate" && stoppage.t < 2.6) {
          state = "official-point"; face = Math.atan2(goalNet - o.x, -o.z);
        } else if ((o === refB && stoppage?.kind === "penalty" && stoppage.phase === "whistle") || (o === lineB && (frameData?.delayedOffside !== undefined || ((stoppage?.kind === "icing" || stoppage?.kind === "offside") && stoppage.phase === "whistle")))) {
          state = "official-arm";
        }
        clearOfficial(o);
        if(wide && !inCoverage(o.x,o.z,true,matchView.visible)){
          o.rig.root.visible=false;resting.add(o.rig);
          o.rig.root.position.x=o.x;o.rig.root.position.z=o.z;
          offOfficials++;return;
        }
        o.rig.root.visible=true;
        if(resting.delete(o.rig))o.rig.place(o.x,o.z,face??Math.atan2(o.vx,o.vz));
        o.rig.setState(state);
        o.rig.update(dt, odt, { x: o.x, z: o.z, vx: o.vx, vz: o.vz, puckX: px, puckZ: pz, hasPuck: false, face, evade:o.evade,
          whistle:stoppage?.phase==="whistle" && stoppage.t<.74 &&
            (stoppage.kind==="offside" || stoppage.kind==="icing"?o===lineB:o===(px*refEnd>0?refA:refB)),
          drawIn:o===lineA?drawIn:undefined, holdingPuck:o===lineA && !dropReleased && (stoppage?.phase==="lineup" || stoppage?.phase==="drop"), leavingDot:o===lineA && !!retreat && !stoppage });
      });

      // Camera interpolation, bench entries and official paths are visual
      // tracks. Keep the interpolated bodies apart between simulation ticks.
      visibleSkaters.length = 0;
      for (const a of actors)
        if (a.rig.root.visible && a.rig.root.position.z > -RINK.boardsZ+.68) addVisualBody(a.rig, a.slot===6);
      for (const m of bench)
        if (m.mode==="moving" && m.rig.root.visible && Math.abs(m.z)<RINK.halfWidth) addVisualBody(m.rig,false);
      for(const b of visibleSkaters){
        const id=b.rig.root.userData.playerId;
        const player=frameData?.bodies.find(p=>p.id===id);
        b.massKg=player?.massKg;
        b.unarmed=!!player?.missingStick || !!bout && (id===bout.a || id===bout.b);
      }
      const pinnedBody=frameData?.duel?.zone==="boards"?
        visibleSkaters.find(b=>b.rig.root.userData.playerId===frameData.duel!.outside):undefined;
      separateSkaters(visibleSkaters,undefined,pinnedBody);
      if(!stoppage || stoppage.phase==="drop" || stoppage.phase==="lineup" || stoppage.phase==="celebrate" || stoppage.phase==="whistle"){
        padSeparation.resolve(visibleSkaters,pinnedBody);
        separateSkaters(visibleSkaters,undefined,pinnedBody);
      }
      for (const body of visibleSkaters) {
        const safe = clearSkaterNet(body.rig.root.position, body);
        body.x=safe.x;body.z=safe.z;
      }
      relievePostPressure(visibleSkaters);
      for(const body of visibleSkaters){
        body.rig.root.position.x=body.x;
        body.rig.root.position.z=body.z;
        body.rig.refitStrike?.();
      }
      // Resolve the equipment after pad separation and release re-fitting.
      // Contact never moves the puck or the authoritative shot trajectory.
      // The skaters coast through one another’s lanes after the whistle.
      // Keep the stick solver live until the cut to the next faceoff.
      if(!stoppage || stoppage.phase==="drop" || stoppage.phase==="lineup" || stoppage.phase==="whistle"){
        stickTraffic.resolve(visibleSkaters,frameData?.carrierId,animDt);
      }else stickTraffic.reset();
      const broken=frameData?.brokenShaft;
      const ownerRig=broken?byBody.get(broken.id):undefined;
      debris.update(broken,brokenAge,ownerRig);
      if(broken && brokenAge>=0 && frameData?.bodies.some(b=>b.missingStick&&b.id===broken.id))
        ownerRig?.discardShaft?.();
      // Sample only the settled skeletons, never last frame's position.
      for(const body of visibleSkaters){
        let near:RigLike|undefined,second:RigLike|undefined,best=1.38**2,next=best;
        for(const candidate of visibleSkaters){
          if(candidate===body)continue;
          const d=(candidate.x-body.x)**2+(candidate.z-body.z)**2;
          if(d<best){next=best;second=near;best=d;near=candidate.rig}
          else if(d<next){next=d;second=candidate.rig}
        }
        body.rig.fitContactFabric?.(near,second);
      }
      for(const [id,rig] of byBody){
        const p=rig.root.position;
        const track=frameData?.bodies.find(b=>b.id===id);
        lastIce.set(id,{x:p.x,z:p.z,pace:track?Math.hypot(track.vx,track.vz):1.4});
      }
      // Officials yield to players. Never displace a planted centre to make
      // room for the official, or feed that displacement back into the draw.
      for(const o of officials){
        if(o===lineA && (stoppage?.phase==="lineup" || stoppage?.phase==="drop"))continue;
        const p=o.rig.root.position;
        for(const body of visibleSkaters){
          const dx=p.x-body.x,dz=p.z-body.z;
          const gap=Math.hypot(dx,dz),clearance=body.goalie ? 1.05 : .91;
          if(gap>=clearance) continue;
          const k=clearance/Math.max(.001,gap)-1;
          p.x+=dx*k; p.z+=gap>.001 ? dz*k : -clearance;
          o.x=p.x; o.z=p.z;
        }
        if(clearOfficial(p)){o.x=p.x;o.z=p.z;}
      }
      // Sample the palm after the official's IK, skating and separation for this frame.
      if(stoppage && (stoppage.phase==="lineup" || stoppage.phase==="drop")){
        const remaining=drawIn??Infinity;
        if(!dropReleased){
          if(!lineA.rig.handPoint?.(dropFrom))dropFrom.set(lineA.x+.12*drawRail,.99,lineA.z+.45*drawRail);
        }
        const {fraction:f,height}=drawFall(dropFrom.y,remaining);
        if(f>0&&!dropReleased){lineA.rig.trigger("drop");dropReleased=true;}
        puck.position.set(THREE.MathUtils.lerp(dropFrom.x,stoppage.dot.x,f),
          height,THREE.MathUtils.lerp(dropFrom.z,stoppage.dot.z,f));
      }
      if(stoppage?.kind==="save" && stoppage.phase==="whistle" && !stoppage.review && stoppage.actor &&
        byBody.get(stoppage.actor)?.heldPuckPoint?.(catchPocket)){
        // A cover is continuous in render time. Never drag a puck from a
        // remote post into a glove which hasn't reached it.
        const settle=stoppage.t+Math.min(.1,(now-saveStartMs)*.001*data.playback);
        if(contactPoint)puck.position.copy(contactPoint);
        const gap=puck.position.distanceTo(catchPocket);
        if(gap<.46)puck.position.lerp(catchPocket,THREE.MathUtils.smoothstep(settle,.014,.195));
      }
      // Possession is a gameplay state. Never write the rendered disc
      // from blade coordinates, even on a receive, a pass or a quick shot.
      // End the visible flight at the catch, never at the simulated goal-line
      // intersection which determined the shot result. The next frame is free
      // to follow the rebound, or the glove as it closes against the body.
      if(flightToSave && frameData){
        const path=flightToSave;
        const ticks=frameData.tick-saveStartTick;
        if(ticks>=path.ticks){
          puckTrack=new TrackSmoother();
          puckTrack.push(frameData.tick,path.x,path.z,now,path.y);
          puck.position.set(path.x,path.y,path.z);
          flightToSave=undefined;
        }else{
          const clock=flightClock.progress(now,ticks,path.ticks,data.playback,path.goal);
          const wait=Math.min(path.ticks-.5,bladeDelay);
          const u=Math.max(0,(clock*path.ticks-wait)/(path.ticks-wait));
          const duration=.1*(path.ticks-wait);
          // Keep the final portion of the approach visible. The goalie
          // can prepare in advance, but the puck cannot leave early.
          if(wait===0 || u>0){
          puck.position.set(THREE.MathUtils.lerp(releasePoint.x,path.x,u),
            THREE.MathUtils.lerp(releasePoint.y,path.y,u)+4.905*duration*duration*u*(1-u),
            THREE.MathUtils.lerp(releasePoint.z,path.z,u));
          }
        }
      }
      const mouth=stoppage?.crossing;
      const isNet=!!mouth && (stoppage?.phase==="celebrate" || stoppage?.phase==="review" || stoppage?.phase==="whistle" && !!stoppage.review);
      if(isNet && stoppage && mouth){
        const age=stoppage.t+Math.min(.099,(now-saveStartMs)*.001)+(stoppage.review && stoppage.phase!=="review"?7.5:0);
        const point=insideNet(mouth,age);
        arena.goals.sync(mouth.x,age);
        puck.position.set(point.x,point.y,point.z);
      }else if(frameData){
        if(contactPoint && frameData.tick===saveGuardUntil-3 && !stoppage)puck.position.copy(contactPoint);
        const save=stoppage?.kind==="save" && stoppage.phase==="whistle" && !stoppage.review;
        const guarding=save || frameData.tick<=saveGuardUntil || flightToSave && !flightToSave.goal;
        // A glove, an interpolated flight and a puck on a stick cannot
        // manufacture a crossing. Preserve legal skating behind the cage.
        const inMouth=Math.abs(puck.position.z)<GOAL_HALF_WIDTH+.025 && puck.position.y<GOAL_HEIGHT;
        const front=Math.abs(frameData.puck.x)<=RINK.goalLine+PUCK_RADIUS;
        if(inMouth && (guarding || (front && !flightToSave?.goal && !stoppage?.review))){
          const limit=RINK.goalLine-PUCK_RADIUS-.026;
          if(Math.abs(puck.position.x)>limit)puck.position.x=Math.sign(puck.position.x)*limit;
        }
      }
      // Keep short flights continuous at the change from an authored
      // trajectory to the contact sample. A drop, replay or bench cut
      // starts a new clock and must never drag the previous puck across.
      const arriving=published && tickCues.some(c=>c.kind==="save" || c.kind==="goal");
      if(hasShown && frameData && data.running && !director.replaying &&
        (!stoppage || isNet || stoppage.phase==="whistle" && stoppage.kind==="save") &&
        !landsAtDot(tickCues,!!stoppage)){
        finishFlight.step(lastShown,puck.position,wallDt*data.playback,!!arriving);
      }else finishFlight.reset();
      const collecting=stoppage?.phase==="lineup" && Math.hypot(lineA.x-stoppage.dot.x,lineA.z-stoppage.dot.z) > 1.65;
      puck.visible=!collecting && !(stoppage?.kind==="save" && stoppage.phase==="whistle" && !stoppage.review && stoppage.t>.24);
      const spin=frameData?.puck.spin??0;
      if(!hasShown || !puck.visible || frameData?.carrierId)tilt.reset(puck.position.y);
      else tilt.advance(puck.position.y,spin,animDt);
      puck.rotation.y+=THREE.MathUtils.clamp(spin,-120,120)*animDt;
      const airborne=THREE.MathUtils.smoothstep(puck.position.y,.045,.36);
      // Axial spin rotates the print, not the wobble axis. Keep the low
      // edge of the rubber above the ice without shifting its x/z track.
      puck.rotation.set(tilt.angle*Math.sin(tilt.phase),puck.rotation.y,tilt.angle*Math.cos(tilt.phase),"XZY");
      if(tilt.angle)puck.position.y=Math.max(puck.position.y,tilt.floor);
      hasShown=true;lastShown.copy(puck.position);
      px=puck.position.x;pz=puck.position.z;
      discShadow.position.set(puck.position.x,.006,puck.position.z);
      discShadow.scale.setScalar(1+airborne*.6);
      discShadow.material.uniforms.strength.value=(1-.78*airborne)*.69;
      discShadow.visible=puck.visible && puck.position.y<1.6 && (!stoppage || stoppage.kind==="goal");
      // --- arena reactions (goal lights, crowd)
      // Ice: skate marks build up, the sheet is resurfaced between periods.
      iceContacts.length=0;
      const mics=gameAudio.beginSkates(cameraReset);
      runnerShadows.count=0;
      limbShade.count=0;
      // The same support shadows belong on the ice during review. A
      // second pass through the tape must not engrave the sheet twice.
      if(frameData){
        for(const {rig} of actors){
          const m=rig.motion;
          if(!m || !rig.root.visible)continue;
          const id=rig.root.userData.playerId;
          const load=collision ? (collision.b===id ? 1 : collision.a===id ? .55 : 0) : 0;
          const duel=frameData.duel;
          const bite=duel && (id===duel.inside||id===duel.outside)?Math.max(duel.drive,duel.counter):0;
          if(bout && rig.fallenGloves)for(const centre of rig.fallenGloves){
            if(centre.y<.34)shadeLimb(centre,centre);
          }
          const shade=activeQuality==="high" && rig.contactJoint?.("Pelvis",hips);
          if(shade && rig.bladeEnds?.(bladeHeel,bladeEnd) && (bladeHeel.y+bladeEnd.y)<.68)
            shadeLimb(bladeHeel,bladeEnd,true);
          for(const side of ["L","R"] as const){
            if(shade && rig.contactJoint?.("Foot."+side,boot) && rig.contactJoint("Shin."+side,knee)){
              shadeLimb(boot,knee);shadeLimb(knee,hips);
            }
            const sign=side==="L"?1:-1;
            let bladeYaw=m.yaw;
            if(rig.skateContact){
              if(!rig.skateContact(side,runnerContact,runnerAxis))continue;
              if(runnerAxis.x**2+runnerAxis.z**2>.1)bladeYaw=Math.atan2(runnerAxis.x,runnerAxis.z);
            }else{
              runnerContact.set(m.x+sign*.16*Math.cos(m.yaw),0,m.z-sign*.16*Math.sin(m.yaw));
            }
            if(runnerShadows.count<32){
              stamp.rotation.set(-Math.PI/2,bladeYaw,0,"YXZ");
              stamp.position.set(runnerContact.x,.009,runnerContact.z);
              stamp.updateMatrix();
              runnerShadows.setMatrixAt(runnerShadows.count++,stamp.matrix);
            }
            const edgeLoad=Math.max(load,bite);
            if(!data.running || director.replaying || m.speed<(edgeLoad>.24?.42:1.2))continue;
            const key=id+side;
            const scrape=spray.cut(key,runnerContact.x,runnerContact.z,bladeYaw,animDt,m.stopping,edgeLoad);
            if(mics && !data.reviewMode){
              const {x,z}=runnerContact;
              const pan=soundPan(x,z);
              const proximity=Math.hypot(x-puck.position.x,z-puck.position.z);
              const phase=((m.phase??0)+(side==="R"?.5:0))%1;
              mics.touch(key,phase,m.drive??0,scrape,m.speed,proximity,pan,id===frameData.carrierId);
            }
            if(!data.reviewMode)iceContacts.push({id:key,x:runnerContact.x,z:runnerContact.z,speed:m.speed,stopping:scrape>.21});
          }
        }
      }
      if(mics)gameAudio.endSkates();
      limbShade.instanceMatrix.needsUpdate=true;
      density.needsUpdate=true;
      iceFx.skate(iceContacts,animDt);
      const period = scoreRef.current?.period ?? "";
      if (period !== lastPeriod) { if (lastPeriod) iceFx.resurface(); lastPeriod = period; }
      if(!isNet)arena.goals.advance(animDt);
      const pressurePair=frameData?.duel;
      if(!stoppage&&pressurePair?.zone==="boards"){
        const pinned=byBody.get(pressurePair.outside)?.root.position;
        if(pinned)arena.panelsInPlay.press(pinned.x,pinned.z,
          pressurePair.lean*(.37+.52*pressurePair.drive+.21*(pressurePair.compression??0)));
      }
      arena.panelsInPlay.advance(stoppage?showDt:animDt);
      arena.update(dt, { puckX:px, puckZ:pz, playing: data.running && !liveStop, danger: now < Math.max(benchUp[0],benchUp[1]), goalSide: liveStop?.kind === "goal" && liveStop.phase === "celebrate" ? Math.sign(liveFrame?.puck.x ?? 0) : 0, homeScored: liveStop?.kind === "goal" && liveStop.side === 0 && liveStop.phase === "celebrate", score: scoreRef.current });

      // --- cameras: damped springs, automatic broadcast director, replays and cut-scenes
      const m = mode.current;
      let shotOut = wide ?? director.update(dt, m, liveFrame, puck.position, now / 1000, (id) => {
        if(id==="official-1")return refB.rig.root.position;
        const t2 = tracks.get(id);
        if (t2) return { x: t2.x, z: t2.z };
        const b2 = liveFrame?.bodies.find(b => b.id === id);
        return b2 ? { x: b2.x, z: b2.z } : undefined;
      }, camera.aspect);
      if(m==="close"){
        // Stay on the same side of the line of play throughout a rush. The net
        // enters the composition before the shot rather than after a save cue.
        axis=attackingEnd(axis,px);
        const side=axis,depth=px*side;
        // Hold the same rail and swing across the blue line gradually.
        skatingRake=resetLens?side*cameraRake:THREE.MathUtils.damp(skatingRake,side*cameraRake,6.8,dt);
        const lane=liveFrame?.laneView;
        const danger=lane?.threat??0;
        const crowd=lane?.traffic??0;
        const filter=data.running?dt:0;
        sightHeight=THREE.MathUtils.damp(sightHeight,crowd,crowd>sightHeight?8.2:2.6,filter);
        netWeight=THREE.MathUtils.damp(netWeight,danger,danger>netWeight?9:3,filter);
        anticipation.x=THREE.MathUtils.damp(anticipation.x,lane?.leadX??0,9,filter);
        anticipation.y=THREE.MathUtils.damp(anticipation.y,lane?.leadZ??0,9,filter);
        const slot=Math.max(netWeight*.93*THREE.MathUtils.smoothstep(depth,8.5,14),
          THREE.MathUtils.smoothstep(depth,9,22));
        const focus=liveStop?.phase==="celebrate" && liveStop.t>.64 ? liveStop.actor : "";
        const star=focus?byBody.get(focus)?.root.position:undefined;
        if(star && !cutIn){
          cutIn=true;resetLens=true;lockId=focus||"";
          entryAngle=liveFrame?.scorerAngle??.91;
        }
        const scoringRig=cutIn && liveStop?.phase==="celebrate"?byBody.get(lockId):undefined;
        const hero=scoringRig?.root.position;
        const room=hero && liveStop?goalLens(liveStop.variant,showAge,liveStop.reaction):0;
        if(hero){
          const age=showAge;
          const t=THREE.MathUtils.smoothstep(age,1.52,3.68);
          const wall=liveStop && liveStop.variant<1/3?1:-1;
          // Frame the scorer's eyes for the first reaction, then open out
          // to include the line. Set the angle only at the cut so a player
          // turning to a teammate never spins the camera around his face.
          const close=!!scoringRig?.eyeLine?.(browAt,browDir);
          if(resetLens){
            scorerAngle=entryAngle;
            if(close){
              const front=Math.atan2(-side*browDir.x,wall*browDir.z);
              const delta=Math.atan2(Math.sin(front-entryAngle),Math.cos(front-entryAngle));
              const choose=entryAngle+THREE.MathUtils.clamp(.73*delta,-.53,.53);
              if(boardEdge(hero.x-side*2.35*Math.sin(choose),hero.z+wall*2.35*Math.cos(choose)).distance>.48)
                scorerAngle=choose;
            }
          }
          const orbit=THREE.MathUtils.lerp(scorerAngle,1.30,t);
          const group=close?t:1;
          const radius=THREE.MathUtils.lerp(THREE.MathUtils.lerp(1.74,5.43,group),6.43,room)
            +Math.max(0,1.3/camera.aspect-1)*(1.47+group+1.23*room);
          lensNext.set(hero.x,1.01+.12*(1-t),hero.z);
          if(close)lensNext.lerp(browAt,1-group).y-=.149*(1-group);
          lensNext.y=THREE.MathUtils.lerp(lensNext.y,1.84,room);
          eyeNext.set(lensNext.x-side*radius*Math.sin(orbit),lensNext.y+.105+1.445*group,lensNext.z+wall*radius*Math.cos(orbit));
          clearGoalView(eyeNext,lensNext);
        }else{
          const bias=.44*slot;
          // Follow the puck until it is secured, then hold the crease in shot
          // long enough to show the recovery and deflection.
          const hold=frameData && (frameData.tick<=saveGuardUntil || stoppage?.kind==="save" && stoppage.phase==="whistle")?.52:0;
          const leadRoom=(1-hold)*(1-.68*slot);
          const cx=px*(1-bias-hold*.5)+side*(25.75*bias+24.9*hold*.5)+leadRoom*anticipation.x;
          const cz=pz*(1-bias)*(1-hold)+leadRoom*anticipation.y;
          const span=Math.hypot((26.2-depth)*slot,pz*slot);
          // A low tracking lens in open ice; see over the shoulders on
          // a screen. Change elevation without crossing the play axis.
          const pull=Math.min(7.7,span*.51)+Math.max(0,1.6/camera.aspect-1)*6.8;
          const radius=6.57+pull+slot*.8+sightHeight*.46;
          lensNext.set(cx,.68-.12*sightHeight,cz);
          eyeNext.set(cx-skatingRake*radius,
            2.45+pull*.56+slot*.99+sightHeight*2.85,
            cz+rail*radius*Math.sqrt(1-skatingRake*skatingRake));
          // Keep the receiver's lane visible on the near-side pass.
          // Replays, celebrations and faceoffs have their own direction.
          if(!liveStop && !data.reviewMode)
            passingView.compose(eyeNext,lensNext,puck.position,lane?.relay,camera.aspect,filter,resetLens);
          else passingView.reset();
          const matchup=liveFrame?.duel,lead=liveFrame?.checkLead;
          const linked=collision??(lead?{a:lead.hitter,b:lead.receiver}:matchup?{a:matchup.inside,b:matchup.outside}:undefined);
          const one=linked&&byBody.get(linked.a)?.root.position,two=linked&&byBody.get(linked.b)?.root.position;
          let frameWeight=0;
          // For a loose puck at the posts, look over the screen. A low
          // cut to two battling forwards can hide the entire goalie.
          const mouth=Math.hypot(Math.abs(px)-RINK.goalieX,pz);
          let bodiesAtNet=0;
          if(mouth<4.35 && liveFrame)for(const b of liveFrame.bodies){
            if(!b.goalie)bodiesAtNet+=1-THREE.MathUtils.smoothstep(
              (b.x-side*RINK.goalieX)**2+b.z**2,3.8,12.25);
          }
          const screen=Math.max(THREE.MathUtils.smoothstep(bodiesAtNet,.8,2.4),
            THREE.MathUtils.smoothstep(sightHeight,.26,.88));
          const screened=(1-THREE.MathUtils.smoothstep(mouth,1.15,4.35))*screen;
          creaseLift=THREE.MathUtils.damp(creaseLift,screened,screened>creaseLift?9:3,filter);
          if(one&&two&&!liveStop&&liveFrame?.contactShot&&camera.aspect>1.17){
            const x=(one.x+two.x)*.5,z=(one.z+two.z)*.5;
            const extent=Math.max(Math.hypot(x-px,z-pz),one.distanceTo(two)*.48);
            frameWeight=(1-THREE.MathUtils.smoothstep(extent,1.42,2.96))*(1-creaseLift);
            const room=6.15+extent*.54+Math.max(0,1.58/camera.aspect-1)*3;
            const k=followDuel<.01?1:1-Math.exp(-dt*12);
            battleLook.lerp(new THREE.Vector3(.73*x+.27*px,.80,.73*z+.27*pz),k);
            battleEye.lerp(new THREE.Vector3(x-side*.42*room,2.39+extent*.38,z+rail*.91*room),k);
          }
          followDuel=THREE.MathUtils.damp(followDuel,frameWeight,frameWeight>followDuel?6.7:10,dt);
          if(followDuel>.001){
            lensNext.lerp(battleLook,followDuel);
            eyeNext.lerp(battleEye,followDuel);
          }
          eyeNext.y+=2.95*creaseLift;
          // Once a catch is secure, frame the keeper's recovery. A live
          // rebound always keeps the wide lane and the second shooter.
          if(liveStop?.kind==="save" && !liveStop.review && liveStop.phase==="whistle" && camera.aspect>=1.15){
            const goalie=byBody.get(liveStop.actor)?.root.position;
            if(goalie){
              const gather=THREE.MathUtils.smoothstep(liveStop.t,.22,1.05);
              const pullback=Math.max(0,1.58/camera.aspect-1)*3;
              // Lock the clearest line once. Project the short coast after
              // the whistle, so a defender can't trigger a mid-shot orbit.
              if(!catchView && gather>0 && liveFrame){
                let best=Infinity;
                for(const angle of [.85,1.07,1.29,1.51,1.7,.62,.40,.19,0]){
                  const x=-side*Math.cos(angle),z=rail*Math.sin(angle);
                  let cost=.16*Math.abs(angle-.87);
                  for(const b of liveFrame.bodies){
                    if(b.id===liveStop.actor) continue;
                    const u=b.x-goalie.x+.4*b.vx, v=b.z-goalie.z+.4*b.vz;
                    const along=u*x+v*z;
                    if(along<=.02 || along>6.4+pullback) continue;
                    const margin=Math.abs(u*z-v*x);
                    cost+=Math.max(0,.96-margin)**2 * (along<4?12:5);
                  }
                  if(cost<best){
                    best=cost;
                    catchView={x,z,height:2.08+Math.min(2,cost*.72)};
                  }
                }
              }
              if(catchView){
                const radius=5.8+pullback;
                lensNext.lerp(lensAt.clone().set(goalie.x,.78,goalie.z),gather);
                eyeNext.lerp(lensAt.clone().set(goalie.x+catchView.x*radius,catchView.height,goalie.z+catchView.z*radius),gather);
              }
            }
          }else catchView=undefined;
        }
        // On a draw, hold the circle rather than tracking the hand of
        // the official skating to the dot from the blue line.
        const drawing=liveStop && (liveStop.phase==="lineup"||liveStop.phase==="drop");
        if(drawing){
          const d=liveStop.dot;
          const radius=7.65+Math.max(0,1.58/camera.aspect-1)*3.9;
          lensNext.set(d.x,.65,d.z);
          eyeNext.set(d.x-side*radius*cameraRake,3.47,d.z+radius*rail*Math.sqrt(1-cameraRake*cameraRake));
        }
        const alpha=resetLens?1:1-Math.exp(-dt*(hero?16:10));
        lensAt.lerp(lensNext,alpha);lensPos.lerp(eyeNext,alpha);
        shotOut={...shotOut,pos:lensPos,look:lensAt,cut:resetLens,fov:hero?33+7*room:39,dof:lensAt.distanceTo(lensPos)};
        if(!liveStop && !hero && !data.reviewMode && frameData){
          const dolly=framing.follow(lensPos,lensAt,puck.position,camera.aspect,Math.min(camera.fov,39),dt);
          shotOut.pos=dolly.position;
          shotOut.look=dolly.look;
        }else framing.reset();
        resetLens=false;
      }else {resetLens=true;framing.reset();passingView.reset();}
      arena.setCeilingVisible(m !== "overhead");
      camera.position.copy(shotOut.pos);
      if (Math.abs(camera.fov - shotOut.fov) > 0.01) { camera.fov = shotOut.cut || m==="overhead" ? shotOut.fov : camera.fov + (shotOut.fov - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix(); }
      camera.up.set(0,1,0);
      camera.lookAt(shotOut.look);
      const refCloseup=!wide && !bout && (shotOut.shot==="referee" || m==="broadcast" && liveStop?.kind==="penalty" && liveStop.phase==="whistle" && liveStop.t>=3.1);
      if(refCloseup){
        const center=refB.rig.root.position;
        const pull=Math.max(2.77,2.1/camera.aspect);
        camera.position.set(center.x+.32,1.61,center.z+pull);
        camera.lookAt(center.x,1.25,center.z);
      }
      let actionFocus:number|undefined;
      if(!wide && (m==="broadcast" || m==="close") && !director.replaying){
        const leader=line && byBody.get(line.actor)?.root.position;
        const left=bout && byBody.get(bout.a)?.root.position,right=bout && byBody.get(bout.b)?.root.position;
        const lens=Math.max(1,1.42/camera.aspect);
        if(bout && left && right){
          const a=bout.angle+((bout.style&1)?1:-1)*(.64*ramp(showAge/2.5)+.78*ramp((showAge-3.2)/3.7));
          const angle=a+Math.PI*.5+(Math.cos(bout.angle)*bout.z>0?Math.PI:0);
          const dist=(3.45+.84*ramp((1.7-showAge)/1.1)+ramp((showAge-6.3)/2.58)*2.5)*lens;
          lensNext.set((left.x+right.x)/2,1.14,(left.z+right.z)/2);
          eyeNext.set(lensNext.x+Math.cos(angle)*dist,2.47+2.86*ramp((showAge-6.44)/1.96),lensNext.z+Math.sin(angle)*dist);
          clearGoalView(eyeNext,lensNext);
          camera.position.copy(eyeNext);camera.lookAt(lensNext);
          actionFocus=camera.position.distanceTo(lensNext);
        }else if(line && leader && leader.z<-9 && Math.abs(leader.x-BENCH.centerX[line.side])<10.5){
          const way=Math.sign(frameData?.bodies.find(b=>b.id===line.actor)?.vx||1);
          // Travel on the ice side. Hold the end of the bench as the
          // scorer peels off, letting the second pair skate into frame.
          const center=BENCH.centerX[line.side];
          const x=center+THREE.MathUtils.clamp(leader.x-center-way*.37,-6,6);
          lensNext.set(x,1.17,-12.99);
          eyeNext.set(x+way*2.57*lens,3.21,-12.99+3.46*lens);
          camera.position.copy(eyeNext);camera.lookAt(lensNext);
          actionFocus=camera.position.distanceTo(lensNext);
        }
      }
      if(data.reviewMode) {
        // Keep both goals and the weak side in frame at any viewport aspect.
        camera.up.set(0,0,-1);
        const halfHeight=Math.max(RINK.halfWidth+2.2,(RINK.halfLength+1.8)/camera.aspect);
        camera.position.set(0,halfHeight/Math.tan(THREE.MathUtils.degToRad(camera.fov/2)),0);
        camera.lookAt(0,0,0);
      }
      camera.updateMatrixWorld();
      view.setFromProjectionMatrix(clipMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      for(const solve of delayed)solve();
      // The bench mat is a step above the ice. Ground the blades on
      // both surfaces using the same instanced contact pass.
      for(const m of bench){
        if(!m.rig.root.visible || m.mode==="box" || !m.rig.skateContact)continue;
        for(const side of ["L","R"] as const){
          if(!m.rig.skateContact(side,runnerContact,runnerAxis))continue;
          const floor=runnerContact.z < -RINK.boardsZ ? benchStep : 0;
          if(runnerContact.y>floor+.12 || runnerShadows.count>=runnerShadows.instanceMatrix.count)continue;
          stamp.position.set(runnerContact.x,floor+.009,runnerContact.z);
          stamp.rotation.set(-Math.PI/2,Math.atan2(runnerAxis.x,runnerAxis.z),0,"YXZ");
          stamp.updateMatrix();
          runnerShadows.setMatrixAt(runnerShadows.count++,stamp.matrix);
        }
      }
      runnerShadows.instanceMatrix.needsUpdate=true;
      arena.setOverlook(camera.position);
      // Give the rubber at least a few physical pixels on distant views.
      // Keep regulation dimensions for all close-ups and for simulation.
      const distance=puck.position.distanceTo(camera.position);
      const projectedDiameter=.0762*labelHeight*.5*camera.projectionMatrix.elements[5]/Math.max(distance,.1);
      const size=THREE.MathUtils.clamp(4.5/Math.max(.5,projectedDiameter),1,1.48);
      puck.scale.set(size,1,size);
      // A close camera can pull back abruptly for the far post. Keep
      // the full passing lane within the sharp field during that move.
      const lensDepth=shotOut.pos.distanceTo(shotOut.look);
      const focusDepth=actionFocus!==undefined?actionFocus:refCloseup?3.27:shotOut.dof!==undefined ?
        Math.max(shotOut.dof,lensDepth-.42) :
        camera.position.y<4.4 ? Math.max(4.8,lensDepth) : undefined;
      post.setCinematic(!data.reviewMode && focusDepth !== undefined, focusDepth);
      void focus; void lookAt; void desired; void lookSmooth; void zoom; void cameraReady; void _focusTarget;
      // --- label over the puck carrier (or the scorer)
      const labelled = scorer ?? frameData?.bodies.find(b => b.id === frameData.carrierId);
      if (!labelled || m==="close" || m==="venue" || (scorer && liveStop && goalLens(liveStop.variant,liveStop.t,liveStop.reaction)>0)) label.style.display = "none";
      else {
        const t2 = tracks.get(labelled.id);
        const point = _v.set(t2?.x ?? labelled.x, 2.6, t2?.z ?? labelled.z).project(camera);
        label.style.display = point.z > 1 ? "none" : "block";
        label.style.transform = `translate3d(${(point.x*.5+.5)*labelWidth}px,${(.5-point.y*.5)*labelHeight}px,0) translate(-50%, -100%)`;
        const p = playerOf(labelled.side, labelled.id);
        const caption = `${scorer ? "🚨 " : ""}${p ? `#${p.number} ${p.name}` : ""}`;
        if(label.textContent!==caption)label.textContent=caption;
        label.style.borderLeftColor = teams[labelled.side].color;
      }
      frameNo++;
      tickShadows(renderer, frameNo);
      const scored=liveStop?.phase==="celebrate" && liveStop.kind==="goal" && !data.reviewMode && !director.replaying;
      lighting.broadcast?.frame(renderer,camera,focusDepth??lensDepth,dt,cameraReset||shotOut.cut,
        scored?Math.sign(liveFrame?.puck.x??0):0,scored && liveStop.side===0);
      // All cameras render the same pose, including the ice reflection and depth pass.
      updateArenaTransforms(scene,actorRoots);
      contactShadows?.update();
      // One perspective decision for both eyes. Include the closest point of
      // the player's envelope so close-ups always get the full source mesh.
      const focal=renderer.domElement.height*.5*camera.projectionMatrix.elements[5];
      const eye=camera.matrixWorldInverse.elements;
      for(const rig of figures)if(rig.root.visible && rig.projectKit){
        const {x,y,z}=rig.root.position;
        const depth=-(eye[2]*x+eye[6]*y+eye[10]*z+eye[14]);
        rig.projectKit(focal/Math.max(.1,depth-2.45));
      }
      // Update once before masking the mirror. The main view still
      // needs the current bounds of everyone seated behind the boards.
      for(const rig of figures)if(rig.root.visible)rig.updateRenderBounds?.();
      lighting.update(frameData?.bodies ?? [],byBody);
      branches.begin();
      palettes?.begin();
      try{
        try{iceFx.reflect(renderer,camera,frameNo)}
        finally{
          for(const root of masked)root.visible=true;
          masked.length=0;
        }
        post.render();
      }finally{
        palettes?.end();
        branches.end();
        for(const motion of sampled)motion.endFrame();
        sampled.length=0;
      }
      (window as unknown as { __arena3d?: object }).__arena3d = {quality:activeQuality,offIce,offOfficials,renders:frameNo,puckX:puck.position.x,puckZ:puck.position.z,puckY:puck.position.y,
        verdict:isNet?"net":frameData && (frameData.tick<=saveGuardUntil || flightToSave && !flightToSave.goal)?"save":"play",reflections:true,directRender:false, shot:shotOut.shot, characters:byBody.size,
        routes:stoppage?undefined:frameData?.routes,duel:stoppage?undefined:frameData?.duel?.zone,
        benchSkatersInPlay:!stoppage ? bench.filter(m=>m.rig.root.visible && Math.abs(m.rig.root.position.z)<RINK.boardsZ-.05).length : 0,
        dressedOnIce:actors.filter(a=>a.rig.root.visible).length, geometries:renderer.info.memory.geometries, textures:renderer.info.memory.textures};
      if(frameNo===1)onProgress?.(100);
      state.presented?.(state.sequence);
      if(data.running)frame = requestAnimationFrame(animate);
    };
    camera.position.set(0, 16, 34);
    wake.current=()=>{
      if(!sceneState.current.visible){
        cancelAnimationFrame(frame);frame=0;newCut=true;
        wasRunning=false;gameAudio.setRunning(false);microphone.pause();
      }else if(!disposed && loaded && !frame)frame=requestAnimationFrame(animate);
    };
    const report=(value:number)=>{if(!disposed)onProgress?.(value);};
    report(16);
    const resources=factory.whenLoaded((n,total)=>report(16+20*n/total));
    void Promise.all([resources,lighting.ready,arena.surfaces,gameAudio.soundReady]).then(async ()=>{
      if(disposed)return;
      report(40);
      await paintArenaProgress();
      if(disposed)return;
      // Prime all material variants during loading, before the match clock
      // starts. Browsers without parallel compilation can draw on demand.
      palettes=shareFramePalettes([...actorRoots]);
      if(renderer.capabilities.maxVertexUniforms>=1024)numbers=new RosterInk();
      benchDraw=new BenchDraw(scene,[...bench,...coaches].map(m=>m.rig.root),false,numbers);
      iceDraw=new BenchDraw(scene,actors.map(m=>m.rig.root),true,numbers);
      const goalie=actors.find(a=>a.slot===6);
      if(goalie && renderer.extensions.has("KHR_parallel_shader_compile")){
        try{await post.prepare(goalie.rig.root,report);}
        catch(error){if(!disposed)console.warn("Arena will compile materials on demand",error);}
      }
      report(95);
      await paintArenaProgress();
      if(!disposed){loaded=true;wake.current()}
    }).catch(()=>{if(!disposed)onFailure?.();});
    return () => {
      disposed=true;wake.current=()=>{};
      renderer.domElement.removeEventListener("webglcontextlost",contextLost);
      applyQuality.current=undefined;
      microphone.pause();
      leaveArena(); gameAudio.setRunning(false); spray.dispose(); lighting.dispose(); iceFx.dispose(); post.dispose();
      cancelAnimationFrame(frame); observer.disconnect();
      disc.dispose();limbShade.dispose();runnerShadows.dispose();
      branches.dispose();
      palettes?.dispose();
      numbers?.dispose();
      benchDraw?.dispose();
      iceDraw?.dispose();
      contactShadows?.dispose();
      figures.forEach(rig => rig.dispose());
      arena.dispose();
      scene.traverse(object => { if (object instanceof THREE.Mesh && !object.userData.shared) { object.geometry.dispose(); const materials = Array.isArray(object.material) ? object.material : [object.material]; materials.forEach(material => material.dispose()); } });
      factory.dispose();
      label.remove(); replayBadge.remove(); renderer.dispose(); renderer.domElement.remove();
    };
  }, [home.id, away.id, initialize, onProgress]);
  useEffect(()=>{wake.current()},[running,visible,cameraMode,quality]);
  useEffect(()=>{applyQuality.current?.(quality);},[quality]);
  const ru = language === "ru";
  return <div className="match-arena">
    {!cameraProp && <div style={{ display: "flex", gap: 8, padding: 12 }}>
      <label>{ru ? "Камера" : "Camera"} <Select value={cameraMode} onChange={e => { const v = e.target.value as CameraMode; setOwnCamera(v); onCamera?.(v); }}>
        {CAMERA_MODES.map(c => <option key={c.value} value={c.value}>{ru ? c.ru : c.en}</option>)}
      </Select></label>
      <span style={{ marginLeft: "auto", color: "#8aa7bd" }}>3D · {home.id} / {away.id}</span>
    </div>}
      <label className="arena-quality">{ru?"Графика":"Graphics"} <select aria-label={ru?"Качество графики":"Graphics quality"} value={quality} onChange={e=>{
        const value=e.target.value as ArenaQuality;setQuality(value);
        try { localStorage.setItem("nhl.arena.quality",value); } catch { /* restricted storage */ }
      }}>
        <option value="low">{ru?"Низкая":"Low"}</option><option value="medium">{ru?"Средняя":"Medium"}</option><option value="high">{ru?"Высокая":"High"}</option>
      </select></label>
    <div ref={host} style={{ position: "relative", overflow: "hidden", height: height ?? "clamp(320px, 45vw, 580px)", width: "100%" }} role="img" aria-label={ru ? "Трёхмерная хоккейная площадка" : "3D hockey rink"}>
      {unavailable && <p>{ru ? "3D недоступен: включите аппаратное ускорение или выберите режим 2D." : "3D is unavailable: enable hardware acceleration or use the 2D view."}</p>}
    </div>
  </div>;
}

function lerp(a: number, b: number, t: number) { return a + (b - a) * t; }
function smoothstep(t: number) { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); }
void RINK;

/** Snow spray from hard stops: pooled points thrown sideways off the blades. */
class SnowSpray {
  private n = 640;
  private frame=0;
  private wakes=new Map<string,SkateWake>();
  private pos = new Float32Array(this.n * 3);
  private vel = new Float32Array(this.n * 3);
  private life = new Float32Array(this.n);
  private next = 0;
  private points: THREE.Points;
  constructor(private scene: THREE.Scene) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute("ageLeft",new THREE.BufferAttribute(this.life,1));
    this.points=new THREE.Points(g,new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,
      vertexShader:`attribute float ageLeft; varying float intensity;
       void main(){
         vec4 p=modelViewMatrix*vec4(position,1.);
         gl_Position=projectionMatrix*p;
         float seed=fract(float(gl_VertexID)*.618034);
         float f=clamp(ageLeft/.48,0.,1.);
         float mist=step(.79,seed);
         float diameter=mix(10.+seed*23.,95.+140.*(1.-f),mist);
         gl_PointSize=clamp(diameter/max(.4,-p.z),1.,44.);
         intensity=f*mix(.52+.48*seed,.12,mist);
       }`,
      fragmentShader:`varying float intensity;
      void main(){vec2 v=gl_PointCoord*2.-1.;float a=1.-smoothstep(.01,.94,dot(v,v));
        gl_FragColor=vec4(1.6,1.8,2.,a*intensity);}`
    }));
    this.points.frustumCulled = false;
    this.pos.fill(-100);
    scene.add(this.points);
  }
  clear(){
    this.pos.fill(-100);this.life.fill(0);this.wakes.clear();
    this.points.geometry.attributes.position.needsUpdate=true;
    this.points.geometry.attributes.ageLeft.needsUpdate=true;
  }
  cut(key:string,x:number,z:number,yaw:number,dt:number,stopping:boolean,contact:number) {
    let wake=this.wakes.get(key);
    if(!wake){wake=new SkateWake();this.wakes.set(key,wake);}
    const count=wake.update(this.frame,dt,x,z,yaw,stopping,contact);
    const force=wake.intensity,edgeSide=wake.edge;
    if(!count)return force;
    const sx = Math.cos(yaw), sz = -Math.sin(yaw);
    for (let k = 0; k < count; k++) {
      const i = this.next = (this.next + 1) % this.n;
      const side = edgeSide * (0.6 + ((i * 37) % 10) / 25);
      const rail=((i*43)%37-18)*.006;
      this.pos[i*3]=x-rail*sz;this.pos[i*3+1]=.022;this.pos[i*3+2]=z+rail*sx;
      const push=side*(.66+force*2.44);
      // The shaved ice keeps a fraction of the blade's travel
      // along its long axis. It should trail an edge rather than erupt
      // perpendicular to a turning foot.
      const fan=((i*43)%31-15)*.054+wake.along*.24;
      this.vel[i*3]=sx*push-sz*fan;
      this.vel[i*3+1]=.32+force*(.39+((i*73)%29)*.076);
      this.vel[i*3+2]=sz*push+sx*fan;
      this.life[i]=.27+((i*19)%23)*.01;
    }
    return force;
  }
  update(dt: number) {
    if(dt<=0)return;
    this.frame++;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      // Integrate the arc analytically. A slower display should see the
      // same crest of snow above the holder at the end of a stop.
      this.pos[i * 3 + 1] += 4.905*dt*dt;
      this.vel[i * 3 + 1] -= 9.81 * dt;
      for (let k = 0; k < 3; k++) this.pos[i * 3 + k] += this.vel[i * 3 + k] * dt;
      if (this.pos[i * 3 + 1] < 0.02) { this.pos[i * 3 + 1] = 0.02; this.vel[i * 3] *= 0.6; this.vel[i * 3 + 2] *= 0.6; }
      if (this.life[i] <= 0) this.pos[i * 3 + 1] = -100;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.ageLeft.needsUpdate = true;
  }
  dispose() {
    this.scene.remove(this.points);
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
  }
}
