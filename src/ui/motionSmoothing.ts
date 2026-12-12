/**
 * Smooth presentation of positions that the simulation only publishes in coarse
 * steps (every 100 ms of real time, several simulated steps at once at high
 * playback speed).
 *
 * Each track glides, in constant-velocity segments, from where it is *drawn*
 * right now to the newest published position, over slightly more than the
 * measured interval between publications. Position is therefore always continuous (no snapping, no
 * stutter between steps) and the picture trails the simulation by one interval.
 * Large jumps (faceoff resets, line changes) snap instead of sliding across the ice.
 */
export class TrackSmoother {
  private fromY = 0;
  private impact?:{x:number;z:number;t:number};
  private tangentX=0;
  private tangentZ=0;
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
  private dur = 125;
  private lastTick = Number.NaN;
  private lastArrival = 0;
  private started = false;
  /** Distance (metres) above which the track teleports instead of gliding. */
  jump = 8;
  x = 0;
  z = 0;
  push(tick: number, x: number, z: number, now: number, y = 0,
    impact?:{x:number;z:number;t:number},smooth=false,lockedClock=false) {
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
    if (gap > 20 && gap < 400) this.gap += (gap - this.gap) * 0.25;
    // Segments last a little longer than the interval: an update that lands a
    // frame late then finds the track still moving instead of waiting (a hold of
    // even one frame reads as a stutter), and an on-time one simply cuts in.
    this.sample(now);
    this.dur = this.gap * (lockedClock || impact ? 1 : smooth?1.12:1.25);
    this.impact=impact;
    this.smooth=smooth;
    // Match incoming velocity without overshooting a stop or a check.
    const slope=(d:number,s:number)=>d*s<=0 ? 0 : Math.sign(d)*Math.min(1.7*Math.abs(d),Math.abs(s)*this.dur);
    this.tangentX=slope(x-this.x,this.speedX);
    this.tangentZ=slope(z-this.z,this.speedZ);
    if (Math.hypot(x - this.x, z - this.z) > this.jump) {
      this.tangentX=this.tangentZ=0;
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
      this.x=this.fromX+x*u+(this.tangentX-x)*k;
      this.z=this.fromZ+z*u+(this.tangentZ-z)*k;
      const derivative=(1-u)*(1-3*u);
      this.speedX=(x+(this.tangentX-x)*derivative)/this.dur;
      this.speedZ=(z+(this.tangentZ-z)*derivative)/this.dur;
    }
    return this;
  }
}
