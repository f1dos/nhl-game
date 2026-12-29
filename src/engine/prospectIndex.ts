import snapshot from "../data/draft-prospects.json";
import type { Game, Player, Position } from "./types";

export interface EntryIdentity {
  key: string;
  year: number;
  name: string;
  birth: string;
  nation: string;
  position: Position | "F";
  club: string;
  league: string;
  height: number;
  weight: number;
  hand: "L" | "R";
  band: number;
  birthPlace?: string;
  ep?: number;
  featured?: boolean;
  central?: boolean;
  gp?: number;
  goals?: number;
  assists?: number;
  aliases?: string[];
  ids?: string[];
  photo?: string;
}

// The same person may have an EP id, a HockeyTech id and two different
// world-roster ids. A name match alone is insufficient for a roster entry.
export const entryRegister = snapshot as EntryIdentity[];
export const entryYears = new Set(entryRegister.map(p=>p.year));
export function searchKey(name:string) {
  return name.normalize("NFD").toLowerCase().replace(/[\u0300-\u036f]/g,"")
    .replace(/ø/g,"o").replace(/ł/g,"l").replace(/ß/g,"ss").replace(/[. ’'\-]/g,"");
}
const byId=new Map<string,EntryIdentity>();
const byEP=new Map<number,EntryIdentity>();
const byName=new Map<string,EntryIdentity[]>();
for (const row of entryRegister) {
  byId.set(row.key,row);
  if(row.ep)byEP.set(row.ep,row);
  for(const id of row.ids??[])byId.set(id,row);
  for(const name of new Set([row.name,...row.aliases??[]].map(searchKey))) {
    const group=byName.get(name)??[];
    group.push(row);
    byName.set(name,group);
  }
}
type Identity = Pick<Player,"id"|"name"|"birthDate"|"identitySource"|"epId">;
export function entryIdentity(p:Identity) {
  if(p.identitySource==="generated")return;
  const row=p.epId?byEP.get(p.epId):byId.get(p.id.replace(/^draft-\d{4}-/,""));
  const names=byName.get(searchKey(p.name));
  if(row&&names?.includes(row))return row;
  if(!names)return;
  if(p.birthDate)return names.find(r=>r.birth===p.birthDate);
  if(names.length===1 && /^(?:draft-\d{4}-)?(?:whl|ushl|liiga|shl)-/.test(p.id))return names[0];
}

export function registeredProspects(g?:Game) {
  const claimed=new Set<string>();
  if(!g)return claimed;
  for(const t of g.teams)for (const p of [...t.players,...t.farm??[],...t.prospects??[]]) {
    const row=entryIdentity(p);
    if(row)claimed.add(row.key);
  }
  for(const p of [...g.freeAgents??[],...g.retired?.map(r=>r.player)??[]]){
    const row=entryIdentity(p);
    if(row)claimed.add(row.key);
  }
  return claimed;
}

// Opening 2026/27 snapshots must not be used as future season statistics.
export function linkEntryIdentity(p:Player,year:number) {
  const row=entryIdentity(p);
  if(!row)return;
  if(row.ep)p.epId=row.ep;
  if(row.photo&&!p.headshot)p.headshot=row.photo;
  if(!p.birthDate || p.estimatedAge){
    p.birthDate=row.birth;
    p.age=year-Number(row.birth.slice(0,4))-Number(row.birth.slice(5)>"09-15");
    delete p.estimatedAge;
  }
  if(p.estimatedNation||!p.nation||p.nation==="INT"||p.nation==="—"){
    p.nation=row.nation;
    delete p.estimatedNation;
  }
  p.shoots??=row.hand;
  p.heightCm??=row.height;
  p.weightKg??=row.weight;
}
