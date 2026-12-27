// Measure actual moving arena frames, ignoring tactical simulation intervals.
import { createRequire } from "node:module";
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH??'playwright');
const [base="http://localhost:5173",query="?demo=broadcast&home=TOR&away=MTL&lang=en"]=process.argv.slice(2);
const browser=await chromium.launch({ channel:process.env.PW_CHANNEL,executablePath:process.env.CHROMIUM_PATH,
 args:["--ignore-gpu-blocklist","--enable-gpu",...(process.env.SOFTWARE_GL?["--use-angle=swiftshader","--enable-unsafe-swiftshader"]:[])]});
try {
 const page=await browser.newPage({viewport:{width:1920,height:1080}});
 page.on("pageerror",e=>console.error(e.message));
 page.on("console",m=>{if(m.type()==="error") console.error(m.text().slice(0,2000))});
 await page.addInitScript(q=>localStorage.setItem("nhl.arena.quality",q),process.env.QUALITY||"high");
 await page.goto(base+"/"+query,{waitUntil:"domcontentloaded"});
 await page.locator(".kg-choice").click();
 await page.locator(".kg-options button").nth(3).click();
 await page.locator("footer .kg-primary").click();
 await page.waitForFunction(()=>window.__arena3d?.renders>25,undefined,{timeout:100000});
 const gpu=await page.evaluate(()=>{const gl=document.createElement("canvas").getContext("webgl2"),info=gl.getExtension("WEBGL_debug_renderer_info");return info&&gl.getParameter(info.UNMASKED_RENDERER_WEBGL)});
 if(process.env.CAMERA) await page.locator("footer select").first().selectOption(process.env.CAMERA,{timeout:7500});
 const live=await page.evaluate(n=>new Promise((resolve,reject)=>{
  const frames=[],shots={};let prev=0,frame=-1;const start=performance.now();
  function sample(t){
    if(t-start>115000)return reject(Error("Not enough frames "+frames.length));
    const a=window.__arena3d;
    if(a?.renders!==frame && a?.dressedOnIce>=10){
      if(prev && t>prev && frame+1===a.renders) {frames.push(t-prev);shots[a.shot]=(shots[a.shot]||0)+1;}
      prev=t;frame=a.renders;
    }else prev=0;
    if(frames.length<n)requestAnimationFrame(sample);
    else {frames.sort((a,b)=>a-b);resolve({fps:+(1000*n/frames.reduce((a,b)=>a+b)).toFixed(2),n,p95:frames[Math.floor(n*.95)],shots})}
  }requestAnimationFrame(sample);
 }),Number(process.env.FPS_SAMPLES)||330);
 console.log(JSON.stringify({gpu,live,state:await page.evaluate(()=>window.__arena3d)}));
 if(process.env.MATCH_SCREENSHOT)await page.screenshot({path:process.env.MATCH_SCREENSHOT});
}finally{await browser.close()}
