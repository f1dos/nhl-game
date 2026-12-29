import {northCompetitions,independentIds,northCareer} from "../engine/expandedRules";
import { clubTitle, leagues, firstDivisionIds, secondDivisionIds, isSecondDivision, clubGames, matchNounRu, type LeagueId } from "../engine/worldRules";
import { leagueTeams, worldClub } from "../engine/worldDatabase";
import { useMemo, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import {
  ArrowLeft, ArrowRight, ChevronDown, ChevronRight, Dices, FolderOpen,
  Play, Plus, Settings, Star, Target, Upload, Maximize, Power,
} from "lucide-react";
import { teamOverall } from "../engine/database";
import { likelyStrategy } from "../engine/franchiseWorld";
import type { Game, Team, Player } from "../engine/types";
import { formatAge, intlLocale, LOCALES, LOCALE_NAMES, type Locale } from "../i18n/locales";
import { Crest } from "./components";
import { divisionNames } from "./LeagueStandings";
import { portraitUrl } from "./portrait";
import SoundControls from "./SoundControls";
import Select from "./Select";

function Season({ year, ru }: { year: number; ru: boolean }) {
  return <div className="game-season"><i aria-hidden/>{ru ? "Сезон" : "Season"} {year}/{String(year + 1).slice(-2)}</div>;
}

const clubStyle = (team: Team) => ({ "--club": team.color }) as CSSProperties;
const userTeam = (game: Game) => game.teams.find(t => t.id === game.user);

type LaunchProps = {
  ru: boolean;
  year: number;
  mark: ReactNode;
  resume?: Game;
  saved: Game[];
  preferences: ReactNode;
  notice: string;
  onResume: () => void;
  onNew: () => void;
  onLoad: (save: Game) => void;
  onImport: (file?: File) => void;
};

export function LaunchMenu({
  ru, year, mark, resume, saved, preferences, notice, onResume, onNew, onLoad, onImport,
}: LaunchProps) {
  const [panel, setPanel] = useState<"settings" | "saves" | null>(null);
  const controls = useRef<HTMLElement>(null);
  const club = resume && userTeam(resume);
  const settings = panel === "settings";
  const desktop=typeof window!=="undefined" && "nhlDesktop" in window
    ? (window as Window & {chrome?:{webview?:{postMessage:(command:"fullscreen"|"exit")=>void}}}).chrome?.webview
    : undefined;
  const tr = (a: string, b: string) => ru ? a : b;
  const settingsTitle = tr("Настройки", "Settings");
  const loadTitle = tr("Загрузить карьеру", "Load career");

  useEffect(() => {
    const handle = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (panel) {
        if (event.key === "Escape" && !document.querySelector('.ui-select.open')) {
          setPanel(null);
        }
        return;
      }
      const buttons = Array.from(controls.current?.querySelectorAll<HTMLButtonElement>(".menu-option") ?? []);
      if (!buttons.length) return;
      const current = buttons.findIndex(btn => btn === document.activeElement);
      if (event.key === "Enter" && document.activeElement === document.body && !event.repeat) {
        event.preventDefault();
        buttons[0].click();
      }
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const next = event.key === "ArrowDown" ? current + 1 : current <= 0 ? buttons.length - 1 : current - 1;
        buttons[next % buttons.length].focus();
      }
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [panel]);

  return <main className={`title-lobby${panel ? " has-panel" : ""}${resume ? " has-career" : ""}`}>
    <div className="lobby-ice" aria-hidden/>
    <div className="lobby-stripes" aria-hidden/>
    <div className="lobby-top">
      <Season year={year} ru={ru}/>
      {!settings && <SoundControls ru={ru}/>}
    </div>
    <section className="title-controls" ref={controls} aria-labelledby="lobby-heading">
      <div className="title-lockup"><h1 id="lobby-heading">{mark}</h1></div>
      {!panel ? <div className="menu-options">
        {resume && <button className="menu-option resume-career primary" onClick={onResume}>
          {club && <span className="lobby-club" style={clubStyle(club)}>
            <span aria-hidden><Crest team={club} size={56}/></span>
            <span>
              <small>{tr("Текущая карьера","Current career")}</small>
              <strong>{clubTitle(club)}</strong>
              <span>{resume.calendar?.date ?? resume.year} · {club.record.gp} {tr("матч.", "GP")} · {club.record.pts} {tr("очк.", "PTS")}</span>
            </span>
          </span>}
          <span className="resume-action"><Play size={19} fill="currentColor" aria-hidden/>
            <b>{tr("Продолжить карьеру","Continue career")}</b>
            <ArrowRight className="option-end" aria-hidden/>
          </span>
        </button>}
        <button className={`menu-option${resume ? "" : " primary"}`} onClick={onNew}>
          <Plus aria-hidden/><b>{tr("Новая карьера", "New career")}</b>
          {resume ? <ChevronRight className="option-end" aria-hidden/> : <ArrowRight className="option-end" aria-hidden/>}
        </button>
        <button className="menu-option" aria-controls="lobby-saves" aria-expanded={false} onClick={() => setPanel("saves")}>
          <FolderOpen aria-hidden/><b>{loadTitle}</b>
          {saved.length > 0 && <span className="save-count" aria-hidden>{saved.length}</span>}
          <ChevronRight className="option-end" aria-hidden/>
        </button>
        <button className="menu-option" aria-controls="lobby-settings" aria-expanded={false} onClick={() => setPanel("settings")}>
          <Settings aria-hidden/><b>{settingsTitle}</b><ChevronRight className="option-end" aria-hidden/>
        </button>
      </div> : <div className="menu-panel">
        <button className="panel-back" aria-controls={settings ? "lobby-settings" : "lobby-saves"} aria-expanded
          onClick={() => setPanel(null)}>
          <ArrowLeft size={20} aria-hidden/>{settings ? settingsTitle : loadTitle}
        </button>
        {settings ? <section id="lobby-settings" className="lobby-settings preference-list" aria-label={settingsTitle}>
          {preferences}
        </section> : <div id="lobby-saves">
          <div className="title-saves">
            {!saved.length && <p>{tr("Сохранённых карьер пока нет.", "No saved careers yet.")}</p>}
            {saved.map(save => {
              const team = userTeam(save);
              return <button key={save.id} onClick={() => onLoad(save)}>
                {team && <span aria-hidden><Crest team={team} size={40}/></span>}
                <span><b>{team?.competition && (ru?leagues[team.competition].name:leagues[team.competition].en)+" · "}{team ? clubTitle(team) : save.user}</b>
                  <small>{save.calendar?.date ?? save.year} · {tr("Тур", "Round")} {save.round}</small>
                </span>
                <ChevronRight size={17} aria-hidden/>
              </button>;
            })}
          </div>
          <label className="title-import">
            <Upload size={16}/>{tr("Импорт карьеры из JSON", "Import career from JSON")}
            <input type="file" accept=".json" onChange={e => {onImport(e.target.files?.[0]); e.target.value = "";}}/>
          </label>
        </div>}
      </div>}
      {notice && <p className="menu-notice" role="status">{notice}</p>}
    </section>
    {desktop && <div className="desktop-actions">
      <button onClick={()=>desktop.postMessage("fullscreen")}><Maximize size={16}/> {tr("На весь экран","Fullscreen")} <kbd>F11</kbd></button>
      <button onClick={()=>desktop.postMessage("exit")}><Power size={16}/> {tr("Выйти из игры","Quit game")}</button>
    </div>}
    <div className="lobby-keys" aria-hidden>
      {panel ? <><kbd>Esc</kbd>{tr("Назад", "Back")}</> :
        <><kbd>↑</kbd><kbd>↓</kbd>{tr("Навигация", "Navigate")}<kbd>Enter</kbd>{tr("Выбрать", "Select")}</>}
    </div>
  </main>;
}

const divisions = ["Atlantic", "Metropolitan", "Central", "Pacific"];
type Conference = "all" | "East" | "West";
type ClubProps = {
  teams: Team[];
  year: number;
  language: Locale;
  changeLanguage: (locale: Locale) => void;
  onBack: () => void;
  onReturn?: () => void;
  onStart: (club: string, seed: string) => void;
};

function Leader({ player, language }: { player: Player; language: Locale }) {
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const url = portraitUrl(player);
  return <div className="club-leader">
    <span aria-hidden>
      {status !== "ready" && player.name.split(" ").map(part => part[0]).slice(0, 2).join("")}
      {url && status !== "failed" && <img src={url} alt="" hidden={status !== "ready"}
        onLoad={() => setStatus("ready")} onError={() => setStatus("failed")}/>}
    </span>
    <strong data-no-translate>{player.name}</strong>
    <small>{player.pos} · {formatAge(player.age, language)}</small>
    <b>{player.ovr}</b>
  </div>;
}

export function ClubChooser({teams:nhl, year, language, changeLanguage, onBack, onReturn, onStart}: ClubProps) {
  const [competition,setCompetition]=useState<"NHL"|LeagueId>("NHL");
  const teams=useMemo(()=>competition==="NHL"?nhl:leagueTeams(competition),[competition,nhl]);
  const league=competition==="NHL"?null:leagues[competition];
  const simple=!!league && competition!=="KHL";
  const [selected, setSelected] = useState("TOR");
  const [filter, setFilter] = useState<Conference>("all");
  const [seed, setSeed] = useState("");
  const [details, setDetails] = useState(false);
  const ru = language === "ru";
  const tr = (a: string, b: string) => ru ? a : b;
  const visible = teams.filter(t => filter === "all" || t.conference === filter);
  const team = visible.find(t => t.id === selected) ?? visible[0];
  const venue = worldClub(team.id);
  const level2=competition!=="NHL" && isSecondDivision(competition);
  const upper=competition==="NHL"?"KHL":level2?leagues[competition].parent:competition;
  const lower=secondDivisionIds.find(id=>leagues[id].parent===upper)!;
  const divisionLabels=[tr("Высшие лиги","Top divisions"),tr("Вторые лиги","Second divisions")];
  const games=competition==="NHL"?0:clubGames(competition,team);
  const columns = teams.length>24?4:teams.length>14?3:2;
  const groups = competition==="NED2" ? ["Noord","Zuid"].map(pool=>visible.filter(t=>t.division===pool)) : simple ? Array.from({length:columns},(_,i)=>visible.slice(Math.round(i*teams.length/columns),Math.round((i+1)*teams.length/columns))) :
    (competition==="KHL"?["Bobrov","Tarasov","Kharlamov","Chernyshev"]:divisions).map(division => visible.filter(t => t.division === division)).filter(group => group.length);
  const rank = team.strengthRank ?? 16;
  const difficulty = Math.min(5, Math.max(1, Math.ceil(rank * 5 / teams.length)));
  const target = {
    "stanley-cup": league ? tr("Борьба за чемпионство","Title contender") : tr("Борьба за Кубок Стэнли", "Stanley Cup contender"),
    "playoff-breakthrough": tr("Выход во второй раунд", "Win a playoff round"),
    "wild-card-hunt": league ? tr("Выход в плей-офф","Make the playoffs") : tr("Борьба за уайлд-кард", "Wild-card race"),
    "draft-lottery": league ? tr("Развитие молодёжи","Develop prospects") : tr("Перестройка через драфт", "Rebuild through the draft"),
  }[likelyStrategy(team)];
  const divisionLabel = (division: string) => ru ? divisionNames[division] ?? division : division;
  const filters = { all: tr("Все команды","All teams"), East: tr("Восток","Eastern"), West: tr("Запад","Western") };

  function switchLeague(next: LeagueId|"NHL") {
    if(next===competition)return;
    setCompetition(next);
    setFilter("all");
    setSelected(next==="NHL"?"TOR":"");
  }

  function showConference(next: Conference) {
    if (next !== "all" && team.conference !== next) {
      const first = teams.find(t => t.conference === next);
      if (first) setSelected(first.id);
    }
    setFilter(next);
  }

  function shuffle() {
    const choices = visible.filter(t => t.id !== team.id);
    if (choices.length) setSelected(choices[Math.floor(Math.random() * choices.length)].id);
  }

  function browse(e: KeyboardEvent<HTMLButtonElement>, col: number, row: number) {
    if (!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    const x = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    const y = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
    const group = groups[(col + x + groups.length) % groups.length];
    const next = group[(row + y + group.length) % group.length];
    setSelected(next.id);
    document.getElementById("pick-" + next.id)?.focus();
  }

  return <main className="new-career franchise-picker">
    <div className="franchise-shell">
      <div className="picker-nav">
        <button className="picker-back" onClick={onBack} aria-label={tr("Главное меню","Main menu")}>
          <ArrowLeft size={18}/><span>{tr("Главное меню","Main menu")}</span>
        </button>
        <div className="tier-switch">
          <button aria-pressed={competition==="NHL"} onClick={()=>switchLeague("NHL")}>NHL</button>
          {!northCareer(competition)&&(competition==="HET"||upper==="SHL"?["SHL","HA","HET"]:[upper,...(lower?[lower]:[])]).map((id,i)=><button key={i} aria-pressed={id===competition}
            title={leagues[id as LeagueId].en} aria-label={divisionLabels[i]??"Hockeyettan"} onClick={()=>switchLeague(id as LeagueId)}>
            <b>{["I","II","III"][i]}</b><span>{divisionLabels[i]??"Hockeyettan"}</span>
          </button>)}
        </div>
        <div className="league-choice">
          <Select aria-label={tr("Лига","League")} value={competition}
            onChange={e=>switchLeague(e.target.value as LeagueId|"NHL")}>
            <option value="NHL">NHL · Canada & USA</option>
            {[[...firstDivisionIds,...independentIds],secondDivisionIds.filter(id=>!["HET","KAZ2"].includes(id)),northCompetitions.slice(0,4),northCompetitions.slice(4),["HET","KAZ2"] as const].map((ids,index)=>
              <optgroup key={index} label={divisionLabels[index]??[tr("Северная Америка","North American pro"),tr("Юниоры и университеты","Junior & college"),tr("Другие дивизионы","Other divisions")][index-2]}>
                {ids.map(id=><option key={id} value={id}>{ru?leagues[id].name:leagues[id].en} · {leagues[id].region}</option>)}
              </optgroup>)}
          </Select>
        </div>
        <Season year={year} ru={ru}/>
        <div className="picker-tools">
          {onReturn && <button className="picker-return" onClick={onReturn}>{tr("К карьере","Return to career")}</button>}
          <SoundControls ru={ru}/>
          <Select aria-label="Language" value={language} onChange={e => changeLanguage(e.target.value as Locale)}>
            {LOCALES.map(locale => <option key={locale} value={locale}>{LOCALE_NAMES[locale]}</option>)}
          </Select>
        </div>
      </div>
      <div className="picker-layout">
        <section className="franchise-list" aria-labelledby="franchise-heading">
          <div className="picker-heading">
            <h1 id="franchise-heading">{tr("Выберите клуб", "Choose your club")}</h1>
            {simple&&league?<span className="world-count">{teams.length} {tr("клубов","clubs")} · {games} {tr(matchNounRu(games),"games")}</span>:<div className="picker-filter">
              {(Object.keys(filters) as Conference[]).map(f => <button key={f} aria-pressed={filter === f}
                onClick={() => showConference(f)}>{filters[f]}</button>)}
            </div>}
            <button className="picker-shuffle" onClick={shuffle} title={tr("Случайный клуб", "Random club")}
              aria-label={tr("Случайный клуб", "Random club")}><Dices size={19}/></button>
          </div>
          <div className={`franchise-groups${league?` world-pick cols-${groups.length}`:""}${filter === "all" ? "" : " filtered"}`}>
            {groups.map((group, col) => <section key={group[0].id} className="franchise-division" style={simple?{gridTemplateRows:`auto repeat(${Math.max(...groups.map(g=>g.length))},minmax(58px,1fr))`}:undefined}>
              <h2>{simple&&competition!=="NED2"?group[0].city.slice(0,2)+" — "+group.at(-1)!.city.slice(0,2):divisionLabel(group[0].division)}<span>OVR</span></h2>
              {group.map((t, row) => <button
                key={t.id} id={"pick-" + t.id} aria-pressed={team.id === t.id}
                onClick={() => setSelected(t.id)} onKeyDown={e => browse(e, col, row)}
                className={`club-card${team.id === t.id ? " selected" : ""}`} style={clubStyle(t)}>
                <span className="picker-emblem" aria-hidden><Crest team={t} size={48}/></span>
                <span data-no-translate><small>{t.city}</small><strong>{t.name}</strong></span>
                <b>{teamOverall(t)}</b>
              </button>)}
            </section>)}
          </div>
        </section>

        <aside className={`club-preview${details ? " expanded" : ""}`} style={clubStyle(team)}>
          <div className="selected-identity" key={team.id} aria-live="polite">
            <span className="picker-code" aria-hidden>{team.id}</span>
            <span className="picker-logo" aria-hidden><Crest team={team} size={152}/></span>
            <div>
              <small data-no-translate>{team.city}</small>
              <h2 data-no-translate>{team.name}</h2>
              {venue?<p>{venue.arena} · {venue.capacity.toLocaleString(intlLocale(language))}</p>:<p>{team.conference === "East" ? tr("Восток","Eastern") : tr("Запад","Western")} · {divisionLabel(team.division)}</p>}
            </div>
            <button className="picker-expand" aria-expanded={details} aria-controls="club-details"
              onClick={() => setDetails(!details)} aria-label={tr("О клубе и код карьеры","Club details and career seed")}>
              {teamOverall(team)} OVR <ChevronDown size={16}/>
            </button>
          </div>
          <div id="club-details">
            <div className="franchise-metrics">
              <div><b>{teamOverall(team)}</b>{tr("Рейтинг","Overall")}</div>
              <div><b>#{team.strengthRank ?? "—"}</b>{tr("Сила в лиге","Power rank")}</div>
              <div>
                <b className="picker-stars" aria-label={difficulty + "/5"}>{[1,2,3,4,5].map(i =>
                  <Star size={15} key={i} aria-hidden fill={i <= difficulty ? "currentColor" : "none"}/>)}</b>
                {tr("Сложность","Difficulty")}
              </div>
            </div>
            <div className="picker-goal">
              <Target size={23} aria-hidden/>
              <div><small>{tr("Рекомендация руководства","Board recommendation")}</small><strong>{target}</strong></div>
            </div>
            <div className="picker-leaders">
              <h3>{tr("Лидеры команды","Key players")}<span>OVR</span></h3>
              {[...team.players].sort((a,b) => b.ovr - a.ovr).slice(0,3).map(p => <Leader key={p.id} player={p} language={language}/>)}
            </div>
            <label className="picker-seed">
              {tr("Код карьеры (необязательно)", "Career seed (optional)")}
              <input type="number" value={seed} placeholder={tr("Случайный", "Random")} onChange={e => setSeed(e.target.value)}/>
            </label>
          </div>
          <button className="primary picker-start" onClick={() => onStart(team.id, seed)}>
            {tr("Начать карьеру", "Start career")}<ArrowRight size={22} aria-hidden/>
          </button>
        </aside>
      </div>
      <small className="picker-source">{league?tr("Сезон 2026/27. Неполные заявки дополнены игроками академии. Рейтинги, бюджеты и часть контрактов рассчитаны для игры.","2026/27 season. Academy players fill gaps in published rosters. Ratings, budgets and some contracts are modeled."):tr(
        "Составы и статистика из NHL API. Контракты из базы CapWages за 2026/27. Несовпавшие записи отмечены в игре.",
        "Rosters and stats from NHL API. Contracts from CapWages 2026/27. Unmatched records are marked in game.",
      )}</small>
    </div>
  </main>;
}
