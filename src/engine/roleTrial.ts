import type {Game,Player,Result,Team} from "./types";
import type {ConversationState} from "./conversations";
import {syncMoraleBonus} from "./franchiseWorld";

export type TrialRole="power"|"kill"|"start";
export interface RoleTrial{
  club:string;year:number;playerId:string;name:string;role:TrialRole;
  made:string;checked?:string;games:number;used:number;
  log:{date:string;opponent:string;seconds:number;played:boolean}[];
  status:"active"|"kept"|"broken"|"void";
}
export const roleNames={
  power:{ru:"Большинство",en:"Power play"},
  kill:{ru:"Меньшинство",en:"Penalty kill"},
  start:{ru:"Старт в воротах",en:"Goalie starts"}
};
export function roleTerms(role:TrialRole){
  return role==="start"?{ru:"Два старта в трёх матчах",en:"Two starts in three games"}:
    {ru:"Не меньше 15 секунд в двух из трёх матчей с такой спецбригадой",
      en:"At least 15 seconds in two of three games with that special team"};
}

import {metThisRound} from "./mediaMemory";
export function eligibleTrialRoles(g:Game,id:string):TrialRole[]{
  const team=g.teams.find(t=>t.id===g.user),player=team?.players.find(p=>p.id===id);
  if(!player || player.injury || g.phase!=="regular" || !g.calendar?.date ||
      metThisRound(g,player) || g.roleTrials?.some(t=>t.club===g.user && t.year===g.year &&
      t.playerId===id && (t.status==="active" || t.checked===g.calendar?.date)))return [];
  const goalie=player.pos==="G";
  if(goalie && (g.playerRequests?.promises??[]).some(p=>p.kind==="starts" && p.status==="active" && p.playerId===id))return [];
  const promises=g.roleTrials?.filter(t=>t.year===g.year && t.club===g.user && t.status==="active")??[];
  // A pair of goalies cannot both be guaranteed two of the next three starts.
  return goalie?(promises.some(t=>t.role==="start")?[]:["start"]):
    (["power","kill"] as const).filter(role=>promises.filter(t=>t.role===role).length<(role==="power"?5:4));
}

export function trialOffer(role:TrialRole){
  if(role==="start")return {ru:"Дам тебе два старта в ближайших трёх матчах. Хочу увидеть, как ты справишься с нагрузкой.",
    en:"You’ll start two of our next three games. I want to see how you handle the workload."};
  return role==="power"?{ru:"Из трёх ближайших матчей с большинством как минимум в двух ты получишь смену.",
    en:"Of the next three games where we get a power play, you’ll get a shift in at least two."}:
    {ru:"Доверю тебе меньшинство. В двух из следующих трёх матчей с удалениями выпущу тебя на лёд.",
      en:"I want you on the kill. You’ll get a shift in at least two of our next three games shorthanded."};
}

export function agreeOnTrial(g:Game,state:ConversationState,role:TrialRole):ConversationState{
  if(state.finished || state.year!==g.year || state.round!==g.round ||
      !["role","development","ice-time","future"].includes(state.topic) ||
      !eligibleTrialRoles(g,state.playerId).includes(role))throw Error("Role trial unavailable");
  const t=g.teams.find(t=>t.id===g.user)!,p=t.players.find(p=>p.id===state.playerId)!;
  const prior=g.roleTrials?.find(r=>r.club===g.user && r.playerId===p.id && r.status!=="void");
  const guarded=prior?.status==="broken" || (p.relationship??50)<36 || state.mood==="negative";
  const established=assignedRole(t,p,role);
  const mood=guarded||established?"neutral":"positive";
  const response=guarded?
    {ru:"Давайте посмотрим на протокол через три игры. Мне важны смены, а не разговоры.",en:"Let’s look at the game sheets after three games. I need shifts, not another speech."}:
    established?{ru:"Я уже выхожу в этой роли. Хорошо, что вы по-прежнему на меня рассчитываете.",en:"I’m already doing that job. Good to know I still have your trust."}:
    role==="start"?{ru:"Отлично. Два старта дадут мне шанс поймать ритм.",en:"Good. Two starts will give me a chance to find a rhythm."}:
    role==="power"?{ru:"Наконец-то! Останусь с ребятами после тренировки, разберём вход в зону.",en:"Finally! I’ll stay after practice and work through our entries with the guys."}:
    {ru:"Я готов. Давайте перед игрой посмотрим, откуда они бросают в большинстве.",en:"I’m in. Let’s watch where their power play shoots from before the game."};
  return {...state,roleTrial:role,finished:true,mood,exchanges:state.exchanges+1,
    turns:[...state.turns,{speaker:"manager",text:trialOffer(role),label:roleNames[role]},
      {speaker:"player",text:response,mood}]};
}

