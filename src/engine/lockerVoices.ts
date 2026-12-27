import type { ConversationTopic, ConversationTone, ConversationState, FollowUpOption } from "./conversations";
import type { ConversationCtx, ConversationMood, FollowUpKind } from "./conversationLines";
import type { Game, Player } from "./types";
import { hashText, joinL, type L } from "./dialogueText";

const l=(ru:string,en:string):L=>({ru,en});
const scene=(opening:L,probe:L,detail:L,plan:L,answer:L)=>({opening,probe,detail,plan,answer});
const scenes={
  topWing: scene(
    l("Пусть центр подкатится ближе, когда меня прижмут к борту. Я отдам в касание и сразу откроюсь за спиной защитника.", "Get our centre a little closer when I'm pinned on the wall. I'll bump it to him and slip in behind their D."),
    l("А если их защитник пойдёт за тобой?", "What if their D follows you down?"),
    l("Вот и отлично. Тогда у нас весь верх зоны свободен. Только надо, чтобы дальний крайний это прочитал.", "Good. That opens up the whole top of the zone. Our weak-side winger has to read it too, though."),
    l("Разбери с партнёрами оба варианта перед раскаткой.", "Walk the line through both reads before warmup."),
    l("Я покажу на доске. Так быстрее, чем кричать через всю площадку.", "I'll draw it up. Beats yelling across the rink."),
  ),
  topInside: scene(
    l("Можно я буду чаще уходить на дальнюю? Когда все трое тянемся к шайбе, поперечный пас просто некому принять.", "Can I sneak down to the back post more? When all three of us chase the puck, there's nobody left for the pass across."),
    l("Когда именно сорвёшься с места?", "When do you make your cut?"),
    l("Как только защитник повернёт голову к шайбе. На секунду он меня потеряет.", "The second their D turns his head to find the puck. He'll lose me for a beat."),
    l("Тогда заходи за спину защитнику. Пусть партнёры ищут твой крюк у дальней штанги.", "Slip behind their D on his blind side. Let the guys know to look for your stick at the far post."),
    l("Понял. Крюк на лёд, пусть целятся в него.", "Got it. I'll give them a target on the ice."),
  ),
  topD: scene(
    l("Хочется пораньше слышать напарника. Под давлением я иногда уже разворачиваюсь, а он только кричит, что свободен.", "I'd like an earlier call from my partner. Sometimes I'm already turning before he tells me he's open."),
    l("Какой сигнал тебе нужен?", "What call would help?"),
    l("Пусть скажет «обратно» ещё до того, как я подберу шайбу. Тогда не придётся разворачиваться вслепую.", "Call the reverse before I touch it. That way I don't have to turn blind."),
    l("Отработайте это в паре на раскатке, сначала с одного борта, потом с другого.", "Take a few reps together in warmup. Both sides."),
    l("Договорились. И я ему буду подсказывать так же рано.", "Deal. I'll make the same early call for him."),
  ),
  net: scene(
    l("Больше всего мне мешает, когда наш защитник садится прямо передо мной под бросок. Я теряю момент выпуска шайбы.", "The toughest thing is when our own guy drops right in front of me. I can't see the release."),
    l("Что ему делать с нападающим на пятаке?", "Where do you want him taking the forward in front?"),
    l("Пусть забирает крюк и уводит его в сторону. С первым броском я разберусь.", "Tie up his stick and move him to one side. I'll take the first shot."),
    l("Сам командуй на пятаке. Если закрыли обзор, сразу дай знать.", "It's your crease. Call it early when you lose sight of the puck."),
    l("Хорошо. Перед игрой договоримся, в какую сторону расчищать обзор.", "Okay. We'll sort out which way to clear the lane before the game."),
  ),
  protect: scene(
    l("Да, выпусти меня. Только если они снимут вратаря, кто у нас отвечает за дальнюю штангу?", "Yeah, put me out there. If they pull their goalie, who's got the back post?"),
    l("Допустим, они перевели шайбу через центр. Где ты?", "Say they move it through the middle. Where are you?"),
    l("Останусь внутри. За шайбой к борту пусть идёт ближний, иначе нас разрежут вторым пасом.", "I'm staying inside. Nearest guy takes the wall or that second pass cuts us open."),
    l("Тогда твоя задача — закрыть поперечную передачу до сирены.", "Then own that cross-ice lane right to the buzzer."),
    l("Понял. Даже если будут пустые ворота, сначала выведу шайбу из зоны.", "Got it. Even with their net empty, I'll get it out first."),
  ),
  cover: scene(
    l("Успею подстраховать. Только если он полезет глубоко, мне нужен один нападающий над шайбой.", "I can cover for him. If he goes deep, I need a forward staying high."),
    l("А если всё-таки останешься один против двоих?", "And if you're still left two on one?"),
    l("Дам бросить с края. Если дёрнусь к шайбе, оставлю вратарю пустой дальний угол.", "I'll give up the outside shot. If I bite on the puck, the back door's wide open."),
    l("Перед игрой сверь это с вратарём. Он должен знать, что пас на тебе.", "Check with our goalie before the game. He needs to know you've got the pass."),
    l("Сделаю. Нам обоим будет спокойнее.", "Will do. That settles both of us down."),
  ),
  track: scene(
    l("Вернусь. Мне только надо понимать, кого забираю, если нас обрезали на синей.", "I'll get back. I just need to know who I'm picking up if we lose it at the line."),
    l("Кто для тебя самый опасный в этой ситуации?", "Who's the biggest threat on that play?"),
    l("Тот, кто идёт вторым темпом. Все смотрят на шайбу, а он один на точке.", "The late guy. Everyone's watching the puck and he's all alone at the dot."),
    l("Бери его до самых ворот. Скажи защитникам, кого ведёшь.", "Stay with him all the way back. Let the D know who you've picked up."),
    l("Хорошо. Тогда защитник сможет встречать повыше.", "Sure. That lets our D stand up earlier."),
  ),
  depth: scene(
    l("Я могу начать смену у своих ворот. Мне важно знать, за что вы оставите меня в составе, даже если я не забью.", "I'll start in our end. I need to know what keeps me in the lineup on a night I don't score."),
    l("Что ты сам считаешь хорошей сменой?", "What does a good shift look like to you?"),
    l("Чтобы следующее звено вышло на вбрасывание у их ворот. За это очков не дают, но я умею так играть.", "Next line starts with a draw in their end. Doesn't earn me a point, but I can do that job."),
    l("Начни с первого подбора. После него ищи короткий пас.", "Win that first loose puck. Then look for the short pass."),
    l("Вот это понятно. С этого и начну.", "Now I know what you're looking for. I'll start there."),
  ),
  blue: scene(
    l("Если у синей вижу свободный лёд, хочу подключаться. Или вы ждёте, что я всегда буду оставаться сзади?", "When I see space at the line I'd like to jump in. Do you want me staying back every time?"),
    l("По чему поймёшь, что можно идти?", "What's your green light?"),
    l("Дальний крайний уже наверху, и я вижу, куда отдам. Без этого разворачиваюсь домой.", "Far winger's high and I know where my next pass is going. Otherwise I turn back."),
    l("Сначала найди страховку глазами. Потом подключайся.", "Find your cover first. Then go."),
    l("Принято. И напарнику крикну, что пошёл.", "Got it. I'll give my partner a shout when I go."),
  ),
  backup: scene(
    l("Когда я второй номер, могу хотя бы просматривать с ребятами их большинство? Мне важно оставаться в игре.", "When I'm backing up, can I still sit in on the power-play scout? I want to stay involved."),
    l("Что ты сможешь подсказать со скамейки?", "What can you pick up from the bench?"),
    l("Откуда идёт бросок в касание. Из ворот порой не видно, как игрок открывается у нас за спиной.", "Who's setting up for the one-timer. From the crease you can't always see the guy sneaking in behind us."),
    l("На первом перерыве передай вратарю одну подсказку, которую он сможет использовать.", "Give our goalie one useful read at the first intermission."),
    l("Договорились. Одну, чтобы не перегрузить его.", "Deal. Just one. He's got enough on his mind."),
  ),
  puck: scene(
    l("Я слишком долго держу шайбу на крюке. Вижу угол, а пока перекладываю под удобную руку, там уже щиток.", "I'm hanging on to it too long. I see a corner, stickhandle once and there's a pad in it."),
    l("А если пас придёт в ноги?", "What if the pass comes into your skates?"),
    l("Тогда подработаю коньком. Но если попали в крюк, надо сразу бросать.", "Then I'll kick it up. Anything on my tape, I've got to hit first time."),
    l("На тренировке попроси передачи с обеих сторон. Один приём, один бросок.", "Get feeds from both sides at practice. One touch, then shoot."),
    l("Хорошо. И попрошу вратаря сказать, когда он успевает сесть.", "Okay. I'll ask the goalie when he has time to get set."),
  ),
  formD: scene(
    l("Под прессингом начинаю искать идеальный первый пас. Пока выбираю, оба выхода уже закрыты.", "Under pressure I keep looking for the perfect outlet. By the time I pick one, both are gone."),
    l("Что видишь, прежде чем подберёшь шайбу?", "What do you see before you get to the puck?"),
    l("Вот в том и дело. Последние пару метров смотрю вниз. Надо успеть оглянуться через плечо.", "That's the thing. My head's down those last few strides. I need that shoulder check."),
    l("На каждом подборе сначала посмотри, откуда идёт давление.", "Check where the pressure's coming from on every retrieval."),
    l("Сделаю. Тогда хотя бы первый вариант у меня уже будет в голове.", "I can do that. I'll have my first option picked out."),
  ),
  rebound: scene(
    l("Первый бросок вижу нормально. А вот отскок иногда оставляю прямо перед собой.", "I see the first shot fine. It's the rebound I sometimes leave right out front."),
    l("Какой бросок сложнее всего отвести в угол?", "Which shot gives you trouble getting it to the corner?"),
    l("Низом под дальний щиток. Если сажусь слишком рано, уже не могу довернуть ногу.", "Low to the far pad. If I drop early I can't get my leg around it."),
    l("Попроси на тренировке бить туда сериями. Доигрывай каждый отскок.", "Get a few sets of those at practice. Play out every rebound."),
    l("Да, и пусть кто-нибудь идёт на добивание. Так сразу пойму, получилось ли.", "Yeah, send someone in for the rebound too. That'll tell me quick if it's working."),
  ),
  minutes: scene(
    l("Больше всего задевает, когда после долгой паузы надо сразу попасть в темп. Первые десять секунд уходят на то, чтобы найти игру.", "The hardest part is coming out cold after a long wait. Takes me ten seconds just to find the pace."),
    l("Что тебе поможет включиться с первого шага?", "How do we get you into it on that first stride?"),
    l("Если заранее скажете, с кем следующая смена, я уже на лавке пойму, какой у нас план.", "Tell me who's up with me a little earlier. I can sort out the shift on the bench."),
    l("Перед выходом договорись с партнёрами, кто идёт первым в давление.", "Before you go over the boards, sort out who's first in on the forecheck."),
    l("Да, тогда не будем вдвоём бежать за одним защитником.", "Right. That saves two of us chasing the same guy."),
  ),
  fatigue: scene(
    l("Тяжелее всего после длинной смены в своей зоне. Ноги ещё горят, а уже надо выходить на большинство.", "It's those long shifts in our end. My legs are still burning when it's time for the power play."),
    l("Как поймёшь, что пора меняться?", "How do you know it's time to come off?"),
    l("Как только начинаю тянуться к шайбе клюшкой вместо двух шагов. Мне самому это заметно.", "When I reach for a puck I could get to in two strides. I can feel it."),
    l("Тогда при первой безопасной возможности меняйся. Даже если шайба у нас.", "Take the first safe change when you feel that. Even if we've got possession."),
    l("Договорились. Лучше короткая смена, чем потом не успеть назад.", "Fair enough. I'd rather have a short shift than get caught on the way back."),
  ),
  work: scene(
    l("Если можно выбрать одну вещь, я бы поработал над первым шагом. Особенно из полной остановки.", "If I can pick one thing, it's my first step. Especially from a dead stop."),
    l("Где это больше всего мешает?", "Where does that cost you most?"),
    l("Когда шайба выскакивает из борьбы. Вижу её первым, а стартую уже вторым.", "When the puck squirts out of a battle. I spot it first and get there second."),
    l("Начинай упражнение спиной к шайбе. Разворот, два шага и подбор.", "Start with your back to the puck. Turn, two strides, pick it up."),
    l("Хорошо. Попрошу кого-нибудь стартовать рядом, чтобы была гонка.", "Good. I'll get someone beside me so it's a race."),
  ),
  veteran: scene(
    l("Сейчас я больше выиграю от работы над чтением игры. Если угадаю пас раньше, не придётся догонять.", "I'd get more out of reading the play now. Pick up the pass early and I won't have to chase."),
    l("На что смотришь перед передачей?", "What tips you off before the pass?"),
    l("На нижнюю руку. Иногда он уже развернул кисть, а сам ещё смотрит в другую сторону.", "Bottom hand. Sometimes the wrist has turned over while he's still looking the other way."),
    l("Покажи это молодым на разборе. Возьми один эпизод и останови до паса.", "Show the kids in video. Pick one clip and freeze it just before the pass."),
    l("Мне нравится. Пусть сами угадают, куда пойдёт шайба.", "I like that. Let them guess where it's going."),
  ),
  feet: scene(
    l("Хочу быстрее вставать после первого сейва. На второй бросок я пока больше ползу, чем двигаюсь на ребре.", "I want to recover quicker after the first save. On the second shot I'm crawling more than pushing off an edge."),
    l("Что мешает оттолкнуться?", "What's stopping you getting that push?"),
    l("Тянусь за шайбой всем корпусом. Потом надо сначала вернуть вес на колено.", "I'm reaching with my whole body. Then I've got to get my weight back over my knee."),
    l("Сделай серию с переводом от штанги к штанге. Сначала голова, потом толчок.", "Work post to post on the next set. Eyes first, then the push."),
    l("Попрошу заснять сбоку. Хочу увидеть, куда уходит вес.", "I'll ask for a side angle. I want to see where my weight goes."),
  ),
  expiry: scene(
    l("Я могу ждать решения. Хуже всего каждый вечер отвечать дома, знаем ли мы уже, где будем жить в следующем году.", "I can wait on a decision. It's going home every night and being asked where we'll be living next year that's hard."),
    l("Что важнее обсудить с агентом в первую очередь?", "What do you want to settle with your agent first?"),
    l("Срок. Сумму можно обсуждать, но ещё один год с чемоданами у двери мне не нужен.", "Term. We can talk money, but I don't want another year with our bags by the door."),
    l("Попроси агента отдельно обозначить срок. Сегодня цифр обещать не буду.", "Have your agent spell out the term you need. I can't give you a number today."),
    l("Ладно. Главное, что вы поняли, почему для меня это важно.", "Okay. At least you know why it matters to me."),
  ),
  deal: scene(
    l("Мне важно, чтобы мы с агентом слышали одно и то же. Иначе я весь день гадаю, кому верить.", "I need to hear the same thing my agent hears. Otherwise I'm guessing who to believe all day."),
    l("В чём хочешь ясности уже сейчас?", "What do you need cleared up today?"),
    l("Какие вещи в моей игре клуб ценит. Я могу брать тяжёлые смены, только в ведомости очков этого не видно.", "What the club values in my game. I can take tough shifts. You won't see that in my points total."),
    l("Принеси на разбор две такие смены. Обсудим, за что ты хочешь получать больше.", "Bring two of those shifts to video. Show me what you want us to value."),
    l("Вот теперь есть о чём говорить. Подберу эпизоды.", "Now we've got something to talk about. I'll pick out the clips."),
  ),
  quiet: scene(
    l("Если честно, иногда после ошибки я уже на лавке мысленно переигрываю весь эпизод. А тут опять моя смена.", "Honestly, sometimes I'm still replaying a mistake on the bench when I hear my line called again."),
    l("Что в этот момент лучше сказать тебе на лавке?", "What do you need to hear from me on the bench?"),
    l("Одну вещь, которую сделать иначе. Остальное можно спокойно разобрать завтра.", "One thing I can do differently. The rest can wait until tomorrow."),
    l("Тогда перед выходом назови себе первое простое действие и сосредоточься на нём.", "Pick one simple play before you go back out. Start there."),
    l("Да. Хотя бы отдать первый точный пас. Дальше ноги сами поедут.", "Yeah. Even just making that first pass. The legs will take over from there."),
  ),
  room: scene(
    l("Хочу, чтобы ребята могли мне сказать в лицо, если я где-то не доработал. В тишине после игры сам себе придумаешь лишнего.", "I'd rather the guys tell me straight when I miss something. Give me a quiet room after a game and I'll fill in the blanks myself."),
    l("С кем тебе легче начать такой разговор?", "Who could you start that conversation with?"),
    l("С тем, с кем был на льду. Он хотя бы видел то же самое, что и я.", "Someone who was out there with me. At least we saw the same play."),
    l("Тогда спроси его первым, что он видел. Дай ему договорить.", "Ask him what he saw first. Hear him out."),
    l("Ладно. Начну с вопроса. А то я обычно сразу объясняюсь.", "Okay. I'll ask first. I usually go straight into defending myself."),
  ),
  hurt: scene(
    l("В быту уже хочется делать всё как раньше. А потом вспоминаю, как быстро на льду надо реагировать, и становится не по себе.", "At home I want to do everything like usual. Then I think how fast I have to react out there and it gets in my head."),
    l("Какой момент возвращения тревожит сильнее всего?", "What part of coming back worries you most?"),
    l("Первый раз, когда не успею подготовиться к контакту. На тренировке всегда знаешь, откуда его ждать.", "The first time I can't brace for contact. In a drill you know where it's coming from."),
    l("Обсуди это с врачом до возвращения. Никаких сроков от меня сегодня.", "Talk that through with the medical staff before you come back. I'm not setting a date today."),
    l("Спасибо. Так будет проще честно сказать, если ещё не готов.", "Thanks. Makes it easier to say if I'm not ready."),
  ),
  healthy: scene(
    l("Меня больше волнует, как отличить обычную усталость от момента, когда надо сказать штабу, что что-то не так.", "What worries me is knowing when it's just tired legs and when I need to tell the staff something's off."),
    l("Что обычно заставляет тебя промолчать?", "What makes you keep it to yourself?"),
    l("Не хочу потерять место из-за одной жалобы. Особенно если другие тоже устали.", "I don't want to lose my spot over one complaint. Especially when everyone else is tired too."),
    l("Если что-то беспокоит, сразу иди к врачу. С составом разберёмся отдельно.", "Go straight to the trainer if anything's bothering you. We'll deal with the lineup separately."),
    l("Хорошо. Не буду ждать, пока это заметят со скамейки.", "All right. I won't wait for somebody on the bench to notice."),
  ),
  young: scene(
    l("Я хочу здесь закрепиться. Только не понимаю, сколько у меня права на ошибку, когда пробую что-то новое.", "I want to stick here. I just don't know how much room I've got to make a mistake trying something new."),
    l("Какой момент ты сейчас играешь слишком осторожно?", "Where are you playing it too safe?"),
    l("Вижу свободное место и всё равно жду, пока кто-то другой примет решение.", "I see space and I still wait for somebody else to make the decision."),
    l("На тренировке покажи такой эпизод. Посмотрим вместе, какой риск оправдан.", "Show me one of those reads at practice. We'll work out which risks are worth it."),
    l("Хорошо. Хочу понять границу сейчас, пока есть время учиться.", "Good. I'd like to find that line while I've got time to learn."),
  ),
  future: scene(
    l("В какой-то момент хочется знать, оставят ли тебе место, даже когда у ребят помоложе всё начнёт получаться.", "At some point you want to know if there's still a place for you when the younger guys start putting it together."),
    l("Какую часть своей работы ты готов им передать?", "What part of your job could you pass on?"),
    l("Могу показать, как готовлюсь к сопернику. А вот своё место на льду пусть пока попробуют забрать.", "I'll show them how I prepare for an opponent. They can still try to take my spot the hard way."),
    l("Возьми одного из молодых на следующий разбор. Пусть первым скажет, что увидел.", "Bring a young guy to the next video session. Let him tell you what he sees first."),
    l("По рукам. Может, сам что-нибудь подмечу.", "Deal. Might learn something myself."),
  ),
  plans: scene(
    l("Мне нравится здесь играть. Но если вы видите для меня другую роль, я хочу услышать это от вас первым.", "I like playing here. If you see a different role for me, I want to hear it from you first."),
    l("С какой переменой было бы труднее всего смириться?", "Which change would be hardest to live with?"),
    l("Если перестанут выпускать в близких матчах. Ради этих смен я и тренируюсь.", "Sitting out the tight ones. Those are the shifts I train for."),
    l("Тогда на разборе начни с эпизодов при равном счёте. Покажи, что видишь в концовке.", "Start with tied games when we watch film. Show me what you're reading late."),
    l("Согласен. Мне важно, что я могу на это повлиять.", "Fair enough. I like knowing I've got a say in it."),
  ),
  stopper: scene(
    l("Хочу заранее понимать ритм стартов. Сложно готовиться к матчу, если до вечера не знаешь, кто в воротах.", "I'd like a sense of the rotation. It's hard to prepare when you don't know until the evening who's in."),
    l("Что меняется в твоей подготовке?", "What changes in your routine?"),
    l("Когда играю, мне нужно немного тишины после утренней раскатки. Когда второй, могу остаться с ребятами на броски.", "When I start I need a little quiet after morning skate. When I'm backing up I can stay for extra shots."),
    l("Договорись с тренером вратарей о двух вариантах разминки.", "Set up two warmup routines with the goalie coach."),
    l("Сделаем. Тогда хотя бы утро будет понятным.", "We can do that. Takes the guesswork out of my morning."),
  ),
  finish: scene(
    l("Когда игра идёт, хочется взвалить на себя всё звено. Иногда беру на себя бросок, хотя есть передача на пустой угол.", "When things are going well I try to carry the whole line. Sometimes I shoot with a teammate wide open back door."),
    l("За чем будешь следить перед броском?", "What's your read before you release it?"),
    l("За вратарём. Если уже выкатился на меня, партнёру останется только подставить крюк.", "Their goalie. If he's out challenging me, my teammate just has to put his stick down."),
    l("Тогда покажи бросок и дождись его первого движения.", "Sell the shot and wait for his first move."),
    l("Попробую. Главное, самому не передержать.", "I'll try it. Just can't hang on too long."),
  ),
};
export type LockerScene=keyof typeof scenes;

