// Safari حقيقي على محاكي iOS (safaridriver)
const {spawn,execSync}=require('child_process'),fs=require('fs'),path=require('path');const flows=require('./flows');
const [,,dev,only]=process.argv; const P=4500+Math.floor(Math.random()*400);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const S=await require('./server')(8800); const drv=spawn('safaridriver',['-p',P],{stdio:'inherit'}); await sleep(2000);
 drv.on('exit',(c,g)=>console.log('safaridriver exit',c,g));
 const wd=(m,u,b)=>new Promise((res,rej)=>{const d=b?JSON.stringify(b):'';const q=require('http').request({host:'localhost',port:P,path:u,method:m,headers:{'content-type':'application/json','content-length':Buffer.byteLength(d)}},r=>{let t='';r.setEncoding('utf8');r.on('data',x=>t+=x);r.on('end',()=>{let j;try{j=JSON.parse(t)}catch(e){return rej(Error('bad '+r.statusCode+' '+t.slice(0,200)))}if(r.statusCode>=400)return rej(Error((j.value&&(j.value.error+' '+j.value.message))||r.statusCode));res(j.value)})});q.on('error',e=>rej(Error(e.code+' '+e.message)));q.setTimeout(420000,()=>q.destroy(Error('timeout')));q.end(d)});
 let ses; for(let i=0;i<4&&!ses;i++){try{ses=await wd('POST','/session',{capabilities:{alwaysMatch:{browserName:'Safari',platformName:'iOS','safari:useSimulator':true,'safari:deviceName':dev}}})}catch(e){console.log(new Date().toISOString(),'session retry',e.message);await sleep(15000)}}
 if(!ses)throw Error('no session'); console.log('CAPS',JSON.stringify(ses.capabilities)); const B='/session/'+ses.sessionId; await wd('POST',B+'/timeouts',{script:40000,pageLoad:60000,implicit:0});
 const name='iOS Safari '+dev,out=path.join(__dirname,'out',name.replace(/[^\w]+/g,'_')); fs.mkdirSync(out,{recursive:true});
 const ev=s=>wd('POST',B+'/execute/sync',{script:s,args:[]}); const EL='element-6066-11e4-a52e-4f735466cecf';
 const find=async s=>{const e=Date.now()+12000;for(;;){try{const v=await wd('POST',B+'/element',{using:'css selector',value:s});return Object.values(v)[0]}catch(x){if(Date.now()>e)throw x;await sleep(200)}}};
 const T={native:0,touch:0,js:0};
 const D={go:u=>wd('POST',B+'/url',{url:S.O+u}),ev,eva:s=>wd('POST',B+'/execute/async',{script:`var done=arguments[arguments.length-1];${s}`,args:[]}),sleep,
  wait:async(s,t=20000)=>{const e=Date.now()+t;for(;;){try{if(await ev(`return !!(${s})`))return}catch(x){}if(Date.now()>e)throw Error('timeout: '+s);await sleep(150)}},
  tap:async s=>{const id=await find(s);const Q=JSON.stringify(s);
   await ev(`window.__c=0;var e=document.querySelector(${Q});e.scrollIntoView({block:'nearest'});e.addEventListener('click',function(){window.__c++},{capture:true,once:true})`);await sleep(250);
   const got=async()=>{for(let i=0;i<6;i++){try{if(await ev('return window.__c===undefined?1:window.__c'))return true}catch(x){return true}await sleep(150)}return false};
   const cover=await ev(`var e=document.querySelector(${Q}),r=e.getBoundingClientRect(),t=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return e.contains(t)?'':(t?t.outerHTML.slice(0,120):'none')`); if(cover)console.log('COVERED '+s+' by '+cover);
   try{await wd('POST',`${B}/element/${id}/click`,{});if(await got()){T.native++;return}}catch(e){console.log('INFO click',s,e.message.slice(0,120))}
   try{await wd('POST',B+'/actions',{actions:[{type:'pointer',id:'f1',parameters:{pointerType:'touch'},actions:[{type:'pointerMove',duration:0,origin:{[EL]:id},x:0,y:0},{type:'pointerDown',button:0},{type:'pause',duration:80},{type:'pointerUp',button:0}]}]});if(await got()){T.touch++;return}}catch(e){if(!T.w){T.w=1;console.log('INFO actions',e.message.slice(0,160))}}
   T.js++; await ev(`document.querySelector(${Q}).click()`)},
  type:async(s,v)=>{const id=await find(s);await wd('POST',`${B}/element/${id}/clear`,{}).catch(()=>{});await wd('POST',`${B}/element/${id}/value`,{text:v})},
  shot:async s=>fs.writeFileSync(`${out}/${s}.png`,Buffer.from(await wd('GET',B+'/screenshot'),'base64')),
  saveImg:async s=>{const x=await D.eva(`fetch(document.querySelector('.rpi-prev img').src).then(function(r){return r.blob()}).then(function(b){var f=new FileReader();f.onload=function(){done(f.result)};f.readAsDataURL(b)})`);fs.writeFileSync(`${out}/${s}.png`,Buffer.from(x.split(',')[1],'base64'))}};
 console.log('UA',await ev('return navigator.userAgent'),await ev('return innerWidth+"x"+innerHeight+" tz "+Intl.DateTimeFormat().resolvedOptions().timeZone'));
 const R=await flows(D,S,{name,only:only&&only.split(',')});
 // شاشة المشاركة الحقيقية بتاعة الآيفون
 try{S.reset();await D.go('/__seed/'+Date.now()+'?to=/schedule.html');await D.wait(`document.querySelector('.ag-item,.wk-block')||(document.getElementById('view-day')&&!document.getElementById('view-day').hidden)`);await sleep(1500);execSync(`xcrun simctl io booted screenshot "${out}/device-schedule.png"`);await D.tap('#btn-image');await D.wait(`document.querySelector('.rpi-prev img')`,30000);await sleep(800);execSync(`xcrun simctl io booted screenshot "${out}/device-modal.png"`);await ev(`var o=navigator.share.bind(navigator);window.__sh='not called';Object.defineProperty(navigator,'share',{configurable:true,value:function(x){window.__sh='open';return o(x).then(function(){window.__sh='done'},function(e){window.__sh='err '+e.name+' '+e.message;throw e})}})`);await D.tap('[data-rpi=share]');await sleep(4000);console.log('INFO real share state:',await ev('return window.__sh'));execSync(`xcrun simctl io booted screenshot "${out}/device-share.png"`);console.log('INFO share sheet shot')}catch(e){console.log('INFO share sheet',e.message)}
 await Promise.race([wd('DELETE',B).catch(()=>{}),sleep(5000)]); drv.kill(); const f=R.filter(r=>!r[0]).length; console.log('INFO taps',JSON.stringify(T));console.log(`TOTAL ${name}: ${R.length-f}/${R.length}`); process.exit(f?1:0)})().catch(e=>{console.error('CRASH',e.message);process.exit(2)});
