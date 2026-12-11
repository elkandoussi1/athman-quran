/* Athman — self-contained Quran index. All Quran passages are loaded locally. */
'use strict';
const D=window.QURAN_DATA;
// v36: the chosen riwaya (Warsh by default). Hafs uses the rub' as its base unit.
const R=window.ATHMAN_RIWAYA||{id:'warsh',label:'ورش',full:'رواية ورش عن نافع',count:'العدّ المدني الأول',perHizb:8,basmala:'',source:'خط ونص مجمع الملك فهد لطباعة المصحف الشريف · رواية ورش عن نافع'};
const HAFS=R.id==='hafs',PER=D.unitsPerHizb||8;
const DIV=window.ATHMAN_DIVISIONS;
const PARTS={
 half:{list:D.halves,mode:'halves',type:'n',label:'النصف',plural:'الأنصاف',noun:'نصفًا',icon:'half',query:'half',size:4},
 quarter:{list:D.quarters,mode:'quarters',type:'q',label:'الربع',plural:'الأرباع',noun:'ربعًا',icon:'quarter',query:'quarter',size:2},
 eighth:{list:D.eighths,mode:'eighths',type:'e',label:'الثمن',plural:'الأثمان',noun:'ثمنًا',icon:'layers',query:'thumn',size:1}
};
if(HAFS){
 // Hafs: the base unit (internally 'eighth') is the rub'; no separate quarter kind.
 Object.assign(PARTS.half,{size:2});delete PARTS.quarter;
 Object.assign(PARTS.eighth,{label:'الربع',plural:'الأرباع',noun:'ربعًا',icon:'quarter',query:'rub'});
}
const KIND_BY_TYPE={n:'half',q:'quarter',e:'eighth'};
const TYPE_BY_MODE={hizbs:'h',halves:'n',quarters:'q',eighths:'e',surahs:'s'};
const BOOKMARK_DATA={h:D.hizbs,n:D.halves,q:D.quarters,e:D.eighths,s:D.surahs};
const getPart=(kind,id)=>PARTS[kind]?.list[id-1];
const $=(s,el=document)=>el.querySelector(s);
const $$=(s,el=document)=>[...el.querySelectorAll(s)];
const icon=(name,cls='')=>`<svg class="icon ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const latin=s=>String(s).replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[۰-۹]/g,c=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(c));
const displayNumber=latin;
// Keep the Arabic ornaments RTL while the Latin digits retain their LTR order.
const verseNumberText=n=>'\u2067﴿\u2066'+displayNumber(n)+'\u2069﴾\u2069';
const norm=s=>latin(String(s)).normalize('NFKD').replace(/ۦ/g,'ي').replace(/ۥ/g,'و').replace(/\p{M}/gu,'').replace(/[ٱأإآ]/g,'ا').replace(/[ےى]/g,'ي').replace(/[ؤ]/g,'و').replace(/ئ/g,'ي').replace(/يي/g,'ي').replace(/ـ/g,'').replace(/[^\p{L}\p{N}\s]/gu,'').replace(/\s+/g,' ').trim().toLowerCase();
const ordinal=n=>{
 const units=['','الأول','الثاني','الثالث','الرابع','الخامس','السادس','السابع','الثامن','التاسع','العاشر','الحادي عشر','الثاني عشر','الثالث عشر','الرابع عشر','الخامس عشر','السادس عشر','السابع عشر','الثامن عشر','التاسع عشر'];
 const tens={20:'العشرون',30:'الثلاثون',40:'الأربعون',50:'الخمسون',60:'الستون'};
 if(n<20)return units[n];if(n%10===0)return tens[n];return (n%10===1?'الحادي':units[n%10])+' و'+tens[Math.floor(n/10)*10];
};
const sura=n=>D.surahs[n-1]?.name||'';
const ayahCount=n=>displayNumber(n)+' '+(n>=3&&n<=10?'آيات':'آية');
const readStore=(key,fallback)=>{try{const v=JSON.parse(localStorage.getItem('athman-'+key));return v===null?fallback:v}catch{return fallback}};
const savedData=readStore('saved',[]),completedData=readStore('completed',[]);
let saved=new Set((Array.isArray(savedData)?savedData:[]).filter(x=>typeof x==='string'&&/^[hnqes]:\d+$/.test(x)));
let completed=new Set((Array.isArray(completedData)?completedData:[]).filter(x=>Number.isInteger(x)&&x>0&&x<=480));
let last=readStore('last',null),fontSize=Number(readStore('font',30));
if(!Number.isFinite(fontSize)||fontSize<22||fontSize>46)fontSize=30;
if(last&&!last.kind&&Number.isInteger(last.eighth))last={...last,kind:'eighth',id:last.eighth};
if(!last||!Number.isInteger(last.id)||!getPart(last.kind,last.id))last=null;
let mode='hizbs',query='',juz='',range=0,limit=12,view=readStore('view','grid');
let detailKind='eighth';
let detailId=null,readerKind=null,readerId=null,returnHash=null,readerSequence=0,quranPromise=null,quranData=null,toastTimeout;
let recitationController=null,recitationCorpus=null,studyPanel=null;
let studyStorage;try{studyStorage=localStorage}catch{}
const practiceStore=new window.ATHMAN_STUDY.Store(studyStorage);
const main=$('#main'),reader=$('#readerDialog');
const store=(key,value)=>{try{localStorage.setItem('athman-'+key,JSON.stringify(value))}catch{toast('تعذّر الحفظ في هذا المتصفح. يمكنك متابعة التصفح.')}};
const seal=n=>`<span class="number-seal" aria-hidden="true"><span>${displayNumber(n)}</span></span>`;
const saveButton=(key,label)=>`<button class="save-button ${saved.has(key)?'is-saved':''}" data-save="${key}" aria-label="${saved.has(key)?'إزالة':'حفظ'} ${label}" aria-pressed="${saved.has(key)}">${icon('bookmark')}</button>`;
function toast(message){clearTimeout(toastTimeout);$('#toast').textContent=message;$('#toast').classList.add('visible');toastTimeout=setTimeout(()=>$('#toast').classList.remove('visible'),2600)}
function updateSavedDot(){$('#savedDot').hidden=saved.size===0}
function updateResume(){const b=$('#resumeSide');b.innerHTML=last?`متابعة موضعك الأخير ${icon('arrow')}`:`ابدأ رحلتك ${icon('arrow')}`}
function setTheme(theme){document.documentElement.dataset.theme=theme;$('#themeButton').innerHTML=icon(theme==='dark'?'sun':'moon');$('#themeButton').setAttribute('aria-label',theme==='dark'?'تفعيل الوضع النهاري':'تفعيل الوضع الليلي')}
setTheme(readStore('theme','dark'));updateSavedDot();updateResume();

// v38: home dashboard — resume, progress, quick actions.
// v40: «ليل» home — continue card, summary row, quick buttons.
function homeResume(){
 const p=last?getPart(last.kind,last.id):null,kind=p?last.kind:'eighth',cfg=PARTS[kind],part=p||getPart('eighth',1);
 const per={eighth:PER,quarter:PER/2,half:2}[kind]||PER,pos=Math.min(part.pos,per),pct=Math.round(pos*100/per);
 const where=(part.firstEighth||part.id)===1?'الفاتحة':`${sura(part.sura)} ${displayNumber(part.aya)}`;
 const head=p?'تابع من حيث توقفت':'ابدأ القراءة';
 return `<section class="nx-continue" aria-label="${head}"><div class="nx-continue-top"><span class="nx-kicker">${head}</span><button type="button" class="nx-verse" data-home="resume" aria-label="${head}: ${esc(norm(part.title))}">${esc(part.title)}</button><span class="nx-count">${cfg.label} ${displayNumber(pos)} من ${displayNumber(per)}</span></div><div class="nx-progress-row"><div class="nx-progress" role="img" aria-label="التقدم في الحزب ${pct}٪"><span style="width:${pct}%"></span></div><span class="nx-where">الحزب ${displayNumber(part.hizb)} · ${where}</span></div><div class="nx-buttons"><button type="button" class="nx-btn nx-btn--primary" data-home="resume">${icon('book')}اقرأ</button><button type="button" class="nx-btn" data-home="listen">${icon('rec-headphones')}استمع</button><button type="button" class="nx-btn" data-home="recite-part">${icon('mic')}سمّع</button></div></section>`;
}
function renderHome(){
 const total=D.eighths.length,done=[...completed].filter(id=>id<=total).length,unit=HAFS?'ربعًا':'ثمنًا';
 const reciter=window.ATHMAN_AYAH?.reciter?.().name||'القارئ';
 return `<section class="home nx-home" aria-label="الرئيسية"><div id="homeResume">${homeResume()}</div><div class="nx-stats"><button type="button" data-home="journal"><b>${displayNumber(done)}<small> / ${displayNumber(total)}</small></b><span>${unit} مراجَعًا</span></button><a href="#/saved"><b>${displayNumber(saved.size)}</b><span>مواضع محفوظة</span></a><button type="button" data-home="listen"><b class="nx-stat-name">${esc(reciter.split(' ').slice(-1)[0])}</b><span>القارئ</span></button></div></section>`;
}
function bindHome(){
 $$('[data-home]').forEach(b=>{if(b.dataset.bound)return;b.dataset.bound='1';b.addEventListener('click',async()=>{
  const k=b.dataset.home,go=()=>last?openPart(last.kind,last.id):openPart('eighth',1);
  if(k==='resume')go();
  else if(k==='recite')$('#listenAnywhere').click();
  else if(k==='journal')$('#practiceOpen').click();
  else if(k==='listen'){await go();setTimeout(()=>$('#recitationPlayer')?.click(),150)}
  else if(k==='recite-part'){await go();setTimeout(()=>{const l=$('#recitationListen');if(l&&!/إيقاف/.test(l.getAttribute('aria-label')||''))l.click()},150)}
 })});
}
function refreshHome(){const box=$('#homeResume');if(box){box.innerHTML=homeResume();bindHome()}}
function browseNav(){return `<nav class="browse-sections" aria-label="تقسيمات القرآن"><a class="selected" href="#/">${icon('grid')}<span>الأحزاب</span><b>60</b></a><a href="#/halves">${icon('half')}<span>الأنصاف</span><b>120</b></a>${HAFS?`<a href="#/eighths">${icon('quarter')}<span>الأرباع</span><b>240</b></a>`:`<a href="#/quarters">${icon('quarter')}<span>الأرباع</span><b>240</b></a><a href="#/eighths">${icon('layers')}<span>الأثمان</span><b>480</b></a>`}<a href="#/surahs">${icon('book')}<span>السور</span><b>114</b></a></nav>`}
function searchControls(placeholder,withJuz=true){return `<div class="search-panel"><label class="search-box">${icon('search')}<input id="searchInput" type="search" autocomplete="off" placeholder="${placeholder}" aria-label="${placeholder}" value="${esc(query)}"><button type="button" class="search-clear ${query?'visible':''}" id="clearSearch" aria-label="مسح البحث">${icon('close')}</button><kbd class="search-shortcut" aria-hidden="true">/</kbd></label>${withJuz?`<select class="juz-select" id="juzSelect" aria-label="تصفية حسب الجزء"><option value="">جميع الأجزاء</option>${Array.from({length:30},(_,i)=>`<option value="${i+1}" ${+juz===i+1?'selected':''}>الجزء ${displayNumber(i+1)}</option>`).join('')}</select>`:''}</div>`}
function viewToggle(){return `<div class="view-toggle" role="group" aria-label="طريقة العرض"><button data-view="grid" class="${view==='grid'?'selected':''}" aria-label="عرض البطاقات" aria-pressed="${view==='grid'}">${icon('grid')}</button><button data-view="list" class="${view==='list'?'selected':''}" aria-label="عرض القائمة" aria-pressed="${view==='list'}">${icon('list')}</button></div>`}
function rangeFilters(){return `<div class="filters" aria-label="تصفية حسب أرقام الأحزاب"><button class="filter-chip ${range===0?'active':''}" data-range="0" aria-pressed="${range===0}">الكل</button>${Array.from({length:6},(_,i)=>`<button class="filter-chip ${range===i+1?'active':''}" data-range="${i+1}" aria-pressed="${range===i+1}">${displayNumber(i*10+1)} – ${displayNumber((i+1)*10)}</button>`).join('')}<span class="result-count" id="resultCount"></span></div>`}

function renderListing(){
 detailId=null;
 const titles={hizbs:['فهرس الأحزاب','ستون حزبًا، مرتّبة حسب المصحف'],halves:['فهرس الأنصاف',HAFS?'120 نصفًا · لكل حزب نصفان، ولكل نصف ربعان':'120 نصفًا · لكل حزب نصفان، ولكل نصف أربعة أثمان'],quarters:['فهرس الأرباع','240 ربعًا · لكل حزب أربعة أرباع، ولكل ربع ثمنان'],eighths:HAFS?['فهرس الأرباع','بدايات أرباع الأحزاب الـ240 في مصحف المدينة برواية حفص']:['فهرس الأثمان','بدايات الأثمان الـ480، في مكان واحد'],surahs:['سور القرآن الكريم','من الفاتحة إلى الناس، 114 سورة'],saved:['مواضعي المحفوظة','أحزابك وأنصافك وأرباعك وأثمانك وسورك المحفوظة']};
 const [title,subtitle]=titles[mode],isDivision=['hizbs','halves','quarters','eighths'].includes(mode);
 const placeholders={hizbs:'ابحث ببداية الحزب، أو رقمه، أو اسم السورة...',halves:'ابحث ببداية النصف، أو رقم الحزب، أو السورة...',quarters:'ابحث ببداية الربع، أو رقم الحزب، أو السورة...',eighths:HAFS?'ابحث ببداية الربع، أو رقم الحزب، أو السورة...':'ابحث ببداية الثمن، أو رقم الحزب، أو السورة...',surahs:'ابحث باسم السورة أو رقمها...',saved:'ابحث في مواضعك المحفوظة...'};
 main.innerHTML=(mode==='hizbs'?renderHome()+browseNav():`<div class="secondary-page-top"><div class="page-icon">${icon({halves:'half',quarters:'quarter',eighths:'layers',surahs:'book',saved:'bookmark'}[mode])}</div><div><h1>${title}</h1><p>${subtitle}</p></div></div>`)+(mode==='hizbs'?`<div class="section-heading has-search"><div class="section-heading-text"><div class="section-title"><h2>${title}</h2></div><div class="section-caption">${subtitle}</div></div>${searchControls(placeholders[mode],isDivision)}<div class="section-tools">${viewToggle()}</div></div>`:`<div class="section-heading has-search"><span class="section-caption">${mode==='saved'?'إشاراتك محفوظة في هذا المتصفح':'اختر موضعًا لبدء القراءة'}</span>${searchControls(placeholders[mode],isDivision)}${viewToggle()}</div>`)+(isDivision?rangeFilters():'')+`<div id="cardsGrid" class="cards-grid ${view==='list'?'list-view':''}" aria-live="polite" aria-label="${title}"></div><div id="loadMoreRow" class="load-more-row"></div><p class="listing-note">${icon('info')} ${mode==='saved'?'مواضعك وإشاراتك تُحفظ تلقائيًا على جهازك.':(HAFS?'وفق تقسيم مصحف المدينة · أرقام الآيات برواية حفص عن عاصم':'وفق التقسيم المغربي للأثمان · أرقام الآيات برواية ورش عن نافع')+''}</p>`;
 renderResults();bindListingControls();if(mode==='hizbs')bindHome();
}
function divisionBadge(kind,label,attributes){const tag=kind==='hizb'?'a':'button';return `<${tag} class="division-badge division-badge--${kind}" ${tag==='button'?'type="button" ':''}${attributes}>${icon(kind==='hizb'?'grid':PARTS[kind].icon)}<span>${esc(label)}</span></${tag}>`}
function partBadge(kind,e){return divisionBadge(kind,`${PARTS[kind].label} ${ordinal(e.pos)}`,`data-open-kind="${kind}" data-part-id="${e.id}" aria-label="قراءة ${PARTS[kind].label} ${ordinal(e.pos)} من الحزب ${displayNumber(e.hizb)}"`)}
function hizbCard(h){const key=`h:${h.id}`,span=h.id===1?'الفاتحة والبقرة':sura(h.sura)+(h.sura!==h.endSura?' — '+sura(h.endSura):'');return `<article class="ix-card"><a class="ix-main" href="#/hizb/${h.id}" aria-label="الحزب ${ordinal(h.id)}، ${esc(norm(h.title))}">${seal(h.id)}<span class="ix-body"><span class="ix-kicker"><b>الحزب ${displayNumber(h.id)}</b><span>الجزء ${displayNumber(h.juz)}</span></span><span class="ix-title">${esc(h.title)}</span><span class="ix-meta">${span} · ${h.id===1?'أول المصحف':'الآية '+displayNumber(h.aya)}</span></span></a><div class="ix-side">${saveButton(key,'الحزب '+ordinal(h.id))}<span class="ix-chip">${HAFS?'4 أرباع':'8 أثمان'}</span></div></article>`}
function surahCard(s){return `<article class="ix-card ix-card--surah"><button type="button" class="ix-main" data-read-surah="${s.id}" aria-label="قراءة سورة ${s.name}">${seal(s.id)}<span class="ix-body"><span class="ix-kicker"><b>${s.revelation}</b><span>${ayahCount(s.ayahs)}</span></span><span class="ix-title">سورة ${s.name}</span><span class="ix-meta">تبدأ في الحزب ${displayNumber(Math.ceil(s.firstEighth/PER))}</span></span></button><div class="ix-side">${saveButton('s:'+s.id,'سورة '+s.name)}<span class="ix-chip">${icon('book')} قراءة</span></div></article>`}

function partIndexCard(kind,e){
 const cfg=PARTS[kind],label=cfg.label;
 return `<article class="ix-card"><button type="button" class="ix-main" data-open-kind="${kind}" data-part-id="${e.id}" aria-label="قراءة ${label} ${ordinal(e.pos)} من الحزب ${displayNumber(e.hizb)}">${seal(e.hizb)}<span class="ix-body"><span class="ix-kicker"><b>${label} ${ordinal(e.pos)}</b><span>الحزب ${displayNumber(e.hizb)} · الجزء ${displayNumber(e.juz)}</span></span><span class="ix-title">${esc(e.title)}</span><span class="ix-meta">${(e.firstEighth||e.id)===1?'الفاتحة ثم البقرة':'سورة '+sura(e.sura)+' · الآية '+displayNumber(e.aya)}${e.partial?' · من داخل الآية':''}</span></span></button><div class="ix-side">${saveButton(cfg.type+':'+e.id,label+' '+ordinal(e.pos))}<a class="ix-chip ix-chip--link" href="#/hizb/${e.hizb}?view=${kind}" aria-label="عرض تقسيمات الحزب ${ordinal(e.hizb)}">${icon('grid')} الحزب</a></div></article>`;
}

function matchesQuery(item,type){
 if(!query.trim())return true;const q=norm(query),bare=q.replace(/^(الحزب|حزب|السورة|سورة|الثمن|ثمن|النصف|نصف|الربع|ربع)\s*/,'');
 const id=type==='s'||type==='h'?item.id:item.hizb;
 if(/^\d+$/.test(bare))return id===Number(bare);
 const cfg=PARTS[KIND_BY_TYPE[type]],names=type==='s'?'':D.surahs.slice(item.sura-1,item.endSura||item.sura).map(s=>s.name).join(' ');
 const words=type==='s'?`${item.name} سورة ${item.name} ${item.revelation}`:`${item.title} ${names} الحزب ${ordinal(id)} ${id} ${cfg?cfg.label+' '+ordinal(item.pos):''}`;
 const text=norm(words);return q.split(' ').filter(Boolean).every(t=>text.includes(t));
}
function filteredItems(){
 const listType=TYPE_BY_MODE[mode];
 const items=listType?BOOKMARK_DATA[listType].map(item=>({type:listType,item})):[...saved].map(k=>{const [type,id]=k.split(':');return {type,item:BOOKMARK_DATA[type]?.[+id-1]}}).filter(x=>x.item);
 return items.filter(({type,item})=>matchesQuery(item,type)&&(!juz||+item.juz===+juz)&&(!range||((type==='h'?item.id:item.hizb)>=(range-1)*10+1&&(type==='h'?item.id:item.hizb)<=range*10)));
}
function renderResults(){
 const results=filteredItems(),shown=results.slice(0,limit);const grid=$('#cardsGrid');
 if($('#resultCount')){
  const n=results.length,units={hizbs:['حزبان','أحزاب','حزبًا'],halves:['نصفان','أنصاف','نصفًا'],quarters:['ربعان','أرباع','ربعًا'],eighths:HAFS?['ربعان','أرباع','ربعًا']:['ثمنان','أثمان','ثمنًا']}[mode]||['موضعان','مواضع','موضعًا'];
  $('#resultCount').textContent=n===0?'لا نتائج':n===1?'نتيجة واحدة':n===2?units[0]:`${displayNumber(n)} ${n<=10?units[1]:units[2]}`;
 }
 if(!results.length){const noSaved=mode==='saved'&&saved.size===0;grid.innerHTML=`<div class="empty-state">${icon(noSaved?'bookmark':'search')}<h3>${noSaved?'مواضع تستحقّ العودة.':'لم نعثر على نتائج'}</h3><p>${noSaved?'احفظ أي حزب أو نصف أو ربع أو ثمن أو سورة لتجدها هنا.':'جرّب بداية أخرى أو امسح عوامل التصفية.'}</p><button class="primary-button" ${noSaved?'data-go-home':'data-reset-filters'}>${noSaved?'تصفّح الأحزاب':'عرض الكل'} ${icon('arrow')}</button></div>`}else grid.innerHTML=shown.map(({type,item})=>type==='h'?hizbCard(item):KIND_BY_TYPE[type]?partIndexCard(KIND_BY_TYPE[type],item):surahCard(item)).join('');
 $('#loadMoreRow').innerHTML=results.length>limit?`<button class="load-more" id="loadMore">عرض المزيد <span>(${displayNumber(results.length-limit)})</span> ${icon('down')}</button>`:'';
 $('#clearSearch').classList.toggle('visible',!!query);bindCardActions(grid);
 $('#loadMore')?.addEventListener('click',()=>{limit+=mode==='eighths'?24:12;renderResults()});
 $('[data-reset-filters]')?.addEventListener('click',()=>{query='';juz='';range=0;limit=12;renderListing();$('#searchInput').focus()});
 $('[data-go-home]')?.addEventListener('click',()=>location.hash='#/');
}
function bindListingControls(){
 $('#searchInput').addEventListener('input',e=>{query=e.target.value;limit=mode==='eighths'?24:12;renderResults()});
 $('#clearSearch').addEventListener('click',()=>{query='';$('#searchInput').value='';renderResults();$('#searchInput').focus()});
 $('#juzSelect')?.addEventListener('change',e=>{juz=e.target.value;limit=12;renderResults()});
 $$('[data-range]').forEach(b=>b.addEventListener('click',()=>{range=+b.dataset.range;limit=12;$$('[data-range]').forEach(x=>{x.classList.toggle('active',+x.dataset.range===range);x.setAttribute('aria-pressed',String(+x.dataset.range===range))});renderResults()}));
 $$('[data-view]').forEach(b=>b.addEventListener('click',()=>{view=b.dataset.view;store('view',view);$('#cardsGrid').classList.toggle('list-view',view==='list');$$('[data-view]').forEach(x=>{x.classList.toggle('selected',x.dataset.view===view);x.setAttribute('aria-pressed',String(x.dataset.view===view))})}));
}
function bindCardActions(el=document){
 $$('[data-save]',el).forEach(b=>b.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();toggleSaved(b.dataset.save)}));
 $$('[data-open-kind]',el).forEach(b=>b.addEventListener('click',()=>openPart(b.dataset.openKind,+b.dataset.partId)));
 $$('[data-read-surah]',el).forEach(b=>b.addEventListener('click',()=>openSurah(+b.dataset.readSurah)));
}
function toggleSaved(key){
 if(saved.has(key)){saved.delete(key);toast('أُزيل الموضع من المحفوظات')}else{saved.add(key);toast('حُفظ الموضع للعودة إليه')}
 store('saved',[...saved]);updateSavedDot();
 $$('[data-save]').filter(b=>b.dataset.save===key).forEach(b=>{b.classList.toggle('is-saved',saved.has(key));b.setAttribute('aria-pressed',String(saved.has(key)));b.setAttribute('aria-label',(saved.has(key)?'إزالة الموضع من المحفوظات':'حفظ الموضع'))});
 if(mode==='saved'&&!detailId&&$('#cardsGrid'))renderResults();
}
const fraction=p=>(HAFS?{1:'بداية الحزب',2:'ربع الحزب',3:'نصف الحزب',4:'ثلاثة أرباع الحزب'}:{1:'بداية الحزب',2:'ثمن الحزب',3:'ربع الحزب',4:'ثلاثة أثمان',5:'نصف الحزب',6:'خمسة أثمان',7:'ثلاثة أرباع',8:'الثمن الأخير'})[p];

function doneButton(e,kind='eighth'){
 const done=DIV.isReviewed(e,completed);
 return `<button class="done-button ${done?'is-done':''}" data-review="${kind}:${e.id}" aria-pressed="${done}"><span class="done-box">${icon('check')}</span> تمت المراجعة</button>`;
}
function partDetailCard(kind,e){
 const cfg=PARTS[kind],label=cfg.label,first=e.firstEighth||e.id,lastEighth=e.lastEighth||e.id;
 const withinFirst=(first-1)%PER+1,withinLast=(lastEighth-1)%PER+1;
 const hint=kind==='half'?(HAFS?`الربعان ${displayNumber(withinFirst)} و${displayNumber(withinLast)}`:`الأثمان ${displayNumber(withinFirst)} — ${displayNumber(withinLast)}`):kind==='quarter'?`الثمنان ${displayNumber(withinFirst)} و${displayNumber(withinLast)}`:fraction(e.pos);
 return `<article class="eighth-card division-card" id="${kind}-${e.id}"><div class="card-division">${partBadge(kind,e)}<span class="division-coverage">${hint}</span></div><button class="eighth-main" data-open-kind="${kind}" data-part-id="${e.id}" aria-label="قراءة ${label} ${ordinal(e.pos)}، ${esc(norm(e.title))}"><span class="eighth-order">${displayNumber(e.pos)}</span><div class="eighth-body"><h3 class="eighth-title">${esc(e.title)}</h3><div class="eighth-meta">${first===1?'الفاتحة ثم البقرة · بداية المصحف':'سورة '+sura(e.sura)+' · الآية '+displayNumber(e.aya)}</div>${e.partial?'<div class="partial-label">تبدأ من داخل الآية</div>':''}</div></button><div class="eighth-bottom"><button class="read-action" data-open-kind="${kind}" data-part-id="${e.id}">${icon('book')} قراءة ${label} ${icon('arrow')}</button><div class="eighth-bottom-right">${doneButton(e,kind)}${saveButton(cfg.type+':'+e.id,label+' '+ordinal(e.pos))}</div></div></article>`;
}
function renderDetail(id,kind='eighth'){
 const h=D.hizbs[id-1];if(!h){location.hash='#/';return}detailId=id;detailKind=PARTS[kind]?kind:'eighth';mode='hizbs';
 main.innerHTML=`<div class="breadcrumb"><a href="#/">فهرس الأحزاب</a>${icon('chevron')}<span>الحزب ${ordinal(id)}</span></div><section class="detail-hero"><div class="detail-number" aria-hidden="true">${displayNumber(id)}</div><div><div class="detail-kicker">الحزب ${ordinal(id)} · الجزء ${displayNumber(h.juz)}</div><h1 class="detail-title">${esc(h.title)}</h1><div class="detail-meta"><span>${id===1?'الفاتحة والبقرة':'سورة '+sura(h.sura)+(h.endSura!==h.sura?' — '+sura(h.endSura):'')}</span><span>${HAFS?'نصفان · 4 أرباع':'نصفان · 4 أرباع · 8 أثمان'}</span></div></div><div class="detail-actions">${saveButton('h:'+id,'الحزب '+ordinal(id))}</div></section><div class="detail-pager"><button class="pager-button prev" id="prevHizb" ${id===1?'disabled':''}>${icon('arrow')} الحزب السابق</button><span>${displayNumber(id)} من 60</span><button class="pager-button" id="nextHizb" ${id===60?'disabled':''}>الحزب التالي ${icon('arrow')}</button></div><div class="division-toolbar"><div class="division-switch" role="group" aria-label="طريقة تقسيم الحزب"><button data-detail-kind="half" aria-pressed="false">${icon('half')} الأنصاف <small>2</small></button>${HAFS?`<button data-detail-kind="eighth" aria-pressed="false">${icon('quarter')} الأرباع <small>4</small></button></div><p>كل نصفٍ ربعان.</p>`:`<button data-detail-kind="quarter" aria-pressed="false">${icon('quarter')} الأرباع <small>4</small></button><button data-detail-kind="eighth" aria-pressed="false">${icon('layers')} الأثمان <small>8</small></button></div><p>كل نصفٍ ربعان، وكل ربعٍ ثمنان.</p>`}</div><div class="eighths-heading"><h2 id="partsHeading"></h2><span id="partsHint"></span></div><div id="detailParts" class="eighths-list" aria-live="polite" aria-labelledby="partsHeading"></div><div class="progress-card" id="progressCard"></div><p class="listing-note">${icon('info')} أرقام الآيات حسب ${R.count} ل${R.full}. ${id===1?'يشمل أول تقسيم سورة الفاتحة.':''}</p>`;
 $('#prevHizb').addEventListener('click',()=>location.hash='#/hizb/'+(id-1)+'?view='+detailKind);$('#nextHizb').addEventListener('click',()=>location.hash='#/hizb/'+(id+1)+'?view='+detailKind);
 bindCardActions($('.detail-hero'));
 $$('[data-detail-kind]').forEach(b=>b.addEventListener('click',()=>{detailKind=b.dataset.detailKind;history.replaceState(null,'',`#/hizb/${id}?view=${detailKind}`);renderDetailParts()}));
 renderDetailParts();renderProgress();
}
function renderDetailParts(){
 const cfg=PARTS[detailKind],parts=cfg.list.filter(e=>e.hizb===detailId);
 $('#partsHeading').textContent={half:'نصفا الحزب',quarter:'أرباع الحزب الأربعة',eighth:HAFS?'أرباع الحزب الأربعة':'أثمان الحزب الثمانية'}[detailKind];
 $('#partsHint').textContent=`اختر ${cfg.label} لقراءة آياته`;
 $$('[data-detail-kind]').forEach(b=>{const selected=b.dataset.detailKind===detailKind;b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected))});
 $('#detailParts').innerHTML=parts.map(e=>partDetailCard(detailKind,e)).join('');
 bindCardActions($('#detailParts'));bindDone($('#detailParts'));
}
function renderProgress(){if(!detailId||!$('#progressCard'))return;const count=D.eighths.slice((detailId-1)*PER,detailId*PER).filter(e=>completed.has(e.id)).length;$('#progressCard').innerHTML=`<span>مراجعة الحزب</span><div class="progress-track" role="progressbar" aria-label="تقدّم مراجعة الحزب" aria-valuenow="${count}" aria-valuemin="0" aria-valuemax="${PER}"><span style="width:${count*100/PER}%"></span></div><span>${displayNumber(count)} / ${PER} ${HAFS?'أرباع':'أثمان'}</span>`}
function toggleReviewed(kind,id){
 const part=getPart(kind,id);if(!part)return;
 const reviewed=!DIV.isReviewed(part,completed);DIV.setReviewed(part,completed,reviewed);store('completed',[...completed]);
 $$('[data-review]').forEach(b=>{const [k,i]=b.dataset.review.split(':'),p=getPart(k,+i);if(!p)return;const done=DIV.isReviewed(p,completed);b.classList.toggle('is-done',done);b.setAttribute('aria-pressed',String(done))});
 renderProgress();toast(reviewed?'سُجّلت مراجعة هذا '+PARTS[kind].label:'أُلغي تسجيل المراجعة');
}
function bindDone(el){$$('[data-review]',el).forEach(b=>b.addEventListener('click',()=>{const [kind,id]=b.dataset.review.split(':');toggleReviewed(kind,+id)}))}
function loadQuran(){if(!quranPromise)quranPromise=fetch(R.quran||'assets/quran.json').then(r=>{if(!r.ok)throw Error('data');return r.json()}).then(q=>(quranData=q)).catch(e=>{quranPromise=null;throw e});return quranPromise}
function ensureRecitationCorpus(q){if(!recitationCorpus)recitationCorpus=new window.ATHMAN_RECITATION.Corpus(q.map(([sura,aya,text])=>({sura,aya,text,label:`سورة ${suraName(sura)}، الآية ${aya}`})));return recitationCorpus}

