import {WRIST_RELEASE} from "../engine/wristShot";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { appearanceFor, type RigLike } from "./skinnedRig";
import { MatchNightFactory } from "./matchNightRig";
import { kitFor } from "./teamKit";
import { clubs, openingRoster } from "../engine/database";
import { NHL_TEAM_LOGOS, NHL_ROSTERS } from "../data/nhl-2026-27";
import "./modelLab.css";
import { RigFactory } from "./hockeyRig";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { RigState, RigActionKind } from "./hockeyRig";

/**
 * Model review studio (`?demo=models&view=front|side|goalie|faceoff|celebrate|lineup`):
 * the skinned figures under neutral studio light for close inspection and
 * screenshots. No career or simulation involved.
 */
type StudioPlayer=typeof NHL_ROSTERS[string][number];
function studioKit(id:string,away:boolean){
  const club=clubs.find(c=>c[0]===id)!;
  return kitFor({id,color:club[4],logoUrl:NHL_TEAM_LOGOS[id],players:openingRoster(id).map(p=>({
    id:"nhl-"+id+"-"+p.id,name:p.firstName+" "+p.lastName
  }))},away);
}

interface Actor {
  rig: RigLike;
  x: number;
  z: number;
  yaw: number;
  state?: RigState;
  variant?: number;
  vx?: number;
  every?: number;
  action?: () => void;
}

