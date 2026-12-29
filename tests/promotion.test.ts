import test from "node:test";
import assert from "node:assert/strict";
import { newGame } from "../src/engine/database";
import {
  preparePromotion,
  advancePromotion,
  pathway,
  eligible,
  validDivisions,
} from "../src/engine/promotion";
import { nextSeason, advance } from "../src/engine/season";
import { marketClubs, marketRoster } from "../src/engine/marketDirectory";
import { worldClubs } from "../src/engine/worldDatabase";
import { validateSave } from "../src/engine/saves";
import { leagues, seasonGames } from "../src/engine/worldRules";
import { portraitUrl } from "../src/ui/portrait";
import type { Game } from "../src/engine/types";
import {
  ensureManagementState,
  selectFranchiseStrategy,
} from "../src/engine/management";

const resume = (g: Game) => validateSave(JSON.parse(JSON.stringify(g)));
function setup(id: string, place = 1, champion = id) {
  const g = newGame(id, 36482, "en");
  ensureManagementState(g);
  selectFranchiseStrategy(g, "wild-card-hunt");
  const order = g.teams.filter((t) => t.id !== id);
  order.splice(
    place - 1,
    0,
    g.teams.find((t) => t.id === id)!,
  );
  order.forEach((t, i) => {
    t.record.pts = 80 - i;
    t.record.gp = seasonGames(g);
  });
  const runner = order.find((t) => t.id !== champion)!.id;
  g.phase = "offseason";
  g.history.push({ year: g.year, champion, points: 80 });
  g.bracket = [
    [{ a: champion, b: runner, wins: [4, 0], winner: champion, games: [] }],
  ];
  preparePromotion(g);
  return g;
}
function play(g: Game, win: boolean) {
  const d = g.pyramid!.current!;
  assert.ok(d.pending);
  advancePromotion(g, "one", {
    goals: (d.pending.home === g.user) === win ? [3, 1] : [1, 3],
    ot: false,
  });
}
function finish(g: Game, win: boolean) {
  let count = 0;
  while (g.pyramid?.current?.pending) {
    assert.ok(++count <= 14);
    play(g, win);
  }
}
test("No movement invented for closed or independent competitions", () => {
  for (const id of [
    "KHL",
    "VHL",
    "ICE",
    "ALPS",
    "EIHL",
    "NIHL",
    "METAL",
    "DIV1",
    "NED",
    "NED2",
    undefined,
  ] as const)
    assert.equal(pathway(id), undefined);
});
test("Swedish champion keeps its own players in SHL, plays and can return with the same save", () => {
  let g = setup("AIK");
  const user = g.teams.find((t) => t.id === g.user)!;
  const player = user.players.find((q) => q.years > 1 && q.age < 31)!;
  const age = player.age;
  const d = g.pyramid!.current!;
  assert.deepEqual(d.up, ["AIK"]);
  assert.equal(d.down.length, 1);
  nextSeason(g);
  g = resume(g);
  assert.equal(g.competition, "SHL");
  assert.equal(g.rules.cap, leagues.SHL.cap);
  assert.equal(
    g.teams
      .find((t) => t.id === "AIK")!
      .players.find((q) => q.id === player.id)!.age,
    age + 1,
  );
  assert.ok(g.europe!.ihl.field.includes("AIK"));
  assert.ok(!g.europe!.chl.field.includes("AIK"));
  assert.equal(
    marketClubs(g, "HA").some((t) => t.id === "AIK"),
    false,
  );
  assert.ok(marketClubs(g, "HA").some((t) => t.id === d.down[0]));
  assert.ok(marketRoster(g, "HA", d.down[0]).every((c) => c.league === "HA"));
  const duplicate = structuredClone(g);
  duplicate.pyramid!.other[0].id = "AIK";
  assert.throws(() => validateSave(duplicate));
  advance(g);
  g.teams.forEach((t, i) => {
    t.record.pts = t.id === "AIK" ? 0 : i + 20;
  });
  g.phase = "offseason";
  g.bracket = [];
  g.history.push({
    year: g.year,
    champion: g.teams.find((t) => t.id !== "AIK")!.id,
    points: 0,
  });
  preparePromotion(g);
  finish(g, false);
  assert.deepEqual(g.pyramid!.current!.down, ["AIK"]);
  nextSeason(g);
  g = resume(g);
  assert.equal(g.competition, "HA");
  assert.equal(g.europe, undefined);
  assert.equal(g.pyramid!.history.length, 2);
  const generated = [...g.teams,...g.pyramid!.other]
    .flatMap((t) => [...t.players,...t.farm ?? []])
    .find((q) => q.id.startsWith("entrant-"));
  assert.ok(generated);
  assert.match(portraitUrl(generated), /^data:image\/(jpeg|webp|png)/);
});
test("Czech playoff resumes between games, requires 4 wins and rejects a forged result", () => {
  let g = setup("ZLN");
  play(g, true);
  play(g, false);
  g = resume(g);
  assert.equal(g.pyramid!.current!.games.length, 2);
  assert.equal(g.pyramid!.current!.pending!.home, "ZLN");
  const bad = structuredClone(g);
  bad.pyramid!.current!.up = ["ZLN"];
  assert.throws(() => validateSave(bad));
  finish(g, true);
  assert.deepEqual(g.pyramid!.current!.up, ["ZLN"]);
  assert.equal(g.pyramid!.current!.games.length, 5);
  nextSeason(g);
  assert.equal(resume(g).competition, "ELH");
  const b = setup("PDB");
  assert.equal(b.pyramid!.current!.unlicensed, "PDB");
});
test("German licence and Swiss qualification are separate gates", () => {
  const a = setup("DRE");
  assert.deepEqual(a.pyramid!.current!.up, ["DRE"]);
  const b = setup("BIE");
  assert.deepEqual(b.pyramid!.current!.up, []);
  assert.equal(b.pyramid!.current!.unlicensed, "BIE");
  const c = setup("VIS");
  assert.equal(eligible(c, "GCK"), false);
  assert.equal(c.pyramid!.current!.pending!.stage, "challenge");
  finish(c, true);
  const d = c.pyramid!.current!;
  assert.deepEqual(d.up, ["VIS"]);
  assert.ok(d.games.filter((m) => m.stage === "survival").length >= 4);
  assert.equal(d.games.filter((m) => m.stage === "challenge").length, 4);
  nextSeason(c);
  assert.equal(resume(c).competition, "NL");
});
test("Slovak qualifying pool plays 24 games in both directions and keeps the top two", () => {
  let g = setup("MTN");
  play(g, true);
  g = resume(g);
  finish(g, true);
  const d = g.pyramid!.current!;
  assert.equal(d.games.length, 24);
  assert.equal(d.group!.length, 4);
  assert.equal(d.group![0].id, g.user);
  assert.equal(d.group![0].pts, 36);
  for (const t of d.group!)
    for (const b of d.group!.filter((x) => x !== t))
      assert.equal(
        d.games.filter((m) => m.home === t.id && m.away === b.id).length,
        2,
      );
  assert.equal(
    d.group!.reduce((n, t) => n + t.pts, 0),
    72,
  );
  assert.equal(d.up.length, d.down.length);
  nextSeason(g);
  assert.equal(resume(g).competition, "SVK");
});
test("Finnish transition is applied once, the following season has direct promotion", () => {
  const g = setup("TUT", 6, "KET");
  finish(g, true);
  const d = g.pyramid!.current!;
  assert.deepEqual(d.up, []);
  assert.equal(d.down.length, 3);
  assert.equal(d.outside.length, 2);
  nextSeason(g);
  assert.equal(resume(g).teams.length, 10);
  assert.equal(seasonGames(g), 54);
  assert.equal(g.pyramid!.other.length, 14);
  g.phase = "offseason";
  g.history.push({ year: g.year, champion: "TUT", points: 63 });
  preparePromotion(g);
  assert.deepEqual(g.pyramid!.current!.up, ["TUT"]);
  nextSeason(g);
  assert.equal(resume(g).teams.length, 14);
  assert.equal(seasonGames(g), 52);
  assert.equal(g.competition, "LIIGA");
  const outsider = setup("HMS", 9, "KET");
  outsider.pyramid!.current!.job = "KET";
  nextSeason(outsider);
  assert.equal(resume(outsider).user, "KET");
});
test("Real faces default to Unicode initials, generated faces keep their assigned portrait", () => {
  const g = newGame("AIK", 255, "en"),
    real = g.teams[0].players[0];
  const p = { ...real, headshot: undefined, name: "Šimon Němec" };
  assert.match(decodeURIComponent(portraitUrl(p)), />ŠN</);
  assert.equal(
    portraitUrl({ ...p, headshot: "https://example.test/actual.png" }),
    "https://example.test/actual.png",
  );
  for (const headshot of [
    "https://hckosice.sk/sites/default/files/2026-11/anonym_0.png",
    "https://assets.holema.de/core/image/GBPTCMBQL5PTAM3CGVSGC",
  ])
    assert.equal(portraitUrl({ ...p, headshot }), portraitUrl(p));
  const regen = {
    ...p,
    id: "regen-2027-01",
    identitySource: "generated" as const,
  };
  const jpg = portraitUrl(regen);
  assert.match(jpg, /^data:image\/(jpeg|webp|png)/);
  assert.equal(portraitUrl({ ...regen, age: 30 }), jpg);
  assert.equal(validDivisions(g), true);
  assert.ok(worldClubs.some((t) => t.id === "AIK"));
});
