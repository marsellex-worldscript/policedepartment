/* Shared role identity UI for Police Department. */
(()=>{'use strict';
 const IMG='png_police_site/profile.png';
 const CONFIG={developer:['Разработчик','developer.png','#68b9ff'],admin:['Администратор','administrator.png','#ff788c'],minister:['Министр','minister.png','#f9c66b'],leader_lspd:['Лидер LSPD','leader_lspd.png','#70b7ff'],leader_sfpd:['Лидер SFPD','leader_sfpd.png','#67e6c9'],leader_lvpd:['Лидер LVPD','leader_lvpd.png','#cd99ff'],senior:['Старший состав','senior_staff.png','#f4b968'],swat_commander:['Командир SWAT','swat_commander.webp','#d8b2ff'],fbi_hrt_director:['Директор FBI & HRT','fbi_hrt_director.webp','#a1deff'],officer:['Офицер','officer.webp','#a7d7ff'],user:['Пользователь','user.png','#adbed4']};
 function type(user){if(!user)return 'user';const role=user.role||'user',dep=String(user.role_department||user.department||'').toUpperCase();if(role==='leader')return 'leader_'+(dep==='SFPD'?'sfpd':dep==='LVPD'?'lvpd':'lspd');return Object.hasOwn(CONFIG,role)?role:'user';}
 function meta(user){
   const key=type(user),[title,file,color]=CONFIG[key];
   return {key,title,src:file?'role_badges/'+file:null,color};
 }
 function assignments(user){
   if(Array.isArray(user?.roles)&&user.roles.length)return user.roles;
   return user?.role&&user.role!=='user'?[{role:user.role,department:user.role_department||user.department}]:[];
 }
 function badge(role){
   const {key,title,src,color}=meta(role);
   return src?`<img class="pd-role-image" alt="${escape(title)}" title="${escape(title)}" src="${escape(src)}">`:
     `<span class="pd-role-chip" style="--pd-chip-color:${color}"><img src="leadership_police/insignia/${key}.png" alt="">${escape(title)}</span>`;
 }
 function badges(user){
   const roles=assignments(user);
   return `<span class="pd-role-badges">${(roles.length?roles:[null]).map(badge).join('')}</span>`;
 }
 function renderBadges(node,user){if(node)node.innerHTML=badges(user);}
 const style=document.createElement('style');style.textContent=`
 /* Transparent profile with an avatar, nickname and role badges. */
 .pd-role-shell{position:relative;min-width:0;max-width:100%;z-index:2}
 .pd-role-identity,
 .pd-profile.pd-role-identity{
   display:flex!important;align-items:center;gap:11px;min-width:0;
   max-width:100%;min-height:0!important;margin:0!important;padding:0!important;
   background:transparent!important;border:0!important;border-radius:0!important;
   box-shadow:none!important;backdrop-filter:none!important;color:#fff!important;
 }
 .pd-role-trigger,
 .pd-profile.pd-role-identity .pd-profile-toggle{
   display:inline-flex!important;align-items:center;justify-content:flex-start;gap:11px;
   min-width:0;max-width:100%;padding:3px 0!important;margin:0!important;
   background:transparent!important;border:0!important;border-radius:0!important;
   box-shadow:none!important;color:#fff!important;cursor:pointer;text-align:left;
 }
 .pd-role-trigger:focus-visible,.pd-profile-toggle:focus-visible{
   outline:2px solid #70c1ff;outline-offset:5px;border-radius:5px;
 }
 .pd-role-avatar,
 .pd-role-trigger>.pd-role-avatar,
 .pd-profile.pd-role-identity>img{
   width:46px!important;height:46px!important;flex:0 0 46px!important;
   object-fit:cover;border-radius:50%;border:1px solid #70a7d9;
   box-shadow:0 0 10px #458ed331;
 }
 .pd-profile.pd-role-identity>img{cursor:pointer}
 .pd-profile.pd-role-identity.hidden{display:none!important}
 .pd-role-text,.pd-profile.pd-role-identity .pd-profile-copy{
   display:flex!important;flex-direction:column;align-items:flex-start;justify-content:center;
   gap:4px;min-width:0;max-width:100%;
 }
 .pd-role-nick,.pd-profile.pd-role-identity .pd-profile-copy strong{
   display:block;max-width:190px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
   font:900 14px/1.18 Inter,'Segoe UI',Arial,sans-serif!important;
   letter-spacing:0;color:#fff!important;
 }
 .pd-role-label,.pd-role-caret,
 .pd-profile.pd-role-identity .pd-profile-copy small,
 .pd-profile.pd-role-identity #pdRole {display:none!important}
 .pd-role-image,.pd-profile.pd-role-identity .pd-role-image{
   display:block;width:auto;height:23px;max-width:165px;object-fit:contain;
   object-position:left center;margin:0;filter:drop-shadow(0 0 4px #0007);
 }
 .pd-role-badges{
   display:flex!important;flex-flow:row wrap!important;align-items:center;gap:4px!important;
   max-width:100%;min-width:0;
 }
 .pd-role-chip,.pd-profile.pd-role-identity .pd-role-chip{
   display:inline-flex!important;flex-direction:row!important;align-items:center;
   color:var(--pd-chip-color);border:1px solid currentColor;border-radius:5px;
   background:linear-gradient(145deg,color-mix(in srgb,var(--pd-chip-color) 32%,#0a1626),#0a1626);box-shadow:inset 0 1px #ffffff30,0 2px 5px #0009;
   padding:.19em .45em;white-space:nowrap;font:800 11px/1.3 Inter,'Segoe UI',sans-serif;
 }
 .pd-role-chip>img{width:1.35em!important;height:1.35em!important;object-fit:contain}
 .pd-role-menu,.pd-profile-menu{z-index:150!important}
 .pd-role-menu[hidden]{display:none!important}
 .pd-role-menu{
   position:absolute;right:0;top:calc(100% + 12px);min-width:170px;
   border:1px solid #446d91;border-radius:11px;background:#0a2137;
   padding:7px;display:grid;gap:3px;box-shadow:0 14px 34px #000c;
 }
 .pd-role-menu a,.pd-role-menu button{
   display:block;width:100%;padding:10px 12px;text-align:left;text-decoration:none;
   color:#d8efff;background:transparent;border:0;border-radius:7px;
   cursor:pointer;font:750 12px Inter,'Segoe UI',sans-serif;
 }
 .pd-role-menu a:hover,.pd-role-menu button:hover{background:#1a4264}
 .pd-role-login{
   display:inline-flex;padding:10px 15px;border:1px solid #4582b2;border-radius:11px;
   background:#10345b;color:#e7f7ff;font:800 12px Inter,'Segoe UI',sans-serif;text-decoration:none;
 }
 header .pd-header-user-slot{margin-left:auto;display:flex;justify-content:flex-end;align-items:center;min-width:0}
 header .pd-header-user-slot .pd-role-shell{max-width:100%}
 header .headright{margin-left:auto;display:flex;align-items:center;justify-content:flex-end;gap:10px;min-width:0}
 header .headright:has(.pd-header-user-slot){min-width:0}
 header .nav #topAccount{display:none!important}
 /* The unified profile takes the place of the older registry auth controls. */
 header .headright:has([data-police-user-slot])>#username,
 header .headright:has([data-police-user-slot])>#loginBtn,
 header .headright:has([data-police-user-slot])>#registerBtn,
 header .headright:has([data-police-user-slot])>a#manageBtn,
 header .headright:has([data-police-user-slot])>#logoutBtn{display:none!important}
 @media(max-width:800px){
   .pd-role-identity,.pd-profile.pd-role-identity{gap:7px}
   .pd-role-trigger,.pd-profile.pd-role-identity .pd-profile-toggle{gap:7px}
   .pd-role-avatar,.pd-role-trigger>.pd-role-avatar,.pd-profile.pd-role-identity>img{
     width:36px!important;height:36px!important;flex-basis:36px!important;
   }
   .pd-role-nick,.pd-profile.pd-role-identity .pd-profile-copy strong{font-size:12px!important;max-width:128px}
   .pd-role-image,.pd-profile.pd-role-identity .pd-role-image{height:19px;max-width:125px}
 }
 @media(max-width:490px){
   .pd-role-avatar,.pd-role-trigger>.pd-role-avatar,.pd-profile.pd-role-identity>img{
     width:30px!important;height:30px!important;flex-basis:30px!important;
   }
   .pd-role-nick,.pd-profile.pd-role-identity .pd-profile-copy strong{font-size:10px!important;max-width:84px}
   .pd-role-image,.pd-profile.pd-role-identity .pd-role-image{height:15px;max-width:76px}
   .pd-role-chip,.pd-profile.pd-role-identity .pd-role-chip{font-size:9px}
   header .pd-role-chip>img{display:none}
 }
 `;document.head.appendChild(style);
 function brokenAvatar(e){e.currentTarget.onerror=null;e.currentTarget.src=IMG}
 function decorateExisting(user){
   const root=document.getElementById('pdProfile');if(!root||!user)return;
   const m=meta(user);root.classList.add('pd-role-identity');
   const btn=document.getElementById('pdProfileToggle');
   const nick=document.getElementById('pdNick'),role=document.getElementById('pdRole');
   if(!btn||!nick||!role)return;
   let copy=btn.querySelector('.pd-profile-copy');
   if(!copy){copy=document.createElement('span');copy.className='pd-profile-copy';copy.append(nick,role);btn.prepend(copy);}
   // Keep the legacy role label for the existing profile controls.
   role.textContent=m.title;
   const legacyCaret=Array.from(btn.children).find(x=>x.tagName==='SPAN'&&x!==copy);
   if(legacyCaret)legacyCaret.remove();
   let badgesHost=document.getElementById('pdRoleBadge');
   if(!badgesHost){badgesHost=document.createElement('span');badgesHost.id='pdRoleBadge';copy.append(badgesHost);}
   renderBadges(badgesHost,user);
   renderProfileBadges(user);
   const avatar=document.getElementById('pdAvatar');
   if(avatar){
     avatar.onclick=()=>btn.click();
     avatar.tabIndex=0;avatar.setAttribute('role','button');
     avatar.setAttribute('aria-label','Открыть меню профиля');
     avatar.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();btn.click();}};
   }
 }
 function escape(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
 function buildSlot(node,user){
   if(!node)return;
   node.replaceChildren();
   if(!user){
     const link=document.createElement('a');link.className='pd-role-login';
     link.href='entrance.html#login';link.textContent='Войти';node.append(link);return;
   }
   const shell=document.createElement('div');shell.className='pd-role-shell';
   const canAdmin=user.base_role==='developer'||['developer','admin','minister'].includes(user.role);
   const adminHref=user.prime_role?'admin.html#users-roles':user.role==='minister'?'admin.html#roles':'admin.html';
   shell.innerHTML=`<div class="pd-role-identity"><button type="button" class="pd-role-trigger" aria-haspopup="true" aria-expanded="false" aria-label="Открыть меню профиля"><img class="pd-role-avatar" alt="Аватар" src="${escape(user.avatar_url||IMG)}"><span class="pd-role-text"><strong class="pd-role-nick">${escape(user.nickname||user.login)}</strong>${badges(user)}</span></button></div><div class="pd-role-menu" hidden><a href="profile.html">Профиль</a><a href="profile.html#settings">Настройки</a>${canAdmin?`<a href="${adminHref}">⚙ Админка</a>`:''}<button type="button" data-logout>Выйти</button></div>`;
   shell.querySelector('.pd-role-avatar').onerror=brokenAvatar;
   const trigger=shell.querySelector('.pd-role-trigger'),menu=shell.querySelector('.pd-role-menu');
   trigger.onclick=()=>{
     document.querySelectorAll('.pd-role-menu:not([hidden])').forEach(el=>{if(el!==menu)el.hidden=true;});
     menu.hidden=!menu.hidden;trigger.setAttribute('aria-expanded',String(!menu.hidden));
   };
   shell.querySelector('[data-logout]').onclick=async()=>{
     const token=window.PoliceSession?.get?.();
     try{if(token)await window.PolicePublicData.logout(token);}catch{}
     window.PoliceSession?.clear?.();location.assign('index.html');
   };
   node.append(shell);
 }
 // A single document-wide handler works for profiles on every page, including BFCache restores.
 document.addEventListener('click',e=>{
   document.querySelectorAll('.pd-role-shell').forEach(shell=>{
     if(shell.contains(e.target))return;
     const menu=shell.querySelector('.pd-role-menu'),btn=shell.querySelector('.pd-role-trigger');
     if(menu)menu.hidden=true;if(btn)btn.setAttribute('aria-expanded','false');
   });
 });
 document.addEventListener('keydown',e=>{
   if(e.key!=='Escape')return;
   document.querySelectorAll('.pd-role-menu:not([hidden])').forEach(menu=>{
     menu.hidden=true;
     menu.closest('.pd-role-shell')?.querySelector('.pd-role-trigger')?.setAttribute('aria-expanded','false');
   });
 });
 function renderProfileBadges(user){
   document.querySelectorAll('[data-police-role-badges]').forEach(node=>{
     if(user)renderBadges(node,user);
     else node.replaceChildren();
   });
 }
 function renderSession(nodes,user){
   nodes.forEach(node=>buildSlot(node,user));
   renderProfileBadges(user);
 }
 let lastToken=null, loadedToken=null, checkingToken=null, retries=0;
 function showPending(nodes,message,retry){
   for(const node of nodes){
     const label=document.createElement(retry?'button':'span');
     label.className='pd-role-login';label.textContent=message;
     if(retry){label.type='button';label.onclick=()=>{retries=0;void refresh();};}
     else label.setAttribute('role','status');
     node.replaceChildren(label);
   }
 }
 async function refresh(){
   const nodes=document.querySelectorAll('[data-police-user-slot]');
   if(!nodes.length)return;
   const token=window.PoliceSession?.get?.();
   if(lastToken!==token){lastToken=token;loadedToken=null;retries=0;}
   if(!token){renderSession(nodes,null);return;}
   if(checkingToken===token)return;
   checkingToken=token;
   if(loadedToken!==token)showPending(nodes,'Загружаем профиль…');
   try{
     const data=await window.PolicePublicData.session(token);
     if(lastToken===token && window.PoliceSession?.get()===token){
       loadedToken=token;retries=0;renderSession(nodes,data.user);
     }
   }catch(error){
     if(lastToken!==token || window.PoliceSession?.get()!==token)return;
     if(error.status===401){window.PoliceSession.clear();renderSession(nodes,null);}
     else if(loadedToken!==token){
       showPending(nodes,'Повторить загрузку профиля',true);
       if(++retries<=3)setTimeout(()=>{if(lastToken===token&&loadedToken!==token)void refresh();},2500*retries);
     }
   }finally{
     if(checkingToken===token)checkingToken=null;
   }
 }
 window.addEventListener('pd-profile-renamed',refresh);
 window.addEventListener('pd-session-changed',refresh);
 document.addEventListener('DOMContentLoaded',refresh);
 window.addEventListener('pageshow',()=>{const token=window.PoliceSession?.get?.();if(token!==lastToken||(token&&token!==loadedToken))void refresh();});
 window.addEventListener('online',()=>{if(lastToken!==loadedToken)void refresh();});
 window.addEventListener('storage',e=>{if(e.key==='pd_site_token'||e.key==='pd_site_token_expires_at')void refresh();});
 window.PoliceRoleUI=Object.freeze({meta,assignments,badge,badges,renderBadges,decorateExisting,buildSlot,refresh,escape});
})();
