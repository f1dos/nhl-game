import { syncPlayingStyle } from "./playingStyle";
import { compressedCareer } from "./careerFile";
import {repairOpeningDraft} from "./draft";
import {refreshNhlHolds} from "./nhlReserve";
import {validateBenches} from "./benchWorld";
import {validateCalls} from "./tradeCalls";
import { syncPlayerAges } from "./playerAge";
import {validateDeals} from "./validateDeals";
import {validateTradeProtection} from "./tradeProtection";
import {validateReleaseClauses} from "./releaseClauses";
import {migrateWorldPay} from "./worldPayMigration";
import {validateAccounts} from "./licenceFinance";
import {validateKhl} from "./khlFinance";
import {validClubYear} from "./honours";
import {validDiscussion} from "./interviews/branching";
import {scoutTiers, reportPrice} from "./scouting";
import {rebuildLoans} from "./loans";
import {validateSchools} from "./academy";
import {validClosingPlan} from "./closingPlan";
import {validOperations} from "./clubOperations";
import { validTransition } from "./transition";
import { migrateWorldRatings } from "./worldRatingMigration";
import { calibrateLeague, syncGoalieRoles, syncGoalieRole } from "./ratings";
import { reconcileFinishedSeason } from "./seasonReview";
import {registerRoster,salaryTotal} from "./contracts";
import {validateEurope} from "./europe";
import {autoLines, rankTeams, setPlayerOverall, migrateOpeningRatings, migrateAnnualContracts, restoreOpeningPotentials} from "./database";
import { isIceTimePlan } from "./iceTime";
import type { Game } from "./types";
import { storedLocale } from "../i18n/locales";
import {
  PROMISE_KINDS,
  REQUEST_TYPES,
  type PlayerRequestState,
} from "./playerRequests";

const isDate = (value: unknown) =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

