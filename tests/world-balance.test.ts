import {test} from "node:test";
import {strict as assert} from "node:assert";
import {newGame} from "../src/engine/database";
import {createDraftState} from "../src/engine/draft";
import {RNG} from "../src/engine/random";
import {powerFinish} from "../src/engine/combination";
import {campFit,rookieThreshold} from "../src/engine/proReadiness";
import {balanceOpeningPayroll} from "../src/engine/management";
import {fullStrengthPay,nhlPayrollFloor,keepsPayrollFloor} from "../src/engine/payrollPlan";
import {salaryTotal} from "../src/engine/contracts";
import {evaluateTrade,executeTrade} from "../src/engine/trades";
import {compressedCareer,readCareerFile} from "../src/engine/careerFile";
import {validateSave} from "../src/engine/saves";

test("PP recovery needs movement, traffic or a genuine rebound; no flat shooting bonus",()=>{
  assert.equal(powerFinish(0,0,0,false,false,2),0);
  assert.equal(powerFinish(1,0,0,false,false,2),0);
  assert.ok(powerFinish(.8,.9,.4,false,false,2)>powerFinish(.8,.9,0,false,false,2));
  assert.ok(powerFinish(0,0,0,true,false,2)>0);
  assert.ok(powerFinish(0,0,0,false,true,2)>0);
  assert.ok(powerFinish(1,1,1,true,true,2)<=.105+.15+.038+.034+.095+1e-8);
  assert.equal(powerFinish(1,1,0,false,false,1),.105*.45);
});

test("rookie assignments respect established players, expiring deals, extensions and performance",()=>{
  const team=newGame("CHI",18263,"en").teams[0];
  const defence=team.players.filter(p=>p.pos==="D").slice(0,6);
  const p={...defence[0],id:"new-defender",history:[],age:20,draftOverall:57,ovr:68,formAdjustment:0};
  const t={...team,players:defence.map(q=>({...q,years:1,firstPaidSeason:2025,age:28,extension:undefined,
    ovr:74,formAdjustment:0}))};
  assert.equal(rookieThreshold(t,p,2027),70);
  const extended={...team,players:t.players.map(q=>({...q,extension:{salary:4,start:2027,years:2}}))};
  assert.equal(rookieThreshold(extended,p,2027),73);
  assert.ok(campFit(t,p,2027)>0);
  assert.equal(campFit(t,{...p,ovr:76},2027),0);
  assert.equal(campFit(t,{...p,age:23},2027),0);
});

test("large real prospect registers preserve top talent without a full seven rounds of NHL-ready players",()=>{
  const g=newGame("SJS",45105,"en");
  const board=createDraftState(2027,new RNG(76),224,g);
  assert.ok(board.prospects.length>400);
  assert.ok(board.prospects.slice(0,16).some(p=>p.player.ovr>=65));
  const mid=board.prospects.slice(64,160);
  assert.ok(mid.reduce((s,p)=>s+p.player.ovr,0)/mid.length<58);
  for(const [i,x] of board.prospects.entries()){
    assert.ok(x.player.potential>=x.player.ovr);
    assert.equal(x.trueRank,i+1);
    assert.ok(board.reports[x.player.id]);
  }
});

test("the payroll minimum is not lowered by temporary LTIR relief",()=>{
  const club=newGame("CHI",57146).teams[0];
  const paid=fullStrengthPay(club);
  const p=club.players.find(p=>p.injury===0&&p.salary>1)!;
  const old=salaryTotal(club);
  p.injury=46;p.injuryStatus="LTIR";
  assert.ok(salaryTotal(club)<old);
  assert.equal(fullStrengthPay(club),paid);
});

