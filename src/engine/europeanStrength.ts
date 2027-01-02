import { czechSpread } from "./czechReference";
import observations from "../data/europe-form-2026-27.json";
import usage from "../data/slovak-lines-2026-27.json";
import { clamp } from "./random";
import { europeanSample, seniorProduction } from "./europeEvidence";
import type { Position } from "./types";

// One season, not a permanent franchise bonus. Coarse starting estimates
// relative to each domestic field; absent teams get a neutral prior.
// See docs/world-leagues.md for the source window and coverage.
const prior: Record<string,number> = {
  SAI:3, FHC:3, RBK:2, VLA:2, LHF:2, FBK:1, BIF:1, DIF:-1, LHC:-1, TIK:-1, HV7:-2, BJO:-2, MIF:0, ORE:-1,
  HCD:3, FRG:3, ZSC:2, GSH:2, LAU:1, HCL:1, SCR:0, EVZ:1, SCB:0, EHB:-1, KLO:-1, SCL:-1, HAP:-2, AJO:-3,
  LOK:3, MMG:3, AKB:3, AVG:3, DMN:2, CSK:2, AVT:1, SEV:1, NNT:1, SKA:1, SYU:1, SPM:1,
  TRA:1, DYN:1, NKH:0, SIB:-1, AMR:-1, BAR:-2, ADM:-2, LAD:-3, SOC:-3, DRG:-1,
  TAP:3, KOO:2, FSA:2, ILV:2, KAL:1, LUK:1, JYP:1, PEL:0, HPK:-1, TPS:-1, KAR:-1, JUK:-2, SPO:-3, JOK:-1, ASS:0, IFK:-1, KES:0,
  EBB:3, KEC:3, MAN:2, MUN:2, ERC:1, STR:1, FIS:1, WOB:-1, SWW:-1, IEC:-2, FRA:-2, KEV:-2, AUG:-1, NUE:-1,
  G99:3, KAC:2, RBS:2, HCP:2, HCB:1, OLL:1, PIV:-3, HCI:-2, MHC:-1, VSV:0, AVS:0, VIC:0, BWL:-1, FTC:-1,
  NIT:3, SBA:2, KOS:2, ZIL:1, POP:1, MIC:-1, ZVO:-1, TRE:-1, PRS:-2, BBY:0, LMI:-1, SNV:-1,
  BEL:3, CDF:2, NOT:2, SHE:2, MST:-1, FIF:-2, DUN:-2, GUI:0, GLA:0, COV:0,
  HER:3, HLV:2, ODE:1, ESB:1, ROD:-1, FRE:-1, AAL:0, RUN:-1, SON:-1,
  NIJ:2, AMS:1, HEE:1,
  LIF:2, KHC:2, BIK:2, MOD:1, AIK:1, SSK:1, VIK:-1, VRO:-2, IKO:1, NYB:0, AIS:0, MOR:0, OIK:-1, VIM:-1,
  YUG:3, MNK:3, NFT:2, KHI:2, RYA:1, GOR:1, CHL:1, DIZ:1, RUB:1, ZUR:-1, DSP:-1, ZVE:-1, OLP:-1, KRI:-1, TMB:-1,
  SIE:2, VIS:2, HCC:2, BAS:1, GDT:-1, ARO:-2, CHU:1, HCT:0, OLT:0, GCK:-1,
  JIH:3, KOL:2, SLA:2, ZLN:1, VSE:1, LTM:1, HAV:-1, FRM:0, TRB:0, TAB:-1, BSO:-1, PRE:-1,
  ECK:3, DRE:2, DEG:1, BIE:1, SBR:1, RVT:1, EBR:1, MEM:-1, LFX:0, EVL:0, EPC:-1, FRB:-1,
  IPK:2, KET:2, KVT:1,
  GHE:2, MER:1, SKL:2, HUM:2, ZIA:1, LEV:1,
  SWI:2, LEK:2, SHS:1, ES2:2, OD2:1, HJ2:1,
};

