import { ageOnDate, careerDate } from "./playerAge";
import {graduateSchool} from "./academy";
import {signProspect, unsignedRights, entryQuote} from "./dealRules";
import {rookieThreshold} from "./proReadiness";
import { intakeOverall, seasonShare } from "./domesticBalance";
import {academyGrowth} from "./clubOperations";

import type { Game, Player, Position } from "./types";
import { RNG, clamp } from "./random";
import { seasonReviews } from "./seasonReview";
import { setPlayerOverall, resolveOpeningInjury } from "./ratings";
import { createPlayer } from "./database";
import { emptyStats } from "./types";
import { clearMatchForm } from "./performance";
import { tx } from "./text";
import {
  assignPotential,
  developmentAge,
  hashUnit,
  revisePotential,
} from "./potential";
import type { Team } from "./types";

interface DevelopmentContext {
  kind: "nhl" | "farm" | "prospect" | "free-agent";
  team?: Team;
  peers?:number;
}

/** Share of a full season's development the player's minutes allow. */
export function annualGamesPlayed(p: Player, season: number) {
  return p.stats.gp + (p.history.find((h) => h.year === season)?.stats.gp ?? 0);
}
export function iceTimeFactor(p: Player, context: DevelopmentContext, season: number) {
  const regular=p.history.find(h=>h.year===season&&!h.stage)?.stats;
  const gp=(regular?.gp??0)+p.stats.gp;
  const minutes=(regular?.toi??0)+p.stats.toi;
  // Imported seasons without any fixtures don't provide evidence of a
  // healthy scratch. Use the normal practice curve until there is a record.
  if(!gp && context.kind==="nhl" && context.team?.record.gp===0 && !p.injury && !p.injuryBurden)
    return .90;
  // Development is earned where the minutes were played. Being sent down
  // on the last day must not erase a whole season of first-team hockey.
  const share=seasonShare(context.team,context.team?.record.gp);
  const games=gp/Math.max(.15,share);
  const expected=p.pos==="G"?52:p.pos==="D"?19:16;
  const workload=minutes/Math.max(1,gp);
  const quality=clamp(workload/expected,0,1.08);
  const exposure=clamp(games/(p.pos==="G"?45:64),0,1);
  // Very heavy use makes extra minutes progressively less valuable.
  const strain=clamp((workload-expected*1.35)/10,0,.24);
  const experience=.24+exposure*(.23+.72*quality-strain);
  if (context.kind==="nhl")return experience;
  if (context.kind==="free-agent")return Math.max(.18,experience);
  // A junior who actually plays can grow faster than a healthy scratch.
  // Vary opportunities by season rather than permanently fixing an ID's fate.
  const bridge=.43+.42*hashUnit(`development-opportunity:${season}:${p.id}`);
  // Top picks get more junior responsibility, but first-team minutes
  // replace those reps. Never stack two full seasons or reward injury time.
  const pathway=p.draftOverall && p.age<=22 && p.pos!=="G" && !p.injury && !p.injuryBurden
    ? Math.max(0,1-(p.draftOverall-1)/80) * (context.kind==="prospect"?.23:.16) : 0;
  // A crowded junior depth chart is a poor proxy for pro ice time.
  // Middle and late picks gaining their first pro experience need time
  // to adapt. A regular shift or AHL assignment replaces this discount.
  const peers=context.kind==="prospect" && p.draftOverall && p.draftOverall>32 &&
    p.age<=21 ? context.peers??0 : 0;
  const congestion=Math.min(.18,peers*.06)*(1-exposure);
  return Math.max(experience,(bridge+pathway-congestion)*(1-.5*exposure));
}

function developSkills(p:Player,change:number,ageing:boolean){
  if(!change)return;
  // Shift the profile before restoring the weighted OVR. Age costs explosive
  // power before anticipation. Repetition develops specialist skills first.
  const a=p.attributes, goalie=p.pos==="G", defender=p.pos==="D";
  const specialist=goalie?["goaliePosition","reboundControl","decisions"]:
    defender?["firstPass","defensivePosition","blocking"]:
    p.pos==="C"?["passing","faceoffs","decisions"]:["offPuck","accuracy","puckControl"];
  const burst=goalie?["reflexes","glove"]:["acceleration","speed","stamina"];
  const add=(keys:string[],delta:number)=>{
    for(const k of keys)if(Number.isFinite(a[k]))a[k]=clamp(a[k]+delta,30,99);
  };
  if(ageing&&change<0){
    add(burst,-Math.min(3,-change));
    add(["decisions",goalie?"goaliePosition":"defensivePosition"],Math.min(2,-change));
  }else if(change>0){
    add(specialist,Math.min(change,2));
    if(p.age<22)add(burst,1);
  }
}

