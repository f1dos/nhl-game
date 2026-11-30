import { closestOnPath, PUCK_RADIUS } from "./goalGeometry";
import { RINK, type Dot } from "./rink";

export const PUCK_ICE_Y = 0.018;
export const GRAVITY = 9.81;
export const ICE_DRAG = 0.95;

type Puck = Dot & { y: number };
type Velocity = { vx: number; vz: number; vy?: number };

export function stepPuck(puck: Puck, velocity: Velocity, dt: number) {
  const airborne = puck.y > PUCK_ICE_Y + 0.002 || (velocity.vy ?? 0) > 0;

  const speed = Math.hypot(velocity.vx, velocity.vz);
  const drag = airborne ? .04 : ICE_DRAG + .12 * speed;
  const movingTime = Math.min(dt, speed / drag);
  const endSpeed = Math.max(0, speed - drag * movingTime);
  const travel = speed ? (speed + endSpeed) / (2 * speed) * movingTime : 0;
  puck.x += velocity.vx * travel;
  puck.z += velocity.vz * travel;
  const scale = speed ? endSpeed / speed : 0;
  velocity.vx *= scale;
  velocity.vz *= scale;
  if (!airborne) {
    puck.y = PUCK_ICE_Y;
    velocity.vy = 0;
    return;
  }
  const vy = velocity.vy ?? 0;
  puck.y += vy * dt - GRAVITY * dt * dt / 2;
  velocity.vy = vy - GRAVITY * dt;
  if (puck.y < PUCK_ICE_Y) {
    puck.y = PUCK_ICE_Y;
    velocity.vy = velocity.vy < -1.5 ? -velocity.vy * 0.22 : 0;
    velocity.vx *= 0.94;
    velocity.vz *= 0.94;
  }
}

/** Bounce on the interior of the rounded rectangle, preserving tangential motion. */
export function bounceAtBoards(puck: Dot, velocity: Velocity, start?: Dot, dt=0) {
  const radius = RINK.cornerRadius;
  const cx = Math.sign(puck.x) * Math.min(Math.abs(puck.x), RINK.boardsX - radius);
  const cz = Math.sign(puck.z) * Math.min(Math.abs(puck.z), RINK.boardsZ - radius);
  const dx = puck.x - cx, dz = puck.z - cz;
  const distance = Math.hypot(dx, dz);
  if (distance <= radius - PUCK_RADIUS) return false;
  let nx = dx / distance, nz = dz / distance, remainder=0;
  if(start && dt>0){
    // Locate first contact on the rounded rail, then use the remaining tick for the rebound.
    const ox=puck.x-start.x, oz=puck.z-start.z;
    let lo=0,hi=1;
    for(let i=0;i<10;i++){
      const t=(lo+hi)*.5,x=start.x+t*ox,z=start.z+t*oz;
      if(Math.hypot(Math.max(0,Math.abs(x)-RINK.boardsX+radius),
          Math.max(0,Math.abs(z)-RINK.boardsZ+radius))>=radius-PUCK_RADIUS)hi=t;else lo=t;
    }
    const x=start.x+hi*ox,z=start.z+hi*oz;
    const rx=Math.sign(x)*Math.max(0,Math.abs(x)-RINK.boardsX+radius);
    const rz=Math.sign(z)*Math.max(0,Math.abs(z)-RINK.boardsZ+radius);
    const r=Math.hypot(rx,rz);
    if(r>.001){nx=rx/r;nz=rz/r;remainder=dt*(1-hi);}
  }
  const normalSpeed = velocity.vx * nx + velocity.vz * nz;
  const inside = radius - PUCK_RADIUS - 0.001;
  puck.x = remainder && start ? start.x+(puck.x-start.x)*(1-remainder/dt)-nx*.001 : cx + nx * inside;
  puck.z = remainder && start ? start.z+(puck.z-start.z)*(1-remainder/dt)-nz*.001 : cz + nz * inside;
  if (normalSpeed > 0) {
    // A grazing rim carries along the wall; square impacts lose more energy in the kick plate.
    const incidence=normalSpeed/Math.max(.001,Math.hypot(velocity.vx,velocity.vz));
    const tangent=.819-.075*incidence;
    const rebound=.50-.09*incidence;
    velocity.vx = (velocity.vx - nx * normalSpeed) * tangent - nx * normalSpeed * rebound;
    velocity.vz = (velocity.vz - nz * normalSpeed) * tangent - nz * normalSpeed * rebound;
    puck.x+=velocity.vx*remainder; puck.z+=velocity.vz*remainder;
  }
  return true;
}

