/* eslint-disable */
// pages/liabilities.js — classic script (بدون ES Module)؛ namespace: HM.Pages.Liabilities
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../components/icons.js');
    require('../components/shell.js');
    require('../components/ui.js');
    require('../app/app-state.js');
    require('../services/liability-service.js');
    require('../services/account-service.js');
    require('../utils/formatters.js');
  }
  const { icon } = HM.Components.Icons;
  const { pageHeader, wirePageHeader } = HM.Components.Shell;
  const { escapeHtml, toast, openBottomSheet, closeBottomSheet, confirmDialog, moneyField, selectField, textField, showFieldError, clearFieldErrors, runAction, emptyState, skeletonList, badge, moneyNum, formatInputNumber } = HM.Components.UI;
  const { state } = HM.AppState;
  const { listLiabilities, createLiability, payLiability, setOutstanding, settleLiability, forgiveLiability, archiveLiability, restoreLiability, deleteLiability } = HM.Services.Liability;
  const { listAccounts } = HM.Services.Account;
  const { parseAmountInput } = HM.Utils.Formatters;
  const { formatMoney } = HM.Utils.Formatters;

// بدهی‌ها (فاز ۷) — ثبت، پرداخت با/بدون حساب، تسویه خودکار، بخشودگی، بایگانی








const STATUS = {
  active: { label: 'فعال', kind: 'warning', icon: 'clock' },
  settled: { label: 'تسویه‌شده', kind: 'success', icon: 'check-circle' },
  archived: { label: 'بایگانی', kind: 'neutral', icon: 'archive' },
  forgiven: { label: 'بخشوده', kind: 'info', icon: 'heart-pulse' }
};

async function mount(root) {
  root.innerHTML = `<div class="page">${skeletonList(4)}</div>`;

  async function refresh() {
    const [liabilities, accounts] = await Promise.all([listLiabilities({}), listAccounts({ activeOnly: true })]);
    const base = state.profile?.baseCurrency || 'IRR';
    const active = liabilities.filter((l) => l.status === 'active');
    const outstandingSum = active.reduce((s, l) => s + (l.currency === base ? l.outstandingAmountMinor : 0), 0);

    root.innerHTML = `
    ${pageHeader({
      title: 'بدهی‌ها',
      subtitle: liabilities.length ? `${active.length} فعال · ${formatMoney(outstandingSum, base, { digitStyle: state.settings.digitStyle, compact: true }).text}` : 'ثبت بدهی',
      backRoute: 'dashboard',
      actionsHtml: `<button class="btn-icon btn-icon-sm" id="li-add" aria-label="افزودن بدهی">${icon('plus', 'icon-lg')}</button>`
    })}
    <div class="page">
      <div class="note mb-3">${icon('info', 'icon-sm')}<span>دریافت وام «درآمد» نیست و پرداخت بدهی «هزینه مصرفی» نیست — ارزش خالص و گزارش‌ها دقیق می‌مانند. بدهی بایگانی‌شده با مانده مثبت همچنان در ارزش خالص لحاظ می‌شود.</span></div>

      ${liabilities.length === 0 ? emptyState({
        icon: 'credit-card', title: 'بدهی ثبت نشده',
        message: 'وام‌ها، اقساط و قرض‌های پرداخت‌نشده را ثبت کنید تا در ارزش خالص لحاظ شوند.',
        actionHtml: `<button class="btn btn-primary btn-sm" id="li-add-2" style="margin-top:8px">${icon('plus', 'icon-xs')} ثبت بدهی</button>`
      }) : `
      <div class="flex flex-col gap-10">
        ${liabilities.filter((l) => ['active', 'archived'].includes(l.status)).map((l) => liabilityCard(l, base)).join('')}
      </div>
      ${liabilities.some((l) => ['settled', 'forgiven'].includes(l.status)) ? `
      <div class="section-head mt-5">
        <p class="section-title">سوابق تسویه/بخشودگی</p>
      </div>
      <div class="flex flex-col gap-10 opacity-70">
        ${liabilities.filter((l) => ['settled', 'forgiven'].includes(l.status)).map((l) => liabilityCard(l, base)).join('')}
      </div>` : ''}
      <button class="btn btn-primary btn-block mt-4" id="li-add-3">${icon('plus', 'icon-xs')} ثبت بدهی جدید</button>`}
    </div>`;

    wirePageHeader(root);
    root.querySelectorAll('[data-li-add]').forEach((b) => b.addEventListener('click', () => openLiabilitySheet(null, accounts, refresh)));
    root.querySelectorAll('[data-open-liability]').forEach((card) => card.addEventListener('click', () => {
      const l = liabilities.find((x) => x.id === card.dataset.openLiability);
      if (l) openLiabilityActions(l, accounts, refresh);
    }));
  }

  refresh();
}