test("the trade budget survives the end of multiple temporary recalls",()=>{
  const g=newGame("SJS",11245,"en");
  const t=g.teams.find(x=>x.id!==g.user)!;
  const [out,cover,backup]=t.players;
  const floor=nhlPayrollFloor(g.rules.cap);
  for(const p of t.players)Object.assign(p,{salary:3,contractSource:"generated",injury:0});
  t.loanCharge=t.retainedSalary=0;
  t.buyoutCharge=floor+1-(t.players.length-2)*3;
  const incoming={...out,id:"cheaper",salary:1.75};
  g.coverLog=[cover,backup].map(p=>({team:t.id,year:g.year,date:g.year+"-11-11",
    player:p.id,name:p.name,pos:p.pos,forId:"missing-"+p.id,forName:"Injured"}));
  assert.equal(keepsPayrollFloor(g,t,[out],[incoming]),false);
  assert.equal(keepsPayrollFloor(g,t,[out],[{...incoming,salary:2}]),true);
  assert.equal(keepsPayrollFloor(g,t,[cover],[incoming]),true);
  assert.equal(keepsPayrollFloor(g,t,[out,cover],[incoming]),false);
  g.coverLog[0].returned=g.year+"-11-15";
  assert.equal(keepsPayrollFloor(g,t,[out],[incoming]),true);
  g.coverLog[0].returned=undefined;
  g.coverLog[0].year--;
  assert.equal(keepsPayrollFloor(g,t,[out],[incoming]),true);
});

test("the trade desk rejects an attractive deal that would breach the partner's floor",()=>{
  const g=newGame("BOS",45017,"en");
  const bos=g.teams.find(t=>t.id==="BOS")!,buf=g.teams.find(t=>t.id==="BUF")!;
  const a=bos.players[0], b=buf.players[0];
  Object.assign(a,{contractSource:"generated",age:21,ovr:95,potential:98,salary:1});
  Object.assign(b,{contractSource:"generated",age:34,ovr:60,potential:60,salary:3});
  buf.buyoutCharge=buf.loanCharge=buf.retainedSalary=0;
  const share=(nhlPayrollFloor(g.rules.cap)+1-b.salary)/(buf.players.length-1);
  for(const p of buf.players)if(p!==b)Object.assign(p,{contractSource:"generated",salary:share});
  const quote=()=>evaluateTrade(g,"BUF",[a.id],[b.id]);
  assert.match(quote().reason,/salary floor/i);
  assert.throws(()=>executeTrade(g,"BUF",[a.id],[b.id]));
  assert.ok(buf.players.includes(b)&&bos.players.includes(a));
  a.salary=2;
  assert.equal(quote().accepted,true);
});

function camp(){
  const g=newGame("SJS",11245,"en");
  const [a,b]=g.teams.filter(t=>t.id!==g.user);
  for(const t of g.teams){
    if(t.id===g.user)continue;
    t.buyoutCharge=t.loanCharge=t.retainedSalary=0;
    const target=t===a?75:t===b?98:90;
    const spare=t.players.find(x=>x.pos==="D"&&x.id!==t.captainId&&!t.alternateCaptainIds?.includes(x.id))!;
    const pay=t===a?1.5:4.5;
    for(const p of t.players){
      Object.assign(p,{salary:p===spare?pay:(target-pay)/(t.players.length-1),age:29,
        ovr:p===spare?(t===a?69:72):77,potential:77,formAdjustment:0,years:2,contractType:"NHL",
        firstPaidSeason:2025,contractSource:"generated",injury:0,extension:undefined,loan:undefined,
        roleCommitment:undefined,tradeRequest:undefined,tradeProtection:p===spare?undefined:{kind:"NMC",teams:[],starts:g.year}});
    }
  }
  g.draftAssets=[{id:"2027-5-"+a.id,year:2027,round:5,originalTeam:a.id,currentTeam:a.id,projectedOverall:130,value:20,history:[]}];
  return {g,a,b};
}

