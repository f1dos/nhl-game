const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(v,hi));
const smooth=(v:number,lo:number,hi:number)=>{
  const t=clamp((v-lo)/(hi-lo),0,1);
  return t*t*(3-2*t);
};
const damp=(value:number,target:number,rate:number,dt:number)=>value+(target-value)*(1-Math.exp(-rate*dt));

/** Runner loading is a function of the path. Looking across the ice or
 * reaching for a pass can rotate the skater without bending his trajectory. */
export class SkatingEdges {
  private ready=false;
  private x=0;
  private z=0;
  private braking=false;
  private side=1;
  private backward=false;
  private aim=0;
  private pivot=0;
  private lastCourse=0;
  private turnSpeed=0;
  private lastYaw=0;
  private tracking=false;
  private lastX=0;
  private lastZ=0;
  yawStep=0;
  travelX=0;
  travelZ=0;
  /** Motion of the path in the skater's local (possibly mirrored) frame. */
  course=0;
  /** Weight of the two-foot stop, including the settle after deceleration. */
  plant=0;
  brakingYaw=0;
  openToe=0;
  liftLeft=0;
  liftRight=0;
  bank=0;
  skid=0;
  coast=0;
  reverse=0;
  reset(){
    this.ready=this.braking=false;
    this.tracking=false;
    this.x=this.z=this.bank=this.skid=this.coast=this.reverse=0;
    this.side=1;
    this.backward=false;
    this.aim=this.pivot=this.course=this.openToe=this.lastCourse=0;
    this.turnSpeed=0;
    this.lastYaw=this.yawStep=0;
    this.travelX=this.travelZ=0;
    this.liftLeft=this.liftRight=0;
    this.plant=this.brakingYaw=0;
  }
  advance(vx:number,vz:number,yaw:number,mirror:number,braking:boolean,pressure:number,dt:number,
          bodyYaw=yaw,track?:{x:number;z:number}){
    if(dt<=0)return;
    // On a cut the simulation reports the end-of-tick velocity, while
    // the skates are still midway through the preceding movement. Fit the
    // steel to the displayed path when it is a plausible continuation.
    const raw=Math.hypot(vx,vz);
    if(track){
      const dx=(track.x-this.lastX)/dt,dz=(track.z-this.lastZ)/dt;
      if(this.tracking&&raw>1){
        const ratio=Math.hypot(dx,dz)/raw;
        const ride=.78*smooth(ratio,.32,.82)*(1-smooth(ratio,1.28,1.87));
        vx+=(dx-vx)*ride;vz+=(dz-vz)*ride;
      }
      this.lastX=track.x;this.lastZ=track.z;
    }
    this.tracking=!!track;
    const c=Math.cos(yaw),s=Math.sin(yaw);
    if(!this.ready){
      this.x=vx;this.z=vz;this.ready=true;
      this.lastCourse=Math.atan2((c*vx-s*vz)*mirror,s*vx+c*vz);
      this.lastYaw=bodyYaw;
    }
    const yawChange=bodyYaw-this.lastYaw;
    this.yawStep=Math.atan2(Math.sin(yawChange),Math.cos(yawChange))*mirror;
    this.lastYaw=bodyYaw;
    const bx=Math.cos(bodyYaw),bz=Math.sin(bodyYaw);
    this.travelX=(vx*bx-vz*bz)*mirror;
    this.travelZ=vx*bz+vz*bx;
    const x=damp(this.x,vx,13,dt),z=damp(this.z,vz,13,dt);
    const speed=Math.hypot(x,z);
    const ax=(x-this.x)/dt,az=(z-this.z)/dt;
    this.x=x;this.z=z;
    const along=(x*ax+z*az)/Math.max(speed,.5);
    const lateral=(z*ax-x*az)/Math.max(speed,.5);
    const forward=(s*x+c*z)/Math.max(speed,.5);
    this.steer((c*vx-s*vz)*mirror,s*vx+c*vz,braking,dt);
    const retreat=(1-smooth(forward,-.82,-.24))*smooth(speed,.55,2.1);
    this.reverse=damp(this.reverse,retreat,12,dt);
    const curve=Math.atan2(lateral,9.81)*mirror*forward;
    const lean=clamp(curve,-.78,.78)*smooth(speed,.85,3.8)*(1-.68*pressure);
    this.bank=damp(this.bank,lean,Math.abs(lean)>Math.abs(this.bank)?11:7,dt);
    // Keep the initiating edge through a two-foot stop, even if the body
    // starts to open in the opposite direction for the next acceleration.
    if(braking&&!this.braking){
      const cross=(c*x-s*z)*mirror;
      this.side=Math.sign(Math.abs(this.bank)>.10?this.bank:Math.abs(cross)>.35?-cross:mirror)||1;
    }
    this.braking=braking;
    const stopTurn=Math.sin(bodyYaw-yaw)*mirror;
    if(braking&&Math.abs(stopTurn)>.02)this.side=Math.sign(stopTurn);
    const skid=braking ? this.side*smooth(-along,.9,6.1)*smooth(speed,.45,3.2) : 0;
    this.skid=damp(this.skid,skid,braking?15:9,dt);
    this.plant=damp(this.plant,braking?1:0,braking?18:10,dt);
    // If the root already turned across the travel, don't turn the feet
    // across it again. With a puck, the chest is kept facing the outlet.
    const bite=clamp(1.13-Math.abs(Math.asin(stopTurn)),0,.94);
    this.brakingYaw=damp(this.brakingYaw,braking?bite*this.skid:0,8,dt);
    // A skater at speed coasts between pushes. Let the stride fade on a
    // loaded arc while retaining sufficient knee bend to ride the edge.
    const rest=smooth(speed,3.8,7.1)*(1-smooth(Math.abs(along),.4,3.6))*
      (1-smooth(Math.abs(lateral),5,12))*(1-pressure)*(1-this.reverse);
    this.coast=damp(this.coast,rest,rest>this.coast?3.5:12,dt);
  }

