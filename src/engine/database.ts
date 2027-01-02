import { naturalStyle, syncPlayingStyle } from "./playingStyle";
import standings from "../data/nhl-standings.json";
import { affiliateClub as snapshotAffiliate, snapshotClub, newcomers, newcomerLevel, attachNhlDetails, assignSweaters } from "./rosterSnapshot";
import { linkEntryIdentity } from "./prospectIndex";
import {refreshNhlHolds} from "./nhlReserve";
import { unsigned } from "../data/unsigned-2026-27";
import { ageOnDate, careerDate, syncPlayerAges } from "./playerAge";
import {minorVeto} from "./tradeProtection";
import { worldClub, startWorldCareer, foreignWindow } from "./worldDatabase";
import { europeanPlayerMean, worldRatingsRevision } from "./worldRules";
import { initialDraftAssets } from "./management";
import { retainedByClub } from "../data/annual-contracts";
import { applyAnnualContract } from "./annualContract";
import { addedTradePlayers, seasonTrades } from "../data/season-trades";
import { regenPortraitIndex } from "./regenPortraitIndex";
import { barzal, floridaRatings, openingRatings, revisionThreeRatings, revisionFiveRatings, revisionSixRatings, revisionSevenRatings, revisionEightRatings, revisionEightSnapshot, revisionNineRatings, revisionTenRatings, rosterUpdate } from "../data/opening-ratings";
import { revisionTwelveOveralls, revisionFifteenRatings } from "../data/opening-ratings";
import { registerRoster } from "./contracts";
import type { Locale } from "../i18n/locales";
import { tx } from "./text";
import { RULES } from "./rules";
export { setPlayerOverall } from './ratings';
export { teamOverall } from "./ratings";
import { archetypes, overall, setPlayerOverall, adjustRosterOverall, shiftAttributes, syncGoalieRole, syncGoalieRoles, rosterAverage, teamOverall } from "./ratings";
import { allPlayers, assignPotential, computePotential, ensurePotentialModel, stableHash } from "./potential";
import { RNG, clamp } from "./random";
import {
  emptyRecord,
  emptyStats,
  type Team,
  type Player,
  type Position,
  type Game,
} from "./types";
import { makeSchedule } from "./season";
import { nationalName } from "./names";
import { ensureSpecialTeams } from "./tactics";
import { ensureUserIceTime } from "./iceTime";
import {
  NHL_DATA_META,
  NHL_PLAYER_RATINGS,
  NHL_ROSTERS,

  NHL_TEAM_LOGOS,
  type NhlRosterIdentity,
} from "../data/nhl-2026-27";
import {
  NHL_CONTRACTS_BY_NAME,
} from "../data/nhl-contracts-2026-27";
import { NHL_INJURIES, NHL_INJURY_META } from "../data/nhl-injuries-2026-27";
import {
  AHL_ROSTERS,
  OHL_ROSTERS,
  MINOR_LEAGUE_META,
  type MinorLeagueIdentity,
} from "../data/minor-leagues-2026-27";

