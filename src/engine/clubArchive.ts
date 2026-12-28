import type {ArchiveSeason,CupFinal} from "./honours";

type Entry = [
  league:string,rank:number,pts:number,w:number,l:number,ot:number,ties:number,
  gf:number,ga:number,champion:0|1,rounds:[number,string,number,number][],
];

// Keep the historical data out of career saves and the startup bundle.
// Different tiers in the same country share club IDs after promotion.
export async function clubArchive(id:string,european:boolean):Promise<ArchiveSeason[]>{
  if(!european){
    const data=await import("../data/club-archive-nhl.json");
    return data.default as unknown as ArchiveSeason[];
  }
  const data=await import("../data/club-archive-europe.json");
  const rows=(data.default as unknown as Record<string,Record<string,Entry>>)[id];
  if(!rows)return [];
  return Object.entries(rows).map(([year,r])=>{
    const [league,rank,pts,w,l,ot,ties,gf,ga,won,games]=r;
    const series=games.map(([round,opponent,a,b]):CupFinal=>[round,id,a,b,opponent]);
    const final=series.find(s=>s[0]===4);
    return {y:Number(year),league,champ:won?id:final?.[4],series,final,
      clubs:[{code:id,gp:w+l+ot+ties,rank,pts,w,l,ot,ties,gf,ga}]};
  });
}
