import type {NetFrontRead} from "../engine/slotCoverage";

type Point={x:number;z:number};
type Skater=Point & {id:string;side:number;goalie:boolean};

export interface CreaseRead {
  phase:NetFrontRead["phase"];
  role:"tip"|"box"|"post";
  opponent?:string;
  // Point of attention for the torso. The eyes can track the puck
  // independently when a shot crosses the player's shoulder.
  target:Point;
  weight:number;
  contact:number;
}
const ramp=(x:number,a:number,b:number)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
};
const angle=(x:number)=>Math.atan2(Math.sin(x),Math.cos(x));

/** Keep the screen, the marker, and the low weak-side defender distinct.
 * A forward assigned to a future lane can still be several metres out.
 * Never start a pushing animation just because he has been assigned. */
export function readCrease(read:NetFrontRead|undefined,player:Skater,group:readonly Skater[],puck:Point):CreaseRead|undefined{
  if(!read || player.goalie)return;
  const role=read.finisher===player.id?"tip":read.marker===player.id?"box":read.farPost===player.id?"post":undefined;
  if(!role)return;
  const x=Math.abs(player.x),z=Math.abs(player.z);
  const weight=ramp(x,16,20)*(1-ramp(z,3.8,7.4));
  if(!weight)return;
  const opponent=role==="box"?read.finisher:role==="tip"?read.marker:undefined;
  const other=opponent && group.find(p=>p.id===opponent && !p.goalie && p.side!==player.side);
  const gap=other?Math.hypot(player.x-other.x,player.z-other.z):Infinity;
  const loose=read.phase==="rebound";
  const contact=(1-ramp(gap,.84,1.18))*weight;
  // On a through shot don't spin 180 degrees as soon as the puck crosses
  // the skates. Stay open to the point until the rebound is actually live.
  let tx=read.phase==="shot"?player.x-4*Math.sign(player.x):puck.x;
  let tz=puck.z;
  if(other && role==="box"){
    const seal=(1-ramp(gap,1.45,3.1))*(loose?.22:.63);
    const dist=Math.max(.15,Math.hypot(tx-player.x,tz-player.z));
    tx=player.x+(tx-player.x)/dist*(1-seal)+(other.x-player.x)/Math.max(.15,gap)*seal;
    tz=player.z+(tz-player.z)/dist*(1-seal)+(other.z-player.z)/Math.max(.15,gap)*seal;
  }
  return {role,phase:read.phase,opponent:other?other.id:undefined,contact,weight,target:{x:tx,z:tz}};
}

export function openToLane(read:CreaseRead,feet:Point,want:number,hand:number,speed:number){
  const dx=read.target.x-feet.x,dz=read.target.z-feet.z;
  if(Math.hypot(dx,dz)<.18)return want;
  const frame=Math.atan2(dx,dz);
  // Expose the stick side. At speed keep some of the original stride.
  const tip=read.role==="tip";
  const open=frame-(tip?.38:read.role==="post"?.18:.10)*hand;
  const fraction=read.weight*(1-.63*ramp(speed,3.2,7.5))*(read.phase==="rebound"?.78:1);
  return want+fraction*angle(open-want);
}

/** A weight shift, a shoulder roll to let a shot through, and then a
 * short jab at a loose puck. The three do not peak at the same time. */
export class CreasePose {
  load=0; post=0; block=0; slip=0; turn=0; reach=0; sweep=0; seal=0;
  reset(){this.load=this.post=this.block=this.slip=this.turn=this.reach=this.sweep=this.seal=0;}
  advance(read:CreaseRead|undefined,feet:Point,puckX:number,puckZ:number,yaw:number,hand:number,dt:number){
    if(dt<=0)return;
    const weight=read?.weight??0;
    if(!read && this.load+this.reach+Math.abs(this.turn)+this.slip+this.seal<.0005){this.reset();return;}
    const attack=read?.role==="tip",mark=read?.role==="box",post=read?.role==="post";
    const dx=puckX-feet.x,dz=puckZ-feet.z;
    const gap=Math.hypot(dx,dz);
    const puck=Math.atan2(dx,dz)-yaw;
    const forward=ramp(Math.cos(puck),-.18,.58);
    const active=read?.phase==="rebound",shooting=read?.phase==="shot";
    const side=hand*Math.sin(puck);
    const onGoal=weight*(1-ramp(gap,1.1,4.2));
    const lane=read?Math.sin(Math.atan2(read.target.x-feet.x,read.target.z-feet.z)-yaw)*hand:0;
    const blend=(v:number,target:number,rate:number)=>v+(target-v)*(1-Math.exp(-dt*rate));
    this.load=blend(this.load,weight*(active?.51:post?.52:1),13);
    this.block=blend(this.block,mark?weight:0,12);
    this.post=blend(this.post,post?weight:0,10);
    this.seal=blend(this.seal,(read?.contact??0)*(active?.38:1),15);
    this.slip=blend(this.slip,attack&&shooting?weight*(.57+.43*onGoal):0,shooting?17:9);
    this.turn=blend(this.turn,lane*weight,12);
    const jab=onGoal*forward*(active?1:shooting&&attack?.74:0);
    this.reach=blend(this.reach,jab,jab>this.reach?20:11);
    this.sweep=blend(this.sweep,side*jab,16);
  }
}