const terminatedAffiliateSpc = new Set(["ahl-10145","ahl-8654"]);
export const clubs = [
  ["BOS", "Boston", "Bruins", "Atlantic", "#eab743"],
  ["BUF", "Buffalo", "Sabres", "Atlantic", "#3267be"],
  ["DET", "Detroit", "Red Wings", "Atlantic", "#e34646"],
  ["FLA", "Florida", "Panthers", "Atlantic", "#ce4756"],
  ["MTL", "Montréal", "Canadiens", "Atlantic", "#d64658"],
  ["OTT", "Ottawa", "Senators", "Atlantic", "#c14a51"],
  ["TBL", "Tampa Bay", "Lightning", "Atlantic", "#4483df"],
  ["TOR", "Toronto", "Maple Leafs", "Atlantic", "#5389d8"],
  ["CAR", "Carolina", "Hurricanes", "Metropolitan", "#e05258"],
  ["CBJ", "Columbus", "Blue Jackets", "Metropolitan", "#708dc3"],
  ["NJD", "New Jersey", "Devils", "Metropolitan", "#df5252"],
  ["NYI", "New York", "Islanders", "Metropolitan", "#f38b42"],
  ["NYR", "New York", "Rangers", "Metropolitan", "#487dd4"],
  ["PHI", "Philadelphia", "Flyers", "Metropolitan", "#ed773d"],
  ["PIT", "Pittsburgh", "Penguins", "Metropolitan", "#e7bf50"],
  ["WSH", "Washington", "Capitals", "Metropolitan", "#cf5365"],
  ["CHI", "Chicago", "Blackhawks", "Central", "#d35355"],
  ["COL", "Colorado", "Avalanche", "Central", "#a76d84"],
  ["DAL", "Dallas", "Stars", "Central", "#51b491"],
  ["MIN", "Minnesota", "Wild", "Central", "#6db48e"],
  ["NSH", "Nashville", "Predators", "Central", "#eabd43"],
  ["STL", "St. Louis", "Blues", "Central", "#548ce4"],
  ["UTA", "Utah", "Mammoth", "Central", "#8cb9d2"],
  ["WPG", "Winnipeg", "Jets", "Central", "#789bc6"],
  ["ANA", "Anaheim", "Ducks", "Pacific", "#f19454"],
  ["CGY", "Calgary", "Flames", "Pacific", "#e65c50"],
  ["EDM", "Edmonton", "Oilers", "Pacific", "#f28c4e"],
  ["LAK", "Los Angeles", "Kings", "Pacific", "#b7c0ca"],
  ["SJS", "San Jose", "Sharks", "Pacific", "#48b2b6"],
  ["SEA", "Seattle", "Kraken", "Pacific", "#75c5cd"],
  ["VAN", "Vancouver", "Canucks", "Pacific", "#5b9fdb"],
  ["VGK", "Vegas", "Golden Knights", "Pacific", "#cbb46e"],
];
export const attributes = [
  "shooting",
  "accuracy",
  "passing",
  "puckControl",
  "speed",
  "acceleration",
  "offensivePosition",
  "offPuck",
  "faceoffs",
  "strength",
  "defensivePosition",
  "checking",
  "blocking",
  "firstPass",
  "skating",
  "penaltyKill",
  "reflexes",
  "goaliePosition",
  "glove",
  "reboundControl",
  "stickhandling",
  "composure",
  "discipline",
  "leadership",
  "decisions",
  "consistency",
  "teamwork",
  "resilience",
  "stamina",
  "durability",
];
const first = [
  "Alex",
  "Nikita",
  "Oliver",
  "Elias",
  "Lucas",
  "Mika",
  "Noah",
  "Anton",
  "William",
  "Leo",
  "Dylan",
  "Felix",
  "Viktor",
  "Max",
  "Simon",
  "Liam",
  "Owen",
  "Theo",
  "Ivan",
  "Matteo",
  "Erik",
  "Jakub",
  "Adam",
  "Samuel",
];
const last = [
  "Norberg",
  "Volkov",
  "Mercier",
  "Hawthorne",
  "Kovalenko",
  "Lindholm",
  "Beaulieu",
  "Sorensen",
  "Whitmore",
  "Petrov",
  "Lavoie",
  "Nyberg",
  "Novak",
  "Ellis",
  "Fournier",
  "Sokolov",
  "Berglund",
  "Callahan",
  "Vesely",
  "Morozov",
  "Havel",
  "Dahl",
  "Royce",
  "Keller",
];
export function createPlayer(
  r: RNG,
  id: string,
  pos: Position,
  level = 73,
  usedSurnames?: Set<string>,
): Player {
  const base = clamp(level + r.int(-10, 10), 48, 91);
  const attrs = Object.fromEntries(
    attributes.map((a) => [a, clamp(base + r.int(-12, 12), 35, 98)]),
  );
  r.next(); // Keep the career seed stream aligned across the style migration.
  const archetype = naturalStyle(pos, attrs);
  for (const key of archetypes[archetype])
    attrs[key] = clamp(attrs[key] + 8, 35, 98);
  const ovr = overall(pos, attrs, archetype);
  const player: Player = {
    archetype,
    styleSource: "generated",
    id,
    // The two draws stay so seeded careers keep the same random stream; the
    // visible name is chosen below to match the player's nationality.
    name: `${r.pick(first)} ${r.pick(last)}`,
    number: r.int(2, 98),
    pos,
    age: r.int(19, 35),
    nation: r.pick(["CAN", "USA", "SWE", "FIN", "CZE", "RUS"]),
    attributes: attrs,
    ovr,
    // Draw kept so seeded careers keep the same rosters; set by the model below.
    potential: (r.int(0, 15), ovr),
    salary:
      Math.round((0.8 + Math.pow(Math.max(0, ovr - 58) / 13, 2)) * 100) / 100,
    years: r.int(1, 5),
    fatigue: 0,
    morale: 50,
    injury: 0,
    stats: emptyStats(),
    history: [],
  };
  syncGoalieRole(player);
  player.name = nationalName(player.nation, `${id}:${r.seed}`, usedSurnames);
  player.portraitIndex = regenPortraitIndex(id);
  assignPotential(player);
  return player;
}
export function autoLines(t: Team) {
  syncGoalieRoles(t);
  const pick = (p: Position, n: number) =>
    t.players
      .filter((x) => x.pos === p)
      .sort(
        (a, b) =>
          (a.injury > 0 ? 1 : 0) - (b.injury > 0 ? 1 : 0) || b.ovr - a.ovr,
      )
      .slice(0, n)
      .map((x) => x.id);
  const forwards = t.players
      .filter((x) => x.pos !== "D" && x.pos !== "G")
      .sort(
        (a, b) =>
          (a.injury > 0 ? 1 : 0) - (b.injury > 0 ? 1 : 0) || b.ovr - a.ovr,
      )
      .slice(0, 12)
      .map((x) => x.id),
    d = pick("D", 6);
  t.lines = Array.from({ length: 4 }, (_, i) =>
    forwards.slice(i * 3, i * 3 + 3),
  );
  t.defense = Array.from({ length: 3 }, (_, i) => d.slice(i * 2, i * 2 + 2));
  t.goalie = pick("G", 1)[0];
  t.specialTeams = undefined;
  ensureSpecialTeams(t);
}

function calibrateRosterHierarchy(players: Player[]) {
  const goalies = players.filter((player) => player.pos === "G");
  if (goalies.length < 2) return;
  const starter = [...goalies].sort((a, b) => {
    const aGames = a.externalId
      ? (NHL_PLAYER_RATINGS[a.externalId]?.gp ?? 0)
      : 0;
    const bGames = b.externalId
      ? (NHL_PLAYER_RATINGS[b.externalId]?.gp ?? 0)
      : 0;
    return bGames - aGames || b.salary - a.salary || b.ovr - a.ovr;
  })[0];
  const starterGames = starter.externalId
    ? (NHL_PLAYER_RATINGS[starter.externalId]?.gp ?? 0)
    : 0;
  if (starterGames < 20) return;
  for (const goalie of goalies) {
    if (goalie === starter || !goalie.externalId) continue;
    const games = NHL_PLAYER_RATINGS[goalie.externalId]?.gp ?? 0;
    if (games < 10 && goalie.ovr > starter.ovr - 4)
      setPlayerOverall(goalie, starter.ovr - 4);
  }
}
const tradedTo = new Map<string, string>();
for (const [, from, sent, to, received] of seasonTrades) {
  for (const name of sent) tradedTo.set(tradeName(name), to);
  for (const name of received) tradedTo.set(tradeName(name), from);
}
function tradeName(name: string) {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, "");
}
export function openingRoster(team: string) {
  const roster = Object.entries(NHL_ROSTERS).flatMap(([original, players]) =>
    players.filter(p => (snapshotClub(p.id) ?? tradedTo.get(tradeName(p.firstName + " " + p.lastName)) ?? original) === team));
  for (const entry of addedTradePlayers)
    if (entry.unit === "players" && entry.team === team) roster.push(entry.identity);
  return team === "NYI" && !roster.some(p => p.id === barzal.id) ? [barzal, ...roster] : roster;
}

export const OPENING_YEAR = 2026;

// European saves and the overseas scouting directory use one read-only NHL
// snapshot. Never derive the cross-league boundary from a user's traded team.
let reference: Pick<Game, "teams" | "juniorPlayers"> | undefined;
export function northReference() {
  if (!reference) {
    const {teams,juniorPlayers} = newGame("TOR");
    reference = {teams,juniorPlayers};
  }
  return reference;
}

