/* لوحة تحكم أثمان — تقرأ /api/stats من موقع التطبيق بمفتاح الإدارة. */
(function(){
 'use strict';
 const DEFAULT_API='https://athman-quran.pages.dev';
 const SURAHS=["الفاتحة","البقرة","آل عمران","النساء","المائدة","الأنعام","الأعراف","الأنفال","التوبة","يونس","هود","يوسف","الرعد","إبراهيم","الحجر","النحل","الإسراء","الكهف","مريم","طه","الأنبياء","الحج","المؤمنون","النور","الفرقان","الشعراء","النمل","القصص","العنكبوت","الروم","لقمان","السجدة","الأحزاب","سبأ","فاطر","يس","الصافات","ص","الزمر","غافر","فصلت","الشورى","الزخرف","الدخان","الجاثية","الأحقاف","محمد","الفتح","الحجرات","ق","الذاريات","الطور","النجم","القمر","الرحمن","الواقعة","الحديد","المجادلة","الحشر","الممتحنة","الصف","الجمعة","المنافقون","التغابن","الطلاق","التحريم","الملك","القلم","الحاقة","المعارج","نوح","الجن","المزمل","المدثر","القيامة","الإنسان","المرسلات","النبأ","النازعات","عبس","التكوير","الانفطار","المطففين","الانشقاق","البروج","الطارق","الأعلى","الغاشية","الفجر","البلد","الشمس","الليل","الضحى","الشرح","التين","العلق","القدر","البينة","الزلزلة","العاديات","القارعة","التكاثر","العصر","الهمزة","الفيل","قريش","الماعون","الكوثر","الكافرون","النصر","المسد","الإخلاص","الفلق","الناس"];
 const $=s=>document.querySelector(s);
 const store={get:k=>{try{return localStorage.getItem('athman-admin-'+k)}catch{return null}},set:(k,v)=>{try{v==null?localStorage.removeItem('athman-admin-'+k):localStorage.setItem('athman-admin-'+k,v)}catch{}}};
 let key=store.get('key')||sessionStorage.getItem('athman-admin-key')||'';
 let api=store.get('api')||DEFAULT_API;
 let days=Number(store.get('days'))||30,timer=null,busy=false;
 const fmt=n=>new Intl.NumberFormat('en-US').format(n||0);
 const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
 const regions=(()=>{try{return new Intl.DisplayNames(['ar'],{type:'region'})}catch{return null}})();
 const LABELS={
  features:{read:'قراءة الأجزاء',surah:'فتح سورة',recite:'التسميع',listen:'الاستماع للقرّاء',tafsir:'التفسير',word:'معاني الكلمات',install:'تثبيت التطبيق',riwaya:'تغيير الرواية',journal:'جلسات المراجعة',search:'البحث'},
  riwaya:{warsh:'ورش عن نافع',hafs:'حفص عن عاصم'},
  devices:{mobile:'هاتف',tablet:'لوحي',desktop:'حاسوب'},
  os:{android:'أندرويد',ios:'آيفون / آيباد',windows:'ويندوز',mac:'ماك',linux:'لينكس',other:'أخرى'},
  read:{eighth:'الأثمان',quarter:'الأرباع',half:'الأنصاف',hizb:'الأحزاب'},
  listen:{qazabri:'عمر القزابري',kouchi:'العيون الكوشي',husary:'محمود خليل الحصري',jazairi:'ياسين الجزائري','husary-muallim':'الحصري المعلّم',minshawi:'المنشاوي',abdulbasit:'عبد الباسط',alafasy:'العفاسي',maher:'ماهر المعيقلي',sudais:'السديس',shuraim:'الشريم',ghamdi:'سعد الغامدي',basfar:'عبد الله بصفر'},
  tafsir:{muyassar:'التفسير الميسر',jalalayn:'الجلالين','ibn-atiyya':'المحرر الوجيز','qurtubi':'القرطبي','ibn-ashur':'التحرير والتنوير','ibn-kathir':'ابن كثير',tabari:'الطبري',saadi:'السعدي'}
 };
 const label=(group,k)=>group==='countries'?(k==='XX'?'غير معروفة':(regions?.of(k)||k)):group==='surah'?('سورة '+(SURAHS[Number(k)-1]||k)):(LABELS[group]?.[k]||k);

 function showLogin(message){
  clearInterval(timer);$('#app').hidden=true;$('#login').hidden=false;
  $('#apiInput').value=api;$('#keyInput').value='';
  const e=$('#loginError');e.hidden=!message;e.textContent=message||'';
  setTimeout(()=>$('#keyInput').focus(),50);
 }
 function showApp(){$('#login').hidden=true;$('#app').hidden=false;paintRange()}
 function paintRange(){document.querySelectorAll('[data-days]').forEach(b=>b.setAttribute('aria-checked',String(Number(b.dataset.days)===days)))}
 function status(text,err=false){const s=$('#status');s.textContent=text;s.classList.toggle('err',err)}

 async function load({first=false}={}){
  if(busy)return;busy=true;$('#refreshButton').classList.add('spin');
  try{
   const r=await fetch(api.replace(/\/+$/,'')+'/api/stats?days='+days,{headers:{authorization:'Bearer '+key},cache:'no-store'});
   const data=await r.json().catch(()=>({}));
   if(r.status===401){forget();showLogin('المفتاح غير صحيح.');return false}
   if(data.error==='no-db'){if(first)showApp();status('قاعدة البيانات غير مربوطة بالتطبيق بعد (DB).',true);return true}
   if(!r.ok||!data.ok)throw new Error(String(r.status));
   if(first)showApp();
   paint(data);status('آخر تحديث: '+new Date().toLocaleTimeString('ar-MA',{hour:'2-digit',minute:'2-digit',numberingSystem:'latn'}));
   return true;
  }catch(e){
   if(first){showLogin('تعذّر الاتصال بالتطبيق. تحقق من العنوان ومن الإنترنت.');return false}
   status('تعذّر التحديث. تحقق من الاتصال.',true);return false;
  }finally{busy=false;$('#refreshButton').classList.remove('spin')}
 }
 function forget(){key='';store.set('key',null);try{sessionStorage.removeItem('athman-admin-key')}catch{}}

 let lastData=null;
 function paint(d){
  lastData=d;
  $('#kToday').textContent=fmt(d.today.active);
  $('#kTodayApp').textContent=d.today.app?fmt(d.today.app)+' منهم من التطبيق المثبّت':'';
  $('#kNew').textContent=fmt(d.today.new);
  $('#kNewPeriod').textContent=fmt(d.period.new)+' في '+d.days+' يومًا';
  $('#kUsers').textContent=fmt(d.totals.users);
  $('#kPeriodUsers').textContent=fmt(d.period.active)+' نشطون في المدة';
  $('#kInstalled').textContent=fmt(d.totals.installed);
  $('#kInstallRate').textContent=d.totals.users?Math.round(d.totals.installed*100/d.totals.users)+'% من المستخدمين':'';
  const lg=d.legacy||{app:0,moved:0};
  $('#kLegacyApp').textContent=fmt(lg.app);
  $('#kLegacyMoved').textContent=fmt(lg.moved);
  $('#kLegacyNote').textContent=lg.moved?fmt(lg.moved-lg.app)+' من المتصفح و'+fmt(lg.app)+' من التطبيق المثبّت':'من المثبّت أو من المتصفح';
  chart(d.series);
  bars('#features','features',d.features);
  bars('#riwaya','riwaya',d.riwaya);
  bars('#countries','countries',d.countries);
  bars('#devices','devices',d.devices);
  bars('#os','os',d.os);
  bars('#listen','listen',d.top.listen);
  bars('#tafsir','tafsir',d.top.tafsir);
  bars('#surah','surah',d.top.surah);
  bars('#read','read',d.top.read);
  $('#generated').textContent='· '+d.start+' ← '+d.end;
 }
 function bars(sel,group,rows){
  const el=$(sel);rows=(rows||[]).filter(r=>r.n>0);
  if(!rows.length){el.innerHTML='<p class="empty">لا بيانات في هذه المدة بعد.</p>';return}
  const max=Math.max(...rows.map(r=>r.n)),total=rows.reduce((s,r)=>s+r.n,0);
  el.innerHTML=rows.map(r=>'<div class="bar-row"><span class="label">'+esc(label(group,r.k))+'</span><b>'+fmt(r.n)+' <small style="color:var(--muted);font-weight:400">'+Math.round(r.n*100/total)+'%</small></b><span class="track"><i style="width:'+Math.max(2,Math.round(r.n*100/max))+'%"></i></span></div>').join('');
 }
 function chart(series){
  const el=$('#chart'),W=Math.max(320,el.clientWidth||800),H=el.clientHeight||240,P={t:12,r:34,b:26,l:10};
  const n=series.length,max=Math.max(4,...series.map(s=>s.active)),step=Math.pow(10,Math.floor(Math.log10(max)));
  const top=Math.ceil(max/step)*step;
  // RTL: أحدث يوم في اليسار.
  const x=i=>W-P.r-(i+.5)*(W-P.l-P.r)/n,y=v=>P.t+(H-P.t-P.b)*(1-v/top);
  let s='<svg viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="none"><defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7CCFB4" stop-opacity=".35"/><stop offset="1" stop-color="#7CCFB4" stop-opacity="0"/></linearGradient></defs>';
  for(let k=0;k<=4;k++){const v=top*k/4,yy=y(v);s+='<line class="grid-line" x1="'+P.l+'" x2="'+(W-P.r)+'" y1="'+yy+'" y2="'+yy+'"/><text class="axis" x="'+(W-P.r+6)+'" y="'+(yy+4)+'">'+fmt(v)+'</text>'}
  const bw=Math.max(2,(W-P.l-P.r)/n*.42);
  series.forEach((p,i)=>{if(p.new)s+='<rect class="bar" x="'+(x(i)-bw/2)+'" y="'+y(p.new)+'" width="'+bw+'" height="'+(y(0)-y(p.new))+'" rx="2"><title>'+p.day+': '+p.new+' جدد</title></rect>'});
  const pts=series.map((p,i)=>x(i).toFixed(1)+','+y(p.active).toFixed(1));
  s+='<path class="area" d="M'+x(0)+','+y(0)+' L'+pts.join(' L')+' L'+x(n-1)+','+y(0)+'Z"/><polyline class="line" points="'+pts.join(' ')+'"/>';
  if(n<=31)series.forEach((p,i)=>{s+='<circle class="dot" cx="'+x(i)+'" cy="'+y(p.active)+'" r="3"><title>'+p.day+': '+p.active+' نشطون</title></circle>'});
  const every=Math.ceil(n/7);
  series.forEach((p,i)=>{if((n-1-i)%every===0)s+='<text class="axis" text-anchor="middle" x="'+x(i)+'" y="'+(H-6)+'">'+p.day.slice(5).replace('-','/')+'</text>'});
  el.innerHTML=s+'</svg>';
  el.setAttribute('aria-label','النشاط اليومي: '+series.map(p=>p.day+' '+p.active).slice(-7).join('، '));
 }

 $('#loginForm').addEventListener('submit',async e=>{
  e.preventDefault();
  key=$('#keyInput').value.trim();api=$('#apiInput').value.trim()||DEFAULT_API;store.set('api',api);
  if($('#rememberInput').checked)store.set('key',key);else{store.set('key',null);try{sessionStorage.setItem('athman-admin-key',key)}catch{}}
  const b=$('#loginButton');b.disabled=true;b.textContent='جارٍ التحقق…';
  const ok=await load({first:true});b.disabled=false;b.textContent='دخول';
  if(ok)startAuto();
 });
 document.querySelectorAll('[data-days]').forEach(b=>b.addEventListener('click',()=>{days=Number(b.dataset.days);store.set('days',String(days));paintRange();load()}));
 $('#refreshButton').addEventListener('click',()=>load());
 $('#logoutButton').addEventListener('click',()=>{forget();showLogin()});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&!$('#app').hidden)load()});
 addEventListener('resize',()=>{clearTimeout(window.__rz);window.__rz=setTimeout(()=>{if(window.__last)chart(window.__last)},150)});
 const origPaint=paint;paint=function(d){window.__last=d.series;origPaint(d)};
 function startAuto(){clearInterval(timer);timer=setInterval(()=>{if(document.visibilityState==='visible')load()},60000)}

 // ── الإعدادات: تغيير المفتاح، التثبيت، التصدير ──
 const dlg=$('#settingsDialog');
 function keyMsg(text,err=false){const m=$('#keyMsg');m.hidden=!text;m.textContent=text||'';m.classList.toggle('err',err)}
 $('#settingsButton').addEventListener('click',()=>{keyMsg('');syncInstall();dlg.showModal()});
 $('#settingsClose').addEventListener('click',()=>dlg.close());
 dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});
 function strongKey(){
  const A='23456789abcdefghjkmnpqrstuvwxyz',b=new Uint8Array(25);crypto.getRandomValues(b);
  let out='athman';for(let i=0;i<25;i++){if(i%5===0)out+='-';out+=A[b[i]%A.length]}return out;
 }
 $('#genKey').addEventListener('click',()=>{const k=strongKey();$('#newKey').value=k;$('#newKey2').value=k;keyMsg('وُلّد مفتاح جديد. انسخه واحفظه، ثم اضغط «حفظ المفتاح الجديد».')});
 $('#copyKey').addEventListener('click',async()=>{const k=$('#newKey').value.trim();if(!k)return keyMsg('اكتب المفتاح أو ولّده أولًا.',true);
  try{await navigator.clipboard.writeText(k);keyMsg('نُسخ المفتاح.')}catch{$('#newKey').select();keyMsg('حدّد المفتاح وانسخه يدويًا.',true)}});
 $('#keyForm').addEventListener('submit',async e=>{
  e.preventDefault();
  const k=$('#newKey').value.trim(),k2=$('#newKey2').value.trim();
  if(k.length<16||/\s/.test(k))return keyMsg('المفتاح قصير أو فيه مسافات: 16 حرفًا على الأقل.',true);
  if(k!==k2)return keyMsg('المفتاحان غير متطابقين.',true);
  if(k===key)return keyMsg('هذا هو المفتاح الحالي نفسه.',true);
  const b=$('#saveKey');b.disabled=true;
  try{
   const r=await fetch(api.replace(/\/+$/,'')+'/api/key',{method:'POST',headers:{authorization:'Bearer '+key,'content-type':'application/json'},body:JSON.stringify({key:k}),cache:'no-store'});
   const data=await r.json().catch(()=>({}));
   if(r.status===401){keyMsg('المفتاح الحالي لم يعد صالحًا. ادخل من جديد.',true);return}
   if(!r.ok||!data.ok){keyMsg(data.error==='weak-key'?'المفتاح ضعيف: 16 حرفًا على الأقل بلا مسافات.':'تعذّر الحفظ. حاول مرة أخرى.',true);return}
   key=k;if(store.get('key'))store.set('key',k);else{try{sessionStorage.setItem('athman-admin-key',k)}catch{}}
   $('#newKey').value='';$('#newKey2').value='';
   keyMsg('حُفظ المفتاح الجديد، وتوقف القديم. احتفظ بنسخة منه.');
  }catch{keyMsg('تعذّر الاتصال. تحقق من الإنترنت.',true)}
  finally{b.disabled=false}
 });
 $('#exportButton').addEventListener('click',()=>{
  if(!lastData)return;
  const blob=new Blob([JSON.stringify(lastData,null,2)],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='athman-stats-'+lastData.end+'-'+lastData.days+'d.json';
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
 });
 // التثبيت على الهاتف أو الحاسوب.
 let installPrompt=null;
 const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
 function syncInstall(){
  $('#installButton').hidden=!installPrompt||standalone();
  $('#installNow').hidden=!installPrompt||standalone();
  $('#installDone').hidden=!standalone();
  $('#installHelp').hidden=standalone()||!!installPrompt;
 }
 async function install(){if(!installPrompt)return;const p=installPrompt;installPrompt=null;try{await p.prompt();await p.userChoice}catch{}syncInstall()}
 addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;syncInstall()});
 addEventListener('appinstalled',()=>{installPrompt=null;syncInstall()});
 $('#installButton').addEventListener('click',install);
 $('#installNow').addEventListener('click',install);
 syncInstall();
 if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
 if(key)load({first:true}).then(ok=>ok&&startAuto());else showLogin();
})();
