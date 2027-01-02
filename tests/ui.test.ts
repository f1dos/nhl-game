import { test } from "node:test";
import assert from "node:assert/strict";
import { Window } from "happy-dom";
import { indexedDB, IDBKeyRange } from "fake-indexeddb";
const window = new Window({ url: "http://localhost:5173" });
for (const key of [
  "window",
  "document",
  "navigator",
  "HTMLElement",
  "HTMLInputElement",
  "Node",
  "MutationObserver",
  "localStorage",
  "getComputedStyle",
])
  Object.defineProperty(globalThis, key, {
    value: key === "window" ? window : (window as any)[key],
    configurable: true,
  });
Object.assign(globalThis, { indexedDB, IDBKeyRange });
const React = await import("react");
const { render, screen, fireEvent, waitFor, cleanup } =
  await import("@testing-library/react");
const { default: App } = await import("../src/ui/App");
const { default: PlayerConversation } =
  await import("../src/ui/PlayerConversation");
const { newGame } = await import("../src/engine/database");
const { useGame } = await import("../src/store");
const { saveGame, listGames, validateSave } =
  await import("../src/engine/saves");
test("UI flow: club selection, roster, lineup edits, match, replay, league, save/reload", async () => {
  render(React.createElement(App));
  fireEvent.click(await screen.findByRole("button", { name: "Settings" }));
  assert.equal((screen.getByLabelText("Language") as HTMLSelectElement).value, "en");
  assert(screen.getByLabelText("Menu music"));
  assert(screen.getByLabelText("Calendar advance"));
  fireEvent.change(screen.getByLabelText("Language"), { target: { value: "ru" } });
  assert.equal(localStorage.getItem("nhlm27-language"), "ru");
  fireEvent.click(screen.getByRole("button", { name: "Настройки" }));
  assert.equal(document.querySelector(".lobby-club"), null);
  assert.equal(screen.queryByRole("combobox"), null);
  fireEvent.click(await screen.findByRole("button",{name:"Новая карьера"}));
  await waitFor(() => assert(screen.getByText("Начать карьеру")));
  const clubs = () => document.querySelectorAll(".franchise-division .club-card");
  const selection = () => document.querySelector(".club-card[aria-pressed=true]")!;
  assert.equal(clubs().length, 32);
  assert.equal(document.querySelectorAll(".franchise-division").length, 4);
  fireEvent.click(screen.getByRole("button", { name: "Запад" }));
  assert.equal(clubs().length, 16);
  assert(!document.getElementById("pick-TOR"));
  const firstWest = selection().id;
  fireEvent.click(screen.getByRole("button", { name: "Случайный клуб" }));
  assert.notEqual(selection().id, firstWest);
  const pickedWest = selection().id;
  fireEvent.click(screen.getByRole("button", { name: "Все команды" }));
  assert.equal(selection().id, pickedWest);
  fireEvent.click(screen.getByRole("button", { name: /Sabres/ }));
  assert.match(document.querySelector(".club-preview h2")!.textContent!, /Sabres/);
  fireEvent.click(screen.getByRole("button", { name: /Maple Leafs/ }));
  fireEvent.click(screen.getByText("Начать карьеру"));
  assert.equal(useGame.getState().game?.user, "TOR");
  assert.equal(
    useGame.getState().game?.teams[0].players[0].identitySource,
    "nhl-api",
  );
  assert(document.querySelector(".crest.official img"));
  assert(document.querySelector(".top-club-record"));
  assert(screen.getAllByText("РАБОЧИЙ СТОЛ").length > 0);
  assert(document.querySelector(".club-briefing .fixture-stage"));
  assert(screen.getByText("В центре внимания"));
  fireEvent.click(screen.getByText("Матч-центр", { selector: "nav *" }));
  assert(screen.getByText("Сегодня у клуба нет матча"));
  assert.equal(screen.queryByRole("button", { name: "Пропустить матч и получить результат" }), null);
  fireEvent.click(screen.getByRole("button", { name: "Вернуться в кабинет" }));
  const openingDate = useGame.getState().game!.calendar!.date;
  fireEvent.click(screen.getByText("Симулировать до конца сезона"));
  assert.equal(useGame.getState().game!.calendar!.date, openingDate);
  assert.equal(useGame.getState().game!.round, 0);
  fireEvent.click(screen.getByText("Борьба за уайлд-кард"));
  assert(screen.getByRole("dialog"));
  assert.equal(useGame.getState().game?.franchiseStrategy, undefined);
  fireEvent.click(screen.getByText("Утвердить стратегию"));
  assert.equal(useGame.getState().game?.franchiseStrategy, "wild-card-hunt");
  assert(screen.getByText("ЗАДАЧИ СОВЕТА ДИРЕКТОРОВ"));
  fireEvent.click(screen.getByText("Обзор клуба"));
  fireEvent.click(screen.getByText("Скаутинг и драфт"));
  assert(screen.getByText("Центр драфта и скаутинга"));
  assert(screen.getByText("РЕЙТИНГ ПЕРСПЕКТИВНЫХ ИГРОКОВ"));
  fireEvent.click(screen.getByText("Юниоры и лиги"));
  assert(screen.getByText("Юниорские и европейские лиги"));
  assert(screen.getByRole("tab", { name: /OHL/ }));
  assert(document.querySelector(".scout-league-table"));
  fireEvent.click(screen.getByText("Обзор клуба"));
  fireEvent.click(screen.getByText("Настроить тренировки"));
  fireEvent.change(screen.getByLabelText("Training 0 morning"), {
    target: { value: "recovery" },
  });
  assert.equal(
    useGame.getState().game!.teams.find((t) => t.id === "TOR")!
      .trainingSchedule!.days[0].morning,
    "recovery",
  );
  fireEvent.click(screen.getByText("Состав"));
  assert(screen.getByText("ОСНОВНОЙ СОСТАВ NHL"));
  assert(screen.getByText("Фарм-клуб и резерв"));
  fireEvent.change(screen.getByLabelText("Player sort"), {
    target: { value: "rating" },
  });
  const name = useGame.getState().game!.teams.find((t) => t.id === "TOR")!
    .players[0].name;
  fireEvent.change(screen.getByPlaceholderText("Найти игрока…"), {
    target: { value: name },
  });
  assert(screen.getByText(name));
  fireEvent.click(screen.getByText(name));
  assert(screen.getByRole("dialog"));
  assert(screen.getByText(/NHL MODEL/));
  assert(screen.getByText("СТАТУС И КОНТРАКТ"));
  assert(document.querySelector(".attribute-sections"));
  fireEvent.click(screen.getByText("Начать личную встречу"));
  assert(screen.getByText("Разговор с игроком"));
  assert(screen.getByText("Как вы хотите провести разговор?"));
  fireEvent.click(screen.getByText("Поддержать"));
  assert(document.querySelector(".dialogue-result"));
  fireEvent.click(screen.getByRole("button", { name: "Close conversation" }));
  fireEvent.click(screen.getByText("Тактика и звенья"));
  assert(document.querySelector(".chemistry"));
  assert(document.querySelector(".tactic-analysis"));
  const before = useGame.getState().game!.teams.find((t) => t.id === "TOR")!;
  const firstForward = before.lines[0][0];
  const replacement = before.players.find(
    (p) => p.pos !== "D" && p.pos !== "G" && p.id !== firstForward,
  )!;
  fireEvent.change(screen.getAllByRole("combobox", { name: "F lineup" })[0], {
    target: { value: replacement.id },
  });
  assert.equal(
    useGame.getState().game!.teams.find((t) => t.id === "TOR")!.lines[0][0],
    replacement.id,
  );
  fireEvent.change(screen.getByLabelText("Режим продолжения"), {
    target: { value: "next-game" },
  });
  fireEvent.click(screen.getByText("Продолжить"));
  assert.equal(useGame.getState().game?.round, 0);
  assert.equal(document.querySelectorAll(".prep-highlights button").length,4);
  assert(screen.getByText("Моменты в 3D"));
  const quickResult = "Пропустить матч и получить результат";
  assert.equal((screen.getByRole("button", { name: quickResult }) as HTMLButtonElement).disabled, true);
  fireEvent.click(screen.getByRole("button", { name: "Выбрать капитана" }));
  fireEvent.click(screen.getByText("Утвердить лидерскую группу"));
  assert.equal(useGame.getState().game?.leadershipSeason, useGame.getState().game?.year);
  fireEvent.click(screen.getByText("Продолжить"));
  assert.equal((screen.getByRole("button", { name: quickResult }) as HTMLButtonElement).disabled, false);
  fireEvent.click(screen.getByText("Перейти к пресс-конференции"));
  // Multi-question press conference: every reporter gets an answer.
  let asked = 0;
  while (document.querySelector(".presser-answers button")) {
    assert(document.querySelector(".press-avatar"));
    fireEvent.click(document.querySelector(".presser-answers button")!);
    asked++;
  }
  assert.equal(asked, 3);
  assert(screen.getByText("Медиа-обязательства выполнены", { selector: "b" }));
  assert.equal(
    useGame
      .getState()
      .game!.pressHistory!.filter((entry) => entry.type === "pre-match").length,
    3,
  );
  fireEvent.click(screen.getByText("Начать матч"));
  // The match starts on the tactics board without loading a full-game renderer.
  const picker = screen.getByRole("button", { name: "Частота показа моментов" });
  fireEvent.click(picker);
  assert.equal(document.querySelectorAll(".kg-options button").length, 4);
  assert.equal(document.querySelectorAll(".keygame canvas, .broadcast-window").length, 0);
  assert(screen.getByRole("button",{name:"До конца периода"}));
  fireEvent.click(screen.getByText("Обзор клуба"));
  fireEvent.click(screen.getByText("Продолжить"));
  const matchDate = useGame.getState().game?.calendar?.date;
  fireEvent.click(screen.getByRole("button", { name: quickResult }));
  assert(screen.getByText("ИТОГ МАТЧА"));
  assert.notEqual(useGame.getState().game?.calendar?.date, matchDate);
  assert(useGame.getState().game?.last);
  fireEvent.click(screen.getByText("Таблица лиги"));
  assert(screen.getByRole("heading", {name:"Лига и плей-офф"}));
  fireEvent.click(screen.getByRole("button", {name:"Дивизионы"}));
  assert.equal(document.querySelectorAll(".league-table tbody").length, 2);
  fireEvent.click(screen.getByText("Рейтинг силы команд"));
  assert(screen.getByText("РЕЙТИНГ СИЛЫ · NHL 2026/27"));
  fireEvent.click(screen.getByText("Клубы NHL"));
  assert(screen.getByText("Профили клубов"));
  assert(screen.getByText("Основной состав NHL"));
  fireEvent.click(screen.getByText("Пресс-центр"));
  assert(
    screen.getByText(
      "Журналисты задают вопросы по ситуации в команде. Ответы влияют на ожидания фанатов, раздевалку, руководство и отдельных игроков.",
    ),
  );
  fireEvent.click(screen.getByText("Статистика"));
  assert(screen.getByText("РЕЙТИНГ ИГРОКОВ · TOP 50"));
  assert(screen.getAllByText("Connor McDavid").length > 0);
  fireEvent.click(screen.getByText("Контракты и рынок"));
  // Keep this UI-form assertion independent from AI transactions made during
  // the preceding calendar advance; cap enforcement has dedicated tests.
  useGame.getState().game!.rules.cap = 200;
  const expiring = useGame
    .getState()
    .game!.teams.find((t) => t.id === "TOR")!
    .players.find((p) => p.years === 1)!;
  fireEvent.change(screen.getByLabelText("Contract player"), {
    target: { value: expiring.id },
  });
  fireEvent.change(screen.getByLabelText("Contract years"), {target: {value:"2"}});
  const requestedSalary = (
    screen.getByLabelText("Contract salary") as HTMLInputElement
  ).value;
  fireEvent.change(screen.getByLabelText("Contract salary"), {
    target: { value: "0.1" },
  });
  fireEvent.click(screen.getByText("Предложить контракт"));
  assert(screen.getByText("Invalid contract terms"));
  fireEvent.change(screen.getByLabelText("Contract salary"), {
    target: { value: requestedSalary },
  });
  fireEvent.click(screen.getByText("Предложить контракт"));
  await waitFor(() => assert(screen.getByText("Контракт подписан")));
  assert.equal(
    useGame
      .getState()
      .game!.teams.find((t) => t.id === "TOR")!
      .players.find((p) => p.id === expiring.id)!.extension?.years,
    2,
  );
  fireEvent.click(screen.getByText("Настройки"));
  fireEvent.change(screen.getByLabelText("Language"), {
    target: { value: "en" },
  });
  assert(screen.getByText("Game settings"));
  const g = structuredClone(useGame.getState().game!);
  await saveGame(g);
  const saves = await listGames();
  assert.equal(validateSave(saves.find((s) => s.id === g.id)).round, 0);
  cleanup();
  useGame.setState({ game: null });
  render(React.createElement(App));
  await screen.findByText("Current career", {}, {timeout: 10000});
  assert.match(document.querySelector(".lobby-club strong")!.textContent!, /Toronto Maple Leafs/);
  assert.equal(screen.queryByRole("combobox"), null);
  fireEvent.click(await screen.findByRole("button",{name:/Continue career/}));
  await waitFor(() => assert(screen.getByText("On your desk")));
  assert.equal(useGame.getState().game?.id, g.id);
  assert.equal(useGame.getState().game?.calendar?.date, g.calendar?.date);
  assert.match(document.querySelector(".fixture-stage")!.textContent!, /Maple Leafs/);
  assert.equal(useGame.getState().game?.round, 0);
  cleanup();
});

