(() => {
  'use strict';
  const api = 'https://police-api-bqyk.onrender.com/api/portal/profile/';
  const logged = new Map();

  async function send(action, method, data, keepalive = false) {
    const token = window.PoliceSession?.get();
    if (!token) throw Error('Войдите в профиль');
    const response = await fetch(api + action, {
      method, keepalive, cache:'no-store',
      headers:{'Content-Type':'application/json',Authorization:'Bearer ' + token},
      body:JSON.stringify(data)
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.ok) throw Error(result?.error || 'Не удалось сохранить данные');
    return result;
  }

  window.PoliceProfile = Object.freeze({
    send,
    visit(kind) {
      const token = window.PoliceSession?.get();
      if (!token || logged.get(kind) === token) return;
      logged.set(kind, token);
      send('visit','POST',{kind},true).catch(() => {
        if (logged.get(kind) === token) logged.delete(kind);
      });
    }
  });
})();
