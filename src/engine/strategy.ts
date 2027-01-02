import type {
  FranchiseObjective,
  FranchiseStrategy,
  Game,
  ManagerEmployment,
  ObjectiveMetric,
  ObjectiveTier,
} from "./types";
import { isRussian, tx } from "./text";

export const STRATEGY_LABELS: Record<
  FranchiseStrategy,
  { ru: string; en: string }
> = {
  "draft-lottery": { ru: "Перестройка через драфт", en: "Draft Lottery Team" },
  "wild-card-hunt": { ru: "Борьба за уайлд-кард", en: "Wild Card Hunt" },
  "playoff-breakthrough": {
    ru: "Выход во второй раунд",
    en: "Playoff Breakthrough",
  },
  "stanley-cup": { ru: "Борьба за Кубок Стэнли", en: "Stanley Cup Contender" },
};

export function strategyLabels(g:Pick<Game,"competition">){
  return !g.competition ? STRATEGY_LABELS : {
    "draft-lottery":{ru:"Ставка на молодёжь",en:"Develop young talent"},
    "wild-card-hunt":{ru:"Выход в плей-офф",en:"Make the playoffs"},
    "playoff-breakthrough": STRATEGY_LABELS["playoff-breakthrough"],
    "stanley-cup":{ru:"Борьба за чемпионство",en:"Challenge for the title"},
  };
}
export const STRATEGY_POLICIES: Record<
  FranchiseStrategy,
  {
    roster: string;
    youth: string;
    finance: string;
    picks: string;
    veteranContractFactor: number;
    youngContractFactor: number;
  }
> = {
  "draft-lottery": {
    roster:
      "Ветераны доступны для обмена; игровое время получают игроки до 24 лет.",
    youth: "Максимальный приоритет развития и терпение к ошибкам молодёжи.",
    finance:
      "Не брать длинные дорогие контракты; сохранить минимум $8M пространства.",
    picks: "Пики 1–3 раундов защищены и оцениваются выше текущего усиления.",
    veteranContractFactor: 1.12,
    youngContractFactor: 0.95,
  },
  "wild-card-hunt": {
    roster: "Сбалансированный состав без продажи главных будущих активов.",
    youth: "Молодёжь получает шанс, если готова помогать уже сейчас.",
    finance: "Сохранить $4M для точечного усиления по ходу сезона.",
    picks: "Первый раунд защищён; средние пики можно использовать в сделках.",
    veteranContractFactor: 1,
    youngContractFactor: 1,
  },
  "playoff-breakthrough": {
    roster: "Приоритет глубины, спецбригад и игроков с опытом плей-офф.",
    youth: "Развитие продолжается, но место в составе нужно заслужить.",
    finance: "Допустимо использовать почти весь потолок для победы в серии.",
    picks: "Пики после первого раунда доступны ради игрока основного состава.",
    veteranContractFactor: 0.97,
    youngContractFactor: 1.02,
  },
  "stanley-cup": {
    roster:
      "Только готовые к Кубку игроки; слабые позиции усиливаются немедленно.",
    youth: "Проспекты могут стать обменными активами ради звезды или глубины.",
    finance:
      "Использовать весь потолок, но не создавать неконтролируемый долг.",
    picks: "Будущие пики доступны ради игрока, меняющего шансы на Кубок.",
    veteranContractFactor: 0.92,
    youngContractFactor: 1.05,
  },
};

const POLICIES_EN: Record<
  FranchiseStrategy,
  { roster: string; youth: string; finance: string; picks: string }
