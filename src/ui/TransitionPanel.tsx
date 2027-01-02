import { clubTitle } from "../engine/worldRules";
import {useId} from "react";
import {transitionOptions,type TransitionPlan} from "../engine/transition";
import type {Team} from "../engine/types";

import TurnoverBoard from "./TurnoverBoard";
type Phase=Exclude<keyof TransitionPlan,"counter"|"backcheck"|"join">;
type Choice=NonNullable<TransitionPlan[Phase]>;
const choices:Record<Choice,[string,string,string,string]>={
  quickUp:["С ходу","Quick up","Крайний открывается вдоль борта, центр ускоряется под первый пас. Риск потери у синей.","Hit the wing in stride with the centre underneath. Watch for a trap at the blue line."],
  hinge:["Через Д–Д","D-to-D hinge","Второй защитник откатывается под обратный пас. Смена фланга стоит времени.","The weak-side D drops behind the puck to switch sides. Gives the forecheck time to reset."],
  middle:["В центр","Middle drive","Второй форвард идёт на дальнюю штангу, третий страхует выше. Возможна контратака.","F2 drives the far post, F3 trails high. A turnover can strand two forwards deep."],
  delay:["Пауза","Delay","Крайний тормозит у борта под второй темп. При плотной опеке можно потерять шайбу.","Pull up on the wall for a late trailer. A tight gap can pin the carrier."],
  pull:["Финт","Deke","Вытащить вратаря на ближнюю штангу, переложить шайбу и завершить. Нужен запас места.","Show the near side and pull across the crease. Needs separation from the backchecker."],
  early:["С ходу","Quick shot","Бросать с ходу, пока вратарь движется. Меньше времени на прицеливание.","Shoot before the goalie sets. Less time to pick a corner."],
  read:["По ситуации","Read the play","Игроки сами выбирают по расположению соперника.","Players react to the space the opponent leaves."],
  close:["Короткий","Short","Центр опускается за первым пасом. Легче выйти из-под давления, но атака развивается медленнее.","The centre swings low. A safer outlet against pressure, at the cost of speed."],
  stretch:["Длинный","Stretch","Дальний крайний уходит к синей. Можно отсечь двух форчекеров, но есть риск перехвата.","Send the far winger high. Beat two forecheckers with one pass or risk a turnover."],
  carry:["С контролем","Carry in","Везём шайбу через свободный коридор. При плотной встрече возможна потеря на синей.","Skate through open lanes. A tight gap can force a turnover at the line."],
  chip:["Вброс","Chip & chase","За красной отправляем шайбу за спины защитникам. Первым на подборе может оказаться соперник.","Chip behind the defence after centre ice. The first player to the corner wins possession."],
  soft:["Под ход","Soft chip","Подкидываем шайбу за первого защитника под ход крайнего. Если партнёр без скорости, ищем другой вариант.","Slip the puck behind the first defender for a moving winger. Look for another option if the winger is flat-footed."],
  step:["Встречать","Step up","Ближний защитник атакует на синей, второй страхует. За спиной остаётся место для вброса.","Close on the carrier while the partner covers. A chip can get behind the first defender."],
  retreat:["Откат","Back off","Защитники сужают коридор к пятаку, уступая синюю линию и дальний бросок.","Protect the inside. Concede the line and more shots from distance."],
};
const labels:Record<Phase,[string,string]>={
  regroup:["Перестроение","Neutral regroup"],rush:["Атака с ходу","Rush support"],finish:["Выход один на один","Breakaway"],
  breakout:["Первый пас","Breakout"],entry:["Вход в зону","Zone entry"],gap:["Встреча атаки","Defensive gap"]
};

function Route({phase,value}:{phase:Phase;value:Choice}){
  const arrow=useId().replaceAll(":","");
  const defend=phase==="gap", exit=phase==="breakout";
  const x=value==="retreat"?64:value==="step"?101:84;
  const target=value==="stretch"?145:value==="close"?68:106;
  const path:Partial<Record<Choice,string>>={
    quickUp:"M96 62 L132 18 M74 29 Q90 41 117 44",hinge:"M96 62 L74 27 L128 17",
    middle:"M96 62 Q140 84 171 74 M122 20 Q137 22 179 41 M72 43 L149 28",
    delay:"M96 62 Q171 95 158 65 L145 43 M122 20 L183 39",
    pull:"M96 62 Q150 71 165 61 C180 67 169 34 194 40",early:"M96 62 L149 59 L195 43"};
  const play=path[value]??(exit?`M34 66 L${target} 27`:defend?`M55 32 Q74 25 ${x} 28`:
    value==="soft"?"M96 62 Q118 22 150 14":value==="chip"?"M96 62 Q140 80 192 75":value==="carry"?"M96 62 C128 61 119 30 157 32":"M96 62 Q120 47 153 53");
  const us=phase==="finish"?[[96,62]]:phase==="regroup"?[[96,62],[74,27],[128,17]]:exit?[[34,66],[target,27],[83,73]]:defend?[[55,32],[44,64],[112,67]]:[[96,62],[122,20],[72,43]];
  const them=phase==="finish"?[[184,49],[77,66]]:exit?[[58,53],[97,36]]:defend?[[128,30],[142,67]]:[[135,50],[165,65]];
  return <svg viewBox="0 0 214 96" width="214" height="96" aria-hidden="true">
    <defs><marker id={arrow} refX="5" refY="3" markerWidth="6" markerHeight="6" orient="auto"><path fill="#eee7ff" d="M0 0L6 3L0 6Z"/></marker></defs>
    <rect x="1" y="1" width="212" height="94" rx="26" fill="#191a23" stroke="#525060"/>
    <path d="M79 2V94M135 2V94" stroke="#4e6389" strokeWidth="2"/>
    <path d="M107 2V94M18 5V91M196 5V91" stroke="#704555"/>
    {[29,185].map(x=><circle key={x} cx={x} cy={48} r="15" stroke="#5b4856" fill="none"/>)}
    <circle cx="107" cy="48" r="13" stroke="#3b455b" fill="none"/>
    <path d={play} fill="none" stroke="#eee7ff" strokeWidth="1.8" strokeDasharray={value==="carry"||defend?undefined:"5 3"} markerEnd={`url(#${arrow})`}/>
    {us.map(([cx,cy],i)=><circle key={i} cx={cx} cy={cy} r="5" fill="#cab9eb" stroke="#f9f6fc"/>)}
    {them.map(([cx,cy],i)=><circle key={i} cx={cx} cy={cy} r="4.3" fill="#d77d75" stroke="#ffd1bc"/>)}
    <circle cx={defend?121:exit?41:102} cy={defend?28:exit?60:56} r="3" stroke="#f0eef3" fill="#101017"/>
  </svg>;
}

