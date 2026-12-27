(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const form = get('pdPrimeForm');
  const chooser = get('pdPrimeRole');
  const dept = get('pdPrimeDept');
  const status = get('pdPrimeStatus');
  const stop = get('pdPrimeStop');
  const roles = ['user','officer','senior','leader','swat_commander','fbi_hrt_director','minister','admin'];
  let viewer;
  let current;
  let pending = false;

  const roleName = role => role==='leader' ? 'Лидер' : PoliceRoleUI.meta({role}).title;
  chooser.replaceChildren(...roles.map(role => new Option(roleName(role),role)));
  const scoped = () => ['leader','senior'].includes(chooser.value);
  function updateDept() {
    get('pdPrimeDeptControl').hidden = !scoped();
    dept.disabled = !scoped() || pending;
  }
  function isDeveloper(account) {
    return (account?.base_role ?? account?.role)==='developer';
  }
  function render(account,selected) {
    viewer = account;
    const active = isDeveloper(account) && Boolean(account.prime_role);
    get('pdPrimeActive').hidden = !active;
    if (active) {
      get('pdPrimeActiveForm').append(form);
      get('pdPrimeCurrent').textContent = 'Активная роль — '+roleName(account.prime_role)+(account.department&&account.department!=='ALL'?' · '+account.department:'');
      if (current!==account.prime_role) {
        chooser.value = account.prime_role;
        if (['LSPD','SFPD','LVPD'].includes(account.department)) dept.value = account.department;
      }
    } else {
      get('pdPrimeOwnForm').append(form);
      if (current) chooser.value = 'user';
    }
    current = active ? account.prime_role : null;
    form.hidden = !active && !(isDeveloper(account) && selected?.login===account.login);
    updateDept();
  }
  async function change(role) {
    if (pending || !isDeveloper(viewer)) return;
    pending = true;
    const submit = form.querySelector('button[type=submit]');
    submit.disabled = stop.disabled = chooser.disabled = true;
    updateDept();
    status.textContent = role ? 'Проверяем поддержку PRIME…' : 'Выключаем PRIME…';
    try {
      if (role) {
        const response = await fetch('https://police-api-bqyk.onrender.com/health',{
          cache:'no-store',signal:AbortSignal.timeout(65000)
        });
        if (!response.ok || (await response.json()).features?.prime_roles!==true) {
          throw new Error('Сервер пока не подтвердил поддержку PRIME. Попробуйте ещё раз.');
        }
      }
      await PolicePublicData.setPrime(role,role && scoped() ? dept.value : null);
      try { localStorage.setItem('pd_prime_revision',String(Date.now())); }
      finally { location.reload(); }
    } catch (error) {
      status.textContent = error.message;
    } finally {
      pending = false;
      submit.disabled = stop.disabled = chooser.disabled = false;
      updateDept();
    }
  }
  chooser.addEventListener('change',updateDept);
  form.addEventListener('submit',event=>{event.preventDefault();void change(chooser.value);});
  stop.addEventListener('click',()=>void change(null));
  window.PolicePrimeAdmin = Object.freeze({render});
})();
