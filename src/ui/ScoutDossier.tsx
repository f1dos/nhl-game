import {funds as money} from "../engine/europePay";
import {
  BadgeCheck,
  Binoculars,
  ChevronRight,
  LockKeyhole,
} from "lucide-react";
import {
  scoutServices,reportPrice,
  scoutTiers,
  type ScoutReport,
  type ScoutService,
} from "../engine/scouting";
import { ATTRIBUTE_NAMES } from "./attributeNames";

import type {Game} from "../engine/types";

export function ScoutIntel({
  game,
  report: r,
  ru,
  restricted = false,
}: {
  game: Game;
  report: ScoutReport;
  ru: boolean;
  restricted?: boolean;
}) {
  const cash=(v:number)=>money(v,game);
  const tr = (a: string, b: string) => (ru ? a : b);
  const skills = Object.entries(r.skills);
  const approx = r.exact ? "" : "≈";
  const roleNames = {
    depth: tr("Резерв", "Depth"),
    rotation: tr("Ротация", "Rotation"),
    "top-six": tr("Ведущая роль", "Key player"),
  };
  return (
    <section
      className={"sc-intel" + (r.exact ? " sc-verified" : "")}
      aria-live="polite"
    >
      <header>
        {r.exact ? <BadgeCheck /> : r.level ? <Binoculars /> : <LockKeyhole />}
        <b>
          {r.exact
            ? tr("Проверенный отчёт", "Verified report")
            : r.level
              ? tr("Оценка скаута", "Scout estimate")
              : tr("Нет отчёта", "Unscouted")}
        </b>
        <span>{r.level}%</span>
      </header>
      <div className="sc-meter">
        <i style={{ width: r.level + "%" }} />
      </div>
      {!r.level ? (
        <p>
          {restricted
            ? tr(
                "Известен только примерный рейтинг. Закажи отчёт, чтобы узнать навыки и потенциал.",
                "Only a rough rating is available. Scout for skills and potential.",
              )
            : tr(
                "Рейтинг примерный. Навыки, потенциал и условия сделки скрыты.",
                "Rating is approximate. Skills, potential and contract demands are hidden.",
              )}
        </p>
      ) : (
        <>
          {!r.exact && (
            <p>
              {r.level === 40
                ? tr(
                    "Данные из одного источника. Оценки могут сильно отличаться от реальных.",
                    "Single source. Estimates may be well off.",
                  )
                : tr(
                    "Скаут сверил несколько источников. Цифры пока приблизительные.",
                    "Cross-checked with several sources. Figures are still estimates.",
                  )}
            </p>
          )}
          <dl className="sc-facts">
            <div>
              <dt>{tr("Потенциал", "Potential")}</dt>
              <dd>{r.potential}</dd>
            </div>
            {!restricted && (
              <>
                <div>
                  <dt>{tr("Запрос за год", "Asking AAV")}</dt>
                  <dd>{r.salary == null ? "—" : approx + cash(r.salary)}</dd>
                </div>
                <div>
                  <dt>{tr("Выкуп", "Release fee")}</dt>
                  <dd>
                    {r.fee == null ? "—" : r.fee ? approx + cash(r.fee) : cash(0)}
                  </dd>
                </div>
                <div>
                  <dt>{tr("Срок", "Term")}</dt>
                  <dd>{r.years == null ? "—" : r.years + tr(" г.", " yr")}</dd>
                </div>
                <div>
                  <dt>{tr("Желаемая роль", "Preferred role")}</dt>
                  <dd>{r.role ? roleNames[r.role] : "—"}</dd>
                </div>
                <div>
                  <dt>{tr("Конкуренты", "Rival bids")}</dt>
                  <dd>{r.rivals ?? "—"}</dd>
                </div>
                {r.exact && (
                  <>
                    <div>
                      <dt>{tr("Риск адаптации", "Adaptation risk")}</dt>
                      <dd>{r.risk}%</dd>
                    </div>
                    <div>
                      <dt>{tr("Влияние агента", "Agent leverage")}</dt>
                      <dd>{r.leverage}/100</dd>
                    </div>
                  </>
                )}
              </>
            )}
          </dl>
          <details className="sc-skills" open={skills.length <= 3}>
            <summary>
              {tr("Навыки", "Skills")} · {skills.length}
            </summary>
            <div>
              {skills.map(([k, v]) => (
                <div key={k}>
                  <span>{ATTRIBUTE_NAMES[k]?.[ru ? 0 : 1] ?? k}</span>
                  <b>
                    {approx}
                    {v}
                  </b>
                  <i style={{ width: v + "%" }} />
                </div>
              ))}
            </div>
          </details>
        </>
      )}
    </section>
  );
}

export function ScoutOrders({
  game,
  ru,
  points,
  funds,
  level,
  buy,
  restricted = false,
}: {
  game: Game;
  restricted?: boolean;
  ru: boolean;
  points: number;
  funds: number;
  level: number;
  buy: (service: ScoutService) => void;
}) {
  const cash=(v:number)=>money(v,game);
  const tr = (a: string, b: string) => (ru ? a : b);
  const copy = {
    local: [
      tr("Местный скаут", "Local scout"),
      tr(
        "3 навыка и оценка зарплаты. Высокий риск ошибки.",
        "3 skills and an AAV estimate. High risk of error.",
      ),
    ],
    regional: [
      tr("Региональный скаут", "Regional scout"),
      tr(
        "9 навыков, потенциал, роль и примерная цена.",
        "9 skills, potential, role and estimated cost.",
      ),
    ],
    expert: [
      tr("Ведущий скаут", "Head scout"),
      tr(
        "Все навыки и точные условия сделки.",
        "All skills and verified terms.",
      ),
    ],
  };
  if (restricted) {
    copy.local[1] = tr(
      "3 навыка. Высокий риск ошибки.",
      "3 skills. High risk of error.",
    );
    copy.regional[1] = tr(
      "9 навыков и оценка потенциала.",
      "9 skills and a potential estimate.",
    );
    copy.expert[1] = tr(
      "Точный рейтинг, потенциал и все навыки.",
      "Exact rating, potential and all skills.",
    );
  }
  return (
    <section className="sc-orders">
      <header>
        <b>
          {level
            ? tr("Уточнить данные", "Upgrade report")
            : tr("Заказать отчёт", "Commission report")}
        </b>
        <span>{tr("4 очка за отчёт", "4 points each")}</span>
      </header>
      {scoutTiers
        .filter((k) => scoutServices[k].coverage > level)
        .map((k) => {
          const { coverage } = scoutServices[k],price=reportPrice(game,k);
          return (
            <button
              type="button"
              className={"sc-order sc-" + k}
              key={k}
              disabled={points < 4 || funds < price}
              onClick={() => buy(k)}
            >
              <span className="sc-percent">{coverage}%</span>
              <span>
                <b>{copy[k][0]}</b>
                <small>{copy[k][1]}</small>
              </span>
              <strong>{game.competition?cash(price):"$"+price*1000+"k"}</strong>
              <ChevronRight />
            </button>
          );
        })}
      <footer>
        <span>
          {tr("Трансферный бюджет", "Transfer funds")} <b>{cash(funds)}</b>
        </span>
        {points < 4 ? (
          <em>{tr("Не хватает очков", "Not enough points")}</em>
        ) : funds < 0.08 ? (
          <em>{tr("Недостаточно средств", "Limited funds")}</em>
        ) : (
          <span>{tr("До конца сезона", "Valid this season")}</span>
        )}
      </footer>
    </section>
  );
}
