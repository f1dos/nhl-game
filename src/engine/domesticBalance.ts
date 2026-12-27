import type { Player, Team, Tactics } from "./types";
import { clamp } from "./random";
import { clubGames, leagues } from "./worldRules";

type Club = Pick<Team,"competition"|"division"|"domesticGames"|"leagueRatingOffset">;

/** The centre of the current domestic player scale, including older saves. */
export function domesticLevel(team: Club) {
  return team.competition ? leagues[team.competition].level-(team.leagueRatingOffset??0) : 74;
}

/** NHL thresholds retain their original meaning. Use the actual number of
 * domestic fixtures for the 10/12-game pools and the Finnish realignment.
 * A promotion may already have happened by the time the review runs. */
export function seasonShare(team?: Club, completedGames?: number) {
  if(!team?.competition)return 1;
  return (completedGames || clubGames(team.competition,team))/82;
}

export function domesticRole(team: Club, rating: number) {
  const relative=rating-domesticLevel(team);
  return relative>=7 ? "star" : relative>=3 ? "top" : relative>=-2 ? "rotation" : "depth";
}

/** Rank on the existing 32-team interest curve, including very small fields. */
export function marketRank(team:Pick<Team,"competition"|"strengthRank">,size:number){
  if(!team.competition)return team.strengthRank??16;
  const rank=team.strengthRank??(size+1)/2;
  return 1+31*clamp((rank-1)/Math.max(1,size-1),0,1);
}

/** Generated intake must not inherit the NHL generator's 48-point floor. */
export function intakeOverall(level:number, draw:number, academy:boolean) {
  const spread=academy?7:6;
  return Math.round(clamp(level-(academy?7:4)+spread*draw,32,level+3));
}

/** Read the dressed unit's strengths within its league. This only seeds
 * new teams. Reopening or editing a lineup never overwrites a user's plan. */
export function domesticSystem(team:Team):Tactics {
  const skaters=team.players.filter(p=>p.pos!=="G");
  const backs=skaters.filter(p=>p.pos==="D");
  const forwards=skaters.filter(p=>p.pos!=="D");
  const average=(players:Player[],a:string,b:string)=>{
    const total=players.reduce((s,p)=>s+p.attributes[a]+p.attributes[b],0);
    return total/(2*players.length)-domesticLevel(team);
  };
  const pace=average(forwards,"speed","acceleration");
  const pressure=average(skaters,"checking","strength");
  const vision=average(forwards,"passing","puckControl");
  const point=average(backs,"firstPass","skating");
  const cover=average(backs,"blocking","defensivePosition");
  const finish=average(forwards,"shooting","accuracy");
  const dial=(gap:number)=>Math.round(clamp(50+gap*4,32,73));
  const hunt=pressure+.45*pace>vision+.65 && pressure>=cover-1;
  const counter=!hunt && cover+point*.3>pace+.8;
  return {
    forecheck:hunt?"2-1-2":counter?"1-3-1":"1-2-2",
    pace:dial(pace-.45*cover),physical:dial(pressure-.5*vision),
    shooting:dial(finish-.72*vision),passingRisk:dial(vision-.5*pressure),
    width:dial(vision+.45*pace-pressure),
    transition:{
      breakout:point>1 && pace>0?"stretch":"close",
      entry:hunt?"chip":vision+pace>0?"carry":"soft",
      regroup:counter||pace>point?"quickUp":"hinge",
      rush:pace>vision?"middle":"delay",
      gap:point>cover&&pressure>0?"step":"retreat",
    },
  };
}
