import { useState } from "react";
import { textFor } from "../engine/text";
import {
  Building2,
  Crosshair,
  HeartPulse,
  GraduationCap,
  Ticket,
  Check,
  ChevronRight,
  X,
} from "lucide-react";
import {
  academyEligible,
  academyTarget,
  venueCapacity,
  gateQuote,
  premiumMinimumCrowd,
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
  const gateId = (m: (typeof state.last)[number]) =>
    [m.date, m.opponent, m.cup, m.postseason].join(":");
  const gate = state.last.find((m) => gateId(m) === gateKey) ?? state.last[0];
  const fans = g.fans?.[g.user];
  const locale = intlLocale(g.language),
    num = (v: number) => Math.round(v).toLocaleString(locale);
  const cash = (v: number) => (g.competition ? "€" : "$") + num(v);
  const next = upcomingClubFixtures(g, 30).find(
    (m) => m.home === g.user && m.kind !== "preseason",
  );
  const against = g.teams.find((t) => t.id === next?.away);
  const forecast = (price = state.price) =>
    gateQuote(g, next?.away, next?.kind === "playoffs", price);
  const quote = forecast();
  const fill = Math.round((100 * quote.attendance) / quote.capacity);
  const level = state.levels;
  const tr = textFor(g);
  const injured = team.players
    .concat(team.farm ?? [])
    .filter((p) => p.injury > 0).length;
  const minimumCrowd = premiumMinimumCrowd(team, quote.capacity);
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
    arena: tr("Расширение арены", "Arena expansion"),
    academy: tr("Молодёжная академия", "Youth academy"),
    medical: tr("Реабилитация", "Rehabilitation"),
    scouts: tr("Скаутская сеть", "Scouting network"),
  };
  const details = {
    medical: tr("На лечении", "In treatment") + " · " + injured,
    arena: tr("Заполняемость", "Projected occupancy") + " · " + fill + "%",
    scouts:
      tr("Международные отчёты", "International reports") +
      " · " +
      Object.values(g.internationalReports ?? {}).filter(
        (x) => x.year === g.year && x.club === g.user,
      ).length,
    academy:
      tr("Игроков до 23 лет в резерве", "Under-23 reserves") +
      " · " +
      (team.farm ?? []).filter((p) => p.age <= 22).length,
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
      <div
        className="op-projects"
        role="table"
        aria-label={tr("Инфраструктура", "Facilities")}
      >
        <div className="facility-intro" role="row">
          <h2 role="columnheader">{tr("Инфраструктура", "Facilities")}</h2>
          <span role="columnheader">{tr("Уровень", "Level")}</span>
          <span role="columnheader">{tr("Что изменится", "Next upgrade")}</span>
          <span role="columnheader">{tr("Стоимость", "Cost")}</span>
          <span role="columnheader">
            {tr("Остаток", "Balance after upgrade")}
          </span>
          <span role="columnheader" aria-label={tr("Улучшить", "Upgrade")} />
        </div>
        {projects.map((k) => {
          const Icon = icons[k];
          const cost = projectCost(state, k);
          const l = level[k];
          const step = Math.min(3, l + 1);
          const shortfall = Math.max(0, cost - state.budget);
          const games =
            quote.credit > 0 ? Math.ceil(shortfall / quote.credit) : 0;
          const available = !!cost && !closed && !shortfall;
          const reviewing = available && confirm === k;
          const effect = (
            label: string,
            value: (n: number) => string | number | null,
          ) => (
            <div>
              {label}{" "}
              <span>
                {value(l)}
                {l !== step && (
                  <>
                    {value(l) !== null && " → "}
                    <b>{value(step)}</b>
                  </>
                )}
              </span>
            </div>
          );
          return (
            <div
              key={k}
              role="row"
              className={
                "facility facility-" + k + (reviewing ? " is-review" : "")
              }
            >
              <div role="rowheader" className="op-name">
                <Icon aria-hidden="true" size={22} strokeWidth={1.6} />
                <div>
                  <h3 id={"facility-" + k}>{labels[k]}</h3>
                  <small>{details[k]}</small>
                </div>
              </div>
              <div role="cell" className="op-level">
                {l} / 3
                <div className="op-progress" aria-hidden="true">
                  {[0, 1, 2].map((n) => (
                    <i key={n} className={n < l ? "on" : ""} />
                  ))}
                </div>
              </div>
              <div role="cell" className="op-effects">
                {k === "arena" &&
                  effect(tr("Вместимость", "Capacity"), (n) =>
                    num(venueCapacity(team, n)),
                  )}
                {k === "academy" &&
                  effect(tr("Места в академии", "Academy places"), (n) => n)}
                {k === "medical" && (
                  <>
                    {effect(
                      tr("Восстановление за день", "Daily recovery"),
                      (n) => (n ? "+" + n : null),
                    )}
                    {effect(
                      tr(
                        "Дней до ускоренного лечения",
                        "Training days per treatment",
                      ),
                      (n) => [null, 12, 8, 6][n],
                    )}
                  </>
                )}
                {k === "scouts" && (
                  <>
                    {effect(
                      tr("Международный скаутинг", "International scouting"),
                      (n) => (n ? "+" + n * 5 : null),
                    )}
                    {!g.competition &&
                      effect(tr("Скаутинг драфта", "Draft scouting"), (n) =>
                        n ? "+" + n * 2 : null,
                      )}
                  </>
                )}
              </div>
              <div role="cell" className="op-cost">
                <small>{tr("Стоимость", "Cost")}</small>
                {cost ? cash(cost) : "—"}
              </div>
              <div role="cell" className="facility-budget">
                {!cost ? (
                  <small>{tr("Максимальный уровень", "Maximum level")}</small>
                ) : closed ? (
                  <small>
                    {tr("Доступно в новом сезоне", "Reopens next season")}
                  </small>
                ) : shortfall ? (
                  <>
                    <span>
                      {tr("Не хватает", "Shortfall")} {cash(shortfall)}
                    </span>
                    {games > 0 && (
                      <small>
                        {tr("Домашних игр по прогнозу", "Est. home games")} ·{" "}
                        {games}
                      </small>
                    )}
                  </>
                ) : (
                  <>
                    <small className="op-inline-label">
                      {tr("Остаток", "Balance after upgrade")}
                    </small>
                    {cash(state.budget - cost)}
                  </>
                )}
              </div>
              <div role="cell" className="op-actions">
                {reviewing ? (
                  <div className="op-confirm">
                    <button
                      className="primary"
                      aria-describedby={"facility-" + k}
                      onClick={() => {
                        edit((s) => improve(s, k));
                        review(undefined);
                      }}
                    >
                      {tr("Подтвердить", "Confirm")}
                    </button>
                    <button
                      onClick={() => review(undefined)}
                      aria-label={tr("Отмена", "Cancel")}
                      title={tr("Отмена", "Cancel")}
                    >
                      <X size={16} />
                    </button>
                  </div>
                ) : !cost ? (
                  <span>
                    <Check size={15} />
                    {tr("Завершено", "Completed")}
                  </span>
                ) : (
                  <button
                    disabled={!available}
                    aria-describedby={"facility-" + k}
                    onClick={() => review(k)}
                  >
                    {tr("Улучшить", "Upgrade")} <ChevronRight size={14} />
                  </button>
                )}
              </div>
            </div>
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
      <article className="op-box-office">
        <div className="op-grid">
          <div className="op-arena">
            <div className="op-caption">
              <h2>{next ? "Next home game" : "Attendance forecast"}</h2>
              {next && <time dateTime={next.date}>{date(next.date)}</time>}
            </div>
            {against ? (
              <div className="op-match" translate="no">
                <Crest team={team} size={48} />
                <strong>{team.id}</strong>
                <span>–</span>
                <strong>{against.id}</strong>
                <Crest team={against} size={48} />
              </div>
            ) : (
              <h3 translate="no">{worldClub(team.id)?.arena ?? team.name}</h3>
            )}
            <div className="op-cap" aria-live="polite">
              <span>{tr("Прогноз посещаемости", "Attendance forecast")}</span>
              <b>
                {num(quote.attendance)} / {num(quote.capacity)}
              </b>
              <strong>{fill}%</strong>
            </div>
            <div className="op-track" aria-hidden="true">
              <i style={{ width: fill + "%" }} />
            </div>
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
          </div>
          <div className="op-prices">
            <div className="op-tariff-head">
              <h2>{"Ticket sales"}</h2>
              <span>{tr("Цена билета", "Ticket price")}</span>
              <span>{tr("Зрители", "Attendance")}</span>
              <span>{"Fund income"}</span>
            </div>
            {tariffs.map((price, i) => {
              const choice = forecast(price);
              return (
                <button
                  key={price}
                  disabled={closed}
                  aria-pressed={price === state.price}
                  onClick={() => edit((s) => setTariff(s, price))}
                >
                  <span>
                    <i aria-hidden="true" />
                    {["Family", "Standard", "Premium"][i]}
                  </span>
                  <b>{cash(choice.ticket)}</b>
                  <span>{num(choice.attendance)}</span>
                  <strong>+{cash(choice.credit)}</strong>
                </button>
              );
            })}
            <p>
              {tr(
                "В фонд развития идёт 15% билетной выручки.",
                "15% of ticket sales goes into the investment fund.",
              )}
              {state.price === "premium" && (
                <>
                  {" "}
                  {tr(
                    "Порог посещаемости для сохранения лояльности",
                    "Minimum attendance to maintain fan satisfaction",
                  )}{" "}
                  · {num(minimumCrowd)}
                </>
              )}
              {state.price === "family" && (
                <>
                  {" "}
                  {
                    "Family prices improve supporter satisfaction every second home game."
                  }
                </>
              )}
            </p>
          </div>
        </div>
        <div className="op-numbers">
          <div>
            <span>{"Home games"}</span>
            <b>{state.games}</b>
          </div>
          <div>
            <span>{"Gate receipts"}</span>
            <b>{cash(state.gross)}</b>
          </div>
          <div>
            <span>{"Fund income"}</span>
            <b>{cash(state.earned)}</b>
          </div>
          <div>
            <span>{"Invested"}</span>
            <b>{cash(state.spent)}</b>
          </div>
        </div>
        {gate && (
          <>
            <div className="op-chart">
              {history.map((m) => (
                <button
                  type="button"
                  aria-pressed={gate === m}
                  onClick={() => inspect(gateId(m))}
                  key={gateId(m)}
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
              ))}
            </div>
            <div className="op-gate" aria-live="polite">
              <strong translate="no">
                {date(gate.date)} · {gate.cup && gate.cup.toUpperCase() + " · "}
                {gate.opponent}
              </strong>
              <span>
                <Ticket size={14} />
                {num(gate.attendance)} / {num(gate.capacity)}
              </span>
              <span>{cash(gate.income)}</span>
              <b>+{cash(gate.credit)}</b>
            </div>
          </>
        )}
      </article>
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
