import { Color } from "three";
import type { Team } from "../engine/types";
import type { TeamKit } from "./hockeyRig";

const shade = (hex: string, amount: number) => `#${new Color(hex).multiplyScalar(amount).getHexString()}`;
// Uniform dyes are independent of the brighter colours used for UI badges.
type Livery=[body:string, secondary:string, pants:string, cut:NonNullable<TeamKit["cut"]>];
const uniforms:Record<string,Livery>={
  ANA:["#e55218","#16191b","#15171a","stripe"], BOS:["#18191a","#e9ac28","#19191a","yoke"],
  BUF:["#053d93","#efb32b","#073787","stripe"], CGY:["#bb202e","#f4bf42","#bb202e","stripe"],
  CAR:["#bd172b","#16181c","#16181c","twin"], CHI:["#c32132","#16171a","#16171a","twin"],
  COL:["#71263e","#266384","#253f55","yoke"], CBJ:["#112d51","#bd253b","#bb2535","stripe"],
  DAL:["#087344","#1b2323","#1b2323","stripe"], DET:["#bf152c","#f0f1ef","#bd1b2c","stripe"],
  EDM:["#10418a","#e36127","#123b78","yoke"], FLA:["#b61e37","#17314c","#172f48","hoop"],
  LAK:["#181a1d","#aab0b4","#151619","stripe"], MIN:["#104b3d","#decba6","#16483b","stripe"],
  MTL:["#b61e33","#153569","#153569","hoop"], NSH:["#eab323","#092e51","#112c48","stripe"],
  NJD:["#bb1b30","#19191b","#18191a","yoke"], NYI:["#12478b","#e66b25","#123e78","stripe"],
  NYR:["#174399","#bc2237","#bb2434","stripe"], OTT:["#191b1d","#be2335","#19191b","twin"],
  PHI:["#df5f1c","#17191a","#17191a","yoke"], PIT:["#1a1b1d","#e9b438","#18191b","stripe"],
  SEA:["#102d40","#85c8c0","#112d41","stripe"], SJS:["#08737b","#171f22","#09636a","stripe"],
  STL:["#154a97","#e8b83e","#15365e","yoke"], TBL:["#143786","#ebedef","#17377d","twin"],
  TOR:["#103983","#eff1f2","#123578","twin"], UTA:["#20262b","#73b9d1","#20262b","stripe"],
  VAN:["#114184","#078554","#123c71","stripe"], VGK:["#b2965f","#323c40","#31393e","stripe"],
  WSH:["#bb2038","#16334e","#162f46","stripe"], WPG:["#153655","#3476a5","#192f48","yoke"]
};
export function kitFor(team:Pick<Team,"id"|"color"|"logoUrl">,away:boolean):TeamKit{
  const [body,accent,pants,cut]=uniforms[team.id]??[team.color,"#edf0ef",shade(team.color,.5),"stripe"];
  const white="#e8ecee";
  return {jersey:away?white:body,trim:away?body:accent,accent:away?accent:white,cut,
    pants,helmet:away?white:shade(body,.82),socks:away?white:body,logo:team.logoUrl,abbr:team.id};
}