export function bladeContact(start: Dot, end: Dot, oldBlade: Dot, blade: Dot) {
  return closestOnPath(
    { x: start.x - oldBlade.x, z: start.z - oldBlade.z },
    { x: end.x - blade.x, z: end.z - blade.z },
    { x: 0, z: 0 },
  );
}

/** First entry into a moving contact area, including the vertical reach. */
export function sweptTouch(start: Puck, end: Puck, before: Dot, after: Dot, radius: number, height: number) {
  const x=start.x-before.x, z=start.z-before.z;
  const dx=end.x-after.x-x, dz=end.z-after.z-z;
  const a=dx*dx+dz*dz, b=x*dx+z*dz, c=x*x+z*z-radius*radius;
  let first=0, last=1;
  if(a>1e-12){
    const det=b*b-a*c;
    if(det<0) return;
    const root=Math.sqrt(det);
    first=Math.max(0,(-b-root)/a);
    last=Math.min(1,(-b+root)/a);
  }else if(c>0) return;
  const dy=end.y-start.y;
  if(dy>0) last=Math.min(last,(height-start.y)/dy);
  else if(dy<0) first=Math.max(first,(height-start.y)/dy);
  else if(start.y>height) return;
  if(first>last) return;
  return {t:first, gap:Math.hypot(x+dx*first,z+dz*first)};
}

export function receptionContact(start:Puck,end:Puck,oldBody:Dot,body:Dot,oldBlade:Dot,blade:Dot,target:boolean) {
  const skate=sweptTouch(start,end,oldBody,body,.34+PUCK_RADIUS,.77);
  const stick=sweptTouch(start,end,oldBlade,blade,(target ? .54 : .32)+PUCK_RADIUS,.23);
  // The player can draw a low puck from between his feet and his forehand.
  const mid=(a:Dot,b:Dot)=>({x:(a.x+b.x)/2,z:(a.z+b.z)/2});
  const reach=sweptTouch(start,end,mid(oldBody,oldBlade),mid(body,blade),.34,.19);
  let contact=stick && {...stick,bodyHit:false};
  if(reach && (!contact || reach.t<contact.t)) contact={...reach,bodyHit:false};
  if(skate && (!contact || skate.t<contact.t)) contact={...skate,bodyHit:true};
  return contact;
}

/** The pad is moving with the goalie. A low shot caught near its middle dies
 * close to the crease; the outside roll redirects a firmer puck towards the wing. */
export function padRebound(goalie:Dot & Velocity, crossing:Puck, incoming:Velocity, control:number) {
  const out=-Math.sign(goalie.x)||1;
  const depth=goalie.x+out*.24;
  const backtrack=Math.abs(incoming.vx)>.1 ? Math.max(0,(crossing.x-depth)/incoming.vx) : 0;
  const offset=Math.max(-.83,Math.min(.83,crossing.z-incoming.vz*backtrack-goalie.z));
  const side=Math.sign(offset || incoming.vz || goalie.vz || 1);
  const edge=Math.min(1,Math.abs(offset)/.63);
  const pace=Math.hypot(incoming.vx-goalie.vx,incoming.vz-goalie.vz);
  const speed=Math.max(1.5,Math.min(11,pace*(.12+.18*edge)*(1-(control-70)*.006)));
  const angle=side*(.28+edge*.81);
  return {
    point:{x:depth,z:goalie.z+offset,y:Math.max(PUCK_ICE_Y,Math.min(.48,crossing.y-(incoming.vy??0)*backtrack))},
    vx:out*Math.cos(angle)*speed, vz:Math.sin(angle)*speed+goalie.vz*.25,
    vy:Math.min(1.2,.16+.65*edge+Math.abs(incoming.vy??0)*.03),
  };
}

/** Release from a pin follows the local tangent, including in the curved corners. */
export function kickPlateRelease(point:Dot, velocity:Velocity, pressure:Velocity) {
  const dx=point.x-Math.max(-RINK.boardsX+RINK.cornerRadius,Math.min(RINK.boardsX-RINK.cornerRadius,point.x));
  const dz=point.z-Math.max(-RINK.boardsZ+RINK.cornerRadius,Math.min(RINK.boardsZ-RINK.cornerRadius,point.z));
  const length=Math.hypot(dx,dz)||1, nx=dx/length,nz=dz/length;
  const along=(-nz*velocity.vx+nx*velocity.vz)*.65+(-nz*pressure.vx+nx*pressure.vz)*.25;
  const tangential=(Math.sign(along)||1)*Math.max(1.65,Math.min(6.8,Math.abs(along)));
  return {vx:-nz*tangential-.48*nx,vz:nx*tangential-.48*nz,vy:.14};
}
