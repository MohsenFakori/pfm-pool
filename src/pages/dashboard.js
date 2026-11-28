/* eslint-disable */
// pages/dashboard.js — classic script (بدون ES Module)؛ namespace: HM.Pages.Dashboard
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../components/icons.js');
    require('../components/ui.js');
    require('../app/app-state.js');
    require('../components/shell.js');
    require('../services/dashboard-service.js');
    require('../utils/formatters.js');
    require('../components/charts.js');
    require('../app/router.js');
    require('../services/snapshot-service.js');
  }
  const { icon } = HM.Components.Icons;
  const { escapeHtml, skeletonDashboard, emptyState, badge, moneyText, moneyNum, wireCommonBehaviors } = HM.Components.UI;
  const { state } = HM.AppState;
  const { pageHeader } = HM.Components.Shell;
  const { loadDashboard } = HM.Services.Dashboard;
  const { formatMoney, formatMonths, formatPercent, formatDate, monthKeyLabel } = HM.Utils.Formatters;
  const { barChart, lineChart } = HM.Components.Charts;
  const { navigate } = HM.App.Router;
  const { refreshSnapshots } = HM.Services.Snapshot;

// داشبورد (فاز ۵) — اولویت PRD §10.3:
// ۱) هرم/پیام تکمیل ۲) مسیر مرحله بعد ۳) اقدام اصلی مربی ۴) ضربه‌گیر و اهداف
// ۵) خلاصه مالی ۶) نمودار ساده و هشدارها









