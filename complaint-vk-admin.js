(() => {
  'use strict';
  const form=document.getElementById('complaintVkConfig');
  const details=document.getElementById('complaintVkCallbackSettings');
  const secret=document.getElementById('complaintVkCallbackSecret');
  const status=document.getElementById('complaintVkAdminStatus');
  const reload=document.getElementById('complaintVkReload');
  const submit=form.querySelector('[type=submit]');

  async function update(data) {
    const session=PoliceSession.get();
    submit.disabled=reload.disabled=true;
    try {
      const saved=await PolicePublicData.complaintVkConfig(data);
      if (session!==PoliceSession.get()) return;
      form.elements.group.value=saved.group_id||'';
      form.elements.confirmation.value=saved.confirmation||'';
      form.elements.key.value='';
      form.elements.key.required=!saved.has_key;
      form.elements.key.placeholder=saved.has_key?'Ключ сохранён. Введите новый для замены.':'Ключ с правом «Сообщения сообщества»';
      details.hidden=!saved.has_key;
      secret.value=saved.secret||'';
      status.textContent=saved.verified_at?'Callback API подтверждён. Проверьте, что в VK включено событие «Входящее сообщение».':
        saved.has_key?'Настройки сохранены. Подтвердите адрес сервера в VK.':'Укажите данные сообщества и сохраните ключ.';
    } catch(error) {
      if (session===PoliceSession.get()) status.textContent=error.message;
    } finally { submit.disabled=reload.disabled=false; }
  }

  reload.onclick=()=>update();
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const fields=form.elements;
    void update({group:fields.group.value.trim(),confirmation:fields.confirmation.value.trim(),key:fields.key.value.trim()||null});
    fields.key.value='';
  });
  details.querySelectorAll('[data-vk-copy-button]').forEach(button=>button.addEventListener('click',async()=>{
    const input=button.previousElementSibling.querySelector('input');
    try {
      await navigator.clipboard.writeText(input.value);
      status.textContent=input===secret?'Секрет скопирован.':'Адрес скопирован.';
    } catch {
      if (input===secret) input.type='text';
      input.select();
      status.textContent='Скопируйте выделенный текст.';
    }
  }));
  window.addEventListener('pd-session-changed',()=>{
    form.reset();
    secret.value='';
    secret.type='password';
    details.hidden=true;
    status.textContent='';
  });
  window.PoliceComplaintVkAdmin=Object.freeze({load:()=>update()});
})();
