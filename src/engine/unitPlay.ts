import {closestOnPath} from './goalGeometry';
import {RINK,insideRink,type Dot} from './rink';
import type {SkaterBody} from './spatialMatch';
import type {SpecialTeamUnit,Tactics} from './types';

const clamp=(x:number,l:number,h:number)=>Math.max(l,Math.min(x,h));
type Role='top'|'left'|'right'|'bumper'|'screen';
export type UnitRoute=Role|'hunt'|'seal'|'trail'|'slip';
export type Routes=Readonly<Record<string,UnitRoute>>;
type Style=SpecialTeamUnit['style'];
type Lane={mate:SkaterBody;target:Dot;laneGap:number;space:number;length:number;value:number;progress:number};

// Keep a player in the same pocket during a cross-ice pass. Sorting all
// four outlets against a different puck carrier on each catch swaps jobs.
export class PowerUnit {
  private roles=new Map<string,Role>();
  routes:Routes={};
  private side=-1;
  private since=0;
  private wing=1;
  private feeds=0;
  clear(){this.side=-1;this.feeds=0;this.roles.clear();this.routes={}}
  received(side:number){if(side===this.side)this.feeds++}
  entering(side:number,now:number){
    return this.side===side && !this.feeds && now-this.since<1.6;
  }
  forming(side:number,now:number,style?:Style){
    const patient=style==='possession';
    return this.side===side && this.feeds<(patient?3:2) && now-this.since<(patient?5.15:3.95);
  }
  set(players:SkaterBody[],lead:SkaterBody,puck:Dot,dir:number,now:number,style:Style|undefined,
      width:number,spots:Map<string,Dot>,isD:(b:SkaterBody)=>boolean){
    const attack=(b:SkaterBody)=>dir*b.x;
    if(this.side!==lead.side || this.roles.size!==players.length || players.some(b=>!this.roles.has(b.id))){
      this.clear();this.side=lead.side;this.since=now;
      const options=players.filter(b=>b!==lead);
      const high=isD(lead)&&attack(lead)<14 ? lead :
        options.slice().sort((a,b)=>Number(isD(b))-Number(isD(a)) || attack(a)-attack(b))[0];
      const low=players.filter(b=>b!==high && (b!==lead||attack(b)>20&&Math.abs(b.z)<4))
        .sort((a,b)=>(attack(b)-Math.abs(b.z)*.64-Number(isD(b))*4)-(attack(a)-Math.abs(a.z)*.64-Number(isD(a))*4))[0];
      this.roles.set(high.id,'top');this.roles.set(low.id,'screen');
      const wings=players.filter(b=>b!==high&&b!==low).sort((a,b)=>a.z-b.z);
      if(wings.length===3){
        const bumper=wings[1]===lead && Math.abs(lead.z)>2.25 ? wings[lead.z>0?2:0] : wings[1];
        this.roles.set(bumper.id,'bumper');wings.splice(wings.indexOf(bumper),1);
      }
      this.roles.set(wings[0].id,'left');this.roles.set(wings[1].id,'right');
      this.routes=Object.fromEntries(this.roles);
      this.wing=Math.sign(puck.z||lead.z||dir);
    }
    if(Math.abs(puck.z)>2.6)this.wing=Math.sign(puck.z);
    const flank=this.wing,wide=clamp(8.35+(width-50)*.059,5.1,10.5);
    const overload=style==='overload',low=style==='net-front';
    const result:{net?:string;seam?:string;style?:Style;holdWidth:boolean}={
      style,holdWidth:this.forming(lead.side,now,style) && attack(lead)<19
    };
    for(const b of players){
      const role=this.roles.get(b.id)!;
      const z=role==='left'?-1:1;
      const carrier=b===lead;
      let slot:Dot;
      if(role==='top'){
        slot={x:dir*(style==='umbrella'?10.45:11.3),z:clamp(puck.z*.36,-3,3)};
      }else if(role==='screen'){
        slot={x:dir*(low?24.4:23.95),z:-flank*(low?.8:1.55)};
        if(!carrier)result.net=b.id;
      }else if(role==='bumper'){
        slot={x:dir*(overload?20.3:low?21.35:18.55),z:flank*(overload?4.55:low?2.55:.95)};
      }else{
        const near=flank===z;
        const depth=overload&&near?21.1:style==='umbrella'?16.65:near?18.5:19.2;
        slot={x:dir*depth,z:z*(wide+(near?.52:-.33))};
        if(!carrier&&!near)result.seam=b.id;
      }
      if(carrier){
        // Curl towards the wall on entry. Don't make an open low catch
        // retreat from the crease, or turn the point man into a solo rush.
        if(attack(b)>20.4&&Math.abs(b.z)<4.2)slot={x:dir*23.94,z:b.z*.64};
        else if(role==='bumper'&&attack(b)<14)slot={x:dir*15.3,z:wide*flank};
      }
      spots.set(b.id,slot);
    }
    return result;
  }

