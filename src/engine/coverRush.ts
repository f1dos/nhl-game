import type { SkaterBody } from "./spatialMatch";

export type CoverLane = {
  id:string; guard:boolean; lane:number; second:boolean; rival?:string;
};
export type CoverRush = {
  x:number; z:number; lanes:CoverLane[]; spread:number; push:number;
};

// Pick the skaters once. Re-sorting every tick makes the players switch posts
// mid-stride and gives the wrong forward the second effort on replays.
export function planCover(bodies:readonly SkaterBody[], keeper:SkaterBody,
                          defense:(id:string)=>boolean):CoverRush {
  const x=keeper.x, z=keeper.z;
  const near=bodies.filter(b=>!b.goalie).map(b=>{
    const distance=Math.hypot(b.x-x,b.z-z);
    const closing=((x-b.x)*b.vx+(z-b.z)*b.vz)/Math.max(.1,distance);
    const behind=Math.max(0,(b.x-x)*Math.sign(x));
    return {b,distance,rank:distance+1.35*behind-.24*closing,defense:defense(b.id)};
  });
  const forwards=near.filter(p=>p.b.side!==keeper.side && !p.defense && p.distance<10.5)
    .sort((a,b)=>a.rank-b.rank);
  const guards=near.filter(p=>p.b.side===keeper.side && p.distance<11.5)
    .sort((a,b)=>a.rank-b.rank+3*(Number(b.defense)-Number(a.defense)));
  const lead=forwards[0]?.b??guards[0]?.b;
  // Wider routes for attacks coming from the goal line. A fast forecheck
  // carries the screen a little deeper before the inside edge catches.
  const spread=lead?Math.min(1,Math.abs(lead.z-z)/Math.max(1,Math.hypot(lead.x-x,lead.z-z))):0;
  const push=lead?Math.min(1,Math.max(0,lead.vx*Math.sign(x)/8)):0;
  const side=lead && lead.z+.15*lead.vz<z?-1:1;
  const lanes:CoverLane[]=[];
  for(const [i,lane] of [side,-side].entries()){
    const second=i===1;
    const drive=forwards[i];
    const forward=drive && (!second || (drive.distance<5.6 && (drive.b.z-z)*lane>-.3))?drive.b:undefined;
    // Prefer a defender on the same side of the crease, then a backchecking
    // forward if the defence is caught deep. A lone guard takes the main lane.
    const swap=guards.length>1 && (guards[1].b.z-guards[0].b.z)*lane>1 &&
      guards[1].rank-guards[0].rank<2.8 && guards[1].defense===guards[0].defense;
    const guard=guards.splice(swap?1:0,1)[0]?.b;
    if(guard && (!second || forward || Math.hypot(guard.x-x,guard.z-z)<7))
      lanes.push({id:guard.id,guard:true,lane,second,rival:forward?.id});
    if(forward)lanes.push({id:forward.id,guard:false,lane,second,rival:guard?.id});
  }
  return {x,z,lanes,spread,push};
}

const ease=(t:number)=>{
  t=Math.min(1,Math.max(0,t));
  return t*t*(3-2*t);
};

export function coverRoute(plan:CoverRush,role:CoverLane,t:number){
  const {guard,second,lane}=role;
  // Brake at the edge of the blue paint, establish inside position, then
  // open the outside shoulder and guide the attacker away from the goalie.
  const load=ease((t-(second?.77:.52)-.16*plan.spread)/.62);
  const release=ease((t-(second?1.64:1.88))/.89);
  const depth=guard?.99:role.rival?1.75:1.28;
  const range=depth+(second?.32:0)+.16*load+(guard?.54:1.47)*release
    -.30*plan.spread-.105*plan.push*(1-load);
  const width=(guard?.60:.73)+(second?.54:0)+.22*load+(guard?.66:1.28)*release
    +(guard?.38:.76)*plan.spread;
  return {x:plan.x-Math.sign(plan.x)*range,z:plan.z+lane*width,
          speed:(guard?5.15:second?4.48:5.76)+.86*plan.push};
}

// Use the displayed positions for the reaction. Nobody braces against an
// opponent who hasn't yet arrived. The second post trails the first.
export function coverMotion(role:CoverLane,age:number,gap:number,range:number){
  const weight=ease(age/.31)*(1-ease((age-1.91)/.66));
  const contact=weight*(1-ease((gap-.87)/.48))*ease((age-.15)/.42);
  const scan=weight*(1-ease((range-1.8)/2.3));
  return {guard:role.guard,edge:role.lane,weight,contact,scan};
}
