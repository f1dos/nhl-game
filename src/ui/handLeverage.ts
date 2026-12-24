import { MathUtils as M, Vector3 } from "three";

import type {RigInput} from "./hockeyRig";

// The draw animation continues through the torso. Either centre may
// already be receiving the loose puck before the sweep ends.
export function liveDrawGrip(input:Pick<RigInput,"bladeAim"|"receiving"|"hasPuck"|"liveDisc">, winner:boolean){
  return !!input.bladeAim && (!!input.receiving || input.hasPuck && (winner || !!input.liveDisc));
}

// Limit a new pickup on the target plane. Interpolating a steep
// previous shaft in 3D may send the blade below the ice and snap it
// back up as the grip changes. Leave the authored lift untouched.
export function sweepPickup(heel:Vector3, knob:Vector3, last:Vector3, radius:number, travel:number) {
  const scale=M.clamp((knob.y-heel.y)/Math.max(.35,-last.y),0,radius);
  const x=knob.x+last.x*scale,z=knob.z+last.z*scale;
  const dx=heel.x-x,dz=heel.z-z;
  const span=Math.hypot(dx,dz);
  if(span>travel){
    heel.x=x+dx*travel/span;
    heel.z=z+dz*travel/span;
  }
}

// Travel around the top glove on a cone. Linear interpolation across
// opposite sides of the body passes through vertical, changing bearing
// by 180 degrees in a single sample. Keep the requested playing height.
export function sweepBearing(previous:Vector3, desired:Vector3, radius:number, travel:number) {
  const horizontal = Math.hypot(desired.x,desired.z);
  if (horizontal < 1e-6 || Math.hypot(previous.x,previous.z) < 1e-6) return;
  const delta = Math.atan2(previous.z*desired.x - previous.x*desired.z,
                          previous.x*desired.x + previous.z*desired.z);
  const limit = travel / Math.max(.38, radius * horizontal);
  if (Math.abs(delta)<=limit) return;
  const bearing = Math.atan2(previous.x,previous.z) + M.clamp(delta,-limit,limit);
  desired.x = Math.sin(bearing)*horizontal;
  desired.z = Math.cos(bearing)*horizontal;
}

// The last step of a two-handed solve. The first fit is only a target:
// shoulder turn, butt easing and the floor solve can all change the line.
// Spend the slide budget once, including when a second solve grounds the toe.
export function slideStation(previous:number|undefined,request:number,dt:number){
  return previous===undefined ? request :
    M.clamp(request,previous-1.55*dt,previous+1.32*dt);
}

// Place the upper palm where BOTH elbows can still bend. Moving the butt
// moves the guide less than one for one, because the blade stays planted.
// Work in the shooter's frame so the same constraints apply to both sides.
export function seatGuide(butt:Vector3,heel:Vector3,near:Vector3,far:Vector3,
  inner:number,outer:number,reach:number,offset:Vector3,span:number,engaged:number,ceiling=Infinity){
  const axis=new Vector3(),error=new Vector3();
  // Keep a small reserve for the last few degrees of roll at the ice.
  const limit=reach-.014;
  butt.y=Math.min(ceiling,butt.y);
  for(let i=0;i<7;i++){
    axis.subVectors(heel,butt);
    const length=axis.length();
    if(length<.001)break;
    axis.multiplyScalar(1/length);
    error.subVectors(butt,far).add(offset).addScaledVector(axis,span-offset.dot(axis));
    const d=error.length();
    if(d<=limit+.0002)break;
    // Against the boards the easy vertical solution would put the knob
    // beside the player's ear. Close the remaining reach in the ice plane.
    const flat=Math.max(.08,Math.hypot(error.x,error.z));
    const horizontal=error.y<0 && butt.y>=ceiling-.001;
    if(horizontal)error.y=0;
    const gain=horizontal ? Math.min(3,d*d/(flat*flat)) : 1;
    error.multiplyScalar((limit/d-1)*engaged*gain);
    const along=error.dot(axis);
    const leverage=Math.min(.65,span/Math.max(.1,length-span));
    butt.addScaledVector(error,1+leverage).addScaledVector(axis,-along*leverage);
    butt.sub(near).clampLength(inner,outer).add(near);
    butt.y=Math.min(ceiling,butt.y);
  }
}