/** Age at which this player starts to decline (34–35). */
export function declineAge(p: Player) {
  return (
    34 + Math.floor(hashUnit(`decline:${p.id}`) * 2)
  );
}

/**
 * Yearly OVR change. Young players close a share of the gap to POT
 * (faster with minutes, intense training and good morale); veterans
 * decline from 34–35 at a per-player rate.
 */
export function annualGrowth(
  p: Player,
  modifier: number,
  iceTime: number,
  team: Team | undefined,
  r: RNG,
) {
  const a = developmentAge(p.age, p.pos);
  const gap = Math.max(0, p.potential - p.ovr);
  const start = declineAge(p);
  if (p.age >= start) {
    const years = p.age - start + 1;
    const pace = 0.7 + hashUnit(`decline-rate:${p.id}`) * 0.6;
    const decline = Math.round((0.5 + years * 0.35) * pace + r.next() * 0.8);
    return clamp(-decline + Math.max(0, modifier), -6, 0);
  }
  // Prime years: small swings; a good season can still add a point.
  if (a > 26) return clamp(r.int(-1, 1) + modifier, -3, gap);
  const rate = a <= 20 ? 0.24 : a <= 23 ? 0.22 : 0.16;
  const intensity = team?.trainingSchedule?.intensity;
  const training = intensity === "high" ? 0.1 : intensity === "low" ? -0.1 : 0;
  const morale = p.morale >= 75 ? 0.1 : p.morale <= 40 ? -0.15 : 0;
  const drive=clamp(((p.motivation??50)-50)*.002,-.07,.07);
  const expected = gap * rate * (iceTime + training + morale + drive) + modifier;
  const limit=a<=20?6:a<=23?5:3;
  return clamp(Math.round(expected + (r.next() - 0.5) * 1.5), -3, Math.min(gap,limit));
}
import { leagues } from "./worldRules";
import { localPlayerName } from "./names";
import { developmentAge as ageCeiling } from "./expandedRules";
import { localCover } from "./europePay";
import { playingLeague } from "./worldDatabase";
/** Retirement pressure for depth players after several whole seasons
 * out of professional hockey. This never forces unsigned picks, unsigned
 * young goalies or a player rehabbing an injury out of the game. */
export function marketExitChance(p:Player,level:number){
  const idle=p.unsignedSeasons??0;
  const age=p.age-(p.pos==="G"?2:0);
  if(age<29 || idle<3 || p.years || p.loan || p.injury || p.injuryBurden ||
      p.rightsThrough || p.ovr>=level-3 || p.potential>=level+1)return 0;
  const gap=clamp(level-p.ovr-3,0,14);
  return Math.min(.60,.05+.035*(age-29)+.055*(idle-3)+.011*gap);
}

