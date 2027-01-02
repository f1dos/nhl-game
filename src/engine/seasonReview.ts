import { setPlayerOverall } from "./ratings";
import type { Game, Player, Team } from "./types";
import { honours } from "./awards";
import { domesticLevel, seasonShare } from "./domesticBalance";
import { textFor } from "./text";

// Compare established scoring forwards against the output expected of their role.
export function belowScoringRole(p: Player, stats: Pick<Player["stats"],"gp"|"g"|"a"|"rated"|"ratingSum">, team?: Team, completedGames?:number) {
  const share=seasonShare(team,completedGames);
  const base = Math.min(p.seasonOpeningOverall ?? p.ovr, p.ovr - (p.formAdjustment ?? 0));
  return base >= (team?.competition?domesticLevel(team)+5:84) && p.pos !== "G" && p.pos !== "D" && stats.gp >= Math.ceil(40*share) &&
    (stats.g + stats.a) / stats.gp < 0.50 && (stats.rated ?? 0) >= Math.ceil(25*share) &&
    (stats.ratingSum ?? 0) / stats.rated! < 7.05;
}

function totals(p: Player, year: number) {
  const regular = p.history.find((h) => h.year === year)?.stats;
  const live = p.stats;
  return {
    gp: (regular?.gp ?? 0) + live.gp,
    minutes: (regular?.toi ?? 0) + live.toi,
    points: (regular?.g ?? 0) + (regular?.a ?? 0) + live.g + live.a,
    shots: (regular?.sa ?? 0) + live.sa,
    allowed: (regular?.ga ?? 0) + live.ga,
    ratings: (regular?.ratingSum ?? 0) + (live.ratingSum ?? 0),
    rated: (regular?.rated ?? 0) + (live.rated ?? 0),
    stars: (regular?.stars ?? 0) + (live.stars ?? 0),
  };
}

/** Freeze the evidence before players age, retire or have their playoff stats cleared. */
export function seasonReviews(g: Game, year = g.year - 1) {
  const t = textFor(g);
  const champion = g.history.find((h) => h.year === year)?.champion;
  const awards = (g.awards ?? []).filter((a) => a.year === year);
  const played = Math.max(...g.teams.map((team) => team.record.gp));
  const names=honours(g);
  const fraction=(team?:Team)=>seasonShare(team,team?.record.gp);
  const leaders = new Set<string>();
  let attempts = 0, conceded = 0;
  for (const team of g.teams) {
    const entries = team.players.map((p) => ({ p, stats: totals(p, year) }));
    for (const {p,stats} of entries) if (p.pos === "G") {
      attempts += stats.shots;
      conceded += stats.allowed;
    }
    for (const defense of [true, false]) {
      const candidates = entries.filter(
        ({ p, stats }) =>
          p.pos !== "G" && (p.pos === "D") === defense && stats.gp >= Math.ceil(35*fraction(team)),
      );
      candidates.sort(
        (a, b) =>
          b.stats.points - a.stats.points || b.stats.stars - a.stats.stars,
      );
      for (const { p } of candidates.slice(0, defense ? 1 : 3))
        leaders.add(p.id);
    }
  }
  // League-wide scoring varies with the generation. A low-scoring year
  // should not turn most starters into perennial award-level goalies.
  const typical = attempts >= 300 * g.teams.length ? 1 - conceded/attempts : .91;
  const strongSave = Math.max(.916, typical + .006);
  const eliteSave = Math.max(.922, typical + .012);
  return (p: Player, team: Team | undefined, active: boolean) => {
    const s = totals(p, year);
    const share=fraction(team);
    const gate=(n:number)=>Math.ceil(n*share);
    const goalie = p.pos === "G";
    const workload = s.minutes / Math.max(1, s.gp);
    const avg = s.ratings / Math.max(1, s.rated);
    const scoring = s.points / Math.max(1, s.gp);
    const saves = 1 - s.allowed / Math.max(1, s.shots);
    const sample = goalie ? s.gp >= gate(22) && s.shots >= gate(450) : s.gp >= gate(30);
    const honors = awards.filter((a) => a.playerId === p.id);
    const cupWins = g.competition && team
      ? Math.max(1,Math.ceil(team.players.reduce((n,q)=>n+(q.pos==="G"?q.stats.wins:0),0)*.5))
      : 8;
    const cupStarter =
      goalie && team?.id === champion && !!champion && p.stats.wins >= cupWins;
    const strong =
      sample &&
      (goalie
        ? saves >= strongSave
        : scoring >= (p.pos === "D" ? 0.58 : 0.78) ||
          (s.rated >= gate(30) && avg >= 7.35));
    const star =
      sample &&
      (goalie
        ? saves >= eliteSave && s.gp >= gate(40)
        : leaders.has(p.id) && (strong || s.stars >= gate(10)));
    const regular = goalie
      ? s.gp >= gate(25) && s.minutes >= gate(1200)
      : s.gp >= gate(35) && workload >= (p.pos === "D" ? 14 : 11);
    const belowRole = belowScoringRole(p, p.history.find(h => h.year === year && !h.stage)?.stats ?? p.stats,team,team?.record.gp);
    const poor = belowRole ||
      sample &&
      (goalie
        ? saves < Math.max(.89, typical - .022)
        : s.rated >= gate(25) &&
          avg < 6.4 &&
          scoring < (p.pos === "D" ? 0.16 : 0.22));
    const limited =
      (team?.competition ? team.record.gp>=Math.ceil(60*seasonShare(team)) : played >= 60) &&
      active &&
      (goalie ? s.minutes < gate(600) : s.gp < gate(18) || workload < 7);
    const injured = (p.injuryBurden ?? 0) >= 20 || p.injury >= 15;
    const protectedSeason = !!honors.length || cupStarter || strong || star;
    const reason = [
      ...honors.map((a) => names[a.key][g.language === "ru" ? "ru" : "en"]),
      cupStarter &&
        t("основной вратарь обладателя Кубка", "Cup-winning starting goalie"),
      star
        ? t("лидер команды", "team leader")
        : strong && t("сильный сезон", "strong season"),
      !protectedSeason &&
        poor &&
        t("низкая результативность", "poor season performance"),
      limited && t("мало игрового времени", "limited ice time"),
      injured && t("пропуски из-за травм", "injury absences"),
      !goalie &&
        s.gp > 0 &&
        t(`${workload.toFixed(1)} мин/матч`, `${workload.toFixed(1)} min/game`),
      goalie &&
        s.shots > 0 &&
        t(
          `${(saves * 100).toFixed(1)}% отражённых бросков`,
          `${(saves * 100).toFixed(1)}% saves`,
        ),
    ]
      .filter(Boolean)
      .join(" · ");
    return {
      protectedSeason,
      belowRole,
      cupSkater: !!champion && team?.id === champion && p.stats.gp >= cupWins,
      elite: !!honors.length || cupStarter || star,
      regular,
      poor,
      limited,
      injured,
      reason,
    };
  };
}

/** Reconcile the regular-season training bonus in completed and imported Cup runs. */
export function reconcileFinishedSeason(g: Game) {
  if (g.phase !== "offseason") return;
  const reviewPlayer = seasonReviews(g, g.year);
  for (const team of g.teams) for (const p of team.players) {
    if (p.seasonOpeningOverall === undefined || p.ovr - (p.formAdjustment ?? 0) <= p.seasonOpeningOverall) continue;
    const review = reviewPlayer(p,team,true);
    if (review.belowRole && !review.protectedSeason)
      setPlayerOverall(p,p.seasonOpeningOverall + (p.formAdjustment ?? 0));
  }
}
