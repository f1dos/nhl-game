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
  const player = (club: string, name: string) => {
    const team = g.teams.find((t) => t.id === club)!;
    // Opening assignments can put the same trade asset in the AHL.
    const asset = [...team.players, ...(team.farm ?? [])].find((p) => p.name.includes(name));
    assert.ok(asset, `Missing ${club} trade asset: ${name}`);
    return asset;
  };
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
  assert(!evaluateTrade(g, "MTL", offer, target, { givePicks: first }).accepted);
  const fair = [offer[0],player("VAN","Willander").id];
  assert(!evaluateTrade(g,"MTL",fair,target,{givePicks:first}).accepted);
  assert(evaluateTrade(g,"MTL",fair,target,{givePicks:[...first,"2029-1-VAN"]}).accepted);
  assert(!evaluateTrade(g,"CBJ",[player("VAN","Rossi").id],[player("CBJ","Fantilli").id],{givePicks:first}).accepted);
  assert(!evaluateTrade(g,"CBJ",[offer[0]],[player("CBJ","Jet Greaves").id],{givePicks:["2027-2-DAL"]}).accepted);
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

test("upside affects both depth and NHL value, without relying on short-term form", () => {
  const team = newGame("VAN",270630,"en").teams.find(t=>t.id==="VAN")!;
  const junior = {...team.players[0], pos:"C" as const, age:20, ovr:74, potential:89, formAdjustment:0};
  const veteran = {...junior,age:30};
  assert(tradeValue(junior)>tradeValue({...junior,potential:77})+70);
  assert(tradeValue(junior)>tradeValue(veteran)+70);
  assert.equal(tradeValue(junior),tradeValue({...junior,ovr:76,formAdjustment:2,potentialBeforeForm:89,potential:91}));
  assert(tradeValue({...junior,age:25,pos:"G"})>tradeValue({...junior,age:25}));
});

test("stockpiling picks alone cannot buy a high-ceiling farm player", () => {
  const g=newGame("VAN",270630,"en");
  ensureManagementState(g);
  const prospect=g.teams.find(t=>t.id==="CBJ")!.farm![0];
  Object.assign(prospect,{ovr:71,age:19,potential:91,formAdjustment:0,contractSource:"generated"});
  const assets={givePicks:["2027-1-VAN","2028-1-VAN","2029-1-VAN"]};
  assert.throws(()=>executeTrade(g,"CBJ",[],[prospect.id],assets),/High upside/);
});
