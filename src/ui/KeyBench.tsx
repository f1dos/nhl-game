import {useEffect,useRef,useState} from "react";
import {ArrowRightLeft,Check,X} from "lucide-react";
import {ICE_TIME_PRESETS,resolveIceTime,shiftLength} from "../engine/iceTime";
import type {AttackPlan} from "../engine/coaching";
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
export default function KeyBench({source,s,close,logo}:{source:KeyPlays;s:Sample;close:(ok:boolean)=>void;logo:string}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const node=ref.current!;node.showModal();return ()=>node.close()},[]);
 const m=source.match,club=m.teams[0],rival=m.teams[1];
 const [draft,set]=useState(()=>structuredClone(club));
 const [plans,plan]=useState(()=>club.lines.map((_,i)=>m.attackPlan(0,i)));
 const [pull,setPull]=useState(m.pullGoalie[0]);
 const [tab,view]=useState(0);
 const [swap,pick]=useState("");
 const t=draft.tactics;
 const change=(patch:Partial<typeof t>)=>set({...draft,tactics:{...t,...patch}});
 function move(id:string,lines:string[][]){
   const same=lines.flat().includes(swap);
   if(!swap||!same){pick(id);return}
   const updated=lines.map(row=>row.map(v=>v===id?swap:v===swap?id:v));
   set({...draft,[lines===draft.lines?"lines":"defense"]:updated});pick("");
 }
 function apply(){
   m.setPlan(draft);
   plans.forEach((v,i)=>m.setLinePlan(0,i,v));
   m.pullGoalie[0]=pull;
   close(true);
 }
 const onIce=new Set(s.frame.bodies.map(b=>b.id));
 const scheme=t.forecheck;
 return <dialog className="bench" ref={ref} aria-label="Тренерский пульт" onCancel={e=>{e.preventDefault();close(false)}}>
  <div className="bc-head"><img src={logo}/><div><small>{club.name} · Пауза</small><h2>Тренерский пульт</h2></div>
    <button aria-label="Закрыть без изменений" onClick={()=>close(false)}><X/></button></div>
  <div className="bc-tabs">{["План игры","Звенья и пары","Вратарь"].map((n,i)=><button key={i} aria-pressed={tab===i} onClick={()=>{view(i);pick("")}}>{n}</button>)}</div>
  <div className="bc-body">
   {tab===0&&<>
    <div className="bc-system"><div><small>Форчек</small><div className="bc-choices">{(Object.keys(systems) as (keyof typeof systems)[]).map(k=><button key={k} aria-pressed={scheme===k} onClick={()=>change({forecheck:k})}>{k}</button>)}</div><p>{systems[scheme]}</p></div>
      <svg viewBox="0 0 170 94" aria-label={"Расстановка "+scheme}><rect x="1" y="1" width="168" height="92" rx="26" fill="#222330" stroke="#525469"/><path d="M56 2v90M114 2v90" stroke="#47598d" strokeWidth="2"/><path d="M85 2v90M13 18v58M157 18v58" stroke="#a4576d"/><circle cx="85" cy="47" r="15" stroke="#6b7091" fill="none"/>
      {({"1-2-2":[[137,47],[92,22],[92,72],[38,27],[38,67]],"2-1-2":[[132,26],[132,68],[91,47],[45,22],[45,72]],"1-3-1":[[132,47],[88,17],[88,47],[88,77],[36,47]]})[scheme].map(([x,y],i)=><circle key={i} cx={x} cy={y} r={6} fill={i===0?"#81ebce":"#d6bef4"}/>)}</svg>
    </div>
    <div className="bc-range">{ranges.map(([k,n])=><label key={k}>{n}<b>{t[k]??(k==="shiftSeconds"?shiftLength(draft):50)}{k==="shiftSeconds"?" с":""}</b><input type="range" min={k==="shiftSeconds"?25:0} max={k==="shiftSeconds"?60:100} step={5} value={t[k]??(k==="shiftSeconds"?shiftLength(draft):50)} onChange={e=>change({[k]:+e.target.value})}/></label>)}</div>
    <label className="bc-select">Персональная опека<select value={t.markPlayer??""} onChange={e=>change({markPlayer:e.target.value||undefined})}><option value="">Без опеки</option>{rival.players.filter(p=>p.pos!=="G"&&!p.injury&&[...rival.lines,...rival.defense].flat().includes(p.id)).sort((a,b)=>b.ovr-a.ovr).map(p=><option key={p.id} value={p.id}>#{p.number} · {p.name} · {p.ovr}</option>)}</select></label>
   </>}
   {tab===1&&<>
     <label className="bc-select">Ротация 5 на 5<select value={resolveIceTime(draft).preset??"custom"} onChange={e=>{const preset=e.target.value as keyof typeof ICE_TIME_PRESETS;change({iceTime:{preset,...ICE_TIME_PRESETS[preset]}})}}>
      {t.iceTime&&!ICE_TIME_PRESETS[t.iceTime.preset as keyof typeof ICE_TIME_PRESETS]&&<option value="custom" disabled>Своя</option>}
      <option value="balanced">Баланс</option><option value="roll">Четыре поровну</option><option value="top">Упор на лидеров</option><option value="short">В три звена</option></select></label>
     <p><ArrowRightLeft size={14}/> Выбери двух форвардов или двух защитников, чтобы поменять их местами. Точкой отмечены игроки на льду.</p>
     {[draft.lines,draft.defense].map((lines,g)=><div key={g} className="bc-lines"><small>{g?"Пары защитников":"Нападающие · план атаки"}</small>{lines.map((ids,i)=><div key={i}><b>{i+1}</b>
       {ids.map(id=>{const p=draft.players.find(p=>p.id===id)!;return <button key={id} title={p.name} className={onIce.has(id)?"playing":""} aria-pressed={swap===id} onClick={()=>move(id,lines)}>{p.name.split(" ").at(-1)}</button>})}
       {!g&&<select aria-label={"План звена "+(i+1)} title={routes[plans[i]][1]} value={plans[i]} onChange={e=>plan(plans.map((k,j)=>j===i?e.target.value as AttackPlan:k))}>{Object.entries(routes).map(([v,[n]])=><option value={v} key={v}>{n}</option>)}</select>}</div>)}</div>)}
   </>}
   {tab===2&&<>
    <small>Выбор вратаря</small>
    {draft.players.filter(p=>p.pos==="G"&&!p.injury).slice(0,2).map(p=><button className="bc-goalie" key={p.id} aria-pressed={!pull&&draft.goalie===p.id} onClick={()=>{setPull(false);set({...draft,goalie:p.id})}}>#{p.number} {p.name}<b>{p.ovr} OVR</b></button>)}
    <button className="bc-pull" aria-pressed={pull} onClick={()=>setPull(!pull)}>{pull?"Вернуть вратаря":"Снять вратаря"}</button>
    <p>{pull?"Ворота будут пустыми. На лёд выйдет дополнительный полевой игрок.":"Смена вратаря пройдёт при следующей остановке. Для игры с лишним полевым нажми «Снять вратаря»."}</p>
   </>}
  </div>
  <div className="bc-foot"><span>{source.nextDecision>s.seq+1?"Указания вступят в силу после уже рассчитанных секунд.":"Изменения вступят в силу с продолжением матча."} Звенья обновятся при смене.</span>
  <button onClick={()=>close(false)}>Отмена</button><button className="kg-primary" onClick={apply}><Check/>Применить</button></div>
 </dialog>
}
