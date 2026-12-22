(() => {
  'use strict';
  const {node} = PoliceBonus;
  const bell = document.getElementById('bellBtn');
  if (!bell) return;
  const panel = node('aside',null,'bonus-notices');
  const list = node('div',null,'site-notice-list');
  const actions = node('div',null,'bonus-tools');
  const more = node('button','Ранние уведомления','case-open');
  const close = node('button','Закрыть','case-open');
  const fallback = 'employees_assets/blank-avatar.png';
  const date = new Intl.DateTimeFormat('ru-RU',{dateStyle:'short',timeStyle:'short'});
  const pageSize = 30;
  let generation=0;
  let cursor=null;
  let opening=false;

  panel.hidden = true;
  panel.setAttribute('aria-label','Уведомления');
  list.setAttribute('aria-live','polite');
  more.type = close.type = 'button';
  more.hidden = true;
  actions.append(more,close);
  panel.append(node('strong','Уведомления'),list,actions);
  document.body.append(panel);

  function setOpen(open) {
    panel.hidden = !open;
    bell.setAttribute('aria-expanded',String(open));
  }
  close.onclick = () => { ++generation; opening=false; setOpen(false); bell.focus(); void check(); };

  function notice(item) {
    const isComplaint=Array.isArray(item.complaints) && item.complaints.length;
    const row = node(isComplaint?'article':'a',null,'site-notice');
    row.toggleAttribute('data-unread',!item.seen);
    const copy = node('div',null,'site-notice-copy');
    const time = node('time',date.format(new Date(item.created_at)));
    time.dateTime = item.created_at;
    if (isComplaint) {
      const icon=node('span','⚠','site-notice-warning');
      icon.setAttribute('aria-hidden','true');
      copy.append(node('strong',item.message));
      for (const complaint of item.complaints) {
        const line=node('div','Жалоба от '+complaint.author+'. Ссылка: ');
        const url=new URL(complaint.url);
        if (url.origin==='https://forum.gta-samp.ru') {
          const link=node('a',complaint.title);
          link.href=url;
          link.target='_blank';
          link.rel='noopener noreferrer';
          line.append(link);
        }
        copy.append(line);
      }
      row.append(icon);
    } else {
      row.href = item.link;
      const avatar = node('img');
      avatar.alt = '';
      avatar.src = item.avatar_url || fallback;
      avatar.addEventListener('error',() => { avatar.src = fallback; },{once:true});
      const label = node('strong',item.nickname.replaceAll('_',' '),'site-notice-author');
      const identity = node('div',null,'site-notice-identity');
      identity.append(label);
      if (item.link.startsWith('gatherings.html?') && window.PoliceRoleUI) {
        const badges = node('span');
        PoliceRoleUI.renderBadges(badges,item);
        identity.append(badges);
      }
      copy.append(identity,node('span',item.message));
      if (item.link.startsWith('gatherings.html?event=')) copy.append(node('small','Нажми, чтобы перейти к сбору','site-notice-hint'));
      row.append(avatar);
    }
    copy.append(time);
    row.append(copy);
    return row;
  }

  function renderPage(items,append=false) {
    const visible=items.slice(0,pageSize);
    const rows=visible.map(notice);
    if (append) list.append(...rows);
    else list.replaceChildren(...(rows.length ? rows : [node('p','В истории пока нет уведомлений.')]));
    cursor=visible.at(-1);
    more.hidden=items.length<=pageSize;
  }

  async function open() {
    const token=PoliceSession.get();
    const id=++generation;
    setOpen(true);
    more.hidden=true;
    list.replaceChildren(node('p',token?'Загружаем уведомления…':'Войдите на сайт, чтобы увидеть уведомления.'));
    if (!token) return;
    opening=true;
    try {
      const data=await PolicePublicData.noticeHistory(token,null,true);
      if (id!==generation || token!==PoliceSession.get()) return;
      renderPage(data.items);
      bell.toggleAttribute('data-unread',data.unread);
      if (data.items.some(item=>!item.seen && item.id.startsWith('bonus:'))) window.PoliceBonusProfile?.load();
    } catch {
      if (id===generation) list.replaceChildren(node('p','Не удалось загрузить уведомления.'));
    } finally { if (id===generation) opening=false; }
  }

  more.onclick=async()=>{
    const token=PoliceSession.get();
    const id=generation;
    if (!token || !cursor) return;
    more.disabled=true;
    try {
      const data=await PolicePublicData.noticeHistory(token,cursor);
      if (id===generation && token===PoliceSession.get()) renderPage(data.items,true);
    } catch { if (id===generation) more.textContent='Повторить загрузку'; }
    finally { more.disabled=false; }
  };

  async function check() {
    const id=generation;
    const token=PoliceSession.get();
    if (!token) {bell.removeAttribute('data-unread');return;}
    if (opening || document.hidden) return;
    try {
      const data=await PolicePublicData.noticeHistory(token);
      if (id===generation && !opening && token===PoliceSession.get()) bell.toggleAttribute('data-unread',data.unread);
    } catch { /* Keep the previous badge when the connection is unavailable. */ }
  }

  setInterval(check,30_000);
  for (const event of ['focus','pageshow']) window.addEventListener(event,check);
  for (const event of ['storage','pd-session-changed']) window.addEventListener(event,change=>{
    if (event==='storage' && change.key!=='pd_site_token') return;
    if (!panel.hidden) {++generation;opening=false;cursor=null;list.replaceChildren();setOpen(false);}
    void check();
  });
  window.PoliceBonusNotices = Object.freeze({open});
  void check();
})();
