import {StickWear,type BrokenShaft} from "./stickWear";
import {CELEBRATION_LENGTH, LINE_START, FIGHT_LENGTH, fightSchedule, fightAxis, fightBeat, ramp, type Fight} from "./afterWhistle";
import { syncGoalieRoles } from "./ratings";
import {CentreGuard} from "./centreGuard";
import {openThird,relayWindow,type Rotation,PowerUnit,rushFeed,chaseDump,type Pursuit} from "./unitPlay";
import { RULES } from "./rules";
import { MAJOR_SECONDS, minorRisk, checkCommitment, lateHoldRisk } from "./discipline";
import { gameGoalieLoad, finishGoalieShift } from "./creaseRotation";
import { creationSkill, lastAssists } from "./playmaking";
import {overtimeRules,resolveShootout,shootoutRounds} from "./shootout";
import {EntryLog} from "./entryReport";
import { PossessionChange, firstLook } from "./counterPlay";
import {patternPass,transitionRoutes,breakoutSupport,defendEntry,extraAttacker,outletValue,softChip} from "./transition";
import {compileStations, emptyOrders, shapeSupport, type BenchOrders} from "./benchShape";
import {openingReview} from "./gamePlan";
import {WRIST_LOAD, WRIST_RELEASE} from "./wristShot";
import {challengeDepth,creaseAngle,reboundSet,screenSide,seamRead,shotSet} from "./creaseRead";
import {routeExchange,returnLane,startExchange,wallOffer,type PointExchange} from "./pointExchange";
import {gameStatePressure,lateSystem} from "./closingPlan";
import { routePreference, skatingLoad } from "./systemFit";
import {RushSupport,SupportRoutes,rotatePoints,neutralTrap} from "./supportRoutes";
import {joinContest,reachIn,contestPressure,pryRim,type PuckContest} from "./puckContest";
import {readLowPlay} from "./lowRotation";
import {wallRead,steerWall,type WallRead} from "./wallRead";
import {OutletSupport} from "./outletSupport";
import {looseRoute,readRace,nextTouch,chaseCrease,reachCrease,inScramble,type CreaseReach} from "./puckRace";
import {readGoalLine} from "./goalLineRead";
import {delivery,readSeam} from "./passRead";
import { backDoor, bladeMiss, boxRead, insideRelay, lateralRecovery, powerFinish, findPivot, findRelay, findSetup, findTriangle, finishAim, finishRoute, uncoveredLane } from "./combination";
import {SlotCoverage,deflectionLane,timeScreen,type NetFrontRead,type SlotRead} from "./slotCoverage";
import {EntryLane,cleanPointShot,inLowSlot} from "./scoringLane";
import {releaseScreen,wallEscape} from "./netFront";
import { fallingNetContact, groundRecovery, insideNet } from "./goalGeometry";
import { lineStyle, type Forecheck, type ShiftReport, type LineStyle, type ScoutFrame } from "./coaching";
import {stickSide} from "./handedness";
import measurements from "../assets/match-night/player-measurements.json";
import {type ShootingEdge,carryBearing,prepareEdge,releaseReady,shiftEdge,shootingPocket} from "./shootingEdge";
import {type BladeAction,runOn,shotLoad,unitAxis} from "./bladeAction";
import {probeStick,pokeContact,type PokePlay} from "./stickCheck";
import {BladeCarry,type StickPlay} from "./bladeCarry";
import { surfaceImpulse, deflectShot, tipVelocity, behindKeeper, guardPost, goalieContact, padRebound, receptionContact, bounceAtBoards, GRAVITY, ICE_DRAG, PUCK_ICE_Y, stepPuck } from "./puckPhysics";
import {prepareBlock,advanceBlock,blockReach,type LaneBlock} from "./shotBlock";
import {shotContacts} from "./shotLane";
import {relievePostPressure,crossbarContact,GOAL_HEIGHT,closestOnPath, clearSkaterNet, netContact, skaterNetRoute, PUCK_RADIUS, GOAL_HALF_WIDTH, POST_RADIUS} from "./goalGeometry";
import {
  lineWithDoubleShift,
  resolveIceTime,
  shiftLength,
  normalizeShares,
  pickNextUnit,
} from "./iceTime";
import { RNG, clamp } from "./random";
import {GoalReactions,type GoalReaction} from "./goalReaction";
import type { Team, Player, Result, SpecialTeamsSituation } from "./types";
import { ensureSpecialTeams } from "./tactics";
import { snapshotStats, updateMatchPerformance } from "./performance";
import { rateMatch } from "./matchRatings";
import { BENCH, CENTER_DOT, PENALTY_BOX, RINK, boardEdge, insideRink, separateSkaters, type Dot } from "./rink";

import {InsideBattle,type InsideDuel} from "./insideBattle";
import { SkatingDrive } from "./skatingDrive";
import {absorbRail,finishShoulder,hitResponse,pinnedAtWall,shoulderMeet,type ShoulderMeet} from "./shoulderContact";
import { planCover, coverRoute, type CoverRush } from "./coverRush";

export interface SkaterBody {
  missingStick?:boolean;
  /** Propulsion from the ice only, excluding knockback from other bodies. */
  push?: number;
  creaseReach?:CreaseReach;
  shooting?:ShootingEdge;
  brace?:LaneBlock;
  keeperLook?:number;
  massKg?:number;
  id: string;
  side: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  goalie: boolean;
}
/**
 * Presentation-only hints describing what just happened on the ice, so the
 * renderer can play matching animations. They never feed back into the
 * simulation and are produced without touching the seeded random stream.
 */
export interface SpatialCue {
  /** Monotonic sequence number; the renderer plays each cue once. */
  seq: number;
  /** Pose ownership. Replay files recorded before this field contain per-sample cues. */
  tick?: number;
  kind:
    | "pass"
    | "receive"
    | "tip"
    | "stick-break"
    | "windup"
    | "shot"
    | "check"
    | "save"
    | "goal"
    | "faceoff"
    | "penalty"
    | "line-call"
    | "whistle"
    | "block"
    | "hit";
  /** Body performing the action. */
  id: string;
  /** Body receiving the action (pass target, checked player, shooter for a save). */
  target?: string;
  /** Simulation time at which the cue was raised. */
  time: number;
  /** Where the puck was when a shot reached the goal line (save / goal). */
  x?: number;
  z?: number;
  release?: "slap" | "snap" | "wrist" | "backhand";
  /** A direct feed was controlled and shot before the defence could reset. */
  firstTouch?: boolean;
  /** Pseudo shot height 0 (ice) .. 1 (top shelf), for save and goal animations. */
  height?: number;
  screened?: boolean;
  launchVelocity?: {x:number;z:number;y?:number};
  reception?: {vx:number;vz:number;contact:"trap"|"deflection"|"body"};
  reboundDirection?: {x:number;z:number};
  saveOutcome?: "held" | "rebound";
  contact?: "stick" | "body" | "pin";
  impact?: {nx:number;nz:number;load:number};
}
/**
 * A stoppage in play, shown only in presentation mode: the clock is stopped
 * while players celebrate, the whistle goes and both teams line up for the
 * faceoff. It never changes the match; see SpatialMatch `presentation`.
 */
export interface RecordedPlay {
  duel?:InsideDuel;
  contest?:PuckContest;
  pokePlay?:PokePlay;
  passPlay?:SpatialFrame["passPlay"];
  strike?:BladeAction;
  tipPlay?:BladeAction;
  bodies:SkaterBody[]; puck:SpatialFrame["puck"]; carrierId?:string; passTarget?:string; cues:SpatialCue[]; at:number; save:boolean;
}
export interface CoachingFrame extends RecordedPlay {
  tick: number;
  score: number[];
  dot: Dot;
  stoppage?: Omit<SpatialStoppage,"replay">;
  penaltyBox: SpatialFrame["penaltyBox"];
}
export interface TimeoutCall {
  when:"next"|"attack"|"defence";
  line:number;
}
export interface SpatialStoppage {
  coverRush?: CoverRush;
  replay?:RecordedPlay[];
  kind: "goal" | "save" | "penalty" | "icing" | "offside" | "trapped";
  phase: "review" | "celebrate" | "whistle" | "lineup" | "drop";
  infraction?: "holding" | "roughing" | "fighting";
  fight?: Fight;
  review?: "confirmed" | "interference";
  /** Seconds elapsed in the current phase and its length. */
  t: number;
  length: number;
  /** Side that scored, made the save (goalie's side) or took the penalty. */
  side: number;
  /** Scorer, goalie or penalised player. */
  actor: string;
  /** Faceoff dot that play restarts from. */
  dot: Dot;
  gatheringOrder?: string[];
  crossing?:{x:number;y:number;z:number};
  /** Route to the glass or the bench, independent of the gesture. */
  variant: number;
  reaction?: GoalReaction;
}
export interface SpatialFrame {
  brokenShaft?:BrokenShaft;
  // Snapshot of the live assignment, shared by replay and real-time rigs.
  routes?:import("./unitPlay").Routes;
  laneView?:import("./cameraLane").LaneView;
  // Presentation only, reconstructed from the short highlight buffer.
  catchPath?:{x:number;z:number;y:number;ticks:number;goal:boolean};
  redirectPath?:SpatialFrame["catchPath"];
  scorerAngle?:number;
  railContact?:Dot & {t:number};
  /** A post or crossbar changed the flight between release and save. */
  postContact?:boolean;
  duel?:InsideDuel;
  /** Current, on-ice responsibilities. A screen is not itself a contact. */
  slotRead?:NetFrontRead;
  wallRead?:WallRead;
  contest?:PuckContest;
  contactShot?:boolean;
  challenge?:{a:string;b:string;nx:number;nz:number;load:number};
  checkLead?:{hitter:string;receiver:string;nx:number;nz:number;load:number;ticks:number};
  nextOverBoards?: string[];
  passTarget?:string;
  /** A pass cue is a decision, not a release. Signed age is measured at
   * the end of this ice tick. dx/dz are the blade offset at separation. */
  chipPlay?: SpatialFrame["passPlay"];
  passPlay?: {id:string; target:string; age:number; vx:number; vz:number; dx:number; dz:number};
  carrierId?: string;
  pokePlay?:PokePlay;
  stickPlay?:StickPlay;
  /** Elapsed skating time of this carrier's unreleased wrist shot. */
  windupAge?:number;
  strike?:BladeAction;
  tipPlay?:BladeAction;
  receiveLead?:{id:string;dx:number;dz:number;ticks:number};
  /** Defenceman offering the return before the wall pass has been chosen. */
  cutting?:string;
  delayedOffside?: number;
  bodies: SkaterBody[];
  puck: { x: number; y: number; z: number; spin?:number };
  cues: SpatialCue[];
  /** Incremented on every simulation step; lets the renderer detect new frames. */
  tick: number;
  /** Players currently serving penalties (shown in the penalty box). */
  penaltyBox: { id: string; side: number; until: number; coincidental?: boolean }[];
  /** Present while play is stopped in presentation mode. */
  stoppage?: SpatialStoppage;
  /** Faceoff dot of the last faceoff. */
  dot: Dot;
}
export interface SpatialMatchOptions {
  /** Two-leg club ties can draw on the first night. In the return leg
   * only a level aggregate score sends the teams to sudden death. */
  aggregate?:import("./worldRules").AggregateLeg;
  /**
   * Broadcast presentation: after goals, whistles and penalties the clock stops
   * while players celebrate, react and line up for the faceoff. Play then
   * resumes exactly as it would without presentation, so the result, events and
   * statistics are identical; only extra non-clock steps are inserted.
   */
  presentation?: boolean;
  openingDraw?: boolean;
  recordReplay?:boolean;
  /** Regulation clock seconds per second of skating. */
  clockRate?: 1 | 2;
}

export const DRAW_SECONDS=.9;
const STOPPAGE_LENGTH = {
  celebrate: CELEBRATION_LENGTH,
  whistle: { trapped: 1.7, save: 2.7, penalty: 10.8, goal: 0, icing: 1.9, offside: 1.6 },
  lineup: 2.8,
  drop: DRAW_SECONDS,
} as const;

function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

/** Fixed-step, seeded simulation. Rendering never advances the simulation. */
export class SpatialMatch {
  readonly teams: Team[];
  readonly result: Result;
  readonly rng: RNG;
  private readonly reactions:GoalReactions;
  frame: SpatialFrame = {
    bodies: [],
    puck: { x: 0, y: 0.12, z: 0 },
    cues: [],
    tick: 0,
    penaltyBox: [],
    dot: CENTER_DOT,
  };
  private cueSeq = 0;
  time = 0;
  done = false;
  intermission = false;
  pullGoalie = [false, false];
  private autoExtra = [false,false];
  private manualNet = [false,false];
  readonly shifts: ShiftReport[] = [];
  readonly clips = new Map<number, CoachingFrame[]>();
  private leadIn: CoachingFrame[] = [];
  private shift: (ShiftReport | undefined)[] = [];
  private readonly creation = new Map<string,number>();
  private roles: Map<string,"screen"|"pass"|"finish">[][]=[[],[]];
  roleFor(side:number,line:number,id:string){return this.roles[side]?.[line]?.get(id)}
  private styles: LineStyle[][] = [];
  private assignments: Map<string, number>[] = [];
  readonly linePlans = [new Map<number, import("./coaching").AttackPlan>(), new Map<number, import("./coaching").AttackPlan>()];
  readonly counterLines = new Map<number,number>();
  readonly benchOrders = [emptyOrders(), emptyOrders()];
  /** Actual legal entries at even strength, measured at the far edge of the blue line. */
  private readonly entryLog=new EntryLog();
  readonly zoneEntries=this.entryLog.sides;
  readonly shootoutOrders:string[][]=[[],[]];
  readonly overtime:ReturnType<typeof overtimeRules>;
  readonly shootoutRounds:3|5;
  private stations: ReturnType<typeof compileStations>[] = [new Map(),new Map()];
  private manualStations: ReturnType<typeof compileStations>[] = [new Map(),new Map()];
  attackPlan(side:number,line:number) {
    if(line < 0) return "auto";
    return this.linePlans[side].get(line) ?? this.teams[side].tactics.benchOpening?.plan ?? "auto";
  }
  readonly pendingOrders: Map<number, Forecheck>[] = [new Map(), new Map()];
  readonly orders = [new Map<number,{order:Forecheck;at:number}>(),new Map<number,{order:Forecheck;at:number}>()];
  private lastPossession = -1;
  private readonly centreGuard=new CentreGuard();
  private readonly changeOfPlay=new PossessionChange();
  private counterCarrier?:string;
  private actualLine = [-1,-1];
  private currentMatchup?: NonNullable<Result["matchups"]>[number];
  private owner = "";
  private flight?: {
    vx: number;
    vz: number;
    vy?: number;
    spin?: number;
    shooter: string;
    side: number;
    shot: boolean;
    remaining: number;
    /** What the puck is doing: a pass, a dump-in, a clearance or loose. */
    kind?: "pass" | "dump" | "clear" | "loose";
    offer?: Dot;
    fromDefensiveZone?: boolean;
    /** Intended receiver of a pass. */
    target?: string;
    /** Shot distance to the net when released (quality model). */
    distance?: number;
    /** Puck location at the last shot or deflection, before the skater glides on. */
    releasePoint?: Dot;
    setupQuality?: number;
    movement?: number;
    firstTouch?: boolean;
    /** Side that iced the puck if it crosses the far goal line untouched. */
    icingSide?: number;
    height?: number;
    screened?: boolean;
    tipTarget?: string;
    lastDeflector?:string;
    tipped?: boolean;
    beatMarker?: boolean;
    tightCut?: boolean;
    creaseReview?: SpatialStoppage["review"];
  };
  /** A rebound is live until this time: second-chance shots are dangerous. */
  private reboundUntil = -1;
  /** A pass actually received across the crease, before the goalie sets. */
  private receivedFeed?: {receiver:string; at:number; quality:number};
  private quickRelease?:{id:string;until:number;offCut?:boolean;called?:boolean};
  private readonly fightsAt:number[];
  // Coincidental majors exclude the two players from shifts but do not
  // reduce manpower and cannot expire on a power-play goal.
  private majors: SpatialFrame["penaltyBox"] = [];
  private penalties: { id: string; side: number; until: number }[] = [];
  private decision = 0;
  private breakTalks=new Map<number,{id:string;name:string;change:number}[]>();
  private confidence=new Map<string,number>();
  private readonly support=new SupportRoutes();
  private readonly rush=new RushSupport();
  private third?:Rotation;
  private lowPlay?:ReturnType<typeof readLowPlay>;
  private thirdArrival?:{passer:string;runner:string;until:number};
  private thirdPass?:SpatialMatch['flight'];
  private readonly power=new PowerUnit();
  private pursuit?:Pursuit;
  private carryStart?:{id:string;x:number};
  private cycle?:PointExchange;
  private canExchange(s:number) {
    const fixed=this.manualStations[s].get("5v5");
    return !this.penalties.length && !this.pullGoalie.some(Boolean) && (this.time<3600 || !this.overtime.three) &&
      !this.changing[s] && !this.boardContact && !this.regroup && this.frame.delayedOffside===undefined &&
      this.benchOrders[s].points!=="hold" && !(fixed?.size && this.frame.bodies.some(b=>b.side===s && fixed.has(b.id))) &&
      this.attackPlan(s,this.actualLine[s])!=="wide" &&
      this.latePressure(s)>-.18;
  }
  private readonly outlets=[new OutletSupport(),new OutletSupport()];
  private readonly retrievers:(string|undefined)[]=[];
  private readonly slot=new SlotCoverage();
  private readonly entry=new EntryLane();
  roomReaction(side:number){
    return this.breakTalks.get(this.time*2+side);
  }
  addressRoom(side:number,message:"trust"|"push"|"composure"){
    if(!this.intermission || this.done || (side!==0 && side!==1))return [];
    const key=this.time*2+side;
    const existing=this.breakTalks.get(key);
    if(existing)return existing;
    const margin=this.result.goals[side]-this.result.goals[1-side]+(side?-1:1)*(this.aggregate?.lead??0);
    const shotMargin=this.result.shots[side]-this.result.shots[1-side];
    const best=margin>0 ? "composure" : shotMargin < -3 ? "push" : "trust";
    const team=this.teams[side];
    const dressed=new Set([...team.lines.flat(),...team.defense.flat(),team.goalie]);
    const reactions=team.players.filter(p=>dressed.has(p.id) && !p.injury).map(p=>{
      const confidence=p.morale??50;
      const temperament=hash(p.id+"break")+(confidence-50)/160;
      const individual=message==="push" ? temperament-.52 : message==="trust" ? .55-temperament : (p.age-25)/18;
      const change=clamp(Math.round((message===best ? 3 : message==="push" && margin>0 ? -2 : 0)+individual*4),-4,5);
      this.confidence.set(p.id,change);
      return {id:p.id,name:p.name,change};
    });
    this.breakTalks.set(key,reactions);
    return reactions;
  }
  private netCycle?: { id: string; wing: number; crossed: boolean };
  private nextChallenge = 0;
  private boardContact?: { hitter: string; carrier: string; until: number; outlet?:string; lane?:Dot };
  private lastRelease?: { id: string; until: number };
  private battles=new InsideBattle();
  private readonly drives=new Map<string,SkatingDrive>();
  // Ordinary shoulder collisions also consume the next push even when no
  // check event fires (off-puck traffic and simultaneous puck races).
  private readonly onImpact=(a:SkaterBody,b:SkaterBody,closing:number,square:number)=>{
    const force=Math.min(1,(closing-2.2)*.14)*square;
    if(a.push)a.push*=1-force;
    if(b.push)b.push*=1-force;
    const share=(a.massKg??90)/((a.massKg??90)+(b.massKg??90));
    if(!a.goalie)this.drives.get(a.id)!.brace(this.skatingTime,force*(1-share)*1.58);
    if(!b.goalie)this.drives.get(b.id)!.brace(this.skatingTime,force*share*1.58);
  };
  private readonly carry=new BladeCarry();
  private playAnchor?: Dot & {since:number};
  private netBattle?: Dot & {since:number; leads:string[]; helpers:string[] };

  private coverAttempt?:{id:string;since:number};
  private looseAnchor?: Dot & { since: number };
  private carryYaw?:number;
  private wrist?: { shooter:string; at:number; z:number; elevation:number;
    quick?:{kind:"snap"|"slap"|"backhand";target?:string;load:number} };
  private pendingPass?: { offer?: Dot; chip?: boolean; runner?:string; passer: string; target: string; aim: Dot; speed: number; at: number; drawRival?: string };
  private nextShot = [0, 0];
  private readonly players: Map<string, Player>;
  private readonly stickSides: Map<string,number>;
  private forwardUnit = [-1, -1];
  private defenseUnit = [-1, -1];
  private evenSeconds = new Map<string, number>();
  private shiftShares: number[][] = [[],[]];
  private shiftStart = [0, 0];
  private readonly deployment = new Map<string,{start:number;last:number}>();
  private secondsOnShift(id:string){
    const stint=this.deployment.get(id);
    return stint && this.time-stint.last<.01 ? this.time-stint.start : 0;
  }
  private goalieWasPulled = [false, false];
  private rolling: (string[] | undefined)[] = [];
  private changing: (string | undefined)[] = [];
  private puckFlank = 1;
  private regroup?: { side: number; holder: string; wall: number; until: number; outlet: boolean };
  private soloShift = [-1,-1];
  private nextExchange = [0, 0];

  private appeared = new Set<string>();
  private touches: string[] = [];
  private lastExchange=-Infinity;
  private swing=0;
  private readonly lastSkaterTouch:(string|undefined)[]=[];
  private baseline;
  private replayFrames?:RecordedPlay[];
  private scoutFrames: ScoutFrame[]=[];
  private scoutSeconds=-1;
  private bestScoutEvents: number[][]=[[],[]];
  private recordedCue=0;
  private readonly clockRate: 1 | 2;
  private get skatingTime() { return this.time / this.clockRate; }
  private readonly presentation: boolean;
  /** Work deferred to the end of a presentation stoppage. */
  private readonly aggregate?:SpatialMatchOptions["aggregate"];
  private finishAfterWhistle = false;
  private readonly equipment:StickWear;
  constructor(
    home: Team,
    away: Team,
    seed: number,
    readonly playoffs = false,
    options: SpatialMatchOptions = {},
  ) {
    this.equipment=new StickWear(seed^0x316c493c);
    this.aggregate=options.aggregate;
    this.overtime=overtimeRules(playoffs,this.aggregate);
    this.shootoutRounds=shootoutRounds(home,!!this.aggregate?.chl);
    this.clockRate = options.clockRate ?? 1;
    this.presentation = !!options.presentation;
    if(this.presentation && options.recordReplay)this.replayFrames=[];
    this.teams = structuredClone([home, away]);
    this.teams.forEach(syncGoalieRoles);
    for(const team of this.teams)for(const p of team.players)
      this.creation.set(p.id,creationSkill(p));
    this.players = new Map(this.teams.flatMap(t => t.players.map(p => [p.id, p] as const)));
    for(const [id,p] of this.players)this.drives.set(id,new SkatingDrive(p));
    this.stickSides = new Map(Array.from(this.players, ([id,p])=>[id,stickSide(p)]));
    this.rng = new RNG(seed);
    this.fightsAt=fightSchedule(seed);
    this.reactions = new GoalReactions(seed);
    this.baseline = snapshotStats(this.teams);
    this.result = {
      home: home.id,
      away: away.id,
      goals: [0, 0],
      shots: [0, 0],
      xg: [0, 0],
      pp: [0, 0],
      ppo: [0, 0],
      ot: false,
      so: false,
      duration: 0,
      events: [],
    };
    this.result.matchups = [];
    this.result.planReview=this.teams.map((team,side)=>openingReview(team,this.teams[1-side],side===0));
    for(const [side,review] of this.result.planReview.entries()){
      if(review.points)this.benchOrders[side].points=review.points;
      if(review.counter)this.counterLines.set(review.counter.theirs,review.counter.ours);
    }
    this.result.startingUnits = Object.fromEntries(this.teams.flatMap(team=>
      [...team.lines,...team.defense].flatMap((ids,i)=>ids.map(id=>[id,i<team.lines.length?i+1:i-team.lines.length+1]))));
    this.teams.forEach((team, side) => {
      this.indexLines(side, team);
      this.rotate(side);
    });
    this.changeShift();
    if (options.openingDraw && this.presentation) {
      const spots=this.formation(CENTER_DOT);
      for(const b of this.frame.bodies) Object.assign(b,spots.get(b.id),{vx:0,vz:0});
      this.frame.stoppage={kind:"save",phase:"lineup",dot:{...CENTER_DOT},t:0,length:2.2,side:0,actor:"",variant:0};
    } else this.faceoff();
  }
  private indexLines(side: number, team: Team) {
    this.styles[side] = team.lines.map((_,i)=>lineStyle(team,i));
    this.roles[side]=team.lines.map(ids=>{
      const group=ids.map(id=>team.players.find(p=>p.id===id)).filter(p=>!!p);
      const roles=new Map<string,"screen"|"pass"|"finish">();
      if(group.length!==3)return roles;
      let best=-Infinity;
      for(const screen of group)for(const passer of group){
        if(screen===passer)continue;
        const finisher=group.find(p=>p!==screen&&p!==passer)!;
        const a=screen.attributes,b=passer.attributes,c=finisher.attributes;
        const fit=(a.strength+a.offensivePosition)+(b.passing+b.puckControl)+
          32*(this.creation.get(passer.id)??0)+(c.accuracy+c.offensivePosition);
        if(fit>best){best=fit;roles.set(screen.id,"screen");roles.set(passer.id,"pass");roles.set(finisher.id,"finish")}
      }
      return roles;
    });
    this.assignments[side] = new Map(team.lines.flatMap((line,i)=>line.map(id=>[id,i] as const)));
  }
  style(side: number, line: number) { return this.styles[side][line] ?? "balanced"; }
  setLinePlan(side:number,line:number,plan:import("./coaching").AttackPlan){
    if(!this.teams[side]?.lines[line] || this.attackPlan(side,line)===plan)return;
    this.linePlans[side].set(line,plan);
    this.cue("line-call",this.teams[side].id);
  }
  canUseClosingPlan(side:number){
    return this.time>=2400 && this.time<3600 && !this.penalties.length && !this.pullGoalie.some(Boolean) && !this.orders[side].has(this.actualLine[side]);
  }
  private latePressure(side:number){
    if(!this.canUseClosingPlan(side))return 0;
    return gameStatePressure(this.teams[side].tactics,this.time,this.result.goals[side]-this.result.goals[1-side]+(side?-1:1)*(this.aggregate?.lead??0));
  }
  currentForecheck(side:number):Forecheck {
    return this.orders[side].get(this.actualLine[side])?.order ?? lateSystem(this.teams[side].tactics,this.latePressure(side));
  }
  orderLine(side: number, line: number, order: Forecheck) {
    if (!this.teams[side]?.lines[line]) return;
    if(this.actualLine[side]!==line){
      this.pendingOrders[side].set(line,order);
      return;
    }
    // A call to the line already skating must not wait an entire rotation.
    this.pendingOrders[side].delete(line);
    this.orders[side].set(line,{order,at:this.time});
    this.cue("line-call",this.teams[side].id);
  }
  clearLineOrder(side:number,line:number) {
    this.pendingOrders[side]?.delete(line);
    this.orders[side]?.delete(line);
  }
  get canMatchHomeLine() {
    const stop = this.frame.stoppage;
    return stop?.phase === "lineup" && !(stop.kind === "icing" && stop.side === 0) &&
      !this.penalties.length && !this.pullGoalie.some(Boolean) && (this.time < 3600 || !this.overtime.three);
  }
  selectHomeLine(line: number) {
    if (!this.canMatchHomeLine || this.teams[0].lines[line]?.length!==3 || !this.teams[0].lines[line]?.every(id=>!this.player(id).injury)) return false;
    this.forwardUnit[0] = line;
    this.shiftStart[0] = this.time;
    this.refreshDrawUnit(0);
    this.cue("line-call",this.teams[0].id);
    return true;
  }
  private refreshDrawUnit(side:number) {
    const stop=this.frame.stoppage;
    if(stop?.phase!=="lineup" || (stop.kind==="icing" && stop.side===side))return;
    this.changeShift(1-side);
    const formation=this.formation(stop.dot);
    for (const b of this.frame.bodies) {
      const target=formation.get(b.id)!;
      stop.length=Math.max(stop.length,stop.t+Math.hypot(target.x-b.x,target.z-b.z)/6.5+1.2);
    }
  }
  deployedLine(side: number) {
    const votes = [0,0,0,0];
    for (const b of this.frame.bodies) {
      const i = this.assignments[side].get(b.id);
      if (b.side === side && i !== undefined) votes[i]++;
    }
    const majority = Math.max(...votes);
    return majority >= 2 ? votes.indexOf(majority) : -1;
  }
  private trackShift(seconds: number) {
    const even = !this.penalties.length && !this.pullGoalie.some(Boolean) && (this.time < 3600 || !this.overtime.three);
    for (const side of [0,1]) {
      const line = even ? this.deployedLine(side) : -1;
      if (line !== this.actualLine[side]) {
        this.actualLine[side] = line;
        this.shift[side] = undefined;
        if (line >= 0) {
          const order = this.pendingOrders[side].get(line);
          if (order) { this.orders[side].set(line,{order,at:this.time-seconds}); this.pendingOrders[side].delete(line); this.cue("line-call",this.teams[side].id); }
          const shift: ShiftReport = { side,line,start:this.time-seconds,end:this.time,
            plan:this.attackPlan(side,line), opponentLine:this.deployedLine(1-side),
            forecheck:this.orders[side].get(line)?.order ?? lateSystem(this.teams[side].tactics,this.latePressure(side)),
            recoveries:0,exitsAgainst:0,shots:0,against:0,xg:0,events:[] };
          this.shift[side] = shift;
          this.shifts.push(shift);
        }
      }
      if (this.shift[side]) this.shift[side]!.end = this.time;
    }
    const [home,away] = this.actualLine;
    if (home < 0 || away < 0) { this.currentMatchup=undefined; return; }
    if (this.currentMatchup?.home !== home || this.currentMatchup.away !== away) {
      let row = this.result.matchups!.find(r=>r.home===home && r.away===away);
      if (!row) { row={home,away,seconds:0,shots:[0,0],goals:[0,0]}; this.result.matchups!.push(row); }
      this.currentMatchup=row;
    }
    this.currentMatchup.seconds += seconds;
  }

