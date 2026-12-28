import { RINK, type Dot } from "./rink";

// Do not erase the separation impulse at a post. Share any residual
// overlap with the free skater, and project each move back onto the cage.
export function relievePostPressure(bodies:(Dot&{goalie:boolean})[]){
  for(let pass=0;pass<5;pass++){
    let corrected=false;
    for(const a of bodies){
      if(Math.abs(a.x)<24.9 || Math.abs(a.z)>2.35)continue;
      for(const b of bodies){
        if(b===a)continue;
        const dx=b.x-a.x,dz=b.z-a.z;
        const min=a.goalie||b.goalie?1.02:.84;
        const dist2=dx*dx+dz*dz;
        if(dist2>=(min-.001)**2||dist2<1e-10)continue;
        const d=Math.sqrt(dist2),s=(min-d)/d;
        const move=(p:Dot,t:number)=>{
          const free=clearSkaterNet(p,{x:p.x+t*dx,z:p.z+t*dz});
          p.x=free.x;p.z=free.z;
        };
        const share=a.goalie?.18:b.goalie?.82:.5;
        move(a,-share*s);move(b,(1-share)*s);
        corrected=true;
      }
    }
    if(!corrected)break;
  }
}

export const PUCK_RADIUS = 0.0381;
export const POST_RADIUS = 0.0254;
// Rule 2.1 gives the CLEAR opening. Sweeps and rig constraints measure
// from the centre of each pipe, so add its radius exactly once.
export const OPENING_WIDTH = 1.8288;
export const OPENING_HEIGHT = 1.2192;
export const GOAL_HALF_WIDTH = OPENING_WIDTH / 2 + POST_RADIUS;
export const GOAL_HEIGHT = OPENING_HEIGHT + POST_RADIUS;
export const NET_ROOF = GOAL_HEIGHT - .0112;

/** Horizontal clearance between the goal line and the inside face of
 * the netting. Same interpolated hoops as the render mesh, in metres. */
export function netDepth(y:number,z:number){
  const u=Math.min(1,Math.max(0,(y-.073)/(NET_ROOF-.073)));
  const cross=Math.sqrt(Math.max(0,1-(z/GOAL_HALF_WIDTH)**2));
  return .019+cross*(1.105-.563*u+.043*Math.sin(Math.PI*u));
}

/** When a player pulls a puck down off the sloped back of the net, it
 * must land outside the wider foot rail. Starting a sweep already inside
 * that rail misses its first root and lets the next stroke cross the mesh.
 * The ellipse contains every chord of goalOutline; allowance is measured
 * using the minor axis so even the sides have a puck radius of clearance. */
export function groundRecovery(point:Dot):Dot{
  const side=Math.sign(point.x), depth=Math.abs(point.x)-RINK.goalLine;
  if(depth<=PUCK_RADIUS+POST_RADIUS || depth>1.22 || Math.abs(point.z)>1.02)return point;
  const r=Math.hypot(depth/1.12,point.z/GOAL_HALF_WIDTH);
  const expanded=1+(PUCK_RADIUS+POST_RADIUS+.002)/GOAL_HALF_WIDTH;
  if(r>=expanded)return point;
  const k=expanded/r;
  return {x:side*(RINK.goalLine+depth*k),z:point.z*k};
}

// A lob can clear the crossbar, then land on top of the narrowing mesh.
// The low 2D collision rails alone leave that entire surface open.
export function fallingNetContact(start:Dot & {y:number},end:Dot & {y:number}){
  if(end.y>=start.y || start.y<.08 || Math.max(Math.abs(start.x),Math.abs(end.x))<RINK.goalLine)return;
  const side=Math.sign(start.x);
  if(side*start.x<RINK.goalLine || Math.min(side*start.x,side*end.x)>RINK.goalLine+1.18)return;
  const dx=end.x-start.x,dy=end.y-start.y,dz=end.z-start.z;
  const top=GOAL_HEIGHT+.013;
  const gap=(t:number)=>{
    const depth=side*(start.x+dx*t)-RINK.goalLine,y=start.y+dy*t,z=start.z+dz*t;
    return Math.max(y-top,-depth,Math.abs(z)-GOAL_HALF_WIDTH-PUCK_RADIUS,
      depth-netDepth(y,z)-PUCK_RADIUS);
  };
  if(gap(0)<=0)return;
  for(let i=1;i<=8;i++){
    if(gap(i/8)>0)continue;
    let a=(i-1)/8,b=i/8;
    for(let n=0;n<10;n++){
      const m=(a+b)*.5;
      if(gap(m)>0)a=m;else b=m;
    }
    const y=start.y+dy*b,z=start.z+dz*b;
    const roof=y>top-.002;
    // Outward normal of the same inclined mesh used for the goal animation.
    const nz=roof?0:(netDepth(y,z-.005)-netDepth(y,z+.005))/.01;
    const ny=roof?1:(netDepth(y-.005,z)-netDepth(y+.005,z))/.01;
    const nx=roof?0:side;
    const length=Math.hypot(nx,ny,nz);
    return {t:a,x:start.x+dx*a,y:start.y+dy*a,z:start.z+dz*a,nx:nx/length,ny:ny/length,nz:nz/length};
  }
}

