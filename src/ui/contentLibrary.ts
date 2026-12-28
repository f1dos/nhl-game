export type OptionalPack = "Gear" | "Motion" | "History" | "Rinks" | "Sound" | "Media" | "Alumni" | "Ice" | "Banners";
declare global {
  interface Window { readonly hmPacks?: readonly string[]; readonly hmPackSizes?:Readonly<Record<string,number>> }
}
const optional=new Set<string>();
const key="hm27.content.disabled";
try {
  const values:unknown=JSON.parse(localStorage.getItem(key)??"[]");
  if(Array.isArray(values))for(const value of values)if(typeof value==="string"&&value!=="Media")optional.add(value);
}catch{ /* Default is all installed packs. */ }
export function togglePack(name:OptionalPack){
  if(name==="Media")return;
  if(optional.has(name))optional.delete(name);
  else optional.add(name);
  try{localStorage.setItem(key,JSON.stringify([...optional]))}catch{ /* Session only */ }
}
export const mounted = (name:OptionalPack) => typeof window!=="undefined" &&
  !!window.hmPacks?.includes(name) && !optional.has(name);
export function asset(pack: OptionalPack, name:string) {
  return "./"+pack.toLowerCase()+"/"+name;
}
export async function picture(pack: OptionalPack,name:string){
  if(!mounted(pack))return null;
  const image=new Image();
  image.decoding="async";
  image.src=asset(pack,name);
  try {await image.decode();return image;}catch{return null;}
}
export async function readPack<T>(pack: OptionalPack,name:string,signal?:AbortSignal):Promise<T> {
  const response=await fetch(asset(pack,name), { signal });
  if(!response.ok)throw Error(pack+" / "+name+" "+response.status);
  return response.json();
}
