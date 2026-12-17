import {bounceAtBoards,stepPuck,PUCK_ICE_Y} from "./puckPhysics";
import {netContact,GOAL_HALF_WIDTH,PUCK_RADIUS} from "./goalGeometry";
import {boardEdge,insideRink,RINK,type Dot} from "./rink";

type Velocity={vx:number;vz:number};
type Disc=Dot&{y:number;spin?:number};
export type StickPlay={dx:number;dz:number;stroke:number;contact:boolean;vx:number;vz:number;hitTime:number;path:number[];impact?:Velocity};
const limit=(n:number,m:number)=>Math.min(m,Math.max(-m,n));

/** The blade can push on a rim, never pull a departing puck.
 * Resolve closing speed in the moving blade's frame, with bounded tangential friction. */
export function rimImpulse(v:Velocity&{spin:number},blade:Velocity,nx:number,nz:number){
  const closing=(blade.vx-v.vx)*nx+(blade.vz-v.vz)*nz;
  if(closing<=0)return false;
  const slip=(blade.vz-v.vz)*nx-(blade.vx-v.vx)*nz-v.spin*PUCK_RADIUS;
  const normal=closing*1.14, friction=limit(slip/3,.23*normal);
  v.vx+=normal*nx-friction*nz;
  v.vz+=normal*nz+friction*nx;
  v.spin+=2*friction/PUCK_RADIUS;
  return true;
}

// The flat striking part is finite. Test the relative sweep, including
// the two rounded ends. A retracted or separating blade cannot impart energy.
export function bladeSweep(dx:number,dz:number,ux:number,uz:number,nx:number,nz:number){
  const approach=-(nx*ux+nz*uz);
  const distance=dx*nx+dz*nz;
  if(distance<0 || distance>PUCK_RADIUS+Math.max(0,approach))return;
  const half=.116;
  const lateral=nx*dz-nz*dx,along=nx*uz-nz*ux;
  if(approach>1e-8){
    const time=Math.max(0,(distance-PUCK_RADIUS)/approach);
    if(Math.abs(lateral+time*along)<=half)return {time,nx,nz};
  }
  // The toe can catch the rim even during a sweep parallel to the face.
  // Limit each cap to its outer semicircle, never the interior seam.
  const a=ux*ux+uz*uz;
  if(a<1e-16)return;
  for(let sign=-1;sign<=1;sign+=2){
    const ex=dx+sign*half*nz,ez=dz-sign*half*nx;
    const b=ex*ux+ez*uz,c=ex*ex+ez*ez-PUCK_RADIUS**2;
    const disc=b*b-a*c;
    if(disc<=0||b>=0)continue;
    const t=Math.max(0,(-b-Math.sqrt(disc))/a);
    if(t>1||sign*(lateral+t*along)<half)continue;
    const x=ex+t*ux,z=ez+t*uz,r=Math.hypot(x,z);
    if(r>1e-6&&x*nx+z*nz>=0)return {time:t,nx:x/r,nz:z/r};
  }
}

/** A stickhandling stroke consists of a reach, a short impulse, then a glide.
 * The player controls where he sweeps the blade. Only impacts change disc velocity. */
