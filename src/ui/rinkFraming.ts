import {MathUtils,Vector3} from "three";

/** A long highlight can include a turnover. The puck decides which net
 * to frame once it crosses a blue line. Keep the same rail through neutral
 * ice, where a contested puck may change hands several times a second. */
export function attackingEnd(previous:number,puckX:number){
  return Math.abs(puckX)>8.5 ? Math.sign(puckX) : previous;
}

/** Look ahead through a diagonal release. A pass coming toward the
 * camera needs more setback than the same pass along the far boards.
 * Extend the lens before the puck leaves, then ease back after reception. */
export class PassingView {
  private dx=0;
  private dz=0;
  private room=0;
  reset(){this.dx=this.dz=this.room=0}
  compose(eye:Vector3,target:Vector3,puck:Vector3,travel:{x:number;z:number}|undefined,
    aspect:number,dt:number,cut:boolean){
    const vx=eye.x-target.x,vz=eye.z-target.z;
    const r=Math.max(.1,Math.hypot(vx,vz));
    const dx=travel?.x??0,dz=travel?.z??0;
    const length=Math.hypot(dx,dz);
    const strength=MathUtils.smoothstep(length,3.25,8.5);
    const toEye=(vx*dx+vz*dz)/r;
    const across=Math.abs(vz*dx-vx*dz)/r;
    const aimX=(puck.x+dx*.44-target.x)*strength*.76;
    const aimZ=(puck.z+dz*.44-target.z)*strength*.76;
    const space=Math.min(5.3,Math.max(0,
      .54*Math.max(0,toEye)+.58*across/Math.max(.7,aspect)+.12*length-.21*r))*strength;
    // Fast to acquire, slower to release, never jump the lens direction
    // during a one-touch pass or pull back on a paused frame.
    this.room=cut?space:MathUtils.damp(this.room,space,space>this.room?8.6:3.2,dt);
    const speed=strength>0?8.4:5.7;
    this.dx=cut?aimX:MathUtils.damp(this.dx,aimX,speed,dt);
    this.dz=cut?aimZ:MathUtils.damp(this.dz,aimZ,speed,dt);
    target.x+=this.dx;target.z+=this.dz;
    eye.x+=this.dx+vx*this.room/r;
    eye.z+=this.dz+vz*this.room/r;
    eye.y+=this.room*.61;
  }
}

/** Track a live play in camera space. Cropping cannot be estimated from
 * world X: a cross-ice pass may come almost directly at the camera.
 * Translate the dolly and its target together. No roll, no FOV pumping.
 * The correction is additive, not fed into the pan's spring next frame. */
export class RinkFraming {
  private bias = new Vector3();
  private right = new Vector3();
  private up = new Vector3();
  private axis = new Vector3();
  private offset = new Vector3();
  readonly position = new Vector3();
  readonly look = new Vector3();
  reset(){this.bias.setScalar(0)}
  follow(eye:Vector3,target:Vector3,puck:Vector3,aspect:number,fov:number,dt:number){
    const forward=this.axis.subVectors(target,eye).normalize();
    const right=this.right.set(-forward.z,0,forward.x).normalize();
    const up=this.up.crossVectors(right,forward);
    const diff=this.offset.subVectors(puck,eye);
    const halfY=Math.tan(fov*Math.PI/360);
    // Keep room for the bottom bar on phone displays and for the score bug.
    // Back up only if the puck crosses inside the near working distance.
    const extra=Math.max(0,3.8-diff.dot(forward));
    const retreat=Math.max(extra,-this.bias.dot(forward)*Math.exp(-dt*5));
    const height=halfY*(diff.dot(forward)+retreat);
    const shift=(axis:Vector3,limit:number,centre:number)=>{
      const x=diff.dot(axis)-centre;
      const aim=Math.sign(x)*Math.max(0,Math.abs(x)-limit*.72);
      const current=MathUtils.damp(this.bias.dot(axis),aim,10,dt);
      // Hard bound only for deflections faster than the pan.
      return MathUtils.clamp(current,x-limit,x+limit);
    };
    const x=shift(right,.81*height*aspect,0);
    const y=shift(up,.68*height,.012*height);
    this.bias.copy(right).multiplyScalar(x).addScaledVector(up,y).addScaledVector(forward,-retreat);
    this.position.copy(eye).add(this.bias);
    this.look.copy(target).add(this.bias);
    return this;
  }
}
