// Run real regular seasons, playoffs, draft/rollover and save round trips.
// node --import tsx scripts/career-sample.ts 3 NHL ELH SHL KHL
import { newGame } from "../src/engine/database";
import { advance, nextSeason } from "../src/engine/season";
import { validateSave } from "../src/engine/saves";
import { leagueTeams } from "../src/engine/worldDatabase";
import { seriesFormat, type LeagueId } from "../src/engine/worldRules";
import { salaryTotal } from "../src/engine/contracts";
import { strict as assert } from "node:assert";
import { fullStrengthPay, nhlPayrollFloor } from "../src/engine/payrollPlan";
import { rolesFor } from "../src/engine/ratings";
import { outlookStage } from "../src/engine/playerOutlook";
import { ageOnDate } from "../src/engine/playerAge";
import { dateForRound } from "../src/engine/seasonCalendar";
import { payrollLimit } from "../src/engine/europePay";
import { northCareer } from "../src/engine/expandedRules";

const [count = "3", ...codes] = process.argv.slice(2);
assert.ok(
  Number.isSafeInteger(+count) && +count > 0 && codes.length,
  "Provide a positive number of seasons and at least one league",
);
let failures = 0;
const belowFloor=(game:ReturnType<typeof newGame>)=>game.competition?[]:game.teams
  .filter(t=>t.id!==game.user && fullStrengthPay(t)+1e-6<nhlPayrollFloor(game.rules.cap))
  .map(t=>[t.id,Number(fullStrengthPay(t).toFixed(2))]);