export class BladeCarry {
  vx=0; vz=0; spin=0;
  private wait=0;
  private phase=0;
  private drive=false;
  private normalX=1;
  private normalZ=0;
  private closing=0;
  private duration=.15;
  private lift=0;
  private sweepAge=0;
  private stickX=0;
  private stickZ=0;
  private skipped=0;
  private laneX=0;
  private laneZ=0;
  private forwardX=0;
  private forwardZ=0;
  start(body:Dot&Velocity,point:Dot,incoming?:Velocity){
    // Soft hands absorb the incoming pass in the moving frame of the skater.
    const rx=(incoming?.vx??body.vx)-body.vx,rz=(incoming?.vz??body.vz)-body.vz;
    const residual=Math.min(.11,1.4/Math.max(.001,Math.hypot(rx,rz)));
    this.vx=body.vx+rx*residual;
    this.vz=body.vz+rz*residual;
    this.spin=0;this.wait=.018;this.phase=0;this.skipped=0;
    this.drive=false;this.sweepAge=0;this.lift=0;
    const dx=point.x-body.x,dz=point.z-body.z,dist=Math.hypot(dx,dz);
    this.laneX=dx;this.laneZ=dz;
    this.forwardX=0;this.forwardZ=0;
    this.normalX=dist>.01?dx/dist:1;this.normalZ=dist>.01?dz/dist:0;
    const blade=insideRink(point.x-this.normalX*PUCK_RADIUS,point.z-this.normalZ*PUCK_RADIUS,.012);
    this.stickX=blade.x;this.stickZ=blade.z;
  }
  advance(p:Disc,body:Dot&Velocity,from:Dot,to:Dot,dt:number,skill:number,hand:number,loading:boolean,pressure:number,start?:Dot,cut=0,plant?:Dot){
    const steps=Math.ceil(120*dt),h=dt/steps;
    const speed=Math.hypot(body.vx,body.vz);
    // Measure the actual displacement after board and player collisions.
    // The velocity can be pointing away from the contact by this point.
    const ux=start?(body.x-start.x)/dt:body.vx,uz=start?(body.z-start.z)/dt:body.vz;
    if(!this.forwardX&&!this.forwardZ){
      // At walking speed the receiving side is more reliable than velocity.
      const x=from.x-(body.x-ux*dt),z=from.z-(body.z-uz*dt);
      const theta=speed>1.3?Math.atan2(body.vz,body.vx):Math.atan2(z,x)+hand*.94;
      this.forwardX=Math.cos(theta);this.forwardZ=Math.sin(theta);
    }
    const adept=Math.min(1,Math.max(0,(skill-55)/42));
    const interval=loading?.082:.184-.036*adept-.011*Math.min(speed/9,1);
    let contact=false,hitTime=-1,impact:Velocity|undefined;
    const prev={x:0,z:0};
    // A compact snapshot of the independent world tracks. One row per
    // substep: disc x,z, striking surface x,z, recovery lift.
    const path=[p.x,p.z,this.stickX,this.stickZ,this.lift];
    const reach=1.31+.105*adept-.095*pressure;
    const maxSweep=3.45+1.6*adept-.68*pressure;
    for(let i=0;i<steps;i++){
      const remaining=dt-i*h;
      this.wait-=h;
      this.phase+=h*(4.2+speed*.21);
      const bx=body.x-ux*remaining,bz=body.z-uz*remaining;
      // Turn the stick lane through an arc. A hard stop must not flip
      // the aim to the other side of the skater in a single 100 ms tick.
      const yaw=Math.atan2(this.forwardZ,this.forwardX);
      const dAngle=Math.atan2(body.vz,body.vx)-yaw;
      const angle=yaw+(speed>1.15?limit(Math.atan2(Math.sin(dAngle),Math.cos(dAngle))*7.6,5.1)*h:0);
      const fx=this.forwardX=Math.cos(angle),fz=this.forwardZ=Math.sin(angle);
      const forward=loading?Math.max(.4,Math.min(.86,(to.x-body.x)*fx+(to.z-body.z)*fz+.16)):
        .56+.20*Math.min(speed/8,1)-.087*pressure;
      const cross=speed>1.15?limit((to.z-body.z)*fx-(to.x-body.x)*fz,.65):-hand*.56;
      // Move the blade across the body before the inside cut. This only
      // changes the sweep target. The disc still needs a blade impulse.
      const side=.74*cross-hand*.105+(loading?0:.26*cut+hand*(.078+.033*adept)*Math.sin(this.phase+.52));
      const tx=plant?.x??(fx*forward-fz*side),tz=plant?.z??(fz*forward+fx*side);
      const slew=Math.min(1-Math.exp(-h*(loading?17:12)),h*3.6/Math.max(.001,Math.hypot(tx-this.laneX,tz-this.laneZ)));
      this.laneX+=(tx-this.laneX)*slew;this.laneZ+=(tz-this.laneZ)*slew;
      // Along the kick plate, plan the hands down the wall. The puck
      // itself stays free to run along it or rebound into the slot.
      const wanted=insideRink(bx+this.laneX,bz+this.laneZ,.16+.049*pressure);
      const x=wanted.x,z=wanted.z;
      const dx=x-p.x,dz=z-p.z;
      const available=Math.hypot(p.x-bx,p.z-bz)<reach;
      const urgent=loading||Math.hypot(dx,dz)>.34;
      const ready=this.wait<=(urgent?.047:.024);
      const horizon=loading?.175:.248;
      const ax=ux+dx/horizon-this.vx,az=uz+dz/horizon-this.vz;
      const dv=Math.hypot(ax,az);
      const sx=this.stickX,sz=this.stickZ;
      let vx=body.vx,vz=body.vz;
      let lift=0;
      if(!this.drive){
        // Pick a side for the next sweep. The blade lifts and changes
        // sides during the glide. The disc receives no positional correction.
        if(dv>.04){this.normalX=ax/dv;this.normalZ=az/dv}
        const recover=Math.sin(Math.PI*Math.min(1,Math.max(0,this.wait/this.duration)));
        // A low recovery over the puck. Keep a little daylight under
        // the blade without the repeated high lift of a shooting motion.
        lift=.029*recover*recover;
        const space=PUCK_RADIUS+.004+.063*recover;
        const target=insideRink(p.x-this.normalX*space,p.z-this.normalZ*space,.012);
        const gx=target.x-sx,gz=target.z-sz;
        const across=(p.x-sx)*this.normalX+(p.z-sz)*this.normalZ;
        // A forehand/backhand change needs room over the rim even if
        // the skater changes direction midway through the glide.
        if(across<.024&&Math.hypot(p.x-sx,p.z-sz)<.116)
          lift=Math.max(lift,.033*Math.min(1,(.027-across)/.022));
        const gap=Math.hypot(gx,gz);
        if(ready&&available&&gap<.025&&dv>.09&&lift<.008){
          this.drive=true;this.sweepAge=0;
          this.closing=Math.min(dv*(urgent?.94:.79)/1.14,maxSweep);
        }else{
          const approach=Math.min(maxSweep/Math.max(.0001,gap),1/h);
          vx=this.vx+gx*approach;vz=this.vz+gz*approach;
        }
      }
      const nx=this.normalX,nz=this.normalZ;
      if(this.drive){
        lift=0;
        this.sweepAge+=h;
        const tangential=hand*.19*Math.cos(this.phase);
        vx=this.vx+nx*this.closing-nz*tangential;
        vz=this.vz+nz*this.closing+nx*tangential;
      }
      // Limit motion relative to the gloves, including on an interception.
      const k=Math.min(1,maxSweep/Math.max(.001,Math.hypot(vx-ux,vz-uz)));
      vx=ux+(vx-ux)*k;vz=uz+(vz-uz)*k;
      const rx=sx+vx*h-bx-ux*h,rz=sz+vz*h-bz-uz*h;
      const extend=Math.min(1,reach/Math.max(.001,Math.hypot(rx,rz)));
      this.stickX=bx+ux*h+rx*extend;
      this.stickZ=bz+uz*h+rz*extend;
      const edge=boardEdge(this.stickX,this.stickZ);
      if(edge.distance<.012){
        this.stickX-=edge.nx*(.012-edge.distance);
        this.stickZ-=edge.nz*(.012-edge.distance);
      }
      // Use the constrained travel for impulse velocity. Pressing the
      // stick against the wall must not accelerate a trapped disc.
      vx=(this.stickX-sx)/h;vz=(this.stickZ-sz)/h;
      const close=this.drive&&available&&bladeSweep(p.x-sx,p.z-sz,(this.vx-vx)*h,(this.vz-vz)*h,nx,nz);
      this.skipped=available&&Math.hypot(p.x-sx,p.z-sz)<.32?0:this.skipped+h;
      prev.x=p.x;prev.z=p.z;
      if(close){
        stepPuck(p,this,h*close.time);
        const beforeX=this.vx,beforeZ=this.vz;
        if(rimImpulse(this,{vx,vz},close.nx,close.nz)){
          impact={vx:this.vx-beforeX,vz:this.vz-beforeZ};
          contact=true;hitTime=(i+close.time)/steps;
          this.wait=this.duration=interval;
        }
        this.drive=false;
        stepPuck(p,this,h*(1-close.time));
      }else{
        if(this.sweepAge>.049 || !available)this.drive=false;
        stepPuck(p,this,h);
      }
      bounceAtBoards(p,this,prev,h);
      if(Math.abs(p.x)>RINK.goalLine-1.5){
        const hit=netContact(prev,p);
        if(hit){
          p.x=prev.x+(p.x-prev.x)*hit.t+.002*hit.nx;
          p.z=prev.z+(p.z-prev.z)*hit.t+.002*hit.nz;
          const close=Math.min(0,this.vx*hit.nx+this.vz*hit.nz);
          this.vx-=1.4*close*hit.nx;this.vz-=1.4*close*hit.nz;
        }
        // Controlled carries cannot produce an unadjudicated goal.
        const side=Math.sign(p.x),edge=RINK.goalLine-PUCK_RADIUS;
        // A receiving blade can trap a loose puck while it straddles the
        // paint. In that case the leading rim has already passed 'edge'.
        if(Math.abs(p.z)<GOAL_HALF_WIDTH && side*p.x>edge && side*prev.x<=RINK.goalLine+PUCK_RADIUS){
          p.x=side*edge;
          if(side*this.vx>0)this.vx*=-.22;
        }
      }
      this.lift+=limit(lift-this.lift,h*.95);
      path.push(p.x,p.z,this.stickX,this.stickZ,this.lift);
    }
    // A missed touch is free ice. Never drag the disc back into reach.
    if(Math.hypot(p.x-body.x,p.z-body.z)>reach+.047)this.skipped=dt+.1;
    p.y=PUCK_ICE_Y;
    return {dx:p.x-this.stickX,dz:p.z-this.stickZ,vx:this.vx,vz:this.vz,stroke:Math.sin(this.phase),contact,hitTime,path,impact};
  }
  get lost(){return this.skipped>.095}
}
