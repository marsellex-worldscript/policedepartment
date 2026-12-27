(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const number = new Intl.NumberFormat('ru-RU');
  const date = new Intl.DateTimeFormat('ru-RU',{dateStyle:'long',timeZone:'Europe/Moscow'});
  const details = get('playerDetails');
  const status = get('playerStatus');

  function element(tag,text,className) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function addContact(label,url) {
    try {
      const address = new URL(url);
      if (address.protocol !== 'https:' || address.username || address.password) return;
      const anchor = element('a',label);
      anchor.href = address.href;
      anchor.rel = 'noopener noreferrer';
      anchor.target = '_blank';
      const contacts = get('playerContacts');
      contacts.append(anchor);
      contacts.hidden = false;
    } catch {
      // Invalid or missing contact.
    }
  }

  function renderActivity(profile,metrics) {
    const values = [
      ['КПЗ',metrics.jail,0xf023], ['Угонки',metrics.thefts,0xf1b9],
      ['Штрафы',metrics.fines,0xf543], ['Ликвидации',metrics.liquidations,0xf05b],
      ['Уровень БП',profile.bp_level,0xf3ed]
    ];
    for (const [label,value,symbol] of values) {
      if (value == null) continue;
      const row = element('div');
      const term = element('dt');
      const icon = element('span',String.fromCodePoint(symbol),'personal-icon');
      icon.setAttribute('aria-hidden','true');
      term.append(icon,element('span',label,'personal-stat-label'));
      row.append(term,element('dd',number.format(value)));
      get('playerStats').append(row);
    }
  }

  async function load() {
    const params = new URLSearchParams(location.search);
    try {
      const {profile,metrics,punishments} = await PolicePublicData.publicProfile(params.get('login'),params.get('nick'));
      const nickname = (profile.nickname || profile.login || '').replaceAll('_',' ');
      document.title = nickname + ' · Police Department';
      get('personalNickname').textContent = nickname;
      get('personalLogin').textContent = profile.login ? '@' + profile.login : '';
      get('pdProfilePresence').dataset.presenceLogin=profile.login || '';
      get('personalDepartment').textContent = profile.department || '';
      get('personalDeptChip').hidden = !profile.department;
      const joined = Date.parse(profile.created_at);
      get('personalJoined').textContent = Number.isFinite(joined) ? date.format(joined) : '—';
      PoliceRoleUI.renderBadges(get('playerBadges'),profile);
      const avatar = get('playerAvatar');
      if (profile.avatar_url) {
        avatar.addEventListener('error',() => { avatar.src = 'png_police_site/profile.png'; },{once:true});
        avatar.src = profile.avatar_url;
      }

      renderActivity(profile,metrics);
      const entries = punishments.map(item => [item.department,item.punishment_type,item.article].filter(Boolean).join(' · '));
      get('playerPunishments').replaceChildren(...(entries.length ? entries : ['Активных наказаний нет'])
        .map(text => element('li',text)));
      addContact('VK',profile.vk_url);
      addContact('Форум',profile.forum_url);
      details.hidden = false;
      status.hidden = true;
    } catch (error) {
      status.textContent = error.status === 404 ? 'Профиль не найден' : 'Не удалось загрузить профиль';
    }
  }
  void load();
})();
