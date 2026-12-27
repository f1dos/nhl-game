import observations from "../data/europe-form-2026-27.json";
import usage from "../data/slovak-lines-2026-27.json";
import { clamp } from "./random";
import type { Position } from "./types";

// One season, not a permanent franchise bonus. Coarse starting estimates
// relative to each domestic field; absent teams get a neutral prior.
// See docs/world-leagues.md for the source window and coverage.
const prior: Record<string,number> = {
  SAI:3, FHC:3, RBK:2, VLA:1, LHF:1, FBK:1, BIF:1, DIF:-1, LHC:-1, TIK:-1, HV7:-2, BJO:-2,
  HCD:3, FRG:3, ZSC:2, GSH:2, LAU:1, HCL:1, SCR:0, EVZ:1, SCB:0, EHB:-1, KLO:-1, HAP:-2, AJO:-3,
  LOK:3, MMG:3, AKB:3, AVG:3, DMN:2, CSK:2, AVT:1, SEV:1, NNT:1, SKA:1, SYU:1, SPM:1,
  TRA:1, DYN:1, NKH:0, SIB:-1, AMR:-1, BAR:-2, ADM:-2, LAD:-3, SOC:-3, DRG:-1,
  TAP:3, KOO:2, FSA:2, ILV:2, KAL:1, LUK:1, JYP:1, PEL:0, HPK:-1, TPS:-1, KAR:-1, JUK:-2, SPO:-3, JOK:-1,
  EBB:3, KEC:3, MAN:2, MUN:2, ERC:1, STR:1, FIS:1, WOB:-1, SWW:-1, IEC:-2, FRA:-2, KEV:-2, AUG:-1,
  G99:3, KAC:2, RBS:2, HCP:2, HCB:1, OLL:1, PIV:-3, HCI:-2, MHC:-1,
  NIT:3, SBA:2, KOS:2, ZIL:1, POP:1, MIC:-1, ZVO:-1, TRE:-1, PRS:-2,
  BEL:3, CDF:2, NOT:2, SHE:2, MST:-1, FIF:-2, DUN:-2,
  HER:3, HLV:2, ODE:1, ESB:1, ROD:-1, FRE:-1,
  LIF:2, KHC:2, BIK:2, MOD:1, AIK:1, SSK:1, VIK:-1, VRO:-2,
  YUG:3, MNK:3, NFT:2, KHI:2, RYA:1, GOR:1, CHL:1, DIZ:1, RUB:1,
  SIE:2, VIS:2, HCC:2, BAS:1, GDT:-1, ARO:-2,
  JIH:3, KOL:2, SLA:2, ZLN:1, VSE:1, LTM:1, HAV:-1,
  ECK:3, DRE:2, DEG:1, BIE:1, SBR:1, RVT:1, EBR:1, MEM:-1,
  IPK:2, KET:1, KVT:1,
};

// Values are GP with points, or appearances with saves per thousand for a goalie.
// Club and exact roster name form the key. Unmatched records stay unknown.
const assignments=usage as Record<string,Record<string,number>>;
const observed=observations as Record<string,Record<string,number[]>>;
type Snapshot = {id:string;sample:number[];players:unknown[][]};
type Skater = {index:number;pos:Position;years:number};
const mean=(a:number[])=>a.reduce((n,x)=>n+x,0)/Math.max(1,a.length);
export function evaluateField(clubs:Snapshot[]) {
  // Estimate the scoring environment within the league, not across divisions.
  const rates=[{gp:0,pts:0},{gp:0,pts:0}];
  let games=0,scoring=0;
  const samples=clubs.flatMap(c=>c.players.map((p,i)=>{
    const g=p[1]==="G";
    const [gp,value]=observed[c.id]?.[String(p[0])]??[Number(p[10]??0),Number(p[11]??0)];
    if(!g && gp){
      games+=gp;scoring+=value;
      const group=rates[Number(p[1]==="D")];
      group.gp+=gp;group.pts+=value;
    }
    return {club:c.id,i,g,gp,value,sv:g&&value>100?value:0};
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
    const {gp,value,sv}=byPlayer.get(c.id+"-"+p.index)!;
    // In the Slovak second division a team sheet gives deployment but not
    // individual points. It is intentionally weaker than full scoring data.
    const line=assignments[c.id]?.[String(c.players[p.index][0])];
    if(line) return (2.4-line)*1.5+variation*.35;
    const played=clamp(gp/Math.max(1,c.sample[0]),0,1);
    const age=p.years<22 ? (p.years-22)*.95 : -Math.max(0,p.years-36)*.5;
    const trust=gp/(gp+12);
    if(p.pos==="G"){
      const stopping=sv ? clamp((sv-averageSV)/5,-7,8)*trust : 0;
      const workload=gp ? 5*(played-.4) : 0;
      return stopping+workload+age*(1-.65*trust)+variation*(sv ? .18 : gp ? .34 : .53);
    }
    const expected=byRole[Number(p.pos==="D")];
    // The prior absorbs a short scoring streak. Don't treat missing GP as a
    // scoreless season or equate a defenceman with a first-line forward.
    // Separate a productive blue line from the forward scoring environment.
    // The sample prior protects short call-ups and six-game schedules.
    const impact=clamp((value-expected*gp)/(gp+12)*6/Math.max(.22,expected*.52+pace*.48),-6,11);
    const availability=gp?1.8*(played-.6):0;
    return impact+availability+age*(1-.68*trust)+variation*(.47-.36*trust);
  }
  function team(c:Snapshot,core:{ovr:number}[]){
    const recent=4.8*Math.tanh(difference(c)/sigma*.88);
    const trust=c.sample[0]/(c.sample[0]+22);
    const depth=mean(core.map(p=>p.ovr));
    return trust*recent + (1-trust)*(prior[c.id]??0)*1.48 + .55*depth;
  }
  return {player,team};
}

// Centre the league without applying a hidden team multiplier. Keep enough
// room under the European ceiling for the strongest clubs to differ.
export function relativeStrength(scores:number[],headroom:number) {
  const centre=mean(scores);
  const range=Math.max(0,...scores.map(x=>x-centre));
  const scale=range>headroom?headroom/range:1;
  return scores.map(score=>(score-centre)*scale);
}
