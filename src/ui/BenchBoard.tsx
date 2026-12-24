import { familyName } from "../engine/familyName";
import { useRef, useState, type PointerEvent } from "react";
import { ArrowRight, ArrowRightLeft, RotateCcw, Move } from "lucide-react";
import {
  boardSlots,
  constrainStation,
  type Station,
  type BenchOrders,
  type Format,
} from "../engine/benchShape";
import { SPECIAL_TEAM_STYLES, specialTeamLabel } from "../engine/tactics";
import type { Player, SpecialTeamUnit, Team } from "../engine/types";
import type { Sample } from "../engine/keyPlays";

const labels: Record<SpecialTeamUnit["style"], [string, string]> = {
  umbrella: ["Зонтик", "Umbrella"],
  overload: ["Перегруз фланга", "Overload"],
  "net-front": ["Экран на пятаке", "Net front"],
  possession: ["Контроль шайбы", "Possession"],
  diamond: ["Ромб", "Diamond"],
  box: ["Квадрат", "Box"],
  triangle: ["Треугольник", "Triangle"],
  wedge: ["Клин", "Wedge"],
  aggressive: ["Давление", "Pressure"],
  "protect-lead": ["Удержание счёта", "Protect the lead"],
};
export function currentUnits(team: Team, s: Sample, side: number) {
  const ice = s.frame.bodies.filter((b) => !b.goalie);
  const own = new Set(ice.filter((b) => b.side === side).map((b) => b.id));
  const nearest = (groups: string[][]) => {
    const counts = groups.map((ids) => ids.filter((id) => own.has(id)).length);
    return counts.indexOf(Math.max(...counts));
  };
  const strength = own.size + "v" + (ice.length - own.size);
  return {
    line: nearest(team.lines),
    pair: nearest(team.defense),
    format: (Object.hasOwn(SPECIAL_TEAM_STYLES, strength) ? strength : "5v5") as Format,
    selected: 0,
  };
}

type BoardProps = {
  draft: Team;
  orders: BenchOrders;
  ru: boolean;
  sample: Sample;
  edit: (fn: (t: Team) => void) => void;
  update: (b: BenchOrders) => void;
  unit: ReturnType<typeof currentUnits>;
  select: (u: ReturnType<typeof currentUnits>) => void;
  goalie: () => void;
  logo: string;
  pulled: boolean;
  setPull: (pull: boolean) => void;
};
type Drag = { pointer: number; slot: number; startX: number; startY: number };
const surname = (p: Player) => familyName(p.name);
const ready = (p: Player) => Math.max(0, Math.round(100 - p.fatigue));
const playerType = "application/x-line-skater";

function Ice({ logo }: { logo: string }) {
  return (
    <svg className="bb-surface" viewBox="0 0 640 360" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <pattern id="bb-check" width="32" height="32" patternUnits="userSpaceOnUse">
          <path d="M32 0H0V32" fill="none" stroke="#51677f" opacity=".09" />
        </pattern>
      </defs>
      <rect width="640" height="360" fill="url(#bb-check)" />
      <path d="M320 0V360 M62 0V360 M578 0V360" stroke="#c45971" strokeWidth="2.4" opacity=".72" />
      <path d="M224 0V360 M416 0V360" stroke="#618bba" strokeWidth="5" opacity=".74" />
      <circle cx="320" cy="180" r="52" stroke="#618bba" strokeWidth="2.5" fill="#e6eff9" />
      <image href={logo} x="284" y="144" width="72" height="72" opacity=".2" />
      {[0, 1].map((n) => (
        <g
          key={n}
          transform={n ? "translate(640 0) scale(-1 1)" : ""}
          stroke="#bf576e"
          strokeWidth="2"
          opacity=".76"
        >
          <path d="M62 152a28 28 0 0 1 0 56Z" fill="#a2cde3" />
          <path d="M62 160H46V200H62" strokeWidth="4" fill="none" />
          {[95, 265].map((y) => (
            <g key={y} transform={"translate(137 " + y + ")"}>
              <circle r="48" fill="none" />
              <circle r="4" fill="#bf576e" />
              <path d="M-19-6H-7V-17 M19-6H7V-17 M-19 6H-7V17 M19 6H7V17" fill="none" />
              <circle cx="114" r="3" fill="#bf576e" />
            </g>
          ))}
        </g>
      ))}
    </svg>
  );
}

