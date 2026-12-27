/* Police Department: tactical range prize administration. All writes authenticated through Police API. */
(()=>{'use strict';
 const ROOT=document.getElementById('pdAdminRange');if(!ROOT)return;
 const API='https://police-api-bqyk.onrender.com';
 const FIELDS=['round_seconds','speed_multiplier','bonus_a','bonus_b','bonus_interval','max_extra_seconds'];
 const LIMITS={round_seconds:[10,120],speed_multiplier:[.5,5],bonus_a:[1,60],bonus_b:[1,60],bonus_interval:[3,40],max_extra_seconds:[0,180]};
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 let busy=false,loaded=false,settings={};
 async function api(path,method='GET',data){
   const token=window.PoliceSession?.get?.();if(!token)throw Error('Необходимо авторизоваться');
   const headers={Authorization:'Bearer '+token,Accept:'application/json'};
   if(data!==undefined)headers['Content-Type']='application/json';
   const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),method==='GET'?100000:18000);
   try{const res=await fetch(API+path,{method,headers,signal:ctrl.signal,cache:'no-store',body:data===undefined?undefined:JSON.stringify(data)});
      const body=await res.json().catch(()=>({}));if(!res.ok||body.ok===false)throw Error(body.error||'Ошибка ('+res.status+')');return body;
   }finally{clearTimeout(timer)}
 }
 const feedbackStyle=document.createElement('style');
 feedbackStyle.textContent=`
   #pdAdminRange .range-inline-status{font-size:13px;line-height:1.5;min-height:20px;margin:5px 0 0;font-weight:750;color:#72eac7}
   #pdAdminRange .range-inline-status.is-error{color:#ffadbf}
   #pd-range-toast{position:fixed;z-index:99999;right:20px;bottom:22px;max-width:min(460px,calc(100vw - 30px));padding:17px 20px;
     background:linear-gradient(135deg,#0d3041,#071b30);border:1px solid #65eac5;border-radius:15px;
     box-shadow:0 12px 35px #0009,0 0 22px #4ccfc520;color:#eafff6;font:750 13px/1.55 Inter,Segoe UI,sans-serif;
     opacity:0;transform:translateY(15px);pointer-events:none;transition:opacity .25s,transform .25s}
   #pd-range-toast.active{opacity:1;transform:translateY(0);pointer-events:auto}
   #pd-range-toast.is-error{border-color:#ff718b;background:linear-gradient(135deg,#492136,#23172c);color:#ffe3e9}
   #pd-range-toast button{float:right;margin-left:14px;border:0;background:transparent;color:inherit;font-size:19px;cursor:pointer}
   #pdAdminRange button:disabled{opacity:.65;cursor:wait}
 `;
 document.head.append(feedbackStyle);
 const toast=document.createElement('div');toast.id='pd-range-toast';toast.setAttribute('role','status');toast.setAttribute('aria-live','polite');toast.innerHTML='<button type="button" aria-label="Закрыть уведомление">×</button><span></span>';
 document.body.append(toast);
 toast.querySelector('button').onclick=()=>toast.classList.remove('active');
 let toastTimer=0;
 function msg(text,fail=false){const el=ROOT.querySelector('#rangeAdminStatus');if(!el)return;el.textContent=text;el.style.color=fail?'#ffa8bd':'#71e5bc'}
 function feedback(text,fail=false,form=null){
   const status=form?.querySelector('.range-inline-status');if(status){status.textContent=text;status.classList.toggle('is-error',fail)}
   msg(text,fail);
   toast.querySelector('span').textContent=text;toast.classList.toggle('is-error',fail);toast.classList.add('active');
   clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.classList.remove('active'),fail?8500:5500);
 }
 function describeError(err){
   if(err?.name==='AbortError')return 'Сервер слишком долго не отвечает. Проверь подключение и повтори попытку.';
   if(err instanceof TypeError&&/fetch|network/i.test(err.message))return 'Нет ответа от Police API. Проверь соединение с сервером.';
   return err?.message||'Неизвестная ошибка при сохранении приза.';
 }
 function settingsForm(){
  const labels={round_seconds:'Длительность раунда (сек)',speed_multiplier:'Скорость целей (множитель)',bonus_a:'Первый бонус времени (+сек)',bonus_b:'Второй бонус времени (+сек)',bonus_interval:'Появление временной цели (сек)',max_extra_seconds:'Максимум добавленных секунд'};
  return `<form id="rangeSettingsForm" class="pd-admin-card range-settings"><div class="pd-admin-card-head"><h3>Управление тиром</h3></div><div class="range-settings-grid">${FIELDS.map(f=>`<label>${labels[f]}<input name="${f}" required type="number" step="${f==='speed_multiplier'?'0.1':'1'}" min="${LIMITS[f][0]}" max="${LIMITS[f][1]}" value="${esc(settings[f])}"></label>`).join('')}</div><p class="pd-hint">Бонусы времени действуют в демо-режиме.</p><button class="pd-admin-btn pd-admin-primary" type="submit">Сохранить настройки</button><p class="range-inline-status" id="rangeAdminStatus" role="status"></p></form>`
 }
 function render(){
  ROOT.innerHTML=settingsForm();
  ROOT.querySelector('#rangeSettingsForm').addEventListener('submit',saveSettings);
 }
 async function load(force=false){if(busy||loaded&&!force)return;busy=true;try{
   const r=await window.PolicePublicData.admin('range');settings=r.settings||{round_seconds:30,speed_multiplier:2.1,bonus_a:5,bonus_b:10,bonus_interval:8,max_extra_seconds:45};render();loaded=true;msg('Настройки загружены');
  }catch(err){if(!loaded){ROOT.innerHTML='<div class="pd-admin-card"><div id="rangeAdminStatus"></div><button class="pd-admin-btn" id="rangeAdminRetry">Повторить</button></div>';ROOT.querySelector('#rangeAdminRetry').onclick=()=>load(true)}msg(err.message,true)}finally{busy=false}}
 async function saveSettings(e){e.preventDefault();const form=e.target,btn=form.querySelector('[type="submit"]');if(form.dataset.rangeSubmitting==='1')return;form.dataset.rangeSubmitting='1';btn.disabled=true;try{const data=Object.fromEntries(FIELDS.map(f=>[f,Number(e.target.elements[f].value)]));await api('/api/portal/admin/range/settings','PUT',data);settings=data;feedback('Настройки тира сохранены',false,form)}catch(err){feedback(describeError(err),true,form)}finally{delete form.dataset.rangeSubmitting;btn.disabled=false}}
 window.PoliceRangeAdmin={init:()=>load()};
})();
