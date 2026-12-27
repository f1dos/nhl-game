/**
 * Shared rink layout in simulation metres (x along the length, z across).
 * Used by the spatial engine for faceoff dots and stoppage choreography and by
 * the 3D arena for benches, penalty boxes and markings, so both always agree.
 */
export const RINK = {
  /** Half length / half width of the playable surface the engine clamps to. */
  halfLength: 29,
  halfWidth: 12,
  /** Boards (visual) half length / half width. */
  boardsX: 30.5,
  boardsZ: 13.2,
  cornerRadius: 8.5,
  /** Goal line and goalie crease position. */
  goalLine: 26,
  goalieX: 25,
  /** End-zone faceoff dots and blue lines. */
  dotX: 20.5,
  dotZ: 6.7,
  blueLine: 7.62,
} as const;

/** Player benches sit behind the boards on the -z side: home left, away right. */
export const BENCH = {
  centerX: [-8.5, 8.5],
  halfLength: 6.2,
  /** Line on the ice just in front of the bench, used for fist-bump lines. */
  frontZ: -11.4,
  /** Gate where players step on and off the ice. */
  doorZ: -12.4,
  seatZ: -15.40,
  seatY: 0.48,
} as const;

/** Penalty boxes sit across the ice from the benches. */
export const PENALTY_BOX = {
  centerX: [-3.2, 3.2],
  seatZ: 15.40,
  doorZ: 12.4,
} as const;

export type Dot = { x: number; z: number };
export const CENTER_DOT: Dot = { x: 0, z: 0 };

/** Distance to the kick plate and outward direction, including the corner arc. */
export function boardEdge(x: number, z: number) {
  const radius = RINK.cornerRadius;
  const dx = x - Math.sign(x) * Math.min(Math.abs(x), RINK.boardsX - radius);
  const dz = z - Math.sign(z) * Math.min(Math.abs(z), RINK.boardsZ - radius);
  const length = Math.hypot(dx, dz);
  return { distance: radius - length, nx: dx / (length || 1), nz: dz / (length || 1) };
}

export function insideRink(x: number, z: number, margin: number): Dot {
  const radius = RINK.cornerRadius;
  const cx = Math.sign(x) * Math.min(Math.abs(x), RINK.boardsX - radius);
  const cz = Math.sign(z) * Math.min(Math.abs(z), RINK.boardsZ - radius);
  const dx = x - cx, dz = z - cz;
  const distance = Math.hypot(dx, dz);
  const limit = radius - margin;
  if (distance <= limit) return { x, z };
  return { x: cx + dx * limit / distance, z: cz + dz * limit / distance };
}

interface ContactBody extends Dot {
  massKg?: number;
  vx: number;
  vz: number;
  goalie: boolean;
}

// A shoulder clamped to the glass cannot accept the same normal impulse
// as one in open ice. Resolve the residual in the tangent plane of the
// actual boards, including the curved corners. Leave the glide intact.
function wallStop(body:ContactBody,margin:number) {
  const rim=boardEdge(body.x,body.z);
  if(rim.distance>margin+.0005)return;
  const outward=Math.max(0,body.vx*rim.nx+body.vz*rim.nz);
  body.vx-=outward*rim.nx;
  body.vz-=outward*rim.nz;
  return rim;
}

/** Project shoulder and hip contact along its normal. Keep tangential speed
 * so a checker can ride an opponent along the boards. With a previous frame,
 * solve first contact on the swept path too, even if the skaters cross within
 * a single simulation step. */
