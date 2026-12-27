import type { Game, Player, PressAppearance } from "./types";
import type { ConversationTone } from "./conversations";
import type { L } from "./dialogueText";

export const atClub = (entry: PressAppearance, game: Game) =>
  !entry.club || entry.club === game.user;

// Play-offs and camp can have several matches at the same league round.
export function metThisRound(game: Game, player: Player) {
  if (player.lastConversationRound !== game.round) return false;
  const last = player.conversationHistory?.[0];
  if (last && last.year !== game.year) return false;
  return (
    player.lastMeetingGame === undefined ||
    player.lastMeetingGame === (game.last?.date ?? "")
  );
}

export function recentRemark(game: Game, player: Player) {
  const date = game.calendar?.date;
  const entry = game.pressHistory?.find(
    (x) =>
      atClub(x, game) &&
      x.playerId === player.id &&
      x.playerMoraleDelta &&
      x.headlineI18n,
  );
  if (
    !entry ||
    entry.discussed ||
    typeof entry.date !== "string" ||
    (!entry.date.startsWith(String(game.year)) &&
      !entry.date.startsWith(String(game.year + 1)))
  )
    return;
  if (date && Date.parse(date) - Date.parse(entry.date) > 8 * 86400000) return;
  if (
    (game.clubMatchHistory ?? []).filter(
      (m) => m.date > entry.date && (!m.club || m.club === game.user),
    ).length >= 3
  )
    return;
  return entry;
}

const openings: Record<ConversationTone, L> = {
  supportive: {
    ru: "Видел, что написали после интервью? Хочу услышать, как ты это воспринял.",
    en: "Did you see the coverage? I want to hear how it landed with you.",
  },
  calm: {
    ru: "Давай спокойно обсудим мои слова на пресс-конференции.",
    en: "Let's talk through what I said at the podium.",
  },
  direct: {
    ru: "Говори прямо. Тебя задело, что я назвал тебя при журналистах?",
    en: "Be honest. Did it bother you that I named you in front of the press?",
  },
  demanding: {
    ru: "От прессы никуда не деться. Жду, что ты ответишь своей игрой.",
    en: "The cameras are part of the job. I expect an answer on the ice.",
  },
  challenge: {
    ru: "В следующей игре все будут смотреть на тебя. Какую смену тебе доверить?",
    en: "All eyes will be on you next game. Which shift do you want?",
  },
  promise: {
    ru: "Давай решим, что из нашего разговора можно выносить на публику.",
    en: "Let's agree on what stays in this room.",
  },
};
export function privateResponse(
  entry: PressAppearance,
  tone: ConversationTone,
  p: Player,
) {
  const criticism = (entry.playerMoraleDelta ?? 0) < 0;
  const hard = tone === "demanding" || tone === "challenge";
  const trusts = (p.relationship ?? 50) >= 60;
  const ready = trusts && (p.attributes.resilience ?? 70) >= 75;
  const reply: L =
    entry.relationshipDelta !== undefined
      ? criticism
        ? {
            ru: "Я поверил вам в прошлый раз. А теперь мне снова звонят журналисты. Как мне после этого вам доверять?",
            en: "I believed you last time. Now reporters are calling again. How can I trust you?",
          }
        : {
            ru: "Я заметил, что вы сдержали слово. Теперь я готов спокойно обсудить, что не получилось.",
            en: "I noticed that you kept your word. Now I am ready to discuss what went wrong.",
          }
      : criticism
        ? hard
          ? ready
            ? {
                ru: "Дайте первую смену. Только в следующий раз скажите мне это до интервью.",
                en: "Give me the first shift. Just tell me before you tell the press next time.",
              }
            : {
                ru: "Это обсуждала вся раздевалка. И сейчас вы снова давите на меня?",
                en: "Everyone in the room heard it. Now I get the same lecture in here?",
              }
          : tone === "promise" || tone === "supportive"
            ? {
                ru: "Мне прислали эту цитату. Если я ошибся, покажите на видео. Я готов разбирать.",
                en: "Someone sent me that clip. Show me the mistake on tape. I'll own it.",
              }
            : {
                ru: "Меня задело, что я узнал об этом от журналиста. Что именно мне поменять?",
                en: "It hurt hearing it from a reporter. What exactly do you want me to change?",
              }
        : hard
          ? {
              ru: "Спасибо за поддержку перед прессой. Выпустите меня в концовке, если счёт будет равным.",
              en: "Thanks for backing me out there. If it's tied late, give me a shift.",
            }
          : {
              ru: "Ребята скинули мне ваше интервью. Спасибо, что поддержали. Для меня это важно.",
              en: "The guys sent me the interview. Thanks for backing me. That means a lot.",
            };
  return {
    line: openings[tone],
    reply,
    fit:
      entry.relationshipDelta !== undefined
        ? criticism
          ? hard
            ? -26
            : -12
          : 10
        : criticism
          ? hard
            ? ready
              ? 3
              : -23
            : tone === "supportive" || trusts
              ? 2
              : -6
          : hard && !ready
            ? -5
            : 7,
  };
}

