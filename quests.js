(()=>{'use strict';
const API='https://police-api-bqyk.onrender.com',fmt=n=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(Number(n)||0);
const $=id=>document.getElementById(id),h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]));
const state={boot:null,view:'shop',jobFilter:'all',requests:[],requestsLoaded:false,openKind:null,openItem:null,busy:false};
const safeImg=(u,fallback='quest_cyber_assets/icon_shield.png')=>{try{if(!u)return fallback;const p=new URL(String(u),location.href);return (p.protocol==='https:'||(p.protocol==='http:'&&p.host===location.host))&&!p.username&&!p.password?p.href:fallback;}catch{return fallback}};
const initials=s=>String(s||'?').trim().split(/[\s_]+/).slice(0,2).map(v=>v[0]||'').join('').toUpperCase()||'?';
const deptOK=d=>['LSPD','SFPD','LVPD'].includes(d);
const token=()=>window.PoliceSession?.get?.();
const auth=async(path,method,body)=>{
 const t=token();if(!t)throw Error('Войди в аккаунт Police Department');
 const c=new AbortController(),time=setTimeout(()=>c.abort(),20000);
 try{const r=await fetch(API+path,{method,headers:{Authorization:'Bearer '+t,Accept:'application/json',...(body!==undefined?{'Content-Type':'application/json'}:{})},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',signal:c.signal});const j=await r.json().catch(()=>({}));if(!r.ok||!j.ok)throw Error(j.error||'Ошибка сервера '+r.status);return j}
 catch(e){if(e?.name==='AbortError')throw Error('Сервер не ответил. Повтори попытку.');throw e}
 finally{clearTimeout(time)}
};
const me=()=>state.boot?.me||{},canApply=()=>['senior','leader'].includes(me().role)&&deptOK(me().department);
const announce=(message,bad=false)=>{const n=$('notice');n.textContent=message||'';n.classList.toggle('error',bad)};
const niceDate=v=>{if(!v)return '—';const raw=String(v).trim();return /^\d{4}-\d{2}-\d{2}/.test(raw)?raw.slice(0,10).split('-').reverse().join('.'):raw;};
const price=x=>Number(x.points_min)===Number(x.points_max)?fmt(x.points_min):fmt(x.points_min)+'–'+fmt(x.points_max);
const views=['shop','chiefs','seniors','senior-exchange','chief-work','leader-exchange','balance-audit','jobs','requests'];
function rewardOptions(reward){
 const choices=reward.id==='leader_15'?[[1,'1 срок'],[2,'2 срока']]:
   reward.id==='leader_22'?[[50000,'50 000 патронов'],[100000,'100 000 патронов']]:[];
 const price=/^\s*(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)\s*$/.exec(reward.cost_label||'');
 return price?choices.map(([quantity,label],index)=>({quantity,label,cost:Number(price[index+1].replace(',','.'))})):[];
}
const workspace=PoliceQuestWorkspace({me,auth,announce,h,fmt,niceDate,canApply,rewardOptions});
const managementViews=['chief-work','balance-audit'];
const canManageChiefs=()=>me().permissions==='all';
const canViewLeaderExchange=()=>canManageChiefs()||['leader','senior'].includes(me().role);
function canOpenView(view){
 if(!views.includes(view))return false;
 if(view==='leader-exchange')return canViewLeaderExchange();
 return !managementViews.includes(view)||canManageChiefs();
}
function setView(view){
 if(!canOpenView(view))return;
 state.view=view;
 document.querySelectorAll('.side-nav button[data-tab]').forEach(button=>{
  const active=button.dataset.tab===view;
  button.classList.toggle('active',active);
  if(active)button.setAttribute('aria-current','page');
  else button.removeAttribute('aria-current');
 });
 document.querySelectorAll('[data-panel]').forEach(panel=>panel.hidden=panel.dataset.panel!==view);
 announce('');
 if(view==='requests'&&token())loadRequests();
 if(view==='jobs'&&!state.boot)loadPublicJobs();
 if(view==='balance-audit')loadBalanceAudit();
 workspace.load(view);
}

async function loadBalanceAudit(offset=0){
 const host=$('questBalanceAudit');
 host.textContent='Загружаем историю…';
 try{
  const {items}=await PolicePublicData.questBalanceAudit(offset);
  host.innerHTML=items.length?`<div class="table-wrap quest-table-wrap" tabindex="0"><table class="history-table"><thead><tr><th>Дата</th><th>Кто изменил</th><th>У кого</th><th>Тип</th><th>Было</th><th>Изменение</th><th>Стало</th><th>Причина</th></tr></thead><tbody>${items.map(row=>`<tr>
   <td>${h(niceDate(row.created_at))}</td><td>${h(row.actor_nickname)}<br><small>@${h(row.performed_by)}</small></td>
   <td>${h(row.member_nickname)} · ${h(row.department)}</td><td>${row.track==='leader'?'Шеф':'Старший состав'}</td>
   <td>${row.balance_before==null?'—':fmt(row.balance_before)}</td><td>${row.amount==null?'—':(Number(row.amount)>0?'+':'')+fmt(row.amount)}</td>
   <td>${row.balance_after==null?'—':fmt(row.balance_after)}</td><td>${h([row.action==='removed_exchange'?('Удалён обмен'+(row.removed_amount==null?'':' ('+fmt(row.removed_amount)+' балл.)')):'',row.description,row.review_note].filter(Boolean).join(' · ')||'—')}</td></tr>`).join('')}</tbody></table></div>`:'<p>Записей пока нет.</p>';
  const pager=document.createElement('div');
  pager.className='pager';
  function button(label,page){
   const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=()=>loadBalanceAudit(page);pager.append(b);
  }
  if(offset>0)button('Назад',offset-50);
  if(items.length===50)button('Далее',offset+50);
  host.append(pager);
 }catch(error){host.textContent=error.message;}
}

let weeklyFocus=null;
function renderFocus(host){
 const fallback=window.PoliceQuestGuide.jobs.find(job=>job.reference&&job.title.startsWith('Фокус недели'));
 const focus=weeklyFocus||{title:'Фокус недели',description:fallback?.requirements||''};
 host.innerHTML=`<div class="weekly-focus-content">
  <div class="weekly-focus-label"><img src="quest_cyber_assets/icon_activity.png" alt="">Фокус недели</div>
  <h3 id="questWeeklyFocusTitle">${h(focus.title)}</h3>
  <div class="weekly-focus-body"><img src="quest_cyber_assets/icon_info.png" alt=""><p class="quest-focus-copy">${h(focus.description)}</p></div>
  ${canManageChiefs()&&weeklyFocus?`<details class="weekly-focus-edit"><summary>Редактировать фокус</summary>
    <form class="quest-catalog-form" data-focus-editor>
      <label>Заголовок<input name="title" required maxlength="160" value="${h(focus.title)}"></label>
      <label>Описание<textarea name="description" maxlength="4000" rows="4">${h(focus.description)}</textarea></label>
      <button class="btn-primary" type="submit">Сохранить фокус</button>
    </form></details>`:''}</div>`;
}
async function loadFocus(){
 try{weeklyFocus=await PolicePublicData.questFocus();renderFocus($('questWeeklyFocus'));}
 catch(error){if(canManageChiefs())announce(error.message,true);}
}
function renderRules(){
 const guide=window.PoliceQuestGuide;
 const sections=guide.sections.filter(section=>section.title==='Правила и отчётность');
 $('rulesContent').innerHTML='<section class="weekly-focus" id="questWeeklyFocus" aria-labelledby="questWeeklyFocusTitle"></section>'+
  sections.map(section=>`<details class="rules-section"><summary><img src="quest_cyber_assets/icon_info.png" alt="">${h(section.title)}</summary><div class="rules-copy">${section.lines.map(line=>`<p class="${/^[▶✡💫🕎🈚]/u.test(line)?'rule-item':''}">${h(line)}</p>`).join('')}</div></details>`).join('');
 renderFocus($('questWeeklyFocus'));
}

async function loadPublicJobs(){
 if(state.publicJobs){renderJobs();return;}
 if(state.publicJobsLoading)return;
 state.publicJobsLoading=true;
 $('jobsCards').innerHTML='<p class="empty-state loading">Загружаем задания</p>';
 try{
  const catalog=await PolicePublicData.questWorkspace('jobs');
  state.publicJobs=catalog.items||[];
  renderJobs();
 }catch(error){
  if(!state.boot)$('jobsCards').innerHTML='<p class="empty-state">'+h(error.message)+'</p>';
 }finally{state.publicJobsLoading=false;}
}
function renderJobs(){
 const source=state.boot?.jobs||state.publicJobs;
 if(!source)return;
 const query=$('jobSearch').value.trim().toLocaleLowerCase('ru');
 let rows=source.filter(x=>x.active!==false&&!/временно неактуально/i.test(x.title+' '+(x.requirements||''))).filter(x=>(state.jobFilter==='all'||x.audience===(state.jobFilter==='leader'?'leader':'all'))&&(!query||(x.title+' '+(x.requirements||'')).toLocaleLowerCase('ru').includes(query)));
 if($('jobSort').value==='title')rows.sort((a,b)=>a.title.localeCompare(b.title,'ru'));
 $('jobsCards').innerHTML=rows.length?rows.map((job,index)=>{
  const chief=job.audience==='leader';
  const limits=[job.daily_limit?'До '+fmt(job.daily_limit)+' в день':'',job.weekly_limit?'До '+fmt(job.weekly_limit)+' в неделю':''].filter(Boolean);
  const formula=job.calc_type==='online'||job.calc_type==='premium';
  const points=job.calc_type==='online'?'× '+fmt(Number(job.points_min)||0.2):
    job.calc_type==='premium'?fmt(Number(job.points_min)||4):price(job);
  const pointLabel=job.calc_type==='online'?'за сотрудника в сети':job.calc_type==='premium'?'за 50 000 $':job.calc_type==='per_unit'?'баллов за единицу':'баллов';
  const icon=chief?'rank':/патрул|ликвид|кпз/i.test(job.title)?'shield':
    /лекци|мероприят|собесед/i.test(job.title)?'staff':'quests';
  return `<article class="job-card" data-audience="${chief?'leader':'all'}" style="--job-delay:${Math.min(index,8)*28}ms">
   <div class="job-card-main">
    <div class="job-card-identity"><span class="job-card-icon"><img src="quest_cyber_assets/icon_${icon}.png" alt=""></span>
      <div><span class="job-audience">${chief?'Только шефам · 10 ранг':'Старший состав и шефы · 8–10 ранги'}</span>
      <h3>${h(job.title)}</h3></div>
    </div>
    <div class="job-card-score"><strong>${formula?'':'+'}${h(points)}</strong><small>${h(pointLabel)}</small></div>
   </div>
   ${limits.length?`<div class="job-limits">${limits.map(limit=>`<span>${h(limit)}</span>`).join('')}</div>`:''}
   <details class="job-disclosure"><summary><img src="quest_cyber_assets/icon_info.png" alt="">Условия и доказательства<span aria-hidden="true"></span></summary>
    <div class="job-disclosure-body"><p>${h(job.requirements||'Смотрите раздел «Правила и отчётность».')}</p></div></details>
   ${canManageChiefs()?jobEditor(job):''}
  </article>`;
 }).join(''):'<div class="empty-state">Задания не найдены. Попробуйте другой запрос или категорию.</div>';
 $('jobsCount').textContent='Заданий: '+rows.length;
}

function jobEditor(job){
 const ranged=job.calc_type==='range';
 const units=({online:'Баллы за одного сотрудника в сети',premium:'Баллы за 50 000 $',per_unit:'Баллы за единицу'})[job.calc_type];
 const rate=Number(job.points_min)||({online:0.2,premium:4})[job.calc_type]||0;
 return `<details class="job-disclosure job-edit"><summary><img src="quest_cyber_assets/icon_settings.png" alt="">Редактировать задание<span aria-hidden="true"></span></summary>
  <form class="quest-catalog-form" data-job-editor="${h(job.id)}">
   <label>Название<input name="title" value="${h(job.title)}" required maxlength="160"></label>
   <div class="quest-points-fields">
    <label>${ranged?'Минимум баллов':units||'Баллы'}<input type="number" name="points_min" min="${units?0.01:0}" max="500" step="0.01" value="${h(rate)}" required></label>
    ${ranged?`<label>Максимум баллов<input type="number" name="points_max" min="0" max="500" step="0.01" value="${h(job.points_max)}" required></label>`:''}
   </div>
   <label>Условия<textarea name="requirements" rows="5" maxlength="1400">${h(job.requirements)}</textarea></label>
   <button class="btn-primary" type="submit">Сохранить задание</button>
  </form></details>`;
}
async function saveCatalog(event){
 const form=event.target;
 if(!form.matches('[data-job-editor],[data-focus-editor]'))return;
 event.preventDefault();
 if(!canManageChiefs()||event.submitter.disabled)return;
 const submit=event.submitter,data=Object.fromEntries(new FormData(form));
 submit.disabled=true;
 try{
  if(form.hasAttribute('data-focus-editor')){
   weeklyFocus=await PolicePublicData.saveQuestFocus(data.title,data.description,weeklyFocus.version);
   const focus=$('questWeeklyFocus');
   renderFocus(focus);

  }else{
   if('points_min' in data){
    data.points_min=Number(data.points_min);
    if('points_max' in data){
     data.points_max=Number(data.points_max);
     if(data.points_min>data.points_max)throw Error('Минимум баллов должен быть не больше максимума.');
    }else{
     const job=state.boot.jobs.find(row=>row.id===form.dataset.jobEditor);
     data.points_max=['online','premium'].includes(job.calc_type)?Math.max(Number(job.points_max),data.points_min):data.points_min;
    }
   }
   const {item}=await auth('/api/portal/quests/catalog/'+encodeURIComponent(form.dataset.jobEditor),'PUT',data);
   state.boot.jobs=state.boot.jobs.map(row=>row.id===item.id?item:row);
   renderJobs();
  }
  announce('Сохранено');
 }catch(error){announce(error.message,true);}
 finally{submit.disabled=false;}
}
function closeModal(force=false){if(state.busy&&force!==true)return;$('requestModal').hidden=true;document.body.classList.remove('modal-open');state.returnFocus?.focus();}
const currencyReward=x=>['senior_14','leader_14'].includes(x.id);
function updateEstimate(){
 const x=state.openItem;if(!x)return;const qty=Number($('quantity').value)||0;
 const option=rewardOptions(x).find(row=>row.quantity===Number($('rewardOption').value));
 const value=state.openKind==='reward'?(option?.cost??Number(x.cost)*(currencyReward(x)?qty/100000:1)):x.calc_type==='online'?qty*(Number(x.points_min)||.2):x.calc_type==='premium'?Math.floor(qty/50000)*(Number(x.points_min)||4):x.calc_type==='per_unit'?qty*Number(x.points_min):x.calc_type==='range'?Number($('requestedPoints').value):Number(x.points_min);
 $('pointsEstimate').textContent=(state.openKind==='reward'?'К списанию: ':'К начислению после одобрения: ')+fmt(value)+' баллов';
}
document.addEventListener('keydown',e=>{
 if($('requestModal').hidden||e.key!=='Tab')return;
 const nodes=[...$('questForm').querySelectorAll('button,input,textarea,select')].filter(n=>!n.disabled&&n.getClientRects().length);
 const first=nodes[0],last=nodes.at(-1);
 if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
});

function renderRequests(){const own=state.requests.filter(x=>x.requested_by===me().login);$('myRequests').textContent=own.length;$('requestList').innerHTML=own.length?own.map(x=>{const status=x.status==='approved'?'approved':x.status==='rejected'?'rejected':'pending';const label={approved:'ОДОБРЕНО',rejected:'ОТКЛОНЕНО',pending:'НА ПРОВЕРКЕ'}[status];return `<article class="request-row"><div class="request-info"><div class="request-top"><div class="quest-name">${h(x.item_title)}${currencyReward({id:x.item_id})?' · '+fmt(Number(x.quantity)===1?100000:x.quantity)+' $':''}</div><span class="status-pill ${status}">${label}</span></div><div class="request-meta">${x.kind==='reward'?'Обмен баллов':'Отчёт'} · ${niceDate(x.created_at)} · ${h(x.department)}</div>${x.note?`<div class="quest-desc">${h(x.note)}</div>`:''}${x.evidence_url?`<a class="details-link" href="${h(safeImg(x.evidence_url,'#'))}" target="_blank" rel="noopener noreferrer">Доказательства</a>`:''}${x.review_note?`<div class="quest-desc">Решение: ${h(x.review_note)}</div>`:''}</div><span class="points-chip ${x.kind==='reward'?'purple':''}">${x.kind==='reward'?'−':'+'}${fmt(x.points)}</span></article>`}).join(''):'<div class="empty-state">Заявок пока нет.</div>'}
async function loadRequests(force=false){if(state.requestsLoaded&&!force){renderRequests();return}const el=$('requestList');el.innerHTML='<div class="empty-state loading">Загружаем заявки</div>';try{const r=await PolicePublicData.protectedRead('quest-requests');state.requests=r.items||[];state.requestsLoaded=true;renderRequests()}catch(e){el.innerHTML='<div class="empty-state">Не удалось загрузить заявки</div>';announce(e.message,true)}}
function formOpen(k,id){if(!canApply())return;const x=k==='quest'?(state.boot.jobs||[]).find(t=>t.id===id):workspace.reward(id);if(!x)return;state.openKind=k;state.openItem=x;$('questForm').reset();$('modalError').textContent='';$('modalError').classList.remove('error');$('modalTitle').textContent=k==='quest'?'Отчёт: '+x.title:'Обмен: '+x.title;$('modalDesc').textContent=k==='quest'?(x.requirements||'')+'\nДоказательства по порядку, с /time.':'Цена: '+fmt(x.cost)+' баллов. '+(x.conditions||'');const options=k==='reward'?rewardOptions(x):[];
 const choice=$('rewardOption');
 choice.replaceChildren(...options.map(row=>new Option(row.label+' · '+fmt(row.cost)+' баллов',row.quantity)));
 choice.disabled=!options.length;
 $('rewardOptionField').hidden=!options.length;
 if(options.length)$('modalDesc').textContent=x.conditions||'';
 const cash=k==='reward'&&currencyReward(x);const qty=cash||k==='quest'&&['per_unit','online','premium'].includes(x.calc_type);$('qtyField').hidden=!qty;$('quantity').required=qty;$('qtyField').firstChild.textContent=x.calc_type==='online'?'Онлайн сотрудников':x.calc_type==='premium'?'Сумма премий ($)':'Количество';$('quantity').step=x.calc_type==='premium'?50000:1;$('quantity').min=x.calc_type==='premium'?50000:1;$('quantity').max=x.calc_type==='premium'?500000:x.calc_type==='per_unit'?20:1000000;$('quantity').value=x.calc_type==='premium'?50000:1;if(cash){
 $('qtyField').firstChild.textContent='Сумма в виртах';
 $('quantity').min=100000;$('quantity').step=100000;$('quantity').value=100000;
 $('quantity').max=1500000;
 $('modalDesc').textContent='Курс: '+fmt(x.cost)+' баллов за 100 000 виртов.';
 }const dynamic=k==='quest'&&x.calc_type==='range';$('pointsField').hidden=!dynamic;$('requestedPoints').required=dynamic;$('requestedPoints').min=x.points_min??0;$('requestedPoints').max=x.points_max??500;$('requestedPoints').value=x.points_min||0;$('evidenceField').hidden=k!=='quest';$('evidence').required=k==='quest';state.returnFocus=document.activeElement;$('requestModal').hidden=false;document.body.classList.add('modal-open');updateEstimate();$('modalCancel').focus();}
async function submitRequest(e){e.preventDefault();if(state.busy||!state.openItem)return;state.busy=true;const b=$('modalSubmit');b.disabled=true;b.classList.add('loading');$('modalError').textContent='';const request={kind:state.openKind,item_id:state.openItem.id,quantity:Number($('rewardOption').value||$('quantity').value)||1,points:Number($('requestedPoints').value)||0,evidence_url:$('evidence').value.trim(),note:$('reqNote').value.trim()};try{await auth('/api/portal/quests/requests','POST',request);closeModal(true);state.requestsLoaded=false;state.requests=[];setView('requests');announce('Заявка отправлена на проверку')}catch(e){$('modalError').classList.add('error');$('modalError').textContent=e.message}finally{state.busy=false;b.disabled=false;b.classList.remove('loading')}}
function bind(){
 $('jobSearch').addEventListener('input',renderJobs);
 $('jobSort').addEventListener('change',renderJobs);
 $('quantity').addEventListener('input',updateEstimate);
 $('rewardOption').addEventListener('change',updateEstimate);
 $('requestedPoints').addEventListener('input',updateEstimate);
 document.querySelectorAll('.side-nav [data-tab]').forEach(button=>button.addEventListener('click',()=>setView(button.dataset.tab)));
 document.querySelectorAll('[data-job-filter]').forEach(button=>button.addEventListener('click',()=>{
  state.jobFilter=button.dataset.jobFilter;
  document.querySelectorAll('[data-job-filter]').forEach(item=>{item.classList.toggle('selected',item===button);item.setAttribute('aria-pressed',String(item===button));});
  renderJobs();
 }));
 $('jobsCards').addEventListener('submit',saveCatalog);
 $('rulesContent').addEventListener('submit',saveCatalog);
 $('shopCards').addEventListener('click',event=>{const button=event.target.closest('[data-reward]');if(button)formOpen('reward',button.dataset.reward)});
 $('questForm').addEventListener('submit',submitRequest);
 $('modalCancel').onclick=closeModal;
 $('requestModal').onclick=event=>{if(event.target.id==='requestModal'&&!state.busy)closeModal()};
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!state.busy)closeModal()});
 $('refreshRequests').onclick=()=>loadRequests(true);
}
async function init(){
 bind();renderRules();renderJobs();void loadFocus();
 const urlTab=new URLSearchParams(location.search).get('tab');
 const requested=({history:'senior-exchange',roster:'seniors'})[urlTab]||urlTab;
 setView(canOpenView(requested)?requested:'shop');
 if(!token()){
  $('refreshRequests').disabled=true;
  $('requestList').innerHTML='<p class="empty-state"><a href="entrance.html#login">Войдите</a>, чтобы увидеть свои заявки.</p>';
  return;
 }
 try{
  state.boot=await PolicePublicData.protectedRead('quest-bootstrap');
  renderRules();
  $('balance').textContent=state.boot.member?fmt(state.boot.member.balance):'—';
  $('myDept').textContent=me().department||'Все PD';
  document.querySelectorAll('[data-chief-management]').forEach(button=>button.hidden=!canManageChiefs());
  renderJobs();
  document.querySelector('[data-tab="leader-exchange"]').hidden=!canViewLeaderExchange();
  if(requested!==state.view&&canOpenView(requested))setView(requested);
  else workspace.refreshView(state.view);
  await loadRequests();
 }catch(e){announce(e.message,true)}
}
init();
})();
