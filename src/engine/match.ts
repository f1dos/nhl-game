import { syncGoalieRoles, teamOverall } from "./ratings";
import { finishGoalieShift, gameGoalieLoad, logGoalieUse } from "./creaseRotation";
import { creationSkill } from "./playmaking";
import { overtimeRules,resolveShootout,shootoutRounds } from "./shootout";
import {gameStatePressure} from "./closingPlan";
import { execution, skatingLoad } from "./systemFit";
import { transitionMatchup } from "./transition";
import { RULES } from "./rules";
import { fightSchedule } from "./afterWhistle";
import { MAJOR_SECONDS, minorRisk, checkCommitment } from "./discipline";
import {
  skaterCounts,
  expireMinors,
  releaseMinor,
  type MinorPenalty,
} from "./manpower";
import { injuryProbability, inflictInjury } from "./injuries";
import { RNG, clamp } from "./random";
import type {
  Team,
  Player,
  Result,
  Event,
  SpecialTeamsSituation,
  SpecialTeamUnit,
} from "./types";
import { ensureSpecialTeams, lineChemistry } from "./tactics";
import {
  inGameWear,
  lineWithDoubleShift,
  normalizeShares,
  overloadFatigue,
  pickNextUnit,
  resolveIceTime,
  shiftLength,
} from "./iceTime";
import { snapshotStats, updateMatchPerformance } from "./performance";
import { rateMatch } from "./matchRatings";
export function simulateMatch(
  home: Team,
  away: Team,
  r: RNG,
  playoffs = false,
  date?: string,
  aggregate?:import("./worldRules").AggregateLeg,
): Result {
  const teams = [home, away];
  const overtime=overtimeRules(playoffs,aggregate);
  teams.forEach(syncGoalieRoles);
  // Roster changes between rounds can leave the preseason snapshot stale.
  for(const team of teams)if(team.competition)team.strengthRating=teamOverall(team);
  const statsBefore = snapshotStats(teams);
  const transition=teams.map((team,i)=>transitionMatchup(team,teams[1-i]));
  for (const t of teams) {
    if (
      !t.players.some((p) => p.pos === "G" && p.injury === 0) ||
      t.players.filter((p) => p.pos !== "G" && p.injury === 0).length < 5
    )
      throw Error(`Недостаточно здоровых игроков: ${t.id}`);
  }
  const res: Result = {
    ...(date?{date}:{}),
    home: home.id,
    away: away.id,
    goals: [0, 0],
    shots: [0, 0],
    xg: [0, 0],
    pp: [0, 0],
    ppo: [0, 0],
    ot: false,
    so: false,
    duration: RULES.regulationSeconds,
    events: [],
  };
  const penalty: MinorPenalty[][] = [[], []];
  // Matching majors remove the two participants, never a skater from
  // either unit. Keep them out of the minor/PP expiry queue.
  const majors: MinorPenalty[][] = [[], []];
  const fights = fightSchedule(r.seed);
  const boutRandom = new RNG(r.seed ^ 0x63acbe1);
  let currentIce: Player[][] = [[], []];
  let advantage = [false, false];
  const active = teams.map((t) =>
    [...new Set([...t.lines.flat(), ...t.defense.flat(), t.goalie])]
      .map((id) => t.players.find((p) => p.id === id)!)
      .filter(Boolean),
  );
  const goalies = teams.map(
    (t, i) =>
      active[i].find((p) => p.pos === "G" && p.injury === 0) ||
      t.players.find((p) => p.pos === "G" && p.injury === 0)!,
  );
  res.startingGoalies = goalies.map(p=>p?.id??"");
  res.startingUnits = Object.fromEntries(teams.flatMap(team =>
    [team.lines, team.defense].flatMap(units =>
      units.flatMap((ids, i) => ids.map(id => [id, i+1])))));
  const appeared = new Set<string>();
  // Weight involvement within the current unit; chances and ice time still come from play.
  const involvement = (player: Player, skill: string) => {
    const rating = player.ovr - (player.formAdjustment ?? 0);
    const elite = player.pos === "D" ? 0 : Math.max(0, rating - 88);
    return (player.pos === "D" && skill === "accuracy" ? 0.82 : 1)
      * clamp(1 + (player.attributes[skill] - 78) * 0.014, 0.68, 1.32)
      * (1 + Math.min(1.1, elite * 0.11));
  };
  const weights = new Map(teams.flatMap(t => t.players.map(p => {
    const play=creationSkill(p);
    return [p, {
      play,
      shot:involvement(p,"accuracy")*(1-.50*play),
      pass:involvement(p,"passing")*(1+1.55*play),
    }] as const;
  })));
  function pickContributor(unit: Player[], action: "shot" | "pass") {
    let draw = r.next() * unit.reduce((sum,p)=>sum + weights.get(p)![action],0);
    for (const player of unit) {
      draw -= weights.get(player)![action];
      if (draw < 0) return player;
    }
    return unit[unit.length-1];
  }
  const minutes = new Map<string, number>();
  function participate(p: Player, dt: number) {
    if (!appeared.has(p.id)) {
      appeared.add(p.id);
      p.stats.gp++;
    }
    p.stats.toi += dt / 60;
    minutes.set(p.id, (minutes.get(p.id) || 0) + dt / 60);
  }
  const emit = (
    time: number,
    type: Event["type"],
    side: number,
    p: Player,
    text: string,
    xg?: number,
    infraction?: Event["infraction"],
  ) =>
    res.events.push({
      time,
      type,
      ...(infraction && {infraction}),
      team: teams[side].id,
      player: p.name,
      playerId: p.id,
      skaters:
        type === "shootout"
          ? undefined
          : currentIce.map((ps) => ps.map((x) => x.id)),
      text,
      x: side === 0 ? r.int(52, 90) : r.int(10, 48),
      y: r.int(18, 82),
      score: [...res.goals],
      xg,
    });
  // Even-strength rotation: the line/pair furthest behind its configured
  // share takes each new shift. Credit is even-strength seconds played.
  const rotation = teams.map((t) => {
    const plan = resolveIceTime(t);
    return {
      plan,
      shift: shiftLength(t),
      forwards: normalizeShares(plan.forwards),
      defense: normalizeShares(plan.defense),
      fCredit: [0, 0, 0, 0],
      dCredit: [0, 0, 0],
      line: -1,
      pair: -1,
      index: -1,
      special: true,
    };
  });
  const shiftOf = new Map<string, number>();
  teams.forEach((t, i) =>
    t.players.forEach((p) => shiftOf.set(p.id, rotation[i].shift)),
  );
  function rotate(i: number, time: number, even: boolean) {
    const rot = rotation[i];
    const index = Math.floor((time - 1) / rot.shift);
    if (even && (index !== rot.index || rot.special || rot.line < 0)) {
      const unit = (credit: number[]) => credit.map((c) => c / rot.shift);
      rot.line = pickNextUnit(rot.forwards, unit(rot.fCredit), rot.line);
      rot.pair = pickNextUnit(rot.defense, unit(rot.dCredit), rot.pair);
      rot.index = index;
    }
    rot.special = !even;
    return rot;
  }
  function onIce(
    i: number,
    time: number,
    count: number,
    opponentCount: number,
  ) {
    const t = teams[i];
    const situation = situationFor(count, opponentCount);
    const special = situation ? ensureSpecialTeams(t)[situation] : undefined;
    const rot = rotate(i, time, !special);
    const plannedIds = special?.players ?? [
      ...lineWithDoubleShift(t, Math.max(0, rot.line), rot.plan),
      ...t.defense[Math.max(0, rot.pair)],
    ];
    const planned = plannedIds
      .map((id) => t.players.find((p) => p.id === id)!)
      .filter(Boolean);
    const available = (p: Player) =>
      p.injury === 0 && !penalty[i].some((x) => x.playerId === p.id) &&
      !majors[i].some((x) => x.playerId === p.id);
    const selected = planned.filter(available);
    for (const missing of planned.filter((p) => !available(p))) {
      const replacement = t.players
        .filter((p) => p.pos !== "G" && available(p) && !selected.includes(p))
        .sort(
          (a, b) =>
            Number(b.pos === missing.pos) - Number(a.pos === missing.pos) ||
            (minutes.get(a.id) || 0) - (minutes.get(b.id) || 0),
        )[0];
      if (replacement) selected.push(replacement);
    }
    // Keep defensemen represented in reduced-strength units.
    const forwards = selected.filter((p) => p.pos !== "D"),
      defenders = selected.filter((p) => p.pos === "D");
    return [
      ...forwards.slice(
        0,
        count - Math.min(defenders.length, count === 3 ? 1 : 2),
      ),
      ...defenders,
    ].slice(0, count);
  }
  const nhlMatch = !home.competition && !away.competition;
  function effective(p: Player, a: string) {
    // Heavy usage wears a skater down as the game goes on.
    const wear =
      p.pos === "G"
        ? 0
        : inGameWear(minutes.get(p.id) || 0, p.pos, shiftOf.get(p.id));
    return (
      p.attributes[a] *
      (1 - (p.pos==="G"?0:p.fatigue * 0.002) - Math.min(40, wear) * 0.004) *
      (p.injury ? 0.8 : 1) *
      (nhlMatch ? 0.96 + p.morale * 0.0005 : 0.92 + p.morale * 0.001) *
      (0.97 + (p.motivation ?? 50) * 0.0006)
    );
  }
  const avg = (ps: Player[], a: string) =>
    ps.reduce((s, p) => s + effective(p, a), 0) / Math.max(1, ps.length);
  // A starter can stop shots, but can't carry a weak third pair through
  // its shifts. Use the actual five on the ice, excluding scratches and G.
  function unitRating(unit: Player[]) {
    return unit.reduce((sum, p) => sum + p.ovr, 0) / Math.max(1, unit.length);
  }
  function goalieChanceAdjustment(goalie: Player) {
    const reflexes = effective(goalie, "reflexes");
    if (!nhlMatch) return (75 - reflexes) * 0.0015;
    const position = goalie.attributes.goaliePosition == null ? reflexes : effective(goalie, "goaliePosition");
    const rebounds = goalie.attributes.reboundControl == null ? reflexes : effective(goalie, "reboundControl");
    const skill = 0.32 * reflexes + 0.28 * position + 0.2 * rebounds + 0.2 * goalie.ovr;
    // Preserve technique differences without extrapolating linearly at the extremes.
    return 0.016 * Math.tanh((75 - skill) / 18);
  }
  const situationFor = (
    count: number,
    opponentCount: number,
  ): SpecialTeamsSituation | undefined =>
    count === 6
      ? "6v5"
      : count === 5 && opponentCount === 6
        ? "5v6"
        : count === 5 && opponentCount === 4
          ? "5v4"
          : count === 5 && opponentCount === 3
            ? "5v3"
            : count === 4 && opponentCount === 3
              ? "4v3"
              : count === 4 && opponentCount >= 5
                ? "4v5"
                : count === 3 && opponentCount >= 5
                  ? "3v5"
                  : count === 3 && opponentCount === 4
                    ? "3v4"
                    : count === 3 && opponentCount === 3
                      ? "3v3"
                      : undefined;
  const styleImpact = (style?: SpecialTeamUnit["style"]) => {
    const values: Record<
      SpecialTeamUnit["style"],
      { control: number; attack: number; defense: number }
    > = {
      umbrella: { control: 2, attack: 0.008, defense: 0 },
      overload: { control: 3, attack: 0.006, defense: -0.003 },
      "net-front": { control: -1, attack: 0.012, defense: -0.002 },
      diamond: { control: 0, attack: 0, defense: 0.012 },
      box: { control: -2, attack: -0.002, defense: 0.011 },
      wedge: { control: -1, attack: 0, defense: 0.009 },
      triangle: { control: 0, attack: 0.002, defense: 0.009 },
      aggressive: { control: 4, attack: 0.004, defense: -0.005 },
      possession: { control: 5, attack: 0.003, defense: 0.002 },
      "protect-lead": { control: -3, attack: -0.004, defense: 0.014 },
    };
    return style
      ? values[style]
      : { control: 0, attack: 0, defense: 0 };
  };
  function step(time: number, dt = 20) {
    expireMinors(penalty, time - dt);
    if(majors[0].length)expireMinors(majors,time-dt);
    const counts = skaterCounts(
      penalty,
      overtime.three && time > RULES.regulationSeconds,
    );
    const emptyNet = [false, false];
    if (!aggregate?.first && time >= 3390 && time <= RULES.regulationSeconds) {
      const margin=res.goals[0]-res.goals[1]+(aggregate?.lead??0);
      const trailing = margin<0 ? 0 : margin>0 ? 1 : -1;
      if (
        trailing >= 0 &&
        Math.abs(margin) <= 2 &&
        counts[trailing] === 5 && (teams[trailing].tactics.emptyNetSeconds??120)>0 &&
        time>=3600-(teams[trailing].tactics.emptyNetSeconds??120)
      ) {
        counts[trailing] = 6;
        emptyNet[trailing] = true;
      }
    }
    const ice = [
      onIce(0, time, counts[0], counts[1]),
      onIce(1, time, counts[1], counts[0]),
    ];
    const specialStyles = teams.map((team, index) => {
      const situation = situationFor(counts[index], counts[1 - index]);
      return styleImpact(
        situation ? ensureSpecialTeams(team)[situation]?.style : undefined,
      );
    });
    currentIce = ice;
    for (let i = 0; i < 2; i++) {
      // A sixth skater is an attacker, not a penalty against the opponent.
      const next = penalty[i].length < penalty[1-i].length;
      if (next && !advantage[i]) res.ppo[i]++;
      advantage[i] = next;
    }
    ice.forEach((ps, i) => {
      ps.forEach((p) => participate(p, dt));
      const rot = rotation[i];
      if (!rot.special) {
        rot.fCredit[rot.line] += dt;
        rot.dCredit[rot.pair] += dt;
      }
    });
    goalies.forEach((p, i) => {
      if (!emptyNet[i]) participate(p, dt);
    });
    const five=counts[0]===5 && counts[1]===5 && !emptyNet[0] && !emptyNet[1];
    if(five && fights.length && time>=fights[0] && time<RULES.regulationSeconds &&
      !majors[0].length && teams.every(t=>t.players.filter(p=>p.pos!=="G" && !p.injury).length>5)){
      fights.shift();
      ice.forEach((unit,i)=>{
        const fighter=unit.map(p=>({p,weight:(p.attributes.checking??70)+boutRandom.next()*38}))
          .sort((a,b)=>b.weight-a.weight)[0].p;
        fighter.stats.pim+=MAJOR_SECONDS/60;
        majors[i].push({playerId:fighter.id,expires:time+MAJOR_SECONDS});
        emit(time,"penalty",i,fighter,"Драка · 5 минут / Fighting · 5 minutes",undefined,"fighting");
      });
      return;
    }
    const late=five && time>=2400?teams.map((team,i)=>gameStatePressure(team.tactics,time,
      res.goals[i]-res.goals[1-i]+(i?-1:1)*(aggregate?.lead??0))):undefined;
    const fit=five?teams.map((team,i)=>execution(team.tactics,teams[1-i].tactics.forecheck,
      avg(ice[i],"passing"),avg(ice[1-i],"defensivePosition"))):undefined;
    // Keep special teams and European league calibration independent.
    const matchup = five && nhlMatch
      ? clamp(unitRating(ice[0]) - unitRating(ice[1]), -12, 12)
      : 0;
    // Passing and speed already contribute to the unit OVR and to shot
    // quality. Compress the combined personnel advantage once, before
    // applying tactics, home ice or penalties. No score/standings feedback.
    const puckSkill = ice.map(unit => avg(unit, "passing") + avg(unit, "speed") * 0.25);
    const possessionEdge = 9 * Math.tanh((puckSkill[0] - puckSkill[1] + matchup * 0.85) / 14);
    const control = teams.map(
      (t, i) =>
        (five && nhlMatch ? (i === 0 ? possessionEdge : -possessionEdge) / 2 : puckSkill[i]) +
        checkCommitment(t.tactics.physical)*1.6 +
        (t.tactics.forecheck === "2-1-2"
          ? 4
          : t.tactics.forecheck === "1-3-1"
            ? -3
            : 0) +
        (five && nhlMatch ? 0 : ((t.strengthRating ?? 75) - 75) * 0.35) +
        (counts[i] > counts[1 - i] ? 15 : 0) +
        specialStyles[i].control + (fit?.[i].control??0) + (five?transition[i].control:0) + (late?.[i]??0)*2.5,
    );
    const side =
      r.next() < clamp(0.515 + (control[0] - control[1]) * 0.004, 0.3, 0.7)
        ? 0
        : 1;
    const other = 1 - side;
    const t = teams[side];
    let p = r.pick(ice[side]);
    if (
      r.next() <
        injuryProbability(p, t.tactics.physical, minutes.get(p.id) || 0) &&
      teams[side].players.filter((x) => x.pos !== "G" && x.injury === 0)
        .length > 5
    ) {
      const type = inflictInjury(p, r);
      emit(time, "injury", side, p, `Травма: ${type} / Injury: ${type}`);
      return;
    }
    const roll = r.next();
    const risk=minorRisk(t.tactics,p.attributes.discipline);
    if (roll < risk && penalty[side].length < 2) {
      penalty[side].push({
        playerId: p.id,
        expires: time + RULES.minorPenaltySeconds,
      });
      p.stats.pim += 2;
      // Reuse the call roll so the label consumes no extra match randomness.
      const rough=roll<risk*(.24+t.tactics.physical*.006);
      emit(time,"penalty",side,p,rough ? "Грубость / Roughing · 2 min" : "Задержка / Holding · 2 min",
        undefined,rough?"roughing":"holding");
      return;
    }
    if (roll < 0.1) {
      emit(time, "hit", side, p, "Силовой приём / Hit");
      return;
    }
    if (roll < 0.17) {
      emit(time, "turnover", side, p, "Перехват / Takeaway");
      return;
    }
    if (roll < 0.22) {
      emit(time, "faceoff", side, p, "Вбрасывание / Faceoff");
      return;
    }
    if (
      roll >
      RULES.baseShotThreshold + (fit?.[side].volume??0) + (five?transition[side].volume:0) + (late?.[side]??0)*.042 +
        (t.tactics.shooting - 50) * 0.001 +
        (t.tactics.pace - 50) * 0.0005
    )
      return;
    const pp = advantage[side];
    p = pickContributor(ice[side], "shot");
    const goalie = goalies[other];
    const defense = avg(ice[other], "defensivePosition");
    const chemistry = lineChemistry(ice[side]);
    // The setup only helps a teammate. No playmaker can set up his own shot.
    const options = ice[side].filter(a=>a.id!==p.id);
    const setup=options.reduce((best,a)=>Math.max(best,weights.get(a)!.play),0);
    // Tight coverage takes away time for the marked shooter, but opens a lane for his linemates.
    const mark=five && teams[other].tactics.markPlayer;
    const coverage=mark && ice[side].some(a=>a.id===mark) ? (p.id===mark ? -.012 : .003) : 0;
    const supportEdge = avg(ice[side], "passing") - defense;
    const xg = clamp(
      RULES.baseExpectedGoal + coverage + (fit ? fit[side].danger+fit[other].counter : 0) + (five?transition[side].danger:0) + (late?.[other]??0)*.007 - Math.max(0,late?.[side]??0)*.002 +
        (effective(p, "accuracy") - 75) * 0.0016 +
        (five && nhlMatch
          ? 0.013 * Math.tanh((supportEdge + (side === 0 ? matchup : -matchup) * 0.55) / 16)
          : supportEdge * 0.0012) +
        (chemistry - 75) * 0.0004 + setup*.008 +
        (pp ? RULES.powerPlayExpectedGoalBonus : emptyNet[side] ? .04 : 0) +
        specialStyles[side].attack -
        specialStyles[other].defense +
        (teams[other].tactics.forecheck === "2-1-2" ? 0.009 : 0) -
        (teams[other].tactics.forecheck === "1-3-1" ? 0.006 : 0),
      0.025,
      0.24,
    );
    const strain=gameGoalieLoad(teams[other].creaseLoad?.[goalie.id]??goalie.fatigue/100,
      minutes.get(goalie.id)??0,goalie.stats.sa-statsBefore[goalie.id].sa);
    const chance = emptyNet[other] ? .28 : clamp(
      xg +
        goalieChanceAdjustment(goalie) + strain*.016,
      0.018,
      0.28,
    );
    const scored=r.next()<chance;
    // A missed empty net cannot be a save or a shot on goal. Keep the
    // old coordinate draws so the next play in a seeded save is unchanged.
    if(!scored && emptyNet[other]){
      r.next();r.next();
      return;
    }
    res.shots[side]++;
    res.xg[side] += xg;
    p.stats.sog++;
    if(!emptyNet[other])goalie.stats.sa++;
    if (scored) {
      res.goals[side]++;
      p.stats.g++;
      if(!emptyNet[other])goalie.stats.ga++;
      const helpers:string[]=[];
      // A broken play and a shorthanded rush have fewer touches than
      // an organised unit. Scale the extra pass with the available support.
      const linked=clamp((avg(ice[side],"passing")-75)/25,-.4,.8);
      const support=pp?.055:advantage[other]?-.12:fit?.[side].link??0;
      if (r.next() < .79+setup*.066+support+linked*.05 && options.length) {
        const a = pickContributor(options, "pass");
        a.stats.a++;helpers.push(a.name);
        const remaining = options.filter(b => b.id !== a.id);
        if (r.next() < .45+setup*.078+support+linked*.08 && remaining.length) {
          const b = pickContributor(remaining, "pass");
          b.stats.a++;
          helpers.push(b.name);
        }
      }
      if (pp) {
        res.pp[side]++;
        if(!aggregate?.chl){
          releaseMinor(penalty, other);
          advantage[side] = false;
        }
      } else {
        if(aggregate?.chl&&advantage[other]){
          releaseMinor(penalty,side);
          advantage[other]=false;
        }
        ice[side].forEach((a) => a.stats.plus++);
        ice[other].forEach((a) => a.stats.plus--);
      }
      emit(
        time,
        "goal",
        side,
        p,
        emptyNet[other] ? "Гол в пустые ворота / Empty-net goal" :
        pp ? "Гол в большинстве / Power play goal" : "ГОЛ / GOAL",
        xg,
      );
      res.events.at(-1)!.assists=helpers;
      if(emptyNet[other])res.events.at(-1)!.emptyNet=true;
    } else emit(time, "shot", side, p, "Бросок — сейв / Shot saved", xg);
    // The successful PP may already have released a minor above.
    if(pp || advantage[other]) res.events.at(-1)!.specialTeam=pp ? "PP" : "SH";
  }
  for (
    let time = RULES.eventStepSeconds;
    time <= RULES.regulationSeconds;
    time += RULES.eventStepSeconds
  )
    step(time);
  const level=()=>res.goals[0]+(aggregate?.lead??0)===res.goals[1];
  if (!aggregate?.first && level()) {
    res.ot = true;
    const limit=overtime.until;
    let time = 3620;
    while (level() && time <= limit) {
      step(time);
      res.duration = time;
      time += 20;
    }
    if (level()) {
      res.so = true;
      const blocked=penalty.map((ps,i)=>[...ps,...majors[i]].filter(p=>p.expires>limit).map(p=>p.playerId));
      const series=res.shootout=resolveShootout(teams,goalies,new RNG(r.int(0,0xffffffff)^0x3c6ef372),[],blocked,shootoutRounds(home,!!aggregate?.chl));
      const winner=series.attempts[series.deciding];
      res.goals[winner.side]++;
      emit(limit,"shootout",winner.side,teams[winner.side].players.find(p=>p.id===winner.player)!,
        "Победа по буллитам / Shootout winner");
    }
  }
  res.iceMinutes=Object.fromEntries(minutes);
  const draw=res.goals[0]===res.goals[1];
  const winner = res.goals[0] > res.goals[1] ? 0 : 1;
  if(!draw)goalies[winner].stats.wins++;
  teams.forEach((t) =>
    t.players
      .filter((p) => appeared.has(p.id))
      .forEach((p) => {
        const played=minutes.get(p.id)??0;
        if(p.pos==="G"){
          const shots=p.stats.sa-statsBefore[p.id].sa;
          finishGoalieShift(p,played,shots);
          if(date)logGoalieUse(p,{date,minutes:played,shots,start:true});
        } else {
          p.fatigue=clamp(p.fatigue+(7+played*.1)*skatingLoad(t.tactics)+overloadFatigue(played,p.pos),0,100);
        }
        p.morale = clamp(
          p.morale + (draw?0:teams[winner].players.includes(p) ? 2 : -1),
          20,
          100,
        );
      }),
  );
  updateMatchPerformance(teams, statsBefore, draw?"":teams[winner].id);
  rateMatch(teams, statsBefore, draw?"":teams[winner].id, res);
  return res;
}
