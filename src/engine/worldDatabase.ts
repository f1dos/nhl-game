import { syncPlayingStyle } from "./playingStyle";
import { entryIdentity, linkEntryIdentity } from "./prospectIndex";
import {nhlBlock, withNhlStatus, directNegotiationBlock, openingNhlRecord, openingNhlLoans} from "./nhlReserve";
import previousPoland from "../data/legacy-poland-2025.json";
import reviewData from "../data/roster-review-2026-27.json";
import aliases from "../data/registration-aliases-2026-27.json";
import expandedClubs from "../data/expanded-2026-27.json";
import {developmentAge,expanded,openMarket,northCareer} from "./expandedRules";
import {localPlayerName} from "./names";
import { ageOnDate, assignBirthday, careerDate, syncPlayerAges } from "./playerAge";
import {reportedExit} from "./releaseClauses";
import {localCover,foreignDemand,usdPerEuro,roundMoney} from "./europePay";
import {priceOpeningClub} from "./europePay";
import {czechOpening} from "./czechReference";
import {familyName} from "./familyName";
import {identify,rosterIdentity} from "./registration";
import {ensureSchools,intake} from "./academy";
import { domesticSystem, intakeOverall, domesticLevel } from "./domesticBalance";
import {europeSeason} from "./europe";
import {evaluateField, relativeStrength, seniorGames} from "./europeanStrength";
import { nationalName } from "./names";
import raw from "../data/world-2026-27.json";
import { autoLines, createPlayer, rankTeams } from "./database";
import { askingSalary, registerRoster } from "./contracts";
import { assignPotential, ensurePotentialModel, POTENTIAL_MODEL, stableHash } from "./potential";
import { calibrateLeague, clubOverall, europeanClubCeiling, setPlayerOverall } from "./ratings";
import { RNG } from "./random";
import { emptyRecord, type Game, type InternationalCandidate, type Team, type Player, type Position } from "./types";
import { ensureUserIceTime } from "./iceTime";
import { clubGames, isSecondDivision, leagueCalendar, leagues, ratingShift, matchNounRu, playingLeague, worldRatingModel, worldRatingsRevision, type LeagueId } from "./worldRules";
import type { Locale } from "../i18n/locales";

type PlayerRow = [name:string, pos:Position|"F", number?:number, age?:number, nation?:string,
  photo?:string, dob?:string, shoots?:string, height?:number, weight?:number, games?:number, points?:number];
type ClubRow = {shared?:string;snapshot?:string;estimatedCapacity?:boolean;id:string;league:LeagueId;city:string;name:string;division?:string;color:string;accent:string;
  arena:string;capacity:number;sample:[number,number,number];matchSources?:number[];source:string;teamPage?:string;logo:string;academyFrom?:number;terms?:Record<string,number>;players:PlayerRow[]};
export const worldClubs = [...raw,...expandedClubs] as unknown as ClubRow[];
// Preserve the index of every real player: it is part of the save, rights
// and transfer IDs. Only the old synthetic suffix may be replaced. The
// register and the level of precision are in docs/roster-review-2026-27.csv.
type Review = [index:number, row:PlayerRow, birthYear:number, evidence:string];
const reviews=reviewData as unknown as Record<string,Review[]>;
const reportedYears=new Map<string,number>();
const corrections=aliases.corrections as unknown as Record<string,Record<number,[string,string]>>;
const expandedIds=new Set(expandedClubs.map(c=>c.id));
for(const club of worldClubs){
  const code=club.league;
  if(club.academyFrom!==undefined){
    club.players=club.players.slice(0,club.academyFrom);
    delete club.academyFrom;
  }
  if(expandedIds.has(club.id)){
    if(!club.capacity){club.estimatedCapacity=true;club.capacity=leagues[code].level>=56?4100:1800}
    club.players=club.players.filter(row=>!row[3]||row[3]>=15);
  }
  for(const [index,patch,year] of reviews[club.id]??[]){
    const row=club.players[index];
    if(row){
      const correction=corrections[club.id]?.[index];
      if(correction && row[0]===correction[0] && patch[0]===correction[1])row[0]=correction[1];
      if(row[0]!==patch[0])throw Error("Stale identity "+club.id+" / "+index);
      if(patch[1])row[1]=patch[1];
      if(patch[3])row[3]=patch[3];
      if(patch[4])row[4]=patch[4];
      if(patch[6])row[6]=patch[6];
    }else{
      if(index!==club.players.length||!patch[1])throw Error("Missing registration "+club.id+" / "+index);
      club.players.push(patch);
    }
    if(year)reportedYears.set(club.id+"-"+index,year);
  }
  // Not in the original Jönköping roster snapshot. Append to keep persisted IDs.
  if(club.id==="HV7"&&club.league==="SHL"&&!club.players.some(p=>p[0]==="Malte Gustafsson")){
    if(club.players.length!==27)throw Error("Check HV71 loan registration");
    club.players.push(["Malte Gustafsson","D",78,18,"SWE","","2008-06-11","L",194,92]);
  }
  if(club.league==="KHL"){
    const sprong=club.id==="AVT"&&club.players[23];
    if(sprong&&sprong[0]==="Дэниэл Спронг"){
      sprong[4]="NED";sprong[6]="1997-03-17";sprong[7]="R";sprong[8]=183;sprong[9]=88;
    }
    const haukeland=club.id==="TRA"&&club.players[1];
    if(haukeland&&haukeland[0]==="Хенрик Хаукеланн"){
      haukeland[4]="NOR";haukeland[6]="1994-12-06";
    }
    const add=(slot:number,p:PlayerRow)=>{
      if(club.players.some(row=>row[0]===p[0]))return;
      if(club.players.length!==slot)throw Error("Check KHL registration "+club.id);
      club.players.push(p);
    };
    if(club.id==="MMG")add(24,["Нэйтан Тодд","C",27,30,"CAN","","1995-12-02","R",185,86,41,37]);
    if(club.id==="SYU")add(29,["Александр Жаровский","RW",97,19,"RUS","","2007-02-22","L",187,80,39,29]);
  }
}

