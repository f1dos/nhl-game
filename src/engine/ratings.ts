import {clamp} from './random';
import {leagueIds, leagues, playingLeague, worldRatingModel, worldRatingsRevision, worldRatingShift} from './worldRules';
import type {Game, Player, Position, Team} from './types';
export const archetypes = {
 Sniper:['accuracy','shooting','offensivePosition'],
 Playmaker:['passing','puckControl','decisions'],
 'Power Forward':['strength','checking','offensivePosition'],
 'Two-Way Forward':['defensivePosition','passing','teamwork'],
 Grinder:['checking','strength','stamina'],
 'Defensive Forward':['penaltyKill','defensivePosition','faceoffs'],
 'Offensive Defenseman':['shooting','passing','offensivePosition'],
 'Defensive Defenseman':['blocking','checking','defensivePosition'],
 'Two-Way Defenseman':['defensivePosition','firstPass','skating'],
 'Puck-Moving Defenseman':['firstPass','puckControl','skating'],
 Butterfly:['reflexes','reboundControl','goaliePosition'],
 Hybrid:['reflexes','glove','composure'],
};
export type Archetype=keyof typeof archetypes;
const roles=Object.keys(archetypes) as Archetype[];
const positions={G:roles.slice(10),D:roles.slice(6,10),F:roles.slice(0,6)};
export function rolesFor(pos:Position):Archetype[]{
 return positions[pos==='G'||pos==='D'?pos:'F'].slice();
}

// Attribute coefficients depend on position and archetype only. Compile
// once, keeping the insertion order of every weight and the original rounding.
function compileWeights(pos:Position,role?:Archetype){
 const weights:Record<string,number>=pos==='G'
 ? {reflexes:5,goaliePosition:4,reboundControl:3,glove:3,composure:2,consistency:1}
 :pos==='D'?{defensivePosition:5,blocking:3,checking:2,firstPass:3,skating:3,decisions:2}
 :{accuracy:3,shooting:2,passing:3,puckControl:3,speed:2,offensivePosition:3,teamwork:2,...(pos==='C'?{faceoffs:2}:{})};
 if(role&&rolesFor(pos).includes(role))for(const key of archetypes[role])weights[key]=(weights[key]||0)+2;
 const values=Object.values(weights);
 return {keys:Object.keys(weights),values,total:values.reduce((sum,w)=>sum+w,0)};
}
const coefficients=new Map<string,ReturnType<typeof compileWeights>>();
export function overall(pos:Position,a:Record<string,number>,role?:Archetype){
 const key=pos+":"+(role??"");
 let formula=coefficients.get(key);
 if(!formula){
   formula=compileWeights(pos,role);
   coefficients.set(key,formula);
 }
 let sum=0;
 for(let i=0;i<formula.keys.length;i++)sum+=a[formula.keys[i]]*formula.values[i];
 return Math.round(sum/formula.total);
}

// A goalie can make an outlet pass and read an attack. Finishing, draws,
// skating a full shift and defending a rush are separate specializations.
// These are starting ranges on the game's scale, not a match-result penalty.
const skaterRanges: Record<string, [number, number]> = {
  shooting: [36, 61], accuracy: [34, 57], faceoffs: [30, 48],
  offensivePosition: [36, 58], offPuck: [38, 60], puckControl: [42, 63],
  passing: [46, 70], firstPass: [49, 73], defensivePosition: [45, 68],
  checking: [35, 57], blocking: [46, 68], penaltyKill: [39, 61],
  skating: [45, 66], speed: [42, 65], acceleration: [43, 66],
};
const goalieKeys = new Set(["reflexes", "glove", "goaliePosition", "reboundControl", "stickhandling"]);

/** Preserve the spread and random stream from player creation, including legacy saves. */
export function syncGoalieRole(p: Player): boolean {
  if (p.goalieRatedAt === p.pos) return false;
  if (!p.goalieRatedAt) {
    if (p.pos !== "G" && p.archetype !== "Butterfly" && p.archetype !== "Hybrid") return false;
    for (const [key, [min, max]] of Object.entries(skaterRanges)) {
      const raw = p.attributes[key] ?? 50;
      p.attributes[key] = Math.round(min + (max - min) * clamp((raw - 35) / 64, 0, 1));
    }
    p.goalieRatedAt = "G";
    if (p.pos === "G") return false;
  }
  // Imported/sandbox lineups can change pos directly. Rebase development
  // once per switch, never on every shift, save or line shuffle.
  if (p.goalieRatedAt === "G") p.goaliePotential = p.potentialBeforeForm ?? p.potential;
  p.goalieRatedAt = p.pos;
  p.ovr = overall(p.pos, p.attributes, p.archetype);
  const base = p.ovr - (p.formAdjustment ?? 0);
  p.trainingStartOverall = p.seasonOpeningOverall = base;
  p.potentialBeforeForm = undefined;
  if (p.pos === "G") {
    p.potential = Math.max(p.ovr, p.goaliePotential ?? base);
    delete p.goaliePotential;
  } else {
    p.potential = Math.max(p.ovr, Math.min(base + 5, p.goaliePotential ?? base));
  }
  return true;
}

