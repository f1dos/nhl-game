import {embeddedMarks} from '../engine/worldMarks';
import {useEffect,useLayoutEffect,useMemo,useState,useRef} from "react";
import {flushSync} from "react-dom";
import {Clapperboard, ChevronDown, Check, SlidersHorizontal, Pause, Play, SkipForward, RotateCcw, Maximize, Minimize, ArrowRight} from "lucide-react";
import type {SpatialMatch} from "../engine/spatialMatch";
import {CAMERA_MODES,type CameraMode} from "./cameraModes";
import {BreakTalk, MatchSplits} from "./PlayReport";
import {useMatchText} from "./playLanguage";
import {familyName} from "../engine/familyName";
import {KeyPlays,replayForEvent,type Frequency,type Sample,type Play as Action} from "../engine/keyPlays";
import type {Team} from "../engine/types";
import logos from "../assets/scoreboard-crests.json";
import {Component,lazy,Suspense,type ReactNode} from "react";
const Arena = lazy(()=>import("./MatchArena3D"));
import KeyBench from "./KeyBench";
import ShootoutRecap from "./Shootout";
import PeriodAdvice from "./PeriodAdvice";
import type {TransitionPlan} from "../engine/transition";
import {ArenaLoading,useArenaLoading} from "./ArenaLoading";
import {RINK} from "../engine/rink";

const mark=(team:Team)=>logos[team.id as keyof typeof logos]??embeddedMarks[team.id]??team.logoUrl;

// Keep the game and its result if the optional WebGL chunk cannot load.
class ArenaBoundary extends Component<{children:ReactNode;failed:()=>void}>{
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true}}
  componentDidCatch(){this.props.failed()}
  render(){return this.state.failed?null:this.props.children}
}
const labels:Record<Action,string>={"stick-break":"Сломанная клюшка",fight:"Драка · по 5 минут",penalty:"Удаление",block:"Блокированный бросок",shot:"Бросок",hit:"Силовой приём",battle:"Борьба на пятаке",goal:"Гол",rush:"Выход на ворота",tip:"Подставление",review:"Видеопросмотр",overturned:"Гол отменён · помеха вратарю",save:"Сейв",shootout:"Победа по буллитам"};
function eventTitle(row:Sample){
  if(row.event==="battle" && row.frame.duel?.zone==="boards")return "Борьба у борта";
  if(row.event==="penalty")return row.frame.stoppage?.infraction==="holding"?"2 мин · задержка":"2 мин · грубость";
  if(row.event==="save")return row.frame.cues.find(c=>c.kind==="save")?.saveOutcome==="rebound"?"Сейв · отскок":"Сейв · фиксация";
  return labels[row.event!];
}
function Decision({row,current,ru}:{row:Sample;current:Sample;ru:boolean}){
  const t=useMatchText(ru);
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
  return <div className={"kg-decision "+(goal?"good":"denied")} aria-label={t("Вид сверху на линию ворот")}>
    <svg viewBox="0 0 218 144" aria-hidden="true">
     <defs><pattern id="twine" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M4 0H0V4" stroke="#506782" fill="none" opacity=".55"/></pattern></defs>
     <path d="M40 47a69 69 0 0 0 138 0" fill="#bad7eb" stroke="#cf5061"/>
     <path d="M74 47Q73 8 109 8T144 47" fill="url(#twine)" stroke="#ae2137" strokeWidth="3"/>
     <path d="M0 47H218" stroke="#d62c42" strokeWidth="2.3"/>
     {keeper&&<g transform={"translate("+X(keeper.z)+" "+Y(keeper.x)+")"}><rect x="-24" y="-7" width="48" height="14" rx="6" fill="#536679" stroke="#fbfcff" strokeWidth="2"/><circle r="8" fill="#25364d" stroke="#fff" strokeWidth="2"/></g>}
     {spill&&<path d={"M"+dotX+" "+dotY+"l"+(spill.z*36)+" "+(-side*spill.x*36)} stroke="#324765" strokeWidth="2.5" strokeDasharray="4 3"/>}
     <circle cx={dotX} cy={dotY} r="7" stroke="#fff" strokeWidth="2" fill="#101620"/>
    </svg>
    <div>{goal?t("Гол · за линией"):spill?t("Отбил в сторону"):t("Шайба у вратаря")}</div>
  </div>
}
function clock(s:Sample){
  const remaining=Math.ceil(Math.max(0,(s.period>3?s.overtimeEnd??3900:s.period*1200)-s.time));
  return Math.floor(remaining/60)+":"+String(remaining%60).padStart(2,"0");
}

