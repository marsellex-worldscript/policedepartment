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

  const labels = {
    "index": "Главная",
    "chiefs": "Активность шефов",
    "orders": "Поручения министра",
    "leadership": "Руководство полиции",
    "profile": "Профиль",
    "player": "Профили игроков",
    "news": "Новости",
    "handbook": "Справочник полиции",
    "employees": "Топ сотрудников",
    "quests": "Система квестов",
    "battle-pass": "Боевой пропуск",
    "bonuses": "Бонусы",
    "gatherings": "Массовые сборы",
    "thefts": "Угонки",
    "reestr": "Реестр наказаний",
    "exams": "Электронные экзамены",
    "binder-guide": "Гайд по биндеру",
    "frozen-points": "Замороженные баллы",
    "suggestions": "Предложения"
  };
  const profileStatus = document.getElementById('pdProfilePresence');
  const statusValue = profileStatus?.querySelector('[data-presence-value]');
  const sectionView = document.getElementById('pdProfileSection');
  const sectionValue = sectionView?.querySelector('[data-presence-section]');
  const watchedLogin = () => profileStatus?.dataset.presenceLogin || null;

  function currentSection() {
    const path = location.pathname.split('/').pop() || 'index.html';
    const page = path.replace(/\.html$/,'');
    const key = page === 'chiefs' && location.hash === '#orders' ? 'orders' : page;
    return Object.hasOwn(labels,key) ? key : null;
  }

  function renderProfile(state) {
    if (!statusValue || !sectionView || !sectionValue) return;
    let caption = 'Нет данных';
    if (state?.online) caption = 'Онлайн';
    else if (Number.isFinite(state?.seconds_ago)) {
      const seconds = state.seconds_ago;
      if (seconds < 60) caption = 'Только что';
      else if (seconds < 3600) caption = Math.floor(seconds / 60) + 'м назад';
      else if (seconds < 86400) caption = Math.floor(seconds / 3600) + 'ч назад';
      else caption = Math.floor(seconds / 86400) + 'д назад';
    }
    statusValue.textContent = caption;
    profileStatus.dataset.online = String(Boolean(state?.online));
    const section = state?.online && Object.hasOwn(labels,state.section) ? labels[state.section] : '';
    sectionView.hidden = !section;
    sectionValue.textContent = section;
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
    pending = true;
    const token = window.PoliceSession.get();
    const target = watchedLogin();
    try {
      const data = await window.PolicePublicData.portalActivity(token,currentSection(),target);
      if (token !== window.PoliceSession.get()) return;
      lastSuccess = Date.now();
      render(data.items);
      if (target && target === watchedLogin()) renderProfile(data.profile);
    } catch {
      if (Date.now() - lastSuccess >= 90_000) {
        lastView = undefined;
        count.textContent = '';
        users.textContent = 'Не удалось загрузить список';
        renderProfile(null);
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
  window.addEventListener('hashchange', refresh);
  if (profileStatus) new MutationObserver(() => {
    renderProfile(null);
    void refresh();
  }).observe(profileStatus,{attributes:true,attributeFilter:['data-presence-login']});
  window.addEventListener('pd-session-changed', refresh);
  window.addEventListener('storage', event => { if (event.key === 'pd_site_token') void refresh(); });
  void refresh();
})();
