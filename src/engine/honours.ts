import {seriesFormat} from "./worldRules";
import type {Game, Series, Team} from "./types";
import {orderTeams} from "./tableOrder";

export type CupFinal=[number,string,number,number,string];
type ClubRecord={code:string;name?:string;gp:number;pts:number;rank:number;w:number;l:number;ot:number;ties?:number;gf?:number;ga?:number};
export type ArchiveSeason={y:number;league?:string;champ?:string;final?:CupFinal|null;series?:CupFinal[];clubs:ClubRecord[]};
export type ClubYear={year:number;champion:string;points:number;league?:string;clubs?:ClubRecord[];final?:CupFinal;series?:CupFinal[]};

function archiveRound(g:Game,s:Series,i:number):CupFinal{
  const format=seriesFormat(g.competition,i);
  let [a,b]=s.wins;
  if(format==="aggregate"&&s.games.length===2){
    a=b=0;
    for(const match of s.games){
      const home=match.home===s.a?0:1;
      a+=match.goals[home];
      b+=match.goals[1-home];
    }
  }
  if(a===b&&s.tiebreak){
    if(s.tiebreak===s.a)a++;else b++;
  }
  return [i+1,s.a,a,b,s.b];
}

export function archiveFinal(g:Game,final:Series):ClubYear{
  return {
    year:g.year,champion:final.winner!,points:g.teams.find(t=>t.id===g.user)!.record.pts,
    league:g.competition??"NHL",
    clubs:orderTeams(g.teams).map(({id,record:r},i)=>({
      code:id,gp:r.gp,w:r.w,l:r.l,ot:r.otl,gf:r.gf,ga:r.ga,pts:r.pts,rank:i+1,
    })),
    series:g.bracket.flatMap((round,i)=>round.filter(s=>s.winner).map(s=>archiveRound(g,s,i))),
    final:[g.playoffRound+1,final.a,final.wins[0],final.wins[1],final.b],
  };
}

function validSeries(f:CupFinal,legacyLeague?:string){
  return Array.isArray(f)&&f.length===5&&typeof f[1]==="string"&&typeof f[4]==="string"&&
    f[1]!==f[4]&&[f[0],f[2],f[3]].every(n=>Number.isInteger(n)&&n>=0)&&f[0]>0&&(f[2]!==f[3]||
    // Old saves only kept wins for these two-leg ties, even after overtime.
    (f[2]===1&&((legacyLeague==="NL"&&f[0]<=2)||((legacyLeague==="EIHL"||legacyLeague==="NIHL")&&f[0]===1))));
}

export function validClubYear(h:ClubYear){
  if(!h||!Number.isInteger(h.year)||typeof h.champion!=="string")return false;
  if(h.league!==undefined && typeof h.league!=="string")return false;
  if(h.clubs!==undefined && (!Array.isArray(h.clubs)||h.clubs.some(c=>!c||typeof c.code!=="string"||
    ![c.gp,c.w,c.l,c.ot,c.pts,c.rank].every(Number.isFinite)||
    [c.gf,c.ga].some(x=>x!==undefined&&!Number.isFinite(x)))))return false;
  if(h.series!==undefined&&(!Array.isArray(h.series)||h.series.length>128||h.series.some(f=>!validSeries(f,h.league))))return false;
  const f=h.final;
  return f===undefined||validSeries(f)&&(f[2]>f[3]?f[1]:f[4])===h.champion;
}

// Archive keys reflect the season's club name. In particular the original
// Jets (WIN) are not the current franchise that moved from Atlanta.
const predecessors:Partial<Record<string,string[]>>={
  TOR:["TAN","TSP"],DET:["DCG","DFL"],DAL:["MNS"],CGY:["AFM"],
  NJD:["KCS","CLR"],CAR:["HFD"],COL:["QUE"],WPG:["ATL"],
};

export function clubSeasons(g:Game,t:Team,archive:ArchiveSeason[]){
  const code=t.id,league=g.competition??"NHL";
  const make=(year:number,source:"archive"|"save"|"current",record?:ClubRecord,champ?:string,final?:CupFinal|null,division=league as string,playoffs:CupFinal[]=[])=>{
    const seasonCode=record?.code??code;
    const atHome=final?.[1]===seasonCode;
    const series=final && (atHome||final[4]===seasonCode)?{
      opponent:atHome?final[4]:final[1],
      score:atHome?[final[2],final[3]]:[final[3],final[2]],
    }:undefined;
    // Archived rounds can be stored in reverse chronological order.
    const run=playoffs.filter(f=>f[1]===seasonCode||f[4]===seasonCode).sort((a,b)=>a[0]-b[0]).map(f=>{
      const first=f[1]===seasonCode;
      return {round:f[0],opponent:first?f[4]:f[1],wins:first?f[2]:f[3],losses:first?f[3]:f[2]};
    });
    return {year,source,record,division,series,run,won:champ===seasonCode};
  };
  const rows:ReturnType<typeof make>[]=[];
  const from=Math.min(g.year,...g.history.map(x=>x.year));
  for(const h of archive){
    if(g.competition ? !h.league||h.league==='NHL' : h.league&&h.league!=='NHL')continue;
    if(h.y>=from)continue;
    const club=h.clubs?.find(x=>x.code===code||predecessors[code]?.includes(x.code));
    if(club)rows.push(make(h.y,"archive",club,h.champ,h.final,h.league||league,h.series));
  }
  for(const h of g.history){
    const club=h.clubs?.find(x=>x.code===code);
    // The points in legacy saves are the GM's points, not the champion's.
    if(club||h.champion===code)rows.push(make(h.year,"save",club,h.champion,h.final,h.league||league,h.series));
  }
  if(!rows.some(r=>r.year===g.year)){
    const r=t.record;
    rows.push(make(g.year,"current",{code,gp:r.gp,w:r.w,l:r.l,ot:r.otl,gf:r.gf,ga:r.ga,pts:r.pts,rank:orderTeams(g.teams).findIndex(x=>x.id===code)+1}));
  }
  return rows.sort((a,b)=>b.year-a.year);
}
