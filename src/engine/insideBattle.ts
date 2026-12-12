import type { SkaterBody } from './spatialMatch';
import {boardEdge, RINK, type Dot} from './rink';
import {clamp} from './random';

export interface InsideDuel {
  inside:string; outside:string; zone:'screen'|'puck'|'boards';
  nx:number; nz:number; drive:number; counter:number; lean:number;
  age:number; side:number; phase:number; cycle:number;
  exitLoad?:number;
  compression?:number;
}

function pulse(t:number, rise:number, end:number){
  const q=clamp(t<rise?t/rise:(end-t)/(end-rise),0,1);
  return q*q*(3-2*q);
}

// One matchup gets the inside lane. The next closest skaters remain available
// for the rebound or the outlet instead of piling onto the same player.
export class InsideBattle {
  pair?:InsideDuel;
  recovery=new Map<string,number>();
  // The screener has rolled a shoulder clear. He can still pick up the puck,
  // but must recover an edge before the same pair can lock up again.
  private released?:{a:string;d:string;until:number};
  clear(){this.pair=undefined;this.released=undefined;this.recovery.clear()}

  /** Match the reported contact to the bodies after the step. The previous
   * normal is useful for force integration but can be a whole stride behind
   * when a winger comes off the boards or spins towards a pass. */
  finish(players:SkaterBody[],now:number) {
    const p=this.pair;
    if(!p)return;
    const d=players.find(b=>b.id===p.inside),a=players.find(b=>b.id===p.outside);
    if(!a||!d)return this.pair=undefined;
    const x=a.x-d.x,z=a.z-d.z,gap=Math.hypot(x,z);
    if(gap>1.24||gap<.001)return this.pair=undefined;
    p.nx=x/gap;p.nz=z/gap;
    const separating=(a.vx-d.vx)*p.nx+(a.vz-d.vz)*p.nz;
    const engage=clamp((1.22-gap)/.31,0,1)*clamp(1.2-.21*separating,0,1);
    p.lean=Math.min(p.lean,engage);
    p.drive*=engage;
    p.counter*=engage;
    p.compression=Math.max((p.compression??0)*engage,
      clamp((.925-gap)/.085,0,1)*(.35*p.drive+.24*p.counter));
    if(p.age>1.6 && p.cycle>=1 && ((p.exitLoad??0)>.55 || p.cycle>=2)){
      this.released={d:d.id,a:a.id,until:now+.48};
      this.pair=undefined;
    }
    return p;
  }

