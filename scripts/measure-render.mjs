// Sample JavaScript hotspots and count graphics submissions during live frames.
// Launch with the packed preview, not the development server.
import {createRequire} from "node:module";
import fs from "node:fs";
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH??'playwright');
const [url,output,camera='broadcast']=process.argv.slice(2);
const browser=await chromium.launch({channel:process.env.PW_CHANNEL,args:['--enable-gpu','--ignore-gpu-blocklist']});
try {
 const page=await browser.newPage({viewport:{width:1920,height:1080}});
 page.on("pageerror",e=>console.error(e.message));
 page.on("console",e=>{if(e.type()==='error')console.error(e.text().slice(0,320))});
 await page.addInitScript(()=>{
   localStorage.setItem('nhl.arena.quality','high');
   localStorage.setItem('nhlm27-audio',JSON.stringify({music:false,sound:true,volume:.28}));
   window.workload={calls:0,triangles:0,updates:0,uniforms:0,instances:0,texture:0,voices:0,clips:[]};
   const v=window.workload;
   for (const key of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced","texImage2D","texSubImage2D","bufferSubData","uniformMatrix4fv"]){
     const old=WebGL2RenderingContext.prototype[key];
     WebGL2RenderingContext.prototype[key]=function(...args){
       if(key.startsWith("draw")){
         const instances=key.endsWith("Instanced")?args.at(-1):1;
         v.calls++;v.instances+=instances;
         v.triangles+=(key.startsWith("drawArrays")?args[2]:args[1])*instances/3;
       }else if(key.startsWith('tex'))v.texture++;
       else if(key.startsWith('uniform'))v.uniforms++;
       else v.updates++;
       return old.apply(this,args);
     }
   }
   const start=AudioBufferSourceNode.prototype.start;
   AudioBufferSourceNode.prototype.start=function(...args){
      v.voices++;
      if(this.buffer&&v.clips.length<72)v.clips.push(this.buffer.length);
      return start.apply(this,args);
   };
 });
 await page.goto(url+"/?demo=broadcast&home=TOR&away=MTL&lang=en",{waitUntil:"domcontentloaded"});
 await page.locator(".kg-choice").click();
 await page.locator(".kg-options button").nth(3).click();
 await page.locator("footer .kg-primary").click();
 await page.waitForFunction(()=>window.__arena3d?.renders>25,undefined,{timeout:100000});
 await page.locator("footer select").first().selectOption(camera,{timeout:7500});
 const metrics=()=>page.evaluate(()=>({...window.workload,renders:window.__arena3d.renders}));
 const client=await page.context().newCDPSession(page);
 await client.send('Profiler.enable');await client.send('Profiler.setSamplingInterval',{interval:500});
 const initial=await metrics();
 await client.send('Profiler.start');
 await page.waitForFunction(n=>window.__arena3d.renders>=n,initial.renders+600,{timeout:175000});
 const {profile}=await client.send('Profiler.stop');
 const final=await metrics();
 fs.writeFileSync(output+'.cpuprofile',JSON.stringify(profile));
 const frames=final.renders-initial.renders;
 const draw={};
 for(let k in initial)if(k!=='clips'&&k!=='renders')draw[k]=Math.round((final[k]-initial[k])*10/frames)/10;
 const entries=profile.nodes.sort((a,b)=>b.hitCount-a.hitCount);
 const samples=profile.samples.length;
 console.log(JSON.stringify({draw,voices:final.voices,clips:[...new Set(final.clips)].slice(-25)}));
 const grouping={};
 for(let {callFrame:f,hitCount:c} of entries){
    const who=f.functionName||"anonymous";
    grouping[who]=(grouping[who]||0)+c;
 }
 console.log(Object.entries(grouping).sort((a,b)=>b[1]-a[1]).slice(0,28).map(([k,c])=>k+" "+(100*c/samples).toFixed(1)).join(", "));
}finally{await browser.close()}
