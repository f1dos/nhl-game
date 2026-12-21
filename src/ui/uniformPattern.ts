import * as THREE from "three";
import type {TeamKit} from "./hockeyRig";

// Sewing charts are read from the lower hem or wrist towards the neck.
// One letter = one course of 10 mm. P = club, S = secondary, W = ice
// white, X = extra thread, F = field, K = black. Repeating a letter
// widens the band. Left of | is the home sweater, right is the road one.
type Design = {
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
  NYR:{hem:"WWSSWWSSWW|PPSSWWSSPP",sleeve:"WWSSWWSSWW|PPSSWWSSPP",cuff:"F|P",yoke:"F|P",piping:"F|S",word:"RANGERS",numbers:"SW|SP",side:"PW"},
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

export function patternFor(kit:TeamKit){
  const road=kit.away??(kit.jersey==="#e8ecee");
  const design=clubDesigns[kit.abbr??""]??{hem:"SSWWWWSS|PPSSSSPP",numbers:"WP|PW"};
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

// A single, shared two-row dye map per team. Coordinates are physical
// measurements of the unposed garment, so a bent elbow can't slide a stripe.
export function makeBands(kit:TeamKit,stocking=false){
  const p=patternFor(kit);
  const width=stocking?256:768;
  const bytes=new Uint8Array(width*(stocking?1:2)*4);
  const band=(colors:string[],offset:number,below:string,above:string)=>{
    const i=Math.floor(offset+colors.length*.5);
    return i<0?below:colors[i]??above;
  };
  const put=(index:number,hex:string)=>{
    const dye=parseInt(hex.slice(1),16);
    bytes[index*4]=dye>>16;bytes[index*4+1]=dye>>8;bytes[index*4+2]=dye;bytes[index*4+3]=255;
  };
  for(let i=0;i<width;i++){
    if(stocking){
      const h=1-(i+.5)/width;
      put(i,band(p.sock,(h-.262)*48,kit.socks,kit.socks));
    }else{
      const mm=i+.5;
      const waist=band(p.hem,(mm-90)/10,p.edge,kit.jersey);
      put(i,band(p.hoop,(mm-458)/10,waist,kit.jersey));
      put(i+width,band(p.sleeve,(mm-203)/11,p.cuff,kit.abbr==="DET"&&p.road?kit.trim:kit.jersey));
    }
  }
  const tex=new THREE.DataTexture(bytes,stocking?1:width,stocking?width:2);
  tex.colorSpace=THREE.SRGBColorSpace;
  tex.magFilter=THREE.LinearFilter;
  tex.minFilter=stocking?THREE.LinearMipmapLinearFilter:THREE.LinearFilter;
  tex.generateMipmaps=stocking;
  tex.needsUpdate=true;
  return tex;
}