  private player(id: string): Player {
    return this.players.get(id)!;
  }
  private playingMass(id:string){
    const p=this.player(id);
    const bio=(measurements as Record<string,number[]>)[p.externalId??0];
    return bio ? bio[1]*.45359237 : (p.pos==="D"?93:p.pos==="G"?88:86)+(hash(id)-.5)*15;
  }
  private cue(
    kind: SpatialCue["kind"],
    id: string,
    target?: string,
    extra: Pick<SpatialCue, "x" | "z" | "height" | "release" | "contact" | "impact" | "screened" | "firstTouch" | "saveOutcome" | "reboundDirection" | "launchVelocity" | "reception"> = {},
  ) {
    this.frame.cues.push({ seq: ++this.cueSeq, tick:this.frame.tick, kind, id, target, time: this.time, ...extra });
    // Keep only a short window; the renderer consumes cues by sequence number.
    this.frame.cues = this.frame.cues.filter((c) => this.time - c.time <= 3).slice(-24);
  }
  private direction(side: number) {
    return (
      (side === 0 ? 1 : -1) *
      (Math.floor(Math.min(this.time, 3599) / 1200) % 2 ? -1 : 1)
    );
  }
  private counts() {
    const base = this.time >= 3600 && this.overtime.three ? 3 : 5;
    const p = [0, 1].map(
      (s) => this.penalties.filter((p) => p.side === s).length,
    );
    return base === 3
      ? [3 + Math.max(0, p[1] - p[0]), 3 + Math.max(0, p[0] - p[1])]
      : p.map((n) => Math.max(3, 5 - n));
  }
  private plannedUnit(side: number) {
    const team = this.teams[side];
    const counts = this.counts();
    const n = counts[side] + Number(this.pullGoalie[side]);
    const other = counts[1 - side] + Number(this.pullGoalie[1 - side]);
    const situation = `${n}v${other}` as SpecialTeamsSituation;
    const unit = ensureSpecialTeams(team)[situation];
    // Even-strength selections stay fixed until the next safe change.
    const plan = resolveIceTime(team);
    const planned = unit?.players ?? [
      ...lineWithDoubleShift(team, this.forwardUnit[side], plan),
      ...team.defense[this.defenseUnit[side]],
    ];
    const available = team.players.filter(
      (p) =>
        !p.injury &&
        p.pos !== "G" &&
        !this.penalties.some((q) => q.id === p.id) && !this.majors.some(q=>q.id===p.id),
    );
    const ids = [...new Set(planned)].filter((id) => available.some((p) => p.id === id)).slice(0,n);
    // A missing defenceman used to put the first name on the roster into
    // every depleted pair, sometimes for most of a period. Rest the current
    // pair where possible, and spread the extra minutes across healthy Ds.
    if(ids.length<n){
      const current=new Set(this.frame.bodies.filter(b=>b.side===side).map(b=>b.id));
      const workload=(id:string)=>(this.result.iceMinutes?.[id]??0)+(current.has(id)?3:0);
      const active=new Set([...team.lines.filter((_,i)=>plan.forwards[i]>0).flat(),
        ...team.defense.filter((_,i)=>plan.defense[i]>0).flat()]);
      const spares=available.filter(p=>!ids.includes(p.id)).sort((a,b)=>
        Number(active.has(b.id))-Number(active.has(a.id)) || workload(a.id)-workload(b.id));
      const desiredD=planned.slice(0,n).filter(id=>this.players.get(id)?.pos==="D").length;
      while(ids.length<n && spares.length){
        const needD=ids.filter(id=>this.player(id).pos==="D").length<desiredD;
        const next=spares.findIndex(p=>(p.pos==="D")===needD);
        ids.push(spares.splice(Math.max(0,next),1)[0].id);
      }
    }
    // Let a long shift end even for skaters who also head a special unit.
    // Never force an in-play substitution or overrule an icing lock.
    if(this.time>0 && this.time%1200!==0){
      for(let i=0;i<ids.length;i++){
        if(this.secondsOnShift(ids[i])<105)continue;
        const role=this.player(ids[i]).pos;
        const relief=available.filter(p=>!ids.includes(p.id) && this.secondsOnShift(p.id)===0 &&
          (role==="D")===(p.pos==="D") &&
          (team.lines.some((line,j)=>plan.forwards[j]>0&&line.includes(p.id)) ||
            team.defense.some((pair,j)=>plan.defense[j]>0&&pair.includes(p.id))));
        const rank=(p:Player)=>p.ovr+(p.pos===role?4:0)-(this.result.iceMinutes?.[p.id]??0)*.6;
        const best=relief.sort((a,b)=>rank(b)-rank(a))[0];
        if(best)ids[i]=best.id;
      }
    }
    const goalie =
      team.players.find((p) => p.id === team.goalie && !p.injury) ??
      team.players.find((p) => p.pos === "G" && !p.injury);
    if (!this.pullGoalie[side] && goalie) ids.push(goalie.id);
    return ids;
  }
  private changeShift(lockedSide?: number) {
    const old = new Map(this.frame.bodies.map((b) => [b.id, b]));
    this.frame.nextOverBoards=undefined;
    this.frame.bodies = [];
    this.teams.forEach((_team, side) => {
      if (side === lockedSide) {
        this.frame.bodies.push(...[...old.values()].filter(b => b.side === side));
        return;
      }
      if (this.regroup?.side === side) this.regroup = undefined;
      this.rolling[side] = undefined;
      this.changing[side] = undefined;
      this.goalieWasPulled[side] = this.pullGoalie[side];
      const ids = this.plannedUnit(side);
      ids.forEach((id, slot) => {
        const isGoalie = this.player(id).pos === "G";
        // During a stoppage new skaters step on from their bench gate. These
        // positions are always replaced by the following faceoff formation.
        const fromBench = !!this.frame.stoppage && !isGoalie;
        this.frame.bodies.push(
          old.get(id) ?? {
            id,
            side,
            x: fromBench
              ? BENCH.centerX[side] + ((slot % 3) - 1) * 1.6
              : -this.direction(side) * (isGoalie ? 25 : 6 + slot),
            z: fromBench ? BENCH.doorZ + 0.6 : isGoalie ? 0 : ((slot % 3) - 1) * 5,
            vx: 0,
            vz: 0,
            goalie: isGoalie,
            massKg: this.playingMass(id),
          },
        );
      });
    });
    if (!this.frame.bodies.some((b) => b.id === this.owner)) this.owner = "";
    this.syncPenaltyBox();
  }
  /** Expiry and a coach pulling the goalie change manpower immediately.
   * Retain everyone else on the ice until their own change opportunity. */
  private adjustManpower(returning: {id:string;side:number}[]) {
    const counts = this.counts();
    for (const side of [0, 1]) {
      const ice = this.frame.bodies.filter(b => b.side === side);
      const pulled = this.pullGoalie[side];
      const skaters = ice.filter(b => !b.goalie);
      const needed = counts[side] + Number(pulled);
      if (needed === skaters.length && pulled === this.goalieWasPulled[side]) continue;
      this.goalieWasPulled[side] = pulled;
      this.rolling[side] = undefined;
      const goalie = ice.find(b => b.goalie);
      const remove = new Set<string>();
      if (pulled && goalie) remove.add(goalie.id);
      while (skaters.length > needed) {
        const index = skaters[skaters.length - 1].id === this.owner ? skaters.length - 2 : skaters.length - 1;
        remove.add(skaters.splice(index, 1)[0].id);
      }
      this.frame.bodies = this.frame.bodies.filter(b => !remove.has(b.id));
      const plan = this.plannedUnit(side);
      const returningIds = returning.filter(p => p.side === side).map(p => p.id);
      const candidates = new Set([...returningIds, ...plan]);
      for (const id of candidates) {
        if (this.frame.bodies.some(b => b.id === id)) continue;
        const isGoalie = this.player(id).pos === "G";
        if (isGoalie ? pulled || goalie : skaters.length >= needed) continue;
        const fromBox = returningIds.includes(id);
        const body = {id, side, goalie:isGoalie, massKg:this.playingMass(id), vx:0, vz:0,
          x: fromBox ? PENALTY_BOX.centerX[side] : BENCH.centerX[side],
          z: fromBox ? RINK.halfWidth : BENCH.frontZ};
        this.frame.bodies.push(body);
        if (!isGoalie) skaters.push(body);
      }
    }
  }
  private rotate(side: number) {
    const team = this.teams[side];
    const plan = resolveIceTime(team);
    this.shiftShares[side]=plan.forwards;
    // Live shifts vary in length and a whistle may interrupt a rolling change.
    // Credit the ice actually taken, in units of a standard shift.
    const credit = (line: string[]) => line.reduce((sum, id) =>
      sum + (this.evenSeconds.get(id) ?? 0), 0) / (Math.max(1, line.length) * shiftLength(team));
    // At a whistle a queued exchange may never have reached the gate.
    // Rest the skaters actually out there rather than the intended line.
    const active=this.deployedLine(side);
    const pair=team.defense.findIndex(ids=>ids.length>=2&&ids.every(id=>this.frame.bodies.some(b=>b.id===id)));
    this.forwardUnit[side] = pickNextUnit(normalizeShares(plan.forwards), team.lines.map(credit), active<0?this.forwardUnit[side]:active);
    this.defenseUnit[side] = pickNextUnit(normalizeShares(plan.defense), team.defense.map(credit), pair<0?this.defenseUnit[side]:pair);
    this.shiftStart[side] = this.time;
  }
  private desiredShiftLength(side: number) {
    const team=this.teams[side];
    const shares=this.shiftShares[side];
    const share=shares[this.forwardUnit[side]] ?? 25;
    return shiftLength(team)*clamp(share/25,.60,1.40);
  }
  private matchupAtDraw(dot:Dot) {
    if(this.penalties.length || this.pullGoalie.some(Boolean) || this.time>=3600 && this.overtime.three) return;
    const counter=this.counterLines.get(this.forwardUnit[1]);
    if(counter!==undefined){
      const club=this.teams[0], ids=club.lines[counter];
      if(resolveIceTime(club).forwards[counter]>0 && ids?.length===3 && ids.every(id=>!this.player(id).injury && this.player(id).fatigue<85)){
        if(this.forwardUnit[0]!==counter)this.shiftStart[0]=this.time;
        this.forwardUnit[0]=counter;
        const review=this.result.planReview?.[0];
        if(review?.counter?.ours===counter && review.counter.theirs===this.forwardUnit[1])review.assignments++;
        return;
      }
    }
    const zone=dot.x*this.direction(0);
    const protecting=zone < -RINK.blueLine && this.forwardUnit[1]===0;
    const chasing=zone > RINK.blueLine && this.time>=3000 && this.result.goals[0]<this.result.goals[1];
    if(!protecting && !chasing)return;
    const club=this.teams[0], plan=resolveIceTime(club);
    let best=-Infinity, choice=this.forwardUnit[0];
    club.lines.forEach((ids,index)=>{
      if(!plan.forwards[index] || ids.length!==3)return;
      const players=ids.map(id=>this.player(id));
      if(players.some(p=>p.injury))return;
      const rating=players.reduce((n,p)=>n + (protecting
        ? (p.attributes.defensivePosition+p.attributes.checking)/2
        : (p.attributes.accuracy+p.attributes.passing)/2) - p.fatigue*.35,0)/3;
      // Rest the group that just finished a long shift.
      const score=rating - (index===this.actualLine[0] ? 8 : 0);
      if(score>best){best=score;choice=index;}
    });
    this.forwardUnit[0]=choice;
    this.shiftStart[0]=this.time;
  }
  private readonly timeouts:(TimeoutCall|undefined)[]=[];
  calledTimeout(side:number){
    return this.result.timeouts?.find(t=>t.team===this.teams[side]?.id);
  }
  timeoutPlan(side:number){
    const planned=this.timeouts[side];
    return planned && {...planned};
  }
  planTimeout(side:number,call?:TimeoutCall){
    if(!this.teams[side] || this.done || this.calledTimeout(side) ||
       (call && (!["next","attack","defence"].includes(call.when) || !Number.isInteger(call.line) ||
         !resolveIceTime(this.teams[side]).forwards[call.line])))return false;
    this.timeouts[side]=call && {...call};
    return true;
  }
  /** One 30-second team timeout. Reserve it for the requested 5v5 draw.
   * Recovery applies to both sides, without advancing penalties, TOI or play. */
  private takeTimeout(kind:SpatialStoppage["kind"],dot:Dot){
    if(!this.timeouts[0] && !this.timeouts[1])return;
    if(this.time%1200===0 || kind==="icing" || this.penalties.length ||
       (this.time>=3600 && this.overtime.three) || this.pullGoalie.some(Boolean))return;
    for(const side of [1,0]){
      const call=this.timeouts[side];
      if(!call)continue;
      const progress=dot.x*this.direction(side);
      const zone=progress>RINK.blueLine?"attack":progress< -RINK.blueLine?"defence":"neutral";
      if(call.when!=="next" && call.when!==zone)continue;
      const club=this.teams[side],unit=club.lines[call.line];
      if(!resolveIceTime(club).forwards[call.line] || unit?.length!==3 ||
        !unit.every(id=>this.players.has(id) && !this.player(id).injury)){
        this.timeouts[side]=undefined;
        continue;
      }
      this.timeouts[side]=undefined;
      (this.result.timeouts??=[]).push({team:club.id,time:this.time,line:call.line,zone});
      for(const b of this.frame.bodies)if(!b.goalie){
        const stint=this.deployment.get(b.id);
        if(stint)stint.start=Math.min(this.time,stint.start+30);
        const skater=this.player(b.id);
        skater.fatigue=Math.max(0,skater.fatigue-.005*30);
      }
      this.forwardUnit[side]=call.line;
      this.shiftStart[side]=this.time;
      return side;
    }
  }
  private changeAtWhistle(kind: SpatialStoppage["kind"], offender: number, dot:Dot=CENTER_DOT) {
    const locked = kind === "icing" ? offender : undefined;
    this.teams.forEach((team, side) => {
      if(side!==locked && (this.autoExtra[side] || (team.tactics.emptyNetSeconds && !this.manualNet[side]))){
        const counts=this.counts();
        const pull=!this.aggregate?.first && extraAttacker(team.tactics.emptyNetSeconds,this.time,
          this.result.goals[1-side]-this.result.goals[side]+(side?1:-1)*(this.aggregate?.lead??0),dot.x*this.direction(side),
          counts[side],counts[1-side]);
        this.pullGoalie[side]=this.autoExtra[side]=pull;
      }
      // A manual pull should never leave the crease empty into overtime.
      if(this.time>=3600 && this.pullGoalie[side]){
        this.pullGoalie[side]=this.autoExtra[side]=false;
        this.manualNet[side]=false;
      }
      if (side !== locked && (this.time - this.shiftStart[side] >= this.desiredShiftLength(side) * .6 ||
          this.shift[side] && this.time-this.shift[side]!.start>=this.desiredShiftLength(side)*1.2))
        this.rotate(side);
    });
    // Home last change can answer the visitor's unit after a timeout.
    const caller=this.takeTimeout(kind,dot);
    if(locked!==0 && caller!==0)this.matchupAtDraw(dot);
    this.changeShift(locked);
  }
  /** Bring one replacement over the boards only after the outgoing skater
   * reaches the gate. A turnover suspends further changes until it is safe. */
  private lineChangeRoutes(spots: Map<string, Dot>, owner?: SkaterBody) {
    this.frame.nextOverBoards=undefined;
    for (const side of [0, 1]) {
      const progress = this.frame.puck.x * this.direction(side);
      const d = this.direction(side);
      const rivals = this.frame.bodies.filter(b => b.side !== side && !b.goalie);
      const pressure = owner ? Math.min(...rivals.map(b => Math.hypot(b.x-owner.x,b.z-owner.z))) : 0;
      let shelter = this.regroup?.side === side ? this.regroup : undefined;
      if (shelter && (this.penalties.length || this.skatingTime >= shelter.until ||
          (owner && owner.side !== side) || (!shelter.outlet && (owner?.id !== shelter.holder || pressure < 2.4)))) {
        this.regroup = shelter = undefined;
      }
      if (!this.regroup && !this.rolling[side] && !this.pendingPass && owner?.side === side &&
          this.player(owner.id).pos === "D" && progress < -RINK.blueLine && pressure > 4.2 &&
          !this.penalties.length && !this.pullGoalie.some(Boolean) &&
          this.time-this.shiftStart[side] >= this.desiredShiftLength(side)*.82) {
        shelter = this.regroup = {side, holder:owner.id, wall: Math.sign(owner.z)||1, until:this.skatingTime+9, outlet:false};
        this.rotate(side);
        const incoming=this.plannedUnit(side);
        if(incoming.includes(owner.id)) {
          const relief=this.teams[side].defense.flat().find(id=>!incoming.includes(id) &&
            !this.player(id).injury && !this.frame.bodies.some(b=>b.id===id));
          if(relief)incoming[incoming.indexOf(owner.id)]=relief;
        }
        this.rolling[side] = incoming;
      }
      if (shelter && !shelter.outlet && owner?.id === shelter.holder) {
        const behind = owner.x*d < -RINK.goalLine-.65;
        spots.set(owner.id,{x:-d*(RINK.goalLine+1.7), z:behind ? shelter.wall*.8 : shelter.wall*2.8});
        const waiting=this.rolling[side]?.filter(id=>!this.frame.bodies.some(b=>b.id===id)) ?? [];
        const pending=waiting.length>1 || waiting.some(id=>this.player(id).pos!=="D");
        // A passive forecheck screens the breakout lanes above the goal line.
        if(behind && this.currentForecheck(1-side)!=="2-1-2") {
          for(const rival of rivals){
            const mark=spots.get(rival.id);
            if(mark && mark.x*d < -RINK.goalLine+3) mark.x=-d*(RINK.goalLine-3);
          }
        }
        if(behind && pending){
          const queue=this.frame.bodies.filter(b=>b.side===side && !b.goalie && b!==owner &&
            !this.rolling[side]?.includes(b.id)).sort((a,b)=>a.z-b.z);
          queue.forEach((b,i)=>spots.set(b.id,{x:BENCH.centerX[side]+d*(i*1.7),z:BENCH.frontZ+1+i*.65}));
        }
        if(behind){
          const partner=this.frame.bodies.find(b=>b.side===side && b!==owner && this.player(b.id).pos==="D" &&
            this.rolling[side]?.includes(b.id));
          if(partner)spots.set(partner.id,{x:-d*(RINK.goalLine-7.5),z:-shelter.wall*5.5});
        }
        if (behind && !pending || this.skatingTime > shelter.until-2) shelter.outlet=true;
      }
      const controlled = owner?.side === side && progress > 0 &&
        !this.frame.bodies.some(b => b.side !== side && !b.goalie && Math.hypot(b.x-owner.x, b.z-owner.z) < 2.8);
      const dumped = this.flight?.side === side && this.flight.kind === "dump" && progress > RINK.blueLine;
      // Do not turn a skater around mid-route on every pass. The bench-side
      // forward can finish a change while the puck is deep and moving away.
      // Abort immediately on a threatening turnover or a pass back to him.
      const alreadyLeaving=!!this.changing[side]&&!!this.rolling[side];
      const cycling=this.flight?.side===side && this.flight.kind==="pass" && progress>2;
      const deep=progress>RINK.blueLine+5 && (owner?.side===side || this.flight?.side===side);
      const retreating=owner && owner.side!==side && progress>RINK.blueLine+6 && owner.vx*d>1.3;
      const exhausted=this.frame.bodies.some(b=>b.side===side&&!b.goalie&&this.secondsOnShift(b.id)>=78);
      // When the opposition regroups below its own dots, the weak-side
      // winger can peel off. Stop a fresh change on the first sign of a rush.
      const resetting=progress>RINK.blueLine+6 && owner && owner.side!==side && owner.vx*d>-.8;
      const exitLane=exhausted && ((owner?.side===side && progress>-3.5 && pressure>2.3) ||
        resetting || (this.flight?.side===side && this.flight.kind==="clear" && progress>4));
      const safeRelay=alreadyLeaving && (cycling || deep || retreating ||
        (exhausted && progress>3.5 && (!owner || owner.side===side || owner.vx*d>-.8))) && !this.frame.stoppage;
      if ((!controlled && !dumped && !shelter && !safeRelay && !exitLane) || this.frame.delayedOffside === side ||
          this.flight?.target && this.flight.side !== side) {
        this.changing[side] = undefined;
        continue;
      }
      if (this.skatingTime < this.nextExchange[side]) continue;
      if (!this.rolling[side]) {
        const age=this.time-this.shiftStart[side];
        if (!exhausted && age < this.desiredShiftLength(side)) {
          if (this.penalties.length || age < this.desiredShiftLength(side)*.58 ||
              this.soloShift[side]===this.shiftStart[side]) continue;
          const onIce=this.frame.bodies.filter(b=>b.side===side);
          const outgoing=onIce.filter(b=>!b.goalie && b!==owner && this.player(b.id).pos!=="D" &&
            Math.abs(b.z-BENCH.frontZ)<6 && Math.hypot(b.x-this.frame.puck.x,b.z-this.frame.puck.z)>6)
            .sort((a,b)=>this.player(b.id).fatigue-this.player(a.id).fatigue)[0];
          if(!outgoing)continue;
          const next=this.teams[side].lines.filter((_,i)=>this.shiftShares[side][i]>0).flat().map(id=>this.player(id)).filter(p=>
            !p.injury && p.pos===this.player(outgoing.id).pos && !onIce.some(b=>b.id===p.id))
            .sort((a,b)=>a.fatigue-b.fatigue)[0];
          if(!next)continue;
          this.soloShift[side]=this.shiftStart[side];
          this.rolling[side]=onIce.map(b=>b===outgoing ? next.id : b.id);
        } else {
          this.rotate(side);
          this.rolling[side] = this.plannedUnit(side);
        }
      }
      const unit = this.rolling[side]!;
      const ice = this.frame.bodies.filter(b => b.side === side);
      const waiting = unit.filter(id => this.player(id).pos !== "G" && !ice.some(b => b.id === id));
      if (!waiting.length) {
        if (shelter) this.regroup=undefined;
        this.rolling[side] = undefined;
        this.changing[side] = undefined;
        continue;
      }
      const gateX = BENCH.centerX[side];
      const gateZ = BENCH.frontZ;
      const distance = (b: SkaterBody) => Math.hypot(b.x - gateX, b.z - gateZ);
      const isDefender = (id: string) => this.player(id).pos === "D";
      const direction = this.direction(side);
      const lastDefender = ice.filter(b => !b.goalie && isDefender(b.id))
        .sort((a,b) => (a.x-b.x)*direction)[0];
      const eligible = ice.filter(b => !b.goalie && !unit.includes(b.id) && b !== owner &&
        (!shelter || b.id !== shelter.holder || shelter.outlet && owner?.side === side) &&
        b.id !== this.flight?.target && waiting.some(id => isDefender(id) === isDefender(b.id)) &&
        (Math.hypot(b.x - this.frame.puck.x, b.z - this.frame.puck.z) > 5 || shelter?.outlet && b.id===shelter.holder) &&
        (b !== lastDefender || shelter && owner?.side===side || progress > RINK.blueLine + 3 ||
          ice.some(mate => mate !== b && !mate.goalie && isDefender(mate.id) && mate.x*direction < 0)));
      const priority=(b:SkaterBody)=>distance(b)-Math.min(16,Math.max(0,this.secondsOnShift(b.id)-60)*.16);
      const outgoing = eligible.find(b => b.id === this.changing[side]) ??
        eligible.sort((a,b) => priority(a) - priority(b))[0];
      if (!outgoing) {
        this.changing[side]=undefined;
        continue;
      }
      this.changing[side] = outgoing.id;
      const replacement=waiting.find(id => isDefender(id) === isDefender(outgoing.id))!;
      if (distance(outgoing) > .82) {
        (this.frame.nextOverBoards??=[]).push(replacement);
        spots.set(outgoing.id, {x: gateX, z: gateZ});
      } else {
        spots.delete(outgoing.id);
        outgoing.id = replacement;
        outgoing.massKg = this.playingMass(replacement);
        outgoing.x = gateX + this.direction(side) * 1.15;
        outgoing.z = gateZ;
        outgoing.vx = direction * 1.4;
        outgoing.vz = 1.9;
        this.changing[side] = undefined;
        this.nextExchange[side] = this.skatingTime + .9;
        spots.set(outgoing.id, {x: outgoing.x + direction * 1.5, z: gateZ + 2});
      }
    }
  }
  private checkEntry(previousX: number, side: number, carrier: string | undefined, previousSkaters: Dot[]) {
    const d = this.direction(side);
    const before = previousX * d, after = this.frame.puck.x * d;
    // The whole puck must clear the far edge of the 30 cm painted line.
    const entry = RINK.blueLine + .15 + .038;
    if (carrier && before <= -entry && after > -entry && this.shift[1-side])
      this.shift[1-side]!.exitsAgainst++;
    if (before > entry || after <= entry) return;
    const fraction = (entry - before) / (after - before);
    // Approximate the trailing skate rather than calling offside on a torso
    // leaning across the line. Sample at the instant the puck crossed.
    const early = this.frame.bodies.some((b, i) => b.side === side && !b.goalie && b.id !== carrier &&
      (previousSkaters[i].x + (b.x - previousSkaters[i].x) * fraction) * d > RINK.blueLine + .15 + .32);
    if (early) this.frame.delayedOffside = side;
    else if(!this.penalties.length && !this.pullGoalie.some(Boolean) && this.frame.bodies.length===12 &&
        this.frame.delayedOffside===undefined){
      if(carrier || this.flight?.kind==="dump")this.entryLog.enter(side,d,this.time,!carrier);
    }
  }
  private whistleOffside(body: SkaterBody) {
    this.emit("offside", body, "Вне игры");
    this.stopPlay("offside", body.side, body.id,
      {x: this.direction(body.side) * (RINK.blueLine - 1.5), z: Math.sign(this.frame.puck.z || 1) * RINK.dotZ});
  }
  private advantageSide = -1;
  private syncPenaltyBox(converted = false) {
    // Match the quick simulator. Only a change into a numerical advantage
    // starts an opportunity. A goal with a second minor still being served
    // ends the first opportunity and starts a fresh one.
    const [home,away] = this.counts();
    const next = home > away ? 0 : away > home ? 1 : -1;
    if (next !== -1 && (converted || this.advantageSide !== next)) {
      this.result.ppo[next]++;
      // A new PP unit starts from its own faceoff or a released penalty.
      // Don't carry a five-on-five shot cooldown into its first possession.
      this.nextShot[next]=Math.min(this.nextShot[next],this.time+(this.clockRate===1 ? 10 : 3));
    }
    this.advantageSide = next;
    this.frame.penaltyBox = [...this.penalties, ...this.majors].map(p=>({...p}));
  }
  private emit(
    type: Result["events"][number]["type"],
    body: Pick<SkaterBody,"side"|"x"|"z"|"id">,
    text: string,
    xg?: number,
    infraction?:Result["events"][number]["infraction"],
  ) {
    if(type==="shot" || type==="goal") {
      this.entryLog.onTarget(body.side,type==="goal",this.pullGoalie);
      for (const shift of this.shift) shift?.events.push(this.result.events.length);
      if (this.shift[body.side]) { this.shift[body.side]!.shots++; this.shift[body.side]!.xg += xg ?? 0; }
      if (this.shift[1-body.side]) this.shift[1-body.side]!.against++;
      if (this.currentMatchup) {
        this.currentMatchup.shots[body.side]++;
        if(type==="goal") this.currentMatchup.goals[body.side]++;
      }
      if(this.replayFrames) {
        this.clips.set(this.result.events.length,[...this.leadIn, this.reviewFrame()]);
      }
    }
    let scoutFilm:ScoutFrame[]|undefined;
    if(this.scoutFrames.length && xg && (type==="shot" || type==="goal")) {
      const best=this.bestScoutEvents[body.side];
      if(best.length<2 || (this.result.events[best[0]].xg??0)<xg) {
        if(best.length===2)delete this.result.events[best.shift()!].scoutFilm;
        scoutFilm=[...this.scoutFrames,this.scoutFrame()];
        const idx=this.result.events.length;
        if(!best.length || (this.result.events[best[0]].xg??0)>xg)best.unshift(idx);
        else best.push(idx);
      }
    }
    const spot = ((type==="shot" || type==="goal") && this.flight?.releasePoint) || body;
    this.result.events.push({ ...(scoutFilm ? {scoutFilm} : {}),
      time: Math.round(this.time),
      ...(infraction && {infraction}),
      ...(type==="shot" && this.advantageSide!==-1 &&
        {specialTeam: this.advantageSide===body.side ? "PP" as const : "SH" as const}),
      type,
      team: this.teams[body.side].id,
      player: this.player(body.id).name,
      playerId: body.id,
      text,
      x: (spot.x / 60 + 0.5) * 100,
      y: (spot.z / 26 + 0.5) * 100,
      score: [...this.result.goals],
      skaters: type==="shootout" ? undefined : [0, 1].map((s) =>
        this.frame.bodies
          .filter((b) => b.side === s && !b.goalie)
          .map((b) => b.id),
      ),
      xg,
    });
  }
  /** The skater who takes the draw for a side (first centre, else first skater). */
  private drawTaker(side: number) {
    return (
      this.frame.bodies.find(
        (b) => b.side === side && this.player(b.id).pos === "C",
      ) ?? this.frame.bodies.find((b) => b.side === side && !b.goalie)
    );
  }
  /**
   * Faceoff formation around a dot: centres on the dot, wingers on the hash
   * marks, defence behind them and goalies in their creases. Deterministic.
   */
  formation(dot: Dot) {
    const spots = new Map<string, Dot>();
    for (const side of [0, 1]) {
      const dir = this.direction(side);
      const bodies = this.frame.bodies.filter((b) => b.side === side);
      const taker = this.drawTaker(side);
      const skaters = bodies.filter((b) => !b.goalie && b.id !== taker?.id);
      const forwards = skaters.filter((b) => this.player(b.id).pos !== "D");
      const defence = skaters.filter((b) => this.player(b.id).pos === "D");
      const centreIce = Math.abs(dot.x) < 1;
      const back = centreIce ? 7.5 : 5.2;
      const wings: Dot[] = [
        { x: dot.x - dir * 1.0, z: dot.z - 4.3 },
        { x: dot.x - dir * 1.0, z: dot.z + 4.3 },
      ];
      const points: Dot[] = [
        { x: dot.x - dir * back, z: dot.z * 0.55 - 2.6 },
        { x: dot.x - dir * back, z: dot.z * 0.55 + 2.6 },
      ];
      const extra: Dot = { x: dot.x - dir * 3.4, z: dot.z * 0.25 };
      // Forwards take the hash marks and defencemen the points; anyone left
      // over fills the remaining spots, then the slot in front of the net.
      const assigned = new Map<string, Dot>();
      forwards.forEach((b) => { const spot = wings.shift(); if (spot) assigned.set(b.id, spot); });
      defence.forEach((b) => { const spot = points.shift(); if (spot) assigned.set(b.id, spot); });
      skaters
        .filter((b) => !assigned.has(b.id))
        .forEach((b) => assigned.set(b.id, wings.shift() ?? points.shift() ?? extra));
      assigned.forEach((slot, id) => {
        spots.set(id, {
          x: clamp(slot.x, -RINK.goalieX + 0.5, RINK.goalieX - 0.5),
          z: clamp(slot.z, -RINK.halfWidth + 0.6, RINK.halfWidth - 0.6),
        });
      });
      if (taker) spots.set(taker.id, { x: dot.x - dir * .84, z: dot.z });
      for (const g of bodies.filter((b) => b.goalie))
        spots.set(g.id, { x: -dir * RINK.goalieX, z: 0 });
    }
    return spots;
  }
  /** Zone dot nearest to the puck in the end where `side` defends. */
  private zoneDot(defendingSide: number): Dot {
    const x = -this.direction(defendingSide) * RINK.dotX;
    return { x, z: this.frame.puck.z >= 0 ? RINK.dotZ : -RINK.dotZ };
  }
  /**
   * Positional play. Only the puck carrier and one or two pressure players go
   * to the puck; everybody else holds a role in the team structure: wingers on
   * lanes and the net front, defencemen at the points or between the puck and
   * their net, the centre covering the slot. Deterministic, no randomness.
   */
  // Stations are keyed by player across the entire roster. A pin on
  // another unit must not switch off the current five's automatic routes.
  private assignedOnIce(side:number){
    const fixed=this.manualStations[side].get("5v5");
    return fixed?.size && this.frame.bodies.some(b=>b.side===side && !b.goalie && fixed.has(b.id))
      ? fixed : undefined;
  }

