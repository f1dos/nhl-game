import {test} from "node:test";
import {strict as assert} from "node:assert";
import {newGame} from "../src/engine/database";
import {leagueTeams} from "../src/engine/worldDatabase";
import {type LeagueId} from "../src/engine/worldRules";
import type {Team,Player} from "../src/engine/types";
import {eligibleLineup,homeNation,isImport,recordLicences,noteMove,licenceBlock,
  groupBlock,annualRoster,movementBlock,sheetFor,frenchMinimum} from "../src/engine/registration";
import {promotionSheet} from "../src/engine/promotion";
import {youthRotation} from "../src/engine/europeMinutes";
import {youthRound} from "../src/engine/academy";
import {salaryTotal,committedNextSeason,signContract} from "../src/engine/contracts";
import {khlPayroll,validateKhl,sampleKhl,eligibleKhlPay} from "../src/engine/khlFinance";
import {contractMinimum,signingCharge} from "../src/engine/dealRules";
import {payrollYear} from "../src/engine/payrollPlan";
import {projectedPayroll} from "../src/engine/careerDesk";
import {validateSave} from "../src/engine/saves";
import {advance} from "../src/engine/season";
import {frenchPayroll,swedishReview,licenceForecast,closeAccounts,sampleAccounts,validateAccounts} from "../src/engine/licenceFinance";
import {payrollLimit} from "../src/engine/europePay";
import {transferAccount} from "../src/engine/leagueMarket";
import {settleOberliga} from "../src/engine/licenceFinance";

const start=(id:LeagueId)=>newGame(leagueTeams(id)[0].id,8503,"en");
function asLocal(t:Team,p:Player,born=1997){
  p.nation=p.trainedIn=homeNation(t);
  p.birthDate=born+"-12-30";
  p.secondNation=undefined;p.age=2026-born;p.injury=0;
  return p;
}
function asImport(p:Player){
  p.nation=p.trainedIn="USA";p.secondNation=undefined;
  return p;
}
function localLineup(t:Team){
  for(const p of [...t.players,...t.farm??[]])asLocal(t,p);
  return t;
}

test("KHL exempts an entire U21 cohort from the ceiling but pays them, including the summer boundary",()=>{
  const g=start("KHL"),t=g.teams[0],p=asLocal(t,t.players[0],2006);
  delete p.euroOpening;delete p.loan;delete p.extension;
  p.salary=.16;p.years=2;p.age=19;
  const club={...t,players:[p],retainedSalary:0,buyoutCharge:0,loanCharge:0,returningCharge:0};
  assert.equal(salaryTotal(club),0);
  assert.equal(khlPayroll([p]),.16);
  assert.equal(signingCharge(g,p,.16,true),.16);
  assert.equal(committedNextSeason(g,club),.16);
  assert.equal(payrollYear(g,club,0).committed,0);
  assert.equal(payrollYear(g,club,1).committed,.16);
  assert.deepEqual(projectedPayroll(club,undefined,"","",0,2,undefined,g),{today:0,summer:.16});
  p.birthDate="2005-12-31";
  assert.equal(salaryTotal(club),.16);
  assert.equal(contractMinimum(g,p),.008334);
  assert.equal(contractMinimum(g,p,true),.033334);
  p.years=1;
  assert.throws(()=>signContract(g,t.id,p.id,2,.03,true),/Invalid contract terms/);
  delete t.khlYear;validateKhl(g);
  assert.equal(t.khlYear,2026);
  const old=structuredClone(g);old.competition="SHL";validateKhl(old);
  assert.equal(old.teams[0].khlYear,undefined);
});

test("KHL temporary recalls are prorated, resting a backup never earns an appearance",()=>{
  const g=start("KHL"),t=g.teams[0], [a,b]=t.players;
  for(const p of [a,b]){delete p.euroOpening;delete p.loan;p.salary=.2}
  t.players=[a];t.farm=[b];
  for(let n=1;n<=4;n++)sampleKhl(g,t,"2026-09-0"+n,{[a.id]:n<=2?5:0,[b.id]:n===2?10:0});
  assert.equal(eligibleKhlPay(t),.05);
  assert.equal(t.khlSeason!.players["p:"+a.id].games,2);
  t.khlSeason!.assignmentSum=-1;
  assert.throws(()=>validateKhl(g),/Invalid KHL payroll/);
});

test("KHL depth trial protects young starters and stops at three games",()=>{
  const g=start("KHL"),t=localLineup(g.teams[1]);
  const dressed=new Set([...t.lines.flat(),...t.defense.flat(),t.goalie]);
  t.players=t.players.filter(p=>dressed.has(p.id));
  const vet=t.players.find(p=>p.id===t.lines[3][0])!;
  delete vet.loan;delete vet.roleCommitment;delete vet.tradeRequest;delete vet.euroOpening;
  t.captainId=undefined;t.alternateCaptainIds=[];
  const spare={...vet,id:"depth-trial",salary:.2,fatigue:0};
  t.players.push(spare);
  for(const p of t.players)p.salary=.2;
  for(let n=1;n<=4;n++)sampleKhl(g,t,"2026-09-0"+n,{[vet.id]:8});
  const uses=()=>{
    const sheet={...t};youthRotation(g,sheet,false,false);
    return sheet.lines.flat().includes(spare.id);
  };
  vet.age=21;assert(!uses());
  vet.age=27;assert(uses());
  for(let n=5;n<=7;n++)sampleKhl(g,t,"2026-09-0"+n,{[spare.id]:6});
  assert(!uses());
});

