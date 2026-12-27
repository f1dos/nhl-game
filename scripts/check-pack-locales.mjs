import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join} from 'node:path';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH??'playwright');
const [url,out]=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.PW_CHANNEL});
const page=await browser.newPage({viewport:{width:940,height:620}});
const labels=fs.readFileSync("src/ui/ResourceSettings.tsx","utf8");
const tokens=[...labels.split("const options")[0].matchAll(/^ (\w\w):"([^|]+)\|/gm)];
const issues=[];
page.on("pageerror",e=>issues.push(e.message));
await page.route("**/*",route=>route.request().url().startsWith(url)?route.continue():route.abort());
await page.addInitScript(()=>{
 const lang=new URL(location.href).searchParams.get("testLanguage");
 if(lang)localStorage.setItem("nhlm27-language",lang);
 const webview=new EventTarget();
 webview.postMessage=cmd=>{
   if(cmd==="check-packs"){
     const data={kind:"packs",errors:[],percent:100};
     setTimeout(()=>webview.dispatchEvent(new MessageEvent("message",{data})),100);
   }
 };
 Object.defineProperty(window.chrome,"webview",{value:webview});
});
try {
 assert.equal(tokens.length,15);
 for(const [,lang,expected] of tokens){
   await page.goto(url+"/?testLanguage="+lang,{waitUntil:"domcontentloaded"});
   await page.locator('.menu-option[aria-controls="lobby-settings"]').click();
   await page.locator('.pack-expander').click();
   await page.waitForTimeout(330);
   const name=await page.locator('.pack-expander strong').textContent();
   if(name!==expected)issues.push([lang,expected,name]);
   const files=await page.locator('.pack-list small').allTextContents();
   assert.deepEqual(files,["Gear.hmp","Motion.hmp","Sound.hmp","Rinks.hmp","History.hmp","Alumni.hmp","Media.hmp"]);
   const bottom=await page.locator('.menu-panel').evaluate(e=>e.getBoundingClientRect().bottom);
   if(bottom>620)issues.push([lang,"panel exceeds minimum height",bottom]);
   const panel=page.locator('.lobby-settings');
   const point=await panel.evaluate(e=>[e.scrollWidth,e.clientWidth]);
   if(point[0]>point[1]+1)issues.push([lang,"width",point]);
   const check=page.locator('.pack-check button');
   const msg=await check.innerText();
   await check.click();
   await page.waitForFunction(()=>document.querySelector('.pack-check [role=status]')?.innerText.length>0);
   if(["ru","zh","pt"].includes(lang))await page.screenshot({path:join(out,lang+"-packs.png")});
   console.log(lang,name,msg,point);
 }
 assert.deepEqual(issues,[]);
}finally {await browser.close()}
