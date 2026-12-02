import type { Game, Player } from "./types";

export function playerTrades(g: Game, p: Player) {
  return (g.transactions ?? []).filter(entry => {
    if (entry.playerIds) return entry.playerIds.includes(p.id);
    // Legacy deals stored two asset lists or two acquisition sentences.
    const sides = entry.message.split("; ");
    if (sides.length !== 2) return false;
    return sides.some(side => {
      const assets = /^\S+ → \S+: (.+)$/.exec(side)?.[1];
      if (assets) return assets.split(", ").includes(p.name);
      return /^\S+ (?:получает|acquire) (.+)$/.exec(side)?.[1] === p.name;
    });
  });
}

export function tradeRoute(t: NonNullable<Game["transactions"]>[number], p: Player) {
  const move = t.moves?.find(m => m.id === p.id);
  if (move) return move;
  const sides = t.message.split("; ");
  for (const [i,side] of sides.entries()) {
    const arrow = /^(\S+) → (\S+): (.+)$/.exec(side);
    if (arrow?.[3].split(", ").includes(p.name))
      return {from:arrow[1],to:arrow[2],ovr:undefined};
    const acquired = /^(\S+) (?:получает|acquire) (.+)$/.exec(side);
    if (acquired?.[2] === p.name && sides.length === 2)
      return {from:sides[1-i].split(" ")[0],to:acquired[1],ovr:undefined};
  }
}
