import type { PressConference, PressAnswer } from "./press";
import type { Game } from "./types";
import { hashText, type L } from "./dialogueText";
import { atClub } from "./mediaMemory";

const text = (ru: string, en: string): L => ({ ru, en });
type Choice = [PressAnswer["tone"], L, L, L, number, number, number];
type Story = { topic: string; question: L; choices: Choice[] };

// Give the reporter one question about a decision specific to this fixture.
// Use only the match sheet and older interviews, never live mood or the mutable RNG.
function stories(g: Game, c: PressConference): Story[] {
  const match = g.last;
  if (!match || ![match.home, match.away].includes(g.user)) return [];
  const side = match.home === g.user ? 0 : 1,
    other = 1 - side;
  const gf = match.goals[side],
    ga = match.goals[other];
  const chances = match.ppo?.[other] ?? 0,
    allowed = match.pp?.[other] ?? 0;
  const themes: Story[] = [];
  if (c.type === "pre-match") {
    if (!match.date || match.date >= c.date) return [];
    const days = (Date.parse(c.date) - Date.parse(match.date)) / 86400000;
    if (days === 1)
      themes.push({
        topic: "rest",
        question: text(
          "Вчера тоже был матч. При равном счёте в третьем периоде снова нагрузите лидеров?",
          "You played yesterday. If the third period is tied, will you rely on the same players again?",
        ),
        choices: [
          [
            "protective",
            text("Довериться четвёртому звену", "Use the fourth line"),
            text(
              "Вчера ребята ждали своего шанса. Сегодня четвёртое звено выйдет и в концовке.",
              "They waited for their chance yesterday. The fourth line will play late in this game too.",
            ),
            text(
              "Игроки четвёртого звена оценили доверие. Руководство опасается за результат.",
              "The fourth line appreciates your trust. Management worries about the risk.",
            ),
            0,
            -1,
            2,
          ],
          [
            "balanced",
            text("Сократить смены", "Shorter shifts"),
            text(
              "Если застрянем в своей зоне, выпустим свежую пятёрку при первой возможности. Длинные смены нам сегодня ни к чему.",
              "If we get stuck in our zone, we will change all five players as soon as possible. We need short shifts tonight.",
            ),
            text(
              "Тренеры поддержали план распределения нагрузки.",
              "The coaches support your plan to share the workload.",
            ),
            0,
            1,
            1,
          ],
          [
            "ambitious",
            text("Решать по счёту", "Play to win"),
            text(
              "При ничьей я выпущу лучших. Усталость не повод отдавать концовку.",
              "If the score is tied, I will send out our best players. Fatigue is no excuse.",
            ),
            text(
              "Болельщики ждут победы. Лидеров тревожит нагрузка.",
              "Fans expect a win. The key players are concerned about fatigue.",
            ),
            2,
            1,
            -1,
          ],
        ],
      });
    if (days <= 10 && (side ? match.home : match.away) === c.opponentId)
      themes.push({
        topic: "rematch",
        question:
          gf > ga
            ? text(
                "Вы только что обыграли этого соперника. Что он теперь знает о вас?",
                "You just beat this team. What did they learn about you?",
              )
            : text(
                "Снова тот же соперник после поражения. Какой эпизод показали команде?",
                "You lost to this team last time. Which play did you show the players?",
              ),
        choices: [
          [
            "balanced",
            text("Первый пас", "First pass"),
            text(
              "Посмотрели выход из зоны. Если они перекроют борт, центр должен открыться за первым соперником.",
              "We reviewed how to leave our zone. If they block the boards, our centre needs to get behind the first defender.",
            ),
            text(
              "Штаб доволен конкретным разбором.",
              "The coaching staff appreciate the detailed analysis.",
            ),
            1,
            1,
            0,
          ],
          [
            "protective",
            text("Сохранить план", "Keep the plan"),
            text(
              "Ребятам не нужно заново учить схему за один день. Я показал им, что у нас получалось.",
              "The players do not need to learn a new system in a day. I showed them what worked.",
            ),
            text(
              "Игрокам спокойнее. У болельщиков остались вопросы.",
              "The players are calmer. Fans still have questions.",
            ),
            -1,
            0,
            2,
          ],
          [
            "ambitious",
            text("Навязать темп", "Set the pace"),
            text(
              "Первая смена. Сразу пойдём вдвоём на их защитников, пусть решают быстрее.",
              "On the first shift I want two forwards to put pressure on their defenders. Make them decide quickly.",
            ),
            text(
              "Болельщики ждут агрессивного начала. Штаб опасается контратак.",
              "The fans expect an aggressive start. The coaches are wary of counterattacks.",
            ),
            2,
            -1,
            1,
          ],
        ],
      });
    if (days > 8) return themes;
  } else {
    if (match.date && match.date !== c.date) return [];
    if (match.so)
      themes.push({
        topic: "shootout",
        question:
          gf > ga
            ? text(
                "Вы выиграли по буллитам. По какому принципу выбирали исполнителей?",
                "You won the shootout. How did you choose the shooters?",
              )
            : text(
                "Поражение по буллитам. Сейчас выбрали бы других исполнителей?",
                "You lost the shootout. Would you choose different shooters now?",
              ),
        choices: [
          [
            "protective",
            text("Доверие игрокам", "Trust the shooters"),
            text(
              "Я спросил, кто готов. Если человек сам просит шайбу в такой момент, я ему доверяю.",
              "I asked who was ready. If a player asks for the puck at that moment, I trust him.",
            ),
            text(
              "Игроки готовы брать ответственность и в следующий раз.",
              "The players are willing to take responsibility again.",
            ),
            0,
            -1,
            2,
          ],
          [
            "balanced",
            text("Подготовка", "Preparation"),
            text(
              "Смотрели, как вратарь реагирует на паузу перед броском. Под это и выбирали.",
              "We studied how the goalie reacts when the shooter waits. That guided our choice.",
            ),
            text(
              "Штаб оценил упоминание работы с видео.",
              "The coaches appreciate the credit for their video analysis.",
            ),
            1,
            1,
            0,
          ],
          [
            "ambitious",
            text("Открытый отбор", "Open competition"),
            text(
              "На следующей тренировке каждый может заслужить право на первый бросок. Даже защитники.",
              "At the next practice anyone can earn the first shot. Even the defenders.",
            ),
            text(
              "Конкуренция понравилась зрителям. Привычные исполнители недовольны.",
              "Fans like the competition. The usual shooters are unhappy.",
            ),
            2,
            0,
            -1,
          ],
        ],
      });
    if (!match.so && ga === 0 && gf > 0)
      themes.push({
        topic: "clean-sheet",
        question: text(
          "Сыграли на ноль. Что важнее для вратаря в последние минуты — видеть бросок или не допустить его?",
          "You kept a clean sheet. Late in the game, do you block the shot or give the goalie a clear view?",
        ),
        choices: [
          [
            "protective",
            text("Дать обзор", "Clear the view"),
            text(
              "Если не успеваешь накрыть бросок, убери соперника с пятака. Вратарь должен видеть шайбу.",
              "If you cannot block the shot in time, move the opponent away from the net. Our goalie needs to see the puck.",
            ),
            text(
              "Вратари оценили поддержку.",
              "The goalies appreciate your support.",
            ),
            0,
            0,
            2,
          ],
          [
            "balanced",
            text("Контролировать подбор", "Control rebounds"),
            text(
              "Меня больше волнует второй бросок. Один защитник связывает клюшку, второй забирает шайбу.",
              "I worry more about the second shot. One defender controls the opposing stick and the other takes the puck.",
            ),
            text(
              "Защитники рады, что вы заметили их работу.",
              "The defenders are glad you noticed their work.",
            ),
            1,
            1,
            1,
          ],
          [
            "ambitious",
            text("Встречать выше", "Apply pressure early"),
            text(
              "Зачем ждать броска? Хочу, чтобы наши крайние уже на синей линии заставляли защитника отдавать пас.",
              "Why wait for the shot? I want our wingers to force a pass at the blue line.",
            ),
            text(
              "Фанатам нравится смелость. Игроки рассчитывали на похвалу.",
              "Fans like your ambition. The players expected praise.",
            ),
            2,
            1,
            -1,
          ],
        ],
      });
    if (!match.so && gf === 0 && ga > 0)
      themes.push({
        topic: "finishing",
        question: text(
          "Сегодня ни одной шайбы. Перемешаете звенья или дадите им ещё один матч?",
          "No goals today. Will you change the lines or give them another game?",
        ),
        choices: [
          [
            "protective",
            text("Сохранить сочетания", "Keep the lines"),
            text(
              "Я не стану разделять партнёров из-за одного матча. Завтра начнём с завершения атак.",
              "I will not split up teammates over one game. Tomorrow we will work on finishing our chances.",
            ),
            text(
              "Нападающие благодарны за терпение. Трибуны ждали перемен.",
              "The forwards appreciate your patience. Fans expected changes.",
            ),
            -2,
            0,
            2,
          ],
          [
            "balanced",
            text("Разобрать моменты", "Review the chances"),
            text(
              "Сначала посмотрим, кто был перед воротами в момент броска. Начнём с этого.",
              "First we will check who was in front of the net when we shot. That is where we start.",
            ),
            text(
              "Руководство ждёт результата после разбора.",
              "Management expects results after the review.",
            ),
            0,
            1,
            0,
          ],
          [
            "ambitious",
            text("Дать шанс резерву", "Give others a chance"),
            text(
              "В первом звене нет гарантированных мест. Тот, кто идёт на добивание, получит шанс.",
              "Nobody is guaranteed a place on the first line. Players who fight for rebounds will get a chance.",
            ),
            text(
              "Болельщики поддержали перемены. Первое звено задела критика.",
              "Fans support the changes. The first line took the criticism personally.",
            ),
            2,
            1,
            -2,
          ],
        ],
      });
  }
  if (chances >= 4)
    themes.push({
      topic: "discipline",
      question:
        c.type === "pre-match"
          ? text(
              "В прошлой игре часто оставались в меньшинстве. Как сохранить жёсткость и не удаляться?",
              "You took several penalties last game. How can you stay physical without taking penalties?",
            )
          : allowed
            ? text(
                "Соперник забил в большинстве. Проблема в дисциплине или в самой игре в меньшинстве?",
                "They scored on the power play. Is the problem discipline or your penalty killing?",
              )
            : text(
                "Вы выстояли во всех меньшинствах. Но почему так часто приходилось играть в меньшинстве?",
                "You killed every penalty. Why did you have to play short so often?",
              ),
      choices: [
        [
          "protective",
          text("Защитить команду", "Defend the team"),
          text(
            "Я не хочу, чтобы ребята боялись идти в борьбу. Разберём каждое удаление отдельно.",
            "I do not want players to fear physical contact. We will review each penalty separately.",
          ),
          text(
            "Раздевалка на вашей стороне. Руководство ждало более строгой оценки.",
            "The team supports you. Management expected a stricter response.",
          ),
          0,
          -1,
          2,
        ],
        [
          "balanced",
          text("Сменить акцент", "Work on positioning"),
          text(
            "Когда не успеваешь ногами, начинаешь цеплять клюшкой. Будем работать над позицией.",
            "When you cannot keep up on your skates, you start hooking. We will work on positioning.",
          ),
          text(
            "Тренеры поддержали работу над катанием.",
            "The coaches support more skating practice.",
          ),
          0,
          2,
          0,
        ],
        [
          "ambitious",
          text("Предупредить игроков", "Warn the players"),
          text(
            "За ненужное удаление в чужой зоне придётся пропустить смену. Это касается и лидеров.",
            "An unnecessary penalty in the attacking zone will cost a player a shift. That includes our stars.",
          ),
          text(
            "Болельщики за дисциплину. Игроки сочли предупреждение слишком резким.",
            "Fans want discipline. The players thought the warning was too harsh.",
          ),
          2,
          1,
          -2,
        ],
      ],
    });
  return themes;
}

