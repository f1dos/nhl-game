import { test } from "node:test";
import { strict as assert } from "node:assert";
import { emptyRecord, type Team, type Result } from "../src/engine/types";
import { blockedRegistration, transferAccount } from "../src/engine/leagueMarket";
import { nextCap } from "../src/engine/dealRules";
import { chooseIceOpponent, pendingIcePick } from "../src/engine/icePlayoffPick";
import { khlCap, khlFloor, eligibleKhlPay, sampleKhl, settleKhl, preservesKhlPlan } from "../src/engine/khlFinance";
import { newGame } from "../src/engine/database";
import { intake, graduateSchool } from "../src/engine/academy";
import { leagueTeams } from "../src/engine/worldDatabase";
import { simulateMatch } from "../src/engine/match";
import { RNG } from "../src/engine/random";
import { SpatialMatch } from "../src/engine/spatialMatch";
import { resolveShootout, shootoutRounds, overtimeRules } from "../src/engine/shootout";
import { dateForRound, preseasonStart } from "../src/engine/seasonCalendar";
import { europeanTable, cupFor, cupRound, cupDate, advanceEurope, settleCupWork } from "../src/engine/europe";
import { europeanPlan, canBudgetDeal } from "../src/engine/payrollPlan";
import { payrollLimit } from "../src/engine/europePay";
import { advance } from "../src/engine/season";
import { validateSave } from "../src/engine/saves";
import { orderTeams, recordLeagueGame } from "../src/engine/tableOrder";
import { archiveFinal } from "../src/engine/honours";
import {
  leagueFirstRound, leagueNextRound, legContext, firstHome, higherSeedHosts,
  registerSeriesResult, displayedSeries, seriesFormat, type LeagueId,
} from "../src/engine/worldRules";

