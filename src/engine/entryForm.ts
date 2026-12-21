import type {ClubMatch} from "./types";
import {belongsTo,opponentOf,seasonOf} from "./clubForm";
import type {EntryReport} from "./entryReport";

type Sample={date:string;opponent:string;home:boolean;goals:number[];us:EntryReport;them:EntryReport};
function valid(e?:EntryReport):e is EntryReport{
  return !!e && [e.controlled,e.carryChances,e.dumps,e.recovered,e.chipChances].every(n=>Number.isSafeInteger(n)&&n>=0) &&
    e.controlled>=e.carryChances && e.dumps>=e.recovered && e.recovered>=e.chipChances;
}
/** Use only the current competition, the current employer and actual game
 * sheets. Never fill gaps for games played before entry tracking existed. */
export function entryForm(history:ClubMatch[],id:string,year:number){
  const games:Sample[]=[];
  let stage:ClubMatch["kind"];
  for(let i=history.length-1;i>=0 && games.length<5;i--){
    const m=history[i];
    if(!belongsTo(m,id) || !m.kind || m.kind==="preseason" || seasonOf(m.date)!==year)continue;
    stage??=m.kind;
    if(m.kind!==stage)break;
    const side=m.home===id?0:1,us=m.entryReport?.[side],them=m.entryReport?.[1-side];
    if(!valid(us)||!valid(them))continue;
    games.push({date:m.date,opponent:opponentOf(m,id),home:side===0,
      goals:[m.goals[side],m.goals[1-side]],us,them});
  }
  return {games,stage};
}
export function entryRates(games:Sample[],side:"us"|"them"){
  const sum=(key:keyof EntryReport)=>games.reduce((n,g)=>n+g[side][key],0);
  const controlled=sum("controlled"),dumps=sum("dumps");
  return [
    [controlled,controlled+dumps],
    [sum("carryChances"),controlled],
    [sum("recovered"),dumps],
    [sum("chipChances"),dumps],
  ] as const;
}