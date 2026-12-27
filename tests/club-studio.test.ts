import type {Player} from "../src/engine/types";
import {homeCuts,homeSweater,dressScene} from "../src/ui/homeSweater";
import {clubDesigns} from "../src/ui/sweaterCharts";
import {lockerRoster,roomBays,roomSlots} from "../src/ui/lockerLayout";
import {applyInk} from "../src/ui/roomPrint";
import {familyName} from "../src/engine/familyName";
import test from "node:test";
import assert from "node:assert/strict";
import clubs from "../src/data/world-2026-27.json";
import nhl from "../src/assets/scoreboard-crests.json";
import projections from "../src/assets/clubhouse/rugs.json";
import {worldMarks} from "../src/engine/worldMarks";

test("the meeting room can show the catalog's vector marks without network access",()=>{
  for(const {id,logo} of clubs){
    if(logo?.endsWith(".svg")){
      const src=worldMarks[id];
      assert.ok(src.startsWith("data:image/svg+xml;"),id);
      assert.match(decodeURIComponent(src.slice(src.indexOf(",")+1)),/<svg\b/i,id);
    }
  }
});

test("each playable club has its floor crest centred inside the panoramic photograph",()=>{
  for(const code of [...Object.keys(nhl),...clubs.map(c=>c.id)]){
    const axes=projections[code as keyof typeof projections];
    assert.ok(axes?.length===5 && axes.every(Number.isFinite),code);
    const [width,tilt,height,x,y]=axes;
    assert.ok(width>0 && height>0 && height<width,code);
    // CentreCrest maps the emblem to ±82 units. The carpet itself may
    // run off the near edge of the photograph on a low camera.
    const dx=.82*(width+Math.abs(tilt)), dy=.82*height;
    assert.ok(x>dx && x+dx<1600 && y>dy && y+dy<900,code);
  }
});

test("every home locker uses a declared team cut, including lower divisions",()=>{
  for(const id of Object.keys(nhl))assert.ok(clubDesigns[id],id);
  for(const club of clubs){
    assert.ok(homeCuts[club.id],club.id);
    const kit=homeSweater(club);
    for(const color of [kit.ink,kit.name,kit.body,kit.helmet,...kit.hem,...kit.sleeve])
      assert.match(color,/^#[a-f0-9]{6}$/i,club.id);
    assert.notEqual(kit.ink.toLowerCase(),kit.body.toLowerCase(),club.id);
  }
});

test("locker signs, player selection, sewn numbers and side bays agree",()=>{
  assert.equal(familyName("Joel Eriksson Ek"),"Eriksson Ek");
  const players=Array.from({length:21},(_,i)=>({id:String(i),number:i+1} as Player));
  const bays=roomBays({players,captainId:"20"});
  const slots=roomSlots(bays);
  assert.equal(slots[4],players[20]);
  assert.equal(new Set(slots).size,13);
  assert.deepEqual(slots.slice(9),[players[8],players[9],players[10],players[11]]);
  const ordered=lockerRoster(players,bays);
  assert.deepEqual(ordered.slice(0,13),[11,9,7,5,3,1,21,2,4,6,8,10,12].map(n=>players[n-1]));
  assert.equal(new Set(ordered).size,players.length);
  const sparse=roomSlots(roomBays({players:players.slice(0,2)}));
  assert.equal(sparse[4],players[0]);
  assert.equal(sparse[3],players[1]);
  assert.equal(sparse[0],undefined);
});

test("printed numbers follow cloth shadows and cannot cover a stick in front",()=>{
  const cloth=new Uint8ClampedArray([122,122,122,255,171,171,171,255,4,13,16,255]);
  const ids=new Uint8ClampedArray([255,132,128,255,255,132,128,255,0,0,0,255]);
  const uv=new Uint8ClampedArray([128,128,16,255,128,128,16,255,128,128,0,255]);
  const kit=homeSweater({id:"MIN",color:"#104536",accent:"#eadbbc"});
  const light=new Uint8ClampedArray(3);
  dressScene(cloth,ids,kit,light,3);
  const ink={size:4,data:new Uint8ClampedArray(64).fill(255)};
  applyInk(cloth,uv,[ink],false,light);
  assert.ok(cloth[0]>82&&cloth[0]<cloth[4]*.6);
  assert.equal(cloth[4],255);
  assert.deepEqual(Array.from(cloth.slice(8)),[4,13,16,255]);
});

test("mic graphics only land on the illuminated face of the insert",()=>{
  const frame=new Uint8ClampedArray([150,150,150,255,230,230,230,255,60,55,50,255]);
  const uv=new Uint8ClampedArray([128,128,255,255,128,128,255,255,0,0,0,255]);
  const ink={size:4,data:new Uint8ClampedArray(Array(16).fill([190,32,28,255]).flat())};
  applyInk(frame,uv,[ink],true);
  assert.ok(frame[4]>frame[0]&&frame[5]>frame[1]&&frame[0]>frame[1]);
  assert.deepEqual(Array.from(frame.slice(8)),[60,55,50,255]);
});
