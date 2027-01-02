import { useState } from "react";
import {textFor} from "../engine/text";
import {
  Building2,
  Crosshair,
  HeartPulse,
  GraduationCap,
  Ticket,
  Check,
  Plus,
} from "lucide-react";
import {
  academyEligible,
  academyTarget,
  venueCapacity,
  gateQuote,
  improve,
  nominate,
  operations,
  projectCost,
  projects,
  setTariff,
  tariffs,
} from "../engine/clubOperations";
import { upcomingClubFixtures } from "../engine/careerMatch";
import { worldClub } from "../engine/worldDatabase";
import { eligible } from "../engine/promotion";
import { intlLocale } from "../i18n/locales";
import { portraitUrl } from "./portrait";
import { Crest } from "./components";
import type { Game } from "../engine/types";
import type { Project } from "../engine/clubOperations";

const icons = {
  arena: Building2,
  academy: GraduationCap,
  medical: HeartPulse,
  scouts: Crosshair,
};
export default function ClubOperations({
  game: g,
  edit,
}: {
  game: Game;
  edit: (fn: (draft: Game) => void) => void;
}) {
  const team = g.teams.find((t) => t.id === g.user)!;
  const state = operations(g, team);
  const [confirm, review] = useState<Project>();
  const [gateKey, inspect] = useState<string>();
  const gate =
    state.last.find((m) => m.date + m.opponent === gateKey) ?? state.last[0];
  const fans = g.fans?.[g.user];
  const locale = intlLocale(g.language),
    num = (v: number) => Math.round(v).toLocaleString(locale);
  const cash = (v: number) => (g.competition?"€":"$") + num(v);
  const next = upcomingClubFixtures(g, 30).find(
    (m) => m.home === g.user && m.kind !== "preseason",
  );
  const against = g.teams.find((t) => t.id === next?.away);
  const forecast = (price = state.price) =>
    gateQuote(g, next?.away, next?.kind === "playoffs", price);
  const quote = forecast();
  const fill = Math.round((100 * quote.attendance) / quote.capacity);
  const level = state.levels;
  const tr=textFor(g);
  const built=projects.reduce((n,k)=>n+level[k],0);
  const injured=team.players.concat(team.farm??[]).filter(p=>p.injury>0).length;
  const nextCredit=quote.credit;
  const cup = g.competition === "SL" || g.competition === "DEL2";
  const academy = (team.farm ?? [])
    .filter(
      (p) => academyEligible(p) || state.prospects.some((n) => n.id === p.id),
    )
    .sort((a, b) => b.potential - a.potential || b.ovr - a.ovr);
  const enrolled = state.prospects.map((p) => ({
    p,
    player: [...team.players, ...(team.farm ?? [])].find((q) => q.id === p.id),
  }));
  const target = state.target ?? academyTarget(g);
  const labels = {
    arena: tr("Расширение арены","Arena expansion"),
    academy: tr("Молодёжная академия","Youth academy"),
    medical: tr("Реабилитация","Rehabilitation"),
    scouts: tr("Скаутская сеть","Scouting network"),
  };
  const date = (day: string) =>
    new Date(day + "T00:00:00Z").toLocaleDateString(locale, {
      timeZone: "UTC",
      day: "numeric",
      month: "short",
    });
  const history = state.last.slice().reverse();
  const closed = g.phase === "offseason";
  return (
    <section className="op-page">
      <header className="op-title">
        <Crest team={team} size={53} />
        <div>
          <small translate="no">
            {team.name}　/　{g.year}–{String(g.year + 1).slice(-2)}
          </small>
          <h1>{"Club development"}</h1>
        </div>
        <div className="op-fund">
          <small>{"Investment fund"}</small>
          <strong>{cash(state.budget)}</strong>
        </div>
      </header>
      <div className="op-grid">
        <article className="op-arena">
          <div className="op-cap">
            <div>
              <small>{next ? "Next home game" : "Attendance forecast"}</small>
              <h2>
                {against ? (
                  <>
                    <span translate="no">
                      {team.id}　·　{against.id}
                    </span>{" "}
                    <em>{date(next!.date)}</em>
                  </>
                ) : (
                  (worldClub(team.id)?.arena ?? team.name)
                )}
              </h2>
              <span>
                {num(quote.attendance)} / {num(quote.capacity)}
              </span>
            </div>
            <svg viewBox="0 0 196 102" role="img" aria-label={fill + "%"}>
              <rect
                x="8"
                y="8"
                width="180"
                height="86"
                rx="39"
                fill="none"
                stroke="#484453"
                strokeWidth="10"
              />
              <rect
                x="8"
                y="8"
                width="180"
                height="86"
                rx="39"
                fill="none"
                pathLength="100"
                stroke="#9be5cb"
                strokeWidth="10"
                strokeDasharray={fill + " 100"}
              />
              <text
                x="98"
                y="61"
                fill="currentColor"
                textAnchor="middle"
                fontSize="30"
                fontWeight="760"
              >
                {fill}%
              </text>
            </svg>
          </div>
          <div className="op-prices">
            {tariffs.map((price, i) => {
              const choice = forecast(price);
              return (
                <button
                  key={price}
                  disabled={closed}
                  aria-pressed={price === state.price}
                  onClick={() => edit((s) => setTariff(s, price))}
                >
                  <small>{["Family", "Standard", "Premium"][i]}</small>
                  <b>{cash(choice.ticket)}</b>
                  <span>
                    <Ticket size={13} />
                    {num(choice.attendance)}
                  </span>
                  <em>+{cash(choice.credit)}</em>
                </button>
              );
            })}
          </div>
          <p>
            {
              "15% of gate receipts goes into development. The salary cap stays fixed."
            }
          </p>
          {fans && (
            <div className="op-fans">
              <span>
                {"Fans"} <strong>{num(fans.supporters)}</strong>
              </span>
              <span>
                {"Fan satisfaction"} <strong>{num(fans.happiness)}%</strong>
              </span>
            </div>
          )}
          <p>
            {state.price === "premium"
              ? "Below 80% attendance, supporter satisfaction drops."
              : state.price === "family"
                ? "Family prices improve supporter satisfaction every second home game."
                : null}
          </p>
        </article>
        <article className="op-ledger">
          <small>
            {"Home games"} · {state.games}
          </small>
          <div className="op-numbers">
            {[
              ["Gate receipts", state.gross],
              ["Fund income", state.earned],
              ["Invested", state.spent],
            ].map(([k, v]) => (
              <div key={k}>
                <span>{k}</span>
                <b>{cash(Number(v))}</b>
              </div>
            ))}
          </div>
          <div className="op-chart">
            {history.length > 0 ? (
              history.map((m) => (
                <button
                  type="button"
                  aria-pressed={gate === m}
                  onClick={() => inspect(m.date + m.opponent)}
                  key={m.date + m.opponent}
                  title={
                    date(m.date) +
                    " · " +
                    num(m.attendance) +
                    " · " +
                    cash(m.income)
                  }
                >
                  <em>{Math.round((m.attendance / m.capacity) * 100)}%</em>
                  <i
                    style={{
                      height: Math.round((70 * m.attendance) / m.capacity),
                    }}
                  />
                  <b translate="no">{m.opponent}</b>
                </button>
              ))
            ) : (
              <p>{"The first home game will appear here."}</p>
            )}
          </div>
          {gate && (
            <div className="op-gate" aria-live="polite">
              <strong translate="no">
                {date(gate.date)} · {gate.cup && gate.cup.toUpperCase()+" · "}{gate.opponent}
              </strong>
              <span>
                <Ticket size={14} />
                {num(gate.attendance)} / {num(gate.capacity)}
              </span>
              <span>{cash(gate.income)}</span>
              <b>+{cash(gate.credit)}</b>
            </div>
          )}
        </article>
      </div>
      <header className="facility-intro">
        <div><small>{tr("Инфраструктура клуба","Facilities")}</small>
          <h2>{tr("Инвестиции","Investment plan")}</h2></div>
        <span>{built} / 12 · {tr("уровней открыто","levels unlocked")}</span>
        <div><small>{tr("Доступно сейчас","Available now")}</small><strong>{cash(state.budget)}</strong></div>
      </header>
      <div className="op-projects">
        {projects.map((k) => {
          const Icon = icons[k],
            cost = projectCost(state, k),
            l = level[k],
            step = Math.min(3, l + 1);
          const shortfall=Math.max(0,cost-state.budget);
          const games=nextCredit>0?Math.ceil(shortfall/nextCredit):0;
          const detail={
            medical:tr("На лечении","In treatment")+" · "+injured,
            arena:tr("Заполняемость","Projected occupancy")+" · "+fill+"%",
            scouts:tr("Отчёты о легионерах","International reports")+" · "+Object.values(g.internationalReports??{}).filter(x=>x.year===g.year&&x.club===g.user).length,
            academy:tr("Игроков до 23 лет в резерве","Under-23 reserves")+" · "+(team.farm??[]).filter(p=>p.age<=22).length,
          }[k];
          const effect = (value: (n: number) => string | number) =>
            l === step ? (
              value(l)
            ) : (
              <>
                {value(l)} <span className="op-next">→ {value(step)}</span>
              </>
            );
          return (
            <article key={k} className={"facility facility-"+k+(confirm===k?" is-review":"")}>
              <div className="op-heading">
                <i className="facility-glyph"><Icon size={25} /></i>
                <span>{tr("Уровень","Level")} {l} / 3</span>
              </div>
              <h3>{labels[k]}</h3>
              <small>{detail}</small>
              <div className="op-progress">
                {[0, 1, 2].map((n) => (
                  <i key={n} className={n < l ? "on" : ""} />
                ))}
              </div>
              <p>
                {k === "arena" ? (
                  <>
                    {tr("Вместимость","Capacity")} · {effect((n) => num(venueCapacity(team, n)))}
                  </>
                ) : k === "medical" ? (
                  <>
                    {tr("Восстановление за день","Daily recovery")} {effect((n) => "+" + n)}
                    <br />
                    {tr("Дней до ускоренного лечения","Training days per treatment")} ·{" "}
                    {effect((n) => ["—", 12, 8, 6][n])}
                  </>
                ) : k === "academy" ? (
                  <>
                    {tr("Места в академии","Academy places")} · {effect((n) => n)}
                  </>
                ) : (
                  <>
                    {tr("Международный скаутинг","International scouting")} {effect((n) => "+" + n * 5)}{" "}
                    {g.competition ? null : (
                      <>
                        <br />
                        {tr("Скаутинг драфта","Draft scouting")} {effect((n) => "+" + n * 2)}
                      </>
                    )}
                  </>
                )}
              </p>
              <div className="facility-budget">
                <small>{l===3?tr("Максимальный уровень","Maximum level"):closed?tr("Доступно в новом сезоне","Reopens next season"):shortfall?tr("Не хватает","Shortfall"):tr("Останется в фонде","Funds left after upgrade")}</small>
                {cost>0&&!closed&&<b>{cash(shortfall||state.budget-cost)}</b>}
                {shortfall>0&&games>0&&!closed&&<small>{tr("Домашних игр по прогнозу","Est. home games")} · {games}</small>}
              </div>
              {confirm === k ? (
                <div className="op-confirm">
                  <button
                    className="primary"
                    onClick={() => {
                      edit((s) => improve(s, k));
                      review(undefined);
                    }}
                  >
                    <Check size={14} />
                    {cash(cost)}
                  </button>
                  <button onClick={() => review(undefined)}>{tr("Отмена","Cancel")}</button>
                </div>
              ) : (
                <button
                  disabled={!cost || closed || state.budget < cost}
                  onClick={() => review(k)}
                >
                  {l === 3 ? (
                    <>
                      <Check size={15} />
                      {tr("Завершено","Completed")}
                    </>
                  ) : (
                    <>
                      <Plus size={14} />
                      {tr("Улучшить","Upgrade")} · {cash(cost)}
                    </>
                  )}
                </button>
              )}
            </article>
          );
        })}
      </div>
      {cup && team.id !== "GCK" && (
        <article className="op-permit">
          <Building2 size={18} />
          {eligible(g, team.id)
            ? "Eligible for promotion"
            : "Not eligible for promotion"}{" "}
          {!eligible(g, team.id) && (
            <>· {"An arena upgrade secures eligibility next season."}</>
          )}
        </article>
      )}
      {!!level.academy && (
        <article className="op-school">
          <div className="op-heading">
            <h3>{"Youth academy"}</h3>
            <span>
              {enrolled.length} / {level.academy}
            </span>
          </div>
          <p>
            {
              "U23 reserves earn up to +1 OVR after completing the programme. Only healthy home games in the reserves count."
            }
          </p>
          <div>
            {enrolled.map(({ p, player }) => (
              <div className="op-student" key={p.id}>
                {player && <img src={portraitUrl(player)} alt="" />}
                <div>
                  <b translate="no">{player?.name ?? p.name ?? p.id}</b>
                  <progress value={p.games} max={target} />
                </div>
                {Math.min(p.games, target)} / {target}
                {p.games >= target && player ? (
                  <span>
                    <Check size={16} />
                    {"Completed"}
                  </span>
                ) : (
                  <button
                    disabled={g.phase !== "regular"}
                    onClick={() => edit((s) => nominate(s, p.id))}
                  >
                    {"Remove"}
                  </button>
                )}
              </div>
            ))}
          </div>
          {enrolled.length < level.academy && g.phase === "regular" && (
            <select
              aria-label="Youth academy"
              value=""
              onChange={(e) => {
                const id = e.target.value;
                if (id) edit((s) => nominate(s, id));
              }}
            >
              <option value="" disabled>
                {"Select a player"}
              </option>
              {academy
                .filter((p) => !state.prospects.some((x) => x.id === p.id))
                .map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.name} · {p.pos} · {p.age} · {p.ovr} OVR / {p.potential}{" "}
                    POT
                  </option>
                ))}
            </select>
          )}
        </article>
      )}
      {state.history.length > 0 && (
        <article className="op-ledger">
          <h3>{"Previous seasons"}</h3>
          {state.history.map((y) => (
            <div className="op-archive" key={y.year}>
              <strong>
                {y.year}–{(y.year + 1) % 100}
              </strong>
              <span>
                {"Home games"} · {y.games}
              </span>
              <span>
                {"Gate receipts"} · {cash(y.gross)}
              </span>
              <span>
                {"Invested"} · {cash(y.spent)}
              </span>
            </div>
          ))}
        </article>
      )}
    </section>
  );
}
