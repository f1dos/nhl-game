import type { Tactics } from "./types";
import { clamp } from "./random";

// A coaching decision is a trade-off, not an unconditional ratings bonus.
// Neutral sliders return exactly zero. Only apply these at even strength.
const dial = (n = 50) => clamp((n - 50) / 40, -1, 1);
export function execution(
  t: Tactics,
  opponent: Tactics["forecheck"],
  passing: number,
  reading: number,
) {
  const risk = dial(t.passingRisk),
    wide = dial(t.width),
    quick = dial(t.shooting);
  const pressure = opponent === "2-1-2",
    trap = opponent === "1-3-1";
  const skill = clamp((passing - reading) / 18, -1, 1);
  // A wide outlet bypasses a narrow neutral-zone block, but stretching
  // both wingers against two hard forecheckers isolates the first passer.
  const exposed =
    Math.max(0, risk) * (0.78 - 0.36 * skill + (pressure ? 0.26 : 0)) +
    Math.max(0, wide) * (pressure ? 0.38 : 0.12);
  const exit = wide * (trap ? 2.45 : pressure ? -1.35 : 0.25);
  return {
    control: exit - 2.6 * risk + skill * Math.max(0, risk) * 1.6,
    volume: 0.012 * wide - 0.014 * risk - 0.008 * exposed,
    danger:
      0.009 * risk -
      0.003 * wide -
      0.007 * quick +
      0.004 * Math.max(0, risk) * skill,
    counter: exposed * 0.007 + 0.003 * Math.max(0, dial(t.pace)),
    link: 0.061 * risk - 0.032 * quick + 0.022 * wide,
  };
}

// A five-metre reset and a pass through two seams are different decisions.
// Only score legal lanes. A risk order cannot send a pass through a body.
export function routePreference(
  t: Tactics,
  forecheck: Tactics["forecheck"],
  pass: number,
  length: number,
  progress: number,
  space: number,
  laneGap: number,
  flank: boolean,
  crossSlot: boolean,
) {
  const risk = dial(t.passingRisk),
    width = dial(t.width);
  const available =
    clamp((laneGap - 0.7) * 1.6, 0, 1) * clamp((space - 0.8) / 1.6, 0, 1);
  const gain = clamp(progress / 8, -0.4, 1) + (crossSlot ? 1.15 : 0);
  const direct = risk * gain * available * 1.65;
  const outlet = flank
    ? width * available * (forecheck === "1-3-1" ? 2.45 : 1.3)
    : 0;
  const secure = length < 9 && space > 1.6 && laneGap > 1 ? -risk * 1.4 : 0;
  const cost = Math.max(0, length - 9) * Math.max(0, 78 - pass) * 0.009;
  return direct + outlet + secure - cost * Math.max(0, risk);
}
export function skatingLoad(t: Tactics) {
  return (
    1 +
    0.17 * dial(t.pace) +
    (t.forecheck === "2-1-2" ? 0.09 : t.forecheck === "1-3-1" ? -0.05 : 0)
  );
}