  step(players:SkaterBody[],puck:Dot,attack:number,now:number,
       checking:(id:string)=>number, excluded:(id:string)=>boolean, carrier?:string) {
    for(const [id,end] of this.recovery)if(now>=end)this.recovery.delete(id);
    if(this.released && now>=this.released.until)this.released=undefined;
    const prev=this.pair;
    let best=-Infinity,def:SkaterBody|undefined,net:SkaterBody|undefined;
    let zone:InsideDuel['zone']='screen';
    const end=Math.sign(puck.x);
    for(const a of players){
      if(a.goalie || (a.side!==attack && a.id!==carrier) || excluded(a.id))continue;
      const atNet=a.side===attack && end*a.x>19.6 && end*a.x<RINK.goalLine-.52 && Math.abs(a.z)<3.45 && Math.abs(puck.x)>12;
      const onPuck=Math.hypot(a.x-puck.x,a.z-puck.z)<1.9;
      if(!atNet&&!onPuck)continue;
      const rail=onPuck?boardEdge(a.x,a.z):undefined;
      // Below his own circles a defender may be protecting the puck from a
      // forechecker. The side at the wall determines who absorbs the drive.
      if(a.side!==attack && (!rail || rail.distance>=1.55))continue;
      for(const d of players){
        if(d.goalie||d.side===a.side||excluded(d.id))continue;
        if(this.released && (this.released.d===d.id && this.released.a===a.id ||
                             this.released.d===a.id && this.released.a===d.id))continue;
        const dist=Math.hypot(a.x-d.x,a.z-d.z);
        const same=prev?.inside===d.id&&prev.outside===a.id;
        if(dist>(same?1.32:1.04) || Math.hypot(a.vx-d.vx,a.vz-d.vz)>(same?5:3.85))continue;
        const wall=rail && rail.distance<1.55 && (a.x-d.x)*rail.nx+(a.z-d.z)*rail.nz>.2;
        if(a.side!==attack && !wall)continue;
        if(!atNet&&!wall&&(!onPuck||dist>.96||Math.hypot(a.vx,a.vz)>3.6))continue;
        const score=(same?2:0)+(atNet?1.2:0)+(onPuck?.55:0)+(wall&&carrier===a.id?1.35:0)-dist;
        if(score>best){
          best=score;def=d;net=a;zone=wall?'boards':atNet&&!onPuck?'screen':'puck';
        }
      }
    }
    if(!def||!net)return this.pair=undefined;
    const dx=net.x-def.x,dz=net.z-def.z, gap=Math.hypot(dx,dz);
    if(gap<.001)return this.pair=undefined;
    const nx=dx/gap,nz=dz/gap;
    const carry=prev?.inside===def.id&&prev.outside===net.id;
    const age=carry?prev.age+.1:0;
    const massD=def.massKg??90,massA=net.massKg??90;
    // A defender already square to the crease can plant both edges.
    // A skater sliding sideways has to catch an edge before pushing back.
    const edge=(b:SkaterBody)=>clamp(1-Math.abs(b.vz*nx-b.vx*nz)/4.3,0,1);
    const plantedD=edge(def),plantedA=edge(net);
    const leverage=clamp((massD-massA)*.009+(checking(def.id)-checking(net.id))*.005
      +.12*(plantedD-plantedA),-.30,.30);
    // At the glass, a defender with his skates angled up-ice tries to roll
    // along the rail. In the slot the same move is aimed at the passing lane.
    const lane=zone==="boards" && carrier===net.id && Math.abs(net.vz*nx-net.vx*nz)>.6 ?
      net.vz*nx-net.vx*nz:(puck.z-net.z)*nx-(puck.x-net.x)*nz;
    // Reset the edges between efforts. A screener can spin off the weak
    // shoulder when the puck moves across the slot.
    let phase=carry?(prev.phase??prev.age)+.1:0,cycle=carry?(prev.cycle??0):0;
    const stride=1.09+.18*Math.sin(cycle*2.39+massA*.13)+leverage*.32;
    const reset=phase>stride;
    if(reset){phase-=stride;cycle++}
    const side=!carry?Math.sign(lane||1):reset?Math.abs(lane)>.8?Math.sign(lane):-prev.side:prev.side;
    // Edge set, shove, return shove, change edge. The two skaters always see
    // the same pulse. Leverage changes its length and who retains the lane.
    const set=clamp(.19+.035*Math.cos(cycle*2.2)+.04*leverage,.15,.25);
    const release=zone==="boards"?.57:.46;
    const answer=clamp(release-.15+.23*leverage+(zone==="screen"?.055:0)
      +.11*(1-plantedA)+.035*Math.sin(cycle*1.72+massD),.23,.61);
    const lean=clamp((1.19-gap)/.32,0,1);
    const drive=pulse(phase,set,release)*lean*(.9+leverage);
    const counter=pulse(phase-answer,.21,.56)*lean*(.87-leverage);
    const joint:InsideDuel=this.pair={inside:def.id,outside:net.id,zone,nx,nz,age,drive,counter,side,lean,phase,cycle};
    // Soft pad contact before a sustained drive. Dissipate only closing
    // speed, with equal/opposite impulses. Leave high speed hits to checks.
    const closing=(def.vx-net.vx)*nx+(def.vz-net.vz)*nz;
    const crush=clamp((1.02-gap)/.23,0,1)*clamp(closing,0,2.4);
    const impulse=.68*crush/(1/massD+1/massA);
    def.vx-=nx*impulse/massD; def.vz-=nz*impulse/massD;
    net.vx+=nx*impulse/massA; net.vz+=nz*impulse/massA;
    joint.compression=Math.max(crush/2.4,carry?(prev.compression??0)*.46:0);
    // Skates push against the ice. Normal force moves the pair, tangential
    // force walks the forward around a box-out; hard checks are solved separately.
    // Braced edges resist the first shove. Slip at the pads couples
    // tangential speed; a counter frees the outside hip for a lateral cut.
    const slip=(net.vz-def.vz)*nx-(net.vx-def.vx)*nz;
    const engage=lean*clamp(1.05-.7*counter,.22,1);
    const drag=clamp(slip*.17,-.28,.28)*engage;
    // Release the inside edge after the counter. Walk out of the box-out
    // towards the passing lane instead of mirroring the defender's feet.
    const roll=pulse(phase-answer-.16,.19,.51)*lean*(.4+.6*plantedA);
    // A skater has to transfer his weight before the crossover. Expose
    // the same edge load to the pose solver that drives the lateral impulse.
    joint.exitLoad=roll;
    const laneStep=roll*(zone==="screen"?.54:zone==="boards"?.41:.23)*side*(cycle>0?1.38:1);
    const twist=(counter*(zone==="screen"?.64:.44)-drive*.22)*side-drag;
    const braceD=clamp(.5+leverage,.23,.77),braceA=1-braceD;
    const pushD=(.37+.21*plantedD)*drive-.73*counter*(1-braceD*.62);
    const pushA=.73*drive*(1-braceA*.62)-(.36+.22*plantedA)*counter;
    def.vx+=(nx*pushD+nz*twist*.76)*90/massD;
    def.vz+=(nz*pushD-nx*twist*.76)*90/massD;
    net.vx+=(nx*pushA-nz*(twist+laneStep))*90/massA;
    net.vz+=(nz*pushA+nx*(twist+laneStep))*90/massA;
    return joint;
  }
}
