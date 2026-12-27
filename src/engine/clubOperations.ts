import type { Game, Player, Team } from "./types";
import { clamp } from "./random";
import { isSecondDivision } from "./worldRules";

export const projects = ["arena", "academy", "medical", "scouts"] as const;
export type Project = (typeof projects)[number];
export const tariffs = ["family", "normal", "premium"] as const;
export type Tariff = (typeof tariffs)[number];
type Gate = {
  opponent: string;
  date: string;
  postseason: boolean;
  attendance: number;
  capacity: number;
  income: number;
  credit: number;
};
type YearBook = {
  year: number;
  games: number;
  visits: number;
  gross: number;
  earned: number;
  spent: number;
};
export interface Operations extends YearBook {
  club: string;
  budget: number;
  unit: number;
  price: Tariff;
  levels: Record<Project, number>;
  venueYear?: number;
  last: Gate[];
  history: YearBook[];
  target?: number;
  prospects: { id: string; name?: string; games: number }[];
}
// All amounts are whole simulated dollars. The owner releases only a share
// of the gate for investment; this account never changes the roster cap.
export function baseSeats(team: Team) {
  return Math.max(
    100,
    Math.round(team.arenaCapacity ?? (team.competition ? 5300 : 18000)),
  );
}
function standardPrice(team: Team) {
  return !team.competition ? 85 : isSecondDivision(team.competition) ? 14 : 32;
}
function yearBook(year: number): YearBook {
  return { year, games: 0, visits: 0, gross: 0, earned: 0, spent: 0 };
}
export function operations(
  g: Game,
  team = g.teams.find((t) => t.id === g.user)!,
): Operations {
  if (g.operations?.club === team.id && g.operations.year === g.year)
    return g.operations;
  const unit = Math.max(
    1000,
    Math.round((baseSeats(team) * standardPrice(team) * 0.15) / 100) * 100,
  );
  return {
    ...yearBook(g.year),
    club: team.id,
    unit,
    budget: unit * 6,
    price: "normal",
    levels: { arena: 0, medical: 0, scouts: 0, academy: 0 },
    last: [],
    history: [],
    prospects: [],
  };
}
export function projectCost(state: Operations, project: Project) {
  return state.unit * [6, 12, 22, 0][state.levels[project]];
}
export function improve(g: Game, project: Project) {
  const state = operations(g);
  if (
    !projects.includes(project) ||
    state.levels[project] >= 3 ||
    g.phase === "offseason"
  )
    throw Error("Unavailable project");
  const cost = projectCost(state, project);
  if (state.budget < cost) throw Error("Insufficient funds");
  state.levels[project]++;
  state.budget -= cost;
  state.spent += cost;
  if (project === "arena") state.venueYear ??= g.year;
  g.operations = state;
}
export function setTariff(g: Game, price: Tariff) {
  if (!tariffs.includes(price)) throw Error("Invalid price");
  const state = operations(g);
  state.price = price;
  g.operations = state;
}
export function academyEligible(p: Player) {
  return p.age <= 23 && p.ovr < p.potential;
}
export function nominate(g: Game, id: string) {
  const t = g.teams.find((t) => t.id === g.user)!;
  const state = operations(g, t);
  const old = state.prospects.find((p) => p.id === id);
  if (g.phase !== "regular") throw Error("Academy registration closed");
  if (old) {
    if (
      old.games >= (state.target ?? academyTarget(g)) &&
      [...t.players, ...(t.farm ?? [])].some((p) => p.id === id)
    )
      throw Error("Programme completed");
    state.prospects = state.prospects.filter((p) => p !== old);
  } else {
    const player = t.farm?.find((q) => q.id === id);
    if (
      !player ||
      !academyEligible(player) ||
      state.prospects.length >= state.levels.academy
    )
      throw Error("Unavailable player");
    state.target = academyTarget(g);
    state.prospects.push({ id, name: player.name, games: 0 });
  }
  g.operations = state;
}
export const academyTarget = (g: Game) =>
  Math.max(
    3,
    Math.ceil(g.schedule.filter((f) => f.home === g.user).length / 3),
  );
