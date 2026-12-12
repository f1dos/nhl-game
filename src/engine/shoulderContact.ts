import {clamp} from './random';
import {boardEdge, type Dot} from './rink';
import type {SkaterBody} from './spatialMatch';

type Motion = Pick<SkaterBody,'vx'|'vz'|'massKg'>;

export interface ShoulderMeet {
  nx:number; nz:number;
  closing:number; square:number;
  /** How much speed the checker actually brings into the normal. */
  drive:number;
  /** A stationary carrier or one facing the check can set both edges. */
  brace:number;
}

/** Measure the approach before the general separation solver absorbs it.
 * Use the normal where the shoulders meet, not the initial centre line.
 * A fast pass across a defender's face can have a large apparent approach
 * at the start of the tick and almost no pad compression at contact. */
export function shoulderMeet(a:SkaterBody,b:SkaterBody,oldA:Dot,oldB:Dot):ShoulderMeet|undefined{
  const x=b.x-a.x,z=b.z-a.z,px=oldB.x-oldA.x,pz=oldB.z-oldA.z;
  const dx=x-px,dz=z-pz;
  const t2=dx*dx+dz*dz;
  const past=-(px*dx+pz*dz);
  // .84 m between hips at full compression, with up to 5 cm reach per pad.
  const radius=.94;
  const initial=px*px+pz*pz-radius*radius;
  const disc=past*past-t2*initial;
  if(initial>0 && (past<=0 || disc<0 || t2<1e-10))return;
  const t=initial<=0?0:(past-Math.sqrt(disc))/t2;
  if(t>1)return;
  const cx=px+t*dx,cz=pz+t*dz,r=Math.hypot(cx,cz);
  if(r<.001)return;
  const nx=cx/r,nz=cz/r;
  const forward=a.vx*nx+a.vz*nz;
  const comingBack=b.vx*nx+b.vz*nz;
  const closing=forward-comingBack;
  if(closing<-.12)return;
  const side=(a.vz-b.vz)*nx-(a.vx-b.vx)*nz;
  const square=Math.max(0,closing)/Math.max(.01,Math.hypot(closing,side));
  const cross=Math.abs(b.vz*nx-b.vx*nz);
  const brace=clamp(1-cross*.155-Math.max(0,comingBack)*.11,0,1);
  return {nx,nz,closing:Math.max(0,closing),square,drive:Math.max(0,forward),brace};
}

/** The boards must be directly behind the recipient. Carrying the puck
 * parallel to the rail or cutting away from it is not a pin. */
export function pinnedAtWall(b:Dot,hit:ShoulderMeet){
  const wall=boardEdge(b.x,b.z);
  return wall.distance<=1.12 && wall.nx*hit.nx+wall.nz*hit.nz>.42;
}

export function hitResponse(a:Motion,b:Motion,hit:ShoulderMeet,skill:number){
  const {closing,square,drive,brace}=hit;
  const ma=a.massKg??90,mb=b.massKg??90;
  // Normal impulse / receiver mass. Cap close to full extension: a player
  // cannot deliver extra power just by being skated into.
  const delta=ma/(ma+mb)*closing;
  const set=clamp(drive/4.7,0,1);
  const leverage=clamp(1+.003*skill,.91,1.09);
  const force=delta*(.46+.54*square)*(.61+.39*set)*(.99-.16*brace)*leverage;
  const load=clamp(.24+.222*force,.26,1.3);
  const hardHit=load>.83 && drive>2.65 && square>.59;
  // A glancing hit lets the receiver continue on the outside edge.
  const plant=clamp(.13+.43*load*(.53+.47*square)+.13*(1-brace),.18,.82);
  const follow=clamp(.095+.16*load*(mb/ma)+.065*(1-set),.11,.41);
  return {load,hardHit,plant,follow};
}

/** Complete only the missing pad impulse. A compressed pair has already
 * exchanged most of its momentum in separateSkaters. A shoulder brush just
 * outside the hip envelope may still need the whole impulse. */
export function finishShoulder(a:Motion,b:Motion,hit:ShoulderMeet,pin:boolean){
  const {nx,nz,closing,square,brace}=hit;
  const ma=a.massKg??90,mb=b.massKg??90,share=mb/(ma+mb);
  const vx=a.vx-b.vx,vz=a.vz-b.vz;
  const incoming=vx*nx+vz*nz;
  const slip=vz*nx-vx*nz;
  const release=pin?0:Math.min(1.48,closing*(.05+.14*square)*(.85+.15*brace));
  const normal=Math.max(0,incoming+release);
  const friction=clamp(slip,-.26*normal,.26*normal);
  const jx=nx*normal-nz*friction,jz=nz*normal+nx*friction;
  a.vx-=jx*share;a.vz-=jz*share;
  b.vx+=jx*(1-share);b.vz+=jz*(1-share);
}

/** Let the bodies ride the wall instead of deleting half their velocity
 * in every direction. Only the rail supplies an external normal impulse. */
export function absorbRail(a:Motion,b:Motion & Dot,pin:boolean){
  const {nx,nz}=boardEdge(b.x,b.z);
  const friction=pin?.36:.16;
  for(const s of [a,b]){
    const into=Math.max(0,s.vx*nx+s.vz*nz);
    const along=s.vz*nx-s.vx*nz;
    const drag=clamp(along,-friction*into,friction*into);
    s.vx-=nx*into-nz*drag;
    s.vz-=nz*into+nx*drag;
  }
}