  private steer(across:number,ahead:number,braking:boolean,dt:number){
    // The torso can open towards a receiver while the steel keeps tracking
    // the same line. Work from the velocity, not from its projection alone:
    // sin(heading) loses both the quadrant and most of a long diagonal.
    const ground=Math.hypot(across,ahead);
    if(ground>.6&&!braking){
      // Avoid changing edges every frame around the 90° boundary.
      if(Math.abs(ahead)>.095*ground)this.backward=ahead<0;
      const direction=this.backward?-1:1;
      this.aim=clamp(Math.atan2(across*direction,ahead*direction),-1.42,1.42);
    }
    // At a forward/backward transition, turn one heel at a time. Just
    // folding the travel direction modulo pi would spin both loaded feet
    // across the path together. An open-hip pivot instead gets the lead
    // foot set before picking up the other foot.
    const bearing=Math.atan2(across,ahead),angle=Math.abs(bearing);
    const changeRate=clamp(Math.sin(bearing-this.lastCourse)/dt,-8,8);
    this.turnSpeed=damp(this.turnSpeed,ground>1.85&&!braking?changeRate:0,26,dt);
    this.lastCourse=bearing;
    const turning=smooth(Math.abs(this.turnSpeed),1.86,3.8)*smooth(angle,.19,.51)*(1-smooth(angle,2.63,2.95));
    this.pivot=damp(this.pivot,turning,turning>this.pivot?32:10,dt);
    const first=easePivot(angle,.43,1.57),second=easePivot(angle,1.57,2.71);
    const target=(this.aim*(1-this.pivot)+this.pivot*Math.sign(bearing)*
      (angle-Math.PI*.5*(first+second)))*smooth(ground,.36,1.65);
    const change=target-this.course;
    this.course+=clamp(change*(1-Math.exp(-45*dt)),-7.75*dt,7.75*dt);
    this.openToe=1.416*this.pivot*(first-second);
    const lead=4*this.pivot*first*(1-first),trail=4*this.pivot*second*(1-second);
    this.liftLeft=bearing<0?lead:trail;
    this.liftRight=bearing<0?trail:lead;
  }
}

