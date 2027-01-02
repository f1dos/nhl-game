import type {SkaterBody} from "./spatialMatch";
import {insideRink,RINK,type Dot} from "./rink";
import {clamp} from "./random";

// After F1 angles the rush, a 1-3-1 uses the puck-side D as the
// third lane blocker. The weak D takes depth. Sort by skating lane to
// avoid having two players cross each other on a switch of the puck.
export function neutralTrap(spots:Map<string,Dot>, rest:SkaterBody[], defence:SkaterBody[],
                            puck:Dot, d:number, lane:number, rushSpeed:number) {
  if(rest.length!==4 || !defence.length)return;
  const last=defence.reduce((a,b)=>a.x*d+.32*Math.sign(puck.z)*a.z <
    b.x*d+.32*Math.sign(puck.z)*b.z?a:b);
  const line=rest.filter(b=>b!==last).sort((a,b)=>a.z-b.z);
  // Hold a line at the blue stripe as the rush arrives. Matching the carrier
  // with a constant seven-metre gap used to concede an uncontested entry.
  // High speed adds a cushion. A wide chip can still beat the near skater.
  const advance=d*puck.x;
  const approach=clamp((5-advance)/10,0,1);
  const set=approach*approach*(3-2*approach);
  const cushion=clamp(rushSpeed*.21,0,1.9);
  const depth=clamp(advance-(5.3+cushion)*(1-set)-(2.15+.45*cushion)*set,-12,9);
  const slide=clamp(puck.z*.26,-2.35,2.35);
  const half=clamp(lane,4.8,8.5);
  line.forEach((b,i)=>{
    const strong=(i-1)*Math.sign(puck.z);
    const x=depth+.52*strong;
    const base=slide+(i-1)*half;
    const close=set*clamp(1-Math.abs(base-puck.z)/half,0,1);
    const shoulder=clamp(puck.z*.87,-10.65,10.65);
    spots.set(b.id,{x:d*(x+.48*close),z:base+(shoulder-base)*close});
  });
  // Cover behind the three, with the stick shading the crossing pass.
  spots.set(last.id,{x:d*(depth-6.1-.6*set),z:slide*(.44-.28*set)});
}

type Move={player:SkaterBody;goal:Dot;intent:Dot;shift:Dot;priority:number};
const length=Math.hypot;
const laneOffsets=[0,-1.45,1.45,-2.55,2.55];

/** Increase risk in regulation only. Ramp the last shift instead of jolting
 * the whole formation the instant the clock reaches a threshold. */
export function scorePressure(elapsed:number,margin:number){
  if(!margin || elapsed>=3600)return 0;
  const ramp=Math.min(900,480+210*(Math.abs(margin)-1));
  const t=clamp(1-(3600-elapsed)/ramp,0,1);
  return -Math.sign(margin)*t*t*(3-2*t);
}

/** Rotate the weak point through the circle on a deep cycle. The strong
 * point slides inside first. Don't pinch until that cover is actually there.
 * A lead instead pulls both points higher against a quick counter. */
export function rotatePoints(spots:Map<string,Dot>,defenders:SkaterBody[],puck:Dot,d:number,pressure:number){
  if(!pressure || defenders.length!==2 || !defenders.every(b=>spots.has(b.id)))return;
  if(pressure<0){
    for(const b of defenders){
      const high=spots.get(b.id)!;
      high.x+=3.45*pressure*d;
      high.z*=1+.21*pressure;
    }
    return;
  }
  const deep=clamp((d*puck.x-18)/4,0,1)*clamp((Math.abs(puck.z)-2)/3.3,0,1);
  if(!deep)return;
  const strong=Math.sign(puck.z);
  const [cover,cut]=spots.get(defenders[0].id)!.z*strong>0 ? defenders : [defenders[1],defenders[0]];
  const high=spots.get(cover.id)!,low=spots.get(cut.id)!;
  const shift=deep*pressure;
  high.z+=(strong*1.35-high.z)*shift;
  high.x-=d*2.35*shift;
  const protectedLane=clamp((18.4-cover.x*d)/2,0,1)*clamp((5.9-Math.abs(cover.z))/2.5,0,1);
  low.x+=(d*21.35-low.x)*protectedLane*shift;
  low.z+=(-strong*4.7-low.z)*protectedLane*shift;
}

/** Find a passing window either side of the assigned route. Opponents are
 * projected to the expected time of the pass, not just their current spot. */
