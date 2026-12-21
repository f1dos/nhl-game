import { closestOnPath, GOAL_HALF_WIDTH, POST_RADIUS, PUCK_RADIUS } from "./goalGeometry";
import { RINK, type Dot } from "./rink";

export const PUCK_ICE_Y = 0.018;
export const GRAVITY = 9.81;
export const ICE_DRAG = 0.95;

type Puck = Dot & { y: number; spin?:number };
type Velocity = { vx: number; vz: number; vy?: number; spin?:number };

function glide(puck: Puck, velocity: Velocity, seconds: number, airborne: boolean) {
  if(velocity.spin!==undefined){
    velocity.spin*=Math.exp(-seconds*(airborne?.13:1.55));
    puck.spin=velocity.spin;
  }
  const speed = Math.hypot(velocity.vx, velocity.vz);
  if (!speed || seconds <= 0) return;
  let travel: number, endSpeed: number;
  if (airborne) {
    const t = Math.min(seconds, speed / .04);
    endSpeed = Math.max(0, speed - .04 * t);
    travel = (speed + endSpeed) * t / 2;
  } else {
    // Exact solution of dv/dt = -ICE_DRAG - k*v up to the stopping point.
    const k = .12;
    const stop = Math.log1p(speed * k / ICE_DRAG) / k;
    const t = Math.min(seconds, stop);
    const loss = -(speed + ICE_DRAG / k) * Math.expm1(-k * t);
    endSpeed = seconds >= stop ? 0 : speed - loss;
    travel = (loss - ICE_DRAG * t) / k;
  }
  puck.x += velocity.vx * travel / speed;
  puck.z += velocity.vz * travel / speed;
  velocity.vx *= endSpeed / speed;
  velocity.vz *= endSpeed / speed;
}

export function stepPuck(puck: Puck, velocity: Velocity, dt: number) {
  let remaining = dt;
  while (remaining > 0) {
    const height = Math.max(0, puck.y - PUCK_ICE_Y);
    const vy = velocity.vy ?? 0;
    if (height === 0 && vy <= 0) {
      glide(puck, velocity, remaining, false);
      puck.y = PUCK_ICE_Y;
      velocity.vy = 0;
      return;
    }
    const impactSpeed = Math.sqrt(vy * vy + 2 * GRAVITY * height);
    const impactTime = vy < 0 ? 2 * height / (impactSpeed - vy) : (vy + impactSpeed) / GRAVITY;
    const t = Math.min(impactTime, remaining);
    glide(puck, velocity, t, true);
    if (remaining < impactTime) {
      puck.y = PUCK_ICE_Y + Math.max(0, height + (vy - GRAVITY * t / 2) * t);
      velocity.vy = vy - GRAVITY * t;
      return;
    }
    puck.y = PUCK_ICE_Y;
    // The contact impulse depends on the drop, not the horizontal speed.
    // A flat pass skims, a steep rebound bites into the ice.
    const lift = impactSpeed>1.5 ? impactSpeed * (.29-.1*Math.min(1,impactSpeed/7)) : 0;
    const slip=Math.hypot(velocity.vx,velocity.vz);
    const retain=1-Math.min(.22,.125*(impactSpeed+lift)/Math.max(.001,slip));
    velocity.vy=lift;
    velocity.vx*=retain;
    velocity.vz*=retain;
    if(velocity.spin!==undefined)puck.spin=velocity.spin*=Math.exp(-.053*impactSpeed);
    remaining -= t;
  }
}

