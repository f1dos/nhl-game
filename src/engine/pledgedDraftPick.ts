import type { Game } from "./types";

/** A second pick pledged as a substitute must stay available until the condition settles. */
export function pledgedDraftPick(g: Game, id: string) {
  if(g.summerMarket?.sheets.some(s=>!s.result&&s.picks.includes(id)))return true;
  if (!g.realTradeSnapshot) return false;
  const decisionYear: Record<string, number> = {
    "2028-1-MTL": 2027, "2030-1-MTL": 2029, "2031-1-NYR": 2030, "2028-2-BOS": 2028,
  };
  const year = decisionYear[id];
  if (!year || g.year >= year) return false;
  if (g.draft?.year === year && g.draft.status !== "scouting") return false;
  if (id === "2028-2-BOS" && g.draftAssets?.find(p => p.id === id)?.currentTeam !== "BOS") return false;
  return true;
}
