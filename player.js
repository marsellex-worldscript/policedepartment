(() => {
  'use strict';
  const $ = id => document.getElementById(id);

  function node(tag,text) {
    const item = document.createElement(tag);
    item.textContent = text;
    return item;
  }
  function link(label,url) {
    try {
      const address = new URL(url);
      if (address.protocol !== 'https:' || address.username || address.password) return;
      const anchor = node('a',label);
      anchor.href = address.href;
      anchor.rel = 'noopener noreferrer';
      anchor.target = '_blank';
      $('playerContacts').append(anchor);
    } catch {}
  }
  function list(id,items,empty) {
    $(id).replaceChildren(...(items.length ? items : [empty]).map(text => node('li',text)));
  }
  async function load() {
    const params = new URLSearchParams(location.search);
    try {
      const {profile,metrics,rewards,punishments} = await PolicePublicData.publicProfile(params.get('login'),params.get('nick'));
      const name = profile.nickname.replaceAll('_',' ');
      document.title = name;
      $('playerName').textContent = name;
      $('playerDepartment').textContent = profile.department || '';
      if (profile.created_at) $('playerDate').textContent = 'На сайте с ' + new Date(profile.created_at).toLocaleDateString('ru-RU');
      const avatar = $('playerAvatar');
      if (profile.avatar_url) {
        avatar.addEventListener('error',() => { avatar.src = 'employees_assets/blank-avatar.png'; },{once:true});
        avatar.src = profile.avatar_url;
      }
      for (const [label,value] of [['КПЗ',metrics.jail],['Угонки',metrics.thefts],['Ликвидации',metrics.liquidations],
        ['Штрафы',metrics.fines],['Уровень БП',profile.bp_level]]) {
        if (value == null) continue;
        const metric = node('div','');
        metric.append(node('dt',label),node('dd',Number(value).toLocaleString('ru-RU')));
        $('playerStats').append(metric);
      }
      link('VK',profile.vk_url);
      link('Форум',profile.forum_url);
      list('playerRewards',rewards.map(reward => reward.title),'Наград пока нет');
      list('playerPunishments',punishments.map(item => [item.department,item.punishment_type,item.article].filter(Boolean).join(' · ')),
        'Активных наказаний нет');
      $('playerDetails').hidden = false;
      $('playerStatus').hidden = true;
    } catch (error) {
      $('playerStatus').textContent = error.status === 404 ? 'Профиль не найден' : 'Не удалось загрузить профиль';
    }
  }
  load();
})();