function start(id:LeagueId){
  return newGame(leagueTeams(id)[0].id,8503,"en");
}
test("A development squad has a varied U16 intake and can retain ready graduates without losing their identities",()=>{
  const g=start("LAT2");
  const t=g.teams.find(x=>x.id!==g.user)!;
  const youth=intake(t,2027,14,8503);
  assert.deepEqual(intake(t,2027,14,8503),youth);
  assert.ok(new Set(youth.map(p=>p.ovr)).size>=3);
  assert.ok(youth.every(p=>p.ovr>=32&&p.ovr<=p.potential));
  const juniors=t.school!.players.filter(p=>p.birthDate.startsWith(String(g.year-19)));
  assert.ok(juniors.length>=4);
  for(const p of juniors){p.ovr=46;p.potential=51;p.gp=15}
  t.farm=[];
  g.year++;
  graduateSchool(g,t);
  const promoted=t.farm!.filter(p=>juniors.some(j=>j.id===p.id));
  assert.ok(promoted.length>=4);
  assert.ok(promoted.every(p=>p.years>0&&p.firstPaidSeason===g.year&&p.currentClub===t.id));
  assert.ok(t.school!.players.every(p=>!juniors.includes(p)));
  const ids=t.farm!.map(p=>p.id);
  graduateSchool(g,t);
  assert.deepEqual(t.farm!.map(p=>p.id),ids);
});
function clubs(competition:LeagueId){
  return ["X","Y","Z"].map(id=>({id,competition,record:emptyRecord()}) as Team);
}
function play(home:Team,away:Team,a:number,b:number){
  const score={home:home.id,away:away.id,goals:[a,b],ot:false};
  recordLeagueGame(home,score,0,3);
  recordLeagueGame(away,score,1,3);
}
test("Czech standings switch to the head-to-head table only after the last round",()=>{
  for(const league of ["ELH","MAXA"] as const){
    const [x,y,z]=clubs(league);
    play(x,y,1,0);play(y,x,6,0);play(x,y,2,1);play(y,x,1,2);
    Object.assign(y.record,{pts:90,gp:51,rw:30,gf:171,ga:127});
    Object.assign(x.record,{pts:90,gp:51,rw:29,gf:151,ga:137});
    z.record.gp=51;
    assert.equal(orderTeams([x,y,z])[0],y);
    x.record.gp=y.record.gp=z.record.gp=52;
    assert.equal(orderTeams([z,y,x])[0],x);
    delete x.record.splits;
    assert.equal(orderTeams([x,y,z])[0],y);
  }
});
test("Three-way Czech ties use one mini-table, independent of array order",()=>{
  const [x,y,z]=clubs("ELH");
  play(x,y,3,2);play(y,z,6,1);play(z,x,4,0);
  for(const t of [x,y,z])Object.assign(t.record,{pts:68,gp:52,gf:120,ga:120});
  for(const teams of [[x,y,z],[z,x,y],[y,z,x]])
    assert.deepEqual(orderTeams(teams).map(t=>t.id),["Y","Z","X"]);
});
test("DEL2 and POL2 actually collect the head-to-head records they use",()=>{
  for(const id of ["DEL2","POL2"] as const){
    const [x,y]=clubs(id);
    play(y,x,3,0);
    Object.assign(x.record,{pts:3,gf:3,ga:3});
    y.record.ga=3;
    assert.equal(orderTeams([x,y])[0],y);
    assert.equal(x.record.splits!.opponents.Y.ga,3);
  }
});
test("An old Czech save restores head-to-head results from played fixtures only once",()=>{
  const g=start("ELH");
  advance(g);advance(g);
  const expected=JSON.stringify(g.teams.map(t=>t.record));
  for(const t of g.teams)delete t.record.splits;
  const loaded=validateSave(JSON.parse(JSON.stringify(g)));
  assert.deepEqual(loaded.teams.map(t=>t.record),JSON.parse(expected));
  const twice=validateSave(JSON.parse(JSON.stringify(loaded)));
  assert.deepEqual(twice.teams.map(t=>t.record),JSON.parse(expected));
});
test("Swiss play-in can start with a draw and 4–0 plus 1–2 needs no tiebreak",()=>{
  const g=start("NL");
  const open=leagueFirstRound("NL",g.teams);
  g.bracket=[open];
  for(const [i,s] of open.entries()){
    const first={home:s.b,away:s.a,goals:i?[1,1]:[0,4]} as Result;
    assert.equal(firstHome(g,s),false);
    assert.deepEqual(legContext(g,s,s.b),{first:true,lead:0});
    s.games.push(first);
    if(!i)s.wins[0]++;
    assert.equal(firstHome(g,s),true);
    assert.deepEqual(legContext(g,s,s.a),{first:false,lead:i?0:4});
    s.games.push({home:s.a,away:s.b,goals:[1,2]} as Result);
    s.wins[1]++;
    registerSeriesResult(g,s,s.b,()=>{throw Error("unnecessary OT")});
    assert.equal(s.winner,i?s.b:s.a);
    assert.deepEqual(displayedSeries(g,s),i?[2,3]:[5,2]);
  }
});
test("Czech I. liga keeps twelve entrants, staggered overtime and the former six byes in ongoing saves",()=>{
  const g=start("MAXA"),clubs=g.teams;
  const open=leagueFirstRound("MAXA",clubs);
  assert.equal(open.length,4);
  assert.equal(open[0].a,clubs[4].id);
  assert.equal(open[0].b,clubs[11].id);
  for(const s of open)s.winner=s.b;
  assert.deepEqual([0,1,2,3].map(r=>seriesFormat("MAXA",r)),[2,3,4,4]);
  assert.deepEqual([0,1,2,3,4].map(n=>higherSeedHosts("MAXA",1,n)),[true,true,false,false,true]);
  assert.equal(leagueNextRound("MAXA",clubs,[open])!.length,4);
  assert.equal(leagueNextRound("MAXA",clubs,[open.slice(0,2)])!.length,4);
  const s=open[0];
  assert.deepEqual(overtimeRules(true,legContext(g,s,s.a)),{three:false,until:4800,shootout:true});
  s.games=[{} as Result,{} as Result];
  assert.equal(overtimeRules(true,legContext(g,s,s.a)).until,Infinity);
});
test("Domestic season windows, breaks, camp dates and grandfathered October starts",()=>{
  for(const [id,first,end] of [
    ["KHL","09-05","03-20"],["VHL","09-02","03-18"],["SHL","09-19","03-16"],
    ["LIIGA","09-01","03-23"],["MESTIS","09-11","03-13"],["NL","09-15","03-01"],
    ["SL","09-17","02-20"],["ELH","09-15","03-05"],["MAXA","09-09","02-20"],
    ["DEL","09-17","03-07"],["DEL2","09-18","03-07"],["ICE","09-18","02-28"],
    ["EIHL","09-12","04-04"],
  ] as const){
    const g=start(id);
    const date=(i:number)=>dateForRound(g,i).toISOString().slice(0,10);
    assert.equal(date(0),"2026-"+first,id);
    assert.equal(date(g.schedule.at(-1)!.round),"2027-"+end,id);
    assert.equal(Date.parse(date(0))-Date.parse(preseasonStart(g)),22*86400000);
    for(let i=1;i<=g.schedule.at(-1)!.round;i++){
      assert(Date.parse(date(i))-Date.parse(date(i-1))>=2*86400000,id);
      if(g.internationalSeason?.breakDays)assert(date(i)<"2027-02-06"||date(i)>="2027-02-18",id);
    }
    g.calendar={...g.calendar!,seasonStart:"2026-10-07"};
    assert.equal(date(0),"2026-10-07");
    assert.equal(preseasonStart(g),"2026-09-15");
  }
});
test("Swiss wild cards are reseeded by regular-season finish, not qualification order",()=>{
  const g=start("NL"),clubs=g.teams;
  const open=leagueFirstRound("NL",clubs);
  open[0].winner=open[0].b;
  open[1].winner=open[1].a;
  const second=leagueNextRound("NL",clubs,[open])!;
  assert.equal(second[0].a,clubs[6].id);
  second[0].winner=clubs[6].id;
  const quarter=leagueNextRound("NL",clubs,[open,second])!;
  assert.equal(quarter[0].b,clubs[7].id);
  assert.equal(quarter[1].b,clubs[6].id);
});
test("A Swiss play-in draw has no winning goalie and the return game's win is independent of qualification",()=>{
  const [a,b]=start("NL").teams;
  for(const [first,lead,home,away,extra] of [
    [true,0,2,2,false], [false,4,1,2,false], [false,-4,2,1,false],
    [false,-2,3,1,true], [false,2,1,3,true],
  ] as const){
    const m=new SpatialMatch(a,b,8503,true,{aggregate:{first,lead},presentation:true,clockRate:2});
    const wins=()=>m.teams.map(t=>t.players.reduce((n,p)=>n+p.stats.wins,0));
    const before=wins();
    m.result.goals=[home,away];
    m.time=3598;
    for(let i=0;i<80&&!m.done&&!m.intermission;i++)m.step();
    assert.equal(m.time,3600);
    assert.equal(m.result.ot,extra);
    assert.equal(m.done,!extra);
    if(!extra)assert.deepEqual(wins().map((n,i)=>n-before[i]),[Number(home>away),Number(home<away)]);
  }
});
test("A two-leg tie in the match simulator uses aggregate sudden death without a shootout",()=>{
  const g=start("NL");
  const [a,b]=g.teams;
  let draws=0,ots=0;
  for(let i=0;i<30;i++){
    const home=structuredClone(a),away=structuredClone(b);
    const opener=simulateMatch(home,away,new RNG(1000+i),true,undefined,{first:true,lead:0});
    assert.equal(opener.ot,false);
    assert.equal(opener.so,false);
    if(opener.goals[0]===opener.goals[1])draws++;
    const lead=opener.goals[1]-opener.goals[0];
    const last=simulateMatch(away,home,new RNG(2000+i),true,undefined,{first:false,lead});
    const diff=last.goals[0]-last.goals[1]+lead;
    assert.notEqual(diff,0);
    assert.equal(last.so,false);
    if(last.ot){ots++;assert.equal(Math.abs(diff),1)}
  }
  assert.ok(draws&&ots);
});
test("SHL and NL use the right home-ice sequences",()=>{
  const sequence=(league:LeagueId,round:number,n:number)=>
    Array.from({length:n},(_,i)=>higherSeedHosts(league,round,i)?"H":"A").join("");
  assert.equal(sequence("SHL",0,3),"AHH");
  assert.equal(sequence("SHL",1,7),"HHAAHAH");
  assert.equal(sequence("NL",1,2),"AH");
  assert.equal(sequence("NL",2,7),"HAHAHAH");
});
test("Swiss League drops the first extra home fixture before comparing head-to-head points",()=>{
  const [x,y]=clubs("SL");
  play(x,y,10,0);play(y,x,3,1);play(x,y,0,1);play(y,x,1,3);play(x,y,1,2);
  x.record.pts=y.record.pts=61;
  assert.ok(x.record.gf>y.record.gf);
  assert.equal(orderTeams([x,y])[0],y);
});
test("Swiss-status players including dual nationals have an earlier registration cutoff",()=>{
  const g=start("NL"),[t,other]=g.teams;
  const p={...other.players[0],id:"swiss",nation:"CAN",secondNation:"SUI",trainedIn:"CAN"};
  assert.ok(!blockedRegistration(g,t,p,[],"2027-02-01"));
  assert.match(blockedRegistration(g,t,p,[],"2027-02-02")! ,/Swiss-status/);
  assert.match(blockedRegistration(g,t,{...p,secondNation:undefined,trainedIn:"SUI"},[],"2027-02-14")!,/Swiss-status/);
  assert.doesNotMatch(blockedRegistration(g,t,{...p,secondNation:undefined},[],"2027-02-14")??"",/Swiss-status|closed/);
});
test("A single-match final keeps the real score in the bracket and the archive",()=>{
  const g=start("EIHL"),[a,b]=g.teams.map(t=>t.id);
  const final={a,b,winner:b,wins:[0,1],games:[{home:b,away:a,goals:[5,2]} as Result]};
  g.bracket=[[],[],[final]];
  g.playoffRound=2;
  assert.deepEqual(displayedSeries(g,final),[2,5]);
  assert.deepEqual(archiveFinal(g,final).final,[3,a,2,5,b]);
});
test("Czech and Swiss shootouts run for five rounds and reverse the first shooter in sudden death",()=>{
  const [a,b]=start("ELH").teams;
  assert.equal(shootoutRounds(a),5);
  assert.equal(shootoutRounds({...a,competition:"SHL"}),3);
  assert.equal(shootoutRounds({...a,competition:"SL"}),5);
  assert.equal(shootoutRounds({...a,competition:"NL"}),5);
  const rng=new RNG(0);
  let step=0;
  rng.next=()=>++step===12?0:.99;
  const result=resolveShootout([a,b],[a,b].map(t=>t.players.find(p=>p.pos==="G")!),rng);
  assert.equal(result.attempts.length,12);
  assert.equal(new Set(result.attempts.slice(0,10).map(p=>p.player)).size,10);
  assert.equal(result.attempts[10].side,result.attempts[1].side);
  assert.equal(result.deciding,10);
});
test("CHL return leg at a tied aggregate uses three skaters for 10 minutes, then five penalty shots",()=>{
  const [a,b]=start("ELH").teams;
  const m=new SpatialMatch(a,b,777,true,{aggregate:{first:false,lead:-1,chl:"tie"}});
  m.result.goals=[1,0];
  m.time=3599.9;
  for(let i=0;i<6&&m.time<3600;i++)m.step();
  assert.ok(m.result.ot&&!m.done);
  assert.equal(m.shootoutRounds,5);
  assert.equal(m.overtime.until,4200);
  assert.equal(m.overtime.three,true);
  m.resume();
  m.time=4199.9;
  for(let i=0;i<6&&!m.done;i++)m.step();
  assert.ok(m.done&&m.result.so);
  assert.notEqual(m.result.goals[0]-1,m.result.goals[1]);
  assert.ok(m.result.shootout!.attempts.length>=6);
});
test("The CHL ranking uses away points before draw position",()=>{
  const games=[["A","C",3,1],["D","B",1,3],["C","A",2,1],["B","D",1,2]] as const;
  const rows=europeanTable({id:"chl",field:["A","B","C","D"],games:games.map(([home,away,a,b],i)=>({
    home,away,goals:[a,b],stage:0,round:i,leg:0
  }))});
  assert.equal(rows[0].id,"B");
  assert.equal(rows[0].awayPts,3);
});
test("European teams account for expiring loans and leave actual funds for vacant positions",()=>{
  const g=start("ELH"),[team,host]=g.teams.filter(t=>t.id!==g.user);
  const p=team.players[0];
  const current=europeanPlan(g,team,1);
  assert.ok(current.buffer>0);
  const onLoan={...p,years:2,extension:undefined,loan:{parent:team.id,reserve:false}} as typeof p;
  host.players.push(onLoan);
  team.returningCharge=p.salary;
  const future=europeanPlan(g,team,1);
  assert.ok(future.committed>current.committed);
  assert.equal(future.counts[p.pos==="D"||p.pos==="G"?p.pos:"F"],current.counts[p.pos==="D"||p.pos==="G"?p.pos:"F"]+1);
  const year3=europeanPlan(g,team,2);
  host.players.pop();
  team.returningCharge=0;
  assert.deepEqual(europeanPlan(g,team,2),year3);
  assert.equal(canBudgetDeal(g,team,p,payrollLimit(g,team),2,p,true),false);
});

