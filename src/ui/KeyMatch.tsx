import {useEffect,useLayoutEffect,useState,useRef} from "react";
import {flushSync} from "react-dom";
import {Clapperboard, ChevronDown, Check, SlidersHorizontal, Pause, Play, SkipForward, RotateCcw, Maximize, Minimize, ArrowRight} from "lucide-react";
import {createClubMatch} from "../engine/careerMatch";
import {KeyPlays,type Frequency,type Sample,type Play as Action} from "../engine/keyPlays";
import type {Team} from "../engine/types";
import logos from "../assets/scoreboard-crests.json";
import Arena from "./MatchArena3D";
import "./keyMatch.css";
import KeyBench from "./KeyBench";
import "./keyBench.css";
import "./frequency.css";
import {RINK} from "../engine/rink";

const mark=(team:Team)=>logos[team.id as keyof typeof logos];
const labels:Record<Action,string>={penalty:"Удаление",block:"Блокированный бросок",shot:"Бросок",hit:"Силовой приём",battle:"Борьба на пятаке",goal:"Гол",rush:"Выход на ворота",tip:"Подставление",review:"Видеопросмотр",overturned:"Гол отменён · помеха вратарю",save:"Сейв",shootout:"Победа по буллитам"};
function eventTitle(row:Sample){
  if(row.event==="penalty")return row.frame.stoppage?.infraction==="holding"?"2 мин · задержка":"2 мин · грубость";
  if(row.event==="save")return row.frame.cues.find(c=>c.kind==="save")?.saveOutcome==="rebound"?"Сейв · отскок":"Сейв · фиксация";
  return labels[row.event!];
}
function Decision({row,current}:{row:Sample;current:Sample}){
  if(row.event!=="goal"&&row.event!=="save")return null;
  const goal=row.event==="goal",c=row.frame.cues.find(c=>c.kind===row.event);
  const p=row.frame.puck;
  const entry=row.frame.stoppage?.crossing;
  const x=entry?.x??c?.x??p.x,z=entry?.z??c?.z??p.z;
  const side=Math.sign(x);
  const keeper=row.frame.bodies.find(b=>b.goalie&&Math.sign(b.x)===side);
  const X=(z:number)=>109+z*38;
  const Y=(x:number)=>47+(RINK.goalLine-Math.abs(x))*38;
  const depth=goal?current.frame.puck.x:x;
  const dotX=X(goal?current.frame.puck.z:z),dotY=Y(depth);
  const spill=c?.reboundDirection;
  if(!goal&&current.seq-row.seq>15 || goal&&current.seq-row.seq>9)return null;
  return <div className={"kg-decision "+(goal?"good":"denied")} aria-label="Вид сверху на линию ворот">
    <svg viewBox="0 0 218 144" aria-hidden="true">
     <defs><pattern id="twine" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M4 0H0V4" stroke="#506782" fill="none" opacity=".55"/></pattern></defs>
     <path d="M40 47a69 69 0 0 0 138 0" fill="#bad7eb" stroke="#cf5061"/>
     <path d="M74 47Q73 8 109 8T144 47" fill="url(#twine)" stroke="#ae2137" strokeWidth="3"/>
     <path d="M0 47H218" stroke="#d62c42" strokeWidth="2.3"/>
     {keeper&&<g transform={"translate("+X(keeper.z)+" "+Y(keeper.x)+")"}><rect x="-24" y="-7" width="48" height="14" rx="6" fill="#536679" stroke="#fbfcff" strokeWidth="2"/><circle r="8" fill="#25364d" stroke="#fff" strokeWidth="2"/></g>}
     {spill&&<path d={"M"+dotX+" "+dotY+"l"+(spill.z*36)+" "+(-side*spill.x*36)} stroke="#324765" strokeWidth="2.5" strokeDasharray="4 3"/>}
     <circle cx={dotX} cy={dotY} r="7" stroke="#fff" strokeWidth="2" fill="#101620"/>
    </svg>
    <div>{goal?"Гол · за линией":spill?"Отбил в сторону":"Шайба у вратаря"}</div>
  </div>
}
function clock(s:Sample){
  const remaining=Math.ceil(Math.max(0,(s.period>3?3900:s.period*1200)-s.time));
  return Math.floor(remaining/60)+":"+String(remaining%60).padStart(2,"0");
}