// Special cases (existing promises, the last match, specific press remarks) take precedence.
export function lockerScene(game:Game,p:Player,ctx:ConversationCtx,topic:ConversationTopic,tone:ConversationTone,seed:string):LockerScene|undefined {
  if(game.language && !["ru","en"].includes(game.language))return;
  const recent=p.conversationHistory?.find(h=>h.topic===topic);
  const choice=(...keys:LockerScene[])=>{
    const fresh=keys.filter(k=>k!==recent?.lockerScene);
    if(!fresh.length)return;
    return fresh[hashText(seed)%fresh.length];
  };
  switch(topic){
    case "role":
      if(ctx.topUnit){
        if(tone==="direct")return choice(ctx.goalie?"stopper":ctx.defense?"cover":"track");
        if(tone==="challenge")return choice(ctx.goalie?"net":"protect");
        if(tone==="demanding")return choice(ctx.goalie?"net":ctx.defense?"formD":"track");
        if(tone==="promise")return;
        if(ctx.goalie)return choice("net");
        return ctx.defense?choice("topD","cover"):choice("topWing","topInside");
      }
      return choice(ctx.goalie?"backup":ctx.defense?"blue":"depth");
    case "form":
      if(hashText(seed)%3===0)return;
      return ctx.goalie?choice("rebound","net"):ctx.defense?choice("formD","topD","cover"):choice("puck","topInside","track",...(ctx.star?["finish" as const]:[]));
    case "development":
      return ctx.heavyUsage?choice("fatigue"):ctx.goalie?choice("feet","rebound"):ctx.veteran?choice("veteran","work"):choice("work",ctx.defense?"formD":"puck");
    case "ice-time":
      if(ctx.heavyUsage)return choice("fatigue");
      if(tone==="challenge")return;
      return choice(ctx.goalie?"stopper":"minutes");
    case "morale":return choice("quiet","room");
    case "injury":return choice(ctx.injured?"hurt":"healthy");
    case "future":return choice(ctx.young?"young":ctx.veteran?"future":"plans");
    case "contract":return ctx.expiring?choice("expiry","deal"):choice("deal");
  }
}

