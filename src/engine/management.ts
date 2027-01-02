import {leaveRoom} from "./playerOutlook";
import {advanceSpengler,pendingSpengler} from "./spengler";
import {reviewCalls} from "./tradeCalls";
import {balanceTriples} from "./benchWorld";
import { syncPlayerAges } from "./playerAge";
import {blockedTrade} from "./tradeProtection";
import {reviewForeignExits} from "./releaseMarket";
import {funds} from "./europePay";
import {payrollLimit} from "./europePay";
import {preservesKhlPlan,regulatedKhl} from "./khlFinance";
import {pendingIcePick} from "./icePlayoffPick";
import {fitsPlan, canBudgetDeal, nhlAI, recallFund, payrollYear, nhlPayrollFloor,fullStrengthPay, keepsPayrollFloor,readyForCall,unitOf} from "./payrollPlan";
import {callUpFromFarm,reserveMove} from "./roster";
import { defaultCalendarDate, preseasonStart } from "./seasonCalendar";
import { processWaivers, waiverAlert } from "./waivers";
import { settleLoans } from "./loans";
import {waiverWindow} from "./leagueMarket";
import {localBlock,noteMove,netBlock} from "./registration";
import {blockedRegistration} from "./leagueMarket";
import {rankTeams} from "./database";
import {clubGames} from "./worldRules";
import {resolveInternationalOffers} from "./international";
import {approachOnDeadline,checkDeadlineSale,completeTransfer,domesticQuote,solicitClubBid} from "./domesticTransfers";
import {fixedCharge} from "./cap";
import { domesticLevel, domesticRole } from "./domesticBalance";
import { leagues } from "./worldRules";
import { openingPickOwners } from "../data/annual-contracts";
import {isStrategyEvent} from "./agenda";

import { archiveMatch } from "./season";
import { penaltyLog } from "./discipline";
import {nextCap,wageFloor} from "./dealRules";
import {leagueOutlook,sellerWeight,buyerWeight} from "./leagueOutlook";
import {arrangeCover} from "./reserveCover";
import {negotiationAsk,canRenew,committedNextSeason,rosterFit,askingSalary,signContract,registerRoster,salaryTotal} from "./contracts";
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
import { prospectFirsts, tradeProtectionRating, coreReturnFits, coreTradeRating, premiumTradeRating, starReturnRating, starFirstRounds, evaluateTrade, executeTrade, payroll, tradeValue, tradeDeadlineDate, tradeWindowOpen } from "./trades";
import { processFreeAgentOffers, counterDeadline, roleLabel } from "./freeAgency";
import { ensureTrainingSchedule, treatmentDay, trainTeam } from "./training";
import { ensureSpecialTeams } from "./tactics";
import { ensureUserIceTime } from "./iceTime";
import {
  updateRebuildObjectives,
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
  // strengthRating includes a display bonus. Compare ranked NHL teams
  // with their peers, as the strategy and captain screens already do.
  if (team.competition || team.strengthRank != null) return likelyStrategy(team);
  const core = [...team.players].sort((a, b) => b.ovr - a.ovr).slice(0, 18);
  const rating =
    core.reduce((sum, player) => sum + player.ovr, 0) / core.length;
  const age = core.reduce((sum, player) => sum + player.age, 0) / core.length;
  const modeled = rating;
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
  const expiring = team.players.filter((player) => player.years === 1 && canRenew(player,g));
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
  const start = iso(dateForRound(g, 0));
  const opening = !g.calendar;
  g.calendar ??= {
    date: defaultCalendarDate(g),
    seasonStart: start,
    preseasonStart: preseasonStart(g),
    day: Math.max(0, g.round * 2),
    lastProcessedDate:
      g.round === 0
        ? addDays(preseasonStart(g),-1)
        : addDays(iso(dateForRound(g, g.round)), -1),
  };
  if (opening) syncPlayerAges(g);
  g.calendar.preseasonStart ??= preseasonStart(g);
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
  updateRebuildObjectives(g);
  ensurePotentialModel(g);
  ensureFranchiseWorld(g);
  g.draftAssets ??= initialDraftAssets(g);
  ensureUserIceTime(g);
  prepareFrontOffices(g);
  for (const team of g.teams) {
    ensureSpecialTeams(team);
    ensureTrainingSchedule(team);
  }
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
    [tradeDeadlineDate(g.year,g.competition)]: [
      "trade",
      t("Trade Deadline — финальный день", "Trade Deadline — final day"),
      t(
        "Последняя возможность усилить состав или обменять активы перед плей-офф.",
        "Last chance to strengthen the roster or move assets before the playoffs.",
      ),
    ],
  };
  if(g.competition && date===g.year+"-12-19")return;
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

export function prepareFrontOffices(g:Game) {
  if(g.staffYear!==g.year || !g.staffMarket)ensureStaff(g);
  // Some older saves carry the fallback strategy for every GM, even
  // with a valid planYear. Repair before opening night, never mid-season.
  const uniform=g.round===0 && g.teams.length>=4 && g.teams.every(t=>
    !t.record.gp && (t.id===g.user || t.aiProfile?.strategy==="wild-card-hunt"));
  for(const t of g.teams){
    const p=t.aiProfile??=createProfile(t);
    if(t.id===g.user||(!uniform && p.planYear===g.year))continue;
    if(!t.record.gp){
      // A relative preseason assessment keeps an above-average league from
      // turning every second club into a self-declared Cup favourite.
      const place=(t.strengthRank??Math.ceil(g.teams.length/2))/g.teams.length;
      const window=place+(p.patience-50)*.0008;
      p.strategy=window<=.21?"stanley-cup":window<=.5?"playoff-breakthrough":
        window<=.78?"wild-card-hunt":"draft-lottery";
    }
    if(p.planYear===g.year)continue;
    p.planYear=g.year;
    balanceTriples(t);
  }
}

