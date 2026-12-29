import test from "node:test";
import assert from "node:assert/strict";
import {newGame} from "../src/engine/database";
import {autoCompleteDraft,createDraftState,ensureDraft,prepareNextDraft,repairOpeningDraft,scoutProspect} from "../src/engine/draft";
import {entryRegister,entryIdentity,searchKey} from "../src/engine/prospectIndex";
import {nhlBlock,openingNhlRecord} from "../src/engine/nhlReserve";
import {RNG} from "../src/engine/random";
import {validateSave} from "../src/engine/saves";

test("draft register covers all three public boards and Central Scouting without duplicate identities",()=>{
  assert.equal(new Set(entryRegister.map(p=>p.key)).size,480);
  assert.equal(new Set(entryRegister.filter(p=>p.ep).map(p=>p.ep)).size,457);
  assert.equal(entryRegister.filter(p=>p.central).length,433);
  const seen=new Set<string>();
  for(const [year,number] of [[2027,152],[2028,33],[2029,5]]){
    const rows=entryRegister.filter(p=>p.year===year);
    assert.equal(rows.filter(p=>p.featured).length,number);
    const d=createDraftState(year,new RNG(743));
    const links=d.prospects.map(p=>entryIdentity(p.player)).filter(Boolean);
    assert.equal(links.length,rows.length);
    for(const row of rows){
      assert.ok(row.birth<=(row.year-18)+"-09-15");
      assert.ok(!seen.has(row.key));seen.add(row.key);
      const e=d.prospects.find(p=>entryIdentity(p.player)===row)!;
      assert.equal(e.source,"real");
      assert.equal(e.player.birthDate,row.birth);
      assert.equal(e.player.currentClub,row.club);
      assert.equal(e.player.shoots,row.hand);
      assert.equal(e.player.epId,row.ep);
      assert.equal(e.stats?.gp,row.gp);
      assert.equal(e.statsYear,row.gp!=null?2026:undefined);
      assert.ok(!openingNhlRecord(e.player));
      assert.ok(d.reports[e.player.id]);
      assert.ok(e.player.ovr<=e.player.potential&&e.player.ovr<=70);
    }
    assert.equal(new Set(d.prospects.map(p=>p.player.id)).size,d.prospects.length);
    assert.ok(!d.prospects.some(p=>p.player.name==="Jack Berglund"));
  }
  assert.equal(searchKey("Naudiņš"),searchKey("Naudins"));
});

test("old scouting saves keep reports and shortlist, mid-draft and completed boards stay locked",()=>{
  const g=newGame("SJS",1441,"en");
  const d=ensureDraft(g);
  const p=d.prospects.find(x=>x.player.epId===701503)!;
  assert.equal(p.player.name,"Landon DuPont");
  assert.equal(p.player.pos,"D");
  assert.equal(p.player.birthDate,"2009-05-28");
  const old="draft-2027-world-NCAA-MI0-4";
  d.reports[old]=d.reports[p.player.id]; delete d.reports[p.player.id];
  p.player.id=old;delete p.player.epId;
  p.player.name="Landon Dupont";
  d.shortlist=[old];scoutProspect(g,old);
  const confidence=d.reports[old].confidence;
  const n=d.prospects.length;
  const lost=d.prospects.splice(d.prospects.findIndex(x=>x.player.name==="William Lacelle"),1)[0];
  delete d.reports[lost.player.id];delete d.registerVersion;
  for(const status of ["draft","complete"] as const){
    d.status=status;repairOpeningDraft(g);assert.equal(d.prospects.length,n-1);
  }
  d.status="scouting";
  const loaded=validateSave(JSON.parse(JSON.stringify(g)));
  const next=ensureDraft(loaded);
  assert.equal(next.prospects.length,n);
  assert.equal(next.prospects.find(x=>x.player.epId===701503)?.player.id,old);
  assert.equal(next.reports[old].confidence,confidence);
  assert.deepEqual(next.shortlist,[old]);
  assert.ok(next.prospects.some(p=>p.player.name==="William Lacelle"&&p.player.pos==="G"));
  repairOpeningDraft(loaded);assert.equal(next.prospects.length,n);
});

test("the 32 teams make 224 selections, can't sign through the register and never redraft a pick",()=>{
  const g=newGame("PHI",140,"en"),d=ensureDraft(g);
  const p=d.prospects.find(x=>x.player.epId===701503)!;
  for(const t of g.teams)assert.match(nhlBlock(g,p.player,t.id),/2027/);
  assert.equal(nhlBlock(g,p.player,g.user,undefined,false),"");
  autoCompleteDraft(g);
  assert.equal(d.picks.length,224);
  assert.equal(d.prospects.filter(x=>x.draftedBy).length,224);
  const picked=new Set(d.prospects.filter(x=>x.draftedBy).map(x=>x.player.id));
  const unselected=d.prospects.filter(x=>!x.draftedBy&&x.player.epId&&x.player.birthDate!>="2008-01-01");
  assert.ok(unselected.length>0);
  assert.ok(p.draftedBy);
  g.year++;prepareNextDraft(g,new RNG(7));
  const fresh=g.draft!.prospects;
  assert.ok(fresh.every(x=>!picked.has(x.player.id)));
  assert.ok(unselected.every(x=>fresh.some(r=>r.player.epId===x.player.epId)));
  assert.equal(new Set(fresh.map(p=>p.player.id)).size,fresh.length);
  assert.match(nhlBlock(g,unselected[0].player),/2028/);
  assert.equal(fresh.filter(x=>entryIdentity(x.player)?.year===2028).length,33);
});