async function mount(root) {
  root.innerHTML = `<div class="page">${skeletonDashboard()}</div>`;
  const data = await loadDashboard();
  await refreshSnapshots().catch(() => {});

  const name = data.profile?.displayName || 'کاربر';
  const initial = name.trim().charAt(0) || 'م';
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'صبح بخیر' : hour < 18 ? 'ظهر بخیر' : 'شب بخیر';
  const opts = { calendar: state.settings.calendar, digitStyle: state.settings.digitStyle };

  root.innerHTML = `
  ${pageHeader({
    title: 'داشبورد',
    backRoute: null,
    actionsHtml: `<button class="btn-icon btn-icon-sm" data-nav-to="settings" aria-label="تنظیمات">${icon('settings', 'icon-lg')}</button>`
  })}

  <div class="page">
    <!-- سربرگ کاربر (ui-kit: App bar) -->
    <div class="flex items-center gap-3 mb-4">
      <div class="avatar">${escapeHtml(initial)}</div>
      <div class="flex flex-col grow" style="min-width:0">
        <span class="text-[11px/1.6] text-fg-muted">${greeting}</span>
        <span class="text-[15px/1.6] font-bold" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(name)}</span>
      </div>
      <span class="badge badge-brand">${icon('calendar', 'icon-xs')}${escapeHtml(monthKeyLabel(data.monthKey, { digitStyle: state.settings.digitStyle }))}</span>
    </div>

    <!-- ۱) هرم یا پیام تکمیل اطلاعات -->
    ${renderPyramidSection(data, opts)}

    <!-- ۳) اقدام اصلی مربی -->
    ${renderCoachSection(data)}

    <!-- ۴) ضربه‌گیر و اهداف -->
    ${renderEmergencySection(data, opts)}

    <!-- ۵) خلاصه مالی -->
    <div class="hero-card mb-3">
      <div class="flex items-center gap-2.5 justify-between mb-2">
        <span class="text-[11px/1.6]" style="opacity:.75">ارزش خالص</span>
        ${icon('scale', 'icon-sm')}
      </div>
      <div class="flex items-center gap-1.5 mb-1">
        <span class="text-[30px/1.25] font-extrabold tabular-nums">${data.netWorth.netWorthMinor != null ? moneyNum(data.netWorth.netWorthMinor, data.base) : 'ثبت نشده'}</span>
        <span class="text-[11px/1.6]" style="opacity:.75">${data.base === 'IRR' ? 'تومان' : 'دلار'}</span>
      </div>
      <div class="flex items-center gap-2 flex-wrap text-[10px/1.5]" style="opacity:.85">
        <span class="badge" style="background:rgba(255,255,255,.18);color:#fff">${icon('coins', 'icon-xs')}دارایی ${moneyNum(data.netWorth.assetsMinor, data.base, { compact: true })}</span>
        <span class="badge" style="background:rgba(255,255,255,.18);color:#fff">${icon('credit-card', 'icon-xs')}بدهی ${moneyNum(data.netWorth.liabilitiesMinor, data.base, { compact: true })}</span>
        ${data.netWorth.unvalued.length > 0 ? `<span class="badge" style="background:rgba(255,255,255,.18);color:#fff">${icon('eye-off', 'icon-xs')}${escapeHtml(String(data.netWorth.unvalued.length))} مورد ارزش‌گذاری‌نشده</span>` : ''}
      </div>
    </div>

    <div class="grid grid-cols-2 gap-3 mb-3">
      <div class="stat-card">
        <div class="flex items-center gap-2.5 justify-between mb-2">
          <div class="stat-icon success">${icon('arrow-down-left', 'icon-sm')}</div>
        </div>
        <p class="text-[10px/1.5] text-fg-muted mb-0.5">درآمد این ماه</p>
        <p class="text-[15px/1.6] font-bold tabular-nums">${moneyNum(data.monthTotals.income, data.base)}</p>
        <p class="text-[9px/1.5] text-fg-subtle">${escapeHtml(String(data.monthTotals.incomeCount))} تراکنش</p>
      </div>
      <div class="stat-card">
        <div class="flex items-center gap-2.5 justify-between mb-2">
          <div class="stat-icon danger">${icon('arrow-up-right', 'icon-sm')}</div>
        </div>
        <p class="text-[10px/1.5] text-fg-muted mb-0.5">هزینه این ماه</p>
        <p class="text-[15px/1.6] font-bold tabular-nums">${moneyNum(data.monthTotals.expense, data.base)}</p>
        <p class="text-[9px/1.5] text-fg-subtle">${escapeHtml(String(data.monthTotals.expenseCount))} تراکنش</p>
      </div>
    </div>

    <div class="card card-glass mb-3">
      <div class="flex items-center gap-2.5 justify-between">
        <div class="flex flex-col">
          <span class="text-[11px/1.6] text-fg-muted">جریان خالص این ماه</span>
          <span class="text-[18px/1.5] font-bold tabular-nums ${data.monthTotals.net >= 0 ? 'text-success' : 'text-danger'}">
            ${data.monthTotals.net >= 0 ? '+' : '−'}${moneyNum(Math.abs(data.monthTotals.net), data.base)}
          </span>
        </div>
        ${icon(data.monthTotals.net >= 0 ? 'trending-up' : 'trending-down', 'icon-lg')}
      </div>
      <p class="text-[10px/1.5] text-fg-subtle mt-1" style="margin:0">درآمد ثبت‌شده − هزینه ثبت‌شده (بدون وام، خرید/فروش دارایی و پرداخت بدهی)</p>
    </div>

    <!-- ۶) نمودار ساده -->
    ${renderTrendSection(data, opts)}

    <!-- هشدارهای مهم -->
    ${renderWarningsSection(data)}

    <!-- تراکنش‌های اخیر (ui-kit: Recent transactions) -->
    <div class="section-head">
      <p class="section-title">تراکنش‌های اخیر</p>
      <button class="link-btn" data-nav-to="transactions">همه ${icon('chevron-left', 'icon-xs')}</button>
    </div>
    ${data.recent.length === 0 ? emptyState({
      icon: 'inbox', title: 'هنوز تراکنشی ثبت نشده',
      message: 'اولین هزینه یا درآمد خود را با دکمه + ثبت کنید.',
      actionHtml: `<button class="btn btn-cta btn-sm mt-2" data-nav-to="transactions" style="margin-top:8px">${icon('plus', 'icon-xs')} ثبت تراکنش</button>`
    }) : `
    <div class="list">
      ${data.recent.map((t) => `
        <div class="list-row static">
          <div class="tx-icon ${t.type === 'income' ? 'stat-icon success' : 'stat-icon danger'}">${icon(t.type === 'income' ? 'arrow-down-left' : 'arrow-up-right', 'icon-sm')}</div>
          <div class="flex flex-col grow" style="min-width:0">
            <span class="text-[12px/1.6] font-medium" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(t.note || txTitle(t))}</span>
            <span class="text-[10px/1.5] text-fg-muted">${escapeHtml(formatDate(t.effectiveDate, { ...opts, style: 'dayMonth' }))}${t.entryMode === 'ranged' ? ' · بازه‌ای' : ''}</span>
          </div>
          <span class="text-[12px/1.6] font-bold tabular-nums ${t.type === 'income' ? 'text-success' : 'text-danger'}">
            ${t.type === 'income' ? '+' : '−'}${moneyNum(t.amountMinor, t.currency)}
          </span>
        </div>`).join('')}
    </div>`}
  </div>`;

  root.querySelectorAll('[data-nav-to]').forEach((b) => b.addEventListener('click', () => navigate(b.dataset.navTo)));
}

