/* Police Department: rolling site session. */
(() => {
  'use strict';
  if (window.PoliceSession) return;
  const KEY = 'pd_site_token';
  const EXP = 'pd_site_token_expires_at';
  const SESSION_WINDOW = 3 * 24 * 60 * 60 * 1000;
  let nextActivity = 0;
  function clear() {
    localStorage.removeItem(KEY);
    localStorage.removeItem(EXP);
    sessionStorage.removeItem(KEY);
    window.dispatchEvent(new Event('pd-session-changed'));
  }
  function get() {
    const value = localStorage.getItem(KEY);
    const expires = Number(localStorage.getItem(EXP) || 0);
    if (!value || !/^[0-9a-f]{64}$/i.test(value) || !Number.isFinite(expires) || expires <= Date.now()) {
      if (value || sessionStorage.getItem(KEY)) clear();
      return null;
    }
    if (sessionStorage.getItem(KEY) !== value) sessionStorage.setItem(KEY, value);
    return value;
  }
  function save(token, expiresAt) {
    if (typeof token !== 'string' || !/^[0-9a-f]{64}$/i.test(token)) throw new Error('Некорректная сессия');
    const expiry = Date.parse(expiresAt);
    localStorage.setItem(EXP, String(Number.isFinite(expiry) ? expiry : Date.now() + SESSION_WINDOW));
    nextActivity = 0;
    localStorage.setItem(KEY, token);
    sessionStorage.setItem(KEY, token);
    window.dispatchEvent(new Event('pd-session-changed'));
  }
  async function signIn(login,password) {
    const {session_token: token,expires_at: expiry} = await window.PolicePublicData.login(login,password);
    let profile;
    try {
      profile = await window.PolicePublicData.session(token);
    } catch (error) {
      if (error.status === 401) throw new Error('Сервер не подтвердил новую сессию. Попробуйте войти ещё раз.');
      throw new Error('Не удалось загрузить профиль. Попробуйте войти ещё раз.');
    }
    if (!profile?.user) throw new Error('Не удалось загрузить профиль. Попробуйте войти ещё раз.');
    save(token,expiry);
    return {token,user:profile.user};
  }
  async function recordActivity(event) {
    if (!event.isTrusted || document.hidden || Date.now() < nextActivity) return;
    const token = get();
    if (!token || !window.PolicePublicData) return;
    nextActivity = Date.now() + 60_000;
    try {
      const result = await window.PolicePublicData.touchSession(token);
      if (localStorage.getItem(KEY) !== token) return;
      const expiry = Date.parse(result.expires_at);
      const oldExpiry = Number(localStorage.getItem(EXP) || 0);
      if (Number.isFinite(expiry) && expiry > oldExpiry) localStorage.setItem(EXP, String(expiry));
    } catch (error) {
      if (error.status === 401 && localStorage.getItem(KEY) === token) clear();
    }
  }

  for (const event of ['pointerdown','keydown','wheel','touchmove']) {
    window.addEventListener(event, recordActivity, {passive:true});
  }
  window.PoliceSession = Object.freeze({ get, save, signIn, clear, expiresAt: () => Number(localStorage.getItem(EXP) || 0) });
  // Keep the browser profile in sync across tabs. Don't blindly log out on network errors.
  const primeRevision = localStorage.getItem('pd_prime_revision');
  window.addEventListener('storage',event => {
    if (event.key==='pd_prime_revision' && get()) location.reload();
  });
  window.addEventListener('pageshow',event => {
    if (get() && event.persisted && localStorage.getItem('pd_prime_revision')!==primeRevision) location.reload();
  });
})();