// The free blade follows a moving skater. Ease sudden changes of bearing
// in rink space, excluding the player's translation. A live reception,
// pass or shot always takes precedence over this anticipatory movement.
export class BladeApproach {
  private at=new Vector3();
  private velocity=new Vector3();
  private readonly previous=new Vector3();
  private correcting=false;
  private change=new Vector3();
  private started=false;
  reset(){this.started=false;this.correcting=false}
  // Recover a loose puck from the previous rendered blade, not from the
  // simulation's idealised reach. A crease dig can start on the opposite
  // side of that target. The disc remains independent until the trap.
  cushion(edge:Vector3, origin:Vector3, dt:number, seat:NonNullable<RigInput["liveDisc"]>){
    const fromX=this.started?origin.x+this.at.x:edge.x;
    const fromZ=this.started?origin.z+this.at.z:edge.z;
    const dx=seat.x-fromX,dz=seat.z-fromZ,d=Math.hypot(dx,dz);
    const phase=seat.catchPhase??1;
    const reach=dt>0 && this.started ? Math.min(1,dt/Math.max(.001,(.93-phase)*.1),9*dt/Math.max(d,.001)) : 1;
    const gain=reach*M.clamp(1-.038/Math.max(.001,d),0,1);
    edge.x=fromX+gain*dx;edge.z=fromZ+gain*dz;
    edge.y=M.clamp(edge.y,.035,.051);
  }
  follow(edge:Vector3, origin:Vector3, dt:number, live:boolean){
    this.previous.copy(this.at);
    const step=this.change.subVectors(edge,origin).sub(this.at);
    this.correcting=false;
    step.y=0;
    if(!this.started || dt<=0 || dt>.08 || step.lengthSq()>1.44){
      this.velocity.setScalar(0);
    }else{
      const demand=step.divideScalar(dt);
      if(!live){
        this.correcting=true;
        const scale=M.smoothstep(demand.distanceTo(this.velocity),3,14);
        demand.lerp(this.velocity,scale*Math.exp(-dt*25)).clampLength(0,6.6);
        edge.x=origin.x+this.at.x+demand.x*dt;
        edge.z=origin.z+this.at.z+demand.z*dt;
      }
      this.velocity.copy(demand).clampLength(0,10.5);
    }
    this.at.subVectors(edge,origin);
    this.started=true;
  }

  // The guide glove's clearance solve can add a second swing after the
  // first pass. Give both solves one travel limit and remember the real
  // heel, without slowing the live pass, strike or puck contact.
  settle(edge:Vector3,origin:Vector3,dt:number){
    if(!this.correcting)return false;
    const move=this.change.subVectors(edge,origin).sub(this.previous);
    move.y*=.62;
    const limited=move.lengthSq()>(6.6*dt)**2;
    if(limited)move.setLength(6.6*dt);
    move.y/=.62;
    if(limited)edge.copy(this.previous).add(origin).add(move);
    this.at.subVectors(edge,origin);
    this.velocity.copy(move).divideScalar(dt);
    this.velocity.y=0;
    return limited;
  }
}

// All distances in the shooter's frame. The lower hand slides along the
// shaft while the top hand leads the turn. Smoothing here is in seconds,
// independent of the number of IK corrections and of render quality.
export class HandExchange {
  guide=0;
  roll=0;
  cover=0;
  wall=0;
  private readTime=0;
  private recover=0;
  private speed=0;
  private range?:number;
  private opponentGap?:number;
  private approach=0;
  closing=0;

  // Release fingers first, swing the arm, then turn the palm into the
  // socket ahead of the actual catch. Limit acceleration during a reversal.
  exchangeGrip(at:number, goal:number, dt:number, urgent:boolean, prepared:boolean):number {
    if(dt<=0)return at;
    // Substep the finger release so a 30 Hz frame doesn't take twice
    // the first step of a 60 Hz one. Never integrate over a cut.
    if(dt>1/90){
      const seconds=Math.min(.1,dt),n=Math.ceil(120*seconds);
      for(let i=0;i<n;i++)at=this.exchangeGrip(at,goal,seconds/n,urgent,prepared);
      return at;
    }
    const rate=urgent ? 7.5 : prepared ? 5.85 : 4.25;
    this.closing=M.damp(this.closing,goal<at-.015 ? 1:0,urgent?29:19,dt);
    const diff=goal-at;
    const target=M.clamp(diff*(diff>0?7:21),-rate,4.35);
    const accel=(urgent?117:prepared?74:49)*dt;
    this.speed=M.clamp(target,this.speed-accel,this.speed+accel);
    if(this.speed*diff<0)this.speed=0;
    const next=at+this.speed*dt;
    if(Math.abs(this.speed*dt)>=Math.abs(diff)){
      this.speed=0;
      return goal;
    }
    return next;
  }

