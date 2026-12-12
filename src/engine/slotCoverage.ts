import {RINK,insideRink,type Dot} from "./rink";
import {clamp} from "./random";
import {ICE_DRAG} from "./puckPhysics";
import type {SkaterBody as Body} from "./spatialMatch";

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
  markPlayer?:string;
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

/** A rolling matchup is kept through a pass and a shot. The line can
 * exchange assignments when a better-placed skater arrives. No random
 * draws or knowledge of the future shot outcome are needed. */
export class SlotCoverage {
  private team=-1;
  private screen?:string;
  private markers=new Map<string,string>();
  private chase:(string|undefined)[]=[];
  pursuing(id:string){return this.chase.includes(id)}
  reset(){
    this.team=-1;this.screen=undefined;this.markers.clear();this.chase.length=0;
  }
  plan(c:SlotRead){
    const {dir:d,puck,attack,mode,spots,side,flight}=c;
    if(this.team!==attack){this.reset();this.team=attack}
    const keeper=c.players.find(b=>b.side!==attack && b.goalie);
    const skaters=c.players.filter(b=>!b.goalie && !c.unavailable(b));
    const attackGroup=skaters.filter(b=>b.side===attack);
    const defence=skaters.filter(b=>b.side!==attack);
    const available=attackGroup.filter(b=>b.id!==c.owner && b.id!==c.receiver && b.id!==c.wallOutlet);
    const forwards=available.filter(b=>!c.isDefender(b.id) && b.x*d>5);
    const liveShot=mode==="shot",spill=mode==="rebound";
    const low=net-puck.x*d<4.8;
    const reserve=new Set<string>();
    const involved=(p:Body)=>p.x*d>15.5 && p.x*d<net-.35 && Math.abs(p.z)<6.4;

    if(spill && flight){
      for(const group of [attackGroup,defence]){
        const team=group[0]?.side;
        if(team===undefined)continue;
        const first=readSpill(group,puck,flight,c.blade,this.chase[team]);
        if(!first)continue;
        this.chase[team]=first.player.id;
        reserve.add(first.player.id);
        spots.set(first.player.id,first.spot);
      }
    }else this.chase.length=0;

    // A skater already moving to the crease should finish the route
    // through a D-to-D pass. Do not recall him every time the puck changes sticks.
    if(!liveShot && !spill && keeper && c.allowScreen && forwards.length &&
      attackGroup.filter(b=>b.x*d>5).length>=2){
      const target=screenRoute(puck,keeper,d,side);
      const screen=best(forwards,b=>distance(lead(b,.2),target)
        -(b.id===this.screen?2.45:0)-(c.isScreen(b.id)?1.05:0));
      if(screen){
        this.screen=screen.id;
        spots.set(screen.id,target);
        // Keep the weak winger outside the box-out. Delay above the dots
        // if already covered; cut to the back post only when there is room.
        for(const other of forwards){
          if(other===screen)continue;
          const lane=spots.get(other.id);
          if(!lane)continue;
          const clash=distance(lane,target)<3.15;
          const backdoor=side*other.z<-.6 && Math.abs(puck.z)>4.4 && puck.x*d>16.5;
          if(!clash && !backdoor)continue;
          const closed=defence.some(b=>d*b.x>19 && Math.abs(b.z+side*3.2)<1.9);
          const z=low && Math.abs(puck.z)<4.4?side*4.4:-side*(closed?4.65:3.64);
          spots.set(other.id,{x:d*(closed?18.7:low?22.1:20.9),z});
        }
      }
    }else if(!spill && !liveShot)this.screen=undefined;

    if((liveShot || spill) && flight){
      const options=forwards.filter(b=>!reserve.has(b.id) && b.id!==flight.shooter);
      const front=best(options,b=>distance(lead(b,.2),{x:d*23,z:0})
        -(b.id===this.screen?1.65:0)-(b.id===flight.tipTarget?12:0));
      if(front){
        const wing=Math.sign(puck.z+flight.vz*.15 || side);
        if(front.id===flight.tipTarget){
          // Present the blade instead of crossing the very pass being tipped.
          spots.set(front.id,lead(front,.08));
        }else spots.set(front.id,spill?{x:d*21.85,z:-wing*2.88}:{x:d*23.37,z:wing*1.1});
        const second=best(options.filter(b=>b!==front),b=>distance(b,{x:d*20,z:-wing*3}));
        if(second)spots.set(second.id,{x:d*(spill?18.6:20.65),z:-wing*(spill?4.85:3.26)});
      }
    }

    // One defender contests the recovery, another takes the next stick.
    // Preserve user matchups, first pressure and the penalty-kill box.
    if(c.markPlayer || !keeper || !liveShot && !spill && defence.length<4)return;
    const availableD=defence.filter(b=>!reserve.has(b.id) && !c.pressers.includes(b.id)
      && b.x*d>12);
    const dangers=attackGroup.filter(a=>a.id!==c.owner && !reserve.has(a.id) && involved(a));
    const next=new Map<string,string>();
    for(let n=0;n<2 && availableD.length && dangers.length;n++){
      const threat=best(dangers,b=>distance(lead(b,.18),{x:d*23,z:0})
        -(b.id===this.screen?1.8:0)-(b.id===c.receiver?2:0)-(b.z*puck.z<0?.65:0))!;
      dangers.splice(dangers.indexOf(threat),1);
      const target=lead(threat,.17);
      if(n && (target.x*d<18.4 || target.z*side>0 || Math.abs(target.z)>5.6))continue;
      const inner=clamp(target.x*d+.8,19.5,net-1.42);
      const depth=Math.abs(target.z)<1.55?Math.min(inner,keeper.x*d-.68):inner;
      const cover={x:d*depth,z:clamp(target.z*.78+puck.z*.029,-3.45,3.45)};
      const guard=best(availableD,b=>distance(lead(b,.2),cover)
        -(b.id===this.markers.get(threat.id)?1.43:0)-(c.isDefender(b.id)?1:0))!;
      if(distance(guard,cover)>7.1)continue;
      availableD.splice(availableD.indexOf(guard),1);
      spots.set(guard.id,cover);
      next.set(threat.id,guard.id);
    }
    this.markers=next;
  }
}