export function adaptAiStrategies(g:Game,date:string) {
  const games=(g.schedule.at(-1)?.round??81)+1;
  if((g.round+1)%Math.max(3,Math.round(games/12)))return;
  const plans=leagueOutlook(g);
  for(const team of g.teams){
    if(team.id===g.user||!team.aiProfile)continue;
    const profile=team.aiProfile,previous=profile.strategy,view=plans.get(team.id)!;
    const length=g.competition?clubGames(g.competition,team):games;
    const gp=team.record.gp;
    if(gp<Math.max(5,Math.round(length*.24))||gp>=length-2)continue;
    const pace=team.record.pts/(gp*(g.competition?leagues[g.competition].points:2));
    const baseline=team.bench?.target??previous;
    const patient=profile.patience/100;
    if(view.direction==="survival")profile.strategy="wild-card-hunt";
    else if(view.direction==="sell" && (pace<.46-patient*.045||gp>length*.58))profile.strategy="draft-lottery";
    else if(view.inside&&pace>.615+patient*.025)profile.strategy="stanley-cup";
    else if(previous==="draft-lottery"&&view.inside&&pace>=.54&&gp>length*.4)profile.strategy="wild-card-hunt";
    else if(previous==="stanley-cup"&&pace<.49&&gp>length*.38)profile.strategy="playoff-breakthrough";
    else if(previous==="wild-card-hunt"&&view.inside&&pace>.57&&gp>length*.45)profile.strategy="playoff-breakthrough";
    if(previous===profile.strategy)continue;
    const target=strategyLabels(g)[profile.strategy];
    const record=team.record.w+"–"+team.record.l+"–"+team.record.otl;
    pushEvent(g,{date,category:"league",priority:"normal",teamId:team.id,publicNewsClubs:[team.id],
      title:textFor(g)(team.id+" меняет ориентир — "+target.ru,team.id+" changes course · "+target.en),
      body:textFor(g)("Результат "+record+". Задача на старте — "+strategyLabels(g)[baseline].ru+".",
        record+" so far. Opening target · "+strategyLabels(g)[baseline].en+".")});
  }
}

// The same review dates are reached by the live calendar and by advancing
// rounds directly. Distribute talks through the season and across clubs.
export function reviewContracts(g:Game,date:string,opening=false) {
  if(g.phase!=="regular")return;
  // One camp deal league-wide, even when skipping the preseason.
  if(opening && g.contractHistory?.some(h=>h.year===g.year && h.team!==g.user && h.action==="extend"))return;
  const rounds=(g.schedule.at(-1)?.round??81)+1;
  const candidates=g.teams.filter(t=>{
    if(t.id===g.user)return false;
    if(opening)return true;
    if(t.record.gp<2)return false;
    if(g.contractHistory?.some(h=>h.team===t.id && h.action==="extend" && h.date===date))return false;
    const start=numberFrom(t.id+"/"+g.year+"/"+(g.marketSeed??0));
    const count=Math.max(1,Math.min(3,Math.floor(rounds/8)));
    const phase=(start%100)/100;
    for(let i=0;i<count;i++){
      if(g.round===Math.floor(rounds*(.12+.80*(i+phase)/count)))return true;
    }
    return false;
  });
  if(!candidates.length)return;
  const outlook=leagueOutlook(g);
  const reviews=candidates.flatMap(team=>{
    const future=(g.competition&&!regulatedKhl(g)?payrollLimit(g,team):nextCap(g))-committedNextSeason(g,team);
    const plan=outlook.get(team.id)!;
    const level=domesticLevel(team);
    const covered=new Set((g.coverLog??[]).filter(s=>!s.returned&&s.team===team.id).map(s=>s.player));
    // Keep room for a legal lineup next season even with several expiring
    // starters in the same position. Borrowed players aren't ours to extend.
    const retained=team.players.filter(p=>!p.loan&&(p.extension||p.years>1||p.firstPaidSeason===g.year+1));
    const unit=(p:Skater)=>p.pos==="D"||p.pos==="G"?p.pos:"F";
    const holes={F:12,D:6,G:2};
    for(const p of retained)holes[unit(p)]--;
    const shortlist=team.players.filter(p=>p.years===1 && !p.tradeRequest && canRenew(p,g) &&
      !covered.has(p.id) && p.age<37 && (!p.holdoutUntil || p.holdoutUntil<=g.year) &&
      !(plan.direction==="sell" && p.age>=29 && p.id!==team.captainId))
      .map(p=>{
        const wage=negotiationAsk(g,team,p);
        const reserve=(["F","D","G"] as const).reduce((s,u)=>s+Math.max(0,holes[u]-Number(u===unit(p))),0)*wageFloor(g,true);
        const relative=baseRating(p)-level;
        const production=(p.stats.rated??0)>5 ? Math.max(-2,Math.min(2,((p.stats.ratingSum??0)/p.stats.rated!-6.5)*2)) : 0;
        const score=rosterFit(team,p)+relative*.6+production+(p.id===team.captainId?5:0)-
          Math.max(0,p.age-31)*1.5+(p.age<25?2:0)-(p.injury>=10?1.5:0);
        return {p,wage,score,reserve};
      }).filter(x=>(x.score>=1 || (opening && x.p.age<=26)) && x.wage<=g.rules.cap*.2+1e-8 && x.wage+x.reserve<=future+1e-8)
      .sort((a,b)=>b.score-a.score);
    const best=shortlist[0];
    return best ? [{team,...best}] : [];
  });
  const selected=opening ? reviews.sort((a,b)=>b.score-a.score).slice(0,1) : reviews;
  for(const {team,p,wage} of selected){
    const star=domesticRole(team,baseRating(p))==="star";
    const years=p.age>=33?1:p.age>=30?2:g.competition?(p.age<=23||star?3:2):star?(p.age<27?6:4):p.age<26?3:2;
    if(!canBudgetDeal(g,team,p,wage,years,p,true))continue;
    signContract(g,team.id,p.id,years,wage,false,date);
    const duration=years===1?"год":years<=4?"года":"лет";
    pushEvent(g,{date,category:"contract",priority:star?"high":"normal",publicNewsClubs:[team.id],
      title:textFor(g)(team.id+" продлил контракт с "+p.name,team.id+" extended "+p.name),
      body:textFor(g)("С сезона "+(g.year+1)+" · "+years+" "+duration+" · "+funds(wage,g)+" за сезон",
        "Starting in "+(g.year+1)+" · "+years+(years===1?" year":" years")+" · "+funds(wage,g)+" per season"),
      teamId:team.id,playerId:p.id});
  }
}

