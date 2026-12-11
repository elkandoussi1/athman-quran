/* أثمان — إحصاءات مجهولة الهوية (الإصدار 42).
   لا اسم ولا بريد ولا عنوان IP: معرّف عشوائي للجهاز، والرواية، ونوع الجهاز،
   وأسماء الميزات المستعملة. تُرسل إلى /api/collect على الموقع نفسه فقط،
   ويمكن إيقافها من نافذة «عن أثمان». */
(function(root){
 'use strict';
 const doc=root.document,nav=root.navigator||{},ls=(()=>{try{return root.localStorage}catch{return null}})();
 const host=root.location?.hostname||'';
 // تعمل على موقع Cloudflare وحده، لا على النسخ المحلية ولا على الاختبارات.
 const enabledHost=/\.pages\.dev$/.test(host)||(!!host&&!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(host)&&!/github\.io$/.test(host));
 const OFF_KEY='athman-stats-off',VID_KEY='athman-vid';
 const NAMES=new Set(['open','install','read','surah','recite','listen','tafsir','word','riwaya','search','journal']);
 const off=()=>ls?.getItem(OFF_KEY)==='1'||nav.doNotTrack==='1'||nav.globalPrivacyControl===true;
 function vid(){
  let v=ls?.getItem(VID_KEY);
  if(!v||!/^[a-z0-9]{16,40}$/.test(v)){
   const bytes=new Uint8Array(12);(root.crypto||{}).getRandomValues?.(bytes);
   v=[...bytes].map(b=>b.toString(36).padStart(2,'0')).join('').slice(0,24)||String(Date.now()).padEnd(16,'0');
   try{ls?.setItem(VID_KEY,v)}catch{}
  }
  return v;
 }
 const device=()=>{const ua=nav.userAgent||'';return /iPad|Tablet|(Android(?!.*Mobile))/i.test(ua)?'tablet':/Mobi|iPhone|Android/i.test(ua)?'mobile':'desktop'};
 const standalone=()=>!!(root.matchMedia?.('(display-mode: standalone)').matches||nav.standalone===true);
 const os=()=>{const ua=nav.userAgent||'';return /Android/i.test(ua)?'android':/iPhone|iPad|iPod/i.test(ua)?'ios':/Windows/i.test(ua)?'windows':/Mac OS/i.test(ua)?'mac':/Linux/i.test(ua)?'linux':'other'};
 let queue=[],timer=null;
 function payload(){
  const events=queue.splice(0,40);
  return JSON.stringify({v:1,vid:vid(),riwaya:root.ATHMAN_RIWAYA?.id||'warsh',device:device(),os:os(),standalone:standalone(),events});
 }
 function flush(beacon=false){
  clearTimeout(timer);timer=null;
  if(!queue.length||off()||!enabledHost)return;
  const body=payload();
  try{
   if(beacon&&nav.sendBeacon&&nav.sendBeacon('/api/collect',new Blob([body],{type:'application/json'})))return;
   root.fetch?.('/api/collect',{method:'POST',headers:{'content-type':'application/json'},body,keepalive:true}).catch(()=>{});
  }catch{}
 }
 function track(name,detail){
  if(!enabledHost||off()||!NAMES.has(name))return;
  const d=detail==null?'':String(detail).slice(0,40);
  // حدث «open» واحد لكل جلسة يكفي.
  if(name==='open'&&queue.some(e=>e.n==='open'))return;
  queue.push({n:name,d});
  if(queue.length>=20)flush();else if(!timer)timer=setTimeout(()=>flush(),15000);
 }
 function setEnabled(on){try{on?ls?.removeItem(OFF_KEY):ls?.setItem(OFF_KEY,'1')}catch{};if(!on)queue=[]}
 doc?.addEventListener('visibilitychange',()=>{if(doc.visibilityState==='hidden')flush(true)});
 root.addEventListener?.('pagehide',()=>flush(true));
 root.addEventListener?.('appinstalled',()=>{track('install',device());flush()});
 root.ATHMAN_STATS={track,flush,setEnabled,get enabled(){return !off()},get active(){return enabledHost&&!off()}};
 track('open',standalone()?'app':'web');
})(typeof window==='object'?window:globalThis);
