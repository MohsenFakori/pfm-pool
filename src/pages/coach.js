/* eslint-disable */
// pages/coach.js — classic script (بدون ES Module)؛ namespace: HM.Pages.Coach
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../components/icons.js');
    require('../components/shell.js');
    require('../components/ui.js');
    require('../app/app-state.js');
    require('../services/coach-service.js');
    require('../utils/formatters.js');
    require('../app/router.js');
  }
  const { icon } = HM.Components.Icons;
  const { pageHeader, wirePageHeader } = HM.Components.Shell;
  const { escapeHtml, openBottomSheet, closeBottomSheet, confirmDialog, emptyState, skeletonList, badge, toast, runAction } = HM.Components.UI;
  const { state, fmtOpts } = HM.AppState;
  const { generateRecommendations, listRecommendations, actOnRecommendation } = HM.Services.Coach;
  const { formatDateTime } = HM.Utils.Formatters;
  const { navigate } = HM.App.Router;

// مربی مالی (فاز ۹، P1) — یک اقدام اصلی + چند تکمیلی؛ قبول/رد/تعویق؛ برنامه بازبینی







async function mount(root) {
  root.innerHTML = `<div class="page">${skeletonList(4)}</div>`;

  await generateRecommendations({ persist: true });
  const all = await listRecommendations();
  const opts = fmtOpts();

  const active = all.filter((r) => r.status === 'active' || (r.status === 'postponed' && r.postponeUntil && r.postponeUntil <= new Date().toISOString()));
  const primary = active.find((r) => r.priority === 'primary') || null;
  const supporting = active.filter((r) => r !== primary);
  const acted = all.filter((r) => ['accepted', 'dismissed', 'completed', 'postponed'].includes(r.status)).filter((r) => r.status !== 'postponed' || !r.postponeUntil || r.postponeUntil > new Date().toISOString());

  root.innerHTML = `
  ${pageHeader({ title: 'مربی مالی', subtitle: 'قاعده‌محور، شفاف، بدون وعده بازده', backRoute: 'dashboard' })}
  <div class="page">
    ${primary ? `
    <div class="card card-strong card-pad-lg mb-3" style="border-color:rgba(255,127,0,.35)">
      <div class="flex items-center gap-3 mb-2">
        <div class="stat-icon cta">${icon('lightbulb', 'icon-sm')}</div>
        <div class="flex flex-col grow">
          <span class="text-[10px/1.5] text-cta">اقدام اصلی</span>
          <span class="text-[15px/1.6] font-bold">${escapeHtml(primary.title)}</span>
        </div>
      </div>
      <div class="flex flex-col gap-2 mb-3">
        <div class="flex items-center gap-2"><span class="text-[10px/1.5] text-fg-muted font-semibold" style="min-width:52px">چرا؟</span><span class="text-[12px/1.6] text-fg-muted grow">${escapeHtml(primary.explanation)}</span></div>
        <div class="flex items-center gap-2"><span class="text-[10px/1.5] text-fg-muted font-semibold" style="min-width:52px">اثر</span><span class="text-[12px/1.6] text-fg-muted grow">${escapeHtml(primary.expectedImpact)}</span></div>
      </div>
      <div class="flex items-center gap-2">
        <button class="btn btn-cta btn-sm grow" data-act-goto="${escapeHtml(primary.suggestedAction?.page || '#/dashboard')}">${escapeHtml(primary.suggestedAction?.label || 'مشاهده')}</button>
        <button class="btn btn-glass btn-sm" data-accept="${primary.id}">قبول</button>
        <button class="btn btn-ghost btn-sm" data-more="${primary.id}">گزینه‌ها</button>
      </div>
    </div>` : ''}

    ${supporting.length > 0 ? `
    <div class="section-head">
      <p class="section-title">اقدام‌های تکمیلی</p>
    </div>
    <div class="flex flex-col gap-10 mb-3">
      ${supporting.map((r) => `
      <div class="card card-glass card-pad-lg">
        <div class="flex items-center gap-10 mb-2">
          <div class="stat-icon ${cadenceIcon(r.cadence).kind}">${icon(cadenceIcon(r.cadence).icon, 'icon-sm')}</div>
          <div class="flex flex-col grow">
            <span class="text-[13px/1.6] font-bold">${escapeHtml(r.title)}</span>
            <span class="text-[10px/1.5] text-fg-muted">${r.cadence === 'weekly' ? 'بازبینی هفتگی' : 'بازبینی ماهانه'}</span>
          </div>
        </div>
        <p class="text-[11px/1.6] text-fg-muted" style="margin:0 0 8px;line-height:1.8">${escapeHtml(r.explanation)}</p>
        <div class="flex items-center gap-2">
          <button class="btn btn-glass btn-sm grow" data-act-goto="${escapeHtml(r.suggestedAction?.page || '#/dashboard')}">${escapeHtml(r.suggestedAction?.label || 'مشاهده')}</button>
          <button class="btn btn-ghost btn-sm" data-more="${r.id}">گزینه‌ها</button>
        </div>
      </div>`).join('')}
    </div>` : ''}

    ${active.length === 0 ? emptyState({
      icon: 'check-circle', title: 'پیشنهاد فعلی جدیدی نیست',
      message: 'همه پیشنهادهای فعال تعیین تکلیف شده‌اند. با تغییر داده مالی، مربی دوباره ارزیابی می‌کند.'
    }) : ''}

    <!-- برنامه بازبینی (PRD §10.11) -->
    <div class="card card-glass card-pad-lg mb-3">
      <p class="section-title mb-2.5">برنامه بازبینی</p>
      <div class="flex flex-col gap-2">
        <div class="flex items-center gap-2.5 justify-between">
          <span class="flex items-center gap-2 text-[12px/1.6] text-fg-muted">${icon('zap', 'icon-xs text-cta')}ثبت سریع هزینه‌ها</span>
          <span class="text-[10px/1.5] text-fg-subtle">هر روز — دکمه +</span>
        </div>
        <div class="flex items-center gap-2.5 justify-between">
          <span class="flex items-center gap-2 text-[12px/1.6] text-fg-muted">${icon('calendar', 'icon-xs text-brand')}پیشنهادهای هفتگی</span>
          <span class="text-[10px/1.5] text-fg-subtle tabular-nums">${escapeHtml(String(active.filter((r) => r.cadence === 'weekly').length))} مورد</span>
        </div>
        <div class="flex items-center gap-2.5 justify-between">
          <span class="flex items-center gap-2 text-[12px/1.6] text-fg-muted">${icon('calendar-days', 'icon-xs text-success')}پیشنهادهای ماهانه</span>
          <span class="text-[10px/1.5] text-fg-subtle tabular-nums">${escapeHtml(String(active.filter((r) => r.cadence === 'monthly').length))} مورد</span>
        </div>
      </div>
    </div>

    ${acted.length > 0 ? `
    <div class="section-head">
      <p class="section-title">سوابق تصمیم‌ها</p>
    </div>
    <div class="list">
      ${acted.slice(0, 8).map((r) => `
      <div class="list-row static">
        <div class="stat-icon ${statusMeta(r.status).kind}">${icon(statusMeta(r.status).icon, 'icon-sm')}</div>
        <div class="flex flex-col grow" style="min-width:0">
          <span class="text-[12px/1.6] font-medium" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(r.title)}</span>
          <span class="text-[10px/1.5] text-fg-muted">${escapeHtml(statusMeta(r.status).label)} · ${escapeHtml(formatDateTime(r.updatedAt, opts))}</span>
        </div>
        ${r.status === 'dismissed' || r.status === 'completed' ? `<button class="btn btn-ghost btn-sm" data-reset="${r.id}">${icon('rotate-ccw', 'icon-xs')}</button>` : ''}
      </div>`).join('')}
    </div>` : ''}

    <div class="note mt-4">${icon('shield', 'icon-sm')}<span>مربی پیشنهاد می‌دهد؛ هیچ اقدام مالی بدون تأیید صریح شما اجرا نمی‌شود. وعده بازده یا نتیجه قطعی داده نمی‌شود — پیشنهادها قاعده‌محور و قابل توضیح‌اند.</span></div>
  </div>`;

  wirePageHeader(root);
  root.querySelectorAll('[data-act-goto]').forEach((b) => b.addEventListener('click', () => {
    const link = b.dataset.actGoto.replace('#/', '');
    navigate(link.split('?')[0], Object.fromEntries(new URLSearchParams(link.split('?')[1] || '')));
  }));
  root.querySelectorAll('[data-accept]').forEach((b) => b.addEventListener('click', async () => {
    const res = await runAction(() => actOnRecommendation(b.dataset.accept, 'accept'), { successMessage: 'پیشنهاد پذیرفته شد' });
    if (res.ok) refresh();
  }));
  root.querySelectorAll('[data-reset]').forEach((b) => b.addEventListener('click', async () => {
    const res = await runAction(() => actOnRecommendation(b.dataset.reset, 'reset'), { successMessage: 'پیشنهاد دوباره فعال شد' });
    if (res.ok) refresh();
  }));
  root.querySelectorAll('[data-more]').forEach((b) => b.addEventListener('click', () => {
    const rec = all.find((r) => r.id === b.dataset.more);
    if (rec) openDecisionSheet(rec, refresh);
  }));

  function refresh() { mount(root, {}); }
}

