import test from "node:test";
import assert from "node:assert/strict";
import {newGame} from "../src/engine/database";
import {canRenew,signContract} from "../src/engine/contracts";
import {addMarketTarget,marketRoster} from "../src/engine/marketDirectory";
import {finishNhlAssignments,foreignClubList,worldClub} from "../src/engine/worldDatabase";
import {nhlBlock,nhlNotice,openingNhlRecord} from "../src/engine/nhlReserve";
import {contactInternationalPlayer,evaluateInternationalOffer,resolveInternationalOffers,submitInternationalOffer} from "../src/engine/international";
import {validateSave} from "../src/engine/saves";
import {aiReleaseClause} from "../src/engine/releaseClauses";
import {blockedRegistration} from "../src/engine/leagueMarket";
import {ensureDraft} from "../src/engine/draft";
import rows from "../src/data/nhl-reserve-2026-27.json";

const jack="world-SHL-FBK-6";
test("the scouting feed respects existing draft rights, including alternate spellings and the HV71 loan",()=>{
  assert.equal(openingNhlRecord({id:"ushl-10947",name:"Artem Prima"})?.team,"UTA");
  assert.equal(openingNhlRecord({id:"liiga-40101227",name:"Juho Piiparinen"})?.kind,"contract");
  assert.equal(openingNhlRecord({id:"ushl-11324",name:"Adam Novotny"}),undefined);
  const g=newGame("HV7",827,"en");
  const team=g.teams.find(t=>t.id===g.user)!;
  const p=[...team.players,...team.farm??[]].find(p=>p.name==="Malte Gustafsson")!;
  assert.equal(openingNhlRecord(p)?.team,"NYI");
  assert.equal(openingNhlRecord({id:"shl-qgc4nxo0wj",name:p.name})?.capHit,1.075);
  assert.equal(canRenew(p,g),false);
});
const offer={salary:1.075,years:3,signingBonus:.1,role:"rotation" as const,developmentPlan:true,transferFee:4};
function legacy(team="TOR"){
  const g=newGame(team,234,"en");
  const c=marketRoster(g,"SHL","FBK").find(c=>c.player.id===jack)!;
  assert.equal(c.player.name,"Jack Berglund");
  assert.equal(c.transferStatus,"rights-restricted");
  assert.match(nhlNotice(g,c.player),/PHI.*2029-06-30.*2026\/27/);
  assert.throws(()=>addMarketTarget(g,"SHL","FBK",jack),/PHI/);
  c.transferStatus="free";delete c.beforeNhlHold;
  c.contactedBy=team;c.scouted=100;c.scoutedBy=team;
  g.internationalMarket!.unshift(c);
  g.internationalOffers=[{id:"old",team,playerId:jack,...offer,submittedRound:0,decisionRound:0,status:"pending",score:100,message:""}];
  return g;
}
test("a transfer fee cannot buy Jack Berglund from Färjestad, including for Philadelphia",()=>{
  for(const team of ["TOR","PHI","PAR"]){
    const g=legacy(team);
    assert.throws(()=>contactInternationalPlayer(g,jack),/PHI/);
    assert.throws(()=>evaluateInternationalOffer(g,jack,offer),/PHI/);
    assert.throws(()=>submitInternationalOffer(g,jack,offer),/PHI/);
    const before=JSON.stringify([g.teams,g.transferBook]);
    resolveInternationalOffers(g,undefined,true);
    assert.equal(g.internationalOffers![0].status,"rejected");
    assert.equal(JSON.stringify([g.teams,g.transferBook]),before);
  }
});
test("all NHL managers are blocked from buying the loan through the Swedish market",()=>{
  const g=newGame("TOR",234,"en");
  assert.equal(g.teams.length,32);
  for(const team of g.teams){
    g.user=team.id;
    assert.throws(()=>addMarketTarget(g,"SHL","FBK",jack),/PHI/,team.id);
  }
});
test("an old accepted-in-principle bid is stopped on load, once",()=>{
  const g=validateSave(JSON.parse(JSON.stringify(legacy())));
  assert.equal(g.internationalOffers![0].status,"rejected");
  assert.equal(g.internationalMarket![0].transferStatus,"rights-restricted");
  assert.equal(g.internationalMarket![0].contactedBy,undefined);
  const loaded=validateSave(JSON.parse(JSON.stringify(g)));
  assert.equal(loaded.news.length,g.news.length);
});
test("the SHL host cannot extend the NHL agreement or sell the loan",()=>{
  const g=newGame("FBK",234,"en");
  const t=g.teams.find(t=>t.id===g.user)!;
  const p=t.players.concat(t.farm??[]).find(p=>p.id===jack)!;
  assert.equal(p.years,1);assert.equal(canRenew(p,g),false);
  assert.equal(aiReleaseClause({...g,user:"BIF"},t,p,3,p.salary),undefined);
  assert.throws(()=>signContract(g,t.id,jack,2,.15,true));
  g.year++;finishNhlAssignments(g);
  assert.ok(!t.players.concat(t.farm??[]).includes(p));
});
test("a recalled player reports to the parent affiliate once, on his existing contract",()=>{
  const g=newGame("PHI",234,"en");
  g.year++;
  finishNhlAssignments(g);finishNhlAssignments(g);
  const found=g.teams.flatMap(t=>t.players.concat(t.farm??[]).filter(p=>p.name==="Jack Berglund").map(p=>[t.id,p.years,p.salary]));
  assert.deepEqual(found,[["PHI",2,1.075]]);
  const p=g.teams.find(t=>t.id==="PHI")!.farm!.find(p=>p.id===jack)!;
  const tor=g.teams.find(t=>t.id==="TOR")!;
  assert.ok(!blockedRegistration(g,tor,p),"the parent can trade the actual NHL contract");
  assert.match(blockedRegistration(g,tor,{...p})??"",/PHI/,"a duplicate on the free market is still blocked");
  assert.ok(!foreignClubList(g,"FBK").some(c=>c.player.name==="Jack Berglund"));
});
test("unsigned draft rights only bind other NHL clubs and expire after the listed deadline",()=>{
  const g=newGame("TOR",234,"en");
  assert.ok(!marketRoster(g,"SHL","BIF").some(c=>c.player.name==="Charlie Forslund"));
  const c=marketRoster(g,"HA","AIS").find(c=>c.player.name==="Charlie Forslund")!;
  assert.equal(c.transferStatus,"rights-restricted");
  assert.ok(nhlBlock(g,c.player,"TOR","2028-06-01"));
  assert.equal(nhlBlock(g,c.player,"DET"),"");
  assert.equal(nhlBlock(g,c.player,"TOR","2028-06-02"),"");
  assert.equal(nhlBlock({...g,competition:"ELH"},c.player),"");
  assert.ok(!openingNhlRecord({...c.player,id:"other",birthDate:"2006-07-14"}));
  assert.ok(!openingNhlRecord({...c.player,identitySource:"generated"}));
});
test("the reserve index is tied to actual 2026 roster identities",()=>{
  const counts=new Set<string>();
  for(const [id,r] of Object.entries(rows)){
    const [,league,club,index]=id.split("-");
    assert.equal(worldClub(club)?.league,league);
    assert.equal(worldClub(club)?.players[Number(index)][0],r.name,id);
    counts.add(r.team);
  }
  assert.equal(counts.size,32);
});

