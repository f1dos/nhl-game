import {clothShading,type HomeSweater} from "./homeSweater";
import {localMarks} from "../engine/worldMarks";

export type Print = {label:string;number:string};
type Texture = {data:Uint8ClampedArray; size:number};

function paper(size:number){
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=size;
  return canvas.getContext("2d",{willReadFrequently:true})!;
}
function sample(c:CanvasRenderingContext2D,size:number):Texture{
  const sheet=paper(size);
  sheet.imageSmoothingQuality="high";
  sheet.drawImage(c.canvas,0,0,size,size);
  return {size,data:sheet.getImageData(0,0,size,size).data};
}

export async function micInk(id:string,url:string){
  // The resin insert is 145 × 115 mm. Fit the crest before projection.
  for(const src of new Set([url,localMarks[id]])){
    if(!src)continue;
    const mark=document.createElement("img");
    mark.crossOrigin="anonymous";
    mark.src=src;
    try{
      // A slow remote crest must not leave the entire hall grey.
      if(/^https?:/i.test(src)){
        let timer:ReturnType<typeof setTimeout>|undefined;
        try{
          await Promise.race([mark.decode(),new Promise<never>((_,reject)=>{
            timer=setTimeout(()=>reject(new Error("crest timeout")),1600);
          })]);
        }finally{clearTimeout(timer)}
      }else await mark.decode();
      const c=paper(256);
      const ratio=mark.naturalWidth/mark.naturalHeight;
      const h=Math.min(.74,.78*145/(115*ratio))*256,w=h*ratio*115/145;
      c.drawImage(mark,(256-w)*.5,(256-h)*.5,w,h);
      return sample(c,92);
    }catch{ /* Protected cross-origin sources use the packaged local mark. */ }
  }
}

export function stitchedInk(p:Print,kit:HomeSweater,detail:boolean):Texture{
  // Tailor in millimetres on the flat cut panel. The UV pass carries it
  // through gravity folds, camera projection and foreground occlusion.
  const c=paper(512);
  c.scale(512/599,512/646);
  c.translate(299.5,0);
  c.fillStyle="rgba(0,0,0,.15)";
  c.fillRect(-233,54,466,88);
  c.fillStyle=kit.body;
  c.fillRect(-232,52,464,86);
  c.lineWidth=2;c.strokeStyle="#f1e7dd42";
  c.setLineDash([5,4]);c.strokeRect(-228,55,456,80);c.setLineDash([]);
  c.textAlign="center";c.textBaseline="middle";
  c.font='800 79px "Barlow Condensed", Arial, sans-serif';
  // A dark edge separates light embroidery from bright jersey dye.
  c.strokeStyle="rgba(8,12,16,.58)";
  c.lineWidth=4;
  c.lineJoin="round";
  c.strokeText(p.label,0,96,435);
  c.fillStyle=kit.name;
  c.fillText(p.label,0,96,435);
  const number=Array.from(p.number);
  for(const [i,ch] of number.entries()){
    if(!digits[+ch])continue;
    const d=new Path2D(digits[+ch]);
    c.save();
    c.translate((i-(number.length-1)/2)*223-89.72,179);
    c.scale(4.85,5.46);
    c.lineJoin="round";
    c.save();
    c.translate(.23,.62);
    c.lineWidth=5;c.strokeStyle="rgba(5,7,10,.5)";c.stroke(d);
    c.restore();
    if(kit.border){c.lineWidth=6;c.strokeStyle=kit.border;c.stroke(d)}
    c.lineWidth=3.85;c.strokeStyle=kit.outline;c.stroke(d);
    c.fillStyle=kit.ink;c.fill(d,"evenodd");
    c.lineWidth=.42;c.strokeStyle="rgba(255,255,255,.52)";
    c.setLineDash([.6,.72]);c.stroke(d);
    c.restore();
  }
  if(detail){
    // Woven twill catches the ceiling light in diagonal ribs. Clip to the
    // cut pieces, then project its weave through the same folds as the dye.
    c.globalCompositeOperation="source-atop";
    c.setLineDash([]);
    for(let i=-650;i<670;i+=8){
      c.strokeStyle="rgba(21,13,16,.09)";
      c.lineWidth=2.3;
      c.beginPath();c.moveTo(i-300,0);c.lineTo(i+346,646);c.stroke();
      c.strokeStyle="rgba(255,244,218,.08)";
      c.lineWidth=1.5;
      c.beginPath();c.moveTo(i-297,0);c.lineTo(i+349,646);c.stroke();
    }
  }
  return sample(c,detail?272:144);
}

