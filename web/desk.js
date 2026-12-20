
'use strict';
const $=id=>document.getElementById(id);
const {model,metrics:m,queue}=DATA;
const fmt=n=>n.toLocaleString('en-US').replaceAll(',',' ');
const pct=v=>(100*v).toFixed(1)+'%';
const utc=d=>new Date(d).toISOString().slice(11,19);
const safe=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let uz=new URLSearchParams(location.search).get("lang")==='uz';
const t=(en,uzb)=>uz?uzb:en;
const key='td.history.'+model.version;
const statusName=s=>({open:t('Open','Ochiq'),escalated:t('Escalated','Yuborilgan'),closed:t('Closed','Yopilgan')})[s];
const eventName=k=>({
  auth_failed:t('Failed sign-in','Kirish muvaffaqiyatsiz'),login_known:t('Known device sign-in','Tanish qurilmadan kirish'),
  login_new:t('New device sign-in','Yangi qurilmadan kirish'),password_reset:t('Password reset','Parol yangilandi'),
  add_payee:t('New recipient added','Yangi qabul qiluvchi'),transfer:t('Payment requested','O‘tkazma so‘rovi')
})[k];
const ruleNames=()=>({
 'AUTH-01':t('Three or more failed logins and a new device','Kamida uchta xato urinish va yangi qurilma'),
 'ID-02':t('Password reset and new recipient','Parol yangilandi va yangi oluvchi qo‘shildi'),
 'PAY-03':t('At least 4× typical value and 3+ recent payments','Odatdagidan kamida 4 baravar ko‘p va 3+ yaqindagi to‘lov')
});
const names=()=>[t('Failed logins','Xato urinishlar'),t('New device','Yangi qurilma'),t('Password reset','Parol tiklash'),t('New recipient','Yangi oluvchi'),t('Relative amount','Nisbiy summa'),t('Prior payments / 1h','Oldingi to‘lovlar / 1 soat'),t('Night, UTC+5','Tun, UTC+5')];