  private positions(owner: SkaterBody | undefined, puck: { x: number; z: number }) {
    const spots = new Map<string, Dot>();
    const chasing:string[]=[];
    let wallOutlet:string|undefined,runner:string|undefined;
    let powerPlay:SlotRead["powerPlay"];
    this.frame.routes=undefined;
    const at = (x: number, z: number): Dot => ({
      x: clamp(x, -RINK.goalieX - 1.5, RINK.goalieX + 1.5),
      z: clamp(z, -RINK.halfWidth + 1, RINK.halfWidth - 1),
    });
    // Keep assignments through stickhandling in the middle; switch on a real lateral move.
    if (Math.abs(puck.z) > 1.6) this.puckFlank = Math.sign(puck.z);
    const side = (z: number) => Math.abs(z) <= 1.6 ? this.puckFlank : Math.sign(z);
    const wobble = (i: number, k: number) => Math.sin(this.skatingTime * (0.4 + 0.07 * i) + i * 1.7) * k;
    const path=!owner && !this.flight?.shot && this.flight?.kind!=="pass"
      ? looseRoute(this.frame.puck,this.flight) : undefined;
    if(!path)this.retrievers.length=0;
    const strength=this.penalties.length || this.pullGoalie.some(Boolean) ? this.counts().map((n,i)=>n+Number(this.pullGoalie[i])) : [0,0];
    const sideInControl=owner?.side??(this.flight?.kind==="pass"?this.flight.side:undefined);
    if(sideInControl===undefined || !this.penalties.length || strength[sideInControl]<=strength[1-sideInControl] ||
       puck.x*this.direction(sideInControl)<RINK.blueLine || this.pullGoalie.some(Boolean))this.power.clear();
    for (const s of [0, 1]) {
      const d = this.direction(s);
      const tactics = this.teams[s].tactics;
      const protect=Math.min(0,this.latePressure(s));
      const lane = 4.5 + (tactics.width ?? 50) * 0.045 + protect*.56;
      const skaters = this.frame.bodies.filter((b) => b.side === s && !b.goalie);
      const even=skaters.length===5 && !this.penalties.length && !this.pullGoalie.some(Boolean);
      const transition=even?tactics.transition:undefined;
      const pinned=this.assignedOnIce(s);
      const pressure=even
        ? this.latePressure(s) : 0;
      const isD = (b: SkaterBody) => this.player(b.id).pos === "D";
      const calls=this.benchOrders[s];
      const adv = puck.x * d; // > 0: puck in this team's attacking half
      const race=path && readRace(skaters.filter(b=>this.canRecover(b) &&
        !this.changing.includes(b.id)),path,this.retrievers[s]);
      this.retrievers[s]=race?.player.id;
      const intercept = race?.at ?? (this.flight && !this.flight.shot
        ? { x: puck.x + this.flight.vx * .22, z: puck.z + this.flight.vz * .22 }
        : puck);
      const activePin = !owner && this.boardContact && this.skatingTime < this.boardContact.until;
      const byDistance = [...skaters].sort((a, b) =>
        (race && Number(b===race.player) - Number(a===race.player)) ||
        (activePin && Number(this.canRecover(b)) - Number(this.canRecover(a))) ||
        ((a.x-intercept.x)**2+(a.z-intercept.z)**2) -
        ((b.x-intercept.x)**2+(b.z-intercept.z)**2),
      );
      // Keep the attacking shape while a pass travels. Only the intended
      // receiver breaks his route to meet it.
      if(strength[s]<strength[1-s]){
        // Retreat behind a clearance. One forward may retrieve a reachable puck;
        // the other killers protect the middle instead of racing the power play.
        const held=owner?.side===s ? owner : undefined;
        const lead=held ?? byDistance[0];
        const gap=Math.hypot(lead.x-puck.x,lead.z-puck.z);
        const press=(adv<0 && (!owner || gap<4.5 || adv< -17)) ||
          (gap<(adv>RINK.blueLine ? 3.4 : 7) && this.flight?.kind!=="clear");
        if(held) spots.set(held.id,this.carrierRoute(held,d,lane));
        else if(press){
          chasing.push(lead.id);
          const chase=owner ? {x:puck.x+owner.vx*.15,z:puck.z+owner.vz*.15} : this.retrievalSpot(lead,intercept);
          spots.set(lead.id,chase);
        }
        const box=skaters.filter(b=>!spots.has(b.id)).sort((a,b)=>Number(isD(b))-Number(isD(a)) || a.z-b.z);
        const anchor=clamp(adv-5,-22.5,-7);
        box.forEach((b,i)=>{
          const low=i<2, lastAlone=!low && box.length===3;
          spots.set(b.id,at(d*(anchor+(low?0:5.6)),puck.z*.16+(lastAlone?0:(i%2?1:-1)*(low?2.7:3.7))));
        });
        continue;
      }
      if(strength[s]>strength[1-s]){
        const carrier=skaters.find(b=>b.id===owner?.id || b.id===this.flight?.target);
        const lead=carrier ?? byDistance[0];
        const escape=carrier && owner===carrier ? wallEscape(carrier,d,this.frame.bodies):undefined;
        if(carrier && adv>RINK.blueLine && this.penalties.length && !this.pullGoalie.some(Boolean) &&
           (skaters.length===4||skaters.length===5) && this.frame.delayedOffside===undefined){
          const unit=this.teams[s].specialTeams?.[(strength[s]+"v"+strength[1-s]) as SpecialTeamsSituation];
          powerPlay=this.power.set(skaters,carrier,puck,d,this.skatingTime,unit?.style,tactics.width??50,spots,isD);
          this.frame.routes=this.power.routes;
          if(!owner)spots.set(carrier.id,this.meetPass(carrier));
          else if(escape)spots.set(carrier.id,escape);
          else if(this.quickRelease?.id===carrier.id && this.skatingTime<=this.quickRelease.until ||
              adv>14 && Math.abs(carrier.z)<4 && carrier.vx*d>3.5 &&
              !this.frame.bodies.some(o=>o.side!==s&&!o.goalie&&(o.x-carrier.x)*d>.2&&Math.abs(o.z)<5))
            spots.set(carrier.id,at(d*23.8,carrier.z*.47));
          continue;
        }
        if(carrier && owner?.id===carrier.id){
          const wide=Math.abs(carrier.z)>3.5;
          const route=adv<RINK.blueLine ? this.carrierRoute(carrier,d,lane) :
            at(d*(wide ? 19.6 : adv<14 ? 13.5 : 21.5),wide ? Math.sign(carrier.z)*8 : carrier.z*.8);
          spots.set(carrier.id,escape??route);
        } else {
          spots.set(lead.id,carrier && this.flight?.kind==="pass" ? this.meetPass(carrier) : this.retrievalSpot(lead,intercept));
        }
        const support=skaters.filter(b=>b!==lead);
        const point=support.find(isD) ?? support[0];
        // With the sixth skater keep two distinct outlets on the blue
        // line. Do not send both middle skaters through the same lane.
        const partner=skaters.length===6 ? support.find(b=>b!==point && isD(b)) ??
          support.filter(b=>b!==point).sort((a,b)=>a.x*d-b.x*d)[0]:undefined;
        const strongSide=Math.sign(lead.z || 1);
        if(point) spots.set(point.id,at(d*(adv>RINK.blueLine ? 9.3 : Math.max(-22,adv-(this.penalties.length && carrier && adv>0 ? 1.15:3.8))),
          partner?strongSide*3.2:puck.z*.52));
        if(partner) spots.set(partner.id,at(d*(adv>RINK.blueLine ? 11.6 : Math.max(-23,adv-5.7)),-strongSide*5.2));
        const wings=support.filter(b=>b!==point && b!==partner).sort((a,b)=>a.z-b.z);
        const wall=Math.sign(lead.z || 1);
        const lanes=Math.abs(lead.z)>3.5 ? [at(d*18.8,-wall*8),at(d*18,0),at(d*23.6,wall*1.6)] :
          [at(d*18,-8),at(d*18,8),at(d*23.6,1.8)];
        if(escape)lanes[1]=at(d*clamp(adv-2.7,14,19.5),wall*3.27);
        // A four-skater advantage still has a net player. Keep one
        // outlet above the dots when there is no bumper.
        if(wings.length===2)lanes.splice(Math.abs(lead.z)>3.5 || wall>0?1:0,1);
        lanes.sort((a,b)=>a.z-b.z);
        const netLane=lanes.findIndex(p=>p.x*d>22);
        // Keep a net-front forward at the paint through a switch of
        // sides, rather than asking both wings to cross on every pass.
        const oldScreen=this.slot.screening(s);
        const netIndex=oldScreen ? wings.findIndex(b=>b.id===oldScreen):-1;
        if(adv>RINK.blueLine && netIndex>=0 && netIndex!==netLane){
          const [screen]=wings.splice(netIndex,1);
          wings.splice(netLane,0,screen);
        }
        const formation=`${strength[s]}v${strength[1-s]}` as SpecialTeamsSituation;
        if(adv>RINK.blueLine)powerPlay={
          net:wings[netLane]?.id,
          seam:wings[lanes.findIndex(p=>p.z*wall< -5)]?.id,
          style:this.teams[s].specialTeams?.[formation]?.style
        };
        wings.forEach((b,i)=>{
          const flank=i===0 ? -1 : i===wings.length-1 ? 1 : 0;
          if(adv<=RINK.blueLine){
            // Arrive level with the carrier at the line, never wait offside.
            spots.set(b.id,at(d*Math.min(RINK.blueLine-(this.penalties.length?.56:1.2),Math.max(-12,adv+(flank?7:3))),flank*7.4));
          }else if(!owner && !carrier && b===byDistance.find(other=>other!==lead && other!==point)){
            spots.set(b.id,at(intercept.x-d*1.6,intercept.z*.82));
          }else{
            spots.set(b.id,lanes[i] ?? at(d*12,-wall*4));
          }
        });
        continue;
      }
      const receiverInFlight = this.flight?.kind === "pass" && this.flight.side === s
        ? skaters.find(b => b.id === this.flight?.target) : undefined;
      const attacking = owner?.side === s ? owner : receiverInFlight;
      if (attacking) {
        // In possession: carrier drives, others give options.
        spots.set(attacking.id, receiverInFlight ? this.meetPass(attacking) : this.carrierRoute(attacking, d, lane));
        const others = skaters.filter((b) => b.id !== attacking.id);
        const forwards = others.filter((b) => !isD(b));
        const defence = others.filter(isD);
        const ozone = adv > RINK.blueLine;
        const strong = side(puck.z);
        const identity = this.style(s,this.actualLine[s]);
        const middleClosed=this.frame.bodies.some(o=>o.side!==s && !o.goalie &&
          Math.abs(o.z)<3 && (o.x-puck.x)*d>0 && (o.x-puck.x)*d<9);
        // At the wall keep a short outlet on the puck side and a second
        // forward inside the dots. Use the forwards' natural wings so they
        // keep their assignment while their routes cross.
        const wallPlay=Math.abs(puck.z)>7.3 && forwards.length>=2;
        const outlet=wallPlay ? forwards.find(b=>this.player(b.id).pos===(strong*d>0 ? "RW" : "LW")) ?? forwards[0] : undefined;
        const insideForward=outlet && forwards.find(b=>b!==outlet);
        const plan=this.attackPlan(s,this.actualLine[s]);
        const priority=plan==="high"?"pass":plan==="wide"?"finish":"screen";
        const lead=forwards.find(b=>this.roleFor(s,this.actualLine[s],b.id)===priority)??forwards[0];
        const support = forwards.filter(f => f!==lead);
        forwards.forEach((b, i) => {
          const role = plan==="auto" ? i%3 : b===lead ? 0 : 1+support.indexOf(b);
          let spot = ozone
            ? role === 0
              ? at(d * 23.6, -strong * 1.3) // net-front screen
              : role === 1
                ? at(d * 19.5 + wobble(i, 1.5), -strong * lane) // weak-side flank
                : at(d * 15.5, strong * 2 + wobble(i, 1.5)) // high slot
            : role === 0
              ? at(puck.x + d * 8, -strong * lane) // stretch lane
              : role === 1
                ? at(puck.x + d * 4 + wobble(i, 1.5), strong * lane) // wide support
                : at(puck.x - d * 3, puck.z * 0.4); // trailer
          if(b===outlet){
            // Short cycling pass along the end wall, or the first outlet up ice.
            spot=ozone ? at(puck.x-d*3,strong*Math.min(10.7,Math.abs(puck.z)-1))
              : at(puck.x+d*4.8,strong*8.1);
          } else if(b===insideForward){
            spot=ozone ? at(d*22.1,-strong*2.1) : at(puck.x+d*6.3,strong*1.3);
          } else if(outlet){
            spot=ozone ? at(d*15.4,-strong*3.1) : at(puck.x+d*8,-strong*lane);
          }
          if (!ozone && !outlet && role===0) spot = middleClosed
            ? at(puck.x+d*6,-strong*(lane+1.8)) : at(puck.x+d*6,-strong*2.2);
          if (ozone && identity==="cycle" && role===0) spot=at(d*24.2,-strong*1.1);
          if (ozone && identity==="skill" && role===1) spot=at(d*19,-strong*5.2);
          if(plan==="wide") {
            spot=role===2 ? at(ozone ? d*14.8 : puck.x-d*2.8,puck.z*.35)
              : at(ozone ? d*(role===0?20:17) : puck.x+d*(role===0?6:3),(role===0?-strong:strong)*(ozone?8:9));
          }
          if(plan==="slot" && ozone) {
            spot=role===0 ? at(d*24.1,-strong*1.1) : role===1 ? at(d*19.2,strong*3.2) : at(d*15.6,-strong*3.8);
          }
          if(plan==="high" && role===0) spot=ozone ? at(d*14.2,-strong*3.6) : at(puck.x-d*3.5,puck.z*.5);
          // When the puck drops below the circle, separate the cut to the far post
          // from the higher return lane. Keep the short wall outlet available.
          if(plan==="auto" && wallPlay && adv>RINK.dotX && b===insideForward)
            spot=at(d*(RINK.goalLine-2.8),-strong*2.4);
          if (wallPlay && ozone && b === outlet && this.frame.bodies.some(o =>
            o.side !== s && !o.goalie && Math.hypot(o.x-attacking.x,o.z-attacking.z)<2.3)) {
            // Stay within one short pass of a pinned carrier, on the inside shoulder.
            wallOutlet=b.id;
            spot=at(attacking.x-d*2.4, attacking.z-strong*2.2);
          }
          // Step off a marked lane to show the carrier a passing option.
          const marker = this.frame.bodies.find(o => o.side !== s && !o.goalie && Math.hypot(o.x-spot.x,o.z-spot.z)<2.6);
          spots.set(b.id, marker ? at(spot.x-d*.6, spot.z+(spot.z >= marker.z ? 2 : -2)) : spot);
        });
        defence.forEach((b, i) => {
          const z = (i % 2 ? 1 : -1) * (ozone ? lane*.92 : lane*.68) + wobble(i + 5, 1);
          spots.set(b.id, ozone ? at(d * 17.2, z) : at(Math.min(puck.x * d - 9, 12) * d, z));
        });
        if(plan==="auto" && skaters.length===5 && !this.penalties.length && !this.pullGoalie.some(Boolean)){
          if(owner && !receiverInFlight && !this.regroup && !this.boardContact && !isD(owner) &&
            !this.changing[s] && !this.pendingPass && !this.wrist && this.frame.delayedOffside===undefined &&
            !pinned && !forwards.some(b=>this.battles.recovery.has(b.id))){
            runner=this.rush.set(spots,forwards,owner,puck,d,
              this.frame.bodies.filter(b=>b.side!==s),lane);
            if(runner)wallOutlet=undefined;
          }
          if(adv<-RINK.blueLine && !this.regroup)
            this.outlets[s].breakout(spots,forwards,defence,puck,d,strong,
              this.frame.bodies.filter(b=>b.side!==s && !b.goalie));
          if(ozone){
            this.outlets[s].halfWall(spots,defence,puck,d,strong);
            if(!receiverInFlight)rotatePoints(spots,defence,puck,d,pressure);
          }
        }
        if(transition?.breakout && owner && adv< -3 && !this.regroup && !this.boardContact && !this.pendingPass &&
            !this.changing[s] && !pinned){
          breakoutSupport(transition,spots,forwards,puck,d,forwards.find(b=>this.player(b.id).pos==="C"));
        }
        if(transition && owner && !receiverInFlight && !this.regroup && !this.boardContact && !this.pendingPass &&
            !this.wrist && !this.changing[s] && this.frame.delayedOffside===undefined){
          const drive=!pinned && transitionRoutes(transition,spots,owner,forwards,defence,d,
            forwards.find(b=>this.player(b.id).pos==="C"),this.entry.active(owner.id));
          if(drive){runner=drive;wallOutlet=undefined}
          if(!owner.goalie && this.changeOfPlay.active(s,this.skatingTime) &&
             !forwards.some(b=>this.battles.recovery.has(b.id)) &&
             !defence.some(b=>this.battles.recovery.has(b.id))){
            const free=pinned?forwards.filter(b=>!pinned.has(b.id)):forwards;
            const pair=pinned?defence.filter(b=>!pinned.has(b.id)):defence;
            this.changeOfPlay.support(transition,spots,owner,free,pair,
              free.find(b=>this.player(b.id).pos==="C"),d,this.skatingTime);
          }
        }
        // Once established, stagger the two blue-line outlets. The forward
        // who has just moved the puck cuts away from his old passing lane.
        // Leave rush routes, designed exchanges and user stations intact.
        if (ozone && owner && !runner && !this.cycle && !receiverInFlight &&
            !this.boardContact && !this.changing[s] && !this.penalties.length && skaters.length===5 &&
            !this.pullGoalie.some(Boolean) && !pinned &&
            this.entry.settled(s,this.skatingTime) && calls.points!=="exchange"){
          const wing=Math.abs(puck.z)>3.5;
          for(const b of defence){
            if(b===owner || this.battles.recovery.has(b.id))continue;
            const station=spots.get(b.id);
            if(!station)continue;
            const near=station.z*strong>0;
            const x=plan==="high" ? (near?13.5:11.4) :
              near && calls.points==="pinch" && wing ? 18.3 : near?15.6:13.6;
            spots.set(b.id,at(d*x,near ? strong*(wing?7.2:5.4) : -strong*(plan==="wide"?6:3.85)));
          }
          const passer=forwards.find(b=>b.id===this.touches.at(-2));
          if(passer && passer!==outlet && passer!==insideForward && !this.battles.recovery.has(passer.id) &&
             this.receivedFeed?.receiver===owner.id && this.skatingTime-this.receivedFeed.at<1.45 &&
             this.roleFor(s,this.actualLine[s],passer.id)!=="screen"){
            const laneZ=plan==="wide" ? 8.4 : plan==="slot" ? 2.4 : 4.4;
            const cut=at(d*(plan==="high"?16.4:20.8),-strong*laneZ);
            if(!skaters.some(b=>b!==passer && Math.hypot(b.x-cut.x,b.z-cut.z)<2.1))
              spots.set(passer.id,cut);
          }
        }
        if (ozone && calls.points==="exchange" && this.canExchange(s) && skaters.length===5 && !receiverInFlight) {
          // A staggered pair makes the short wall pass available, without
          // committing both points to a cut. Keep the low forward screening.
          if(defence.length===2 && !isD(attacking) && adv>14) {
            const [near,high]=Math.abs(defence[0].z-puck.z)<=Math.abs(defence[1].z-puck.z)
              ? defence:[defence[1],defence[0]];
            spots.set(near.id,at(d*clamp(adv-4.2,11.8,15.2),strong*4.85));
            spots.set(high.id,at(d*10.4,-strong*2.7));
          }else if(isD(attacking) && defence.length===1 && adv<18.5){
            const wing=forwards.filter(b=>b.x*d<21)
              .sort((a,b)=>Math.abs(a.z-strong*7.7)-Math.abs(b.z-strong*7.7))[0];
            if(wing)spots.set(wing.id,at(d*clamp(adv+3.6,15,20.8),strong*8.15));
            spots.set(defence[0].id,at(d*10.4,-strong*2.7));
          }
        }
        if (ozone && defence.length && (calls.points==="hold" || calls.points==="pinch")) {
          const near=defence.reduce((a,b)=>Math.abs(a.z-puck.z)<Math.abs(b.z-puck.z)?a:b);
          for(const b of defence){
            const pos=spots.get(b.id)!;
            const attackWall=calls.points==="pinch" && b===near && adv>16 && Math.abs(puck.z)>4;
            const depth=attackWall ? Math.min(19.8,adv-1.6) : RINK.blueLine+1.6;
            spots.set(b.id,at(d*depth,attackWall ? strong*8.6:pos.z*.88));
          }
        }
        if (ozone && skaters.length > this.frame.bodies.filter(b=>b.side!==s && !b.goalie).length) {
          // Spread the penalty killers horizontally with a far seam, a bumper and a screen.
          const stations=[at(d*24.2,-strong*1.5),at(d*18.3,-strong*7.6),at(d*18,strong*1.1),at(d*(RINK.blueLine+2.2),strong*3.2)];
          const point=defence.at(-1);
          const support=[...forwards,...defence.filter(b=>b!==point)];
          support.forEach((b,i)=>{if(stations[i])spots.set(b.id,stations[i]);});
          if(point)spots.set(point.id,stations[3]);

        }
        continue;
      }
      // Without the puck: one or two pressure players, the rest in structure.
      const style = this.currentForecheck(s);
      const autoPressure=this.orders[s].has(this.actualLine[s])?0:pressure;
      const dzone = adv < -RINK.blueLine;
      const reload=transition?.backcheck && transition.backcheck!=="read" && owner && !owner.goalie &&
        !this.changing[s] && !this.boardContact && !this.pursuit && this.frame.delayedOffside===undefined &&
        (!pinned || skaters.some(b=>!isD(b) && !pinned.has(b.id))) && adv> -RINK.blueLine-1.6 && adv<19 &&
        this.changeOfPlay.active(owner.side,this.skatingTime);
      const pressers = reload ? 1 : owner
        ? dzone && calls.coverage==="walls" && Math.abs(puck.z)>7 && skaters.length===5 && adv>-RINK.goalLine ? 2
          : dzone || autoPressure<-.36 || (style !== "2-1-2" && !(autoPressure>.57 && adv>1))
          ? 1
          : 2
        : 1;
      const guard = dzone && owner && skaters.length >= 3 ? byDistance.filter(isD).sort((a,b)=>Math.hypot(a.x+d*23,a.z)-Math.hypot(b.x+d*23,b.z))[0] : undefined;
      const trap = !dzone && style==="1-3-1" && skaters.length===5 && pressers===1 &&
        (owner || this.flight?.kind==="pass") && adv < 17;
      const retreat=even && owner && !owner.goalie && !trap && !this.changing[s] &&
        !pinned && !(dzone && tactics.markPlayer) &&
        this.centreGuard.active(this.skatingTime,-adv,-d*owner.vx,
          this.carryStart?.id===owner.id ? -d*owner.x-this.carryStart.x:0)
        ? this.centreGuard.assign(byDistance.filter(b=>this.canRecover(b)),isD,owner,-d,
          transition?.gap==="step" || style==="2-1-2") : undefined;
      const candidates=byDistance.filter(b=>b!==guard);
      // Leave the last defender behind the play unless he can actually poke.
      if(trap && candidates.length && isD(candidates[0]) &&
         Math.hypot(candidates[0].x-puck.x,candidates[0].z-puck.z)>1.65){
        const f=candidates.findIndex(b=>!isD(b));
        if(f>0)candidates.unshift(...candidates.splice(f,1));
      }
      // A forward supplies back pressure. Do not send the last defender on
      // a long chase when there is a closer forward inside the puck.
      if(reload && !retreat && candidates.length && isD(candidates[0]) && owner &&
         Math.hypot(candidates[0].x-owner.x,candidates[0].z-owner.z)>2.35){
        const index=candidates.findIndex(b=>!isD(b) && this.canRecover(b) &&
          Math.hypot(b.x-owner.x,b.z-owner.z)<6);
        if(index>0)candidates.unshift(...candidates.splice(index,1));
      }
      const chase = retreat ? [retreat.checker] : candidates.slice(0, pressers);
      if(owner || this.flight?.kind==="pass")for(const b of chase)chasing.push(b.id);
      // Angle the carrier into the boards from the inside shoulder. At stick
      // range the presser must close the last gap, including in the corner arc.
      const edge = boardEdge(puck.x,puck.z);
      const seal = owner && edge.distance < 3.2 && chase.length
        ? clamp((Math.hypot(chase[0].x-owner.x,chase[0].z-owner.z)-1.2)*.38,0,1.15) : 0;
      const outlet = owner && chase.length>1 && edge.distance<3.2
        ? this.frame.bodies.filter(b=>b.side===owner.side && b!==owner && !b.goalie &&
          Math.hypot(b.x-owner.x,b.z-owner.z)>2).sort((a,b)=>
          Math.hypot(a.x-owner.x,a.z-owner.z)-Math.hypot(b.x-owner.x,b.z-owner.z))[0] : undefined;
      chase.forEach((b, i) =>
        spots.set(
          b.id,
          i === 0
            ? owner
              ? at(owner.x + owner.vx * .19-edge.nx*seal, owner.z + owner.vz * .19-edge.nz*seal)
              : this.retrievalSpot(b, intercept)
            : outlet ? at(puck.x+(outlet.x-puck.x)*.58,puck.z+(outlet.z-puck.z)*.58)
              : at(puck.x - d * 2.5, puck.z * 0.6 + (puck.z >= 0 ? -2.5 : 2.5)),
        ),
      );
      // A pass or a shot in flight isn't a loose puck. The secondary
      // defender keeps his mark instead of chasing the same pass.
      if (race && byDistance[1])
        spots.set(byDistance[1].id,nextTouch(intercept,d,side(intercept.z)));
      const receiver = skaters.find(b => b.id === this.flight?.target);
      if (receiver) spots.set(receiver.id, this.retrievalSpot(receiver, intercept));
      const rest = skaters.filter((b) => !spots.has(b.id));
      const forwards = rest.filter((b) => !isD(b));
      const defence = rest.filter(isD);
      const net = { x: -d * 25, z: 0 };
      if (dzone) {
        const target = tactics.markPlayer && this.frame.bodies.find(o=>o.side!==s && o.id===tactics.markPlayer);
        const assigned = target && Math.hypot(target.x-net.x,target.z)<15 ? target : undefined;
        const marker = assigned && defence.reduce<SkaterBody|undefined>((best,b)=>
          !best || Math.hypot(b.x-assigned.x,b.z-assigned.z)<Math.hypot(best.x-assigned.x,best.z-assigned.z) ? b : best,undefined);
        defence.forEach((b, i) => {
          if (b===guard) {
            // Stay on the shooting line between the dots; seal the near post
            // when the puck drops behind the goal line.
            const depth=clamp((puck.x*d+RINK.goalLine)*.48,1.15,3.9);
            const fraction=depth/Math.max(depth,puck.x*d+RINK.goalLine);
            spots.set(b.id,at(d*(depth-RINK.goalLine),clamp(puck.z*fraction,-2.1,2.1)));
            return;
          }
          if (assigned) {
            if(b===marker) spots.set(b.id,at(assigned.x+(net.x-assigned.x)*.24,assigned.z*.76));
            else spots.set(b.id,at(net.x+d*1.8,-side(puck.z)*1.65));
            return;
          }
          const threat = this.frame.bodies.filter(o => o.side !== s && !o.goalie && o !== owner &&
            (i % 2 ? o.z >= 0 : o.z < 0)).sort((a,b) => Math.hypot(a.x-net.x,a.z)-Math.hypot(b.x-net.x,b.z))[0];
          const mark = threat && Math.hypot(threat.x-net.x, threat.z)<11 ? threat : puck;
          const farPost = Math.abs(puck.z)>7 && mark!==puck && puck.z*mark.z<0;
          const laneFraction = farPost ? .32 : .53;
          spots.set(b.id, at(net.x+(mark.x-net.x)*laneFraction, mark.z*laneFraction+(i % 2 ? .95 : -.95)));
        });
        forwards.forEach((b, i) => {
          const role = i % 3;
          spots.set(
            b.id,
            role === 0
              ? at(-d * (20.5-.85*autoPressure), puck.z * 0.25)
              : at(-d * (16-1.6*autoPressure), (role === 1 ? 1 : -1) * (6.5+1.23*autoPressure) + wobble(i, 0.8)),
          );
        });
        if(calls.coverage==="slot"){
          forwards.forEach(b=>{
            const target=spots.get(b.id)!;
            spots.set(b.id,at(target.x-d*1.6,target.z*.63));
          });
        } else if(!assigned && owner && skaters.length===5)
          this.outlets[s].seam(spots,forwards,
            this.frame.bodies.filter(b=>b!==owner && b.side!==s && !b.goalie),puck,-d);
      } else {
        if(trap && rest.length===4 && defence.length){
          neutralTrap(spots,rest,defence,puck,d,lane,owner?-d*owner.vx:0);
          if(transition && owner)defendEntry(transition,spots,defence,puck,d);
          if(reload && transition && owner)this.changeOfPlay.recall(transition,spots,
            forwards.filter(b=>!pinned?.has(b.id) && this.canRecover(b)),this.frame.bodies.filter(b=>b.side!==s),owner,d,this.skatingTime);
          continue;
        }
        const gap = (style === "1-3-1" ? 13 : 11)-2*autoPressure;
        // Match the rush on the puck side. The partner retreats inside and
        // protects the diagonal pass, keeping two distinct depths on entry.
        const rushing = owner && owner.vx * d < -2.5 && adv < RINK.blueLine + 4;
        const strong = side(puck.z);
        const nearDefender = rushing && defence.length > 1 ? defence.reduce((best, b) =>
          strong * b.z > strong * best.z ? b : best) : undefined;
        defence.forEach((b, i) => {
          if (rushing) {
            const near = b === nearDefender;
            const depth = near ? clamp(4 + Math.max(0, -owner.vx * d) * .35, 4.5, 7.5) : gap;
            const lateral = near ? clamp(puck.z * .75, -8, 8) : -strong * 2.3;
            spots.set(b.id, at(d * Math.max(adv - depth, -24), lateral));
          } else {
            spots.set(b.id, at(Math.max(adv - gap, -24) * d, (i % 2 ? 1 : -1) * 4.5 + puck.z * .2));
          }
        });
        if(transition && owner)defendEntry(transition,spots,defence,puck,d);
        const back = style === "1-3-1" ? 7 : style === "2-1-2" ? 3.5 : 5;
        const lanes = style === "1-3-1" ? [-lane, 0, lane] : [-lane * 0.8, lane * 0.8, 0];
        forwards.forEach((b, i) =>
          spots.set(b.id, at(puck.x - d * (back + (i === 2 ? 3 : 0)), lanes[i % 3] * 0.9 + puck.z * 0.25 + wobble(i, 0.8))),
        );
        if(rushing && owner && forwards.length && adv<5 && !this.changing[s] && !pinned){
          const cover=forwards.reduce((a,b)=>Math.hypot(a.x-puck.x+4*d,a.z-puck.z*.5)<
            Math.hypot(b.x-puck.x+4*d,b.z-puck.z*.5)?a:b);
          const close=transition?.gap==="step" || style==="2-1-2";
          spots.set(cover.id,at(d*(adv-(close?2.45:5.2)),puck.z*(close?.74:.43)));
        }
      }
      if(reload && transition && owner)this.changeOfPlay.recall(transition,spots,
        forwards.filter(b=>!pinned?.has(b.id) && this.canRecover(b)),this.frame.bodies.filter(b=>b.side!==s),owner,d,this.skatingTime);
      if(retreat){
        spots.set(retreat.anchor.id,retreat.depth);
        if(retreat.high)spots.set(retreat.high.id,retreat.inside);
      }
    }
    if(!runner)this.rush.reset();
    // The carrier, first pressure, pass reception and loose-puck races
    // retain their routes. Coverage, board ties and changes run afterwards.
    const supportSide=owner?.side ?? (this.flight?.kind==="pass"?this.flight.side:undefined);
    let manual:Map<string,import("./benchShape").Station>|undefined;
    if(supportSide!==undefined && !owner?.goalie && this.frame.delayedOffside===undefined && (this.stations[0].size || this.stations[1].size)){
      const counts=this.counts().map((n,i)=>n+Number(this.pullGoalie[i]));
      for(const s of [0,1]){
        const format=counts[s]+"v"+counts[1-s];
        const assigned=this.stations[s].get(format);
        if(!assigned)continue;
        const d=this.direction(s), attacking=supportSide===s;
        if(attacking)manual=this.manualStations[s].get(format);
        for(const [id,station] of assigned){
          const target=spots.get(id);
          if(!target || id===owner?.id || id===this.flight?.target || id===wallOutlet || chasing.includes(id) ||
             this.changing.includes(id) || this.battles.recovery.has(id))continue;
          if(!attacking && (puck.x*d < -RINK.blueLine && target.x*d < -22 && Math.abs(target.z)<2.2 ||
             this.teams[s].tactics.markPlayer && this.player(id).pos==="D"))continue;
          spots.set(id,shapeSupport(target,station,d,puck.x*d,attacking,format!=="5v5"));
        }
      }
    }
    const flight=this.flight;
    const rebound=flight?.kind==="loose" && this.skatingTime<=this.reboundUntil && this.player(flight.shooter).pos==="G";
    const offence=owner?.side ?? (flight?.shot || flight?.kind==="pass"?flight.side:
      rebound && flight?1-flight.side:undefined);
    // On the advantage, keep high and wall stations intact while the
    // lower unit reads a screen, a diagonal cut or a real pad rebound.
    const advantage=offence!==undefined && strength[offence]>strength[1-offence] ? powerPlay:undefined;
    if(offence!==undefined && (strength[0]===strength[1] || advantage || rebound || flight?.shot) &&
       puck.x*this.direction(offence)>RINK.blueLine && !owner?.goalie){
      const line=this.actualLine[offence],plan=this.attackPlan(offence,line);
      this.frame.slotRead=this.slot.plan({
        runner,rushWing:owner?this.entry.wing(owner.id):0,
        returnRunner:owner && !advantage && plan==="auto" && !this.cycle && !runner &&
          this.receivedFeed?.receiver===owner.id && this.skatingTime-this.receivedFeed.at<1.25
          ? this.touches.at(-2) : undefined,
        mode:rebound?"rebound":flight?.shot?"shot":flight?.kind==="pass"?"pass":"carry",
        attack:offence,dir:this.direction(offence),side:side(puck.z),players:this.frame.bodies,
        spots,puck,flight,owner:owner?.id,receiver:flight?.target,wallOutlet,pressers:chasing,
        retrievers:this.retrievers,powerPlay:advantage,manual,
        allowScreen:!!advantage || strength[offence]>=strength[1-offence] && plan!=="wide" && plan!=="high",
        markPlayer:this.teams[1-offence].tactics.markPlayer,
        isDefender:id=>this.player(id).pos==="D",isScreen:id=>this.roleFor(offence,line,id)==="screen",
        unavailable:b=>this.changing.includes(b.id) || this.battles.recovery.has(b.id) ||
          !!rebound && !this.canRecover(b),
        blade:b=>this.blade(b)
      });
    }else{
      this.frame.slotRead=undefined;
      this.slot.reset();
    }
    this.frame.cutting=undefined;
    // Start the third man's route before the catch. Keep his chosen side
    // stable through the pass. A change, lost puck or new call cancels it.
    if(offence!==undefined && !this.penalties.length && !this.pullGoalie.some(Boolean) &&
       !this.cycle && !runner && !this.changing[offence] && !this.boardContact && !this.frame.duel &&
       this.frame.delayedOffside===undefined && this.benchOrders[offence].points!=="exchange" &&
       !this.assignedOnIce(offence) && !owner?.goalie &&
       puck.x*this.direction(offence)>RINK.blueLine && (owner||flight?.kind==="pass")){
      const d=this.direction(offence),line=this.actualLine[offence];
      const free=(b:SkaterBody)=>!this.battles.recovery.has(b.id) &&
        this.player(b.id).pos!=="D" && this.roleFor(offence,line,b.id)!=="screen" &&
        !(this.frame.slotRead?.finisher===b.id && b.x*d>21 && Math.abs(b.z)<3.5) &&
        b.id!==wallOutlet && !this.changing.includes(b.id);
      if(flight?.kind==="pass" && flight!==this.thirdPass){
        this.thirdPass=flight;
        const via=this.frame.bodies.find(b=>b.id===flight.target && b.side===offence && !b.goalie);
        this.third=via ? openThird(this.frame.bodies,flight.shooter,via,d,this.skatingTime,
          this.attackPlan(offence,line),free) : undefined;
      }
      const move=this.third;
      if(move){
        const cutter=this.frame.bodies.find(b=>b.side===offence && b.id===move.runner);
        if(this.skatingTime>=move.until || !cutter || !free(cutter) ||
           (owner && (move.via!==owner.id || this.receivedFeed?.receiver!==owner.id)) ||
           this.frame.bodies.some(b=>b!==cutter && Math.hypot(b.x-move.spot.x,b.z-move.spot.z)<1.07)){
          this.third=undefined;
        }else{
          spots.set(cutter.id,{...move.spot});
          this.frame.routes={[cutter.id]:move.role};
        }
      }
    }else{
      this.third=undefined;
      this.thirdPass=undefined;
    }
    const hunt=this.pursuit;
    if(hunt){
      const d=this.direction(hunt.side);
      if(this.skatingTime>hunt.until || this.penalties.length || this.pullGoalie.some(Boolean) ||
        owner?.side===hunt.side || owner?.goalie || this.frame.delayedOffside!==undefined ||
        this.flight?.shot || this.flight?.kind==="pass" || this.flight?.kind==="clear" ||
        puck.x*d<0 || (owner && (owner.x*d<13 || Math.abs(owner.z)<5)) ||
        this.assignedOnIce(hunt.side))this.pursuit=undefined;
      else if(!this.frame.duel && !this.boardContact){
        const unit=this.frame.bodies.filter(b=>!b.goalie && b.side===hunt.side &&
          !this.changing.includes(b.id) && !this.battles.recovery.has(b.id));
        this.frame.routes=chaseDump(hunt,unit,spots,d,puck,this.currentForecheck(hunt.side),owner,this.retrievers[hunt.side]);
      }
    }
    const play=this.cycle;
    if(play) {
      const d=this.direction(play.side);
      if(!this.canExchange(play.side) || offence!==play.side || puck.x*d<RINK.blueLine ||
         this.battles.recovery.has(play.cutter) || this.battles.recovery.has(play.cover) ||
         !routeExchange(play,spots,d,this.frame.bodies,owner?.id,flight?.target,this.skatingTime))
        this.cycle=undefined;
      else this.frame.cutting=play.cutter;
    }
    // Read a possession along the goal line before the actual check.
    // Called routes and assignments retain priority on both sides.
    if(owner && !owner.goalie && !owner.missingStick && !play && !runner && !this.third && !hunt &&
       !this.wrist && !this.pendingPass && !flight && !this.boardContact && !this.frame.duel &&
       !this.penalties.length && !this.pullGoalie.some(Boolean) && this.frame.delayedOffside===undefined &&
       (this.time<3600 || !this.overtime.three) && !this.changing.some(Boolean) &&
       !this.assignedOnIce(owner.side) && !this.assignedOnIce(1-owner.side) &&
       this.attackPlan(owner.side,this.actualLine[owner.side])!=="high"){
      const read=this.frame.slotRead;
      const rotation=this.lowPlay=readLowPlay({
        carrier:owner,players:this.frame.bodies,spots,dir:this.direction(owner.side),wing:side(owner.z),
        defender:id=>this.player(id).pos==="D",previous:this.lowPlay,occupied:read?.finisher,marker:read?.marker,
        unavailable:b=>b.id===wallOutlet || b.id===read?.farPost || chasing.includes(b.id) ||
          this.battles.recovery.has(b.id) || !!this.frame.routes?.[b.id] ||
          (b.side!==owner.side && !!this.teams[b.side].tactics.markPlayer)
      });
      if(rotation){
        const {far,high,cover}=rotation;
        const roles:Record<string,import("./unitPlay").UnitRoute>={...this.frame.routes};
        if(far)roles[far]="slip";
        if(high)roles[high]="trail";
        if(cover)roles[cover]="seal";
        this.frame.routes=roles;
      }
    }else this.lowPlay=undefined;
    const tie=this.boardContact;
    if(tie?.outlet && tie.lane && owner?.id===tie.carrier && this.skatingTime<tie.until){
      spots.set(owner.id,{x:owner.x,z:owner.z});
      spots.set(tie.hitter,{x:owner.x,z:owner.z});
      spots.set(tie.outlet,tie.lane);
    }
    return spots;
  }
  /**
   * Where the puck carrier skates. Through the neutral zone he attacks a
   * lane and swings wide around a defender in his way; in the offensive zone
   * he alternates between driving the net, walking the half-wall and a low
   * cycle below the dots, so possession looks like real zone time.
   */
  private carrierRoute(owner: SkaterBody, d: number, lane: number): Dot {
    const adv = owner.x * d;
    const z = owner.z;
    const isD = this.player(owner.id).pos === "D";
    const wall = z >= 0 ? 1 : -1;
    const at = (x: number, zz: number): Dot => ({
      x: clamp(x, -28, 28),
      z: clamp(zz, -RINK.halfWidth + 1, RINK.halfWidth - 1),
    });
    const blocker = this.frame.bodies
      .filter((b) => b.side !== owner.side && !b.goalie)
      .map((b) => ({ b, ahead: (b.x - owner.x) * d, side: b.z - z }))
      .filter((o) => o.ahead > 0 && o.ahead < 7 && Math.abs(o.side) < 3.2)
      .sort((a, b) => a.ahead - b.ahead)[0];
    if (adv < RINK.blueLine) {
      // On a regroup the puck carrier curls at the line until teammates
      // clear the zone. A late read at speed can still result in offside.
      if (adv > RINK.blueLine - 4 && this.frame.bodies.some(b => b.side === owner.side &&
          b !== owner && !b.goalie && b.x*d > RINK.blueLine + .32)) {
        return at(d * (RINK.blueLine - 2.1), clamp(z + (z > 0 ? -3 : 3), -10, 10));
      }
      // Breakout and neutral zone: carry with speed, step around a defender.
      const dodge = blocker ? (blocker.side >= 0 ? -1 : 1) * 4.5 : 0;
      const laneZ = Math.abs(z) < 2 ? wall * lane * 0.7 : z * 0.95;
      return at(owner.x + d * 9, laneZ + dodge);
    }
    if(this.quickRelease?.id===owner.id && this.skatingTime<=this.quickRelease.until) {
      // Square to the net for a catch-and-shoot instead of immediately
      // turning back up the wall just as the pass reaches the blade.
      return at(d*Math.min(24.4,adv+1.85),z*.63);
    }
    const plan=this.attackPlan(owner.side,this.actualLine[owner.side]);
    const setPlay=!this.penalties.length && !this.pullGoalie.some(Boolean) &&
      !this.assignedOnIce(owner.side) && !this.entry.active(owner.id) &&
      !this.cycle && !this.boardContact && !this.netCycle && this.entry.settled(owner.side,this.skatingTime);
    if(setPlay && !isD && blocker && adv>14 && adv<22 && Math.abs(z)>4.4 &&
       this.touches.length<5 && plan!=="slot"){
      // Curl up the half wall when the route inside has closed. The
      // return towards the blue line gives the weak side time to rotate.
      const hold=plan==="high" || plan==="wide" || this.style(owner.side,this.actualLine[owner.side])==="cycle";
      if(hold || blocker.ahead<3.6)return at(d*(hold?15.7:17.2),wall*(plan==="wide"?10.4:8.25));
    }
    if(setPlay && isD && adv<RINK.dotX-3 && (plan==="high" || plan==="wide")){
      const sweep=clamp(-z*.62,-4.8,4.8);
      return at(d*(plan==="high"?12.9:15.1),plan==="high"?sweep:wall*7.9);
    }
    if (isD && adv < RINK.dotX - 3) {
      // Defenceman with the puck at the point: walk the line for a lane.
      return at(d * 16.5, Math.sin(this.skatingTime * 0.55 + owner.x) * 6);
    }
    const cut=this.entry.target(owner,d);
    if(cut)return cut;
    if (!this.netCycle && !isD && adv>19 && Math.abs(z)>5 &&
        (blocker || adv>23) && this.frame.carrierId===owner.id)
      this.netCycle={id:owner.id,wing:wall,crossed:false};
    const cycle=this.netCycle;
    if(cycle?.id===owner.id){
      if(adv>27.3)cycle.crossed=true;
      if(!cycle.crossed)return at(d*28.4,cycle.wing*3.5);
      if(z*cycle.wing> -3.3)return at(d*28.4,-cycle.wing*4.1);
      if(adv>25)return at(d*23,-cycle.wing*4);
      this.netCycle=undefined;
    }
    // On a clean break cut across the keeper's centreline with speed.
    if(!isD && adv>14 && adv<24 && Math.abs(z)<7 && !blocker &&
      !this.frame.bodies.some(b=>b.side!==owner.side && !b.goalie && (b.x-owner.x)*d>0 && Math.abs(b.z-z)<5))
      return at(d*24.1,-wall*(adv>20?1.8:.75));
    if (adv > 22 && adv < 26 && Math.abs(z)<3) return at(d*24.4,z*.86);
    if (adv > 24) return at(d * 21.5, z * .52);
    if (!blocker) return at(d * 22.4, z * .38);
    if (Math.abs(z) > 6 && blocker.ahead < 3.5)
      return at(d * 25.8, wall * 6.8);
    return at(owner.x + d * 4, z + (blocker.side >= 0 ? -4.2 : 4.2));
  }
  /** Goalie depth and angle: square to the puck, deeper when it is close. */
  private goalieSpot(b: SkaterBody, puck: { x: number; z: number }): Dot {
    const dir = this.direction(b.side);
    const netX = -dir * RINK.goalLine;
    const toPuckX = puck.x - netX;
    // Read a pass moving across the slot, then set the feet for the shot.
    const pass=this.flight?.kind==="pass" && this.flight.side!==b.side ? this.flight : undefined;
    const depth=toPuckX*dir;
    const goalie=this.player(b.id);
    const positioning=goalie.attributes.goaliePosition??70;
    const mask=screenSide(b,puck,this.frame.bodies,dir,b.keeperLook??0);
    b.keeperLook=mask;
    const seam=pass && depth<15 && depth>.3 ?
      seamRead(depth,puck.z,pass,dir,positioning,mask,pass.releasePoint?.z) : undefined;
    const toPuckZ=seam?.z??puck.z;
    const distance=Math.hypot(seam?.depth??depth,toPuckZ);
    const shot=this.flight;
    if(shot?.shot && shot.side!==b.side && shot.vx*dir<0 && toPuckX*dir>0){
      // Hold depth after the release. On a long flight there is time for a
      // lateral set; at point-blank range the keeper must play from his stance.
      const arrival=(b.x-puck.x)/shot.vx;
      if(arrival<1)return {x:b.x,z:arrival<=0?b.z:shotSet(b,puck,shot,goalie.attributes.reflexes??75)};
    }
    if(shot?.kind==="loose" && shot.shooter===b.id && this.skatingTime<=this.reboundUntil &&
       depth>.1 && depth<6.5 && (b.x-netX)*dir>.15){
      const age=2.5-(this.reboundUntil-this.skatingTime);
      if(age<=.65){
        const track=reboundSet(depth,puck.z,shot,dir,b.z,age,positioning);
        return {x:netX+dir*track.out,z:track.z};
      }
    }
    if(this.canPlayBehindNet(b,puck)){
      return skaterNetRoute(b,{x:puck.x,z:puck.z});
    }
    if((b.x-netX)*dir<.15) return skaterNetRoute(b,{x:netX+dir*.95,z:clamp(puck.z,-.76,.76)});
    const carrier=this.frame.bodies.find(o=>o.id===this.owner);
    const threat=carrier && carrier.side!==b.side && toPuckX*dir>0;
    // Challenge a central rush, then retreat as the carrier enters the crease.
    const centrality=1-clamp(Math.abs(toPuckZ)/8,0,1);
    const challenge=threat ? centrality*clamp((distance-2.5)/4,0,1)*clamp((18-distance)/6,0,1) : 0;
    const cross=seam?.transfer??0;
    // Match the rush before it reaches the paint. Leave space for a
    // lateral push if a weak-side receiver opens up near the far post.
    const backdoor=threat && distance<12 && this.frame.bodies.some(o=>o.side!==b.side &&
      !o.goalie && o!==carrier && (o.x-netX)*dir>.2 && (o.x-netX)*dir<4.2 &&
      o.z*toPuckZ<0 && Math.abs(o.z)<4.4);
    const inches=(measurements as Record<string,number[]>)[goalie.externalId??0]?.[0]??74;
    const takeIce=challengeDepth(inches,goalie.archetype,positioning,!!backdoor);
    const out=.83+.55*clamp((distance-2)/11,0,1)+challenge*takeIce-.34*cross;
    const set=creaseAngle(seam?.depth??depth,toPuckZ,out,b.z);
    const shade=-dir*.19*mask*(1-cross)*clamp((depth-.45)/2,0,1);
    const push=clamp((depth-.3)/2.1,0,1);
    return {x:netX+dir*set.out,z:clamp(set.z+shade+.22*cross*push*Math.sign(toPuckZ),-1.09,1.09)};
  }
  private canPlayBehindNet(keeper:SkaterBody,puck:Dot){
    if(this.owner || this.flight?.shot || this.flight?.kind==="pass" || this.frame.puck.y>.22 ||
      this.flight?.icingSide!==undefined || this.frame.delayedOffside!==undefined) return false;
    const behind=-this.direction(keeper.side)*puck.x-RINK.goalLine;
    return behind>.4 && Math.abs(puck.z)<3.3+behind*.24 &&
      !this.frame.bodies.some(b=>b.side!==keeper.side && Math.hypot(b.x-puck.x,b.z-puck.z)<4.8);
  }

