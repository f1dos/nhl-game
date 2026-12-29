import polishRounds from "../data/polish-rounds.json";
import type { Game } from "./types";

// Extrapolate weekend slots, never historical scores. Old calendars retain
// their original opening dates and already played fixtures.
export function regionalOpener(g:Game) {
  const saturday=g.competition==="POL2"&&g.teams.length===5?19:
    g.competition==="HUN2"&&!g.teams[0]?.legacyDraw?26:0;
  if(!saturday)return;
  const start=new Date(Date.UTC(g.year,8,saturday));
  start.setUTCDate(saturday+(6-start.getUTCDay()+3)%7-3);
  return start;
}
export function dateForRound(g: Game, round = g.round) {
  const start=regionalOpener(g);
  if(start){
    const last=polishRounds.length-1;
    const days=g.competition==="POL2"
      ? (polishRounds[round]?.offset??(round<0?round*4:polishRounds[last].offset+(round-last)*4))
      : 7*round+(round>=13?7:0);
    start.setUTCDate(start.getUTCDate()+days);
    return start;
  }
  const d = new Date(Date.UTC(g.year, 9, 7));
  d.setUTCDate(d.getUTCDate() + (g.competition ? g.competition==="ROU"?(round<14?Math.round(round*64/13):68+Math.round((round-14)*55/11)):Math.round(round*159/Math.max(1,g.schedule.at(-1)!.round)) : round * 2));
  // The mid-season international break pushes every later round back.
  const b = g.internationalSeason;
  if (
    b &&
    b.year === g.year &&
    b.breakStart &&
    b.breakDays &&
    d.toISOString().slice(0, 10) >= b.breakStart
  )
    d.setUTCDate(d.getUTCDate() + b.breakDays);
  // Put domestic fixtures after the six days in Davos, including in short leagues.
  const cup=g.europe?.spengler;
  if(cup?.year===g.year && d>=new Date(Date.UTC(g.year,11,26)) &&
    cup.groups.some(group=>group.some(id=>g.teams.some(team=>team.id===id))))
    d.setUTCDate(d.getUTCDate()+6);
  return d;
}

export function preseasonStart(g: Game) {
  const opening=regionalOpener(g);
  if(opening)return new Date(opening.getTime()-22*86400000).toISOString().slice(0,10);
  return g.year + (g.competition === "NED" ? "-09-01" : "-09-15");
}

export function defaultCalendarDate(g: Game) {
  return g.round === 0 ? preseasonStart(g) : dateForRound(g).toISOString().slice(0, 10);
}
