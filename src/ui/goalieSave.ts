import {GOAL_HEIGHT} from "../engine/goalGeometry";

/** Goalie motion envelopes are expressed in seconds of displayed play. A
 * replay can stretch a whistle independently of the original puck flight. */
const unit=(x:number)=>Math.max(0,Math.min(1,x));
function ramp(t:number,a:number,b:number) {
  const x=unit((t-a)/(b-a));
  return x*x*(3-2*x);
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
  const leave=freeze?0:ramp(after,rebound?.19:.26,rebound?.61:.64);
  const reach=enter*(1-(held?ramp(after,.025,.32):ramp(after,.055,.38)));
  const load=enter*(1-leave);
  const absorb=beatenAge<1.5?0:ramp(after,-.016,.056)*(1-ramp(after,.056,.235));
  const settle=held?ramp(after,.036,.31)*(freeze?1:1-ramp(after,.41,.69)):0;
  const turn=rebound?ramp(after,.018,.148)*(1-ramp(after,.27,.68)):0;
  const butterfly=1-.89*high*(.59+.41*edge);
  const fall=ramp(phase,0,.95);
  // A beaten goalie finishes the drop under his own momentum, looks
  // over one shoulder, then pushes back up one leg at a time.
  const reset=ramp(beatenAge,.81,1.43);
  const miss=ramp(beatenAge,.04,.32)*(1-reset);
  const drop=Math.max((startingDrop*(1-fall)+butterfly*fall)*(1-leave),miss);
  const recovery=beatenAge<1.5?reset:leave;
  const recover=4*recovery*(1-recovery);
  return {load,reach,absorb,settle,turn,drop,recover,low,high,kick,edge,side};
}

export type SaveMotion=ReturnType<typeof saveMotion>;