  private goalieOutlet(keeper:SkaterBody,puck:Dot){
    const teammates=this.frame.bodies.filter(b=>!b.goalie && b.side===keeper.side &&
      Math.hypot(b.x-puck.x,b.z-puck.z)>2 && Math.hypot(b.x-puck.x,b.z-puck.z)<15 &&
      !netContact(puck,b) && !this.frame.bodies.some(o=>o.side!==keeper.side && closestOnPath(puck,b,o).gap<.95));
    const target=teammates.sort((a,b)=>Math.hypot(a.x-puck.x,a.z-puck.z)-Math.hypot(b.x-puck.x,b.z-puck.z))[0];
    if(!target) return;
    const blade=this.blade(target), dx=blade.x-puck.x,dz=blade.z-puck.z,dist=Math.hypot(dx,dz);
    if(dist<.1 || netContact(puck,blade)) return;
    this.flight={vx:dx*8/dist,vz:dz*8/dist,remaining:dist/8+.5,shooter:keeper.id,side:keeper.side,
      kind:"pass",target:target.id,fromDefensiveZone:true,shot:false};
    this.changeOfPlay.reset();
    this.touches=[keeper.id];
    this.swing=0;this.lastExchange=-Infinity;
    this.cue("pass",keeper.id,target.id,blade);
  }
  /** Hockey skating: momentum, limited acceleration and hard stops. */
  private skate(b: SkaterBody, tx: number, tz: number, top: number, dt: number) {
    if (!b.goalie) ({ x: tx, z: tz } = skaterNetRoute(b, { x: tx, z: tz }));
    const pin=this.boardContact;
    if(pin && (b.id===pin.carrier || b.id===pin.hitter) && this.skatingTime<pin.until){
      // Players keep their edges against the wall until one shoulder comes free.
      const recover=clamp(1-(pin.until-this.skatingTime)/.52,0,1);
      top*=.19+.81*recover*recover;
    }
    const dx = tx - b.x,
      dz = tz - b.z,
      distance = Math.hypot(dx, dz);
    // Ease into the spot instead of overshooting it.
    top *= 1+(this.confidence.get(b.id)??0)*.009;
    const radius=b.goalie?.019:.115;
    const speed=distance>radius?Math.min(top,Math.sqrt(2*(b.goalie?11.2:10.85)*distance),distance*(b.goalie?7.2:3.95)):0;
    const wantX = distance>radius ? (dx / distance) * speed : 0;
    const wantZ = distance>radius ? (dz / distance) * speed : 0;
    const current = Math.hypot(b.vx, b.vz);
    const fight=this.frame.duel;
    const startX=b.vx,startZ=b.vz;
    let ax=wantX-startX,az=wantZ-startZ;
    if (b.goalie) {
      // The goalie's shuffle and lateral slide have their own push budget.
      const braking = wantX*startX + wantZ*startZ < current*current*.6;
      const scale = Math.min(1,(braking?21.8:16.5)*dt/Math.max(.00001,Math.hypot(ax,az)));
      ax*=scale; az*=scale;
    } else {
      const motor=this.drives.get(b.id)!;
      if(pin && (b.id===pin.carrier || b.id===pin.hitter) && this.skatingTime<pin.until)
        motor.brace(this.skatingTime,b.id===pin.carrier?.95:.76);
      if(fight && (b.id===fight.inside || b.id===fight.outside)){
        const squeezed=b.id===fight.inside?fight.counter:fight.drive;
        const pressure=.46*fight.lean+.22*Math.min(1,fight.age/.55)+.35*squeezed;
        motor.brace(this.skatingTime,pressure*(1-.45*(fight.exitLoad??0)));
      }
      motor.steer(b,current,wantX,wantZ,top,dt,this.skatingTime);
      ax=motor.ax; az=motor.az;
    }
    // Both skaters already spent part of this step's edge force pushing.
    // A full steering correction here would cancel the pad impulse before
    // either body could move. Keep the outside edge free for a rollout.
    if(fight && (b.id===fight.inside||b.id===fight.outside)){
      const {nx,nz,drive,counter,lean}=fight;
      const pressure=b.id===fight.inside?counter:drive;
      const release=fight.zone==="screen" && !this.owner && (!this.flight||this.flight.kind==="loose") && inScramble(this.frame.puck);
      const locked=clamp(.19*lean+.24*(counter+drive)+.46*pressure,0,release?.28:.91);
      const normal=(ax*nx+az*nz)*locked;
      const cross=(az*nx-ax*nz)*locked*(1-(fight.exitLoad??0))*.43;
      ax-=nx*normal-nz*cross;
      az-=nz*normal+nx*cross;
    }
    b.vx += ax;
    b.vz += az;
    // Recover an edge before steering back toward the loose puck.
    const stagger=(this.battles.recovery.get(b.id)??0)-this.skatingTime;
    if(stagger>0 && !b.missingStick){
      const q=clamp(stagger/.42,0,1);
      const unable=q*q*(3-2*q)*.94;
      b.vx-=ax*unable;b.vz-=az*unable;
    }
    // Integrate a push across the tick instead of giving the skater the
    // end speed for the entire step. Preserve existing stopping distances.
    const building=!b.goalie && b.vx*b.vx+b.vz*b.vz>current*current;
    const intended = { x: b.x + (building?(startX+b.vx)*.5:b.vx) * dt,
      z: b.z + (building?(startZ+b.vz)*.5:b.vz) * dt };
    const net = clearSkaterNet(b, intended);
    if (net !== intended) {
      b.vx = (net.x-b.x)/dt;
      b.vz = (net.z-b.z)/dt;
    }
    const { x: nextX, z: nextZ } = net;
    const pinned=fight?.zone==="boards" && b.id===fight.outside;
    const inside = insideRink(nextX, nextZ, pinned?.47:.68);
    b.x = inside.x;
    b.z = inside.z;
    const penetration = Math.hypot(nextX-b.x, nextZ-b.z);
    if (penetration > 0) {
      const nx = (nextX-b.x) / penetration, nz = (nextZ-b.z) / penetration;
      const intoBoards = Math.max(0, b.vx*nx + b.vz*nz);
      b.vx -= intoBoards*nx;
      b.vz -= intoBoards*nz;
    }
    if(!b.goalie)b.push = building && dt>0
      ? clamp((Math.hypot(b.vx,b.vz)-current)/(dt*6.8),0,1) : 0;
  }
  private blade(b: SkaterBody): Dot {
    if(b.creaseReach && !this.owner && (!this.flight || this.flight.kind==="loose"))
      return b.creaseReach.blade;
    const speed=Math.hypot(b.vx,b.vz);
    let fx=speed>.45 ? b.vx/speed : this.direction(b.side), fz=speed>.45 ? b.vz/speed : 0;
    // Open the blade toward the net during a called cut. The passer leads
    // this same pocket, so the feed does not trail a lateral skating stride.
    const cut=this.cycle;
    if(cut?.called && cut.cutter===b.id && b.id!==this.owner){
      const d=this.direction(b.side);
      const turn=clamp((this.skatingTime-cut.start)*1.6,0,.85)*clamp((b.x*d-13)/5,0,1);
      const a=Math.atan2(fz,fx),goal=Math.atan2(-b.z,d*RINK.goalLine-b.x);
      const bearing=a+Math.atan2(Math.sin(goal-a),Math.cos(goal-a))*turn;
      fx=Math.cos(bearing);fz=Math.sin(bearing);
    }
    const hand=this.stickSides.get(b.id)!;
    let lateral=-hand*(.63+.065*Math.sin(this.skatingTime*6+hash(b.id)*6));
    if(b.id===this.owner && !this.wrist){
      // On a close lateral cut carry the puck across the skates, onto the backhand.
      lateral+=hand*1.03*this.backhandWeight(b);
    }
    let reach=.43;
    if(this.wrist?.shooter===b.id && !this.wrist.quick){
      const age=WRIST_RELEASE+this.skatingTime-this.wrist.at;
      reach+=age<WRIST_LOAD ? -.22*clamp(age/WRIST_LOAD,0,1) :
        -.22+.63*clamp((age-WRIST_LOAD)/(WRIST_RELEASE-WRIST_LOAD),0,1);
    }
    let x=b.x+fx*reach-fz*lateral,z=b.z+fz*reach+fx*lateral;
    const offer=this.pendingPass?.target===b.id?this.pendingPass.offer:
      this.flight?.kind==="pass" && this.flight.target===b.id?this.flight.offer:undefined;
    if(offer && !b.brace && b.id!==this.owner){
      const blend=this.pendingPass?clamp(1-(this.pendingPass.at-this.skatingTime)/.2,0,1):1;
      const angle=Math.atan2(z-b.z,x-b.x),arc=Math.atan2(offer.z,offer.x)-angle;
      const bearing=angle+blend*Math.atan2(Math.sin(arc),Math.cos(arc));
      const span=(1-blend)*Math.hypot(x-b.x,z-b.z)+blend*Math.hypot(offer.x,offer.z);
      x=b.x+Math.cos(bearing)*span;
      z=b.z+Math.sin(bearing)*span;
    }
    if(b.brace && b.id!==this.owner){
      const offset=blockReach(b.brace);
      x+=(b.x+offset.x-x)*b.brace.weight;
      z+=(b.z+offset.z-z)*b.brace.weight;
    }
    return {x,z};
  }
  private backhandWeight(b:SkaterBody){
    const d=this.direction(b.side);
    return clamp((b.x*d-18)/5,0,1)*clamp(1-Math.abs(b.z)/5,0,1)*
      clamp((b.vz*d*this.stickSides.get(b.id)!-.25)/1.9,0,1);
  }
  private meetPass(receiver: SkaterBody): Dot {
    const f=this.flight!, puck=this.frame.puck, blade=this.blade(receiver);
    const speed=Math.max(.1,Math.hypot(f.vx,f.vz));
    // Meet the flight at the first reachable point, allowing for the receiver's glide.
    let x=puck.x,z=puck.z;
    for(let t=.08;t<=1.68;t+=.08){
      const travel=t*Math.max(0,1-.5*(ICE_DRAG/speed+.12)*t);
      x=puck.x+f.vx*travel; z=puck.z+f.vz*travel;
      const glide=Math.min(t,.35);
      if(Math.hypot(x-blade.x-receiver.vx*glide,z-blade.z-receiver.vz*glide)<.38+5*t) break;
    }
    return this.retrievalSpot(receiver,{x,z});
  }
  private retrievalSpot(b: SkaterBody, puck: Dot): Dot {
    const blade = this.blade(b);
    return insideRink(puck.x - (blade.x - b.x), puck.z - (blade.z - b.z), .68);
  }

  private takePuck(b: SkaterBody, passer?: string, contact: Dot = this.frame.puck, reception?:SpatialCue["reception"], at:Dot=b) {
    if(b.missingStick)return;
    // Do not keep a locked skate or a blocking blade on a new owner.
    for(const o of this.frame.bodies)if(o.brace && o.side===b.side)o.brace=undefined;
    this.netCycle=undefined;
    // A real recovery ends the rebound chance. A turnover after a
    // controlled breakout is a fresh play even if the old timer is live.
    const secondChance=this.skatingTime<=this.reboundUntil && !passer && !b.goalie &&
      b.x*this.direction(b.side)>RINK.goalLine-8 && Math.abs(b.z)<7;
    if(!secondChance)this.reboundUntil=-1;
    this.quickRelease=undefined;
    const pass=this.flight;
    // A short-lived advantage from shifting the defence on a completed
    // pass. Losing the puck or settling into a cycle closes that window.
    this.receivedFeed=undefined;
    if(passer && pass?.side===b.side && pass.kind==="pass" && pass.target===b.id &&
       pass.releasePoint && reception?.contact==="trap" && contact.x*this.direction(b.side)>12){
      const cross=clamp(Math.abs(contact.z-pass.releasePoint.z)/7,0,1);
      const ability=this.creation.get(passer)??0;
      this.receivedFeed={receiver:b.id,at:this.skatingTime,quality:(.30+.7*cross)*(.48+.52*ability)};
      const route=finishRoute(pass.releasePoint,contact,this.direction(b.side),this.touches.at(-2)===b.id);
      if(route && Math.hypot(pass.vx,pass.vz)>5)
        this.quickRelease={id:b.id,until:this.skatingTime+.38};
    }
    if(this.cycle?.called && !this.cycle.controlled && b.id===this.cycle.wall && b.side===this.cycle.side){
      this.cycle.controlled=true;
      const review=this.result.planReview?.[b.side];
      if(review)review.wallControls=(review.wallControls??0)+1;
    }
    if(this.cycle?.returning && this.cycle.cutter===b.id && passer===this.cycle.wall &&
       this.canExchange(b.side) && reception?.contact==="trap" && contact.x*this.direction(b.side)>17.6 &&
       // Match returnLane's 4.5 m pocket. On the outside edge the blade
       // can be outside the shooter's skates even on a clean trap.
       (Math.abs(contact.z)<4.5 || Math.abs(b.z)<4.3 && Math.abs(contact.z)<4.95)){
      this.quickRelease={id:b.id,until:this.skatingTime+.44,offCut:true,called:this.cycle.called};
      const review=this.result.planReview?.[b.side];
      if(this.cycle.called && review)review.catches++;
    }
    if(passer && this.flight?.side===b.side && this.flight.fromDefensiveZone &&
        contact.x*this.direction(b.side)>-RINK.blueLine && this.shift[1-b.side]) this.shift[1-b.side]!.exitsAgainst++;
    if (this.lastPossession === 1-b.side && b.x*this.direction(b.side)>RINK.blueLine && this.shift[b.side])
      this.shift[b.side]!.recoveries++;
    if(this.lastPossession===1-b.side) this.centreGuard.reset(this.skatingTime);
    this.lastPossession=b.side;
    if(!b.goalie)this.lastSkaterTouch[b.side]=b.id;
    // A stick steal can change hands after the old owner's carry step.
    // Never replay the old sweep on the receiving player's skeleton.
    this.frame.stickPlay=undefined;
    contact=groundRecovery(contact);
    this.carry.start({x:at.x,z:at.z,vx:b.vx,vz:b.vz},contact,reception);
    this.wrist=undefined;
    this.pendingPass = undefined;
    this.flight = undefined;
    this.owner = b.id;
    this.carryStart={id:b.id,x:b.x*this.direction(b.side)};
    if(passer && pass?.kind==="pass" && pass.side===b.side && pass.target===b.id &&
       reception?.contact==="trap" && contact.x*this.direction(b.side)>RINK.blueLine)this.power.received(b.side);
    b.shooting=undefined;
    this.carryYaw=carryBearing(b,contact,this.stickSides.get(b.id)??1);
    this.changeOfPlay.touch(b,this.skatingTime,!this.penalties.length && !this.pullGoalie.some(Boolean) &&
      this.frame.bodies.length===12 && this.frame.delayedOffside===undefined,
      reception?.contact==="trap" ? passer : undefined,this.result.planReview);
    this.entryLog.possess(b.side);
    this.counterCarrier=undefined;
    const shortHanded=this.penalties.length>0 && this.counts()[b.side]<this.counts()[1-b.side];
    if(shortHanded){
      const d=this.direction(b.side);
      const cover=this.frame.bodies.filter(o=>o.side!==b.side && !o.goalie && (o.x-b.x)*d>1.2);
      if(b.x*d>-2 && cover.length<=1 && this.rng.next()<.45) this.counterCarrier=b.id;
    }
    // On a called exchange the cutter has already presented the blade.
    // Read the shot on the next stride only after a controlled reception.
    if(this.thirdArrival && (this.thirdArrival.runner!==b.id || this.thirdArrival.passer!==passer ||
         reception?.contact!=="trap"))this.thirdArrival=undefined;
    const preparedReturn=this.quickRelease?.id===b.id;
    // Transfer the weight onto the front skate after a moving trap.
    // The first possible release is one physics step after the catch.
    const wallTouch=this.cycle?.called && this.cycle.wall===b.id && passer===this.cycle.cutter &&
      reception?.contact==="trap";
    this.decision = this.skatingTime + (shortHanded ? .14 : preparedReturn ? (this.quickRelease?.offCut?.09:0) : wallTouch ? .09 : passer ? .19 : .35);
    if(secondChance){
      // A set blade can jam a soft rebound quickly. Cushion a hard
      // rebound or recover an edge before trying to snap a loose puck.
      const speed=reception?Math.hypot(reception.vx,reception.vz):0;
      const angle=Math.abs(b.vz)+Math.max(0,-this.direction(b.side)*b.vx);
      this.decision=this.skatingTime+.155+clamp(speed-3,0,9)*.009+clamp(angle-1.6,0,6)*.021;
    }
    if(!preparedReturn && !this.quickRelease && !this.penalties.length && !b.goalie && passer && this.time>=this.nextShot[b.side] &&
       this.skatingTime>this.reboundUntil && this.time<3595){
      const plan=this.attackPlan(b.side,this.actualLine[b.side]);
      if(plan==="auto" || plan==="slot")this.decision+=timeScreen(b,this.frame.bodies,this.direction(b.side));
    }
    this.nextChallenge = this.skatingTime + .28;
    const previous = this.touches.at(-1);
    if (!previous || !this.teams[b.side].players.some(p => p.id === previous)) {
      this.touches = [];
      this.swing=0;this.lastExchange=-Infinity;
    }else if(previous!==b.id && passer===previous && pass?.releasePoint && pass.kind==="pass" && reception?.contact==="trap"){
      // A second clean feed before the defence has recovered leaves an
      // open stick on the weak side. A give-and-go also moves the keeper.
      const shift=clamp(Math.abs(contact.z-pass.releasePoint.z)/6,0,1);
      // Moving it through a third stick changes the passing angle. A
      // return to the same shooter is easier to track on the same line.
      const returnFeed=this.touches.at(-2)===b.id;
      const recover=clamp((6-(this.skatingTime-this.lastExchange))/3.5,0,1);
      const turn=returnFeed ? .34+.29*shift : .97;
      this.swing=Math.min(2,this.swing*recover*turn+.72+.28*shift);
      this.lastExchange=this.skatingTime;
    }
    if (this.touches.at(-1) !== b.id) this.touches.push(b.id);
    const point={x:contact.x,z:contact.z};
    Object.assign(this.frame.puck,point,{y:PUCK_ICE_Y,spin:0});
    if (passer || reception) this.cue("receive",b.id,passer,{...point,reception});
  }

  private snapShaft(b:SkaterBody,broken:BrokenShaft){
    this.frame.brokenShaft=broken;
    b.missingStick=true;
    this.battles.recovery.set(b.id,this.skatingTime+90);
    this.cue("stick-break",b.id,undefined,{x:broken.x,z:broken.z,
      release:broken.mode==="battle"?undefined:broken.mode});
  }
  private replaceShaft(restart=false){
    const f=this.frame,broken=f.brokenShaft;
    if(!broken)return;
    const b=f.bodies.find(p=>p.id===broken.id);
    // Keep the loose pieces on the ice after a bench exchange. Only
    // remove them at a dead puck, never while a shot is still live.
    const clear=restart || f.stoppage && (f.stoppage.phase==="lineup" ||
      f.stoppage.phase==="drop" || f.stoppage.t>1.3);
    const received=b && f.tick-broken.tick>9 &&
      Math.abs(b.x-BENCH.centerX[b.side])<5.4 && b.z<-RINK.boardsZ+1.6;
    if(clear || received || !b){
      if(b?.missingStick || !b)this.battles.recovery.delete(broken.id);
      if(b)b.missingStick=undefined;
      if(clear)f.brokenShaft=undefined;
    }
  }
  private canRecover(b: SkaterBody) {
    if(b.missingStick)return false;
    if((this.battles.recovery.get(b.id)??0)>this.skatingTime)return false;
    const pin=this.boardContact;
    if (pin && this.skatingTime < pin.until && (b.id===pin.hitter || b.id===pin.carrier)) return false;
    return this.lastRelease?.id !== b.id || this.skatingTime >= this.lastRelease.until;
  }

