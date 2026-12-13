import { Vector4 } from "three";
import { boardEdge } from "../engine/rink";

/** Flex one bank of glass around an actual board contact. A glancing
 * check carries little normal impulse. The dasher stays anchored. */
export class PanelResponse {
  readonly flex={value:new Vector4()};
  private magnitude=0;
  private elapsed=0;
  reset(){this.magnitude=this.elapsed=0;this.flex.value.set(0,0,0,0)}
  hit(x:number,z:number,weight:number,dx:number,dz:number,disc=false){
    const edge=boardEdge(x,z);
    if(edge.distance>(disc?.24:1.28) || edge.distance<-.1)return;
    const normal=Math.max(0,dx*edge.nx+dz*edge.nz);
    const amplitude=disc?.008*weight:.051*weight*Math.min(1,normal*1.25);
    if(amplitude<.003 || amplitude<this.magnitude*Math.exp(-10*this.elapsed))return;
    this.elapsed=0;
    this.magnitude=Math.min(.056,amplitude);
    this.flex.value.set(x+edge.nx*edge.distance,z+edge.nz*edge.distance,0,disc?.8:1.95);
  }
  advance(dt:number){
    if(!this.magnitude || dt<=0)return;
    this.elapsed+=dt;
    if(this.elapsed>.62){this.reset();return}
    const t=this.elapsed;
    this.flex.value.z=this.magnitude*Math.exp(-10*t)*Math.sin(37*t);
  }
}
