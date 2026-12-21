(() => {
  'use strict';
  const {node} = PoliceBonus;
  const panel = node('aside',null,'bonus-notices');
  const title = node('strong','Уведомления');
  const list = node('div',null,'site-notice-list');
  const actions = node('div',null,'bonus-tools');
  const dismiss = node('button','Прочитано','case-open');
  const close = node('button','Закрыть','case-open');
  const bell = document.getElementById('bellBtn');
  const fallback = 'employees_assets/blank-avatar.png';
  const date = new Intl.DateTimeFormat('ru-RU',{dateStyle:'short',timeStyle:'short'});
  let busy = false;
  let items = [];

  panel.hidden = true;
  panel.setAttribute('aria-label','Уведомления');
  list.setAttribute('aria-live','polite');
  dismiss.type = close.type = 'button';
  dismiss.hidden = true;
  actions.append(dismiss,close);
  panel.append(title,list,actions);
  document.body.append(panel);

  function setOpen(open) {
    panel.hidden = !open;
    bell?.setAttribute('aria-expanded',String(open));
  }
  close.onclick = () => setOpen(false);

  function notice(item) {
    const row = node('a',null,'site-notice');
    row.href = item.link;
    const avatar = node('img');
    avatar.alt = '';
    avatar.src = item.avatar_url || fallback;
    avatar.addEventListener('error',() => { avatar.src = fallback; },{once:true});
    const copy = node('div',null,'site-notice-copy');
    const label = node('strong',item.nickname.replaceAll('_',' '),'site-notice-author');
    const time = node('time',date.format(new Date(item.created_at)));
    time.dateTime = item.created_at;
    const identity = node('div',null,'site-notice-identity');
    identity.append(label);
    if (item.link.startsWith('gatherings.html?') && window.PoliceRoleUI) {
      const badges = node('span');
      PoliceRoleUI.renderBadges(badges,item);
      identity.append(badges);
    }
    copy.append(identity,node('span',item.message));
    if (item.link.startsWith('gatherings.html?event=')) copy.append(node('small','Нажми, чтобы перейти к сбору','site-notice-hint'));
    copy.append(time);
    row.append(avatar,copy);
    return row;
  }

  async function check(manual = false) {
    if (manual) setOpen(true);
    if (busy || (document.hidden && !manual)) return;
    const token = window.PoliceSession?.get();
    if (!token) {
      items = [];
      dismiss.hidden = true;
      bell?.removeAttribute('data-unread');
      list.replaceChildren(node('p','Войдите на сайт, чтобы увидеть уведомления.'));
      return;
    }
    busy = true;
    try {
      const data = await PolicePublicData.siteNotices(token);
      if (token !== window.PoliceSession.get()) return;
      items = data.items;
      if (items.some(item => item.id.startsWith('bonus:'))) window.PoliceBonusProfile?.load();
      bell?.toggleAttribute('data-unread',items.length > 0);
      dismiss.hidden = !items.length;
      list.replaceChildren(...(items.length ? items.map(notice) : [node('p','Новых уведомлений нет.')]));
    } catch {
      if (!items.length) list.replaceChildren(node('p','Не удалось загрузить уведомления.'));
    } finally {
      busy = false;
    }
  }

  dismiss.onclick = async () => {
    if (busy || !items.length) return;
    busy = dismiss.disabled = true;
    try {
      await PolicePublicData.seeSiteNotices(items.map(item => item.id));
      dismiss.textContent = 'Прочитано';
      setOpen(false);
    } catch {
      dismiss.textContent = 'Повторить';
    } finally {
      busy = dismiss.disabled = false;
      check();
    }
  };

  setInterval(check,30_000);
  for (const event of ['focus','pageshow','storage','pd-session-changed']) window.addEventListener(event,() => check());
  window.PoliceBonusNotices = Object.freeze({open:() => check(true)});
  check();
})();
