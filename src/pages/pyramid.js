/* eslint-disable */
// pages/pyramid.js — classic script (بدون ES Module)؛ namespace: HM.Pages.Pyramid
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../components/icons.js');
    require('../components/shell.js');
    require('../components/ui.js');
    require('../app/app-state.js');
    require('../services/pyramid-service.js');
    require('../utils/formatters.js');
    require('../app/router.js');
  }
  const { icon } = HM.Components.Icons;
  const { pageHeader, wirePageHeader } = HM.Components.Shell;
  const { escapeHtml, openBottomSheet, closeBottomSheet, emptyState, skeletonList, badge, moneyText } = HM.Components.UI;
  const { state, fmtOpts } = HM.AppState;
  const { assessAndStore, historyDesc, PYRAMID_STAGES, stageInfo } = HM.Services.Pyramid;
  const { formatDateTime, formatPercent, formatMonths } = HM.Utils.Formatters;
  const { navigate } = HM.App.Router;

// هرم درآمدی تعاملی (فاز ۹) — شش مرحله، مرحله فعلی برجسته، تاریخچه، لینک تکمیل
// تشخیص مرحله فقط با رنگ نیست (PRD §9 فاز ۹: UI Kit)







const STAGE_ICONS = { 1: 'alert-circle', 2: 'credit-card', 3: 'trending-up', 4: 'shield-check', 5: 'chart-pie', 6: 'crown' };
const STAGE_KINDS = { 1: 'danger', 2: 'warning', 3: 'info', 4: 'brand', 5: 'success', 6: 'success' };