test("A club gets one gate per home cup match and only dressed players carry load into the league",()=>{
  const g=start("ELH"),team=g.teams.find(t=>t.id===g.user)!;
  const c=cupFor(g.europe!,g.user);
  const home=c.games.find(f=>f.home===g.user)!;
  g.round=cupRound(g,home.round);
  advanceEurope(g,g.round);
  const gates=g.operations!;
  assert.equal(gates.games,1);
  assert.equal(gates.last[0].cup,c.id);
  assert.equal(gates.last[0].date,cupDate(g,home.round));
  assert(gates.gross>0);
  assert.equal(team.record.gp,0);
  advanceEurope(g,g.round);
  assert.equal(gates.games,1);
  const [a,b]=team.players.filter(p=>p.pos!=="G");
  home.usage={club:g.user,minutes:{[a.id]:26}};
  const date=dateForRound(g,g.round).toISOString().slice(0,10);
  const fa=a.fatigue,fb=b.fatigue;
  settleCupWork(g,date);
  assert.ok(a.fatigue>fa);
  assert.equal(b.fatigue,fb);
  const paid=a.fatigue;
  settleCupWork(g,date);
  assert.equal(a.fatigue,paid);
  assert.equal(home.usage,undefined);
  assert.equal(a.stats.gp,0);
});