// A player can appear for two clubs on federation game sheets. Keep the
// primary registration (most Andersen Liga appearances, latest Polish club,
// Passau's #12) and leave a hole in the persisted ID sequence. Never
// renumber the players below a removed registration in an existing save.
// Includes spelling variants in lineup sheets. The roster index and
// original spelling must both match before an entry is excluded.
const secondaryRegistrations: Record<string, Record<number,string>> = aliases.duplicates;
const slots=new Map<string,number[]>();
function slot(club:ClubRow,index:number){return slots.get(club.id)?.[index]??index}
function offset(club:ClubRow,registration:number){return slots.get(club.id)?.indexOf(registration)??registration}
for(const club of worldClubs){
  const skip=secondaryRegistrations[club.id];
  if(!skip)continue;
  const kept:number[]=[];
  club.players=club.players.filter(([name],index)=>{
    if(!skip[index]){kept.push(index);return true;}
    if(name!==skip[index])throw Error("Stale secondary registration "+club.id+" / "+index);
    return false;
  });
  slots.set(club.id,kept);
}

// A feed/registration match also supplies a DOB when a federation publishes
// only an age or a birth year. Don't infer a day from the name alone.
function registeredDOB(c:ClubRow,index:number){
  const [name,,,,,,date]=c.players[index];
  if(date||index>=(c.academyFrom??Infinity))return date;
  const id="world-"+c.league+"-"+c.id+"-"+slot(c,index);
  const day=clubBirthday(id,name)??openingNhlRecord({id,name,identitySource:"league-roster"})?.born;
  if(!day||!/^\d{4}-\d{2}-\d{2}$/.test(day))return;
  const year=reportedYears.get(c.id+"-"+slot(c,index))??rosterIdentity(id,name)?.year;
  if(!year||year===Number(day.slice(0,4)))return day;
}
function applyRegisteredAge(p:Player,club:ClubRow,index:number,year:number){
  const row=club.players[index];
  const added=!p.birthDate&&registeredDOB(club,index);
  if(added)p.birthDate=added;
  if(p.birthDate){
    if(added||p.estimatedAge)p.age=ageOnDate(p,year+"-09-15");
    delete p.estimatedAge;
    // A verified day supersedes a previously estimated registration year.
    if(p.birthYear)p.birthYear=Number(p.birthDate.slice(0,4));
    return;
  }
  const born=reportedYears.get(club.id+"-"+slot(club,index));
  if(born){
    p.birthYear=born;
    p.age=year-born;
    p.estimatedAge=true;
  }else if(p.estimatedAge&&row[3]){
    p.age=year-2026+row[3];
    delete p.estimatedAge;
  }
}

// Removed clubs are only resolvable by old careers, never in the new-career picker.
const archived=previousPoland as unknown as ClubRow[];
const byClub=new Map([...worldClubs,...archived].map(c=>[c.id,c]));
export const worldClub = (id:string) => byClub.get(id);
export { playingLeague };
import {publishedDeal,clubPlacement,clubBirthday} from "../data/club-deals";
import { importedKeeper } from "./europeEvidence";
function scoutClub(c:ClubRow, field:ReturnType<typeof evaluateField>) {
  const positions={C:0,LW:0,RW:0};
  for(const [,pos] of c.players) if(pos in positions) positions[pos as keyof typeof positions]++;
  const knownAges=c.players.map(([name,,,age],index)=>{
    const date=registeredDOB(c,index);
    if(date)return ageOnDate({birthDate:date,age:age||0},"2026-09-15");
    const born=reportedYears.get(c.id+"-"+slot(c,index))??
      rosterIdentity("world-"+c.league+"-"+c.id+"-"+slot(c,index),name)?.year;
    return born?2026-born:age;
  });
  // Unpublished ages follow the central half of the same team's registered
  // ages, so a development side doesn't get a roster full of 30-year-olds.
  const peers=knownAges.filter((n):n is number=>!!n).sort((a,b)=>a-b);
  const roster=c.players.map(([name,role],index)=>{
    // Never use an NHL player key for another league's athlete.
    const id=`world-${c.league}-${c.id}-${slot(c,index)}`;
    const r=new RNG(stableHash(id+name));
    let pos:Position;
    if(role==="F"){
      pos=(["C","LW","RW"] as const).slice().sort((a,b)=>positions[a]-positions[b])[0];
      positions[pos]++;
    }else pos=role;
    // Resolve registration data before scouting and pricing contracts. A
    // year-only record must not get a second, random age in either model.
    const knownAge=knownAges[index];
    const years=knownAge||(peers.length>=6
      ? peers[r.int(Math.floor(peers.length*.25),Math.floor(peers.length*.75))]
      : r.int(expanded(c.league)?17:20,developmentAge(c.league)??33));
    const variation=r.int(-4,4)+r.int(-3,3);
    const domestic=!northCareer(c.league)&&(c.academyFrom===undefined||index<c.academyFrom);
    const abroad=domestic&&pos==="G"?importedKeeper(id,name,k=>leagues[k as LeagueId]?.level):undefined;
    // The local workload and the previous league's save rate are different
    // signals. A season in DEL2 does not count as a season of DEL starts.
    const estimate=field.player(c,{index,pos,years:knownAge||26},domestic?0:variation)+(abroad??0)*(c.players[index][11]?0.24:1);
    return {id,index,years,pos,seed:r.seed,ovr:estimate,residual:0,registration:undefined as {id:string;name:string}|undefined};
  });
  const ranked=roster.slice().sort((a,b)=>b.ovr-a.ovr);
  const core=[...ranked.filter(p=>p.pos==="G").slice(0,2),
    ...ranked.filter(p=>p.pos==="D").slice(0,6),
    ...ranked.filter(p=>p.pos!=="G"&&p.pos!=="D").slice(0,12)];
  const bench=ranked.filter(p=>!core.includes(p));
  const players=core.concat(bench.splice(0,4));

  return {club:c,roster,players,bench};
}

