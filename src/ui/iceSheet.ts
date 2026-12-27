import * as THREE from "three";
import {asset,mounted} from "./contentLibrary";

const width=4096,height=1772;
export async function readSurface(id:string,signal:AbortSignal){
  if(!mounted("Ice")||typeof DecompressionStream==="undefined")return;
  const response=await fetch(asset("Ice",id+".bin"),{signal});
  if(!response.ok||!response.body)return;
  const stream=response.body.pipeThrough(new DecompressionStream("deflate")).getReader();
  const data=new Uint8Array(width*height*2);
  let at=0;
  while(true){
    const chunk=await stream.read();
    if(chunk.done)break;
    if(at+chunk.value.length>data.length){await stream.cancel();return;}
    data.set(chunk.value,at);
    at+=chunk.value.length;
  }
  if(at!==data.length||signal.aborted)return;
  const texture=new THREE.DataTexture(data,width,height,THREE.RGFormat);
  texture.name="Edge wear · "+id;
  texture.generateMipmaps=true;
  texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.magFilter=THREE.LinearFilter;
  texture.anisotropy=4;
  texture.needsUpdate=true;
  return texture;
}
