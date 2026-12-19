(() => {
  'use strict';

  const pageSize = 15;
  const preview = document.getElementById('homeNews');
  const feed = document.getElementById('newsFeed');

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function permalink(id) {
    return 'news.html?post=' + encodeURIComponent(id);
  }

  function category(post, className) {
    const label = element('span', className, post.category);
    const color = post.category_color;
    if (!/^#[a-f0-9]{6}$/i.test(color)) return label;
    const [red, green, blue] = color.slice(1).match(/../g).map(pair => {
      const srgb = parseInt(pair, 16) / 255;
      return srgb <= .04045 ? srgb / 12.92 : ((srgb + .055) / 1.055) ** 2.4;
    });
    label.style.backgroundColor = color;
    label.style.color = .2126 * red + .7152 * green + .0722 * blue > .179 ? '#000' : '#fff';
    return label;
  }

  function image(post, eager = false) {
    const img = element('img');
    img.alt = '';
    img.loading = eager ? 'eager' : 'lazy';
    img.decoding = 'async';
    img.src = post.image_url;
    img.addEventListener('error', () => {
      img.src = 'png_police_site/05_news.webp';
    }, {once:true});
    return img;
  }

  function previewCard(post) {
    const card = element('a', 'news-card');
    card.href = permalink(post.id);
    const thumb = element('div', 'news-thumb');
    thumb.append(image(post));
    const copy = element('div');
    copy.append(category(post, 'tag'), element('strong', '', post.title));
    card.append(thumb, copy);
    return card;
  }

  async function loadPreviews() {
    try {
      const posts = await PolicePublicData.newsPreviews();
      const header = element('div', 'home-news-header');
      const link = element('a', '', 'Все новости ↗');
      link.href = 'news.html';
      header.append(element('h2', '', 'Реестр новостей'), link);
      const list = element('div', 'home-news-items');
      list.append(...posts.slice(0,3).map(previewCard));
      preview.replaceChildren(header,list);
      if (preview.dataset.newsHref) preview.hidden = !posts.length;
      else if (!posts.length) preview.append(element('p', 'news-feed-status', 'Новостей пока нет'));
    } catch {
      const retry = element('button', 'news-more', 'Повторить загрузку');
      retry.type = 'button';
      retry.addEventListener('click', () => {
        retry.disabled = true;
        loadPreviews();
      });
      preview.replaceChildren(retry);
      preview.hidden = false;
    }
  }

  function postCard(post, eager) {
    const article = element('article', 'news-post');
    const heading = element('header', 'news-post-heading');
    const title = element('h2');
    const link = element('a', '', post.title);
    link.href = permalink(post.id);
    title.append(link);
    heading.append(category(post, 'news-category'), title);
    const copy=element('div','news-post-body');
    if(post.body_html){
      const formatted=element('div','handbook-prose');
      formatted.innerHTML=post.body_html;
      copy.append(formatted);
    }else copy.textContent=post.body;
    article.append(heading, image(post, eager), copy);
    const date = new Date(post.created_at);
    if(post.created_at && Number.isFinite(date.valueOf())){
      const time = element('time','news-post-date',new Intl.DateTimeFormat('ru-RU',{
        dateStyle:'long',timeStyle:'short',timeZone:'Europe/Moscow'
      }).format(date) + ' МСК');
      time.dateTime = date.toISOString();
      article.append(time);
    }
    return article;
  }

  if (preview) loadPreviews();
  if (!feed) return;

  const status = document.getElementById('newsFeedStatus');
  const more = document.getElementById('newsMore');
  const id = new URLSearchParams(location.search).get('post');
  let offset = 0;
  const shown = new Set();

  async function loadFeed() {
    more.disabled = true;
    status.textContent = 'Загрузка…';
    feed.setAttribute('aria-busy', 'true');
    try {
      if (id !== null) {
        const post = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)
          ? await PolicePublicData.newsPost(id) : null;
        if (post) {
          document.title = post.title;
          feed.append(postCard(post, true));
        }
        status.textContent = post ? '' : 'Новость не найдена';
        more.hidden = true;
        return;
      }

      const rows = await PolicePublicData.newsFeed(offset, pageSize + 1);
      const posts = rows.slice(0, pageSize);
      for (const post of posts) {
        if (shown.has(post.id)) continue;
        feed.append(postCard(post, !shown.size));
        shown.add(post.id);
      }
      offset += posts.length;
      status.textContent = offset ? '' : 'Новостей пока нет';
      more.textContent = 'Ещё новости';
      more.hidden = rows.length <= pageSize;
    } catch {
      status.textContent = 'Не удалось загрузить новости';
      more.textContent = 'Повторить загрузку';
      more.hidden = false;
    } finally {
      feed.setAttribute('aria-busy', 'false');
      more.disabled = false;
    }
  }

  if (id !== null) {
    const back = document.getElementById('newsBack');
    back.href = 'news.html';
    back.textContent = '← Все новости';
  }
  more.addEventListener('click', loadFeed);
  loadFeed();
})();
