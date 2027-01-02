import {ReleaseField,ClauseNote} from "./ReleaseClause";
import {type ReleaseClause} from "../engine/releaseClauses";
import {funds,payrollLimit} from "../engine/europePay";
import {amountProps} from "./PaySource";
import { Balance, DepthStrip } from "./DealRoom";
import {base} from "../engine/dealRules";

import { useState } from "react";
import {
  ArrowRight,
  BriefcaseBusiness,
  CalendarDays,
  FileMinus2,
  Wallet,
} from "lucide-react";
import { PlayerPortrait } from "./PlayerCard";
import { Crest } from "./components";
import type { Game, Team, Player } from "../engine/types";
import { committedNextSeason, signingPayroll } from "../engine/contracts";
import { quoteBuyout,playerExitQuote,acceptPlayerExit } from "../engine/buyouts";
import { requestBuyout,closeBuyoutDay } from "../engine/waivers";
import {assignmentBlock,nhlReserve,nhlNotice} from "../engine/nhlReserve";
import {SalaryDetail} from "./SalaryDetail";
import {publishedDeal} from "../data/club-deals";
import {worldClub} from "../engine/worldDatabase";
import {
  tradeDeadlineDate,
  closedForSeason,
  transferAccount,
} from "../engine/leagueMarket";
import {
  domesticQuote,
  transferTerms,
  completeTransfer,
  settleDomesticBid,
} from "../engine/domesticTransfers";
import { leagues } from "../engine/worldRules";

type Props = { game: Game; edit: (fn: (g: Game) => void) => void };

const season = (y: number) => y + "/" + String(y + 1).slice(-2);
const tr = (g: Game) => (ru: string, en: string) =>
  g.language === "ru" ? ru : en;
const own = (g: Game) => g.teams.find((t) => t.id === g.user)!;

function Account({ game: g }: { game: Game }) {
  const cash=(n:number)=>funds(n,g);
  const t = own(g),
    s = transferAccount(g, t),
    l = tr(g);
  return (
    <div className="hm-fund">
      <div>
        <Wallet />
        <span>{l("Трансферный бюджет", "Transfer funds")}</span>
        <b>{cash(s.available)}</b>
      </div>
      <div>
        <span>{l("Бюджет на старте", "Opening budget")}</span>
        <b>{cash(s.opening)}</b>
      </div>
      <div>
        <span>{l("Продажи", "Sales")}</span>
        <b className="hm-credit">+{cash(s.income)}</b>
        {s.youthAward>0&&<small>DEB · Oberliga-Pool +{cash(s.youthAward)}</small>}
      </div>
      <div>
        <span>{l("Переходы и бонусы", "Fees and bonuses")}</span>
        <b>{cash(s.fees + s.bonus)}</b>
        {s.scouting>0 && <small>{l("Скаутинг","Scouting")} · {cash(s.scouting)}</small>}
      </div>
      <div>
        <span>{l("Расторжения", "Settlements")}</span>
        <b>{cash(s.exits)}</b>
        {s.fund>0 && <small>{l("Взнос в фонд КХЛ","KHL fund contribution")} · {cash(s.fund)}</small>}
        {s.youthFee>0&&<small>DEB · Oberliga-Pool −{cash(s.youthFee)}</small>}
      </div>
    </div>
  );
}

