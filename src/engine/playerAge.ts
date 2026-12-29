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
    const month = p.age === 17 ? 7 : 1;
    const days = p.age === 17 ? 77 : 181;
    p.birthDate = new Date(
      Date.UTC(draftYear - 18, month - 1, 1 + (seed % days)),
    )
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

export function syncPlayerAges(g: Game, date = careerDate(g)) {
  const update = (p: Player) => {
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