for (const league of codes) {
  try {
    const club =
      league === "NHL" ? "SJS" : leagueTeams(league as LeagueId)[0].id;
    const seed=Number(process.env.HM27_SEED||45105);
    let game = newGame(club, seed, "en");
    for (let i = 0; i < Number(count); i++) {
      const lowStart=belowFloor(game);
      let rounds = 0,
        shots = 0,
        goals = 0,
        fixtures = 0,
        powerGoals = 0,
        powerPlays = 0,
        minutes = 0,
        complaints = 0;
      const asks = new Set<string>();
      const european = !!game.competition && !northCareer(game.competition);
      const clubs = new Map(game.teams.map(t => [t.id, t]));
      const youth = { skaterMinutes: 0, u23: 0, u20: 0, goalieMinutes: 0,
        u23Goalies: 0, schoolAppearances: 0, unattributed: 0 };
      while (game.phase !== "offseason") {
        const day = european && game.phase === "regular"
          ? dateForRound(game).toISOString().slice(0, 10) : undefined;
        advance(game, undefined, (r) => {
          shots += r.shots[0] + r.shots[1];
          goals += r.goals[0] + r.goals[1] - Number(r.so);
          powerGoals += r.pp[0] + r.pp[1];
          powerPlays += r.ppo[0] + r.ppo[1];
          fixtures++;
          if (day && r.iceMinutes) {
            const played = new Set(Object.keys(r.iceMinutes).filter(id => r.iceMinutes![id] > 0));
            for (const id of [r.home, r.away]) {
              const team = clubs.get(id)!;
              // A temporary call-up may be back in school by the time the
              // season ends. Count each player once, on the day of the game.
              const school = team.school?.players ?? [];
              for (const p of [...team.players, ...(team.farm ?? []), ...school]) {
                if (!played.delete(p.id)) continue;
                const n = r.iceMinutes[p.id], age = ageOnDate(p, day);
                assert.ok(Number.isFinite(n) && n <= r.duration / 60 + .5);
                if (school.some(q => q.id === p.id)) youth.schoolAppearances++;
                if (p.pos === "G") {
                  youth.goalieMinutes += n;
                  if (age < 23) youth.u23Goalies += n;
                } else {
                  youth.skaterMinutes += n;
                  if (age < 23) youth.u23 += n;
                  if (age < 20) youth.u20 += n;
                }
              }
            }
            youth.unattributed += played.size;
          }
          assert.ok(r.goals[0] !== r.goals[1] ||
            (game.phase==="playoffs" && seriesFormat(game.competition,game.playoffRound)==="aggregate" && !r.so));
        });
        for (const t of game.teams)
          for (const p of t.players) {
            if (p.tradeRequest?.reason === "usage") asks.add(p.id);
            if (outlookStage(p, t.id, game.year) === "blocked") complaints++;
            minutes++;
          }
        assert.ok(++rounds < 200);
      }
      const year = game.year;
      const champ = game.history.at(-1)?.champion;
      assert.ok(champ && fixtures > 0);
      // The next season may take place in another division.
      const current = game.competition ?? "NHL";
      const cap = game.rules.cap;
      const activeClubs = game.teams.length;
      const awards = game.awards?.filter((a) => a.year === year).length;
      const payroll =
        game.teams.reduce((n, t) => n + salaryTotal(t), 0) / activeClubs;
      const market = game.internationalMarket?.length;
      const fa = game.freeAgents?.length;
      const below=belowFloor(game);
      const keepers=game.draft?.prospects?.filter(p=>p.player.pos==="G").length;
      const activeKids=game.teams.flatMap(t=>t.players).filter(p=>p.age<=22 &&
        (p.history.find(h=>h.year===year&&!h.stage)?.stats.gp??0)>=Math.max(1,Math.floor(game.teams[0].record.gp*.4))).length;
      const short = game.teams
        .filter(
          (t) =>
            t.players.length < 20 ||
            t.players.filter((p) => p.pos === "G").length < 2,
        )
        .map((t) => t.id);
      const active = game.teams.flatMap((t) => t.players);
      const starters = new Set(active.map((p) => p.id));
      assert.equal(starters.size, active.length);
      const over = game.teams.filter(
        (t) => salaryTotal(t) > (european ? payrollLimit(game,t) : game.rules.cap) + 0.001,
      );
      const means = game.teams.map(
        (t) => t.players.reduce((n, p) => n + p.ovr, 0) / t.players.length,
      );
      const wrong = active.filter(
        (p) => !p.archetype || !rolesFor(p.pos).includes(p.archetype),
      ).length;
      const ovr = active.reduce((n, p) => n + p.ovr, 0) / active.length;
      const age = active.reduce((n, p) => n + p.age, 0) / active.length;
      const u23 = active.filter((p) => p.age <= 22).length;
      const max = Math.max(...active.map((p) => p.ovr));
      nextSeason(game);
      const json = JSON.stringify(game);
      game = validateSave(JSON.parse(json));
      assert.equal(game.year, year + 1);
      const registered = game.teams.flatMap((t) => [
        ...t.players,
        ...(t.farm ?? []),
        ...(t.prospects ?? []),
      ]);
      const reused =
        registered.length - new Set(registered.map((p) => p.id)).size;
      const badCap = registered.filter(
        (p) => p.ovr - (p.formAdjustment ?? 0) > p.potential,
      ).length;
      const after = game.teams
        .flatMap((t) => t.players)
        .filter((p) => starters.has(p.id));
      const bands = [22, 26, 30, 34, 41].map((hi, j) => {
        const a = after.filter(
          (p) => p.age > [0, 22, 26, 30, 34][j] && p.age <= hi,
        );
        const mean =
          a.reduce((n, p) => n + (p.developmentLog?.[0]?.delta ?? 0), 0) /
          Math.max(1, a.length);
        return [a.length, +mean.toFixed(2)];
      });
      console.log(
        JSON.stringify({
          league,
          club,
          competition: game.competition ?? "NHL",
          current,
          activeClubs, seed, lowStart, below, keepers, activeKids,
          youth: european ? youth : undefined,
          cap,
          payroll,
          age,
          ovr,
          u23,
          max,
          awards,
          market,
          fa,
          short,
          wrong,
          reused,
          badCap,
          pp: powerPlays ? (100 * powerGoals) / powerPlays : null,
          trade: (game.transactions ?? []).filter(
            (x) => x.year === year && !x.historical && x.kind === "trade",
          ).length,
          kb: Math.ceil(Buffer.byteLength(json) / 1024),
          year,
          champ,
          fixtures,
          shots: shots / fixtures,
          goals: goals / fixtures,
          over: over.map((t) => t.id),
          rating: means.reduce((n, v) => n + v, 0) / means.length,
          blocked: complaints / minutes,
          asks: asks.size,
          bands,
        }),
      );
    }
  } catch (e) {
    failures++;
    console.error(league, e);
  }
}
process.exitCode = Number(failures > 0);
