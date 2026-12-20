(() => {
  'use strict';
  const cases = Object.freeze({
    simple:'Простой',bronze:'Бронзовый',silver:'Серебряный',gold:'Золотой',police:'Полицейский',
    mythic:'Мифический',epic:'Эпический',legendary:'Легендарный',money:'Денежный',loyal:'Лояльный'
  });
  const statuses = Object.freeze({pending:'Не выдано',issued:'Выдано',void:'Обнулено'});
  const source = reward => reward.source === 'battle_pass' ? 'Боевой пропуск' : reward.source === 'range' ? 'Тир' : reward.source === 'scratch' ? 'Скретч' : cases[reward.case_key] || 'Кейс';
  const node = (tag,text,className) => {
    const item = document.createElement(tag);
    if (text != null) item.textContent = text;
    if (className) item.className = className;
    return item;
  };
  const time = new Intl.DateTimeFormat('ru-RU',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Moscow'});
  function select(options,value,label) {
    const dropdown = node('select');
    dropdown.setAttribute('aria-label',label);
    for (const [id,name] of Object.entries(options)) dropdown.add(new Option(name,id));
    dropdown.value = value;
    return dropdown;
  }
  function prize(reward,withOwner = false) {
    const card = node('li',null,'bonus-reward');
    const details = node('div');
    const image = reward.prize.image_url;
    if (/^https:\/\//i.test(image || '')) {
      const thumbnail = node('img');
      thumbnail.src = image;
      thumbnail.alt = '';
      thumbnail.loading = 'lazy';
      thumbnail.referrerPolicy = 'no-referrer';
      thumbnail.addEventListener('error',() => thumbnail.remove());
      card.append(thumbnail);
    }
    details.append(node('small',`№${reward.id} · ${source(reward)} · ${time.format(new Date(reward.created_at))}`),
      node('strong',reward.prize.title));
    if (withOwner) details.append(node('span','@'+reward.login));
    if (reward.prize.amount != null) details.append(node('span',new Intl.NumberFormat('ru-RU').format(reward.prize.amount)+' вирт.'));
    if (reward.prize.description) details.append(node('p',reward.prize.description));
    card.append(details);
    return card;
  }
  window.PoliceBonus = Object.freeze({
    cases,statuses,node,select,prize,
    read:(view,status = null,before = null) => PolicePublicData.bonus(view,status,before),
    write:(action,data = {}) => PoliceProfile.send('bonus/'+action,'POST',data)
  });
})();
