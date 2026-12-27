// Run against scripts/preview-packs.py. No external traffic or user profile.
import {createRequire} from "node:module";
import fs from "node:fs";
import assert from "node:assert/strict";
import {join} from "node:path";
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH??'playwright');
const [url,lib,out,selection='sample',cycles='1']=process.argv.slice(2);
const clubs=JSON.parse(fs.readFileSync(join(lib,"clubs.json"),"utf8"));
const teams=selection==='sample'?clubs.filter(c=>clubs.find(t=>t.league===c.league)===c):
  selection==='nhl'?clubs.filter(c=>c.league==='NHL'):clubs.filter(c=>selection.split(',').includes(c.id));
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.PW_CHANNEL,args:["--ignore-gpu-blocklist","--enable-gpu","--enable-precise-memory-info"]});
const results=[];
try {
 const pg=await browser.newPage({viewport:{width:1600,height:900}});
 await pg.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
 pg.setDefaultTimeout(90000);
 const errors=[],paths=new Set();
 pg.on("pageerror",e=>errors.push(e.message));
 pg.on("console",e=>{if(/Shader Error|GL_INVALID|context lost/i.test(e.text()))errors.push(e.text().slice(-270))});
 pg.on("response",r=>{if(!r.url().startsWith(url))return;const p=new URL(r.url()).pathname;paths.add(p);if(!r.ok())errors.push(r.status()+" "+p)});
 await pg.addInitScript(()=>{
   localStorage.setItem("nhl.arena.quality","high");
   window.__hmMotionProbe={};
   localStorage.setItem("nhlm27-audio",JSON.stringify({music:false,sound:true,volume:.28}));
   window.tour={sounds:0,lost:false,sheets:0};
   // A successful HTTP load is insufficient. Verify the decompressed home
   // surface actually reached the WebGL renderer at its full resolution.
   const gl2=WebGL2RenderingContext.prototype,store=gl2.texStorage2D;
   gl2.texStorage2D=function(target,levels,format,width,height){
     if(format===this.RG8&&width===4096&&height===1772)window.tour.sheets++;
     return store.apply(this,arguments);
   };
   window.addEventListener("webglcontextlost",()=>window.tour.lost=true,true);
   const start=AudioBufferSourceNode.prototype.start;
   AudioBufferSourceNode.prototype.start=function(...args){
     if(this.buffer?.length>0)window.tour.sounds++;
     return start.apply(this,args);
   };
 });
 const cdp=await pg.context().newCDPSession(pg);
 await cdp.send('Performance.enable');
 for(let n=0;n<Number(cycles);n++)for(const c of teams){
   const other=clubs.find(t=>t.league===c.league&&t.id!==c.id);
   console.log("enter",c.id,c.league);
   errors.length=0;paths.clear();
   const t0=Date.now();
   await pg.goto(url+"/?demo=broadcast&home="+c.id+"&away="+other.id+"&lang=en",{waitUntil:"domcontentloaded"});
   await pg.locator(".kg-choice").click();
   await pg.locator(".kg-options button").nth(3).click();
   await pg.locator("footer .kg-primary").click();
   if(n===0&&["TOR","BOS","NNT","FLY"].includes(c.id)){
     try{
       await pg.waitForFunction(()=>document.querySelector(".al-room canvas:not([hidden])")?.width>1400,null,{timeout:15000});
       await pg.screenshot({path:join(out,c.id+"-entrance.jpg"),quality:96});
     }catch{}
   }
   await pg.waitForFunction(()=>window.__arena3d?.renders>=36,undefined,{timeout:185000});
   const info=await pg.evaluate(()=>({packs:window.hmPacks,stats:window.__arena3d,sounds:window.tour.sounds,sheets:window.tour.sheets,lost:window.tour.lost,moves:window.__hmMotionProbe}));
   for(const [pack,files] of Object.entries({
     Ice:[c.id+'.bin'],
     Rinks:[c.id+'-ice.jpg',c.id+'-led.png'],
     Sound:["horn-"+c.id+".wav","seats.wav","carve.wav","draw.wav"],Gear:["interlock.png","shell.png","complexion.png","keeper/"+c.id+".png","keeper/"+other.id+".png"],
     Motion:["movements.bin","clips.json"]
   })){
     for(const file of files)if(paths.has('/'+pack.toLowerCase()+'/'+file)!==info.packs.includes(pack))errors.push('unexpected resource state '+file);
   }
   // The live locker uses a neutral frame, cloth IDs and print coordinates.
   // An old per-team photograph would reintroduce the fixed roster and gear.
   if(info.packs.includes('Rinks')){
     for(const layer of ["dressing-ids-","dressing-print-"]){
       if(!Array.from(paths).some(path=>path.startsWith("/assets/"+layer)&&path.endsWith(".png")))
         errors.push("missing locker layer "+layer);
     }
   }
   if(paths.has('/rinks/'+c.id+'-room.webp'))errors.push("static locker photograph loaded");
   if(info.packs.includes('Ice')&&info.sheets<1)errors.push('missing full-rink surface on GPU');
   if(!info.stats.reflections||info.stats.dressedOnIce<10||info.lost)errors.push('incomplete scene');
   if(info.packs.includes('Motion')&&!Object.keys(info.moves).some(k=>k!=="bench"))errors.push('no movement on ice');
   if(n===0&&["TOR","BOS","NNT","FLY"].includes(c.id))await pg.screenshot({path:join(out,c.id+"-arena.jpg"),quality:96});
   await cdp.send('HeapProfiler.collectGarbage');
   const metrics=Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
   const result={home:c.id,league:c.league,ms:Date.now()-t0,heapMB:Math.round(metrics.JSHeapUsedSize/1048576),documents:metrics.Documents,
     sounds:info.sounds,sheets:info.sheets,moves:info.moves,geometries:info.stats.geometries,textures:info.stats.textures,errors:errors.slice()};
   fs.appendFileSync(join(out,"run.jsonl"),JSON.stringify(result)+"\n");
   results.push(result);
   console.log(JSON.stringify(result));
 }
 assert.ok(teams.length>0);
 assert.deepEqual(results.flatMap(r=>r.errors),[]);
} finally {await browser.close()}

