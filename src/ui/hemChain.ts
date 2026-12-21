import {MathUtils,Vector4} from "three";

// Eight material points around the unpinned bottom stripe, in the shirt's
// pattern frame. Radial flare, lift and tangential shear are in metres.
// The fourth channel is compression, used only for the surface relief.
const ring=()=>Array.from({length:8},()=>new Vector4(0,0,0,0));
const x=Array.from({length:8},(_,i)=>Math.cos(i*Math.PI/4));
const z=Array.from({length:8},(_,i)=>Math.sin(i*Math.PI/4));
export class HemChain {
  readonly hem={value:ring()};
  // A second ring follows the pants and is tethered to the hem by the
  // side seams. The horizontal lattice resists stretching, but can fold.
  readonly belt={value:ring()};
  private beltSpeed=ring();
  private beltTarget=ring();
  private velocity=ring();
  private target=ring();
  private lastTurn=0;
  private first=true;
  reset(){
    for(const points of [this.hem.value,this.belt.value,this.beltSpeed])for(const p of points)p.setScalar(0);
    for(const v of this.velocity)v.setScalar(0);
    this.lastTurn=0;this.first=true;
  }
  advance(dt:number,pull:Vector4,air:Vector4,pads:Vector4,twist:number,drag:number,kneeL=0,kneeR=0,keeper=false,drop=0){
    if(dt<=0)return;
    const {clamp}=MathUtils;
    const points=this.hem.value,belt=this.belt.value;
    const support=keeper?.019:.012;
    const clearance=keeper?.029:.019;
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
      // The thighs catch the front and sides. The back is free to trail
      // even when a keeper seals the ice with both pads.
      const leg=clamp(kneeL*left+kneeR*right,0,1);
      const raised=leg*(.43+.57*z[i])+.15*leg*Math.abs(x[i]);
      const fold=clamp(raised+(keeper?.45*drop:0),0,1);
      const bulk=keeper?.011:0;
      const bottom=this.target[i];
      bottom.x+=bulk+support*fold;
      bottom.y+=clearance*fold;
      bottom.w=clamp(load+.38*fold,0,1);
      this.beltTarget[i].set(
        .008+bulk+.012*fold+.007*wind-.01*pin,
        .043*shoulder+.024*seam+.006*pin-.014+.007*turn*x[i],
        -.012*turn+.009*sideWind-.001*recoil,
        clamp(.58*pin+.25*load+.22*fold,0,1));
      if(this.first){
        points[i].copy(bottom);
        belt[i].copy(this.beltTarget[i]);
      }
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
        const q=belt[i],u=this.beltSpeed[i],g=this.beltTarget[i];
        const l=belt[(i+7)&7],r=belt[(i+1)&7];
        // Compression bends the loose panel out. Extension pulls the hem
        // up after the shoulder, with a much stiffer limit at full length.
        const extension=q.y-p.y;
        const tension=110*extension+510*Math.max(0,extension-.02);
        const buckle=clamp(-extension*18,0,1);
        const shear=89*(q.z-p.z);
        const tether=74*(q.x-p.x);
        v.y+=h*tension;
        v.x+=h*tether;
        v.z+=h*shear;
        u.x+=h*(410*(g.x+.017*buckle-q.x)+110*(l.x+r.x-2*q.x)-tether-22*u.x);
        u.y+=h*(490*(g.y-q.y)+155*(l.y+r.y-2*q.y)-tension-25*u.y);
        u.z+=h*(390*(g.z-q.z)+130*(l.z+r.z-2*q.z)-shear-20*u.z);
        q.w+=h*18*(Math.min(1,g.w+.64*buckle)-q.w);
        p.w+=h*13*(f.w-p.w);
      }
      for(let i=0;i<8;i++){
        const p=points[i],v=this.velocity[i];
        const q=belt[i],u=this.beltSpeed[i];
        q.x=clamp(q.x+h*u.x,-.009,.052);
        q.y=clamp(q.y+h*u.y,-.027,.058);
        q.z=clamp(q.z+h*u.z,-.031,.031);
        p.x=clamp(p.x+h*v.x,-.012,keeper?.064:.052);
        p.y=clamp(p.y+h*v.y,Math.max(-.034,q.y-.046),keeper?.083:.071);
        p.z=clamp(p.z+h*v.z,-.047,.047);
      }
    }
  }
}