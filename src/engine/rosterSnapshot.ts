import type { Player } from "./types";
import type { NhlRosterIdentity } from "../data/nhl-2026-27";
import data from "../data/nhl-details.json";

// api-web.nhle.com/v1/roster/{team}/current, captured 2026-12-30.
// Team, sweater number, stick side, height (cm), weight (kg).
const roster = data.players as unknown as Record<
  number,
  [string, number, "L" | "R", number, number]
>;
const affiliates: Record<string, number> = data.assignments;
export const snapshotClub = (id: number) => roster[id]?.[0];
export const affiliateClub = (id: string) => snapshotClub(affiliates[id]);
export const newcomers = data.additions as NhlRosterIdentity[];
// Editorial OVR, separate from the biographical facts and the contract fee.
export const newcomerLevel: Record<number, number> = {
  8482762: 83,
  8481577: 68,
  8480806: 70,
  8475765: 75,
  8477335: 66,
  8481708: 68,
  8483510: 71,
  8480007: 66,
};

export function attachNhlDetails(p: Player) {
  const id = p.externalId ?? affiliates[p.id];
  if (!id || !roster[id]) return;
  const [club, number, shoots, heightCm, weightKg] = roster[id];
  Object.assign(p, {
    externalId: id,
    number,
    shoots,
    heightCm,
    weightKg,
    headshot:
      "https://assets.nhle.com/mugs/nhl/20262027/" + club + "/" + id + ".png",
  });
}

// Keep the published sweaters. An injury replacement and the returning
// starter can otherwise be dressed under the same number in the game.
export function assignSweaters(players: Player[]) {
  const used = new Set<number>();
  for (const p of [...players].sort(
    (a, b) => Number(!!roster[b.externalId!]) - Number(!!roster[a.externalId!]),
  )) {
    if (used.has(p.number) || !p.number) {
      let n = 1;
      while (used.has(n)) n++;
      p.number = n;
    }
    used.add(p.number);
  }
}
