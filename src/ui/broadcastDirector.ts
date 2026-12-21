import {clearGoalView,goalLens} from "./goalGlide";
import {blendAction} from "../engine/bladeAction";
import * as THREE from "three";
import { BENCH,RINK } from "../engine/rink";
import type { SkaterBody, SpatialFrame, SpatialStoppage } from "../engine/spatialMatch";
import type { CameraMode } from "./cameraModes";

/**
 * Broadcast camera work for the 3D match (presentation only):
 *  - critically damped springs for every camera, so "follow" and "close-up"
 *    never shake, whatever the puck does;
 *  - an automatic director for the broadcast mode with TV-style hard cuts
 *    (main side camera, low behind the net, over the net, bench), each shot
 *    held long enough to read;
 *  - goal replays from recorded frames, two angles picked by the kind of
 *    goal, slowed down with depth of field;
 *  - cut-scenes: arena fly-over before the opening faceoff, puck close-up
 *    on the faceoff dot, steadicam on the goal celebration.
 */

/** Unity-style SmoothDamp: critically damped, no overshoot, speed-capped. */
export class Damped {
  v = new THREE.Vector3();
  constructor(public value = new THREE.Vector3()) {}
  step(target: THREE.Vector3, smoothTime: number, dt: number, maxSpeed = 60) {
    const omega = 2 / Math.max(0.0001, smoothTime);
    const x = omega * dt;
    const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const change = _c.subVectors(this.value, target);
    const maxChange = maxSpeed * smoothTime;
    if (change.length() > maxChange) change.setLength(maxChange);
    const to = _t.subVectors(this.value, change);
    const temp = _tmp.copy(this.v).addScaledVector(change, omega).multiplyScalar(dt);
    this.v.addScaledVector(temp, -omega).multiplyScalar(exp);
    const out = _o.copy(change).add(temp).multiplyScalar(exp).add(to);
    // Prevent overshoot.
    if (_a.subVectors(target, this.value).dot(_b.subVectors(out, target)) > 0) {
      out.copy(target);
      this.v.set(0, 0, 0);
    }
    this.value.copy(out);
    return this.value;
  }
  snap(v: THREE.Vector3) {
    this.value.copy(v);
    this.v.set(0, 0, 0);
  }
}
const _c = new THREE.Vector3(), _t = new THREE.Vector3(), _tmp = new THREE.Vector3(), _o = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();

export type Shot = "main" | "low-net" | "over-net" | "bench" | "faceoff" | "celebrate" | "referee" | "intro" | "replay-side" | "replay-net" | "replay-high";

interface Snapshot {
  passTarget?:string;
  duel?:SpatialFrame["duel"];
  contest?:SpatialFrame["contest"];
  pokePlay?:SpatialFrame["pokePlay"];
  passPlay?:SpatialFrame["passPlay"];
  strike?:SpatialFrame["strike"];
  tipPlay?:SpatialFrame["tipPlay"];
  bodies: SkaterBody[];
  puck: { x: number; y: number; z: number; spin?:number };
  carrierId?: string;
  cues: SpatialFrame["cues"];
  at: number;
  save: boolean;
}

export interface CameraOut {
  pos: THREE.Vector3;
  look: THREE.Vector3;
  fov: number;
  /** Depth of field on, with this focus distance. */
  dof?: number;
  /** Hard cut: no smoothing this frame. */
  cut: boolean;
  shot: Shot;
}

export class BroadcastDirector {
  private pos = new Damped();
  private look = new Damped();
  private focus = new Damped();
  private shot: Shot = "intro";
  private shotSince = 0;
  private drawCloseUntil = 0;
  private clock = 0;
  private lastMode?: CameraMode;
  private history: Snapshot[] = [];
  private lastTick = -1;
  private seenRecordedCue=0;
  private lastSaveAt = -10;
  private replay?: { frames: Snapshot[]; angles: Shot[]; start:number;phase:SpatialStoppage["phase"]; t: number; length: number; release: {x:number; z:number}; scorer?: string };
  private replayed?: SpatialStoppage;
  private recordedStop?: SpatialStoppage;
  private introLeft = 5.5;
  private zoneTime = 0;

