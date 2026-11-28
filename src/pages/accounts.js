/* eslint-disable */
// pages/accounts.js — classic script (بدون ES Module)؛ namespace: HM.Pages.Accounts
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../components/icons.js');
    require('../components/shell.js');
    require('../components/ui.js');
    require('../app/app-state.js');
    require('../services/account-service.js');
    require('../services/rate-service.js');
    require('../domain/currency.js');
    require('../utils/formatters.js');
  }
  const { icon } = HM.Components.Icons;
  const { pageHeader, wirePageHeader } = HM.Components.Shell;
  const { escapeHtml, toast, openBottomSheet, closeBottomSheet, confirmDialog, moneyField, selectField, textField, showFieldError, clearFieldErrors, runAction, emptyState, skeletonList, badge, moneyNum, moneyText, formatInputNumber } = HM.Components.UI;
  const { state } = HM.AppState;
  const { listAccounts, createAccount, updateAccount, toggleAccountActive, deleteAccount, accountAllocationState, accountsTotalInBase } = HM.Services.Account;
  const { getCurrentRate } = HM.Services.Rate;
  const { toBaseMinor } = HM.Domain.Currency;
  const { parseAmountInput } = HM.Utils.Formatters;
  const { formatMoney } = HM.Utils.Formatters;

// حساب‌ها (فاز ۶) — چند حساب، موجودی دستی (جایگزینی)، فعال/غیرفعال، حذف با کنترل تخصیص









async function mount(root) {
  root.innerHTML = `<div class="page">${skeletonList(4)}</div>`;

  function render() {
    return refresh();
  }

  async function refresh() {
    const [accounts, rate] = await Promise.all([listAccounts({}), getCurrentRate()]);
    const base = state.profile?.baseCurrency || 'IRR';
    const total = await accountsTotalInBase(base, rate?.rate ?? null);
    const rows = await Promise.all(accounts.map(async (a) => ({
      account: a,
      allocation: await accountAllocationState(a)
    })));

    root.innerHTML = `
    ${pageHeader({
      title: 'حساب‌ها', subtitle: `${accounts.length} حساب · ${formatMoney(total.total, base, { digitStyle: state.settings.digitStyle, compact: true }).text}`,
      backRoute: 'dashboard',
      actionsHtml: `<button class="btn-icon btn-icon-sm" id="acc-add" aria-label="افزودن حساب">${icon('plus', 'icon-lg')}</button>`
    })}
    <div class="page">
      <div class="note mb-3">${icon('shield', 'icon-sm')}<span>شماره کارت یا اطلاعات حساس بانکی دریافت نمی‌شود — فقط نام و موجودی. تغییر دستی موجودی «جایگزینی» است، نه درآمد/هزینه.</span></div>

      ${accounts.length === 0 ? emptyState({
        icon: 'landmark', title: 'حسابی ثبت نشده',
        message: 'حساب‌های بانکی/نقدی خود را با موجودی فعلی ثبت کنید تا در دارایی و ضربه‌گیر لحاظ شوند.',
        actionHtml: `<button class="btn btn-primary btn-sm" id="acc-add-2" style="margin-top:8px">${icon('plus', 'icon-xs')} افزودن حساب</button>`
      }) : `
      <div class="flex flex-col gap-10">
        ${rows.map(({ account: a, allocation }) => accountCard(a, allocation, base, rate?.rate ?? null)).join('')}
      </div>
      <button class="btn btn-primary btn-block mt-4" id="acc-add-3">${icon('plus', 'icon-xs')} افزودن حساب جدید</button>`}
    </div>`;

    wirePageHeader(root);
    root.querySelectorAll('[data-acc-add]').forEach((b) => b.addEventListener('click', () => openAccountSheet(null, render)));
    root.querySelectorAll('[data-edit-acc]').forEach((b) => b.addEventListener('click', () => {
      const acc = accounts.find((x) => x.id === b.dataset.editAcc);
      if (acc) openAccountSheet(acc, render);
    }));
    root.querySelectorAll('[data-toggle-acc]').forEach((b) => b.addEventListener('click', async (e) => {
      e.stopPropagation();
      const acc = accounts.find((x) => x.id === b.dataset.toggleAcc);
      if (!acc) return;
      const res = await runAction(() => toggleAccountActive(acc.id, !acc.isActive));
      if (res.ok) render();
    }));
    root.querySelectorAll('[data-del-acc]').forEach((b) => b.addEventListener('click', async (e) => {
      e.stopPropagation();
      const acc = accounts.find((x) => x.id === b.dataset.delAcc);
      if (!acc) return;
      const ok = await confirmDialog({
        title: 'حذف حساب',
        message: `حساب «${escapeHtml(acc.name)}» حذف شود؟ اگر تراکنش/تخصیص/اثری داشته باشد، حذف انجام نمی‌شود و غیرفعال‌سازی پیشنهاد می‌شود.`,
        confirmText: 'حذف', danger: true
      });
      if (!ok) return;
      const res = await runAction(() => deleteAccount(acc.id));
      if (res.ok) { toast('حساب حذف شد', 'success'); render(); }
      else if (String(res.error?.message || '').includes('تخصیص')) {
        const archive = await confirmDialog({ title: 'به‌جای حذف، غیرفعال شود؟', message: res.error.message, confirmText: 'غیرفعال کن' });
        if (archive) { await runAction(() => toggleAccountActive(acc.id, false)); render(); }
      }
    }));
  }

  refresh();
}

