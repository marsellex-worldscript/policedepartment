(() => {
  'use strict';
  const list=document.getElementById('bpReviewList');
  if(!list)return;
  const status=document.getElementById('bpReviewStatus');
  const reload=document.getElementById('bpReviewRefresh');
  const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const format=new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
  let request;
  let records=[];
  let loading=false;
  const createForm=document.getElementById('bpTaskCreate');
  const createStatus=document.getElementById('bpTaskStatus');
  const taskCatalog=document.getElementById('bpTaskCatalog');
  const taskList=document.getElementById('bpTaskList');
  const taskCount=document.getElementById('bpTaskCount');
  const taskStatus=document.getElementById('bpTaskCatalogStatus');
  const taskReload=document.getElementById('bpTaskReload');
  const editCancel=document.getElementById('bpTaskCancel');
  const taskMode=document.getElementById('bpTaskMode');
  const taskHeading=document.getElementById('bpTaskHeading');
  const taskSave=document.getElementById('bpTaskSave');
  const modeName={base:'Ежедневное · основное',daily:'Ежедневное · ротация',reserve:'Резерв'};
  const card=window.PoliceBattlePassTaskCard;
  const preview=document.getElementById('bpTaskPreview');
  const windowForm=document.getElementById('bpSeasonWindow');
  const windowStatus=document.getElementById('bpWindowStatus');
  const xpForm=document.getElementById('bpXpAdjust');
  const xpStatus=document.getElementById('bpXpStatus');
  const inputTime=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',
    day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  let taskWindow;
  let savingWindow=false;
  let savingXp=false;
  let pendingXp;
  let pendingTask;
  let editingTask;
  let tasks=[];
  let taskRead;
  let savingTask=false;

  const moscowInput=value=>value?inputTime.format(new Date(value)).replace(' ','T'):'';

  function readDates(data,start,end){
    for(const key of [start,end])data[key]=data[key]?new Date(data[key]+':00+03:00').toISOString():null;
    if(data[start]&&data[end]&&data[start]>=data[end])throw Error('Окончание должно быть позже начала.');
    return data;
  }

  function paintCard(row,extras='',actions=''){
    return `<article class="bp-task-card" data-task-art="${card.art(row.art)}" data-disabled="${row.enabled===false}">
      <div>${card.badge(row.difficulty)}</div>
      ${card.content(row)}
      ${extras}
      <footer>${card.xp(row.xp)}${actions}</footer>
    </article>`;
  }

  function drawPreview(){
    const data=Object.fromEntries(new FormData(createForm));
    preview.innerHTML=paintCard({...data,title:data.title?.trim()||'Название задания',
      details:data.details?.trim()||'Условия задания'},'', '<span class="pd-admin-btn pd-admin-ghost bp-preview-action">Прикрепить</span>');
  }
  createForm.addEventListener('input',drawPreview);
  drawPreview();

  function setTaskWindow(window){
    const changed=taskWindow?.id!==window?.id||taskWindow?.revision!==window?.revision;
    taskWindow=window;
    if(changed){
      windowForm.elements.starts_at.value=moscowInput(window?.starts_at);
      windowForm.elements.ends_at.value=moscowInput(window?.ends_at);
    }
    windowForm.querySelector('button').disabled=!window;
    if(!window)windowStatus.textContent='Нет активного сезона.';
  }

  windowForm.addEventListener('submit',async event=>{
    event.preventDefault();
    if(!request||!taskWindow||savingWindow)return;
    savingWindow=true;
    try{
      const data=readDates(Object.fromEntries(new FormData(windowForm)),'starts_at','ends_at');
      await request('/api/portal/battle-pass/task-window','POST',{...data,season:taskWindow.id,revision:taskWindow.revision});
      await refreshAfterWrite();
      windowStatus.textContent='Период сохранён.';
    }catch(error){windowStatus.textContent=error.message;}
    finally{savingWindow=false;}
  });

  xpForm.addEventListener('input',()=>{xpStatus.textContent='';});
  xpForm.addEventListener('submit',async event=>{
    event.preventDefault();
    if(!request||savingXp)return;
    const fields=new FormData(xpForm);
    const login=fields.get('login').trim().toLowerCase();
    const delta=Number(fields.get('direction'))*Number(fields.get('xp'));
    if(!/^[a-z0-9_.-]{3,32}$/.test(login)||!delta){
      xpStatus.textContent='Укажите точный логин и количество XP.';
      return;
    }
    const signature=JSON.stringify({login,delta});
    if(pendingXp?.signature!==signature)pendingXp={signature,id:crypto.randomUUID()};
    savingXp=true;
    const controls=xpForm.querySelectorAll('input,select');
    for(const field of controls)field.disabled=true;
    try{
      const result=await request('/api/portal/battle-pass/adjust-xp','POST',{login,delta,request:pendingXp.id});
      xpStatus.textContent=`Сохранено. У ${login} сейчас ${result.xp.toLocaleString('ru-RU')} XP.`;
      pendingXp=null;
      xpForm.elements.xp.value='';
    }catch(error){xpStatus.textContent=error.message;}
    finally{
      savingXp=false;
      for(const field of controls)field.disabled=false;
    }
  });

  function setEditor(row){
    editingTask=row;
    pendingTask=null;
    createForm.reset();
    taskHeading.textContent=row?'Редактировать задание':'Добавить задание';
    taskSave.textContent=row?'Сохранить изменения':'Добавить задание';
    editCancel.hidden=!row;
    taskMode.hidden=Boolean(row);
    createStatus.textContent='';
    if(row){
      for(const field of ['title','details','difficulty','xp','art']){
        createForm.elements.namedItem(field).value=field==='difficulty'?card.difficultyName(row[field]):row[field];
      }
      for(const field of ['active_from','active_until'])
        createForm.elements.namedItem(field).value=moscowInput(row[field]);
      createForm.elements.namedItem('title').focus();
    }
    drawPreview();
  }

  function refreshTasks(){
    taskRead??=loadTasks().finally(()=>{taskRead=null;});
    return taskRead;
  }

  async function refreshAfterWrite(){
    if(taskRead)await taskRead;
    await refreshTasks();
  }

  async function loadTasks(){
    taskReload.disabled=true;
    taskStatus.textContent='Загружаем задания…';
    try{
      const catalog=await window.PolicePublicData.battlePassCatalog();
      tasks=catalog.items;
      setTaskWindow(catalog.task_window);
      taskCount.textContent=String(tasks.length);
      const groups=new Map();
      for(const row of tasks){
        if(!groups.has(row.season))groups.set(row.season,[]);
        groups.get(row.season).push(row);
      }
      const scroll=taskList.scrollTop;
      taskList.innerHTML=tasks.length?[...groups].map(([season,rows])=>`
        <section><h5>${escape(season)}</h5><div class="bp-admin-grid">
        ${rows.map(row=>{
          const enabled=row.enabled!==false;
          const schedule=(row.active_from||row.active_until)?`<p class="task-meta">${row.active_from?'с '+format.format(new Date(row.active_from))+' ':''}${row.active_until?'до '+format.format(new Date(row.active_until))+' ':''}МСК</p>`:'';
          return paintCard(row,`<div><p class="task-meta">${escape(modeName[row.mode])} · ${enabled?'Включено':'Выключено'}</p>${schedule}</div>`,
            `<div class="bonus-tools">
              <button type="button" class="pd-admin-btn pd-admin-ghost" data-task-action="edit" data-task-id="${escape(row.id)}" aria-label="Редактировать: ${escape(row.title)}">Редактировать</button>
              <button type="button" class="pd-admin-btn pd-admin-ghost" data-task-action="toggle" data-task-id="${escape(row.id)}" aria-label="${enabled?'Выключить':'Включить'}: ${escape(row.title)}">${enabled?'Выключить':'Включить'}</button>
              <button type="button" class="pd-admin-btn pd-admin-danger" data-task-action="delete" data-task-id="${escape(row.id)}" aria-label="Удалить: ${escape(row.title)}">Удалить</button>
            </div>`);
        }).join('')}</div></section>`).join(''):'<p>Заданий пока нет.</p>';
      taskList.scrollTop=scroll;
      taskStatus.textContent='';
    }catch(error){taskStatus.textContent=error.message;}
    finally{taskReload.disabled=false;}
  }

  taskCatalog.addEventListener('toggle',()=>{if(taskCatalog.open)refreshTasks();});
  taskReload.addEventListener('click',refreshTasks);
  editCancel.addEventListener('click',()=>{if(!savingTask)setEditor(null);});

  taskList.addEventListener('click',async event=>{
    const button=event.target.closest('button[data-task-action]');
    if(!button||!request||taskRead||savingTask)return;
    const row=tasks.find(task=>task.id===Number(button.dataset.taskId));
    if(!row)return;
    if(button.dataset.taskAction==='edit'){
      setEditor(row);
      return;
    }
    const deleting=button.dataset.taskAction==='delete';
    if(deleting&&!window.confirm(`Удалить задание «${row.title}»?`))return;
    savingTask=true;
    try{
      const enabled=row.enabled===false;
      const data={id:row.id,revision:row.revision,...(deleting?{}:{enabled})};
      await request('/api/portal/battle-pass/'+(deleting?'delete-task':'toggle-task'),'POST',data);
      if(editingTask?.id===row.id)setEditor(null);
      await refreshAfterWrite();
      if(!taskStatus.textContent)taskStatus.textContent=deleting?'Задание удалено.':enabled?'Задание включено.':'Задание выключено.';
    }catch(error){taskStatus.textContent=error.message;}
    finally{savingTask=false;}
  });

  createForm.addEventListener('submit',async event=>{
    event.preventDefault();
    if(!request||savingTask)return;
    const data=Object.fromEntries(new FormData(createForm));
    data.title=data.title.trim();
    data.details=data.details.trim();
    data.xp=Number(data.xp);
    if(!data.title||!data.details){
      createStatus.textContent='Укажите название и условия задания.';
      return;
    }
    try{readDates(data,'active_from','active_until');}
    catch(error){createStatus.textContent=error.message;return;}
    const editing=editingTask;
    if(editing){
      delete data.mode;
      Object.assign(data,{id:editing.id,revision:editing.revision});
    }else{
      const signature=JSON.stringify(data);
      if(pendingTask?.signature!==signature)pendingTask={signature,id:crypto.randomUUID()};
      data.request=pendingTask.id;
    }
    const fields=createForm.querySelectorAll('input,textarea,select');
    savingTask=true;
    for(const field of fields)field.disabled=true;
    createStatus.textContent='Сохраняем задание…';
    try{
      await request('/api/portal/battle-pass/'+(editing?'update-task':'create-task'),'POST',data);
      setEditor(null);
      createStatus.textContent=editing?'Изменения сохранены.':data.mode==='daily'
        ?'Задание добавлено в ежедневную ротацию.'
        :'Задание добавлено в резерв.';
      if(taskCatalog.open)await refreshAfterWrite();
    }catch(error){createStatus.textContent=error.message;}
    finally{
      savingTask=false;
      for(const field of fields)field.disabled=false;
    }
  });

  function evidence(value){
    try{
      const url=new URL(value);
      if(url.protocol==='https:'&&!url.username&&!url.password)
        return `<a href="${escape(url.href)}" target="_blank" rel="noopener noreferrer">Открыть доказательства ↗</a>`;
    }catch{}
    return 'Ссылка недоступна';
  }

  async function refresh(){
    if(loading)return;
    loading=true;
    reload.disabled=true;
    status.textContent='Загружаем заявки…';
    try{
      records=(await window.PolicePublicData.battlePass('review')).items;
      list.innerHTML=records.length?records.map(row=>`<article class="pd-admin-card">
        <h4>${escape(row.title)}</h4><p>${escape(row.nickname||row.login)} · ${format.format(new Date(row.created_at))} · +${row.xp} XP</p>
        <p>${evidence(row.evidence)}</p>
        <form data-bp-approval="${escape(row.id)}">
          <label>Причина отклонения <input type="text" name="note" maxlength="500" autocomplete="off"></label>
          <div class="bonus-tools">
            <button type="submit" class="pd-admin-btn pd-admin-primary" value="approved">Одобрить</button>
            <button type="submit" class="pd-admin-btn pd-admin-ghost" value="rejected">Отклонить</button>
            <button type="submit" class="pd-admin-btn pd-admin-danger" value="withdrawn">Снять задание</button>
          </div>
        </form></article>`).join(''):'<p>Заявок на проверку пока нет.</p>';
      status.textContent='';
    }catch(error){status.textContent=error.message;}
    finally{loading=false;reload.disabled=false;}
  }

  list.addEventListener('submit',async event=>{
    event.preventDefault();
    const form=event.target;
    const record=records.find(item=>item.id===form.dataset.bpApproval);
    if(!record||!event.submitter||form.dataset.saving||!request)return;
    const choice=event.submitter.value;
    const note=new FormData(form).get('note').trim();
    if(choice==='rejected'&&!note){
      form.elements.note.focus();
      status.textContent='Укажите причину отклонения.';
      return;
    }
    form.dataset.saving='1';
    const buttons=form.querySelectorAll('button');
    for(const button of buttons)button.disabled=true;
    try{
      await request('/api/portal/battle-pass/review','POST',{id:record.id,revision:record.created_at,choice,note:choice==='withdrawn'?'':note});
      await refresh();
      if(choice==='withdrawn'&&!status.textContent)status.textContent='Задание снято.';
    }catch(error){status.textContent=error.message;}
    finally{
      delete form.dataset.saving;
      for(const button of buttons)button.disabled=false;
    }
  });

  reload.addEventListener('click',refresh);
  window.PoliceBattlePassAdmin=Object.freeze({init:client=>{request=client;refresh();refreshTasks();window.PoliceBattlePassPrizes?.init(client);}});
})();