test("an unattached player never receives own-team conversation topics", () => {
  const game = newGame("TOR", 9901);
  const source = game.teams.find((team) => team.id === "EDM")!.players[0];
  const unattached = { ...source, id: "unattached-ui-player" };
  render(
    React.createElement(PlayerConversation, {
      player: unattached,
      game,
      edit: () => undefined,
      onClose: () => undefined,
    }),
  );
  assert(screen.getByText("Внутренние темы недоступны"));
  assert.equal(screen.queryByText("Игровое время"), null);
  assert(screen.getByText(/Организация и статус прав/));
  cleanup();
});

test("English player meeting runs as a multi-turn chat and records history once", () => {
  const game = newGame("TOR", 9902);
  game.language = "en";
  const playerId = game.teams.find((team) => team.id === "TOR")!.players[2].id;
  // Old Russian-only history entry from an earlier save still renders.
  game.teams.find((team) => team.id === "TOR")!.players[2].conversationHistory = [
    {
      year: 2025,
      round: 3,
      topic: "form",
      tone: "supportive",
      managerLine: "Я вижу твою работу.",
      response: "Спасибо, тренер.",
      moraleDelta: 2,
      relationshipDelta: 1,
    },
  ];
  useGame.setState({ game });
  const Harness = () => {
    const current = useGame((state) => state.game)!;
    const player = current.teams
      .find((team) => team.id === "TOR")!
      .players.find((item) => item.id === playerId)!;
    return React.createElement(PlayerConversation, {
      player,
      game: current,
      edit: useGame.getState().edit,
      onClose: () => undefined,
    });
  };
  render(React.createElement(Harness));
  assert(screen.getByText("Player conversation"));
  assert(screen.getByText("Спасибо, тренер.", { exact: false }));
  fireEvent.click(document.querySelector(".dialogue-choices > button")!);
  assert.equal(document.querySelectorAll(".dialogue-thread .speech").length, 2);
  let rounds = 0;
  while (document.querySelector(".conversation-follow-up > button")) {
    fireEvent.click(document.querySelector(".conversation-follow-up > button")!);
    rounds++;
  }
  assert.ok(rounds >= 1 && rounds <= 3);
  assert.equal(
    document.querySelectorAll(".dialogue-thread .speech").length,
    (rounds + 1) * 2,
  );
  assert(screen.getByText(/MEETING OUTCOME/));
  const thread = document.querySelector(".dialogue-thread")!.textContent!;
  assert.doesNotMatch(thread, /[А-Яа-яЁё]/);
  const stored = useGame
    .getState()
    .game!.teams.find((team) => team.id === "TOR")!
    .players.find((item) => item.id === playerId)!;
  assert.equal(stored.conversationHistory!.length, 2);
  assert.equal(stored.lastConversationRound, game.round);
  cleanup();
});

