(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const list = $('gatheringFeed');
  const status = $('gatheringStatus');
  const more = $('gatheringMore');
  const form = $('gatheringForm');
  const formDialog = $('gatheringFormDialog');
  const rejectForm = $('gatheringRejectForm');
  const rejectDialog = $('gatheringRejectDialog');
  const createButton = $('gatheringApply');
  const removeCover = $('gatheringRemoveCover');
  const reviewTab = document.querySelector('[data-gathering-view=review]');
  const fallback = 'employees_assets/blank-avatar.png';
  const dates = new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',dateStyle:'long',timeStyle:'short'});
  const states = {pending:'На рассмотрении',approved:'Утверждена',rejected:'Отклонена'};
  const pageSize = 12;
  const params = new URLSearchParams(location.search);
  const candidate = params.get('event');
  let eventId = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(candidate || '') ? candidate : null;
  let view = params.get('view') === 'mine' ? 'mine' : 'feed';
  let revision = 0;
  let offset = 0;
  let coverRevision = 0;
  let cover = null;
  let saving = false;
  let rejecting = null;
  let editing = null;
  let canPublish = false;
  const covers = new Map();
  const expanded = new Set();
  const coverObserver = new IntersectionObserver(entries => {
    for (const {target,isIntersecting} of entries) if (isIntersecting) {
      coverObserver.unobserve(target);
      showCover(target.previousElementSibling,target.dataset.event);
    }
  },{rootMargin:'150px'});

  function el(tag, text, className) {
    const result = document.createElement(tag);
    if (text != null) result.textContent = text;
    if (className) result.className = className;
    return result;
  }

  function button(text, callback, className = '') {
    const result = el('button',text,'gatherings-button ' + className);
    result.type='button';
    result.addEventListener('click',callback);
    return result;
  }

  function avatar(profile) {
    const img = el('img');
    const url = profile.avatar_url;
    img.src = typeof url === 'string' && url.startsWith(
      'https://pbwgvyhchpzmgqjyqxzv.supabase.co/storage/v1/object/public/ws-avatars/'
    ) ? url : fallback;
    img.alt = '';
    img.addEventListener('error',()=>{img.src=fallback;},{once:true});
    return img;
  }

  function identity(profile) {
    const row = el('div',null,'gathering-identity');
    const copy = el('div',null,'gathering-identity-name');
    copy.append(el('strong',profile.nickname));
    const badges = el('span');
    window.PoliceRoleUI?.renderBadges(badges,profile);
    copy.append(badges);
    row.append(avatar(profile),copy);
    return row;
  }

  async function showCover(img,id) {
    try {
      if (!covers.has(id)) covers.set(id,PolicePublicData.gatherings('cover',id).then(data=>data.cover).catch(e=>{
        covers.delete(id); throw e;
      }));
      const pic = await covers.get(id);
      if (img.isConnected && pic) {
        img.src = 'data:image/webp;base64,'+pic;
        img.hidden = false;
      }
    } catch { /* The gathering description remains readable if its cover is unavailable. */ }
  }

  function needsSession() {
    if (PoliceSession.get()) return false;
    $('openLogin').click();
    return true;
  }

  function participantPanel(item, card) {
    const footer = el('footer',null,'gathering-footer');
    const side = el('div',null,'gathering-participant-side');
    const summary = el('div',null,'gathering-participant-summary');
    const faces = el('div',null,'gathering-faces');
    for (const member of item.participants) {
      const img = avatar(member);
      img.title = member.nickname;
      img.alt = member.nickname;
      faces.append(img);
    }
    summary.append(faces,el('span','Участники: '+item.participant_count));
    side.append(summary);
    const roster = el('div',null,'gathering-roster');
    roster.hidden = true;
    if (item.participant_count > 5) {
      const expand = button('Раскрыть список участников…',()=>{
        if (expanded.has(item.id)) {
          expanded.delete(item.id);
          roster.hidden=true;
          expand.textContent='Раскрыть список участников…';
          expand.setAttribute('aria-expanded','false');
        } else {
          expanded.add(item.id);
          showRoster();
        }
      },'gathering-text-button');
      expand.setAttribute('aria-expanded','false');
      side.append(expand);
      async function showRoster() {
        roster.hidden = false;
        expand.textContent = 'Скрыть список участников';
        expand.setAttribute('aria-expanded','true');
        roster.textContent = 'Загружаем участников…';
        const rows = el('div',null,'gathering-roster-rows');
        let start = 0;
        async function loadPage() {
          try {
            const result = await PolicePublicData.gatherings('participants',item.id,start);
            if (!expanded.has(item.id) || !roster.isConnected) return;
            const batch = result.items.slice(0,100);
            rows.append(...batch.map(identity));
            start += batch.length;
            roster.replaceChildren(rows);
            if (result.items.length > 100) {
              const next = button('Показать ещё',()=>{next.disabled=true; void loadPage();});
              roster.append(next);
            }
          } catch (e) { roster.textContent = e.message; }
        }
        await loadPage();
      }
      if (expanded.has(item.id)) queueMicrotask(showRoster);
    }
    const action = button(item.joined ? 'Отозвать участие' : '+ Принять участие',async()=>{
      if (needsSession()) return;
      action.disabled=true;
      status.textContent='';
      try {
        await PolicePublicData.writeGathering(item.joined?'leave':'join',{id:item.id});
        const {items} = await PolicePublicData.gatherings('event',item.id);
        if (card.isConnected && items[0]) card.replaceWith(eventCard(items[0]));
        status.textContent = item.joined ? 'Участие отозвано.' : 'Вы записаны на сбор.';
      } catch (e) { status.textContent=e.message; }
      finally { action.disabled=false; }
    },item.joined?'':'primary');
    footer.append(side,action);
    return [footer,roster];
  }

  function eventCard(item) {
    const card = el('article',null,'gathering-card');
    card.id='event-'+item.id;
    const heading = el('h2',item.title);
    card.append(identity(item.organizer),heading);
    const schedule = dates.format(new Date(item.starts_at)) + (item.ends_at ? ' — '+dates.format(new Date(item.ends_at)) : '');
    card.append(el('p',schedule+' МСК','gathering-schedule'),el('p',item.description,'gathering-description'));
    if (item.has_cover) {
      const img = el('img',null,'gathering-cover');
      img.alt='Иллюстрация к сбору';
      img.hidden=true;
      card.append(img);
      const marker = el('span',null,'gathering-cover-marker');
      marker.dataset.event=item.id;
      card.append(marker);
      queueMicrotask(()=>{if(marker.isConnected)coverObserver.observe(marker);});
    }
    if (view === 'mine' || view === 'review') {
      const label=el('p',states[item.state],'gathering-state');
      label.dataset.state=item.state;
      card.append(label);
      if (item.reason) card.append(el('p','Причина отказа: '+item.reason,'gathering-reason'));
    }
    if (item.can_edit || item.can_delete) {
      const actions=el('div',null,'gathering-review-actions');
      if (item.can_edit) actions.append(button('Редактировать',()=>openForm(item)));
      if (item.can_delete) {
        const remove=button('Удалить',async()=>{
          if (!confirm('Удалить сбор «'+item.title+'»?')) return;
          remove.disabled=true;
          try {
            await PolicePublicData.writeGathering('delete',{id:item.id,revision:item.revision});
            if (eventId===item.id) {
              eventId=null;
              history.replaceState(null,'','gatherings.html');
            }
            await load();
            status.textContent='Сбор удалён.';
          } catch(e) { status.textContent=e.message; }
          finally { remove.disabled=false; }
        },'danger');
        actions.append(remove);
      }
      card.append(actions);
    }
    if (view === 'review' && !reviewTab.hidden && item.state === 'pending') {
      const actions=el('div',null,'gathering-review-actions');
      const approve=button('Утвердить',async()=>{
        approve.disabled=true;
        try {
          await PolicePublicData.writeGathering('approve',{id:item.id,revision:item.revision});
          await load();
          status.textContent='Сбор опубликован.';
        } catch(e) { status.textContent=e.message; }
        finally { approve.disabled=false; }
      },'primary');
      actions.append(approve);
      if (item.can_reject !== false) actions.append(button('Отказать',()=>{
        rejecting={id:item.id,revision:item.revision};
        rejectForm.reset();
        $('gatheringRejectError').textContent='';
        rejectDialog.showModal();
      },'danger'));
      card.append(actions);
    }
    if (item.state==='approved' && view==='feed') card.append(...participantPanel(item,card));
    return card;
  }

  async function load(append=false) {
    const current = ++revision;
    const token = PoliceSession.get();
    if (!append) {
      offset=0;
      coverObserver.disconnect();
      list.replaceChildren();
    }
    more.hidden = true;
    status.textContent = 'Загружаем сборы…';
    if (!token) {
      createButton.hidden=true;
      reviewTab.hidden=true;
      canPublish=false;
      status.textContent = 'Войдите на сайт, чтобы открыть сборы.';
      return;
    }
    try {
      const data = await PolicePublicData.gatherings(view,null,offset);
      if (current !== revision) return;
      createButton.hidden = !data.can_create;
      canPublish = data.can_publish === true;
      reviewTab.hidden = !data.can_review;
      let pinned;
      if (!append && eventId && !data.items.some(item=>item.id===eventId)) {
        try {
          const event = await PolicePublicData.gatherings('event',eventId);
          const item = event.items[0];
          if (item && (view === 'feed' && item.state === 'approved' || view === 'mine' && item.is_mine)) pinned = item;
        } catch (e) {
          if (e.status!==404) throw e;
        }
      }
      if (current !== revision) return;
      const batch = data.items.slice(0,pageSize);
      const rendered = pinned ? [pinned,...batch] : batch;
      const existing = new Set([...list.children].map(node=>node.id));
      list.append(...rendered.filter(item=>!existing.has('event-'+item.id)).map(eventCard));
      offset += batch.length;
      more.hidden = data.items.length <= pageSize;
      status.textContent = list.childElementCount ? '' :
        ({feed:'Утверждённых сборов пока нет.',mine:'У вас пока нет заявок.',review:'Заявок на рассмотрении нет.'})[view];
      if (!append && eventId) requestAnimationFrame(()=>$('event-'+eventId)?.scrollIntoView({block:'center'}));
    } catch(e) {
      if (current === revision) status.textContent=e.message;
    }
  }

  function select(next) {
    view = next;
    for(const tab of document.querySelectorAll('[data-gathering-view]'))
      tab.setAttribute('aria-pressed',String(tab.dataset.gatheringView===view));
  }
  for(const tab of document.querySelectorAll('[data-gathering-view]')) tab.addEventListener('click',()=>{
    if (tab.dataset.gatheringView==='mine' && needsSession()) return;
    eventId=null;
    history.replaceState(null,'','gatherings.html');
    select(tab.dataset.gatheringView);
    void load();
  });
  more.addEventListener('click',()=>load(true));
  function moscowTime(value) {
    return value ? new Date(Date.parse(value)+3*60*60*1000).toISOString().slice(0,16) : '';
  }

  function openForm(item = null) {
    if (needsSession()) return;
    form.reset();
    editing=item;
    cover=undefined;
    const revision=++coverRevision;
    const preview=$('gatheringPreview');
    preview.hidden=true;
    removeCover.hidden=!item?.has_cover;
    $('gatheringFormError').textContent='';
    $('gatheringFormTitle').textContent=item?'Редактирование сбора':'Новый сбор';
    submit.textContent=item?'Сохранить':canPublish?'Опубликовать сбор':'Отправить на рассмотрение';
    if (item) {
      inputs.title.value=item.title;
      inputs.description.value=item.description;
      inputs.start.value=moscowTime(item.starts_at);
      inputs.period.checked=Boolean(item.ends_at);
      inputs.end.value=moscowTime(item.ends_at);
      if (item.has_cover) {
        void PolicePublicData.gatherings('cover',item.id).then(data=>{
          if (revision===coverRevision && data.cover) {
            preview.src='data:image/webp;base64,'+data.cover;
            preview.hidden=false;
          }
        }).catch(()=>{});
      }
    }
    syncPeriod();
    formDialog.showModal();
  }

  createButton.addEventListener('click',()=>openForm());
  removeCover.addEventListener('click',()=>{
    coverRevision++;
    cover=null;
    inputs.cover.value='';
    $('gatheringPreview').hidden=true;
    removeCover.hidden=true;
    submit.disabled=false;
  });

  const inputs=form.elements;
  const submit=form.querySelector('[type=submit]');
  function syncPeriod() {
    $('gatheringEndLabel').hidden = inputs.end.disabled = !inputs.period.checked;
    inputs.end.required=inputs.period.checked;
    inputs.end.min=inputs.start.value;
  }
  inputs.period.addEventListener('change',syncPeriod);
  inputs.start.addEventListener('change',syncPeriod);

  inputs.cover.addEventListener('change',async()=>{
    const image = inputs.cover.files[0];
    if (!image) return;
    const selected = ++coverRevision;
    cover=undefined;
    $('gatheringPreview').hidden=true;
    $('gatheringFormError').textContent='';
    submit.disabled=true;
    try {
      const encoded = await PoliceNewsCover(image,{maxBytes:300000,maxSide:1600});
      if (selected!==coverRevision) return;
      cover=encoded;
      const preview=$('gatheringPreview');
      preview.src='data:image/webp;base64,'+cover;
      preview.hidden=false;
      removeCover.hidden=false;
    } catch(e) {
      if(selected===coverRevision){
        inputs.cover.value='';
        $('gatheringFormError').textContent=e.message;
      }
    } finally { if(selected===coverRevision)submit.disabled=false; }
  });

  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if (saving || submit.disabled) return;
    saving = submit.disabled = true;
    $('gatheringFormError').textContent='';
    try {
      const item=editing;
      const result=await PolicePublicData.writeGathering(item?'edit':'submit',{
        ...(item?{id:item.id,revision:item.revision}:{}),
        title:inputs.title.value,description:inputs.description.value,
        starts_at:inputs.start.value+'+03:00',
        ends_at:inputs.period.checked ? inputs.end.value+'+03:00' : null,
        ...(cover!==undefined?{cover}:{})
      });
      if (item) covers.delete(item.id);
      formDialog.close();
      const published = result.state === 'approved';
      const needsReview = result.state === 'pending' && item?.is_mine && reviewTab.hidden;
      eventId = !item && published ? result.id : null;
      if (!item) select(published?'feed':'mine');
      else if (needsReview) select('mine');
      await load();
      status.textContent = item
        ? (needsReview?'Изменения отправлены на рассмотрение.':'Изменения сохранены.')
        : (published?'Сбор опубликован.':'Заявка отправлена на рассмотрение.');
    } catch(e) { $('gatheringFormError').textContent=e.message; }
    finally { saving = submit.disabled = false; }
  });
  rejectForm.addEventListener('submit',async event=>{
    event.preventDefault();
    if(!rejecting || event.submitter.disabled)return;
    const control=event.submitter;
    control.disabled=true;
    $('gatheringRejectError').textContent='';
    try {
      await PolicePublicData.writeGathering('reject',{...rejecting,reason:rejectForm.elements.reason.value.trim()});
      rejectDialog.close();
      await load();
      status.textContent='Отказ сохранён. Автор получит уведомление.';
    } catch(e) { $('gatheringRejectError').textContent=e.message; }
    finally { control.disabled=false; }
  });
  for(const dialog of [formDialog,rejectDialog]) {
    dialog.querySelector('[data-close]').addEventListener('click',()=>{
      if(!saving && !dialog.querySelector('[type=submit]').disabled) dialog.close();
    });
    dialog.addEventListener('cancel',event=>{if(saving || rejectDialog.querySelector('[type=submit]').disabled)event.preventDefault();});
  }
  formDialog.addEventListener('close',()=>{coverRevision++;submit.disabled=false;});
  window.addEventListener('pd-session-changed',()=>{
    covers.clear();
    expanded.clear();
    if (!PoliceSession.get()) {
      select('feed');
      formDialog.close();
      rejectDialog.close();
    }
    void load();
  });
  select(view);
  void load();
})();