export function addMatchStory(g: Game, c: PressConference) {
  if (!c.opponentId) return;
  const eligible =
    c.type === "pre-match"
      ? ["opponent", "standings", "message", "star-form", "streak"]
      : [
          "hero",
          "struggler",
          "standings",
          "star-form",
          "opponent",
          "special-teams",
          "streak",
          "retrieval",
        ];
  const index = c.questions
    .map((q) => eligible.includes(q.topic))
    .lastIndexOf(true);
  if (index < 0) return;
  const current = c.questions[index];
  const history = (g.pressHistory ?? []).filter(
    (e) => e.type === c.type && atClub(e, g),
  );
  const published = history.filter((e) => e.date === c.date);
  if (published.some((e) => !e.questionId || e.questionId === current.id))
    return;
  const options = stories(g, c);
  if (!options.length) return;
  const prior = history.filter((e) => e.date < c.date).slice(0, 8);
  const id = (s: Story) => c.type + ":" + s.topic;
  const fresh = options.filter(
    (s) => !prior.some((e) => e.questionId === id(s)),
  );
  const recorded = options.find((s) =>
    published.some((e) => e.questionId === id(s)),
  );
  if (!recorded && !fresh.length) return;
  const story =
    recorded ?? fresh[hashText(g.user + c.date + c.type) % fresh.length];
  c.questions[index] = {
    id: id(story),
    topic: story.topic,
    journalist: current.journalist,
    text: story.question,
    answers: story.choices.map(
      ([tone, style, line, reaction, fan, board, morale]) => ({
        id: story.topic + ":" + tone,
        tone,
        style,
        line,
        reaction,
        fan,
        board,
        morale,
      }),
    ),
  };
}
