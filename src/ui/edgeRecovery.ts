// A hockey stop stores a short impulse in the outside leg. The new stride
// starts with the hips, while the far shoulder finishes the previous turn.
// Integrate the load in seconds, independent of the number of rendered poses.
const clamp=(v:number,lo=-1,hi=1)=>Math.max(lo,Math.min(v,hi));
const follow=(v:number,t:number,k:number,h:number)=>v+(t-v)*(-Math.expm1(-k*h));
export class EdgeRecovery{
  compress=0;
  plant=0;
  release=0;
  twist=0;
  lead=0;
  settle=0;
  open=0;
  private stored=0;
  private velocity=0;
  private prior=-1;
  reset(){
    this.compress=this.plant=this.release=this.twist=this.lead=this.settle=this.open=0;
    this.stored=this.velocity=0;this.prior=-1;
  }
  advance(dt:number,speed:number,skid:number,bank:number,slip:number,load:number,free:number,
          puckSide:number,offer:number,receiving:boolean){
    if(dt<=0)return;
    if(dt>.22)this.reset();
    const h=Math.min(.1,dt);
    const acc=this.prior<0?0:clamp((speed-this.prior)/(dt*10));
    this.prior=speed;
    const brake=clamp(Math.max(-load,-acc,.82*Math.abs(skid)),0)*clamp((speed-.25)/2.8,0)*free;
    const side=clamp(.96*skid+.42*bank+.65*slip);
    const start=clamp(Math.max(load,acc),0)*free;
    // Keep the loaded leg during the brief instant with zero skate velocity.
    this.plant=follow(this.plant,side*brake,brake>.15?18:5.5,h);
    this.compress=follow(this.compress,brake,brake>this.compress?19:8,h);
    this.stored=Math.max(this.compress,this.stored*Math.exp(-h*(2.8+5*start)));
    this.release=follow(this.release,this.stored*start,15,h);
    const steer=clamp(.56*bank+.54*slip)*clamp(speed/4,0)*free;
    this.lead=follow(this.lead,steer,15,h);
    this.settle=follow(this.settle,this.lead,5.6,h);
    this.twist=clamp(this.lead-this.settle);
    // Present the chest for an incoming feed. Let the pocket collapse on
    // reception, rather than snapping it shut when the hasPuck flag changes.
    const target=clamp(puckSide)*clamp(offer,0)*free*(receiving?.35:1);
    const k=receiving?24:16;
    const y=this.open-target,b=this.velocity+k*y,e=Math.exp(-k*h);
    this.open=clamp(target+(y+b*h)*e);
    this.velocity=(this.velocity-b*k*h)*e;
  }
}
