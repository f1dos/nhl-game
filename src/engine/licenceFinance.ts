import {fixedCharge,rosterCharge} from "./cap";
import {baseSeats,gateBaseline,gateQuote,standardPrice} from "./clubOperations";
import {firstTeamTarget,roundMoney} from "./europePay";
import type {Game,Player,Team} from "./types";

// Money in millions of euros. FFHG CNSCG 2026/27 articles 4–5.
// The federation uses the more favourable of A and B. It does not award
// a flat allowance for signing five junior players in the summer.
type League="FRA"|"FRA2"|"SHL"|"HA"|"HET";
export function frenchPayroll(league:"FRA"|"FRA2",income:number,appearances:number,games:number){
  const top=league==="FRA";
  const a=Math.min(income*(top?.55:.50),top?.600:.300);
  const b=income*.40;
  const youth=games?Math.min(5,appearances/games)*.015:0;
  return {a:roundMoney(a),b:roundMoney(b),youth:roundMoney(youth),
    ceiling:roundMoney(Math.max(a,b)+youth),club:roundMoney(income*.67)};
}
export function swedishReview(league:"SHL"|"HA"|"HET",income:number,equity:number,year:number,lastWaiver?:number){
  const minimum=league==="HET"?.000001:roundMoney(.05*income);
  const shortfall=roundMoney(Math.max(0,minimum-equity));
  const waiver=shortfall>0&&(lastWaiver===undefined||year-lastWaiver>=5);
  return {minimum,shortfall,waiver,waiverYear:waiver?year:lastWaiver};
}
type Period={league:League;year:number;games:number;home:number;gate:number;pay:number;appearances:number};
type Statement={year:number;league:League;income:number;expenses:number;equity:number;adjustment:number;
  minimum:number;shortfall:number;waiverYear?:number;waiver:boolean;youth:number;ceiling:number;totalLimit:number};
export type Accounts={current?:Period;closed?:Statement};
const tracked=(id?:string):id is League=>!!id&&["FRA","FRA2","SHL","HA","HET"].includes(id);

export function sampleAccounts(g:Game,t:Team,players:Player[],minutes:Record<string,number>|undefined,
  opponent:string,home:boolean,postseason:boolean){
  const id=t.competition;
  if(!tracked(id))return;
  const books=t.accounts??={};
  if(books.current?.year!==g.year||books.current.league!==id){
    books.current={league:id,year:g.year,games:0,home:0,gate:0,pay:0,appearances:0};
  }
  const p=books.current;
  p.games++;
  p.pay+=rosterCharge(t.players)+fixedCharge(t);
  if(home){
    p.home++;
    // Same prices and attendance as the match ledger, with no second payment.
    p.gate+=gateQuote(g,opponent,postseason,undefined,t).income;
  }
  if(id==="FRA"||id==="FRA2")for(const q of players){
    if((minutes?.[q.id]??0)<=0)continue;
    const born=Number(q.birthDate?.slice(0,4))||q.birthYear||g.year-q.age;
    if(born>=g.year-22)p.appearances++;
  }
}

