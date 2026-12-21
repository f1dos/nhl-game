import type {Game,PressAppearance,Result} from "./types";
import type {PressAnswer, PressJournalist, PressQuestion} from "./press";
import type {L} from "./dialogueText";

export type MediaTarget="volume"|"contain"|"power";
export interface MediaPledge{
  club:string;
  opponent:string;
  target:MediaTarget;
  actual?:number;
  status?:"met"|"missed"|"void";
  fanDelta?:number;
  boardDelta?:number;
}

export const publicTargets:Record<MediaTarget,{threshold:number;label:L}>={
  volume:{threshold:34,label:{ru:"34+ броска в створ",en:"34+ shots on goal"}},
  contain:{threshold:29,label:{ru:"Не больше 29 бросков в створ по нашим воротам",en:"29 shots against or fewer"}},
  power:{threshold:1,label:{ru:"Гол в большинстве",en:"Power-play goal"}}
};

export function mediaPledgeFor(g:Game,date:string,opponent:string){
  return g.pressHistory?.find(p=>p.date===date && p.type==="pre-match" &&
    p.pledge?.club===g.user && p.pledge.opponent===opponent);
}

/** Settle on the actual game, even when the user skips all interviews.
 * Do not reward a cancelled opportunity or charge a second club. */
export function settleMediaPledge(g:Game,r:Result){
  if(!r.date || (r.home!==g.user && r.away!==g.user))return;
  const us=r.home===g.user?0:1;
  const p=mediaPledgeFor(g,r.date,us?r.home:r.away)?.pledge;
  if(!p||p.status)return;
  p.actual=p.target==="volume"?r.shots[us]:p.target==="contain"?r.shots[1-us]:r.pp[us];
  const target=publicTargets[p.target].threshold;
  if(p.target==="power" && !r.ppo[us] && !p.actual){
    p.status="void";
    return;
  }
  const met=p.target==="contain"?p.actual<=target:p.actual>=target;
  p.status=met?"met":"missed";
  const fans=g.fans?.[g.user],board=g.managerEmployment;
  const adjust=(n:number,v:number)=>Math.max(0,Math.min(100,n+v))-n;
  if(fans){
    p.fanDelta=adjust(fans.happiness,met?2:-2);
    fans.happiness+=p.fanDelta;
    fans.lastChange=g.language==="ru"?"Слова перед матчем":"Pre-game pledge";
  }
  if(board){
    p.boardDelta=adjust(board.confidence,met?1:-1);
    board.confidence+=p.boardDelta;
  }
}

function reply(id:string,tone:PressAnswer["tone"],style:L,line:L,reaction:L,fan=0,board=0,morale=0):PressAnswer{
  return {id,tone,style,line,reaction,fan,board,morale};
}
export function promiseQuestion(journalist:PressJournalist,opponent:string,forecheck:string,
    g?:Game,date?:string):PressQuestion{
  const wager={ru:"После матча фанаты и руководство сверят ваши слова с результатом.",en:"Fans and the board will check the numbers after the game."};
  const last=g?.clubMatchHistory?.slice(-16).reverse().find(m=>m.date<(date??"") && (m.home===g.user || m.away===g.user) &&
    m.date>=(g.calendar?.seasonStart??"") && m.kind!=="preseason");
  const side=last?.home===g?.user?0:1;
  const attempts=last?.entryReport?.[side];
  const shots=last?.shots?.[1-side];
  const held=last?.ppo?.[side];
  const answers:L[]=[{
    ru:`У ${opponent} форчек ${forecheck}. По какой цифре в протоколе вы поймёте, что ваш план сработал?`,
    en:`${opponent} use a ${forecheck} forecheck. What number on the scoresheet would tell you your plan worked?`
  }];
  if(attempts?.dumps)answers.push({
    ru:`В прошлый раз после вбросов вы выиграли ${attempts.recovered} из ${attempts.dumps} подборов. Что будете требовать сегодня против ${opponent}?`,
    en:`Last time you recovered ${attempts.recovered} of ${attempts.dumps} dump-ins. What are you asking for against ${opponent}?`
  });
  if(shots && shots>=30)answers.push({
    ru:`В прошлой игре по вашим воротам нанесли ${shots} бросков в створ. За каким показателем будете следить сегодня?`,
    en:`You gave up ${shots} shots on goal last game. What number will you be watching tonight?`
  });
  if(held && !last?.pp?.[side])answers.push({
    ru:`В прошлом матче большинство не сработало ни разу из ${held}. Что для вас сейчас самое важное?`,
    en:`Your power play went zero for ${held} last game. What's the priority tonight?`
  });
  const index=(g?.clubMatchHistory?.length??0)%answers.length;
  return {id:"pre-match:pledge",topic:"pledge",journalist,text:answers[index],answers:[
    {...reply("volume","ambitious",publicTargets.volume.label,
      {ru:"Будем быстро выводить шайбу и нагружать вратаря. Хочу хотя бы 34 броска в створ.",en:"We’ll move the puck up quickly and make their goalie work. I want at least 34 on net."},wager),target:"volume"},
    {...reply("contain","balanced",publicTargets.contain.label,
      {ru:"Встретим их раньше. Если по нашим воротам нанесут меньше тридцати бросков в створ, я буду доволен.",en:"We’ll close on them early. Keep them under thirty shots on goal and I’ll be happy."},wager),target:"contain"},
    {...reply("power","ambitious",publicTargets.power.label,
      {ru:"Дайте нам большинство, и мы забьём. На тренировках отрабатывали подбор у ворот.",en:"Give us a power play and we’ll score. We’ve worked on those second chances in tight."},
      {ru:"Если соперник не даст большинства, обещание снимут.",en:"No power play means the pledge is waived."}),target:"power"},
    reply("private","protective",{ru:"Оставить в раздевалке",en:"Keep it private"},
      {ru:"Назову цифру сейчас, и ребята начнут играть на статистику. Лучше спросите меня после сирены.",en:"Give them a number and they’ll chase the stat. Ask me again after the horn."},
      {ru:"Вы сохранили свободу менять план по ходу матча.",en:"You’ve left room to adapt as the game unfolds."})
  ]};
}