/** Bounce on the interior of the rounded rectangle, preserving tangential motion. */
export function bounceAtBoards(puck: Dot, velocity: Velocity, start?: Dot, dt=0,
  impact?:(point:Dot & {t:number})=>void) {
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
    if(impact && start && dt>0)impact({x:puck.x,z:puck.z,t:1-remainder/dt});
    const incidence=normalSpeed/Math.max(.001,Math.hypot(velocity.vx,velocity.vz));
    const compression=normalSpeed/(normalSpeed+9);
    const rebound=.59-.075*incidence-.145*compression;
    const tangent=-nz*velocity.vx+nx*velocity.vz;
    // At the rim of a solid disc the contact speed includes its rotation.
    // Friction can consume slip, but a shallow touch has little normal impulse.
    const spin=velocity.spin??0;
    // A raised puck hits the smoother wall above the kick plate.
    // On a shallow rim the spin survives instead of grabbing the rail.
    const height="y" in puck && typeof puck.y==="number"?puck.y:PUCK_ICE_Y;
    const raised=Math.min(1,Math.max(0,(height-.085)/.17));
    const grip=(.14+.18*incidence)*(1-.39*raised);
    const limit=grip*(1+rebound)*normalSpeed;
    const impulse=Math.max(-limit,Math.min(limit,(spin*PUCK_RADIUS-tangent)/3));
    const slide=tangent+impulse;
    velocity.spin=spin-2*impulse/PUCK_RADIUS;
    velocity.vx=-nz*slide-nx*normalSpeed*rebound;
    velocity.vz= nx*slide-nz*normalSpeed*rebound;
    puck.x+=velocity.vx*remainder; puck.z+=velocity.vz*remainder;
    // A tangent to a curved corner can leave the rink again inside this
    // substep. Keep the rim inside the rail and shed only outward velocity.
    const bx=Math.sign(puck.x)*Math.max(0,Math.abs(puck.x)-RINK.boardsX+radius);
    const bz=Math.sign(puck.z)*Math.max(0,Math.abs(puck.z)-RINK.boardsZ+radius);
    const reach=Math.hypot(bx,bz);
    if(reach>inside){
      const vx=bx/reach,vz=bz/reach;
      puck.x-=vx*(reach-inside);puck.z-=vz*(reach-inside);
      const outward=Math.max(0,velocity.vx*vx+velocity.vz*vz);
      velocity.vx-=vx*outward;velocity.vz-=vz*outward;
    }
  }
  return true;
}

/** Surface normal points into the playing area. The inertia of a solid
 * puck is m r²/2. A tangential impulse changes rim speed by three times
 * the impulse per unit mass. Use the same spin convention as the rail. */
export function surfaceImpulse(v:Velocity,nx:number,nz:number,vx:number,vz:number,e:number,grip:number){
  const x=v.vx-vx,z=v.vz-vz;
  const closing=-(nx*x+nz*z);
  if(closing<=0)return 0;
  const spin=v.spin??0, tangent=nx*z-nz*x;
  const normal=(1+e)*closing;
  const limit=grip*normal;
  const friction=Math.max(-limit,Math.min(limit,-(tangent+spin*PUCK_RADIUS)/3));
  v.vx+=normal*nx-friction*nz;
  v.vz+=normal*nz+friction*nx;
  v.spin=spin+2*friction/PUCK_RADIUS;
  return closing;
}