function passingLane(b:SkaterBody, from:Dot, target:Dot, players:SkaterBody[], last:number){
  const dx=target.x-from.x,dz=target.z-from.z;
  const span=length(dx,dz);
  if(span<3.6 || span>19)return 0;
  let best=Infinity,move=0;
  for(const amount of laneOffsets){
    const x=target.x-dz/span*amount,z=target.z+dx/span*amount;
    if(Math.abs(z)>11.5 || Math.abs(x)>26.9)continue;
    const ax=x-from.x,az=z-from.z;
    let cost=.16*Math.abs(amount)+.22*Math.abs(last-amount);
    // All remaining penalties are non-negative. Preserve tie ordering but
    // skip projection work once the previous passing lane cannot be beaten.
    if(cost>=best)continue;
    const squared=ax*ax+az*az;
    for(const o of players){
      if(o.goalie||o.id===b.id)continue;
      if(o.side===b.side){
        const px=x-o.x-o.vx*.29,pz=z-o.z-o.vz*.29;
        if(Math.abs(px)>=2.9 || Math.abs(pz)>=2.9)continue;
        cost+=Math.max(0,2.9-length(px,pz))*.72;
      }else{
        const t=clamp(((o.x-from.x)*ax+(o.z-from.z)*az)/squared,.08,1);
        const lead=Math.min(.38,t*span/14);
        const px=o.x+lead*o.vx-from.x-t*ax,pz=o.z+lead*o.vz-from.z-t*az;
        if(Math.abs(px)>=1.5 || Math.abs(pz)>=1.5)continue;
        cost+=Math.max(0,1.5-length(px,pz))*(t<.14?.5:1.55);
      }
      if(cost>=best)break;
    }
    if(cost<best){best=cost;move=amount;if(!best)return move}
  }
  return move;
}

/** Pick the forward with the shortest skating route through the middle.
 * Keep the choice across lateral stickhandling. A weak-side trailer stays
 * above the play so a turnover doesn't leave three forwards below the dots. */
export class RushSupport {
  private runner?:string;
  private carrier?:string;
  reset(){this.runner=this.carrier=undefined}
  set(spots:Map<string,Dot>,forwards:SkaterBody[],owner:SkaterBody,puck:Dot,
      dir:number,rivals:SkaterBody[],width:number){
    const adv=puck.x*dir,wing=Math.sign(puck.z);
    const continuing=this.carrier===owner.id;
    if(!wing || Math.abs(puck.z)<(continuing?2.45:3.3) || owner.vx*dir<(continuing?1.8:3.1)
       || adv< -7 || adv>16.5 || forwards.length<2){
      this.reset();return;
    }
    const before=adv<RINK.blueLine;
    const lane=adv>11?-wing*1.52:-wing*.69;
    let runner:SkaterBody|undefined,best=Infinity;
    for(const f of forwards){
      const x=dir*(f.x+.25*f.vx);
      const z=f.z+.25*f.vz;
      const cost=.78*Math.abs(z-lane)+.74*Math.max(0,adv-x)+.32*Math.max(0,x-adv-3.5)
        +.28*Math.max(0,2-f.vx*dir)-(continuing && f.id===this.runner?3.5:0);
      if(cost<best){runner=f;best=cost}
    }
    if(!runner)return;
    this.runner=runner.id;this.carrier=owner.id;
    // Curl short of the blue line until the puck enters. Slip around
    // the inside shoulder of a retreating D instead of crossing his chest.
    const lead=before?Math.min(RINK.blueLine-.76,adv+4.8):Math.min(23.55,adv+7.6);
    const marker=rivals.find(b=>!b.goalie && (b.x-runner.x)*dir>.2 &&
      (b.x-runner.x)*dir<5.4 && b.x*dir<lead+1 && Math.abs(b.z-lane)<1.17);
    const cut=marker ? clamp(marker.z-wing*1.64,-2.8,2.8) : lane;
    spots.set(runner.id,{x:dir*lead,z:cut});
    const trailer=forwards.find(f=>f!==runner);
    if(trailer){
      // Give the puck carrier an actual back-pass, even before entry.
      const drop=before?2.65:2.9;
      const spread=clamp(width-.6,4.3,7.7);
      spots.set(trailer.id,{x:dir*Math.min(16.7,adv-drop),z:-wing*spread});
    }
    return runner.id;
  }
}

/** Solve both teams from one pre-skate snapshot. Priority decides which
 * teammate yields. An opponent is still free to take the body. */
