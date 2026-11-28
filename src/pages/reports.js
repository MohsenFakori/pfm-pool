/* eslint-disable */
// pages/reports.js — classic script (بدون ES Module)؛ namespace: HM.Pages.Reports
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../components/icons.js');
    require('../components/shell.js');
    require('../components/ui.js');
    require('../app/app-state.js');
    require('../services/report-service.js');
    require('../services/snapshot-service.js');
    require('../components/charts.js');
    require('../utils/formatters.js');
    require('../domain/jalali.js');
    require('../app/router.js');
  }
  const { icon } = HM.Components.Icons;
  const { pageHeader, wirePageHeader } = HM.Components.Shell;
  const { escapeHtml, emptyState, skeletonList, badge, moneyNum, moneyText } = HM.Components.UI;
  const { state, fmtOpts } = HM.AppState;
  const { summary, monthlyReport, weeklySummary, trendReport, monthOptions } = HM.Services.Report;
  const { listSnapshotsDesc } = HM.Services.Snapshot;
  const { barChart, lineChart, donutChart } = HM.Components.Charts;
  const { formatMoney, monthKeyLabel, formatDate, formatDateTime, formatPercent } = HM.Utils.Formatters;
  const { currentMonthKey } = HM.Domain.Jalali;
  const { navigate } = HM.App.Router;

// گزارش‌ها (فاز ۱۰) — خلاصه وضعیت، ماهانه، هفتگی، تحلیل، Snapshotها