  private releasePuck(b: SkaterBody) {
    this.quickRelease=undefined;
    this.receivedFeed=undefined;
    this.netCycle=undefined;
    this.owner = "";
    this.frame.stickPlay=undefined;
    this.wrist=undefined;
    this.pendingPass = undefined;
    this.lastRelease = { id: b.id, until: this.skatingTime + .36 };
  }
  private faceoff(dot: Dot = CENTER_DOT) {
    // Every restart clears debris and returns a stick. A match with cutscenes
    // disabled goes straight to the draw, skipping every lineup animation.
    this.replaceShaft(true);
    this.power.clear();
    this.third=this.thirdPass=this.thirdArrival=undefined;
    this.centreGuard.reset();
    this.pursuit=this.carryStart=undefined;
    this.entryLog.clear();
    this.coverAttempt=undefined;
    for(const b of this.frame.bodies){b.brace=undefined;b.creaseReach=undefined;}
    this.support.reset();
    this.rush.reset();
    this.cycle=undefined;
    this.frame.cutting=undefined;
    this.frame.routes=undefined;
    this.entry.reset();
    this.frame.strike=this.frame.tipPlay=undefined;
    this.retrievers.length=0;
    for(const shape of this.outlets)shape.reset();
    this.slot.reset();
    for(const motor of this.drives.values())motor.reset();
    this.battles.clear();this.frame.duel=undefined;this.frame.wallRead=undefined;this.frame.contest=undefined;
    this.playAnchor=undefined;
    this.netBattle=undefined;
    this.boardContact=undefined;
    this.reboundUntil=-1;
    this.quickRelease=undefined;
    this.flight = undefined;
    this.frame.stickPlay=undefined;
    this.wrist=undefined;
    this.pendingPass = undefined;
    this.lastRelease = undefined;
    this.counterCarrier=undefined;
    this.nextChallenge = this.skatingTime + .55;
    this.owner = "";
    this.touches = [];
    this.changeOfPlay.reset();
    this.swing=0;this.lastExchange=-Infinity;
    this.receivedFeed=undefined;
    this.frame.delayedOffside = undefined;
    this.frame.passTarget=undefined;
    // A feed released on the horn belongs to the old shift. A new
    // centre-ice formation cannot inherit its blade pose or receiver.
    this.frame.passPlay=this.frame.chipPlay=undefined;
    this.frame.slotRead=undefined;
    this.looseAnchor = undefined;
    this.frame.dot = { ...dot };
    this.frame.puck = { x: dot.x, y: 0.12, z: dot.z };
    const spots = this.formation(dot);
    this.frame.bodies.forEach((b) => {
      const spot = spots.get(b.id)!;
      b.x = spot.x;
      b.z = spot.z;
      b.vx = b.vz = 0;
      if(!b.goalie)b.push=0;
    });
    const drawRating=(side:number)=>{
      const centre=this.player(this.drawTaker(side)!.id);
      return (centre.attributes.faceoffs??70)-centre.fatigue*.10;
    };
    const odds=clamp(.5+(drawRating(0)-drawRating(1))*.007,.30,.70);
    const side = this.rng.next() < odds ? 0 : 1;
    this.lastPossession=side;
    const center = this.drawTaker(side)!;
    const opponent = this.drawTaker(1 - side);
    this.lastSkaterTouch.length=0;
    this.lastSkaterTouch[side]=center.id;
    this.owner = center.id;
    this.carryYaw=undefined;
    this.carry.start(center,dot);
    this.frame.carrierId = center.id;
    this.carryStart={id:center.id,x:center.x*this.direction(center.side)};

    this.emit("faceoff", center, "Вбрасывание");
    this.cue("faceoff", center.id, opponent?.id, { x: dot.x, z: dot.z });
    // Sweep a clean win towards a free teammate on the defensive side
    // of the dot. The normal puck flight can still be intercepted.
    const dir=this.direction(side);
    const rivals=this.frame.bodies.filter(b=>b.side!==side && !b.goalie && b!==opponent);
    const support=this.frame.bodies.filter(b=>b.side===side && !b.goalie && b!==center &&
      (b.x-dot.x)*dir<-.7).map(b=>{
        const aim=this.blade(b);
        const space=Math.min(6,...rivals.map(r=>closestOnPath(dot,aim,r).gap));
        const length=Math.hypot(aim.x-dot.x,aim.z-dot.z);
        return {b,aim,space,value:space-length*.15,length};
      }).sort((a,b)=>b.value-a.value)[0];
    const edge=side===0 ? odds : 1-odds;
    if(support && support.space>1.25 && this.rng.next()<.38+.5*edge){
      // A clean draw back counts as a touch. A tied draw below does not.
      this.touches=[center.id];
      if(!this.penalties.length && !this.pullGoalie.some(Boolean) && this.frame.bodies.length===12)
        this.changeOfPlay.reset(center.side);
      this.decision=this.skatingTime+.16;
      this.pendingPass={passer:center.id,target:support.b.id,aim:support.aim,
        drawRival:opponent?.id,at:this.decision,speed:clamp(4.5+support.length*.5,5,8.5)};
    } else {
      // Tied sticks kick the puck sideways; the first reachable blade wins it.
      this.releasePuck(center);
      this.frame.carrierId=undefined;
      this.frame.puck={x:dot.x,y:PUCK_ICE_Y,z:dot.z};
      this.flight={vx:-dir*(.6+this.rng.next()),vz:(this.rng.next()<.5?-1:1)*(2+this.rng.next()*2),
        remaining:.8,shooter:center.id,side,shot:false,kind:"loose"};
      this.decision=this.skatingTime+.45;
    }
  }
  manualOverride(side:number){return this.manualNet[side];}
  /** Change routes on the next step. Personnel still enter via a change or a draw. */
  setPlan(team: Team, orders?: BenchOrders, pull?:boolean) {
    const own = this.teams.find((t) => t.id === team.id);
    if (!own) return;
    own.lines = structuredClone(team.lines);
    own.defense = structuredClone(team.defense);
    own.goalie = team.goalie;
    const changedWindow=own.tactics.emptyNetSeconds!==team.tactics.emptyNetSeconds;
    own.tactics = structuredClone(team.tactics);
    own.specialTeams = structuredClone(team.specialTeams);
    const side=this.teams.indexOf(own);
    if(changedWindow){
      this.manualNet[side]=false;
      if(!team.tactics.emptyNetSeconds && this.autoExtra[side] && pull!==true){
        this.pullGoalie[side]=this.autoExtra[side]=false;
      }
    }
    if(pull!==undefined && pull!==this.pullGoalie[side]){
      this.manualNet[side]=true;
      this.autoExtra[side]=false;
      this.pullGoalie[side]=pull;
    }
    if(orders)this.benchOrders[side]=structuredClone(orders);
    this.stations[side]=compileStations(own,this.benchOrders[side]);
    this.manualStations[side]=compileStations(own,{...this.benchOrders[side],systems:{}});
    this.indexLines(side,own);
    this.shiftShares[side]=resolveIceTime(own).forwards;
    // Redirect a rolling change toward the updated unit without teleporting.
    if(this.rolling[side] && this.regroup?.side!==side)this.rolling[side]=this.plannedUnit(side);
    if(this.frame.stoppage?.phase==="lineup"){
      const current=this.frame.bodies.filter(b=>b.side===side);
      const plan=this.plannedUnit(side);
      if(plan.length!==current.length || current.some(b=>!plan.includes(b.id)))this.refreshDrawUnit(side);
    }
  }
  resume() {
    this.intermission = false;
  }
  /** True while play is stopped for a presentation sequence. */
  get stopped() {
    return !!this.frame.stoppage;
  }
  /**
   * Starts a presentation stoppage, or (without presentation) restarts play
   * immediately exactly as the stoppage would after it ends.
   */
  private stopPlay(
    kind: SpatialStoppage["kind"],
    side: number,
    actor: string,
    dot: Dot,
    finish = false,
  ) {
    this.frame.delayedOffside = undefined;
    this.frame.passTarget=undefined;
    this.frame.slotRead=undefined;
    this.frame.wallRead=undefined;
    this.frame.contest=undefined;
    this.frame.cutting=undefined;
    this.frame.routes=undefined;
    this.third=this.thirdPass=undefined;
    this.cycle=undefined;
    // A skater can finish a change while a long clearance is travelling.
    // Keep the original offender in the stoppage, but cue the on-ice
    // player nearest the puck if he has already left the ice.
    if (kind !== "goal" && (this.presentation || kind === "icing" || kind === "trapped")) {
      const bodies=this.frame.bodies, puck=this.frame.puck;
      const receiver=bodies.find(b=>b.id===actor) ?? bodies.reduce<SkaterBody | undefined>(
        (near,b)=>!near || Math.hypot(b.x-puck.x,b.z-puck.z)<Math.hypot(near.x-puck.x,near.z-puck.z) ? b : near, undefined);
      if (receiver) this.cue("whistle",receiver.id);
    }
    if (!this.presentation) {
      if (finish) return this.finish();
      this.changeAtWhistle(kind, side, dot);
      this.faceoff(dot);
      return;
    }
    this.recordPlay();
    const replay=this.replayFrames?.slice();
    this.coverAttempt=undefined;
    for(const b of this.frame.bodies){b.brace=undefined;b.creaseReach=undefined;}
    if(this.replayFrames)this.replayFrames.length=0;
    this.flight = undefined;
    this.owner = "";
    this.frame.carrierId = undefined;
    // The presentation releases the board pin at the whistle. Restore
    // normal skating clearance before the first frozen broadcast frame.
    for(const body of this.frame.bodies)Object.assign(body,insideRink(body.x,body.z,.68));
    this.finishAfterWhistle = finish;
    const phase = kind === "goal" ? "celebrate" : "whistle";
    this.frame.stoppage = {
      kind,
      phase, replay,
      t: 0,
      length:
        phase === "celebrate"
          ? STOPPAGE_LENGTH.celebrate
          : STOPPAGE_LENGTH.whistle[kind],
      side,
      actor,
      dot: { ...dot },
      variant: hash(`${actor}:${this.result.events.length}`),
    };
  }
  /** One presentation step of a stoppage; the game clock does not move. */
  private stepStoppage(dt: number) {
    const s = this.frame.stoppage!;
    s.t = Math.round((s.t + dt) * 100) / 100;
    if(s.crossing && (s.phase==="review" || s.phase==="celebrate"))
      this.frame.puck=insideNet(s.crossing,s.t+(s.review && s.phase==="celebrate"?7.5:0));
    this.choreograph(s, dt);
    separateSkaters(this.frame.bodies);
    if (s.t < s.length - 1e-6) return;
    if (s.phase === "review") {
      Object.assign(s, s.review === "confirmed"
        ? {phase:"celebrate", t:0, length:STOPPAGE_LENGTH.celebrate}
        : {phase:"whistle", t:0, length:2.2});
      return;
    }
    if (s.phase === "celebrate" || s.phase === "whistle") {
      if (this.finishAfterWhistle) {
        this.frame.stoppage = undefined;
        this.finishAfterWhistle = false;
        this.finish();
        return;
      }
      this.changeAtWhistle(s.kind, s.side,s.dot);
      this.frame.puck = { x: s.dot.x, y: 1.15, z: s.dot.z };
      const spots=this.formation(s.dot);
      let length:number=STOPPAGE_LENGTH.lineup;
      for(const b of this.frame.bodies){
        const target=spots.get(b.id);
        if(target) length=Math.max(length,Math.hypot(target.x-b.x,target.z-b.z)/6.5+1.4);
      }
      Object.assign(s,{phase:"lineup",t:0,length,fight:undefined});
    } else if (s.phase === "lineup") {
      Object.assign(s, { phase: "drop", t: 0, length: STOPPAGE_LENGTH.drop });
    } else {
      this.frame.stoppage = undefined;
      this.finishAfterWhistle = false;
      this.faceoff(s.dot);
    }
  }
  /**
   * Ends a stoppage at once, doing exactly what its end would do. Used when a
   * period ends on the same step, so the order of restarts never differs from
   * a match played without presentation.
   */
  private flushStoppage() {
    const s = this.frame.stoppage;
    if (!s) return;
    const finish = this.finishAfterWhistle;
    this.frame.stoppage = undefined;
    this.finishAfterWhistle = false;
    if (finish) return this.finish();
    this.changeAtWhistle(s.kind, s.side,s.dot);
    this.faceoff(s.dot);
  }
  /** Moves bodies toward presentation targets (no randomness, no statistics). */
  private glide(b: SkaterBody, tx: number, tz: number, maxSpeed: number, dt: number, follow=1.6) {
    if (!b.goalie) ({ x: tx, z: tz } = skaterNetRoute(b, { x: tx, z: tz }));
    const dx = tx - b.x,
      dz = tz - b.z,
      distance = Math.hypot(dx, dz);
    const speed = Math.min(maxSpeed, distance * follow);
    const k = Math.min(1, dt * (follow>2?6.2:3.2));
    b.vx += ((distance > 0.05 ? (dx / distance) * speed : 0) - b.vx) * k;
    b.vz += ((distance > 0.05 ? (dz / distance) * speed : 0) - b.vz) * k;
    const safe = clearSkaterNet(b, { x: b.x + b.vx*dt, z: b.z+b.vz*dt });
    Object.assign(b, insideRink(safe.x, safe.z, .68));
  }
  /** Let players who are coasting away at the whistle steer around the
   * scorer, before the normal shoulder contact solver has to push them
   * apart. Fade out as the raised arms come back down for the embrace. */
  private yieldToScorer(b:SkaterBody,scorer:SkaterBody,s:SpatialStoppage,dt:number){
    const same=b.side===scorer.side;
    const spread=s.reaction==="wings" || s.reaction==="flip";
    const room=(spread?1.86:1.55)+(same?0:.19);
    const x=b.x-scorer.x,z=b.z-scorer.z;
    const u=b.vx-scorer.vx,v=b.vz-scorer.vz;
    const ahead=clamp(-(x*u+z*v)/(u*u+v*v+.01),0,.41);
    // Pick the near side of the passing lane. Never swap sides as the
    // path becomes tangent or brake both players into a stationary pair.
    const dx=x+u*ahead,dz=z+v*ahead;
    const miss=Math.hypot(dx,dz),gap=Math.hypot(x,z);
    if(miss>=room || gap<.01)return;
    const fade=clamp((2.29-s.t)/.51,0,1)*clamp(s.t/.27,0,1);
    const cross=dx*v-dz*u;
    const sign=Math.abs(cross)>.02?Math.sign(cross):b.side===0?1:-1;
    const relative=Math.max(1,Math.hypot(u,v));
    const sweep=clamp(ahead/.12,0,1);
    const lateral=sign*sweep/relative;
    const steer=fade*Math.min(2.85,(room-miss)*3.2);
    const step=steer*dt;
    const moveX=step*(lateral*v+(1-sweep)*x/gap);
    const moveZ=step*(-lateral*u+(1-sweep)*z/gap);
    const safe=clearSkaterNet(b,{x:b.x+moveX,z:b.z+moveZ});
    const p=insideRink(safe.x,safe.z,.68);
    b.vx+=(p.x-b.x)*2.8;
    b.vz+=(p.z-b.z)*2.8;
    Object.assign(b,p);
  }
  private recoverGoalie(b:SkaterBody,t:number,dt:number){
    const sway=Math.sin(t*1.35+b.side*2);
    this.glide(b,-this.direction(b.side)*(RINK.goalieX-.27*sway),.42*sway,1.3,dt);
  }
  private choreograph(s: SpatialStoppage, dt: number) {
    const bodies = this.frame.bodies;
    if (s.phase === "lineup" || s.phase === "drop") {
      const spots = this.formation(s.dot);
      bodies.forEach((b) => {
        const spot = spots.get(b.id);
        if(!spot) return;
        if(Math.hypot(b.x-spot.x,b.z-spot.z)<.055){
          b.x=spot.x;b.z=spot.z;b.vx=b.vz=0;
        } else this.glide(b,spot.x,spot.z,s.phase==="drop" ? 1.5 : 6.5,dt);
      });
      return;
    }
    if(s.fight && s.phase==="whistle"){
      const f=s.fight, t=s.t;
      const theta=fightAxis(f,t+.16),dx=Math.cos(theta),dz=Math.sin(theta);
      // The hips follow the tug at the jersey, with a shorter step on
      // the inside skate. Officials have a clear lane between the pair.
      for(const [i,b] of bodies.entries()){
        if(b.goalie){this.recoverGoalie(b,t,dt);continue}
        if(b.id===f.a || b.id===f.b){
          const index=Number(b.id===f.b),sign=index?1:-1;
          const beat=fightBeat(t,index,f.style);
          const radius=.49+.32*beat.guard-.31*beat.lock+.075*beat.pull+
            .168*beat.recoil-.052*beat.extend+.93*beat.split-.045*beat.tie+.052*beat.cover;
          const slip=.109*Math.sin(t*3.1)*beat.lock+
            sign*(.125*beat.dodge-.081*beat.hook+.058*Math.sin(t*4.54+index)*beat.tie);
          if(t>8.65)this.glide(b,PENALTY_BOX.centerX[b.side],PENALTY_BOX.doorZ-.4,3.8,dt);
          else this.glide(b,f.x+sign*dx*radius-dz*slip,f.z+sign*dz*radius+dx*slip,4.7,dt,6);
        }else{
          const a=Math.atan2(b.z-f.z,b.x-f.x)+.12*Math.sin(t+i);
          const dist=Math.hypot(b.x-f.x,b.z-f.z);
          const r=4+.38*(i%4);
          const target=insideRink(f.x+r*Math.cos(a),f.z+r*Math.sin(a),1);
          this.glide(b,target.x,target.z,dist<3.1?3.4:2.05,dt);
        }
      }
      return;
    }
    if (s.kind === "goal" && s.phase !== "review") {
      const scorer = bodies.find((b) => b.id === s.actor);
      const dir = this.direction(s.side);
      const t = s.t;
      if (scorer) {
        const wall = -1;
        const benchX = BENCH.centerX[s.side];
        const lane = -dir;
        if (t < 2.2) {
          // A restrained nod stays near the line. The open-arm glide
          // cuts across the circle and arcs out towards the glass.
          const arc=s.reaction==="wings"?Math.sin(t*Math.PI/2.2):0;
          const speed=s.reaction==="nod"?4.2:s.reaction==="roar"?5.5:7.5;
          this.glide(scorer,dir*(18.5-2.85*arc),wall*(9.6-1.6*arc),speed,dt);
        }
        else if(t<LINE_START)this.glide(scorer,scorer.x+lane*.78,scorer.z-.46,1.35,dt);
        else {
          // Look ahead through the gate. Steering back to a fixed entry
          // point whenever a teammate bumped the scorer caused U-turns.
          const entry=benchX-lane*(BENCH.halfLength+.75);
          const along=(scorer.x-entry)*lane;
          const rail=-RINK.boardsZ+.68;
          const exit=ramp((along-11.9)/5);
          const speed=4.2+4.4*ramp(-along/6)+.9*exit;
          this.glide(scorer,entry+lane*Math.max(1.7,along+3.45),rail-.44+exit*5.8,speed,dt);
        }
        const mates = bodies.filter(
          (b) => b.side === s.side && !b.goalie && b.id !== scorer.id,
        );
        // Reserve an arrival lane from the approach side once per goal.
        // Players on opposite sides of the scorer then keep their lanes.
        // The scorer glides out toward open ice. Teammates close from the
        // wings, leaving enough room for a raised glove and a trailing stick.
        const entry=Math.atan2(.37*wall,-dir);
        const angleFromEntry=(b:typeof scorer)=>
          (Math.atan2(b.z-scorer.z,b.x-scorer.x)-entry+Math.PI*2)%(Math.PI*2);
        const order=s.gatheringOrder ??= [...mates].sort((a,b)=>angleFromEntry(a)-angleFromEntry(b)).map(b=>b.id);
        mates.forEach((b) => {
          const i=Math.max(0,order.indexOf(b.id));
          const angle=entry+(mates.length<=1?Math.PI:1.26+i*(2*Math.PI-2.52)/(mates.length-1));
          if (t < 2.2) {
            const r = 2.4;
            this.glide(b, scorer.x + Math.cos(angle) * r, scorer.z + Math.sin(angle) * r, 7.5, dt);
          } else if (t < LINE_START) {
            const r=1.03+.09*(i%2)+Math.max(0,1-(t-2.2)*1.1)*.43;
            this.glide(b, scorer.x + Math.cos(angle) * r, scorer.z + Math.sin(angle) * r, 4, dt);
          } else {
            // Follow the scorer down the bench for the fist-bump line.
            const behind=1.68*(i+1);
            const near=(b.x-benchX)*lane;
            const bend=ramp((near-BENCH.halfLength+.3)/4.3);
            // Give the leader a stick length of space, then match the
            // moving target's speed instead of bunching at the first seat.
            const speed=Math.max(0,scorer.vx*lane);
            const follow=scorer.x+lane*(speed*.57-behind);
            const z=-RINK.boardsZ+.68+.07*(i%2)+bend*(4+i*.52);
            this.glide(b,follow,z,Math.min(9.3,speed+1.6+i*.35),dt);
          }
        });
      }
      bodies
        .filter((b) => b.side !== s.side && !b.goalie)
        .forEach((b, i) =>
          this.glide(b,-dir*(6+i*1.35)+Math.sin(t+i), (i-2)*2.65+.65*Math.sin(i+t*.93), 2.15+i*.26, dt),
        );
      bodies
        .filter((b) => b.goalie)
        .forEach((b) => this.recoverGoalie(b,t,dt));
      if(scorer && t<2.29){
        for(const b of bodies)if(b!==scorer && !b.goalie)this.yieldToScorer(b,scorer,s,dt);
      }
      return;
    }
    const keeper=s.phase==="whistle" && s.kind==="save" && !s.review
      ? bodies.find(b=>b.goalie && b.id===s.actor) : undefined;
    const rush=keeper && (s.coverRush??=planCover(bodies,keeper,id=>this.player(id).pos==="D"));
    // Carry momentum into a shallow arc towards the restart.
    bodies.forEach((b,i) => {
      if(rush){
        if(b===keeper){
          if(s.t<1.65)this.glide(b,rush.x,rush.z,.55,dt,3);
          else this.recoverGoalie(b,s.t,dt);
          return;
        }
        const lane=rush.lanes.find(l=>l.id===b.id);
        if(lane){
          const route=coverRoute(rush,lane,s.t);
          this.glide(b,route.x,route.z,route.speed,dt,s.t<.36?2:3.75);
          return;
        }
      }
      if (s.kind === "penalty" && b.id === s.actor)
        this.glide(b, PENALTY_BOX.centerX[b.side], PENALTY_BOX.doorZ - 0.4, 5.5, dt);
      else if (s.kind==="penalty" && !b.goalie && Math.abs(b.x)<4.6 && Math.abs(b.z)<6){
        const lane=b.x===0 ? this.direction(b.side) : Math.sign(b.x);
        this.glide(b, lane*5.2,b.z,3.5,dt);
      }
      else if (b.goalie) this.recoverGoalie(b,s.t,dt);
      else {
        const coast=1-ramp(s.t/(1.25+.13*(i%4)));
        const angle=i*2.4+s.t*.53;
        const toX=s.dot.x-this.direction(b.side)*(2.6+i%3)+1.4*Math.cos(angle);
        const toZ=s.dot.z+((i%5)-2)*2.3+1.3*Math.sin(angle);
        const arc=Math.atan2(toZ-b.z,toX-b.x)+.36*Math.sin(angle);
        this.glide(b,b.x+b.vx*coast+Math.cos(arc)*2.5*(1-coast),
          b.z+b.vz*coast+Math.sin(arc)*2.5*(1-coast),
          Math.max(1.3,Math.hypot(b.vx,b.vz)*.94*coast+1.54*(1-coast)),dt);
      }
    });
  }
  private reviewFrame(): CoachingFrame {
    const f=this.frame;
    const stop=f.stoppage;
    const stoppage=stop ? {...stop,replay:undefined,dot:{...stop.dot}} : undefined;
    return {tick:f.tick,duel:f.duel,contest:f.contest,pokePlay:f.pokePlay,score:[...this.result.goals],dot:{...f.dot},stoppage,penaltyBox:[...f.penaltyBox],bodies:f.bodies.map(b=>({...b})),puck:{...f.puck},carrierId:this.owner || undefined,
      passTarget:f.passTarget,passPlay:f.passPlay??f.chipPlay,strike:f.strike,tipPlay:f.tipPlay,cues:f.cues.filter(c=>c.time>this.time-.2*this.clockRate-.001),at:this.time,save:false};
  }
  private scoutFrame(): ScoutFrame {
    const point=(b:Dot)=>[Math.round(b.x*10)/10, Math.round(b.z*10)/10];
    const unit=(side:number)=>this.frame.bodies.filter(b=>b.side===side)
      .map(b=>[...point(b),this.player(b.id).number]);
    return {puck:point(this.frame.puck),home:unit(0),away:unit(1)};
  }
  private recordPlay(){
    if(!this.replayFrames)return;
    const f=this.frame,cues=f.cues.filter(c=>c.seq>this.recordedCue);
    this.replayFrames.push({duel:f.duel,contest:f.contest,pokePlay:f.pokePlay,bodies:f.bodies.map(b=>({...b})),puck:{...f.puck},carrierId:f.carrierId,passTarget:f.passTarget,passPlay:f.passPlay??f.chipPlay,strike:f.strike,tipPlay:f.tipPlay,cues,at:this.time,save:cues.some(c=>c.kind==="save")});
    this.recordedCue=f.cues.at(-1)?.seq??this.recordedCue;
    if(this.replayFrames.length>35)this.replayFrames.shift();
  }
  private handleCarry(owner:SkaterBody,before:Dot,dt:number,start?:Dot){
    const {puck,duel}=this.frame;
    const pressure=duel && (owner.id===duel.inside||owner.id===duel.outside)?duel.lean:0;
    this.frame.stickPlay=this.carry.advance(puck,owner,before,this.blade(owner),dt,
      this.player(owner.id).attributes.puckControl??70,this.stickSides.get(owner.id)??1,
      !!this.wrist||!!this.pendingPass,pressure,start,this.direction(owner.side)*this.entry.shoulder(owner.id),owner.shooting?shootingPocket(owner.shooting):undefined);
    this.carryYaw=owner.shooting?.yaw??carryBearing(owner,puck,this.stickSides.get(owner.id)??1,this.carryYaw);
  }
  private liveTicks=0;
  step() {
    if (this.done || this.intermission) return;
    this.frame.tick++;
    if(this.frame.brokenShaft)this.replaceShaft();
    this.frame.railContact=undefined;
    this.frame.postContact=undefined;
    this.frame.stickPlay=undefined;
    this.frame.windupAge=undefined;
    this.frame.challenge=undefined;
    this.frame.duel=undefined;
    const previousProbe=this.frame.pokePlay;
    this.frame.pokePlay=undefined;
    const lastContest=this.frame.contest;
    this.frame.contest=undefined;
    if (this.replayFrames && this.frame.tick%2===0) {
      this.leadIn.push(this.reviewFrame());
      if(this.leadIn.length>51)this.leadIn.shift();
    }
    if (this.frame.stoppage) {
      this.frame.passPlay=this.frame.chipPlay=undefined;
      this.frame.strike=this.frame.tipPlay=undefined;
      this.stepStoppage(0.1);
      return;
    }
    this.liveTicks++;
    this.recordPlay();
    const dt = 0.1;
    // Keep the release tick immutable for highlights. A cancelled setup
    // must not turn into a stroke. Only released passes get a follow-through.
    for(const b of this.frame.bodies){
      const a=b.shooting;
      if(!a)continue;
      if(a.age>=0)b.shooting=a.age>=.39?undefined:shiftEdge(a,b,this.direction(b.side),a.age+dt);
      else if(this.wrist?.shooter!==b.id)b.shooting=undefined;
    }
    this.frame.strike=runOn(this.frame.strike,dt);
    this.frame.tipPlay=runOn(this.frame.tipPlay,dt);
    const chip=this.frame.chipPlay;
    this.frame.chipPlay=chip && chip.age>=0 && chip.age<.2 ? {...chip,age:chip.age+dt}:undefined;
    const pass=this.frame.passPlay;
    this.frame.passPlay=pass && pass.age>=0 && pass.age<.2
      ? {...pass,age:pass.age+dt} : undefined;
    const clockStep = dt * this.clockRate;
    this.time = Math.round((this.time + clockStep) * 10) / 10;
    if(this.boardContact && this.skatingTime>=this.boardContact.until)this.boardContact=undefined;
    for(const skater of this.frame.bodies){
      if(skater.goalie)continue;
      const current=this.deployment.get(skater.id);
      if(!current || this.time-current.last>clockStep+.01 || Math.abs(this.time-clockStep)%1200<.01)
        this.deployment.set(skater.id,{start:this.time-clockStep,last:this.time});
      else current.last=this.time;
    }
    this.result.duration = this.time;
    this.trackShift(clockStep);
    if(this.clockRate===2 && Math.floor(this.skatingTime)!==this.scoutSeconds) {
      this.scoutSeconds=Math.floor(this.skatingTime);
      this.scoutFrames.push(this.scoutFrame());
      if(this.scoutFrames.length>7)this.scoutFrames.shift();
    }
    if(this.majors.some(p=>p.until<=this.time)){
      this.majors=this.majors.filter(p=>p.until>this.time);
      this.syncPenaltyBox();
    }
    const expired = this.penalties.filter((p) => p.until <= this.time);
    this.penalties = this.penalties.filter((p) => p.until > this.time);
    if (expired.length || this.pullGoalie.some((pulled, side) => pulled !== this.goalieWasPulled[side])) {
      this.adjustManpower(expired);
      this.syncPenaltyBox();
    }
    const puck = this.frame.puck;
    this.entryLog.update(this.time,puck.x,RINK.blueLine-.188,!!this.penalties.length,this.pullGoalie,clockStep);
    const nearNet=Math.abs(Math.abs(puck.x)-RINK.goalLine)<5 && Math.abs(puck.z)<5.5 && puck.y<.25;
    if(!this.playAnchor || Math.hypot(puck.x-this.playAnchor.x,puck.z-this.playAnchor.z)>2 || puck.y>.32)
      this.playAnchor={x:puck.x,z:puck.z,since:this.skatingTime};
    const parked=this.skatingTime-this.playAnchor.since;
    if((nearNet || parked>=.9) && !this.flight?.shot){
      const ranked=[0,1].map(side=>this.frame.bodies.filter(b=>b.side===side && !b.goalie)
        .sort((a,b)=>Math.hypot(a.x-puck.x,a.z-puck.z)-Math.hypot(b.x-puck.x,b.z-puck.z)));
      const contested=ranked.every(group=>group[0] && Math.hypot(group[0].x-puck.x,group[0].z-puck.z)<3.2);
      const battle=this.netBattle;
      if(!battle && contested){
        this.netBattle={x:puck.x,z:puck.z,since:this.skatingTime,
          leads:ranked.map(g=>g[0].id),helpers:ranked.flatMap(g=>g[1]?[g[1].id]:[])};
      }else if(battle){
        if(Math.hypot(puck.x-battle.x,puck.z-battle.z)>3.5 || !contested && this.owner && Math.hypot(puck.x-battle.x,puck.z-battle.z)>1.8)this.netBattle=undefined;
        else if(this.skatingTime-battle.since>=5 && this.time%1200>.01 && this.time<this.overtime.until){
          const keeper=nearNet && this.frame.bodies.find(b=>b.goalie && Math.hypot(b.x-puck.x,b.z-puck.z)<2.1);
          const nearest=keeper || ranked[0][0] || ranked[1][0];
          this.netBattle=undefined;
          if(nearest){
            this.stopPlay(keeper?"save":"trapped",nearest.side,nearest.id,
              {x:Math.sign(puck.x)*RINK.dotX,z:Math.sign(puck.z||1)*RINK.dotZ});
            return;
          }
        }
      }
    } else this.netBattle=undefined;
    let owner = this.frame.bodies.find((b) => b.id === this.owner);
    // Assign an actual puck retriever per side. Formation offsets previously
    // left every player outside pickup range around a stationary loose puck.
    // After a protected change the fresh pair must present a real outlet.
    // Avoid holding still behind the cage while the last change queues up.
    if(this.regroup && this.regroup.holder===owner?.id && parked>3.9)
      this.regroup.outlet=true;
    const tiesUp=!!this.netBattle && this.skatingTime-this.netBattle.since>.85;
    if(parked>=(this.regroup?5.1:tiesUp?2.45:3.6) && owner && !this.wrist && !this.pendingPass && this.time%1200>.01){
      // A free carrier facing a blocked route chips into the open side. From
      // behind the cage the first segment runs parallel to the goal line.
      const wall=Math.sign(owner.z || 1);
      const behind=Math.abs(owner.x)>RINK.goalLine;
      this.regroup=this.netCycle=undefined;
      // A fixed diagonal used to feed the same checker again and again.
      // Compare the two side boards and an inside chip. Keep the shot
      // lane clear of the goal and play away from the checking pair.
      const forward=this.direction(owner.side);
      const side=behind || Math.abs(owner.z)<3 ? wall : -wall;
      const options=[{vx:behind?0:forward*4.2,vz:side*7.2},
        {vx:behind?0:forward*3.1,vz:-side*7.5},{vx:forward*8.5,vz:wall*1.6}];
      let best=options[0], score=-Infinity;
      for(const v of options){
        const end={x:puck.x+v.vx*.6,z:puck.z+v.vz*.6};
        if(netContact(puck,end) || readGoalLine(puck,{...end,y:puck.y}))continue;
        let space=2;
        for(const b of this.frame.bodies){
          if(b.side===owner.side)continue;
          const path=closestOnPath(puck,end,{x:b.x+.18*b.vx,z:b.z+.18*b.vz});
          if(path.t>.035)space=Math.min(space,path.gap);
        }
        const rank=space-.4*Math.max(0,Math.abs(end.z)-RINK.boardsZ+.2);
        if(rank>score){best=v;score=rank;}
      }
      this.queueChip(owner,{x:puck.x+best.vx*.6,z:puck.z+best.vz*.6},Math.hypot(best.vx,best.vz));
      this.playAnchor=undefined;
    }
    if(!this.owner)owner=undefined;
    const attackDir=owner?this.direction(owner.side):1;
    const canRush=!!owner&&!owner.goalie&&!this.regroup&&this.frame.delayedOffside===undefined &&
      !this.netCycle && !this.boardContact && !this.penalties.length && !this.changing.includes(owner.id)
      && this.player(owner.id).pos!=="D" && this.attackPlan(owner.side,this.actualLine[owner.side])!=="high";
    this.entry.read(this.skatingTime,owner,attackDir,this.frame.bodies,canRush,
      owner?this.player(owner.id).attributes.puckControl??70:70,owner?this.stickSides.get(owner.id)??1:1,owner?this.teams[owner.side].tactics.transition?.finish:undefined);
    const spots = this.positions(owner, puck);
    const scrum=this.netBattle;
    const pinned=parked>.65 && (parked>1.8 || Math.hypot(owner?.vx??this.flight?.vx??0,owner?.vz??this.flight?.vz??0)<2.1);
    if(scrum && this.skatingTime-scrum.since>.8 && pinned){
      for(const b of this.frame.bodies){
        if(b.goalie || b===owner || scrum.leads.includes(b.id))continue;
        const d=this.direction(b.side);
        if(scrum.helpers.includes(b.id)) {
          // Arriving in support is not a poke. Only a swept blade may
          // issue a stick-contact cue after both skaters have moved.
          spots.set(b.id,this.retrievalSpot(b,{x:puck.x-d*.55,z:puck.z+(b.side?-.68:.68)}));
        } else {
          const target=spots.get(b.id);
          if(target && Math.hypot(target.x-puck.x,target.z-puck.z)<3.2)
            spots.set(b.id,insideRink(puck.x-d*3.5,puck.z+(b.z>=puck.z?2.8:-2.8),.68));
        }
      }
    }
    this.lineChangeRoutes(spots, owner);
    const attacking=this.direction(0)*puck.x>=0?0:1;
    const pair=this.frame.duel=this.battles.step(this.frame.bodies,puck,attacking,this.skatingTime,
      id=>this.player(id).attributes.checking??70,id=>this.changing.includes(id)||this.battles.recovery.has(id),owner?.id);
    if(pair && !this.flight?.shot){
      const d=this.frame.bodies.find(b=>b.id===pair.inside)!;
      const a=this.frame.bodies.find(b=>b.id===pair.outside)!;
      const {nx,nz,lean,drive,counter,side}=pair;
      // The defender steers traffic off the sight line. The screener rolls
      // off the pressure to regain a lane rather than skating through him.
      const drivingLane=owner && owner.side===a.side && owner.x*this.direction(owner.side)>18 && Math.abs(owner.z)<4.4;
      if(pair.zone==="screen" && !drivingLane && ![d.id,a.id].includes(this.owner) &&
         ![d.id,a.id].some(id=>this.slot.pursuing(id) || id===this.flight?.target)){
        // Track the line from puck to goalie, even on a cross-slot feed.
        // On a wraparound the defender holds the near post.
        const end=Math.sign(a.x),depth=RINK.goalLine-end*puck.x;
        const sight=depth>.8?clamp(puck.z*(RINK.goalLine-end*a.x)/depth,-1.7,1.7):clamp(puck.z,-.92,.92);
        const sign=Math.sign(a.z-sight||side);
        const box=insideRink(end*Math.min(RINK.goalLine-1.08,end*a.x+.63),a.z-sign*(.33+.18*drive)+.22*counter*nx*side,.72);
        spots.set(d.id,box);
        const lane=spots.get(a.id)!;
        lane.z=clamp(lane.z*.38+sight*.62+sign*drive*.8+nx*side*counter*.87,-3.1,3.1);
        lane.x-=end*.46*counter;
      }
      if(pair.zone==="boards" && pair.age>.05 && a===owner){
        // Seal the carrier from the inside. When his far edge frees up, the
        // carrier drives along the rail while the checker has to turn back.
        const wall=boardEdge(a.x,a.z);
        const roll=pair.exitLoad??0;
        const up=side*(.35+.68*counter+1.12*roll);
        const peel=.09+.51*roll-.32*lean-.12*drive;
        spots.set(a.id,insideRink(a.x-wall.nz*up-wall.nx*peel,a.z+wall.nx*up-wall.nz*peel,.47));
        const mark=.83-.22*drive;
        spots.set(d.id,insideRink(a.x-wall.nx*mark-wall.nz*up*.25,a.z-wall.nz*mark+wall.nx*up*.25,.68));
      }
      if(lean>.18 && pair.age>.05){
        const kick=drive*.41-counter*.36;
        for(const b of [d,a]){
          const lane=spots.get(b.id)!;
          const weight=lean*(b===owner?.32:.46);
          const roll=side*(b===a?-.68*counter-(pair.exitLoad??0)*1.12:.45*counter);
          lane.x+=(b.x+nx*kick+nz*roll-lane.x)*weight;
          lane.z+=(b.z+nz*kick-nx*roll-lane.z)*weight;
        }
      }
    }
    const evenStrength = !this.penalties.length && !this.pullGoalie[0] && !this.pullGoalie[1] && (this.time < 3600 || !this.overtime.three);
    const previousX = puck.x, previousZ = puck.z, previousY=puck.y;
    const previousSkaters = this.frame.bodies.map(b => ({x:b.x,z:b.z,vx:b.vx,vz:b.vz}));
    const previousBlades = this.frame.bodies.map(b => this.blade(b));
    const engaged=pair?[pair.inside,pair.outside]:[];
    const read=this.frame.slotRead;
    // The cutter and covering point already have coordinated routes.
    // Generic spacing would pull them away from the return pass.
    if(this.cycle?.called)engaged.push(this.cycle.cutter,this.cycle.cover);
    if(read?.marker)engaged.push(read.marker);
    if(read?.phase==="rebound" && read.finisher)engaged.push(read.finisher);
    // Respect special teams, an assigned pass, a line change and the
    // crease matchups. Neither of the two players on the wall is recalled.
    const lastWall=this.frame.wallRead;
    this.frame.wallRead=undefined;
    if(pair?.zone==="boards" && owner && evenStrength && !this.pendingPass && !this.wrist &&
       !this.flight && this.frame.delayedOffside===undefined){
      const exclude=new Set([...engaged,...this.battles.recovery.keys()]);
      for(const id of this.changing)if(id)exclude.add(id);
      if(read?.finisher)exclude.add(read.finisher);
      const wall=wallRead(pair,owner,this.frame.bodies,this.direction(owner.side),exclude,
        b=>this.player(b.id).pos==="D",lastWall);
      if(wall){
        this.frame.wallRead=wall;
        steerWall(spots,wall);
      }
    }
    this.support.plan(this.frame.bodies,spots,puck,owner,this.flight?.target,this.changing,
      engaged,!evenStrength);
    if(pair && evenStrength && !this.wrist && !this.pendingPass && !this.flight?.shot &&
       (!this.flight||this.flight.kind==="loose") && this.frame.delayedOffside===undefined &&
       (!owner||owner.id===pair.inside||owner.id===pair.outside)){
      const exclude=new Set([...engaged,...this.battles.recovery.keys()]);
      for(const id of this.changing)if(id)exclude.add(id);
      const contest=this.frame.contest=joinContest(pair,this.frame.bodies,puck,exclude,
        id=>this.player(id).pos==="D",lastContest);
      if(contest){
        contestPressure(contest,this.frame.bodies,puck,pair.age);
        for(const h of contest.helpers){
          spots.set(h.id,{...h.target});
          if(h.id===this.frame.wallRead?.outlet || h.id===this.frame.wallRead?.guard)
            this.frame.wallRead=undefined;
        }
      }
    }
    // Read the release from the shooting posture. Only one player steps
    // out. Everyone else keeps their assigned screen or far-post check.
    const setShot=this.wrist;
    const bodies=this.frame.bodies;
    const loading=owner && setShot?.shooter===owner.id ? owner:undefined;
    if(loading?.shooting){
      const b=loading,a=loading.shooting;
      // Coast through a square release, brake on the inside edge when
      // turning back into the lane. The normal acceleration limits apply.
      const forward=b.vx*Math.sin(a.aim)+b.vz*Math.cos(a.aim);
      const turn=Math.cos(a.aim-a.yaw);
      if(turn<.68 || forward<-.8 || b.x*this.direction(b.side)>RINK.goalLine-2.7){
        const glide=Math.max(0,Math.min(.24,.22*turn));
        spots.set(b.id,{x:b.x+glide*b.vx,z:b.z+glide*b.vz});
      }
    }
    const unavailable=(b:SkaterBody)=>this.changing.includes(b.id) ||
      pair?.inside===b.id || pair?.outside===b.id || !this.canRecover(b);
    if(loading && !bodies.some(b=>b.brace?.shooter===loading.id)){
      const plant=prepareBlock(bodies,loading,puck,this.direction(loading.side),
        b=>!!b.brace || unavailable(b) || (read?.marker===b.id && !!read.finisher &&
          bodies.some(a=>a.id===read.finisher && Math.hypot(a.x-b.x,a.z-b.z)<1.12)),
        id=>this.player(id).attributes.blocking??70);
      if(plant)plant.player.brace=plant.read;
    }
    for(const b of bodies){
      if(!b.brace)continue;
      if(b.side===owner?.side || unavailable(b)){b.brace=undefined;continue}
      const brace=b.brace=advanceBlock(b.brace,b.brace.shooter===loading?.id,dt);
      if(!brace)continue;
      const target=spots.get(b.id)!;
      const plant=brace.weight*(.45+.55*brace.depth);
      // The defender glides on the loaded edge. Never teleport into the ray.
      const steer=(1-plant)**2;
      spots.set(b.id,{x:b.x+(target.x-b.x)*steer+.16*b.vx*plant,
        z:b.z+(target.z-b.z)*steer+.16*b.vz*plant});
    }
    if(setShot?.quick && owner && owner.id===setShot.shooter){
      const axis=unitAxis(this.direction(owner.side)*RINK.goalLine-owner.x,setShot.z-owner.z);
      // A receiver crossing the lane has to brake and open his hips.
      // Set an edge instead of reversing the skating velocity instantly.
      const dx=puck.x-owner.x,dz=puck.z-owner.z;
      const outside=axis.x*dz-axis.z*dx;
      const plant=Math.sign(outside)*clamp((.81-Math.abs(outside))*1.85,0,1.08);
      spots.set(owner.id,{x:owner.x+.21*axis.x+plant*axis.z,z:owner.z+.21*axis.z-plant*axis.x});
    }
    // A won faceoff starts with planted inside edges. Let the centre pull
    // through the dot before either centre drives forward. Otherwise the
    // skating solver carries the puck straight onto the losing centre's toe.
    const draw=this.pendingPass;
    if(draw?.drawRival && owner?.id===draw.passer){
      const rival=this.frame.bodies.find(b=>b.id===draw.drawRival);
      if(rival)spots.set(rival.id,{x:rival.x,z:rival.z});
      spots.set(owner.id,{x:owner.x-this.direction(owner.side)*.16,z:owner.z});
    }
    // Resolve the live crease race last, so a positional assignment
    // (especially a screen or PK box) cannot cancel a real recovery.
    const loose=!this.owner && (!this.flight || this.flight.kind==="loose" && !this.flight.shot)
      && inScramble(puck);
    const defending=1-attacking;
    const chasers=loose?chaseCrease(bodies,spots,puck,this.flight,defending,
      b=>b.side!==this.frame.delayedOffside && this.canRecover(b) &&
        !this.changing.includes(b.id) && (!b.brace || b.brace.weight<.2)):undefined;
    for(const b of bodies)if(b.creaseReach)b.creaseReach=undefined;
    for (const b of this.frame.bodies) {
      if (b.goalie || b === owner) continue;
      const d = this.direction(b.side), target = spots.get(b.id)!;
      if (this.frame.delayedOffside === b.side) target.x = d * Math.min(target.x * d, RINK.blueLine - 1.2);
      else if ((owner?.side === b.side || this.flight?.kind==="dump" && this.flight.side===b.side) && puck.x * d < RINK.blueLine)
        target.x = d * Math.min(target.x * d, RINK.blueLine - .45);
    }
    const usage=this.result.deployment??={
      starters:[0,1].map(s=>this.frame.bodies.find(b=>b.side===s&&b.goalie)?.id??""),
      advantage:[0,0],power:{},kill:{}
    };
    const strengthNow=this.penalties.length?this.counts():undefined;
    const powerSide=strengthNow && strengthNow[0]!==strengthNow[1]?(strengthNow[0]>strengthNow[1]?0:1):-1;
    if(powerSide>=0)usage.advantage[powerSide]+=clockStep;
    // On the caster's backswing the winger can already accelerate toward
    // the seam. The ordinary onside clamp still holds him at the line.
    const soft=this.pendingPass;
    if(soft?.runner && soft.chip && owner?.id===soft.passer && evenStrength &&
       !this.changing.includes(soft.runner) && !engaged.includes(soft.runner)){
      const d=this.direction(owner.side);
      spots.set(soft.runner,{x:d*(RINK.blueLine-.48),z:soft.aim.z});
    }
    // Teammates keep a little space instead of skating through each other.
    this.frame.bodies.forEach((b) => {
      const p = this.player(b.id);
      if (b.goalie) {
        const spot = this.goalieSpot(b, puck);
        const strain=this.keeperLoad(b);
        this.skate(b, spot.x, spot.z, (3.6 + (p.attributes.goaliePosition ?? 70) * 0.012)*(1-.042*strain), dt);
      } else {
        // An unarmed skater goes to his own bench for a fresh stick.
        // Do not send an active substitute onto the ice as a sixth skater.
        const target = b.missingStick?{x:BENCH.centerX[b.side],z:-RINK.boardsZ+.65}:spots.get(b.id)!;
        const tactics = this.teams[b.side].tactics;
        // A patient breakout is not an instruction to coast on the
        // backcheck. Recover at playing speed when the other team has it.
        const recover = owner ? owner.side!==b.side
          : this.flight ? this.flight.side!==b.side : false;
        const pace = recover ? Math.max(50,tactics.pace) : tactics.pace;
        const top =
          (5.33 + (p.attributes.speed ?? 70) * 0.061) *
          (1 - p.fatigue * 0.004) *
          (0.82 + pace / 260) *
          (b.id === this.owner ? 0.961 : 1);
        const brake=b.brace?b.brace.depth*b.brace.weight:0;
        this.skate(b, target.x, target.z, Math.min(11.45,top)*(1-.89*brake), dt);
      }
      if (!this.appeared.has(b.id)) {
        this.appeared.add(b.id);
        p.stats.gp++;
      }
      if(powerSide>=0 && !b.goalie){
        const sheet=b.side===powerSide?usage.power:usage.kill;
        sheet[b.id]=(sheet[b.id]??0)+clockStep;
      }
      p.stats.toi += clockStep / 60;
      const minutes=this.result.iceMinutes ??= {};
      minutes[b.id]=(minutes[b.id]??0)+clockStep/60;
      if (evenStrength && !b.goalie) this.evenSeconds.set(b.id, (this.evenSeconds.get(b.id) ?? 0) + clockStep);
      if (!b.goalie) p.fatigue = clamp(p.fatigue + clockStep * 0.005 * skatingLoad(this.teams[b.side].tactics), 0, 100);
    });
    // Inspect the collision before the separation solver moves the bodies apart.
    if (this.flight?.shot && this.flight.creaseReview !== "interference") {
      const shot = this.flight;
      const goalie = this.frame.bodies.find(b => b.goalie && b.side !== shot.side);
      if (goalie && Math.abs(goalie.z) < 2 && Math.abs(goalie.x) > RINK.goalLine-3) {
        for (const attacker of this.frame.bodies) {
          if (attacker.side !== shot.side || attacker.goalie) continue;
          const dx=goalie.x-attacker.x, dz=goalie.z-attacker.z, gap=Math.hypot(dx,dz);
          if (gap>1.9) continue;
          const forced=this.frame.bodies.some(d=>d.side===goalie.side && !d.goalie &&
            Math.hypot(d.x-attacker.x,d.z-attacker.z)<.92 && (d.vx*dx+d.vz*dz)>.45);
          const intoGoalie=(attacker.vx-goalie.vx)*dx+(attacker.vz-goalie.vz)*dz;
          if (gap<1.01 && intoGoalie>.35 && !forced) {
            shot.creaseReview="interference";
            break;
          }
          // A clean breakaway or a winger skating past the outside of a
          // post is not a disputed screen. Check contact and direct screens.
          const inSightline=dx*Math.sign(goalie.x)>0 && Math.abs(dz)<.38;
          if(gap<1.01 || (attacker.id!==shot.shooter && inSightline && gap<1.53))
            shot.creaseReview="confirmed";
        }
      }
    }
    // Sample the free path once, before the general collision solver removes
    // the velocity that distinguishes a hard hit from a shoulder brush.
    let impact: {id:string; meet:ShoulderMeet}|undefined;
    if(owner && this.skatingTime>=this.nextChallenge){
      const before=previousSkaters[this.frame.bodies.indexOf(owner)];
      for(let i=0;i<this.frame.bodies.length;i++){
        const b=this.frame.bodies[i];
        if(b.goalie || b.side===owner.side || this.changing.includes(b.id) ||
           this.battles.recovery.has(b.id)) continue;
        const meet=shoulderMeet(b,owner,previousSkaters[i],before);
        if(!meet || (meet.closing<1.45 && !pinnedAtWall(owner,meet)))continue;
        if(!impact || meet.closing*meet.square>impact.meet.closing*impact.meet.square)
          impact={id:b.id,meet};
      }
    }
    separateSkaters(this.frame.bodies, previousSkaters,pair?.zone==="boards"?
      this.frame.bodies.find(b=>b.id===pair.outside):undefined,this.onImpact);
    this.frame.bodies.forEach((b, index) => {
      const safe = clearSkaterNet(previousSkaters[index], b);
      if (safe !== b) Object.assign(b, safe);
    });
    relievePostPressure(this.frame.bodies);
    if(pair)this.frame.duel=this.battles.finish(this.frame.bodies,this.skatingTime);
    if(chasers)for(const [b,at] of chasers){
      const i=bodies.indexOf(b);
      b.creaseReach=reachCrease(b,previousSkaters[i],previousBlades[i],at,b.side===defending,dt);
    }
    if (owner) {
      const index=this.frame.bodies.indexOf(owner);
      if(owner.shooting && this.wrist?.shooter===owner.id){
        const a=owner.shooting,age=Math.round((this.skatingTime-this.wrist.at)*10)/10;
        owner.shooting=shiftEdge(a,owner,this.direction(owner.side),age);
        if(age===-a.load && a.kind==="wrist")
          this.cue("windup",owner.id,undefined,{x:this.direction(owner.side)*RINK.goalLine,z:this.wrist.z});
      }
      this.handleCarry(owner,previousBlades[index],dt,previousSkaters[index]);
      this.checkEntry(previousX, owner.side, owner.id, previousSkaters);
    }
    if(owner && this.carry.lost && !this.frame.stoppage && this.owner===owner.id){
      // Momentum survives a missed touch. Start the free flight next tick,
      // since the carry integrator already advanced this interval.
      this.releasePuck(owner);
      const {vx,vz,spin}=this.carry;
      this.flight={vx,vz,spin,shooter:owner.id,side:owner.side,shot:false,remaining:1.2,kind:"loose"};
    }else if (this.flight) {
      const f = this.flight;
      const startedAsShot=f.shot;
      // Sweep using the proposed endpoint. If there is a hit, evaluate
      // drag, spin decay and bounces only up to the actual time of impact.
      let legVx=f.vx,legVz=f.vz,legVy=f.vy,legSpin=f.spin;
      stepPuck(puck, f, dt);
      const start={x:previousX,z:previousZ};
      let from={...start,y:previousY};
      let tipped=false, elapsed=0;
      const atImpact=(t:number)=>{
        if(t>=1)return;
        f.vx=legVx;f.vz=legVz;f.vy=legVy;f.spin=legSpin;
        stepPuck({...from},f,t*dt*(1-elapsed));
      };
      // The first touch wins. Retest the short residual path after
      // a tip: a defender can block the new angle, not its old one.
      for(let leg=0;f.shot && leg<2;leg++){
        const touches=shotContacts(from,puck,f,this.frame.bodies,previousSkaters,previousBlades,
          b=>this.blade(b),elapsed);
        const first=touches.find(hit=>hit.kind!=="stick" ||
          this.rng.next()<.5*((this.player(hit.player.id).attributes.blocking??70)/75));
        if(!first)break;
        const {player,t,kind,centre}=first;
        puck.x=from.x+(puck.x-from.x)*t;
        puck.z=from.z+(puck.z-from.z)*t;
        puck.y=from.y+(puck.y-from.y)*t;
        atImpact(t);
        elapsed+=(1-elapsed)*t;
        if(kind!=="tip"){
          deflectShot(puck,f,centre,player,kind==="stick",this.rng.next());
          f.shot=false;f.kind="loose";f.tipTarget=undefined;
          this.cue("block",player.id,f.shooter,{contact:kind,x:puck.x,z:puck.z,height:puck.y/GOAL_HEIGHT});
          f.lastDeflector=player.id;
          from={...puck};
          legVx=f.vx;legVz=f.vz;legVy=f.vy;legSpin=f.spin;
          if(elapsed<1)stepPuck(puck,f,dt*(1-elapsed));
          break;
        }
        const {x,z,y}=puck;
        const netX=this.direction(f.side)*(RINK.goalLine+PUCK_RADIUS);
        const aim=(this.rng.next()-.5)*2.6;
        const tip=tipVelocity(f,netX-x,aim-z,.5+this.rng.next()*1.6);
        f.vx=tip.vx;f.vz=tip.vz;f.vy=tip.vy;
        from={x,z,y};
        legVx=f.vx;legVz=f.vz;legVy=f.vy;legSpin=f.spin;
        if(elapsed<1)stepPuck(puck,f,dt*(1-elapsed));
        f.distance=Math.hypot(netX-x,aim-z);
        f.remaining=tip.time+.25;
        this.touches.push(f.shooter);
        this.frame.tipPlay={id:player.id,kind:"tip",load:.22,age:(1-t)*dt,
          point:{x,z,y},from:{x:previousX,z:previousZ,y:previousY},turn:t,
          axis:unitAxis(tip.vx,tip.vz)};
        this.cue("tip",player.id,f.shooter,{x,z,height:y/GOAL_HEIGHT});
        f.releasePoint={x,z};
        f.shooter=player.id;f.tipTarget=undefined;
        // A real deflection survives the tick in which the blade made contact.
        f.tipped=true;f.beatMarker=false;f.tightCut=false;
        tipped=true;
        if(t===1)break;
      }
      const keeperAtPost=f.shot && Math.abs(puck.x)>RINK.goalLine-3.5
        ? this.frame.bodies.find(b=>b.goalie && b.side!==f.side) : undefined;
      const earlySave=keeperAtPost && guardPost(keeperAtPost,from,puck,f.screened);
      if(earlySave)Object.assign(puck,earlySave);
      const entry=readGoalLine(from,puck);
      const mesh=fallingNetContact(from,puck);
      const bar=Math.max(Math.abs(from.x),Math.abs(puck.x))>=RINK.goalLine-POST_RADIUS-.013
        ? crossbarContact(from,puck,Math.sign(puck.x)) : undefined;
      let hit=netContact(from,puck);
      if(hit && from.y+(puck.y-from.y)*hit.t>GOAL_HEIGHT+POST_RADIUS+.013)hit=undefined;
      // A low centering feed, a ricochet from the post or a blocked
      // shot can reach goal even after losing its original "shot" flag.
      // Let a skater who touched it *before* the line play it first.
      const enters=entry && (!hit || entry.t<hit.t) && (!bar || entry.t<bar.t);
      const earlierTouch=enters && !startedAsShot && this.frame.bodies.some((b,i)=>{
        if(b.goalie || !this.canRecover(b))return false;
        const touch=receptionContact(from,puck,previousSkaters[i],b,previousBlades[i],this.blade(b),b.id===f.target);
        return touch && !(b.id===f.lastDeflector && touch.separating) && touch.t<entry.t;
      });
      const redirected=enters && !earlierTouch && !f.shot;
      if(enters && !earlierTouch){
        const attack=this.direction(0)===entry.end?0:1;
        if(f.side!==attack || !this.frame.bodies.some(b=>b.id===f.shooter && !b.goalie)){
          // A defender steering the puck into his own net cannot score
          // for himself or receive an assist. Credit the last opponent.
          const options=this.frame.bodies.filter(b=>b.side===attack && !b.goalie);
          const scorer=options.find(b=>b.id===this.lastSkaterTouch[attack]) ??
            options.sort((a,b)=>Math.hypot(a.x-entry.x,a.z-entry.z)-Math.hypot(b.x-entry.x,b.z-entry.z))[0];
          if(scorer){f.side=attack;f.shooter=scorer.id;this.touches=[]}
        }
        f.shot=true;
        puck.x=entry.x;puck.z=entry.z;puck.y=entry.y;
      }else if(!earlierTouch && mesh && (!bar || mesh.t<bar.t) && (!hit || mesh.t<hit.t)){
        this.frame.postContact=true;
        const {nx,ny,nz}=mesh;
        const vy=f.vy??0;
        const impulse=1.28*Math.min(0,nx*f.vx+ny*vy+nz*f.vz);
        puck.x=mesh.x+.006*nx;
        puck.y=mesh.y+.006*ny;
        puck.z=mesh.z+.006*nz;
        f.vx=.58*(f.vx-impulse*nx);
        f.vy=.58*(vy-impulse*ny);
        f.vz=.58*(f.vz-impulse*nz);
        f.shot=false;f.kind="loose";f.remaining=1.2;
        if(ny>.95 && Math.hypot(f.vx,f.vz)<.5 && Math.abs(f.vy)<.7){
          this.stopPlay("trapped",f.side,f.shooter,{x:Math.sign(mesh.x)*20.5,z:Math.sign(mesh.z||1)*RINK.dotZ});
          return;
        }
      }else if(!earlierTouch && bar && (!hit || bar.t<hit.t)){
        this.frame.postContact=true;
        const vy=f.vy??(puck.y-from.y)/dt;
        puck.x=from.x+(puck.x-from.x)*bar.t+bar.nx*.002;
        puck.z=from.z+(puck.z-from.z)*bar.t;
        puck.y=from.y+(puck.y-from.y)*bar.t+bar.ny*.002;
        const normalSpeed = f.vx*bar.nx+vy*bar.ny;
        f.vx=(f.vx-2*normalSpeed*bar.nx)*.58;
        f.vy=(vy-2*normalSpeed*bar.ny)*.58;
        f.vz*=.7;f.shot=false;f.kind="loose";f.remaining=1.4;
      } else if(!earlierTouch && hit) {
        this.frame.postContact=true;
        puck.x=from.x+(puck.x-from.x)*hit.t+.001*hit.nx;
        puck.z=from.z+(puck.z-from.z)*hit.t+.001*hit.nz;
        puck.y=from.y+(puck.y-from.y)*hit.t;
        atImpact(hit.t);
        surfaceImpulse(f,hit.nx,hit.nz,0,0,.59,.19);
        puck.spin=f.spin;
        elapsed+=(1-elapsed)*hit.t;
        from={...puck};
        // Preserve the goal-line test for a shot glancing in off a post.
        const out={...f},after={...puck};
        if(elapsed<1)stepPuck(after,out,dt*(1-elapsed));
        if(!readGoalLine(puck,after) && !netContact(puck,after)){
          Object.assign(puck,after);Object.assign(f,out);
        }
        f.shot=false; f.kind="loose"; f.remaining=1.5;
      }
      this.checkEntry(previousX, f.side, undefined, previousSkaters);
      f.remaining -= dt;
      const shooter = this.frame.bodies.find((b) => b.id === f.shooter);
      if (f.shot && shooter && this.frame.delayedOffside === f.side && (earlySave || Math.abs(puck.x) >= RINK.goalLine+PUCK_RADIUS)) {
        this.whistleOffside(shooter);
      } else if (f.shot && shooter && (earlySave || Math.abs(puck.x) >= RINK.goalLine+PUCK_RADIUS)) {
        const goalie = this.frame.bodies.find(
          (b) => b.side !== f.side && b.goalie,
        );
        const onTarget = earlySave || enters;
        if (onTarget) {
          this.result.shots[f.side]++;
          if(!this.penalties.length && !this.pullGoalie.some(Boolean))
            this.changeOfPlay.attempt(f.side,this.skatingTime,this.result.planReview);
          this.player(f.shooter).stats.sog++;
          if (goalie) {
            this.player(goalie.id).stats.sa++;
            const faced=usage.shotsFaced??={};
            faced[goalie.id]=(faced[goalie.id]??0)+1;
          }
          const distance = f.distance ?? 12;
          // Close shots and second chances beat goalies; point shots rarely do.
          const range = clamp(1.4 - distance / 20, 0.55, 1.3);
          const second = this.skatingTime <= this.reboundUntil ? 0.05 : 0;
          const screen = f.screened ? .035 : 0;
          const tired=goalie?this.keeperLoad(goalie):0;
          const skaters = this.counts();
          const powerPlay = skaters[f.side] > skaters[1 - f.side];
          // Project the arriving puck back to the keeper's depth. A square
          // keeper covers a direct release, but a lateral pass or deflection
          // can put the same corner beyond the pads.
          const padLane = puck.z - (puck.x-(goalie?.x ?? puck.x))*f.vz/(f.vx || 1);
          const gap = goalie ? clamp(Math.abs(goalie.z-padLane),0,2) : 0;
          const read = goalie ? this.player(goalie.id).attributes : undefined;
          const square = clamp(1-gap/.95,0,1);
          // Pads cover the ice when set. Above the pads a shot outside the
          // torso needs a separate glove or blocker save.
          const abovePads = clamp((puck.y-.22)/.5,0,1);
          const reaching = read ? abovePads * clamp((gap-.16)/.56,0,1) *
            clamp(.055+(75-(read.glove ?? 75))*.0008,.025,.07) : 0;
          // A slow rolling puck gives the keeper more time to recover
          // his angle than a direct release from that distance.
          const pace=redirected ? clamp(Math.hypot(f.vx,f.vz)/16,.36,1) : 1;
          const open=!!goalie && (redirected || tipped) && behindKeeper(goalie,from,puck);
          // A clean look gives the goalie time to get square and close
          // low holes. Preserve the danger on tips, screens and rebounds.
          const tracked = read && !tipped && !f.tipped && !redirected && !f.screened && !second
            ? clamp((distance-2)/8,0,1)*(.008+.012*square) : 0;
          const clear=cleanPointShot(f.releasePoint,this.direction(f.side),!!f.screened,
            tipped||!!f.tipped,!!redirected,!!goalie);
          const cut=f.tightCut?(.018+gap*.019+(f.beatMarker?.031:0)):0;
          const movement=f.movement??0;
          // A controlled lateral feed forces a weight transfer. A late catch,
          // tip or rebound cannot inherit the shooter's clean passing lane.
          const rushAngle=!second && !redirected && !tipped && !f.tipped ?
            clamp(movement/.94,0,1)*(.52+.48*(1-square)) : 0;
          const catchQuality=f.setupQuality??0;
          const offPass=catchQuality*(.035+.027*(1-square)+rushAngle*(powerPlay?.124:.102))*range;
          // Check how far the goalie actually has to reach when the
          // receiver shoots on the first touch. No bonus on a square shot,
          // a ricochet, a tip or a shot the keeper already cut off.
          let stretch=0;
          if(f.firstTouch && goalie && !earlySave && !redirected && !tipped && !f.tipped && Math.abs(f.vx)>1){
            // The puck passes the glove before it crosses the line.
            // Count lateral movement only up to the plane of contact.
            const back=clamp((puck.x-goalie.x)/f.vx,0,dt);
            const reach=Math.abs(padLane-(goalie.z-goalie.vz*back));
            const height=puck.y-(f.vy??0)*back-.5*GRAVITY*back*back;
            stretch=uncoveredLane(reach,height,goalie.vz);
          }
          // Use the actual carrier spacing, screen and goalie movement.
          // An extra skater creates these looks, not a flat shooting boost.
          const readShot=second || tipped || redirected || f.tipped || f.screened || f.tightCut ? 1 :
            1-clamp(1-movement,0,1)*(.46+.21*square);
          // The second cross-ice change is hardest to follow. On the PK
          // the keeper is already set deeper and expects the lateral play.
          // A pair of short passes does not leave a full open corner.
          // Scale the second feed by the actual gap and credit the better
          // of the pass and the broken angle, not both on the same play.
          const seam=(movement*(.022+.012*(1-square)) + Math.max(0,movement-.94)*.09*(1-square))*(powerPlay ? (this.clockRate===1 ? .7 : .86) : 1);
          // A keeper who has held the same angle and hasn't been forced
          // to slide can cover a predictable high shot more comfortably.
          // The same clear sightline exists in full games and condensed highlights.
          const setRead=(!powerPlay || this.clockRate===1) && !second && !tipped && !redirected && !f.tipped &&
            !f.screened && !f.tightCut && goalie
            ? clamp(1-movement,0,1)*clamp(1-Math.abs(goalie.vz)/2.5,0,1) : 0;
          // Track an isolated rush from the first stride. A lateral
          // exchange, screen, rebound or actual deflection breaks that read.
          const tracking=(!powerPlay || this.clockRate===1) && !redirected && !tipped && !f.tipped && !second && !f.screened
            ? clamp(1-movement/.72,0,1)*(.74+.26*square)*(f.beatMarker?.45:1) : 0;
          // With no change of carrier the goalie can track the stick all
          // the way in. A lateral deke, traffic or a moving goalie erodes it.
          const singleRead=goalie && this.touches.length===1 && (!powerPlay || this.clockRate===1) && !second &&
            !redirected && !tipped && !f.tipped ?
            (f.screened?.5:1)*(f.tightCut?.84:1)*(f.beatMarker?.65:1)*
            (.8+.2*square)*clamp(1-Math.abs(goalie.vz)/7,.4,1) : 0;
          const recovery=goalie && !powerPlay && !redirected && !tipped && !second
            ? lateralRecovery(movement,f.setupQuality??0,square,goalie.vz) : 0;
          // A staggered PK box cannot cover both the weak side and the
          // net-front screen. Reward the actual seam, traffic and recovery
          // window; a stationary unscreened point shot gets no extra chance.
          const finishWindow=powerPlay ? range*powerFinish(rushAngle,catchQuality,
            !second && !redirected && !tipped ? lateralRecovery(movement,catchQuality,square,goalie?.vz??0):0,
            !!f.screened,!!second,this.clockRate) :
            (Math.min(1,movement)*(.006+.009*(1-square))+.247*recovery)*range;
          // With only one change of angle and no traffic the goalie can
          // set on a delayed release. Two recent feeds take that time away.
          const resetAngle=!powerPlay && !f.firstTouch && !f.screened && !f.tightCut &&
            !second && !tipped && !redirected && !f.tipped ?
            clamp(movement/.58,0,1)*clamp((1.36-movement)/.36,0,1)*(.5+.5*square) : 0;
          const pkRead=powerPlay && goalie && !second && !redirected && !tipped && !f.tipped
            ? boxRead(square,goalie.vz,movement)*(f.screened?.42:1) : 0;
          // Check the swept puck against the keeper's cover in front of
          // the line. A square keeper can seal the low lane with the pads,
          // while a sliding keeper leaves the five-hole and weak side open.
          let bodyCover=0;
          if(goalie && !earlySave && !open && Math.abs(f.vx)>1){
            const back=clamp((puck.x-goalie.x)/f.vx,0,dt);
            const lateral=Math.abs(padLane-(goalie.z-goalie.vz*back));
            const y=puck.y-(f.vy??0)*back-.5*GRAVITY*back*back;
            const bib=clamp((.31-lateral)/.16,0,1)*clamp((y-.31)/.28,0,1)*clamp((1.30-y)/.22,0,1);
            const set=clamp(1-Math.abs(goalie.vz)/3,0,1)*clamp((distance-1.6)/4,0,1);
            const pads=clamp((.66-lateral)/.32,0,1)*clamp((.40-y)/.21,0,1)*set;
            const sight=f.screened || tipped || redirected || f.tipped || second ? .48 : .88;
            bodyCover=Math.max(bib,pads)*sight;
          }
          const quality = clear ? 0 : open || !goalie ? 1 : Math.max(stretch,(1-bodyCover)*clamp(
            pace*(1-.38*tracking-.53*singleRead)*(1-.32*pkRead*(1-catchQuality)-.16*resetAngle)*((.066 +
              (this.player(f.shooter).attributes.accuracy - 70) * 0.001 +
              (read
                ? gap*.024 + (75-read.reflexes)*.001 -
                  square*(f.screened ? .008 : .028)*clamp((read.goaliePosition ?? 75)/75,.6,1.3)
                : 0.9)) *
              range*readShot +
              second + cut + Math.max(offPass, seam*range) + finishWindow +
              screen + reaching*(1-.45*setRead) - tracked - .018*setRead + tired*(second?.016:.006)),
            .02-.01*tracking-.006*singleRead,
            0.99,
          ));
          this.result.xg[f.side] += quality;
          const where = {
            x: puck.x,
            z: puck.z,
            height: puck.y/GOAL_HEIGHT,
          };
          // Once a legal shot has fully crossed an unguarded net it cannot
          // become a save. Keep consuming one draw for the shot as before.
          if ((this.rng.next() < quality && !earlySave) || !goalie) {
            if (f.creaseReview==="interference" && goalie) {
              this.emit("shot", shooter, "Гол отменён после видеопросмотра: помеха вратарю", quality);
              this.stopPlay("save", goalie.side, goalie.id, {x:Math.sign(puck.x)*(RINK.blueLine-1.5),z:Math.sign(puck.z || 1)*7});
              const stop=this.frame.stoppage;
              if (stop) Object.assign(stop,{phase:"review", review:"interference", length:7.5, crossing:{x:puck.x,y:puck.y,z:puck.z}});
            } else {
              this.result.goals[f.side]++;
              this.player(f.shooter).stats.g++;
              if (goalie) this.player(goalie.id).stats.ga++;
              const assists = lastAssists(this.touches,f.shooter);
              assists.forEach((id) => this.player(id).stats.a++);
              const counts = this.counts();
              const strength=counts[f.side]-counts[1-f.side];
              if(strength>0)this.result.pp[f.side]++;
              if (this.aggregate?.chl?strength<0:strength>0) {
                const released=this.aggregate?.chl?f.side:1-f.side;
                const index = this.penalties.findIndex((p) => p.side===released);
                if (index >= 0) this.penalties.splice(index, 1);
                this.syncPenaltyBox(true);
              }
              this.cue("goal", shooter.id, goalie?.id, where);
              this.emit(
                "goal",
                shooter,
                goalie ? "ГОЛ" : "Гол в пустые ворота",
                quality,
              );
              const goal=this.result.events.at(-1)!;
              goal.assists=assists.map(id=>this.player(id).name);
              if(!goalie)goal.emptyNet=true;
              // Use strength before the release and the actual skaters on
              // the goal frame, including a sixth attacker but no goalies.
              if(powerPlay)goal.specialTeam="PP";
              else {
                if(counts[f.side]<counts[1-f.side])goal.specialTeam="SH";
                for(const [side,ids] of goal.skaters!.entries()){
                  for(const id of ids)this.player(id).stats.plus+=side===f.side?1:-1;
                }
              }
              // Retain the actual crossing for the net response and goal camera.
              this.frame.puck = {x:puck.x,y:puck.y,z:puck.z};
              const ends = this.time > 3600;
              this.stopPlay("goal", f.side, shooter.id, CENTER_DOT, ends);
              if(this.frame.stoppage)Object.assign(this.frame.stoppage,{
                crossing:{...this.frame.puck},
                reaction:this.reactions.choose(shooter.id,this.time,
                  this.result.goals[f.side]-this.result.goals[1-f.side],!goalie),
              } satisfies Partial<SpatialStoppage>);
              if (f.creaseReview && this.frame.stoppage)
                Object.assign(this.frame.stoppage,{phase:"review",review:"confirmed",length:7.5});
              if (ends) return;
            }
          } else {


            const control = goalie ? (this.player(goalie.id).attributes.reboundControl ?? 70)-tired*9 : 70;
            const rebound =
              !!goalie &&
              this.rng.next() < clamp(.28 - square*.09 + (f.screened ? .19 : 0) + (f.height ?? .5)*.06 - (control-70)*.006,.08,.62);
            // A second touch off the post can start behind the pads.
            // Use the crease-side edge of that short flight for a reach
            // back, not the original shot's contact out in front.
            const reachBack=goalie && redirected && entry && start.x*entry.end>goalie.x*entry.end-.24
              ? {...goalie,x:entry.end*(Math.abs(start.x)+.24)} : goalie;
            const pocket=reachBack && goalieContact(reachBack,puck,f);
            const saveAt=pocket ? {x:pocket.x,z:pocket.z,height:pocket.y/GOAL_HEIGHT} : where;
            if (goalie && !rebound) this.cue("save", goalie.id, shooter.id, {...saveAt, screened:f.screened,saveOutcome:"held"});
            this.emit("shot", shooter, (f.screened ? "Бросок через трафик" : "Бросок") +
              (rebound ? " — отскок" : " — фиксация"), quality);
            if (goalie && rebound) {
              const spill=padRebound(reachBack??goalie,puck,f,control);
              const length=Math.hypot(spill.vx,spill.vz);
              this.cue("save",goalie.id,shooter.id,{...saveAt,screened:f.screened,saveOutcome:"rebound",
                reboundDirection:{x:spill.vx/length,z:spill.vz/length}});
              this.frame.puck=spill.point;
              this.flight = {
                vx:spill.vx, vz:spill.vz, vy:spill.vy, spin:spill.spin,
                remaining: 1.6,
                shooter: goalie.id,
                side: goalie.side,
                shot: false,
                kind: "loose",
              };
              this.reboundUntil = this.skatingTime + 2.5;
              // A save with a live rebound isn't possession. Keep the
              // shooter eligible for the assist until a defender controls it.
              if(this.touches.at(-1)!==f.shooter)this.touches.push(f.shooter);
            } else {
              // The goalie freezes the puck: restart in that end of the rink.
              if (pocket) this.frame.puck = pocket;
              const defending = 1 - f.side;
              this.stopPlay("save", defending, goalie?.id ?? shooter.id, this.zoneDot(defending));
            }
          }
        } else {
          // Missed the net: the puck rings around the end boards.
          f.shot = false;
          f.kind = "loose";
          f.remaining = 1.4;
        }
      } else if (!f.shot) {
        const icing=f.icingSide!==undefined && puck.x*this.direction(f.icingSide)>=RINK.goalLine;
        const lineTime=icing && f.icingSide!==undefined && puck.x!==start.x
          ? clamp((this.direction(f.icingSide)*RINK.goalLine-start.x)/(puck.x-start.x),0,1) : 1;
        const near=startedAsShot || this.frame.postContact ? [] : this.frame.bodies.flatMap((b,i)=>{
          if(b.goalie || !this.canRecover(b)) return [];
          const contact=receptionContact(from,puck,previousSkaters[i],b,previousBlades[i],this.blade(b),b.id===f.target);
          return contact && !(b.id===f.lastDeflector && contact.separating) && contact.t<=lineTime ? [{b,i,...contact}] : [];
        }).sort((a,b)=>a.t-b.t || a.gap-b.gap);
        const touch=near[0];
        if(icing && !touch && f.icingSide!==undefined){
          const offender=f.icingSide;
          this.flight=undefined;
          this.stopPlay("icing",offender,f.shooter,this.zoneDot(offender));
        }else{
          if(touch){
            const {b,i,t,bodyHit,gap}=touch;
            const point={x:start.x+(puck.x-start.x)*t,z:start.z+(puck.z-start.z)*t};
            const height=previousY+(puck.y-previousY)*t;
            const mate=b.side===f.side, control=this.player(b.id).attributes.puckControl??70;
            const vx=f.vx-b.vx, vz=f.vz-b.vz, pace=Math.hypot(vx,vz);
            // A receiver showing a clean blade can cushion a hard feed.
            // Skates, unplanned deflections and long reaches get no help.
            const prepared=mate && b.id===f.target && !bodyHit && f.kind==="pass" &&
              f.releasePoint && (finishRoute(f.releasePoint,point,this.direction(b.side),this.touches.at(-2)===b.id) ||
                f.offer && this.thirdArrival?.runner===b.id && this.thirdArrival.passer===f.shooter &&
                this.thirdArrival.until>this.skatingTime);
            // The first swept hit is on the outside of the reach circle.
            // Grade a planned catch by lateral miss, not that circle's radius.
            const offered=mate && b.id===f.target && !bodyHit && f.kind==="pass";
            const miss=offered ? bladeMiss(touch.offsetX,touch.offsetZ,vx,vz) : gap;
            const reception=clamp(.92+(control-70)*.006-Math.max(0,pace-9)*.02-miss*.29+
              (b.id===f.target ? (prepared?.19:.12) : mate ? 0 : -.19),.22,.98);
            if(height>.24 || (bodyHit && pace>10) || (pace>4 && this.rng.next()>=reception)){
              // Use the surface actually hit (including the reach between
              // blade and boot), rather than always bouncing off the toe.
              atImpact(t);
              let {offsetX:nx,offsetZ:nz}=touch;
              if(gap<.001){nx=-vx;nz=-vz;}
              const length=Math.hypot(nx,nz)||1;
              surfaceImpulse(f,nx/length,nz/length,b.vx,b.vz,bodyHit?.22:clamp(.39-(control-65)*.005,.19,.44),bodyHit?.38:.27);
              // A teammate's stick redirect counts as a touch. Keep the
              // original passer as a helper if the redirect goes straight in.
              if(mate && !bodyHit && this.touches.at(-1)!==b.id){
                this.touches.push(b.id);
                f.shooter=b.id;
                this.lastSkaterTouch[b.side]=b.id;
              }
              f.lastDeflector=b.id;
              puck.spin=f.spin;
              elapsed=t;
              from={...point,y:height};
              Object.assign(puck,point,{y:height});
              // Retain a deflection in the goal mouth at the contact
              // point; its next segment still needs a line/post test.
              const deflected={...puck},out={...f};
              stepPuck(deflected,out,dt*(1-t));
              if(!readGoalLine(puck,deflected) && !netContact(point,deflected)){
                Object.assign(puck,deflected);Object.assign(f,out);
              }
              this.cue("receive",b.id,f.shooter,{...point,reception:{vx,vz,contact:bodyHit?"body":"deflection"}});
              f.kind="loose"; f.target=undefined; f.icingSide=undefined;
            }else{
              // Only the fraction before contact belongs to the pass.
              // Integrate the cushioned glide for the remainder, so neither
              // the puck nor the receiving blade pauses mid-stride.
              const timeLeft=dt*(1-t);
              const moving={x:previousSkaters[i].x*(1-t)+b.x*t,z:previousSkaters[i].z*(1-t)+b.z*t};
              this.takePuck(b,mate && f.kind==="pass" ? f.shooter : undefined,point,{vx,vz,contact:"trap"},moving);
              if(timeLeft>1e-5){
                const blade=this.blade(b);
                this.carry.advance(puck,b,{x:blade.x+moving.x-b.x,z:blade.z+moving.z-b.z},blade,
                  timeLeft,control,this.stickSides.get(b.id)??1,false,0,moving);
              }
              if(!mate && f.kind==="pass") this.emit("turnover",b,"Перехват");
            }
          }
          if (this.flight && Math.hypot(f.vx, f.vz) < .25 && puck.y <= PUCK_ICE_Y && !f.vy)
            this.flight = undefined;
        }
      }
      // The scoring window can expire while a deflected shot is airborne.
      // Keep integrating gravity and lateral momentum until a real stop.
      if (this.flight===f && f.shot && f.remaining <= 0) {
        f.shot=false;f.kind="loose";f.tipTarget=undefined;f.remaining=1.2;
      }
      if (this.flight === f) {
        if (bounceAtBoards(puck, f, from, dt*(1-elapsed),hit=>{this.frame.railContact={...hit,t:elapsed+(1-elapsed)*hit.t}})) {
          puck.spin=f.spin;
          f.kind = "loose";
          f.target = undefined;
        }
        if (f.kind === "pass" && f.remaining <= 0) {
          f.kind = "loose";
          f.target = undefined;
        }
      }
    }
    if(!this.owner && !this.frame.stoppage && Math.abs(puck.x)>RINK.goalLine && this.flight?.kind!=="pass"){
      const keeper=this.frame.bodies.find(b=>b.goalie && Math.hypot(b.x-puck.x,b.z-puck.z)<.86 && this.canPlayBehindNet(b,puck));
      if(keeper) this.goalieOutlet(keeper,puck);
    }
    if (!this.owner && !this.flight && !this.frame.stoppage) {
      const nearest = this.frame.bodies
        .flatMap((b,i)=>{
          if(b.goalie || !this.canRecover(b) || puck.y>.23) return [];
          const touch=receptionContact(puck,puck,previousSkaters[i],b,previousBlades[i],this.blade(b),true);
          return touch ? [{b,...touch}] : [];
        })
        .sort((a,b) => a.gap-b.gap)[0];
      if (nearest) this.takePuck(nearest.b);
    }
    // A goalie can smother a slow second puck after a short reach.
    // Test skater contacts first and never register a second shot or save.
    const disk=this.frame.puck;
    const keeper=loose && !this.owner && !this.frame.stoppage && inScramble(disk) &&
      disk.y<.105 && (!this.flight || this.flight.kind==="loose" && Math.hypot(this.flight.vx,this.flight.vz)<2.1)
      ? bodies.find(b=>b.goalie && b.side===defending && Math.hypot(b.x-disk.x,b.z-disk.z)<.83 && !netContact(b,disk)):undefined;
    if(!keeper)this.coverAttempt=undefined;
    else if(this.coverAttempt?.id!==keeper.id)this.coverAttempt={id:keeper.id,since:this.skatingTime};
    else if(this.skatingTime-this.coverAttempt.since>=.199){
      this.cue("save",keeper.id,undefined,{x:disk.x,z:disk.z,height:disk.y,saveOutcome:"held"});
      this.stopPlay("save",defending,keeper.id,this.zoneDot(defending));
    }
    // The boards or the goal can keep a parked puck beyond the nominal
    // blade offset. Give nearby skaters a reach, then whistle a trapped puck.
    if (!this.owner && !this.frame.stoppage && Math.hypot(puck.x-previousX,puck.z-previousZ)<.09) {
      if (!this.looseAnchor || Math.hypot(puck.x-this.looseAnchor.x,puck.z-this.looseAnchor.z)>.35)
        this.looseAnchor = { x:puck.x, z:puck.z, since:this.skatingTime };
      const age = this.skatingTime-this.looseAnchor.since;
      if (age > 1.1 && puck.y < .2) {
        const reaching = this.frame.bodies.filter(b => !b.goalie && this.canRecover(b))
          .sort((a,b) => Math.hypot(a.x-puck.x,a.z-puck.z)-Math.hypot(b.x-puck.x,b.z-puck.z))[0];
        if (reaching && !loose && Math.hypot(reaching.x-puck.x,reaching.z-puck.z)<1.24)
          this.takePuck(reaching, undefined, puck);
        else if (reaching && age > 4) {
          const x = Math.abs(puck.x)>RINK.blueLine ? RINK.dotX : RINK.blueLine-1.5;
          this.stopPlay("trapped", reaching.side, reaching.id, {x:Math.sign(puck.x)*x,z:Math.sign(puck.z || 1)*RINK.dotZ});
        }
      }
    } else this.looseAnchor = undefined;
    if(this.frame.contest){
      if(this.frame.duel && !this.frame.stoppage && !this.wrist && !this.pendingPass)
        reachIn(this.frame.contest,this.frame.bodies,puck,this.frame.duel.age);
      else this.frame.contest=undefined;
    }
    let carrier = this.frame.bodies.find((b) => b.id === this.owner);
    if (carrier && !this.frame.stoppage && carrier.side !== this.frame.delayedOffside) {
      // A pinned puck must have a way out. After a sustained battle pry
      // it to the free side, never across the goal line as an uncredited shot.
      const duel=this.frame.duel;
      let freed=false;
      const contest=this.frame.contest;
      if(contest && duel && !this.pendingPass && !this.wrist && carrier===owner){
        for(const h of contest.helpers){
          const helper=this.frame.bodies.find(b=>b.id===h.id)!;
          const v=pryRim(h,helper,puck,{x:previousX,z:previousZ},
            {vx:this.carry.vx,vz:this.carry.vz,spin:this.carry.spin},dt);
          if(!v)continue;
          this.cue("check",helper.id,carrier.id,{contact:"stick",x:puck.x,z:puck.z});
          this.releasePuck(carrier);
          this.battles.recovery.set(carrier.id,this.skatingTime+.23);
          this.flight={...v,vy:0,remaining:.72,shooter:helper.id,side:helper.side,kind:"loose",shot:false};
          freed=true;break;
        }
      }
      if(!freed && duel && duel.age>=1.15 && duel.zone!=="screen" && !this.wrist && !this.pendingPass &&
          parked>1.1 && (carrier.id===duel.inside||carrier.id===duel.outside) && duel.lean>.34){
        const sign=Math.sign(puck.z||duel.side);
        const lateral=duel.zone==="boards"?-sign:sign;
        const outlets=[lateral,-lateral].map(side=>{
          const lane=insideRink(puck.x-1.6*Math.sign(puck.x||1),puck.z+side*3.1,.3);
          const room=this.frame.bodies.reduce((sum,b)=>sum+Math.max(0,1.3-Math.hypot(b.x-lane.x,b.z-lane.z)),0);
          return {lane,cost:room+(netContact(puck,lane)?10:0)-Math.hypot(lane.x-puck.x,lane.z-puck.z)};
        }).sort((a,b)=>a.cost-b.cost);
        const lane=outlets[0].lane;
        // It is the carrier who chips out. A closing opponent may
        // still break up the motion before release.
        this.queueChip(carrier,lane,5.4);
      }else if(!freed && carrier===owner)this.challengeCarrier(carrier,previousSkaters,dt,impact,
        {x:previousX,z:previousZ},previousProbe);
      // A poke, pin or fracture can release the puck in this very tick.
      // Never let the dispossessed skater schedule a pass after contact.
      if(carrier.id!==this.owner)carrier=undefined;
    }
    if (this.frame.delayedOffside !== undefined) {
      const side = this.frame.delayedOffside, dir = this.direction(side);
      if (this.frame.puck.x * dir < RINK.blueLine - .15 - .038 || !this.frame.bodies.some(b => b.side === side && !b.goalie && b.x * dir > RINK.blueLine + .15 + .32))
        this.frame.delayedOffside = undefined;
    }
    if (carrier && carrier.side === this.frame.delayedOffside) this.whistleOffside(carrier);
    else if (carrier && this.frame.delayedOffside !== undefined && !this.frame.stoppage) {
      const forechecker = this.frame.bodies.find(b => b.side === this.frame.delayedOffside &&
        !b.goalie && Math.hypot(b.x-carrier.x, b.z-carrier.z) < 1.25);
      if (forechecker) this.whistleOffside(forechecker);
      else if (this.skatingTime >= this.decision) this.decide(carrier,spots);
    } else if (carrier && this.skatingTime >= this.decision && !this.frame.stoppage) {
      this.decide(carrier,spots);
    }
    if(this.frame.wallRead && (this.frame.wallRead.carrier!==this.owner || this.frame.stoppage))
      this.frame.wallRead=undefined;
    this.frame.passTarget=this.flight?.kind==="pass"?this.flight.target:undefined;
    const setup=this.pendingPass;
    if(setup && !setup.drawRival && setup.passer===this.owner && !this.frame.stoppage){
      // Decisions are tested against the rounded simulation clock. Account
      // for a fractional wait and for a boundary falling just past a tick.
      let ticks=Math.max(1,Math.round((setup.at-this.skatingTime)*10));
      if(Math.round((this.time+ticks*.1*this.clockRate)*10)/10/this.clockRate<setup.at)ticks++;
      const x=setup.aim.x-puck.x,z=setup.aim.z-puck.z;
      const scale=setup.speed/Math.max(.1,Math.hypot(x,z));
      // A chip into space has the same physical push but no receiver.
      // Keep it out of pass decisions, completion and passing statistics.
      this.frame[setup.chip?"chipPlay":"passPlay"]={id:setup.passer,target:setup.target,age:-.1*ticks,vx:x*scale,vz:z*scale,dx:0,dz:0};
    }
    for(const b of this.frame.bodies){
      if(b.shooting && b.shooting.age<=0 && b.id!==this.owner &&
         !(b.shooting.age===0 && this.flight?.shot && this.flight.shooter===b.id))b.shooting=undefined;
    }
    const load=this.wrist?.quick;
    if(this.wrist && load && this.wrist.shooter===this.owner && carrier && !this.frame.stoppage && this.wrist.at-this.skatingTime<=load.load+1e-6){
      const dz=this.wrist.z-puck.z;
      const axis=unitAxis(this.direction(carrier.side)*RINK.goalLine-puck.x,dz);
      this.frame.strike={id:carrier.id,kind:load.kind,load:load.load,low:!!load.target,
        age:Math.min(-.1,this.skatingTime-this.wrist.at),point:{...puck},axis};
    }
    const moving=this.flight;
    if(moving?.shot && moving.tipTarget && !this.frame.stoppage){
      const skater=this.frame.bodies.find(o=>o.id===moving.tipTarget);
      if(skater){
        const lane=deflectionLane(puck,skater,this.blade(skater));
        const v2=moving.vx*moving.vx+moving.vz*moving.vz;
        const eta=((lane.x-puck.x)*moving.vx+(lane.z-puck.z)*moving.vz)/Math.max(1,v2);
        if(eta>0 && eta<.36)this.frame.tipPlay={id:skater.id,kind:"tip",load:.22,age:-eta,
          point:{x:puck.x+eta*moving.vx,z:puck.z+eta*moving.vz,y:Math.max(.018,puck.y+(moving.vy??0)*eta-.5*GRAVITY*eta*eta)},
          axis:unitAxis(moving.vx,moving.vz)};
      }
    }
    this.frame.windupAge=this.wrist && !load && this.owner===this.wrist.shooter && this.wrist.at-this.skatingTime<=WRIST_RELEASE+1e-6 ?
      clamp(WRIST_RELEASE+this.skatingTime-this.wrist.at,0,WRIST_RELEASE) : undefined;
    this.frame.carrierId = this.owner || undefined;
    if(this.frame.slotRead){
      const current=this.flight;
      const spill=current?.kind==="loose" && this.skatingTime<=this.reboundUntil &&
        this.player(current.shooter).pos==="G";
      const side=this.owner ? carrier?.side :
        current?.shot || current?.kind==="pass"?current.side:spill && current?1-current.side:undefined;
      if(side===undefined || !this.slot.onAttack(side) || this.frame.delayedOffside!==undefined ||
          this.frame.puck.x*this.direction(side)<RINK.blueLine || carrier?.goalie ||
          this.owner===this.frame.slotRead.finisher && this.frame.slotRead.phase!=="rebound"){
        this.frame.slotRead=undefined;
      }else if(current?.shot || spill){
        this.frame.slotRead={...this.frame.slotRead,phase:spill?"rebound":"shot"};
      }
    }
    // A scoreless playoff overtime ends with a real break. The coach can
    // adjust lines before the next 20 minutes of sudden death.
    const level=this.result.goals[0]+(this.aggregate?.lead??0)===this.result.goals[1];
    const playoffBreak=this.playoffs && this.time>3600 && this.time<this.overtime.until && this.time%1200===0 && level;
    if (this.time === 1200 || this.time === 2400 || playoffBreak) {
      this.flushStoppage();
      this.confidence.clear();
      this.intermission = true;
      this.changeAtWhistle("save", -1);
      this.faceoff();
    }
    if (this.time === 3600) {
      this.flushStoppage();
      if (this.aggregate?.first || !level) this.finish();
      else {
        this.result.ot = true;
        this.confidence.clear();
        this.intermission = true;
        this.pullGoalie.fill(false);
        this.autoExtra.fill(false);
        this.manualNet.fill(false);
        this.changeShift();
        this.faceoff();
      }
    }
    if (this.overtime.shootout && this.time >= this.overtime.until && !this.done) {
      this.result.so = true;
      const goalies=this.teams.map((team,i)=>{
        const id=this.frame.bodies.find(b=>b.side===i && b.goalie)?.id??team.goalie;
        return team.players.find(p=>p.id===id && p.pos==="G" && !p.injury) ??
          team.players.find(p=>p.pos==="G"&&!p.injury)!;
      });
      const blocked=this.teams.map((_,side)=>[...this.penalties,...this.majors].filter(p=>p.side===side&&p.until>this.time).map(p=>p.id));
      const series=this.result.shootout=resolveShootout(this.teams,goalies,
        new RNG(this.rng.int(0,0xffffffff)^0x3c6ef372),this.shootoutOrders,blocked,this.shootoutRounds);
      const winner=series.attempts[series.deciding];
      this.result.goals[winner.side]++;
      this.emit("shootout",{id:winner.player,side:winner.side,x:0,z:0},"Победа по буллитам");
      this.finish();
    }
  }
  private challengeCarrier(owner: SkaterBody, previous: (Dot & {vx:number;vz:number})[], dt: number,
                           impact:{id:string;meet:ShoulderMeet}|undefined, beforePuck:Dot, prior?:PokePlay) {
    const puck = this.frame.puck;
    const oldOwner = previous[this.frame.bodies.indexOf(owner)] ?? owner;
    const challenger = this.frame.bodies
      .map((b, index) => ({ b, before: previous[index] ?? b }))
      .filter(({ b }) => b.side !== owner.side && !b.goalie && !this.changing.includes(b.id)
        && this.canRecover(b) && !this.frame.contest?.helpers.some(h=>h.id===b.id))
      .map(({ b, before }) => {
        const blade = this.blade(b);
        const dx = owner.x - b.x, dz = owner.z - b.z;
        const gap = Math.hypot(dx, dz);
        const oldDx=oldOwner.x-before.x,oldDz=oldOwner.z-before.z;
        const oldGap=Math.hypot(oldDx,oldDz);
        const meet=impact?.id===b.id && gap<=1.01?impact.meet:undefined;
        const nx=meet?.nx ?? dx/(gap||1),nz=meet?.nz ?? dz/(gap||1);
        const closing=meet?.closing ?? Math.max((oldGap-gap)/dt,(before.vx-oldOwner.vx)*nx+(before.vz-oldOwner.vz)*nz);
        return { b, before, gap, closing, nx,nz,meet,stickGap: Math.hypot(blade.x-puck.x, blade.z-puck.z) };
      })
      .filter(({ b,gap,stickGap }) => gap<1.14 || stickGap<.68 || b.id===prior?.id && Math.hypot(b.x-puck.x,b.z-puck.z)<1.55)
      .sort((a,b)=>Number(!!b.meet)-Number(!!a.meet) ||
        Math.min(a.gap-.65,a.stickGap)-Math.min(b.gap-.65,b.stickGap))[0];
    if (!challenger) return;
    const { b: pressure, gap, closing, stickGap,nx,nz,meet } = challenger;
    const alongBoards=meet && pinnedAtWall(owner,meet);
    if(gap<1.09){
      // A shoulder contest is visible even if the carrier protects the puck.
      // Share a common line of contact rather than two unrelated idle poses.
      const strength=clamp((1.10-gap)*3.3+Math.max(0,closing)*.09,.05,1);
      this.frame.challenge={a:pressure.id,b:owner.id,nx,nz,load:strength};
    }
    const probe=!meet && !owner.goalie && puck.y<.09 && this.skatingTime+.18>=this.nextChallenge
      ? probeStick(pressure,challenger.before,owner.id,this.blade(pressure),puck,this.frame.bodies,prior,dt)
      : undefined;
    this.frame.pokePlay=probe;
    if (this.skatingTime < this.nextChallenge) return;
    const rival = this.teams[pressure.side].tactics;
    const checking = this.player(pressure.id).attributes.checking ?? 70;
    const control = this.player(owner.id).attributes.puckControl ?? 70;
    const body=meet && (closing>=1.45 || alongBoards)?meet:undefined;
    const poke=probe && pokeContact(probe,pressure,puck,beforePuck,this.carry,dt);
    const due=this.fightsAt[0];
    if(due!==undefined && this.time>=due && this.time<3599 && !owner.goalie && !pressure.goalie
      && !this.penalties.length && !this.pullGoalie.some(Boolean) && this.time%1200<1197
      && !this.changing.includes(pressure.id) && !this.changing.includes(owner.id)
      && (body || (this.time>due+30 && gap<1.10))){
      this.fightsAt.shift();
      for(const player of [pressure,owner]){
        this.majors.push({id:player.id,side:player.side,until:this.time+MAJOR_SECONDS,coincidental:true});
        this.player(player.id).stats.pim+=5;
        this.emit("penalty",player,"Драка · 5 минут",undefined,"fighting");
      }
      this.syncPenaltyBox();
      this.cue("check",pressure.id,owner.id,{contact:"body",impact:{nx,nz,load:.64}});
      this.cue("penalty",pressure.id,owner.id);
      const fight:Fight={a:pressure.id,b:owner.id,x:clamp((pressure.x+owner.x)*.5,-21.5,21.5),
        z:clamp((pressure.z+owner.z)*.5,-10.3,10.3),
        angle:Math.atan2(owner.z-pressure.z,owner.x-pressure.x),style:Math.floor(due*10)%6};
      this.frame.duel=undefined;
      this.frame.pokePlay=undefined;
      this.frame.stickPlay=undefined;
      this.stopPlay("penalty",pressure.side,pressure.id,this.zoneDot(pressure.side));
      if(this.frame.stoppage)Object.assign(this.frame.stoppage,{fight,infraction:"fighting",length:FIGHT_LENGTH});
      return;
    }
    if (!body && !poke) return;
    const exposed=this.frame.stickPlay && !this.frame.stickPlay.contact;
    const commitment=checkCommitment(rival.physical);
    const response=body && hitResponse(pressure,owner,body,checking-control+commitment*6);
    const challengeBias=commitment*(body ? .028 : -.017);
    const chance=clamp(.21+(checking-control)*.005+challengeBias+
      (response?(response.load-.24)*.68+(alongBoards?.085:0):(exposed?.225:.115)-stickGap*.2),.09,.64);
    this.nextChallenge = this.skatingTime + (body ? .7 : .5);
    const challenge=this.rng.next();
    const risk=body?minorRisk(rival,this.player(pressure.id).attributes.discipline,this.clockRate):0;
    const canCall=this.penalties.filter(p=>p.side===pressure.side).length<2;
    const held=!!body && canCall && challenge>=chance &&
      challenge<chance+lateHoldRisk(chance,risk,body.square,!!alongBoards);
    if (challenge >= chance && !held) {
      // The defender missed: keep the blade on the approach side.
      if(probe) this.frame.pokePlay=undefined;
      return;
    }
    if(probe && poke && !held)probe.touch=true;
    if (held || body && this.rng.next() < risk && canCall) {
      this.penalties.push({ id: pressure.id, side: pressure.side, until: this.time + RULES.minorPenaltySeconds });
      this.syncPenaltyBox();
      this.player(pressure.id).stats.pim += 2;
      this.cue("check", pressure.id, owner.id);
      // A late wrap is holding. For a landed check distinguish a forceful
      // shoulder (including a pin against the wall) from a slow tie-up.
      const infraction=!held && response && (response.load>(alongBoards?.29:.33) ||
        Math.hypot(pressure.vx-owner.vx,pressure.vz-owner.vz)>2.35) ? "roughing" : "holding";
      this.emit("penalty", pressure, infraction==="holding" ? "2 минуты за задержку соперника" : "2 минуты за грубость", undefined, infraction);
      this.cue("penalty", pressure.id, owner.id);
      this.stopPlay("penalty", pressure.side, pressure.id, this.zoneDot(pressure.side));
      if(this.frame.stoppage) this.frame.stoppage.infraction=infraction;
    } else if (body || stickGap > .22 || Math.hypot(this.carry.vx-pressure.vx,this.carry.vz-pressure.vz)>3.4) {
      // Body check: the puck squirts loose and the battle goes on.
      const load=response?.load??.30;
      const hardHit=response?.hardHit;
      const pin=!!(body && alongBoards && !hardHit);
      if(body){
        finishShoulder(pressure,owner,body,pin);
        const squareLoad=load*(.32+.68*body.square);
        this.drives.get(owner.id)!.brace(this.skatingTime,squareLoad);
        this.drives.get(pressure.id)!.brace(this.skatingTime,.62*squareLoad);
      }
      this.cue("check", pressure.id, owner.id, { contact: body ? (pin?"pin":"body") : "stick",impact:{nx,nz,load} });
      if (hardHit) this.emit("hit", pressure, alongBoards ? "Силовой приём у борта" : "Силовой приём");
      // Only a shaft under a blade check or trapped at the wall can snap.
      // Settle the live puck through the same loose-puck solver below.
      if((pin || !body) && !this.frame.brokenShaft && !this.wrist && !this.pendingPass){
        const broken=this.equipment.stress(this.frame.tick,owner.id,"battle",puck.x,puck.z,
          owner.vx*.48+nx*1.6,owner.vz*.48+nz*1.6,load,this.liveTicks);
        if(broken)this.snapShaft(owner,broken);
      }
      if(pin && !owner.missingStick && !this.wrist && !this.pendingPass && load<.86){
        // A carrier with his hips against the rail can protect the puck and
        // kick it to one available teammate instead of spilling it every time.
        const wall=boardEdge(owner.x,owner.z);
        const candidates=this.frame.bodies.filter(b=>b.side===owner.side && b!==owner && !b.goalie)
          .map(b=>{
            const dx=b.x-owner.x,dz=b.z-owner.z;
            const along=-wall.nz*dx+wall.nx*dz;
            const sign=Math.sign(along)||1;
            const lane=insideRink(owner.x-wall.nz*sign*2.7-wall.nx*.8,owner.z+wall.nx*sign*2.7-wall.nz*.8,.7);
            return {b,lane,gap:Math.hypot(b.x-lane.x,b.z-lane.z)};
          }).filter(({gap,lane})=>gap<3.6 && !netContact(puck,lane) &&
            !this.frame.bodies.some(b=>b.side!==owner.side && b!==pressure && closestOnPath(puck,lane,b).gap<.9))
          .sort((a,b)=>a.gap-b.gap);
        const support=candidates[0];
        if(support && this.rng.next()<clamp(.52+(control-checking)*.012,.23,.78)){
          const until=this.skatingTime+.44+Math.min(.24,support.gap*.07);
          this.boardContact={hitter:pressure.id,carrier:owner.id,until,outlet:support.b.id,lane:support.lane};
          this.nextChallenge=until+.26;
          this.pendingPass={passer:owner.id,target:support.b.id,aim:support.lane,speed:7.8,at:until};
          this.decision=until;
          this.cue("pass",owner.id,support.b.id,support.lane);
          return;
        }
      }
      this.releasePuck(owner);
      this.flight = {
        vx:this.carry.vx,vz:this.carry.vz,spin:this.carry.spin,
        vy: 0,
        remaining: 0.9,
        shooter: owner.id,
        side: owner.side,
        shot: false,
        kind: "loose",
      };
      if(poke)Object.assign(this.flight,{vx:poke.vx,vz:poke.vz,spin:poke.spin});
      if(body && response && !pin){
        // The impulse goes through the pads. The disc was already
        // integrated by BladeCarry, so do not give it a second kick.
        // The player receiving a square check has to find a fresh edge
        // before turning back. The heavier skater carries more momentum.
        this.battles.recovery.set(owner.id,this.skatingTime+response.plant);
        this.battles.recovery.set(pressure.id,this.skatingTime+response.follow);
      }
      if (body && alongBoards) {
        this.boardContact={hitter:pressure.id,carrier:owner.id,until:this.skatingTime+(pin?.48+.18*load:.32)};
        // A puck already sliding down the kick plate keeps its tangent.
        // bounceAtBoards resolves actual wall contact on the next step.
        absorbRail(pressure,owner,pin);
      }
      this.player(owner.id).fatigue = clamp(this.player(owner.id).fatigue + 0.6, 0, 100);
    } else {
      this.takePuck(pressure);
      this.cue("check", pressure.id, owner.id, { contact: "stick" });
      this.emit("turnover", pressure, "Отбор шайбы");
    }
  }

