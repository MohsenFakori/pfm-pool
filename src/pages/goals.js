/* eslint-disable */
// pages/goals.js — classic script (بدون ES Module)؛ namespace: HM.Pages.Goals
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../components/icons.js');
    require('../components/shell.js');
    require('../components/ui.js');
    require('../app/app-state.js');
    require('../services/goal-service.js');
    require('../components/charts.js');
    require('../utils/formatters.js');
    require('../domain/jalali.js');
    require('../app/router.js');
  }
  const { icon } = HM.Components.Icons;
  const { pageHeader, wirePageHeader } = HM.Components.Shell;
  const { escapeHtml, toast, openBottomSheet, closeBottomSheet, confirmDialog, infoDialog, moneyField, selectField, textField, showFieldError, clearFieldErrors, runAction, emptyState, skeletonList, badge, moneyNum, moneyText, formatInputNumber } = HM.Components.UI;
  const { state } = HM.AppState;
  const { listGoals, createGoal, updateGoal, pauseGoal, resumeGoal, archiveGoal, deleteGoal, goalProgress, emergencyFundStatus, emergencyFundTarget, ensureEmergencyGoal, allocatableSources, setAllocation, removeAllocation, totalAllocatedForGoal } = HM.Services.Goal;
  const { progressRing } = HM.Components.Charts;
  const { parseAmountInput, formatMoney, formatPercent, formatMonths, formatDate, monthKeyLabel } = HM.Utils.Formatters;
  const { todayISO, jalaliToISO, currentMonthKey, addJalaliMonths } = HM.Domain.Jalali;
  const { navigate } = HM.App.Router;

// اهداف مالی + ضربه‌گیر + تخصیص (فاز ۸)
// PRD §10.8: ضربه‌گیر هدف پیشنهادی پیش‌فرض؛ تخصیص برچسب است نه دارایی جدید