test("a real veteran and a pick move between AI clubs, preserving individual terms and the GM's roster",()=>{
  const {g,a,b}=camp();
  const before=fullStrengthPay(a)+fullStrengthPay(b);
  const terms=()=>[...a.players,...b.players].map(p=>[p.id,p.salary,p.years]).sort();
  const saved=terms();
  const manager=()=>g.teams.find(x=>x.id===g.user)!.players.map(p=>[p.id,p.salary]);
  const orig=manager();
  balanceOpeningPayroll(g);
  assert.ok(fullStrengthPay(a)>=nhlPayrollFloor(g.rules.cap));
  assert.equal(fullStrengthPay(a)+fullStrengthPay(b),before);
  assert.equal(g.draftAssets![0].currentTeam,b.id);
  assert.equal(g.transactions!.at(-1)?.kind,"trade");
  assert.deepEqual(manager(),orig);
  assert.deepEqual(terms(),saved);
  const count=g.transactions!.length;
  balanceOpeningPayroll(g);
  assert.equal(g.transactions!.length,count);
});

test("a team cannot use the floor to override a veto, a user club or another competition",()=>{
  const {g,a,b}=camp();
  for(const p of b.players)p.tradeProtection={kind:"NTC",teams:[],starts:g.year};
  balanceOpeningPayroll(g);
  assert.equal(fullStrengthPay(a),75);
  for(const p of b.players)delete p.tradeProtection;
  balanceOpeningPayroll({...g,user:a.id});
  balanceOpeningPayroll({...g,competition:"ELH"});
  assert.equal(fullStrengthPay(a),75);
  assert.equal(g.draftAssets![0].currentTeam,a.id);
});

test("a vacant opening roster spot can go to signed depth without a new deal or sacrificing a junior",()=>{
  const {g,a}=camp();
  g.draftAssets=[];
  const skaters=a.players.filter(p=>p.pos!=="D"&&p.pos!=="G").slice(0,13);
  const defence=a.players.filter(p=>p.pos==="D").slice(0,7);
  a.players=[...skaters,...defence,...a.players.filter(p=>p.pos==="G").slice(0,2)];
  const floor=nhlPayrollFloor(g.rules.cap);
  for(const p of a.players) p.salary=(floor-1.565)/a.players.length;
  defence[0].ovr=69;
  const reserve={...defence[0],id:"camp-cover",ovr:67,age:26,salary:1.61,tradeProtection:undefined};
  const prospect={...reserve,id:"young",age:19,ovr:72,salary:1.8};
  const spare={...reserve,id:"next-cover",salary:1.69};
  a.farm=[reserve,prospect];
  prospect.contractType="ELC";
  prospect.injury=2;
  balanceOpeningPayroll(g);
  assert.ok(!a.players.includes(reserve),"last healthy reserve should stay in the farm");
  prospect.injury=0;
  a.farm.push(spare);
  const pay=fullStrengthPay(a);
  const user=g.teams.find(t=>t.id===g.user)!;
  const ids=user.players.map(p=>p.id);
  balanceOpeningPayroll(g);
  assert.ok(a.players.includes(reserve));
  assert.deepEqual(a.farm,[prospect,spare]);
  assert.ok(Math.abs(fullStrengthPay(a)-pay-1.61)<1e-6);
  assert.deepEqual(user.players.map(p=>p.id),ids);
  assert.ok(g.transactions!.at(-1)?.message.includes(reserve.name));
});

test("both archive formats round-trip a career with the very same contracts and history",async()=>{
  const game=newGame("SJS",1445,"ru");
  game.news.push("České Budějovice → Сибирь — 北");
  const raw=new Blob([JSON.stringify(game)]);
  const file=await compressedCareer(game);
  assert.ok(file.size<raw.size*.6);
  const plain=await readCareerFile(raw),compressed=await readCareerFile(file);
  assert.deepEqual(compressed,plain);
  assert.equal(validateSave(compressed).user,"SJS");
  await assert.rejects(readCareerFile(file,raw.size-1),RangeError);
  await assert.rejects(readCareerFile(file.slice(0,file.size-5)));
  await assert.rejects(readCareerFile(raw,raw.size-1),RangeError);
});
