import defending from "../data/defending-clubs.json";
import type {Game} from "./types";

export type LastRun="champion"|"finalist";

// Never project results across competitions or across the real-world cutoff.
export function lastRun(g:Game,id:string):LastRun|undefined{
  const league=g.competition??"NHL";
  const history=g.history?.find(h=>h.year===g.year-1);
  if(history){
    if((history.league??"NHL")!==league)return;
    if(history.champion===id)return "champion";
    if(history.final?.[1]===id||history.final?.[4]===id)return "finalist";
    return;
  }
  if(g.year!==2026)return;
  const entry=defending[id as keyof typeof defending];
  if(entry?.[0]===league)return entry[1]===1?"champion":"finalist";
}
