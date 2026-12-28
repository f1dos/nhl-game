import {lines} from "./lines";

// Eight player subjects followed by eight press beats. Each subject has four
// follow-up questions and three paths (consult, measure, take responsibility).
export const followUps = [
  lines(`Роль понятна. А если нас опять перетасуют?|Okay, but what if you shuffle the lines again?
А если завтра у меня другой партнёр?|What if I get a different teammate tomorrow?
Мне с каждым заново договариваться?|Do I have to work this out with every new guy?
Что останется за мной при смене сочетаний?|If you mix things up, what’s still my job?
Сведу вас перед раскаткой.|I’ll get you two together before the morning skate.
Проверим на первой же совместной смене.|Let’s look at your first shift together.
Свою задачу ты знаешь. Она не меняется.|Your assignment stays the same.`),
  lines(`А если играю лучше, а очков всё нет?|What if I’m playing better but the points aren’t coming?
Без очков вы прогресс заметите?|Will you notice if I improve but don’t score?
Мне обязательно набирать очки, чтобы вы увидели разницу?|Do I have to get on the scoresheet for you to see a difference?
Могу я провести хороший матч без очков?|Can I have a good night without a point?
Спрошу у ребят, в чём ты им помог.|I’ll ask the guys where you helped them.
Посмотрим, сколько моментов ты создал.|Let’s count the chances you created.
Даже без очков ты можешь решить исход матча.|You can win us a game without getting a point.`),
  lines(`Мне уже подключать агента?|Should I get my agent involved now?
Агенту есть смысл звонить сегодня?|Should my agent call today?
Когда позовём агента за стол?|When do we bring my agent in?
Что мне передать агенту после встречи?|What do I tell my agent when I walk out of here?
Давай позвоним ему вместе.|Let’s call your agent together.
Сначала сверим цифры с агентом.|Let’s check the numbers with your agent first.
Я сам свяжусь с ним после игры.|I’ll call him myself after the game.`),
  lines(`А дома мне над чем работать?|What should I work on at home?
Как закрепить это между тренировками?|How do I keep working on this between practices?
Есть что-то, что я могу делать сам?|Anything I can do on my own?
Что я могу сделать до следующего занятия?|What can I do before our next practice?
Попроси партнёра показать, как он готовится.|Ask a teammate to show you his routine.
Запиши, где именно теряешь время.|Write down exactly where you lose time.
Сегодня отдохни. Завтра вернёмся к этому.|Take tonight off. We’ll pick it up tomorrow.`),
  lines(`А в концовке при равном счёте я выйду?|Will I get a shift late in a tie game?
В равной игре вы мне доверите последнюю минуту?|Would you trust me in the last minute of a tie?
Когда счёт равный, у меня есть шанс выйти в конце?|If it’s tied late, am I in the mix?
Кому отдадите последнюю смену при ничьей?|Who gets the last shift if it’s tied?
Обсудим с тренером, против кого тебя выпускать.|Let’s ask the coach who you’d match up well against.
Посмотрим, как ты заканчиваешь периоды.|Let’s see how you finish periods.
Решу по ходу матча. Заранее смену не обещаю.|I’ll make that call during the game. No guarantees.`),
  lines(`Только не при всей команде, ладно?|Can we keep this out of the team meeting?
Кто ещё узнает об этом разговоре?|Who else is going to hear about this?
Об этом завтра вся раздевалка будет знать?|Is this going to be all over the room tomorrow?
Это ведь останется между нами?|This stays between us, right?
Только ты решаешь, кого подключить.|You decide who else comes in.
Запишем только то, что касается игры.|We’ll only put hockey details in the notes.
За эту дверь разговор не выйдет.|Nothing leaves this room.`),
  lines(`А если на разминке снова заболит?|What if it starts hurting again in warmup?
Кому сказать, если боль вернётся?|Who do I tell if the pain comes back?
Возвращается боль. Что я делаю первым делом?|Say it hurts again. What do I do first?
Даже если чуть тянет, сразу говорить?|Even if it’s just a twinge, do I speak up?
Сразу к врачу. Я предупрежу тренера.|Go straight to the doctor. I’ll tell the coach.
Остановись и точно опиши врачу, что почувствовал.|Stop and tell the doctor exactly what you felt.
Сразу уходи со льда. Дальше решает врач.|Come off the ice immediately. The doctor takes it from there.`),
  lines(`Если планы изменятся, я узнаю первым?|If plans change, will I be the first to know?
Я же не из новостей узнаю, что меня ждёт?|I’m not going to find out from the news, am I?
Как я узнаю, что моё место под вопросом?|How will I know if my spot’s in doubt?
Кто мне скажет, если вы передумаете?|Who tells me if you change your mind?
Предлагаю обсудить это втроём с агентом.|Let’s sit down with your agent.
Вернёмся к списку мест после ближайшей серии игр.|We’ll review the depth chart after this stretch of games.
Прежде чем говорить с прессой, я позвоню тебе.|I’ll call you before I talk to the media.`),
  lines(`Что делать, если оба борта закрыты?|What’s the play if both walls are sealed?
А если на флангах не оставят места?|What if there’s no room on either wing?
Как выйти из зоны, если у бортов ловушка?|How do you break out if they’re trapping you along the boards?
А если соперник перекроет обе передачи на край?|What if they cut off both passes to the wings?
Пусть центр подскажет, где есть место.|The centre has to call out the open ice.
Посмотрим, сколько раз удастся выйти через середину.|We’ll track how often we get out through the middle.
Я требую вернуть шайбу назад и начать заново.|I want the puck played back so we can reset.`),
  lines(`Кто отвечает за отскок?|Whose job is it to clear a rebound?
А если вратарь отбил прямо перед собой?|What if the goalie kicks it right back out front?
Как убрать угрозу второго броска?|How do you take away the second shot?
Кому подчищать на пятаке?|Who cleans up in the crease?
Пусть вратарь командует. Ему виднее.|Let the goalie call it. He’s got the best view.
Разберём на видео каждый бросок с добивания.|We’ll review every rebound shot on video.
Ближний защитник связывает клюшку, центр забирает шайбу.|The near defender ties up the stick. The centre takes the puck.`),
  lines(`Что, если середина закрыта?|What if the middle is clogged up?
А если на пятак не пускают?|What if they keep you away from the crease?
Как вскрыть плотную оборону перед воротами?|How do you break down a packed defence in front?
Куда направите атаку, если центр перекрыт?|Where do you attack if the middle is shut down?
Пусть тройка сама решает, когда менять фланг.|The line can decide when to switch sides.
Проверим, сколько бросков создаём из-за ворот.|We’ll count the shots we generate from behind the net.
Я хочу быстрый перевод на дальнюю штангу.|I want a quick pass to the far post.`),
  lines(`Что меняется при проигранном вбрасывании?|What changes if you lose the draw?
Если соперник выиграл вбрасывание, что дальше?|They win the faceoff. Now what?
А если шайба с точки сразу уходит сопернику?|What if they get possession straight off the draw?
Как реагировать на чисто проигранное вбрасывание?|How do you react when you lose a faceoff cleanly?
Пусть центр подскажет, с какой стороны давить.|The centre calls which side we pressure.
Проверим, как быстро возвращаем шайбу.|We’ll time how long it takes to win the puck back.
Первым делом перекрываем передачу через центр.|First we take away the pass through the middle.`),
  lines(`А если лидер просит ещё смену?|What if your star asks for another shift?
Кто остановит уставшего лидера?|Who reins in a tired star?
А если лидер говорит, что ещё полон сил?|What if your best player says he’s still fresh?
Откажете лидеру в лишней смене?|Would you turn down a star asking for one more shift?
Сначала спрошу его партнёров, держит ли он темп.|I’ll ask his linemates if he’s keeping up.
Сравним скорость в начале и конце смены.|We’ll compare his pace at the start and end of the shift.
Если он устал, я оставлю его на скамейке.|If he’s tired, I’ll keep him on the bench.`),
  lines(`Какую цену вы точно не заплатите?|What price is too high for you?
Где заканчивается торг?|When do you walk away from a deal?
Из-за чего сорвётся сделка?|What would kill the deal?
Чем вы не готовы рисковать ради сделки?|What won’t you risk to close a deal?
Сначала выслушаю скаутов по поводу нашей молодёжи.|I want to hear from our scouts about our kids first.
Посчитаем, хватит ли денег на замены при травмах.|We’ll check what we can afford if injuries hit.
Ради одной сделки не разберу костяк команды.|I won’t break up our core for one deal.`),
  lines(`Кто решит, готов ли новичок?|Who decides if the rookie is ready?
Чьё мнение о новичке для вас главное?|Whose take on the rookie matters most?
Кому доверите оценку молодого игрока?|Who do you trust to assess a young player?
За кем последнее слово по новичку?|Who has the final say on the rookie?
Спрошу ветеранов, которые с ним играли.|I’ll ask the veterans who played with him.
Посмотрим, как он играет против сильнейших звеньев.|Let’s see how he fares against top lines.
Выслушаю всех, но решение приму сам.|I’ll listen to everyone and make the call myself.`),
  lines(`Что делать, если капитан против?|What if the captain pushes back?
Капитан может открыто возразить?|Can the captain openly disagree?
Как быть, если капитан заступится за ребят?|What happens if the captain stands up for his teammates?
Что ответите капитану, если он с вами поспорит?|What do you say if your captain challenges you?
Пусть приведёт ребят. Выслушаю каждого.|He can bring the guys in. I’ll hear them out.
Попросил бы его показать конкретный эпизод.|I’d ask him to show me the exact play.
Дверь открыта. Спорить будем без камер.|My door’s open. We’ll sort it out away from the cameras.`),
];