function accountCard(a, allocation, base, rate) {
  const valueBase = a.currentBalanceMinor == null ? null : toBaseMinor(a.currentBalanceMinor, a.currency, base, rate);
  const allocatedBadge = allocation && allocation.allocated > 0
    ? badge(`تخصیص‌یافته: ${moneyNum(allocation.allocated, a.currency, { compact: true })}`, 'info')
    : '';
  return `
  <div class="card card-glass card-pad-lg ${!a.isActive ? 'opacity-60' : ''}">
    <div class="flex items-center gap-2.5 justify-between mb-2">
      <div class="flex items-center gap-10">
        <div class="stat-icon ${a.currency === 'USD' ? 'info' : 'brand'}">${icon('landmark', 'icon-sm')}</div>
        <div class="flex flex-col">
          <span class="text-[14px/1.7] font-bold">${escapeHtml(a.name)}</span>
          <span class="text-[10px/1.5] text-fg-muted">${a.currency === 'IRR' ? 'تومان' : 'دلار'} · ${a.isActive ? 'فعال' : 'غیرفعال'}</span>
        </div>
      </div>
      ${allocatedBadge}
    </div>
    <div class="flex items-center gap-2.5 justify-between">
      <div class="flex flex-col">
        <span class="text-[10px/1.5] text-fg-muted">موجودی فعلی</span>
        <span class="text-[20px/1.4] font-bold tabular-nums">${a.currentBalanceMinor == null ? 'ثبت نشده' : moneyNum(a.currentBalanceMinor, a.currency)}</span>
        ${valueBase != null && a.currency !== base ? `<span class="text-[10px/1.5] text-fg-subtle">≈ ${moneyText(valueBase, base, { compact: true })}</span>` : ''}
      </div>
      ${allocation && allocation.free != null ? `
      <div class="flex flex-col" style="text-align:left">
        <span class="text-[10px/1.5] text-fg-muted">آزاد</span>
        <span class="text-[13px/1.6] font-semibold tabular-nums">${moneyNum(allocation.free, a.currency)}</span>
      </div>` : ''}
    </div>
    <div class="flex items-center gap-1.5 mt-3">
      <button class="btn btn-glass btn-sm grow" data-edit-acc="${a.id}">${icon('pencil', 'icon-xs')} ویرایش</button>
      <button class="btn btn-glass btn-sm" data-toggle-acc="${a.id}" aria-label="${a.isActive ? 'غیرفعال‌سازی' : 'فعال‌سازی'}">
        ${icon(a.isActive ? 'eye-off' : 'eye', 'icon-xs')}
      </button>
      <button class="btn btn-danger-soft btn-sm" data-del-acc="${a.id}" aria-label="حذف">${icon('trash-2', 'icon-xs')}</button>
    </div>
  </div>`;
}

