(() => {
  'use strict';
  const byId = id => document.getElementById('pdRegistration' + id);
  const list = byId('List');
  const message = byId('Message');
  const status = byId('Status');
  const reload = byId('Reload');
  const pages = byId('Pages');
  const previous = byId('Prev');
  const next = byId('Next');
  const pageSize = 50;
  const date = new Intl.DateTimeFormat('ru-RU', {dateStyle:'short', timeStyle:'short', timeZone:'Europe/Moscow'});
  let offset = 0;
  let total = 0;
  let busy = false;
  let request;
  let onApproved;

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function render(rows) {
    list.replaceChildren(...rows.map(row => {
      const card = element('article', '', 'pd-admin-subcard');
      const details = element('p', `Логин ${row.login} · ${row.department} · Аккаунт № ${row.account_number}`, 'pd-hint');
      const contact = element('p', '', 'pd-hint');
      if (/^https:\/\/vk\.ru\/id[1-9][0-9]{0,19}$/.test(row.vk_url)) {
        const link = element('a', row.vk_url);
        link.href = row.vk_url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        contact.append(link);
      } else {
        contact.textContent = 'VK не указан';
      }
      card.append(element('h4', row.nickname), details, contact,
        element('p', 'Подана ' + date.format(new Date(row.created_at)), 'pd-hint'));
      if (row.status !== 'pending') {
        card.append(element('p', `Проверил: ${row.reviewer_nickname?row.reviewer_nickname+' (@'+row.reviewed_by+')':row.reviewed_by} · ${date.format(new Date(row.reviewed_at))}`, 'pd-hint'));
        return card;
      }
      const actions = element('div', '', 'bonus-tools');
      for (const [decision, label, style] of [
        ['approved', 'Одобрить', 'primary'], ['rejected', 'Отклонить', 'danger']
      ]) {
        const button = element('button', label, 'pd-admin-btn pd-admin-' + style);
        button.type = 'button';
        button.dataset.id = row.id;
        button.dataset.decision = decision;
        actions.append(button);
      }
      card.append(actions);
      return card;
    }));
    if (!rows.length) list.append(element('p', 'Заявок нет.', 'pd-empty'));
  }

  function updateControls() {
    status.disabled = reload.disabled = busy;
    previous.disabled = busy || offset === 0;
    next.disabled = busy || offset + pageSize >= total;
    pages.hidden = total <= pageSize;
    byId('Page').textContent = total ? `${offset + 1}–${Math.min(offset + pageSize,total)} из ${total}` : '';
    for (const button of list.querySelectorAll('button')) button.disabled = busy;
  }

  async function load() {
    let result = await window.PolicePublicData.registrations(status.value, offset);
    total = result.total;
    if (offset > 0 && offset >= total) {
      offset = Math.max(0, Math.ceil(total / pageSize) - 1) * pageSize;
      result = await window.PolicePublicData.registrations(status.value, offset);
      total = result.total;
    }
    render(result.items);
  }

  async function run(action) {
    if (busy) return;
    busy = true;
    updateControls();
    try { await action(); }
    catch (error) { message.textContent = error.message; }
    finally {
      busy = false;
      updateControls();
    }
  }

  function refresh() {
    return run(async () => {
      message.textContent = 'Загружаем заявки…';
      list.replaceChildren();
      await load();
      message.textContent = '';
    });
  }

  status.addEventListener('change', () => { offset = 0; refresh(); });
  reload.addEventListener('click', refresh);
  previous.addEventListener('click', () => { offset -= pageSize; refresh(); });
  next.addEventListener('click', () => { offset += pageSize; refresh(); });
  list.addEventListener('click', event => {
    const button = event.target.closest('button[data-decision]');
    if (!button || !request || busy) return;
    const {id, decision} = button.dataset;
    const rejected = decision === 'rejected';
    if (rejected && !window.confirm('Отклонить заявку на регистрацию?')) return;
    run(async () => {
      message.textContent = 'Сохраняем решение…';
      await request('/api/portal/admin/registrations/review', 'POST', {id, decision});
      if (!rejected) onApproved();
      list.replaceChildren();
      await load();
      message.textContent = rejected ? 'Заявка отклонена.' : 'Заявка одобрена. Аккаунт создан.';
    });
  });

  window.PoliceRegistrationAdmin = Object.freeze({init(client, approved) {
    request = client;
    onApproved = approved;
    refresh();
  }});
})();