/** Nearly constant speed in the air with a smooth landing at either end. */
function easePivot(angle:number,start:number,end:number){
  const u=clamp((angle-start)/(end-start),0,1);
  if(u<.16)return u*u/.2688;
  if(u>.84)return 1-(1-u)*(1-u)/.2688;
  return (u-.08)/.84;
}

/** Move the recovering outside skate across the arc only when its blade
 * has cleared the ice. Keep a minimum channel between the boots. */
export function arcStep(sign:number,bank:number,stride:number,air:number){
  const turn=smooth(Math.abs(bank),.16,.65)*stride;
  const outer=sign*bank<0;
  // Air already eases into and out of the recovery. A second easing
  // curve made the outside knee snap across the hip on tight turns.
  const unloaded=clamp(air/.13,0,1);
  const crossing=outer?turn*unloaded:0;
  const press=outer?0:turn*(1-unloaded);
  return {inward:crossing*.105,lead:crossing*.149-.048*press,
    lift:.028*crossing,yaw:bank*(.23*crossing+.018*press)};
}

// Runner path in model metres. The boot is on the ice for a little over
// half the cycle so that the receiving edge is down before toe-off. A
// shoulder twist, a clip fade or carrying a puck must not change this order.
const turn=Math.PI*2;
const pulse=(phase:number,start:number,peak:number,end:number)=>
  smooth(phase,start,peak)*(1-smooth(phase,peak,end));
const slope=(phase:number,start:number,end:number)=>{
  const u=clamp((phase-start)/(end-start),0,1);
  return 6*u*(1-u)/(end-start);
};

export interface RunnerPose {
  x:number; z:number; lift:number;
  pitch:number; roll:number; yaw:number; knee:number;
}

/** A heavy boot cannot immediately follow a change of heading and a new
 * stride phase. Limit its recovery speed in the moving ice frame. A small
 * steering correction then keeps the loaded steel tangent to its curve. */
class RunnerGuide {
  valid=false;
  private ankleX=0;
  private ankleZ=0;
  private bladeX=0;
  private bladeZ=0;
  private steer=0;
  readonly pose:RunnerPose={x:0,z:0,lift:0,pitch:0,yaw:0,roll:0,knee:0};
  follow(edges:SkatingEdges,steering:number,dt:number){
    const p=this.pose;
    const c=Math.cos(edges.yawStep),s=Math.sin(edges.yawStep);
    if(this.valid){
      const oldX=c*this.ankleX-s*this.ankleZ,oldZ=c*this.ankleZ+s*this.ankleX;
      const dx=p.x-oldX,dz=p.z-oldZ;
      const speed=Math.hypot(dx,dz)/dt;
      if(speed>3.1){
        const k=(3.1+1.6*Math.tanh((speed-3.1)/1.6))/speed;
        p.x=oldX+k*dx;p.z=oldZ+k*dz;
      }
    }
    this.ankleX=p.x;this.ankleZ=p.z;
    // Centre of the rocker relative to the foot joint of the game rig.
    // Roll moves it laterally and a raised heel brings it back underfoot.
    const fx=.175*Math.sin(p.roll),fz=.057-.175*Math.sin(p.pitch);
    const cx=Math.cos(p.yaw),sz=Math.sin(p.yaw);
    const x=p.x+cx*fx+sz*fz,z=p.z+cx*fz-sz*fx;
    if(this.valid){
      const vx=edges.travelX+(x-c*this.bladeX+s*this.bladeZ)/dt;
      const vz=edges.travelZ+(z-s*this.bladeX-c*this.bladeZ)/dt;
      const forward=vx*sz+vz*cx,side=vx*cx-vz*sz;
      const bite=steering*smooth(Math.abs(forward),1.2,3.8)*(1-smooth(p.lift,.003,.035));
      const correction=bite*clamp(Math.atan(side/(forward||1)),-.135,.135);
      this.steer+=clamp((correction-this.steer)*(1-Math.exp(-34*dt)),-2.5*dt,2.5*dt);
      p.yaw+=this.steer;
    }else this.steer=0;
    this.valid=true;this.bladeX=x;this.bladeZ=z;
  }
}

