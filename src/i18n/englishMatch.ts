import { englishLegacy, englishLegacyPatterns } from "./englishLegacy";
import {
  englishInboxLegacy,
  englishInboxLegacyPatterns,
} from "./englishInboxLegacy";
import {
  englishCompetitionLegacy,
  englishCompetitionLegacyPatterns,
} from "./englishCompetitionLegacy";

import { STRATEGY_LABELS } from "../engine/strategy";

const cyrillic = /[А-Яа-яЁё]/;
const legacyPatterns = [
  ...englishCompetitionLegacyPatterns,
  ...englishInboxLegacyPatterns,
  ...englishLegacyPatterns,
];

export const englishMatch: Record<string, string> = {
  "Зонтик · розыгрыш через вершину": "Umbrella · high point",
  "Перегруз сильного фланга": "Strong-side overload",
  "Экран на пятаке": "Net-front screen",
  "Позиционный розыгрыш": "Possession setup",
  ...englishLegacy,
  ...englishInboxLegacy,
  ...englishCompetitionLegacy,
  "Полный отдых": "Full rest",
  Восстановление: "Recovery",
  "Командная игра": "Teamwork",
  "Тактическая подготовка": "Tactical preparation",
  Атака: "Offense",
  Оборона: "Defense",
  "Индивидуальная техника": "Individual skills",
  "Вратарская группа": "Goalie training",
  "Физическая подготовка": "Conditioning",
  ПН: "MON",
  ВТ: "TUE",
  СР: "WED",
  ЧТ: "THU",
  ПТ: "FRI",
  СБ: "SAT",
  ВС: "SUN",
  "Недельный план тренировок": "Weekly training plan",
  "Балансируйте развитие, тактику, физическую нагрузку, отдых и восстановление между матчами.":
    "Balance development, tactics, physical workload, rest and recovery between games.",
  "НАГРУЗКА НЕДЕЛИ": "WEEKLY WORKLOAD",
  "Высокий риск усталости": "High fatigue risk",
  "Низкая интенсивность": "Low intensity",
  Сбалансировано: "Balanced",
  "ГОТОВНОСТЬ СОСТАВА": "LINEUP CONDITION",
  УСТАВШИЕ: "TIRED",
  "игроков с усталостью 25+": "players with 25+ fatigue",
  ТРАВМИРОВАННЫЕ: "INJURED",
  "не участвуют в развитии": "do not take part in development",
  "ОБЩАЯ ИНТЕНСИВНОСТЬ": "OVERALL INTENSITY",
  Низкая: "Low",
  Нормальная: "Normal",
  Высокая: "High",
  "РАСПИСАНИЕ ПЕРВОЙ КОМАНДЫ": "FIRST-TEAM SCHEDULE",
  СЕГОДНЯ: "TODAY",
  УТРО: "MORNING",
  ДЕНЬ: "AFTERNOON",
  ОТДЫХ: "REST",
  ТРЕНИРОВКА: "TRAINING",
  "БАЛАНС ПРОГРАММЫ": "PROGRAM BALANCE",
  "РЕКОМЕНДАЦИЯ ШТАБА": "STAFF RECOMMENDATION",
  "В составе накопилась усталость: добавьте восстановительную сессию и один полный выходной.":
    "Fatigue is building in the roster: add a recovery session and one full day off.",
  "Нагрузка чрезмерна. Высокая интенсивность перед матчем повысит усталость и риск травм.":
    "The workload is excessive. High intensity before a game will increase fatigue and injury risk.",
  "Текущий план оставляет место для развития и восстановления. Перед серией матчей снизьте интенсивность.":
    "The current plan leaves room for development and recovery. Reduce intensity before a run of games.",
  "Молодые игроки развиваются быстрее при сочетании профильных занятий, высокой мотивации и достаточного отдыха. Травмированные проходят только медицинское восстановление.":
    "Young players develop faster with focused sessions, high motivation and sufficient rest. Injured players only undergo medical recovery.",
  "ИНДИВИДУАЛЬНЫЙ ПРОГРЕСС": "INDIVIDUAL PROGRESS",
  готовность: "condition",
  "Завершить матч-день": "Finish matchday",
  "Покинуть матч-день": "Leave matchday",
  "ПОСЛЕМАТЧЕВАЯ ПРЕСС-КОНФЕРЕНЦИЯ": "POST-MATCH PRESS CONFERENCE",
  "Последнее слово после игры": "Final word after the game",
  "Журналист: «Как вы оцениваете результат, решения штаба и реакцию команды сегодня?»":
    "Reporter: “How do you assess the result, the staff's decisions and the team's response today?”",
  "Взять ответственность": "Take responsibility",
  "Все ключевые решения были моими. Игроков критиковать не собираюсь.":
    "Every key decision was mine. I am not going to criticize the players.",
  "Раздевалка оценила защиту менеджера.":
    "The dressing room appreciated the manager's support.",
  "Разобрать детали": "Analyze the details",
  "Нам нужно улучшить смены, контроль центра и качество первого паса. Сделаем выводы завтра.":
    "We need to improve our changes, control of the middle and the quality of our first pass. We will review it tomorrow.",
  "Руководство оценило анализ, но публичная критика деталей задела игроков.":
    "The board appreciated the analysis, but the public criticism affected the players.",
  "Потребовать большего": "Demand more",
  "Стандарт клуба выше. Независимо от счёта мы должны быть требовательнее к себе.":
    "This club's standard is higher. Whatever the score, we must demand more of ourselves.",
  "Руководству понравилась амбиция, но уставшие игроки восприняли её тяжело.":
    "The board liked the ambition, but tired players took it badly.",
  "Отметить спецбригады": "Praise special teams",
  "Сегодня ключевым фактором стали наши решения в неравных составах.":
    "Our special-teams decisions were the key factor today.",
  "Штаб получил признание, но игроки вне спецбригад почувствовали, что их вклад недооценён.":
    "The staff received credit, but players outside the special teams felt overlooked.",
  "Похвалить характер": "Praise the character",
  "Команда не развалилась в сложный момент и продолжала играть друг за друга.":
    "The team stayed together in a difficult moment and kept playing for one another.",
  "Командная мораль заметно выросла.": "Team morale improved noticeably.",
  "Ответить жёстко": "Be critical",
  "Некоторые хоккеисты не выполнили свою работу. Места в составе никому не гарантированы.":
    "Some players did not do their jobs. Nobody is guaranteed a place in the lineup.",
  "Заявление понравилось требовательным фанатам, но ухудшило атмосферу.":
    "Demanding fans liked the statement, but it hurt the atmosphere.",
  Фанаты: "Fans",
  руководство: "board",
  команда: "team",
  мораль: "morale",
  "Ответ опубликован": "Response published",
  "Медиа-обязательства после матча уже выполнены.":
    "Post-match media duties have already been completed.",
  "Вернуться в кабинет": "Return to office",
  Брифинг: "Briefing",
  Пресса: "Press",
  "Последние решения перед вбрасыванием": "Final decisions before puck drop",
  "Состав:": "Lineup:",
  "Спецбригады: 9 ситуаций настроено": "Special teams: 9 situations configured",
  "Пресса:": "Press:",
  "Предсезонный матч не влияет на таблицу: проверьте сочетания и специальные бригады.":
    "This preseason game does not affect the standings: test your combinations and special teams.",
  "Состав, тактика и публичные ожидания фиксируются до начала игры.":
    "Lineup, tactics and public expectations are locked in before the game.",
  против: "versus",
  легален: "valid",
  "требует исправления": "needs attention",
  "ответ дан": "answered",
  "ожидает решения": "awaiting response",
  "Заявка и сочетания": "Roster and combinations",
  "Игрок может занимать только один слот. Выбор уже назначенного хоккеиста автоматически меняет игроков местами.":
    "A player can occupy only one slot. Selecting an assigned player automatically swaps their positions.",
  "Атакующие звенья": "Forward lines",
  "Защита и вратарь": "Defense and goalie",
  "Стартовый вратарь": "Starting goalie",
  "Установите ожидания перед игрой": "Set pregame expectations",
  "Журналист: «Какой сигнал вы хотите отправить игрокам и болельщикам перед сегодняшним матчем?»":
    "Reporter: “What message do you want to send to the players and fans before today's game?”",
  "Медиа-обязательства выполнены": "Media duties completed",
  "Пресс-конференцию можно пропустить, но это заметят СМИ":
    "You can skip the press conference, but the media will notice.",
  "Снять давление": "Ease the pressure",
  "Результат важен, но команда должна играть свободно и доверять своей подготовке.":
    "The result matters, but the team must play freely and trust its preparation.",
  "Подчеркнуть план": "Emphasize the plan",
  "Мы детально разобрали соперника. Решат дисциплина, смены и качество спецбригад.":
    "We studied the opponent in detail. Discipline, line changes and special teams will decide it.",
  "Потребовать победу": "Demand a win",
  "Сегодня нам нужны два очка. У этой команды нет права прятаться от ожиданий.":
    "We need two points today. This team cannot hide from expectations.",
  "Похвалить лидеров": "Praise the leaders",
  "Наши ключевые игроки готовы вести команду. Я полностью доверяю им в решающие минуты.":
    "Our key players are ready to lead. I trust them completely in decisive moments.",
  "Уважить соперника": "Respect the opponent",
  "Это сильная команда. Если потеряем структуру хотя бы на смену, нас накажут.":
    "They are a strong team. If we lose our structure for even one shift, they will punish us.",
  "Разогреть противостояние": "Fire up the rivalry",
  "В таких матчах таблица отходит на второй план. Мы обязаны выиграть борьбу за каждый метр льда.":
    "In games like this, the standings take a back seat. We must fight for every inch of ice.",
  "Пресс-центр": "Press center",
  "Предматчевые и послематчевые ответы влияют на ожидания фанатов, раздевалку и руководство.":
    "Pregame and postgame answers affect fan expectations, the dressing room and the board.",
  "Перед матчем": "Before match",
  "После матча": "After match",
  "Последний вопрос перед игрой": "Final question before the game",
  "Итоги матча": "Match reaction",
  "Какой сигнал вы хотите отправить команде и болельщикам перед сегодняшним матчем?":
    "What message do you want to send to the team and fans before today's game?",
  "Как вы оцениваете выступление команды и что скажете раздевалке после матча?":
    "How do you assess the team's performance, and what will you tell the dressing room after the game?",
  "Защитить команду": "Protect the team",
  "Ответственность на мне. Игроки получают от штаба полную поддержку.":
    "The responsibility is mine. The players have the staff's full support.",
  "Спокойный анализ": "Measured analysis",
  "Мы понимаем сильные стороны соперника и готовы придерживаться нашего плана.":
    "We understand the opponent's strengths and are ready to stick to our plan.",
  "Поднять ставки": "Raise expectations",
  "От этой команды ждут победы. Мы выходим за результатом и не ищем оправданий.":
    "This team is expected to win. We are here for the result and will not make excuses.",
  "Комментарий опубликован": "Comment published",
  "Последние выступления": "Recent appearances",
  "Проверьте большинство": "Review the power play",
  "Проверьте меньшинство": "Review the penalty kill",
  "Не хватает голов": "Scoring has dried up",
  "Слишком много пропускаем": "Leaking goals",
  "Проверьте, кто завершает атаки первой бригады.": "Check the finishers on the first unit.",
  "Проверьте состав оборонительных бригад.": "Review the penalty killers.",
  "Проверьте сыгранность первых двух звеньев.": "Check your top two lines for chemistry.",
  "Проверьте нагрузку вратаря и пар защитников.": "Check the workload of your goalie and defence pairs.",
  "До матча": "Pregame",
  "Медицинский отчёт: недоступны 3": "Medical report: 3 unavailable",
  "Проверьте состав и варианты замены из AHL.":
    "Review the lineup and AHL replacement options.",
  "Результат не влияет на таблицу. Используйте матч для проверки сочетаний и тактики.":
    "The result does not affect the standings. Use the game to test combinations and tactics.",
  "Руководство скорректировало конкурентное окно после анализа результатов, возраста и активов.":
    "Management adjusted its competitive window after reviewing results, age and assets.",
  "Любое усиление потребует расчистить ведомость.":
    "Any addition will require clearing payroll.",
  "готовы получить шанс.": "are ready for an opportunity.",
  "Предсезонный матч": "Preseason game",
  "меняет курс": "changes direction",
  Свободно: "Available",
  "Медицинский отчёт": "Medical report",
  недоступны: "unavailable",
  "контрактов требуют планирования": "contracts require planning",
  "Финансовый отдел подготовил список соглашений, истекающих после сезона.":
    "The finance department prepared a list of contracts expiring after the season.",
  "Утвердите стратегию франшизы": "Approve franchise strategy",
  "Владелец ждёт выбранное направление развития клуба на сезон.":
    "Ownership is waiting for the club's chosen direction for the season.",
  "До продолжения сезона совет директоров требует выбрать уровень спортивных амбиций и принять задачи.":
    "Before continuing, the board requires you to select the club's competitive ambition and accept its objectives.",
  "Праздничный мораторий на сделки": "Holiday roster freeze",
  "Торговая активность лиги временно приостановлена.":
    "Trade activity is temporarily suspended.",
  "Trade Deadline — финальный день": "Trade Deadline — final day",
  "Последняя возможность усилить состав или обменять активы перед плей-офф.":
    "The final opportunity to strengthen the roster or trade assets before the playoffs.",
  "Финиш регулярного чемпионата": "End of the regular season",
  "Клубы подводят итоги и готовятся к плей-офф.":
    "Clubs review their seasons and prepare for the playoffs.",
  "Результаты, статистика, форма и состояние игроков обновлены.":
    "Results, statistics, form and player condition have been updated.",
  "Рекомендации, оценка активов и приоритеты развития теперь учитывают выбранный курс.":
    "Recommendations, asset valuations and development priorities now reflect the selected direction.",
  "Защитите будущие активы": "Protect future assets",
  "Курс на перестройку повышает приоритет молодых игроков и пиков первых трёх раундов.":
    "A rebuilding strategy prioritizes young players and picks in the first three rounds.",
  "Конкурентное окно открыто": "The competitive window is open",
  "Ищите усиление верхних звеньев, сохраняя достаточно места под потолком к дедлайну.":
    "Seek top-line help while preserving enough deadline cap space.",
  "Недостаточная глубина в центре": "Insufficient center depth",
  "Опасно мало места под потолком": "Dangerously low cap space",
  "ASSISTANT GM RECOMMENDATIONS": "ASSISTANT GM RECOMMENDATIONS",
  "Медицинский отчёт: недоступны": "Medical report: unavailable",
  "Предсезонный матч:": "Preseason game:",
  "игроков AHL близки к NHL": "AHL players close to the NHL",
  Руководство: "Management",
  "скорректировало конкурентное окно после анализа результатов, возраста и активов.":
    "adjusted its competitive window after reviewing results, age and assets.",
  ГОЛ: "GOAL",
  "Гол в пустые ворота": "Empty-net goal",
  "2 минуты за нарушение": "Two-minute minor penalty",
  "Победа по буллитам": "Shootout win",
  "ТРЕНЕРСКАЯ ДОСКА": "COACHING BOARD",
  "Сочетания на льду": "On-ice units",
  "Формат игры": "Game situation",
  "Равные составы · 5 на 5": "Even strength · 5 on 5",
  Нападение: "Forwards",
  Защита: "Defense",
  "Схема спецбригады": "Special-team formation",
  "Выберите игрока": "Select a player",
  Готовность: "Condition",
  "Выберите позицию на льду": "Select an on-ice position",
  "Замена игрока": "Replace player",
  "Нажмите на фамилию, затем выберите хоккеиста. Занятые игроки меняются местами.":
    "Click a name, then select a player. Players already assigned will swap positions.",
  Зонт: "Umbrella",
  "Перегруз фланга": "Overload",
  "Трафик перед воротами": "Net-front traffic",
  Ромб: "Diamond",
  Квадрат: "Box",
  Клин: "Wedge",
  Треугольник: "Triangle",
  "Агрессивное давление": "Aggressive pressure",
  "Контроль шайбы": "Puck possession",
  "Удержание преимущества": "Protect the lead",
  "Частота бросков": "Shot frequency",
  "Силовая игра": "Physical play",
  "Ширина атаки": "Attacking width",
  "Передачи и риск": "Passing risk",
  "Длина смены": "Shift length",
  сек: "sec",
  "Быстрый переход в атаку повышает нагрузку на игроков.":
    "Fast transitions increase player workload.",
  "Больше завершений; меньше времени на подготовку момента.":
    "More shots; less time spent creating a chance.",
  "Агрессивный отбор повышает риск удаления.":
    "Aggressive checking increases penalty risk.",
  "Широкие позиции открывают фланги, но удлиняют передачи.":
    "Wide positioning opens the wings but requires longer passes.",
  "Больше передач ускоряет розыгрыш, но оставляет шайбу свободной чаще.":
    "More passing moves the play faster but leaves the puck loose more often.",
  "Короткие смены чаще вводят свежие сочетания.":
    "Short shifts bring fresh units onto the ice more often.",
  "План команды, сочетания и специальные ситуации на одной доске.":
    "Team plans, line combinations and special situations on one board.",
  ФОРЧЕК: "FORECHECK",
  "Разделы тактического центра": "Tactical center sections",
  "Командный план": "Team plan",
  "Игровое время": "Ice time",
  "Командные инструкции": "Team instructions",
  "Изменения используются при следующем расчёте; в live-матче — по ходу игры и при сменах.":
    "Changes apply to the next simulation step, during live play and at line changes.",
  "Сбалансированный прессинг": "Balanced pressure",
  "Давление двумя форвардами": "Two-forward pressure",
  "Контроль средней зоны": "Neutral-zone control",
  "Поддержка за шайбой и умеренное давление.":
    "Support behind the puck with moderate pressure.",
  "Ближе к сопернику, больше пространства за первой линией.":
    "Closer marking leaves more space behind the first line.",
  "Компактная структура, более осторожный выход в атаку.":
    "Compact structure with more cautious transitions.",
  "МАТЧ В РЕАЛЬНОМ ВРЕМЕНИ": "LIVE MATCH",
  "Матч и тактика": "Match and tactics",
  Пауза: "Pause",
  ПАУЗА: "PAUSED",
  Продолжить: "Resume",
  "Следующий период": "Next period",
  "Скорость матча": "Match speed",
  "Завершить и перейти к прессе": "Finish and go to press conference",
  "Загрузка арены…": "Loading arena…",
  "Загрузка моделей…": "Loading player models…",
  "Не удалось загрузить модели. Обновите страницу для повторной загрузки.":
    "Player models could not be loaded. Refresh the page to retry.",
  Броски: "Shots",
  "ПЕРЕРЫВ — измените план перед следующим периодом":
    "INTERMISSION — adjust your plan for the next period",
  "События матча": "Match events",
  "Тренерский пульт": "Coaching controls",
  Форчек: "Forecheck",
  "Звенья и план применяются со следующей смены.":
    "Lineup and tactical changes apply from the next shift.",
  Темп: "Tempo",
  Жёсткость: "Physicality",
  "Вернуть вратаря": "Return goalie",
  "Снять вратаря": "Pull goalie",
  Камера: "Camera",
  Тактическая: "Tactical",
  "За шайбой": "Follow puck",
  "Крупный план": "Close-up",
  "Трёхмерная хоккейная площадка": "3D hockey rink",
  "3D недоступен: включите аппаратное ускорение или выберите режим 2D.":
    "3D unavailable: enable hardware acceleration or select 2D mode.",
  Вбрасывание: "Faceoff",
  "Вне игры": "Offside",
  "Бросок через трафик — отскок": "Screened shot — rebound",
  "Бросок через трафик — фиксация": "Screened shot — held",
  "Бросок — отскок": "Shot — rebound",
  "Бросок — фиксация": "Shot — held",
  "Бросок — сейв": "Shot — saved",
  "Бросок — мимо": "Shot — wide",
  "Отбор шайбы": "Takeaway",
  Перехват: "Interception",
  Передача: "Pass",
  Гол: "Goal",
  "Силовой приём": "Hit",
  "Блокированный бросок": "Blocked shot",
  Удаление: "Penalty",
  Вратарь: "Goalie",
  Звено: "Line",
  Пара: "Pair",
  Большинство: "Power play",
  Меньшинство: "Penalty kill",
};

