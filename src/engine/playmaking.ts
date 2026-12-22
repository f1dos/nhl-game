import archive from "../data/pre-career-stats.json";
import { clamp } from "./random";
import type { Player } from "./types";

const seasons: Record<string, (string | number | null)[][]> = archive;

// A prior for the player's role, not a points target. Fade the pre-save
// sample as real seasons accrue. Never use playoff totals or a hot week.
export function creationSkill(p: Player) {
  if (p.pos === "G") return 0;
  const a = p.attributes;
  const skill = 0.54 * a.passing + 0.26 * a.puckControl + 0.2 * a.decisions;
  const rating = p.ovr - (p.formAdjustment ?? 0);
  const elite = clamp((rating - 80) / 13, 0, 1);
  const ability = clamp(
    (skill - 81) / 16 + (p.archetype === "Playmaker" ? 0.12 : 0),
    0,
    1,
  );
  const years = p.history.filter((h) => !h.stage).slice(-3);
  const first = years.length === 3 ? years[0].year : 2023 + years.length;
  let games = 0,
    goals = 0,
    assists = 0;
  const key = String(p.externalId ?? p.id.replace(/^draft-\d{4}-/, ""));
  for (const [year, league, , phase, gp, g, ast] of seasons[key] ?? []) {
    if (
      league !== "NHL" ||
      phase !== 2 ||
      Number(year) < first ||
      Number(year) >= 2026
    )
      continue;
    games += Number(gp);
    goals += Number(g);
    assists += Number(ast);
  }
  for (const { stats: s } of years) {
    games += s.gp;
    goals += s.g;
    assists += s.a;
  }
  const pace = clamp((assists / Math.max(1, games) - 0.4) / 0.62, 0, 1);
  const share = clamp(
    (assists / Math.max(1, assists + goals) - 0.5) / 0.22,
    0,
    1,
  );
  const sample = Math.min(1, games / 100);
  const profile =
    ability * (1 - 0.68 * sample) + sample * pace * (0.4 + 0.28 * share);
  return profile * (0.2 + 0.8 * elite);
}

// Read possession backwards so A → B → C → A → shooter credits A and C.
// Only players from this possession can get a point, including on tips.
export function lastAssists(touches: string[], scorer: string) {
  const helpers: string[] = [];
  for (let i = touches.length - 1; i >= 0 && helpers.length < 2; i--) {
    const id = touches[i];
    if (id !== scorer && !helpers.includes(id)) helpers.push(id);
  }
  return helpers;
}
