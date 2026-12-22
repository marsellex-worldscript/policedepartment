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
  const passwordForm = get('personalPassword');
  const vkStatus = get('complaintVkStatus');
  const vkStart = get('complaintVkStart');
  const vkStop = get('complaintVkStop');
  const vkForm = get('complaintVkCode');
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
    if (!complaints) vkForm.reset();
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
  async function updateVk(action='status',code=null) {
    if (vkPending) return;
    vkPending=true;
    const controls=[vkStart,vkStop,vkForm.querySelector('button')];
    const session=PoliceSession.get();
    controls.forEach(button=>{button.disabled=true;});
    try {
      const data=await PolicePublicData.complaintVk(action,code);
      if (session!==PoliceSession.get()) return;
      vkStart.hidden=!data.configured || !data.has_vk || data.enabled;
      vkStart.textContent=data.pending?'Отправить код ещё раз':'Отправить код в VK';
      vkStop.hidden=!data.enabled && !data.pending;
      vkStop.textContent=data.pending?'Отменить подключение':'Отключить VK';
      vkForm.hidden=!data.pending;
      if (!data.pending) vkForm.reset();
      vkStatus.textContent=data.error || (data.enabled?'Уведомления в VK подключены.':
        data.pending?'Код придёт в сообщении от группы Police Absolute One. Это может занять до 15 минут.':
        !data.configured?'Подключение к группе VK появится после настройки сообщества.':
        !data.has_vk?'Сначала сохраните ссылку на профиль VK в разделе «Личные данные».':
        'Откройте сообщения группы Police Absolute One, разрешите ей писать вам и запросите код.');
    } catch (error) {
      if (session===PoliceSession.get()) vkStatus.textContent=error.message;
    } finally {
      vkPending=false;
      controls.forEach(button=>{button.disabled=false;});
    }
  }
  vkStart.addEventListener('click',()=>updateVk('request'));
  vkStop.addEventListener('click',()=>updateVk('disconnect'));
  vkForm.addEventListener('submit',event=>{
    event.preventDefault();
    void updateVk('confirm',vkForm.elements.code.value);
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
