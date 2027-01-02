import {GOAL_HEIGHT} from "./goalGeometry";
import {CELEBRATION_LENGTH,FIGHT_LENGTH} from "./afterWhistle";
import {SpecialTeamsTracker,type SpecialTeamsLine} from "./discipline";
import type {EntryReport} from "./entryReport";
import type { SpatialFrame, SpatialMatch } from "./spatialMatch";
import {exchangeStats, type ExchangeStats} from "./gamePlan";
import {chooseLane,readLane} from "./cameraLane";

export type Frequency = 1|2|3|4;
export type Play = "stick-break"|"block"|"fight"|"penalty"|"shot"|"goal"|"save"|"rush"|"tip"|"hit"|"battle"|"review"|"overturned"|"shootout";
export interface Sample {
  frame: SpatialFrame;
  /** Confirmed two-pass exchange. Start the replay before the first release. */
  wallReplay?:{wing:string;from:number};
  time: number;
  score: number[];
  shots: number[];
  xg: number[];
  specialTeams?:SpecialTeamsLine;
  exchange?:readonly (ExchangeStats|undefined)[];
  turnovers?:readonly (import("./counterPlay").ChangeStats|undefined)[];
  period: number;
  overtimeEnd?:number;
  pause: boolean;
  entries?:EntryReport[];
  final: boolean;
  show: boolean;
  minimum?:number;
  eventTier?:number;
  event?: Play;
  actor?: string;
  attackEnd?: number;
  seq: number;
  // The simulation is ahead of the broadcast. Keep bench calls and goalie
  // changes on the same timeline as the players the viewer actually sees.
  forecheck: [string,string];
  pulled: [boolean,boolean];
}

// A cut marker alone can survive a ricochet. Only call it a give-and-go
// if both releases are in this same uninterrupted possession.
function wallReplay(samples:Sample[], shooter:string):Sample["wallReplay"] {
  let wing:string|undefined;
  for(let i=samples.length-1;i>=0;i--){
    const {frame:f,seq}=samples[i];
    if(f.stoppage || samples[i].pause || f.cues.some(c=>c.kind==="shot" || c.kind==="save"))break;
    const pass=f.passPlay;
    if(pass?.age===0){
      if(!wing){
        if(pass.target!==shooter || pass.id===shooter)return;
        wing=pass.id;
      }else{
        if(pass.id===shooter && pass.target===wing)return {wing,from:seq-11};
        return;
      }
    }else if(f.carrierId && f.carrierId!==(wing??shooter))break;
  }
}

// Avoid replaying an unrelated chance at the start of a long continuous clip.
// Preserve the complete clip for goals and all other event buttons.
export function replayForEvent(clip:Sample[], event:Sample):Sample[] {
  const cue=event.wallReplay;
  if(!cue)return clip;
  const start=clip.findIndex(sample=>sample.seq>=cue.from);
  return start>0?clip.slice(start):clip;
}

// Tenths of a second of animation. Leave room for the entry and the
// last pass, then let the viewer see who wins the rebound or the battle.
const lead = 55;
const hold:Record<Play,number>={
  goal:10*CELEBRATION_LENGTH,review:75+10*CELEBRATION_LENGTH,fight:10*FIGHT_LENGTH,overturned:41,penalty:82,shootout:0,
  "stick-break":46,shot:38,save:38,rush:38,tip:38,block:33,hit:33,battle:33,
};

export class KeyPlays {
  private ring:Sample[]=[];
  private until=[-1,-1,-1,-1,-1];
  private level:Frequency=2;
  private desired:Frequency=2;
  setFrequency(level:Frequency){
    this.desired=level;
    if(!this.wasShowing)this.level=level;
  }
  get frequency(){return this.level}
  private lastRoutine=-Infinity;
  private lastBlock=-Infinity;
  private serial=0;
  private lastCue=0;
  private exchange:Sample["exchange"];
  private turnovers:Sample["turnovers"];
  private lastAction=-Infinity;
  private lastHit=-Infinity;
  private lastBattle=-Infinity;
  private lastForecheck=-Infinity;
  private lastCycle=-Infinity;
  private lastShot=-Infinity;
  private lastBreak=-Infinity;
  private returnCatch?: {id:string;seq:number};
  private end=0;
  private period=1;
  private finished=false;
  readonly totals={sim:0,ice:0,clips:0};
  private wasShowing=false;
  private cameraLane={rail:1,rake:.32};
  // Only keep the selected segments of this game, in memory. Multiple events
  // from one scramble reference a single clip. Do not retain ordinary play.
  private current:Sample[]=[];
  readonly clips=new Map<number,Sample[]>();
  constructor(readonly match:SpatialMatch){}
  get nextDecision(){return this.serial}
  get canCoach(){return !this.finished}

