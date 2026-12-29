import test from "node:test";
import assert from "node:assert/strict";
import {newGame} from "../src/engine/database";
import {ensureManagementState,selectFranchiseStrategy} from "../src/engine/management";
import {advancePromotion,preparePromotion,nextDivision,moveDivisions,validDivisions} from "../src/engine/promotion";
import {seasonGames} from "../src/engine/worldRules";
import {validateSave} from "../src/engine/saves";
import {worldClubs} from "../src/engine/worldDatabase";
import {migrateWorldRatings} from "../src/engine/worldRatingMigration";
import {salaryTotal} from "../src/engine/contracts";
import {payrollLimit} from "../src/engine/europePay";

function champion(id:string) {
  const g=newGame(id,741,"en");
  ensureManagementState(g);
  selectFranchiseStrategy(g,"wild-card-hunt");
  const runner=g.teams.find(t=>t.id!==id)!.id;
  for(const [i,t] of g.teams.entries()){
    t.record.gp=seasonGames(g);
    t.record.pts=t.id===id?95:80-i;
  }
  g.phase="offseason";
  g.history.push({year:g.year,champion:id,points:95});
  g.bracket=[[{a:id,b:runner,wins:[4,0],winner:id,games:[]}]];
  preparePromotion(g);
  advancePromotion(g,"all");
  assert.ok(validDivisions(g));
  return g;
}

for(const [id,destination,count] of [["HIN","DEL2",14],["TI1","OBER",26],["HC2","OBER",26],["BOL","HET",40]] as const){
  test(id+" champion plays next year in "+destination,()=>{
    const g=champion(id);
    const p=g.pyramid!,d=p.current!;
    assert.equal(nextDivision(p,id),destination);
    assert.equal(d.promoted?.length,id==="BOL"?4:destination==="OBER"?0:1);
    assert.equal(d.playOut?.length,id==="BOL"?3:1);
    if(destination==="OBER")assert.equal(nextDivision(p,d.playOut![0]),"DEL2");
    moveDivisions(g);
    g.year++;
    assert.equal(g.competition,destination);
    assert.equal(g.teams.length,count);
    assert.ok(validDivisions(g));
    const all=[...g.teams,...p.other];
    assert.equal(new Set(all.map(t=>t.id)).size,all.length);
    assert.ok(g.teams.some(t=>t.id===id));
    for(const t of all.filter(t=>d.promoted!.includes(t.id)||d.playOut!.includes(t.id))){
      assert.ok(salaryTotal(t)<=payrollLimit({...g,competition:t.competition},t)+1e-6,t.id);
    }
  });
}
test("a missing photo is restored by identity when loading a previous career",()=>{
  const g=newGame("HIN",743,"en");
  const p=g.teams.flatMap(t=>t.players).find(p=>p.headshot&&p.birthDate)!;
  const {headshot,birthDate,nation}=p;
  delete p.headshot;delete p.birthDate;p.estimatedNation=true;p.nation="FRA";
  const loaded=validateSave(JSON.parse(JSON.stringify(g)));
  const after=loaded.teams.flatMap(t=>t.players).find(q=>q.id===p.id)!;
  assert.equal(after.headshot,headshot);
  assert.equal(after.birthDate,birthDate);
  assert.equal(after.nation,nation);
});
test("v5 only adjusts Brynäs and Frölunda, including reserves, never twice",()=>{
  const g=newGame("BIF",31,"en");
  g.worldRatingsRevision=5;
  const rows=g.teams.flatMap(t=>[...t.players,...(t.farm??[])].map(p=>({p,expected:p.ovr-Number(["BIF","FHC"].includes(t.id))})));
  const market=g.internationalMarket!.map(e=>[e.player,e.player.ovr] as const);
  migrateWorldRatings(g);
  migrateWorldRatings(g);
  for(const {p,expected} of rows)assert.equal(p.ovr,expected,p.name);
  for(const [p,initial] of market)assert.equal(p.ovr,initial,p.name);
  assert.equal(worldClubs.filter(c=>c.league==="HTV").length,78);
  assert.equal(worldClubs.filter(c=>c.league==="OBER").length,26);
});