export function newGame(
  user = "TOR",
  seed = 260027,
  language: Locale = "ru",
): Game {
  const overseas=worldClub(user);
  if(overseas)return startWorldCareer(overseas.league,user,seed,language);
  const r = new RNG(seed);
  const teams: Team[] = clubs.map(([id, city, name, division, color], i) => {
    const level = r.int(69, 79);
    const identities = openingRoster(id);
    const roster = identities.map((identity, j) =>
      createOfficialPlayer(identity.id === 8478445 ? new RNG(seed ^ identity.id) : r, id, identity, level, j),
    );
    // Add December signings with a separate RNG, preserving the original career stream.
    for(const identity of newcomers)if(snapshotClub(identity.id)===id){
      const p=createOfficialPlayer(new RNG(seed^identity.id),id,identity,70,0);
      setPlayerOverall(p,newcomerLevel[identity.id]??68);
      assignPotential(p,{league:"NHL"});
      roster.push(p);
    }
    calibrateRosterHierarchy(roster);
    for (const player of roster) applyOpeningRating(player, seed);
    const affiliateClub = AHL_ROSTERS.find(p => p.affiliate === id);
    const ahlIdentities = AHL_ROSTERS.filter(p => (snapshotAffiliate(p.id) ?? tradedTo.get(tradeName(p.name)) ?? p.affiliate) === id);
    const knownNames = new Set(roster.map((p) => contractName(p.name)));
    // Both SPCs were terminated in December. Their active registrations
    // are in Hradec Králové and Kladno, not on loan from Ottawa/Edmonton.
    const ahl = ahlIdentities
      .filter((p) => !knownNames.has(contractName(p.name)))
      .map((identity, j) => createMinorPlayer(r, identity, "AHL", j))
      .filter(p=>!terminatedAffiliateSpc.has(p.id));
    const recalled = ahl.filter(p=>snapshotAffiliate(p.id)===id);
    for(const p of recalled){
      attachNhlDetails(p);
      applyPlayerContract(p,id);
      p.contractType="NHL";
      p.league="NHL";
      p.currentClub=undefined;
      roster.push(p);
    }
    // A confirmed assignment wins a close call. The game still has to
    // dress a legal squad and fit under its cap, including injured players.
    const rank = (p: Player)=>p.ovr+(snapshotClub(p.externalId!)===id?4:0);
    const ranked = [...roster].sort((a, b) => rank(b) - rank(a));
    const essential = [
      ...ranked.filter((p) => p.pos !== "D" && p.pos !== "G").slice(0, 12),
      ...ranked.filter((p) => p.pos === "D").slice(0, 6),
      ...ranked.filter((p) => p.pos === "G").slice(0, 2),
    ];
    const active = [
      ...essential,
      ...ranked
        .filter((p) => !essential.includes(p))
        .sort((a,b) => Number(minorVeto(b,2026)) - Number(minorVeto(a,2026)))
        .slice(0, 24 - essential.length),
    ];
    const t: Team = {
      id,
      city,
      name,
      division,
      color,
      conference: i < 16 ? "East" : "West",
      logoUrl: NHL_TEAM_LOGOS[id],
      realWorldForm: currentForm(id),
      retainedSalary: (retainedByClub[id]?.[2026] ?? 0) / 1e6,
      players: active,
      farm: [...roster.filter((p) => !active.includes(p)), ...ahl.filter(p=>!recalled.includes(p))],
      ahlAffiliate: affiliateClub?.club,
      ahlLogoUrl: affiliateClub?.clubLogo,
      lines: [],
      defense: [],
      goalie: "",
      tactics: { forecheck: "1-2-2", pace: 50, physical: 50, shooting: 50 },
      record: emptyRecord(),
    };
    for (const entry of addedTradePlayers.filter(e => e.team === id && e.unit !== "players")) {
      const prospect = createOfficialPlayer(new RNG(seed ^ entry.identity.id), id, entry.identity, 65, 0);
      if (entry.unit === "prospects") {
        prospect.salary = 0;
        prospect.years = 0;
        prospect.contractRemainingValue = 0;
        prospect.contractType = undefined;
        (t.prospects ??= []).push(prospect);
      } else (t.farm ??= []).push(prospect);
    }
    for (const player of t.farm ?? []) {
      if (applyAnnualContract(player, id + "|" + contractName(player.name), 2026)) player.contractType = "NHL";
      player.currentClub = t.ahlAffiliate;
      player.league = "AHL";
    }
    registerRoster(t,RULES.defaultSalaryCapMillions);
    assignSweaters(t.players);
    for(const p of t.farm??[]){
      p.league="AHL";
      p.currentClub=t.ahlAffiliate;
    }
    for(const p of t.players){
      p.league="NHL";
      p.currentClub=undefined;
    }
    autoLines(t);
    return t;
  });
  // These transactions supersede both the NHL opening list and the old
  // AHL affiliations. Preserve the deterministic roster generation order.
  for(const [from,to,id] of [["WPG","WSH","nhl-WPG-8483532"],["WSH","DAL","ahl-6869"]]){
    const source=teams.find(t=>t.id===from)!,target=teams.find(t=>t.id===to)!;
    const p=source.farm?.find(p=>p.id===id);
    if(!p)continue;
    source.farm=source.farm!.filter(x=>x!==p);
    p.currentClub=target.ahlAffiliate;
    if(applyAnnualContract(p,to+"|"+contractName(p.name),2026))p.contractType="NHL";
    (target.farm??=[]).push(p);
  }
  const juniorPlayers = OHL_ROSTERS.map((identity, i) =>
    createMinorPlayer(r, identity, "OHL", i),
  );
  const game: Game = {
    version: 1,
    worldRatingsRevision,
    id: `career-${Date.now()}`,
    seed: r.seed,
    year: OPENING_YEAR,
    user,
    teams,
    round: 0,
    phase: "regular",
    schedule: makeSchedule(teams),
    bracket: [],
    playoffRound: 0,
    news: [
      tx(
        { language },
        "Создана новая карьера. Составы NHL/AHL/OHL, реальные контракты и текущий лазарет 2026/27 синхронизированы с публичными источниками.",
        "New career created. NHL/AHL/OHL rosters, real contracts and the current 2026/27 injury list are synced from public sources.",
      ),
    ],
    history: [],
    rules: { cap: RULES.defaultSalaryCapMillions },
    language,
    dataSource: {
      kind: "official-identities-modeled-ratings",
      season: NHL_DATA_META.season,
      source: NHL_DATA_META.source,
      fetchedAt: "2026-12-30T06:00:00.000Z",
      ratingModel: NHL_DATA_META.ratingModel,
      contractSource: "https://capwages.com/teams",
      contractsFetchedAt: "2026-11-29",
      injurySource: NHL_INJURY_META.source,
      injuriesFetchedAt: NHL_INJURY_META.fetchedAt,
      minorsSource: MINOR_LEAGUE_META.source,
      minorsFetchedAt: MINOR_LEAGUE_META.fetchedAt,
    },
    juniorPlayers,
  };
  // A signing or recall in a more recent snapshot takes precedence over
  // the summer list. AHL records don't necessarily carry an NHL ID.
  const signed = teams.flatMap(t=>[...t.players,...(t.farm??[])]);
  const assigned = new Set(signed.map(p=>contractName(p.name)));
  const registered = new Set(signed.map(p=>p.externalId));
  game.freeAgents=unsigned.flatMap(([externalId,name,pos,birthDate,nation,number,shoots,heightCm,weightKg,rating])=>{
    if(snapshotClub(externalId)||registered.has(externalId)||assigned.has(contractName(name)))return [];
    const p=createPlayer(new RNG(seed^externalId),"nhl-ufa-"+externalId,pos,rating);
    Object.assign(p,{name,externalId,birthDate,nation,number,shoots,heightCm,weightKg});
    p.identitySource="nhl-api";
    p.headshot="https://assets.nhle.com/mugs/nhl/latest/"+externalId+".png";
    delete p.portraitIndex;
    p.league="NHL";
    p.age=ageOnDate(p,careerDate(game));
    setPlayerOverall(p,rating);
    p.seasonOpeningOverall=p.trainingStartOverall=p.ovr;
    p.potential=p.ovr;
    assignPotential(p,{league:"NHL"});
    p.years=p.salary=p.contractRemainingValue=0;
    p.contractStatus="UFA";
    return [p];
  });
  const participants = new Map(allPlayers(game).map(p => [tradeName(p.name), p.id]));
  game.realTradeSnapshot = true;
  game.draftAssets = initialDraftAssets(game);
  game.transactions = seasonTrades.map(([date, from, sent, to, received]) => ({
    historical: true, year: 2026, round: 0, date, kind: "trade",
    playerIds: [...sent, ...received].flatMap(name => participants.get(tradeName(name)) ?? []),
    message: from + " → " + to + ": " + sent.join(", ") + "; " + to + " → " + from + ": " + received.join(", "),
  }));
  game.internationalMarket = createInternationalMarket(r);
  game.internationalOffers = [];
  ensurePotentialModel(game);
  applyOpeningRatings(game, seed);
  for (const p of allPlayers(game)) {
    syncPlayingStyle(p);
    p.seasonOpeningOverall = p.ovr;
  }
  ensureUserIceTime(game);
  syncPlayerAges(game);
  return game;
}

