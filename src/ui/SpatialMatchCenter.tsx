import { useRef, useState } from "react";
import type { Game, Team } from "../engine/types";
import { createClubMatch, applyClubMatch, nextClubFixture } from "../engine/careerMatch";
import { advanceDay } from "../engine/management";
import KeyMatch from "./KeyMatch";

// The calendar and the broadcast share one simulation. Only selected plays
// reach WebGL, and reviewing a clip can never advance or re-roll a fixture.
export default function SpatialMatchCenter({
  game,
  home,
  away,
  edit,
  onComplete,
  finishLabel,
  exhibition = false,
  eliminationRules = game.phase === "playoffs",
}: {
  game: Game;
  home: Team;
  away: Team;
  edit: (fn: (g: Game) => void) => void;
  onComplete: () => void;
  /** Text of the button shown after the final siren. */
  finishLabel?: string;
  exhibition?: boolean;
  eliminationRules?: boolean;
}) {
  const ru = game.language === "ru";
  const tr = (a: string, b: string) => (ru ? a : b);


  const committed = useRef(false);
  const [error,setError] = useState("");
  const finish = (match:ReturnType<typeof createClubMatch>) => {
    if (!match.done || committed.current) return;
    if (!exhibition) {
      let saved = false;
      edit(current => {
        const fixture = nextClubFixture(current);
        if (!fixture || fixture.date !== current.calendar?.date || fixture.date !== game.calendar?.date ||
            current.year !== game.year || current.round !== game.round ||
            fixture.home !== home.id || fixture.away !== away.id) {
          throw Error(tr("Матч не совпадает с календарём", "This fixture has changed"));
        }
        advanceDay(current, applyClubMatch(current, match, fixture.kind === "preseason"));
        saved = true;
      });
      if (!saved) {
        setError(tr("Не удалось записать результат. Проверьте календарь.", "Could not record this result. Check the fixture."));
        return;
      }
    }
    committed.current = true;
    if (document.fullscreenElement) void document.exitFullscreen();
    onComplete();
  };
  const aggregate=exhibition?undefined:nextClubFixture(game)?.aggregate;
  return <KeyMatch createMatch={()=>createClubMatch(home,away,game.seed,eliminationRules,false,aggregate)} side={game.user===away.id?1:0} ru={ru}
    again={finish} error={error} finishLabel={finishLabel ?? tr("К пресс-конференции", "Post-game media")}/>;
}