export function assignedRole(team:Team,player:Player,role:TrialRole){
  return role==="start"?team.goalie===player.id:
    !!team.specialTeams?.[role==="power"?"5v4":"4v5"]?.players.includes(player.id);
}
export function registerTrial(g:Game,p:Player,role:TrialRole){
  if(!eligibleTrialRoles(g,p.id).includes(role))throw Error("Role trial unavailable");
  g.roleTrials=[{year:g.year,club:g.user,playerId:p.id,name:p.name,role,made:g.calendar!.date,
    used:0,games:0,log:[],status:"active" as const},...(g.roleTrials??[])].filter((t,i)=>t.year===g.year || i<100);
}

export function reviewTrials(g:Game,r:Result){
  const closed:RoleTrial[]=[];
  if(!g.roleTrials?.length || !r.date || (r.home!==g.user && r.away!==g.user))return closed;
  const us=r.home===g.user?0:1;
  const team=g.teams.find(t=>t.id===g.user)!;
  for(const a of g.roleTrials){
    if(a.status!=="active" || (a.checked && a.checked>=r.date) || a.made>r.date)continue;
    const player=team.players.find(p=>p.id===a.playerId);
    if(a.club!==g.user || a.year!==g.year || (!player && !team.farm?.some(p=>p.id===a.playerId))){
      a.status="void";continue;
    }
    const current=player??team.farm!.find(p=>p.id===a.playerId)!;
    if(current.injury || !r.deployment)continue;
    const units=r.deployment;
    const isStart=a.role==="start";
    const countFor=a.role==="power"?us:1-us;
    const seconds=a.role==="start"?0:Math.floor((units[a.role][a.playerId]??0)+1e-6);
    if(isStart?!units.starters[us]:units.advantage[countFor]<15-1e-6)continue;
    const played=isStart?units.starters[us]===a.playerId:seconds>=15;
    a.log.push({date:r.date,opponent:us?r.home:r.away,seconds,played});
    a.checked=r.date;
    a.games++;
    if(played)a.used++;
    if(a.games<3)continue;
    a.status=a.used>=2?"kept":"broken";
    const trust=a.status==="kept"?4:-8;
    current.relationship=Math.max(0,Math.min(100,(current.relationship??50)+trust));
    current.morale=Math.max(20,Math.min(100,current.morale+trust/2));
    syncMoraleBonus(current);
    closed.push(a);
  }
  return closed;
}

/** A series win can leave a club waiting for the other bracket.
 * Only void incomplete trials once there can be no more games. */
export function closeIncompleteTrials(g:Game){
  if(!g.roleTrials?.some(t=>t.status==="active"))return;
  const alive=g.phase==="regular" || (g.phase==="playoffs" &&
    g.bracket[g.playoffRound]?.some(s=>(s.a===g.user || s.b===g.user) && (!s.winner || s.winner===g.user)));
  for(const t of g.roleTrials){
    if(t.status==="active" && (!alive || t.year!==g.year || t.club!==g.user))t.status="void";
  }
}

/** A recent conversation should refer to what actually happened on the ice.
 * Leave ordinary dialogue alone when an older promise is no longer topical. */
export function trialMemory(g:Game,id:string){
  const trial=g.roleTrials?.find(t=>t.year===g.year && t.club===g.user && t.playerId===id && t.status!=="void");
  if(!trial?.checked || !g.calendar?.date || !trial.games ||
    Date.parse(g.calendar.date)-Date.parse(trial.checked)>14*86400000)return;
  const last=trial.log.at(-1);
  if(!last)return;
  const role=roleNames[trial.role];
  const sample=trial.role==="start"?{
    ru:`Вы обещали два старта. Я начинал в воротах в ${trial.used} из ${trial.games} матчей.`,
    en:`You promised me two starts. I started ${trial.used} of ${trial.games} games.`
  }:{
    ru:`${role.ru} против ${last.opponent} — ${last.seconds} сек. Мы договорились хотя бы о пятнадцати.`,
    en:`${role.en} against ${last.opponent}, ${last.seconds} seconds. We agreed on at least fifteen.`
  };
  const broken=trial.status==="broken" || (trial.games>=2 && trial.used===0);
  const met=trial.used>=2;
  const end=broken?{ru:"Как теперь верить в эту роль?",en:"How am I supposed to count on that role now?"}:
    met?{ru:"Спасибо, что сдержали слово. Что мне улучшить?",en:"You kept your word. What should I work on?"}:
    last.played?{ru:"Хочу закрепиться. Что ещё от меня нужно?",en:"I want to keep that job. What else do you need from me?"}:
    {ru:"Я всё ещё в ваших планах на следующую игру?",en:"Am I still in the plan for the next game?"};
  const intro=met && trial.role!=="start" ? {
    ru:`${role.ru} — я получил свои две смены.`,en:`${role.en}, I got both shifts.`
  }:sample;
  return {fit:broken?34:met?66:last.played?55:44,text:{
    ru:intro.ru+" "+end.ru,en:intro.en+" "+end.en
  }};
}