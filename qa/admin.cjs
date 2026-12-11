'use strict';
// v42–v43: the separate admin dashboard (admin/): login with the key, stats view,
// wrong-key and missing-key messages. The stats API is mocked here; the real
// one is covered by test-stats-api.cjs.
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.join(__dirname,'../admin');
const shots=process.env.ATHMAN_SHOTS||'';
const server=http.createServer((req,res)=>{const p=decodeURIComponent(new URL(req.url,'http://l').pathname),f=path.join(root,p==='/'?'index.html':p);try{const d=fs.readFileSync(f);res.writeHead(200,{'Content-Type':({'.js':'text/javascript','.css':'text/css','.html':'text/html','.webmanifest':'application/manifest+json','.ttf':'font/ttf','.png':'image/png'})[path.extname(f)]||'application/octet-stream'});res.end(d)}catch{res.writeHead(404);res.end()}});
const day=i=>new Date(Date.now()-i*864e5).toISOString().slice(0,10);
const sample=days=>({ok:true,days,start:day(days-1),end:day(0),generated:new Date().toISOString(),
 totals:{users:3,installed:1,opens:5},legacy:{app:2,moved:3},today:{active:2,app:1,new:1},period:{active:3,new:3,opens:5,installs:1},
 series:Array.from({length:days},(_,i)=>({day:day(days-1-i),active:i===days-1?2:(i===days-2?1:0),new:i>=days-2?1:0,opens:0,installs:0,app:0})),
 riwaya:[{k:'warsh',n:2},{k:'hafs',n:1}],devices:[{k:'mobile',n:2},{k:'desktop',n:1}],os:[{k:'android',n:2},{k:'windows',n:1}],
 countries:[{k:'MA',n:2},{k:'XX',n:1}],features:[{k:'read',n:3},{k:'listen',n:1}],
 top:{read:[{k:'eighth',n:3}],surah:[{k:'18',n:1}],listen:[{k:'qazabri',n:1}],tafsir:[{k:'muyassar',n:1}],recite:[]}});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,executablePath:process.env.ATHMAN_CHROMIUM||undefined,args:['--no-sandbox']});
 try{
  for(const [w,h] of [[390,844],[1366,860]]){
   const ctx=await browser.newContext({viewport:{width:w,height:h},serviceWorkers:'block'});
   const asked=[];let current='good-key';const changes=[];
   await ctx.route('https://athman-quran.pages.dev/api/stats**',route=>{
    const req=route.request(),auth=req.headers().authorization||'';asked.push(req.url());
    const days=Number(new URL(req.url()).searchParams.get('days'));
    if(auth!=='Bearer '+current)return route.fulfill({status:401,contentType:'application/json',body:'{"ok":false,"error":"unauthorized"}'});
    route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(sample(days))});
   });
   await ctx.route('https://athman-quran.pages.dev/api/key',route=>{
    const req=route.request(),auth=req.headers().authorization||'',body=JSON.parse(req.postData()||'{}');
    if(auth!=='Bearer '+current)return route.fulfill({status:401,contentType:'application/json',body:'{"ok":false,"error":"unauthorized"}'});
    changes.push(body.key);current=body.key;route.fulfill({status:200,contentType:'application/json',body:'{"ok":true}'});
   });
   const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(url+'/');await page.waitForSelector('#login:not([hidden])');
   assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'),'noindex, nofollow');
   assert.equal(await page.locator('#apiInput').inputValue(),'https://athman-quran.pages.dev');
   // Wrong key.
   await page.fill('#keyInput','nope');await page.click('#loginButton');
   await page.waitForSelector('#loginError:not([hidden])');assert.match(await page.locator('#loginError').textContent(),/غير صحيح/);
   if(w===390&&shots)await page.screenshot({path:path.join(shots,'admin-login.png')});
   // Right key.
   await page.fill('#keyInput','good-key');await page.click('#loginButton');
   await page.waitForSelector('#app:not([hidden])');
   assert.equal(await page.locator('#kToday').textContent(),'2');assert.equal(await page.locator('#kUsers').textContent(),'3');
   assert.match(await page.locator('#kInstallRate').textContent(),/33%/);
   assert.equal(await page.locator('#kLegacyApp').textContent(),'2','previous installs of the old app');
   assert.equal(await page.locator('#kLegacyMoved').textContent(),'3');assert.match(await page.locator('#kLegacyNote').textContent(),/1 من المتصفح و2 من التطبيق/);
   assert.match(await page.locator('#countries').textContent(),/المغرب/);
   assert.match(await page.locator('#surah').textContent(),/سورة الكهف/);
   assert.match(await page.locator('#listen').textContent(),/عمر القزابري/);
   assert.equal(await page.locator('#chart svg polyline').count(),1);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal overflow');
   // Range switch asks for 7 days.
   await page.click('[data-days="7"]');await page.waitForFunction(()=>document.querySelectorAll('#chart circle').length===7);
   assert(asked.some(u=>/days=7/.test(u)));
   if(shots)await page.screenshot({path:path.join(shots,`admin-${w}.png`),fullPage:w>500});
   // Settings: change the key without Cloudflare (generate → save), mismatch and short keys refused.
   await page.click('#settingsButton');await page.waitForSelector('#settingsDialog[open]');
   if(shots)await page.screenshot({path:path.join(shots,`admin-settings-${w}.png`)});
   await page.fill('#newKey','short');await page.fill('#newKey2','short');await page.click('#saveKey');
   assert.match(await page.locator('#keyMsg').textContent(),/16/);
   await page.fill('#newKey','a-long-enough-new-key-1');await page.fill('#newKey2','a-long-enough-new-key-2');await page.click('#saveKey');
   assert.match(await page.locator('#keyMsg').textContent(),/غير متطابقين/);
   await page.click('#genKey');
   const gen=await page.locator('#newKey').inputValue();assert.match(gen,/^athman(-[2-9a-hjkmnp-z]{5}){5}$/);
   assert.equal(await page.locator('#newKey2').inputValue(),gen);
   await page.click('#saveKey');await page.waitForFunction(()=>/حُفظ المفتاح الجديد/.test(document.querySelector('#keyMsg').textContent));
   assert.deepEqual(changes,[gen]);
   assert.equal(await page.evaluate(()=>localStorage.getItem('athman-admin-key')),gen,'the new key is remembered on this device');
   assert.equal(await page.locator('#installHelp').isVisible(),true);
   // Export the shown numbers.
   const [dl]=await Promise.all([page.waitForEvent('download'),page.click('#exportButton')]);assert.match(dl.suggestedFilename(),/^athman-stats-.*-7d\.json$/);
   await page.click('#settingsClose');
   // Still logged in with the new key after refresh.
   await page.click('#refreshButton');await page.waitForTimeout(300);assert.equal(await page.locator('#app').isHidden(),false);
   // Remembered: a reload goes straight to the dashboard; logout forgets the key.
   await page.reload();await page.waitForSelector('#app:not([hidden])');
   await page.click('#logoutButton');await page.waitForSelector('#login:not([hidden])');
   assert.equal(await page.evaluate(()=>localStorage.getItem('athman-admin-key')),null);
   assert.deepEqual(errors,[]);
   await ctx.close();
  }
  console.log('PASS: admin dashboard — key login, previous installs, key change from the dashboard, export, range switch, remembered key, logout.');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
