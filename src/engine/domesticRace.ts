import type {Game,Team} from "./types";
import {leagueFirstRound,playoffPlaces,leagues} from "./worldRules";
import {standings} from "./season";

// Project the actual bracket. The KHL uses conferences and Dutch division
// winners play the other pool's runners-up. Clubs with a bye have no rival yet.
export function raceSnapshot(g:Game,team:Team){
  const id=g.competition!, league=leagues[id];
  const ranked=standings(g.teams);
  const table=ranked.filter(t=>t.conference===team.conference);
  const rank=table.findIndex(t=>t.id===team.id)+1;
  const cutoff=playoffPlaces(id), direct=league.direct>0 && league.direct<cutoff ? league.direct : cutoff;
  const remaining=g.schedule.filter(f=>!f.result && (f.home===team.id||f.away===team.id));
  const ceiling=team.record.pts+remaining.length*league.points;
  const eliminated=rank>cutoff && ceiling<table[cutoff-1].record.pts;
  const meeting=team.record.gp && g.phase==="regular" ?
    leagueFirstRound(id,ranked).find(s=>s.a===team.id || s.b===team.id) : undefined;
  const opponent=meeting && (meeting.a===team.id?meeting.b:meeting.a);
  const markers=(direct===cutoff?[cutoff]:[direct,cutoff]).map(place=>{
    // A club sitting on the cut line should see its cushion over first out.
    const ahead=rank<=place;
    const peer=table[ahead?place:place-1];
    const headToHead=peer?remaining.filter(f=>f.home===peer.id||f.away===peer.id).length:0;
    return {place,peer,headToHead,gap:peer?team.record.pts-peer.record.pts:0};
  });
  return {rank,markers,remaining:remaining.length,ceiling,eliminated,opponent};
}

