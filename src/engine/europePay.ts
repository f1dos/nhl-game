import type {Game,Player,Team} from "./types";
import type {LeagueId} from "./worldRules";
import source from "../data/eurocap-2026-27.json";

// EuroCap 2026/27 (https://eurocaphockey.com/methodology.html), CC BY 4.0.
// The imported rows are denominated in whole euros. Keep the simulation's
// million-unit convention, EUR for Europe and USD for North America.
// Anchors in EUR thousands per season: floor, median, high-end asking price,
// typical first-team payroll and outer game budget. See docs/europe-pay.md.
type Market = readonly [number,number,number,number,number];
export const wageMarkets={
  KHL:   [14,  210, 1100, 7945, 10555.556],
  SHL:   [16,  128,  412, 4066, 5410],
  LIIGA: [10,   80,  370, 2996, 4580],
  ELH:   [10,  108,  392, 3751, 6750],
  NL:    [24,  198,  892, 7893,11700],
  DEL:   [14,   92,  455, 4267, 6900],
  ICE:   [ 9,   70,  295, 2755, 4850],
  SVK:   [ 6,   40,  169, 1522, 2520],
  EIHL:  [ 6,   28,  125, 1049, 1640],
  METAL: [ 5,   31,  118,  993, 1780],
  NED:   [0.1, 1.6, 12.5,   46,   97],
  VHL:   [3.5,  34,  147, 1020, 1940],
  HA:    [ 3, 21.5,   80,  621,  990],
  MESTIS:[1.2,  12,   56,  365,  702],
  MAXA:  [ 4,   26,  112,  768, 1410],
  SL:    [ 8,   62,  263, 1720, 3260],
  DEL2:  [ 7,   42,  135, 1438, 2360],
  ALPS:  [ 2,   20,   83,  569, 1050],
  SHL2:  [1.2,  12,   53,  367,  705],
  NIHL:  [1.5,  12,   45,  339,  635],
  DIV1:  [0.1, 1.4,   11,   39,   88],
  NED2:  [0.1, 0.6,  4.5,   17,   36],
} satisfies Record<string,Market>;
export const roundMoney=(n:number)=>Math.round(n*1e6)/1e6;
export const wageMin=(id:LeagueId)=>wageMarkets[id][0]/1000;
export const leagueBudget=(id:keyof typeof wageMarkets):number=>roundMoney(wageMarkets[id][4]/1000);
export const payStep=(id?:LeagueId)=>!id?0.01:wageMarkets[id][1]<5?.00001:wageMarkets[id][1]<50?.0001:.0005;
export function wageRound(n:number,id?:LeagueId){
  const step=payStep(id);
  return roundMoney(Math.round(n/step)*step);
}

type PayRow=[name:string,agreed:number,gross:number,basis:"Reported"|"Filed"|"High"|"Medium"|"Low"];
type SourceClub={slug:string,gross:number,roster:number,players:Record<string,PayRow>};
const snapshot=source as unknown as Record<string,SourceClub>;
export function originalPay(p:Pick<Player,"name"|"id"|"identitySource">){
  if(p.identitySource==="generated")return;
  const key=/^world-([A-Z0-9]+)-([A-Z0-9]+)-(\d+)$/.exec(p.id);
  if(!key)return;
  const [,league,club,index]=key;
  const entry=snapshot[club], pay=entry?.players[index];
  if(!pay||pay[0]!==p.name)return;
  return {club,league,slug:entry.slug,salary:pay[1]/1e6,cost:pay[2]/1e6,basis:pay[3]};
}
export function importedPay(p:Player){
  if(!p.euroOpening)return;
  const row=originalPay(p);
  return row&&row.salary===p.salary?row:undefined;
}

type Club=Pick<Team,"id"|"competition"|"arenaCapacity">;
export function firstTeamTarget(team:Club,id:LeagueId){
  const [, , ,typical,max]=wageMarkets[id];
  const known=snapshot[team.id];
  // Newly promoted clubs have a different wage market from the opening year.
  if(known&&known.gross/1000<=max&&known.gross/1000>=typical*.38)return known.gross/1e6;
  const seats=team.arenaCapacity||4500;
  const scale=Math.max(.68,Math.min(1.33,1+Math.log(seats/(typical>2000?7700:typical>700?4200:1900))*.29));
  return roundMoney(Math.min(max*.95,typical*scale)/1000);
}

