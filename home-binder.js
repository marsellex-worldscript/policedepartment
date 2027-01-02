(() => {
  'use strict';

  const binderName = 'Скачать биндер';
  const maxLinks = 12;
  const palette = ['#174e83', '#58417e', '#165b58', '#723949'];
  const tiles = {
    registry: 'Реестр наказаний',
    exams: 'Электронные экзамены',
    thefts: 'Угонки',
    handbook: 'Справочник полиции',
    news: 'Новости и обновления',
    leadership: 'Руководство полиции',
    chiefs: 'Активность шефов',
    employees: 'Топ сотрудников',
    quests: 'Система квестов для старшего состава',
    bonuses: 'Бонусы'
  };
  const tileArt = {
    registry: ["#fc718b", "png_police_site/01_registry.webp", "png_police_site/registry.png"],
    exams: ["#64baff", "png_police_site/02_exams.webp", "png_police_site/exams.png"],
    thefts: ["#64baff", "png_police_site/03_car_thefts.webp", "png_police_site/car_thefts.png"],
    handbook: ["#b494ff", "png_police_site/04_guide.webp", "png_police_site/guide.png"],
    news: ["#61d98d", "png_police_site/05_news.webp", "png_police_site/news.png"],
    leadership: ["#f1bd67", "png_police_site/06_staff.webp?v=command-cover-2", "png_police_site/staff.png"],
    chiefs: ["#ff9a64", "png_police_site/07_chief_activity.webp", "png_police_site/chief_activity.png"],
    employees: ["#ad8cff", "png_police_site/08_top_employees.webp", "png_police_site/top_employees.png"],
    quests: ["#55ccff", "png_police_site/09_quests.webp", "png_police_site/quests.png"],
    bonuses: ["#fa83b4", "png_police_site/10_giveaways.webp", "png_police_site/giveaways.png"],
  };
  const tileIds = Object.keys(tiles);

  function create(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function httpsUrl(value) {
    try {
      const url = new URL(value);
      if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
    } catch {}
    return '';
  }

  function color(value, fallback) {
    return /^#[a-f0-9]{6}$/i.test(value) ? value : fallback;
  }

  function ink(background) {
    const [red, green, blue] = background.slice(1).match(/../g).map(pair => {
      const value = parseInt(pair, 16) / 255;
      return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
    });
    return .2126 * red + .7152 * green + .0722 * blue > .179 ? '#090c12' : '#fff';
  }

  function savedBinder(settings) {
    const current = settings.buttons?.find(button => button.type === 'list' &&
      button.label.toLocaleLowerCase('ru').includes('биндер'));
    return current || {
      label: binderName, type: 'list',
      background_color: settings.background_color, background_url: settings.background_url,
      links: settings.links
    };
  }

  function savedOrder(settings) {
    const valid = (settings.tile_order || []).filter(id => tileIds.includes(id));
    return [...new Set([...valid, ...tileIds])];
  }

  function appearance(node, item, fallback) {
    const background = color(item.background_color, fallback);
    const image = httpsUrl(item.background_url);
    node.style.setProperty('--binder-bg', background);
    node.style.setProperty('--binder-ink', image ? '#fff' : ink(background));
    if (image) node.style.setProperty('--binder-image', 'url(' + JSON.stringify(image) + ')');
  }

  function buttonLabel(node, item) {
    const label = create('span', 'binder-label', item.label);
    node.append(label);
    const src = httpsUrl(item.image_url);
    if (!src) return;
    const image = create('img', 'binder-image');
    image.alt = '';
    node.setAttribute('aria-label', item.label);
    label.hidden = true;
    image.addEventListener('error', () => {
      image.remove();
      label.hidden = false;
    }, {once: true});
    image.src = src;
    node.append(image);
  }

  function optionsList(links) {
    const list = create('ul', 'binder-options');
    links.forEach((link, index) => {
      if (link.enabled === false) return;
      const href = httpsUrl(link.url);
      if (!href || !link.label) return;
      const item = create('li', 'binder-option');
      appearance(item, link, palette[index % palette.length]);
      const anchor = create('a', 'binder-download');
      anchor.href = href;
      anchor.addEventListener('click', () => window.PoliceProfile?.visit('binder'));
      buttonLabel(anchor, link);
      item.append(anchor);

      if (link.id) item.dataset.binderId = link.id;
      const tutorial = httpsUrl(link.tutorial_url);
      if (tutorial) addTutorial(item,tutorial,link.label);
      list.append(item);
    });
    return list;
  }

  function addTutorial(item,href,label) {
    let help = item.querySelector('.binder-tutorial');
    if (!help) {
      help = create('a','binder-tutorial');
      help.setAttribute('aria-label','Как пользоваться биндером? '+label);
      help.title = 'Как пользоваться биндером?';
      const icon = create('span','','?');
      icon.setAttribute('aria-hidden','true');
      help.append(icon);
      item.append(help);
    }
    help.href = href;
  }

  const panel = document.getElementById('homeBinder');
  if (panel) {
    const trigger = panel.querySelector('.binder-trigger');
    const reveal = panel.querySelector('.binder-reveal');
    const clip = panel.querySelector('.binder-reveal-clip');
    const services = document.getElementById('services');
    const retryLayout = services.querySelector('[data-layout-retry]');
    let loading = false;

    function setOpen(open) {
      trigger.setAttribute('aria-expanded', String(open));
      reveal.inert = !open;
    }

    function showTiles(settings) {
      const current = Array.from(services.querySelectorAll('[data-home-tile]'));
      const cards = new Map(current.map(card => [card.dataset.homeTile, card]));
      const ordered = savedOrder(settings).map(id => cards.get(id)).filter(Boolean);
      for (const [id,card] of cards) {
        if (!card.hasAttribute('data-fixed-title') && settings.tile_titles?.[id]) card.querySelector('.feature-title strong').textContent = settings.tile_titles[id];
      }
      if (ordered.some((card,index) => card !== current[index])) services.append(...ordered);
      services.removeAttribute('data-layout-pending');
    }

    async function loadPanel(initialSettings) {
      if (loading) return;
      loading = true;
      retryLayout.hidden = true;
      if (services.hasAttribute('data-layout-pending')) services.setAttribute('aria-busy','true');
      try {
        const settings = await (initialSettings || PolicePublicData.binder());
        if (!settings) throw new Error('Настройки главной недоступны');
        showTiles(settings);
        const binder = savedBinder(settings);
        appearance(trigger, {...binder, background_url:binder.background_url || binder.image_url}, '#185aab');
        const options = optionsList(binder.links || []);
        clip.replaceChildren(options.childElementCount ? options :
          create('p', 'binder-message', 'Нет активных биндеров'));
        PolicePublicData.binderGuides?.().then(items => {
          const guides = new Map(items.map(item => [item.slug,item]));
          for (const option of options.children) {
            const guide = guides.get(option.dataset.binderId);
            if (guide) addTutorial(option,'binder-guide.html?id='+encodeURIComponent(guide.slug),guide.label);
          }
        }).catch(() => {});
      } catch {
        retryLayout.hidden = !services.hasAttribute('data-layout-pending');
        const retry = create('button', 'binder-message binder-retry', 'Повторить загрузку');
        retry.type = 'button';
        retry.addEventListener('click', () => {
          retry.disabled = true;
          loadPanel();
        });
        clip.replaceChildren(retry);
      } finally {
        loading = false;
        services.removeAttribute('aria-busy');
      }
    }
    retryLayout.addEventListener('click', () => loadPanel());
    trigger.addEventListener('click', () => setOpen(reveal.inert));
    panel.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || reveal.inert) return;
      setOpen(false);
      trigger.focus();
      event.stopPropagation();
    });
    panel.addEventListener('focusout', event => {
      if (event.relatedTarget && !panel.contains(event.relatedTarget)) setOpen(false);
    });
    document.addEventListener('pointerdown', event => {
      if (!panel.contains(event.target)) setOpen(false);
    });
    loadPanel(window.pdHomePanelSettings);
  }

  const form = document.getElementById('binderSettings');
  if (!form) return;
  const links = form.querySelector('[data-panel-links]');
  const tileList = form.querySelector('[data-panel-tiles]');
  const fieldset = form.querySelector('fieldset');
  const tileEditor = form.querySelector('[data-tile-editor]');
  const preview = form.querySelector('[data-tile-preview]');
  const status = form.querySelector('.binder-status');
  const add = form.querySelector('[data-panel-add-link]');
  const reload = form.querySelector('[data-binder-reload]');
  const template = document.getElementById('panelEditFields');
  let settings;
  let busy = false;
  let request;
  let canEditTiles = false;

  function refreshPreview() {
    if (!canEditTiles) return;
    preview.replaceChildren(...Array.from(tileList.children,row => {
      const key = row.dataset.tile;
      const [accent,background,icon] = tileArt[key];
      const card = create('div','feature');
      card.style.setProperty('--accent',accent);
      const backdrop = create('img','feature-bg');
      backdrop.src = background;
      backdrop.alt = '';
      const caption = create('span','feature-caption');
      const badge = create('span','feature-ico');
      const image = create('img');
      image.src = icon;
      image.alt = '';
      badge.append(image);
      const title = create('span','feature-title');
      title.append(create('strong','',row.querySelector('input').value.trim() || tiles[key]));
      caption.append(badge,title,create('span','arrow','↗'));
      card.append(backdrop,caption);
      return card;
    }));
  }

  function control(label, icon) {
    const button = create('button', 'pd-admin-btn pd-admin-ghost binder-control', icon);
    button.type = 'button';
    button.setAttribute('aria-label', label);
    button.title = label;
    return button;
  }

  function sortControls(row, remove) {
    const controls = row.querySelector('.binder-sort-controls');
    const grip = create('span', 'binder-grip', '⠿');
    grip.draggable = true;
    grip.title = 'Перетащить';
    const up = control('Переместить выше', '↑');
    const down = control('Переместить ниже', '↓');
    up.addEventListener('click', () => {
      row.previousElementSibling?.before(row);
      if (row.parentElement === tileList) refreshPreview();
      up.focus();
    });
    down.addEventListener('click', () => {
      row.nextElementSibling?.after(row);
      if (row.parentElement === tileList) refreshPreview();
      down.focus();
    });
    controls.append(grip, up, down);
    if (remove) {
      const del = control('Удалить', '×');
      del.addEventListener('click', remove);
      controls.append(del);
    }
  }

  function sortable(list) {
    let moving = null;
    let marked = null;
    function rowAt(target) {
      const row = target.closest('[data-sort-item]');
      return row?.parentElement === list ? row : null;
    }
    function clearMarker() {
      marked?.removeAttribute('data-drop');
      marked = null;
    }
    function stopSorting() {
      clearMarker();
      moving?.classList.remove('binder-dragging');
      moving = null;
    }
    list.addEventListener('dragstart', event => {
      if (!event.target.matches('.binder-grip')) return;
      if (fieldset.disabled) {
        event.preventDefault();
        return;
      }
      moving = rowAt(event.target);
      if (!moving) return;
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', 'panel-order');
      moving.classList.add('binder-dragging');
    });
    list.addEventListener('dragover', event => {
      if (!moving) return;
      const row = rowAt(event.target);
      clearMarker();
      if (!row || row === moving) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      const {top, height} = row.getBoundingClientRect();
      row.dataset.drop = event.clientY < top + height / 2 ? 'before' : 'after';
      marked = row;
    });
    list.addEventListener('dragleave', event => {
      if (!list.contains(event.relatedTarget)) clearMarker();
    });
    list.addEventListener('drop', event => {
      if (!moving || !marked || marked !== rowAt(event.target)) return;
      event.preventDefault();
      if (marked.dataset.drop === 'before') marked.before(moving);
      else marked.after(moving);
      stopSorting();
      if (list === tileList) refreshPreview();
    });
    list.addEventListener('dragend', stopSorting);
  }

  function updateControls() {
    reload.disabled = busy;
    fieldset.disabled = busy || !settings;
    add.disabled = links.childElementCount >= maxLinks;
  }

  function fileData(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.addEventListener('load', () => resolve(reader.result.split(',')[1]));
      reader.addEventListener('error', () => reject(Error('Файл не читается')));
      reader.readAsDataURL(file);
    });
  }

  async function upload(input, url) {
    const file = input.files[0];
    if (!file || busy) return;
    input.value = '';
    if (file.size > 2 * 1024 * 1024) {
      status.textContent = 'Максимальный размер картинки — 2 МБ';
      return;
    }
    busy = true;
    updateControls();
    status.textContent = 'Загрузка картинки…';
    try {
      const result = await request('/api/portal/admin/homepage-panel/image', 'POST', {base64: await fileData(file)});
      url.value = result.image_url;
      status.textContent = 'Картинка загружена';
    } catch (error) {
      status.textContent = error.message;
    } finally {
      busy = false;
      updateControls();
    }
  }

  const appearanceFields = ['label', 'background_color', 'image_url', 'background_url'];

  function addRow(item = {}) {
    const row = template.content.firstElementChild.cloneNode(true);
    const input = name => row.querySelector('[name=' + name + ']');
    const summary = row.querySelector('summary');
    if (item.id) row.dataset.binderId = item.id;
    const guide = row.querySelector('[data-edit-binder-guide]');
    guide.hidden = !item.id;
    guide.onclick = () => window.PoliceBinderGuideAdmin?.open(item.id);
    for (const name of [...appearanceFields, 'url', 'tutorial_url']) input(name).value = item[name] || '';
    const updateTitle = () => {
      summary.textContent = (input('label').value.trim() || 'Новая ссылка') +
        (input('enabled').checked ? '' : ' · Неактивен');
    };
    input('enabled').checked = item.enabled !== false;
    input('enabled').addEventListener('change', updateTitle);
    input('label').addEventListener('input', updateTitle);
    updateTitle();
    input('background_color').value = color(item.background_color, palette[links.childElementCount % palette.length]);
    input('image_file').addEventListener('change', () => upload(input('image_file'), input('image_url')));
    sortControls(row, () => {
      row.remove();
      updateControls();
      add.focus();
    });
    links.append(row);
    updateControls();
    return row;
  }

  function readRow(row) {
    const value = name => row.querySelector('[name=' + name + ']').value.trim();
    const item = Object.fromEntries(appearanceFields.map(name => [name, value(name)]));
    return {...item, ...(row.dataset.binderId ? {id:row.dataset.binderId} : {}), url:value('url'), tutorial_url:value('tutorial_url'),
      enabled:row.querySelector('[name=enabled]').checked};
  }

  function showSettings(value) {
    settings = value;
    const binder = savedBinder(value);
    form.elements.dock_color.value = color(binder.background_color, '#185aab');
    form.elements.dock_background.value = binder.background_url || binder.image_url || '';
    links.replaceChildren();
    (binder.links || []).forEach(addRow);
    tileList.replaceChildren();
    for (const id of savedOrder(value)) {
      const row = create('div', 'binder-tile-row');
      row.dataset.sortItem = '';
      row.dataset.tile = id;
      const label = create('label','',tiles[id]);
      const input = create('input');
      input.required = true;
      input.disabled = !canEditTiles;
      input.maxLength = 80;
      input.value = value.tile_titles?.[id] || tiles[id];
      input.addEventListener('input',refreshPreview);
      label.append(input);
      row.append(label,create('div','binder-sort-controls'));
      sortControls(row);
      tileList.append(row);
    }
    refreshPreview();
  }

  async function loadSettings() {
    if (busy) return;
    busy = true;
    updateControls();
    status.textContent = 'Загрузка…';
    try {
      showSettings(await PolicePublicData.binder());
      status.textContent = '';
    } catch (error) {
      status.textContent = error.message;
    } finally {
      busy = false;
      updateControls();
    }
  }

  sortable(links);
  sortable(tileList);
  add.addEventListener('click', () => {
    const row = addRow();
    row.querySelector('details').open = true;
    row.querySelector('[name=label]').focus();
  });
  form.elements.dock_file.addEventListener('change', () =>
    upload(form.elements.dock_file, form.elements.dock_background));
  reload.addEventListener('click', loadSettings);
  form.addEventListener('invalid', event => {
    let details = event.target.closest('details');
    while (details) {
      details.open = true;
      details = details.parentElement.closest('details');
    }
  }, true);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || !settings) return;
    if (!links.childElementCount) {
      status.textContent = 'Добавьте хотя бы один биндер';
      add.focus();
      return;
    }
    const button = {
      label:binderName, type:'list',
      background_color:form.elements.dock_color.value,
      background_url:form.elements.dock_background.value.trim(),
      links:Array.from(links.children,readRow)
    };
    const payload = {version:settings.version,button};
    if (canEditTiles) {
      delete payload.button;
      payload.buttons = [button];
      payload.tile_order = Array.from(tileList.children,row => row.dataset.tile);
      payload.tile_titles = Object.fromEntries(Array.from(tileList.children,row => [row.dataset.tile,row.querySelector('input').value.trim()]));
    }
    busy = true;
    updateControls();
    status.textContent = 'Сохранение…';
    try {
      const result = await request('/api/portal/admin/homepage-panel'+(canEditTiles?'':'/binder'), 'PUT', payload);
      showSettings({...settings,...result.settings});
      window.PoliceBinderGuideAdmin?.refresh();
      status.textContent = 'Сохранено';
    } catch (error) {
      status.textContent = error.message;
    } finally {
      busy = false;
      updateControls();
    }
  });
  window.PoliceBinderAdmin = Object.freeze({
    init(send,role) {
      request = send;
      canEditTiles = ['admin','developer'].includes(role);
      tileEditor.hidden = !canEditTiles;
      for (const input of tileList.querySelectorAll('input')) input.disabled = !canEditTiles;
      if (settings && canEditTiles) refreshPreview();
      if (!settings && !busy) loadSettings();
    }
  });
})();