/* ---------- شیت افزودن/ویرایش حساب ---------- */
function openAccountSheet(existing, onDone) {
  const base = state.profile?.baseCurrency || 'IRR';
  const html = `
  <div id="acc-sheet">
    ${textField({ id: 'ac-name', label: 'نام حساب', placeholder: 'مثلاً: بانک ملت — حساب اصلی', required: true, icon: 'landmark', value: existing?.name || '' })}
    <div class="mt-2">
      ${selectField({
        id: 'ac-currency', label: 'ارز حساب', required: true,
        options: existing?.currency === 'USD'\n          ? [{ value: 'IRR', label: 'تومان' }, { value: 'USD', label: 'دلار (سابق)' }]\n          : [{ value: 'IRR', label: 'تومان' }],
        value: existing?.currency || base
      })}
    </div>
    ${moneyField({
      id: 'ac-balance', label: existing ? 'موجودی (جایگزینی مقدار — نه درآمد/هزینه)' : 'موجودی اولیه',
      currency: existing?.currency || base,
      value: existing?.currentBalanceMinor != null ? formatInputNumber(existing.currency === 'USD' ? existing.currentBalanceMinor / 100 : existing.currentBalanceMinor) : '',
      hint: 'خالی بگذارید = نامشخص (در جمع‌ها لحاظ نمی‌شود، نه صفر)'
    })}
    <div class="mt-2">${textField({ id: 'ac-note', label: 'یادداشت (اختیاری)', placeholder: 'مثلاً: حساب حقوق', value: existing?.note || '' })}</div>
    <button class="btn btn-primary btn-block mt-4" id="ac-save">${icon('check', 'icon-sm')} ${existing ? 'ذخیره تغییرات' : 'افزودن حساب'}</button>
  </div>`;

  openBottomSheet({ title: existing ? 'ویرایش حساب' : 'حساب جدید', html, onOpen: (wrap) => {
    const sheet = wrap.querySelector('#acc-sheet');
    const curSelect = sheet.querySelector('#ac-currency');
    curSelect.addEventListener('change', () => {
      sheet.querySelector('.money-unit').textContent = curSelect.value === 'USD' ? 'دلار' : 'تومان';
    });
    sheet.querySelector('#ac-save').addEventListener('click', async () => {
      clearFieldErrors(sheet);
      const name = sheet.querySelector('#ac-name').value.trim();
      if (!name) return showFieldError(sheet, 'ac-name', 'نام حساب را وارد کنید.');
      const currency = curSelect.value;
      const rawBalance = sheet.querySelector('#ac-balance').value.trim();
      const balanceMinor = rawBalance === '' ? null : (currency === 'USD' ? Math.round((parseAmountInput(rawBalance) || 0) * 100) : Math.round(parseAmountInput(rawBalance) || 0));
      if (rawBalance !== '' && (parseAmountInput(rawBalance) == null || parseAmountInput(rawBalance) < 0)) {
        return showFieldError(sheet, 'ac-balance', 'موجودی نامعتبر است.');
      }
      const res = existing
        ? await runAction(() => updateAccount(existing.id, {
            name, note: sheet.querySelector('#ac-note').value.trim() || null,
            currentBalanceMinor: balanceMinor
          }), { successMessage: 'حساب به‌روزرسانی شد' })
        : await runAction(() => createAccount({
            name, currency, openingBalanceMinor: balanceMinor,
            note: sheet.querySelector('#ac-note').value.trim() || null
          }), { successMessage: 'حساب ثبت شد' });
      if (res.ok) { closeBottomSheet(); onDone(); }
    });
  } });
}

  HM.Pages = HM.Pages || {};
  HM.Pages.Accounts = HM.Pages.Accounts || {};
  HM.Pages.Accounts = { mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Pages.Accounts;
})(typeof window !== 'undefined' ? window : globalThis);