// Mirror engine.py on trusted fixtures. No outcome or session identifier enters x.
function assess(r){
 const kinds=r.events.map(e=>e.kind);
 const failed=kinds.filter(k=>k==='auth_failed').length;
 const device=+kinds.includes('login_new'),reset=+kinds.includes('password_reset'),payee=+kinds.includes('add_payee');
 const x=[failed,device,reset,payee,Math.log1p(r.amount/r.usual),r.velocity,+((new Date(r.at).getUTCHours()+5)%24<6)];
 const terms=x.map((v,i)=>(v-model.mean[i])*model.weights[i]);
 const z=model.bias+terms.reduce((s,n)=>s+n,0);
 const flags=[];
 if(failed>=3 && device) flags.push('AUTH-01');
 if(reset && payee) flags.push('ID-02');
 if(r.amount>=r.usual*4 && r.velocity>=3) flags.push('PAY-03');
 return {...r,terms,x,p:1/(1+Math.exp(-z)),flags};
}
const cases=queue.map(assess).reverse();
let historyLog=[], active=cases[0], search='', filter='all', sort='time', page=0, cut=m.selected;
let drafts={}, timer;
const per=8;
function logFor(id){return historyLog.filter(row=>row.id===id)}
function state(id){return logFor(id).at(-1)?.status||'open'}
function alertMsg(message){
 $('toast').textContent=message; $('toast').hidden=false;
 clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,4100);
}
function header(){
 document.documentElement.lang=uz?'uz':'en';
 $('tabDesk').textContent=t('Review queue','Tekshiruv');
 $('tabLab').textContent=t('Model lab','ML modeli');
 $('tabGuide').textContent=t('Field guide','Qo‘llanma');
 $('language').textContent=uz?'EN':'UZ';
 $('language').title=uz?'English':'O‘zbekcha';
 $('mode').textContent=t('Synthetic data','Sun’iy ma’lumot');
 $('disclaimer').textContent=SERVER?t('Local SQLite · training only','Lokal SQLite · o‘quv demo'):t('Browser storage · synthetic data only','Qaydlar brauzerda · sun’iy ma’lumotlar');
 document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('on',a.hash===(location.hash||'#desk')));
}
function topBlock(tag,title,description,aside=''){
 return `<div class="intro"><div><div class="eyebrow">${tag}</div><h1>${title}</h1><p>${description}</p></div>${aside}</div>`;
}
function overview(){
 const days={};
 for(let r of cases) {
   const day=r.at.slice(8,10);
   days[day]=(days[day]||0)+1;
 }
 const bars=Object.entries(days).sort(([a],[b])=>a.localeCompare(b));
 const max=Math.max(...Object.values(days));
 const plot=bars.map(([day,v])=>`<span class="bar" title="${day} Dec · ${v}"><i style="height:${v/max*34}px"></i><small>${day}</small></span>`).join('');
 return `<section class="panel strip">
  <div><span>${t('Payments screened','Tahlil qilingan')}</span><b>${fmt(m.test)}</b></div>
  <div><span>${t('Flagged for review','Tekshiruvga ajratilgan')}</span><b>${cases.length} <small>${pct(cases.length/m.test)}</small></b></div>
  <div><span>${t('Open cases','Ochiq holatlar')}</span><b id="counter">${cases.filter(r=>state(r.id)==='open').length}</b></div>
  <div class="spark"><span>${t('Alerts by day · Dec 2026, UTC','Kunlik signallar · dekabr 2026, UTC')}</span><div class="bars">${plot}</div></div>
 </section>`;
}
function desk(){
 const opts=[['all',t('All cases','Barcha holatlar')],...['open','escalated','closed'].map(s=>[s,statusName(s)]),['ml',t('ML only','Faqat ML')],['rule',t('ML + rules','ML + qoida')]];
 $('root').innerHTML=topBlock(t('Fraud operations  /  01','Firibgarlik tahlili  /  01'),t('Payment review','To‘lovlar tahlili'),
  t('Inspect a session, check the evidence and record a decision.','Kirish tarixini ko‘ring, dalillarni solishtiring va qarorni yozing.'),
  `<a class="btn" href="#lab">${t('Explore model','Modelni ko‘rish')} ↗</a>`)+overview()+`
  <div class="columns">
   <section class="panel queue" id="list">
    <div class="controls">
     <input id="find" type="search" aria-label="Case ID" placeholder="${t('Search ID','ID izlash')}" value="${safe(search)}" maxlength="15">
     <select id="filter" aria-label="${t('Filter','Filtr')}">${opts.map(([k,v])=>`<option value="${k}" ${filter===k?'selected':''}>${v}</option>`).join('')}</select>
     <select id="sort" aria-label="${t('Sort','Tartib')}"><option value="time">${t('Newest','Yangi')}</option><option value="high">${t('High risk','Yuqori xavf')}</option><option value="large">${t('Amount','Summa')}</option></select>
    </div>
    <div class="line labels"><span>${t('Case / UTC','Holat / UTC')}</span><span>${t('Amount','Summa')} · UZS</span><span>${t('Score','Ball')}</span><span>${t('Status','Holati')}</span></div>
    <div id="rows"></div><div id="pager"></div>
   </section>
   <section class="panel detail" id="detail"></section>
  </div>`;
 $('sort').value=sort;
 $('sort').onchange=e=>{sort=e.target.value;refresh()};
 $('filter').onchange=e=>{filter=e.target.value;refresh()};
 $('find').oninput=e=>{search=e.target.value;refresh()};
 renderRows();detail();
}
function matches(){
 return cases.filter(r=>r.id.includes(search.trim().toUpperCase()) &&
 (filter==='all'||filter===state(r.id)||(filter==='ml'&&!r.flags.length)||(filter==='rule'&&r.flags.length)))
 .sort((a,b)=>sort==='high'?b.p-a.p:sort==='large'?b.amount-a.amount:0);
}
function refresh(){
 page=0;active=matches()[0];renderRows();detail();
}
function chip(r){return `<span class="chip ${state(r.id)}">${statusName(state(r.id))}</span>`}
function risk(p){return `<span class="score ${p<.8?'medium':''}">${(100*p).toFixed(1)}</span>`}
function renderRows(){
 const all=matches();
 if(page*per>=all.length) page=Math.max(0,Math.ceil(all.length/per)-1);
 const rows=all.slice(page*per,(page+1)*per);
 $('rows').innerHTML=rows.map(r=>`<button class="line entry ${active===r?'selected':''}" aria-pressed="${active===r}" data-id="${r.id}">
 <span><strong>${r.id}</strong><small>${r.at.slice(5,10).replace('-','/')} · ${utc(r.at).slice(0,5)}</small></span>
 <span>${fmt(r.amount)}</span><span>${risk(r.p)}</span><span>${chip(r)}</span></button>`).join('')||
 `<p class="empty">${t('No matching cases. Try a different status or ID.','Boshqa holat yoki ID tanlang.')}</p>`;
 document.querySelectorAll('button.entry').forEach(b=>b.onclick=()=>{
   active=rows.find(r=>r.id===b.dataset.id);renderRows();detail();
   if(innerWidth<=865)$('detail').scrollIntoView({block:'start'});
 });
 $('pager').innerHTML=`<span>${all.length?page*per+1:0}–${page*per+rows.length} / ${all.length}</span>
 <button ${!page?'disabled':''} id="prev" aria-label="${t('Previous','Oldingi')}">←</button>
 <button id="next" ${page*per+per>=all.length?'disabled':''} aria-label="${t('Next','Keyingi')}">→</button>`;
 for(let [id,inc] of [['prev',-1],['next',1]])$(id).onclick=()=>{
   page+=inc;active=all[page*per];renderRows();detail();
   if(innerWidth<=865)$('list').scrollIntoView();
 };
}
function detail(){
 const a=active;
 if(!a){$('detail').innerHTML=`<p class="empty">${t('Select an alert to view its timeline.','Hodisani tanlang.')}</p>`;return}
 const logs=logFor(a.id);
 const timeline=[...a.events,{kind:'transfer',at:a.at}];
 const factors=a.terms.map((v,i)=>[i,v]).sort((a,b)=>b[1]-a[1]);
 const ratio=(a.amount/a.usual).toFixed(2);
 const clues=[`${a.x[0]} ${t('failed logins','xato urinish')}`,`${a.velocity} ${t('prior payments in 1h','to‘lov oxirgi soatda')}`,`${ratio}× ${t('typical amount','odatdagi summa')}`];
 $('detail').innerHTML=`<div class="pair"><div><div class="eyebrow">${a.id} &nbsp; / &nbsp; ${a.at.slice(0,10)}</div><h2>${fmt(a.amount)} <small>UZS</small></h2></div>
 <div class="riskbox">${risk(a.p)} <small>/ 100</small></div></div>
 <p class="clues">${clues.join(' &nbsp; · &nbsp; ')}</p>
 <h3>${t('Session timeline','Hodisalar ketma-ketligi')} <small>UTC</small></h3>
 <ol>${timeline.map(e=>`<li class="${e.kind}"><time>${utc(e.at)}</time>${eventName(e.kind)}</li>`).join('')}</ol>
 <div class="flags">${a.flags.map(k=>`<span title="${ruleNames()[k]}">${k}</span>`).join('')||`<span>${t('Model only','Faqat model')}</span>`}</div>
 <details><summary>${t('Why this score?','Ball qanday hisoblandi?')}</summary>
 ${a.flags.map(k=>`<p>${k} · ${ruleNames()[k]}</p>`).join('')}
 <p>${t('Contribution to log-odds vs. the training mean. These are associations, not causes.','O‘qitishdagi o‘rtacha qiymatga nisbatan log-odds hissasi. Bu bog‘liqlik sababni isbotlamaydi.')}</p>
 ${factors.map(([i,v])=>`<div class="factor"><span>${names()[i]}</span><b style="width:${Math.min(100,Math.abs(v)*16)}%;background:${v>0?'#dc8351':'#21856e'}"></b><code>${v>0?'+':''}${v.toFixed(2)}</code></div>`).join('')}
 <p>${t('Intercept','Erkin had')} ${model.bias.toFixed(3)} · ${t('Typical','Odatiy')} ${fmt(a.usual)} UZS</p></details>
 <form id="action">
 <label for="note">${t('Analyst note','Tahlilchi izohi')}</label>
 <textarea id="note" minlength="3" maxlength="400" rows="2" required placeholder="${t('What did you observe? Use fictional details only.','Qanday belgi topdingiz? Shaxsiy ma’lumot yozmang.')}">${safe(drafts[a.id]||'')}</textarea>
 <div class="buttons"><select id="verdict" aria-label="${t('Decision','Qaror')}">
 ${['escalated','closed','open'].map((s,i)=>`<option value="${s}">${[t('Escalate to L2','L2 ga yuborish'),t('Close as benign','Xavfsiz deb yopish'),t('Keep / reopen','Ochiq qoldirish')][i]}</option>`).join('')}
 </select><button class="btn solid" type="submit">${t('Save decision','Saqlash')}</button></div></form>
 <div class="pair bottom">${chip(a)}<button class="sub" id="report">${t('Export report','Hisobot olish')} ↓</button></div>
 ${logs.map(r=>`<div class="item"><strong>${safe(statusName(r.status))}</strong> · ${safe(r.at.slice(0,19).replace('T',' '))} UTC<p>${safe(r.note)}</p></div>`).reverse().join('')}
 <details><summary>${t('Reveal simulated outcome','Sun’iy natijani ochish')}</summary><p>${a.truth?t('Simulated fraud. This was a true positive.','Sun’iy firibgarlik. Model to‘g‘ri aniqlagan.'):t('Legitimate payment. This was a false positive.','Oddiy to‘lov. Model xato signal bergan.')}</p></details>
 <button class="mobile sub" id="back">↑ ${t('Back to queue','Ro‘yxatga qaytish')}</button>`;
 $('note').oninput=e=>drafts[a.id]=e.target.value;
 $('action').onsubmit=e=>{e.preventDefault();saveDecision(a,logs.length)};
 $('report').onclick=()=>download(a.id+'.txt',[
 'TraceDesk | SYNTHETIC TRAINING DATA | '+model.version,a.id+' | '+a.at,fmt(a.amount)+' UZS',
 'Risk score '+pct(a.p)+' / review threshold '+pct(model.threshold),
 ...clues,...a.flags.map(k=>k+' '+ruleNames()[k]),'',...timeline.map(e=>e.at+' '+eventName(e.kind)),
 '',t('Saved decisions','Saqlangan qarorlar'),...logs.map(r=>r.at+' '+r.status+' '+r.note),
 '','Simulation only. No action was taken on a payment.'].join('\n'));
 $('back').onclick=()=>$('list').scrollIntoView();
}