async function mount(root) {
  root.innerHTML = `<div class="page">${skeletonList(6)}</div>`;

  const { result, displayedStage, pendingConfirmation, extra } = await assessAndStore({ persist: true });
  const history = await historyDesc(12);
  const opts = fmtOpts();
  const displayed = stageInfo(displayedStage);

  root.innerHTML = `
  ${pageHeader({ title: 'هرم درآمدی', subtitle: 'ارزیابی راهنمایی‌کننده، نه تشخیص قطعی', backRoute: 'dashboard' })}
  <div class="page">
    ${!result.isEligible ? `
    <div class="card card-glass card-pad-lg mb-3">
      <div class="flex items-center gap-3 mb-2">
        <div class="stat-icon warning">${icon('clipboard-list', 'icon-sm')}</div>
        <div class="flex flex-col grow">
          <span class="text-[10px/1.5] text-fg-muted">داده کافی نیست</span>
          <span class="text-[15px/1.6] font-bold">جایگاه فعلی قابل اعلام نیست</span>
        </div>
      </div>
      <p class="text-[11px/1.6] text-fg-muted" style="margin:0;line-height:1.8">${escapeHtml(result.explanation)}</p>
      <div class="flex flex-col gap-2 mt-3">
        ${result.missingData.map((m) => `
        <button class="flex items-center gap-2.5 justify-between list-row static" style="padding:8px 10px;border-radius:10px;background:rgba(255,255,255,.04)" data-goto="${m.link}">
          <span class="flex items-center gap-2 text-[12px/1.6] text-fg-muted">${icon('circle-dot', 'icon-xs')}${escapeHtml(m.label)}</span>
          <span class="link-btn">تکمیل ${icon('chevron-left', 'icon-xs')}</span>
        </button>`).join('')}
      </div>
    </div>` : `
    <div class="hero-card mb-3">
      <div class="flex items-center gap-3 mb-2">
        <div class="avatar" style="background:rgba(255,255,255,.2)">${escapeHtml(String(displayed?.stage || '?'))}</div>
        <div class="flex flex-col grow">
          <span class="text-[10px/1.5]" style="opacity:.75">جایگاه فعلی شما</span>
          <span class="text-[20px/1.4] font-extrabold">مرحله ${escapeHtml(String(displayed?.stage))} · ${escapeHtml(displayed?.name || '')}</span>
        </div>
      </div>
      <p class="text-[12px/1.6]" style="opacity:.9;margin:0;line-height:1.8">${escapeHtml(displayed?.short || '')}</p>
      ${pendingConfirmation ? `
      <div class="note mt-2.5" style="background:rgba(255,255,255,.12);color:#fff;border-color:rgba(255,255,255,.2)">
        ${icon('clock', 'icon-sm')}<span>ارزیابی جدید مرحله دیگری نشان می‌دهد؛ برای پایداری، تا تأیید دو ارزیابی متوالی، مرحله فعلی نمایش داده می‌شود.</span>
      </div>` : ''}
    </div>`}

    <!-- شش مرحله (interactive) -->
    <div class="section-head">
      <p class="section-title">شش مرحله رشد مالی</p>
    </div>
    <div class="flex flex-col gap-2 mb-3">
      ${[...PYRAMID_STAGES].reverse().map((s) => {
        const isCurrent = result.isEligible && displayedStage === s.stage;
        const reached = result.isEligible && displayedStage >= s.stage;
        return `
        <button class="pyr-row ${isCurrent ? 'current' : reached ? '' : 'locked'}" data-stage="${s.stage}">
          <span class="pyr-step" style="background:${isCurrent ? 'var(--brand)' : reached ? 'rgba(54,179,126,.2)' : 'rgba(255,255,255,.06)'};color:${isCurrent ? '#fff' : reached ? 'var(--success)' : 'var(--fg-subtle)'}">${escapeHtml(String(s.stage))}</span>
          <span class="flex flex-col grow" style="text-align:right;min-width:0">
            <span class="text-[13px/1.6] ${isCurrent ? 'font-bold' : 'font-medium'}">${escapeHtml(s.name)}</span>
            <span class="text-[10px/1.5] text-fg-muted" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(s.short)}</span>
          </span>
          ${isCurrent ? badge('شما اینجا', 'brand') : reached ? icon('check', 'icon-sm text-success') : icon('chevron-left', 'icon-sm')}
        </button>`;
      }).join('')}
    </div>

    <!-- شاخص‌های ورودی (شفافیت) -->
    ${result.isEligible ? `
    <div class="card card-glass card-pad-lg mb-3">
      <p class="section-title mb-2.5">مبنای ارزیابی شما</p>
      <div class="flex flex-col gap-1.5">
        ${[
          ['میانگین درآمد ماهانه', moneyText(result.inputSummary.avgMonthlyIncome, extra.base), extra.avgReal ? 'واقعی' : 'برآورد'],
          ['میانگین هزینه ماهانه', moneyText(result.inputSummary.avgMonthlyExpense, extra.base), extra.avgReal ? 'واقعی' : 'برآورد'],
          ['مجموع بدهی لحاظ‌شده', moneyText(result.inputSummary.totalDebt, extra.base), ''],
          ['مجموع دارایی', moneyText(result.inputSummary.totalAssets, extra.base), ''],
          ['پوشش ضربه‌گیر', result.inputSummary.emergencyMonths != null ? formatMonths(result.inputSummary.emergencyMonths) : '—', ''],
          ['جریان نقدی ماهانه', moneyText(result.inputSummary.netCashflow, extra.base), extra.cashflowSource === 'estimate' ? 'برآورد' : ''],
          ['نسبت بدهی به درآمد سالانه', result.inputSummary.debtRatio != null ? formatPercent(result.inputSummary.debtRatio) : '—', ''],
          ['ارزش خالص', moneyText(result.inputSummary.netWorth, extra.base), '']
        ].map(([label, value, tag]) => `
        <div class="flex items-center gap-2.5 justify-between">
          <span class="text-[11px/1.6] text-fg-muted">${escapeHtml(label)}${tag ? ` <span class="badge badge-neutral">${escapeHtml(tag)}</span>` : ''}</span>
          <span class="text-[12px/1.6] font-semibold tabular-nums">${escapeHtml(value)}</span>
        </div>`).join('')}
      </div>
      ${result.reasons && result.reasons.length > 0 ? `
      <div class="divider"></div>
      <p class="text-[11px/1.6] text-fg-muted mb-1">نقاط توجه:</p>
      ${result.reasons.map((r) => `<p class="text-[11px/1.6] text-warning mb-1" style="margin:0">• ${escapeHtml(r)}</p>`).join('')}` : ''}
    </div>` : ''}

    <!-- تاریخچه -->
    <div class="section-head">
      <p class="section-title">تاریخچه ارزیابی‌ها</p>
    </div>
    ${history.length === 0 ? `<p class="text-[11px/1.6] text-fg-subtle">هنوز ارزیابی‌ای ثبت نشده.</p>` : `
    <div class="list">
      ${history.slice(0, 8).map((h) => {
        const info = stageInfo(h.stage);
        return `
        <div class="list-row static">
          <div class="pyr-step" style="background:${h.isEligible ? 'rgba(0,128,255,.15)' : 'rgba(255,255,255,.05)'};color:var(--fg-muted)">${h.isEligible ? escapeHtml(String(h.stage)) : '؟'}</div>
          <div class="flex flex-col grow" style="min-width:0">
            <span class="text-[12px/1.6] font-medium">${h.isEligible ? escapeHtml(info?.name || `مرحله ${h.stage}`) : 'داده ناکافی'}</span>
            <span class="text-[10px/1.5] text-fg-muted">${escapeHtml(formatDateTime(h.assessedAt, opts))}</span>
          </div>
        </div>`;
      }).join('')}
    </div>`}

    <div class="note mt-4">${icon('alert-triangle', 'icon-sm')}<span>ارزیابی راهنمایی‌کننده است و تضمین نتیجه اقتصادی نیست. آستانه‌های نسخه ۱ قابل تنظیم و در بازبینی علمی بعدی دقیق‌تر می‌شوند. نوسان کوچک، مرحله را فوری تغییر نمی‌دهد (هیسترزیس).</span></div>
  </div>`;

  wirePageHeader(root);
  root.querySelectorAll('[data-stage]').forEach((row) => row.addEventListener('click', () => {
    const s = PYRAMID_STAGES.find((x) => x.stage === Number(row.dataset.stage));
    if (s) openStageSheet(s, result, displayedStage);
  }));
  root.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => {
    const link = b.dataset.goto.replace('#/', '');
    navigate(link.split('?')[0], Object.fromEntries(new URLSearchParams(link.split('?')[1] || '')));
  }));
}