// These six signed prospects have no senior NHL stats-model row.
// Keep the original depth-chart baseline independent of the career seed.
const unranked: Record<number, number> = {
  8482868: 74, 8482952: 72, 8484799: 66, 8486030: 54, 8483479: 54, 8483844: 59,
};

function createOfficialPlayer(
  r: RNG,
  teamId: string,
  identity: NhlRosterIdentity,
  level: number,
  index: number,
) {
  const player = createPlayer(
    r,
    `nhl-${teamId}-${identity.id}`,
    identity.position,
    level,
  );
  player.externalId = identity.id;
  player.name = `${identity.firstName} ${identity.lastName}`;
  player.number = identity.number || index + 1;
  player.age = identity.age;
  player.nation = identity.nation;
  player.birthDate = identity.birthDate;
  player.headshot = identity.headshot;
  player.identitySource = "nhl-api";
  attachNhlDetails(player);
  if (!NHL_PLAYER_RATINGS[identity.id] && unranked[identity.id]) setPlayerOverall(player, unranked[identity.id]);
  applyPlayerRating(player);
  applyPlayerContract(player, teamId);
  applyPlayerInjury(player, teamId);
  player.league = "NHL";
  player.contractType = "NHL";
  return player;
}

function applyOpeningRating(p: Player, seed: number, round = 0, fromRevision?: number) {
  const id = p.externalId;
  if (!id || !openingRatings[id]) return;
  const entry = fromRevision === undefined ? openingRatings[id] : fromRevision >= 4 ? revisionEightSnapshot[id] : revisionThreeRatings[id];
  if (!entry) return;
  const updatesByRevision = [revisionFiveRatings, revisionSixRatings, revisionSevenRatings, revisionEightRatings];
  const updates = fromRevision !== undefined && fromRevision >= 4 ? updatesByRevision[fromRevision - 4] : rosterUpdate;
  const update = updates[id];
  const applyPrevious = fromRevision !== undefined && fromRevision < 2 && entry.revision2;
  if (fromRevision !== undefined && !update && !applyPrevious) return;
  const applyOverall = fromRevision === undefined || update?.overall !== undefined ||
    (applyPrevious && entry.revision2 !== "potential");
  const applyPotential = fromRevision === undefined || update?.potential !== undefined ||
    (applyPrevious && entry.revision2 !== "overall");
  // Include both identity and career in the draw, independently of roster order.
  const roll = stableHash(`${seed}:${id}:opening`);
  if (id === 8478048) {
    p.openingInjuryReturn ??= roll % 20 === 0 ? 87 : 88;
    if (!p.injury) p.openingInjuryResolved = true;
  }
  if (id === 8475683) {
    p.openingAgeingTarget = roll % 2 === 0 ? 73 : 74;
    p.formAdjustment = 0;
  }
  let base = entry.overall;
  if (p.openingAgeingTarget) base = ageingOverall(round, p.openingAgeingTarget);
  if (p.openingInjuryResolved) base = p.openingInjuryReturn;
  if (base !== undefined && applyOverall) {
    if (fromRevision !== undefined) p.seasonOpeningOverall = base;
    const trainingGain = p.trainingStartOverall === undefined ? 0
      : Math.max(0, p.ovr - (p.formAdjustment ?? 0) - p.trainingStartOverall);
    if (p.trainingStartOverall !== undefined) p.trainingStartOverall = base;
    const update = fromRevision === undefined && revisionFifteenRatings[id] ? adjustRosterOverall : setPlayerOverall;
    update(p, clamp(base + trainingGain + (p.formAdjustment ?? 0), 30, 99));
  }
  if (entry.potential && applyPotential) {
    const [low, high] = entry.potential;
    const ceiling = low + roll % (high - low + 1);
    p.potential = Math.max(p.ovr, ceiling);
    p.potentialBeforeForm = p.ovr > ceiling && (p.formAdjustment ?? 0) > 0 ? ceiling : undefined;
  } else if (fromRevision === undefined && (revisionTenRatings[id]?.delta || revisionNineRatings[id]?.delta)) {
    const delta = (revisionNineRatings[id]?.delta ?? 0) + (revisionTenRatings[id]?.delta ?? 0);
    const priorPotential = computePotential({ ...p, ovr: p.ovr - delta }, { league: "NHL" });
    p.potential = clamp(priorPotential + delta, p.ovr, 99);
  } else if (fromRevision === undefined) assignPotential(p, { league: "NHL" });
  else p.potential = Math.max(p.potential, p.ovr);
}

