import { MathUtils as math } from "three";

const smooth=math.smoothstep;
const pulse=(time:number,a:number,b:number,c:number,d:number)=>
  smooth(time,a,b)*(1-smooth(time,c,d));

// All distances are in metres, local to the skater. Positive X is the
// rig's left edge before its handedness transform, Z is forward.
export interface ContactBase {
  side:number;
  set:number;
  widen:number;
  insideRecovery?:number;
  step:number;
  slide:number;
  stagger?:number;
  bank:number;
  catch:number;
}

// Loading the shoulder, absorbing the impulse and recovering a lost edge
// are different beats. The two shoulders meet on the same real-time beat,
// although the player giving the hit can get his balance back sooner.
export function checkResponse(age:number,duration:number,load:number,receiving:boolean,
                              boards:boolean,across:number,fore:number,side:number) {
  const phase=math.clamp(age/duration,0,1);
  const energy=math.clamp(load,.24,1.35);
  const hard=smooth(energy,.55,1.24);
  const pad=pulse(age,0,.068,.094,.213)*Math.min(1,energy);
  const drive=pulse(phase,.01,.17,.27,.68)*energy;
  const sink=pulse(phase,.005,.264,.337,.76)*energy;
  const hold=boards?pulse(phase,.065,.246,.62,.97):0;
  const tip=pulse(phase,.095,.34,.39,.78)*energy*(boards?.14:1);
  const catchEdge=pulse(phase,.34,.57,.60,.94)*energy*(boards?.21:1);
  const free=pulse(phase,.17,.38,.42,.67)*(boards?.09:1);
  // The receiving skate unloads, then lands under the displaced centre
  // of mass. Only after landing does the knee flex to arrest the fall.
  const land=receiving && !boards ? hard*pulse(phase,.445,.655,.685,.905):0;
  // A hard, unpinned check sends the receiver over the far runner.
  // A pinned skater has the glass to absorb part of that momentum.
  const brace=receiving?hard*pulse(phase,.075,.29,.45,.86)*(boards?.29:1):0;
  // Load travels from the hit shoulder into the far hip and only
  // then into the recovery skate. Keep the final weight transfer
  // independent of the short compression spike at contact.
  const recoil=boards?0:hard*pulse(phase,.16,.32,.38,.61);
  const post=receiving && !boards?hard*pulse(phase,.46,.64,.72,.96):0;
  const offset=receiving?-1:1;
  const lane=offset*across;
  const axis=offset*fore;
  // A glancing impact rolls around the contacting pad. A square
  // impact loads both edges and sends the trunk along the impulse.
  const roll=lane*(.43*drive+(receiving?.86:.23)*tip-.31*catchEdge)+.35*hold*across;
  const pitch=axis*(.52*drive+(receiving?.72:.17)*tip-.27*catchEdge);
  const turn=side*((receiving?.29:-.34)*drive-.085*hold)
             +across*((receiving?-.34:.1)*tip+.125*catchEdge);
  // The pad compresses first, then the rib cage rotates around it.
  // Time the first load in seconds (same contact for the pair), and
  // recovery relative to the duration of this skater's loss of balance.
  const strike=energy*pulse(age,.004,.099,.113,.226)*(1-smooth(phase,.68,1));
  const push=energy*pulse(phase,.053,.26,.38,.79);
  const escape=energy*pulse(phase,.32,.54,.63,.94);
  const resisted=(boards?.34:1)*(.57+.43*Math.abs(fore));
  const sweep=(.47+.53*Math.abs(fore))*side*(receiving?
    (.24*push-.15*escape)*resisted-.067*strike:
    -.178*push+.077*escape);
  const fold=receiving?
    (.072*strike+.133*push-.074*escape)*resisted+.048*hold:
    (.051*strike+.072*push-.034*escape)*(.55+.45*Math.abs(fore));
  const cant=lane*(.10*strike+(receiving?.183:.10)*push-.086*escape)*resisted;
  // With the shoulder stopped by the glass the hips can still move a
  // few centimetres. Keep the outside edge down during this transfer.
  const braceStep=receiving && !boards ? hard*pulse(phase,.21,.407,.461,.72):0;
  // The checker's trailing leg drives through before the receiver
  // posts. Decouple the two skate tracks on a glancing blow.
  const follow=receiving?0:pulse(phase,.035,.23,.39,.73)*energy;
  const postFoot=receiving?pulse(phase,.18,.39,.51,.84)*energy:0;
  const lag=(push-strike)*resisted;
  const base:ContactBase={
    side, set:Math.min(1,drive+.44*tip+.85*hold+.42*catchEdge),
    widen:Math.min(.10,.04*sink+.06*hold+.052*catchEdge+.024*land),
    // Post on the far edge. As the pads separate, pull the unloaded
    // inside foot back under the hip instead of reaching across both tracks.
    insideRecovery:receiving&&!boards?(.035*catchEdge+.044*land)*Math.abs(across):0,
    step:free*(receiving?.036+.071*hard:.021*hard)*(1-.77*land)+.039*braceStep,
    stagger:(boards?.63:1)*(.175*follow-.107*postFoot)+.068*hold,
    slide:offset*fore*(.118*tip+.052*catchEdge+.097*land+.041*braceStep),
    bank:math.clamp(roll-.24*land*lane,-1,1),
    catch:catchEdge,
  };
  return {
    pad,hold,drive,roll,pitch,turn,tip,catchEdge,land,brace,base,recoil,post,
    strike,push,escape,sweep,fold,cant,lag,braceStep,
    depth:Math.min(.15,.014*strike+(receiving?.09:.069)*sink+.05*hold+
      (receiving?.038*hard:.008)*tip+.041*catchEdge+.035*land),
    // A checker's driving leg extends while the other player drops over
    // his far edge. The post remains wide until the boot is down again.
    balance:lane*(.50*sink+(receiving?.53:.23)*tip-.24*catchEdge)+.23*hold*across,
  };
}

