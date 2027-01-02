import { evidenceLabel, styleLabel } from "../engine/playingStyle";
import {nhlNotice,nhlReserve} from "../engine/nhlReserve";
import {publishedDeal,clubPlacement} from "../data/club-deals";
import {SalaryDetail} from "./SalaryDetail";
import {worldClub} from "../engine/worldDatabase";
import {ProtectionNote} from "./TradeProtection";
import {ClauseNote} from "./ReleaseClause";
import {funds,importedPay,clubCost} from "../engine/europePay";
import {PaySource,payWords} from "./PaySource";
import { loanLabel } from "../engine/loans";
import { ScoutIntel, ScoutOrders } from "./ScoutDossier";
import { draftEstimate, isOutsideLeague, scoutReport } from "../engine/scouting";
import { internationalPoints, scoutInternationalPlayer } from "../engine/international";
import { transferAccount } from "../engine/leagueMarket";
import { ATTRIBUTE_NAMES } from "./attributeNames";
export { ATTRIBUTE_NAMES } from "./attributeNames";
import { clubTitle } from "../engine/worldRules";
import {penaltyMinutes} from "../engine/discipline";
import { honours } from "../engine/awards";
import {shootingSide} from "../engine/handedness";
import PreCareerStats from "./PreCareerStats";
import { alumniStaffId, STAFF_ROLE_LABEL } from "../engine/staff";
import { annualContracts, retainedOnPlayer } from "../data/annual-contracts";
import { playerTrades, tradeRoute } from "../engine/playerTrades";
import {metThisRound} from "../engine/mediaMemory";
import { portraitUrl } from "./portrait";
import { useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  HeartPulse,
  MessageSquare,
  Star,
  TrendingDown,
  TrendingUp,
  Trophy,
  X,
} from "lucide-react";
import type { Game, Player, Result, Stats, Team } from "../engine/types";
import { averageRating } from "../engine/matchRatings";
import { AWARDS } from "../engine/awards";
import { effectiveOverall } from "../engine/franchiseWorld";
import {
  externalContactEligibility,
  playerConcerns,
  conversationEntryText,
} from "../engine/conversations";
import { Crest, RatingBadge } from "./components";
import { ClubLink, playerClub } from "./links";
import { MedalChip, NationBadge } from "./InternationalCenter";
import { TOURNAMENT_NAMES } from "../engine/tournaments";
import { PlayerRequestsBox } from "./PlayerRequests";
import { PotentialStars } from "./Potential";
import {
  baseOverall,
  developmentAge,
  formatPotential,
  scoutedPotential,
  scoutedPotentialFor,
} from "../engine/potential";

type Tr = (ru: string, en: string) => string;

/* ------------------------------------------------------------------ */
/* Shared bits (also used by the club page)                            */
/* ------------------------------------------------------------------ */

const NATIONS: Record<string, [string, string]> = {
  CAN: ["Канада", "Canada"],
  USA: ["США", "USA"],
  SWE: ["Швеция", "Sweden"],
  FIN: ["Финляндия", "Finland"],
  RUS: ["Россия", "Russia"],
  CZE: ["Чехия", "Czechia"],
  SVK: ["Словакия", "Slovakia"],
  DEU: ["Германия", "Germany"],
  GER: ["Германия", "Germany"],
  CHE: ["Швейцария", "Switzerland"],
  SWI: ["Швейцария", "Switzerland"],
  LVA: ["Латвия", "Latvia"],
  LAT: ["Латвия", "Latvia"],
  DNK: ["Дания", "Denmark"],
  NED: ["Нидерланды", "Netherlands"],
  DEN: ["Дания", "Denmark"],
  NOR: ["Норвегия", "Norway"],
  AUT: ["Австрия", "Austria"],
  SLO: ["Словения", "Slovenia"],
  FRA: ["Франция", "France"],
  BLR: ["Беларусь", "Belarus"],
  BEL: ["Бельгия", "Belgium"],
  AUS: ["Австралия", "Australia"],
  POL: ["Польша", "Poland"],
  ITA: ["Италия", "Italy"],
};

export function nationName(code: string, ru: boolean) {
  const key = code.trim().toUpperCase();
  return NATIONS[key]?.[ru ? 0 : 1] ?? key;
}

/** Headshot with a jersey silhouette fallback when the CDN image fails. */
export function PlayerPortrait({
  player,
  color,
  size = 120,
}: {
  player: Player;
  color?: string;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [portraitUrl(player)]);
  return (
    <span
      className={`player-portrait ${portraitUrl(player) && !failed ? "photo" : "silhouette"}`}
      style={
        {
          "--club": color ?? "#48a9df",
          width: size,
          height: size,
        } as React.CSSProperties
      }
    >
      {portraitUrl(player) && !failed ? (
        <img
          src={portraitUrl(player)}
          alt={player.name}
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="36" r="17" />
          <path d="M16 100c2-24 16-36 34-36s32 12 34 36z" />
        </svg>
      )}
      <b>{player.number}</b>
    </span>
  );
}

/** FM-like colour bands for a 0–99 attribute. */
export function attributeTone(value: number) {
  return value >= 85
    ? "elite"
    : value >= 75
      ? "good"
      : value >= 65
        ? "fair"
        : value >= 55
          ? "weak"
          : "poor";
}