function liabilityCard(l, base) {
  const st = STATUS[l.status] || STATUS.active;
  const pct = l.originalAmountMinor > 0 ? l.paidAmountMinor / l.originalAmountMinor : 0;
  return `
  <div class="card card-glass card-pad-lg" data-open-liability="${l.id}" style="cursor:pointer">
    <div class="flex items-center gap-2.5 justify-between mb-2">
      <div class="flex items-center gap-10">
        <div class="stat-icon ${l.status === 'settled' ? 'success' : l.status === 'forgiven' ? 'info' : 'danger'}">${icon('credit-card', 'icon-sm')}</div>
        <div class="flex flex-col">
          <span class="text-[14px/1.7] font-bold">${escapeHtml(l.title)}</span>
          <span class="text-[10px/1.5] text-fg-muted">${escapeHtml(moneyNum(l.originalAmountMinor, l.currency))} اصلی</span>
        </div>
      </div>
      ${badge(st.label, st.kind, st.icon)}
    </div>
    ${l.status === 'active' || l.status === 'archived' ? `
    <div class="flex items-center gap-2.5 justify-between mb-1.5">
      <span class="text-[10px/1.5] text-fg-muted">مانده</span>
      <span class="text-[15px/1.6] font-bold tabular-nums text-danger">${escapeHtml(moneyNum(l.outstandingAmountMinor, l.currency))}</span>
    </div>
    <div class="progress thin">
      <div class="progress-fill success" style="width:${pct * 100}%"></div>
    </div>
    <div class="flex items-center gap-2.5 justify-between mt-1">
      <span class="text-[9px/1.5] text-fg-subtle">پرداخت‌شده ${escapeHtml(moneyNum(l.paidAmountMinor, l.currency))}</span>
      <span class="text-[9px/1.5] text-fg-subtle">${Math.round(pct * 100)}٪</span>
    </div>` : `
    <div class="flex items-center gap-2.5 justify-between">
      <span class="text-[10px/1.5] text-fg-muted">${l.status === 'settled' ? 'کامل تسویه شد' : 'تعهد بخشیده شد (از ارزش خالص حذف)'}</span>
      <span class="text-[10px/1.5] text-fg-subtle">${escapeHtml(moneyNum(l.paidAmountMinor, l.currency))} پرداخت‌شده</span>
    </div>`}
    ${l.status === 'archived' && l.outstandingAmountMinor > 0 ? `<div class="note warning mt-2">${icon('alert-triangle', 'icon-xs')}<span>بایگانی‌شده اما مانده مثبت دارد — همچنان در ارزش خالص لحاظ می‌شود.</span></div>` : ''}
  </div>`;
}

/* ---------- شیت ثبت بدهی ---------- */
function openLiabilitySheet(existing, accounts, onDone) {
  const base = state.profile?.baseCurrency || 'IRR';
  const html = `
  <div id="li-sheet">
    ${textField({ id: 'li-title', label: 'عنوان بدهی', placeholder: 'مثلاً: وام مسکن بانک ملی', required: true, icon: 'credit-card', value: existing?.title || '' })}
    ${moneyField({ id: 'li-amount', label: 'مبلغ کل بدهی', currency: base, required: true, value: existing ? formatInputNumber(existing.originalAmountMinor) : '' })}
    ${moneyField({ id: 'li-paid', label: 'پرداخت‌شده تاکنون (اختیاری)', currency: base, value: existing ? formatInputNumber(existing.paidAmountMinor) : '', allowZero: true })}
    <div class="mt-2">
      ${selectField({
        id: 'li-received-account', label: 'دریافت به حساب (اختیاری)',
        options: accounts.map((a) => ({ value: a.id, label: `${a.name} · ${a.currency === 'IRR' ? 'تومان' : 'دلار'}` })),
        empty: 'بدون حساب — فقط ثبت تعهد',
        hint: 'اگر مبلغ وام به حساب شما واریز شده، موجودی آن حساب افزایش می‌یابد (درآمد محسوب نمی‌شود)'
      })}
    </div>
    <div class="mt-2">${textField({ id: 'li-note', label: 'یادداشت (اختیاری)', value: existing?.note || '' })}</div>
    <button class="btn btn-primary btn-block mt-4" id="li-save">${icon('check', 'icon-sm')} ${existing ? 'ذخیره' : 'ثبت بدهی'}</button>
  </div>`;

  openBottomSheet({ title: existing ? 'ویرایش بدهی' : 'بدهی جدید', html, onOpen: (wrap) => {
    const sheet = wrap.querySelector('#li-sheet');
    sheet.querySelector('#li-save').addEventListener('click', async () => {
      clearFieldErrors(sheet);
      const title = sheet.querySelector('#li-title').value.trim();
      if (!title) return showFieldError(sheet, 'li-title', 'عنوان را وارد کنید.');
      const rawAmount = parseAmountInput(sheet.querySelector('#li-amount').value);
      if (rawAmount == null || rawAmount <= 0) return showFieldError(sheet, 'li-amount', 'مبلغ بدهی را وارد کنید.');
      const rawPaid = parseAmountInput(sheet.querySelector('#li-paid').value) || 0;
      if (rawPaid < 0 || rawPaid > rawAmount) return showFieldError(sheet, 'li-paid', 'پرداخت‌شده بین ۰ تا کل بدهی باشد.');
      const originalMinor = base === 'USD' ? Math.round(rawAmount * 100) : Math.round(rawAmount);
      const paidMinor = base === 'USD' ? Math.round(rawPaid * 100) : Math.round(rawPaid);
      const receivedAccountId = sheet.querySelector('#li-received-account').value || null;
      const res = await runAction(() => createLiability({
        title, originalAmountMinor: originalMinor, currency: base,
        receivedAccountId, note: sheet.querySelector('#li-note').value.trim() || null
      }), { successMessage: 'بدهی ثبت شد' });
      if (res.ok) {
        if (paidMinor > 0) {
          await runAction(() => setOutstanding(res.result.id, originalMinor - paidMinor));
        }
        closeBottomSheet(); onDone();
      }
    });
  } });
}

