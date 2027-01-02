import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { Window } from "happy-dom";
import { indexedDB, IDBKeyRange } from "fake-indexeddb";
import type { Result } from "../src/engine/types";
const win = new Window({ url:"http://localhost:5173" });
for (const key of ["window","document","navigator","HTMLElement","Node","MutationObserver","localStorage","getComputedStyle"] as const) {
  Object.defineProperty(globalThis, key, {
    value:key==="window" ? win : win[key], configurable:true,
  });
}
Object.assign(globalThis, { indexedDB, IDBKeyRange });
const {createElement}=await import("react");
const {render,fireEvent,cleanup}=await import("@testing-library/react");
const {default:GameReport}=await import("../src/ui/GameReport");
const {newGame}=await import("../src/engine/database");
const {simulateMatch}=await import("../src/engine/match");
const {RNG}=await import("../src/engine/random");
afterEach(cleanup);

function fixture(){
  const game=newGame("SJS",103,"en");
  for(let seed=1;seed<=100;seed++){
    const [home,away]=game.teams;
    const result=simulateMatch(structuredClone(home), structuredClone(away), new RNG(seed));
    for(const [side,team] of [home,away].entries()){
      assert.equal(result.events.filter(e=>e.team===team.id&&e.specialTeam==="PP"&&e.type==="goal").length,result.pp[side]);
    }
    if(result.pp.some(Boolean) && result.events.some(e=>e.specialTeam==="SH"))return {game,result};
  }
  throw Error("No short-handed shots in sample");
}
const {game,result}=fixture();
const playable=(r:Result)=>r.events.filter(e=>e.type==="shot"||e.type==="goal");

for(const language of ["en","ru"] as const){
  test("game report filters actual shots by strength and opens penalty log in "+language,()=>{
    const {container}=render(createElement(GameReport,{game:{...game,language},result}));
    const dots=()=>Array.from(container.querySelectorAll('.report-shots circle[role="button"]'));
    const controls=Array.from(container.querySelectorAll(".report-filters button"));
    assert.equal(dots().length,playable(result).length);
    for(const s of ["PP","SH"] as const){
      const label=language==="ru"?(s==="PP"?"БОЛ":"МЕН"):s;
      const button=controls.find(b=>b.textContent===label)!;
      fireEvent.click(button);
      assert.equal(button.getAttribute("aria-pressed"),"true");
      assert.equal(dots().length,playable(result).filter(e=>e.specialTeam===s).length);
      assert.ok(dots().every(x=>x.getAttribute("aria-label")!.includes(" · "+label)));
    }
    // A PP goal must be visible even when the previous map showed SH shots.
    const goals=result.events.filter(e=>e.type==="goal"||e.type==="shootout");
    const goal=goals.findIndex(e=>e.specialTeam==="PP");
    fireEvent.click(container.querySelectorAll(".scoring-list button")[goal]);
    assert.ok(dots().some(d=>d.getAttribute("aria-pressed")==="true"));
    const ledger=container.querySelector(".report-log-choice button:last-child")!;
    fireEvent.click(ledger);
    assert.equal(ledger.getAttribute("aria-pressed"),"true");
    assert.ok(!container.querySelector(".scoring-list"));
    assert.ok(!container.textContent?.includes("NaN"));
  });
}

test("legacy events without manpower tags remain visible and don't guess strength",()=>{
  const legacy=structuredClone(result);
  for(const e of legacy.events)delete e.specialTeam;
  const {container}=render(createElement(GameReport,{game,result:legacy}));
  assert.equal(container.querySelectorAll('.report-filters button[title]').length,0);
  assert.equal(container.querySelectorAll('.report-shots circle[role="button"]').length,playable(legacy).length);
});
