import { Vector4 } from "three";
import { boardEdge } from "../engine/rink";

/** Flex one bank of glass around an actual board contact. A glancing
 * check carries little normal impulse. The dasher stays anchored. */
export class PanelResponse {
  readonly flex={value:new Vector4()};
  private magnitude=0;
  private elapsed=0;
  private flexion=0;
  private rate=0;
  private pressure=0;
  press(x:number,z:number,load:number){
    const edge=boardEdge(x,z);
    if(edge.distance>.84||edge.distance<0||load<=0)return;
    const px=x+edge.nx*edge.distance,pz=z+edge.nz*edge.distance;
    const pane=this.flex.value;
    if(Math.hypot(pane.x-px,pane.y-pz)>1.4){
      if(this.magnitude*Math.exp(-10*this.elapsed)>.006)return;
      this.reset();
    }
    pane.x=px;pane.y=pz;pane.w=1.86;
    this.pressure=.021*Math.min(1,load)*Math.min(1,(.84-edge.distance)/.3);
  }
  reset(){this.flexion=this.rate=this.pressure=this.magnitude=this.elapsed=0;this.flex.value.set(0,0,0,0)}
  hit(x:number,z:number,weight:number,dx:number,dz:number,disc=false){
    const edge=boardEdge(x,z);
    if(edge.distance>(disc?.24:1.28) || edge.distance<-.1)return;
    const normal=Math.max(0,dx*edge.nx+dz*edge.nz);
    const amplitude=disc?.008*weight:.051*weight*Math.min(1,normal*1.25);
    if(amplitude<.003 || amplitude<this.magnitude*Math.exp(-10*this.elapsed))return;
    this.reset();
    this.magnitude=Math.min(.056,amplitude);
    this.flex.value.set(x+edge.nx*edge.distance,z+edge.nz*edge.distance,0,disc?.8:1.95);
  }
  advance(dt:number){
    if(dt<=0)return;
    if(!this.magnitude && !this.pressure && !this.flexion)return;
    // Under-damped pane under sustained shoulder pressure. The foot
    // remains anchored. Integrate the release at low frame rates too.
    const n=Math.ceil(Math.min(.25,dt)*120),h=Math.min(.25,dt)/n;
    for(let i=0;i<n;i++){
      this.rate+=h*((this.pressure-this.flexion)*560-23*this.rate);
      this.flexion+=this.rate*h;
    }
    this.pressure=0;
    this.elapsed+=dt;
    if(this.elapsed>.62 && Math.abs(this.flexion)+Math.abs(this.rate)<1e-5){this.reset();return}
    const t=this.elapsed;
    this.flex.value.z=this.flexion+this.magnitude*Math.exp(-10*t)*Math.sin(37*t);
  }
}
