// Usage: HM27_PACKS points to a directory of unpacked desktop packs.
// Set PLAYWRIGHT_PATH or install playwright. Run from the repository root:
// node scripts/fps-full-match.mjs [output-directory]
// The normal match UI skips neutral play. Present every single sample here,
// in sequence and at the same 100 ms/step and 1x playback as KeyMatch.
// No renderer or simulation methods are patched. Takes a full game to run.
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {build,preview} from "vite";
const folder=process.argv[2] ? path.resolve(process.argv[2]) : fs.mkdtempSync(path.join(tmpdir(),"hm27-frames-"));
fs.mkdirSync(folder,{recursive:true});
console.log("Output",folder);
const file=n=>path.resolve(folder,n);
const require=createRequire(path.join(process.cwd(),'package.json'));
const {chromium}=require(process.env.PLAYWRIGHT_PATH??"playwright");
const lib=process.env.HM27_PACKS&&path.resolve(process.env.HM27_PACKS);
if(!lib||!fs.existsSync(lib))throw Error("Set HM27_PACKS to the directory of unpacked resource packs.");
if(fs.existsSync(file("full-fps.csv")))throw Error("Output already contains a match. Choose another directory.");
const tempBase=path.resolve(tmpdir());
const outDir=fs.mkdtempSync(path.join(tempBase,"hm27-fps-"));
const packs=/^\/(gear|motion|rinks|ice|media|history|alumni|sound)\//i;
await build({root:process.cwd(),logLevel:"error",build:{outDir,emptyOutDir:true,rollupOptions:{input:path.resolve('key-plays.html')}},
  plugins:[{name:"full-match",enforce:'pre',transform(code,id){
    if(id.endsWith('/src/preview.tsx'))return 'import "../scripts/full-match-view.jsx"';
  }}]});
const server=await preview({root:process.cwd(),build:{outDir},preview:{host:"127.0.0.1",port:18775},plugins:[{
  name:'pack-host',configurePreviewServer(dev){
    dev.middlewares.use((req,res,next)=>{
      let url;
      try {url=decodeURIComponent(req.url.split('?')[0])}catch{return next()}
      if(packs.test(url)&&!url.includes("..")&&!url.includes("\\")){
        const loc=path.resolve(lib,url.slice(1));
        if(loc.startsWith(lib+path.sep)&&fs.existsSync(loc)&&fs.statSync(loc).isFile()){
          res.setHeader("Content-Type",({'.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.json':'application/json','.ogg':'audio/ogg','.wav':'audio/wav'})[path.extname(loc)]||"application/octet-stream");
          return fs.createReadStream(loc).pipe(res);
        }
      }
      next();
    })
  }
}]});
const host=server.resolvedUrls.local[0];
const browser=await chromium.launch({channel:process.env.PW_CHANNEL??'chrome',executablePath:process.env.CHROMIUM_PATH,args:['--ignore-gpu-blocklist','--enable-gpu','--disable-background-timer-throttling','--disable-renderer-backgrounding','--autoplay-policy=no-user-gesture-required']});
const page=await browser.newPage({viewport:{width:1920,height:1080}});
const errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.log("JS ERROR",e.stack?.slice(0,600))});
page.on("console",m=>{if(m.type()==='error')console.log(m.text().slice(0,620))});
let failed=0;
page.on("response",r=>{if(r.status()>=400&&failed++<5)console.log(r.status(),r.url())});
await page.route('**/*',r=>r.request().url().startsWith(host)||r.request().url().startsWith('blob:')?r.continue():r.abort());
try{
  console.log(new Date(),host);
  await page.goto(host+'key-plays.html',{waitUntil:'domcontentloaded'});
  // Activate arena audio without opening the graphics selector.
  await page.mouse.click(320,130);
  await page.waitForFunction(()=>window.bench?.hardware||window.bench?.failure,null,{timeout:205000});
  const csv=file("full-fps.csv"), report=file("endurance.json");
  fs.writeFileSync(csv,'elapsed_ms,ms,period,seq,clock_s,shot,players,outcome,phase,offscreen_players,offscreen_officials\n');
  let old=0,retries=0;
  for(;;){
    const {frames,...b}=await page.evaluate(()=>{let b=window.bench;const q=b.frames;b.frames=[];return {...b,frames:q}});
    if(!old)console.log(b.hardware);
    if(b.failure)throw Error(b.failure);
    if(frames.length)fs.appendFileSync(csv,frames.map(row=>row.join(',')+'\n').join(''));
    b.fps=b.n*1000/b.t;b.errors=errors;b.failed=failed;
    if(old===b.n)retries++;else retries=0;
    if(retries>=6)throw Error('Stalled');
    fs.writeFileSync(report,JSON.stringify(b,null,2));
    console.log(new Date().toISOString(),b.seq,b.period,b.time,b.score,b.shots,(b.t*.001).toFixed(2),b.fps.toFixed(2),b.n,b.skips,b.done);
    if(b.done){
      const samples=fs.readFileSync(csv,'utf8').trim().split('\n').slice(1)
        .map(row=>Number(row.split(',')[1])).sort((a,b)=>a-b);
      if(samples.length!==b.n || b.skips!==0 || errors.length>0 || b.hardware[0]!==1920 || b.hardware[1]!==1080)throw Error('Incomplete or invalid frame run');
      const tail=samples.slice(-Math.ceil(samples.length/100));
      console.log({fps:b.fps,p95ms:samples[Math.ceil(samples.length*.95)-1],
        onePercentLow:1000*tail.length/tail.reduce((s,n)=>s+n,0)});
      break;
    }
    old=b.n;
    await page.waitForTimeout(10000);
  }
}finally{
  await browser.close();await server.close();
  if(path.dirname(outDir)===tempBase && path.basename(outDir).startsWith("hm27-fps-"))
    fs.rmSync(outDir,{recursive:true,force:true});
}