/* ---------- اقدامات بدهی: پرداخت/ویرایش مانده/تسویه/بخشودگی/بایگانی ---------- */
function openLiabilityActions(li, accounts, onDone) {
  const base = li.currency;
  const html = `
  <div id="li-actions">
    <div class="flex items-center gap-2.5 justify-between mb-3">
      <div class="flex flex-col">
        <span class="text-[15px/1.6] font-bold">${escapeHtml(li.title)}</span>
        <span class="text-[11px/1.6] text-fg-muted">مانده: ${escapeHtml(moneyNum(li.outstandingAmountMinor, li.currency))} از ${escapeHtml(moneyNum(li.originalAmountMinor, li.currency))}</span>
      </div>
      ${badge(STATUS[li.status]?.label || '—', STATUS[li.status]?.kind || 'neutral')}
    </div>

    ${li.status === 'active' ? `
    <p class="text-[11px/1.6] text-fg-muted mb-2">پرداخت بدهی هزینه مصرفی نیست؛ با انتخاب حساب، موجودی آن کاهش می‌یابد.</p>
    ${moneyField({ id: 'pay-amount', label: 'مبلغ پرداخت', currency: base, required: true })}
    <div class="mt-2">
      ${selectField({
        id: 'pay-account', label: 'حساب پرداخت‌کننده (اختیاری)',
        options: accounts.map((a) => ({ value: a.id, label: `${a.name} · ${a.currency === 'IRR' ? 'تومان' : 'دلار'}` })),
        empty: 'بدون حساب — فقط کاهش مانده'
      })}
    </div>
    <button class="btn btn-primary btn-block mt-3" id="pay-save">${icon('hand-coins', 'icon-sm')} ثبت پرداخت</button>

    <div class="divider"></div>
    ${moneyField({ id: 'edit-outstanding', label: 'ویرایش مستقیم مانده', currency: base, value: formatInputNumber(li.outstandingAmountMinor) })}
    <button class="btn btn-glass btn-block btn-sm mt-2" id="outstanding-save">${icon('pencil', 'icon-xs')} ذخیره مانده</button>

    <div class="divider"></div>
    <div class="flex items-center gap-1.5 flex-wrap">
      <button class="btn btn-success-soft btn-sm" data-op="settle">${icon('check-circle', 'icon-xs')} تسویه کامل</button>
      <button class="btn btn-info-soft btn-sm" data-op="forgive">${icon('heart-pulse', 'icon-xs')} بخشودگی</button>
      <button class="btn btn-glass btn-sm" data-op="archive">${icon('archive', 'icon-xs')} بایگانی</button>
      <button class="btn btn-danger-soft btn-sm" data-op="delete">${icon('trash-2', 'icon-xs')} حذف</button>
    </div>` : ''}

    ${li.status === 'archived' ? `
    <div class="flex items-center gap-1.5 flex-wrap">
      <button class="btn btn-glass btn-sm" data-op="restore">${icon('archive-restore', 'icon-xs')} فعال‌سازی مجدد</button>
      <button class="btn btn-danger-soft btn-sm" data-op="delete">${icon('trash-2', 'icon-xs')} حذف</button>
    </div>` : ''}
  </div>`;

  openBottomSheet({ title: 'اقدام روی بدهی', html, onOpen: (wrap) => {
    const sheet = wrap.querySelector('#li-actions');

    sheet.querySelector('#pay-save')?.addEventListener('click', async () => {
      clearFieldErrors(sheet);
      const raw = parseAmountInput(sheet.querySelector('#pay-amount').value);
      if (raw == null || raw <= 0) return showFieldError(sheet, 'pay-amount', 'مبلغ پرداخت را وارد کنید.');
      if (raw > li.outstandingAmountMinor) return showFieldError(sheet, 'pay-amount', `بیشتر از مانده (${moneyNum(li.outstandingAmountMinor, li.currency)}) است.`);
      const amountMinor = li.currency === 'USD' ? Math.round(raw * 100) : Math.round(raw);
      const accountId = sheet.querySelector('#pay-account').value || null;
      const res = await runAction(() => payLiability(li.id, { amountMinor, accountId }), { successMessage: 'پرداخت ثبت شد' });
      if (res.ok) {
        if (res.result.settled) toast('بدهی به‌طور خودکار به سوابق تسویه‌شده منتقل شد', 'success');
        closeBottomSheet(); onDone();
      }
    });

    sheet.querySelector('#outstanding-save')?.addEventListener('click', async () => {
      const raw = parseAmountInput(sheet.querySelector('#edit-outstanding').value);
      if (raw == null || raw < 0) return showFieldError(sheet, 'edit-outstanding', 'مانده نامعتبر است.');
      if (raw > li.originalAmountMinor) return showFieldError(sheet, 'edit-outstanding', 'مانده بیش از مبلغ اولیه است.');
      const minor = li.currency === 'USD' ? Math.round(raw * 100) : Math.round(raw);
      const res = await runAction(() => setOutstanding(li.id, minor), { successMessage: 'مانده ذخیره شد' });
      if (res.ok) { closeBottomSheet(); onDone(); }
    });

    sheet.querySelectorAll('[data-op]').forEach((btn) => btn.addEventListener('click', async () => {
      const op = btn.dataset.op;
      if (op === 'settle') {
        const ok = await confirmDialog({
          title: 'تسویه کامل',
          message: 'مانده صفر و بدهی به سوابق تسویه‌شده منتقل شود؟ (بدون اثر روی حساب)',
          confirmText: 'تسویه'
        });
        if (!ok) return;
        const res = await runAction(() => settleLiability(li.id), { successMessage: 'تسویه شد' });
        if (res.ok) { closeBottomSheet(); onDone(); }
      }
      if (op === 'forgive') {
        const ok = await confirmDialog({
          title: 'بخشودگی بدهی',
          message: 'بخشودگی یعنی حذف تعهد بدون پرداخت. این بدهی از ارزش خالص حذف می‌شود — با تسویه (پرداخت کامل) تفاوت دارد.',
          confirmText: 'ثبت بخشودگی', danger: true
        });
        if (!ok) return;
        const res = await runAction(() => forgiveLiability(li.id), { successMessage: 'بخشودگی ثبت شد' });
        if (res.ok) { closeBottomSheet(); onDone(); }
      }
      if (op === 'archive') {
        const ok = await confirmDialog({
          title: 'بایگانی بدهی',
          message: li.outstandingAmountMinor > 0
            ? `هشدار: این بدهی مانده مثبت دارد و پس از بایگانی همچنان در ارزش خالص لحاظ می‌شود. بایگانی شود؟`
            : 'این بدهی بایگانی شود؟',
          confirmText: 'بایگانی',
          danger: li.outstandingAmountMinor > 0
        });
        if (!ok) return;
        const res = await runAction(() => archiveLiability(li.id), { successMessage: 'بایگانی شد' });
        if (res.ok) { closeBottomSheet(); onDone(); }
      }
      if (op === 'restore') {
        const res = await runAction(() => restoreLiability(li.id), { successMessage: 'فعال شد' });
        if (res.ok) { closeBottomSheet(); onDone(); }
      }
      if (op === 'delete') {
        const ok = await confirmDialog({
          title: 'حذف بدهی',
          message: 'اگر این بدهی اثر مالی (واریز وام به حساب) داشته باشد، حذف انجام نمی‌شود.',
          confirmText: 'حذف', danger: true, requireText: 'حذف'
        });
        if (!ok) return;
        const res = await runAction(() => deleteLiability(li.id), { successMessage: 'حذف شد' });
        if (res.ok) { closeBottomSheet(); onDone(); }
      }
    }));
  } });
}

  HM.Pages = HM.Pages || {};
  HM.Pages.Liabilities = HM.Pages.Liabilities || {};
  HM.Pages.Liabilities = { mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Pages.Liabilities;
})(typeof window !== 'undefined' ? window : globalThis);