const opening=new Map<string,ReturnType<typeof scoutClub>>();
function prepareLeague(id:LeagueId){
  const maxLevel=europeanClubCeiling()-8;
  // Run the previous allocation first. Recentring after a cap would also
  // change unaffected teammates and redistribute points to other clubs.
  const level=Math.min(maxLevel,leagues[id].level-ratingShift(id));
  const clubs=worldClubs.filter(c=>c.league===id);
  const field=evaluateField(clubs,northCareer(id)?undefined:(key,i)=>{
    const c=byClub.get(key)!;
    return c.academyFrom!==undefined&&i>=c.academyFrom?undefined:"world-"+id+"-"+key+"-"+slot(c,i);
  });
  const squads=clubs.map(c=>scoutClub(c,field));
  const sum=(ps:{ovr:number}[])=>ps.reduce((n,p)=>n+p.ovr,0);
  const starters=squads.flatMap(t=>t.players);
  const target=level*starters.length;
  const games=clubs.reduce((sum,c)=>sum+c.sample[0],0)/clubs.length;
  const relative=relativeStrength(squads.map(s=>field.team(s.club,s.players)),maxLevel-level,games);
  // Rounding the mean of each roster can move the club average. Give the
  // extra point to the largest remainders without a second club OVR bonus.
  const sides=squads.map((s,i)=>{
    const n=s.players.length;
    const ideal=n*(level+relative[i]);
    const floor=Math.floor(ideal/n);
    return {s,n,ideal,floor,remainder:ideal/n-floor,total:0,lo:0,hi:0};
  }).sort((a,b)=>b.remainder-a.remainder);
  const up=level*sides.length-sides.reduce((n,s)=>n+s.floor,0);
  for(const [i,t] of sides.entries()){
    const mean=t.floor+(i<up?1:0);
    t.lo=Math.ceil((mean-.5)*t.n);
    t.hi=Math.ceil((mean+.5)*t.n)-1;
    t.total=Math.max(t.lo,Math.min(t.hi,Math.round(t.ideal)));
  }
  let remaining=target-sides.reduce((n,t)=>n+t.total,0);
  while(remaining){
    const step=Math.sign(remaining);
    const next=sides.filter(t=>step>0?t.total<t.hi:t.total>t.lo)
      .sort((a,b)=>step*((a.total-a.ideal)-(b.total-b.ideal)))[0];
    if(!next)break;
    next.total+=step;
    remaining-=step;
  }
  for(const {s,total,n} of sides){
    // Set Czech grades directly in the roster. Every other club receives a
    // share of its league total. Apply the same adjustment to the reserves.
    const budget=id==="ELH" ? n*Math.min(maxLevel,czechOpening[s.club.id]-8) : total;
    const change=(budget-sum(s.players))/n;
    const order=s.players.map(p=>{
      const ideal=p.ovr+change;
      p.ovr=Math.floor(ideal);
      return {p,remainder:ideal-p.ovr};
    }).sort((a,b)=>b.remainder-a.remainder);
    const roundUp=budget-sum(s.players);
    for(const [i,{p,remainder}] of order.entries()){
      if(i<roundUp)p.ovr++;
      p.residual=remainder-Number(i<roundUp);
    }
    for(const p of s.bench)p.ovr=Math.round(p.ovr+change);
    const shift=ratingShift(id,s.club.id,Math.round(budget/n)+8);
    for(const p of s.roster)p.ovr+=shift;
    targetTotals.set(s.club.id,sum(s.players));
    opening.set(s.club.id,s);
  }
}

