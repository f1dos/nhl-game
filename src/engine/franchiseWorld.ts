import {payrollLimit,roundMoney} from "./europePay";
import {fixedCharge} from "./cap";
import { rosterCharge } from "./cap";
import { clamp } from "./random";
import type {
  FanState,
  FranchiseObjective,
  FranchiseStrategy,
  Game,
  Player,
  Position,
  Result,
  RivalryState,
  Team,
  TeamNeed,
} from "./types";
import { textFor, tx, type Tx } from "./text";
import { computePotential } from "./potential";

import { isSecondDivision, leagues } from "./worldRules";

const worldRivalries:[string,string,string,number][]=[
  ["SYR","ROC","Upstate New York",88],["FLO","ORL","Florida",91],
  ["QUE","JON","Québec",81],["MVC","TSC","Montréal–Toronto",96],["MFR","BFL","Walter Cup",85],
  ["QUR","CHS","Québec–Saguenay",86],["LON","KIR","Ontario",84],["CAH","EOK","Battle of Alberta",93],
  ["BOC","BOU","Battle of Comm Ave",97],["MSU","MI0","Michigan",96],["OMA","LIS","Nebraska",92],
  ["STS","VAV","Storhamar–Vålerenga",94],["GRU","MA1","Oslo",85],["GYE","SCC","Székely derby",96],
  ["BUD","UTE","Budapest",86],["BJA","UTU","Budapest",86],["FTI","VAS","Budapest",83],["BUB","MAC","Budapest",84],
  ["GYH","CSI","Székely derby",96],["NEM","YUN","Grodno–Minsk",92],["TEA","TBU","U17–U18",79],
  ["GRG","ROE","Magnus",95],["MOM","MO0","Haute-Savoie",93],["SAK","UST","Karaganda–Öskemen",91],
  ["AST","BAA","Astana",89],["GKS","TYH","Śląsk",94],["STG","GAS","Gdańsk",93],["NAP","SIK","Katowice",85],
  ["BOD","PIH","Norrbotten",93],["MO1","ZEM","Rīga–Jelgava",92],["RIG","HSF","Rīga",81],
  ["CSK","SKA","Army derby",96],["AKB","SYU","Green derby",98],["SPM","DYN","Moscow derby",95],
  ["HIN","HSC","Hannover Derby",99],["HIF","IKG","Stockholmsderbyt",84],
  ["FBK","FHC","SHL rivalry",91],["LHF","SAI","Norrland",95],["MIF","RBK","Skåne",96],
  ["ILV","TAP","Tampere",99],["IFK","JOK","Helsinki",98],["ASS","LUK","Satakunta",94],
  ["SPA","KOM","Praha · Brno",96],["VIT","TRI","Slezské derby",94],
  ["SCB","EHB","Berner Derby",88],["HAP","HCL","Derby del Ticino",99],["ZSC","KLO","Zürich",91],
  ["KEC","KEV","Rheinland",90],["MAN","FRA","Rhein-Main",95],["AUG","MUN","Bayern",88],
  ["KAC","VSV","Kärntner Derby",98],["HCB","HCP","Südtirol",96],
  ["SBA","KOS","Slovenské derby",95],["BBY","ZVO","Pohronské derby",94],
  ["SHE","NOT","Steelers · Panthers",99],["FIF","DUN","Scottish derby",92],
  ["DSP","VMF","Санкт-Петербург",96],["BRS","NFT","Татарстан",90],["MAG","CHL","Южный Урал",94],
  ["MOR","LIF","Dalarna",99],["KHC","NYB","Småland",96],
  ["IPK","JKP","Iisalmi · Joensuu",88],["ZLN","VSE","Zlín · Vsetín",98],
  ["SIE","VIS","Valais",96],["CHU","ARO","Graubünden",93],
  ["DRE","LFX","Sachsen",96],["EVL","SBR","Bayern",91],
  ["MER","RIT","Südtirol",92],["DUB","POV","Považie",89],
  ["LEK","SHS","Yorkshire",95],["MKL","PET","Milton Keynes · Peterborough",94],
  ["AA2","FR2","Nordjylland",90],["FRI","UGS","Heerenveen",90],["TT2","FLY","Noord-Brabant",92],
];
const rivalrySeeds: [string, string, string, number][] = [
  ["MTL", "BOS", "Original Six: Montréal — Boston", 96],
  ["TOR", "MTL", "Original Six: Toronto — Montréal", 94],
  ["EDM", "CGY", "Battle of Alberta", 98],
  ["NYR", "NYI", "Battle of New York", 94],
  ["PIT", "PHI", "Battle of Pennsylvania", 93],
  ["CHI", "STL", "Central Division Classic", 90],
  ["LAK", "SJS", "California Rivalry", 88],
  ["COL", "DET", "Colorado — Detroit", 91],
  ["VAN", "SEA", "Pacific Northwest", 84],
  ["TBL", "FLA", "Battle of Florida", 89],
  ["CAR", "WSH", "Metropolitan Clash", 82],
  ["NJD", "NYR", "Hudson River Rivalry", 92],
  ["BUF", "TOR", "QEW Rivalry", 86],
  ["DAL", "NSH", "Southern Hockey Rivalry", 78],
  ["WPG", "MIN", "Central North Rivalry", 80],
  ["VGK", "EDM", "Western Power Rivalry", 86],
];

