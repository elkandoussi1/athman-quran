'use strict';
// v42: the Cloudflare Pages Functions for anonymous statistics, run against a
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
 const env={DB:fakeD1(),ADMIN_KEY:'correct horse battery staple'};
 const vid='abc123def456ghi789jk';
 // A visit: open + read + listen + tafsir, then a second batch from the same device.
 let r=await collect.onRequestPost({request:post({vid,riwaya:'warsh',device:'mobile',os:'android',standalone:false,events:[{n:'open',d:'web'},{n:'read',d:'eighth'},{n:'listen',d:'qazabri'},{n:'tafsir',d:'muyassar'},{n:'evil',d:'x'}]}),env});
 assert.equal(r.status,200);assert.equal((await r.json()).stored,4,'unknown event names are dropped');
 r=await collect.onRequestPost({request:post({vid,riwaya:'warsh',device:'mobile',os:'android',standalone:true,events:[{n:'read',d:'eighth'},{n:'install',d:'mobile'}]}),env});
 assert.equal(r.status,200);
 await collect.onRequestPost({request:post({vid:'zzzzzzzzzzzzzzzzzzzz',riwaya:'hafs',device:'desktop',os:'windows',events:[{n:'open',d:'web'},{n:'surah',d:'18'}]}),env});
 // Guards: other origins, bad ids, oversize.
 assert.equal((await collect.onRequestPost({request:post({vid,events:[{n:'open'}]},'https://evil.example'),env})).status,403);
 assert.equal((await collect.onRequestPost({request:post({vid:'short',events:[{n:'open'}]}),env})).status,400);
 assert.equal((await collect.onRequestPost({request:post({vid,events:[{n:'open'}]}),env:{}})).status,503,'no database bound');
 // Nothing personal is stored.
 const cols=env.DB.raw.prepare("SELECT group_concat(name) AS c FROM pragma_table_info('visitors')").get().c;
 assert.doesNotMatch(cols,/ip|agent|ua|email|name/i);

 // Admin endpoint.
 assert.equal((await stats.onRequestGet({request:get('wrong'),env})).status,401);
 assert.equal((await stats.onRequestGet({request:get('x'),env:{DB:env.DB}})).status,503,'no admin key configured');
 r=await stats.onRequestGet({request:get(env.ADMIN_KEY),env});
 assert.equal(r.status,200);
 assert.equal(r.headers.get('access-control-allow-origin'),'https://athman-admin.pages.dev');
 const s=await r.json();
 assert.equal(s.totals.users,2);assert.equal(s.totals.installed,1);assert.equal(s.today.active,2);assert.equal(s.today.new,2);assert.equal(s.today.app,1);
 assert.equal(s.series.length,30);assert.equal(s.series.at(-1).opens,2);assert.equal(s.series.at(-1).installs,1);
 assert.deepEqual(s.riwaya.map(x=>x.k).sort(),['hafs','warsh']);
 assert.equal(s.features.find(f=>f.k==='read').n,2);
 assert.deepEqual(s.top.listen,[{k:'qazabri',n:1}]);assert.deepEqual(s.top.surah,[{k:'18',n:1}]);
 assert.equal(s.period.active,2);
 // Other origins get no CORS grant.
 r=await stats.onRequestGet({request:get(env.ADMIN_KEY,'https://evil.example'),env});
 assert.equal(r.headers.get('access-control-allow-origin'),null);
 const pre=stats.onRequestOptions({request:new Request('https://athman.pages.dev/api/stats',{method:'OPTIONS',headers:{origin:'https://athman-admin.pages.dev'}}),env});
 assert.equal(pre.status,204);assert.match(pre.headers.get('access-control-allow-headers'),/authorization/);
 console.log('PASS: collect stores anonymous aggregates only, rejects foreign origins and bad input; stats needs the admin key and answers the admin origin.');
})().catch(e=>{console.error(e);process.exitCode=1});