async function mount(root) {
  root.innerHTML = `<div class="page">${skeletonList(4)}</div>`;

  async function refresh() {
    const [goals, emergency] = await Promise.all([
      listGoals({}),
      emergencyFundStatus()
    ]);
    const base = emergency.baseCurrency || state.profile?.baseCurrency || 'IRR';
    const emergencyGoal = goals.find((g) => g.goalType === 'emergency_fund' && g.status !== 'archived');
    const rows = [];
    for (const g of goals.filter((x) => x.status !== 'archived')) {
      rows.push({ goal: g, progress: await goalProgress(g) });
    }

    root.innerHTML = `
    ${pageHeader({
      title: 'اهداف مالی', subtitle: `${rows.length} هدف فعال`,
      backRoute: 'dashboard',
      actionsHtml: `<button class="btn-icon btn-icon-sm" id="gl-add" aria-label="هدف جدید">${icon('plus', 'icon-lg')}</button>`
    })}
    <div class="page">
      <!-- ضربه‌گیر برجسته (PRD §10.8) -->
      <div class="hero-card ${emergency.coverage != null && emergency.coverage >= 3 ? 'var-success' : ''} mb-3">
        <div class="flex items-center gap-2.5 justify-between mb-2">
          <div class="flex items-center gap-2">
            ${icon('piggy-bank', 'icon-lg')}
            <div class="flex flex-col">
              <span class="text-[10px/1.5]" style="opacity:.75">ضربه‌گیر اقتصادی — هدف پیشنهادی پیش‌فرض</span>
              <span class="text-[16px/1.6] font-bold">${emergency.coverage != null ? escapeHtml(formatMonths(emergency.coverage)) : 'پوشش نامشخص'} از هزینه ماهانه</span>
            </div>
          </div>
        </div>
        <div class="progress mb-2" style="background:rgba(255,255,255,.2)">
          <div class="progress-fill" style="background:#fff;width:${Math.min((emergency.coverage ?? 0) / 3, 1) * 100}%"></div>
        </div>
        <div class="flex items-center gap-2.5 justify-between text-[10px/1.5]" style="opacity:.85">
          <span>هدف پایه: ۳ ماه (${emergency.target3 != null ? moneyText(emergency.target3, base, { compact: true }) : '؟'})</span>
          <span>هدف تکمیلی: ۶ ماه</span>
        </div>
        <p class="text-[9px/1.5] mt-2 mb-0" style="opacity:.7;margin:0">
          منبع محاسبه: ${emergency.monthlyExpenseSource === 'real' ? 'میانگین واقعی ماه‌های کامل' : emergency.monthlyExpenseSource === 'estimate' ? 'برآورد اولیه (ثابت تا ثبت تراکنش)' : 'نامشخص — هزینه ماهانه را ثبت کنید'}
        </p>
        ${!emergencyGoal ? `
        <button class="btn btn-block mt-3" style="background:rgba(255,255,255,.18);color:#fff" id="create-emergency">${icon('plus', 'icon-xs')} ایجاد هدف ضربه‌گیر</button>` : ''}
      </div>

      ${emergencyGoal ? emergencyCard(emergencyGoal, emergency, base) : ''}

      <!-- اهداف دلخواه -->
      <div class="section-head">
        <p class="section-title">اهداف من</p>
        <button class="link-btn" id="gl-add-2">${icon('plus', 'icon-xs')} هدف جدید</button>
      </div>

      ${rows.filter((r) => r.goal.goalType !== 'emergency_fund').length === 0 && !emergencyGoal ? emptyState({
        icon: 'target', title: 'هدفی تعریف نشده',
        message: 'خانه، خودرو، سفر یا پس‌انداز — هدف بسازید و منابع به آن تخصیص دهید.',
        actionHtml: `<button class="btn btn-primary btn-sm" id="gl-add-3" style="margin-top:8px">${icon('plus', 'icon-xs')} تعریف هدف</button>`
      }) : `
      <div class="flex flex-col gap-10">
        ${rows.filter((r) => r.goal.goalType !== 'emergency_fund').map((r) => goalCard(r, base)).join('')}
      </div>`}

      ${goals.some((g) => g.status === 'archived') ? `
      <div class="section-head mt-5">
        <p class="section-title">بایگانی (${goals.filter((g) => g.status === 'archived').length})</p>
      </div>
      <div class="flex flex-col gap-10 opacity-70">
        ${goals.filter((g) => g.status === 'archived').map((g) => `
        <div class="card card-glass card-pad-sm flex items-center gap-2.5 justify-between">
          <span class="text-[13px/1.6]">${escapeHtml(g.title)}</span>
          <span class="flex items-center gap-1.5">
            ${badge('بایگانی', 'neutral')}
            <button class="btn btn-glass btn-sm" data-restore-goal="${g.id}">${icon('archive-restore', 'icon-xs')}</button>
          </span>
        </div>`).join('')}
      </div>` : ''}
    </div>`;

    wirePageHeader(root);
    root.querySelectorAll('[data-gl-add]').forEach((b) => b.addEventListener('click', () => openGoalSheet(null, () => refresh())));
    root.querySelector('#create-emergency')?.addEventListener('click', async () => {
      const res = await runAction(() => ensureEmergencyGoal(), { successMessage: 'هدف ضربه‌گیر ایجاد شد' });
      if (res.ok) refresh();
    });
    root.querySelectorAll('[data-open-goal]').forEach((card) => card.addEventListener('click', () => {
      const g = goals.find((x) => x.id === card.dataset.openGoal);
      if (g) openGoalActions(g, () => refresh());
    }));
    root.querySelectorAll('[data-restore-goal]').forEach((b) => b.addEventListener('click', () => {
      const g = goals.find((x) => x.id === b.dataset.restoreGoal);
      if (g) runAction(() => updateGoal(g.id, { status: 'active' })).then((r) => r.ok && refresh());
    }));
  }

  refresh();
}

