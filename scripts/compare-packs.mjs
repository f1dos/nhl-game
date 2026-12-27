// Reproducible, identical camera, equipment and motion timing on both builds.
import {createRequire} from "node:module";
import fs from "node:fs";
import assert from "node:assert/strict";
import {join} from "node:path";
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH??'playwright');
const [before,after,out,limit]=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.PW_CHANNEL,args:["--ignore-gpu-blocklist","--enable-gpu"]});
const errors=[];
try {
 const p=await browser.newPage({viewport:{width:1250,height:1120}});
 await p.route("**/*",route=>route.request().url().startsWith("http://127.0.0.1:")?route.continue():route.abort());
 p.on("pageerror",e=>errors.push(e.message));
 p.on("console",e=>{if(/Shader Error|GL_INVALID|context lost|WebGL: INVALID|Shader Info Log/i.test(e.text())){errors.push(e.text().slice(-440));console.log(e.text().slice(-1000))}});
 p.on('response',r=>{if(!r.ok()&&r.url().includes('127.0.0.1'))errors.push(r.status()+' '+r.url())});
 const plans=[
   ['goalie','BOS','pose',.86],['goalie','TOR','low-cover',.59],['front','NYR','skate',.69],
   ['side','ANA','wrist',.6],['faceoff','TOR','pose',.93],['goalie','MTL','rebound-left',.65]
 ];
 for(const [view,club,motion,time] of plans.slice(0,Number(limit)||plans.length)){
   for(const port of [before,after]){
     const id=(port===before?'before':'after')+'-'+club+'-'+view;
     await p.goto('http://127.0.0.1:'+port+'/?demo=models&build=medium&view='+view+'&club='+club+'&motion='+motion+'&sample='+time,{waitUntil:"networkidle",timeout:120000});
     await p.waitForFunction(()=>window.__ready&&window.__fps&&document.querySelector('.model-studio canvas'),null,{timeout:85000});
     await p.evaluate(()=>new Promise(r=>{let n=26;function loop(){if(!--n)r();else requestAnimationFrame(loop)}loop()}));
     await p.locator('.model-studio canvas').first().screenshot({path:join(out,id+'.png'),timeout:60000});
     const details=await p.locator('.model-studio output').first().textContent();
     console.log(id,details,errors.length);
   }
 }
 assert.deepEqual(errors,[]);
} finally {await browser.close()}
