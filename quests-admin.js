/* PD quests — compact admin panel. Manager rights are enforced in Police API. */
(()=>{'use strict';const ROOT=document.getElementById('pdAdminQuests');if(!ROOT)return;
const API='https://police-api-bqyk.onrender.com';const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));const money=n=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(Number(n)||0);
let boot=null,roster=[],requests=[],jobs=[],rewards=[],history=[],mode=new URLSearchParams(location.search).has('quest-requests')?'requests':'members',loaded=false,loading=false,filter='all',current=null;
const departments = [
  ['LSPD','Los Santos Police Department'],
  ['SFPD','San Fierro Police Department'],
  ['LVPD','Las Venturas Police Department']
];
const rosterGroups = [
  ['leader','Лидеры'],
  ['senior','Старший состав'],
  ['blacklist','Чёрный список старшего состава']
];
const openGroups = new Set();
const pendingActions = new WeakSet();
const css=document.createElement('style');css.textContent=`
#pdAdminQuests .q-card.q-blacklisted{border-color:#986073;background:linear-gradient(135deg,#392130,#241a28)}
#pdAdminQuests .q-departments{display:grid;gap:12px;margin-bottom:15px}
#pdAdminQuests .q-department{
  min-width:0;overflow:hidden;border:1px solid var(--department-edge);
  border-radius:13px;background:#0b1d30;
}
#pdAdminQuests .q-department[data-department="LSPD"]{
  --department-title:#b2ebcd;--department-edge:#3c8067;--department-fill:#163f38;
}
#pdAdminQuests .q-department[data-department="SFPD"]{
  --department-title:#bae4ff;--department-edge:#437fa1;--department-fill:#153e59;
}
#pdAdminQuests .q-department[data-department="LVPD"]{
  --department-title:#ffc2c9;--department-edge:#a45767;--department-fill:#4d2938;
}
#pdAdminQuests .q-department-title{
  margin:0;padding:10px 13px;border-bottom:1px solid var(--department-edge);
  background:linear-gradient(105deg,var(--department-fill),#0d2134 85%);
  color:var(--department-title);font-size:12px;font-weight:900;
  line-height:1.4;letter-spacing:.065em;text-transform:uppercase;
}
#pdAdminQuests .q-group-list{display:grid;gap:5px;padding:7px}
#pdAdminQuests .q-group{min-width:0}
#pdAdminQuests .q-group[data-track="leader"]{
  --group-ink:#ffb4bb;--group-edge:#a85264;--group-fill:#452433;
}
#pdAdminQuests .q-group[data-track="senior"]{
  --group-ink:#ffe098;--group-edge:#967448;--group-fill:#3a3028;
}
#pdAdminQuests .q-group[data-track="blacklist"]{
  --group-ink:#eeb1cb;--group-edge:#813c59;--group-fill:#32192b;
}
#pdAdminQuests .q-group > summary{
  display:flex;align-items:center;gap:9px;min-height:34px;
  padding:6px 10px;border:1px solid var(--group-edge);border-radius:8px;
  background:var(--group-fill);color:var(--group-ink);cursor:pointer;
  list-style:none;font-size:11px;font-weight:850;letter-spacing:.045em;text-transform:uppercase;
}
#pdAdminQuests .q-group > summary::-webkit-details-marker{display:none}
#pdAdminQuests .q-group > summary::before{
  content:"";width:6px;height:6px;flex:0 0 6px;
  border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;
  transform:rotate(-45deg);
}
#pdAdminQuests .q-group[open] > summary::before{transform:rotate(45deg)}
#pdAdminQuests .q-group > summary:is(:hover,:focus-visible){border-color:currentColor}
#pdAdminQuests .q-group-count{
  margin-inline-start:auto;min-width:24px;border-radius:8px;
  padding:1px 6px;background:#080b1540;text-align:center;font-variant-numeric:tabular-nums;
}
#pdAdminQuests .q-group > .q-cards{margin:7px 0 3px}
#pdAdminQuests .q-group > .q-empty{margin:0;padding:12px;text-align:left}
@media(max-width:480px){
  #pdAdminQuests .q-department-title{font-size:11px;padding:9px 10px}
}
#pdAdminQuests{display:grid;gap:15px}#pdAdminQuests.hidden{display:none!important}#pdAdminQuests .q-controls{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}#pdAdminQuests .q-buttons{display:flex;gap:5px;flex-wrap:wrap}#pdAdminQuests .q-buttons button{padding:10px 14px;background:transparent;border:0;border-bottom:2px solid transparent;color:#a7c8e6;font-size:12px;font-weight:900}#pdAdminQuests .q-buttons button.active{color:#f8fbff;border-color:#61c7ff}#pdAdminQuests .q-cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}#pdAdminQuests .q-card{background:linear-gradient(135deg,#0b263d,#091a2d);border:1px solid #3d6787a0;border-radius:14px;padding:15px;display:grid;gap:10px}#pdAdminQuests .q-card h3{font-size:15px;margin:0}#pdAdminQuests .q-card small{color:#8dabca}#pdAdminQuests .q-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}#pdAdminQuests .q-grid label{font-size:11px;color:#b7d7ed;display:grid;gap:5px;font-weight:800}#pdAdminQuests input,#pdAdminQuests select,#pdAdminQuests textarea{min-width:0;width:100%;border:1px solid #396b92;border-radius:9px;background:#071a2c;color:#eaf9ff;padding:10px}#pdAdminQuests textarea{min-height:62px;resize:vertical}#pdAdminQuests .q-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}#pdAdminQuests .q-actions button,#pdAdminQuests .q-controls>button{background:#124d7e;border:1px solid #4eacdf;color:#fff;border-radius:9px;padding:10px 14px;font-weight:850;font-size:12px}#pdAdminQuests .q-actions .red{background:#683342;border-color:#bf6382}#pdAdminQuests .q-select{max-width:160px}#pdAdminQuests .q-state{color:#92ead5;font-size:12px;min-height:20px;font-weight:750}#pdAdminQuests .q-state.bad{color:#ffacbf}#pdAdminQuests .q-table{overflow-x:auto}#pdAdminQuests table{width:100%;border-collapse:collapse;min-width:610px}#pdAdminQuests th{text-align:left;font-size:11px;color:#87bce0;background:#0c2a44;padding:10px}#pdAdminQuests td{padding:10px;border-bottom:1px solid #34546a;font-size:12px}#pdAdminQuests .q-empty{color:#9ab4c8;padding:25px;text-align:center}#pdAdminQuests .q-audit{color:#97adc2;font-size:11px}#pdAdminQuests .q-card .q-balance{font-size:23px;color:#82e4ca;font-weight:900}@media(max-width:780px){#pdAdminQuests .q-cards{grid-template-columns:1fr}#pdAdminQuests .q-grid{grid-template-columns:1fr}}`;
document.head.append(css);
const get=f=>ROOT.querySelector(f);
function state(t,bad=false){const el=get('.q-state');if(el){el.textContent=t;el.classList.toggle('bad',bad)}}
async function api(p,m='GET',d){const token=window.PoliceSession?.get?.();if(!token)throw Error('Войди в аккаунт');const c=new AbortController(),timer=setTimeout(()=>c.abort(),m==='GET'?100000:18000);try{const r=await fetch(API+p,{method:m,headers:{Authorization:'Bearer '+token,Accept:'application/json',...(d!==undefined?{'Content-Type':'application/json'}:{})},body:d===undefined?undefined:JSON.stringify(d),cache:'no-store',signal:c.signal});const x=await r.json().catch(()=>({}));if(!r.ok||!x.ok)throw Error(x.error||'Ошибка '+r.status);return x;}finally{clearTimeout(timer)}}
const privileged=()=>boot?.me?.permissions==='all';
const leaderDepartment=()=>boot?.me?.role==='leader' ? boot.me.department : null;
function shell(){ROOT.innerHTML=`<div class="q-controls"><div class="q-buttons"><button data-view="members" class="active">Состав</button><button data-view="requests">Заявки</button><button data-view="jobs">Работы</button><button data-view="rewards">Магазин</button><button data-view="history">Архив</button></div><select class="q-select" id="qDept"><option value="all">Все PD</option><option>LSPD</option><option>SFPD</option><option>LVPD</option></select></div><div class="q-state" role="status"></div><div id="qContent"></div>`;
ROOT.addEventListener('click',async e=>{const drop=e.target.closest('[data-delete-member]');if(drop){if(confirm('Удалить сотрудника из состава?'))await act(drop,()=>api('/api/portal/quests/members/'+encodeURIComponent(drop.dataset.deleteMember),'DELETE'));return}const v=e.target.closest('[data-view]');if(v){mode=v.dataset.view;render();return}const a=e.target.closest('[data-approve],[data-reject]');if(a){await decide(a.dataset.approve||a.dataset.reject,a.hasAttribute('data-approve')?'approved':'rejected',a);return}});
get('#qDept').onchange=e=>{filter=e.target.value;render()};}
function take(arr){return (filter==='all'?arr:arr.filter(x=>x.department===filter))}
function render(){if(!boot)return;get('#qDept').disabled=!privileged();if(!privileged()){filter=boot.me.department;get('#qDept').value=filter}ROOT.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===mode));for(const t of ['jobs','rewards','history']){const b=get(`[data-view="${t}"]`);if(b)b.hidden=!privileged()&&t!=='history'}const box=get('#qContent');if(!box)return;
for(const group of box.querySelectorAll('[data-roster-group]')){
  if(group.open)openGroups.add(group.dataset.rosterGroup);
  else openGroups.delete(group.dataset.rosterGroup);
}
if(mode==='members')box.innerHTML=renderDepartments()+memberCreate();
if(mode==='requests')box.innerHTML=`<div class="q-cards">${take(requests).map(requestCard).join('')}</div>${!requests.length?'<div class="q-empty">Заявок пока нет</div>':''}`;
if(mode==='jobs')box.innerHTML=`<div class="q-cards">${jobs.map(jobCard).join('')}</div>`;
if(mode==='rewards')box.innerHTML=`<div class="q-cards">${rewards.map(rewardCard).join('')}</div>`;
if(mode==='history')box.innerHTML=`<div class="q-table"><table><thead><tr><th>Дата</th><th>PD</th><th>Сотрудник</th><th>Раздел</th><th>Операция</th><th>Баллы</th></tr></thead><tbody>${take(history).map(h=>`<tr><td>${esc(h.event_date||h.date_text||'—')}</td><td>${esc(h.department)}</td><td>${esc(h.nickname)}</td><td>${h.track==='leader'?'Лидеры':h.track==='senior'?'Старший состав':'—'}</td><td>${esc(h.description||h.event_type)}${h.needs_review?' ⚠':''}</td><td>${esc(h.amount??'—')}</td></tr>`).join('')}</tbody></table></div>`;
if(mode==='members'){
 box.querySelectorAll('form[data-member]').forEach(f=>f.addEventListener('submit',saveMember));
 box.querySelectorAll('form[data-balance]').forEach(f=>f.addEventListener('submit',adjust));
 const createForm=box.querySelector('#qCreateMember');
 if(createForm){
   createForm.addEventListener('submit',createMember);
   createForm.elements.track.addEventListener('change',()=>{
     const black=createForm.elements.track.value==='blacklist';
     createForm.querySelector('[data-quest-blacklist-reason]').hidden=!black;
     createForm.elements.warnings.required=black;
     if(!black)createForm.elements.warnings.value='';
   });
 }
 box.querySelectorAll('form[data-quest-bind]').forEach(f=>f.addEventListener('submit',bindMember));
}
if(mode==='jobs')box.querySelectorAll('form[data-job]').forEach(f=>f.addEventListener('submit',saveJob));
if(mode==='rewards')box.querySelectorAll('form[data-reward]').forEach(f=>f.addEventListener('submit',saveReward));
}
function renderDepartments(){
  const sections = departments.filter(([department]) => filter==='all'||filter===department);
  return `<div class="q-departments">${sections.map(([department,title]) =>
    `<section class="q-department" data-department="${department}" aria-label="${title}">
      <h3 class="q-department-title">${title}</h3>
      <div class="q-group-list">${rosterGroups.map(([track,label]) => {
        const key = department+'-'+track;
        const entries = roster.filter(row => row.department===department&&row.track===track);
        const content = entries.length
          ? `<div class="q-cards">${entries.map(member).join('')}</div>`
          : '<p class="q-empty">Нет записей</p>';
        return `<details class="q-group" data-track="${track}" data-roster-group="${key}"${openGroups.has(key)?' open':''}>
          <summary>${label}<span class="q-group-count" aria-label="Записей: ${entries.length}">${entries.length}</span></summary>
          ${content}
        </details>`;
      }).join('')}</div>
    </section>`
  ).join('')}</div>`;
}