// A contested screen is a sequence of short steps. Start on two runners,
// push through the inside skate and use the free edge to regain the lane.
export function battleBase(across:number,press:number,drive:number,back:number,
                           walk:number,boxing:boolean|number,wall:number): ContactBase {
  const transfer=math.clamp(drive-back,-1,1);
  const step=Math.abs(walk)*(1-.39*wall);
  const post=typeof boxing==="boolean"?(boxing?press:0):boxing;
  return {
    side:math.clamp(across*1.6,-1,1),
    set:press,
    widen:Math.min(.113,.044*press+.029*post+.023*back+.023*wall),
    step:.091*step+.03*back,
    slide:.106*transfer+.097*step,
    stagger:.097*press+.075*drive-.054*back+.044*wall,
    bank:math.clamp(across*(.35*press+.51*transfer)+.40*walk,-1,1),
    catch:back,
  };
}

// One contact plane shared by both skaters. Following through carries the
// plane forward. Moving both pads *towards* one another after closing the
// gap would bury the checker's whole shoulder inside the other jersey.
export function padShift(gap:number,reach:number,checking:boolean,weight:number,hit:boolean,
                         impulse:number) {
  const press=math.clamp(weight,0,1)*(1-smooth(gap,hit?.99:.91,1.24));
  const plane=.5*gap+(checking?1:-1)*.047*impulse;
  const desired=plane-reach+.004*press;
  // Existing penetration also has to be corrected when the shove fades.
  const factor=desired<0?Math.max(press,1-smooth(gap,.84,1.02)):press;
  return math.clamp(desired,-.157,checking?.193:.155)*factor;
}

/** Separate the hand lanes *before* the pads meet. A pair closing head
 * on each leads with one shoulder and moves both gloves round the other
 * side. Keeping the shoulder through a small change of bearing prevents a
 * stick moving across the other player's arms when the skates cross. */
/** Compression is driven by relative approach. Two skaters coasting down
 * the wall at equal speed have no impact, but their jerseys can still drag
 * along one another. Keep a short recoil when the contact ends. */
export class PadFriction {
  shear=0;
  crush=0;
  private speed=0;
  private recoil=0;
  reset(){this.shear=this.crush=this.speed=this.recoil=0}
  step(dt:number,x:number,z:number,vx:number,vz:number,pressure:number){
    if(!(dt>0))return;
    if(!pressure && Math.abs(this.speed)+Math.abs(this.recoil)+Math.abs(this.shear)+Math.abs(this.crush)<.0002){
      this.reset();return;
    }
    const distance=Math.hypot(x,z);
    const load=distance>.08?(1-smooth(distance,.59,1.08))*math.clamp(pressure,0,1):0;
    const k=load/Math.max(.08,distance);
    const tangent=math.clamp((x*vz-z*vx)*k/3.2,-1,1);
    const closing=math.clamp((x*vx+z*vz)*k/3.6,0,1);
    for(let time=Math.min(dt,.1);time>0;time-=1/120){
      const h=Math.min(time,1/120);
      this.speed+=(378*(tangent-this.shear)-24*this.speed)*h;
      this.shear=math.clamp(this.shear+this.speed*h,-1,1);
      this.recoil+=(732*(closing-this.crush)-32*this.recoil)*h;
      this.crush=math.clamp(this.crush+this.recoil*h,-.15,1);
    }
  }
}