export function followUp(entry:PressAppearance,journalist:PressJournalist,won:boolean,game?:Result):PressQuestion{
  const p=entry.pledge!,met=p.status==="met",voided=p.status==="void";
  const line=publicTargets[p.target].label;
  const result=voided?{ru:"Большинства так и не было.",en:"You never got a power play."}:
    {ru:`Итог — ${p.actual}.`,en:`You finished with ${p.actual}.`};
  const angle=voided?{ru:"Как вы меняли игру в равных составах?",en:"How did you adjust at even strength?"}:
    met&& !won ? {ru:"Почему этого не хватило для победы?",en:"Why wasn’t that enough to win?"}:
    !met && won ? {ru:"За счёт чего вы всё-таки выиграли?",en:"What got you the win anyway?"}:
    met ? {ru:"Что сработало лучше всего?",en:"What worked best?"}:
    {ru:"В каком решении вы ошиблись?",en:"Where did you get it wrong?"};
  const us=p.club===game?.home?0:1;
  const rush=game?.entryReport?.[us];
  const against=game?.entryReport?.[1-us];
  const detail=voided?{ru:"Пришлось создавать трафик в равных составах. Для этого мы отправляли нападающего на пятак ещё до передачи на синюю.",en:"We needed traffic at five-on-five. Our forward had to get to the crease before the pass went back to the point."}:
    p.target==="volume" && rush?.controlled?{
      ru:`После входов с контролем мы быстро доводили шайбу до броска в створ в ${rush.carryChances} случаях из ${rush.controlled}. ${met?"Многое решили открывания второго темпа.":"Слишком часто останавливались у борта."}`,
      en:`We put a quick shot on net on ${rush.carryChances} of ${rush.controlled} carry-ins. ${met?"That second wave gave us an option.":"We stalled on the wall too often."}`
    }:
    p.target==="contain" && against?.controlled?{
      ru:`Они вошли с контролем ${against.controlled} раз. Быстрых бросков в створ после этих входов — ${against.carryChances}. ${met?"Помогла подстраховка в центре.":"Нам нужно плотнее встречать на синей."}`,
      en:`They carried it in ${against.controlled} times and got ${against.carryChances} quick shots on net. ${met?"We had good support inside.":"We have to tighten up at the blue line."}`
    }:
    p.target==="power" && met?{ru:"Забили в большинстве. Главное — успеть перевести шайбу до того, как вратарь закроет дальний угол.",en:"We cashed in. The key is getting the puck across before the goalie seals the far side."}:
    p.target==="volume"?{ru:"Нам важны подборы. Бросок без своего игрока на пятаке часто просто отдаёт им шайбу.",en:"It’s the second puck. With nobody at the crease, that first shot often hands it right back."}:
    p.target==="contain"?{ru:"Один защитник выходит на шайбу, второй страхует. Если оба идут в отбор, мы открываем пятак.",en:"One guy challenges, one covers. If both chase it, we open up our crease."}:
    {ru:"Нам нужно быстрее двигать шайбу поперёк зоны и закрывать вратарю обзор.",en:"We need that puck moving across the zone quicker, with someone taking the goalie’s eyes away."};
  return {id:"post-match:accountability",topic:"accountability",journalist,text:{
    ru:`До игры вы сказали «${line.ru.toLowerCase()}». ${result.ru} ${angle.ru}`,
    en:`Before the game you said “${line.en.toLowerCase()}”. ${result.en} ${angle.en}`
  },answers:[
    reply("staff","balanced",{ru:"Разобрать тактику",en:"Talk tactics"},detail,
      {ru:"Руководство оценило конкретный разбор.",en:"The board appreciated the breakdown."},0,1,0),
    reply("players","protective",{ru:"Поддержать игроков",en:"Back the room"},
      won?{ru:"Ребята читали эпизоды на льду и подстраховывали друг друга. Это их победа.",en:"The guys read the play and covered for each other. That win belongs to them."}:
        {ru:"Это я выбирал план. Не собираюсь прятаться за спинами ребят.",en:"I set the game plan. I’m not hanging my guys out to dry."},
      {ru:"Капитан передал ваши слова партнёрам.",en:"The captain took that message back to the room."},0,0,1),
    reply("challenge","ambitious",{ru:"Потребовать большего",en:"Raise the bar"},
      {ru:"Меня интересует, кто завтра выйдет на лёд первым, чтобы всё это отработать.",en:"What I want to see is who gets on the ice first tomorrow to work on it."},
      {ru:"Трибуны одобряют требовательность. В команде рассчитывали на поддержку.",en:"The fans like the challenge. The players expected support."},1,0,-1)
  ]};
}