> = {
  "draft-lottery": {
    roster: "Veterans are available for trade; ice time goes to players aged 24 and under.",
    youth: "Top development priority and patience with young players' mistakes.",
    finance: "No long, expensive contracts; keep at least $8M in cap space.",
    picks: "Round 1–3 picks are protected and valued above immediate upgrades.",
  },
  "wild-card-hunt": {
    roster: "A balanced roster without selling the key future assets.",
    youth: "Young players get a chance if they can help right now.",
    finance: "Keep $4M for targeted upgrades during the season.",
    picks: "The first round is protected; mid-round picks can be used in trades.",
  },
  "playoff-breakthrough": {
    roster: "Priority on depth, special teams and players with playoff experience.",
    youth: "Development continues, but roster spots must be earned.",
    finance: "Using almost the entire cap to win a series is acceptable.",
    picks: "Picks after the first round are available for a roster player.",
  },
  "stanley-cup": {
    roster: "Only Cup-ready players; weak positions are upgraded immediately.",
    youth: "Prospects can become trade chips for a star or for depth.",
    finance: "Use the full cap without creating uncontrolled future debt.",
    picks: "Future picks are available for a player who changes the Cup odds.",
  },
};

/** Strategy policy texts in the career's language. */
export function strategyPolicy(
  strategy: FranchiseStrategy,
  language?: string,
) {
  const policy = STRATEGY_POLICIES[strategy];
  return isRussian({ language }) ? policy : { ...policy, ...POLICIES_EN[strategy] };
}

/** English versions of the objective titles and details (keyed by Russian). */
const OBJECTIVE_EN: Record<string, string> = {
  "Доверить место молодым": "Give young players regular roles",
  "Три хоккеиста не старше 24 лет должны сыграть по 40 матчей регулярного сезона.": "Give three players aged 24 or younger at least 40 regular season games each.",
  "Конкурентный состав": "Stay competitive",
  "Набрать не менее 75 очков в регулярном сезоне.": "Earn at least 75 regular season points.",
  "Молодая основа":"Young core",
  "Оставить в основе минимум шесть игроков до 24 лет включительно.":"Keep six players aged 24 or younger on the first team.",
  "Сохранить в основе четверых игроков до 24 лет включительно.":"Keep four players aged 24 or younger on the first team.",
  "Выиграть чемпионат":"Win the championship",
  "Закончить плей-офф победой в финале.":"Win the playoff final.",
  "Две победы в сериях":"Two series wins",
  "Топ-4":"Top four",
  "Финишировать в первой четвёрке своей таблицы.":"Finish in the top four of your standings.",
  "Стабильный результат":"Consistent results",
  "Занять место в первой шестёрке своей таблицы.":"Finish in the top six of your standings.",
  "Финансовый запас":"Budget reserve",
  "Оставить не менее $4M в бюджете.":"Keep at least $4M available.",
  "Не жертвовать перестройкой": "Don't sacrifice the rebuild",
  "Завершить сезон не выше 12-го места конференции и сохранить шанс на высокий пик.":
    "Finish no higher than 12th in the conference and keep the chance of a high pick.",
  "Омолодить основу": "Get younger at the core",
  "Дать постоянное место в NHL минимум шести игрокам не старше 24 лет.":
    "Give a regular NHL spot to at least six players aged 24 or younger.",
  "Сохранить финансовую гибкость": "Keep financial flexibility",
  "Закончить сезон минимум с $8M свободного пространства.":
    "Finish the season with at least $8M in cap space.",
  "Накопить капитал драфта": "Build draft capital",
  "Сохранить или получить минимум девять пиков первых трёх раундов на три года.":
    "Keep or acquire at least nine picks in the first three rounds over three years.",
  "Остаться в гонке за Wild Card": "Stay in the Wild Card race",
  "Завершить сезон в зоне плей-офф.": "Finish the season in a playoff spot.",
  "Финишировать в первой восьмёрке": "Finish in the top eight",
  "Занять 7–8 место конференции или выше.":
    "Finish 7th–8th in the conference or higher.",
  "Не остановить развитие": "Keep development going",
  "Сохранить минимум четырёх молодых игроков в составе NHL.":
    "Keep at least four young players on the NHL roster.",
  "Резерв на дедлайн": "Deadline reserve",
  "Сохранить минимум $4M пространства под потолком.":
    "Keep at least $4M of cap space.",
  "Пройти первый раунд": "Win a playoff round",
  "Победить минимум в одной серии плей-офф.":
    "Win at least one playoff series.",
  "Уверенно выйти в плей-офф": "Make the playoffs comfortably",
  "Попадание в плей-офф обязательно.": "Making the playoffs is mandatory.",
  "Сохранить раздевалку": "Keep the room together",
  "Средняя мораль основного состава должна быть не ниже 70.":
    "Average roster morale must be at least 70.",
  "Выиграть Кубок Стэнли": "Win the Stanley Cup",
  "Любой другой итог сезона не соответствует конкурентному окну клуба.":
    "Any other outcome falls short of the club's competitive window.",
  "Дойти минимум до финала конференции": "Reach at least the conference final",
  "Победить минимум в двух сериях плей-офф.":
    "Win at least two playoff series.",
  "Домашний лёд": "Home ice",
  "Завершить регулярный сезон в топ-4 конференции.":
    "Finish the regular season in the conference top 4.",
  "Кубковая атмосфера": "Cup atmosphere",
  "Средняя мораль состава должна быть не ниже 75.":
    "Average roster morale must be at least 75.",
  "Выиграть принципиальное противостояние": "Win the rivalry",
};
const OBJECTIVE_RU = Object.fromEntries(
  Object.entries(OBJECTIVE_EN).map(([ru, en]) => [en, ru]),
);