export function syncGoalieRoles(team: Team) {
  let changed = false;
  for (const p of team.players) if (syncGoalieRole(p)) changed = true;
  if (changed) team.strengthRating = teamOverall(team);
}

export const rosterAverage = (team: Team) =>
  team.players.reduce((sum, player) => sum + player.ovr, 0) / Math.max(1, team.players.length);
export const europeanClubCeiling = 76;
export function clubOverall(average: number, competition?: Team["competition"]) {
  const value = Math.round(average) + 8;
  return competition ? Math.min(europeanClubCeiling, value) : value;
}
export const teamOverall = (team: Team) => clubOverall(
  rosterAverage(team) + (team.competition ? team.leagueRatingOffset ?? 0 : 0), team.competition,
);

// A career simulates just one domestic league. At rollover, remove common
// roster inflation against the static foreign clubs. Keep the offset fixed
// through the season so transactions affect only the teams involved.
export function calibrateLeague(teams: Team[]) {
  const league=teams[0]?.competition;
  if (!league || (teams.length!==leagues[league].clubs && !(league==="LIIGA"&&teams.length===14||league==="MESTIS"&&teams.length===10)) || !teams.every(t=>t.competition===league)) return;
  const mean=teams.reduce((sum,t)=>sum+rosterAverage(t),0)/teams.length;
  const offset=leagues[league].level-Math.round(mean);
  for(const t of teams)t.leagueRatingOffset=offset;
}

/** Rating edits and hot streaks in net must not train a goalie's wrist shot. */
export function shiftAttributes(p: Player, delta: number, floor = 30) {
  for (const key of Object.keys(p.attributes)) {
    if (p.pos === "G" && Object.hasOwn(skaterRanges, key)) continue;
    if (p.goalieRatedAt && p.pos !== "G" && goalieKeys.has(key)) continue;
    p.attributes[key] = clamp(p.attributes[key] + delta, floor, 99);
  }
}

export function setPlayerOverall(player: Player, target: number) {
  for (let pass = 0; pass < 6; pass++) {
    const delta =
      target - overall(player.pos, player.attributes, player.archetype);
    if (!delta) break;
    shiftAttributes(player, delta);
  }
  player.ovr = overall(player.pos, player.attributes, player.archetype);
}

// Small roster corrections should only touch attributes that count toward OVR.
// Start with the highest weights and stop as soon as the rounded rating changes.
export function adjustRosterOverall(player: Player, target: number) {
  const { pos, attributes, archetype } = player;
  const { keys, values } = compileWeights(pos, archetype);
  const skills = keys.map((key, i) => ({ key, weight: values[i] }))
    .sort((a, b) => b.weight - a.weight);
  player.ovr = overall(pos, attributes, archetype);
  const step = Math.sign(target - player.ovr);
  for (let pass = 0; player.ovr !== target && pass < 99 - 30; pass++) {
    for (const { key } of skills) {
      const next = clamp(attributes[key] + step, 30, 99);
      if (next === attributes[key]) continue;
      attributes[key] = next;
      player.ovr = overall(pos, attributes, archetype);
      if (player.ovr === target) return;
    }
  }
}

// Shift the live roster, never a historical season or an NHL signing.
// Move the season baselines with OVR so the change isn't shown as training.
export function migrateWorldRatings(g: Game) {
  if ((g.worldRatingsRevision ?? 0) >= worldRatingsRevision) return;
  const adjust = (p: Player, shift: number) => {
    const before = p.ovr;
    setPlayerOverall(p, clamp(before + shift, 30, 99));
    const delta = p.ovr - before;
    if (p.trainingStartOverall !== undefined) p.trainingStartOverall += delta;
    if (p.seasonOpeningOverall !== undefined) p.seasonOpeningOverall += delta;
    if (p.potentialBeforeForm !== undefined) p.potentialBeforeForm = clamp(p.potentialBeforeForm + delta, 30, 99);
    p.potential = clamp(p.potential + delta, p.ovr, 99);
  };
  if (g.competition && g.dataSource?.ratingModel === "World 2026/27 v2") {
    const shift = worldRatingShift(g.competition);
    for (const team of g.teams) {
      for (const p of [...team.players, ...(team.farm ?? []), ...(team.prospects ?? [])]) adjust(p, shift);
    }
    for (const p of g.freeAgents ?? []) {
      if (p.league === playingLeague(g.competition)) adjust(p, shift);
    }
    g.dataSource.ratingModel = worldRatingModel;
  }
  for (const entry of g.internationalMarket ?? []) {
    const league = leagueIds.find(id => playingLeague(id) === entry.league);
    if (league) adjust(entry.player, worldRatingShift(league));
  }
  g.worldRatingsRevision = worldRatingsRevision;
}

export function resolveOpeningInjury(player: Player) {
  if (!player.openingInjuryReturn || player.openingInjuryResolved) return;
  if (player.goalieRatedAt && player.pos !== "G") return;
  setPlayerOverall(player, player.openingInjuryReturn);
  player.formAdjustment = 0;
  player.performanceForm = 0;
  player.potential = Math.max(player.ovr, player.potentialBeforeForm ?? player.potential);
  player.potentialBeforeForm = undefined;
  player.openingInjuryResolved = true;
}
