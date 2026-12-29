import type { Team, Result } from "./types";
import { penaltyLog } from "./discipline";

type Split = { pts: number; rw: number; w: number; gf?:number; ga?:number };
export interface SeasonSplits {
  opponents: Record<string, Split>;
  away: Split;
  pim: number;
}
const empty = (): Split => ({ pts: 0, rw: 0, w: 0 });
export function addSplits(
  t: Team,
  res: Result,
  side: number,
  points: number,
  win: boolean,
) {
  if (t.competition !== "EIHL" && t.competition!=="LAT2" && t.competition!=="OHLV") return;
  const data = (t.record.splits ??= { opponents: {}, away: empty(), pim: 0 });
  const versus = side === 0 ? res.away : res.home;
  const update = (s: Split) => {
    s.pts += points;
    s.rw += Number(win && !res.ot);
    s.w += Number(win);
    if(t.competition!=="EIHL"){
      s.gf=(s.gf??0)+res.goals[side];
      s.ga=(s.ga??0)+res.goals[1-side];
    }
  };
  update((data.opponents[versus] ??= empty()));
  if (side === 1) update(data.away);
  for (const event of penaltyLog(res.events ?? []))
    if (event.team === t.id)
      data.pim += event.infraction === "fighting" ? 5 : 2;
}

const compare = (a: Split, b: Split) =>
  b.pts - a.pts || b.rw - a.rw || b.w - a.w;
const goals = (a: Team, b: Team) => b.record.gf - a.record.gf;
const diff = (a: Team, b: Team) => goals(a, b) - b.record.ga + a.record.ga;
const fallback = (a: Team, b: Team) => a.id.localeCompare(b.id);

export function orderTeams(teams: Team[]) {
  const league = teams[0]?.competition;
  if((league==="ROU"||league==="HUN2") && teams.every(t=>t.split)){
    const cut=league==="HUN2"?6:4;
    return teams.slice().sort((a,b)=>Number(a.split!.seed>cut)-Number(b.split!.seed>cut) ||
      b.split!.points-a.split!.points || diff(a,b) || goals(a,b) || a.split!.seed-b.split!.seed);
  }
  if (
    league === "SHL" ||
    league === "HA" ||
    league === "DEL"
  )
    return teams
      .slice()
      .sort(
        (a, b) =>
          b.record.pts - a.record.pts ||
          diff(a, b) ||
          goals(a, b) ||
          fallback(a, b),
      );
  const baltic = league==="DEL2" || league==="POL2" || league==="OHLV" || league==="LAT2";
  if (league !== "EIHL" && !baltic)
    return teams
      .slice()
      .sort(
        (a, b) =>
          compare(a.record, b.record) ||
          diff(a, b) ||
          goals(a, b) ||
          fallback(a, b),
      );

  // One mini-table per tied group, never pairwise comparisons that could
  // create a cyclic ordering when three clubs beat each other.
  const table = teams
    .slice()
    .sort(
      (a, b) =>
        b.record.pts - a.record.pts ||
        (league==="DEL2"?diff(a,b)||goals(a,b):0) ||
        a.record.gp - b.record.gp ||
        compare(a.record, b.record),
    );
  for (let i = 0, j; i < table.length; i = j) {
    j = i + 1;
    while (
      j < table.length &&
      (league==="DEL2" ? table[i].record.pts===table[j].record.pts&&!diff(table[i],table[j])&&!goals(table[i],table[j]):
       baltic ? table[i].record.pts===table[j].record.pts :
        table[i].record.gp === table[j].record.gp && !compare(table[i].record, table[j].record))
    )
      j++;
    if (j === i + 1) continue;
    const pool = table.slice(i, j);
    const head = new Map<Team, Split>();
    const tracked = pool.every((t) => !!t.record.splits);
    for (const t of pool) {
      const combined = empty();
      for (const rival of pool) {
        const row = t.record.splits?.opponents[rival.id];
        if (row) {
          combined.pts += row.pts;
          combined.rw += row.rw;
          combined.w += row.w;
          if(baltic){
            combined.gf=(combined.gf??0)+(row.gf??0);
            combined.ga=(combined.ga??0)+(row.ga??0);
          }
        }
      }
      head.set(t, combined);
    }
    if(baltic)pool.sort((a,b)=>{
      const x=head.get(a)!,y=head.get(b)!;
      const goalDiff=(s:Split)=>(s.gf??0)-(s.ga??0);
      if(league==="DEL2")return (tracked?y.pts-x.pts || goalDiff(y)-goalDiff(x) || (y.gf??0)-(x.gf??0):0) || fallback(a,b);
      if(league==="POL2")return (tracked?y.pts-x.pts || goalDiff(y)-goalDiff(x):0) || diff(a,b) || goals(a,b) || b.record.rw-a.record.rw || fallback(a,b);
      return (tracked ? y.pts-x.pts || goalDiff(y)-goalDiff(x) || (y.gf??0)-(x.gf??0) : 0) ||
        b.record.w-a.record.w || diff(a,b) || goals(a,b) ||
        (tracked ? a.record.splits!.pim-b.record.splits!.pim : 0) || fallback(a,b);
    });
    else pool.sort(
      (a, b) =>
        (tracked ? compare(head.get(a)!, head.get(b)!) : 0) ||
        a.record.l - b.record.l ||
        (tracked ? compare(a.record.splits!.away, b.record.splits!.away) : 0) ||
        goals(a, b) ||
        diff(a, b) ||
        (tracked ? a.record.splits!.pim - b.record.splits!.pim : 0) ||
        fallback(a, b),
    );
    table.splice(i, pool.length, ...pool);
  }
  return table;
}
