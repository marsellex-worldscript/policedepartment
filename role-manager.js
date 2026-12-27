/* Police Department role management. Permissions are enforced by the site role service. */
(()=>{'use strict';
 const $=id=>document.getElementById(id), esc=x=>PoliceRoleUI.escape(x);
 let actor=null, selected=null, records=[], busy=false, loading=false;
 const box=$('pdAdminRoles');if(!box)return;
 function notify(text,bad=false){const el=$('pdRolesStatus');el.textContent=text||'';el.classList.toggle('error',!!bad);}
 const scopedRoles=['leader','senior'];
 const staffRoles=[...scopedRoles,'officer'];
 const specialUnitRoles=['swat_commander','fbi_hrt_director'];
 const globalRoles=['developer','admin','minister',...specialUnitRoles];
 const hasFullAccess=()=>['admin','developer'].includes(actor?.role);
 function allowedRoles(){
  if(actor?.role==='developer')return ['developer','admin','minister',...staffRoles,...specialUnitRoles];
  if(actor?.role==='admin')return [...staffRoles,...specialUnitRoles];
  return actor?.role==='minister'?staffRoles:[];
 }
 const label=role=>role==='leader'?'Лидер':PoliceRoleUI.meta({role}).title;
 const title=assignment=>PoliceRoleUI.meta(assignment).title+
  (assignment.role==='senior'&&assignment.department?' · '+assignment.department:'');
 const canEdit=()=>!!selected&&!!actor&&selected.login.toLowerCase()!==actor.login.toLowerCase()&&
  (hasFullAccess()||actor.role==='minister'&&!globalRoles.includes(selected.role));
 function row(person){
  return `<button class="pd-role-result" data-role-user="${esc(person.id)}" type="button"><img class="pd-role-person-img" alt="" src="${esc(person.avatar_url||'png_police_site/profile.png')}"><span><strong>${esc(person.nickname||person.login)}</strong><small>@${esc(person.login)}</small>${PoliceRoleUI.badges(person)}</span></button>`;
 }
 function list(){
  const q=normalize($('pdRoleSearch').value);
  const visible=records.filter(person=>normalize(person.login).includes(q)||normalize(person.nickname).includes(q));
  const host=$('pdRolesResults');host.innerHTML=visible.length?visible.map(row).join(''):'<div class="pd-roles-empty">Совпадений не найдено</div>';
  host.querySelectorAll('img.pd-role-person-img').forEach(i=>i.onerror=()=>{i.onerror=null;i.src='png_police_site/profile.png';});
  host.querySelectorAll('button[data-role-user]').forEach(b=>b.onclick=()=>{if(!busy)pick(b.dataset.roleUser);});
 }
 function normalize(value){return String(value??'').trim().toLowerCase().replace(/[\s_]+/g,' ');}
 function nextAssignment(){
  const role=$('pdAssignRole').value;
  return {role,department:scopedRoles.includes(role)?$('pdAssignDept').value:null};
 }
 const revocable=()=>canEdit()?PoliceRoleUI.assignments(selected).filter(entry=>
  hasFullAccess()||staffRoles.includes(entry.role)):[];
 function preview(){
  const entry=nextAssignment(), existing=PoliceRoleUI.assignments(selected).find(role=>role.role===entry.role);
  const scoped=scopedRoles.includes(entry.role);
  $('pdAssignDeptControl').classList.toggle('hidden',!scoped);
  $('pdAssignDept').disabled=!scoped||busy;
  $('pdAssignRole').disabled=busy;
  $('pdRolePreview').innerHTML=PoliceRoleUI.badge(entry);
  const adjusted=Boolean(scoped&&existing&&existing.department!==entry.department);
  $('pdRoleApply').textContent=adjusted?'Изменить департамент':'Выдать роль';
  $('pdRoleApply').disabled=!canEdit()||!entry.role||busy||Boolean(existing&&!adjusted);
  $('pdRolePermissionHint').textContent=!selected||canEdit()?'':selected.login.toLowerCase()===actor?.login.toLowerCase()
    ?'Нельзя менять собственные роли.':'Недостаточно прав для изменения ролей этого пользователя.';
  $('pdRevokeRole').disabled=busy;
  $('pdRoleRevoke').disabled=busy||!$('pdRevokeRole').value;
 }
 function pick(id){
  selected=records.find(person=>person.id===id)||null;if(!selected)return;
  $('pdRolesSelected').hidden=false;$('pdRolesEmptyHint').hidden=true;
  $('pdRoleSelectAvatar').src=selected.avatar_url||'png_police_site/profile.png';
  $('pdRoleSelectAvatar').onerror=()=>{$('pdRoleSelectAvatar').onerror=null;$('pdRoleSelectAvatar').src='png_police_site/profile.png';};
  $('pdRoleSelectNick').textContent=selected.nickname||selected.login;
  $('pdRoleSelectLogin').textContent='@'+selected.login;
  PoliceRoleUI.renderBadges($('pdRoleCurrent'),selected);
  const removable=revocable();
  $('pdRevokeControls').hidden=removable.length===0;
  $('pdRevokeRole').replaceChildren(new Option('Выберите роль',''),...removable.map(entry=>new Option(title(entry),entry.role)));
  if(removable.length===1)$('pdRevokeRole').value=removable[0].role;
  preview();notify('');
 }
 function config(){
  $('pdAssignRole').replaceChildren(...allowedRoles().map(role=>new Option(label(role),role)));
  $('pdAssignDept').value='LSPD';
  selected=null;records=[];$('pdRolesResults').innerHTML='';$('pdRolesSelected').hidden=true;preview();
 }
 async function changeRole(entry,revoke){
  busy=true;preview();notify(revoke?'Снимаем роль…':'Сохраняем роль…');
  try{
   await PolicePublicData.changeSiteRole(selected.login,entry,revoke);
   window.dispatchEvent(new Event('pd-roles-updated'));
   await searchAgain();
   notify(revoke?'Роль снята':'Роль сохранена');
  }catch(e){notify(e.message,true);}
  finally{busy=false;preview();}
 }
 function apply(){if(!$('pdRoleApply').disabled)changeRole(nextAssignment(),false);}
 function revoke(){
  const entry=revocable().find(role=>role.role===$('pdRevokeRole').value);
  if(busy||!entry)return;
  if(confirm(`Снять роль «${title(entry)}» у ${selected.nickname||selected.login}?`))changeRole(entry,true);
 }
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
 $('pdRevokeRole').onchange=preview;$('pdAssignRole').onchange=preview;$('pdAssignDept').onchange=preview;$('pdRoleApply').onclick=apply;$('pdRoleRevoke').onclick=revoke;
 window.PoliceRoleManager=Object.freeze({init});
})();
