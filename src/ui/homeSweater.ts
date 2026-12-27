import type {Team} from "../engine/types";
import {clubDesigns,patternFor,uniforms,type Design} from "./sweaterCharts";

// The back of the home jersey is visible from the aisle. Preserve the
// club's field and piping even when its UI accent is a different colour.
// Where only team colours and roster portraits are available these are
// representative cuts, not exact reproductions of sponsor patches.
const cuts:Record<string,Design>={
  plain:{hem:"",sleeve:"",numbers:"WS"},
  band:{hem:"SSSSS",sleeve:"SSSSSS",numbers:"WS"},
  twin:{hem:"SSSFFFSSS",sleeve:"SSSFFFSSS",numbers:"WS"},
  stripe:{hem:"WWSSSSWW",sleeve:"WWSSSSWW",numbers:"WS"},
  rail:{hem:"SSWWWWSS",sleeve:"SSWWWWSS",numbers:"WS"},
  solid:{hem:"WW",edge:"S",cuff:"S",sleeve:"WW",numbers:"WS"},
  shoulder:{hem:"SS",yoke:"S",sleeve:"SS",numbers:"WS"},
  panel:{hem:"SSWWWSS",sleeve:"SSWWWSS",yoke:"S",piping:"W",numbers:"WS"},
  sleeve:{hem:"",sleeve:"SSSSSSSS",cuff:"S",numbers:"WS"},
  piping:{hem:"S",sleeve:"SS",piping:"S",numbers:"WS"},
  block:{hem:"SSSS",edge:"S",sleeve:"SSSS",cuff:"S",yoke:"S",numbers:"WS"},
};
const byClub:Record<string,Design>={};
function use(cut:string,ids:string){
  for(const id of ids.split(" "))byClub[id]=cuts[cut];
}
// Assign panels explicitly; changes to league membership or ordering
// must never change a club's colours.
use("stripe","NNT SKA LAD NKH CSK LOK LHC TIK LUK TAP SCR FIS MAN WOB VIT NIT ZVO HER TIL ZVE IZH SOK VVS BIK IKO OIK SIE BAS HCC KVT FRM TRB FRB JES PET TT2");
use("twin","SPM DYN BIF RBK SAI IFK TPS KLO KAC ERC SWW KOM KVA ESB HEE UTR AKM TRS AIK LIF VIK VIS KET KEU ZLN SLA VSE BDW ECK DRE LFX RIT HUM SWI LEK AA2 HN2 KHA AT2");
use("rail","SYU BAR AVT AKB DIF FBK HV7 BJO ILV ASS SCB HCD HCL VSV OLL KEC NUE STR BEL COV CEB SPA KLA KOS ZIL AAL HLV ROD HIJ LEE KRI MLT RUB VMF KHI YUG SSK VIM HCT OLT ARO IPK JIH PRE RVT BIE KAF HUL RD2 GEN VOJ UT2");
use("panel","SOC MMG LHF VLA JOK HPK EHB SCL ZSC RBS HCB MUN SHE PAR TRI PRS POP FRE GOR MAG NFT TMB MOR MOD GCK TUT TAB EPC DEG EVL RBJ SGC DUB TOP ROM ES2");
use("piping","ADM SIB DMN BWL KES KAR FRG EVZ AVS HCP HCI PIV FRA IEC NOT OLO PLZ SNV SON AMS GEL BRS DSP ALT RYA NRL VRO KHC CHU ROK LTM EBR SBR WIP UNT ZIA TEL OD2 GLD UGS FLY");
use("shoulder","DRG MIF JUK JYP KAL HAP LAU MHC EBB DUN GUI LIT MHK SBA TRE LMI GLA ODE DOR RED ZUR OLP AIS HMS BSO ECN KIT ASI MTN BRI RU2 FR2 NGL");
use("sleeve","AMR ORE KOO PEL GSH G99 VIC AUG KEV CDF MST MLB BBY RUN EIN ZOE DIZ CHL YUR JKP CHM MEM GHE SIS NZM SHS HL2 GI2");
use("solid","TRA FHC FSA AJO FTC FIF LIB MIC GIJ NIJ BUR MNK OMK KLG NYB GDT PYR HAV KOL MER TEB SKL TRN MKL SOL FRI AT3");
use("block","AVG SPO EKZ LEV BIS AT4");
use("band","SEV PDB DTV POV ENS HJ2 OUT");
export const homeCuts=byClub;

