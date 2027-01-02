import {clubs as nhlClubs} from "../engine/database";
import {nhlBlock,nhlReserve} from "../engine/nhlReserve";
import {independentIds,northCompetitions,openMarket} from "../engine/expandedRules";
import {ProtectionNote,ProtectionField} from "./TradeProtection";
import {protectionYear,type TradeProtection} from "../engine/tradeProtection";
import {ReleaseField,ClauseNote} from "./ReleaseClause";
import {type ReleaseClause} from "../engine/releaseClauses";
import {funds as displayFunds} from "../engine/europePay";
import {amountProps} from "./PaySource";
import {transferAccount} from "../engine/leagueMarket";
import { useMemo, useRef, useState, useLayoutEffect } from "react";
import { ArrowRight, BadgeCheck, Binoculars, BookMarked, Check, ChevronRight, Coins, Globe2, LockKeyhole, MessageSquare, Search, Send, Wallet } from "lucide-react";
import { firstDivisionIds, secondDivisionIds, leagues } from "../engine/worldRules";
import { addMarketTarget, marketClubs, marketLeague, marketRoster, reportedPlayers, northLeagues, type MarketLeague } from "../engine/marketDirectory";
import { scoutInternationalPlayer, contactInternationalPlayer, evaluateInternationalOffer, submitInternationalOffer, internationalPoints } from "../engine/international";
import { internationalExit, scoutReport, scoutingGrade } from "../engine/scouting";
import { ScoutIntel, ScoutOrders } from "./ScoutDossier";
import { wageFloor,signingCap } from "../engine/dealRules";
import { signingPayroll } from "../engine/contracts";
import type { Game, InternationalRole, InternationalCandidate as Candidate, Player } from "../engine/types";
import { portraitUrl } from "./portrait";
import { PlayerLink } from "./links";
import Select from "./Select";

type Props={game:Game;edit:(fn:(g:Game)=>void)=>void};
const ageRu=new Intl.NumberFormat("ru",{style:"unit",unit:"year",unitDisplay:"long"});