function download(file,text){
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
 a.download=file; a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
async function saveDecision(a,version){
 const payload={status:$('verdict').value,note:$('note').value.trim(),version};
 if(payload.note.length<3) return alertMsg(t('Add a rationale of at least 3 characters.','Kamida 3 ta belgi kiriting.'));
 let row={...payload,version:version+1,id:a.id,at:new Date().toISOString()};
 try{
   if(SERVER){
    const res=await fetch('/api/cases/'+a.id,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    if(!res.ok) throw Error();
    row=await res.json();
   }else{
    if((localStorage.getItem(key)||'[]')!==JSON.stringify(historyLog))throw Error();
    localStorage.setItem(key,JSON.stringify([...historyLog,row]));
   }
   historyLog.push(row);delete drafts[a.id];
   if($('rows')){
     if(active===a&&!matches().includes(a)) filter='all';
     if(active===a)page=Math.floor(matches().indexOf(a)/per);
     desk();
   }
   alertMsg(t('Decision saved for ','Qaror saqlandi · ')+a.id);
 }catch{alertMsg(t('Not saved. Check storage or reload to see newer changes.','Saqlanmadi. Xotirani tekshiring yoki sahifani yangilang.'))}
}
function lab(){
 $('root').innerHTML=topBlock(t('Model evaluation  /  02','Model bahosi  /  02'),t('What should we review?','Qaysi to‘lovlarni tekshiramiz?'),
 t('Change the cutoff to explore precision and recall. The review queue stays fixed.','Chegarani o‘zgartirib natijani solishtiring. Asosiy navbat o‘zgarmaydi.'),
 `<button id="metrics" class="btn">${t('Metrics','Natijalar')} JSON ↓</button>`)+`
 <div class="columns lab"><section class="panel pad">
 <div class="pair"><h2>${t('Review threshold','Qaror chegarasi')}</h2><strong id="cutoff"></strong></div>
 <input id="range" type="range" min="1" max="99" value="${cut}" aria-label="Threshold">
 <div class="pair"><small>${t('More alerts','Ko‘proq signal')}</small><small>${t('Fewer alerts','Kamroq signal')}</small></div>
 <button id="reset" class="sub">↺ ${t('Validation choice','Dastlabki chegara')} · ${m.selected}/100</button>
 <div id="results"></div>
 </section>
 <section class="panel pad"><div class="eyebrow">SCIKIT-LEARN &nbsp; / &nbsp; ${model.version}</div>
 <h2>${t('How it was tested','Sinov usuli')}</h2>
 <p>${t('Logistic regression uses seven signals from the time of each payment request. A fixed rule baseline flags any of the three patterns below.','Logistik regressiya har bir to‘lov so‘rovi vaqtidagi yetti belgidan foydalanadi. Taqqoslash uchun quyidagi uch qoidaning birortasi bajarilsa ham signal beriladi.')}</p>
 <div class="splits">${[['Train',m.train],['Validation',m.validation],['Test',m.test]].map(([k,v])=>`<div>${k}<b>${fmt(v)}</b></div>`).join('')}</div>
 <p>${t('Chronological split by UTC day. F1 was maximized on validation data. The test set has','UTC kunlari bo‘yicha ajratilgan. Chegara validatsiyadagi eng katta F1 asosida tanlangan. Testdagi sun’iy firibgarliklar soni')} ${m.positive} / ${fmt(m.test)}.</p>
 <div class="pair stats"><strong>AP ${m.average_precision.toFixed(3)}</strong><strong>ROC AUC ${m.roc_auc.toFixed(3)}</strong></div>
 ${Object.entries(ruleNames()).map(([a,b])=>`<p><code>${a}</code> · ${b}</p>`).join('')}
 <p class="hint">${t('The simulator creates correlated signals. Scores may behave very differently on real transactions. No payments are blocked.','Simulyator o‘zaro bog‘liq belgilar yaratadi. Haqiqiy tranzaksiyalarda natija keskin farq qilishi mumkin. To‘lovlar bloklanmaydi.')}</p>
 </section></div>`;
 $('metrics').onclick=()=>download('tracedesk-metrics.json',JSON.stringify(m,null,2));
 $('range').oninput=e=>{cut=+e.target.value;updateLab()};
 $('reset').onclick=()=>{$('range').value=cut=m.selected;updateLab()};
 updateLab();
}
function updateLab(){
 const r=m.curve[cut],b=m.baseline;
 $('cutoff').textContent=cut+' / 100';
 $('results').innerHTML=`<div class="pair"><h3>${t('Alerts','Signallar')} · ${r.tp+r.fp}</h3><small>${t('Test set','Test to‘plami')} · ${fmt(m.test)}</small></div>
 <div class="matrix">${[['tp',t('Fraud flagged','Aniqlangan')],['fp',t('False alerts','Xato signallar')],['fn',t('Missed fraud','O‘tkazib yuborilgan')],['tn',t('Correctly cleared','To‘g‘ri o‘tkazilgan')]].map(([k,v])=>`<div class="${k}">${v}<b>${fmt(r[k])}</b></div>`).join('')}</div>
 <table><thead><tr><th>${t('Metric','Mezon')}</th><th>${t('Rules','Qoidalar')}</th><th>ML · ${cut}</th></tr></thead><tbody>
 ${['precision','recall','f1'].map(k=>`<tr><td>${k==='f1'?'F1':k}</td><td>${pct(b[k])}</td><td>${pct(r[k])}</td></tr>`).join('')}
 <tr><td>${t('False alerts','Xato signallar')}</td><td>${b.fp}</td><td>${r.fp}</td></tr></tbody></table>
 <p>${t('Precision measures the share of alerts that were fraud. Recall measures the share of fraud found. F1 combines both.','Precision signallar ichidagi haqiqiy ijobiy holatlar ulushi. Recall barcha firibgarliklarning qancha qismi topilganini ko‘rsatadi. F1 ikkisini birlashtiradi.')}</p>`;
}
function guide(){
 $('root').innerHTML=topBlock(t('Investigation guide  /  03','Tekshiruv tartibi  /  03'),t('Two cases to try','Ikkita misolni sinab ko‘ring'),
 t('Practice a handoff using only the visible evidence.','Ko‘rinib turgan dalillar asosida tekshiruvni mashq qiling.'))+`
 <div class="columns lab">${[
 ['TD-30000',t('Unusual payment','Noodatiy to‘lov'),t('Check the new device, payment amount and earlier activity. Decide if the session warrants escalation.','Yangi qurilma, to‘lov miqdori va avvalgi faollikni tekshiring. Holatni yuqori bosqichga yuborish kerakmi?')],
 ['TD-24236',t('A possible false alarm','Ehtimoliy xato signal'),t('Several rules fired. Compare the amount with the typical payment before drawing a conclusion. What else should an analyst verify?','Bir nechta qoida ishladi. Xulosa chiqarishdan avval to‘lovni odatiy summa bilan solishtiring. Yana nimani tekshirish lozim?')]
 ].map(([id,title,body])=>`<section class="panel pad"><div class="eyebrow">${id}</div><h2>${title}</h2><p>${body}</p><button class="btn solid jump" data-id="${id}">${t('Open case','Holatni ochish')} →</button></section>`).join('')}</div>
 <section class="panel pad guide"><h2>${t('Write a clear analyst note','Tahlilchi izohini yozing')}</h2>
 <p>${t('Record the UTC time and observed facts, one alternative explanation and the next check. Save a decision, reveal the synthetic label, then export the report. L2 means a more experienced reviewer. Decisions only update this exercise.','UTC vaqti, dalillar, boshqa ehtimoliy sabab va navbatdagi tekshiruvni yozing. Qarorni saqlang, sun’iy natijani oching va hisobotni yuklang. L2 tajribaliroq mutaxassisni anglatadi. Qaror faqat mashqda saqlanadi.')}</p>
 <p class="hint">${t('Use fictitious details only. This is an educational simulation without bank connections or a live SIEM.','Faqat to‘qima ma’lumot kiriting. Bu o‘quv simulyatsiyasi. Bank yoki ishlayotgan SIEM bilan aloqa yo‘q.')}</p>
 <a class="sub" href="https://github.com/1sfandiyor/TraceDesk#readme" target="_blank" rel="noopener">${t('Read the technical notes','Texnik tavsif')} ↗</a></section>`;
 document.querySelectorAll('.jump').forEach(b=>b.onclick=()=>{
    filter='all';search=b.dataset.id;page=0;active=cases.find(c=>c.id===search);location.hash='desk';
 });
}
function render(){
 header();
 if(location.hash==='#lab')lab();
 else if(location.hash==='#guide')guide();
 else desk();
}
async function init(){
 try{
   const rows=SERVER?await (await fetch('/api/history')).json():JSON.parse(localStorage.getItem(key)||'[]');
   if(!Array.isArray(rows)||rows.some(r=>!r||typeof r.note!=='string'||typeof r.at!=='string'||!['open','closed','escalated'].includes(r.status)))throw Error();
   historyLog=rows;
 }catch{alertMsg(t('Could not load decision history.','Qarorlar tarixini yuklab bo‘lmadi.'))}
 $('language').onclick=()=>{uz=!uz;render()};
 window.onhashchange=()=>{render();scrollTo(0,0)};
 render();
}
init();

