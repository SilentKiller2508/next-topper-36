import { cloudConfigured, supabase, getCloudUser, sendMagicLink, signOutCloud, pullState, pushState, uploadProof } from './cloud.js';
import { requestReminderPermission, scheduleDailyReminder } from './notifications.js';

import './style.css';

const KEY = 'nt36_v1';
const $ = (s, p=document) => p.querySelector(s);
const $$ = (s, p=document) => [...p.querySelectorAll(s)];
const today = () => new Date().toISOString().slice(0,10);
const dateAdd = (d,n) => { const x=new Date(d+'T12:00:00'); x.setDate(x.getDate()+n); return x.toISOString().slice(0,10); };
const pretty = d => d ? new Date(d+'T12:00:00').toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}) : '—';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const blank = () => ({
  profile:null, goals:[], activeGoal:null, focus:{endAt:null, duration:25*60, mode:'focus', sessions:0, totalSeconds:0},
  reminder:{time:'19:00', enabled:false}, social:{limits:{YouTube:60,Instagram:30,Other:30}, logs:{}}, selected:'Overview'
});
let state = load();
function load(){ try{return {...blank(),...JSON.parse(localStorage.getItem(KEY)||'{}')}}catch{return blank()} }

let cloudUser = null, cloudTimer = null, cloudBusy = false;
function save(){
  localStorage.setItem(KEY,JSON.stringify(state));
  if(cloudConfigured && cloudUser){
    clearTimeout(cloudTimer);
    cloudTimer=setTimeout(async()=>{
      try { cloudBusy=true; await pushState(cloudUser.id,state); }
      catch(e){ toast('Cloud sync failed: '+e.message); }
      finally { cloudBusy=false; }
    },700);
  }
}
async function initCloud(){
  if(!cloudConfigured || !supabase) return;
  try {
    cloudUser = await getCloudUser();
    if(cloudUser){
      const remote = await pullState(cloudUser.id);
      if(remote && Object.keys(remote).length){
        // Prefer the cloud copy when signed in; local-only proof data remains in the cloud copy
        state = {...blank(),...remote};
        localStorage.setItem(KEY,JSON.stringify(state));
      } else {
        await pushState(cloudUser.id,state);
      }
    }
    supabase.auth.onAuthStateChange(async(_event,session)=>{
      cloudUser=session?.user ?? null;
      if(cloudUser){
        try{
          const remote=await pullState(cloudUser.id);
          if(remote && Object.keys(remote).length){state={...blank(),...remote};localStorage.setItem(KEY,JSON.stringify(state));}
          else await pushState(cloudUser.id,state);
        }catch(e){toast('Cloud sync issue: '+e.message)}
      }
      render();
    });
  } catch(e){ console.error(e); toast('Cloud connection issue: '+e.message); }
}

