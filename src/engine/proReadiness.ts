import type { Player, Team } from "./types";

type Unit = "F" | "D" | "G";
const unit=(p:Player):Unit=>p.pos==="D" || p.pos==="G" ? p.pos : "F";
const level=(p:Player)=>p.ovr-(p.formAdjustment??0);

// An ELC and an NHL job are different decisions. The night before contracts
// roll over, an expiring player with an agreed extension still owns his spot.
// In camp, all signed players are competing for opening-night jobs.
export function rookieThreshold(t:Team,p:Player,year:number,camp=false){
  const u=unit(p);
  const returning=t.players.filter(q=>q.id!==p.id && unit(q)===u &&
    (camp || q.years>1 || q.firstPaidSeason===year || q.extension?.start===year));
  const depth=returning.map(level).sort((a,b)=>b-a);
  const regular=depth[({F:12,D:6,G:2})[u]-1];
  if(u==="G")return Math.max(73,(regular??73)-1);
  const early=(p.draftOverall??999)<=16;
  const fellowRookies=returning.filter(q=>q.age<=22 && !q.history.some(
    h=>!h.stage && h.stats.gp>=25)).length;
  const pressure=Math.min(2,Math.max(0,fellowRookies-(u==="F"?1:0)));
  const proven=p.history.some(h=>!h.stage && h.stats.gp>=25);
  const target=p.age<=20?70:p.age===21?69:68;
  return Math.min(74,Math.max((regular??67)-1,
    target+pressure-Number(early&&p.age>=20)-Number(proven)*2));
}

// A healthy prospect in a crowded group benefits more from a full year
// on a scoring line in the minors than from sitting out as the 14th forward.
export function campFit(t:Team,p:Player,year:number){
  if(p.age>22 || !p.draftOverall || p.history.some(h=>!h.stage&&h.stats.gp>=25))return 0;
  const gap=rookieThreshold(t,p,year,true)-level(p);
  return Math.max(0,Math.min(5,gap));
}
