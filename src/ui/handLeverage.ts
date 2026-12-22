import { MathUtils as M, Vector3 } from "three";

import type {RigInput} from "./hockeyRig";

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

// All distances in the shooter's frame. The lower hand slides along the
// shaft while the top hand leads the turn. Smoothing here is in seconds,
// independent of the number of IK corrections and of render quality.
export class HandExchange {
  guide=0;
  roll=0;
  cover=0;
  wall=0;
  private readTime=0;

  reset(){
    this.guide=this.roll=this.cover=this.wall=this.readTime=0;
  }

  update(dt:number, input:RigInput, yaw:number, side:number, cushion:number,
         forecheck:boolean, drive:number, press:number){
    const x=(input.bladeAim?.x??input.puckX)-input.x,z=(input.bladeAim?.z??input.puckZ)-input.z;
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const across=side*(x*c-z*s), ahead=x*s+z*c;
    const distance=Math.hypot(x,z);
    const carrying=input.hasPuck || input.receiving;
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
    // quarter second ahead, leaving time to re-grip before contact.
    const gap=input.challengeGap;
    const available=forecheck && !input.dig && !input.brace && !input.loadCheck &&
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
