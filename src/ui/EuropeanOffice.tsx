import {funds} from "../engine/europePay";
import { useState } from "react";
import { ArrowRightLeft, GraduationCap, Globe2 } from "lucide-react";
import {
  levels,
  draftWatch,
  firstWage,
  youthAction,
  type Level,
} from "../engine/academy";
import {
  agreeLoan,
  currentLoans,
  loanQuote,
  loanLabel,
  loanMonths,
  loanGames,
  recallAllowed,
  recallLoan,
} from "../engine/loans";
import {
  homeNation,
  isImport,
  sheetFor,annualRoster,seasonPlaces,importOnReserve,
  slotCost,
} from "../engine/registration";
import { closedForSeason } from "../engine/leagueMarket";
import { tx } from "../engine/text";
import type { Game, Player, Team } from "../engine/types";
import {clubPlacement,placements} from "../data/club-deals";
import {openingNhlRecord} from "../engine/nhlReserve";
import { PlayerPortrait } from "./PlayerCard";
import { Crest } from "./components";
type Props = { game: Game; edit: (fn: (g: Game) => void) => void };
const tr = (g: Game) => (a: string, b: string) => tx(g, a, b);
const cash = (n: number) => funds(n,true);
export function LicenceList({ game: g, team: t }: { game: Game; team: Team }) {
  const l = tr(g),
    s = sheetFor(t, g.year),
    r = s.rule;
  const imports = t.players.filter((p) => isImport(t, p));
  const played = s.selected.filter((p) => isImport(t, p));
  const left = s.original.filter((p) => s.excluded.has(p.id) && !p.injury);
  return (
    <>
      {r.domesticSkaters&&<>
        <dt>{l("Польские полевые игроки","Polish skaters")}</dt>
        <dd>{r.domesticSkaters}% · {l("минимум вратарей с паспортом Польши","minimum Polish goalies")} {2-(r.goalies??0)}</dd>
      </>}
      {t.competition === "NL" && (
        <>
          <dt>{l("Местные игроки", "Swiss players")}</dt>
          <dd>
            {g.year + 1}-02-01 ·{" "}
            {l("Один переход за сезон", "One domestic transfer per season")}
          </dd>
        </>
      )}
      {(t.competition === "METAL" || t.competition === "DIV1") && (
        <>
          <dt>
            {l("Баланс переходов, старше 20 лет", "Net arrivals over age 20")}
          </dt>
          <dd>
            {t.movement?.year === g.year ? t.movement.net : 0} / 5 · 01.10 –
            31.01 · {l("модель", "model")}
          </dd>
        </>
      )}
      {t.competition === "NED" && (
        <>
          <dt>{l("Нидерланды", "Netherlands")}</dt>
          <dd>
            {l(
              "Переходы до 01.09, международные до 01.10. Драфт отказов 01–14.09 и 07–14.11.",
              "Domestic to Sep 1, international to Oct 1. Waivers Sep 1–14 and Nov 7–14.",
            )}
          </dd>
        </>
      )}
      <dt>
        {l("Легионеры", "Imports")} · {homeNation(t)}
      </dt>
      <dd>
        {r.match !== undefined
          ? s.used +
            " / " +
            r.match +
            " " +
            (r.basis === "points"
              ? l("баллов в протоколе", "sheet points")
              : l("на матч", "per game"))
          : r.local
            ? t.players.length -
              imports.length +
              " / " +
              r.local +
              " " +
              l("местных, минимум", "locals required")
            : played.length +
              " · " +
              l("Жёсткий лимит не применяется", "No hard cap applied")}
        {r.registered
          ? " · " +
            imports.filter(
              (p) =>
                !importOnReserve(t,p),
            ).length +
            " / " +
            r.registered +
            " " +
            l("в заявке", "registered")
          : ""}
        {r.season
          ? " · " +
            s.last.length +
            " / " +
            r.season +
            " " +
            l("за сезон", "season licences")
          : ""}
        {r.goalies !== undefined
          ? " · " +
            l("вратари", "goalies") +
            " " +
            played.filter((x) => x.pos === "G").length +
            " / " +
            r.goalies
          : ""}
      </dd>
      {seasonPlaces(t)&&<>
        <dt>{l("Сезонная заявка","Season roster")}</dt>
        <dd>{annualRoster(t,g.year).size} / {seasonPlaces(t)} · {t.competition==="ICE"
          ?l("местные U24 не занимают место","domestic U24s exempt")
          :l("включая выбывших","includes departures")}</dd>
      </>}
      {t.competition==="ICE"&&<><dt>{l("Легионеры внутри ICE","Imports within ICE")}</dt><dd>30.12.{g.year}</dd></>}
      {r.youth && (
        <>
          <dt>{l("Местная молодёжь", "Domestic youth")}</dt>
          <dd>{t.competition==="OBER"?r.youth+" × U23":t.competition==="DEL"?"2 × U23 (1 × U24*)":t.competition==="DEL2"?"1 × U21":t.competition === "ALPS" ? "1 × U20 + 3 × U22" : t.competition==="ERSTE"?"1 × U21 + 2 × U24":"2 × U24"}</dd>
        </>
      )}
      {t.competition==="DEL"&&<dd>{l("* В клубе с начала прошлого сезона как U23","* Eligible as U23 here since last season’s opening day")}</dd>}
      {t.competition==="OBER"&&<><dt>DEB · Oberliga-Pool</dt><dd>{l("Три легионера в одном матче","Three imports in the same game")} · €5,000</dd></>}
      <dt>{l("Статус игрока", "Player status")}</dt>
      <dd>
        {r.basis === "points"
          ? "U20 · 1 / U22 · 2 / 22+ · 4"
          : r.basis === "trained"
            ? l("Местная подготовка", "Homegrown status")
            : l("Гражданство", "Nationality")}
        {" · "}
        {l(
          "При неполных данных статус оценочный.",
          "Estimated where data is missing.",
        )}
        {r.evidence === "template" &&
          l(
            " Лимит по образцу предыдущих регламентов.",
            " Model based on prior regulations.",
          )}
        {t.competition === "ELH" &&
          l(
            " Квота носит рекомендательный характер.",
            " The import guideline is advisory.",
          )}
        {r.evidence === "unconfirmed" &&
          l(" Актуальная квота не подтверждена.", " Current quota unverified.")}
      </dd>
      {!!left.length && (
        <>
          <dt>{l("Вне протокола", "Projected scratches")}</dt>
          <dd>{left.map((p) => p.name).join(" · ")}</dd>
        </>
      )}
    </>
  );
}
export function registrationSummary(g: Game, t: Team, p: Player) {
  const r = sheetFor(t, g.year);
  const l = tr(g),
    cost = slotCost(t, p, g.year);
  return [
    cost
      ? l("Легионер", "Import") + (cost > 1 ? " × " + cost : "")
      : l("Местный", "Domestic"),
    r.rule.match !== undefined
      ? l("Матч", "Match") + " " + r.used + "/" + r.rule.match
      : null,
    r.rule.season
      ? l("Сезон", "Season") + " " + r.last.length + "/" + r.rule.season
      : null,
  ]
    .filter(Boolean)
    .join(" · ");
}
export function LoanOffice({ game: g, edit }: Props) {
  const t = g.teams.find((x) => x.id === g.user)!,
    l = tr(g);
  const [out, send] = useState(false),
    [club, setClub] = useState(""),
    [id, setId] = useState(""),
    [share, setShare] = useState(75),
    [term, setTerm] = useState(0);
  const teams = g.teams.filter((x) => x !== t);
  const partner = teams.find((x) => x.id === club) ?? teams[0];
  const duration = new Intl.NumberFormat(g.language ?? "ru", { style: "unit", unit: "month", unitDisplay: "long" });
  const [from, to] = out ? [t, partner] : [partner, t];
  const list = [...from.players, ...(from.farm ?? [])]
    .map((p) => ({ p, q: loanQuote(g, from, to, p, share, term) }))
    .sort(
      (a, b) => Number(!!a.q.issue) - Number(!!b.q.issue) || b.p.ovr - a.p.ovr,
    );
  const { p, q } = list.find((x) => x.p.id === id) ?? list[0];
  const active = currentLoans(g).sort(
    (a, b) =>
      Number([b.deal.parent, b.t.id].includes(g.user)) -
      Number([a.deal.parent, a.t.id].includes(g.user)),
  );
  const hosts=g.teams.flatMap(team=>[...team.players,...team.farm??[]].flatMap(skater=>{
    if(skater.loan||skater.firstPaidSeason!==undefined)return [];
    const record=openingNhlRecord(skater);
    const deal=clubPlacement(skater,g.year);
    const parent=deal?.parent??(record?.loanThrough&&record.loanThrough>g.year?record.team:undefined);
    return parent||deal?[{skater:{id:skater.id,name:skater.name},parent:parent??"",reported:!!deal?.reported,host:deal?.host??team.id,end:deal?2027:record!.loanThrough!}]:[];
  }));
  if(g.year===2026&&g.competition==="SHL")for(const [id,hostId,name] of placements){
    if(!hosts.some(x=>x.skater.id===id))hosts.push({skater:{id,name},parent:id.split("-")[2],host:hostId.split("-")[2],end:2027,reported:false});
  }
  return (
    <section className="eu-office eu-loans">
      <div className="eu-bar">
        <ArrowRightLeft size={20} />
        <h2>{l("Аренда", "Loans")}</h2>
        {[false, true].map((x) => (
          <button
            key={String(x)}
            aria-pressed={x === out}
            onClick={() => {
              send(x);
              setId("");
            }}
          >
            {x ? l("Отдать", "Loan out") : l("Взять", "Bring in")}
          </button>
        ))}
      </div>
      <div className="eu-controls">
        <label>
          {l("Клуб", "Club")}
          <select
            value={partner.id}
            onChange={(e) => {
              setClub(e.target.value);
              if (!out) setId("");
            }}
          >
            {teams.map((x) => (
              <option key={x.id} value={x.id}>
                {x.city} · {x.id}
              </option>
            ))}
          </select>
        </label>
        <label>
          {l("Игрок", "Player")}
          <select value={p.id} onChange={(e) => setId(e.target.value)}>
            {list.map(({ p: x, q: z }) => (
              <option key={x.id} value={x.id}>
                {z.issue ? "– " : "✓ "}
                {x.name} · {x.pos} · {x.ovr} OVR{z.active ? "" : " · B"}
              </option>
            ))}
          </select>
        </label>
        <label>
          {l("Срок", "Duration")}
          <select value={term} onChange={(e) => setTerm(+e.target.value)}>
            <option value="0">{l("До конца сезона", "Season end")}</option>
            {loanMonths.map((x) => (
              <option key={x} value={x}>
                {duration.format(x)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {to.id} · {l("доля зарплаты", "wage share")}
          <select value={share} onChange={(e) => setShare(+e.target.value)}>
            {[50, 75, 100].map((x) => (
              <option value={x} key={x}>
                {x}%
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="dr-loan-pair">
        <div><Crest team={from} size={40}/><span><small>{l("Права на игрока","Parent club")}</small><b>{from.name}</b></span><strong>{cash(q.owner)}</strong></div>
        <div><Crest team={to} size={40}/><span><small>{l("Арендатор","Loan club")} · {share}%</small><b>{to.name}</b></span><strong>{cash(q.borrower)}</strong></div>
      </div>
      <div className="eu-feature">
        <PlayerPortrait player={p} size={64}/>
        <div>
          <b>
            {p.name} · {p.pos}
          </b>
          <small>
            {p.age} · {p.ovr} OVR · {to.id} · {l("В очереди на позицию","Depth rank")} {p.pos} #{q.depth+1} ·{" "}
            {registrationSummary(g, to, p)}
          </small>
          <small>{loanLabel(g, q)} · {l("Минимальная доля","Minimum share")} {q.minimum}% {q.cover&&" · "+l("Замена","Cover")+" · "+q.cover.name}</small>
          <small className={q.issue ? "eu-warning" : ""}>
            {q.issue ||
              l(
                "Клуб и агент согласны. Контракт сохраняется.",
                "Club and agent agree. Parent contract stays in force.",
              )}
          </small>
        </div>
        <button
          className="eu-sign"
          disabled={!!q.issue}
          onClick={() =>
            edit((d) => agreeLoan(d, from.id, to.id, p.id, share, term))
          }
        >
          {l("Оформить аренду", "Confirm loan")}
        </button>
      </div>
      <details
        open={active.some((x) => x.deal.parent === g.user || x.t.id === g.user)||hosts.some(x=>x.parent===g.user||x.host===g.user)}
      >
        <summary>
          {l("Действующие аренды", "Active loans")} · {active.length+hosts.length}
        </summary>
        <p>
          {l(
            "По арендам, оформленным в карьере, игрока можно отозвать до дедлайна после трёх туров, если он сыграл меньше половины матчей.",
            "For loans agreed during your career, recall is possible before the deadline after three rounds if the player appeared in fewer than half the games.",
          )}
        </p>
        {hosts.some(h=>h.reported)&&<p>{l("Если в заявке указана аренда без срока, переговоры закрыты до конца сезона. Владельца контракта можно уточнить только по заявлению клуба.","When a loan has no published end date, talks are locked for the season. A second registration alone does not confirm who owns the contract.")}</p>}
        {hosts.map(({skater,parent,host,end,reported})=><div key={skater.id} className="eu-item">
          <strong>{skater.name}</strong>
          <span>{reported?l("Арендатор","Loan club")+" · "+host:parent+" → "+host}</span>
          <span>{reported?l("Сезон","Season"):l("До конца сезона","Through")} {end-1}/{String(end).slice(-2)}</span>
          <span>{l("Новый контракт недоступен","Signing locked")}</span>
        </div>)}
        {active.map(({ p: x, t: b, deal: d }) => (
          <div key={x.id} className="eu-item">
            <strong>{x.name}</strong>
            <span>
              {d.parent} → {b.id} · {d.share}%
            </span>
            <span>
              {loanGames(x)} GP ·{" "}
              {loanLabel(g, d)}
            </span>
            {d.parent === g.user && (
              <button
                disabled={!recallAllowed(g, x)}
                onClick={() => edit((draft) => recallLoan(draft, x.id))}
              >
                {l("Отозвать", "Recall")}
              </button>
            )}
          </div>
        ))}
      </details>
    </section>
  );
}
function seniorTime(seconds:number,games:number){
  if(!games)return "—";
  const avg=Math.round(seconds/games);
  return Math.floor(avg/60)+":"+String(avg%60).padStart(2,"0");
}
export function YouthHub({ game: g, edit }: Props) {
  const [level, setLevel] = useState<Level | 0>(20),
    [id, setId] = useState(""),
    [confirm, setConfirm] = useState(false);
  const t = g.teams.find((x) => x.id === g.user)!,
    l = tr(g),
    s = t.school;
  if (!s) return null;
  const roster = s.players
    .filter((p) => p.level === level)
    .sort((a, b) => b.ovr - a.ovr || b.potential - a.potential);
  const p = roster.find((x) => x.id === id) ?? roster[0];
  const act = (action: Parameters<typeof youthAction>[2]) => {
    setConfirm(false);
    edit((d) => youthAction(d, p.id, action));
  };
  const spots = 3 + (g.operations?.levels.academy ?? 0);
  const used = s.players.filter((x) => x.focus).length;
  const points = level
    ? g.teams
        .map((x) => ({ x, stat: x.school!.table[level] }))
        .sort(
          (a, b) =>
            b.stat.pts - a.stat.pts ||
            b.stat.gf - b.stat.ga - a.stat.gf + a.stat.ga,
        )
    : [];
  const results = (g.europeanDraft ?? [])
    .slice()
    .sort((a, b) => b.year - a.year || a.pick - b.pick);
  return (
    <section className="eu-office eu-school">
      <div className="eu-bar">
        <GraduationCap size={24} />
        <h2>{l("Школа клуба", "Club academy")}</h2>
        {[...levels, 0 as const].map((x) => (
          <button
            key={x}
            aria-pressed={x === level}
            onClick={() => {
              setLevel(x);
              setConfirm(false);
              setId("");
            }}
          >
            {x ? "U" + x : "NHL Draft"}
          </button>
        ))}
      </div>
      {level && p ? (
        <div className="eu-split">
          <div>
            <div className="eu-bar">
              <b>
                U{level} · {roster.length}
              </b>
              <span>
                {l("Место", "Rank")} #
                {points.findIndex((row) => row.x.id === t.id) + 1} ·{" "}
                {s.table[level].gp} GP · {s.table[level].pts} PTS
              </span>
            </div>
            <div className="eu-list" key={level}>
              <table>
                <thead>
                  <tr>
                    {[
                      l("Игрок", "Player"),
                      l("Лет", "Age"),
                      "OVR",
                      "POT",
                      "GP",
                      "G / A · SV%",
                      l("Основа","Senior")+" · GP / TOI",
                    ].map((x) => (
                      <th key={x}>{x}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {roster.map((x) => (
                    <tr
                      key={x.id}
                      aria-selected={x === p}
                      onClick={() => {
                        setId(x.id);
                        setConfirm(false);
                      }}
                    >
                      <td>
                        <button>
                          {x.pos} · {x.name}
                          {x.focus ? " ✦" : ""}
                        </button>
                      </td>
                      <td>{x.age}</td>
                      <td>
                        {x.ovr}
                        {x.improved > 0 && <sup> +{x.improved}</sup>}
                      </td>
                      <td>{x.potential}</td>
                      <td>{x.gp}</td>
                      <td>
                        {x.pos === "G"
                          ? x.sa
                            ? ((1 - x.ga / x.sa) * 100).toFixed(1) + "%"
                            : "—"
                          : x.g + " / " + x.a}
                      </td>
                      <td>{x.seniorAppearances?x.seniorAppearances+" · "+seniorTime(x.seniorSeconds??0,x.seniorAppearances):"—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <details>
              <summary>
                {l("Таблица", "Standings")} · U{level}
              </summary>
              {points.map(({ x, stat }, i) => (
                <div className="eu-item" key={x.id}>
                  <strong>
                    {i + 1}. {x.name}
                  </strong>
                  <span>
                    {stat.gp} GP · {stat.gf}–{stat.ga}
                  </span>
                  <b>{stat.pts} PTS</b>
                </div>
              ))}
            </details>
          </div>
          <aside className="eu-side">
            <Crest team={t} size={57} />
            <h3>{p.name}</h3>
            <small>
              {p.nation} · {p.pos} · {p.birthDate}
              {p.nhlRights
                ? " · NHL " + p.nhlRights.nhl + " #" + p.nhlRights.pick
                : ""}
            </small>
            {!!p.seniorGames && (
              <small>
                {l("Вызовы в основу", "Senior call-ups")} · {p.seniorGames}
                {p.seniorAppearances!==undefined&&<> · {p.seniorAppearances} GP · {seniorTime(p.seniorSeconds??0,p.seniorAppearances)} TOI/GP</>}
              </small>
            )}
            <label>
              {l("Индивидуальная работа", "Individual coaching")} · {used} /{" "}
              {spots}
              <select
                value={p.focus ?? "normal"}
                onChange={(e) =>
                  act(e.target.value as Parameters<typeof act>[0])
                }
              >
                <option value="normal">
                  {l("Общая программа", "Team programme")}
                </option>
                <option disabled={!p.focus && used >= spots} value="speed">
                  {p.pos === "G"
                    ? l("Рефлексы", "Reflexes")
                    : l("Катание", "Skating")}
                </option>
                <option disabled={!p.focus && used >= spots} value="skill">
                  {p.pos === "G"
                    ? l("Ловушка", "Glove")
                    : l("Передачи", "Passing")}
                </option>
                <option disabled={!p.focus && used >= spots} value="defence">
                  {l("Выбор позиции", "Positioning")}
                </option>
              </select>
            </label>
            {level < 20 && (
              <button disabled={p.age !== level - 1} onClick={() => act("up")}>
                {l("Перевести в ", "Move up to ")}U{level + 2}
              </button>
            )}
            <p>
              {l(
                "Игровая практика и тренировки влияют на рост. В 20 лет лучшие выпускники получат контракты в резерве.",
                "Games and training drive development. Top graduates earn reserve deals at 20.",
              )}
            </p>
            <button
              className="eu-sign"
              disabled={
                p.age < 16 ||
                closedForSeason(g) ||
                g.phase !== "regular" ||
                (t.farm ?? []).length >= 50
              }
              onClick={() => (confirm ? act("contract") : setConfirm(true))}
            >
              {p.age < 16
                ? l("Контракт с 16 лет", "Contract from age 16")
                : confirm
                  ? l("Подписать в резерв", "Confirm reserve signing")
                  : l("Первый контракт", "First contract")}{" "}
              · 3 × {cash(firstWage(p,g.competition!))}
            </button>
            {confirm && (
              <button onClick={() => setConfirm(false)}>
                {l("Отмена", "Cancel")}
              </button>
            )}
            {!!s.last?.length && (
              <small>
                {l("Выпуск", "Graduates")} · {s.last.join(", ")}
              </small>
            )}
          </aside>
        </div>
      ) : !level ? (
        <div>
          <p>
            <Globe2 size={15} />{" "}
            {l(
              "В год драфта игроку должно исполниться 18 лет к 15 сентября. Выбор в НХЛ сохраняет действующий контракт.",
              "Players must turn 18 by September 15 of the draft year. A pick does not end a European contract.",
            )}
          </p>
          <div className="eu-split">
            <div>
              <h3>
                {l("На радаре", "On the radar")} · {g.year + 1}
              </h3>
              <div className="eu-list">
                {draftWatch(g)
                  .filter((x) => x.score >= 58 || x.t.id === g.user)
                  .map(({ p: x, t: y, playingClub, round, stats }) => (
                    <div
                      key={x.id}
                      className="eu-item"
                      aria-selected={y.id === g.user}
                    >
                      <strong>{x.name}</strong>
                      <span>
                        {y.id}{playingClub.id!==y.id?" → "+playingClub.id:""} · {x.pos} · {"level" in x ? "U"+x.level:x.age} · {stats.gp} GP · {x.pos==="G" ? (stats.sa?((1-stats.ga/stats.sa)*100).toFixed(1)+" SV%":"—"):(stats.g+stats.a)+" PTS"}
                      </span>
                      <b>{x.ovr} OVR · {round?l("Раунд","Round")+" "+round:l("Под вопросом","Long shot")}</b>
                    </div>
                  ))}
              </div>
            </div>
            <div>
              <h3>{l("Выбраны на драфте", "Drafted")}</h3>
              <div className="eu-list">
                {!results.length && (
                  <p>
                    {l(
                      "Итоги появятся после плей-офф.",
                      "Results appear after the playoffs.",
                    )}
                  </p>
                )}
                {results.map((x) => (
                  <div
                    className="eu-item"
                    key={x.playerId}
                    aria-selected={x.club === g.user}
                  >
                    <strong>
                      {x.name} · {x.club}
                    </strong>
                    <span>
                      {x.year} · {x.nhl}
                    </span>
                    <b>#{x.pick}</b>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <p>{l("Состав пуст", "Empty roster")}</p>
      )}
    </section>
  );
}
