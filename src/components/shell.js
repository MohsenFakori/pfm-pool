// App Shell (فاز ۳) — قاب، ناوبری پایین با FAB، منوی کشویی
// الگو: ui-kit.html (Bottom nav با دکمه شناور مرکزی برای ثبت تراکنش)
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  const { icon } = HM.Components.Icons;
  const { state } = HM.AppState;
  const { escapeHtml } = HM.Components.UI;
  // QuickAdd در زمان کلیک از namespace گرفته می‌شود (صفحات بعد از shell بارگذاری می‌شوند)

const NAV_ITEMS = [
  { route: 'dashboard', label: 'خانه', ic: 'home' },
  { route: 'transactions', label: 'تراکنش‌ها', ic: 'receipt' },
  { route: 'reports', label: 'گزارش‌ها', ic: 'chart-pie' },
];

const MENU_ITEMS = [
  { route: 'dashboard', label: 'داشبورد', ic: 'home' },
  { route: 'transactions', label: 'درآمد و هزینه', ic: 'receipt' },
  { route: 'accounts', label: 'حساب‌ها', ic: 'landmark' },
  { route: 'assets', label: 'دارایی‌ها', ic: 'coins' },
  { route: 'liabilities', label: 'بدهی‌ها', ic: 'credit-card' },
  { route: 'goals', label: 'اهداف مالی', ic: 'target' },
  { route: 'budget', label: 'بودجه', ic: 'clipboard-list' },
  { route: 'pyramid', label: 'هرم درآمدی', ic: 'layers' },
  { route: 'coach', label: 'مربی مالی', ic: 'lightbulb' },
  { route: 'reports', label: 'گزارش‌ها', ic: 'chart-pie' },
  { route: 'settings', label: 'تنظیمات', ic: 'settings' }
];

function renderShell(rootEl) {
  const name = state.profile?.displayName || 'کاربر';
  const initial = name.trim().charAt(0) || 'م';
  rootEl.innerHTML = `
  <div class="app-frame">
    <div class="note warning" id="sync-warning" hidden style="margin:12px 12px 0">اطلاعات ورود شما به حساب سرور متصل است، اما داده‌های مالی هنوز فقط در همین دستگاه ذخیره می‌شوند و Sync چنددستگاهی فعال نشده است.</div>
    <div class="note warning" id="email-verification-warning" hidden style="margin:12px 12px 0">ایمیل حساب شما هنوز تأیید نشده است. برای فعال‌شدن امکاناتی مانند خرید، ایمیل خود را تأیید کنید. <button type="button" id="resend-verification" class="link-btn">ارسال دوباره لینک</button></div>
    <main class="app-content" id="app-content" aria-live="polite"></main>

    <nav class="bottom-nav" aria-label="ناوبری اصلی">
      ${NAV_ITEMS.slice(0, 2).map((n) => navBtn(n)).join('')}
      <button class="nav-fab" id="fab-add" aria-label="ثبت سریع تراکنش" title="ثبت سریع تراکنش">
        ${icon('plus', 'icon-lg')}
      </button>
      ${NAV_ITEMS.slice(2).map((n) => navBtn(n)).join('')}
    </nav>

    <div class="drawer" id="drawer" aria-hidden="true">
      <div class="drawer-backdrop" data-act="close-drawer"></div>
      <div class="drawer-panel" role="menu" aria-label="منوی اصلی">
        <div class="flex items-center gap-3 mb-4" style="padding:0 8px">
          <div class="avatar">${escapeHtml(initial)}</div>
          <div class="flex flex-col grow" style="min-width:0">
            <span class="text-[14px/1.7] font-bold" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(name)}</span>
            <span class="text-[11px/1.6] text-fg-muted">واحد ثبت مبالغ: تومان</span>
          </div>
        </div>
        <div class="flex flex-col gap-2" id="drawer-items">
          ${MENU_ITEMS.map((m) => `
            <button class="drawer-item" data-route="${m.route}" role="menuitem">
              ${icon(m.ic, 'icon-lg')}
              <span class="grow">${m.label}</span>
            </button>`).join('')}
        </div>
        <button class="drawer-item" id="drawer-logout" role="menuitem" hidden>${icon('log-out', 'icon-lg')}<span class="grow">خروج از حساب</span></button>
        <p class="text-[9px/1.5] text-fg-subtle text-center mt-4" style="margin-bottom:0">همراه مالی · نسخه ۱٫۰٫۰</p>
        <p class="text-[9px/1.5] text-fg-subtle text-center" style="margin:4px 0 0">${state.authUser ? 'همگام‌سازی مالی هنوز فعال نشده است' : 'داده‌ها فقط در همین مرورگر ذخیره می‌شوند'}</p>
      </div>
    </div>

    <div class="app-overlays" id="app-overlays"></div>
  </div>`;

  rootEl.querySelector('#fab-add').addEventListener('click', () => HM.Pages.QuickAdd.openQuickAdd());
  rootEl.addEventListener('click', (event) => {
    if (event.target.closest('[data-open-drawer]')) toggleDrawer(true);
  });
  const drawer = rootEl.querySelector('#drawer');
  drawer.querySelector('.drawer-backdrop').addEventListener('click', () => toggleDrawer(false));
  drawer.querySelectorAll('[data-route]').forEach((btn) => {
    btn.addEventListener('click', () => {
      toggleDrawer(false);
      location.hash = `#/${btn.dataset.route}`;
    });
  });
  root.querySelector('#resend-verification')?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      await HM.Services.Auth.sendVerification();
      HM.Components.UI.toast('لینک تأیید دوباره ارسال شد.', 'success');
    } catch (error) {
      HM.Components.UI.toast(error?.message || 'ارسال ایمیل انجام نشد.', 'error');
    } finally {
      button.disabled = false;
    }
  });
  root.querySelector('#drawer-logout')?.addEventListener('click', async () => {
    try {
      await HM.Services.Auth.logout();
      toggleDrawer(false);
      location.hash = '#/login';
    } catch (error) {
      HM.Components.UI.toast(error?.message || 'خروج از حساب انجام نشد.', 'error');
    }
  });
  updateNavActive();
}