const targetTotals=new Map<string,number>();
const rosterName=(name:string)=>name.toLowerCase().normalize("NFD").replace(/\p{M}/gu,"").replace(/[^\p{L}\p{N}]/gu,"");
type RecordSlot={club:ClubRow;index:number};
const ready=new Set<LeagueId>();
let paired:Map<string,RecordSlot[]>|undefined;
function registrationIndex(){
  const groups=new Map<string,RecordSlot[]>();
  for(const club of worldClubs){
    if(northCareer(club.league))continue;
    club.players.forEach(([name,pos],index)=>{
      if(index>=(club.academyFrom??Infinity))return;
      const dob=registeredDOB(club,index)||entryIdentity({id:"world-"+club.league+"-"+club.id+"-"+slot(club,index),name})?.birth;
      if(!dob||!/^\d{4}-\d{2}-\d{2}$/.test(dob))return;
      const key=rosterName(name)+":"+dob+":"+(pos==="G"||pos==="D"?pos:"F");
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key)!.push({club,index});
    });
  }
  const pairs=new Map<string,RecordSlot[]>();
  for(const group of groups.values()){
    if(group.length<2||new Set(group.map(p=>p.club.league)).size!==group.length)continue;
    for(const r of group)pairs.set(r.club.id+":"+r.index,group);
  }
  return pairs;
}
// Pool registrations before creating players or pricing contracts. The
// highest-workload senior sample carries the most weight. Complete the whole
// group at once so the order in which the user opens leagues cannot matter.
function reconcileRegistrations(league:LeagueId){
  if(ready.has(league)||northCareer(league))return;
  paired??=registrationIndex();
  for(const c of worldClubs){
    if(c.league!==league)continue;
    const s=opening.get(c.id)!;
    for(const p of s.roster){
      if(p.registration)continue;
      const group=paired.get(c.id+":"+p.index);
      if(!group)continue;
      const grades=group.map(({club,index})=>{
        if(!opening.has(club.id))prepareLeague(club.league);
        const peer=opening.get(club.id)!.roster[index];
        const row=club.players[index];
        const weight=3+Math.min(60,seniorGames(club.id,row));
        return {peer,weight,name:row[0]};
      }).sort((a,b)=>b.weight-a.weight||a.peer.id.localeCompare(b.peer.id,"en"));
      const best=grades[0];
      const score=Math.round(grades.reduce((a,g)=>a+g.peer.ovr*g.weight,0)/grades.reduce((a,g)=>a+g.weight,0));
      for(const {peer} of grades){
        peer.registration={id:best.peer.id,name:best.name};
        peer.ovr=score;
      }
    }
    // Choose the actual replacement before the final grade allocation.
    // The club preview, career and transfer listing must use the same squad.
    if(league==="SHL"){
      const onLoan=(p:typeof s.players[number])=>{
        const row=clubPlacement({id:p.id,name:c.players[p.index][0]},2026);
        return row?.parent===c.id&&!row.reported;
      };
      const line=(p:typeof s.players[number])=>p.pos==="D"||p.pos==="G"?p.pos:"F";
      for(const absent of s.players.filter(onLoan)){
        const replacement=s.bench.filter(p=>line(p)===line(absent)&&!onLoan(p))
          .sort((a,b)=>b.ovr-a.ovr)[0];
        if(!replacement)continue;
        s.bench[s.bench.indexOf(replacement)]=absent;
        s.players[s.players.indexOf(absent)]=replacement;
      }
    }
    // Keep the calibrated team total. Only players with an independent
    // registration take part in the largest-remainder correction.
    let delta=targetTotals.get(c.id)!-s.players.reduce((n,p)=>n+p.ovr,0);
    if(delta){
      const step=Math.sign(delta);
      const others=s.players.filter(p=>!p.registration).sort((a,b)=>step*(b.residual-a.residual));
      while(delta){
        const before=delta;
        for(const p of others){
          if(!delta)break;
          if(p.ovr+step<30||p.ovr+step>99)continue;
          p.ovr+=step;delta-=step;
        }
        if(before===delta)break;
      }
    }
  }
  ready.add(league);
}
function openingSquad(c:ClubRow) {
  if(!opening.has(c.id)){
    if(archived.includes(c))opening.set(c.id,scoutClub(c,evaluateField(archived)));
    else prepareLeague(c.league);
  }
  if(!archived.includes(c))reconcileRegistrations(c.league);
  return opening.get(c.id)!;
}
// Restore new roster evidence in existing careers by original identity, even after
// a loan or trade. Never match a player by number or overwrite custom portraits.
export function refreshRosterIdentity(p:Player,year:number) {
  linkEntryIdentity(p,year);
  if(p.identitySource==="generated")return;
  const key=/^(?:draft-\d{4}-)?world-([A-Z0-9]+)-([A-Z0-9]+)-(\d+)$/.exec(p.id);
  if(!key)return;
  const club=worldClub(key[2]);
  if(!club||club.league!==key[1])return;
  const index=offset(club,Number(key[3])),row=club.players[index];
  if(!row||index>=(club.academyFrom??Infinity))return;
  const correction=corrections[club.id]?.[Number(key[3])];
  if(correction && p.name===correction[0] && row[0]===correction[1])p.name=row[0];
  if(row[0]!==p.name)return;
  if(!p.headshot&&row[5])p.headshot=row[5];
  if(p.estimatedNation&&row[4]){
    p.nation=row[4];delete p.estimatedNation;
  }
  identify(p,year);
  applyRegisteredAge(p,club,index,year);
}
export function openingPlayerOverall(id:string) {
  const [,league,club,index]=id.split("-");
  const row=worldClub(club);
  if(!row || row.league!==league)return;
  const player=openingSquad(row).roster[offset(row,Number(index))];
  return player?.id===id?player.ovr:undefined;
}
// Fast, read-only path for fixtures outside the active league.
export function openingClubOverall(id:string) {
  const c=worldClub(id)!;
  const {players}=openingSquad(c);
  return clubOverall(players.reduce((n,p)=>n+p.ovr,0)/players.length,c.league);
}
function makeClub(c:ClubRow):Team {
  const league=leagues[c.league];
  const start=openingSquad(c);
  const used=new Set<number>();
  const roster=start.roster.map(({index,id,pos,years,ovr:target,seed,registration})=>{
    const [name,,no,age,nation,img,birthDate,hand,h,w]=c.players[index];
    const r=new RNG(seed);
    const p=createPlayer(r,id,pos,target);
    p.name=name;p.age=years;p.estimatedAge=!age;
    p.nation=nation||league.nation;p.estimatedNation=!nation;
    p.league=playingLeague(c.league);
    p.identitySource=c.academyFrom!==undefined&&index>=c.academyFrom?"generated":"league-roster";
    p.birthDate=birthDate||undefined;
    p.shoots=hand==="R"||hand==="L"?hand:undefined;
    p.heightCm=h||undefined;p.weightKg=w||undefined;
    if(img)p.headshot=img;
    identify(p,2026);
    applyRegisteredAge(p,c,index,2026);
    linkEntryIdentity(p,2026);
    let number=no||p.number;
    while(used.has(number)||number>99)number=number%99+1;
    p.number=number;used.add(number);
    setPlayerOverall(p,target);syncPlayingStyle(p);assignPotential(p,{registration});
    p.trainingStartOverall=p.seasonOpeningOverall=p.ovr;
    const expires=publishedDeal(p)?.through??c.terms?.[slot(c,index)];
    const limit=developmentAge(c.league);
    p.years=limit?Math.min(Math.max(1,limit-p.age+1),r.int(1,3)):expires?expires-2026:r.int(1,p.age>34?2:4);
    const assignment=openingNhlRecord(p);
    if(assignment?.loanThrough)p.years=assignment.loanThrough-2026;
    else if(assignment?.kind==="contract"&&assignment.until&&northCareer(c.league)){
      const left=Math.max(1,Number(assignment.until.slice(0,4))-2026);
      p.years=limit?Math.min(left,Math.max(1,limit-p.age+1)):left;
    }
    if(clubPlacement(p,2026)?.host===c.id)p.years=1;
    p.contractExpiryYear=2026+p.years;

    p.contractStatus="UFA";
    p.contractType="international";
    return p;
  });

  const players=start.players.map(p=>roster[p.index]).sort((a,b)=>b.ovr-a.ovr);
  const bench=start.bench.map(p=>roster[p.index]);
  const club:Team={
    id:c.id,competition:c.league,city:c.city,name:c.name,...(c.league==="KHL"?{khlYear:2026}:{}),
    conference:c.league==="NED2"?c.division!:c.league==="KHL"?(["Bobrov","Tarasov"].includes(c.division!)?"West":"East"):league.en,
    division:c.division||league.en, color:c.color,accent:c.accent,logoUrl:c.logo || undefined,
    arenaCapacity:c.capacity,ahlAffiliate:c.name+" II",players,farm:bench,prospects:[],lines:[],defense:[],goalie:"",
    tactics:{forecheck:"1-2-2",pace:50,physical:50,shooting:50},record:emptyRecord(),
  };
  if(expanded(c.league))club.conference=c.division?.startsWith("East")?"East":c.division?.startsWith("West")?"West":
    c.league==="AHL"?["Atlantic","North"].includes(club.division)?"East":"West":club.division;
  if(c.league==="POL2"&&c.id==="OPO")club.postseasonBarred=true;
  priceOpeningClub(club,league.level);
  registerRoster(club,league.cap);autoLines(club);
  club.tactics=domesticSystem(club);
  return club;
}
export function leagueTeams(id:LeagueId,activeSeason?:number){
  const teams=worldClubs.filter(c=>c.league===id).map(makeClub).sort((a,b)=>a.city.localeCompare(b.city,"en")||a.id.localeCompare(b.id,"en"));
  if(activeSeason===2026)removeOutgoing(id,teams);
  calibrateLeague(teams);
  rankTeams({teams});
  return teams;
}

