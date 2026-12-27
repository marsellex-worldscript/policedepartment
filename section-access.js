(() => {
  'use strict';

  const bonusRoles = ['senior','leader','minister','admin','developer'];
  const passRoles = [...bonusRoles,'officer','swat_commander','fbi_hrt_director'];
  const names = {
    'exams.html':'электронных экзаменов',
    'chiefs.html':'активности шефов',
    'gatherings.html':'массовых сборов',
    'quests.html':'квестов',
    'frozen-points.html':'замороженных баллов',
    'suggestions.html':'предложений',
    'bonuses.html':'бонусов',
    'battle-pass.html':'боевого пропуска'
  };
  let user = null;
  let session = null;
  let pending = null;
  let accountRevision = 0;

  function eligible(roles) {
    return [user?.role,...(user?.roles ?? []).map(item => item.role)].some(role => roles.includes(role));
  }

  function allowed(page) {
    if (!Object.hasOwn(names,page)) return true;
    if (page === 'bonuses.html') return eligible(bonusRoles);
    if (page === 'battle-pass.html') return eligible(passRoles);
    return Boolean(user);
  }

  const denial = page => 'У вас нет прав для перехода в раздел ' + names[page] + '.';

  async function loadAccount(refresh = false) {
    const token = window.PoliceSession.get();
    if (!refresh && token === session && (pending || !token)) return pending;
    const revision = ++accountRevision;
    session = token;
    user = null;
    pending = token ? window.PolicePublicData.session(token).then(({user:account}) => {
      if (revision === accountRevision) user = account;
    }).catch(error => {
      if (revision !== accountRevision) return;
      if (error.status === 401) window.PoliceSession.clear();
      else throw error;
    }) : null;
    try { await pending; }
    catch (error) {
      if (revision === accountRevision) pending = null;
      throw error;
    }
  }

  function mount() {
    const page = location.pathname.split('/').pop();
    const main = document.querySelector('main[data-restricted]');
    const denied = document.querySelector('[data-access-message]');
    const bonus = document.querySelector('#services a[href="bonuses.html"]');
    const pass = document.querySelectorAll('[data-officer-pass]');
    const notification = document.getElementById('toast');
    if (!main && !bonus && !pass.length) return;

    let noticeTimer;
    let previouslyDenied = false;
    function toast(message) {
      if (!notification) return;
      notification.textContent = message;
      notification.classList.add('show');
      clearTimeout(noticeTimer);
      noticeTimer = setTimeout(() => notification.classList.remove('show'),3600);
    }

    function render(error) {
      if (bonus) bonus.hidden = Boolean(user) && !allowed('bonuses.html');
      for (const link of pass) link.hidden = !allowed('battle-pass.html');
      if (!main) return;
      const access = !error && allowed(page);
      if (access && previouslyDenied && page !== 'gatherings.html') {
        location.reload();
        return;
      }
      previouslyDenied = !access;
      main.toggleAttribute('data-access-granted',access);
      const nav = document.querySelector('[data-restricted-nav]');
      if (nav) nav.hidden = !access;
      denied.hidden = access;
      if (!access) denied.textContent = error?.message || denial(page);
    }

    async function refresh() {
      try { await loadAccount(true); render(); }
      catch (error) { render(error); }
    }

    if (bonus) document.addEventListener('click',event => {
      const link = event.target.closest('a[href]');
      if (!link || link.origin !== location.origin) return;
      const to = link.pathname.split('/').pop();
      if (!Object.hasOwn(names,to) || (allowed(to) && session === PoliceSession.get())) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      void (async () => {
        try {
          await loadAccount();
          if (allowed(to)) location.assign(link.href);
          else toast(denial(to));
        } catch (error) { toast(error.message); }
      })();
    },true);

    window.addEventListener('pd-session-changed',refresh);
    window.addEventListener('pd-roles-updated',refresh);
    window.addEventListener('pageshow',event => { if (event.persisted) void refresh(); });
    window.addEventListener('storage',event => { if (event.key === 'pd_site_token') void refresh(); });
    void refresh();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',mount,{once:true});
  else mount();
})();
