import {MathUtils} from 'three';
const {clamp,damp}=MathUtils;

// Torso and helmet respond to the change in *world* velocity. Read the
// acceleration before projecting into the turning player's frame, or a
// look over the shoulder would be mistaken for an impact.
export class TorsoBalance {
  private vx=0;private vz=0;
  private ready=false;
  private sway=0;private pitch=0;
  private rollRate=0;private nodRate=0;
  private turn=0;private lag=0;
  private load=0;
  roll=0;nod=0;turnLead=0;rollLag=0;nodLag=0;brace=0;
  reset(){
    this.ready=false;
    this.vx=this.vz=this.sway=this.pitch=this.rollRate=this.nodRate=0;
    this.roll=this.nod=this.turnLead=this.rollLag=this.nodLag=0;
    this.turn=this.lag=this.load=this.brace=0;
  }
  advance(dt:number,vx:number,vz:number,yaw:number,side:number,contact:number,across:number){
    if(dt<=0)return;
    if(!this.ready||dt>.14){
      this.reset();this.ready=true;this.vx=vx;this.vz=vz;this.load=contact;
      return;
    }
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const dx=this.vx-vx,dz=this.vz-vz;
    this.vx=damp(this.vx,vx,10,dt);this.vz=damp(this.vz,vz,10,dt);
    const bank=clamp(side*(c*dx-s*dz)*.52,-1,1);
    const dip=clamp((s*dx+c*dz)*.51,-1,1);
    // Separate the shock front from the sustained drive. Don't keep
    // flinching or bouncing while a pair holds the same pin.
    const impact=clamp(2.4*(contact-this.load),-.55,1);
    this.load=damp(this.load,contact,10,dt);
    const roll=bank*(.093+.056*contact)+.117*across*impact;
    const nod=dip*(.085+.059*contact)+.078*impact;
    const n=Math.ceil(dt*160),h=dt/n;
    for(let i=0;i<n;i++){
      this.rollRate+=h*(447*(roll-this.sway)-25*this.rollRate);
      this.nodRate+=h*(413*(nod-this.pitch)-23*this.nodRate);
      this.sway+=h*this.rollRate;
      this.pitch+=h*this.nodRate;
    }
    this.roll=clamp(this.sway,-.17,.17);
    this.nod=clamp(this.pitch,-.116,.13);
    this.rollLag=damp(this.rollLag,this.roll,12,dt);
    this.nodLag=damp(this.nodLag,this.nod,11,dt);
    this.turn=damp(this.turn,across*(contact+.38*impact),18,dt);
    this.lag=damp(this.lag,this.turn,7,dt);
    this.turnLead=clamp(this.turn-this.lag,-.62,.62);
    this.brace=damp(this.brace,Math.max(0,impact),21,dt);
  }
}