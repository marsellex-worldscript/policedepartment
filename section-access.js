(() => {
  'use strict';

  const bonusRoles = ['senior','leader','minister','admin','developer'];
  const policeRoles = [...bonusRoles,'officer','swat_commander','fbi_hrt_director'];
  const restrictedViews = new Set(['exams.html','chiefs.html','leadership.html','bonuses.html','gatherings.html','quests.html']);
  const passRoles = ['admin','developer'];
  const names = {
    'exams.html':'электронных экзаменов',
    'chiefs.html':'активности шефов',
    'leadership.html':'руководства полиции',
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
  let accountReady = false;
  let accountRevision = 0;

  function eligible(roles) {
    return [user?.role,...(user?.roles ?? []).map(item => item.role)].some(role => roles.includes(role));
  }

  function allowed(page) {
    if (!Object.hasOwn(names,page)) return true;
    if (page === 'leadership.html') return true;
    if (page === 'exams.html' || page === 'chiefs.html' || page === 'gatherings.html') return eligible(policeRoles);
    if (page === 'bonuses.html') return eligible(bonusRoles);
    if (page === 'battle-pass.html') return eligible(passRoles);
    return Boolean(user);
  }

  const denial = page => restrictedViews.has(page) ? 'У вас нет прав для просмотра' :
    'У тебя нет прав для перехода на эту страницу';

  async function loadAccount(refresh = false) {
    const token = window.PoliceSession.get();
    if (!refresh && token === session && (pending || !token)) return pending;
    const revision = ++accountRevision;
    session = token;
    user = null;
    accountReady = !token;
    pending = token ? window.PolicePublicData.session(token).then(({user:account}) => {
      if (revision === accountRevision) {
        user = account;
        accountReady = true;
      }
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
    const services = document.getElementById('services');
    const pass = document.querySelectorAll('[data-officer-pass]');
    const notification = document.getElementById('pdHomeAccessNotice');
    const noticeText = notification?.querySelector('span');
    const choice = document.getElementById('pdNewsChoice');
    const choiceLink = services?.querySelector('[aria-controls="pdNewsChoice"]');
    if (!main && !services && !pass.length) return;

    let noticeTimer;
    let clearNoticeTimer;
    let previouslyDenied = false;
    function toast(message) {
      if (!noticeText) return;
      if (choice?.open) choice.close();
      noticeText.textContent = message;
      notification.classList.add('is-visible');
      clearTimeout(noticeTimer);
      clearTimeout(clearNoticeTimer);
      noticeTimer = setTimeout(() => {
        notification.classList.remove('is-visible');
        clearNoticeTimer = setTimeout(() => { noticeText.textContent = ''; },340);
      },3000);
    }

    function render(error) {
      for (const link of pass) link.hidden = Boolean(error) || !allowed('battle-pass.html');
      if (!main) return;
      const access = !error && allowed(page);
      if (access && previouslyDenied && page !== 'gatherings.html') {
        location.reload();
        return;
      }
      previouslyDenied = !access;
      const wasGranted=main.hasAttribute('data-access-granted');
      main.toggleAttribute('data-access-granted',access);
      if (access && !wasGranted) main.dispatchEvent(new Event('pd-section-access-granted'));
      const nav = document.querySelector('[data-restricted-nav]');
      if (nav) nav.hidden = !access;
      if (denied) {
        denied.hidden = access;
        if (!access) {
          const orders = page === 'chiefs.html' && location.hash === '#orders';
          denied.textContent = error?.message || (orders ? 'Поручения доступны лидерам и руководству.' : denial(page));
        }
      }
    }

    async function refresh() {
      try { await loadAccount(true); render(); }
      catch (error) { render(error); }
    }

    function handleNavigation(event) {
      const link = event.target.closest?.('a[href]');
      if (!link || link.origin !== location.origin) return;
      if (link === choiceLink && choice && event.type === 'click' &&
          !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        if (!choice.open) choice.showModal();
        return;
      }
      const to = link.pathname.split('/').pop();
      if (!Object.hasOwn(names,to)) return;
      const token = window.PoliceSession.get();
      if (accountReady && allowed(to) && session === token) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (session === token && accountReady) {
        toast(denial(to));
        return;
      }
      void (async () => {
        try {
          await loadAccount();
          if (!accountReady || session !== window.PoliceSession.get() || !allowed(to)) toast(denial(to));
          else if (event.type === 'auxclick' || event.ctrlKey || event.metaKey || event.shiftKey) {
            window.open(link.href,'_blank','noopener');
          } else location.assign(link.href);
        } catch (error) { toast(error.message); }
      })();
    }
    if (services) {
      window.addEventListener('click',handleNavigation,true);
      window.addEventListener('auxclick',event => {
        if (event.button === 1) handleNavigation(event);
      },true);
      choice?.addEventListener('click',event => {
        if (event.target === choice) choice.close();
      });
    }

    window.addEventListener('pd-session-changed',refresh);
    window.addEventListener('pd-roles-updated',refresh);
    window.addEventListener('pageshow',event => { if (event.persisted) void refresh(); });
    window.addEventListener('storage',event => { if (event.key === 'pd_site_token') void refresh(); });
    void refresh();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',mount,{once:true});
  else mount();
})();
