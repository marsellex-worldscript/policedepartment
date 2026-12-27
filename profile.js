(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const number = new Intl.NumberFormat('ru-RU', {maximumFractionDigits:2});
  const date = new Intl.DateTimeFormat('ru-RU', {dateStyle:'long', timeZone:'Europe/Moscow'});
  const metrics = [
    ['balance','Баланс WS','wallet'],
    ['jail','КПЗ','lock'],
    ['thefts','Угонки','car'],
    ['fines','Штрафы','receipt'],
    ['liquidations','Ликвидации','target'],
    ['site','Сессии на сайте','globe'],
    ['binder','Сессии с переходом к биндеру','desktop'],
    ['ws_sessions','Сессии в журнале WS','clock']
  ];
  const icons = {
    trophy: 0xf091,
    wallet: 0xf555,
    globe: 0xf0ac,
    desktop: 0xf390,
    clock: 0xf017,
    lock: 0xf023,
    car: 0xf1b9,
    target: 0xf05b,
    receipt: 0xf543,
    medal: 0xf5a2,
    chevron: 0xf054
  };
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
  function icon(name) {
    const node = element('span', String.fromCodePoint(icons[name]));
    node.className = 'personal-icon';
    node.setAttribute('aria-hidden', 'true');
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

  const tabBar = document.querySelector('.personal-nav');
  const tabTrack = tabBar.querySelector('.personal-tab-track');
  const tabDot = element('span','');
  tabDot.className = 'personal-tab-dot';
  tabTrack.append(tabDot);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let tabColor = '#59afff';
  let viewTransition;
  const connectionsOpen = () => ['#settings-complaints','#settings-connections'].includes(location.hash);

  function positionTabDot(animate = false) {
    const active = tabBar.querySelector('[aria-current=page]');
    if (!active || !tabBar.offsetWidth) return;
    const bar = tabTrack.getBoundingClientRect();
    const button = active.getBoundingClientRect();
    const target = button.left + button.width / 2 - bar.left;
    const current = Number.parseFloat(getComputedStyle(tabDot).left);
    const moving = animate && !motion.matches && Number.isFinite(current) && Math.abs(current - target) > 2;
    if (moving) {
      const colors = ['#59afff','#ff526c'];
      tabColor = colors[Math.floor(Math.random() * colors.length)];
      for (const [index, opacity] of [.6,.4,.22,.1].entries()) {
        const echo = element('span','');
        echo.className = 'personal-tab-echo';
        echo.style.left = target + 'px';
        echo.style.color = tabColor;
        tabTrack.append(echo);
        const trail = echo.animate([
          {left: current + 'px',opacity}, {left: target + 'px',opacity:0}
        ],{duration:465,delay:index * 8,fill:'backwards',easing:'ease-out'});
        trail.onfinish = () => echo.remove();
      }
      tabDot.getAnimations().forEach(animation => animation.cancel());
      tabDot.animate([{left: current + 'px'},{left: target + 'px'}],
        {duration:315,easing:'cubic-bezier(.2,.72,.22,1)'});
    } else if (!animate) {
      tabDot.getAnimations().forEach(animation => animation.cancel());
    }
    tabDot.style.left = target + 'px';
    tabDot.style.color = tabColor;
    tabDot.hidden = false;
  }
  tabDot.hidden = true;
  window.addEventListener('resize',() => positionTabDot());

  function renderConnectionState(id, enabled) {
    const node = get(id);
    node.textContent = enabled == null ? '…' : enabled ? '✓' : '×';
    node.dataset.state = enabled == null ? 'unknown' : enabled ? 'on' : 'off';
    node.setAttribute('aria-label',enabled == null ? 'Статус неизвестен' : enabled ? 'Включено' : 'Выключено');
  }
  function renderSiteConnection() {
    const checkbox = get('complaintSiteToggle');
    checkbox.checked = window.PoliceBonusNotices?.complaintsEnabled() ?? true;
    renderConnectionState('complaintSiteState',checkbox.checked);
  }
  get('complaintSiteToggle').addEventListener('change',event => {
    window.PoliceBonusNotices?.setComplaintsEnabled(event.target.checked);
    renderSiteConnection();
  });
  window.addEventListener('storage',renderSiteConnection);

  function showView() {
    const personal = ['#settings', '#settings-data'].includes(location.hash);
    const rewardsOnly = location.hash === '#rewards';
    const security = location.hash === '#settings-security';
    const complaints = connectionsOpen();
    const settings = personal || security || complaints;
    get('personalOverview').hidden = settings || rewardsOnly;
    content.classList.toggle('personal-rewards-only', rewardsOnly);
    get('personalSettingsNav').hidden = !settings;
    get('personalRewards').hidden = settings;
    get('personalBonusPanel').hidden = settings;
    get('personalData').hidden = !personal;
    get('personalSecurity').hidden = !security;
    get('personalComplaints').hidden = !complaints;
    if (complaints) {
      renderSiteConnection();
      if (PoliceSession.get()) void updateVk();
    }
    for (const link of document.querySelectorAll('.personal-nav a, .personal-settings-nav a')) {
      const view = complaints ? '#settings-connections' : settings ? location.hash : rewardsOnly ? '#rewards' : '#profile';
      const current = link.hash === view || (settings && link.hash === '#settings') ||
        (personal && link.hash === '#settings-data');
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
    if (connectionsOpen() && !document.hidden && now<vkTryUntil && now-vkLastCheck>=2000) {
      void updateVk();
    }
  }

  async function updateVk(action='status') {
    const session=PoliceSession.get();
    if (!session || vkPending) return;
    if (vkSession!==session) {
      vkSession=session;
      renderConnectionState('complaintVkState',null);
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
      renderConnectionState('complaintVkState', Boolean(data.enabled));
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
    if (!document.hidden && connectionsOpen()) void updateVk();
  });

  function setAvatar(image,url) {
    image.onerror = () => {
      image.onerror = null;
      image.src = 'png_police_site/profile.png';
    };
    image.src = url || 'png_police_site/profile.png';
  }

  function renderAccountMetadata({department,account_number}) {
    get('personalDepartment').textContent = department || '';
    get('personalAccount').textContent = account_number ? '#' + account_number : '';
    get('personalDeptChip').hidden = !department;
    get('personalAccountChip').hidden = !account_number;
  }
  function renderProfile({profile,metrics:values}) {
    setAvatar(get('personalAvatar'),profile.avatar_url);
    get('personalLogin').textContent = '@' + profile.login;
    get('pdProfilePresence').dataset.presenceLogin=profile.login || '';
    get('personalNickname').textContent = (profile.nickname || profile.login).replace(/_+/g,' ').trim();
    get('personalJoined').textContent = showDate(profile.created_at);
    renderAccountMetadata(profile);
    renameForm.elements.nickname.value=profile.nickname||'';
    for(const key of ['account_number','department','bank_account','vk_url','discord','forum_url']){
      detailsForm.elements[key].value=profile[key]||'';
    }

    const stats = get('personalStats');
    stats.replaceChildren(...metrics.map(([key,label,iconName]) => {
      const card = element('div','');
      const term = element('dt','');
      const caption = element('span',label);
      caption.className = 'personal-stat-label';
      term.append(icon(iconName),caption);
      card.append(term,element('dd',key === 'balance' ? virts(profile.balance) : showNumber(values[key])));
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
        const details = element('details','');
        const summary = element('summary','');
        const copy = element('span','');
        const source = {range:'Тир · демо',quest:'Квесты',ws:'World Script'}[reward.source] || 'Награда';
        const feature = !append && !list.childElementCount;
        copy.append(element('strong',reward.title));
        if (reward.amount != null) copy.append(element('small',virts(reward.amount)));
        const emblem = icon(feature ? 'trophy' : 'medal');
        emblem.classList.add('personal-reward-emblem');
        const arrow = icon('chevron');
        arrow.classList.add('personal-reward-arrow');
        summary.append(emblem,copy,arrow);
        const info = element('p',source + ' · ' + showDate(reward.created_at));
        details.append(summary,info);
        if (feature) row.classList.add('personal-reward-featured');
        row.append(details);
        list.append(row);
      }
      offset += rewards.length;
      get('personalRewardTotal').textContent = offset ? '' : 'Нет наград';
      get('personalRewardTotal').hidden = Boolean(offset);
      get('personalAllRewards').hidden = offset <= 3;
      more.hidden = data.rewards.length <= 20;
      content.hidden = false;
      if (!append) positionTabDot();
      status.textContent = '';
      if (!append) {
        window.PoliceProfile.visit('site');
        if (connectionsOpen()) void updateVk();
      }
    } catch (error) {
      if (id !== generation) return;
      status.textContent = error.message;
      if (error.status === 401) signIn.hidden = false;
    } finally {
      if (id === generation) more.disabled = false;
    }
  }

  function focusNickname() {
    renameForm.scrollIntoView({block:'center'});
    renameForm.elements.nickname.focus({preventScroll:true});
    renameForm.elements.nickname.select();
  }
  let focusRenameOnNavigation = false;
  get('editNickname').addEventListener('click', () => {
    if (location.hash === '#settings-data') focusNickname();
    else focusRenameOnNavigation = true;
  });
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
      const data = Object.fromEntries(new FormData(detailsForm));
      const session = PoliceSession.get();
      await PolicePublicData.saveProfileDetails(data);
      if (session !== PoliceSession.get()) return;
      renderAccountMetadata(data);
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
  window.addEventListener('hashchange',() => {
    const render = () => {
      showView();
      positionTabDot(true);
      if (focusRenameOnNavigation && location.hash === '#settings-data') focusNickname();
      focusRenameOnNavigation = false;
    };
    if (!document.startViewTransition || motion.matches || content.hidden) {
      render();
      if (!motion.matches && !content.hidden) {
        document.querySelector('.personal-grid').animate(
          [{opacity:.45,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],{duration:210});
      }
      return;
    }
    viewTransition?.skipTransition();
    viewTransition = document.startViewTransition(render);
  });
  window.addEventListener('pd-session-changed',() => load());
  window.addEventListener('storage',() => {
    if (window.PoliceSession.get() !== token) load();
  });
  window.addEventListener('beforeunload',event => { if (resetting) event.preventDefault(); });
  window.addEventListener('pagehide',clearPassword);
  showView();
  load();
})();
