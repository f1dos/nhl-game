import polishRounds from "../data/polish-rounds.json";
import type { Game } from "./types";

const day=86400000;
// Home/away draws are generated. Only the boundaries come from the league
// calendars. Keep their weekdays in later years, including across leap years.
// The third field is a soft preference, not a ban on midweek fixtures.
const windows:Partial<Record<NonNullable<Game["competition"]>,[string,string,number[]]>>={
  KHL:["09-05","03-20",[]], VHL:["09-02","03-18",[]],
  SHL:["09-19","03-16",[2,4,6]],
  LIIGA:["09-01","03-23",[3,5,6]], MESTIS:["09-11","03-13",[3,5,6]],
  ELH:["09-15","03-05",[0,2,5]], MAXA:["09-09","02-20",[1,3,6]],
  NL:["09-15","03-01",[2,5,6]], SL:["09-17","02-20",[0,2,5]],
  DEL:["09-17","03-07",[0,2,5]], DEL2:["09-18","03-07",[0,2,5]],
  ICE:["09-18","02-28",[0,2,5]], EIHL:["09-12","04-04",[0,3,6]],
};
function aligned(year:number,monthDay:string,base:number) {
  const actual=Date.parse(year+"-"+monthDay);
  const target=Date.parse(base+"-"+monthDay);
  return actual+(((target-actual)/day%7+10)%7-3)*day;
}
const calendars=new WeakMap<Game,{key:string;times:number[]}>();
function regionalDates(g:Game,window:[string,string,number[]],round:number){
  const last=Math.max(1,g.schedule.at(-1)?.round??1);
  const b=g.internationalSeason;
  const pause=b?.year===g.year && b.breakStart && b.breakDays ? Date.parse(b.breakStart):0;
  const days=pause?b!.breakDays:0;
  const cup=g.europe?.spengler;
  const davos=cup?.year===g.year&&cup.groups.some(group=>group.some(id=>g.teams.some(team=>team.id===id)));
  const key=[g.competition,g.year,last,pause,days,davos].join("/");
  let times=calendars.get(g)?.key===key?calendars.get(g)!.times:undefined;
  if(!times){
    const start=aligned(g.year,window[0],2026);
    const end=aligned(g.year+1,window[1],2027);
    const holiday=Date.UTC(g.year,11,26);
    const available:number[]=[];
    for(let d=start;d<=end;d+=day){
      if(d>=pause && d<pause+days*day)continue;
      if(davos && d>=holiday && d<holiday+6*day)continue;
      available.push(d);
    }
    // Reserve room for all remaining rounds before preferring a typical
    // match night. Off-days are distributed on both sides of each break.
    const step=Math.min(2,Math.floor((available.length-1)/last));
    let previous=-step;
    times=[];
    for(let i=0;i<=last;i++){
      const ideal=i*(available.length-1)/last;
      const lo=previous+step, hi=available.length-1-(last-i)*step;
      let slot=Math.max(lo,Math.min(hi,Math.round(ideal)));
      if(i && i<last && window[2].length){
        const cost=(n:number)=>Math.abs(n-ideal)+(window[2].includes(new Date(available[n]).getUTCDay())?0:1.15);
        for(let n=Math.max(lo,Math.floor(ideal)-1);n<=Math.min(hi,Math.ceil(ideal)+1);n++)
          if(cost(n)<cost(slot))slot=n;
      }
      times.push(available[slot]);
      previous=slot;
    }
    calendars.set(g,{key,times});
  }
  const index=Math.min(last,Math.max(0,round));
  return new Date(times[index]+(round-index)*2*day);
}
function windowFor(g:Game){
  if(!g.competition||g.calendar?.seasonStart===g.year+"-10-07")return;
  return windows[g.competition];
}

// Extrapolate weekend slots, never historical scores. Old calendars retain
// their original opening dates and already played fixtures.
export function regionalOpener(g:Game) {
  const window=windowFor(g);
  if(window)return new Date(aligned(g.year,window[0],2026));
  const saturday=g.competition==="POL2"&&g.teams.length===5?19:
    g.competition==="HUN2"&&!g.teams[0]?.legacyDraw?26:0;
  if(!saturday)return;
  const start=new Date(Date.UTC(g.year,8,saturday));
  start.setUTCDate(saturday+(6-start.getUTCDay()+3)%7-3);
  return start;
}
export function dateForRound(g: Game, round = g.round) {
  const window=windowFor(g);
  if(window)return regionalDates(g,window,round);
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