function txTitle(t) {
  return t.type === 'income' ? 'درآمد' : 'هزینه';
}

/* ---------- ۱) هرم / پیام تکمیل ---------- */
function renderPyramidSection(data, opts) {
  const { pyramid, completeness } = data;
  if (pyramid.displayedInfo && pyramid.result.isEligible) {
    const stage = pyramid.displayedInfo;
    const next = data.pyramid.stages.find((s) => s.stage === stage.stage + 1);
    return `
    <div class="card card-glass card-pad-lg mb-3" style="cursor:pointer" data-nav-to="pyramid">
      <div class="flex items-center gap-3 mb-2">
        <div class="stat-icon brand">${icon('layers', 'icon-sm')}</div>
        <div class="flex flex-col grow">
          <span class="text-[10px/1.5] text-fg-muted">جایگاه شما در هرم درآمدی</span>
          <span class="text-[16px/1.6] font-bold">مرحله ${escapeHtml(String(stage.stage))} · ${escapeHtml(stage.name)}</span>
        </div>
        ${icon('chevron-left', 'icon-sm')}
      </div>
      <p class="text-[11px/1.6] text-fg-muted" style="margin:0;line-height:1.8">${escapeHtml(stage.short)}</p>
      <div class="progress thin mt-2">
        <div class="progress-fill" style="width:${(stage.stage / 6) * 100}%"></div>
      </div>
      ${next ? `
      <div class="note mt-2.5">
        ${icon('milestone', 'icon-sm')}
        <span><b>مسیر مرحله بعد (${next.name}):</b> ${escapeHtml(next.exitCondition)}</span>
      </div>` : ''}
      ${pyramid.pendingConfirmation ? `<p class="text-[10px/1.5] text-fg-subtle mt-1.5" style="margin:0">تغییر مرحله در انتظار تثبیت (دو ارزیابی متوالی)</p>` : ''}
    </div>`;
  }
  // پیام تکمیل اطلاعات — درصد + موارد باقی‌مانده + لینک مستقیم (PRD §10.3)
  const nextItem = completeness.remaining[0];
  return `
  <div class="card card-glass card-pad-lg mb-3" style="cursor:pointer" data-nav-to="${nextItem ? nextItem.link.replace('#/', '') : 'onboarding'}">
    <div class="flex items-center gap-3 mb-2">
      <div class="stat-icon warning">${icon('clipboard-list', 'icon-sm')}</div>
      <div class="flex flex-col grow">
        <span class="text-[10px/1.5] text-fg-muted">تکمیل اطلاعات</span>
        <span class="text-[16px/1.6] font-bold">${escapeHtml(String(completeness.pct))}٪ کامل شده</span>
      </div>
      ${icon('chevron-left', 'icon-sm')}
    </div>
    <div class="progress thin mb-2.5">
      <div class="progress-fill" style="width:${completeness.pct}%"></div>
    </div>
    <p class="text-[11px/1.6] text-fg-muted mb-1.5" style="margin:0">برای اعلام جایگاه هرم و پیشنهادهای دقیق، این موارد را کامل کنید:</p>
    <div class="flex flex-col gap-1.5">
      ${completeness.remaining.slice(0, 3).map((item) => `
        <div class="flex items-center gap-2.5 justify-between">
          <span class="text-[11px/1.6] text-fg-muted">${escapeHtml(item.label)}</span>
          <button class="link-btn" data-nav-to="${item.link.replace('#/', '').split('?')[0]}">تکمیل ${icon('chevron-left', 'icon-xs')}</button>
        </div>`).join('')}
    </div>
  </div>`;
}