function goal(){ return state.goals.find(g=>g.id===state.activeGoal) || state.goals[0] || null; }
function completed(g){ return g.days.filter(d=>d.status==='completed').length; }
function expected(g){ return dateAdd(g.startDate, Math.max(0,g.duration-1)); }
function currentDay(g){ const elapsed=Math.floor((new Date(today()+'T12:00:00')-new Date(g.startDate+'T12:00:00'))/86400000)+1; return Math.min(g.duration,Math.max(1,elapsed)); }
function daysLeft(g){ return Math.max(0,g.duration-completed(g)); }
function init(){
  if(!state.profile || !state.goals.length){ renderSetup(); return; }
  render();
  if('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(()=>{});
}
function renderSetup(){
  $('#app').innerHTML = `
  <main class="setup-wrap"><div class="brand"><span class="brand-mark">36</span><div><b>NEXTTOPPERS</b><small>STUDY ACCOUNTABILITY</small></div></div>
  <section class="setup-card"><div class="eyebrow">YOUR PERSONAL STUDY SYSTEM</div><h1>Turn your goal<br><span>into 36 days of action.</span></h1>
  <p class="muted">Set up your goal. We'll turn it into a daily plan and track your progress.</p>
  <form id="setupForm">
    <label>What is your goal?<input name="title" required value="Complete my NextToppers 36-day module" placeholder="e.g. Finish my course"/></label>
    <label>What do you need to do to achieve it?<textarea name="description" rows="3" required placeholder="e.g. Watch lessons, make notes, solve questions and revise each day.">Complete the assigned lessons, make notes, practise questions and revise daily.</textarea></label>
    <div class="two"><label>Goal duration (days)<input name="duration" type="number" min="1" max="365" value="36" required/></label><label>Start date<input name="startDate" type="date" value="${today()}" required/></label></div>
    <label>How many days have you completed so far?<input name="done" type="number" min="0" max="36" value="0" required/></label>
    <label>Which day are you currently working on?<input name="current" type="number" min="1" max="36" value="1" required/></label>
    <button class="primary full" type="submit">Create my study plan <span>→</span></button>
  </form><p class="tiny muted">You can change your goal and progress any time in Settings.</p></section>
  </main>`;
  $('#setupForm').addEventListener('submit',e=>{
    e.preventDefault(); const f=new FormData(e.currentTarget), duration=+f.get('duration'), done=Math.min(duration,+f.get('done'));
    const g={id:crypto.randomUUID(),title:f.get('title'),description:f.get('description'),duration,startDate:f.get('startDate'),current:+f.get('current'),days:Array.from({length:duration},(_,i)=>({day:i+1,status:i<done?'completed':(i+1===+f.get('current')?'inprogress':'todo'),note:'',proof:null,completedAt:i<done?today():null})),createdAt:today()};
    state.profile={name:'Learner'}; state.goals=[g];state.activeGoal=g.id;save();render();
  });
}
function nav(){return ['Overview','My Goal','36-Day Tracker','Focus Room','Distraction Control','Analytics','Settings'];}
function render(){
 const g=goal(); if(!g){renderSetup();return}
 const done=completed(g), pct=Math.round(done/g.duration*100), left=daysLeft(g), cday=currentDay(g);
 $('#app').innerHTML=`
 <div class="app-shell">
  <aside class="sidebar"><div class="brand"><span class="brand-mark">36</span><div><b>NEXTTOPPERS</b><small>STUDY OS</small></div></div>
  <div class="side-label">WORKSPACE</div><nav>${nav().map(n=>`<button class="nav-item ${state.selected===n?'active':''}" data-nav="${n}"><span class="nav-ico">${({'Overview':'◫','My Goal':'◎','36-Day Tracker':'▦','Focus Room':'◷','Distraction Control':'◈','Analytics':'⌁','Settings':'⚙'})[n]}</span>${n}</button>`).join('')}</nav>
  <div class="side-bottom"><div class="avatar">S</div><div><b>My study space</b><small>Personal workspace</small></div></div></aside>
  <main class="main"><header class="topbar"><div><div class="eyebrow">YOUR STUDY COMMAND CENTRE</div><h2>${esc(state.selected)}</h2></div><div class="top-actions"><span class="today-pill">◷ &nbsp;${pretty(today())}</span><button class="icon-btn" id="notifyBtn" title="Enable reminders">♧</button></div></header>
  <div class="content">${page(g,done,pct,left,cday)}</div></main>
 </div>`;
 $$('[data-nav]').forEach(b=>b.onclick=()=>{state.selected=b.dataset.nav;save();render()});
 $('#notifyBtn').onclick=enableNotifications;
 bindPage(g);
}
function page(g,done,pct,left,cday){
 if(state.selected==='Overview') return `
 <section class="welcome"><div><div class="eyebrow">CONSISTENCY BUILDS RESULTS</div><h1>One day at a time.<br><span>You've got this.</span></h1><p>${esc(g.description)}</p></div><div class="orb"><div class="orb-inner"><b>${pct}%</b><small>COMPLETE</small></div></div></section>
 <div class="stats-grid">
  ${stat('Days completed',`${done} / ${g.duration}`,'✓','positive')}${stat('Days remaining',left,'◷','')}${stat('Current study day',Math.min(cday,g.duration),'◎','')}${stat('Finish date',pretty(expected(g)),'⌁','')}
 </div>
 <div class="grid-two"><section class="panel"><div class="panel-head"><div><div class="eyebrow">YOUR MAIN GOAL</div><h3>${esc(g.title)}</h3></div><button class="text-btn" data-goto="My Goal">View goal ↗</button></div><p class="muted">${esc(g.description)}</p><div class="progress-line"><span style="width:${pct}%"></span></div><div class="line-meta"><span>${done} days completed</span><b>${pct}%</b></div><div class="mini-days">${g.days.slice(0,18).map(d=>`<span class="${d.status==='completed'?'done':d.status==='inprogress'?'now':''}" title="Day ${d.day}">${d.day}</span>`).join('')}</div><div class="mini-days">${g.days.slice(18).map(d=>`<span class="${d.status==='completed'?'done':d.status==='inprogress'?'now':''}" title="Day ${d.day}">${d.day}</span>`).join('')}</div></section>
 <section class="panel today-panel"><div class="eyebrow">TODAY'S ACTION</div><h3>Make today count.</h3><p class="muted">Keep your momentum going. Update your progress when today's work is done.</p><div class="today-number">DAY ${Math.min(cday,g.duration)}</div><button class="primary full" data-goto="36-Day Tracker">Update today's progress →</button><button class="secondary full" data-goto="Focus Room">Start a focus session</button></section></div>
 <div class="section-heading"><div><div class="eyebrow">QUICK ACCESS</div><h3>Your tools</h3></div></div><div class="quick-grid"><button class="quick-card" data-goto="36-Day Tracker"><b>▦</b><strong>Day tracker</strong><small>Update your 36-day journey</small></button><button class="quick-card" data-goto="Focus Room"><b>◷</b><strong>Focus room</strong><small>Start a deep-work session</small></button><button class="quick-card" data-goto="Distraction Control"><b>◈</b><strong>Distraction control</strong><small>Set your daily limits</small></button></div>`;
 if(state.selected==='My Goal') return `<section class="panel form-panel"><div class="eyebrow">DEFINE YOUR TARGET</div><h3>Your goal, your plan.</h3><p class="muted">Edit what you're working towards. Your tracker is based on this goal.</p><form id="goalForm"><label>Goal name<input name="title" value="${esc(g.title)}" required></label><label>What do you need to do?<textarea name="description" rows="4">${esc(g.description)}</textarea></label><div class="two"><label>Duration in days<input name="duration" type="number" min="1" max="365" value="${g.duration}"></label><label>Start date<input name="startDate" type="date" value="${g.startDate}"></label></div><button class="primary">Save goal changes</button></form><div class="callout">Expected finish date: <b>${pretty(expected(g))}</b> · ${left} days remaining</div></section>`;
 if(state.selected==='36-Day Tracker') return `<div class="section-heading"><div><div class="eyebrow">EVERY STEP COUNTS</div><h3>Your ${g.duration}-day journey</h3></div><span class="pill">${done}/${g.duration} complete</span></div><div class="tracker-grid">${g.days.map(d=>`<article class="day-card ${d.status}"><div class="day-top"><span>DAY ${d.day}</span><span class="status-dot"></span></div><h3>${d.status==='completed'?'Completed':d.status==='inprogress'?'In progress':'Not started'}</h3><small>${d.completedAt?'Verified '+pretty(d.completedAt):d.status==='inprogress'?'Your current day':'Ready when you are'}</small><div class="day-actions">${d.proof?`<span class="proof-tag">▣ Proof saved</span>`:''}<button class="small-btn" data-day="${d.day}">${d.status==='completed'?'View / edit':'Update day'}</button></div></article>`).join('')}</div>`;
 if(state.selected==='Focus Room') return `<section class="focus-wrap"><div class="eyebrow">PROTECT YOUR ATTENTION</div><h3>Focus on what matters.</h3><p class="muted">Choose a session and give it your full attention.</p><div class="timer-card"><div class="timer-mode" id="timerMode">${state.focus.mode.toUpperCase()} SESSION</div><div class="timer" id="timerDisplay">25:00</div><div class="timer-progress"><span id="timerBar"></span></div><div class="timer-controls"><button class="secondary" id="resetTimer">Reset</button><button class="primary" id="startTimer">Start focus</button></div><div class="timer-presets"><button data-min="25">25 min focus</button><button data-min="5">5 min break</button><button data-min="15">15 min break</button></div></div><div class="stats-grid">${stat('Focus sessions',state.focus.sessions,'◷','')}${stat('Total focus time',Math.floor(state.focus.totalSeconds/60)+' min','⌁','')}</div></section>`;
 if(state.selected==='Distraction Control') return `<section class="panel form-panel"><div class="eyebrow">BE INTENTIONAL WITH YOUR TIME</div><h3>Distraction limits</h3><p class="muted">Set your daily allowance and log usage. This dashboard tracks your entries; it does not silently monitor or block other apps.</p><form id="limitsForm">${Object.entries(state.social.limits).map(([k,v])=>`<label>${k} daily limit (minutes)<input type="number" min="0" max="1440" name="${k}" value="${v}"></label>`).join('')}<button class="primary">Save daily limits</button></form><div class="divider"></div><h3>Log today's usage</h3><form id="usageForm"><label>App / website<select name="app">${Object.keys(state.social.limits).map(k=>`<option>${k}</option>`).join('')}</select></label><label>Minutes used<input type="number" min="1" max="1440" name="minutes" required></label><button class="secondary">Add usage</button></form><div class="usage-list">${Object.entries(state.social.limits).map(([k,v])=>{let used=(state.social.logs[today()]||{})[k]||0;return `<div class="usage-row"><div><b>${k}</b><small>${used} of ${v} min used</small></div><div class="usage-track"><span style="width:${Math.min(100,v?used/v*100:100)}%"></span></div><strong>${Math.max(0,v-used)}m left</strong></div>`}).join('')}</div></section>`;
 if(state.selected==='Analytics') return `<div class="stats-grid">${stat('Days completed',done,'✓','positive')}${stat('Completion',pct+'%','◎','')}${stat('Days remaining',left,'◷','')}${stat('Focus sessions',state.focus.sessions,'⌁','')}</div><section class="panel"><div class="eyebrow">COMPLETION HISTORY</div><h3>Daily consistency</h3><div class="analytics-bars">${g.days.map(d=>`<div class="bar-col"><div class="bar ${d.status==='completed'?'filled':''}" style="height:${d.status==='completed'?100:8}%"></div><small>${d.day}</small></div>`).join('')}</div><p class="muted tiny">Each bar represents one day in your goal. Completed days are highlighted.</p></section>`;
 return `<section class="panel form-panel"><div class="eyebrow">PREFERENCES</div><h3>Settings</h3><form id="reminderForm"><label>Daily reminder time<input type="time" name="time" value="${state.reminder.time}"></label><label class="check-label"><input type="checkbox" name="enabled" ${state.reminder.enabled?'checked':''}> Enable daily reminder while the app is open</label><button class="primary">Save reminder settings</button></form><div class="divider"></div>
  <div class="eyebrow">CLOUD BACKUP & SYNC</div>
  ${cloudConfigured ? (cloudUser ? `<p class="muted">Signed in as ${esc(cloudUser.email||'your account')}. Your progress syncs to Supabase.</p><button class="secondary" id="cloudSignOut">Sign out of cloud</button>` : `<p class="muted">Sign in with an email magic link to sync progress across devices.</p><form id="cloudLogin"><label>Email address<input name="email" type="email" required placeholder="you@example.com"></label><button class="secondary">Send sign-in link</button></form>`) : `<p class="muted">Cloud sync is ready to configure. Add your Supabase project URL and public anon/publishable key to .env.local, then run the SQL migration in the README.</p>`}
  <div class="divider"></div><button class="secondary" id="exportBtn">Export my data (JSON)</button><button class="danger" id="resetBtn">Reset all app data</button><p class="tiny muted">Your data is currently stored on this device. Cloud sync and cross-device backup are not configured in this starter build.</p></section>`;
}
function stat(label,value,ico,cls){return `<div class="stat-card"><div class="stat-ico">${ico}</div><small>${label}</small><strong class="${cls}">${value}</strong></div>`}
function bindPage(g){
 $$('[data-goto]').forEach(b=>b.onclick=()=>{state.selected=b.dataset.goto;save();render()});
 $('#goalForm')?.addEventListener('submit',e=>{e.preventDefault();let f=new FormData(e.currentTarget);g.title=f.get('title');g.description=f.get('description');g.duration=+f.get('duration');g.startDate=f.get('startDate');while(g.days.length<g.duration)g.days.push({day:g.days.length+1,status:'todo',note:'',proof:null});g.days=g.days.slice(0,g.duration).map((d,i)=>({...d,day:i+1}));save();render();toast('Goal updated')});
 $$('[data-day]').forEach(b=>b.onclick=()=>openDay(+b.dataset.day));
 $('#startTimer')?.addEventListener('click',startTimer);
 $('#resetTimer')?.addEventListener('click',()=>{state.focus.endAt=null;save();updateTimer();});
 $$('[data-min]').forEach(b=>b.onclick=()=>{state.focus.duration=+b.dataset.min*60;state.focus.mode=+b.dataset.min===25?'focus':'break';state.focus.endAt=null;save();updateTimer();});
 $('#limitsForm')?.addEventListener('submit',e=>{e.preventDefault();let f=new FormData(e.currentTarget);Object.keys(state.social.limits).forEach(k=>state.social.limits[k]=+f.get(k));save();render();toast('Limits saved')});
 $('#usageForm')?.addEventListener('submit',e=>{e.preventDefault();let f=new FormData(e.currentTarget),day=state.social.logs[today()]||{};day[f.get('app')]=(day[f.get('app')]||0)+(+f.get('minutes'));state.social.logs[today()]=day;save();render();toast('Usage logged')});
 $('#reminderForm')?.addEventListener('submit',async e=>{e.preventDefault();let f=new FormData(e.currentTarget);state.reminder={time:f.get('time'),enabled:f.get('enabled')==='on'};save();if(state.reminder.enabled){try{const permission=await requestReminderPermission();if(permission==='granted'||permission==='granted'){await scheduleDailyReminder(state.reminder.time);toast('Reminder scheduled where supported')}else toast('Notification permission not granted')}catch(err){toast(err.message)}}render()});
 $('#cloudLogin')?.addEventListener('submit',async e=>{e.preventDefault();try{await sendMagicLink(new FormData(e.currentTarget).get('email'));toast('Check your email for the sign-in link')}catch(err){toast(err.message)}});
 $('#cloudSignOut')?.addEventListener('click',async()=>{try{await signOutCloud();cloudUser=null;toast('Signed out')}catch(err){toast(err.message)}render()});
 $('#exportBtn')?.addEventListener('click',()=>{const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'});download(blob,'nexttoppers36-data.json')});
 $('#resetBtn')?.addEventListener('click',()=>{if(confirm('Delete all locally saved NextToppers 36 data? This cannot be undone.')){localStorage.removeItem(KEY);state=blank();renderSetup()}});
 if(state.selected==='Focus Room') updateTimer();
}
function openDay(n){
 const g=goal(),d=g.days[n-1]; if(!d)return;
 const modal=document.createElement('div');modal.className='modal-backdrop';modal.innerHTML=`<section class="modal"><button class="close" id="closeModal">×</button><div class="eyebrow">DAY ${n} CHECK-IN</div><h2>How did it go?</h2><label>Status<select id="dayStatus"><option value="todo">Not started</option><option value="inprogress">In progress</option><option value="completed">Completed (manual)</option><option value="pending">Awaiting photo verification</option></select></label><label>Notes<textarea id="dayNote" rows="3" placeholder="What did you finish today?">${esc(d.note)}</textarea></label><div class="upload-box"><b>▧ Add a photo of your completed book page</b><small>We'll look for text like “Completed Day ${n}”. You must confirm before completion.</small><input id="proofInput" type="file" accept="image/*" capture="environment"></div><div id="ocrResult" class="ocr-result"></div><div class="modal-actions"><button class="secondary" id="cancelDay">Cancel</button><button class="primary" id="saveDay">Save progress</button></div></section>`;
 document.body.append(modal); $('#dayStatus',modal).value=d.status; $('#closeModal',modal).onclick=$('#cancelDay',modal).onclick=()=>modal.remove();
 let verified=false,proofData=null;
 $('#proofInput',modal).onchange=async e=>{const file=e.target.files[0];if(!file)return;$('#ocrResult',modal).textContent='Preparing photo…';proofData=await compressImage(file);$('#ocrResult',modal).textContent='Reading the page…';
  try{const result=await runOCR(file);const match=result.match(/(?:completed\s*day|day\s*)(\d{1,2})\s*(?:completed|complete)?/i);if(match){const detected=+match[1];$('#ocrResult',modal).innerHTML=`Detected: <b>Day ${detected}</b>. ${detected===n?'This matches this card.':'This does not match Day '+n+'.'} <label class="check-label"><input type="checkbox" id="confirmOCR" ${detected===n?'':'disabled'}> I confirm this photo proves Day ${n} is complete.</label>`;verified=detected===n; if(verified)$('#confirmOCR',modal).onchange=ev=>verified=ev.target.checked;}else{$('#ocrResult',modal).textContent='Could not confidently find a completed-day label. You can save the photo, but it will not automatically verify this day.';verified=false}}
  catch(err){$('#ocrResult',modal).textContent='OCR could not run. Save the photo as pending and verify it manually later. '+err.message;verified=false}
 };
 $('#saveDay',modal).onclick=()=>{d.note=$('#dayNote',modal).value;let status=$('#dayStatus',modal).value;if(proofData){d.proof=proofData;d.verified=verified;if(cloudUser){uploadProof(cloudUser.id,proofData,n).then(meta=>{d.proofPath=meta.path;d.proof=null;save()}).catch(err=>toast('Photo cloud upload failed: '+err.message));}if(verified)status='completed';else if(status==='completed')status='pending';}d.status=status;if(status==='completed')d.completedAt=d.completedAt||today();else d.completedAt=null;save();modal.remove();render();toast(status==='completed'?'Day '+n+' completed!':'Progress saved')};
}
async function runOCR(file){
 if(!window.Tesseract){await new Promise((res,rej)=>{let s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';s.onload=res;s.onerror=()=>rej(new Error('Could not load OCR library'));document.head.append(s)})}
 const r=await window.Tesseract.recognize(file,'eng');return r.data.text;
}
function compressImage(file){return new Promise(resolve=>{const img=new Image(),url=URL.createObjectURL(file);img.onload=()=>{let c=document.createElement('canvas'),scale=Math.min(1,1200/img.width);c.width=img.width*scale;c.height=img.height*scale;c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(url);resolve(c.toDataURL('image/jpeg',.72))};img.onerror=()=>resolve(null);img.src=url})}
function startTimer(){if(state.focus.endAt){state.focus.endAt=null}else{state.focus.endAt=Date.now()+state.focus.duration*1000;}save();updateTimer()}
function updateTimer(){
 const display=$('#timerDisplay');if(!display)return;
 const tick=()=>{let remaining=state.focus.endAt?Math.max(0,Math.ceil((state.focus.endAt-Date.now())/1000)):state.focus.duration;display.textContent=String(Math.floor(remaining/60)).padStart(2,'0')+':'+String(remaining%60).padStart(2,'0');$('#timerBar').style.width=(100*(1-remaining/state.focus.duration))+'%';$('#startTimer').textContent=state.focus.endAt?'Pause':'Start focus';$('#timerMode').textContent=state.focus.mode.toUpperCase()+' SESSION';if(state.focus.endAt&&remaining===0){state.focus.totalSeconds+=state.focus.duration;state.focus.sessions++;state.focus.endAt=null;state.focus.duration=state.focus.mode==='focus'?5*60:25*60;state.focus.mode=state.focus.mode==='focus'?'break':'focus';save();toast('Session complete. Take a moment before the next one.');updateTimer()}};tick();clearInterval(window.timerInterval);window.timerInterval=setInterval(tick,500);
}
async function enableNotifications(){if(!('Notification'in window)){toast('Notifications are not supported here');return}let p=await Notification.requestPermission();toast(p==='granted'?'Notifications enabled':'Notification permission not granted')}
function toast(msg){let el=document.createElement('div');el.className='toast';el.textContent=msg;document.body.append(el);setTimeout(()=>el.remove(),2800)}
function download(blob,name){let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();URL.revokeObjectURL(a.href)}
init();
