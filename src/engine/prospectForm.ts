import { stableHash } from "./potential";
import { RNG } from "./random";
import type { DraftProspect } from "./types";

type Line = NonNullable<DraftProspect["stats"]>;

// Matchdays are spread over a model season. Imported totals do not carry
// game dates and must never be split up into invented individual outings.
function gamesToDate(p:DraftProspect, year:number, date:string, games:number){
  const college=p.league==="NCAA";
  const start=Date.UTC(year, college?9:8, college?4:18);
  const end=Date.UTC(year+1,2,college?7:22);
  const now=Date.parse(date);
  if(!Number.isFinite(now) || now<start)return 0;
  if(now>=end)return games;
  const phase=(stableHash("schedule:"+p.player.id)%1000)/1000;
  return Math.floor((now-start)/(end-start)*games+phase);
}

// Stable event allocation across games. Loading an old save, opening a
// player or simulating past several weeks cannot reroll the same month.
function lineThrough(t:Line,id:string,gp:number):Line{
  if(gp>=t.gp)return t;
  const share=gp/t.gp;
  const count=(key:string,total:number)=>{
    let n=0;
    const stream=new RNG(stableHash(key+":"+id));
    if(gp>0)for(let i=0;i<total;i++)
      if(stream.next()<share)n++;
    return n;
  };
  const line:Line={gp,g:count("g",t.g),a:count("a",t.a),modeled:true};
  if(t.minutes && t.shotsAgainst && t.goalsAgainst!==undefined){
    line.minutes=Math.round(t.minutes*share);
    line.shotsAgainst=Math.round(t.shotsAgainst*share);
    line.goalsAgainst=Math.min(line.shotsAgainst,count("ga",t.goalsAgainst));
  }
  return line;
}

export function prospectForm(p:DraftProspect,year:number,date:string){
  const full=p.stats;
  if(!full?.modeled || p.source==="real" || !full.gp)return {total:full};
  const gp=gamesToDate(p,p.statsYear??year,date,full.gp);
  const total=lineThrough(full,p.player.id,gp);
  if(gp<5)return {total};
  const earlier=lineThrough(full,p.player.id,gp-5);
  const shots=(total.shotsAgainst??0)-(earlier.shotsAgainst??0);
  const ga=(total.goalsAgainst??0)-(earlier.goalsAgainst??0);
  const last={g:total.g-earlier.g,a:total.a-earlier.a,
    saveRate:shots>0?1-ga/shots:undefined};
  return {total,last};
}

/** Compare production, not ratings. Use only a single position group,
 * league, season and source so a historical sample is never ranked
 * against an invented line. Tied players share a rank. */
export function draftPeerRank(pool:DraftProspect[],subject:DraftProspect,year:number,date:string){
  const position=(p:DraftProspect)=>p.player.pos==="G"?"G":p.player.pos==="D"?"D":"F";
  const group=position(subject);
  const rate=(t?:Line)=>{
    if(!t || t.gp<10)return;
    if(group==="G")return t.shotsAgainst && t.shotsAgainst>=150 && t.goalsAgainst!==undefined
      ? 1-t.goalsAgainst/t.shotsAgainst : undefined;
    return (t.g+t.a)/t.gp;
  };
  const mine=rate(prospectForm(subject,year,date).total);
  if(mine===undefined)return;
  let count=0,rank=1;
  for(const p of pool){
    if(p.league!==subject.league || position(p)!==group ||
        (p.statsYear??year)!==(subject.statsYear??year) ||
        !!p.stats?.modeled!==!!subject.stats?.modeled)continue;
    const other=rate(prospectForm(p,year,date).total);
    if(other===undefined)continue;
    count++;
    if(other>mine)rank++;
  }
  return count>=5?{count,rank,group}:undefined;
}