async function mount(root, params) {
  root.innerHTML = `<div class="page">${skeletonList(5)}</div>`;

  const monthKey = params.month || currentMonthKey();
  const [sum, monthly, weekly, trends, months, snapshots] = await Promise.all([
    summary(),
    monthlyReport(monthKey),
    weeklySummary(),
    trendReport(),
    monthOptions(12),
    listSnapshotsDesc(12)
  ]);
  const opts = fmtOpts();
  const base = sum.base;

  root.innerHTML = `
  ${pageHeader({ title: 'گزارش‌ها', subtitle: monthKeyLabel(monthKey), backRoute: 'dashboard' })}
  <div class="page">
    <div class="chips-row mb-3" id="rp-months">
      ${months.slice(0, 6).map((m) => `<button class="chip ${m.monthKey === monthKey ? 'active' : ''}" data-month="${m.monthKey}">${escapeHtml(monthKeyLabel(m.monthKey))}${m.hasData ? '' : ' ·'}</button>`).join('')}
    </div>

    <!-- خلاصه وضعیت -->
    <div class="hero-card mb-3">
      <div class="flex items-center gap-2.5 justify-between mb-2">
        <span class="text-[11px/1.6]" style="opacity:.75">ارزش خالص امروز</span>
        ${icon('scale', 'icon-sm')}
      </div>
      <div class="flex items-center gap-1.5 mb-2">
        <span class="text-[30px/1.25] font-extrabold tabular-nums">${moneyNum(sum.netWorth.netWorthMinor, base)}</span>
        <span class="text-[11px/1.6]" style="opacity:.75">${base === 'IRR' ? 'تومان' : 'دلار'}</span>
      </div>
      <div class="flex items-center gap-2 flex-wrap text-[10px/1.5]" style="opacity:.85">
        <span class="badge" style="background:rgba(255,255,255,.18);color:#fff">${icon('coins', 'icon-xs')}دارایی ${moneyNum(sum.netWorth.assetsMinor, base, { compact: true })}</span>
        <span class="badge" style="background:rgba(255,255,255,.18);color:#fff">${icon('credit-card', 'icon-xs')}بدهی ${moneyNum(sum.netWorth.liabilitiesMinor, base, { compact: true })}</span>
        <span class="badge" style="background:rgba(255,255,255,.18);color:#fff">${icon('trending-up', 'icon-xs')}پوشش ${sum.emergency.coverage != null ? formatPercent(Math.min(sum.emergency.coverage / 3, 1)) : '—'}</span>
      </div>
    </div>

    <div class="grid grid-cols-2 gap-3 mb-3">
      <div class="stat-card">
        <div class="stat-icon success mb-2">${icon('arrow-down-left', 'icon-sm')}</div>
        <p class="text-[10px/1.5] text-fg-muted mb-0.5">درآمد ماه</p>
        <p class="text-[15px/1.6] font-bold tabular-nums">${moneyNum(monthly.totals.income, base)}</p>
      </div>
      <div class="stat-card">
        <div class="stat-icon danger mb-2">${icon('arrow-up-right', 'icon-sm')}</div>
        <p class="text-[10px/1.5] text-fg-muted mb-0.5">هزینه ماه</p>
        <p class="text-[15px/1.6] font-bold tabular-nums">${moneyNum(monthly.totals.expense, base)}</p>
      </div>
    </div>

    <!-- جریان خالص ماه -->
    <div class="card card-glass card-pad-lg mb-3">
      <div class="flex items-center gap-2.5 justify-between mb-2">
        <div class="flex flex-col">
          <span class="text-[11px/1.6] text-fg-muted">جریان خالص ${escapeHtml(monthKeyLabel(monthKey))}</span>
          <span class="text-[18px/1.5] font-bold tabular-nums ${monthly.totals.net >= 0 ? 'text-success' : 'text-danger'}">${monthly.totals.net >= 0 ? '+' : '−'}${moneyNum(Math.abs(monthly.totals.net), base)}</span>
        </div>
        ${badge(`${monthly.transactionsCount} تراکنش`, 'neutral')}
      </div>
      ${trends.length >= 3 ? lineChart({ points: trends.map((t) => ({ value: t.netWorth })) , height: 70 }) : ''}
      <p class="text-[10px/1.5] text-fg-subtle mt-1 mb-0" style="margin:0">روند ارزش خالص از Snapshotها — تغییر نرخ امروز Snapshotهای گذشته را تغییر نمی‌دهد</p>
    </div>

    <!-- درآمد/هزینه ۶ ماه -->
    ${trends.length >= 2 ? `
    <div class="card card-glass card-pad-lg mb-3">
      <div class="flex items-center gap-2.5 justify-between mb-2.5">
        <div class="flex items-center gap-2">${icon('bar-chart-3', 'icon-sm')}<span class="text-[13px/1.6] font-bold">درآمد/هزینه ${escapeHtml(String(trends.length))} ماه</span></div>
      </div>
      ${barChart({ bars: trends.map((t) => ({ label: monthKeyLabel(t.monthKey).split(' ')[0], income: t.income, expense: t.expense })) })}
    </div>` : ''}

    <!-- هزینه دسته‌ای -->
    ${monthly.expenseBreakdown.rows.length > 0 ? `
    <div class="card card-glass card-pad-lg mb-3">
      <div class="flex items-center gap-2.5 justify-between mb-2.5">
        <div class="flex items-center gap-2">${icon('chart-pie', 'icon-sm')}<span class="text-[13px/1.6] font-bold">هزینه بر اساس دسته</span></div>
        <span class="text-[11px/1.6] text-fg-muted tabular-nums">${moneyText(monthly.expenseBreakdown.total, base, { compact: true })}</span>
      </div>
      ${donutChart({
        items: monthly.expenseBreakdown.rows.slice(0, 6).map((r) => ({ label: r.name, value: r.amount })),
        centerLabel: 'کل هزینه', centerValue: monthly.expenseBreakdown.total, currency: base, size: 140
      })}
    </div>` : emptyState({ icon: 'inbox', title: `هزینه‌ای در ${escapeHtml(monthKeyLabel(monthKey))} ثبت نشده` })}

    <!-- درآمد دسته‌ای -->
    ${monthly.incomeBreakdown.rows.length > 0 ? `
    <div class="card card-glass card-pad-lg mb-3">
      <div class="flex items-center gap-2.5 justify-between mb-2.5">
        <div class="flex items-center gap-2">${icon('arrow-down-left', 'icon-sm')}<span class="text-[13px/1.6] font-bold">منابع درآمد</span></div>
      </div>
      <div class="flex flex-col gap-1.5">
        ${monthly.incomeBreakdown.rows.slice(0, 6).map((r) => `
        <div class="flex items-center gap-2.5 justify-between">
          <span class="flex items-center gap-1.5 text-[12px/1.6] text-fg-muted">${icon(r.icon || 'tag', 'icon-xs')}${escapeHtml(r.name)}</span>
          <span class="text-[12px/1.6] font-semibold tabular-nums">${moneyNum(r.amount, base, { compact: true })} · ${Math.round(r.pct * 100)}٪</span>
        </div>`).join('')}
      </div>
    </div>` : ''}

    <!-- خلاصه هفتگی -->
    <div class="card card-glass card-pad-lg mb-3">
      <div class="flex items-center gap-2.5 justify-between mb-2.5">
        <div class="flex items-center gap-2">${icon('calendar', 'icon-sm')}<span class="text-[13px/1.6] font-bold">خلاصه هفتگی (۷ روز اخیر)</span></div>
      </div>
      <div class="grid grid-cols-3 gap-2" style="gap:6px">
        <div class="stat-mini"><p class="v text-success tabular-nums">${moneyNum(weekly.totals.income, base, { compact: true })}</p><p class="l">درآمد</p></div>
        <div class="stat-mini"><p class="v text-danger tabular-nums">${moneyNum(weekly.totals.expense, base, { compact: true })}</p><p class="l">هزینه</p></div>
        <div class="stat-mini"><p class="v tabular-nums ${weekly.totals.net >= 0 ? 'text-success' : 'text-danger'}">${weekly.totals.net >= 0 ? '+' : '−'}${moneyNum(Math.abs(weekly.totals.net), base, { compact: true })}</p><p class="l">خالص</p></div>
      </div>
      ${weekly.breakdown.length > 0 ? `<div class="flex flex-col gap-1.5 mt-2.5">
        ${weekly.breakdown.map((r) => `
        <div class="flex items-center gap-2.5 justify-between">
          <span class="flex items-center gap-1.5 text-[11px/1.6] text-fg-muted">${icon(r.icon || 'tag', 'icon-xs')}${escapeHtml(r.name)}</span>
          <span class="text-[11px/1.6] font-semibold tabular-nums">${moneyNum(r.amount, base, { compact: true })}</span>
        </div>`).join('')}
      </div>` : ''}
    </div>

    <!-- بودجه ماه -->
    ${monthly.budget.budgets?.length > 0 ? `
    <div class="card card-glass card-pad-lg mb-3">
      <div class="flex items-center gap-2 mb-2.5">${icon('clipboard-list', 'icon-sm')}<span class="text-[13px/1.6] font-bold">بودجه ${escapeHtml(monthKeyLabel(monthKey))}</span></div>
      <div class="flex flex-col gap-2">
        ${monthly.budget.budgets.map((r) => `
        <div>
          <div class="flex items-center gap-2.5 justify-between mb-1">
            <span class="text-[11px/1.6] text-fg-muted">${r.budget.scope === 'overall' ? 'بودجه کلی' : escapeHtml(r.budget.categoryId || 'دسته')}</span>
            <span class="text-[11px/1.6] font-semibold ${r.remaining < 0 ? 'text-danger' : 'text-success'} tabular-nums">${moneyNum(r.remaining, base, { compact: true })}</span>
          </div>
          <div class="progress thin">
            <div class="progress-fill ${r.level === 'over' ? 'danger' : r.level === 'warning' ? 'warning' : 'success'}" style="width:${Math.min(r.pct, 1) * 100}%"></div>
          </div>
        </div>`).join('')}
      </div>
    </div>` : ''}

    <!-- تحلیل ساده -->
    ${monthly.unusual.length > 0 ? `
    <div class="card card-glass card-pad-lg mb-3">
      <div class="flex items-center gap-2 mb-2.5">${icon('search', 'icon-sm')}<span class="text-[13px/1.6] font-bold">هزینه‌های غیرعادی (قاعده ≥۲× میانگین دسته)</span></div>
      <div class="list">
        ${monthly.unusual.map((u) => `
        <div class="list-row static">
          <div class="stat-icon warning">${icon('alert-triangle', 'icon-sm')}</div>
          <div class="flex flex-col grow" style="min-width:0">
            <span class="text-[12px/1.6] font-medium">${escapeHtml(u.tx.note || u.catName)}</span>
            <span class="text-[10px/1.5] text-fg-muted">${escapeHtml(u.catName)} · میانگین دسته: ${moneyNum(Math.round(u.mean), base, { compact: true })}</span>
          </div>
          <span class="text-[12px/1.6] font-bold tabular-nums text-warning">${moneyNum(u.tx.baseAmountMinor, u.tx.currency, { compact: true })}</span>
        </div>`).join('')}
      </div>
    </div>` : ''}

    <!-- وضعیت اهداف -->
    ${monthly.goalStates.length > 0 ? `
    <div class="card card-glass card-pad-lg mb-3">
      <div class="flex items-center gap-2 mb-2.5">${icon('target', 'icon-sm')}<span class="text-[13px/1.6] font-bold">اهداف</span></div>
      <div class="flex flex-col gap-2">
        ${monthly.goalStates.map((g) => `
        <div class="flex items-center gap-2.5 justify-between">
          <span class="text-[11px/1.6] text-fg-muted">${escapeHtml(g.goal.title)}${g.goal.status === 'completed' ? ' ✓' : ''}</span>
          <span class="text-[11px/1.6] font-semibold tabular-nums">${Math.round(g.progress.pct * 100)}٪</span>
        </div>`).join('')}
      </div>
    </div>` : ''}

    <!-- Snapshotها -->
    ${snapshots.length > 0 ? `
    <div class="section-head">
      <p class="section-title">تاریخچه Snapshot ماهانه</p>
    </div>
    <div class="list">
      ${snapshots.slice(0, 6).map((s) => `
      <div class="list-row static">
        <div class="stat-icon brand">${icon('database', 'icon-sm')}</div>
        <div class="flex flex-col grow" style="min-width:0">
          <span class="text-[12px/1.6] font-medium">${escapeHtml(monthKeyLabel(s.monthKey))}${s.isFinal ? '' : ' · جاری'}</span>
          <span class="text-[10px/1.5] text-fg-muted">ارزش خالص ${moneyNum(s.netWorthMinor, s.baseCurrency, { compact: true })} · درآمد ${moneyNum(s.incomeMinor, s.baseCurrency, { compact: true })} · هزینه ${moneyNum(s.expenseMinor, s.baseCurrency, { compact: true })}</span>
        </div>
        ${badge(`نسخه محاسبه ${s.calculationVersion}`, 'neutral')}
      </div>`).join('')}
    </div>` : ''}

    <!-- هشدار داده ناقص -->
    ${monthly.totals.income === 0 && monthly.totals.expense === 0 ? `
    <div class="note warning mt-4">${icon('alert-triangle', 'icon-sm')}<span>هیچ تراکنشی در این ماه ثبت نشده؛ گزارش این ماه داده‌ای برای نمایش ندارد.</span></div>` : ''}
  </div>`;

  wirePageHeader(root);
  root.querySelectorAll('[data-month]').forEach((b) => b.addEventListener('click', () => {
    location.hash = `#/reports?month=${b.dataset.month}`;
  }));
}

  HM.Pages = HM.Pages || {};
  HM.Pages.Reports = HM.Pages.Reports || {};
  HM.Pages.Reports = { mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Pages.Reports;
})(typeof window !== 'undefined' ? window : globalThis);