function ageingOverall(round: number, target: 73 | 74) {
  return round < 32 ? 75 : round < 68 ? 74 : target;
}

export function advanceOpeningAgeing(g: Game) {
  if (g.year !== 2026 || (g.round !== 32 && g.round !== 68)) return;
  const player = allPlayers(g).find(p => p.externalId === 8475683);
  if (player?.openingAgeingTarget) setPlayerOverall(player, ageingOverall(g.round, player.openingAgeingTarget));
}

const openingRatingsRevision = 15;

export function applyOpeningRatings(g: Game, seed: number) {
  if (g.year !== 2026) return;
  g.openingRatingsRevision = openingRatingsRevision;
  g.openingRatingsSeed = seed;
  for (const player of allPlayers(g)) applyOpeningRating(player, seed, g.round);
  rankTeams(g);
}

export function restoreOpeningPotentials(g: Game) {
  if (g.year !== 2026 || g.openingRatingsSeed === undefined) return;
  for (const p of allPlayers(g)) {
    const range = openingRatings[p.externalId ?? 0]?.potential;
    if (range) p.potential = Math.max(p.ovr, range[0] + stableHash(`${g.openingRatingsSeed}:${p.externalId}:opening`) % (range[1]-range[0]+1));
  }
}

export function migrateOpeningRatings(g: Game) {
  if(g.competition)return;
  if (g.year !== 2026 || (g.openingRatingsRevision ?? 0) >= openingRatingsRevision) return;
  if (g.openingRatingsSeed !== undefined) {
    const revision = g.openingRatingsRevision ?? 0;
    for (const player of allPlayers(g)) {
      if (revision < 3) applyOpeningRating(player, g.openingRatingsSeed, g.round, revision);
      if (revision < 4 && floridaRatings[player.externalId ?? 0] !== undefined) {
        setPlayerOverall(player, player.ovr - 1);
        if (player.trainingStartOverall !== undefined) player.trainingStartOverall--;
        if (player.seasonOpeningOverall !== undefined) player.seasonOpeningOverall--;
      }
      for (let from = Math.max(4, revision); from < 8; from++)
        applyOpeningRating(player, g.openingRatingsSeed, g.round, from);
      const changes = [revision < 9 && revisionNineRatings[player.externalId ?? 0], revision < 10 && revisionTenRatings[player.externalId ?? 0]];
      for (const change of changes) {
      if (!change) continue;
      const delta = change.delta;
      if (delta) {
        setPlayerOverall(player, clamp(player.ovr + delta, 30, 99));
        if (player.trainingStartOverall !== undefined) player.trainingStartOverall += delta;
        if (player.seasonOpeningOverall !== undefined) player.seasonOpeningOverall += delta;
        if (player.potentialBeforeForm !== undefined) player.potentialBeforeForm = clamp(player.potentialBeforeForm + delta, 30, 99);
      }
      if (change.potential && (change === revisionTenRatings[player.externalId ?? 0] || [8481557, 8480800, 8478864].includes(player.externalId!))) {
        const [low, high] = change.potential;
        const roll = stableHash(`${g.openingRatingsSeed}:${player.externalId}:opening`);
        player.potential = Math.max(player.ovr, low + roll % (high - low + 1));
      } else player.potential = clamp(player.potential + delta, player.ovr, 99);
      }
      const id = player.externalId ?? 0;
      const updatedOverall = revision < 15 ? revisionFifteenRatings[id]?.overall : undefined;
      const previousUpdate = (revision < 11 && id === 8477946) ||
        (revision < 13 && id === 8481519) || (revision < 14 && id === 8475760);
      const target = updatedOverall ?? (previousUpdate ? openingRatings[id].overall
        : revision < 12 ? revisionTwelveOveralls[id] : undefined);
      if (target !== undefined) {
        const base = player.seasonOpeningOverall ?? player.trainingStartOverall ?? player.ovr - (player.formAdjustment ?? 0);
        const delta = target - base;
        const update = updatedOverall === undefined ? setPlayerOverall : adjustRosterOverall;
        update(player, clamp(player.ovr + delta, 30, 99));
        player.seasonOpeningOverall = target;
        if (updatedOverall !== undefined) {
          // A temporary hot streak must not permanently raise the potential ceiling.
          const natural = player.ovr - (player.formAdjustment ?? 0);
          const ceiling = Math.max(natural, player.potentialBeforeForm ?? player.potential);
          player.potential = Math.max(ceiling, player.ovr);
          player.potentialBeforeForm = ceiling < player.ovr ? ceiling : undefined;
        }
        if (id === 8481519) {
          const potential = 76 + stableHash(`${g.openingRatingsSeed}:${id}:opening`) % 5;
          player.potential = Math.max(player.ovr,potential);
          if (player.potentialBeforeForm !== undefined) player.potentialBeforeForm = potential;
        }
        if (player.trainingStartOverall !== undefined) player.trainingStartOverall += delta;
      }
    }
    rankTeams(g);
    g.openingRatingsRevision = openingRatingsRevision;
    return;
  }
  const islanders = g.teams.find(t => t.id === "NYI");
  if (islanders && !allPlayers(g).some(p => p.externalId === barzal.id)) {
    const p = createOfficialPlayer(new RNG(g.seed ^ barzal.id), "NYI", barzal, 83, 0);
    (islanders.farm ??= []).push(p);
  }
  applyOpeningRatings(g, g.seed);
}

