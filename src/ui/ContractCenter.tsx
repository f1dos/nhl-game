import {ContractOffice} from "./MarketOffice";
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
  const [selected, setSelected] = useState("");
  const [years, setYears] = useState(2);
  const [salary, setSalary] = useState(1);
  const [message, setMessage] = useState("");
  const [role, setRole] = useState<PromisedRole>("middle-six");
  const ru = game.language === "ru";
  ensureManagementState(game);
  const market = [
    ...team.players.filter((p) => canRenew(p,game)),
    ...(game.freeAgents || []),
  ];
  const player = market.find((p) => p.id === selected);
  const choose = (p: Player) => {
    setSelected(p.id);
    setSalary(askingSalary(p, game, game.user));
    setYears(team.players.some(member => member.id === p.id) ? Math.max(2,p.years) : desiredFreeAgentYears(p));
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
  const blocked=player&&!renewing?blockedRegistration(game,team,player):"";
  const offers = [...(game.freeAgentOffers ?? [])].filter(o=>o.teamId===game.user).reverse();
  const latest = offers.find(o => o.playerId===selected && ["pending","countered"].includes(o.status));
  const activeCount = offers.filter(o => o.status==="pending").length;
  const pending = latest?.status==="pending" ? latest : undefined;
  const roleName = (value: PromisedRole) => ({
    depth:ru?"Игрок ротации":"Rotation", "middle-six":ru?"Второе–третье звено":"Middle six",
    "top-six":ru?"Ведущие звенья":"Top six", star:ru?"Лидер команды":"Franchise player",
  })[value];
  const cash = (n:number) => "$"+n.toLocaleString(intlLocale(game.language),{minimumFractionDigits:2,maximumFractionDigits:2})+(ru?" млн":"M");
  const shortDate = (date:string) => new Date(date+"T12:00:00Z").toLocaleDateString(intlLocale(game.language),{day:"numeric",month:"long",timeZone:"UTC"});
  const ruStatus: Record<FreeAgentOffer["status"], [string,string]> = {
    pending:["На рассмотрении","Under review"],countered:["Встречное предложение","Counteroffer"],
    accepted:["Подписан","Signed"],rejected:["Отказ","Declined"],
    "signed-elsewhere":["Подписал другой клуб","Signed elsewhere"],
    withdrawn:["Отозвано","Withdrawn"],expired:["Истекло","Expired"],
  };
  const offerName = (offer: FreeAgentOffer) => {
    const p = market.find(x=>x.id===offer.playerId) ??
      team.players.find(x=>x.id===offer.playerId) ??
      game.teams.flatMap(x=>x.players).find(x=>x.id===offer.playerId);
    return p?.name ?? offer.playerId;
  };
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
  const verified = roster.filter(
    (p) => (p.contractSource === "capwages" || p.contractSource === "puckpedia"),
  ).length;
  return (
    <div className="contract-desk">
      <header className="contract-heading"><Crest team={team} size={58}/><div><small>{team.city} {team.name}</small><h1>{ru ? "Контракты и свободные агенты" : "Contracts & free agency"}</h1>
      <p>
        {ru
          ? "AAV учитывается под потолком зарплат. Остаток контракта включает выплаты за все оставшиеся сезоны."
          : "AAV counts against the salary cap. Remaining value covers payments over the remaining seasons."}
      </p></div></header>
      <div className="metrics contract-finances">
        <div className="metric">
          <small>{ru ? "Платёжная ведомость" : "Payroll"}</small>
          <b>${salaryTotal(team).toFixed(2)}M</b>
          <progress value={salaryTotal(team)} max={game.rules.cap} aria-label={ru ? "Использование потолка" : "Cap utilization"}/>
        </div>
        <div className="metric">
          <small>{ru ? "ПРОВЕРЕНО" : "VERIFIED"}</small>
          <b>
            {verified}/{roster.length}
          </b>
        </div>
        <div className="metric">
          <small>{ru ? "Место под потолком" : "Cap space"}</small>
          <b>${(game.rules.cap - salaryTotal(team)).toFixed(2)}M</b>
        </div>
      </div>
      <ContractOffice game={game} edit={edit}/>
      <PlayerDirectory game={game} onNegotiate={p=>{
        choose(p);
        negotiation.current?.scrollIntoView({block:"start"});
      }}/>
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
        {!player && <div className="neg-candidates">{market.length ? [...market].sort((a,b)=>b.ovr-a.ovr).slice(0,3).map(p=>
          <button key={p.id} onClick={()=>choose(p)}><PlayerPortrait player={p} size={54}/><span><small>{p.pos} · {p.ovr} OVR</small><strong>{p.name}</strong><small>{team.players.some(x=>x.id===p.id)?(ru?"Продление":"Extension"):(ru?"Свободный агент":"Free agent")}</small></span><ArrowUpRight size={16}/></button>
        ) : <p>{ru?"Сейчас нет игроков, доступных для переговоров.":"No players are available for talks."}</p>}</div>}
        {player && <div className="neg-layout">
          <aside className="neg-player">
            <div className="neg-identity"><PlayerPortrait player={player} size={82}/><div><small>{player.pos} · {player.ovr} OVR</small><h3>{player.name}</h3></div></div>
            <dl><div><dt>{ru?"Запрос за сезон":"Asking salary"}</dt><dd>{cash(askingSalary(player,game,game.user))}</dd></div>
              <div><dt>{ru?"Желаемый срок":"Desired term"}</dt><dd>{desiredFreeAgentYears(player)} {ru?"г.":"yr"}</dd></div>
              {!renewing && <div><dt>{ru?"Желаемая роль":"Desired role"}</dt><dd>{roleName(desiredFreeAgentRole(player,team))}</dd></div>}
            </dl>
            {!renewing && (hasMetFreeAgent(game,player.id) ? <>
              <label className="neg-interest">{ru?"Интерес к клубу":"Club interest"} <b>{freeAgentInterest(game,player,team)}/100</b>
                <progress value={freeAgentInterest(game,player,team)} max={100}/></label>
              <blockquote>{freeAgentInterest(game,player,team)>=60 ? (ru?"«Мне интересен ваш клуб. Готов обсудить контракт».":"“I like what your club has to offer. Let's talk terms.”") : freeAgentInterest(game,player,team)>=40 ? (ru?"«Готов выслушать условия. Для меня важно место в составе».":"“I'll listen. Where I fit in the lineup matters to me.”") : (ru?"«У меня есть сомнения насчёт перехода. Посмотрю, какую роль вы предложите».":"“I have reservations about joining. I'd like to see what role you offer.”")}</blockquote>
            </> : <button onClick={()=>edit(g=>meetFreeAgent(g,player.id))}>{ru?"Спросить игрока об интересе к клубу":"Ask about interest in joining"}</button>)}
          </aside>
          <div className="neg-sheet">
            <div className="neg-sheet-title"><h3>{pending ? (ru?"Отправленное предложение":"Submitted offer") : (ru?"Ваше предложение":"Your offer")}</h3><Crest team={team} size={32}/></div>
            <div className="neg-terms">
              <label><small>{ru?"Зарплата за сезон":"Annual salary"} · {ru?"млн $":"$M"}</small>{pending?<strong>{cash(pending.salary)}</strong>:<input aria-label="Contract salary" type="number" min="0.8" step="0.01" value={salary} onChange={e=>setSalary(+e.target.value)}/>}</label>
              <label><small>{ru?"Срок, лет":"Term, years"}</small>{pending?<strong>{pending.years}</strong>:<input aria-label="Contract years" type="number" min="1" max="7" value={years} onChange={e=>setYears(+e.target.value)}/>}</label>
            </div>
            {!renewing && <label className="neg-role"><small>{ru?"Роль в команде":"Squad role"}</small>{pending?<b>{roleName(pending.role)}</b>:<select aria-label="Promised player role" value={role} onChange={e=>setRole(e.target.value as PromisedRole)}>{OFFER_ROLES.map(key=><option key={key} value={key}>{roleName(key)}</option>)}</select>}</label>}
            <div className="neg-total"><span>{ru?"Сумма контракта":"Total contract value"}</span><strong>{cash((pending?.salary??salary)*(pending?.years??years))}</strong></div>
        {latest && <div className="neg-response">
          <strong><Clock3 size={15}/> {ruStatus[latest.status][ru?0:1]}</strong>
          {!pending && <p>{agentExplanation(latest)}</p>}
          {latest.status==="pending" && <p>{ru ? "Ожидаемый ответ" : "Expected decision"}: {shortDate(latest.decisionDate)}</p>}
          {latest.status==="countered" && <div className="free-agent-counter">
            <span>${latest.counterSalary?.toFixed(2)}M · {latest.counterYears} {ru ? "лет" : "years"} · {latest.counterRole && roleName(latest.counterRole)}</span>
            <button onClick={()=>{
              setSalary(latest.counterSalary ?? salary);
              setYears(latest.counterYears ?? years);
              setRole(latest.counterRole ?? role);
              setMessage(ru?"Условия агента подставлены. Отправь новое предложение.":"Counter terms loaded. Submit a revised offer.");
            }}>{ru ? "Использовать условия агента" : "Use agent's terms"}</button>
          </div>}
        </div>}
        {blocked&&<p role="status">{blocked}</p>}
        {game.competition&&renewing&&player.years===1&&<p>{ru?"Новая зарплата начнёт действовать со следующего сезона":"New salary starts next season"} · {game.year+1}</p>}
        <div className="neg-actions">
          {!pending && <button className="neg-primary" disabled={!!blocked || !renewing && !hasMetFreeAgent(game,player.id)}
            onClick={()=>{
              if(!player) return;
              try{
                const preview=structuredClone(game);
                if(renewing) signContract(preview, game.user, player.id, years, salary);
                else proposeFreeAgentContract(preview, player.id, years, salary, role);
                edit(g=>{
                  if(renewing) signContract(g,g.user,player.id,years,salary);
                  else proposeFreeAgentContract(g,player.id,years,salary,role);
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
      <Panel title={ru ? "ПЕРЕПИСКА С АГЕНТАМИ" : "AGENT CORRESPONDENCE"}>
        <div className="free-agent-history">
          {offers.length ? offers.slice(0,35).map(offer=><div key={offer.id} className="free-agent-history-row">
            <div>
              <strong>
                <PlayerLink id={offer.playerId} name={offerName(offer)} />
              </strong>
              <small>{offer.submittedDate} · ${offer.salary.toFixed(2)}M / {offer.years} {ru?"г.":"yrs"} · {roleName(offer.role)}</small>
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
      </Panel>
      <Panel title={ru ? "Контракты организации" : "Organization contracts"}>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>PLAYER</th>
                <th>POS</th>
                <th>AAV</th>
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
                      <PlayerLink player={p} />
                    </td>
                    <td>{p.pos}</td>
                    <td>${p.salary.toFixed(2)}M</td>
                    <td>{p.years}</td>
                    <td>
                      $
                      {(p.contractRemainingValue ?? p.salary * p.years).toFixed(
                        2,
                      )}
                      M
                    </td>
                    <td>
                      {p.contractExpiryYear ?? game.year + p.years}{" "}
                      {p.extension ? "→ "+p.extension.years+" × $"+p.extension.salary.toFixed(2)+"M" : game.competition?"":p.contractStatus ?? "—"}
                    </td>
                    <td>
                      <span
                        className={
                          (p.contractSource === "capwages" || p.contractSource === "puckpedia")
                            ? "source-badge verified"
                            : "source-badge"
                        }
                      >
                        {(p.contractSource === "capwages" || p.contractSource === "puckpedia")
                          ? p.contractSource?.toUpperCase()
                          : ru
                            ? "ИГРОВОЙ"
                            : "GAME"}
                      </span>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <InternationalMarket game={game} edit={edit} />
      <Panel title={ru ? "История контрактов" : "Contract history"}>
        {(game.contractHistory || [])
          .slice(-40)
          .reverse()
          .map((h, i) => (
            <p key={i}>
              {h.year} · <ClubLink id={h.team} label="id" /> · {h.player} ·{" "}
              {h.years} yr / ${h.salary}M AAV
            </p>
          ))}
      </Panel>
      <p className="note">
        {ru
          ? "Контракты сверены по клубным ведомостям CapWages за 2026/27."
          : "Contracts checked against the 2026/27 CapWages club ledgers."}
      </p>
    </div>
  );
}
