import {RINK,insideRink,type Dot} from "./rink";
import {clamp} from "./random";
import {ICE_DRAG} from "./puckPhysics";
import {leaveShootingLane,lowShoulder,padLane,weakSideCut} from "./netFront";
import type {SkaterBody as Body} from "./spatialMatch";

export interface NetFrontRead {
  phase:"screen"|"shot"|"rebound";
  finisher?:string;
  marker?:string;
  farPost?:string;
}

export type SlotRead={
  mode:"carry"|"pass"|"shot"|"rebound";
  attack:number;
  dir:number;
  puck:Dot;
  players:Body[];
  spots:Map<string,Dot>;
  owner?:string;
  wallOutlet?:string;
  receiver?:string;
  flight?:{vx:number;vz:number;shooter:string;tipTarget?:string};
  side:number;
  pressers:string[];
  allowScreen:boolean;
  manual?:ReadonlyMap<string,{x:number;y:number}>;
  rushWing?:number;
  runner?:string;
  returnRunner?:string;
  markPlayer?:string;
  powerPlay?:{net?:string;seam?:string;style?:string;holdWidth?:boolean};
  retrievers?:(string|undefined)[];
  isDefender:(id:string)=>boolean;
  isScreen:(id:string)=>boolean;
  unavailable:(b:Body)=>boolean;
  blade:(b:Body)=>Dot;
};

const net=RINK.goalLine;
const distance=(a:Dot,b:Dot)=>Math.hypot(a.x-b.x,a.z-b.z);
const lead=(a:Body,t:number)=>({x:a.x+a.vx*t,z:a.z+a.vz*t});
function best(players:Body[],cost:(p:Body)=>number){
  let selected:Body|undefined,low=Infinity;
  for(const p of players){
    const value=cost(p);
    if(value<low || value===low && selected && p.id<selected.id){low=value;selected=p}
  }
  return selected;
}

/** Calculate the actual line from the release to the mask. A forward moves
 * off that line at the goal line, opening a cutback instead of skating
 * into his own carrier. The weak post is available on a low cycle. */
export function screenRoute(puck:Dot,keeper:Dot,d:number,side:number):Dot{
  const deep=net-puck.x*d;
  const depth=clamp(net-keeper.x*d+1.23,2.77,3.8);
  const fraction=clamp((depth-net+keeper.x*d)/Math.max(.5,(keeper.x-puck.x)*d),0,1);
  const sight=clamp(keeper.z+(puck.z-keeper.z)*fraction,-2.36,2.36);
  const release=clamp((4.28-deep)/2.5,0,1);
  const cutback=clamp((5.15-deep)/2.15,0,1)*clamp((5.15-Math.abs(puck.z))/1.86,0,1);
  const x=net-depth-.3*release;
  const z=(sight-.10*side)*(1-release)-side*1.83*release;
  return {x:d*(x+(net-5.3-x)*cutback),z:z+(-side*3.1-z)*cutback};
}

/** A receiver at the top of the zone can take one stride while a
 * teammate gets inside. Check closing opponents before taking that
 * extra beat. An open rush or a late point shot needs no such delay. */
export function timeScreen(b:Body,players:Body[],d:number){
  const x=b.x*d;
  if(x<RINK.blueLine || x>17.8)return 0;
  let ahead=false,arriving=false;
  for(const p of players){
    if(b===p || p.goalie)continue;
    if(p.side===b.side){
      if(p.x*d>21 && Math.abs(p.z)<3.1)return 0;
      if(p.x*d>x-.55 && p.vx*d>2.65 && Math.abs(p.z+p.vz*.38)<5.3)arriving=true;
    }else{
      if(p.x*d>x+.7 && Math.abs(p.z)<5.8)ahead=true;
      if(distance(p,b)<2.9 || distance(lead(p,.34),lead(b,.34))<2.1)return 0;
    }
  }
  return ahead && arriving ? clamp((19-x)*.044,.24,.43):0;
}

/** A low shot takes time to reach the blade. Lead the forward only
 * through the stride he can finish before planting to make the touch. */
export function deflectionLane(origin:Dot,tipper:Body,blade:Dot){
  const travel=distance(origin,blade)/20;
  const glide=Math.min(.235,travel*.77,Math.hypot(tipper.vx,tipper.vz)/25);
  return {x:blade.x+tipper.vx*glide,z:blade.z+tipper.vz*glide};
}

