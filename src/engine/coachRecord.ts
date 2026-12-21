import {belongsTo,seasonOf} from "./clubForm";
import type {Game} from "./types";

/** The press feed rolls over during a season. Use the actual match
 * sheets so a busy media day cannot erase an earlier agreement. */
export function coachRecord(g:Game){
  const media=(g.clubMatchHistory??[]).flatMap(m=>{
    const p=m.mediaPledge;
    return p && p.club===g.user && belongsTo(m,g.user) && m.kind!=="preseason" &&
      seasonOf(m.date)===g.year && (p.status==="met" || p.status==="missed")?
      [{date:m.date,opponent:p.opponent,kept:p.status==="met",target:p.target,actual:p.actual}]:[];
  }).reverse();
  const room=(g.roleTrials??[]).filter(a=>a.club===g.user && a.year===g.year &&
    (a.status==="kept" || a.status==="broken"));
  const extra=(g.clubMatchHistory??[]).filter(m=>m.kind!=="preseason" && belongsTo(m,g.user) && seasonOf(m.date)===g.year)
    .flatMap(m=>m.entryReport?.[m.home===g.user?0:1]??[]).filter(e=>e.emptySeconds>0);
  return {media,room,pulls:extra.length,goals:extra.reduce((n,e)=>n+e.extraGoals,0),
    conceded:extra.reduce((n,e)=>n+e.againstGoals,0)};
}