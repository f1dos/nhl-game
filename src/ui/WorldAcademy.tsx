import {funds,payrollLimit} from "../engine/europePay";
import {YouthHub} from "./EuropeanOffice";
import { useState } from "react";
import { ArrowDownLeft, ArrowUpRight, ArrowLeftRight, GraduationCap, Check } from "lucide-react";
import { academyEligible, academyTarget, nominate, operations } from "../engine/clubOperations";
import { salaryTotal } from "../engine/contracts";
import { capCharge } from "../engine/cap";
import { baseOverall, scoutedPotentialFor } from "../engine/potential";
import { domesticLevel } from "../engine/domesticBalance";
import { teamOverall } from "../engine/ratings";
import { callUpFromFarm, sendToFarm, reserveMove, exchangeReserve } from "../engine/roster";
import { domesticName } from "../engine/worldRules";
import type { Game, Player } from "../engine/types";
import { Crest } from "./components";
import { portraitUrl } from "./portrait";

const money=(n:number)=>funds(n,true);
const group=(p:Player)=>p.pos==="D"||p.pos==="G"?p.pos:"F";
type Props={game:Game;edit:(fn:(g:Game)=>void)=>void;onPlayer:(p:Player)=>void;onClub:()=>void};
export function WorldAcademy({game:g, edit, onPlayer, onClub}:Props){
  const team=g.teams.find(t=>t.id===g.user)!;
  const [scope,setScope]=useState("U23");
  const [position,setPosition]=useState("");
  const [sort,setSort]=useState("POT");
  const [pair,setPair]=useState({in:"",out:""});
  const squad=team.players, farm=team.farm??[], all=[...squad,...farm];
  const options=[["U23",all.filter(p=>p.age<23)],["Reserves",farm],["First team",squad]] as const;
  const reports=new Map(all.map(p=>[p,scoutedPotentialFor(g,p)]));
  const order=(p:Player)=>sort==="Age"?-p.age:sort==="POT"?reports.get(p)!.mid:p.ovr;
  const players=options.find(([label])=>scope===label)![1]
    .filter(p=>!position||group(p)===position)
    .sort((a,b)=>order(b)-order(a)||b.ovr-a.ovr||a.age-b.age);
  const state=operations(g,team),target=state.target??academyTarget(g);
  const seats=state.levels.academy;
  const space=payrollLimit(g,team)-salaryTotal(team);
  const level=domesticLevel(team);
  const overall=teamOverall(team);
  const reset=()=>setPair({in:"",out:""});
  return <section className="hm-academy">
    <header>
      <Crest team={team} size={65}/>
      <div className="hmac-title"><small>{domesticName(g,g.language==="ru")} · {team.name}</small>
        <h1>Youth & reserves</h1></div>
      <div><small>OVR</small><strong>{overall}</strong></div>
      <div><small>Cap space</small><strong>{money(space)}</strong></div>
      <button onClick={onClub}><GraduationCap size={21}/><span>Youth academy</span>
        {seats>0?<b>{state.prospects.length} / {seats}</b>:<b>Upgrade</b>}
      </button>
    </header>
      <YouthHub game={g} edit={edit}/>
    <div className="hmac-depth">
      {["F","D","G"].map(pos=>{
        const pool=squad.filter(p=>group(p)===pos&&!p.injury).sort((a,b)=>b.ovr-a.ovr);
        const available=farm.filter(p=>group(p)===pos&&!p.injury).sort((a,b)=>b.ovr-a.ovr);
        const size=pos==="G"?2:pos==="D"?6:12;
        const line=pool.slice(0,size);
        const average=line.reduce((s,p)=>s+baseOverall(p),0)/Math.max(line.length,1);
        const delta=average-level;
        return <button key={pos} aria-pressed={position===pos} onClick={()=>{setPosition(position===pos?"":pos);reset()}}>
          <span><b>{pos==="G"?"Goalies":pos==="F"?"Forwards":"Defensemen"}</b><small>{pool.length} + {available.length}</small></span>
          <span><strong>{line.length?average.toFixed(1):"—"} <small>OVR</small></strong>
            <small>{domesticName(g,g.language==="ru")} {level}</small></span>
          <span className="hmac-track"><i style={{width:Math.min(100,Math.max(0,50+delta*5))+"%",background:pool.length<size?"#f5ae81":undefined}}/></span>
        </button>
      })}
    </div>
    <div className="hmac-tabs">
      {options.map(([label,rows])=><button key={label} aria-pressed={label===scope} onClick={()=>{setScope(label);reset()}}>
        <span>{label}</span><b>{rows.length}</b></button>)}
      <select aria-label="Sort by" value={sort} onChange={e=>setSort(e.target.value)}>
        <option value="POT">Potential</option><option>OVR</option><option>Age</option>
      </select>
    </div>
    {seats>0 && <p className="hmac-hint">U23 reserves earn up to +1 OVR after completing the programme. Only healthy home games in the reserves count.</p>}
    <div className="hmac-roster">
    {players.map(p=>{
      const active=squad.includes(p), pot=reports.get(p)!;
      const enrollment=state.prospects.find(x=>x.id===p.id);
      const completed=enrollment && enrollment.games>=target;
      const ready=academyEligible(p) && !active && state.prospects.length<seats;
      const move=reserveMove(g,team,active?p:undefined,active?undefined:p);
      const peers=!active&&!p.injury?squad.filter(q=>group(q)===group(p)&&team.captainId!==q.id&&!team.alternateCaptainIds?.includes(q.id))
        .sort((a,b)=>Number(!!b.injury)-Number(!!a.injury)||a.ovr-b.ovr):[];
      const outgoing=p.id===pair.in?peers.find(q=>q.id===pair.out):undefined;
      const swap=outgoing && reserveMove(g,team,outgoing,p);
      const growth=baseOverall(p)-(p.seasonOpeningOverall??baseOverall(p));
      return <article key={p.id} className={outgoing?"is-picked":""}>
        <div className="hmac-player">
          <button className="hmac-id" onClick={()=>onPlayer(p)}>
            <img src={portraitUrl(p)} alt=""/><span><b translate="no">{p.name}</b>
            <small>{p.pos} · {p.age} · <span>{active?"First team":"Reserves"}</span>{p.injury>0&&<em> · <span>Injured</span></em>}</small></span>
          </button>
          <div><small>OVR</small><b>{p.ovr}{growth!==0&&<em>{growth>0?"+":""}{growth}</em>}</b></div>
          <div><small>POT</small><b>{pot.exact?pot.low:pot.low+"–"+pot.high}</b></div>
          <div><small>{active ? "Cap hit" : g.language==="ru" ? "При вызове" : "On call-up"}</small><b>{money(capCharge(p))}</b></div>
          <div className="hmac-programme">
            {enrollment && <span><progress value={enrollment.games} max={target}/>{enrollment.games}/{target}</span>}
            {completed?<Check size={16}/>:g.phase==="regular"&&(ready||enrollment)?
              <button onClick={()=>edit(world=>nominate(world,p.id))}><GraduationCap size={15}/><span>{enrollment?"Remove":"Youth academy"}</span></button>:null}
          </div>
          <div className="hmac-actions">
            {peers.length>0&&<button title="Compare replacements" aria-label="Compare replacements" aria-expanded={!!outgoing}
              onClick={()=>outgoing?reset():setPair({in:p.id,out:peers[0].id})}><ArrowLeftRight size={16}/></button>}
            <button disabled={!!move.issue} title={move.issue||money(move.available)}
              onClick={()=>{edit(world=>(active?sendToFarm:callUpFromFarm)(world,p.id));reset()}}>
              {active?<ArrowDownLeft size={15}/>:<ArrowUpRight size={15}/>}<span>{active?"To reserves":"Call up"}</span></button>
          </div>
        </div>
        {outgoing && swap && <div className="hmac-exchange">
          <label><span>To reserves</span><select value={outgoing.id} onChange={e=>setPair({in:p.id,out:e.target.value})}>
            {peers.map(q=><option key={q.id} value={q.id}>{q.name} · {q.pos} · {q.ovr} OVR · {money(capCharge(q))}</option>)}
          </select></label>
          <span><small>{team.id} · OVR</small>{overall} → {swap.overall}</span>
          <span><small>Cap space</small>{money(space)} → {money(swap.available)}</span>
          <button className="primary" disabled={!!swap.issue} onClick={()=>{edit(world=>exchangeReserve(world,outgoing.id,p.id));reset()}}>Confirm</button>
          {swap.issue&&<em>{swap.issue}</em>}
        </div>}
      </article>
    })}
    {!players.length&&<button onClick={()=>{setPosition("");setScope("First team")}}>Clear filters</button>}
    </div>
  </section>
}