  private abortShot(owner:SkaterBody){
    owner.shooting=undefined;
    this.wrist=undefined;
    this.nextShot[owner.side]=this.time;
    this.decision=this.skatingTime+.18;
  }
  private launchShot(owner:SkaterBody,tz:number,elevation:number,release:NonNullable<SpatialCue["release"]>,tipper?:SkaterBody){
    const dir=this.direction(owner.side),netX=dir*RINK.goalLine,origin=this.frame.puck;
    const distance=Math.hypot(netX-origin.x,origin.z);
      const keeper=this.frame.bodies.find(b=>b.side!==owner.side && b.goalie);
      const screened=releaseScreen(keeper,owner,origin,this.frame.bodies,dir);

      const touch=tipper && deflectionLane(origin,tipper,this.blade(tipper));
      const dx = dir * (RINK.goalLine+PUCK_RADIUS) - this.frame.puck.x,
        dz = touch && (touch.x-origin.x)*dir>.75 ? (touch.z-origin.z)*dx/(touch.x-origin.x) : tz-origin.z,
        length = Math.max(0.1, Math.hypot(dx, dz));
      if(!owner.shooting || !this.canRecover(owner) ||
         !releaseReady(owner,origin,dir,owner.shooting,{x:dx,z:dz})){
        this.abortShot(owner);
        return;
      }
      const review=this.result.planReview?.[owner.side];
      if(review && this.quickRelease?.called && this.quickRelease.id===owner.id &&
          this.skatingTime<=this.quickRelease.until+.5)review.releases++;
      const speed = tipper ? 20 : release==="backhand" ? 18 : release==="snap" ? 24 : release==="slap" ? 34 : 29;
      const travel = length / speed;

      this.flight = {
        vx: dx / travel,
        vz: dz / travel,
        // A release from the goal mouth cannot reach the top shelf in
        // a few milliseconds. Limit the upward component at the blade.
        vy: tipper ? .7 : Math.min(speed*.46,7.1,elevation / travel + GRAVITY * travel * .5),
        remaining: travel + .25,
        shooter: owner.id,
        side: owner.side,
        firstTouch:!tipper && this.receivedFeed?.receiver===owner.id &&
          this.skatingTime-this.receivedFeed.at<=.41 && (release==="snap" || release==="backhand"),
        setupQuality:this.receivedFeed?.receiver===owner.id
          ? this.receivedFeed.quality*clamp((2.3-(this.skatingTime-this.receivedFeed.at))/1.6,0,1) : 0,
        movement:this.swing*clamp((6-(this.skatingTime-this.lastExchange))/4,0,1),
        beatMarker:this.entry.beaten(owner.id),
        tightCut:this.entry.crossed(owner.id)&&inLowSlot(origin.x*dir,origin.z),
        tipTarget:tipper?.id, screened, shot: true,releasePoint:{x:origin.x,z:origin.z},
        height: elevation / GOAL_HEIGHT, spin:this.stickSides.get(owner.id)!*(release==="backhand"?-1:1)*speed*(release==="slap"?.85:1.65),
        distance,
      };
      owner.shooting={...owner.shooting,contact:{x:origin.x,z:origin.z},axis:unitAxis(dx,dz)};
      if(release!=="wrist"){
        this.frame.strike={id:owner.id,kind:release,age:0,low:!!tipper,load:this.wrist?.quick?.load??.1,
          axis:unitAxis(this.flight.vx,this.flight.vz),point:{x:origin.x,y:origin.y,z:origin.z}};
      }
      // Finish the loaded stroke. A snapped shaft delivers a weak,
      // deflected loose puck, not a 34 m/s shot or an invented save.
      if(!tipper && !this.frame.brokenShaft){
        const broken=this.equipment.stress(this.frame.tick,owner.id,release,origin.x,origin.z,
          dx/length*3+owner.vx*.33,dz/length*3+owner.vz*.33,1,this.liveTicks);
        if(broken){
          const drift=broken.spin*.16;
          this.flight={vx:dx/length*3.35-drift*dz/length,vz:dz/length*3.35+drift*dx/length,
            spin:broken.spin,vy:.24,remaining:.67,shooter:owner.id,side:owner.side,shot:false,kind:"loose"};
          this.snapShaft(owner,broken);
          this.releasePuck(owner);
          return;
        }
      }
      this.cue("shot", owner.id, undefined, { firstTouch:this.flight.firstTouch, launchVelocity:{x:this.flight.vx,z:this.flight.vz,y:this.flight.vy}, screened, height:Math.abs(tz)<GOAL_HALF_WIDTH ? this.flight.height : undefined,z:tz,release });
      this.releasePuck(owner);
  }
  private queueChip(owner:SkaterBody,aim:Dot,speed:number,runner?:string){
    this.pendingPass={passer:owner.id,target:"",chip:true,aim,speed,runner,at:this.skatingTime+.2};
    this.decision=this.skatingTime+.2;
    this.cue("pass",owner.id);
  }