// A promise is settled at the next personal assessment of this player,
// not when a generic team question happens to be answered.
export function mediaPact(game: Game, playerId: string) {
  return game.pressHistory?.find(
    (e) =>
      e.club === game.user &&
      e.playerId === playerId &&
      e.privatePact === "open" &&
      e.pactYear === game.year,
  );
}
export function pactDelta(game: Game, id?: string, personal?: number) {
  if (!id || !personal || !mediaPact(game, id)) return 0;
  const p = game.teams
    .find((t) => t.id === game.user)
    ?.players.find((p) => p.id === id);
  if (!p) return 0;
  const trust = p.relationship ?? 50;
  return Math.min(100, Math.max(0, trust + (personal < 0 ? -6 : 3))) - trust;
}
export function interviewOptions(criticism: boolean, heard: boolean) {
  const text = (ru: string, en: string) => ({ ru, en });
  return [
    ...(!heard
      ? [
          {
            kind: "listen" as const,
            closes: false,
            label: text("Выслушать", "Hear him out"),
            line: criticism
              ? text(
                  "Что в моих словах тебя задело?",
                  "Which part of what I said stuck with you?",
                )
              : text(
                  "После интервью добавилось давления?",
                  "Did the interview put more pressure on you?",
                ),
            hint: text(
              "Дать игроку объяснить свою позицию.",
              "Give him time to explain.",
            ),
          },
        ]
      : []),
    {
      kind: "promise" as const,
      closes: true,
      label: text("Договориться о критике", "Keep criticism private"),
      line: text(
        "Когда меня в следующий раз спросят о твоей игре, все претензии оставлю между нами.",
        "Next time the press asks about your game, any criticism stays between us.",
      ),
      hint: text(
        "При следующей личной оценке в этом сезоне доверие изменится на +3 или −6.",
        "The next public assessment this season changes trust by +3 or −6.",
      ),
    },
    {
      kind: "target" as const,
      closes: true,
      label: text("Разобрать видео", "Watch the tape"),
      line: criticism
        ? text(
            "Возьми две смены, где ты со мной не согласен. Разберём их с тренером.",
            "Pick two shifts where you disagree with me. We'll go through them with the coach.",
          )
        : text(
            "Выбери две удачные смены. Покажем ребятам, что получилось и почему.",
            "Pick two good shifts. Let's show the room what worked and why.",
          ),
      hint: text(
        "Завершить разговор конкретной задачей.",
        "Finish with a specific assignment.",
      ),
    },
    {
      kind: "compromise" as const,
      closes: true,
      label: criticism
        ? text("Признать ошибку", "Admit a mistake")
        : text("Разделить заслугу", "Share the credit"),
      line: criticism
        ? text(
            "Я должен был сначала поговорить с тобой. Прости, что ты узнал об этом от журналистов.",
            "I should have spoken to you first. I am sorry you heard it from reporters.",
          )
        : text(
            "Я отметил тебя, но хочу услышать, кто ещё заслужил похвалу.",
            "I praised you. Who else deserves some credit?",
          ),
      hint: text(
        "Завершить встречу без обещаний прессе.",
        "Finish the meeting without a public promise.",
      ),
    },
    {
      kind: "wrap-up" as const,
      closes: true,
      label: text("Закончить встречу", "End meeting"),
      line: text(
        "Я тебя услышал. Спасибо, что сказал напрямую.",
        "I hear you. Thanks for telling me straight.",
      ),
      hint: text("Без новых обещаний.", "No new commitments."),
    },
  ];
}
export function interviewReply(
  kind: string,
  criticism: boolean,
  mood: string,
  player: Player,
): L {
  if (kind === "compromise") {
    if (criticism)
      return mood === "negative"
        ? {
            ru: "Извинения принимаю. Но мне нужно время, чтобы снова вам доверять.",
            en: "I accept your apology. I need time to trust you again.",
          }
        : {
            ru: "Спасибо, что признали это. Теперь давайте поговорим о самой игре.",
            en: "Thanks for admitting it. Now we can talk about the game.",
          };
    return player.pos === "G"
      ? {
          ru: "Отметьте защитников. Когда я не вижу шайбу, они успевают перекрыть бросок.",
          en: "Thank the defenders. When I cannot see the puck, they block the shot.",
        }
      : player.pos === "D"
        ? {
            ru: "Моего напарника. Пока я подключаюсь, он отвечает за нас двоих.",
            en: "My partner. When I join the attack he covers for both of us.",
          }
        : {
            ru: "Ребят, которые лезут под ворота. Они закрывают обзор, а в протокол попадает моя фамилия.",
            en: "The guys in front of the net. They block the goalie's view and my name ends up on the scoresheet.",
          };
  }
  if (kind === "listen" && criticism && player.age <= 22)
    return {
      ru: "Родители прочитали и сразу позвонили. Я даже не знал, что им ответить.",
      en: "My parents read it and called right away. I did not know what to tell them.",
    };
  if (kind === "listen" && criticism && player.age >= 32)
    return {
      ru: "Я много лет в хоккее и переживу критику. Но что подумают молодые, когда услышат такое от тренера?",
      en: "I have played for years. I can handle criticism. What will our young players think when they hear that from a coach?",
    };
  if (kind === "listen" && !criticism && player.pos === "G")
    return {
      ru: "Приятно слышать, но теперь после каждой пропущенной шайбы меня будут спрашивать об этом.",
      en: "It feels good, but now reporters will ask me about it after every goal I allow.",
    };
  if (kind === "listen")
    return criticism
      ? {
          ru: "В автобусе уже читали заголовки, а я ещё даже не видел запись смены. Вот что обидно.",
          en: "The guys were already reading the headlines on the bus. I hadn't even seen my shift yet. That stung.",
        }
      : {
          ru: "После таких слов от меня ждут, что я буду решать каждый матч. Я не хочу подвести ребят.",
          en: "Now it feels like I'm supposed to win every game myself. I don't want to let the guys down.",
        };
  if (kind === "promise")
    return mood === "negative"
      ? {
          ru: "Хорошо. Посмотрим, что вы скажете в следующий раз.",
          en: "Okay. Let's see what you say next time.",
        }
      : {
          ru: "Договорились. Наедине говорите как есть, даже если мне не понравится.",
          en: "Deal. In here, tell it to me straight, even if I won't like it.",
        };
  if (kind === "target")
    return criticism
      ? {
          ru: "Начнём с выхода из зоны. Я покажу, что видел со льда.",
          en: "Let's start with the breakout. I'll show you what I saw from the ice.",
        }
      : {
          ru: "Принесу запись. Пусть и партнёры расскажут, что видели в тот момент.",
          en: "I'll bring the clips. Let's get the other guys' reads on those plays too.",
        };
  return mood === "negative"
    ? {
        ru: "Ладно. Пойду к ребятам.",
        en: "All right. I'll head back to the room.",
      }
    : {
        ru: "Спасибо, что позвали. Лучше поговорить, чем гадать по заголовкам.",
        en: "Thanks for calling me in. Beats trying to read between the headlines.",
      };
}

