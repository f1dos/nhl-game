import type {Game,Player,Team} from "./types";
import {protectKhlWage} from "./khlWage";
import type {LeagueId} from "./worldRules";
import gateBook from "../data/division-attendance.json";
import source from "../data/eurocap-2026-27.json";

// EuroCap 2026/27 (https://eurocaphockey.com/methodology.html), CC BY 4.0.
// The imported rows are denominated in whole euros. Keep the simulation's
// million-unit convention, EUR for Europe and USD for North America.
// Anchors in local thousands (EUR or USD) per season: floor, median, high-end asking price,
// typical first-team payroll and outer game budget. See docs/europe-pay.md.
type Market = readonly [number,number,number,number,number];
export const wageMarkets={
  AHL:[60,91,380,2910,5200],
  ECHL:[13,22,45,540,700],
  LNAH:[3,13,48,410,660],
  PWHL:[37,56,120,1450,1660],
  QMJHL:[.6,2.4,6,71,120],
  OHL:[.6,2.4,6,71,120],
  WHL:[.6,2.4,6,71,120],
  NCAA:[3,23,70,640,1140],
  USHL:[.5,1.8,4,50,86],
  NOR:[4,37,145,1185,2100],
  NOR2:[.6,6,24,164,338],
  ERSTE:[4,22,85,735,1360],
  HUN:[4,22,85,735,1360],
  HUN2:[.1,1.6,9,47,105],
  ROU:[2,15,85,560,1360],
  BELR:[3,25,100,890,1640],
  BLR2:[.6,4,14,106,210],
  FRA:[6,38.5,160,1370,2200],
  FRA2:[1,11,45,337,580],
  KAZ:[3,27,118,942,1685],
  KAZ2:[.4,3,14,96,185],
  POL:[4,23,97,805,1480],
  POL2:[.2,2,12,74,168],
  // Part-time stipends and gross annual contracts, in thousands of euros.
  HTV:[.15,1.3,8.5,39,112],
  OBER:[3.5,21,76,595,1150],
  HET:[.8,8,35,234,465],
  OHLV:[1,11,55,390,880],
  LAT2:[.1,1.2,7,36,95],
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
  HA:    [ 3.5, 22,    80,  621,  990],
  MESTIS:[1.2,  12,   56,  365,  702],
  MAXA:  [ 4,   26,  112,  768, 1410],
  SL:    [ 8,   62,  263, 1720, 3260],
  DEL2:  [11.5,48.5, 156, 1438, 2360],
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

type Club=Pick<Team,"id"|"competition"|"arenaCapacity"|"accounts">;
type GateAnchor = {league:string;games:number;total:number;source:string};
export function homeSample(team:Pick<Team,"id"|"competition">) {
  const entry=(gateBook as Record<string,GateAnchor>)[team.id];
  if(entry&&entry.league===team.competition)return {...entry,average:Math.round(entry.total/entry.games)};
}
// These are game allowances for part-time and development players.
// Avoid quoting an amateur's support package as a reported salary.
export const developmentSupport=(id:LeagueId)=>["HTV","NED2","HUN2","DIV1","LAT2","BLR2","KAZ2","POL2"].includes(id);
export function wageBreakdown(t:Team){
  const first=t.players, depth=t.farm??[], all=[...first,...depth];
  const rows=all.map(p=>importedPay(p)).filter(row=>!!row);
  const gross=(players:Player[])=>roundMoney(players.reduce((n,p)=>n+clubCost(p),0));
  const documented=rows.filter(row=>row.basis==="Reported").length;
  return {first:gross(first),reserves:gross(depth),count:all.length,documented,
    estimates:rows.length-documented,simulation:all.length-rows.length,source:rows.length>0};
}
export function firstTeamTarget(team:Club,id:LeagueId){
  const [, , ,typical,max]=wageMarkets[id];
  const known=snapshot[team.id];
  // Newly promoted clubs have a different wage market from the opening year.
  if(known&&known.gross/1000<=max&&known.gross/1000>=typical*.38)return known.gross/1e6;
  // Tenant teams and junior sides can share a large rink without sharing its income.
  // A floor protects the sponsor/grant portion of the modelled budget.
  const gate=homeSample(team);
  if(gate&&gate.league===id&&(id==="HET"||id==="HUN2"||id==="HTV"||id==="OBER")){
    const typicalGate=id==="HET"?540:id==="OBER"?1650:id==="HTV"?175:155;
    const factor=Math.min(1.47,Math.max(.66,.62+.38*Math.pow(gate.average/typicalGate,.72)));
    return roundMoney(Math.min(.95*max,typical*factor)/1000);
  }
  if(developmentSupport(id)){
    const factor=team.id==="SIK"?.70:team.id==="OPO"?1.07:1;
    return roundMoney(typical*factor/1000);
  }
  const seats=team.arenaCapacity||4500;
  const scale=Math.max(.68,Math.min(1.33,1+Math.log(seats/(typical>2000?7700:typical>700?4200:1900))*.29));
  return roundMoney(Math.min(max*.95,typical*scale)/1000);
}

export function payrollLimit(g:Game,team:Club){
  const id=g.competition;
  if(!id || id==="KHL")return g.rules.cap;
  // A promotion review can address a partner division while the save
  // still carries the active league's rules. Preserve bespoke cap settings.
  const active = g.teams?.[0]?.competition;
  const cap = active && active !== id && g.rules.cap === leagueBudget(active)
    ? leagueBudget(id) : g.rules.cap;
  if (cap !== leagueBudget(id)) return cap;
  // A review changes the following club allocation, not the current
  // contracts or the rules of the other division after promotion.
  const decision=team.accounts?.closed;
  const adjustment=decision?.year===g.year-1&&decision.league===id?decision.adjustment:0;
  return Math.min(cap,roundMoney(firstTeamTarget(team,id)*(1.14+adjustment)));
}

export function localPay(id:LeagueId,relative:number,age:number,fit=1){
  const [low,regular,peak]=wageMarkets[id];
  // Interpolate the gross pay distribution (p10, p25, p50, p75, p90)
  // instead of treating a one-point OVR rise as a 17% raise for everyone.
  if(id==="HA"||id==="DEL2"){
    const values=id==="HA"?[low,13,16.5,22,28,38,peak]:[low,26,36,48.5,69.5,92.5,peak];
    const x=Math.min(6,Math.max(0,3+relative/4));
    const i=Math.min(5,Math.floor(x)), q=values[i]+(values[i+1]-values[i])*(x-i);
    const maturity=age<=19?.61:age<=21?.79:age<=23?.93:age>=37?.90:1;
    const fitAge=maturity+(1-maturity)*Math.max(0,Math.min(1,relative/10));
    return Math.max(low/1000,Math.min(peak/1000,wageRound(q*fit*fitAge/1000,id)));
  }
  const maturity=age<=19?.45:age<=21?.68:age<=23?.85:age>=37?.88:1;
  const progression=relative<0?Math.exp(relative*.22):Math.pow(1+relative*.085,1.96);
  const experience=maturity+(1-maturity)*Math.max(0,Math.min(1,relative/8));
  return Math.max(low/1000,Math.min(peak/1000,wageRound(regular/1000*progression*experience*fit,id)));
}

function contract(p:Player,amount:number){
  p.salary=amount;
  p.contractRemainingValue=roundMoney(amount*p.years);
}

// No proportional rescaling of matched wages. Apply the KHL first-team
// minimum to low-confidence estimates that are below the legal floor.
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
      if(id==="KHL")protectKhlWage(p,2026);
      balance-=Math.max(row.cost,p.salary);
    }else pending.push(p);
  }
  if(!pending.length)return;
  const raw=pending.map(p=>{
    const support=developmentSupport(id);
    const rosterFactor=team.players.includes(p)?1:support?.39:.48;
    const youthFactor=support&&p.identitySource==="generated"?.53:1;
    return weight(p)*rosterFactor*youthFactor;
  });
  const total=raw.reduce((a,b)=>a+b,0);
  // Missing players may have left or arrived after the snapshot. Do not
  // award one replacement the wages of several absent stars.
  const proportional=snapshot[team.id]?Math.max(.5,Math.min(1.45,balance/total)):balance/total;
  pending.forEach((p,i)=>{
    const limit=developmentSupport(id) && (p.age<19||p.identitySource==="generated") ?
      Math.min(ceiling,wageMarkets[id][1]/1000*1.35) : ceiling;
    contract(p,wageRound(Math.max(floor,Math.min(limit,raw[i]*proportional)),id));
    if(id==="KHL")protectKhlWage(p,2026);
  });
}
// A move down a division activates a relegation clause. Keep term and
// ranking, but use the new league's wage scale. Promotion never cuts pay.
export function divisionWages(t:Team,to:LeagueId){
  const from=t.competition;
  if(!from||from===to)return;
  if(leagueBudget(to)>=leagueBudget(from)){
    // At promotion the old contract remains in force. Lift only salaries
    // below the receiving division's minimum, including deferred renewals.
    const floor=wageMin(to);
    for(const p of [...t.players,...t.farm??[]]){
      if(p.salary>0&&p.salary<floor){
        delete p.euroOpening;
        contract(p,floor);
      }
      if(p.extension&&p.extension.salary<floor)p.extension.salary=floor;
    }
    return;
  }
  // Contractual cuts are tied to the destination budget as well as the
  // league median. A relegated professional club can otherwise spend its
  // entire regional allowance on 18 skaters and fail to register a team.
  const scale=wageMarkets[to][1]/wageMarkets[from][1];
  const wages=t.players.reduce((sum,p)=>sum+Math.max(p.salary,p.extension?.salary??0),0);
  const target=firstTeamTarget({...t,competition:to},to);
  const factor=wages>0?Math.min(scale,Math.max(0,target-wageMin(to)*Math.max(0,24-t.players.length))/wages):scale;
  const rescale=(amount:number)=>Math.min(wageMarkets[to][2]/1000,
    Math.max(wageMin(to),wageRound(amount*factor,to)));
  for(const p of [...t.players,...(t.farm??[])]){
    if(p.salary>0){
      // The one-time fee was paid at signature. A subsequent relegation
      // does not change it or the exit amount already agreed with the player.
      if(p.contractExtras)p.contractExtras.agreedSalary??=p.salary;
      delete p.euroOpening;
      contract(p,rescale(p.salary));
    }
    if(p.extension){
      if(p.extension.contractExtras)p.extension.contractExtras.agreedSalary??=p.extension.salary;
      p.extension.salary=rescale(p.extension.salary);
    }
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
  if(typeof context==="object"&&context.competition&&["AHL","ECHL","LNAH","PWHL","OHL","WHL","USHL","QMJHL","NCAA"].includes(context.competition))
    return (n<0?"−":"")+"$"+Math.round(Math.abs(n)*1e6).toLocaleString("en-US");
  if(!euro)return (n<0?"−":"")+"$"+Math.abs(n).toFixed(2)+"M";
  if(Math.abs(n)<.0000005)return "€0";
  return (n<0?"−":"")+"€"+Math.round(Math.abs(n)*1e6).toLocaleString("en-US");
}