export class SupportRoutes{
  private slip=new Map<string,number>();
  private yields=new Map<string,Dot>();
  reset(){this.slip.clear();this.yields.clear()}
  plan(players:SkaterBody[], spots:Map<string,Dot>, puck:Dot, owner:SkaterBody|undefined,
    receiver:string|undefined, changing:(string|undefined)[], engaged:string[], powerPlay:boolean){
    const moves:Move[]=[];
    for(const b of players){
      if(b.goalie)continue;
      const goal=spots.get(b.id);
      if(!goal)continue;
      const locked=b===owner||b.id===receiver||changing.includes(b.id);
      const screen=engaged.includes(b.id);
      const lane={x:goal.x,z:goal.z};
      const offPuck=owner && owner.side===b.side && !locked && !screen && !powerPlay &&
        Math.hypot(Math.abs(goal.x)-RINK.goalLine,goal.z)>4.1;
      const prev=this.slip.get(b.id)??0;
      const amount=offPuck?passingLane(b,puck,goal,players,prev):0;
      const slip=prev+(amount-prev)*.46;
      this.slip.set(b.id,slip);
      const puckGap=length(goal.x-puck.x,goal.z-puck.z);
      if(offPuck){
        const d=Math.max(1,puckGap);
        lane.x-=slip*(goal.z-puck.z)/d;lane.z+=slip*(goal.x-puck.x)/d;
        // Don't turn the point man into a premature zone entry.
        if(Math.abs(goal.x)<RINK.blueLine)lane.x=clamp(lane.x,-RINK.blueLine+.28,RINK.blueLine-.28);
      }
      const dx=lane.x-b.x,dz=lane.z-b.z;
      const factor=Math.min(3,8.8/Math.max(.01,length(dx,dz)));
      const intent={x:b.vx*.55+dx*factor*.45,z:b.vz*.55+dz*factor*.45};
      const priority=locked ? 0 : screen ? .11 : puckGap<1.45 ? .19 : 1;
      moves.push({player:b,goal:lane,priority,intent,shift:{x:0,z:0}});
    }
    for(let i=0;i<moves.length;i++)for(let j=i+1;j<moves.length;j++){
      const a=moves[i],b=moves[j];
      if(a.player.side!==b.player.side || !(a.priority+b.priority))continue;
      const x=a.player.x-b.player.x,z=a.player.z-b.player.z;
      const vx=a.intent.x-b.intent.x,vz=a.intent.z-b.intent.z;
      const t=clamp(-(x*vx+z*vz)/(.01+vx*vx+vz*vz),0,.69);
      let nx=x+vx*t,nz=z+vz*t;
      const sx=a.goal.x-b.goal.x,sz=a.goal.z-b.goal.z;
      // Most routes stay several metres apart. Test axis bounds before
      // computing the two exact distances for a potential collision.
      if((Math.abs(nx)>2.65 || Math.abs(nz)>2.65) && (Math.abs(sx)>3.1 || Math.abs(sz)>3.1))continue;
      const gap=length(nx,nz),converge=length(sx,sz);
      if(gap>2.65&&converge>3.1)continue;
      const crowded=Math.abs(puck.x)>17 && Math.abs(a.goal.x)>20 && Math.abs(b.goal.x)>20;
      const ideal=crowded?2.66:2.38;
      // Pass shoulder to shoulder on opposing routes. Deterministic side
      // at a dead centre crossing avoids switching edges back and forth.
      if(gap<.24){
        const sign=(z*vx-x*vz)<0?-1:1;
        nx=-vz*sign;nz=vx*sign;
        if(length(nx,nz)<.05){nx=x;nz=z||1}
      }
      const scale=(gap<.24?length(nx,nz):gap)||1;
      const move=Math.max(0,ideal-gap)*(1.26-.47*t);
      const away=Math.max(0,ideal+.55-converge)*.86;
      let fx=nx/scale*move,fz=nz/scale*move;
      const outward=length(x,z)||1;
      fx+=away*x/outward;fz+=away*z/outward;
      const share=a.priority/(a.priority+b.priority);
      a.shift.x+=fx*share;a.shift.z+=fz*share;
      b.shift.x-=fx*(1-share);b.shift.z-=fz*(1-share);
    }
    for(const {player:b,goal,shift,priority} of moves){
      if(!priority){this.yields.delete(b.id);continue}
      const prev=this.yields.get(b.id)??{x:0,z:0};
      const rate=length(shift.x,shift.z)>.1?.77:.43;
      const x=prev.x+(shift.x-prev.x)*rate,z=prev.z+(shift.z-prev.z)*rate;
      const sc=Math.min(1,Math.min(3.25,4.7*priority)/Math.max(.001,length(x,z)));
      this.yields.set(b.id,{x:x*sc,z:z*sc});
      // Aim ahead on a long route so the player avoids the collision
      // before reaching his final station.
      const k=1+Math.min(1.3,length(b.x-goal.x,b.z-goal.z)*.13);
      let tx=goal.x+x*sc*k,tz=goal.z+z*sc*k;
      // Do not fill the same pocket as the puck hunter. Let the closest
      // teammate contest the first touch, then stop above him for the
      // second. A live board pin and a net-front matchup still take priority.
      if(priority===1 && !powerPlay && !engaged.includes(b.id)){
        const d=length(tx-puck.x,tz-puck.z);
        if(d<3.45 && moves.some(m=>m.player.side===b.side && m.priority<.25 &&
            length(m.goal.x-puck.x,m.goal.z-puck.z)<1.9)){
          const retreat=(3.45-d)/Math.max(.25,d);
          tx+=(tx-puck.x)*retreat;tz+=(tz-puck.z)*retreat;
        }
      }
      spots.set(b.id,insideRink(tx,tz,.72));
    }
  }
}
