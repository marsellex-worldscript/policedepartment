(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const search = byId('headerSearch');
  const overlay = byId('searchOverlay');
  const query = byId('globalSearch');
  const results = byId('searchResults');
  const login = byId('openLogin');
  const profile = byId('pdProfile');
  const menu = byId('pdProfileMenu');
  const toggle = byId('pdProfileToggle');
  const loginDialog = byId('pdLoginDialog');
  const greeting = byId('heroGreeting');
  const seasonTile = document.querySelector('#services [data-home-tile="news"]');
  const greetingName = byId('heroGreetingName');
  const choice = byId('gatheringOrPass');
  const canSeePass = () => ['admin','developer'].includes(user?.role) ||
    (Array.isArray(user?.roles) && user.roles.some(entry => ['admin','developer'].includes(entry.role)));
  choice?.querySelector('[data-close]').addEventListener('click',()=>choice.close());
  seasonTile?.addEventListener('click', event => {
    if (!choice || !canSeePass()) return;
    event.preventDefault();
    choice.showModal();
  });
  const moscowHour = new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',hour:'2-digit',hourCycle:'h23'});

  const pages = [
    ['Реестр наказаний','reestr.html'],
    ['Электронные экзамены','#services'],
    ['Угонки','thefts.html'],
    ['Справочник полиции','handbook.html'],
    ['Новости и обновления','news.html'],
    ['Руководство полиции','leadership.html'],
    ['Активность шефов','chiefs.html'],
    ['Топ сотрудников','employees.html'],
    ['Квесты для старшего состава [8-10]','#quests'],
    ['Бонусы','bonuses.html'],
    ['Массовые сборы','gatherings.html'],
    ['Боевой пропуск','battle-pass.html'],
    ['Личный кабинет','entrance.html']
  ];
  let toastTimer;
  let token = PoliceSession.get();
  let user;

  function notify(message) {
    const toast = byId('toast');
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'),3000);
  }
  window.PoliceDocks = Object.freeze({notify});

  function showResults() {
    const needle = query.value.trim().toLocaleLowerCase('ru');
    results.replaceChildren();
    for (const [title,href] of pages) {
      if (href === 'battle-pass.html' && !canSeePass()) continue;
      if (!title.toLocaleLowerCase('ru').includes(needle)) continue;
      const link = document.createElement('a');
      link.href = href.startsWith('#') && !greeting ? 'index.html' + href : href;
      if (href.startsWith('https://forum.gta-samp.ru/')) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }
      const arrow = document.createElement('span');
      arrow.textContent = '↗';
      link.append(title,arrow);
      results.append(link);
    }
    if (!results.childElementCount) {
      const empty = document.createElement('p');
      empty.textContent = 'Ничего не найдено';
      results.append(empty);
    }
  }

  function showSearch() {
    overlay.classList.add('open');
    query.value = '';
    showResults();
    query.focus();
  }

  function hideSearch() {
    if (!overlay.classList.contains('open')) return;
    overlay.classList.remove('open');
    search.focus();
  }

  search.addEventListener('click',showSearch);
  query.addEventListener('input',showResults);
  byId('closeSearch').addEventListener('click',hideSearch);
  results.addEventListener('click',event => {if (event.target.closest('a')) hideSearch();});
  overlay.addEventListener('click',event => {if (event.target === overlay) hideSearch();});
  byId('bellBtn').addEventListener('click',() => {
    if (window.PoliceBonusNotices) window.PoliceBonusNotices.open();
    else notify('Новых уведомлений нет');
  });

  function setMenu(open) {
    menu.classList.toggle('hidden',!open);
    toggle.setAttribute('aria-expanded',String(open));
  }

  document.addEventListener('keydown',event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !loginDialog.open) {
      event.preventDefault();
      showSearch();
    }
    if (event.key === 'Escape') {
      hideSearch();
      setMenu(false);
    }
  });
  toggle.addEventListener('click',() => setMenu(menu.classList.contains('hidden')));
  document.addEventListener('click',event => {if (!profile.contains(event.target)) setMenu(false);});

  function renderGreeting() {
    if (!greeting) return;
    const hour = Number(moscowHour.format(new Date()));
    greeting.textContent = hour < 5 || hour >= 23 ? 'Доброй ночи' :
      hour < 12 ? 'Доброе утро' : hour < 18 ? 'Добрый день' : 'Добрый вечер';
    greetingName.textContent = user?.login ? ', ' + user.login : '';
  }

  function render() {
    renderGreeting();
    if (seasonTile) {
      const canChooseSection = canSeePass();
      seasonTile.href = canChooseSection ? 'battle-pass.html' : 'gatherings.html';
      seasonTile.style.setProperty('--accent', canChooseSection ? '#f1bd67' : '#56e2bc');
      seasonTile.querySelector('.feature-bg').src = canChooseSection ? 'battle-pass-assets/season-hero.webp' : 'png_police_site/mass-gatherings.webp';
      seasonTile.querySelector('.feature-ico img').src = canChooseSection ? 'battle-pass-assets/icons/trophy.webp' : 'png_police_site/staff.png';
      seasonTile.querySelector('.feature-title strong').textContent = canChooseSection ? 'Battle Pass PD' : 'Массовые сборы';
      if (canChooseSection) seasonTile.setAttribute('aria-haspopup','dialog');
      else seasonTile.removeAttribute('aria-haspopup');
      if (overlay.classList.contains('open')) showResults();
    }
    login.classList.toggle('hidden',Boolean(user));
    profile.classList.toggle('hidden',!user);
    byId('pdAdminOpen').classList.toggle('hidden',!['admin','developer','minister'].includes(user?.role));
    if (!user) {
      byId('pdAdminSection')?.classList.add('hidden');
      return;
    }
    byId('pdNick').textContent = user.nickname || user.login;
    const avatar = byId('pdAvatar');
    const fallback = 'png_police_site/profile.png';
    avatar.onerror = () => {
      avatar.onerror = null;
      avatar.src = fallback;
    };
    avatar.src = user.avatar_url || fallback;
    PoliceRoleUI.decorateExisting(user);
  }

  let restoreAttempts = 0;
  async function restore() {
    const session = token;
    if (!session) return render();
    try {
      const reply = await PolicePublicData.session(session);
      if (session !== token || session !== PoliceSession.get()) return;
      user = reply.user;
      window.PoliceProfile?.visit('site');
      restoreAttempts = 0;
    } catch (error) {
      if (session !== token || session !== PoliceSession.get()) return;
      if (error.status === 401) {
        PoliceSession.clear();
        token = null;
        user = null;
        restoreAttempts = 0;
      } else if (++restoreAttempts <= 3) {
        setTimeout(() => {if (token === session && !user) restore();},2500 * restoreAttempts);
      }
    }
    render();
  }

  login.addEventListener('click',() => {
    loginDialog.showModal();
    byId('pdLoginName').focus();
  });
  byId('pdLoginClose').addEventListener('click',() => loginDialog.close());
  loginDialog.addEventListener('click',event => {if (event.target === loginDialog) loginDialog.close();});
  byId('pdLoginForm').addEventListener('submit',async event => {
    event.preventDefault();
    const errorMessage = byId('pdLoginError');
    const submit = event.currentTarget.querySelector('button[type=submit]');
    const password = byId('pdLoginPassword');
    errorMessage.textContent = '';
    submit.disabled = true;
    try {
      ({token,user} = await PoliceSession.signIn(byId('pdLoginName').value,password.value));
      password.value = '';
      restoreAttempts = 0;
      window.PoliceProfile?.visit('site');
      render();
      loginDialog.close();
    } catch (error) {
      errorMessage.textContent = error.message;
    } finally {
      submit.disabled = false;
    }
  });

  byId('pdAdminOpen').addEventListener('click',() => {
    if (byId('pdAdminSection')) return;
    location.assign(user?.role === 'minister' ? 'admin.html#roles' : 'admin.html');
  });
  byId('pdLogout').addEventListener('click',async () => {
    try {await PolicePublicData.logout(token);} catch { /* Still clear the local session. */ }
    PoliceSession.clear();
    token = null;
    user = null;
    setMenu(false);
    render();
  });

  function syncSession() {
    const latest = PoliceSession.get();
    if (latest !== token) {
      token = latest;
      user = null;
      restoreAttempts = 0;
      render();
      restore();
    }
    renderGreeting();
  }

  window.addEventListener('pageshow',syncSession);
  window.addEventListener('storage',event => {
    if (['pd_site_token','pd_site_token_expires_at'].includes(event.key)) syncSession();
  });
  window.addEventListener('online',() => {
    if (!token || user) return;
    restoreAttempts = 0;
    restore();
  });
  if (greeting) setInterval(() => {if (!document.hidden) renderGreeting();},60000);
  renderGreeting();
  restore();
})();
