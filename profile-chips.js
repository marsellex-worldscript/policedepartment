(() => {
  'use strict';
  const dateFormat = new Intl.DateTimeFormat('ru-RU',{dateStyle:'long',timeZone:'Europe/Moscow'});
  const string = value => String(value ?? '').trim();
  function https(value) {
    try {
      const url = new URL(string(value));
      if (url.protocol === 'https:' && !url.username && !url.password) return url;
    } catch {
      // Missing or invalid link.
    }
    return null;
  }
  function render(container,profile,privateView = false) {
    const created = Date.parse(profile.created_at);
    const telegram = string(profile.telegram).replace(/^(?:https:\/\/(?:t\.me|telegram\.me)\/|@)/i,'').replace(/\/$/,'');
    const telegramUrl = /^[a-z][a-z0-9_]{2,31}$/i.test(telegram) ? 'https://t.me/' + telegram : '';
    const vk = https(profile.vk_url);
    const forum = https(profile.forum_url);
    const rows = [
      ['department','Департамент',profile.department],
      ...(privateView && string(profile.account_number) ? [['account','Номер аккаунта','#'+profile.account_number]] : []),
      ['date','Дата регистрации',Number.isFinite(created) ? dateFormat.format(created) : ''],
      ['vk','VK',vk && vk.host + vk.pathname,vk?.href],
      ...(privateView ? [['telegram','Telegram',telegramUrl && '@'+telegram,telegramUrl]] : []),
      ['forum','Форум',forum && forum.host + (forum.pathname==='/'?'':forum.pathname),forum?.href],
      ...(privateView ? [['discord','Discord',profile.discord],['bank','Банковский счёт',profile.bank_account]] : [])
    ];
    const items = [];
    for (const [icon,label,rawValue,href] of rows) {
      const value = rawValue === false ? '' : string(rawValue);
      if (!value) continue;
      const item = document.createElement(href ? 'a' : 'div');
      item.className = 'pd-profile-chip';
      item.title = value;
      if (href) {
        item.href = href;
        item.target = '_blank';
        item.rel = 'noopener noreferrer';
      }
      const image = document.createElement('img');
      image.src = 'profile_assets/chips/'+icon+'.webp';
      image.alt = '';
      image.width = image.height = 22;
      const copy = document.createElement('span');
      const caption = document.createElement('small');
      caption.textContent = label;
      const data = document.createElement('strong');
      data.textContent = value;
      copy.append(caption,data);
      item.append(image,copy);
      items.push(item);
    }
    container.replaceChildren(...items);
    container.hidden = !items.length;
  }
  window.PoliceProfileChips = Object.freeze({render});
})();