  /** True while a replay is on screen (the renderer shows recorded frames). */
  get replaying() {
    return !!this.replay;
  }

  get replayAngle(){ return this.replay ? Math.floor(this.replay.t/(this.replay.length/this.replay.angles.length)) : -1; }
  /** Called with every new simulation frame. */
  record(frame: SpatialFrame, now: number) {
    if (frame.tick === this.lastTick || this.replay) return;
    this.lastTick = frame.tick;
    if (frame.cues.some((c) => c.kind === "save")) this.lastSaveAt = now;
    if (frame.stoppage && this.recordedStop===frame.stoppage) return;
    if (frame.stoppage && !["goal","penalty"].includes(frame.stoppage.kind) && !frame.stoppage.review) return;
    this.recordedStop=frame.stoppage;
    this.history.push({
      bodies: frame.bodies.map((b) => ({ ...b })),
      puck: { ...frame.puck },
      carrierId: frame.carrierId,
      cues:frame.cues.filter(c=>c.seq>this.seenRecordedCue).map(c=>({...c})),
      passTarget:frame.passTarget,
      duel:frame.duel,contest:frame.contest,pokePlay:frame.pokePlay,
      passPlay:frame.passPlay??frame.chipPlay,strike:frame.strike,tipPlay:frame.tipPlay,
      at: now,
      save: now - this.lastSaveAt < 2.2,
    });
    this.seenRecordedCue=frame.cues.at(-1)?.seq??this.seenRecordedCue;
    while (this.history.length && now - this.history[0].at > 9) this.history.shift();
  }

  /** Frame to draw: recorded during a replay, otherwise the live one. */
  frameFor(live: SpatialFrame | undefined, dt: number, playback = 1): SpatialFrame | undefined {
    const r = this.replay;
    if (!r || !live) return live;
    if (live.stoppage?.phase === r.phase) {
      const published = Math.max(0, live.stoppage.t - r.start);
      // Advance between simulation publications; catch up immediately after a seek.
      r.t = Math.min(published, Math.max(r.t, published - .1 * playback) + dt * playback);
    } else {
      r.t += dt * playback;
    }
    const per = r.length / r.angles.length;
    const angle=Math.min(r.angles.length-1,Math.floor(r.t/per));
    const local=Math.min(1,(r.t-angle*per)/per);
    // Slow motion over the last seconds before the goal.
    const span = r.frames.length - 1;
    const time = r.frames[0].at + local * (r.frames[span].at - r.frames[0].at);
    let i = 0;
    while (i < span && r.frames[i + 1].at <= time) i++;
    const interval = i < span ? r.frames[i + 1].at - r.frames[i].at : 0;
    const k = interval > 0 ? (time - r.frames[i].at) / interval : 0;
    const a = r.frames[i], b = r.frames[Math.min(span, i + 1)];
    const bodies = a.bodies.map((x) => {
      const y = b.bodies.find((q) => q.id === x.id) ?? x;
      const aSet=x.shooting,bSet=y.shooting;
      const shooting=aSet && bSet && aSet.kind===bSet.kind && aSet.age<=bSet.age
        ? {...aSet,yaw:aSet.yaw+(bSet.yaw-aSet.yaw)*k,age:aSet.age+(bSet.age-aSet.age)*k}
        : aSet;
      return { ...x, shooting, x: x.x + (y.x - x.x) * k, z: x.z + (y.z - x.z) * k, vx: (x.vx + (y.vx - x.vx) * k) * .5, vz: (x.vz + (y.vz - x.vz) * k) * .5 };
    });
    return {
      ...live,
      bodies,
      puck: { x: a.puck.x + (b.puck.x - a.puck.x) * k, y:a.puck.y+(b.puck.y-a.puck.y)*k, z: a.puck.z + (b.puck.z - a.puck.z) * k,spin:(a.puck.spin??0)*(1-k)+(b.puck.spin??0)*k },
      carrierId: a.carrierId,windupAge:undefined,stickPlay:undefined,
      duel:a.duel,contest:a.contest,passTarget:a.passTarget,chipPlay:undefined,
      pokePlay:b.pokePlay ? {...b.pokePlay,blade:{
        x:b.pokePlay.from.x+(b.pokePlay.blade.x-b.pokePlay.from.x)*k,
        z:b.pokePlay.from.z+(b.pokePlay.blade.z-b.pokePlay.from.z)*k
      }} : undefined,
      strike:blendAction(a.strike,b.strike,k),tipPlay:blendAction(a.tipPlay,b.tipPlay,k),
      passPlay:b.passPlay && a.passPlay?.id===b.passPlay.id
        ? {...b.passPlay,age:a.passPlay.age+(b.passPlay.age-a.passPlay.age)*k} : a.passPlay,
      cues:r.frames.slice(0,i+1).flatMap(frame=>frame.cues),
      stoppage: undefined,
      tick: live.tick * 1000 + Math.floor(r.t * 30),
    };
  }

