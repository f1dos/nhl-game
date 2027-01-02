import type {Game,Player,Team} from "./types";
import {clubCost, firstTeamTarget, leagueBudget, roundMoney, wageRound} from "./europePay";

// KHL legal regulations, articles 57, 59 and 60. The database uses EUR
// millions at the fixed 90 RUB/EUR conversion of the opening data.
const euros=(rub:number)=>roundMoney(rub/90);
export const khlCap=(year:number)=>year<=2026?leagueBudget("KHL"):euros(1000);
export const khlFloor=(year:number)=>euros(year<=2026?525:600);
export function regulatedKhl(g:Game){
  return g.competition==="KHL"&&Math.abs(g.rules.cap-khlCap(g.year))<.000001;
}
export function annualKhlPay(p:Player){
  return clubCost(p)*(p.loan?p.loan.share/100:1);
}
export function khlPayroll(players:Player[]){
  return roundMoney(players.reduce((n,p)=>n+annualKhlPay(p),0));
}
export function khlTarget(g:Game,t:Team){
  return Math.min(g.rules.cap*.94,Math.max(firstTeamTarget(t,"KHL"),khlFloor(g.year)*1.13));
}
// A changing local market. The third pair in a small club is still paid
// for a third-pair job. Do not price everyone against the stars in Moscow.
export function khlRolePrice(t:Team,p:Player,base:number,year:number){
  const unit=(x:Player)=>x.pos==="G"?"G":x.pos==="D"?"D":"F";
  const skill=(x:Player)=>x.ovr-(x.formAdjustment??0);
  const position=unit(p);
  let above=0;
  for(const other of t.players)if(other.id!==p.id&&unit(other)===position){
    const gap=skill(other)-skill(p);
    above+=gap>0 ? 1 : gap===0 ? .5 : 0;
  }
  const slot=position==="G"?[.52,.245]:position==="D"?[.62,.39,.255]:[.64,.42,.29,.19];
  const band=slot[Math.floor(above/(position==="F"?3:position==="D"?2:1))]??.115;
  const age=p.age<=19 ? .45 : p.age<=21 ? .69 : p.age<=23 ? .9 : p.age>=37 ? .87 : 1;
  const projected=Math.min(1.18,Math.max(.94,firstTeamTarget(t,"KHL")/7.945));
  const rate=band*age*projected*(year>2026?1.05:1);
  // A role is indicative only. A replacement player cannot negotiate a
  // star wage just because the club is short of forwards in July.
  return wageRound(Math.min(1.1,Math.max(base,Math.min(base*1.95,base*.4+rate*.6))),"KHL");
}
export function preservesKhlPlan(g:Game,t:Team,change:number){
  if(t.id===g.user||!regulatedKhl(g)||change>=0||g.phase!=="regular")return true;
  return khlPayroll(t.players)+change>=khlFloor(g.year)-1e-6;
}

export type KhlSeason={
  year:number;
  samples:number;
  registrationGap:number;
  // Gross annual rates on matchdays for temporary recalls from the farm.
  // They accrue only during their stay, separately from regular contracts.
  assignmentSum?:number;
  // Sum of annual rates on league match days. Separate per club so a
  // traded player is not paid twice for an entire season.
  players:Record<string,{sum:number;games:number;first:string;last:string}>;
};
export type KhlFund={year:number;eligible:number;shortfall:number;fee:number;streak:number;previousFee?:number};
export function khlFundDue(t:Team,year:number){
  if(!t.khlFund)return 0;
  if(t.khlFund.year===year-1)return t.khlFund.fee;
  return t.khlFund.year===year?t.khlFund.previousFee??0:0;
}

