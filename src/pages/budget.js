/* eslint-disable */
// pages/budget.js — classic script (بدون ES Module)؛ namespace: HM.Pages.Budget
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../components/icons.js');
    require('../components/shell.js');
    require('../components/ui.js');
    require('../app/app-state.js');
    require('../services/budget-service.js');
    require('../services/category-service.js');
    require('../domain/jalali.js');
    require('../utils/formatters.js');
  }
  const { icon } = HM.Components.Icons;
  const { pageHeader, wirePageHeader } = HM.Components.Shell;
  const { escapeHtml, toast, openBottomSheet, closeBottomSheet, confirmDialog, moneyField, selectField, showFieldError, clearFieldErrors, runAction, emptyState, skeletonList, badge, moneyNum, formatInputNumber } = HM.Components.UI;
  const { state } = HM.AppState;
  const { budgetStatusForMonth, setBudget, deleteBudget, proposeBudget, carryForward } = HM.Services.Budget;
  const { listCategories } = HM.Services.Category;
  const { currentMonthKey, addJalaliMonths } = HM.Domain.Jalali;
  const { monthKeyLabel, formatMoney } = HM.Utils.Formatters;
  const { parseAmountInput } = HM.Utils.Formatters;

// بودجه (فاز ۸، P1) — کلی/دسته‌ای، پیشنهاد، هشدار، انتقال مانده با تأیید









async function mount(root, params) {
  root.innerHTML = `<div class="page">${skeletonList(4)}</div>`;
  const monthKey = params.month || currentMonthKey();

  async function refresh() {
    const [status, categories, proposal] = await Promise.all([
      budgetStatusForMonth(monthKey),
      listCategories({ type: 'expense' }),
      proposeBudget(monthKey)
    ]);
    const base = state.profile?.baseCurrency || 'IRT';
    const rows = status.budgets || [];

    root.innerHTML = `
    ${pageHeader({ title: 'بودجه', subtitle: monthKeyLabel(monthKey), backRoute: 'dashboard',
      actionsHtml: `<button class="btn-icon btn-icon-sm" id="bd-add" aria-label="تعریف بودجه">${icon('plus', 'icon-lg')}</button>` })}
    <div class="page">
      <div class="chips-row mb-3" id="bd-months">
        ${[0, -1, -2, -3].map((d) => {
          const mk = addJalaliMonths(monthKey, d);
          return `<button class="chip ${mk === monthKey ? 'active' : ''}" data-month="${mk}">${escapeHtml(monthKeyLabel(mk))}</button>`;
        }).join('')}
      </div>

      <div class="note mb-3">${icon('calendar', 'icon-sm')}<span>ماه مالی همیشه شمسی است. مصرف‌شده از تراکنش‌های واقعی همان ماه محاسبه می‌شود — برآورد اولیه لحاظ نمی‌شود.</span></div>

      ${rows.length === 0 ? emptyState({
        icon: 'clipboard-list', title: `برای ${escapeHtml(monthKeyLabel(monthKey))} بودجه‌ای تعریف نشده`,
        message: 'بودجه کلی یا سقف دسته‌ای تعریف کنید؛ پیشنهاد بر اساس الگوی مصرف یا درآمد شما.',
        actionHtml: `<button class="btn btn-primary btn-sm" id="bd-add-2" style="margin-top:8px">${icon('plus', 'icon-xs')} تعریف بودجه</button>`
      }) : `
      <div class="flex flex-col gap-10">
        ${rows.map((r) => budgetRow(r, categories, base)).join('')}
      </div>`}

      ${proposal ? proposalCard(proposal, base) : ''}
    </div>`;

    wirePageHeader(root);
    root.querySelectorAll('[data-month]').forEach((b) => b.addEventListener('click', () => {
      location.hash = `#/budget?month=${b.dataset.month}`;
    }));
    root.querySelectorAll('[data-bd-add]').forEach((b) => b.addEventListener('click', () => openBudgetSheet(null, categories, proposal, () => refresh())));
    root.querySelectorAll('[data-edit-bd]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      const row = rows.find((r) => r.budget.id === b.dataset.editBd);
      if (row) openBudgetSheet(row.budget, categories, proposal, () => refresh());
    }));
    root.querySelectorAll('[data-del-bd]').forEach((b) => b.addEventListener('click', async (e) => {
      e.stopPropagation();
      const ok = await confirmDialog({ title: 'حذف بودجه', message: 'این بودجه حذف شود؟', confirmText: 'حذف', danger: true });
      if (!ok) return;
      const res = await runAction(() => deleteBudget(b.dataset.delBd), { successMessage: 'بودجه حذف شد' });
      if (res.ok) refresh();
    }));
    root.querySelectorAll('[data-carry-bd]').forEach((b) => b.addEventListener('click', async (e) => {
      e.stopPropagation();
      const row = rows.find((r) => r.budget.id === b.dataset.carryBd);
      if (!row) return;
      const nextMonth = addJalaliMonths(monthKey, 1);
      const ok = await confirmDialog({
        title: 'انتقال مانده به ماه بعد',
        message: `مانده ${escapeHtml(moneyNum(Math.max(row.remaining, 0), base))} از «${budgetLabel(row.budget, categories)}» به ${escapeHtml(monthKeyLabel(nextMonth))} منتقل شود؟ این انتقال مستقل و فقط با تأیید شما انجام می‌شود.`,
        confirmText: 'انتقال مانده'
      });
      if (!ok) return;
      const res = await runAction(() => carryForward(row.budget.id, nextMonth), { successMessage: `مانده به ${monthKeyLabel(nextMonth)} منتقل شد` });
      if (res.ok) refresh();
    }));
  }

  refresh();
}

