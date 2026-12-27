import {uniforms} from "./sweaterCharts";
import { Color } from "three";
import {REAL_WORLD_CAPTAINS} from "../engine/leadership";
import { localMarks } from "../engine/worldMarks";
import type { Player, Team } from "../engine/types";
import type { TeamKit } from "./hockeyRig";

const shade = (hex: string, amount: number) => `#${new Color(hex).multiplyScalar(amount).getHexString()}`;
type KitClub=Pick<Team,"id"|"color"|"accent"|"logoUrl"|"captainId"|"alternateCaptainIds"> & {
  players?:readonly Pick<Player,"id"|"name">[];
};
export function kitFor(team:KitClub,away:boolean):TeamKit{
  const [body,accent,pants]=uniforms[team.id]??[team.color,team.accent??"#edf0ef",shade(team.color,.5)];
  const white="#e8ecee";
  const shell=team.id==="MTL" || team.id==="FLA" ? pants : team.id==="PHI" ? accent : body;
  // Exhibition and starting rosters may not have a leadership selection.
  // Never transfer a letter just because the player changed teams.
  const captainId=team.captainId??(team.alternateCaptainIds===undefined?
    team.players?.find(player=>player.name===REAL_WORLD_CAPTAINS[team.id])?.id:undefined);
  return {away,captainId,alternateCaptainIds:team.alternateCaptainIds,
    jersey:away?white:body,trim:away?body:accent,accent:away?accent:white,
    pants,helmet:away?white:shade(shell,.82),socks:away?white:body,logo:localMarks[team.id]??team.logoUrl,abbr:team.id};
}

