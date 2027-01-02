import type { Game, Player } from "./types";

export function recordContract(g: Game, team: string, p: Player, action: "sign" | "extend", date=g.calendar?.date) {
  (g.contractHistory ??= []).push({
    year: g.year, date, team, player: p.name, playerId: p.id,
    years: p.years, salary: p.salary, action,
    ...(p.contractExtras?{contractExtras:{...p.contractExtras}}:{}),
    ...(p.tradeProtection?{tradeProtection:structuredClone(p.tradeProtection)}:{}),
    ...(p.releaseClause?{releaseClause:{...p.releaseClause}}:{}),
  });
}