export function academyGrowth(g: Game, player: Player, team?: Team) {
  const state = g.operations;
  if (
    !state ||
    team?.id !== g.user ||
    state.club !== g.user ||
    player.age > 23 ||
    state.year !== g.year - 1
  )
    return 0;
  const entry = state.prospects.find((p) => p.id === player.id);
  return entry && entry.games >= (state.target ?? academyTarget(g)) ? 1 : 0;
}
export function venueCapacity(team: Team, level: number) {
  return Math.round(baseSeats(team) * (1 + level * 0.045));
}
export function gateQuote(
  g: Game,
  opponent: string | undefined,
  postseason = false,
  price?: Tariff,
) {
  const club = g.teams.find((t) => t.id === g.user)!;
  const state = operations(g, club),
    fans = g.fans?.[club.id];
  const level = state.levels.arena;
  const capacity = venueCapacity(club, level);
  const derby =
    !!opponent &&
    g.rivalries?.some(
      (r) =>
        [r.teamA, r.teamB].includes(g.user) &&
        [r.teamA, r.teamB].includes(opponent),
    );
  const draw = opponent
    ? g.teams.find((t) => t.id === opponent)?.strengthRank
    : undefined;
  const demand =
    (fans?.attendance ?? 83) +
    ((fans?.happiness ?? 50) - 50) * 0.23 +
    (postseason ? 16 : 0) +
    (derby ? 8 : 0) +
    (draw && draw <= Math.ceil(g.teams.length * 0.2) ? 4 : 0) +
    level * 1.5;
  const tariff = price ?? state.price;
  const ticket = Math.max(
    1,
    Math.round(
      standardPrice(club) *
        (postseason ? 1.32 : 1) *
        (tariff === "family" ? 0.82 : tariff === "premium" ? 1.24 : 1),
    ),
  );
  const shift =
    tariff === "family"
      ? 13
      : tariff === "premium"
        ? -clamp(17 + (85 - demand) * 0.32, 7, 30)
        : 0;
  const attendance = Math.round(
    (capacity * clamp(demand + shift, 18, 100)) / 100,
  );
  const income = ticket * attendance;
  const credit = Math.round(income * 0.15);
  return { ticket, attendance, capacity, income, credit };
}
export function recordGate(
  g: Game,
  home: string,
  away: string,
  date: string,
  postseason: boolean,
) {
  if (home !== g.user) return;
  const state = operations(g);
  if (
    state.last.some(
      (gate) =>
        gate.opponent === away &&
        gate.date === date &&
        gate.postseason === postseason,
    )
  )
    return;
  const { attendance, capacity, credit, income } = gateQuote(
    g,
    away,
    postseason,
  );
  state.last.unshift({
    opponent: away,
    date,
    attendance,
    capacity,
    credit,
    income,
    postseason,
  });
  state.last = state.last.slice(0, 8);
  state.games++;
  state.visits += attendance;
  state.gross += income;
  state.earned += credit;
  state.budget += credit;
  const fans = g.fans?.[home];
  if (fans) {
    if (state.price === "family" && state.games % 2 === 0)
      fans.happiness = clamp(fans.happiness + 1, 0, 100);
    if (state.price === "premium" && attendance < capacity * 0.8)
      fans.happiness = clamp(fans.happiness - 1, 0, 100);
  }
  if (!postseason && state.prospects.length) {
    const t = g.teams.find((c) => c.id === home)!;
    for (const entry of state.prospects) {
      const player = t.farm?.find((q) => q.id === entry.id);
      if (
        player &&
        !player.injury &&
        entry.games < (state.target ?? academyTarget(g))
      )
        entry.games++;
    }
  }
  g.operations = state;
}
export function nextBudget(g: Game) {
  const old = g.operations;
  if (!old || (old.club === g.user && old.year === g.year)) return;
  const fresh = operations(g);
  if (old.club === g.user) {
    const { year, games, visits, gross, earned, spent } = old;
    fresh.history = [
      { year, games, visits, gross, earned, spent },
      ...old.history,
    ].slice(0, 10);
    fresh.budget += old.budget;
    fresh.price = old.price;
    fresh.levels = old.levels;
    fresh.venueYear = old.venueYear;
  }
  g.operations = fresh;
}
export function validOperations(g: Game) {
  const s = g.operations;
  if (s === undefined) return true;
  const amount = (x: number) => Number.isSafeInteger(x) && x >= 0;
  const ledger = (b: YearBook) =>
    b && [b.year, b.games, b.visits, b.gross, b.earned, b.spent].every(amount);
  return (
    !!s &&
    s.year === g.year &&
    s.club === g.user &&
    tariffs.includes(s.price) &&
    amount(s.unit) &&
    s.unit > 0 &&
    amount(s.budget) &&
    ledger(s) &&
    (s.venueYear === undefined ||
      (amount(s.venueYear) && s.venueYear <= g.year)) &&
    (s.target === undefined || (amount(s.target) && s.target >= 3)) &&
    !!s.levels &&
    projects.every((k) => amount(s.levels[k]) && s.levels[k] <= 3) &&
    Array.isArray(s.prospects) &&
    s.prospects.length <= s.levels.academy &&
    s.prospects.every(
      (x) =>
        x &&
        typeof x.id === "string" &&
        (x.name === undefined || typeof x.name === "string") &&
        amount(x.games) &&
        x.games <= s.games,
    ) &&
    new Set(s.prospects.map((p) => p.id)).size === s.prospects.length &&
    Array.isArray(s.history) &&
    s.history.length <= 10 &&
    s.history.every(ledger) &&
    Array.isArray(s.last) &&
    s.last.length <= 8 &&
    s.last.every(
      (m) =>
        m &&
        typeof m.date === "string" &&
        typeof m.opponent === "string" &&
        typeof m.postseason === "boolean" &&
        [m.attendance, m.capacity, m.income, m.credit].every(amount) &&
        m.capacity > 0 &&
        m.attendance <= m.capacity,
    )
  );
}
