import { openingPickOwners } from "../data/annual-contracts";

import { archiveMatch } from "./season";
import {askingSalary,signContract,registerRoster,salaryTotal} from "./contracts";
import { capCharge } from "./cap";
import { publishMedia } from "./media";
import { reviewCareerPlans } from "./careerDesk";
import { ensurePotentialModel } from "./potential";
import { autoLines } from "./database";
import { advance, dateForRound } from "./season";
import { scoutBrief } from "./coaching";
import { nextClubFixture, quickClubMatch } from "./careerMatch";
import { RNG } from "./random";
import { evaluateTrade, executeTrade, payroll, tradeValue, tradeDeadlineDate, tradeWindowOpen } from "./trades";
import { processFreeAgentOffers } from "./freeAgency";
import { ensureTrainingSchedule, trainTeam } from "./training";
import { ensureSpecialTeams } from "./tactics";
import { ensureUserIceTime } from "./iceTime";
import {
  chooseSeasonStrategy,
  defaultEmployment,
  STRATEGY_LABELS,
} from "./strategy";
import {
  addRivalryObjective,
  applyWeeklyMood,
  ensureFranchiseWorld,
} from "./franchiseWorld";
import { generateInboxEvents, newImportantEvents } from "./inbox";
import { processPlayerRequests } from "./playerRequests";
import { textFor } from "./text";
import { processPreseasonDay, seedPreseasonCamp } from "./preseason";
import {
  ensureInternationalSeason,
  finishInternationalSeason,
  processInternationalDay,
} from "./tournaments";
import { syncClubTenure } from "./leadership";
import { ensureStaff } from "./staff";
import type {
  AiGeneralManagerProfile,
  DraftAsset,
  FranchiseStrategy,
  Game,
  ManagementEvent,
  ManagementEventCategory,
  Team,
} from "./types";