// Evaluate the material at each visible point, never by sticking a
// rectangular crest or a span of text on top of the finished image.
export function applyInk(base:Uint8ClampedArray,uv:Uint8ClampedArray,plates:(Texture|undefined)[],mic:boolean,light?:Uint8ClampedArray){
  for(let i=0;i<base.length;i+=4){
    const tag=uv[i+2];
    if(!tag||(light&&!light[i/4]))continue;
    const bay=mic?1:Math.round(tag*16/255);
    if(Math.abs(tag-(mic?255:bay*255/16))>1.3)continue;
    const plate=plates[bay-1];
    if(!plate)continue;
    const {size,data}=plate;
    const x=(size-1)*uv[i]/255,y=(size-1)*uv[i+1]/255;
    const ix=x|0,iy=y|0;
    if(!ix||!iy||ix>=size-1||iy>=size-1)continue;
    const start=4*(iy*size+ix),next=start+4*size;
    const a=data[start+3],b=data[start+7],c=data[next+3],d=data[next+7];
    if(!(a|b|c|d))continue;
    // Bilinear sampling in premultiplied space, including cut-out counters.
    const fx=x-ix,fy=y-iy;
    const wa=(1-fx)*(1-fy)*a,wb=fx*(1-fy)*b,wc=(1-fx)*fy*c,wd=fx*fy*d;
    const alpha=(wa+wb+wc+wd)/255;
    if(!alpha)continue;
    const shade=light?clothShading(light[i/4]):1;
    for(let k=0;k<3;k++){
      const neutral=base[i+k];
      const dye=(wa*data[start+k]+wb*data[start+k+4]+wc*data[next+k]+wd*data[next+k+4])/(255*alpha);
      const gloss=mic?Math.max(0,neutral-158)*.27:0;
      const value=mic?(neutral-gloss)*(.057+.899*dye/255)+gloss:dye*shade;
      base[i+k]=neutral+(value-neutral)*alpha;
    }
  }
}

// Cut twill: a separate edge, inside keyline and raised face, as on a sewn
// hockey number. Use the same geometry in both the meeting and the stall.
const digits=[
 "M7 0H30L37 7V53L30 60H7L0 53V7ZM12 10V50H25V10Z",
 "M9 7L17 0H27V50H34V60H4V50H14V14L6 18V8Z",
 "M0 7L7 0H30L37 7V28L12 44V50H26V43H37V60H0V38L25 22V10H12V18H0Z",
 "M0 7L7 0H30L37 7V24L32 29L37 34V53L30 60H7L0 53V43H12V50H25V35H12V24H25V10H12V17H0Z",
 "M17 0H33V36H38V46H33V60H21V46H0V34ZM10 36H21V15Z",
 "M0 0H36V10H12V22H30L37 29V53L30 60H7L0 53V42H12V50H25V32H0Z",
 "M7 0H30L37 7V17H25V10H12V23H30L37 30V53L30 60H7L0 53V7ZM12 33V50H25V33Z",
 "M0 0H37V11L19 60H6L25 11H11V19H0Z",
 "M7 0H30L37 7V24L32 29L37 34V53L30 60H7L0 53V34L5 29L0 24V7ZM12 10V24H25V10ZM12 35V50H25V35Z",
 "M7 0H30L37 7V53L30 60H7L0 53V43H12V50H25V37H7L0 30V7ZM12 10V27H25V10Z"
];