/* ---------- ۳) اقدام اصلی مربی ---------- */
function renderCoachSection(data) {
  const rec = data.coach.primaryAction;
  if (!rec) return '';
  return `
  <div class="card card-strong card-pad-lg mb-3" style="border-color:rgba(255,127,0,.3)">
    <div class="flex items-center gap-3 mb-2">
      <div class="stat-icon cta">${icon('lightbulb', 'icon-sm')}</div>
      <div class="flex flex-col grow">
        <span class="text-[10px/1.5] text-cta">اقدام اصلی پیشنهادی</span>
        <span class="text-[15px/1.6] font-bold">${escapeHtml(rec.title)}</span>
      </div>
    </div>
    <p class="text-[11px/1.6] text-fg-muted" style="margin:0 0 8px;line-height:1.8">${escapeHtml(rec.explanation)}</p>
    <div class="flex items-center gap-2 mt-2">
      <button class="btn btn-cta btn-sm grow" data-nav-to="${(rec.suggestedAction?.page || '#/goals').replace('#/', '').split('?')[0]}">${escapeHtml(rec.suggestedAction?.label || 'مشاهده')}</button>
      <button class="btn btn-glass btn-sm" data-nav-to="coach">همه پیشنهادها</button>
    </div>
  </div>`;
}

/* ---------- ۴) ضربه‌گیر و اهداف ---------- */
function renderEmergencySection(data, opts) {
  const { emergency, goals } = data;
  const hasData = emergency.monthlyExpense != null;
  const coverage = emergency.coverage;
  const pct = coverage != null ? Math.min(coverage / 3, 1) : 0;
  const level = coverage == null ? 'warning' : coverage >= 6 ? 'success' : coverage >= 3 ? 'brand' : coverage >= 1 ? 'warning' : 'danger';
  const levelText = coverage == null ? 'داده کافی نیست' : coverage >= 6 ? 'کامل (۶ ماه+)' : coverage >= 3 ? 'سالم (۳ ماه+)' : coverage >= 1 ? 'در حال شکل‌گیری' : 'خطر';
  return `
  <div class="card card-glass card-pad-lg mb-3" style="cursor:pointer" data-nav-to="goals">
    <div class="flex items-center gap-2.5 justify-between mb-2.5">
      <div class="flex items-center gap-10">
        <div class="stat-icon ${level}">${icon('piggy-bank', 'icon-sm')}</div>
        <div class="flex flex-col">
          <span class="text-[10px/1.5] text-fg-muted">ضربه‌گیر اقتصادی</span>
          <span class="text-[14px/1.7] font-bold">${coverage != null ? escapeHtml(formatMonths(coverage)) : 'ثبت نشده'}</span>
        </div>
      </div>
      ${badge(levelText, level === 'warning' ? 'warning' : level === 'danger' ? 'danger' : level === 'success' ? 'success' : 'brand')}
    </div>
    <div class="progress thin mb-2">
      <div class="progress-fill ${level === 'warning' ? 'warning' : level === 'danger' ? 'danger' : level === 'success' ? 'success' : ''}" style="width:${pct * 100}%"></div>
    </div>
    <p class="text-[10px/1.5] text-fg-subtle" style="margin:0">
      ${hasData
        ? `هدف: ۳ ماه هزینه (${moneyText(emergency.target3, data.base, { compact: true })}) · منبع: ${emergency.monthlyExpenseSource === 'real' ? 'میانگین واقعی' : 'برآورد اولیه'}`
        : 'برای محاسبه، هزینه ماهانه را ثبت یا برآورد کنید'}
    </p>
    ${goals.length > 0 ? `
    <div class="flex flex-col gap-2 mt-3">
      ${goals.map(({ goal, progress }) => `
        <div class="flex items-center gap-2.5 justify-between">
          <span class="text-[11px/1.6] text-fg-muted" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:170px">${escapeHtml(goal.title)}</span>
          <span class="text-[11px/1.6] font-semibold tabular-nums">${escapeHtml(formatPercent(progress.pct))}</span>
        </div>`).join('')}
    </div>` : ''}
  </div>`;
}

