import type { ClubMatch, Game, Result } from "./types";

export const seasonOf = (date: string) => Number(date.slice(0,4)) - Number(date.slice(5,7)<"09");
export const belongsTo = (m: ClubMatch, id: string) =>
  (!m.club || m.club===id) && (m.home===id || m.away===id);
export const opponentOf = (m: ClubMatch, id: string) => m.home===id ? m.away : m.home;

// The scoreboard includes shootout winners and empty-net goals. Neither
// belongs in the goalkeeper's denominator or goals against.
export function teamSaveFraction(r:Pick<Result,"home"|"away"|"events"|"shots">, side:number){
  const rival=side===0?r.away:r.home;
  let faced=r.shots[1-side],allowed=0;
  for(const e of r.events)if(e.team===rival && e.type==="goal"){
    if(e.emptyNet || /пустые ворота|empty.net goal/i.test(e.text))faced--;
    else allowed++;
  }
  return faced>0?Math.max(0,1-allowed/faced):undefined;
}

export function matchStats(m: Pick<ClubMatch,"shots"|"xg"|"pp"|"ppo">) {
  const { shots, xg, pp, ppo } = m;
  if (!shots || !xg || !pp || !ppo ||
    ![shots,xg,pp,ppo].every(pair=>Array.isArray(pair) && pair.length===2 && pair.every(n=>Number.isFinite(n) && n>=0))) return;
  return { shots, xg, pp, ppo };
}

// Only older records need a calendar lookup. Never join by team names alone
// (a playoff series can have four home games with the same two teams).
export function clubArchive(g: Pick<Game,"clubMatchHistory"|"user"|"schedule"|"bracket"|"preseasonFixtures">) {
  const games=(g.clubMatchHistory??[]).filter(m=>belongsTo(m,g.user)).reverse();
  if (games.every(m=>m.kind && matchStats(m))) return games;
  const key=(m: ClubMatch)=>[m.date,m.home,m.away,...m.goals].join("/");
  const available=new Map<string,ClubMatch>();
  function add(result: Result | undefined, kind: ClubMatch["kind"], date=result?.date) {
    if (!result || !date || (result.home!==g.user && result.away!==g.user)) return;
    const match={...result,kind,date};
    available.set(key(match),match);
  }
  for(const f of g.preseasonFixtures??[]) add(f.result,"preseason",f.date);
  for(const f of g.schedule) add(f.result,"regular");
  for(const round of g.bracket) for(const series of round) for(const game of series.games) add(game,"playoffs");
  return games.map(m=>{
    const found=available.get(key(m));
    if(!found || (m.kind && m.kind!==found.kind)) return m;
    return {...m, kind:found.kind, events:m.events??found.events, ...(matchStats(m)??matchStats(found))};
  });
}

// Both samples come from the same competition. Never mix exhibition or
// playoff totals into regular season rates, or count scheduled future games.
export function recentMatchup(g:Pick<Game,"schedule"|"user">, opponent:string) {
  const home:ClubMatch[]=[],away:ClubMatch[]=[],meetings:ClubMatch[]=[];
  const rounds=g.schedule.filter(f=>f.result && (f.home===g.user || f.away===g.user ||
    f.home===opponent || f.away===opponent)).sort((a,b)=>b.round-a.round);
  for (const {result} of rounds) {
    if(!result?.date || !matchStats(result)) continue;
    const match={...result,date:result.date};
    const ours=belongsTo(match,g.user),theirs=belongsTo(match,opponent);
    if(ours && home.length<5) home.push(match);
    if(theirs && away.length<5) away.push(match);
    if(ours && theirs) meetings.push(match);
  }
  return {home,away,meetings};
}

// Shootout attempts change the scoreboard but are not individual goals.
// With incomplete goal sheets the scorer ranking would be misleading.
export function scoringLead(games: ClubMatch[], id: string) {
  const scorers=new Map<string,{name:string;id?:string;goals:number}>();
  for(const game of games){
    if(!belongsTo(game,id)) continue;
    const us=game.home===id?0:1;
    const winningAttempt=game.so && game.goals[us]>game.goals[1-us];
    const goals=game.events?.filter(e=>e.type==="goal" && e.team===id)??[];
    if(goals.length!==game.goals[us]-Number(winningAttempt))return;
    for(const goal of goals){
      const key=goal.playerId || goal.player;
      const scorer=scorers.get(key)??{name:goal.player,id:goal.playerId,goals:0};
      scorer.goals++;
      scorers.set(key,scorer);
    }
  }
  const rank=[...scorers.values()].sort((a,b)=>b.goals-a.goals);
  if(!rank.length)return;
  return rank.filter(s=>s.goals===rank[0].goals);
}

export function clubForm(games: ClubMatch[], id: string) {
  let wins=0, losses=0, extra=0, gf=0, ga=0, closeLosses=0, tracked=0;
  let shotsFor=0, shotsAgainst=0, xgf=0, xga=0, pp=0, ppo=0, conceded=0, pko=0;
  for (const m of games) {
    if (!belongsTo(m,id)) continue;
    const us=m.home===id?0:1, them=1-us;
    gf+=m.goals[us];
    ga+=m.goals[them];
    if (m.goals[us]>m.goals[them]) wins++;
    else {
      if (m.so || m.ot) extra++;
      else losses++;
      if(m.goals[them]-m.goals[us]===1) closeLosses++;
    }
    const stats=matchStats(m);
    if(!stats) continue;
    tracked++;
    shotsFor+=stats.shots[us];
    shotsAgainst+=stats.shots[them];
    xgf+=stats.xg[us];
    xga+=stats.xg[them];
    pp+=stats.pp[us];
    ppo+=stats.ppo[us];
    conceded+=stats.pp[them];
    pko+=stats.ppo[them];
  }
  return {wins,losses,extra,gf,ga,closeLosses,tracked,shotsFor,shotsAgainst,xgf,xga,pp,ppo,conceded,pko};
}
