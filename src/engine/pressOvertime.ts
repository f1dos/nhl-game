import type { PressConference, PressQuestion, PressTone } from "./press";
import type { Game, PressAppearance } from "./types";
import { hashText, type L } from "./dialogueText";

const l=(ru:string,en:string):L=>({ru,en});
type Story={question:L;answers:[L,L,L][]};
const stories={
  trap:{
    question:l("{opp} встречает по схеме 1–3–1. Как пройти троих в средней зоне, если короткий пас закрыт?","{opp} use a 1–3–1. How do you get through three across the middle when the short pass is gone?"),
    answers:[
      [l("Терпение","Patience"),l("Развернёмся и начнём заново. За пас назад я никого на лавку не посажу.","Reset and go again. Nobody's getting benched for going backwards."),l("Защитникам оставили время на решение.","The defence appreciate having time to make a read.")],
      [l("Смена фланга","Switch sides"),l("Стянем их к одному борту. Дальний крайний должен уже набирать скорость, когда к нему пойдёт шайба.","Draw them to one wall. Our far winger needs to be at speed when the puck comes across."),l("Тренеры отдельно обсудят открывание дальнего крайнего.","The staff want another look at that weak-side route.")],
      [l("За спину","In behind"),l("Положим шайбу за спину последнему. Хочу посмотреть, как он развернётся против двух наших на скорости.","Put it behind the last man. Let's see him turn and race two of ours at full speed."),l("Болельщики ждут борьбы у бортов. Нападающим обещана тяжёлая смена.","The crowd wants a battle on the wall. The forwards know it'll be a hard shift.")]
    ]
  },
  pressure:{
    question:l("{opp} отправляет двоих в давление по схеме 2–1–2. Кто поможет первой паре, когда закроют оба борта?","{opp} send two deep in a 2–1–2. Who helps your top pair when both walls are sealed?"),
    answers:[
      [l("Поддержка центра","Low centre"),l("Центр спустится под шайбу. Хочу, чтобы у защитника всегда был пас на пару метров.","Our centre will come down low. I want a stick a few feet away every time our D looks up."),l("Защитники довольны, что им предложили помощь.","The defencemen welcome the extra outlet.")],
      [l("Подключить вратаря","Use the goalie"),l("Если вратарь успеет остановить вброс, у нас появится лишняя секунда для выхода.","If our goalie can stop that rim, we've bought an extra second to get out."),l("Вратарский штаб напомнит полевым о подсказках за воротами.","The goalie coach wants loud calls behind the net.")],
      [l("Пас за спину","Stretch pass"),l("Пусть идут вдвоём. Один точный пас мимо них, и уже мы в большинстве на чужой синей.","Let both of them come. One clean pass past them and we've got numbers at their blue line."),l("Фанатам нравится смелость. Защитники чувствуют цену ошибки.","Fans like the ambition. The defence know what a missed pass could cost.")]
    ]
  },
  lanes:{
    question:l("{opp} играет 1–2–2. Если первый нападающий выдавит вас к борту, кто откроется под второй пас?","{opp} play a 1–2–2. When the first forward steers you to the wall, who's your second pass?"),
    answers:[
      [l("Страховка","Safety valve"),l("Второй защитник останется чуть сзади. Лучше лишнее касание, чем потеря у своих ворот.","The other D hangs back. I'll take the extra touch over a giveaway near our net."),l("Пара защитников понимает, где искать помощь.","The pair know where to find support.")],
      [l("Центр","Middle lane"),l("Центр зайдёт по дуге. Если он получит шайбу в движении, их второй ряд придётся разворачивать.","The centre curls underneath. Hit him in stride and their second wave has to turn."),l("Штаб доволен конкретикой перед матчем.","The staff appreciate a clear pregame read.")],
      [l("Дальний край","Far wing"),l("Пусть все смотрят на борт. Наш дальний крайний уже будет разгоняться за их спинами.","Let them watch the wall. Our far winger will already be picking up speed behind them."),l("Трибуны ждут быстрых атак, крайним придётся много кататься.","Fans expect a fast break. The wingers have some hard skating ahead.")]
    ]
  },
  praise: {
    question:l("Вы выделили {name}. Кто рискует остаться за кадром, когда все говорят об одном игроке?", "You singled out {name}. Whose work gets missed when one guy gets all the headlines?"),
    answers:[
      [l("Партнёры", "The screen"),
       l("Те, кто идёт на пятак. На повторе все смотрят на шайбу, а вратарь её вообще не видит.", "The guys at the net. Watch the replay. Everybody sees the puck except the goalie."),
       l("Полевым понравилось, что вы заметили работу перед воротами.", "The forwards appreciate the credit for taking a beating in front.")],
      [l("Разбор", "Film room"),
       l("Завтра начну видео с того, кто вернул нам шайбу. Обычно этот эпизод обрезают.", "Tomorrow I'll start the video with whoever won the puck back. That part usually gets cut."),
       l("Штаб попросил сохранить для разбора начало атаки.", "The staff want to keep the start of the play in the edit.")],
      [l("Конкуренция", "Competition"),
       l("Есть способ попасть в заголовки. Заберите у него решающую смену на тренировке.", "Want the headlines? Take that big shift off him in practice."),
       l("Болельщики спорят, кто сможет потеснить лидера.", "Fans are debating who could challenge for the spot.")],
    ],
  },
  criticism: {
    question:l("{name} услышит вашу оценку в эфире. Если он не согласится, вы готовы его выслушать?", "{name} will hear that on the air. If he disagrees, does he get a say?"),
    answers:[
      [l("Лично", "In private"),
       l("Конечно. Остальное скажу ему без микрофонов. Я бы на его месте ждал того же.", "Absolutely. The rest is between us. I'd expect the same in his shoes."),
       l("Журналисты убирают диктофоны. Разговор с игроком ещё впереди.", "The recorders go down. The player still needs to hear from you.")],
      [l("Два мнения", "Two views"),
       l("Пусть первым разберёт смену. Иногда с лавки просто не видно, что ему перекрыли.", "He can break down the shift first. From the bench you don't always see which lane closed."),
       l("Штаб поддерживает идею дать игроку слово.", "Your staff like the idea of hearing his read first.")],
      [l("Ответственность", "Same standard"),
       l("Выслушаю. Но такие же требования у меня и к капитану. Место в составе ничего не меняет.", "I'll listen. I'd ask the same of my captain. Nobody gets a pass."),
       l("Публика одобряет жёсткий ответ, в раздевалке стало тише.", "The hard line goes over better with the crowd than the room.")],
    ],
  },
  volume: {
    question:l("Вы назвали цель по броскам. До неё не хватает одного, а есть пас на пустой угол. Что выберете?", "You're one shot short of your target. There's a teammate open back door. What's the call?"),
    answers:[
      [l("Пас", "Pass"),
       l("Если у него пустые ворота, пусть отдаёт. Я переживу недостающий бросок.", "Give him the empty net. I can live with one shot less."),
       l("Игроки рады, что им доверяют принять решение.", "The players appreciate being trusted to make the read.")],
      [l("Смотреть на вратаря", "Read the goalie"),
       l("Сначала заставьте вратаря сесть. Если он останется на ногах, бросайте низом.", "Make the goalie drop first. If he stays up, put it low."),
       l("Разговор переключился с цифр на чтение игры.", "The discussion moves from shot totals to reading the goalie.")],
      [l("Сыграть на добивании", "Force a rebound"),
       l("Пусть бросает в дальний щиток. Если партнёр там один, будет и второй бросок.", "Shoot for the far pad. If our guy's alone over there we'll get two shots."),
       l("Трибуны ждут борьбы за каждый отскок.", "The crowd expects a fight for every rebound.")],
    ],
  },
  contain: {
    question:l("Вы хотите сдержать соперника. За минуту до конца ничья. Защитнику можно подключаться?", "You want to keep them quiet. Tied game, one minute left. Can your D jump in?"),
    answers:[
      [l("Подстраховка", "Cover first"),
       l("Только если видит над шайбой нашего нападающего. Я не оставлю вратаря один на один.", "Only with a forward above the puck. I'm not hanging our goalie out to dry."),
       l("Защитники знают, когда им можно рисковать.", "The defence know when they've got cover.")],
      [l("По ситуации", "Read the change"),
       l("Посмотрите на их смену. Если оба крайних уже у лавки, есть секунда для подключения.", "Watch their change. Both wingers heading to the bench? There's your second to jump."),
       l("Репортёр переспрашивает, кто следит за чужой скамейкой.", "The reporter wants to know who watches the other bench.")],
      [l("Рискнуть", "Go for it"),
       l("Если есть коридор до ворот, я сам крикну ему идти. За обрез отвечу я.", "If he's got a lane to the net, I'll be yelling for him to go. The turnover's on me."),
       l("Фанатам нравится готовность сыграть на победу.", "The fans like a coach willing to go for the win.")],
    ],
  },
  power: {
    question:l("Вы рассчитываете на большинство. Что, если соперник вообще не даст вам такого шанса?", "You're counting on the power play. What if they stay out of the box all night?"),
    answers:[
      [l("Терпение", "Patience"),
       l("Продолжим держать шайбу внизу. Не хочу, чтобы ребята начали выпрашивать свисток.", "We'll keep working down low. I don't want guys looking for a whistle."),
       l("Игрокам по душе спокойный тон.", "The calm message lands well with the room.")],
      [l("В равных составах", "Five on five"),
       l("Сыграем тот же перевод под бросок в равных составах. Для этого хватит выигранного подбора.", "Run the same seam play at even strength. All it takes is one clean recovery."),
       l("Штаб поддерживает идею перенести розыгрыш в игру пять на пять.", "The staff like taking a power-play read into even strength.")],
      [l("Давление", "Attack"),
       l("Заставим их защитников разворачиваться. Пусть попробуют за нами успеть без зацепов.", "Make their D turn. Let's see if they can keep up without getting a stick in our hands."),
       l("Заголовки обещают быстрый хоккей.", "The headlines promise a fast game.")],
    ],
  },
  shootout: {
    question:l("Серия буллитов. Звезда хочет бросать ещё до того, как вы назвали тройку. Это решает вопрос?", "In a shootout, your star wants the puck before you've named your three. Is that enough?"),
    answers:[
      [l("Доверие", "Confidence"),
       l("Хочу видеть этот взгляд. Кто первым перешагнул борт, тому и доверю попытку.", "I want to see that look. First guy over the boards gets the nod."),
       l("Смелость игроков получила поддержку.", "The players like the reward for putting a hand up.")],
      [l("Скаутинг", "Scouting"),
       l("Сначала посмотрю, как вратарь двигается в слабую сторону. Под это и выберу исполнителя.", "I'll check how the goalie moves to his weak side. Then I'll pick a shooter."),
       l("Тренер вратарей оказался в центре внимания.", "Your goalie coach gets a rare moment in the spotlight.")],
      [l("Открытый конкурс", "Open contest"),
       l("Кто выиграет серию на тренировке, тот и получит преимущество. Даже если играет в четвёртом звене.", "Win it at practice and you've got the edge. Fourth line included."),
       l("У болельщиков уже есть неожиданные кандидаты.", "Fans are already putting forward dark horses.")],
    ],
  },
  kill: {
    question:l("При вашем меньшинстве соперник забил. Менять четвёрку или то, как она защищается?", "They scored on your penalty kill. Do you change the four or how they defend?"),
    answers:[
      [l("Сохранить четвёрку", "Keep the four"),
       l("Я бы начал со своей подсказки ребятам. Если два человека пошли на одного, проверь, что им сказал тренер.", "Start with my instructions. If two guys go to the same man, check what the coach told them."),
       l("Игроки оценили готовность тренера разделить ответственность.", "The unit appreciates the coach sharing the blame.")],
      [l("Разобрать", "Trace the pass"),
       l("Посмотрим, откуда пошёл второй пас. На самом броске менять что-то уже поздно.", "Find the second pass. By the time the shot comes, it's too late to fix anything."),
       l("Штабу нравится разбор причины гола.", "The staff appreciate looking further back in the play.")],
      [l("Дать шанс другим", "Open up spots"),
       l("За место в меньшинстве можно бороться. Мне нужны ребята, которые успевают и на второй подбор.", "Those minutes are up for grabs. I need guys who get to the second loose puck too."),
       l("Резервисты оживились. Основная четвёрка услышала предупреждение.", "The reserves perk up. The regular four hear a warning.")],
    ],
  },
  waste: {
    question:l("Сегодня большинство не забило. Сколько ещё времени дадите первой спецбригаде?", "No power-play goal tonight. How much more time does your first unit get?"),
    answers:[
      [l("Доверие", "Trust"),
       l("Сначала дам им самим разобрать смены. Они точнее меня знают, какой пас не проходил.", "Let them review those shifts first. They know better than I do which pass wasn't there."),
       l("Первая бригада рада возможности высказаться.", "The first unit is glad to get a say.")],
      [l("Вход", "Zone entry"),
       l("Начну с секунд, которые мы потратили на вход. Без расстановки хоть пять снайперов выпусти.", "I'll count the seconds we spent getting in. Five snipers won't help if you can't set up."),
       l("Репортёры хотят увидеть новый вариант входа в зону.", "Reporters want to see the next breakout.")],
      [l("Сменить порядок", "Flip the units"),
       l("Вторая бригада может выйти первой. Скорость движения шайбы решит, кому играть больше.", "The second unit can go first. Puck speed will decide who gets more time."),
       l("На следующей тренировке за спецбригадами будут следить особенно внимательно.", "All eyes will be on the two units at practice.")],
    ],
  },
  blank: {
    question:l("На табло у вас ноль. Что вы скажете нападающему, который сегодня не спит из-за одного промаха?", "You put up a zero. What do you say to the forward who's going to lose sleep over one miss?"),
    answers:[
      [l("Поддержка", "Back him"),
       l("Если завтра окажешься там же, я опять попрошу бросить. Скажу ему именно это.", "Get there tomorrow and I'll ask you to shoot it again. That's exactly what I'll tell him."),
       l("Нападающие чувствуют поддержку.", "The forwards feel backed by their coach.")],
      [l("Видео", "Replay"),
       l("Остановлю запись за секунду до броска. Пусть покажет, какие ещё варианты у него были.", "Freeze the tape a second before the shot. Let him show me his other options."),
       l("Штаб готовит разбор моментов у ворот.", "The staff start putting together the chances around the net.")],
      [l("Требования", "Demand more"),
       l("Хочу, чтобы в следующий раз туда шли двое. Тогда промах одного ещё ничего не решит.", "Next time I want two guys there. Then one miss doesn't have to decide it."),
       l("Болельщики требуют больше трафика на пятаке.", "Fans want more bodies at the crease.")],
    ],
  },
  shutout: {
    question:l("Сыграли на ноль. Вратарь теперь сам выбирает, когда ему отдыхать?", "A clean sheet. Does your goalie get to pick his nights off now?"),
    answers:[
      [l("Самочувствие", "Recovery"),
       l("Завтра первым спрошу, как ноги. Адреналин после такой игры многое скрывает.", "First thing tomorrow I'll ask how his legs feel. Adrenaline covers a lot after a night like this."),
       l("Вратарям нравится внимание к нагрузке.", "The goalies appreciate the attention to workload.")],
      [l("График", "Schedule"),
       l("Посмотрим на перелёты и время между играми. Решение о старте примем вместе со штабом.", "Look at the travel and the time between games. The staff and I will make the call together."),
       l("Руководство довольно тем, что у ротации есть план.", "The board likes having a plan for the rotation.")],
      [l("Горячая рука", "Hot hand"),
       l("После такого матча я бы тоже хотел играть снова. Пусть второй номер попробует меня переубедить.", "I'd want to go again after that. The backup can try to change my mind."),
       l("Болельщики ждут продолжения серии, сменщику ответ не понравился.", "Fans want the run to continue. The backup isn't thrilled.")],
    ],
  },
  ot: {
    question:l("В овертайме одна ошибка заканчивает матч. Кому доверите первую смену в следующий раз?", "One mistake ends it in overtime. Who gets the first shift next time?"),
    answers:[
      [l("Надёжность", "Patience"),
       l("Тем, кто умеет вернуть шайбу назад и спокойно смениться. Никакой паники после потери.", "Guys who know when to turn back and change. No panic on a turnover."),
       l("Игроки рады, что вы цените терпение.", "The players like hearing that patience counts.")],
      [l("Вбрасывание", "The draw"),
       l("Начну с центра, которому доверяю выиграть точку. Дальше всё зависит от владения.", "Start with a centre I trust on the draw. Everything else follows possession."),
       l("Штаб согласен начать с борьбы за шайбу.", "The staff agree that winning the puck comes first.")],
      [l("Скорость", "Speed"),
       l("Тем, у кого остались ноги. На свободном льду хочу атаковать сразу.", "Whoever's still got legs. Give us that much space and I want to attack right away."),
       l("Фанаты предвкушают быстрый розыгрыш.", "Fans like the sound of a quick strike.")],
    ],
  },
  outshot: {
    question:l("Бросков у соперника больше, победа ваша. Как отличите выдержку от удачи?", "They outshot you and you still won. How do you tell patience from good luck?"),
    answers:[
      [l("Доверие", "Trust"),
       l("Спросите вратаря, сколько бросков он видел с самого начала. За обзор я ребят похвалю.", "Ask our goalie how many he saw all the way. I'll give the guys credit for those clear lanes."),
       l("Защитники рады, что их работа замечена.", "The defenders appreciate the recognition.")],
      [l("Качество", "Shot quality"),
       l("Отделю добивания от бросков с периметра. Вот тогда и отвечу насчёт удачи.", "Separate the rebound chances from the perimeter shots. Then I'll answer the luck question."),
       l("Аналитики клуба уже разбирают броски.", "The analysts start sorting the shot chart.")],
      [l("Требования", "Push back"),
       l("Я не хочу проверять это ещё раз. В следующий раз пусть их вратарь работает столько же.", "I'd rather not find out twice. Next time their goalie needs to work just as hard."),
       l("Трибуны ждут более смелой игры, штаб услышал претензию.", "Fans want a bolder game. The staff hear the criticism.")],
    ],
  },
  risk: {
    question:l("План звучит смело. Что скажете молодому игроку, если его риск обернётся голом в ваши ворота?", "That's a bold approach. What do you tell a young player if his gamble ends up in your net?"),
    answers:[
      [l("Поддержка", "Back him"),
       l("Если он видел партнёра и пас не прошёл, я дам ему следующую смену. Сам просил так играть.", "If he saw his man and the pass got picked off, I'll give him the next shift. I asked him to make that play."),
       l("Молодым легче решиться на сложный пас.", "The younger players feel freer to try a difficult pass.")],
      [l("Разобрать", "Review"),
       l("Сначала спрошу, видел ли он страховку. От ответа зависит, что скажу дальше.", "First I'll ask if he saw his cover. What I say next depends on his answer."),
       l("Тренеры хотят услышать объяснение игрока.", "The coaches want to hear how he read it.")],
      [l("Конкуренция", "Competition"),
       l("В концовке любое решение стоит дорого. Если снова рискнёт вслепую, выйдет другой.", "Every read costs you something late in a game. Gamble blind twice and somebody else goes out."),
       l("Трибуны одобряют требовательность, молодые стали осторожнее.", "The crowd likes the standards. The kids get a little cautious.")],
    ],
  },
  trust: {
    question:l("Вы защищаете игроков здесь, перед камерами. В раздевалке они услышат то же самое?", "You're standing up for the players here. Are they getting the same message behind closed doors?"),
    answers:[
      [l("Один разговор", "Same message"),
       l("Ребята знают, что я не приберегаю резкие слова для камер. Сначала всё говорю им.", "They know I don't save my best shots for the cameras. They hear it from me first."),
       l("Капитану нравится, что команда узнаёт всё первой.", "The captain likes that the team hears it first.")],
      [l("Разбор", "Film"),
       l("Здесь я отвечаю за всех. Внутри у каждого будет свой эпизод на видео.", "I answer for everyone out here. Inside, everyone gets a clip of their own."),
       l("Штабу близок индивидуальный подход.", "The staff appreciate the individual attention.")],
      [l("Характер", "Leadership"),
       l("Надеюсь, мне даже не придётся говорить. Хочу услышать голос капитана раньше своего.", "I hope I won't have to speak. I want to hear the captain's voice before mine."),
       l("Болельщики ждут реакции лидеров, на капитана растёт давление.", "Fans look to the leaders. The pressure shifts to the captain.")],
    ],
  },
  narrow: {
    question:l("Одна шайба разницы. Что важнее в такой концовке — выиграть точку или сохранить свежими лидеров?", "One goal in it. What's worth more late on, a clean draw or fresh legs for your best players?"),
    answers:[
      [l("Энергия", "Fresh legs"),
       l("Свежая пятёрка. Даже если проиграет точку, останутся силы вернуть шайбу.", "Give me a fresh five. Lose the draw and they've still got the legs to win it back."),
       l("У всей скамейки появился шанс сыграть в концовке.", "The whole bench feels in contention for a late shift.")],
      [l("По зоне", "Zone"),
       l("В нашей зоне выберу центр под вбрасывание. В чужой мне важнее, кто пойдёт на подбор.", "In our end I want my faceoff guy. In theirs I care more about who wins the loose puck."),
       l("Штаб согласен выбирать звено под место вбрасывания.", "The staff like matching the line to the zone.")],
      [l("Лидеры", "Best on best"),
       l("Решать должны лучшие. И да, если они устанут, вопрос будет ко мне.", "Get the best guys out there. If they're out of gas, that's on me."),
       l("Фанаты согласны, а четвёртое звено ждёт своего шанса.", "Fans agree. The fourth line still wants its chance.")],
    ],
  },
  matchup: {
    question:l("Последнее уточнение. Если соперник уведёт лидеров от вашей сдерживающей тройки, будете гоняться за этим сочетанием?", "One more. If they get their stars away from your checking line, do you chase the matchup?"),
    answers:[
      [l("Глубина", "Depth"),
       l("Нет. Готовлю к этим сменам больше одной тройки. Остальные тоже заслужили доверие.", "No. We prepare more than one line for those shifts. The other guys have earned some trust too."),
       l("Запасным нравится шанс сыграть против сильнейших.", "The depth players like a chance against the best.")],
      [l("Смена", "Wait"),
       l("Дождусь вбрасывания. В погоне за нужным сочетанием легко получить лишнего на льду.", "I'll wait for a draw. Chasing a matchup is a good way to get caught with six guys on."),
       l("Штаб поддерживает осторожность при сменах.", "The staff approve of playing it safe on changes.")],
      [l("Своя игра", "Set the pace"),
       l("Пусть лучше они думают, кто будет сдерживать нашу первую тройку.", "I'd rather have them wondering who's going to stop our top line."),
       l("У болельщиков растут ожидания от лидеров.", "Expectations rise for the top line.")],
    ],
  },
  review: {
    question:l("Если бы сейчас можно было вернуть одну смену, какую бы вы хотели сыграть заново?", "If you could have one shift back right now, which one would you replay?"),
    answers:[
      [l("Вся команда", "The bench"),
       l("Первую после гола. В этот момент ребятам особенно важно почувствовать, что на лавке спокойно.", "The one after a goal. That's when the guys need to look over and see a calm bench."),
       l("Игроки рады, что вы видите настроение всей скамейки.", "The room appreciates the attention to the whole bench.")],
      [l("Начало", "The opening"),
       l("Первую. Сразу видно, что из разбора соперника мы сумели перенести на лёд.", "The first one. It tells you right away how much of the scouting meeting made it onto the ice."),
       l("Штаб возвращается к началу записи.", "The staff go back to the opening tape.")],
      [l("Концовка", "Finish strong"),
       l("Последнюю в первом периоде. Люблю, когда в раздевалку уходят, заставив соперника отбиваться.", "The last one of the first period. I like sending them to their room after a shift spent defending."),
       l("Болельщики ждут давления до самой сирены.", "The crowd wants pressure right to the horn.")],
    ],
  },
} satisfies Record<string,Story>;

