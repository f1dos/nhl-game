import original from "../data/world-2026-27.json";
import additions from "../data/expanded-2026-27.json";
const catalog=[...original,...additions];
// Home rinks for the 2026/27 starting season. Dimensions are art direction
// in the game's coordinate space, not architectural survey measurements.
// See docs/home-rinks.md for venue maps and architectural references.
export type Feature="bridge"|"gondola"|"castle"|"twins"|"tower"|"organ"|"ring"|"gallery"|"saddle"|"canopy"|"wall"|"deck";
export interface HomeRink {
  name:string; seats:string; trim:string;
  trusses?:"timber"|"steel-arch";
  doubleHalo?:boolean;
  upperRise:number; upperRun:number; corner:number;
  screen:[number,number,number]; rig:Feature;
  grid:"arch"|"banks"|"rails"|"ribs"|"dome"|"length";
  bays:number; fascia:number; roof:number;
}
function venue(name:string,seats:string,trim:string,upperRise:number,upperRun:number,corner:number,
  screen:HomeRink["screen"],rig:Feature,bays:number,fascia:number,roof:number,grid:HomeRink["grid"]="rails"):HomeRink{
  return {name,seats:"#"+seats,trim:"#"+trim,upperRise,upperRun,corner,screen,rig,bays,fascia,roof,grid};
}