test("the scouting feed and imported draft ids cannot bypass existing NHL contracts",()=>{
  const g=newGame("PAR",234,"en");
  const p=marketRoster(g,"WHL").find(c=>c.player.id==="whl-30313")!;
  assert.equal(p.transferStatus,"rights-restricted");
  assert.match(nhlNotice(g,p.player),/MIN/);
  const old=marketRoster(g,"SHL","FBK").find(c=>c.player.id===jack)!;
  assert.equal(openingNhlRecord({...old.player,id:"draft-2027-shl-qd6-2Rk39xXSw",birthDate:undefined})?.team,"PHI");
});
test("an old draft board is repaired once, preserving eligible players and all 224 picks",()=>{
  const g=newGame("TOR",234,"en");
  const d=ensureDraft(g);
  assert.ok(d.prospects.every(p=>!openingNhlRecord(p.player)));
  const one=d.prospects[3],other=d.prospects[4].player.id;
  const id="draft-2027-shl-qd6-2Rk39xXSw";
  d.reports[id]=d.reports[one.player.id];delete d.reports[one.player.id];
  Object.assign(one.player,{id,name:"Jack Berglund",identitySource:"hockeytech"});
  d.shortlist=[id,other];
  const loaded=validateSave(JSON.parse(JSON.stringify(g)));
  assert.equal(loaded.draft!.prospects.length,d.prospects.length);
  assert.ok(loaded.draft!.prospects.every(p=>!openingNhlRecord(p.player)&&loaded.draft!.reports[p.player.id]));
  assert.deepEqual(loaded.draft!.shortlist,[other]);
  const again=validateSave(JSON.parse(JSON.stringify(loaded)));
  assert.deepEqual(JSON.parse(JSON.stringify(again.draft)),JSON.parse(JSON.stringify(loaded.draft)));
});