  private readonly specialTeams=new SpecialTeamsTracker();
  private snapshot():Sample{
    const {frame:f,time,result,done,intermission}=this.match;
    const cues=f.cues.filter(c=>c.seq>this.lastCue);
    this.lastCue=cues.at(-1)?.seq??this.lastCue;
    const stop=f.stoppage;
    const frame:SpatialFrame={...f,bodies:f.bodies.map(b=>({...b})),puck:{...f.puck},
      penaltyBox:f.penaltyBox.map(p=>({...p})),cues,
      stoppage:stop?{...stop,replay:undefined}:undefined};
    const home=exchangeStats(result.planReview?.[0],this.exchange?.[0]);
    const away=exchangeStats(result.planReview?.[1],this.exchange?.[1]);
    if(home!==this.exchange?.[0] || away!==this.exchange?.[1])this.exchange=[home,away];
    // Never let a queued highlight show a recovery from a later play.
    if(result.planReview?.some(({turnovers:t},i)=>{
      const p=this.turnovers?.[i];
      return t && (t.recoveries!==p?.recoveries || t.shots!==p?.shots || t.outlet!==p?.outlet || t.stolen!==p?.stolen);
    }))this.turnovers=result.planReview.map(r=>r.turnovers && {...r.turnovers});
    return {frame,time,exchange:this.exchange,turnovers:this.turnovers,score:[...result.goals],shots:[...result.shots],xg:[...result.xg],
      specialTeams:this.specialTeams.read(result),
      forecheck:[this.match.currentForecheck(0),this.match.currentForecheck(1)],
      pulled:[this.match.pullGoalie[0],this.match.pullGoalie[1]],
      final:done,pause:intermission,period:this.period,
      entries:intermission||done?this.match.zoneEntries.map(sheet=>({...sheet})):undefined,
      overtimeEnd:this.period>3 ? Math.min(1200*this.period,this.match.overtime.until):undefined,show:false,seq:this.serial++};
  }

  // Only count uninterrupted catches, never attempts through an opponent.
  private powerCycle(side:number,shooter:string,end:number){
    let catches=0;
    for(let i=this.ring.length-1;i>=0;i--){
      const {frame:f,pause}=this.ring[i];
      if(pause || f.stoppage || f.puck.x*end<7.6 || !f.penaltyBox.length)return false;
      if(f.carrierId && f.bodies.some(b=>b.id===f.carrierId && b.side!==side))return false;
      for(const c of f.cues){
        if(c.kind!=="receive")continue;
        if(!f.bodies.some(b=>b.id===c.id && b.side===side) || (!catches && c.id!==shooter))return false;
        if(++catches>=2)return true;
      }
    }
    return false;
  }
  private chasedChip(end:number){
    for(let i=this.ring.length-1;i>=0;i--){
      const {frame:f,pause}=this.ring[i];
      if(pause || f.stoppage || f.passPlay?.age===0)return false;
      const chip=f.chipPlay;
      if(chip?.age===0)return chip.vx*end>6 && f.puck.x*end>=0 && f.puck.x*end<9;
    }
    return false;
  }

