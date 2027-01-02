import nhlStyles from "../data/nhl-styles-2026-27.json";
import internationalStyles from "../data/international-styles-2026-27.json";
import registrations from "../data/style-links-2026-27.json";
import goalieUsage from "../data/goalie-usage-2026-27.json";
import samples from "../data/style-samples-2026-27.json";
import { archetypes, adjustRosterOverall, rolesFor, type Archetype } from "./ratings";
import { clamp } from "./random";
import type { Player, Position } from "./types";

type Source = NonNullable<Player["styleSource"]>;
type Sample = [name: string, games: number, goals: number, assists: number, pim?: number, shots?: number, blocks?: number, draws?: number];
type Style = { role: Archetype; source: Source };
type Usage = [name:string, league:string, year:number, games:number, gaa:number, savePct:number, minutes:number, saves:number];
const keepers = goalieUsage as unknown as Record<string, Usage | undefined>;
const lines = samples as unknown as Record<string, Sample | undefined>;
const links = registrations as unknown as Record<string, [string | number, number] | undefined>;
const profiles = nhlStyles as unknown as Record<number, [string, Archetype] | undefined>;
const normalize = (s: string) => s.normalize("NFD").toLowerCase().replace(/[^\p{L}]/gu, "");
export function styleIdentity(name: string, birth: string) {
  return normalize(name) + "/" + birth;
}

const named = new Map(Object.entries(internationalStyles).map(([name, role]) => [normalize(name), role as Archetype]));

// Only fictional players derive their specialisation from the generated skill spread.
// When upgrading an old career, remove the old lottery's bias before comparing strengths.
export function naturalStyle(pos: Position, skills: Player["attributes"], old?: Archetype): Archetype {
  const prior: string[] = old && rolesFor(pos).includes(old) ? archetypes[old] : [];
  const score = (role: Archetype) => archetypes[role].reduce((n, k) =>
    n + (skills[k] ?? 0) - (prior.includes(k) ? 8 : 0), 0) / archetypes[role].length;
  return rolesFor(pos).reduce((a, b) => score(b) > score(a) ? b : a);
}

// A name check protects recycled roster slots. A goalie workload is NOT
// evidence of butterfly vs hybrid technique, so never use it to pick one.
export function goalieRecord(p:Player) {
  if (p.pos !== "G" || p.identitySource === "generated") return;
  const source = p.birthDate ? links[styleIdentity(p.name,p.birthDate)]?.[0] : undefined;
  const line = keepers[typeof source === "string" ? source : p.id.replace(/^draft-\d{4}-/, "")];
  return line && normalize(line[0]) === normalize(p.name) ? line : undefined;
}

function production(p:Player) {
  const name = normalize(p.name);
  const link = p.birthDate ? links[styleIdentity(p.name,p.birthDate)] : undefined;
  const id = typeof link?.[0] === "string" ? link[0] : p.id.replace(/^draft-\d{4}-/, "");
  const line = lines[id];
  return Array.isArray(line) && normalize(line[0]) === name ? line : undefined;
}

export function evidenceLabel(p:Player) {
  const net = goalieRecord(p);
  if (net) return net[1] + " " + net[2] + "/" + String(net[2]+1).slice(-2) + " · " +
    net[3] + " GP · " + (net[5]*100).toFixed(1) + "% SV · " + net[4].toFixed(2) + " GAA";
  if (p.styleSource !== "stats" && p.styleSource !== "sample") return;
  const row = production(p);
  if (!row) return;
  const [,gp,g,a,pim,shots,blocks,draws] = row;
  return [gp+" GP",g<0?a+" PTS":g+" G · "+a+" A",pim && pim+" PIM",shots && shots+" SOG",
    blocks && blocks+" BLK",draws && draws+" FO"].filter(Boolean).join(" · ");
}

