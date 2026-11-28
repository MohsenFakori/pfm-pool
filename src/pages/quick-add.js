/* eslint-disable */
// pages/quick-add.js — classic script (بدون ES Module)؛ namespace: HM.Pages.QuickAdd
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../components/icons.js');
    require('../components/ui.js');
    require('../app/app-state.js');
    require('../services/transaction-service.js');
    require('../services/category-service.js');
    require('../services/account-service.js');
    require('../utils/formatters.js');
    require('../domain/jalali.js');
    require('../app/router.js');
  }
  const { icon } = HM.Components.Icons;
  const { openBottomSheet, closeBottomSheet, toast, moneyField, textareaField, selectField, showFieldError, clearFieldErrors, runAction, wireEnterNavigation, formatInputNumber } = HM.Components.UI;
  const { state } = HM.AppState;
  const { createTransaction, parseDateInput, formatDateInputValue } = HM.Services.Transaction;
  const { listCategories } = HM.Services.Category;
  const { listAccounts } = HM.Services.Account;
  const { parseAmountInput } = HM.Utils.Formatters;
  const { todayISO } = HM.Domain.Jalali;
  const { navigate } = HM.App.Router;

// ثبت سریع تراکنش (FAB مرکزی — ui-kit: Bottom nav + Sheet)
// PRD §10.4: نوع، مبلغ، ارز، دسته، تاریخ پیش‌فرض امروز، توضیح اختیاری، منبع درآمد اختیاری