  // The cradle starts closing before the fingers. Approach the higher
  // part of the handle on the way back and slide down after contact.
  // Keep the lift-off path distinct so a reversal never teleports a hand.
  recovery(free:number) {
    const open=M.smoothstep(free,.055,.94);
    const phase=M.clamp((free-.055)/.885,0,1);
    // Initial reach is led by the elbow. Ease out only at the shaft:
    // a second ease-in here delayed the hand and then doubled its speed.
    const travel=M.lerp(open,phase*phase*(1.71-.71*phase),this.closing);
    const align=Math.max(0,travel-.94*this.closing*travel*(1-travel));
    return {travel:Math.max(0,travel),align,slide:.058*this.closing*M.smoothstep(free,.025,.27)};
  }

  reset(){
    this.opponentGap=undefined;
    this.guide=this.roll=this.cover=this.wall=this.readTime=this.recover=0;
    this.closing=this.speed=this.approach=0;
    this.range=undefined;
  }

  update(dt:number, input:RigInput, yaw:number, side:number, cushion:number,
         forecheck:boolean, drive:number, press:number){
    const x=(input.bladeAim?.x??input.puckX)-input.x,z=(input.bladeAim?.z??input.puckZ)-input.z;
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const across=side*(x*c-z*s), ahead=x*s+z*c;
    const distance=Math.hypot(x,z);
    const carrying=input.hasPuck || input.receiving;
    // Recover the lower glove before the pass enters the reach circle.
    // The projected gap is only a cue to prepare, never to claim possession.
    const gapToPuck=Math.hypot(input.puckX-input.x,input.puckZ-input.z);
    const closing=this.range!==undefined && dt>.0001 ? M.clamp((this.range-gapToPuck)/dt,0,24):0;
    this.range=gapToPuck;
    const aheadTime=input.nearBoards?.18:.265;
    const anticipate=forecheck && ahead>0 && closing>1.5 && gapToPuck-aheadTime*closing<1.6 &&
      (!input.nearBoards || ahead>.52*gapToPuck);
    this.approach=anticipate?.18:Math.max(0,this.approach-dt);
    const through=carrying ? 1-M.smoothstep(across,-.38,.29) : 0;
    const tight=1-M.smoothstep(distance,.56,1.04);
    const extend=M.smoothstep(Math.max(ahead,Math.abs(across)),.64,1.22);
    const feed=input.passDelivery;
    const slide=feed ? -.049*feed.wind+.039*feed.drive :
      carrying ? .054*extend-.047*tight-.038*through+.021*(input.stroke??0) :
      input.expectingPass ? .027 : 0;
    const target=M.clamp(slide-.072*cushion-.023*press,-.095,.056)*(1-drive);
    this.guide=M.damp(this.guide,target,feed || cushion>.12 ? 24:15,dt);
    this.roll=M.damp(this.roll,through*(1-drive),16,dt);

    // Take the passing lane on the top hand. The gap is projected a
    // fraction of a second ahead to leave time to re-grip before contact.
    const gap=input.challengeGap;
    // On a closing check both gloves must be on the shaft before the
    // shoulder takes the load. A lateral fly-by must not trigger a reset.
    const delta=gap!==undefined && this.opponentGap!==undefined && dt>.0001 ?
      M.clamp((this.opponentGap-gap)/dt,0,9):0;
    this.opponentGap=gap;
    const imminent=gap!==undefined && gap<3.25 && delta>1.5 && gap-.205*delta<1.45 &&
      ahead>-.1 && distance<4;
    const incoming=(input.challengeClearance??gap??Infinity)<1.46 || imminent;
    const brace=input.padContact || input.loadCheck || input.brace || press>.18;
    this.recover=brace || (incoming && !input.nearBoards) ? .24 : Math.max(0,this.recover-dt);
    // Shielding along the boards uses a short extension. Once pressure
    // releases, the player can resume it sooner than an open-ice poke.
    if(input.nearBoards && !brace)this.recover=Math.min(.11,this.recover);
    const available=!this.gathering && forecheck && !input.dig && !input.brace && !input.loadCheck &&
      !input.showingStick && !input.expectingPass && !carrying && !feed && !input.strike;
    const screen=available && gap!==undefined && gap>(this.cover>.36?1.64:2.08) &&
      gap<5.35 && ahead>.42*distance && distance>1.52;
    const shield=available && input.nearBoards && gap!==undefined &&
      gap>1.09 && gap<2.32 && distance>1.33 && across<-.26 && ahead>-.15;
    this.readTime=screen || shield ? Math.min(.25,this.readTime+dt) : 0;
    const ready=M.smoothstep(this.readTime,.074,.18);
    this.cover=M.damp(this.cover,screen && !shield?ready:0,screen?14:22,dt);
    this.wall=M.damp(this.wall,shield?ready:0,shield?16:23,dt);
    return ready;
  }

