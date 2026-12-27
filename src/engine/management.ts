import { domesticLevel, domesticRole } from "./domesticBalance";
import { leagues } from "./worldRules";
import { openingPickOwners } from "../data/annual-contracts";
import {isStrategyEvent} from "./agenda";

import { archiveMatch } from "./season";
import { penaltyLog } from "./discipline";
import {rosterFit,askingSalary,signContract,registerRoster,salaryTotal} from "./contracts";
import { pledgedDraftPick } from "./pledgedDraftPick";
import { capCharge } from "./cap";
import { publishMedia } from "./media";
import { closeIncompleteTrials,reviewTrials,roleNames } from "./roleTrial";
import { mediaPledgeFor,settleMediaPledge } from "./mediaPledge";
import { reviewCareerPlans } from "./careerDesk";
import { ensurePotentialModel } from "./potential";
import { autoLines } from "./database";
import { advance, dateForRound } from "./season";
import { scoutBrief } from "./coaching";
import {pendingCupMatch,restoreEurope} from "./europe";
import { nextClubFixture, quickClubMatch } from "./careerMatch";
import { peakStretch } from "./gameFlow";
import { RNG } from "./random";
import { premiumTradeRating, starReturnRating, starFirstRounds, evaluateTrade, executeTrade, payroll, tradeValue, tradeDeadlineDate, tradeWindowOpen } from "./trades";
import { processFreeAgentOffers } from "./freeAgency";
import { ensureTrainingSchedule, treatmentDay, trainTeam } from "./training";
import { ensureSpecialTeams } from "./tactics";
import { ensureUserIceTime } from "./iceTime";
import {
  chooseSeasonStrategy,
  defaultEmployment,
  strategyLabels,
} from "./strategy";
import {
  likelyStrategy,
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
  if(team.competition)return likelyStrategy(team);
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
  if(g.competition)return [];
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
        g.competition?"Проверьте состав и варианты замены из резерва.":"Проверьте состав и варианты замены из AHL.",
        g.competition?"Review the lineup and reserve options.":"Review the lineup and AHL replacement options.",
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
  restoreEurope(g);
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
      ? team.record.pts / (team.record.gp * (g.competition?leagues[g.competition].points:2))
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
          `${team.id} меняет курс: ${strategyLabels(g)[profile.strategy].ru}`,
          `${team.id} changes direction: ${strategyLabels(g)[profile.strategy].en}`,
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
    .sort((a, b) => rosterFit(b.team,b.player) - rosterFit(a.team,a.player));
  const candidate =
    candidates.find(({team,player}) => !player.tradeRequest && salaryTotal(team)-capCharge(player)+askingSalary(player,g,team.id)<=g.rules.cap);
  if (!candidate) return;
  const { team, player } = candidate;
  const years = player.age < 27 ? 4 : 2;
  const salary = askingSalary(player,g,team.id);
  if (salaryTotal(team) - capCharge(player) + capCharge(player,salary) > g.rules.cap) return;
  signContract(g,team.id,player.id,years,salary);
  pushEvent(g, {
    date: g.calendar!.date,
    category: "contract",
    priority: (team.competition?domesticRole(team,player.ovr)==="star":player.ovr >= 84) ? "high" : "normal",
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

type TradeTier = "star" | "top" | "rotation" | "depth";
const tierFor = (rating:number):TradeTier =>
  rating >= 86 ? "star" : rating >= 80 ? "top" : rating >= 70 ? "rotation" : "depth";

// Reconstruct the same calendar after reload. Completed trades, including user
// deals, count toward demand. Unfilled slots carry forward until closing time.
function marketSchedule(g:Game) {
  const rng = new RNG((g.marketSeed ?? g.openingRatingsSeed ?? 17) ^ Math.imul(g.year,7919));
  const deadline = tradeDeadlineDate(g.year);
  const slots: {tier:TradeTier; date:string; hour:number}[] = [];
  const add = (tier:TradeTier,days:number) => slots.push({
    tier,date:addDays(deadline,-days),hour:days ? 0 : rng.int(10,15)
  });
  if(g.competition){
    // Smaller leagues have shallower rosters. Don't try to clear an NHL
    // backlog in the last hour, or look for 86+ skaters on every team.
    const level=domesticLevel(g.teams[0]);
    const pool=g.teams.length;
    for(let i=0;i<pool;i++){
      const target=level+(i===0?10:i%4===0?5:i%2===0?0:-4);
      add(domesticRole(g.teams[0],target),i%4===3?0:rng.int(2,144));
    }
    return slots;
  }
  add("star",rng.int(65,125));
  add("star",rng.int(15,55));
  add("star",rng.int(3,13));
  if (rng.next()<0.5) add("star",rng.int(0,2));
  const counts = {top:rng.int(9,12),rotation:rng.int(19,22),depth:rng.int(9,12)};
  for (const tier of ["top","rotation","depth"] as const) {
    const count = counts[tier];
    const early = Math.round(count*0.32);
    const late = Math.round(count*0.34);
    for (let i=0;i<count;i++) {
      add(tier,i<early ? rng.int(15,145) : i<early+late ? rng.int(1,14) : 0);
    }
  }
  return slots;
}

function runMarket(g:Game,date:string,hour:number,rng:RNG) {
  const demand = {star:0,top:0,rotation:0,depth:0};
  for (const slot of marketSchedule(g)) {
    if (slot.date < date || (slot.date === date && slot.hour <= hour)) demand[slot.tier]++;
  }
  for (const t of g.transactions ?? []) {
    if (t.year !== g.year || t.historical || t.kind !== "trade") continue;
    const rating = t.moves?.length ? Math.max(...t.moves.map(p=>p.ovr)) : 75;
    demand[g.competition?domesticRole(g.teams[0],rating):tierFor(rating)]--;
  }
  for (const tier of ["star","top","rotation","depth"] as const) {
    // Spread any backlog in older saves over the remaining trading hours.
    const limit = hour === 15 ? demand[tier] : hour ? Math.max(2,Math.ceil(demand[tier]/(16-hour))) : tier === "star" ? 1 : 3;
    for (let n=0;n<Math.min(limit,demand[tier]);n++) {
      if (!findMarketDeal(g,date,rng,tier)) break;
    }
  }
}

export function processRoundTrades(g: Game, date: string) {
  if (g.phase !== "regular") return;
  const deadline = tradeDeadlineDate(g.year);
  if (date >= deadline) {
    // Round-only simulation can jump over the deadline between fixtures.
    if (fixtureDate(g,g.round-1)<deadline && (g.calendar?.date ?? "") < deadline)
      simulateDeadline(g,true);
    return;
  }
  if (tradeWindowOpen(g,date))
    runMarket(g,date,0,new RNG(g.seed ^ Math.imul(g.round+1,0x9e3779b1) ^ g.year));
}

function deadlineEligible(g: Game, team: Team, player: Team["players"][number], allowCore: boolean) {
  if (player.injury > 0 || g.transactions?.some(t => t.date === g.calendar?.date && t.playerIds?.includes(player.id))) return false;
  const core = (team.competition?domesticRole(team,baseRating(player))==="star":player.ovr >= 84) || player.id === team.captainId || team.alternateCaptainIds?.includes(player.id)
    || team.players.filter(p => p.ovr > player.ovr).length < 3;
  return allowCore || !core;
}

type Skater = Team["players"][number];
const baseRating = (p: Skater) => p.ovr - (p.formAdjustment ?? 0);

function availablePicks(g: Game, team: Team, date: string) {
  return (g.draftAssets ?? []).filter(p => p.currentTeam === team.id && p.year > g.year &&
    !pledgedDraftPick(g,p.id) && !p.history?.some(h => h.date === date));
}

const pickLabel = (p: DraftAsset) => `${p.year} R${p.round} (${p.originalTeam})`;

// Scarce top-line talent commands a premium over several replaceable players.
function marketValue(p: Skater) {
  return Math.max(5, tradeValue(p) - 35 + Math.max(0,baseRating(p)-74)**2 * 0.48);
}

function findMarketDeal(g: Game, date: string, rng: RNG, tier: TradeTier) {
  const star = tier === "star";
  const moved = new Set((g.transactions ?? []).filter(t => t.year === g.year && !t.historical)
    .flatMap(t => t.playerIds ?? []));
  const clubs = g.teams.filter(t => t.id !== g.user).map(team => {
    const eligible = (p:Skater) => p.injury <= 0 && !moved.has(p.id) && p.id !== team.captainId &&
      !team.alternateCaptainIds?.includes(p.id);
    return {team, players:team.players.filter(eligible), picks:availablePicks(g,team,date),
      farm:(team.farm ?? []).filter(p => eligible(p) && baseRating(p) < (team.competition ? domesticLevel(team)+(tier==="depth"?-2:3) : tier==="depth"?70:75))};
  });
  const straight = !star && rng.next() < 0.05;
  const targets = clubs.flatMap(club => club.players.filter(p => g.competition ? domesticRole(club.team,baseRating(p))===tier : star
    ? baseRating(p) >= 86 && p.ovr >= 86
    : tierFor(baseRating(p)) === tier).map(p => ({
      club,p, priority:rng.next()*18 - rosterFit(club.team,p) + (p.tradeRequest ? 10 : 0) + (p.years === 1 ? 4 : 0)
        + (club.team.record.pts < club.team.record.gp ? 4 : 0) - Math.max(0,baseRating(p)-89)*4
    }))).sort((a,b)=>b.priority-a.priority);
  for (const {club,p:pa} of targets) {
    const buyers = clubs.map(buyer => ({buyer,score:rosterFit(buyer.team,pa)+rng.next()*7
      - (buyer.team.aiProfile?.strategy === "draft-lottery" && pa.age >= 27 ? 12 : 0)}));
    for (const {buyer} of buyers.sort((a,b)=>b.score-a.score)) {
      if (buyer === club) continue;
      const a = club.team, b = buyer.team;
      const returns = buyer.players.filter(p=>p.pos === pa.pos && baseRating(p)<=85)
        .sort((x,y)=>rosterFit(a,y)-rosterFit(a,x));
      for (const pb of returns) {
        if (pa.pos !== pb.pos || !legalSwap(a,b,pa.id,pb.id,g.rules.cap)) continue;
        if(g.competition){
          // No draft pick currency in these leagues. Both rosters must benefit
          // from a positional swap or be receiving a suitable reserve.
          const diff=baseRating(pa)-baseRating(pb);
          const fit=rosterFit(a,pb)+rosterFit(b,pa)-rosterFit(a,pa)-rosterFit(b,pb);
          if(Math.abs(diff)<=2 && Math.abs(marketValue(pa)-marketValue(pb))<=8 &&
             (fit>0 || pa.tradeRequest || pb.tradeRequest || pa.years===1 && pb.years>1))
            return completeSwap(g,date,a,b,pa,pb,[]);
          if(diff>2&&diff<=6&&baseRating(pa)<premiumTradeRating){
            const depth=buyer.farm.find(p=>p.age<=25&&Math.abs(marketValue(pa)-marketValue(pb)-marketValue(p))<=6);
            if(depth)return completeSwap(g,date,a,b,pa,pb,[],depth);
          }
          continue;
        }
        if (star || baseRating(pa) >= premiumTradeRating) {
          const rating = baseRating(pa);
          if (baseRating(pb) < starReturnRating(rating)) continue;
          const firsts = buyer.picks.filter(p=>p.round === 1);
          if (firsts.length < starFirstRounds(rating)) continue;
          const packagePicks = [rng.pick(firsts)];
          if (rating >= 90) packagePicks.push(rng.pick(firsts.filter(p=>p!==packagePicks[0])));
          const price = tradeValue(pa)*1.08;
          let paid = tradeValue(pb) + packagePicks.reduce((sum,p)=>sum+p.value,0);
          while (paid < price && packagePicks.length < 3) {
            const options = buyer.picks.filter(p=>!packagePicks.includes(p))
              .sort((x,y)=>Math.abs(x.value-(price-paid))-Math.abs(y.value-(price-paid)));
            if (!options.length) break;
            packagePicks.push(options[0]);
            paid += options[0].value;
          }
          if (paid >= price && paid <= price*1.18)
            return completeSwap(g,date,a,b,pa,pb,packagePicks);
          continue;
        }
        const gap = marketValue(pa)-marketValue(pb);
        if (straight) {
          if (tierFor(baseRating(pb))===tier && Math.abs(gap)<=5 && Math.abs(baseRating(pa)-baseRating(pb))<=3)
            return completeSwap(g,date,a,b,pa,pb,[]);
          continue;
        }
        if (gap < 11 || baseRating(pb)>Math.min(78,baseRating(pa)-4)) continue;
        const extras = buyer.farm.length && rng.next() < 0.4
          ? [rng.pick(buyer.farm), undefined] : [undefined];
        for (const extra of extras) {
          const balance = gap - (extra ? marketValue(extra) : 0);
          if (balance < 11) continue;
          const fits = (value:number) => Math.abs(balance-value) <= Math.max(4,balance*0.12);
          const singles = buyer.picks.filter(p => fits(p.value));
          if (singles.length) return completeSwap(g,date,a,b,pa,pb,[rng.pick(singles)],extra);
          if (balance < 30) continue;
          const pairs = buyer.picks.flatMap((p,j) => buyer.picks.slice(j+1)
            .filter(q => fits(p.value+q.value)).map(q => [p,q]));
          if (pairs.length) return completeSwap(g,date,a,b,pa,pb,rng.pick(pairs),extra);
        }
      }
    }
  }
  return false;
}

function completeSwap(g: Game,date:string,a:Team,b:Team,pa:Skater,pb:Skater,picks:DraftAsset[],extra?:Skater) {
  const incoming = extra ? [pb,extra] : [pb];
  for (const p of [pa,...incoming]) delete p.tradeRequest;
  a.players[a.players.indexOf(pa)] = pb;
  b.players[b.players.indexOf(pb)] = pa;
  if (extra) {
    b.farm = b.farm!.filter(p => p !== extra);
    (a.farm ??= []).push(extra);
  }
  for (const pick of picks) {
    pick.currentTeam = a.id;
    (pick.history ??= []).push({date,from:b.id,to:a.id});
  }
  autoLines(a);
  autoLines(b);
  const t = textFor(g);
  const assets = [...incoming.map(p=>p.name),...picks.map(pickLabel)].join(", ");
  const message = `${a.id} → ${b.id}: ${pa.name}; ${b.id} → ${a.id}: ${assets}`;
  const moves = [{id:pa.id,from:a.id,to:b.id,ovr:baseRating(pa)},
    ...incoming.map(p=>({id:p.id,from:b.id,to:a.id,ovr:baseRating(p)}))];
  (g.transactions ??= []).push({year:g.year,round:g.round,date,kind:"trade",moves,
    playerIds:moves.map(p=>p.id),pickIds:picks.map(p=>p.id),message});
  pushEvent(g, {
    date,
    category: "trade",
    priority: (g.competition?domesticRole(a,Math.max(pa.ovr,pb.ovr))==="star":Math.max(pa.ovr, pb.ovr) >= 84) ? "high" : "normal",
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
    const give = targets.map(p=>({p,score:rosterFit(partner,p)+rng.next()*8}))
      .sort((a,b)=>b.score-a.score)[0].p;
    const returns = (partner[group] ?? []).filter(p => p.pos === give.pos && deadlineEligible(g,partner,p,allowCore))
      .sort((a,b) => Math.abs(tradeValue(a)-tradeValue(give)) - Math.abs(tradeValue(b)-tradeValue(give)));
    const picks = availablePicks(g,partner,g.calendar!.date).sort((a,b)=>b.value-a.value);
    for (const take of returns) {
      if (baseRating(take) >= baseRating(give)) continue;
      for (const pick of picks) {
        if (baseRating(give)>=premiumTradeRating && (group !== "players" ||
          baseRating(take)<starReturnRating(baseRating(give)) || pick.round!==1)) continue;
        if (tradeValue(take)+pick.value > tradeValue(give)*1.15) continue;
        const bundle = [pick];
        if (baseRating(give)>=90) {
          const second = picks.find(p=>p.round===1 && p!==pick);
          if (!second) continue;
          bundle.push(second);
        }
        const takePicks = bundle.map(p=>p.id);
        const result = evaluateTrade(g,partner.id,[give.id],[take.id],{takePicks});
        if (!result.accepted || result.ratio > result.threshold + 0.15) continue;
        state.offers.push({hour,team:partner.id,give:give.id,take:take.id,takePicks,
          outgoing:give.name,incoming:[take.name,...bundle.map(pickLabel)].join(" + "),status:"pending"});
        return;
      }
    }
  }
}

export function answerDeadlineOffer(g: Game, hour: number, accept: boolean) {
  const state = g.deadlineMarket;
  if (g.calendar?.date !== tradeDeadlineDate(g.year) || state?.year !== g.year || state.hour >= 15) return;
  const offer = state.offers.find(o => o.hour === hour && o.status === "pending");
  if (!offer) return;
  if (!accept) { offer.status = "declined"; return; }
  if (!evaluateTrade(g,offer.team,[offer.give],[offer.take],{takePicks:offer.takePicks}).accepted) { offer.status = "expired"; return; }
  executeTrade(g,offer.team,[offer.give],[offer.take],{takePicks:offer.takePicks});
  offer.status = "accepted";
}

export function advanceDeadline(g: Game, finish = false) {
  const date = tradeDeadlineDate(g.year);
  if (g.phase !== "regular" || g.calendar?.date !== date) return;
  simulateDeadline(g,finish);
}

function simulateDeadline(g:Game,finish:boolean) {
  const date = tradeDeadlineDate(g.year);
  if (g.deadlineMarket?.year !== g.year) g.deadlineMarket = {year:g.year, hour:9, offers:[]};
  const state = g.deadlineMarket;
  const end = finish ? 15 : Math.min(15,state.hour + 1);
  while (state.hour < end) {
    const hour = state.hour + 1;
    const rng = new RNG(g.seed ^ Math.imul(g.year, 2654435761) ^ Math.imul(hour, 2246822519));
    const allowCore = rng.next() < 0.035;
    runMarket(g,date,hour,rng);
    if (g.calendar?.date === date && hour < 15 && (hour % 2 === 0 || !state.offers.length)) solicitDeadlineOffer(g,rng,hour,allowCore);
    state.hour = hour;
    for (const offer of state.offers) {
      if (offer.status === "pending" && (hour === 15 || !evaluateTrade(g,offer.team,[offer.give],[offer.take],{takePicks:offer.takePicks}).accepted)) offer.status = "expired";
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
    for (const team of g.teams) trainTeam(team,undefined,team.id===g.user?g.operations?.levels.medical:0);
  } else {
    // Preseason fixtures and playoff rest days skip the NHL training tick.
    for (const team of g.teams) treatmentDay(team,team.id===g.user?g.operations?.levels.medical:0);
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
    settleMediaPledge(g,result);
    if(fixture.kind!=="preseason")for(const a of reviewTrials(g,result)){
      const kept=a.status==="kept",role=roleNames[a.role];
      const title={ru:a.name+(kept?" · Слово сдержано":" · Обещание нарушено"),
        en:a.name+(kept?" · Promise kept":" · Promise broken")};
      const body={ru:role.ru+" · "+a.used+"/3. "+(kept?"Вы дали мне шанс. Я это ценю.":"Мы договаривались минимум о двух матчах. Почему я остался на скамейке?"),
        en:role.en+" · "+a.used+"/3. "+(kept?"You gave me the chance we talked about. I appreciate it.":"We agreed on at least two games. Why did I stay on the bench?")};
      const lang=g.language==="ru"?"ru":"en";
      pushEvent(g,{date:fixture.date,category:"organization",priority:kept?"normal":"high",
        title:title[lang],body:body[lang],i18n:{title,body},playerId:a.playerId,action:"tactics"});
    }
    const { home, away, goals, ot, so } = result;
    const pledge=mediaPledgeFor(g,fixture.date,home===g.user?away:home)?.pledge;
    const review=result.planReview?.[home===g.user?0:1];
    const plan=review && (review.points || review.counter || review.cuts) ? {...review} : undefined;
    const pair=plan?.counter;
    const assigned=pair && result.matchups?.find(l=>l.home===pair.ours && l.away===pair.theirs);
    // Keep only the selected lines and one scoring stretch. The full
    // shot log and the matchup matrix don't need a second save copy.
    const stretch=peakStretch(result);
    (g.clubMatchHistory ??= []).push({
      ...(stretch && {stretch}),
      ...(plan && {plan}),
      ...(assigned && {assignment:structuredClone(assigned)}),
      date: fixture.date, club: g.user, kind: fixture.kind, home, away, goals: [...goals], ot, so,
      shots: [...result.shots], xg: [...result.xg], pp: [...result.pp], ppo: [...result.ppo],
      events: archiveMatch(result,true).events,
      penaltyLog: penaltyLog(result.events),
      ...(pledge?.status && {mediaPledge:{...pledge}}),
      ...(result.shootout && {shootout:structuredClone(result.shootout)}),
      ...(result.entryReport && {entryReport:result.entryReport.map(r=>({...r}))}),
      ...(result.timeouts && {timeouts:result.timeouts.map(t=>({...t}))}),
    });
  }
  closeIncompleteTrials(g);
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
    if (isUserMatchday(g)||pendingCupMatch(g)) break;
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
      `Стратегия клуба утверждена: ${strategyLabels(g)[strategy].ru}`,
      `Club strategy approved: ${strategyLabels(g)[strategy].en}`,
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
  if (!g.competition && g.franchiseStrategy === "draft-lottery")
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
  const level=domesticLevel(team);
  const topCenter=team.competition?level+1:78;
  if (centers.length < 4 || centers.filter(p=>baseRating(p)>=topCenter).length < 2)
    recommendations.push({
      id: "center-depth",
      priority: "high",
      title: t("Недостаточная глубина в центре", "Not enough depth at center"),
      detail: centers.length>=4?t(
        `Для двух первых звеньев нужны два центра с базовым OVR от ${topCenter}.`,
        `Look for two centers with a base OVR of ${topCenter} or higher for the top two lines.`
      ):t(
        `Доступны ${centers.length} здоровых центров; для четырёх звеньев нужен ещё один вариант.`,
        `${centers.length} healthy centers are available; another option is needed for four lines.`,
      ),
      action: "trades",
    });
  const expiring = team.players.filter(
    (player) => player.years <= 1 && baseRating(player) >= (team.competition?level+3:78),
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
    (player) => player.ovr >= (g.competition?level:73) && player.age <= 24,
  );
  if (ready.length)
    recommendations.push({
      id: "ahl-ready",
      priority: "normal",
      title: g.competition?t(`Готовы к вызову в основу · ${ready.length}`,`Ready for the first team · ${ready.length}`):t(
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
      action: "roster",
    });
  const {gp,pp,ppo,pk,pko}=team.record;
  if(gp>=8 && g.phase==="regular"){
    const powerPlay=ppo>=15&&pp/ppo<.16;
    const penaltyKill=pko>=15&&pk/pko>.25;
    const recent=(g.clubMatchHistory??[]).filter(m=>m.date>=g.calendar!.seasonStart && (!m.club || m.club===g.user) &&
      [m.home,m.away].includes(g.user)).slice(-5);
    const scoring=recent.reduce((n,m)=>n+m.goals[m.home===g.user?0:1],0);
    const conceded=recent.reduce((n,m)=>n+m.goals[m.home===g.user?1:0],0);
    if(powerPlay || penaltyKill){
      const attack=powerPlay && (!penaltyKill || .16-pp/ppo>pk/pko-.25);
      recommendations.push({
        id:"special-teams",priority:"high",action:"tactics",
        title:attack?t("Проверьте большинство","Review the power play"):t("Проверьте меньшинство","Review the penalty kill"),
        detail:attack?t(`Реализация за сезон — ${pp} из ${ppo}. Проверьте, кто завершает атаки первой бригады.`,
          `You've scored on ${pp} of ${ppo} power plays. Check the finishers on the first unit.`):
          t(`Пропущено ${pk} шайб за ${pko} попыток соперника. Проверьте состав оборонительных бригад.`,
          `Opponents have scored ${pk} times in ${pko} power plays. Review the penalty killers.`),
      });
    }else if(recent.length===5 && (scoring<=10 || conceded>=19)){
      recommendations.push({
        id:"recent-form",priority:"normal",action:"tactics",
        title:scoring<=10?t("Не хватает голов","Scoring has dried up"):t("Слишком много пропускаем","Leaking goals"),
        detail:t(`За пять матчей забили ${scoring}, пропустили ${conceded}. `,`Last five games · ${scoring} goals for, ${conceded} against. `)+
          (scoring<=10?t("Проверьте сыгранность первых двух звеньев.","Check your top two lines for chemistry."):
            t("Проверьте нагрузку вратаря и пар защитников.","Check the workload of your goalie and defence pairs.")),
      });
    }
  }
  return recommendations.sort((a,b)=>Number(b.priority==="high")-Number(a.priority==="high")).slice(0, 4);
}