// A split matters only with enough games and scoring events. -1 means the
// source reports total points only; never read those points as assists.
function fromProduction(p: Player, [, gp, g, a, pim = 0, shots = 0, blocks = 0, draws = 0]: Sample, weight = p.weightKg): Archetype | undefined {
  if (p.pos === "G" || gp < 10) return;
  const points = g < 0 ? a : g + a;
  const rate = points / gp;
  const split = g >= 0 && points >= 6;
  const share = split ? g / points : 0;
  const physical = (weight ?? 0) >= 90 && pim / gp >= .7 && gp >= 16;
  if (p.pos === "D") {
    if (points >= 7 && (rate >= .58 || (rate >= .4 && (g / gp >= .14 || shots / gp >= 2.2))))
      return "Offensive Defenseman";
    if (split && share <= .28 && rate >= .31) return "Puck-Moving Defenseman";
    if (gp >= 20 && rate < .25 && (blocks / gp >= 1.35 || (rate < .18 && physical))) return "Defensive Defenseman";
    if (gp >= 16 && g >= 0 && a >= 5 && a >= 3*g && rate >= .25) return "Puck-Moving Defenseman";
    if (gp >= 18 && rate < .2 && blocks / gp >= .95 && shots > 0 && shots / gp < 1) return "Defensive Defenseman";
    if (gp >= 18 && g >= 0 && (rate >= .18 || blocks > 0 || shots > 0)) return "Two-Way Defenseman";
    return;
  }
  if (split && rate >= .37 && share <= .33 && a >= 6) return "Playmaker";
  if (physical && rate >= .42 && g / gp >= .18) return "Power Forward";
  if (split && g >= 5 && g / gp >= .23 && (share >= .51 || (share >= .43 && shots / gp >= 2.7))) return "Sniper";
  if (gp >= 20 && rate < .38 && blocks / gp >= .75 && draws / gp >= 7) return "Defensive Forward";
  if (physical && rate < .36 && pim / gp >= 1) return "Grinder";
  if (split && rate >= .68 && share < .43 && a >= 8) return "Playmaker";
  if (split && rate >= .65 && g / gp >= .36) return "Sniper";
  if (split && gp >= 18 && a >= 6 && rate >= .29 && a >= 2.5*g) return "Playmaker";
  if (split && gp >= 18 && g >= 6 && share >= .56 && shots/gp >= 1.65) return "Sniper";
  if (gp >= 18 && (blocks / gp >= .6 || (split && rate >= .25 && share >= .32 && share < .51))) return "Two-Way Forward";
  if (gp >= 24 && g >= 0 && (points >= 5 || shots >= 25 || draws >= 90)) return "Two-Way Forward";
}

// Short samples only suggest a tendency. Shrink the goal fraction toward
// the position mean; a lone goal or a scoreless stint never defines a role.
export function sampleStyle(pos:Position, [,gp,g,a,pim=0,shots=0,blocks=0,draws=0]:Sample, weight=0): Archetype {
  const neutral = projection(pos);
  if (gp < 3 || pos === "G") return neutral;
  const pts = g < 0 ? a : g + a;
  if (pos === "D") {
    if (pts >= 5 && (pts + 1)/(gp + 5) >= .55) return "Offensive Defenseman";
    if (g >= 0 && a >= 4 && a >= 3*g && a/gp >= .25) return "Puck-Moving Defenseman";
    if (gp >= 8 && blocks/gp >= 1.25 && pts/gp < .25) return "Defensive Defenseman";
    return neutral;
  }
  if (g < 0) return neutral;
  const share = (g + 2)/(pts + 5);
  if (gp >= 7 && weight >= 90 && pim/gp >= 1 && g >= 2 && pts/gp >= .5) return "Power Forward";
  if (g >= 3 && share >= .54 && (g/gp >= .3 || shots/gp >= 2.25)) return "Sniper";
  if (a >= 4 && share <= .33 && a/gp >= .3) return "Playmaker";
  if (gp >= 8 && blocks/gp >= .8 && draws/gp >= 7 && pts/gp < .4) return "Defensive Forward";
  return neutral;
}

// Avoid inferring a defensive specialist from missing box scores. A positional
// default stays visibly provisional and can be superseded by a season of play.
function projection(pos: Position): Archetype {
  return pos === "G" ? "Hybrid" : pos === "D" ? "Two-Way Defenseman" : "Two-Way Forward";
}

function careerRole(p: Player) {
  const line: Sample = [p.name, 0, 0, 0, 0, 0];
  for (const { stats } of (p.history ?? []).filter(h => !h.stage).slice(-2)) {
    if (!stats?.gp) continue;
    line[1] += stats.gp;
    line[2] += stats.g;
    line[3] += stats.a;
    line[4] = (line[4] ?? 0) + (stats.pim ?? 0);
    line[5] = (line[5] ?? 0) + (stats.sog ?? 0);
  }
  return line[1] >= 20 ? fromProduction(p, line) : undefined;
}