  get gathering(){return this.recover>0 || this.approach>0;}
}

// Keep the guide below and in front of the upper glove on a check. The
// shoulder frame mirrors with the skater. Only a stick without a puck may
// leave its playing line. The final rigid-length solve sets blade height.
export function braceHandle(butt:Vector3, heel:Vector3, top:Vector3, guide:Vector3, amount:number){
  const across=guide.clone().sub(top);
  across.y=0;
  if(across.lengthSq()<.001 || amount<=0)return;
  across.normalize();
  const front=new Vector3(-across.z,0,across.x);
  const mid=top.clone().lerp(guide,.5);
  const hand=butt.clone().sub(mid);
  const lateral=hand.dot(across),depth=hand.dot(front);
  const ray=heel.clone().sub(butt);
  const side=ray.dot(across),forward=ray.dot(front);
  const distance=Math.hypot(side,forward);
  // Slide across the ribs before rotating the shaft. With straight arms
  // a trailing blade would otherwise point both wrists into the sternum.
  butt.addScaledVector(across,(M.clamp(lateral,-.23,-.063)-lateral)*amount);
  butt.addScaledVector(front,(M.clamp(depth,.28,.39)-depth)*amount);
  butt.y=M.lerp(butt.y,M.clamp(butt.y,mid.y-.32,mid.y-.205),amount);
  if(distance<.001)return;
  const yaw=Math.atan2(side,forward);
  const turn=M.lerp(yaw,M.clamp(yaw,.12,1.36),amount);
  heel.x=butt.x+distance*(Math.sin(turn)*across.x+Math.cos(turn)*front.x);
  heel.z=butt.z+distance*(Math.sin(turn)*across.z+Math.cos(turn)*front.z);
}

// Work in the moving shoulder plane. A short drag can pass under the
// centre of the chest, where picking a side from the puck alone inverts
// both arms. Reserve the top-hand lane and solve the remaining height
// from the rigid lever with a small allowance for the taped end.
export function carryPocket(knob:Vector3, centre:Vector3, outside:Vector3, front:Vector3,
                            heel:Vector3, radius:number, hands:Pick<HandExchange,"roll"|"guide">, strength:number){
  const reach=heel.clone().sub(centre);
  const ahead=reach.dot(front), side=reach.dot(outside);
  const depth=.198+.133*M.smoothstep(ahead,.15,.86)+.018*hands.roll;
  const preferred=centre.y-.267-.11*hands.guide;
  const remaining=(radius-.033)**2-(ahead-depth)**2;
  const width=M.clamp(side+Math.sqrt(Math.max(.04,remaining-(preferred-heel.y)**2)),.21,.391);
  const height=Math.sqrt(Math.max(.01,remaining-(width-side)**2));
  const target=reach.copy(centre).addScaledVector(outside,width).addScaledVector(front,depth);
  target.y=M.clamp(heel.y+height,centre.y-.365,centre.y-.112);
  knob.lerp(target,strength);
}

