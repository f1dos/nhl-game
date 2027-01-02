import {useId,useState} from "react";
import {transitionRead,type ChangeStats} from "../engine/counterPlay";
import {transitionOptions,type TransitionPlan} from "../engine/transition";

type Phase="backcheck"|"counter"|"join";
type Call=NonNullable<TransitionPlan[Phase]>;
const phases:Phase[]=["backcheck","counter","join"];
const labels:Record<Phase|Call,[string,string]>={
  backcheck:["Возврат в оборону","Backcheck"],counter:["После отбора","On recovery"],join:["Защитники","Defence on the rush"],
  read:["По игре","Read play"],middleLock:["Закрыть центр","Lock middle"],hunt:["Давить сзади","Back pressure"],track:["Разобрать игроков","Pick up runners"],
  vertical:["Вперёд","Go direct"],switch:["Сменить фланг","Switch sides"],support:["Ближний пас","Short outlet"],
  fourth:["Подключение","Fourth attacker"],stay:["Страховка","Stay back"]
};
const explain:Record<Exclude<Call,"read">|Phase,[string,string]>={
 backcheck:["Ближайший встречает шайбу. Остальные возвращаются по ситуации.","The nearest skater closes on the puck. The others read the rush."],
 middleLock:["Первый вернувшийся нападающий перекрывает центр. Сопернику остаётся фланг.","The first forward back protects the middle and concedes the outside."],
 hunt:["Второй нападающий догоняет игрока с шайбой. Если отстал, перекрывает передачу.","A second forward pressures from behind or drops into the passing lane if out of reach."],
 track:["Возвращайтесь между соперниками и воротами. Следите за тем, кто открывается под пас.","Stay goal side of the supporting attackers. Watch for a late runner."],
 counter:["Сначала оцените свободные коридоры, затем выбирайте первый пас.","Read the open lanes before choosing the first outlet."],
 vertical:["Крайний ускоряется вперёд. Ищите длинный пас, пока соперник не успел вернуться.","Send a winger ahead and look up ice before the defence recovers."],
 support:["Центр опускается под короткий пас. Так проще выйти из-под давления, но атака замедлится.","Bring the centre low for a short outlet. Safer under pressure, slower up ice."],
 switch:["Переведите шайбу на свободный фланг напрямую или через защитника.","Move the puck to the weak side, directly or through a defenceman."],
 join:["Защитники выбирают глубину по скорости атаки и положению шайбы.","The pair adjust their depth to the speed of the rush and puck position."],
 fourth:["Дальний защитник идёт вторым темпом, только если партнёр остался сзади.","The weak-side defender trails the rush only when the partner can cover."],
 stay:["Оба защитника остаются за шайбой. При потере центр прикрыт, но впереди меньше вариантов.","Keep both defenders behind the puck. Better cover on a turnover, fewer passing options."],
};
type Pt=[number,number];
// Same ice and frame of reference for both sides of a possession change.
const skates:Record<Phase,Pt[]>={
 backcheck:[[302,69],[249,148],[331,164],[157,69],[124,140]],
 counter:[[145,151],[137,76],[94,105],[206,52],[228,150]],
 join:[[256,61],[261,134],[305,105],[177,132],[139,72]]
};
const rivals:Record<Phase,Pt[]>={backcheck:[[267,75],[182,132],[210,42],[356,64],[384,136]],counter:[[172,121],[118,42],[278,93],[323,63],[345,151]],join:[[284,80],[327,137],[373,110],[237,99],[158,38]]};
const moves:Record<Call|Phase,string[]>={
 read:[],backcheck:["M302 69Q282 58 258 72","M249 148L173 110","M331 164L237 159"],
 middleLock:["M249 148Q195 88 159 99","M331 164Q263 107 203 112","M302 69L275 73"],
 hunt:["M302 69Q280 51 254 70","M331 164Q310 102 274 87","M249 148L163 111"],
 track:["M249 148L167 123","M331 164Q273 149 199 57","M302 69L278 75"],
 counter:["M137 76L201 94","M206 52L254 42","M228 150L265 141"],
 vertical:["M206 52L266 39","M137 76L225 93","M145 151L256 43"],
 support:["M137 76Q142 130 187 147","M145 151L180 148","M206 52L247 69"],
 switch:["M206 52L251 29","M145 151L94 111","M94 105L244 30"],
 join:["M177 132L219 135","M139 72L185 68","M261 134L305 160"],
 fourth:["M177 132Q228 182 264 155","M139 72L177 96","M256 61L305 42"],
 stay:["M177 132L206 129","M139 72L169 77","M261 134L297 161"]
};
function RoutePreview({phase,call}:{phase:Phase;call:Call}){
 const uid=useId().replaceAll(":","");
 const def=phase==="backcheck";
 const puck=def?[254,82]:phase==="join"?[268,54]:[158,161];
 return <svg viewBox="0 0 436 212" aria-hidden="true">
   <defs>
     <linearGradient id={uid}><stop stopColor="#272632"/><stop offset="1" stopColor="#171821"/></linearGradient>
     {["#d2bdf5","#80e3ce"].map((c,i)=><marker id={uid+i} key={i} refX="5" refY="3" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L6 3L0 6Z" fill={c}/></marker>)}
   </defs>
   <rect x="3" y="3" width="430" height="206" rx="57" fill={`url(#${uid})`} stroke="#777380" strokeWidth="2"/>
   <path d="M156 4V208 M280 4V208" stroke="#45577d" strokeWidth="3"/>
   <path d="M218 4V208 M31 11V201 M405 11V201" stroke="#874956" strokeDasharray="5 2" strokeWidth="2"/>
   <circle cx="218" cy="106" r="31" stroke="#61596f" fill="none"/>
   {[31,405].map(x=><g key={x} transform={`translate(${x} 106) scale(${x===31?1:-1} 1)`}>
     <path d="M0 -13A14 14 0 1 1 0 13" fill="#334866" stroke="#844b59"/>
     <path d="M0 -9H-8V9H0" fill="none" stroke="#df8398" strokeWidth="2.5"/>
     {[-48,48].map(y=><g key={y} stroke="#754354"><circle cx="46" cy={y} r="29" fill="none"/><circle cx="46" cy={y} r="3" fill="#955367"/></g>)}
   </g>)}
   <g key={call+phase}>{moves[call==="read"?phase:call].map((p,i)=>{
     const pass=call==="switch"&&i>0||call==="support"&&i===1||call==="vertical"&&i===2;
     return <path className="tb-path" key={p} d={p} strokeWidth={pass?2.4:2.8} stroke={pass?"#80e3ce":"#d2bdf5"} fill="none" strokeDasharray={pass?"6 4":undefined} markerEnd={`url(#${uid}${pass?1:0})`}/>
   })}</g>
   {rivals[phase].map(([x,y],i)=><circle key={i} cx={x} cy={y} r="7" stroke="#ffc2be" fill="#bf6069"/>)}
   {skates[phase].map(([x,y],i)=><g key={i} transform={`translate(${x} ${y})`}><circle r="10.3" fill="#dbccf0"/><text textAnchor="middle" fill="#221b2c" y="3.6" fontSize="10" fontWeight="800">{phase==="counter"?["C","D","D","W","W"][i]:i<3?"F"+(i+1):"D"}</text></g>)}
   <circle cx={puck[0]} cy={puck[1]} r="4.8" fill="#090912" stroke="#fff" strokeWidth="1.6"/>
 </svg>;
}

export function ChangeReadout({stats:s,opposing,ru}:{stats:ChangeStats;opposing?:ChangeStats;ru:boolean}){
 const names=ru?["Отборы и подборы","Первый пас за 3 с","Бросок в створ за 5 с","Вернули за 3 с"]:["Recoveries","Outlet in 3s","On net in 5s","Won back in 3s"];
 return <div className="tb-stats">{(["recoveries","outlet","shots","stolen"] as const).map((k,i)=>
   <div key={k}><strong>{s[k]}</strong><span>{names[i]}</span>
     {opposing&&<small><span>{ru?"Соперник":"Opponent"}</span> · {opposing[k]}</small>}</div>)}</div>
}

const benchNotes={
 rush:["Соперник чаще бросает сразу после отбора. Перекройте центр первым вернувшимся нападающим.","They get more shots off turnovers. Send the first forward back through the middle."],
 press:["Мы быстро теряем шайбу после отбора. Опустите центра под короткий пас.","We keep losing the puck right after winning it. Bring the centre low for a short pass."],
 trail:["Первый пас проходит, но бросков мало. Подключите дальнего защитника вторым темпом.","Our first pass is working, but shots are scarce. Have the weak-side defender trail the rush."]
};

export default function TurnoverBoard({plan,ru,onChange,stats,opposing}:{plan:TransitionPlan;ru:boolean;onChange:(v:TransitionPlan)=>void;stats?:ChangeStats;opposing?:ChangeStats}){
 const [phase,setPhase]=useState<Phase>("backcheck");
 const i=ru?0:1,call=plan[phase]??"read";
 const read=stats&&transitionRead(stats,opposing);
 return <section className="tb-panel">
   <div className="tb-options">
     {phases.map(k=><div key={k} className={phase===k?"tb-focus":""} role="group" aria-label={labels[k][i]}>
      <button type="button" className="tb-title" onClick={()=>setPhase(k)}>{labels[k][i]}</button>
      <div>{transitionOptions[k].map(v=><button type="button" key={v} onFocus={()=>setPhase(k)}
        onClick={()=>{setPhase(k);onChange({...plan,[k]:v})}} aria-pressed={(plan[k]??"read")===v}>{labels[v][i]}</button>)}</div>
     </div>)}
   </div>
   <div className="tb-view">
     <div className="tb-legend"><b>{labels[phase][i]}</b><span>{labels[call][i]}</span></div>
     <RoutePreview phase={phase} call={call}/>
     <p aria-live="polite">{explain[call==="read"?phase:call][i]}</p>
   </div>
   {stats && <ChangeReadout ru={ru} stats={stats} opposing={opposing}/>}
   {read && plan[read.phase]!==read.call && <div className="tb-note">
     <span>{benchNotes[read.reason][i]}</span>
     <button type="button" onClick={()=>{setPhase(read.phase);onChange({...plan,[read.phase]:read.call})}}>
       {labels[read.call][i]}
     </button>
   </div>}
 </section>
}