export function nylonDeflection(x:number,y:number,offset:number,t:number) {
  const fall=(a:number,b:number,q:number)=>{
    const v=Math.max(0,Math.min(1,(q-a)/(b-a)));return v*v*(3-2*v);
  };
  const free=fall(.04,.40,x)*fall(.095,.33,y)*(1-fall(.91,GOAL_HEIGHT,y));
  const winding=Math.max(0,t-.047-.092*offset);
  return .345*free*Math.exp(-4.8*winding-1.6*offset)*Math.sin(26*winding);
}

/** Retain the crossed-line position, strike the actual angled mesh, follow
 * the first outward stroke, then fall and make a short low bounce. */
export function insideNet(entry:{x:number;y:number;z:number},seconds:number){
  const sign=Math.sign(entry.x)||1;
  const t=Math.max(0,seconds),age=Math.max(0,t-.047);
  const reach=Math.max(PUCK_RADIUS,netDepth(entry.y,entry.z)-PUCK_RADIUS);
  const y=Math.max(0,entry.y-.013);
  const fall=Math.sqrt(2*y/9.81),after=Math.max(0,age-fall);
  const high=.013+Math.max(0,y-4.905*age*age)+Math.max(0,fall*2.35*after-4.905*after*after);
  const z=entry.z*(1-.055*(1-Math.exp(-6*age)));
  const deflection=nylonDeflection(reach+PUCK_RADIUS,entry.y,0,t);
  const pull=Math.min(.18,.42*reach)*(1-Math.exp(-7*age));
  const forward=PUCK_RADIUS+(reach-PUCK_RADIUS)*Math.min(1,t/.047)
    +Math.max(0,deflection)*Math.exp(-14*age)-pull;
  // A contracting wave cannot kick the scoring disc through the mesh.
  const mesh=netDepth(high,z);
  const limit=mesh+nylonDeflection(mesh,high,Math.hypot(high-entry.y,z-entry.z),t);
  const depth=Math.max(PUCK_RADIUS,Math.min(forward,limit-PUCK_RADIUS));
  return {x:sign*(RINK.goalLine+depth),z,y:high};
}

// Horseshoe-shaped lower perimeter, open at the goal line.
export function goalOutline(side: number, depth = 1.12): Dot[] {
  return Array.from({length: 25}, (_, i) => {
    const angle = Math.PI * i / 24;
    return {x: side * (RINK.goalLine + depth * Math.sin(angle)), z: GOAL_HALF_WIDTH * Math.cos(angle)};
  });
}

export function closestOnPath(start: Dot, end: Dot, point: Dot) {
  const dx = end.x-start.x, dz = end.z-start.z;
  const t = Math.max(0, Math.min(1, ((point.x-start.x)*dx+(point.z-start.z)*dz)/(dx*dx+dz*dz || 1)));
  const x = start.x+t*dx, z = start.z+t*dz;
  return {x,z,t,gap:Math.hypot(x-point.x,z-point.z)};
}

const NET_CENTER = RINK.goalLine + .54;
const SKATER_NET_X = 1.14;
const SKATER_NET_Z = GOAL_HALF_WIDTH + .5;

/** The goal mouth is traversable by the puck. The frame and its interior are solid for skaters. */
export function clearSkaterNet(start: Dot, end: Dot): Dot {
  if (Math.max(Math.abs(start.x), Math.abs(end.x)) < NET_CENTER - SKATER_NET_X ||
      (Math.abs(start.z) > SKATER_NET_Z && Math.abs(end.z) > SKATER_NET_Z && start.z*end.z > 0)) return end;
  const side = Math.sign(end.x || start.x) || 1;
  const center = side * NET_CENTER;
  const ax = (start.x-center)/SKATER_NET_X, az = start.z/SKATER_NET_Z;
  const bx = (end.x-center)/SKATER_NET_X, bz = end.z/SKATER_NET_Z;
  const dx = bx-ax, dz = bz-az;
  const length2 = dx*dx + dz*dz;
  const projection = ax*dx + az*dz;
  const outside = ax*ax + az*az - 1;
  if (outside < 0) {
    const distance = Math.hypot(bx, bz);
    if (distance >= 1) return end;
    return distance > 1e-6
      ? { x: center + bx/distance*SKATER_NET_X, z: bz/distance*SKATER_NET_Z }
      : { x: center - side*SKATER_NET_X, z: 0 };
  }
  const det = projection*projection-length2*outside;
  if (!length2 || det < 0 || projection >= 0) return end;
  const t = (-projection-Math.sqrt(det))/length2;
  if (t > 1) return end;
  const nx = ax+t*dx, nz = az+t*dz;
  const radial = (dx*nx+dz*nz)*(1-t);
  return { x: center + (bx-radial*nx+.001*nx)*SKATER_NET_X, z: (bz-radial*nz+.001*nz)*SKATER_NET_Z };
}

