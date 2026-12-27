import {memo, useEffect, useRef} from "react";
import type {Team,Player} from "../engine/types";
import {familyName} from "../engine/familyName";
import {clubTitle} from "../engine/worldRules";
import {badgeFor} from "./ClubBriefing";
import {dressScene,homeSweater} from "./homeSweater";
import {applyInk,stitchedInk,micInk,type Print} from "./roomPrint";
const locker=new URL("../assets/clubhouse/dressing.webp",import.meta.url).href;
const lockerIds=new URL("../assets/clubhouse/dressing-ids.png",import.meta.url).href;
const lockerUV=new URL("../assets/clubhouse/dressing-print.png",import.meta.url).href;
const media=new URL("../assets/clubhouse/press.webp",import.meta.url).href;
const mediaIds=new URL("../assets/clubhouse/press-ids.png",import.meta.url).href;
const mediaUV=new URL("../assets/clubhouse/press-print.png",import.meta.url).href;
const stall=new URL("../assets/clubhouse/stall.webp",import.meta.url).href;
const stallIds=new URL("../assets/clubhouse/stall-ids.png",import.meta.url).href;
const stallUV=new URL("../assets/clubhouse/stall-print.png",import.meta.url).href;
import {roomBays,roomSlots} from "./lockerLayout";

const shots={locker:[locker,lockerIds,lockerUV],media:[media,mediaIds,mediaUV],stall:[stall,stallIds,stallUV]};

export function roomPrints(players:(Player|undefined)[]){
  return JSON.stringify(players.map(p=>p?{
    label:familyName(p.name).toUpperCase(),
    number:String(p.number??"")
  }:null));
}

// Repaint only when the colours or the lettering actually change. In
// particular, choosing a message must not trigger a frame of blank shirts.
export const StudioLight=memo(function StudioLight({shot,id,color,accent,prints}:{
  shot:keyof typeof shots;prints:string;
}&Pick<Team,"id"|"color"|"accent">){
  const canvas=useRef<HTMLCanvasElement>(null);
  const [src,maskFile,uvFile]=shots[shot];
  useEffect(()=>{
    const target=canvas.current;
    if(!target || !target.getContext("2d",{willReadFrequently:true}))return;
    const frame=document.createElement("img"),ids=document.createElement("img"),uv=document.createElement("img");
    frame.src=src;ids.src=maskFile;uv.src=uvFile;
    let active=true;
    const ink=shot==="media"?micInk(id,badgeFor(id)):undefined;
    Promise.all([frame.decode(),ids.decode(),uv.decode(),ink,document.fonts?.ready]).then(([, , , crest])=>{
      if(!active)return;
      const ctx=target.getContext("2d",{willReadFrequently:true});
      if(!ctx)return;
      const w=target.width=frame.naturalWidth,h=target.height=frame.naturalHeight;
      function read(img:HTMLImageElement){
        ctx!.drawImage(img,0,0,w,h);
        return ctx!.getImageData(0,0,w,h);
      }
      const coordinates=read(uv),mask=read(ids),pixels=read(frame);
      const kit=homeSweater({id,color,accent});
      const plates=shot==="media"?[crest]:(JSON.parse(prints) as (Print|null)[])
        .map(p=>p?stitchedInk(p,kit,shot==="stall"):undefined);
      const light=shot==="media"?undefined:new Uint8ClampedArray(w*h);
      dressScene(pixels.data,mask.data,kit,light,w);
      applyInk(pixels.data,coordinates.data,plates,shot==="media",light);
      ctx.putImageData(pixels,0,0);
      target.hidden=false;
    }).catch(()=>{if(active)target.hidden=true;});
    return ()=>{active=false};
  },[src,maskFile,uvFile,shot,id,color,accent,prints]);
  return <><img src={src} alt=""/><canvas ref={canvas} hidden/></>;
});

