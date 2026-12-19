(() => {
  'use strict';

  const editor = document.getElementById('newsEditor');
  const fields = editor.elements;
  const fieldset = editor.querySelector('fieldset');
  const save = editor.querySelector('[type=submit]');
  const remove = document.getElementById('newsDelete');
  let canDelete = false;
  const list = document.getElementById('newsAdminList');
  const preview = document.getElementById('newsImagePreview');
  const imageError = document.getElementById('newsImageError');
  const imageBuffer = document.getElementById('newsImageBuffer');
  const categoryBuffer = document.getElementById('newsCategoryBuffer');
  const bufferFile = document.getElementById('newsBufferFile');
  const imageAdd = document.getElementById('newsImageAdd');
  const categoryAdd = document.getElementById('newsCategoryAdd');
  const status = document.getElementById('newsAdminStatus');
  const create = document.getElementById('newsCreate');
  const previous = document.getElementById('newsPrevious');
  const next = document.getElementById('newsNext');
  const reload = document.getElementById('newsReload');
  const pageSize = 15;
  const path = '/api/portal/admin/news';
  const contentFields = ['category', 'title', 'image_url'];
  const template = document.getElementById('richDocumentFields').content;
  const richHost = document.getElementById('newsRichText');
  const toolbar = template.querySelector('[data-handbook-tools]').cloneNode(true);
  const description = template.querySelector('[data-handbook-editor]').cloneNode(true);
  description.removeAttribute('aria-label');
  description.setAttribute('aria-labelledby','newsRichTextLabel');
  description.setAttribute('aria-placeholder','Введите текст новости…');
  description.contentEditable='true';
  toolbar.querySelector('[data-command="foreColor"]').defaultValue='#ffffff';
  toolbar.querySelector('[data-command="hiliteColor"]').defaultValue='#315b85';
  richHost.append(toolbar,description,template.querySelector('[data-handbook-keys]').cloneNode(true));
  const formatting = PoliceRichText.bind(toolbar,description,{
    markDirty(){},message(text){status.textContent=text;},escapeTarget:()=>save
  });
  const imageTools=document.createElement('div');
  imageTools.className='news-inline-tools';
  imageTools.innerHTML=`<button type="button" class="pd-admin-btn" data-inline-pick>Вставить фото в текст</button><input type="file" accept="image/png,image/jpeg,image/webp" hidden><label hidden>Ширина фото (% текста) <input type="number" min="10" max="100" step="1" value="100"></label>`;
  description.before(imageTools);
  const inlineFile=imageTools.querySelector('input[type=file]');
  const inlineWidth=imageTools.querySelector('input[type=number]');
  let selectedImage;
  let savedImageRange;
  function insertionPoint(){
    const selection=window.getSelection();
    if(selection?.rangeCount&&description.contains(selection.getRangeAt(0).commonAncestorContainer))
      return selection.getRangeAt(0).cloneRange();
    const range=document.createRange();
    range.selectNodeContents(description);
    range.collapse(false);
    return range;
  }
  imageTools.querySelector('button').onclick=()=>{
    savedImageRange=insertionPoint();
    inlineFile.click();
  };
  inlineFile.onchange=()=>{
    const file=inlineFile.files[0];
    inlineFile.value='';
    if(file)insertPhoto(file,savedImageRange);
  };
  description.addEventListener('paste',event=>{
    const file=Array.from(event.clipboardData?.items||[]).find(item=>item.kind==='file'&&item.type.startsWith('image/'))?.getAsFile();
    if(!file)return;
    event.preventDefault();
    event.stopImmediatePropagation();
    insertPhoto(file,insertionPoint());
  },true);
  description.addEventListener('click',event=>{
    selectedImage=event.target instanceof HTMLImageElement?event.target:null;
    inlineWidth.parentElement.hidden=!selectedImage;
    if(selectedImage)inlineWidth.value=parseFloat(selectedImage.style.width)||100;
  });
  inlineWidth.oninput=()=>{
    if(!selectedImage||!inlineWidth.validity.valid||!inlineWidth.value)return;
    selectedImage.removeAttribute('width');
    selectedImage.removeAttribute('height');
    selectedImage.style.width=inlineWidth.value+'%';
    selectedImage.style.height='auto';
  };
  async function insertPhoto(file,range){
    if(busy||!request)return;
    setBusy(true);
    status.textContent='Загрузка фото…';
    try{
      const result=await request(path+'/image','POST',{base64:await PoliceNewsCover(file)});
      const url=new URL(result.image_url);
      if(url.protocol!=='https:')throw Error('Не удалось получить ссылку');
      const image=document.createElement('img');
      image.src=url.href;
      image.alt='';
      image.style.width='100%';
      image.style.height='auto';
      range.deleteContents();
      range.insertNode(image);
      range.setStartAfter(image);
      range.collapse(true);
      selectedImage=image;
      inlineWidth.parentElement.hidden=false;
      inlineWidth.value=100;
      status.textContent='Фото вставлено';
    }catch(error){status.textContent=error.message;}
    finally{setBusy(false);}
  }
  let request;
  let posts = [];
  let images = [];
  let categories = [];
  let previewRequest = 0;
  let offset = 0;
  let loaded = false;
  let selected;
  let newId;
  let busy = false;
  let hasNext = false;

  function setBusy(value) {
    busy = value;
    description.contentEditable=String(!value);
    for (const control of [fieldset, create, previous, next, reload, ...list.children]) control.disabled = value;
  }

  function showImageError(message = '') {
    imageError.textContent = message;
    imageError.hidden = !message;
  }

  function updatePreview() {
    const currentRequest = ++previewRequest;
    preview.hidden = true;
    preview.removeAttribute('src');
    fields.image_url.setCustomValidity('');
    showImageError();

    const value = fields.image_url.value.trim();
    if (!value) return;
    let url;
    try { url = new URL(value); } catch {}
    if (!url || url.protocol !== 'https:' || url.username || url.password) {
      const reason = 'Укажите прямую HTTPS-ссылку на изображение';
      fields.image_url.setCustomValidity(reason);
      showImageError(reason);
      return;
    }

    const probe = new Image();
    probe.onload = () => {
      if (currentRequest !== previewRequest) return;
      preview.src = url.href;
      preview.hidden = false;
    };
    probe.onerror = () => {
      if (currentRequest !== previewRequest) return;
      const reason = 'Картинка по ссылке недоступна. Проверьте адрес и публичный доступ.';
      fields.image_url.setCustomValidity(reason);
      showImageError(reason);
    };
    probe.src = url.href;
  }

  function bufferButton(action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.addEventListener('click', action);
    return button;
  }

  function renderBuffers() {
    imageBuffer.replaceChildren(...images.map((url, index) => {
      const button = bufferButton(() => {
        fields.image_url.value = url;
        updatePreview();
      });
      const label = 'Выбрать картинку ' + (index + 1);
      const thumb = document.createElement('img');
      thumb.alt = '';
      thumb.loading = 'lazy';
      thumb.src = url;
      thumb.addEventListener('error', () => {
        thumb.remove();
        button.textContent = '×';
        button.title = 'Картинка недоступна';
      }, {once:true});
      button.title = label;
      button.setAttribute('aria-label', label);
      button.append(thumb);
      return button;
    }));
    categoryBuffer.replaceChildren(...categories.map(({name, color}) => {
      const button = bufferButton(() => {
        fields.category.value = name;
        fields.category_color.value = color;
      });
      const swatch = document.createElement('span');
      swatch.style.backgroundColor = color;
      button.append(swatch, name);
      button.title = name;
      return button;
    }));
  }

  function showPost(post) {
    selected = post;
    if (!post) newId = crypto.randomUUID();
    editor.reset();
    selectedImage=null;inlineWidth.parentElement.hidden=true;
    formatting.reset();
    if(post?.body_html)description.innerHTML=post.body_html;
    else description.textContent=post?.body||'';
    for (const name of contentFields) fields[name].value = post?.[name] || '';
    fields.category_color.value = post?.category_color || '#155795';
    fields.mirror_to_vk.checked = post?.mirror_to_vk === true;
    save.textContent = post ? 'Сохранить' : 'Опубликовать';
    remove.hidden = !post || !canDelete;
    updatePreview();
    for (const button of list.children) {
      button.setAttribute('aria-pressed', String(button.dataset.post === post?.id));
    }
  }

  function renderList() {
    list.replaceChildren(...posts.map(post => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.post = post.id;
      button.textContent = post.title;
      button.setAttribute('aria-pressed', String(post.id === selected?.id));
      button.addEventListener('click', () => {
        status.textContent = '';
        showPost(post);
      });
      return button;
    }));
    previous.hidden = offset === 0;
    next.hidden = !hasNext;
  }

  async function load(target, notice = '', updateEditor = false) {
    const selectedWasOnPage = target === offset && posts.some(post => post.id === selected?.id);
    setBusy(true);
    status.textContent = notice || 'Загрузка…';
    try {
      let data = await PolicePublicData.adminNews(target);
      if (!data.items.length && target > 0) {
        target -= pageSize;
        data = await PolicePublicData.adminNews(target);
      }
      const {items} = data;
      images = data.images || [];
      categories = data.categories || [];
      posts = items.slice(0, pageSize);
      hasNext = items.length > pageSize;
      offset = target;
      loaded = true;
      if (updateEditor && selected) {
        const saved = posts.find(post => post.id === selected.id);
        if (saved || selectedWasOnPage) showPost(saved);
      }
      renderList();
      renderBuffers();
      status.textContent = notice;
    } catch (err) {
      status.textContent = notice ? notice + ' Не удалось обновить список.' : err.message;
    } finally {
      setBusy(false);
    }
  }

  async function upload(input, selectImage) {
    const file = input.files[0];
    if (!file || busy || !request) return;
    input.value = '';
    setBusy(true);
    ++previewRequest;
    showImageError();
    status.textContent = 'Подготовка картинки…';
    try {
      const base64 = await PoliceNewsCover(file);
      status.textContent = 'Загрузка картинки…';
      const result = await request(path + '/image', 'POST', {base64});
      if (result.buffer_saved !== false) {
        images = [result.image_url, ...images.filter(url => url !== result.image_url)].slice(0, 10);
        renderBuffers();
      }
      if (selectImage) {
        fields.image_url.value = result.image_url;
        updatePreview();
      }
      if (result.buffer_saved === false) {
        if (!selectImage) {
          fields.image_url.value = result.image_url;
          updatePreview();
        }
        showImageError('Картинка загружена, но буфер недоступен. Ссылка добавлена в поле новости.');
        status.textContent = '';
      } else {
        status.textContent = selectImage ? 'Картинка загружена' : 'Картинка добавлена в буфер';
      }
    } catch (err) {
      showImageError(err instanceof TypeError ? 'Не удалось связаться с сервером. Проверьте подключение.' : err.message);
      status.textContent = '';
    } finally {
      setBusy(false);
    }
  }

  fields.image_url.addEventListener('input', () => {
    ++previewRequest;
    preview.hidden = true;
    fields.image_url.setCustomValidity('');
    showImageError();
  });
  fields.image_url.addEventListener('change', updatePreview);
  fields.imageFile.addEventListener('change', () => upload(fields.imageFile, true));
  bufferFile.addEventListener('change', () => upload(bufferFile, false));
  imageAdd.addEventListener('click', () => bufferFile.click());
  categoryAdd.addEventListener('click', async () => {
    if (busy || !request) return;
    const name = fields.category.value.trim();
    if (!name) {
      status.textContent = 'Укажите тип новости';
      fields.category.focus();
      return;
    }
    setBusy(true);
    try {
      const {category} = await request(path + '/categories', 'POST', {name,color:fields.category_color.value});
      const key = category.name.toLocaleLowerCase('ru');
      categories = [category, ...categories.filter(item => item.name.toLocaleLowerCase('ru') !== key)].slice(0, 10);
      renderBuffers();
      status.textContent = 'Тип добавлен в буфер';
    } catch (err) {
      status.textContent = err.message;
    } finally {
      setBusy(false);
    }
  });

  create.addEventListener('click', () => {
    showPost(null);
    status.textContent = '';
    fields.category.focus();
  });
  previous.addEventListener('click', () => load(offset - pageSize));
  next.addEventListener('click', () => load(offset + pageSize));
  reload.addEventListener('click', () => load(offset, '', true));
  remove.addEventListener('click', async () => {
    if (busy || !selected || !request) return;
    const {id, title, version} = selected;
    if (!window.confirm('Удалить пост «' + title + '»?')) return;

    setBusy(true);
    status.textContent = 'Удаление…';
    try {
      await request(path, 'DELETE', {id, version});
      posts = posts.filter(post => post.id !== id);
      showPost(null);
      renderList();
      await load(offset, 'Пост удалён');
      create.focus();
    } catch (err) {
      status.textContent = err.message;
    } finally {
      setBusy(false);
    }
  });

  editor.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || !request) return;
    const edit = Boolean(selected);
    const payload = Object.fromEntries(contentFields.map(name => [name, fields[name].value.trim()]));
    payload.body = description.innerText.trim();
    if(!payload.body||payload.body.length>20000){
      status.textContent='Введите описание новости до 20 000 символов.';
      description.focus();
      return;
    }
    payload.body_html = description.innerHTML;
    payload.category_color = fields.category_color.value;
    payload.id = selected?.id || newId;
    payload.version = selected?.version;
    payload.mirror_to_vk = fields.mirror_to_vk.checked;
    setBusy(true);
    status.textContent = 'Сохранение…';
    try {
      const {item} = await request(path, edit ? 'PUT' : 'POST', payload);
      showPost(item);
      await load(edit ? offset : 0, edit ? 'Сохранено' : 'Опубликовано');
    } catch (err) {
      status.textContent = err.message;
    } finally {
      setBusy(false);
    }
  });

  window.PoliceNewsAdmin = Object.freeze({
    init(send, role) {
      canDelete = ['admin', 'developer'].includes(role);
      remove.hidden = !selected || !canDelete;
      if (!request) showPost(null);
      request = send;
      if (!loaded && !busy) load(0);
    }
  });
})();
