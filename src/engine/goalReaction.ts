import {hash01} from "./handedness";

export type GoalReaction = "wings" | "salute" | "roar" | "pump" | "nod" | "crest" | "listen" | "stride" | "flip";

const ordinary:GoalReaction[]=["wings","salute","pump","roar","crest","listen","stride"];
const close:GoalReaction[]=["roar","wings","pump","salute","stride","listen"];
const subdued:GoalReaction[]=["nod","crest","salute"];

/** Presentation only. Choose once when a goal is awarded; the same reaction
 * travels with every snapshot. Never draw from the hockey simulation RNG. */
export class GoalReactions {
  private recent:GoalReaction[]=[];
  private lastByPlayer=new Map<string,GoalReaction>();
  private count=0;
  private tossed=false;
  constructor(private readonly seed:number){}

  choose(actor:string,seconds:number,margin:number,emptyNet:boolean):GoalReaction{
    const late=seconds>=3300 && (margin===0 || margin===1);
    const restrained=emptyNet || margin>=3 || margin<=-2;
    const pool=restrained?subdued:late?close:ordinary;
    const fresh=pool.filter(x=>!this.recent.includes(x));
    const unique=fresh.filter(x=>x!==this.lastByPlayer.get(actor));
    const choices=unique.length?unique:fresh;
    const key=`${actor}:${this.count++}:${Math.round(seconds*10)}`;
    const rare=late && !restrained && !this.tossed &&
      hash01(key,this.seed^0x15fe8d53)<(seconds>3600?.14:.08);
    const chosen=rare?"flip":choices[Math.floor(hash01(key,this.seed)*choices.length)];
    if(rare)this.tossed=true;
    this.recent=[chosen,...this.recent.slice(0,1)];
    this.lastByPlayer.set(actor,chosen);
    return chosen;
  }
}