  rotation<L extends Lane>(lanes:L[],puck:Dot,d:number,last:string|undefined,style?:Style){
    const here=puck.x*d;
    let best:L|undefined,score=-Infinity;
    for(const l of lanes){
      const x=l.target.x*d;
      if(l.space<1.6 || x<RINK.blueLine+.85 || l.laneGap<1.08 || l.length>17.8)continue;
      const role=this.roles.get(l.mate.id);
      if(!role)continue;
      const switchSide=puck.z*l.target.z<0 && Math.abs(l.target.z-puck.z)>5;
      const openSide=role==='left'||role==='right';
      const scoreHere=Math.min(9,l.value)*.32+(role==='top' && here>15?3:0)+
        (openSide&&here<15?4:0)+(role==='bumper'&&style==='overload'?2.9:0)+
        (switchSide?3.8:0)+(role==='screen'?(style==='net-front'?2:-1):0)-
        (l.mate.id===last?4:0);
      if(scoreHere>score){best=l;score=scoreHere}
    }
    return best;
  }
}

// A long carry through traffic invites a second stick. A backchecking
// forward seals the middle and a winger presents an outlet off the rail.
export function rushFeed<L extends Lane>(lanes:L[],owner:SkaterBody,d:number,
    origin:Dot,pressure:number,opponents:SkaterBody[],tactics:Tactics,plan:string,last?:string){
  const x=owner.x*d;
  if(x< -5 || x>21.2)return;
  const lane=opponents.some(o=>(o.x-owner.x)*d>-.3 && (o.x-owner.x)*d<11.5 &&
    Math.abs(o.z-owner.z*.63)<4.65);
  if(!lane && pressure>2.65)return;
  // When the gap is closing at speed, look for a short drop or a
  // supporting stick on the inside shoulder before trying to split two D.
  const sealed=lane && x<18 && d*owner.vx>2 && opponents.some(o=>{
    const lead=(o.x-owner.x)*d;
    return lead>0 && lead<8 && Math.abs(o.z-owner.z*.72)<3.15;
  });
  const delay=tactics.transition?.rush==='delay',risk=(tactics.passingRisk??50)*.01;
  let best:L|undefined,score=0;
  for(const l of lanes){
    const ahead=l.target.x*d, lateral=Math.abs(l.target.z-origin.z);
    if(l.length>16.9 || l.length<3 || lateral<(sealed?1.1:2.35) || l.space<2.1-.6*risk ||
        l.laneGap<1.37-.58*risk || l.progress< (sealed?-8:delay?-5.2:-2.75) ||
        (x>=RINK.blueLine && ahead<RINK.blueLine+.65))continue;
    const slot=ahead>16.5 && Math.abs(l.target.z)<4.8;
    const value=(sealed?3.5:1.5)+Math.min(3,l.laneGap)+Math.min(4,l.space)*.55-.23*l.length+
      .3*l.progress+(slot?plan==='slot'?6:3:0)+(origin.z*l.target.z<0?1.3:0)+
      (plan==='wide'&&Math.abs(l.target.z)>6?3:0)+(plan==='high'&&l.progress<0?2:0)-
      (l.mate.id===last?2:0);
    if(value>score){best=l;score=value}
  }
  return best;
}

