import type {TeamKit} from "./hockeyRig";

// Uniform dyes are independent of the brighter colours used for UI badges.
type Livery=[body:string, secondary:string, pants:string];
export const uniforms:Record<string,Livery>={
  ANA:["#e55218","#16191b","#15171a"], BOS:["#18191a","#e9ac28","#19191a"],
  BUF:["#053d93","#efb32b","#073787"], CGY:["#bb202e","#f4bf42","#bb202e"],
  CAR:["#bd172b","#16181c","#16181c"], CHI:["#c32132","#16171a","#16171a"],
  COL:["#71263e","#266384","#253f55"], CBJ:["#112d51","#bd253b","#bb2535"],
  DAL:["#087344","#1b2323","#1b2323"], DET:["#bf152c","#f0f1ef","#bd1b2c"],
  EDM:["#10418a","#e36127","#123b78"], FLA:["#b61e37","#17314c","#172f48"],
  LAK:["#181a1d","#aab0b4","#151619"], MIN:["#104b3d","#decba6","#16483b"],
  MTL:["#b61e33","#153569","#153569"], NSH:["#eab323","#092e51","#112c48"],
  NJD:["#bb1b30","#19191b","#18191a"], NYI:["#12478b","#e66b25","#123e78"],
  NYR:["#123782","#b71932","#ac1e31"], OTT:["#191b1d","#be2335","#19191b"],
  PHI:["#df5f1c","#17191a","#17191a"], PIT:["#1a1b1d","#e9b438","#18191b"],
  SEA:["#102d40","#85c8c0","#112d41"], SJS:["#08737b","#171f22","#09636a"],
  STL:["#154a97","#e8b83e","#15365e"], TBL:["#143786","#ebedef","#17377d"],
  TOR:["#103983","#eff1f2","#123578"], UTA:["#20262b","#73b9d1","#20262b"],
  VAN:["#114184","#078554","#123c71"], VGK:["#b2965f","#323c40","#31393e"],
  WSH:["#bb2038","#16334e","#162f46"], WPG:["#153655","#3476a5","#192f48"]
};
// Sewing charts are read from the lower hem or wrist towards the neck.
// One letter = one course of 10 mm. P = club, S = secondary, W = ice
// white, X = extra thread, F = field, K = black. Repeating a letter
// widens the band. Left of | is the home sweater, right is the road one.
export type Design = {
  hem:string; sleeve?:string; sock?:string; yoke?:string; piping?:string;
  hoop?:string; edge?:string; cuff?:string; extra?:string; side?:string;
  numbers:string; shoulder?:number; word?:string; wordAway?:string;
};
export const clubDesigns:Record<string,Design>={
  ANA:{hem:"WWSSSSSSXX|PPSSSSSSXX",extra:"#bf9d61",yoke:"S|S",piping:"X|X",numbers:"WSX|SPX",side:"PX"},
  BOS:{hem:"SSWWWWSS|SSPPPPSS",sleeve:"SSSWWWWSSS|SSSPPPPSSS",yoke:"S|P",piping:"W|S",numbers:"SPW|PS",side:"SW",shoulder:.17},
  BUF:{hem:"SSSFFFSSS|PPPSSSPPP",sleeve:"SSSSFFFSSSS|PPPPSSSPPPP",yoke:"F|P",piping:"F|S",numbers:"WS|PS",side:"SW"},
  CGY:{hem:"SSWWWWSS|SSPPPPSS",edge:"W|P",sleeve:"SSWWWWWSS|SSPPPPPSS",numbers:"WS|PS",side:"WS"},
  CAR:{hem:"KWWKKKKWWK|PPKKKKPP",sleeve:"WWKKKKWW|PPKKKKPP",cuff:"K|K",yoke:"F|K",numbers:"WK|PK",side:"PW",wordAway:"CANES"},
  CHI:{hem:"SSSWWWSSSWWWSSS|SSSPPPSSSPPPSSS",sleeve:"SSWWSSWWSS|SSPPSSPPSS",sock:"SSWWSSWWSS|SSPPSSPPSS",numbers:"WS|SP",side:"PW"},
  COL:{hem:"SXSFFFFFXS|SXPPPPPXS",edge:"S|S",extra:"#b0bec9",yoke:"S|P",piping:"X|X",sleeve:"XXSSSSSSXX|XXPPPPPPXX",numbers:"WKS|PKX",side:"SX",shoulder:.46},
  CBJ:{hem:"SSWWWWWW|SSPPPPPP",edge:"S|S",sleeve:"SSWWWWSS|PPSSSSPP",cuff:"S|P",yoke:"F|P",numbers:"WS|PS",side:"PW"},
  DAL:{hem:"WWSSSSSWW|PPSSSSSPP",sleeve:"WWSSSSWW|PPSSSSPP",yoke:"F|P",numbers:"WS|SP",side:"PW"},
  DET:{hem:"WWWWWW|PPPPPP",sleeve:"WWWWWW|WWWWWW",cuff:"F|P",sock:"WWWWWW|PPPPPP",numbers:"WP|PW",side:"WP"},
  EDM:{hem:"WWSSSSSSWW|SSPPPPPPSS",sleeve:"WWSSSSSWW|SSPPPPPSS",yoke:"S|P",piping:"W|S",numbers:"WS|PS",side:"SW",shoulder:.21},
  FLA:{hem:"XXSSSSSS|XXPPPPPP",edge:"S|P",extra:"#c4a568",hoop:"XXWWWWWWWWWWWWXX|XXPPPPPPPPPPPPXX",yoke:"S|S",sleeve:"XXWWWWWWXX|XXPPPPPPXX",numbers:"WS|SX",side:"PX"},
  LAK:{hem:"SSWWWWWWSS|SSPPPPPPSS",edge:"W|P",sleeve:"SSWWWWSS|SSPPPPSS",numbers:"WS|PS",side:"WS"},
  MIN:{hem:"SSS|PPP",extra:"#ae2136",hoop:"SSSSSSSSSSSSSS|",sleeve:"SSSFFFSSS|PPXXXPP",yoke:"F|P",piping:"F|X",numbers:"SP|PX",side:"SX"},
  MTL:{hem:"WWWWW|PPSSSSSSPP",hoop:"WSSSSSSSSSSSSW|",sleeve:"WSSSSSSSSW|PPSSSSSSPP",sock:"WWSSSSSWW|PPSSSSSSPP",edge:"S|F",numbers:"WS|PS",side:"PW"},
  NSH:{hem:"WWSSSSSS|PPSSSSSS",edge:"S|S",cuff:"S|S",sleeve:"WWSSSS|PPSSSS",yoke:"F|P",numbers:"SW|SP",side:"PW"},
  NJD:{hem:"|",sleeve:"WWSSSSSSWW|PPSSSSSSPP",sock:"WWSSSSWW|PPSSSSPP",yoke:"S|S",numbers:"WS|PS",side:"SS",shoulder:.15},
  NYI:{hem:"WWWWSSSS|PPPPSSSS",edge:"W|P",sleeve:"WWWWSSSS|PPPPSSSS",yoke:"F|P",numbers:"WS|PS",side:"SW"},
  NYR:{hem:"WWSSWWSSWW|PPPPWSSSSWPPPP",sleeve:"WWSSWWSSWW|PPPPWSSSSWPPPP",cuff:"F",yoke:"F|P",piping:"F|S",word:"RANGERS",numbers:"SW|SP",side:"PW",shoulder:.13},
  OTT:{hem:"SSSSSSSS|SSSSSSSS",sleeve:"SSSSSSSS|SSSSSSSS",cuff:"F|P",edge:"F|P",yoke:"F|P",numbers:"WS|PS",side:"SS"},
  PHI:{hem:"WWSSSS|PPSSSS",yoke:"W|P",piping:"S|S",sleeve:"SSWWWWW|SSPPPPP",cuff:"S|S",numbers:"WS|SP",side:"PW",shoulder:.41},
  PIT:{hem:"WWSSSSSSSS|PPSSSSSSSS",sleeve:"WWSSSSSSSSWW|PPSSSSSSSSPP",cuff:"S|S",yoke:"F|P",numbers:"WS|PS",side:"SW"},
  SEA:{hem:"XXXXSSSSSFFR|XXXXSSSSSPPR",sleeve:"XXSSSSSSFFR|XXSSSSSSPPR",extra:"#38768d",edge:"F|P",cuff:"F|P",yoke:"F|P",numbers:"WS|PS",side:"SX"},
  SJS:{hem:"SSWWWWSS|SSPPPPSS",sleeve:"SSWWWWSS|SSPPPPSS",yoke:"F|P",numbers:"WS|SP",side:"SW"},
  STL:{hem:"XWSWWWWSS|XWSPPPPSS",extra:"#112a51",edge:"X|X",yoke:"X|P",piping:"S|S",sleeve:"XXWWWWSS|XXPPPPSS",numbers:"WXS|PXS",side:"SW"},
  TBL:{hem:"WWWWW|PPPPP",sleeve:"WWWWWW|PPPPPP",numbers:"WK|PK",side:"WW"},
  TOR:{hem:"WWWWWW|PPPPPP",sleeve:"WWWFFFFWWW|PPPWWWWPPP",sock:"WWWFFFWWW|PPPWWWPPP",numbers:"WP|PW",side:"WW"},
  UTA:{hem:"SSWWWWSS|SSPPPPSS",sleeve:"SSSSWWWW|SSSSPPPP",yoke:"F|P",numbers:"WS|PS",side:"SW"},
  VAN:{hem:"WWSSSSSSWW|SSPPPPPPSS",sleeve:"WWSSSSSSWW|SSPPPPPPSS",numbers:"WP|PW",side:"PP"},
  VGK:{hem:"SRSSSSSWW|SRXXXXSSS",extra:"#202629",sleeve:"SSRSSSSSWW|SSRRPPPPSS",cuff:"S|S",yoke:"S|S",numbers:"SW|SP",side:"PK"},
  WSH:{hem:"SSSSWW|SSSSPP",edge:"S|S",yoke:"S|P",piping:"W|S",sleeve:"WSSSSSSW|PSSSSSSP",numbers:"WS|PS",side:"PW",shoulder:.42},
  WPG:{hem:"SSWWWWSS|SSPPPPSS",sleeve:"WWSSSSWW|PPSSSSPP",yoke:"F|P",piping:"F|S",numbers:"WS|PS",side:"SW"}
};

