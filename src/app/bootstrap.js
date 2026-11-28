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
    require('../services/auth-service.js');
    require('../services/sync-service.js');
    require('../services/snapshot-service.js');
  }
  const { loadSettingsMirror, setProfile, subscribe, state } = HM.AppState;
  const { initRouter, renderRoute } = HM.App.Router;
  const { renderShell } = HM.Components.Shell;
  const { toast } = HM.Components.UI;
  const { database } = HM.Infra.Database;
  const { ensureSeeded, ensureProfile } = HM.Services.Profile;
  const { isServerMode, restoreSession } = HM.Services.Auth;
  const { refreshSnapshots } = HM.Services.Snapshot;

// Bootstrap (فاز ۱/۳/۵) — باز کردن DB، seed، پروفایل، پوسته، مسیریابی







async function bootstrap() {
  loadSettingsMirror();
  try {
    await database.open();
    if (!isServerMode()) await ensureSeeded();
    const profile = await ensureProfile();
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

  if (isServerMode()) {
    try {
      const session = await restoreSession();
      if (!session.authenticated) location.hash = '#/login';
    } catch (err) {
      console.error('[auth-bootstrap]', err);
      document.getElementById('app-root').innerHTML = `
        <div class="app-frame"><div class="app-content" style="display:grid;place-items:center;padding:24px">
          <div class="empty-state"><div class="empty-icon" style="background:var(--danger-soft);color:var(--danger)">⚠</div>
            <h3 class="t-16 w-bold">ارتباط با سرور برقرار نشد</h3>
            <p class="t-12 c-muted" style="max-width:300px">${err?.message || 'وضعیت حساب قابل بررسی نیست.'}</p>
            <button class="btn btn-primary btn-sm mt-12" onclick="location.reload()">تلاش دوباره</button>
          </div></div></div>`;
      return;
    }
  }

  renderShell(document.getElementById('app-root'));
  initRouter();

  // Re-render current route after data or settings changes.
  subscribe(() => {
    if (state.booted) renderRoute();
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