/* ---------- کارت ضربه‌گیر ---------- */
function emergencyCard(goal, emergency, base) {
  const p = { pct: Math.min((emergency.availability.available + (emergency.availability.allocatedToEmergency || 0)) / Math.max(goal.targetAmountMinor, 1), 1) };
  return `
  <div class="card card-glass card-pad-lg mb-3" data-open-goal="${goal.id}" style="cursor:pointer">
    <div class="flex items-center gap-2.5 justify-between mb-2.5">
      <div class="flex flex-col">
        <span class="text-[10px/1.5] text-fg-muted">هدف ضربه‌گیر</span>
        <span class="text-[14px/1.7] font-bold">۳ ماه هزینه زندگی</span>
      </div>
      ${badge(formatPercent(p.pct), p.pct >= 1 ? 'success' : 'brand')}
    </div>
    <div class="progress thin mb-2">
      <div class="progress-fill ${p.pct >= 1 ? 'success' : ''}" style="width:${p.pct * 100}%"></div>
    </div>
    <div class="flex items-center gap-2.5 justify-between">
      <span class="text-[10px/1.5] text-fg-muted">نقدشونده در دسترس + تخصیص به این هدف</span>
      <span class="text-[12px/1.6] font-semibold tabular-nums">${moneyNum(emergency.availability.available + (emergency.availability.allocatedToEmergency || 0), base, { compact: true })} / ${moneyNum(goal.targetAmountMinor, base, { compact: true })}</span>
    </div>
    <div class="flex items-center gap-2.5 justify-between mt-1">
      <span class="text-[9px/1.5] text-fg-subtle">تخصیص‌یافته به اهداف دیگر (غیر قابل استفاده):</span>
      <span class="text-[9px/1.5] text-fg-subtle tabular-nums">${moneyNum(emergency.availability.allocatedToOthers, base, { compact: true })}</span>
    </div>
  </div>`;
}

/* ---------- کارت هدف ---------- */
function goalCard({ goal, progress }, base) {
  const statusBadge = goal.status === 'completed'
    ? badge('محقق شد ✓', 'success', 'check-circle')
    : goal.status === 'paused'
      ? badge('متوقف', 'info', 'pause')
      : progress.overdue ? badge('عقب‌افتاده', 'danger', 'alert-circle') : '';
  const targetDate = goal.targetDate ? formatDate(goal.targetDate, { calendar: state.settings.calendar, style: 'long' }) : 'بدون موعد';
  return `
  <div class="card card-glass card-pad-lg" data-open-goal="${goal.id}" style="cursor:pointer">
    <div class="flex items-center gap-2.5 justify-between mb-2.5">
      <div class="flex items-center gap-10">
        <div class="stat-icon ${goal.status === 'completed' ? 'success' : 'cta'}">${icon('target', 'icon-sm')}</div>
        <div class="flex flex-col">
          <span class="text-[14px/1.7] font-bold">${escapeHtml(goal.title)}</span>
          <span class="text-[10px/1.5] text-fg-muted">${escapeHtml(targetDate)} · ${escapeHtml(moneyNum(goal.targetAmountMinor, goal.currency))}</span>
        </div>
      </div>
      ${statusBadge}
    </div>
    ${progressRing({ pct: progress.pct, size: 64, label: escapeHtml(goal.title) })}
    <div class="flex items-center gap-2.5 justify-between mt-2">
      <span class="text-[10px/1.5] text-fg-muted">تأمین مستقل: ${escapeHtml(moneyNum(progress.funded, goal.currency, { compact: true }))} + تخصیص واقعی: ${escapeHtml(moneyNum(progress.allocated, goal.currency, { compact: true }))}</span>
    </div>
    ${progress.remaining > 0 && goal.status === 'active' ? `<p class="text-[10px/1.5] text-fg-subtle mt-1 mb-0" style="margin:0">مانده: ${escapeHtml(moneyNum(progress.remaining, goal.currency))}</p>` : ''}
  </div>`;
}