export function leadershipPatch(kit:TeamKit,id:string){
  return kit.captainId===id ? "C" : kit.alternateCaptainIds?.includes(id) ? "A" : "";
}

export function patternFor(kit:TeamKit, design:Design=clubDesigns[kit.abbr??""]??{hem:"SSWWWWSS|PPSSSSPP",numbers:"WP|PW"}){
  const road=kit.away??(kit.jersey==="#e8ecee");
  const palette:Record<string,string>={
    P:road?kit.trim:kit.jersey,S:road?(kit.accent??kit.trim):kit.trim,F:kit.jersey,
    W:"#f3f5f4",X:design.extra??kit.trim,K:"#13161b",R:"#c92c36"
  };
  const course=(key:string)=>key.split("|")[road?1:0]??key;
  const dyes=(key:string)=>[...course(key)].map(c=>palette[c]);
  const [ink,outline,border]=dyes(design.numbers);
  const [yoke]=dyes(design.yoke??"F");
  const [tape,welt]=dyes(design.side??"SS");
  return {ink,outline,border,yoke,tape,welt,road,
    piping:dyes(design.piping??design.yoke??"F")[0],
    shoulder:design.shoulder??.24,
    name:road?(kit.abbr==="MTL"?palette.S:palette.P):
      kit.abbr==="NSH" || kit.abbr==="VGK"?palette.S:palette.W,
    word:road?design.wordAway??design.word:design.word,
    hem:dyes(design.hem),edge:dyes(design.edge??"F")[0],hoop:dyes(design.hoop??""),
    sleeve:dyes(design.sleeve??design.hem),cuff:dyes(design.cuff??"F")[0],
    sock:dyes(design.sock??design.sleeve??design.hem)
  };
}