function ageOn(date: string, year = 2026) {
  const born = new Date(`${date}T12:00:00Z`);
  return Math.max(
    16,
    year - born.getUTCFullYear() - (born.getUTCMonth() > 9 ? 1 : 0),
  );
}

function createMinorPlayer(
  r: RNG,
  identity: MinorLeagueIdentity,
  league: "AHL" | "OHL",
  index: number,
) {
  const player = createPlayer(
    r,
    identity.id,
    identity.pos,
    league === "AHL" ? 63 : 55,
  );
  player.name = identity.name;
  player.number = identity.number || (index % 90) + 1;
  player.birthDate = identity.birthDate;
  player.age = ageOn(identity.birthDate);
  player.nation = identity.nation;
  player.identitySource = "hockeytech";
  player.leagueSource = "hockeytech";
  linkEntryIdentity(player,2026);
  player.league = league;
  player.currentClub = identity.club;
  player.contractType = league === "AHL" ? "AHL" : undefined;
  const target =
    league === "AHL"
      ? 54 + (stableHash(identity.id) % 16)
      : 48 + (stableHash(identity.id) % 18);
  setPlayerOverall(player, target);
  syncPlayingStyle(player);
  assignPotential(player, { league });
  player.salary = league === "AHL" ? 0.15 : 0;
  player.years = 1;
  player.contractRemainingValue = player.salary;
  return player;
}

function applyPlayerInjury(player: Player, teamId: string) {
  const injury = NHL_INJURIES.find(
    (item) =>
      item.team === teamId &&
      contractName(item.player) === contractName(player.name),
  );
  if (!injury) return false;
  const snapshot = new Date(NHL_INJURY_META.fetchedAt);
  const returning = new Date(`${injury.returnDate}T12:00:00Z`);
  const days = Math.max(
    1,
    Math.ceil((returning.valueOf() - snapshot.valueOf()) / 86_400_000),
  );
  player.injury = Math.max(1, Math.ceil(days / 2));
  player.injurySource = "puckpedia";
  player.injuryStatus = injury.status;
  player.injuryReason = injury.reason;
  player.injuryTimeline = injury.timeline;
  player.injuryReturnDate = injury.returnDate;
  player.injuryReport = injury.report;
  player.injuryBurden = Math.max(player.injuryBurden ?? 0, player.injury);
  return true;
}

const internationalClubs = [
  ["SWE", "SHL", "Växjö Lakers"],
  ["SWE", "SHL", "Frölunda HC"],
  ["FIN", "Liiga", "Tappara"],
  ["FIN", "Liiga", "Ilves"],
  ["CHE", "NL", "ZSC Lions"],
  ["CHE", "NL", "SC Bern"],
  ["DEU", "DEL", "Eisbären Berlin"],
  ["DEU", "DEL", "Adler Mannheim"],
  ["CZE", "Czech", "HC Sparta Praha"],
  ["CZE", "Czech", "HC Kometa Brno"],
  ["RUS", "KHL", "SKA Saint Petersburg"],
  ["RUS", "KHL", "Lokomotiv Yaroslavl"],
] as const;

function createInternationalMarket(
  r: RNG,
  year = 2026,
): NonNullable<Game["internationalMarket"]> {
  const usedSurnames = new Set<string>();
  return Array.from({ length: 36 }, (_, i) => {
    const template = internationalClubs[i % internationalClubs.length];
    const pos = (["LW", "C", "RW", "D", "D", "G"] as Position[])[i % 6];
    const player = createPlayer(r, `intl-${year}-${i}`, pos, 68 + (i % 5));
    player.nation = template[0];
    player.name = nationalName(player.nation, `${player.id}:${r.seed}`, usedSurnames);
    player.age = 18 + (stableHash(player.id) % 10);
    player.league = template[1];
    // Balance each two-club pair without consuming a draw from the career RNG.
    const pair = Math.floor(i / 2);
    const spread = 1 + stableHash(`foreign:${year}:${pair}`) % 9;
    const high = (i + Math.floor(pair / 3) + year) % 2;
    setPlayerOverall(player, europeanPlayerMean(template[1])! + (high ? spread : -spread));
    player.trainingStartOverall = player.seasonOpeningOverall = player.ovr;
    assignPotential(player);
    player.currentClub = template[2];
    player.leagueSource = "generated";
    player.contractType = "international";
    player.salary = 0;
    player.years = 0;
    const status =
      template[1] === "KHL"
        ? "release-required"
        : i % 7 === 0
          ? "rights-restricted"
          : "free";
    return {
      player,
      league: template[1],
      club: template[2],
      contractUntil: status === "free" ? year : year + 1 + (i % 2),
      transferStatus: status,
      desiredSalary:
        Math.round((0.9 + Math.max(0, player.ovr - 65) * 0.16) * 100) / 100,
      desiredYears: 1 + (i % 3),
      desiredRole:
        player.ovr >= 75 ? "top-six" : player.ovr >= 70 ? "rotation" : "depth",
      adaptationRisk: 20 + (stableHash(player.name) % 61),
      agentLeverage: 30 + (stableHash(player.id) % 61),
      competingOffers: stableHash(player.name + player.id) % 5,
      scouted: 15,
    };
  });
}