const popularity: Record<string, number> = {
  TOR: 100,
  MTL: 99,
  NYR: 96,
  BOS: 95,
  CHI: 93,
  DET: 92,
  EDM: 92,
  PIT: 90,
  VAN: 88,
  PHI: 87,
  LAK: 86,
};

export function recommendedPlan(game: Game, team: Team, nextSeason = false): FranchiseStrategy {
  if (game.competition || team.id !== game.user) return likelyStrategy(team);
  const review = game.managerEmployment?.rebuild;
  const year = game.year + Number(nextSeason);
  const plan = game.seasonSummit;
  if (plan?.year === year - 1 && plan.plan) return plan.plan;
  if (review?.team === team.id && review.year === year - 1 && year - review.start < 3)
    return "draft-lottery";
  return likelyStrategy(team);
}

export function likelyStrategy(team: Team): FranchiseStrategy {
  const size=team.competition==="LIIGA"&&team.domesticGames===52?14:team.competition==="MESTIS"&&team.domesticGames===54?10:team.competition?leagues[team.competition].clubs:32;
  const rank = team.competition ? (team.strengthRank??1)*32/size : team.strengthRank ?? 16;
  if (rank <= 6) return "stanley-cup";
  if (rank <= 13) return "playoff-breakthrough";
  if (rank <= 23) return "wild-card-hunt";
  return "draft-lottery";
}

// Scale the supporter base and matchday gains together. A small local
// team should not start with the following of a major NHL franchise.
export function supporterScale(team:Team){
  if(!team.competition)return 1;
  const seats=team.arenaCapacity;
  if(!isSecondDivision(team.competition))
    return clamp((seats && Number.isFinite(seats)?seats:6500)/85_000,.01,.5);
  return clamp((seats && Number.isFinite(seats)?seats:3000)/100_000,.005,.20);
}

function createFans(team: Team, t: Tx): FanState {
  const brand =
    popularity[team.id] ?? 68 + Math.max(0, 18 - (team.strengthRank ?? 18));
  const supporters = Math.round((180_000 + brand * 23_000) * supporterScale(team));
  return {
    supporters,
    engagement: clamp(45 + Math.round(brand / 2), 40, 95),
    happiness: 50,
    attendance: clamp(62 + Math.round(brand / 3), 65, 100),
    revenueMultiplier: Number((0.78 + brand / 250).toFixed(2)),
    lastChange: t("Старт сезона", "Season start"),
  };
}

function createRivalries(game:Game): RivalryState[] {
  const ids=new Set(game.teams.map(t=>t.id));
  const pairs=game.competition ? worldRivalries.filter(([a,b])=>ids.has(a)&&ids.has(b)) : rivalrySeeds;
  return pairs.map(([teamA, teamB, label, heat]) => ({
    id: `${teamA}-${teamB}`,
    teamA,
    teamB,
    label,
    heat,
    seasonWins: { [teamA]: 0, [teamB]: 0 },
    seasonLosses: { [teamA]: 0, [teamB]: 0 },
  }));
}

function unitAverage(team: Team, position: Position) {
  const players = team.players.filter((player) => player.pos === position);
  const count = position === "D" ? 6 : position === "G" ? 2 : 4;
  const core = [...players].sort((a, b) => b.ovr - a.ovr).slice(0, count);
  return (
    core.reduce((sum, player) => sum + player.ovr, 0) / Math.max(1, core.length)
  );
}