export function skaterNetRoute(start: Dot, target: Dot): Dot {
  const safe = clearSkaterNet(start, target);
  if (safe === target) return target;
  const side = Math.sign(start.x || target.x) || 1;
  const lane = Math.sign(Math.abs(start.z) > .28 ? start.z : target.z) || 1;
  // Once abreast of the net, round the second corner. Re-targeting the
  // first corner here strands the skater at his own waypoint.
  if (Math.abs(start.z) >= SKATER_NET_Z+.35) {
    const far=Math.sign(target.x*side-NET_CENTER)||1;
    return {x:side*(NET_CENTER+far*(SKATER_NET_X+.35)),z:lane*(SKATER_NET_Z+.75)};
  }
  return {
    x: start.x*side < NET_CENTER ? side*(NET_CENTER-SKATER_NET_X-.18) : side*(NET_CENTER+SKATER_NET_X+.18),
    z: lane*(SKATER_NET_Z+.55),
  };
}

const ends = [-1,1].map(side => {
  const path = goalOutline(side);
  // A chord drawn directly off a post cuts into the playable mouth
  // before the back of the puck can cross. Follow the post tangent
  // through the throat, then join the curved lower rail.
  const throat=side*(RINK.goalLine+POST_RADIUS+PUCK_RADIUS);
  path.splice(1,0,{x:throat,z:GOAL_HALF_WIDTH});
  path.splice(-1,0,{x:throat,z:-GOAL_HALF_WIDTH});
  const rails = path.map((a,i) => {
    const b = path[i-1];
    if (!b) return undefined;
    const ex = b.x-a.x, ez = b.z-a.z, length = Math.hypot(ex,ez);
    return {ex, ez, nx:-ez/length, nz:ex/length, lengthSquared:length*length};
  });
  return {side, path, rails};
});
// Sweep the puck disc against the two faces and rounded ends of each rail.
export function netContact(start: Dot, end: Dot) {
  const dx=end.x-start.x, dz=end.z-start.z, speed2=dx*dx+dz*dz;
  const radius=PUCK_RADIUS+POST_RADIUS;
  let first: {t:number; nx:number; nz:number} | undefined;
  if (!speed2 || Math.max(Math.abs(start.x),Math.abs(end.x))<RINK.goalLine-radius) return;
  function hit(t:number,nx:number,nz:number) {
    if(t>=0 && t<=1 && dx*nx+dz*nz<0 && (!first || t<first.t)) first={t,nx,nz};
  }
  for (const {side,path,rails} of ends) {
    if (Math.max(side*start.x,side*end.x) < RINK.goalLine-radius) continue;
    for (let i=0;i<path.length;i++) {
      const a=path[i], qx=start.x-a.x,qz=start.z-a.z;
      const dot=qx*dx+qz*dz, det=dot*dot-speed2*(qx*qx+qz*qz-radius*radius);
      if (det>=0) {
        const t=(-dot-Math.sqrt(det))/speed2;
        hit(t,(qx+t*dx)/radius,(qz+t*dz)/radius);
      }
      const rail=rails[i];
      if (!rail) continue;
      const {ex,ez,nx,nz,lengthSquared}=rail, normalSpeed=dx*nx+dz*nz;
      if(Math.abs(normalSpeed)<1e-8) continue;
      const sign=normalSpeed>0?-1:1;
      const t=(sign*radius-qx*nx-qz*nz)/normalSpeed;
      const along=(qx+t*dx)*ex+(qz+t*dz)*ez;
      if(along>=0 && along<=lengthSquared) hit(t,sign*nx,sign*nz);
    }
  }
  return first;
}

// Intersect the moving puck with the horizontal bar in the vertical plane.
// Ignore intersections beyond the uprights, where the mouth is open to air.
export function crossbarContact(start:Dot & {y:number},end:Dot & {y:number},side:number){
  const x=side*RINK.goalLine,dx=end.x-start.x,dy=end.y-start.y;
  const ox=start.x-x,oy=start.y-GOAL_HEIGHT;
  const radius=POST_RADIUS+.0127, a=dx*dx+dy*dy,b=dx*ox+dy*oy;
  const det=b*b-a*(ox*ox+oy*oy-radius*radius);
  if(!a || det<0)return;
  const t=(-b-Math.sqrt(det))/a;
  if(t<0 || t>1 || Math.abs(start.z+t*(end.z-start.z))>GOAL_HALF_WIDTH+PUCK_RADIUS)return;
  return {t,nx:(ox+t*dx)/radius,ny:(oy+t*dy)/radius};
}