  private decide(s:Sample,quality:number){
    const f=s.frame;
    if(f.stoppage || s.pause || (f.carrierId && f.carrierId!==this.returnCatch?.id))
      this.returnCatch=undefined;
    if(f.cutting && f.carrierId===f.cutting && f.cues.some(c=>c.kind==="receive" && c.id===f.cutting))
      this.returnCatch={id:f.cutting,seq:s.seq};
    const goal=f.cues.find(c=>c.kind==="goal");
    if(goal){
      if(f.stoppage?.phase==="review"){
        s.score[f.stoppage.side]--;
        return this.mark(s,"review",goal.id);
      }
      return this.mark(s,"goal",goal.id);
    }
    if(s.final && this.match.result.so){
      s.event="shootout";
      s.actor=this.match.result.events.at(-1)?.playerId;
      return;
    }
    if(f.stoppage?.review==="confirmed" && f.stoppage.phase==="review"){
      if(f.stoppage.t<5.6)s.score[f.stoppage.side]--;
      else if(f.stoppage.t<5.7)return this.mark(s,"goal",f.stoppage.actor);
      return;
    }
    if(f.stoppage?.phase==="review" && f.stoppage.t<.09)return this.mark(s,"review",f.stoppage.actor,2);
    if(f.stoppage?.phase==="review" && f.stoppage.review==="interference" && f.stoppage.t===5.6)
      return this.mark(s,"overturned",f.stoppage.actor,2);
    const penalty=f.cues.find(c=>c.kind==="penalty");
    if(penalty && f.stoppage?.fight)return this.mark(s,"fight",penalty.id,2);
    if(penalty)return this.mark(s,"penalty",penalty.id,4);
    for(const c of f.cues){
      if(c.kind==="stick-break")this.mark(s,"stick-break",c.id,3);
      if(c.kind==="shot"){
        this.lastShot=s.seq;
        const shooter=f.bodies.find(b=>b.id===c.id);
        const goalie=f.bodies.find(b=>b.goalie && b.side!==shooter?.side);
        if(!shooter || !goalie)continue;
        const sign=Math.sign(goalie.x);
        const open=!f.bodies.some(b=>!b.goalie && b.side===goalie.side &&
          (b.x-shooter.x)*sign>.4 && Math.abs(b.z-shooter.z)<3.3);
        const cut=this.returnCatch?.id===c.id && s.seq-this.returnCatch.seq<=10;
        this.returnCatch=undefined;
        // A fast catch on a new angle can beat the box even with a
        // defender between the circles. Include the build-up on a save too.
        const exposed=c.firstTouch && c.height!==undefined && c.z!==undefined &&
          Math.abs(c.z-goalie.z)>.54 && s.seq-this.lastAction>370;
        if((cut || exposed) && Math.abs(shooter.z)<4.5 && (goalie.x-shooter.x)*sign<9) {
          // A quick return through traffic deserves its full lead-in,
          // including the first pass, even with a defender in the lane.
          if(cut)s.wallReplay=wallReplay(this.ring,shooter.id);
          this.mark(s,"shot",c.id,2);
        }else if(open && Math.abs(shooter.z)<5 && (goalie.x-shooter.x)*sign<10 &&
          s.seq-this.lastBreak>1900 && s.seq-this.lastAction>250){
          this.lastBreak=s.seq;
          this.mark(s,"rush",c.id,2);
        }else if(s.seq-this.lastCycle>850 && s.seq-this.lastAction>120 &&
          f.penaltyBox.some(p=>!p.coincidental && p.side!==shooter.side) &&
          f.bodies.filter(b=>b.side===shooter.side&&!b.goalie).length>f.bodies.filter(b=>b.side!==shooter.side&&!b.goalie).length &&
          this.powerCycle(shooter.side,shooter.id,sign)){
          this.lastCycle=s.seq;
          this.mark(s,"shot",c.id,3);
        }else if(s.seq-this.lastRoutine>1450 && s.seq-this.lastAction>250 && Math.abs(shooter.x)>12){
          this.lastRoutine=s.seq;
          this.mark(s,"shot",c.id,3);
        }
      }
      if(c.kind==="tip" && s.seq-this.lastAction>450)this.mark(s,"tip",c.id,2);
      if(c.kind==="save"){
        const keeper=f.bodies.find(b=>b.id===c.id);
        const stretch=Math.abs((c.z??0)-(keeper?.z??0));
        const exceptional=quality>=.235 || (quality>=.145 && (c.screened || stretch>.54 || c.saveOutcome==="rebound"));
        if((exceptional && s.seq-this.lastAction>370) || this.until[2]>=s.seq)
          this.mark(s,"save",c.id,2);
        else if(this.until[3]>=s.seq || s.seq-this.lastRoutine>950 && quality>=.065){
          this.lastRoutine=s.seq;
          this.mark(s,"save",c.id,3);
        }else if(this.until[4]>=s.seq)this.mark(s,"save",c.id,4);
      }
      if(c.kind==="block" && (this.until[2]>=s.seq || s.seq-this.lastBlock>2100) && s.seq-this.lastShot<=12){
        this.lastBlock=s.seq;
        this.mark(s,"block",c.id,this.until[2]>=s.seq?2:3);
      }
      if(c.kind==="check" && (c.impact?.load??0)>.83 && c.contact!=="stick" &&
        s.seq-this.lastHit>1850 && s.seq-this.lastAction>220){
        this.lastHit=s.seq;
        this.mark(s,"hit",c.id,4);
      }
    }
    const duel=f.duel;
    if(duel?.zone==="boards" && duel.age>.15 && duel.lean>.28 && !s.event && !f.stoppage &&
       s.seq-this.lastForecheck>1150 && s.seq-this.lastAction>110 && s.seq-this.lastHit>85 &&
       Math.abs(f.puck.x)>12 && this.chasedChip(Math.sign(f.puck.x))){
      this.lastForecheck=s.seq;
      return this.mark(s,"battle",duel.inside,3);
    }
    if(duel && !f.stoppage && !s.event && duel.age>.49 && duel.lean>.61 &&
       s.seq-this.lastBattle>2850 && s.seq-this.lastHit>100 && s.seq-this.lastAction>110 &&
       Math.abs(f.puck.x)>20 && Math.abs(f.puck.z)<5 && !f.cues.some(c=>c.kind==="shot")){
      this.lastBattle=s.seq;
      this.mark(s,"battle",duel.inside,4);
    }
  }