function resolveStyle(p: Player): Style {
  const possible = rolesFor(p.pos);
  const external = p.externalId && p.identitySource !== "generated" ? profiles[p.externalId] : undefined;
  if (external && possible.includes(external[1])) return {role: external[1], source: "profile"};
  if (p.identitySource === "generated" || (!p.identitySource && !p.externalId && !/^(?:world-|nhl-|ahl-|ohl-)/.test(p.id))) {
    const keep = p.styleSource === "generated" && p.archetype && possible.includes(p.archetype);
    return {role: keep ? p.archetype! : naturalStyle(p.pos, p.attributes, p.archetype), source: "generated"};
  }
  const key = normalize(p.name);
  const link = p.birthDate ? links[styleIdentity(p.name,p.birthDate)] : undefined;
  const sourceId = link?.[0];
  const profile = (typeof sourceId === "number" ? profiles[sourceId]?.[1] : undefined) ?? named.get(key);
  if (profile && possible.includes(profile)) return {role: profile, source: "profile"};
  const sample = p.pos !== "G" ? production(p) : undefined;
  if (sample) {
    const role = fromProduction(p, sample, link?.[1]);
    if (role) return {role, source:"stats"};
  }
  const observed = careerRole(p);
  if (observed) return {role: observed, source:"career"};
  if (p.styleSource === "career" && p.archetype && possible.includes(p.archetype))
    return {role:p.archetype, source:"career"};
  if (sample && sample[1] > 0) return {role:sampleStyle(p.pos, sample, link?.[1] ?? p.weightKg), source:"sample"};
  return {role:projection(p.pos), source:"projection"};
}

// Complementary skills distinguish e.g. a rushing defender from a point shooter.
const signature: Record<number, string[]> = {
  8478402: ["speed", "acceleration", "skating", "stickhandling"],
  8480800: ["skating", "puckControl", "firstPass", "acceleration"],
  8480069: ["skating", "puckControl", "acceleration"],
  8477492: ["speed", "acceleration", "shooting"],
  8471214: ["shooting", "accuracy", "offPuck"],
  8479318: ["shooting", "accuracy", "stickhandling"],
  8477934: ["passing", "composure", "faceoffs"],
  8471675: ["faceoffs", "offensivePosition", "strength"],
};

export function syncPlayingStyle(p: Player) {
  // A goalie temporarily dressed as a skater keeps the original goaltending
  // profile. The out-of-position rating is computed separately by syncGoalieRole.
  if (p.goalieRatedAt && p.pos !== "G") return;
  const {role, source} = resolveStyle(p);
  const old = p.archetype;
  if (role === old && source === p.styleSource) return;
  const target = p.ovr;
  const skills = p.attributes;
  const before: string[] = old && rolesFor(p.pos).includes(old) && p.styleSource !== "projection" ? archetypes[old] : [];
  const after: string[] = source === "projection" ? [] : archetypes[role];
  // Do not re-roll the player. Transfer the creation bonus, preserving
  // development, contracts, potential, form and the exact displayed OVR.
  const oldBonus = p.styleSource === "sample" ? 3 : 8;
  const newBonus = source === "sample" ? 3 : 8;
  for (const k of new Set([...before,...after])) {
    const delta = Number(after.includes(k))*newBonus - Number(before.includes(k))*oldBonus;
    if (delta) skills[k] = clamp(skills[k]+delta,30,99);
  }
  p.archetype = role;
  p.styleSource = source;
  if (source === "profile" || source === "stats") {
    for (const k of after) skills[k] = Math.max(skills[k], Math.min(99, target + (source === "profile" ? 6 : 3)));
    for (const k of signature[p.externalId ?? 0] ?? [])
      skills[k] = Math.max(skills[k], Math.min(99, target + 9));
  }
  adjustRosterOverall(p, target, after);
}

export function reviewPlayingStyle(p: Player) {
  if (!p.styleSource || p.styleSource === "projection" || p.styleSource === "sample" || p.styleSource === "career") syncPlayingStyle(p);
}

export function styleLabel(p: Player) {
  return (p.styleSource === "projection" || p.styleSource === "sample") && p.archetype ? "≈ " + p.archetype : p.archetype;
}
