import {applicableClause,reportedExit} from "./releaseClauses";
import {roundMoney,transferScale,usdPerEuro} from "./europePay";
import type { Game, InternationalCandidate, Player } from "./types";
import { stableHash, formatPotential, reportPotential } from "./potential";
import { europeanPlayerMean, playingLeague } from "./worldRules";

export const scoutServices = {
  local: { price: 0.01, coverage: 40 },
  regional: { price: 0.03, coverage: 70 },
  expert: { price: 0.08, coverage: 100 },
} as const;
export function reportPrice(g: Game, tier: keyof typeof scoutServices){
  const base=scoutServices[tier].price;
  return g.competition ? roundMoney(base*transferScale(g.competition)):base;
}
export type ScoutService = keyof typeof scoutServices;
export const scoutTiers = Object.keys(scoutServices) as ScoutService[];
export interface ScoutFile {
  playerId: string;
  league: InternationalCandidate["league"];
  service: ScoutService;
  precision: number;
  year: number;
  club: string;
  spent: number;
}
export function fileKey(g: Game, id: string) {
  return g.year + ":" + g.user + ":" + id;
}
// A published NHL out permits an exit, but does not disclose a price. Model
// this as a waiver of the selling club's discretionary fee, not a quoted €0 clause.
export function internationalExit(g:Game, c:InternationalCandidate){
  if(c.transferStatus!=="release-required"||c.player.loan)return;
  if(!g.competition&&reportedExit(c.player,g.year))return "option";
  return applicableClause(c.player,g.competition??"NHL",g.user);
}
export function internationalFee(c: InternationalCandidate,g?:Game) {
  if (c.transferStatus !== "release-required") return 0;
  const fixed=g?internationalExit(g,c):undefined;
  if(fixed==="option")return 0;
  if(fixed)return roundMoney(fixed.fee*(c.releaseRate??(g?.competition?1:usdPerEuro)));
  const level = europeanPlayerMean(c.league) ?? 70;
  if(c.player.id.startsWith("world-")&&c.player.salary>0){
    const fee=c.player.salary*Math.min(1.3,.24+Math.max(0,c.player.ovr-level+2)*.064);
    return roundMoney(fee*(c.releaseRate??1));
  }
  return roundMoney((c.releaseRate??1)*(c.player.salary>0?c.player.salary*.4:(.5+Math.max(0,c.player.ovr-level)*.12)));
}

type Subject = Pick<Player, "id" | "ovr" | "potential">;
export function draftEstimate(g: Game, p: Player) {
  const report = g.draft?.reports[p.id];
  if (
    !report ||
    !g.draft?.prospects.some((x) => x.player.id === p.id && !x.draftedBy)
  )
    return;
  const pot = reportPotential(report);
  return {
    level: report.confidence,
    exact: false,
    mid: report.estimatedOvr,
    ovr: "≈" + report.estimatedOvr,
    pot: pot.mid,
    potential: formatPotential(pot),
  };
}
export function isOutsideLeague(g: Game, p: Player) {
  if (
    !p.league ||
    p.league === (g.competition ? playingLeague(g.competition) : "NHL")
  )
    return false;
  const own = g.teams.find((t) => t.id === g.user);
  return (
    ![own?.players, own?.farm, own?.prospects, g.freeAgents].some((pool) =>
      pool?.some((x) => x.id === p.id),
    ) && !g.retired?.some((x) => x.player.id === p.id)
  );
}

// A report is an observation, never a modification of the simulation player.
// Old saves have only a coverage number. Never inherit a new manager's dossier.
export function coverage(g: Game, id: string, c?: InternationalCandidate) {
  const file = g.internationalReports?.[fileKey(g, id)];
  if (file) return scoutServices[file.service].coverage;
  const legacy = c ?? g.internationalMarket?.find((x) => x.player.id === id);
  if (!legacy || legacy.scoutedBy) return 0;
  return legacy.scouted >= 100
    ? 100
    : legacy.scouted >= 70
      ? 70
      : legacy.scouted >= 40
        ? 40
        : 0;
}
const clip = (v: number) => Math.max(1, Math.min(99, Math.round(v)));
const range = (mid: number, width: number) =>
  width ? clip(mid - width) + "–" + clip(mid + width) : String(mid);
