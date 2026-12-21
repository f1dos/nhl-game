import {MathUtils} from "three";

// Elastic give of the chest protector and shoulder girdle. Only receive
// one sample per opponent per displayed frame, never one per solver pass.
export class PadResponse {
  private lateral=0;
  private forward=0;
  private force=0;
  private rollRate=0;
  private foldRate=0;
  private sinkRate=0;
  roll=0;
  fold=0;
  sink=0;
  lag=0;

  touch(nx:number,nz:number,pressure:number){
    const load=MathUtils.clamp(pressure,0,1);
    this.lateral+=nx*load;
    this.forward+=nz*load;
    this.force=Math.max(this.force,load);
  }

  reset(){
    this.force=this.lateral=this.forward=0;
    this.rollRate=this.foldRate=this.sinkRate=0;
    this.sink=this.roll=this.fold=this.lag=0;
  }

  advance(dt:number,yaw:number,hand:number,live:boolean){
    if(!live||dt>.14){this.reset();return}
    if(dt<=0)return;
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const unit=this.force/Math.max(this.force,Math.hypot(this.lateral,this.forward),.0001);
    // Opposing shoulders cancel lateral torque in a three-player pin,
    // but the knees still take load. Mirror the local skeleton exactly once.
    const roll=unit*(this.lateral*c-this.forward*s)*hand;
    const fold=unit*(this.forward*c+this.lateral*s);
    const count=Math.ceil(dt*120),h=dt/count;
    for(let i=0;i<count;i++){
      this.rollRate+=h*(424*(roll-this.roll)-29*this.rollRate);
      this.foldRate+=h*(366*(fold-this.fold)-27*this.foldRate);
      this.sinkRate+=h*(284*(this.force-this.sink)-24*this.sinkRate);
      this.roll+=h*this.rollRate;
      this.fold+=h*this.foldRate;
      this.sink+=h*this.sinkRate;
      this.lag=MathUtils.damp(this.lag,this.roll,14,h);
    }
    this.force=this.lateral=this.forward=0;
  }
}