// Restore blade lie after the shoulders have changed the shaft angle.
// Only roll around the shaft. If the toe cannot lie flat on a steep
// drag, choose the closest safe roll without flipping the glove.
export function settleBlade(shaft:Vector3, toe:Vector3) {
  // Both edges matter: a raised toe on a catch misses a low puck just
  // as a buried toe would lever the heel into the air. Flip the test,
  // not the handedness of the stick, to use the nearer roll in both cases.
  const side=toe.y>0 ? -1 : 1;
  const axial=shaft.dot(toe)*side;
  const a=toe.y*side-shaft.y*axial, b=(shaft.z*toe.x-shaft.x*toe.z)*side;
  const r=Math.hypot(a,b);
  if(r<.012 || Math.abs(toe.y)<=.025)return 0;
  const phase=Math.atan2(b,a);
  const limit=Math.acos(M.clamp((-shaft.y*axial-.025)/r,-1,1));
  return Math.sign(phase)*M.clamp(Math.abs(phase)-limit,0,.72)*M.smoothstep(Math.abs(b),.005,.075);
}

// Distances between glove centres, in rig metres. Contact and a reception
// shorten the lever. A pass sets the guide hand before the blade accelerates.
export function handleSpan(carry:number, reach:number, fold:number, press:number,
                           pass:number, draw:number, drive:number, powerSpan:number) {
  const cradle=.393+.055*carry+.016*reach-.018*fold;
  const guide=M.lerp(cradle,.449,pass);
  const loaded=M.lerp(guide,powerSpan,drive);
  return M.lerp(loaded,.455,draw)-.067*press*(1-.63*drive);
}

// Solve the length from the blade back to the butt, in shoulder space.
// The GLB is mirrored at the root, so +across is always the blade side.
// A toe drag rolls the top hand across the chest before the lower hand
// changes lanes. Avoid choosing a side on the sign of a single frame.
export function setHandleLane(knob:Vector3, top:Vector3, bottom:Vector3,
                              blade:Vector3, length:number, weight:number, wind:number) {
  const centre=top.clone().lerp(bottom,.5);
  const across=bottom.clone().sub(top);
  across.y=0;
  across.normalize();
  const front=new Vector3(-across.z,0,across.x);
  const delta=blade.clone().sub(centre);
  const side=delta.dot(across);
  const back=1-M.smoothstep(side,-.53,.22);
  const reach=M.smoothstep(delta.dot(front),.55,1.25);
  const wide=M.smoothstep(side,.55,1.12);
  // Carry a short touch beside the skate by moving the butt out beyond
  // the ribs. Keeping the shoulder fixed here collapses the lever.
  const inside=(1-M.smoothstep(Math.hypot(side,delta.dot(front)),.32,.82))*(1-wind);
  const target=centre.clone().addScaledVector(across,
    -.257+.493*back+.12*wide+.055*reach-.095*wind-.128*inside*(1-2*back))
    .addScaledVector(front,.19+.128*reach+.083*back+.055*wide-.04*inside);
  const dx=blade.x-target.x,dz=blade.z-target.z;
  const h=Math.sqrt(Math.max(0,length*length-dx*dx-dz*dz));
  target.y=M.clamp(blade.y+.026+h,centre.y-.207-.046*wind,centre.y-.142+.079*wind+.065*inside);
  knob.lerp(target,weight);
}

// The two shoulder-to-wrist reach spheres must contain points on the same
// line. Move the butt, never the puck. Re-evaluate the line after each
// correction; for a short drag it can change considerably in one step.
export function fitHandle(knob:Vector3, shoulder:Vector3, lead:Vector3, axis:Vector3,
                          end:Vector3|undefined, gap:number, radius:number, weight:number) {
  const low=new Vector3(), shift=new Vector3();
  const topReach=radius*.988;
  for(let i=0;i<3;i++){
    if(end)axis.subVectors(end,knob).normalize();
    low.copy(knob).addScaledVector(axis,gap).sub(shoulder);
    const d=low.length();
    if(d<=radius+.001)break;
    // The top elbow needs a bend to pull through release. The guide
    // elbow can extend further, but not lock to compensate for the stick.
    shift.copy(low).multiplyScalar(-Math.min(.075,(d-radius)*1.13)*weight/d);
    knob.add(shift);
    shift.subVectors(knob,lead);
    if(shift.lengthSq()>topReach*topReach)knob.copy(lead).add(shift.setLength(topReach));
  }
}

