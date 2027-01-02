import {SheetDesk,Wire,OptionalTerms} from "./ContractRulesDesk";
import type {Extras} from "../engine/contractExtras";
import {assignmentBlock} from "../engine/nhlReserve";
import {ProtectionNote,ProtectionField} from "./TradeProtection";
import {agentProtection,meetsProtection,protectionYear,type TradeProtection} from "../engine/tradeProtection";
import {ReleaseField,ClauseNote} from "./ReleaseClause";
import {clauseWage,type ReleaseClause} from "../engine/releaseClauses";
import {funds,payrollLimit,importedPay,clubCost} from "../engine/europePay";
import {amountProps,PaySource,payWords} from "./PaySource";
import { loanLabel } from "../engine/loans";
import { Impact, DraftRights, DepthStrip } from "./DealRoom";
import { LoanOffice } from "./EuropeanOffice";
import { roleLabel, counterDeadline } from "../engine/freeAgency";
import { negotiationAsk, committedNextSeason } from "../engine/contracts";
import { rookieGames,nextCap,termLimit, contractMinimum, wageFloor, base } from "../engine/dealRules";
import { textFor } from "../engine/text";
import {ContractOffice, DomesticMarket} from "./MarketOffice";
import {blockedRegistration} from "../engine/leagueMarket";
import { intlLocale } from "../i18n/locales";
import { ArrowUpRight, Clock3, FilePenLine } from "lucide-react";
import { PlayerPortrait } from "./PlayerCard";
import PlayerDirectory from "./PlayerDirectory";
import { useEffect,useRef, useState } from "react";
import type { Game, Player } from "../engine/types";
import { askingSalary, canRenew, salaryTotal, signContract } from "../engine/contracts";
import { advanceDay, ensureManagementState, openingGameNeedsCaptain } from "../engine/management";
import {
  hasMetFreeAgent, meetFreeAgent, OFFER_ROLES, desiredFreeAgentRole, desiredFreeAgentYears, freeAgentInterest,
  proposeFreeAgentContract, withdrawFreeAgentOffer,
  type PromisedRole, type FreeAgentOffer,
} from "../engine/freeAgency";
import { Crest, Panel } from "./components";
import InternationalMarket from "./InternationalMarket";
import { ClubLink, PlayerLink } from "./links";
import Select from "./Select";

