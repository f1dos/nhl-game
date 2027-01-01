import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { newGame } from "../src/engine/database";
import { ensureManagementState } from "../src/engine/management";
import { evaluateTrade, executeTrade, tradeValue } from "../src/engine/trades";
import { ClubFinance } from "../src/ui/ClubFinance";
import { playerMatchRank, searchKey } from "../src/ui/playerSearch";

test("Vancouver cannot buy a core player with a depth player and a second", () => {
  const g = newGame("VAN", 270630, "en");
  ensureManagementState(g);
  const player = (club: string, name: string) =>
    g.teams
      .find((t) => t.id === club)!
      .players.find((p) => p.name.includes(name))!;
  for (const [club, name, from, pick] of [
    ["MTL", "Fowler", "Meril", "2027-2-DAL"],
    ["CAR", "K'Andre Miller", "Crotty", "2028-2-CBJ"],
    ["NYR", "Lafren", "Bains", "2028-2-VAN"],
    ["CBJ", "Fantilli", "Quillan", "2028-2-CBJ"],
  ]) {
    const target = player(club, name);
    const give = [player("VAN", from).id];
    const take = [target.id];
    const prior = tradeValue(target);
    target.ovr -= 2;
    target.formAdjustment = (target.formAdjustment ?? 0) - 2;
    assert.equal(tradeValue(target), prior);
    assert.throws(
      () => executeTrade(g, club, give, take, { givePicks: [pick] }),
      /OVR/,
    );
    assert.throws(
      () =>
        executeTrade(g, club, give, take, { givePicks: [pick, "2027-1-VAN"] }),
      /OVR/,
    );
  }
  const offer = [player("VAN", "Meril").id, player("VAN", "Lekkerim").id];
  const target = [player("MTL", "Fowler").id];
  const first = ["2027-1-VAN"];
  // Montreal’s own future first is pledged. Give it a transferable first for the net-pick test.
  const other = g.draftAssets!.find((p) => p.id === "2028-1-VAN")!;
  other.currentTeam = "MTL";
  assert.match(
    evaluateTrade(g, "MTL", offer, target, {
      givePicks: first,
      takePicks: [other.id],
    }).reason,
    /OVR/,
  );
  assert(evaluateTrade(g, "MTL", offer, target, { givePicks: first }).accepted);
});

test("finance shows one millions suffix per NHL balance for both seasons", () => {
  const game = newGame("VAN", 270630, "en");
  ensureManagementState(game);
  const html = renderToStaticMarkup(
    createElement(ClubFinance, { game, edit: () => {}, contracts: () => {} }),
  );
  const rows = html.split('class="cf-balance"').slice(1);
  assert.equal(rows.length, 2);
  for (const row of rows) {
    const text = row.split("</strong>")[0].replace(/<[^>]*>/g, "");
    assert.match(text, /\$\d+\.\d{2}M$/);
  }
});

test("name searches match diacritics and punctuation, with exact surnames before fragments", () => {
  assert.equal(searchKey(" K’Andre   MILLER "), searchKey("K'Andre Miller"));
  assert.equal(searchKey("Meriläinen"), "merilainen");
  assert.equal(searchKey("J.T. Miller"), "jt miller");
  const own = playerMatchRank("K'Andre Miller", "miller", "active", true);
  const other = playerMatchRank("J.T. Miller", "miller", "active", false);
  const farm = playerMatchRank("Tommy Miller", "miller", "reserve", true);
  assert(own < other && other < farm);
  assert(
    playerMatchRank("Tommy Miller", "tommy miller", "reserve", false) <
      playerMatchRank("K'Andre Miller", "tommy miller", "active", true),
  );
  assert(
    playerMatchRank("K'Andre Miller", "miller") <
      playerMatchRank("Milleron", "miller"),
  );
  assert(
    playerMatchRank("J.T. Miller", "jt miller") <
      playerMatchRank("T.J. Miller", "jt miller"),
  );
});