// Fit a short release with the whole forearm. A backhand with both
// elbows locked would force the top wrist into reverse extension.
// Reserve room for the guide glove before the final blade correction.
export function releasePocket(want:Vector3, upper:Vector3, other:Vector3, target:Vector3,
                              reverse:boolean, weight:number){
  const across=other.clone().sub(upper);
  across.y=0;across.normalize();
  const front=new Vector3(-across.z,0,across.x);
  const local=want.clone().sub(upper);
  const cross=local.dot(across),lead=local.dot(front);
  if(reverse){
    const crowd=M.smoothstep(local.length(),.42,.66)*weight;
    want.addScaledVector(across,-Math.max(0,cross-.246)*crowd);
    want.addScaledVector(front,-Math.max(0,lead-.322)*crowd);
    want.y-=Math.max(0,local.y+.074)*crowd;
  }else{
    // Keep the butt on the outside of the upper pad on a jammed snap.
    // The correction fades as the blade moves away from the skates.
    const short=1-M.smoothstep(Math.hypot(want.x-target.x,want.z-target.z),.43,.79);
    want.addScaledVector(across,-M.clamp(cross+.115,0,.18)*short*weight);
  }
  // With the puck under the skates, keep the taped end to one side
  // of the face rather than driving it backwards towards the helmet.
  const tail=want.clone().sub(target).normalize();
  const overhang=M.clamp(1.48-want.distanceTo(target),0,.41);
  const high=want.clone().addScaledVector(tail,overhang).sub(upper);
  const middle=across.dot(other.clone().sub(upper))*.5;
  const near=1-M.smoothstep(Math.abs(high.dot(across)-middle),.08,.245);
  const shield=weight*near*M.smoothstep(high.y,-.18,.025);
  want.addScaledVector(front,shield*M.clamp(.318-high.dot(front),0,.14));
}

// The skating and contact targets can be closer than a full stick. Solve
// on the sphere about the blade, in the unmirrored shoulder frame. The
// shoulder limits the arc, not the length of the stick. When the puck is
// under the chest, make room in front of the pads instead of raising the
// taped end into the visor.
export function endGrip(wrist:Vector3, upper:Vector3, other:Vector3, edge:Vector3,
                        radius:number, reach:number, pull:number, guideReach:number){
  const across=other.clone().sub(upper);
  across.y=0;across.normalize();
  const front=new Vector3(-across.z,0,across.x);
  const opening=M.smoothstep(pull,.008,.30);
  const local=wrist.clone().sub(upper);
  const near=1-M.smoothstep(Math.hypot(edge.x-upper.x,edge.z-upper.z),.27,.85);
  const depth=local.dot(front);
  // Lead with the hands when the lower end crosses under the body.
  // Choose the arc from the incoming wrist instead of switching sides
  // at the vertical, where a horizontal bearing becomes ill-conditioned.
  wrist.addScaledVector(front,opening*M.clamp(.235+.39*near-depth,0,.24));
  const arm=new Vector3(),ray=new Vector3();
  if(guideReach){
    arm.copy(wrist).lerp(edge,.26).sub(other);
    const length=arm.length();
    if(length>guideReach)wrist.addScaledVector(arm,(guideReach/length-1)*.52);
  }
  // A puck out front lets the elbow open beside the ribs. Keeping the
  // elbow tucked here makes the wrist fold up alongside the ear. With
  // the blade under the body, guide the knob across the chest instead.
  if(opening>0){
    arm.subVectors(edge,upper);
    const ahead=M.smoothstep(arm.dot(front),.24,.61);
    const climb=edge.y+radius*(wrist.y-edge.y)/Math.max(.001,wrist.distanceTo(edge))-upper.y;
    const weight=opening*M.smoothstep(climb,-.34,.01);
    const cross=M.smoothstep(-arm.dot(across),-.66,-.13);
    const lateral=M.lerp(.48*cross,-.26,ahead);
    const clearance=M.lerp(.60,.015,ahead);
    wrist.addScaledVector(across,weight*(lateral-local.dot(across)));
    wrist.addScaledVector(front,weight*(clearance-arm.subVectors(wrist,upper).dot(front)));
    wrist.y=M.lerp(wrist.y,upper.y-.185,weight);
  }
  wrist.sub(upper).clampLength(.39*reach,reach).add(upper);
  // Exact intersection of the stick sphere and the upper reach cone.
  ray.subVectors(upper,edge);
  const d=ray.length();
  if(d<1e-5)return wrist;
  ray.divideScalar(d);
  arm.subVectors(wrist,edge).normalize();
  const min=M.clamp((radius*radius+d*d-reach*reach)/(2*radius*d),-1,1);
  const projection=arm.dot(ray);
  if(projection<min){
    arm.addScaledVector(ray,-projection);
    if(arm.lengthSq()<1e-10)arm.copy(front).addScaledVector(ray,-front.dot(ray));
    arm.setLength(Math.sqrt(Math.max(0,1-min*min))).addScaledVector(ray,min);
  }
  return wrist.copy(edge).addScaledVector(arm,radius);
}