function readerBaseHash(){
 const [path,search='']=(location.hash||'#/').split('?'),params=new URLSearchParams(search);
 for(const key of ['thumn','half','quarter','surah'])params.delete(key);
 return path+(params.size?'?'+params.toString():'');
}
function prepareReader(kind,id,q){
 recitationController?.destroy();recitationController=null;
 if(!reader.open)returnHash=readerBaseHash();
 readerKind=kind;readerId=id;const cfg=PARTS[kind],e=cfg?getPart(kind,id):null,s=kind==='surah'?D.surahs[id-1]:null;
 const title=e?e.title:'سورة '+s.name,kicker=e?`الحزب ${ordinal(e.hizb)} · ${cfg.label} ${ordinal(e.pos)}`:`${s.revelation} · ${ayahCount(s.ayahs)} · ${R.full}`;
 const key=e?cfg.type+':'+id:'s:'+id;
 $('#readerContent').innerHTML=`<div class="reader-toolbar"><button class="icon-button" data-close-reader aria-label="إغلاق القراءة">${icon('close')}</button><div class="reader-heading"><span>${kicker}</span><h2 id="readerTitle">${esc(title)}</h2></div><div class="reader-tools"><button class="recitation-toggle" id="recitationToggle" type="button" aria-label="تسميع وإخفاء الآيات" aria-pressed="false" disabled>${icon('mic')}تسميع</button><button class="font-button" id="fontSmaller" aria-label="تصغير الخط">أ−</button><button class="font-button" id="fontLarger" aria-label="تكبير الخط">أ+</button><button class="icon-button" id="copyPassage" aria-label="نسخ النص">${icon('copy')}</button>${saveButton(key,'الموضع')}</div></div><div class="reader-reference">${e?`${'سورة '+sura(e.sura)+'، الآية '+displayNumber(e.aya)} — ${sura(e.endSura)}، الآية ${displayNumber(e.endAya)}`:`سورة ${s.name} كاملة`} · ترقيم ${R.label}</div><div id="recitationMount"></div><div class="reader-text" id="readerText" style="--quran-size:${fontSize}px"></div><p class="reader-source">${R.source}</p><div class="reader-bottom"><button class="pager-button prev" id="readerPrev" ${id===1?'disabled':''}>${icon('arrow')} ${e?cfg.label+' السابق':'السورة السابقة'}</button>${e?doneButton(e,kind):`<a class="primary-button" href="#/hizb/${Math.ceil(s.firstEighth/PER)}" data-close-reader>موضع بداية السورة ${icon('layers')}</a>`}<button class="pager-button" id="readerNext" ${id===(e?cfg.list.length:114)?'disabled':''}>${e?cfg.label+' التالي':'السورة التالية'} ${icon('arrow')}</button></div>`;
 $('#readerPrev').addEventListener('click',()=>e?openPart(kind,id-1):openSurah(id-1));$('#readerNext').addEventListener('click',()=>e?openPart(kind,id+1):openSurah(id+1));
 $$('[data-close-reader]',reader).forEach(b=>b.addEventListener('click',()=>closeReader(b.tagName==='A')));
 $('#fontSmaller').addEventListener('click',()=>adjustFont(-2));$('#fontLarger').addEventListener('click',()=>adjustFont(2));
 $('#copyPassage').addEventListener('click',copyPassage);bindCardActions(reader);bindDone(reader);reader.scrollTop=0;
 const hash=e?`#/hizb/${e.hizb}?view=${kind}&${cfg.query}=${id}`:`#/surahs?surah=${id}`;history.replaceState(null,'',hash);
 $('#readerText').innerHTML=e?passageHTML(q.slice(e.startIndex,e.endIndex+1),e):passageHTML(q.filter(v=>v[0]===id));
 mountRecitation(q);
 // Build the complete modern reader in one task BEFORE opening the dialog.
 // Network waits stay on the current screen; no legacy reader/loading flash.
 if(!reader.open){reader.showModal();document.body.style.overflow='hidden'}
}
function mountRecitation(q){
 ensureRecitationCorpus(q);
 recitationController=window.ATHMAN_RECITATION_UI.mount({reader,source:$('#readerText'),host:$('#recitationMount'),toggle:$('#recitationToggle'),fontSize,corpus:recitationCorpus,study:practiceStore,onJournalOpen:openJournal,resolveLocation:ref=>followReaderLocation(ref,q),adjacentReference:direction=>adjacentReaderReference(direction,q),contextFor:u=>D.eighths.findLast(e=>e.sura<u.sura||e.sura===u.sura&&e.aya<=u.aya)||{}});
 recitationController.open();
}
const suraName=n=>D.surahs[n-1]?.name||'';
function adjacentReaderReference(direction,q){
 if(!reader.open||![-1,1].includes(direction))return null;
 const id=readerId+direction;
 if(readerKind==='surah'){const pos=recitationCorpus.position(id,1);return pos===null?null:recitationCorpus.reference(pos)}
 const part=PARTS[readerKind]?getPart(readerKind,id):null;if(!part)return null;
 const word=part.startOffset?window.ATHMAN_RECITATION.sourceWords(q[part.startIndex][2].slice(0,part.startOffset)).length:0;
 return recitationCorpus.reference(recitationCorpus.starts[part.startIndex]+word);
}
function containsReadingWord(part,index,word,q){
 if(index<part.startIndex||index>part.endIndex)return false;
 const count=recitationCorpus.units[index].words.length;
 const start=index===part.startIndex&&part.startOffset?window.ATHMAN_RECITATION.sourceWords(q[index][2].slice(0,part.startOffset)).length:0;
 const end=index===part.endIndex&&part.endOffset!==null?Math.min(count,window.ATHMAN_RECITATION.sourceWords(q[index][2].slice(0,part.endOffset)).length):count;
 return word>=start&&word<end;
}
function followReaderLocation(ref,q){
 if(!reader.open)return false;
 const kind=readerKind==='surah'?'surah':PARTS[readerKind]?readerKind:'eighth';
 const part=kind==='surah'?null:PARTS[kind].list.find(e=>containsReadingWord(e,ref.index,ref.word,q));
 if(kind!=='surah'&&!part)return false;
 const id=part?part.id:ref.sura,cfg=PARTS[kind],s=kind==='surah'?D.surahs[id-1]:null;
 readerKind=kind;readerId=id;
 $('#readerText').innerHTML=part?passageHTML(q.slice(part.startIndex,part.endIndex+1),part):passageHTML(q.filter(v=>v[0]===id));
 $('#readerTitle').textContent=part?part.title:'سورة '+s.name;
 $('.reader-heading>span',reader).textContent=part?`الحزب ${ordinal(part.hizb)} · ${cfg.label} ${ordinal(part.pos)}`:`${s.revelation} · ${ayahCount(s.ayahs)} · ${R.full}`;
 $('.reader-reference',reader).textContent=part?`سورة ${sura(part.sura)}، الآية ${part.aya} — ${sura(part.endSura)}، الآية ${part.endAya} · ترقيم ورش`:`سورة ${s.name} كاملة · ترقيم ورش`;
 const saveHost=document.createElement('div');saveHost.innerHTML=saveButton(part?cfg.type+':'+id:'s:'+id,'الموضع');
 $('.reader-tools .save-button',reader).replaceWith(saveHost.firstElementChild);bindCardActions($('.reader-tools',reader));
 const bottom=$('.reader-bottom',reader);
 bottom.innerHTML=`<button class="pager-button prev" id="readerPrev" ${id===1?'disabled':''}>${icon('arrow')} ${part?cfg.label+' السابق':'السورة السابقة'}</button>${part?doneButton(part,kind):`<a class="primary-button" href="#/hizb/${Math.ceil(s.firstEighth/PER)}" data-follow-close>موضع بداية السورة ${icon('layers')}</a>`}<button class="pager-button" id="readerNext" ${id===(part?cfg.list.length:114)?'disabled':''}>${part?cfg.label+' التالي':'السورة التالية'} ${icon('arrow')}</button>`;
 $('#readerPrev').addEventListener('click',()=>part?openPart(kind,id-1):openSurah(id-1));$('#readerNext').addEventListener('click',()=>part?openPart(kind,id+1):openSurah(id+1));
 $('[data-follow-close]',bottom)?.addEventListener('click',()=>closeReader(true));bindDone(bottom);
 if(part){last={kind,id,eighth:part.firstEighth||part.id,time:Date.now()};store('last',last);updateResume()}
 history.replaceState(null,'',part?`#/hizb/${part.hizb}?view=${kind}&${cfg.query}=${id}`:`#/surahs?surah=${id}`);
 return true;
}
function basmala(){return `<div class="basmala">${R.basmala}</div>`}
function passageHTML(verses,e=null){
 let html='';const partLabel=e?PARTS[e.kind||'eighth'].label:'الثمن';
 for(const [idx,v] of verses.entries()){
  const [sn,an,raw]=v;let text=raw;
  if(e&&idx===0&&e.startOffset)text=text.slice(e.startOffset);
  if(e&&idx===verses.length-1&&e.endOffset!==null)text=text.slice(0,e.endOffset).replace(/\s*۞\s*$/,'');
  if(an===1){html+=`<div class="surah-banderole">سورة ${sura(sn)}</div>`;if(sn!==9&&!(HAFS&&sn===1))html+=basmala()}
  if(e&&idx===0&&e.partial)html+='<span class="reader-note">يبدأ هذا '+partLabel+' من داخل الآية '+displayNumber(e.aya)+'، عند الكلمات الآتية:</span>';
  // The source font encodes verse numbers as glyphs. Render only the number
  // in the UI font, after applying the original partial-verse boundaries.
  const marker=String.fromCharCode(0xfbff+an),hasNumber=text.endsWith(marker);
  if(hasNumber)text=text.slice(0,-1).trimEnd();
  const startWord=e&&idx===0&&e.startOffset?window.ATHMAN_RECITATION.sourceWords(raw.slice(0,e.startOffset)).length:0;
  html+=`<span class="verse" data-sura="${sn}" data-aya="${an}" data-start-word="${startWord}" aria-label="سورة ${sura(sn)}، الآية ${displayNumber(an)}">${esc(text)}${hasNumber?` <span class="verse-number" dir="rtl" aria-hidden="true">﴿<bdi dir="ltr">${displayNumber(an)}</bdi>﴾</span>`:''}</span> `;
 }
 if(e&&e.endOffset!==null)html+='<span class="reader-note">ينتهي هذا '+partLabel+' داخل الآية؛ وتبدأ بقيّتها في '+partLabel+' التالي.</span>';
 return html;
}