test("DEL youth exceptions require a returning eligible skater and end on an outgoing move",()=>{
  const g=start("DEL"),t=localLineup(g.teams[0]);
  const ids=t.lines.flat(),find=(i:number)=>t.players.find(p=>p.id===ids[i])!;
  const a=asLocal(t,find(0),2003),b=asLocal(t,find(1),2004);
  asLocal(t,t.players.find(p=>p.id===t.goalie)!,2006);
  t.school=undefined;
  const size=()=>eligibleLineup(t,g.year).players.filter(p=>p.pos!=="G").length;
  assert.equal(size(),17);
  recordLicences(t,2025,[a,b]);
  recordLicences(t,2026,[a,b]);
  assert.equal(size(),18);
  const saved=structuredClone(t.delYouth);
  groupBlock(g,t,[a],[]);
  assert.deepEqual(t.delYouth,saved);
  noteMove(g,t,[a],[]);
  assert.equal(size(),17);
  t.competition="DEL2";
  assert.equal(size(),17);
  asLocal(t,b,2006);
  assert.equal(size(),18);
});

test("France counts trained players by actual sheet size and protects one locally trained goalie",()=>{
  const g=start("FRA2"),t=localLineup(g.teams[0]);
  for(const p of t.players)asImport(p);
  assert.deepEqual([11,14,18,19,20].map(n=>frenchMinimum(t,n)),[8,10,12,13,13]);
  const side=eligibleLineup(t,g.year),foreign=side.players.filter(p=>isImport(t,p));
  assert(foreign.length<=7);
  assert(side.players.some(p=>p.pos==="G"&&!isImport(t,p)));
  assert(side.players.length-foreign.length>=frenchMinimum(t,side.players.length));
  assert.equal(frenchMinimum({...t,competition:"FRA"},20),10);
});

test("Swiss qualification uses four foreigners each and respects NL season licences",()=>{
  const g=start("NL"),a=localLineup(g.teams[0]),b=localLineup(g.teams[1]);b.competition="SL";
  for(const t of [a,b])for(const id of t.lines.flat().slice(0,7))asImport(t.players.find(p=>p.id===id)!);
  const imports=(t:Team)=>t.players.filter(p=>isImport(t,p)).length;
  assert.equal(imports(eligibleLineup(a,2026)),6);
  assert.equal(imports(eligibleLineup(b,2026)),2);
  assert.equal(imports(promotionSheet(a,b,2026)),4);
  assert.equal(imports(promotionSheet(b,a,2026)),4);
  a.importLog={year:2026,ids:Array.from({length:10},(_,i)=>"retired-"+i)};
  assert.equal(imports(promotionSheet(a,b,2026)),0);
});

test("ICE season spots, U24 exceptions and the December cutoff are distinct",()=>{
  const g=start("ICE"),t=localLineup(g.teams[0]),other=g.teams[1];
  const p=asImport(other.players[0]);
  assert(!movementBlock(g,t,p,[],"2026-12-30"));
  assert(movementBlock(g,t,p,[],"2026-12-31"));
  assert(!movementBlock(g,t,{...p,id:"third-country"},[],"2027-01-03"));
  t.registrations={year:g.year,ids:Array.from({length:26},(_,i)=>String(i)),guests:{}};
  assert(licenceBlock(g,t,p));
  assert(!licenceBlock(g,t,asLocal(t,p,2003)));
  assert(licenceBlock(g,t,asLocal(t,p,2002)));
  assert.equal(annualRoster(t,g.year).size,26);
  assert(!licenceBlock({...g,phase:"offseason"},t,p));
});

test("British two-way limit uses August 1 and counts game 21, annual slots survive a departure",()=>{
  const g=start("EIHL"),t=localLineup(g.teams[0]);
  t.players=t.players.slice(0,21);
  const p=asLocal(t,t.farm![0],2006),q=asLocal(t,t.farm![1],2006);
  p.birthDate="2006-08-01";q.birthDate="2006-08-02";
  for(let n=0;n<20;n++)recordLicences(t,2026,[p,q]);
  assert(!annualRoster(t,2026).has(p.id));
  recordLicences(t,2026,[p,q]);
  assert(annualRoster(t,2026).has(p.id));
  assert(!annualRoster(t,2026).has(q.id));
  t.registrations!.ids=Array.from(annualRoster(t,2026));
  while(t.registrations!.ids.length<24)t.registrations!.ids.push("old-"+t.registrations!.ids.length);
  const incoming=g.teams[1].players.slice(0,2).map(p=>asLocal(t,p));
  assert(groupBlock(g,t,t.players.slice(0,2),incoming));
  assert(!licenceBlock(g,t,incoming[0]));
  const count=annualRoster(t,g.year).size;
  t.players.pop();
  assert.equal(annualRoster(t,g.year).size,count);
});

