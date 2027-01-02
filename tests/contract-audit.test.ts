import {test} from "node:test";
import assert from "node:assert/strict";
import {newGame} from "../src/engine/database";
import {leagueTeams} from "../src/engine/worldDatabase";
import {nhlBreakdown,parentDeal} from "../src/engine/nhlTerms";
import {openingNhlRecord} from "../src/engine/nhlReserve";
import {annualContracts} from "../src/data/annual-contracts";
import {arrangeCover} from "../src/engine/reserveCover";
import {salaryTotal} from "../src/engine/contracts";
import {autoLines} from "../src/engine/database";

test("December SPC terminations and Czech signings cannot create two registrations",()=>{
  const g=newGame("OTT",738,"en");
  const pool=g.teams.flatMap(t=>[...t.players,...t.farm??[]]);
  assert.ok(!pool.some(p=>p.id==="ahl-10145"||p.id==="ahl-8654"));
  const czech=leagueTeams("ELH").flatMap(t=>[...t.players,...t.farm??[]]);
  assert.equal(czech.find(p=>p.id==="world-ELH-MHK-4")?.birthDate,"2004-03-09");
  assert.equal(czech.filter(p=>p.id==="world-ELH-KLA-22").length,1);
});

test("NHL seasonal pay is available for every imported deal, including delayed payments",()=>{
  const g=newGame("TOR",738,"en");
  const players=g.teams.flatMap(t=>[...t.players,...t.farm??[]]).filter(p=>p.annualContractKey);
  assert.ok(players.length>1300);
  for(const p of players){
    const annual=annualContracts[p.annualContractKey!];
    for(let i=0;i<annual[1].length;i++){
      const terms=nhlBreakdown(p,2026+i);
      assert.ok(terms,p.name);
      assert.ok(terms.base>0&&terms.bonus>=0,p.name);
      if(!terms.deferred)assert.equal(terms.base+terms.bonus,annual[2][i],p.name);
    }
  }
  const get=(key:string)=>players.find(p=>p.annualContractKey===key)!;
  const blake=nhlBreakdown(get("CAR|jackson blake"),2026)!;
  assert.equal(blake.bonus,6500000);
  assert.equal(blake.base,1000000);
  assert.equal(blake.deferred,4500000);
  assert.equal(nhlBreakdown(get("ANA|frank vatrano"),2026)?.deferredSalary,3000000);
  assert.equal(nhlBreakdown(get("DET|simon edvinsson"),2026)?.bonus,9500000);
  assert.equal(get("BOS|kalle vaisanen").contractStatus,"RFA");
  assert.equal(get("BUF|jack quinn").contractStatus,"RFA");
  assert.equal(get("BOS|james hagens").contractStatus,"RFA");
  assert.equal(nhlBreakdown(get("DAL|cal petersen"),2026)?.minor,300000);
  assert.equal(g.teams.find(t=>t.farm?.some(p=>p.name==="Clay Stevenson"))?.id,"WSH");
});

test("the parent deal can be read from an affiliate without changing its local costs",()=>{
  const p=leagueTeams("AHL").flatMap(t=>[...t.players,...t.farm??[]]).find(p=>p.id==="world-AHL-ABB-1")!;
  const salary=p.salary;
  const record=openingNhlRecord(p)!;
  assert.equal(record.team,"VAN");
  const deal=parentDeal(p,2026,record)!;
  assert.ok(nhlBreakdown(deal,2026)?.minor);
  assert.equal(parentDeal(p,2027,record),undefined);
  assert.equal(parentDeal(p,2026,{...record,team:"OTT"}),undefined);
  assert.equal(p.salary,salary);
  assert.equal(p.annualContractKey,undefined);
  const traded=leagueTeams("AHL").flatMap(t=>[...t.players,...t.farm??[]]).find(p=>p.id==="world-AHL-ABB-4")!;
  const current=openingNhlRecord(traded)!;
  assert.equal(current.team,"VAN");
  assert.equal(parentDeal(traded,2026,current)?.annualContractKey,"NYR|vincent iorio");
});

test("standalone AHL can free an unused goalie slot for a temporary defender",()=>{
  const g=newGame("TOM",27195,"en");
  assert.equal(g.competition,"AHL");
  const t=g.teams.find(x=>x.id==="TUC")!;
  const group=(pos:string)=>pos==="G"||pos==="D"?pos:"F";
  const all=[...t.players,...t.farm??[]];
  if(all.filter(p=>p.pos==="G").length<3){
    const goalie=all.find(p=>p.pos==="G")!;
    all.push({...goalie,id:"third-goalie",name:"Third goalie",ovr:46,potential:50});
  }
  for(const p of all){
    p.injury=0;p.years=1;p.salary=.105;p.age=26;
    p.contractType="international";p.contractSource="generated";
    delete p.euroOpening;delete p.loan;
  }
  const select=(u:string,n:number)=>all.filter(p=>group(p.pos)===u).slice(0,n);
  t.players=[...select("F",12),...select("D",6),...select("G",3)];
  assert.equal(t.players.length,21);
  t.farm=all.filter(p=>!t.players.includes(p));
  const d=t.players.find(p=>p.pos==="D")!;
  d.injury=8;
  g.rules.cap=salaryTotal(t)+.001;
  autoLines(t);
  arrangeCover(g,"2026-10-25");
  const spell=g.coverLog?.find(c=>c.team===t.id&&c.forId===d.id);
  assert.ok(spell?.sentDown);
  assert.equal(t.farm?.find(p=>p.id===spell.sentDown)?.pos,"G");
  assert.equal(t.players.filter(p=>!p.injury&&p.pos==="D").length,6);
  assert.ok(salaryTotal(t)<=g.rules.cap);
  d.injury=0;
  arrangeCover(g,"2026-11-12");
  assert.equal(t.players.filter(p=>p.pos==="G").length,3);
  assert.ok(t.farm?.some(p=>p.id===spell.player));
});