/** Translate one stored objective text (works for saves in either language). */
export function objectiveText(text: string, language?: string) {
  if (isRussian({ language })) {
    const rivalry = text.match(/^Win at least two games against: (.+)\.$/);
    if (rivalry) return `Добиться победы минимум в двух матчах: ${rivalry[1]}.`;
    return OBJECTIVE_RU[text] ?? text;
  }
  const exact = OBJECTIVE_EN[text];
  if (exact) return exact;
  const rivalry = text.match(/^Добиться победы минимум в двух матчах: (.+)\.$/);
  if (rivalry) return `Win at least two games against: ${rivalry[1]}.`;
  return text;
}

/** Objective title and detail in the career's language. */
export function localizeObjective(
  objective: Pick<FranchiseObjective, "title" | "detail">,
  language?: string,
) {
  return {
    title: objectiveText(objective.title, language),
    detail: objectiveText(objective.detail, language),
  };
}

type ObjectiveTemplate = Omit<
  FranchiseObjective,
  "id" | "season" | "progress" | "completed" | "evaluated"
>;

const objective = (
  tier: ObjectiveTier,
  metric: ObjectiveMetric,
  title: string,
  detail: string,
  target: number,
): ObjectiveTemplate => ({ tier, metric, title, detail, target });

function templates(strategy: FranchiseStrategy): ObjectiveTemplate[] {
  if (strategy === "draft-lottery")
    return [
      objective(
        "critical",
        "young-regulars",
        "Доверить место молодым",
        "Три хоккеиста не старше 24 лет должны сыграть по 40 матчей регулярного сезона.",
        3,
      ),
      objective(
        "major",
        "season-points",
        "Конкурентный состав",
        "Набрать не менее 75 очков в регулярном сезоне.",
        75,
      ),
      objective(
        "supporting",
        "cap-space",
        "Сохранить финансовую гибкость",
        "Закончить сезон минимум с $8M свободного пространства.",
        8,
      ),
      objective(
        "supporting",
        "premium-draft-picks",
        "Накопить капитал драфта",
        "Сохранить или получить минимум девять пиков первых трёх раундов на три года.",
        9,
      ),
    ];
  if (strategy === "wild-card-hunt")
    return [
      objective(
        "critical",
        "playoff-qualification",
        "Остаться в гонке за Wild Card",
        "Завершить сезон в зоне плей-офф.",
        1,
      ),
      objective(
        "major",
        "conference-finish",
        "Финишировать в первой восьмёрке",
        "Занять 7–8 место конференции или выше.",
        8,
      ),
      objective(
        "supporting",
        "young-nhl-players",
        "Не остановить развитие",
        "Сохранить минимум четырёх молодых игроков в составе NHL.",
        4,
      ),
      objective(
        "supporting",
        "cap-space",
        "Резерв на дедлайн",
        "Сохранить минимум $4M пространства под потолком.",
        4,
      ),
    ];
  if (strategy === "playoff-breakthrough")
    return [
      objective(
        "critical",
        "playoff-round-wins",
        "Пройти первый раунд",
        "Победить минимум в одной серии плей-офф.",
        1,
      ),
      objective(
        "major",
        "playoff-qualification",
        "Уверенно выйти в плей-офф",
        "Попадание в плей-офф обязательно.",
        1,
      ),
      objective(
        "supporting",
        "team-morale",
        "Сохранить раздевалку",
        "Средняя мораль основного состава должна быть не ниже 70.",
        70,
      ),
    ];
  return [
    objective(
      "critical",
      "stanley-cup",
      "Выиграть Кубок Стэнли",
      "Любой другой итог сезона не соответствует конкурентному окну клуба.",
      1,
    ),
    objective(
      "major",
      "playoff-round-wins",
      "Дойти минимум до финала конференции",
      "Победить минимум в двух сериях плей-офф.",
      2,
    ),
    objective(
      "supporting",
      "conference-finish",
      "Домашний лёд",
      "Завершить регулярный сезон в топ-4 конференции.",
      4,
    ),
    objective(
      "supporting",
      "team-morale",
      "Кубковая атмосфера",
      "Средняя мораль состава должна быть не ниже 75.",
      75,
    ),
  ];
}

