import {recordLicences} from "./registration";
import {firstHome,legContext,type AggregateLeg} from "./worldRules";
import {withRotation,logGoalieUse} from "./creaseRotation";
import { campLineup } from "./preseason";
import { dateForRound } from "./season";
import { SpatialMatch } from "./spatialMatch";
import type { Game, Team } from "./types";

interface ClubFixture {
  date: string;
  home: string;
  away: string;
  kind: "preseason" | "regular" | "playoffs";
  eliminationRules: boolean;
  aggregate?: AggregateLeg;
}

export function nextClubFixture(g: Game): ClubFixture | undefined {
  return upcomingClubFixtures(g,1)[0];
}

// The dashboard, briefing and match entry must agree about the next game.
// Only announce a playoff fixture once the opponent and venue are known.
export function upcomingClubFixtures(g: Game, limit=5):ClubFixture[] {
  const calendar = g.calendar;
  if (!calendar || g.phase === "offseason" || limit<=0) return [];
  const involvesClub = (f: { home: string; away: string }) =>
    f.home === g.user || f.away === g.user;
  if (g.phase === "playoffs") {
    const series = g.bracket[g.playoffRound]?.find(s =>
      !s.winner && (s.a === g.user || s.b === g.user));
    if (!series) return [];
    const homeFirst = firstHome(g,series);
    const date = new Date(calendar.date + "T00:00:00Z");
    date.setUTCDate(date.getUTCDate() + calendar.day % 2);
    return [{ home: homeFirst ? series.a : series.b, away: homeFirst ? series.b : series.a,
      date: date.toISOString().slice(0, 10), kind: "playoffs", eliminationRules: true,
      aggregate:legContext(g,series,homeFirst?series.a:series.b) }];
  }
  const games:ClubFixture[]=[];
  for(const f of g.preseasonFixtures??[]){
    if(f.result || !involvesClub(f) || f.date<calendar.date)continue;
    games.push({home:f.home,away:f.away,date:f.date,kind:"preseason",
      eliminationRules:f.stage==="third"||f.stage==="final"});
  }
  let regular=0;
  for(const f of g.schedule){
    if(f.round<g.round || f.result || !involvesClub(f))continue;
    const date=dateForRound(g,f.round).toISOString().slice(0,10);
    if(date<calendar.date)continue;
    games.push({home:f.home,away:f.away,date,kind:"regular",eliminationRules:false});
    if(++regular===limit)break;
  }
  return games.sort((a,b)=>a.date.localeCompare(b.date)).slice(0,limit);
}

export function clubMatchTeams(g: Game, fixture: ClubFixture): [Team, Team] {
  const team = (id: string) => fixture.kind === "preseason" && id === g.user && g.preseason?.year === g.year
    ? campLineup(g, g.preseason)
    : g.teams.find(t => t.id === id)!;
  const pair: [Team,Team] = [withRotation(g,team(fixture.home),fixture), withRotation(g,team(fixture.away),fixture)];
  const side = fixture.home === g.user ? 0 : 1;
  const coverage = g.matchCoverage;
  if (coverage?.date === fixture.date && coverage.opponent === pair[1-side].id)
    pair[side] = {...pair[side], tactics:{...pair[side].tactics, markPlayer:coverage.target}};
  const prep = g.matchPreparation;
  if (prep?.date === fixture.date && prep.opponent === pair[1-side].id)
    pair[side] = {...pair[side], tactics:{...pair[side].tactics, benchOpening:{
      plan:prep.plan,message:prep.talk?.message,
      ...(prep.points && {points:prep.points}),
      ...(side===0 && prep.counter && {counter:prep.counter}),
    }}};
  return pair;
}

export function createClubMatch(home: Team, away: Team, seed: number, eliminationRules: boolean, recordReplay: boolean, aggregate?:AggregateLeg) {
  return new SpatialMatch(home, away, seed, eliminationRules, {
    presentation: true, openingDraw: true, clockRate: 2, recordReplay,aggregate,
  });
}

export function applyClubMatch(g: Game, match: SpatialMatch, preseason: boolean) {
  if (!preseason)
    for (const team of match.teams) {
      const index = g.teams.findIndex(t => t.id === team.id);
      const normalStarter=g.teams[index].goalie;
      const savedPlan=g.teams[index].tactics;
      const date=g.calendar?.date;
      if(team.matchSelection){
        const original=g.teams[index];
        const played=new Map(structuredClone(team.players).map(p=>[p.id,p]));
        original.players=original.players.map(p=>played.get(p.id)??p);
        original.farm=original.farm?.map(p=>played.get(p.id)??p);
        original.tactics=structuredClone(team.tactics);
        recordLicences(original,g.year,team.players);
      }else g.teams[index] = structuredClone(team);
      const club=g.teams[index];
      if(team.id!==g.user)club.tactics=savedPlan;
      delete club.creaseLoad;
      const sheet=match.result.deployment;
      if(date && sheet){
        for(const p of club.players){
          const minutes=match.result.iceMinutes?.[p.id]??0;
          if(p.pos==="G" && minutes>0)logGoalieUse(p,{
            date,minutes,shots:sheet.shotsFaced?.[p.id]??0,start:sheet.starters.includes(p.id)
          });
        }
        // Neither a night off nor a mid-game change demotes the regular starter.
        if(club.players.some(p=>p.id===normalStarter && !p.injury && p.pos==="G"))club.goalie=normalStarter;
      }
      delete g.teams[index].tactics.markPlayer;
      delete g.teams[index].tactics.benchOpening;
    }
  if(g.netBookings && g.calendar)g.netBookings=g.netBookings.filter(b=>b.date>g.calendar!.date && b.club===g.user);
  g.seed = match.rng.seed;
  return structuredClone(match.result);
}

export function quickClubMatch(g: Game, fixture: ClubFixture) {
  const [home, away] = clubMatchTeams(g, fixture);
  const match = createClubMatch(home, away, g.seed, fixture.eliminationRules, false,fixture.aggregate);
  while (!match.done) {
    if (match.intermission) match.resume();
    match.step();
  }
  return applyClubMatch(g, match, fixture.kind === "preseason");
}
