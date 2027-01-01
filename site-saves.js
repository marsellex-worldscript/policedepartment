(() => {
  'use strict';
  const useEdge = window.PoliceSiteSaveRoutes;
  if (!useEdge || window.__policeSiteSavesInstalled) return;
  window.__policeSiteSavesInstalled = true;

  const fetchOriginal = window.fetch.bind(window);
  const renderOrigin = 'https://police-api-bqyk.onrender.com';
  const edgeRoot = 'https://pbwgvyhchpzmgqjyqxzv.supabase.co/functions/v1/site-saves';
  const sessionHeader = /^Bearer [a-f0-9]{64}$/i;

  window.fetch = function fetchSiteSave(input, init) {
    const method = String(init?.method || input?.method || 'GET').toUpperCase();
    if (method === 'GET' || method === 'HEAD') return fetchOriginal(input,init);
    let url;
    try {
      url = new URL(input instanceof Request ? input.url : input,window.location.href);
    } catch {
      return fetchOriginal(input,init);
    }
    if (url.origin !== renderOrigin || !useEdge(method,url.pathname)) return fetchOriginal(input,init);
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    if (!sessionHeader.test(headers.get('Authorization') || '')) return fetchOriginal(input,init);

    const destination = edgeRoot+url.pathname+url.search;
    const options = {...init,method,headers,credentials:'omit',redirect:'error',cache:'no-store'};
    // A failed write may already have committed. Never repeat it against the old server.
    if (!(input instanceof Request)) return fetchOriginal(destination,options);
    const request = new Request(input,init);
    options.signal = request.signal;
    return request.arrayBuffer().then(body => fetchOriginal(destination,{...options,body}));
  };
})();
