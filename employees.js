/* The points tab retains its labelled demo. Other rankings use published data. */
(()=>{'use strict';
const categories=[
 {id:'thefts',label:'Угоны',unit:'реагирований на угоны',icon:'car_thefts'},
 {id:'kills',label:'Ликвидации',unit:'ликвидаций',icon:'shield'},
 {id:'jail',label:'КПЗ',unit:'посадок в КПЗ',icon:'arrests'},
 {id:'fines',label:'Штрафы',unit:'выписанных штрафов',icon:'fines'},
 {id:'points',label:'Баллы',unit:'баллов',icon:'star'},
 {id:'binder',label:'Актив в биндере',unit:'времени в биндере',icon:'statistics'}
];
const demoPoints=[['Alex_Morgan', 'LSPD', 381], ['Daniel_Carter', 'SFPD', 426], ['Max_Bennett', 'LVPD', 354], ['Ryan_Cooper', 'LSPD', 312], ['James_Walker', 'SFPD', 295], ['Leo_Hunter', 'LVPD', 278], ['Nick_Parker', 'LSPD', 241], ['Adam_Brooks', 'SFPD', 218], ['Mark_Reed', 'LVPD', 196], ['Jack_Miller', 'LSPD', 174], ['Chris_Hayes', 'SFPD', 153], ['Sam_Turner', 'LVPD', 132]];
const $=id=>document.getElementById(id);let selected=0,period='week',live=null,loading=false,loadError='',officer='all',historyPage=1;
const fmt=new Intl.NumberFormat('ru-RU');
const activity = new Map();
const periods = {day:'24 часа',week:'7 дней',month:'30 дней'};
const metricValue = (metric,value) => {
 if(metric!=='binder')return fmt.format(value);
 const mins=Math.floor(value/60);
 if(mins===0)return '< 1 мин';
 const hours=Math.floor(mins/60);
 return hours?hours+' ч '+mins%60+' мин':mins+' мин';
};
const money=value=>value===null||value===undefined?'Не указана':'$'+new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(value);
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=value=>new Date(value).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const fallback='employees_assets/blank-avatar.png';
const profileAvatars=new Map();
const profileKey=nickname=>String(nickname??'').trim().toLowerCase().replace(/[\s_]+/g,'_');
function avatar(p,css=''){
 const src=profileAvatars.get(profileKey(p.nickname))||fallback;
 return `<img class="${css}" src="${escape(src)}" data-fallback="${fallback}" alt="" decoding="async">`;
}
async function loadAvatars(){
 const ranked=[...Object.values(live?.periods||{}).flatMap(period=>period.items||[]),...Array.from(activity.values()).flatMap(entry=>entry.items||[])];
 const names=[...new Set([...demoPoints.map(([name])=>name),...ranked.map(p=>p.nickname)].filter(Boolean))];
 for(let offset=0;offset<names.length;offset+=200){
  const batch=names.slice(offset,offset+200);
  try{
   const avatars=await PolicePublicData.activityAvatars(batch);
   batch.forEach(name=>profileAvatars.delete(profileKey(name)));
   for(const avatar of avatars)profileAvatars.set(profileKey(avatar.nickname),avatar.avatar_url);
  }catch(error){console.warn('[Police] Activity avatars:',error.message);}
 }
}
function profileLink(p){
 const href=p.login?'player.html?login='+encodeURIComponent(p.login):'player.html?nick='+encodeURIComponent(p.nickname);
 return `<a href="${href}">${escape(p.nickname)}</a>`;
}
function identity(p){return `<span class="employee-identity">${avatar(p,'table-avatar')}<span><b>${profileLink(p)}</b>${p.login?`<small>@${escape(p.login)}</small>`:''}</span></span>`;}
document.addEventListener('error',e=>{const image=e.target;if(image instanceof HTMLImageElement&&image.dataset.fallback&&image.getAttribute('src')!==image.dataset.fallback)image.src=image.dataset.fallback;},true);
$('categories').innerHTML=categories.map((c,i)=>`<button type="button" data-category="${i}" aria-pressed="${i===0}"><img src="png_police_site/${c.icon}.png" alt=""><span>${c.label}</span></button>`).join('');
function render(){
 const c=categories[selected],isTheft=selected===0,dept=$('department').value;
 const isDemo=c.id==='points';
 const result=activity.get(c.id+':'+period);
 const demo=demoPoints.map(([nickname,department,count])=>({nickname,department,count})).sort((a,b)=>b.count-a.count);
 const ranked=isTheft?(live?.periods?.[period]?.items||[]):(isDemo?demo:result?.items||[]).filter(p=>dept==='all'||p.department===dept);
 $('metricHeading').textContent=isTheft?'Реаг.':c.label;
 $('detailHeading').hidden=isTheft;
 $('department').closest('label').hidden=isTheft;
 $('theftControls').hidden=isDemo;
 $('dataBadge').hidden=!isDemo;

 $('theftSummary').hidden=!isTheft;$('theftHistory').hidden=!isTheft;
 document.querySelectorAll('.theft-money-heading').forEach(el=>{el.hidden=!isTheft;});
 const stats=live?.periods?.[period];
 $('theftSummary').innerHTML=isTheft&&stats?`<div><span>Реагирования</span><strong>${fmt.format(stats.total??ranked.reduce((s,p)=>s+p.count,0))}</strong></div><div><span>Сумма</span><strong>${money(stats.total_reward)}</strong></div><div><span>Средняя награда</span><strong>${money(stats.reward_count?stats.total_reward/stats.reward_count:null)}</strong></div>`:'';
 if(isTheft)renderHistory();
 $('refreshThefts').disabled=isTheft?loading:!!result?.loading;
 $('theftStatus').hidden=isDemo;
 const outOfDate=live&&Date.now()-Date.parse(live.updated_at)>15*60*1000;
 $('theftStatus').textContent=!isTheft?(result?.loading?'Загружаем рейтинг…':result?.error|| (c.id==='binder'?'Время присутствия по сигналам биндера. История накапливается с момента запуска.':'')):loading?'Загружаем реагирования полиции…':loadError||(live?date(live.updated_at)+' МСК'+(outOfDate?' · Данные давно не обновлялись':'')+(live.profiles_available===false?' · Профили недоступны':'')+(ranked.length?'':' · За выбранный период реагирований нет.'):'');
 document.querySelectorAll('[data-category]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.category)===selected)));
 document.querySelectorAll('[data-period]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.period===period)));
 $('podium').innerHTML=ranked.slice(0,3).map((p,i)=>`<article class="winner place-${i+1}" aria-label="${i+1} место: ${escape(p.nickname)}"><div class="player-card" style="--scene:url('employees_assets/rank-${i+1}.webp')"><div class="rank-tag">${i===0?'★ ':''}${i+1} МЕСТО</div><div class="player-content"><div class="avatar">${avatar(p)}<span class="player-number">${i+1}</span></div><h3 class="player-name">${profileLink(p)}</h3><div class="player-login">${p.login?'@'+escape(p.login):''}</div><div class="player-value">${escape(metricValue(c.id,p.count))}</div><div class="player-unit">${c.unit}</div>${isTheft?`<div class="player-rewards"><span>Сумма<strong>${money(p.reward)}</strong></span><span>Средняя<strong>${money(p.average_reward)}</strong></span></div><button class="history-open" type="button" data-history-officer="${i}">История ↗</button>`:''}</div></div><div class="pedestal" aria-hidden="true"></div></article>`).join('');
 $('podium').closest('.podium-stage').hidden=ranked.length===0;
 $('rankingRows').innerHTML=ranked.slice(3).map((p,i)=>`<tr><td>${String(i+4).padStart(2,'0')}</td><td>${isTheft?`<button type="button" class="history-name" data-history-officer="${i+3}">${identity(p)}</button>`:identity(p)}</td>${isTheft?'':`<td>${escape(p.department||'—')}</td>`}<td>${escape(metricValue(c.id,p.count))}</td>${isTheft?`<td>${money(p.reward)}</td><td>${money(p.average_reward)}</td>`:''}</tr>`).join('')||`<tr><td colspan="${isTheft?5:4}" class="empty-row">${ranked.length?'Остальные участники появятся здесь':result?.loading?'Загружаем рейтинг…':'Нет данных за период'}</td></tr>`;
 $('resultCount').textContent=ranked.length+' сотрудников'+(isDemo?' · демо':' · '+periods[period]);
 $('podium').classList.remove('refreshing');void $('podium').offsetWidth;$('podium').classList.add('refreshing');
}
function renderHistory(){
 const items=live?.periods?.[period]?.items||[];
 if(officer!=='all'&&!items.some(p=>p.nickname===officer)){officer='all';historyPage=1;}
 $('historyOfficer').innerHTML='<option value="all">Все сотрудники</option>'+items.map(p=>`<option value="${escape(p.nickname)}">${escape(p.nickname)}</option>`).join('');$('historyOfficer').value=officer;
 const events=items.filter(p=>officer==='all'||p.nickname===officer).flatMap(p=>(p.events||[]).map(e=>({...e,nickname:p.nickname,login:p.login,avatar_url:p.avatar_url}))).sort((a,b)=>b.timestamp-a.timestamp||a.nickname.localeCompare(b.nickname));
 const pages=Math.max(1,Math.ceil(events.length/30));historyPage=Math.max(1,Math.min(pages,historyPage));
 $('theftEventRows').innerHTML=events.slice((historyPage-1)*30,historyPage*30).map(e=>`<tr><td>${date(e.timestamp*1000)}</td><td>${identity(e)}</td><td>${money(e.reward)}</td></tr>`).join('')||'<tr><td colspan="3">За выбранный период реагирований нет.</td></tr>';
 $('historySummaryCount').textContent=fmt.format(events.length);
 $('theftEventCount').textContent='Реагирований: '+fmt.format(events.length)+' · Награда: '+money(events.reduce((sum,e)=>sum+(e.reward??0),0));
 $('historyPage').textContent=historyPage+' / '+pages;$('historyPrev').disabled=historyPage===1;$('historyNext').disabled=historyPage===pages;
}
async function loadThefts(){
 if(loading)return;loading=true;loadError='';render();
 try{
  const data=await window.PolicePublicData.thefts();
  if(data?.ok!==true||!Number.isFinite(Date.parse(data.updated_at))||!['day','week','month'].every(p=>Array.isArray(data.periods?.[p]?.items)))throw Error('Рейтинг пока недоступен');
  live=data;
 }catch(error){loadError=(live?'Показаны ранее загруженные данные. ':'')+'Не удалось обновить рейтинг. Нажмите «Обновить».';console.warn('[Police] Theft leaderboard:',error.message)}
 finally{loading=false;render();await loadAvatars();render();}
}
async function loadRanking(force=false){
 const metric=categories[selected].id;
 if(metric==='thefts'){if(force||!live)await loadThefts();return;}
 if(metric==='points')return;
 const key=metric+':'+period;
 const entry=activity.get(key)||{};
 if(entry.loading||(!force&&entry.items))return;
 activity.set(key,entry);
 entry.loading=true;
 entry.error='';
 render();
 try{
  const {items}=await PolicePublicData.employeeActivity(metric,period);
  if(!Array.isArray(items))throw Error('Некорректный рейтинг');
  entry.items=items;
 }catch{
  entry.error='Не удалось обновить рейтинг. Нажмите «Обновить».';
 }finally{
  entry.loading=false;
  render();
  if(entry.items){await loadAvatars();render();}
 }
}
$('categories').addEventListener('click',e=>{const b=e.target.closest('[data-category]');if(b){selected=Number(b.dataset.category);render();void loadRanking();}});
$('department').addEventListener('change',render);
$('theftControls').addEventListener('click',e=>{const b=e.target.closest('[data-period]');if(b){period=b.dataset.period;historyPage=1;render();void loadRanking();}});
$('historyOfficer').addEventListener('change',()=>{officer=$('historyOfficer').value;historyPage=1;renderHistory();});
$('historyPrev').addEventListener('click',()=>{historyPage--;renderHistory();});$('historyNext').addEventListener('click',()=>{historyPage++;renderHistory();});
document.addEventListener('click',event=>{const button=event.target.closest('[data-history-officer]');if(!button)return;const item=live?.periods?.[period]?.items?.[Number(button.dataset.historyOfficer)];if(item){officer=item.nickname;historyPage=1;renderHistory();$('theftHistory').open=true;$('theftHistory').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});$('historyOfficer').focus({preventScroll:true});}});
$('refreshThefts').addEventListener('click',()=>loadRanking(true));render();void loadRanking();
})();