/* ---------- شیت هدف جدید ---------- */
function openGoalSheet(existing, onDone) {
  const base = state.profile?.baseCurrency || 'IRR';
  const presets = [
    { title: 'خرید خانه', icon: 'building-2', pct: 30 },
    { title: 'خرید خودرو', icon: 'car', pct: 25 },
    { title: 'سفر', icon: 'plane', pct: 10 },
    { title: 'پس‌انداز بلندمدت', icon: 'piggy-bank', pct: 20 }
  ];
  const html = `
  <div id="goal-sheet">
    <div class="field">
      <label class="field-label">پیشنهاد (اختیاری)</label>
      <div class="chips-row">
        ${presets.map((p) => `<button type="button" class="chip" data-preset="${escapeHtml(p.title)}">${icon(p.icon, 'icon-xs')}<span>${escapeHtml(p.title)}</span></button>`).join('')}
      </div>
    </div>
    ${textField({ id: 'gl-title', label: 'عنوان هدف', placeholder: 'مثلاً: سفر تابستان', required: true, icon: 'target', value: existing?.title || '' })}
    ${moneyField({ id: 'gl-target', label: 'مبلغ هدف', currency: base, required: true, value: existing ? formatInputNumber(existing.targetAmountMinor) : '' })}
    ${moneyField({ id: 'gl-funded', label: 'مبلغ تأمین‌شده تاکنون (پیشرفت مستقل)', currency: base, value: existing ? formatInputNumber(existing.fundedAmountMinor || 0) : '', hint: 'این عدد مستقل از تخصیص واقعی است و دارایی ایجاد نمی‌کند' })}
    <div class="field mt-2">
      <label class="field-label" for="gl-date">موعد (اختیاری)</label>
      <div class="input-wrap">
        <span class="lead-icon">${icon('calendar', 'icon-sm')}</span>
        <input id="gl-date" class="input has-lead tabular-nums" placeholder="${escapeHtml(formatDate(nextMonthEndISO(), { calendar: state.settings.calendar }))}" inputmode="numeric" autocomplete="off">
      </div>
      <p class="field-error hidden" id="gl-date-error" role="alert"></p>
    </div>
    <div class="mt-2">
      ${selectField({
        id: 'gl-priority', label: 'اولویت (کمتر = مهم‌تر)',
        options: [1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) })),
        value: existing?.priority ?? 5
      })}
    </div>
    <div class="mt-2">${textField({ id: 'gl-note', label: 'یادداشت (اختیاری)', value: existing?.note || '' })}</div>
    <button class="btn btn-primary btn-block mt-4" id="gl-save">${icon('check', 'icon-sm')} ${existing ? 'ذخیره' : 'ایجاد هدف'}</button>
  </div>`;

  openBottomSheet({ title: existing ? 'ویرایش هدف' : 'هدف جدید', html, onOpen: (wrap) => {
    const sheet = wrap.querySelector('#goal-sheet');
    sheet.querySelectorAll('[data-preset]').forEach((chip) => chip.addEventListener('click', () => {
      sheet.querySelector('#gl-title').value = chip.dataset.preset;
    }));
    sheet.querySelector('#gl-save').addEventListener('click', async () => {
      clearFieldErrors(sheet);
      const title = sheet.querySelector('#gl-title').value.trim();
      if (!title) return showFieldError(sheet, 'gl-title', 'عنوان هدف را وارد کنید.');
      const rawTarget = parseAmountInput(sheet.querySelector('#gl-target').value);
      if (rawTarget == null || rawTarget <= 0) return showFieldError(sheet, 'gl-target', 'مبلغ هدف را وارد کنید.');
      const targetMinor = base === 'USD' ? Math.round(rawTarget * 100) : Math.round(rawTarget);
      const rawFunded = parseAmountInput(sheet.querySelector('#gl-funded').value) || 0;
      const fundedMinor = base === 'USD' ? Math.round(rawFunded * 100) : Math.round(rawFunded);
      let targetDate = null;
      const dateVal = sheet.querySelector('#gl-date').value.trim();
      if (dateVal) {
        targetDate = parseJalaliInput(dateVal);
        if (!targetDate) return showFieldError(sheet, 'gl-date', 'قالب تاریخ: ۱۴۰۵/۰۹/۰۷ (آینده)');
        if (targetDate < todayISO()) return showFieldError(sheet, 'gl-date', 'موعد باید در آینده باشد.');
      }
      const res = await runAction(() => createGoal({
        title, targetAmountMinor: targetMinor, currency: base,
        fundedAmountMinor: fundedMinor, targetDate,
        priority: Number(sheet.querySelector('#gl-priority').value) || 5,
        note: sheet.querySelector('#gl-note').value.trim() || null
      }), { successMessage: 'هدف ایجاد شد' });
      if (res.ok) { closeBottomSheet(); onDone(); }
    });
  } });
}

function nextMonthEndISO() {
  const next = addJalaliMonths(currentMonthKey(), 3);
  const [jy, jm] = next.split('-').map(Number);
  return jalaliToISO(jy, jm, 28);
}

