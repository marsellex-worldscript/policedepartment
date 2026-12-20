(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const grid = $('chiefOrderCards');
  const dialog = $('chiefOrderDialog');
  const fields = $('chiefOrderFields');
  const actions = $('chiefOrderActions');
  const role = $('orderRole');
  const statuses = {
    open: 'В работе', review: 'На проверке', returned: 'На доработке', accepted: 'Принято'
  };
  const orders = [
    {id: 1, dept: 'LSPD', title: 'Провести совместный патруль', period: 'Следующие 7 дней',
      description: 'Соберите экипажи департамента, проведите общий патруль и приложите кадры с построения и завершения.', state: 'open'},
    {id: 2, dept: 'SFPD', title: 'Организовать занятие для новичков', period: 'До конца недели',
      description: 'Проведите занятие по работе с рацией и приложите запись итогового разбора.', state: 'review',
      report: {proof: 'https://example.com/demo-report', note: 'Занятие проведено. Приложена тестовая ссылка на запись.'}},
    {id: 3, dept: 'LVPD', title: 'Обновить памятку департамента', period: 'Следующие 5 дней',
      description: 'Проверьте контакты старшего состава и приложите ссылку на обновлённую памятку.', state: 'returned',
      decision: 'Добавьте ссылку на обновлённый раздел с контактами.'},
    {id: 4, dept: 'LSPD', title: 'Провести разбор работы экипажей', period: 'Прошлая неделя',
      description: 'Обсудите результаты патрулей со старшим составом.', state: 'accepted',
      decision: 'Отчёт принят.'}
  ];
  let filter = 'current';
  let selected = null;
  let lastOrderId = null;

  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  }

  function showView() {
    const ordersOpen = location.hash === '#orders';
    $('activity').hidden = ordersOpen;
    $('chiefActivityControls').hidden = ordersOpen;
    $('orders').hidden = !ordersOpen;
    for (const link of document.querySelectorAll('.chief-view-nav a')) {
      if (link.hash === (ordersOpen ? '#orders' : '#activity')) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
  }

  function button(label, action, secondary = false) {
    const element = node('button', 'chief-order-button' + (secondary ? ' secondary' : ''), label);
    element.type = 'submit';
    element.value = action;
    return element;
  }

  function canReport(order) {
    return role.value === order.dept && ['open', 'returned'].includes(order.state);
  }

  function canReview(order) {
    return role.value === 'minister' && order.state === 'review';
  }

  function draw() {
    const isMinister = role.value === 'minister';
    const visible = orders.filter(order => (isMinister || order.dept === role.value)
      && (order.state === 'accepted') === (filter === 'archive'));
    const cards = visible.map(order => {
      const card = node('article', 'chief-order-card');
      card.dataset.dept = order.dept;
      const header = node('header');
      const status = node('span', 'chief-order-status', statuses[order.state]);
      status.dataset.state = order.state;
      header.append(node('span', 'chief-order-dept', order.dept), status);
      const footer = node('footer');
      const open = node('button', 'chief-order-button', canReport(order) ? 'Сдать отчёт' : canReview(order) ? 'Проверить' : 'Подробнее');
      open.type = 'button';
      open.dataset.orderId = order.id;
      open.addEventListener('click', () => openOrder(order));
      footer.append(node('span', 'chief-order-deadline', order.period), open);
      card.append(header, node('h4', '', order.title), node('p', '', order.description), footer);
      return card;
    });
    grid.replaceChildren(...(cards.length ? cards : [node('p', '', 'Поручений пока нет.')]));
  }

  function addField(label, tag, name) {
    const group = node('label', 'chief-order-field', label);
    const input = node(tag);
    input.name = name;
    group.append(input);
    fields.append(group);
    return input;
  }

  function openOrder(order) {
    selected = order;
    lastOrderId = order.id;
    $('chiefOrderTitle').textContent = order.title;
    fields.replaceChildren(node('p', '', 'Шеф ' + order.dept + ' · ' + order.period), node('p', '', order.description));
    actions.replaceChildren();
    if (order.decision) fields.append(node('p', '', 'Комментарий министра: ' + order.decision));
    if (order.report && !canReport(order)) {
      const proof = node('a', '', 'Доказательства');
      proof.href = order.report.proof;
      proof.target = '_blank';
      proof.rel = 'noopener noreferrer';
      fields.append(proof);
      if (order.report.note) fields.append(node('p', '', order.report.note));
    }
    if (canReport(order)) {
      const proof = addField('Ссылка на доказательства', 'input', 'proof');
      proof.type = 'url';
      proof.placeholder = 'https://…';
      proof.pattern = 'https://.+';
      proof.required = true;
      proof.maxLength = 850;
      proof.value = order.report?.proof || '';
      const note = addField('Комментарий к отчёту', 'textarea', 'note');
      note.maxLength = 700;
      note.value = order.report?.note || '';
      actions.append(button('Отправить отчёт', 'report'));
    } else if (canReview(order)) {
      const note = addField('Комментарий к решению', 'textarea', 'note');
      note.maxLength = 700;
      note.addEventListener('input', () => note.setCustomValidity(''));
      actions.append(button('Принять', 'accept'), button('Вернуть на доработку', 'return', true));
    }
    dialog.showModal();
  }

  $('chiefOrderForm').addEventListener('submit', event => {
    event.preventDefault();
    if (!selected || !event.submitter) return;
    const data = new FormData(event.currentTarget);
    const note = String(data.get('note') || '').trim();
    const action = event.submitter.value;
    if (action === 'report' && canReport(selected)) {
      const proof = new URL(data.get('proof'));
      const input = fields.querySelector('[name=proof]');
      if (proof.username || proof.password || proof.protocol !== 'https:') {
        input.setCustomValidity('Укажите HTTPS-ссылку без логина и пароля');
        input.addEventListener('input', () => input.setCustomValidity(''), {once:true});
        input.reportValidity();
        return;
      }
      selected.report = {proof: proof.href, note};
      selected.state = 'review';
      selected.decision = '';
    } else if (canReview(selected) && ['accept', 'return'].includes(action)) {
      if (action === 'return' && !note) {
        const input = fields.querySelector('[name=note]');
        input.setCustomValidity('Укажите, что нужно доработать');
        input.reportValidity();
        return;
      }
      selected.state = action === 'accept' ? 'accepted' : 'returned';
      selected.decision = note;
    } else return;
    $('chiefOrderFeedback').textContent = selected.title + ' · ' + statuses[selected.state];
    draw();
    dialog.close();
  });

  dialog.querySelector('.chief-order-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    const trigger = grid.querySelector('[data-order-id="' + lastOrderId + '"]');
    (trigger || role).focus();
    selected = null;
  });
  role.addEventListener('change', draw);
  for (const control of document.querySelectorAll('[data-order-filter]')) {
    control.addEventListener('click', () => {
      filter = control.dataset.orderFilter;
      for (const other of document.querySelectorAll('[data-order-filter]')) {
        other.setAttribute('aria-pressed', String(other === control));
      }
      draw();
    });
  }
  window.addEventListener('hashchange', showView);
  showView();
  draw();
})();