export function englishDynamic(value: string): string {
  if (englishMatch[value]) return englishMatch[value];
  if (!cyrillic.test(value)) return value;
  for (const label of Object.values(STRATEGY_LABELS)) {
    if (value.includes(label.ru)) return englishDynamic(value.replaceAll(label.ru, label.en));
  }
  for (const [pattern, english] of legacyPatterns)
    if (pattern.test(value)) {
      const result = value.replace(pattern, english as string);
      if (!cyrillic.test(result)) return result;
    }
  // Older news wires stored the translated follow-up after the original,
  // sometimes unpunctuated contract text. Localize those halves independently.
  const followup = value.match(/^(.+) (We covered the player's contract outlook on [\d-]+\.)$/);
  if (followup) return englishDynamic(followup[1])+" "+followup[2];
  const course = value.match(/^(.+) меняет ориентир — (.+)$/);
  const review = value.match(/^Результат ([\d–-]+)\. Задача на старте — (.+)\.$/);
  if (course || review) {
    const target = course?.[2] ?? review![2];
    const goal = ({ "Ставка на молодёжь":"Develop young talent", "Выход в плей-офф":"Make the playoffs",
      "Борьба за чемпионство":"Challenge for the title" } as Record<string,string>)[target] ?? target;
    return course ? course[1]+" changes course · "+goal : "Record "+review![1]+". Opening goal · "+goal+".";
  }
  const chained = chainedEnglish(value);
  if (!cyrillic.test(chained)) return chained;
  // Composite messages ("names. Sentence one. Sentence two." or
  // "fragment; fragment") are translated piece by piece.
  for (const separator of [/(?<=[.!?]) (?=[A-ZА-ЯЁ])/, /; /]) {
    const parts = value.split(separator);
    if (parts.length < 2) continue;
    const translated = parts.map((part) => englishDynamic(part));
    if (translated.every((part) => !cyrillic.test(part)))
      return translated.join(separator.source === "; " ? "; " : " ");
  }
  return chained;
}

function chainedEnglish(value: string): string {
  return value
    .replace(/ПЕРИОД (\d+)/g, "PERIOD $1")
    .replace(/Драфт отказов до /g,"On waivers until ")
    .replace(/Забран с драфта отказов/g,"Claimed on waivers")
    .replace(/переведён в резерв\./g,"assigned to organizational reserve.")
    .replace(/вызван в основу\./g,"recalled to the active roster.")
    .replace(/Перевод отменён, состав изменился/g,"Assignment cancelled after a roster change")
    .replace(/Вернулся из аренды/g,"Returned from loan")
    .replace(/^(.+) предлагает обмен за (.+)$/, "$1 make an offer for $2")
    .replace(/^Из-за травмы нам нужна замена на позиции /, "Injuries have left us short at ")
    .replace(/^Нам нужно усиление до конца сезона на позиции /, "We need help down the stretch at ")
    .replace(/^Хотим усилить позицию /, "We want to upgrade at ")
    .replace(/Готовы отдать (.+)\. Ждём ответа до (\d{4}-\d{2}-\d{2})\.$/, "We can offer $1. Let us know by $2.")
    .replace(/^Реализация за сезон — (\d+) из (\d+)\.$/, "You've scored on $1 of $2 power plays.")
    .replace(/^Пропущено (\d+) шайб за (\d+) попыток соперника\.$/, "Opponents have scored $1 times in $2 power plays.")
    .replace(/^За пять матчей забили (\d+), пропустили (\d+)\.$/, "Last five games · $1 goals for, $2 against.")
    .replace(/^Звено (\d+)/, "Line $1")
    .replace(/^Пара (\d+)/, "Pair $1")
    .replace(
      /^Медицинский отчёт: недоступны (\d+)$/,
      "Medical report: $1 unavailable",
    )
    .replace(
      /\. Проверьте состав и варианты замены из AHL\.$/,
      ". Review the lineup and AHL replacement options.",
    )
    .replace(
      /^(\d+) контрактов требуют планирования$/,
      "$1 contracts require planning",
    )
    .replace(/^Предсезонный матч: (.+)$/, "Preseason game: $1")
    .replace(/^Игровой день (\d+) завершён$/, "Game day $1 completed")
    .replace(/^(.+) меняет курс: (.+)$/, "$1 changes direction: $2")
    .replace(/^(.+) меняет ориентир — (.+)$/, "$1 changes course · $2")
    .replace(/^Результат (\d+–\d+–\d+)\. Задача на старте — (.+)\.$/, "$1 so far. Opening target · $2.")
    .replace(/^(.+) предлагает обмен за (.+)$/, "$1 make an offer for $2")
    .replace(/^Хотим усилить позицию /, "We want to upgrade at ")
    .replace(/^Из-за травмы нам нужна замена на позиции /, "Injuries have left us short at ")
    .replace(/^Нам нужно усиление до конца сезона на позиции /, "We need help down the stretch at ")
    .replace(/Готовы отдать (.+)\. Ждём ответа до (\d{4}-\d{2}-\d{2})\.$/, "We can offer $1. Let us know by $2.")
    .replace(/^Стратегия клуба утверждена: (.+)$/, "Club strategy approved: $1")
    .replace(
      /^Риск потери ключевых игроков: (\d+)$/,
      "Risk of losing key players: $1",
    )
    .replace(
      /^Доступны (\d+) здоровых центров; для четырёх звеньев нужен ещё один вариант\.$/,
      "$1 healthy centers are available; another option is needed for four lines.",
    )
    .replace(
      /^Свободно \$(.+)M\. Любое усиление потребует расчистить ведомость\.$/,
      "$$$1M available. Any addition will require clearing payroll.",
    )
    .replace(
      /^(\d+) игроков AHL близки к NHL$/,
      "$1 AHL players are close to the NHL",
    )
    .replace(/ готовы получить шанс\.$/, " are ready for an opportunity.")
    .replace(/^(.+) продлил контракт с (.+)$/, "$1 extended $2")
    .replace(/ года, /, " years, ")
    .replace(
      / за сезон\. Решение принято с учётом роли и потолка зарплат\.$/,
      " per season. The decision reflects role and cap considerations.",
    )
    .replace(/^Сделка между (.+) и (.+)$/, "Trade between $1 and $2")
    .replace(/ получает /g, " receives ")
    .replace(
      /Оба клуба сохранили допустимую зарплатную ведомость\.$/,
      "Both clubs remain cap compliant.",
    )
    .replace(
      /^Фанаты ([+-]?\d+) · руководство ([+-]?\d+) · команда ([+-]?\d+)$/,
      "Fans $1 · board $2 · team $3",
    )
    .replace(
      /^Фанаты ([+-]?\d+) · руководство ([+-]?\d+) · мораль ([+-]?\d+)$/,
      "Fans $1 · board $2 · morale $3",
    );
}

export function translateEnglish(value: string): string {
  return englishMatch[value] ?? englishDynamic(value);
}