// The first stride off the boards is asymmetric. A short shoulder brush
// must not arm a full push, and a still-pinned skater must not take it.
// Remember the pad direction in rink space while the player turns out.
export class BoardRelease {
  private duration=0;
  private nx=0;
  private nz=0;
  private age=1;
  private strength=0;
  drive=0;
  hip=0;
  shoulder=0;
  reset(){
    this.duration=this.nx=this.nz=this.strength=0;
    this.drive=this.hip=this.shoulder=0;
    this.age=1;
  }
  advance(dt:number,load:number,dx:number,dz:number,checking:boolean,
          yaw:number,grip:number,speed:number,effort:number,available:number){
    if(dt<=0)return;
    if(dt>.14){this.reset();return;}
    if(load>.16){
      const size=Math.hypot(dx,dz);
      if(size>.04){
        // The player against the glass steps back into the rink. The
        // checker shifts back onto the trailing leg to disengage.
        const sign=checking?-1:1;
        if(this.duration===0||this.nx*dx*sign+this.nz*dz*sign<0){
          this.duration=0;
          this.nx=sign*dx/size;this.nz=sign*dz/size;
        }
        this.nx=damp(this.nx,sign*dx/size,12,dt);
        this.nz=damp(this.nz,sign*dz/size,12,dt);
        this.duration=Math.min(.35,this.duration+dt*smooth(load,.16,.68)*(checking?.67:1));
      }
      this.age=1;
    }else if(this.duration>0){
      this.age=0;
      this.strength=smooth(this.duration,.055,.23);
      this.duration=0;
    }
    this.age+=dt;
    if(this.age>=.95 || (this.age>=.72 && Math.abs(this.shoulder)+Math.abs(this.hip)+this.drive<.0001)){
      this.drive=this.hip=this.shoulder=0;
      return;
    }
    const burst=Math.max(smooth(speed,.04,1.3),smooth(effort,.05,.57));
    const power=available*this.strength*burst*(1-smooth(speed,3.8,6.6));
    const push=power*pulse(this.age,.012,.16,.49);
    const side=grip*(this.nx*Math.cos(yaw)-this.nz*Math.sin(yaw));
    this.drive=damp(this.drive,push,28,dt);
    this.hip=damp(this.hip,push*side,25,dt);
    // Keep the outside shoulder behind the hip, then let it lead as
    // the recovering skate comes back underneath the body.
    this.shoulder=damp(this.shoulder,this.hip,10,dt);
  }
}

