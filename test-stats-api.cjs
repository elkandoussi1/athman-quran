'use strict';
// v42–v43: the Cloudflare Pages Functions for anonymous statistics, run against a
// local SQLite stand-in for D1 (same SQL dialect).
process.removeAllListeners('warning');
const assert=require('node:assert/strict');
let DatabaseSync;try{({DatabaseSync}=require('node:sqlite'))}catch{console.log('SKIP: node:sqlite needs Node 22.5+');process.exit(0)}

function fakeD1(){
 const db=new DatabaseSync(':memory:');
 const stmt=(sql,args=[])=>({
  bind:(...a)=>stmt(sql,a),
  all:async()=>({results:db.prepare(sql).all(...args)}),
  first:async()=>db.prepare(sql).get(...args)??null,
  run:async()=>{db.prepare(sql).run(...args);return {success:true}}
 });
 return {raw:db,prepare:sql=>stmt(sql),batch:async list=>{db.exec('BEGIN');try{const out=[];for(const s of list)out.push(await s.run());db.exec('COMMIT');return out}catch(e){db.exec('ROLLBACK');throw e}}};
}
const post=(body,origin='https://athman.pages.dev')=>new Request('https://athman.pages.dev/api/collect',{method:'POST',headers:{'content-type':'application/json',origin},body:JSON.stringify(body)});
const get=(key,origin='https://athman-admin.pages.dev',days=30)=>new Request(`https://athman.pages.dev/api/stats?days=${days}`,{headers:{authorization:'Bearer '+key,origin}});

