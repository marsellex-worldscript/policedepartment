(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const number = new Intl.NumberFormat('ru-RU', {maximumFractionDigits:2});
  const date = new Intl.DateTimeFormat('ru-RU', {dateStyle:'long', timeZone:'Europe/Moscow'});
  const metrics = [
    ['balance','Баланс WS'],['site','Сессии на сайте'],['binder','Сессии с переходом к биндеру'],
    ['ws_sessions','Сессии в журнале WS'],['jail','КПЗ'],['thefts','Угонки'],
    ['liquidations','Ликвидации'],['fines','Штрафы']
  ];
  const content = get('personalContent');
  const status = get('personalStatus');
  const signIn = get('personalSignIn');
  const more = get('personalMore');
  const settingsStatus = get('personalSettingsStatus');
  const detailsForm = get('personalDetails');
  const renameForm = get('personalRename');
  const renameStatus = get('personalRenameStatus');
  const passwordForm = get('personalPassword');
  const vkStatus = get('complaintVkStatus');
  const vkStart = get('complaintVkStart');
  const vkStop = get('complaintVkStop');
  const vkCode = get('complaintVkCode');
  const vkCopy = get('complaintVkCopy');
  const vkValue = get('complaintVkValue');
  const vkTimer = get('complaintVkTimer');
  const secret = get('personalNewPassword');
  const password = secret.querySelector('input');
  const avatarChange = get('personalAvatarChange');
  const avatarFile = get('personalAvatarFile');
  const avatarStatus = get('personalAvatarStatus');
  let offset = 0;
  let generation = 0;
  let token;
  let resetting = false;

  function element(tag,text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }
  function showDate(value) {
    const time = Date.parse(value);
    return Number.isFinite(time) ? date.format(time) : '—';
  }
  function showNumber(value) {
    return value == null ? '—' : number.format(value);
  }
  function virts(value) {
    return showNumber(value) + (value == null ? '' : ' вирт.');
  }
  function clearPassword() {
    password.value = '';
    secret.hidden = true;
    passwordForm.reset();
  }

  function showView() {
    const personal = location.hash === '#settings-data';
    const security = location.hash === '#settings-security';
    const complaints = location.hash === '#settings-complaints';
    const settings = personal || security || complaints || location.hash === '#settings';
    get('personalOverview').hidden = settings;
    get('personalSettingsNav').hidden = !settings;
    get('personalRewards').hidden = personal || security || complaints;
    get('personalData').hidden = !personal;
    get('personalSecurity').hidden = !security;
    get('personalComplaints').hidden = !complaints;
    if (complaints && PoliceSession.get()) void updateVk();
    for (const link of document.querySelectorAll('.personal-nav a, .personal-settings-nav a')) {
      const current = link.hash === (location.hash || '#profile') ||
        ((personal || security || complaints) && link.hash === '#settings' && link.closest('.personal-nav'));
      if (current) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    settingsStatus.textContent = '';
    if (!security) clearPassword();
  }

  let vkPending=false;
  let vkExpiry=null;
  let vkDeadline=0;
  let vkSession=null;
  let vkVerified=false;
  let vkLastCheck=0;
  let vkTryUntil=0;

  function tickVk() {
    const now=performance.now();
    const seconds=Math.max(0,Math.ceil((vkDeadline-now)/1000));
    vkTimer.textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
    if (vkExpiry && !seconds) {
      vkValue.textContent='';
      vkCode.hidden=true;
      vkStart.hidden=!vkVerified;
      vkStatus.textContent='Время кода истекло. Можно сгенерировать новый.';
      vkExpiry=null;
    }
    if (location.hash==='#settings-complaints' && !document.hidden && now<vkTryUntil && now-vkLastCheck>=2000) {
      void updateVk();
    }
  }

  async function updateVk(action='status') {
    const session=PoliceSession.get();
    if (!session || vkPending) return;
    if (vkSession!==session) {
      vkSession=session;
      vkExpiry=null;
      vkDeadline=0;
      vkTryUntil=0;
      vkValue.textContent='';
      vkCode.hidden=true;
    }
    vkPending=true;
    vkLastCheck=performance.now();
    if(action!=='status')vkStart.disabled=vkStop.disabled=true;
    try {
      const data=await PolicePublicData.complaintVk(action);
      if (session!==PoliceSession.get()) return;
      vkVerified=data.configured && !data.enabled;
      if (data.expires_at!==vkExpiry) vkValue.textContent='';
      if (data.code) vkValue.textContent=data.code;
      vkExpiry=data.expires_at;
      if (vkExpiry) {
        vkDeadline=performance.now()+Math.max(0,Date.parse(vkExpiry)-Date.parse(data.server_time));
        vkTryUntil=vkDeadline+6000;
      }
      if (data.enabled || action==='disconnect') vkTryUntil=0;
      vkCode.hidden=!vkExpiry || !vkValue.textContent;
      vkStart.hidden=!vkVerified || !vkCode.hidden;
      vkStop.hidden=!data.enabled && !vkExpiry;
      vkStop.textContent=vkExpiry?'Отменить подключение':'Отключить VK';
      vkStatus.textContent=data.enabled?'Уведомления о жалобах VK подключены на ник: '+data.nickname:
        !data.configured?'Группа VK ещё не подключена администратором.':
        !vkCode.hidden?'Ждём код в сообщениях группы. Статус обновится автоматически.':
        vkExpiry?'Можно сгенерировать новый код или отправить уже скопированный в группу.':
        vkTryUntil>performance.now()?'Время кода истекло. Можно сгенерировать новый.':'';
      tickVk();
    } catch (error) {
      if (session===PoliceSession.get() && (action!=='status' || !vkExpiry)) vkStatus.textContent=error.message;
    } finally {
      vkPending=false;
      vkStart.disabled=vkStop.disabled=false;
    }
  }
  vkStart.addEventListener('click',()=>updateVk('request'));
  vkStop.addEventListener('click',()=>updateVk('disconnect'));
  vkCopy.addEventListener('click',async()=>{
    const code=vkValue.textContent;
    if (!code || performance.now()>=vkDeadline) return;
    try {
      await navigator.clipboard.writeText(code);
      vkStatus.textContent='Код скопирован. Отправь его в сообщения группы.';
    } catch {
      vkStatus.textContent='Выдели и скопируй код вручную.';
    }
  });
  setInterval(tickVk,1000);
  document.addEventListener('visibilitychange',()=>{
    if (!document.hidden && location.hash==='#settings-complaints') void updateVk();
  });

  function setAvatar(image,url) {
    image.onerror = () => {
      image.onerror = null;
      image.src = 'png_police_site/profile.png';
    };
    image.src = url || 'png_police_site/profile.png';
  }

  function renderProfile({profile,metrics:values,reward_total}) {
    setAvatar(get('personalAvatar'),profile.avatar_url);
    get('personalLogin').textContent = '@' + profile.login;
    get('personalNickname').textContent = (profile.nickname || profile.login).replace(/_+/g,' ').trim();
    get('personalJoined').textContent = 'Дата регистрации · ' + showDate(profile.created_at);
    renameForm.elements.nickname.value=profile.nickname||'';
    for(const key of ['account_number','department','bank_account','vk_url','discord','forum_url']){
      detailsForm.elements[key].value=profile[key]||'';
    }
    get('personalRewardTotal').textContent = 'Подтверждённые награды · ' + virts(reward_total);
    const stats = get('personalStats');
    stats.replaceChildren(...metrics.map(([key,label]) => {
      const card = element('div','');
      card.append(element('dt',label),element('dd',key === 'balance' ? virts(profile.balance) : showNumber(values[key])));
      return card;
    }));
  }

  async function load(append = false) {
    const id = ++generation;
    more.disabled = true;
    if (!append) {
      clearPassword();
      avatarStatus.textContent = '';
      window.PoliceBonusProfile?.load();
      detailsForm.reset();
      content.hidden = true;
      status.textContent = 'Загрузка профиля…';
      offset = 0;
    }
    const session = window.PoliceSession?.get();
    token = session;
    if (!session) {
      signIn.hidden = false;
      status.textContent = 'Войдите, чтобы открыть профиль';
      return;
    }
    signIn.hidden = true;
    try {
      const data = await PolicePublicData.personalProfile(offset);
      if (id !== generation || session !== window.PoliceSession.get()) return;
      const list = get('personalRewardList');
      if (!append) {
        renderProfile(data);
        list.replaceChildren();
      }
      const rewards = data.rewards.slice(0,20);
      for (const reward of rewards) {
        const row = element('li','');
        const copy = element('div','');
        const source = {range:'Тир · демо',quest:'Награды за квесты',ws:'World Script'}[reward.source];
        copy.append(element('strong',reward.title),element('small',source + ' · ' + showDate(reward.created_at)));
        row.append(copy);
        if (reward.amount != null) row.append(element('b',virts(reward.amount)));
        list.append(row);
      }
      offset += rewards.length;
      if (!offset) list.append(element('li','Наград пока нет'));
      more.hidden = data.rewards.length <= 20;
      content.hidden = false;
      status.textContent = '';
      if (!append) {
        window.PoliceProfile.visit('site');
        if (location.hash==='#settings-complaints') void updateVk();
      }
    } catch (error) {
      if (id !== generation) return;
      status.textContent = error.message;
      if (error.status === 401) signIn.hidden = false;
    } finally {
      if (id === generation) more.disabled = false;
    }
  }

  get('editNickname').addEventListener('click', () => requestAnimationFrame(() => {
    renameForm.scrollIntoView({block:'center'});
    renameForm.elements.nickname.focus();
    renameForm.elements.nickname.select();
  }));
  renameForm.addEventListener('submit',async event => {
    event.preventDefault();
    const session = PoliceSession.get();
    const button = event.submitter || renameForm.querySelector("button");
    button.disabled = true;
    renameStatus.textContent = '';
    try {
      const {nickname} = await PolicePublicData.renameProfile(renameForm.elements.nickname.value.trim().replace(' ','_'));
      if (session !== PoliceSession.get()) return;
      get('personalNickname').textContent=nickname.replace('_',' ');
      renameForm.elements.nickname.value=nickname;
      renameStatus.textContent='Игровой ник сохранён';
      window.dispatchEvent(new Event('pd-profile-renamed'));
    } catch (error) {
      if (session === PoliceSession.get()) renameStatus.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });

  detailsForm.addEventListener('submit',async event => {
    event.preventDefault();
    const button = event.submitter;
    button.disabled = true;
    try {
      await PoliceProfile.send('details','PUT',Object.fromEntries(new FormData(detailsForm)));
      settingsStatus.textContent = 'Личные данные сохранены';
    } catch (error) {
      settingsStatus.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
  passwordForm.addEventListener('submit',async event => {
    event.preventDefault();
    const button = event.submitter;
    const current = passwordForm.elements.current_password.value;
    const replacement = passwordForm.elements.new_password.value;
    const custom=button.value==='save';
    if(custom&&replacement.length<8){settingsStatus.textContent='Введите новый пароль длиной от 8 символов';return;}
    if (!window.confirm('Изменить пароль World Script? Другие сеансы будут завершены.')) return;
    const session = token;
    clearPassword();
    resetting = true;
    button.disabled = true;
    try {
      const data = await PoliceProfile.send('password','POST',{
        current_password:current,...(custom?{new_password:replacement}:{})
      });
      if (session !== token) return;
      if(data.temporary_password){
        password.value = data.temporary_password;
        secret.hidden = false;
      }
      settingsStatus.textContent = custom?'Пароль изменён':'Пароль изменён. Скопируйте новый пароль.';

    } catch (error) {
      settingsStatus.textContent = error.message;
    } finally {
      resetting = false;
      button.disabled = false;
    }
  });
  secret.querySelector('button').addEventListener('click',async () => {
    try {
      await navigator.clipboard.writeText(password.value);
      settingsStatus.textContent = 'Пароль скопирован';
    } catch {
      password.select();
    }
  });
  more.addEventListener('click',() => load(true));
  avatarChange.addEventListener('click',() => avatarFile.click());
  avatarFile.addEventListener('change',async () => {
    const file = avatarFile.files[0];
    avatarFile.value = '';
    const session = window.PoliceSession.get();
    if (!file || !session || avatarChange.disabled) return;
    avatarChange.disabled = true;
    avatarStatus.textContent = 'Загрузка аватара…';
    try {
      const base64 = await PoliceNewsCover(file);
      if (session !== window.PoliceSession.get()) return;
      const {avatar_url} = await PoliceProfile.send('avatar','POST',{base64});
      if (session !== window.PoliceSession.get()) return;
      setAvatar(get('personalAvatar'),avatar_url);
      setAvatar(get('pdAvatar'),avatar_url);
      avatarStatus.textContent = 'Аватар обновлён';
    } catch (error) {
      if (session === window.PoliceSession.get()) avatarStatus.textContent = error.message;
    } finally {
      avatarChange.disabled = false;
    }
  });
  window.addEventListener('hashchange',showView);
  window.addEventListener('pd-session-changed',() => load());
  window.addEventListener('storage',() => {
    if (window.PoliceSession.get() !== token) load();
  });
  window.addEventListener('beforeunload',event => { if (resetting) event.preventDefault(); });
  window.addEventListener('pagehide',clearPassword);
  showView();
  load();
})();