export class SkatingStroke {
  readonly release=new BoardRelease();
  private readonly left=new RunnerGuide();
  private readonly right=new RunnerGuide();
  phase=0;
  support=0;
  drive=0;
  weight=0;
  private cadence=0;
  private launch=0;
  private gather=0;
  private shift=0;
  private reach=0;
  private drift=0;
  private bias=0;
  private speed=0;
  private sweep=0;
  private bank=0;
  private reverse=0;
  private load=0;
  private finish=0;
  private follow=0;
  private set=0;
  private skid=0;
  private balance=0;
  private plant=0;
  private rotation=0;
  private pivot=0;
  private opening=0;
  // Distance through a set of pushes. Advance with the stride, not wall
  // time, so that a pause or the bench cannot consume a coasting interval.
  private cycle=0;
  floatEdge=0;
  private liftLeft=0;
  private liftRight=0;
  reset(offset=0){
    this.release.reset();
    this.left.valid=this.right.valid=false;
    this.skid=this.balance=0;
    this.phase=this.bias=offset;
    this.cycle=(offset*.73)%1;
    this.floatEdge=0;
    this.support=this.drive=this.weight=this.cadence=this.launch=this.reach=this.drift=0;
    this.gather=this.shift=0;
    this.sweep=this.speed=this.bank=this.reverse=this.load=this.finish=this.follow=this.set=0;
    this.plant=this.rotation=this.pivot=this.opening=this.liftLeft=this.liftRight=0;
  }
  get hipYaw(){return this.weight*this.rotation}
  advance(speed:number,acceleration:number,slip:number,coast:number,edges:SkatingEdges,
          open:number,set:number,load:number,finish:number,dt:number,follow=0,tempo=1,ride=0,gather=0,shift=0){
    if(dt<=0)return;
    const run=smooth(speed,.5,3.8);
    const sprint=smooth(speed,3.3,9.3);
    const back=edges.reverse;
    // Short, wide running steps start before much speed has accumulated.
    // Ease into a long extension as speed rises. Keep backward C-cuts low.
    const rush=smooth(acceleration,.085,.8)*(1-sprint)*(1-back);
    const start=rush*(1-smooth(speed,2.1,4.7))*open;
    this.plant=edges.plant*(1-set);
    this.skid=edges.skid*(1-set);
    const pivot=(1-set)*(1-this.plant);
    // The torso is turning too. Budget the toe swing in the ice frame
    // so that a pivot interrupted by a stop cannot spin a boot twice.
    const drift=edges.course*(1-.83*set)*(1-.9*this.plant)+edges.brakingYaw*(1-set);
    const world=clamp(drift-this.drift+edges.yawStep,-9.6*dt,9.6*dt);
    this.drift+=clamp(world-edges.yawStep,-8*dt,8*dt);
    const swing=Math.min(8.35*dt,16*dt-Math.abs(world));
    this.opening+=clamp(edges.openToe*pivot-this.opening,-swing,swing);
    this.liftLeft=edges.liftLeft*pivot;
    this.liftRight=edges.liftRight*pivot;
    const stepOff=Math.max(this.liftLeft,this.liftRight,smooth(this.opening,.02,.71));
    this.pivot+=clamp((stepOff-this.pivot)*(1-Math.exp(-20*dt)),-7.3*dt,8.5*dt);
    this.bank=edges.bank*(1-this.plant);
    this.reverse=back;
    this.rotation=.68*this.drift;
    this.launch=damp(this.launch,rush,10,dt);
    this.load=load;
    this.finish=finish;
    this.follow=follow;
    this.set=set;
    // The first short, outward starts give way to a longer extension.
    // Keep an occasional maintenance stroke at cruising speed. A constant
    // input velocity is common in the feed and does not mean static legs.
    this.gather=gather*open*(1-set)*(1-this.plant);
    this.shift=shift*open*(1-set)*(1-this.plant);
    const cruising=smooth(coast,.77,.98)*(1-rush);
    // At pace, take two or three firm strokes and ride the edge. Shorten
    // this quiet window on a turn and cancel it entirely under pressure.
    const calm=run*(1-this.launch)*(1-back)*(1-set)*(1-this.plant)*(1-this.pivot)*
      (1-smooth(Math.abs(slip),.07,.62))*open;
    const rest=smooth(Math.cos(turn*this.cycle),.16,.94);
    const cruise=calm*rest*(.24+.76*coast);
    this.floatEdge=damp(this.floatEdge,cruise,cruise>this.floatEdge?8:14,dt);
    const effort=(.54+.32*run+.14*sprint+.22*start*(1-run))*(1-.31*coast)*(1-.24*Math.min(1,Math.abs(slip)))*
      (1-.57*cruising)*(1-.47*ride)*(1-.64*this.gather)*(1-.21*this.floatEdge);
    const rate=(.67+.47*run+.35*sprint+.66*this.launch+.34*start*(1-run))*(1-.23*coast)*
      (1-.13*back)*(.97+.06*this.bias)*tempo*
      (1-.26*this.floatEdge+.039*calm*Math.sin(turn*(this.phase+this.bias)));
    this.cadence=damp(this.cadence,rate,9+8*start,dt);
    const moving=Math.max(smooth(speed,.38,1.76),start*smooth(speed,.015,.42));
    const target=open*Math.max(moving,set,this.plant);
    this.weight=damp(this.weight,target,target>this.weight?17:14,dt);
    this.drive=damp(this.drive,effort*moving*(1-set)*(1-this.plant),this.plant>.1||set>.3?19:9,dt);
    this.reach=damp(this.reach,(.54+.2*run+.285*sprint-.21*this.launch)*(1-.17*ride),11,dt);
    const step=this.cadence*dt*moving*(1-set)*open*(1-this.plant);
    this.cycle=(this.cycle+step*(.447+.114*this.bias))%1;
    this.phase=(this.phase+step)%1;
    this.support=Math.cos(turn*(this.phase-.159))*(1-this.pivot);
    // The pelvis crosses the planted runner before the other toe leaves
    // the ice. Linger over that edge, then transfer during double support.
    this.support*=1+.34*(1-this.support*this.support);
    const lateral=.062*this.release.hip+(.111+.032*sprint)*this.drive*this.support*(1-.39*this.reverse)+.082*this.bank+.083*this.shift+
      .048*this.skid+.052*(this.liftRight-this.liftLeft);
    this.balance=damp(this.balance,lateral,33,dt);
    this.sweep=Math.cos(turn*(this.phase-.116));
    this.speed=speed;
    if(this.weight>.001){
      this.target(1,this.left.pose);
      this.target(-1,this.right.pose);
      // When a stride blends into a pivot or a release, the two clips
      // can briefly disagree on the supporting foot. Resolve that before
      // IK, otherwise the final ice correction drops the entire torso.
      const gap=Math.min(this.left.pose.lift,this.right.pose.lift);
      this.left.pose.lift-=gap;
      this.right.pose.lift-=gap;
      const steering=(1-this.plant)*(1-this.set)*this.weight;
      this.left.follow(edges,steering,dt);
      this.right.follow(edges,steering,dt);
    }else this.left.valid=this.right.valid=false;
  }
  get transfer(){return this.weight*(Math.cos(this.rotation)*this.balance+.115*this.finish-.061*this.load)}
  get forward(){return this.weight*(.081*Math.abs(this.finish)-.043*Math.abs(this.load)-Math.sin(this.rotation)*this.balance)}
  get bend(){return this.sweep*this.sweep}
  /** Valid while the stride is active. Reused in place for the next pose. */
  runner(sign:number):Readonly<RunnerPose>{
    return sign>0?this.left.pose:this.right.pose;
  }
  private target(sign:number,out:RunnerPose){
    const t=(this.phase+(sign<0?.5:0))%1;
    const hold=this.pivot;
    const glide=this.drive*(1-this.reverse)*(1-hold);
    // The recovering foot folds in before settling under the hip.
    // Avoid a wide, symmetrical scissor stroke on a straight rush.
    const power=smooth(this.speed,2.7,5.6);
    // Recover under the centre of mass before reaching ahead. The toe
    // finishes extension while still on the ice, rather than kicking up.
    const tuck=pulse(t,.59,.854,.999)*(1-Math.abs(this.bank))*glide*(1-hold)*power;
    const gather=pulse(t,.681,.897,.999)*glide*power;
    const loadEdge=pulse(t,.02,.162,.437)*glide*(1-hold);
    const width=pulse(t,.122,.556,.896);
    const push=pulse(t,.126,.584,.927);
    const toe=pulse(t,.46,.639,.89);
    // The last pressure travels through the toe. Let the runner
    // fold under the hip before rolling it flat to take the new edge.
    const lift=pulse(t,.582,.749,.955);
    const activation=glide*this.reach;
    // Once unloaded the boot folds behind the knee and makes a small
    // inward arc. Return flat before the edge accepts weight again.
    const recover=lift*activation*(1-this.pivot)*(1-hold)*(1-.72*this.floatEdge);
    const bank=this.bank;
    const arc=arcStep(sign,bank,glide,.13*lift);
    const scull=this.drive*this.reverse*(1-hold);
    const sweep=Math.sin(turn*t), across=.5-.5*Math.cos(turn*t);
    const base=.238+.057*this.gather+.035*Math.abs(bank)+.061*this.set+.078*this.plant-.015*hold;
    const trail=Math.max(0,-sign*this.finish);
    const stamp=Math.max(0,sign*this.finish);
    const freeLeg=sign<0?this.follow:0;
    const drift=this.drift;
    const outbound=.27+.069*power+.042*this.launch,extension=.733+.066*power;
    out.x=sign*Math.max(.098,base+glide*(-.079+outbound*width)-.071*tuck-.023*recover-.025*loadEdge+.146*scull*across-arc.inward+.055*trail+.111*freeLeg);
    out.z=sign*.074*this.shift-sign*.071*(1-this.drive)*(1-this.set)+(.17+.021*power)*glide-extension*activation*push+.041*tuck+.062*gather-.031*recover+
      .192*scull*sweep+arc.lead+sign*.146*(this.set-2*Math.min(this.set,Math.max(0,-this.finish,-this.load)))-.338*trail+.061*stamp+.064*freeLeg;
    const liftStep=sign>0?this.liftLeft:this.liftRight;
    const support=sign>0?this.liftRight:this.liftLeft;
    const settle=1-smooth(this.plant,.05,.87);
    out.lift=((((.089+.028*power)*activation+.059*this.launch*glide)*lift+arc.lift+.016*scull*pulse(t,.52,.76,.98))*
      (1-smooth(support,.02,.69))+.067*liftStep)*settle+
      (.026+.048*smooth(this.speed,1,6))*trail+.089*freeLeg;
    out.pitch=((.259+.087*power)*activation*toe+.055*scull*across+.093*recover)*settle+.255*trail+.154*freeLeg;
    out.roll=sign*(.056+.269*glide*width-.045*loadEdge+.196*scull*across+.127*trail-.109*recover)-.316*bank-.265*this.skid;
    // Steer the loaded blade along the velocity of its own track. On a
    // straight glide this is much narrower than the angle of the thigh.
    // Keep an outward toe during the start and release on a natural arc.
    const cadence=this.cadence*(1-this.set);
    const dx=(outbound*glide*slope(t,.122,.556)-.146*scull*Math.PI*sweep)*cadence;
    const dz=(extension*activation*slope(t,.126,.584)+.192*scull*turn*Math.cos(turn*t))*cadence;
    const direction=Math.atan2(dx,Math.max(1.95,this.speed-dz));
    const free=pulse(t,.516,.706,.95);
    const toeOut=.015+.046*this.launch+(.217+.23*this.launch)*glide*free+.16*trail+.106*freeLeg;
    out.yaw=drift+sign*(direction+toeOut+this.opening)+arc.yaw+.015*bank;
    out.knee=sign*(.17+.28*glide*width+.21*scull*across+.12*this.set+.64*this.opening)+
      .23*bank+.16*drift+.19*this.skid;
    // Move the knee pole and stance around the hip axis, not just the
    // toe angle. This keeps a loaded leg stacked over its working edge.
    // Keep the loaded runner down while the inboard skate reaches
    // forward. Apply before paired grounding and steering rate limits.
    const step=this.release.hip*sign*(1-this.plant)*(1-this.set);
    if(Math.abs(step)>.0001){
      const support=Math.max(0,-step);
      out.z+=.103*step;
      out.x+=sign*.042*support;
      out.roll-=sign*.113*support;
      out.lift*=1-.88*support;
      out.yaw+=sign*.151*support;
      out.knee+=.13*this.release.hip;
    }
    const c=Math.cos(this.rotation),s=Math.sin(this.rotation);
    const x=out.x,z=out.z+sign*.116*this.plant;
    out.x=c*x+s*z;
    out.z=c*z-s*x;
  }
}
