import {GOAL_HALF_WIDTH,GOAL_HEIGHT,netDepth,POST_RADIUS} from "../engine/goalGeometry";
import {RINK} from "../engine/rink";
import {clamp} from "../engine/random";

type Point={x:number;y:number;z:number};

// Signed distance proxy for a free stick approaching from outside the
// cage. Keep the centre of the goal mouth open to a legal front reach.
export function cageGap(depth:number,y:number,z:number){
  const side=Math.abs(z);
  const post=Math.hypot(depth,side-GOAL_HALF_WIDTH)-POST_RADIUS;
  if(depth<=0 || y>GOAL_HEIGHT+.09)return y>GOAL_HEIGHT+.09?1:post;
  const radius=netDepth(y,0)-.019;
  const mesh=(Math.hypot((depth-.019)/radius,side/GOAL_HALF_WIDTH)-1)*Math.min(radius,GOAL_HALF_WIDTH);
  // A low blade may enter from the front without touching either post.
  const insideFront=Math.min(GOAL_HALF_WIDTH-side,netDepth(y,z)-depth);
  return Math.min(post,Math.max(mesh,insideFront));
}

/** Positive yaw turns +Z toward +X. Test the whole shaft and the taped
 * blade around the top glove, not just the tip or the player's origin. */
export function freeStickArc(knob:Point,heel:Point,toe:Point,previous:number,dt:number){
  const side=knob.x<0?-1:1;
  const ox=side*knob.x-RINK.goalLine;
  const gap=(angle:number)=>{
    const c=Math.cos(angle),s=Math.sin(angle);
    const hx=heel.x-knob.x,hz=heel.z-knob.z;
    const tx=toe.x-knob.x,tz=toe.z-knob.z;
    const x=side*(hx*c+hz*s),z=hz*c-hx*s;
    const dx=side*(tx*c+tz*s)-x,dz=tz*c-tx*s-z;
    let min=1;
    // A long diagonal shaft can straddle the net with both ends clear.
    for(let i=0;i<=24;i++){
      const t=i/24;
      const d=ox+x*t,w=knob.z+z*t;
      if(d<-.19||d>1.3||Math.abs(w)>1.1)continue;
      min=Math.min(min,cageGap(d,knob.y+(heel.y-knob.y)*t,w)-.018);
    }
    for(let i=0;i<=8;i++){
      const t=i/8;
      min=Math.min(min,cageGap(ox+x+dx*t,heel.y+(toe.y-heel.y)*t,knob.z+z+dz*t)-.042);
    }
    return min;
  };
  if(dt<=0)return previous;
  let desired=0;
  const straight=gap(0);
  if(straight<.10){
    let best=straight;
    for(let i=1;i<=16;i++)for(const turn of [-1,1]){
      const a=i*.058*turn;
      const score=Math.min(.11,gap(a))-.071*Math.abs(a)-.09*Math.abs(a-previous);
      if(score>best){best=score;desired=a}
    }
    desired*=clamp((.10-straight)/.085,0,1);
  }
  const rate=Math.abs(desired)>Math.abs(previous)?21:11;
  return previous+clamp((desired-previous)*(1-Math.exp(-rate*dt)),-6.8*dt,6.8*dt);
}
