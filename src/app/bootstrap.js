/* eslint-disable */
// app/bootstrap.js — classic script (بدون ES Module)؛ namespace: HM.App.Bootstrap
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('./app-state.js');
    require('./router.js');
    require('../components/shell.js');
    require('../components/ui.js');
    require('../infrastructure/database.js');
    require('../services/profile-service.js');
    require('../services/snapshot-service.js');
  }
  const { loadSettingsMirror, setProfile, subscribe, state } = HM.AppState;
  const { initRouter, renderRoute } = HM.App.Router;
  const { renderShell } = HM.Components.Shell;
  const { toast } = HM.Components.UI;
  const { database } = HM.Infra.Database;
  const { ensureSeeded, getProfile } = HM.Services.Profile;
  const { refreshSnapshots } = HM.Services.Snapshot;

// Bootstrap (فاز ۱/۳/۵) — باز کردن DB، seed، پروفایل، پوسته، مسیریابی







async function bootstrap() {
  loadSettingsMirror();
  try {
    await database.open();
    await ensureSeeded();
    const profile = await getProfile();
    setProfile(profile);
  } catch (err) {
    console.error('[bootstrap]', err);
    document.getElementById('app-root').innerHTML = `
      <div class="app-frame">
        <div class="app-content" style="display:grid;place-items:center;padding:24px">
          <div class="empty-state">
            <div class="empty-icon" style="background:var(--danger-soft);color:var(--danger)">⚠</div>
            <h3 class="t-16 w-bold">ذخیره‌سازی در دسترس نیست</h3>
            <p class="t-12 c-muted" style="max-width:260px">${err?.message || 'IndexedDB در این مرورگر قابل استفاده نیست. داده‌ها ذخیره نمی‌شوند.'}</p>
          </div>
        </div>
      </div>`;
    return;
  }

  renderShell(document.getElementById('app-root'));
  initRouter();

  // بازرسم پس از تغییر داده/تنظیمات (invalidation کش PRD §11.4)
  // استثنا: onboarding ویزارد حالت‌دار است و خودش مرحله‌ها را مدیریت می‌کند
  subscribe(() => {
    if (state.booted && state.route.name !== 'onboarding') renderRoute();
  });

  state.booted = true;
  await renderRoute();

  // پس از اولین رندر: تازه‌سازی Snapshotها در پس‌زمینه
  if (state.profile) {
    refreshSnapshots().catch((err) => console.warn('[snapshots]', err));
  }
}

  HM.App = HM.App || {};
  HM.App.Bootstrap = HM.App.Bootstrap || {};
  HM.App.Bootstrap = { bootstrap };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.App.Bootstrap;
})(typeof window !== 'undefined' ? window : globalThis);
