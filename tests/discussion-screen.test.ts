import { test } from "node:test";
import assert from "node:assert/strict";
import { Window } from "happy-dom";
import { indexedDB, IDBKeyRange } from "fake-indexeddb";
const window = new Window({ url: "http://localhost:5173" });
for (const key of [
  "window",
  "document",
  "navigator",
  "HTMLElement",
  "HTMLInputElement",
  "Node",
  "MutationObserver",
  "localStorage",
  "getComputedStyle",
])
  Object.defineProperty(globalThis, key, {
    value: key === "window" ? window : (window as any)[key],
    configurable: true,
  });
Object.assign(globalThis, { indexedDB, IDBKeyRange });
const React = await import("react");
const { render, screen, fireEvent, cleanup, within } = await import("@testing-library/react");
const { default: PlayerConversation } = await import("../src/ui/PlayerConversation");
const { default: PressConference } = await import("../src/ui/PressConference");
const {newGame}=await import("../src/engine/database");
const {ensureManagementState}=await import("../src/engine/management");

test("both three-turn discussions can be completed using visible controls",()=>{
  let game=ensureManagementState(newGame("TOR",44211,"en"));
  const edit=(fn:(g:typeof game)=>void)=>{const copy=structuredClone(game);fn(copy);game=copy};
  const getPlayer=()=>game.teams.find(t=>t.id===game.user)!.players[0];
  const navigate=(container:HTMLElement)=>{
    const node=container.querySelector(".deep-talk")!;
    assert.ok(node);
    fireEvent.click(node.querySelector("summary")!);
    for(const n of [4,3,4]){
      const buttons=node.querySelectorAll(".deep-choices button");
      assert.equal(buttons.length,n);
      fireEvent.click(buttons[1]);
    }
  };
  const chat=render(React.createElement(PlayerConversation,{game,player:getPlayer(),edit,onClose:()=>{}}));
  navigate(chat.container);
  assert.equal(getPlayer().conversationHistory?.[0].transcript?.length,7);
  cleanup();
  const view=()=>React.createElement(PressConference,{game,edit,date:game.calendar!.date,type:"pre-match"});
  const mic=render(view());
  for(let i=0;i<3;i++){
    fireEvent.click(mic.container.querySelector(".mic-answers button")!);
    mic.rerender(view());
  }
  navigate(mic.container);
  mic.rerender(view());
  assert.equal(mic.container.querySelector(".deep-talk"),null);
  assert.equal(mic.container.querySelectorAll(".deep-log strong").length,2);
  assert.ok(game.pressHistory?.[0].discussion);
  cleanup();
});
