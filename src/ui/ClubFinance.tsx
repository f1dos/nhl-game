import { useState } from "react";
import { ArrowDownLeft, ArrowUpRight, ArrowRight, Check, ChevronDown, CirclePlus, FilePenLine, HeartPulse, Pin, RotateCcw, Settings2, X } from "lucide-react";
import { capCharge, fixedCharge } from "../engine/cap";
import { nhlPayrollFloor, recallFund, fullStrengthPay, europeanPlan } from "../engine/payrollPlan";
import { regulatedKhl, khlFloor, khlPayroll, eligibleKhlPay, khlFundDue } from "../engine/khlFinance";
import { northCareer } from "../engine/expandedRules";
import { projectedPayroll } from "../engine/careerDesk";
import { canRenew, nextSeasonCost } from "../engine/contracts";
import { nextCap, termLimit, wageFloor,contractMinimum } from "../engine/dealRules";
import { licenceForecast } from "../engine/licenceFinance";
import { khlAge } from "../engine/cap";
import { funds, payrollLimit } from "../engine/europePay";
import { clubTitle } from "../engine/worldRules";
import type { Game, Player } from "../engine/types";
import { PlayerLink } from "./links";
import { amountProps, PaySource } from "./PaySource";
import { financeWords } from "./financeWords";

type Action = "add" | "remove" | "renew" | "activate";
const season=(y:number)=>y+"/"+String(y+1).slice(-2);
const close=(v:number)=>Math.abs(v)<.0000005?0:v;

