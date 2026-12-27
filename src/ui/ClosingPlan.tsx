import {
  gameStatePressure,
  windows,
  type ClosingPlan as Plan,
} from "../engine/closingPlan";
import type { Tactics } from "../engine/types";
export default function ClosingPlan({
  tactics,
  change,
  clock,
  margin,
}: {
  tactics: Tactics;
  change: (p: Plan) => void;
  clock?: number;
  margin?: number;
}) {
  const value = tactics.closing ?? {};
  const active =
    clock !== undefined && margin !== undefined
      ? gameStatePressure(tactics, clock, margin)
      : 0;
  return (
    <section className="closing-panel">
      <header>
        <strong>{"Closing the game"}</strong>
        <small>5v5 · P3</small>
      </header>
      {(["protect", "chase"] as const).map((key) => (
        <div
          key={key}
          className={
            (key === "protect" ? active < 0 : active > 0) ? "is-active" : ""
          }
        >
          <b>{key === "protect" ? "Protect a lead" : "Chase a goal"}</b>
          <div>
            {([undefined, ...windows] as const).map((n) => (
              <button
                type="button"
                key={n ?? "auto"}
                aria-pressed={value[key] === n}
                onClick={() => {
                  const plan = { ...value };
                  if (n === undefined) delete plan[key];
                  else plan[key] = n;
                  change(plan);
                }}
              >
                {n === undefined ? "Auto" : n === 0 ? "Off" : n + ":00"}
              </button>
            ))}
          </div>
          <small>
            {key === "protect"
              ? "Hold the middle, keep a defender high and take fewer risks."
              : "Press with two forwards and send the weak-side defender into space."}
          </small>
        </div>
      ))}
      <p>{"Select the time left in regulation. Line orders take priority."}</p>
    </section>
  );
}