// Exceptions to club badge colours. Sources include the existing player
// photography, NHL team charts, club shops and jersey announcements.
const dyes:Record<string,[string,string,string?]>={
 MIN:["#104536","#eadbbc","#104536"],
 AVG:["#191b20","#c82034"],AMR:["#101e31","#ed662b"],SIB:["#68bbdf","#12335b"],
 ADM:["#112d49","#e2edf4"],CSK:["#c21c32","#133a83"],SEV:["#f7bd19","#1a2025"],
 DMN:["#142f45","#78c1e3"],LHF:["#16181c","#e2ae2a"],FHC:["#ac1523","#133e33"],
 JOK:["#0c3268","#f4c824"],HPK:["#ef7420","#161717"],JYP:["#16171c","#cc2435"],
 KOO:["#131618","#ed7923"],AJO:["#17181d","#edc326"],HCD:["#144593","#ffd019"],
 FRG:["#191d26","#e1e6e9"],G99:["#171822","#eb7222"],FIS:["#d21e2a","#153355"],
 CEB:["#f4c027","#123676","#143778"],ESB:["#f6c51a","#111d33","#142642"],
 KVA:["#005944","#eeefdf"],LIT:["#17191b","#f9cc22"],MLB:["#15181a","#13874b"],
 KLA:["#0f203c","#be9e46"],TRI:["#ca1226","#f5f2ee"],DEG:["#b61a2a","#f2bb23"],
 SHE:["#e86a1e","#162334"],ZLN:["#f3c51a","#165097"],LEK:["#f8cb18","#123678"],
};
const overrides:Record<string,Design>={
  MIN:{...clubDesigns.MIN,sleeve:"SSSXXSSS",hem:"SSSS",numbers:"SXP"},
  CEB:{...cuts.panel,extra:"#c31f2d",hem:"SSXXWWSS",sleeve:"SSWWXXSS",numbers:"SW"},
  ESB:{...cuts.twin,hem:"SSFFSSSS",sleeve:"SSSFFSSSSS",numbers:"SW"},
  AVG:{...cuts.block,hem:"SSSFFS",sleeve:"SSSSWWW",yoke:"F"},
  LHF:{...cuts.stripe,extra:"#d72929",sleeve:"SSXXSS",hem:"SSXXSS"},
  AKB:{...cuts.rail,hem:"WWSSWW",sleeve:"WWSSWW"},
  CSK:{...cuts.panel,hem:"WSSSSW",sleeve:"WSSSSW"},
  SAI:{...cuts.twin,hoop:"SSSSSSSFFFSSSSSSS"},
};
export const rgb=(value:string)=>[1,3,5].map(i=>parseInt(value.slice(i,i+2),16));
function bright(color:string){
  const [r,g,b]=rgb(color);
  return r*.299+g*.587+b*.114>157;
}
export function homeSweater(team:Pick<Team,"id"|"color"|"accent">){
  const id=team.id;
  const [body,trim,shell]=dyes[id]??uniforms[id]??[team.color,team.accent??"#eeeeef"];
  const helmet=dyes[id]?.[2]??(id==="MTL"||id==="FLA"?shell:id==="PHI"?trim:body)??body;
  const design=overrides[id]??clubDesigns[id]??byClub[id]??cuts.plain;
  const p=patternFor({abbr:id,away:false,jersey:body,trim,pants:body,helmet,socks:body},design);
  const darkInk=bright(trim)?"#141c27":trim;
  const light=bright(body);
  const ink=light&&bright(p.ink)?darkInk:p.ink;
  const name=id==="MIN"?trim:light?darkInk:p.name;
  return {...p,body,trim,helmet,ink,name,outline:light?"#f7f5eb":p.outline,
    // These two designs stop at the side gusset, leaving a clear back.
    hoop:id==="MIN"||id==="FLA"?[]:p.hoop};
}
export type HomeSweater=ReturnType<typeof homeSweater>;

