/// <reference types="vite/client" />
import catalog from "../data/world-2026-27.json";
import more from '../assets/clubhouse/additional-crests.json';
import vectors from "../assets/clubhouse/vector-crests.json";

// Local club marks for offline play and texture uploads on hosts that
// disallow third-party canvas access. Only the trusted catalog supplies SVG.
const shields=[
  "M10 15L50 6L90 15V47Q90 76 50 95Q10 76 10 47Z",
  "M50 5L94 31L82 78L50 96L18 78L6 31Z",
  "M50 5A45 45 0 1 1 49.99 5Z",
  "M50 4L97 48L50 96L3 48Z",
];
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
const fallback=new Map<string,string>();
for(const {id,color,accent,logo} of catalog) {
  const shape=shields[(id.charCodeAt(1)+id.charCodeAt(0))%shields.length];
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 100 100"><path d="${shape}" stroke="#fff" stroke-width="4" fill="${color}"/><path d="${shape}" transform="translate(6 6) scale(.88)" stroke="${accent}" stroke-width="4" fill="none"/><path d="M7 39L93 32V62L7 69Z" fill="#141725"/><path d="M18 37L82 32M18 68L82 63" stroke="${accent}" stroke-width="3"/><text x="50" y="59" font-family="Arial,sans-serif" font-weight="900" font-size="26" text-anchor="middle" fill="#fff" transform="rotate(-5 50 50)">${id}</text></svg>`;
  localMarks[id]="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg);
  // The raster Media pack skips SVG. Keep these catalog crests as isolated
  // image URLs, including on the press wall when playing offline.
  const svgMark=vectors[id as keyof typeof vectors];
  const source=svgMark ? "data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svgMark) : more[id as keyof typeof more];
  if(source){
    embeddedMarks[id]=source;
    localMarks[id]=source;
  }
  worldMarks[id]=source||logo||localMarks[id];
  if(logo && logo!==source)fallback.set(logo,localMarks[id]);
  if(source)fallback.set(source,"data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg));
}
export function imageBackup(url:string,backup:string){
  fallback.set(url,backup);
}
function restore(event:Event) {
  const img=event.target;
  if(typeof SVGImageElement!=="undefined" && img instanceof SVGImageElement){
    const src=fallback.get(img.getAttribute("href")||"");
    if(src){event.stopPropagation();img.setAttribute("href",src)}
    return;
  }
  if(!(img instanceof HTMLImageElement))return;
  const src=fallback.get(img.getAttribute("src")||"");
  if(src){
    event.stopPropagation();
    img.src=src;
  }
}
if(typeof document!=="undefined"){
  document.addEventListener("error",restore,true);
  import.meta.hot?.dispose(()=>document.removeEventListener("error",restore,true));
}