import shootingSides from "../data/shooting-sides.json";
import {seeded} from "./names";

type ShootingSide = "L" | "R";
type StickIdentity = {id:string; externalId?:number; shoots?:ShootingSide};
const recorded: Readonly<Record<string,string>> = shootingSides;

export function hash01(id: string, salt = 0) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 100000) / 100000;
}
export function shootingSide(player:StickIdentity):ShootingSide {
  const nhlId=player.externalId ?? player.id.match(/^nhl-[A-Z]{3}-(\d+)$/)?.[1];
  const side=nhlId && recorded[nhlId];
  if(side==="L" || side==="R")return side;
  if(player.shoots)return player.shoots;
  // Recover the scouting report shown by older saves before the draft.
  if(player.id.startsWith("draft-"))return seeded(player.id+":s")/4294967296<.62 ? "L" : "R";
  return hash01(player.id,3)<.62 ? "L" : "R";
}

// Facing local +Z, the player's anatomical left is +X.
export const stickSide=(player:StickIdentity)=>shootingSide(player)==="L" ? 1 : -1;