/* ---------- جزئیات مرحله (Sheet — PRD §9.2) ---------- */
function openStageSheet(s, result, displayedStage) {
  const isCurrent = displayedStage === s.stage;
  const next = PYRAMID_STAGES.find((x) => x.stage === s.stage + 1);
  const html = `
  <div>
    <div class="flex items-center gap-3 mb-3">
      <div class="pyr-step" style="width:44px;height:44px;font-size:16px;background:${isCurrent ? 'var(--brand)' : 'rgba(255,255,255,.08)'};color:${isCurrent ? '#fff' : 'var(--fg-muted)'}">${escapeHtml(String(s.stage))}</div>
      <div class="flex flex-col grow">
        <span class="text-[16px/1.6] font-bold">${escapeHtml(s.name)}</span>
        <span class="text-[11px/1.6] text-fg-muted">${escapeHtml(s.short)}</span>
      </div>
      ${isCurrent ? badge('مرحله فعلی شما', 'brand') : ''}
    </div>
    <p class="text-[13px/1.6] text-fg mb-3" style="line-height:1.9">${escapeHtml(s.description)}</p>

    <div class="flex flex-col gap-10">
      <div class="flex items-center gap-10">
        <div class="stat-icon success">${icon('log-out', 'icon-sm')}</div>
        <div class="flex flex-col grow"><span class="text-[11px/1.6] text-fg-muted">شرط خروج از این مرحله</span>
        <span class="text-[12px/1.6] font-medium">${escapeHtml(s.exitCondition)}</span></div>
      </div>
      <div class="flex items-center gap-10">
        <div class="stat-icon danger">${icon('alert-circle', 'icon-sm')}</div>
        <div class="flex flex-col grow"><span class="text-[11px/1.6] text-fg-muted">نقطه ضعف اصلی</span>
        <span class="text-[12px/1.6] font-medium">${escapeHtml(s.weakness)}</span></div>
      </div>
      <div class="flex flex-col gap-1.5">
        <span class="text-[11px/1.6] text-fg-muted">اقدام‌های لازم:</span>
        ${s.actions.map((a) => `<span class="text-[12px/1.6] flex items-center gap-1.5">${icon('check', 'icon-xs text-success')}${escapeHtml(a)}</span>`).join('')}
      </div>
    </div>

    ${isCurrent && result.isEligible && result.nextStageRequirements?.length ? `
    <div class="divider"></div>
    <p class="text-[11px/1.6] text-fg-muted mb-1.5">برای مرحله بعد (${escapeHtml(next?.name || '—')}) هنوز لازم است:</p>
    ${result.nextStageRequirements.map((r) => `<span class="text-[12px/1.6] flex items-center gap-1.5 mb-1">${icon('milestone', 'icon-xs text-brand')}${escapeHtml(r)}</span>`).join('')}` : ''}
  </div>`;
  openBottomSheet({ title: `مرحله ${s.stage} — ${s.name}`, html });
}

  HM.Pages = HM.Pages || {};
  HM.Pages.Pyramid = HM.Pages.Pyramid || {};
  HM.Pages.Pyramid = { mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Pages.Pyramid;
})(typeof window !== 'undefined' ? window : globalThis);