function navBtn(n) {
  return `
  <button class="nav-btn" data-nav="${n.route}" aria-label="${n.label}">
    ${icon(n.ic, 'icon-lg')}
    <span class="nav-label">${n.label}</span>
  </button>`;
}

function updateNavActive() {
  const current = state.route.name;
  const bottomNav = document.querySelector('.bottom-nav');
  const authRoute = current === 'login' || current === 'register';
  const fab = document.getElementById('fab-add');
  const drawer = document.getElementById('drawer');
  if (bottomNav) bottomNav.hidden = authRoute;
  if (fab) fab.hidden = authRoute;
  if (drawer) drawer.style.display = authRoute ? 'none' : '';
  const logout = document.getElementById('drawer-logout');
  if (logout) logout.hidden = !state.authUser;
  const serverAuth = Boolean(state.authUser && HM.Services?.Auth?.isServerMode());
  const syncWarning = document.getElementById('sync-warning');
  if (syncWarning) syncWarning.hidden = !serverAuth;
  const verificationWarning = document.getElementById('email-verification-warning');
  if (verificationWarning) verificationWarning.hidden = !(serverAuth && !state.authUser.email_verified);
  document.querySelectorAll('.nav-btn[data-nav]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.nav === current);
    btn.setAttribute('aria-current', btn.dataset.nav === current ? 'page' : 'false');
  });
  document.querySelectorAll('.drawer-item[data-route]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.route === current);
  });
}

function toggleDrawer(open) {
  const drawer = document.getElementById('drawer');
  if (!drawer) return;
  drawer.classList.toggle('open', open);
  drawer.setAttribute('aria-hidden', String(!open));
}

/** سربرگ صفحات ثانویه (ui-kit: Header با دکمه بازگشت) */
function pageHeader({ title, subtitle = null, backRoute = null, actionsHtml = '' }) {
  return `
  <div class="page-head">
    ${backRoute
      ? `<button class="btn-icon btn-icon-sm" data-nav-to="${backRoute}" aria-label="بازگشت">${icon('chevron-right', 'icon-lg')}</button>`
      : '<span style="width:34px"></span>'}
    <div class="flex flex-col grow" style="min-width:0">
      <span class="page-title" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(title)}</span>
      ${subtitle ? `<span class="text-[11px/1.6] text-fg-muted">${subtitle}</span>` : ''}
    </div>
    <div class="flex items-center gap-2">
      ${actionsHtml}
      <button class="btn-icon btn-icon-sm" data-open-drawer aria-label="باز کردن منوی اصلی" title="منوی اصلی">${icon('menu', 'icon-lg')}</button>
    </div>
  </div>`;
}

function wirePageHeader(root) {
  root.querySelectorAll('[data-nav-to]').forEach((btn) => {
    btn.addEventListener('click', () => { location.hash = `#/${btn.dataset.navTo}`; });
  });
}

  HM.Components.Shell = { renderShell, updateNavActive, toggleDrawer, pageHeader, wirePageHeader };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Components.Shell;
})(typeof window !== 'undefined' ? window : globalThis);
