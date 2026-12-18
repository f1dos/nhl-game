import type { Team } from "../engine/types";
import {
  applyIceTimePreset,
  ICE_TIME_PRESETS,
  normalizeShares,
  resolveIceTime,
  setDoubleShift,
  setIceTimeWeight,
} from "../engine/iceTime";
import { useMatchText } from "./playLanguage";

export default function BenchDeployment({
  draft,
  edit,
  ru,
  home,
  counters,
  setCounters,
  rival,
}: {
  draft: Team;
  edit: (fn: (t: Team) => void) => void;
  ru: boolean;
  home: boolean;
  counters: Map<number, number>;
  setCounters: (m: Map<number, number>) => void;
  rival: Team;
}) {
  const text = useMatchText(ru);
  const plan = resolveIceTime(draft);
  const label = ru ? "Звено " : "Line ";
  const names = (team: Team, ids: string[]) =>
    ids
      .map((id) =>
        team.players
          .find((p) => p.id === id)
          ?.name.split(" ")
          .at(-1),
      )
      .join(" · ");
  const extra = draft.players.filter(
    (p) => !p.injury && draft.lines.slice(0, 3).some((group) => group.includes(p.id)),
  );
  return (
    <>
      <label className="bc-select">
        {text("Ротация 5 на 5")}
        <select
          value={plan.preset ?? "custom"}
          onChange={(e) => {
            const preset = e.target.value as keyof typeof ICE_TIME_PRESETS;
            edit((t) => applyIceTimePreset(t, preset));
          }}
        >
          <option value="custom" disabled>
            {text("Своя")}
          </option>
          <option value="balanced">{text("Баланс")}</option>
          <option value="roll">{text("Четыре поровну")}</option>
          <option value="top">{text("Упор на лидеров")}</option>
          <option value="short">{text("В три звена")}</option>
        </select>
      </label>
      <p>
        {ru
          ? "Меняйте нагрузку звеньев и пар. Справа указана доля игрового времени при равных составах. Ноль выводит звено из ротации."
          : "Adjust each unit’s workload. Percentages show its share of even-strength ice time. Set a weight to zero to sit a unit."}
      </p>
      <div className="bd-units">
        {(["forwards", "defense"] as const).map((group, g) => {
          const shares = normalizeShares(plan[group]);
          return (
            <div key={group}>
              <small>{g ? text("Пары защитников") : ru ? "Нападение" : "Forwards"}</small>
              {(g ? draft.defense : draft.lines).map((row, i) => {
                const title = (g ? (ru ? "Пара " : "Pair ") : label) + (i + 1);
                return (
                  <label key={i}>
                    <span title={names(draft, row)}>
                      {i + 1} · {names(draft, row)}
                    </span>
                    <input
                      type="range"
                      min="0"
                      max="50"
                      step="1"
                      value={plan[group][i]}
                      aria-label={title}
                      aria-valuetext={Math.round(shares[i]) + "%"}
                      onChange={(e) => {
                        const v = +e.target.value;
                        edit((t) => setIceTimeWeight(t, group, i, v));
                      }}
                    />
                    <b>{Math.round(shares[i])}%</b>
                  </label>
                );
              })}
            </div>
          );
        })}
      </div>
      <label className="bc-select">
        {ru ? "Дополнительные смены в 4-м звене" : "Double-shift on line 4"}
        <select
          disabled={!plan.forwards[3]}
          value={plan.forwards[3] ? (plan.doubleShift ?? "") : ""}
          onChange={(e) => {
            const id = e.target.value;
            edit((t) => setDoubleShift(t, id || undefined));
          }}
        >
          <option value="">{ru ? "Без усиления" : "Regular unit"}</option>
          {extra.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.ovr} OVR
            </option>
          ))}
        </select>
      </label>
      {home && (
        <div className="bd-matches">
          <small>{ru ? "Последняя смена · 5 на 5" : "Last change · 5-on-5"}</small>
          <p>
            {ru
              ? "Кого выпускать против каждого звена гостей на вбрасываниях. Учитываются усталость и запрет смены после проброса."
              : "Match the visitors at faceoffs, subject to fatigue and icing rules."}
          </p>
          {rival.lines.map((ids, i) => (
            <label className="bc-select" key={i}>
              <span>
                {rival.id} {i + 1} · {names(rival, ids)}
              </span>
              <select
                aria-label={rival.id + " " + (i + 1)}
                value={counters.get(i) ?? -1}
                onChange={(e) => {
                  const next = new Map(counters),
                    v = +e.target.value;
                  if (v < 0) next.delete(i);
                  else next.set(i, v);
                  setCounters(next);
                }}
              >
                <option value={-1}>{ru ? "По ситуации" : "Automatic"}</option>
                {draft.lines.map((row, j) => (
                  <option key={j} value={j} disabled={!plan.forwards[j]}>
                    {label}
                    {j + 1} · {names(draft, row)}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      )}
    </>
  );
}
