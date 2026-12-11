'use strict';
// v42: the old GitHub Pages address sends visitors (and their saved data) to Cloudflare.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const OLD='https://elkandoussi1.github.io/athman-quran/',NEW='https://athman-quran.pages.dev/';
const dist=path.join(__dirname,'../dist'),red=path.join(__dirname,'../redirect');
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.ttf':'font/ttf','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const serve=(dir,prefix)=>route=>{let p=new URL(route.request().url()).pathname.slice(prefix.length)||'index.html';if(p.endsWith('/'))p+='index.html';const f=path.join(dir,p);
 if(!fs.existsSync(f))return route.fulfill({status:404,contentType:'text/html',body:fs.readFileSync(path.join(dir,'404.html'))});
 route.fulfill({status:200,contentType:types[path.extname(f)]||'application/octet-stream',body:fs.readFileSync(f)})};
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.ATHMAN_CHROMIUM||undefined,args:['--no-sandbox']});
 try{
  const ctx=await browser.newContext({serviceWorkers:'block'});
  await ctx.route(OLD+'**',serve(red,'/athman-quran/'));
  await ctx.route(NEW+'**',r=>new URL(r.request().url()).pathname.startsWith('/api/')?r.fulfill({status:204,body:''}):serve(dist,'/')(r));
  await ctx.route(u=>!u.href.startsWith(OLD)&&!u.href.startsWith(NEW)&&/^https?:/.test(u.href),r=>r.abort());
  await ctx.route(OLD+'setup',r=>r.fulfill({status:200,contentType:'text/html',body:'<p>setup</p>'}));
  const page=await ctx.newPage();
  await page.goto(OLD+'setup');
  await page.evaluate(()=>{localStorage.clear();localStorage.setItem('athman-riwaya','hafs');localStorage.setItem('athman-hafs:bookmarks','[1,2,3]');localStorage.setItem('athman-note','ملاحظة عربية ✓');localStorage.setItem('athman-vid','zzzzzzzzzzzzzzzzzz');localStorage.setItem('other','x')});
  await page.goto(OLD+'#/surahs');
  await page.waitForURL(u=>u.href.startsWith(NEW),{timeout:8000});
  await page.waitForTimeout(800);
  const raw=await page.evaluate(()=>Object.fromEntries(Object.entries(localStorage)));
  assert.equal(raw['athman-hafs:bookmarks'],'[1,2,3]');
  assert.equal(raw['athman-note'],'ملاحظة عربية ✓');
  assert.equal(raw['athman-riwaya'],'hafs');
  assert.notEqual(raw['athman-vid'],'zzzzzzzzzzzzzzzzzz');
  assert.ok(!('other' in raw));
  assert.ok(!/athman-import/.test(page.url()),'hash cleaned: '+page.url());
  assert.ok(page.url().includes('#/surahs'),'route kept: '+page.url());
  // a deep link that GitHub answers with 404.html still redirects
  const p2=await ctx.newPage();await p2.goto(OLD+'some/old/path');await p2.waitForURL(u=>u.href.startsWith(NEW),{timeout:8000});
  // Opened from the old installed app (standalone): the new site learns it was a previous install.
  const c3=await browser.newContext({serviceWorkers:'block'});
  await c3.route(OLD+'**',serve(red,'/athman-quran/'));
  await c3.route(NEW+'**',r=>{r.fulfill({status:200,contentType:'text/html',body:'<p>ok</p>'})});
  const p3=await c3.newPage();
  await p3.addInitScript(()=>{const mm=window.matchMedia.bind(window);window.matchMedia=q=>/standalone/.test(q)?{matches:true,media:q,addEventListener(){},removeEventListener(){}}:mm(q)});
  await p3.goto(OLD);await p3.waitForURL(u=>u.href.startsWith(NEW),{timeout:8000});
  assert.match(p3.url(),/#athman-from=app$/,'installed old app is flagged: '+p3.url());
  assert.match(page.url(),/#\/surahs$/);
  console.log('PASS: old address redirects with data, keeps the route, flags previous installs',page.url());
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
