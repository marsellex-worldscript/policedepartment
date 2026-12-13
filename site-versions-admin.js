(() => {
  'use strict';
  const root = document.getElementById('pdAdminSiteVersions');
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

  function button(text,className) {
    const action = element('button',text,className);
    action.type = 'button';
    return action;
  }

  function open(record) {
    if (saving) return;
    if (!editor.hidden && input.value.trim() !== (editing?.body || '') &&
        !window.confirm('Сбросить несохранённый текст?')) return;
    editing = record;
    submissionId = null;
    editorTitle.textContent = record ? 'Редактировать запись' : 'Добавить запись';
    input.value = record?.body || '';
    editorStatus.textContent = '';
    editor.hidden = false;
    editor.scrollIntoView({block:'nearest',behavior:'instant'});
    input.focus({preventScroll:true});
  }

  function card(record) {
    const row = element('li',null,'site-version-card');
    row.dataset.status = record.status;
    const header = element('div',null,'site-version-header');
    const author = element('div',null,'site-version-author');
    const avatar = element('img');
    avatar.alt = '';
    avatar.width = 32;
    avatar.height = 32;
    avatar.loading = 'lazy';
    avatar.referrerPolicy = 'no-referrer';
    avatar.src = typeof record.avatar_url === 'string' && record.avatar_url.startsWith('https://') ? record.avatar_url : fallbackAvatar;
    avatar.addEventListener('error',() => {avatar.src = fallbackAvatar;},{once:true});
    author.title='@'+record.created_by;
    author.append(avatar,element('strong',record.author_nickname||record.created_by));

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
    header.append(author,state);

    const actions = element('div',null,'site-version-tools');
    const edit = button('Редактировать','pd-admin-btn pd-admin-ghost');
    edit.onclick = () => open(record);
    const remove = button('Удалить','pd-admin-btn pd-admin-danger');
    remove.onclick = async () => {
      if (saving || !window.confirm('Удалить эту запись из списка версий сайта?')) return;
      remove.disabled = true;
      await mutate('DELETE',{id:record.id,version:record.version});
      remove.disabled = false;
    };
    actions.append(edit,remove);
    row.append(header,element('p',record.body,'site-version-text'),actions);
    return row;
  }

  async function load(append = false) {
    if (!session) return;
    const token = session;
    const id = ++generation;
    loading = true;
    more.disabled = true;
    refresh.disabled = true;
    root.setAttribute('aria-busy','true');
    notice.textContent = 'Загрузка…';
    try {
      const data = await PolicePublicData.siteVersions(append ? before : null);
      if (id !== generation || token !== window.PoliceSession.get()) return;
      const records = data.items.slice(0,20);
      if (!append) list.replaceChildren();
      list.append(...records.map(card));
      before = records.at(-1)?.record_number;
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

  async function mutate(method,body,feedback = notice) {
    if (saving) return false;
    const token = session;
    saving = true;
    add.disabled = true;
    input.disabled = true;
    form.querySelector('[type=submit]').disabled = true;
    cancel.disabled = true;
    feedback.textContent = 'Сохранение…';
    try {
      await request(path,method,body);
      if (token !== window.PoliceSession.get()) return false;
      if (feedback === editorStatus) editor.hidden = true;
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
