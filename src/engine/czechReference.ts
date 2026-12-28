// The manager's 2026/27 Extraliga grades anchor both the level and the
// between-club spread. Target totals are distributed over actual players.
export const czechOpening: Readonly<Record<string, number>> = {
  PAR:74, TRI:74, KVA:71, KLA:72, LIT:70, VIT:68, PLZ:73,
  LIB:71, MLB:69, MHK:71, KOM:71, SPA:72, CEB:72, OLO:69,
};
const clubs = Object.values(czechOpening);
const mean = clubs.reduce((a,b)=>a+b,0)/clubs.length;
export const czechPlayerLevel = Math.round(mean)-8;
export const czechSpread = Math.sqrt(clubs.reduce((s,n)=>s+(n-mean)**2,0)/clubs.length);