// The reaction is stored in both languages in the transcript. A zero delta
// at the relationship cap still counts as a promise kept or broken.
export function pactReaction(kept: boolean): L {
  return kept
    ? {
        ru: "После интервью игрок заглянул к вам. «Спасибо. Сказали, что это останется между нами, и сдержали слово».",
        en: "The player came by after the interview. “You said it would stay between us. Thanks for keeping your word.”",
      }
    : {
        ru: "После интервью пришло сообщение от игрока. «Мы ведь договорились обсуждать мои ошибки наедине. Зачем вы снова сказали это при всех?»",
        en: "A message arrived after the interview. “We agreed to discuss mistakes in private. Why did you say that in public again?”",
      };
}

export function personalDebrief(
  g: Game,
  p: Player,
  topic: string,
  tone: ConversationTone,
  mood: string,
): L | undefined {
  const m = g.last;
  if (
    !m ||
    ![m.home, m.away].includes(g.user) ||
    !m.date ||
    !g.calendar?.date ||
    m.date > g.calendar.date ||
    Date.parse(g.calendar.date) - Date.parse(m.date) > 5 * 86400000 ||
    p.injury
  )
    return;
  const side = m.home === g.user ? 0 : 1;
  const start = m.startingGoalies?.[side] === p.id;
  const mins = m.iceMinutes?.[p.id];
  const hard = tone === "demanding" || tone === "challenge";
  if (
    topic === "ice-time" &&
    !hard &&
    p.pos !== "G" &&
    mins &&
    mins >= 20 &&
    p.fatigue >= 25
  )
    return {
      ru: "В прошлом матче я уже к третьему периоду устал. Лучше на пару смен меньше, зато в концовке у меня останутся силы.",
      en: "I was tired by the third period last game. Give me two fewer shifts so I have energy for the final minutes.",
    };
  if (topic !== "form") return;
  if (start && p.pos === "G") {
    if (m.goals[1 - side] === 0)
      return hard
        ? {
            ru: "Даже после матча на ноль есть что исправить. На тренировке хочу поработать над отскоками.",
            en: "Even after a shutout I can improve. I want to work on rebound control at practice.",
          }
        : {
            ru: "Сыграл на ноль, а ребята уже шутят, что я должен им ужин за блокированные броски.",
            en: "I got the shutout and now the guys say I owe them dinner for blocking shots.",
          };
    if (m.shots[1 - side] >= 35)
      return mood === "negative"
        ? {
            ru: "С такой нагрузкой я не могу ещё и искать шайбу за спинами. Давайте обсудим с защитниками, кто убирает игрока с пятака.",
            en: "With that many shots I need a clear view. Can we ask the defenders who will clear the front of the net?",
          }
        : {
            ru: "После такого количества бросков не хочу лишней нагрузки на тренировке. Лучше разберу игру с тренером вратарей.",
            en: "After so many shots I would prefer to review the game with the goalie coach instead of an extra practice.",
          };
    return;
  }
  if (p.pos === "G") return;
  const goals = m.events.filter((e) => e.team === g.user && e.type === "goal");
  if (goals.filter((e) => e.playerId === p.id).length >= 2)
    return hard
      ? {
          ru: "Я забил больше одного, а вы всё равно требуете ещё? Скажите, что именно я упускаю без шайбы.",
          en: "I scored more than once and you still want more? Tell me what I am missing away from the puck.",
        }
      : {
          ru: "После второго гола даже на скамейке улыбался. Но посмотрите, сколько работы сделали партнёры до броска.",
          en: "I was still smiling on the bench after my second goal. Look at the work my teammates did before the shot.",
        };
  if (goals.filter((e) => e.assists?.includes(p.id)).length >= 2)
    return hard
      ? {
          ru: "Я дважды нашёл свободного партнёра. В каких эпизодах вы хотели, чтобы я бросал сам?",
          en: "I found an open teammate twice. When did you want me to shoot instead?",
        }
      : {
          ru: "Наконец-то понимаем друг друга. Мне даже не нужно смотреть, чтобы знать, куда пойдёт партнёр.",
          en: "We finally understand each other. I know where my teammate will go without looking.",
        };
  if (m.goals[side] === 0 && (mins ?? 0) > 0 && p.pos !== "D")
    return mood === "negative"
      ? {
          ru: "Никто из нас не забил. Почему отвечать за это должен я один?",
          en: "None of us scored. Why am I the only one answering for it?",
        }
      : {
          ru: "Когда вся команда не забивает, начинаешь искать идеальный пас. В следующий раз брошу раньше.",
          en: "When nobody scores, you start looking for the perfect pass. Next time I will shoot earlier.",
        };
}