test("season close resumes with the club report and requires a board decision before the draft", async () => {
  const g = newGame("TOR", 451);
  const { advance } = await import("../src/engine/season");
  while (g.phase !== "offseason") advance(g);
  g.language = "en";
  useGame.setState({game:g});
  localStorage.removeItem("nhlm27-last");
  localStorage.removeItem("nhlm26-last");
  render(React.createElement(App));
  fireEvent.click(await screen.findByRole("button",{name:"Individual awards"},{timeout:10000}));
  assert.equal(useGame.getState().game?.seasonSummit?.stage,"awards");
  fireEvent.click(await screen.findByRole("button",{name:"Club report"}));
  assert.equal(useGame.getState().game?.seasonSummit?.stage,"club");
  cleanup();
  render(React.createElement(App));
  fireEvent.click(await screen.findByRole("button",{name:"Meet the board"},{timeout:10000}));
  const select = screen.getByRole("combobox");
  fireEvent.change(select,{target:{value:"playoff-breakthrough"}});
  fireEvent.click(screen.getByRole("button",{name:"Record plan and continue"}));
  assert.deepEqual(useGame.getState().game?.seasonSummit,{year:g.year,stage:"done",plan:"playoff-breakthrough"});
  assert.equal(screen.queryByRole("button",{name:"Meet the board"}),null);
  cleanup();
});

