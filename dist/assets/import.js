/* أثمان — استقبال القادمين من العنوان القديم (GitHub Pages) وبياناتهم.
   يعمل قبل riwaya.js حتى تُقرأ الرواية والمحفوظات المنقولة من أول تحميل.
   athman-from=app|web: هل كان التطبيق القديم مثبّتًا (يُحتسب في الإحصاءات تثبيتًا سابقًا). */
(function(){
 'use strict';
 var hash=location.hash||'';
 var from=/[#&]athman-from=(app|web)(?=&|$)/.exec(hash),m=/[#&]athman-import=([A-Za-z0-9_-]+)/.exec(hash);
 if(!from&&!m)return;
 var moved=0;
 if(from){try{
  if(localStorage.getItem('athman-legacy')!=='app')localStorage.setItem('athman-legacy',from[1]);
  sessionStorage.setItem('athman-legacy-now',from[1]);
 }catch(e){}}
 if(m){try{
  var b64=m[1].replace(/-/g,'+').replace(/_/g,'/');while(b64.length%4)b64+='=';
  var bin=atob(b64),bytes=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
  var data=JSON.parse(new TextDecoder().decode(bytes));
  Object.keys(data).forEach(function(k){
   if(!/^athman[-:]/.test(k)||typeof data[k]!=='string')return;
   if(k==='athman-vid'||k==='athman-stats-off'||k==='athman-legacy')return;
   if(localStorage.getItem(k)===null){localStorage.setItem(k,data[k]);moved++}
  });
 }catch(e){}}
 var rest=hash.replace(/[#&]athman-(?:import|from)=[A-Za-z0-9_-]*/g,'');
 history.replaceState(null,'',location.pathname+location.search+(rest?(rest.charAt(0)==='#'?rest:'#'+rest.replace(/^&/,'')):''));
 if(moved){try{sessionStorage.setItem('athman-imported',String(moved))}catch(e){}}
})();
