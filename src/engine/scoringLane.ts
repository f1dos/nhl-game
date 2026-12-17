import {RINK,type Dot} from './rink';
import type {SkaterBody} from './spatialMatch';
import {clamp} from './random';

// The high slot remains a scoring position. A point shot with a clear
// sightline gives a dressed keeper time to set. A loose puck, a genuine
// touch in front and an unguarded net follow the normal goal-line rules.
export function cleanPointShot(origin:Dot|undefined,dir:number,screened:boolean,
    tipped:boolean,redirected:boolean,keeper:boolean){
  if(!origin || !keeper || screened || tipped || redirected)return false;
  const x=origin.x*dir;
  return x<=RINK.blueLine+5.25 || (x<15.5 && Math.hypot(RINK.goalLine-x,origin.z)>14.9);
}
export function inLowSlot(x:number,z:number){
  return x>RINK.goalLine-4.5 && x<RINK.goalLine-.2 && Math.abs(z)<2.65;
}

type Break={id:string;start:number;wing:number;gate:number;side:number;around?:string;feint:number;beat:boolean};
export class EntryLane {
  private rush?:Break;
  private since=0;
  private side=-1;
  private last="";
  private entered=false;
  private startX=0;
  private startZ=0;
  private advanced=false;
  reset(){this.side=-1;this.drop()}
  drop(){this.rush=undefined;this.last="";this.advanced=this.entered=false}
  settled(side:number,time:number){return this.side===side&&time-this.since>2.65}
  active(id:string){return this.rush?.id===id}
  crossed(id:string){return this.last===id&&this.advanced}
  beaten(id:string){return this.rush?.id===id&&this.rush.beat}
  shoulder(id:string){return this.rush?.id===id?this.rush.feint:0}
  wing(id:string){return this.rush?.id===id?this.rush.wing:0}
  read(time:number,carrier:SkaterBody|undefined,dir:number,players:SkaterBody[],
       eligible:boolean,skill:number,hand:number){
    if(!carrier){this.drop();return}
    const {id,x,z,vx,side}=carrier;
    const depth=x*dir;
    if(this.last!==id){
      this.drop();this.last=id;this.startX=depth;this.startZ=z;
    }
    if(this.side!==side||depth<RINK.blueLine-.3){
      this.side=side;this.since=time;
    }
    if(!eligible||depth<RINK.blueLine-.3 || depth>25.4){
      this.rush=undefined;return;
    }
    if(inLowSlot(depth,z) && depth-this.startX>3)this.advanced=true;
    if(!this.rush&&!this.entered && depth>=RINK.blueLine && depth<20.8 &&
        vx*dir>3.75 && !this.settled(side,time) && Math.abs(z)<9.7){
      this.entered=true;
      const wing=Math.abs(z)>.7?Math.sign(z):hand;
      // Preserve the entry lane and the chosen defender through a cut.
      // Recomputing the side as a player crosses centre causes zig-zags.
      this.rush={id,start:time,wing,gate:0,side:-wing,feint:0,beat:false};
    }
    const route=this.rush;
    if(!route)return;
    if(time-route.start>3.35 || depth<7 || vx*dir< -1.7){this.rush=undefined;return}
    const mark=route.around?players.find(o=>o.id===route.around):undefined;
    if(mark && depth-mark.x*dir>.58 && Math.abs(z-this.startZ)>1.05)route.beat=true;
    if(!route.around&&depth<20.8){
      let nearest=5.6;
      for(const b of players){
        const dz=b.z+.18*b.vz-z;
        const ahead=b.x*dir-depth;
        if(b.side===side||b.goalie||ahead<.8||ahead>=nearest||Math.abs(dz)>2.25)continue;
        nearest=ahead;route.around=b.id;
        route.side=Math.abs(dz)<.56?-route.wing:-Math.sign(dz);
        route.gate=clamp(b.z+.15*b.vz+route.side*(1.9+clamp(skill-70,0,25)*.025),-6.2,6.2);
      }
    }
    const gap=mark?(mark.x-x)*dir:9;
    route.feint=mark&&!route.beat?route.side*clamp((5.5-gap)/2,0,1)*clamp((gap+1.4)/1.8,0,1):0;
  }
  target(b:SkaterBody,dir:number):Dot|undefined{
    const r=this.rush;
    if(!r||r.id!==b.id)return;
    const x=b.x*dir;
    if(r.around&&!r.beat&&x<20.8&&r.feint!==0)
      return {x:dir*Math.min(23,x+3.1),z:r.gate};
    // Start outside a stick length, then cut back across the mask. Never
    // aim for the keeper's body or turn the carrier behind the cage.
    const z=x<19.2?r.wing*1.35:x<22.6?r.wing*.58:-r.wing*1.54;
    return {x:dir*24.1,z};
  }
}