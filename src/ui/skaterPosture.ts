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
  // Phase is in pushes, not wall time. It stops while paused and a
  // new acceleration resets the coast window without restarting the feet.
  tempo=1;
  cruise=0;
  tuck=0;
  // Collect both edges under a moving carrier, then follow the puck
  // with the hips before the shoulders turn into the next lane.
  gather=0;
  shift=0;
  shoulder=0;
  private beat=0;
  private effort=0;
  private recovery=0;
  private kneeTarget=0;

  reset(){
    this.tempo=1;
    this.gather=this.shift=this.shoulder=0;
    this.beat=this.tuck=this.cruise=0;
    this.rise=this.effort=this.recovery=this.kneeTarget=0;
  }

  update(p:RigInput,speed:number,load:number,turn:number,bank:number,back:number,
    coast:number,committed:boolean,bias:number,dt:number,bladeSide=0){
    if(dt<=0)return;
    const distance=Math.min(p.challengeGap??100,Math.hypot(p.puckX-p.x,p.puckZ-p.z));
    const gap=(p.pressure??10)-Math.max(0,p.closing??0)*.24;
    const engaged=committed || p.receiving || p.expectingPass || p.creaseDuel ||
      p.insideFight || p.shoulder || p.padContact || p.loadCheck || (p.slotRead && distance<3.7) ||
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
    const traffic=ramp(gap,.98,2.83)*ramp(room,.87**2,1.86**2);
    const clear=traffic*(1-.82*ready);
    const space=p.hasPuck?.40-.32*ramp(speed,3.8,7.6):ramp(distance,.98,4.55);
    // Forward acceleration and loaded changes of direction fold the
    // knees first. Merely looking back while standing is not a hard cut.
    const drive=ramp(Math.abs(load),.42,.94);
    const cut=Math.max(ramp(Math.abs(bank),.39,.69),ramp(turn,1.35,4.2)*ramp(speed,1,4.6));
    const want=Math.max(drive,cut,.52*back);
    this.effort=follow(this.effort,want,want>this.effort?13:8,dt);
    const rest=1-ramp(speed,.45,4.6),fast=ramp(speed,4,10.6);
    // A few strokes at pace, then ride an edge. Longer riders take
    // fewer pushes at a given velocity. No animation clock changes the
    // authoritative velocity, skating direction or puck timeline.
    // A lateral move at speed has a two-foot glide, unlike a straight
    // rush or a stationary toe drag. Filter it independently of stride
    // phase so a change of side never restarts the skating cycle.
    const carry=p.hasPuck && p.bladeAim && !committed && !p.padContact && !p.insideFight &&
      !p.creaseDuel && !p.brace && !p.shooting && p.vault===undefined;
    const set=carry?ramp(speed,3,5.6)*(1-.9*drive)*(1-.75*cut)*(1-back):0;
    const wide=ramp(Math.abs(bladeSide),.18,.71);
    const targetGather=set*(.16+.84*wide);
    this.gather=follow(this.gather,targetGather,targetGather>this.gather?11:15,dt);
    const side=wide*Math.sign(bladeSide)*set;
    this.shift=follow(this.shift,side,13,dt);
    this.shoulder=follow(this.shoulder,this.shift,12,dt);
    const slipstream=p.hasPuck?.24:ramp(distance,1.4,4);
    const ride=ramp(speed,1.2,4.2)*(1-.9*want)*(1-.82*back)*slipstream;
    if(want>.76 || engaged)this.beat=0;
    else this.beat=(this.beat+dt*(.31+.128*fast+.095*bias)*ride)%1;
    const phase=(this.beat+.62*bias)%1;
    const window=ramp(phase,.25,.48)*(1-ramp(phase,.76,.98));
    const floating=engaged?0:ride*traffic*(.31*coast+.69*window)*(1-.53*ready);
    this.cruise=follow(this.cruise,floating,floating>this.cruise?7:15,dt);
    const pace=(.96+.12*bias)*(1+.095*drive-.31*this.cruise-.18*this.gather);
    this.tempo=follow(this.tempo,engaged?1:pace,8,dt);
    const height=.92+.10*rest-.36*fast+.13*coast+.26*this.cruise+(.5-bias)*.145;
    // Unfold at the hips to pull the puck into the feet. This also keeps
    // the upper hand below the visor when the stick has to stand steeply.
    const blade=p.bladeAim;
    const pull=blade && carry ?
      (1-ramp(Math.hypot(blade.x-p.x,blade.z-p.z),.38,.99))*(1-.64*cut)*ramp(speed,2.6,4.3):0;
    this.tuck=follow(this.tuck,pull,pull>this.tuck?13:8,dt);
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
