import {MathUtils} from "three";

export type FaceAction={
  read:number; // watching the puck / preparing to receive
  drive:number; // release or push off a planted edge
  pressureSide:number; // direction of incoming shoulder across the face
  call:number; // asking for a lane
};
const {clamp,damp,smoothstep}=MathUtils;
const unit=(n:number)=>clamp(n,0,1);
const pulse=(age:number,begin:number,peak:number,end:number)=>
  smoothstep(age,begin,peak)*(1-smoothstep(age,peak,end));

// Internal timing is in skating seconds. Brow, cheeks and lips never
// advance on render ticks while the spatial clock is held.
export class RinkExpression {
  focus=0;
  cheek=0;
  flare=0;
  seal=0;
  shout=0;
  round=0;
  asymmetry=0;
  surprise=0;
  exhale=0;
  track=0;
  browLead=0;
  jawRelease=0;
  lidFollow=0;
  browSet=0;
  private gaze=0;
  private calling=0;
  private raised=false;
  private tight=false;
  private goalAge=3;
  private exertionAge=2;
  private lung=0;
  private side=0;
  private pace=1;

  reset(seed:number){
    this.jawRelease=this.lidFollow=this.browSet=0;
    this.raised=this.tight=false;
    this.focus=this.cheek=this.flare=this.seal=this.shout=this.round=0;
    this.asymmetry=this.surprise=this.exhale=0;
    this.goalAge=3;this.exertionAge=2;
    this.track=this.browLead=this.gaze=0;this.calling=0;
    this.lung=seed*1.93;
    this.side=Math.sin(23.1*seed);
    this.pace=.96+.075*Math.cos(11.9*seed);
  }
  advance(dt:number,effort:number,joy:number,contact:number,scan:number,action?:FaceAction){
    if(dt<=0)return;
    const drive=unit(action?.drive??0);
    const call=unit(action?.call??0);
    const work=unit(Math.max(drive,contact,.83*effort));
    const excited=joy>.25;
    if(excited&&!this.raised)this.goalAge=0;
    if(!excited && joy<.1)this.raised=false;
    if(excited)this.raised=true;
    if(work>.61&&!this.tight&&this.exertionAge>.51){
      this.exertionAge=0;this.tight=true;
    }
    if(work<.42)this.tight=false;
    this.exertionAge+=dt;
    this.goalAge+=dt*this.pace;
    this.lung+=dt*this.pace*(2.88+2.35*effort);
    const g=this.goalAge,j=unit(joy);
    // Initial recognition, shout towards the stand, catch breath,
    // a shorter response to the arriving line. The corners lag the jaw.
    const first=pulse(g,0,.24,.89),second=pulse(g,.98,1.22,1.67);
    const reaction=unit(joy*3.1)*(first+second*.76);
    const push=pulse(this.exertionAge,.065,.24,.52);
    const breathe=pulse(this.exertionAge,.23,.46,.88);
    const fatigue=.5-.5*Math.cos(this.lung+.18*Math.sin(this.lung*1.5));
    const yieldSide=clamp(action?.pressureSide??0,-1,1);
    const read=unit(action?.read??0);
    // Acquire the puck with the eyes; the outer brow settles a beat
    // later. A held look is not a continuous surprised expression.
    const delta=clamp(scan-this.gaze,-1,1);
    this.gaze=damp(this.gaze,scan,8,dt);
    this.track=damp(this.track,unit(Math.abs(delta)*1.56)*read,21,dt);
    this.browLead=damp(this.browLead,delta*read*(1-contact),12,dt);
    this.calling=call>.35?this.calling+dt:0;
    // The brow follows a new fixation, the lower lid reacts on contact,
    // and the masseter lets go only after the load on the edge drops.
    this.browSet=damp(this.browSet,unit(read*.63+drive*.57+contact*.73)*(1-j),8,dt);
    this.lidFollow=damp(this.lidFollow,unit(.43*this.browSet+.45*contact+.18*work),14,dt);
    const released=pulse(this.exertionAge,.22,.46,.99);
    this.jawRelease=damp(this.jawRelease,unit(.84*released+.48*fatigue*work)*(1-contact)*(1-drive)*(1-j),9,dt);
    this.focus=damp(this.focus,unit(.67*read+.39*effort+.44*drive+.33*contact)*(1-j),15,dt);
    this.surprise=damp(this.surprise,unit(joy*4)*pulse(g,0,.103,.38),25,dt);
    this.seal=damp(this.seal,unit(contact*.96+push*.66+drive*.31)*(1-j),contact>.2?25:11,dt);
    this.exhale=damp(this.exhale,unit(.75*effort*fatigue+.76*breathe)*(1-.9*this.seal),12,dt);
    const syllable=pulse(this.calling,0,.074,.21)+.74*pulse(this.calling,.19,.28,.45);
    this.shout=damp(this.shout,unit(reaction+.76*call*syllable)*(1-this.seal),19,dt);
    this.round=damp(this.round,unit(.66*this.exhale+.59*second*j+.48*call*syllable),16,dt);
    this.cheek=damp(this.cheek,unit(.37*this.focus+.55*contact+.66*j+.34*this.shout),12,dt);
    this.flare=damp(this.flare,unit(.47*effort+.47*push+.6*this.exhale+.26*reaction),10,dt);
    this.asymmetry=damp(this.asymmetry,clamp(.24*this.side*(work+j)+
      .53*yieldSide+.26*scan*read,-1,1),12,dt);
  }
}