  private mark(s:Sample,kind:Play,actor?:string,tier:Frequency=1){
    this.end=kind==='hit'||kind==='penalty'||kind==='fight'?0:Math.sign(s.frame.puck.x);
    if(tier<=2)this.lastAction=s.seq;
    s.eventTier=tier;
    s.event=kind;
    s.actor=actor;
    this.until[tier]=Math.max(this.until[tier],s.seq+hold[kind]);
    const combination=kind==="shot" && (this.lastCycle===s.seq || s.frame.cues.some(c=>c.kind==="shot" && c.firstTouch))
      || kind==="battle" && s.frame.duel?.zone==="boards";
    let count=kind==="goal" || kind==="review" || combination || s.wallReplay ? lead : kind==="hit" || kind==="battle" ? 35 : 45;
    // Do not open a new segment in the middle of the preceding shot.
    // Include the release even when that preceding save would be filtered out.
    if(this.ring.length>count){
      for(let j=this.ring.length-count;j>=0;j--){
        const prior=this.ring[j];
        if(prior.pause || prior.frame.stoppage || prior.frame.carrierId)break;
        if(prior.frame.cues.some(c=>c.kind==="shot" || c.kind==="tip")){
          count=this.ring.length-j;break;
        }
      }
    }
    for(let i=this.ring.length-1;i>=Math.max(0,this.ring.length-count);i--){
      const prev=this.ring[i];
      if(prev.pause || prev.frame.stoppage && !prev.show){
        // When the rush begins at the draw, include the drop itself.
        // Never pan through an incomplete line change to get there.
        if(prev.frame.stoppage?.phase==="drop"){
          for(let j=i;j>=0 && this.ring[j].frame.stoppage?.phase==="drop";j--){
            const draw=this.ring[j];
            if(tier<=(draw.minimum??5))draw.attackEnd=this.end;
            draw.minimum=Math.min(draw.minimum??5,tier);draw.show=true;
          }
        }
        break;
      }
      if(tier<=(prev.minimum??5))prev.attackEnd=this.end;
      prev.minimum=Math.min(prev.minimum??5,tier);
      prev.show=true;
    }
  }
  private fill(){
    const m=this.match;
    if(m.intermission){m.resume();this.period++}
    const n=m.result.events.length;
    m.step();
    const s=this.snapshot();
    const xg=m.result.events.length>n?m.result.events.at(-1)?.xg??0:0;
    this.decide(s,xg);
    // A follow-up can be too close to the first shot to warrant a new
    // highlight. Finish the play without adding an event to the log.
    if(s.frame.cues.some(c=>c.kind==="shot" || c.kind==="tip" || c.kind==="save" || c.kind==="block")){
      for(let tier=2;tier<=4;tier++){
        if(this.until[tier]>=s.seq)this.until[tier]=Math.max(this.until[tier],s.seq+24);
      }
    }
    // End the cut on the actual save or celebration. A long hold used to
    // show several frames of the next setup, with the puck already in a
    // linesman's hand at the blue line and the camera still on the goalie.
    if(s.frame.stoppage?.phase==="lineup")this.until.fill(-1);
    for(let level=1;level<=4;level++){
      if(this.until[level]<s.seq)continue;
      s.minimum=level;s.show=true;s.attackEnd=this.end;break;
    }
    if(s.pause || s.final)this.until.fill(-1);
    this.ring.push(s);
    this.finished=s.final;
  }
  next(){
    // Never simulate across an intermission until the coach resumes play.
    // The opening faceoff also remains editable before pressing Play.
    if(!this.serial && this.match.frame.stoppage?.phase==="lineup")this.fill();
    else while(!this.finished && this.ring.length<=lead && !this.ring.at(-1)?.pause)this.fill();
    const s=this.ring.shift();
    if(!s)throw Error("End of game");
    // Select at presentation time. The short buffer and the simulation
    // are identical at all four settings, including mid-game switches.
    const minimum=s.minimum??5;
    if(!this.wasShowing || minimum>this.level || s.pause || s.final)this.level=this.desired;
    s.show=minimum<=this.level;
    if((s.eventTier??1)>this.level){s.event=undefined;s.actor=undefined}
    const stop=s.frame.stoppage;
    if(s.show && stop?.phase==="drop" && !this.wasShowing){
      // A faceoff close-up must use the rail selected for the following
      // play. Include the official between the centres in the composition.
      const ahead=this.ring.slice(0,32).map(v=>v.frame).filter(f=>!f.stoppage);
      this.cameraLane=ahead.length ? chooseLane(ahead,s.attackEnd??0) : {rail:1,rake:.32};
    }
    if(s.show && stop?.phase==="drop"){
      s.frame.laneView={...this.cameraLane,traffic:0,leadX:0,leadZ:0,threat:0};
    }
    if(s.show && !stop){
      if(!this.wasShowing){
        const samples=[s.frame,...this.ring.slice(0,32).map(v=>v.frame)];
        this.cameraLane=chooseLane(samples,s.attackEnd??0);
      }
      s.frame.laneView=readLane(s.frame,[s.frame,...this.ring.slice(0,6).map(v=>v.frame)],s.attackEnd??0,this.cameraLane);
    }
    // Preview only the receiver's reach. The puck and the game decision
    // always come from the simulated samples, even during a replay.
    if(s.show&&!stop){
      const owner=s.frame.carrierId && s.frame.bodies.find(b=>b.id===s.frame.carrierId);
      for(let i=0;i<Math.min(3,this.ring.length);i++){
        const next=this.ring[i].frame;
        if(next.stoppage||next.cues.some(c=>c.kind==="shot"||c.kind==="save"||owner&&c.kind==="pass"))break;
        if(!next.carrierId||next.carrierId===s.frame.carrierId)continue;
        const b=next.bodies.find(p=>p.id===next.carrierId);
        if(!b||b.goalie||Math.hypot(s.frame.puck.x-b.x,s.frame.puck.z-b.z)>6.8)break;
        // A close stick steal starts during the previous carry. Let the
        // challenger enter the lane while the old carrier still controls it.
        if(owner){
          const rival=s.frame.bodies.find(p=>p.id===b.id);
          if(!rival || rival.side===owner.side || Math.hypot(s.frame.puck.x-rival.x,s.frame.puck.z-rival.z)>2.35)break;
        }
        s.frame.receiveLead={id:b.id,dx:next.puck.x-b.x,dz:next.puck.z-b.z,ticks:i+1};
        break;
      }
    }
    if(s.show && stop?.phase==="celebrate" && stop.t>=.59 && stop.t<=.91){
      // Pick a single clear sight line for the cut, using actual trajectories
      // already in the short buffer. Keep that angle locked on playback.
      const wall=stop.variant<1/3?1:-1;
      const dir=s.attackEnd || Math.sign(s.frame.puck.x) || 1;
      let minimum=Infinity;
      for(const angle of [.91,1.15,.66,1.4,.4,1.68,.14,1.91,-.14]){
        let cost=Math.abs(angle-.91)*.85;
        const x=-dir*Math.sin(angle),z=wall*Math.cos(angle);
        for(const sample of [s,...this.ring.slice(0,12)]){
          const bodies=sample.frame.bodies;
          const star=bodies.find(b=>b.id===stop.actor);
          if(!star)break;
          if(Math.abs(star.z+4.85*z)>12.5 || Math.abs(star.x+4.85*x)>29)cost+=2;
          for(const mate of bodies){
            if(mate===star)continue;
            const dx=mate.x-star.x,dz=mate.z-star.z;
            const along=x*dx+z*dz;
            if(along<.05 || along>4.9)continue;
            const width=.76-.045*along;
            cost+=Math.max(0,1-Math.abs(x*dz-z*dx)/width)*2;
          }
        }
        if(cost<minimum){minimum=cost;s.frame.scorerAngle=angle}
      }
    }
    // Presentation only. Load the outside edge before the recorded shoulder
    // contact, without allowing the AI to know about a future hit.
    if(s.show && !s.frame.stoppage){
      for(let i=0;i<Math.min(4,this.ring.length);i++){
        const f=this.ring[i].frame;
        if(f.stoppage || !this.ring[i].show || this.ring[i].period!==s.period)break;
        const c=f.cues.find(c=>c.kind==="check" && c.contact!=="stick" && c.impact && c.target);
        if(!c?.impact || !c.target)continue;
        const a=s.frame.bodies.find(b=>b.id===c.id),b=s.frame.bodies.find(b=>b.id===c.target);
        if(!a || !b || Math.hypot(a.x-b.x,a.z-b.z)>4.4)break;
        s.frame.checkLead={hitter:a.id,receiver:b.id,nx:c.impact.nx,nz:c.impact.nz,load:c.impact.load,ticks:i+1};
        break;
      }
    }
    // Only tighten on a collision when the puck stays within the frame.
    // Pull back ahead of the release, never after the save.
    if(s.show && !s.frame.stoppage && this.level===4){
      const f=s.frame;
      const tight=f.duel || f.checkLead || f.cues.some(c=>c.impact);
      if(tight && this.ring.slice(0,6).every(t=>!t.frame.stoppage &&
         !t.frame.cues.some(c=>c.kind==="shot"||c.kind==="tip"||c.kind==="goal")))
        f.contactShot=true;
    }
    if(s.show && !s.frame.postContact && !s.frame.railContact && s.frame.cues.some(c=>c.kind==="shot" || c.kind==="tip" || c.kind==="block")){
      // Only a clean, uninterrupted trajectory can be reconstructed this way.
      for(let i=0;i<Math.min(35,this.ring.length);i++){
        const frame=this.ring[i].frame;
        if(frame.postContact || frame.railContact)break;
        // Stop at the blade or shin before changing direction. An
        // incoming segment must not pre-trigger a glove save.
        const change=frame.cues.find(c=>c.kind==="tip" || c.kind==="block");
        if(change && change.x!==undefined && change.z!==undefined){
          s.frame.redirectPath={x:change.x,z:change.z,y:Math.max(.018,(change.height??0)*GOAL_HEIGHT),ticks:i+1,goal:false};
          break;
        }
        if(frame.stoppage?.review==="interference" && frame.stoppage.crossing){
          const {x,y,z}=frame.stoppage.crossing;
          s.frame.catchPath={x,y,z,ticks:i+1,goal:true};
          break;
        }
        const contact=frame.cues.find(c=>c.kind==="save" || c.kind==="goal");
        if(contact && contact.x!==undefined && contact.z!==undefined){
          s.frame.catchPath={x:contact.x,z:contact.z,y:Math.max(.018,(contact.height??.2)*GOAL_HEIGHT),ticks:i+1,goal:contact.kind==="goal"};
          break;
        }
        if(frame.stoppage || frame.carrierId || frame.cues.some(c=>["shot","goal","block","tip","pass"].includes(c.kind)))break;
      }
    }
    if(s.show && !this.wasShowing){this.totals.clips++;this.current=[]}
    if(s.show && !s.final && !s.pause){
      this.current.push(s);
      if(s.event)this.clips.set(s.seq,this.current);
    }
    this.wasShowing=s.show;
    if(s.show)this.totals.ice++;else this.totals.sim++;
    return s;
  }
}