// Values are GP with points, or appearances with saves per thousand for a goalie.
// Club and exact roster name form the key. Unmatched records stay unknown.
const assignments=usage as Record<string,Record<string,number>>;
const observed=observations as Record<string,Record<string,number[]>>;
type Snapshot = {id:string;sample:number[];players:unknown[][]};
export function seniorGames(club:string,row:unknown[]){
  return observed[club]?.[String(row[0])]?.[0]??Number(row[10]??0);
}
type Skater = {index:number;pos:Position;years:number};
const mean=(a:number[])=>a.reduce((n,x)=>n+x,0)/Math.max(1,a.length);
export function evaluateField(clubs:Snapshot[],registration?:(club:string,index:number)=>string|undefined) {
  // Estimate the scoring environment within the league, not across divisions.
  const rates=[{gp:0,pts:0},{gp:0,pts:0}];
  let games=0,scoring=0;
  const samples=clubs.flatMap(c=>c.players.map((p,i)=>{
    const g=p[1]==="G";
    const record=observed[c.id]?.[String(p[0])];
    const id=registration?.(c.id,i);
    const extra=id?europeanSample(id,String(p[0]),g):undefined;
    const sheet=record??[Number(p[10]??0),Number(p[11]??0)];
    const senior=!g&&id?seniorProduction(id,String(p[0])):undefined;
    const complete=!!record||typeof p[11]==="number";
    const update=senior?.current;
    const current=update&&(!complete||update[0]>sheet[0])?update:sheet;
    // Two feeds can cover the same games. Never add overlapping GP.
    // The style feed may mix youth/affiliate scoring with senior numbers.
    // Only the goalie log identifies the actual league played.
    const useSeries=g && extra && extra.league===id?.split("-")[1] && (!record && p[11]==null);
    const [gp,value]=useSeries?[extra.gp,extra.value]:current;
    // Some team sheets contain only appearances. A missing points column
    // must not be interpreted as a full season without a point.
    const logged=!!useSeries || complete || !!update;
    if(!g && gp && logged){
      games+=gp;scoring+=value;
      const group=rates[Number(p[1]==="D")];
      group.gp+=gp;group.pts+=value;
    }
    return {club:c.id,i,g,gp,value,logged,extra,prior:senior?.prior,sv:g&&value>=500&&value<=1000?value:0};
  }));
  const pace=games ? clamp(scoring/games,.24,1.05) : .39;
  const byPlayer=new Map(samples.map(s=>[s.club+"-"+s.i,s]));
  const goalies=samples.filter(s=>s.sv && s.gp>=4);
  // A four-game reserve must not move the save benchmark as much as a starter.
  const averageSV=goalies.length ? goalies.reduce((n,s)=>n+s.sv*s.gp,0)/goalies.reduce((n,s)=>n+s.gp,0) : 905;
  const byRole=rates.map(({gp,pts},i)=>(pts+120*pace*(i ? .7 : 1.15))/(gp+120));
  const goalRate=mean(clubs.map(c=>(c.sample[1]+c.sample[2])/Math.max(1,c.sample[0])));
  const difference=(c:Snapshot)=>(c.sample[1]-c.sample[2])/Math.max(1,c.sample[0])*6/Math.max(3,goalRate);
  const sigma=Math.max(.65,Math.sqrt(mean(clubs.map(c=>difference(c)**2))));
  function player(c:Snapshot,p:Skater,variation:number) {
    const {gp,value,sv,logged,extra,prior}=byPlayer.get(c.id+"-"+p.index)!;
    // In the Slovak second division a team sheet gives deployment but not
    // individual points. It is intentionally weaker than full scoring data.
    const line=assignments[c.id]?.[String(c.players[p.index][0])];
    if(line) return (2.4-line)*1.75+variation*.21;
    const played=clamp(gp/Math.max(1,c.sample[0]),0,1);
    const age=p.years<22 ? (p.years-22)*.95 : -Math.max(0,p.years-36)*.5;
    const trust=gp/(gp+12);
    if(p.pos==="G"){
      // Pool rare starts with the league rate. In leagues without SV%
      // retain the workload signal, never manufacture a save percentage.
      const stopping=sv ? clamp((sv-averageSV)/4.3,-8,9)*gp/(gp+16) : 0;
      const workload=gp ? 5*(played-.4) : 0;
      return stopping+workload+age*(1-.65*trust)+variation*(sv ? .10 : gp ? .20 : .32);
    }
    const expected=byRole[Number(p.pos==="D")];
    // The prior absorbs a short scoring streak. Don't treat missing GP as a
    // scoreless season or equate a defenceman with a first-line forward.
    // Separate a productive blue line from the forward scoring environment.
    // The sample prior protects short call-ups and six-game schedules.
    // Discount last season but keep its full rate. Weight the two league
    // seasons separately so a player returning from injury keeps a baseline.
    // No penalty for a missing series, and no junior points in this signal.
    const priorWeight=prior?Math.min(.58,32/prior[0]):0;
    const weightedGames=(logged?gp:0)+(prior?.[0]??0)*priorWeight;
    const points=(logged?value:0)+(prior?.[1]??0)*priorWeight;
    const scale=p.pos==="D"?5.9:7.25;
    const impact=clamp((points-expected*weightedGames)/(weightedGames+12)*scale/Math.max(.22,expected*.52+pace*.48),-6,12);
    const availability=gp?2.45*(played-.65):0;
    const evidence=!extra||weightedGames>=15?0:
      clamp((extra.value-expected*extra.gp)/(extra.gp+22)*4/Math.max(.25,expected),-2.6,3.8)*
      (p.years<22?.32:p.years===22?.6:1)*(logged?1-trust:1);
    const observedTrust=Math.max(trust,weightedGames/(weightedGames+12));
    return impact+availability+age*(1-.68*observedTrust)+evidence+variation*(.34-.28*trust);
  }
  function team(c:Snapshot,core:{ovr:number;pos?:Position}[]){
    // Compare clubs at equal ice time. A large reserve list or a single
    // point leader should not outweigh the bottom six or the starting pair.
    const unit=(role:"G"|"D"|"F",size:number)=>{
      const grades=core.filter(p=>(p.pos==="G"||p.pos==="D"?p.pos:"F")===role)
        .map(p=>p.ovr).sort((a,b)=>b-a).slice(0,size);
      if(!grades.length)return 0;
      const top=grades.slice(0,size/2);
      return .68*mean(grades)+.32*mean(top);
    };
    const depth=.56*unit("F",12)+.28*unit("D",6)+.16*unit("G",2);
    const trust=c.sample[0]/(c.sample[0]+16);
    const recent=3.8*Math.asinh(difference(c)/sigma);
    // Previous finish is most informative before the league has played
    // many games. Unranked teams have a neutral prior.
    return trust*recent + (1-trust)*(prior[c.id]??0)*1.55 + .52*depth;
  }
  return {player,team};
}

// Put goal-heavy and low-scoring leagues on the same Extraliga scale.
// Re-centre only the unsaturated part of the distribution at the NHL limit.
export function relativeStrength(scores:number[],headroom:number, games=30) {
  const centre=mean(scores);
  const sd=Math.sqrt(mean(scores.map(x=>(x-centre)**2)));
  if(!sd || headroom<=0)return scores.map(()=>0);
  // Divisions with five or six observed games get a narrower spread.
  const scale=czechSpread*Math.sqrt(Math.min(1,(games+5)/23))/sd;
  const raw=scores.map(x=>(x-centre)*scale);
  let bias=0;
  for(let i=0;i<raw.length;i++){
    const adjusted=raw.map(x=>Math.min(x+bias,headroom));
    const sum=adjusted.reduce((a,b)=>a+b,0);
    if(Math.abs(sum)<1e-9)return adjusted;
    const free=adjusted.filter(x=>x<headroom).length;
    bias-=sum/Math.max(1,free);
  }
  return raw.map(x=>Math.min(x+bias,headroom));
}
