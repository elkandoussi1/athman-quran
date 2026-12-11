/* أثمان — استقبال البيانات المنقولة من العنوان القديم (GitHub Pages).
   يعمل قبل riwaya.js حتى تُقرأ الرواية والمحفوظات المنقولة من أول تحميل. */
(function(){
 'use strict';
 var m=/[#&]athman-import=([A-Za-z0-9_-]+)/.exec(location.hash||'');
 if(!m)return;
 var moved=0;
 try{
  var b64=m[1].replace(/-/g,'+').replace(/_/g,'/');while(b64.length%4)b64+='=';
  var bin=atob(b64),bytes=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
  var data=JSON.parse(new TextDecoder().decode(bytes));
  Object.keys(data).forEach(function(k){
   if(!/^athman[-:]/.test(k)||typeof data[k]!=='string')return;
   if(k==='athman-vid')return;
   if(localStorage.getItem(k)===null){localStorage.setItem(k,data[k]);moved++}
  });
 }catch(e){}
 history.replaceState(null,'',location.pathname+location.search+(location.hash.replace(/[#&]?athman-import=[A-Za-z0-9_-]+/,'')||''));
 if(moved){try{sessionStorage.setItem('athman-imported',String(moved))}catch(e){}}
})();
