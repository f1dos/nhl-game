import test from "node:test";
import assert from "node:assert/strict";
import { newGame } from "../src/engine/database";
import { advanceDeadline, answerDeadlineOffer, advanceDay, continueGame, ensureManagementState } from "../src/engine/management";
import { evaluateTrade, executeTrade, tradeDeadlineDate, tradeWindowOpen } from "../src/engine/trades";

test("deadline arrival leaves time to complete a trade and closes the next day", () => {
  const game = ensureManagementState(newGame("CAR", 76));
  game.calendar!.date = "2027-03-04";
  assert.equal(continueGame(game, "week"), 1);
  assert.equal(game.calendar!.date, "2027-03-05");
  assert(game.events!.some(e => e.date === game.calendar!.date && e.action === "trades" && e.priority === "critical"));
  assert(tradeWindowOpen(game));
  const club = game.teams.find(t => t.id === game.user)!;
  let completed = false;
  for (const partner of game.teams.filter(t => t !== club)) {
    for (const give of club.farm ?? []) {
      const take = partner.farm?.find(p => evaluateTrade(game, partner.id, [give.id], [p.id]).accepted);
      if (!take) continue;
      executeTrade(game, partner.id, [give.id], [take.id]);
      assert.equal(game.transactions!.at(-1)!.date, game.calendar!.date);
      completed = true;
      break;
    }
    if (completed) break;
  }
  assert(completed);
  advanceDay(game);
  assert.equal(game.calendar!.date, "2027-03-06");
  assert.equal(tradeWindowOpen(game), false);
});

test("hourly and full skips simulate the same market across save reloads", () => {
  let game = ensureManagementState(newGame("CAR", 76));
  game.calendar!.date = tradeDeadlineDate(game.year);
  const fast = structuredClone(game);
  advanceDeadline(fast,true);
  for (let hour = 10; hour <= 15; hour++) {
    advanceDeadline(game);
    assert.equal(game.deadlineMarket!.hour,hour);
    if (hour === 12) game = JSON.parse(JSON.stringify(game));
  }
  assert.deepEqual(game.deadlineMarket,fast.deadlineMarket);
  const wire = (g: typeof game) => g.transactions?.filter(t => t.date === game.calendar!.date);
  assert.deepEqual(wire(game),wire(fast));
  assert((wire(game)?.length ?? 0) >= 3);
  assert(game.deadlineMarket!.offers.length > 0);
  assert(game.deadlineMarket!.offers.every(o => o.status === "expired"));
  assert.equal(tradeWindowOpen(game),false);
  advanceDeadline(game,true);
  assert.deepEqual(wire(game),wire(fast));
});

test("accepting an incoming bid transfers the two players only once", () => {
  const game = ensureManagementState(newGame("CAR", 76));
  game.calendar!.date = tradeDeadlineDate(game.year);
  while (!game.deadlineMarket?.offers.length && (game.deadlineMarket?.hour ?? 9) < 15) advanceDeadline(game);
  const offer = game.deadlineMarket!.offers[0];
  assert(offer);
  answerDeadlineOffer(game,offer.hour,true);
  assert.equal(offer.status,"accepted");
  assert(offer.takePicks?.length);
  for (const id of offer.takePicks) {
    assert.equal(game.draftAssets!.find(p => p.id === id)?.currentTeam, game.user);
  }
  const user = game.teams.find(t => t.id === game.user)!;
  assert([...user.players,...user.farm ?? []].some(p => p.id === offer.take));
  const count = game.transactions!.length;
  answerDeadlineOffer(game,offer.hour,true);
  assert.equal(game.transactions!.length,count);
});
