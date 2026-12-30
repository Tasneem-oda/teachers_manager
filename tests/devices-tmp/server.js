// سيرفر تجربة: ملفات البرنامج + رد وهمي لـ n8n وSupabase (نفس الأصل) عشان يشتغل على أي متصفح
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.join(__dirname,'../..');
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.woff2':'font/woff2'};
const UID='22222222-2222-2222-2222-222222222222',SID='33333333-3333-3333-3333-333333333333',TOK='0123456789abcdef0123456789abcdef';
const cday=(add=0)=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo'}).format(new Date(Date.now()+add*6e4));
const enc=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
module.exports=(PORT)=>{
 const O=`http://localhost:${PORT}`;
 const exp=Math.floor(Date.now()/1e3)+36e3, jwt=enc({alg:'HS256',typ:'JWT'})+'.'+enc({sub:UID,exp,role:'authenticated'})+'.sig';
 const user={id:UID,email:'t@example.com',aud:'authenticated',user_metadata:{},app_metadata:{}};
 const session={access_token:jwt,refresh_token:'r',expires_at:exp,expires_in:36000,token_type:'bearer',user};
 const st={}; const reset=()=>Object.assign(st,{sub:{status:'active',plan:'pro',is_active:true,days_left:200,paid_until:'2027-12-01',current_period_end:'2027-12-01'},events:[],reminders:{},goals:[],tests:[],answers:[],reqs:[],posts:[],mode:'normal',lock:null,failEvents:false,failGrowth:false}); reset();
 const prof=()=>({id:UID,name:'مدرس تجربة',subject:'quran',phone:'01000000000',subscription:st.sub});
 const names=['أحمد محمود عبد الرحمن السيد','مريم','Youssef Adel','فاطمة الزهراء بنت عبد العزيز بن عبد الله المنصوري','عمر','سارة','خالد','نور'];
 const students=names.map((n,i)=>({id:i?`s${i}`:SID,name:n,subject:'quran',status:'active',created_at:'2026-11-01T10:00:00Z'}));
 const scheds=()=>{ if(st.mode==='empty')return {schedules:[],group_schedules:[]};
  const S=[],G=[]; let k=0; const add=(d,t,i,dur=60)=>S.push({id:`l${k++}`,student_id:students[i].id,student_name:students[i].name,day_of_week:d,start_time:t,duration_minutes:dur,recurrence_type:'weekly'});
  add(6,'16:00',0);add(6,'16:30',1,45);add(0,'09:00',2);add(1,'18:00',3,30);add(3,'20:15',4);add(4,'23:30',5,60);
  G.push({id:'g1',group_id:'gg1',group_name:'مجموعة النور',color:'green',members_count:5,day_of_week:2,start_time:'17:00',duration_minutes:90,recurrence_type:'weekly'});
  if(st.mode==='busy')for(let d=0;d<7;d++)for(let h=8;h<23;h++)add(d,`${String(h).padStart(2,'0')}:00`,(d+h)%8,45);
  return {schedules:S,group_schedules:G};};
 const seed=(to)=>`<!DOCTYPE html><meta charset=utf-8><script>localStorage.clear();sessionStorage.clear();const s=(k,v)=>localStorage.setItem(k,typeof v==='string'?v:JSON.stringify(v));
  s('sb-localhost-auth-token',${JSON.stringify(session)});s('user_profile',${JSON.stringify(prof())});s('auth_session',{user_id:'${UID}'});s('tm_tz','Africa/Cairo');s('tm_whatsnew_seen','2');s('tm_has_lesson','1');(async()=>{try{const l=indexedDB.databases?await indexedDB.databases():[];await Promise.race([Promise.all(l.map(d=>new Promise(r=>{const q=indexedDB.deleteDatabase(d.name);q.onsuccess=q.onerror=q.onblocked=r}))),new Promise(r=>setTimeout(r,1500))])}catch(e){}location.replace(${JSON.stringify(to)})})()</script>`;
 const HOOK=`<script>(function(){var K='__errs';window.__errs=JSON.parse(sessionStorage.getItem(K)||'[]');function a(m){m=String(m);if(/Failed to load resource|WebSocket|OneSignal|googletagmanager|Load failed$|Transition was aborted|ViewTransition/.test(m))return;window.__errs.push(location.pathname+': '+m.slice(0,300));try{sessionStorage.setItem(K,JSON.stringify(window.__errs))}catch(e){}}
  addEventListener('error',function(e){if(e.message)a(e.message+' @'+(e.filename||'').split('/').pop()+':'+e.lineno)});addEventListener('unhandledrejection',function(e){a('reject '+((e.reason&&(e.reason.stack||e.reason.message))||e.reason))});var c=console.error;console.error=function(){a('console '+[].map.call(arguments,function(x){return x&&x.message||x}).join(' '));c.apply(console,arguments)};
  window.__shared=[];window.__dl=[];if(!window.__realShare){var ac=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.download){window.__dl.push(this.download);return}return ac.call(this)}}})()</script>`;
 const srv=http.createServer((q,r)=>{let body='';q.on('data',d=>body+=d);q.on('end',()=>{
  const u=new URL(q.url,O),p=decodeURIComponent(u.pathname); let B={};try{B=JSON.parse(body||'{}')}catch(e){}
  const send=(d,s=200)=>{r.writeHead(s,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});r.end(JSON.stringify(d))}; const good=d=>send({success:true,data:d});
  if(p.startsWith('/__seed')){r.writeHead(200,{'content-type':T['.html']});return r.end(seed(u.searchParams.get('to')))}
  if(p.startsWith('/__logout')){r.writeHead(200,{'content-type':T['.html']});return r.end('<script>localStorage.clear();sessionStorage.clear();document.title="out"</script>')}
  if(p==='/__set'){Object.assign(st,B);return send({ok:1})}
  if(p==='/__reset'){reset();return send({ok:1})}
  if(p==='/__state')return send(st);
  if(p==='/sb.js'){r.writeHead(200,{'content-type':T['.js']});return r.end(fs.readFileSync(process.env.SB_UMD))}
  if(p.startsWith('/sb/'))return send(p.includes('/token')?session:p.includes('/user')?user:p.includes('/auth/')?{}:[]);
  if(p.startsWith('/webhook/')){const w=p.slice(8),t=u.searchParams.get('t'); if(q.method==='POST'&&!/track-events/.test(w))st.posts.push([w,B]);
   if(w==='/growth'){ if(st.failGrowth)return send({message:'Error in workflow'},500); const D=()=>good({goals:st.goals.filter(g=>g.status!=='archived'),today:cday()});
    if(B.action==='growth_get')return D();
    if(B.action==='growth_save'){if(!B.id&&st.goals.filter(g=>g.status==='active').length>=3)return send({success:false,error:{code:'LIMIT',message:'3 بس'}},400);const g=st.goals.find(x=>x.id===B.id);if(g)Object.assign(g,B);else st.goals.push({log:[],status:'active',since:cday(),...B,id:'g'+Date.now()+st.goals.length});return D()}
    if(B.action==='growth_mark'){const g=st.goals.find(x=>x.id===B.id);g.log=g.log.filter(l=>l.day!==B.day);if(B.kind!=='clear')g.log.push({day:B.day,kind:B.kind,minutes:g.minutes});return D()}
    if(B.action==='growth_status'){st.goals.find(x=>x.id===B.id).status=B.status;return D()}
    if(B.action==='event_rem_list')return good({items:st.events.filter(e=>st.reminders[e.id]!=null).map(e=>({...e,minutes:st.reminders[e.id]}))});
    if(B.action==='event_rem_save'){B.ids.forEach(i=>{if(B.minutes==null)delete st.reminders[i];else st.reminders[i]=B.minutes});return good({items:[]})}
    return send({success:false,error:{code:'X',message:'?'+B.action}},400)}
   if(w==='/save-personal-event'){ if(B.action==='delete'){st.events=st.events.filter(e=>e.id!==B.id);return good({deleted:1})}
    if(B.action==='update'){Object.assign(st.events.find(e=>e.id===B.id),B);return good({id:B.id})}
    const days=B.start_date?[new Date(B.start_date).getUTCDay()]:(B.recurrence_type==='daily'?[0,1,2,3,4,5,6]:B.days||[6]);
    const ids=days.map((d,i)=>{const id='e'+Date.now()+i;st.events.push({...B,id,day_of_week:d});return id});return good({ids,id:ids[0],created:ids.length})}
   if(w==='/get-personal-events')return st.failEvents?send({message:'x'},500):good({events:st.events});
   if(w==='/get-schedules')return good(scheds());
   if(w==='/get-students')return good({students,total:students.length});
   if(w==='/get-dashboard')return good({teacher:prof(),studentsCount:8,todayLessonsCount:1,todayLessons:[{student_id:SID,student_name:names[0],start_time:'00:01',duration_minutes:1,lesson_status:'completed'}],schedules:[{id:1}],subscription:st.sub});
   if(w==='/get-today-lessons')return good({lessons:[{student_id:SID,student_name:names[0],start_time:'00:01',duration_minutes:1,lesson_status:'completed'}],groups:[]});
   if(w==='/onboarding-status')return good({students:8,schedules:7,lessons:5});
   if(w==='/check-subscription')return good({subscription:st.sub,...st.sub});
   if(w==='/bootstrap-session')return good({profile:prof(),...prof()});
   if(w==='/teacher-settings')return good({settings:{remind_before_minutes:60,remind_at_start:true,remind_sound:true,reminders_configured:true}});
   if(w==='/student-overview')return good({student:students[0],stats:{total:5,present:4,absent:1},schedules:scheds().schedules.filter(s=>s.student_id===SID),lessons:[],payments:[],billing:{mode:'none'},groups:[]});
   if(w==='/payment-request'){ if(B.action==='mine')return good({requests:st.reqs,pro_lock_until:st.lock}); if(B.action==='submit'){st.reqs.unshift({id:'r1',status:'pending',plan:B.plan,period:B.period,price:99,method:B.method,created_at:new Date().toISOString()});return good({ok:true,request:st.reqs[0]})} return good({})}
   if(w==='/student-portal'){ if(B.action==='test_send'){st.tests.unshift({id:'t'+Date.now(),student_id:B.student_id,title:B.title,kind:B.kind||'text',payload:{text:B.text},created_at:new Date().toISOString(),at:new Date().toISOString()});return good({sent:1})} return good({token:TOK,enabled:true,messages:[],devices:0})}
   if(w==='/student-tests')return B.action==='get'?good({test:st.tests.find(t=>t.id===(B.id||B.test_id)),answers:st.answers}):good({tests:st.tests});
   if(w==='/student-public')return good({student:'أحمد محمود',teacher:'مدرس تجربة',subject:'quran',tz:'Africa/Cairo',now:new Date().toISOString().slice(0,16),upcoming:[{date:cday(1440),time:'16:00',duration:60}],lessons:[],messages:[],homework:[],group_homework:[],tests:st.tests});
   if(w==='/student-test-answer'){ if(B.action==='answer'){st.answers.unshift({id:'a1',test_id:B.test_id,text:B.text,created_at:new Date().toISOString()});return good({answer:st.answers[0]})} return good({answers:st.answers})}
   return good({});}
  let f=path.join(ROOT,p); if(/^\/s(\/[0-9a-f]{32})?\/?$/.test(p))f=path.join(ROOT,'s/index.html'); if(f.endsWith('/'))f+='index.html';
  if(!f.startsWith(ROOT)){r.writeHead(403);return r.end()}
  fs.readFile(f,(e,b)=>{if(e){r.writeHead(404);return r.end()} const x=path.extname(f); r.writeHead(200,{'content-type':T[x]||'application/octet-stream','cache-control':'no-store'});
   if(x==='.html'||x==='.js'){let s=b.toString().replaceAll('https://qdpnupgqvjxlrmwwgmij.supabase.co',O+'/sb').replaceAll('qdpnupgqvjxlrmwwgmij','localhost').replaceAll('https://vmi3639126.contaboserver.net/webhook',O+'/webhook').replaceAll(/https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/[^"']+/g,'/sb.js').replace(/https:\/\/www\.googletagmanager\.com\/gtm\.js/g,'/none.js');
    if(x==='.html')s=s.replace(/<head>/i,'<head>'+HOOK).replace(/ integrity="[^"]*"/g,''); return r.end(s)} r.end(b)})})});
 return new Promise(res=>srv.listen(PORT,()=>res({st,reset,SID,TOK,UID,O,close:()=>srv.close()})));};