export function refreshInternationalMarket(g: Game, r: RNG) {
  const open=(g.internationalOffers??[]).filter(o=>o.status==="pending");
  const pending=(g.internationalMarket??[]).filter(c=>open.some(o=>o.playerId===c.player.id)||
    !!c.departedTo&&c.contractUntil>=g.year);
  for(const entry of pending){
    entry.player.age = ageOnDate(entry.player, careerDate(g), entry.player.age + 1);
    if(entry.departedTo){
      const p=entry.player;
      p.years=Math.max(0,entry.contractUntil-g.year);
      p.contractRemainingValue=p.salary*p.years;
      if(!p.years){delete p.releaseClause;p.salary=0;}
      entry.transferStatus=!p.years?"free":entry.league==="NHL"?"rights-restricted":"release-required";
      delete entry.contactedBy;
    }
    entry.contractUntil=Math.max(g.year,entry.contractUntil);
  }
  const pool = g.competition ? foreignWindow(g) : createInternationalMarket(r,g.year);
  g.internationalMarket = [...pending,...pool.filter(x=>!pending.some(p=>x.player.id===p.player.id||x.player.name===p.player.name))];
  g.internationalOffers = open.filter(o=>pending.some(p=>p.player.id===o.playerId)).map(o=>({
    ...o,submittedRound:0,decisionRound:2,message:g.language==="ru"?"Ответ после второго тура нового сезона.":"Decision after round two of the new season."
  }));
  refreshNhlHolds(g);
}

const contractName = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

function applyPlayerContract(player: Player, teamId: string) {
  if (applyAnnualContract(player, teamId + "|" + contractName(player.name), 2026)) return true;
  const contract =
    NHL_CONTRACTS_BY_NAME[`${teamId}|${contractName(player.name)}`];
  if (!contract) {
    player.contractSource = "generated";
    player.contractRemainingValue =
      Math.round(player.salary * player.years * 100) / 100;
    return false;
  }
  player.salary = contract.aav / 1_000_000;
  player.years = contract.remainingYears;
  player.contractRemainingValue = contract.remainingValue / 1_000_000;
  player.contractExpiryYear = contract.expiryYear;
  player.contractStatus = contract.expiryStatus;
  player.contractSource = "puckpedia";
  return true;
}

function applyPlayerRating(player: Player) {
  if (!player.externalId) return;
  const rating = NHL_PLAYER_RATINGS[player.externalId];
  if (!rating) return;
  const samplePenalty =
    rating.gp < 8
      ? rating.group === "goalie"
        ? 4
        : 3
      : rating.gp < 16
        ? 2
        : 0;
  const target = clamp(rating.ovr - samplePenalty, 55, 99);
  for (let pass = 0; pass < 6; pass++) {
    const current = overall(player.pos, player.attributes, player.archetype);
    const delta = target - current;
    if (!delta) break;
    shiftAttributes(player, delta, 35);
  }
  player.ovr = overall(player.pos, player.attributes, player.archetype);
  if (player.ovr !== target) player.ovr = target;
  if (player.externalId === 8476945) player.startingRatingOverride = 88;
  // Build the pre-update skill profile once. Opening ratings may be applied again
  // after line selection and must not undo the targeted attribute changes.
  const prior = revisionFifteenRatings[player.externalId]?.previous;
  if (prior !== undefined) setPlayerOverall(player, prior);
  player.ratingRank = rating.rank;
  assignPotential(player, { league: "NHL" });
  player.ratingSource = "nhl-stats-model";
}

export const teamsByStrength = (teams: Team[]) =>
  [...teams].sort((a, b) => rosterAverage(b) - rosterAverage(a) || a.id.localeCompare(b.id));

export function rankTeams(game: Pick<Game,"teams">) {
  teamsByStrength(game.teams).forEach((team, index) => {
    team.strengthRating = teamOverall(team);
    team.strengthRank = index + 1;
  });
}


export function applyOfficialIdentitySnapshot(g: Game) {
  if (g.dataSource?.kind === "official-identities-modeled-ratings")
    throw Error("Official identity snapshot is already active");
  for (const team of g.teams) {
    const available = [...openingRoster(team.id)];
    const targets = [...team.players, ...(team.farm ?? [])].filter(
      (player) => !player.externalId,
    );
    for (const player of targets) {
      const exact = available.findIndex(
        (identity) => identity.position === player.pos,
      );
      const sameUnit = available.findIndex((identity) =>
        player.pos === "D" || player.pos === "G"
          ? identity.position === player.pos
          : identity.position !== "D" && identity.position !== "G",
      );
      const index = exact >= 0 ? exact : sameUnit >= 0 ? sameUnit : 0;
      const identity = available.splice(index, 1)[0];
      if (!identity) break;
      player.externalId = identity.id;
      player.name = `${identity.firstName} ${identity.lastName}`;
      player.number = identity.number || player.number;
      player.age = identity.age + Math.max(0, g.year - 2026);
      player.nation = identity.nation;
      player.birthDate = identity.birthDate;
      player.headshot = identity.headshot;
      player.identitySource = "nhl-api";
      if (g.year === 2026) applyPlayerRating(player);
      syncPlayingStyle(player);
    }
    team.logoUrl = NHL_TEAM_LOGOS[team.id];
  }
  if (g.year === 2026)
    for (const team of g.teams)
      for (const player of [...team.players, ...(team.farm ?? [])])
        applyPlayerRating(player);
  if (g.year === 2026) applyOpeningRatings(g, g.openingRatingsSeed ?? g.seed);
  applyTeamRatings(g);
  g.dataSource = {
    kind: "official-identities-modeled-ratings",
    season: NHL_DATA_META.season,
    source: NHL_DATA_META.source,
    fetchedAt: NHL_DATA_META.fetchedAt,
    ratingModel: NHL_DATA_META.ratingModel,
  };
  g.news.unshift(
    tx(
      g,
      "Карьера обновлена: личности, эмблемы и статистическая модель рейтингов синхронизированы со снимком NHL 2026/27; контракты и результаты сохранены.",
      "Career updated: identities, logos and the statistical rating model are synced with the NHL 2026/27 snapshot; contracts and results are kept.",
    ),
  );
}

function currentForm(id:string): Team["realWorldForm"] {
  const row=standings.teams[id as keyof typeof standings.teams];
  if (!row) return;
  const [gamesPlayed,pointPct,goalDifferential,w,l,ot]=row;
  return {gamesPlayed,pointPct,goalDifferential,lastTen:[w,l,ot],date:standings.date};
}
function applyTeamRatings(g: Game) {
  if(g.competition)return;
  for (const team of g.teams) team.realWorldForm=currentForm(team.id);
}

