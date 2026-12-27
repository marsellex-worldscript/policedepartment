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
  let active;
  let tooltip;

  function closeTooltip(item) {
    if (!tooltip || (item && active !== item)) return;
    tooltip.hidden = true;
    active?.setAttribute('aria-expanded','false');
    active = null;
  }

  function moveTooltip(x,y) {
    const offset = 14;
    const margin = 8;
    const {width,height} = tooltip.getBoundingClientRect();
    const left = Math.max(margin,Math.min(x+offset,window.innerWidth-width-margin));
    const top = Math.max(margin,Math.min(
      y+offset+height > window.innerHeight-margin ? y-height-offset : y+offset,
      window.innerHeight-height-margin
    ));
    tooltip.style.left = left+'px';
    tooltip.style.top = top+'px';
  }

  function showTooltip(item,label,value,point) {
    if (!tooltip) {
      tooltip = document.createElement('div');
      tooltip.className = 'pd-profile-chip-tooltip';
      tooltip.setAttribute('aria-hidden','true');
      tooltip.append(document.createElement('small'),document.createElement('strong'));
      document.body.append(tooltip);
    }
    if (active && active !== item) closeTooltip(active);
    active = item;
    tooltip.firstElementChild.textContent = label;
    tooltip.lastElementChild.textContent = value;
    tooltip.hidden = false;
    item.setAttribute('aria-expanded','true');
    const anchor = item.getBoundingClientRect();
    moveTooltip(point?.clientX ?? anchor.right,point?.clientY ?? anchor.top);
  }

  function attachTooltip(item,label,value) {
    item.type = 'button';
    item.setAttribute('aria-expanded','false');
    item.addEventListener('pointerenter',event => {
      if (event.pointerType !== 'touch') showTooltip(item,label,value,event);
    });
    item.addEventListener('pointermove',event => {
      if (active === item && event.pointerType !== 'touch') moveTooltip(event.clientX,event.clientY);
    });
    item.addEventListener('pointerleave',event => {
      if (event.pointerType !== 'touch') closeTooltip(item);
    });
    item.addEventListener('focus',() => {
      if (item.matches(':focus-visible')) showTooltip(item,label,value);
    });
    item.addEventListener('blur',() => closeTooltip(item));
    item.addEventListener('click',event => {
      if (event.pointerType === 'mouse' || event.pointerType === 'pen') return;
      if (active === item) closeTooltip(item);
      else showTooltip(item,label,value);
    });
    item.addEventListener('keydown',event => {
      if (event.key === 'Escape') closeTooltip(item);
    });
  }
  document.addEventListener('pointerdown',event => {
    if (active && !active.contains(event.target)) closeTooltip(active);
  });
  window.addEventListener('resize',() => closeTooltip());
  window.addEventListener('scroll',() => closeTooltip(),true);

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
    closeTooltip();
    const items = [];
    rows.sort((a,b) => Number(Boolean(b[3])) - Number(Boolean(a[3])));
    for (const [icon,label,rawValue,href] of rows) {
      const value = rawValue === false ? '' : string(rawValue);
      if (!value) continue;
      const item = document.createElement(href ? 'a' : 'button');
      item.className = 'pd-profile-chip';
      item.setAttribute('aria-label',label+': '+value);
      if (href) {
        item.href = href;
        item.target = '_blank';
        item.rel = 'noopener noreferrer';
        item.title = label+': '+value;
      } else {
        attachTooltip(item,label,value);
      }
      const image = document.createElement('img');
      image.src = 'profile_assets/chips/'+icon+'.webp';
      image.alt = '';
      image.width = image.height = 22;
      item.append(image);
      items.push(item);
    }
    container.replaceChildren(...items);
    container.hidden = !items.length;
  }
  window.PoliceProfileChips = Object.freeze({render});
})();