function parseJalaliInput(value) {
  const s = String(value).trim().replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[\/\-]/g, '-');
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (!m) return null;
  const iso = jalaliToISO(+m[1], +m[2], +m[3]);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : null;
}

/* ---------- اقدامات هدف + تخصیص ---------- */
function openGoalActions(goal, onDone) {
  const base = goal.currency;
  const html = `
  <div id="goal-actions">
    <div class="flex items-center gap-2.5 justify-between mb-3">
      <div class="flex flex-col">
        <span class="text-[15px/1.6] font-bold">${escapeHtml(goal.title)}</span>
        <span class="text-[11px/1.6] text-fg-muted">هدف: ${escapeHtml(moneyNum(goal.targetAmountMinor, base))} · اولویت ${escapeHtml(String(goal.priority))}</span>
      </div>
      ${goal.status === 'completed' ? badge('محقق شد', 'success', 'check-circle') : goal.status === 'paused' ? badge('متوقف', 'info', 'pause') : badge('فعال', 'brand')}
    </div>

    ${goal.goalType === 'emergency_fund' ? `
    <div class="note mb-3">${icon('info', 'icon-sm')}<span>ملک و خودرو به‌طور خودکار منبع ضربه‌گیر نیستند؛ شما تعیین می‌کنید چه بخش نقدشونده‌ای تخصیص یابد.</span></div>` : ''}

    <div class="section-title mb-2">منابع تخصیص</div>
    <div id="alloc-list" class="flex flex-col gap-2 mb-3"></div>
    <button class="btn btn-primary btn-block btn-sm" id="alloc-add">${icon('plus', 'icon-xs')} افزودن/ویرایش تخصیص</button>

    <div class="divider"></div>
    <p class="text-[11px/1.6] text-fg-muted mb-2">پیشرفت مستقل (عدد دستی، جدا از تخصیص واقعی):</p>
    ${moneyField({ id: 'ga-funded', label: 'مبلغ تأمین‌شده', currency: base, value: formatInputNumber(goal.fundedAmountMinor || 0) })}
    <button class="btn btn-glass btn-block btn-sm mt-2" id="ga-funded-save">${icon('save', 'icon-xs')} ذخیره پیشرفت مستقل</button>

    <div class="divider"></div>
    <div class="flex items-center gap-1.5 flex-wrap">
      ${goal.status === 'active' ? `
        <button class="btn btn-glass btn-sm" data-op="edit">${icon('pencil', 'icon-xs')} ویرایش هدف</button>
        <button class="btn btn-info-soft btn-sm" data-op="pause">${icon('pause', 'icon-xs')} توقف</button>
        <button class="btn btn-glass btn-sm" data-op="archive">${icon('archive', 'icon-xs')} بایگانی</button>` : ''}
      ${goal.status === 'paused' ? `<button class="btn btn-success-soft btn-sm" data-op="resume">${icon('play', 'icon-xs')} فعال‌سازی</button>` : ''}
      ${goal.status !== 'archived' ? `<button class="btn btn-danger-soft btn-sm" data-op="delete">${icon('trash-2', 'icon-xs')} حذف</button>` : ''}
    </div>
  </div>`;

  openBottomSheet({ title: 'جزئیات هدف', html, onOpen: async (wrap) => {
    const sheet = wrap.querySelector('#goal-actions');
    await renderAllocations(sheet, goal);

    sheet.querySelector('#ga-funded-save').addEventListener('click', async () => {
      const raw = parseAmountInput(sheet.querySelector('#ga-funded').value) || 0;
      const minor = base === 'USD' ? Math.round(raw * 100) : Math.round(raw);
      const res = await runAction(() => updateGoal(goal.id, { fundedAmountMinor: minor }), { successMessage: 'پیشرفت مستقل ذخیره شد' });
      if (res.ok) { closeBottomSheet(); onDone(); }
    });

    sheet.querySelector('#alloc-add').addEventListener('click', () => openAllocationSheet(goal, () => {
      renderAllocations(sheet, goal).then(() => onDoneLite());
    }));
    function onDoneLite() { /* رفرش زنده لیست داخل شیت */ }

    sheet.querySelectorAll('[data-op]').forEach((btn) => btn.addEventListener('click', async () => {
      const op = btn.dataset.op;
      if (op === 'edit') { closeBottomSheet(); return openGoalSheet(goal, onDone); }
      if (op === 'pause') {
        const res = await runAction(() => pauseGoal(goal.id), { successMessage: 'هدف متوقف شد' });
        if (res.ok) { closeBottomSheet(); onDone(); }
      }
      if (op === 'resume') {
        const res = await runAction(() => resumeGoal(goal.id), { successMessage: 'هدف فعال شد' });
        if (res.ok) { closeBottomSheet(); onDone(); }
      }
      if (op === 'archive') {
        const ok = await confirmDialog({
          title: 'بایگانی هدف',
          message: 'تخصیص‌های فعال این هدف آزاد می‌شوند. هدف عقب‌افتاده تا تصمیم شما فعال می‌ماند (PRD §10.8).',
          confirmText: 'بایگانی'
        });
        if (!ok) return;
        const res = await runAction(() => archiveGoal(goal.id), { successMessage: 'هدف بایگانی شد' });
        if (res.ok) { closeBottomSheet(); onDone(); }
      }
      if (op === 'delete') {
        const ok = await confirmDialog({
          title: 'حذف هدف',
          message: 'هدف با تخصیص فعال حذف نمی‌شود؛ اول تخصیص‌ها را آزاد کنید.',
          confirmText: 'حذف', danger: true
        });
        if (!ok) return;
        const res = await runAction(() => deleteGoal(goal.id), { successMessage: 'هدف حذف شد' });
        if (res.ok) { closeBottomSheet(); onDone(); }
      }
    }));
  } });

  async function renderAllocations(sheet, g) {
    const { repos } = HM.Repos;
    const allocations = (await repos.goalAllocations.findByIndex('goalId', g.id)).filter((a) => a.isActive !== false);
    const sources = await allocatableSources();
    const all = [...sources.accounts, ...sources.assets];
    const listEl = sheet.querySelector('#alloc-list');
    if (allocations.length === 0) {
      listEl.innerHTML = `<p class="text-[11px/1.6] text-fg-subtle">تخصیصی ثبت نشده — تخصیص فقط «برچسب» روی منبع واقعی است و دارایی جدید ایجاد نمی‌کند.</p>`;
      return;
    }
    listEl.innerHTML = allocations.map((a) => {
      const src = all.find((s) => s.sourceType === a.sourceType && s.sourceId === a.sourceId);
      return `
      <div class="flex items-center gap-2.5 justify-between card card-glass card-pad-sm">
        <div class="flex flex-col">
          <span class="text-[12px/1.6] font-medium">${escapeHtml(src?.name || 'منبع حذف‌شده')}</span>
          <span class="text-[9px/1.5] text-fg-subtle">${a.sourceType === 'account' ? 'حساب' : 'دارایی'}</span>
        </div>
        <span class="flex items-center gap-1.5">
          <span class="text-[12px/1.6] font-semibold tabular-nums">${moneyNum(a.allocatedAmountMinor, a.currency)}</span>
          <button class="btn-icon btn-icon-sm" data-withdraw="${a.id}" aria-label="برداشت تخصیص">${icon('minus', 'icon-xs')}</button>
        </span>
      </div>`;
    }).join('');
    listEl.querySelectorAll('[data-withdraw]').forEach((b) => b.addEventListener('click', async () => {
      const id = b.dataset.withdraw;
      const alloc = allocations.find((a) => a.id === id);
      const src = all.find((s) => s.sourceType === alloc.sourceType && s.sourceId === alloc.sourceId);
      // هشدار برداشت با مبلغ و اثر (PRD §9.4)
      const ok = await confirmDialog({
        title: 'برداشت تخصیص',
        message: `تخصیص ${escapeHtml(moneyNum(alloc.allocatedAmountMinor, alloc.currency))} از «${escapeHtml(src?.name || 'منبع')}» به این هدف آزاد شود؟ این مبلغ به «دارایی آزاد» برمی‌گردد.`,
        confirmText: 'برداشت'
      });
      if (!ok) return;
      const res = await runAction(() => removeAllocation(id), { successMessage: 'تخصیص آزاد شد' });
      if (res.ok) { renderAllocations(sheet, g); }
    }));
  }
}

