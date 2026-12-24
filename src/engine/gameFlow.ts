import type { Event, Result } from "./types";

export type FlowWindow={
  from:number; to:number; events:Event[];
  away:{shots:number; goals:number; xg:number};
  home:{shots:number; goals:number; xg:number};
};

export function gameFlow(result:Pick<Result,"home"|"away"|"events"|"ot"|"so"|"duration">) {
  const attempts=result.events.filter(e=>(e.type==="shot" || e.type==="goal") &&
    (e.team===result.home || e.team===result.away) && Number.isFinite(e.time) && e.time>=0);
  if(!attempts.length)return;
  // Match events are stamped at the end of a tick. The horn belongs to
  // the period just finished. Never turn a shootout into an overtime shot.
  const duration=Number.isFinite(result.duration)?result.duration:0;
  const length=attempts.reduce((end,e)=>Math.max(end,e.time),result.ot||result.so?Math.max(3601,duration):3600);
  // A damaged import must not allocate an unbounded timeline.
  if(length>24*3600)return;
  const xg=attempts.some(e=>e.xg && e.xg>0) &&
    attempts.every(e=>typeof e.xg==="number" && Number.isFinite(e.xg) && e.xg>=0);
  const windows:FlowWindow[]=Array.from({length:Math.ceil(length/300)},(_,i)=>({
    from:i*300,to:Math.min(length,(i+1)*300),events:[],
    away:{shots:0,goals:0,xg:0},home:{shots:0,goals:0,xg:0},
  }));
  for(const event of attempts){
    const bin=windows[Math.max(0,Math.ceil(event.time/300)-1)];
    const stat=event.team===result.home?bin.home:bin.away;
    bin.events.push(event);
    stat.shots++;
    if(xg)stat.xg+=event.xg!;
    if(event.type==="goal")stat.goals++;
  }
  const key=xg?"xg":"shots";
  const peak=Math.max(.001,...windows.flatMap(w=>[w.away[key],w.home[key]]));
  const spread=(w:FlowWindow)=>Math.abs(w.away[key]-w.home[key]);
  const most=windows.reduce((a,b)=>spread(b)>spread(a) ||
    (spread(b)===spread(a) && b.events.length>a.events.length) ? b : a);
  return {windows,key,peak,most} as const;
}

export type Stretch = {from:number;to:number;key:"xg"|"shots";away:number;home:number};
export function peakStretch(result:Result):Stretch|undefined {
  const flow=gameFlow(result);
  if(!flow)return;
  const {most:w,key}=flow;
  const rounded=(n:number)=>Math.round(n*100)/100;
  return {from:w.from,to:w.to,key,away:rounded(w.away[key]),home:rounded(w.home[key])};
}
