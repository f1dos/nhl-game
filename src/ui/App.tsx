import { portraitUrl } from "./portrait";
import { resolveIceTime, normalizeShares } from "../engine/iceTime";
import ScoringSummary from "./ScoringSummary";
import { rosterCharge } from "../engine/cap";
import {CapStudio,DevelopmentDesk} from "./CareerDesk";
import LeagueStandings from "./LeagueStandings";
import TacticalCenter from "./TacticalCenter";
import { LOCALES, LOCALE_NAMES, type Locale } from "../i18n/locales";
import { setDocumentLocale } from "../i18n/runtime";
import { useEffect, useState, useRef, type ReactNode } from "react";
import {
  LayoutDashboard,
  Users,
  Workflow,
  CalendarDays,
  Trophy,
  BarChart3,
  Mail,
  Wallet,
  History,
  Settings,
  ChevronRight,
  ArrowUpRight,
  Play,
  Save,
  Download,
  Upload,
  ArrowLeft,
  Activity,
  Search,
  Building2,
  Newspaper,
  Target,
  X,
  Dumbbell,
  Globe,
  UserCog,
} from "lucide-react";
import PreseasonCenter from "./PreseasonCenter";
import InternationalCenter from "./InternationalCenter";
import { useGame } from "../store";
import {
  newGame,
  autoLines,
  teamOverall,
  teamsByStrength,
  applyOfficialIdentitySnapshot,
  applyOfficialRatingsSnapshot,
  applyOfficialContractSnapshot,
  applyOfficialInjurySnapshot,
  applyMinorLeagueSnapshot,
} from "../engine/database";
import { nextSeason, standings, dateForRound } from "../engine/season";
import { listGames, exportGame, validateSave, saveGame } from "../engine/saves";
import { PotentialCell } from "./Potential";
import type { Game, Team, Player } from "../engine/types";
import {
  Crest,
  Panel,
  Rating,
  PlayerTable,
  Rink,
  SeasonRating,
} from "./components";
import MatchdayHub from "./MatchdayHub";
import SeasonSummit from "./SeasonSummit";
import TradeDeadline from "./TradeDeadline";
import { tradeDeadlineDate } from "../engine/trades";
import TradeCenter from "./TradeCenter";
import PlayerDirectory from "./PlayerDirectory";
import ContractCenter from "./ContractCenter";
import { TrainingCenter } from "./TrainingCalendar";
import PlayerCard from "./PlayerCard";
import { ClubLink, EntityLinkProvider, PlayerLink, findPlayer } from "./links";
import { lineChemistry, tacticalAssessment } from "../engine/tactics";
import { ensureDraft, prepareLottery } from "../engine/draft";
import DraftCenter from "./DraftCenter";
import FarmCenter from "./FarmCenter";
import { sendToFarm } from "../engine/roster";
import LeagueCenter from "./LeagueCenter";
import SoundControls from "./SoundControls";
import StaffCenter from "./StaffCenter";
import { gameAudio } from "./audio";
import { AwardHistory, AwardRace } from "./MatchRatings";
import InjuryCenter from "./InjuryCenter";
import PlayerConversation from "./PlayerConversation";
import type { ConversationTopic } from "../engine/conversations";
import { talkTopicFor, type PlayerRequest } from "../engine/playerRequests";
import ClubCenter from "./ClubCenter";
import LeagueNews from "./LeagueNews";
import PressCenter from "./PressCenter";
import LeadershipCenter from "./LeadershipCenter";
import {
  effectiveOverall,
  ensureFranchiseWorld,
} from "../engine/franchiseWorld";
import {
  DailyCalendar,
  DailyHeadquarters,
  DecisionInbox,
  StrategyCenter,
  type InboxFocus,
} from "./ManagementRevolution";
import {
  continueGame,
  advanceDay,
  ensureManagementState,
  gameDate,
  isUserMatchday,
  newImportantEvents,
  needsOpeningCaptain,
  unreadImportantCount,
  type ContinueMode,
} from "../engine/management";
import Select from "./Select";
const nav = [
  {
    key: "overview",
    ru: "Обзор клуба",
    en: "Club overview",
    Icon: LayoutDashboard,
    groupRu: "РАБОЧИЙ СТОЛ",
    groupEn: "WORKSPACE",
  },
  {
    key: "inbox",
    ru: "Входящие",
    en: "Inbox",
    Icon: Mail,
    groupRu: "РАБОЧИЙ СТОЛ",
    groupEn: "WORKSPACE",
  },
  { key:"player-search", ru:"Поиск игроков", en:"Player search", Icon:Search, groupRu:"РАБОЧИЙ СТОЛ", groupEn:"WORKSPACE" },
  {
    key: "clubs",
    ru: "Клубы NHL",
    en: "NHL clubs",
    Icon: Building2,
    groupRu: "РАБОЧИЙ СТОЛ",
    groupEn: "WORKSPACE",
  },
  {
    key:"news", ru:"Новости лиги", en:"League news", Icon:Newspaper, groupRu:"РАБОЧИЙ СТОЛ",groupEn:"WORKSPACE",
  },
  {
    key: "press",
    ru: "Пресс-центр",
    en: "Press room",
    Icon: Newspaper,
    groupRu: "РАБОЧИЙ СТОЛ",
    groupEn: "WORKSPACE",
  },
  {
    key: "roster",
    ru: "Состав",
    en: "Roster",
    Icon: Users,
    groupRu: "КОМАНДА",
    groupEn: "TEAM",
  },
  {
    key: "tactics",
    ru: "Тактика и звенья",
    en: "Tactics & lines",
    Icon: Workflow,
    groupRu: "КОМАНДА",
    groupEn: "TEAM",
  },
  {
    key: "development",
    ru: "Развитие",
    en: "Development",
    Icon: Activity,
    groupRu: "КОМАНДА",
    groupEn: "TEAM",
  },
  {
    key: "leagues",
    ru: "Юниоры и лиги",
    en: "Junior & European leagues",
    Icon: Search,
    groupRu: "СКАУТИНГ",
    groupEn: "SCOUTING",
  },
  {
    key: "injuries",
    ru: "Лазарет",
    en: "Injury reserve",
    Icon: Activity,
    groupRu: "КОМАНДА",
    groupEn: "TEAM",
  },
  {
    key: "strategy",
    ru: "Стратегия клуба",
    en: "Franchise strategy",
    Icon: Target,
    groupRu: "УПРАВЛЕНИЕ",
    groupEn: "MANAGEMENT",
  },
  {
    key: "leadership",
    ru: "Лидерская группа",
    en: "Leadership group",
    Icon: Users,
    groupRu: "УПРАВЛЕНИЕ",
    groupEn: "MANAGEMENT",
  },
  {
    key: "staff",
    ru: "Штаб и персонал",
    en: "Staff & hiring",
    Icon: UserCog,
    groupRu: "УПРАВЛЕНИЕ",
    groupEn: "MANAGEMENT",
  },
  {
    key: "contracts",
    ru: "Контракты и рынок",
    en: "Contracts & market",
    Icon: Wallet,
    groupRu: "УПРАВЛЕНИЕ",
    groupEn: "MANAGEMENT",
  },
  {
    key: "trades",
    ru: "Обмены",
    en: "Trade Center",
    Icon: Users,
    groupRu: "УПРАВЛЕНИЕ",
    groupEn: "MANAGEMENT",
  },
  {
    key: "draft",
    ru: "Скаутинг и драфт",
    en: "Scouting & draft",
    Icon: Search,
    groupRu: "УПРАВЛЕНИЕ",
    groupEn: "MANAGEMENT",
  },
  {
    key: "finances",
    ru: "Финансы",
    en: "Finances",
    Icon: BarChart3,
    groupRu: "УПРАВЛЕНИЕ",
    groupEn: "MANAGEMENT",
  },
  {
    key: "schedule",
    ru: "Календарь",
    en: "Schedule",
    Icon: CalendarDays,
    groupRu: "СОРЕВНОВАНИЯ",
    groupEn: "COMPETITION",
  },
  {
    key: "match",
    ru: "Матч-центр",
    en: "Match center",
    Icon: Activity,
    groupRu: "СОРЕВНОВАНИЯ",
    groupEn: "COMPETITION",
  },
  {
    key: "preseason",
    ru: "Предсезонье",
    en: "Preseason",
    Icon: Dumbbell,
    groupRu: "СОРЕВНОВАНИЯ",
    groupEn: "COMPETITION",
  },
  {
    key: "international",
    ru: "Сборные",
    en: "International",
    Icon: Globe,
    groupRu: "СОРЕВНОВАНИЯ",
    groupEn: "COMPETITION",
  },
  {
    key: "league",
    ru: "Таблица лиги",
    en: "League table",
    Icon: Trophy,
    groupRu: "СОРЕВНОВАНИЯ",
    groupEn: "COMPETITION",
  },
  {
    key: "stats",
    ru: "Статистика",
    en: "Statistics",
    Icon: BarChart3,
    groupRu: "СОРЕВНОВАНИЯ",
    groupEn: "COMPETITION",
  },
  {
    key: "history",
    ru: "История карьеры",
    en: "Career history",
    Icon: History,
    groupRu: "СОРЕВНОВАНИЯ",
    groupEn: "COMPETITION",
  },
  {
    key: "settings",
    ru: "Настройки",
    en: "Settings",
    Icon: Settings,
    groupRu: "СИСТЕМА",
    groupEn: "SYSTEM",
  },
] as const;
function preferredLanguage() {
  const stored = localStorage.getItem("nhlm27-language");
  return LOCALES.find(locale => locale === stored);
}

function loadCareer(data: Game) {
  const career = validateSave(data);
  career.language = preferredLanguage() ?? career.language;
  return career;
}

