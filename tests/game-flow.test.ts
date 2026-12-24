import test from "node:test";
import assert from "node:assert/strict";
import { gameFlow } from "../src/engine/gameFlow";
import type { Event } from "../src/engine/types";

const shot=(time:number,team="TOR",xg?:number,type:Event["type"]="shot"):Event=>
  ({time,team,xg,type,score:[0,0],x:20,y:10,player:"",text:""});
const match={home:"TOR",away:"NYR",duration:3600,so:false,ot:false};

test("chance windows keep the horn, goals and shot map in the same interval",()=>{
  const goal=shot(1200,"NYR",.4,"goal");
  const f=gameFlow({...match,events:[goal,shot(0,"TOR",.07),shot(1200.1,"TOR",.25),shot(3600,"NYR",.12)]})!;
  assert.equal(f.key,"xg");assert.equal(f.windows.length,12);
  assert.equal(f.most,f.windows[3]);
  assert.equal(f.windows[3].events[0],goal);
  assert.deepEqual(f.most.away,{goals:1,shots:1,xg:.4});
  assert.equal(f.windows[4].home.shots,1);
  assert.equal(f.windows[11].away.shots,1);
  assert.equal(f.windows.flatMap(w=>w.events).length,4);
});
test("a legacy log of zeroes highlights a real, selectable interval even when shots are tied",()=>{
  const flow=gameFlow({...match,events:[shot(-1),shot(902,"TOR",0),shot(943,"NYR",0)]})!;
  assert.equal(flow.key,"shots");
  assert.equal(flow.most.from,900);
  assert.equal(flow.most.events.length,2);
});
test("extended OT gets separate windows and old logs use shots without inventing xG",()=>{
  assert.equal(gameFlow({...match,events:[]}),undefined);
  const f=gameFlow({...match,ot:true,duration:4850,events:[shot(333,"TOR",.3),
    shot(4800,"NYR"),shot(4850,"TOR",.09,"goal"),shot(4900,"NYR",0,"shootout")]})!;
  assert.equal(f.key,"shots");assert.equal(f.windows.length,17);
  assert.equal(f.windows[15].away.shots,1);
  assert.equal(f.windows.at(-1)?.to,4850);
  assert.equal(f.windows.flatMap(w=>w.events).length,3);
});
