(() => {
  'use strict';

  const panel = document.getElementById('analytics');
  const grid = panel.querySelector('[data-stat-grid]');
  const feature = panel.querySelector('[data-stat-leader]');
  const tabs = [...panel.querySelectorAll('[data-stat-period]')];
  const metrics = [
    { key:'online', label:'Сотрудники в сети', icon:'staff' },
    { key:'thefts', label:'Угоны', icon:'car_thefts' },
    { key:'fines', label:'Штрафы', icon:'fines' },
    { key:'arrests', label:'Аресты', icon:'arrests' }
  ];
  const periods = {
    day: { length:24, badge:'Сотрудник дня', caption:'сегодня' },
    week: { length:7, badge:'Сотрудник недели', caption:'за 7 дней' },
    month: { length:30, badge:'Сотрудник месяца', caption:'за 30 дней' }
  };
  const placeholder = 'employees_assets/blank-avatar.png';
  const fmt = new Intl.NumberFormat('ru-RU');
  const hour = new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',hour:'2-digit',minute:'2-digit'});
  const date = new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',day:'numeric',month:'short'});
  const refreshAfter = 5 * 60 * 1000;
  const cache = new Map();
  let selected = 'week';
  let online;
  let pending;
  let onlinePending;
  let onlineChecked = 0;

  function node(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function number(value) {
    return Number.isInteger(value) && value >= 0 ? fmt.format(value) : '—';
  }

  function photoUrl(value) {
    try {
      const url = new URL(value);
      if (url.origin === 'https://pbwgvyhchpzmgqjyqxzv.supabase.co' &&
          url.pathname.startsWith('/storage/v1/object/public/ws-avatars/')) return url.href;
    } catch {}
    return placeholder;
  }

  function chart(points, key, label) {
    const holder = node('div','police-statistics-chart');
    const period = selected;
    const tooltip = node('span','police-statistics-chart-label','');
    const plot = node('div','police-statistics-plot');
    plot.dataset.plot = key === 'online' ? 'line' : 'bars';
    plot.setAttribute('role','group');
    plot.setAttribute('aria-label',label + ' · график');
    const peak = Math.max(1,...points.map(point=>point.value ?? 0));
    plot.style.setProperty('--points',points.length);
    let previous;
    const controls = [];
    for (const point of points) {
      if (point.value == null) {
        plot.append(node('span','police-statistics-blank'));
        previous = null;
        continue;
      }
      const formatted = period === 'day' ? hour.format(new Date(point.at))+' МСК' : date.format(new Date(point.at));
      const description = formatted+' · '+number(point.value);
      const column = node('button','police-statistics-point');
      column.type = 'button';
      column.tabIndex = controls.length ? -1 : 0;
      column.setAttribute('aria-label',description);
      column.title = description;
      const level = 8 + 84 * point.value / peak;
      column.style.setProperty('--level',level+'%');
      column.append(node('i','police-statistics-mark'));
      if (key === 'online' && previous !== null && previous !== undefined) {
        const line = node('i','police-statistics-segment');
        line.style.clipPath = 'polygon(0 '+(100-previous-1.7)+'%, 100% '+(100-level-1.7)+'%, 100% '+(100-level+1.7)+'%, 0 '+(100-previous+1.7)+'%)';
        column.prepend(line);
      }
      previous = level;
      column.addEventListener('pointerenter',()=>{tooltip.textContent=description});
      column.addEventListener('focus',()=>{tooltip.textContent=description});
      column.addEventListener('click',()=>{tooltip.textContent=description});
      column.addEventListener('keydown',event=>{
        const direction = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
        const next = controls[controls.indexOf(column)+direction];
        if (!direction || !next) return;
        event.preventDefault();
        column.tabIndex = -1;
        next.tabIndex = 0;
        next.focus();
      });
      controls.push(column);
      plot.append(column);
    }
    plot.addEventListener('pointerleave',()=>{if(!plot.contains(document.activeElement))tooltip.textContent=''});
    plot.addEventListener('focusout',event=>{if(!plot.contains(event.relatedTarget))tooltip.textContent=''});
    holder.append(tooltip,plot);
    return holder;
  }

  function onlinePoints(buckets) {
    if (!online) return [];
    const length = periods[selected].length;
    const localNow = Date.now() + 3*60*60*1000;
    const localMidnight = Math.floor(localNow / 86400000) * 86400000 - 3*60*60*1000;
    const step = selected === 'day' ? 3600000 : 86400000;
    const start = selected === 'day' ? localMidnight : localMidnight - (length-1)*step;
    const samples = selected === 'day' ? online.hours : online.days.slice(-length);
    return samples.map((value,i)=>({value,at:buckets[i]?.at ?? new Date(start+i*step)}));
  }

  function renderCards(result) {
    const buckets = result?.buckets || [];
    grid.replaceChildren(...metrics.map(({key,label,icon})=>{
      const card = node('article','police-statistics-card');
      card.dataset.metric = key;
      const title = node('h3','police-statistics-card-title');
      const image = node('img');
      image.src = 'png_police_site/'+icon+'.png';
      image.alt = '';
      image.width = image.height = 28;
      title.append(image,node('span','',label));
      const isOnline = key === 'online';
      const points = isOnline ? onlinePoints(buckets) : buckets.map(bucket=>({at:bucket.at,value:bucket[key]}));
      const values = points.flatMap(point=>point.value == null ? [] : [point.value]);
      const total = isOnline ? online?.count : values.length ? values.reduce((sum,value)=>sum+value,0) : null;
      const peak = values.length ? Math.max(...values) : null;
      let detail = key === 'thefts' ? 'Реагирования' : '';
      if (isOnline) {
        detail = total == null && online ? 'Нет свежего замера' : 'Сейчас';
        if (peak != null) detail += ' · пик '+number(peak);
      }
      const value = node('strong','police-statistics-value',number(total));
      card.append(title,value,node('span','police-statistics-detail',detail));
      if (values.length) card.append(chart(points,key,label));
      return card;
    }));
  }

  function renderLeader(result) {
    feature.replaceChildren();
    if (!result?.leader) {
      const status = node('p','police-statistics-status',result ? 'Лидер за этот период пока не определён' : 'Загружаем статистику…');
      feature.append(status);
      return;
    }
    const player = result.leader;
    const item = node('article','police-statistics-leader');
    const identity = node('div','police-statistics-identity');
    const avatar = node('img','police-statistics-avatar');
    avatar.src = photoUrl(player.avatar_url);
    avatar.alt = '';
    avatar.width = avatar.height = 120;
    avatar.addEventListener('error',()=>{avatar.src=placeholder},{once:true});
    const text = node('div','police-statistics-person');
    const badge = node('div','police-statistics-badge',periods[selected].badge);
    const name = node('a','police-statistics-name',player.nickname.replaceAll('_',' '));
    name.href = 'player.html?nick='+encodeURIComponent(player.nickname);
    text.append(badge,name);
    if (player.department) text.append(node('span','police-statistics-department',player.department));
    identity.append(avatar,text);
    const details = node('div','police-statistics-leader-details');
    const numbers = node('dl','police-statistics-leader-numbers');
    for (const [key,label] of [['thefts','Реагирования'],['fines','Штрафы'],['arrests','Аресты']]) {
      const info = node('div');
      info.append(node('dt','',label),node('dd','',number(player[key])));
      numbers.append(info);
    }
    const resultLine = node('p','police-statistics-leader-place');
    const trophy = node('span','police-statistics-trophy','🏆');
    trophy.setAttribute('aria-hidden','true');
    resultLine.append(trophy,node('span','','1-е место по баллам '+periods[selected].caption+' · '+number(player.points)));
    resultLine.title = 'Одно реагирование, штраф или арест дают по одному баллу';
    details.append(numbers,resultLine);
    item.append(identity,details);
    feature.append(item);
  }

  function show(result) {
    renderCards(result);
    renderLeader(result);
  }

  async function load(period, force = false) {
    pending?.abort();
    const cached = cache.get(period);
    show(cached?.data);
    if (!force && cached && Date.now()-cached.at < refreshAfter) return;
    const request = new AbortController();
    pending = request;
    try {
      const data = await PolicePublicData.homePoliceStatistics(period,AbortSignal.any([
        request.signal,AbortSignal.timeout(15000)
      ]));
      if (!Array.isArray(data?.buckets) || data.buckets.length !== periods[period].length) throw Error();
      if (request.signal.aborted) return;
      cache.set(period,{data,at:Date.now()});
      show(data);
    } catch {
      if (request.signal.aborted || cached) return;
      const status = node('p','police-statistics-status','Не удалось загрузить статистику. ');
      const retry = node('button','police-statistics-retry','Повторить');
      retry.type = 'button';
      retry.addEventListener('click',()=>load(selected,true));
      status.append(retry);
      feature.replaceChildren(status);
    } finally {
      if (pending === request) pending = null;
    }
  }

  function refreshOnline() {
    if (document.hidden || onlinePending || Date.now()-onlineChecked < refreshAfter) return;
    onlineChecked = Date.now();
    onlinePending = PolicePublicData.staffOnline().then(data=>{online=data;}).catch(()=>{
      if (online && Date.now()-Date.parse(online.sampled_at) > 15*60*1000) online={...online,count:null};
    }).finally(()=>{
      onlinePending = null;
      renderCards(cache.get(selected)?.data);
    });
  }

  for (const tab of tabs) tab.addEventListener('click',()=>{
    if (tab.dataset.statPeriod === selected) return;
    selected = tab.dataset.statPeriod;
    for (const item of tabs) item.setAttribute('aria-pressed',String(item === tab));
    load(selected);
  });
  load(selected);
  refreshOnline();
  setInterval(refreshOnline,refreshAfter);
  document.addEventListener('visibilitychange',refreshOnline);
})();