/** Commit one pursuer per team to a rebound. Read current momentum
 * and the blade rather than assigning whoever was closest to the net.
 * The simulation still decides who actually touches the puck first. */
export function readSpill(players:Body[],puck:Dot,flight:{vx:number;vz:number},
  blade:(p:Body)=>Dot,prior?:string){
  const speed=Math.hypot(flight.vx,flight.vz);
  let cost=Infinity,winner:Body|undefined,aim:Dot|undefined;
  for(const b of players){
    const stick=blade(b);
    for(let i=1;i<=6;i++){
      const t=i*.10,glide=Math.min(t,.31);
      const travel=t*clamp(1-.5*t*(ICE_DRAG/Math.max(.1,speed)+.12),0,1);
      const x=puck.x+flight.vx*travel,z=puck.z+flight.vz*travel;
      const gap=Math.hypot(x-stick.x-b.vx*glide,z-stick.z-b.vz*glide);
      const reach=.45+5.25*t*t;
      if(gap>reach && i<6)continue;
      const score=t+.135*Math.max(0,gap-reach)+.022*gap-(prior===b.id?.092:0);
      if(score<cost || score===cost && winner && b.id<winner.id){
        winner=b;cost=score;
        aim=insideRink(x-(stick.x-b.x),z-(stick.z-b.z),.68);
      }
      break;
    }
  }
  return winner && aim ? {player:winner,spot:aim}:undefined;
}

// The first forward occupies a post, the third arrives late above the
// dots. Stop outside a closing stick instead of following the first man
// to the same point. Only an unassigned support forward can take this route.
export function lateSupport(puck:Dot, post:Dot, d:number, defenders:readonly Body[]) {
  if (Math.abs(puck.z)<2.9 || puck.x*d<16.6 || post.x*d<21) return;
  const side=Math.sign(puck.z);
  const x=clamp(puck.x*d-2.6,17.8,20.2);
  const inside={x:d*x,z:-side*1.35};
  const cover=defenders.some(b=>distance(lead(b,.32),inside)<2.15);
  if (!cover) return inside;
  const high={x:d*(x-1.6),z:side*2.15};
  return defenders.some(b=>distance(lead(b,.32),high)<1.9) ? undefined : high;
}

/** A rolling matchup is kept through a pass and a shot. The line can
 * exchange assignments when a better-placed skater arrives. No random
 * draws or knowledge of the future shot outcome are needed. */
