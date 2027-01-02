import type { Game, Player, Team } from "./types";
import { defaultCalendarDate } from "./seasonCalendar";
import { stableHash } from "./potential";

type Person = Pick<Player, "age" | "birthDate">;

export function careerDate(g: Game) {
  return g.calendar?.date ?? defaultCalendarDate(g);
}

// Calendar dates are ISO days in the simulation. A Feb 29 birthday rolls
// over on March 1 in non-leap years, independently of the host time zone.
export function ageOnDate(p: Person, date: string, fallback = p.age) {
  const birth = p.birthDate;
  if (!birth || birth.length !== 10 || birth > date) return fallback;
  const years = Number(date.slice(0, 4)) - Number(birth.slice(0, 4));
  return Number.isInteger(years)
    ? years - Number(date.slice(5) < birth.slice(5))
    : fallback;
}

// Fictional players only. Don't invent birthdays for imported rosters with
// a birth year or an estimated age. Never consume a career RNG draw.
export function assignBirthday(p: Player, date: string, draftYear?: number) {
  if (
    p.birthDate ||
    p.birthYear ||
    p.identitySource !== "generated" ||
    p.estimatedAge
  )
    return;
  const seed = stableHash("birthday:" + p.id);
  if (draftYear) {
    // Respect the player's June age and the September 15 eligibility cutoff.
    const younger = p.age === 17;
    const start = younger ? Date.UTC(draftYear - 18,6,1) : Date.UTC(draftYear - 19,8,16);
    const end = younger ? Date.UTC(draftYear - 18,8,16) : Date.UTC(draftYear - 18,6,1);
    const days = (end - start) / 86400000;
    p.birthDate = new Date(start + (seed % days) * 86400000)
      .toISOString()
      .slice(0, 10);
  } else {
    const day = new Date(Date.UTC(2001, 0, 1 + (seed % 365)))
      .toISOString()
      .slice(5, 10);
    p.birthDate =
      Number(date.slice(0, 4)) -
      p.age -
      Number(day > date.slice(5)) +
      "-" +
      day;
  }
}

// Migrate only the five mismatching opening records. Preserve custom edits.
const verifiedFarmDates:Record<string,[string,string,string]>={"ahl-9719":["Jorian Donovan","2004-05-04","2004-04-05"],"ahl-10195":["Liam Greentree","2006-01-21","2006-01-01"],"ahl-11367":["Axel Hurtig","2006-10-05","2005-06-10"],"ahl-9241":["Aatu Jämsen","2003-07-22","2002-07-22"],"ahl-11123":["Andre Gasseau","2003-06-03","2003-07-03"]};
export function syncPlayerAges(g: Game, date = careerDate(g)) {
  const update = (p: Player) => {
    const fix=verifiedFarmDates[p.id];
    if(fix&&p.name===fix[0]&&p.birthDate===fix[1])p.birthDate=fix[2];
    if (!p.birthDate) assignBirthday(p, date);
    p.age = ageOnDate(p, date);
  };
  const roster = (team: Team) => {
    team.players.forEach(update);
    team.farm?.forEach(update);
    team.prospects?.forEach(update);
    for (const junior of team.school?.players ?? [])
      junior.age = ageOnDate(junior, date);
  };
  g.teams.forEach(roster);
  g.pyramid?.other.forEach(roster);
  g.freeAgents?.forEach(update);
  g.juniorPlayers?.forEach(update);
  g.internationalMarket?.forEach(({ player }) => update(player));
  if (!g.draft) return;
  for (const { player } of g.draft.prospects) {
    if (!player.birthDate) assignBirthday(player, date, g.draft.year);
    player.age = ageOnDate(player, date);
  }
}
