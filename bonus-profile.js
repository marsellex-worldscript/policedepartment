(() => {
  'use strict';
  const {read,node,select,cases} = PoliceBonus;
  const section = document.getElementById('personalBonusRewards');
  const count = section.querySelector('[data-case-count]');
  const list = section.querySelector('ul');
  const loadMore = section.querySelector('button');
  const message = section.querySelector('[role=status]');
  const filter = select({pending:'Не выдано',all:'Все призы',issued:'Выдано',void:'Обнулено'},'all','Статус призов');
  count.after(filter);
  const dateFormat = new Intl.DateTimeFormat('ru-RU',{dateStyle:'medium',timeZone:'Europe/Moscow'});
  const sources = {
    range:'Тир', scratch:'Скретч / рулетка', roulette:'Рулетка', battle_pass:'Боевой пропуск'
  };

  function rewardCard(reward) {
    const card = node('li',null,'personal-prize');
    const prize = reward.prize || {};
    const source = sources[reward.source] || (cases[reward.case_key] ? cases[reward.case_key] + ' кейс' : 'Кейс');
    card.dataset.source = ['range','scratch','roulette','battle_pass'].includes(reward.source) ? reward.source : 'case';
    const frame = node('span',null,'personal-prize-art');
    const fallback = node('span',String.fromCodePoint(0xf06b),'personal-icon');
    fallback.setAttribute('aria-hidden','true');
    frame.append(fallback);
    if (/^https:\/\//i.test(prize.image_url || '')) {
      const image = node('img');
      image.alt = '';
      image.loading = 'lazy';
      image.referrerPolicy = 'no-referrer';
      image.addEventListener('error',() => image.remove(),{once:true});
      image.src = prize.image_url;
      frame.append(image);
    }
    card.append(node('span',source,'personal-prize-source'),frame,node('strong',prize.title || 'Награда'));
    const earned = new Date(reward.created_at);
    if (Number.isFinite(earned.getTime())) {
      const date = node('time',dateFormat.format(earned));
      date.dateTime = earned.toISOString();
      card.append(date);
    }
    return card;
  }

  let cursor;
  let sequence = 0;

  async function load(append = false) {
    const current = ++sequence;
    const token = window.PoliceSession?.get();
    if (!append) {
      list.replaceChildren();
      cursor = null;
    }
    loadMore.hidden = true;
    if (!token) return;
    message.textContent = 'Загрузка…';
    try {
      const data = await read('mine',filter.value === 'all' ? null : filter.value,cursor);
      if (current !== sequence || token !== window.PoliceSession.get()) return;
      count.textContent = 'Открыто кейсов · '+data.case_count;
      const records = data.items.slice(0,20);
      list.append(...records.map(rewardCard));
      cursor = records.at(-1)?.id;
      loadMore.hidden = data.items.length < 21;
      message.textContent = list.childElementCount ? '' : 'Призов с таким статусом пока нет';
    } catch (error) {
      if (current === sequence) message.textContent = error.message;
    }
  }

  filter.addEventListener('change',() => load());
  loadMore.addEventListener('click',() => load(true));
  window.PoliceBonusProfile = Object.freeze({load});
})();