type Subject=keyof typeof stories;
type Outcome=[PressTone,number,number,number];
const effects:Outcome[]=[["protective",0,0,1],["balanced",0,1,0],["ambitious",2,0,-1]];

// Keep the opponent question and its stable answer IDs. Rotate a tactical
// variant into the regular interview, independent of the optional last word.
export function askAboutSystem(g:Game,c:PressConference,opponent:string,system:string){
  if(c.type!=="pre-match"||(g.language&&!["ru","en"].includes(g.language)))return;
  const opener=c.questions.find(q=>q.topic==="opponent");
  if(!opener||hashText(c.date+"-"+g.user)%3===0)return;
  const story=stories[system==="1-3-1"?"trap":system==="2-1-2"?"pressure":"lanes"];
  opener.text=l(story.question.ru.replace("{opp}",opponent),story.question.en.replace("{opp}",opponent));
  opener.answers=story.answers.map(([style,line,reaction],i)=>{
    const [tone,fan,board,morale]=effects[i];
    return {id:"opponent:"+i,tone,style,line,reaction,fan,board,morale};
  });
}

// A single optional follow-up per interview. Its fixed ID prevents a second
// answer even when an edited roster would give the reporter a different angle.
export function extraQuestion(game:Game,c:PressConference,entries:PressAppearance[]):PressQuestion|undefined{
  const id=c.type+":follow-up";
  if(game.language&&!["ru","en"].includes(game.language))return;
  if(!entries.length||entries.some(e=>!e.questionId||e.skipped||e.questionId===id))return;
  if(!c.questions.every(q=>entries.some(e=>e.questionId===q.id)))return;
  const last=entries[0],player=entries.find(e=>e.playerName&&e.playerMoraleDelta);
  const target=entries.find(e=>e.pledge)?.pledge?.target;
  const m=game.last;
  const options:[Subject,PressAppearance][]=[];
  if(player)options.push([(player.playerMoraleDelta??0)<0?"criticism":"praise",player]);
  if(c.type==="pre-match"&&target)options.push([target,entries.find(e=>e.pledge)!]);
  if(c.type==="post-match"&&m&&[m.home,m.away].includes(game.user)&&m.date===c.date){
    const a=game.user===m.home?0:1,b=1-a;
    if(m.so||m.ot)options.push([m.so?"shootout":"ot",last]);
    if(m.goals[a]===0)options.push(["blank",last]);
    if(m.goals[b]===0)options.push(["shutout",last]);
    if(m.pp[b]>0)options.push(["kill",last]);
    if(!m.pp[a]&&m.ppo[a]>0)options.push(["waste",last]);
    if(m.shots[a]<m.shots[b]&&m.goals[a]>m.goals[b])options.push(["outshot",last]);
    if(Math.abs(m.goals[a]-m.goals[b])===1)options.push(["narrow",last]);
  }
  if(last.tone!=="balanced")options.push([last.tone==="protective"?"trust":"risk",last]);
  options.push([c.type==="pre-match"?"matchup":"review",last]);
  const recent=(game.pressHistory??[]).filter(e=>e.club===game.user&&e.date<c.date&&e.questionId===id).slice(0,4);
  const pool=options.filter(([key])=>!recent.some(e=>e.answerId?.startsWith(key+":")));
  const choices=pool.length?pool:options;
  const [key,source]=choices[hashText([game.user,c.date,c.type,last.answerId].join("/"))%choices.length];
  // Repeating a canned answer to every optional question stops buying
  // confidence. A negative reaction in the room still counts.
  const repeated=(tone:PressTone)=>recent.slice(0,2).some(e=>e.tone===tone);
  const story=stories[key],name=source.playerName??"";
  const journalist=c.questions.find(q=>q.id===source.questionId)?.journalist??c.questions[0].journalist;
  return {id,topic:"follow-up",journalist,
    text:l(story.question.ru.replace("{name}",name),story.question.en.replace("{name}",name)),
    answers:story.answers.map(([style,line,reaction],i)=>{
      const [tone,fan,board,morale]=effects[i];
      const tired=repeated(tone);
      return {id:key+":"+tone,tone,style,line,reaction:tired
        ? l("Репортёр узнаёт знакомый ответ и закрывает блокнот.","The reporter has heard that line before and closes the notebook.")
        :reaction,fan:tired?0:fan,board:tired?0:board,morale:tired?Math.min(0,morale):morale};
    })
  };
}
