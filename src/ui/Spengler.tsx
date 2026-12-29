import { useState } from "react";
import { createPortal } from "react-dom";
import { Play, Trophy } from "lucide-react";
import {
  davosName,
  davosSeed,
  davosTable,
  davosTeams,
  davosTitle,
  pendingSpengler,
  playSpengler,
  type DavosGame,
} from "../engine/spengler";
import { SpatialMatch } from "../engine/spatialMatch";
import { worldMarks } from "../engine/worldMarks";
import type { Game } from "../engine/types";
import KeyMatch from "./KeyMatch";
import "./spengler.css";

export function DavosBadge({ id, size = 28 }: { id: string; size?: number }) {
  return id === "USC" ? (
    <span
      className="sc-usa"
      style={{ width: size, height: size, fontSize: size * 0.32 }}
    >
      USA
    </span>
  ) : (
    <img
      alt=""
      data-club={id}
      width={size}
      height={size}
      src={worldMarks[id]}
    />
  );
}

const score = (f: DavosGame) =>
  f.goals ? f.goals.join(" – ") + (f.so ? " SO" : f.ot ? " OT" : "") : "vs";

export default function Spengler({
  game: g,
  edit,
  go,
}: {
  game: Game;
  edit: (fn: (game: Game) => void) => void;
  go: (page: string) => void;
}) {
  const [live, setLive] = useState<DavosGame>();
  const cup = g.europe!.spengler!,
    ru = g.language === "ru";
  const t = (r: string, en: string) => (ru ? r : en);
  const ready = pendingSpengler(g);
  const own = (f: DavosGame) => [f.home, f.away].includes(g.user);
  const next =
    ready ??
    cup.games.find((f) => own(f) && !f.goals) ??
    cup.games.find((f) => !f.goals) ??
    cup.games.at(-1)!;
  const stage = (day: number) =>
    day === 31
      ? t("Финал", "Final")
      : day === 30
        ? t("Полуфиналы", "Semifinals")
        : day === 29
          ? t("За выход в полуфинал", "Pre-semifinals")
          : t("Групповой этап", "Group stage");
  if (live)
    return createPortal(
      <div className="matchday-window">
        <KeyMatch
          ru={ru}
          side={live.home === g.user ? 0 : 1}
          createMatch={() =>
            new SpatialMatch(
              ...davosTeams(g, live),
              davosSeed(g, live),
              false,
              { presentation: true, openingDraw: true, clockRate: 2 },
            )
          }
          finishLabel={davosTitle(ru)}
          again={(m) => {
            if (!m.done) return;
            edit((current) => playSpengler(current, live, m.result));
            setLive(undefined);
          }}
        />
      </div>,
      document.body,
    );
  return (
    <div className="sc-davos">
      <div className="sc-hero">
        <div>
          <small>
            {t("Давос · Швейцария", "Davos · Switzerland")}　/　26 – 31 {t("ДЕК","DEC")}{" "}
            {cup.year}
          </small>
          {cup.champion ? (
            <h1>
              <DavosBadge id={cup.champion} size={57} />
              {davosName(cup.champion)} <Trophy />
            </h1>
          ) : (
            <h1>
              <DavosBadge id={next.home} size={52} />
              {next.home} <em>vs</em> {next.away}
              <DavosBadge id={next.away} size={52} />
            </h1>
          )}
          <span>
            {stage(next.day)} ·{" "}
            {cup.champion
              ? next.home + " " + score(next) + " " + next.away
              : next.day + ".12 · " + next.time + " CET"}
          </span>
        </div>
        <div>
          {ready && g.managerEmployment?.status !== "fired" ? (
            g.strategySeason !== g.year ? (
              <button onClick={() => go("strategy")}>
                {t("Выбрать стратегию", "Choose strategy")}
              </button>
            ) : (
              <>
                <button className="primary" onClick={() => setLive(ready)}>
                  <Play size={16} /> {t("Сыграть в 3D", "Play in 3D")}
                </button>
                <button
                  onClick={() => edit((state) => playSpengler(state, ready))}
                >
                  {t("Быстрая симуляция", "Quick sim")}
                </button>
              </>
            )
          ) : (
            <>
              <small>
                {cup.champion
                  ? t("Обладатель кубка", "Cup winner")
                  : t("Турнир по приглашениям", "Invitational tournament")}
              </small>
              <strong>{davosTitle(ru)}</strong>
            </>
          )}
        </div>
      </div>
      <div className="sc-grid">
        <div>
          {["Torriani", "Cattini"].map((group, i) => (
            <section key={group}>
              <h3>{group}</h3>
              <table>
                <thead>
                  <tr>
                    <th>{t("Команда", "Team")}</th>
                    <th>{t("И", "GP")}</th>
                    <th>{t("Шайбы", "GF–GA")}</th>
                    <th>{t("О", "PTS")}</th>
                  </tr>
                </thead>
                <tbody>
                  {davosTable(cup, i).map((r) => (
                    <tr key={r.id} className={r.id === g.user ? "mine" : ""}>
                      <td>
                        <span>
                          <DavosBadge id={r.id} />
                          {davosName(r.id)}
                        </span>
                      </td>
                      <td>{r.gp}</td>
                      <td>
                        {r.gf}–{r.ga}
                      </td>
                      <td>
                        <b>{r.pts}</b>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}
          <p>
            {t(
              "Победители групп выходят сразу в полуфинал. Вторые места играют с третьими из другой группы. За победу в основное время дают 3 очка, в овертайме или по буллитам — 2, за поражение после ничьей — 1.",
              "Group winners advance to the semifinals. Second plays third from the opposite group. A regulation win earns 3 points. Overtime and shootouts split the points 2–1.",
            )}
          </p>
          {cup.history.length > 0 && (
            <section>
              <h3>{t("Победители прошлых лет", "Past winners")}</h3>
              {cup.history
                .slice()
                .reverse()
                .map((h) => (
                  <div key={h.year} className="sc-record">
                    {h.year}
                    <DavosBadge id={h.winner} />
                    {davosName(h.winner)} <b>{h.score}</b> {h.runner}
                  </div>
                ))}
            </section>
          )}
        </div>
        <section>
          <h3>
            {t("Расписание", "Schedule")} <small>CET</small>
          </h3>
          {[26, 27, 28, 29, 30, 31].map((day) => (
            <div key={day} className="sc-day">
              <h4>
                {day}.12　{stage(day)}
              </h4>
              {cup.games
                .filter((f) => f.day === day)
                .map((f) => (
                  <div
                    key={f.time}
                    className={"sc-fixture " + (own(f) ? "mine" : "")}
                  >
                    <time>{f.time}</time>
                    <span title={davosName(f.home)}>
                      {f.home}
                      <DavosBadge id={f.home} />
                    </span>
                    <b>{score(f)}</b>
                    <span title={davosName(f.away)}>
                      <DavosBadge id={f.away} />
                      {f.away}
                    </span>
                    <small>
                      {f.shots
                        ? f.shots.join("–") + " " + t("БВ", "SOG")
                        : day <= 28
                          ? f.time === "15:10"
                            ? "Torriani"
                            : "Cattini"
                          : ""}
                    </small>
                  </div>
                ))}
              {!cup.games.some((f) => f.day === day) && (
                <p>
                  {day === 31 ? "12:10" : "15:10 · 20:15"}{" — "}{t("Соперники определятся позже", "Matchups to be decided")}
                </p>
              )}
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
