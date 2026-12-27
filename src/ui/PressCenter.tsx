import { nextClubFixture } from "../engine/careerMatch";
import { displayText } from "../i18n/runtime";
import { useState } from "react";
import { Radio, CalendarDays, MessageCircle, CircleHelp } from "lucide-react";
import type { Game, Player, PressAppearance } from "../engine/types";
import { pressAppearanceText, pressOpponentId } from "../engine/press";
import { atClub, recentRemark, metThisRound } from "../engine/mediaMemory";
import PressConference, { RecordLine, shortDate } from "./PressConference";

type Kind = PressAppearance["type"];
export default function PressCenter({
  game,
  edit,
  onSpeak,
}: {
  game: Game;
  edit: (fn: (draft: Game) => void) => void;
  onSpeak?: (p: Player) => void;
}) {
  const ru = game.language === "ru";
  const [tab, go] = useState<Kind | "archive">(
    game.last ? "post-match" : "pre-match",
  );
  const [filter, search] = useState("");
  const type = tab === "archive" ? "pre-match" : tab;
  const date =
    (type === "post-match" ? game.last?.date : nextClubFixture(game)?.date) ??
    game.calendar?.date ??
    "";
  const opponent = pressOpponentId(game, type);
  const team = game.teams.find((t) => t.id === game.user)!;
  const history = (game.pressHistory ?? []).filter((e) => atClub(e, game));
  const promises = history.flatMap((e) => (e.pledge ? [e.pledge] : []));
  const met = promises.filter((p) => p.status === "met").length;
  const missed = promises.filter((p) => p.status === "missed").length;
  const editions = new Map<string, PressAppearance[]>();
  for (const e of history) {
    const key = e.date + e.type;
    if (!editions.has(key)) editions.set(key, []);
    editions.get(key)!.unshift(e);
  }
  const query = filter.trim().toLocaleLowerCase();
  const found = [...editions].filter(
    ([, items]) =>
      !query ||
      items.some((e) => {
        const x = pressAppearanceText(e, game.language);
        return [
          e.date,
          e.opponentId,
          game.teams.find((t) => t.id === e.opponentId)?.name,
          e.playerName,
          x.headline,
          x.question,
          displayText(x.headline),
          displayText(x.question),
          displayText(x.style),
          displayText(x.reaction),
          x.journalist,
          x.outlet,
        ]
          .join(" ")
          .toLocaleLowerCase()
          .includes(query);
      }),
  );
  const tabs = [
    ["pre-match", ru ? "Перед матчем" : "Pre-match"],
    ["post-match", ru ? "После матча" : "Post-match"],
    ["archive", ru ? "Архив" : "Archive"],
  ] as const;
  return (
    <section className="mic-center">
      <header className="mic-top">
        <div>
          <small>
            <Radio size={16} /> <span translate="no">{team.name}</span>
          </small>
          <div className="mic-title">
            <h1>{ru ? "Пресс-центр" : "Press room"}</h1>
            <details className="mic-help">
              <summary aria-label={ru ? "Справка" : "Help"}>
                <CircleHelp size={18} />
              </summary>
              <p>
                {ru
                  ? "Журналисты задают вопросы по ситуации в команде. Ответы влияют на ожидания фанатов, раздевалку, руководство и отдельных игроков."
                  : "Reporters ask about what is actually happening around the team. Your answers move fan expectations, the dressing room, the board and individual players."}
              </p>
            </details>
          </div>
        </div>
        <div className="mic-counter">
          <small>{"Public commitments"}</small>
          <div>
            <span>
              {ru ? "Выполнено" : "Delivered"} <b>{met}</b>
            </span>
            <span>
              {ru ? "Не выполнено" : "Missed"} <b>{missed}</b>
            </span>
          </div>
        </div>
      </header>
      <nav className="mic-tabs">
        {tabs.map(([k, label]) => (
          <button key={k} aria-pressed={tab === k} onClick={() => go(k)}>
            {label}
            {k === "archive" && <span>{editions.size}</span>}
          </button>
        ))}
      </nav>
      {tab === "archive" ? (
        <div className="mic-log">
          <input
            type="search"
            value={filter}
            onChange={(e) => search(e.target.value)}
            aria-label="Search interviews"
            placeholder="Search interviews"
          />
          {!found.length && (
            <p className="mic-muted">{ru ? "Нет записей" : "No entries"}</p>
          )}
          {found.map(([id, items]) => {
            const e = items[0],
              x = pressAppearanceText(e, game.language);
            const player = team.players.find(
              (p) =>
                items.some(
                  (entry) =>
                    entry.playerId === p.id && recentRemark(game, p) === entry,
                ) && !metThisRound(game, p),
            );
            return (
              <details key={id}>
                <summary>
                  <span>
                    <CalendarDays size={15} />
                    {shortDate(game, e.date)}
                  </span>
                  <strong>
                    {tabs[e.type === "pre-match" ? 0 : 1][1]}{" "}
                    {e.opponentId && " · " + e.opponentId}
                  </strong>
                  <span>{x.question || x.headline}</span>
                  <b>+</b>
                </summary>
                {items.map((item, i) => (
                  <RecordLine key={i} entry={item} game={game} />
                ))}
                {player && onSpeak && (
                  <button className="mic-visit" onClick={() => onSpeak(player)}>
                    <b>{player.name}</b>
                    <MessageCircle size={16} />
                    {"Talk in private"}
                  </button>
                )}
              </details>
            );
          })}
        </div>
      ) : opponent ? (
        <PressConference
          key={type + date}
          game={game}
          edit={edit}
          type={type}
          date={date}
          onSpeak={onSpeak}
        />
      ) : (
        <p className="mic-empty">
          {type === "post-match"
            ? ru
              ? "Сыгранных матчей пока нет — журналистам нечего обсуждать."
              : "No game has been played yet, so there is nothing to discuss."
            : ru
              ? "Ближайший соперник пока не определён."
              : "There is no upcoming opponent yet."}
        </p>
      )}
    </section>
  );
}
