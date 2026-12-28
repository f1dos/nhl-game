import {lastRun} from './lastRun';
import type { Game, Player, Team } from "./types";
import { orderTeams } from "./tableOrder";
import { clubGames, leagues, playoffPlaces } from "./worldRules";
import { pathway } from "./promotion";
import { baseOverall } from "./potential";
import { domesticLevel } from "./domesticBalance";

export type Direction = "buy" | "hold" | "sell" | "survival";
export interface Outlook {
  rank: number;
  inside: boolean;
  gap: number;
  rival?: string;
  gamesInHand: number;
  direction: Direction;
  urgency: number;
  form: number;
}

// Use the same qualification paths as the bracket. In the NHL, a division
// place can be easier to reach than a wild card, or vice versa.
export function leagueOutlook(g: Game) {
  const result = new Map<string, Outlook>();
  const ordered = orderTeams(g.teams);
  const local = g.competition;
  const maxPoints = local ? leagues[local].points : 2;
  const divisional = !local || local === "KHL" || local === "NED2";
  const pools = divisional ? [...new Set(ordered.map(t=>t.conference))].map(c=>ordered.filter(t=>t.conference===c)) : [ordered];
  for (const pool of pools) {
    const qualified = new Set<Team>();
    if (!local) {
      for (const d of new Set(pool.map(t=>t.division))) {
        for (const t of pool.filter(x=>x.division===d).slice(0,3)) qualified.add(t);
      }
    }
    const field = pool.filter(t=>!qualified.has(t));
    for (const t of field.slice(0,local ? playoffPlaces(local) : 2)) qualified.add(t);
    const outside = pool.filter(t=>!qualified.has(t));
    for (const [index,t] of pool.entries()) {
      const inside = qualified.has(t);
      const possible = (other:Team) => !!local || other.division===t.division || field.includes(inside?t:other);
      const peer = inside ? outside.find(possible) : pool.filter(x=>qualified.has(x)&&possible(x)).at(-1);
      const gp = t.record.gp;
      const games = local ? clubGames(local,t) : Math.max(1,(g.schedule.at(-1)?.round??81)+1);
      const gap = peer ? t.record.pts - peer.record.pts : 0;
      const gamesInHand = peer ? peer.record.gp - gp : 0;
      const form = t.record.form.reduce((s,x)=>s+(x==="W"?1:x==="L"?-1:0),0);
      // A losing streak alone must never trigger a fire sale. Use games
      // in hand, the GM's patience and season progress to price that risk.
      const distance = gap/maxPoints + gamesInHand*.5;
      const progress = Math.min(1,gp/games);
      const urgency = Math.max(0, Math.min(1,(progress-.12)*1.8));
      const patience = (t.aiProfile?.patience??50)/100;
      const margin = 1.4 + (1-progress)*2.5 + patience;
      let direction: Direction = "hold";
      if (gp>=Math.max(3,Math.ceil(games*.2))) {
        const danger = local && pathway(local)?.upper===local &&
          pool.length-index <= (local==="LIIGA"?4:2);
        // A qualifying spot alone says little in a 12-of-14 field.
        // Contenders buy for the playoffs, bubble clubs chase a reachable
        // place late, and mid-table teams keep their options open.
        const pace = t.record.pts / (gp * maxPoints);
        const plan = t.aiProfile?.strategy;
        // A finalist in touch with the playoff field has a reason to keep
        // competing. Don't let last year's result override a rebuild or relegation.
        const finalist = lastRun(g,t.id);
        const defending = finalist&&inside&&pace>=.52&&progress>=.4&&plan!=="draft-lottery";
        const contender = inside && (index < Math.ceil(pool.length*.22) ||
          pace >= .60 || (plan==="stanley-cup" && pace>=.51));
        const chasing = progress>=.45 && Math.abs(distance)<=2.5 && form>=1 && plan!=="draft-lottery";
        const pushing = inside && pace>=.51 && form>=2 && plan!=="draft-lottery";
        if (danger) direction="survival";
        else if (!inside && (-distance>margin+form*.14 || gap+(games-gp)*maxPoints<0)) direction="sell";
        else if (defending || contender || pushing || chasing) direction="buy";
      }
      result.set(t.id,{rank:index+1,inside,gap,rival:peer?.id,gamesInHand,direction,urgency,form});
    }
  }
  return result;
}

export function sellerWeight(outlook:Outlook,t:Team,p:Player) {
  const rental = p.years===1;
  const starter = baseOverall(p)>=domesticLevel(t);
  const prospect = p.age<=24 && p.potential>=domesticLevel(t)+3;
  const pressure = outlook.direction==="sell" ? (prospect?-10:rental?14:6)
    : outlook.direction==="hold" ? 0 : starter ? -16 : -3;
  return pressure*outlook.urgency;
}

export function buyerWeight(outlook:Outlook,t:Team,p:Player) {
  const future = p.age<=24 && p.potential>=domesticLevel(t)+3;
  const immediate = baseOverall(p)>=domesticLevel(t)-1;
  const vacancy = t.players.some(x=>x.pos===p.pos&&x.injury>=5&&baseOverall(x)>=domesticLevel(t)-1);
  const pressure = outlook.direction==="sell" ? (future?6:p.years===1||p.age>=28?-16:-6)
    : outlook.direction==="buy" ? (immediate?9:2)
    : outlook.direction==="survival" ? (immediate?8:1) : 0;
  return pressure*outlook.urgency + (vacancy&&immediate?6:0);
}
