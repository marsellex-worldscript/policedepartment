(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const grid = $('chiefOrderCards');
  const dialog = $('chiefOrderDialog');
  const viewer = $('chiefOrderImageViewer');
  const form = $('chiefOrderForm');
  const fields = $('chiefOrderFields');
  const actions = $('chiefOrderActions');
  const authorSlot = $('chiefOrderAuthor');
  const title = $('chiefOrderTitle');
  const department = $('orderDepartment');
  const create = $('chiefOrderCreate');
  const status = $('chiefOrderStatus');
  const error = $('chiefOrderError');
  const departments = ['LSPD','SFPD','LVPD'];
  const states = {assigned:'В работе',review:'На рассмотрении',completed:'Выполнено',failed:'Не выполнено',exempt:'Освобождён'};
  const decisions = ['completed','failed','exempt'];
  const dayMs = 86400000;
  const dateTime = new Intl.DateTimeFormat('ru-RU',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Moscow'});
  const maxImages = 2;
  const blankAvatar = 'employees_assets/blank-avatar.png';
  let data = null, filter = 'current', opened = null, trigger = null, saving = false, revision = 0, clockOffset = 0;

  function node(tag,className,text) {
    const el = document.createElement(tag);
    if(className)el.className=className;
    if(text)el.textContent=text;
    return el;
  }

  function button(label,handler,secondary=false) {
    const el=node('button','chief-order-button'+(secondary?' secondary':''),label);
    el.type=handler?'button':'submit';
    if(handler)el.addEventListener('click',handler);
    return el;
  }

  const start = day => Date.parse(day+'T00:00:00+03:00');
  const end = order => start(order.ends_on)+dayMs;
  const dayText = day => day.split('-').reverse().join('.');
  const now = () => Date.now()+clockOffset;
  const archived = order => decisions.includes(order.state) || end(order)<=now();
  const canReport = order => data && (data.developer || (data.leader &&
    order.department===data.department && now()>=start(order.starts_on) &&
    now()<end(order) && ['assigned','failed'].includes(order.state)));

  function draw() {
    create.hidden=!data?.manage;
    grid.replaceChildren();
    if(!data)return;
    grid.dataset.all=String(department.value==='all');
    const shownDepartments=department.value==='all'?departments:[department.value];
    for(const dept of shownDepartments){
      const column=node('section','chief-order-column');
      column.append(node('h3','',dept));
      const orders=data.items.filter(order=>order.department===dept && archived(order)===(filter==='archive'));
      if(!orders.length)column.append(node('p','','Поручений пока нет.'));
      for(const order of orders)column.append(card(order));
      grid.append(column);
    }
  }

  function card(order) {
    const el=node('article','chief-order-card');
    el.dataset.dept=order.department;
    const header=node('header');
    const badge=node('span','chief-order-status',states[order.state]);
    badge.dataset.state=order.state;
    header.append(node('span','chief-order-dept',order.department),badge);
    const title=node('h4');
    const details=node('button','chief-order-details',order.title);
    details.type='button';
    details.addEventListener('click',()=>showDialog('details',order,details));
    if(archived(order)){
      let hoverTimer;
      details.addEventListener('pointerenter',event=>{
        if(event.pointerType==='mouse')hoverTimer=setTimeout(()=>{
          if(!dialog.open&&filter==='archive')showDialog('details',order,details);
        },450);
      });
      details.addEventListener('pointerleave',()=>clearTimeout(hoverTimer));
    }
    title.append(details);
    const footer=node('footer');
    footer.append(node('span','chief-order-deadline',dayText(order.starts_on)+' – '+dayText(order.ends_on)));
    if(!archived(order)&&data.manage){
      const review=button('Проверить поручение',()=>showDialog('details',order,review));
      footer.append(review);
    }else if(!archived(order)&&canReport(order)){
      const submit=button('Сдать отчёт',()=>showDialog('report',order,submit));
      footer.append(submit);
    }
    const progress=node('progress');
    progress.max=100;
    updateProgress(progress,order.starts_on,order.ends_on);
    progress.dataset.start=order.starts_on;
    progress.dataset.end=order.ends_on;
    el.append(header,title);
    if(order.chief_nickname)el.append(node('p','chief-order-chief','Шеф: '+order.chief_nickname));
    el.append(node('p','chief-order-description',order.description),footer,progress);
    return el;
  }

  function updateProgress(progress,startsOn,endsOn) {
    const from=start(startsOn),to=start(endsOn)+dayMs;
    const pct=Math.min(100,Math.max(0,Math.round((now()-from)*100/(to-from))));
    progress.value=pct;
    progress.setAttribute('aria-label','Прошло '+pct+'% срока поручения');
  }

  function field(label,name,tag,value='',options={}) {
    const group=node('label','chief-order-field',label);
    const input=node(tag);
    input.name=name;
    Object.assign(input,options);
    group.append(input);
    fields.append(group);
    input.value=value;
    return input;
  }

  function choose(label,name,values,value) {
    const select=field(label,name,'select','',{required:true});
    for(const [key,text] of values)select.add(new Option(text,key));
    if(value)select.value=value;
    return select;
  }

  function orderAuthor(order) {
    const profile=order.author_identity || {};
    const author=node('div','chief-order-author');
    const avatar=node('img','chief-order-author-avatar');
    const safe=typeof profile.avatar_url==='string' &&
      profile.avatar_url.startsWith('https://pbwgvyhchpzmgqjyqxzv.supabase.co/storage/v1/object/public/ws-avatars/');
    avatar.src=safe?profile.avatar_url:blankAvatar;
    avatar.alt='';
    avatar.addEventListener('error',()=>{avatar.src=blankAvatar;},{once:true});
    const identity=node('div','chief-order-author-identity');
    const badges=node('div','chief-order-author-badges');
    window.PoliceRoleUI?.renderBadges(badges,profile);
    identity.append(node('strong','',profile.nickname || order.author),badges);
    author.append(avatar,identity);
    return author;
  }

  function orderIcon(name) {
    const icon=node('img','chief-order-icon');
    icon.src='chiefs_assets/order-icons/'+name+'.webp';
    icon.alt='';
    icon.width=24;
    icon.height=24;
    return icon;
  }

  function actionIcon(label,name,handler) {
    const action=button(label,handler);
    action.classList.add('chief-order-icon-button');
    action.dataset.action=name;
    action.setAttribute('aria-label',label);
    action.title=label;
    if(name==='decision'){
      const graphic=node('span','chief-order-decision-icon');
      graphic.append(orderIcon('edit'),orderIcon('delete'),orderIcon('report'));
      action.replaceChildren(graphic);
    }else{
      action.replaceChildren(orderIcon(name));
    }
    return action;
  }

  function orderDetails(order) {
    const list=node('dl','chief-order-metadata');
    const badge=node('span','chief-order-status',states[order.state] || order.state);
    badge.dataset.state=order.state;
    const timestamp=new Date(order.created_at);
    const validDate=order.created_at && Number.isFinite(timestamp.getTime());
    const issued=validDate ? node('time','',dateTime.format(timestamp)+' МСК') : node('span','','—');
    if(validDate)issued.dateTime=order.created_at;
    const rows=[
      ['department','Департамент',order.department],
      ['status','Статус',badge],
      ['period','Период проведения',dayText(order.starts_on)+' – '+dayText(order.ends_on)],
      ['issued','Дата выдачи',issued]
    ];
    for(const [icon,label,value] of rows){
      const row=node('div','chief-order-meta-row');
      const term=node('dt','chief-order-meta-label');
      term.append(orderIcon(icon),label);
      const description=node('dd');
      description.append(value);
      row.append(term,description);
      list.append(row);
    }
    const conditions=node('section','chief-order-conditions');
    const heading=node('h4','chief-order-conditions-title');
    heading.append(orderIcon('conditions'),'Условия');
    conditions.append(heading,node('p','chief-order-description',order.description));
    fields.append(list,conditions);
  }

  function picture(attachment,index) {
    const img=node('img');
    img.src='data:image/webp;base64,'+attachment.base64;
    img.alt=attachment.comment || 'Изображение '+(index+1);
    return img;
  }

  function gallery(items) {
    const list=node('div','chief-order-gallery');
    items.forEach((attachment,index)=>{
      const item=node('figure','chief-order-gallery-item');
      const expand=button('',()=>{
        $('chiefOrderImageContent').replaceChildren(picture(attachment,index));
        $('chiefOrderImageComment').textContent=attachment.comment;
        viewer.showModal();
      });
      expand.className='chief-order-thumb';
      expand.setAttribute('aria-label','Развернуть изображение '+(index+1));
      const plus=node('span','chief-order-zoom','+');
      plus.setAttribute('aria-hidden','true');
      expand.append(picture(attachment,index),plus);
      item.append(expand);
      if(attachment.comment)item.append(node('figcaption','',attachment.comment));
      list.append(item);
    });
    return list;
  }

  async function orderImages(view) {
    if (!view.order?.attachment_count) return [];
    const result=await PolicePublicData.ministerOrderImages(view.order.id);
    if(result.version!==view.order.version){
      void load();
      throw Error('Поручение изменилось. Закройте его и откройте снова.');
    }
    return result.items;
  }

  function imageFields(view,submit) {
    const section=node('section','chief-order-image-fields');
    const label=node('label','chief-order-field','Изображения с компьютера');
    const input=node('input');
    input.type='file';
    input.accept='image/png,image/jpeg,image/webp';
    input.multiple=true;
    label.append(input);
    const message=node('p','chief-order-image-message','До 2 изображений, каждое сжимается до 300 КБ.');
    message.setAttribute('role','status');
    const list=node('div','chief-order-image-list');
    section.append(label,message,list);
    fields.append(section);
    view.images=[];
    function drawImages(){
      input.disabled=view.imageBusy || view.images.length>=maxImages;
      list.replaceChildren(...view.images.map((attachment,index)=>{
        const row=node('div','chief-order-image-edit');
        const group=node('label','chief-order-field','Комментарий к изображению '+(index+1));
        const comment=node('textarea');
        comment.maxLength=400;
        comment.rows=2;
        comment.value=attachment.comment;
        comment.addEventListener('input',()=>{attachment.comment=comment.value;});
        group.append(comment);
        const remove=button('Убрать',()=>{
          view.images.splice(index,1);
          drawImages();
        },true);
        remove.disabled=view.imageBusy;
        row.append(picture(attachment,index),group,remove);
        return row;
      }));
    }
    function lock(value){
      view.imageBusy=value;
      submit.disabled=value;
      input.disabled=value || view.images.length>=maxImages;
      for(const remove of list.querySelectorAll('button'))remove.disabled=value;
    }
    input.addEventListener('change',async()=>{
      const files=[...input.files];
      input.value='';
      if(!files.length || view.imageBusy)return;
      if(files.length+view.images.length>maxImages){
        message.textContent='Можно прикрепить не более двух изображений.';
        return;
      }
      lock(true);
      message.textContent='Сжимаем изображения…';
      try{
        const pictures=[];
        for(const file of files){
          const base64=await PoliceNewsCover(file,{maxBytes:300000,maxSide:1600});
          pictures.push({base64,comment:''});
        }
        if(opened!==view)return;
        view.images.push(...pictures);
        message.textContent='Изображения готовы к сохранению.';
        drawImages();
      }catch(e){
        if(opened===view)message.textContent=e.message;
      }finally{ if(opened===view)lock(false); }
    });
    if(view.order?.attachment_count){
      lock(true);
      message.textContent='Загружаем изображения…';
      orderImages(view).then(items=>{
        if(opened!==view)return;
        view.images=items;
        lock(false);
        drawImages();
        message.textContent=items.length>maxImages?'Вложения из архива сохранены. Новые можно добавить в пределах двух изображений.':'До 2 изображений, каждое сжимается до 300 КБ.';
      }).catch(e=>{if(opened===view)message.textContent=e.message;});
    }
  }

  function showDialog(mode,order=null,source=null) {
    if(source)trigger=source;
    opened={mode,order};
    fields.replaceChildren();
    actions.replaceChildren();
    error.textContent='';
    dialog.dataset.mode=mode;
    authorSlot.hidden=mode!=='details';
    authorSlot.replaceChildren();
    title.replaceChildren();
    if(mode==='details'){
      authorSlot.append(orderAuthor(order));
      title.append(orderIcon('title'));
    }
    title.append(order?.title||'Новое поручение');
    if(mode==='create'||mode==='edit'){
      const today=new Date(now()+3*3600000).toISOString().slice(0,10);
      field('Название','title','input',order?.title||'',{required:true,maxLength:160});
      choose('Департамент','department',departments.map(d=>[d,d]),order?.department||(department.value==='all'?'LSPD':department.value));
      field('Игровой ник шефа','chief_nickname','input',order?.chief_nickname||'',{required:mode==='create',maxLength:80});
      field('Начало по Москве','starts_on','input',order?.starts_on||today,{type:'date',required:true});
      field('Окончание по Москве','ends_on','input',order?.ends_on||today,{type:'date',required:true});
      field('Описание','description','textarea',order?.description||'',{required:true,maxLength:7000});
      const save=button('Сохранить');
      imageFields(opened,save);
      actions.append(save);
    }else if(mode==='report'){
      field('Доказательства (HTTPS-ссылки, по одной на строку)','proofs','textarea',order.proofs.join('\n'),{required:true,maxLength:8510});
      field('Комментарий к отчёту','note','textarea',order.report_note,{maxLength:1000});
      actions.append(button('Отправить отчёт'));
    }else if(mode==='decide'){
      choose('Решение','state',decisions.map(v=>[v,({completed:'Одобрить · выполнено',failed:'Отклонить · не выполнено',exempt:'Освобождён по квестам'})[v]]),decisions.includes(order.state)?order.state:'completed');
      field('Комментарий к решению','note','textarea',order.decision_note,{maxLength:1000});
      actions.append(button('Сохранить решение'));
    }else if(mode==='delete'){
      fields.append(node('p','','Удалить это поручение и его отчёт из списка и архива?'));
      actions.append(button('Удалить'),button('Отмена',()=>showDialog('details',order),true));
    }else{
      orderDetails(order);
      if(order.chief_nickname)fields.append(node('p','chief-order-chief','Шеф: '+order.chief_nickname));
      if(order.attachment_count){
        const view=opened;
        const images=node('div');
        images.append(node('p','','Загружаем изображения…'));
        fields.append(images);
        orderImages(view).then(items=>{
          if(opened===view)images.replaceChildren(gallery(items));
        }).catch(e=>{if(opened===view)images.textContent=e.message;});
      }
      if(order.report_at){
        fields.append(node('p','','Отчёт: '+order.reporter+' · '+dateTime.format(new Date(order.report_at))+' МСК'));
        order.proofs.forEach((url,index)=>{
          const address=new URL(url);
          if(address.protocol!=='https:'||address.username||address.password)return;
          const link=node('a','','Доказательство '+(index+1));
          link.href=address.href;
          link.target='_blank';
          link.rel='noopener noreferrer';
          fields.append(link);
        });
        if(order.report_note)fields.append(node('p','chief-order-description',order.report_note));
      }
      if(order.decision_at){
        fields.append(node('p','','Решение: '+states[order.state]+' · '+order.reviewer+' · '+dateTime.format(new Date(order.decision_at))+' МСК'));
        if(order.decision_note)fields.append(node('p','chief-order-description',order.decision_note));
      }
      if(order.state==='exempt')fields.append(node('p','','Освобождён по системе квестов.'));
      if(!archived(order)){
        if(data.manage)actions.append(actionIcon('Изменить поручение','edit',()=>showDialog('edit',order)),
          actionIcon('Проверить поручение','decision',()=>showDialog('decide',order)));
        else if(canReport(order))actions.append(actionIcon('Сдать отчёт','report',()=>showDialog('report',order)));
        if(data.developer)actions.append(actionIcon('Удалить поручение','delete',()=>showDialog('delete',order)));
      }
    }
    if(!dialog.open)dialog.showModal();
    else if(mode==='delete')actions.querySelector('button[type=button]')?.focus();
    else if(mode!=='details')fields.querySelector('input,textarea,select')?.focus();
  }

  async function load() {
    const id=++revision;
    if(!PoliceSession.get()){
      data=null;
      draw();
      status.textContent='Поручения доступны лидерам и руководству.';
      return;
    }
    if(!data)status.textContent='Загружаем поручения…';
    try{
      const result=await PolicePublicData.ministerOrders();
      if(id!==revision)return;
      data=result;
      clockOffset=Date.parse(result.now)-Date.now();
      status.textContent='';
      draw();
    }catch(e){
      if(id!==revision)return;
      data=null;
      draw();
      status.textContent=e.status===403?'Поручения доступны лидерам и руководству.':e.message;
    }
  }

  function showView() {
    const active=location.hash==='#orders';
    $('activity').hidden=active;
    $('chiefActivityControls').hidden=active;
    $('orders').hidden=!active;
    for(const link of document.querySelectorAll('.chief-view-nav a')){
      if(link.hash===(active?'#orders':'#activity'))link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    if(active)void load();
    else if(dialog.open)dialog.close();
  }

  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(!opened||saving||opened.imageBusy||opened.mode==='details')return;
    const {mode,order}=opened;
    const payload=Object.fromEntries(new FormData(form));
    if(order)Object.assign(payload,{id:order.id,version:order.version});
    if(mode==='create'||mode==='edit')payload.attachments=opened.images;
    if(mode==='report')payload.proofs=payload.proofs.split(/\r?\n/).map(v=>v.trim()).filter(Boolean);
    saving=true;
    const submit=event.submitter;
    if(submit)submit.disabled=true;
    error.textContent='';
    try{
      await PolicePublicData.writeMinisterOrder(mode,payload);
      dialog.close();
      if(mode==='decide')selectFilter('archive');
      await load();
      $('chiefOrderFeedback').textContent={
        report:'Отчёт отправлен на рассмотрение.',
        decide:'Решение сохранено. Поручение в архиве.',
        delete:'Поручение удалено.'
      }[mode]||'Поручение сохранено.';
    }catch(e){
      error.textContent=e.message;
    }finally{
      saving=false;
      if(submit)submit.disabled=false;
    }
  });

  create.addEventListener('click',()=>showDialog('create',null,create));
  dialog.querySelector('.chief-order-close').addEventListener('click',()=>{if(!saving)dialog.close();});
  dialog.addEventListener('cancel',event=>{if(saving)event.preventDefault();});
  dialog.addEventListener('close',()=>{
    if(viewer.open)viewer.close();
    opened=null;
    fields.replaceChildren();
    actions.replaceChildren();
    error.textContent='';
    (trigger?.isConnected?trigger:department).focus();
    trigger=null;
  });
  viewer.querySelector('button').addEventListener('click',()=>viewer.close());
  viewer.addEventListener('close',()=>$('chiefOrderImageContent').replaceChildren());
  department.addEventListener('change',draw);
  const filters=document.querySelectorAll('[data-order-filter]');
  function selectFilter(value) {
    filter=value;
    for(const choice of filters)choice.setAttribute('aria-pressed',String(choice.dataset.orderFilter===filter));
    draw();
  }
  for(const choice of filters)choice.addEventListener('click',()=>selectFilter(choice.dataset.orderFilter));
  window.addEventListener('hashchange',showView);
  window.addEventListener('pd-session-changed',()=>{
    data=null;
    if(dialog.open)dialog.close();
    draw();
    if(location.hash==='#orders')void load();
  });
  setInterval(()=>{
    for(const bar of grid.querySelectorAll('progress')){
      updateProgress(bar,bar.dataset.start,bar.dataset.end);
    }
  },60000);
  showView();
})();
