// نقطه ورود اپلیکیشن — اسکریپت کلاسیک (بدون ES Module)
// همه ماژول‌ها پیش از این فایل با ترتیب <script> در index.html بارگذاری شده‌اند.
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};

  global.addEventListener('unhandledrejection', (e) => {
    console.error('[unhandled]', e.reason);
  });

  HM.App.Bootstrap.bootstrap().catch((err) => {
    console.error('[fatal]', err);
    const root = document.getElementById('app-root');
    if (root) {
      root.innerHTML = `
      <div class="app-frame">
        <div class="app-content" style="display:grid;place-items:center;padding:24px">
          <div class="empty-state">
            <div class="empty-icon" style="background:var(--danger-soft);color:var(--danger)">⚠</div>
            <h3 class="t-16 w-bold">خطای راه‌اندازی</h3>
            <p class="t-12 c-muted">${err?.message || 'خطای نامشخص'}</p>
            <button class="btn btn-primary btn-sm mt-12" onclick="location.reload()">تلاش مجدد</button>
          </div>
        </div>
      </div>`;
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
