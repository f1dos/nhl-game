import { Color } from "three";
import {REAL_WORLD_CAPTAINS} from "../engine/leadership";
import { localMarks } from "../engine/worldMarks";
import type { Player, Team } from "../engine/types";
import type { TeamKit } from "./hockeyRig";

const shade = (hex: string, amount: number) => `#${new Color(hex).multiplyScalar(amount).getHexString()}`;
// Uniform dyes are independent of the brighter colours used for UI badges.
type Livery=[body:string, secondary:string, pants:string];
const uniforms:Record<string,Livery>={
  ANA:["#e55218","#16191b","#15171a"], BOS:["#18191a","#e9ac28","#19191a"],
  BUF:["#053d93","#efb32b","#073787"], CGY:["#bb202e","#f4bf42","#bb202e"],
  CAR:["#bd172b","#16181c","#16181c"], CHI:["#c32132","#16171a","#16171a"],
  COL:["#71263e","#266384","#253f55"], CBJ:["#112d51","#bd253b","#bb2535"],
  DAL:["#087344","#1b2323","#1b2323"], DET:["#bf152c","#f0f1ef","#bd1b2c"],
  EDM:["#10418a","#e36127","#123b78"], FLA:["#b61e37","#17314c","#172f48"],
  LAK:["#181a1d","#aab0b4","#151619"], MIN:["#104b3d","#decba6","#16483b"],
  MTL:["#b61e33","#153569","#153569"], NSH:["#eab323","#092e51","#112c48"],
  NJD:["#bb1b30","#19191b","#18191a"], NYI:["#12478b","#e66b25","#123e78"],
  NYR:["#174399","#bc2237","#bb2434"], OTT:["#191b1d","#be2335","#19191b"],
  PHI:["#df5f1c","#17191a","#17191a"], PIT:["#1a1b1d","#e9b438","#18191b"],
  SEA:["#102d40","#85c8c0","#112d41"], SJS:["#08737b","#171f22","#09636a"],
  STL:["#154a97","#e8b83e","#15365e"], TBL:["#143786","#ebedef","#17377d"],
  TOR:["#103983","#eff1f2","#123578"], UTA:["#20262b","#73b9d1","#20262b"],
  VAN:["#114184","#078554","#123c71"], VGK:["#b2965f","#323c40","#31393e"],
  WSH:["#bb2038","#16334e","#162f46"], WPG:["#153655","#3476a5","#192f48"]
};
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

