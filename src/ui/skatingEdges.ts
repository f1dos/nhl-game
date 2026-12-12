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
  bank=0;
  skid=0;
  coast=0;
  reverse=0;
  reset(){
    this.ready=this.braking=false;
    this.x=this.z=this.bank=this.skid=this.coast=this.reverse=0;
    this.side=1;
  }
  advance(vx:number,vz:number,yaw:number,mirror:number,braking:boolean,pressure:number,dt:number){
    if(dt<=0)return;
    const c=Math.cos(yaw),s=Math.sin(yaw);
    if(!this.ready){this.x=vx;this.z=vz;this.ready=true}
    const x=damp(this.x,vx,13,dt),z=damp(this.z,vz,13,dt);
    const speed=Math.hypot(x,z);
    const ax=(x-this.x)/dt,az=(z-this.z)/dt;
    this.x=x;this.z=z;
    const along=(x*ax+z*az)/Math.max(speed,.5);
    const lateral=(z*ax-x*az)/Math.max(speed,.5);
    const forward=(s*x+c*z)/Math.max(speed,.5);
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
    const skid=braking ? this.side*smooth(-along,.9,6.1)*smooth(speed,.45,3.2) : 0;
    this.skid=damp(this.skid,skid,braking?15:9,dt);
    // A skater at speed coasts between pushes. Let the stride fade on a
    // loaded arc while retaining sufficient knee bend to ride the edge.
    const rest=smooth(speed,3.8,7.1)*(1-smooth(Math.abs(along),.4,3.6))*
      (1-smooth(Math.abs(lateral),5,12))*(1-pressure)*(1-this.reverse);
    this.coast=damp(this.coast,rest,rest>this.coast?3.5:12,dt);
  }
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

export class SkatingStroke {
  phase=0;
  support=0;
  drive=0;
  weight=0;
  private cadence=0;
  private launch=0;
  private reach=0;
  private drift=0;
  private bias=0;
  private speed=0;
  private sweep=0;
  private bank=0;
  private reverse=0;
  private load=0;
  private finish=0;
  private set=0;
  reset(offset=0){
    this.phase=this.bias=offset;
    this.support=this.drive=this.weight=this.cadence=this.launch=this.reach=this.drift=0;
    this.sweep=this.speed=this.bank=this.reverse=this.load=this.finish=this.set=0;
  }
  advance(speed:number,acceleration:number,slip:number,coast:number,edges:SkatingEdges,
          open:number,set:number,load:number,finish:number,dt:number){
    if(dt<=0)return;
    const run=smooth(speed,.5,3.8);
    const sprint=smooth(speed,3.3,9.3);
    const rush=smooth(acceleration,.04,.8)*(1-sprint);
    const back=edges.reverse;
    this.bank=edges.bank;
    this.reverse=back;
    this.drift=damp(this.drift,clamp(slip,-.62,.62),12,dt);
    this.launch=damp(this.launch,rush,10,dt);
    this.load=load;
    this.finish=finish;
    this.set=set;
    // The first short, outward starts give way to a longer extension.
    // Keep an occasional maintenance stroke at cruising speed. A constant
    // input velocity is common in the feed and does not mean static legs.
    const effort=(.54+.32*run+.14*sprint)*(1-.31*coast)*(1-.34*Math.abs(this.drift));
    const rate=(.67+.47*run+.35*sprint+.47*this.launch)*(1-.23*coast)*
      (1-.13*back)*(.97+.06*this.bias);
    this.cadence=damp(this.cadence,rate,9,dt);
    const moving=smooth(speed,.38,1.76);
    const target=open*Math.max(moving,set);
    this.weight=damp(this.weight,target,target>this.weight?17:14,dt);
    this.drive=damp(this.drive,effort*moving*(1-set),set>0?16:9,dt);
    this.reach=damp(this.reach,.54+.2*run+.26*sprint-.21*this.launch,11,dt);
    const step=this.cadence*dt*moving*(1-set)*open;
    this.phase=(this.phase+step)%1;
    this.support=Math.cos(turn*(this.phase-.137));
    this.sweep=Math.cos(turn*(this.phase-.074));
    this.speed=speed;
  }
  get transfer(){return this.weight*(.104*this.drive*this.support*(1-.39*this.reverse)+.068*this.bank+
      .115*this.finish-.061*this.load)}
  get forward(){return this.weight*(.081*this.finish-.043*this.load)}
  get bend(){return this.sweep*this.sweep}
  runner(sign:number,out:RunnerPose){
    const t=(this.phase+(sign<0?.5:0))%1;
    const glide=this.drive*(1-this.reverse);
    const width=pulse(t,.025,.55,.92);
    const push=pulse(t,.117,.591,.997);
    const toe=pulse(t,.451,.676,.91);
    const lift=pulse(t,.551,.735,.975);
    const activation=glide*this.reach;
    const bank=this.bank;
    const arc=arcStep(sign,bank,glide,.13*lift);
    const scull=this.drive*this.reverse;
    const sweep=Math.sin(turn*t), across=.5-.5*Math.cos(turn*t);
    const base=.238+.035*Math.abs(bank)+.061*this.set;
    const trail=sign<0?this.finish:0;
    const stamp=sign>0?this.finish:0;
    const drift=this.drift*(1-2*this.reverse);
    out.x=sign*Math.max(.098,base+glide*(-.079+.258*width)+.146*scull*across-arc.inward+.055*trail);
    out.z=-sign*.071*(1-this.drive)*(1-this.set)+.17*glide-.748*activation*push+
      .192*scull*sweep+arc.lead+sign*.146*this.set-.338*trail+.061*stamp;
    out.lift=.123*activation*lift+arc.lift+.016*scull*pulse(t,.52,.76,.98)+
      (.042+.086*smooth(this.speed,1,6))*trail;
    out.pitch=.334*activation*toe+.055*scull*across+.32*trail;
    out.roll=sign*(.056+.247*glide*width+.196*scull*across+.127*trail)-.316*bank;
    // Steer the loaded blade along the velocity of its own track. On a
    // straight glide this is much narrower than the angle of the thigh.
    // Keep an outward toe during the start and release on a natural arc.
    const cadence=this.cadence*(1-this.set);
    const dx=(.258*glide*slope(t,.025,.55)-.146*scull*Math.PI*sweep)*cadence;
    const dz=(.748*activation*slope(t,.117,.591)+.192*scull*turn*Math.cos(turn*t))*cadence;
    const direction=Math.atan2(dx,Math.max(1.95,this.speed-dz));
    const free=pulse(t,.516,.706,.95);
    const toeOut=.015+.22*this.launch+.217*glide*free+.16*trail;
    out.yaw=.97*drift+sign*(direction+toeOut)+arc.yaw+.015*bank;
    out.knee=sign*(.17+.28*glide*width+.21*scull*across+.12*this.set)+.23*bank+.35*drift;
    return out;
  }
}
