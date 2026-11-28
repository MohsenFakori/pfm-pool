/* eslint-disable */
// pages/transactions.js — classic script (بدون ES Module)؛ namespace: HM.Pages.Transactions
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../components/icons.js');
    require('../components/shell.js');
    require('../components/ui.js');
    require('../app/app-state.js');
    require('../services/transaction-service.js');
    require('../services/category-service.js');
    require('../services/account-service.js');
    require('../domain/calculations.js');
    require('../domain/jalali.js');
    require('../utils/formatters.js');
    require('../app/router.js');
  }
  const { icon } = HM.Components.Icons;
  const { pageHeader, wirePageHeader } = HM.Components.Shell;
  const { escapeHtml, toast, openBottomSheet, closeBottomSheet, confirmDialog, moneyField, selectField, textareaField, showFieldError, clearFieldErrors, runAction, emptyState, skeletonList, badge, moneyNum, formatInputNumber, wireEnterNavigation } = HM.Components.UI;
  const { state, fmtOpts } = HM.AppState;
  const { listTransactions, createTransaction, updateTransaction, deleteTransaction, parseDateInput, formatDateInputValue } = HM.Services.Transaction;
  const { listCategories } = HM.Services.Category;
  const { listAccounts } = HM.Services.Account;
  const { cashFlowTotals } = HM.Domain.Calcs;
  const { currentMonthKey, todayISO } = HM.Domain.Jalali;
  const { formatDate, formatRelativeDate, parseAmountInput, monthKeyLabel } = HM.Utils.Formatters;
  const { navigate } = HM.App.Router;

// درآمد و هزینه (فاز ۶) — فهرست، فیلتر، ثبت تفصیلی/بازه‌ای، ویرایش/حذف