export function sampleKhl(g:Game,t:Team,date:string,appearances:Record<string,number>|undefined){
  if(!regulatedKhl(g))return;
  if(t.khlSeason?.year!==g.year)t.khlSeason={year:g.year,samples:0,registrationGap:0,players:{}};
  const book=t.khlSeason;
  if(date<=g.year+1+"-01-25")
    book.registrationGap=Math.max(book.registrationGap,roundMoney(.9*khlFloor(g.year)-khlPayroll(t.players)));
  book.samples++;
  for(const p of t.players){
    const key="p:"+p.id;
    const line=book.players[key]??={sum:0,games:0,first:date,last:date};
    line.last=date;
    line.sum+=annualKhlPay(p);
    if((appearances?.[p.id]??0)>0)line.games++;
  }
  for(const p of t.farm??[]){
    if((appearances?.[p.id]??0)<=0||t.players.some(q=>q.id===p.id))continue;
    book.assignmentSum=(book.assignmentSum??0)+annualKhlPay(p);
  }
}
export function eligibleKhlPay(t:Team){
  const book=t.khlSeason;
  if(!book?.samples)return khlPayroll(t.players);
  let annual=book.assignmentSum??0;
  for(const line of Object.values(book.players))if(line.games>=3)annual+=line.sum;
  let exit=0;
  for(const b of t.terminations??[]){
    const line=book.players["p:"+b.playerId];
    if(b.model!=="khl"||b.year!==book.year||!line)continue;
    const since=new Date(line.first);
    since.setUTCMonth(since.getUTCMonth()+3);
    if(Date.parse(line.last)>=+since)
      exit+=b.payments.find(p=>p.year===book.year)?.cash??0;
  }
  return roundMoney(annual/book.samples+exit);
}
export function settleKhl(g:Game,t:Team){
  if(!regulatedKhl(g)||t.khlFund?.year===g.year||t.khlSeason?.year!==g.year)return;
  // Do not bill a partial season migrated in the middle of the schedule.
  if(t.khlSeason.samples!==t.record.gp||!t.record.gp)return;
  const eligible=eligibleKhlPay(t);
  const shortfall=Math.max(0,roundMoney(khlFloor(g.year)-eligible));
  const previous=t.khlFund?.year===g.year-1?t.khlFund.streak:0;
  const streak=shortfall>0?previous+1:0;
  // Charge the higher exposure once. Checking every round must not
  // multiply a single shortfall by the number of matchdays.
  const fee=roundMoney(Math.max(t.khlSeason.registrationGap,shortfall*(streak>1?1:.5)));
  t.khlFund={year:g.year,eligible,shortfall,fee,streak,previousFee:khlFundDue(t,g.year)};
}
export function validateKhl(g:Game){
  for(const t of g.teams){
    if(g.competition==="KHL")t.khlYear=g.year;
    else delete t.khlYear;
  }
  if(g.competition!=="KHL")return;
  if(g.year>2026&&g.rules.cap===leagueBudget("KHL"))g.rules.cap=khlCap(g.year);
  const valid=(n:number)=>Number.isFinite(n)&&n>=0;
  const count=(n:number)=>Number.isSafeInteger(n)&&n>=0;
  for(const t of g.teams){
    const b=t.khlSeason,f=t.khlFund;
    if(f!==undefined&&(!f||!count(f.year)||f.year>g.year||!count(f.streak)||!valid(f.fee)||
       !valid(f.shortfall)||!valid(f.eligible)||f.fee>khlFloor(f.year)||
       (f.previousFee!==undefined&&(!valid(f.previousFee)||f.previousFee>khlFloor(f.year-1)))))throw Error("Invalid KHL fund");
    if(b!==undefined&&(!b||!count(b.year)||b.year>g.year||!count(b.samples)||b.samples>100||
        !valid(b.registrationGap)||b.registrationGap>khlFloor(b.year)||!b.players||
        (b.assignmentSum!==undefined&&!valid(b.assignmentSum))||
        typeof b.players!=="object"||Array.isArray(b.players)||Object.entries(b.players).some(([k,p])=>
          !k.startsWith("p:")||!p||!valid(p.sum)||!count(p.games)||p.games>b.samples||
          !Number.isFinite(Date.parse(p.first))||!Number.isFinite(Date.parse(p.last))||p.first>p.last)))
      throw Error("Invalid KHL payroll");
  }
}