/** Mask R = visible fabric, G = course height, B = lateral panel code.
 * Bake a tiny lookup only once per colourway instead of branching for
 * every fragment, or keeping a WebGL renderer mounted on the bench. */
function fabricLut(p:HomeSweater){
  const out=new Uint8Array(256*256*3);
  const yarn=new Map<string,number[]>();
  function band(list:string[],offset:number,below:string,above:string){
    const row=Math.floor(offset+list.length/2);
    return row<0?below:list[row]??above;
  }
  for(let blue=72;blue<256;blue++){
    const arm=blue>=195;
    const across=arm?(blue-212)/41:(blue-79)/94;
    const seam=arm?.777+.058*across:1-p.shoulder*.67-.053*across*across;
    for(let green=0;green<256;green++){
      const height=green/255;
      const waist=band(p.hem,(height*768-90)/10,p.edge,p.body);
      let color=arm ? band(p.sleeve,(height*634-195)/12,p.cuff,p.body)
        : band(p.hoop,(height*768-458)/10,waist,p.body);
      if(height>seam)color=p.yoke;
      if(Math.abs(height-seam)<.007)color=p.piping;
      if(!arm&&height>.964)color=p.trim;
      if(!yarn.has(color))yarn.set(color,rgb(color));
      out.set(yarn.get(color)!,3*(blue*256+green));
    }
  }
  return out;
}

// Mid-grey reference cloth is lit by the locker LEDs. Keep its lighting
// for the cut twill as well, even on a very dark team jersey.
export function clothShading(level:number){
  return Math.max(.16,Math.min(1.38,1+(level-171)*.011));
}

export function dressScene(pixels:Uint8ClampedArray,mask:Uint8ClampedArray,p:HomeSweater,clothLight?:Uint8ClampedArray,width=0){
  const cuts=fabricLut(p);
  const primary=rgb(p.body),secondary=rgb(p.trim),helmet=rgb(p.helmet);
  for(let i=0;i<mask.length;i+=4){
    const r=mask[i],g=mask[i+1],b=mask[i+2];
    if(!r&&!g&&!b)continue;
    const panel=r>=16&&b>=r*.28&&b<=r+4;
    if(panel&&clothLight)clothLight[i/4]=pixels[i+1];
    const idx=panel?3*(Math.min(255,Math.round(b*255/r))*256+Math.min(255,Math.round(g*255/r))):0;
    // Resolve sub-pixel stripe boundaries using the adjacent cloth
    // courses. Never colour across a seam, a shelf, or another object.
    let prev=idx,next=idx;
    if(panel&&width&&r===255){
      const step=width*4;
      if(mask[i-step]===255&&Math.abs(mask[i-step+2]-b)<8&&Math.abs(mask[i-step+1]-g)<9)
        prev=idx+3*(mask[i-step+1]-g);
      if(mask[i+step]===255&&Math.abs(mask[i+step+2]-b)<8&&Math.abs(mask[i+step+1]-g)<9)
        next=idx+3*(mask[i+step+1]-g);
    }
    const amount=Math.min(1,(panel?r:r+g+b)/255);
    for(let c=0;c<3;c++){
      const base=pixels[i+c];
      const tint=panel?(cuts[idx+c]*.64+.18*(cuts[prev+c]+cuts[next+c])):(primary[c]*r+secondary[c]*g+helmet[c]*b)/(r+g+b);
      // A neutral cloth pass keeps creases in white panels and
      // specular reflections on the lacquer without whitening dark fabric.
      const light=panel?clothShading(base):base/225;
      const spec=Math.max(0,base-232)*(panel?.29:.77);
      const shaded=tint*light+spec+Math.max(0,light-.74)*Math.max(0,84-tint)*.13;
      pixels[i+c]=base+(shaded-base)*amount;
    }
  }
}