export class ContactGuard {
  x=0;
  z=0;
  gap=0;
  side=0;
  turn=0;
  weight=0;
  impulse=0;
  private bearingRate=0;
  private deflection=0;
  reset(){
    this.x=this.z=this.gap=this.side=this.turn=this.weight=this.impulse=0;
    this.bearingRate=this.deflection=0;
  }
  // Both skaters receive the same signed drive in the box-out basis.
  // Filter it once, so a change of possession cannot reverse the pads
  // by a full hand's width between two simulation samples.
  transfer(drive:number,dt:number){
    this.impulse=math.damp(this.impulse,math.clamp(drive,-1,1),20,dt);
    return this.impulse;
  }
  advance(x:number,z:number,mirror:number,available:number,dt:number,closing=0){
    if(dt<=0)return;
    const gap=Math.hypot(x,z);
    // At full stride, the last metre may take less than a tenth of a
    // second. Read the *closing* speed, not the skater's own velocity:
    // a pair chasing the same pass shouldn't turn away from one another.
    const approach=math.clamp(closing*.155,0,1.34);
    const close=gap>.12 && gap<1.46+approach;
    let steerX=0,steerZ=0;
    if(close){
      // On an oblique check the opponent crosses the skater's field
      // of view. Start switching shoulders before the gloves are
      // trapped between the two chests. Ignore discontinuous targets.
      const step=Math.atan2(this.z*x-this.x*z,this.x*x+this.z*z);
      this.bearingRate=Math.abs(step)<.41 && this.side?
        math.damp(this.bearingRate,math.clamp(step/dt,-8,8),22,dt):0;
      this.x=x/gap;this.z=z/gap;this.gap=gap;
      const advance=.112*this.bearingRate;
      steerX=this.x*Math.cos(advance)+this.z*Math.sin(advance);
      steerZ=this.z*Math.cos(advance)-this.x*Math.sin(advance);
      // On a direct approach choose a common physical side even if
      // players have opposite shooting hands.
      if(!this.side)this.side=Math.abs(this.x)>.17?Math.sign(this.x):mirror;
      if(steerX*this.side<-.47)this.side=-this.side;
    }else if(this.weight<.02)this.side=0;
    const target=close?available*(1-smooth(gap-approach,.91,1.36)):0;
    const theta=Math.acos(math.clamp(steerZ,-1,1));
    const switchBack=steerX*this.side<0?smooth(Math.abs(steerX),.12,.47):0;
    const steer=-this.side*target*math.clamp(1.34-theta,0,1.04)*(1-switchBack);
    const rate=target>this.weight?22:12;
    this.weight=math.damp(this.weight,target,rate,dt);
    if(this.weight<=.015)this.deflection=0;
    const delta=math.damp(this.turn,steer,rate,dt)-this.turn;
    this.turn+=math.clamp(delta,-7*dt,7*dt);
  }
  /** Steer the lower glove towards a free tangent as the upper hand
   * drops into a protected pocket. Keep the blade on the forehand for
   * a pass or carry; the contact hand-off only runs away from the puck. */
  lane(bearing:number){
    const amount=this.weight*smooth(this.z,-.21,.52);
    if(amount<.001)return bearing;
    const tangent=Math.atan2(this.x,this.z)-this.side*1.57;
    return math.lerp(bearing,math.clamp(tangent,-1.34,1.87),amount);
  }

  /** Resolve the last few degrees around the top glove. The clearance
   * pass is done after the puck-following wrist correction, when a heel
   * brought in close to a boot could otherwise cross the shin guard. */
  avoidSkates(heel:Point,toe:Point,targets:Point[],carrying:boolean,dt:number){
    const cost=(angle:number)=>{
      const sin=Math.sin(angle),cos=Math.cos(angle);
      const x=cos*heel.x+sin*heel.z,z=cos*heel.z-sin*heel.x;
      const tx=cos*toe.x+sin*toe.z-x,tz=cos*toe.z-sin*toe.x-z;
      const ty=toe.y-heel.y;
      const shaft=x*x+z*z+heel.y**2;
      const blade=tx*tx+tz*tz+ty*ty;
      let penalty=.013*angle*angle+.007*(angle-this.deflection)**2;
      for(const p of targets){
        const t=math.clamp((p.x*x+p.y*heel.y+p.z*z)/Math.max(.01,shaft),0,1);
        const distance=Math.hypot(p.x-t*x,p.y-t*heel.y,p.z-t*z);
        const s=math.clamp(((p.x-x)*tx+(p.y-heel.y)*ty+(p.z-z)*tz)/Math.max(.01,blade),0,1);
        const lip=Math.hypot(p.x-x-s*tx,p.y-heel.y-s*ty,p.z-z-s*tz);
        penalty+=Math.max(0,.195-distance,.209-lip)**2;
      }
      return penalty;
    };
    let best=cost(0),arc=0;
    if(best>.00003){
      for(let i=-5;i<=5;i++){
        const angle=i*(carrying?.061:.078),score=cost(angle);
        if(score<best){best=score;arc=angle}
      }
    }
    const target=math.damp(this.deflection,arc,arc?34:18,dt);
    this.deflection+=math.clamp(target-this.deflection,-6.8*dt,6.8*dt);
    return this.deflection;
  }
}

type Point={x:number;y:number;z:number};