// Read the next lane while a pass is travelling. The outlet is a
// skating target, never an aim point for a blind pass.
export type Rotation={from:string;via:string;runner:string;spot:Dot;until:number;role:'trail'|'slip'};
export function openThird(players:SkaterBody[],from:string,via:SkaterBody,dir:number,
    now:number,plan:string,free:(b:SkaterBody)=>boolean):Rotation|undefined{
  const side=via.side;
  const x=via.x*dir,z=via.z;
  if(x<10 || x>27.6 || (x>19.5 && Math.abs(z)<3))return;
  const wing=Math.sign(z||1);
  // A low pass invites a trailing player. From the point, open the far
  // circle instead of crossing between the passer and intended receiver.
  const trail=x>20.7 || plan==='high';
  const low=plan==='slot',wide=plan==='wide';
  const depth=trail?(plan==='high'?16.2:18.3):low?22.18:wide?18.9:20.55;
  const span=wide?5.68:low?2.54:trail?2.85:3.86;
  const passer=players.find(b=>b.id===from);
  if(!passer||passer.side!==side||passer.goalie)return;
  let best:Rotation|undefined,score=-Infinity;
  for(const b of players){
    if(b.side!==side||b===via||b===passer||b.goalie||b.x*dir<8.5||!free(b))continue;
    for(const offset of [0,-1,1]){
      const spot={x:dir*(depth+offset*1.63),z:-wing*(span+offset*.96)};
      const step=Math.hypot(b.x-spot.x,b.z-spot.z);
      if(step>8.85 || Math.hypot(spot.x-via.x,spot.z-z)<3.5 ||
         closestOnPath(passer,via,spot).gap<1.85)continue;
      let gap=4,lane=4,shot=3;
      for(const rival of players){
        if(rival===b||rival.goalie)continue;
        const other=rival.side!==side;
        const defend={x:rival.x+.24*rival.vx,z:rival.z+.24*rival.vz};
        gap=Math.min(gap,Math.hypot(defend.x-spot.x,defend.z-spot.z));
        if(!other)continue;
        lane=Math.min(lane,closestOnPath(via,spot,defend).gap);
        shot=Math.min(shot,closestOnPath(spot,{x:RINK.goalLine*dir,z:0},defend).gap);
      }
      if(gap<1.42||lane<.72)continue;
      const value=gap*.93+Math.min(2,lane)*1.3+Math.min(1.7,shot)-.52*step-
        Math.abs(offset)*.51+clamp(((spot.x-b.x)*b.vx+(spot.z-b.z)*b.vz)*.06,-.6,.6);
      if(value>score){
        score=value;
        best={from,via:via.id,runner:b.id,spot,role:trail?'trail':'slip',until:now+2.32};
      }
    }
  }
  return best;
}

export function relayWindow<L extends Lane>(move:Rotation|undefined,lanes:L[],receiver:string,
    last:string|undefined,dir:number,now:number,pressure:number){
  if(!move || move.via!==receiver || move.from!==last || now>=move.until || pressure<1.05)return;
  return lanes.find(l=>l.mate.id===move.runner && l.length<16 && l.laneGap>1.17 &&
    l.space>1.78 && l.target.x*dir>16 && l.target.x*dir<24.8 && Math.abs(l.target.z)<6 &&
    Math.hypot(l.target.x-move.spot.x,l.target.z-move.spot.z)<4.12);
}

export type Pursuit={side:number;runner:string;wing:number;until:number;aim:Dot};
// F1 takes the inside shoulder to the rebound. F2 stays at stick distance
// along the wall. F3 guards the slot and the weak point covers a turnover.
export function chaseDump(call:Pursuit,skaters:SkaterBody[],spots:Map<string,Dot>,d:number,
    puck:Dot,forecheck:string,carrier?:SkaterBody,racer?:string):Routes|undefined{
  const first=(!carrier && skaters.find(b=>b.id===racer)) || skaters.find(b=>b.id===call.runner);
  if(!first)return;
  const wing=call.wing,fore=forecheck==='2-1-2',trap=forecheck==='1-3-1';
  const intercept=carrier ? insideRink(puck.x+carrier.vx*.12,puck.z+carrier.vz*.12,.58):
    puck.x*d>call.aim.x*d-3 ? insideRink(puck.x,puck.z,.62) : call.aim;
  // The race solver already predicts the carom, including speed decay and the
  // offset from the skates to the blade. Keep that target until possession.
  if(carrier || first.id!==racer || !spots.has(first.id))spots.set(first.id,intercept);
  const rest=skaters.filter(b=>b!==first).sort((a,b)=>b.x*d-a.x*d+(b.z-a.z)*wing*.48);
  const second=rest[0];
  if(second){
    const depth=clamp(d*intercept.x-(fore?1.4:trap?7.4:3.1),8,23);
    spots.set(second.id,{x:d*depth,z:wing*(fore?9.8:trap?4.3:8.5)});
  }
  const cover=rest.slice(1).sort((a,b)=>b.x*d-a.x*d);
  if(cover.length>=3){
    spots.set(cover[0].id,{x:d*(trap?10.3:fore?18.6:15.8),z:-wing*(fore?2.15:4)});
    for(let i=1;i<=2;i++)spots.set(cover[i].id,{x:d*(trap?4.2:i===1?10:7),z:(i===1?wing:-wing)*5.1});
  }
  return second&&!trap ? {[first.id]:'hunt',[second.id]:'seal'}:{[first.id]:'hunt'};
}