/* ---------- ۶) روند ---------- */
function renderTrendSection(data, opts) {
  if (data.trends.length < 2) return '';
  const bars = data.trends.slice(-6).map((t) => ({
    label: monthKeyLabel(t.monthKey, { digitStyle: state.settings.digitStyle }).split(' ')[0],
    income: t.income, expense: t.expense
  }));
  return `
  <div class="card card-glass card-pad-lg mb-3">
    <div class="flex items-center gap-2.5 justify-between mb-2.5">
      <div class="flex items-center gap-2">
        ${icon('bar-chart-3', 'icon-sm')}
        <span class="text-[13px/1.6] font-bold">روند درآمد/هزینه</span>
      </div>
      <button class="link-btn" data-nav-to="reports">گزارش کامل</button>
    </div>
    ${barChart({ bars })}
    <p class="text-[10px/1.5] text-fg-subtle mt-2 text-center" style="margin:0">
      ${escapeHtml(String(data.trends.length))} ماه اخیر — ${moneyText(data.trends[data.trends.length - 1].income, data.base, { compact: true })} درآمد / ${moneyText(data.trends[data.trends.length - 1].expense, data.base, { compact: true })} هزینه در ${escapeHtml(monthKeyLabel(data.monthKey, { digitStyle: state.settings.digitStyle }))}
    </p>
  </div>`;
}

/* ---------- هشدارهای مهم ---------- */
function renderWarningsSection(data) {
  const warnings = [];
  if (data.budgets.overs.length > 0) {
    warnings.push({ icon: 'alert-triangle', kind: 'danger', text: `بودجه عبور کرده: ${data.budgets.overs.map((r) => r.budget.scope === 'overall' ? 'بودجه کلی' : 'دسته‌ای').join('، ')}`, link: 'budget' });
  } else if (data.budgets.warnings.length > 0) {
    warnings.push({ icon: 'alert-triangle', kind: 'warning', text: `نزدیک سقف بودجه (${data.budgets.warnings.length} مورد)`, link: 'budget' });
  }
  if (data.netWorth.unvalued.length > 0) {
    warnings.push({ icon: 'eye-off', kind: 'info', text: `${data.netWorth.unvalued.length} دارایی/حساب بدون نرخ یا ارزش — از مجموع پایه کنار گذاشته شده`, link: 'settings' });
  }
  if (warnings.length === 0) return '';
  return `
  <div class="flex flex-col gap-2 mb-3">
    ${warnings.map((w) => `
    <button class="note ${w.kind === 'danger' ? 'danger' : w.kind === 'warning' ? 'warning' : ''} ta-r" style="text-align:right" data-nav-to="${w.link}">
      ${icon(w.icon, 'icon-sm')}
      <span class="grow">${escapeHtml(w.text)}</span>
    </button>`).join('')}
  </div>`;
}

  HM.Pages = HM.Pages || {};
  HM.Pages.Dashboard = HM.Pages.Dashboard || {};
  HM.Pages.Dashboard = { mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Pages.Dashboard;
})(typeof window !== 'undefined' ? window : globalThis);
