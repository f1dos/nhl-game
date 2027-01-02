import {standings} from "../engine/season";
import { useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, ArrowUpDown, Play } from "lucide-react";
import {
  advancePromotion,promotionSheet,
  eligible,
  nextDivision,
  pathway,
  promotionTeams,
} from "../engine/promotion";
import { directoryClubs, worldClub } from "../engine/worldDatabase";
import { worldMarks } from "../engine/worldMarks";
import { leagues } from "../engine/worldRules";
import { SpatialMatch } from "../engine/spatialMatch";
import type { Game } from "../engine/types";
import KeyMatch from "./KeyMatch";

const transition = (g: Game) =>
  (g.competition === "LIIGA" && g.teams.length === 17) ||
  (g.competition === "MESTIS" && g.teams.length === 9);
export function dangerZone(g: Game, rank: number, club?: Game["teams"][number]) {
  const pair = pathway(g.competition);
  if (!pair) return "";
  if (transition(g))
    return g.competition === "LIIGA"
      ? rank > 14
        ? "down"
        : ""
      : rank === 9
        ? "down"
        : rank > 4
          ? "play"
          : "";
  if(g.competition==="DEL2")return rank>=11?"play":"";
  if(g.competition==="HET"&&club){
    const pool=standings(g.teams.filter(t=>t.division===club.division));
    return pool.indexOf(club)>=(pool.length===19?17:16)?"play":"";
  }
  if(g.competition==="HA")return rank>=13?"play":"";
  if(g.competition==="NOR")return g.teams.length===10&&rank===10?"play":"";
  if(g.competition==="FRA")return rank>=9?"play":"";
  if (g.competition !== pair.upper) return "";
  if (pair.upper === "LIIGA" || pair.upper === "DEL")
    return rank === g.teams.length ? "down" : "";
  return rank > g.teams.length - (pair.upper === "ELH" ? 1 : 2) ? "play" : "";
}

function Badge({ id }: { id: string }) {
  return (
    <span className="dv-badge" title={worldClub(id)?.name}>
      <img alt="" src={worldMarks[id]} />
      <b translate="no">{id}</b>
    </span>
  );
}

export function DivisionRules({ game: g }: { game: Game }) {
  const p = pathway(g.competition);
  if (!p) return null;
  const a = leagues[p.upper].en,
    b =
      p.upper === "LIIGA" && !transition(g) ? "Liiga II" : leagues[p.lower].en,
    ru = g.language === "ru";
  const rule = transition(g)
    ? "Liiga places 15–17 go down. The top four in Mestis qualify automatically. Places 5–8 play for three spots. Ninth stays in tier three."
    : {
        NOR: !g.pyramid?.history.length?(ru?"В сезоне 2026/27 девять клубов сохраняют места. Победитель плей-офф HockeyLiga1 становится десятым.":"All nine EHL clubs stay up in 2026/27. The HockeyLiga1 playoff winner becomes the tenth club."):(ru?"Победитель стыков получает место в EHL.":"The qualification winner plays in the EHL."),
        FRA:ru?"Победитель Division 1 поднимается, последняя команда группы выживания вылетает.":"The Division 1 champion replaces the last team in the relegation round.",
        SHL: ru?"Чемпионы двух нижестоящих лиг и четыре победителя регионов Hockeytvåan поднимаются выше. В SHL и HockeyAllsvenskan 13-я и 14-я команды играют до четырёх побед. В Hockeyettan серии за выживание идут до трёх побед.":"Champions of HockeyAllsvenskan and Hockeyettan go up, as do the four regional winners in Hockeytvåan. The bottom two in SHL and HockeyAllsvenskan play a best-of-seven. Hockeyettan playdowns are best-of-five.",
        DEL: ru?"В DEL выходит чемпион DEL2 при наличии лицензии. Проигравшего второй раунд за выживание в DEL2 заменит чемпион Oberliga. Тилбург и Дорнбирн не претендуют на повышение.":"Only a licensed DEL2 champion can enter DEL. The Oberliga champion replaces the DEL2 playdown loser unless Tilburg or Dornbirn wins the title.",
        SVK: "The bottom two and both finalists play 12 games each. The top two earn a place in the top division.",
        NL: "The loser of the series between 13th and 14th faces the licensed champion.",
        ELH: "The last team faces the eligible champion in a best-of-seven series.",
        LIIGA: "The champion goes up and the last team goes down.",
      }[p.upper];
  const pool = directoryClubs(g, p.lower);
  const approved = pool.filter((c) => eligible(g, c.id));
  const history = g.pyramid?.history;
  return (
    <section className="dv-rules">
      <ArrowUpDown aria-hidden="true" size={20} />
      <div>
        <strong>
          {a} ↔ {b}{p.upper==="SHL"&&" ↔ Hockeyettan ↔ Hockeytvåan"}{p.upper==="DEL"&&" ↔ Oberliga"}
        </strong>
        <p>{rule}</p>
        {approved.length < pool.length && (
          <small>
            {"Eligible for promotion"} ·{" "}
            <span translate="no">{approved.map((c) => c.id).join(" · ")}</span>
          </small>
        )}
      </div>
      {!!history?.length && (
        <details>
          <summary>{ru ? "История переходов" : "Division history"}</summary>
          {history.map((h) => (
            <p key={h.year}>
              {h.year}/{(h.year + 1) % 100}　↑ {h.up.join(", ") || "—"}　↓{" "}
              {h.down.join(", ") || "—"}{" "}
              {h.outside.length ? " · III " + h.outside.join(", ") : ""}
            </p>
          ))}
        </details>
      )}
    </section>
  );
}