test("KHL published cap changes once and preserves user-defined budgets",()=>{
  const g=start("KHL"),team=g.teams.find(t=>t.id!==g.user)!;
  assert.equal(Math.round(khlFloor(2026)*90),525);
  assert.equal(Math.round(khlFloor(2027)*90),600);
  assert.equal(Math.round(g.rules.cap*90),950);
  assert.equal(Math.round(nextCap(g)*90),1000);
  assert.equal(europeanPlan(g,team,1).cap,nextCap(g));
  assert(!preservesKhlPlan(g,team,-g.rules.cap));
  assert(preservesKhlPlan(g,team,.4));
  g.rules.cap=9.8;
  assert.equal(nextCap(g),9.8);
  assert(preservesKhlPlan(g,team,-9.8));
});

test("KHL payroll uses actual appearances, pro-rates transfers and charges the fund once",()=>{
  const g=start("KHL"),team=g.teams[0];
  const [a,b]=team.players;
  for(const p of team.players){p.salary=.3;delete p.euroOpening}
  const first=g.year;
  for(const year of [first,first+1]){
    g.year=year;g.rules.cap=khlCap(year);
    team.players=[a,b];team.record.gp=4;
    for(let i=1;i<=4;i++){
      if(i===4)team.players=[b];
      sampleKhl(g,team,(year+1)+"-02-0"+i,i<=2?{[a.id]:7,[b.id]:6}:i===3?{[a.id]:6}:{});
    }
    assert.equal(eligibleKhlPay(team),.225);
    const before=transferAccount(g,team,year+1).available;
    settleKhl(g,team);
    const bill=team.khlFund!;
    assert.equal(bill.streak,year-first+1);
    assert(Math.abs(bill.fee-bill.shortfall*(year===first ? .5 : 1))<.000001);
    if(year!==first)assert(transferAccount(g,team,year).fund>0);
    const after=transferAccount(g,team,year+1);
    assert.equal(after.fund,Math.min(before,bill.fee));
    assert(after.available>=0&&after.available<before);
    settleKhl(g,team);
    assert.equal(team.khlFund,bill);
  }
});

