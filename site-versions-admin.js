(() => {
  'use strict';
  const root = document.getElementById('pdAdminSiteVersions');
  const tabs = [...root.querySelectorAll('[data-version-view]')];
  const feed = root.querySelector('#siteVersionFeed');
  const scroller = root.querySelector('[data-version-scroll]');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const dates = new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Moscow'});
  const list = root.querySelector('[data-version-list]');
  const notice = root.querySelector('[data-version-status]');
  const empty = root.querySelector('[data-version-empty]');
  const more = root.querySelector('[data-version-more]');
  const refresh = root.querySelector('[data-version-refresh]');
  const add = root.querySelector('[data-version-add]');
  const editor = root.querySelector('.site-version-editor');
  const editorTitle = editor.querySelector('h3');
  const form = editor.querySelector('form');
  const input = form.elements.body;
  const editorStatus = editor.querySelector('[role=status]');
  const cancel = form.querySelector('[data-version-cancel]');
  const fallbackAvatar = 'png_police_site/profile.png';
  const path = '/api/portal/admin/site-versions';
  const statuses = {pending:'Ожидает изменения',review:'На проверке',added:'Добавлено'};
  let request;
  let view = 'waiting';
  let before;
  let editing;
  let submissionId;
  let loading = false;
  let saving = false;
  let generation = 0;
  let session;

  function element(tag,text,className) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function iconButton(label,name,className) {
    const action = element('button',null,'site-version-icon '+className);
    action.type = 'button';
    action.title = label;
    action.setAttribute('aria-label',label);
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('aria-hidden','true');
    const use = document.createElementNS(svg.namespaceURI,'use');
    use.setAttribute('href','#version-'+name);
    svg.append(use);
    action.append(svg);
    return action;
  }

  function reveal(row) {
    if (reducedMotion.matches || !row.animate) return;
    row.animate([{opacity:0,transform:'translateY(9px)'},{opacity:1,transform:'none'}],
      {duration:240,easing:'ease-out'});
  }

  const cardObserver = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries=>{
    for (const entry of entries) if (entry.isIntersecting) {
      cardObserver.unobserve(entry.target);
      reveal(entry.target);
    }
  },{threshold:0.06}) : null;

  function updateTabs(tab) {
    view=tab.dataset.versionView;
    for (const item of tabs) {
      const selected=item===tab;
      item.setAttribute('aria-selected',String(selected));
      item.tabIndex=selected?0:-1;
    }
    feed.setAttribute('aria-labelledby',tab.id);
  }

  function selectView(tab,focus=false) {
    if (tab.dataset.versionView===view || saving) return;
    updateTabs(tab);
    if (focus) tab.focus();
    void load(false,true);
  }

  for (const tab of tabs) {
    tab.addEventListener('click',()=>selectView(tab));
    tab.addEventListener('keydown',event=>{
      const next={ArrowLeft:tabs.at(1-tabs.indexOf(tab)),ArrowRight:tabs.at(1-tabs.indexOf(tab)),
        Home:tabs[0],End:tabs.at(-1)}[event.key];
      if (!next) return;
      event.preventDefault();
      selectView(next,true);
    });
  }

  function open(record) {
    if (saving) return;
    if (!editor.hidden && input.value.trim() !== (editing?.body || '') &&
        !window.confirm('Сбросить несохранённый текст?')) return;
    editing = record;
    submissionId = null;
    editorTitle.textContent = record ? 'Редактировать запись № ' + record.record_number : 'Добавить запись';
    input.value = record?.body || '';
    editorStatus.textContent = '';
    editor.hidden = false;
    editor.scrollIntoView({block:'nearest',behavior:reducedMotion.matches?'auto':'smooth'});
    input.focus({preventScroll:true});
  }

  function card(record) {
    const row = element('li',null,'site-version-card');
    row.dataset.status = record.status;
    row.dataset.versionId = record.id;
    row.toggleAttribute('data-important',record.is_important===true);
    const header = element('div',null,'site-version-header');
    const author = element('div',null,'site-version-author pd-role-identity');
    const avatar = element('img',null,'pd-role-avatar');
    avatar.alt = '';
    avatar.loading = 'lazy';
    avatar.referrerPolicy = 'no-referrer';
    avatar.src = typeof record.avatar_url === 'string' && record.avatar_url.startsWith('https://') ? record.avatar_url : fallbackAvatar;
    avatar.addEventListener('error',() => {avatar.src = fallbackAvatar;},{once:true});
    author.title='@'+record.created_by;
    const identity = element('div',null,'pd-role-text');
    const nickname = element('strong',record.author_nickname||record.created_by,'pd-role-nick');
    nickname.title = nickname.textContent;
    const roles = element('div',null,'site-version-roles');
    window.PoliceRoleUI?.renderBadges(roles,record);
    identity.append(nickname,roles);
    author.append(avatar,identity);

    const state = element('select',null,'site-version-state');
    state.setAttribute('aria-label','Статус записи');
    for (const [value,label] of Object.entries(statuses)) state.add(new Option(label,value));
    state.value = record.status;
    state.onchange = async () => {
      const status = state.value;
      state.disabled = true;
      if (!(await mutate('PATCH',{id:record.id,version:record.version,status}))) state.value = record.status;
      state.disabled = false;
    };
    header.append(author);

    const actions = element('div',null,'site-version-tools');
    const edit = iconButton('Редактировать','edit','site-version-edit');
    edit.onclick = () => open(record);
    const remove = iconButton('Удалить','trash','site-version-delete');
    remove.onclick = async () => {
      if (saving || !window.confirm('Удалить эту запись из списка версий сайта?')) return;
      remove.disabled = true;
      await mutate('DELETE',{id:record.id,version:record.version});
      remove.disabled = false;
    };
    const important = element('label',null,'site-version-importance');
    const checkbox = element('input');
    checkbox.type = 'checkbox';
    checkbox.checked = record.is_important===true;
    important.append(checkbox,element('span','Важное'));
    checkbox.onchange = async () => {
      const checked = checkbox.checked;
      checkbox.disabled = true;
      const saved = await saveChange(()=>PolicePublicData.setSiteVersionImportance(record.id,record.version,checked));
      if (!saved) checkbox.checked = record.is_important===true;
      checkbox.disabled = false;
      if (!saved) return;
      if (row.isConnected) row.toggleAttribute('data-important',checked);
      const updated = list.querySelector(`[data-version-id="${CSS.escape(record.id)}"]`);
      const focusTarget = updated?.querySelector('.site-version-importance input') || tabs.find(tab=>tab.dataset.versionView===view);
      focusTarget?.focus({preventScroll:true});
      if (checked && updated) updated.scrollIntoView({block:'nearest',behavior:reducedMotion.matches?'auto':'smooth'});
    };

    actions.append(important,edit,remove);
    header.append(actions);
    const footer = element('footer',null,'site-version-footer');
    const metadata = element('div',null,'site-version-metadata');
    const number = element('span','№ ' + record.record_number,'site-version-number');
    number.title = 'Номер записи';
    metadata.append(number);
    const published = element('div',null,'site-version-date');
    const created = new Date(record.created_at);
    if (record.created_at && Number.isFinite(created.getTime())) {
      const date = element('time',dates.format(created).replace(/\sг\.$/u,''));
      date.dateTime=record.created_at;
      published.append(element('span','Опубликовано'),date);
      metadata.append(published);
    }
    footer.append(metadata,state);
    row.append(header,element('p',record.body,'site-version-text'),footer);
    return row;
  }

  async function load(append = false, switching = false) {
    if (!session) return;
    const token = session;
    const id = ++generation;
    loading = true;
    more.disabled = true;
    refresh.disabled = true;
    root.setAttribute('aria-busy','true');
    notice.textContent = 'Загрузка…';
    if (switching) {
      cardObserver?.disconnect();
      list.replaceChildren();
      empty.hidden = more.hidden = true;
      before = null;
      scroller.scrollTop = 0;
      tabs.find(tab=>tab.dataset.versionView===view)?.scrollIntoView({
        block:'nearest',behavior:reducedMotion.matches?'auto':'smooth'
      });
    }
    try {
      const data = await PolicePublicData.siteVersions(view,append ? before : null);
      if (id !== generation || token !== window.PoliceSession.get()) return;
      const records = data.items.slice(0,20);
      if (!append) {
        cardObserver?.disconnect();
        list.replaceChildren();
      }
      const cards = records.map(card);
      list.append(...cards);
      for (const row of cards) cardObserver?.observe(row);
      if (append && cards.length) cards[0].scrollIntoView({block:'nearest',behavior:reducedMotion.matches?'auto':'smooth'});
      before = records.at(-1);
      root.querySelector('[data-version-added]').textContent = data.added;
      root.querySelector('[data-version-waiting]').textContent = data.waiting;
      more.hidden = data.items.length < 21;
      empty.hidden = list.childElementCount > 0;
      notice.textContent = '';
    } catch (error) {
      if (id === generation) notice.textContent = error.message;
    } finally {
      if (id === generation) {
        loading = false;
        more.disabled = false;
        refresh.disabled = false;
        root.setAttribute('aria-busy','false');
      }
    }
  }

  function mutate(method,body,feedback = notice) {
    return saveChange(()=>request(path,method,body),feedback,method==='POST');
  }

  async function saveChange(write,feedback = notice,created = false) {
    if (saving) return false;
    const token = session;
    saving = true;
    add.disabled = true;
    input.disabled = true;
    form.querySelector('[type=submit]').disabled = true;
    cancel.disabled = true;
    feedback.textContent = 'Сохранение…';
    try {
      await write();
      if (token !== window.PoliceSession.get()) return false;
      if (feedback === editorStatus) {
        if (created && view !== 'waiting') {
          updateTabs(tabs[0]);
          scroller.scrollTop=0;
        }
        editor.hidden = true;
      }
      await load();
      return true;
    } catch (error) {
      if (token === window.PoliceSession.get()) feedback.textContent = error.message;
      return false;
    } finally {
      saving = false;
      add.disabled = false;
      input.disabled = false;
      form.querySelector('[type=submit]').disabled = false;
      cancel.disabled = false;
    }
  }

  form.onsubmit = event => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) {
      editorStatus.textContent = 'Введите текст изменения';
      return;
    }
    const body = editing
      ? {id:editing.id,version:editing.version,body:text}
      : {id:submissionId ??= crypto.randomUUID(),body:text};
    mutate(editing?'PUT':'POST',body,editorStatus);
  };
  form.addEventListener('input',() => {submissionId = null;});
  cancel.onclick = () => {editor.hidden = true;};
  add.onclick = () => open();
  refresh.onclick = () => {if (!loading && !saving) load();};
  more.onclick = () => {if (!loading && !saving && before) load(true);};

  window.addEventListener('pd-session-changed',() => {
    generation++;
    session = null;
    before = null;
    loading = false;
    cardObserver?.disconnect();
    root.setAttribute('aria-busy','false');
    list.replaceChildren();
    root.querySelector('[data-version-added]').textContent = '—';
    root.querySelector('[data-version-waiting]').textContent = '—';
    empty.hidden = true;
    more.hidden = true;
    notice.textContent = '';
    editor.hidden = true;
  });

  window.PoliceSiteVersionsAdmin = Object.freeze({init(send) {
    request = send;
    session = window.PoliceSession.get();
    load();
  }});
})();
