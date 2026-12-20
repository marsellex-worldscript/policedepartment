(() => {
  'use strict';

  const ranking = document.getElementById('ranking');
  const tabs = document.getElementById('ratingTabs');
  const format = new Intl.NumberFormat('ru-RU', {maximumFractionDigits:2});
  let pending;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function metric(label, value, reward) {
    const item = element('div');
    const text = value == null ? '—' : (reward ? '$' : '') + format.format(value);
    item.append(element('dt', '', label), element('dd', '', text));
    return item;
  }

  function result(employee, podium) {
    const card = element(podium ? 'article' : 'li', podium ? 'home-rank-card place-' + employee.place : 'home-rank-row');
    const identity = element('header', 'home-rank-name');
    const name = element('h3');
    const profile = element('a', '', employee.nickname);
    profile.href = 'player.html?nick=' + encodeURIComponent(employee.nickname);
    name.append(profile);
    identity.append(element('span', 'home-rank-place', employee.place), name);
    const metrics = element('dl', 'home-rank-metrics');
    metrics.append(
      metric('Реаг.', employee.count, false),
      metric('Сегодня', employee.today_reward, true),
      metric('За всё время', employee.archive_reward, true)
    );
    card.append(identity, metrics);
    return card;
  }

  function status(text) {
    const item = element('p', 'home-rank-status', text);
    item.setAttribute('role','status');
    ranking.replaceChildren(item);
  }

  function show(items) {
    if (!items.length) {
      status('За этот период реагирований нет');
      return;
    }
    const podium = element('div', 'home-rank-podium');
    podium.append(...items.slice(0, 3).map(employee => result(employee, true)));
    ranking.replaceChildren(podium);
    if (items.length <= 3) return;
    const rest = element('ol', 'home-rank-rest');
    rest.start = 4;
    rest.append(...items.slice(3).map(employee => result(employee, false)));
    ranking.append(rest);
  }

  async function load(period) {
    pending?.abort();
    const request = new AbortController();
    pending = request;
    ranking.setAttribute('aria-busy','true');
    status('Загрузка…');
    try {
      const data = await PolicePublicData.homeEmployeeRanks(period, AbortSignal.any([
        request.signal, AbortSignal.timeout(15000)
      ]));
      if (request.signal.aborted) return;
      if (!Array.isArray(data?.items)) throw Error('Рейтинг недоступен');
      show(data.items);
    } catch {
      if (request.signal.aborted) return;
      status('Не удалось загрузить рейтинг');
      const retry = element('button', 'home-rank-retry', 'Повторить');
      retry.type = 'button';
      retry.addEventListener('click', () => load(period));
      ranking.append(retry);
    } finally {
      if (!request.signal.aborted) ranking.setAttribute('aria-busy','false');
    }
  }

  tabs.addEventListener('click', event => {
    const button = event.target.closest('[data-rating]');
    if (!button || button.classList.contains('active')) return;
    for (const tab of tabs.children) {
      tab.classList.toggle('active', tab === button);
      tab.setAttribute('aria-pressed',String(tab === button));
    }
    load(button.dataset.rating);
  });
  load('week');
})();
