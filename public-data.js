(() => {
  'use strict';

  const rest = 'https://pbwgvyhchpzmgqjyqxzv.supabase.co/rest/v1/';
  const headers = Object.freeze({Accept: 'application/json', apikey: 'sb_publishable_l6R3hT6T4mygoHEy_-kAaw_ZGNevOhN'});
  const newsPreview = 'id,category,category_color,title,image_url';
  const newsPost = newsPreview + ',body,body_html,created_at';
  const registryColumns = 'id,department,nickname,account_number,punishment_type,article,reason,evidence_url,issued_by,redemption_type,redemption_proof_url,redemption_proof_label,status,issued_at,paid_at,paid_by,created_at,updated_at,version';

  function url(resource, query) {
    return rest + resource + (query ? '?' + new URLSearchParams(query) : '');
  }

  const urls = Object.freeze({
    binder: url('pd_homepage_binder', {select:'background_color,background_url,links,version,buttons,tile_order,tile_titles',id:'eq.1'}),
    handbook: url('pd_handbook_sections', {select:'slug,title,sort_order,is_important',order:'sort_order.asc'}),
    leadership: url('pd_portal_leadership', {select: 'slot,nickname,avatar_url,vk_url,forum_url,gender'}),
    leadershipOrder: url('pd_leadership_order', {select: 'slots,version', id: 'eq.1'}),
    staffOnline: url('rpc/pd_public_staff_online'),
    thefts: url('pd_theft_snapshot', {select: 'payload', id: 'eq.1'}),
    registry: url('pd_punishments', {select: registryColumns, order: 'status.asc,issued_at.desc,id.desc', limit: 100, offset: 0})
  });

  async function read(address, signal, fetcher = window.fetch.bind(window)) {
    const response = await fetcher(address, {
      headers, cache: 'no-store', credentials: 'omit', signal: signal ?? AbortSignal.timeout(15000)
    });
    if (!response.ok) throw new Error('Supabase HTTP ' + response.status);
    return response.json();
  }

  async function readRows(address, signal) {
    const rows = await read(address, signal);
    if (!Array.isArray(rows)) throw new Error('Некорректный ответ Supabase');
    return rows;
  }

  async function callRpc(name, body, signal) {
    const response = await window.fetch(url('rpc/' + name), {
      method: 'POST', headers: {...headers, 'Content-Type': 'application/json'},
      credentials: 'omit', cache: 'no-store', signal: signal ?? AbortSignal.timeout(15000),
      body: JSON.stringify(body)
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data || data.ok === false) {
      const status = response.ok ? (data?.status ?? 502) : response.status;
      const message = data?.error || (data?.code==='PT404' || (['pd_minister_order_write','pd_finish_exam_review','pd_quest_focus','pd_remove_quest_exchange','pd_change_chief_work','pd_save_quest_reward','pd_quest_record_chief_exchange','pd_quest_set_exchange_marker','pd_set_bonus_queue_status','pd_set_site_version_importance','pd_gatherings_read','pd_gatherings_write','pd_self_rename','pd_save_profile_details','pd_site_change_role','pd_set_prime','pd_quest_roster_account','pd_portal_section','pd_battle_pass_read','pd_bonus_read','pd_complaint_vk','pd_complaint_vk_config'].includes(name) && /^PT4[0-9]{2}$/.test(data?.code||'')) ? data.message : '') || (status === 401 ? 'Сессия истекла' :
        status === 403 ? 'Недостаточно прав' : 'Не удалось загрузить данные (' + status + ')');
      throw Object.assign(new Error(message), {status});
    }
    return data;
  }

  function requireSession(token = window.PoliceSession?.get()) {
    if (!token) throw Object.assign(new Error('Войдите в профиль'), {status: 401});
    return token;
  }

  function section(name, slug = null, signal) {
    return callRpc('pd_portal_section',{p_token:requireSession(),p_section:name,p_slug:slug},signal);
  }

  function avatarItem({avatar_path, ...item}) {
    const avatarBase = new URL('/storage/v1/object/public/ws-avatars/', rest).href;
    return {
      ...item,
      avatar_url: item.avatar_url || (avatar_path ? avatarBase + avatar_path.split('/').map(encodeURIComponent).join('/') : null)
    };
  }

  async function admin(resource, search, token) {
    const data = await callRpc('pd_admin_read',{
      p_session_token:requireSession(token),p_resource:resource,p_search:search
    });
    if (resource === 'users' || resource === 'role-users') data.items = data.items.map(avatarItem);
    return data;
  }

  const pendingSessions = new Map();
  async function session(token) {
    const current = requireSession(token);
    if (!pendingSessions.has(current)) {
      pendingSessions.set(current,admin('me',undefined,current).finally(()=>pendingSessions.delete(current)));
    }
    return pendingSessions.get(current);
  }

  window.PolicePublicData = Object.freeze({
    admin,
    suggestions: before => callRpc('pd_portal_suggestions_read',{p_token:requireSession(),p_before:before||null}),
    registryAuthorNames: logins => callRpc('pd_registry_author_names',{p_logins:logins}),
    saveQuestReward: (id,data) => callRpc('pd_save_quest_reward',{
      p_token:requireSession(),p_id:id,p_title:data.title,
      p_cost:data.cost===''?null:Number(data.cost),p_conditions:data.conditions
    }),
    removeQuestExchange: (track,source,id) => callRpc('pd_remove_quest_exchange',{
      p_token:requireSession(),p_track:track,p_source:source,p_id:id
    }),
    recordChiefExchange: data => callRpc('pd_quest_record_chief_exchange',{
      p_token:requireSession(),p_id:data.id,p_member:data.member_id,p_date:data.event_date,
      p_amount:Number(data.amount),p_description:data.description
    }),
    setQuestExchangeThawed: (id,thawed) => callRpc('pd_quest_set_exchange_marker',{
      p_token:requireSession(),p_id:String(id),p_thawed:thawed
    }),
    changeChiefWork: (action,source,id,data=null) => callRpc('pd_change_chief_work',{
      p_token:requireSession(),p_action:action,p_source:source,p_id:id,p_data:data
    }),
    questBalanceAudit: offset => callRpc('pd_quest_balance_audit',{p_token:requireSession(),p_offset:offset}),
    async roleDirectory(offset = 0) {
      const data = await callRpc('pd_role_directory',{p_token:requireSession(),p_offset:offset});
      return {...data,items:data.items.map(avatarItem)};
    },
    ministerOrders: () => callRpc('pd_minister_orders',{p_token:requireSession()}),
    ministerOrderImages: id => callRpc('pd_minister_order_images',{p_token:requireSession(),p_id:id}),
    writeMinisterOrder: (action,data) => callRpc('pd_minister_order_write',{
      p_token:requireSession(),p_action:action,p_data:data
    }),
    employeeActivity: (metric,period) => callRpc('pd_employee_activity',{p_metric:metric,p_period:period}),
    activityAvatars: names => callRpc('pd_activity_avatars',{p_names:names}),
    gatherings: (view,id=null,offset=0) => callRpc('pd_gatherings_read',{
      p_view:view,p_id:id,p_offset:offset,p_token:window.PoliceSession?.get() || null
    }),
    renameProfile: nickname => callRpc('pd_self_rename',{p_token:requireSession(),p_nickname:nickname}),
    writeGathering: (action,data) => callRpc('pd_gatherings_write',{
      p_token:requireSession(),p_action:action,p_data:data
    }),
    noticeHistory: (token,cursor=null,mark=false) => callRpc('pd_site_notice_history',{
      p_token:requireSession(token),p_before:cursor?.created_at??null,p_before_id:cursor?.id??null,p_mark:mark
    }),
    complaintVk: (action='status') => callRpc('pd_complaint_vk',{
      p_token:requireSession(),p_action:action
    }),
    complaintVkConfig: ({group=null,confirmation=null,key=null}={}) => callRpc('pd_complaint_vk_config',{
      p_token:requireSession(),p_group:group,p_confirmation:confirmation,p_key:key
    }),
    siteNotices: token => callRpc('pd_site_notices',{p_token:requireSession(token)}),
    seeSiteNotices: ids => callRpc('pd_site_notice_seen',{p_token:requireSession(),p_ids:ids}),
    touchSession: token => callRpc('pd_site_session_touch',{p_token:requireSession(token)}),
    portalActivity: (token,section,target) => callRpc('pd_portal_activity',{p_token:token,p_section:section,p_target:target}),
    portalOnline: token => callRpc('pd_portal_online',{p_token:token}),
    setPrime: (role,department) => callRpc('pd_set_prime',{p_token:requireSession(),p_role:role,p_department:department}),
    changeSiteRole: (login,entry,revoke) => callRpc('pd_site_change_role',{
      p_token:requireSession(),p_target:login,p_role:entry.role,p_department:entry.department,p_revoke:revoke
    }),
    saveProfileDetails: data => callRpc('pd_save_profile_details',{p_token:requireSession(),p_data:data}),
    questRosterAccount: (action,data) => callRpc('pd_quest_roster_account',{p_token:requireSession(),p_action:action,p_data:data}),
    publicProfile: (login,nick) => callRpc('pd_public_profile',{p_login:login,p_nick:nick}),
    session,
    login: (login,password) => callRpc('pd_portal_login',{p_login:login,p_password:password}),
    logout: token => callRpc('ws_profile_logout',{p_session_token:requireSession(token)}),
    protectedRead: (resource,filters = {}) => callRpc('pd_portal_read',{
      p_session_token:requireSession(),p_resource:resource,p_filters:filters
    }),
    registrations: (status,offset) => callRpc('pd_registration_list',{p_token:requireSession(),p_status:status,p_offset:offset}),
    battlePassCatalog: () => callRpc('pd_battle_pass_catalog',{p_token:requireSession()}),
    battlePassOnline: token => callRpc('pd_battle_pass_online',{p_token:requireSession(token)}),
    battlePass: (view,season,token=window.PoliceSession?.get()) => callRpc('pd_battle_pass_read',{
      p_view:view,p_season:season||null,p_token:requireSession(token)
    }),
    questFocus: () => callRpc('pd_quest_focus',{}),
    saveQuestFocus: (title,description,version) => callRpc('pd_quest_focus',{
      p_token:requireSession(),p_title:title,p_description:description,p_version:version
    }),
    finishExamReview: (id,marks) => callRpc('pd_finish_exam_review',{
      p_token:requireSession(),p_id:id,p_marks:marks
    }),
    questWorkspace: resource => callRpc('pd_quest_workspace',{
      p_resource:resource,p_session_token:requireSession()
    }),
    urls,
    prefetch: (address, fetcher) => read(address, AbortSignal.timeout(8000), fetcher),
    async binder(signal) {
      const [settings] = await readRows(urls.binder,signal);
      if (!Array.isArray(settings?.links)) throw Error('Настройки биндера недоступны');
      return settings;
    },
    async binderGuides(edit = false) {
      const data = await callRpc('pd_binder_guide_read',edit ? {p_session_token:requireSession()} : {});
      return data.items;
    },
    async binderGuide(id,edit = false) {
      const data = await callRpc('pd_binder_guide_read',{
        p_id:id,...(edit ? {p_session_token:requireSession()} : {})
      });
      return data.section;
    },
    newsPreviews: () => readRows(url('pd_news_posts', {
      select:newsPreview + ',body', order:'created_at.desc,id.desc', limit:5
    })),
    newsFeed: (offset, limit) => readRows(url('pd_news_posts', {
      select:newsPost, order:'created_at.desc,id.desc', offset, limit
    })),
    async newsPost(id) {
      const [post] = await readRows(url('pd_news_posts', {select:newsPost, id:'eq.' + id, limit:1}));
      return post;
    },
    personnelFiles: (department, archived, offset, id) => callRpc('pd_admin_personnel_files', {
      p_session_token:requireSession(), p_department:department,
      p_archived:archived, p_offset:offset, p_id:id
    }),
    chiefVkSettings: () => callRpc('pd_chief_vk_settings',{p_session_token:requireSession()}),
    leadershipAccess: () => callRpc('pd_leadership_access', {p_session_token:requireSession()}),
    bonus: (view,status,before) => callRpc('pd_bonus_read',{
      p_token:['cases','scratch'].includes(view) ? (window.PoliceSession?.get() || '') : requireSession(),
      p_view:view, p_status:status, p_before:before
    }),
    playerBonusHistory: (login,status,before) => callRpc('pd_player_bonus_history',{
      p_token:requireSession(),p_login:login,p_status:status,p_before:before??null
    }),
    setBonusQueueStatus: (id,version,status) => callRpc('pd_set_bonus_queue_status',{
      p_token:requireSession(),p_id:id,p_version:version,p_status:status
    }),
    personalProfile: (offset = 0) => callRpc('pd_self_profile', {
      p_session_token:requireSession(), p_offset:offset
    }),
    async siteVersions(filter,before=null) {
      const data = await callRpc('pd_site_version_feed',{
        p_session_token:requireSession(),p_filter:filter,
        p_before_at:before?.created_at??null,p_before:before?.record_number??null,
        p_before_important:before?.is_important??null
      });
      return {...data,items:data.items.map(avatarItem)};
    },
    setSiteVersionImportance: (id,version,important) => callRpc('pd_set_site_version_importance',{
      p_token:requireSession(),p_id:id,p_version:version,p_important:important
    }),
    adminNews: offset => callRpc('pd_admin_news', {
      p_session_token:requireSession(), p_offset:offset
    }),
    handbook: signal => readRows(urls.handbook, signal),
    async handbookSection(slug, signal) {
      const select = 'slug,title,body_html,version,is_important';
      const [section] = await readRows(url('pd_handbook_sections', {select, slug:'eq.' + slug, limit:1}), signal);
      if (!section) throw Error('Раздел справочника не найден');
      return section;
    },
    leadership: signal => readRows(urls.leadership, signal),
    async leadershipOrder(signal) {
      const [layout] = await readRows(urls.leadershipOrder, signal);
      if (!Array.isArray(layout?.slots) || !Number.isInteger(layout.version)) throw new Error('Не удалось загрузить порядок руководства');
      return layout;
    },
    async chiefs(signal) {
      const data = await section('chiefs',null,signal);
      if (data?.ok !== true || !Array.isArray(data.items)) throw new Error('Не удалось получить список шефов');
      return data;
    },
    homePoliceStatistics: (period, signal) => read(url('rpc/pd_home_police_statistics', {p_period:period}), signal),
    async staffOnline(signal) {
      const result = await read(urls.staffOnline, signal);
      const isCount = value => value === null || (Number.isInteger(value) && value >= 0);
      if (!isCount(result?.count) || !Array.isArray(result.hours) || result.hours.length !== 24 ||
        !Array.isArray(result.days) || result.days.length !== 30 || !result.hours.every(isCount) || !result.days.every(isCount))
        throw new Error('Не удалось загрузить онлайн сотрудников');
      return result;
    },
    async chiefTerms(signal) {
      const snapshot = await section('chief-terms',null,signal);
      if (!Array.isArray(snapshot?.entries)) throw new Error('Сроки из таблицы пока недоступны');
      return snapshot;
    },
    homeEmployeeRanks: (period, signal) =>
      read(url('rpc/pd_home_employee_ranks', {p_period:period}), signal),
    async thefts(signal) {
      const [snapshot] = await readRows(urls.thefts, signal);
      return snapshot?.payload;
    },
    async theftPortal(section, signal) {
      const select = {
        current: 'updated_at,active:payload->active',
        players: 'updated_at,players:payload->players,totals:payload->totals',
        police: 'updated_at,weeks:payload->weeks,profiles_available:payload->profiles_available'
      }[section];
      const [snapshot] = await readRows(url('pd_theft_portal_snapshot', {select, section: 'eq.' + (section === 'players' ? 'archive' : section)}), signal);
      if (!snapshot) throw new Error('Данные пока недоступны');
      return snapshot;
    },
    async theftHistory(search, offset, signal) {
      const page = await read(url('rpc/pd_public_theft_history', {p_search: search, p_offset: offset}), signal);
      if (!page || !Array.isArray(page.items)) throw new Error('История пока недоступна');
      return page;
    },
    range: signal => section('bonuses',null,signal),
    async exams() {
      const data = await section('exams');
      if (data?.ok !== true || !Array.isArray(data.exams)) throw new Error('Не удалось получить список экзаменов');
      return data;
    },
    async exam(slug) {
      const data = await section('exams',slug);
      if (data?.ok !== true || !data.exam) throw new Error('Экзамен недоступен');
      return data;
    },
    punishmentPermissions: token => callRpc('pd_punishment_permissions',{p_token:requireSession(token)}),
    punishmentAudit: (token, before, signal) => callRpc('pd_punishment_audit',{
      p_token:requireSession(token),p_before:before
    },signal),
    async registry(offset = 0) {
      const address = new URL(urls.registry);
      address.searchParams.set('offset', offset);
      const items = await readRows(address.href);
      return {items, next_offset: items.length === 100 ? offset + 100 : null};
    }
  });
})();