export default function ContractCenter({
  game,
  edit,
  onChooseStrategy,initialAgent,
}: {
  initialAgent?:string;
  game: Game;
  edit: (fn: (g: Game) => void) => void;
  onChooseStrategy: () => void;
}) {
  const team = game.teams.find((t) => t.id === game.user)!;
  const negotiation = useRef<HTMLDivElement>(null);
  const opening=team.players.filter(p=>canRenew(p,game)).sort((a,b)=>base(b)-base(a))[0];
  const [selected, setSelected] = useState(opening?.id??"");
  const [section,go]=useState(game.summerMarket?.sheets.some(s=>!s.result&&s.owner===game.user)?"sheets":"talk");
  const [extras,setExtras]=useState<Extras>();
  const l=textFor(game);
  const own=(p:Player)=>team.players.some(x=>x.id===p.id);
  const talks=(p:Player)=>own(p)?negotiationAsk(game,team,p):askingSalary(p,game,game.user);
  const [years, setYears] = useState(opening?Math.max(desiredFreeAgentYears(opening),opening.years):2);
  const [salary, setSalary] = useState(opening?talks(opening):wageFloor(game));
  const [protection,setProtection]=useState<TradeProtection>();
  const [clause,setClause]=useState<ReleaseClause>();
  const [message, setMessage] = useState("");
  const [role, setRole] = useState<PromisedRole>("middle-six");
  const ru = game.language === "ru";
  ensureManagementState(game);
  const market = [
    ...team.players.filter((p) => canRenew(p,game)),
    ...(game.freeAgents || []).filter(p=>!assignmentBlock(game,p)),
  ];
  const player = market.find((p) => p.id === selected);
  const choose = (p: Player) => {
    setSelected(p.id);
    const counter=[...(game.freeAgentOffers??[])].reverse().find(x=>x.playerId===p.id&&x.teamId===game.user&&x.status==="countered");
    setClause(counter?.releaseClause);
    setExtras(counter?.contractExtras);
    setProtection(counter?.tradeProtection);
    go("talk");
    setSalary(talks(p));
    setYears(own(p) ? Math.max(desiredFreeAgentYears(p),p.years) : desiredFreeAgentYears(p));
    setRole(desiredFreeAgentRole(p,team));
    setMessage("");
  };
  useEffect(()=>{
    if(!initialAgent)return;
    const player=game.freeAgents?.find(p=>p.id===initialAgent);
    if(!player)return;
    choose(player);
    const id=window.setTimeout(()=>negotiation.current?.scrollIntoView?.({block:"start"}),80);
    return ()=>window.clearTimeout(id);
  },[initialAgent]);
  const roster = [...team.players, ...(team.farm ?? [])];
  const renewing = !!player && team.players.some(p=>p.id===player.id);
  const firstYear=game.year+Number(renewing&&player?.years===1||game.phase==="offseason");
  const required=player&&agentProtection(game,player,team.id,years,firstYear);
  const missingProtection=!meetsProtection(required,protection)||
    (protection?.kind==="M-NTC"&&(!protection.teams.length||protection.teams.length>=game.teams.length-1));
  const changeTerms=(term:number,next?:ReleaseClause)=>{
    if(player){
      const target=(length:number,c?:ReleaseClause)=>clauseWage(game,player,length,talks(player),contractMinimum(game,player,renewing&&player.years===1),c);
      // Keep tracking the agent's price only until the manager types a custom wage.
      if(salary===target(years,clause))setSalary(target(term,next));
    }
    if(player&&protection&&protectionYear(game,player,firstYear)>=firstYear+term)setProtection(undefined);
    setYears(term);
    setClause(next);
    setMessage("");
  };
  const blocked=player&&!renewing?blockedRegistration(game,team,player):"";
  const offers = [...(game.freeAgentOffers ?? [])].filter(o=>o.teamId===game.user).reverse();
  const latest = offers.find(o => o.playerId===selected && ["pending","countered"].includes(o.status));
  const decision = offers.find(o=>o.playerId===selected);
  const activeCount = offers.filter(o => o.status==="pending").length;
  const pending = latest?.status==="pending" ? latest : undefined;
  const roleName = (value: PromisedRole) => player?roleLabel(game,player,value):({
    depth:ru?"Игрок ротации":"Rotation", "middle-six":ru?"Второе–третье звено":"Middle six",
    "top-six":ru?"Ведущие звенья":"Top six", star:ru?"Лидер команды":"Franchise player",
  })[value];
  const cash = (n:number) => game.competition ? funds(n,game) : "$"+n.toLocaleString(intlLocale(game.language),{minimumFractionDigits:2,maximumFractionDigits:2})+(ru?" млн":"M");
  const shortDate = (date:string) => new Date(date+"T12:00:00Z").toLocaleDateString(intlLocale(game.language),{day:"numeric",month:"long",timeZone:"UTC"});
  const ruStatus: Record<FreeAgentOffer["status"], [string,string]> = {
    pending:["На рассмотрении","Under review"],countered:["Встречное предложение","Counteroffer"],
    accepted:["Подписан","Signed"],rejected:["Отказ","Declined"],
    "signed-elsewhere":["Подписал другой клуб","Signed elsewhere"],
    withdrawn:["Отозвано","Withdrawn"],expired:["Истекло","Expired"],
  };
  const offerPlayer = (offer: FreeAgentOffer) => market.find(x=>x.id===offer.playerId) ??
      team.players.find(x=>x.id===offer.playerId) ??
      game.teams.flatMap(x=>x.players).find(x=>x.id===offer.playerId);
  const offerName = (offer:FreeAgentOffer)=>offerPlayer(offer)?.name??offer.playerId;
  const agentExplanation = (offer: FreeAgentOffer) => {
    const map: Record<string,[string,string]> = {
      reviewing:["Агент рассматривает условия и интерес других клубов.","Agent is evaluating the terms and competing interest."],
      salary:["Агент просит увеличить зарплату.","The agent requests a higher salary."],
      role:["Игрок хочет более значимую роль в команде.","The player wants a more prominent role."],
      term:["Игрок рассчитывает на более долгий контракт.","The player requests a longer agreement."],
      "club-fit":["Игрок не видит клуб подходящим для своей карьеры.","The player does not see your club as the right career fit."],
      accepted:["Соглашение зарегистрировано. Хоккеист перешёл в клуб.","The contract is signed and the player joined your roster."],
      competitor:["Другой клуб убедил игрока принять его предложение.","A competing club convinced the player to sign elsewhere."],
      cap:["Невозможно завершить сделку из-за ограничений состава или потолка.","The roster or cap restrictions blocked the signing."],
      unavailable:["Игрок больше не является свободным агентом.","The player is no longer available."],
      withdrawn:["Предложение отозвано.","The offer was withdrawn."],
      expired:["Срок действия встречного предложения закончился.","The counteroffer expired."],
    };
    return (map[offer.agentResponse] ?? map.reviewing)[ru?0:1];
  };
  const count=offers.filter(o=>["countered","pending"].includes(o.status)).length;
  const tabs=[
    ["talk",l("Переговоры","Negotiations")],
    ...(!game.competition?[["wire",l("Драфт отказов","Waivers")+" · "+(game.waivers?.length??0)],["sheets",l("Оффер-шиты","Offer sheets")]]:[]),
    ["free",l("Свободные агенты","Free agents")+" · "+(game.freeAgents?.length??0)],
    ...(game.competition?[["fees",l("Трансферы","Transfers")],["loans",l("Аренда","Loans")]]:[["rights",l("Права на игроков","Draft rights")]]),
    ["world",l("Международный рынок","International")],
    ["mail",l("Ответы агентов","Agent inbox")+(count?" · "+count:"")],
    ["books",l("Контракты клуба","Payroll")],
  ];
  const pendingCost=offers.filter(o=>o.status==="pending").reduce((n,o)=>n+o.salary,0);
  const yearsMax=termLimit(game,renewing);
  const cap=payrollLimit(game,team);
  const expiring=team.players.filter(p=>canRenew(p,game)).sort((a,b)=>base(b)-base(a));
  return (
    <div className="contract-desk dr-desk">
      <header className="dr-mast">
        <Crest team={team} size={66}/>
        <div><small>{team.name.toLowerCase().includes(team.city.toLowerCase())?team.name:team.city+" "+team.name} · {game.year}/{String(game.year+1).slice(-2)}</small><h1>{l("Контракты и рынок","Contracts & free agency")}</h1></div>
        <div className="dr-stats">
          <div><small>{game.competition?payWords(game)[8]:l("Зарплаты","Payroll")}</small><b>{cash(salaryTotal(team))}</b></div>
          <div><small>{game.competition?l("Остаток бюджета","Budget left"):l("Свободно","Cap space")}</small><b>{cash(cap-salaryTotal(team))}</b></div>
          <div><small>{l("Свободно в","Room in")} {game.year+1}/{String(game.year+2).slice(-2)}</small><b title={l("Потолок","Salary cap")+" · "+cash((game.competition?cap:nextCap(game)))}>{cash((game.competition?cap:nextCap(game))-committedNextSeason(game,team))}</b></div>
        </div>
      </header>
      {game.competition&&<PaySource game={game}/>}
      <nav className="dr-nav">{tabs.map(([key,label])=><button key={key} aria-pressed={section===key} onClick={()=>go(key)}>{label}</button>)}</nav>
      {section==="books"&&<ContractOffice game={game} edit={edit}/>}
      {section==="wire"&&<Wire game={game} edit={edit}/>}
      {section==="sheets"&&<SheetDesk game={game} edit={edit}/>}
      {section==="free"&&<PlayerDirectory game={game} onNegotiate={p=>{
        choose(p);
        window.requestAnimationFrame(()=>negotiation.current?.scrollIntoView?.({block:"start"}));
      }}/>}
      {section==="rights"&&<DraftRights game={game} edit={edit}/>}
      {section==="fees"&&<DomesticMarket game={game} edit={edit}/>}
      {section==="loans"&&<LoanOffice game={game} edit={edit}/>}
      {section==="talk"&&<>
      <section ref={negotiation} className="neg-room" aria-labelledby="neg-title">
        <header className="neg-head"><h2 id="neg-title"><FilePenLine size={21}/>{ru?"Контрактные переговоры":"Contract negotiations"}</h2>
          <div className="neg-picker">
            <Select aria-label="Contract player" value={selected} onChange={(e) => {
              const p = market.find(p=>p.id===e.target.value);
              if (p) choose(p); else setSelected("");
            }}>
              <option value="">{ru ? "Выберите игрока" : "Choose player"}</option>
              <optgroup label={ru ? "Продления" : "Extensions"}>
                {team.players.filter(p=>canRenew(p,game)).map(p=>
                  <option key={p.id} value={p.id}>{p.name} · {p.pos} · {p.ovr} OVR</option>)}
              </optgroup>
              <optgroup label={ru ? "Свободные агенты" : "Free agents"}>
                {(game.freeAgents ?? []).map(p=>
                  <option key={p.id} value={p.id}>{p.name} · {p.pos} · {p.ovr} OVR</option>)}
              </optgroup>
            </Select>
          </div>
        </header>
        {!player && decision && <div className="neg-response" role="status">
          <strong>{offerName(decision)} · {ruStatus[decision.status][ru?0:1]}</strong>
          <p>{agentExplanation(decision)} {decision.competingTeamId??""}</p>
        </div>}
        {!player && <div className="neg-candidates">{market.length ? [...market].sort((a,b)=>b.ovr-a.ovr).slice(0,3).map(p=>
          <button key={p.id} onClick={()=>choose(p)}><PlayerPortrait player={p} size={54}/><span><small>{p.pos} · {p.ovr} OVR</small><strong>{p.name}</strong><small>{team.players.some(x=>x.id===p.id)?(ru?"Продление":"Extension"):(ru?"Свободный агент":"Free agent")}</small></span><ArrowUpRight size={16}/></button>
        ) : <p>{ru?"Сейчас нет игроков, доступных для переговоров.":"No players are available for talks."}</p>}</div>}
        {player && <div className="neg-layout">
          <aside className="neg-player">
            <div className="neg-identity"><PlayerPortrait player={player} size={94}/><div><small>{player.pos} · {base(player)} OVR · {player.age} {l("лет","yrs")}</small><h3>{player.name}</h3></div></div>
            <dl><div><dt>{ru?"Запрос за сезон":"Asking salary"}</dt><dd>{cash(clauseWage(game,player,pending?.years??years,talks(player),contractMinimum(game,player,renewing&&player.years===1),pending?.releaseClause??clause))}</dd></div>
              <div><dt>{ru?"Желаемый срок":"Desired term"}</dt><dd>{desiredFreeAgentYears(player)} {ru?"г.":"yr"}</dd></div>
              {!renewing && <div><dt>{ru?"Желаемая роль":"Desired role"}</dt><dd>{roleName(desiredFreeAgentRole(player,team))}</dd></div>}
              {renewing&&<div><dt>{l("Сейчас","Current AAV")}</dt><dd>{cash(player.salary)} · {player.contractStatus??"—"}</dd></div>}
            </dl>
            {renewing&&<><ClauseNote g={game} p={player}/><ProtectionNote g={game} p={player}/></>}
            <DepthStrip game={game} team={team} p={player}/>
            {!renewing && (hasMetFreeAgent(game,player.id) ? <>
              <label className="neg-interest">{ru?"Интерес к клубу":"Club interest"} <b>{freeAgentInterest(game,player,team)}/100</b>
                <progress value={freeAgentInterest(game,player,team)} max={100}/></label>
              <blockquote>{freeAgentInterest(game,player,team)>=60 ? (ru?"«Мне интересен ваш клуб. Готов обсудить контракт».":"“I like what your club has to offer. Let's talk terms.”") : freeAgentInterest(game,player,team)>=40 ? (ru?"«Готов выслушать условия. Для меня важно место в составе».":"“I'll listen. Where I fit in the lineup matters to me.”") : (ru?"«У меня есть сомнения насчёт перехода. Посмотрю, какую роль вы предложите».":"“I have reservations about joining. I'd like to see what role you offer.”")}</blockquote>
            </> : <button onClick={()=>edit(g=>meetFreeAgent(g,player.id))}>{ru?"Спросить игрока об интересе к клубу":"Ask about interest in joining"}</button>)}
          </aside>
          <div className="neg-sheet">
            <div className="neg-sheet-title"><h3>{pending ? (ru?"Отправленное предложение":"Submitted offer") : (ru?"Ваше предложение":"Your offer")}</h3><Crest team={team} size={32}/></div>
            <div className="neg-terms">
              <label><small>{ru?"Зарплата за сезон":"Annual salary"} · {game.competition?"€":ru?"млн $":"$M"}</small>{pending?<strong>{cash(pending.salary)}</strong>:<input aria-label="Contract salary" {...amountProps(game,salary,setSalary,contractMinimum(game,player,renewing&&player.years===1),.01,game.rules.cap*.2)}/>}</label>
              <label><small>{ru?"Срок, лет":"Term, years"}</small>{pending?<strong>{pending.years}</strong>:<input aria-label="Contract years" type="number" min="1" max={yearsMax} value={years} onChange={e=>changeTerms(+e.target.value,clause)}/>}</label>
            </div>
            {!pending&&<div className="dr-switch">{Array.from({length:yearsMax},(_,i)=><button key={i} aria-pressed={years===i+1} onClick={()=>changeTerms(i+1,clause)}>{i+1}</button>)}</div>}
            {!renewing && <label className="neg-role"><small>{ru?"Роль в команде":"Squad role"}</small>{pending?<b>{roleName(pending.role)}</b>:<select aria-label="Promised player role" value={role} onChange={e=>setRole(e.target.value as PromisedRole)}>{OFFER_ROLES.map(key=><option key={key} value={key}>{roleName(key)}</option>)}</select>}</label>}
            <ProtectionField g={game} p={player} years={years} firstYear={firstYear}
              value={pending?pending.tradeProtection:protection} disabled={!!pending}
              onChange={v=>{setProtection(v);setMessage("")}}/>
            <ReleaseField g={game} p={player} years={years} wage={talks(player)} value={pending?pending.releaseClause:clause} disabled={!!pending}
              onChange={next=>changeTerms(years,next)}/>
            <OptionalTerms g={game} p={player} salary={pending?.salary??salary} renewal={renewing&&player.years===1} extras={pending?pending.contractExtras:extras} disabled={!!pending} onChange={v=>{setExtras(v);setMessage("")}}/>
            <div className="neg-total"><span>{ru?"Сумма контракта":"Total contract value"}</span><strong>{cash((pending?.salary??salary)*(pending?.years??years)+(game.competition?((pending?pending.contractExtras:extras)?.bonus??0):0))}</strong></div>
        <Impact game={game} team={team} p={player} clause={pending?pending.releaseClause:clause} renewal={renewing} salary={pending?.salary??salary} years={pending?.years??years} role={pending?.role??role}/>
        {latest && <div className="neg-response">
          <strong><Clock3 size={15}/> {ruStatus[latest.status][ru?0:1]}</strong>
          {!pending && <p>{agentExplanation(latest)}</p>}
          {latest.status==="pending" && <p>{ru ? "Ожидаемый ответ" : "Expected decision"}: {shortDate(latest.decisionDate)}</p>}
          {latest.status==="countered" && <div className="free-agent-counter"><b>{l("До","Until")} {shortDate(counterDeadline(game,latest))}</b>
            <span>{cash(latest.counterSalary??salary)} · {latest.counterYears} {ru ? "лет" : "years"} · {latest.counterRole && roleName(latest.counterRole)}</span>
            <button onClick={()=>{
              setProtection(latest.tradeProtection);
              setExtras(latest.contractExtras);
              setClause(latest.releaseClause);
              setSalary(latest.counterSalary ?? salary);
              setYears(latest.counterYears ?? years);
              setRole(latest.counterRole ?? role);
              setMessage(ru?"Условия агента подставлены. Отправь новое предложение.":"Counter terms loaded. Submit a revised offer.");
            }}>{ru ? "Использовать условия агента" : "Use agent's terms"}</button>
          </div>}
        </div>}
        {blocked&&<p role="status">{blocked}</p>}
        {renewing&&player.years===1&&<p className="dr-start">{ru?"Новая зарплата начнёт действовать со следующего сезона":"New salary starts next season"} · {game.year+1}</p>}
        <div className="neg-actions">
          {!pending && <button className="neg-primary" disabled={!!blocked || missingProtection || !renewing && !hasMetFreeAgent(game,player.id)}
            onClick={()=>{
              if(!player) return;
              try{
                const preview=structuredClone(game);
                if(renewing) signContract(preview, game.user, player.id, years,salary,false,undefined,clause,protection,extras);
                else proposeFreeAgentContract(preview, player.id, years,salary,role,clause,protection,extras);
                edit(g=>{
                  if(renewing) signContract(g,g.user,player.id,years,salary,false,undefined,clause,protection,extras);
                  else proposeFreeAgentContract(g,player.id,years,salary,role,clause,protection,extras);
                });
                setMessage(renewing
                  ? (ru?"Контракт подписан":"Contract signed")
                  : "");
                if(renewing)setSelected("");
              }catch(e){setMessage((e as Error).message);}
            }}>
            {renewing
              ? (ru?"Предложить контракт":"Offer contract")
              : (ru?"Отправить предложение агенту":"Submit offer to agent")}
          </button>}
          {latest && ["pending","countered"].includes(latest.status) &&
            <button onClick={()=>{edit(g=>withdrawFreeAgentOffer(g,latest.id));setMessage(ru?"Предложение отозвано":"Offer withdrawn");}}>
              {ru?"Отозвать":"Withdraw"}
            </button>}
          {activeCount>0 && !openingGameNeedsCaptain(game) && <button className="neg-primary"
              onClick={()=>game.phase === "regular" && game.strategySeason !== game.year ? onChooseStrategy() : edit(g=>advanceDay(g))}>
            {ru?"Следующий день →":"Advance one day →"}
          </button>}
        </div>
          </div></div>}
        {message && <p className="neg-message" role="status">{message}</p>}
      </section>
      {(expiring.length>0 || count>0)&&<div className="dr-queue">
        {!!count&&<><h3>{l("В работе","Open offers")} · {cash(pendingCost)}</h3>
        {offers.filter(o=>o.status==="pending"||o.status==="countered").map(o=><button key={o.id} onClick={()=>{const x=market.find(p=>p.id===o.playerId);if(x)choose(x)}}>
          <span>{offerName(o)}</span><b>{ruStatus[o.status][ru?0:1]}</b><span>{shortDate(o.status==="countered"?counterDeadline(game,o):o.decisionDate)}</span></button>)}</>}
        {!!expiring.length&&<><h3>{l("Доступны для продления","Eligible for renewal")} · {expiring.length}</h3>
          <div className="dr-chips">{expiring.map(p=><button key={p.id} onClick={()=>choose(p)} aria-pressed={selected===p.id}>
            <PlayerPortrait player={p} size={40}/><span><b>{p.name}</b><small>{p.pos} · {base(p)} OVR · {cash(p.salary)}</small></span></button>)}</div></>}
      </div>}
      </>}
      {section==="mail"&&<Panel title={ru ? "ПЕРЕПИСКА С АГЕНТАМИ" : "AGENT CORRESPONDENCE"}>
        <div className="free-agent-history">
          {offers.length ? offers.slice(0,35).map(offer=><div key={offer.id} className="free-agent-history-row">
            <div>
              <strong>
                <PlayerLink id={offer.playerId} name={offerName(offer)} />
              </strong>
              <small>{offer.submittedDate} · {cash(offer.salary)} / {offer.years} {ru?"г.":"yrs"} · {offerPlayer(offer)?roleLabel(game,offerPlayer(offer)!,offer.role):offer.role}</small>
              <p>{agentExplanation(offer)}</p>
              {offer.competingTeamId && <small>{ru?"Выбрал клуб":"Joined"}: <ClubLink id={offer.competingTeamId} label="id" /></small>}
            </div>
            <div className="free-agent-history-controls">
              <span className={`agent-status ${offer.status}`}>{ruStatus[offer.status][ru?0:1]}</span>
              {offer.status==="countered" && market.some(p=>p.id===offer.playerId) &&
                <button onClick={()=>{
                  const p=market.find(x=>x.id===offer.playerId)!;
                  choose(p);
                  setYears(offer.counterYears??p.years);
                  setSalary(offer.counterSalary??askingSalary(p,game,game.user));
                  setRole(offer.counterRole??desiredFreeAgentRole(p,team));
                }}>{ru?"Ответить":"Respond"}</button>}
            </div>
          </div>)
          : <p className="note">{ru?"Пока нет предложений. Начните переговоры с доступным свободным агентом.":"No offers yet. Select an available free agent to start negotiating."}</p>}
        </div>
      </Panel>}
      {section==="books"&&<Panel title={ru ? "Контракты организации" : "Organization contracts"}>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>{l("ИГРОК","PLAYER")}</th>
                <th>{l("ПОЗ","POS")}</th>
                <th>{game.competition?payWords(game)[6]:"AAV"}</th>
                  {game.competition&&<th>{payWords(game)[4]}</th>}
                <th>{ru ? "ОСТАЛОСЬ" : "LEFT"}</th>
                <th>{ru ? "ОСТАТОК" : "REMAINING"}</th>
                <th>{ru ? "ИСТЕКАЕТ" : "EXPIRY"}</th>
                <th>{ru ? "ИСТОЧНИК" : "SOURCE"}</th>
              </tr>
            </thead>
            <tbody>
              {roster
                .sort((a, b) => b.salary - a.salary)
                .map((p) => (
                  <tr key={p.id}>
                    <td>
                      <PlayerLink player={p} />{!!p.elcSlidesLeft&&<small> · ELC · {Math.min(10,rookieGames(p,game.year))}/10 · {rookieGames(p,game.year)<10?l("Возможен перенос на год","Slide eligible"):l("Первый год засчитан","First year counted")}</small>}{p.loan&&<small> · {l("Аренда из","On loan from")} {p.loan.parent} · {p.loan.share}% · {loanLabel(game, p.loan)}</small>}{p.roleCommitment?.club===team.id&&<small> · {roleLabel(game,p,p.roleCommitment.role)} · {l("В роли","In role")} {p.roleCommitment.met} · {l("Матчи","Games")} {p.roleCommitment.games}/10</small>}
                    </td>
                    <td>{p.pos}</td>
                    <td>{cash(p.salary)}{game.competition&&clubCost(p)!==p.salary&&<small>{payWords(game)[5]}</small>}</td>
                    {game.competition&&<td>{cash(clubCost(p))}</td>}
                    <td>{p.years}</td>
                    <td>
                      {funds(p.contractRemainingValue ?? p.salary*p.years,game)}
                    </td>
                    <td>
                      {p.contractExpiryYear ?? game.year + p.years}{" "}
                      {p.extension ? "→ "+p.extension.years+" × "+funds(p.extension.salary,game) : game.competition?"":p.contractStatus ?? "—"}
                      <ProtectionNote g={game} p={p}/><ProtectionNote g={game} terms={p.extension?.tradeProtection} next/>
                      <ClauseNote g={game} p={p}/><ClauseNote g={game} clause={p.extension?.releaseClause} next/>
                    </td>
                    <td>
                      {game.competition&&p.contractSource!=="generated"?<span className="source-badge">{importedPay(p)?"EuroCap · "+payWords(game)[importedPay(p)?.basis==="Reported"?1:0]:payWords(game)[3]}</span>:<span className={ (p.contractSource === "capwages" || p.contractSource === "puckpedia")
                            ? "source-badge verified"
                            : "source-badge"
                        }
                      >
                        {(p.contractSource === "capwages" || p.contractSource === "puckpedia")
                          ? p.contractSource?.toUpperCase()
                          : ru
                            ? "ИГРОВОЙ"
                            : "GAME"}</span>}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Panel>}
      {section==="world"&&<InternationalMarket game={game} edit={edit} />}
      {section==="books"&&<Panel title={ru ? "История контрактов" : "Contract history"}>
        {(game.contractHistory || [])
          .slice(-40)
          .reverse()
          .map((h, i) => (
            <p key={i}>
              {h.year} · <ClubLink id={h.team} label="id" /> · {h.player} ·{" "}
              {h.years} yr / {cash(h.salary)} AAV
            </p>
          ))}
      </Panel>}
      {section==="books"&&!game.competition&&<p className="note">
        {ru
          ? "Контракты сверены по клубным ведомостям CapWages за 2026/27."
          : "Contracts checked against the 2026/27 CapWages club ledgers."}
      </p>}
    </div>
  );
}
