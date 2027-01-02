import type {Game,Series,Team} from "./types";

// ICEHL 2026/27. The seventh seed picks from 9/10. In the quarterfinal
// round seeds 1–3 choose in order. Seed 4 is protected and plays the remainder.
// CPU clubs look for weaker opponents, factoring in absences and goal margin.
function opponentCost(team:Team){
  const r=team.record;
  const injuries=team.players.filter(p=>p.injury>0&&p.ovr>=(team.strengthRating??67)).length;
  return r.pts+.18*(r.gf-r.ga)-Math.min(4,injuries)*1.6;
}
export function iceDraw(hosts:Team[],pool:Team[]):Series[]{
  const available=[...pool].reverse().sort((a,b)=>opponentCost(a)-opponentCost(b));
  return hosts.map((team,i)=>({a:team.id,b:available[i].id,wins:[0,0],games:[]}));
}
export function pendingIcePick(g:Game){
  if(g.competition!=="ICE"||g.phase!=="playoffs"||g.playoffRound>1||g.managerEmployment?.status==="fired")return;
  const round=g.bracket[g.playoffRound];
  if(!round||round.length!==(g.playoffRound===0?2:4)||round.some(s=>s.winner||s.games.length||s.wins.some(Boolean)))return;
  const index=round.findIndex(s=>s.a===g.user);
  if(index<0||index>=round.length-1||round[index].picked)return;
  const pool=round.slice(index).map(s=>g.teams.find(t=>t.id===s.b)!);
  if(pool.some(t=>!t)||new Set(pool).size!==pool.length)return;
  return {index,pool};
}
export function chooseIceOpponent(g:Game,opponent:string){
  const pick=pendingIcePick(g);
  if(!pick||!pick.pool.some(t=>t.id===opponent))throw Error("Unavailable ICE playoff opponent");
  const round=g.bracket[g.playoffRound];
  const ours=round[pick.index];
  const old=ours.b;
  // Preserve all picks made earlier. Clubs after the manager re-evaluate
  // the remaining pool in the same preference order as on auto-sim.
  const next=pick.pool.filter(t=>t.id!==opponent);
  ours.b=opponent;
  ours.picked=true;
  for(let i=0;i<next.length;i++)round[pick.index+1+i].b=next[i].id;
  if(old!==opponent){
    if(g.matchCoverage?.opponent===old)delete g.matchCoverage;
    if(g.netBookings)g.netBookings=g.netBookings.filter(b=>b.club!==g.user||b.opponent!==old);
  }
}