function openQuickAdd({ presetType = 'expense' } = {}) {
  const base = state.profile?.baseCurrency || 'IRT';
  const digitEn = state.settings.digitStyle === 'en';
  const quickAmounts = base === 'IRT'
    ? [{ minor: 100000, label: '+۱۰۰ه' }, { minor: 500000, label: '+۵۰۰ه' }, { minor: 1000000, label: '+۱م' }]
    : [{ minor: 1000, label: '+$۱۰' }, { minor: 5000, label: '+$۵۰' }, { minor: 10000, label: '+$۱۰۰' }];

  const html = `
  <div id="quick-add">
    <div class="seg mb-3" id="qa-type" role="group" aria-label="نوع تراکنش">
      <button type="button" class="seg-btn success ${presetType === 'income' ? 'active' : ''}" data-type="income">${icon('arrow-down-left', 'icon-sm')}<span>درآمد</span></button>
      <button type="button" class="seg-btn danger ${presetType === 'expense' ? 'active' : ''}" data-type="expense">${icon('arrow-up-right', 'icon-sm')}<span>هزینه</span></button>
    </div>

    <div class="text-center mb-2">
      <p class="text-[11px/1.6] text-fg-muted" style="margin:0 0 4px">مبلغ را وارد کنید</p>
      <div class="flex items-center justify-center items-center gap-1.5">
        <span class="text-[30px/1.25] font-extrabold tabular-nums" id="qa-amount-display" style="color:var(--fg)">۰</span>
        <span class="text-[12px/1.6] text-fg-muted">${base === 'IRT' ? 'تومان' : 'دلار'}</span>
      </div>
    </div>

    ${moneyField({ id: 'qa-amount', label: 'مبلغ', currency: base, quickAmounts, required: true })}

    <div class="field">
      <label class="field-label">دسته <span class="text-danger">*</span></label>
      <div class="chips-row" id="qa-cats" role="group" aria-label="دسته"></div>
      <p class="field-error hidden" id="qa-cats-error" role="alert"></p>
    </div>

    <div class="grid grid-cols-2 gap-3 mt-1" style="gap:8px">
      <div class="field">
        <label class="field-label" for="qa-date">تاریخ</label>
        <div class="input-wrap">
          <span class="lead-icon">${icon('calendar', 'icon-sm')}</span>
          <input id="qa-date" class="input has-lead tabular-nums" inputmode="numeric" autocomplete="off" />
        </div>
        <p class="field-error hidden" id="qa-date-error" role="alert"></p>
      </div>
      <div class="field">
        <label class="field-label" for="qa-account">حساب (اختیاری)</label>
        <select id="qa-account" class="select"></select>
        <p class="field-hint">با انتخاب حساب، موجودی آن تغییر می‌کند</p>
      </div>
    </div>

    <div class="field" id="qa-source-field">
      <label class="field-label" for="qa-source">منبع درآمد (اختیاری)</label>
      <input id="qa-source" class="input" placeholder="مثلاً: شرکت، پروژه، اجاره" autocomplete="off" />
    </div>

    ${textareaField({ id: 'qa-note', label: 'توضیح (اختیاری)', placeholder: 'مثلاً: خرید هفتگی', maxlength: 160 })}

    <div class="flex items-center gap-2 mt-3">
      <button type="button" class="btn btn-glass grow" id="qa-cancel">انصراف</button>
      <button type="button" class="btn btn-cta grow" id="qa-save">${icon('check', 'icon-sm')} ثبت</button>
    </div>
    <button type="button" class="btn btn-ghost btn-block btn-sm mt-2" id="qa-save-next">${icon('plus', 'icon-xs')} ثبت و بعدی</button>
    <button type="button" class="btn btn-ghost btn-block btn-sm mt-1" id="qa-detailed">ثبت تفصیلی/بازه‌ای…</button>
  </div>`;

  let currentType = presetType;
  const sheet = openBottomSheet({ title: 'ثبت سریع تراکنش', html, onOpen: (wrap) => init(wrap) });

  async function init(wrap) {
    const root = wrap.querySelector('#quick-add');
    const cats = await listCategories({});
    const accounts = await listAccounts({ activeOnly: true });
    let selectedCat = null;
    let effectiveDate = todayISO();

    const typeSeg = root.querySelector('#qa-type');
    const accountSelect = root.querySelector('#qa-account');
    const sourceField = root.querySelector('#qa-source-field');

    accountSelect.innerHTML = `<option value="">بدون حساب (بدون تغییر موجودی)</option>` +
      accounts.map((a) => `<option value="${a.id}">${escape(a.name)} · ${a.currency === 'IRT' ? 'تومان' : 'دلار'}</option>`).join('');

    function renderCats() {
      const list = cats.filter((c) => c.isActive && c.type === currentType);
      selectedCat = null;
      root.querySelector('#qa-cats').innerHTML = list.map((c, i) => `
        <button type="button" class="chip ${i === 0 ? 'active' : ''}" data-cat="${c.id}" data-name="${escape(c.name)}">
          ${icon(c.icon || 'tag', 'icon-xs')}<span>${escape(c.name)}</span>
        </button>`).join('');
      if (list[0]) selectedCat = list[0].id;
      root.querySelectorAll('#qa-cats .chip').forEach((chip) => {
        chip.addEventListener('click', () => {
          root.querySelectorAll('#qa-cats .chip').forEach((c) => c.classList.remove('active'));
          chip.classList.add('active');
          selectedCat = chip.dataset.cat;
        });
      });
      sourceField.classList.toggle('hidden', currentType !== 'income');
      typeSeg.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.type === currentType));
    }

    typeSeg.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentType = btn.dataset.type;
        renderCats();
      });
    });

    const dateInput = root.querySelector('#qa-date');
    function syncDateInput() {
      dateInput.value = formatDateInputValue(effectiveDate, { calendar: state.settings.calendar });
    }
    syncDateInput();
    dateInput.addEventListener('input', () => {
      const iso = parseDateInput(dateInput.value, { calendar: state.settings.calendar });
      if (iso) { effectiveDate = iso; showDateError(null); } else if (dateInput.value.trim() !== '') {
        showDateError('قالب تاریخ: ۱۴۰۴/۰۹/۰۷');
      }
    });
    dateInput.addEventListener('set-today', () => { effectiveDate = todayISO(); syncDateInput(); });

    const amountInput = root.querySelector('#qa-amount');
    const amountDisplay = root.querySelector('#qa-amount-display');
    amountInput.addEventListener('input', () => {
      const n = parseAmountInput(amountInput.value) || 0;
      amountDisplay.textContent = formatInputNumber(n, digitEn);
    });
    root.querySelectorAll('[data-quick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cur = parseAmountInput(amountInput.value) || 0;
        const next = cur + Number(btn.dataset.quick);
        amountInput.value = formatInputNumber(next, digitEn);
        amountDisplay.textContent = formatInputNumber(next, digitEn);
      });
    });

    function showDateError(msg) {
      const el = root.querySelector('#qa-date-error');
      el.classList.toggle('hidden', !msg);
      el.innerHTML = msg ? `${icon('alert-circle', 'icon-xs')}<span>${msg}</span>` : '';
      dateInput.classList.toggle('invalid', !!msg);
    }

    async function save(keepOpen) {
      clearFieldErrors(root);
      const raw = parseAmountInput(amountInput.value);
      if (raw == null || raw <= 0) return showFieldError(root, 'qa-amount', 'مبلغ را وارد کنید.');
      if (!selectedCat) return showFieldError(root, 'qa-cats', 'دسته را انتخاب کنید.');
      const iso = parseDateInput(dateInput.value, { calendar: state.settings.calendar });
      if (!iso) return showFieldError(root, 'qa-date', 'تاریخ معتبر نیست.');

      const currency = base;
      const minor = currency === 'USD' ? Math.round(raw * 100) : Math.round(raw);
      const res = await runAction(() => createTransaction({
        type: currentType,
        amountMinor: minor,
        currency,
        categoryId: selectedCat,
        accountId: accountSelect.value || null,
        note: root.querySelector('#qa-note').value.trim() || null,
        source: currentType === 'income' ? (root.querySelector('#qa-source').value.trim() || null) : null,
        effectiveDate: iso,
        entryMode: 'quick'
      }), { successMessage: 'تراکنش ثبت شد' });

      if (res.ok && keepOpen) {
        // پاک‌سازی برای ثبت بعدی (ثبت مورد بعدی)
        amountInput.value = '';
        amountDisplay.textContent = '۰';
        root.querySelector('#qa-note').value = '';
        if (currentType === 'income') root.querySelector('#qa-source').value = '';
        amountInput.focus();
      } else if (res.ok) {
        closeBottomSheet();
      }
    }

    root.querySelector('#qa-cancel').addEventListener('click', () => closeBottomSheet());
    root.querySelector('#qa-save').addEventListener('click', () => save(false));
    root.querySelector('#qa-save-next').addEventListener('click', () => save(true));
    root.querySelector('#qa-detailed').addEventListener('click', () => {
      closeBottomSheet();
      navigate('transactions', { add: currentType });
    });
    wireEnterNavigation(root);
    renderCats();
    setTimeout(() => amountInput.focus(), 250);
  }
}

function escape(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  HM.Pages = HM.Pages || {};
  HM.Pages.QuickAdd = HM.Pages.QuickAdd || {};
  HM.Pages.QuickAdd = { openQuickAdd };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Pages.QuickAdd;
})(typeof window !== 'undefined' ? window : globalThis);