export function deflectShot(puck:Puck,v:Velocity,center:Dot,motion:Velocity,stick:boolean,roughness:number){
  let nx=puck.x-center.x,nz=puck.z-center.z;
  let length=Math.hypot(nx,nz);
  if(length<.0001){
    nx=motion.vx-v.vx;nz=motion.vz-v.vz;
    length=Math.hypot(nx,nz)||1;
  }
  const into=surfaceImpulse(v,nx/length,nz/length,motion.vx,motion.vz,stick?.38:.21,stick?.24:.42);
  if(!into)return;
  v.vy=Math.min(stick?2.45:1.55,into*(stick?.11:.055)*(.65+.65*roughness));
  puck.spin=v.spin;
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
  const offsetX=x+dx*first,offsetZ=z+dz*first;
  return {t:first, gap:Math.hypot(offsetX,offsetZ), offsetX,offsetZ,
    separating: first===0 && b>1e-6};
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

/** A redirect changes direction, not the available energy. Previously a
 * fixed longitudinal speed divided by a tiny time to the goal line gave
 * short tips a lateral speed greater than the original slapshot. */
export function tipVelocity(incoming:Velocity,dx:number,dz:number,vy:number){
  const distance=Math.hypot(dx,dz);
  const approach=Math.hypot(incoming.vx,incoming.vz);
  const speed=Math.min(21,approach*.86+1.9);
  const rate=speed/Math.max(.001,distance);
  return {vx:dx*rate,vz:dz*rate,vy,time:distance/speed};
}

/** After a carom off a post or a defender, the puck can be entirely
 * behind the goalkeeper. A pad can sweep farther than the catching hand.
 * Test the whole last segment, including a puck coming back across him. */
export function behindKeeper(goalie:Dot,from:Puck,to:Puck){
  const sign=Math.sign(to.x);
  if((from.x-goalie.x)*sign<=0)return false;
  const dx=to.x-from.x,dz=to.z-from.z;
  const t=Math.max(0,Math.min(1,((goalie.x-from.x)*dx+(goalie.z-from.z)*dz)/(dx*dx+dz*dz||1)));
  const y=from.y+(to.y-from.y)*t;
  const reach=.96-.23*Math.max(0,Math.min(1,(y-.18)/.36));
  return Math.hypot(from.x+dx*t-goalie.x,from.z+dz*t-goalie.z)>reach;
}

/** A shot grazing the post first travels through the plane of the
 * pads. Resolve a real contact in that step, before testing the steel.
 * Use the perpendicular distance to the post, not the lateral aim
 * coordinate: a sharp-angle shot can skim the near pipe either way. */
export function guardPost(goalie:Dot, from:Puck, to:Puck, screened=false){
  const end=Math.sign(goalie.x), dx=to.x-from.x, dz=to.z-from.z;
  if(!end || dx*end<=0 || Math.abs(goalie.x)<RINK.goalLine-3)return;
  const x=goalie.x-end*.24, t=(x-from.x)/dx;
  if(t<0 || t>1 || Math.abs(x)>=RINK.goalLine-PUCK_RADIUS-POST_RADIUS)return;
  const z=from.z+t*dz, y=from.y+t*(to.y-from.y);
  const reach=(y<.24?.82:y<.92?.72:.51)*(screened?.83:1);
  if(y>1.28 || Math.abs(goalie.z-z)>reach)return;
  const lineZ=z+(end*RINK.goalLine-x)*dz/dx;
  const miss=Math.abs(Math.abs(lineZ)-GOAL_HALF_WIDTH);
  if(miss*Math.abs(dx)>Math.hypot(dx,dz)*(POST_RADIUS+PUCK_RADIUS))return;
  return {x,z,y};
}

/** The pad is moving with the goalie. A low shot caught near its middle dies
 * close to the crease; the outside roll redirects a firmer puck towards the wing. */
export function goalieContact(goalie:Dot, crossing:Puck, incoming:Velocity) {
  const out=-Math.sign(goalie.x)||1;
  const depth=-out*Math.min(RINK.goalLine-PUCK_RADIUS-.065,Math.abs(goalie.x)-.24);
  const backtrack=Math.abs(incoming.vx)>.1 ? Math.max(0,(crossing.x-depth)/incoming.vx) : 0;
  return {x:depth,z:goalie.z+Math.max(-.83,Math.min(.83,crossing.z-incoming.vz*backtrack-goalie.z)),
    y:Math.max(PUCK_ICE_Y,Math.min(1.38,crossing.y-(incoming.vy??0)*backtrack-GRAVITY*backtrack*backtrack/2))};
}
export function padRebound(goalie:Dot & Velocity, crossing:Puck, incoming:Velocity, control:number) {
  const point=goalieContact(goalie,crossing,incoming);
  const out=-Math.sign(goalie.x)||1;
  // Resolve the impact in the moving goalie's frame. A square chest
  // save deadens the shot. A pad turned toward the corner redirects the
  // normal component but preserves part of the incoming cross-ice speed.
  const offset=point.z-goalie.z;
  const edge=Math.tanh(offset/.56);
  const height=Math.min(1,Math.max(0,(point.y-.31)/.53));
  const x=incoming.vx-goalie.vx,z=incoming.vz-goalie.vz;
  const pace=Math.hypot(x,z);
  const soft=Math.max(.68,Math.min(1.18,1-(control-70)*.006));
  const angle=edge*(.68-.14*height);
  const nx=out*Math.cos(angle),nz=Math.sin(angle);
  const into=Math.max(0,-x*nx-z*nz);
  const slide=(nx*z-nz*x)*(.31-.13*height);
  const kick=into*(.15+.16*Math.abs(edge)-.04*height);
  const vx=(nx*kick-nz*slide)*soft+.31*goalie.vx;
  const vz=(nz*kick+nx*slide)*soft+.46*goalie.vz;
  // A glancing blow can shed almost all its normal velocity. Keep
  // the live rebound in front of the pad and bound energy at the post.
  const forward=Math.max(.32+.022*pace,vx*out);
  const limit=Math.min(11,.49*pace+.46*Math.hypot(goalie.vx,goalie.vz));
  const scale=Math.min(1,limit/Math.max(.001,Math.hypot(forward,vz)));
  const spin=(incoming.spin??0)*.32-slide*.33/PUCK_RADIUS;
  return {
    point,vx:out*forward*scale,vz:vz*scale,
    vy:Math.min(1.25,pace*.05,.085+.62*Math.abs(edge)+Math.abs(incoming.vy??0)*.035)-height*.82,
    spin:Math.max(-125,Math.min(125,spin)),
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
