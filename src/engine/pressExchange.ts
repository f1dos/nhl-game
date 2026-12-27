import type { Game } from "./types";
import type { PressQuestion, PressAnswer, PressConference } from "./press";
import { hashText, type L } from "./dialogueText";
import { atClub } from "./mediaMemory";

// A follow-up occupies an existing seat in the interview. The pledge,
// mandatory results question and the number of questions stay unchanged.
const line = (ru: string, en: string): L => ({ ru, en });
export function addExchange(g: Game, c: PressConference) {
  const team = g.teams.find((t) => t.id === g.user);
  const post = c.type === "post-match",
    match = post ? g.last : undefined;
  const last = c.questions.at(-1);
  if (
    !team ||
    !c.opponentId ||
    !last ||
    c.questions.length < 3 ||
    (post && !match)
  )
    return;
  if (
    [
      "series",
      "accountability",
      "pledge",
      "extra-attacker",
      "retrieval",
    ].includes(last.topic)
  )
    return;
  const previous = (g.pressHistory ?? []).filter(
    (e) => atClub(e, g) && e.date === c.date && e.type === c.type,
  );
  const key = post ? "post-match:spotlight" : "pre-match:spotlight";
  // A published interview from a previous build must never reopen.
  if (previous.some((x) => x.questionId === last.id)) return;
  const seed = hashText([g.user, c.date, c.opponentId, c.type].join("/"));
  if (!previous.some((e) => e.questionId === key) && seed % 3 === 0) return;
  const lead = previous.find(
    (e) => e.questionId === (post ? "post-match:result" : "pre-match:pledge"),
  );
  const target = lead?.pledge?.target;
  const side = match?.home === g.user ? 0 : 1;
  const won = match && match.goals[side] > match.goals[1 - side];
  const played = team.players.filter(
    (p) =>
      p.pos !== "G" &&
      (post
        ? match?.ratings?.[p.id] !== undefined ||
          match?.events?.some((e) => e.team === g.user && e.playerId === p.id)
        : !p.injury &&
          [...team.lines.flat(), ...team.defense.flat()].includes(p.id)),
  );
  const scorers =
    match?.events?.filter((e) => e.team === g.user && e.type === "goal") ?? [];
  const pressure = post && lead?.tone === "ambitious";
  const core = played.filter((p) =>
    target === "contain" ? p.pos === "D" : p.pos !== "D",
  );
  const pool = (core.length ? core : played).sort((a, b) => b.ovr - a.ovr);
  const player =
    (post && won && played.find((p) => p.id === scorers.at(-1)?.playerId)) ||
    (post &&
      !won &&
      pool.find((p) => !scorers.some((e) => e.playerId === p.id))) ||
    pool[seed % Math.min(pool.length, 3)];
  if (!player) return;
  const name = player.name;
  const count = scorers.filter((e) => e.playerId === player.id).length;
  let prompt: L;
  if (post) {
    const detail = count
      ? line(
          `${name} сегодня забил ${count === 1 ? "один гол" : count === 2 ? "дважды" : count === 3 ? "трижды" : count === 4 ? "четыре гола" : count + " голов"}.`,
          `${name} scored ${count === 1 ? "once" : count === 2 ? "twice" : count === 3 ? "three times" : count === 4 ? "four times" : count + " goals"} tonight.`,
        )
      : line(`${name} сегодня без голов.`, `${name} didn't score tonight.`);
    const ask = pressure
      ? line(
          "Вы требуете большего. Что скажете ему лично?",
          "You want more. What will you tell him face to face?",
        )
      : lead?.tone === "protective" && !won
        ? line(
            "Вы взяли вину на себя. Он сохранит место в составе?",
            "You took the blame. Is his spot safe?",
          )
        : won
          ? line(
              "В следующий раз доверите ему концовку при равном счёте?",
              "Would you trust him with the game tied late?",
            )
          : line(
              "После такого матча думаете поменять его роль?",
              "Are you thinking about changing his role after this game?",
            );
    prompt = line(detail.ru + " " + ask.ru, detail.en + " " + ask.en);
  } else {
    prompt =
      target === "volume"
        ? line(
            `Вы хотите 34 броска. Если у ${name} будет выбор между броском и передачей на дальнюю штангу, чего вы от него ждёте?`,
            `You want 34 shots. If ${name} can shoot or find a teammate at the back post, what do you want him to do?`,
          )
        : target === "contain"
          ? line(
              `Вы хотите допустить меньше 30 бросков. У ${name} будет свобода подключаться к атаке?`,
              `You want to hold them under 30 shots. Does ${name} still have the green light to join the rush?`,
            )
          : target === "power"
            ? line(
                `Вы пообещали гол в большинстве. Что делать, если соперник закроет ${name}?`,
                `You promised a power-play goal. What if they take ${name} out of the play?`,
              )
            : line(
                `Какую задачу получит ${name}, если к концу третьего периода будет ничья?`,
                `What's the assignment for ${name} if it's tied late in the third?`,
              );
  }
  const q: PressQuestion = {
    ...last,
    topic: "spotlight",
    id: key,
    text: prompt,
    answers: [],
  };
  const add = (
    tone: PressAnswer["tone"],
    style: L,
    text: L,
    reaction: L,
    fan: number,
    board: number,
    morale: number,
    delta: number,
  ) => {
    q.answers.push({
      id: "spotlight:" + tone,
      style,
      tone,
      line: text,
      reaction,
      fan,
      board,
      morale,
      playerId: player.id,
      playerName: name,
      playerMorale: delta,
    });
  };
  if (post) {
    add(
      "protective",
      line("Поддержать игрока", "Back him"),
      won
        ? line(
            "Я бы выпустил его ещё раз. Он видит, где откроется партнёр, раньше всех.",
            "I'd send him right back out. He sees the next pass before anyone else.",
          )
        : line(
            "Его место под вопросом? Нет. Мы вместе разберём смены, я ему доверяю.",
            "His spot? It's safe. We'll watch the shifts together. I trust him.",
          ),
      line(
        "Игрок оценил, что вы за него вступились.",
        "He appreciated you standing up for him.",
      ),
      won ? 1 : -1,
      0,
      1,
      3,
    );
    add(
      "balanced",
      line("Разобрать смены", "Review the tape"),
      line(
        "Посмотрим видео вдвоём. Хочу услышать, когда он считает нужным идти на подбор, а когда остаться на подстраховке.",
        "We'll look at the tape together. I want his read on when to go for a loose puck and when to cover.",
      ),
      line(
        "Штаб поддерживает разбор с игроком.",
        "The staff welcome a review with the player.",
      ),
      0,
      1,
      0,
      0,
    );
    add(
      "ambitious",
      line("Потребовать большего", "Raise the bar"),
      line(
        "Я жду от него большего без шайбы. Если в следующем матче работа на возврате не изменится, концовку сыграет другой.",
        "I need more from him away from the puck. If the backcheck doesn't improve, someone else takes that last shift.",
      ),
      line(
        "Игроку не понравилось узнавать о претензиях через прессу.",
        "He wanted to hear that from you first.",
      ),
      won ? -1 : 2,
      pressure ? 2 : 1,
      -1,
      -4,
    );
  } else {
    add(
      "protective",
      line("Доверить решение", "Trust his read"),
      line(
        "Пусть читает эпизод. Если он видит свободного партнёра, я точно не буду требовать броска из плохой позиции.",
        "Let him read it. If a teammate's open, I'm not asking him to force a shot from a bad angle.",
      ),
      line(
        "Игрок ценит свободу решения.",
        "He likes having the freedom to decide.",
      ),
      0,
      -1,
      1,
      2,
    );
    add(
      "balanced",
      line("Объяснить план", "Explain the read"),
      target === "contain"
        ? line(
            "Только когда третий нападающий остаётся наверху. Если страховки нет, он держит синюю линию.",
            "Only if our third forward stays high. Without cover, he holds the blue line.",
          )
        : target === "power"
          ? line(
              "Уведём за ним опекуна и переведём шайбу на дальнюю штангу. Там надо сыграть в касание.",
              "Draw the checker with him and send it across to the back post for a one-timer.",
            )
          : line(
              "Если вратарь сместился к ближней штанге, отдаём поперёк. Если защитник закрыл пас, бросаем низом на добивание.",
              "If the goalie seals the near post, go across. If the defender cuts the pass, shoot low for a rebound.",
            ),
      line(
        "Болельщики оценили конкретный ответ.",
        "The fans liked the detail.",
      ),
      2,
      1,
      0,
      0,
    );
    add(
      "ambitious",
      line("Поставить условие", "Set a condition"),
      line(
        "Сначала хочу увидеть, как он борется за подбор. Кто выигрывает эти шайбы, тот и получает решающие смены.",
        "I want to see him win those loose pucks first. That's how you earn the big shifts.",
      ),
      line(
        "Тренеры согласны. Игрок воспринял это как публичный упрёк.",
        "The coaches agree. He heard it as public criticism.",
      ),
      1,
      2,
      0,
      -2,
    );
  }
  // A fourth response depends on the player's job, rather than a different
  // wording of the same morale boost. It never replaces an existing answer.
  if (post && count >= 2) {
    q.answers.push({
      id: "spotlight:credit",
      tone: "balanced",
      style: line("Отметить партнёров", "Credit his teammates"),
      line: line(
        "За голами часто не замечают, кто мешает вратарю или вытягивает на себя защитника. Я бы отметил и его партнёров.",
        "We often forget who distracts the goalie or draws a defender away. His teammates deserve credit too.",
      ),
      reaction: line(
        "Партнёры рады признанию. Автор голов хотел услышать и о своей игре.",
        "His teammates appreciate the recognition. The scorer wanted to hear about his own performance too.",
      ),
      fan: 0,
      board: 0,
      morale: 2,
      playerId: player.id,
      playerName: name,
      playerMorale: -1,
    });
  } else if (player.age <= 22 || player.age >= 32 || player.pos === "D") {
    const young = player.age <= 22;
    q.answers.push({
      id: "spotlight:responsibility",
      tone: "protective",
      style: young
        ? line("Снять лишнее давление", "Ease the pressure")
        : line("Доверить выбор игроку", "Let the player decide"),
      line: young
        ? line(
            "Ему не нужно спасать нас в одиночку. Главное, чтобы после ошибки он снова просил шайбу.",
            "He does not have to save the team alone. What matters is that he asks for the puck again after a mistake.",
          )
        : player.pos === "D"
          ? line(
              "Он лучше меня видит, кто успевает подстраховать. Пусть сам решает, когда подключаться.",
              "He can see who is covering for him. I trust him to decide when to join the attack.",
            )
          : line(
              "Он провёл в лиге достаточно лет. Спрошу, с кем ему удобнее играть в концовке.",
              "He has been in this league for years. I will ask who he wants to play with in the final minutes.",
            ),
      reaction: young
        ? line(
            "Молодой игрок рад, что одна ошибка не решит его судьбу.",
            "The young player is relieved that one mistake will not decide his future.",
          )
        : line(
            "Игрок оценил доверие. Штаб хотел услышать конкретное задание.",
            "The player appreciates your trust. The coaches expected a clear assignment.",
          ),
      fan: -1,
      board: young ? 0 : -1,
      morale: young ? 1 : 0,
      playerId: player.id,
      playerName: name,
      playerMorale: young ? 2 : 3,
    });
  }
  c.questions[c.questions.length - 1] = q;
}