function proofLines(value){
 try{
   const rows=JSON.parse(value);
   if(Array.isArray(rows))return rows.map(({label,url})=>[label,url].filter(Boolean).join(' ')).join('\n');
 }catch{}
 return value||'';
}
function member(m){return `<div class="q-card ${m.track==='blacklist'?'q-blacklisted':''}"><div><h3>${esc(m.nickname)} <small>${esc(m.department)} · ${m.track==='leader'?'Шеф':m.track==='blacklist'?'Чёрный список':'Старший состав'}</small></h3>${PoliceQuestAccount.row(m.site_user)}<div class="q-balance">${money(m.balance)} <small>баллов</small></div></div>${m.site_login?'':`<form class="quest-account-bind" data-quest-bind="${esc(m.id)}">${PoliceQuestAccount.field()}<div class="q-actions"><button type="submit">Привязать аккаунт</button></div></form>`}<form data-member="${esc(m.id)}"><div class="q-grid">${m.site_login?'':`<label>Игровой ник<input name="nickname" value="${esc(m.nickname)}" required maxlength="80"></label>`}<label>Номер аккаунта<input name="account_number" value="${esc(m.account_number)}" maxlength="30"></label><label>Предупреждения<input name="warnings" value="${esc(m.warnings)}" maxlength="180"></label><label>Выговоры<input name="reprimands" value="${esc(m.reprimands)}" maxlength="180"></label><label>Наказания: текст и HTTPS-ссылка на каждой строке<textarea name="proof_lines" rows="3" maxlength="10000">${esc(proofLines(m.proof))}</textarea></label><label>Примечание<input name="note" value="${esc(m.note)}" maxlength="500"></label></div><div class="q-actions"><button type="submit">Сохранить</button><button type="button" class="red" data-delete-member="${esc(m.id)}">Удалить</button></div></form>${m.track!=='blacklist'?`<form data-balance="${esc(m.id)}"><div class="q-grid"><label>Изменить баланс (+/-)<input name="amount" type="number" step="0.1" required placeholder="+10 / -5"></label><label>Причина<input name="reason" required maxlength="500" placeholder="Причина операции"></label></div><div class="q-actions"><button type="submit">Применить</button></div></form>`:''}</div>`}
function memberCreate(){return `<form id="qCreateMember" class="q-card"><h3>Добавить сотрудника</h3><div class="q-grid"><label>Департамент<select name="department">${(leaderDepartment()?[leaderDepartment()]:['LSPD','SFPD','LVPD']).map(d=>`<option ${d===boot?.me?.department?'selected':''}>${d}</option>`).join('')}</select></label><label>Роль<select name="track"><option value="senior">Старший состав</option>${privileged()?'<option value="leader">Шеф</option>':''}${privileged()||leaderDepartment()?'<option value="blacklist">Чёрный список старшего состава</option>':''}</select></label>${PoliceQuestAccount.field()}<label data-quest-blacklist-reason hidden>Причина<input name="warnings" maxlength="180"></label></div><div class="q-actions"><button type="submit">Добавить</button></div></form>`}
function requestCard(r){return `<div class="q-card"><h3>${esc(r.item_title)}${['senior_14','leader_14'].includes(r.item_id)?' · '+money(r.quantity===1?100000:r.quantity)+' $':''}</h3><small>${esc(r.nickname)} · ${esc(r.department)} · ${r.track==='leader'?'Шеф':'Старший состав'} · ${r.kind==='quest'?'Работа':'Обмен'}</small><div class="q-balance">${money(r.points)} <small>баллов</small></div>${r.evidence_url?`<a href="${esc(r.evidence_url)}" target="_blank" rel="noopener noreferrer">Доказательства ↗</a>`:''}${r.note?`<small>${esc(r.note)}</small>`:''}<div class="q-actions">${r.status==='pending'&&(privileged()||(r.track==='senior'&&r.department===boot.me.department))?`<button data-approve="${esc(r.id)}">Одобрить</button><button class="red" data-reject="${esc(r.id)}">Отклонить</button>`:`<small>${r.status==='approved'?'Одобрено':'Отклонено'}</small>`}</div></div>`}
function jobCard(j){return `<form class="q-card" data-job="${esc(j.id)}"><h3>${esc(j.title)}</h3><div class="q-grid"><label>Мин. баллы<input name="points_min" type="number" step="0.1" min="0" max="500" value="${j.points_min}"></label><label>Макс. баллы<input name="points_max" type="number" step="0.1" min="0" max="500" value="${j.points_max}"></label><label>Лимит в день<input name="daily_limit" type="number" min="0" value="${j.daily_limit??''}"></label><label>Лимит в неделю<input name="weekly_limit" type="number" min="0" value="${j.weekly_limit??''}"></label></div><label class="q-grid">Условия<textarea name="requirements">${esc(j.requirements)}</textarea></label><div class="q-actions"><label><input type="checkbox" name="active" ${j.active?'checked':''}> Активно</label><button type="submit">Сохранить</button></div></form>`}
function rewardCard(j){return `<form class="q-card" data-reward="${esc(j.id)}"><h3>${esc(j.title)}</h3><div class="q-grid"><label>Стоимость<input name="cost" type="number" step="0.1" min="0" value="${j.cost??''}"></label><label>Условия<textarea name="conditions">${esc(j.conditions)}</textarea></label></div><div class="q-actions"><label><input type="checkbox" name="active" ${j.active?'checked':''}> Активно</label><button type="submit">Сохранить</button></div></form>`}
function values(f){return Object.fromEntries(new FormData(f).entries())}
async function act(button,task){
  if(pendingActions.has(button))return;
  pendingActions.add(button);
  button.disabled=true;
  state('Сохраняю…');
  try{
    await task();
    state('Сохранено');
    await refresh();
  }catch(error){
    state(error.message,true);
  }finally{
    pendingActions.delete(button);
    if(button.dataset.pdBusyOwned!=='true')button.disabled=false;
  }
}
async function saveMember(e){e.preventDefault();const f=e.target,m=roster.find(x=>x.id===f.dataset.member);if(!m)return;const data=values(f);if(f.elements.proof_lines.defaultValue!==data.proof_lines)data.proof_entries=data.proof_lines.split('\n').map(line=>line.trim()).filter(Boolean).map((line,i)=>{
 const match=line.match(/^(.*?)\s*(https:\/\/\S+)$/i);
 return match?{label:match[1].trim()||'Ссылка '+(i+1),url:match[2]}:{label:line,url:''};
});delete data.proof_lines;await act(f.querySelector('button'),()=>api('/api/portal/quests/members/'+m.id,'PUT',data))}
async function adjust(e){e.preventDefault();const f=e.target,m=roster.find(x=>x.id===f.dataset.balance);if(!m)return;await act(f.querySelector('button'),()=>api('/api/portal/quests/adjust','POST',{member_id:m.id,amount:Number(f.elements.amount.value),reason:f.elements.reason.value}))}
async function saveAccount(event,memberId) {
  event.preventDefault();
  const form=event.target,data=values(form);
  if(!data.site_login){state('Выберите зарегистрированного пользователя из поиска.',true);return;}
  if(memberId)data.member_id=memberId;
  await act(event.submitter||form.querySelector('button[type=submit]'),()=>PolicePublicData.questRosterAccount('save',data));
}
const createMember=event=>saveAccount(event);
const bindMember=event=>saveAccount(event,event.target.dataset.questBind);
async function decide(id,action,btn){const note=action==='rejected'?prompt('Причина отказа:')||'':' ';await act(btn,()=>api('/api/portal/quests/requests/'+id+'/review','PUT',{action,note}))}
async function saveJob(e){e.preventDefault();const f=e.target;const v=values(f);await act(f.querySelector('button'),()=>api('/api/portal/quests/catalog/'+f.dataset.job,'PUT',{points_min:Number(v.points_min),points_max:Number(v.points_max),daily_limit:v.daily_limit===''?null:Number(v.daily_limit),weekly_limit:v.weekly_limit===''?null:Number(v.weekly_limit),requirements:v.requirements,active:f.elements.active.checked}))}
async function saveReward(e){e.preventDefault();const f=e.target,v=values(f);await act(f.querySelector('button'),()=>api('/api/portal/quests/rewards/'+f.dataset.reward,'PUT',{cost:v.cost===''?null:Number(v.cost),conditions:v.conditions,active:f.elements.active.checked}))}
async function refresh(){if(loading)return;loading=true;try{const r=await Promise.all([window.PolicePublicData.questWorkspace('rankings'),window.PolicePublicData.admin('quest-requests')]);roster=(r[0].items||[]).filter(row=>row.editable);requests=r[1].items||[];if(privileged()){const h=await window.PolicePublicData.admin('quest-history');history=h.items||[];}
else if(leaderDepartment()){
 const exchanges=await Promise.all(['senior-exchange','leader-exchange'].map(view=>window.PolicePublicData.questWorkspace(view)));
 history=exchanges.flatMap((result,index)=>(result.items||[]).map(row=>({...row,track:index===0?'senior':'leader'}))).sort((a,b)=>String(b.event_date||'').localeCompare(String(a.event_date||'')));
}
render()}catch(e){state(e.message,true)}finally{loading=false}}
async function init(){if(loading)return;if(!loaded){loading=true;try{boot=await window.PolicePublicData.admin('quest-bootstrap');if(boot.me.permissions==='self')throw Error('Недостаточно прав');jobs=boot.jobs||[];rewards=boot.rewards||[];shell();loaded=true;}catch(e){ROOT.innerHTML='<div class="pd-admin-card">'+esc(e.message)+'</div>';loading=false;return}loading=false;}await refresh()}
window.PoliceQuestAdmin={init};
})();
