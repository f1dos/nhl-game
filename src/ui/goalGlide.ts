import type {GoalReaction} from "../engine/goalReaction";
import {RINK,insideRink} from "../engine/rink";

/** Time is the live or replay celebration clock, not the renderer clock. */
const smooth=(t:number,a:number,b:number)=>{
  const p=Math.min(1,Math.max(0,(t-a)/(b-a)));
  return p*p*(3-2*p);
};
export const SEND=1.04,RECEIVE=1.79;
export function goalStyle(variant?:number) {
  if(variant===undefined)return "normal";
  if(variant>=.36 && variant<.49)return "flip";
  if(variant>=.49 && variant<.64)return "stride";
  return "normal";
}

/** Wind up as the weight goes onto the right runner in model space.
 * Lead with the knee, extend late and lower the toe before the regroup.
 * Mirroring happens once on the parent, including both stick joints. */
export function glideBeat(t:number,style:ReturnType<typeof goalStyle>){
  const flip=style==="flip";
  const rise=smooth(t,.54,1.08),recover=smooth(t,1.56,2.13);
  const knee=rise*(1-recover);
  const kick=smooth(t,.94,1.35)*(1-smooth(t,1.46,1.99));
  const wind=smooth(t,.24,.63)*(1-smooth(t,.65,.95));
  const lift=smooth(t,.62,SEND+.07)*(1-smooth(t,RECEIVE-.06,2.16));
  const set=smooth(t,.39,.98)*(1-smooth(t,1.82,2.17));
  const catchLoad=smooth(t,RECEIVE-.025,1.97)*(1-smooth(t,1.98,2.21));
  return {flip,wind,lift,set,knee,kick,catchLoad,
    lean:.095*wind-.155*knee+.09*catchLoad,
    fist:smooth(t,.56,1.13)*(1-smooth(t,1.32,1.96))};
}

// The shaft spins about a point between the gloves. Its centre rises
// ballistically, with the same pose and grip location at both endpoints.
// No new physics body is registered and the puck simulation is unchanged.
export function flight(t:number){
  const elapsed=t-SEND,span=RECEIVE-SEND;
  if(elapsed<=0 || elapsed>=span)return;
  const u=elapsed/span;
  const wave=Math.sin(Math.PI*u);
  return {rise:4.905*elapsed*(span-elapsed),out:.26*wave,angle:-Math.PI*2*u,
    open:smooth(u,0,.19)*(1-smooth(u,.79,1))};
}

/** Drive both arms, skates and the face with the same stoppage time.
 * Leave a short settling interval before the first teammate arrives. */
export function goalGesture(style:GoalReaction|"normal",t:number){
  const beat=(a:number,b:number,c:number,d:number)=>smooth(t,a,b)*(1-smooth(t,c,d));
  const wide=style==="wings"?beat(.16,.83,1.42,2.15):0;
  const bank=style==="wings"?beat(.13,.74,1.03,1.92):0;
  const dip=style==="roar"?beat(.09,.49,.56,.97):0;
  const shout=style==="roar"?beat(.51,.91,1.31,1.93):0;
  const pull=style==="roar"?beat(.94,1.21,1.51,2.01):0;
  const salute=style==="salute"?beat(.17,.8,1.28,2.16):0;
  const wave=style==="salute"?beat(.3,.72,.95,1.54):0;
  const fist=style==="pump"?beat(.16,.66,.85,1.32):0;
  const tuck=style==="pump"?beat(.81,1.18,1.24,1.79):0;
  const nod=style==="nod"?beat(.35,.66,.7,1.12):0;
  return {wide,bank,dip,shout,pull,salute,wave,fist,tuck,nod};
}

// The camera clears both the top of the stick arc and the supporting blade.
const room:Record<GoalReaction,number>={
  flip:1,stride:.72,wings:.77,roar:.5,salute:.87,pump:.46,crest:.18,listen:.22,nod:.18
};
export function goalLens(variant:number|undefined,t:number,reaction?:GoalReaction){
  const style=reaction??goalStyle(variant);
  if(style==="normal")return 0;
  return room[style]*(1-smooth(t,2.13,3.54));
}

// Preserve the long shot while the scorer approaches the side glass.
// Turn the dolly along the boards instead of letting it drift into a stanchion.
export function clearGoalView(eye:{x:number;z:number},look:{x:number;z:number}){
  const max=RINK.boardsZ-.82;
  const dz=Math.max(-max,Math.min(max,eye.z))-look.z;
  const dx=eye.x-look.x;
  if(Math.abs(eye.z)>max){
    const r2=dx*dx+(eye.z-look.z)**2;
    eye.x=look.x+(Math.sign(dx)||-Math.sign(look.x)||1)*Math.sqrt(Math.max(0,r2-dz*dz));
    eye.z=look.z+dz;
  }
  const pos=insideRink(eye.x,eye.z,.82);
  eye.x=pos.x;eye.z=pos.z;
}
