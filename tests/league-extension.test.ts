import test from "node:test";
import assert from "node:assert/strict";
import { newGame } from "../src/engine/database";
import { advance, nextSeason } from "../src/engine/season";
import { validateSave } from "../src/engine/saves";
import {
  ensureManagementState,
  selectFranchiseStrategy,
} from "../src/engine/management";
import {
  advanceSpengler,
  pendingSpengler,
  playSpengler,
} from "../src/engine/spengler";
import { nationalTable } from "../src/engine/crossLeague";
import { worldClubs } from "../src/engine/worldDatabase";
import {
  moveDivisions,
  preparePromotion,
  advancePromotion,
  validDivisions,
} from "../src/engine/promotion";
import { marketClubs } from "../src/engine/marketDirectory";
import { salaryTotal } from "../src/engine/contracts";
import { dateForRound } from "../src/engine/seasonCalendar";
import type { LeagueId } from "../src/engine/worldRules";
import type { Game } from "../src/engine/types";
function start(id: LeagueId) {
  const g = newGame(
    id === "NL" ? "HCD" : worldClubs.find((c) => c.league === id)!.id,
    731,
    "en",
  );
  ensureManagementState(g);
  selectFranchiseStrategy(g, "wild-card-hunt");
  assert.equal(g.competition, id);
  return g;
}
const load = (g: Game) => validateSave(JSON.parse(JSON.stringify(g)));

test("Davos has two pools and 11 games, pauses for the host, and never alters domestic standings", () => {
  const g = start("NL");
  for (const f of g.schedule)
    assert.doesNotMatch(
      dateForRound(g, f.round).toISOString(),
      /2026-12-2[6-9]|2026-12-3[01]/,
    );
  const c = g.europe!.spengler!;
  assert.deepEqual(c.groups, [
    ["SCL", "MAN", "ILV"],
    ["FHC", "USC", "HCD"],
  ]);
  let mine = 0;
  for (let day = 26; day <= 31; day++) {
    g.calendar!.date = "2026-12-" + day;
    advanceSpengler(g, g.calendar!.date, true);
    const f = pendingSpengler(g);
    if (f) {
      mine++;
      assert.equal(pendingSpengler(load(g))?.home, f.home);
      playSpengler(g, f);
      assert.throws(() => playSpengler(g, f));
    }
  }
  assert.ok(mine >= 3);
  assert.ok(c.champion);
  assert.equal(c.games.filter((f) => f.goals).length, 11);
  assert.ok(
    g.teams.every((t) => !t.record.gp && t.players.every((p) => !p.stats.gp)),
  );
  assert.equal(load(g).europe!.spengler!.champion, c.champion);
  c.games[10].goals = [2, 2];
  assert.throws(() => load(g));
});
test("Erste fixtures count once for OB I and Romanian pools have different lengths", () => {
  const g = start("ERSTE");
  while (g.phase === "regular") advance(g);
  const table = nationalTable(load(g));
  assert.equal(table.length, 6);
  assert.ok(table.every((t) => t.gp === 20));
  assert.equal(
    table.reduce((sum, t) => sum + t.pts, 0),
    180,
  );
  assert.ok(!marketClubs(g, "HUN").length);
  const ro = start("ROU");
  for (let i = 0; i < 14; i++) advance(ro);
  const continuation = load(ro);
  assert.deepEqual(
    continuation.teams.map((t) => t.split!.points).sort(),
    [0, 0, 1, 1, 2, 2, 3, 3],
  );
  while (continuation.phase === "regular") advance(continuation);
  assert.ok(
    load(continuation).teams.every(
      (t) => t.record.gp === (t.split!.seed <= 4 ? 20 : 26),
    ),
  );
  assert.equal(continuation.bracket[0].length, 2);
});
test("Hockeyettan winner moves up while two separate Swedish playdowns are preserved", () => {
  const g = start("HET");
  g.phase = "offseason";
  g.history.push({ year: g.year, champion: g.user, points: 80 });
  preparePromotion(g);
  advancePromotion(g, "all");
  assert.ok(validDivisions(g));
  const d = g.pyramid!.current!;
  assert.equal(d.thirdChampion, g.user);
  assert.ok(d.thirdLoser);
  assert.ok(d.down.length === 1 && d.up.length === 1);
  const farm = d.thirdLoser;
  moveDivisions(g);
  g.year++;
  assert.equal(g.competition, "HA");
  assert.ok(validDivisions(g));
  assert.equal(g.pyramid!.other.find((t) => t.id === farm)!.competition, "HET");
  assert.equal(
    new Set([...g.pyramid!.other, ...g.teams].map((t) => t.id)).size,
    145,
  );
});
test("Norway expands once, France carries points into its twelve-game survival round", () => {
  for (const league of ["NOR2", "FRA2"] as const) {
    const g = start(league);
    g.phase = "offseason";
    g.history.push({ year: g.year, champion: g.user, points: 80 });
    preparePromotion(g);
    advancePromotion(g, "all");
    const d = g.pyramid!.current!;
    if (league === "NOR2") assert.deepEqual(d.down, []);
    else {
      assert.equal(d.games.length, 12);
      const sum = d.upperOrder
        .slice(-4)
        .reduce(
          (n, id) => n + g.pyramid!.other.find((t) => t.id === id)!.record.pts,
          0,
        );
      assert.equal(
        d.group!.reduce((n, t) => n + t.pts, 0),
        sum + 36,
      );
    }
    moveDivisions(g);
    g.year++;
    assert.ok(validDivisions(g));
    assert.equal(g.teams.length, league === "NOR2" ? 10 : 12);
  }
});
test("WHL offseason loads, graduating players leave, active clubs keep enough young players", () => {
  const g = start("WHL");
  while (g.phase !== "offseason") advance(g);
  assert.equal(g.round, 72);
  const next = load(g);
  nextSeason(next);
  const restored = load(next);
  for (const t of restored.teams) {
    assert.ok(t.players.length >= 20 && t.players.every((p) => p.age <= 20));
    assert.ok(salaryTotal(t) <= restored.rules.cap + 1e-8);
  }
});

