'use strict';

/* Quests workspace. Reads use the Supabase session RPC and every change goes through Police API. */
window.PoliceQuestWorkspace = function ({me,auth,announce,h,fmt,niceDate,canApply,rewardOptions}) {
  const base='/api/portal/quests/';
  const departments=['LSPD','SFPD','LVPD'];
  const panels={shop:'shopCards',chiefs:'questChiefs',seniors:'questSeniors',
    'senior-exchange':'questSeniorExchange','chief-work':'questChiefWork','leader-exchange':'questLeaderExchange'};
  const resources={shop:'rewards',chiefs:'rankings',seniors:'rankings'};
  const reads=new Map();
  const values=new Map();
  const filters=new Map();
  let active;
  let seniorDept;
  let visualsRead;

  const panel=view=>document.getElementById(panels[view]);
  const empty=message=>`<p class="empty-state">${h(message)}</p>`;
  const score=value=>value==null?'—':fmt(value);
  const accountRow=row=>PoliceQuestAccount.row(row.site_user)||h(row.nickname);
  const leadership=()=> (values.get('rankings')||[]).filter(row=>row.track==='leader');
  const managing=()=>me().permissions==='all';
  const seniorEditor=dept=>managing()||(me().role==='leader'&&me().department===dept);
  const canRecordExchange=view=>managing()||(view==='senior-exchange'&&me().role==='leader'&&departments.includes(me().department));
  const moscowToday=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const selectedDepartment=()=>seniorDept||(departments.includes(me().department)?me().department:departments[0]);
  const field=(title,name,value='',attributes='')=>
    `<label class="field">${title}<input name="${name}" value="${h(value)}" ${attributes}></label>`;
  const save=(title='Сохранить')=>`<button class="btn-primary" type="submit">${title}</button>`;
  const table=(headers,rows,kind='')=>`<div class="table-wrap quest-table-wrap" tabindex="0"><table class="history-table ${kind}"><thead><tr>${headers.map(title=>`<th scope="col">${title}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  const ranked=rows=>[...rows].sort((a,b)=>Number(b.balance)-Number(a.balance)||a.nickname.localeCompare(b.nickname,'ru'));
  const timeKey=row=>row.event_date||row.created_at||'';

  function proofEntries(value) {
    if(!value)return [];
    try{
      const data=JSON.parse(value);
      if(Array.isArray(data)&&data.every(entry=>entry&&typeof entry.label==='string'&&typeof entry.url==='string'))return data;
    }catch{}
    return String(value).split(/[\n|]+/).map(x=>x.trim()).filter(Boolean).map((text,index)=>
      text.startsWith('https://')?{label:'Ссылка '+(index+1),url:text}:{label:text,url:''});
  }

  function proof(value) {
    return proofEntries(value).map(({label,url})=>{
      try{
        const parsed=new URL(url);
        if(parsed.protocol==='https:'&&!parsed.username&&!parsed.password)
          return `<a class="text-link" href="${h(parsed.href)}" target="_blank" rel="noopener noreferrer">${h(label)}</a>`;
      }catch{}
      return h(label);
    }).join(', ')||'—';
  }
  function proofRow({label='',url=''}={}){
    return `<div class="quest-proof-row" data-proof-row>
      <input name="proof_label" placeholder="Текст" aria-label="Текст ссылки" value="${h(label)}" maxlength="80">
      <input name="proof_url" placeholder="https://" aria-label="Ссылка на наказание" value="${h(url)}" type="url" maxlength="850">
      <button type="button" class="btn-secondary" data-proof-remove aria-label="Убрать ссылку">×</button></div>`;
  }

  function punishment(value) {
    const label=String(value||'').trim();
    if(!label)return '<span class="quest-muted">Не указано</span>';
    return /^(?:0(?:[.,]0)?(?:\s*\/\s*\d+)?|нет)$/i.test(label)
      ? '<span class="quest-tag quest-tag-clear">Нет</span>'
      : `<span class="quest-tag quest-tag-alert">${h(label)}</span>`;
  }

  async function load(view) {
    active=view;
    if(!panel(view))return;
    if(['chief-work','leader-exchange'].includes(view)&&!window.PoliceSession?.get()){
      panel(view).innerHTML='<p class="empty-state"><a href="entrance.html#login">Войдите</a>, чтобы открыть раздел.</p>';
      return;
    }
    const resource=resources[view]||view;
    const needsRoster=view==='chief-work'||(['senior-exchange','leader-exchange'].includes(view)&&canRecordExchange(view));
    if(values.has(resource)&&(!needsRoster||values.has('rankings'))&&(view!=='chiefs'||values.has('chief-visuals'))){
      render(view);
      return;
    }
    panel(view).innerHTML='<p class="empty-state loading">Загружаем данные</p>';
    try{
      await Promise.all([read(resource),...(needsRoster?[read('rankings')]:[]),...(view==='chiefs'?[readVisuals()]:[])]);
      if(active===view)render(view);
    }catch(error){
      if(active===view)panel(view).innerHTML=`${empty(error.message)}<button class="btn-secondary" data-reload type="button">Повторить</button>`;
    }
  }

  function readVisuals(){
    if(values.has('chief-visuals'))return Promise.resolve();
    visualsRead??=PolicePublicData.leadership()
      .then(rows=>values.set('chief-visuals',new Map(rows.map(row=>[row.slot,row]))))
      .catch(()=>{})
      .finally(()=>{visualsRead=null;});
    return visualsRead;
  }

  function read(resource) {
    if(values.has(resource))return Promise.resolve();
    if(!reads.has(resource)){
      const pending=PolicePublicData.questWorkspace(resource)
        .then(data=>values.set(resource,data.items||[]))
        .finally(()=>reads.delete(resource));
      reads.set(resource,pending);
    }
    return reads.get(resource);
  }

  function rewardForm(track,row){
    return `<details class="quest-edit"><summary>${row?'Ред.':'＋'}</summary>
      <form class="quest-editor" data-action="reward-save" data-track="${track}" data-id="${h(row?.id||'')}">
        ${field('Название','title',row?.title,'maxlength="160" required')}
        ${field('Баллы','cost',row?.cost,'type="number" step="0.01" min="0" max="1000000"')}
        <label class="field">Условия<textarea name="conditions" maxlength="1400">${h(row?.conditions||'')}</textarea></label>
        ${save(row?'Сохранить':'Добавить')}
        ${row?`<button type="button" class="btn-secondary" data-reward-delete="${h(row.id)}">Удалить</button>`:''}
      </form></details>`;
  }
  function exchange(rows) {
    return `<div class="quest-exchange-grid">${[['senior','Старший состав'],['leader','Шефы']].map(([track,title])=>{
      const list=rows.filter(row=>row.audience===track);
      const eligible=canApply()&&me().track===track;
      const cash=row=>['leader_14','senior_14'].includes(row.id);
      const body=list.map(row=>`<tr><td class="reason">${h(cash(row)&&row.title.startsWith('Получение виртуальной валюты')?'Виртуальная валюта · до 1 500 000 $':row.title)}
      ${row.conditions?`<small>${h(row.conditions)}</small>`:''}${managing()?rewardForm(track,row):''}</td>
      <td class="quest-score">${h(cash(row)&&row.cost!=null?fmt(row.cost)+' / 100 000 $':row.cost_label||(row.cost==null?'По согласованию':fmt(row.cost)))}</td>
      ${eligible?`<td>${row.cost==null&&!rewardOptions(row).length?'—':`<button class="btn-secondary" type="button" data-reward="${h(row.id)}">Обменять</button>`}</td>`:''}</tr>`);
      return `<section class="quest-subpanel" data-track="${track}"><div class="quest-section-title"><h3>${title}</h3><span class="tiny-tag">${list.length}</span></div>
        ${body.length?table(['Вариант обмена','Баллы',...(eligible?['Действие']:[])],body,'quest-exchange-table'):empty('Вариантов обмена пока нет.')}${managing()?rewardForm(track):''}</section>`;
    }).join('')}</div>`;
  }

  function edit(row) {
    if(!row.editable)return '';
    const chief=row.track==='leader',black=row.track==='blacklist';
    return `<details class="quest-edit"><summary>Редактировать</summary>

       ${row.site_login?'':`<form class="quest-editor quest-account-bind" data-action="bind-account" data-id="${h(row.id)}">
        ${PoliceQuestAccount.field()}${save('Привязать аккаунт')}</form>`}
      <form class="quest-editor" data-action="member" data-id="${h(row.id)}">
        ${row.site_login?'':field('Игровой ник','nickname',row.nickname,'required minlength="3" maxlength="80"')}
        ${field('Номер аккаунта','account_number',row.account_number,'maxlength="30"')}
        ${black?field('Причина','warnings',row.warnings,'required maxlength="180"'):
          field('Выговоры',chief?'reprimands':'warnings',chief?row.reprimands:row.warnings,'maxlength="180" placeholder="Например, 0/3"')}
        ${chief&&managing()?field('Количество санкций','sanctions',row.sanctions??0,'type="number" min="0" max="3" required'):''}
        ${chief?field('Предупреждения','warnings',row.warnings,'maxlength="180"'):''}
        ${`<fieldset class="quest-proof-fields"><legend>${black?'Ссылки на основание ЧС':'Ссылки на наказания'}</legend><div data-proof-list>
          ${(proofEntries(row.proof).length?proofEntries(row.proof):[{}]).map(proofRow).join('')}</div>
          <button type="button" class="btn-secondary" data-proof-add aria-label="Добавить ссылку">＋</button></fieldset>`}
        ${field('Примечание','note',row.note,'maxlength="500"')}
        ${save()}
      </form>
      ${!black?`<form class="quest-editor" data-action="delete-member" data-id="${h(row.id)}"><button type="submit" class="btn-secondary">Удалить из состава</button></form>`:''}
      ${black?`<form class="quest-editor" data-action="remove-blacklist" data-id="${h(row.id)}">
        <button type="submit" class="btn-secondary">Снять с ЧС</button></form>`:`
        <form class="quest-editor" data-action="adjust" data-id="${h(row.id)}">
          ${field('Изменение баллов','amount','','type="number" step="0.01" min="-100000" max="100000" required')}
          <p class="quest-muted">Введите, на сколько баллов нужно изменить баланс. Для уменьшения укажите число со знаком минус.</p>
          ${chief?field('Причина','reason','','required maxlength="500"'):''}
          ${save('Изменить баллы')}
        </form>`}
    </details>`;
  }

  function chiefs() {
    const editors=managing();
    const rows=departments.map(dept=>{
      const chiefs=leadership().filter(row=>row.department===dept);
      const normalize=value=>String(value||'').trim().toLowerCase().replace(/[\s_]+/g,' ');
      const assigned=values.get('chief-visuals')?.get('leader_'+dept.toLowerCase())?.nickname;
      const mainChief=chiefs.find(row=>normalize(row.nickname)===normalize(assigned));
      const sorted=mainChief?[mainChief,...chiefs.filter(row=>row!==mainChief)]:chiefs;
      return (sorted.length?sorted:[null]).map(chief=>{
        const list=render=>chief?render(chief):'—';
        return `<tr><td><span class="tiny-tag quest-dept-badge" data-department="${dept}">${dept}</span></td><td>${list(accountRow)}</td>
        <td class="quest-score">${list(row=>fmt(row.balance))}</td>
        <td>${list(row=>`<span class="quest-tag ${Number(row.sanctions)>0?'quest-tag-sanction':'quest-tag-clear'}">${h(row.sanctions??0)}/2</span>`)}</td>
        <td>${list(row=>punishment(row.reprimands))}</td>
        <td>${list(row=>punishment(row.warnings))}</td><td>${list(row=>proof(row.proof))}</td>
        ${editors?`<td>${list(edit)}</td>`:''}</tr>`;
      }).join('');
    });
    return table(['PD','Шеф','Баллы','Санкции','Выговоры','Предупреждения','Ссылки',...(editors?['Действия']:[])],rows,'quest-rank-table')+(editors?addLeaderForm():'');
  }

  function addLeaderForm() {
    return `<details class="quest-edit"><summary>＋ Лидер</summary>
      <form class="quest-editor" data-action="add-leader">
        <label class="field">Департамент<select name="department">${departments.map(d=>`<option>${d}</option>`).join('')}</select></label>
        ${PoliceQuestAccount.field()}${save('Добавить')}
      </form></details>`;
  }

  function departmentButtons(selected) {
    return `<div class="quest-dept-switch" aria-label="Департамент">${departments.map(dept=>
      `<button type="button" class="btn-secondary quest-dept-badge" data-department="${dept}" data-dept="${dept}" aria-pressed="${dept===selected}">${dept}</button>`).join('')}</div>`;
  }

  function blacklistForm() {
    return `<details class="quest-edit"><summary>Добавить в ЧС</summary>
      <form class="quest-editor" data-action="add-blacklist">
        ${PoliceQuestAccount.field()}
        ${field('Причина','warnings','','required maxlength="180"')}
        <fieldset class="quest-proof-fields"><legend>Ссылки на основание ЧС</legend><div data-proof-list>${proofRow({})}</div><button type="button" class="btn-secondary" data-proof-add aria-label="Добавить ссылку">＋</button></fieldset>
        ${save('Добавить')}
      </form>
    </details>`;
  }

  function addSeniorForm() {
    return `<details class="quest-edit"><summary>＋ Сотрудник</summary>
      <form class="quest-editor" data-action="add-senior">
        ${PoliceQuestAccount.field()}
        ${save('Добавить')}
      </form></details>`;
  }

  function seniors() {
    const selected=selectedDepartment();
    const rows=(values.get('rankings')||[]).filter(row=>row.department===selected);
    const staff=ranked(rows.filter(row=>row.track==='senior'));
    const blacklist=rows.filter(row=>row.track==='blacklist');
    const editable=seniorEditor(selected);
    const visibleBlacklist=editable||selected===me().department;
    return departmentButtons(selected)+
      (staff.length?table(['#','Сотрудник','Баллы','Выговоры','Доказательства',...(editable?['Действия']:[])],
       staff.map((row,index)=>`<tr><td class="quest-muted">${index+1}</td><td class="who">${accountRow(row)}</td>
        <td class="quest-score">${fmt(row.balance)}</td><td>${punishment(row.warnings)}</td><td>${proof(row.proof)}</td>
        ${editable?`<td>${edit(row)}</td>`:''}</tr>`),'quest-rank-table'):empty('Сотрудников в этом департаменте пока нет.'))+(editable?addSeniorForm():'')+
      (visibleBlacklist?`<section class="quest-blacklist"><div class="quest-section-title"><h3>Чёрный список старшего состава</h3></div>
      ${blacklist.length?table(['Сотрудник','Причина','Ссылки',...(editable?['Действия']:[])],blacklist.map(row=>
        `<tr><td class="who">${accountRow(row)}</td><td class="reason">${h(row.warnings||row.note||'—')}</td><td>${proof(row.proof)}</td>${editable?`<td>${edit(row)}</td>`:''}</tr>`),'quest-rank-table'):
        empty('Чёрный список пуст.')}
      ${editable?blacklistForm():''}</section>`:'');
  }

  function thaw(row) {
    if(!row.freeze)return '—';
    const text=row.thawed?'Разморожено':'Заморожено';
    const classes='quest-tag quest-freeze-state '+(row.thawed?'quest-tag-clear':'quest-tag-frozen');
    if(row.registered&&!row.thawed)return `<a class="${classes}" href="frozen-points.html">${text} ↗</a>`;
    if(!row.editable||row.registered)return `<span class="${classes}">${text}</span>`;
    const title=row.thawed?'Заморозить обратно':'Отметить разморозку';
    return `<label class="quest-thaw ${classes}" title="${title}"><input type="checkbox" data-thaw="${h(row.id)}" aria-label="${title}" ${row.thawed?'checked':''}> ${text}</label>`;
  }

  function chiefWorkForm() {
    const rows=leadership();
    if(!rows.length)return '';
    const today=moscowToday();
    return `<details class="quest-edit quest-work-form"><summary>Добавить начисление</summary>
      <form class="quest-editor" data-action="chief-work">
        <label class="field">Шеф<select required name="member_id">${rows.map(row=>`<option value="${h(row.id)}">${h(row.department)} · ${h(row.nickname)}</option>`).join('')}</select></label>
        ${field('Период с','event_date',today,`type="date" max="${today}" required`)}
        ${field('Период по','period_end',today,`type="date" max="${today}" required`)}
        ${field('Баллы','amount','','type="number" step="0.01" min="0.01" max="100000" required')}
        ${field('Причина','description','','required maxlength="500" placeholder="Отчёт, допзадание или РП-ситуация"')}
        ${save('Начислить')}
      </form></details>`;
  }

  function exchangeForm(view){
    if(!canRecordExchange(view))return '';
    const track=view==='leader-exchange'?'leader':'senior';
    const rows=(values.get('rankings')||[]).filter(row=>row.track===track&&row.id&&
      (managing()||row.department===me().department));
    if(!rows.length)return '';
    const today=moscowToday();
    return `<details class="quest-edit quest-work-form"><summary>Добавить запись обмена</summary>
      <form class="quest-editor" data-action="exchange-entry" data-track="${track}">
        <label class="field">${track==='leader'?'Шеф':'Сотрудник'}<select required name="member_id">
          ${track==='leader'?'<option value="" selected disabled>Выберите шефа</option>':''}
          ${rows.map(row=>`<option value="${h(row.id)}">${h(row.department)} · ${h(row.nickname)}</option>`).join('')}</select></label>
        ${field('Дата','event_date',today,`type="date" max="${today}" required`)}
        ${track==='leader'?field('Сколько баллов списать?','amount','','type="number" step="0.01" min="0.01" max="100000" required'):
          field('Баллы до обмена','before_points','','type="number" step="0.01" min="0" max="1000000000" required')+
          field('Изменение баллов (+/−)','amount','','type="number" step="0.01" min="-1000000" max="1000000" required')}
        ${field('Операция','description','','required maxlength="500"')}
        <p class="quest-muted" ${track==='leader'?'data-exchange-balance aria-live="polite"':''}>${track==='leader'?'Выберите шефа, чтобы увидеть его баланс.':'Баланс после обмена рассчитывается для записи.'}</p>
        ${save('Добавить запись')}
      </form></details>`;
  }

  function editHistory(row,work){
    if(!row.editable||!row.source||!row.id)return '';
    const importedWork=work&&row.source==='legacy';
    return `<details class="quest-edit"><summary aria-label="Редактировать запись">Ред.</summary>
      <form class="quest-editor" data-action="${work?'work-edit':'history-edit'}" data-source="${h(row.source)}" data-id="${h(row.id)}">
        ${field('Игровой ник','nickname',row.nickname,'required maxlength="80"')}
        ${importedWork&&!row.event_date&&row.date_text?`<p class="quest-muted">Период из архива — ${h(row.date_text)}</p>`:''}
        ${field(work?'Период с':'Дата','event_date',row.event_date,`type="date" ${importedWork?'':'required'}`)}
        ${work?field('Период по','period_end',row.period_end||row.event_date,'type="date"'):field('Баллы до обмена','before_points',row.before_points,'type="number" min="0" step="0.01"')}
        ${field('Баллы','amount',row.amount,`type="number" step="0.01" ${importedWork&&row.amount==null?'':'required'}`)}
        ${field('Причина','description',row.description,'required maxlength="500"')}
        ${save()}
      </form></details>`;
  }

  function log(view) {
    const work=view==='chief-work';
    const current=filters.get(view)||{department:'all',query:'',page:1};
    const query=current.query.trim().toLocaleLowerCase('ru');
    const rows=(values.get(view)||[]).filter(row=>(current.department==='all'||current.department===row.department)
      &&(!query||[row.nickname,row.description,row.date_text,niceDate(row.event_date)].some(text=>String(text||'').toLocaleLowerCase('ru').includes(query))))
      .sort((a,b)=>Number(Boolean(b.manual))-Number(Boolean(a.manual))||
        (a.manual&&b.manual?(b.created_at||'').localeCompare(a.created_at||''):timeKey(b).localeCompare(timeKey(a))));
    const size=25,pages=Math.max(1,Math.ceil(rows.length/size));
    current.page=Math.min(pages,current.page);
    filters.set(view,current);
    const slice=rows.slice((current.page-1)*size,current.page*size);
    const editable=managing()||(view==='senior-exchange'&&me().role==='leader');
    const removeHistory=row=>managing()&&row.source&&row.id
      ? `<form data-action="${work?'work-remove':'history-remove'}" data-source="${h(row.source)}" data-id="${h(row.id)}" data-track="${view==='leader-exchange'?'leader':'senior'}">
          <button type="submit" class="btn-secondary">Удалить</button></form>` : '';
    const body=slice.map(row=>`<tr class="${row.thawed&&row.freeze?'quest-thawed-row':''}"><td><span class="tiny-tag quest-dept-badge" data-department="${h(row.department||'')}">${h(row.department||'—')}</span></td>
      <td class="who">${h(row.nickname||'—')}</td>${work?'':`<td>${score(row.before_points)}</td>`}
      <td class="quest-score">${score(row.amount)}</td>${work?'':`<td>${score(row.after_points)}</td>`}
      <td class="reason">${h(row.description||'—')}</td>
      <td>${h(work&&row.date_text?row.date_text:niceDate(row.event_date||row.date_text))}${work&&row.period_end&&row.period_end!==row.event_date?' — '+h(niceDate(row.period_end)):''}</td>${work?'':`<td>${thaw(row)}</td>`}${editable?`<td>${editHistory(row,work)}${removeHistory(row)}</td>`:''}</tr>`);
    return `${work?chiefWorkForm():exchangeForm(view)}
      <div class="quest-log-tools">
        <label class="field">Департамент<select data-log-dept><option value="all">Все PD</option>
          ${departments.map(dept=>`<option ${current.department===dept?'selected':''}>${dept}</option>`).join('')}</select></label>
        <label class="field">Поиск<input type="search" data-log-query maxlength="100" value="${h(current.query)}" placeholder="Ник, причина или дата"></label>
      </div>
      <div data-log-results>${body.length?table(['PD',work?'Шеф':'Сотрудник',...(work?['Баллы']:['До обмена','Обмен','После обмена']),
         work?'Причина':'Операция',work?'Дата / период':'Дата',...(work?[]:['Разморозка']),...(editable?['Действия']:[])],body,'quest-log-table'):empty('Записей пока нет.')}
        ${pages>1?`<div class="pager"><span>Записей: ${rows.length}</span><button type="button" data-page="-1" ${current.page===1?'disabled':''} aria-label="Назад">‹</button><span>${current.page} / ${pages}</span>
        <button type="button" data-page="1" ${current.page===pages?'disabled':''} aria-label="Вперёд">›</button></div>`:''}</div>`;
  }

  function render(view,resultsOnly=false) {
    const output=panel(view);
    const html=view==='shop'?exchange(values.get('rewards')||[]):view==='chiefs'?chiefs():view==='seniors'?seniors():log(view);
    if(resultsOnly){
      const template=document.createElement('template');
      template.innerHTML=html;
      output.querySelector('[data-log-results]').replaceWith(template.content.querySelector('[data-log-results]'));
    }else output.innerHTML=html;
  }

  async function change(control,write,resourcesToRefresh) {
    if(control.disabled)return;
    control.disabled=true;
    announce('Сохраняем…');
    try{
      await write();
    }catch(error){
      if(control.type==='checkbox')control.checked=!control.checked;
      control.disabled=false;
      announce(error.message,true);
      return;
    }
    resourcesToRefresh.forEach(resource=>values.delete(resource));
    announce('Сохранено');
    await load(active);
    if(control.isConnected)control.disabled=false;
  }

  document.querySelector('.content-area').addEventListener('click',event=>{
    if(event.target.closest('[data-reload]'))load(active);
    const add=event.target.closest('[data-proof-add]');
    if(add){
      const list=add.parentElement.querySelector('[data-proof-list]');
      if(list.children.length<10){
        list.insertAdjacentHTML('beforeend',proofRow());
        list.lastElementChild.querySelector('input').focus();
      }else announce('До 10 ссылок на запись.',true);
    }
    event.target.closest('[data-proof-remove]')?.closest('[data-proof-row]').remove();
    const rewardDelete=event.target.closest('[data-reward-delete]');
    if(rewardDelete&&confirm('Удалить пункт обмена?'))
      change(rewardDelete,()=>auth(base+'rewards/'+encodeURIComponent(rewardDelete.dataset.rewardDelete),'DELETE'),['rewards']);
    const dept=event.target.closest('[data-dept]');
    if(dept){seniorDept=dept.dataset.dept;render('seniors');panel('seniors').querySelector('[aria-pressed="true"]')?.focus();}
    const pager=event.target.closest('[data-page]');
    if(pager){filters.get(active).page+=Number(pager.dataset.page);render(active,true);}
  });

  document.querySelector('.content-area').addEventListener('input',event=>{
    const input=event.target;
    if(!input.matches('[data-log-query]'))return;
    Object.assign(filters.get(active),{query:input.value,page:1});
    render(active,true);
  });

  document.querySelector('.content-area').addEventListener('change',event=>{
    const control=event.target;
    if(control.matches('[data-log-dept]')){
      Object.assign(filters.get(active),{department:control.value,page:1});
      render(active,true);
    }
    if(control.matches('[data-thaw]'))
      change(control,()=>PolicePublicData.setQuestExchangeThawed(control.dataset.thaw,control.checked),[active]);
    const chiefExchange=control.closest('[data-action="exchange-entry"][data-track="leader"]');
    if(chiefExchange&&control.name==='member_id'){
      const chief=leadership().find(row=>String(row.id)===control.value);
      chiefExchange.querySelector('[data-exchange-balance]').textContent=chief?'Доступно: '+fmt(chief.balance)+' балл.':'Выберите шефа, чтобы увидеть его баланс.';
    }
  });

  document.querySelector('.content-area').addEventListener('submit',event=>{
    const form=event.target;
    const action=form.dataset.action;
    if(!action)return;
    event.preventDefault();
    const data=Object.fromEntries(new FormData(form));
    const id=form.dataset.id;
    const member=(values.get('rankings')||[]).find(row=>row.id===id);
    const submit=event.submitter||form.querySelector('button');
    if(form.querySelector('[data-proof-list]')){
      data.proof_entries=[...form.querySelectorAll('[data-proof-row]')].map(row=>({
        label:row.querySelector('[name="proof_label"]').value.trim(),url:row.querySelector('[name="proof_url"]').value.trim()
      })).filter(row=>row.label||row.url);
      if(data.proof_entries.some(row=>!row.label)){announce('Добавьте текст для каждой ссылки.',true);return;}
      delete data.proof_label;
      delete data.proof_url;
    }
    if(action==='reward-save'){
      if(!managing())return;
      change(submit,()=>id?PolicePublicData.saveQuestReward(id,data):
        auth(base+'rewards','POST',{...data,audience:form.dataset.track}),['rewards']);
    }else if(['add-senior','add-leader','add-blacklist','bind-account'].includes(action)){
      if(!data.site_login){announce('Выберите зарегистрированного пользователя из поиска.',true);return;}
      const tracks={'add-senior':'senior','add-leader':'leader','add-blacklist':'blacklist'};
      const payload=action==='bind-account'?{member_id:id,site_login:data.site_login}:
        {...data,department:data.department||selectedDepartment(),track:tracks[action]};
      change(submit,()=>PolicePublicData.questRosterAccount('save',payload),['rankings']);
    }else if(action==='work-edit'){
      if(managing())change(submit,()=>PolicePublicData.changeChiefWork('edit',form.dataset.source,id,data),['chief-work']);
    }else if(action==='work-remove'){
      if(managing()&&confirm('Удалить строку из учёта работы? Баланс шефа останется прежним.'))
        change(submit,()=>PolicePublicData.changeChiefWork('delete',form.dataset.source,id),['chief-work']);
    }else if(action==='history-remove'){
      if(managing()&&confirm('Удалить запись из истории обменов? Баланс сотрудника останется прежним.')){
        const view=form.dataset.track+'-exchange';
        change(submit,()=>PolicePublicData.removeQuestExchange(form.dataset.track,form.dataset.source,id),[view]);
      }
    }else if(action==='history-edit'){
      change(submit,()=>auth(base+'history/'+encodeURIComponent(form.dataset.source)+'/'+encodeURIComponent(id),'PUT',data),[active]);
    }else if(action==='delete-member'){
      if(confirm('Удалить сотрудника из состава?'))change(submit,()=>auth(base+'members/'+encodeURIComponent(id),'DELETE'),['rankings']);
    }else if(action==='member'){
      change(submit,()=>auth(base+'members/'+encodeURIComponent(id),'PUT',data),['rankings']);
    }else if(action==='adjust'&&member){
      change(submit,()=>auth(base+'adjust','POST',{...data,member_id:member.id}),['rankings']);
    }else if(action==='remove-blacklist'){
      change(submit,()=>auth(base+'members/'+encodeURIComponent(id),'PUT',{remove_from_blacklist:true}),['rankings']);
    }else if(action==='chief-work'||action==='exchange-entry'){
      const payload=JSON.stringify(data);
      if(form.dataset.payload!==payload){
        form.dataset.payload=payload;
        form.dataset.recordId=crypto.randomUUID();
      }
      if(action==='chief-work'){
        change(submit,()=>auth(base+'chief-work','POST',{...data,id:form.dataset.recordId}),['rankings','chief-work']);
      }else{
        const view=form.dataset.track==='leader'?'leader-exchange':'senior-exchange';
        change(submit,async()=>{
          const entry={...data,id:form.dataset.recordId};
          if(view==='leader-exchange')await PolicePublicData.recordChiefExchange(entry);
          else await auth(base+'exchange','POST',{...entry,track:form.dataset.track});
          filters.delete(view);
        },view==='leader-exchange'?[view,'rankings']:[view]);
      }
    }
  });

  return {load,refreshView:view=>{if(panel(view))load(view);},
    reward:id=>(values.get('rewards')||[]).find(row=>row.id===id)};
};