export const homeRinks:Record<string,HomeRink>={
  ANA:venue("Honda Center","482d39","ff6b22",1.01,.93,.12,[11.8,6.6,5.6],"ring",32,2,27.1,"arch"),
  BOS:venue("TD Garden","222127","ffb81c",1.09,.91,.14,[11,7.2,5.7],"gallery",36,2,27.7,"banks"),
  BUF:venue("KeyBank Center","1d355d","ffb81c",1,.99,.14,[13.4,7.4,6.3],"canopy",30,3,28.5,"rails"),
  CAR:venue("Lenovo Center","692036","d71937",1.03,1,.08,[14.4,7.4,6.4],"deck",28,2,28,"banks"),
  CBJ:venue("Nationwide Arena","23364a","e33c52",.99,.96,.20,[10.6,6.5,5.5],"tower",30,2,27.2,"arch"),
  CGY:venue("Scotiabank Saddledome","752634","ffca34",.96,1.05,.34,[8.6,6.2,4.7],"saddle",32,1,25.9,"ribs"),
  CHI:venue("United Center","552231","ed2e45",1.09,1.08,.23,[15.3,9.3,6.3],"ring",40,3,29.3,"dome"),
  COL:venue("Ball Arena","442038","4da3d2",1.02,.96,.13,[17.6,6.5,6.1],"canopy",30,2,28.1,"length"),
  DAL:venue("American Airlines Center","20323e","13ae79",1.06,1.02,.16,[11.1,7.5,5.9],"gallery",34,3,28.7,"arch"),
  DET:venue("Little Caesars Arena","242328","ec223b",1.07,.95,.07,[14.8,8.2,6.8],"gondola",36,2,29.1,"rails"),
  EDM:venue("Rogers Place","15243b","ff7432",1.055,.94,.13,[14.6,8.1,6.6],"deck",34,2,28.5,"arch"),
  FLA:venue("Amerant Bank Arena","4b2632","dcb96e",.96,1.04,.23,[12.2,7.8,5.8],"tower",36,3,28.1,"banks"),
  LAK:venue("Crypto.com Arena","2e293b","b9c9dd",1.12,.96,.22,[14.9,8.5,6.4],"gallery",40,3,28.9,"length"),
  MIN:venue("Grand Casino Arena","203830","d1b987",1,.97,.19,[11.2,7.3,5.9],"tower",28,2,28,"rails"),
  MTL:venue("Centre Bell","7c1f33","f22e47",1.13,.97,.09,[12.5,7.6,6.2],"gallery",40,3,29.4,"ribs"),
  NJD:venue("Prudential Center","602138","ef2847",1.07,.91,.16,[17.5,8.8,7.2],"deck",32,2,28.5,"length"),
  NSH:venue("Bridgestone Arena","203055","ffbc21",.99,.93,.26,[13.7,7.3,6],"wall",28,2,27.8,"banks"),
  NYI:venue("UBS Arena","162d4d","ff7726",1.08,.94,.18,[13.2,7.7,6.2],"wall",36,2,28.5,"rails"),
  NYR:venue("Madison Square Garden","1e3558","f14456",1.1,.94,.42,[11.8,8.4,5.9],"bridge",48,2,29.6,"dome"),
  OTT:venue("Canadian Tire Centre","462333","d5ac71",.98,1.05,.13,[10.4,6.5,5.6],"ring",32,2,27.5,"ribs"),
  PHI:venue("Xfinity Mobile Arena","273140","ff6632",1.01,1.04,.22,[17.6,9,6.8],"ring",38,3,28.8,"length"),
  PIT:venue("PPG Paints Arena","27292b","ffbf28",1.05,.96,.16,[13.8,7.7,6.1],"deck",34,2,28.4,"rails"),
  SEA:venue("Climate Pledge Arena","133243","7ce2e6",1.09,.92,.19,[9.8,6.8,5.2],"twins",32,2,27.6,"rails"),
  SJS:venue("SAP Center","183139","35c8ce",1.03,.96,.16,[12.7,7.4,6],"canopy",32,1,27.9,"ribs"),
  STL:venue("Enterprise Center","1e3048","ffd13b",1,.97,.11,[11.5,6.6,5.8],"deck",34,2,28.3,"ribs"),
  TBL:venue("Benchmark International Arena","1d3153","6ba5ff",1.04,.98,.12,[16.7,7.4,6.1],"organ",36,3,28.3,"length"),
  TOR:venue("Scotiabank Arena","19325b","7fb3ff",1.08,.94,.15,[13.3,7.6,6.1],"gallery",38,2,28.8,"dome"),
  UTA:venue("Delta Center","212835","78c8ee",1.13,.89,.06,[12.3,7.2,6.2],"canopy",28,2,28.7,"banks"),
  VAN:venue("Rogers Arena","213453","48c480",1.04,.99,.21,[13.7,7.3,6.2],"ring",32,2,28.4,"rails"),
  VGK:venue("T-Mobile Arena","29282c","f0c66c",1.09,.93,.17,[12.5,7.6,6.5],"castle",34,2,29.2,"arch"),
  WPG:venue("Canada Life Centre","202e49","89b6e4",1.035,.85,.14,[10.5,6.1,5.1],"wall",26,1,26.8,"length"),
  WSH:venue("Capital One Arena","2b303c","ef3352",1.035,.98,.15,[15.2,8.4,6.1],"gallery",36,3,28.7,"rails"),
};

