import {test} from "node:test";
import assert from "node:assert/strict";
import {NHL_ROSTERS} from "../src/data/nhl-2026-27";
import recorded from "../src/data/shooting-sides.json";
import {shootingSide,stickSide} from "../src/engine/handedness";
import {seeded} from "../src/engine/names";

test("every NHL skater has a recorded shooting side, including old and traded identities",()=>{
  for(const [club,players] of Object.entries(NHL_ROSTERS)){
    for(const p of players.filter(p=>p.position!=="G")){
      const expected=(recorded as Record<string,string>)[p.id];
      assert.ok(expected==="L" || expected==="R",p.lastName);
      assert.equal(shootingSide({id:`nhl-${club}-${p.id}`}),expected);
      assert.equal(shootingSide({id:"traded",externalId:p.id}),expected);
    }
  }
  assert.equal(stickSide({id:"nhl-WSH-8471214"}),-1); // Ovechkin shoots right.
  assert.equal(stickSide({id:"nhl-PIT-8471675"}),1);  // Crosby shoots left.
});

test("drafted skaters retain their scouting report on either side",()=>{
  assert.equal(shootingSide({id:"draft-2029-25",shoots:"L"}),"L");
  assert.equal(shootingSide({id:"draft-2029-25",shoots:"R"}),"R");
  for(let n=0;n<100;n++){
    const id="draft-2029-"+n;
    assert.equal(shootingSide({id}),seeded(id+":s")/4294967296<.62 ? "L":"R");
  }
});
