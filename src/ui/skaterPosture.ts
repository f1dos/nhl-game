import type {RigInput} from "./hockeyRig";

function ramp(v:number,a:number,b:number){
  const u=Math.max(0,Math.min(1,(v-a)/(b-a)));
  return u*u*(3-2*u);
}
const follow=(a:number,b:number,hz:number,dt:number)=>a+(b-a)*(1-Math.exp(-hz*dt));

/** Body height is independent of the skate cycle. A winger can carry
 * speed between pushes without sprinting for the entire length of the ice. */
export class SkaterPosture {
  rise=0;
  private effort=0;
  private recovery=0;
  private kneeTarget=0;

  reset(){
    this.rise=this.effort=this.recovery=this.kneeTarget=0;
  }

  update(p:RigInput,speed:number,load:number,turn:number,bank:number,back:number,
    coast:number,committed:boolean,bias:number,dt:number){
    if(dt<=0)return;
    const distance=Math.min(p.challengeGap??100,Math.hypot(p.puckX-p.x,p.puckZ-p.z));
    const gap=(p.pressure??10)-Math.max(0,p.closing??0)*.24;
    const engaged=committed || p.receiving || p.expectingPass || p.creaseDuel ||
      p.insideFight || p.shoulder || p.padContact || p.loadCheck || p.slotRead ||
      p.vault!==undefined || p.shooting || p.showingStick || p.brace;
    // Away from the puck there may be no pressure reading. A player
    // threading between two jerseys should still lower his centre of mass.
    let room=2.3**2;
    if(!engaged && !p.hasPuck && p.stickObstacles){
      for(const other of p.stickObstacles){
        room=Math.min(room,(other.x-p.x)**2+(other.z-p.z)**2);
      }
    }
    const lane=p.laneRead;
    const ready=lane?ramp(lane.weight,.16,.94)*(lane.duty==="outlet"?.54:.79):0;
    const clear=ramp(gap,1.42,3.98)*ramp(room,.95**2,2.3**2)*(1-ready);
    const space=p.hasPuck?.36*(1-ramp(speed,3.8,7.6)):ramp(distance,1.35,6.1);
    // Forward acceleration and loaded changes of direction fold the
    // knees first. Merely looking back while standing is not a hard cut.
    const drive=ramp(Math.abs(load),.42,.94);
    const cut=Math.max(ramp(Math.abs(bank),.39,.69),ramp(turn,1.35,4.2)*ramp(speed,1,4.6));
    const want=Math.max(drive,cut,.52*back);
    this.effort=follow(this.effort,want,want>this.effort?13:8,dt);
    const rest=1-ramp(speed,.45,4.6),fast=ramp(speed,4,10.6);
    const height=.88+.12*rest-.44*fast+.13*coast+(.5-bias)*.09;
    // The skating pose already compresses hips and spine on acceleration.
    // Avoid a second full crouch on every maintenance push or shallow edge.
    const available=engaged?0:clear*space;
    const relaxed=available*(1-.82*this.effort*this.effort);
    // Wait a beat after a pass or hit before standing up. Drop into
    // the receiving stance much faster when a pass is already coming.
    this.recovery=available>.05?Math.min(.25,this.recovery+dt):0;
    const target=Math.min(1,height*relaxed*ramp(this.recovery,.026,.155));
    // Change knee flex before the torso follows. Two passes ease into the
    // catch instead of dropping the head several centimetres on a single tick.
    const hz=target>this.rise?7.2:engaged?23:13;
    this.kneeTarget=follow(this.kneeTarget,target,26,dt);
    this.rise=follow(this.rise,this.kneeTarget,hz,dt);
    if(this.rise<.0005)this.rise=0;
  }
}
