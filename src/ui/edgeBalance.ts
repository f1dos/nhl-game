/** Response to a target held over a single frame, without substeps or overshoot. */
export class EdgeSpring {
  value = 0;
  rate = 0;
  reset(value = 0) { this.value = value; this.rate = 0; }
  step(target: number, dt: number, frequency: number) {
    if (dt <= 0) return this.value;
    if (dt >= .16) { this.reset(target); return target; }
    const offset = this.value - target;
    const c = this.rate + frequency * offset;
    const decay = Math.exp(-frequency * dt);
    this.rate = (this.rate - frequency * c * dt) * decay;
    return this.value = target + (offset + c * dt) * decay;
  }
}

/** At a stop, knee load precedes hip rotation. Shoulders and eyes follow
 * on a softer arc. Pelvis height is filtered before both leg IK chains. */
export class EdgeBalance {
  private readonly depth = new EdgeSpring();
  private readonly bite = new EdgeSpring();
  private readonly hip = new EdgeSpring();
  private readonly shoulder = new EdgeSpring();
  private planted = false;
  reset() {
    this.planted = false;
    this.bite.reset(); this.hip.reset(); this.shoulder.reset();
  }
  height(target: number, dt: number, contact: number) {
    if (!this.planted) { this.depth.reset(target); this.planted = true; }
    return this.depth.step(target, dt, 40 + 39 * contact);
  }
  move(dt: number, load: number, side: number, pose: (name:string, x:number, y:number, z:number)=>void) {
    const pressure = this.bite.step(load, dt, 41);
    const hips = this.hip.step(side * pressure, dt, 38);
    const chest = this.shoulder.step(hips, dt, 25);
    if (pressure + Math.abs(hips) + Math.abs(chest) < .0001) return;
    pose("Pelvis", .063*pressure, .24*hips, .105*hips);
    pose("Spine", .032*pressure, -.116*hips, -.052*hips);
    pose("Chest", .029*pressure, -.212*hips + .074*chest, -.082*chest);
    pose("Neck", -.054*pressure, .062*chest, .046*chest);
    pose("Head", -.038*pressure, .042*chest, .028*chest);
  }
}
