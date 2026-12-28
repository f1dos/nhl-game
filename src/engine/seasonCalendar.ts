import type { Game } from "./types";

export function dateForRound(g: Game, round = g.round) {
  const d = new Date(Date.UTC(g.year, 9, 7));
  d.setUTCDate(d.getUTCDate() + (g.competition ? Math.round(round*159/Math.max(1,g.schedule.at(-1)!.round)) : round * 2));
  // The mid-season international break pushes every later round back.
  const b = g.internationalSeason;
  if (
    b &&
    b.year === g.year &&
    b.breakStart &&
    b.breakDays &&
    d.toISOString().slice(0, 10) >= b.breakStart
  )
    d.setUTCDate(d.getUTCDate() + b.breakDays);
  return d;
}

export function preseasonStart(g: Game) {
  return g.year + (g.competition === "NED" ? "-09-01" : "-09-15");
}

export function defaultCalendarDate(g: Game) {
  return g.round === 0 ? preseasonStart(g) : dateForRound(g).toISOString().slice(0, 10);
}