const DAY = 86_400_000;
function iso(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function addDays(value: string, days: number) {
  return iso(new Date(Date.parse(`${value}T00:00:00Z`) + days * DAY));
}

function numberFrom(value: string) {
  let n = 2166136261;
  for (const char of value) n = Math.imul(n ^ char.charCodeAt(0), 16777619);
  return n >>> 0;
}

function trait(team: string, name: string) {
  return 25 + (numberFrom(`${team}:${name}`) % 71);
}

export function initialStrategy(team: Team): FranchiseStrategy {
  const core = [...team.players].sort((a, b) => b.ovr - a.ovr).slice(0, 18);
  const rating =
    core.reduce((sum, player) => sum + player.ovr, 0) / core.length;
  const age = core.reduce((sum, player) => sum + player.age, 0) / core.length;
  const modeled = team.strengthRating ?? rating;
  if (modeled >= 82 || rating >= 81.5) return "stanley-cup";
  if (modeled >= 79 || rating >= 79) return "playoff-breakthrough";
  if (modeled < 76 || rating < 76) return "draft-lottery";
  return age < 25 && modeled < 77 ? "draft-lottery" : "wild-card-hunt";
}

function createProfile(team: Team): AiGeneralManagerProfile {
  return {
    strategy: initialStrategy(team),
    aggression: trait(team.id, "aggression"),
    patience: trait(team.id, "patience"),
    risk: trait(team.id, "risk"),
    youthPreference: trait(team.id, "youth"),
    analytics: trait(team.id, "analytics"),
    financialCaution: trait(team.id, "finance"),
    futureAssetWillingness: trait(team.id, "future"),
  };
}

export function initialDraftAssets(g: Game): DraftAsset[] {
  return g.teams.flatMap((team) =>
    [g.year + 1, g.year + 2, g.year + 3].flatMap((year) =>
      Array.from({ length: 7 }, (_, index) => {
        const round = index + 1;
        return {
          id: `${year}-${round}-${team.id}`,
          year,
          round,
          originalTeam: team.id,
          currentTeam: g.realTradeSnapshot ? openingPickOwners[`${year}-${round}-${team.id}`] ?? team.id : team.id,
          projectedOverall: 16,
          value: Math.round(100 / round),
          history: [],
        };
      }),
    ),
  );
}

export function pushEvent(
  g: Game,
  event: Omit<ManagementEvent, "id" | "read" | "resolved">,
) {
  g.events ??= [];
  const id = `${event.date}-${event.category}-${numberFrom(`${event.title}:${event.body}:${g.events.length}`)}`;
  if (g.events.some((item) => item.id === id)) return;
  g.events.unshift({ ...event, id, read: false, resolved: false });
  g.events = g.events.slice(0, 400);
  g.news.unshift(event.title);
  g.news = g.news.slice(0, 100);
}

const STRATEGY_EVENT_TITLES = [
  "Утвердите стратегию франшизы",
  "Approve the franchise strategy",
];
const isStrategyEvent = (event: ManagementEvent) =>
  event.action === "strategy" && STRATEGY_EVENT_TITLES.includes(event.title);

function seedOpeningEvents(g: Game) {
  const t = textFor(g);
  const team = g.teams.find((club) => club.id === g.user)!;
  pushEvent(g, {
    date: g.calendar!.date,
    category: "organization",
    priority: "high",
    title: t("Утвердите стратегию франшизы", "Approve the franchise strategy"),
    body: t(
      "Владелец ждёт выбранное направление развития клуба на сезон.",
      "The owner is waiting for the club's chosen direction for the season.",
    ),
    action: "strategy",
    requiresResponse: true,
    responseDue: addDays(g.calendar!.date, 7),
  });
  pushEvent(g, {
    date: g.calendar!.date,
    category: "organization",
    priority: "normal",
    title: t(
      "Назначьте капитана и двух ассистентов",
      "Name a captain and two alternates",
    ),
    body: t(
      "Тренерский штаб подготовил рейтинг лидеров. Решение повлияет на атмосферу и обсуждение целей сезона.",
      "The coaching staff has ranked the leaders. The decision will shape the room and the discussion of season goals.",
    ),
    action: "leadership",
    requiresResponse: false,
    responseDue: addDays(g.calendar!.date, 10),
  });
  const injured = team.players.filter((player) => player.injury > 0);
  if (injured.length)
    pushEvent(g, {
      date: g.calendar!.date,
      category: "medical",
      priority: "high",
      title: t(
        `Медицинский отчёт: недоступны ${injured.length}`,
        `Medical report: ${injured.length} unavailable`,
      ),
      body: `${injured
        .slice(0, 3)
        .map((player) => player.name)
        .join(", ")}. ${t(
        "Проверьте состав и варианты замены из AHL.",
        "Review the lineup and AHL replacement options.",
      )}`,
      action: "injuries",
      requiresResponse: true,
      responseDue: addDays(g.calendar!.date, 3),
    });
  const expiring = team.players.filter((player) => player.years <= 1);
  if (expiring.length)
    pushEvent(g, {
      date: g.calendar!.date,
      category: "contract",
      priority: "normal",
      title: t(
        `${expiring.length} контрактов требуют планирования`,
        `${expiring.length} contracts require planning`,
      ),
      body: t(
        "Финансовый отдел подготовил список соглашений, истекающих после сезона.",
        "The finance department has listed the contracts expiring after the season.",
      ),
      action: "contracts",
      requiresResponse: false,
    });
}

function ensureStrategyEvent(g: Game) {
  if (
    g.strategySeason === g.year ||
    g.events!.some((event) => isStrategyEvent(event) && !event.resolved)
  )
    return;
  const t = textFor(g);
  pushEvent(g, {
    date: g.calendar!.date,
    category: "organization",
    priority: "critical",
    title: t("Утвердите стратегию франшизы", "Approve the franchise strategy"),
    body: t(
      "До продолжения сезона совет директоров требует выбрать уровень спортивных амбиций и принять задачи.",
      "Before the season continues, the board requires you to set the level of ambition and accept the objectives.",
    ),
    action: "strategy",
    requiresResponse: true,
    responseDue: addDays(g.calendar!.date, 7),
  });
}

export function ensureManagementState(g: Game) {
  ensureStaff(g);
  const start = `${g.year}-10-07`;
  g.calendar ??= {
    date: g.round === 0 ? `${g.year}-09-15` : iso(dateForRound(g, g.round)),
    seasonStart: start,
    preseasonStart: `${g.year}-09-15`,
    day: Math.max(0, g.round * 2),
    lastProcessedDate:
      g.round === 0
        ? `${g.year}-09-14`
        : addDays(iso(dateForRound(g, g.round)), -1),
  };
  g.calendar.preseasonStart ??= `${g.year}-09-15`;
  ensureInternationalSeason(g);
  seedPreseasonCamp(g);
  g.events ??= [];
  const legacyStrategy = g.franchiseStrategy as string | undefined;
  if (
    legacyStrategy &&
    ![
      "draft-lottery",
      "wild-card-hunt",
      "playoff-breakthrough",
      "stanley-cup",
    ].includes(legacyStrategy)
  ) {
    g.franchiseStrategy = undefined;
    g.strategySeason = undefined;
    g.franchiseObjectives = [];
  }
  g.managerEmployment ??= defaultEmployment();
  ensurePotentialModel(g);
  ensureFranchiseWorld(g);
  g.draftAssets ??= initialDraftAssets(g);
  ensureUserIceTime(g);
  for (const team of g.teams) {
    team.aiProfile ??= createProfile(team);
    ensureSpecialTeams(team);
    ensureTrainingSchedule(team);
  }
  // Repair careers created by the old youth-preference rule, which could put
  // nearly the entire AI league into Wild Card Hunt.
  const aiTeams = g.teams.filter((team) => team.id !== g.user);
  if (
    aiTeams.length > 0 &&
    aiTeams.filter((team) => team.aiProfile?.strategy === "wild-card-hunt")
      .length >=
      aiTeams.length * 0.8
  )
    aiTeams.forEach((team) => {
      team.aiProfile!.strategy = initialStrategy(team);
    });
  if (!g.events.length) seedOpeningEvents(g);
  ensureStrategyEvent(g);
  syncClubTenure(g);
  return g;
}

export function gameDate(g: Game) {
  ensureManagementState(g);
  return g.calendar!.date;
}

export function fixtureDate(g: Game, round: number) {
  return iso(dateForRound(g, round));
}

function categoryAction(category: ManagementEventCategory) {
  if (category === "medical") return "injuries" as const;
  if (category === "contract") return "contracts" as const;
  if (category === "trade") return "trades" as const;
  if (category === "scouting") return "draft" as const;
  return undefined;
}

function processDeadlines(g: Game, date: string) {
  const t = textFor(g);
  const dates: Record<string, [ManagementEventCategory, string, string]> = {
    [`${g.year}-12-19`]: [
      "league",
      t("Праздничный мораторий на сделки", "Holiday trade freeze"),
      t(
        "Торговая активность лиги временно приостановлена.",
        "League trading activity is temporarily suspended.",
      ),
    ],
    [tradeDeadlineDate(g.year)]: [
      "trade",
      t("Trade Deadline — финальный день", "Trade Deadline — final day"),
      t(
        "Последняя возможность усилить состав или обменять активы перед плей-офф.",
        "Last chance to strengthen the roster or move assets before the playoffs.",
      ),
    ],
  };
  const item = dates[date];
  if (!item) return;
  pushEvent(g, {
    date,
    category: item[0],
    priority: item[0] === "trade" ? "critical" : "high",
    title: item[1],
    body: item[2],
    action: categoryAction(item[0]),
    requiresResponse: item[0] === "trade",
    responseDue: item[0] === "trade" ? date : undefined,
  });
}

function adaptAiStrategies(g: Game) {
  if (g.calendar!.day % 14) return;
  for (const team of g.teams) {
    if (team.id === g.user) continue;
    const profile = team.aiProfile!;
    const pointPct = team.record.gp
      ? team.record.pts / (team.record.gp * 2)
      : (team.strengthRating ?? 78) / 100;
    const previous = profile.strategy;
    const ratingStrategy = initialStrategy(team);
    if (team.record.gp >= 20 && pointPct < 0.42)
      profile.strategy = "draft-lottery";
    else if (team.record.gp >= 20 && pointPct > 0.61)
      profile.strategy = "stanley-cup";
    else profile.strategy = ratingStrategy;
    if (previous !== profile.strategy)
      pushEvent(g, {
        date: g.calendar!.date,
        category: "league",
        priority: "normal",
        title: textFor(g)(
          `${team.id} меняет курс: ${profile.strategy}`,
          `${team.id} changes direction: ${STRATEGY_LABELS[profile.strategy].en}`,
        ),
        body: textFor(g)(
          "Руководство скорректировало конкурентное окно после анализа результатов, возраста и активов.",
          "Management adjusted its competitive window after reviewing results, age and assets.",
        ),
        teamId: team.id,
      });
  }
}

function aiContractDay(g: Game) {
  if (g.calendar!.day % 11) return;
  const candidates = g.teams
    .filter((team) => team.id !== g.user)
    .flatMap((team) =>
      team.players
        .filter((player) => player.years <= 1 && player.age < 34)
        .map((player) => ({ team, player })),
    )
    .sort((a, b) => b.player.ovr - a.player.ovr);
  const candidate =
    candidates[g.calendar!.day % Math.max(1, candidates.length)];
  if (!candidate) return;
  const { team, player } = candidate;
  const years = player.age < 27 ? 4 : 2;
  const salary = askingSalary(player,g,team.id);
  if (salaryTotal(team) - capCharge(player) + capCharge(player,salary) > g.rules.cap) return;
  signContract(g,team.id,player.id,years,salary);
  pushEvent(g, {
    date: g.calendar!.date,
    category: "contract",
    priority: player.ovr >= 84 ? "high" : "normal",
    publicNewsClubs:[team.id],
    title: textFor(g)(
      `${team.id} продлил контракт с ${player.name}`,
      `${team.id} extended ${player.name}`,
    ),
    body: textFor(g)(
      `${years} года, $${salary.toFixed(2)}M за сезон. Решение принято с учётом роли и потолка зарплат.`,
      `${years} years, $${salary.toFixed(2)}M per season. The decision reflects role and cap considerations.`,
    ),
    teamId: team.id,
    playerId: player.id,
  });
}

function legalSwap(
  a: Team,
  b: Team,
  aPlayerId: string,
  bPlayerId: string,
  cap: number,
) {
  const pa = a.players.find((player) => player.id === aPlayerId)!;
  const pb = b.players.find((player) => player.id === bPlayerId)!;
  return (
    (payroll(a.players) + (a.retainedSalary ?? 0)) - capCharge(pa) + capCharge(pb) <= cap &&
    (payroll(b.players) + (b.retainedSalary ?? 0)) - capCharge(pb) + capCharge(pa) <= cap
  );
}

export function processRoundTrades(g: Game, date: string) {
  if (g.phase !== "regular" || !tradeWindowOpen(g, date)) return;
  if (date === tradeDeadlineDate(g.year)) return;
  const deadlineWeek = date >= `${g.year + 1}-02-26`;
  if (!deadlineWeek && (g.round + 1) % 13 !== 0) return;
  const market = new RNG(g.seed ^ Math.imul(g.round + 1, 0x9e3779b1) ^ g.year);
  if (deadlineWeek && market.next() > 0.45) return;
  for (let i = 0; i < 3; i++) if (tryTrade(g, date, market)) break;
}

function deadlineEligible(g: Game, team: Team, player: Team["players"][number], allowCore: boolean) {
  if (player.injury > 0 || g.transactions?.some(t => t.date === g.calendar?.date && t.playerIds?.includes(player.id))) return false;
  const core = player.ovr >= 84 || player.id === team.captainId || team.alternateCaptainIds?.includes(player.id)
    || team.players.filter(p => p.ovr > player.ovr).length < 3;
  return allowCore || !core;
}

function tryTrade(g: Game, date: string, market: RNG, deadlineCore?: boolean) {
  const clubs = g.teams.filter((team) => team.id !== g.user);

  const a = market.pick(clubs);
  const b = market.pick(clubs.filter(club => club !== a));
  const aProfile = a.aiProfile ?? createProfile(a);
  const candidates = a.players.filter(p => p.injury <= 0 && (deadlineCore === undefined || deadlineEligible(g,a,p,deadlineCore))).sort((x, y) =>
    aProfile.strategy === "draft-lottery"
      ? y.age - x.age || y.salary - x.salary
      : tradeValue(x) - tradeValue(y),
  );
  const pa = market.pick(candidates.slice(0, 4));
  if (!pa) return;
  const pb = [...b.players]
    .filter((player) => player.pos === pa.pos && player.injury <= 0 && (deadlineCore === undefined || deadlineEligible(g,b,player,deadlineCore)))
    .sort(
      (x, y) =>
        Math.abs(tradeValue(x) - tradeValue(pa)) -
        Math.abs(tradeValue(y) - tradeValue(pa)),
    )[0];
  if (!pb || Math.abs(tradeValue(pa) - tradeValue(pb)) > 18) return;
  if (!legalSwap(a, b, pa.id, pb.id, g.rules.cap)) return;
  const aIndex = a.players.indexOf(pa);
  const bIndex = b.players.indexOf(pb);
  a.players[aIndex] = pb;
  b.players[bIndex] = pa;
  autoLines(a);
  autoLines(b);
  const t = textFor(g);
  const message = t(
    `${a.id} получает ${pb.name}; ${b.id} получает ${pa.name}`,
    `${a.id} acquire ${pb.name}; ${b.id} acquire ${pa.name}`,
  );
  (g.transactions ??= []).push({ year: g.year, round: g.round, date, kind: "trade", playerIds: [pa.id,pb.id], message });
  pushEvent(g, {
    date,
    category: "trade",
    priority: Math.max(pa.ovr, pb.ovr) >= 84 ? "high" : "normal",
    publicNewsClubs:[a.id,b.id],
    title: t(`Сделка между ${a.id} и ${b.id}`, `Trade between ${a.id} and ${b.id}`),
    body: `${message}. ${t(
      "Оба клуба сохранили допустимую зарплатную ведомость.",
      "Both clubs remain cap compliant.",
    )}`,
  });
  return true;
}


function solicitDeadlineOffer(g: Game, rng: RNG, hour: number, allowCore: boolean) {
  const state = g.deadlineMarket!;
  const user = g.teams.find(team => team.id === g.user)!;
  const partners = g.teams.filter(t => t !== user && !state.offers.some(o => o.team === t.id));
  const start = rng.int(0, partners.length - 1);
  for (let i = 0; i < partners.length; i++) {
    const partner = partners[(start + i) % partners.length];
    const group = rng.next() < 0.75 ? "players" : "farm";
    const targets = (user[group] ?? []).filter(p => deadlineEligible(g,user,p,allowCore) && !state.offers.some(o => o.give === p.id));
    if (!targets.length) continue;
    const give = rng.pick(targets);
    const returns = (partner[group] ?? []).filter(p => p.pos === give.pos && deadlineEligible(g,partner,p,allowCore))
      .sort((a,b) => Math.abs(tradeValue(a)-tradeValue(give)) - Math.abs(tradeValue(b)-tradeValue(give)));
    const take = returns.find(p => Math.abs(tradeValue(p)-tradeValue(give)) <= 28 && evaluateTrade(g,partner.id,[give.id],[p.id]).accepted);
    if (!take) continue;
    state.offers.push({hour, team:partner.id, give:give.id, take:take.id, outgoing:give.name, incoming:take.name, status:"pending"});
    return;
  }
}

export function answerDeadlineOffer(g: Game, hour: number, accept: boolean) {
  const state = g.deadlineMarket;
  if (g.calendar?.date !== tradeDeadlineDate(g.year) || state?.year !== g.year || state.hour >= 15) return;
  const offer = state.offers.find(o => o.hour === hour && o.status === "pending");
  if (!offer) return;
  if (!accept) { offer.status = "declined"; return; }
  if (!evaluateTrade(g,offer.team,[offer.give],[offer.take]).accepted) { offer.status = "expired"; return; }
  executeTrade(g,offer.team,[offer.give],[offer.take]);
  offer.status = "accepted";
}

export function advanceDeadline(g: Game, finish = false) {
  const date = tradeDeadlineDate(g.year);
  if (g.phase !== "regular" || g.calendar?.date !== date) return;
  if (g.deadlineMarket?.year !== g.year) g.deadlineMarket = {year:g.year, hour:9, offers:[]};
  const state = g.deadlineMarket;
  const end = finish ? 15 : Math.min(15,state.hour + 1);
  while (state.hour < end) {
    const hour = state.hour + 1;
    const rng = new RNG(g.seed ^ Math.imul(g.year, 2654435761) ^ Math.imul(hour, 2246822519));
    const allowCore = rng.next() < 0.035;
    const deals = rng.int(1, hour >= 13 ? 3 : 2);
    for (let n = 0; n < deals; n++) {
      for (let attempt = 0; attempt < 12; attempt++) if (tryTrade(g,date,rng,allowCore)) break;
    }
    if (hour < 15 && (hour % 2 === 0 || !state.offers.length)) solicitDeadlineOffer(g,rng,hour,allowCore);
    state.hour = hour;
    for (const offer of state.offers) {
      if (offer.status === "pending" && (hour === 15 || !evaluateTrade(g,offer.team,[offer.give],[offer.take]).accepted)) offer.status = "expired";
    }
  }
}

function processCurrentDay(g: Game, completed?: import("./types").Result) {
  const date = g.calendar!.date;
  if (date !== tradeDeadlineDate(g.year)) processDeadlines(g, date);
  const preseason = processPreseasonDay(g, date, completed);
  const gameNight = (g.preseasonFixtures ?? []).flatMap(f => f.date === date && f.result ? [f.result] : []);
  processInternationalDay(g, date);
  const hasGames =
    g.phase === "playoffs"
      ? g.calendar!.day % 2 === 0
      : g.phase === "regular" && fixtureDate(g, g.round) === date;
  if (hasGames) {
    const before = g.round;
    const regular=g.phase==="regular";
    advance(g, completed, result => gameNight.push(result));
    pushEvent(g, {
      date,
      category: "game",
      priority: "normal",
      title: textFor(g)(
        `Игровой день ${before + 1} завершён`,
        `Game day ${before + 1} completed`,
      ),
      body: textFor(g)(
        "Результаты, статистика, форма и состояние игроков обновлены.",
        "Results, statistics, form and player condition have been updated.",
      ),
    });
    if(regular&&g.phase==="playoffs")pushEvent(g,{date,category:"league",priority:"high",title:textFor(g)("Финиш регулярного чемпионата","Regular season finish"),body:textFor(g)("Сетка первого раунда определена.","The first-round playoff field is set.")});
    if (g.phase === "offseason") finishInternationalSeason(g);
  } else if (g.phase === "regular" && !preseason) {
    for (const team of g.teams) trainTeam(team,g.phase === "regular" ? undefined : g.year);
  }
  for (const offer of processFreeAgentOffers(g)) {
    const player =
      g.teams.flatMap((t) => t.players).find((p) => p.id === offer.playerId) ??
      g.freeAgents?.find((p) => p.id === offer.playerId);
    pushEvent(g, {
      date,
      category: "contract",
      priority:
        offer.status === "countered" || offer.status === "signed-elsewhere"
          ? "high"
          : "normal",
      title: `Free agency: ${player?.name ?? offer.playerId} — ${offer.status}`,
      body:
        offer.status === "countered"
          ? `Agent requests ${offer.counterSalary?.toFixed(2)}M AAV and a ${offer.counterRole} role. Counteroffer valid for seven days.`
          : offer.status === "accepted"
            ? "Your proposed contract has been accepted and registered."
            : offer.status === "signed-elsewhere"
              ? `The player signed with ${offer.competingTeamId ?? "another team"}.`
              : "The agent declined the proposal. Review the contract negotiations.",
      action: "contracts",
      teamId: g.user,
      playerId: offer.playerId,
      requiresResponse: offer.status === "countered",
      responseDue: offer.status === "countered" ? addDays(date, 7) : undefined,
    });
  }
  adaptAiStrategies(g);
  if (g.calendar!.day % 7 === 0) applyWeeklyMood(g);
  aiContractDay(g);

  generateInboxEvents(g);
  for(const t of g.teams)if(salaryTotal(t)>g.rules.cap){registerRoster(t,g.rules.cap);autoLines(t)}
  processPlayerRequests(g);
  publishMedia(g,date,gameNight);
  g.calendar!.lastProcessedDate = date;
}

export function advanceDay(g: Game, completed?: import("./types").Result) {
  ensureManagementState(g);
  const fixture = nextClubFixture(g);
  const result = completed ?? (fixture && fixture.date === g.calendar!.date ? quickClubMatch(g, fixture) : undefined);
  if (result) {
    result.date = g.calendar!.date;
    const opponent = g.teams.find(t=>t.id===(result.home===g.user ? result.away : result.home));
    const target = opponent && scoutBrief(opponent)?.target;
    if(opponent && target) result.scoutTarget = {id:target.id,name:target.name,
      marked:g.matchCoverage?.date===result.date && g.matchCoverage.target===target.id,
      priorShots:(opponent.scoutGames ?? []).reduce((n,game)=>n+game.examples.filter(e=>e.id===target.id).length,0),
      games:opponent.scoutGames?.length ?? 0};
  }
  if (g.calendar!.date === tradeDeadlineDate(g.year)) advanceDeadline(g,true);
  processCurrentDay(g, result);
  reviewCareerPlans(g, result, fixture?.kind==="regular" || fixture?.kind==="playoffs");
  if (result && fixture?.date === g.calendar!.date && g.last === result) {
    const { home, away, goals, ot, so } = result;
    (g.clubMatchHistory ??= []).push({ date: fixture.date, home, away, goals: [...goals], ot, so,events:archiveMatch(result,true).events });
  }
  g.calendar!.date = addDays(g.calendar!.date, 1);
  g.calendar!.day++;
  if (g.phase === "regular" && g.calendar!.date === tradeDeadlineDate(g.year)) processDeadlines(g, g.calendar!.date);
}

export function isUserMatchday(g: Game) {
  ensureManagementState(g);
  return nextClubFixture(g)?.date === g.calendar!.date;
}

export type ContinueMode = "day" | "next-game" | "next-event" | "week";

export function needsOpeningCaptain(g: Game) {
  const team = g.teams.find((club) => club.id === g.user);
  return g.phase === "regular" && g.round === 0 &&
    (g.leadershipSeason !== g.year ||
      !team?.players.some((player) => player.id === team.captainId && player.pos !== "G"));
}

export function openingGameNeedsCaptain(g: Game) {
  return needsOpeningCaptain(g) && isUserMatchday(g);
}

export function continueGame(g: Game, mode: ContinueMode) {
  ensureManagementState(g);
  const startingRound = g.round;
  const startingLast = g.last;
  const existing = new Set(g.events!.map((event) => event.id));
  const limit = mode === "day" ? 1 : mode === "week" ? 7 : 45;
  let days = 0;
  while (days < limit && g.phase !== "offseason") {
    if (g.calendar!.date === fixtureDate(g, 0) && openingGameNeedsCaptain(g)) break;
    if (mode === "next-game" && isUserMatchday(g)) break;
    advanceDay(g);
    days++;
    if (g.calendar!.date === tradeDeadlineDate(g.year)) break;
    if (newImportantEvents(g, existing).length) break;
    if (isUserMatchday(g)) break;
    if (
      mode === "next-game" &&
      (isUserMatchday(g) || g.round > startingRound || g.last !== startingLast)
    )
      break;
    if (
      mode === "next-event" &&
      g.events!.some((event) => !existing.has(event.id))
    )
      break;
  }
  return days;
}

export {
  isImportantEvent,
  markEventsRead,
  newImportantEvents,
  unreadImportantCount,
} from "./inbox";

export function resolveEvent(g: Game, id: string) {
  ensureManagementState(g);
  const event = g.events!.find((item) => item.id === id);
  if (!event) return;
  event.read = true;
  event.resolved = true;
}

export function selectFranchiseStrategy(g: Game, strategy: FranchiseStrategy) {
  ensureManagementState(g);
  chooseSeasonStrategy(g, strategy);
  addRivalryObjective(g);
  const opening = g.events!.find(
    (event) => isStrategyEvent(event) && !event.resolved,
  );
  if (opening) {
    opening.read = true;
    opening.resolved = true;
  }
  pushEvent(g, {
    date: g.calendar!.date,
    category: "organization",
    priority: "normal",
    title: textFor(g)(
      `Стратегия клуба утверждена: ${strategy}`,
      `Club strategy approved: ${STRATEGY_LABELS[strategy].en}`,
    ),
    body: textFor(g)(
      "Рекомендации, оценка активов и приоритеты развития теперь учитывают выбранный курс.",
      "Recommendations, asset valuations and development priorities now follow the chosen direction.",
    ),
  });
}

export interface AdvisorRecommendation {
  id: string;
  priority: "normal" | "high";
  title: string;
  detail: string;
  action: string;
}

export function advisorRecommendations(g: Game): AdvisorRecommendation[] {
  ensureManagementState(g);
  const team = g.teams.find((club) => club.id === g.user)!;
  const salary = (payroll(team.players) + (team.retainedSalary ?? 0));
  const t = textFor(g);
  const recommendations: AdvisorRecommendation[] = [];
  if (g.franchiseStrategy === "draft-lottery")
    recommendations.push({
      id: "rebuild-assets",
      priority: "normal",
      title: t("Защитите будущие активы", "Protect future assets"),
      detail: t(
        "Курс на перестройку повышает приоритет молодых игроков и пиков первых трёх раундов.",
        "The rebuild raises the priority of young players and picks from the first three rounds.",
      ),
      action: "strategy",
    });
  if (g.franchiseStrategy === "stanley-cup")
    recommendations.push({
      id: "competitive-window",
      priority: "normal",
      title: t("Конкурентное окно открыто", "The competitive window is open"),
      detail: t(
        "Ищите усиление верхних звеньев, сохраняя достаточно места под потолком к дедлайну.",
        "Look to upgrade the top lines while keeping enough cap space for the deadline.",
      ),
      action: "trades",
    });
  const centers = team.players.filter(
    (player) => player.pos === "C" && player.injury <= 0,
  );
  if (
    centers.length < 4 ||
    centers.filter((player) => player.ovr >= 78).length < 2
  )
    recommendations.push({
      id: "center-depth",
      priority: "high",
      title: t("Недостаточная глубина в центре", "Not enough depth at center"),
      detail: t(
        `Доступны ${centers.length} здоровых центров; для четырёх звеньев нужен ещё один вариант.`,
        `${centers.length} healthy centers are available; another option is needed for four lines.`,
      ),
      action: "trades",
    });
  const expiring = team.players.filter(
    (player) => player.years <= 1 && player.ovr >= 78,
  );
  if (expiring.length)
    recommendations.push({
      id: "expiring-core",
      priority: "high",
      title: t(
        `Риск потери ключевых игроков: ${expiring.length}`,
        `Risk of losing key players: ${expiring.length}`,
      ),
      detail: `${expiring
        .slice(0, 2)
        .map((player) => player.name)
        .join(", ")} ${t(
        "требуют решения по контракту.",
        expiring.slice(0, 2).length === 1
          ? "needs a contract decision."
          : "need contract decisions.",
      )}`,
      action: "contracts",
    });
  if (g.rules.cap - salary < 3)
    recommendations.push({
      id: "cap-risk",
      priority: "high",
      title: t("Опасно мало места под потолком", "Dangerously low cap space"),
      detail: t(
        `Свободно $${(g.rules.cap - salary).toFixed(2)}M. Любое усиление потребует расчистить ведомость.`,
        `$${(g.rules.cap - salary).toFixed(2)}M available. Any addition will require clearing payroll.`,
      ),
      action: "finances",
    });
  const ready = (team.farm ?? []).filter(
    (player) => player.ovr >= 73 && player.age <= 24,
  );
  if (ready.length)
    recommendations.push({
      id: "ahl-ready",
      priority: "normal",
      title: t(
        `${ready.length} игроков AHL близки к NHL`,
        ready.length === 1
          ? "1 AHL player is close to the NHL"
          : `${ready.length} AHL players are close to the NHL`,
      ),
      detail: `${ready
        .slice(0, 2)
        .map((player) => player.name)
        .join(", ")} ${t(
        "готовы получить шанс.",
        ready.slice(0, 2).length === 1
          ? "is ready for an opportunity."
          : "are ready for an opportunity.",
      )}`,
      action: "organization",
    });
  return recommendations.slice(0, 4);
}