function legalSwap(
  g: Game,
  a: Team,
  b: Team,
  aPlayerId: string,
  bPlayerId: string,
  cap: number,
) {
  const pa = a.players.find((player) => player.id === aPlayerId)!;
  const pb = b.players.find((player) => player.id === bPlayerId)!;
  if(g.competition==="KHL"&&(!preservesKhlPlan(g,a,capCharge(pb)-capCharge(pa))||
    !preservesKhlPlan(g,b,capCharge(pa)-capCharge(pb))))return false;
  if(!g.competition){
    if(!keepsPayrollFloor(g,a,[pa],[pb]) || !keepsPayrollFloor(g,b,[pb],[pa]))return false;
  }
  return (
    !blockedTrade(g,pa,b.id)&&!blockedTrade(g,pb,a.id)&&
    (payroll(a.players,a.khlYear) + fixedCharge(a)) - capCharge(pa,pa.salary,a.khlYear) + capCharge(pb,pb.salary,a.khlYear) <= (g.competition?payrollLimit(g,a):cap)+1e-8 &&
    (payroll(b.players,b.khlYear) + fixedCharge(b)) - capCharge(pb,pb.salary,b.khlYear) + capCharge(pa,pa.salary,b.khlYear) <= (g.competition?payrollLimit(g,b):cap)+1e-8 &&
    fitsPlan(g,a,a.players.map(p=>p===pa?pb:p)) && fitsPlan(g,b,b.players.map(p=>p===pb?pa:p))
  );
}

type TradeTier = "star" | "top" | "rotation" | "depth";
const tierFor = (rating:number):TradeTier =>
  rating >= 86 ? "star" : rating >= 80 ? "top" : rating >= 70 ? "rotation" : "depth";

