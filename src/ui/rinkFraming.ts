import {MathUtils,Vector3} from "three";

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
