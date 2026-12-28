import Discussion from "./Discussion";
import {roundTable} from "../engine/interviews/branching";
import {interviewSlot,completeInterview} from "../engine/press";
import { ClubStudio } from "./ClubStudio";
import { useState, useRef, useEffect } from "react";
import {
  CheckCircle2,
  Mic2,
  MessageCircle,
  Eye,
  EyeOff,
  CornerDownRight,
  ArrowUpRight,
} from "lucide-react";
import {
  answerPressQuestion,
  buildPressConference,
  pressAppearanceText,
  pressAppearances,
  pressConferenceComplete,
  pressConferenceTotals,
  type PressAnswer,
  type PressType,
} from "../engine/press";
import { dialogueLang, quote } from "../engine/dialogueText";
import { mediaPledgeFor } from "../engine/mediaPledge";
import {
  metThisRound,
  recentRemark,
  mediaPact,
  pactDelta,
} from "../engine/mediaMemory";
import { intlLocale } from "../i18n/locales";
import { extraQuestion } from "../engine/pressOvertime";
import { PledgeCard } from "./PledgeCard";
import { Crest } from "./components";
import { portraitUrl } from "./portrait";
import type { Game, PressAppearance, Player } from "../engine/types";

const topics: Record<string, [string, string]> = {
  "follow-up": ["Уточнение", "Follow-up"],
  "extra-attacker": ["Шестой полевой", "Extra attacker"],
  retrieval: ["Вход в зону", "Entries"],
  pledge: ["Публичная цель", "On the record"],
  accountability: ["Проверка обещания", "On the record"],
  opponent: ["Соперник", "Opponent"],
  rivalry: ["Дерби", "Rivalry"],
  streak: ["Серия команды", "Team form"],
  injury: ["Лазарет", "Injuries"],
  "star-form": ["Форма лидеров", "Player form"],
  goalie: ["Вратарская бригада", "Goaltending"],
  standings: ["Турнирное положение", "Standings"],
  series: ["Серия плей-офф", "Playoff series"],
  preseason: ["Предсезонка", "Training camp"],
  message: ["Обращение к команде", "Team message"],
  result: ["Итог игры", "Game result"],
  hero: ["Игрок матча", "Player of the game"],
  rest: ["Два матча за два дня", "Back-to-back games"],
  rematch: ["Повторная встреча", "Rematch"],
  shootout: ["Буллиты", "Shootout"],
  "clean-sheet": ["Игра на ноль", "Shutout"],
  finishing: ["Завершение атак", "Finishing chances"],
  discipline: ["Дисциплина", "Discipline"],
  spotlight: ["Уточняющий вопрос", "Follow-up"],
  struggler: ["Текущая форма", "Current form"],
  "special-teams": ["Спецбригады", "Special teams"],
};
const signed = (value: number) => (value > 0 ? "+" + value : String(value));
function initials(name: string) {
  return name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2);
}
export function shortDate(game: Game, day: string) {
  if (!day || !Number.isFinite(Date.parse(day))) return day;
  return new Date(day + "T12:00:00Z").toLocaleDateString(
    intlLocale(game.language),
    { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" },
  );
}
export function PressEffects({
  answer,
  ru,
}: {
  answer: Pick<
    PressAnswer,
    "fan" | "board" | "morale" | "playerName" | "playerMorale"
  >;
  ru: boolean;
}) {
  const values: [string, number][] = [
    [ru ? "Фанаты" : "Fans", answer.fan],
    [ru ? "Руководство" : "Board", answer.board],
    [ru ? "Раздевалка" : "Room", answer.morale],
  ];
  if (answer.playerName)
    values.push([answer.playerName, answer.playerMorale ?? 0]);
  return (
    <span className="mic-effects">
      {values
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <span key={k} className={v > 0 ? "gain" : "loss"}>
            {k} <strong>{signed(v)}</strong>
          </span>
        ))}
      {values.every(([, v]) => !v) && (
        <span>{ru ? "Без изменений" : "No change"}</span>
      )}
    </span>
  );
}
export function RecordLine({
  game,
  entry: e,
}: {
  game: Game;
  entry: PressAppearance;
}) {
  const ru = game.language === "ru",
    x = pressAppearanceText(e, game.language);
  const name =
    e.playerName ??
    (e.playerId &&
      game.teams
        .find((t) => t.id === game.user)
        ?.players.find((p) => p.id === e.playerId)?.name);
  return (
    <article className="mic-record">
      {x.question && (
        <>
          <small translate="no">
            {x.journalist} · {x.outlet}
          </small>
          {e.discussion && <div className="deep-log">{roundTable("press",e.discussion,e.discussion.choices).lines.slice(0,4)
            .map((l,i)=>i%2?<p key={i}>{l[dialogueLang(game.language)]}</p>:<strong key={i}>{l[dialogueLang(game.language)]}</strong>)}</div>}
          <strong>{x.question}</strong>
        </>
      )}
      <p>{e.skipped ? x.headline : quote(x.headline, game.language)}</p>
      {x.reaction && <p className="mic-muted">{x.reaction}</p>}
      {e.privatePact && (
        <p className="mic-pact">
          {"Keep criticism private"} ·{" "}
          {e.privatePact === "kept"
            ? "Delivered"
            : e.privatePact === "broken"
              ? "Missed"
              : e.pactYear === game.year
                ? "Active"
                : "Expired"}
        </p>
      )}
      {e.relationshipDelta !== undefined && (
        <p className="mic-pact">
          {name} · {"Relationship"} {signed(e.relationshipDelta)}
        </p>
      )}
      {e.pledge ? (
        <PledgeCard promise={e.pledge} ru={ru} />
      ) : (
        <PressEffects
          answer={{
            fan: e.fanDelta,
            board: e.boardDelta,
            morale: e.moraleDelta,
            playerName: name,
            playerMorale: e.playerMoraleDelta,
          }}
          ru={ru}
        />
      )}
    </article>
  );
}
export default function PressConference({
  game,
  edit,
  type,
  date,
  onSpeak,
}: {
  game: Game;
  edit: (fn: (draft: Game) => void) => void;
  type: PressType;
  date: string;
  onSpeak?: (p: Player) => void;
}) {
  const ru = game.language === "ru",
    lang = dialogueLang(game.language);
  const c = buildPressConference(game, type, date);
  const entries = pressAppearances(game, date, type);
  const [extended,setExtended]=useState("");
  const slot=[game.user,date,type].join("/");
  const extra=extraQuestion(game,c,entries);
  if(extra&&extended===slot)c.questions.push(extra);
  const done = pressConferenceComplete(game, c);
  const current = done
    ? undefined
    : c.questions.find((q) => !entries.some((e) => e.questionId === q.id));
  const totals = pressConferenceTotals(game, c);
  const team = game.teams.find((t) => t.id === game.user)!;
  const opp = game.teams.find((t) => t.id === c.opponentId);
  const pledge = opp && mediaPledgeFor(game, date, opp.id)?.pledge;
  const match = type === "post-match" ? game.last : undefined;
  const side = match?.home === team.id ? 0 : 1;
  const [hints, setHints] = useState(true);
  const focus = useRef<HTMLDivElement>(null),
    sent = useRef(false);
  useEffect(() => {
    if (!sent.current) return;
    sent.current = false;
    const node = focus.current;
    if (!node) return;
    node.focus({ preventScroll: true });
    const box = node.getBoundingClientRect();
    if (box.top < 60 || box.bottom > window.innerHeight - 82)
      node.scrollIntoView?.({ block: "start", behavior: "instant" });
  }, [current?.id, date, type]);
  const answer = (id: string) => {
    if (!current || sent.current) return;
    sent.current = true;
    edit((draft) => {
      const session=buildPressConference(draft,type,date);
      if(current===extra){
        const next=extraQuestion(draft,session,pressAppearances(draft,date,type));
        if(!next)return;
        session.questions.push(next);
      }
      answerPressQuestion(draft,session,current.id,id);
    });
  };
  const people = team.players.filter(
    (p) =>
      entries.some((e) => e.playerId === p.id && e.playerMoraleDelta) &&
      !metThisRound(game, p) &&
      recentRemark(game, p),
  );
  const previous = entries[0] && pressAppearanceText(entries[0], game.language);
  const pact = current?.answers.find(
    (a) => a.playerId && a.playerMorale && mediaPact(game, a.playerId),
  );
  const latest = entries.find((x) => x.relationshipDelta !== undefined);
  const pactMessage = latest ? (
    <div className="mic-pact" role="status">
      {latest.playerName} · {"Relationship"}{" "}
      {signed(latest.relationshipDelta ?? 0)}
    </div>
  ) : null;
  const skipped = entries.some((e) => e.skipped);
  const interview=done&&!skipped?interviewSlot(game,c):undefined;
  return (
    <div className="mic-stage">
      <ClubStudio press team={team} />
      <header className="mic-header">
        <div className="mic-match">
          <Crest team={team} size={48} />
          <div>
            <strong translate="no">{team.id}</strong>
          </div>
          <b>
            {match ? match.goals[side] + " – " + match.goals[1 - side] : "VS"}
          </b>
          {opp && (
            <>
              <strong translate="no">{opp.id}</strong>
              <Crest team={opp} size={48} />
            </>
          )}
        </div>
        <div className="mic-caption">
          <strong>
            {type === "pre-match"
              ? ru
                ? "Перед матчем"
                : "Pre-match"
              : ru
                ? "После матча"
                : "Post-match"}
          </strong>
          <time>{shortDate(game, date)}</time>
        </div>
        <div className="mic-stats">
          {match ? (
            <>
              <span>
                {ru ? "Броски" : "Shots"}
                <b>
                  {match.shots[side]} – {match.shots[1 - side]}
                </b>
              </span>
              <span>
                {ru ? "Большинство" : "Power play"}
                <b>
                  {match.pp[side]}/{match.ppo[side]} · {match.pp[1 - side]}/
                  {match.ppo[1 - side]}
                </b>
              </span>
            </>
          ) : (
            <>
              {game.fans?.[team.id] && (
                <span>
                  {ru ? "Поддержка болельщиков" : "Fan satisfaction"}
                  <b>{game.fans[team.id].happiness}%</b>
                </span>
              )}
              {game.managerEmployment && (
                <span>
                  {ru ? "Доверие руководства" : "Board confidence"}
                  <b>{game.managerEmployment.confidence}%</b>
                </span>
              )}
            </>
          )}
        </div>
      </header>
      {pledge && (!done || match) && <PledgeCard ru={ru} promise={pledge} />}
      {current && (
        <div className="mic-live">
          <span>
            <Mic2 size={15} />
            {ru ? "В эфире" : "Live"}
          </span>
          <b>
            {entries.filter((e) =>
              c.questions.some((q) => q.id === e.questionId),
            ).length + 1}{" "}
            / {c.questions.length}
          </b>
          <div>
            {c.questions.map((q) => (
              <i
                key={q.id}
                data-status={
                  q === current
                    ? "now"
                    : entries.some((e) => e.questionId === q.id)
                      ? "done"
                      : "next"
                }
              />
            ))}
          </div>
          <button
            type="button"
            className="mic-hints"
            aria-pressed={hints}
            onClick={() => setHints(!hints)}
          >
            {hints ? <Eye size={16} /> : <EyeOff size={16} />}
            {"Impact preview"}
          </button>
        </div>
      )}
      <div className="mic-focus" ref={focus} tabIndex={-1}>
        {current ? (
          <section key={current.id} className="mic-turn">
            {previous?.reaction && (
              <div role="status" className="mic-reaction">
                <CornerDownRight size={17} />
                <span>{previous.reaction}</span>
              </div>
            )}
            <div className="mic-ask">
              <div className="mic-byline">
                <span className="press-avatar">
                  {initials(current.journalist.name[lang])}
                </span>
                <div>
                  <strong translate="no">{current.journalist.name[lang]}</strong>
                  <small translate="no">{current.journalist.outlet[lang]}</small>
                </div>
                <em>{topics[current.topic]?.[ru ? 0 : 1]}</em>
              </div>
              <h2>{current.text[lang]}</h2>
            </div>
            {pact && (
              <div className="mic-pact">
                {pact.playerName} · {"Keep criticism private"}
              </div>
            )}
            {pactMessage}
            <div className="presser-answers mic-answers">
              {current.answers.map((item, i) => (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => answer(item.id)}
                  data-tone={item.tone}
                >
                  <span className="mic-label">
                    <i>0{i + 1}</i>
                    <strong>{item.style[lang]}</strong>
                    <ArrowUpRight size={16} />
                  </span>
                  <span className="mic-quote">{item.line[lang]}</span>
                  {item.target ? (
                    <small>
                      {ru
                        ? "После игры · Фанаты ±2 · Совет ±1"
                        : "After the game · Fans ±2 · Board ±1"}
                      {item.target === "power" &&
                        (ru
                          ? " · Без большинства не учитывается"
                          : " · Waived without a power play")}
                    </small>
                  ) : (
                    hints && <PressEffects answer={item} ru={ru} />
                  )}
                  {hints &&
                    pact &&
                    item.playerMorale !== undefined &&
                    !!item.playerMorale &&
                    item.playerId === pact.playerId && (
                      <small>
                        {"Relationship"}{" "}
                        {signed(
                          pactDelta(game, item.playerId, item.playerMorale),
                        )}
                      </small>
                    )}
                </button>
              ))}
            </div>
          </section>
        ) : (
          <div className="mic-finish" role="status">
            <CheckCircle2 size={25} />
            <div>
              <b>
                {skipped
                  ? ru
                    ? "Пресс-конференция пропущена"
                    : "Press conference skipped"
                  : ru
                    ? "Медиа-обязательства выполнены"
                    : "Media obligations complete"}
              </b>
              {previous?.reaction && <p>{previous.reaction}</p>}
              {pactMessage}
              <PressEffects answer={totals} ru={ru} />
              {totals.players.some((p) => p.delta !== 0) && (
                <p>
                  {totals.players
                    .filter((p) => p.delta !== 0)
                    .map((p) => p.name + " " + signed(p.delta))
                    .join(" · ")}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
      {interview && <Discussion key={slot+interview.journalist.id+interview.path.scene} room="press"
        speaker={interview.journalist.name[lang]} lang={lang} path={interview.path}
        onFinish={choices=>edit(draft=>{
          const conference=buildPressConference(draft,type,date);
          completeInterview(draft,conference,choices);
        })}/>}
      {done&&extra&&<button type="button" className="mic-visit" onClick={()=>{sent.current=true;setExtended(slot)}}>
        <Mic2 size={18}/><b translate="no">{extra.journalist.name[lang]}</b>
        {ru?"Ещё один вопрос":"Take one more question"}<ArrowUpRight size={16}/>
      </button>}
      {onSpeak &&
        people.length > 0 &&
        done &&
        people.map((player) => (
          <button
            key={player.id}
            className="mic-visit"
            onClick={() => onSpeak(player)}
          >
            <img alt="" src={portraitUrl(player)} />
            <b translate="no">{player.name}</b>
            <MessageCircle size={16} />
            {"Talk in private"}
          </button>
        ))}
      {entries.length > 0 && (
        <details
          className="mic-transcript"
          key={String(done)}
          open={entries.length === 1 && done}
        >
          <summary>
            {ru ? "Стенограмма встречи" : "Conference transcript"} ·{" "}
            {entries.length}
          </summary>
          {entries
            .slice()
            .reverse()
            .map((entry, i) => (
              <RecordLine key={i} entry={entry} game={game} />
            ))}
        </details>
      )}
    </div>
  );
}
