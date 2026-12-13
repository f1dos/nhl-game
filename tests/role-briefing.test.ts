import {test} from "node:test";
import assert from "node:assert/strict";
import {newGame} from "../src/engine/database";
import {conversationOptions,conversationContext,openConversation} from "../src/engine/conversations";

test("the top line, top pair and starting goalie are offered their actual role",()=>{
  const game=newGame("TOR",41);
  const team=game.teams.find(t=>t.id===game.user)!;
  for(const id of [team.lines[0][0],team.defense[0][0],team.goalie]){
    const player=team.players.find(p=>p.id===id)!;
    const ctx=conversationContext(player,team,game);
    assert.ok(ctx.topUnit);
    const options=conversationOptions("role",player,game);
    assert.equal(options.length,6);
    assert.ok(options.find(o=>o.tone==="promise")!.text.en.includes(ctx.slotIn.en));
    for(const {tone,text} of options){
      assert.doesNotMatch(text.en,/higher up|not part of|earn a bigger|more starts/);
      assert.doesNotMatch(text.ru,/поднимешься|выше по составу|не входишь/);
      const state=openConversation(game,player.id,"role",tone);
      assert.deepEqual(state.turns[0].text,text);
      assert.doesNotMatch(state.turns[1].text.en,/hoping for more|path upward/);
    }
  }
  const reserve=team.players.find(p=>p.id===team.lines[3][0])!;
  reserve.ovr=95;
  assert.equal(conversationContext(reserve,team,game).topUnit,false);
});