function Rink({s,teams}:{s:Sample;teams:Team[]}){
  const p=s.frame.puck;
  return <svg viewBox="-315 -142 630 284" role="img" aria-label="Тактическая схема матча">
    <defs>
      <linearGradient id="sheet" x1="0" x2="0" y1="0" y2="1">
        <stop stopColor="#f4f8fc"/><stop offset="1" stopColor="#c6d6e7"/>
      </linearGradient>
      <pattern id="grid" width="17" height="17" patternUnits="userSpaceOnUse"><path d="M17 0H0V17" stroke="#546986" opacity=".09" fill="none"/></pattern>
    </defs>
    <rect x="-305" y="-132" width="610" height="264" rx="85" fill="url(#sheet)" stroke="#7690a9" strokeWidth="4"/>
    <rect x="-305" y="-132" width="610" height="264" rx="85" fill="url(#grid)"/>
    <g stroke="#c64962" fill="none" opacity=".68">
      <path d="M0 -132V132" strokeWidth="3" strokeDasharray="4 1"/>
      <circle r="45" stroke="#386cab"/>
      {[-1,1].map(side=><g key={side} transform={"scale("+side+" 1)"}>
        <path d="M77 -132V132" strokeWidth="3" stroke="#3167b5"/>
        <path d="M260 -117V117"/>
        <path d="M260 -18A18 18 0 0 0 260 18Z" fill="#9dc2e3"/>
        <path d="M260 -10h7q8 10 0 20h-7" strokeWidth="2"/>
        {[-69,69].map(z=><g key={z} transform={"translate(205 "+z+")"}><circle r="45"/><circle r="3" fill="#c64962"/><path d="M-11 -5h6v-8M-11 5h6v8M11 -5H5v-8M11 5H5v8"/><circle cx="-143" r="3" fill="#c64962"/></g>)}
      </g>)}
    </g>
    <image href={mark(teams[0])} x="-40" y="-40" width="80" height="80" opacity=".32"/>
    {s.frame.bodies.map(b=>{
      const player=teams[b.side].players.find(x=>x.id===b.id);
      const carrier=s.frame.carrierId===b.id;
      const color=teams[b.side].color;
      return <g key={b.id} className="dot" style={{transform:"translate("+b.x*10+"px,"+b.z*10+"px)"}}>
        {carrier && <circle r="15" stroke="#bd8018" fill="#ffbf3b" fillOpacity=".42" strokeWidth="1.6"/>}
        <circle cy="1" r="10.6" fill="#172030" opacity=".3"/>
        <circle r="10" fill={b.side?"#fff":color} stroke={b.side?color:"#fff"} strokeWidth="1.7"/>
        <text textAnchor="middle" y="3.3" fontSize="9.4" fontWeight="800" fill={b.side?"#161720":"#fff"}>{player?.number}</text>
      </g>
    })}
    <circle className="dot" r="4.3" fill="#11111a" stroke="#ffcd5f" strokeWidth="1.5" style={{transform:"translate("+p.x*10+"px,"+p.z*10+"px)"}}/>
  </svg>
}

