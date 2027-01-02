import { reviewPlayingStyle } from "./playingStyle";
import {rememberUsage} from "./playerOutlook";
import {finishNhlAssignments} from "./worldDatabase";
import {developmentAge} from "./expandedRules";
import {advanceSpengler} from "./spengler";
import {reviewCalls} from "./tradeCalls";
import {benchResult,balanceTriples} from "./benchWorld";
import { syncPlayerAges } from "./playerAge";
import {archiveFinal} from "./honours";
import { dateForRound, preseasonStart } from "./seasonCalendar";
export { dateForRound } from "./seasonCalendar";
import {nextCap,entrySlides} from "./dealRules";
import {reviewSigning} from "./freeAgency";
import {settleLoans,loanDay} from "./loans";
import {processWaivers,proRecord,affiliateRound} from "./waivers";
import {finishSummer} from "./offerSheets";
import {europeanDraft,youthRound,ensureSchools} from "./academy";
import {recordLicences} from "./registration";
import {recordLeagueGame,orderTeams} from "./tableOrder";
import {sampleAccounts,closeAccounts} from "./licenceFinance";
import {recordGate,nextBudget} from "./clubOperations";
import {moveDivisions,preparePromotion} from "./promotion";
import {advanceEurope,europeSeason,settleCupWork} from "./europe";
import {sampleKhl,settleKhl} from "./khlFinance";
import { firstHome, legContext, leagueCalendar, leagueFirstRound, leagueNextRound, leagues, registerSeriesResult, trophy } from "./worldRules";
import { openingPickOwners } from "../data/annual-contracts";
import {arrangeCover} from "./reserveCover";
import { adaptAiStrategies, prepareFrontOffices, processRoundTrades, pushEvent, reviewContracts, balanceOpeningPayroll } from "./management";
import { registerRoster, salaryTotal } from "./contracts";
import { autoLines, advanceOpeningAgeing, rankTeams } from "./database";
import { tx } from "./text";
import { RNG } from "./random";
import { calibrateLeague, overall } from "./ratings";
import { baseOverall } from "./potential";
import { expireContracts } from "./contracts";
import { belowScoringRole, reconcileFinishedSeason } from "./seasonReview";
import { setPlayerOverall } from "./ratings";
import { ageWorld } from "./lifecycle";
import { trainTeam } from "./training";
import {
  autoCompleteDraft,
  prepareLottery,
  prepareNextDraft,
  progressScouting,
} from "./draft";
import { simulateMatch } from "./match";
import { withRotation } from "./creaseRotation";
import { finishInternationalSeason } from "./tournaments";
import { resolveInternationalOffers } from "./international";
import { refreshInternationalMarket } from "./database";
import { reviewSeasonStrategy } from "./strategy";
import { applyWorldMatchReaction } from "./franchiseWorld";
import { decideConnSmythe, decideRegularSeasonAwards } from "./awards";
import {
  emptyRecord,
  emptyStats,
  type Team,
  type Fixture,
  type Game,
  type Result,
  type Series,
} from "./types";
export function makeSchedule(teams: Team[], year = 2026): Fixture[] {
  if(teams[0]?.competition)return leagueCalendar(teams[0].competition,teams,year);
  type Pair = { home: string; away: string };
  const roundRobin = (ids: string[]) => {
    let ring = [...ids];
    const rounds: Pair[][] = [];
    for (let n = 0; n < ids.length - 1; n++) {
      rounds.push(
        Array.from({ length: ids.length / 2 }, (_, i) => ({
          home: ring[n % 2 ? ids.length - 1 - i : i],
          away: ring[n % 2 ? i : ids.length - 1 - i],
        })),
      );
      ring = [ring[0], ring.at(-1)!, ...ring.slice(1, -1)];
    }
    return rounds;
  };
  const reverse = (round: Pair[]) =>
    round.map(({ home, away }) => ({ home: away, away: home }));
  const all = roundRobin(teams.map((t) => t.id));
  const divisions = [...new Set(teams.map((t) => t.division))].map((d) =>
    teams.filter((t) => t.division === d),
  );
  const local = divisions.map((d) => roundRobin(d.map((t) => t.id)));
  const extra: Pair[][] = Array.from({ length: 7 }, (_, i) =>
    local.flatMap((d) => d[i]),
  );
  const conference: Pair[][] = Array.from({ length: 8 }, (_, k) =>
    ["East", "West"].flatMap((c) => {
      const [left, right] = divisions.filter((d) => d[0].conference === c);
      return left.map((t, i) => {
        const rival = right[(i + k) % 8];
        return (k + year) % 2
          ? { home: t.id, away: rival.id }
          : { home: rival.id, away: t.id };
      });
    }),
  );
  const half = [...all, ...extra];
  const rounds = [
    ...half,
    ...conference.slice(0, 4),
    ...half.map(reverse),
    ...conference.slice(4),
  ];
  return rounds.flatMap((games, round) =>
    games.map((g, i) => ({ ...g, id: round + "-" + i, round })),
  );
}
export function archiveMatch(res: Result, own: boolean, date?: string): Result {
  const events = res.events
    .filter((e) => e.type === "goal" || e.type === "shootout")
    .map((e) => ({
      time: e.time,
      type: e.type,
      team: e.team,
      player: e.player,
      playerId: e.playerId,
      assists: e.assists,
      ...(e.emptyNet && {emptyNet:true}),
      text: e.text,
      x: e.x,
      y: e.y,
      score: [...e.score],
    }));
  return {
    ...res,
    date: res.date ?? date,
    events,
    startingUnits: own ? res.startingUnits : undefined,
    iceMinutes: own ? res.iceMinutes : undefined,
    ratings: own ? res.ratings : undefined,
    ratedHomeIds: own ? res.ratedHomeIds : undefined,
  };
}
export function standings(teams:Team[]){return orderTeams(teams)}
import { rememberOpponent } from "./coaching";
function recordResult(g: Game, res: Result) {
  [res.home, res.away].forEach((id, i) => {
    const club = g.teams.find((t) => t.id === id)!;
    rememberOpponent(club, res);
    const s = club.record;
    const points=g.competition ? leagues[g.competition].points : 2;
    const won=recordLeagueGame(club,res,i,points);
    s.pp += res.pp[i];
    s.ppo += res.ppo[i];
    s.pk += res.pp[1 - i];
    s.pko += res.ppo[1 - i];
    s.form = [...s.form, won ? "W" : res.ot ? "OT" : "L"].slice(-5);
  });
  applyWorldMatchReaction(g, res);
}
export function seedConference(teams: Team[]): Series[] {
  const divisions = [...new Set(teams.map((t) => t.division))];
  const top = divisions.map((d) =>
    standings(teams.filter((t) => t.division === d)).slice(0, 3),
  );
  const ids = top.flat().map((t) => t.id);
  const wc = standings(teams.filter((t) => !ids.includes(t.id))).slice(0, 2);
  const betterWinner = standings([top[0][0], top[1][0]])[0];
  const order = betterWinner === top[0][0] ? [0, 1] : [1, 0];
  return order
    .flatMap((d, i) => [
      [top[d][0], wc[1 - i]],
      [top[d][1], top[d][2]],
    ])
    .map(([a, b]) => ({ a: a.id, b: b.id, wins: [0, 0], games: [] }));
}
// Standalone season simulations may not advance the daily calendar.
// Continue from the most recent game instead of logging every start on one date.
function playoffDate(g:Game){
  let last=dateForRound(g,g.schedule.at(-1)!.round).toISOString().slice(0,10);
  for(const round of g.bracket)for(const series of round){
    const played=series.games.at(-1)?.date;
    if(played && played>last)last=played;
  }
  if(g.calendar && g.calendar.date>last)return g.calendar.date;
  const next=new Date(last+"T00:00Z");
  next.setUTCDate(next.getUTCDate()+2);
  return next.toISOString().slice(0,10);
}
export function advance(
  g: Game,
  completed?: Result,
  onMatch?: (result: Result) => void,
) {
  if (g.phase === "offseason") return;
  const date=g.phase==="regular" ? dateForRound(g).toISOString().slice(0,10) : playoffDate(g);
  if (date !== g.calendar?.date) syncPlayerAges(g, date);
  // A direct round simulation may jump over the loan's return date.
  settleLoans(g, false, date);
  processWaivers(g,date);
  prepareFrontOffices(g);
  const previousResult = g.last;
  const r = new RNG(g.seed);
  for(const t of g.teams)trainTeam(t,g.phase === "playoffs" ? g.year : undefined,t.id===g.user?g.operations?.levels.medical:0);
  arrangeCover(g,date);
  g.teams.forEach((t) => {
    if (salaryTotal(t) > g.rules.cap) {
      registerRoster(t, g.rules.cap);
      autoLines(t);
    }
  });
  affiliateRound(g);
  const seniorGuests=new Set<string>();
  const play = (home: string, away: string, po: boolean, series?:Series) => {
    const homeTeam = g.teams.find(t => t.id === home)!;
    const awayTeam = g.teams.find(t => t.id === away)!;
    const fixture={home,away,kind:po?"playoffs":"regular",date};
    const homeSheet=withRotation(g,homeTeam,fixture),awaySheet=withRotation(g,awayTeam,fixture);
    const result = completed?.home === home && completed.away === away
      ? completed
      : simulateMatch(
          homeSheet,awaySheet,
          r,
          po,
          date,
          series && legContext(g,series,home),
        );
    result.date=date;
    if(result!==completed){
      recordLicences(homeTeam,g.year,homeSheet.players);recordLicences(awayTeam,g.year,awaySheet.players);
    }
    // The full result is available for both the live and fast paths here.
    // Previously a backup listed but never used earned a full game of credit.
    if(g.competition)for(const club of [homeTeam,awayTeam]){
      for(const j of club.school?.players??[]){
        const m=result.iceMinutes?.[j.id]??0;
        if(m<=0)continue;
        j.seniorAppearances=(j.seniorAppearances??0)+1;
        j.seniorGames=Math.max(j.seniorGames??0,j.seniorAppearances);
        j.seniorSeconds=(j.seniorSeconds??0)+Math.round(m*60);
        seniorGuests.add(j.id);
      }
    }
    if(!po){reviewSigning(g,homeTeam,homeSheet); reviewSigning(g,awayTeam,awaySheet);}
    sampleAccounts(g,homeTeam,homeSheet.players,result.iceMinutes,away,true,po);
    sampleAccounts(g,awayTeam,awaySheet.players,result.iceMinutes,home,false,po);
    recordGate(g,home,away,date,po);
    if(g.netBookings && (home===g.user || away===g.user))
      g.netBookings=g.netBookings.filter(b=>b.club===g.user && b.date>date);
    if(!g.competition) for (const team of [homeSheet, awaySheet])
      for (const player of team.players)
        if (result.ratings?.[player.id] !== undefined) player.nhlDebutYear ??= g.year;
    return result;
  };
  if (g.phase === "regular") {
    if(g.competition){advanceEurope(g,g.round);settleCupWork(g,date);advanceSpengler(g,date)}
    for (const f of g.schedule.filter((f) => f.round === g.round)) {
      const res = play(f.home, f.away, false);
      onMatch?.(res);
      recordResult(g, res);
      for(const club of [f.home,f.away])rememberUsage(g,g.teams.find(t=>t.id===club)!,res,date);
      for(const id of [f.home,f.away]){
        const team=g.teams.find(t=>t.id===id)!;
        if(g.competition==="KHL")sampleKhl(g,team,date,res.iceMinutes??res.ratings);
        const change=benchResult(g,team,res,date);
        if(change)pushEvent(g,{date,category:"league",priority:"normal",teamId:id,publicNewsClubs:[id],
          title:tx(g,id+" меняет главного тренера",id+" appoints a new head coach"),
          body:tx(g,change.out+" покидает клуб. Команду возглавил "+change.hire+". Побед в последних "+change.games+" матчах — "+change.wins+".",
            change.hire+" replaces "+change.out+" after "+change.wins+" wins in "+change.games+" games.")});
      }
      const own = [f.home, f.away].includes(g.user);
      if (own) g.last = res;
      f.result = archiveMatch(
        res,
        own,
        dateForRound(g, f.round).toISOString().slice(0, 10),
      );
    }
    arrangeCover(g,date);
    adaptAiStrategies(g,date);
    reviewContracts(g,date,g.round===0);
    processRoundTrades(g,date);
    reviewCalls(g,date);
    youthRound(g,seniorGuests);loanDay(g,date);
    g.round++;settleLoans(g, false, date);
    if(g.competition==="HUN2"&&g.round===14&&!g.teams[0].legacyDraw){
      for(const [side,conference] of ["East","West"].entries()){
        const table=standings(g.teams.filter(t=>t.conference===conference));
        table.forEach((t,i)=>{t.split={seed:2*i+1+side,points:3-(i<3?i:i-3)}});
      }
      g.schedule.push(...leagueCalendar("HUN2",g.teams,g.year).filter(f=>f.round>=14));
      g.news.unshift(tx(g,"Верхняя шестёрка вышла в плей-офф. Восемь команд нижней группы разыграют ещё два места.","The top six have qualified. The lower pool plays for the last two quarterfinal spots."));
    }
    if(g.competition==="ROU"&&g.round===14){
      standings(g.teams).forEach((t,i)=>{t.split={seed:i+1,points:3-i%4}});
      g.schedule.push(...leagueCalendar("ROU",g.teams,g.year).filter(f=>f.round>=14));
      g.news.unshift(tx(g,"В Румынии определены две группы. Первые две команды верхней группы выйдут в полуфинал.","Romania splits into two pools. The top two in the upper pool advance to the semifinals."));
    }
    for(const t of g.teams)if(t.id!==g.user)balanceTriples(t);
    advanceOpeningAgeing(g);
    resolveInternationalOffers(g,dateForRound(g,g.round-1).toISOString().slice(0,10));
    if(!g.competition)progressScouting(g);
    else if(g.round%5===0)g.internationalScouting=Math.min(20,(g.internationalScouting??12)+4);
    if (g.round === g.schedule.at(-1)!.round + 1) {
      processWaivers(g,date,true);
      g.phase = "playoffs";
      if(g.competition==="KHL")for(const team of g.teams)settleKhl(g,team);
      g.bracket = g.competition ? [leagueFirstRound(g.competition,standings(g.teams))] : [
        [
          ...seedConference(g.teams.filter((t) => t.conference === "East")),
          ...seedConference(g.teams.filter((t) => t.conference === "West")),
        ],
      ];
      g.news.unshift(
        tx(
          g,
          "Регулярный сезон завершён. Начинается плей-офф.",
          "The regular season is over. The playoffs begin.",
        ),
      );
      decideRegularSeasonAwards(g);
      g.teams.forEach((t) =>
        [...t.players,...(t.farm??[]).filter(p=>p.stats.gp>0)].forEach((p) => {
          if (belowScoringRole(p,p.stats,t) && !g.awards?.some(a => a.year === g.year && a.playerId === p.id)) {
            const opening = p.seasonOpeningOverall ?? baseOverall(p);
            if (baseOverall(p) > opening)
              setPlayerOverall(p, opening + (p.formAdjustment ?? 0));
          }
          p.history.push({ year: g.year, ovr: baseOverall(p), stats: { ...p.stats } });
          reviewPlayingStyle(p);
          p.stats = emptyStats();
        }),
      );
    }
  } else {
    const series = g.bracket[g.playoffRound];
    for (const s of series.filter((s) => !s.winner)) {
      const home = firstHome(g,s) ? s.a : s.b,
        away = home === s.a ? s.b : s.a;
      const res = play(home, away, true,s);
      for(const id of [home,away])benchResult(g,g.teams.find(t=>t.id===id)!,res,date,true);
      const winner = res.goals[0] > res.goals[1] ? home : away;
      if(res.goals[0]!==res.goals[1])s.wins[winner === s.a ? 0 : 1]++;
      const own = [s.a, s.b].includes(g.user);
      onMatch?.(res);
      s.games.push(archiveMatch(res, own, date));
      applyWorldMatchReaction(g,res);
      if (own) g.last = res;
      registerSeriesResult(g,s,winner,()=>r.next());
    }
    arrangeCover(g,date);
    if (series.every((s) => s.winner)) {
      const next = g.competition ? leagueNextRound(g.competition,standings(g.teams),g.bracket) : undefined;
      if(next){
        g.bracket.push(next);
        g.playoffRound++;
      } else if (series.length === 1) {
        g.phase = "offseason";
        g.history.push(archiveFinal(g,series[0]));
        reviewSeasonStrategy(g);
        g.news.unshift(
          tx(
            g,
            g.competition ? `${trophy(g.competition,true)} · ${g.year+1} — ${series[0].winner}` : `${series[0].winner} — обладатель Кубка Стэнли ${g.year + 1}.`,
            `${series[0].winner} win the ${g.year + 1} ${trophy(g.competition,false)}.`,
          ),
        );
        decideConnSmythe(
          g,
          series[0].winner!,
          series[0].winner === series[0].a ? series[0].b : series[0].a,
        );
        reconcileFinishedSeason(g);
        arrangeCover(g,date,true);
        settleLoans(g,true);europeanDraft(g);
        preparePromotion(g);
        if (!g.competition) {
        prepareLottery(g, r);
        pushEvent(g,{
          date:g.calendar?.date ?? `${g.year+1}-06-20`, category:"scouting", priority:"high", action:"draft",
          title:tx(g,"Драфт-лотерея готова к жеребьёвке","Draft lottery ready"),
          body:tx(g,"Откройте конверты жеребьёвки перед первым раундом драфта.","Reveal the draw results before the first round of the draft."),
        });
        }
      } else {
        const winners = series.map((s) => s.winner!);
        const rank = standings(g.teams).map((t) => t.id);
        g.bracket.push(
          Array.from({ length: winners.length / 2 }, (_, i) => {
            const [a, b] = winners
              .slice(2 * i, 2 * i + 2)
              .sort((x, y) => rank.indexOf(x) - rank.indexOf(y));
            return {
              a,
              b,
              wins: [0, 0],
              games: [],
            };
          }),
        );
        g.playoffRound++;
      }
    }
  }
  g.seed = r.seed;
  if (g.last && g.last !== previousResult) {
    const m = g.last;
    g.news.unshift(
      `${m.away} ${m.goals[1]} : ${m.goals[0]} ${m.home}${m.so ? " SO" : m.ot ? " OT" : ""}`,
    );
    g.news = g.news.slice(0, 80);
  }
}
export function nextSeason(g: Game) {
  if (g.managerEmployment?.status === "fired") throw Error(tx(g, "Руководство завершило ваш контракт", "The board has ended your contract"));
  const draft = structuredClone(g);
  rollover(draft);
  Object.assign(g, draft);
}
function rollover(g: Game) {
  if (g.phase !== "offseason") throw Error("Finish playoffs first");
  finishInternationalSeason(g);
  const r = new RNG(g.seed);
  if(!g.competition){
    processWaivers(g,(g.year+1)+"-06-30",true);
    g.buyoutDate=undefined;
    autoCompleteDraft(g);
    finishSummer(g);
    for(const t of g.teams)for(const p of [...t.players,...t.farm??[]]){
      p.firstProYear??=proRecord(g,p).first;
      delete p.clearance;
    }
  }
  settleLoans(g,true);europeanDraft(g);
  closeAccounts(g);
  // Return opening loans before background leagues process renewals and
  // expiry. Otherwise the host may renew a borrowed player's agreement.
  if(g.competition){
    preparePromotion(g);
    finishNhlAssignments(g,g.year+1);
  }
  const promotedOrder=moveDivisions(g);
  ensureSchools(g);
  const slides=entrySlides(g);
  g.rules.cap=nextCap(g);
  g.year++;
  for(const t of g.teams){
    delete t.khlSeason;
    if(g.competition==="KHL")t.khlYear=g.year;
  }
  g.clubBids=undefined;
  g.coverLog=undefined;
  for(const rivalry of g.rivalries??[]){
    const {teamA,teamB}=rivalry;
    rivalry.seasonWins={[teamA]:0,[teamB]:0};
    rivalry.seasonLosses={[teamA]:0,[teamB]:0};
  }
  if(g.competition){
    const winner=g.history.at(-1)?.champion;
    const order=standings(g.teams).map(t=>t.id);
    // Reserve the first berth for the domestic champion, then use the table.
    europeSeason(g,promotedOrder??(winner && order.includes(winner)?[winner,...order.filter(id=>id!==winner)]:order));
  }
  const previousPlan = g.franchiseStrategy;
  g.franchiseStrategy = undefined;
  g.strategySeason = undefined;
  g.leadershipStrategyChanged = false;
  g.round = 0;
  g.phase = "regular";
  g.preseasonFixtures = undefined;
  g.preseason = undefined;
  g.bracket = [];
  g.playoffRound = 0;
  g.last = undefined;
  for(const t of g.teams){
    delete t.split;delete t.postseasonBarred;
    if(g.competition==="HUN2")delete t.legacyDraw;
  }
  g.schedule = makeSchedule(g.teams, g.year);
  if (g.calendar) {
    g.calendar.date = preseasonStart(g);
    g.calendar.preseasonStart = g.calendar.date;
    g.calendar.seasonStart = dateForRound(g,0).toISOString().slice(0,10);
    g.calendar.day = 0;
    g.calendar.lastProcessedDate = new Date(Date.parse(g.calendar.date)-86400000).toISOString().slice(0,10);
  }
  if (!g.competition && g.draftAssets) {
    g.draftAssets = g.draftAssets.filter(p => p.year > g.year);
    const newYear = g.year + 3;
    const known = new Set(g.draftAssets.map((asset) => asset.id));
    for (const team of g.teams)
      for (let round = 1; round <= 7; round++) {
        const id = `${newYear}-${round}-${team.id}`;
        if (!known.has(id))
          g.draftAssets.push({
            id,
            year: newYear,
            round,
            originalTeam: team.id,
            currentTeam: g.realTradeSnapshot ? openingPickOwners[id] ?? team.id : team.id,
            projectedOverall: 16,
            value: Math.round(100 / round),
            history: [],
          });
      }
  }
  ageWorld(g, r);
  nextBudget(g);
  if(g.competition)g.internationalScouting=12;
  if(!g.competition)finishNhlAssignments(g);
  refreshInternationalMarket(g, r);
  expireContracts(g, previousPlan,slides);
  balanceOpeningPayroll(g);
  const maxAge=developmentAge(g.competition);
  if(maxAge)for(const t of g.teams)for(const p of [...t.players,...t.farm??[]]){
    if(p.years>maxAge+1-p.age){
      p.years=Math.max(1,maxAge+1-p.age);
      p.contractExpiryYear=g.year+p.years;
      p.contractRemainingValue=Math.round(p.years*p.salary*1e6)/1e6;
    }
  }
  for (const team of g.teams) team.realWorldForm = undefined;
  if(g.competition)calibrateLeague(g.teams);
  rankTeams(g);
  g.teams.forEach((t) => {
    t.record = emptyRecord();
    delete t.bench;
  });
  if(!g.competition)prepareNextDraft(g, r);
  syncPlayerAges(g);
  g.seed = r.seed;
  g.news.unshift(
    tx(
      g,
      `Начинается сезон ${g.year}/${String(g.year + 1).slice(2)}. Истёкшие контракты завершены; минимальные составы укомплектованы автоматически.`,
      `The ${g.year}/${String(g.year + 1).slice(2)} season begins. Expired contracts have ended; minimum rosters were filled automatically.`,
    ),
  );
}