// Fictional rink-board partners, laid out on the rear wall behind the desk.
function Partner({n}:{n:number}){
  switch(n){
    case 0:return <g fill="#f3f5ff" transform="skewX(-11)">
      <path d="M-78 14L-59 -15L-41 14H-51L-59 1L-68 14ZM-50 -9L-45 -16L-25 14H-35Z" fill="#9ad6ee"/>
      <text x="27" y="11" fontSize="32" letterSpacing=".8">SUMMIT</text>
    </g>;
    case 1:return <g>
      <path d="M-64 -19H61L73 0L61 19H-64L-73 0Z" fill="#dbe3eb"/>
      <text y="11" x="-4" fontSize="33" letterSpacing="2" fill="#1c2531" transform="skewX(-9)">ICE LAB</text>
    </g>;
    case 2:return <g transform="skewX(-12)">
      <text x="-17" y="11" fontSize="32" letterSpacing="1.6" fill="#f6f7fc">NORTH</text>
      <path d="M33 -18H73V16H33Z" fill="#d54a48"/>
      <text x="53" y="11" fontSize="31" fill="white">27</text>
    </g>;
    default:return <g fill="#e1e9fa">
      <path d="M-73 -14H-45L-49 -7H-78ZM-74 -3H-51L-55 4H-78ZM-73 8H-57L-61 15H-78Z" fill="#f6c379"/>
      <text x="15" y="11" fontSize="32" fontStyle="italic" letterSpacing="1">RINKSIDE</text>
    </g>;
  }
}
function MediaWall({logo,team}:{team:Team;logo:string}){
  const title=clubTitle(team).toUpperCase();
  return <svg viewBox="0 0 2400 760">
    <g opacity={.88}>
    {Array.from({length:3},(_,j)=>Array.from({length:9},(_,i)=>{
      const x=1200+195*(i-4),y=49+89*j;
      return <g key={i} transform={`translate(${x} ${y})`}>
        {(i+j)%2?<Partner n={(Math.floor(i/2)+j*3)%4}/>:<image href={logo} x="-40" y="-40" width="80" height="80"/>}
      </g>;
    }))}
    {[-1,1].map(s=><g key={s}>
      <g transform={`translate(${1200+s*386} 326)`}><Partner n={s<0?2:0}/></g>
      <image href={logo} x={1160+s*386} y={371} width="80" height="80"/>
      <g transform={`translate(${1200+s*386} 494)`}><Partner n={s<0?1:3}/></g>
    </g>)}
    </g>
    {[-1,0,1].map(side=><g key={side}>
      <text x={1200+994.89*side} y={648} fill="#fcfcff" fontSize={side?30:29} letterSpacing="1.5"
        textLength={side?68:Math.min(276,title.length*16)} lengthAdjust="spacingAndGlyphs">{side?team.id:title}</text>
    </g>)}
  </svg>;
}

export const ClubStudio=memo(function ClubStudio({team,press=false,wide=false}:{team:Team;press?:boolean;wide?:boolean}){
  const logo=badgeFor(team.id);
  const kit=homeSweater(team);
  const bays=press?[]:roomBays(team);
  return <div className={"club-studio "+(press?"studio-press":wide?"studio-panorama":"studio-team")} aria-hidden="true" translate="no">
    <StudioLight shot={press?"media":"locker"} id={team.id} color={team.color} accent={team.accent} prints={roomPrints(roomSlots(bays))}/>
    {press?<MediaWall team={team} logo={logo}/>:<>
      <div className="studio-floor"><img src={logo} alt=""/></div>
      <svg viewBox="0 0 2400 1350">
      <text className="studio-club" x={1200} y={269} fontSize={47}>{clubTitle(team).toUpperCase()}</text>
      {bays.map(({player,dx,dy})=><text key={player.id} x={dx} y={dy} fill={kit.name}
        fontSize={22} letterSpacing="2">{player.number??""}</text>)}
      </svg>
    </>}
  </div>;
});