function cadenceIcon(cadence) {
  return cadence === 'weekly'
    ? { icon: 'calendar', kind: 'brand' }
    : { icon: 'calendar-days', kind: 'success' };
}

function statusMeta(status) {
  switch (status) {
    case 'accepted': return { label: 'پذیرفته‌شده', icon: 'check-circle', kind: 'success' };
    case 'dismissed': return { label: 'ردشده', icon: 'x-circle', kind: 'danger' };
    case 'completed': return { label: 'انجام‌شده', icon: 'badge-check', kind: 'brand' };
    case 'postponed': return { label: 'به تعویق افتاده', icon: 'clock', kind: 'warning' };
    default: return { label: 'فعال', icon: 'clock', kind: 'info' };
  }
}

/* ---------- گزینه‌های تصمیم (PRD §10.11: قبول، رد، ویرایش یا تعویق) ---------- */
function openDecisionSheet(rec, onDone) {
  const html = `
  <div>
    <p class="text-[13px/1.6] font-bold mb-2">${escapeHtml(rec.title)}</p>
    <p class="text-[12px/1.6] text-fg-muted mb-1"><b class="text-fg">چرا؟</b> ${escapeHtml(rec.explanation)}</p>
    <p class="text-[12px/1.6] text-fg-muted mb-3"><b class="text-fg">اثر احتمالی:</b> ${escapeHtml(rec.expectedImpact)}</p>
    <div class="flex flex-col gap-2">
      <button class="btn btn-primary btn-block" data-decision="accept">${icon('check', 'icon-sm')} قبول — انجامش می‌دهم</button>
      <button class="btn btn-glass btn-block" data-decision="postpone">${icon('clock', 'icon-sm')} تعویق (۱ هفته دوباره بپرس)</button>
      <button class="btn btn-glass btn-block" data-decision="complete">${icon('badge-check', 'icon-sm')} انجامش دادم</button>
      <button class="btn btn-danger-soft btn-block" data-decision="dismiss">${icon('x', 'icon-sm')} رد — برای من مناسب نیست</button>
    </div>
    ${rec.status === 'dismissed' ? `<p class="text-[10px/1.5] text-fg-subtle mt-2">رد شده تا وقتی داده مرتبط تغییر کند دوباره پیشنهاد نمی‌شود.</p>` : ''}
  </div>`;
  openBottomSheet({ title: 'تصمیم درباره پیشنهاد', html, onOpen: (wrap) => {
    wrap.querySelectorAll('[data-decision]').forEach((b) => b.addEventListener('click', async () => {
      const action = b.dataset.decision;
      closeBottomSheet();
      if (action === 'dismiss') {
        const ok = await confirmDialog({
          title: 'رد پیشنهاد',
          message: 'این پیشنهاد تا زمانی که داده مرتبطش تغییر نکند، دوباره نمایش داده نمی‌شود.',
          confirmText: 'رد کن', danger: true
        });
        if (!ok) return;
      }
      const res = await runAction(() => actOnRecommendation(rec.id, action), { successMessage: 'ثبت شد' });
      if (res.ok) onDone();
    }));
  } });
}

  HM.Pages = HM.Pages || {};
  HM.Pages.Coach = HM.Pages.Coach || {};
  HM.Pages.Coach = { mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Pages.Coach;
})(typeof window !== 'undefined' ? window : globalThis);