export default function BenchBoard({
  draft,
  orders,
  ru,
  sample,
  edit,
  update,
  unit,
  select,
  goalie,
  logo,
  pulled,
  setPull,
}: BoardProps) {
  const tr = (a: string, b: string) => (ru ? a : b);
  const ice = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [preview, show] = useState<{ slot: number; at: Station; over: number } | null>(null);
  const [notice, say] = useState("");
  const { line, pair, format, selected } = unit;
  const special = format === "5v5" ? undefined : draft.specialTeams![format]!;
  const slots = boardSlots(draft, format, line, pair);
  const sel = slots[selected];
  const positions = slots.map(({ base, key }) => orders.stations[key] ?? base);
  const players = new Map(draft.players.map((p) => [p.id, p]));
  const onIce = new Set(sample.frame.bodies.map((b) => b.id));
  const penalty = new Set(sample.frame.penaltyBox.map((p) => p.id));
  const current = players.get(sel.id);
  const dressed = new Set([...draft.lines.flat(), ...draft.defense.flat()]);
  const eligible = (p: Player, i: number) =>
    p.pos !== "G" &&
    !p.injury &&
    !penalty.has(p.id) &&
    (dressed.has(p.id) || special?.players.includes(p.id)) &&
    (special || i >= 3 === (p.pos === "D"));
  const candidates = draft.players
    .filter((p) => eligible(p, selected) && p.id !== sel.id)
    .sort((a, b) => b.ovr - a.ovr || a.fatigue - b.fatigue);
  const display = (patch: Partial<typeof unit>) => {
    select({ ...unit, selected: 0, ...patch });
    say("");
    show(null);
    drag.current = null;
  };
  function swap(id: string, to: number) {
    const p = players.get(id);
    if (!p || !slots[to] || slots[to].id === id) return;
    if (!eligible(p, to)) {
      say(tr("Выберите доступного игрока той же группы.", "Choose an available skater from the same group."));
      return;
    }
    const previous = slots[to].id;
    if (format !== "5v5") {
      // The order of the names also assigns their special-teams stations.
      update({ ...orders, systems: { ...orders.systems, [format]: true } });
    } else if (slots.some((slot) => slot.id === id)) {
      const source = slots.find((slot) => slot.id === id)!;
      update({
        ...orders,
        stations: {
          [source.key]: source.base,
          [slots[to].key]: slots[to].base,
          ...orders.stations,
        },
      });
    }
    edit((t) => {
      if (format !== "5v5") {
        const lineup = t.specialTeams![format]!.players;
        const old = lineup.indexOf(id);
        if (old >= 0) lineup[old] = previous;
        lineup[to] = id;
      } else {
        const group = to < 3 ? t.lines : t.defense;
        for (const row of group)
          for (let i = 0; i < row.length; i++)
            row[i] = row[i] === id ? previous : row[i] === previous ? id : row[i];
        if (t.tactics.iceTime?.doubleShift && t.lines[3].includes(t.tactics.iceTime.doubleShift))
          delete t.tactics.iceTime.doubleShift;
      }
    });
    display({ selected: to });
    say((players.get(previous)?.name ?? "—") + " ↔ " + p.name);
  }
  function reset() {
    const stations = { ...orders.stations };
    for (const slot of slots) delete stations[slot.key];
    update({ ...orders, stations });
    say(tr("Вернули исходные позиции.", "Positions reset."));
  }
  function setStyle(style: SpecialTeamUnit["style"]) {
    if (format === "5v5") return;
    edit((t) => {
      t.specialTeams![format]!.style = style;
    });
    const stations = { ...orders.stations };
    for (const slot of slots) delete stations[slot.key];
    update({ ...orders, stations, systems: { ...orders.systems, [format]: true } });
    say("");
  }
  function move(slot: number, at: Station) {
    if (!slots[slot]) return;
    const near = (pos: Station) => Math.abs(pos.x - at.x) < 16 && Math.abs(pos.y - at.y) < 16;
    const occupied = positions.some((pos, i) => i !== slot && near(pos));
    if (occupied || (format !== "6v5" && at.x < 25 && Math.abs(at.y - 50) < 16)) {
      say(tr("Слишком близко. Выберите свободное место.", "Too close. Choose open ice."));
      return;
    }
    // Every forward line can play with every pair. Do not hide a marker
    // when the coach switches to another combination.
    if (format === "5v5") {
      const groups = slot < 3 ? draft.defense : draft.lines;
      const clash = groups.some((_, i) =>
        boardSlots(draft, format, slot < 3 ? line : i, slot < 3 ? i : pair).some(
          ({ base, key }, j) => j < 3 !== slot < 3 && (near(base) || near(orders.stations[key] ?? base)),
        ),
      );
      if (clash) {
        say(tr("Место занято в другом сочетании.", "Another unit uses this spot."));
        return;
      }
    }
    update({ ...orders, stations: { ...orders.stations, [slots[slot].key]: at } });
    say(tr("Позиция без шайбы изменена.", "Off-puck position adjusted."));
  }
  function pointer(e: { clientX: number; clientY: number }) {
    const box = ice.current!.getBoundingClientRect();
    const x = ((e.clientX - box.left) * 100) / box.width,
      y = ((e.clientY - box.top) * 100) / box.height;
    const over = positions.findIndex((p) => Math.abs(p.x - x) < 7.8 && Math.abs(p.y - y) < 7.6);
    return { at: constrainStation(x, y), over, inside: x >= 0 && x <= 100 && y >= 0 && y <= 100 };
  }
  function track(e: PointerEvent, release = false) {
    const start = drag.current;
    if (!start || start.pointer !== e.pointerId) return;
    const { slot, startX, startY } = start;
    if (release) {
      drag.current = null;
      show(null);
    }
    if (Math.hypot(e.clientX - startX, e.clientY - startY) < 5) return;
    const { at, over, inside } = pointer(e);
    if (!release) {
      show({ slot, at, over });
      return;
    }
    if (!inside) return;
    if (over >= 0 && over !== slot) swap(slots[slot].id, over);
    else move(slot, at);
  }
  const changed = slots.some((slot) => orders.stations[slot.key]);
  const goaliePlayer = players.get(draft.goalie);
  const heading = tr("Формат игры", "Strength");
  const hint = tr(
    "Перетащите на лёд, чтобы задать позицию без шайбы. На партнёра — чтобы поменять местами.",
    "Drag to open ice to set an off-puck position, or onto a teammate to swap.",
  );
  return (
    <div className="bb-layout">
      <div className="bb-main">
        <div className="bb-controls">
          <select
            aria-label={heading}
            value={format}
            onChange={(e) => display({ format: e.target.value as Format })}
          >
            <option value="5v5">{tr("5 на 5", "5-on-5")}</option>
            {(Object.keys(SPECIAL_TEAM_STYLES) as (keyof typeof SPECIAL_TEAM_STYLES)[]).map((k) => (
              <option key={k} value={k}>
                {specialTeamLabel(k, ru ? "ru" : "en")}
              </option>
            ))}
          </select>
          {format === "5v5" ? (
            <>
              {[draft.lines, draft.defense].map((group, g) => (
                <div className="bb-group" key={g}>
                  <span>{g ? tr("Пара", "Pair") : tr("Звено", "Line")}</span>
                  {group.map((_, i) => (
                    <button
                      key={i}
                      aria-label={(g ? tr("Пара", "Pair") : tr("Звено", "Line")) + " " + (i + 1)}
                      aria-pressed={(g ? pair : line) === i}
                      onClick={() => display(g ? { pair: i, selected: 3 } : { line: i })}
                    >
                      {i + 1}
                    </button>
                  ))}
                </div>
              ))}
            </>
          ) : (
            <select
              aria-label={tr("Схема спецбригады", "Unit strategy")}
              value={special!.style}
              onChange={(e) => setStyle(e.target.value as SpecialTeamUnit["style"])}
            >
              {SPECIAL_TEAM_STYLES[format].map((style) => (
                <option key={style} value={style}>
                  {labels[style][ru ? 0 : 1]}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="bb-meta">
          <span>
            {tr("Направление атаки", "Attacking direction")} <ArrowRight />
          </span>
          <button disabled={!changed} onClick={reset}>
            <RotateCcw />
            {tr("Сбросить позиции", "Reset positions")}
          </button>
        </div>
        <div
          className="bb-ice"
          ref={ice}
          onPointerMove={(e) => track(e)}
          onPointerUp={(e) => track(e, true)}
          onPointerCancel={() => {
            drag.current = null;
            show(null);
          }}
          onLostPointerCapture={() => {
            drag.current = null;
            show(null);
          }}
          onClick={(e) => {
            if (e.target === ice.current && e.detail) move(selected, pointer(e).at);
          }}
        >
          <Ice logo={logo} />
          <svg className="bb-path" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {slots.map(({ base, key }, i) => {
              const pos = preview?.slot === i ? preview.at : positions[i];
              if (pos === base) return null;
              return (
                <g key={key}>
                  <circle cx={base.x} cy={base.y} r=".9" />
                  <line x1={base.x} y1={base.y} x2={pos.x} y2={pos.y} />
                </g>
              );
            })}
          </svg>
          {format !== "6v5" && goaliePlayer && (
            <button className="bb-marker bb-net" onClick={goalie} title={goaliePlayer.name}>
              <b>G · {goaliePlayer.number}</b>
              <span>{surname(goaliePlayer)}</span>
            </button>
          )}
          {slots.map(({ id, key }, i) => {
            const p = players.get(id);
            const moving = preview?.slot === i;
            const pos = moving ? preview.at : positions[i];
            return (
              <button
                key={key}
                className={
                  "bb-marker" +
                  (moving ? " moving" : preview?.over === i ? " receiving" : "") +
                  (orders.stations[key] ? " adjusted" : "")
                }
                style={{ left: pos.x + "%", top: pos.y + "%" }}
                title={p?.name}
                aria-pressed={i === selected}
                aria-label={p?.name}
                onPointerDown={(e) => {
                  if (e.button !== 0 || !e.isPrimary) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  drag.current = { pointer: e.pointerId, slot: i, startX: e.clientX, startY: e.clientY };
                  select({ ...unit, selected: i });
                  say("");
                }}
                onClick={(e) => {
                  if (!e.detail) display({ selected: i });
                }}
                onKeyDown={(e) => {
                  if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) return;
                  e.preventDefault();
                  select({ ...unit, selected: i });
                  move(
                    i,
                    constrainStation(
                      pos.x + (e.key === "ArrowLeft" ? -3 : e.key === "ArrowRight" ? 3 : 0),
                      pos.y + (e.key === "ArrowUp" ? -4 : e.key === "ArrowDown" ? 4 : 0),
                    ),
                  );
                }}
                onDragOver={(e) => {
                  if (e.dataTransfer.types.includes(playerType)) e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  swap(e.dataTransfer.getData(playerType), i);
                }}
              >
                <b>
                  {p?.pos} · {p?.number}
                  {penalty.has(id) ? " !" : ""}
                </b>
                <span>{p ? surname(p) : "—"}</span>
              </button>
            );
          })}
        </div>
        {(format === "6v5" || pulled) && (
          <div className="bb-pull">
            <span>
              {pulled
                ? tr("Ворота будут пустыми", "Net will be empty")
                : tr("Для игры 6 на 5 снимите вратаря.", "Pull your goalie to play 6-on-5.")}
            </span>
            <button aria-pressed={pulled} onClick={() => setPull(!pulled)}>
              {pulled ? tr("Вернуть вратаря", "Return goalie") : tr("Снять вратаря", "Pull goalie")}
            </button>
          </div>
        )}
        <p className="bb-hint">
          <Move size={16} />
          {hint}
        </p>
        <div className="bb-notice" role="status">
          {notice}
        </div>
      </div>
      <div className="bb-roster">
        <div className="bb-selected">
          <small>
            {current?.pos} · #{current?.number}{" "}
            {penalty.has(sel.id)
              ? tr("· Удалён", "· Penalty box")
              : onIce.has(sel.id)
                ? tr("· На льду", "· On ice")
                : ""}
          </small>
          <strong>{current?.name}</strong>
          <span>
            {current?.ovr} OVR · {tr("Готовность", "Energy")} {current ? ready(current) : 0}%
          </span>
        </div>
        <div className="bb-caption">
          <ArrowRightLeft size={15} />
          {tr("Заменить на", "Replace with")}
        </div>
        <div className="bb-options" key={sel.key}>
          {candidates.map((p) => {
            const defense = p.pos === "D";
            const row = (defense ? draft.defense : draft.lines).findIndex((group) => group.includes(p.id));
            return (
              <button
                key={p.id}
                draggable
                title={p.name}
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData(playerType, p.id);
                }}
                onClick={() => swap(p.id, selected)}
              >
                <strong>{p.ovr}</strong>
                <span>
                  {p.name}
                  <em>
                    {p.pos} · #{p.number}{" "}
                    {row >= 0
                      ? " · " + (defense ? tr("Пара ", "Pair ") : tr("Звено ", "Line ")) + (row + 1)
                      : ""}
                  </em>
                </span>
                <b>{ready(p)}%</b>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
