(() => {
  'use strict';
  const form = document.getElementById('suggestionForm');
  const links = [...document.querySelectorAll('[data-suggestion-link]')];
  if (!form && !links.length) return;
  const status = document.getElementById('suggestionStatus');
  const inbox = document.getElementById('suggestionInbox');
  const body = document.getElementById('suggestionBody');
  const more = document.getElementById('suggestionMore');
  let revision = 0;
  let before = null;

  async function refresh() {
    const run = ++revision;
    links.forEach(link => { link.hidden = true; });
    if (form) {
      form.hidden = true;
      inbox.hidden = true;
    }
    try {
      const token = PoliceSession.get();
      if (!token) {
        if (status) status.textContent = 'Войдите в профиль, чтобы отправить предложение';
        return;
      }
      const {user} = await PolicePublicData.session(token);
      if (run !== revision || token !== PoliceSession.get()) return;
      links.forEach(link => {
        link.hidden = !user.role || (link.dataset.suggestionLink === 'developer' && user.role !== 'developer');
      });
      if (!form) return;
      form.hidden = !user.role;
      inbox.hidden = user.role !== 'developer';
      status.textContent = user.role ? '' : 'Предложения доступны сотрудникам с ролью';
      before = null;
      document.getElementById('suggestionItems').replaceChildren();
      if (user.role === 'developer') await loadInbox();
    } catch (error) {
      if (status && run === revision) status.textContent = error.message;
    }
  }

  async function loadInbox() {
    const run = revision;
    more.disabled = true;
    try {
      const {items} = await PolicePublicData.suggestions(before);
      if (run !== revision) return;
      const list = document.getElementById('suggestionItems');
      const page = items.slice(0,20);
      for (const item of page) {
        const article = document.createElement('article');
        article.className = 'news-post suggestion-item';
        const title = document.createElement('h3');
        title.textContent = item.title;
        const author = document.createElement('p');
        author.textContent = item.nickname+' · '+new Date(item.created_at).toLocaleString('ru-RU');
        const formatted = document.createElement('div');
        formatted.className = 'handbook-prose';
        formatted.innerHTML = item.body_html;
        article.append(title,author,formatted);
        list.append(article);
      }
      if (!before && !page.length) list.textContent = 'Предложений пока нет';
      if (page.length) before = page.at(-1).created_at;
      more.hidden = items.length <= 20;
    } catch (error) {
      if (run === revision) status.textContent = error.message;
    } finally { more.disabled = false; }
  }

  if (form) {
    const editor = PoliceRichText.bind(form.querySelector('[data-handbook-tools]'),body,{
      markDirty(){},message(value){status.textContent=value;},escapeTarget:()=>form.elements.title
    });
    more.onclick = loadInbox;
    form.onsubmit = async event => {
      event.preventDefault();
      if (!body.innerText.trim()) { status.textContent = 'Добавьте текст предложения'; return; }
      const button = event.submitter;
      button.disabled = true;
      body.contentEditable = 'false';
      try {
        const response = await fetch('https://police-api-b2y4.onrender.com/api/portal/suggestions',{
          method:'POST',
          headers:{'Content-Type':'application/json',Authorization:'Bearer '+PoliceSession.get()},
          body:JSON.stringify({title:form.elements.title.value,body_html:body.innerHTML})
        });
        const result = await response.json();
        if (!response.ok || !result.ok) throw Error(result.error || 'Не удалось отправить предложение');
        form.reset();
        body.replaceChildren();
        editor.reset();
        await refresh();
        status.textContent = 'Предложение отправлено';
      } catch (error) { status.textContent = error.message; }
      finally {
        button.disabled = false;
        body.contentEditable = 'true';
      }
    };
  }
  window.addEventListener('pd-session-changed',refresh);
  refresh();
})();
