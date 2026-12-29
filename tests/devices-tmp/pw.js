const pw=require('playwright'),fs=require('fs'),path=require('path');const flows=require('./flows');
const [,,eng='chromium',only]=process.argv; const dv=pw.devices;
const DEV={webkit:['iPhone SE','iPhone 13','iPhone 15 Pro Max','iPad Mini','Mac:1440x900'],firefox:['Phone:360x740','Tablet:800x1280','Laptop:1366x768'],chromium:['Galaxy S9+','Pixel 7','Tiny:320x568','Fold:280x653','Galaxy Tab S4','Laptop:1366x768','Wide:1920x1080','Pixel 7 landscape']}[eng];
(async()=>{let i=0,fail=0,n=0; const b=await pw[eng].launch(); const base={chromium:8800,webkit:8900,firefox:9000}[eng]; const pick=process.env.DEVICES?DEV.filter(d=>process.env.DEVICES.split(',').some(x=>d.startsWith(x))):DEV;
 await Promise.all(pick.map(async d=>{const S=await require('./server')(base+(i++)); const m=/^(\w+):(\d+)x(\d+)$/.exec(d); const small=m&&+m[2]<900;
  const c=await b.newContext({...(m?{viewport:{width:+m[2],height:+m[3]},hasTouch:small,...(small&&eng==='chromium'?{isMobile:true}:{})}:dv[d]),locale:'ar-EG',timezoneId:'Africa/Cairo',serviceWorkers:'block'});
  const p=await c.newPage(); p.setDefaultTimeout(15000); const name=eng+' '+d, out=path.join(__dirname,'out',name.replace(/[^\w]+/g,'_')); fs.mkdirSync(out,{recursive:true});
  const D={pageShots:true,go:u=>p.goto(S.O+u,{waitUntil:'load'}),ev:s=>p.evaluate(`(function(){${s}})()`),eva:s=>p.evaluate(`new Promise(function(done){${s}})`),sleep:ms=>p.waitForTimeout(ms),
   wait:async(s,t=15000)=>{const e=Date.now()+t;for(;;){try{if(await p.evaluate(`!!(${s})`))return}catch(x){} if(Date.now()>e)throw Error('timeout: '+s);await p.waitForTimeout(100)}},
   tap:s=>p.locator(s).first()[(m&&!small)?'click':'tap'](),type:(s,v)=>p.locator(s).first().fill(v),shot:s=>p.screenshot({path:`${out}/${s}.png`}),
   saveImg:async s=>{const x=await D.eva(`fetch(document.querySelector('.rpi-prev img').src).then(function(r){return r.blob()}).then(function(b){var f=new FileReader();f.onload=function(){done(f.result)};f.readAsDataURL(b)})`);fs.writeFileSync(`${out}/${s}.png`,Buffer.from(x.split(',')[1],'base64'))}};
  const R=await flows(D,S,{name,only:only&&only.split(',')}); n+=R.length; fail+=R.filter(r=>!r[0]).length; await c.close(); S.close()}));
 await b.close(); console.log(`TOTAL ${eng}: ${n-fail}/${n}`); process.exit(fail?1:0)})().catch(e=>{console.error('CRASH',e);process.exit(2)});
