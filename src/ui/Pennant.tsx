import {embeddedMarks} from '../engine/worldMarks';
import {useEffect,useRef,useState} from "react";
import shields from "../assets/scoreboard-crests.json";
import {asset,mounted} from "./contentLibrary";
import type {Team} from "../engine/types";

type Props={team:Team;season:string;league:string;title:string;winner:boolean;finalist:boolean;name:string};

async function load(url?:string){
  if(!url)return;
  const pic=new Image();
  pic.decoding="async";
  if(/^https?:/.test(url))pic.crossOrigin="anonymous";
  pic.src=url;
  try {await pic.decode();return pic}catch{return}
}

function surface(w:number,h:number){
  const c=document.createElement("canvas");
  c.width=w;c.height=h;
  return c.getContext("2d",{willReadFrequently:true})!;
}

// Work in the loom's 1800 x 2520 coordinates. Bake the insignia and the
// selected year's lettering through the same thread, light and folds.
function embroider(c:HTMLCanvasElement,p:Props,cloth?:HTMLImageElement,crest?:HTMLImageElement){
  const W=1800,H=2520;
  const ctx=c.getContext("2d",{willReadFrequently:true})!;
  const seed=Array.from(p.team.id).reduce((v,x)=>(Math.imul(v,37)+x.charCodeAt(0))|0,11);
  const phase=seed%31*.23;
  const light=(x:number)=>.94+.074*Math.sin(x*24+phase)+.043*Math.sin(x*36.7+phase*.6)
    -.15*Math.pow(.5+.5*Math.cos(x*42+phase),6)+.022*Math.sin(x*97+phase);
  if(cloth)ctx.drawImage(cloth,0,0,W,H);
  else{
    ctx.fillStyle=p.team.color;ctx.fillRect(0,0,W,H);
    ctx.strokeStyle="#dfbd79";ctx.lineWidth=28;
    ctx.beginPath();ctx.moveTo(40,40);ctx.lineTo(W-40,40);ctx.lineTo(W-40,2190);
    ctx.lineTo(900,2450);ctx.lineTo(40,2190);ctx.closePath();ctx.stroke();
    ctx.fillStyle="#ece0bf";ctx.beginPath();ctx.arc(900,862,462,0,Math.PI*2);ctx.fill();
    for(let i=0;i<W;i++){
      ctx.fillStyle="rgba(0,0,0,"+Math.max(0,1.14-light(i/W-.5))+")";
      ctx.fillRect(i,0,1,H);
    }
  }
  const sample=ctx.getImageData(390,1620,1010,1).data;
  let brightness=0;
  for(let i=0;i<sample.length;i+=4)brightness+=sample[i]*.3+sample[i+1]*.6+sample[i+2]*.1;
  const dark=brightness/1010<147;
  const silver=p.finalist&&!p.winner;
  const ivory=silver?"#f5faff":dark?"#fff1c8":"#131927",gold=silver?"#ccdcf2":dark?"#ffd786":"#382414";
  // A mask in the colour of the yarn. Sample it only inside the two stitched panels.
  const mask=surface(W,H);
  mask.textAlign="center";mask.textBaseline="middle";
  const label=(s:string,y:number,size:number,width:number,spacing:number,ink:string,edge=0)=>{
    mask.save();
    mask.font='800 '+size+'px "Barlow Condensed", Inter, Arial, sans-serif';
    mask.letterSpacing=spacing+"px";
    const text=s.toUpperCase();
    const length=mask.measureText(text).width;
    const k=Math.min(1,width/length);
    mask.translate(900,y);mask.scale(k,1);
    if(edge){
      mask.lineJoin="round";
      mask.strokeStyle=gold;mask.lineWidth=edge;mask.strokeText(text,spacing/2,0);
      mask.strokeStyle=dark?"#211e26":"#efe1bb";mask.lineWidth=edge*.53;mask.strokeText(text,spacing/2,0);
    }
    mask.fillStyle=ink;mask.fillText(text,spacing/2,0);mask.restore();
    return Math.min(length,width);
  };
  if(crest){
    const scale=Math.min(724/crest.naturalWidth,724/crest.naturalHeight);
    const w=crest.naturalWidth*scale,h=crest.naturalHeight*scale;
    // Some league feeds supply an opaque white favicon instead of a
    // transparent badge. Use white as the cloth colour on those crests.
    const check=surface(24,24);
    check.drawImage(crest,0,0,24,24);
    const pixels=check.getImageData(0,0,24,24).data;
    const square=[0,23,552,575].every(i=>[0,1,2,3].every(n=>pixels[i*4+n]>235));
    const size=square?1.13:1;
    mask.drawImage(crest,900-w*size/2,862-h*size/2,w*size,h*size);
    if(square){
      const cut=mask.getImageData(489,451,822,822), ink=cut.data;
      for(let j=0;j<ink.length;j+=4){
        const saturation=255-Math.min(ink[j],ink[j+1],ink[j+2]);
        ink[j+3]*=Math.min(1,Math.max(0,(saturation-12)/32));
      }
      mask.clearRect(0,0,W,H);
      mask.putImageData(cut,489,451);
    }else{
      // Dark lock stitches follow the silhouette of a pale crest.
      const border=surface(W,H);
      border.drawImage(mask.canvas,0,0);
      border.globalCompositeOperation="source-in";
      border.fillStyle="#101c33";
      border.fillRect(0,0,W,H);
      mask.globalCompositeOperation="destination-over";
      for(let a=0;a<12;a++)mask.drawImage(border.canvas,Math.cos(a*.524)*7,Math.sin(a*.524)*7);
      mask.globalCompositeOperation="source-over";
    }
  }else label(p.team.id,850,225,632,8,"#202335");
  const width=label(p.league,1558,113,1024,23,gold);
  label(p.season,1777,336,1330,6,ivory,21);
  const legend=label(p.title,1998,135,1194,12,p.winner?gold:ivory);
  mask.fillStyle=gold;
  for(const sign of [-1,1]){
    mask.fillRect(900+sign*(width/2+45),1550,sign*(604-width/2),5);
    const cx=900+sign*(legend/2+80);
    mask.beginPath();
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5-Math.PI/2,r=i%2?16:37;
      mask.lineTo(cx+r*Math.cos(a),1990+r*Math.sin(a));
    }
    mask.closePath();mask.fill();
  }
  for(const [left,top,w,h] of [[465,420,870,880],[110,1460,1580,645]]){
    const dst=ctx.getImageData(left,top,w,h),base=dst.data;
    const m=mask.getImageData(left,top,w,h).data;
    const weave=new Float32Array(w+h*2);
    for(let i=0;i<weave.length;i++)weave[i]=.073*Math.cos(i*.94)+.068*Math.sin(i*2.83);
    for(let x=0;x<w;x++){
      const u=(x+left-W/2)/W;
      const uv=u+.004*Math.sin(24*u+phase)+.002*Math.sin(42*u+phase);
      const dx=Math.round((uv-u)*W);
      const dy=Math.round(12*(1-4*u*u)+3*Math.sin(24*u+phase)+2*Math.cos(36.7*u+phase*.6));
      const lit=light(u)*.93;
      for(let y=0;y<h;y++){
        const sx=x+dx,sy=y-dy;
        if(sx<4||sx>=w-4||sy<5||sy>=h-5)continue;
        const j=(sy*w+sx)*4,offset=(y*w+x)*4;
        const alpha=m[j+3]/255;
        if(!alpha)continue;
        const lip=(m[j+4*w+3]-m[j-4*w+3]+m[j+11]-m[j-5])/255;
        const k=lit+weave[x+2*y]+lip*.105;
        for(let i=0;i<3;i++)base[offset+i]+=alpha*(m[j+i]*k-base[offset+i]*.91);
      }
    }
    ctx.putImageData(dst,left,top);
  }
}