import { limits, isImport } from "../src/engine/registration";
import { leagueFirstRound, leagueNextRound, seriesFormat } from "../src/engine/worldRules";
import { addSplits, orderTeams } from "../src/engine/tableOrder";
import type { Result } from "../src/engine/types";
test("Latvian calendars, common local pool, tiebreakers and fixed semifinal paths",()=>{
  for(const id of ["LAT2","OHLV"] as const){
    const g=start(id);
    const [a,b]=g.teams;
    assert.equal(limits(a,2026).match,id==="LAT2"?5:7);
    for(const t of g.teams){
      const games=g.schedule.filter(f=>f.home===t.id||f.away===t.id);
      assert.equal(games.length,id==="LAT2"?21:32);
      for(const other of g.teams.filter(x=>x!==t))
        assert.equal(games.filter(f=>f.home===other.id||f.away===other.id).length,id==="LAT2"?3:4);
    }
    for(const nation of ["LAT","LTU","EST","UKR","EE","LVA"])
      assert.equal(isImport(a,{...a.players[0],nation,secondNation:undefined}),false);
    assert.ok(isImport(a,{...a.players[0],nation:"FIN",secondNation:undefined}));
    assert.ok(!isImport(a,{...a.players[0],nation:"FIN",secondNation:"UKR"}));
    const q=leagueFirstRound(id,g.teams);
    assert.equal(q.length,2);
    q[0].winner=q[0].b;
    q[1].winner=q[1].a;
    const semi=leagueNextRound(id,g.teams,[q])!;
    assert.deepEqual(semi.map(m=>[m.a,m.b]),[[a.id,g.teams[3].id],[b.id,g.teams[5].id]]);
    assert.deepEqual([0,1,2].map(n=>seriesFormat(id,n)),id==="LAT2"?["aggregate",2,3]:[3,4,4]);
    const match={home:a.id,away:b.id,goals:[3,2],events:[]} as unknown as Result;
    addSplits(a,match,0,2,true);
    addSplits(b,match,1,0,false);
    b.record.gf=50;
    b.record.w=5;
    assert.equal(orderTeams([b,a])[0].id,a.id);
  }
});