export function payrollLimit(g:Game,team:Club){
  const id=g.competition;
  if(!id||id==="KHL"||g.rules.cap!==leagueBudget(id))return g.rules.cap;
  return Math.min(g.rules.cap,roundMoney(firstTeamTarget(team,id)*1.14));
}

export function localPay(id:LeagueId,relative:number,age:number,fit=1){
  const [low,regular,peak]=wageMarkets[id];
  const maturity=age<=19?.45:age<=21?.68:age<=23?.85:age>=37?.88:1;
  const progression=relative<0?Math.exp(relative*.22):Math.pow(1+relative*.085,1.96);
  const experience=maturity+(1-maturity)*Math.max(0,Math.min(1,relative/8));
  return Math.max(low/1000,Math.min(peak/1000,wageRound(regular/1000*progression*experience*fit,id)));
}

function contract(p:Player,amount:number){
  p.salary=amount;
  p.contractRemainingValue=roundMoney(amount*p.years);
}

// No rescaling of matched wages, even when the source roster differs.
// Distribute only the unassigned portion of a club's gross budget.
export function priceOpeningClub(team:Team,level:number){
  const id=team.competition!;
  const target=firstTeamTarget(team,id), floor=wageMin(id);
  const ceiling=wageMarkets[id][2]/1000;
  const weight=(p:Player)=>localPay(id,(p.seasonOpeningOverall??p.ovr)-level,p.age);
  let balance=target;
  const pending:Player[]=[];
  for(const p of [...team.players,...(team.farm??[])]){
    const row=originalPay(p);
    if(row&&row.league===id){
      p.euroOpening=true;
      contract(p,row.salary);
      balance-=row.cost;
    }else pending.push(p);
  }
  if(!pending.length)return;
  const raw=pending.map(p=>weight(p)*(team.players.includes(p)?1:.48));
  const total=raw.reduce((a,b)=>a+b,0);
  // Missing players may have left or arrived after the snapshot. Do not
  // award one replacement the wages of several absent stars.
  const proportional=snapshot[team.id]?Math.max(.5,Math.min(1.45,balance/total)):balance/total;
  pending.forEach((p,i)=>contract(p,wageRound(Math.max(floor,Math.min(ceiling,raw[i]*proportional)),id)));
}
// A move down a division activates a relegation clause. Keep term and
// ranking, but use the new league's wage scale. Promotion never cuts pay.
export function divisionWages(t:Team,to:LeagueId){
  const from=t.competition;
  if(!from||from===to||leagueBudget(to)>=leagueBudget(from))return;
  const factor=wageMarkets[to][1]/wageMarkets[from][1];
  const rescale=(amount:number)=>Math.min(wageMarkets[to][2]/1000,
    Math.max(wageMin(to),wageRound(amount*factor,to)));
  for(const p of [...t.players,...(t.farm??[])]){
    if(p.salary>0){
      delete p.euroOpening;
      contract(p,rescale(p.salary));
    }
    if(p.extension)p.extension.salary=rescale(p.extension.salary);
  }
}
export function localCover(p:Player,id:LeagueId,level:number){
  p.contractType="international";
  p.contractStatus="UFA";
  contract(p,localPay(id,p.ovr-level,p.age,.55));
}

export function transferScale(id?:LeagueId){
  return id?wageMarkets[id][1]/1700:1;
}

// Fixed conversion for a reproducible 2026/27 save, not a live FX quote.
export const usdPerEuro=1.10;
export function foreignDemand(g:Game,player:Player,domestic:number,prior:number,free:boolean){
  if(!g.competition || !prior)return domestic;
  // A move down several tiers shouldn't erase a player's previous earnings.
  // Age and contract status can justify a discount, especially for free agents.
  const share=free?(player.age>=35?.30:.58):(player.age>=35?.65:.88);
  return Math.max(domestic,wageRound(prior*share,g.competition));
}

export function clubCost(p:Player){
  return importedPay(p)?.cost??p.salary;
}
export function funds(n:number,context?:{competition?:string}|boolean){
  const euro=typeof context==="boolean"?context:!!context?.competition;
  if(!euro)return (n<0?"−":"")+"$"+Math.abs(n).toFixed(2)+"M";
  if(Math.abs(n)<.0000005)return "€0";
  return (n<0?"−":"")+"€"+Math.round(Math.abs(n)*1e6).toLocaleString("en-US");
}
