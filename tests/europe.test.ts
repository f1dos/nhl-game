import test from "node:test";
import {strict as assert} from "node:assert";
import {newGame} from "../src/engine/database";
import {ensureManagementState,selectFranchiseStrategy} from "../src/engine/management";
import {validateSave} from "../src/engine/saves";
import {advance,standings,nextSeason} from "../src/engine/season";
import {worldClub,worldClubs} from "../src/engine/worldDatabase";
import {advanceEurope,cupFor,cupTeams,europeanTable,europeSeason,playEuropeanFixture,slots,winnerOf} from "../src/engine/europe";
import {leagueIds,openingChampionsLeague} from "../src/engine/europe";
import {SpatialMatch} from "../src/engine/spatialMatch";

test("European draws give all clubs six distinct foreign opponents and three home games",()=>{
  const g=newGame("NNT",7654,"en");
  for(let season=0;season<16;season++){
    if(season)g.year++;
    europeSeason(g);
    const e=g.europe!;
    assert.equal(new Set([...e.chl.field,...e.ihl.field]).size,worldClubs.filter(c=>leagueIds.some(l=>c.league===l)&&c.league!=="ROU"&&c.league!=="HUN").length);
    if(!season)assert.deepEqual(new Set(e.chl.field),new Set(openingChampionsLeague));
    else {
      assert.ok(e.chl.field.includes(e.past.at(-1)!.chl));
      for(const l of leagueIds)assert.equal(e.chl.field.filter(k=>worldClub(k)!.league===l).length,slots[l]+Number(worldClub(e.past.at(-1)!.chl)!.league===l));
    }
    for(const c of [e.chl,e.ihl]){
      for(const id of c.field){
        const games=c.games.filter(f=>f.home===id||f.away===id);
        assert.equal(games.length,6);
        assert.equal(games.filter(f=>f.home===id).length,3);
        assert.equal(new Set(games.map(f=>f.round)).size,6);
        assert.equal(new Set(games.flatMap(f=>[f.home,f.away])).size,7);
        assert(games.every(f=>worldClub(f.home)!.league!==worldClub(f.away)!.league));
      }
    }
    advanceEurope(g,48,true);
    for(const c of [e.chl,e.ihl]){
      assert(c.champion);
      assert.equal(c.champion,winnerOf(c,c.games.at(-1)!));
      const rows=europeanTable(c);
      assert(rows.every(row=>row.gp===6));
      const seeded=new Set(rows.slice(0,16).map(row=>row.id));
      for(const m of c.games.filter(f=>!!f.stage))assert(seeded.has(m.home)&&seeded.has(m.away));
      assert.equal(c.games.filter(f=>f.stage===4).length,1);
      assert.equal(c.games.filter(f=>f.stage>0).length,c.id==="chl"?29:15);
    }
  }
  assert.equal(g.europe!.past.length,15);
});
test("manual and automatic European matches are isolated, idempotent and saveable",()=>{
  const g=newGame("HER",1201,"ru");
  ensureManagementState(g);
  selectFranchiseStrategy(g,"draft-lottery");
  const c=cupFor(g.europe!,g.user);
  const tie=c.games.find(f=>[f.home,f.away].includes(g.user))!;
  assert.throws(()=>playEuropeanFixture(g,c.id,tie));
  while(g.round<tie.round)advance(g);
  const before=JSON.stringify([g.teams,g.schedule,g.round,g.seed]);
  playEuropeanFixture(g,c.id,tie);
  assert(tie.goals && tie.shots);
  assert.equal(before,JSON.stringify([g.teams,g.schedule,g.round,g.seed]));
  assert.throws(()=>playEuropeanFixture(g,c.id,tie));
  const resumed=validateSave(JSON.parse(JSON.stringify(g)));
  assert.deepEqual(resumed.europe,g.europe);
  const score=tie.goals.slice();
  advance(g);
  assert.deepEqual(tie.goals,score);
  const legacy=structuredClone(g);delete legacy.europe;
  const restore=(save:typeof g)=>{ensureManagementState(save);return save.europe};
  assert(restore(legacy)?.chl.games.some(m=>m.goals));
  const invalid=structuredClone(g);invalid.europe!.chl.games[0].away="bogus";
  assert.throws(()=>validateSave(invalid));
  advanceEurope(g,50);
  assert(g.europe!.chl.champion&&g.europe!.ihl.champion);
  const champion=standings(g.teams).at(-1)!.id;
  g.history.push({champion,year:g.year,points:0});
  g.phase="offseason";nextSeason(g);
  assert.equal(g.europe?.year,g.year);
  assert(g.europe!.chl.field.includes(champion));
  assert.equal(g.europe!.past.length,1);
  assert.equal(newGame("TOR",12,"ru").europe,undefined);
});
test("two-leg matches use aggregate scores at the horn, without touching domestic data",()=>{
  const g=newGame("PAR",42,"ru");
  const c=cupFor(g.europe!,g.user);
  const f=c.games.find(f=>[f.home,f.away].includes(g.user))!;
  const [a,b]=cupTeams(g,f);
  for(const [first,lead] of [[true,0],[false,-1],[false,0]] as const){
    const m=new SpatialMatch(a,b,777,true,{aggregate:{first,lead}});
    m.time=3599.9;
    for(let i=0;i<5 && !m.done && m.time<3600;i++)m.step();
    assert.equal(m.done,first||lead!==0);
    assert.equal(m.result.ot,!first && lead===0);
  }
});