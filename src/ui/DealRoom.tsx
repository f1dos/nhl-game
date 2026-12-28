import {clauseWage,type ReleaseClause} from "../engine/releaseClauses";
import {wageFloor as minSalary} from "../engine/dealRules";
import {funds,payrollLimit} from "../engine/europePay";
import { useState } from "react";
import { ArrowRight, BadgeCheck, ShieldAlert, PenLine } from "lucide-react";
import { PlayerPortrait } from "./PlayerCard";
import { PlayerLink } from "./links";
import type { Game, Player, Team } from "../engine/types";
import {
  committedNextSeason,
  negotiationAsk,
  salaryTotal,
} from "../engine/contracts";
import {
  nextCap,
  slideAllowance,
  base,
  depthRank,
  entryQuote,
  signProspect,
  unsignedRights,
} from "../engine/dealRules";
import { capCharge } from "../engine/cap";
import {
  desiredFreeAgentYears,
  hasMetFreeAgent,
  offerAssessment,
  requiredGames,
  roleLabel,
  type PromisedRole,
} from "../engine/freeAgency";
import { textFor } from "../engine/text";
import { scoutedPotentialFor, formatPotential } from "../engine/potential";
import { registrationSummary } from "./EuropeanOffice";

type Props = { game: Game; edit: (fn: (g: Game) => void) => void };

const season = (year: number) => year + "/" + String(year + 1).slice(-2);

export function Balance({
  game,
  label,
  used,
  change,
  limit,
}: {
  game:Game;
  label: string;
  used: number;
  change: number;
  limit: number;
}) {
  const remaining = limit - used - change;
  const pct = (n: number) =>
    Math.min(100, Math.max(0, (100 * n) / Math.max(0.01, limit))) + "%";
  return (
    <div className={"dr-balance" + (remaining < -0.00001 ? " dr-over" : "")}>
      <span>{label}</span>
      <b>{funds(remaining,game)}</b>
      <div aria-hidden="true">
        <i style={{ width: pct(used + Math.min(0, change)) }} />
        <em style={{ width: pct(Math.abs(change)) }} />
      </div>
    </div>
  );
}

export function Impact({
  game: g,
  team: t,
  p,
  salary,
  years,
  role,
  renewal,
  clause,
}: {
  clause?:ReleaseClause;
  game: Game;
  team: Team;
  p: Player;
  salary: number;
  years: number;
  role: PromisedRole;
  renewal: boolean;
}) {
  const tr = textFor(g);
  const projection = offerAssessment(g, t, p, role, years,clause);
  const deferred = g.phase === "offseason" || (renewal && p.years === 1);
  const starts = g.year + Number(deferred);
  const met = renewal || hasMetFreeAgent(g, p.id);
  const target = renewal ? clauseWage(g,p,years,negotiationAsk(g,t,p),minSalary(g),clause) : projection.target;
  const note = !met
    ? tr(
        "Сначала обсудите роль с агентом.",
        "Speak with the agent to learn his priorities.",
      )
    : !renewal && projection.roleGap > 0
      ? tr("Игрок хочет другую роль", "Player wants a bigger role") +
        " · " +
        roleLabel(g, p, projection.desired)
      : salary + 0.00001 < target
        ? tr("До запроса агента", "Below the agent’s target") +
          " · " +
          funds(target - salary,g)
        : !renewal && projection.crowded
          ? tr(
              "На этой позиции высокая конкуренция.",
              "The depth chart is crowded at this position.",
            )
          : !renewal && years < desiredFreeAgentYears(p)
            ? tr(
                "Агент предпочитает более долгий контракт.",
                "The agent prefers a longer commitment.",
              )
            : tr(
                "Условия соответствуют запросу.",
                "Terms match the player’s request.",
              );
  return (
    <div className="dr-impact">
      <Balance game={g}
        label={
          tr("Свободно после сделки", "Room after deal") +
          " · " +
          season(starts)
        }
        used={deferred ? committedNextSeason(g, t) : salaryTotal(t)}
        change={salary - (renewal && !deferred ? capCharge(p) : 0)}
        limit={g.competition?payrollLimit(g,t):deferred ? nextCap(g) : g.rules.cap}
      />
      <div className="dr-signal" aria-live="polite">
        {met && salary >= target && (renewal || projection.roleGap <= 0) ? (
          <BadgeCheck size={17} />
        ) : (
          <ShieldAlert size={17} />
        )}
        {note}
      </div>
      {!renewal && met && (
        <small>
          {roleLabel(g, p, role)} ·{" "}
          {p.pos === "G"
            ? tr("Выходы в старте", "Starts")
            : tr(
                "Матчи в этой роли или выше",
                "Games in this role or higher",
              )}{" "}
          · {requiredGames(p, role)}/10 ·{" "}
          {tr("Без пропусков из-за травмы", "Injuries pause the count")}
        </small>
      )}
    </div>
  );
}

