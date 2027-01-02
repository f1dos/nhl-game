import { useId } from "react";
import type { Game, Team, Result } from "../engine/types";
import {ChangeReadout} from "./TurnoverBoard";
import ExchangeReadout from "./ExchangeReadout";
import { exchangeStats, lastMeetingPlan, scoutUnits, suggestMatchup } from "../engine/gamePlan";
import type { BenchOrders } from "../engine/benchShape";
import { familyName } from "../engine/familyName";

type Order = BenchOrders["points"];
type Prep = NonNullable<Game["matchPreparation"]>;
type Language = (ru:string,en:string)=>string;
const titles = (t:Language) => ({
  auto:t("По игре","Read the play"), hold:t("Держать синюю","Hold the line"),
  pinch:t("Прижать к борту","Pinch"), exchange:t("Стенка","Give-and-go"),
});
const cues = (t:Language) => ({
  auto:t("Защитник решает по ходу атаки, когда идти вперёд и когда отступить.",
    "Let the point man read the pressure and decide when to step in."),
  hold:t("Оба защитника остаются выше шайбы. Меньше риска нарваться на контратаку, но отскок у борта может забрать соперник.",
    "Both defenders stay above the puck. Safer against the rush, but the winger may need help on the wall."),
  pinch:t("Ближний защитник идёт за шайбой вдоль борта. Если соперник выйдет из-под давления, напарник останется один.",
    "The near defender steps down the wall to keep possession. A clean breakout leaves his partner alone."),
  exchange:t("Пас на фланг, рывок между кругами и обратная передача под бросок. Второй защитник страхует у синей.",
    "Feed the winger, cut between the circles and look for the return. The partner covers the blue line."),
});

function Rink({mode}:{mode:Order}) {
  const marker=useId().replace(/:/g,"");
  const arrows:Record<Order,string[]> = {
    auto:["M77 40 Q122 39 150 56","M78 40 Q85 28 142 25"],
    hold:["M69 41 L44 46","M58 120 L43 104"],
    pinch:["M77 39 Q106 18 143 21","M63 119 Q50 94 64 79"],
    exchange:["M79 45 Q122 53 154 79","M56 119 Q37 98 50 80"],
  };
  return <svg viewBox="0 0 266 164" aria-hidden="true">
    <path d="M1 1H206Q265 1 265 60V104Q265 163 206 163H1Z" fill="#222933" stroke="#525762"/>
    <path d="M30 2V162" stroke="#7882b6" strokeWidth="3"/>
    <path d="M224 4V160" stroke="#955967"/>
    <path d="M224 66a16 16 0 0 0 0 32Z" fill="#4a6486"/>
    <path d="M224 71h10q4 11 0 22h-10z" stroke="#f58e96" strokeWidth="2" fill="none"/>
    {[41,123].map(y=><g key={y} stroke="#87515e"><circle cx={169} cy={y} r={29} fill="none"/><circle cx={169} cy={y} r={2}/></g>)}
    <defs><marker id={marker} markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0 0L5 2.5L0 5Z" fill="#dbc4ff"/></marker></defs>
    {arrows[mode].map(d=><path key={d} d={d} fill="none" stroke="#dbc4ff" strokeWidth="2.4" markerEnd={"url(#"+marker+")"}/>)}
    {mode==="exchange" && <path d="M84 33L151 23 161 66" fill="none" stroke="#edba67" strokeDasharray="4 4" strokeWidth="2.6"/>}
    {[[70,39],[56,126],[155,21],[128,133],[202,92]].map(([x,y],i)=>
      <circle key={x} cx={x} cy={y} r={8} fill={i<2?"#dfcaff":"#699ba3"} stroke="#eee9f5" strokeWidth="1.5"/>)}
    <circle cx="82" cy="33" r="4" fill="#13131a" stroke="#edba67"/>
  </svg>
}