test("retaining the captain in a new season opens the meeting without approving a strategy", async () => {
  const { default: LeadershipCenter } = await import("../src/ui/LeadershipCenter");
  const { applyLeadershipChoice, captainCandidates } = await import("../src/engine/leadership");
  const { ensureManagementState } = await import("../src/engine/management");
  const g = ensureManagementState(newGame("TOR", 832));
  g.language = "en";
  const ids = captainCandidates(g).slice(0,3).map(c=>c.player.id);
  applyLeadershipChoice(g,ids[0],ids.slice(1));
  g.year++;
  g.calendar!.date = g.year+"-09-15";
  let opened = false;
  function Harness() {
    const [game,setGame] = React.useState(g);
    return React.createElement(LeadershipCenter,{game,onChooseStrategy:()=>{opened=true;},
      edit:fn=>{const copy=structuredClone(game);fn(copy);assert.equal(copy.franchiseStrategy,undefined);setGame(copy);}});
  }
  render(React.createElement(Harness));
  fireEvent.click(screen.getByRole("button",{name:"Confirm for this season"}));
  assert(screen.getByRole("dialog"));
  fireEvent.click(screen.getByRole("button",{name:"Choose franchise strategy"}));
  assert.equal(opened,true);
  cleanup();
});

test("asking an unsigned player about interest unlocks an offer for the same player", () => {
  const game = newGame("TOR", 9903);
  game.language = "en";
  const player = { ...game.teams[0].players[1], id: "agent-test-free" };
  game.freeAgents = [player];
  let selected = "";
  render(React.createElement(PlayerConversation, {
    player, game,
    edit: (change) => change(game),
    onOffer: (id) => { selected = id; },
    onClose: () => undefined,
  }));
  try {
    assert.equal(screen.queryByText("Move toward an offer"), null);
    fireEvent.click(screen.getByText("Ask about player interest"));
    assert.deepEqual(game.freeAgentMeetings?.[player.id], { team: "TOR", year: game.year });
    fireEvent.click(screen.getByText("Move toward an offer"));
    assert.equal(selected, player.id);
  } finally {
    cleanup();
  }
});