function budgetLabel(b, categories) {
  if (b.scope === 'overall') return 'بودجه کلی';
  return categories.find((c) => c.id === b.categoryId)?.name || 'دسته';
}

function budgetRow(r, categories, base) {
  const b = r.budget;
  const label = budgetLabel(b, categories);
  const catIcon = b.scope === 'overall' ? 'wallet' : (categories.find((c) => c.id === b.categoryId)?.icon || 'tag');
  const levelKind = r.level === 'over' ? 'danger' : r.level === 'warning' ? 'warning' : 'success';
  const levelLabel = r.level === 'over' ? 'عبور از سقف' : r.level === 'warning' ? 'نزدیک سقف (۸۰٪+)' : 'سالم';
  return `
  <div class="card card-glass card-pad-lg">
    <div class="flex items-center gap-2.5 justify-between mb-2.5">
      <div class="flex items-center gap-10">
        <div class="stat-icon ${r.level === 'over' ? 'danger' : r.level === 'warning' ? 'warning' : 'brand'}">${icon(catIcon, 'icon-sm')}</div>
        <div class="flex flex-col">
          <span class="text-[14px/1.7] font-bold">${escapeHtml(label)}</span>
          <span class="text-[10px/1.5] text-fg-muted">سقف: ${escapeHtml(moneyNum(r.cap, base))}${b.carryForwardAmountMinor > 0 ? ` (+ ${escapeHtml(moneyNum(b.carryForwardAmountMinor, base))} منتقل‌شده)` : ''}</span>
        </div>
      </div>
      ${badge(levelLabel, levelKind, r.level === 'over' ? 'alert-circle' : r.level === 'warning' ? 'alert-triangle' : 'check-circle')}
    </div>
    <div class="progress mb-2">
      <div class="progress-fill ${r.level === 'over' ? 'danger' : r.level === 'warning' ? 'warning' : ''}" style="width:${Math.min(r.pct, 1) * 100}%"></div>
    </div>
    <div class="flex items-center gap-2.5 justify-between">
      <span class="text-[11px/1.6] text-fg-muted">مصرف‌شده: ${escapeHtml(moneyNum(r.spent, base))}</span>
      <span class="text-[11px/1.6] ${r.remaining < 0 ? 'text-danger' : 'text-success'} font-semibold tabular-nums">${r.remaining < 0 ? `عبور: ${escapeHtml(moneyNum(Math.abs(r.remaining), base))}` : `مانده: ${escapeHtml(moneyNum(r.remaining, base))}`}</span>
    </div>
    <div class="flex items-center gap-1.5 mt-3">
      <button class="btn btn-glass btn-sm grow" data-edit-bd="${b.id}">${icon('pencil', 'icon-xs')} ویرایش</button>
      ${r.remaining > 0 ? `<button class="btn btn-glass btn-sm grow" data-carry-bd="${b.id}">${icon('skip-forward', 'icon-xs')} انتقال مانده</button>` : ''}
      <button class="btn btn-danger-soft btn-sm" data-del-bd="${b.id}" aria-label="حذف">${icon('trash-2', 'icon-xs')}</button>
    </div>
  </div>`;
}