async function mount(root, params) {
  root.innerHTML = `<div class="page">${skeletonList(6)}</div>`;

  const [transactions, categories, accounts] = await Promise.all([
    listTransactions({}),
    listCategories({}),
    listAccounts({ activeOnly: true })
  ]);
  const catById = new Map(categories.map((c) => [c.id, c]));

  const ui = {
    month: params.month || currentMonthKey(),
    type: 'all',
    categoryId: '',
    from: null, to: null,
    min: null, max: null
  };

  function filtered() {
    return transactions.filter((t) => {
      if (ui.month !== 'all' && t.monthKey !== ui.month) return false;
      if (ui.type !== 'all' && t.type !== ui.type) return false;
      if (ui.categoryId && t.categoryId !== ui.categoryId) return false;
      if (ui.from && t.effectiveDate < ui.from) return false;
      if (ui.to && t.effectiveDate > ui.to) return false;
      if (ui.min != null && (t.baseAmountMinor ?? 0) < ui.min) return false;
      if (ui.max != null && (t.baseAmountMinor ?? 0) > ui.max) return false;
      return true;
    });
  }

  function render() {
    const rows = filtered();
    const totals = cashFlowTotals(rows);
    const monthChips = buildMonthChips(transactions);
    const hasAdvanced = !!(ui.categoryId || ui.from || ui.to || ui.min != null || ui.max != null);

    root.innerHTML = `
    ${pageHeader({ title: 'درآمد و هزینه', subtitle: `${rows.length} تراکنش`, backRoute: 'dashboard' })}
    <div class="page">
      <div class="chips-row mb-2" id="month-chips">
        <button class="chip ${ui.month === 'all' ? 'active' : ''}" data-month="all">همه</button>
        ${monthChips.map((m) => `<button class="chip ${ui.month === m ? 'active' : ''}" data-month="${m}">${escapeHtml(monthKeyLabel(m))}</button>`).join('')}
      </div>
      <div class="chips-row mb-3" id="type-chips">
        ${[['all', 'همه'], ['income', 'درآمد'], ['expense', 'هزینه']].map(([v, l]) =>
          `<button class="chip ${ui.type === v ? 'active' : ''}" data-type="${v}">${l}</button>`).join('')}
        <button class="chip ${hasAdvanced ? 'active' : ''}" id="open-filters">${icon('filter', 'icon-xs')} فیلتر پیشرفته${hasAdvanced ? ' ✓' : ''}</button>
      </div>

      <div class="card card-glass card-pad-sm mb-3 grid grid-cols-2 gap-3" style="gap:8px">
        <div>
          <p class="text-[10px/1.5] text-fg-muted mb-0.5">جمع ورودی (فیلترشده)</p>
          <p class="text-[15px/1.6] font-bold text-success tabular-nums">${moneyNum(totals.income, base())}</p>
        </div>
        <div style="border-right:1px solid var(--line);padding-right:12px">
          <p class="text-[10px/1.5] text-fg-muted mb-0.5">جمع خروجی (فیلترشده)</p>
          <p class="text-[15px/1.6] font-bold text-danger tabular-nums">${moneyNum(totals.expense, base())}</p>
        </div>
      </div>

      <button class="btn btn-primary btn-block btn-sm mb-3" id="btn-detailed">${icon('plus', 'icon-xs')} ثبت تفصیلی / بازه‌ای</button>

      ${rows.length === 0 ? emptyState({
        icon: 'inbox', title: 'تراکنشی در این فهرست نیست',
        message: 'با دکمه + پایین صفحه ثبت سریع کنید یا ثبت تفصیلی را باز کنید.',
        actionHtml: `<button class="btn btn-cta btn-sm" id="empty-add" style="margin-top:8px">${icon('plus', 'icon-xs')} ثبت تراکنش</button>`
      }) : renderGroupedList(rows, catById)}
    </div>`;

    wirePageHeader(root);
    root.querySelectorAll('[data-month]').forEach((b) => b.addEventListener('click', () => { ui.month = b.dataset.month; render(); }));
    root.querySelectorAll('[data-type]').forEach((b) => b.addEventListener('click', () => { ui.type = b.dataset.type; render(); }));
    root.querySelector('#open-filters')?.addEventListener('click', () => openFilterSheet(ui, categories, () => render()));
    root.querySelector('#btn-detailed')?.addEventListener('click', () => openDetailedAdd(params.add || 'expense', categories, accounts, () => render()));
    root.querySelector('#empty-add')?.addEventListener('click', () => openDetailedAdd('expense', categories, accounts, () => render()));
    root.querySelectorAll('[data-tx-id]').forEach((row) => {
      row.addEventListener('click', () => {
        const tx = transactions.find((t) => t.id === row.dataset.txId);
        if (tx) openEditSheet(tx, categories, accounts, () => render());
      });
    });
  }

  function buildMonthChips(txs) {
    const months = [...new Set(txs.map((t) => t.monthKey))].sort().reverse();
    const cur = currentMonthKey();
    const out = [];
    if (!months.includes(cur)) out.push(cur);
    return [...out, ...months].slice(0, 6);
  }

  render();
  if (params.add) {
    setTimeout(() => openDetailedAdd(params.add, categories, accounts, () => render()), 350);
  }
}

function base() { return state.profile?.baseCurrency || 'IRR'; }

/* ---------- فهرست گروه‌بندی‌شده بر اساس روز ---------- */
function renderGroupedList(rows, catById) {
  const groups = new Map();
  for (const t of [...rows].sort((a, b) => (b.effectiveDate || '').localeCompare(a.effectiveDate || ''))) {
    if (!groups.has(t.effectiveDate)) groups.set(t.effectiveDate, []);
    groups.get(t.effectiveDate).push(t);
  }
  const opts = fmtOpts();
  return `<div class="flex flex-col gap-3">${[...groups.entries()].map(([date, list]) => `
    <div>
      <p class="text-[11px/1.6] text-fg-muted mb-1.5" style="padding:0 4px">${escapeHtml(formatRelativeDate(date, opts) || formatDate(date, { ...opts, style: 'long' }))}</p>
      <div class="list">
        ${list.map((t) => txRow(t, catById)).join('')}
      </div>
    </div>`).join('')}</div>`;
}