export function directoryClubs(g:Game,id:LeagueId){
  const pair=g.pyramid;
  if(!pair||!pair.other.some(t=>t.competition===id)&&g.competition!==id)return worldClubs.filter(c=>c.league===id);
  return (g.competition===id?g.teams:pair.other.filter(t=>t.competition===id)).map(t=>({...worldClub(t.id)!,league:id}));
}
export function knownPlayers(g:Game){
  const pool=[...g.teams.flatMap(t=>[...t.players,...(t.farm??[]),...(t.prospects??[])]),
    ...(g.juniorPlayers??[]),...(g.freeAgents??[]),...(g.retired??[]).map(r=>r.player),...(g.draft?.prospects??[]).map(d=>d.player)];
  const key=(name:string)=>name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[. ’'-]/g,"");
  for(const entry of g.internationalMarket??[])if(entry.departedTo)pool.push(entry.player);
  const names=new Set(pool.map(p=>key(p.name)));
  const registrations=new Set(pool.map(p=>key(p.name)+":"+(p.birthDate??"")));
  const ids=new Set(pool.map(p=>p.id));
  // Two registrations may use different accents, spellings or omit a DOB.
  // Once linked, only one of them may be active in the simulated pyramid.
  for(const p of pool){
    const posting=clubPlacement(p,2026);
    if(posting?.reported&&posting.parent){ids.add(posting.parentId);ids.add(posting.hostId);}
  }
  const registered=new Set(pool.map(p=>entryIdentity(p)?.key).filter(Boolean));
  return (p:Player)=>ids.has(p.id)||registered.has(entryIdentity(p)?.key)||
    names.has(key(p.name))&&(!p.birthDate||registrations.has(key(p.name)+":")||registrations.has(key(p.name)+":"+p.birthDate));
}

// Build an opponent only for an actual European match. A signing by
// the active league must not also dress for his former club.
export function visitingClub(g:Game,id:string){
  const t=makeClub(worldClub(id)!);
  const known=knownPlayers(g);
  const unavailable=(p:Player)=>known(p)||(openingNhlRecord(p)?.loanThrough??Infinity)<=g.year;
  const reserve=(t.farm??[]).filter(p=>!unavailable(p));
  const kept:Player[]=[];
  const rng=new RNG(stableHash(id+"-"+g.year));
  for(const player of t.players){
    if(!unavailable(player)){kept.push(player);continue}
    const sub=reserve.findIndex(p=>p.pos===player.pos);
    if(sub>=0)kept.push(...reserve.splice(sub,1));
    else{
      const cover=createPlayer(rng,id+"-cup-"+player.number,player.pos,Math.max(46,player.ovr-6));
      localCover(cover,t.competition!,leagues[t.competition!].level);
      cover.number=player.number;
      kept.push(cover);
    }
  }
  t.players=kept;t.farm=reserve;
  autoLines(t);
  return t;
}

// Outside the live pyramid each roster slot has its own succession timeline.
// Opening rosters stay intact. Retired / overage players are succeeded by
// local graduates whose identity, birthday and ability survive reloads.
function successor(g:Game,c:ClubRow,p:Player) {
  const ageLimit = developmentAge(c.league) ?? 38;
  const first = 2026 + Math.max(1, ageLimit - p.age + 1);
  if (g.year < first) return p;
  const lg = leagues[c.league];
  const entryAge = ageLimit < 22 ? 17 : ageLimit < 30 ? 18 : 20;
  const span = ageLimit - entryAge + 1;
  const intake = first + Math.floor((g.year - first) / span) * span;
  const id = "foreign-" + c.id + "-" + intake + "-" + p.id;
  const seed = id + "-" + (g.marketSeed ?? g.openingRatingsSeed ?? 17);
  const r = new RNG(stableHash(seed));
  const recruit = createPlayer(r,id,p.pos,lg.level);
  recruit.identitySource = "generated";
  recruit.league = playingLeague(c.league);
  recruit.nation = lg.nation;
  recruit.name = localPlayerName(c.league,lg.nation,seed);
  recruit.age = entryAge;
  recruit.number = p.number;
  assignBirthday(recruit,intake + "-09-15");
  recruit.age = ageOnDate(recruit,careerDate(g),entryAge + g.year - intake);
  const peak = lg.level + r.int(-6,6) + (r.next()<.04 ? 5 : 0);
  const curve = Math.max(0, Math.min(25,ageLimit-1)-recruit.age) + Math.max(0,recruit.age-32);
  setPlayerOverall(recruit,Math.max(32,peak-curve));
  recruit.trainingStartOverall = recruit.seasonOpeningOverall = recruit.ovr;
  assignPotential(recruit);
  recruit.potential = Math.max(recruit.ovr,Math.min(peak,recruit.potential));
  localCover(recruit,c.league,lg.level);
  return recruit;
}

function available(g:Game,c:ClubRow,known:ReturnType<typeof knownPlayers>){
  const partner=g.pyramid?.other.find(t=>t.id===c.id);
  const team=partner??makeClub(c);
  const today=careerDate(g);
  const roster = [...team.players,...(team.farm??[])];
  return (partner || g.year <= 2026 ? roster : roster.map(p=>successor(g,c,p))).filter(p=>{
    const posting=clubPlacement(p,2026);
    if(posting&&((g.year===2026&&posting.parent===c.id)||(g.year>2026&&posting.host===c.id&&!partner)))return false;
    const age=ageOnDate(p,today,p.age+(partner?0:g.year-2026));
    if((openingNhlRecord(p)?.loanThrough??Infinity)<=g.year)return false;
    if(!g.competition&&age<=20&&(!p.birthDate||p.birthDate>"2008-09-15"))return false;
    const activeVeteran=p.identitySource==="league-roster"&&(publishedDeal(p)?.through??0)>g.year;
    return !p.loan&&!p.extension&&!known(p)&&age>=(developmentAge(g.competition)?16:18)&&age<=(developmentAge(g.competition)??(activeVeteran?Infinity:38));
  });
}
function candidate(g:Game,c:ClubRow,player:Player,term:number,free:boolean):InternationalCandidate{
  const linked=g.pyramid?.other.some(t=>t.id===c.id);
  if(linked)player=structuredClone(player);
  player.age=ageOnDate(player,careerDate(g),player.age+(linked?0:g.year-2026));
  player.currentClub=c.name;
  const option=reportedExit(player,g.year);
  // A real option or a live second-division contract must never be randomly
  // converted to free-agency by the short list generator.
  const published=publishedDeal(player)?.through??c.terms?.[Number(player.id.split("-")[3])];
  const held=!!clubPlacement(player,g.year)||(openingNhlRecord(player)?.loanThrough??0)>g.year;
  if(option || player.releaseClause || linked || held || published&&published>g.year)free=false;
  player.years=option ? option.until-g.year : free ? 0 :
    !linked&&published ? Math.max(1,published-g.year) : Math.max(1,player.years);
  player.contractExpiryYear=g.year+player.years;
  const releaseRate=northCareer(c.league)===(!g.competition||northCareer(g.competition))?1:northCareer(c.league)?1/usdPerEuro:usdPerEuro;
  const demand=foreignDemand(g,player,askingSalary(player,g),player.salary*releaseRate,free);
  if(free){player.salary=0;delete player.releaseClause;}
  player.contractRemainingValue=player.salary*player.years;
  const level=g.competition?domesticLevel(g.teams[0]):74;
  return {player,league:playingLeague(c.league),club:c.name,contractUntil:g.year+player.years,
    transferStatus:free?"free":"release-required",desiredSalary:demand,releaseRate,desiredYears:term,
    desiredRole:g.competition ? player.ovr>=level+3?"top-six":player.ovr>=level-2?"rotation":"depth" :
      player.ovr>78?"top-six":term===3?"depth":"rotation",
    adaptationRisk:20+stableHash(player.id)%55,agentLeverage:30+stableHash(player.name)%60,
    competingOffers:stableHash(player.id)%5,scouted:15};
}

export function foreignWindow(g:Game):InternationalCandidate[]{
  const known=knownPlayers(g);
  const result:InternationalCandidate[]=[];
  for(const other of Object.keys(leagues) as LeagueId[]){
    if(!openMarket(other,g.competition)||(!g.competition&&northCareer(other))||
       (other==="HUN"&&g.competition!=="HUN2"||other==="ROU")||developmentAge(g.competition))continue;
    const teams=directoryClubs(g,other);
    if(!teams.length)continue;
    const start=stableHash(other+g.seed+g.year)%teams.length;
    for(let i=0;i<3;i++){
      const c=teams[(start+i)%teams.length];
      const opts=available(g,c,known).filter(p=>!clubPlacement(p,g.year)&&!nhlBlock(g,p)&&!result.some(r=>r.player.name===p.name));
      if(!opts.length)continue;
      result.push(candidate(g,c,opts[stableHash(c.id+g.year+g.seed)%opts.length],1+i,i===0));
    }
  }
  return result;
}

export function foreignClubList(g:Game,id:string,known=knownPlayers(g)):InternationalCandidate[]{
  const base=worldClub(id);
  const tier=g.pyramid?.other.find(t=>t.id===id)?.competition;
  if(!base||!openMarket(tier??base.league,g.competition)||g.teams.some(t=>t.id===id)||g.pyramid?.outside.includes(id))return [];
  const c=tier?{...base,league:tier}:base;
  const listed=g.internationalMarket??[];
  return available(g,c,known).flatMap(p=>{
    const same=listed.find(x=>x.player.id===p.id);
    if(same)return [withNhlStatus(g,same)];
    if(listed.some(x=>x.player.name.toLowerCase()===p.name.toLowerCase()))return [];
    return [withNhlStatus(g,candidate(g,c,p,1+stableHash(p.id)%3,false))];
  }).sort((a,b)=>b.player.ovr-a.player.ovr);
}
export function approachForeignClub(g:Game,id:string,pid:string){
  const entry=g.internationalMarket?.find(c=>c.departedTo===id&&c.player.id===pid)??foreignClubList(g,id).find(x=>x.player.id===pid);
  if(!entry)throw Error(g.language==="ru"?"Игрок недоступен":"Player unavailable");
  const reason=directNegotiationBlock(g,entry);if(reason)throw Error(reason);
  if(!(g.internationalMarket??=[]).some(x=>x.player.id===pid))g.internationalMarket.unshift(entry);
}

function removeOutgoing(id:LeagueId,teams:Team[]){
  // Exclusive loans confirmed by the clubs displace the parent registration.
  // For a dual licence without published dates, the active division takes
  // priority. knownPlayers excludes the second licence, both block dealings.
  if(id==="SHL")for(const team of teams){
    const away=(p:Player)=>{
      const placement=clubPlacement(p,2026);
      return placement?.parent===team.id&&!placement.reported;
    };
    team.farm=team.farm?.filter(p=>!away(p));
    for(const p of team.players.filter(away)){
      const match=(q:Player)=>q.pos==="D"||q.pos==="G"?q.pos:"F";
      const cover=team.farm?.filter(q=>match(q)===match(p)).sort((a,b)=>b.ovr-a.ovr)[0];
      team.players=team.players.filter(q=>q!==p);
      if(cover){
        team.farm=team.farm!.filter(q=>q!==cover);
        team.players.push(cover);
      }
      autoLines(team);
    }
  }
}
export function startWorldCareer(id:LeagueId,user:string,seed:number,language:Locale):Game {
  const teams=leagueTeams(id,2026);
  const lg=leagues[id];
  const games=clubGames(id,teams.find(t=>t.id===user)!);
  const game:Game={
    competition:id,version:1,worldPayRevision:1,worldRatingsRevision,id:`career-${id}-${Date.now()}`,user,language,seed,marketSeed:seed,year:2026,
    teams,round:0,phase:"regular",schedule:leagueCalendar(id,teams,2026),bracket:[],playoffRound:0,
    draftAssets:[],history:[],rules:{cap:lg.cap},juniorPlayers:[],
    dataSource:{kind:"official-identities-modeled-ratings",season:"2026/27",source:worldClub(user)!.source,
      fetchedAt:isSecondDivision(id)?"2026-12-25":id==="NED"?"2026-12-23":id==="METAL"?"2026-12-22":"2026-12-21",ratingModel:worldRatingModel},
    internationalMarket:[],internationalOffers:[],internationalScouting:12,
    news:id==="HUN2"?[language==="ru"?"Andersen Liga · 12 матчей в конференции и 5 или 7 во втором этапе.":"Andersen Liga · 12 games in your conference, then 5 or 7 in the second phase."]:[language==="ru"?
      `${lg.name} · ${teams.length} клубов, ${games} ${matchNounRu(games)}. Составы сезона 2026/27. Рейтинги, бюджеты и контракты рассчитаны игрой.`:
      `${lg.en} · ${teams.length} clubs, ${games} games. 2026/27 rosters with simulated ratings, budgets and contracts.`],
  };
  // A small fictional pool keeps the contract screen usable on day one,
  // without declaring any real contracted player a free agent.
  const rng=new RNG(seed^0x235ed);
  const names=new Set<string>();
  game.freeAgents=Array.from({length:teams.length+6},(_,i)=>{
    const p=createPlayer(rng,"trial-"+id+"-"+i,(["G","D","C","RW","D","LW"] as const)[i%6],lg.level-5);
    setPlayerOverall(p,intakeOverall(lg.level,((stableHash(p.id+"-"+seed)%2001)-1000)/1000,false));
    p.seasonOpeningOverall=p.trainingStartOverall=p.ovr;
    p.nation=i%3?lg.nation:p.nation;
    p.name=localPlayerName(id,p.nation,p.id+"-"+seed,names);
    const limit=developmentAge(id);
    if(limit)p.age=limit-rng.int(0,3);
    p.league=playingLeague(id);p.identitySource="generated";
    p.salary=0;p.years=0;p.contractRemainingValue=0;
    assignPotential(p);
    return p;
  });
  ensureSchools(game);
  europeSeason(game);
  game.internationalMarket=foreignWindow(game);
  // makeClub already resolved the shared scouting sample. A migration here
  // would replace it with each registration's individual, smaller sample.
  game.potentialModel=POTENTIAL_MODEL;
  ensurePotentialModel(game);
  ensureUserIceTime(game);
  syncPlayerAges(game);
  return game;
}
// A fresh class is drawn from actual club identities first. Once the opening
// database ages out the U18 cohorts keep supplying the Entry Draft.
export function europeanClass(year:number,g?:Game){
 const known=g?knownPlayers(g):()=>false;
 const next=(date:string)=>date>(year-19)+"-09-15"&&date<=(year-18)+"-09-15";
 const real:{player:Player;club:string;league:string}[]=[];
 const junior=[];
 for(const c of worldClubs){
   if(c.shared||northCareer(c.league))continue;
   for(const [index,row] of c.players.entries()){
     const [name,,,,nation,img,date,hand,h,w]=row;
     const bio=rosterIdentity("world-"+c.league+"-"+c.id+"-"+slot(c,index),name);
     const born=date?Number(date.slice(0,4)):reportedYears.get(c.id+"-"+slot(c,index))??bio?.year??(row[3]?2026-row[3]:undefined);
     if((date?!next(date):born!==year-18)||(c.academyFrom!==undefined&&index>=c.academyFrom))continue;
     const item=openingSquad(c).roster.find(x=>x.index===index);
     if(!item)continue;
     const player=createPlayer(new RNG(item.seed),item.id,item.pos,item.ovr);
     Object.assign(player,{name,nation:nation||bio?.nation||leagues[c.league].nation,secondNation:bio?.secondNation,headshot:img||undefined,birthDate:date||undefined,birthYear:born,estimatedAge:!date,identitySource:"league-roster",heightCm:h||undefined,weightKg:w||undefined});
     if(hand==="L"||hand==="R")player.shoots=hand;
     if(known(player)||entryIdentity(player)||openingNhlRecord(player))continue;
     setPlayerOverall(player,clampDraft(item.ovr+year-2027));
     syncPlayingStyle(player);
     real.push({player,club:c.name,league:playingLeague(c.league)});
   }
   for(const age of [17,18])for(const p of intake({id:c.id,competition:c.league},year-1,age,g?.marketSeed??0)){
      if(next(p.birthDate))junior.push({p,c});
   }
 }
 const list=real.sort((a,b)=>b.player.ovr-a.player.ovr).slice(0,14);
 junior.sort((a,b)=>b.p.potential-a.p.potential||b.p.ovr-a.p.ovr);
 const represented=new Set<string>();
 const families=new Set(list.map(x=>familyName(x.player.name)));
 for(const {p,c} of junior){
    if(list.length>=18)break;
    if(represented.has(c.league)||families.has(familyName(p.name)))continue;
    const player=createPlayer(new RNG(stableHash(p.id)),p.id,p.pos,p.ovr);
    Object.assign(player,{name:p.name,nation:p.nation,birthDate:p.birthDate,identitySource:"generated",trainedIn:p.nation});
    if(known(player))continue;
    setPlayerOverall(player,clampDraft(p.ovr-4));
    list.push({player,club:c.name+" U20",league:playingLeague(c.league)});
    families.add(familyName(p.name));
    represented.add(c.league);
 }
 return list;
}
const clampDraft=(n:number)=>Math.min(70,Math.max(42,n));

// The source club can dress the loanee but cannot sell or re-sign him.
// In the NHL world the same person reports to his parent organization
// after the Swedish/European season. Never create a second roster entry.
export function finishNhlAssignments(g:Game,returnYear=g.year) {
  if(returnYear!==2027)return;
  if(g.competition){
    for(const t of [...g.teams,...g.pyramid?.other??[]]){
      const registered=(p:Player)=>clubPlacement(p,2026)?.host!==t.id&&(openingNhlRecord(p)?.loanThrough!==returnYear||
        p.contractSource==="generated"&&p.firstPaidSeason!==undefined);
      const gone=[...t.players,...t.farm??[]].filter(p=>!registered(p));
      t.players=t.players.filter(registered);
      if(t.farm)t.farm=t.farm.filter(registered);
      for(const p of gone){
        const placement=clubPlacement(p,2026);
        const parent=placement&&[...g.teams,...g.pyramid?.other??[]].find(q=>q.id===placement.parent);
        if(!placement||!parent||[...parent.players,...parent.farm??[]].some(q=>q.id===placement.parentId))continue;
        if(placement.parentId===p.id){
          const end=publishedDeal(p)?.through??returnYear;
          p.currentClub=parent.id;
          p.contractExpiryYear=end;p.years=end-returnYear+1;
          p.contractRemainingValue=roundMoney(p.salary*p.years);
          (parent.farm??=[]).push(p);
          continue;
        }
        const c=worldClub(parent.id)!;
        const start=makeClub(c);
        const original=[...start.players,...start.farm??[]].find(q=>q.id===placement.parentId);
        if(original){
          Object.assign(p,{id:original.id,currentClub:parent.id,league:original.league,number:original.number,years:original.years,salary:original.salary,contractExpiryYear:original.contractExpiryYear,contractRemainingValue:original.contractRemainingValue,euroOpening:original.euroOpening});
          (parent.farm??=[]).push(p);
        }
      }
      if(t.id===g.user)for(const p of gone)
        g.news.unshift(p.name+" · "+(g.language==="ru"?"Аренда завершена":"Loan ended")+
          (clubPlacement(p,2026)?.reported?"":" → "+(clubPlacement(p,2026)?.parent??openingNhlRecord(p)?.team??"")));
    }
    return;
  }
  const known=knownPlayers(g);
  const recalled=new Set<string>();
  for(const [id,r] of openingNhlLoans){
    if(r.loanThrough!==g.year||!r.until||!r.capHit)continue;
    const owner=g.teams.find(t=>t.id===r.team);
    const source=worldClub(id.split("-")[2]);
    if(!owner||!source)continue;
    const key=r.team+"/"+r.name;
    if(recalled.has(key))continue;
    const team=makeClub(source);
    const player=[...team.players,...team.farm??[]].find(p=>p.id===id);
    if(!player||known(player))continue;
    const years=Number(r.until.slice(0,4))-g.year;
    if(years<=0)continue;
    player.age+=g.year-2026;
    player.birthDate??=r.born;
    delete player.euroOpening;delete player.releaseClause;delete player.extension;
    Object.assign(player,{years,salary:r.capHit,contractRemainingValue:roundMoney(years*r.capHit),
      firstPaidSeason:g.year,contractExpiryYear:g.year+years,contractSource:"capwages",
      contractStatus:"RFA",contractType:"ELC",league:"AHL",currentClub:r.team});
    (owner.farm??=[]).push(player);
    recalled.add(key);
    if(owner.id===g.user)g.news.unshift(r.team+" · "+r.name+" · "+(g.language==="ru"?"Вернулся из аренды":"Returned from loan")+" · "+source.name);
  }
  if(recalled.size){
    const returning=new Set(openingNhlLoans.filter(([,r])=>recalled.has(r.team+"/"+r.name)).map(([id])=>id));
    g.internationalMarket=g.internationalMarket?.filter(c=>!returning.has(c.player.id));
    g.internationalOffers=g.internationalOffers?.filter(o=>!returning.has(o.playerId));
  }
}