// Keep the clock counting down on air, but use elapsed time in the log
// so the same shot has the same timestamp as in the post-game report.
function playTime(s:Sample){
  const elapsed=Math.max(0,Math.round(s.time)-(s.period-1)*1200);
  return Math.floor(elapsed/60)+":"+String(elapsed%60).padStart(2,"0");
}

function Rink({s,teams,ru}:{s:Sample;teams:Team[];ru:boolean}){
  const t=useMatchText(ru);
  const p=s.frame.puck;
  return <svg viewBox="-315 -142 630 284" role="img" aria-label={t("Тактическая схема матча")}>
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
      return <g key={b.id} className="kg-dot" style={{transform:"translate("+b.x*10+"px,"+b.z*10+"px)"}}>
        {carrier && <circle r="15" stroke="#bd8018" fill="#ffbf3b" fillOpacity=".42" strokeWidth="1.6"/>}
        <circle cy="1" r="10.6" fill="#172030" opacity=".3"/>
        <circle r="10" fill={b.side?"#fff":color} stroke={b.side?color:"#fff"} strokeWidth="1.7"/>
        <text textAnchor="middle" y="3.3" fontSize="9.4" fontWeight="800" fill={b.side?"#161720":"#fff"} stroke={b.side?"none":"#1c2035bb"} strokeWidth="1.7" paintOrder="stroke">{player?.number}</text>
      </g>
    })}
    <circle className="kg-dot" r="4.3" fill="#11111a" stroke="#ffcd5f" strokeWidth="1.5" style={{transform:"translate("+p.x*10+"px,"+p.z*10+"px)"}}/>
  </svg>
}