function txRow(t, catById) {
  const cat = catById.get(t.categoryId);
  const isIncome = t.type === 'income';
  return `
  <button class="list-row" data-tx-id="${t.id}">
    <div class="tx-icon ${isIncome ? 'stat-icon success' : 'stat-icon danger'}">${icon(cat?.icon || (isIncome ? 'arrow-down-left' : 'arrow-up-right'), 'icon-sm')}</div>
    <div class="flex flex-col grow" style="min-width:0">
      <span class="text-[12px/1.6] font-medium" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(t.note || cat?.name || (isIncome ? 'درآمد' : 'هزینه'))}</span>
      <span class="text-[10px/1.5] text-fg-muted">${escapeHtml(cat?.name || 'بدون دسته')}${t.accountId ? ' · با حساب' : ''}${t.entryMode === 'ranged' ? ' · بازه‌ای' : ''}${t.currency !== base() ? ` · ${t.currency === 'USD' ? 'دلار' : 'تومان'}` : ''}</span>
    </div>
    <span class="text-[12px/1.6] font-bold tabular-nums ${isIncome ? 'text-success' : 'text-danger'}">${isIncome ? '+' : '−'}${moneyNum(t.amountMinor, t.currency)}</span>
  </button>`;
}

/* ---------- شیت فیلتر پیشرفته (ui-kit: Bottom Sheet) ---------- */
function openFilterSheet(ui, categories, onApply) {
  const html = `
  <div id="filter-sheet">
    <div class="field">
      <label class="field-label">بازه تاریخ</label>
      <div class="grid grid-cols-2 gap-3" style="gap:8px">
        <div class="input-wrap"><span class="lead-icon">${icon('calendar', 'icon-xs')}</span><input id="f-from" class="input has-lead tabular-nums" placeholder="از" inputmode="numeric"></div>
        <div class="input-wrap"><span class="lead-icon">${icon('calendar', 'icon-xs')}</span><input id="f-to" class="input has-lead tabular-nums" placeholder="تا" inputmode="numeric"></div>
      </div>
      <p class="field-hint">قالب: ۱۴۰۵/۰۹/۰۷</p>
    </div>
    ${selectField({
      id: 'f-cat', label: 'دسته', empty: 'همه دسته‌ها',
      options: categories.filter((c) => c.isActive).map((c) => ({ value: c.id, label: c.name })),
      value: ui.categoryId
    })}
    <div class="grid grid-cols-2 gap-3 mt-2" style="gap:8px">
      ${moneyField({ id: 'f-min', label: 'حداقل مبلغ', currency: base() })}
      ${moneyField({ id: 'f-max', label: 'حداکثر مبلغ', currency: base() })}
    </div>
    <div class="flex items-center gap-2 mt-4">
      <button class="btn btn-glass grow" id="f-reset">پاک‌سازی</button>
      <button class="btn btn-primary grow" id="f-apply">اعمال فیلتر</button>
    </div>
  </div>`;
  openBottomSheet({
    title: 'فیلترهای پیشرفته', html,
    onOpen: (wrap) => {
      const sheet = wrap.querySelector('#filter-sheet');
      wireEnterNavigation(sheet);
      sheet.querySelector('#f-apply').addEventListener('click', () => {
        Object.assign(ui, readFilterState(sheet));
        closeBottomSheet();
        onApply();
      });
      sheet.querySelector('#f-reset').addEventListener('click', () => {
        Object.assign(ui, { categoryId: '', from: null, to: null, min: null, max: null });
        closeBottomSheet();
        onApply();
      });
    }
  });
}

function readFilterState(sheet) {
  const from = parseDateInput(sheet.querySelector('#f-from').value, { calendar: state.settings.calendar });
  const to = parseDateInput(sheet.querySelector('#f-to').value, { calendar: state.settings.calendar });
  const min = parseAmountInput(sheet.querySelector('#f-min').value);
  const max = parseAmountInput(sheet.querySelector('#f-max').value);
  return {
    categoryId: sheet.querySelector('#f-cat').value || '',
    from: from || null, to: to || null,
    min: min != null && min > 0 ? (base() === 'USD' ? Math.round(min * 100) : Math.round(min)) : null,
    max: max != null && max > 0 ? (base() === 'USD' ? Math.round(max * 100) : Math.round(max)) : null
  };
}