export function DepthStrip({
  game: g,
  team: t,
  p,
}: {
  game: Game;
  team: Team;
  p: Player;
}) {
  const peers = t.players.filter((x) => x.pos === p.pos && x.id !== p.id);
  const order = [p, ...peers].sort((a, b) => base(b) - base(a));
  const l = textFor(g);
  return (
    <div className="dr-depth">
      <div>
        <span>
          {l("Конкуренция", "Position depth")} · {p.pos}
        </span>
        <b>
          #{depthRank(t, p)} / {order.length}
        </b>
      </div>
      <div>
        {order.map((x) => (
          <i key={x.id} title={x.name} className={x === p ? "dr-here" : ""}>
            {base(x)}
          </i>
        ))}
      </div>
      {g.competition && <small>{registrationSummary(g, t, p)}</small>}
    </div>
  );
}

export function DraftRights({ game: g, edit }: Props) {
  const t = g.teams.find((x) => x.id === g.user)!;
  const pool = [...(t.prospects ?? [])]
    .filter((p) => p.draftOverall)
    .sort(
      (a, b) =>
        (unsignedRights(a)?.through ?? 9999) -
          (unsignedRights(b)?.through ?? 9999) || b.ovr - a.ovr,
    );
  const l = textFor(g);
  const [picked, select] = useState("");
  const [target, setTarget] = useState<"NHL" | "AHL">("NHL");
  const [notice, setNotice] = useState("");
  const p = pool.find((x) => x.id === picked) ?? pool[0];
  const q = p && entryQuote(g, t, p, target);
  const rights = p && unsignedRights(p);
  return (
    <section className="dr-rights">
      <header>
        <h2>
          {l("Права на проспектов", "Draft rights")} · {pool.length}
        </h2>
        <span>{l("Контракт новичка", "Entry-level contract")}</span>
      </header>
      {notice && <p role="status">{notice}</p>}
      {!p ? (
        <p>
          {l(
            "После драфта здесь можно подписать выбранных игроков или оставить их развиваться в своём клубе.",
            "After the draft you can sign your picks here or leave them developing at their clubs.",
          )}
        </p>
      ) : (
        <div className="dr-split">
          <div className="dr-list">
            {pool.map((x) => (
              <button
                key={x.id}
                aria-pressed={x === p}
                onClick={() => {
                  select(x.id);
                  setNotice("");
                }}
              >
                <PlayerPortrait player={x} size={44} />
                <span>
                  <b>{x.name}</b>
                  <small>
                    {x.pos} · #{x.draftOverall} ·{" "}
                    {x.draftLeague ?? x.currentClub}
                  </small>
                </span>
                <strong>
                  {base(x)}
                  <small>OVR</small>
                </strong>
              </button>
            ))}
          </div>
          <article>
            <h3>
              <PlayerLink player={p} />
            </h3>
            <p>
              {p.pos} · {p.age} {l("лет", "yrs")} · POT{" "}
              {formatPotential(scoutedPotentialFor(g, p))} · {p.currentClub}
            </p>
            <div className="dr-data">
              <div>
                <small>{l("Права до", "Rights through")}</small>
                <b>{rights ? "01.06." + rights.through : "—"}</b>
              </div>
              <div>
                <small>{l("Срок", "Term")}</small>
                <b>
                  {q.years} {l("г.", "yr")}
                </b>
              </div>
              <div>
                <small>AAV</small>
                <b>
                  {"$"}
                  {q.salary.toFixed(3)}M
                </b>
              </div>
            </div>
            <DepthStrip game={g} team={t} p={p} />
            <div className="dr-switch">
              {(["NHL", "AHL"] as const).map((x) => (
                <button
                  key={x}
                  aria-pressed={target === x}
                  onClick={() => setTarget(x)}
                >
                  {x} · {x === "NHL" ? t.id : t.ahlAffiliate}
                </button>
              ))}
            </div>
            <Balance game={g}
              label={l("Место под потолком", "Cap room")}
              used={salaryTotal(t)}
              change={target === "NHL" ? q.salary : 0}
              limit={g.rules.cap}
            />
            {!!slideAllowance(p, g.year) && (
              <p>
                {l(
                  "Если новичок сыграет меньше 10 матчей НХЛ, включая плей-офф, срок контракта сдвинется на год.",
                  "Under 10 NHL games including playoffs, the entry-level deal slides by a year.",
                )}
              </p>
            )}
            <div className="dr-offer">
              <small>
                {q.issue ||
                  l(
                    "Без подписания игрок останется в своей команде.",
                    "If unsigned, he stays with his current club.",
                  )}
              </small>
              <button
                disabled={!!q.issue}
                onClick={() => {
                  edit((d) => signProspect(d, d.user, p.id, target));
                  setNotice(
                    p.name +
                      " · " +
                      target +
                      " · " +
                      l("Контракт подписан", "Contract signed"),
                  );
                }}
              >
                <PenLine size={15} />
                {l("Подписать", "Sign ELC")}
                <ArrowRight size={15} />
              </button>
            </div>
          </article>
        </div>
      )}
    </section>
  );
}