export function defaultEmployment(): ManagerEmployment {
  return {
    confidence: 70,
    status: "secure",
    seasonsReviewed: 0,
    criticalFailures: 0,
  };
}

function leagueObjectives(strategy:FranchiseStrategy){
  const youth=objective("supporting","young-nhl-players","Не остановить развитие","Сохранить в основе четверых игроков до 24 лет включительно.",4);
  const morale=objective("major","team-morale","Сохранить раздевалку","Средняя мораль основного состава должна быть не ниже 70.",70);
  const space=objective("supporting","cap-space","Финансовый запас","Оставить не менее $4M в бюджете.",4);
  if(strategy==="draft-lottery")return [
    objective("critical","young-nhl-players","Молодая основа","Оставить в основе минимум шесть игроков до 24 лет включительно.",6),morale,space];
  if(strategy==="wild-card-hunt")return [
    templates(strategy)[0],objective("major","conference-finish","Стабильный результат","Занять место в первой шестёрке своей таблицы.",6),youth,space];
  if(strategy==="stanley-cup")return [
    objective("critical","stanley-cup","Выиграть чемпионат","Закончить плей-офф победой в финале.",1),
    objective("major","playoff-round-wins","Две победы в сериях","Победить минимум в двух сериях плей-офф.",2),
    objective("supporting","conference-finish","Топ-4","Финишировать в первой четвёрке своей таблицы.",4),morale];
  return templates(strategy);
}
export function createSeasonObjectives(
  strategy: FranchiseStrategy,
  season: number,
  language?: string,
  competition?: Game["competition"],
): FranchiseObjective[] {
  return (competition?leagueObjectives(strategy):templates(strategy)).map((item, index) => ({
    ...item,
    ...localizeObjective(item, language ?? "ru"),
    id: `${season}-${strategy}-${index}`,
    season,
    progress: 0,
    completed: false,
    evaluated: false,
  }));
}

function conferencePosition(g: Game) {
  const user = g.teams.find((team) => team.id === g.user)!;
  const table = g.teams
    .filter((team) => team.conference === user.conference)
    .sort(
      (a, b) =>
        b.record.pts - a.record.pts ||
        b.record.w - a.record.w ||
        b.record.gf - b.record.ga - (a.record.gf - a.record.ga),
    );
  return table.findIndex((team) => team.id === g.user) + 1;
}