type Unit = ReturnType<typeof scoutUnits>[number];
const names=(u:Unit)=>u.players.map(p=>familyName(p.name)).join(" · ");
export default function OpeningBoard({club,opponent,home,prep,save,ru,history,camp}:{
  history?:Game["clubMatchHistory"];camp?:boolean;
  club:Team;opponent:Team;home:boolean;prep:Prep;save:(v:Prep)=>void;ru:boolean
}){
  const t:Language=(a,b)=>ru?a:b;
  const mode=prep.points??"auto", labels=titles(t);
  const suggestion=suggestMatchup(club,opponent);
  const mine=scoutUnits(club), rival=scoutUnits(opponent);
  const pair=home?prep.counter:undefined;
  const ours=mine[pair?.ours??-1]??suggestion?.ours;
  const theirs=rival[pair?.theirs??-1]??suggestion?.theirs;
  const last=lastMeetingPlan(history??[],club,opponent,home,prep.date,camp);
  const old=last?.orders;
  const changed=old && (old.points && old.points!==mode ||
    old.counter && (old.counter.ours!==pair?.ours || old.counter.theirs!==pair?.theirs));
  const setPair=(a:number,b:number)=>save({...prep,counter:{ours:a,theirs:b}});
  const line=(u:Unit,us:boolean)=><div className="op-unit">
    <label>{us?t("Наша тройка","Our checking line"):t("Атака соперника","Their scoring line")}
      <b>{us?club.id:opponent.id}</b></label>
    {home?<select aria-label={us?t("Ответное звено","Counter line"):t("Звено соперника","Opposing line")} value={u.index}
      onChange={e=>us?setPair(+e.target.value,theirs!.index):setPair(ours!.index,+e.target.value)}>
      {(us?mine:rival).map(l=><option key={l.index} value={l.index} disabled={!l.eligible}>
        L{l.index+1} · {names(l)}
      </option>)}
    </select>:<strong>L{u.index+1} · {names(u)}</strong>}
    <span>{us?t("Оборона","Defence"):t("Атака","Attack")} <b>{us?u.defence:u.attack}</b>
      {t("Энергия","Energy")} <b>{u.energy}%</b></span>
  </div>;
  return <section className="opening-board">
    <div className="op-call">
      <div className="op-ice"><Rink mode={mode}/></div>
      <div><small>5 × 5 · {t("Только на этот матч","This game only")}</small>
        <h3>{t("Защитники в атаке","Defence on attack")}</h3>
        <div className="op-options">{(Object.keys(labels) as Order[]).map(key=>
          <button type="button" key={key} aria-pressed={mode===key} onClick={()=>save({...prep,points:key})}>{labels[key]}</button>)}</div>
        <p aria-live="polite">{mode==="exchange" && prep.plan==="wide"?
          t("Игра в ширину сейчас отменяет стенку. Смените общий план пятёрок ниже.",
            "The wide plan overrides this cut. Change the even-strength plan below to use it."):cues(t)[mode]}</p>
      </div>
    </div>
    {ours && theirs && <div className="op-counter">
      <div><small>{home?t("Последняя смена","Last change"):t("В гостях","On the road")}</small>
        <h3>{pair?t("Задание звену","Line assignment"):t("Совет штаба","Coach’s pick")}</h3></div>
      <div className="op-units">{line(theirs,false)}{line(ours,true)}</div>
      <div className="op-apply">
        {home && (pair?<button type="button" onClick={()=>save({...prep,counter:undefined})}>{t("Снять задание","Clear matchup")}</button>:
          <button type="button" onClick={()=>setPair(ours.index,theirs.index)}>{t("Назначить","Assign matchup")}</button>)}
        <p>{!home?t("Хозяева меняются последними. Следите за этими тройками в матче.","The home side changes last. Watch these lines during the game."):
         !ours.eligible || !theirs.eligible?t("Звено недоступно. Проверьте состав и энергию.","Line unavailable. Check energy and lineup."):
          t("На вбрасываниях 5 на 5, если звено отдохнуло и смена разрешена.","At 5-on-5 draws when rested and allowed to change.")}</p>
      </div>
    </div>}
    {last && <div className="op-last">
      <small>{t("Прошлый матч","Last meeting")} · {last.game.date}</small>
      {last.plan.points && <b>{labels[last.plan.points]}</b>}
      {(last.plan.points==="exchange" || last.plan.cuts>0) && <span>
        {t("Рывки / приёмы / броски","Cuts / catches / attempts")} <b>{last.plan.cuts} / {last.plan.catches} / {last.plan.releases}</b>
      </span>}
      {last.game.assignment && last.plan.counter && <span>
        L{last.plan.counter.ours+1} × L{last.plan.counter.theirs+1} · {t("Броски","Shots")} <b>{last.game.assignment.shots.join("–")}</b>
      </span>}
      {old?.counter && <span>{t("Те же игроки сегодня","Same skaters tonight")} · L{old.counter.ours+1} × L{old.counter.theirs+1}</span>}
      {home && last.plan.counter && !old?.counter && <span>{t("Прошлую пару троек повторить нельзя","Previous matchup unavailable")}</span>}
      {changed && <button type="button" onClick={()=>save({...prep,...old})}>
        {old.counter?(old.points?t("Повторить план","Reuse plan"):t("Повторить задание","Reuse matchup")):t("Вернуть роль защитников","Reuse defence role")}
      </button>}
    </div>}
  </section>;
}

export function PlanDebrief({result:r,club,ru}:{result:Result|import("../engine/types").ClubMatch;club:string;ru:boolean}){
  const t:Language=(a,b)=>ru?a:b;
  const side=r.home===club?0:r.away===club?1:-1;
  const record="duration" in r?r.planReview?.[side]:r.plan;
  if(!record || !(record.points || record.counter || record.cuts || record.turnovers))return null;
  const pair=record.counter;
  const stats=exchangeStats(record);
  const row="duration" in r ? pair && r.matchups?.find(l=>l.home===pair.ours && l.away===pair.theirs) :r.assignment;
  const seconds=Math.round(row?.seconds??0);
  return <section className="plan-debrief">
    <div><small>5 × 5 · {club}</small><h3>{t("Разбор плана","Game plan review")}</h3>
      {record.points && <p>{t("На старте","Opening call")} · {titles(t)[record.points]}</p>}</div>
    {record.turnovers && <ChangeReadout ru={ru} stats={record.turnovers} opposing={"duration" in r?r.planReview?.[1-side]?.turnovers:undefined}/>}
    {(record.points==="exchange" || record.cuts>0) && (stats?<ExchangeReadout stats={stats} ru={ru}/> : <div>
      <small>{t("Стенка через фланг","Give-and-go off the wall")}</small>
      <strong>{record.cuts} → {record.catches} → {record.releases}</strong>
      <p>{t("Выходы защитника → приёмы в слоте → быстрые броски","Cuts → slot receptions → quick attempts")}</p></div>)}
    {pair && <div><small>{r.home} L{pair.ours+1} × {r.away} L{pair.theirs+1}</small>
      <strong>{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,"0")} · {row?.shots.join("–")??"0–0"}</strong>
      <p>{t("Вместе на льду · броски","Shared ice · shots")} · {t("Назначений на вбрасывания","Draw assignments")} {record.assignments}</p>
    </div>}
  </section>;
}
