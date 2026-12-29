/**
 * Smooth presentation of positions that the simulation only publishes in coarse
 * steps (typically every 92–100 ms at normal playback speed).
 *
 * Glide from the current pose to the latest published one, retaining
 * the skater's incoming velocity and the puck's exact impact point.
 * On the shared match clock, account for updates landing between frames.
 * Large jumps (faceoff resets, line changes) snap instead of sliding across the ice.
 */
export class TrackSmoother {
  private fromY = 0;
  private impact?:{x:number;z:number;t:number};
  private tangentX=0;
  private tangentZ=0;
  private exitX=0;
  private exitZ=0;
  private smooth=false;
  private speedX=0;
  private speedZ=0;
  private toY = 0;
  y = 0;
  private fromX = 0;
  private fromZ = 0;
  private toX = 0;
  private toZ = 0;
  private t0 = 0;
  private gap = 100;
  private jitter = 0;
  private phase = 0;
  private lastGap = 0;
  private dur = 125;
  private lastTick = Number.NaN;
  private lastArrival = 0;
  private started = false;
  /** Distance (metres) above which the track teleports instead of gliding. */
  jump = 8;
  x = 0;
  z = 0;
  push(tick: number, x: number, z: number, now: number, y = 0,
    impact?:{x:number;z:number;t:number},smooth=false,lockedClock=false,velocity?:{vx:number;vz:number}) {
    if (tick === this.lastTick) return;
    this.lastTick = tick;
    if (!this.started) {
      this.fromY = this.toY = this.y = y;
      this.fromX = this.toX = this.x = x;
      this.fromZ = this.toZ = this.z = z;
      this.t0 = this.lastArrival = now;
      this.started = true;
      return;
    }
    const gap = now - this.lastArrival;
    this.lastArrival = now;
    // Smoothed publication interval; ignore pauses and tab-switch gaps.
    if (gap > 20 && gap < 400) {
      const error=gap-this.gap;
      // Two matching intervals well outside the old cadence are a
      // playback rate change, not timing noise to carry into the next play.
      if(lockedClock && Math.abs(error)>Math.max(28,.32*this.gap) && Math.abs(gap-this.lastGap)<.1*gap){
        this.gap=gap;
        this.phase=this.jitter=0;
      }else{
        this.gap+=error*.25;
        // Difference between the actual and filtered arrival clocks.
        // An early publication has more time to travel, a late one less.
        this.phase=Math.abs(error)>44 ? 0 : .75*(this.phase+error);
        this.jitter=Math.max(Math.min(Math.abs(this.phase),24),this.jitter*.978);
      }
      this.lastGap=gap;
    }else if(gap>=400){
      this.phase=this.jitter=this.lastGap=0;
    }
    // Segments last a little longer than the interval: an update that lands a
    // frame late then finds the track still moving instead of waiting (a hold of
    // even one frame reads as a stutter), and an on-time one simply cuts in.
    this.sample(now);
    // At 60 Hz a 92 ms publication alternates five and six render frames.
    // Landing exactly at the average interval makes every other edge coast
    // to a halt just before the new data. Reserve a small part of a frame
    // for the jitter actually measured. Puck and players use the same
    // margin. No extrapolation beyond the next authoritative point.
    const margin=Math.min(21,.24*this.gap,1.8*this.jitter);
    const late=Math.max(-margin,Math.min(margin,this.phase*1.35));
    this.dur = impact ? this.gap : lockedClock ? this.gap+margin-late : this.gap*(smooth?1.12:1.25);
    this.impact=impact;
    this.smooth=smooth;
    // Match incoming velocity without overshooting a stop or a check.
    const slope=(d:number,s:number)=>d*s<=0 ? 0 : Math.sign(d)*Math.min(1.7*Math.abs(d),Math.abs(s)*this.dur);
    this.tangentX=slope(x-this.x,this.speedX);
    this.tangentZ=slope(z-this.z,this.speedZ);
    // The simulation publishes velocities in m/s on a 100 ms clock.
    // Use the exit velocity as the other Hermite tangent. With both
    // tangents bounded and monotone a hard stop can never slide past
    // the boards. Do not bend the puck's path or the goalie's pad solve.
    this.exitX=this.exitZ=0;
    if(smooth && velocity){
      const dx=x-this.x,dz=z-this.z;
      this.exitX=slope(dx,velocity.vx*.1/this.dur)-dx;
      this.exitZ=slope(dz,velocity.vz*.1/this.dur)-dz;
    }
    if (Math.hypot(x - this.x, z - this.z) > this.jump) {
      this.tangentX=this.tangentZ=this.exitX=this.exitZ=this.speedX=this.speedZ=0;
      this.impact=undefined;
      this.y = y;
      this.fromX = this.x = x;
      this.fromZ = this.z = z;
    } else {
      this.fromX = this.x;
      this.fromZ = this.z;
    }
    this.fromY = this.y;
    this.toY = y;
    this.toX = x;
    this.toZ = z;
    this.t0 = now;
  }
  /** Start the first flight segment at the rendered blade, discarding the carry track. */
  launch(x:number,z:number,vx:number,vz:number,now:number,speed:number,height = 0,vy = 0) {
    this.impact=undefined;this.smooth=false;
    this.exitX=this.exitZ=0;
    this.y=this.fromY=height;
    this.toY=height+Math.max(0,vy)*.05;
    this.x=this.fromX=x;
    this.z=this.fromZ=z;
    this.dur=this.gap*1.25;
    // The surrounding tracks trail the simulation. Lead only half a tick so the
    // next published sample can take over continuously, including on a rebound.
    this.toX=x+vx*.05;
    this.toZ=z+vz*.05;
    this.t0=now;
    this.dur=Math.min(this.dur,100/Math.max(1,speed));
  }
  progress(now:number){return Math.max(0,Math.min(1,(now-this.t0)/this.dur))}
  sample(now: number) {
    const u = this.progress(now);
    this.y = this.fromY + (this.toY - this.fromY) * u;
    const x=this.toX-this.fromX,z=this.toZ-this.fromZ;
    if(this.impact){
      const a=this.impact,t=Math.max(.08,Math.min(.92,a.t));
      const f=u<t?u/t:(u-t)/(1-t);
      this.x=u<t?this.fromX+(a.x-this.fromX)*f:a.x+(this.toX-a.x)*f;
      this.z=u<t?this.fromZ+(a.z-this.fromZ)*f:a.z+(this.toZ-a.z)*f;
    }else{
      const k=this.smooth?u*(1-u)*(1-u):0;
      const e=u*u*(u-1);
      this.x=this.fromX+x*u+(this.tangentX-x)*k+this.exitX*e;
      this.z=this.fromZ+z*u+(this.tangentZ-z)*k+this.exitZ*e;
      const derivative=this.smooth?(1-u)*(1-3*u):0;
      const tail=u*(3*u-2);
      this.speedX=(x+(this.tangentX-x)*derivative+this.exitX*tail)/this.dur;
      this.speedZ=(z+(this.tangentZ-z)*derivative+this.exitZ*tail)/this.dur;
    }
    return this;
  }
}
