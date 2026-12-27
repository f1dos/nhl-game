import {transferAccount} from "../engine/leagueMarket";
import { useMemo, useRef, useState } from "react";
import { ArrowRight, BadgeCheck, Binoculars, BookMarked, Check, ChevronRight, Globe2, LockKeyhole, MessageSquare, Search, Send, Wallet } from "lucide-react";
import { firstDivisionIds, secondDivisionIds, leagues } from "../engine/worldRules";
import { addMarketTarget, marketClubs, marketRoster, northLeagues, type MarketLeague } from "../engine/marketDirectory";
import { scoutInternationalPlayer, contactInternationalPlayer, evaluateInternationalOffer, submitInternationalOffer, internationalFee, internationalPoints } from "../engine/international";
import { formatPotential, scoutedPotential } from "../engine/potential";
import { wageFloor,signingCap } from "../engine/dealRules";
import { signingPayroll } from "../engine/contracts";
import type { Game, InternationalRole, InternationalCandidate as Candidate, Player } from "../engine/types";
import { portraitUrl } from "./portrait";
import { PlayerLink } from "./links";
import Select from "./Select";

type Props={game:Game;edit:(fn:(g:Game)=>void)=>void};
const ageRu=new Intl.NumberFormat("ru",{style:"unit",unit:"year",unitDisplay:"long"});
const money=(v:number)=>"$"+v.toFixed(2)+"M";
const key=(s:string)=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[. ’'-]/g,"");
const potential=(c:Candidate)=>formatPotential(scoutedPotential(c.player,c.scouted));
const label=(c:Candidate,ru:boolean)=>c.transferStatus==="free"?(ru?"Свободен":"Free agent"):
  c.transferStatus==="rights-restricted"?(ru?"Права клуба":"Rights held"):(ru?"Выкуп":"Release fee");

function Photo({p}:{p:Player}){
  const [failed,setFailed]=useState(false);
  const url=portraitUrl(p);
  return <span className={"im-photo"+(url?.startsWith("https://assets.leaguestat.com/")?" im-portrait":"")}>{url&&!failed?<img src={url} alt="" loading="lazy" onError={()=>setFailed(true)}/>:<b>{p.name.split(" ").map(w=>w[0]).slice(0,2).join("")}</b>}</span>;
}
export default function InternationalMarket({game,edit}:Props){
  const ru=game.language==="ru";
  const tr=(a:string,b:string)=>ru?a:b;
  const [list,setList]=useState(false);
  const [league,setLeague]=useState<MarketLeague>(game.competition?"AHL":"USHL");
  const [clubId,setClubId]=useState("");
  const [selected,select]=useState("");
  const [pos,position]=useState("");
  const [query,search]=useState("");
  const [open,available]=useState(!!game.competition);
  const [sort,order]=useState("ovr");
  const [limit,more]=useState(40);
  const scroll=useRef<HTMLDivElement>(null);
  const panel=useRef<HTMLDivElement>(null);
  const prospects=game.internationalMarket??[];
  const clubs=useMemo(()=>marketClubs(game,league),[game,league]);
  const roster=useMemo(()=>list?prospects:marketRoster(game,league,clubId),[game,league,clubId,list,prospects]);
  const filtered=useMemo(()=>{
    const q=key(query);
    return roster.filter(c=>(!open||c.transferStatus!=="rights-restricted")&&(!pos||c.player.pos===pos)
      &&(!q||key(c.player.name+" "+c.club+" "+c.league).includes(q)))
      .sort((a,b)=> (sort==="age"?a.player.age-b.player.age:sort==="salary"?a.desiredSalary-b.desiredSalary:
        sort==="scout"?b.scouted-a.scouted:b.player.ovr-a.player.ovr)||b.player.ovr-a.player.ovr||a.player.name.localeCompare(b.player.name));
  },[query,roster,pos,open,sort]);
  const active=filtered.find(c=>c.player.id===selected)??filtered[0];
  const budget=internationalPoints(game);
  const cap=signingCap(game)-signingPayroll(game,game.teams.find(t=>t.id===game.user)!);
  const club=active&&(list?marketClubs(game,active.league==="Liiga"?"LIIGA":active.league==="Czech"?"ELH":active.league==="Metal Ligaen"?"METAL":active.league==="Eredivisie"?"NED":active.league):clubs).find(c=>c.name===active.club);
  const listed=prospects.some(c=>c.player.id===active?.player.id);
  function reset(){
    select("");more(40);
    if(scroll.current)scroll.current.scrollTop=0;
  }
  function changePage(next:boolean){
    setList(next);search("");position("");available(false);reset();
  }
  function choose(c:Candidate){
    select(c.player.id);
    if(window.matchMedia("(max-width: 860px)").matches)panel.current?.scrollIntoView({block:"start",behavior:"smooth"});
  }
  return <section className="world-market" aria-label={tr("Международный рынок","International market")}>
    <div className="im-head">
      <div><h2>{tr("Международный рынок","International market")}</h2>
        <div className="im-tabs">
          <button aria-pressed={!list} onClick={()=>changePage(false)}><Globe2/>{tr("Поиск по лигам","Explore leagues")}</button>
          <button aria-pressed={list} onClick={()=>changePage(true)}><BookMarked/>{tr("Мой список","My shortlist")} <b>{prospects.length}</b></button>
        </div>
      </div>
      <div className="im-funds">
        <div><Binoculars/><span>{tr("Очки скаутинга","Scouting points")}<strong>{budget}</strong></span></div>
        <div><Wallet/><span>{tr("Под потолком","Cap space")}<strong>{money(cap)}</strong></span></div>
      </div>
    </div>
    <div className="im-columns">
      <div className="im-browser">
        <div className="im-filters">
          {!list&&<>
            <Select aria-label={tr("Лига","League")} value={league} onChange={e=>{setLeague(e.target.value as MarketLeague);setClubId("");changePage(false)}}>
              <optgroup label={tr("Северная Америка","North America")}>{northLeagues.map(l=><option key={l}>{l}</option>)}</optgroup>
              {[firstDivisionIds,secondDivisionIds].map((ids,index)=>
                <optgroup key={index} label={index?tr("Вторые лиги","Second divisions"):tr("Высшие лиги","Top divisions")}>
                  {ids.filter(id=>id!==game.competition).map(id=>
                    <option key={id} value={id}>{ru?leagues[id].name:leagues[id].en}</option>)}
                </optgroup>)}
            </Select>
            <Select aria-label={tr("Клуб","Club")} value={clubId} onChange={e=>{setClubId(e.target.value);search("");reset()}}>
              <option value="">{tr("Все клубы","All clubs")} · {clubs.length}</option>
              {clubs.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </>}
          <label className="im-search"><Search/><input type="search" value={query} onChange={e=>{search(e.target.value);reset()}} placeholder={tr("Игрок или клуб","Player or club")}/></label>
        </div>
        <div className="im-tools">
          <div className="im-positions">{["","C","LW","RW","D","G"].map(k=><button key={k} aria-pressed={pos===k} onClick={()=>{position(k);reset()}}>{k||tr("Все","All")}</button>)}</div>
          <button className="im-open" aria-pressed={open} onClick={()=>{available(!open);reset()}}><i>{open&&<Check/>}</i>{tr("Доступны","Available")}</button>
          <Select aria-label={tr("Порядок","Sort")} value={sort} onChange={e=>{order(e.target.value);reset()}}>
            <option value="ovr">{tr("По силе","Top rated")}</option><option value="age">{tr("Молодые","Youngest")}</option>
            <option value="salary">{tr("По цене","Lowest AAV")}</option><option value="scout">{tr("Изучены","Most scouted")}</option>
          </Select>
        </div>
        <div className="im-grid im-colnames"><span>{tr("Игрок","Player")} · {filtered.length}</span><span>{tr("Лет","Age")}</span><span>OVR</span><span>POT</span><span>{tr("Статус","Status")}</span><span/></div>
        <div className="im-results" ref={scroll}>
          {filtered.slice(0,limit).map(c=>{
            const p=c.player;
            return <button key={p.id} aria-pressed={active===c} onClick={()=>choose(c)} className="im-grid im-row">
              <span className="im-who"><Photo p={p}/><span><strong>{p.name}</strong><small>{p.pos} · {list?c.league+" · ":""}{c.club}</small></span></span>
              <span>{p.age}</span><b className="im-ovr">{p.ovr}</b><span>{potential(c)}</span>
              <span className={"im-status "+c.transferStatus}>{label(c,ru)}</span><ChevronRight/>
            </button>;
          })}
          {filtered.length>limit&&<button className="im-more" onClick={()=>more(limit+40)}>{tr("Показать ещё","Show more")} · {filtered.length-limit}</button>}
          {!filtered.length&&<div className="im-empty">{tr("Нет игроков с такими фильтрами","No players match these filters")}
            <button onClick={()=>{changePage(list);setClubId("")}}>{tr("Сбросить фильтры","Reset filters")}</button></div>}
        </div>
      </div>
      <div ref={panel} className="im-panel">
        {active?<Deal key={active.player.id} c={active} {...{game,edit,cap,budget,listed,league}} club={club}/>:
          <div className="im-empty"><Search/>{tr("Выбери игрока в списке","Choose a player from the list")}</div>}
      </div>
    </div>
    <div className="im-note">{game.competition?tr("Скаутинг пополняется на 4 очка каждые 5 туров.","Scouting replenishes by 4 points every 5 rounds."):tr("Очки скаутинга общие с драфтом.","Scouting points are shared with the draft.")} {tr("Зарубежные составы основаны на данных сезона 2026/27.","Overseas rosters use the 2026/27 snapshot.")}</div>
  </section>;
}

function Deal({game,edit,c,budget,listed,league,club,cap}:Props & {
  c:Candidate; budget:number;listed:boolean;league:MarketLeague;
  club?:ReturnType<typeof marketClubs>[number];cap:number;
}){
  const ru=game.language==="ru";
  const tr=(a:string,b:string)=>ru?a:b;
  const p=c.player, id=p.id;
  const fee=internationalFee(c);
  const offer=game.internationalOffers?.find(o=>o.playerId===id&&o.team===game.user);
  const pending=offer?.status==="pending";
  const [salary,pay]=useState(offer?.salary??Math.max(wageFloor(game),c.desiredSalary));
  const [years,term]=useState(offer?.years??c.desiredYears);
  const [bonus,sign]=useState(offer?.signingBonus??.25);
  const [transferFee,release]=useState(offer?.transferFee??fee);
  const [role,promise]=useState<InternationalRole>(offer?.role??c.desiredRole);
  const [developmentPlan,develop]=useState(offer?.developmentPlan??true);
  const terms={salary,years,signingBonus:bonus,transferFee,role,developmentPlan};
  const contacted=c.contactedBy===game.user;
  const locked=c.transferStatus==="rights-restricted";
  const ready=c.scouted>=40;
  const step=pending?3:contacted?2:ready?1:0;
  const roleNames={depth:tr("Резерв","Depth"),rotation:tr("Ротация","Rotation"),"top-six":tr("Ведущая роль","Key player")};
  let score:number|undefined, problem="";
  if(contacted&&!pending){
    try{
      score=evaluateInternationalOffer(game,id,terms).score;
      if(transferFee<fee)problem=tr("Минимальная компенсация ","Minimum release fee ")+money(fee);
    }catch(error){problem=(error as Error).message}
  }
  function act(fn?:(g:Game)=>void){
    edit(g=>{
      if(!listed&&club)addMarketTarget(g,league,club.id,id);
      fn?.(g);
    });
  }
  const actionText=pending?tr("На рассмотрении","Under review"):contacted?tr("Отправить предложение","Submit offer"):ready?tr("Связаться с агентом","Contact agent"):tr("Скаутировать · 4 очка","Scout · 4 pts");
  const why=!game.competition&&["NHL","AHL"].includes(c.league)?tr("Игрок уже в системе НХЛ. Используй состав или переговоры об обмене.","This player belongs to an NHL organization. Use the roster or Trade Centre."):
    p.age<18||(!game.competition&&["WHL","OHL","USHL"].includes(c.league))?tr("Юниор находится в системе драфта или ещё не достиг возраста подписания.","Junior player subject to draft rights or age restrictions."):
    tr("Действуют права другого клуба. Прямое подписание недоступно.","Another club holds his rights. Direct signing is unavailable.");
  return <article className="im-deal">
    <div className="im-hero" style={{"--im-hue":club?.color||"#9077b9"} as React.CSSProperties}>
      <Photo p={p}/>
      {club?.logo&&<img className="im-crest" alt="" src={club.logo} onError={e=>e.currentTarget.hidden=true}/>}
      <div>
        <small>{c.league} <i/> {c.club}</small>
        <h3><PlayerLink player={p}/></h3>
        <span>{p.pos} · {ru?ageRu.format(p.age):p.age+" yrs"} {p.shoots?" · "+p.shoots:""}</span>
      </div>
      <span className="im-grade"><strong>{p.ovr}</strong>OVR</span>
    </div>
    <div className="im-ask">
      <div><small>{tr("Запрос за год","Asking AAV")}</small><b>{money(Math.max(wageFloor(game),c.desiredSalary))}</b></div>
      <div><small>{tr("Срок","Term")}</small><b>{c.desiredYears} {tr("г.","yr")}</b></div>
      <div><small>{tr("Потенциал","Potential")}</small><b>{potential(c)}</b></div>
    </div>
    {locked?<div className="im-lock"><LockKeyhole/><div><b>{label(c,ru)}{c.contractUntil>game.year?" · "+c.contractUntil:""}</b><p>{why}</p></div></div>:<>
    <div className="im-steps">{[tr("Скаутинг","Scout"),tr("Агент","Agent"),tr("Условия","Offer"),tr("Ответ","Decision")].map((s,i)=><span key={s} className={i===step?"current":i<step?"done":""}>{s}</span>)}</div>
    {!contacted?<div className="im-scout">
      <div><b>{tr("Отчёт скаута","Scout report")}</b><strong>{c.scouted}%</strong></div>
      <progress value={c.scouted} max={100}/>
      <p>{!ready?budget<4?tr("Недостаточно очков для отчёта. Нужно 4.","Not enough points for a report. You need 4."):tr("Для встречи с агентом нужно 40%. Один отчёт добавит 25 п. п.","Contact the agent at 40%. Each report adds 25 points."):tr("Можно обсудить условия с агентом.","You can now discuss terms with his agent.")}</p>
      <div>{tr("Конкуренты","Competing clubs")} <b>{c.competingOffers}</b></div>
      <div>{tr("Риск адаптации","Adaptation risk")} <b>{c.adaptationRisk}%</b></div>
      <div>{tr("Желаемая роль","Preferred role")} <b>{roleNames[c.desiredRole]}</b></div>
      <div>{tr("Компенсация","Release fee")} <b>{fee?money(fee):"—"}</b></div>
    </div>:pending?<div className="im-pending"><BadgeCheck/><b>{actionText}</b><p>{offer.message}</p><strong>{money(offer.salary)} × {offer.years} · {roleNames[offer.role]}</strong>
      <p>{tr("Бонус","Bonus")} {money(offer.signingBonus)} · {tr("Выкуп","Fee")} {money(offer.transferFee)}</p></div>:
      <div className="im-terms">
        {offer&&<p role="status">{offer.message}</p>}
        <label>{tr("Зарплата","AAV")} · $M<input value={salary} min={wageFloor(game)} type="number" step={.01} onChange={e=>pay(+e.target.value)}/></label>
        <label>{tr("Срок","Years")}<span className="im-years">{[1,2,3].map(n=><button key={n} aria-pressed={years===n} onClick={()=>term(n)}>{n}</button>)}</span></label>
        <label>{tr("Бонус","Bonus")} · $M<input type="number" min={0} step={.05} value={bonus} onChange={e=>sign(+e.target.value)}/></label>
        <label>{tr("Выкуп","Release fee")} · $M<input type="number" min={fee} step={.01} disabled={!fee} value={transferFee} onChange={e=>release(+e.target.value)}/></label>
        <label>{tr("Роль","Role")}<Select value={role} onChange={e=>promise(e.target.value as InternationalRole)}>{(Object.keys(roleNames) as InternationalRole[]).map(k=><option key={k} value={k}>{roleNames[k]}</option>)}</Select></label>
        <label className="im-check"><input type="checkbox" checked={developmentPlan} onChange={e=>develop(e.target.checked)}/>{tr("План развития","Development plan")}</label>
        {problem?<p role="alert">{problem}</p>:<div className="im-balance"><span>{tr("Оценка","Appeal")} <strong>{score}/100</strong></span><span>{tr("Вся сделка","Total outlay")} <b>{money(salary*years+bonus+transferFee)}</b></span><span>{tr("Останется","Cap left")} <b>{money(cap-salary)}</b></span></div>}
      </div>}
    {!pending&&<div className="im-actions">
      {contacted&&!pending&&<p>{tr("Останется на трансферы","Transfer funds left")} · {money(transferAccount(game,game.teams.find(x=>x.id===game.user)!).available-bonus-transferFee)}</p>}
      <button className="primary" disabled={!!problem||(!ready&&budget<4)} onClick={()=>act(g=>contacted?submitInternationalOffer(g,id,terms):ready?contactInternationalPlayer(g,id):scoutInternationalPlayer(g,id))}>
        {contacted?<Send/>:ready?<MessageSquare/>:<Binoculars/>}{actionText}<ArrowRight/>
      </button>
      {(!listed||ready&&c.scouted<100)&&<button disabled={listed&&budget<4} onClick={()=>act(listed?g=>scoutInternationalPlayer(g,id):undefined)}>
        {listed?tr("Ещё один отчёт · 4 очка","Scout again · 4 pts"):tr("В мой список","Add to shortlist")}
      </button>}
    </div>}
    </>}
  </article>;
}