export function calculateTeamNeeds(game: Game, team: Team): TeamNeed[] {
  const positions: Position[] = ["C", "LW", "RW", "D", "G"];
  const payroll = rosterCharge(team.players,team.khlYear) + fixedCharge(team);
  const capSpace = Math.max(0, payrollLimit(game,team) - payroll);
  const average = team.competition ? leagues[team.competition].level : 74;
  const budgetScale = team.competition ? payrollLimit(game,team) / 104 : 1;
  return positions
    .map((position) => {
      const pool = team.players.filter(p=>p.pos===position);
      const quota = position==="D" ? 6 : position==="G" ? 2 : 4;
      const shortage = Math.min(pool.filter(p=>p.injury>=5).length,
        Math.max(0,quota-pool.filter(p=>!p.injury).length));
      return { position, rating: unitAverage(team, position), shortage };
    })
    .sort((a, b) => (a.rating-a.shortage*9) - (b.rating-b.shortage*9))
    .slice(0, 2)
    .map(({ position, rating, shortage }, index) => ({
      position,
      priority: shortage || rating < average-2 ? "critical" : index === 0 ? "high" : "medium",
      reason: tx(
        game,
        `${position}: средняя сила ротации ${rating.toFixed(1)} OVR`,
        `${position}: average rotation strength ${rating.toFixed(1)} OVR`,
      ),
      budget: roundMoney(Math.min(capSpace, (rating < average ? 6.5 : 3.5)*budgetScale)),
    }));
}

export function ensureFranchiseWorld(game: Game) {
  game.fans ??= Object.fromEntries(
    game.teams.map((team) => [team.id, createFans(team, textFor(game))]),
  );
  game.rivalries ??= createRivalries(game);
  game.teamNeeds ??= Object.fromEntries(
    game.teams.map((team) => [team.id, calculateTeamNeeds(game, team)]),
  );
  for (const team of game.teams)
    for (const player of [...team.players, ...(team.farm ?? [])]) {
      if (!Number.isFinite(player.morale)) player.morale = 50;
      syncMoraleBonus(player);
    }
  return game;
}

export function syncMoraleBonus(player: Player) {
  player.moraleOvrBonus = player.morale >= 95 ? 1 : 0;
}

export function effectiveOverall(player: Player) {
  return Math.min(99, player.ovr + (player.moraleOvrBonus ?? 0));
}

function changeFans(
  fans: FanState,
  marketScale: number,
  won: boolean,
  rivalry: boolean,
  t: Tx,
) {
  const scale = rivalry ? 2 : 1;
  fans.happiness = clamp(fans.happiness + (won ? scale : -scale), 0, 100);
  fans.engagement = clamp(
    fans.engagement + (won ? 1 : rivalry ? -1 : 0),
    0,
    100,
  );
  fans.supporters = Math.max(
    Math.round(50_000 * marketScale),
    fans.supporters + Math.round((won ? 900 : -350) * scale * marketScale),
  );
  fans.attendance = clamp(
    fans.attendance + (won ? 0.3 : -0.2) * scale,
    45,
    100,
  );
  fans.revenueMultiplier = Number(
    (0.75 + fans.engagement / 250 + fans.supporters / 8_000_000).toFixed(2),
  );
  fans.lastChange = won
    ? rivalry
      ? t("Победа в принципиальном матче", "Rivalry win")
      : t("Победа команды", "Team win")
    : rivalry
      ? t("Поражение в принципиальном матче", "Rivalry loss")
      : t("Поражение команды", "Team loss");
}