// Revenue other than gate receipts and non-player costs are estimates.
// Use a normal season's box office once, replacing it with observed gates
// over the year. Keep the forecast independent of the current salary bill.
export function licenceForecast(g:Game,t:Team):Statement|undefined{
  const id=t.competition;
  if(!tracked(id))return;
  const last=t.accounts?.closed;
  const row=t.accounts?.current;
  const period=row?.year===g.year&&row.league===id?row:undefined;
  const french=id==="FRA"||id==="FRA2";
  const target=firstTeamTarget(t,id);
  const home=g.schedule.reduce((n,f)=>n+Number(f.home===t.id),0);
  const usual=(gateBaseline(t)??baseSeats(t)*.83)*standardPrice(t)/1e6;
  const paid=period?.gate??0;
  const gate=paid/1e6+Math.max(0,home-(period?.home??0))*usual;
  const budget=Math.max(target/(french?.38:.34),home*usual*1.25);
  const income=roundMoney(budget-home*usual+gate);
  const expenses=roundMoney(period?.games?period.pay/period.games:rosterCharge(t.players)+fixedCharge(t));
  if(id==="FRA"||id==="FRA2"){
    const f=frenchPayroll(id,income,period?.appearances??0,period?.games??0);
    // Non-player wages are estimated separately from total operating costs.
    const shortfall=roundMoney(Math.max(0,expenses-f.ceiling,expenses+budget*.16-f.club));
    const adjustment=roundMoney(Math.min(.06,Math.max(-.105,(f.ceiling-target)*.35/target-.018-shortfall/target)));
    return {year:g.year,league:id,income,expenses,minimum:0,equity:0,shortfall,waiver:false,
      adjustment,youth:f.youth,ceiling:f.ceiling,totalLimit:f.club};
  }
  const preceding=last&&last.year===g.year-1&&["SHL","HA","HET"].includes(last.league)?last:undefined;
  const opening=preceding?.equity??budget*(id==="HET"?.045:.085);
  // Model only the cash retained in the hockey operation after reinvestment.
  const margin=income-budget+target-expenses;
  const equity=roundMoney(Math.min(income*.18,opening+Math.min(0,margin)+Math.max(0,margin)*.35));
  const result=swedishReview(id,income,equity,g.year,preceding?.waiverYear);
  const adjustment=result.shortfall>0?(result.waiver?-.055:-.105):Math.min(.04,Math.max(0,margin/target)*.25);
  return {year:g.year,league:id,income,expenses,equity,adjustment,...result,youth:0,ceiling:0,totalLimit:0};
}
// DEB Oberliga-Pool. Allocate in whole euros to conserve the fund.
// The game has no DEB academy certificates. Proxy their stars and points
// with academy investment and completed junior development work.
export function settleOberliga(g:Game){
  if(g.competition!=="OBER")return;
  const teams=g.teams.filter(t=>t.oberDevelopment?.year===g.year&&t.oberDevelopment.matches>0);
  if(!teams.length||teams.every(t=>t.oberDevelopment?.paidYear===g.year+1))return;
  const rows=teams.map(t=>{
    const pupils=t.school?.players??[];
    const level=t.id===g.user?g.operations?.levels.academy??0:0;
    const points=1+pupils.reduce((n,j)=>n+Math.min(j.gp,20)+Math.min(j.seniorAppearances??0,10),0);
    const stars=Math.min(5,1+Math.floor(points/370)+level);
    const fee=t.oberDevelopment!.maxForeign>=3?5000:0;
    return {t,points,stars,fee,award:0};
  });
  const total=rows.reduce((n,r)=>n+r.fee,0);
  const split=(amount:number,weight:(row:typeof rows[number])=>number)=>{
    const sum=rows.reduce((n,r)=>n+weight(r),0);
    if(sum<=0)return;
    let remaining=amount;
    const shares=rows.map(r=>{
      const exact=amount*weight(r)/sum,whole=Math.floor(exact);
      r.award+=whole;remaining-=whole;
      return {r,rest:exact-whole};
    }).sort((a,b)=>b.rest-a.rest||a.r.t.id.localeCompare(b.r.t.id));
    for(let i=0;i<remaining;i++)shares[i].r.award++;
  };
  split(total*.4,r=>r.stars);
  split(total*.4,r=>r.points);
  split(total*.2,r=>Number(!r.fee));
  for(const r of rows){
    const book=r.t.oberDevelopment!;
    book.paidYear=g.year+1;
    book.fee=r.fee/1e6;
    book.award=r.award/1e6;
  }
}
export function closeAccounts(g:Game){
  settleOberliga(g);
  for(const t of g.teams){
    if(!t.accounts?.current||t.accounts.closed?.year===g.year)continue;
    const report=licenceForecast(g,t);
    if(!report)continue;
    t.accounts={closed:report};
  }
}
export function validateAccounts(g:Game){
  const count=(n:number)=>Number.isSafeInteger(n)&&n>=0;
  for(const t of g.teams){
    const pool=t.oberDevelopment;
    if(pool!==undefined&&(!pool||!count(pool.year)||pool.year>g.year||!count(pool.matches)||!count(pool.maxForeign)||
      pool.maxForeign>3||pool.paidYear!==undefined&&(!count(pool.paidYear)||pool.paidYear>g.year||
        !(pool.fee===0||pool.fee===.005)||!Number.isFinite(pool.award)||pool.award!<0||pool.award!>.25)))
      throw Error("Invalid development fund");
    const a=t.accounts;
    if(a===undefined)continue;
    if(!a||typeof a!=="object"||Array.isArray(a))throw Error("Invalid club accounts");
    const p=a.current,r=a.closed;
    if(p!==undefined&&(!p||p.year!==g.year||p.league!==t.competition||!tracked(p.league)||
      ![p.games,p.home,p.gate,p.appearances].every(count)||p.home>p.games||p.appearances>p.games*22||
      !Number.isFinite(p.pay)||p.pay<0))throw Error("Invalid licence ledger");
    if(r!==undefined&&(!r||!count(r.year)||r.year>=g.year||!tracked(r.league)||
      typeof r.waiver!=="boolean"||r.waiverYear!==undefined&&(!count(r.waiverYear)||r.waiverYear>r.year)||
      ![r.income,r.expenses,r.minimum,r.shortfall,r.youth,r.ceiling,r.totalLimit].every(n=>Number.isFinite(n)&&n>=0)||
      !Number.isFinite(r.equity)||!Number.isFinite(r.adjustment)||r.adjustment<-.105||r.adjustment>.06))
      throw Error("Invalid licence decision");
  }
}
