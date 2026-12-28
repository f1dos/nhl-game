import type {Dot} from "./rink";
import {clamp} from "./random";
import {OPENING_WIDTH} from "./goalGeometry";

/** Signed sightline adjustment in the keeper's local frame (+ is catching side).
 * Score the open space on either edge of a screen, including friendly skaters.
 * The shooter and skaters behind the goalie's mask are outside this segment. */
export function screenSide(keeper:Dot,puck:Dot,bodies:readonly (Dot&{goalie:boolean})[],direction:number,prior:number){
  const dx=puck.x-keeper.x,dz=puck.z-keeper.z, distance=Math.hypot(dx,dz);
  if(dx*direction<.8||distance<1.6||distance>21)return 0;
  let blocked=0, leftCost=0,rightCost=0;
  for(const other of bodies){
    if(other.goalie)continue;
    const x=other.x-keeper.x,z=other.z-keeper.z;
    const depth=(x*dx+z*dz)/distance;
    if(depth<.28||depth>Math.min(5.5,distance-1.1))continue;
    const offset=(x*dz-z*dx)/distance;
    const weight=1-depth/8;
    const offsetAtScreen=.41*(1-depth/distance);
    leftCost+=Math.max(0,.61-Math.abs(offset-offsetAtScreen))*weight;
    rightCost+=Math.max(0,.61-Math.abs(offset+offsetAtScreen))*weight;
    blocked=Math.max(blocked,clamp((.62-Math.abs(offset))/.34,0,1)*weight);
  }
  if(!blocked)return 0;
  // Hysteresis keeps the goalie from hunting between two shoulders.
  const bias=rightCost-leftCost+.16*prior;
  return (Math.abs(bias)>.025?Math.sign(bias):Math.sign(prior||-direction*dz||1))*blocked;
}

/** Read the puck's present velocity across the goal, never the intended receiver.
 * Shorten the path back towards the posts on fast passes through the slot. */
export function seamRead(depth:number,z:number,velocity:{vx:number;vz:number;remaining:number},direction:number,position:number,screen:number,releaseZ?:number){
  const speed=Math.abs(velocity.vz);
  const slot=clamp((14-depth)/6,0,1)*clamp((depth-.3)/1.9,0,1);
  const transfer=slot*clamp((speed-4)/8,0,1)*clamp((10-Math.abs(z))/4,0,1);
  const anticipation=clamp((position-55)/40,0,1);
  const reaction=(.085+anticipation*.055+transfer*.074)*(1-.5*Math.abs(screen));
  // Until the passer releases the puck the goalie has no knowledge
  // of the recipient. Read a fast lateral pass from observed travel,
  // then gradually lead the puck once the new angle becomes clear.
  const age=releaseZ===undefined ? 1 : Math.abs(z-releaseZ)/Math.max(1,speed);
  const reactionTime=.155-.042*anticipation+.052*Math.abs(screen);
  const predict=clamp((age-reactionTime)/.72,0,1);
  const lead=Math.min(Math.max(0,velocity.remaining),reaction,2.38/Math.max(1,speed));
  // Plant the push skate and track through the change of side. A
  // longer pass gives time to catch up. Never look behind the release.
  const trail=Math.min(age,reactionTime,2.38/Math.max(1,speed));
  const read=lead-(lead+trail)*transfer*(1-predict);
  return {z:z+velocity.vz*read, depth:Math.max(.3,depth+clamp(direction*velocity.vx*read,-.92,.92)),transfer};
}

/** Smaller keepers need to take more ice away from a shooter. Keep a
 * deeper edge when a second attacker is open across the crease. */
export function challengeDepth(inches:number,style:string|undefined,position:number,backdoor:boolean){
  const size=clamp((74-inches)/5,-1,1);
  const technique=style==="Hybrid"?.055:style==="Butterfly"?-.035:0;
  const control=clamp((position-75)/20,-1,1);
  const amount=.83+.155*size+technique+.037*control;
  return backdoor?amount*(.43-.072*control):amount;
}

/** Project the visible trajectory to the plane of the keeper's hands.
 * A screen costs reaction time, not an instant lateral teleport. On a
 * short flight brake on the current edges instead of chasing the goal
 * line behind the goalie. */
export function shotSet(keeper:Dot,puck:Dot,flight:{vx:number;vz:number;screened?:boolean},reflexes:number) {
  const plane=keeper.x+.24*Math.sign(puck.x-keeper.x);
  const seconds=Math.abs(flight.vx)>.1 ? (plane-puck.x)/flight.vx : 0;
  if(seconds<=0)return keeper.z;
  const read=clamp(.127-(reflexes-75)*.0015,.09,.19)+(flight.screened?.073:0);
  const lead=Math.max(0,seconds-read);
  // Accelerate into the push before reaching a full lateral slide.
  const ramp=Math.min(.18,lead);
  const capacity=9.35*ramp*ramp+3.36*(lead-ramp);
  const aim=clamp(puck.z+flight.vz*seconds,-1.07,1.07);
  return keeper.z+clamp(aim-keeper.z,-capacity,capacity);
}

/** A loose pad rebound is a different read from a new shot. Follow
 * its real velocity briefly, then recover to the posts' bisector.
 * The pad is still loaded during the first lateral push. */
export function reboundSet(depth:number,z:number,velocity:{vx:number;vz:number},
  dir:number,current:number,age:number,position:number){
  const read=clamp((position-50)/45,0,1);
  const seek=clamp((.62-age)/.36,0,1);
  const lead=(.085+.095*read)*seek;
  const ahead=depth+dir*velocity.vx*lead;
  const across=z+velocity.vz*lead;
  const open=creaseAngle(ahead,across,.8+.22*clamp(ahead/6,0,1),current);
  const push=clamp((across-current)/1.45,-1,1)*seek;
  return {out:open.out-.13*Math.abs(push),z:clamp(open.z+.17*push,-1.07,1.07)};
}

/** Intersect the puck's angular bisector between the posts with the
 * goalie's preferred depth. Handle the goal line as its own case so the
 * keeper doesn't swap posts every time the puck crosses behind the net. */
export function creaseAngle(depth:number,z:number,preferred:number,nearPost:number) {
  const lateral=Math.abs(z);
  // Keep the old post until the puck clears the middle. Slide across
  // the crease, never through the cage. Blend the goal-line transition
  // over the last metre, including passes in front of the near post.
  const turn=clamp((lateral-.09)/.73,0,1);
  const hold=.69+.03*(1-turn);
  const rail=clamp((1-turn)*.38*nearPost+.79*Math.sign(z)*turn,-.79,.79);
  if(depth<=.3)return {out:hold,z:rail};
  // Bisect the visible opening, excluding the steel on either side.
  const left=Math.atan2(z+OPENING_WIDTH/2,depth),right=Math.atan2(z-OPENING_WIDTH/2,depth);
  const angle=(left+right)*.5;
  const seal=clamp((Math.abs(angle)-.82)/.51,0,1);
  const out=.69*seal+(.25+preferred*Math.cos(angle))*(1-seal);
  const angleZ=clamp((preferred+.26)*Math.sin(angle),-1.08,1.08)*(1-seal)+.79*seal*Math.sign(z);
  const t=clamp((depth-.3)/1.08,0,1);
  const blend=t*t*(3-2*t);
  return {out:hold+(out-hold)*blend,z:rail+(angleZ-rail)*blend};
}