export default function App() {
  const { game: g, edit, setGame, error, clearError } = useGame();
  const [page, setPage] = useState("overview"),
    [creating, setCreating] = useState(false),
    [selected, setSelected] = useState("TOR"),
    [search, setSearch] = useState(""),
    [profile, setProfile] = useState<Player | null>(null),
    [conversation, setConversation] = useState<Player | null>(null),
    [talkTopic, setTalkTopic] = useState<ConversationTopic>(),
    [saved, setSaved] = useState<Game[]>([]),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [filter, setFilter] = useState("all"),
    [seed, setSeed] = useState(""),
    [language, setLanguage] = useState<Locale>(() => preferredLanguage() ?? g?.language ?? "en"),
    [continueMode, setContinueMode] = useState<ContinueMode>(() => {
      const value = localStorage.getItem("nhlm27-calendar-mode");
      return value === "week" || value === "next-event" || value === "next-game" ? value : "day";
    }),
    [splashDone, setSplashDone] = useState(false),
    [timeAdvance, setTimeAdvance] = useState<{
      from: string;
      to: string;
      days: number;
      urgent: boolean;
    }>(),
    [inboxFocus, setInboxFocus] = useState<InboxFocus | null>(null),
    [standingsOpen, setStandingsOpen] = useState(false),
    [selectedClub, setSelectedClub] = useState<string>();
  const [atTitle,setAtTitle] = useState(!g);
  const [showSettings,setShowSettings] = useState(false);
  const [showSaves,setShowSaves] = useState(false);
  useEffect(() => { localStorage.setItem("nhlm27-calendar-mode",continueMode); }, [continueMode]);
  const [dismissedDeadline, setDismissedDeadline] = useState("");
  const deadlineKey = g?.phase === "regular" && g.calendar?.date === tradeDeadlineDate(g.year) ? g.id + ":" + g.year : "";
  const previousStage = useRef<{id:string; year:number; phase:Game["phase"]} | undefined>(undefined);
  const showSeasonResults = useRef(false);
  useEffect(() => {
    if (!g) return;
    const prev = previousStage.current;
    if (prev?.id !== g.id || prev.year !== g.year) showSeasonResults.current = false;
    else if (prev.phase !== g.phase && g.phase !== "regular") {
      if (page === "match") showSeasonResults.current = true;
      else setPage("league");
    }
    previousStage.current = {id:g.id,year:g.year,phase:g.phase};
  }, [g?.id,g?.year,g?.phase,page]);
  const [database] = useState(() => newGame());
  const activeLanguage = creating ? language : g?.language ?? language;
  const ru = activeLanguage === "ru";
  function changeLanguage(locale: Locale) {
    setLanguage(locale);
    localStorage.setItem("nhlm27-language", locale);
    if (g && !creating) edit(career => { career.language = locale; });
  }
  const tr = (a: string, b: string) => (ru ? a : b);
  useEffect(() => {
    const splashDelay = navigator.userAgent.includes("HappyDOM") ? 0 : 1400;
    const timer = setTimeout(() => setSplashDone(true), splashDelay);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => gameAudio.installUnlock(), []);
  useEffect(() => {
    void setDocumentLocale(activeLanguage);
  }, [activeLanguage]);
  useEffect(() => {
    listGames()
      .then((xs) => {
        setSaved(xs);
        const last = xs.find(
          (x) =>
            x.id ===
            (localStorage.getItem("nhlm27-last") ??
              localStorage.getItem("nhlm26-last")),
        );
        if (last && !useGame.getState().game) setGame(loadCareer(last));
      })
      .catch((e) => setNotice(e.message))
      .finally(() => setReady(true));
  }, []);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 4500);
    return () => clearTimeout(t);
  }, [notice]);
  const go = (p: string) => {
    setPage(p);
    setSearch("");
    setFilter("all");
    setInboxFocus(null);
  };
  const talkAbout = (player: Player, request: PlayerRequest) => {
    setTalkTopic(talkTopicFor(request.type));
    setConversation(player);
  };
  const play = () => {
    if (g?.managerEmployment?.status === "fired") {
      setPage("strategy");
      setNotice(
        tr(
          "Совет директоров расторг контракт: эта карьера завершена",
          "The board terminated your contract: this career is over",
        ),
      );
      return;
    }
    if (g && g.phase === "regular" && g.strategySeason !== g.year) {
      setPage("strategy");
      setNotice(
        tr(
          "Сначала утвердите стратегию франшизы на сезон",
          "Choose the franchise strategy for this season first",
        ),
      );
      return;
    }
    if (g && isUserMatchday(g)) {
      setPage("match");
      return;
    }
    let reachedMatchday = false;
    let importantIds: string[] = [];
    let eventIds: string[] = [];
    let days = 0;
    const from = g?.calendar?.date ?? "";
    let to = from;
    edit((game) => {
      const existing = new Set(game.events?.map((event) => event.id));
      days = continueGame(game, continueMode);
      reachedMatchday = isUserMatchday(game);
      to = game.calendar?.date ?? from;
      importantIds = newImportantEvents(game, existing).map(
        (event) => event.id,
      );
      if (continueMode === "next-event")
        eventIds = (game.events ?? [])
          .filter((event) => !existing.has(event.id) && !event.resolved)
          .map((event) => event.id);
    });
    if (importantIds.length || eventIds.length) {
      go("inbox");
      setInboxFocus({
        ids: importantIds.length ? importantIds : eventIds,
        from,
        to,
        days,
        matchday: reachedMatchday,
        allEvents: !importantIds.length,
      });
      return;
    }
    setTimeAdvance({ from, to, days, urgent: false });
    const completeProgress = () => {
      setTimeAdvance(undefined);
      if (reachedMatchday && g?.phase === useGame.getState().game?.phase) setPage("match");
    };
    if (navigator.userAgent.includes("HappyDOM")) completeProgress();
    else window.setTimeout(completeProgress, Math.min(2200, 900 + days * 120));
    if (!reachedMatchday)
      setNotice(
        tr(
          "Время продвинуто до следующей точки календаря",
          "Time advanced to the next calendar checkpoint",
        ),
      );
  };
  async function finish(target: "end" | "deadline" | "playoffs" = "end") {
    if (!g) return;
    if (g.strategySeason !== g.year) {
      go("strategy");
      setNotice(
        tr(
          "Сначала утвердите стратегию франшизы на сезон",
          "Choose the franchise strategy for this season first",
        ),
      );
      return;
    }
    if (needsOpeningCaptain(g)) {
      go("leadership");
      setNotice(tr("Сначала назначьте капитана", "Name a captain first"));
      return;
    }
    setBusy(true);
    const copy = structuredClone(g);
    try {
      const advancing = () => target === "end" ? copy.phase !== "offseason" :
        copy.phase === "regular" && (target === "playoffs" || gameDate(copy) < tradeDeadlineDate(copy.year));
      while (advancing()) {
        for (let i = 0; i < 4 && advancing(); i++) advanceDay(copy);
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
      setGame(copy);
      go(target === "deadline" ? "trades" : "league");
      setNotice(target === "deadline" ? tr("Дедлайн обменов · рынок открыт сегодня","Trade deadline · market open today") :
        target === "playoffs" ? tr("Первый раунд плей-офф","First playoff round") : tr("Сезон завершён", "Season complete"));
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function importFile(file?: File) {
    if (!file) return;
    try {
      if (file.size > 30e6) throw Error("File exceeds 30 MB");
      const imported = validateSave(JSON.parse(await file.text()));
      imported.id = `career-${Date.now()}`;
      setGame(imported);
      setAtTitle(false);
      setShowSaves(false);
      setNotice("");
      setCreating(false);
      go("overview");
    } catch (e) {
      setNotice((e as Error).message);
    }
  }
  const notifySave = async () => {
    if (!g) return;
    try {
      await saveGame(g);
      setNotice(tr("Карьера сохранена", "Career saved"));
    } catch (e) {
      setNotice((e as Error).message);
    }
  };
  const preferences = (<>
            <div><span>{tr("Язык интерфейса","Interface language")}</span>
            <Select
              aria-label="Language"
              value={activeLanguage}
              onChange={e => changeLanguage(e.target.value as Locale)}
            >
              {LOCALES.map((locale) => (
                <option key={locale} value={locale}>
                  {LOCALE_NAMES[locale]}
                </option>
              ))}
            </Select>
            </div>
            <div><span>{tr("Музыка меню и звуковые эффекты","Menu music and sound effects")}</span><SoundControls ru={ru}/></div>
            <AudioLevel ru={ru}/>
            <div><label htmlFor="calendar-pref">{tr("Шаг календаря","Calendar advance")}</label><select id="calendar-pref" value={continueMode} onChange={e => setContinueMode(e.target.value as ContinueMode)}>
              <option value="day">{tr("Один день","One day")}</option><option value="next-game">{tr("До матча","Next match")}</option><option value="next-event">{tr("До события","Next event")}</option><option value="week">{tr("Неделя","One week")}</option></select></div>
  </>);
  if (!ready || !splashDone)
    return (
      <div className="loading game-splash">
        <GameMark size={148}/>
        <div className="splash-progress" aria-hidden="true"><i /></div>
        <small role="status">{tr("Загрузка игры…","Loading game…")}</small>
      </div>
    );
  if (atTitle) {
    const resume = g ?? saved[0];
    const club = resume?.teams.find(team => team.id === resume.user);
    return <main className="title-lobby"><section className="title-controls" aria-labelledby="lobby-heading">
      <header className="title-lockup">
        <h1 id="lobby-heading"><GameMark size={352}/></h1>
      </header>
      {club && <div className="lobby-club" style={{ "--club": club.color } as React.CSSProperties}>
        <div className="lobby-crest"><Crest team={club} size={56}/></div>
        <div className="lobby-club-info">
          <small>{tr("Текущая карьера", "Current career")}</small>
          <strong>{club.city} {club.name}</strong>
          <span>{tr(`${club.record.gp} матч. · ${club.record.pts} очк.`, `${club.record.gp} GP · ${club.record.pts} PTS`)}</span>
        </div>
      </div>}
      {resume && <button className="primary" onClick={() => { if (!g) setGame(loadCareer(resume)); setCreating(false); setAtTitle(false); }}>
        {tr("Продолжить карьеру","Continue career")} <small>{resume.calendar?.date ?? resume.year}</small></button>}
      <button className={resume ? "" : "primary"} onClick={() => {setCreating(true); setAtTitle(false);}}>
        {tr("Новая карьера","New career")} <span aria-hidden="true">＋</span></button>
      <button aria-expanded={showSaves} onClick={() => { setShowSaves(!showSaves); setShowSettings(false); }}>{tr("Загрузить карьеру","Load career")} <span>{saved.length}</span></button>
      {showSaves && <div className="title-saves">{!saved.length && <p>{tr("Сохранённых карьер пока нет.","No saved careers yet.")}</p>}{saved.map((save,index) => <button key={save.id} onClick={() => {setGame(loadCareer(save));setCreating(false);setAtTitle(false);go("overview");}}>
        <span>{index+1}. {save.teams.find(t => t.id === save.user)?.name ?? save.user}</span><span>{save.calendar?.date ?? save.year} · {tr("Тур","Round")} {save.round}</span></button>)}
        <label className="button title-import"><Upload size={16}/>{tr("Импорт карьеры из JSON","Import career from JSON")}<input type="file" accept=".json" onChange={e => importFile(e.target.files?.[0])}/></label></div>}
      <button type="button" aria-expanded={showSettings} aria-controls="lobby-settings" onClick={() => { setShowSettings(!showSettings); setShowSaves(false); }}>
        {tr("Настройки", "Settings")} <Settings size={17} aria-hidden="true"/>
      </button>
      {showSettings && <section id="lobby-settings" className="lobby-settings preference-list" aria-label={tr("Настройки игры","Game settings")}>{preferences}</section>}
      {notice && <p role="status">{notice}</p>}
    </section></main>;
  }
  if (!g || creating) {
    const team = database.teams.find((t) => t.id === selected)!;
    return (
      <div className="new-career">
        <div className="start-top">
          <button onClick={() => setAtTitle(true)} aria-label={tr("Главное меню","Main menu")}><ArrowLeft size={18}/></button>
          <Brand />
          <SoundControls ru={language === "ru"} />
          <Select
            aria-label="Language"
            value={language}
            onChange={(e) => changeLanguage(e.target.value as Locale)}
          >
            {LOCALES.map((locale) => (
              <option key={locale} value={locale}>
                {LOCALE_NAMES[locale]}
              </option>
            ))}
          </Select>
        </div>
        <div className="start-heading">
          <div>
            <div className="eyebrow">{tr("НОВАЯ КАРЬЕРА", "NEW CAREER")}</div>
            <h1>
              {tr(
                "Выберите клуб",
                "Pick a club",
              )}
            </h1>
            <p>
              {tr(
                "Вы станете генеральным менеджером. Рейтинг — сила состава на старте сезона.",
                "You take over as general manager. The rating is the roster's strength on opening day.",
              )}
            </p>
          </div>
          {g && (
            <button onClick={() => setCreating(false)}>
              <ArrowLeft size={16} />
              {tr("Вернуться", "Back")}
            </button>
          )}
        </div>
        <div className="career-layout">
          <div>
            <div className="tabs">
              {["all", "East", "West"].map((f) => (
                <button
                  key={f}
                  className={filter === f ? "active" : ""}
                  onClick={() => setFilter(f)}
                >
                  {f === "all"
                    ? tr("Все команды", "All teams")
                    : f === "East"
                      ? tr("Восток", "Eastern")
                      : tr("Запад", "Western")}
                </button>
              ))}
            </div>
            <div className="club-grid v2">
              {["Atlantic", "Metropolitan", "Central", "Pacific"]
                .filter((division) =>
                  database.teams.some(
                    (t) =>
                      t.division === division &&
                      (filter === "all" || t.conference === filter),
                  ),
                )
                .map((division) => (
                  <section key={division} className="club-division">
                    <h4>{division}</h4>
                    <div>
                      {database.teams
                        .filter(
                          (t) =>
                            t.division === division &&
                            (filter === "all" || t.conference === filter),
                        )
                        .map((t) => (
                          <button
                            key={t.id}
                            onClick={() => setSelected(t.id)}
                            className={`club-card ${selected === t.id ? "selected" : ""}`}
                            style={{ "--club": t.color } as React.CSSProperties}
                          >
                            <Crest team={t} />
                            <span>
                              <small>{t.city}</small>
                              <strong>{t.name}</strong>
                            </span>
                            <Rating value={teamOverall(t)} />
                          </button>
                        ))}
                    </div>
                  </section>
                ))}
            </div>
          </div>
          <aside
            className="club-preview v2"
            style={{ "--club": team.color } as React.CSSProperties}
          >
            <div className="club-preview-glow" aria-hidden />
            <Crest team={team} size={120} />
            <small>{team.city.toUpperCase()}</small>
            <h2>{team.name}</h2>
            <p>
              {team.conference === "East" ? "EASTERN" : "WESTERN"} CONFERENCE ·{" "}
              {team.division.toUpperCase()}
            </p>
            <div className="preview-metrics">
              <div>
                <b>{teamOverall(team)}</b>
                <small>{tr("РЕЙТИНГ", "OVERALL")}</small>
              </div>
              <div>
                <b>#{team.strengthRank ?? "—"}</b>
                <small>{tr("СИЛА В ЛИГЕ", "LEAGUE STRENGTH")}</small>
              </div>
              <div>
                <b className="difficulty">
                  {"★".repeat(Math.min(5, Math.max(1, Math.ceil((team.strengthRank ?? 16) / 6.4))))}
                </b>
                <small>{tr("СЛОЖНОСТЬ", "DIFFICULTY")}</small>
              </div>
            </div>
            <div className="preview-expect">
              <small>{tr("ОЖИДАНИЯ СОВЕТА ДИРЕКТОРОВ", "BOARD EXPECTATIONS")}</small>
              <b>
                {(team.strengthRank ?? 16) <= 6
                  ? tr("Борьба за Кубок Стэнли", "Stanley Cup contender")
                  : (team.strengthRank ?? 16) <= 14
                    ? tr("Уверенный выход в плей-офф", "Comfortable playoff spot")
                    : (team.strengthRank ?? 16) <= 22
                      ? tr("Борьба за wild card", "Wild-card race")
                      : tr("Перестройка и драфт", "Rebuild through the draft")}
              </b>
            </div>
            <div className="preview-stars">
              {[...team.players]
                .sort((a, b) => b.ovr - a.ovr)
                .slice(0, 3)
                .map((p) => (
                  <div key={p.id}>
                    {portraitUrl(p) ? <img src={portraitUrl(p)} alt="" /> : <i>{p.pos}</i>}
                    <span>
                      <b>{p.name}</b>
                      <small>
                        {p.pos} · {p.age}
                      </small>
                    </span>
                    <Rating value={p.ovr} />
                  </div>
                ))}
            </div>
            <label>
              {tr("Код карьеры (необязательно)", "Career seed (optional)")}
              <input
                type="number"
                value={seed}
                placeholder={tr("Случайный при создании", "Random on creation")}
                onChange={(e) => setSeed(e.target.value)}
              />
            </label>
            <button
              className="primary"
              onClick={() => {
                const careerSeed = seed.trim() ? Number(seed) : crypto.getRandomValues(new Uint32Array(1))[0];
                const career = newGame(selected, careerSeed, language);
                setSeed("");
                career.language = language;
                ensureDraft(career);
                ensureManagementState(career);
                setGame(career);
                setCreating(false);
                go("overview");
              }}
            >
              {tr("Начать карьеру", "Start career")}
              <ArrowUpRight size={18} />
            </button>
            <p className="note">
              {tr(
                "Составы и статистика: NHL API. Контракты: публичный снимок CapWages 2026/27 с явной пометкой несовпавших записей.",
                "Rosters and statistics: NHL API. Contracts: public CapWages 2026/27 snapshot with unmatched records clearly marked.",
              )}
            </p>
          </aside>
        </div>

      </div>
    );
  }
  if (g.phase === "offseason" && (g.seasonSummit?.year !== g.year || g.seasonSummit.stage !== "done"))
    return <SeasonSummit game={g} edit={edit} finish={() => go(g.managerEmployment?.status === "fired" ? "strategy" : "draft")}/>;
  ensureManagementState(g);
  ensureFranchiseWorld(g);
  const team = g.teams.find((t) => t.id === g.user)!;
  const sorted = standings(g.teams);
  const importantUnread = unreadImportantCount(g);
  const conference = standings(
    g.teams.filter((t) => t.conference === team.conference),
  );
  const fixture = g.schedule.find(
    (f) => f.round === g.round && [f.home, f.away].includes(g.user),
  );
  const opponent = fixture
    ? g.teams.find(
        (t) => t.id === (fixture.home === g.user ? fixture.away : fixture.home),
      )
    : undefined;
  const title = nav.find((n) => n.key === page)!;
  const salary = rosterCharge(team.players);
  const roster = team.players.filter(
    (p) =>
      (filter === "all" || p.pos === filter) &&
      p.name.toLowerCase().includes(search.toLowerCase()),
  );
  const leader = [...team.players].sort(
    (a, b) => b.stats.g + b.stats.a - a.stats.g - a.stats.a,
  )[0];
  const teamTable = (teams: Team[], compact = false) => (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>{tr("КОМАНДА", "TEAM")}</th>
            <th>GP</th>
            <th>W</th>
            <th>L</th>
            <th>OT</th>
            <th>PTS</th>
            {!compact && (
              <>
                <th>GF</th>
                <th>GA</th>
                <th>DIFF</th>
                <th>{tr("ФОРМА", "FORM")}</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {teams.map((t, i) => (
            <tr key={t.id} className={t.id === g.user ? "my-team" : ""}>
              <td className="muted">{i + 1}</td>
              <td>
                <div className="team-cell">
                  <ClubLink team={t} crest={28} className="team-link">
                    <strong>{compact ? t.id : `${t.city} ${t.name}`}</strong>
                  </ClubLink>
                  {t.id === g.user && <span className="you">YOU</span>}
                </div>
              </td>
              <td>{t.record.gp}</td>
              <td>{t.record.w}</td>
              <td>{t.record.l}</td>
              <td>{t.record.otl}</td>
              <td className="bright">{t.record.pts}</td>
              {!compact && (
                <>
                  <td>{t.record.gf}</td>
                  <td>{t.record.ga}</td>
                  <td>{t.record.gf - t.record.ga}</td>
                  <td>
                    <div className="form">
                      {t.record.form.map((f, j) => (
                        <i key={j} className={f}>
                          {f}
                        </i>
                      ))}
                    </div>
                  </td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  const scheduleRows = (count = g.schedule.length/16) =>
    g.schedule
      .filter((f) => [f.home, f.away].includes(g.user))
      .slice(
        count === g.schedule.length/16 ? 0 : Math.max(0, g.round - 1),
        count === g.schedule.length/16 ? count : g.round + count - 1,
      )
      .map((f) => {
        const opp = g.teams.find(
          (t) => t.id === (f.home === g.user ? f.away : f.home),
        )!;
        return (
          <div key={f.id} className="fixture-row">
            <time>
              {dateForRound(g, f.round).toLocaleDateString(
                ru ? "ru-RU" : "en-GB",
                { day: "2-digit", month: "short" },
              )}
            </time>
            <span className="venue">{f.home === g.user ? "H" : "A"}</span>
            <ClubLink team={opp} crest={28}>
              <strong>
                {opp.city} {opp.name}
              </strong>
            </ClubLink>
            {f.result ? (
              <b>
                {f.result.goals[f.home === g.user ? 0 : 1]} –{" "}
                {f.result.goals[f.home === g.user ? 1 : 0]}{" "}
                {f.result.so ? "SO" : f.result.ot ? "OT" : ""}
              </b>
            ) : (
              <span className="muted">
                {f.round === g.round ? tr("СЛЕДУЮЩИЙ", "UP NEXT") : "19:00"}
              </span>
            )}
          </div>
        );
      });
  let content: ReactNode;
  if (page === "development") content = <><TrainingCenter game={g} edit={edit} /><DevelopmentDesk game={g} edit={edit}/></>;
  else if (page === "leagues")
    content = <LeagueCenter game={g} onPlayer={setProfile} />;
  else if (page === "injuries")
    content = <InjuryCenter game={g} onPlayer={setProfile} />;
  else if (page === "player-search") content = <PlayerDirectory game={g}/>;
  else if (page === "contracts")
    content = <ContractCenter game={g} edit={edit} onChooseStrategy={()=>go("strategy")} />;
  else if (page === "trades") content = <TradeCenter game={g} edit={edit} />;
  else if (page === "staff") content = <StaffCenter game={g} edit={edit} />;
  else if (page === "clubs")
    content = (
      <ClubCenter
        game={g}
        initialClub={selectedClub}
        onSelectClub={setSelectedClub}
        onPlayer={setProfile}
        onTrade={() => go("trades")}
      />
    );
  else if (page === "news") content = <LeagueNews game={g}/>;
  else if (page === "press") content = <PressCenter game={g} edit={edit} />;
  else if (page === "draft")
    content = (
      <DraftCenter game={g} edit={edit} tr={tr} onStaff={() => go("staff")} />
    );
  else if (page === "overview")
    content = (
      <>
        <div className="page-intro">
          <div>
            <span className="eyebrow">
              {tr("КАБИНЕТ ГЕНЕРАЛЬНОГО МЕНЕДЖЕРА", "GENERAL MANAGER’S OFFICE")}
            </span>
            <h1>
              {tr(
                "Новый день. Новые возможности.",
                "A new day. A new opportunity.",
              )}
            </h1>
            <p>
              {tr(
                "Сводка на сегодня.",
                "Today's briefing.",
              )}
            </p>
          </div>
          <span className="season-tag">
            {g.year} / {String(g.year + 1).slice(2)}
            <small>
              {g.phase === "regular"
                ? tr("РЕГУЛЯРНЫЙ СЕЗОН", "REGULAR SEASON")
                : g.phase === "playoffs"
                  ? "PLAYOFFS"
                  : tr("МЕЖСЕЗОНЬЕ", "OFFSEASON")}
            </small>
          </span>
        </div>
        <DailyHeadquarters game={g} edit={edit} go={go} onPlayer={setProfile} onTalk={talkAbout} />
        <div className="metrics">
          <Metric
            label={tr("МЕСТО В КОНФЕРЕНЦИИ", "CONFERENCE POSITION")}
            value={`${conference.findIndex((t) => t.id === g.user) + 1}`}
            suffix="/ 16"
            detail={
              team.conference === "East"
                ? tr("Восточная конференция", "Eastern conference")
                : tr("Западная конференция", "Western conference")
            }
          />
          <Metric
            label={tr("ОЧКИ", "POINTS")}
            value={team.record.pts}
            suffix={`${team.record.gp} GP`}
            detail={`${team.record.w} W · ${team.record.l} L · ${team.record.otl} OT`}
          />
          <Metric
            label={tr("РАЗНИЦА ШАЙБ", "GOAL DIFFERENTIAL")}
            value={`${team.record.gf - team.record.ga >= 0 ? "+" : ""}${team.record.gf - team.record.ga}`}
            detail={`${team.record.gf} GF / ${team.record.ga} GA`}
          />
          <Metric
            label={tr("МЕСТО ПОД ПОТОЛКОМ", "CAP SPACE")}
            value={`$${(g.rules.cap - salary).toFixed(1)}`}
            suffix="M"
            detail={`${tr("Потолок", "Cap")} $${g.rules.cap.toFixed(1)}M · ${tr("демо-правила", "demo rules")}`}
          />
        </div>
        <div className="overview-grid">
          <div className="main-column">
            <section className="next-game">
              <div className="panel-title">
                <h3>{tr("СЛЕДУЮЩИЙ МАТЧ", "NEXT MATCH")}</h3>
                <span className="live-dot">
                  {tr("ГОТОВЫ К ИГРЕ", "READY TO PLAY")}
                </span>
              </div>
              <div className="next-content">
                <div>
                  <ClubLink team={team} crest={80} className="next-club">
                    <h2>
                      {team.city}
                      <small>{team.name}</small>
                    </h2>
                  </ClubLink>
                </div>
                <div className="versus">
                  <span>
                    {fixture
                      ? dateForRound(g).toLocaleDateString(
                          ru ? "ru-RU" : "en-GB",
                          { day: "numeric", month: "long" },
                        )
                      : g.phase === "offseason"
                        ? tr("Сезон завершён", "Season complete")
                        : "PLAYOFFS"}
                  </span>
                  <b>VS</b>
                  <small>
                    {fixture
                      ? fixture.home === g.user
                        ? tr("ДОМАШНЯЯ ПЛОЩАДКА", "HOME ICE")
                        : tr("ВЫЕЗДНОЙ МАТЧ", "AWAY GAME")
                      : tr("Борьба за Кубок", "The road to the Cup")}
                  </small>
                </div>
                <div>
                  {opponent ? (
                    <>
                      <ClubLink team={opponent} crest={80} className="next-club">
                        <h2>
                          {opponent.city}
                          <small>{opponent.name}</small>
                        </h2>
                      </ClubLink>
                    </>
                  ) : (
                    <Trophy size={74} color="#baa775" />
                  )}
                </div>
              </div>
              <div className="next-bottom">
                <span>
                  <i className="status-dot" />
                  {tr("Состав готов", "Lineup ready")} · {teamOverall(team)} OVR
                </span>
                <button onClick={() => go("tactics")}>
                  {tr("Подготовить команду", "Prepare team")}
                  <ArrowUpRight size={16} />
                </button>
              </div>
            </section>
            <Panel
              title={tr("КАЛЕНДАРЬ КОМАНДЫ", "TEAM SCHEDULE")}
              extra={
                <button className="text-button" onClick={() => go("schedule")}>
                  {tr("Весь календарь", "Full schedule")}
                  <ChevronRight size={14} />
                </button>
              }
            >
              {scheduleRows(5)}
            </Panel>
            <Panel title={tr("ИЗ КАБИНЕТА ТРЕНЕРА", "FROM THE COACH’S OFFICE")}>
              <div className="coach-note">
                <span className="avatar">AC</span>
                <div>
                  <strong>
                    {tr(
                      "Сыгранность начинается со звеньев",
                      "Chemistry starts with your lines",
                    )}
                  </strong>
                  <p>
                    {tr(
                      "Первые два звена получают больше игрового времени. Сильный пас и командная игра повышают качество моментов. Проверьте готовность вратаря перед матчем.",
                      "Your top two lines get more ice time. Passing and teamwork improve chance quality. Check your goalie’s condition before the game.",
                    )}
                  </p>
                  <button className="text-button" onClick={() => go("tactics")}>
                    {tr("Перейти к тактике", "Review tactics")}
                    <ArrowUpRight size={14} />
                  </button>
                </div>
              </div>
            </Panel>
          </div>
          <div className="side-column">
            <Panel
              title={tr("ТУРНИРНАЯ ТАБЛИЦА", "STANDINGS")}
              extra={
                <button
                  className="icon-button"
                  aria-label="League"
                  onClick={() => go("league")}
                >
                  <ArrowUpRight size={16} />
                </button>
              }
            >
              <div className="subheading">
                {team.division.toUpperCase()} DIVISION
              </div>
              {teamTable(
                standings(g.teams.filter((t) => t.division === team.division)),
                true,
              )}
            </Panel>
            <Panel title={tr("В ЦЕНТРЕ ВНИМАНИЯ", "PLAYER SPOTLIGHT")}>
              <button className="spotlight" onClick={() => setProfile(leader)}>
                <span
                  className="jersey"
                  style={{ "--club": team.color } as React.CSSProperties}
                >
                  {leader.number}
                </span>
                <div>
                  <small>
                    {leader.pos} · {leader.nation}
                  </small>
                  <h3>
                    <PlayerLink player={leader} />
                  </h3>
                  <span>
                    {leader.stats.g} G <i>·</i> {leader.stats.a} A <i>·</i>{" "}
                    {leader.stats.g + leader.stats.a} PTS
                  </span>
                </div>
                <Rating value={leader.ovr} />
              </button>
            </Panel>
          </div>
        </div>
      </>
    );
  else if (page === "roster")
    content = (
      <>
        <PageTitle
          title={tr("Состав команды", "Team roster")}
          sub={`${team.city} ${team.name} · NHL ${team.players.length} + AHL ${(team.farm ?? []).length}`}
        />
        <div className="toolbar">
          <div className="tabs">
            {["all", "LW", "C", "RW", "D", "G"].map((p) => (
              <button
                className={filter === p ? "active" : ""}
                key={p}
                onClick={() => setFilter(p)}
              >
                {p === "all" ? tr("Все игроки", "All players") : p}
              </button>
            ))}
          </div>
          <input
            placeholder={tr("Найти игрока…", "Search players…")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Panel
          title={tr("ОСНОВНОЙ СОСТАВ NHL", "NHL FIRST TEAM")}
          extra={<span className="tag">NHL · {team.players.length}</span>}
        >
          <PlayerTable
            players={roster}
            onSelect={setProfile}
            lang={g.language}
            onAssign={(id) => edit((world) => sendToFarm(world, id))}
          />
        </Panel>
        <FarmCenter game={g} edit={edit} onPlayer={setProfile} />
      </>
    );
  else if (page === "tactics")
    content = (
      <>
        <TacticalCenter
          team={team}
          language={g.language}
          onPlayer={setProfile}
          change={(fn) =>
            edit((current) =>
              fn(current.teams.find((t) => t.id === current.user)!),
            )
          }
        />
        <details className="legacy-tactics">
          <summary>{tr("Табличный редактор звеньев", "Table line editor")}</summary>{" "}
          <TacticsView
            game={g}
            team={team}
            edit={edit}
            tr={tr}
            onSelect={setProfile}
          />
        </details>
      </>
    );
  else if (page === "match" && g.phase === "regular" && g.strategySeason !== g.year && isUserMatchday(g))
    content = <StrategyCenter game={g} edit={edit} />;
  else if (page === "match")
    content = (
      <MatchdayHub
        game={g}
        edit={edit}
        onExit={() => {go(showSeasonResults.current ? "league" : "overview");showSeasonResults.current=false;}}
        onChooseCaptain={() => go("leadership")}
        onPlayer={setProfile}
      />
    );
  else if (page === "schedule") content = <DailyCalendar game={g} />;
  else if (page === "preseason")
    content = <PreseasonCenter game={g} edit={edit} />;
  else if (page === "international")
    content = <InternationalCenter game={g} />;
  else if (page === "strategy")
    content = <StrategyCenter game={g} edit={edit} />;
  else if (page === "leadership")
    content = <LeadershipCenter key={g.id + ":" + g.year} game={g} edit={edit} onChooseStrategy={()=>go("strategy")} />;
  else if (page === "league")
    content = (
      <LeagueStandings key={g.id} game={g} rankings={g.teams.some(club => club.strengthRating) && (
          <Panel
            title={tr(
              g.year === 2026
                ? "РЕЙТИНГ СИЛЫ · NHL 2026/27"
                : `РЕЙТИНГ СИЛЫ · ${g.year}/${String(g.year + 1).slice(2)}`,
              g.year === 2026
                ? "POWER RANKING · NHL 2026/27"
                : `POWER RANKING · ${g.year}/${String(g.year + 1).slice(2)}`,
            )}
          >
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>{tr("КОМАНДА", "TEAM")}</th>
                    <th>OVR</th>
                    {g.year === 2026 && (
                      <>
                        <th>{tr("РЕАЛЬНЫЙ P%", "REAL PCT")}</th>
                        <th>{tr("РАЗНИЦА", "DIFF")}</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {teamsByStrength(g.teams).map((club, index) => (
                      <tr
                        key={club.id}
                        className={club.id === g.user ? "my-team" : ""}
                      >
                        <td className="muted">{index + 1}</td>
                        <td>
                          <div className="team-cell">
                            <ClubLink team={club} crest={28}>
                              <strong>
                                {club.city} {club.name}
                              </strong>
                            </ClubLink>
                          </div>
                        </td>
                        <td>
                          <Rating value={teamOverall(club)} />
                        </td>
                        {g.year === 2026 && (
                          <>
                            <td>
                              {club.realWorldForm
                                ? `${(club.realWorldForm.pointPct * 100).toFixed(1)}%`
                                : "—"}
                            </td>
                            <td>
                              {club.realWorldForm
                                ? `${club.realWorldForm.goalDifferential >= 0 ? "+" : ""}${club.realWorldForm.goalDifferential}`
                                : "—"}
                            </td>
                          </>
                        )}
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <p className="note">
              {tr(
                "Рейтинг клуба — средний OVR основного состава, округлённый до целого, плюс 8.",
                "Club rating is the active roster’s average OVR, rounded to the nearest integer, plus 8.",
              )}
            </p>
          </Panel>
      )}/>
    );
  else if (page === "stats") {
    const ratingLeaders = g.teams
      .flatMap((club) =>
        [...club.players, ...(club.farm ?? [])].map((player) => ({
          player,
          club,
        })),
      )
      .sort(
        (a, b) =>
          b.player.ovr - a.player.ovr ||
          (a.player.ratingRank ?? 999) - (b.player.ratingRank ?? 999),
      );
    const players = g.teams
      .flatMap((t) => t.players)
      .filter((p) => p.pos !== "G")
      .sort(
        (a, b) =>
          b.stats.g + b.stats.a - a.stats.g - a.stats.a ||
          b.stats.g - a.stats.g,
      );
    content = (
      <>
        <PageTitle
          title={tr("Лидеры лиги", "League leaders")}
          sub={
            g.phase === "regular"
              ? tr("Статистика регулярного сезона", "Regular season statistics")
              : tr(
                  "Статистика плей-офф · регулярный сезон в профиле игрока",
                  "Playoff statistics · regular season in player profiles",
                )
          }
        />
        {g.phase === "regular" && (
          <Panel title={tr("ГОНКА ЗА НАГРАДАМИ", "AWARD RACE")}>
            <AwardRace game={g} onPlayer={setProfile} />
          </Panel>
        )}
        {g.phase !== "regular" &&
          !!g.awards?.some((award) => award.year === g.year) && (
            <Panel title={tr("НАГРАДЫ СЕЗОНА", "SEASON AWARDS")}>
              <AwardHistory
                game={g}
                awards={g.awards!.filter((award) => award.year === g.year)}
              />
            </Panel>
          )}
        <Panel
          title={tr("РЕЙТИНГ ИГРОКОВ · TOP 50", "PLAYER RATINGS · TOP 50")}
        >
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>{tr("ИГРОК", "PLAYER")}</th>
                  <th>{tr("КЛУБ", "CLUB")}</th>
                  <th>POS</th>
                  <th>{tr("ВОЗР.", "AGE")}</th>
                  <th>OVR</th>
                  <th>POT</th>
                </tr>
              </thead>
              <tbody>
                {ratingLeaders.slice(0, 50).map(({ player, club }, index) => (
                  <tr key={player.id} onClick={() => setProfile(player)}>
                    <td className="muted">{index + 1}</td>
                    <td>
                      <PlayerLink player={player}>
                        <strong>{player.name}</strong>
                      </PlayerLink>
                      <small>
                        {player.ratingSource === "nhl-stats-model"
                          ? "NHL STATS MODEL"
                          : "GAME GENERATED"}
                      </small>
                    </td>
                    <td>
                      <div className="team-cell">
                        <ClubLink team={club} crest={25} label="id" />
                      </div>
                    </td>
                    <td>
                      <span className="position">{player.pos}</span>
                    </td>
                    <td>{player.age}</td>
                    <td>
                      <Rating value={player.ovr} />
                    </td>
                    <td>
                      <PotentialCell player={player} game={g} compact />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
        <Panel title={tr("БОМБАРДИРЫ · TOP 50", "SCORING · TOP 50")}>
          <PlayerTable
            players={players.slice(0, 50)}
            onSelect={setProfile}
            lang={g.language}
            showClub
          />
        </Panel>
        <Panel title={tr("ВРАТАРИ", "GOALTENDERS")}>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>{tr("ИГРОК", "PLAYER")}</th>
                  <th>GP</th>
                  <th>W</th>
                  <th>SA</th>
                  <th>GA</th>
                  <th>SV%</th>
                  <th>GAA</th>
                  <th>{tr("ОЦЕНКА", "AV RAT")}</th>
                </tr>
              </thead>
              <tbody>
                {g.teams
                  .flatMap((t) => t.players)
                  .filter((p) => p.pos === "G")
                  .sort((a, b) => b.stats.wins - a.stats.wins)
                  .slice(0, 32)
                  .map((p) => (
                    <tr key={p.id} onClick={() => setProfile(p)}>
                      <td>
                        <PlayerLink player={p} />
                      </td>
                      <td>{p.stats.gp}</td>
                      <td>{p.stats.wins}</td>
                      <td>{p.stats.sa}</td>
                      <td>{p.stats.ga}</td>
                      <td>
                        {p.stats.sa
                          ? ((1 - p.stats.ga / p.stats.sa) * 100).toFixed(1)
                          : "—"}
                      </td>
                      <td>
                        {p.stats.toi
                          ? ((p.stats.ga * 60) / p.stats.toi).toFixed(2)
                          : "—"}
                      </td>
                      <td>
                        <SeasonRating player={p} />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </>
    );
  } else if (page === "finances")
    content = (
      <>
        <PageTitle
          title={tr("Финансы клуба", "Club finances")}
          sub={tr(
            "Проверенные AAV и оставшиеся обязательства · миллионы долларов США",
            "Verified AAV and remaining commitments · USD millions",
          )}
        />
        <div className="metrics">
          <Metric
            label={tr("ЗАРПЛАТНАЯ ВЕДОМОСТЬ", "PAYROLL")}
            value={`$${salary.toFixed(2)}M`}
          />
          <Metric
            label={tr("ПОТОЛОК ЗАРПЛАТ", "SALARY CAP")}
            value={`$${g.rules.cap}M`}
          />
          <Metric
            label={tr("СВОБОДНО", "AVAILABLE")}
            value={`$${(g.rules.cap - salary).toFixed(2)}M`}
          />
        </div>
        <CapStudio game={g}/>
        <Panel
          title={tr("КОНТРАКТЫ", "CONTRACTS")}
          extra={
            <label>
              {tr("Демо-потолок, $M", "Demo cap, $M")}{" "}
              <input
                className="cap-input"
                type="number"
                min={salary}
                max="300"
                value={g.rules.cap}
                onChange={(e) =>
                  edit((x) => {
                    x.rules.cap = Math.max(
                      salary,
                      Math.min(300, +e.target.value),
                    );
                  })
                }
              />
            </label>
          }
        >
          <table>
            <thead>
              <tr>
                <th>{tr("ИГРОК", "PLAYER")}</th>
                <th>POS</th>
                <th>AAV</th>
                <th>{tr("ЛЕТ", "YEARS")}</th>
                <th>{tr("ОСТАТОК", "REMAINING")}</th>
                <th>{tr("ИСТЕКАЕТ", "EXPIRY")}</th>
              </tr>
            </thead>
            <tbody>
              {[...team.players]
                .sort((a, b) => b.salary - a.salary)
                .map((p) => (
                  <tr key={p.id}>
                    <td>
                      <PlayerLink player={p} />
                    </td>
                    <td>{p.pos}</td>
                    <td>${p.salary.toFixed(2)}M</td>
                    <td>{p.years}</td>
                    <td>
                      $
                      {(p.contractRemainingValue ?? p.salary * p.years).toFixed(
                        2,
                      )}
                      M
                    </td>
                    <td>
                      {p.contractExpiryYear ?? g.year + p.years}{" "}
                      {p.contractStatus ?? ""}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </Panel>
        <p className="note">
          {tr(
            "Продления и свободные агенты — в разделе «Контракты и рынок».",
            "Extensions and free agents are in Contracts & market.",
          )}
        </p>
      </>
    );
  else if (page === "inbox")
    content = (
      <DecisionInbox
        key={inboxFocus?.ids.join() ?? "inbox"}
        game={g}
        edit={edit}
        go={go}
        focus={inboxFocus}
        onDismissFocus={() => setInboxFocus(null)}
        onTalk={talkAbout}
      />
    );
  else if (page === "history")
    content = (
      <>
        <PageTitle
          title={tr("Ваша история", "Your legacy")}
          sub={`${team.city} ${team.name}`}
        />
        <Panel title={tr("ЗАЛ СЛАВЫ КАРЬЕРЫ", "CAREER RECORD")}>
          {!g.history.length ? (
            <div className="empty">
              <Trophy size={42} />
              <h3>
                {tr(
                  "Первая глава ещё пишется",
                  "The first chapter is still being written",
                )}
              </h3>
              <p>
                {tr(
                  "Завершите сезон, чтобы увидеть чемпиона и свой результат.",
                  "Finish a season to see the champion and your record.",
                )}
              </p>
            </div>
          ) : (
            g.history.map((h) => (
              <div className="fixture-row" key={h.year}>
                <b>
                  {h.year}/{h.year + 1}
                </b>
                <Trophy size={22} />
                <strong>
                  <ClubLink id={h.champion} />
                </strong>
                <span>
                  {h.points} PTS · {g.user}
                </span>
              </div>
            ))
          )}
        </Panel>
        {!!g.clubMatchHistory?.length && (
          <Panel title={tr("Матчи клуба", "Club results")}>
            {g.clubMatchHistory.slice().reverse().map(m => (
              <div className="fixture-row" key={m.date + m.away + m.home}>
                <b>{m.date}</b><ClubLink id={m.away} /><strong>{m.goals[1]} : {m.goals[0]}</strong>
                <ClubLink id={m.home} /><span>{m.so ? "SO" : m.ot ? "OT" : ""}</span><ScoringSummary events={m.events} ru={ru}/>
              </div>
            ))}
          </Panel>
        )}
        {!!g.awards?.length && (
          <Panel title={tr("НАГРАДЫ ЛИГИ", "LEAGUE AWARDS")}>
            <AwardHistory game={g} awards={g.awards} />
          </Panel>
        )}
      </>
    );
  else
    content = (
      <>
        <PageTitle
          title={tr("Настройки игры", "Game settings")}
          sub={tr(
            "Автосохранение после каждого действия",
            "Autosave after every action",
          )}
        />
        <Panel title={tr("ТЕКУЩАЯ КАРЬЕРА", "CURRENT CAREER")}>
          <div className="settings-actions">
            <button onClick={async () => {await saveGame(g); setSaved(await listGames()); setAtTitle(true);}}>{tr("Главное меню","Main menu")}</button>
            <button onClick={notifySave}>
              <Save size={17} />
              {tr("Сохранить", "Save")}
            </button>
            <button onClick={() => exportGame(g)}>
              <Download size={17} />
              {tr("Экспорт JSON", "Export JSON")}
            </button>
          </div>
        </Panel>
        <Panel title={tr("Параметры игры","Game preferences")}>
          <div className="preference-list">
            {preferences}
            {(!g.dataSource || g.dataSource.kind === "fictional") && (
              <button
                onClick={() => {
                  edit(applyOfficialIdentitySnapshot);
                  setNotice(
                    tr(
                      "Личности и эмблемы обновлены",
                      "Identities and crests updated",
                    ),
                  );
                }}
              >
                {tr(
                  "Подключить составы NHL 2026/27",
                  "Apply NHL 2026/27 identities",
                )}
              </button>
            )}
            {g.dataSource?.kind === "official-identities-demo-ratings" &&
              g.year === 2026 && (
                <button
                  onClick={() => {
                    edit(applyOfficialRatingsSnapshot);
                    setNotice(
                      tr(
                        "Рейтинги игроков и команд обновлены",
                        "Player and team ratings updated",
                      ),
                    );
                  }}
                >
                  {tr(
                    "Обновить реальные рейтинги",
                    "Apply statistics-based ratings",
                  )}
                </button>
              )}
            {!g.dataSource?.contractSource && g.year === 2026 && (
              <button
                onClick={() => {
                  edit(applyOfficialContractSnapshot);
                  setNotice(
                    tr(
                      "Контракты NHL обновлены",
                      "NHL contracts applied",
                    ),
                  );
                }}
              >
                {tr(
                  "Подключить проверенные контракты",
                  "Apply verified contracts",
                )}
              </button>
            )}
            {!g.dataSource?.injurySource && g.year === 2026 && (
              <button
                onClick={() => {
                  edit(applyOfficialInjurySnapshot);
                  setNotice(tr("Лазарет NHL обновлён", "NHL injuries applied"));
                }}
              >
                {tr("Обновить реальный лазарет", "Apply real injury list")}
              </button>
            )}
            {!g.dataSource?.minorsSource && g.year === 2026 && (
              <button
                onClick={() => {
                  edit(applyMinorLeagueSnapshot);
                  setNotice(
                    tr("Составы AHL/OHL подключены", "AHL/OHL rosters applied"),
                  );
                }}
              >
                {tr("Подключить составы AHL/OHL", "Apply AHL/OHL rosters")}
              </button>
            )}
          </div>
        </Panel>
        <Panel title={tr("Конфиденциальность и данные","Privacy and data")}>
          <div className="about-text"><p>{tr("Карьеры автоматически сохраняются в IndexedDB этого браузера. Настройки звука, шаг календаря и последняя открытая карьера хранятся локально. Очистка данных сайта удаляет сохранения.","Careers are saved automatically in this browser’s IndexedDB. Audio preferences, calendar settings and the last career are stored locally. Clearing site data removes saves.")}</p>
          <p>{tr("Экспорт JSON сохраняет копию вашей карьеры на устройстве. Чтобы восстановить её, выберите «Загрузить карьеру» в главном меню. При загрузке внешних шрифтов, портретов и эмблем браузер обращается к поставщикам этих ресурсов.","JSON export creates a local backup. Choose Load career in the main menu to restore it. External fonts, portraits and crests are requested from their respective providers.")}</p></div>
        </Panel>
        <Panel title={tr("ОБ ЭТОЙ ВЕРСИИ", "ABOUT THIS VERSION")}>
          <div className="about-text">
            <p>
              {tr(
                "NHL Manager 27 — хоккейный менеджер с карьерой за один из 32 клубов, матчами в 3D, драфтом и рынком обменов.",
                "NHL Manager 27 is a hockey management game with 32 clubs, 3D matches, the draft and a trade market.",
              )}
            </p>
            <p>
              {tr(
                "Это не официальная и не лицензированная игра NHL. Составы и статистика получены из публичных NHL API; контракты — из публичных ведомостей CapWages. OVR является нашей производной моделью, а динамика формы и развития — игровой симуляцией.",
                "This is not an official or licensed NHL game. Rosters and statistics use public NHL APIs; contracts use public CapWages tables. OVR is our derived model, while form and development changes are game simulation.",
              )}
            </p>
          </div>
        </Panel>
      </>
    );
  const openClub = (id: string) => {
    setProfile(null);
    setSelectedClub(id);
    go("clubs");
  };
  return (
    <EntityLinkProvider
      value={{
        game: g,
        openPlayer: (player) =>
          setProfile(
            typeof player === "string"
              ? (findPlayer(g, player) ?? null)
              : player,
          ),
        openClub,
      }}
    >
    <div className="app">
      <aside className="sidebar">
        <Brand />
        <div className="club-identity">
          <Crest team={team} size={42} />
          <div>
            <strong>{team.city}</strong>
            <small>{team.name}</small>
          </div>
          <span className="status-dot" />
        </div>
        <nav>
          {nav.map(
            ({ key, ru: labelRu, en: labelEn, Icon, groupRu, groupEn }, i) => (
              <div key={key}>
                {(i === 0 || nav[i - 1].groupRu !== groupRu) && (
                  <div className="nav-label">{ru ? groupRu : groupEn}</div>
                )}
                <button
                  className={page === key ? "active" : ""}
                  onClick={() => go(key)}
                >
                  <Icon size={17} />
                  <span>{ru ? labelRu : labelEn}</span>
                  {key === "inbox" && (
                    <em>
                      {g.events?.filter(
                        (event) => !event.read && !event.resolved,
                      ).length ?? g.news.length}
                    </em>
                  )}
                  {key === "inbox" && importantUnread > 0 && (
                    <em
                      className="important-count"
                      title={tr("Непрочитанные важные", "Unread important")}
                    >
                      !{importantUnread}
                    </em>
                  )}
                </button>
              </div>
            ),
          )}
        </nav>
        <div className="sidebar-bottom">
          <div className="manager-avatar">GM</div>
          <div>
            <strong>{tr("Генеральный менеджер", "General manager")}</strong>
            <small>
              {tr("Карьера · локальное сохранение", "Career · local save")}
            </small>
          </div>
        </div>
      </aside>
      <main>
        <header className="topbar">
          <div className="breadcrumb">
            {team.id}
            <ChevronRight size={14} />
            <span>{ru ? title.ru : title.en}</span>
          </div>
          <div className="top-actions">
            <span className="top-club-record">
              <b>
                {team.record.w}-{team.record.l}-{team.record.otl}
              </b>
              <small>
                {team.record.pts} PTS ·{" "}
                {team.record.gf - team.record.ga >= 0 ? "+" : ""}
                {team.record.gf - team.record.ga}
              </small>
            </span>
            <button
              className="standings-quick"
              onClick={() => setStandingsOpen(true)}
            >
              <Trophy size={15} />
              <span>{tr("Таблица", "Standings")}</span>
              <b>#{sorted.findIndex((club) => club.id === g.user) + 1}</b>
            </button>
            <button
              className="game-date calendar-shortcut"
              onClick={() => go("schedule")}
            >
              <CalendarDays size={15} />
              {g.phase === "regular"
                ? new Date(`${gameDate(g)}T00:00:00Z`).toLocaleDateString(
                    ru ? "ru-RU" : "en-GB",
                    {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    },
                  )
                : g.phase === "playoffs"
                  ? "PLAYOFFS"
                  : tr("Межсезонье", "Offseason")}
            </button>
            {importantUnread > 0 && (
              <button
                className="inbox-quick"
                aria-label={tr("Важные сообщения", "Important messages")}
                onClick={() => {
                  go("inbox");
                  // Open straight on the "important" tab (no stop banner).
                  setInboxFocus({
                    ids: [],
                    from: "",
                    to: "",
                    days: 0,
                    matchday: false,
                  });
                }}
              >
                <Mail size={15} />
                <em>{importantUnread}</em>
              </button>
            )}
            <SoundControls ru={ru} />
            <button
              className="icon-button"
              aria-label="Save"
              onClick={notifySave}
            >
              <Save size={18} />
            </button>
            {g.phase !== "offseason" && (
              <Select
                className="continue-select"
                aria-label={tr("Режим продолжения", "Continue mode")}
                value={continueMode}
                onChange={(event) =>
                  setContinueMode(event.target.value as ContinueMode)
                }
              >
                <option value="day">{tr("1 день", "1 day")}</option>
                <option value="next-game">
                  {tr("До матча", "To next game")}
                </option>
                <option value="next-event">
                  {tr("До события", "To next event")}
                </option>
                <option value="week">{tr("7 дней", "7 days")}</option>
              </Select>
            )}
            {g.phase === "offseason" &&
              (g.freeAgentOffers ?? []).some(
                (offer) => offer.status === "pending",
              ) && (
                <button
                  className="text-button"
                  onClick={() => edit((world) => advanceDay(world))}
                >
                  {tr("Следующий день", "Next day")} <ChevronRight size={14} />
                </button>
              )}
            <button
              className="primary"
              disabled={busy}
              onClick={() => {
                if (g.managerEmployment?.status === "fired") {
                  go("strategy");
                  setNotice(
                    tr(
                      "Вы уволены советом директоров — карьера завершена",
                      "You were dismissed by the board — career over",
                    ),
                  );
                } else if (g.phase === "offseason") {
                  if (g.draft?.status !== "complete") {
                    if (g.draft?.status !== "draft") edit(world => prepareLottery(world));
                    go("draft");
                    return;
                  }
                  if (
                    (g.freeAgentOffers ?? []).some(
                      (offer) => offer.status === "pending",
                    )
                  ) {
                    go("contracts");
                    setNotice(
                      tr(
                        "Сначала дождитесь ответа по отправленным контрактам или отзовите предложения.",
                        "Resolve pending contract offers or withdraw them before starting the next season.",
                      ),
                    );
                    return;
                  }
                  edit(nextSeason);
                  go("overview");
                } else play();
              }}
            >
              {g.phase === "offseason"
                ? (g.draft?.status === "complete" ? tr("Новый сезон", "New season") : g.draft?.status === "draft" ? tr("Перейти к драфту", "Go to draft") : tr("Драфт-лотерея","Draft lottery"))
                : tr("Продолжить", "Continue")}
              <ChevronRight size={18} />
            </button>
          </div>
        </header>
        <div className="content">
          {deadlineKey && dismissedDeadline !== deadlineKey && <TradeDeadline game={g} edit={edit} close={() => setDismissedDeadline(deadlineKey)} />}
          {content}
          <footer>
            <span>
              <i className="status-dot" />{" "}
              {g.dataSource?.kind === "official-identities-modeled-ratings"
                ? tr(
                    "NHL API · статистическая модель OVR",
                    "NHL API · statistics-based OVR",
                  )
                : g.dataSource?.kind === "official-identities-demo-ratings"
                  ? tr(
                      "NHL API: личности · старые демо-рейтинги",
                      "NHL API identities · legacy demo ratings",
                    )
                  : tr("Вымышленная база данных", "Fictional database")}{" "}
              · v0.9.0
            </span>
            <span>
              {tr("Код карьеры (необязательно)", "Career seed (optional)")} {g.seed} · {g.year}/{String(g.year + 1).slice(2)}
            </span>
            {g.phase === "regular" && <>
              {gameDate(g) < tradeDeadlineDate(g.year) && <button disabled={busy} onClick={()=>finish("deadline")}>{tr("До дедлайна обменов","Sim to trade deadline")}</button>}
              <button disabled={busy} onClick={()=>finish("playoffs")}>{tr("До плей-офф","Sim to playoffs")}</button>
            </>}
            {g.phase !== "offseason" && (
              <button disabled={busy} className="text-button" onClick={()=>finish()}>
                {busy
                  ? tr("Симуляция…", "Simulating…")
                  : tr(
                      "Симулировать до конца сезона",
                      "Simulate to season end",
                    )}
                <Play size={12} />
              </button>
            )}
          </footer>
        </div>
      </main>
      {(notice || error) && (
        <div className="toast" role="status">
          {error || notice}
          <button
            aria-label="Close"
            onClick={() => {
              setNotice("");
              clearError();
            }}
          >
            <X size={15} />
          </button>
        </div>
      )}
      {standingsOpen && (
        <div
          className="standings-drawer-backdrop"
          onClick={() => setStandingsOpen(false)}
        >
          <aside
            className="standings-drawer"
            onClick={(event) => event.stopPropagation()}
          >
            <header>
              <div>
                <span className="eyebrow">NHL REGULAR SEASON</span>
                <h2>{tr("Турнирная таблица", "League standings")}</h2>
              </div>
              <button
                className="icon-button"
                aria-label="Close standings"
                onClick={() => setStandingsOpen(false)}
              >
                <X size={18} />
              </button>
            </header>
            <LeagueStandings key={g.id} game={g} compact/>
            <button
              className="primary"
              onClick={() => {
                setStandingsOpen(false);
                go("league");
              }}
            >
              {tr("Открыть полный центр лиги", "Open league center")}
            </button>
          </aside>
        </div>
      )}
      {timeAdvance && (
        <div className="time-advance-overlay" role="status" aria-live="polite">
          <div className="time-advance-card">
            <GameMark size={48}/>
            <span className="eyebrow">
              {tr("ХОД ИГРОВОГО МИРА", "WORLD PROGRESS")}
            </span>
            <h2>
              {timeAdvance.days}{" "}
              {tr("дн.", timeAdvance.days === 1 ? "day" : "days")}
            </h2>
            <div className="time-route">
              <b>{timeAdvance.from}</b>
              <i />
              <b>{timeAdvance.to}</b>
            </div>
            <div className="time-progress">
              <i />
            </div>
            <p>
              {timeAdvance.urgent
                ? tr(
                    "Получено важное сообщение — продолжение остановлено",
                    "Important message received — progress stopped",
                  )
                : tr(
                    "Обновляем тренировки, рынок и события лиги",
                    "Updating training, market and league events",
                  )}
            </p>
          </div>
        </div>
      )}
      {profile && (
        <PlayerCard
          player={
            g.teams
              .flatMap((t) => [
                ...t.players,
                ...(t.farm ?? []),
                ...(t.prospects ?? []),
              ])
              .find((p) => p.id === profile.id) || profile
          }
          game={g}
          tr={tr}
          onClose={() => setProfile(null)}
          onConversation={() => {
            setConversation(profile);
            setProfile(null);
          }}
        />
      )}
      {conversation && (
        <PlayerConversation
          player={
            g.teams
              .flatMap((team) => [
                ...team.players,
                ...(team.farm ?? []),
                ...(team.prospects ?? []),
              ])
              .find((player) => player.id === conversation.id) ?? conversation
          }
          game={g}
          edit={edit}
          initialTopic={talkTopic}
          onClose={() => {
            setConversation(null);
            setTalkTopic(undefined);
          }}
        />
      )}
      {busy && (
        <div className="busy-overlay">
          <Activity className="pulse" size={40} />
          <h2>{tr("Лига продолжает жить", "The league keeps moving")}</h2>
          <p>
            {tr(
              "Рассчитываем матчи, статистику и серии плей-офф…",
              "Simulating games, statistics and playoff series…",
            )}
          </p>
        </div>
      )}
    </div>
    </EntityLinkProvider>
  );
}
function GameMark({size}: {size:number}) {
  return <img className="game-mark" width={size} height={size} src={new URL("../assets/manager-icon.jpg",import.meta.url).href} alt="NHL Manager 27"/>;
}
function AudioLevel({ru}: {ru:boolean}) {
  const [volume,setVolume] = useState(gameAudio.prefs.volume);
  return <div><label htmlFor="audio-level">{ru ? "Громкость" : "Volume"} · {Math.round(volume*100)}%</label>
    <input id="audio-level" type="range" min="0" max="100" value={Math.round(volume*100)} onChange={e => {
      const next=Number(e.target.value)/100; gameAudio.setPrefs({volume:next}); setVolume(next);
    }}/></div>;
}
function Brand() {
  return (
    <div className="brand">
      <GameMark size={44}/>
      <div className="brand-copy">
        <span>
          NHL MANAGER <b>27</b>
        </span>
        <small>GENERAL MANAGER</small>
      </div>
    </div>
  );
}
function PageTitle({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="page-intro">
      <div>
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
    </div>
  );
}
function Metric({
  label,
  value,
  suffix,
  detail,
}: {
  label: string;
  value: ReactNode;
  suffix?: string;
  detail?: string;
}) {
  return (
    <div className="metric">
      <small>{label}</small>
      <div>
        {value}
        <span>{suffix}</span>
      </div>
      <p>{detail}</p>
    </div>
  );
}
function TacticsView({
  game,
  team,
  edit,
  tr,
  onSelect,
}: {
  game: Game;
  team: Team;
  edit: (f: (g: Game) => void) => void;
  tr: (a: string, b: string) => string;
  onSelect: (p: Player) => void;
}) {
  const [drag, setDrag] = useState("");
  const [previewLine, setPreviewLine] = useState(0);
  const [previewPair, setPreviewPair] = useState(0);
  const onBoard = [...(team.lines[previewLine] ?? []), ...(team.defense[previewPair] ?? [])]
    .map(id => team.players.find(p => p.id === id));
  const deployment = resolveIceTime(team);
  const forwardShares = normalizeShares(deployment.forwards);
  const forecheck = team.tactics.forecheck;
  const markerX = forecheck === "1-2-2" ? [76,52,52,30,30] : forecheck === "2-1-2" ? [76,76,52,30,30] : [76,53,53,53,28];
  const markerY = forecheck === "1-2-2" ? [50,28,72,28,72] : forecheck === "2-1-2" ? [30,70,50,28,72] : [50,22,50,78,50];
  const assessment = tacticalAssessment(team.tactics);
  const chemistry = (ids: string[]) =>
    lineChemistry(
      ids.map((id) => team.players.find((p) => p.id === id)!).filter(Boolean),
    );
  function replace(old: string, id: string) {
    edit((g) => {
      const t = g.teams.find((t) => t.id === g.user)!;
      const p = t.players.find((p) => p.id === id),
        q = t.players.find((p) => p.id === old);
      const group = (player: Player) =>
        player.pos === "D" ? "D" : player.pos === "G" ? "G" : "F";
      if (!p || !q || group(p) !== group(q)) return;
      t.lines = t.lines.map((l) =>
        l.map((x) => (x === old ? id : x === id ? old : x)),
      );
      t.defense = t.defense.map((l) =>
        l.map((x) => (x === old ? id : x === id ? old : x)),
      );
      if (t.goalie === old) t.goalie = id;
    });
  }
  const slot = (id: string) => {
    const p = team.players.find((p) => p.id === id)!;
    const group = p.pos === "D" ? "D" : p.pos === "G" ? "G" : "F";
    return (
      <div
        key={id}
        className="line-player"
        draggable
        onDragStart={() => setDrag(id)}
        onDragOver={(e) => e.preventDefault()}
        onDrop={() => replace(id, drag)}
      >
        <div>
          <span className="position">{p.pos}</span>
          <button className="text-button" onClick={() => onSelect(p)}>
            #{p.number}
          </button>
          <Rating value={effectiveOverall(p)} />
        </div>
        <Select
          aria-label={`${group} lineup`}
          value={p.id}
          onChange={(e) => replace(id, e.target.value)}
        >
          {team.players
            .filter((x) =>
              group === "F" ? x.pos !== "D" && x.pos !== "G" : x.pos === group,
            )
            .map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
        </Select>
        <small>
          {tr("Готовность", "Condition")} {Math.round(100 - p.fatigue)}%{" "}
          {p.injury ? " · ✚" : ""}
        </small>
      </div>
    );
  };
  return (
    <>
      <PageTitle
        title={tr("Тактический центр", "Tactics center")}
        sub={tr(
          "Перетаскивайте игроков одной игровой группы или используйте списки.",
          "Drag players within the same unit group or use the selectors.",
        )}
      />
      <div className="tactics-grid">
        <div>
          <Panel
            title={tr("АТАКУЮЩИЕ ЗВЕНЬЯ", "FORWARD LINES")}
            extra={
              <button
                className="text-button"
                onClick={() =>
                  edit((g) => autoLines(g.teams.find((t) => t.id === g.user)!))
                }
              >
                {tr("Автоподбор", "Auto select")}
              </button>
            }
          >
            {team.lines.map((line, i) => (
              <div className="line-row" key={i}>
                <span className="line-index">
                  <button className="unit-preview" title={tr("Показать звено на схеме","Preview line")} aria-pressed={previewLine === i} onClick={() => setPreviewLine(i)}>0{i+1}</button>
                  <small>{Math.round(forwardShares[i])}%</small>
                  <b
                    className={`chemistry ${chemistry(line) >= 80 ? "elite" : chemistry(line) < 65 ? "warning" : ""}`}
                  >
                    {chemistry(line)}
                  </b>
                </span>
                {line.map(slot)}
              </div>
            ))}
          </Panel>
          <Panel title={tr("ПАРЫ ЗАЩИТНИКОВ", "DEFENSIVE PAIRS")}>
            {team.defense.map((line, i) => (
              <div className="line-row defense" key={i}>
                <span className="line-index">
                  <button className="unit-preview" title={tr("Показать пару на схеме","Preview pair")} aria-pressed={previewPair === i} onClick={() => setPreviewPair(i)}>0{i+1}</button>
                  <b
                    className={`chemistry ${chemistry(line) >= 80 ? "elite" : chemistry(line) < 65 ? "warning" : ""}`}
                  >
                    {chemistry(line)}
                  </b>
                </span>
                {line.map(slot)}
              </div>
            ))}
          </Panel>
          <Panel title={tr("СТАРТОВЫЙ ВРАТАРЬ", "STARTING GOALIE")}>
            <div className="line-row goalie">{slot(team.goalie)}</div>
          </Panel>
        </div>
        <div>
          <Panel title={tr("ПЛАН НА ИГРУ", "GAME PLAN")}>
            <Rink>
              {markerX.map((x,i) => <span key={i} className="forecheck-marker" title={onBoard[i]?.name} style={{left:x+"%",top:markerY[i]+"%"}}>{onBoard[i]?.number ?? ["F1","F2","F3","D1","D2"][i]}</span>)}
              <span className="forecheck-caption">{forecheck} · {tr("Атака →","Attack →")}</span>
            </Rink>
            <div className="deployment-legend"><b>{tr("Звено","Line")} {previewLine+1} · {tr("Пара","Pair")} {previewPair+1}</b>
              {onBoard.map((p,i) => p && <button key={i} onClick={()=>onSelect(p)}><strong>{p.number}</strong> {p.name.split(" ").at(-1)}</button>)}</div>
            <div className="tactic-controls">
              <label>
                {tr("Схема форчека","Forecheck")}
                <Select
                  value={team.tactics.forecheck}
                  onChange={(e) =>
                    edit((g) => {
                      g.teams.find((t) => t.id === g.user)!.tactics.forecheck =
                        e.target.value as typeof team.tactics.forecheck;
                    })
                  }
                >
                  <option>1-2-2</option>
                  <option>2-1-2</option>
                  <option>1-3-1</option>
                </Select>
              </label>
              {(["pace", "physical", "shooting"] as const).map((key, i) => (
                <label key={key}>
                  {
                    [
                      tr("ТЕМП", "PACE"),
                      tr("СИЛОВАЯ ИГРА", "PHYSICALITY"),
                      tr("ЧАСТОТА БРОСКОВ", "SHOT FREQUENCY"),
                    ][i]
                  }
                  <b>{team.tactics[key]}</b>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={team.tactics[key]}
                    onChange={(e) =>
                      edit((g) => {
                        g.teams.find((t) => t.id === g.user)!.tactics[key] =
                          +e.target.value;
                      })
                    }
                  />
                </label>
              ))}
              <div className="tactic-analysis">
                {(
                  [
                    [tr("Владение", "Possession"), assessment.possession],
                    [
                      tr("Объём моментов", "Chance volume"),
                      assessment.chanceVolume,
                    ],
                    [
                      tr("Стабильность защиты", "Defensive stability"),
                      assessment.defensiveStability,
                    ],
                    [
                      tr("Риск удалений", "Penalty risk"),
                      assessment.penaltyRisk,
                    ],
                  ] as [string, number][]
                ).map(([label, value]) => (
                  <div key={label}>
                    <span>{label}</span>
                    <i>
                      <em style={{ width: `${value}%` }} />
                    </i>
                    <b>{value}</b>
                  </div>
                ))}
              </div>
              <p className="note">
                {tr(
                  "2-1-2 повышает контроль шайбы и риск контратак. 1-3-1 снижает качество моментов соперника. Высокая интенсивность увеличивает риск удалений.",
                  "2-1-2 improves possession but exposes counterattacks. 1-3-1 reduces opponent chance quality. Physical play increases penalty risk.",
                )}
              </p>
            </div>
          </Panel>
          <Panel title={tr("ПОМОЩНИК ТРЕНЕРА", "ASSISTANT COACH")}>
            <div className="about-text">
              <p>
                {team.players.some((p) => p.injury)
                  ? tr(
                      "Есть травмированные игроки. Автоподбор отдаст предпочтение здоровым хоккеистам.",
                      "There are injured players. Auto select prioritizes healthy skaters.",
                    )
                  : tr(
                      "Все игроки здоровы. Проверьте баланс первых двух звеньев: их нагрузка зависит от плана игрового времени.",
                      "Everyone is healthy. Balance the top two lines: their workload follows your ice-time plan.",
                    )}
              </p>
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}
