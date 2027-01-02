(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const number = new Intl.NumberFormat('ru-RU');
  const details = get('playerDetails');
  const status = get('playerStatus');

  function element(tag,text,className) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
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
      PoliceProfileChips.render(get('pdProfileChips'),profile);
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
      details.hidden = false;
      status.hidden = true;
      if (profile.login) void window.PoliceBonusProfile?.loadPlayer(profile.login);
    } catch (error) {
      status.textContent = error.status === 404 ? 'Профиль не найден' : 'Не удалось загрузить профиль';
    }
  }
  void load();
})();
