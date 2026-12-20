(() => {
  'use strict';
  const panel = document.getElementById('bpPrizeEditor');
  if (!panel) return;
  const root = '/api/portal/battle-pass/';
  const reward = panel.querySelector('#bpRewardForm');
  const box = panel.querySelector('#bpCaseForm');
  const dropList = panel.querySelector('#bpCaseDrops');
  const template = panel.querySelector('#bpDropTemplate');
  const status = panel.querySelector('#bpPrizeStatus');
  const caseSelect = panel.querySelector('#bpPrizeCase');
  const rewardSelect = panel.querySelector('#bpPrizeLevel');
  const uploadTemplate = panel.querySelector('#bpUploadTemplate');
  const defaultColor = '#a8ddff';
  let data;
  let request;

  function option(value,text) {
    return new Option(text,value);
  }
  function setFields(form,record) {
    form.querySelector('[name=title]').value = record?.title || '';
    form.querySelector('[name=text_color]').value = record?.text_color || defaultColor;
    form.querySelector('[name=image_url]').value = record?.image_url || '';
  }
  function readFields(form) {
    return Object.fromEntries(['title','text_color','image_url'].map(key=>[key,form.querySelector(`[name=${key}]`).value]));
  }
  function addDrop(record) {
    const row = template.content.firstElementChild.cloneNode(true);
    const kind = row.querySelector('[name=kind]');
    const amount = row.querySelector('[name=amount]');
    row.querySelector('[data-upload-target]').append(uploadTemplate.content.cloneNode(true));
    setFields(row,record);
    kind.value = record?.kind || 'item';
    amount.value = record?.amount || 1;
    const setKind = () => {
      amount.disabled = kind.value === 'item';
      amount.closest('label').hidden = amount.disabled;
    };
    kind.addEventListener('change',setKind);
    setKind();
    row.querySelector('[name=weight]').value = record?.weight || 10;
    row.querySelector('[data-remove]').addEventListener('click',()=>row.remove());
    dropList.append(row);
  }
  function setReward() {
    const entry = data.rewards.find(row=>row.level===Number(rewardSelect.value));
    setFields(reward,entry);
    reward.elements.coins.value = entry?.coins ?? 0;
    if (entry && !entry.title) reward.elements.title.value = entry.coins+' жетонов';
    reward.elements.enabled.checked = entry?.enabled !== false;
  }
  function setCase() {
    const entry = data.cases.find(row=>row.id===Number(caseSelect.value));
    setFields(box,entry);
    box.elements.cost.value = entry?.cost ?? 150;
    box.elements.enabled.checked = entry?.enabled !== false;
    box.elements.milestone.checked = !!entry && entry.id===data.milestone_case_id;
    dropList.replaceChildren();
    for (const row of entry?.drops || []) addDrop(row);
    panel.querySelector('#bpLegacyCase').hidden = !entry || entry.drops.length>0;
  }
  async function load() {
    const level = Number(rewardSelect.value)||1;
    const id = Number(caseSelect.value)||0;
    data = await request(root+'prizes','POST',{});
    rewardSelect.replaceChildren(...Array.from({length:data.max_level},(_,i)=>{
      const n=i+1;
      const entry=data.rewards.find(row=>row.level===n);
      return option(n,entry?`${n} · ${entry.title||entry.coins+' жетонов'}`:`Уровень ${n}`);
    }));
    rewardSelect.value = String(Math.min(level,data.max_level));
    caseSelect.replaceChildren(option(0,'Новый кейс'),...data.cases.map(row=>option(row.id,row.title)));
    if(data.cases.some(row=>row.id===id))caseSelect.value = String(id);
    setReward();
    setCase();
    reward.hidden=box.hidden=false;
  }
  function save(form,action,read) {
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      const button = event.submitter;
      if(!data||!button||form.dataset.saving||Number(form.dataset.uploading)>0)return;
      form.dataset.saving='1';
      button.disabled=true;
      try {
        const result = await request(root+action,'POST',read());
        if(action==='save-case'&&result.id){
          if(![...caseSelect.options].some(item=>Number(item.value)===result.id))caseSelect.append(option(result.id,''));
          caseSelect.value=String(result.id);
        }
        await load();
        status.textContent='Сохранено.';
      } catch (error) { status.textContent=error.message; }
      finally { delete form.dataset.saving;button.disabled=false; }
    });
  }

  reward.querySelector('[data-upload-target]').append(uploadTemplate.content.cloneNode(true));
  box.querySelector('[data-upload-target]').append(uploadTemplate.content.cloneNode(true));
  rewardSelect.addEventListener('change',setReward);
  caseSelect.addEventListener('change',setCase);
  panel.querySelector('#bpAddDrop').addEventListener('click',()=>{
    if(dropList.children.length<30)addDrop();
  });
  panel.addEventListener('change',async event=>{
    const input = event.target.closest('[data-prize-picture]');
    if(!input?.files?.[0]||!request)return;
    const scope=input.closest('fieldset,form');
    const url=scope.querySelector('[name=image_url]');
    const form=scope.closest('form');
    const submit=form.querySelector('[type=submit]');
    form.dataset.uploading=String(Number(form.dataset.uploading||0)+1);
    input.disabled=submit.disabled=true;
    try {
      const base64=await window.PoliceNewsCover(input.files[0]);
      url.value=(await request(root+'prize-image','POST',{base64})).url;
      status.textContent='Изображение загружено.';
    } catch(error){status.textContent=error.message;}
    finally {
      input.value='';
      input.disabled=false;
      const pending=Number(form.dataset.uploading)-1;
      form.dataset.uploading=String(pending);
      submit.disabled=pending>0||Boolean(form.dataset.saving);
    }
  });
  save(reward,'save-reward',()=>({...readFields(reward),level:Number(rewardSelect.value),
    coins:Number(reward.elements.coins.value),enabled:reward.elements.enabled.checked}));
  save(box,'save-case',()=>({...readFields(box),id:Number(caseSelect.value)||null,cost:Number(box.elements.cost.value),
    enabled:box.elements.enabled.checked,milestone:box.elements.milestone.checked,
    drops:[...dropList.children].map(row=>({...readFields(row),kind:row.querySelector('[name=kind]').value,
      amount:Number(row.querySelector('[name=amount]').value),weight:Number(row.querySelector('[name=weight]').value)}))}));
  panel.addEventListener('toggle',()=>{
    if(!panel.open||!request||data)return;
    load().catch(error=>{status.textContent=error.message;});
  });
  window.PoliceBattlePassPrizes = Object.freeze({init:client=>{
    request=client;
    if(panel.open&&!data)load().catch(error=>{status.textContent=error.message;});
  }});
})();
