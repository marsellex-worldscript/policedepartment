(() => {
  'use strict';
  const presetColors = [
    '#17283d', '#ffffff', '#64748b', '#a855f7', '#2563eb',
    '#0e7490', '#15803d', '#eab308', '#ea580c', '#dc2626'
  ];
  const recentColorsKey = 'pd_rich_text_recent_colors';
  let recentColors = [];

  function readRecentColors() {
    try {
      const saved = JSON.parse(localStorage.getItem(recentColorsKey));
      if (Array.isArray(saved)) {
        recentColors = saved.filter(color => typeof color === 'string' && /^#[0-9a-f]{6}$/.test(color)).slice(0,10);
      }
    } catch { /* Keep the in-memory history when storage is disabled. */ }
    return recentColors;
  }

  function mountColors(toolbar, apply) {
    const palette = document.createElement('div');
    palette.className = 'rich-color-palette';
    palette.hidden = true;
    palette.innerHTML = `
      <div class="rich-color-row">
        <span>Готовая палитра</span><div class="rich-color-swatches" data-presets role="group" aria-label="Готовая палитра"></div>
      </div>
      <div class="rich-color-row">
        <span>Последние цвета</span><div class="rich-color-swatches" data-recent role="group" aria-label="Последние цвета"></div>
      </div>
      <label class="rich-color-custom">Свой цвет <input type="color" aria-label="Свой цвет"></label>`;
    const custom = palette.querySelector('input');
    const recent = palette.querySelector('[data-recent]');
    let active;

    function swatch(color) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'rich-color-swatch';
      button.style.setProperty('--swatch',color);
      button.title = color;
      button.setAttribute('aria-label',color);
      button.onclick = () => choose(color);
      return button;
    }

    function renderRecent() {
      const colors = readRecentColors();
      recent.replaceChildren(...colors.map(swatch));
      if (!colors.length) {
        const empty = document.createElement('span');
        empty.textContent = 'Пока нет выбранных цветов';
        recent.append(empty);
      }
    }

    function close() {
      if (!active) return false;
      active.button.setAttribute('aria-expanded','false');
      palette.hidden = true;
      active = null;
      return true;
    }

    function choose(color) {
      if (!active || !apply(active.command,color)) return;
      active.color = color;
      active.button.style.setProperty('--swatch',color);
      recentColors = [color,...readRecentColors().filter(previous => previous !== color)].slice(0,10);
      try { localStorage.setItem(recentColorsKey,JSON.stringify(recentColors)); } catch {}
      close();
    }

    for (const input of toolbar.querySelectorAll('input[type=color][data-command]')) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'rich-color-toggle';
      button.textContent = input.getAttribute('aria-label');
      button.setAttribute('aria-expanded','false');
      button.style.setProperty('--swatch',input.value);
      const control = {button,command:input.dataset.command,color:input.value};
      input.replaceWith(button);
      button.onclick = () => {
        const wasOpen = active === control;
        close();
        if (wasOpen) return;
        active = control;
        custom.value = control.color;
        renderRecent();
        button.setAttribute('aria-expanded','true');
        palette.hidden = false;
        palette.scrollIntoView({block:'nearest',behavior:'instant'});
      };
    }
    palette.querySelector('[data-presets]').append(...presetColors.map(swatch));
    custom.onchange = () => choose(custom.value);
    toolbar.append(palette);
    toolbar.addEventListener('keydown',event => {
      if (event.key !== 'Escape' || !active) return;
      event.preventDefault();
      active.button.focus({preventScroll:true});
      close();
    });
    document.addEventListener('pointerdown',event => {
      if (!toolbar.contains(event.target)) close();
    });
    return {close};
  }

  function bindFormatting(toolbar, editor, {markDirty, message, escapeTarget, uploadImage, setUploading, imageInserted}) {
    let savedRange;
    let imageUpload = false;
    editor.classList.add('rich-text-scroll');
    const colors = mountColors(toolbar,(command,color) => {
      if (editor.contentEditable !== 'true') return false;
      tool(command,color);
      return true;
    });
    function rememberSelection() {
      const selection = window.getSelection();
      if (selection.rangeCount && editor.contains(selection.anchorNode) && editor.contains(selection.focusNode)) {
        savedRange = selection.getRangeAt(0).cloneRange();
      }
    }

    function restoreSelection() {
      editor.focus({preventScroll:true});
      const selection = window.getSelection();
      if (savedRange && editor.contains(savedRange.commonAncestorContainer)) {
        selection.removeAllRanges();
        selection.addRange(savedRange);
      } else if (!editor.contains(selection.anchorNode)) {
        selection.selectAllChildren(editor);
        selection.collapseToEnd();
      }
    }

    function exec(command, value) {
      document.execCommand(command,false,value);
      rememberSelection();
      markDirty();
    }

    function httpsUrl(prompt) {
      const raw = window.prompt(prompt,'https://');
      if (raw === null) return;
      let url;
      try { url = new URL(raw); } catch { /* Report malformed input below. */ }
      if (!url || url.protocol !== 'https:' || url.username || url.password) {
        message('Введите корректную HTTPS-ссылку',true);
        return;
      }
      return url.href;
    }

    function insert(node) {
      exec('insertHTML',node.outerHTML);
    }

    function insertionPoint() {
      rememberSelection();
      if (savedRange && editor.contains(savedRange.commonAncestorContainer)) return savedRange.cloneRange();
      const range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
      return range;
    }

    async function insertImages(files, range = insertionPoint()) {
      if (imageUpload || editor.contentEditable !== 'true' || !uploadImage) return;
      imageUpload = true;
      setUploading(true);
      message('Загрузка изображения…');
      const fragment = document.createDocumentFragment();
      let lastImage;
      try {
        for (const file of files) {
          const image = document.createElement('img');
          image.src = await uploadImage(file);
          image.alt = '';
          fragment.append(image);
          lastImage = image;
        }
        if (!editor.contains(range.commonAncestorContainer)) throw Error('Поле текста изменилось. Вставьте изображение ещё раз.');
        range.deleteContents();
        range.insertNode(fragment);
        range.setStartAfter(lastImage);
        range.collapse(true);
        savedRange = range;
        imageInserted?.(lastImage);
        markDirty();
        message(files.length === 1 ? 'Изображение вставлено' : 'Изображения вставлены');
      } catch (error) {
        message(error.message || 'Не удалось вставить изображение', true);
      } finally {
        imageUpload = false;
        setUploading(false);
        if (lastImage?.isConnected && !editor.closest('[hidden],.hidden')) restoreSelection();
      }
    }

    function insertSpoiler() {
      const selection = window.getSelection();
      const range = selection.getRangeAt(0);
      const node = range.startContainer;
      const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
      const block = element.closest('p,h2,h3,h4,h5,h6,pre,blockquote,summary');
      const details = document.createElement('details');
      details.open = true;
      const summary = document.createElement('summary');
      summary.textContent = 'Скрытый текст';
      const body = document.createElement(range.collapsed ? 'p' : 'div');
      if (range.collapsed) body.textContent = 'Текст блока';
      else body.append(range.extractContents());
      details.append(summary,body);

      // insertHTML flattens the summary in Chromium's editing host.
      if (block && editor.contains(block)) block.after(details);
      else range.insertNode(details);
      selection.selectAllChildren(body);
      rememberSelection();
      markDirty();
    }

    function tool(command, value) {
      if (editor.contentEditable !== 'true') return;
      if (command === 'link') {
        const href = httpsUrl('Адрес ссылки');
        if (!href) return;
        restoreSelection();
        if (window.getSelection().isCollapsed) {
          const anchor = document.createElement('a');
          anchor.href = href;
          anchor.textContent = href;
          insert(anchor);
        } else {
          exec('createLink',href);
        }
        return;
      }
      if (command === 'image') {
        const src = httpsUrl('Адрес изображения');
        if (!src) return;
        const alt = window.prompt('Описание изображения','');
        if (alt === null) return;
        const img = document.createElement('img');
        img.src = src;
        img.alt = alt;
        restoreSelection();
        insert(img);
        return;
      }

      restoreSelection();
      switch (command) {
        case 'spoiler':
          insertSpoiler();
          break;
        case 'tab': {
          const tab = document.createElement('span');
          tab.className = 'handbook-tab';
          tab.textContent = '\t';
          insert(tab);
          break;
        }
        case 'foreColor':
        case 'hiliteColor':
          document.execCommand('styleWithCSS',false,true);
          exec(command,value);
          document.execCommand('styleWithCSS',false,false);
          break;
        default:
          exec(command,value);
      }
    }

    document.addEventListener('selectionchange',rememberSelection);
    toolbar.addEventListener('mousedown',event => {
      if (event.target.closest('button')) event.preventDefault();
    });
    toolbar.addEventListener('click',event => {
      const button = event.target.closest('button[data-command]');
      if (button) tool(button.dataset.command,button.dataset.value);
    });
    toolbar.addEventListener('change',event => {
      const control = event.target;
      if (!control.dataset.command || !control.value) return;
      tool(control.dataset.command,control.value);
      if (control instanceof HTMLSelectElement) control.selectedIndex = 0;
    });
    editor.addEventListener('keydown',event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!colors.close()) escapeTarget()?.focus();
        return;
      }
      if (event.key === 'Tab' && !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        tool('tab');
      }
    });
    editor.addEventListener('paste',event => {
      if (editor.contentEditable !== 'true') return;
      event.preventDefault();
      const clipboard = event.clipboardData;
      const files = [...(clipboard?.items || [])]
        .filter(item => item.kind === 'file' && item.type.startsWith('image/'))
        .map(item => item.getAsFile()).filter(Boolean);
      if (!files.length) files.push(...[...(clipboard?.files || [])].filter(file => file.type.startsWith('image/')));
      if (files.length && uploadImage) {
        void insertImages(files);
        return;
      }
      const text = clipboard?.getData('text/plain');
      if (text) exec('insertText',text);
    });
    editor.addEventListener('drop',event => event.preventDefault());
    editor.addEventListener('input',markDirty);
    return {insertionPoint, insertImages, reset(){savedRange=null;colors.close();}};
  }

  async function uploadPublishedImage(request, file) {
    const {image_url} = await request('/api/portal/admin/news/image','POST',{base64:await PoliceNewsCover(file)});
    const url = new URL(image_url);
    if (url.protocol !== 'https:' || url.username || url.password) throw Error('Не удалось получить ссылку на изображение');
    return url.href;
  }
  window.PoliceRichText = Object.freeze({bind:bindFormatting, uploadPublishedImage});

  function createEditor(root,options) {
    if (!root) return null;
    root.append(document.getElementById('richDocumentFields').content.cloneNode(true));
    const keys = root.querySelector('[data-handbook-keys]');
    keys.id = root.id + 'Keys';
    const sectionPicker = root.querySelector('[data-handbook-section]');
    const title = root.querySelector('[data-handbook-title]');
    const important = root.querySelector('[data-handbook-important]');
    const toolbar = root.querySelector('[data-handbook-tools]');
    const editor = root.querySelector('[data-handbook-editor]');
    editor.setAttribute('aria-describedby',keys.id);
    const status = root.querySelector('[data-handbook-status]');
    const save = root.querySelector('[data-handbook-save]');
    const reload = root.querySelector('[data-handbook-reload]');
    const fields = root.querySelector('[data-handbook-fields]');
    if (options.label) {
      sectionPicker.parentElement.firstChild.textContent = options.label;
      sectionPicker.setAttribute('aria-label',options.label);
    }
    if (options.saveLabel) save.textContent = options.saveLabel;
    if (options.editorLabel) editor.setAttribute('aria-label',options.editorLabel);
    let current;
    let directory;
    let busy = false;
    let dirty = false;
    let request;

    function message(text, error = false) {
      status.textContent = text;
      status.dataset.kind = error ? 'error' : '';
    }

    function controls() {
      sectionPicker.disabled = busy || !directory;
      title.disabled = busy || !current;
      important.disabled = title.disabled;
      toolbar.disabled = busy || !current;
      editor.contentEditable = String(!busy && Boolean(current));
      save.disabled = busy || !current || !dirty;
      reload.disabled = busy;
    }

    function markDirty() {
      dirty = true;
      if (!busy) message('Есть несохранённые изменения');
      controls();
    }

    function applyRow(row, preserveDetails = false) {
      const open = preserveDetails ? [...editor.querySelectorAll('details')].map(node => node.open) : [];
      const scrollTop = preserveDetails ? editor.scrollTop : 0;
      current = row;
      title.value = row.title;
      important.checked = row.is_important === true;
      editor.innerHTML = row.body_html;
      if (open.length) editor.querySelectorAll('details').forEach((node, i) => { node.open = Boolean(open[i]); });
      editor.scrollTop = scrollTop;
      formatting.reset();
      dirty = false;
    }

    function renderOptions() {
      sectionPicker.replaceChildren(...directory.map(row => new Option(options.label ? row.label : row.title, row.slug)));
    }

    async function load(slug, confirmChanges = true, refresh = false) {
      if (busy || (confirmChanges && dirty && !window.confirm('Сбросить несохранённые изменения?'))) {
        if (current) sectionPicker.value = current.slug;
        return;
      }
      busy = true;
      controls();
      message('Загрузка…');
      try {
        if (!directory || refresh) {
          directory = await options.list();
          renderOptions();
          fields.hidden = !directory.length;
        }
        if (!directory.length) {
          current = null;
          dirty = false;
          message(options.empty);
          return;
        }
        const selected = directory.find(row => row.slug === slug)?.slug ||
          directory.find(row => row.slug === options.initial)?.slug || directory[0].slug;
        applyRow(await options.read(selected));
        sectionPicker.value = selected;
        message('');
      } catch (error) {
        if (current) sectionPicker.value = current.slug;
        message(error.message || 'Не удалось загрузить материал', true);
      } finally {
        busy = false;
        controls();
      }
    }

    async function publish() {
      if (busy || !dirty || !current || !title.reportValidity()) return;
      busy = true;
      controls();
      message('Публикация…');
      try {
        const result = await request(options.path + current.slug,'PUT',{
          title:title.value.trim(),body_html:editor.innerHTML,version:current.version,is_important:important.checked
        });
        applyRow(result.section, true);
        directory.find(row => row.slug === current.slug).title = current.title;
        renderOptions();
        sectionPicker.value = current.slug;
        message(options.published);
      } catch (error) {
        message(error.message || 'Не удалось опубликовать материал', true);
      } finally {
        busy = false;
        controls();
      }
    }

    const formatting = bindFormatting(toolbar, editor, {
      markDirty, message, escapeTarget:()=>save.disabled ? reload : save,
      uploadImage:file=>uploadPublishedImage(request,file),
      setUploading(value) {
        busy = value;
        controls();
      }
    });
    title.addEventListener('input',markDirty);
    important.addEventListener('change',markDirty);
    sectionPicker.addEventListener('change',() => load(sectionPicker.value));
    save.addEventListener('click',publish);
    reload.addEventListener('click',() => load(current?.slug,true,options.refresh === true));
    window.addEventListener('beforeunload',event => {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = true;
    });

    return Object.freeze({
      init(send) {
        request = send;
        if (!current && !busy) load(undefined,false);
      },
      refresh() {
        if (!busy && !dirty) load(current?.slug,false,true);
      },
      async open(slug) {
        await load(slug,true,true);
        root.scrollIntoView({block:'start'});
        sectionPicker.focus({preventScroll:true});
      }
    });
  }

  window.PoliceHandbookAdmin = createEditor(document.getElementById('pdAdminHandbook'),{
    list:()=>PolicePublicData.handbook(),read:slug=>PolicePublicData.handbookSection(slug),
    path:'/api/portal/admin/handbook/',initial:'uk',
    empty:'В справочнике нет разделов',published:'Раздел опубликован'
  });
  window.PoliceBinderGuideAdmin = createEditor(document.getElementById('pdAdminBinderGuides'),{
    list:()=>PolicePublicData.binderGuides(true),read:id=>PolicePublicData.binderGuide(id,true),
    path:'/api/portal/admin/binder-guides/',label:'Биндер',saveLabel:'Опубликовать инструкцию',
    editorLabel:'Текст инструкции',empty:'Сначала добавьте и сохраните биндер',
    published:'Инструкция опубликована',refresh:true
  });
})();