(async()=>{
 const collect=await import('./functions/api/collect.js');
 const stats=await import('./functions/api/stats.js');
 const keyApi=await import('./functions/api/key.js');
 const lib=await import('./lib/stats-lib.js');
 const FIRST='athman-first-key-for-tests-0001',salt='0011';
 const env={DB:fakeD1(),BOOTSTRAP_OVERRIDE:{salt,hash:await lib.fingerprint(salt,FIRST)}};
 // The real first key's fingerprint is well formed (the key itself is not in the repository).
 assert.match(lib.BOOTSTRAP.hash,/^[0-9a-f]{64}$/);assert.match(lib.BOOTSTRAP.salt,/^[0-9a-f]{32}$/);
 const vid='abc123def456ghi789jk';
 // A visit: open + read + listen + tafsir, then a second batch from the same device.
 let r=await collect.onRequestPost({request:post({vid,riwaya:'warsh',device:'mobile',os:'android',standalone:false,events:[{n:'open',d:'web'},{n:'read',d:'eighth'},{n:'listen',d:'qazabri'},{n:'tafsir',d:'muyassar'},{n:'evil',d:'x'}]}),env});
 assert.equal(r.status,200);assert.equal((await r.json()).stored,4,'unknown event names are dropped');
 r=await collect.onRequestPost({request:post({vid,riwaya:'warsh',device:'mobile',os:'android',standalone:true,events:[{n:'read',d:'eighth'},{n:'install',d:'mobile'}]}),env});
 assert.equal(r.status,200);
 await collect.onRequestPost({request:post({vid:'zzzzzzzzzzzzzzzzzzzz',riwaya:'hafs',device:'desktop',os:'windows',legacy:'web',events:[{n:'open',d:'web'},{n:'surah',d:'18'}]}),env});
 // Came from the old installed app: counted once as a previous install, and «app» is never downgraded.
 await collect.onRequestPost({request:post({vid:'legacyapp00000000000a',device:'mobile',os:'android',legacy:'app',events:[{n:'open',d:'web'}]}),env});
 await collect.onRequestPost({request:post({vid:'legacyapp00000000000a',device:'mobile',os:'android',legacy:'web',events:[{n:'open',d:'web'}]}),env});
 await collect.onRequestPost({request:post({vid:'legacyapp00000000000a',device:'mobile',os:'android',legacy:'evil',events:[{n:'read',d:'eighth'}]}),env});
 // Guards: other origins, bad ids, oversize.
 assert.equal((await collect.onRequestPost({request:post({vid,events:[{n:'open'}]},'https://evil.example'),env})).status,403);
 assert.equal((await collect.onRequestPost({request:post({vid:'short',events:[{n:'open'}]}),env})).status,400);
 assert.equal((await collect.onRequestPost({request:post({vid,events:[{n:'open'}]}),env:{}})).status,503,'no database bound');
 // Nothing personal is stored.
 const cols=env.DB.raw.prepare("SELECT group_concat(name) AS c FROM pragma_table_info('visitors')").get().c;
 assert.doesNotMatch(cols,/ip|agent|ua|email|name/i);

 // Admin endpoint.
 assert.equal((await stats.onRequestGet({request:get('wrong'),env})).status,401);
 assert.equal((await stats.onRequestGet({request:get('x'),env:{}})).status,503,'no database bound');
 r=await stats.onRequestGet({request:get(FIRST),env});
 assert.equal(r.status,200);
 assert.equal(r.headers.get('access-control-allow-origin'),'https://athman-admin.pages.dev');
 const s=await r.json();
 assert.equal(s.totals.users,3);assert.equal(s.totals.installed,1);assert.equal(s.today.active,3);assert.equal(s.today.new,3);assert.equal(s.today.app,1);
 assert.deepEqual(s.legacy,{app:1,moved:2},'previous installs and moved users');
 assert.equal(s.series.length,30);assert.equal(s.series.at(-1).opens,4);assert.equal(s.series.at(-1).installs,1);
 assert.deepEqual(s.riwaya.map(x=>x.k).sort(),['hafs','warsh']);
 assert.equal(s.features.find(f=>f.k==='read').n,3);
 assert.deepEqual(s.top.listen,[{k:'qazabri',n:1}]);assert.deepEqual(s.top.surah,[{k:'18',n:1}]);
 assert.equal(s.period.active,3);
 // Other origins get no CORS grant.
 r=await stats.onRequestGet({request:get(FIRST,'https://evil.example'),env});
 assert.equal(r.headers.get('access-control-allow-origin'),null);
 const pre=stats.onRequestOptions({request:new Request('https://athman.pages.dev/api/stats',{method:'OPTIONS',headers:{origin:'https://athman-admin.pages.dev'}}),env});
 assert.equal(pre.status,204);assert.match(pre.headers.get('access-control-allow-headers'),/authorization/);
 // Changing the key from the dashboard: needs the current key, rejects weak keys, retires the old one.
 const change=(auth,k,origin='https://athman-admin.pages.dev')=>keyApi.onRequestPost({request:new Request('https://athman.pages.dev/api/key',{method:'POST',headers:{authorization:'Bearer '+auth,'content-type':'application/json',origin},body:JSON.stringify({key:k})}),env});
 const NEXT='my-own-new-dashboard-key-2027';
 assert.equal((await change('wrong',NEXT)).status,401);
 assert.equal((await change(FIRST,'short')).status,400);
 assert.equal((await change(FIRST,'has spaces in the middle ok')).status,400);
 r=await change(FIRST,NEXT);assert.equal(r.status,200);assert.equal(r.headers.get('access-control-allow-origin'),'https://athman-admin.pages.dev');
 assert.equal((await stats.onRequestGet({request:get(FIRST),env})).status,401,'the first key stops working');
 assert.equal((await stats.onRequestGet({request:get(NEXT),env})).status,200);
 const row=env.DB.raw.prepare('SELECT * FROM admin_key').get();assert.ok(!JSON.stringify(row).includes(NEXT),'only a fingerprint is stored');
 // Emergency key from the Cloudflare settings always works, so the owner can never be locked out.
 assert.equal((await stats.onRequestGet({request:get('emergency-key-from-cloudflare'),env:{...env,ADMIN_KEY:'emergency-key-from-cloudflare'}})).status,200);
 assert.equal(keyApi.onRequestOptions({request:new Request('https://athman.pages.dev/api/key',{method:'OPTIONS',headers:{origin:'https://athman-admin.pages.dev'}}),env}).headers.get('access-control-allow-methods'),'POST, OPTIONS');
 // Migrations run once on an existing v42 database and remove the deployment test visits.
 const old=fakeD1();
 old.raw.exec("CREATE TABLE visitors(vid TEXT PRIMARY KEY, first_day TEXT NOT NULL, last_day TEXT NOT NULL, country TEXT, device TEXT, os TEXT, riwaya TEXT, installed INTEGER NOT NULL DEFAULT 0, opens INTEGER NOT NULL DEFAULT 0)");
 old.raw.exec("CREATE TABLE counts(day TEXT NOT NULL, name TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(day, name, detail))");
 old.raw.exec("INSERT INTO visitors VALUES('qa000000000000000000','2026-12-11','2026-12-11','MA','desktop','other','warsh',0,1),('realuser000000000000','2026-12-11','2026-12-11','MA','mobile','android','warsh',0,1)");
 old.raw.exec("INSERT INTO counts VALUES('2026-12-11','open','',1),('2026-12-11','open','web',5)");
 // ensureSchema caches per isolate; load a fresh copy of the module for the second database.
 const lib2=await import('./lib/stats-lib.js?second');await lib2.ensureSchema(old);
 assert.deepEqual(old.raw.prepare('SELECT vid FROM visitors').all().map(r=>r.vid),['realuser000000000000']);
 assert.deepEqual(old.raw.prepare('SELECT detail,n FROM counts').all().map(r=>r.detail+':'+r.n),['web:5']);
 assert.ok(old.raw.prepare("SELECT group_concat(name) AS c FROM pragma_table_info('visitors')").get().c.includes('legacy'));
 console.log('PASS: dashboard key change (fingerprint only, old key retired, emergency key); previous installs counted; migrations.');
 console.log('PASS: collect stores anonymous aggregates only, rejects foreign origins and bad input; stats needs the admin key and answers the admin origin.');
})().catch(e=>{console.error(e);process.exitCode=1});