function proposalCard(p, base) {
  return `
  <div class="section-head mt-5">
    <p class="section-title">پیشنهاد بودجه</p>
  </div>
  <div class="card card-glass card-pad-lg">
    ${p.overallFromAvg != null || p.overallFromIncome != null ? `
    <div class="flex items-center gap-2.5 justify-between mb-2">
      <span class="text-[12px/1.6] text-fg-muted">پیشنهاد بودجه کلی (${p.source === 'real' ? 'میانگین مصرف واقعی' : 'برآورد/درآمد'})</span>
    </div>
    <div class="grid grid-cols-2 gap-3" style="gap:8px">
      ${p.overallFromAvg != null ? `
      <div class="stat-mini">
        <p class="l" style="margin:0">از الگوی مصرف</p>
        <p class="v tabular-nums">${moneyNum(p.overallFromAvg, base, { compact: true })}</p>
      </div>` : ''}
      ${p.overallFromIncome != null ? `
      <div class="stat-mini">
        <p class="l" style="margin:0">۷۰٪ درآمد</p>
        <p class="v tabular-nums">${moneyNum(p.overallFromIncome, base, { compact: true })}</p>
      </div>` : ''}
    </div>` : `<p class="text-[12px/1.6] text-fg-muted">برای پیشنهاد دقیق، چند ماه تراکنش ثبت کنید یا درآمد/هزینه ماهانه را در تکمیل اطلاعات وارد کنید.</p>`}
    ${p.perCategory.length > 0 ? `
    <p class="text-[11px/1.6] text-fg-muted mt-3 mb-1.5">سقف پیشنهادی دسته‌ها (میانگین مصرف):</p>
    <div class="flex flex-col gap-1.5">
      ${p.perCategory.map((c) => `
      <div class="flex items-center gap-2.5 justify-between">
        <span class="flex items-center gap-1.5 text-[11px/1.6] text-fg-muted">${icon(c.icon || 'tag', 'icon-xs')}${escapeHtml(c.name)}</span>
        <span class="text-[11px/1.6] font-semibold tabular-nums">${moneyNum(c.avg, base, { compact: true })}</span>
      </div>`).join('')}
    </div>` : ''}
  </div>`;
}

/* ---------- شیت تعریف/ویرایش بودجه ---------- */
function openBudgetSheet(existing, categories, proposal, onDone) {
  const base = state.profile?.baseCurrency || 'IRT';
  const monthKey = existing?.periodKey || currentMonthKey();
  const html = `
  <div id="bd-sheet">
    <div class="field">
      <label class="field-label">نوع بودجه</label>
      <div class="seg" id="bd-scope">
        <button type="button" class="seg-btn ${(!existing || existing.scope === 'overall') ? 'active' : ''}" data-scope="overall">کلی (کل هزینه ماه)</button>
        <button type="button" class="seg-btn ${existing?.scope === 'category' ? 'active' : ''}" data-scope="category">دسته‌ای</button>
      </div>
    </div>
    <div id="bd-cat-field" class="mt-2 ${existing?.scope === 'category' ? '' : 'hidden'}">
      ${selectField({
        id: 'bd-category', label: 'دسته هزینه', required: true,
        options: categories.filter((c) => c.isActive).map((c) => ({ value: c.id, label: c.name })),
        empty: 'انتخاب دسته', value: existing?.categoryId || ''
      })}
    </div>
    ${moneyField({
      id: 'bd-amount', label: 'مبلغ بودجه (سقف)', currency: base, required: true,
      value: existing ? formatInputNumber(existing.plannedAmountMinor) : (proposal?.overallFromAvg != null ? formatInputNumber(proposal.overallFromAvg) : ''),
      hint: 'ماه مالی شمسی · این عدد سقف مصرف است'
    })}
    <button class="btn btn-primary btn-block mt-4" id="bd-save">${icon('check', 'icon-sm')} ${existing ? 'ذخیره تغییرات' : 'تعریف بودجه'}</button>
  </div>`;

  openBottomSheet({ title: existing ? 'ویرایش بودجه' : `بودجه ${monthKeyLabel(monthKey)}`, html, onOpen: (wrap) => {
    const sheet = wrap.querySelector('#bd-sheet');
    let scope = existing?.scope || 'overall';
    sheet.querySelectorAll('#bd-scope .seg-btn').forEach((b) => b.addEventListener('click', () => {
      scope = b.dataset.scope;
      sheet.querySelectorAll('#bd-scope .seg-btn').forEach((x) => x.classList.toggle('active', x === b));
      sheet.querySelector('#bd-cat-field').classList.toggle('hidden', scope !== 'category');
    }));
    sheet.querySelector('#bd-save').addEventListener('click', async () => {
      clearFieldErrors(sheet);
      const raw = parseAmountInput(sheet.querySelector('#bd-amount').value);
      if (raw == null || raw <= 0) return showFieldError(sheet, 'bd-amount', 'مبلغ بودجه را وارد کنید.');
      const minor = base === 'USD' ? Math.round(raw * 100) : Math.round(raw);
      const categoryId = scope === 'category' ? sheet.querySelector('#bd-category').value : null;
      if (scope === 'category' && !categoryId) return showFieldError(sheet, 'bd-category', 'دسته را انتخاب کنید.');
      const res = await runAction(() => setBudget({
        periodKey: monthKey, scope, categoryId, plannedAmountMinor: minor
      }), { successMessage: 'بودجه ذخیره شد' });
      if (res.ok) { closeBottomSheet(); onDone(); }
    });
  } });
}

  HM.Pages = HM.Pages || {};
  HM.Pages.Budget = HM.Pages.Budget || {};
  HM.Pages.Budget = { mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Pages.Budget;
})(typeof window !== 'undefined' ? window : globalThis);