export function separateSkaters<T extends ContactBody>(bodies: T[], previous?: Dot[], pinned?:Dot,
  onImpact?:(a:T,b:T,closing:number,square:number)=>void) {
  for (let pass = 0; pass < 6; pass++) {
    let moved = false;
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j];
        const dx = b.x - a.x, dz = b.z - a.z;
        const width = a.goalie || b.goalie ? 1.02 : .84;
        let nx = dx, nz = dz;
        if (!pass && previous) {
          const px = previous[j].x - previous[i].x, pz = previous[j].z - previous[i].z;
          const sx = dx - px, sz = dz - pz;
          const travel = sx*sx + sz*sz, approach = -(px*sx + pz*sz);
          const clearance = px*px + pz*pz - width*width;
          if (approach > 0 && travel > .00001 && clearance >= -.0002) {
            const discriminant = approach*approach - travel*clearance;
            if (discriminant >= 0) {
              const time = Math.max(0, (approach - Math.sqrt(discriminant)) / travel);
              if (time >= 0 && time <= 1) {
                nx = px + sx*time;
                nz = pz + sz*time;
              }
            }
          }
        }
        if (nx === dx && nz === dz && dx*dx + dz*dz >= width*width) continue;
        const length = Math.hypot(nx,nz);
        nx = length ? nx/length : 1;
        nz = length ? nz/length : 0;
        const depth = width - dx*nx - dz*nz;
        if (depth < .0001) continue;
        moved = true;
        const massA=(a.massKg??90)*(a.goalie?4.5:1), massB=(b.massKg??90)*(b.goalie?4.5:1);
        const share = massB/(massA+massB);
        const gapA=a===pinned?.47:.68,gapB=b===pinned?.47:.68;
        const ax=a.x,az=a.z,bx=b.x,bz=b.z;
        Object.assign(a, insideRink(ax - nx*depth*share, az - nz*depth*share, gapA));
        // Keep the open-ice impulse independent of round-off in rink
        // coordinates. Only transfer displacement actually blocked by glass.
        const lost=depth*share-(ax-a.x)*nx-(az-a.z)*nz;
        const needed=depth*(1-share)+(lost>.00001?lost:0);
        Object.assign(b, insideRink(bx + nx*needed, bz + nz*needed, gapB));
        const blocked=needed-(b.x-bx)*nx-(b.z-bz)*nz;
        if(blocked>.00001)Object.assign(a,insideRink(a.x-nx*blocked,a.z-nz*blocked,gapA));
        const approach = Math.max(0,(a.vx-b.vx)*nx + (a.vz-b.vz)*nz);
        // Pads compress in the collision. A fast shoulder separates slightly;
        // a slow lean stays in contact while the skaters carry their tangent.
        // A glancing impact carries the players through on their edges.
        // Couple only a fraction of the sliding speed, never reverse it.
        const tangent=(a.vz-b.vz)*nx-(a.vx-b.vx)*nz;
        const square=approach/Math.max(.01,Math.hypot(approach,tangent));
        // The remaining solver passes only clear residual penetration.
        if (!pass && approach > 2.2 && onImpact) onImpact(a,b,approach,square);
        const closing=approach*(1+.075*square*Math.min(1,approach/5));
        const friction=Math.sign(tangent)*Math.min(.33*Math.abs(tangent),(.08+.17*square)*approach);
        const jx=nx*closing-nz*friction,jz=nz*closing+nx*friction;
        a.vx -= jx*share;
        a.vz -= jz*share;
        b.vx += jx*(1-share);
        b.vz += jz*(1-share);
        if(approach>0 && (Math.max(Math.abs(a.x),Math.abs(b.x))>21 ||
           Math.max(Math.abs(a.z),Math.abs(b.z))>4)){
          const rimA=wallStop(a,gapA),rimB=wallStop(b,gapB);
          if(!rimA&&!rimB)continue;
          const inward=(a.vx-b.vx)*nx+(a.vz-b.vz)*nz;
          if(inward<=0)continue;
          const da=rimA?Math.min(0,nx*rimA.nx+nz*rimA.nz):0;
          const db=rimB?Math.max(0,nx*rimB.nx+nz*rimB.nz):0;
          const mobility=(1-da*da)/massA+(1-db*db)/massB;
          if(mobility<1e-6)continue;
          const impulse=inward/mobility;
          a.vx-=impulse*(nx-da*(rimA?.nx??0))/massA;
          a.vz-=impulse*(nz-da*(rimA?.nz??0))/massA;
          b.vx+=impulse*(nx-db*(rimB?.nx??0))/massB;
          b.vz+=impulse*(nz-db*(rimB?.nz??0))/massB;
        }
      }
    }
    if (!moved) break;
  }
}
