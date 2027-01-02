import type { Game, Player, Result, Team } from "./types";
import { stableHash } from "./potential";
import { clamp } from "./random";

export interface PlayerOutlook {
  club: string;
  year: number;
  date: string;
  /** Last eight healthy games. Tenths of minutes, or starts for a goalie. */
  usage: number[];
  target: number;
  strain: number;
  restored: number;
  heard?: number;
  settled?: boolean;
}
/** A request stays active while the player is prepared to talk it over. */
export function reviewingTrade(game: Game, p: Player) {
  const v = p.outlook;
  return !!(p.tradeRequest?.reason === "usage" && !p.injury && !p.loan &&
    v?.club === game.user && v.year === game.year && v.restored >= 4 &&
    v.strain < 4 && game.playerRequests?.listed.some(l =>
      l.playerId === p.id && !l.public && l.reviewOffered));
}

export function temperament(p: Player) {
  return stableHash("patience/" + p.id) % 5;
}
export function outlookStage(p: Player, club: string, year: number) {
  const v = p.outlook;
  if (!v || v.club !== club || v.year !== year || p.loan) return;
  if (p.tradeRequest) return "move";
  if (v.usage.length < (p.pos === "G" ? 8 : 5)) return;
  // Do not voice a grievance about a role already restored by the coach.
  // The memory of a difficult spell falls more slowly than the current gap.
  if (shortOfTarget(v, p.pos === "G")) {
    if (v.strain >= 10 + temperament(p)) return "blocked";
    if (v.strain >= 4) return "concern";
  }
  if (v.restored >= 3 && v.settled) return "recovered";
  if (p.fatigue > 71) return "tired";
  if (p.age <= 22 && p.potential > p.ovr + 2) return "learning";
  if (p.years === 1 && !p.extension) return "future";
  return "content";
}

const unit = (p: Player) => (p.pos === "D" ? "D" : p.pos === "G" ? "G" : "F");
const level = (p: Player) => p.ovr - (p.formAdjustment ?? 0);
const goal = (p: Player, rank: number) => {
  if (rank < 0) return 0;
  if (p.pos === "G") return rank === 0 ? 0.48 : rank === 1 ? 0.16 : 0;
  if (p.pos === "D") return [17, 14, 9][Math.floor(rank / 2)] ?? 0;
  return [15, 12, 9, 6][Math.floor(rank / 3)] ?? 0;
};
export function rememberUsage(
  g: Game,
  team: Team,
  result: Result,
  date: string,
) {
  const minutes = result.iceMinutes;
  if (!minutes || g.phase !== "regular") return;
  const starters = result.startingGoalies ?? result.deployment?.starters;
  const ranked = [...team.players].sort((a, b) => level(b) - level(a));
  const places = { F: 0, D: 0, G: 0 };
  for (const p of ranked) {
    const target = goal(p, places[unit(p)]++);
    if (p.loan || p.injury || !p.years) continue;
    const goalie = p.pos === "G";
    if (goalie && !starters) continue;
    if (!p.outlook || p.outlook.year !== g.year || p.outlook.club !== team.id)
      p.outlook = {
        club: team.id,
        year: g.year,
        date: "",
        usage: [],
        strain: 0,
        target,
        restored: 0,
      };
    const v = p.outlook;
    if (v.date === date) continue;
    v.date = date;
    v.target = target;
    v.usage.push(
      goalie
        ? Number(starters!.includes(p.id))
        : Math.round((minutes[p.id] ?? 0) * 10),
    );
    if (v.usage.length > 8) v.usage.shift();
    if (v.usage.length < (goalie ? 8 : 5)) continue;
    if (v.heard) v.heard--;
    const avg = recentUsage(v, goalie);
    const short = shortOfTarget(v, goalie, avg);
    if (short) {
      v.restored = 0;
      v.settled = false;
      const before = v.strain;
      v.strain = Math.min(24, before + (v.heard ? 0.5 : 1));
      if (Math.floor(v.strain / 4) > Math.floor(before / 4)) {
        p.morale = clamp(p.morale - 2, 0, 100);
        p.motivation = clamp((p.motivation ?? 50) - 1, 0, 100);
      }
    } else if (avg >= target && avg > 0 && target > 0) {
      v.restored = Math.min(8, v.restored + 1);
      if (v.strain >= 4) v.settled = true;
      v.strain = Math.max(0, v.strain - 2);
      if (v.restored === 4 && v.settled) {
        p.morale = clamp(p.morale + 4, 0, 100);
        p.motivation = clamp((p.motivation ?? 50) + 2, 0, 100);
      }
    }
    // A reduced expectation after a signing doesn't mean a player
    // who is no longer playing is suddenly satisfied.
    if (!target) {
      v.strain = Math.max(0, v.strain - 0.5);
      v.restored = 0;
    }
    // A user gets a chance to negotiate privately through the inbox.
    // Other GMs also hear from players and can restore the role before a move.
    if (team.id === g.user) continue;
    if (p.tradeRequest?.reason === "usage" && v.restored >= 5 && v.strain <= 3)
      delete p.tradeRequest;
    if (
      !p.tradeRequest &&
      !p.extension &&
      !p.roleCommitment &&
      short &&
      v.strain >= 18 + temperament(p) &&
      (p.morale < 48 ||
        (p.relationship !== undefined && p.relationship < 42) ||
        (avg < 0.38 * target && temperament(p) <= 1)) &&
      !team.players.some((q) => q.tradeRequest?.reason === "usage")
    )
      p.tradeRequest = { year: g.year, reason: "usage" };
  }
}
export function shortOfTarget(
  v: PlayerOutlook,
  goalie: boolean,
  avg = recentUsage(v, goalie),
) {
  return v.target > 0 && avg < (goalie ? v.target : v.target - 1);
}
export function recentUsage(v: PlayerOutlook, goalie: boolean) {
  return (
    v.usage.reduce((a, b) => a + b, 0) /
    Math.max(1, v.usage.length) /
    (goalie ? 1 : 10)
  );
}
export function leaveRoom(p: Player) {
  delete p.tradeRequest;
  delete p.outlook;
  delete p.roleCommitment;
  if (p.relationship !== undefined) p.relationship = 50;
}