const SKATER_GROUPS: [string, string, string[]][] = [
  [
    "АТАКА",
    "OFFENSE",
    [
      "shooting",
      "accuracy",
      "passing",
      "puckControl",
      "offensivePosition",
      "offPuck",
      "faceoffs",
    ],
  ],
  [
    "ЗАЩИТА",
    "DEFENSE",
    ["defensivePosition", "checking", "blocking", "firstPass", "penaltyKill"],
  ],
  [
    "КАТАНИЕ И ФИЗИКА",
    "SKATING & PHYSICAL",
    ["speed", "acceleration", "skating", "strength", "stamina", "durability"],
  ],
  [
    "МЕНТАЛЬНЫЕ",
    "MENTAL",
    [
      "composure",
      "discipline",
      "leadership",
      "decisions",
      "consistency",
      "teamwork",
      "resilience",
    ],
  ],
];
const GOALIE_GROUPS: [string, string, string[]][] = [
  [
    "ВРАТАРСКИЕ",
    "GOALTENDING",
    ["reflexes", "goaliePosition", "glove", "reboundControl", "stickhandling"],
  ],
  [
    "МЕНТАЛЬНЫЕ",
    "MENTAL",
    ["composure", "discipline", "decisions", "consistency", "resilience"],
  ],
  [
    "ФИЗИКА",
    "PHYSICAL",
    ["skating", "acceleration", "stamina", "durability"],
  ],
];

interface FormGame {
  pim?: number;
  result: Result;
  rating: number;
  opponent?: Team;
  home: boolean;
  won: boolean;
  star: number;
}

/** Last rated games of the player, newest first (regular season + playoffs). */
export function recentForm(game: Game, player: Player, limit = 6) {
  const club = playerClub(game, player.id);
  const results: Result[] = [
    ...game.schedule
      .filter((fixture) => fixture.result)
      .sort((a, b) => a.round - b.round)
      .map((fixture) => fixture.result!),
    ...game.bracket.flat().flatMap((series) => series.games),
  ];
  const games: FormGame[] = [];
  for (const result of results) {
    const rating = result.ratings?.[player.id];
    if (rating === undefined) continue;
    // Older saves had ratings but did not record the two rosters.
    const home = result.ratedHomeIds ? result.ratedHomeIds.includes(player.id)
      : result.home === (result.events.find(e=>e.playerId===player.id)?.team ?? club?.id ?? result.home);
    const opponentId = home ? result.away : result.home;
    const side = home ? 0 : 1;
    games.push({
      result,
      rating,
      home,
      opponent: game.teams.find((team) => team.id === opponentId),
      won: result.goals[side] > result.goals[1 - side],
      star: (result.stars ?? []).indexOf(player.id) + 1,
    });
  }
  const recent=games.slice(-limit).reverse();
  for(const item of recent){
    const r=item.result;
    // Compact calendar entries contain goals only. Join by fixture and
    // player ID, even if a trade has changed the player's current team.
    const calls=r.date && game.clubMatchHistory?.find(m=>m.date===r.date &&
      m.home===r.home && m.away===r.away && m.goals[0]===r.goals[0] && m.goals[1]===r.goals[1])?.penaltyLog;
    if(calls)item.pim=calls.reduce((n,e)=>n+(e.playerId===player.id?penaltyMinutes(e.infraction):0),0);
  }
  return recent;
}

function savePct(stats: Stats) {
  return stats.sa ? ((1 - stats.ga / stats.sa) * 100).toFixed(1) : "—";
}
function gaa(stats: Stats) {
  return stats.toi ? ((stats.ga * 60) / stats.toi).toFixed(2) : "—";
}
const signed = (value: number, digits = 0) =>
  `${value >= 0 ? "+" : ""}${value.toFixed(digits)}`;

