import production from "../data/style-samples-2026-27.json";
import usage from "../data/goalie-usage-2026-27.json";
import productionBySeason from "../data/europe-production-2025-27.json";
import { clamp } from "./random";

// Only the original registration number AND name identify a stat line.
// Missing shots, minutes or assists are unknown. GP on its own is not a zero.
const skaters = production as Record<string,(string|number|null)[]>;
const keepers = usage as Record<string,(string|number|null)[]>;
type SeasonSample=[gp:number,points:number,sourcePage:number];
const seniorBook=productionBySeason as unknown as Record<string,[string,SeasonSample|null,SeasonSample|null]>;
export function seniorProduction(id:string,name:string){
  const row=seniorBook[id];
  if(row?.[0]===name)return {prior:row[1],current:row[2]};
}
export function europeanSample(id:string,name:string,goalie:boolean) {
  const row=goalie?keepers[id]:skaters[id];
  if(!row || row[0]!==name)return;
  if(goalie){
    const [,league,year,gp,,sv,minutes,saves]=row;
    if(!gp || !Number.isFinite(sv) || Number(sv)<.65 || Number(sv)>1 || Number(year)<2024)return;
    // Do not turn two backup appearances into two full starts.
    const exposure=Math.min(Number(gp),Number(minutes)>0?Number(minutes)/60:Number(gp),
      Number(saves)>0?Number(saves)/Number(sv)/28:Number(gp));
    return {gp:exposure,value:Number(sv)*1000,league:String(league),year:Number(year)};
  }
  const [,games,goals,assists]=row;
  if(!games || goals==null || assists==null || Number(assists)<0)return;
  return {gp:Number(games),value:Math.max(0,Number(goals))+Number(assists),league:id.split("-")[1],year:2026};
}

const leagueSaves=new Map<string,{n:number,total:number}>();
for(const row of Object.values(keepers)){
  const key=String(row[1]), sv=Number(row[5]);
  if(sv<.65||sv>1||!Number.isFinite(sv))continue;
  const n=Math.min(Number(row[3]),Number(row[6])>0?Number(row[6])/60:Number(row[3]));
  if(!(n>0))continue;
  const group=leagueSaves.get(key)??{n:0,total:0};
  group.n+=n; group.total+=sv*1000*n;leagueSaves.set(key,group);
}
export function importedKeeper(id:string,name:string,level:(code:string)=>number|undefined){
  const sample=europeanSample(id,name,true);
  if(!sample||sample.league===id.split("-")[1])return;
  const group=leagueSaves.get(sample.league);
  if(!group)return;
  const avg=(group.total+905*75)/(group.n+75);
  const local=level(id.split("-")[1]),source=level(sample.league);
  const adjustment=local&&source?clamp(source-local,-7,4):/J$|U(18|20)|MHL|OHL|WHL|USHL/.test(sample.league)?-7:0;
  return clamp((sample.value-avg)/4.3+adjustment,-12,9)*sample.gp/(sample.gp+14);
}
