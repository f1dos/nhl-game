import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {SRGBColorSpace} from "three";
import {NHL_ROSTERS} from "../src/data/nhl-2026-27";
import {kitFor} from "../src/ui/teamKit";
import {clubDesigns,leadershipPatch,makeBands,patternFor} from "../src/ui/uniformPattern";

const club=(id:string)=>({id,color:"#abcdef",logoUrl:""});
test("each home and road kit has its own dye chart and legible thread colours",()=>{
  assert.deepEqual(Object.keys(clubDesigns).sort(),Object.keys(NHL_ROSTERS).sort());
  const distinct=new Set<string>();
  for(const id of Object.keys(NHL_ROSTERS))for(const away of [false,true]){
    const kit=kitFor(club(id),away);
    const p=patternFor(kit);
    assert.equal(p.road,away);
    assert.notEqual(p.ink,kit.jersey);
    assert.notEqual(p.name,kit.jersey);
    for(const ink of [p.ink,p.outline,p.name,p.yoke,p.tape,p.welt,p.piping,p.cuff,p.edge,...p.hem,...p.sleeve,...p.sock,...p.hoop]){
      assert.match(ink,/^#[0-9a-f]{6}$/i,id);
    }
    const jersey=makeBands(kit),sock=makeBands(kit,true);
    assert.equal(jersey.colorSpace,SRGBColorSpace);
    assert.equal(jersey.image.height,2);
    assert.equal(sock.image.width,1);
    assert.equal(jersey.generateMipmaps,false);
    const digest=createHash("sha256");
    for(const tex of [jersey,sock]){
      const data=tex.image.data as Uint8Array;
      assert.equal(data.length,tex.image.width*tex.image.height*4);
      assert.ok(data.every((v,i)=>i%4!==3 || v===255));
      digest.update(data);
      tex.dispose();
    }
    distinct.add(digest.digest("hex"));
  }
  assert.equal(distinct.size,64);
});

test("Rangers road sweaters keep the blue shoulder, scarlet piping and white cuffs",()=>{
  const kit=kitFor(club("NYR"),true), road=patternFor(kit);
  assert.equal(road.word,"RANGERS");
  assert.equal(road.yoke,kit.trim);
  assert.equal(road.piping,kit.accent);
  assert.equal(road.cuff,kit.jersey);
  assert.deepEqual([road.ink,road.outline],[kit.accent,kit.trim]);
  assert.deepEqual([...new Set(road.hem)],[kit.trim,"#f3f5f4",kit.accent]);
  assert.deepEqual(road.sleeve,road.hem);
  assert.equal(patternFor(kitFor(club("NYR"),false)).yoke,kit.trim);
});

test("road and home charts preserve club marks and different sleeve and waist patterns",()=>{
  const sea=patternFor(kitFor(club("SEA"),true));
  assert.ok(sea.sleeve.includes("#c92c36"));
  assert.equal(patternFor(kitFor(club("CAR"),true)).word,"CANES");
  assert.equal(patternFor(kitFor(club("CAR"),false)).word,undefined);
  assert.equal(patternFor(kitFor(club("NYR"),false)).word,"RANGERS");
  assert.notDeepEqual(patternFor(kitFor(club("CHI"),false)).hem,patternFor(kitFor(club("CHI"),false)).sleeve);
  assert.ok(patternFor(kitFor(club("MTL"),false)).hoop.length>0);
  assert.equal(patternFor(kitFor(club("MTL"),true)).hoop.length,0);
  assert.ok(patternFor(kitFor(club("NEW"),false)).sleeve.length>0);
});

test("captain and alternate markings follow the current lineup, including reassignment",()=>{
  const team={...club("BOS"),captainId:"one",alternateCaptainIds:["two","three"]};
  const kit=kitFor(team,false);
  assert.deepEqual(["one","two","three","four"].map(id=>leadershipPatch(kit,id)),["C","A","A",""]);
  const changed=kitFor({...team,captainId:"four"},true);
  assert.equal(leadershipPatch(changed,"one"),"");
  assert.equal(leadershipPatch(changed,"four"),"C");
  assert.equal(leadershipPatch(kitFor(club("BOS"),false),"one"),"");
  const demo={...club("MTL"),players:[{name:"Nick Suzuki",id:"14"}]};
  assert.equal(kitFor(demo,false).captainId,"14");
  assert.equal(kitFor({...demo,captainId:"other"},true).captainId,"other");
  assert.equal(kitFor({...demo,id:"BUF"},true).captainId,undefined);
});
