import type { SpecialTeamsSituation, Team } from "./types";
import { evenSpots, unitSpots } from "./unitSpots";
import { RINK, type Dot } from "./rink";
import { SPECIAL_TEAM_STYLES } from "./tactics";

export type Format = "5v5" | SpecialTeamsSituation;
// Percentages on the coach's rink, always attacking right.
export type Station = { x: number; y: number };
export interface BenchOrders {
  stations: Record<string, Station>;
  systems: Partial<Record<SpecialTeamsSituation, boolean>>;
  coverage: "auto" | "slot" | "walls";
  points: "auto" | "hold" | "pinch" | "exchange";
}
export const emptyOrders = (): BenchOrders => ({
  stations: {},
  systems: {},
  coverage: "auto",
  points: "auto",
});

export function boardSlots(team: Team, format: Format, line: number, pair: number) {
  const special = format !== "5v5" ? team.specialTeams?.[format] : undefined;
  const ids = special?.players ?? [...team.lines[line], ...team.defense[pair]];
  const spots = special ? unitSpots(special.style, ids.length) : evenSpots;
  return ids.map((id, i) => {
    const [y, depth] = spots[i] ?? [50, 50];
    const key = special ? format + "-" + i : i < 3 ? "F" + line + "-" + i : "D" + pair + "-" + (i - 3);
    return { id, key, base: { x: 100 - depth, y } };
  });
}

export function constrainStation(x: number, y: number): Station {
  return { x: Math.min(89, Math.max(11, Math.round(x))), y: Math.min(88, Math.max(12, Math.round(y))) };
}

// Resolve slots once on Apply. A change to a line or pairing carries its
// assignments to the new skaters without touching the previous shift.
export function compileStations(team: Team, orders: BenchOrders) {
  const routes = new Map<string, Map<string, Station>>();
  const add = (format: Format, slots: ReturnType<typeof boardSlots>) => {
    for (const { id, key, base } of slots) {
      const custom = orders.stations[key];
      const point = custom ?? (format !== "5v5" && orders.systems[format] ? base : undefined);
      if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
      if (!routes.has(format)) routes.set(format, new Map());
      routes.get(format)!.set(id, constrainStation(point.x, point.y));
    }
  };
  if (Object.keys(orders.stations).length) {
    team.lines.forEach((_, i) => add("5v5", boardSlots(team, "5v5", i, 0).slice(0, 3)));
    team.defense.forEach((_, i) => add("5v5", boardSlots(team, "5v5", 0, i).slice(3)));
  }
  for (const key of Object.keys(SPECIAL_TEAM_STYLES) as SpecialTeamsSituation[])
    if (team.specialTeams?.[key]) add(key, boardSlots(team, key, 0, 0));
  return routes;
}

// Bias an existing support route. The skater still has to turn and skate
// there. Keep the line on entries, rotate left/right at changes of ends.
export function shapeSupport(
  target: Dot,
  station: Station,
  dir: number,
  progress: number,
  attacking: boolean,
  special: boolean,
): Dot {
  const lateral = (station.y - 50) * 0.254;
  const blue = RINK.blueLine;
  const settled = attacking ? progress > blue : progress < -blue;
  const depth = settled
    ? attacking
      ? blue + 1 + station.x * 0.177
      : -25 + (station.x - 10) * 0.175
    : Math.min(blue - 0.85, Math.max(-24, progress + (station.x - 58) * 0.28));
  const mix = special && settled ? 0.78 : 0.65;
  // An explicit five-on-five depth call needs a stable destination. A
  // moving automatic screen used to pull the winger back before his first
  // three steps. Leave lateral freedom for puck support and contact.
  const depthWeight = settled && attacking && !special ? .9 : mix;
  const x = target.x * dir + (depth - target.x * dir) * depthWeight;
  return {
    x: dir * Math.max(-25, Math.min(attacking && progress <= blue ? blue - 0.5 : 25, x)),
    z: target.z + (dir * lateral - target.z) * mix,
  };
}
