import type { SkaterBody } from "./spatialMatch";
import type { InsideDuel } from "./insideBattle";
import { boardEdge, insideRink, type Dot } from "./rink";
import { netContact, PUCK_RADIUS } from "./goalGeometry";
import { clamp } from "./random";
import { bladeSweep, rimImpulse } from "./bladeCarry";

export type SupportStick = {
  id:string; job:"dig"|"close"; target:Dot; blade:Dot; previous:Dot;
  load:number; sweep:number; lane:number;
  brace?:number; rival?:string;
};
export type PuckContest={a:string;b:string;helpers:SupportStick[]};
const gap=(a:Dot,b:Dot)=>Math.hypot(a.x-b.x,a.z-b.z);

// One stick entering the scrum from each side. The second player reads the
// escape route instead of sending four skaters to the same point on the ice.
export function joinContest(pair:InsideDuel,bodies:SkaterBody[],puck:Dot,excluded:Set<string>,
                            defender:(id:string)=>boolean,prior?:PuckContest):PuckContest|undefined{
  if(pair.zone==="screen"||pair.age<.19||pair.lean<.15)return;
  const carrier=bodies.find(b=>b.id===pair.outside);
  const marker=bodies.find(b=>b.id===pair.inside);
  if(!carrier||!marker||Math.min(gap(puck,carrier),gap(puck,marker))>1.49)return;
  const wall=boardEdge(puck.x,puck.z),rail=pair.zone==="boards";
  const nx=rail?wall.nx:pair.nx,nz=rail?wall.nz:pair.nz;
  const prev=prior?.a===pair.outside&&prior.b===pair.inside?prior.helpers:[];
  const helpers:SupportStick[]=[];
  for(const job of ["dig","close"] as const){
    const dig=job==="dig";
    if(!dig&&pair.age<.39)continue;
    const side=dig?carrier.side:marker.side;
    let score=-Infinity,winner:SkaterBody|undefined,lane=0,aim:Dot|undefined;
    for(const b of bodies){
      if(b.side!==side||b.goalie||b===marker||b===carrier||excluded.has(b.id))continue;
      if(Math.abs(b.x)>20&&Math.abs(b.z)<4.2)continue;
      const d=gap(b,puck),old=prev.find(h=>h.id===b.id&&h.job===job);
      if(d>(old?6.4:rail?5.4:3.75)||defender(b.id)&&d>2.65)continue;
      const lateral=(b.z-puck.z)*nx-(b.x-puck.x)*nz;
      const preferred=old?.lane??(Math.sign(lateral)||pair.side);
      for(const sign of [preferred,-preferred]){
        if(helpers.some(h=>h.lane===sign))continue;
        const depth=dig?.20:.72;
        const distance=dig?.91:1.04;
        const t=insideRink(puck.x-sign*nz*distance-depth*nx,puck.z+sign*nx*distance-depth*nz,.61);
        if(netContact(b,t)||netContact(t,puck))continue;
        const room=Math.min(gap(t,carrier),gap(t,marker));
        const merit=-gap(t,b)-Math.max(0,.92-room)*6+(old?1.12:0)+(sign===preferred?.67:0);
        if(merit>score){winner=b;score=merit;lane=sign;aim=t}
      }
    }
    if(!winner||!aim)continue;
    const old=prev.find(h=>h.id===winner.id&&h.job===job);
    helpers.push({id:winner.id,job,target:aim,lane,load:0,sweep:0,
      blade:old?.blade??winner,previous:old?.blade??winner});
  }
  if(helpers.length)return {a:pair.outside,b:pair.inside,helpers};
}

// A second skater may approach from a good lane but lose that lane as the
// primary pair rotate. Test the line from his skates to the disc, then the
// short arc his blade would sweep. Sticks can be checked on the way in.
export function supportLane(b:SkaterBody,others:SkaterBody[],puck:Dot,lane:number){
  const dist=Math.max(.001,gap(b,puck)),nx=(puck.x-b.x)/dist,nz=(puck.z-b.z)/dist;
  let stop=Infinity,dodge=0;
  for(const body of others){
    if(body===b||body.id===b.id)continue;
    const dx=body.x-b.x,dz=body.z-b.z,along=nx*dx+nz*dz;
    if(along<.17||along>Math.min(1.48,dist+.12))continue;
    const side=nx*dz-nz*dx;
    const r=body.goalie?.46:.271;
    if(Math.abs(side)>=r+.073)continue;
    const depth=along-Math.sqrt(Math.max(0,r*r-side*side));
    if(depth>=stop)continue;
    stop=depth;
    dodge=(Math.abs(side)<.018?lane:-Math.sign(side))*clamp((r+.073-Math.abs(side))*.87,0,.225);
  }
  const obstruction=clamp((dist-stop+.04)/.28,0,1)*clamp(Math.abs(dodge)*8,0,1);
  return {nx,nz,dist,obstruction,dodge,stop};
}