  /** Starts a replay of the goal that caused this stoppage (once per goal). */
  private maybeReplay(s: SpatialStoppage, now: number) {

    if (this.replayed===s || (s.phase==="review" && s.t<1.4)) return;
    this.replayed=s;
    const frames = s.replay?.length ? s.replay : this.history.filter((h) => now - h.at < 5.5).slice(-26);
    if (frames.length < 2) return;
    const rebound = frames.slice(-12).some((f) => f.save);
    // Rebound goals are best seen from behind the net; shots from the side
    // first, then from above the goal.
    const angles: Shot[] = s.kind==="penalty" ? ["replay-side"] : rebound ? ["replay-net", "replay-side"] : ["replay-side", "replay-high"];
    // Anchor the shot to the release, even after the scorer has skated past the net.
    const releaseFrame = frames.slice().reverse().find(f=>f.cues.some(c=>c.kind==="shot" && c.id===s.actor))
      ?? frames.slice().reverse().find(f=>f.cues.some(c=>c.kind==="shot")) ?? frames[0];
    const shooter = releaseFrame.cues.find(c=>c.kind==="shot")?.id ?? s.actor;
    const release = releaseFrame.bodies.find(b=>b.id===shooter) ?? releaseFrame.puck;
    this.replay = { frames, angles, release, start:s.phase==="review"?1.4:0,phase:s.phase,t: 0, length: s.kind==="penalty" ? 2.6 : 4.5, scorer: s.actor };
  }

