import test from "node:test";
import assert from "node:assert/strict";
import { RNG } from "../src/engine/random";
import { familyName } from "../src/engine/familyName";
import { nationalHometown } from "../src/engine/names";
import { createDraftState } from "../src/engine/draft";
import { europeanClass } from "../src/engine/worldDatabase";
import { KNOWN_NAME_NATIONS, normalizeNation, nationalName } from "../src/engine/names";
import { regenSurnames } from "../src/engine/regenSurnames";
import { NHL_ROSTERS } from "../src/data/nhl-2026-27";
import { portraitUrl } from "../src/ui/portrait";
import { PORTRAIT_COUNT } from "../src/engine/regenPortraitIndex";

test("Dutch family particles survive jersey and bench abbreviations",()=>{
  assert.equal(familyName("Joost van den Berg"),"van den Berg");
  assert.equal(familyName("  Stijn   de Wit  "),"de Wit");
  assert.equal(familyName("Thijs van Vliet"),"van Vliet");
  assert.equal(familyName("Victor Hedman"),"Hedman");
  const town=nationalHometown("NLD","17",["Gelderland"]);
  assert.equal(town.country,"NED");
  assert.equal(town.city,"Nijmegen");
  assert.equal(nationalHometown("DEN","6",["Nordjylland"]).region,"Nordjylland");
});

test("each generated nationality has its own usable surname pool",()=>{
  const nhl = new Set(Object.values(NHL_ROSTERS).flat().map(p=>p.lastName));
  for(const code of KNOWN_NAME_NATIONS){
    assert(regenSurnames[code].length >= 16,code);
    assert(regenSurnames[code].every(s=>!nhl.has(s)),code);
    for(let i=0;i<100;i++){
      const name=familyName(nationalName(code,String(i)));
      assert(regenSurnames[code].includes(name),code);
    }
  }
  assert.equal(nationalName("CHE","42"),nationalName("SUI","42"));
});

test("five draft classes have distinct regen surnames within each class and stable offline portraits",()=>{
  const families=new Set<string>(),images=new Set<string>();
  let count=0;
  for(let year=2028;year<=2032;year++){
    const prospects=createDraftState(year,new RNG(year)).prospects.filter(p=>p.source==="generated");
    // A name collision must not cause an established European junior
    // to disappear from the draft or be renamed by the filler pool.
    const byId=new Map(prospects.map(({player})=>[player.id,player.name]));
    for(const {player} of europeanClass(year)){
      if(player.identitySource==="generated")
        assert.equal(byId.get(`draft-${year}-${player.id}`),player.name);
    }
    const names=new Set<string>();
    for(const {player:p} of prospects){
      const surname=familyName(p.name);
      assert(regenSurnames[normalizeNation(p.nation)].includes(surname));
      assert(!names.has(surname),surname);
      const image=portraitUrl(p)!;
      assert(image.startsWith("data:image/jpeg;base64,"));
      assert.equal(portraitUrl(JSON.parse(JSON.stringify(p))),image);
      names.add(surname); families.add(surname);images.add(image);count++;
    }
  }
  assert.equal(images.size,PORTRAIT_COUNT);
  console.log({regens:count,uniqueSurnames:families.size,portraits:images.size});
});