export default function ModelLab() {
  const host = useRef<HTMLDivElement>(null);
  const changeMotion=useRef<((value:string)=>void) | null>(null);
  const meter = useRef<HTMLOutputElement>(null);
  const params = new URLSearchParams(location.search);
  const clubId=clubs.find(c=>c[0]===params.get("club"))?.[0]??"NYR";
  const roster=openingRoster(clubId);
  const cameraView=params.get("view")??"front";
  const eligible=roster.filter(p=>cameraView==="portrait"||(p.position==="G")===(cameraView==="goalie"));
  const portraitPlayer=eligible.find(p=>String(p.id)===params.get("player"))??eligible[0];
  const select = (
    key: string,
    label: string,
    values: Record<string, string>,
  ) => (
    <label>
      {label}{" "}
      <select
        defaultValue={
          (key==="player" ? String(portraitPlayer.id) : params.get(key)) ??
          (key === "lod"
            ? "auto"
            : key === "club"
              ? "NYR"
              : Object.keys(values)[0])
        }
        onChange={(e) => {
          const url = new URL(location.href);
          url.searchParams.set(key, e.target.value);
          if (key === "club") url.searchParams.delete("player");
          if (key === "view") url.searchParams.delete("motion");
          if(key==="motion" && changeMotion.current){
            history.replaceState(null,"",url);
            changeMotion.current(e.target.value);
          }else location.assign(url);
        }}
      >
        {Object.entries(values).map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
  useEffect(() => {
    const el = host.current!;
    const options = new URLSearchParams(location.search);
    const view = options.get("view") ?? "front";
    let action = options.get("motion") ?? "pose";
    let pursuit = action === "pursuit";
    let skating = pursuit || action === "skate";
    const variantId = options.get("build") ?? "roster";
    const forcedLod = options.get("lod") ?? "auto";
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#0c1218");
    scene.add(new THREE.HemisphereLight("#dfeaf5", "#1a222b", 0.9));
    const key = new THREE.DirectionalLight("#ffffff", 2.4);
    key.position.set(3, 7, 5);
    key.shadow.normalBias = 0.015;
    key.shadow.bias = -0.0003;
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = key.shadow.camera.bottom = -5;
    key.shadow.camera.right = key.shadow.camera.top = 5;
    key.shadow.radius = 4;
    scene.add(key);
    const rim = new THREE.DirectionalLight("#9fc7ff", 1.2);
    rim.position.set(-4, 3, -5);
    scene.add(rim);
    const fill = new THREE.DirectionalLight("#e6edff", 1.1);
    fill.position.set(-3, 2, 4);
    scene.add(fill);
    const ice = new THREE.Mesh(
      new THREE.CircleGeometry(9, 48),
      new THREE.MeshStandardMaterial({
        color: "#e9f1f6",
        roughness: 0.25,
        metalness: 0.05,
      }),
    );
    ice.rotation.x = -Math.PI / 2;
    ice.receiveShadow = true;
    scene.add(ice);
    const factory = options.get("rig") === "classic" ? new RigFactory() : new MatchNightFactory();
    const models = factory;
    const road=options.get("kit")==="away";
    const blue=studioKit(clubId,road);
    const white=studioKit(clubId==="MTL"?"TOR":"MTL",!road);
    const skaters=[portraitPlayer,...roster.filter(p=>p.position!=="G" && p.id!==portraitPlayer.id)];
    const visitors=openingRoster(white.abbr!).filter(p=>p.position!=="G");
    const actors: Actor[] = [];
    const add = (
      rig: RigLike,
      id: string,
      name: string,
      num: number,
      pos: string,
      a: Omit<Actor, "rig">,
    ) => {
      if (variantId !== "roster" && view!=="portrait") {
        const target =
          variantId === "lean" ? 0.13 : variantId === "heavy" ? 0.94 : 0.51;
        const role = pos === "G" ? "goalie" : "skater";
        const candidates = Array.from({ length: 48 }, (_, i) => id + "-" + i);
        id = candidates.reduce((best, next) =>
          Math.abs(appearanceFor(next, role, pos).build - target) <
          Math.abs(appearanceFor(best, role, pos).build - target)
            ? next
            : best,
        );
      }
      rig.setIdentity({ id, name, number: num }, pos);
      rig.place(a.x, a.z, a.yaw);
      if (forcedLod !== "auto")
        rig.root.traverse((node) => {
          if (node instanceof THREE.LOD) {
            node.autoUpdate = false;
            node.levels.forEach(
              (level, i) => (level.object.visible = i === Number(forcedLod)),
            );
          }
        });
      scene.add(rig.root);
      actors.push({ rig, ...a });
    };
    const dress=(p:StudioPlayer,pose:Omit<Actor,"rig">,kit=blue)=>{
      add(p.position==="G"?models.goalie(kit):models.skater(kit),
        "nhl-"+kit.abbr+"-"+p.id,p.firstName+" "+p.lastName,p.number,p.position,pose);
    };
    const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 100);
    // Use the same near-camera equipment layer as the match.
    camera.layers.enable(1);
    const look = new THREE.Vector3(0, 1.0, 0);
    let closed = false;
    let studyReady = view !== "skater27";
    let studyError = false;
    let study: THREE.Group | undefined;
    const disposeStudy = (model: THREE.Group) => {
      const materials = new Set<THREE.Material>();
      model.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.geometry.dispose();
          for (const material of [node.material].flat())
            materials.add(material);
        }
      });
      materials.forEach((material) => material.dispose());
    };
    if (view === "skater27") {
      new GLTFLoader().load(
        new URL("../assets/match-night/skater.glb", import.meta.url).href,
        ({ scene: model }) => {
          if (closed) return disposeStudy(model);
          study = model;
          model.traverse((node) => {
            if (node instanceof THREE.Mesh) node.castShadow = true;
          });
          scene.add(model);
          studyReady = true;
        },
        undefined,
        () => {
          studyError = true;
          if (!closed && meter.current)
            meter.current.textContent = "Could not load Skater 27";
        },
      );
      camera.position.set(1.7, 1.55, 3.4);
      look.set(0.13, 0.88, 0.21);
    } else if(view==="portrait"){
      dress(portraitPlayer,{x:0,z:0,yaw:0,state:"play"});
      camera.position.set(.09,1.74,1.60);
      look.set(0,1.65,.24);
    } else if (view === "front" || view === "side") {
      dress(portraitPlayer,{
        x: action === "pose" ? -0.55 : 0,
        z: 0,
        yaw: view === "side" ? Math.PI / 2 : 0.25,
        state: "play",
      });
      dress(visitors[0],{
          x: 0.65,
          z: -0.2,
          yaw: view === "side" ? -Math.PI / 2 : -0.35,
          state: "faceoff-ready",
        },white);
      actors[1].rig.setVisible(action==="pose");
      camera.position.set(0, 1.25, view === "side" ? 4.4 : 4.2);
      look.set(0, 0.95, 0);
    } else if (view === "back") {
      dress(portraitPlayer,{
        x: -0.5,
        z: 0,
        yaw: Math.PI,
        state: "play",
      });
      dress(visitors[1],{
        x: 0.55,
        z: 0,
        yaw: Math.PI + 0.3,
        state: "play",
      },white);
      camera.position.set(0, 1.3, 4.2);
      look.set(0, 1.0, 0);
    } else if(view==="coach"){
      add(models.coach(blue.jersey),"coach-preview","Head coach",0,"C",{x:0,z:0,yaw:0,state:"coach-idle"});
      camera.position.set(.8,1.35,3.7);
      look.set(0,1.0,0);
    } else if (view === "goalie") {
      dress(portraitPlayer,{
        x: 0,
        z: 0,
        yaw: 0,
        state: "goalie-hold",
        variant: 0.2,
      });
      camera.position.set(1.25, 1.2, 4.7);
      look.set(0, 0.98, 0);
    } else if (view === "faceoff") {
      dress(portraitPlayer,{
        x: 0,
        z: -0.62,
        yaw: 0,
        state: "faceoff-stance",
      });
      dress(visitors[0],{
        x: 0,
        z: 0.62,
        yaw: Math.PI,
        state: "faceoff-stance",
      },white);
      add(models.official("linesman"), "official-2", "Linesman", 64, "C", {
        x: 1.0,
        z: 0,
        yaw: -Math.PI / 2,
        state: "official-drop",
      });
      dress(skaters[1],{x:-2.2,z:-1.4,yaw:0,state:"faceoff-ready"});
      camera.position.set(3.2, 1.6, 3.4);
      look.set(0, 0.7, 0);
    } else if (view === "celebrate") {
      dress(portraitPlayer,{
        x: 0,
        z: 0,
        yaw: 0.3,
        state: "celebrate",
        variant: 0.1,
      });
      dress(skaters[1],{
        x: -0.9,
        z: -0.5,
        yaw: 0.9,
        state: "hug",
      });
      dress(skaters[2],{
        x: 0.95,
        z: -0.6,
        yaw: -0.8,
        state: "hug",
      });
      add(models.coach(blue.jersey), "coach-"+blue.abbr, "Head coach", 0, "C", {
        x: 2.6,
        z: -2.4,
        yaw: 0,
        state: "coach-clap",
      });
      camera.position.set(0.4, 1.6, 5.9);
      look.set(0.2, 1.25, -0.3);
    } else {
      // Line-up: five skaters, a goalie and two officials.
      skaters.slice(0,5).forEach((p,i)=>
        dress(p,{x:-3+i*1.5,z:0,yaw:0,state:"faceoff-ready"}));
      dress(roster.find(p=>p.position==="G")!,{x:4.6,z:-.4,yaw:-.4,state:"goalie-hold"});
      add(models.official("referee"), "lineup-r", "Referee", 27, "C", {
        x: -4.6,
        z: -0.4,
        yaw: 0.4,
        state: "play",
      });
      camera.position.set(0, 1.8, 11.4);
      look.set(0, 0.9, 0);
    }
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(look);
    controls.minDistance = 0.55;
    controls.maxDistance = 17;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.enableDamping = true;
    controls.update();
    const resize = () => {
      renderer.setSize(el.clientWidth, el.clientHeight);
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    let frame = 0,
      elapsed = 0,
      nextAction = 0.5, followAt = Infinity;
    let follow = view === "goalie" && ["cover", "low-cover", "rebound-left", "rebound-right"].includes(action);
    let last = performance.now();
    let frames = 0,
      fpsT = 0;
    const practicePuck=new THREE.Mesh(new THREE.CylinderGeometry(.0381,.0381,.0254,24),new THREE.MeshStandardMaterial({color:0x18181b,roughness:.83}));
    scene.add(practicePuck);
    const contact=new THREE.Vector3();
    let launchedAt=-Infinity;
    const advance = (dt: number) => {
      elapsed += dt;
      for (const a of actors) {
        if(!a.rig.root.visible)continue;
        if (a.state && (action === "pose" || elapsed === dt))
          a.rig.setState(
            action === "pose" ? a.state : "play",
            a.variant ?? 0.2,
            1,
          );
        if(action==="wrist" && elapsed>=nextAction)launchedAt=elapsed;
        if(view==="coach" && action==="line-call" && elapsed>=nextAction)
          a.rig.signalLine?.();
        else if (!skating && action !== "pose" && elapsed >= nextAction)
          a.rig.trigger(
            follow ? "save" : action as RigActionKind,
            { x: Math.sin(a.yaw+.18), z: Math.cos(a.yaw+.18) },
            action==="low-cover"?.14:.65,
          );
        if(follow && elapsed >= nextAction) followAt=elapsed+.16;
        if(follow && elapsed >= followAt){
          a.rig.finishSave?.(action==="cover" || action==="low-cover" ? undefined : {x:action==="rebound-left"?-.8:.8,z:.6});
          followAt=Infinity;
        }
        a.rig.update(dt, dt, {
          x: a.x,
          z: a.z,
          vx: skating
            ? view === "goalie"
              ? 2.5 * Math.sin(elapsed * 2)
              : (pursuit ? 7 : 4) * Math.sin(a.yaw)
            : 0,
          vz: skating
            ? view === "goalie"
              ? 0
              : (pursuit ? 7 : 4) * Math.cos(a.yaw)
            : 0,
          puckX: view === "faceoff" ? 0 : 0.5,
          puckZ: view === "faceoff" ? 0 : pursuit ? 10 : 2,
          hasPuck: action === "skate",
          face: a.yaw,
        });
      }
      const shooter=actors[0],age=elapsed-launchedAt;
      practicePuck.visible=(action==="wrist" || action==="skate") && (view==="front" || view==="side");
      if(practicePuck.visible && shooter){
        if(!Number.isFinite(age) || age<WRIST_RELEASE){
          if(shooter.rig.puckContact?.(contact))practicePuck.position.set(contact.x,.018,contact.z);
        }else{
          const flight=age-WRIST_RELEASE;
          if(flight>.22)practicePuck.visible=false;
          else practicePuck.position.set(contact.x+22*Math.sin(shooter.yaw+.18)*flight,.016+1.6*flight,contact.z+22*Math.cos(shooter.yaw+.18)*flight);
        }
      }
      if (elapsed >= nextAction) nextAction = elapsed + (action==="wrist"?1.65:2.5);
    };
    changeMotion.current=(value)=>{
      action=value;
      pursuit=action==="pursuit";skating=pursuit || action==="skate";
      follow=view==="goalie" && ["cover","low-cover","rebound-left","rebound-right"].includes(action);
      if(view==="front" || view==="side"){
        actors[0].x=action==="pose"?-.55:0;
        actors[0].rig.place(actors[0].x,actors[0].z,actors[0].yaw);
        actors[1].rig.setVisible(action==="pose");
      }
      launchedAt=-Infinity;elapsed=0;nextAction=.18;followAt=Infinity;
    };
    const still = options.has("sample");
    if (still) {
      const steps = Math.min(
        240,
        Math.max(0, Math.round(Number(options.get("sample")) * 60)),
      );
      const sample=()=>{if(!closed)for(let i=0;i<steps;i++)advance(1/60)};
      if(factory instanceof MatchNightFactory)void factory.whenLoaded().then(sample);
      else sample();
    }
    let framedPortrait=false;
    const tick = (now: number) => {
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
      const wallDt = (now - last) / 1000;
      last = now;
      advance(still ? 0 : dt);
      if(view==="portrait" && !framedPortrait){
        const root=actors[0].rig.root;
        root.updateMatrixWorld(true);
        root.traverse(node=>{
          if(!(node instanceof THREE.SkinnedMesh) || Array.isArray(node.material) || !node.material.name.endsWith("Cornea")) return;
          const eye=node.localToWorld(node.getVertexPosition(0,new THREE.Vector3()));
          controls.target.copy(eye);
          camera.position.copy(eye).add(new THREE.Vector3(.08,.04,.88));
          framedPortrait=true;
        });
      }
      controls.update();
      renderer.render(scene, camera);
      frames++;
      fpsT += wallDt;
      if (fpsT > 1) {
        (window as unknown as { __fps: number }).__fps = frames / fpsT;
        if (meter.current && studyReady && !studyError)
          meter.current.textContent =
            Math.round(frames / fpsT) +
            " FPS · " +
            renderer.info.render.triangles.toLocaleString() +
            " triangles · " +
            renderer.info.render.calls +
            " draws";
        frames = 0;
        fpsT = 0;
      }
      (window as unknown as { __ready: boolean }).__ready = studyReady;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      changeMotion.current=null;
      closed = true;
      if (study) disposeStudy(study);
      cancelAnimationFrame(frame);
      observer.disconnect();
      actors.forEach((a) => a.rig.dispose());
      factory.dispose();
      controls.dispose();
      practicePuck.geometry.dispose();practicePuck.material.dispose();
      ice.geometry.dispose();
      ice.material.dispose();
      key.shadow.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);
  return (
    <main className="model-studio">
      <header>
        <strong>ModelLab</strong>
        <output ref={meter} aria-label="Render statistics" />
      </header>
      <div className="model-stage" ref={host} />
      <aside aria-label="Model studio">
        {select("view", "Camera", {
          front: "Front",
          portrait: "Player portrait",
          side: "Profile",
          back: "Jersey",
          goalie: "Goaltender",
          coach: "Head coach",
          faceoff: "Faceoff",
          celebrate: "Celebration",
          lineup: "Line-up",
          skater27: "Skater 27 В· Blender",
        })}
        {params.get("view") !== "skater27" && (
          <>
            {select(
              "club",
              "Club",
              Object.fromEntries(
                clubs.map(([id, city, name]) => [id, city + " " + name]),
              ),
            )}
            {cameraView!=="coach" && select("player","Player",
              Object.fromEntries(eligible.map(p=>[p.id,p.firstName+" "+p.lastName])))}
            {select("kit", "Uniform", { home: "Home", away: "Away" })}
            {select("build", "Appearance", {
              roster: "Roster",
              lean: "Lean",
              average: "Average",
              heavy: "Heavy",
            })}
            {select(
              "motion",
              "Movement",
              params.get("view")==="coach" ? {pose:"At the bench","line-call":"Call the line"} as Record<string,string> : params.get("view") === "goalie"
                ? ({
                    pose: "Set",
                    skate: "Shuffle",
                    save: "Save",
                    cover: "Cradle a high catch",
                    "low-cover": "Cover a low puck",
                    "rebound-left": "Rebound left",
                    "rebound-right": "Rebound right",
                    conceded: "Recovery",
                  } as Record<string, string>)
                : {
                    pose: "Stance",
                    skate: "Stride",
                    pursuit: "Off-puck sprint",
                    wrist: "Wrist shot",
                    snap: "Snap shot",
                    slap: "Slap shot",
                    block: "Block",
                    pass: "Pass",
                    receive: "Receive",
                    deke: "Deke",
                    check: "Check",
                  },
            )}
            {select("rig", "Model", { skinned: "Skinned", classic: "Classic" })}
            {select("lod", "Detail", {
              auto: "Auto",
              "0": "Close",
              "1": "Broadcast",
              "2": "Distant",
            })}
          </>
        )}
      </aside>
    </main>
  );
}