test("KHL migration never charges missing history, corrupt ledgers fail validation",()=>{
  const g=start("KHL"),t=g.teams[0];
  t.record.gp=12;
  sampleKhl(g,t,"2026-10-25",{});
  settleKhl(g,t);
  assert.equal(t.khlFund,undefined);
  t.khlSeason!.registrationGap=-1;
  assert.throws(()=>validateSave(JSON.parse(JSON.stringify(g))),/KHL payroll/);
});

test("ICE pick protects prior choices, automatically assigns the last club and locks once play begins",()=>{
  const g=start("ICE"),ranked=g.teams;
  const first=leagueFirstRound("ICE",ranked);
  g.phase="playoffs";g.bracket=[first];g.user=ranked[6].id;
  assert.deepEqual(new Set(pendingIcePick(g)!.pool),new Set(ranked.slice(8,10)));
  chooseIceOpponent(g,ranked[8].id);
  assert.equal(first[1].b,ranked[9].id);
  assert.throws(()=>chooseIceOpponent(g,ranked[9].id));
  first.forEach(s=>s.winner=s.a);
  const q=leagueNextRound("ICE",ranked,[first])!;
  g.bracket.push(q);g.playoffRound=1;g.user=q[1].a;
  const locked=q[0].b,desired=q[3].b;
  assert.equal(pendingIcePick(g)!.pool.length,3);
  assert.throws(()=>chooseIceOpponent(g,locked));
  assert.throws(()=>chooseIceOpponent(g,q[3].a));
  chooseIceOpponent(g,desired);
  assert.equal(q[1].b,desired);
  assert.equal(q[0].b,locked);
  assert.equal(new Set(q.flatMap(s=>[s.a,s.b])).size,8);
  g.user=q[3].a;
  assert.equal(pendingIcePick(g),undefined);
  g.user=q[2].a;
  q[0].games.push({} as Result);
  assert.equal(pendingIcePick(g),undefined);
});