// Reconstruct the same calendar after reload. Completed trades, including user
// deals, count toward demand. Unfilled slots carry forward until closing time.
function marketSchedule(g:Game) {
  const rng = new RNG((g.marketSeed ?? g.openingRatingsSeed ?? 17) ^ Math.imul(g.year,7919));
  const deadline = tradeDeadlineDate(g.year,g.competition);
  const slots: {tier:TradeTier; date:string; hour:number}[] = [];
  const add = (tier:TradeTier,days:number) => slots.push({
    tier,date:addDays(deadline,-days),hour:days ? 0 : rng.int(10,15)
  });
  if(g.competition){
    // Smaller leagues have shallower rosters. Don't try to clear an NHL
    // backlog in the last hour, or look for 86+ skaters on every team.
    const level=domesticLevel(g.teams[0]);
    const sample=clubGames(g.competition,g.teams[0]);
    const pool=Math.max(2,Math.round(g.teams.length*Math.min(1,Math.sqrt(sample/52))));
    for(let i=0;i<pool;i++){
      const target=level+(i===0?10:i%4===0?5:i%2===0?0:-4);
      add(domesticRole(g.teams[0],target),i%4===3?0:rng.int(2,Math.min(144,Math.floor((Date.parse(deadline)-dateForRound(g,0).getTime())/86400000))));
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

// Replace unavailable starters and address genuine depth weaknesses, including
// in round-only simulations. A pending offer is settled by the agency model.
function processVacancies(g:Game,date:string){
  const interval=g.competition?Math.max(2,Math.round(clubGames(g.competition,g.teams[0])/10)):7;
  if(g.round%interval!==1||!g.freeAgents?.length)return;
  const underReview=new Set(g.freeAgentOffers?.filter(o=>o.status==="pending"||o.status==="countered").map(o=>o.playerId));
  const options=g.freeAgents.filter(p=>!underReview.has(p.id)&&!p.injury).sort((a,b)=>baseRating(b)-baseRating(a));
  type Choice={team:Team; player:Skater; wage:number; score:number; cover:boolean};
  let best:Choice|undefined;
  for(const team of g.teams){
    if(team.id===g.user||team.players.length>=26)continue;
    const space=payrollLimit(g,team)-salaryTotal(team);
    const cushion=nhlAI(g,team)?recallFund(g,team):0;
    if(space<wageFloor(g))continue;
    const rebuild=team.aiProfile?.strategy==="draft-lottery";
    for(const pos of ["G","D","C","LW","RW"] as const){
      const size=pos==="G"?2:pos==="D"?6:4;
      const group=team.players.filter(p=>p.pos===pos);
      const healthy=group.filter(p=>p.injury<=0).sort((a,b)=>baseRating(b)-baseRating(a));
      const cover=healthy.length<size && group.some(p=>p.injury>=5);
      if(!cover&&group.length>=size+1)continue;
      const last=healthy[Math.min(healthy.length,size)-1];
      const baseline=last?baseRating(last):domesticLevel(team)-4;
      const reserve=team.farm?.some(p=>p.pos===pos&&p.injury<=0&&p.contractType!=="AHL"&&baseRating(p)>=baseline&&p.salary<=space);
      if(reserve)continue;
      const player=options.find(p=>p.pos===pos && !blockedRegistration(g,team,p,[],date) &&
        baseRating(p)>=baseline+(cover?-4:2) && (!rebuild||p.age<=27||cover) && askingSalary(p,g,team.id)<=space-(cover?0:cushion));
      if(!player)continue;
      const wage=askingSalary(player,g,team.id);
      if(!cover&&!canBudgetDeal(g,team,player,wage,player.age>=32?1:2))continue;
      const score=baseRating(player)-baseline+(cover?12:0)+(rebuild?Math.max(0,26-player.age):0)-wage*.25;
      if(!best||score>best.score)best={team,player,wage,score,cover};
    }
  }
  if(!best)return;
  const {team,player,wage,cover}=best;
  signContract(g,team.id,player.id,cover||player.age>=32?1:2,wage,false,date);
  autoLines(team);
  rankTeams(g);
  pushEvent(g,{date,category:"contract",action:"contracts",priority:"normal",teamId:team.id,playerId:player.id,
    publicNewsClubs:[team.id],title:team.id+" · "+player.name+" · "+funds(wage,g),
    body:cover?textFor(g)("Клуб нашёл замену травмированному игроку.","The club signed cover for an injured player."):
      textFor(g)("Свободный агент усилил состав.","A free agent filled a gap in the lineup.")});
}

export function processRoundTrades(g: Game, date: string) {
  if (g.phase !== "regular") return;
  const deadline = tradeDeadlineDate(g.year,g.competition);
  if (date >= deadline) {
    if(g.competition)g.clubBids=[];
    // Round-only simulation can jump over the deadline between fixtures.
    if (fixtureDate(g,g.round-1)<deadline && (g.calendar?.date ?? "") < deadline)
      simulateDeadline(g,true);
    return;
  }
  if(tradeWindowOpen(g,date)){seekCapRelief(g,date);processVacancies(g,date);}
  if(g.competition){
    const abroad=reviewForeignExits(g,date);
    if(abroad)pushEvent(g,{date,category:"trade",action:"trades",priority:abroad.club===g.user?"high":"normal",
      title:textFor(g)("Переход по условию контракта","Contract exit activated"),body:abroad.message,teamId:abroad.club});
    const bid=abroad?.club===g.user?undefined:solicitClubBid(g,date);
    const paid=g.transferBook?.at(-1);
    if(bid)pushEvent(g,{date,category:"trade",action:"trades",priority:"high",
      title:paid?.releaseTriggered && paid.from===g.user && paid.date===date && !g.clubBids?.length ?
        textFor(g)("Соперник выплатил отступные","Release clause activated"):
        textFor(g)("Предложение о покупке игрока","Incoming transfer bid"),body:bid,teamId:g.user});
  }
  if (tradeWindowOpen(g,date))
    runMarket(g,date,0,new RNG(g.seed ^ Math.imul(g.round+1,0x9e3779b1) ^ g.year));
}

// A club with expiring LTIR relief must price its roster as if everyone
// returned today. Offer a late pick for taking on a short, expensive deal.
// Counterparties must have three-year room and a use for the incoming player.
export function seekCapRelief(g:Game,date:string){
  if(g.competition||g.phase!=="regular"||g.round>28||g.round%3!==1||
    !tradeWindowOpen(g,date)||date>=tradeDeadlineDate(g.year))return false;
  const moved=new Set<string>(),dealt=new Set<string>(),absorbed=new Map<string,number>();
  const rng=new RNG((g.marketSeed??g.seed) ^ Math.imul(g.round+1,74287) ^ g.year);
  for(const tx of g.transactions??[]){
    if(tx.year!==g.year||tx.historical||tx.kind!=="trade")continue;
    for(const id of tx.playerIds??[])moved.add(id);
    if(tx.capRelief){
      dealt.add(tx.capRelief.club);
      const receiver=tx.moves?.find(m=>m.from===tx.capRelief!.club)?.to;
      if(receiver)absorbed.set(receiver,(absorbed.get(receiver)??0)+1);
    }
    if(tx.capRelief&&tx.date===date)return false;
  }
  const calls=new Set((g.coverLog??[]).filter(s=>!s.returned).map(s=>s.player));
  for(const id of calls)moved.add(id);
  const eligible=(t:Team,p:Skater)=>p.age>=25&&p.years>0&&!p.injury&&!p.loan&&!p.extension&&
    !p.roleCommitment&&p.contractType!=="AHL"&&p.id!==t.captainId&&!t.alternateCaptainIds?.includes(p.id)&&
    !moved.has(p.id)&&baseRating(p)<77&&tradeProtectionRating(p)<coreTradeRating;
  const pool=g.teams.filter(t=>nhlAI(g,t)).map(t=>({t,plan:payrollYear(g,t,0,t.players.filter(p=>!calls.has(p.id)))}))
    .sort((a,b)=>a.plan.room-b.plan.room);
  for(const {t,plan} of pool){
    if(plan.room>-.75)break;
    if(dealt.has(t.id))continue;
    const picks=availablePicks(g,t,date).filter(p=>p.round>=3&&p.year<=g.year+3);
    if(!picks.length)continue;
    const offer=t.players.filter(p=>eligible(t,p)&&p.years<=3&&capCharge(p)>=1.9&&
      capCharge(p)>askingSalary(p,g,t.id)+.45);
    let best:{buyer:Team;veteran:Skater;replacement:Skater;pick:DraftAsset;score:number;gain:number}|undefined;
    for(const veteran of offer){
      for(const {t:buyer,plan:other} of pool){
        if(buyer===t||(absorbed.get(buyer.id)??0)>=2||other.room<4||blockedRegistration(g,buyer,veteran))continue;
        for(const replacement of buyer.players){
          if(!eligible(buyer,replacement)||replacement.pos!==veteran.pos||replacement.years>3)continue;
          const gain=capCharge(veteran)-capCharge(replacement);
          const drop=baseRating(veteran)-baseRating(replacement);
          if(gain<.95||drop<0||drop>6||other.room<gain+2||
             replacement.pos==="G"&&(drop>6||buyer.goalie===replacement.id||t.goalie===veteran.id)||blockedRegistration(g,t,replacement))continue;
          const burden=gain*veteran.years-drop*(veteran.pos==="G" ? .22 : .32);
          if(burden<.3||burden>7.5)continue;
          const round=burden>4.5?3:burden>2?4:burden>1.3?5:6;
          const pick=picks.filter(q=>q.round<=round+1&&q.round>=round-1&&q.round>=3)
            .sort((a,b)=>Math.abs(a.round-round)-Math.abs(b.round-round)||a.year-b.year)[0];
          if(!pick)continue;
          const score=6*Math.min(-plan.room,gain)-drop*.65-burden*.37+pick.round*.2+
            Math.min(20,other.room)*.06+Number(buyer.aiProfile?.strategy==="draft-lottery")+
            Math.min(gain,Math.max(0,nhlPayrollFloor(other.cap)-other.committed))+
            rng.next()*1.25-(absorbed.get(buyer.id)??0)*1.5;
          if(best&&score<=best.score)continue;
          if(!legalSwap(g,buyer,t,replacement.id,veteran.id,g.rules.cap))continue;
          best={buyer,veteran,replacement,pick,score,gain};
        }
      }
    }
    if(!best)continue;
    const {buyer,veteran,replacement,pick,gain}=best;
    if(completeSwap(g,date,buyer,t,replacement,veteran,[pick],undefined,
        {club:t.id,saved:Math.round(gain*1e6)/1e6}))return true;
  }
  return false;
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
function marketValue(p: Skater, nhl = false) {
  return Math.max(5, tradeValue(p, nhl) - 35 + Math.max(0,baseRating(p)-74)**2 * 0.48);
}

function findMarketDeal(g: Game, date: string, rng: RNG, tier: TradeTier) {
  const star = tier === "star";
  const moved = new Set((g.transactions ?? []).filter(t => t.year === g.year && !t.historical)
    .flatMap(t => t.playerIds ?? []));
  if(g.competition)for(const tx of g.transferBook??[])if(tx.year===g.year)moved.add(tx.playerId);
  const plans=leagueOutlook(g);
  const clubs = g.teams.filter(t => t.id !== g.user).map(team => {
    const eligible = (p:Skater) => !p.loan && !p.extension && p.injury <= 0 && !moved.has(p.id) &&
      (g.competition&&!!p.releaseClause || p.id!==team.captainId&&!team.alternateCaptainIds?.includes(p.id));
    return {team, players:team.players.filter(eligible), picks:availablePicks(g,team,date),
      farm:(team.farm ?? []).filter(p => eligible(p) && baseRating(p) < (team.competition ? domesticLevel(team)+(tier==="depth"?-2:3) : tier==="depth"?70:75))};
  });
  const straight = !star && rng.next() < 0.05;
  const targets = clubs.flatMap(club => club.players.filter(p => g.competition ? domesticRole(club.team,baseRating(p))===tier : star
    ? baseRating(p) >= 86 && p.ovr >= 86
    : tierFor(baseRating(p)) === tier).map(p => ({
      club,p, priority:rng.next()*18 - rosterFit(club.team,p) + (p.tradeRequest ? 10 : 0) + (p.years === 1 ? 4 : 0)
        + sellerWeight(plans.get(club.team.id)!,club.team,p) - Math.max(0,baseRating(p)-89)*4
    }))).sort((a,b)=>b.priority-a.priority);
  // Look for a buyer who actually needs the player before settling for
  // a swap with the first club on the list. Never send two deals between
  // the same pair down the European deadline wire on one day.
  const paired=new Set<string>();
  if(g.competition)for(const tx of g.transactions??[]){
    if(tx.year!==g.year || tx.date!==date || tx.kind!=="trade")continue;
    for(const move of tx.moves??[]){
      paired.add(move.from+"/"+move.to);
      paired.add(move.to+"/"+move.from);
    }
  }
  function shortlist(club:typeof clubs[number],pa:Skater) {
    return clubs.map(buyer => ({buyer,score:rosterFit(buyer.team,pa)+rng.next()*7
      + buyerWeight(plans.get(buyer.team.id)!,buyer.team,pa)
      - (plans.get(buyer.team.id)!.direction==="hold" && buyer.team.aiProfile?.strategy === "draft-lottery" && pa.age >= 27 ? 12 : 0)}))
      .filter(({buyer})=>buyer!==club && !blockedTrade(g,pa,buyer.team.id,date) && !paired.has(club.team.id+"/"+buyer.team.id) && !blockedRegistration(g,buyer.team,pa,[],date))
      .sort((a,b)=>b.score-a.score);
  }
  if(g.competition&&!straight){
    for(const {club,p:pa} of targets.slice(0,8)){
      const a=club.team;
      for(const {buyer} of shortlist(club,pa)){
        const b=buyer.team;
        if(b.players.length>=26)continue;
        const q=domesticQuote(g,a,b,pa,date);
        if(q.issue || q.crowded || !(q.upgrade>.25 || q.leaving || (q.buried&&q.expiry)))continue;
        const message=completeTransfer(g,a,b,pa,q.fee,date);
        pushEvent(g,{date,category:"trade",action:"trades",priority:star?"high":"normal",
          title:textFor(g)("Денежный трансфер","Cash transfer"),body:message,publicNewsClubs:[a.id,b.id]});
        return true;
      }
    }
  }
  if(waiverWindow(g,date))return false;
  for(const {club,p:pa} of targets){
    if(g.competition&&(pa.id===club.team.captainId||club.team.alternateCaptainIds?.includes(pa.id)))continue;
    for(const {buyer} of shortlist(club,pa)){
      const a=club.team,b=buyer.team;
      const returns = buyer.players.filter(p=>!p.loan&&!p.extension&&p.id!==b.captainId&&!b.alternateCaptainIds?.includes(p.id)&&p.pos === pa.pos && baseRating(p)<=85)
        .sort((x,y)=>rosterFit(a,y)-rosterFit(a,x));
      // Reject impossible packages before projecting thirty contracts over
      // multiple years. This filter must not consume any random draws.
      const current = baseRating(pa);
      const rating = g.competition ? current : tradeProtectionRating(pa);
      const premium = !g.competition && (star || rating >= premiumTradeRating);
      const needed = rating > current ? prospectFirsts(rating) : starFirstRounds(rating);
      if (premium && buyer.picks.filter(p => p.round === 1).length < needed) continue;
      for (const pb of returns) {
        const replacement = baseRating(pb);
        if (!g.competition && tradeProtectionRating(pb) >= Math.max(coreTradeRating, current + 1)) continue;
        if (premium && replacement < starReturnRating(rating)) continue;
        const gap = !g.competition && !premium ? marketValue(pa, true) - marketValue(pb, true) : 0;
        if (!g.competition && !premium && (!coreReturnFits(rating, replacement, straight ? 0 : 1) || (straight
          ? tierFor(replacement) !== tier || Math.abs(current - replacement) > 3 || Math.abs(gap) > 5
          : replacement > Math.min(78, current - 4) || gap < 11))) continue;
        if (blockedTrade(g,pb,a.id,date)||localBlock(g,a,[pa],[pb])||localBlock(g,b,[pb],[pa])||blockedRegistration(g,a,pb,[pa],date)||pa.pos !== pb.pos || !legalSwap(g,a,b,pa.id,pb.id,g.rules.cap)) continue;
        if(g.competition){
          // No draft pick currency in these leagues. Both rosters must benefit
          // from a positional swap or be receiving a suitable reserve.
          const diff=baseRating(pa)-baseRating(pb);
          const fit=rosterFit(a,pb)+rosterFit(b,pa)-rosterFit(a,pa)-rosterFit(b,pb);
          if(Math.abs(diff)<=2 && Math.abs(marketValue(pa)-marketValue(pb))<=8 &&
             (fit>0 || pa.tradeRequest || pb.tradeRequest || pa.years===1 && pb.years>1))
            return completeSwap(g,date,a,b,pa,pb,[]);
          if(diff>2&&diff<=6&&domesticRole(a,baseRating(pa))!=="star"){
            const depth=buyer.farm.find(p=>p.age<=25&&Math.abs(marketValue(pa)-marketValue(pb)-marketValue(p))<=6);
            if(depth)return completeSwap(g,date,a,b,pa,pb,[],depth);
          }
          continue;
        }
        if (premium) {
          const firsts = buyer.picks.filter(p=>p.round === 1);
          const packagePicks = [rng.pick(firsts)];
          if (needed === 2) packagePicks.push(rng.pick(firsts.filter(p=>p!==packagePicks[0])));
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
        if (straight) return completeSwap(g,date,a,b,pa,pb,[]);
        const extras = buyer.farm.length && rng.next() < 0.4
          ? [rng.pick(buyer.farm), undefined] : [undefined];
        for (const extra of extras) {
          if(extra&&(tradeProtectionRating(extra)>=coreTradeRating||blockedTrade(g,extra,a.id,date)))continue;
          const balance = gap - (extra ? marketValue(extra,true) : 0);
          if (balance < 11) continue;
          const fits = (value:number) => Math.abs(balance-value) <= Math.max(4,balance*0.12);
          const singles = buyer.picks.filter(p => fits(p.value) && coreReturnFits(rating,replacement,Number(p.round===1)));
          if (singles.length) return completeSwap(g,date,a,b,pa,pb,[rng.pick(singles)],extra);
          if (balance < 30) continue;
          const pairs = buyer.picks.flatMap((p,j) => buyer.picks.slice(j+1)
            .filter(q => fits(p.value+q.value) && coreReturnFits(rating,replacement,Number(p.round===1 || q.round===1))).map(q => [p,q]));
          if (pairs.length) return completeSwap(g,date,a,b,pa,pb,rng.pick(pairs),extra);
        }
      }
    }
  }
  return false;
}

function completeSwap(g: Game,date:string,a:Team,b:Team,pa:Skater,pb:Skater,picks:DraftAsset[],extra?:Skater,capRelief?:{club:string;saved:number}) {
  const incoming = extra ? [pb,extra] : [pb];
  if(blockedTrade(g,pa,b.id,date)||incoming.some(p=>blockedTrade(g,p,a.id,date)))return false;
  if(netBlock(g,a,[pa],incoming,date)||netBlock(g,b,incoming,[pa],date))return false;
  noteMove(g,a,[pa],incoming,date);noteMove(g,b,incoming,[pa],date);
  for (const p of [pa,...incoming]) leaveRoom(p);
  for(const p of incoming)p.currentClub=a.id;
  pa.currentClub=b.id;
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
  rankTeams(g);
  const t = textFor(g);
  const assets = [...incoming.map(p=>p.name),...picks.map(pickLabel)].join(", ");
  const message = `${a.id} → ${b.id}: ${pa.name}; ${b.id} → ${a.id}: ${assets}`;
  const moves = [{id:pa.id,from:a.id,to:b.id,ovr:baseRating(pa)},
    ...incoming.map(p=>({id:p.id,from:b.id,to:a.id,ovr:baseRating(p)}))];
  (g.transactions ??= []).push({year:g.year,round:g.round,date,kind:"trade",moves,...(capRelief ? {capRelief} : {}),
    playerIds:moves.map(p=>p.id),pickIds:picks.map(p=>p.id),message});
  pushEvent(g, {
    date,
    category: "trade",
    priority: (g.competition?domesticRole(a,Math.max(pa.ovr,pb.ovr))==="star":Math.max(pa.ovr, pb.ovr) >= 84) ? "high" : "normal",
    publicNewsClubs:[a.id,b.id],
    title: t(`Сделка между ${a.id} и ${b.id}`, `Trade between ${a.id} and ${b.id}`),
    body: capRelief ? message+" · "+capRelief.club+" "+t("освобождает под потолком","frees up")+" $"+capRelief.saved.toFixed(2)+"M" : `${message}. ${t(
      "Оба клуба сохранили допустимую зарплатную ведомость.",
      "Both clubs remain cap compliant.",
    )}`,
  });
  return true;
}


// A club with space can buy a useful veteran from a cap-strapped team.
// Both sides keep a full lineup. Existing salaries, expiry dates and
// restrictions travel with the contracts; draft compensation is real.
export function balanceOpeningPayroll(g:Game) {
  if(g.competition || g.phase!=="regular" || g.round!==0)return;
  const floor=nhlPayrollFloor(g.rules.cap);
  const teams=g.teams.filter(t=>nhlAI(g,t));
  const buyers=teams.filter(t=>fullStrengthPay(t)<floor-1e-6)
    .sort((a,b)=>fullStrengthPay(a)-fullStrengthPay(b));
  if(!buyers.length)return;
  const date=g.calendar?.date??preseasonStart(g);
  const moved=new Set((g.transactions??[]).filter(t=>t.year===g.year && t.date===date)
    .flatMap(t=>t.playerIds??[]));
  const available=(t:Team,p:Skater)=>!moved.has(p.id) && !p.injury && !p.loan && !p.roleCommitment &&
    !p.extension && !p.tradeRequest && p.years>=1 && p.years<=3 && p.firstPaidSeason!==g.year &&
    p.id!==t.captainId && !t.alternateCaptainIds?.includes(p.id) &&
    p.contractType!=="AHL" && p.contractType!=="ELC" && p.pos!=="G" &&
    baseRating(p)<80 && p.age>=24 && p.age<=36 && (p.age>=27 || p.potential<79);
  for(const buyer of buyers){
    for(let n=0;n<3;n++){
      const need=floor-fullStrengthPay(buyer);
      if(need<=1e-6)break;
      const outgoing=buyer.players.filter(p=>available(buyer,p)&&baseRating(p)<76);
      const picks=availablePicks(g,buyer,date).filter(p=>p.round>=3 && p.year<=g.year+2);
      if(!outgoing.length || !picks.length)break;
      let best:{seller:Team;veteran:Skater;out:Skater;pick:DraftAsset;score:number}|undefined;
      for(const seller of teams){
        if(seller===buyer)continue;
        const committed=fullStrengthPay(seller);
        const room=g.rules.cap-committed;
        if(room>g.rules.cap*.12 || committed<=floor)continue;
        for(const veteran of seller.players){
          if(!available(seller,veteran)||veteran.age<26||baseRating(veteran)<68)continue;
          if(seller.players.filter(p=>baseRating(p)>baseRating(veteran)).length<4)continue;
          for(const out of outgoing){
            if(out.pos!==veteran.pos)continue;
            const upgrade=baseRating(veteran)-baseRating(out);
            const cost=capCharge(veteran)-capCharge(out);
            if(upgrade<1 || upgrade>7 || cost<.35 || cost>Math.min(6,1.3+upgrade*.85) ||
              committed-cost<floor || cost<upgrade*.20 || cost>need+2)continue;
            const round=upgrade>=6?3:upgrade>=4?4:upgrade>=2?5:6;
            const pick=picks.filter(p=>p.round>=round && p.round<=round+1)
              .sort((a,b)=>a.round-b.round||a.year-b.year)[0];
            if(!pick)continue;
            const score=3*Math.min(need,cost)-Math.abs(need-cost)+upgrade*.45-room*.2-
              Math.max(0,veteran.age-32)*.45-.25*(veteran.years-1);
            if(best&&score<=best.score)continue;
            if(blockedRegistration(g,buyer,veteran)||blockedRegistration(g,seller,out)||
              !legalSwap(g,seller,buyer,veteran.id,out.id,g.rules.cap))continue;
            best={seller,veteran,out,pick,score};
          }
        }
      }
      if(!best)break;
      const {seller,veteran,out,pick}=best;
      if(!completeSwap(g,date,seller,buyer,veteran,out,[pick]))break;
      moved.add(veteran.id);moved.add(out.id);
    }
    // When no viable trade closes the gap, carry a competitive seventh or
    // eighth defender / extra forward on his existing contract. Leave cover
    // in the minors and never burn a prospect's year just to spend money.
    const gap=floor-fullStrengthPay(buyer);
    if(gap<=1e-6 || buyer.players.length>=23 || !buyer.farm?.length)continue;
    const ready=buyer.farm.filter(p=>readyForCall(g,p));
    const options=ready.filter(p=>{
      if(p.pos==="G" || p.age<23 || p.contractType!=="NHL" || p.tradeRequest ||
        moved.has(p.id) || capCharge(p)<gap-1e-6 || baseRating(p)<65)return false;
      const u=unitOf(p);
      const group=buyer.players.filter(q=>unitOf(q)===u);
      if(group.length>=(u==="D"?8:14) || !ready.some(q=>q!==p && unitOf(q)===u))return false;
      if(baseRating(p)<Math.min(...group.map(q=>baseRating(q)))-3)return false;
      const projected={...buyer,farm:buyer.farm!.filter(q=>q!==p)};
      return !reserveMove(g,buyer,undefined,p).issue && fitsPlan(g,projected,[...buyer.players,p]);
    }).sort((a,b)=>baseRating(b)-baseRating(a)||capCharge(a)-capCharge(b)||a.id.localeCompare(b.id));
    if(options.length)callUpFromFarm(g,options[0].id,buyer);
  }
}

function solicitDeadlineOffer(g: Game, rng: RNG, hour: number, allowCore: boolean) {
  const state = g.deadlineMarket!;
  const user = g.teams.find(team => team.id === g.user)!;
  const partners = g.teams.filter(t => t !== user && !state.offers.some(o => o.team === t.id));
  const plans = leagueOutlook(g);
  const start = rng.int(0, partners.length - 1);
  for (let i = 0; i < partners.length; i++) {
    const partner = partners[(start + i) % partners.length];
    if(g.competition){
      if(approachOnDeadline(g,partner,hour,p=>deadlineEligible(g,user,p,allowCore)))return;
      continue;
    }
    const group = rng.next() < 0.75 ? "players" : "farm";
    const targets = (user[group] ?? []).filter(p => deadlineEligible(g,user,p,allowCore) && !blockedTrade(g,p,partner.id) && !state.offers.some(o => o.give === p.id));
    if (!targets.length) continue;
    const give = targets.map(p=>({p,score:rosterFit(partner,p)+buyerWeight(plans.get(partner.id)!,partner,p)+rng.next()*8}))
      .sort((a,b)=>b.score-a.score)[0].p;
    const returns = (partner[group] ?? []).filter(p => p.pos === give.pos && !blockedTrade(g,p,user.id) && deadlineEligible(g,partner,p,allowCore))
      .sort((a,b) => Math.abs(tradeValue(a)-tradeValue(give)) - Math.abs(tradeValue(b)-tradeValue(give)));
    const picks = availablePicks(g,partner,g.calendar!.date).sort((a,b)=>b.value-a.value);
    for (const take of returns) {
      if (baseRating(take) >= baseRating(give)) continue;
      for (const pick of picks) {
        const price = tradeProtectionRating(give);
        if (price>=coreTradeRating && (group !== "players" ||
          !coreReturnFits(price,baseRating(take),Number(pick.round===1)))) continue;
        if (price>=premiumTradeRating && (group !== "players" ||
          baseRating(take)<starReturnRating(price) || pick.round!==1)) continue;
        if (tradeValue(take)+pick.value > tradeValue(give)*1.15) continue;
        const bundle = [pick];
        if (price>=90 || (price>baseRating(give) && prospectFirsts(price)===2)) {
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
  if (g.calendar?.date !== tradeDeadlineDate(g.year,g.competition) || state?.year !== g.year || state.hour >= 15) return;
  const offer = state.offers.find(o => o.hour === hour && o.status === "pending");
  if (!offer) return;
  if (!accept) { offer.status = "declined"; return; }
  if (offer.fee !== undefined) {
    const sale=checkDeadlineSale(g,offer);
    if(!sale){ offer.status="expired";return; }
    completeTransfer(g,sale.from,sale.to,sale.p,sale.fee);
    offer.status="accepted";
    return;
  }
  if (!offer.take || !evaluateTrade(g,offer.team,[offer.give],[offer.take],{takePicks:offer.takePicks}).accepted) { offer.status = "expired"; return; }
  executeTrade(g,offer.team,[offer.give],[offer.take],{takePicks:offer.takePicks});
  offer.status = "accepted";
}

export function advanceDeadline(g: Game, finish = false) {
  const date = tradeDeadlineDate(g.year,g.competition);
  if (g.phase !== "regular" || g.calendar?.date !== date) return;
  simulateDeadline(g,finish);
}

function simulateDeadline(g:Game,finish:boolean) {
  const date = tradeDeadlineDate(g.year,g.competition);
  if (g.deadlineMarket?.year !== g.year) g.deadlineMarket = {year:g.year, hour:9, offers:[]};
  const state = g.deadlineMarket;
  const end = finish ? 15 : Math.min(15,state.hour + 1);
  while (state.hour < end) {
    const hour = state.hour + 1;
    const rng = new RNG(g.seed ^ Math.imul(g.year, 2654435761) ^ Math.imul(hour, 2246822519));
    const allowCore = rng.next() < 0.035;
    runMarket(g,date,hour,rng);
    if (g.calendar?.date === date && hour < 15 && (hour % 2 === 0 || !state.offers.length)) solicitDeadlineOffer(g,rng,hour,allowCore);
    if(hour===15&&g.competition){
      resolveInternationalOffers(g,date,true);
      settleAgentMail(g,date);
      g.clubBids=[];
    }
    state.hour = hour;
    for (const offer of state.offers) {
      if (offer.status !== "pending") continue;
      if (hour === 15 || (offer.fee !== undefined ? !checkDeadlineSale(g,offer) :
          !offer.take || !evaluateTrade(g,offer.team,[offer.give],[offer.take],{takePicks:offer.takePicks}).accepted))
        offer.status = "expired";
    }
  }
}

function settleAgentMail(g:Game,date:string) {
  const tr=textFor(g);
  for(const o of processFreeAgentOffers(g)){
    const p=g.teams.flatMap(t=>t.players).find(p=>p.id===o.playerId)??g.freeAgents?.find(p=>p.id===o.playerId);
    const counter=o.status==="countered";
    const until=counterDeadline(g,o);
    const role=p&&o.counterRole?roleLabel(g,p,o.counterRole):o.counterRole;
    const body=counter
      ? tr("Агент просит "+funds(o.counterSalary??o.salary,g)+" за сезон на "+o.counterYears+" г. Роль — "+role+". Ответ до "+until+".",
           "Agent asks for "+funds(o.counterSalary??o.salary,g)+" per year for "+o.counterYears+" years. Role — "+role+". Reply by "+until+".")
      : o.status==="accepted"?tr("Контракт зарегистрирован. Выполнение обещанной роли проверим за 10 матчей.","Deal registered. The player will review his role after 10 games.")
      : o.status==="signed-elsewhere"?tr("Игрок подписал контракт с другим клубом.","Player signed elsewhere.")+" "+(o.competingTeamId??"")
      : o.status==="expired"?tr("Срок предложения истёк.","The offer has expired.")
      : tr("Агент отклонил предложение.","The agent declined the proposal.");
    const status=counter?tr("Встречное предложение","Counteroffer"):o.status==="accepted"?tr("Подписан","Signed"):o.status==="expired"?tr("Истекло","Expired"):tr("Переговоры завершены","Talks closed");
    pushEvent(g,{date,category:"contract",priority:counter||o.status==="signed-elsewhere"?"high":"normal",
      title:tr("Свободные агенты · ","Free agency: ")+(p?.name??o.playerId)+" — "+status,
      body,action:"contracts",teamId:o.teamId,playerId:o.playerId,requiresResponse:counter,responseDue:counter?until:undefined});
  }
}

function processCurrentDay(g: Game, completed?: import("./types").Result) {
  const date = g.calendar!.date;
  if (date !== tradeDeadlineDate(g.year,g.competition)) processDeadlines(g, date);
  if(g.phase==="regular")advanceSpengler(g,date);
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
  settleAgentMail(g,date);
  if (g.calendar!.day % 7 === 0) applyWeeklyMood(g);
  if (!hasGames && g.calendar!.day===11 && !g.round) reviewContracts(g,date,true);
  if (!hasGames && g.coverLog?.some(s=>!s.returned)) arrangeCover(g,date);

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
  if (g.calendar!.date === tradeDeadlineDate(g.year,g.competition)) advanceDeadline(g,true);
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
    const plan=review && (review.points || review.counter || review.cuts || review.turnovers) ? structuredClone(review) : undefined;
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
  if(g.phase==="regular")advanceSpengler(g,g.calendar!.date,true);
  g.calendar!.day++;
  syncPlayerAges(g);
  reviewCalls(g);
  // Update the roster as the calendar turns, even on a rest day or before a match.
  settleLoans(g, false, g.calendar!.date);
  processWaivers(g,g.calendar!.date);
  if (g.phase === "regular" && g.calendar!.date === tradeDeadlineDate(g.year,g.competition)) processDeadlines(g, g.calendar!.date);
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
    if(pendingSpengler(g))break;
    if (mode === "next-game" && isUserMatchday(g)) break;
    advanceDay(g);
    days++;
    if(pendingIcePick(g))break;
    if(waiverAlert(g))break;
    if (g.calendar!.date === tradeDeadlineDate(g.year,g.competition)) break;
    if (newImportantEvents(g, existing).length) break;
    if (isUserMatchday(g)||pendingCupMatch(g)||pendingSpengler(g)) break;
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
  if(event.bid?.status==="open")event.bid.status="declined";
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
  const salary = (payroll(team.players,team.khlYear) + fixedCharge(team));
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
    (player) => player.years === 1 && canRenew(player,g) && baseRating(player) >= (team.competition?level+3:78),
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
  if (payrollLimit(g,team) - salary < (g.competition?payrollLimit(g,team)*.045:3))
    recommendations.push({
      id: "cap-risk",
      priority: "high",
      title: t("Опасно мало места под потолком", "Dangerously low cap space"),
      detail: t(
        `Свободно ${funds(payrollLimit(g,team)-salary,g)}. Любое усиление потребует расчистить ведомость.`,
        `${funds(payrollLimit(g,team)-salary,g)} available. Any addition will require clearing payroll.`,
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
