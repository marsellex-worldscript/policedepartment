/* Police Department role management. Permissions are enforced by the site role service. */
(()=>{'use strict';
 const $=id=>document.getElementById(id);
 let actor=null, selected=null, busy=false, onChanged;
 const box=$('pdAdminRoles');if(!box)return;
 function notify(text,bad=false){const el=$('pdRolesStatus');el.textContent=text||'';el.classList.toggle('error',!!bad);}
 const scopedRoles=['leader','senior'];
 const staffRoles=[...scopedRoles,'officer'];
 const specialUnitRoles=['swat_commander','fbi_hrt_director'];
 const protectedRoles=['developer','admin','minister'];
 const ministerRoles=[...staffRoles,...specialUnitRoles];
 const hasFullAccess=()=>['admin','developer'].includes(actor?.role);
 const issuanceOrder=['officer','senior','leader',...specialUnitRoles,'minister','admin','developer'];
 function allowedRoles(){
  if(actor?.role==='developer')return issuanceOrder;
  if(actor?.role==='admin')return issuanceOrder.filter(role=>staffRoles.includes(role)||specialUnitRoles.includes(role));
  return actor?.role==='minister'?issuanceOrder.filter(role=>ministerRoles.includes(role)):[];
 }
 function resetGrant(){
  $('pdAssignRole').replaceChildren(...allowedRoles().map(role=>new Option(label(role),role)));
  $('pdAssignDept').value='LSPD';
  preview();
 }

 const label=role=>role==='leader'?'Лидер':PoliceRoleUI.meta({role}).title;
 const title=assignment=>PoliceRoleUI.meta(assignment).title+
  (assignment.role==='senior'&&assignment.department?' · '+assignment.department:'');
 const canEdit=()=>!!selected&&!!actor&&selected.login.toLowerCase()!==actor.login.toLowerCase()&&
  (hasFullAccess()||actor.role==='minister'&&!protectedRoles.includes(selected.role)&&
   !PoliceRoleUI.assignments(selected).some(entry=>protectedRoles.includes(entry.role)));
 function nextAssignment(){
  const role=$('pdAssignRole').value;
  return {role,department:scopedRoles.includes(role)?$('pdAssignDept').value:null};
 }
 const revocable=()=>canEdit()?PoliceRoleUI.assignments(selected).filter(entry=>
  hasFullAccess()||ministerRoles.includes(entry.role)):[];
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
 function refreshRevokeOptions(){
  const removable=revocable();
  $('pdRevokeControls').hidden=removable.length===0;
  $('pdRevokeRole').replaceChildren(new Option('Выберите роль',''),...removable.map(entry=>new Option(title(entry),entry.role)));
  if(removable.length===1)$('pdRevokeRole').value=removable[0].role;
 }
 function selectUser(viewer,person,callback){
  const same=selected?.login===person?.login&&actor?.login===viewer?.login&&actor?.role===viewer?.role;
  actor=viewer;
  selected=person;
  onChanged=callback;
  if(!same){
   resetGrant();
   notify('');
  }
  refreshRevokeOptions();
  preview();
 }
 async function changeRole(entry,revoke){
  if(busy||!canEdit())return;
  const target=selected.login;
  const token=PoliceSession.get();
  busy=true;
  preview();
  notify(revoke?'Снимаем роль…':'Сохраняем роль…');
  try{
   const result=await PolicePublicData.changeSiteRole(target,entry,revoke);
   if(token!==PoliceSession.get())return;
   onChanged?.(target,result.roles);
   window.dispatchEvent(new Event('pd-roles-updated'));
   if(selected?.login===target)notify(revoke?'Роль снята':'Роль сохранена');
  }catch(e){if(token===PoliceSession.get()&&selected?.login===target)notify(e.message,true);}
  finally{busy=false;preview();}
 }
 function apply(){if(!$('pdRoleApply').disabled)changeRole(nextAssignment(),false);}
 function revoke(){
  const entry=revocable().find(role=>role.role===$('pdRevokeRole').value);
  if(busy||!entry)return;
  if(confirm(`Снять роль «${title(entry)}» у ${selected.nickname||selected.login}?`))changeRole(entry,true);
 }
 window.addEventListener('pd-session-changed',()=>selectUser(null,null,null));
 $('pdRevokeRole').onchange=preview;$('pdAssignRole').onchange=preview;$('pdAssignDept').onchange=preview;$('pdRoleApply').onclick=apply;$('pdRoleRevoke').onclick=revoke;
 window.PoliceRoleManager=Object.freeze({selectUser,resetGrant});
})();