export class SlotCoverage {
  private team=-1;
  private screen?:string;
  private markers=new Map<string,string>();
  private chase:(string|undefined)[]=[];
  pursuing(id:string){return this.chase.includes(id)}
  onAttack(side:number){return this.team===side}
  screening(side:number){return this.team===side?this.screen:undefined}
  reset(){
    this.team=-1;this.screen=undefined;this.markers.clear();this.chase.length=0;
  }
  plan(c:SlotRead):NetFrontRead|undefined{
    const {dir:d,puck,attack,mode,spots,side,flight}=c;
    if(this.team!==attack){this.reset();this.team=attack}
    const keeper=c.players.find(b=>b.side!==attack && b.goalie);
    const skaters=c.players.filter(b=>!b.goalie && !c.unavailable(b));
    const attackGroup=skaters.filter(b=>b.side===attack);
    const defence=skaters.filter(b=>b.side!==attack);
    const available=attackGroup.filter(b=>b.id!==c.owner && b.id!==c.receiver && b.id!==c.wallOutlet);
    const forwards=available.filter(b=>!c.isDefender(b.id) && b.x*d>5);
    const liveShot=mode==="shot",spill=mode==="rebound";
    const power=c.powerPlay;
    const reserve=new Set<string>();
    const involved=(p:Body)=>p.x*d>15.5 && p.x*d<net-.35 && Math.abs(p.z)<6.4;

    if(spill && flight){
      // The race planner has already picked one skater per side from
      // the live trajectory. Don't send another pair after a pad save.
      for(const group of [attackGroup,defence]){
        const team=group[0]?.side;
        if(team===undefined)continue;
        const racer=group.find(b=>b.id===c.retrievers?.[team]);
        if(racer){
          this.chase[team]=racer.id;
          reserve.add(racer.id);
          continue;
        }
        const first=readSpill(group,puck,flight,c.blade,this.chase[team]);
        if(!first)continue;
        this.chase[team]=first.player.id;
        reserve.add(first.player.id);
        spots.set(first.player.id,first.spot);
      }
    }else this.chase.length=0;

    // A skater already moving to the crease should finish the route
    // through a D-to-D pass. Do not recall him every time the puck changes sticks.
    let finisher:Body|undefined;
    if(!liveShot && !spill && keeper && c.allowScreen && forwards.length &&
      attackGroup.filter(b=>b.x*d>5).length>=2){
      const owner=attackGroup.find(b=>b.id===c.owner);
      const target=c.rushWing && mode==="carry" && !power
        ? {x:d*(net-2.55),z:-c.rushWing*2.15}
        : leaveShootingLane(screenRoute(puck,keeper,d,side),owner,d,side);
      // A deliberately high/wide player is not available to screen. A
      // station at the paint explicitly nominates the net-front forward.
      const pinned=c.manual;
      const eligible=(b:Body)=>!pinned?.has(b.id);
      const netPlayer=pinned?.size && best(available.filter(b=>{
        const station=pinned.get(b.id);
        return station && station.x>=74 && Math.abs(station.y-50)<=14;
      }),b=>distance(lead(b,.2),target));
      const driving=c.runner && forwards.find(b=>b.id===c.runner && eligible(b));
      const screen=netPlayer || driving || (power ? available.find(b=>b.id===power.net && eligible(b)) : best(forwards.filter(eligible),b=>distance(lead(b,.2),target)
        -(b.id===this.screen?2.45:0)-(c.isScreen(b.id)?1.05:0)));
      if(screen){
        finisher=screen;
        this.screen=screen.id;
        // The middle drive is already aimed at the open shoulder.
        // Do not call him back into a stationary screen at the blue line.
        if(driving!==screen)spots.set(screen.id,target);
        // Follow a pass to the wing with an inside cut. If the screen
        // is already at the far post, trail it at the hash marks. Respect
        // hand-placed stations, the PP unit, and dedicated rush routes.
        const giveGo=c.returnRunner && !power && Math.abs(puck.z)>3.6 &&
          forwards.find(b=>b.id===c.returnRunner && b!==screen && eligible(b) &&
            b.x*d>11 && b.x*d<22.8 && Math.abs(b.z)<7.5);
        if(giveGo){
          const cross={x:d*22.05,z:-side*2.35};
          const occupied=distance(cross,target)<3 || defence.some(b=>distance(lead(b,.35),cross)<1.9);
          spots.set(giveGo.id,occupied?{x:d*19.25,z:-side*1.65}:cross);
        }
        // Keep the weak winger outside the box-out. Delay above the dots
        // if already covered; cut to the back post only when there is room.
        const seam=power ? available.find(b=>b.id===power.seam) :
          best(forwards.filter(b=>b!==screen && side*b.z<-.6),b=>distance(lead(b,.25),{x:d*21.2,z:-side*4}));
        const trail=c.rushWing && mode==="carry" && !power && !giveGo
          ? lateSupport(puck, target, d, defence) : undefined;
        const support=trail && best(forwards.filter(b=>b!==screen && eligible(b) &&
          b.x*d<21.3 && b.x*d>9),b=>distance(lead(b,.3),trail));
        for(const other of power ? available : forwards){
          if(other===screen || other===giveGo || !eligible(other))continue;
          if(trail && other===support){spots.set(other.id,trail);continue}
          if(driving===screen)continue;
          const lane=spots.get(other.id);
          if(!lane)continue;
          const clash=distance(lane,target)<3.15;
          if(!clash && (other!==seam || power?.holdWidth))continue;
          if(c.rushWing && !power){
            if(clash || other===seam)spots.set(other.id,{x:d*19.7,z:c.rushWing*3.85});
          }else spots.set(other.id,weakSideCut(lane,target,puck,d,side,defence,clash,power?.style==="possession"));
        }
      }else this.screen=undefined;
    }else if(!spill && !liveShot)this.screen=undefined;

    if((liveShot || spill) && flight){
      if(spill)finisher=attackGroup.find(b=>b.id===this.chase[attack]);
      const options=forwards.filter(b=>!reserve.has(b.id) && b.id!==flight.shooter);
      const front=best(options,b=>distance(lead(b,.2),{x:d*23,z:0})
        -(b.id===this.screen?1.65:0)-(b.id===flight.tipTarget?12:0));
      if(front){
        if(!spill)finisher=front;
        const wing=Math.sign(puck.z+flight.vz*.15 || side);
        if(front.id===flight.tipTarget){
          // Present the blade instead of crossing the very pass being tipped.
          spots.set(front.id,lead(front,.08));
        }else spots.set(front.id,spill?{x:d*21.85,z:-wing*2.88}:{x:d*23.37,z:wing*1.1});
        const second=best(options.filter(b=>b!==front),b=>distance(b,{x:d*20,z:-wing*3}));
        if(second)spots.set(second.id,{x:d*(spill?18.6:20.65),z:-wing*(spill?4.85:3.26)});
      }
    }

    if(!keeper)return;
    // On a rush the centre who wins the inside lane becomes the
    // screener, even before a wide forward can get to his station.
    if(!finisher && !spill)
      finisher=best(available.filter(b=>involved(b) && b.id!==flight?.shooter),
        b=>distance(lead(b,.16),{x:d*23,z:0}));
    if(finisher && (finisher.x*d<17 || Math.abs(finisher.z)>7.1 ||
        spill && distance(finisher,puck)>6.4))finisher=undefined;
    const read:NetFrontRead={phase:spill?"rebound":liveShot?"shot":"screen",finisher:finisher?.id};
    // A user matchup takes precedence. A three-man kill keeps its high
    // man above the dots unless the puck has actually come off the pads.
    if(c.markPlayer || !liveShot && !spill && !power && defence.length<4)
      return finisher?read:undefined;
    const availableD=defence.filter(b=>!reserve.has(b.id) && !c.pressers.includes(b.id)
      && b.x*d>12);
    const dangers=attackGroup.filter(a=>a.id!==c.owner && !reserve.has(a.id) && involved(a) &&
      a.x*d>(power && !spill?18.8:16));
    const next=new Map<string,string>();
    const limit=power && defence.length<=3 && !spill?1:2;
    const racer=defence.find(b=>b.id===this.chase[b.side]);
    if(spill && racer && finisher && distance(racer,finisher)<5)read.marker=racer.id;
    for(let n=0;n<limit && availableD.length && dangers.length;n++){
      // Take the greatest danger first. If a second cut is coming,
      // don't spend the spare defender on a high or strong-side stick.
      const cuts=n?dangers.filter(b=>b.x*d>17.5 && b.z*side<-.4 && Math.abs(b.z)<6.25):dangers;
      const threat=best(cuts,b=>distance(lead(b,.18),{x:d*23,z:0})
        -(b===finisher?2.45:0)-(b.id===c.receiver?2:0)-(b.z*puck.z<0?.65:0));
      if(!threat)break;
      dangers.splice(dangers.indexOf(threat),1);
      const cover=lowShoulder(threat,keeper,puck,d,side,threat.id===c.receiver);
      const guard=best(availableD,b=>distance(lead(b,.2),cover)
        -(b.id===this.markers.get(threat.id)?1.65:0)-(c.isDefender(b.id)?1.16:0))!;
      if(distance(guard,cover)>(power?8.6:7.1))continue;
      availableD.splice(availableD.indexOf(guard),1);
      spots.set(guard.id,cover);
      next.set(threat.id,guard.id);
      if(threat===finisher && distance(threat,guard)<4.4)read.marker=guard.id;
      else if(guard.x*d>18 && threat.z*side<-.55)read.farPost=guard.id;
    }
    if(liveShot && flight && flight.vx*d>0 && availableD.length){
      const lane=padLane(puck,flight,keeper,d);
      const cover=best(availableD,b=>distance(lead(b,.16),lane)-(c.isDefender(b.id)?.88:0));
      if(cover && distance(cover,lane)<5.4 &&
          ![...next.values()].some(id=>distance(spots.get(id)!,lane)<1.86))
        spots.set(cover.id,lane);
    }
    // On a low cycle the back defender has to start sliding before a
    // weak-side winger is actually at the post. Stay out of a teammate's
    // box-out and never abandon the last high penalty killer.
    if(limit===2 && !read.farPost && availableD.length && next.size<2 && Math.abs(puck.z)>4.4 &&
        d*puck.x>17 && !liveShot && attackGroup.some(b=>b.id!==c.owner && b!==finisher &&
          b.x*d>16 && b.z*side< -2 && Math.abs(b.z)<8.6 && !reserve.has(b.id))){
      const hold={x:d*22.2,z:-side*2.7};
      const low=best(availableD.filter(b=>c.isDefender(b.id) && b.x*d>17),
        b=>distance(lead(b,.2),hold));
      if(low && distance(low,hold)<6.6){
        spots.set(low.id,hold);
        read.farPost=low.id;
      }
    }
    this.markers=next;
    return read.finisher || read.farPost ? read:undefined;
  }
}
