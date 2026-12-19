(() => {
  'use strict';

  const sidebar=document.getElementById('pass-sidebar');
  const layout=document.getElementById('pass-content');
  const toggle=document.getElementById('sidebar-toggle');
  const sound=document.getElementById('sound-toggle');
  const timer=document.getElementById('daily-timer');
  const onlineList=document.getElementById('pass-online-list');
  const onlineStatus=document.getElementById('pass-online-status');
  const onlineCount=document.getElementById('pass-online-count');
  const presenceUrl='https://police-api-b2y4.onrender.com/api/portal/battle-pass/heartbeat';
  const token=()=>window.PoliceSession?.get();
  const storage=key=>localStorage.getItem('pd-bp-'+key)==='1';
  const remember=(key,value)=>localStorage.setItem('pd-bp-'+key,value?'1':'0');
  let refreshAt=0;
  let polling=false;
  let lastHeartbeat=0;
  let lastToken=null;
  let audio;

  const banner=document.getElementById('season-banner');
  const bannerToggle=document.getElementById('banner-toggle');
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  function playBanner(){
    if(!banner.hasAttribute('src'))banner.src=banner.dataset.src;
    banner.play().catch(()=>{});
  }
  function syncBannerPreference(){
    if(reducedMotion.matches)banner.pause();
    else playBanner();
  }
  bannerToggle.hidden=false;
  bannerToggle.textContent='Включить анимацию';
  bannerToggle.addEventListener('click',()=>{
    if(banner.paused)playBanner();
    else banner.pause();
  });
  banner.addEventListener('play',()=>{bannerToggle.textContent='Приостановить анимацию';});
  banner.addEventListener('pause',()=>{bannerToggle.textContent='Включить анимацию';});
  banner.addEventListener('error',()=>{bannerToggle.hidden=true;});
  reducedMotion.addEventListener('change',syncBannerPreference);
  syncBannerPreference();

  function setSidebar(collapsed){
    layout.classList.toggle('sidebar-hidden',collapsed);
    sidebar.inert=collapsed;
    toggle.setAttribute('aria-expanded',String(!collapsed));
    toggle.textContent=collapsed?'Показать профиль':'Скрыть профиль';
  }

  toggle.addEventListener('click',()=>{
    const collapsed=toggle.getAttribute('aria-expanded')==='true';
    setSidebar(collapsed);
    remember('sidebar-hidden',collapsed);
  });
  setSidebar(storage('sidebar-hidden'));

  function setSound(enabled){
    sound.setAttribute('aria-pressed',String(enabled));
    sound.title=enabled?'Звук включён':'Звук выключен';
  }

  function playCue(confirmed=false){
    if(sound.getAttribute('aria-pressed')!=='true')return;
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)return;
    try{
      audio??=new Audio();
      if(audio.state==='suspended')audio.resume().catch(()=>{});
      const frequencies=confirmed?[520,710]:[430];
      frequencies.forEach((value,i)=>{
        const start=audio.currentTime+i*.07;
        const wave=audio.createOscillator(),gain=audio.createGain();
        wave.type='sine';
        wave.frequency.value=value;
        gain.gain.setValueAtTime(.035,start);
        gain.gain.exponentialRampToValueAtTime(.001,start+.09);
        wave.connect(gain);gain.connect(audio.destination);
        wave.start(start);wave.stop(start+.1);
      });
    }catch{}
  }

  setSound(storage('sound'));
  sound.addEventListener('click',()=>{
    const enabled=sound.getAttribute('aria-pressed')!=='true';
    setSound(enabled);
    remember('sound',enabled);
    if(enabled)playCue(true);
  });
  document.addEventListener('click',event=>{
    const action=event.target.closest('button:not(:disabled),[data-pass-nav],[data-pass-view]');
    if(action&&action!==sound)playCue();
  });
  document.addEventListener('pd-bp-confirmed',()=>playCue(true));

  function renderClock(){
    timer.hidden=!refreshAt;
    if(!refreshAt)return;
    const seconds=Math.max(0,Math.ceil((refreshAt-Date.now())/1000));
    const time=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(value=>String(value).padStart(2,'0')).join(':');
    timer.textContent='До обновления '+time;
    timer.title='Ежедневное обновление в 06:00 МСК';
  }

  document.addEventListener('pd-bp-clock',event=>{
    refreshAt=Date.parse(event.detail)||0;
    renderClock();
  });
  setInterval(renderClock,1000);

  function showOnlineMessage(message){
    onlineList.replaceChildren();
    onlineCount.hidden=true;
    onlineStatus.hidden=false;
    onlineStatus.textContent=message;
  }

  function renderOnline({count,items}){
    onlineCount.textContent=String(count);
    onlineCount.hidden=false;
    onlineStatus.hidden=items.length>0;
    onlineStatus.textContent='Сейчас никого нет онлайн.';
    const savedScroll=onlineList.scrollTop;
    onlineList.replaceChildren(...items.map(person=>{
      const row=document.createElement('li');
      const avatar=document.createElement('img');
      avatar.src=person.avatar_url||'png_police_site/profile.png';
      avatar.alt='';
      avatar.width=31;
      avatar.height=31;
      avatar.addEventListener('error',()=>{avatar.src='png_police_site/profile.png';},{once:true});
      const name=document.createElement('span');
      name.textContent=person.nickname;
      const dot=document.createElement('span');
      dot.className='online-dot';
      dot.setAttribute('aria-hidden','true');
      row.className='online-person';
      row.append(avatar,name,dot);
      if(person.mine){
        const self=document.createElement('small');
        self.textContent='Ты';
        row.insertBefore(self,dot);
      }
      return row;
    }));
    onlineList.scrollTop=savedScroll;
  }

  async function pollPresence(){
    const session=token();
    if(session!==lastToken){
      lastToken=session;
      lastHeartbeat=0;
      showOnlineMessage(session?'Загружаем онлайн…':'Войди через сайт полиции, чтобы увидеть участников.');
    }
    if(!session||polling||document.hidden)return;
    polling=true;
    try{
      if(Date.now()-lastHeartbeat>=25000){
        // A failed heartbeat does not prevent reading the rest of the online list.
        let heartbeat;
        try{
          heartbeat=await fetch(presenceUrl,{
            method:'POST',headers:{Authorization:'Bearer '+session},cache:'no-store',
            signal:AbortSignal.timeout(8000)
          });
        }catch{}
        if(heartbeat?.ok)lastHeartbeat=Date.now();
        if(token()!==session)return;
      }
      const online=await window.PolicePublicData.battlePassOnline(session);
      if(token()===session)renderOnline(online);
    }catch{
      if(token()===session)showOnlineMessage('Онлайн временно недоступен.');
    }finally{
      polling=false;
      if(token()!==session)pollPresence();
    }
  }

  window.addEventListener('pd-session-changed',pollPresence);
  window.addEventListener('storage',event=>{
    if(event.key==='pd_site_token'||event.key==='pd_site_token_expires_at'||event.key===null)pollPresence();
  });
  window.addEventListener('pageshow',pollPresence);
  window.addEventListener('online',pollPresence);
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden)pollPresence();
  });
  setInterval(pollPresence,30000);
  pollPresence();
})();