/* ---------- شیت تخصیص منبع به هدف ---------- */
function openAllocationSheet(goal, onChange) {
  (async () => {
    const { repos } = HM.Repos;
    const sources = await allocatableSources();
    const existing = (await repos.goalAllocations.findByIndex('goalId', goal.id)).filter((a) => a.isActive !== false);
    const all = [...sources.accounts, ...sources.assets];
    const html = `
    <div id="alloc-sheet">
      <div class="note mb-3">${icon('info', 'icon-sm')}<span>مجموع تخصیص هر منبع از مقدار فعلی آن بیشتر نمی‌شود. تخصیص دارایی مصنوعی ایجاد نمی‌کند.</span></div>
      ${all.length === 0 ? `<p class="text-[12px/1.6] text-fg-muted">هیچ منبع قابل تخصیصی (حساب/دارایی نقدشونده با مقدار مشخص) وجود ندارد.</p>` : `
      <div class="flex flex-col gap-10">
        ${all.map((s) => {
          const alloc = existing.find((a) => a.sourceType === s.sourceType && a.sourceId === s.sourceId);
          const others = existing.filter((a) => a.sourceType === s.sourceType && a.sourceId === s.sourceId && a.goalId !== goal.id);
          const othersSum = others.reduce((x, a) => x + a.allocatedAmountMinor, 0);
          const free = s.valueInBase != null ? Math.max(s.valueInBase - othersSum, 0) : null;
          return `
          <div class="card card-glass card-pad-sm">
            <div class="flex items-center gap-2.5 justify-between mb-1.5">
              <div class="flex items-center gap-2">
                <div class="stat-icon ${s.sourceType === 'account' ? 'brand' : 'success'}">${icon(s.sourceType === 'account' ? 'landmark' : 'coins', 'icon-sm')}</div>
                <div class="flex flex-col">
                  <span class="text-[12px/1.6] font-medium">${escapeHtml(s.name)}</span>
                  <span class="text-[9px/1.5] text-fg-subtle">${s.sourceType === 'account' ? 'حساب' : 'دارایی'} · آزاد: ${free != null ? escapeHtml(moneyNum(free, sources.baseCurrency, { compact: true })) : 'نامشخص'}</span>
                </div>
              </div>
              ${moneyField({
                id: `al-${s.sourceType}-${s.sourceId}`,
                label: '', currency: sources.baseCurrency,
                value: alloc ? formatInputNumber(alloc.allocatedAmountMinor) : ''
              }).replace('<div class="field">', '<div class="field" style="width:130px">')}
            </div>
          </div>`;
        }).join('')}
      </div>
      <button class="btn btn-primary btn-block mt-4" id="al-save">${icon('check', 'icon-sm')} ذخیره تخصیص‌ها</button>`}
    </div>`;

    openBottomSheet({ title: `تخصیص منابع به «${goal.title}»`, html, onOpen: (wrap) => {
      const sheet = wrap.querySelector('#alloc-sheet');
      sheet.querySelector('#al-save')?.addEventListener('click', async () => {
        clearFieldErrors(sheet);
        let any = false;
        for (const s of all) {
          const input = sheet.querySelector(`#al-${s.sourceType}-${s.sourceId}`);
          if (!input) continue;
          const raw = parseAmountInput(input.value);
          const amount = raw != null && raw >= 0 ? Math.round(raw) : 0;
          const has = existing.some((a) => a.sourceType === s.sourceType && a.sourceId === s.sourceId);
          if (amount > 0 || has) {
            const res = await runAction(() => setAllocation({
              goalId: goal.id, sourceType: s.sourceType, sourceId: s.sourceId, amountMinor: amount
            }));
            if (!res.ok) {
              showFieldError(sheet, `al-${s.sourceType}-${s.sourceId}`, res.error?.message || 'خطا');
              return;
            }
            any = true;
          }
        }
        toast(any ? 'تخصیص‌ها ذخیره شد' : 'تغییری اعمال نشد', 'success');
        onChange();
      });
    } });
  })();
}

  HM.Pages = HM.Pages || {};
  HM.Pages.Goals = HM.Pages.Goals || {};
  HM.Pages.Goals = { mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Pages.Goals;
})(typeof window !== 'undefined' ? window : globalThis);
