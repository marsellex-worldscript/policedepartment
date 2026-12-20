(() => {
  'use strict';
  const root = document.getElementById('pdAdminStaffComplaints');
  const list = root.querySelector('[data-complaints-list]');
  const status = root.querySelector('[data-complaints-status]');
  const refresh = root.querySelector('[data-complaints-refresh]');
  const dateFormat = new Intl.DateTimeFormat('ru-RU', {
    dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Moscow'
  });
  let request;
  let loadedAt = 0;

  function element(tag, value) {
    const node = document.createElement(tag);
    if (value != null) node.textContent = value;
    return node;
  }

  function time(value) {
    const node = element('time', dateFormat.format(new Date(value)));
    node.dateTime = value;
    return node;
  }

  function tone(item) {
    if (item.closed) return 'closed';
    const days = (Date.now() - Date.parse(item.submitted_at)) / 86_400_000;
    if (days < 1) return 'recent';
    if (days < 2) return 'warning';
    if (days > 4) return 'overdue';
    return 'open';
  }

  function renderDepartment(department) {
    const section = element('section');
    section.className = 'staff-complaints-department';
    section.append(element('h4', department.department));
    if (department.unavailable) {
      section.append(element('p', 'Форум не ответил по этому департаменту.'));
      return section;
    }
    if (department.stale) {
      const note = element('p', 'Форум временно недоступен. Данные на ');
      note.append(time(department.updated_at));
      section.append(note);
    }
    if (!department.items.length) {
      section.append(element('p', 'Жалоб пока нет.'));
      return section;
    }

    const table = element('table');
    table.setAttribute('aria-label', 'Жалобы ' + department.department);
    const header = table.createTHead().insertRow();
    for (const label of ['Дата подачи', 'Жалоба', 'Статус', 'На форуме']) {
      const cell = element('th', label);
      cell.scope = 'col';
      header.append(cell);
    }
    const body = table.createTBody();
    for (const item of department.items) {
      const row = body.insertRow();
      row.dataset.tone = tone(item);
      row.insertCell().append(time(item.submitted_at));

      const link = element('a', item.title);
      const url = new URL(item.url);
      if (url.origin === 'https://forum.gta-samp.ru') {
        link.href = url.href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }
      row.insertCell().append(link);

      const badge = element('span', item.closed ? 'Закрыта' : 'Открыта');
      badge.className = 'staff-complaints-badge';
      row.insertCell().append(badge);
      const forum = row.insertCell();
      if (item.closed) {
        forum.append(element('span', 'Кто закрыл: не указано'));
        if (item.last_reply_by) {
          forum.append(element('small', 'Последний ответ: ' + item.last_reply_by));
        }
      } else {
        forum.textContent = '—';
      }
    }
    section.append(table);
    return section;
  }

  async function load() {
    if (refresh.disabled || !request) return;
    refresh.disabled = true;
    root.setAttribute('aria-busy', 'true');
    status.textContent = 'Загружаем жалобы с форума…';
    try {
      const result = await request('/api/portal/admin/staff-complaints');
      list.replaceChildren(...result.departments.map(renderDepartment));
      loadedAt = Date.now();
      status.textContent = '';
    } catch (error) {
      status.textContent = error.message || 'Не удалось загрузить жалобы.';
      if (list.childElementCount) status.textContent += ' Показаны данные предыдущей загрузки.';
    } finally {
      refresh.disabled = false;
      root.removeAttribute('aria-busy');
    }
  }

  refresh.addEventListener('click', load);
  window.PoliceStaffComplaints = {
    init(apiRequest) {
      request = apiRequest;
      if (Date.now() - loadedAt >= 180_000) load();
    }
  };
})();