export function ContractOffice({ game: g, edit }: Props) {
  const cash=(n:number)=>funds(n,g);
  const t = own(g),
    l = tr(g);
  const roster = [...t.players, ...(t.farm ?? [])].sort(
    (a, b) => b.salary - a.salary,
  );
  const [id, pick] = useState(""),
    [confirm, ask] = useState(false),
    [notice, say] = useState("");
  const p = roster.find((x) => x.id === id) ?? roster[0];
  const q = quoteBuyout(g, t, p);
  const [leaving,setLeaving]=useState("");
  const personal=playerExitQuote(g,t,p);
  const reserved=g.competition&&nhlReserve(g,p)?.kind==="contract";
  const lock=assignmentBlock(g,p)||(reserved?nhlNotice(g,p):"");
  const expiry=publishedDeal(p)?.through??worldClub(p.id.split("-")[2])?.terms?.[Number(p.id.split("-")[3])];
  const knownExpiry=p.firstPaidSeason!==undefined||p.contractSource==="capwages"||p.contractSource==="puckpedia"||
    !!expiry&&expiry>g.year;
  const model = q.settlement.model;
  const pending=g.waivers?.filter(w=>w.buyout&&w.owner===t.id);
  const debt = (t.terminations ?? [])
    .flatMap((b) =>
      b.payments
        .filter((x) => x.year >= g.year)
        .map((x) => ({ ...x, name: b.name })),
    )
    .sort((a, b) => a.year - b.year);
  const future = roster.filter((x) => x.extension);
  return (
    <section className="hm-market">
      <div className="hm-mast">
        <BriefcaseBusiness />
        <h2>{l("Обязательства клуба", "Club commitments")}</h2>
        <span>
          {l("Подписано на", "Committed for")} {season(g.year + 1)} ·{" "}
          {cash(committedNextSeason(g, t))}
        </span>
      </div>
      <Account game={g} />
      {!!future.length && (
        <details>
          <summary>
            {l("Продления со следующего сезона", "Extensions from next season")}{" "}
            · {future.length}
          </summary>
          {future.map((x) => (
            <div className="hm-ledger" key={x.id}>
              <strong>{x.name}</strong>
              <span>
                {cash(x.salary)} → {cash(x.extension!.salary)} ×{" "}
                {x.extension!.years}
              </span>
            </div>
          ))}
        </details>
      )}
      {!!debt.length && (
        <details>
          <summary>
            {l("Оставшиеся выплаты", "Outstanding payments")} ·{" "}
            {cash(debt.reduce((sum, x) => sum + x.cash, 0))}
          </summary>
          {debt.map((x, i) => (
            <div className="hm-ledger" key={i}>
              <strong>
                {season(x.year)} · {x.name}
              </strong>
              <span>
                {cash(x.cash)} · {l("Под потолком", "Cap hit")} {cash(x.cap)}
              </span>
            </div>
          ))}
        </details>
      )}
      <details className="hm-exit">
        <summary>
          <FileMinus2 />
          {l("Условия и выкуп контракта", "Contract terms & buyout")}
        </summary>
        {!!pending?.length&&<div className="cr-line">
          <div><b>{l("Безусловные отказы","Unconditional waivers")}</b>
            <small>{pending.map(w=>roster.find(x=>x.id===w.player)?.name).join(", ")} · {pending[0].deadline}</small></div>
          <button onClick={()=>{edit(closeBuyoutDay);say("");ask(false)}}>{l("Подождать сутки","Advance one day")}</button>
        </div>}
        <div className="hm-person">
          <PlayerPortrait player={p} size={64} />
          <label>
            {l("Выберите игрока", "Select a player")}
            <select
              value={p.id}
              onChange={(e) => {
                pick(e.target.value);
                setLeaving("");
                ask(false);
                say("");
              }}
            >
              {roster.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name} · {x.pos} · {x.ovr} OVR · {cash(x.salary)} ×{" "}
                  {x.years}
                  {t.farm?.includes(x) ? " · " + l("Резерв", "Reserve") : ""}
                </option>
              ))}
            </select>
          </label>
          <div>
            <small>{l("Компенсация", "Settlement")}</small>
            <b>{cash(q.total)}</b>
          </div>
          <div>
            <small>{model==="nhl"&&g.phase==="offseason"?l("Экономия в новом сезоне","Next season cap relief"):l("Экономия сейчас", "Immediate cap relief")}</small>
            <b>{cash(q.room)}</b>
          </div>
        </div>
        <div className="cr-extra">
          <strong>{lock||((knownExpiry?l("Окончание","Expires"):l("Расчётное окончание","Estimated expiry"))+" · "+(p.contractExpiryYear??g.year+p.years))}</strong>
          {!!p.contractExtras?.bonus&&<p>{l("Бонус","Bonus")} · {cash(p.contractExtras.bonus)}</p>}
          <SalaryDetail game={g} player={p}/>
          {!!p.extension?.contractExtras?.bonus&&<p>{l("Бонус по продлению","Renewal bonus")} · {cash(p.extension.contractExtras.bonus)}</p>}
          {!!p.extension?.contractExtras?.playerExit&&<p>{l("Выкуп игроком по продлению","Renewal exit fee")} · {cash(p.extension.contractExtras.playerExit)}</p>}
          {g.competition&&!lock&&(personal.khl||p.contractExtras?.playerExit)&&<>
            <p>{l("Выкуп по просьбе игрока","Player-funded exit")} · <strong>+{cash(personal.fee)}</strong></p>
            <p>{personal.issue||l("Клуб получает компенсацию. Игрок покидает команду.","The club receives compensation and the player leaves.")}</p>
            {personal.khl&&<p>{l("При расторжении по соглашению права в КХЛ сохраняются до конца договора.","On agreed termination, domestic rights stay with the club until contract expiry.")}</p>}
            {!personal.issue&&<button onClick={()=>{
              if(leaving!==p.id){setLeaving(p.id);ask(false);return}
              edit(d=>acceptPlayerExit(d,p.id));setLeaving("");pick("");say(p.name+" · +"+cash(personal.fee))
            }}>{leaving===p.id?l("Подтвердить уход","Confirm departure"):l("Согласовать уход","Agree to release")}</button>}
          </>}
        </div>
        <p>
          {model === "nhl"
            ? l(
                "Межсезонье НХЛ. До 26 лет — треть остатка, с 26 лет — две трети. Выплаты растянуты на двойной срок.",
                "NHL offseason. One third under 26, two thirds at 26 and over, paid over twice the remaining term.",
              )
            : model === "khl"
              ? l(
                  "КХЛ. Выплата зависит от даты расторжения и остатка текущего оклада. За следующие сезоны — по 20%.",
                  "KHL. Severance depends on timing and unpaid salary, plus 20% for later seasons.",
                )
              : l(
                  "По соглашению сторон. Размер выплаты зависит от роли, возраста и желания уйти.",
                  "Mutual settlement. The amount reflects age, role and requests to leave.",
                )}
        </p>
        {!q.reason&&model==="nhl"&&p.contractType!=="AHL"&&<p>{q.unconditional?
          l("Сначала — сутки на драфте отказов. Если другой клуб заберёт контракт, компенсацию платить не нужно.",
            "The player must clear unconditional waivers for 24 hours. If another club takes the contract, you owe no buyout payments."):
          l("Игрок воспользовался правом NMC пропустить драфт отказов. Выкуп пройдёт сразу.",
            "The player is using his NMC to skip waivers. The buyout takes effect immediately.")}</p>}
        {q.settlement.payments.length > 0 && (
          <div className="hm-years">
            {q.settlement.payments.map((x) => (
              <div key={x.year}>
                <small>{season(x.year)}</small>
                <b>{cash(x.cash)}</b>
                {model === "nhl" && (
                  <span>
                    {l("Под потолком", "Cap hit")} {cash(x.cap)}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
        {q.replacement && (
          <p>
            {l("Из резерва выйдет", "Reserve call-up")} · {q.replacement.name}
          </p>
        )}
        {q.reason ? (
          <p className="hm-warn">{q.reason}</p>
        ) : (
          <div className="hm-action">
            <span>
              {l(
                "Игрок станет свободным агентом. Вернуть можно с",
                "Player becomes a free agent. Eligible to return in",
              )}{" "}
              {season(q.settlement.noReturnThrough + 1)}.
            </span>
            {confirm ? (
              <>
                <button onClick={() => ask(false)}>
                  {l("Отмена", "Cancel")}
                </button>
                <button
                  className="hm-confirm"
                  onClick={() => {
                    edit((d) => requestBuyout(d, p.id));
                    say(
                      p.name +
                        " · " +
                        (q.unconditional?l("Выставлен на отказы","On unconditional waivers"):l("Контракт выкуплен", "Contract bought out")),
                    );
                    ask(false);
                    pick("");
                  }}
                >
                  {l("Подтверждаю выкуп", "Confirm buyout")} · {cash(q.total)}
                </button>
              </>
            ) : (
              <button className="hm-submit" onClick={() => ask(true)}>
                {l("Выкупить контракт", "Buy out contract")}
              </button>
            )}
          </div>
        )}
        {notice && (
          <p className="hm-credit" role="status">
            {notice}
          </p>
        )}
      </details>
    </section>
  );
}

function FeeTerms({
  game: g,
  edit,
  from,
  p,
}: { from: Team; p: Player } & Props) {
  const cash=(n:number)=>funds(n,g);
  const l = tr(g),
    t = own(g),
    q = domesticQuote(g, from, t, p, g.calendar?.date, true);
  const [years, term] = useState(q.years),
    [salary, wage] = useState(q.salary);
  const [confirm, ask] = useState(false);
  const [bonus,setBonus]=useState(0);
  const [clause,setClause]=useState<ReleaseClause>();
  const [playerExit,setExit]=useState(0);
  const check = transferTerms(g, from, t, p, q.fee, years, salary,undefined,bonus,clause,playerExit);
  return (
    <>
      <div className="dr-player-line">
        <PlayerPortrait player={p} size={78} />
        <div>
          <strong>{p.name}</strong>

          <small>
            {p.pos} · {p.age} · {p.ovr} OVR ·{" "}
            {q.leaving
              ? l("Хочет уйти", "Wants out")
              : q.buried
                ? l("Вне ротации", "Outside rotation")
                : q.expiry
                  ? l("Последний год", "Final year")
                  : l("На контракте", "Under contract")}
          </small>
        </div>
        <div>
          <small>{q.waiver?l("Драфт отказов","Waivers"):l("Компенсация клубу", "Club release fee")}</small>
          <b>{cash(q.fee)}</b>
        </div>
        <div>
          <small>{l("Запрос агента", "Agent asks")}</small>
          <b>
            {cash(check.ask)} × {years}
          </b>
        </div>
      </div>
      <ClauseNote g={g} p={p} active={q.triggered}/>
      <DepthStrip game={g} team={t} p={p}/>
      {q.issue ? (
        <p className="hm-warn">{q.issue}</p>
      ) : (
        <>
          <div className="hm-terms">
            <label>
              {l("Срок", "Term")}
              <select
                disabled={q.waiver} value={years}
                onChange={(e) => {
                  const y = +e.target.value;
                  term(y);setBonus(0);
                  wage(transferTerms(g, from, t, p, q.fee, y, salary,undefined,0,clause).ask);
                  ask(false);
                }}
              >
                {Array.from({ length: Math.max(q.years, 4) }, (_, i) => (
                  <option key={i} value={i + 1}>
                    {i + 1}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {l("За сезон, €", "AAV, €")}
              <input
                disabled={q.waiver} {...amountProps(g,salary,n=>{wage(n);ask(false)})}
              />
            </label>
            <Balance game={g} label={l("Место после перехода","Payroll room")} limit={payrollLimit(g,t)} used={signingPayroll(g,t)} change={salary}/>
            <Balance game={g} label={l("Трансферный остаток","Transfer funds left")} limit={transferAccount(g,t).available} used={0} change={q.fee+bonus}/>
          </div>
          {check.maxBonus>0&&<label className="eu-bonus">{l("Подписной бонус","Signing bonus")} · {cash(bonus)}
            <input type="range" min="0" max={check.maxBonus} step={.000001} value={bonus} onChange={e=>{
              const b=+e.target.value;setBonus(b);ask(false);
              wage(transferTerms(g,from,t,p,q.fee,years,salary,undefined,b,clause).ask)
            }}/>
            <small>{l("Бонус снижает запрос по зарплате. Выплачивается из трансферного бюджета.","A signing bonus reduces the wage request and comes from transfer funds.")}</small>
          </label>}
          {!q.waiver&&<label className="eu-bonus">{l("Выкуп игроком при согласованном уходе","Player exit fee on agreed termination")} · €
            <input aria-label="Player exit fee" {...amountProps(g,playerExit,n=>{setExit(n);ask(false)},0,.01,salary*4)}/>
          </label>}
          {!q.waiver&&<ReleaseField g={g} p={p} years={years} wage={q.salary} value={clause}
            onChange={next=>{
              if(salary===check.ask)wage(transferTerms(g,from,t,p,q.fee,years,salary,undefined,bonus,next).ask);
              setClause(next);ask(false);
            }}/>}
          <div className="hm-action">
            <span className={check.issue ? "hm-warn" : ""}>
              {check.issue ||
                l(
                  "Общие затраты с учётом компенсации",
                  "All-in cost including club fee",
                ) +
                  " · " +
                  cash(salary * years+bonus+q.fee)}
            </span>
            {confirm ? (
              <>
                <button onClick={() => ask(false)}>
                  {l("Отмена", "Cancel")}
                </button>
                <button
                  className="hm-submit"
                  disabled={!!check.issue}
                  onClick={() =>
                    edit((d) => {
                      const seller = d.teams.find((x) => x.id === from.id)!;
                      completeTransfer(
                        d,
                        seller,
                        own(d),
                        seller.players.find((x) => x.id === p.id)!,
                        q.fee,
                        d.calendar?.date,
                        { salary, years,bonus,releaseClause:clause,playerExit },
                      );
                    })
                  }
                >
                  {l("Подтвердить переход", "Confirm transfer")}
                </button>
              </>
            ) : (
              <button
                className="hm-submit"
                disabled={!!check.issue}
                onClick={() => ask(true)}
              >
                {l("Оформить переход", "Arrange transfer")}{" "}
                <ArrowRight size={15} />
              </button>
            )}
          </div>
        </>
      )}
    </>
  );
}

export function DomesticMarket({ game: g, edit }: Props) {
  const cash=(n:number)=>funds(n,g);
  const t = own(g),
    l = tr(g);
  const [club, choose] = useState(""),
    [id, pick] = useState("");
  const clubs = g.teams.filter((x) => x.id !== t.id);
  const [position,setPosition]=useState("");
  const [available,setAvailable]=useState(true);
  const [search,find]=useState("");
  const normal=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const needle=normal(search.trim());
  const list=clubs.filter(c=>!club||c.id===club)
    .flatMap(from=>from.players.filter(p=>(!position||p.pos===position) &&
      normal(p.name+" "+from.name).includes(needle))
      .map(p=>({p,from,q:domesticQuote(g,from,t,p,g.calendar?.date,true)})))
    .filter(x=>!available||!x.q.issue)
    .sort((a,b)=>Number(!!a.q.issue)-Number(!!b.q.issue)||base(b.p)-base(a.p)||a.q.fee-b.q.fee);
  const active=list.find(x=>x.p.id===id)??list[0];
  const rule = leagues[g.competition!];
  const closed = closedForSeason(g);
  return (
    <section className="hm-market dr-transfer">
      <div className="hm-mast">
        <CalendarDays />
        <h2>
          {l("Трансферы", "Transfers")} ·{" "}
          {g.language === "ru" ? rule.name : rule.en}
        </h2>
        <span>
          {closed
            ? l("Регистрация закрыта", "Registration closed")
            : g.phase === "offseason"
              ? l("Межсезонье", "Offseason")
              : l("Заявки до", "Register by") +
                " " +
                tradeDeadlineDate(g.year, g.competition)}
        </span>
      </div>
      <Account game={g} />
      {!closed &&
        (g.clubBids ?? []).map((b) => {
          const buyer = g.teams.find((x) => x.id === b.buyer),
            target = t.players.find((x) => x.id === b.playerId);
          if (!buyer || !target || b.year !== g.year || b.round + 2 < g.round)
            return null;
          const quote = domesticQuote(g, t, buyer, target);
          return (
            <div className="hm-action hm-bid" key={b.playerId}>
              <Crest team={buyer} size={36} />
              <span>
                <strong>
                  {buyer.name} · {cash(b.fee)} → {target.name}
                </strong>
                <small>
                  {quote.issue ||
                    l("До тура", "Through round") + " " + (b.round + 3)}
                </small>
              </span>
              <button
                onClick={() => edit((d) => settleDomesticBid(d, b, false))}
              >
                {l("Отклонить", "Decline")}
              </button>
              <button
                className="hm-submit"
                disabled={!!quote.issue || quote.fee > b.fee}
                onClick={() => edit((d) => settleDomesticBid(d, b, true))}
              >
                {l("Продать", "Sell")}
              </button>
            </div>
          );
        })}
      {closed ? (
        <p>
          {l(
            "Можно продлевать контракты своих игроков. Новые переходы откроются летом.",
            "You can still extend your own players. Transfers reopen in the offseason.",
          )}
        </p>
      ) : (
        <>
          <div className="dr-tools">
            <label>{l("Поиск","Search")}<input type="search" value={search} placeholder={l("Игрок или клуб","Player or club")} onChange={e=>find(e.target.value)}/></label>
            <label>{l("Клуб","Club")}<select value={club} onChange={e=>{choose(e.target.value);pick("")}}>
              <option value="">{l("Все клубы","All clubs")}</option>
              {clubs.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
            </select></label>
            <label>{l("Позиция","Position")}<select value={position} onChange={e=>setPosition(e.target.value)}><option value="">{l("Все","All")}</option>
              {["G","D","LW","C","RW"].map(x=><option key={x}>{x}</option>)}</select></label>
            <button aria-pressed={available} onClick={()=>setAvailable(!available)}>{l("Только доступные","Available only")} · {list.length}</button>
          </div>
          {active?<div className="dr-split">
            <div className="dr-list">{list.map(x=><button key={x.p.id} aria-pressed={x===active} onClick={()=>pick(x.p.id)}>
              <Crest team={x.from} size={38}/>
              <span><b>{x.p.name}</b><small>{x.from.id} · {x.p.pos} · {x.p.age} · {x.q.issue||cash(x.q.fee)}</small></span>
              <strong>{base(x.p)}<small>OVR</small></strong></button>)}</div>
            <article><header><Crest team={active.from} size={30}/>{active.from.name}<ArrowRight size={16}/><Crest team={t} size={30}/>{t.name}</header>
              <FeeTerms game={g} edit={edit} from={active.from} p={active.p} key={active.p.id}/>
            </article>
          </div>:<p>{l("Нет подходящих игроков. Измените условия поиска или откройте список недоступных.","No matches. Change the filters or include unavailable players.")}</p>}
        </>
      )}
    </section>
  );
}
