import fs from 'node:fs';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH??'playwright');
const [url,save,out,library]=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.PW_CHANNEL});
const pg=await browser.newPage({viewport:{width:1512,height:974}});
pg.setDefaultTimeout(27000);
const errors=[];
const missing=new Set();
const images=JSON.parse(fs.readFileSync(join(library,'Media','directory.json'),'utf8'));
const cover=async(route)=>{
 const src=route.request().url();
 if(src.startsWith(url))return route.continue();
 if(images[src]){
   const file=join(library,'Media',images[src].slice('media/'.length));
   return route.fulfill({path:file});
 }
 missing.add(new URL(src).hostname);return route.abort();
};
await pg.route("**/*",cover);
pg.on('pageerror',e=>{errors.push(e.message);console.log('ERROR',e.message.slice(0,200))});
pg.on("response",r=>{if(r.url().startsWith(url)&&!r.ok())errors.push(r.status()+" "+r.url())});
const shot=async(tag,target)=>{await pg.waitForTimeout(300);await pg.locator(target).first().screenshot({path:join(out,tag+'.png')})};
const nav=name=>pg.locator('.sidebar nav button').filter({hasText:name}).first().click();
const tab=n=>pg.locator('.leg-inside .leg-nav').first().locator("button").nth(n).click();
try{
 await pg.goto(url);
 await pg.locator('.menu-option.primary').waitFor();
 await pg.locator('.menu-option[aria-controls="lobby-settings"]').click();
 await pg.locator('.pack-expander').click();
 await pg.locator('.pack-list').waitFor();
 await shot("preference-packs",".menu-panel");
 await pg.setViewportSize({width:940,height:620});
 await pg.locator('.pack-list').getByRole('switch').last().scrollIntoViewIfNeeded();
 assert.ok(await pg.locator('.lobby-settings').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
 await pg.locator('.pack-expander').click();
 await pg.setViewportSize({width:1512,height:974});
 await pg.locator('.panel-back').click();
 const g=JSON.parse(fs.readFileSync(save,'utf8'));
 g.language="en";g.id="isolated-migration-test";
 const game=await pg.evaluate(d=>new Promise((res,rej)=>{
    localStorage.setItem('nhlm27-last',d.id);localStorage.setItem('nhlm27-language',d.language);
    const req=indexedDB.open("nhlm27",1);req.onsuccess=()=>{const tr=req.result.transaction("careers","readwrite");
    tr.objectStore("careers").put(d);tr.oncomplete=()=>{req.result.close();res([d.user,d.year,d.teams.length])};tr.onerror=rej};
 }),g);
 async function resume(){
    await pg.reload();await pg.locator('.resume-career').click();
    await pg.locator(".sidebar nav").waitFor();
 }
 await resume();
 console.log("loaded",game);
 await nav("NHL clubs");
 await pg.locator('.cc-kit-open').click();
 const preview=pg.locator('dialog.kit-studio[open]');
 const uniform=async(tag)=>{
   await pg.locator('.kit-viewport[aria-busy=false] canvas').waitFor({timeout:80000});
   await pg.waitForTimeout(800);
   await shot(tag,".kit-studio");
 };
 await uniform("kit-home");
 await preview.locator('[name=name]').fill('Manager');
 await preview.locator('[name=number]').fill('45');
 await preview.locator('form button').click();
 await uniform("kit-back");
 await preview.locator('.kit-angles button').first().click();
 await preview.locator('.kit-choice').first().getByRole('button').last().click();
 await preview.locator('.kit-choice').last().getByRole('button').last().click();
 await uniform("kit-away");
 await preview.locator('.kit-angles button').last().click();
 await uniform("kit-detail");
 await pg.keyboard.press("Escape");
 await preview.waitFor({state:"detached"});
 assert.equal(await pg.locator('.kit-viewport canvas').count(),0);
 await pg.locator('.cc-venue-open').click();
 const room=pg.locator('dialog.cc-venue-modal[open]');
 await room.waitFor();
 await pg.waitForFunction(()=>document.querySelector('.cc-venue-modal img')?.naturalWidth>=1600);
 await shot("home","dialog.cc-venue-modal");
 const booth=room.locator(".hm-room-switch");
 const hasBooth=await booth.count();
 if(hasBooth){
   await booth.click();
   await pg.waitForFunction(()=>document.querySelector('.hm-bays img')?.naturalWidth>=1500);
   const selector=room.locator(".hm-locker-team select");
   const first=await selector.inputValue();
   await room.locator('.hm-bays button').last().click();
   assert.notEqual(await selector.inputValue(),first);
   await pg.keyboard.press('ArrowLeft');
   assert.equal(await selector.inputValue(),first);
   await shot("locker","dialog.cc-venue-modal");
   await pg.setViewportSize({width:940,height:620});
   await selector.selectOption({index:3});
   await pg.waitForTimeout(300);
   assert.equal(await room.evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);
   await shot("locker-small","dialog.cc-venue-modal");
   await pg.setViewportSize({width:1512,height:974});
   await booth.click();
 }
 const listen=room.locator('button[aria-pressed]:not(.hm-room-switch)');
 if(await listen.count()){
   await listen.click();
   await pg.waitForFunction(()=>document.querySelector('.cc-venue-modal audio')?.currentTime>0);
 }
 await pg.keyboard.press("Escape");
 await room.waitFor({state:'detached'});
 if(hasBooth){
   await pg.locator('.cc-venue-open').click();
   await room.waitFor();
   await pg.waitForFunction(()=>document.querySelector('.hm-locker-map button'));
   const locker=room.locator('.hm-locker-map button').nth(3);
   const name=await locker.getAttribute('aria-label');
   await locker.hover();
   await shot('locker-hover','dialog.cc-venue-modal');
   await locker.click();
   const occupant=await room.locator('.hm-locker-id strong').innerText();
   assert.ok(name.endsWith(occupant));
   await room.locator('.hm-meeting').click();
   await room.waitFor({state:'detached'});
   const meeting=pg.locator('.conversation-window');
   await meeting.waitFor();
   assert.ok((await meeting.innerText()).toLowerCase().includes(occupant.split(' ').pop().toLowerCase()));
   await shot("private-meeting",".conversation-window");
   await meeting.locator('button[aria-label="Back"]').first().click();
   await meeting.waitFor({state:'detached'});
 }
 await nav("Career history");
 await pg.locator(".leg-toggle").click();
 await pg.locator(".leg-roster button").first().waitFor();
 assert.equal(await pg.locator(".leg-nav select option").count(),108);
 await shot("archive",".leg-archive");
 const year=pg.locator(".leg-nav select");
 await year.selectOption("1997");
 await pg.locator(".leg-champ").filter({hasText:"Detroit"}).click();
 await pg.locator(".leg-roster button").filter({hasText:"Lidstrom"}).click();
 await pg.locator(".leg-player").filter({hasText:"Lidstrom"}).waitFor();
 await tab(1);
 assert.equal(await pg.locator(".leg-series").count(),15);
 await shot("playoffs",".leg-archive");
 await tab(2);
 assert.ok(await pg.locator(".leg-franchise tr").count()>60);
 await tab(3);
 await pg.locator(".leg-controls input").fill("Lemaire");
 const coach=pg.locator(".leg-scroll tr").filter({hasText:"Jacques Lemaire"});
 assert.equal((await coach.locator("td").last().innerText()).trim(),"1");
 await tab(4);
 await pg.locator(".leg-cols input").fill("Gretzky");
 await pg.locator(".leg-cols button").filter({hasText:"Wayne Gretzky"}).first().click();
 await pg.locator(".leg-player").filter({hasText:"Wayne Gretzky"}).waitFor();
 console.log("career",await pg.locator(".leg-player").innerText());
 if(await pg.evaluate(()=>window.hmPacks.includes('Alumni'))){
   await pg.waitForFunction(()=>{const img=document.querySelector('.leg-player .leg-head');return img && img.complete && !img.src.startsWith('data:') && img.naturalWidth>80});
   console.log("photo",await pg.locator('.leg-player .leg-head').first().getAttribute('src'));
 }
 assert.ok(!missing.has("fonts.googleapis.com")&&!missing.has("fonts.gstatic.com"));
 await shot("player",".leg-archive");
 await pg.locator('.leg-bars button[aria-label^="1995/96"]').click();
 await pg.locator(".leg-player").filter({hasText:"Los Angeles"}).waitFor();
 assert.match(await pg.locator(".leg-trend header").innerText(),/102 PTS/);
 await pg.locator('.leg-career button').filter({hasText:'1995/96'}).first().click();
 await pg.locator(".leg-player").filter({hasText:"St. Louis"}).waitFor();
 assert.match(await pg.locator(".leg-trend header").innerText(),/102 PTS/);
 await tab(0);await year.selectOption("1917");
 await pg.locator(".leg-roster button").first().waitFor();
 await nav("Settings");
 await shot("options",".resource-catalog");
 const sw=pg.locator(".resource-catalog button").filter({hasText:"History.hmp"});
 await sw.click();await nav("Career history");
 assert.equal(await pg.locator(".leg-toggle").count(),0);
 await resume();await nav("Settings");assert.equal(await sw.getAttribute("aria-checked"),"false");
 await sw.click();await nav("Career history");await pg.locator(".leg-toggle").waitFor();
 console.log("restored",await pg.evaluate(()=>window.hmPacks),[...missing].slice(0,6));
 assert.deepEqual(errors,[]);
} catch(e){
 console.log((await pg.locator("body").innerText()).slice(0,510));
 await pg.screenshot({path:join(out,"failure.png")});
 throw e;
}finally{await browser.close()}
