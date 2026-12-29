import type { Game } from "./types";
import { worldClubs } from "./worldDatabase";

const hungarian = new Set(
  worldClubs.filter((c) => c.league === "HUN").map((c) => c.shared),
);

// OB I uses the Hungarian head-to-head games already on the Erste schedule.
// Read the archived fixtures so a reload cannot award points or wages twice.
export function nationalTable(g: Game) {
  if (g.competition !== "ERSTE") return [];
  const rows = g.teams
    .filter((t) => hungarian.has(t.id))
    .map((team) => ({ team, gp: 0, pts: 0, rw: 0, gf: 0, ga: 0 }));
  const index = new Map(rows.map((r) => [r.team.id, r]));
  for (const f of g.schedule) {
    const a = index.get(f.home),
      b = index.get(f.away),
      r = f.result;
    if (!a || !b || !r) continue;
    [a, b].forEach((row, i) => {
      row.gp++;
      row.gf += r.goals[i];
      row.ga += r.goals[1 - i];
      const win = r.goals[i] > r.goals[1 - i];
      row.pts += win ? (r.ot ? 2 : 3) : r.ot ? 1 : 0;
      row.rw += Number(win && !r.ot);
    });
  }
  return rows.sort(
    (a, b) =>
      b.pts - a.pts ||
      b.rw - a.rw ||
      b.gf - b.ga - (a.gf - a.ga) ||
      b.gf - a.gf ||
      a.team.id.localeCompare(b.team.id),
  );
}
