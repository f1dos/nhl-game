import { clamp } from "./random";
import type { SkaterBody } from "./spatialMatch";
import type { Player } from "./types";

/**
 * A skater can keep sliding while unable to push. Only throttle the next
 * push, never remove momentum already exchanged by the collision solver.
 * Times are seconds on the ice, independent of the scoreboard or replay rate.
 */
export class SkatingDrive {
  // Reuse the requested velocity change. The duel solver projects it
  // onto the free edge before applying it to the skater.
  ax = 0;
  az = 0;
  private load = 0;
  private loadedAt = -Infinity;
  private recovery = 0;
  constructor(private readonly player: Player) {}

  private get power() {
    const skills = this.player.attributes;
    return clamp(
      1 + 0.0055 * ((skills.acceleration ?? skills.skating ?? 70) - 80),
      0.69,
      1.12,
    );
  }

  reset() {
    this.loadedAt = -Infinity;
  }

  private pressure(now: number) {
    if (now >= this.loadedAt + this.recovery) return 0;
    const t = clamp((now - this.loadedAt) / this.recovery, 0, 1);
    return this.load * (1 - t * t * (3 - 2 * t));
  }

  // Repeated leaning keeps a skate loaded. Multiple constraints from the
  // same hit must not add up to a second penalty or a longer lockout.
  brace(now: number, strength: number) {
    if (strength <= 0 || strength <= this.pressure(now)) return;
    this.load = Math.min(1, strength);
    this.loadedAt = now;
    this.recovery = (0.26 + 0.43 * this.load) / this.power;
  }

  /** Move towards the target velocity in the travel frame. The braking
   * budget can only remove existing speed. A pivot needs a fresh push. */
  steer(
    b: Readonly<SkaterBody>,
    speed: number,
    wantX: number,
    wantZ: number,
    top: number,
    dt: number,
    now: number,
  ) {
    if (dt <= 0) {
      this.ax = this.az = 0;
      return;
    }
    const load = this.pressure(now);
    const fresh = 1 - 0.0032 * clamp(this.player.fatigue, 0, 100);
    // Initial running steps, then longer glides as the useful part of
    // each extension shrinks. Keep maximum speed separate from first-step skill.
    const ratio = Math.min(1, speed / Math.max(4, top));
    const drive =
      (8.5 - 5.5 * ratio - 2.15 * ratio * ratio) *
      this.power *
      fresh *
      (1 - 0.89 * load);
    const push = drive * dt;
    if (speed < 0.001) {
      const rate = Math.min(
        1,
        push / Math.max(0.001, Math.hypot(wantX, wantZ)),
      );
      this.ax = wantX * rate - b.vx;
      this.az = wantZ * rate - b.vz;
      return;
    }
    const nx = b.vx / speed,
      nz = b.vz / speed;
    const forward = wantX * nx + wantZ * nz;
    const along = Math.max(0, forward) - speed;
    const across = wantZ * nx - wantX * nz;
    const brake = 17.4 * dt;
    // At low speed a sideways step also has to be powered. On a fast arc
    // the loaded edge can redirect existing speed without producing more.
    const lateral =
      dt *
      Math.min(
        drive + speed * 2.2,
        (13.7 - 0.41 * Math.min(speed, 10)) * (1 - 0.37 * load),
      );
    const factor =
      1 /
      Math.max(
        1,
        Math.hypot(along / (along < 0 ? brake : push), across / lateral),
      );
    let v = speed + along * factor;
    if (forward < 0 && factor === 1) {
      // Only the fraction of this time step left AFTER stopping is available.
      v = Math.max(forward, -push * Math.max(0, 1 - speed / brake));
    }
    const side = across * factor;
    const limit = speed + push;
    const scale =
      v * v + side * side > limit * limit ? limit / Math.hypot(v, side) : 1;
    this.ax = (nx * v - nz * side) * scale - b.vx;
    this.az = (nz * v + nx * side) * scale - b.vz;
  }
}