export function applyOfficialRatingsSnapshot(g: Game) {
  if (g.year !== 2026)
    throw Error(
      "Ratings snapshot can only be applied to the 2026/27 career start",
    );
  let updated = 0;
  for (const team of g.teams)
    for (const player of [
      ...team.players,
      ...(team.farm ?? []),
      ...(team.prospects ?? []),
    ])
      if (player.externalId && NHL_PLAYER_RATINGS[player.externalId]) {
        applyPlayerRating(player);
        updated++;
      }
  if (g.year === 2026) applyOpeningRatings(g, g.openingRatingsSeed ?? g.seed);
  applyTeamRatings(g);
  g.dataSource = {
    kind: "official-identities-modeled-ratings",
    season: NHL_DATA_META.season,
    source: NHL_DATA_META.source,
    fetchedAt: NHL_DATA_META.fetchedAt,
    ratingModel: NHL_DATA_META.ratingModel,
  };
  g.news.unshift(
    tx(
      g,
      `Обновлены рейтинги ${updated} игроков. McDavid — 97 OVR; Carolina — 92 OVR / #1.`,
      `Ratings updated for ${updated} players. McDavid — 97 OVR; Carolina — 92 OVR / #1.`,
    ),
  );
}

export function migrateAnnualContracts(g: Game) {
  if (g.year !== 2026 || g.dataSource?.contractsFetchedAt === "2026-11-29") return;
  for (const team of g.teams) {
    for (const p of [...team.players, ...team.farm ?? []]) {
      if (p.contractSource !== "puckpedia" || g.contractHistory?.some(h => h.playerId === p.id)) continue;
      const origin = /^nhl-([A-Z]{3})-/.exec(p.id)?.[1] ?? team.id;
      applyAnnualContract(p, origin + "|" + contractName(p.name), g.year);
    }
  }
  if (g.dataSource) {
    g.dataSource.contractsFetchedAt = "2026-11-29";
    g.dataSource.contractSource = "https://capwages.com/teams";
  }
}

export function applyOfficialContractSnapshot(g: Game) {
  if (g.year !== 2026)
    throw Error(
      "Contract snapshot can only be applied at the 2026/27 career start",
    );
  let updated = 0;
  for (const team of g.teams)
    for (const player of [...team.players, ...(team.farm ?? [])])
      if (
        player.identitySource === "nhl-api" &&
        applyPlayerContract(player, team.id)
      )
        updated++;
  g.dataSource ??= {
    kind: "official-identities-modeled-ratings",
    season: NHL_DATA_META.season,
    source: NHL_DATA_META.source,
    fetchedAt: NHL_DATA_META.fetchedAt,
  };
  g.dataSource.contractSource = "https://capwages.com/teams";
  g.dataSource.contractsFetchedAt = "2026-11-29";
  g.news.unshift(
    tx(
      g,
      `Проверенные контракты NHL применены: ${updated} игроков; остальные контракты помечены как игровые.`,
      `Verified NHL contracts applied: ${updated} players; the remaining contracts are marked as game-generated.`,
    ),
  );
  return updated;
}

export function applyOfficialInjurySnapshot(g: Game) {
  if (g.year !== 2026)
    throw Error("The real-world injury snapshot is only valid for 2026/27");
  let updated = 0;
  for (const team of g.teams) {
    for (const player of [...team.players, ...(team.farm ?? [])]) {
      if (player.injurySource === "puckpedia") {
        player.injury = 0;
        player.injurySource = undefined;
      }
      if (applyPlayerInjury(player, team.id)) updated++;
    }
    autoLines(team);
  }
  g.dataSource ??= {
    kind: "official-identities-modeled-ratings",
    season: NHL_DATA_META.season,
    source: NHL_DATA_META.source,
    fetchedAt: NHL_DATA_META.fetchedAt,
  };
  g.dataSource.injurySource = NHL_INJURY_META.source;
  g.dataSource.injuriesFetchedAt = NHL_INJURY_META.fetchedAt;
  g.news.unshift(
    tx(
      g,
      `Лазарет PuckPedia обновлён: ${updated} игроков NHL с реальными ожидаемыми датами возвращения.`,
      `PuckPedia injury list updated: ${updated} NHL players with real expected return dates.`,
    ),
  );
  return updated;
}

export function applyMinorLeagueSnapshot(g: Game) {
  if (g.year !== 2026)
    throw Error("The AHL/OHL snapshot is only valid for 2026/27");
  const r = new RNG(g.seed ^ 0x41_48_4c);
  let added = 0;
  for (const team of g.teams) {
    team.farm ??= [];
    const known = new Set(
      [...team.players, ...team.farm].map((p) => contractName(p.name)),
    );
    const identities = AHL_ROSTERS.filter((p) => (p.id==="ahl-6869"?"DAL":p.affiliate) === team.id&&!terminatedAffiliateSpc.has(p.id));
    team.ahlAffiliate = identities[0]?.club;
    team.ahlLogoUrl = identities[0]?.clubLogo;
    for (const identity of identities)
      if (!known.has(contractName(identity.name))) {
        team.farm.push(createMinorPlayer(r, identity, "AHL", added++));
        known.add(contractName(identity.name));
      }
  }
  g.juniorPlayers = OHL_ROSTERS.map((identity, i) =>
    createMinorPlayer(r, identity, "OHL", i),
  );
  g.internationalMarket ??= createInternationalMarket(r);
  g.internationalOffers ??= [];
  g.dataSource ??= {
    kind: "official-identities-modeled-ratings",
    season: NHL_DATA_META.season,
    source: NHL_DATA_META.source,
    fetchedAt: NHL_DATA_META.fetchedAt,
  };
  g.dataSource.minorsSource = MINOR_LEAGUE_META.source;
  g.dataSource.minorsFetchedAt = MINOR_LEAGUE_META.fetchedAt;
  g.seed = r.seed;
  g.news.unshift(
    tx(
      g,
      `Подключены официальные составы AHL и OHL 2026/27: ${added} новых игроков фарма и ${g.juniorPlayers.length} юниоров.`,
      `Official 2026/27 AHL and OHL rosters connected: ${added} new farm players and ${g.juniorPlayers.length} juniors.`,
    ),
  );
  return added;
}