function suggestion(rival:Team,ru:boolean):[TransitionPlan,string]{
  const pressure=rival.tactics.forecheck;
  if(pressure==="1-3-1")return [{breakout:"close",entry:"chip"},ru?
    "У соперника три игрока поперёк средней зоны. Выйдите коротким пасом и отправьте шайбу за их спины.":
    "Three skaters are clogging the neutral zone. Keep the first pass short and chip behind them."];
  if(pressure==="2-1-2")return [{breakout:"stretch",entry:"carry"},ru?
    "Двое идут в давление. Ищите дальнего крайнего, чтобы выйти в атаку с численным преимуществом.":
    "Two forecheckers are committed deep. Hit the far winger to create an odd-man rush."];
  return [{breakout:"close",entry:"carry"},ru?
    "Один нападающий идёт в давление. Разыграйте через центра и входите в зону с шайбой.":
    "One forward pressures the puck. Use the low centre to create a controlled entry."];
}

type WindowSeconds=NonNullable<Team["tactics"]["emptyNetSeconds"]>;
export default function TransitionPanel({ru,turnovers,opposing,rival,plan={},onChange,entries,pullWindow=0,onWindow,manualOverride}:{
  ru:boolean;rival?:Team;plan?:TransitionPlan;onChange:(p:TransitionPlan)=>void;
  turnovers?:import("../engine/counterPlay").ChangeStats;
  opposing?:import("../engine/counterPlay").ChangeStats;
  entries?:{controlled:number;dumps:number};
  pullWindow?:WindowSeconds;onWindow:(seconds:WindowSeconds)=>void;manualOverride?:boolean;
}){
  const tip=rival&&suggestion(rival,ru);
  const applied=tip && tip[0].breakout===plan.breakout && tip[0].entry===plan.entry;
  const i=ru?0:1;
  return <section className="transition-panel">
    <div className="tr-heading"><div><small>{ru?"Тактика 5 на 5":"5-on-5 tactics"}</small>
      <h3>{ru?"Переходы и игра без шайбы":"Transition game"}</h3></div>
      {entries&&<div className="tr-count">{ru?"С контролем":"Carry-ins"} <b>{entries.controlled}</b> {ru?"Вбросы":"Dump-ins"} <b>{entries.dumps}</b></div>}
      <button type="button" onClick={()=>onChange({})} disabled={!Object.values(plan).some(v=>v!=="read")}>{ru?"Сбросить":"Reset"}</button>
    </div>
    <TurnoverBoard plan={plan} ru={ru} onChange={onChange} stats={turnovers} opposing={opposing}/>
    <div className="tr-cards">{(["breakout","regroup","entry","rush","finish","gap"] as Phase[]).map(phase=>{
      const value=plan[phase]??"read";
      return <div key={phase} role="group" aria-label={labels[phase][i]}>
        <b>{labels[phase][i]}</b><Route phase={phase} value={value}/>
        <div className={"tr-actions tr-"+phase}>{transitionOptions[phase].map(choice=>
          <button type="button" key={choice} aria-pressed={choice===value}
            onClick={()=>onChange({...plan,[phase]:choice})}>{choices[choice][i]}</button>)}</div>
        <p>{choices[value][i+2]}</p>
      </div>
    })}</div>
    {rival && tip && <div className="tr-opposition"><div><b>{clubTitle(rival)} · {rival.tactics.forecheck}</b>
      <p>{tip[1]}</p></div><button type="button" disabled={applied} onClick={()=>onChange({...plan,...tip[0]})}>
      {applied?(ru?"Совет принят":"Plan selected"):(ru?"Применить совет":"Use coach’s plan")}</button></div>}
    <div className="tr-late" role="group" aria-label={ru?"Шестой полевой":"Extra attacker"}>
      <div><b>{ru?"Шестой полевой":"Extra attacker"}</b>
        <p>{manualOverride && pullWindow ? (ru?"Вы управляете вратарём вручную. Смените время, чтобы вернуть автоматику.":"Manual override. Change the time to restore automatic pulls."):
          !pullWindow?(ru?"Снимайте вратаря с пульта во время игры.":"Pull the goalie yourself from the bench."):
          (ru?"Уступаем 1–2 шайбы и играем 5 на 5. Снимаем вратаря на вбрасывании в зоне атаки.":"Down one or two at 5-on-5. Pull the goalie on an attacking-zone draw.")}</p></div>
      <div className="tr-actions">{([0,90,150,210] as const).map(s=>
        <button type="button" aria-pressed={pullWindow===s} key={s} onClick={()=>onWindow(s)}>
          {s===0?(ru?"Вручную":"Manual"):Math.floor(s/60)+":30"}</button>)}</div>
    </div>
  </section>
}