// Individual seating, score cube, banners and roof profiles share the NHL
// footprint so the cameras and bench transitions stay clear of structures.
export const worldRinks:Record<string,HomeRink>={};
for(const c of catalog){
  const u=Math.min(1,Math.max(0,(c.capacity-2000)/17500));
  const variant=c.id.charCodeAt(2)+c.id.charCodeAt(1)*7;
  const roof:HomeRink["grid"][]=["arch","rails","banks","length","ribs","dome"];
  const design:Feature[]=u<.33?["wall","deck","gallery","twins"]:u>.7?["ring","bridge","canopy","tower"]:["deck","ring","gondola","gallery"];
  const seats=c.color.slice(1).replace(/../g,x=>Math.round(parseInt(x,16)*.47+12).toString(16).padStart(2,"0"));
  worldRinks[c.id]=venue(c.arena,seats,c.accent.slice(1),
    .84+u*.21,.82+u*.21,.06+(variant%7)*.021,[7.8+5.9*u,4.7+2.6*u,3.8+2.3*u],
    design[variant%design.length],22+2*Math.round(6*u),u<.31?1:u>.74?3:2,25+u*3.6,roof[variant%roof.length]);
}
// Venue-specific structures and media boards use the same local coordinates
// as the camera rails. Ilves and Tappara change the branding, not the building.
const venues:Record<string,Omit<HomeRink,"name"|"trim">> = {
  SPM:{seats:"#672333",upperRise:1.04,upperRun:1.02,corner:.26,screen:[10.4,8.2,5.2],rig:"ring",grid:"dome",bays:36,fascia:2,roof:28},
  DRG:{seats:"#283852",upperRise:1.13,upperRun:1.08,corner:.20,screen:[18,10,8.8],rig:"canopy",grid:"arch",bays:42,fascia:3,roof:29.3},
  FHC:{seats:"#71332b",upperRise:.94,upperRun:1.06,corner:.34,screen:[8.3,7.8,4.7],rig:"saddle",grid:"ribs",bays:34,fascia:2,roof:26.3},
  ILV:{seats:"#2c333b",upperRise:1.06,upperRun:.94,corner:.16,screen:[12.8,9.3,6.1],rig:"ring",grid:"rails",bays:38,fascia:3,roof:28.2},
  SPA:{seats:"#253652",upperRise:1.11,upperRun:1.02,corner:.28,screen:[12.2,8.1,6],rig:"deck",grid:"dome",bays:36,fascia:3,roof:28.7},
  ZSC:{seats:"#213656",upperRise:1.09,upperRun:.9,corner:.11,screen:[13.6,10.7,7.1],rig:"ring",grid:"length",bays:34,fascia:3,roof:28.4},
  HCD:{seats:"#284467",upperRise:.88,upperRun:.89,corner:.07,screen:[6.5,6.5,3.8],rig:"gallery",grid:"ribs",bays:24,fascia:1,roof:28.7,trusses:"timber"},
  MUN:{seats:"#253347",upperRise:1.04,upperRun:.91,corner:.21,screen:[9.5,9.5,5.5],rig:"deck",grid:"banks",bays:34,fascia:3,roof:27.6},
  KAC:{seats:"#782431",upperRise:.87,upperRun:.84,corner:.11,screen:[6.1,5.7,3.35],rig:"wall",grid:"rails",bays:22,fascia:1,roof:25.4},
  KOS:{seats:"#293c52",upperRise:1.05,upperRun:.87,corner:.09,screen:[6.56,6.56,3.072],rig:"gallery",grid:"arch",bays:30,fascia:2,roof:28.8,trusses:"steel-arch",doubleHalo:true},
  SHE:{seats:"#353447",upperRise:.97,upperRun:1.03,corner:.10,screen:[8.7,8.7,4.9],rig:"gallery",grid:"length",bays:32,fascia:2,roof:25.1},
};
venues.TAP=venues.ILV;
for(const [id,custom] of Object.entries(venues))Object.assign(worldRinks[id],custom);

export function homeRink(id:string){
  return homeRinks[id]??worldRinks[id]??venue("Ice Arena","192b43","b7d6ef",1,1,0,[10,6,5],"deck",30,2,28);
}

// Preserve the first rows beside the boards and the bench clearances.
// Map risers, occupied seats and the architectural shell with the same
// projection. A shorter upper run steepens sight lines in compact bowls.
export function housePoint(v:HomeRink,x:number,y:number,z:number){
  const high=Math.min(1,Math.max(0,(y-2.6)/15.4));
  const across=Math.min(1,Math.abs(x)/57),end=Math.min(1,Math.abs(z)/43);
  const sx=1+high*((v.upperRun-1)*.49-v.corner*end*end*.22);
  const sz=1+high*((v.upperRun-1)*.65-v.corner*across*across*.32);
  return [x*sx,y+Math.max(0,Math.min(18,y-2.6))*(v.upperRise-1),z*sz] as const;
}
