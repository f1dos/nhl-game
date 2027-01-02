import type { Game } from "./types";

// Keep the plain JSON format consumable by existing installs. Both limits
// apply to uploads; a small gzip is not permission to inflate without bound.
export const MAX_CAREER_BYTES=256*1024*1024;
export const canArchive=()=>typeof CompressionStream!=="undefined" &&
  typeof DecompressionStream!=="undefined" && typeof Blob.prototype.stream==="function";

export async function compressedCareer(game:Game){
  const raw=new Blob([JSON.stringify(game)],{type:"application/json"});
  if(raw.size>MAX_CAREER_BYTES)throw new RangeError("256 MiB");
  const zipped=raw.stream().pipeThrough(new CompressionStream("gzip"));
  const blob=await new Response(zipped).blob();
  return blob.slice(0,blob.size,"application/gzip");
}

export async function readCareerFile(file:Blob,limit=MAX_CAREER_BYTES):Promise<unknown>{
  if(file.size>limit)throw new RangeError("256 MiB");
  const header=new Uint8Array(await file.slice(0,2).arrayBuffer());
  if(header[0]!==31||header[1]!==139)return JSON.parse(await file.text());
  if(typeof DecompressionStream==="undefined")throw new Error("GZIP");
  const reader=file.stream().pipeThrough(new DecompressionStream("gzip")).getReader();
  const decoder=new TextDecoder("utf-8",{fatal:true});
  const parts:string[]=[];
  let size=0;
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>limit){
        await reader.cancel().catch(()=>{});
        throw new RangeError("256 MiB");
      }
      parts.push(decoder.decode(value,{stream:true}));
    }
    parts.push(decoder.decode());
    return JSON.parse(parts.join(""));
  }finally{reader.releaseLock()}
}