export function ageWorld(g: Game, r: RNG) {
  g.freeAgents ??= [];
  g.retired ??= [];
  const reviewSeason = seasonReviews(g);
  const date = careerDate(g);
  const age = (p: Player, context: DevelopmentContext) => {
    if(context.kind==="free-agent" && !annualGamesPlayed(p,g.year-1) &&
       !p.injury && !p.injuryBurden && !p.years && !p.loan)
      p.unsignedSeasons=(p.unsignedSeasons??0)+1;
    else delete p.unsignedSeasons;
    clearMatchForm(p);
    const before = p.ovr;
    const previousSkills = context.team?.id === g.user ? {...p.attributes} : undefined;
    const potentialBefore = p.potential;
    const iceTime = iceTimeFactor(p, context, g.year - 1);
    const review = reviewSeason(p, context.team, context.kind === "nhl");
    const young = developmentAge(p.age, p.pos) <= 25;
    const ageing = p.age >= declineAge(p);
    const baseline = p.trainingStartOverall ?? p.ovr;
    const seasonStart = p.seasonOpeningOverall ?? baseline;
    const modifier = review.protectedSeason ? 1 : review.poor || review.injured ? -1 : 0;
    let growth = annualGrowth(p, modifier, iceTime, context.team, r);
    if (review.protectedSeason) {
      // Exceptional results can establish a new ceiling, including for prime-age stars.
      growth = Math.max(growth, ageing ? 0 : review.elite ? (young ? 3 : 1) : young ? 2 : 0);
      if (young && review.elite && review.regular && growth < p.potential - baseline) growth++;
    } else if (review.poor || review.limited || review.injured) {
      growth = Math.min(growth, review.injured && review.limited ? -2 : -1);
    } else if (young && review.regular) {
      growth = Math.max(growth, Math.min(1, p.potential - baseline));
    }
    const archived = p.history.find(h => h.year === g.year - 1);
    const academy=context.kind==="farm"&&!review.injured?academyGrowth(g,p,context.team):0;
    let target = baseline + growth;
    if (growth >= 0) target = Math.max(p.ovr, target);
    if(academy&&target<p.potential)target=Math.min(p.potential,target+academy);
    if (review.protectedSeason) target = Math.max(target, before, archived?.ovr ?? 0);
    else if (review.poor || review.limited || review.injured) {
      // An archived regular-season rating excludes temporary form. A player
      // cannot gain a permanent point just by shaking off a playoff cold streak.
      target=Math.min(target,before-1,(archived?.ovr??before)-1);
    }
    if (review.belowRole && !review.protectedSeason) {
      const cupAllowance = review.cupSkater && p.age <= 28 && !review.injured;
      target = cupAllowance ? seasonStart : Math.min(target, seasonStart - 1);
    }
    if (archived && p.stats.gp > 0) p.history.push({year:g.year-1, stage:"playoffs", ovr:before, stats:{...p.stats}});
    // Do not stack an academy boost on top of a full year's ceiling.
    if(young && target>baseline)target=Math.min(target,Math.max(before,baseline+(review.elite?7:6)));
    // An award is evidence against declining this year, not a new ceiling
    // every spring. A breakout above the scouting range is much less likely
    // once the player is already dominant at this level.
    const level = g.competition ? leagues[g.competition].level : 76;
    const surplus = seasonStart - level;
    const breakout = review.elite && young && review.regular && surplus < 10 && !ageing;
    const ceiling = Math.max(before, potentialBefore + Number(breakout));
    if (target > before) {
      const rateLimit = surplus >= 13 ? 1 : surplus >= 9 ? 2 : surplus >= 6 ? 3 : 7;
      target = Math.min(target, ceiling, Math.max(before, seasonStart + rateLimit));
    }
    // The archived rating is earned regular-season progress, not a second
    // bonus. Restore it after removing temporary playoff form.
    if (review.protectedSeason && archived) target = Math.max(target, archived.ovr);
    developSkills(p,target-before,ageing);
    setPlayerOverall(p, clamp(target, 30, 99));
    p.age = ageOnDate(p, date, p.age + 1);
    p.trainingStartOverall = undefined;
    p.potential = Math.max(p.potential, Math.min(99, p.ovr));
    if (p.injury > 0) resolveOpeningInjury(p);
    p.openingAgeingTarget = undefined;
    const net = p.ovr - seasonStart;
    revisePotential(p, g.year, modifier, net);
    // Progress toward an existing projection consumes headroom. It cannot
    // automatically renew it, especially for established professionals.
    const revision = young && net > 0 && review.regular && review.protectedSeason
      ? (surplus < 6 ? 2 : surplus < 10 ? 1 : 0)
      : young && surplus < 6 && !review.poor && !review.injured && net >= 0 ? 1 : 0;
    p.potential = Math.max(p.ovr, Math.min(p.potential, potentialBefore + revision));
    p.seasonOpeningOverall = p.ovr;
    // Retain a small, testable explanation for our own players. Use regular
    // and playoff games only once, before the next season clears their stats.
    const changes = previousSkills && Object.keys(previousSkills)
      .map((key):[string,number] => [key, p.attributes[key] - previousSkills[key]])
      .filter(([,delta]) => delta !== 0)
      .sort((a,b) => Math.abs(b[1])-Math.abs(a[1]))
      .slice(0, 3);
    (p.developmentLog ??= []).unshift({
      ...(changes ? {review: {
        club:g.user, changes,
        games:(archived?.stats.gp??0)+p.stats.gp,
        minutes:(archived?.stats.toi??0)+p.stats.toi,
      }} : {}),
      year: g.year - 1,
      delta: net,
      reason: [review.reason || tx(g,"Обычный сезон","Steady season"), ageing && tx(g,"возрастная кривая","age curve")].filter(Boolean).join(" · "),
      ovrBefore: seasonStart,
      ovrAfter: p.ovr,
      ...(p.potential !== potentialBefore
        ? { potentialDelta: p.potential - potentialBefore }
        : {}),
    });
    p.developmentLog = p.developmentLog.slice(0, 8);
    p.stats = emptyStats();
    p.fatigue = 0;
    p.injury = 0;
    p.morale = 75;
    p.performanceForm = 0;
    p.injuryBurden = 0;
    p.motivation = clamp((p.motivation ?? 50) * 0.6 + 20, 20, 80);
  };
  const retired = (p: Player) =>
    p.age >= 40 || (p.age >= 36 && r.next() < 0.12 + (p.age - 36) * 0.08);
  const priorFreeAgents = [...g.freeAgents];
  for (const t of g.teams) {
    t.players.forEach((p) => age(p, { kind: "nhl", team: t }));
    const retiring = t.players.filter(retired);
    g.retired.push(...retiring.map((player) => ({ year: g.year, player })));
    t.players = t.players.filter((p) => !retiring.includes(p));
    t.farm ??= [];
    t.farm.forEach((p) => age(p, { kind: "farm", team: t }));
    const farmRetiring = t.farm.filter(retired);
    g.retired.push(...farmRetiring.map((player) => ({ year: g.year, player })));
    t.farm = t.farm.filter((p) => !farmRetiring.includes(p));
    t.prospects ??= [];
    const peers=new Map(t.prospects.map(p=>[p.id,g.competition?0:t.prospects!.filter(q=>
      q.id!==p.id && q.draftOverall && q.pos===p.pos && q.ovr>=p.ovr-1).length]));
    for(const p of t.prospects){
      const rights=unsignedRights(p);
      if(rights?.year===g.year) {
        // June picks have not played an extra season between the draft and camp.
        p.age = ageOnDate(p, date, Math.max(18, p.age));
      }else age(p,{kind:"prospect",team:t,peers:peers.get(p.id)});
    }
    for (const p of [...t.prospects].sort((a,b)=>b.ovr-a.ovr)) {
      const rights=unsignedRights(p);
      if((rights && rights.through<=g.year) || (!rights && p.age>=23)){
        delete p.releaseClause;
        delete p.tradeProtection;
        p.salary=p.years=p.contractRemainingValue=0;
        delete p.rightsThrough;
        delete p.holdoutUntil;
        t.prospects=t.prospects.filter(x=>x!==p);
        g.freeAgents.push(p);
        if(t.id===g.user)g.news.unshift(p.name+" · "+tx(g,"Истекли права на игрока","Draft rights expired"));
        continue;
      }
      if(g.competition || t.id===g.user || !p.draftOverall)continue;
      // Test readiness against a dressing spot, not one universal rating.
      // A goalie still needs to beat a backup, not merely a spare skater.
      const pro=p.ovr-(p.formAdjustment??0)>=rookieThreshold(t,p,g.year)
        && !entryQuote(g,t,p,"NHL").issue;
      const develop=p.age>=20 && (p.ovr>=60 || p.potential>=75 || rights?.through===g.year+1)
        && t.farm.filter(x=>x.years>1).length<26 && !entryQuote(g,t,p,"AHL").issue;
      if(pro || develop)signProspect(g,t.id,p.id,pro?"NHL":"AHL");
    }
  }
  priorFreeAgents.forEach((p) => age(p, { kind: "free-agent" }));
  const negotiating=new Set(g.freeAgentOffers?.filter(o=>o.status==="pending" || o.status==="countered").map(o=>o.playerId));
  const level=g.competition?leagues[g.competition].level:74;
  const retiring = g.freeAgents.filter(p=>retired(p) || (
    p.unsignedSeasons && !negotiating.has(p.id) &&
    hashUnit("last-market:"+g.year+":"+p.id)<marketExitChance(p,level)));
  g.retired.push(...retiring.map((player) => ({ year: g.year, player })));
  g.freeAgents = g.freeAgents.filter((p) => !retiring.includes(p));
  for (const player of g.juniorPlayers ?? []) age(player, { kind: "prospect" });
  g.juniorPlayers = (g.juniorPlayers ?? []).filter((p) => p.age <= 20);
  // Undrafted and overage players keep the open market supplied. Drafted players
  // now develop separately inside each club's prospect pipeline.
  const positions: Position[] = ["LW", "C", "RW", "D", "D", "G"];
  const entrantSurnames = new Set<string>();
  const source=g.competition?leagues[g.competition]:null;
  if(source)for(const t of g.teams)graduateSchool(g,t);
  // A graduate leaves this competition, not the sport. Replace the position
  // before the free-agent window so no club is short of eligible goalies.
  const limit=ageCeiling(g.competition);
  if(limit&&g.competition&&source){
    const league=g.competition;
    const outgoing=(p:Player)=>p.age>limit || (league==="NCAA"&&new Set(p.history.map(h=>h.year)).size>=4);
    g.freeAgents=g.freeAgents.filter(p=>!outgoing(p));
    for(const t of g.teams){
      const names:string[]=[];
      for(const list of [t.players,t.farm??[]]){
        for(const [i,old] of list.entries()){
          if(!outgoing(old))continue;
          names.push(old.name);
          const id=t.id+"-intake-"+g.year+"-"+old.number+"-"+(list===t.players?"a":"b")+i;
          const p=createPlayer(r,id,old.pos,source.level-4);
          p.nation=source.nation;
          p.name=localPlayerName(league,p.nation,id,entrantSurnames);
          p.age=league==="NCAA"?r.int(18,21):r.int(16,18);
          p.number=old.number;
          p.identitySource="generated";
          p.league=playingLeague(league);
          p.years=Math.min(2,limit-p.age+1);
          p.firstPaidSeason=g.year;p.contractExpiryYear=g.year+p.years;
          setPlayerOverall(p,intakeOverall(source.level,2*hashUnit(id+"-talent")-1,false));
          p.trainingStartOverall=p.seasonOpeningOverall=p.ovr;
          assignPotential(p);
          localCover(p,league,source.level);
          list[i]=p;
        }
      }
      if(names.length&&g.user===t.id)g.news.unshift(tx(g,"Выпускники","Graduating class")+" · "+names.join(", "));
    }
  }
  // Draft rights already release unsigned prospects into the same market.
  // Limit additional undrafted entrants when there is plenty of depth.
  const unsignedDepth = g.freeAgents.filter(p=>p.age<=25 && p.ovr>=50).length;
  // Graduates from club academies also enter this pool. When jobs are
  // scarce keep a smaller, rotating class of additional walk-ons.
  const clubs=g.teams.length;
  const localDepth=source?g.freeAgents.filter(p=>p.age<=25 && p.ovr>=source.level-8).length:0;
  const domesticIntake=limit ? clubs : clamp(clubs*5-localDepth,Math.ceil(clubs/4),clubs);
  const incoming=source?domesticIntake:clamp(240-unsignedDepth,24,120);
  for (let i = 0; i < incoming; i++) {
    const p = createPlayer(
      r,
      `entrant-${g.year}-${i}`,
      positions[i % positions.length],
      // Undrafted depth shares the junior talent scale. The top draft picks
      // should not be outnumbered by NHL-ready unsigned teenagers each year.
      source ? source.level-7 : 53, source?undefined:entrantSurnames,
    );
    // The unsigned pool includes older junior and college graduates.
    if(source&&g.competition){
      const team=g.teams[(i+(incoming<clubs?g.year:0))%clubs];
      p.nation=i%3?source.nation:p.nation;
      p.name=localPlayerName(g.competition,p.nation,p.id+team.id,entrantSurnames);
      p.league=playingLeague(g.competition);
      p.age=r.int(g.competition==="NCAA"?18:17,Math.min(21,ageCeiling(g.competition)??21));
      setPlayerOverall(p,intakeOverall(source.level,2*hashUnit(p.id+team.id+"-ability")-1,false));
      p.trainingStartOverall=p.seasonOpeningOverall=p.ovr;
      p.identitySource="generated";
      assignPotential(p);
    }else {
      p.age = r.int(20, 25);
      // The top tail of the undrafted intake includes older college
      // graduates. A 20-year-old walk-on usually needs a development year.
      if(p.age<=22 && p.ovr>63){
        const adjusted=63+Math.round((p.ovr-63)*(.52+.14*(p.age-20)));
        setPlayerOverall(p,adjusted);
        p.trainingStartOverall=p.seasonOpeningOverall=p.ovr;
      }
    }
    assignPotential(p);
    delete p.releaseClause;
    delete p.tradeProtection;
    p.years = 0;
    p.salary = 0;
    p.contractRemainingValue = 0;
    g.freeAgents.push(p);
  }
  g.news.unshift(
    tx(
      g,
      `${g.year}: ${incoming} новых игроков; ${g.retired.filter((x) => x.year === g.year).length} завершили карьеру.`,
      `${g.year}: ${incoming} new players; ${g.retired.filter((x) => x.year === g.year).length} retired.`,
    ),
  );
}
