(() => {
  'use strict';
  const panel = document.createElement('section');
  panel.className = 'pd-online-panel';
  panel.setAttribute('aria-labelledby', 'pdOnlineLabel');
  const heading = document.createElement('h2');
  heading.id = 'pdOnlineLabel';
  heading.textContent = 'Сейчас на сайте';
  const count = document.createElement('span');
  count.className = 'pd-online-count';
  heading.append(count);
  const users = document.createElement('p');
  users.className = 'pd-online-users';
  users.textContent = 'Загрузка…';
  panel.append(heading, users);

  const footer = document.querySelector('footer.footer, footer.pass-footer, body > footer');
  if (footer) footer.before(panel);
  else {
    const main = document.querySelector('main');
    if (main) main.after(panel);
    else document.body.append(panel);
  }

  let pending = false;
  let refreshAgain = false;
  let lastView;
  let lastSuccess = 0;

  function render(items) {
    const snapshot = JSON.stringify(items);
    if (snapshot === lastView) return;
    lastView = snapshot;
    count.textContent = String(items.length);
    users.replaceChildren();
    if (!items.length) {
      users.textContent = 'Пока никого нет онлайн';
      return;
    }
    for (const [index, user] of items.entries()) {
      if (index) users.append(', ');
      const link = document.createElement('a');
      const role = window.PoliceRoleUI.meta(user);
      link.textContent = user.login;
      link.href = 'player.html?' + new URLSearchParams({login:user.login});
      link.style.setProperty('--pd-online-role', role.color);
      link.title = role.title;
      users.append(link);
    }
  }

  async function refresh() {
    if (document.hidden) return;
    if (pending) {
      refreshAgain = true;
      return;
    }
    const token = window.PoliceSession.get();
    pending = true;
    try {
      const data = await window.PolicePublicData.portalOnline(token);
      if (token !== window.PoliceSession.get()) return;
      lastSuccess = Date.now();
      render(data.items);
    } catch {
      if (Date.now() - lastSuccess >= 90_000) {
        lastView = undefined;
        count.textContent = '';
        users.textContent = 'Не удалось загрузить список';
      }
    } finally {
      pending = false;
      if (refreshAgain) {
        refreshAgain = false;
        void refresh();
      }
    }
  }

  setInterval(refresh, 30_000);
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('pageshow', event => { if (event.persisted) void refresh(); });
  window.addEventListener('online', refresh);
  window.addEventListener('pd-session-changed', refresh);
  window.addEventListener('storage', event => { if (event.key === 'pd_site_token') void refresh(); });
  void refresh();
})();