export function objectiveProgress(g: Game, metric: ObjectiveMetric) {
  const team = g.teams.find((club) => club.id === g.user)!;
  if (metric === "season-points") return team.record.pts;
  if (metric === "young-regulars") {
    // At playoff seeding the game archives the regular season and resets stats.
    return team.players.filter(p => {
      if (p.age > 24) return false;
      const season = p.history.find(h => h.year === g.year && h.stage !== "playoffs");
      return (season?.stats.gp ?? (g.phase === "regular" ? p.stats.gp : 0)) >= 40;
    }).length;
  }
  if (metric === "conference-finish") return conferencePosition(g);
  if (metric === "playoff-qualification")
    return g.bracket.some(round=>round.some((series) => [series.a, series.b].includes(g.user)))
      ? 1
      : 0;
  if (metric === "playoff-round-wins")
    return g.bracket.filter((round) =>
      round.some((series) => series.winner === g.user),
    ).length;
  if (metric === "stanley-cup")
    return g.history.some(
      (entry) => entry.year === g.year && entry.champion === g.user,
    )
      ? 1
      : 0;
  if (metric === "young-nhl-players")
    return team.players.filter((player) => player.age <= 24).length;
  if (metric === "cap-space")
    return Math.max(
      0,
      g.rules.cap -
        team.players.reduce((sum, player) => sum + player.salary, 0),
    );
  if (metric === "premium-draft-picks")
    return (g.draftAssets ?? []).filter(
      (asset) => asset.currentTeam === g.user && asset.round <= 3 && asset.year > g.year && asset.year <= g.year + 3,
    ).length;
  if (metric === "rivalry-wins")
    return (g.rivalries ?? [])
      .filter((rivalry) => [rivalry.teamA, rivalry.teamB].includes(g.user))
      .reduce((sum, rivalry) => sum + (rivalry.seasonWins[g.user] ?? 0), 0);
  return (
    team.players.reduce((sum, player) => sum + player.morale, 0) /
    Math.max(1, team.players.length)
  );
}

function objectiveMet(objective: FranchiseObjective, progress: number) {
  if (objective.metric === "conference-finish") {
    if (
      objective.id.includes("-draft-lottery-0") ||
      objective.title === "Не жертвовать перестройкой" ||
      objective.title === OBJECTIVE_EN["Не жертвовать перестройкой"]
    )
      return progress >= objective.target;
    return progress <= objective.target;
  }
  return progress >= objective.target;
}

// Retire the old incentive to finish low, without rewriting a completed review.
export function updateRebuildObjectives(g: Game) {
  if (g.competition || g.franchiseStrategy !== "draft-lottery" || g.strategySeason !== g.year) return;
  const items = g.franchiseObjectives;
  if (!items?.some(o => !o.evaluated && o.id === `${g.year}-draft-lottery-0` && o.metric === "conference-finish")) return;
  const updated = createSeasonObjectives("draft-lottery", g.year, g.language);
  for (const o of items) {
    const replacement = updated.find(n => n.id === o.id);
    if (!o.evaluated && replacement && (o.metric === "conference-finish" || o.metric === "young-nhl-players"))
      Object.assign(o, replacement, {progress:objectiveProgress(g, replacement.metric)});
  }
}

export function refreshObjectives(g: Game, evaluated = false) {
  updateRebuildObjectives(g);
  for (const item of g.franchiseObjectives ?? []) {
    item.progress = Number(objectiveProgress(g, item.metric).toFixed(1));
    item.completed = objectiveMet(item, item.progress);
    if (evaluated) item.evaluated = true;
  }
}

export function chooseSeasonStrategy(g: Game, strategy: FranchiseStrategy) {
  if (g.strategySeason === g.year)
    throw Error(
      tx(
        g,
        "Стратегия на этот сезон уже утверждена",
        "The strategy for this season has already been approved",
      ),
    );
  g.franchiseStrategy = strategy;
  g.strategySeason = g.year;
  g.franchiseObjectives = createSeasonObjectives(strategy, g.year, g.language,g.competition);
  g.managerEmployment ??= defaultEmployment();
  const team = g.teams.find((club) => club.id === g.user)!;
  team.aiProfile && (team.aiProfile.strategy = strategy);
  if (strategy === "draft-lottery") team.training = "balanced";
  if (strategy === "stanley-cup") team.training = "recovery";
  refreshObjectives(g);
}

