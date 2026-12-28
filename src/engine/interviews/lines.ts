import type { L } from "../dialogueText";

export function lines(raw:string): L[] {
  return raw.trim().split(/\r?\n/).map(s=>{
    const [ru,en]=s.split("|");
    if(!ru || !en)throw Error("Missing interview line");
    return {ru,en};
  });
}