const key=(s:string)=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[. ’'-]/g,"");
const label=(c:Candidate,ru:boolean)=>c.transferStatus==="free"?(ru?"Свободен":"Free agent"):
  c.transferStatus==="rights-restricted"?(ru?"Права клуба":"Rights held"):(ru?"Выкуп":"Release fee");

function Photo({p}:{p:Player}){
  const [failed,setFailed]=useState(false);
  const url=portraitUrl(p);
  return <span className={"im-photo"+(url?.startsWith("https://assets.leaguestat.com/")?" im-portrait":"")}>{url&&!failed?<img src={url} alt="" loading="lazy" onError={()=>setFailed(true)}/>:<b>{p.name.split(" ").map(w=>w[0]).slice(0,2).join("")}</b>}</span>;
}
export default function InternationalMarket({game,edit}:Props){
  const money=(n:number)=>displayFunds(n,game);
  const ru=game.language==="ru";
  const tr=(a:string,b:string)=>ru?a:b;
  const [page,setPage]=useState<"search"|"shortlist"|"reports">("search");
  const list=page!=="search";
  const [league,setLeague]=useState<MarketLeague>(game.competition==="AHL"?"NHL":game.competition?"AHL":"USHL");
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
  const roster=useMemo(()=>page==="reports"?reportedPlayers(game):list?prospects:marketRoster(game,league,clubId),[game,league,clubId,page,list,prospects]);
  const grades = useMemo(()=>new Map(roster.map(c=>[c,scoutingGrade(game,c.player,c)])),[game,roster]);
  const filtered=useMemo(()=>{
    const salary = new Map<Candidate,number>();
    if(sort==="salary")for(const c of roster)salary.set(c,scoutReport(game,c.player,c).salary??Infinity);

    const q=key(query);
    return roster.filter(c=>(!open||c.transferStatus!=="rights-restricted")&&(!pos||c.player.pos===pos)
      &&(!q||key(c.player.name+" "+c.club+" "+c.league).includes(q)))
      .sort((a,b)=> (sort==="age"?a.player.age-b.player.age:sort==="salary"?salary.get(a)!-salary.get(b)!:
        sort==="scout"?grades.get(b)!.level-grades.get(a)!.level:0)
        ||grades.get(b)!.mid-grades.get(a)!.mid||a.player.name.localeCompare(b.player.name));
  },[game,query,roster,pos,open,sort,grades]);
  const active=filtered.find(c=>c.player.id===selected)??filtered[0];
  const level=active && grades.get(active)!.level;
  const index=filtered.indexOf(active);
  // Scouting can reorder the list. Keep the chosen row visible without moving the page.
  useLayoutEffect(()=>{
    const box=scroll.current;
    if(!box||!selected||index<0)return;
    if(index>=limit){more(index+1);return;}
    const row=box.querySelector<HTMLElement>('.im-row[aria-pressed=true]');
    if(!row)return;
    const top=row.getBoundingClientRect().top-box.getBoundingClientRect().top;
    if(top<0||top+row.offsetHeight>box.clientHeight)box.scrollTop+=top-box.clientHeight/2+row.offsetHeight/2;
  },[selected,level,index,limit]);
  const budget=internationalPoints(game);
  const cap=signingCap(game,game.teams.find(t=>t.id===game.user))-signingPayroll(game,game.teams.find(t=>t.id===game.user)!);
  const source=active&&list?marketLeague(active.league):league;
  const club=active&&(list?marketClubs(game,source):clubs).find(c=>c.name===active.club);
  const listed=prospects.some(c=>c.player.id===active?.player.id);
  function reset(){
    select("");more(40);
    if(scroll.current)scroll.current.scrollTop=0;
  }
  function changePage(next:typeof page){
    setPage(next);search("");position("");available(false);reset();
  }
  function choose(c:Candidate){
    select(c.player.id);
    if(window.matchMedia("(max-width: 860px)").matches)panel.current?.scrollIntoView({block:"start",behavior:"smooth"});
  }
  if(game.competition==="PWHL")return <section className="world-market"><h3>PWHL</h3><p>{tr("Для усиления состава откройте свободных агентов или составы соперниц. Переходы из мужских лиг недоступны.","Use free agency or explore other PWHL rosters. Transfers from men's leagues are unavailable.")}</p></section>;
  return <section className="world-market" aria-label={tr("Международный рынок","International market")}>
    <div className="im-head">
      <div><h2>{tr("Международный рынок","International market")}</h2>
        <div className="im-tabs">
          <button aria-pressed={!list} onClick={()=>changePage("search")}><Globe2/>{tr("Поиск по лигам","Explore leagues")}</button>
          <button aria-pressed={page==="shortlist"} onClick={()=>changePage("shortlist")}><BookMarked/>{tr("Мой список","My shortlist")} <b>{prospects.length}</b></button>
          <button aria-pressed={page==="reports"} onClick={()=>changePage("reports")}><Binoculars/>{tr("Отчёты","Reports")}</button>
        </div>
      </div>
      <div className="im-funds">
        <div><Binoculars/><span>{tr("Очки скаутинга","Scouting points")}<strong>{budget}</strong></span></div>
        <div><Coins/><span>{tr("Трансферы","Transfer funds")}<strong>{money(transferAccount(game,game.teams.find(t=>t.id===game.user)!).available)}</strong></span></div>
        <div><Wallet/><span>{tr("Под потолком","Cap space")}<strong>{money(cap)}</strong></span></div>
      </div>
    </div>
    <div className="im-columns">
      <div className="im-browser">
        <div className="im-filters">
          {!list&&<>
            <Select aria-label={tr("Лига","League")} value={league} onChange={e=>{setLeague(e.target.value as MarketLeague);setClubId("");changePage("search")}}>
              <optgroup label={tr("Северная Америка","North America")}>{["NHL",...northCompetitions].filter(l=>openMarket(l,game.competition)).map(l=><option key={l}>{l}</option>)}</optgroup>
              {[[...firstDivisionIds,...independentIds],secondDivisionIds].map((ids,index)=>
                <optgroup key={index} label={index?tr("Вторые лиги","Second divisions"):tr("Высшие лиги","Top divisions")}>
                  {ids.filter(id=>openMarket(id,game.competition)).map(id=>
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
            const p=c.player, grade=grades.get(c)!;
            return <button key={p.id} aria-pressed={active===c} onClick={()=>choose(c)} className="im-grid im-row">
              <span className="im-who"><Photo p={p}/><span><strong>{p.name}</strong><small>{p.pos} · {list?c.league+" · ":""}{c.club}</small></span></span>
              <span>{p.age}</span><b className={"im-ovr"+(grade.exact?" sc-confirmed":"")}>{grade.ovr}</b><span>{grade.potential}</span>
              <span className={"im-status "+c.transferStatus}>{nhlReserve(game,c.player)?.team && c.transferStatus==="rights-restricted"?"NHL · "+nhlReserve(game,c.player)!.team:label(c,ru)}</span><ChevronRight/>
            </button>;
          })}
          {filtered.length>limit&&<button className="im-more" onClick={()=>more(limit+40)}>{tr("Показать ещё","Show more")} · {filtered.length-limit}</button>}
          {!filtered.length&&<div className="im-empty">{page==="reports"&&!roster.length?<>{tr("В этом сезоне нет отчётов по игрокам на рынке.","No reports on current market players this season.")}
              <button onClick={()=>changePage("search")}>{tr("Найти игрока","Find a player")}</button></>:<>
              {tr("Нет игроков с такими фильтрами","No players match these filters")}
              <button onClick={()=>{changePage(page);setClubId("")}}>{tr("Сбросить фильтры","Reset filters")}</button></>}</div>}
        </div>
      </div>
      <div ref={panel} className="im-panel">
        {active?<Deal key={active.player.id+":"+grades.get(active)!.level} pin={()=>select(active.player.id)} c={active} {...{game,edit,cap,budget,listed}} league={source} club={club}/>:
          <div className="im-empty"><Search/>{tr("Выбери игрока в списке","Choose a player from the list")}</div>}
      </div>
    </div>
    <div className="im-note">{game.competition?tr("Скаутинг пополняется на 4 очка каждые 5 туров.","Scouting replenishes by 4 points every 5 rounds."):tr("Очки скаутинга общие с драфтом.","Scouting points are shared with the draft.")} {tr("Зарубежные составы основаны на данных сезона 2026/27.","Overseas rosters use the 2026/27 snapshot.")}</div>
  </section>;
}

function Deal({game,edit,c,budget,listed,league,club,cap,pin}:Props & {
  pin:()=>void;
  c:Candidate; budget:number;listed:boolean;league:MarketLeague;
  club?:ReturnType<typeof marketClubs>[number];cap:number;
}){
  const money=(n:number)=>displayFunds(n,game);
  const ru=game.language==="ru";
  const tr=(a:string,b:string)=>ru?a:b;
  const p=c.player, id=p.id;
  const report=scoutReport(game,p,c);
  const funds=transferAccount(game,game.teams.find(x=>x.id===game.user)!).available;
  const offer=game.internationalOffers?.find(o=>o.playerId===id&&o.team===game.user);
  const pending=offer?.status==="pending";
  const [salary,pay]=useState(offer?.salary??Math.max(wageFloor(game),report.salary??0));
  const [years,term]=useState(offer?.years??report.years??1);
  const [bonus,sign]=useState(offer?.signingBonus??(game.competition?0:.25));
  const [transferFee,release]=useState(offer?.transferFee??report.fee??0);
  const [role,promise]=useState<InternationalRole>(offer?.role??report.role??"rotation");
  const [developmentPlan,develop]=useState(offer?.developmentPlan??true);
  const [protection,setProtection]=useState<TradeProtection|undefined>(offer?.tradeProtection);
  const firstYear=game.year+Number(game.phase==="offseason");
  const tradeProtection=protection&&protectionYear(game,p,firstYear)<firstYear+years?protection:undefined;
  const [clause,setClause]=useState<ReleaseClause|undefined>(offer?.releaseClause);
  const fixed=report.exact&&!!internationalExit(game,c);
  const [playerExit,setExit]=useState(offer?.playerExit??0);
  const terms={salary,years,signingBonus:bonus,transferFee:fixed?report.fee??transferFee:transferFee,role,developmentPlan,tradeProtection,releaseClause:clause,playerExit:playerExit||undefined};
  const contacted=c.contactedBy===game.user;
  const hold=nhlBlock(game,p);
  const rights=nhlReserve(game,p);
  const owner=rights&&nhlClubs.find(([code])=>code===rights.team);
  const locked=!!hold||c.transferStatus==="rights-restricted";
  const ready=report.level>=40;
  const step=pending?3:contacted?2:ready?1:0;
  const roleNames={depth:tr("Резерв","Depth"),rotation:tr("Ротация","Rotation"),"top-six":tr("Ведущая роль","Key player")};
  let score:number|undefined, problem="";
  if(contacted&&!pending){
    try{
      score=evaluateInternationalOffer(game,id,terms).score;
      if(report.exact&&report.fee&&terms.transferFee<report.fee)problem=tr("Минимальная компенсация ","Minimum release fee ")+money(report.fee);
      else if(!fixed&&c.transferStatus==="release-required"&&!terms.transferFee)problem=tr("Укажи свою цену выкупа или уточни её у скаута.","Enter your bid for the release fee or upgrade the report.");
    }catch(error){problem=(error as Error).message}
  }
  function act(fn?:(g:Game)=>void){
    pin();
    edit(g=>{
      if(!locked&&!listed&&club)addMarketTarget(g,league,club.id,id);
      fn?.(g);
    });
  }
  const actionText=pending?tr("На рассмотрении","Under review"):contacted?tr("Отправить предложение","Submit offer"):tr("Связаться с агентом","Contact agent");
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
      <span className="im-grade"><strong>{report.ovr}</strong>OVR</span>
    </div>
    {locked&&<div className="im-lock"><LockKeyhole/><div>
      <b>{hold&&owner?owner[1]+" "+owner[2]:label(c,ru)}{!hold&&c.contractUntil>game.year?" · "+c.contractUntil:""}</b>
      <p>{hold||why}</p>
    </div></div>}
    {!locked&&report.exact&&<ClauseNote g={game} p={p} active={fixed}/>}
    {pending&&<ProtectionNote g={game} terms={offer.tradeProtection} next/>}
    {pending&&<ClauseNote g={game} clause={offer.releaseClause} next/>}
    <ScoutIntel game={game} report={report} ru={ru} restricted={locked}/>
    {!report.exact&&!pending&&<ScoutOrders game={game} ru={ru} restricted={locked} points={budget} funds={funds} level={report.level}
      buy={service=>act(g=>scoutInternationalPlayer(g,id,service,locked?p:undefined))}/>}
    {!locked&&<>
    <div className="im-steps">{[tr("Скаутинг","Scout"),tr("Агент","Agent"),tr("Условия","Offer"),tr("Ответ","Decision")].map((s,i)=><span key={s} className={i===step?"current":i<step?"done":""}>{s}</span>)}</div>
    {!contacted?null:pending?<div className="im-pending"><BadgeCheck/><b>{actionText}</b><p>{offer.message}</p><strong>{money(offer.salary)} × {offer.years} · {roleNames[offer.role]}</strong>
      <p>{tr("Бонус","Bonus")} {money(offer.signingBonus)} · {tr("Выкуп","Fee")} {money(offer.transferFee)}</p></div>:
      <div className="im-terms">
        {offer&&<p role="status">{offer.message}</p>}
        <label>{tr("Зарплата","AAV")} · {game.competition?"€":"$M"}<input {...amountProps(game,salary,pay,wageFloor(game))}/></label>
        <label>{tr("Срок","Years")}<span className="im-years">{[1,2,3].map(n=><button key={n} aria-pressed={years===n} onClick={()=>term(n)}>{n}</button>)}</span></label>
        <label>{tr("Бонус","Bonus")} · {game.competition?"€":"$M"}<input {...amountProps(game,bonus,sign,0,.05)}/></label>
        <label>{tr("Выкуп","Release fee")} · {game.competition?"€":"$M"}<input disabled={fixed||c.transferStatus!=="release-required"} {...amountProps(game,terms.transferFee,release)}/></label>
        <label>{tr("Роль","Role")}<Select value={role} onChange={e=>promise(e.target.value as InternationalRole)}>{(Object.keys(roleNames) as InternationalRole[]).map(k=><option key={k} value={k}>{roleNames[k]}</option>)}</Select></label>
        {!game.competition&&p.age>24&&<ProtectionField g={game} p={p} years={years} firstYear={firstYear} value={tradeProtection} onChange={setProtection}/>}
        {game.competition&&<label>{tr("Выкуп игроком","Player exit fee")} · €<input {...amountProps(game,playerExit,setExit,0,.01,salary*4)}/></label>}
        <ReleaseField g={game} p={p} years={years} wage={report.exact?report.salary:undefined} value={clause} onChange={setClause}/>
        <label className="im-check"><input type="checkbox" checked={developmentPlan} onChange={e=>develop(e.target.checked)}/>{tr("План развития","Development plan")}</label>
        {problem?<p role="alert">{problem}</p>:<div className="im-balance">{report.exact&&<span>{tr("Оценка","Appeal")} <strong>{score}/100</strong></span>}<span>{tr("Вся сделка","Total outlay")} <b>{money(salary*years+bonus+terms.transferFee)}</b></span><span>{tr("Останется","Cap left")} <b>{money(cap-salary)}</b></span></div>}
      </div>}
    {!pending&&(ready||!listed)&&<div className="im-actions">
      {contacted&&!pending&&<p>{tr("Останется на трансферы","Transfer funds left")} · {money(funds-bonus-terms.transferFee)}</p>}
      {ready&&<button className="primary" disabled={!!problem} onClick={()=>act(g=>contacted?submitInternationalOffer(g,id,terms):contactInternationalPlayer(g,id))}>
        {contacted?<Send/>:<MessageSquare/>}{actionText}<ArrowRight/>
      </button>}
      {!listed&&<button onClick={()=>act()}><BookMarked/>{tr("В мой список","Add to shortlist")}</button>}
    </div>}
    </>}
  </article>;
}
