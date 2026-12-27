import type { Tactics } from "./types";
import { scorePressure } from "./supportRoutes";

export const windows = [0, 3, 7, 12] as const;
export type ClosingPlan = {
  protect?: (typeof windows)[number];
  chase?: (typeof windows)[number];
};
export function validClosingPlan(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return Object.entries(value).every(
    ([k, v]) =>
      (k === "protect" || k === "chase") && windows.some((x) => x === v),
  );
}

// Positive values push a second man in. Negative values protect the middle.
// The last shift before a trigger cannot instantly turn into a full press.
export function gameStatePressure(t: Tactics, time: number, margin: number) {
  if (!margin || time < 2400 || time >= 3600) return 0;
  const minutes = margin < 0 ? t.closing?.chase : t.closing?.protect;
  if (minutes === undefined) return scorePressure(time, margin);
  if (!minutes) return 0;
  const window = minutes * 60,
    remaining = 3600 - time;
  if (remaining >= window) return 0;
  const x = Math.min(1, (window - remaining) / Math.min(window * 0.46, 105));
  const urgency = Math.min(
    1,
    0.68 + (1 - remaining / window) * 0.32 + (Math.abs(margin) - 1) * 0.12,
  );
  return -Math.sign(margin) * x * x * (3 - 2 * x) * urgency;
}
export function lateSystem(t: Tactics, pressure: number) {
  if (pressure > 0.54 && t.closing?.chase) return "2-1-2";
  if (pressure < -0.54 && t.closing?.protect) return "1-3-1";
  return t.forecheck;
}