export default function DivisionRace({
  game: g,
  edit,
}: {
  game: Game;
  edit: (fn: (game: Game) => void) => void;
}) {
  const [watch, setWatch] = useState(false);
  const p = g.pyramid,
    d = p?.current,
    ru = g.language === "ru";
  if (!d || !p) return null;
  const teams = promotionTeams(g);
  const f = d.pending;
  const own = nextDivision(p, g.user);
  const name = (id: typeof p.upper | typeof p.lower | "HET" | "OBER" | "HTV") =>
    id === "MESTIS" ? "Liiga II" : leagues[id].en;
  const title = (stage: string) =>
    stage === "playout" ? (ru?"Серия за сохранение места":"Playdown") : stage === "survival"
      ? "Relegation playoff"
      : stage === "qualifier"
        ? "Qualification"
        : stage === "group"
          ? "Promotion group"
          : "Promotion playoff";
  const club = (id: string) => (
    <div key={id} className={id === g.user ? "is-user" : ""}>
      <Badge id={id} />
      <span translate="no">{teams.get(id)?.name}</span>
    </div>
  );
  if (watch && f)
    return createPortal(
      <div className="matchday-window">
        <KeyMatch
          ru={ru}
          side={f.home === g.user ? 0 : 1}
          createMatch={() =>
            new SpatialMatch(
              structuredClone(promotionSheet(teams.get(f.home)!,teams.get(f.away)!,g.year)),
              structuredClone(promotionSheet(teams.get(f.away)!,teams.get(f.home)!,g.year)),
              (d.seed + d.games.length) >>> 0,
              f.stage !== "group",
              { presentation: true, openingDraw: true, clockRate: 2 },
            )
          }
          finishLabel={ru ? "Итоги сезона" : "Season in review"}
          again={(m) => {
            if (!m.done) return;
            edit((current) => advancePromotion(current, "one", m.result));
            setWatch(false);
          }}
        />
      </div>,
      document.body,
    );
  const games = f
    ? d.games.filter(
        (m) => m.stage === f.stage && (f.stage==="group"?[m.home,m.away].includes(g.user):[f.home,f.away].includes(m.home)&&[f.home,f.away].includes(m.away)),
      )
    : [];
  const series = new Map<
    string,
    { stage: string; a: string; b: string; wins: number[] }
  >();
  for (const m of d.games) {
    if (m.stage === "group") continue;
    const key = [m.stage, ...[m.home, m.away].sort()].join("-");
    const s = series.get(key) ?? {
      stage: m.stage,
      a: m.home,
      b: m.away,
      wins: [0, 0],
    };
    const winner = m.goals[0] > m.goals[1] ? m.home : m.away;
    s.wins[winner === s.a ? 0 : 1]++;
    series.set(key, s);
  }
  const wins = games.filter(
    (m) => (m.goals[0] > m.goals[1] ? m.home : m.away) === g.user,
  ).length;
  return (
    <section className="dv-review">
      <header>
        <ArrowUpDown size={20} />
        <strong>{"Promotion and relegation"}</strong>
        <span>
          {leagues[p.upper].en} ↔ {transition(g) ? "Mestis" : name(p.lower)}{d.thirdOrder&&" ↔ Hockeyettan"}{d.feeder&&" ↔ "+name(d.feeder.league)}
        </span>
      </header>
      {f ? (
        <div className="dv-next">
          <small>
            {title(f.stage)} · {ru ? "Матч" : "Game"} {games.length + 1}
            {f.stage !== "group" && (
              <>
                {" "}
                · {ru ? "Серия" : "Series"} {wins} – {games.length - wins}
              </>
            )}
          </small>
          <div>
            {club(f.home)}
            <b>vs</b>
            {club(f.away)}
          </div>
          <div className="dv-actions">
            <button className="primary" onClick={() => setWatch(true)}>
              <Play size={14} /> {ru ? "Смотреть матч" : "Watch game"}
            </button>
            <button onClick={() => edit((s) => advancePromotion(s, "one"))}>
              {ru ? "Симулировать матч" : "Simulate game"}
            </button>
            <button onClick={() => edit((s) => advancePromotion(s, "all"))}>
              {"Simulate all"}
            </button>
          </div>
        </div>
      ) : (
        <>
          {!!d.playOut?.length&&<>
            <strong>{ru?"Проиграли серии за сохранение места":"Playdown losses"}</strong>
            {d.playOut.map(club)}
            {d.promoted?.length ? <>
              <strong>{ru?"Повышение из лиги":"Promoted from"} {name(d.feeder!.league)}</strong>
              {d.promoted.map(club)}
            </> : <p>{ru?"Повышение не утверждено. Клуб сохраняет место.":"No promotion was approved. The club retains its place."}</p>}
          </>}
          {d.unlicensed && (
            <p>
              <Badge id={d.unlicensed} /> {"Not eligible for promotion"}
            </p>
          )}
          <div className="dv-results">
            <article>
              <h4>
                <ArrowUp size={16} /> {"Promoted"}
              </h4>
              {d.up.length ? d.up.map(club) : "—"}{d.thirdChampion&&club(d.thirdChampion)}
            </article>
            <article>
              <h4>
                <ArrowDown size={16} /> {"Relegated"}
              </h4>
              {d.down.length ? d.down.map(club) : "—"}{d.thirdLoser&&club(d.thirdLoser)}
            </article>
            {d.outside.length > 0 && (
              <article>
                <h4>III · Mestis</h4>
                {d.outside.map(club)}
              </article>
            )}
          </div>
          {own ? (
            <p>
              <Badge id={g.user} /> {ru ? "Следующий сезон" : "Next season"} ·{" "}
              <strong>{name(own)}</strong>
            </p>
          ) : (
            <label>
              {
                "Your club is now in tier three. Choose a new club to continue in tier two."
              }
              <select
                value={d.job ?? ""}
                onChange={(e) => {
                  const job = e.target.value;
                  edit((s) => {
                    s.pyramid!.current!.job = job;
                  });
                }}
              >
                <option value="" disabled>
                  —
                </option>
                {d.lowerOrder
                  .filter((id) => !d.outside.includes(id))
                  .map((id) => (
                    <option key={id} value={id}>
                      {teams.get(id)?.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
        </>
      )}
      {[...series.entries()]
        .filter(([, s]) => s.wins.includes(4))
        .map(([key, s]) => (
          <div className="dv-complete" key={key}>
            <small>{title(s.stage)}</small>
            <Badge id={s.a} />
            <strong>{s.wins.join(" – ")}</strong>
            <Badge id={s.b} />
          </div>
        ))}
      {d.group && (
        <div className="dv-pool">
          {d.group.map((t, i) => (
            <div key={t.id}>
              <span>#{i + 1}</span>
              <Badge id={t.id} />
              <span>
                {t.gf} – {t.ga}
              </span>
              <strong>
                {t.pts} {ru ? "очк." : "pts"}
              </strong>
            </div>
          ))}
        </div>
      )}
      {!!d.games.length && (
        <details>
          <summary>
            {ru ? "Результаты матчей" : "Game results"} · {d.games.length}
          </summary>
          <div className="dv-log">
            {d.games.map((m, i) => (
              <div key={i}>
                <small>{title(m.stage)}</small>
                <Badge id={m.home} />
                <strong>
                  {m.goals.join(" – ")}
                  {m.ot ? " OT" : ""}
                </strong>
                <Badge id={m.away} />
              </div>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
