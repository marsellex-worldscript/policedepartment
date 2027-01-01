(() => {
  'use strict';
  const {cases,statuses,node,select,prize,read} = PoliceBonus;
  const config = document.getElementById('bonusCaseConfig');
  const entries = config.querySelector('.bonus-admin-cases');
  const configMessage = config.querySelector('[role=status]');
  const queue = document.getElementById('bonusQueue');
  const filter = select({...statuses,all:'Все призы'},'pending','Статус выдачи');
  const list = queue.querySelector('ul');
  const more = queue.querySelector('button');
  const message = queue.querySelector('[role=status]');
  queue.querySelector('.bonus-tools').prepend(filter);
  let saveRequest;
  let savedVersion;
  let cursor;
  let request = 0;

  function renderConfig(data) {
    savedVersion = data.version;
    entries.replaceChildren(...data.cases.map(item => {
      const label = node('label',cases[item.key]);
      const chance = node('input');
      Object.assign(chance,{name:item.key, type:'number', min:1, max:90, required:true, value:item.chance});
      chance.setAttribute('aria-label',cases[item.key]+' — шанс, %');
      label.append(chance);
      return label;
    }));
  }
  config.addEventListener('submit',async event => {
    event.preventDefault();
    const rows = [...entries.querySelectorAll('input')].map(input => ({key:input.name,chance:input.valueAsNumber}));
    event.submitter.disabled = true;
    try {
      const {result} = await saveRequest('/api/portal/admin/bonus/config','PUT',{cases:rows,version:savedVersion});
      savedVersion = result.version;
      configMessage.textContent = 'Шансы сохранены';
    } catch (error) {
      configMessage.textContent = error.message;
    } finally {
      event.submitter.disabled = false;
    }
  });

  async function loadQueue(append = false) {
    const id = ++request;
    if (!append) {
      cursor = null;
      list.replaceChildren();
    }
    more.hidden = true;
    message.textContent = 'Загрузка…';
    try {
      const {items} = await read('admin',filter.value === 'all' ? null : filter.value,cursor);
      if (id !== request) return;
      const page = items.slice(0,20);
      for (const item of page) {
        const row = prize(item,true);
        const tools = node('div',null,'bonus-tools');
        const status = select(statuses,item.status,'Статус приза №'+item.id);
        const save = node('button','Сохранить','pd-admin-btn pd-admin-primary');
        save.disabled = true;
        status.onchange = () => save.disabled = status.value === item.status;
        save.onclick = async () => {
          save.disabled = true;
          status.disabled = true;
          try {
            const selected = status.value;
            const {result} = await PolicePublicData.setBonusQueueStatus(item.id,item.version,selected);
            item.version = result;
            item.status = selected;
            if (filter.value !== 'all') loadQueue();
            else message.textContent = 'Статус обновлён';
          } catch (error) {
            message.textContent = error.message;
            save.disabled = false;
          } finally {
            status.disabled = false;
          }
        };
        tools.append(status,save);
        row.append(tools);
        list.append(row);
      }
      cursor = page.at(-1)?.id;
      more.hidden = items.length < 21;
      message.textContent = list.childElementCount ? '' : 'В этом списке пока нет призов';
    } catch (error) {
      if (id === request) message.textContent = error.message;
    }
  }
  more.onclick = () => loadQueue(true);
  filter.onchange = () => loadQueue();
  window.PoliceBonusAdmin = Object.freeze({
    async init(tab,req) {
      saveRequest = req;
      if (tab === 'reward-queue') return loadQueue();
      if (savedVersion) return;
      config.querySelector('button[type=submit]').disabled = true;
      try {
        renderConfig(await read('config'));
        config.querySelector('button[type=submit]').disabled = false;
      } catch (error) {
        configMessage.textContent = error.message;
      }
    }
  });
  window.addEventListener('pd-session-changed',() => {
    savedVersion = null;
    request++;
    entries.replaceChildren();
    list.replaceChildren();
  });
})();
