import {funds} from "../engine/europePay";
import RecallBudget,{budgetWords} from "./RecallBudget";
import {Wallet} from "lucide-react";
import { useState } from "react";
import { Activity, ArrowRight, ChevronDown, FileSignature, Users, ShieldPlus } from "lucide-react";
import { clubTitle } from "../engine/worldRules";
import { calculateTeamNeeds } from "../engine/franchiseWorld";
import { leagueOutlook, type Direction } from "../engine/leagueOutlook";
import type { Game, Team } from "../engine/types";
import { leagueWords } from "./leagueWords";
import { Crest } from "./components";

type View = "clubs" | "cover" | "deals" | "budget";
const signed=(n:number)=>n>0?"+"+n:String(n);

export default function LeaguePulse({game:g}:{game:Game}){
  const [view,setView]=useState<View | null>(null);
  const [choice,filter]=useState<Direction | "all">("all");
  const w={...leagueWords(g.language),budget:budgetWords(g)[0]};
  const teams=new Map(g.teams.map(t=>[t.id,t]));
  const plans=leagueOutlook(g);
  const clubs=g.teams.filter(t=>t.id!==g.user).sort((a,b)=>b.record.pts-a.record.pts||a.record.gp-b.record.gp);
  const cover=(g.coverLog??[]).filter(s=>s.year===g.year && teams.has(s.team)).sort((a,b)=>Number(!!a.returned)-Number(!!b.returned));
  const deals=(g.contractHistory??[]).filter(s=>s.year===g.year&&s.action==="extend"&&teams.has(s.team)).reverse();
  const tabs=[
    {id:"clubs",icon:Users,count:clubs.length},
    {id:"cover",icon:ShieldPlus,count:cover.length},
    {id:"deals",icon:FileSignature,count:deals.length},
    ...(!g.competition?[{id:"budget" as const,icon:Wallet,count:g.teams.length}]:[])
  ] as const;
  const buckets=(["buy","hold","sell","survival"] as const).map(d=>({
    d,n:clubs.filter(t=>plans.get(t.id)?.direction===d).length,
  })).filter(b=>b.n);
  const current=buckets.some(b=>b.d===choice)?choice:"all";
  const recent=view==="deals" ? deals : cover;
  const badge=(t:Team)=><span className="lp-club" title={clubTitle(t)}><Crest team={t} size={34}/><strong>{t.id}</strong></span>;
  return <section className="league-pulse" aria-label={w.title} data-no-translate="true">
    <div className="lp-head">
      <strong><Activity size={19}/>{w.title}</strong>
      <div className="lp-tabs">
        {tabs.map(({id,count,icon:Icon})=><button type="button" key={id}
          aria-expanded={view===id} aria-controls="lp-content" onClick={()=>setView(view===id?null:id)}>
          <Icon size={15}/>{w[id]}<b>{count}</b><ChevronDown size={14}/>
        </button>)}
      </div>
    </div>
    <div id="lp-content" hidden={!view}>
      {view==="clubs" ? <>
        <div className="lp-filters">
          <button type="button" aria-pressed={current==="all"} onClick={()=>filter("all")}>{w.all}</button>
          {buckets.map(({d,n})=><button type="button" key={d} data-plan={d} aria-pressed={d===current} onClick={()=>filter(d)}>{w[d]} · {n}</button>)}
        </div>
        <div className="lp-grid" key={current}>
          {clubs.filter(t=>current==="all"||plans.get(t.id)?.direction===current).map(t=>{
            const plan=plans.get(t.id)!;
            const needs=calculateTeamNeeds(g,t);
            return <article key={t.id} data-plan={plan.direction}>
              <div className="lp-team">
                <Crest team={t} size={43}/>
                <div><strong>{clubTitle(t)}</strong><span>{w[plan.direction]}</span></div>
              </div>
              <div className="lp-info"><span>{w.need}</span><b>{needs.map(n=>n.position).join(" · ")}</b>
                <span className="lp-form" aria-label={w.form}>{t.record.form.map((x,i)=><i key={i} data-result={x}>{x}</i>)}</span>
              </div>
              <div className="lp-line"><span>{w.points} <b>{t.record.pts}</b></span>
                {plan.rival&&<span>{signed(plan.gap)} vs {plan.rival}</span>}
                {plan.gamesInHand!==0 && <span>{w.games} {signed(plan.gamesInHand)}</span>}
              </div>
            </article>
          })}
        </div>
      </> : view==="budget" ? <RecallBudget game={g}/> : view && <div className="lp-list" key={view}>
        {!recent.length && <p>{w.empty}</p>}
        {view==="cover" ? cover.map((s,i)=><article key={i}>
          {badge(teams.get(s.team)!)}
          <div><strong>{s.name} · {s.pos}</strong><span>{w.forPlayer} · {s.forName}</span></div>
          <div className="lp-end"><b className={!s.returned?"lp-on":""}>{s.returned?w.returned:w.active}</b>
            <span>{s.date}{s.returned&&<> <ArrowRight size={12}/> {s.returned}</>}</span></div>
        </article>) : deals.map((s,i)=><article key={i}>
          {badge(teams.get(s.team)!)}
          <div><strong>{s.player}</strong><span>{s.date}</span></div>
          <div className="lp-end"><b>{funds(s.salary*s.years,g)}</b><span>{s.years} × {funds(s.salary,g)}</span></div>
        </article>)}
      </div>}
    </div>
  </section>;
}
