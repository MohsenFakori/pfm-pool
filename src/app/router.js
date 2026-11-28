// Router هش‌محور (فاز ۱/۳) — مسیرها، پارامتر، بازرسم صفحه جاری
// اسکریپت کلاسیک: صفحات در زمان فراخوانی از namespace گرفته می‌شوند (روتر پیش از صفحات بارگذاری می‌شود)
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  const { state } = HM.AppState;
  const { updateNavActive, toggleDrawer } = HM.Components.Shell;

  // مسیر → نام صفحه در HM.Pages (resolve در زمان mount)
  const ROUTES = {
    dashboard: 'Dashboard',
    transactions: 'Transactions',
    accounts: 'Accounts',
    assets: 'Assets',
    liabilities: 'Liabilities',
    goals: 'Goals',
    budget: 'Budget',
    pyramid: 'Pyramid',
    coach: 'Coach',
    reports: 'Reports',
    settings: 'Settings',
    login: 'Auth',
    register: 'Auth'
  };

  function resolveMount(name) {
    const page = HM.Pages[ROUTES[name]];
    return (page && typeof page.mount === 'function') ? page.mount : null;
  }

  function parseHash() {
  const raw = (location.hash || '#/dashboard').replace(/^#\/?/, '');
  const [path, query] = raw.split('?');
  const name = path || 'dashboard';
  const params = {};
  if (query) {
    for (const part of query.split('&')) {
      const [k, v = ''] = part.split('=');
      if (k) params[decodeURIComponent(k)] = decodeURIComponent(v);
    }
  }
  return { name: ROUTES[name] ? name : 'dashboard', params };
}

  function navigate(name, params = {}) {
    const q = Object.entries(params).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
    location.hash = `#/${name}${q ? `?${q}` : ''}`;
  }

  let rendering = false;
  async function renderRoute() {
    if (rendering) return; // جلوگیری از رندر موازی
    rendering = true;
    try {
      let { name, params } = parseHash();
      if (HM.Services.Auth?.isServerMode()) {
        const isAuthRoute = name === 'login' || name === 'register';
        if (!state.authUser && !isAuthRoute) {
          location.hash = '#/login';
          name = 'login';
          params = {};
        } else if (state.authUser && isAuthRoute) {
          location.hash = '#/dashboard';
          name = 'dashboard';
          params = {};
        }
      }
      state.route = { name, params };
      const mount = resolveMount(name);
      const content = document.getElementById('app-content');
      if (!content) return;
      toggleDrawer(false);
      content.scrollTop = 0;
      try {
        await mount(content, params);
      } catch (err) {
        console.error(`[route:${name}]`, err);
        content.innerHTML = `
          <div class="page">
            <div class="empty-state">
              <div class="empty-icon" style="background:var(--danger-soft);color:var(--danger)">⚠</div>
              <h4 class="t-15 w-bold">بارگذاری صفحه با خطا مواجه شد</h4>
              <p class="t-12 c-muted">${err?.message || 'خطای نامشخص'}</p>
              <button class="btn btn-primary btn-sm mt-8" onclick="location.reload()">بارگذاری مجدد</button>
            </div>
          </div>`;
      }
      updateNavActive();
    } finally {
      rendering = false;
    }
  }

  function initRouter() {
    window.addEventListener('hashchange', () => renderRoute());
  }

  /** بازرسم صفحه جاری (پس از تغییر داده) */
  function refresh() {
    return renderRoute();
  }

  function routeLink(name, params) {
    const q = Object.entries(params || {}).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
    return `#/${name}${q ? `?${q}` : ''}`;
  }

  HM.App = HM.App || {};
  HM.App.Router = { navigate, renderRoute, initRouter, refresh, routeLink, parseHash, ROUTES };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.App.Router;
})(typeof window !== 'undefined' ? window : globalThis);