test("France uses the favourable formula and pro-rates only played matches up to five equivalents",()=>{
  assert.equal(frenchPayroll("FRA",1,0,10).ceiling,.55);
  assert.equal(frenchPayroll("FRA2",.7,0,10).ceiling,.3);
  assert.equal(frenchPayroll("FRA",2,3,10).ceiling,.8045);
  assert.equal(frenchPayroll("FRA2",1,100,10).ceiling,.475);
  const g=start("FRA"),t=g.teams[0],p=asLocal(t,t.players[0],2004);
  sampleAccounts(g,t,[p],{[p.id]:0},g.teams[1].id,true,false);
  sampleAccounts(g,t,[p],{[p.id]:10},g.teams[1].id,false,false);
  assert.equal(licenceForecast(g,t)?.youth,.0075);
  const old=payrollLimit(g,t);
  closeAccounts(g);
  assert.equal(payrollLimit(g,t),old);
  g.year++;validateAccounts(g);
  assert.notEqual(payrollLimit(g,t),old);
  assert.equal(licenceForecast(g,t)?.youth,0);
});

test("Swedish capital exceptions expire only after a five-year interval",()=>{
  assert.equal(swedishReview("SHL",8,.4,2026).shortfall,0);
  assert.equal(swedishReview("HA",8,.3,2026).waiver,true);
  assert.equal(swedishReview("SHL",8,.3,2030,2026).waiver,false);
  assert.equal(swedishReview("HA",8,.3,2031,2026).waiver,true);
  assert.equal(swedishReview("HET",8,.001,2031).shortfall,0);
  assert(swedishReview("HET",8,0,2031).shortfall>0);
});

test("Oberliga tracks simultaneous imports and settles the development pool only once",()=>{
  const g=start("OBER"),[a,b,c]=g.teams.map(t=>localLineup(t));
  const side=eligibleLineup(a,2026);
  assert.equal(side.players.filter(p=>Number(p.birthDate!.slice(0,4))<=2003).length,13);
  assert.equal(eligibleLineup(a,2027).players.filter(p=>Number(p.birthDate!.slice(0,4))<=2004).length,12);
  recordLicences(a,2026,side.players);
  for(const t of [b,c]){
    recordLicences(t,2026,t.players.slice(0,3).map(asImport));
    recordLicences(t,2026,t.players.slice(4,7));
  }
  settleOberliga(g);
  const summary=()=>[a,b,c].map(t=>transferAccount(g,t,2027));
  const offers=summary();
  assert.equal(offers[0].youthFee,0);
  assert.equal(offers[1].youthFee,.005);
  assert(offers[0].youthAward>=.002);
  assert.equal(Math.round(1e6*offers.reduce((n,x)=>n+x.youthAward-x.youthFee,0)),0);
  settleOberliga(g);
  assert.deepEqual(summary(),offers);
});

test("A rested reserve can earn a shift without changing the saved lineup or overriding the manager",()=>{
  const g=start("SHL"),t=localLineup(g.teams[1]);
  const set=new Set([...t.lines.flat(),...t.defense.flat()]);
  const vet=t.players.find(p=>p.id===t.lines[3][0])!;
  delete vet.roleCommitment;delete vet.tradeRequest;delete vet.loan;delete t.captainId;delete t.alternateCaptainIds;
  const prospect=asLocal(t,{...vet,id:"fit-junior",ovr:vet.ovr-1,potential:vet.ovr+7,fatigue:0},2007);
  t.players.push(prospect);vet.fatigue=42;
  const sheet={...t};youthRotation(g,sheet,true,true);
  assert(sheet.lines.flat().includes(prospect.id));
  assert(!set.has(prospect.id)&&!t.lines.flat().includes(prospect.id));
  g.user=t.id;youthRotation(g,t,true,true);
  assert(!t.lines.flat().includes(prospect.id));
});

test("An academy call-up skips the overlapping youth match and the season ledger reloads",()=>{
  const g=start("FRA2"),t=g.teams[0];
  const pupils=t.school!.players.filter(p=>p.level===20);
  while(!t.school!.table[20].gp){youthRound(g,new Set(pupils.map(p=>p.id)));g.round++}
  assert(pupils.every(p=>!p.gp));
  const game=start("FRA2");
  advance(game);
  const copy=validateSave(JSON.parse(JSON.stringify(game)));
  assert(copy.teams.some(team=>team.accounts?.current?.games===1));
  assert(copy.teams.every(team=>sheetFor(team,copy.year).used<=7));
  const row=copy.teams.find(team=>team.accounts?.current)!.accounts!.current!;
  row.appearances=999999;
  assert.throws(()=>validateSave(copy),/Invalid licence/);
});