  update(dt: number, mode: CameraMode, frame: SpatialFrame | undefined, puck: THREE.Vector3, now: number, find: (id: string) => { x: number; z: number } | undefined, aspect = 16/9): CameraOut {
    this.clock += dt;
    const s = frame?.stoppage;
    // A user-selected lens is a hard cut. A spring cannot advance at
    // dt=0, so waiting for it to catch up leaves the old view on pause.
    let cut = this.lastMode !== mode;
    this.lastMode = mode;
    if (s && (s.phase === "review" || (s.kind === "goal" && s.phase === "celebrate") || (s.kind==="penalty" && !s.fight && s.phase==="whistle")) && mode === "broadcast") this.maybeReplay(s, now);
    if (this.replay && (this.replay.t >= this.replay.length || !s || s.phase === "drop" || (s.review && (s.phase !== "review" || s.t >= 5.6)))) this.replay = undefined;
    const want = new THREE.Vector3(), lookAt = new THREE.Vector3();
    let fov = 42, dof: number | undefined, smooth = 0.45, lookSmooth = 0.3;
    const px = THREE.MathUtils.clamp(puck.x, -27, 27), pz = THREE.MathUtils.clamp(puck.z, -11, 11);
    let shot: Shot = "main";

    if (this.replay) {
      const per = this.replay.length / this.replay.angles.length;
      shot = this.replay.angles[Math.min(this.replay.angles.length - 1, Math.floor(this.replay.t / per))];
      const net = Math.sign(this.replay.frames.at(-1)!.puck.x || 1) * 26;
      if (shot === "replay-net") {
        want.set(net + Math.sign(net) * 4.2, 1.6, 0.6);
        lookAt.set(px, 0.6, pz);
        fov = 38;
      } else if (shot === "replay-high") {
        want.set(net + Math.sign(net) * 1.5, 7.5, 0.1);
        lookAt.set(net - Math.sign(net) * 6, 0, pz * 0.5);
        fov = 44;
      } else {
        // The side camera holds the release, the goal mouth and the moving puck.
        // Pull back enough for the nearer player, who appears larger in perspective.
        const release = this.replay.release;
        const left = Math.min(release.x, px, net) - 1.4;
        const right = Math.max(release.x, px, net) + 1.4;
        const centreX = (left + right) * .5;
        const nearZ = Math.max(release.z, pz, 1.1), farZ = Math.min(release.z, pz, -1.1);
        const middleZ = (nearZ + farZ) * .5;
        fov = 41;
        const span = (right - left) * .5;
        const setback = Math.max(8, span / (Math.tan(fov * Math.PI / 360) * Math.max(.35, aspect)) + 2.2);
        want.set(centreX, 3.2 + setback * .21, nearZ + setback);
        lookAt.set(centreX, .7, middleZ);
      }
      dof = want.distanceTo(lookAt);
      smooth = 0.35;
    } else if(s?.kind==="penalty" && !s.fight && s.phase==="whistle" && mode==="broadcast") {
      shot="referee";cut ||= this.lastShot!=="referee"; const ref=find("official-1");
      const x=ref?.x??0,z=ref?.z??0;want.set(x+.65,1.65,z+3.8);lookAt.set(x,1.12,z);fov=35;smooth=.20;
    } else if (s?.phase === "review" && mode === "broadcast") {
      if (s.t<1.5) {
        shot="bench";
        const coachX=(s.review==="confirmed" ? 1-s.side : s.side)===0 ? -8.5 : 8.5;
        want.set(coachX+2.6,2.5,-10.8);lookAt.set(coachX-1.2,1.7,-15.9);fov=38;
      } else {
        shot="over-net";
        const x=Math.sign(puck.x || 1)*26;
        want.set(x-1.4*Math.sign(x),7.8,.2);lookAt.set(x,0,0);fov=46;
      }
      smooth=.18;
    } else if (this.introLeft > 0 && frame && frame.tick < 5 && mode === "broadcast") {
      // Fly-over before the opening faceoff.
      this.introLeft -= dt;
      const a = (1 - this.introLeft / 5.5) * 1.6 - 0.8;
      want.set(Math.sin(a) * 30, 9 + this.introLeft, Math.cos(a) * 24);
      lookAt.set(0, 0.5, 0);
      shot = "intro";
      dof = want.length();
      smooth = 0.8;
    } else if (mode === "venue") {
      // The press-box line of sight includes the rig, both nets and the
      // lower bowl. Keep this camera outside the overhead replay route.
      const glide=Math.sin(.115*this.clock);
      want.set(33+6*glide,18.05,29-5*glide);
      lookAt.set(0,7,0);
      fov=THREE.MathUtils.clamp(57*1.65/aspect,53,92);
    } else if (mode === "stands") {
      // Seated along the blue line, panning with the play.
      want.set(-10.4,4.66,20.72);
      lookAt.set(px*.72,1.9,pz*.35);
      fov=THREE.MathUtils.clamp(61*1.6/aspect,48,87);
      lookSmooth=.52;
    } else if (mode === "overhead") {
      // Keep both end boards and the benches visible in a narrow viewport.
      // Widen the lens instead of moving beyond the renderer's far plane.
      const halfHeight = Math.max(RINK.boardsZ + 6.5, (RINK.boardsX + 2.4) / Math.max(.15, aspect));
      fov = 2 * THREE.MathUtils.radToDeg(Math.atan(halfHeight / 62));
      want.set(0, 62, 0.1);
      lookAt.set(0, 0, 0);
      shot = "main";
      smooth = 0.6;
    } else if (mode === "follow") {
      want.set(px * 0.45, 22, pz * 0.25 + 26);
      lookAt.set(px * 0.85, 0, pz * 0.6);
      smooth = 0.75;
      lookSmooth = 0.55;
    } else if (mode === "close") {
      const carrier = frame?.carrierId ? find(frame.carrierId) : undefined;
      const fx = carrier?.x ?? px, fz = carrier?.z ?? pz;
      want.set(fx * 0.92, 6.2, fz * 0.5 + 10.5);
      lookAt.set(fx, 0.9, fz);
      fov = 38;
      smooth = 0.85;
      lookSmooth = 0.6;
    } else {
      // Broadcast: automatic director.
      let next: Shot = "main";
      if (s && (s.phase === "lineup" || s.phase === "drop")){
        next="faceoff";
        this.drawCloseUntil=this.clock+.52;
      } else if(!s && this.shot==="faceoff" && this.clock<this.drawCloseUntil) next="faceoff";
      else if (s?.kind === "goal" && s.phase === "celebrate"){
        // Stay with the scorer until he reaches the row of gloves.
        const arrival=find(s.actor);
        next=s.t>3.65 && arrival && arrival.z<-10.15 &&
          Math.abs(arrival.x-BENCH.centerX[s.side])<6.45 ? "bench" : "celebrate";
      }
      else if (s && (s.kind === "penalty" || s.kind === "icing") && s.phase === "whistle") next = "bench";
      else if (s?.kind === "save") next = "over-net";
      else {
        const deep = Math.abs(px)>22 && Math.abs(pz)>7 && !frame?.passTarget;
        this.zoneTime = deep ? this.zoneTime + dt : 0;
        next = this.zoneTime > 4.8 ? "low-net" : "main";
      }
      // Hold every shot long enough to read (stoppage shots cut at once).
      const held = this.clock - this.shotSince;
      if (next !== this.shot && (held > 2.6 || s || this.shot === "bench" || this.shot === "faceoff" || this.shot === "celebrate")) {
        this.shot = next;
        this.shotSince = this.clock;
        cut = true;
      }
      shot = this.shot;
      const side = Math.sign(px || 1);
      if (shot === "low-net") {
        want.set(side * 31.5, 2.4, -pz * 0.25);
        lookAt.set(px * 0.9, 0.5, pz * 0.8);
        fov = 46;
        smooth = 0.55;
      } else if (shot === "over-net") {
        const goalie=s?.kind==="save" ? find(s.actor) : undefined;
        const goalSide=Math.sign(goalie?.x || s?.dot.x || px || 1);
        const netX=goalSide*26;
        // From the circle, include the crossbar, both posts and the rebound lane.
        want.set(netX-goalSide*8, 6.8, 10.5);
        lookAt.set((goalie?.x ?? netX)-goalSide*1.35, .8, (goalie?.z ?? 0)*.45);
        fov = 45;
      } else if (shot === "bench") {
        // A rink-side lens shows the actual team behind the change.
        // On icing stay with the exhausted unit. Never cut to the
        // benches while the puck is live.
        const team=s?.side??0, centre=BENCH.centerX[team];
        const player=s?.phase==="celebrate"?find(s.actor):undefined;
        const x=player?THREE.MathUtils.clamp(player.x,centre-5,centre+5):centre;
        const side=team===0?1:-1;
        const radius=5.1+Math.max(0,1.58/aspect-1)*3.1;
        want.set(x+side*radius*.56,2.38,-13.7+radius);
        lookAt.set(x,1.51,player?-13.19:-15.25);
        fov=player?38:29;
        dof=want.distanceTo(lookAt);
        smooth=.43;lookSmooth=.29;
      } else if (shot === "faceoff" && frame) {
        // Cut-scene: low close-up of the puck on the dot.
        const dot=s?.dot ?? frame.dot;
        want.set(dot.x+.65,2.12,dot.z+2.95);
        lookAt.set(dot.x,.84,dot.z);
        fov=42;
        dof = want.distanceTo(lookAt);
        smooth = 0.5;
      } else if (shot === "celebrate" && s) {
        const scorer = find(s.actor);
        const fx = scorer?.x ?? px, fz = scorer?.z ?? pz;
        // Steadicam: chest height, gentle handheld drift.
        const drift = Math.sin(this.clock * 0.7) * 0.25;
        const room=goalLens(s.variant,s.t,s.reaction);
        want.set(fx - (Math.sign(fx)||1)*(3.2 + drift + .73*room), 1.7 + Math.sin(this.clock * 1.1) * 0.06 + .49*room, fz + 4.3 + .95*room);
        lookAt.set(fx, 1.2+.65*room, fz);
        clearGoalView(want,lookAt);
        fov = 36+4*room;
        dof = want.distanceTo(lookAt);
        smooth = 0.55;
        lookSmooth = 0.35;
      } else {
        const owner=frame?.bodies.find(b=>b.id===frame.carrierId);
        const receiver=frame?.bodies.find(b=>b.id===frame.passTarget);
        const leadX=receiver ? THREE.MathUtils.clamp((receiver.x-px)*.32,-3.4,3.4)
          : THREE.MathUtils.clamp((owner?.vx??0)*.46,-3,3);
        const zone=THREE.MathUtils.smoothstep(Math.abs(px),11,24);
        const rush=THREE.MathUtils.smoothstep(Math.abs(owner?.vx??0),3.5,7)*(1-zone);
        // Frame the other end of a pass as it leaves the blade, including
        // cross-ice passes where looking only ahead along x hides the receiver.
        const passWidth = receiver ? Math.abs(receiver.z - pz) : 0;
        const passLength = receiver ? Math.hypot(receiver.x - px, receiver.z - pz) : 0;
        const openUp = THREE.MathUtils.smoothstep(passLength, 5, 18);
        const focusZ = receiver ? pz + (receiver.z - pz) * .46 : pz;
        const finish=side*24;
        const focusX=THREE.MathUtils.clamp(px+leadX+zone*(finish-px)*.19,-24.5,24.5);
        want.set(focusX*.65,13.6+1.9*(1-zone)+rush+openUp*2.1,28.3+1.8*rush+openUp*1.6);
        lookAt.set(focusX*.97,.40,focusZ*(.46-.17*zone));
        fov=43.5-zone*3+3*rush+openUp*(2+Math.min(passWidth,16)*.12);
        smooth = 0.7;
        lookSmooth = 0.45;
      }
    }
    if (shot !== this.lastShot && (shot.startsWith("replay") || this.lastShot.startsWith("replay") || shot === "intro" || this.lastShot === "intro")) cut = true;
    this.lastShot = shot;
    if (cut) {
      this.pos.snap(want);
      this.look.snap(lookAt);
    } else {
      this.pos.step(want, smooth, dt, 40);
      this.look.step(lookAt, lookSmooth, dt, 40);
    }
    if (dof !== undefined) {
      if (cut) this.focus.snap(_f.set(dof, 0, 0));
      else this.focus.step(_f.set(dof, 0, 0), 0.3, dt);
    }
    return { pos: this.pos.value, look: this.look.value, fov, dof: dof !== undefined ? this.focus.value.x : undefined, cut, shot };
  }
  private lastShot: Shot = "intro";
}
const _f = new THREE.Vector3();