  private decide(owner: SkaterBody, spots: Map<string,Dot>) {
    if(this.wrist?.shooter===owner.id){
      if(this.skatingTime+1e-7>=this.wrist.at){
        const {quick,z,elevation}=this.wrist;
        const target=quick?.target?this.frame.bodies.find(b=>b.id===quick.target &&
          b.side===owner.side && !this.changing.includes(b.id) &&
          (b.x-owner.x)*this.direction(owner.side)>1.5 && Math.abs(b.z)<4):undefined;
        if(quick?.target && !target)this.abortShot(owner);
        else this.launchShot(owner,z,elevation,quick?.kind??"wrist",target);
      }
      return;
    }
    if (this.pendingPass?.passer === owner.id) {
      const { at, target, aim: planned, speed } = this.pendingPass;
      if (this.skatingTime < at) return;
      if(this.pendingPass.chip){
        const p=this.frame.puck;
        if(netContact(p,planned) || Math.hypot(p.x-owner.x,p.z-owner.z)>1.24){
          this.pendingPass=undefined;
          this.decision=this.skatingTime+.1;
          return;
        }
        const axis=unitAxis(planned.x-p.x,planned.z-p.z);
        const vx=axis.x*speed,vz=axis.z*speed;
        const deep=!!this.pendingPass.runner && planned.x*this.direction(owner.side)>15;
        if(deep)this.pursuit={side:owner.side,runner:this.pendingPass.runner!,wing:Math.sign(planned.z||1),
          until:this.skatingTime+3.4,aim:planned};
        this.flight={vx,vz,vy:deep&&speed>14?1.18:0,remaining:deep?Math.hypot(planned.x-p.x,planned.z-p.z)/speed+1.55:1.35,
          shooter:owner.id,side:owner.side,kind:"dump",shot:false};
        this.frame.chipPlay={id:owner.id,target,age:0,vx,vz,dx:p.x-owner.x,dz:p.z-owner.z};
        this.releasePuck(owner);
        return;
      }
      const receiver=this.frame.bodies.find(b=>b.id===target);
      if(!receiver || this.changing.includes(target)){this.pendingPass=undefined;return;}
      const blade=this.blade(receiver);
      const {aim:live}=delivery(this.frame.puck,receiver,blade,speed,0,spots.get(target));
      const aim=insideRink(.16*planned.x+.84*live.x,.16*planned.z+.84*live.z,.55);
      if(netContact(this.frame.puck,aim)){this.pendingPass=undefined;this.decision=this.skatingTime+.15;return;}
      const dx = aim.x-this.frame.puck.x, dz = aim.z-this.frame.puck.z;
      const length = Math.max(.1, Math.hypot(dx, dz));
      this.flight = {
        vx: dx/length*speed, vz: dz/length*speed,
        releasePoint:{x:this.frame.puck.x,z:this.frame.puck.z},
        remaining: length/speed+.65, shooter: owner.id, side: owner.side,spin:this.stickSides.get(owner.id)!*speed*.85,
        shot: false, kind: "pass", target, offer:this.pendingPass.offer, fromDefensiveZone:this.frame.puck.x*this.direction(owner.side)<-RINK.blueLine,
      };
      if(!this.pendingPass.drawRival){
        if(this.cycle && this.cycle.wall===owner.id && this.cycle.cutter===target){
          this.cycle.returning=true;
          const review=this.result.planReview?.[owner.side];
          if(this.cycle.called && review)review.returnPasses=(review.returnPasses??0)+1;
        }else if(this.player(owner.id).pos==="D" && this.player(target).pos!=="D" &&
          owner.x*this.direction(owner.side)>RINK.blueLine && this.canExchange(owner.side)){
          const partner=this.frame.bodies.find(b=>b.side===owner.side && b!==owner && !b.goalie &&
            this.player(b.id).pos==="D" && !this.battles.recovery.has(b.id));
          this.cycle=partner && startExchange(owner,receiver,partner,this.frame.bodies,this.direction(owner.side),this.skatingTime,this.benchOrders[owner.side].points==="exchange");
          const review=this.result.planReview?.[owner.side];
          if(this.cycle?.called && review)review.cuts++;
        }else this.cycle=undefined;
        this.frame.passPlay={id:owner.id,target,age:0,vx:this.flight.vx,vz:this.flight.vz,
          dx:this.frame.puck.x-owner.x,dz:this.frame.puck.z-owner.z};
      }
      this.releasePuck(owner);
      this.decision = this.skatingTime + .3;
      return;
    }
    if(this.regroup?.holder===owner.id && !this.regroup.outlet)return;
    const outlet=this.regroup?.holder===owner.id && this.regroup.outlet;
    const tactics = this.teams[owner.side].tactics;
    const decisions = this.player(owner.id).attributes.decisions ?? 70;
    const dir = this.direction(owner.side);
    const adv = owner.x * dir;
    const opponents = this.frame.bodies.filter((b) => b.side !== owner.side && !b.goalie);
    const gapTo = (b: SkaterBody) => Math.hypot(b.x - owner.x, b.z - owner.z);
    const pressure = Math.min(...opponents.map(gapTo), 12);
    this.decision = this.skatingTime + (pressure < 2 ? .43 : .69) + (100 - decisions) * .007;
    const counts = this.counts();
    const own = counts[owner.side] + Number(this.pullGoalie[owner.side]);
    const them = counts[1 - owner.side] + Number(this.pullGoalie[1 - owner.side]);
    const situation = `${own}v${them}` as SpecialTeamsSituation;
    const style = this.teams[owner.side].specialTeams?.[situation]?.style;
    const transition=own===5 && them===5 && !this.penalties.length && !this.pullGoalie.some(Boolean)
      ? tactics.transition:undefined;
    const extra=this.pullGoalie[owner.side] && own>them;
    const vacant=this.pullGoalie[1-owner.side] && !this.pullGoalie[owner.side];
    const powerPlay=this.penalties.length>0 && own>them;
    const killing=this.penalties.length>0 && own<them;
    const late=own===5&&them===5?this.latePressure(owner.side):0;
    // The carrier holds for support when protecting a lead. Chasing teams
    // release earlier, but still have to clear the lane and set their feet.
    this.decision-=late*.105;
    const shooting =
      tactics.shooting / 100 + late*.105 +
      (style === "net-front" || style === "aggressive" ? 0.12 : style === "possession" ? -0.12 : 0);
    const netX = dir * RINK.goalLine;
    const distance = Math.hypot(netX - owner.x, owner.z);
    const rebound = this.skatingTime <= this.reboundUntil && distance < 9;
    const identity=this.style(owner.side,this.actualLine[owner.side]);
    const passing = this.player(owner.id).attributes.passing ?? 70;
    const creator=this.creation.get(owner.id)??0;
    const evenPlan=own===5 && them===5 && !this.penalties.length && !this.pullGoalie.some(Boolean);
    const opposingShape=this.currentForecheck(1-owner.side);
    const risk = clamp((tactics.passingRisk ?? 50) / 100 + late*.09,0,1);
    const origin = this.frame.puck;
    const send = (
      tx: number,
      tz: number,
      speed: number,
      kind: "pass" | "dump" | "clear",
      target?: string,
      icingSide?: number,
    ) => {
      const dx = tx - this.frame.puck.x,
        dz = tz - this.frame.puck.z,
        length = Math.max(0.1, Math.hypot(dx, dz));
      this.flight = {
        vx: (dx / length) * speed,
        vz: (dz / length) * speed,
        vy: kind === "dump" ? 1.25 : 0,
        remaining: length / speed + (kind === "pass" ? 0.6 : 1.8),spin:this.stickSides.get(owner.id)!*speed*(kind==="pass"?.85:.45),
        shooter: owner.id,
        side: owner.side,
        shot: false,
        kind,
        target,
        icingSide,
      };
      this.cue("pass", owner.id, target);
      this.releasePuck(owner);
    };
    if(killing){
      // Carry only on an actual break: already moving out with the puck and
      // no defender between the carrier and the slot. Otherwise use the glass.
      const openIce=adv>1 && pressure>3 && opponents.every(b=>(b.x-owner.x)*dir<.8 ||
        Math.abs(b.z-owner.z)>5.5 && Math.abs(b.z)>4);
      if(!openIce && this.counterCarrier!==owner.id){
        const flank=Math.sign(owner.z || 1);
        // Under pressure the killer can chip up the wall but cannot wind
        // up for a full-length clearance; the high skater can hold the line.
        const space=clamp((pressure-1.1)/4.6,0,1);
        const end=adv+9+space*43;
        const aim={x:dir*Math.min(28,end),z:flank*12.3};
        const chip=pressure<2.1 && Math.abs(owner.z)>4.4 && opponents.some(b=>{
          const touch=closestOnPath(origin,aim,b);
          return touch.t>.02 && touch.t<.55 && touch.gap<.92;
        });
        if(chip){
          // A square-up on the wall blocks the direct clearance. Chip
          // along the glass over the stick, not straight back at it.
          send(dir*Math.min(28,adv+4.5),flank*13.2,10.3,"clear");
          if(this.flight)this.flight.vy=2.8;
        }else send(aim.x,aim.z,8.2+space*12,"clear");
        return;
      }
    }
    const attackZone = adv >= RINK.blueLine;
    const pinned=this.assignedOnIce(owner.side);
    const openingPass=transition && this.changeOfPlay.outletOpen(owner.side,this.skatingTime)
      && !this.changing[owner.side]
      && this.frame.delayedOffside===undefined && !this.boardContact && !this.regroup;
    const candidates = this.frame.bodies.filter(b => b.side === owner.side && !b.goalie && b !== owner &&
      !this.changing.includes(b.id) && !this.battles.recovery.has(b.id))
      .map(mate => {
        const blade = this.blade(mate);
        const length = Math.hypot(blade.x-origin.x, blade.z-origin.z);
        // Zip a feed into the slot. Compute lead and interception time at
        // that pace, including the two ticks needed to load the pass.
        const feedLane=adv>11 && !killing && blade.x*dir>15 && blade.x*dir<25.5 && Math.abs(blade.z)<6 &&
          Math.abs(blade.z-origin.z)>2.4 && length<16.5;
        const speed = feedLane ? clamp(13.45+length*.36+(passing-70)*.06,13.4,19.5)
          : clamp(10.3 + length*.37 + (passing-70)*.04, 10.6, 18.1);
        const {aim:target,flight}=delivery(origin,mate,blade,speed,.2,spots.get(mate.id));
        const {laneGap,space}=readSeam(origin,target,flight,.2,opponents);

        const progress = (target.x-owner.x)*dir;
        const slotGain = attackZone ? (Math.abs(owner.z)-Math.abs(target.z))*.4 : 0;
        const crossSlot=attackZone && owner.z*target.z<0 && Math.abs(target.z)<7;
        const preference=identity==="skill" && crossSlot ? 2.6 : identity==="cycle" && slotGain>0 ? 1.5 : 0;
        const plan=this.attackPlan(owner.side,this.actualLine[owner.side]);
        const opening=this.time < 300 ? tactics.benchOpening?.message : undefined;
        const route = plan==="wide" && Math.abs(target.z)>6 ? 4.1 : plan==="slot" && attackZone && Math.abs(target.z)<4 ? 4.7 : plan==="high" && progress<1 && space>3 ? 3.6 : 0;
        const talk = opening==="support" && length<9 ? 1.6 : opening==="safe" ? laneGap*.36 : opening==="attack" ? clamp(progress,-5,5)*.27 : 0;
        // A short, uncontested option is often worth more than a blind
        // stretch. Leave the long seam available when it really is open.
        const nearby=length<11 && space>1.8 && laneGap>1 ? 1.65:0;
        const exposed=Math.max(0,1.3-laneGap)*2.1+Math.max(0,1.4-space);
        const outletBias=transition ? outletValue(transition,adv,length,progress,laneGap,space) : 0;
        const pattern=transition && laneGap>1.1 && space>1.55 && !pinned
          ?patternPass(transition,adv,owner.z,target.z,this.player(mate.id).pos==="D",progress,mate.id===this.touches.at(-2)) +
            (openingPass ? firstLook(transition,adv,owner.z,target.z,
              this.player(mate.id).pos==="D",progress,length,this.changeOfPlay.age(this.skatingTime),
              mate.id===this.touches.at(-2)):0):0;
        // A distributor shows for the outlet. Once in the zone he looks
        // inside for a free stick, without overriding pressure or the play call.
        const open=space>1.55 && laneGap>1.18;
        const setup=open && attackZone && target.x*dir>17 && target.x*dir<25 && Math.abs(target.z)<5
          ? creator*(crossSlot?4.8:3.2):0;
        const outletSkill=open && adv<16 && progress>-1 ? 3.8*(this.creation.get(mate.id)??0):0;
        const execution=evenPlan?routePreference(tactics,opposingShape,passing,length,progress,
          space,laneGap,Math.abs(target.z)>6,crossSlot):0;
        const value = execution + route + talk + preference + nearby + outletBias + pattern - exposed + setup + outletSkill +
          laneGap*1.15 + space*.57 + progress*.26 + slotGain - length*.11;
        return { mate, target, speed, length, laneGap, space, value, progress, pattern };
      });
    const lanes=candidates.filter(({ target, length, laneGap, progress, space }) => length > 1.8 && (length < 24 ||
        adv<0 && progress>12 && space>3.2 && laneGap>2.1 && length<32) && !netContact(origin,target) &&
        laneGap > 1.12-risk*.62 && (attackZone || target.x*dir < RINK.blueLine-.1))
      .sort((a,b) => b.value-a.value);
    // A short return from below the hash marks can open the slot when
    // the carrier is squeezed against the glass.
    const cutback=attackZone && pressure<2.5 && Math.abs(owner.z)>7
      ? lanes.find(l=>l.progress>=-5 && l.progress< -1 && l.laneGap>1.7 &&
          l.target.x*dir>16 && Math.abs(l.target.z)<Math.abs(owner.z)-3)
      : undefined;
    const outletLane=outlet ? lanes.find(l=>!netContact(origin,l.target) && l.laneGap>1.2) : undefined;
    const centering = adv>RINK.goalLine && lanes.find(l=>l.target.x*dir>18 && l.target.x*dir<25 && Math.abs(l.target.z)<4 && l.laneGap>1 && !netContact(origin,l.target));
    // Read the circuit back to the point or the low swing man before
    // trying to skate through a double team. No blind recycles over the
    // attacking blue line or through our own crease.
    const reset=lanes.find(l=>l.progress< -1 && l.progress> -11 && l.length<14 &&
      l.laneGap>1.15 && l.space>2 && l.mate.id!==this.touches.at(-2) &&
      (attackZone ? l.target.x*dir>RINK.blueLine+1.5 && (Math.abs(owner.z)>5 || adv>23)
                  : pressure<3.6 && l.target.x*dir> -24 && Math.abs(l.target.z)>3));
    const forward=lanes.find(l=>l.progress>=-1);
    const keeper=this.frame.bodies.find(b=>b.goalie&&b.side!==owner.side);
    const onCatch=this.quickRelease?.id===owner.id && this.skatingTime<=this.quickRelease.until;
    // If a defender takes away the first angle, read again while the
    // cutter still has his feet set. A normal decision cycle lasts longer
    // than the entire catch-and-shoot window.
    if(onCatch && this.quickRelease?.offCut)this.decision=this.skatingTime+.09;
    const goalLane = Math.min(3, ...opponents.map(b => {
      const hit = closestOnPath(origin, { x: netX, z: 0 }, b);
      return hit.t > .08 && hit.t < .96 ? hit.gap : 3;
    }));
    const settled=this.entry.settled(owner.side,this.skatingTime);
    const evenCycle=own===5 && them===5 && !extra && !vacant && !rebound && attackZone &&
      !this.cycle && !this.entry.active(owner.id) && !pinned;
    const justFed=this.receivedFeed?.receiver===owner.id && this.skatingTime-this.receivedFeed.at<1.5;
    const last=this.touches.at(-2);
    // The second pass has already pulled the weak side out of shape.
    // Attack the seam on receipt instead of cycling past an open post.
    const angle = Math.max(0, (netX-owner.x)*dir) / Math.max(.1, distance);
    // A third stick on a new angle has a short shot window while the
    // goalie is still moving. Keep the shot, save and assist models intact.
    const thirdFinish=evenCycle && this.thirdArrival?.runner===owner.id &&
      this.thirdArrival.passer===last && this.thirdArrival.until>this.skatingTime &&
      justFed && this.touches.length>=3 &&
      this.touches.at(-3)!==owner.id && this.swing>1.31 && this.skatingTime-this.lastExchange<.71 &&
      distance<10.25 && angle>.61 && pressure>1.41 && goalLane>.8 && !this.battles.recovery.has(owner.id) &&
      this.benchOrders[owner.side].points!=="exchange";
    const strikeLane=thirdFinish || evenCycle && justFed && this.swing>1.18 &&
      this.skatingTime-this.lastExchange<.95 && !this.battles.recovery.has(owner.id) &&
      distance<10.6 && (netX-origin.x)*dir>distance*.59 && goalLane>.67 && pressure>1.19 &&
      this.time+(settled?9:5)>=this.nextShot[owner.side] && this.benchOrders[owner.side].points!=="exchange";
    const thirdLane=evenCycle && justFed && !strikeLane && !this.quickRelease?.offCut &&
      (distance>9.2 || goalLane<.79 || Math.abs(origin.z)>5.35) &&
      this.swing<1.6 ? relayWindow(this.third,lanes,owner.id,last,dir,this.skatingTime,pressure):undefined;
    const through=thirdLane ?? (keeper && evenCycle && justFed && last && !strikeLane && !this.quickRelease?.offCut &&
      (!onCatch || goalLane<.78 || distance>8.5) && pressure>1.12
      ? insideRelay(lanes,origin,dir,keeper,opponents,last,goalLane) : undefined);
    const setup=!strikeLane && keeper && attackZone && !vacant && !killing && !outlet && !rebound && !onCatch
      ? through ?? (own===them ? backDoor(lanes,origin,dir,keeper,opponents) : undefined) ??
        findSetup(lanes,origin,dir,keeper,opponents,last,creator) : through;
    const relay=!setup && keeper && !onCatch && !vacant && !rebound && !killing && !outlet &&
      !this.cycle && distance>6.8 && attackZone && this.receivedFeed?.receiver!==owner.id
      ? findRelay(lanes,origin,dir,keeper,opponents,this.touches.at(-2),candidates) ??
        findTriangle(lanes,origin,dir,keeper,opponents,this.touches.at(-2),candidates) : undefined;
    const help=this.frame.wallRead;
    const chip=help && help.carrier===owner.id && pressure<1.95 && help.load>.43
      ? lanes.find(l=>l.mate.id===help.outlet && l.length<7 && l.space>1.45 && l.laneGap>1.02)
      : undefined;
    const callExchange=attackZone && this.benchOrders[owner.side].points==="exchange" && this.canExchange(owner.side);
    const runPoint=callExchange && evenCycle && (!onCatch || distance>10.6) && this.touches.length<6;
    const highCycle=attackZone && adv>(runPoint?13.5:16) && Math.abs(owner.z)>(runPoint?4:4.8) && (runPoint || this.entry.settled(owner.side,this.skatingTime)) &&
      (this.frame.slotRead?.phase==="screen" || callExchange) && !this.entry.active(owner.id) &&
      (this.time>=this.nextShot[owner.side] || callExchange) &&
      lanes.find(l=>this.player(l.mate.id).pos==="D"&&l.target.x*dir>10.2&&l.target.x*dir<18.5&&
        l.progress<-.8 && l.space>(runPoint?1.78:2.2) && l.laneGap>1.2 && (runPoint || l.mate.id!==this.touches.at(-2)));
    const play=this.cycle?.wall===owner.id ? this.cycle : undefined;
    const giveBack=play && lanes.find(l=>returnLane(play,l.mate,l.target,l.space,l.laneGap,dir));
    const inTight=inLowSlot(adv,owner.z);
    const waitForReturn=play?.called && !vacant && !inTight && !rebound && distance>6.6;
    if(play && !giveBack && (waitForReturn || !setup && !onCatch && !centering && !chip) && pressure>(play.called?1.45:1.85) &&
       Math.abs(owner.z)>4.4 && this.skatingTime-play.start<(play.called?2.28:1.6)) {
      // Check again after one stride instead of throwing a blind pass.
      this.decision=this.skatingTime+.18;
      return;
    }
    // A called give-and-go needs a quick return, not just a good first pass.
    // Prefer a free winger on this side before crossing the whole slot.
    const wallLanes=runPoint
      ? [...lanes].sort((a,b)=>Number(b.mate.z*owner.z>0)-Number(a.mate.z*owner.z>0)) : lanes;
    const halfWall=attackZone && adv<=(runPoint?19.1:17.6) && this.player(owner.id).pos==="D" &&
      this.canExchange(owner.side) && (callExchange || pressure<3.6 || this.benchOrders[owner.side].points==="pinch" ||
        this.entry.settled(owner.side,this.skatingTime)) &&
      wallLanes.find(l=>l.length<14 && l.space>(runPoint?1.8:2.25) && l.laneGap>(runPoint?1.1:1.35) && this.player(l.mate.id).pos!=="D" &&
        l.target.x*dir>13 && l.target.x*dir<23 && Math.abs(l.target.z)>(runPoint?4:4.65) && (runPoint || l.mate.z*owner.z>0));
    // A hinge or a delayed entry deliberately targets a teammate behind
    // the puck. Do not lose that read to the normal progress filter.
    // Keep a safe, short first touch ahead of a speculative stretch.
    // Once the first pass arrives the receivers follow the regular breakout.
    const shortRelease=openingPass && transition?.counter==="support" && !attackZone &&
      !killing && !powerPlay && !vacant && !extra && !rebound && !this.entry.move(owner.id) &&
      lanes.find(l=>l.mate.id!==last && l.progress> -1.6 && l.length<9.5 &&
        l.laneGap>1.48 && l.space>2.25 && l.length>2.6);
    const scripted=lanes.find(l=>l.pattern>0 && l.space>1.8 && l.laneGap>1.25);
    // On a recovery, use a short support pass and let a second skater
    // change the angle before the shot. Leave clean breakaways, special
    // teams, rebounds and the immediate catch-and-shoot decision alone.
    const build=!onCatch && !vacant && !rebound && !killing && own>=them &&
      distance>6.1 && !this.entry.move(owner.id) && this.touches.length<3 && pressure>1.17 &&
      (adv<13 || Math.abs(owner.z)>5 || pressure<3.05 || own===them && !this.entry.active(owner.id) && adv<17.5);
    const support=build ? lanes.find(l=>l.mate.id!==this.touches.at(-2) &&
      l.length<14.5 && l.space>(attackZone && own===them ? 1.84:2.12) && l.laneGap>1.39 &&
      l.progress>(attackZone?-4.2:-1.6) && (attackZone ? l.target.x*dir>RINK.blueLine+1.5 :
        l.target.x*dir> -23 && (l.progress>1 || Math.abs(l.target.z)>4))) : undefined;
    const plan=this.attackPlan(owner.side,this.actualLine[owner.side]);
    // Once the box opens, cash in the rotation before another recycle.
    // Respect the selected point exchange and do not break a planned cut.
    const setLook=strikeLane || evenCycle && settled && justFed && !setup && !giveBack && !callExchange &&
      pressure>1.27 && goalLane>.8 && distance<11.6 && Math.abs(origin.z)<4.8 &&
      (netX-origin.x)*dir>distance*.59 && this.time+5>=this.nextShot[owner.side];
    // Work a second angle after a retrieval or when a rush has stalled.
    // The shot slider shortens this window. A clean rush or a one-timer
    // always gets its own read, including when a high cycle was called.
    const buildZone=evenCycle && !onCatch && !setLook &&
      pressure>1.08 && (settled || this.touches.length<=4 || plan!=="auto") &&
      this.touches.length<=(shooting<.4?7:shooting>.65?3:5) &&
      (Math.abs(owner.z)>4.4 || distance>6.1+shooting*3 || pressure<2.45 && distance>5);
    const pivot=buildZone && !setup && !chip && !giveBack && !centering && !relay
      ? findPivot(lanes,origin,dir,plan,this.touches.at(-2),risk,id=>this.player(id).pos==="D") : undefined;
    // On a contested offensive-zone recovery, attack the free side of the
    // slot rather than forcing the puck through a defender's skates.
    const extraPass=own===5 && them===5 && !vacant && !extra && !rebound && !onCatch &&
      attackZone && this.touches.length===1 && !this.entry.move(owner.id) &&
      distance>3.3 && !setup && !pinned ?
      lanes.find(l=>l.length<11 && l.space>1.67 && l.laneGap>1.14 &&
        l.target.x*dir>17.6 && l.target.x*dir<24.8 && Math.abs(l.target.z)<4.2 &&
        (l.target.z*owner.z<0 || l.progress>1.5)) : undefined;
    const calledLane=runPoint && distance>8 ? halfWall || highCycle || undefined : undefined;
    // Read support before committing to the solo cut. One uncovered lane
    // past the last defender is still a breakaway, not a mandatory pass.
    const longCarry=this.carryStart?.id===owner.id && this.carryStart.x<=3.5 && adv-this.carryStart.x>4.5;
    if(longCarry && own===5 && them===5 && adv<17.5 && dir*owner.vx>2 &&
       opponents.some(b=>(b.x-owner.x)*dir>0 && (b.x-owner.x)*dir<8 && Math.abs(b.z-owner.z*.7)<4)){
      this.decision=Math.min(this.decision,this.skatingTime+.23+(100-decisions)*.003);
    }
    const combine=!killing && !extra && !vacant && !rebound && !onCatch && !outlet &&
      !this.cycle && !callExchange && (longCarry || evenCycle && !settled && adv<17.5 && this.touches.length<3);
    const join=combine && !(transition?.entry==="carry" && !attackZone && pressure>2.7) ?
      rushFeed(lanes,owner,dir,origin,pressure,opponents,tactics,plan,last):undefined;
    const arrange=powerPlay && !extra && !vacant && !rebound && attackZone && !(onCatch && distance<10) &&
      !this.quickRelease?.offCut && distance>6.35 && this.power.forming(owner.side,this.skatingTime,style) &&
      opponents.some(b=>(b.x-owner.x)*dir>0 && Math.abs(b.z)<7) &&
      this.penalties.some(p=>p.side!==owner.side && p.until>this.time+2.6*this.clockRate);
    // On a controlled entry give the trailing point one stride to get
    // onside. Keep the puck live and abort the curl if a checker closes.
    if(arrange && adv<15 && pressure>2.65 && !setup && !chip &&
       candidates.some(c=>c.mate.x*dir<RINK.blueLine-.1) &&
       this.power.entering(owner.side,this.skatingTime)){
      this.decision=this.skatingTime+.15;
      return;
    }
    const rotate=arrange?this.power.rotation(lanes,origin,dir,last,style):undefined;
    const option=outletLane ?? giveBack ?? setup ?? (centering || undefined) ?? chip ?? extraPass ?? calledLane ?? rotate ?? (shortRelease||undefined) ?? join ?? relay ?? pivot ??
      (halfWall||undefined) ?? (highCycle||undefined) ?? scripted ?? support ??
      (own>them && attackZone ? lanes.find(l=>l.space>2.3 && l.laneGap>1.4) : undefined) ??
      cutback ?? (reset && (!forward || forward.space<1.6 || forward.laneGap<1.2) ? reset : forward);
    const shotRead = clamp((1-distance/28)*.58 + angle*.45 + goalLane*.12 -
      (pressure < 1.3 ? .16 : 0), .05, 1);
    // With a double-speed game clock there are half as many skating decisions
    // in a period. Take more available shooting lanes in that broadcast format.
    const compressed = this.clockRate === 2;
    // A real-time power play has twice the number of cycles as broadcast
    // mode. Let the unit work the puck on top before trying a distant shot.
    const attemptRate = extra ? (compressed ? .62+shooting*.57 : .43+shooting*.52) :
      powerPlay ? (compressed ? .69+shooting*.63 : .19+shooting*.31)
      : compressed ? .116 + shooting * .58 : shooting * .38;
    const recycle = !!option && distance>9 && option.space>2.4 && option.laneGap>1.25 &&
      (goalLane<1.35 || angle<.65 || option.target.x*dir>18 && Math.abs(option.target.z)<4);
    // From the point, read the forward's blade and send a low puck through
    // the lane while the screen is set, even without a clean direct shot.
    const drive=this.entry.active(owner.id);
    // Keep speed on a controlled entry. A closed gap, a back-door pass
    // or a broken rush releases the carrier back to the normal decisions.
    const pull=this.entry.move(owner.id);
    const early=drive && transition?.finish==="early" && distance<7.7 && Math.abs(owner.z)<3.35 && goalLane>.5;
    const waitForCut=pull && pull.progress<.86 && adv<pull.stop-.48;
    const delayForTrailer=transition?.rush==="delay" && adv>12 && adv<19 && Math.abs(owner.z)>4 && option;
    const moving=!!option && (option===join || option===rotate || option===shortRelease);
    if(arrange && !option && pressure>2.05){
      this.decision=this.skatingTime+.18;
      return;
    }
    if(!moving && waitForCut && !onCatch && !vacant && !rebound && !giveBack && !setup && pressure>1.3){
      this.decision=this.skatingTime+.055;
      return;
    }
    if(!moving && !early && !pull && !extraPass && !delayForTrailer && !vacant && drive && !giveBack && !inTight && this.quickRelease?.id!==owner.id && !rebound && adv<23.2 && distance>4.5 &&
       pressure>1.43 && !setup && !relay && !centering){
      this.decision=this.skatingTime+.18;
      return;
    }
    const traffic=this.frame.slotRead?.phase==="screen" && this.frame.slotRead.finisher;
    const point=this.player(owner.id).pos==="D";
    const lowFeed=point || powerPlay && adv<17.5 && traffic || settled && !drive && adv<18.5;
    // A defender crashing the crease has just one stride to get a shot off.
    // The centre line may be covered: finishAim reads both posts and the
    // normal puck flight still lets a defender block the snap shot.
    const readyCut=callExchange && this.quickRelease?.offCut && this.quickRelease.id===owner.id &&
      this.skatingTime<=this.quickRelease.until && distance<9.5 && Math.abs(owner.z)<4.4 &&
      angle>.49 && origin.x*dir<RINK.goalLine-.13 &&
      (goalLane>.53 && pressure>1.12 || distance<6.5 && pressure>.87);
    const workWall=!!calledLane && option===calledLane || callExchange && !!halfWall && option===halfWall && distance>9 && !inTight;
    const moveWide=moving || !!relay && relay===option || !!extraPass && extraPass===option;
    const tipper=!vacant && !moveWide && !setup && !onCatch && lowFeed && !readyCut && !workWall && !giveBack && adv>RINK.blueLine && distance>6.1 && this.time>=this.nextShot[owner.side] &&
      !rebound && this.rng.next()<(settled?(traffic?.95:.76):traffic?.72:.48)
      ? this.frame.bodies.filter(b=>b.side===owner.side && !b.goalie && b!==owner &&
        !this.changing.includes(b.id) && !this.battles.recovery.has(b.id) &&
        (b.x-owner.x)*dir>2.65 && b.x*dir>20.75 && b.x*dir<24.94 && Math.abs(b.z)<3.15 &&
        opponents.every(o=>closestOnPath(origin,this.blade(b),o).gap>.39))
        .sort((a,b)=>Number(b.id===traffic)-Number(a.id===traffic)||Math.abs(a.z)-Math.abs(b.z))[0] : undefined;
    const finish=(early || drive && (inTight || !!pull && pull.progress>.86 && distance<5.55)) && goalLane>.34 && this.time+2.6*this.clockRate>=this.nextShot[owner.side];
    const distant=origin.x*dir<12.87;
    const guarded=distant&&this.frame.bodies.find(b=>b.goalie&&b.side!==owner.side);
    const plain=guarded&&!releaseScreen(guarded,owner,origin,this.frame.bodies,dir);
    // A new angle created by a completed feed can disappear in a
    // single stride. Only bypass the shot clock on a clean, close look.
    const stranded=keeper && distance<5.4 && Math.abs(keeper.z)>.35 && keeper.z*origin.z<0;
    const freeStick=distance<8 && goalLane>.65 && pressure>1.24;
    // At full duration there are twice as many passing cycles. Keep
    // working the puck unless the goalie is caught on the wrong side
    // or the called point exchange has put a cutter in the clear.
    // A settled reception between the dots is still a shooting opportunity
    // after the one-timer window closes. Don't label it a first-touch shot.
    const cleanFeed=(own===them || powerPlay && !arrange && !extra && distance<11 &&
      (compressed || stranded || this.swing>.62)) && this.receivedFeed?.receiver===owner.id &&
      this.skatingTime-this.receivedFeed.at<(compressed?1.95:1.55) && goalLane>.66 && pressure>1.18;
    const catchShot=cleanFeed && distance<(compressed?13.5:10) && angle>.57 && !option?.pattern &&
      this.time+(compressed?11:3)>=this.nextShot[owner.side];
    const slotCatch=powerPlay && !arrange && !vacant && !extra && cleanFeed &&
      angle>.53 && distance<9 && (stranded || freeStick || this.swing>.62) &&
      (compressed || stranded || this.swing>.94 || this.time+5>=this.nextShot[owner.side]);
    const quick=readyCut || thirdFinish || slotCatch || onCatch && distance<10.35 && angle>.49 && pressure>1 && goalLane>.48 &&
      (this.time+(compressed?6:0)>=this.nextShot[owner.side] ||
       freeStick && (compressed || stranded || this.quickRelease?.offCut));
    // Don't automatically clear as if killing a penalty. A skater
    // who made the red line can wrist it at the empty cage if the
    // lane is open. Pressure, range and the inside stick still matter.
    const emptyLook=vacant && origin.x*dir>.15 && adv>0 && distance<27.4 && angle>.56 &&
      goalLane>1.25 && pressure>1.62 && this.time>=this.nextShot[owner.side] &&
      (adv>RINK.blueLine || this.rng.next()<.32);
    const feed=option && attackZone && !vacant && !killing && distance>5.5 &&
      option.laneGap>1.12 && option.space>1.55 && option.target.x*dir>17 &&
      option.target.x*dir<25 && Math.abs(option.target.z)<6.5 ? creator:0;
    const shot = emptyLook || readyCut ||
      (!pivot || option!==pivot || !!tipper) && !workWall && !giveBack && (!support || support!==option || goalLane>1.2 && distance<11) && adv > RINK.blueLine && angle > .3 && origin.x*dir<RINK.goalLine-.13 && !setup && !moveWide &&
      (finish || quick || setLook || catchShot || rebound && (goalLane>.37 || !option || distance<3.6) ||
        (distance<4.4 && Math.abs(owner.z)<3 && goalLane>.42 && this.time>=this.nextShot[owner.side]) ||
        (distance < 21 &&
          this.time+(cleanFeed?6:0) >= this.nextShot[owner.side] &&
          (goalLane > (compressed ? .48 : .62) || !option || distance < 5) &&
          this.rng.next() < attemptRate * shotRead * (1-.7*feed) * this.clockRate * (plain ? .18 : recycle ? .32 : powerPlay && option && distance>17 ? .8 : 1)));
    if (shot || tipper) {
      this.nextShot[owner.side] = rebound
        ? Math.max(this.nextShot[owner.side], this.time + 10)
        : extra ? this.time+(compressed?6:9)+this.rng.next()*5
        // A full-length possession works back through the high man.
        // Leave the exceptions above for tips, missed coverage and rebounds.
        : powerPlay ? this.time+(compressed ? 5.5+this.rng.next()*5 : 28+this.rng.next()*18)
        : this.time + (compressed ? 8 + this.rng.next() * 9.6
          // At normal speed the five-man unit has to recover after a release.
          // Keep the windows for a rebound, cut or isolated goalie above.
          : 32 + this.rng.next() * 35);
      const aim=this.rng.next()-.5;
      // After winning a loose puck the stick may still be under pressure.
      // Widen the aim cone on a rushed release. A clean reception, a
      // rebound, a beaten marker or a free breakaway all keep their finish.
      const jammed=own===them && !vacant && !extra && !rebound && !tipper &&
        !this.entry.beaten(owner.id) && this.touches.length===1 ?
        clamp((3.25-pressure)/2,0,1)*clamp((107-this.player(owner.id).attributes.accuracy)/31,.48,1.24) : 0;
      // After a clean diagonal catch pick a corner against the projected
      // slide. A bobble, late shot or a checker on the hands loses that read.
      const pickSide=this.receivedFeed?.receiver===owner.id && !tipper && !rebound &&
        this.skatingTime-this.receivedFeed.at<1.38 && this.swing>.75 && pressure>1.3 &&
        distance<12.5 && angle>.53 && goalLane>.55;
      const aimError=pickSide ? aim*(1-.26*this.receivedFeed!.quality*clamp((pressure-1.3)/1.8,0,1)) : aim;
      const tz=emptyLook?aim*(1.9+distance*.062+Math.max(0,2.4-pressure)*.75):
        (quick || setLook || pickSide) && keeper ? finishAim(origin,dir,keeper,opponents,this.player(owner.id).attributes.accuracy,pressure,aimError) :
        finish && keeper && pull && pull.progress>.64 ?
          aim*(1.28+.76*jammed)+.5*(Math.abs(keeper.z)>.32?-Math.sign(keeper.z):pull.pull) :
        finish && keeper ? aim*(1.35+.76*jammed)-.45*clamp(keeper.z+keeper.vz*.15,-1,1) :
        aim*(powerPlay && pressure>1.6 && (compressed || cleanFeed) ? (cleanFeed?1.89:2.02) : cleanFeed ? 1.98 :
          compressed && own===them && !rebound && !plain ? 2.23+.32*clamp(2-pressure,0,1)+.52*jammed : 2.72);
      const elevation=.05+hash(owner.id+":"+this.time)*(emptyLook?.24:.88);
      const release=emptyLook?"wrist":!rebound && distance<8 && this.backhandWeight(owner)>.45 ? "backhand" : rebound || quick || distance<6 ? "snap" : distance>15 ? "slap" : "wrist";
      const kind=tipper?"snap":release;
      const axis=unitAxis(netX-origin.x,tz-origin.z);
      const load=kind==="wrist"?WRIST_RELEASE:shotLoad(kind,!!tipper,axis.x*owner.vx+axis.z*owner.vz);
      const edge=owner.shooting=prepareEdge(owner,origin,dir,this.stickSides.get(owner.id)??1,kind,load,this.carryYaw);
      const at=Math.round((this.skatingTime-edge.age)*10)/10;
      this.wrist={shooter:owner.id,at,z:tz,elevation:tipper?.10:elevation,
        quick:kind==="wrist"?undefined:{kind,load,target:tipper?.id}};
      this.decision=at-1e-7;
      if(kind==="wrist" && edge.age===-load)this.cue("windup",owner.id,undefined,{x:netX,z:tz});
      return;
    }
    if (!killing && own<them && adv < RINK.blueLine &&
        (vacant ? adv< -RINK.blueLine && pressure<4 || pressure<2.45 && !option : adv < -RINK.blueLine || pressure<4.5 || !option)) {
      send(dir*28.4,(owner.z>=0?1:-1)*9.3,18.6,"clear",undefined,vacant && origin.x*dir<0 ? owner.side : undefined);
      return;
    }
    const closedMiddle = opponents.some(b=>(b.x-owner.x)*dir>0 && (b.x-owner.x)*dir<7 && Math.abs(b.z)<4);
    const carry=transition?.entry==="carry";
    const canDump=!outlet && !powerPlay && own===5 && them===5 && !this.penalties.length && !extra && !vacant &&
      this.frame.delayedOffside===undefined && adv>.2 && origin.x*dir>0 && adv<RINK.blueLine-.42;
    const deepChip=()=>{
      const attack=this.currentForecheck(owner.side);
      let first:SkaterBody|undefined,aim:Dot|undefined,best=-Infinity;
      for(const {mate:b} of candidates){
        if(this.player(b.id).pos==="D" || b.x*dir<adv-6 || b.x*dir>RINK.blueLine+.12)continue;
        const wall=Math.sign(b.z||owner.z||1);
        const spot={x:dir*22.9,z:wall*12.23};
        const gap=Math.min(...opponents.map(o=>closestOnPath(origin,spot,o).gap));
        if(gap<.68)continue;
        const value=b.x*dir+.45*Math.abs(b.z)+.49*b.vx*dir+Math.min(gap,2.4)*1.3;
        if(value>best){best=value;first=b;aim=spot}
      }
      if(!first || !aim)return false;
      this.queueChip(owner,aim,clamp(10.65+first.vx*dir*.34+(attack==="2-1-2"?.55:0),10.85,14.4),first.id);
      return true;
    };
    // A chip is a committed push of the blade, including the two-tick
    // wind-up. Don't give up a clear break, dump from behind centre,
    // or launch while a teammate still has to tag up.
    if(transition?.entry==="soft" && !outlet && adv>.4 && adv<RINK.blueLine-1.1 &&
       origin.x*dir>0 && this.frame.delayedOffside===undefined && pressure<5.4 &&
       opponents.some(b=>(b.x-owner.x)*dir>0 && (b.x-owner.x)*dir<10 && Math.abs(b.z-owner.z)<5.5)){
      const moving=lanes.filter(l=>this.player(l.mate.id).pos!=="D").map(l=>l.mate);
      const place=softChip(origin,dir,moving,opponents);
      if(place){
        this.queueChip(owner,place.aim,place.speed,place.runner);
        return;
      }
    }
    if(canDump && !carry && opponents.some(b=>(b.x-owner.x)*dir>.1 &&
       (b.x-owner.x)*dir<12 && Math.abs(b.z-owner.z*.8)<6.4)){
      const force=transition?.entry==="chip";
      const chance=(identity==="cycle"?.48:.23)+(closedMiddle?.14:0)+
        (this.currentForecheck(owner.side)==="2-1-2"?.18:0)+(pressure<3?.12:0)-risk*.18;
      if((force || this.rng.next()<chance) && deepChip())return;
    }
    const skateIn=carry && adv> 0 && adv<RINK.blueLine && pressure>3.9 && !outlet &&
      !opponents.some(b=>(b.x-owner.x)*dir>0 && (b.x-owner.x)*dir<4 && Math.abs(b.z-owner.z)<2.1);
    if (option && (!skateIn || workWall || giveBack || option===support && option.progress>2.8) && (!killing || this.counterCarrier!==owner.id) && (!powerPlay || attackZone || moving || option.progress>3 && adv<0) &&
        (moving || centering || feed>.55 || option===pivot || option===support || option===scripted || option===setup || moveWide || option===highCycle || option===giveBack || option===halfWall || (distance<4.4 && option.laneGap>1.6) || outlet || option===reset ||
          (recycle && attackZone) || option.value > (pressure < 2.15 ? 1.95 : 3.55) &&
          (pressure < 2.15 || this.rng.next() < (own>them ? .75 : .34) + risk*.29 + feed*.42))) {
      const error = (this.rng.next()-.5) * clamp((105-passing)*(option.laneGap>1.35 && pressure>1.6?.01:.014), .08, .7);
      const travel = option.length / option.speed;
      const aim = { x: option.target.x, z: option.target.z+error };
      const slipping=this.third?.runner===option.mate.id && this.third.via===owner.id && this.third.from===last;
      this.thirdArrival=slipping ? {runner:option.mate.id,passer:owner.id,until:this.skatingTime+travel+1.04}:undefined;
      this.pendingPass = {
        passer: owner.id, target: option.mate.id, aim,
        // On the return the cutter may already face the net. Present the
        // blade to the wing before release so the feed clears the skates.
        offer:slipping || (play?.called && option===giveBack) || (callExchange && point && !play && adv<=19.1 &&
          Math.abs(option.mate.z)>3.7 && option.mate.x*dir>11.8 && this.player(option.mate.id).pos!=="D")
          ? wallOffer(origin,option.mate,this.stickSides.get(option.mate.id)!) : undefined,
        speed: option.speed+ICE_DRAG*travel*.5, at: this.skatingTime+.2,
      };
      this.decision = this.pendingPass.at;
      this.cue("pass", owner.id, option.mate.id, aim);
      return;
    }
    // Blue line closed: chip it in deep and go get it.
    const wall = opponents.find((b) => {
      const ahead = (b.x - owner.x) * dir;
      return ahead > 0 && ahead < 5.5 && Math.abs(b.z - owner.z) < 4;
    });
    if (canDump && wall && pressure < 4 && this.rng.next() < (carry?.18:.61)) {
      if(!deepChip())this.queueChip(owner,{x:dir*24.4,z:Math.sign(owner.z||1)*11.5},15.4);
      return;
    }
    // Trapped in the own zone: get it out, even at the risk of icing.
    const swarm = opponents.filter((b) => gapTo(b) < 3.2).length;
    if (adv < -RINK.blueLine && swarm >= 1 && this.rng.next() < (swarm >= 2 ? 0.48 : 0.12)) {
      const shorthanded = own < them;
      const wallSide = owner.z >= 0 ? 1 : -1;
      if (shorthanded || this.rng.next() < 0.22) {
        // Desperation: fire it the length of the ice (icing unless shorthanded).
        send(dir * 29, (this.rng.next() - 0.5) * 16, 17, "clear", undefined, owner.x * dir < 0 && !shorthanded ? owner.side : undefined);
      } else {
        // Chip it off the boards and out to the neutral zone.
        send(dir * (1 + this.rng.next() * 9), wallSide * 11.5, 12.5, "clear");
      }
      return;
    }

  }
  private keeperLoad(b:SkaterBody){
    const prior=this.teams[b.side].creaseLoad?.[b.id]??this.player(b.id).fatigue/100;
    return gameGoalieLoad(prior,this.result.iceMinutes?.[b.id]??0,
      this.result.deployment?.shotsFaced?.[b.id]??0);
  }
  private finish() {
    this.result.entryReport=this.entryLog.report();
    this.frame.slotRead=undefined;
    this.done = true;
    // The series can be won on a night when the goalie lost the game.
    const margin=this.result.goals[0]-this.result.goals[1];
    const winner = margin>0 ? 0 : 1;
    const goalie = this.teams[winner].players.find(
      (p) => p.id === this.teams[winner].goalie,
    );
    if (goalie && margin!==0) goalie.stats.wins++;
    for(const team of this.teams)for(const p of team.players)
      if(p.pos==="G")finishGoalieShift(p,this.result.iceMinutes?.[p.id]??0,
        this.result.deployment?.shotsFaced?.[p.id]??0);
    const won=margin===0?"":this.teams[winner].id;
    updateMatchPerformance(this.teams, this.baseline, won);
    rateMatch(this.teams, this.baseline, won, this.result);
  }
}

