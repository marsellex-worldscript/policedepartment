(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const number = new Intl.NumberFormat('ru-RU');
  const shortDate = new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',day:'numeric',month:'short'});
  const views = ['tasks','rewards','inventory','cases','ranking'];
  const artworkNames = new Set(['patrol','detention','assignment','shield','medal','cash','base-case','premium-case']);
  const root = 'https://police-api-b2y4.onrender.com/api/portal/battle-pass/';
  const signIn = '<a class="button" href="index.html">На сайт полиции</a>';
  const escape = value => String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const tokenQuantity = new Intl.PluralRules('ru-RU');
  const money = value => number.format(value)+' '+({one:'жетон',few:'жетона',many:'жетонов',other:'жетона'}[tokenQuantity.select(value)]);
  const empty = message => `<p class="empty">${escape(message)}</p>`;
  const token = () => window.PoliceSession?.get();
  const statusText = {pending:'На проверке',approved:'Выполнено',rejected:'Отклонено',available:'Доступно',done:'Получено',locked:'Закрыто',premium:'Премиум'};
  const taskCard=window.PoliceBattlePassTaskCard;
  const taskTime=new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
  const ranges = [1,26,51,76];
  const pendingOpens = new Map();
  let activeView;
  let dashboard;
  let rankRows=[];
  let rankRequest=0;
  let range=1;
  let inventoryFilter='all';
  let caseFilter='all';
  let loading=false;
  let saving=false;
  let toastTimer;
  let justOpened;
  let transitionReload=0;
  const tasksOpen=()=>!(Date.now()<Date.parse(dashboard?.season?.tasks_from)||Date.now()>=Date.parse(dashboard?.season?.tasks_until));

  function artwork(name){
    const src=artworkNames.has(name)?name:'shield';
    return `<img src="battle-pass-assets/${src}.webp" alt="" width="90" height="90" loading="lazy">`;
  }

  function pill(state,label=statusText[state]){
    return `<span class="status ${escape(state)}">${escape(label)}</span>`;
  }

  function options(container,values,selected,onChange){
    $(container).replaceChildren(...values.map(([key,label])=>{
      const button=document.createElement('button');
      button.type='button';
      button.textContent=label;
      button.setAttribute('aria-pressed',String(key===selected));
      button.addEventListener('click',()=>{
        for(const item of button.parentElement.children)item.setAttribute('aria-pressed',String(item===button));
        onChange(key);
      });
      return button;
    }));
  }

  function message(text,retry=false){
    $('page-message').textContent=text;
    $('page-message').hidden=!text;
    $('retry-load').hidden=!retry;
  }

  function announce(text){
    clearTimeout(toastTimer);
    $('pass-toast').textContent=text;
    $('pass-toast').hidden=false;
    toastTimer=setTimeout(()=>{$('pass-toast').hidden=true;},4200);
  }

  function duration(until){
    const minutes=Math.max(0,Math.ceil((Date.parse(until)-Date.now())/60000));
    if(minutes>=1440)return `${Math.floor(minutes/1440)} д ${Math.floor((minutes%1440)/60)} ч`;
    if(minutes>=60)return `${Math.floor(minutes/60)} ч ${minutes%60} мин`;
    return `${minutes} мин`;
  }

  function tick(){
    const season=dashboard?.season;
    const player=dashboard?.profile;
    if(!season)return;
    $('season-counter').textContent='До конца · '+duration(season.ends_at);
    const mayReroll=!player?.reroll_at||Date.parse(player.reroll_at)<=Date.now();
    $('reroll-info').hidden=!player||!tasksOpen();
    $('reroll-info').textContent=mayReroll?'Перевыбор доступен':'Перевыбор через '+duration(player.reroll_at);
    for(const button of document.querySelectorAll('[data-action="reroll"]'))button.disabled=!mayReroll||saving||!tasksOpen();
    const next=Math.min(Date.parse(dashboard.refresh_at),Date.parse(season.ends_at),Date.parse(dashboard.task_refresh_at)||Infinity);
    if(Date.now()>=next&&transitionReload!==next&&!saving){
      transitionReload=next;
      refresh();
    }
  }

  function drawProfile(){
    const {season,profile}=dashboard;
    $('season-card').hidden=!season;
    $('season-counter').hidden=!season;
    $('wallet').hidden=!season||!profile;
    if(!season)return;
    $('wallet').textContent=profile?money(profile.coins):'';
    $('season-title').textContent=season.title;
    $('player-title').textContent=profile?.nickname||'Твой боевой пропуск';
    const avatar=$('player-avatar');
    avatar.src=profile?.avatar_url||'png_police_site/profile.png';
    $('player-level').textContent=profile?`Уровень ${profile.level}`:'Войди через сайт полиции';
    const full=profile?.level>=season.max_level;
    const xp=profile?(full?season.xp_per_level:profile.xp%season.xp_per_level):0;
    $('player-xp').textContent=profile?(full?'Максимальный уровень':`${number.format(xp)} / ${number.format(season.xp_per_level)} XP`):'';
    $('pass-progress').max=season.xp_per_level;
    $('pass-progress').value=xp;
    $('pass-progress').hidden=!profile;
    $('player-completed').textContent=profile?`Заданий выполнено: ${profile.completed}`:'';
    const premium=$('premium-button');
    premium.dataset.action='premium';
    premium.textContent=profile?.premium?'Премиум открыт':money(season.premium_cost)+' · открыть';
    premium.disabled=Boolean(profile?.premium);
  }

  function drawTasks(){
    const {tasks,profile,season}=dashboard;
    const windowStatus=$('task-window-status');
    const open=tasksOpen();
    windowStatus.hidden=open;
    if(!open)windowStatus.textContent=Date.now()<Date.parse(season.tasks_from)
      ?'Приём заданий начнётся '+taskTime.format(new Date(season.tasks_from))+' МСК.'
      :'Приём заданий завершён.';
    $('task-list').innerHTML=tasks.length?tasks.map((task,index)=>{
      const canSubmit=!task.status||task.status==='rejected';
      const illustration=taskCard.art(task.art);
      return `<article class="task bp-task-card ${escape(task.status||'open')}"
        data-task-art="${illustration}" style="--task-order:${index%7}">
        <div class="task-top">
        ${taskCard.badge(task.difficulty)}
        ${task.status?pill(task.status):''}
        ${profile&&open&&!task.status?`<button type="button" class="button reroll" data-action="reroll" data-id="${task.slot}"
          title="Заменить задание" aria-label="Заменить задание: ${escape(task.title)}">↻</button>`:''}</div>
        ${taskCard.content(task)}
        <footer>${taskCard.xp(task.xp)}
          ${open&&canSubmit?(profile?`<button class="button" type="button" data-action="submit" data-id="${task.slot}">Прикрепить</button>`:signIn):''}</footer>
      </article>`;
    }).join(''):empty(season?'Сегодня нет доступных заданий.':'Задания появятся с началом сезона.');
  }

  function rewardState(reward){
    const profile=dashboard.profile;
    if(reward.claimed_at)return 'done';
    if(reward.track==='premium'&&!profile?.premium)return 'premium';
    return profile&&reward.level<=profile.level?'available':'locked';
  }

  function rewardButton(reward){
    return `<button class="button" type="button" data-action="claim" data-id="${reward.id}">Забрать</button>`;
  }

  function drawRewards(){
    const onlyAvailable=$('available-only').checked;
    $('jump-level').disabled=!dashboard.profile;
    $('reward-tracks').innerHTML=[['base','Базовая'],['premium','Премиум']].map(([track,title])=>{
      const all=dashboard.rewards.filter(reward=>reward.track===track);
      const cards=all.filter(reward=>reward.level>=range&&reward.level<range+25&&(!onlyAvailable||rewardState(reward)==='available'));
      const available=all.filter(reward=>rewardState(reward)==='available').length;
      return `<section class="track ${track}">
        <div class="track-label"><h3 data-pass-icon="${track==='premium'?'crown':'medal'}">${title}</h3><p class="muted">Доступно: ${available}</p>
          <a class="button" href="#inventory">В инвентарь</a></div>
        ${cards.length?`<div class="track-scroll" tabindex="0" role="region" aria-label="${title}">
          ${cards.map(reward=>{
            const state=rewardState(reward);
            return `<article class="level-card${reward.level===dashboard.profile?.level?' current':''}" data-level="${reward.level}">
              <strong>Уровень ${reward.level}</strong>${artwork(reward.level%10===0?(track==='base'?'shield':'medal'):'cash')}
              <small data-pass-icon="coins">${money(reward.coins)}</small>${state==='available'?rewardButton(reward):pill(state)}
            </article>`;
          }).join('')}</div>`:empty('Доступных наград в этом диапазоне нет.')}
      </section>`;
    }).join('');
  }

  function drawInventory(){
    if(!dashboard.profile){
      $('inventory-list').innerHTML=signIn;
      return;
    }
    const items=dashboard.rewards.filter(reward=>{
      const state=rewardState(reward);
      return ['done','available'].includes(state)&&(inventoryFilter==='all'||state===inventoryFilter);
    });
    $('inventory-list').innerHTML=items.length?items.map(reward=>{
      const state=rewardState(reward);
      return `<article class="item-row">${artwork('cash')}<div class="item-info">
        <strong>${money(reward.coins)}</strong><br><small>Уровень ${reward.level} · ${reward.track==='base'?'Базовая':'Премиум'}</small>
        </div>${state==='available'?rewardButton(reward):pill(state)}</article>`;
    }).join(''):empty('В этом разделе пока пусто.');
  }

  function drawCases(){
    $('case-grid').innerHTML=dashboard.cases.length?dashboard.cases.map(entry=>`<article class="panel case-card">${artwork(entry.art)}
      <h3>${escape(entry.title)}</h3>
      <div class="case-buttons"><button class="button" type="button" data-action="case-detail" data-id="${entry.id}">Содержимое</button>
      <button class="button gold" type="button" data-action="open" data-pass-icon="coins" data-id="${entry.id}">${money(entry.cost)}</button></div>
      </article>`).join(''):empty('Кейсы появятся с началом сезона.');
    if(!dashboard.profile){
      $('case-history').innerHTML=signIn;
      return;
    }
    const history=dashboard.openings.filter(row=>caseFilter==='all'||Boolean(row.choice)===(caseFilter==='done'));
    $('case-history').innerHTML=history.length?history.map(row=>{
      const entry=dashboard.cases.find(item=>item.id===row.case_id);
      const choice=row.choice==='xp'?number.format(row.xp)+' XP':money(row.coins);
      return `<article class="item-row${row.id===justOpened?' just-opened':''}">${artwork(entry?.art||'base-case')}<div class="item-info">
        <strong>${escape(row.choice?choice:'Выбери награду')}</strong>
        <br><small>${escape(entry?.title||'Кейс')} · ${shortDate.format(new Date(row.opened_at))}</small></div>
        ${row.choice?pill('done'):`<button class="button" type="button" data-action="choose" data-id="${escape(row.id)}">Выбрать</button>`}
        </article>`;
    }).join(''):empty('В этом разделе пока нет открытий.');
  }

  function drawRanking(){
    const query=$('ranking-search').value.trim().toLocaleLowerCase('ru');
    $('podium').innerHTML=rankRows.slice(0,3).map((person,index)=>`<article class="panel podium-card">
      ${artwork(index===0?'medal':'shield')}<strong>${person.place} · ${escape(person.nickname)}</strong>
      <p>Уровень ${person.level} · ${number.format(person.xp)} XP</p></article>`).join('');
    const rows=rankRows.filter(person=>person.nickname.toLocaleLowerCase('ru').includes(query));
    $('ranking-list').innerHTML=rows.length?rows.map(person=>`<tr${person.mine?' class="my-place"':''}>
      <td>${person.place}</td><th scope="row">${escape(person.nickname)}${person.mine?' <small>Ты</small>':''}</th>
      <td>${person.level}</td><td>${number.format(person.xp)}</td><td>${person.completed}</td>
      <td>${person.premium?'Премиум':'Базовая'}</td></tr>`).join(''):
      `<tr><td colspan="6" class="empty">${query?'Участники не найдены.':'Рейтинг пока пуст.'}</td></tr>`;
  }

  async function loadRanking(){
    if(!dashboard)return;
    const request=++rankRequest;
    const season=Number($('ranking-season').value)||null;
    $('podium').replaceChildren();
    $('ranking-list').innerHTML='<tr><td colspan="6">Загружаем рейтинг…</td></tr>';
    try{
      const data=await window.PolicePublicData.battlePass('ranking',season);
      if(request!==rankRequest)return;
      rankRows=data.items;
      drawRanking();
    }catch(error){
      if(request===rankRequest)$('ranking-list').innerHTML=`<tr><td colspan="6">${escape(error.message)}</td></tr>`;
    }
  }

  function navigate(){
    const hash=location.hash.slice(1);
    const view=views.includes(hash)?hash:'tasks';
    const section=['cases','ranking'].includes(view)?view:'pass';
    activeView=view;
    $('pass-tabs').hidden=section!=='pass';
    for(const panel of document.querySelectorAll('[data-panel]'))panel.hidden=panel.dataset.panel!==view;
    for(const link of document.querySelectorAll('[data-pass-nav], [data-pass-view]')){
      const current=link.dataset.passNav?link.dataset.passNav===section:link.dataset.passView===view;
      if(current)link.setAttribute('aria-current','true');
      else link.removeAttribute('aria-current');
    }
    if(view==='ranking')loadRanking();
  }

  async function refresh(){
    if(loading)return false;
    loading=true;
    let session=token();
    if(!dashboard)message('Загружаем сезон…');
    try{
      let data;
      try{data=await window.PolicePublicData.battlePass('dashboard');}
      catch(error){
        if(error.status!==401||!session)throw error;
        if(token()!==session)return false;
        window.PoliceSession.clear();
        session=null;
        data=await window.PolicePublicData.battlePass('dashboard',null,null);
      }
      if(token()!==session)return false;
      dashboard=data;
      document.dispatchEvent(new CustomEvent('pd-bp-clock',{detail:data.season?data.refresh_at:null}));
      message(data.season?'':'Активного сезона пока нет.');
      const selected=$('ranking-season').value;
      $('ranking-season').replaceChildren(...data.seasons.map(season=>{
        const option=document.createElement('option');
        option.value=String(season.id);
        option.textContent=season.title+(season.id===data.season?.id?' · текущий':'');
        return option;
      }));
      if(data.seasons.some(season=>String(season.id)===selected))$('ranking-season').value=selected;
      drawProfile();
      drawTasks();
      drawRewards();
      drawInventory();
      drawCases();
      tick();
      if(activeView==='ranking')loadRanking();
      return true;
    }catch(error){
      message(error.message,true);
      return false;
    }finally{
      loading=false;
      if(token()!==session){dashboard=null;refresh();}
    }
  }

  function dialog(title,body,submit){
    $('detail-title').textContent=title;
    $('detail-status').textContent='';
    $('detail-body').innerHTML=body;
    const form=$('detail-body').querySelector('form');
    if(form&&submit)form.addEventListener('submit',event=>{
      event.preventDefault();
      submit(new FormData(form),event.submitter);
    });
    $('detail-dialog').showModal();
  }

  async function write(action,input,button){
    const session=token();
    if(!session||saving||!dashboard?.season)return;
    saving=true;
    if(button)button.disabled=true;
    const status=$('detail-status');
    status.textContent='Сохраняем…';
    try{
      const response=await fetch(root+action,{method:'POST',
        headers:{Authorization:'Bearer '+session,'Content-Type':'application/json'},
        body:JSON.stringify({season:dashboard.season.id,...input}),signal:AbortSignal.timeout(25000)});
      const result=await response.json().catch(()=>({}));
      if(!response.ok||!result.ok)throw Error(result.error||'Не удалось сохранить');
      if(action==='open'){
        justOpened=input.request;
        pendingOpens.delete(input.id);
      }
      if($('detail-dialog').open)$('detail-dialog').close();
      announce(action==='submit'?'Задание отправлено на проверку':'Готово');
      document.dispatchEvent(new Event('pd-bp-confirmed'));
      await refresh();
    }catch(error){
      if($('detail-dialog').open)status.textContent=error.message;
      else announce(error.message);
    }finally{
      saving=false;
      if(button?.isConnected)button.disabled=false;
      tick();
    }
  }

  function confirmAction(title,text,label,callback){
    dialog(title,`<form class="action-form"><p>${escape(text)}</p><button class="button gold" type="submit">${escape(label)}</button></form>`,
      (_,button)=>callback(button));
  }

  document.querySelector('main').addEventListener('click',event=>{
    const button=event.target.closest('button[data-action]');
    if(!button||!dashboard||saving)return;
    const action=button.dataset.action;
    const id=Number(button.dataset.id);
    if(action==='case-detail'){
      const entry=dashboard.cases.find(row=>row.id===id);
      if(entry)dialog(entry.title,`<p class="muted">После открытия можно выбрать одну награду.</p>
        <ul><li>${number.format(entry.min_coins)}–${money(entry.max_coins)} пропуска</li>
        <li>${number.format(entry.min_xp)}–${number.format(entry.max_xp)} XP</li></ul>`);
      return;
    }
    if(!dashboard.profile){
      dialog('Вход через сайт полиции',signIn);
      return;
    }
    if(action==='submit'||action==='reroll'){
      if(!tasksOpen()){announce('Приём заданий закрыт');return;}
      const task=dashboard.tasks.find(row=>row.slot===id);
      if(!task)return;
      const item={slot:id,day:dashboard.day,task:task.task_id};
      if(action==='reroll'){
        confirmAction(task.title,'Замена доступна раз в три часа.','Заменить',submit=>write(action,item,submit));
      }else{
        dialog(task.title,`<form class="action-form">
          <p class="muted">${escape(task.details)}</p>
          <label class="field">Ссылка на доказательства<input type="url" required name="evidence" placeholder="https://…" maxlength="1500" autocomplete="off"></label>
          <button type="submit" class="button">Отправить на проверку</button>
        </form>`,(data,submit)=>write(action,{...item,evidence:data.get('evidence')},submit));
      }
    }else if(action==='claim'){
      write(action,{id},button);
    }else if(action==='premium'){
      confirmAction('Премиум-доступ',`Стоимость — ${money(dashboard.season.premium_cost)} боевого пропуска.`,'Открыть ветку',
        submit=>write(action,{},submit));
    }else if(action==='open'){
      const entry=dashboard.cases.find(row=>row.id===id);
      if(!entry)return;
      confirmAction(entry.title,`Стоимость открытия — ${money(entry.cost)} боевого пропуска.`,'Открыть кейс',submit=>{
        if(!pendingOpens.has(id))pendingOpens.set(id,crypto.randomUUID());
        write(action,{id,request:pendingOpens.get(id)},submit);
      });
    }else if(action==='choose'){
      const row=dashboard.openings.find(item=>item.id===button.dataset.id);
      if(!row||row.choice)return;
      dialog('Выбери награду',`<form class="action-form">
        <label><input type="radio" name="choice" value="coins" required> ${money(row.coins)}</label>
        <label><input type="radio" name="choice" value="xp" required> ${number.format(row.xp)} XP</label>
        <button type="submit" class="button">Забрать</button></form>`,(data,submit)=>write(action,{id:row.id,choice:data.get('choice')},submit));
    }
  });

  function selectRange(start){
    range=start;
    options('level-ranges',ranges.map(value=>[value,`${value}–${value+24}`]),range,selectRange);
    if(dashboard)drawRewards();
  }
  selectRange(range);
  options('inventory-filters',[['all','Все'],['available','Доступны'],['done','Получены']],inventoryFilter,value=>{
    inventoryFilter=value;
    if(dashboard)drawInventory();
  });
  options('case-filters',[['all','Все'],['unclaimed','Не выбраны'],['done','Получены']],caseFilter,value=>{
    caseFilter=value;
    if(dashboard)drawCases();
  });
  $('available-only').addEventListener('change',()=>{if(dashboard)drawRewards();});
  $('jump-level').addEventListener('click',()=>{
    if(!dashboard?.profile)return;
    const level=dashboard.profile.level;
    $('available-only').checked=false;
    selectRange(1+25*Math.floor((level-1)/25));
    for(const track of document.querySelectorAll('.track-scroll')){
      const card=track.querySelector(`[data-level="${level}"]`);
      if(card)track.scrollLeft=card.offsetLeft-track.firstElementChild.offsetLeft;
    }
  });
  $('ranking-search').addEventListener('input',drawRanking);
  $('ranking-season').addEventListener('change',loadRanking);
  $('retry-load').addEventListener('click',refresh);
  window.addEventListener('hashchange',navigate);
  window.addEventListener('pd-session-changed',()=>{if(!loading){dashboard=null;refresh();}});
  window.addEventListener('storage',event=>{
    if(event.key==='pd_site_token'&&!loading){dashboard=null;refresh();}
  });
  setInterval(tick,1000);
  setInterval(()=>{
    if(activeView==='tasks'&&!document.hidden&&!saving&&!$('detail-dialog').open&&
      !$('task-list').contains(document.activeElement))refresh();
  },60000);
  navigate();
  refresh();
})();
