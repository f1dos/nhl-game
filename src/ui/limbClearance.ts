import type { Vector3 } from 'three';

type Point=Pick<Vector3,'x'|'y'|'z'>;
const unit=(t:number)=>Math.min(1,Math.max(0,t));

// Shortest vector from segment AB to CD. The second skeleton can be
// translated independently. A zero-length segment represents a joint.
export function segmentGap(a:Point,b:Point,c:Point,d:Point,
  gap:Point,offsetX=0,offsetZ=0){
  const ux=b.x-a.x,uy=b.y-a.y,uz=b.z-a.z;
  const vx=d.x-c.x,vy=d.y-c.y,vz=d.z-c.z;
  const x=c.x+offsetX-a.x,y=c.y-a.y,z=c.z+offsetZ-a.z;
  const aa=ux*ux+uy*uy+uz*uz, bb=vx*vx+vy*vy+vz*vz;
  const ab=ux*vx+uy*vy+uz*vz,p=ux*x+uy*y+uz*z,q=vx*x+vy*y+vz*z;
  const det=aa*bb-ab*ab;
  let s=det>1e-10?unit((p*bb-q*ab)/det):0;
  let t=bb>1e-9?(s*ab-q)/bb:0;
  if(t<=0||t>=1){
    t=unit(t);
    s=aa>1e-9?unit((p+t*ab)/aa):0;
  }
  gap.x=x+t*vx-s*ux;
  gap.y=y+t*vy-s*uy;
  gap.z=z+t*vz-s*uz;
  return gap.x*gap.x+gap.y*gap.y+gap.z*gap.z;
}