export function lockerOpening(id:LockerScene,p:Player,topic:ConversationTopic,mood:ConversationMood,seed:string){
  const previous=p.conversationHistory?.find(h=>h.topic===topic);
  const intro=previous?.outcome==="negative"
    ? l("В прошлый раз мы так и не поняли друг друга. Попробую объяснить.","We talked past each other last time. Let me try again.")
    : previous?.lockerScene&&previous.outcome==="positive"
    ? l("После нашего разговора я ещё кое о чём подумал.","I've been thinking about something else since we talked.")
    : mood==="negative"
    ? [l("Ладно, скажу как есть.","All right, I'll be blunt."),l("Можно я тоже выскажусь?","Can I get a word in here?")][hashText(seed)%2]
    : undefined;
  return joinL(intro,scenes[id].opening);
}

// Reuse the game's normal choice costs, closing rules and log. No simulation
// or relationship state is changed while previewing a response.
export function lockerBeat(state:ConversationState,kind:FollowUpKind){
  if(!state.lockerScene)return;
  const s=scenes[state.lockerScene];
  const initial=state.exchanges===1;
  if(initial && kind===(state.mood==="positive"?"raise-bar":"listen"))
    return {line:s.probe,reply:s.detail,label:l("Уточнить","Ask a follow-up"),hint:l("Дать игроку объяснить, что он имеет в виду.","Let him talk you through it.")};
  if((initial||state.exchanges===2&&["raise-bar","listen"].includes(state.used[0])) &&
     kind===(state.mood==="negative"?(initial?"reassure":"compromise"):state.mood==="neutral"?"compromise":"target"))
    return {line:s.plan,reply:s.answer,label:l("Договориться о следующем шаге","Agree on a next step"),hint:l("Обсудить конкретное действие с игроком.","Give him something specific to work on.")};
}
export function situationalOption(state:ConversationState,option:FollowUpOption):FollowUpOption{
  const beat=lockerBeat(state,option.kind);
  return beat?{...option,label:beat.label,hint:beat.hint,line:beat.line}:option;
}
