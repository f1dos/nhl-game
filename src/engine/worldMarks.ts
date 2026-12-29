/// <reference types="vite/client" />
import original from "../data/world-2026-27.json";
import additions from "../data/expanded-2026-27.json";
const catalog=[...original,...additions];
import more from '../assets/clubhouse/additional-crests.json';
import vectors from "../assets/clubhouse/vector-crests.json";

// Local club marks for offline play and texture uploads on hosts that
// disallow third-party canvas access. Only the trusted catalog supplies SVG.
import { clubInsignia } from "./clubInsignia";
// Use the same files in Vite development, the offline HTML and the desktop packs.
// Node simulations have no Vite loader and use the original catalog URLs.
const files:Record<string,string> = import.meta.env
  ? import.meta.glob<string>("../assets/clubhouse/marks/*.{png,jpg,webp,svg,gif}",{ eager:true, query:"?url",import:"default" })
  : {};
const bundled=new Map(Object.entries(files).map(([path,url])=>[path.split("/").pop()!.split(".")[0],url]));
export const embeddedMarks: Record<string,string>={};
export const localMarks: Record<string,string>={};
export const worldMarks: Record<string,string>={};
// Canvas needs anonymous CORS permission even when HTML images display.
const textureClubs=new Set(catalog.filter(c=>c.league==="LIIGA"||c.league==="DEL").map(c=>c.id));
const textureCache=new Map<string,Promise<HTMLImageElement|null>>();
export function clubTexture(id:string):Promise<HTMLImageElement|null>{
  if(typeof Image==="undefined"||!localMarks[id])return Promise.resolve(null);
  const known=textureCache.get(id);
  if(known)return known;
  const image=new Promise<HTMLImageElement|null>(resolve=>{
    function load(remote:boolean){
      const img=new Image();
      const timer=remote?setTimeout(()=>{img.onload=null;img.onerror=null;load(false);},1600):undefined;
      img.crossOrigin="anonymous";
      img.onload=()=>{clearTimeout(timer);resolve(img)};
      img.onerror=()=>{clearTimeout(timer);if(remote)load(false);else resolve(null)};
      img.src=remote?worldMarks[id]:localMarks[id];
    }
    load(textureClubs.has(id));
  });
  textureCache.set(id,image);
  return image;
}
const fallback=new Map<string,string|(()=>string)>();
for(const club of catalog) {
  const {id,logo}=club;
  const key=("shared" in club&&club.shared)||(id==="FAL"?"HSF":id);
  const backup=()=> "data:image/svg+xml;charset=utf-8,"+encodeURIComponent(clubInsignia(club,key));
  const svgMark=vectors[key as keyof typeof vectors];
  const source=svgMark ? "data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svgMark) : bundled.get(key)??more[key as keyof typeof more];
  if(source){
    embeddedMarks[id]=source;
    localMarks[id]=source;
  }
  else localMarks[id]=backup();
  worldMarks[id]=source||logo||localMarks[id];
  if(!logo&&!source)embeddedMarks[id]=localMarks[id];
  if(logo && logo!==source)fallback.set(logo,localMarks[id]);
  if(source)fallback.set(source,backup);
}
export function imageBackup(url:string,backup:string){
  fallback.set(url,backup);
}
function resolveBackup(key:string) {
  const value=fallback.get(key);
  if(typeof value!=="function")return value;
  const src=value();fallback.set(key,src);return src;
}
function restore(event:Event) {
  const img=event.target;
  if(typeof SVGImageElement!=="undefined" && img instanceof SVGImageElement){
    const src=resolveBackup(img.getAttribute("href")||"");
    if(src){event.stopPropagation();img.setAttribute("href",src)}
    return;
  }
  if(!(img instanceof HTMLImageElement))return;
  const src=resolveBackup(img.getAttribute("src")||"");
  if(src){
    event.stopPropagation();
    img.src=src;
  }
}
if(typeof document!=="undefined"){
  document.addEventListener("error",restore,true);
  import.meta.hot?.dispose(()=>document.removeEventListener("error",restore,true));
}