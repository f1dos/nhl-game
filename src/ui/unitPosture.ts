import type {UnitRoute} from "../engine/unitPlay";
import {MathUtils} from "three";

const {smoothstep,damp}=MathUtils;
type Track={x:number;z:number;puckX:number;puckZ:number;pressure?:number;unitRoute?:UnitRoute;expectingPass?:boolean};

// A target crossing behind the helmet changes atan2's sign instantly.
// Hold that shoulder until the target is past it. Critical damping gives
// a smooth start and stop even when a replay changes the frame rate.
export class Sightline {
  rate=0;
  turn=0;
  dip=0;
  reset(){this.turn=this.rate=this.dip=0}
  advance(target:number,arc:number,scan:boolean,down:number,dt:number){
    if(dt<=0)return this.turn;
    if(Math.abs(target)>2.57 && this.turn*target<0 && Math.abs(this.turn)>.36)
      target=Math.sign(this.turn)*arc;
    target=MathUtils.clamp(target,-arc,arc);
    const k=scan?18:15;
    const t=Math.min(dt,.1);
    const step=this.turn-target;
    const impulse=this.rate+k*step;
    const factor=Math.exp(-k*t);
    const next=target+(step+t*impulse)*factor;
    const delta=MathUtils.clamp(next-this.turn,-5.85*t,5.85*t);
    this.rate=MathUtils.clamp((this.rate-k*t*impulse)*factor,-5.85,5.85);
    this.turn=MathUtils.clamp(this.turn+delta,-.96,.96);
    this.dip=damp(this.dip,down,12,t);
    return this.turn;
  }
}

// Ice-space directions first, then mirror exactly once for the shooting side.
// Independent responses let the skates plant before turning the shoulders.
export class UnitPosture {
  edges=0;
  turn=0;
  look=0;
  reach=0;
  lean=0;
  brace=0;
  show=0;
  check=0;
  set=0;
  private approach=0;
  reset(){this.edges=this.turn=this.look=this.reach=this.lean=this.brace=this.show=this.check=this.set=this.approach=0}
  advance(active:boolean,track:Track,yaw:number,hs:number,speed:number,dt:number){
    if(dt<=0)return;
    const mode=active?track.unitRoute:undefined;
    if(!mode && this.edges+this.reach+this.show+this.set+Math.abs(this.check)+Math.abs(this.look)+Math.abs(this.turn)+this.lean+this.brace<.0002){
      this.reset();return;
    }
    const dx=track.puckX-track.x,dz=track.puckZ-track.z;
    const length=Math.hypot(dx,dz);
    const across=(dx*Math.cos(yaw)-dz*Math.sin(yaw))*hs/Math.max(1.45,length);
    const hunt=mode==='hunt',seal=mode==='seal',screen=mode==='screen';
    const flank=mode==='left'||mode==='right';
    const third=mode==='trail'||mode==='slip';
    this.approach=third?this.approach+dt:0;
    // The inside shoulder checks the lane before the skate sets. On
    // deceleration widen the base, then offer the blade to the passer.
    const peek=third&&!track.expectingPass ? smoothstep(this.approach,0,.105)*(1-smoothstep(this.approach,.16,.38)):0;
    const load=third ? (track.expectingPass?1:smoothstep(this.approach,.09,.38))*(.36+.64*(1-smoothstep(speed,1.9,6.6))):0;
    this.check=damp(this.check,peek*across,19,dt);
    this.set=damp(this.set,load,13,dt);
    const offer=third||flank||mode==='bumper'||mode==='top'||seal;
    const wall=smoothstep(Math.abs(track.z),7.8,12.1);
    const threat=1-smoothstep(track.pressure??10,1.1,3.8);
    const plant=1-smoothstep(speed,1.4,6);
    const pass=offer ? (track.expectingPass?1:third?.48+.48*load:flank?.8:mode==='top'?.48:.66) : 0;
    const press=hunt?wall*(.31+.69*threat):screen?.47*threat:0;
    const drive=hunt?smoothstep(speed,1.55,7.3)*(.72+.28*wall):third?smoothstep(speed,1.5,7.3)*(mode==='slip'?.76:.53):seal?.24:0;
    const dig=hunt?(1-smoothstep(length,1.2,4.35))*(1-press*.64):0;
    const turn=mode ? across*(.38*pass+.23*dig+.11*Number(screen))+
      press*.22*hs*Math.sign(track.z||1) : 0;
    this.edges=damp(this.edges,Math.min(1,.79*pass*plant+.68*drive+.58*press+.52*dig+(screen?.61:0)),13,dt);
    this.turn=damp(this.turn,turn,9,dt);
    this.look=damp(this.look,mode?across*(.16+.11*pass)-turn*.37:0,17,dt);
    this.reach=damp(this.reach,dig,15,dt);
    this.lean=damp(this.lean,drive,10,dt);
    this.brace=damp(this.brace,press,14,dt);
    this.show=damp(this.show,pass,11,dt);
  }
}

export type IncomingPuck={x:number; z:number; speed?:number};

/** A catch starts while the puck is travelling. Keep the last inlet side
 * through contact, so the torso cannot snap across when it passes the toes.
 * All outputs feed the body before hand IK. They never drive disc position. */
export class ReceiveLoad {
  open=0;
  plant=0;
  give=0;
  side=0;
  private impact=0;
  private waiting=false;
  private pace=0;
  reset(){
    this.open=this.plant=this.give=this.side=this.impact=this.pace=0;
    this.waiting=false;
  }
  advance(feed:IncomingPuck|undefined,caught:boolean,enabled:boolean,yaw:number,hs:number,speed:number,dt:number){
    if(dt<=0)return;
    if(!enabled){this.reset();return}
    if(!feed && !this.waiting && this.open+this.plant+this.give+this.impact<.0002){
      this.reset();return;
    }
    const t=Math.min(.10,dt);
    let load=0,offer=0;
    if(feed){
      const distance=Math.hypot(feed.x,feed.z);
      if(!this.waiting)this.pace=feed.speed??13;
      else if(feed.speed)this.pace=feed.speed;
      const eta=Math.max(0,distance-.85)/MathUtils.clamp(this.pace,5,32);
      const across=(feed.x*Math.cos(yaw)-feed.z*Math.sin(yaw))*hs;
      if(distance>1.3 || !this.waiting){
        this.side=damp(this.side,across/Math.max(1.3,distance),18,t);
      }
      offer=1-smoothstep(eta,.16,.52);
      load=(1-smoothstep(eta,.045,.30))*(1-.45*smoothstep(speed,3,9));
    }else if(this.waiting && caught){
      this.impact=(.33+.67*smoothstep(this.pace,6,26))*this.open;
    }
    this.waiting=!!feed;
    this.open=damp(this.open,offer,feed?16:10,t);
    this.plant=damp(this.plant,load,feed?23:9,t);
    // Analytic response to a short impulse, invariant to render cadence.
    this.give=Math.exp(-18*t)*(this.give+49*t*this.impact);
    this.impact*=Math.exp(-18*t);
  }
}
