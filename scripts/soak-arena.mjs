// Long running desktop content test. Use preview-packs.py's loopback URL.
// No career data is written to the user's WebView profile.
import {createRequire} from "node:module";
import {writeFileSync,appendFileSync,mkdirSync} from "node:fs";
import {join} from "node:path";
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH??'playwright');
const [url,output,matchCount='3',quality='high',mode='4',home='TOR',away='MTL']=process.argv.slice(2);
mkdirSync(output,{recursive:true});
const log=data=>appendFileSync(join(output,'run.jsonl'),JSON.stringify({time:new Date().toISOString(),...data})+'\n');
const browser=await chromium.launch({channel:process.env.PW_CHANNEL,args:["--ignore-gpu-blocklist","--enable-gpu","--enable-precise-memory-info"]});
const errors=[];
try {
 const page=await browser.newPage({viewport:{width:Number(process.env.RENDER_W)||1920,height:Number(process.env.RENDER_H)||1080}});
 const error=s=>{if(errors.length<25)log({error:s.slice(0,800)});errors.push(s.slice(0,96))};
 page.on("pageerror",e=>error(e.stack??e.message));
 page.on('console',e=>{if(e.type()==='error'||/WebGL.*lost|Shader Error/i.test(e.text()))error(e.text())});
 page.on('response',r=>{if(!r.ok()&&r.url().startsWith(url))error(r.status()+' '+r.url())});
 const session=await page.context().newCDPSession(page);
 await session.send("Performance.enable");
 await page.addInitScript(q=>{
  localStorage.setItem("nhl.arena.quality",q);
  window.__hmMotionProbe={};
  localStorage.setItem("nhlm27-audio",JSON.stringify({music:false,sound:true,volume:.28}));
  let frame=-1,prev=0;
  window.sample={frames:0,ms:0,stalls:0,peak:0,shot:{},shotMs:{},bad:0,contextLost:0,sounds:0};
  const intervals=[];
  window.arenaTimings=()=>{
    const t=intervals.splice(0).sort((a,b)=>a-b);
    const percentile=q=>t[Math.min(t.length-1,Math.floor(t.length*q))];
    return {n:t.length,fps:1000*t.length/t.reduce((sum,v)=>sum+v,0),
      p50:percentile(.5),p95:percentile(.95),p99:percentile(.99),long:t.filter(d=>d>50.2).length};
  };
  window.addEventListener("webglcontextlost",()=>window.sample.contextLost++,true);
  const original=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(...args){
    if(this.buffer?.length>0)window.sample.sounds++;
    return original.apply(this,args);
  };
  function sample(t){
    const a=window.__arena3d,r=window.sample;
    if(a?.renders!==frame && a?.dressedOnIce>=10){
      if(prev && t>prev && frame+1===a.renders) {
        const d=t-prev;r.frames++;r.ms+=d;r.peak=Math.max(r.peak,d);
        if(d>100)r.stalls++;
        intervals.push(d);
        r.shot[a.shot]=(r.shot[a.shot]||0)+1;
        r.shotMs[a.shot]=(r.shotMs[a.shot]||0)+d;
        if(!Number.isFinite(a.puckX+a.puckY+a.puckZ))r.bad++;
      }
      prev=t;frame=a.renders;
    }else prev=0;
    requestAnimationFrame(sample)
  }
  requestAnimationFrame(sample);
 },quality);
 const address=url+"/?demo=broadcast&home="+home+"&away="+away+"&lang=en";
 await page.goto(address,{waitUntil:"domcontentloaded"});
 for(let i=0;i<Number(matchCount);i++){
   const camera=process.env.CAMERA??['broadcast','stands','close'][i%3];
   const start=Date.now();
   await page.locator(".kg-choice").click();
   await page.locator(".kg-options button").nth(Number(mode)-1).click();
   await page.locator("footer .kg-primary").click();
   let lastTick=-1,stale=0,steps=0,current='init',changes=0;
   let snapAt=0,nextReport=0,ready=0,raw;
   log({begin:i,quality,mode,camera,home,away});
   while(true){
     await page.waitForTimeout(1000);
     const state=await page.evaluate(()=>{
       const el=document.querySelector(".keygame");
       return {phase:el?.dataset.phase,tick:Number(el?.dataset.tick),score:el?.dataset.score,
         clock:document.querySelector(".kg-score span")?.textContent,
         camera:document.querySelector("footer select[aria-label=Camera]")?.value,
         state:window.__arena3d,marks:{...window.sample},moves:window.__hmMotionProbe,control:document.querySelector('footer .kg-primary')?.textContent,
         heap:Math.ceil((performance.memory?.usedJSHeapSize??0)/1048576)}
     });
     raw=state;
     const {tick,phase,marks}=state;
     if(phase!==current){current=phase;changes++}
     if(phase==='ice'&&state.camera&&state.camera!==camera)await page.locator('footer select[aria-label=Camera]').selectOption(camera,{timeout:1600}).catch(()=>{});
     if(!ready && phase==='ice')ready=Date.now()-start;
     if(phase==='break')await page.locator('footer .kg-primary').click({timeout:2000}).catch(()=>{});
     if(!process.env.NO_SCREENSHOTS&&phase==='ice'&&steps>=snapAt){
       await page.screenshot({path:join(output,i+'-'+tick+'.jpg'),quality:92,timeout:9500});
       snapAt+=180
     }
     if(steps>=nextReport || phase==='final' || stale===30){
       log({i,steps,changes,ready,...state});
       nextReport+=60;
     }
     if(phase==='final')break;
     if(tick!==lastTick){lastTick=tick;stale=0}
     else stale++;
     if(stale>95||marks.contextLost||marks.bad||errors.length>24||steps>4400)throw Error('Arena stall or error '+JSON.stringify(state));
     steps++;
   }
   await page.screenshot({path:join(output,i+'-end.png')});
   const active=await page.evaluate(()=>window.hmPacks);
   if(active?.includes('Motion')&&(!raw.moves?.stride||!raw.moves?.pass))
     throw Error('Missing motion on live skaters '+JSON.stringify(raw.moves));
   if(active?.includes('Sound')&&!raw.marks?.sounds)throw Error('Missing arena sound');
   const stats=(await session.send("Performance.getMetrics")).metrics;
   const metrics=Object.fromEntries(stats.filter(m=>['Documents','Nodes','JSHeapUsedSize','TaskDuration'].includes(m.name)).map(m=>[m.name,m.value]));
   const timings=await page.evaluate(()=>window.arenaTimings());
   log({complete:i,ready,quality,elapsed:Date.now()-start,frame:raw.marks.frames,metrics,timings,errors:errors.length});
   if(i+1<Number(matchCount)){
     await page.evaluate(()=>{
       for(const key of Object.keys(window.__hmMotionProbe))delete window.__hmMotionProbe[key];
       const s=window.sample;
       s.frames=s.ms=s.peak=s.sounds=s.stalls=0;
       s.shot={};s.shotMs={};
     });
     await page.locator("footer .kg-primary").click();
     await page.waitForFunction(()=>document.querySelector(".keygame")?.dataset.tick==="0");
   }
 }
 writeFileSync(join(output,'errors.json'),JSON.stringify(errors));
 if(errors.length)throw Error(errors[0]);
} finally {await browser.close()}