// A helper can seal a lane with his hip, but cannot pull a rival or
// push through his own teammate. Apply equal and opposite impulses before
// skating. The ordinary separation and wall constraints still run last.
export function contestPressure(contest:PuckContest,players:SkaterBody[],puck:Dot,age:number) {
  const resolved=new Set<string>();
  for(const h of contest.helpers){
    const support=players.find(b=>b.id===h.id);
    if(!support)continue;
    const {nx,nz,dist,obstruction}=supportLane(support,players,puck,h.lane);
    if(dist>2.3)continue;
    let gap=1.18,other:SkaterBody|undefined;
    for(const b of players){
      if(b.goalie || b.side===support.side || resolved.has(b.id))continue;
      if(b.id!==contest.a && b.id!==contest.b && !contest.helpers.some(g=>g.id===b.id))continue;
      const x=b.x-support.x,z=b.z-support.z;
      const d=Math.hypot(x,z);
      if(d<gap && d>.01 && x*nx+z*nz>-.12){gap=d;other=b}
    }
    if(!other)continue;
    const x=(other.x-support.x)/gap,z=(other.z-support.z)/gap;
    const along=(support.vx-other.vx)*x+(support.vz-other.vz)*z;
    const set=clamp((1.12-gap)/.25,0,1)*clamp(1+along*.48,0,1);
    // When the reaching lane is closed, step around the blocking skate.
    // Aim for the free side, never accelerate the blade through the leg.
    const side=Math.sign(nx*z-nz*x)||h.lane;
    const open=clamp(obstruction*1.6,0,1)*clamp((1.53-gap)/.5,0,1);
    if(open>0)h.target=insideRink(h.target.x+nz*side*open*.48,h.target.z-nx*side*open*.48,.6);
    if(set<=0)continue;
    const plant=Math.sin((age+(h.job==="dig"?.21:.03))*Math.PI/.79)**2;
    const brace=h.brace=set*(.36+.44*plant+.2*open);
    h.rival=other.id;
    resolved.add(support.id);resolved.add(other.id);
    const a=1/(support.massKg??90),b=1/(other.massKg??90);
    const load=brace*(.35+.24*clamp(along,0,1.8))/(a+b);
    const sliding=(support.vz-other.vz)*x-(support.vx-other.vx)*z;
    const grip=clamp(sliding*.25/(a+b),-.29*load,.29*load);
    const jx=x*load-z*grip,jz=z*load+x*grip;
    support.vx-=jx*a;support.vz-=jz*a;
    other.vx+=jx*b;other.vz+=jz*b;
  }
}

// Run after the skate and pad solvers. A swipe can touch only a reachable
// rim. The same two points drive the on-screen glove and the contact test.
export function reachIn(contest:PuckContest,bodies:SkaterBody[],puck:Dot,age:number){
  // Each helper has a recovery phase. If the first stick is already
  // cutting across the puck, the other player closes the escape lane.
  let occupied=0;
  for(const h of contest.helpers){
    const b=bodies.find(s=>s.id===h.id)!;
    const {dist:d,nx,nz,obstruction,dodge,stop}=supportLane(b,bodies,puck,h.lane);
    const dig=h.job==="dig";
    const phase=(age+(dig?.08:.36))%(dig?.64:.81);
    h.load=clamp((2.16-d)/.96,0,1);
    const access=(1-obstruction)*(1-occupied)*(1-.68*(h.brace??0));
    h.sweep=Math.sin(Math.PI*clamp(phase/.37,0,1))**2*h.load*access;
    occupied=Math.max(occupied,clamp((h.sweep-.24)/.54,0,1)*clamp((1.36-d)/.23,0,1));
    const retreat=(1-access)*.165;
    const reach=Math.max(.13,Math.min(d-.21+.255*h.sweep-retreat,
      (dig?1.19:1.12)*(.86+.14*h.sweep)-retreat,obstruction>.05?stop+.035:Infinity));
    const offset=h.lane*(.08-.115*h.sweep+.1*retreat)+dodge*obstruction;
    const t=insideRink(b.x+nx*reach-nz*offset,b.z+nz*reach+nx*offset,.04);
    if(h.previous===b)h.previous=t;
    const step=Math.min(1,.54/Math.max(.001,gap(t,h.previous)));
    h.blade={x:h.previous.x+(t.x-h.previous.x)*step,z:h.previous.z+(t.z-h.previous.z)*step};
  }
}

export function pryRim(h:SupportStick,b:SkaterBody,puck:Dot,from:Dot,velocity:{vx:number;vz:number;spin:number},dt:number){
  const d=gap(b,puck);
  if(d<.38||d>1.23||h.sweep<.43||gap(h.blade,puck)>.145||netContact(b,puck))return;
  const nx=(puck.x-b.x)/d,nz=(puck.z-b.z)/d;
  const x=h.blade.x-h.previous.x,z=h.blade.z-h.previous.z;
  const hit=bladeSweep(from.x-h.previous.x,from.z-h.previous.z,puck.x-from.x-x,puck.z-from.z-z,nx,nz);
  if(!hit||gap(h.blade,puck)>PUCK_RADIUS+.1)return;
  const v={...velocity};
  if(rimImpulse(v,{vx:x/dt,vz:z/dt},hit.nx,hit.nz)&&Math.hypot(v.vx-velocity.vx,v.vz-velocity.vz)>.85)return v;
}