import type { SkaterBody } from "../engine/spatialMatch";
import type { InsideDuel } from "../engine/insideBattle";
import type { PuckContest } from "../engine/puckContest";
import type { Dot } from "../engine/rink";
import { MathUtils } from "three";

type WallLatch={seat:number;fold:number;peel:number;twist:number;outside:number};

// Both players arrest their approach on the same beat. The carrier
// tucks the shaft, then gets a hip around the check on the puck side.
// The checker can unweight the inside skate only after the pin is set.
export function wallLatch(t:number,force:number,receiving:boolean,side:number,clearance:number):WallLatch{
  const {smoothstep:s,clamp}=MathUtils;
  const w=clamp(force,.27,.87)*(1-s(clearance,receiving?.85:1.65,receiving?2.36:3.16));
  const seat=w*s(t,.211,.413)*(1-s(t,.53,.9));
  const fold=w*s(t,.224,.438)*(1-s(t,.472,.76));
  const peel=w*s(t,.35,.64)*(1-s(t,.68,1));
  const twist=side*(receiving?-.31*fold+.49*peel:.24*seat-.22*peel);
  return {seat,fold,peel,twist,outside:side*(receiving?1:-1)};
}

export type ScrumRead={
  bearing:number; weight:number; drive:number; block:number; tuck:number;
  support:boolean; turn:number;
};

// Local, secondary pressure. The main shoulder-to-shoulder contest is
// handled by the pin solver. Read the other two players independently:
// a helper can be boxed away from a puck he could otherwise reach.
export function readScrum(body:SkaterBody,all:SkaterBody[],puck:Dot,
                          duel:InsideDuel,group:PuckContest):ScrumRead|undefined{
  const {smoothstep}=MathUtils;
  const helper=group.helpers.find(h=>h.id===body.id);
  if(!helper && group.a!==body.id && group.b!==body.id)return;
  let bearing=0,weight=0,drive=0,tuck=0,turn=0,block=0;
  const px=puck.x-body.x,pz=puck.z-body.z;
  const distance=Math.max(.07,Math.hypot(px,pz));
  for(const other of all){
    if(other.id===body.id || other.goalie)continue;
    const h=group.helpers.find(q=>q.id===other.id);
    if(!h && (!helper || (other.id!==group.a&&other.id!==group.b)))continue;
    const x=other.x-body.x,z=other.z-body.z;
    const d=Math.max(.01,Math.hypot(x,z));
    if(d>1.82)continue;
    const rival=body.side!==other.side;
    const closing=((body.vx-other.vx)*x+(body.vz-other.vz)*z)/d;
    const pad=1-smoothstep(d-.067*Math.max(0,closing),.76,1.42);
    const along=(x*px+z*pz)/distance;
    const side=(x*pz-z*px)/distance;
    const cross=(1-smoothstep(Math.abs(side),.17,.54))*smoothstep(along,.12,.43)*
      (1-smoothstep(along,distance-.12,distance+.37));
    const sweep=h?.sweep??helper?.sweep??0;
    const load=h?.load??helper?.load??0;
    const set=helper?.rival===other.id ? helper.brace??0 : h?.rival===body.id ? h.brace??0 : 0;
    const brace=set*(1-smoothstep(d,.99,1.33));
    const pressure=(rival?1:.61)*Math.max(.94*pad,.76*cross,.59*sweep,brace);
    tuck=Math.max(tuck,(1-smoothstep(d,.74,1.27))*(rival?1:.67));
    block=Math.max(block,cross*load);
    if(pressure<=weight)continue;
    bearing=Math.atan2(x,z);
    weight=pressure;
    drive=Math.max(brace,pad*smoothstep(closing,-.3,3.8)*(.64+.36*duel.lean));
    turn=(Math.abs(side)<.05?helper?.lane??h?.lane??1:Math.sign(side))*
      (rival?1:.75)*Math.max(sweep,.62*load)*(.48+.52*pad);
  }
  if(!(weight>0||tuck>0||turn!==0))return;
  return {weight,drive,block,tuck,bearing,support:!!helper,turn};
}