export function ClubFinance({game:g,edit,contracts}:{
  game:Game;
  edit:(change:(g:Game)=>void)=>void;
  contracts:()=>void;
}){
  const t=g.teams.find(team=>team.id===g.user)!;
  const w=financeWords(g.language);
  const nhl=!g.competition;
  const unit=nhl?"$M":funds(0,g).slice(0,1);
  const money=(n:number)=>{
    const value=close(n);
    if(!nhl)return funds(value,g);
    // Keep an entry-level salary like 975,000 exact, including in the comparison.
    const dollars=Math.round(Math.abs(value)*1e6);
    if(dollars>0&&dollars<1e6)return (value<0?"−":"")+"$"+dollars.toLocaleString("en-US");
    return funds(Math.sign(value)*Math.round(dollars/1e4)/100,g);
  };
  const signed=(n:number)=>(close(n)>0?"+":"")+money(n);
  const fromFarm=t.farm?.length?"farm":"";
  const [action,choose]=useState<Action>("add");
  const [source,setSource]=useState(fromFarm);
  const [incoming,setIn]=useState("");
  const [out,setOut]=useState("");
  const [ext,setExt]=useState("");
  const [aav,setAav]=useState(0);
  const [years,setYears]=useState(2);
  const [activate,setActivate]=useState("");
  const [expiring,setExpiring]=useState(false);
  const [settings,setSettings]=useState(false);
  const [custom,setCustom]=useState(String(g.rules.cap));
  const [pinned,pin]=useState<ReturnType<typeof projectedPayroll>>();
  const teamPool=g.teams.filter(x=>x!==t).sort((a,b)=>clubTitle(a).localeCompare(clubTitle(b)));
  const pool=source==="farm"?t.farm??[]:teamPool.find(c=>c.id===source)?.players??[];
  const byId=(id:string)=>t.players.find(p=>p.id===id);
  const acquired=pool.find(p=>p.id===incoming);
  const outgoing=byId(out);
  const renew=byId(ext);
  const injury=byId(activate);
  const isEnding=(p:Player)=>p.years===1&&!p.extension&&!p.loan&&p.firstPaidSeason!==g.year+1;
  const ending=t.players.filter(isEnding);
  const injured=t.players.filter(p=>p.injury>0&&p.id!==out);
  const min=renew?contractMinimum(g,renew,true):wageFloor(g,true);
  const max=g.rules.cap*.2;
  const invalid=!!renew && (!Number.isFinite(aav)||aav<min||aav>max+1e-8);
  const base=projectedPayroll(t,undefined,"","",0,2,undefined,g);
  const next=projectedPayroll(t,acquired,out,invalid?"":ext,aav,years,activate,g);
  const floorRoster=t.players.filter(p=>p.id!==out);
  if(acquired&&!floorRoster.some(p=>p.id===acquired.id))floorRoster.push(acquired);
  const khl=regulatedKhl(g);
  const review=licenceForecast(g,t);
  const europe=g.competition&&!northCareer(g.competition);
  const floorPay=nhl?fullStrengthPay({...t,players:floorRoster}):khl?khlPayroll(floorRoster):next.today;
  const limits={today:payrollLimit(g,t),summer:nhl||khl?nextCap(g):payrollLimit(g,t)};
  const planned=floorRoster.map(p=>p===renew&&!invalid&&isEnding(p)?
    {...p,extension:{salary:aav,years,start:g.year+1}}:p);
  const active=!!(acquired||outgoing||renew||injury);
  const periods=["today","summer"] as const;
  const tabs=[
    ["add",w.incoming,ArrowDownLeft,acquired,()=>setIn("")],
    ["remove",w.outgoing,ArrowUpRight,outgoing,()=>setOut("")],
    ["renew",w.renew,FilePenLine,renew,()=>setExt("")],
    ["activate",w.returning,HeartPulse,injury,()=>setActivate("")],
  ] as const;
  const reset=()=>{
    setSource(fromFarm);setIn("");setOut("");setExt("");setActivate("");
    setAav(0);setYears(2);pin(undefined);choose("add");
  };
  const options=(ps:Player[])=>[...ps].sort((a,b)=>a.name.localeCompare(b.name)).map(p=>
    <option value={p.id} key={p.id}>{p.name} · {p.pos} · {money(p.salary)}</option>);
  const cost=fixedCharge(t);
  const ahead=new Map(t.players.map(p=>[p.id,nextSeasonCost(g,p)]));
  const otherNext=close(base.summer-t.players.reduce((n,p)=>n+ahead.get(p.id)!,0));
  const raise=t.players.filter(p=>ahead.get(p.id)!-capCharge(p,p.salary,t.khlYear)>.000001)
    .sort((a,b)=>(ahead.get(b.id)!-capCharge(b,b.salary,t.khlYear))-(ahead.get(a.id)!-capCharge(a,a.salary,t.khlYear)))[0];
  const cap=Number(custom);
  const canSet=cap>=base.today-1e-8&&cap>0&&cap<=300&&cap!==g.rules.cap;
  return <div className="cf-page">
    <header className="cf-header">
      <div><h1>{w.title}</h1><span>{clubTitle(t)} <i>·</i> {season(g.year)}</span></div>
      <div className="cf-tools">
        {nhl&&<button type="button" className="cf-settings" aria-expanded={settings} onClick={()=>{setCustom(String(g.rules.cap));setSettings(!settings)}}><Settings2 size={15}/>{w.capRules}</button>}
        <button className="cf-primary" onClick={contracts}>{w.market}<ArrowRight size={15}/></button>
      </div>
    </header>
    {nhl&&settings&&<div className="cf-cap-edit">
      <label>{w.cap} · $M<input type="number" step=".01" min={base.today} max={300} value={custom} onChange={e=>setCustom(e.target.value)}/></label>
      <p>{w.capWarning}<br/>{money(base.today)} – {money(300)}</p>
      <button disabled={!canSet} onClick={()=>{if(!canSet)return;edit(x=>{x.rules.cap=cap});reset();setSettings(false)}}>{w.apply}</button>
      <button onClick={()=>setSettings(false)}>{w.cancel}</button>
    </div>}
    <div className="cf-summary" aria-live="polite">
      {periods.map((k,i)=>{
        const limit=limits[k];
        const room=close(limit-next[k]);
        const ratio=limit>0?next[k]/limit:0;
        const minimum=khl?khlFloor(g.year+i):nhlPayrollFloor(limit);
        const qualifying=k==="today"?floorPay:khl?planned.reduce((n,p)=>n+nextSeasonCost(g,p,true),0):next.summer;
        const cover=europe?europeanPlan(g,t,i,planned):undefined;
        const reserve=nhl?recallFund(g,t,i):0;
        const change=close(base[k]-next[k]);
        return <article className={"cf-period "+(i?"cf-next ":"")+(room<0?"cf-over":"")} key={k}>
          <div className="cf-line">
            <h2>{i?w.future:w.current} <span>{season(g.year+i)}</span></h2>
            <small>{change!==0?w.projected:i?w.signed:w.actual}</small>
          </div>
          <div className="cf-balance">
            <strong>{money(Math.abs(room))}</strong>
            <span>{room<0?w.over:nhl?w.room:w.available}</span>
            {change!==0&&<b className={change<0?"cf-minus":"cf-plus"}>{signed(change)}</b>}
          </div>
          {khl&&<div className="cf-line cf-spent">
            <span>{w.minimumPayroll} <b>{Math.round(minimum*90)} {g.language==="ru"?"млн ₽":"M RUB"}</b></span>
            <span>{w.cap} <b>{Math.round(limit*90)} {g.language==="ru"?"млн ₽":"M RUB"}</b></span>
          </div>}
          <div className="cf-track"><i style={{width:Math.max(0,Math.min(100,ratio*100))+"%"}}/>
            {(nhl||khl) && limit>0 && <span className="cf-floor-tick" style={{left:(100*minimum/limit)+"%"}}/>}
          </div>
          <div className="cf-line cf-spent">
            <span>{i?w.committed:w.spent} <b>{money(next[k])}</b> · {Math.round(100*ratio)}%</span>
            <span>{nhl||khl?w.cap:w.budget} <b>{money(limit)}</b></span>
          </div>
          {nhl&&<div className="cf-floor-plan">
            <div className="cf-line"><span>{w.minimumPayroll} <b>{money(minimum)}</b></span>
              {qualifying<minimum && <span className="cf-floor-gap">{w.toFloor} <b>{money(minimum-qualifying)}</b></span>}</div>
            <div className="cf-line"><span>{w.recallReserve} <b>≈ {money(reserve)}</b></span>
              <span>{w.targetRoom} <b>{money(room-reserve)}</b></span></div>
          </div>}
          {cover&&<div className="cf-floor-plan">
            {khl&&<>
              <div className="cf-line"><span>{w.minimumPayroll} <b>{money(minimum)}</b></span>
                {qualifying<minimum&&<span className="cf-floor-gap">{w.toFloor} <b>{money(minimum-qualifying)}</b></span>}</div>
              <div className="cf-line"><span>{w.registrationFloor} <b>{money(minimum*.9)}</b></span>
                {!i&&t.khlSeason&&t.khlSeason.samples>=3&&<span>{w.eligibleSpend} <b>≈ {money(eligibleKhlPay(t))}</b></span>}</div>
              <div className="cf-line"><span>U21 · {w.exempt} <b>{money(planned.filter(p=>khlAge(p,g.year+i)<=20)
                .reduce((n,p)=>n+(i?nextSeasonCost(g,p,true):khlPayroll([p])),0))}</b></span></div>
              {khlFundDue(t,g.year+i)>0&&<div className="cf-line"><span>{w.khlFund} · {season(g.year+i-1)} <b>{money(khlFundDue(t,g.year+i))}</b></span></div>}
            </>}
            {cover.holes>0&&<div className="cf-line"><span>{w.rosterSpots} <b>{cover.holes}</b></span><span>{w.depthCost} <b>≈ {money(cover.fill)}</b></span></div>}
            <div className="cf-line"><span>{w.recallReserve} <b>≈ {money(cover.buffer)}</b></span>
              <span className={room<cover.fill+cover.buffer?"cf-floor-gap":""}>{w.afterCover} <b>≈ {money(room-cover.fill-cover.buffer)}</b></span></div>
          </div>}
          {!active&&i===1&&raise&&<p>{w.increase} · <PlayerLink player={raise}/> <b>{money(capCharge(raise,raise.salary,t.khlYear))} → {money(ahead.get(raise.id)!)}</b></p>}
          {!active&&i===0&&<p>{w.ending} · <b>{ending.length}</b> · <b>{money(ending.reduce((n,p)=>n+capCharge(p,p.salary,t.khlYear),0))}</b></p>}
          {change!==0&&<p>{w.before} <b>{money(limit-base[k])}</b></p>}
          {pinned&&<p>{w.versus} <b>{signed(pinned[k]-next[k])}</b></p>}
        </article>;
      })}
    </div>
    {review&&<section className="cf-review">
      <header><b>{w.licenceReport}</b><span>{review.league==="FRA"||review.league==="FRA2"?"CNSCG":"SIF"} · {season(review.year)}</span></header>
      <dl>
        <div><dt>{w.estRevenue}</dt><dd>≈ {money(review.income)}</dd></div>
        {review.league==="FRA"||review.league==="FRA2"?<>
          <div><dt>{w.payLimit}</dt><dd>{money(review.ceiling)}</dd></div>
          <div><dt>{w.u23Credit}</dt><dd>{signed(review.youth)}</dd></div>
          <div><dt>{w.clubLimit} · 67%</dt><dd>{money(review.totalLimit)}</dd></div>
        </>:<>
          <div><dt>{w.equity}</dt><dd>≈ {money(review.equity)}</dd></div>
          <div><dt>{w.equityMin}</dt><dd>{review.league==="HET"?"> €0":money(review.minimum)}</dd></div>
          <div><dt>{w.waiverYear}</dt><dd>{review.waiverYear?season(review.waiverYear):"—"}</dd></div>
        </>}
        <div><dt>{w.fundGap}</dt><dd className={review.shortfall?"cf-minus":"cf-plus"}>{money(review.shortfall)}</dd></div>
      </dl>
    </section>}
    <section className="cf-plan">
      <div className="cf-line cf-plan-title">
        <div><h2>{w.plan}</h2><p>{w.hint}</p></div>
        <div className="cf-tools">
          <button disabled={invalid} onClick={()=>pin(pinned?undefined:{...next})}>
            {pinned?<X size={14}/>:<Pin size={14}/>}{pinned?w.unpin:w.pin}
          </button>
          <button disabled={!active&&!pinned&&source===fromFarm} onClick={reset}><RotateCcw size={14}/>{w.reset}</button>
        </div>
      </div>
      <div className="cf-actions">
        {tabs.map(([key,label,Icon,player])=>
          <button key={key} aria-pressed={action===key} onClick={()=>choose(key)}>
            <Icon size={16}/>{label}{player?<Check size={15}/>:key==="activate"?<small>{injured.length}</small>:null}
          </button>)}
      </div>
      <div className="cf-controls">
        {action==="add"&&<>
          <label>{w.from}<select value={source} onChange={e=>{setSource(e.target.value);setIn("")}}>
            <option value="">{w.pickClub}</option>
            {!!t.farm?.length&&<option value="farm">{nhl?"AHL · ":""}{w.farm}</option>}
            {teamPool.map(x=><option key={x.id} value={x.id}>{clubTitle(x)}</option>)}
          </select></label>
          <label>{source==="farm"?w.call:w.take}<select disabled={!source} value={incoming} onChange={e=>setIn(e.target.value)}>
            <option value="">{w.pick}</option>{options(pool.filter(p=>!p.loan))}
          </select></label>
        </>}
        {action==="remove"&&<label>{w.lose}<select value={out} onChange={e=>{
          const id=e.target.value;setOut(id);if(id===ext)setExt("");if(id===activate)setActivate("");
        }}><option value="">{w.pick}</option>{options(t.players.filter(p=>!p.loan))}</select></label>}
        {action==="renew"&&<>
          <label>{w.ending}<select value={ext} onChange={e=>{
            setExt(e.target.value);setAav(Math.max(min,byId(e.target.value)?.salary??0));
          }}><option value="">{w.pick}</option>{options(ending.filter(p=>p.id!==out&&canRenew(p,g)))}</select></label>
          {renew&&<>
            <label>{w.salary} · {unit}<input aria-invalid={invalid} {...amountProps(g,aav,setAav,min,.001,max)}/></label>
            <label>{w.term}<select value={years} onChange={e=>setYears(Number(e.target.value))}>
              {Array.from({length:termLimit(g,true)},(_,i)=><option value={i+1} key={i}>{i+1}</option>)}
            </select></label>
          </>}
          <p>{w.extension} {season(g.year+1)}</p>
        </>}
        {action==="activate"&&(injured.length?<>
          <label>{w.returning}<select value={activate} onChange={e=>setActivate(e.target.value)}>
            <option value="">{w.pick}</option>{options(injured)}
          </select></label>
          <p>{injury?.injuryStatus==="LTIR"?w.ltir:w.ir}</p>
        </>:<p>{w.healthy}</p>)}
      </div>
      {invalid&&<p role="alert" className="cf-minus">{w.salary} · {money(min)} – {money(max)}</p>}
      {active&&<div className="cf-selected">{tabs.map(([key,label,,p,clear])=>p&&
        <button key={key} onClick={clear}><span>{label}</span> {p.name}{key==="renew"&&!invalid?" · "+money(aav)+" × "+years:""} <X size={14}/></button>)}</div>}
      {injury&&action==="activate"&&<div className="cf-selected">{t.players.filter(p=>!p.injury&&p.pos===injury.pos&&p.id!==ext&&!p.loan).sort((a,b)=>a.ovr-b.ovr).slice(0,4).map(p=>
        <button key={p.id} onClick={()=>setOut(out===p.id?"":p.id)}>{w.outgoing} · {p.name} +{money(capCharge(p,p.salary,t.khlYear))}</button>)}</div>}
    </section>
    <section className="cf-contracts">
      <div className="cf-line">
        <h2>{w.contracts}</h2>
        <div className="cf-filters">
          <button aria-pressed={!expiring} onClick={()=>setExpiring(false)}>{w.all} · {t.players.length}</button>
          <button aria-pressed={expiring} onClick={()=>setExpiring(true)}>{w.ending} · {ending.length}</button>
        </div>
      </div>
      <div className="cf-scroll">
        <table>
          <thead><tr>
            <th>{w.player}</th><th>{w.salary}</th>
            <th>{nhl?w.hit:w.clubCost} · {season(g.year)}</th><th>{season(g.year+1)}</th><th>{w.owed}</th>
            <th>{w.years}</th><th>{w.expires}</th>
          </tr></thead>
          <tbody>{[...(expiring?ending:t.players)].sort((a,b)=>capCharge(b,b.salary,t.khlYear)-capCharge(a,a.salary,t.khlYear)||b.salary-a.salary).map(p=>
            <tr key={p.id}>
              <td><span className="cf-pos">{p.pos}</span><PlayerLink player={p}/></td>
              <td>{money(p.salary)}</td>
              <td>{money(capCharge(p,p.salary,t.khlYear))}{p.injury>0&&p.injuryStatus==="LTIR"&&<small> LTIR</small>}</td>
              <td>{ahead.get(p.id)?money(ahead.get(p.id)!):"—"}</td>
              <td>{money(p.contractRemainingValue??p.salary*p.years)}</td>
              <td>{p.years}</td>
              <td>{p.extension?<span className="cf-plus">{w.extended} · {p.extension.start+p.extension.years}</span>:
                <span className={isEnding(p)?"cf-due":""}>{p.contractExpiryYear??g.year+p.years} {p.contractStatus??""}</span>}</td>
            </tr>)}</tbody>
        </table>
      </div>
      {expiring&&!ending.length&&<p>{w.noExpiry}</p>}
      <footer>
        <details>
          <summary>{w.explain}<ChevronDown size={14}/></summary>
          <p>{nhl?w.hitHelp:w.costHelp}</p>
          <p>{w.owedHelp}</p>
          <p>{w.nextHelp}</p>
        </details>
        {(cost>0||otherNext>0)&&<div>{w.other} · {season(g.year)} <b>{money(cost)}</b> · {season(g.year+1)} <b>{money(otherNext)}</b></div>}
        {g.competition&&unit==="€"&&<PaySource game={g}/>}
      </footer>
    </section>
  </div>;
}
