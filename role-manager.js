/* Police Department role management. All permissions are enforced by Police API. */
(()=>{'use strict';
 const API='https://police-api-b2y4.onrender.com', $=id=>document.getElementById(id), esc=x=>PoliceRoleUI.escape(x);
 let actor=null, selected=null, records=[], busy=false, loading=false;
 const box=$('pdAdminRoles');if(!box)return;
 function notify(text,bad=false){const el=$('pdRolesStatus');el.textContent=text||'';el.classList.toggle('error',!!bad);}
 async function request(path, method='GET',body){const token=PoliceSession.get();if(!token)throw new Error('Необходимо войти в аккаунт');const headers={Authorization:'Bearer '+token,Accept:'application/json'};if(body!==undefined)headers['Content-Type']='application/json';const r=await fetch(API+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'});const d=await r.json().catch(()=>({}));if(!r.ok||d.ok===false)throw Object.assign(new Error(d.error||`Ошибка ${r.status}`),{status:r.status});return d;}
 const hasFullAccess=()=>['admin','developer'].includes(actor?.role);
 function allowedRoles(){return hasFullAccess()?['developer','admin','minister','leader','senior']:actor?.role==='minister'?['leader','senior']:[];}
 function label(role){return {developer:'Разработчик',admin:'Администратор',minister:'Министр',leader:'Лидер',senior:'Старший состав'}[role]||'Пользователь';}
 function row(p){const m=PoliceRoleUI.meta(p);return `<button class="pd-role-result" data-role-user="${esc(p.id)}" type="button"><img class="pd-role-person-img" alt="" src="${esc(p.avatar_url||'png_police_site/profile.png')}"><span><strong>${esc(p.nickname||p.login)}</strong><small>@${esc(p.login)} · ${esc(m.title)}</small><img src="${esc(m.src)}" alt="Плашка роли"></span></button>`;}
 function list(){
 const q=normalize($('pdRoleSearch').value);
 const visible=records.filter(person=>normalize(person.login).includes(q)||normalize(person.nickname).includes(q));
 const host=$('pdRolesResults');host.innerHTML=visible.length?visible.map(row).join(''):'<div class="pd-roles-empty">Совпадений не найдено</div>';host.querySelectorAll('img.pd-role-person-img').forEach(i=>i.onerror=()=>{i.onerror=null;i.src='png_police_site/profile.png';});host.querySelectorAll('button[data-role-user]').forEach(b=>b.onclick=()=>pick(b.dataset.roleUser));}
 function normalize(value){return String(value??'').trim().toLowerCase().replace(/[\s_]+/g,' ');}
 function canRevoke(){return selected?.role&&selected.login.toLowerCase()!==actor?.login?.toLowerCase()&&allowedRoles().includes(selected.role);}
 function preview(){const role=$('pdAssignRole').value,dep=$('pdAssignDept').value, m=PoliceRoleUI.meta({role,role_department:dep});$('pdRolePreviewName').textContent=role==='leader'?`Лидер ${dep}`:label(role);$('pdRolePreviewImage').src=m.src;$('pdAssignDept').disabled=['developer','admin','minister'].includes(role);
  const usable=!!selected&&selected.login.toLowerCase()!==actor?.login?.toLowerCase()&&(hasFullAccess()||!selected.role);
  $('pdRoleApply').disabled=!usable||busy;
  $('pdRoleRevoke').disabled=!canRevoke()||busy;
 }
 function pick(id){selected=records.find(p=>p.id===id)||null;if(!selected)return;const m=PoliceRoleUI.meta(selected),box=$('pdRolesSelected');box.hidden=false;$('pdRolesEmptyHint').hidden=true;
 $('pdRoleSelectAvatar').src=selected.avatar_url||'png_police_site/profile.png';$('pdRoleSelectAvatar').onerror=()=>{$('pdRoleSelectAvatar').onerror=null;$('pdRoleSelectAvatar').src='png_police_site/profile.png';};
 $('pdRoleSelectNick').textContent=selected.nickname||selected.login;$('pdRoleSelectLogin').textContent='Логин: '+selected.login;$('pdRoleSelectText').textContent='Текущая роль: '+m.title;
 $('pdRoleCurrentImage').src=m.src;preview();notify('');}
 function config(){const roles=allowedRoles();const select=$('pdAssignRole');select.replaceChildren(...roles.map(role=>{const o=document.createElement('option');o.value=role;o.textContent=label(role);return o;}));$('pdAssignDept').value='LSPD';selected=null;records=[];$('pdRolesResults').innerHTML='';$('pdRolesSelected').hidden=true;preview();}
 async function apply(){if(busy||!selected)return;const role=$('pdAssignRole').value,dep=['developer','admin','minister'].includes(role)?'ALL':$('pdAssignDept').value;
 if(selected.login.toLowerCase()===actor?.login?.toLowerCase())return notify('Свою роль менять нельзя',true);
 if(selected.role&&!confirm(`Изменить роль ${selected.nickname||selected.login} на «${role==='leader'?`Лидер ${dep}`:label(role)}»?`))return;
 busy=true;preview();notify('Сохраняем роль…');try{await request('/api/roles/assign','POST',{target_id:selected.id,role,department:dep});await searchAgain();notify('Роль назначена');}catch(e){notify(e.message,true);}finally{busy=false;preview();}}
 async function revoke(){if(busy||!canRevoke())return;if(!confirm(`Снять роль с ${selected.nickname||selected.login}?`))return;busy=true;preview();notify('Снимаем роль…');try{await request('/api/roles/revoke','POST',{target_id:selected.id});await searchAgain();notify('Роль снята');}catch(e){notify(e.message,true);}finally{busy=false;preview();}}
 async function searchAgain(){
  const session=PoliceSession.get();
  const next=[];
  const selectedLogin=selected?.login;
  let offset=0;
  let hasMore;
  do{
    const page=await PolicePublicData.roleDirectory(offset);
    if(session!==PoliceSession.get())return;
    next.push(...page.items);
    offset+=page.items.length;
    hasMore=page.has_more&&page.items.length>0;
  }while(hasMore);
  records=next;
  list();
  const same=records.find(p=>p.login===selectedLogin);
  if(same)pick(same.id);
  else{selected=null;$('pdRolesSelected').hidden=true;$('pdRolesEmptyHint').hidden=false;}
 }
 async function init(){
  if(loading||busy)return;
  loading=true;
  const session=PoliceSession.get();
  try{
    if(!session)throw new Error('Войди в аккаунт, чтобы управлять ролями.');
    const me=await PolicePublicData.admin('me');
    if(session!==PoliceSession.get())return;
    actor=me.user;
    if(!allowedRoles().length)throw new Error('Нет доступа к выдаче ролей');
    config();
    notify('Загружаем пользователей…');
    await searchAgain();
    if(session===PoliceSession.get())notify('');
  }catch(e){if(session===PoliceSession.get())notify(e.message,true);}
  finally{loading=false;}
 }
 $('pdRolesFind').onclick=list;
 $('pdRoleSearch').oninput=list;
 $('pdRoleSearch').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();list();}};
 window.addEventListener('pd-session-changed',()=>{actor=null;config();list();});
 $('pdAssignRole').onchange=preview;$('pdAssignDept').onchange=preview;$('pdRoleApply').onclick=apply;$('pdRoleRevoke').onclick=revoke;
 window.PoliceRoleManager=Object.freeze({init});
})();