async function openPart(kind,id,{listen=false}={}){
 if(!Number.isInteger(id)||id<1)return;const e=getPart(kind,id);if(!e)return;
 last={kind,id,eighth:e.firstEighth||e.id,time:Date.now()};store('last',last);updateResume();window.ATHMAN_STATS?.track(listen?'recite':'read',kind);
 return openReader(kind,id,{listen});
}
async function openSurah(id){
 if(!Number.isInteger(id)||id<1||id>114)return;window.ATHMAN_STATS?.track('surah',id);return openReader('surah',id);
}
async function openReader(kind,id,{listen=false}={}){
 const seq=++readerSequence;main.setAttribute('aria-busy','true');
 try{
  const q=quranData||await loadQuran();if(seq!==readerSequence)return;
  prepareReader(kind,id,q);if(listen)recitationController.startListening();
 }catch{if(seq===readerSequence){toast('تعذّر فتح الآيات. تحقق من الاتصال ثم اضغط المقطع مجددًا.')}}
 finally{if(seq===readerSequence)main.removeAttribute('aria-busy')}
}
function adjustFont(amount){fontSize=Math.max(22,Math.min(46,fontSize+amount));$('#readerText').style.setProperty('--quran-size',fontSize+'px');recitationController?.updateFont(fontSize);store('font',fontSize)}
async function copyPassage(){try{const content=$('#readerText');if($('.reader-loading',content)||$('.reader-error',content)){toast('انتظر حتى تظهر الآيات');return}const text=[...content.querySelectorAll('.verse')].map(v=>{const copy=v.cloneNode(true);$('.verse-number',copy)?.remove();return copy.textContent.trim()+' '+verseNumberText(v.dataset.aya)}).join('\n');await navigator.clipboard.writeText(text);toast('نُسخ نص القراءة')}catch{toast('تعذّر النسخ. يمكنك تحديد النص ونسخه.') }}
function closeReader(navigating=false){readerSequence++;main.removeAttribute('aria-busy');if(!reader.open)return;window.ATHMAN_AYAH?.closeSheet();window.ATHMAN_AYAH?.player.stop();recitationController?.destroy();recitationController=null;reader.close();if(!navigating&&returnHash)history.replaceState(null,'',returnHash);returnHash=null;document.body.style.overflow='';if(!navigating&&mode==='hizbs'&&!detailId)refreshHome()}
reader.addEventListener('cancel',event=>{event.preventDefault();closeReader()});
reader.addEventListener('click',event=>{if(event.target===reader){const r=reader.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)closeReader()}});
function setActiveNav(key){const tab=detailId||['hizbs','halves','quarters','eighths'].includes(key)?'home':key;$$('[data-tab]').forEach(x=>{const on=x.dataset.tab===tab;x.classList.toggle('active',on);if(on)x.setAttribute('aria-current','page');else x.removeAttribute('aria-current')});$$('[data-nav]').forEach(x=>{x.classList.toggle('active',x.dataset.nav===key);x.toggleAttribute('aria-current',x.dataset.nav===key);if(x.dataset.nav===key)x.setAttribute('aria-current','page')})}
const mobileMedia=matchMedia('(max-width:760px)');
function syncSidebar(){$('#sidebar').inert=mobileMedia.matches&&!$('#sidebar').classList.contains('open')}
mobileMedia.addEventListener('change',syncSidebar);
function closeMenu(){$('#sidebar').classList.remove('open');$('#mobileShade').classList.remove('show');$('#menuButton').setAttribute('aria-expanded','false');syncSidebar()}
function route(){
 closeReader(true);closeMenu();
 const hash=location.hash||'#/',[path,search='']=hash.split('?'),params=new URLSearchParams(search),match=path.match(/^#\/hizb\/(\d+)$/);
 const previousMode=mode;
 if(match){
  const id=+match[1];if(id<1||id>60){location.hash='#/';return}
  const readKind=Object.keys(PARTS).find(kind=>params.has(PARTS[kind].query));
  renderDetail(id,readKind||params.get('view')||'eighth');setActiveNav('hizbs');document.title=`الحزب ${ordinal(id)} — ${norm(D.hizbs[id-1].title)} | أثمان`;
  if(readKind){const partId=+params.get(PARTS[readKind].query),part=getPart(readKind,partId);if(part?.hizb===id)openPart(readKind,partId)}
 }
 else{
  mode=({'#/':'hizbs','#/halves':'halves','#/quarters':'quarters','#/eighths':'eighths','#/surahs':'surahs','#/saved':'saved'})[path]||'hizbs';
  if(HAFS&&mode==='quarters'){location.replace('#/eighths');return}
  if(mode!==previousMode){query='';juz='';range=0;limit=mode==='eighths'?24:12}
  renderListing();setActiveNav(mode);document.title='أثمان — دليل أحزاب القرآن الكريم';
  if(mode==='surahs'&&params.has('surah')){const sid=+params.get('surah');if(sid>=1&&sid<=114){returnHash=path;openSurah(sid)}}
 }
 window.scrollTo({top:0,behavior:'instant'});
}
window.addEventListener('hashchange',route);
function openJournal(){closeMenu();recitationController?.pause();if(!studyPanel)studyPanel=window.ATHMAN_STUDY.mount({dialog:$('#studyDialog'),store:practiceStore,data:D,openReference:async ref=>{await openSurah(ref.sura);recitationController?.focusReference(ref)}});studyPanel.open()}
$('#practiceOpen').addEventListener('click',openJournal);
$$('[data-tab-action]').forEach(b=>b.addEventListener('click',()=>b.dataset.tabAction==='recite'?$('#listenAnywhere').click():$('#menuButton').click()));
$('#listenAnywhere').addEventListener('click',()=>openPart(last?.kind||'eighth',last?.id||1,{listen:true}));
// v42: anonymous statistics toggle and data moved from the old address.
try{const n=sessionStorage.getItem('athman-imported'),from=sessionStorage.getItem('athman-legacy-now');sessionStorage.removeItem('athman-imported');sessionStorage.removeItem('athman-legacy-now');
 const installed=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
 // من فتح أيقونة التطبيق القديم: ندعوه إلى تثبيت أثمان من عنوانه الجديد.
 if(from==='app'&&!installed)setTimeout(()=>{toast(n?'نُقلت بياناتك. انتقل أثمان إلى عنوان جديد: ثبّته من جديد، ثم احذف الأيقونة القديمة.':'انتقل أثمان إلى عنوان جديد: ثبّته من جديد، ثم احذف الأيقونة القديمة.');setTimeout(()=>document.querySelector('[data-install-open]')?.click(),1800)},600);
 else if(n)setTimeout(()=>toast('نُقلت بياناتك من العنوان القديم: المحفوظات والمراجعة والإعدادات.'),600);
}catch{}
// v40: interface accent (mint by default, amber, coral).
function setAccent(a){if(!['mint','amber','coral'].includes(a))a='mint';document.documentElement.dataset.accent=a;$$('[data-accent-pick]').forEach(b=>b.setAttribute('aria-checked',String(b.dataset.accentPick===a)))}
setAccent(readStore('accent','mint'));
$$('[data-accent-pick]').forEach(b=>b.addEventListener('click',()=>{setAccent(b.dataset.accentPick);store('accent',b.dataset.accentPick)}));
$('#themeButton').addEventListener('click',()=>{const theme=document.documentElement.dataset.theme==='dark'?'light':'dark';setTheme(theme);store('theme',theme)});
$('#menuButton').setAttribute('aria-expanded','false');$('#menuButton').setAttribute('aria-controls','sidebar');
$('#menuButton').addEventListener('click',()=>{const open=!$('#sidebar').classList.contains('open');$('#sidebar').classList.toggle('open',open);$('#mobileShade').classList.toggle('show',open);$('#menuButton').setAttribute('aria-expanded',String(open));syncSidebar()});$('#mobileShade').addEventListener('click',closeMenu);
$('#resumeSide').addEventListener('click',()=>{closeMenu();if(last)openPart(last.kind,last.id);else location.hash='#/hizb/1'});
const about=$('#aboutDialog');
['#aboutButton','#aboutSide','#footerAbout'].forEach(s=>$(s).addEventListener('click',()=>{closeMenu();about.showModal()}));
$('#aboutClose').addEventListener('click',()=>about.close());$('#aboutDone').addEventListener('click',()=>{about.close();location.hash='#/'});
about.addEventListener('click',event=>{if(event.target===about){const r=about.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)about.close()}});
document.addEventListener('keydown',event=>{if(event.key==='/'&&!reader.open&&!about.open&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)){const input=$('#searchInput');if(input){event.preventDefault();input.focus()}}if(event.key==='Escape')closeMenu()});
$('.skip-link').addEventListener('click',event=>{event.preventDefault();main.focus();main.scrollIntoView({behavior:'instant'})});
// Start local-data loading while browsing, not after the first reading click.
loadQuran().then(ensureRecitationCorpus).catch(()=>{});
route();
if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).catch(()=>{}));
