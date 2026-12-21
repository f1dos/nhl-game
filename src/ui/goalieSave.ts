import {GOAL_HEIGHT} from "../engine/goalGeometry";

/** Goalie motion envelopes are expressed in seconds of displayed play. A
 * replay can stretch a whistle independently of the original puck flight. */
const unit=(x:number)=>Math.max(0,Math.min(1,x));
function ramp(t:number,a:number,b:number) {
  const x=unit((t-a)/(b-a));
  return x*x*(3-2*x);
}

/** Lateral carry of the mass above the pads. Keep the shot intercept and
 * the actual goalie root in world space. Only the posture lags the stop. */
export class PadSlide {
  travel=0;
  brake=0;
  load=0;
  reset(){this.travel=this.brake=this.load=0}
  step(dt:number,speed:number,drop:number,post:number){
    if(!(dt>0))return;
    const free=1-unit(Math.abs(post));
    const lane=Math.sign(speed)*ramp(Math.abs(speed),.13,3.05);
    const step=Math.min(.1,dt);
    const drive=lane*free*ramp(drop,.04,.68);
    // A knee can seal before the trailing leg unloads. The pad then
    // decelerates on the ice while the chest finishes over the lead knee.
    const delta=this.travel-drive;
    const arrest=Math.sign(delta)*Math.max(0,Math.abs(delta)-.075)*
      (this.travel*delta>0 ? 1:0)*drop*free;
    this.brake+=(Math.max(-1,Math.min(1,arrest))-this.brake)*(1-Math.exp(-19*step));
    const drag=this.travel*drive<0?14:Math.abs(drive)>Math.abs(this.travel)?17:7;
    this.travel-=delta*(1-Math.exp(-drag*step));
    this.load+=(this.travel-this.load)*(1-Math.exp(-10*step));
  }
}

export interface KeeperFlight {
  x:number;
  z:number;
  /** Height in metres, not a fraction of the goal opening. */
  y:number;
  ticks:number;
  goal:boolean;
}

/** Keep the save contact fixed in rink space during a lateral slide.
 * A late read through traffic shortens the reach; the pads still load. */
export function readFlight(path:KeeperFlight,screened:boolean) {
  return {
    x:path.x,z:path.z,height:unit(path.y/GOAL_HEIGHT),goal:path.goal,
    seconds:Math.max(.09,.1*path.ticks),
    window:screened?.146:.212
  };
}

/** A catch above the pad, a centre-mass block and a low kick use different
 * hip depths. Let the gloves lead the chest. On the first rebound the
 * trailing knee stays down until after the first recovery edge is planted. */
export function saveMotion(age:number,arrival:number,across:number,height:number,
  reboundAge:number,coverAge:number,freeze:boolean,startingDrop:number,beatenAge=2) {
  const side=Math.max(-1,Math.min(1,across/.64));
  const edge=ramp(Math.abs(across),.31,.78);
  const low=1-ramp(height,.215,.415);
  const high=ramp(height,.72,.92);
  const kick=edge*low;
  const rebound=reboundAge<1;
  const held=freeze || coverAge<.8;
  const after=rebound?reboundAge:held?coverAge:age-arrival;
  const phase=unit(age/arrival);
  const enter=ramp(phase,0,.94);
  // A low kick save needs a loaded trailing edge to slide across.
  // Don't pull both pads up while the rebound is in the blue paint.
  const push=rebound?low*ramp(after,.055,.22)*(1-ramp(after,.31,.52)):0;
  // After a wide pad rebound the opposite edge loads while both pads
  // are still down. Defer the full recovery until it has taken weight.
  const recoil=kick*(rebound?1:0);
  const leave=freeze?0:ramp(after,rebound?.19+.13*low+.047*recoil:.26,rebound?.61+.14*low+.061*recoil:.64);
  const reach=enter*(1-(held?ramp(after,.025,.32):ramp(after,.055,.38)));
  const absorb=beatenAge<2?0:ramp(after,-.016,.056)*(1-ramp(after,.056,.235));
  const settle=held?ramp(after,.036,.31)*(freeze?1:1-ramp(after,.41,.69)):0;
  const turn=rebound?ramp(after,.018,.148)*(1-ramp(after,.27,.68)):0;
  const butterfly=1-.89*high*(.59+.41*edge);
  // The mask picks up the line first. For a lateral kick the goalie
  // compresses on the pushing skate, then drives the near knee out.
  // Leave an already sealed pad down for a second shot.
  const read=ramp(phase,0,.65)*(1-ramp(after,.024,.31));
  const compression=kick*(1-startingDrop)*ramp(phase,0,.32)*(1-ramp(phase,.32,.78));
  const slide=kick*(1-startingDrop)*ramp(phase,.14,.67)*(1-ramp(phase,.67,.98));
  const fall=ramp(phase,.108*kick,.95);
  // A goal is not a catch. Finish the slide, lean into the supporting
  // glove and only then pull the trailing knee in. A high glove miss
  // recovers sooner than a fully extended lateral save. beatenAge is
  // the display clock since the goal, independent of the save clip.
  const beaten=beatenAge<2;
  const stretch=low*(.38+.62*edge);
  const plantAt=.68+.24*stretch;
  const plant=ramp(beatenAge,plantAt,plantAt+.32);
  const stand=ramp(beatenAge,plantAt+.32,1.55+.41*stretch);
  const reset=.22*plant+.78*stand;
  const miss=ramp(beatenAge,.045,.36)*(1-reset);
  const restAfterGoal=ramp(beatenAge,.17,.55)*(1-stand);
  const sprawl=stretch*ramp(beatenAge,.06,.36)*(1-ramp(beatenAge,plantAt,plantAt+.55));
  const drop=Math.max((startingDrop*(1-fall)+butterfly*fall)*(1-leave),miss);
  const load=enter*(1-(beaten?ramp(beatenAge,.26,.88+.42*stretch):leave));
  const fold=beaten?ramp(beatenAge,.38,.99+.32*stretch):ramp(after,held?.027:.088,held?.34:.41);
  const flare=kick*ramp(phase,.22,.93)*(1-fold);
  // Let the first edge take weight before the chest rises. The other
  // knee remains near the ice during the first stage of getting up.
  const brace=recoil*ramp(after,.21,.45)*(1-ramp(after,.45,.73));
  const recover=beaten?plant*(1-stand):Math.max(.69*brace,4*leave*(1-leave));
  return {load,reach,absorb,settle,turn,drop,recover,low,high,kick,edge,side,push,read,
    compression,slide,flare,restAfterGoal,sprawl};
}

export type SaveMotion=ReturnType<typeof saveMotion>;