function Meter({
  label,
  value,
  detail,
  tone,
}: {
  label: string;
  value: number;
  detail: string;
  tone?: string;
}) {
  const level =
    tone ?? (value >= 75 ? "good" : value >= 50 ? "fair" : "poor");
  return (
    <div className={`pc-meter ${level}`}>
      <small>{label}</small>
      <b>{detail}</b>
      <i>
        <em style={{ width: `${Math.max(3, Math.min(100, value))}%` }} />
      </i>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Player card                                                         */
/* ------------------------------------------------------------------ */

export default function PlayerCard({
  player: p,
  game,
  tr,
  onClose,
  onConversation,
  edit,
}: {
  edit?: (fn: (g:Game)=>void)=>void;
  player: Player;
  game: Game;
  tr: Tr;
  onClose: () => void;
  onConversation: () => void;
}) {
  const ru = game.language === "ru";
  const club = playerClub(game, p.id);
  const retirement = game.retired?.find(entry => entry.player.id === p.id);
  const staffId = alumniStaffId(p.id);
  const employer = retirement && game.teams.find(t => Object.values(t.staff ?? {}).some(m => m?.id === staffId));
  const staff = retirement && (Object.values(employer?.staff ?? {}).find(m => m?.id === staffId) ?? game.staffMarket?.find(m => m.id === staffId));
  const color = club?.color ?? "#48a9df";
  const onFarm = !!club?.farm?.some((player) => player.id === p.id);
  const external = !!club && club.id !== game.user;
  const contact = externalContactEligibility(game, p.id);
  const groups = p.pos === "G" ? GOALIE_GROUPS : SKATER_GROUPS;
  const ability = baseOverall(p);
  const matchRating = effectiveOverall(p);
  const activeMorale = matchRating - p.ovr;
  const previous = p.seasonOpeningOverall ?? p.trainingStartOverall ?? p.developmentLog?.[0]?.ovrAfter ?? ability;
  const completed = game.round === 0 && p.developmentLog?.[0];
  const trend = completed ? completed.delta : ability - previous;
  const from = completed ? completed.ovrBefore : previous;
  const to = completed ? completed.ovrAfter : ability;
  const condition = Math.round(100 - p.fatigue);
  const form = p.performanceForm ?? 0;
  const awards = (game.awards ?? []).filter((award) => award.playerId === p.id);
  const lastGames = recentForm(game, p);
  const draft=draftEstimate(game,p);
  const target=game.internationalMarket?.find(c=>c.player.id===p.id);
  const posting=clubPlacement(p,game.year);
  const filed=p.years>0&&p.firstPaidSeason===undefined?publishedDeal(p):undefined;
  const employment=filed&&filed.through>game.year?filed:undefined;
  const registeredExpiry=worldClub(p.id.split("-")[2])?.terms?.[Number(p.id.split("-")[3])];
  const estimatedEnd=game.competition&&p.years>0&&p.identitySource==="league-roster"&&!p.loan&&!p.firstPaidSeason&&
    nhlReserve(game,p)?.kind!=="contract"&&!employment&&!posting&&!(registeredExpiry&&registeredExpiry>game.year);
  const report=!draft&&isOutsideLeague(game,p)?scoutReport(game,target?.player??p,target):undefined;
  const pot = report?.exact ? scoutedPotential(p,100) : scoutedPotentialFor(game,p);
  const devAge = developmentAge(p.age, p.pos);
  const headroom = Math.max(0, pot.mid - ability);
  const growthNote =
    headroom <= 1
      ? devAge >= 30
        ? tr("Рост маловероятен. Хороший сезон может помочь удержать уровень.", "Little room to grow. A strong season can help maintain this level.")
        : tr("У своего потолка.", "At ceiling.")
      : devAge <= 21
        ? tr("Быстрый рост при игровом времени.", "Fast growth with ice time.")
        : devAge <= 24
          ? tr("Рост замедляется.", "Growth is slowing.")
          : tr("Небольшой запас роста.", "Little growth left.");
  const avg = averageRating(p.stats);
  const careerPoints =
    p.history.reduce((n, h) => n + h.stats.g + h.stats.a, 0) +
    p.stats.g +
    p.stats.a;
  const careerGames =
    p.history.reduce((n, h) => n + h.stats.gp, 0) + p.stats.gp;
  const isCaptain = club?.captainId === p.id;
  const isAlternate = !!club?.alternateCaptainIds?.includes(p.id);
  const seasons = [
    ...p.history.map((h) => ({ ...h, current: false, playoff:h.stage === "playoffs" })),
    ...(!retirement ? [{ year: game.year, ovr: ability, stats: p.stats, current: true, playoff:game.phase === "playoffs" || game.phase === "offseason" }] : []),
  ].reverse();
  const goalie = p.pos === "G";
  const posName: Record<string, [string, string]> = {
    LW: ["Левый нападающий", "Left wing"],
    C: ["Центральный нападающий", "Centre"],
    RW: ["Правый нападающий", "Right wing"],
    D: ["Защитник", "Defenceman"],
    G: ["Вратарь", "Goaltender"],
  };
  const cardRef=useRef<HTMLElement>(null);
  const jump=(anchor:string)=>{
    const root=cardRef.current;
    const target=root?.querySelector<HTMLElement>('[data-player-section="'+anchor+'"]');
    if(!target||!root)return;
    const offset=root.querySelector(".pc-jumps")?.clientHeight??0;
    const top=target.getBoundingClientRect().top-root.getBoundingClientRect().top+root.scrollTop-offset-16;
    target.focus({preventScroll:true});
    root.scrollTo({top:Math.max(0,top),behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
  };
  useEffect(()=>{
    const root=cardRef.current;
    if(!root)return;
    root.scrollTop=0;
    root.focus({preventScroll:true});
  },[p.id]);
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);

  const limited=draft??report;
  if (limited&&!limited.exact) {
    return <div className="modal-backdrop player-profile-backdrop" onClick={onClose}>
      <section ref={cardRef} className="player-card sc-profile" tabIndex={-1} role="dialog" aria-modal="true" aria-label={p.name} onClick={e=>e.stopPropagation()}>
        <button className="modal-close icon-button" aria-label={tr("Закрыть","Close")} onClick={onClose}><X size={22}/></button>
        <div className="sc-id"><PlayerPortrait player={p} size={80}/><div>
          <small>{p.league} · {target?.club??p.currentClub??club?.name} · {p.pos} · {p.age}</small>
          <h2>{p.name}</h2><b>{limited.ovr} OVR</b>
        </div></div>
        {draft&&<div className="sc-intel"><b>{tr("Отчёт перед драфтом","Draft report")} · {draft.level}%</b><p>POT · {draft.potential}</p><p>{tr("Продолжить изучение можно в центре драфта.","Continue scouting in the draft center.")}</p></div>}
        {report&&<ScoutIntel game={game} ru={ru} report={report} restricted={!target||target.transferStatus==="rights-restricted"}/>}
        {edit&&report&&<ScoutOrders game={game} ru={ru} restricted={!target||target.transferStatus==="rights-restricted"} points={internationalPoints(game)} level={report.level}
          funds={transferAccount(game,game.teams.find(t=>t.id===game.user)!).available}
          buy={service=>edit(g=>scoutInternationalPlayer(g,p.id,service,p))}/>}
      </section>
    </div>;
  }
  return (
    <div className="modal-backdrop player-profile-backdrop" onClick={onClose}>
      <section
        className="player-card"
        ref={cardRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={p.name}
        onClick={(event) => event.stopPropagation()}
        style={{ "--club": color } as React.CSSProperties}
      >
        <button
          className="modal-close icon-button"
          aria-label={tr("Закрыть","Close")}
          onClick={onClose}
        >
          <X size={22} />
        </button>

        {/* ---------------- Header ---------------- */}
        <header className="pc-hero" data-player-section="top" tabIndex={-1}>
          <div className="pc-hero-stripes" aria-hidden="true" />
          {club && (
            <span className="pc-hero-crest" aria-hidden="true">
              <Crest team={club} size={260} />
            </span>
          )}
          <PlayerPortrait player={p} color={color} size={148} />
          <div className="pc-identity">
            <span className="pc-number">
              #{p.number}
              {isCaptain && <em title={tr("Капитан", "Captain")}>C</em>}
              {isAlternate && <em title={tr("Ассистент", "Alternate")}>A</em>}
            </span>
            <h1>{p.name}</h1>
            {p.nhlRights&&<div>NHL Draft {p.nhlRights.year} · #{p.nhlRights.pick} · {p.nhlRights.nhl}</div>}
            {p.loan&&<div>{tr("Аренда","Loan")} · {p.loan.parent} → {p.loan.club} · {p.loan.share}% · {loanLabel(game, p.loan)}</div>}
            <div className="pc-chips">
              <span className="pc-chip pos">
                {p.pos} · {posName[p.pos][ru ? 0 : 1]}
              </span>
              <span className="pc-chip">
                {p.estimatedAge?"≈":""}{p.age} {tr("лет", "yrs")}
                {p.birthDate ? ` · ${p.birthDate}` : p.birthYear ? ` · ${p.birthYear}` : ""}
              </span>
              <span className="pc-chip nation">
                {p.estimatedNation?tr("Страна не указана","Nation unlisted"):<><i>{p.nation.trim()}</i> {nationName(p.nation, ru)}</>}
              </span>
              {p.heightCm&&p.weightKg?<span className="pc-chip">{p.heightCm} {tr("см","cm")} · {p.weightKg} {tr("кг","kg")}</span>:null}
              {p.archetype && <span className="pc-chip" title={
                p.pos === "G" && p.styleSource === "projection" ? tr("Техника не подтверждена. Статистика отражает нагрузку вратаря.", "Unverified technique. The stats show goaltending workload.") :
                p.styleSource === "projection" || p.styleSource === "sample" ? tr("Предварительная оценка. Уточняется по итогам сезона.", "Provisional style. Reviewed after the regular season.") :
                p.styleSource === "stats" ? tr("Оценка по статистике реальных матчей", "Estimated from real game statistics") :
                p.styleSource === "career" ? tr("По статистике в этой карьере", "Based on this career's statistics") : undefined
              }>{styleLabel(p)}</span>}
              {evidenceLabel(p) && <span className="pc-chip" title={tr("Реальные матчи до начала карьеры", "Real games in the roster database")}>{evidenceLabel(p)}</span>}
              {!goalie && <span className="pc-chip">{shootingSide(p)==="R" ? tr("Правый хват","Shoots right") : tr("Левый хват","Shoots left")}</span>}
            </div>
            <div className="pc-club-line">
              {club ? (
                <ClubLink team={club} crest={26} />
              ) : (
                <span>{retirement ? tr("Завершил карьеру", "Retired") + " · " + retirement.year : tr("Свободный агент", "Free agent")}</span>
              )}
              {game.competition&&p.identitySource==="generated"&&<span className="pc-league">{tr("Сгенерированный игрок","Generated player")}</span>}
              {club && (
                <span className="pc-league">
                  {game.competition?(onFarm?club.ahlAffiliate:game.competition):onFarm ? `AHL · ${club.ahlAffiliate ?? "AHL"}` : "NHL"}
                </span>
              )}
              <span className={`pc-status ${p.injury > 0 ? "out" : "ok"}`}>
                {retirement ? (staff ? STAFF_ROLE_LABEL[staff.role][ru ? "ru" : "en"] + " · " + (employer?.name ?? tr("Доступен для найма","Available for hire")) : tr("Архив игрока","Player archive")) : p.injury > 0 ? (
                  <>
                    <HeartPulse size={13} />{" "}
                    {p.injuryStatus ?? tr("Травма", "Injured")}
                  </>
                ) : (
                  <>
                    <i /> {tr("Готов к игре", "Available")}
                  </>
                )}
              </span>
            </div>
          </div>
          <div className="pc-ratings">
            <div className="pc-dial ovr">
              <b>{ability}</b>
              <small>{tr("БАЗА OVR", "BASE OVR")}</small>
            </div>
            <div
              className={`pc-dial pot ${pot.exact ? "" : "range"}`}
              title={tr("Потолок по оценке штаба", "Staff estimate of ceiling")}
            >
              <b>{formatPotential(pot)}</b>
              <small>POT</small>
              <PotentialStars stars={pot.stars} />
            </div>
            {!retirement && <div className="pc-match-rating" title={tr("Форма и мораль дают временный эффект. POT относится к базовому рейтингу.", "Form and morale are temporary. POT applies to the base rating.")}>
              <span>{tr("На матч", "Game OVR")} <b>{matchRating}</b></span>
              <div>
                <span>{tr("Форма", "Form")} <strong>{signed(p.formAdjustment ?? 0)}</strong></span>
                <span>{tr("Мораль", "Morale")} <strong>{signed(activeMorale)}</strong></span>
                {matchRating > pot.high && <small>{tr("Временно выше POT", "Temporarily above POT")}</small>}
              </div>
            </div>}
            <span className={`pc-trend ${trend === 0 ? "flat" : trend > 0 ? "up" : "down"}`}>
              {trend === 0 ? null : trend > 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
              {trend > 0 ? "+" + trend : trend} {completed ? tr("за прошлый сезон", "last season") : tr("за сезон", "this season")}
              <small>{from} → {to}</small>
            </span>
            {p.ratingSource === "nhl-stats-model" && p.ratingRank && (
              <span className="rating-provenance">
                NHL MODEL · #{p.ratingRank} {goalie ? "G" : p.pos === "D" ? "D" : "F"}
              </span>
            )}
          </div>
        </header>

        {/* ---------------- Vital strip ---------------- */}
        {!retirement && <div className="pc-vitals">
          <Meter
            label={tr("МОРАЛЬ", "MORALE")}
            value={p.morale}
            detail={`${p.morale}%`}
          />
          <Meter
            label={tr("ГОТОВНОСТЬ", "CONDITION")}
            value={condition}
            detail={`${condition}%`}
          />
          <Meter
            label={tr("ФОРМА", "FORM")}
            value={Math.round(50 + (form / 60) * 50)}
            detail={`${
              form >= 30
                ? tr("Отличная", "Hot")
                : form >= 10
                  ? tr("Хорошая", "Good")
                  : form > -10
                    ? tr("Ровная", "Steady")
                    : form > -30
                      ? tr("Спад", "Slump")
                      : tr("Кризис", "Cold")
            } · OVR ${signed(p.formAdjustment ?? 0)}`}
            tone={form >= 10 ? "good" : form <= -10 ? "poor" : "fair"}
          />
          <div className="pc-vital">
            <small>{tr("КОНТРАКТ", "CONTRACT")}</small>
            <b>{funds(p.salary,game)}</b>
            <span>
              {p.years} {tr("г.", "yr")} ·{" "}
              {p.contractExpiryYear ?? game.year + p.years}{" "}
              {p.extension ? "→ "+p.extension.years+" × "+funds(p.extension.salary,game) : p.contractStatus ?? ""}
            </span>
          </div>
          <div className="pc-vital">
            <small>{tr("СРЕДНЯЯ ОЦЕНКА", "AVG RATING")}</small>
            <RatingBadge value={avg} size="lg" />
          </div>
        </div>}

        <div className="pc-jumps" role="navigation" aria-label={tr("Карточка игрока","Player profile")}>
          <button onClick={()=>jump("top")} title={tr("В начало","Back to top")}><span>↑</span>{p.name}</button>
          <button onClick={()=>jump("attributes")}>{tr("Навыки","Skills")}</button>
          <button onClick={()=>jump("transactions")}>{tr("Сделки","Transactions")}</button>
          <button onClick={()=>jump("stats")}>{tr("Статистика","Stats")}</button>
          <button onClick={()=>jump("development")}>{tr("Развитие","Development")}</button>
          {!retirement&&<button onClick={()=>jump("talks")}>{tr("Беседа","Talks")}</button>}
        </div>
        <div className="pc-body">
          <div className="pc-main">
            {/* ---------------- Attributes ---------------- */}
            <section className="pc-section" tabIndex={-1} data-player-section="attributes">
              <h2>{tr("Атрибуты", "Attributes")}</h2>
              <div className="attribute-sections pc-attributes">
                {groups.map(([titleRu, titleEn, keys]) => {
                  const values = keys.map((key) => p.attributes[key] ?? 0);
                  const average = Math.round(
                    values.reduce((n, v) => n + v, 0) / values.length,
                  );
                  return (
                    <section key={titleEn} className="pc-attr-group">
                      <header>
                        <h3>{ru ? titleRu : titleEn}</h3>
                        <span className={`pc-attr-avg ${attributeTone(average)}`}>
                          {average}
                        </span>
                      </header>
                      {keys.map((key) => {
                        const value = p.attributes[key] ?? 0;
                        return (
                          <div key={key} className="pc-attr">
                            <span>
                              {ATTRIBUTE_NAMES[key]?.[ru ? 0 : 1] ?? key}
                            </span>
                            <i>
                              <em
                                className={attributeTone(value)}
                                style={{ width: `${value}%` }}
                              />
                            </i>
                            <b className={attributeTone(value)}>{value}</b>
                          </div>
                        );
                      })}
                    </section>
                  );
                })}
              </div>
            </section>

            <section className="pc-section" tabIndex={-1} data-player-section="transactions">
              <h2>{tr("Обмены и контракты", "Trades and contracts")}</h2>
              {(() => {
                const contracts = (game.contractHistory ?? []).filter(h => h.playerId ? h.playerId === p.id : h.player === p.name);
                const trades = playerTrades(game,p);
                const rows = [
                  ...contracts.map(h => ({route:undefined,club:h.team,date:h.date ?? String(h.year),title:h.action === "extend" ? tr("Продление","Extension") : tr("Контракт","Contract"), detail:`${h.team} · ${h.years} ${tr("г.","yr")} · ${funds(h.salary,game)} AAV · ${funds(h.years*h.salary,game)} ${tr("всего","total")}`})),
                  ...trades.map(h => ({route:tradeRoute(h,p),club:undefined,date:h.date ?? String(h.year),title:
                    h.mechanism==="loan" ? tr("Аренда","Loan") :
                    h.mechanism==="return" ? tr("Возврат из аренды","Loan return") :
                    h.mechanism==="buyout" ? tr("Выкуп контракта","Contract buyout") :
                    h.mechanism==="fee" ? tr("Денежный трансфер","Cash transfer") : tr("Обмен","Trade"),
                    detail:h.message})),
                ].reverse().sort((a,b)=>b.date.localeCompare(a.date));
                const badge = (id:string) => {
                  const team = game.teams.find(t => t.id === id);
                  return <b title={team && clubTitle(team)}>{team && <Crest team={team} size={38}/>}{id}</b>;
                };
                return rows.length ? <div className="deal-timeline">{rows.map(({date,title,detail,route,club},i)=>{
                  const star = !game.competition && (route?.ovr ?? 0) >= 86;
                  return <article key={i} className={star ? "star-move" : club ? "signing" : ""}>
                    <div className="deal-caption"><strong>{star ? tr("★ Звёздный обмен","★ Blockbuster trade") : title}</strong><time>{date}</time></div>
                    <div className="deal-route">{route ? <>{badge(route.from)}<span>→</span>{badge(route.to)}{route.ovr != null && <small>{route.ovr} OVR</small>}</> : club && badge(club)}</div>
                    <div className="deal-assets">{detail.split("; ").map((side,j)=><div key={j}>{side}</div>)}</div>
                  </article>;
                })}</div> : <p>{tr("В этой карьере пока нет записанных сделок игрока.","No recorded deals for this player in this career.")}</p>;
              })()}
            </section>
            {/* ---------------- Season stats & history ---------------- */}
            <section className="pc-section" tabIndex={-1} data-player-section="stats">
              <h2>{tr("Статистика по сезонам", "Season statistics")}</h2>
              <div className="table-scroll">
                <table className="pc-table">
                  <thead>
                    <tr>
                      <th>{tr("СЕЗОН", "SEASON")}</th>
                      <th title={tr("Рейтинг без временной формы и морали", "Rating without form and morale bonuses")}>{tr("База OVR", "Base OVR")}</th>
                      <th>GP</th>
                      {goalie ? (
                        <>
                          <th>W</th>
                          <th>SA</th>
                          <th>GA</th>
                          <th>SV%</th>
                          <th>GAA</th>
                        </>
                      ) : (
                        <>
                          <th>G</th>
                          <th>A</th>
                          <th>PTS</th>
                          <th>+/−</th>
                          <th>PIM</th>
                          <th>SOG</th>
                        </>
                      )}
                      <th>{tr("ОЦЕНКА", "AV RAT")}</th>
                      <th>★</th>
                      <th>{tr("НАГРАДЫ", "AWARDS")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {seasons.map((season) => {
                      const seasonAwards = awards.filter(
                        (award) => award.year === season.year && (award.key === "conn-smythe") === season.playoff,
                      );
                      const s = season.stats;
                      return (
                        <tr
                          key={`${season.year}-${season.playoff}-${season.current}`}
                          className={season.current ? "current" : ""}
                        >
                          <td>
                            <strong>
                              {season.year}/{String(season.year + 1).slice(2)}
                            </strong>
                            <small>{season.playoff ? tr("Плей-офф","Playoffs") : tr("Регулярный сезон","Regular season")}</small>
                          </td>
                          <td>{season.ovr}</td>
                          <td>{s.gp}</td>
                          {goalie ? (
                            <>
                              <td>{s.wins}</td>
                              <td>{s.sa}</td>
                              <td>{s.ga}</td>
                              <td>{savePct(s)}</td>
                              <td>{gaa(s)}</td>
                            </>
                          ) : (
                            <>
                              <td>{s.g}</td>
                              <td>{s.a}</td>
                              <td className="bright">{s.g + s.a}</td>
                              <td>{signed(s.plus)}</td>
                              <td>{s.pim}</td>
                              <td>{s.sog}</td>
                            </>
                          )}
                          <td>
                            <RatingBadge value={averageRating(s)} />
                          </td>
                          <td>{s.stars ?? 0}</td>
                          <td>
                            {seasonAwards.map((award) => (
                              <span
                                key={award.key}
                                className="pc-award-mini"
                                title={honours(game)[award.key][ru ? "ru" : "en"]}
                              >
                                <Trophy size={13} />
                              </span>
                            ))}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="pc-career-line">
                {tr("Карьера в игре", "Career in this save")}: {careerGames} GP ·{" "}
                {careerPoints} PTS
              </p>
            </section>

            <PreCareerStats player={p} ru={ru}/>

            {(p.international ?? []).length > 0 && (
              <section className="pc-section">
                <h2>{tr("Сборная", "National team")}</h2>
                <div className="table-scroll">
                  <table className="pc-table">
                    <thead>
                      <tr>
                        <th>{tr("ГОД", "YEAR")}</th>
                        <th>{tr("ТУРНИР", "EVENT")}</th>
                        <th>{tr("СБОРНАЯ", "NATION")}</th>
                        <th>GP</th>
                        <th>G</th>
                        <th>A</th>
                        <th>{tr("МЕДАЛЬ", "MEDAL")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...p.international!].reverse().map((line) => (
                        <tr key={`${line.year}-${line.kind}`}>
                          <td>{line.year}</td>
                          <td>
                            {tr(
                              TOURNAMENT_NAMES[line.kind].ru,
                              TOURNAMENT_NAMES[line.kind].en,
                            )}
                          </td>
                          <td>
                            <NationBadge code={line.nation} ru={game.language === "ru"} short />
                          </td>
                          <td>{line.gp}</td>
                          <td>{line.g}</td>
                          <td>{line.a}</td>
                          <td>
                            {line.medal ? (
                              <MedalChip medal={line.medal} ru={game.language === "ru"} />
                            ) : (
                              "—"
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* ---------------- Development ---------------- */}
            <section className="pc-section" tabIndex={-1} data-player-section="development">
              <h2>{tr("Развитие", "Development")}</h2>
              <p className="pc-pot-note">
                <PotentialStars stars={pot.stars} />
                <b>POT {formatPotential(pot)}</b>
                <span>{growthNote}</span>
                {!pot.exact && (
                  <small>
                    {tr(
                      "Диапазон — оценка штаба; точнее для своих игроков и изученных скаутами.",
                      "Range is the staff's estimate; tighter for your own and well-scouted players.",
                    )}
                  </small>
                )}
              </p>
              <div className="pc-dev">
                <div className="pc-dev-chart" aria-hidden="true">
                  {[...p.history.filter(h => !h.stage && h.year !== game.year), { year: game.year, ovr: ability }].map(
                    (h, index, all) => (
                      <div
                        key={h.year}
                        className={index === all.length - 1 ? "now" : ""}
                      >
                        <span>{h.ovr}</span>
                        <i
                          style={{
                            height: `${Math.max(6, (h.ovr - 40) * 1.6)}px`,
                          }}
                        />
                        <small>
                          {index === all.length - 1
                            ? tr("Сейчас", "Now")
                            : `${String(h.year).slice(2)}/${String(h.year + 1).slice(2)}`}
                        </small>
                      </div>
                    ),
                  )}
                  <div className="pot-line">
                    <span>POT {formatPotential(pot)}</span>
                    <i
                      style={{
                        height: `${Math.max(6, (pot.mid - 40) * 1.6)}px`,
                      }}
                    />
                    <small>{tr("Потолок", "Ceiling")}</small>
                  </div>
                </div>
                <div className="pc-dev-log">
                  {(p.developmentLog ?? []).length ? (
                    p.developmentLog!.slice(0, 5).map((entry) => (
                      <p key={`${entry.year}-${entry.ovrAfter}-${entry.delta}`}>
                        <b className={entry.delta >= 0 ? "up" : "down"}>
                          {signed(entry.delta)}
                        </b>
                        <span>
                          {entry.year}: {entry.ovrBefore} → {entry.ovrAfter}
                          <small>
                            {entry.reason}
                            {entry.potentialDelta
                              ? entry.potentialDelta > 0
                                ? tr(
                                    `; потолок вырос (+${entry.potentialDelta})`,
                                    `; ceiling up (+${entry.potentialDelta})`,
                                  )
                                : tr(
                                    `; потолок снизился (${entry.potentialDelta})`,
                                    `; ceiling down (${entry.potentialDelta})`,
                                  )
                              : ""}
                          </small>
                          {entry.review?.club===game.user && club?.id===game.user && (
                            <span className="pc-skill-review">
                              {entry.review.games>0 && <small>
                                {tr("Матчи","GP")} {entry.review.games} · {tr("Мин/матч","TOI/GP")} {(entry.review.minutes/entry.review.games).toFixed(1)}
                              </small>}
                              {entry.review.changes.map(([key,delta])=>(
                                <span key={key}>{ATTRIBUTE_NAMES[key]?.[ru ? 0 : 1] ?? key}{" "}
                                  <b className={delta>0?"up":"down"}>{signed(delta)}</b>
                                </span>
                              ))}
                            </span>
                          )}
                        </span>
                      </p>
                    ))
                  ) : (
                    <p className="muted">
                      {headroom > 1 && devAge < 27
                        ? tr(
                            `Запас роста ~${headroom} OVR. Профильные тренировки и игровое время ускоряют развитие.`,
                            `~${headroom} OVR of headroom. Focused training and ice time speed up growth.`,
                          )
                        : tr(
                            "Изменения рейтинга появятся после завершения сезона.",
                            "Rating changes appear after the season ends.",
                          )}
                    </p>
                  )}
                </div>
              </div>
            </section>
          </div>

          <aside className="pc-side">
            {/* ---------------- Recent form ---------------- */}
            <section className="pc-box">
              <h3>
                <Activity size={14} /> {tr("ПОСЛЕДНИЕ МАТЧИ", "RECENT FORM")}
              </h3>
              {lastGames.length ? (
                <ol className="pc-form">
                  {lastGames.map((item, index) => (
                    <li key={index}>
                      <span className={`pc-wl ${item.won ? "w" : "l"}`}>
                        {item.won ? tr("В", "W") : tr("П", "L")}
                      </span>
                      {item.opponent ? (
                        <ClubLink team={item.opponent} label="id" crest={20} />
                      ) : (
                        <span>—</span>
                      )}
                      <small>
                        {item.home ? tr("дома", "home") : tr("в гостях", "away")} ·{" "}
                        {item.result.goals[item.home?0:1]}:{item.result.goals[item.home?1:0]}
                        {item.result.so?tr(" БУЛ"," SO"):item.result.ot?" OT":""}
                        {!!item.pim && <span className="pc-pim">{item.pim} {tr("мин штрафа","PIM")}</span>}
                      </small>
                      {item.star > 0 && (
                        <span className="pc-star" title={`★${item.star}`}>
                          <Star size={11} fill="currentColor" />
                          {item.star}
                        </span>
                      )}
                      <RatingBadge value={item.rating} />
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="muted">
                  {tr(
                    "Нет оценённых матчей в этом сезоне.",
                    "No rated games this season yet.",
                  )}
                </p>
              )}
            </section>

            {/* ---------------- Status & contract ---------------- */}
            {!retirement && <section className="pc-box">
              <h3>{tr("СТАТУС И КОНТРАКТ", "STATUS & CONTRACT")}</h3>
              {nhlNotice(game,p)&&<p className="pc-nhl-reserve">{nhlNotice(game,p)}</p>}
              <dl>
                <div>
                  <dt>{game.competition?payWords(game)[importedPay(p)&&importedPay(p)?.cost!==p.salary?5:6]:tr("Зарплата (AAV)", "Cap hit")}</dt>
                  <dd>{funds(p.salary,game)}{game.competition&&importedPay(p)&&clubCost(p)!==p.salary&&<small style={{display:"block"}}>{payWords(game)[4]} · {funds(clubCost(p),game)}</small>}</dd>
                </div>
                {p.contractSource === "capwages" && p.annualContractKey && (() => {
                  const [, caps, cash] = annualContracts[p.annualContractKey];
                  const index = (p.contractSalaryYear ?? 2026) - 2026;
                  const next = caps.findIndex((value, i) => i > index && value !== caps[index]);
                  const retained = retainedOnPlayer[p.annualContractKey]?.[2026 + index] ?? 0;
                  return <>
                    {retained > 0 && <div><dt>{tr("Нагрузка клуба под потолком", "Club cap charge")}</dt><dd>${((caps[index] - retained) / 1e6).toFixed(2)}M</dd></div>}
                    {cash[index] != null && <div><dt>{tr("Выплаты за сезон", "Season pay")}</dt><dd>${(cash[index]! / 1e6).toFixed(2)}M</dd></div>}
                    {next >= 0 && <div><dt>{tr("Под потолком с сезона", "Cap hit from")} {2026 + next}/{String(2027+next).slice(-2)}</dt><dd>${(caps[next] / 1e6).toFixed(2)}M</dd></div>}
                  </>;
                })()}
                <div>
                  <dt>{tr("Срок", "Term")}</dt>
                  <dd>
                    {p.years} {tr("г.", p.years === 1 ? "year" : "years")}
                  </dd>
                </div>
                <div>
                  <dt>{tr("Остаток", "Remaining value")}</dt>
                  <dd>
                    {funds(p.contractRemainingValue ?? p.salary*p.years,game)}
                  </dd>
                </div>
                <div>
                  <dt>{tr("Истекает", "Expiry")}</dt>
                  <dd>
                    {p.contractExpiryYear ?? game.year + p.years}{" "}
                    {p.contractStatus ?? ""}
                    {estimatedEnd&&<small> · {tr("оценка","estimated")}</small>}
                  </dd>
                </div>
                <div>
                  <dt>{tr("Источник", "Source")}</dt>
                  <dd>
                    {game.competition&&p.contractSource!=="generated"&&p.salary>0?<PaySource game={game} player={p}/>:p.contractSource === "capwages" ? (p.annualContractKey==="DET|simon edvinsson" ? "Detroit Red Wings" :
                        p.annualContractKey==="NYR|vladimir tarasenko" ? "PuckPedia" : "CapWages") : p.contractSource === "puckpedia"
                      ? "PuckPedia"
                      : tr("Игровой", "Game")}
                  </dd>
                </div>
                <div>
                  <dt>{tr("Отношения / мотивация", "Relationship / motivation")}</dt>
                  <dd>
                    {p.relationship ?? 50}% / {p.motivation ?? 50}%
                  </dd>
                </div>
              </dl>
              <ProtectionNote g={game} p={p}/><ProtectionNote g={game} terms={p.extension?.tradeProtection} next/>
              <ClauseNote g={game} p={p}/>
              <SalaryDetail game={game} player={p}/>
              <ClauseNote g={game} clause={p.extension?.releaseClause} next/>
              {posting&&<p>{posting.reported?tr("Аренда по данным заявки","Listed on loan"):tr("Аренда","On loan")+" · "+posting.parent+" →"} {posting.host} · 2026/27</p>}
              {employment&&<p>
                {tr("Контракт до","Signed through")} {employment.through}
                {!!employment.option&&<span> · {tr("Опция продления","Extension option")} +{employment.option} ({tr("не гарантирована","not guaranteed")})</span>}
                {employment.way===1?" · "+tr("Односторонний","One-way"):employment.way===2?" · "+tr("Двусторонний","Two-way"):""}
              </p>}
              {!!p.contractExtras?.bonus&&<p>{game.competition?tr("Подъёмные","Signing fee"):tr("Бонус в AAV","Bonus inside AAV")} · {funds(p.contractExtras.bonus,game)}</p>}
              {!!p.contractExtras?.playerExit&&<p>{tr("Выкуп игроком","Player exit fee")} · {funds(p.contractExtras.playerExit,game)}</p>}
              {p.matchedThrough&&p.matchedThrough>=(game.calendar?.date??game.year+"-09-15")&&<p>{tr("Оффер-шит повторён. Запрет обмена до","Offer matched. No trade through")} {p.matchedThrough}</p>}
            </section>}

            {/* ---------------- Injury ---------------- */}
            {(p.injury > 0 || (p.injuryBurden ?? 0) > 0) && (
              <section className={`pc-box pc-injury ${p.injury > 0 ? "active" : ""}`}>
                <h3>
                  <HeartPulse size={14} /> {tr("МЕДИЦИНА", "MEDICAL")}
                </h3>
                {p.injury > 0 ? (
                  <>
                    <strong>
                      {p.injuryReason ?? tr("Травма", "Injury")} ·{" "}
                      {p.injuryStatus ?? "OUT"}
                    </strong>
                    <p>
                      {p.injuryTimeline ?? `${p.injury} ${tr("шагов", "steps")}`}{" "}
                      ·{" "}
                      {tr("возвращение", "return")}:{" "}
                      {p.injuryReturnDate ??
                        tr("по игровой симуляции", "simulation estimate")}
                    </p>
                    {p.injuryReport && <small>{p.injuryReport}</small>}
                  </>
                ) : (
                  <p>
                    {tr("Нагрузка травм в карьере", "Career injury burden")}:{" "}
                    {p.injuryBurden}
                  </p>
                )}
              </section>
            )}

            {/* ---------------- Trophies ---------------- */}
            <section className="pc-box">
              <h3>
                <Trophy size={14} /> {tr("ТРОФЕИ", "TROPHY CABINET")}
              </h3>
              {awards.length ? (
                <div className="pc-trophies">
                  {awards.map((award) => (
                    <span key={`${award.year}-${award.key}`}>
                      <Trophy size={18} />
                      <b>{honours(game)[award.key][ru ? "ru" : "en"]}</b>
                      <small>
                        {award.year}/{String(award.year + 1).slice(2)} ·{" "}
                        {award.line}
                      </small>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="muted">
                  {tr(
                    "Пока без индивидуальных наград лиги.",
                    "No individual league awards yet.",
                  )}
                </p>
              )}
            </section>

            {!retirement && !external && <PlayerRequestsBox game={game} player={p} />}

            {/* ---------------- Conversation ---------------- */}
            {!retirement && <section className="pc-box pc-talks" tabIndex={-1} data-player-section="talks">
              <h3>
                <MessageSquare size={14} />{" "}
                {tr("РАЗГОВОРЫ С ИГРОКОМ", "PLAYER TALKS")}
              </h3>
              <p className="pc-concerns">
                {tr("Темы", "Concerns")}: {playerConcerns(p, game.language).join(", ")}
              </p>
              <button
                className="primary"
                onClick={onConversation}
                disabled={external && !contact.allowed}
              >
                {external && !contact.allowed
                  ? tr("Контакт запрещён клубом", "Contact blocked by club")
                  : external
                    ? tr("Связаться через агента", "Contact through agent")
                    : metThisRound(game,p)
                      ? tr(
                          "Открыть историю разговора",
                          "Open conversation history",
                        )
                      : tr("Начать личную встречу", "Start private meeting")}
                <ArrowUpRight size={16} />
              </button>
              {external && <small>{contact.reason}</small>}
              {(p.conversationHistory ?? []).slice(0, 4).map((entry, index) => {
                const text = conversationEntryText(entry, game.language);
                return (
                  <blockquote
                    key={`${entry.year}-${entry.round}-${index}`}
                    className={entry.outcome ?? "neutral"}
                  >
                    <small>
                      {entry.year} · {tr("тур", "round")} {entry.round + 1} ·{" "}
                      {text.topic}
                    </small>
                    {text.response}
                    <em>
                      {tr("мораль", "morale")} {signed(entry.moraleDelta)} ·{" "}
                      {tr("отношения", "relationship")}{" "}
                      {signed(entry.relationshipDelta)}
                    </em>
                  </blockquote>
                );
              })}
            </section>}
          </aside>
        </div>
      </section>
    </div>
  );
}
