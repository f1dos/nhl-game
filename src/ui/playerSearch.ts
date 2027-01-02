export function searchKey(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[-'’.\u2010-\u2013]/g, "")
    .trim()
    .replace(/\s+/g, " ");
}

// Exact name first. Among namesakes, active players precede reserves, then retirees.
// Only the visible scouting grade may break any remaining tie.
export function playerMatchRank(name: string, key: string, level: "active" | "reserve" | "retired" = "active", ownClub = false) {
  const full = searchKey(name);
  const priority = (level === "active" ? 0 : level === "reserve" ? 2 : 4) + Number(!ownClub);
  if (full === key) return priority;
  if (full.endsWith(" " + key)) return 10 + priority;
  if (full.split(" ").some((word) => word.startsWith(key))) return 20 + priority;
  return key.split(" ").every((part) => full.includes(part)) ? 30 + priority : 40;
}