export function applyWorldMatchReaction(game: Game, result: Result) {
  if(result.goals[0]===result.goals[1])return;
  // Initialization migrates every roster. Once the world exists, a single
  // result should only touch the two dressed rosters involved.
  if (!game.fans || !game.rivalries || !game.teamNeeds) ensureFranchiseWorld(game);
  const winner = result.goals[0] > result.goals[1] ? result.home : result.away;
  const loser = winner === result.home ? result.away : result.home;
  const rivalry = game.rivalries!.find(
    (item) =>
      [item.teamA, item.teamB].includes(result.home) &&
      [item.teamA, item.teamB].includes(result.away),
  );
  const t = textFor(game);
  for (const id of [winner, loser]) {
    const won = id === winner;
    const team = game.teams.find((club) => club.id === id)!;
    changeFans(game.fans![id], supporterScale(team), won, !!rivalry, t);
    for (const player of team.players) {
      player.morale = clamp((Number.isFinite(player.morale)?player.morale:50) + (won ? 1 : -1), 0, 100);
      syncMoraleBonus(player);
    }
  }
  if (!rivalry) return;
  rivalry.seasonWins[winner] = (rivalry.seasonWins[winner] ?? 0) + 1;
  rivalry.seasonLosses[loser] = (rivalry.seasonLosses[loser] ?? 0) + 1;
  if ([result.home, result.away].includes(game.user)) {
    const userWon = winner === game.user;
    if (game.managerEmployment)
      game.managerEmployment.confidence = clamp(
        game.managerEmployment.confidence + (userWon ? 1 : -1),
        0,
        100,
      );
    game.news.unshift(
      `${rivalry.label}: ${
        userWon
          ? t("победа укрепила поддержку клуба", "the win strengthened fan support")
          : t(
              "поражение немного разочаровало фанатов",
              "the loss left the fans a little disappointed",
            )
      }.`,
    );
  }
}

export function applyWeeklyMood(game: Game) {
  ensureFranchiseWorld(game);
  for (const team of game.teams) {
    const active = new Set([
      ...team.lines.flat(),
      ...team.defense.flat(),
      team.goalie,
    ]);
    const rank = [...team.players].sort((a, b) => b.ovr - a.ovr);
    for (const player of team.players) {
      const expectedStarter = rank.indexOf(player) < 12;
      const roleMismatch = expectedStarter && !active.has(player.id);
      if (roleMismatch) player.morale = clamp(player.morale - 2, 0, 100);
      if ((player.performanceForm ?? 0) < -20)
        player.morale = clamp(player.morale - 1, 0, 100);
      if ((player.performanceForm ?? 0) > 20)
        player.morale = clamp(player.morale + 1, 0, 100);
      syncMoraleBonus(player);
    }
    game.teamNeeds![team.id] = calculateTeamNeeds(game, team);
  }
}

export function rivalryBetween(game: Game, a: string, b: string) {
  if(!game.rivalries)ensureFranchiseWorld(game);
  return game.rivalries!.find(
    (item) =>
      [item.teamA, item.teamB].includes(a) &&
      [item.teamA, item.teamB].includes(b),
  );
}

export function addRivalryObjective(game: Game) {
  ensureFranchiseWorld(game);
  if (
    !game.franchiseObjectives ||
    game.franchiseObjectives.some((item) => item.metric === "rivalry-wins")
  )
    return;
  const rivals = game.rivalries!.filter((item) =>
    [item.teamA, item.teamB].includes(game.user),
  );
  if (!rivals.length) return;
  const objective: FranchiseObjective = {
    id: `${game.year}-rivalry`,
    season: game.year,
    tier: "supporting",
    metric: "rivalry-wins",
    title: tx(
      game,
      "Выиграть принципиальное противостояние",
      "Win the rivalry",
    ),
    detail: tx(
      game,
      `Добиться победы минимум в двух матчах: ${rivals.map((item) => item.label).join(", ")}.`,
      `Win at least two games against: ${rivals.map((item) => item.label).join(", ")}.`,
    ),
    target: 2,
    progress: 0,
    completed: false,
    evaluated: false,
  };
  game.franchiseObjectives.push(objective);
}

export function normalizeExternalRating(
  league: string,
  age: number,
  ovr: number,
  potential: number,
  identity?: { id: string; pos: Position },
) {
  const junior = ["OHL", "WHL", "USHL"].includes(league);
  const normalizedOvr = junior ? clamp(ovr, 45, 68) : clamp(ovr, 58, 79);
  const floor = age <= 20 ? normalizedOvr + 10 : normalizedOvr + 2;
  const feed = clamp(Math.max(potential, floor), normalizedOvr, 95);
  if (!identity) return { ovr: normalizedOvr, potential: feed };
  // Blend the feed's production-based figure with the game's age model.
  const model = computePotential(
    {
      id: identity.id,
      pos: identity.pos,
      age,
      ovr: normalizedOvr,
      potential: normalizedOvr,
    } as Player,
    { league },
  );
  return {
    ovr: normalizedOvr,
    potential: clamp(Math.round((feed + model) / 2), normalizedOvr, 95),
  };
}