// The pole of the elbow is ambiguous when the receiver bends over a
// puck. Reserve a lane in front of the visor before the arm IK runs.
// All points use the unmirrored upper-body frame. The blade stays the
// centre of rotation, including on a backhand and on a blocked shot.
export function clearGrip(wrist:Vector3, upper:Vector3, other:Vector3, head:Vector3,
                          edge:Vector3, radius:number, reach:number, guideReach:number, freeEdge:boolean) {
  const away=wrist.distanceTo(head);
  const height=wrist.y-head.y;
  // A low glove can pass under the chin. Above it, also allow for the
  // segment of handle below the palm passing through the cage.
  const exposed=1-M.smoothstep(away,.20,.335);
  const high=M.smoothstep(height,-.19,.04);
  const weight=Math.max(exposed,high*(1-M.smoothstep(away,.29,.49)),freeEdge ? high*.68 : 0);
  // Between touches there is no need to pin the blade beneath a
  // crouching player. Let it lead on the ice, keeping the lie shallow.
  if(freeEdge && high>0){
    const dx=edge.x-wrist.x,dz=edge.z-wrist.z;
    const d=Math.hypot(dx,dz);
    const drop=Math.max(0,head.y-.21-edge.y);
    const length=Math.sqrt(Math.max(0,radius*radius-drop*drop));
    if(length>d && d>.05){
      const step=Math.min(.235,length-d)*high*M.smoothstep(d,.05,.38)/d;
      edge.x+=step*dx;edge.z+=step*dz;
    }
  }
  const u=wrist.clone().sub(edge).normalize();
  const center=other.clone().sub(edge);
  const station=M.clamp(radius-center.dot(u),.228,.45);
  const lowLength=radius-station;
  const near=guideReach>0 && center.distanceToSquared(u.clone().multiplyScalar(lowLength))>(guideReach-.035)**2;
  if(!near && !weight && height<-.075)return wrist;
  const across=other.clone().sub(upper);across.y=0;across.normalize();
  const front=new Vector3(-across.z,0,across.x);
  const delta=new Vector3();
  if(weight){
    // Lead with the front of the glove, rather than choosing a new side
    // of the head when the bearing crosses zero.
    delta.subVectors(wrist,head);
    const depth=delta.dot(front);
    const lateral=delta.dot(across);
    const aim=wrist.clone().addScaledVector(front,M.clamp(.33-depth,0,.52));
    aim.addScaledVector(across,M.clamp(lateral,-.17,.17)*.65);
    aim.y=Math.min(aim.y,head.y-.21);
    u.lerp(aim.sub(edge).normalize(),weight).normalize();
  }
  // On a loaded blade the heel cannot move out from under the skater.
  // Open the stick across the chest instead. The knob must move on a
  // circle about the contact, with enough space in front of the pads.
  const rise=edge.y+radius*u.y-head.y+.09;
  if(!freeEdge && rise>0){
    const dy=M.clamp(head.y-.09-edge.y,0,radius);
    const flat=Math.sqrt(Math.max(0,radius*radius-dy*dy));
    const side=u.dot(across),depth=u.dot(front);
    const space=delta.subVectors(head,edge).dot(front)+.055;
    const z=M.clamp(Math.max(space,flat*depth/Math.max(1e-5,Math.hypot(side,depth))),-flat,flat);
    const x=Math.sign(side)*Math.sqrt(Math.max(0,flat*flat-z*z));
    delta.copy(front).multiplyScalar(z).addScaledVector(across,x);
    delta.y=dy;
    // Ease in on a near-vertical shaft. Do not select a new side of
    // the body when the horizontal bearing is ambiguous.
    const load=M.smoothstep(Math.hypot(side,depth),.025,.17)*M.smoothstep(Math.abs(side),0,.14);
    const next=delta.addScaledVector(u,-radius).clampLength(0,.22).multiplyScalar(load/radius).add(u).normalize();
    const gap=next.clone().multiplyScalar(radius).add(edge).distanceTo(head);
    u.lerp(next,M.smoothstep(gap,.215,.26)).normalize();
  }
  // Each arm defines a spherical cap on the allowed stick arc. Project
  // onto both, allowing the guide glove to slide to its nearest station.
  const project=(point:Vector3,length:number,limit:number)=>{
    const d=point.length();
    if(d<1e-6)return;
    const min=M.clamp((length*length+d*d-limit*limit)/(2*length*d),-1,1);
    const n=delta.copy(point).divideScalar(d),along=n.dot(u);
    if(along>=min)return;
    u.addScaledVector(n,-along);
    if(u.lengthSq()<1e-10)u.copy(front).addScaledVector(n,-front.dot(n));
    u.setLength(Math.sqrt(Math.max(0,1-min*min))).addScaledVector(n,min);
  };
  const top=upper.clone().sub(edge);
  for(let i=0;i<3;i++){
    if(guideReach>0)project(center,M.clamp(center.dot(u),radius-.45,radius-.228),guideReach-.046);
    project(top,radius,reach);
  }
  wrist.copy(edge).addScaledVector(u,radius);
  // A fully folded elbow has a minimum reach as well. A straight radial
  // clamp here pushes the handle off the puck. Move around the circle
  // shared by the shoulder and blade spheres, preferring the front of the
  // pads when the second arm is already near full extension.
  const inside=.385*reach;
  if(wrist.distanceToSquared(upper)<inside*inside){
    const d=top.length();
    if(d>1e-5){
      const t=M.clamp((radius*radius+d*d-inside*inside)/(2*d),-radius,radius);
      const n=top.divideScalar(d);
      const centre=delta.copy(n).multiplyScalar(t).add(edge);
      const tangent=wrist.sub(centre);
      tangent.addScaledVector(n,-tangent.dot(n));
      const open=front.addScaledVector(n,-front.dot(n)).normalize();
      const depth=tangent.dot(open);
      if(near || depth<.06){
        const steer=near?.16:.09;
        tangent.addScaledVector(open,Math.max(0,steer-depth));
      }
      if(tangent.lengthSq()<1e-10){
        tangent.crossVectors(n,Math.abs(n.y)<.9?new Vector3(0,1,0):new Vector3(1,0,0));
      }
      tangent.setLength(Math.sqrt(Math.max(0,radius*radius-t*t))).add(centre);
    }
  }
  if(freeEdge && weight>0){
    // If the blade has no live contact, shorten the pitch instead of
    // allowing a vertical stick to come up through the player's head.
    const cap=Math.min(upper.y-.065,head.y-.155);
    const excess=wrist.y-cap;
    if(excess>0){
      const flat=delta.subVectors(edge,wrist);flat.y=0;
      const d=flat.length();
      const push=M.smoothstep(d,.12,.43)*M.smoothstep(excess,0,.135);
      wrist.y-=push*Math.min(.255,excess);
      const dy=wrist.y-edge.y;
      flat.setLength(Math.sqrt(Math.max(0,radius*radius-dy*dy)));
      edge.x=wrist.x+flat.x;edge.z=wrist.z+flat.z;
    }
  }
  return wrist;
}

// Bias the elbow around the shoulder-palm axis. The bend angle and both
// segment lengths stay fixed. This is the degree of freedom that lets
// the knuckles face the shaft instead of turning just the wrist.
export function wrapElbow(bend:Vector3, arm:Vector3, rod:Vector3,
                          foreLength:number, along:number, radius:number, top:boolean) {
  const component=rod.dot(arm);
  const sine=Math.sqrt(Math.max(0,1-component*component));
  if(radius*sine<.024 || bend.lengthSq()<1e-7)return;
  // Rest angles between the forearm and stick in the two glove sockets.
  const goalCos=top?.45:-.01;
  const goal=M.clamp((along*component-foreLength*goalCos)/(radius*sine),-.98,.98);
  const perp=rod.clone().addScaledVector(arm,-component).normalize();
  bend.normalize();
  const current=M.clamp(bend.dot(perp),-1,1);
  const s=arm.dot(perp.cross(bend));
  const delta=Math.acos(goal)-Math.acos(current);
  const weight=M.smoothstep(radius*sine,.024,.10)*M.smoothstep(Math.abs(s),.01,.26);
  bend.applyAxisAngle(arm,Math.sign(s)*M.clamp(delta,-.72,.72)*weight);
}