const modes=[
  [1,"Только голы","Все голевые атаки, голы и празднования."],
  [2,"Опасные моменты","Плюс выходы на ворота, подставления и сложные сейвы."],
  [3,"Расширенный обзор","Плюс позиционные атаки, обычные броски и блоки."],
  [4,"Все события","Плюс борьба на пятаке, удаления и силовые приёмы."]
] as const;
function stream(home:Team,away:Team,seed:number){
  const source=new KeyPlays(createClubMatch(home,away,seed,false,false));
  const first=source.next();
  return {source,first};
}
export default function KeyMatch({home,away,seed,again}:{home:Team;away:Team;seed:number;again:()=>void}){
  const [{source,first}]=useState(()=>stream(home,away,seed));
  const [live,draw]=useState(first);
  const [replay,replayAt]=useState<{clip:Sample[];at:number;resume:boolean}>();
  const s=replay?.clip[replay.at]??live;
  const teams=source.match.teams;
  const [speed,pace]=useState(48);
  const nextIceTick=useRef(0);
  // Keep the 100 ms physics step intact. Match the camera feed, animation
  // clocks and shot interpolation when presenting live play at normal speed.
  const iceStepMs=replay||s.frame.stoppage?100:92;
  const [running,play]=useState(false);
  const [seek,skip]=useState(false);
  const [bench,openBench]=useState(false);
  const [frequency,choose]=useState<Frequency>(2);
  const [list,showList]=useState(false);
  const picker=useRef<HTMLDivElement>(null);
  const chooseMode=(mode:Frequency)=>{
    source.setFrequency(mode);choose(mode);showList(false);
    picker.current?.querySelector("button")?.focus();
  };
  useEffect(()=>{
    if(!list)return;
    const outside=(e:PointerEvent)=>{if(!picker.current?.contains(e.target as Node))showList(false)};
    const escape=(e:KeyboardEvent)=>{if(e.key==="Escape"){showList(false);picker.current?.querySelector("button")?.focus()}};
    document.addEventListener("pointerdown",outside);document.addEventListener("keydown",escape);
    return ()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape)}
  },[list]);
  const [accepted,setDecision]=useState(-1000);
  const resume=useRef(false);
  const edit=()=>{resume.current=running;play(false);skip(false);openBench(true)};
  const close=(ok:boolean)=>{
    if(ok)setDecision(source.nextDecision);
    openBench(false);play(resume.current&&!document.hidden);
  };
  const [full,expand]=useState(false);
  const [failed,unavailable]=useState(false);
  const [started,mount]=useState(false);
  const [ready,setReady]=useState(false);
  const [camera,angle]=useState<"close"|"broadcast">("close");
  const ack=useRef(-1);
  const controls=useRef<HTMLDivElement>(null);
  const [log,setLog]=useState<Sample[]>([]);
  const [lastBadge,showBadge]=useState<Sample>();
  const badge=replay?replay.clip.slice(0,replay.at+1).reverse().find(x=>x.event):lastBadge;
  const returnToGame=()=>{play(replay?.resume??false);replayAt(undefined)};
  const replayClip=(clip:Sample[])=>{
    if(!clip.length || failed)return;
    ack.current=-1;setReady(false);skip(false);
    replayAt({clip,at:0,resume:running});play(true);
  };
  const theatre=s.show && !failed;
  const label=(sample:Sample)=>teams.flatMap(t=>t.players).find(p=>p.id===sample.actor)?.name;
  useEffect(()=>{
    const onFull=()=>expand(!!document.fullscreenElement);
    const onHidden=()=>{if(document.hidden)play(false)};
    document.addEventListener("fullscreenchange",onFull);
    document.addEventListener("visibilitychange",onHidden);
    return ()=>{document.removeEventListener("fullscreenchange",onFull);document.removeEventListener("visibilitychange",onHidden)};
  },[]);
  useLayoutEffect(()=>{
    if(!running || s.final){nextIceTick.current=0;return}
    const advance=()=>{
      if(replay){
        if(replay.at+1>=replay.clip.length || failed)return returnToGame();
        replayAt({...replay,at:replay.at+1});
        return;
      }
      let next=s;
      const count=theatre?1:seek?150:Math.ceil(speed/2);
      for(let i=0;i<count;i++){
        next=source.next();
        if(next.show||next.pause||next.final)break;
      }
      if(next.show){
        if(!s.show){mount(true);setReady(false);showBadge(undefined)}
        skip(false);
      }
      if(next.event){
        showBadge(next);
        setLog(l=>[next,...l]);
      }
      if(next.final || next.pause){play(false);skip(false)}
      draw(next);
    };
    // Keep a deadline across ticks. A delayed commit must not add another
    // full frame of GPU work before the next timer is armed. Limit catch-up
    // after a stall and require the current sample to have been rendered.
    const tick=()=>{
      if(!theatre){advance();return}
      if(ack.current!==s.seq){timer=window.setTimeout(tick,10);return}
      flushSync(advance);
    };
    const now=performance.now();
    nextIceTick.current=theatre?Math.max(now+iceStepMs*.45,Math.min(now+iceStepMs,(nextIceTick.current||now)+iceStepMs)):0;
    let timer=window.setTimeout(tick,theatre?nextIceTick.current-now:seek?8:50);
    return ()=>window.clearTimeout(timer);
  },[s,running,speed,theatre,seek,source,replay,failed,iceStepMs]);
  const end=s.final||s.pause&&!running;
  const board=!theatre || !ready || end;
  const leader=s.score[1]>s.score[0]?1:0;
  const who=s.frame.bodies.find(b=>b.id===s.frame.carrierId);
  const player=who && teams[who.side].players.find(p=>p.id===who.id);
  return <div ref={controls} className={"keygame "+(board?"flat":"live")} data-phase={replay?"replay":s.final?"final":s.pause?"break":theatre?"ice":"tactics"} data-tick={s.seq} data-score={s.score.join("-")}>
    {bench&&<KeyBench source={source} s={s} close={close} logo={mark(teams[0])}/>}
    {started&&!failed&&<div className="arena-wrap" style={{visibility:board?"hidden":"visible"}}>
      <Arena home={teams[0]} away={teams[1]} running={running} visible={theatre&&!end}
        camera={camera} spatial={s.frame} height="100%" cutEnd={s.attackEnd} sequence={s.seq} playback={100/iceStepMs}
        presented={n=>{ack.current=n;if(!ready)setReady(true)}} onFailure={()=>unavailable(true)}
        scoreboard={{home:s.score[0],away:s.score[1],clock:clock(s),period:"P"+s.period}}/>
    </div>}
    <header>
      <div className="kg-score">{[1,0].map(side=><div key={side}><img src={mark(teams[side])}/><b>{teams[side].id}</b><strong>{s.score[side]}</strong></div>)}
        <span>{s.final?"ИТОГ":s.period===4?"ОТ":s.period+" ПЕР."} <b>{s.final?"":clock(s)}</b></span>
      </div>
      {!s.final&&!replay&&<div className="kg-picker" ref={picker}>
        <button className="kg-choice" aria-expanded={list} aria-label="Частота показа моментов" onClick={()=>showList(!list)}>
          <Clapperboard/><span>{modes[frequency-1][1]}</span><ChevronDown/>
        </button>
        {list&&<div className="kg-options" role="group" aria-label="Моменты в 3D">
          <small>Что показывать в 3D</small>
          {modes.map(([id,name,detail])=><button key={id} aria-pressed={id===frequency} onClick={()=>chooseMode(id)}>
            <span className="kg-level">{[1,2,3,4].map(v=><i key={v} style={{height:4+4*v,opacity:v<=id?1:.18}}/>)}</span>
            <span>{name}<em>{detail}</em></span>{id===frequency&&<Check/>}
          </button>)}
          <p>Остальное пройдёт на схеме. Смена режима не прерывает текущий эпизод.</p>
        </div>}
      </div>}
      <div className="kg-mode"><i/>{s.final?"Матч завершён":s.pause&&!running?"Перерыв":theatre?ready?replay?"Повтор · 3D":"В эфире · 3D":"Подготовка арены":failed?"Тактика · 2D":"Тактическая симуляция"}</div>
    </header>
    {!board&&badge&&s.seq-badge.seq<25&&<Decision row={badge} current={s}/>}
    {board?<main>
      <section>
        <div className="kg-title"><div><small>{s.final?s.event==="shootout"?"Победитель по буллитам":"Победитель":!s.seq?"Ключевые моменты":s.pause&&!running?"Перерыв":"Трансляция"}</small>
          <h1>{s.final?teams[leader].name:!s.seq?teams[1].name+" — "+teams[0].name:s.pause&&!running?"Итоги периода":s.frame.stoppage?"Остановка игры":Math.abs(s.frame.puck.x)<8?"Средняя зона":"Игра в зоне"}</h1></div>
          {player&&!end&&<b className="kg-player">{teams[who!.side].id} · #{player.number}</b>}
        </div>
        <Rink s={s} teams={teams}/>
        <div className="kg-teamline">{[1,0].map(id=><b key={id}><img src={mark(teams[id])}/>{teams[id].name}</b>)}</div>
      </section>
      <aside>
        <h2>Статистика матча</h2>
        {([["Броски в створ",s.shots],["Ожидаемые голы",s.xg]] as const).map(([name,v])=><div className="kg-stat" key={name}>
          <div><b>{name==="Броски в створ"?v[1]:v[1].toFixed(2)}</b>{name}<b>{name==="Броски в створ"?v[0]:v[0].toFixed(2)}</b></div>
          <div className="kg-bars">{[1,0].map(id=><i key={id} style={{flex:v[0]+v[1]?v[id]:1,background:teams[id].color}}/>)}</div>
        </div>)}
        <h2>Ключевые моменты</h2>
        <div className="kg-log">{log.length===0&&<p>{modes[frequency-1][1]} · 3D на скорости 1×. {frequency===1?"Если голов не будет, матч пройдёт на схеме.":"Остальная игра пройдёт на схеме."}</p>}
        {log.map(row=>{
          const clip=source.clips.get(row.seq);
          const canView=!!clip && !theatre && !failed;
          return <button key={row.seq} disabled={!canView} title={canView?"Смотреть повтор":undefined}
            className={row.event==="goal"?"scored":""} onClick={()=>clip&&replayClip(clip)}>
            <time>{row.period===4?"ОТ":row.period+"П"} · {clock(row)}</time>
            <span>{eventTitle(row)}<b>{label(row)}</b></span>
            {row.event==="goal"&&<strong>{row.score[1]} : {row.score[0]}</strong>}
            {canView&&<Play/>}
          </button>
        })}</div>
      </aside>
    </main>:badge&&s.seq-badge.seq<33?<div className={"kg-badge kg-"+badge.event}><small>{eventTitle(badge)}</small><strong>{label(badge)}</strong></div>:null}
    <footer>
      {s.final?<button className="kg-primary" onClick={again}><RotateCcw/>Ещё матч</button>:<button className="kg-primary" onClick={()=>play(!running)}>{running?<Pause/>:<Play/>}{running?"Пауза":s.pause?"Следующий период":s.seq?"Продолжить":"Начать матч"}</button>}
      {!s.final&&!replay&&source.canCoach&&<button className="kg-coach" onClick={edit}><SlidersHorizontal/>Пульт</button>}
      {!s.final&&!theatre&&!s.pause&&<button disabled={seek} onClick={()=>{skip(true);play(true)}}><SkipForward/>{seek?"Поиск…":"К моменту"}</button>}
      {!s.final&&theatre&&<button onClick={()=>angle(camera==="close"?"broadcast":"close")}>{camera==="close"?"Крупный план":"Трансляция"}<ArrowRight/></button>}
      {replay&&<button className="back-live" onClick={returnToGame}>К матчу</button>}
      <div className="kg-space"/>
      {source.frequency!==frequency&&!replay&&<span className="kg-queued">Со следующего эпизода</span>}
      {!s.final&&!replay&&<span className="kg-order">{accepted>s.seq?"План передан · "+Math.ceil((accepted-s.seq)/10)+" с":source.match.pullGoalie[0]?"Пустые ворота":teams[0].id+" · "+teams[0].tactics.forecheck}</span>}
      {!theatre&&!s.final&&<label>Скорость схемы<select value={speed} onChange={e=>pace(+e.target.value)}>{[12,24,48,96].map(v=><option key={v} value={v}>{v}×</option>)}</select></label>}
      {s.final&&<b>{source.totals.clips} эпизодов · {(100*source.totals.sim/(s.seq+1)).toFixed(1)}% матча на схеме</b>}
      <button aria-label="Полный экран" onClick={()=>full?document.exitFullscreen():controls.current?.requestFullscreen()}>{full?<Minimize/>:<Maximize/>}</button>
    </footer>
  </div>
}
