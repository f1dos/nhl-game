// Exercise a real calendar career. All edits are managerial choices: move a
// player, set usage, reply to requests and choose a tone. Never write mood,
// dates, demand flags or promise status. This script uses no disk saves.
import assert from "node:assert/strict";
import { newGame } from "../src/engine/database";
import { ensureDraft } from "../src/engine/draft";
import {
  ensureManagementState,
  selectFranchiseStrategy,
  advanceDay,
} from "../src/engine/management";
import {
  replyToRequest,
  processPlayerRequests,
  listingFor,
} from "../src/engine/playerRequests";
import { talkToPlayer } from "../src/engine/conversations";
import { validateSave } from "../src/engine/saves";
import type { Game } from "../src/engine/types";

const reload = (game: Game) => validateSave(JSON.parse(JSON.stringify(game)));
const leaf = (game: Game) => game.teams.find((t) => t.id === game.user)!;
const player = (game: Game) =>
  leaf(game).players.find((p) => p.name === "Auston Matthews")!;
let g = newGame("TOR", 777, "ru");
ensureDraft(g);
ensureManagementState(g);
selectFranchiseStrategy(g, "playoff-breakthrough");
let complaint = false,
  demand = false,
  fork: Game | undefined;
for (let day = 0; day < 140; day++) {
  const team = leaf(g),
    p = player(g);
  const slot = demand ? 0 : 3;
  const current = team.lines.findIndex((row) => row.includes(p.id));
  if (current >= 0 && current !== slot) {
    const pos = team.lines[current].indexOf(p.id);
    [team.lines[current][pos], team.lines[slot][pos]] = [
      team.lines[slot][pos],
      team.lines[current][pos],
    ];
  }
  if (!demand)
    for (const unit of Object.values(team.specialTeams ?? {})) {
      if (!unit?.players.includes(p.id)) continue;
      const reserve = team.players.find(
        (x) => x.pos === p.pos && !x.injury && !unit.players.includes(x.id),
      );
      if (reserve) unit.players[unit.players.indexOf(p.id)] = reserve.id;
    }
  team.tactics.iceTime = {
    preset: "custom",
    forwards: [41, 32, 27, 0],
    defense: [39, 33, 28],
  };
  advanceDay(g);
  for (const request of g.playerRequests?.requests ?? []) {
    if (request.status !== "open") continue;
    if (request.playerId !== p.id || !request.context.usage) {
      replyToRequest(g, request.id, "explain");
      continue;
    }
    console.log(request.date, request.type, request.letter.en);
    if (request.type === "trade") {
      assert.ok(complaint);
      replyToRequest(g, request.id, "accept");
      demand = true;
    } else {
      replyToRequest(g, request.id, "refuse");
      complaint = true;
    }
  }
  if (demand && listingFor(g, p.id)?.reviewOffered) {
    fork = reload(g);
    break;
  }
  if (day % 19 === 0) g = reload(g);
}
assert.ok(
  fork,
  "Expected the player to reconsider after enough top-line shifts",
);
for (const tone of [
  "supportive",
  "calm",
  "challenge",
  "promise",
  "none",
] as const) {
  const branch = reload(fork);
  const p = player(branch);
  const listing = listingFor(branch, p.id)!;
  if (tone !== "none") talkToPlayer(branch, p.id, "future", tone);
  processPlayerRequests(branch);
  if (tone === "none") {
    const deal = branch.playerRequests!.promises.find(
      (q) => q.playerId === p.id && q.kind === "trade",
    )!;
    for (let i = 0; i < 45 && deal.status === "active"; i++) advanceDay(branch);
    assert.equal(deal.status, "broken");
    assert.ok(listing.public);
  }
  const restored = reload(branch);
  const open = listingFor(restored, p.id);
  if (tone === "supportive") assert.equal(open, undefined);
  console.log(
    branch.calendar!.date,
    tone,
    listing.roleTalk,
    open?.public ? "public" : open ? "still listed" : "withdrawn",
    p.morale,
    p.relationship,
  );
}
