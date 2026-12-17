import {MathUtils,Vector4} from "three";

// Eight material points around the unpinned bottom stripe, in the shirt's
// pattern frame. Radial flare, lift and tangential shear are in metres.
// The fourth channel is compression, used only for the surface relief.
const ring=()=>Array.from({length:8},()=>new Vector4(0,0,0,0));
const x=Array.from({length:8},(_,i)=>Math.cos(i*Math.PI/4));
const z=Array.from({length:8},(_,i)=>Math.sin(i*Math.PI/4));
export class HemChain {
  readonly hem={value:ring()};
  private velocity=ring();
  private target=ring();
  private lastTurn=0;
  private first=true;
  reset(){
    for(const p of this.hem.value)p.setScalar(0);
    for(const v of this.velocity)v.setScalar(0);
    this.lastTurn=0;this.first=true;
  }
  advance(dt:number,pull:Vector4,air:Vector4,pads:Vector4,twist:number,drag:number){
    if(dt<=0)return;
    const {clamp}=MathUtils;
    const points=this.hem.value;
    const turn=clamp(twist,-1,1);
    const recoil=this.first?0:clamp((turn-this.lastTurn)/dt,-7,7);
    this.lastTurn=turn;
    for(let i=0;i<8;i++){
      const left=.5+.5*x[i],right=1-left;
      const seam=pull.z*left+pull.w*right;
      const shoulder=pads.x*left+pads.y*right;
      const pin=pads.z*left+pads.w*right;
      const wind=clamp(x[i]*air.x+z[i]*air.y,-1,1);
      const sideWind=z[i]*air.x-x[i]*air.y;
      const load=clamp(.65*pin+.42*(1-seam)+.26*air.z-.23*shoulder,0,1);
      // A stretched side seam goes up; the trailing panel balloons.
      this.target[i].set(
        .009+.013*load+.019*wind-.013*pin-.009*seam,
        .031*shoulder+.016*seam+.024*pin-.018+.017*Math.max(0,wind)+.008*turn*x[i],
        -.019*turn-.003*recoil+.024*sideWind-.011*x[i]*clamp(drag,-1,1),load);
      if(this.first)points[i].copy(this.target[i]);
    }
    this.first=false;
    // Symplectic integration; evaluate neighbour forces before moving any
    // vertex so the result does not depend on winding or frame cadence.
    for(let t=Math.min(.1,dt);t>0;t-=1/120){
      const h=Math.min(t,1/120);
      for(let i=0;i<8;i++){
        const a=points[(i+7)&7],b=points[(i+1)&7],p=points[i],v=this.velocity[i],f=this.target[i];
        v.x+=h*(224*(f.x-p.x)+108*(a.x+b.x-2*p.x)-14*v.x);
        v.y+=h*(315*(f.y-p.y)+140*(a.y+b.y-2*p.y)-17*v.y);
        v.z+=h*(177*(f.z-p.z)+128*(a.z+b.z-2*p.z)-13*v.z);
        p.w+=h*13*(f.w-p.w);
      }
      for(let i=0;i<8;i++){
        const p=points[i],v=this.velocity[i];
        p.x=clamp(p.x+h*v.x,-.012,.045);
        p.y=clamp(p.y+h*v.y,-.034,.055);
        p.z=clamp(p.z+h*v.z,-.047,.047);
      }
    }
  }
}