export function reconsiderSeasonStrategy(g: Game, strategy: FranchiseStrategy) {
  if (g.leadershipStrategyChanged)
    throw Error(
      tx(
        g,
        "Капитан уже использовал единственную возможность пересмотра",
        "The captain has already used the one chance to revisit the strategy",
      ),
    );
  g.strategySeason = undefined;
  chooseSeasonStrategy(g, strategy);
  g.leadershipStrategyChanged = true;
}

export function reviewSeasonStrategy(g: Game) {
  if (!g.franchiseObjectives?.length || g.strategySeason !== g.year) return;
  if (g.franchiseObjectives.every((objective) => objective.evaluated)) return;
  refreshObjectives(g, true);
  const employment = (g.managerEmployment ??= defaultEmployment());
  let delta = 0;
  for (const item of g.franchiseObjectives) {
    const weight =
      item.tier === "critical" ? 35 : item.tier === "major" ? 16 : 7;
    delta += item.completed ? Math.ceil(weight * 0.35) : -weight;
    if (item.tier === "critical" && !item.completed)
      employment.criticalFailures++;
  }
  employment.confidence = Math.max(
    0,
    Math.min(100, employment.confidence + delta),
  );
  employment.seasonsReviewed++;
  employment.lastReview = `${g.year}/${String(g.year + 1).slice(2)}`;
  const met = g.franchiseObjectives.filter(o => o.completed).length;
  const total = g.franchiseObjectives.length;
  const firstSeason = employment.seasonsReviewed === 1 && !g.history.some(h => h.year < g.year);
  const previous = employment.rebuild;
  let extension = false;
  if (!g.competition && g.franchiseStrategy === "draft-lottery") {
    const team = g.teams.find(t => t.id === g.user)!;
    const continuing = previous?.team === g.user && previous.year === g.year - 1;
    const start = continuing ? previous.start : g.year;
    const used = continuing && previous.extensionUsed;
    // One extra review for a genuine rebuild. A new strategy, a single
    // veteran signing or a repeat failure cannot reset the warning.
    extension = met * 2 < total && met > 0 && continuing && !used &&
      g.year - start < 3 && team.record.pts >= previous.points + 2 &&
      objectiveProgress(g, "young-regulars") >= 3;
    employment.rebuild = { team:g.user, start, year:g.year, points:team.record.pts, extensionUsed:used || extension };
  } else {
    delete employment.rebuild;
  }
  employment.status = met * 2 >= total ? "secure" : firstSeason ? "under-pressure" : extension ? "final-warning" : "fired";
  if (extension) {
    g.news.unshift(tx(g,
      "Руководство даёт ещё один сезон за рост очков и игровое время молодёжи. Следующий провал задач приведёт к увольнению.",
      "The board grants one more season for improved results and regular roles for young players. Another failed review will cost you the job."));
    return;
  }
  g.news.unshift(
    employment.status === "fired"
      ? tx(
          g,
          `Совет директоров уволил генерального менеджера ${g.user}: доверие ${employment.confidence}%.`,
          `The board fired the ${g.user} general manager: confidence ${employment.confidence}%.`,
        )
      : tx(
          g,
          `${g.user}: выполнено задач — ${met} из ${total}. ${employment.status === "secure" ? "Совет принимает итоги сезона." : "Совет недоволен результатом первого сезона."}`,
          `${g.user} met ${met} of ${total} objectives. The board ${employment.status === "secure" ? "accepts the season results." : "is dissatisfied with the first season."}`,
        ),
  );
}

export function contractStrategyFactor(g: Game, teamId: string, age: number) {
  if (teamId !== g.user || !g.franchiseStrategy) return 1;
  const policy = STRATEGY_POLICIES[g.franchiseStrategy];
  return age <= 24
    ? policy.youngContractFactor
    : age >= 30
      ? policy.veteranContractFactor
      : 1;
}