import {modes,highlightPreference,rememberFrequency} from "./HighlightChoice";
export default function KeyMatch({createMatch,side=0,ru=true,again,error,finishLabel}:{
    createMatch:()=>SpatialMatch;side?:0|1;ru?:boolean;again:(match:SpatialMatch)=>void;error?:string;finishLabel?:string
}){
  const t=useMatchText(ru);
  const [{source,first}]=useState(()=>{
    const source=new KeyPlays(createMatch());
    source.setFrequency(highlightPreference());
    return {source,first:source.next()};
  });
  const match=source.match;
  const [skipping,skipPeriod]=useState(false);
  const [periods,record]=useState<Sample[]>([]);
  const [live,draw]=useState(first);
  const [replay,replayAt]=useState<{clip:Sample[];at:number;resume:boolean}>();
  const s=replay?.clip[replay.at]??live;
  const teams=source.match.teams;
  const roster=useMemo(()=>new Map(teams.flatMap(team=>team.players.map(player=>
    [player.id,{player,team}] as const))),[teams]);
  const [speed,pace]=useState(48);
  const nextIceTick=useRef(0);
  // Keep the 100 ms physics step intact. Match the camera feed, animation
  // clocks and shot interpolation when presenting live play at normal speed.
  const iceStepMs=100;
  const [running,play]=useState(false);
  const [seek,skip]=useState(false);
  const [bench,openBench]=useState(false);
  const [proposal,suggest]=useState<TransitionPlan>();
  const [frequency,choose]=useState<Frequency>(source.frequency);
  const [list,showList]=useState(false);
  const picker=useRef<HTMLDivElement>(null);
  const chooseMode=(mode:Frequency)=>{
    source.setFrequency(mode);rememberFrequency(mode);choose(mode);showList(false);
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
  const timeout=source.match.calledTimeout(side);
  const resume=useRef(false);
  const edit=()=>{resume.current=running;play(false);skip(false);openBench(true)};
  const close=(ok:boolean)=>{
    if(ok)setDecision(source.nextDecision);
    suggest(undefined);openBench(false);play(resume.current&&!document.hidden);
  };
  const [full,expand]=useState(false);
  const [failed,unavailable]=useState(false);
  const [started,setStarted]=useState(false);
  const arena=useArenaLoading();
  const [ready,setReady]=useState(false);
  const [camera,angle]=useState<CameraMode>("broadcast");
  const ack=useRef(-1);
  const controls=useRef<HTMLDivElement>(null);
  const [log,setLog]=useState<Sample[]>([]);
  const [filter,setFilter]=useState<"goals"|"wall">();
  const wallPlays=useMemo(()=>log.filter(row=>row.wallReplay),[log]);
  const logged=filter==="wall"?wallPlays:filter==="goals"?log.filter(row=>row.event==="goal"||row.event==="shootout"):log;
  const title=(row:Sample)=>row.wallReplay?(ru?"Стенка · бросок":"Give-and-go · shot"):t(eventTitle(row));
  const [lastBadge,showBadge]=useState<Sample>();
  const badge=replay?replay.clip.slice(0,replay.at+1).reverse().find(x=>x.event):lastBadge;
  const returnToGame=()=>{play(replay?.resume??false);replayAt(undefined)};
  const replayClip=(clip:Sample[])=>{
    if(!clip.length || failed || skipping)return;
    ack.current=-1;setReady(false);skip(false);
    replayAt({clip,at:0,resume:running});play(true);
  };
  // All ways to begin play (including Space, seek and skip) must wait at
  // the opening sample. Keep the same arena mounted across every cut.
  const startRequested=running || skipping;
  useLayoutEffect(()=>{if(startRequested)setStarted(true);},[startRequested]);
  const loading=(startRequested || started) && !failed && !arena.done;
  const theatre=arena.done && s.show && !failed && !skipping && !s.final && !s.pause;
  const overtime=(period:number)=>(period>4?String(period-3):"")+t("ОТ");
  const manpower=[0,1].map(side=>s.frame.bodies.filter(b=>b.side===side&&!b.goalie).length);
  const penalty=s.frame.penaltyBox.reduce((left,p)=>p.coincidental?left:Math.min(left,p.until-s.time),Infinity);
  const label=(sample:Sample)=>{
    if(sample.wallReplay){
      const wing=roster.get(sample.wallReplay.wing)?.player;
      const shooter=roster.get(sample.actor??"")?.player;
      if(wing && shooter)return familyName(shooter.name)+" → "+familyName(wing.name)+" → "+familyName(shooter.name);
    }
    const duel=sample.frame.duel;
    if(sample.event==="battle" && duel){
      const a=roster.get(duel.inside)?.player,b=roster.get(duel.outside)?.player;
      if(a && b)return familyName(a.name)+" · "+familyName(b.name);
    }
    const fight=sample.frame.stoppage?.fight;
    if(sample.event==="fight" && fight)
      return [fight.a,fight.b].map(id=>roster.get(id)?.player.name).filter(Boolean).join("  /  ");
    return roster.get(sample.actor??"")?.player.name;
  };
  useEffect(()=>{
    const onFull=()=>expand(!!document.fullscreenElement);
    const onHidden=()=>{if(document.hidden){play(false);skipPeriod(false)}};
    document.addEventListener("fullscreenchange",onFull);
    document.addEventListener("visibilitychange",onHidden);
    return ()=>{document.removeEventListener("fullscreenchange",onFull);document.removeEventListener("visibilitychange",onHidden)};
  },[]);
  useLayoutEffect(()=>{
    if(loading || (!running&&!skipping) || s.final){nextIceTick.current=0;return}
    const advance=()=>{
      if(skipping){
        const events:Sample[]=[];
        let next=s;
        const stopAt=performance.now()+12;
        do {
          next=source.next();
          if(next.event)events.unshift(next);
        }while(!next.pause&&!next.final&&performance.now()<stopAt);
        if(events.length)setLog(l=>[...events,...l]);
        if(next.pause||next.final){
          record(previous=>[...previous,next]);
          skipPeriod(false);play(false);
        }
        draw(next);
        return;
      }
      if(replay){
        if(replay.at+1>=replay.clip.length || failed)return returnToGame();
        replayAt({...replay,at:replay.at+1});
        return;
      }
      let next=s;
      // One career step advances .2 game seconds. At 50 ms a tick, the
      // tactical board used to run at double the selected clock speed.
      const count=theatre?1:seek?150:speed/4;
      for(let i=0;i<count;i++){
        next=source.next();
        if(next.show||next.event||next.pause||next.final)break;
      }
      if(next.show){
        if(!s.show){setReady(false);showBadge(undefined)}
        skip(false);
      }
      if(next.event){
        showBadge(next);
        setLog(l=>[next,...l]);
      }
      if(next.final || next.pause){record(previous=>[...previous,next]);play(false);skip(false)}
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
    let timer=window.setTimeout(tick,theatre?nextIceTick.current-now:skipping?0:seek?8:50);
    return ()=>window.clearTimeout(timer);
  },[s,running,speed,theatre,seek,source,replay,failed,iceStepMs,skipping,loading]);
  useEffect(()=>{
    function key(e:KeyboardEvent){
      if(loading||bench||list||skipping||e.repeat||e.altKey||e.ctrlKey||e.metaKey||/^(INPUT|SELECT|TEXTAREA)$/.test((e.target as HTMLElement)?.tagName))return;
      if(e.key==="Escape"&&replay)return returnToGame();
      if(e.code==="Space"&&!s.final&&(e.target as HTMLElement)?.tagName!=="BUTTON"){e.preventDefault();play(v=>!v)}
      const preset = CAMERA_MODES[Number(e.key) - 1];
      if (preset) angle(preset.value);
    }
    window.addEventListener("keydown",key);
    return ()=>window.removeEventListener("keydown",key);
  },[bench,list,skipping,s.final,replay,loading]);
  const end=s.final||s.pause&&!running;
  const board=!theatre || !ready || end;
  const leader=s.score[1]>s.score[0]?1:0;
  const who=s.frame.bodies.find(b=>b.id===s.frame.carrierId);
  const player=who && roster.get(who.id)?.player;
  return <div ref={controls} data-loading={loading} className={"keygame "+(board?"flat":"live")} data-phase={loading?"loading":replay?"replay":s.final?"final":s.pause?"break":theatre?"ice":"tactics"} data-tick={s.seq} data-score={s.score.join("-")}>
    {bench&&<KeyBench proposal={proposal} source={source} s={s} side={side} ru={ru} close={close} logo={mark(teams[side])}/>}
    {loading&&<ArenaLoading home={teams[0]} away={teams[1]} ru={ru} percent={arena.percent}/>}
    {/* Render the opening pose once behind the loader. It must not
        acknowledge a live sample, play audio or run the 3D loop. */}
    {started&&!failed&&<div className="kg-arena" style={{visibility:board?"hidden":"visible"}}>
      <ArenaBoundary failed={()=>unavailable(true)}><Suspense fallback={null}><Arena home={teams[0]} away={teams[1]} running={theatre&&running} visible={theatre || (loading && arena.percent<100)}
        language={ru?"ru":"en"} camera={camera} spatial={s.frame} height="100%" cutEnd={s.attackEnd} sequence={s.seq} playback={100/iceStepMs}
        onProgress={arena.report} presented={theatre?n=>{ack.current=n;if(!ready)setReady(true)}:undefined} onFailure={()=>unavailable(true)}
        scoreboard={{home:s.score[0],away:s.score[1],clock:clock(s),period:s.period>=4?overtime(s.period):"P"+s.period}}/></Suspense></ArenaBoundary>
    </div>}
    <header>
      <div className="kg-score">{[1,0].map(side=><div key={side} style={{background:`linear-gradient(108deg,${teams[side].color},${teams[side].color}77)`}}><img src={mark(teams[side])}/><b>{teams[side].id}</b><strong>{s.score[side]}</strong></div>)}
        <span>{s.final?t("ИТОГ"):s.period>=4?overtime(s.period):s.period+t(" ПЕР.")} <b>{s.final?"":clock(s)}</b></span>
      </div>
      {!s.final&&!replay&&<div className="kg-picker" ref={picker}>
        <button className="kg-choice" aria-expanded={list} aria-label={t("Частота показа моментов")} onClick={()=>showList(!list)}>
          <Clapperboard/><span>{t(modes[frequency-1][1])}</span><ChevronDown/>
        </button>
        {list&&<div className="kg-options" role="group" aria-label={t("Моменты в 3D")}>
          <small>{t("Что показывать в 3D")}</small>
          {modes.map(([id,name,detail])=><button key={id} aria-pressed={id===frequency} onClick={()=>chooseMode(id)}>
            <span className="kg-level">{[1,2,3,4].map(v=><i key={v} style={{height:4+4*v,opacity:v<=id?1:.18}}/>)}</span>
            <span>{t(name)}<em>{t(detail)}</em></span>{id===frequency&&<Check/>}
          </button>)}
          <p>{t("Остальное пройдёт на схеме. Смена режима не прерывает текущий эпизод.")}</p>
        </div>}
      </div>}
      {!s.final&&manpower[0]!==manpower[1]&&<b className="kg-power">{manpower[1]} × {manpower[0]} {Number.isFinite(penalty)&&new Date(Math.max(0,Math.ceil(penalty))*1000).toISOString().slice(14,19)}</b>}<div className="kg-mode"><i/>{s.final?t("Матч завершён"):s.pause&&!running?t("Перерыв"):theatre?ready?replay?t("Повтор · 3D"):t("В эфире · 3D"):t("Подготовка арены"):failed?t("Тактика · 2D"):t("Тактическая симуляция")}</div>
    </header>
    {!board&&badge&&s.seq-badge.seq<25&&<Decision ru={ru} row={badge} current={s}/>}
    {board?<main>
      <section>
        <div className="kg-title"><div><small>{s.final?s.event==="shootout"?t("Победитель по буллитам"):t("Победитель"):!s.seq?t("Ключевые моменты"):s.pause&&!running?t("Перерыв"):t("Трансляция")}</small>
          <h1>{s.final?teams[leader].name:!s.seq?teams[1].name+" — "+teams[0].name:s.pause&&!running?t("Итоги периода"):s.frame.stoppage?t("Остановка игры"):Math.abs(s.frame.puck.x)<8?t("Средняя зона"):t("Игра в зоне")}</h1></div>
          {player&&!end&&<b className="kg-player">{teams[who!.side].id} · #{player.number}</b>}
        </div>
        {end?<MatchSplits periods={periods} teams={teams} ru={ru}/>:<Rink ru={ru} s={s} teams={teams}/>}
        {s.final&&match.result.shootout&&<ShootoutRecap series={match.result.shootout} home={teams[0].id} away={teams[1].id} ru={ru}/>}
        {s.pause&&!running&&!s.final&&!replay&&<PeriodAdvice periods={periods} side={side} team={teams[side].id}
          plan={teams[side].tactics.transition} ru={ru} review={change=>{suggest(change);edit()}}/>}
        {s.pause&&!running&&!s.final&&<BreakTalk key={s.period} match={match} side={side} ru={ru}/>}
        {error&&<p role="alert">{error}</p>}
        <div className="kg-teamline">{[1,0].map(id=><b key={id}><img src={mark(teams[id])}/>{teams[id].name}</b>)}</div>
      </section>
      <aside>
        <h2>{t("Статистика матча")}</h2>
        {([[t("Броски в створ"),s.shots],[t("Ожидаемые голы"),s.xg]] as const).map(([name,v])=><div className="kg-stat" key={name}>
          <div><b>{name===t("Броски в створ")?v[1]:v[1].toFixed(2)}</b>{name}<b>{name===t("Броски в створ")?v[0]:v[0].toFixed(2)}</b></div>
          <div className="kg-bars">{[1,0].map(id=><i key={id} style={{flex:v[0]+v[1]?v[id]:1,background:teams[id].color}}/>)}</div>
        </div>)}
        {s.specialTeams&&<div className="kg-special">
          <div><b>{s.specialTeams.pp[1]} / {s.specialTeams.ppo[1]}</b>
            <span>{ru?"Большинство":"Power play"}</span><b>{s.specialTeams.pp[0]} / {s.specialTeams.ppo[0]}</b></div>
          <div><b>{s.specialTeams.pim[1]}</b>
            <span>{ru?"Штраф, мин":"Penalty minutes"}</span><b>{s.specialTeams.pim[0]}</b></div>
        </div>}
        <div className="kg-log-head">
          <h2>{t("Ключевые моменты")}</h2>
          {log.length>0&&<div className="kg-log-filters">
            {wallPlays.length>0&&<button className="kg-wall-filter" aria-pressed={filter==="wall"} onClick={()=>setFilter(filter==="wall"?undefined:"wall")}>{ru?"Стенки":"Give-and-go"} · {wallPlays.length}</button>}
            <button aria-pressed={filter==="goals"} onClick={()=>setFilter(filter==="goals"?undefined:"goals")}>{ru?"Голы":"Goals"} · {s.score[0]+s.score[1]}</button>
          </div>}
        </div>
        <div className="kg-log">{log.length===0&&<p>{t(modes[frequency-1][1])}{t(" · 3D на скорости 1×. ")}{frequency===1?t("Если голов не будет, матч пройдёт на схеме."):t("Остальная игра пройдёт на схеме.")}</p>}
        {!!log.length&&!logged.length&&<p>{ru?"Заброшенных шайб пока нет.":"No goals yet."}</p>}
        {logged.map(row=>{
          const clip=source.clips.get(row.seq);
          const canView=!!clip && !theatre && !failed && !skipping;
          const team=roster.get(row.actor??"")?.team;
          return <button key={row.seq} disabled={!canView} title={canView?t("Смотреть повтор"):undefined}
            className={row.event==="goal"?"scored":""} onClick={()=>clip&&replayClip(replayForEvent(clip,row))}>
            <time>{team&&<img src={mark(team)} alt={team.id}/>}{row.event==="shootout"?(ru?"БУЛ":"SO"):
              (row.period>=4?overtime(row.period):ru?row.period+"П":"P"+row.period)+" · "+playTime(row)}</time>
            <span>{title(row)}<b>{label(row)}</b></span>
            {(row.event==="goal"||row.event==="shootout")&&<strong>{row.score[1]} : {row.score[0]}</strong>}
            {canView&&<Play/>}
          </button>
        })}</div>
      </aside>
    </main>:badge&&s.seq-badge.seq<33?<div className={"kg-badge kg-"+badge.event}><small>{title(badge)}</small><strong>{label(badge)}</strong></div>:null}
    <footer>
      {skipping?<button className="kg-primary" onClick={()=>{skipPeriod(false);play(false)}}><Pause/>{t("Остановить")}</button>:s.final?<button className="kg-primary" onClick={()=>again(match)}>{finishLabel?<ArrowRight/>:<RotateCcw/>}{finishLabel??t("Ещё матч")}</button>:<button className="kg-primary" onClick={()=>play(!running)}>{running?<Pause/>:<Play/>}{running?t("Пауза"):s.pause?t("Следующий период"):s.seq?t("Продолжить"):t("Начать матч")}</button>}
      {!skipping&&!s.final&&!replay&&source.canCoach&&<button className="kg-coach" onClick={edit}><SlidersHorizontal/>{t("Пульт")}</button>}
      {!skipping&&!s.final&&!theatre&&!s.pause&&<button disabled={seek} onClick={()=>{skip(true);play(true)}}><SkipForward/>{seek?t("Поиск…"):t("К моменту")}</button>}
      {!skipping&&!s.final&&!replay&&(!s.pause||running)&&<button className="kg-skip" onClick={()=>{skip(false);skipPeriod(true);setReady(false);play(true)}}>{s.period>3&&!match.playoffs?t("До конца матча"):t("До конца периода")}</button>}
      {theatre&&<select aria-label={t("Камера")} value={camera} onChange={e=>angle(e.target.value as CameraMode)}>{CAMERA_MODES.map(c=><option key={c.value} value={c.value}>{ru?c.ru:c.en}</option>)}</select>}
      {replay&&<button className="back-live" onClick={returnToGame}>{t("К матчу")}</button>}
      <div className="kg-space"/>
      {source.frequency!==frequency&&!replay&&<span className="kg-queued">{t("Со следующего эпизода")}</span>}
      {!s.final&&!replay&&<span className="kg-order">{accepted>s.seq?t("План передан · ")+Math.ceil((accepted-s.seq)/10)+t(" с"):
        timeout && s.time>=timeout.time && s.time<timeout.time+9?
          (ru?"Тайм-аут · Звено ":"Timeout · Line ")+(timeout.line+1):
        s.pulled[side]?t("Пустые ворота"):teams[side].id+" · "+s.forecheck[side]}</span>}
      {!theatre&&!s.final&&<label>{t("Скорость схемы")}<select value={speed} onChange={e=>pace(+e.target.value)}>{[12,24,48,96].map(v=><option key={v} value={v}>{v}×</option>)}</select></label>}
      {s.final&&<b>{source.totals.clips} {t("эпизодов · ")}{(100*source.totals.sim/(s.seq+1)).toFixed(1)}{t("% матча на схеме")}</b>}
      {!(typeof window !== "undefined" && "nhlDesktop" in window) && <button aria-label={t("Полный экран")} onClick={()=>full?document.exitFullscreen():controls.current?.requestFullscreen()}>{full?<Minimize/>:<Maximize/>}</button>}
    </footer>
  </div>
}
