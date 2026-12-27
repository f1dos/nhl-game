// The archive stores one row per team. A trade must not split one season
// into separate bars or count a full-season total twice.
export type ArchiveStats=[number,number,number,number,number|null,number|null,number|null,number|null,number|null];
export type ArchiveSplit=[number,string,...ArchiveStats];
export type TrendSeason={year:number;clubs:string[];gp:number;goals:number;assists:number;points:number;wins:number|null;shutouts:number|null;primary:string};
export function careerTrend(splits:ArchiveSplit[]):TrendSeason[] {
  const rows=new Map<number,TrendSeason>();
  const games=new Map<number,number>();
  for (const [year,club,gp,g,a,p,,w,,,so] of splits) {
    const row=rows.get(year)??{year,clubs:[] as string[],gp:0,goals:0,assists:0,points:0,wins:0,shutouts:0,primary:club};
    row.clubs.push(club);
    row.gp+=gp;
    row.goals+=g;
    row.assists+=a;
    row.points+=p;
    row.wins=w==null||row.wins===null?null:row.wins+w;
    row.shutouts=so==null||row.shutouts===null?null:row.shutouts+so;
    if(gp>(games.get(year)??-1)){
      row.primary=club;
      games.set(year,gp);
    }
    rows.set(year,row);
  }
  return [...rows.values()].sort((a,b)=>a.year-b.year);
}