export function scoutingGrade(g: Game, p: Subject, c?: InternationalCandidate) {
  const level = coverage(g, p.id, c);
  const file = g.internationalReports?.[fileKey(g, p.id)];
  // Stable per season and club, independent of the match RNG, filters or reloads.
  const key = fileKey(g, p.id) + "|" + level + "|";
  const error = (field: string, spread: number) =>
    (stableHash(key + field) % (spread * 2 + 1)) - spread;
  const exact = level === 100,
    regional = level === 70;
  const precision = file?.precision ?? 0;
  const margin = exact ? 0 : regional ? 2 : level ? 3 : 5 + error("width", 1);
  // Vary the public midpoint as well as the width so averaging the bounds does not reveal OVR.
  const mid = exact
    ? p.ovr
    : level
      ? clip(p.ovr + error("overall", regional ? 2 : 6 - precision))
      : clip(p.ovr + error("public", 4));
  const pot = exact
    ? p.potential
    : regional
      ? clip(Math.max(mid, p.potential + error("potential", 3 - precision)))
      : undefined;
  return {
    level,
    exact,
    mid,
    ovr: range(mid, margin),
    pot,
    potential: pot == null ? "—" : range(pot, exact ? 0 : 3),
  };
}

export function scoutReport(g: Game, p: Player, c?: InternationalCandidate) {
  const grade = scoutingGrade(g, p, c);
  const { level, exact } = grade;
  const regional = level === 70;
  const file = g.internationalReports?.[fileKey(g, p.id)];
  const key = fileKey(g, p.id) + "|" + level + "|";
  const noise = (field: string, spread: number) =>
    (stableHash(key + field) % (spread * 2 + 1)) - spread;
  const quote = (field: string, value: number) =>
    exact
      ? value
      : roundMoney(value*(1+noise(field, regional ? 12 : 35)/100));
  const goalie = [
    "reflexes",
    "goaliePosition",
    "glove",
    "reboundControl",
    "stickhandling",
  ];
  const shared = [
    "composure",
    "discipline",
    "decisions",
    "consistency",
    "resilience",
    "skating",
    "acceleration",
    "stamina",
    "durability",
  ];
  const keys = Object.keys(p.attributes).filter((k) =>
    p.pos === "G"
      ? goalie.includes(k) || shared.includes(k)
      : !goalie.includes(k),
  );
  const skills: Record<string, number> = {};
  if (level) {
    const spread = (regional ? 4 : 10) - (file?.precision ?? 0);
    // Pick fields independently of ability, so missing values disclose no ranking.
    const orderKey = fileKey(g, p.id) + "|skills|";
    const shown = exact
      ? keys
      : keys
          .sort((a, b) => stableHash(orderKey + a) - stableHash(orderKey + b))
          .slice(0, regional ? 9 : 3);
    for (const k of shown)
      skills[k] = exact
        ? p.attributes[k]
        : clip(p.attributes[k] + noise("skill:" + k, spread));
  }
  const negotiable = c?.transferStatus !== "rights-restricted" ? c : undefined;
  return {
    ...grade,
    skills,
    salary:
      negotiable && level
        ? quote("salary", negotiable.desiredSalary)
        : undefined,
    fee:
      negotiable && level >= 70
        ? negotiable.transferStatus === "free"
          ? 0
          : quote("fee", internationalFee(negotiable,g))
        : undefined,
    years: negotiable && level >= 70 ? negotiable.desiredYears : undefined,
    role: negotiable && level >= 70 ? negotiable.desiredRole : undefined,
    rivals: exact ? negotiable?.competingOffers : undefined,
    risk: exact ? negotiable?.adaptationRisk : undefined,
    leverage: exact ? negotiable?.agentLeverage : undefined,
  };
}
export type ScoutReport = ReturnType<typeof scoutReport>;
