'use strict';
// v42: anonymous stats client on the Cloudflare host (events reach /api/collect,
// opt-out works, nothing is sent from other hosts) and data import from the old
// GitHub Pages address through #athman-import=…
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.join(__dirname,'../dist');
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.ttf':'font/ttf','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const HOST='https://athman.pages.dev';
const b64url=s=>Buffer.from(s,'utf8').toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.ATHMAN_CHROMIUM||undefined,args:['--no-sandbox']});
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  const posts=[];
  await ctx.route(HOST+'/**',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.pathname==='/api/collect'){posts.push(JSON.parse(req.postData()||'{}'));return route.fulfill({status:200,contentType:'application/json',body:'{"ok":true}'})}
   const f=path.join(root,u.pathname==='/'?'index.html':decodeURIComponent(u.pathname));
   if(!fs.existsSync(f))return route.fulfill({status:404,body:''});
   route.fulfill({status:200,contentType:types[path.extname(f)]||'application/octet-stream',body:fs.readFileSync(f)});
  });
  await ctx.route(/jsdelivr|githubusercontent|mp3quran|everyayah/,r=>r.abort());
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  // Data moved from the old address: saved places, review progress and the riwaya choice.
  const moved={'athman-saved':'["h:5","h:6"]','athman-completed':'[1,2,3]','athman-riwaya':'hafs','athman-riwaya-chosen':'1','evil-key':'x'};
  await page.goto(HOST+'/#athman-import='+b64url(JSON.stringify(moved)));
  await page.waitForSelector('.nx-continue');
  assert.equal(await page.evaluate(()=>location.hash),'','the import data leaves the address bar');
  assert.equal(await page.evaluate(()=>Object.fromEntries(Object.entries(localStorage))['athman-saved']),'["h:5","h:6"]','raw keys are copied as they were');
  assert.equal(await page.evaluate(()=>Object.keys(localStorage).includes('evil-key')),false,'only athman keys are imported');
  assert.equal(await page.evaluate(()=>window.ATHMAN_RIWAYA.id),'hafs','riwaya applied from the first load');
  await page.waitForFunction(()=>/نُقلت بياناتك/.test(document.querySelector('#toast').textContent));
  // Stats: open + read are batched and sent when the page is hidden.
  await page.evaluate(()=>openPart('eighth',3));await page.waitForSelector('#recitationPage .verse');
  await page.evaluate(()=>{closeReader();window.ATHMAN_STATS.flush()});
  await page.waitForFunction(()=>true);await page.waitForTimeout(300);
  assert(posts.length>=1,'events reached /api/collect');
  const events=posts.flatMap(p=>p.events);
  assert(events.some(e=>e.n==='open')&&events.some(e=>e.n==='read'&&e.d==='eighth'));
  const p=posts[0];assert.match(p.vid,/^[a-z0-9]{16,40}$/);assert.equal(p.riwaya,'hafs');assert.equal(p.device,'desktop');
  assert.deepEqual(Object.keys(p).sort(),['device','events','os','riwaya','standalone','v','vid'],'nothing personal in the payload');
  // Opt-out from «عن أثمان».
  await page.evaluate(()=>document.querySelector('#aboutDialog').showModal());
  assert.equal(await page.locator('#statsToggle').isChecked(),true);
  await page.locator('#statsToggle').uncheck();
  const before=posts.length;
  await page.evaluate(()=>{window.ATHMAN_STATS.track('surah',2);window.ATHMAN_STATS.flush()});await page.waitForTimeout(300);
  assert.equal(posts.length,before,'no events after opting out');
  assert.deepEqual(errors,[]);
  await ctx.close();
  // Local and GitHub hosts never send.
  const c2=await browser.newContext({serviceWorkers:'block'});const p2=await c2.newPage();
  await p2.goto('about:blank');await p2.setContent('<html><body></body></html>');
  await p2.addScriptTag({content:fs.readFileSync(path.join(root,'assets/stats.js'),'utf8')});
  assert.equal(await p2.evaluate(()=>window.ATHMAN_STATS.active),false);
  await c2.close();
  console.log('PASS: data import from the old address; anonymous batched events on the Cloudflare host; opt-out stops sending; no sending elsewhere.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
