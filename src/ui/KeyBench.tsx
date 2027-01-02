import ExchangeReadout from "./ExchangeReadout";
import { familyName } from "../engine/familyName";
import type {TransitionPlan} from "../engine/transition";
import {ShootoutOrder} from "./Shootout";
import ClosingPlan from "./ClosingPlan";
import TransitionPanel from "./TransitionPanel";
import {useMatchText} from "./playLanguage";
import {useEffect,useRef,useState} from "react";
import {ArrowRightLeft,Check,X} from "lucide-react";
import BenchBoard,{currentUnits} from "./BenchBoard";
import BenchDeployment from "./BenchDeployment";
import {ensureSpecialTeams} from "../engine/tactics";
import type {Team} from "../engine/types";
import {resolveIceTime,shiftLength} from "../engine/iceTime";
import type {AttackPlan,Forecheck} from "../engine/coaching";
import {minorRisk} from "../engine/discipline";
import type {KeyPlays,Sample} from "../engine/keyPlays";

const routes:Record<AttackPlan,[string,string]>={
  auto:["По ситуации","Звено выбирает продолжение по свободным зонам."],
  slot:["На пятак","Трафик перед воротами и передачи между кругами."],
  wide:["По флангам","Растянуть оборону и искать дальнего крайнего."],
  high:["Страховка","Третий нападающий остаётся выше шайбы."]
};
const systems={
  "1-2-2":"Один давит на шайбу, двое перекрывают ближний пас.",
  "2-1-2":"Двое идут в отбор. Выше риск пропустить контратаку.",
  "1-3-1":"Перекрываем центр и вынуждаем соперника играть через борт."
};
const ranges=[["pace","Темп"],["physical","Силовая игра"],["shooting","Частота бросков"],["passingRisk","Риск передач"],["width","Ширина атаки"],["shiftSeconds","Длина смены"]] as const;
export default function KeyBench({source,s,close,logo,side,ru,proposal}:{proposal?:TransitionPlan;side:0|1;ru:boolean;source:KeyPlays;s:Sample;close:(ok:boolean)=>void;logo:string}){
 const text=useMatchText(ru);
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const node=ref.current!;node.showModal();return ()=>node.close()},[]);
 const m=source.match,club=m.teams[side],rival=m.teams[1-side];
 const [draft,set]=useState(()=>{
   const team=structuredClone(club);
   ensureSpecialTeams(team);
   if(proposal)team.tactics.transition={...team.tactics.transition,...proposal};
   return team;
 });
 const [board,update]=useState(()=>structuredClone(m.benchOrders[side]));
 const [unit,select]=useState(()=>currentUnits(club,s,side));
 const [counters,setCounters]=useState(()=>new Map(m.counterLines));
 const edit=(fn:(t:Team)=>void)=>set(prev=>{
   const next=structuredClone(prev);
   fn(next);
   return next;
 });
 const [plans,plan]=useState(()=>club.lines.map((_,i)=>m.attackPlan(side,i)));
 const lineOrder=(i:number)=>m.pendingOrders[side].get(i)??m.orders[side].get(i)?.order??"";
 const [orders,order]=useState(()=>club.lines.map((_,i)=>lineOrder(i)));
 const [drawLine,call]=useState(-1);
 const homeDraw=side===0 && m.canMatchHomeLine && s.frame.stoppage?.phase==="lineup";
 const [pull,setPull]=useState(m.pullGoalie[side]);
 const [timeout,callTimeout]=useState(()=>m.timeoutPlan(side));
 const spent=m.calledTimeout(side);
 const choices=[["next","Ближайшее","Next draw"],["attack","В атаке","Offensive"],["defence","В защите","Defensive"]] as const;
 const [tab,view]=useState(proposal?0:4);
 useEffect(()=>{
   if(proposal)ref.current?.querySelector(".bc-suggest")?.scrollIntoView?.({block:"start"});
 },[proposal]);
 const [shooters,nominate]=useState(()=>m.shootoutOrders[side]);
 const [swap,pick]=useState("");
 const t=draft.tactics;
 const line=s.specialTeams;
 const riskChange=Math.round(100*(minorRisk(t,75,2)/minorRisk(club.tactics,75,2)-1));
 const change=(patch:Partial<typeof t>)=>set({...draft,tactics:{...t,...patch}});
 function move(id:string,lines:string[][]){
   const same=lines.flat().includes(swap);
   if(!swap||!same){pick(id);return}
   const updated=lines.map(row=>row.map(v=>v===id?swap:v===swap?id:v));
   edit(t=>{
     if(lines===draft.lines){
       t.lines=updated;
       if(t.tactics.iceTime?.doubleShift && updated[3].includes(t.tactics.iceTime.doubleShift))
         delete t.tactics.iceTime.doubleShift;
     }else t.defense=updated;
   });
   pick("");
 }
 function apply(){
   if(m.overtime.shootout)m.shootoutOrders[side]=shooters;
   m.setPlan(draft,board,pull===m.pullGoalie[side]?undefined:pull);
   m.planTimeout(side,timeout && assignments.forwards[timeout.line]?timeout:undefined);
   if(side===0){
     m.counterLines.clear();
     const weights=resolveIceTime(draft).forwards;
     counters.forEach((value,i)=>{if(weights[value]>0)m.counterLines.set(i,value)});
   }
   plans.forEach((v,i)=>m.setLinePlan(side,i,v));
   orders.forEach((value,i)=>{
     if(value===lineOrder(i))return;
     if(value)m.orderLine(side,i,value);
     else m.clearLineOrder(side,i);
   });
   if(homeDraw && drawLine>=0 && assignments.forwards[drawLine] && !pull)m.selectHomeLine(drawLine);
   close(true);
 }
 const onIce=new Set(s.frame.bodies.map(b=>b.id));
 const scheme=t.forecheck;
 const tabs=[text("План игры"),text("Звенья и пары"),!m.overtime.shootout?text("Вратарь"):(ru?"Вратарь и буллиты":"Goalie & SO"),ru?"Игра 5 на 5":"5-on-5",ru?"На льду":"On ice",ru?"Игровое время":"Ice time"];
 const assignments=resolveIceTime(draft);
 const unavailable=new Set(s.frame.penaltyBox.map(p=>p.id));
 return <dialog className={"bench"+(tab===4?" bench-board":"")} ref={ref} aria-label={text("Тренерский пульт")} onCancel={e=>{e.preventDefault();close(false)}}>
  <div className="bc-head"><img src={logo}/><div><small>{club.name} · {text("Пауза")}</small><h2>{text("Тренерский пульт")}</h2></div>
    <button aria-label={text("Закрыть без изменений")} onClick={()=>close(false)}><X/></button></div>
  <div className="bc-tabs">{[4,0,1,5,3,2].map(i=><button key={i} aria-pressed={tab===i} onClick={()=>{view(i);pick("")}}>{tabs[i]}</button>)}</div>
  <div className="bc-body" key={tab}>
   {tab===4&&<BenchBoard draft={draft} orders={board} update={update} unit={unit} select={select} sample={s} edit={edit} ru={ru} logo={logo} goalie={()=>view(2)} pulled={pull} setPull={setPull}/>}
   {tab===5&&<BenchDeployment draft={draft} edit={edit} ru={ru} home={side===0} counters={counters} setCounters={setCounters} rival={rival}/>}
   {tab===0&&<>
    <section className="bc-timeout">
      <strong>{ru?"Тайм-аут":"Timeout"} · {spent?(ru?"Использован":"Used"):"0:30"}</strong>
      {spent?<span>{ru?"Звено":"Line"} {spent.line+1} · {Math.floor(spent.time/60)}:{String(Math.floor(spent.time%60)).padStart(2,"0")}</span>:<>
        <div className="bc-choices">
          <button type="button" aria-pressed={!timeout} onClick={()=>callTimeout(undefined)}>{ru?"В запасе":"Hold"}</button>
          {choices.map(([when,ruLabel,enLabel])=>
            <button type="button" aria-pressed={timeout?.when===when} key={when}
              onClick={()=>callTimeout({when,line:timeout?.line??assignments.forwards.findIndex(weight=>weight>0)})}>
              {ru?ruLabel:enLabel}</button>)}
        </div>
        {timeout && <label>{ru?"Звено после паузы":"Line after timeout"}
          <select value={timeout.line} onChange={e=>callTimeout({...timeout,line:+e.target.value})}>
            {draft.lines.map((ids,i)=><option key={i} value={i} disabled={!assignments.forwards[i]}>
              {i+1} · {draft.players.find(p=>p.id===ids[0])?.name}</option>)}
          </select>
        </label>}
        <p>{ru?"Один раз за матч, на следующем вбрасывании 5 на 5 в выбранной зоне. После проброса ждём следующей остановки. Обе команды успеют передохнуть.":
          "Once per game, at the next 5-on-5 draw in the selected zone. Icing delays the call. Both teams catch their breath."}</p>
      </>}
    </section>
    <div className="bc-system"><div><small>{text("Форчек")}</small><div className="bc-choices">{(Object.keys(systems) as (keyof typeof systems)[]).map(k=><button key={k} aria-pressed={scheme===k} onClick={()=>change({forecheck:k})}>{k}</button>)}</div><p>{text(systems[scheme])}</p></div>
      <svg viewBox="0 0 170 94" aria-label={text("Расстановка ")+scheme}><rect x="1" y="1" width="168" height="92" rx="26" fill="#222330" stroke="#525469"/><path d="M56 2v90M114 2v90" stroke="#47598d" strokeWidth="2"/><path d="M85 2v90M13 18v58M157 18v58" stroke="#a4576d"/><circle cx="85" cy="47" r="15" stroke="#6b7091" fill="none"/>
      {({"1-2-2":[[137,47],[92,22],[92,72],[38,27],[38,67]],"2-1-2":[[132,26],[132,68],[91,47],[45,22],[45,72]],"1-3-1":[[132,47],[88,17],[88,47],[88,77],[36,47]]})[scheme].map(([x,y],i)=><circle key={i} cx={x} cy={y} r={6} fill={i===0?"#81ebce":"#d6bef4"}/>)}</svg>
    </div>
    {proposal&&<div className="bc-suggest">
      {ru?"Черновик помощника. Проверьте изменение перед применением.":"Assistant’s draft. Review the change before applying it."}
    </div>}
    <ClosingPlan tactics={t} clock={m.canUseClosingPlan(side)?m.time:undefined} margin={m.result.goals[side]-m.result.goals[1-side]} change={closing=>change({closing})}/>
    <TransitionPanel ru={ru} turnovers={s.turnovers?.[side]} opposing={s.turnovers?.[1-side]} rival={rival} plan={t.transition} entries={m.zoneEntries[side]}
      pullWindow={t.emptyNetSeconds} onWindow={emptyNetSeconds=>change({emptyNetSeconds})}
      manualOverride={pull!==m.pullGoalie[side] || (m.manualOverride(side) && t.emptyNetSeconds===m.teams[side].tactics.emptyNetSeconds)}
      onChange={transition=>change({transition})}/>
    <div className="bc-range">{ranges.map(([k,n])=><label key={k}>{text(n)}<b>{t[k]??(k==="shiftSeconds"?shiftLength(draft):50)}{k==="shiftSeconds"?text(" с"):""}</b><input type="range" min={k==="shiftSeconds"?25:0} max={k==="shiftSeconds"?60:100} step={5} value={t[k]??(k==="shiftSeconds"?shiftLength(draft):50)} onChange={e=>change({[k]:+e.target.value})}/></label>)}</div>
    {line && (line.ppo[1-side]>=2 || riskChange!==0) &&
     <div className="bc-discipline">
      <div>
        <strong>{ru?"Большинство соперника":"Opponent PP"} · {line.pp[1-side]} / {line.ppo[1-side]}</strong>
        <span aria-live="polite">{ru?"Риск удаления при силовом приёме":"Penalty risk per body check"} {riskChange===0
          ?(ru?"без изменений":"unchanged")
          :<b className={riskChange<0?"safer":"riskier"}>{riskChange>0?"+":""}{riskChange}% {ru?"к текущей тактике":"vs current tactics"}</b>}</span>
      </div>
      {line.ppo[1-side]>=2 && t.physical>35 &&
        <button type="button" onClick={()=>change({physical:35})}>{ru?"Снизить силовую игру до 35":"Ease physicality to 35"}</button>}
      {t.physical<club.tactics.physical && t.physical<=35 &&
        <button type="button" onClick={()=>change({physical:club.tactics.physical})}>{ru?"Вернуть силовую игру":"Restore physicality"} · {club.tactics.physical}</button>}
     </div>}
    <div className="bc-cover">
     <label>{ru?"В своей зоне":"Defensive zone"}
      <select value={board.coverage} onChange={e=>update({...board,coverage:e.target.value as typeof board.coverage})}>
       <option value="auto">{ru?"По ситуации":"Automatic"}</option>
       <option value="slot">{ru?"Закрывать пятак":"Collapse to the slot"}</option>
       <option value="walls">{ru?"Вдвоём у борта":"Double-team the wall"}</option>
      </select>
     </label>
     <label>{ru?"Защитники в атаке":"Defence on attack"}
      <select value={board.points} onChange={e=>update({...board,points:e.target.value as typeof board.points})}>
       <option value="auto">{ru?"По ситуации":"Automatic"}</option>
       <option value="hold">{ru?"Держать синюю":"Hold the blue line"}</option>
       <option value="pinch">{ru?"Подключаться по борту":"Pinch down the wall"}</option>
       <option value="exchange">{ru?"Стенка через фланг":"Give-and-go off the wall"}</option>
      </select>
     </label>
    </div>
    {board.points==="exchange" && <p className="bc-exchange">{ru?
      "В игре 5 на 5 защитник отдаёт пас на фланг и открывается между кругами. Напарник страхует у синей. При потере есть риск контратаки.":
      "At 5-on-5 the point man feeds the wing and cuts between the circles. His partner covers the blue line. A turnover can expose the rush."}
      {" "}{ru?"Ручная расстановка и игра в ширину имеют приоритет.":"Manual positions and wide attacks take priority."}</p>}
    {s.exchange?.[side]?.cuts ? <ExchangeReadout stats={s.exchange[side]!} ru={ru} live/> : null}
    <label className="bc-select">{text("Персональная опека")}<select value={t.markPlayer??""} onChange={e=>change({markPlayer:e.target.value||undefined})}><option value="">{text("Без опеки")}</option>{rival.players.filter(p=>p.pos!=="G"&&!p.injury&&[...rival.lines,...rival.defense].flat().includes(p.id)).sort((a,b)=>b.ovr-a.ovr).map(p=><option key={p.id} value={p.id}>#{p.number} · {p.name} · {p.ovr}</option>)}</select></label>
   </>}
   {tab===1&&<>
     <p><ArrowRightLeft size={14}/> {text("Выбери двух форвардов или двух защитников, чтобы поменять их местами. Точкой отмечены игроки на льду.")}</p>
     {[draft.lines,draft.defense].map((lines,g)=><div key={g} className="bc-lines"><small>{g?text("Пары защитников"):text("Нападающие · план атаки")}</small>{lines.map((ids,i)=><div key={i}><b>{i+1}</b>
       {ids.map(id=>{const p=draft.players.find(p=>p.id===id)!;return <button key={id} title={p.name} disabled={!!p.injury||unavailable.has(id)} className={onIce.has(id)?"playing":""} aria-pressed={swap===id} onClick={()=>move(id,lines)}>{familyName(p.name)}</button>})}
       {!g&&<select aria-label={text("План звена ")+(i+1)} title={text(routes[plans[i]][1])} value={plans[i]} onChange={e=>plan(plans.map((k,j)=>j===i?e.target.value as AttackPlan:k))}>{Object.entries(routes).map(([v,[n]])=><option value={v} key={v}>{text(n)}</option>)}</select>}</div>)}</div>)}
   </>}
   {tab===2&&<>
    <small>{text("Выбор вратаря")}</small>
    {draft.players.filter(p=>p.pos==="G"&&!p.injury).map(p=><button className="bc-goalie" key={p.id} aria-pressed={!pull&&draft.goalie===p.id} onClick={()=>{setPull(false);set({...draft,goalie:p.id})}}>#{p.number} {p.name}<b>{p.ovr} OVR</b></button>)}
    <button className="bc-pull" aria-pressed={pull} onClick={()=>setPull(!pull)}>{pull?text("Вернуть вратаря"):text("Снять вратаря")}</button>
    <p>{pull?text("Ворота будут пустыми. На лёд выйдет дополнительный полевой игрок."):text("Смена вратаря пройдёт при следующей остановке. Для игры с лишним полевым нажми «Снять вратаря».")}</p>
    {m.overtime.shootout&&<ShootoutOrder team={draft} order={shooters} update={nominate} ru={ru} rounds={m.shootoutRounds}/>}
   </>}
   {tab===3&&<div className="bench-read">
     {homeDraw&&!pull&&<label className="bc-select">
       {ru?"Звено на вбрасывание":"Line for the draw"}
       <select value={drawLine} onChange={e=>call(+e.target.value)}>
         <option value={-1}>{ru?"По ротации":"Follow rotation"}</option>
         {draft.lines.map((ids,i)=><option key={i} value={i} disabled={!assignments.forwards[i]}>{ru?"Звено":"Line"} {i+1} · {draft.players.find(p=>p.id===ids[0])?.name}</option>)}
       </select>
     </label>}
     <p>{ru?"По завершённым сменам. Броски в створ указаны за и против. Звено на льду меняет форчек по команде. Остальные применят его при следующем выходе.":"Completed shifts and shots on goal for and against. The active line responds to a forecheck call in play. Other lines use it on their next shift."}</p>
     {draft.lines.map((ids,i)=>{
       const shifts=m.shifts.filter(x=>x.side===side&&x.line===i&&x.end<=s.time && x.end>x.start);
       const seconds=Math.round(shifts.reduce((n,x)=>n+x.end-x.start,0));
       const shots=shifts.reduce((n,x)=>n+x.shots,0);
       const against=shifts.reduce((n,x)=>n+x.against,0);
       const quality=shifts.reduce((n,x)=>n+x.xg,0);
       const title=(ru?"Звено ":"Line ")+(i+1);
       return <div key={i} className="bench-row">
         <div><b>{title}</b><span>{ids.map(id=>familyName(draft.players.find(p=>p.id===id)?.name ?? "")).join(" · ")}</span></div>
         <div><b>{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,"0")}</b><span>{ru?"Смены":"Shifts"} · {shifts.length}</span></div>
         <div><b className={shots<against?"down":shots>against?"up":""}>{shots} – {against}</b><span>{quality.toFixed(2)} xG</span></div>
         <select aria-label={title+" · "+text("Форчек")} value={orders[i]} onChange={e=>order(orders.map((v,j)=>j===i?e.target.value as Forecheck|"":v))}>
           <option value="">{ru?"Командный":"Team"} · {scheme}</option>
           {Object.keys(systems).map(k=><option key={k}>{k}</option>)}
         </select>
       </div>
     })}
   </div>}
  </div>
  <div className="bc-foot"><span>{source.nextDecision>s.seq+1?
    (ru?"План вступит в силу через ":"Plan takes effect in ")+Math.ceil((source.nextDecision-s.seq-1)/10)+(ru?" с.":" s."):
    text("Изменения вступят в силу с продолжением матча.")} {text("Звенья обновятся при смене.")}</span>
  <button onClick={()=>close(false)}>{text("Отмена")}</button><button className="kg-primary" onClick={apply}><Check/>{text("Применить")}</button></div>
 </dialog>
}
