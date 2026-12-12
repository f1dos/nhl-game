import {RINK} from '../engine/rink';
import {GOAL_HALF_WIDTH} from '../engine/goalGeometry';

type Point={x:number;z:number};
const front=RINK.goalLine-.76,back=RINK.goalLine+1.86,wing=GOAL_HALF_WIDTH+.84;

/** Two referees work opposite diagonals. The trail takes the lead on a
 * turnover. A pass through the middle changes the depth, never the corner. */
export function refStation(end:number,rail:number,puck:Point){
  const forward=puck.x*end;
  const lane=rail*puck.z;
  const attack=Math.max(0,Math.min(1,(forward-7)/11));
  const wide=Math.max(0,Math.min(1,(lane-3)/5))*attack;
  const progress=Math.max(0,Math.min(1,(forward+20)/27));
  const x=-3.6+24.3*progress+5.25*attack+1.9*wide;
  // When the puck is coming down this wall, take two strides down to
  // the end boards. Keep a view across the paint on the opposite wing.
  return {x:x*end,z:rail*(10.15-3.85*attack-1.6*wide)};
}

// The trailing referee can turn his back to the cage while watching play.
// Leave room for his trailing blade as well as the centre of his hips.
export function routeOfficial(p:Point,x:number,z:number){
  const side=Math.sign(p.x)||1;
  if(Math.abs(p.x)<front-2 || p.z*z>0 && Math.min(Math.abs(p.z),Math.abs(z))>wing) return {x,z};
  const u=p.x*side;
  if(Math.abs(p.z)>wing && x*side<front && p.z*z<0){
    return {x:side*(front-.7),z:Math.sign(p.z)*(wing+.53)};
  }
  if(p.z*z<=0 && x*side>=front && u>front-.3){
    // Commit to the rear lane until the far post is clear.
    return {x:side*(back+.55),z:Math.abs(p.z)<wing+.5 && u<back ? Math.sign(p.z||1)*(wing+.5):z};
  }
  if(Math.abs(p.z)<wing && u>back-.01 && x*side<back)return {x:side*(back+.45),z:Math.sign(z||1)*(wing+.7)};
  return {x,z};
}

export function clearOfficial(p:Point){
  const u=Math.abs(p.x),v=Math.abs(p.z);
  if(u>=back || u<=front || v>=wing)return false;
  const sign=Math.sign(p.x);
  if(wing-v<Math.min(u-front,back-u))p.z=Math.sign(p.z||1)*wing;
  else p.x=sign*(u-front<back-u ? front : back);
  return true;
}