export function Pennant(props:Props){
  const {team,season,league,title,winner,finalist,name}=props;
  const ref=useRef<HTMLCanvasElement>(null);
  const [big,expand]=useState(false);
  useEffect(()=>{
    if(!big)return;
    const dialog=ref.current?.closest("dialog");
    if(!dialog)return;
    const zoomOut=(e:Event)=>{e.preventDefault();expand(false)};
    dialog.scrollTop=0;
    dialog.addEventListener("cancel",zoomOut);
    return ()=>dialog.removeEventListener("cancel",zoomOut);
  },[big]);
  const [ready,setReady]=useState(false);
  const club=team.id;
  const source=shields[club as keyof typeof shields]??embeddedMarks[team.id]??team.logoUrl;
  useEffect(()=>{
    let live=true;
    async function paint(){
      const background=async()=>{
        if(!mounted("Banners"))return;
        if(winner||finalist){
          const special=await load(asset("Banners",(winner?"honour-":"silver-")+club+".jpg"));
          if(special)return special;
        }
        return load(asset("Banners",club+".jpg"));
      };
      const [cloth,logo]=await Promise.all([background(),load(source),
        document.fonts?.load('800 112px "Barlow Condensed"',"1966/67 NHL").catch(()=>{}),
        document.fonts?.load('800 112px Inter',title.toUpperCase()).catch(()=>{})]);
      if(!live||!ref.current)return;
      embroider(ref.current,{team,season,league,title,winner,finalist,name},cloth,logo);
      setReady(true);
    }
    setReady(false);
    void paint();
    return ()=>{live=false};
  },[club,source,season,league,title,winner,finalist,team,name]);
  return <button type="button" className={"pennant"+(big?" is-expanded":"")} aria-pressed={big}
    aria-label={[name,league,season,title].join(" · ")} onClick={()=>expand(!big)}
    onKeyDown={e=>{if(big&&e.key==="Escape"){e.preventDefault();expand(false)}}}>
    <canvas className="pennant-base" data-ready={ready} ref={ref} width={1800} height={2520}/>
  </button>;
}
