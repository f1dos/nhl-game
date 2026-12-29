import type {Game,Team} from "./types";
import {leagueFirstRound,playoffLine,playoffPool,leagues} from "./worldRules";
import {standings} from "./season";

// Project the actual bracket. The KHL uses conferences and Dutch division
// winners play the other pool's runners-up. Clubs with a bye have no rival yet.
export function raceSnapshot(g:Game,team:Team){
  const id=g.competition!, league=leagues[id];
  const ranked=standings(g.teams);
  const table=playoffPool(team,ranked);
  const rank=table.findIndex(t=>t.id===team.id)+1;
  const preSplit=id==="HUN2"&&!team.split&&!team.legacyDraw;
  const {cutoff,direct}=preSplit?{cutoff:3,direct:3}:playoffLine(team);
  const remaining=g.schedule.filter(f=>!f.result && (f.home===team.id||f.away===team.id));
  const points=(t:Team)=>t.split?.points??t.record.pts;
  const ceiling=points(team)+remaining.length*league.points;
  const eliminated=!!team.postseasonBarred || rank>cutoff && !((id==="ROU"||id==="HUN2")&&!team.split)&&ceiling<points(table[cutoff-1]);
  const meeting=!preSplit && team.record.gp && g.phase==="regular" ?
    leagueFirstRound(id,ranked).find(s=>s.a===team.id || s.b===team.id) : undefined;
  const opponent=meeting && (meeting.a===team.id?meeting.b:meeting.a);
  const markers=(direct===cutoff?[cutoff]:[direct,cutoff]).map(place=>{
    // A club sitting on the cut line should see its cushion over first out.
    const ahead=rank<=place;
    const peer=table[ahead?place:place-1];
    const headToHead=peer?remaining.filter(f=>f.home===peer.id||f.away===peer.id).length:0;
    return {place,peer,headToHead,gap:peer?points(team)-points(peer):0};
  });
  return {rank,markers,remaining:remaining.length,ceiling,eliminated,opponent};
}