/* ---------- ثبت تفصیلی / بازه‌ای ---------- */
function openDetailedAdd(presetType, categories, accounts, onDone) {
  const baseCur = base();
  const isUsd = baseCur === 'USD';
  const html = `
  <div id="add-sheet">
    <div class="seg mb-3" id="da-mode" role="group" aria-label="نوع ثبت">
      <button type="button" class="seg-btn active" data-mode="single">تک‌تاریخ</button>
      <button type="button" class="seg-btn" data-mode="ranged">بازه‌ای (درآمد)</button>
    </div>
    <div class="seg mb-3" id="da-type" role="group" aria-label="نوع تراکنش">
      <button type="button" class="seg-btn success ${presetType === 'income' ? 'active' : ''}" data-type="income">درآمد</button>
      <button type="button" class="seg-btn danger ${presetType === 'expense' ? 'active' : ''}" data-type="expense">هزینه</button>
    </div>
    ${moneyField({ id: 'da-amount', label: 'مبلغ', currency: baseCur, required: true })}
    <div class="field mt-2">
      <label class="field-label">دسته <span class="text-danger">*</span></label>
      <div class="chips-row" id="da-cats"></div>
      <p class="field-error hidden" id="da-cats-error" role="alert"></p>
    </div>
    <div id="da-single-date" class="mt-2">
      <div class="field">
        <label class="field-label" for="da-date">تاریخ</label>
        <div class="input-wrap">
          <span class="lead-icon">${icon('calendar', 'icon-sm')}</span>
          <input id="da-date" class="input has-lead tabular-nums" inputmode="numeric" autocomplete="off" />
        </div>
        <p class="field-error hidden" id="da-date-error" role="alert"></p>
      </div>
    </div>
    <div id="da-range-dates" class="mt-2 hidden">
      <div class="grid grid-cols-2 gap-3" style="gap:8px">
        <div class="field">
          <label class="field-label" for="da-start">تاریخ شروع</label>
          <div class="input-wrap"><span class="lead-icon">${icon('calendar', 'icon-xs')}</span><input id="da-start" class="input has-lead tabular-nums" inputmode="numeric"></div>
          <p class="field-error hidden" id="da-start-error" role="alert"></p>
        </div>
        <div class="field">
          <label class="field-label" for="da-end">تاریخ پایان</label>
          <div class="input-wrap"><span class="lead-icon">${icon('calendar', 'icon-xs')}</span><input id="da-end" class="input has-lead tabular-nums" inputmode="numeric"></div>
          <p class="field-error hidden" id="da-end-error" role="alert"></p>
        </div>
      </div>
      <div class="note mt-2">${icon('info', 'icon-sm')}<span>بازه باید درون یک ماه شمسی باشد؛ در غیر این صورت ثبت رد می‌شود (قاعده تفکیک اجباری — DOMAIN-RULES §6).</span></div>
    </div>
    <div class="mt-2">
      ${selectField({
        id: 'da-account', label: 'حساب (اختیاری)',
        empty: 'بدون حساب — موجودی تغییر نمی‌کند',
        options: accounts.map((a) => ({ value: a.id, label: `${a.name} · ${a.currency === 'IRR' ? 'تومان' : 'دلار'}` })),
        hint: 'با انتخاب حساب، موجودی آن به‌صورت صریح تغییر می‌کند'
      })}
    </div>
    <div class="field mt-2" id="da-source-wrap">
      <label class="field-label" for="da-source">منبع درآمد (اختیاری)</label>
      <input id="da-source" class="input" placeholder="مثلاً: حقوق از شرکت" autocomplete="off" />
    </div>
    <div class="mt-2">${textareaField({ id: 'da-note', label: 'توضیح (اختیاری)', maxlength: 160 })}</div>
    <button class="btn btn-primary btn-block mt-4" id="da-save">${icon('check', 'icon-sm')} ثبت تراکنش</button>
  </div>`;

  openBottomSheet({ title: 'ثبت تفصیلی تراکنش', html, onOpen: (wrap) => initAdd(wrap, categories) });

  function initAdd(wrap, cats) {
    const sheet = wrap.querySelector('#add-sheet');
    let mode = 'single';
    let currentType = presetType === 'income' ? 'income' : 'expense';
    let selectedCat = null;

    const dateInput = sheet.querySelector('#da-date');
    let effectiveDate = todayISO();
    syncDate(dateInput, effectiveDate);
    dateInput.addEventListener('input', () => {
      const iso = parseDateInput(dateInput.value, { calendar: state.settings.calendar });
      if (iso) { effectiveDate = iso; fieldError('da-date', null); } else fieldError('da-date', 'قالب تاریخ: ۱۴۰۵/۰۹/۰۷');
    });
    dateInput.addEventListener('set-today', () => { effectiveDate = todayISO(); syncDate(dateInput, effectiveDate); });

    for (const id of ['da-start', 'da-end']) {
      const el = sheet.querySelector(`#${id}`);
      syncDate(el, todayISO());
      el.addEventListener('input', () => fieldError(id, null));
    }

    function syncDate(input, iso) { input.value = formatDateInputValue(iso, { calendar: state.settings.calendar }); }
    function fieldError(id, msg) {
      const el = sheet.querySelector(`#${id}-error`);
      el.classList.toggle('hidden', !msg);
      el.innerHTML = msg ? `${icon('alert-circle', 'icon-xs')}<span>${escapeHtml(msg)}</span>` : '';
    }

    function renderCats() {
      const list = cats.filter((c) => c.isActive && c.type === currentType);
      selectedCat = null;
      sheet.querySelector('#da-cats').innerHTML = list.map((c, i) => `
        <button type="button" class="chip ${i === 0 ? 'active' : ''}" data-cat="${c.id}">${icon(c.icon || 'tag', 'icon-xs')}<span>${escapeHtml(c.name)}</span></button>`).join('');
      if (list[0]) selectedCat = list[0].id;
      sheet.querySelectorAll('#da-cats .chip').forEach((chip) => {
        chip.addEventListener('click', () => {
          sheet.querySelectorAll('#da-cats .chip').forEach((c) => c.classList.remove('active'));
          chip.classList.add('active');
          selectedCat = chip.dataset.cat;
        });
      });
      sheet.querySelector('#da-source-wrap').classList.toggle('hidden', currentType !== 'income');
    }
    renderCats();

    sheet.querySelectorAll('#da-type .seg-btn').forEach((b) => b.addEventListener('click', () => {
      currentType = b.dataset.type;
      sheet.querySelectorAll('#da-type .seg-btn').forEach((x) => x.classList.toggle('active', x === b));
      renderCats();
    }));
    sheet.querySelectorAll('#da-mode .seg-btn').forEach((b) => b.addEventListener('click', () => {
      mode = b.dataset.mode;
      sheet.querySelectorAll('#da-mode .seg-btn').forEach((x) => x.classList.toggle('active', x === b));
      sheet.querySelector('#da-single-date').classList.toggle('hidden', mode !== 'single');
      sheet.querySelector('#da-range-dates').classList.toggle('hidden', mode !== 'ranged');
      if (mode === 'ranged') {
        // بازه‌ای برای ثبت مجموع درآمد است (قاعده ۹.۶)
        currentType = 'income';
        sheet.querySelectorAll('#da-type .seg-btn').forEach((x) => x.classList.toggle('active', x.dataset.type === 'income'));
        renderCats();
      }
    }));

    sheet.querySelector('#da-save').addEventListener('click', async () => {
      clearFieldErrors(sheet);
      const raw = parseAmountInput(sheet.querySelector('#da-amount').value);
      if (raw == null || raw <= 0) return showFieldError(sheet, 'da-amount', 'مبلغ را وارد کنید.');
      if (!selectedCat) return showFieldError(sheet, 'da-cats', 'دسته را انتخاب کنید.');
      const minor = isUsd ? Math.round(raw * 100) : Math.round(raw);
      const input = {
        type: currentType,
        amountMinor: minor,
        currency: baseCur,
        categoryId: selectedCat,
        accountId: sheet.querySelector('#da-account').value || null,
        note: sheet.querySelector('#da-note').value.trim() || null,
        source: currentType === 'income' ? (sheet.querySelector('#da-source').value.trim() || null) : null,
        entryMode: mode === 'ranged' ? 'ranged' : 'detailed'
      };
      if (mode === 'ranged') {
        input.periodStart = parseDateInput(sheet.querySelector('#da-start').value, { calendar: state.settings.calendar });
        input.periodEnd = parseDateInput(sheet.querySelector('#da-end').value, { calendar: state.settings.calendar });
        if (!input.periodStart) return showFieldError(sheet, 'da-start', 'تاریخ شروع معتبر نیست.');
        if (!input.periodEnd) return showFieldError(sheet, 'da-end', 'تاریخ پایان معتبر نیست.');
      } else {
        const iso = parseDateInput(dateInput.value, { calendar: state.settings.calendar });
        if (!iso) return showFieldError(sheet, 'da-date', 'تاریخ معتبر نیست.');
        input.effectiveDate = iso;
      }
      const res = await runAction(() => createTransaction(input), { successMessage: 'تراکنش ثبت شد' });
      if (res.ok) { closeBottomSheet(); onDone(); }
    });
    wireEnterNavigation(sheet);
  }
}

