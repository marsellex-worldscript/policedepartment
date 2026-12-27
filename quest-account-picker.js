(() => {
  'use strict';

  const fallback = 'employees_assets/blank-avatar.png';
  const lookups = new WeakMap();

  function identity(user) {
    const card = document.createElement('span');
    card.className = 'quest-account-identity';
    const photo = document.createElement('img');
    photo.alt = '';
    photo.width = photo.height = 38;
    photo.src = user.avatar_url?.startsWith('https://') ? user.avatar_url : fallback;
    const copy = document.createElement('span');
    const nick = document.createElement('strong');
    nick.textContent = user.nickname || user.login;
    const login = document.createElement('small');
    login.textContent = '@' + user.login;
    const badges = document.createElement('span');
    window.PoliceRoleUI?.renderBadges(badges,user);
    copy.append(nick,login,badges);
    card.append(photo,copy);
    return card;
  }

  function field() {
    return `<div class="quest-account-picker" data-quest-account>
      <label>Пользователь сайта<input type="search" data-quest-account-query placeholder="Логин или игровой ник" autocomplete="off" maxlength="64"></label>
      <input type="hidden" name="site_login">
      <p class="quest-account-note" data-quest-account-note role="status"></p>
      <div class="quest-account-results" data-quest-account-results></div>
    </div>`;
  }

  function row(user) {
    if (!user?.login) return '';
    return identity(user).outerHTML;
  }

  // This also covers images inserted later by the roster renderer.
  document.addEventListener('error',event => {
    const image = event.target;
    if (image instanceof HTMLImageElement && image.closest('.quest-account-identity') &&
        image.getAttribute('src')!==fallback) image.src=fallback;
  },true);

  document.addEventListener('input',event => {
    const input=event.target;
    if (!input.matches('[data-quest-account-query]')) return;
    const host=input.closest('[data-quest-account]');
    const selected=host.querySelector('[name=site_login]');
    const note=host.querySelector('[data-quest-account-note]');
    const results=host.querySelector('[data-quest-account-results]');
    const query=input.value.trim().replace(/^@/,'');
    clearTimeout(lookups.get(host)?.timer);
    const lookup={};
    lookups.set(host,lookup);
    selected.value='';
    results.replaceChildren();
    if (query.length<2) {
      note.textContent=query?'Введите ещё один символ':'';
      return;
    }
    note.textContent='Ищем…';
    lookup.timer=setTimeout(async()=>{
      try {
        const {items}=await PolicePublicData.questRosterAccount('search',{query});
        if (!host.isConnected||lookups.get(host)!==lookup) return;
        note.textContent=items.length?'Выберите аккаунт из списка':'Пользователи не найдены';
        results.replaceChildren(...items.map(user=>{
          const button=document.createElement('button');
          button.type='button';
          button.className='quest-account-option';
          button.append(identity(user));
          button.addEventListener('click',()=>{
            selected.value=user.login;
            input.value=user.nickname || user.login;
            note.textContent='Выбран аккаунт @'+user.login;
            results.replaceChildren(identity(user));
          });
          return button;
        }));
      } catch (error) {
        if (host.isConnected&&lookups.get(host)===lookup) note.textContent=error.message;
      }
    },240);
  });

  window.PoliceQuestAccount = Object.freeze({field,row});
})();