/** Optional player-request state (absent on older saves). */
function validatePlayerRequests(value: unknown) {
  const fail = () => {
    throw Error("Invalid player requests");
  };
  const s = value as PlayerRequestState;
  if (!s || typeof s !== "object" || Array.isArray(s)) fail();
  for (const key of ["requests", "promises", "listed", "mentors"] as const)
    if (s[key] !== undefined && !Array.isArray(s[key])) fail();
  if (
    s.cooldowns !== undefined &&
    (typeof s.cooldowns !== "object" ||
      s.cooldowns === null ||
      Object.values(s.cooldowns).some((date) => !isDate(date)))
  )
    fail();
  const statuses = ["open", "accepted", "explained", "refused", "expired"];
  if (
    (s.requests ?? []).some(
      (r) =>
        typeof r?.id !== "string" ||
        typeof r.playerId !== "string" ||
        !(REQUEST_TYPES as readonly string[]).includes(r.type) ||
        !statuses.includes(r.status) ||
        !isDate(r.date) ||
        !isDate(r.due) ||
        typeof r.letter?.ru !== "string" ||
        typeof r.letter?.en !== "string" ||
        !r.context ||
        !["F", "D", "G"].includes(r.context.group),
    )
  )
    fail();
  if (
    (s.promises ?? []).some(
      (p) =>
        typeof p?.id !== "string" ||
        typeof p.playerId !== "string" ||
        !(PROMISE_KINDS as readonly string[]).includes(p.kind) ||
        !["active", "kept", "broken", "void"].includes(p.status) ||
        !Number.isFinite(p.target) ||
        !isDate(p.made) ||
        !isDate(p.deadline) ||
        !p.baseline ||
        !Number.isFinite(p.baseline.gp) ||
        !Number.isFinite(p.baseline.toi) ||
        !Number.isFinite(p.baseline.userGames),
    )
  )
    fail();
  if (
    (s.listed ?? []).some(
      (l) =>
        typeof l?.playerId !== "string" ||
        !isDate(l.since) ||
        typeof l.public !== "boolean",
    )
  )
    fail();
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const isInt = (n: unknown) => Number.isInteger(n);

/** Optional preseason camp / international tournament state (newer saves). */
function validatePreseasonAndInternational(g: Game, ids: Set<string>) {
  validateEurope(g);
  for (const f of g.preseasonFixtures ?? []) {
    if (f.kind !== undefined && !["exhibition", "cup"].includes(f.kind))
      throw Error("Invalid preseason fixture");
    if (f.stage !== undefined && !["group", "final", "third"].includes(f.stage))
      throw Error("Invalid preseason fixture");
  }
  const camp = g.preseason;
  if (camp !== undefined) {
    if (
      !camp ||
      !isInt(camp.year) ||
      !Array.isArray(camp.candidates) ||
      !Array.isArray(camp.decisions) ||
      !camp.cup ||
      !Array.isArray(camp.cup.teams) ||
      !Array.isArray(camp.cup.fixtures) ||
      camp.cup.teams.some((id) => !ids.has(id)) ||
      camp.candidates.some(
        (c) =>
          typeof c.playerId !== "string" ||
          !["F", "D"].includes(c.group) ||
          !["nhl", "farm", "prospect"].includes(c.source) ||
          !["competing", "made", "farm", "junior"].includes(c.status) ||
          (c.override !== undefined && !["keep", "cut"].includes(c.override)) ||
          ![c.ovr, c.practice, c.games, c.ratingSum, c.score].every(Number.isFinite),
      ) ||
      camp.cup.fixtures.some(
        (f) =>
          !ISO.test(f.date) ||
          !ids.has(f.home) ||
          !ids.has(f.away) ||
          f.home === f.away ||
          !["group", "final", "third"].includes(f.stage) ||
          (f.goals !== undefined &&
            (!Array.isArray(f.goals) || f.goals.length !== 2 || !f.goals.every(isInt))),
      ) ||
      camp.decisions.some(
        (d) => !ISO.test(d.date) || !["nhl", "farm", "junior"].includes(d.to) || !d.reason,
      )
    )
      throw Error("Invalid preseason camp");
  }
  if (
    g.preseasonCupHistory !== undefined &&
    (!Array.isArray(g.preseasonCupHistory) ||
      g.preseasonCupHistory.some((h) => !isInt(h.year) || typeof h.winner !== "string"))
  )
    throw Error("Invalid preseason cup history");
  const season = g.internationalSeason;
  if (season !== undefined) {
    if (
      !season ||
      !isInt(season.year) ||
      !isInt(season.breakDays) ||
      season.breakDays < 0 ||
      season.breakDays > 21 ||
      (season.breakStart !== undefined && !ISO.test(season.breakStart)) ||
      !Array.isArray(season.tournaments)
    )
      throw Error("Invalid international calendar");
    for (const t of season.tournaments) {
      if (
        !t ||
        !["best-on-best", "worlds"].includes(t.kind) ||
        !["scheduled", "announced", "live", "complete"].includes(t.status) ||
        ![t.announce, t.start, t.end, t.sfDay, t.medalDay, ...(t.groupDays ?? [])].every(
          (d) => typeof d === "string" && ISO.test(d),
        ) ||
        !Array.isArray(t.teams) ||
        !Array.isArray(t.games) ||
        !Array.isArray(t.injuries) ||
        !t.stats ||
        typeof t.stats !== "object" ||
        !isInt(t.seed)
      )
        throw Error("Invalid international tournament");
      const codes = new Set(t.teams.map((team) => team.code));
      if (
        t.teams.some(
          (team) =>
            !["A", "B"].includes(team.group) ||
            !Array.isArray(team.roster) ||
            team.roster.some(
              (e) =>
                typeof e.id !== "string" ||
                !["LW", "C", "RW", "D", "G"].includes(e.pos) ||
                !Number.isFinite(e.ovr),
            ),
        ) ||
        t.games.some(
          (game) =>
            !codes.has(game.home) ||
            !codes.has(game.away) ||
            game.home === game.away ||
            !ISO.test(game.date) ||
            !["group", "qf", "sf", "bronze", "final"].includes(game.stage) ||
            (game.goals !== undefined &&
              (!Array.isArray(game.goals) || game.goals.length !== 2 || !game.goals.every(isInt))),
        )
      )
        throw Error("Invalid international tournament");
    }
  }
  if (
    g.internationalHistory !== undefined &&
    (!Array.isArray(g.internationalHistory) ||
      g.internationalHistory.some(
        (h) =>
          !isInt(h.year) ||
          !["best-on-best", "worlds"].includes(h.kind) ||
          ![h.gold, h.silver, h.bronze].every((c) => typeof c === "string"),
      ))
  )
    throw Error("Invalid international history");
  for (const team of g.teams)
    for (const p of [...team.players, ...(team.farm ?? []), ...(team.prospects ?? [])])
      if (
        p.international !== undefined &&
        (!Array.isArray(p.international) ||
          p.international.some(
            (line) =>
              !isInt(line.year) ||
              !["best-on-best", "worlds"].includes(line.kind) ||
              ![line.gp, line.g, line.a].every(isInt) ||
              (line.medal !== undefined && !["gold", "silver", "bronze"].includes(line.medal)),
          ))
      )
        throw Error("Invalid international career");
}
import { allPlayers, ensurePotentialModel, POTENTIAL_MODEL } from "./potential";
function validateCoaching(g:Game,ids:Set<string>){
  const gameDate=(s:string)=>typeof s==="string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s));
  const unit=(n:number)=>Number.isInteger(n) && n>=0 && n<=3;
  const count=(n:number)=>Number.isSafeInteger(n) && n>=0;
  const invalidOrder=(p:import("./gamePlan").OneNightOrders)=>!p || typeof p!=="object" ||
    (p.points!==undefined && !["auto","hold","exchange","pinch"].includes(p.points)) ||
    (p.counter!==undefined && (!p.counter || !unit(p.counter.ours) || !unit(p.counter.theirs)));
  const invalidReview=(p:import("./gamePlan").PlanReview)=>invalidOrder(p) ||
    (p.personnel!==undefined && (!p.counter || !p.personnel ||
      ![p.personnel.ours,p.personnel.theirs].every(line=>Array.isArray(line) && line.length===3 &&
        new Set(line).size===3 && line.every(id=>typeof id==="string" && id.length>0)))) ||
    ((p.wallControls!==undefined || p.returnPasses!==undefined) &&
      (p.wallControls===undefined || p.returnPasses===undefined || !count(p.wallControls) || !count(p.returnPasses) ||
       p.cuts<p.wallControls || p.wallControls<p.returnPasses || p.returnPasses<p.catches)) ||
    ![p.cuts,p.catches,p.releases,p.assignments].every(count) || p.cuts<p.catches || p.catches<p.releases;
  if(g.matchPreparation!==undefined && (invalidOrder(g.matchPreparation) || !gameDate(g.matchPreparation.date) ||
      typeof g.matchPreparation.opponent!=="string"))throw Error("Invalid game plan");
  if(g.last?.planReview!==undefined && (!Array.isArray(g.last.planReview) || g.last.planReview.length!==2 ||
      g.last.planReview.some(invalidReview)))throw Error("Invalid plan review");
  const historicClub=(id:string)=>ids.has(id)||!!g.pyramid&&(g.pyramid.other.some(t=>t.id===id)||g.pyramid.outside.includes(id));
  const invalidMedia=(p:NonNullable<import("./types").ClubMatch["mediaPledge"]>)=>
    !p || !historicClub(p.club) || !historicClub(p.opponent) || p.club===p.opponent ||
    !["power","volume","contain"].includes(p.target) ||
    (p.status!==undefined && (!["void","met","missed"].includes(p.status) ||
      !Number.isInteger(p.actual) || p.actual!<0)) ||
    (p.fanDelta!==undefined&&!Number.isFinite(p.fanDelta)) ||
    (p.boardDelta!==undefined&&!Number.isFinite(p.boardDelta));
  const invalidSeries=(s:import("./shootout").Shootout)=>{
    if(!s || !Array.isArray(s.attempts) || !Array.isArray(s.tally) || s.tally.length!==2 ||
        !Number.isInteger(s.deciding) || !s.attempts[s.deciding]?.scored)return true;
    const tally=[0,0];
    for(const a of s.attempts){
      if(!a || (a.side!==0&&a.side!==1) || typeof a.name!=="string" || typeof a.player!=="string" ||
        typeof a.goalie!=="string" || typeof a.scored!=="boolean")return true;
      if(a.scored)tally[a.side]++;
    }
    const side=s.attempts[s.deciding].side;
    return tally[0]!==s.tally[0] || tally[1]!==s.tally[1] || tally[side]<=tally[1-side];
  };
  if(g.last?.shootout!==undefined && invalidSeries(g.last.shootout))throw Error("Invalid shootout");
  if(g.clubMatchHistory!==undefined && (!Array.isArray(g.clubMatchHistory) || g.clubMatchHistory.some(m=>
    !m || (m.mediaPledge!==undefined && invalidMedia(m.mediaPledge)) ||
    (m.plan!==undefined && invalidReview(m.plan)) ||
    (m.stretch!==undefined && (!m.stretch || !["xg","shots"].includes(m.stretch.key) ||
      ![m.stretch.from,m.stretch.to,m.stretch.home,m.stretch.away].every(x=>Number.isFinite(x) && x>=0) ||
      m.stretch.to<=m.stretch.from || m.stretch.to>m.stretch.from+300)) ||
    (m.assignment!==undefined && (!m.assignment || !m.plan?.counter ||
      m.assignment.home!==m.plan.counter.ours || m.assignment.away!==m.plan.counter.theirs ||
      !Number.isFinite(m.assignment.seconds) || m.assignment.seconds<0 ||
      ![m.assignment.shots,m.assignment.goals].every(a=>Array.isArray(a) && a.length===2 && a.every(count)))) ||
    (m.penaltyLog!==undefined && (!Array.isArray(m.penaltyLog) || m.penaltyLog.some(p=>
      !p || typeof p.player!=="string" || (p.playerId!==undefined && typeof p.playerId!=="string") ||
      (p.team!==m.home && p.team!==m.away) || !Number.isFinite(p.time) || p.time<0 ||
      !["holding","roughing","fighting","minor"].includes(p.infraction)))) ||
    (m.shootout!==undefined && invalidSeries(m.shootout)) ||
    (m.entryReport!==undefined && (!Array.isArray(m.entryReport) || m.entryReport.length!==2 ||
      m.entryReport.some(e=>!e || ![e.controlled,e.carryChances,e.dumps,e.recovered,e.chipChances,e.extraShots,
        e.extraGoals,e.againstShots,e.againstGoals].every(n=>Number.isSafeInteger(n)&&n>=0) ||
        e.controlled<e.carryChances || e.recovered>e.dumps || e.chipChances>e.recovered ||
        !Number.isFinite(e.emptySeconds) || e.emptySeconds<0))) ||
    (m.timeouts!==undefined && (!Array.isArray(m.timeouts) || m.timeouts.length>2 ||
      m.timeouts.some(t=>!t || ![m.home,m.away].includes(t.team) || !Number.isFinite(t.time) ||
        t.time<0 || !Number.isInteger(t.line) || t.line<0 || t.line>3 ||
        !["attack","defence","neutral"].includes(t.zone)))))))
    throw Error("Invalid coaching report");
  if(g.netBookings!==undefined && (!Array.isArray(g.netBookings) || g.netBookings.some(b=>
    !b || !gameDate(b.date) || !ids.has(b.club) || !ids.has(b.opponent) || typeof b.starter!=="string")))
    throw Error("Invalid goalie schedule");
  if(g.roleTrials!==undefined && (!Array.isArray(g.roleTrials) || g.roleTrials.some(a=>
    !a || !historicClub(a.club) || typeof a.playerId!=="string" || !gameDate(a.made) ||
    !Number.isInteger(a.year) || typeof a.name!=="string" || (a.checked!==undefined && !gameDate(a.checked)) ||
    !["start","power","kill"].includes(a.role) || !["active","broken","void","kept"].includes(a.status) ||
    !Number.isInteger(a.games) || a.games<0 || a.games>3 || !Array.isArray(a.log) || a.log.length!==a.games ||
    a.log.some(m=>!m || !historicClub(m.opponent) || !Number.isFinite(m.seconds) || m.seconds<0 ||
      typeof m.played!=="boolean" || !gameDate(m.date)) || a.used!==a.log.filter(m=>m.played).length)))
    throw Error("Invalid player role agreement");
  if(g.pressHistory!==undefined && (!Array.isArray(g.pressHistory)||g.pressHistory.some(a=>a?.pledge!==undefined &&
    invalidMedia(a.pledge))))
    throw Error("Invalid media agreement");
  for(const t of g.teams){
    delete t.creaseLoad;
    if(!Array.isArray(t.players) || (t.farm!==undefined && !Array.isArray(t.farm)))throw Error("Invalid roster");
    for(const p of [...t.players,...(t.farm??[])])
      if(p?.goalieUse!==undefined && (!Array.isArray(p.goalieUse) || p.goalieUse.some(u=>!u ||
           !gameDate(u.date)||typeof u.start!=="boolean"||!Number.isFinite(u.minutes)||u.minutes<0||!Number.isInteger(u.shots)||u.shots<0)))
        throw Error("Invalid goalie workload");
  }
}

import {leagueIds, leagueCalendar, leagues} from "./worldRules";
import {refreshRosterIdentity,worldClub} from "./worldDatabase";
import {preparePromotion,validDivisions} from "./promotion";
function validLeagueCalendar(g:Game){
  if(g.pyramid&&!g.competition)return false;
  if(!g.competition)return [1312,1344].includes(g.schedule.length)&&g.round<=g.schedule.length/16;
  if(!validDivisions(g))return false;
  if(g.competition==="NED2"&&g.teams.some(t=>t.division!==worldClub(t.id)?.division||t.conference!==t.division))return false;
  const oldPoland=g.competition==="POL2"&&g.teams.length===13;
  const oldHungary=g.competition==="HUN2"&&g.schedule.length===182;
  for(const t of g.teams){
    if(oldPoland||oldHungary)t.legacyDraw=true;else delete t.legacyDraw;
    if(g.competition==="POL2"&&!oldPoland&&g.year===2026&&t.id==="OPO")t.postseasonBarred=true;
    else delete t.postseasonBarred;
  }
  if(g.competition==="POL2"&&!oldPoland&&g.teams.some(t=>!["SIK","STG","NAP","GAS","OPO"].includes(t.id)))return false;
  if(g.competition==="HUN2"){
    if(g.teams.some(t=>t.division!==worldClub(t.id)?.division||!t.division.startsWith(t.conference)))return false;
    if(!oldHungary&&g.round>=14){
      if(new Set(g.teams.map(t=>t.split?.seed)).size!==14 || g.teams.some(t=>!t.split||
        !Number.isInteger(t.split.seed)||t.split.seed<1||t.split.seed>14||
        (t.split.seed%2===1)!==(t.conference==="East")||
        !Number.isInteger(t.split.points)||t.split.points<0||t.split.points>(t.split.seed>6?24:18)))return false;
    }else if(g.teams.some(t=>t.split))return false;
  }
  if(g.competition==="ROU"){
    if(g.round>=14){
      if(new Set(g.teams.map(t=>t.split?.seed)).size!==8 || g.teams.some(t=>!t.split||
        !Number.isInteger(t.split.seed)||t.split.seed<1||t.split.seed>8||
        !Number.isInteger(t.split.points)||t.split.points<0||t.split.points>(t.split.seed>4?39:21)))return false;
    }else if(g.teams.some(t=>t.split))return false;
  }
  const expected=leagueCalendar(g.competition,g.teams,g.year);
  return g.schedule.length===expected.length && g.round<=expected.at(-1)!.round+1 &&
    expected.every(({home,away,round},i)=>{
      const f=g.schedule[i];
      return f?.home===home&&f.away===away&&f.round===round;
    });
}
import {validateMarket} from "./leagueMarket";
import { restoreSplits } from "./tableOrder";
export function validateSave(value: unknown): Game {
  const g = value as Game;
  const language = storedLocale(g?.language);
  if (
    !g ||
    g.version !== 1 ||
    !Array.isArray(g.teams) ||
    (g.competition!==undefined&&!leagueIds.includes(g.competition)) ||
    (!g.pyramid && !(g.competition==="POL2"&&g.teams.length===13) && g.teams.length !== (g.competition?leagues[g.competition].clubs:32)) ||
    !Number.isInteger(g.seed) ||
    !Number.isInteger(g.year) ||
    !Number.isInteger(g.round) ||
    g.round < 0 ||
    (!g.competition && g.round > 84) ||
    !["regular", "playoffs", "offseason"].includes(g.phase) ||
    !language
  )
    throw Error("Неподдерживаемое или повреждённое сохранение");
  g.language = language;
  const ids = new Set(g.teams.map((t) => t.id));
  if(g.transactions!==undefined && (!Array.isArray(g.transactions)||g.transactions.some(t=>{
    const relief=t?.capRelief;
    return relief!==undefined&&(!relief||t.kind!=="trade"||!Number.isFinite(relief.saved)||
      relief.saved<=0||!Array.isArray(t.moves)||!t.moves.some(m=>m?.from===relief.club&&m.to!==relief.club));
  })))throw Error("Invalid cap relief transaction");
  if(g.coverLog!==undefined && (!Array.isArray(g.coverLog) || g.coverLog.some(s=>
    !s || s.year!==g.year || !ids.has(s.team) || typeof s.date!=="string" ||
    (s.sentDown!==undefined && typeof s.sentDown!=="string") ||
    !["G","D","LW","RW","C"].includes(s.pos) || (s.returned!==undefined&&typeof s.returned!=="string") ||
    [s.player,s.name,s.forId,s.forName].some(x=>typeof x!=="string"||!x))))throw Error("Invalid injury cover");
  validateCoaching(g,ids);
  if (g.internationalReports !== undefined) {
    const files = g.internationalReports;
    if (!files || typeof files !== "object" || Array.isArray(files)) throw Error("Invalid scouting reports");
    for (const [key, file] of Object.entries(files)) {
      if (!file || !scoutTiers.includes(file.service) || !Number.isInteger(file.year)
        || file.year > g.year || typeof file.club !== "string" || !file.club
        || typeof file.playerId!=="string" || !file.playerId || typeof file.league!=="string"
        || key !== file.year + ":" + file.club + ":" + file.playerId
        || !Number.isInteger(file.precision) || file.precision < 0 || file.precision > 2
        || !Number.isFinite(file.spent) || file.spent<=0 || file.year===g.year&&file.spent+1e-8 < reportPrice(g,file.service) || file.spent > .12)
        throw Error("Invalid scouting report");
    }
  }
  if (
    ids.size !== g.teams.length ||
    !ids.has(g.user) ||
    !Array.isArray(g.schedule) ||
    !validLeagueCalendar(g) ||
    !validOperations(g) ||
    !Array.isArray(g.history) || !g.history.every(validClubYear) ||
    !Array.isArray(g.news)
  )
    throw Error("Неполные данные лиги");
  const players = new Set<string>();
  for (const t of g.teams) {
    if (
      t.training !== undefined &&
      !["balanced", "recovery", "shooting", "defense"].includes(t.training)
    )
      throw Error("Invalid training plan");
    if (
      t.trainingTicks !== undefined &&
      (!Number.isInteger(t.trainingTicks) || t.trainingTicks < 0)
    )
      throw Error("Invalid training progress");
    if (
      !Array.isArray(t.players) ||
      t.players.length < 20 ||
      t.lines?.length !== 4 ||
      t.defense?.length !== 3 ||
      !t.record ||
      !t.tactics
    )
      throw Error("Неверные данные клуба");
    for (const [key, min, max] of [
      ["width", 20, 90],
      ["passingRisk", 20, 90],
      ["shiftSeconds", 25, 60],
    ] as const) {
      const value = t.tactics[key];
      if (
        value !== undefined &&
        (!Number.isFinite(value) || value < min || value > max)
      )
        throw Error("Invalid tactical instruction");
    }
    if(t.tactics.closing!==undefined&&!validClosingPlan(t.tactics.closing))throw Error("Invalid closing plan");
    if(t.tactics.emptyNetSeconds!==undefined && ![0,90,150,210].includes(t.tactics.emptyNetSeconds))
      throw Error("Invalid goalie pull window");
    if (t.tactics.transition !== undefined && !validTransition(t.tactics.transition))
      throw Error("Invalid transition plan");
    if (t.tactics.iceTime !== undefined && !isIceTimePlan(t.tactics.iceTime))
      throw Error("Invalid ice-time plan");
    // A double-shift pick who has left the club is simply dropped.
    if (
      t.tactics.iceTime?.doubleShift &&
      !t.players.some((p) => p.id === t.tactics.iceTime!.doubleShift)
    )
      delete t.tactics.iceTime.doubleShift;
    for(const p of [...t.players,...t.farm??[],...t.prospects??[]]){
      for(const entry of p.developmentLog??[]){
        const detail=entry.review;
        if(detail!==undefined && (!detail || typeof detail.club!=="string" ||
          !Number.isSafeInteger(detail.games) || detail.games<0 ||
          !Number.isFinite(detail.minutes) || detail.minutes<0 ||
          !Array.isArray(detail.changes) || detail.changes.length>3 ||
          detail.changes.some(change=> !Array.isArray(change) || change.length!==2 ||
            typeof change[0]!=="string" || !Object.hasOwn(p.attributes,change[0]) || !Number.isFinite(change[1]))))
          throw Error("Invalid annual player review");
      }
      const view=p.outlook;
      if(view!==undefined && (!view||typeof view.club!=="string"||!Number.isInteger(view.year)||
          !isDate(view.date)||!Array.isArray(view.usage)||view.usage.length>8||
          view.usage.some(n=>!Number.isSafeInteger(n)||n<0)||
          ![view.target,view.strain,view.restored,view.heard??0].every(n=>Number.isFinite(n)&&n>=0)))
        throw Error("Invalid player deployment history");
      const promise=p.roleCommitment;
      if(promise && (typeof promise.club!=="string"||!["depth","middle-six","top-six","star"].includes(promise.role)
        || !Number.isInteger(promise.games) || promise.games<0 || promise.games>=10
        || !Number.isInteger(promise.met) || promise.met<0 || promise.met>promise.games))
        throw Error("Invalid role commitment");
      if(p.elcSlidesLeft!==undefined&&![0,1,2].includes(p.elcSlidesLeft))
        throw Error("Invalid entry-level status");
      if([p.draftYear,p.rightsThrough,p.holdoutUntil].some(year=>year!==undefined&&!Number.isSafeInteger(year)))
        throw Error("Invalid draft rights");
    }
    for (const p of t.players) {
      if (
        players.has(p.id) ||
        typeof p.name !== "string" ||
        !["LW", "C", "RW", "D", "G"].includes(p.pos) ||
        !p.stats ||
        !Array.isArray(p.history) ||
        Object.keys(p.attributes || {}).length !== 30 ||
        Object.values(p.attributes).some(
          (v) => !Number.isFinite(v) || v < 1 || v > 100,
        ) ||
        !Number.isFinite(p.ovr)
      )
        throw Error("Неверные данные игрока");
      players.add(p.id);
    }
    for (const p of t.prospects ?? []) {
      if (
        players.has(p.id) ||
        typeof p.id !== "string" ||
        !["LW", "C", "RW", "D", "G"].includes(p.pos) ||
        !p.stats ||
        Object.keys(p.attributes || {}).length !== 30
      )
        throw Error("Invalid or duplicate prospect");
      players.add(p.id);
    }
    for (const p of t.farm ?? []) {
      if (
        players.has(p.id) ||
        typeof p.id !== "string" ||
        !["LW", "C", "RW", "D", "G"].includes(p.pos) ||
        !p.stats ||
        Object.keys(p.attributes || {}).length !== 30
      )
        throw Error("Invalid or duplicate farm player");
      players.add(p.id);
    }
    const onIce = [...t.lines.flat(), ...t.defense.flat(), t.goalie];
    if (
      onIce.length !== 19 ||
      new Set(onIce).size !== 19 ||
      onIce.some((id) => !t.players.some((p) => p.id === id))
    )
      throw Error("Неверные звенья");
    if (
      t.trainingSchedule &&
      (t.trainingSchedule.days.length !== 7 ||
        !["low", "normal", "high"].includes(t.trainingSchedule.intensity) ||
        t.trainingSchedule.days.some((day) =>
          [day.morning, day.afternoon].some(
            (session) =>
              ![
                "rest",
                "recovery",
                "teamwork",
                "tactical",
                "offense",
                "defense",
                "skills",
                "goalie",
                "conditioning",
              ].includes(session),
          ),
        ))
    )
      throw Error("Invalid weekly training schedule");
    if (
      t.specialTeams &&
      Object.values(t.specialTeams).some(
        (unit) =>
          !unit ||
          new Set(unit.players).size !== unit.players.length ||
          unit.players.some(
            (id) => !t.players.some((player) => player.id === id),
          ),
      )
    )
      throw Error("Invalid special-teams unit");
  }
  for (const collection of [
    g.freeAgents ?? [],
    (g.retired ?? []).map((x) => x.player),
    g.juniorPlayers ?? [],
    (g.internationalMarket ?? []).map((x) => x.player),
  ]) {
    if (!Array.isArray(collection)) throw Error("Invalid player pool");
    for (const p of collection) {
      if (
        !p ||
        players.has(p.id) ||
        typeof p.id !== "string" ||
        typeof p.name !== "string" ||
        !["LW", "C", "RW", "D", "G"].includes(p.pos) ||
        !Number.isFinite(p.age) ||
        !Number.isFinite(p.ovr) ||
        !Array.isArray(p.history) ||
        !p.stats ||
        Object.keys(p.attributes || {}).length !== 30 ||
        Object.values(p.attributes).some(
          (v) => !Number.isFinite(v) || v < 1 || v > 100,
        )
      )
        throw Error("Invalid or duplicate player in world");
      players.add(p.id);
    }
  }
  if ((g.freeAgents || []).some((p) => p.years !== 0))
    throw Error("Free agent has an active contract");
  if (
    (g.internationalOffers ?? []).some(
      (offer) =>
        !["pending", "accepted", "rejected", "countered"].includes(
          offer.status,
        ) ||
        !Number.isFinite(offer.salary) ||
        !Number.isInteger(offer.decisionRound),
    )
  )
    throw Error("Invalid international offer");
  if (g.freeAgentOffers !== undefined) {
    if (
      !Array.isArray(g.freeAgentOffers) ||
      new Set(g.freeAgentOffers.map((o) => o.id)).size !==
        g.freeAgentOffers.length ||
      g.freeAgentOffers.some(
        (o) =>
          !o.id ||
          !o.playerId ||
          !ids.has(o.teamId) ||
          ![
            "pending",
            "countered",
            "accepted",
            "rejected",
            "signed-elsewhere",
            "withdrawn",
            "expired",
          ].includes(o.status) ||
          !["depth", "middle-six", "top-six", "star"].includes(o.role) ||
          !Number.isInteger(o.years) ||
          o.years < 1 ||
          o.years > 7 ||
          !Number.isFinite(o.salary) ||
          o.salary < 0 ||
          o.salary > g.rules.cap * 0.2 ||
          !Number.isInteger(o.attempts) ||
          o.attempts < 1 ||
          o.attempts > 3 ||
          !/^\d{4}-\d{2}-\d{2}$/.test(o.submittedDate) ||
          !/^\d{4}-\d{2}-\d{2}$/.test(o.decisionDate) ||
          (o.counterSalary !== undefined &&
            !Number.isFinite(o.counterSalary)) ||
          (o.competingTeamId !== undefined && !ids.has(o.competingTeamId)),
      )
    )
      throw Error("Invalid free-agent negotiation history");
  }
  if (g.draft) {
    if (
      !["scouting", "draft", "complete"].includes(g.draft.status) ||
      !Array.isArray(g.draft.prospects) ||
      !Array.isArray(g.draft.picks) ||
      !Array.isArray(g.draft.shortlist) ||
      !Number.isInteger(g.draft.currentPick) ||
      g.draft.currentPick < 0
    )
      throw Error("Invalid draft state");
    const lottery=g.draft.lottery;
    if (lottery) {
      const valid=(list: string[],size:number)=>Array.isArray(list) && list.length===size &&
        new Set(list).size===size && list.every(id=>g.teams.some(t=>t.id===id));
      if (!valid(lottery.seeds,g.teams.length) || !valid(lottery.order,g.teams.length) ||
          !valid(lottery.winners,2) || !lottery.winners.every(id=>lottery.seeds.slice(0,16).includes(id)) ||
          ![0,1,2].includes(lottery.revealed)) throw Error("Invalid draft lottery");
    }
    for (const prospect of g.draft.prospects) {
      const p = prospect.player;
      if (!prospect.draftedBy && players.has(p.id))
        throw Error("Duplicate undrafted prospect");
      if (
        !p ||
        typeof p.id !== "string" ||
        !["LW", "C", "RW", "D", "G"].includes(p.pos) ||
        !g.draft.reports[p.id]
      )
        throw Error("Invalid draft prospect");
    }
  }
  if (
    g.schedule.some(
      (f) =>
        !ids.has(f.home) ||
        !ids.has(f.away) ||
        f.home === f.away ||
        !Number.isInteger(f.round),
    )
  )
    throw Error("Неверный календарь");
  if (
    g.calendar &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(g.calendar.date) ||
      !Number.isInteger(g.calendar.day) ||
      g.calendar.day < 0)
  )
    throw Error("Invalid management calendar");
  if (
    g.preseasonFixtures &&
    (!Array.isArray(g.preseasonFixtures) ||
      g.preseasonFixtures.some(
        (fixture) =>
          !/^\d{4}-\d{2}-\d{2}$/.test(fixture.date) ||
          !ids.has(fixture.home) ||
          !ids.has(fixture.away) ||
          fixture.home === fixture.away,
      ))
  )
    throw Error("Invalid preseason calendar");
  validatePreseasonAndInternational(g, ids);
  if (
    g.pressHistory &&
    (!Array.isArray(g.pressHistory) ||
      g.pressHistory.some(a=>a?.discussion!==undefined&&!validDiscussion(a.discussion)) ||
      g.pressHistory.some(
        (appearance) =>
          !appearance ||
          (appearance.privatePact!==undefined&&(!["open","kept","broken"].includes(appearance.privatePact)||!Number.isInteger(appearance.pactYear)||typeof appearance.playerId!=="string")) ||
          (appearance.relationshipDelta!==undefined&&(!Number.isInteger(appearance.relationshipDelta)||appearance.relationshipDelta < -6||appearance.relationshipDelta>3)) ||
          (appearance.skipped!==undefined&&typeof appearance.skipped!=="boolean") ||
          !["pre-match", "post-match"].includes(appearance.type) ||
          !["protective", "balanced", "ambitious"].includes(appearance.tone),
      ))
  )
    throw Error("Invalid press history");
  if (
    g.franchiseStrategy !== undefined &&
    ![
      "draft-lottery",
      "wild-card-hunt",
      "playoff-breakthrough",
      "stanley-cup",
    ].includes(g.franchiseStrategy)
  )
    throw Error("Invalid franchise strategy");
  if (
    g.franchiseObjectives &&
    (!Array.isArray(g.franchiseObjectives) ||
      g.franchiseObjectives.some(
        (objective) =>
          !["critical", "major", "supporting"].includes(objective.tier) ||
          !Number.isFinite(objective.target) ||
          !Number.isFinite(objective.progress),
      ))
  )
    throw Error("Invalid franchise objectives");
  if (
    g.managerEmployment &&
    (!Number.isFinite(g.managerEmployment.confidence) ||
      g.managerEmployment.confidence < 0 ||
      g.managerEmployment.confidence > 100 ||
      !["secure", "under-pressure", "final-warning", "fired"].includes(
        g.managerEmployment.status,
      ))
  )
    throw Error("Invalid manager employment state");
  if (g.events) {
    if (
      !Array.isArray(g.events) ||
      new Set(g.events.map((event) => event.id)).size !== g.events.length ||
      g.events.some(
        (event) =>
          !event.id ||
          !event.date ||
          !["low", "normal", "high", "critical"].includes(event.priority),
      )
    )
      throw Error("Invalid management events");
  }
  if (g.events) {
    const replyIds = (event: (typeof g.events)[number]) =>
      event.replies?.map((reply) => reply.id) ?? [];
    if (
      g.events.some(
        (event) =>
          (event.replies !== undefined &&
            (!Array.isArray(event.replies) ||
              event.replies.some(
                (reply) =>
                  typeof reply?.id !== "string" ||
                  typeof reply.label !== "string",
              ))) ||
          (event.replyId !== undefined &&
            !replyIds(event).includes(event.replyId)) ||
          (event.approval !== undefined && !Number.isFinite(event.approval)),
      )
    )
      throw Error("Invalid management event replies");
  }
  if (
    g.teamMeetings !== undefined &&
    (!Array.isArray(g.teamMeetings) ||
      g.teamMeetings.some(
        (meeting) =>
          !meeting ||
          typeof meeting.date !== "string" ||
          ![
            "preseason",
            "losing-streak",
            "playoffs",
            "morale",
            "praise",
            "demand-more",
            "big-game",
            "discipline",
            "back-player",
            "expectations",
          ].includes(meeting.reason) ||
          !["supportive", "calm", "demanding", "furious"].includes(
            meeting.tone,
          ) ||
          !["positive", "neutral", "negative"].includes(meeting.outcome) ||
          (meeting.reactions !== undefined &&
            (!Array.isArray(meeting.reactions) ||
              meeting.reactions.some(
                (reaction) =>
                  !["leaders", "veterans", "young", "unhappy"].includes(
                    reaction?.group,
                  ) ||
                  ![
                    "inspired",
                    "positive",
                    "indifferent",
                    "unconvinced",
                    "angry",
                  ].includes(reaction.reaction),
              ))),
      ))
  )
    throw Error("Invalid team meetings");
  if (
    g.leadershipLog !== undefined &&
    (!Array.isArray(g.leadershipLog) ||
      g.leadershipLog.some(
        (entry) =>
          !entry ||
          typeof entry.captainId !== "string" ||
          !Array.isArray(entry.alternateIds) ||
          !Number.isInteger(entry.year) ||
          !Number.isFinite(entry.approval) ||
          !["united", "approved", "doubts", "upset", "revolt"].includes(
            entry.verdict,
          ),
      ))
  )
    throw Error("Invalid leadership log");
  if (
    g.clubTenure !== undefined &&
    (!g.clubTenure ||
      typeof g.clubTenure !== "object" ||
      Array.isArray(g.clubTenure) ||
      Object.values(g.clubTenure).some((year) => !Number.isInteger(year)))
  )
    throw Error("Invalid club tenure");
  if (g.inboxState !== undefined) {
    const state = g.inboxState as unknown;
    if (
      !state ||
      typeof state !== "object" ||
      Array.isArray(state) ||
      typeof g.inboxState.cooldowns !== "object" ||
      g.inboxState.cooldowns === null ||
      Object.values(g.inboxState.cooldowns).some(
        (date) => typeof date !== "string",
      )
    )
      throw Error("Invalid inbox state");
  }
  if (g.playerRequests !== undefined) validatePlayerRequests(g.playerRequests);
  if (g.draftAssets) {
    if (
      !Array.isArray(g.draftAssets) ||
      new Set(g.draftAssets.map((asset) => asset.id)).size !==
        g.draftAssets.length ||
      g.draftAssets.some(
        (asset) =>
          !ids.has(asset.originalTeam) ||
          !ids.has(asset.currentTeam) ||
          asset.round < 1 ||
          asset.round > 7,
      )
    )
      throw Error("Invalid draft assets");
    // Older careers kept exercised picks on the trade market and saved the
    // original club on the draft board even after a pick changed hands.
    const slots = new Map(g.draft?.picks.map(pick => [
      `${pick.year}/${pick.round}/${pick.originalTeam}`, pick,
    ]));
    g.draftAssets = g.draftAssets.filter(asset => {
      const slot = slots.get(`${asset.year}/${asset.round}/${asset.originalTeam}`);
      if (asset.year <= g.year || slot?.prospectId) return false;
      if (slot) slot.team = asset.currentTeam;
      return true;
    });
  }
  if (
    g.fans &&
    Object.values(g.fans).some(
      (fans) =>
        !Number.isFinite(fans.supporters) ||
        fans.supporters < 0 ||
        !Number.isFinite(fans.happiness) ||
        fans.happiness < 0 ||
        fans.happiness > 100 ||
        !Number.isFinite(fans.engagement) ||
        fans.engagement < 0 ||
        fans.engagement > 100,
    )
  )
    throw Error("Invalid fan state");
  if (
    g.rivalries &&
    (!Array.isArray(g.rivalries) ||
      g.rivalries.some(
        (rivalry) =>
          !ids.has(rivalry.teamA) ||
          !ids.has(rivalry.teamB) ||
          rivalry.teamA === rivalry.teamB ||
          rivalry.heat < 0 ||
          rivalry.heat > 100,
      ))
  )
    throw Error("Invalid rivalry state");
  if (
    g.teamNeeds &&
    Object.entries(g.teamNeeds).some(
      ([team, needs]) =>
        !ids.has(team) ||
        !Array.isArray(needs) ||
        needs.some(
          (need) =>
            !["LW", "C", "RW", "D", "G"].includes(need.position) ||
            !["critical", "high", "medium"].includes(need.priority) ||
            !Number.isFinite(need.budget),
        ),
    )
  )
    throw Error("Invalid team needs");
  if (
    g.awards &&
    (!Array.isArray(g.awards) ||
      g.awards.some(
        (award) =>
          !Number.isInteger(award?.year) ||
          ![
            "hart",
            "art-ross",
            "rocket-richard",
            "vezina",
            "norris",
            "calder",
            "conn-smythe",
          ].includes(award.key) ||
          typeof award.playerId !== "string" ||
          typeof award.player !== "string" ||
          typeof award.team !== "string",
      ))
  )
    throw Error("Invalid season awards");
  if (
    g.potentialModel !== undefined &&
    (!Number.isInteger(g.potentialModel) || g.potentialModel < 1)
  )
    throw Error("Invalid potential model");
  // Older careers stored POT with a flat youth bonus (often POT == OVR);
  // recompute with the current model and repair POT < OVR.
  // Bring the original season's 74-rated snapshot onto the new scale once.
  // Keep any form, practice gains and games already played in that season.
  if (g.year === 2026) {
    const goalie = [...g.teams.flatMap(t => [...t.players, ...(t.farm ?? [])]), ...(g.freeAgents ?? [])]
      .find(p => p.externalId === 8476945);
    if (goalie && goalie.startingRatingOverride === undefined && goalie.ratingSource === "nhl-stats-model") {
      const delta = 14;
      setPlayerOverall(goalie, Math.min(99, goalie.ovr + delta));
      goalie.potential = Math.max(goalie.ovr, Math.min(99, goalie.potential + delta));
      if (goalie.trainingStartOverall !== undefined) goalie.trainingStartOverall += delta;
      if (goalie.potentialBeforeForm !== undefined) goalie.potentialBeforeForm = Math.min(99, goalie.potentialBeforeForm + delta);
      goalie.startingRatingOverride = 88;
    }
  }
  const rebuiltPotential = g.potentialModel !== POTENTIAL_MODEL;
  ensurePotentialModel(g);
  if (rebuiltPotential && g.openingRatingsSeed !== undefined) {
    // Potential migration must not overwrite an authored ceiling.
    restoreOpeningPotentials(g);
  }
  if(!g.competition){
    migrateOpeningRatings(g);
    migrateAnnualContracts(g);
  }
  repairOpeningDraft(g);
  g.teams.forEach(syncGoalieRoles);
  for (const p of allPlayers(g)) {
    if(p.conversationHistory && (!Array.isArray(p.conversationHistory)||p.conversationHistory.some(h=>h?.discussion!==undefined&&!validDiscussion(h.discussion))))
      throw Error("Invalid private discussion");
    syncGoalieRole(p);
  }
  migrateWorldRatings(g);
  migrateWorldPay(g);
  validateKhl(g);
  validateAccounts(g);
  reconcileFinishedSeason(g);
  for (const p of allPlayers(g)) {
    refreshRosterIdentity(p,g.year);
    syncPlayingStyle(p);
    p.seasonOpeningOverall ??= p.trainingStartOverall ?? p.developmentLog?.[0]?.ovrAfter ??
      (g.year === 2026 ? p.startingRatingOverride : undefined) ?? (p.ovr - (p.formAdjustment ?? 0));
  }
  for(const t of g.pyramid?.other??[])
    for(const p of [...t.players,...(t.farm??[]),...(t.prospects??[])]) {
      refreshRosterIdentity(p,g.year);
      syncPlayingStyle(p);
    }
  for(const entry of g.retired??[]) syncPlayingStyle(entry.player);
  validateSchools(g);rebuildLoans(g);
  for(const t of g.teams)if(t.movement&&(!Number.isInteger(t.movement.year)||!Number.isInteger(t.movement.net)))throw Error("Invalid movement log");
  for(const t of g.teams){
    const unique=(ids:string[])=>Array.isArray(ids)&&ids.every(id=>typeof id==="string"&&id.length>0)&&ids.length===new Set(ids).size;
    const book=t.registrations,d=t.delYouth;
    if(book!==undefined&&(!book||!Number.isInteger(book.year)||book.year>g.year||!unique(book.ids)||book.ids.length>26||
      !book.guests||Array.isArray(book.guests)||typeof book.guests!=="object"||
      Object.values(book.guests).some(n=>!Number.isSafeInteger(n)||n<0)))throw Error("Invalid season roster");
    if(d!==undefined&&(!d||!Number.isInteger(d.year)||d.year>g.year||!unique(d.opening)||!unique(d.retained)))
      throw Error("Invalid development eligibility");
  }
  for(const t of g.teams)if(t.importLog&&(!Number.isInteger(t.importLog.year)||!Array.isArray(t.importLog.ids)||
    !t.importLog.ids.every(x=>typeof x==="string")||new Set(t.importLog.ids).size!==t.importLog.ids.length))throw Error("Invalid licence log");
  validateMarket(g);
  refreshNhlHolds(g);
  validateReleaseClauses(g);
  validateTradeProtection(g);
  validateDeals(g);
  validateCalls(g);
  validateBenches(g);
  for(const t of g.teams)if(salaryTotal(t)>g.rules.cap){registerRoster(t,g.rules.cap);autoLines(t)}
  if(g.competition){
    // Migrate old equal-strength careers once, preserving individual development.
    const offset=g.teams[0].leagueRatingOffset;
    if(offset===undefined||!Number.isInteger(offset)||Math.abs(offset)>50||
        g.teams.some(t=>t.leagueRatingOffset!==offset))calibrateLeague(g.teams);
    rankTeams(g);
    if(g.phase==="offseason"&&!g.pyramid?.current)preparePromotion(g);
  }
  syncPlayerAges(g);
  restoreSplits(g);
  return g;
}
// Hockey Manager 27 uses a new database name, but legacy 26 careers are
// migrated non-destructively on first load. Never overwrite a newer save
// with an older copy if the previous database still exists.
const open = (name = "nhlm27") =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore("careers", { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

async function readGames(name: string): Promise<Game[]> {
  const db = await open(name);
  return new Promise((resolve, reject) => {
    const req = db.transaction("careers").objectStore("careers").getAll();
    req.onsuccess = () => {
      db.close();
      resolve(req.result as Game[]);
    };
    req.onerror = () => {
      db.close();
      reject(req.error);
    };
  });
}

async function writeGame(g: Game) {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("careers", "readwrite");
    tx.objectStore("careers").put(g);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  localStorage.setItem("nhlm27-last", g.id);
}

export async function listGames(): Promise<Game[]> {
  const current = await readGames("nhlm27");
  // On first startup after the rebrand, copy only career IDs that do not
  // already exist in the 27 database. Retain the old DB as a backup.
  const legacy = await readGames("nhlm26").catch(() => [] as Game[]);
  const present = new Set(current.map((game) => game.id));
  const missing = legacy.filter((game) => !present.has(game.id));
  if (!missing.length) return current;

  const db = await open();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("careers", "readwrite");
      const store = tx.objectStore("careers");
      missing.forEach((game) => store.add(game));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
  return [...current, ...missing];
}
function downloadCareer(g:Game,blob:Blob,ext:string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Hockey-Manager-27-${g.user}-${g.year}.${ext}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function exportGame(g:Game){
  downloadCareer(g,new Blob([JSON.stringify(g)],{type:"application/json"}),"json");
}
export async function exportArchive(g:Game){
  downloadCareer(g,await compressedCareer(g),"json.gz");
}

let saveQueue: Promise<void> = Promise.resolve();
export function saveGame(g: Game): Promise<void> {
  const snapshot = structuredClone(g);
  saveQueue = saveQueue.catch(() => {}).then(() => writeGame(snapshot));
  return saveQueue;
}