/* ---------- ویرایش/حذف ---------- */
function openEditSheet(tx, categories, accounts, onDone) {
  const majorVal = tx.currency === 'USD' ? (tx.amountMinor / 100) : tx.amountMinor;
  const cat = categories.find((c) => c.id === tx.categoryId);
  const html = `
  <div id="edit-sheet">
    <div class="flex items-center gap-2.5 justify-between mb-3">
      ${badge(cat?.name || 'بدون دسته', 'brand', cat?.icon)}
      ${badge(tx.entryMode === 'ranged' ? 'بازه‌ای' : (tx.type === 'income' ? 'درآمد' : 'هزینه'), tx.type === 'income' ? 'success' : 'danger')}
    </div>
    ${moneyField({ id: 'ed-amount', label: 'مبلغ', currency: tx.currency, value: formatInputNumber(majorVal, state.settings.digitStyle === 'en'), required: true })}
    <div class="field mt-2">
      <label class="field-label">دسته <span class="text-danger">*</span></label>
      <div class="chips-row" id="ed-cats"></div>
    </div>
    ${tx.entryMode === 'ranged' ? `
      <div class="grid grid-cols-2 gap-3 mt-2" style="gap:8px">
        <div class="field">
          <label class="field-label" for="ed-start">شروع بازه</label>
          <div class="input-wrap"><span class="lead-icon">${icon('calendar', 'icon-xs')}</span><input id="ed-start" class="input has-lead tabular-nums" inputmode="numeric"></div>
          <p class="field-error hidden" id="ed-start-error" role="alert"></p>
        </div>
        <div class="field">
          <label class="field-label" for="ed-end">پایان بازه</label>
          <div class="input-wrap"><span class="lead-icon">${icon('calendar', 'icon-xs')}</span><input id="ed-end" class="input has-lead tabular-nums" inputmode="numeric"></div>
          <p class="field-error hidden" id="ed-end-error" role="alert"></p>
        </div>
      </div>` : `
      <div class="field mt-2">
        <label class="field-label" for="ed-date">تاریخ</label>
        <div class="input-wrap"><span class="lead-icon">${icon('calendar', 'icon-sm')}</span><input id="ed-date" class="input has-lead tabular-nums" inputmode="numeric"></div>
        <p class="field-error hidden" id="ed-date-error" role="alert"></p>
      </div>`}
    <div class="mt-2">
      ${selectField({
        id: 'ed-account', label: 'حساب',
        empty: 'بدون حساب — موجودی تغییر نمی‌کند',
        options: accounts.map((a) => ({ value: a.id, label: `${a.name} · ${a.currency === 'IRR' ? 'تومان' : 'دلار'}` })),
        value: tx.accountId || ''
      })}
    </div>
    <div class="mt-2">${textareaField({ id: 'ed-note', label: 'توضیح', value: tx.note || '', maxlength: 160 })}</div>
    ${tx.type === 'income' ? `
    <div class="field mt-2">
      <label class="field-label" for="ed-source">منبع درآمد</label>
      <input id="ed-source" class="input" value="${escapeHtml(tx.source || '')}" autocomplete="off" />
    </div>` : ''}
    <button class="btn btn-primary btn-block mt-4" id="ed-save">${icon('save', 'icon-sm')} ذخیره تغییرات</button>
    <button class="btn btn-danger-soft btn-block mt-2" id="ed-delete">${icon('trash-2', 'icon-sm')} حذف تراکنش</button>
  </div>`;

  openBottomSheet({ title: 'ویرایش تراکنش', html, onOpen: (wrap) => initEdit(wrap) });

  function initEdit(wrap) {
    const sheet = wrap.querySelector('#edit-sheet');
    let selectedCat = tx.categoryId;
    const dateInput = sheet.querySelector('#ed-date');
    if (dateInput) {
      dateInput.value = formatDateInputValue(tx.effectiveDate, { calendar: state.settings.calendar });
      dateInput.addEventListener('input', () => showFieldError(sheet, 'ed-date', parseDateInput(dateInput.value, { calendar: state.settings.calendar }) ? null : 'قالب تاریخ: ۱۴۰۵/۰۹/۰۷'));
    }
    for (const [id, val] of [['ed-start', tx.periodStart], ['ed-end', tx.periodEnd]]) {
      const el = sheet.querySelector(`#${id}`);
      if (el) el.value = formatDateInputValue(val, { calendar: state.settings.calendar });
    }

    const list = categories.filter((c) => c.isActive && c.type === tx.type);
    sheet.querySelector('#ed-cats').innerHTML = list.map((c) => `
      <button type="button" class="chip ${c.id === tx.categoryId ? 'active' : ''}" data-cat="${c.id}">${icon(c.icon || 'tag', 'icon-xs')}<span>${escapeHtml(c.name)}</span></button>`).join('');
    sheet.querySelectorAll('#ed-cats .chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        sheet.querySelectorAll('#ed-cats .chip').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        selectedCat = chip.dataset.cat;
      });
    });

    sheet.querySelector('#ed-save').addEventListener('click', async () => {
      clearFieldErrors(sheet);
      const raw = parseAmountInput(sheet.querySelector('#ed-amount').value);
      if (raw == null || raw <= 0) return showFieldError(sheet, 'ed-amount', 'مبلغ را وارد کنید.');
      const minor = tx.currency === 'USD' ? Math.round(raw * 100) : Math.round(raw);
      const patch = {
        amountMinor: minor,
        categoryId: selectedCat,
        accountId: sheet.querySelector('#ed-account').value || null,
        note: sheet.querySelector('#ed-note').value.trim() || null
      };
      const srcInput = sheet.querySelector('#ed-source');
      if (srcInput) patch.source = srcInput.value.trim() || null;
      if (tx.entryMode === 'ranged') {
        patch.periodStart = parseDateInput(sheet.querySelector('#ed-start').value, { calendar: state.settings.calendar });
        patch.periodEnd = parseDateInput(sheet.querySelector('#ed-end').value, { calendar: state.settings.calendar });
        if (!patch.periodStart) return showFieldError(sheet, 'ed-start', 'تاریخ شروع معتبر نیست.');
        if (!patch.periodEnd) return showFieldError(sheet, 'ed-end', 'تاریخ پایان معتبر نیست.');
      } else {
        const iso = parseDateInput(dateInput.value, { calendar: state.settings.calendar });
        if (!iso) return showFieldError(sheet, 'ed-date', 'تاریخ معتبر نیست.');
        patch.effectiveDate = iso;
      }
      const res = await runAction(() => updateTransaction(tx.id, patch), { successMessage: 'تغییرات ذخیره شد' });
      if (res.ok) { closeBottomSheet(); onDone(); }
    });

    sheet.querySelector('#ed-delete').addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'حذف تراکنش',
        message: 'این تراکنش آرشیو می‌شود (حذف نرم) و در صورت داشتن اثر حسابی، اثر آن معکوس خواهد شد.',
        confirmText: 'حذف', danger: true
      });
      if (!ok) return;
      const res = await runAction(() => deleteTransaction(tx.id), { successMessage: 'تراکنش حذف شد' });
      if (res.ok) { closeBottomSheet(); onDone(); }
    });
    wireEnterNavigation(sheet);
  }
}

  HM.Pages = HM.Pages || {};
  HM.Pages.Transactions = HM.Pages.Transactions || {};
  HM.Pages.Transactions = { mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Pages.Transactions;
})(typeof window !== 'undefined' ? window : globalThis);
