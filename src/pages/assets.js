/* eslint-disable */
// pages/assets.js — classic script (بدون ES Module)؛ namespace: HM.Pages.Assets
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../components/icons.js');
    require('../components/shell.js');
    require('../components/ui.js');
    require('../app/app-state.js');
    require('../services/asset-service.js');
    require('../services/account-service.js');
    require('../services/rate-service.js');
    require('../domain/calculations.js');
    require('../domain/currency.js');
    require('../utils/formatters.js');
  }
  const { icon } = HM.Components.Icons;
  const { pageHeader, wirePageHeader } = HM.Components.Shell;
  const { escapeHtml, toast, openBottomSheet, closeBottomSheet, confirmDialog, infoDialog, moneyField, selectField, textField, showFieldError, clearFieldErrors, runAction, emptyState, skeletonList, badge, moneyNum, moneyText, formatInputNumber } = HM.Components.UI;
  const { state } = HM.AppState;
  const { listAssets, createAsset, updateAsset, sellAsset, transferAsset, loseAsset, archiveAsset, restoreAsset, deleteAsset, assetAllocationState, ASSET_TYPES, ASSET_DISCOVERY_GUIDE } = HM.Services.Asset;
  const { listAccounts } = HM.Services.Account;
  const { getCurrentRate } = HM.Services.Rate;
  const { netWorthBreakdown } = HM.Domain.Calcs;
  const { toBaseMinor } = HM.Domain.Currency;
  const { parseAmountInput } = HM.Utils.Formatters;

// دارایی‌ها (فاز ۷) — ثبت نقدی/غیرنقدی، ارزش‌گذاری، فروش/واگذاری/از دست رفتن/بایگانی + راهنمای کشف










const TYPE_LABELS = Object.fromEntries(ASSET_TYPES.map((t) => [t.value, t]));

async function mount(root) {
  root.innerHTML = `<div class="page">${skeletonList(4)}</div>`;

  async function refresh() {
    const [assets, accounts, rate] = await Promise.all([
      listAssets({}),
      listAccounts({ activeOnly: true }),
      getCurrentRate()
    ]);
    const base = state.profile?.baseCurrency || 'IRR';
    const active = assets.filter((a) => a.isActive);
    const archived = assets.filter((a) => !a.isActive);
    const nw = netWorthBreakdown({ accounts, assets, liabilities: [], baseCurrency: base, usdRateToman: rate?.rate ?? null });
    const rows = await Promise.all(assets.map(async (a) => ({
      asset: a,
      allocation: await assetAllocationState(a)
    })));

    root.innerHTML = `
    ${pageHeader({
      title: 'دارایی‌ها',
      subtitle: `${active.length} فعال · ${moneyNum(nw.assetsMinor, base, { compact: true })} ${base === 'IRR' ? 'تومان' : 'دلار'}`,
      backRoute: 'dashboard',
      actionsHtml: `<button class="btn-icon btn-icon-sm" id="as-add" aria-label="افزودن دارایی">${icon('plus', 'icon-lg')}</button>`
    })}
    <div class="page">
      <div class="flex items-center gap-1.5 mb-3">
        <button class="btn btn-glass btn-sm grow" id="as-guide">${icon('book-open', 'icon-xs')} راهنمای کشف دارایی</button>
        <button class="btn btn-primary btn-sm grow" id="as-add-2">${icon('plus', 'icon-xs')} دارایی جدید</button>
      </div>

      ${nw.unvalued.length > 0 ? `
      <button class="note warning mb-3" style="width:100%;text-align:right" id="as-unvalued-info">
        ${icon('eye-off', 'icon-sm')}
        <span class="grow">${escapeHtml(String(nw.unvalued.length))} مورد بدون ارزش/نرخ — از ارزش خالص کنار گذاشته شده</span>
      </button>` : ''}

      ${assets.length === 0 ? emptyState({
        icon: 'coins', title: 'دارایی‌ای ثبت نشده',
        message: 'طلای نگهداری‌شده، خودرو، ملک، سرمایه‌گذاری و وجه نقد فیزیکی — همه در ارزش خالص شما لحاظ می‌شوند.',
        actionHtml: `<button class="btn btn-primary btn-sm" id="as-add-3" style="margin-top:8px">${icon('plus', 'icon-xs')} ثبت اولین دارایی</button>`
      }) : `
      <div class="flex flex-col gap-10">
        ${rows.filter((r) => r.asset.isActive).map((r) => assetCard(r.asset, r.allocation, base, rate?.rate ?? null, false)).join('')}
      </div>

      ${archived.length > 0 ? `
      <div class="section-head mt-5">
        <p class="section-title">سوابق بایگانی‌شده (${archived.length})</p>
      </div>
      <div class="flex flex-col gap-10">
        ${rows.filter((r) => !r.asset.isActive).map((r) => assetCard(r.asset, r.allocation, base, rate?.rate ?? null, true)).join('')}
      </div>` : ''}`}
    </div>`;

    wirePageHeader(root);
    root.querySelectorAll('[data-open-asset]').forEach((card) => card.addEventListener('click', () => {
      const a = assets.find((x) => x.id === card.dataset.openAsset);
      if (a) openAssetSheet(a, accounts, refresh);
    }));
    root.querySelectorAll('[data-as-add]').forEach((b) => b.addEventListener('click', () => openAssetSheet(null, accounts, refresh)));
    root.querySelector('#as-guide')?.addEventListener('click', openGuide);
    root.querySelector('#as-unvalued-info')?.addEventListener('click', () => {
      infoDialog({
        title: 'دارایی‌های ارزش‌گذاری‌نشده',
        bodyHtml: `<div class="flex flex-col gap-2">${nw.unvalued.map((u) => `
          <div class="flex items-center gap-2"><span class="text-[12px/1.6]">${escapeHtml(u.name || '—')}</span>
          <span class="badge badge-warning">${escapeHtml(u.currency || 'بدون ارزش')}</span></div>`).join('')}
          <p class="text-[11px/1.6] text-fg-muted mt-2">دارایی دلاری بدون ثبت نرخ دلار (تنظیمات ← نرخ) یا بدون مقدار، از مجموع پایه خارج می‌شود و «صفر» فرض نمی‌شود.</p></div>`
      });
    });
  }

  refresh();
}

function openGuide() {
  infoDialog({
    title: 'راهنمای جامع کشف دارایی',
    bodyHtml: `<div class="flex flex-col gap-3">${ASSET_DISCOVERY_GUIDE.map((g) => `
      <div class="flex items-center gap-10" style="text-align:right">
        <div class="stat-icon brand" style="flex-shrink:0">${icon(g.icon, 'icon-sm')}</div>
        <div><p class="text-[13px/1.6] font-semibold" style="margin:0">${escapeHtml(g.title)}</p>
        <p class="text-[11px/1.6] text-fg-muted" style="margin:2px 0 0">${escapeHtml(g.text)}</p></div>
      </div>`).join('')}
      <p class="text-[11px/1.6] text-fg-muted mt-2">نکته: موجودی حساب‌های بانکی را در بخش «حساب‌ها» ثبت کنید تا دوباره‌شماری نشود.</p></div>`
  });
}

function assetCard(a, allocation, base, rate, archived) {
  const type = TYPE_LABELS[a.assetType] || { label: a.assetType, icon: 'tag', liquidity: 'low' };
  const valueBase = a.currentValueMinor == null ? null : toBaseMinor(a.currentValueMinor, a.currency, base, rate);
  const reasonLabel = { sold: 'فروش‌رفته', transferred: 'واگذار‌شده', lost: 'ازدست‌رفته', other: 'بایگانی' }[a.archivedReason] || 'بایگانی';
  return `
  <div class="card card-glass card-pad-lg ${archived ? 'opacity-60' : ''}" data-open-asset="${a.id}" style="cursor:pointer">
    <div class="flex items-center gap-2.5 justify-between mb-2">
      <div class="flex items-center gap-10">
        <div class="stat-icon ${type.liquidity === 'high' ? 'success' : type.liquidity === 'medium' ? 'warning' : 'info'}">${icon(type.icon, 'icon-sm')}</div>
        <div class="flex flex-col">
          <span class="text-[14px/1.7] font-bold">${escapeHtml(a.name)}</span>
          <span class="text-[10px/1.5] text-fg-muted">${escapeHtml(type.label)} · نقدشوندگی ${liquidityLabel(a.liquidity)}</span>
        </div>
      </div>
      ${archived ? badge(reasonLabel, 'neutral') : (allocation && allocation.allocated > 0 ? badge(`تخصیص ${moneyNum(allocation.allocated, a.currency, { compact: true })}`, 'info') : '')}
    </div>
    <div class="flex items-center gap-2.5 justify-between">
      <div class="flex flex-col">
        <span class="text-[10px/1.5] text-fg-muted">ارزش فعلی</span>
        <span class="text-[18px/1.5] font-bold tabular-nums">${a.currentValueMinor == null ? 'ثبت نشده' : moneyNum(a.currentValueMinor, a.currency)}</span>
        ${valueBase != null && a.currency !== base ? `<span class="text-[10px/1.5] text-fg-subtle">≈ ${moneyText(valueBase, base, { compact: true })} · نرخ زمان نمایش</span>` : ''}
        ${a.purchasePriceMinor != null ? `<span class="text-[10px/1.5] text-fg-subtle">خرید: ${moneyNum(a.purchasePriceMinor, a.currency, { compact: true })}</span>` : ''}
      </div>
      ${archived ? `<button class="btn btn-glass btn-sm" data-restore="${a.id}">${icon('archive-restore', 'icon-xs')} بازگردانی</button>` : `<span class="text-[10px/1.5] text-fg-subtle">برای اقدام لمس کنید</span>`}
    </div>
  </div>`;
}

function liquidityLabel(l) {
  return l === 'high' ? 'بالا' : l === 'medium' ? 'متوسط' : 'پایین';
}

/* ---------- شیت دارایی: ثبت/ویرایش/عملیات ---------- */
function openAssetSheet(existing, accounts, onDone) {
  const base = state.profile?.baseCurrency || 'IRR';
  const isEdit = !!existing;
  const html = `
  <div id="asset-sheet">
    ${isEdit ? `
    <div class="flex items-center gap-2.5 justify-between mb-3">
      ${badge(TYPE_LABELS[existing.assetType]?.label || '—', 'brand', TYPE_LABELS[existing.assetType]?.icon)}
      ${badge(liquidityLabel(existing.liquidity), existing.liquidity === 'high' ? 'success' : 'warning')}
    </div>` : ''}

    ${isEdit ? '' : `
    ${textField({ id: 'as-name', label: 'نام دارایی', placeholder: 'مثلاً: سکه بهار آزادی', required: true, icon: 'gem' })}
    <div class="mt-2">
      ${selectField({
        id: 'as-type', label: 'نوع دارایی', required: true,
        options: ASSET_TYPES.map((t) => ({ value: t.value, label: t.label })),
        empty: 'انتخاب کنید'
      })}
    </div>
    <div class="mt-2">
      ${selectField({
        id: 'as-currency', label: 'ارز', required: true,
        options: [{ value: 'IRR', label: 'تومان' }, { value: 'USD', label: 'دلار (نیازمند نرخ)' }],
        value: base
      })}
    </div>
    <div class="field mt-2">
      <label class="field-label">روش ارزش‌گذاری</label>
      <div class="seg" id="as-valuation">
        <button type="button" class="seg-btn active" data-val="total">ارزش کل</button>
        <button type="button" class="seg-btn" data-val="quantity_unit">مقدار × قیمت واحد</button>
      </div>
    </div>
    <div id="as-total-wrap">
      ${moneyField({ id: 'as-value', label: 'ارزش فعلی کل', currency: base, required: true })}
    </div>
    <div id="as-quantity-wrap" class="hidden grid grid-cols-2 gap-3" style="gap:8px">
      <div class="field">
        <label class="field-label" for="as-quantity">مقدار</label>
        <input id="as-quantity" class="input tabular-nums" inputmode="decimal" placeholder="مثلاً ۲.۵" autocomplete="off">
        <p class="field-error hidden" id="as-quantity-error" role="alert"></p>
      </div>
      ${moneyField({ id: 'as-unit', label: 'قیمت واحد', currency: base })}
    </div>`}

    ${isEdit ? moneyField({
      id: 'as-edit-value', label: 'ارزش فعلی (به‌روزرسانی)',
      currency: existing.currency,
      value: existing.currentValueMinor != null ? formatInputNumber(existing.currency === 'USD' ? existing.currentValueMinor / 100 : existing.currentValueMinor) : ''
    }) : ''}

    ${isEdit ? `
    <div class="field mt-2">
      <label class="field-label">نقدشوندگی</label>
      <div class="seg" id="as-liquidity">
        ${[['high', 'بالا (ضربه‌گیر)'], ['medium', 'متوسط'], ['low', 'پایین']].map(([v, l]) =>
          `<button type="button" class="seg-btn ${existing.liquidity === v ? 'active' : ''}" data-liquidity="${v}">${l}</button>`).join('')}
      </div>
      <p class="field-hint">ملک/خودرو معمولاً پایین — منبع ضربه‌گیر نیستند</p>
    </div>` : `
    <div class="field mt-2" id="as-pay-wrap">
      <label class="flex items-center gap-2" style="cursor:pointer">
        <input type="checkbox" id="as-pay-check" style="width:18px;height:18px;accent-color:var(--brand)">
        <span class="text-[13px/1.6]">خرید همراه پرداخت از حساب</span>
      </label>
      <div id="as-pay-fields" class="hidden mt-2">
        ${selectField({
          id: 'as-pay-account', label: 'حساب پرداخت',
          options: accounts.map((a) => ({ value: a.id, label: `${a.name} · ${a.currency === 'IRR' ? 'تومان' : 'دلار'}` })),
          empty: 'انتخاب حساب'
        })}
        ${moneyField({ id: 'as-pay-amount', label: 'مبلغ پرداختی', currency: base })}
        <p class="field-hint mt-1">پرداخت «هزینه مصرفی» نیست؛ فقط موجودی حساب کاهش می‌یابد و دارایی ثبت می‌شود.</p>
      </div>
    </div>
    ${moneyField({ id: 'as-purchase', label: 'قیمت خرید (اختیاری)', currency: base })}
    <div class="field mt-2">
      <label class="field-label" for="as-purchase-date">تاریخ خرید (اختیاری)</label>
      <input id="as-purchase-date" class="input tabular-nums" placeholder="۱۴۰۵/۰۹/۰۷" inputmode="numeric" autocomplete="off">
    </div>`}

    <div class="mt-2">${textField({ id: 'as-note', label: 'یادداشت (اختیاری)', value: existing?.note || '' })}</div>

    <button class="btn btn-primary btn-block mt-4" id="as-save">${icon('check', 'icon-sm')} ${isEdit ? 'ذخیره تغییرات' : 'ثبت دارایی'}</button>

    ${isEdit ? `
    <div class="divider"></div>
    <p class="text-[11px/1.6] text-fg-muted mb-2">عملیات (رفتار مجزا — PRD §9.8):</p>
    <div class="flex items-center gap-1.5 flex-wrap">
      <button class="btn btn-success-soft btn-sm" data-op="sell">${icon('hand-coins', 'icon-xs')} فروش</button>
      <button class="btn btn-info-soft btn-sm" data-op="transfer">${icon('share-2', 'icon-xs')} واگذاری</button>
      <button class="btn btn-danger-soft btn-sm" data-op="lose">${icon('x-circle', 'icon-xs')} از دست رفتن</button>
      <button class="btn btn-glass btn-sm" data-op="archive">${icon('archive', 'icon-xs')} بایگانی</button>
    </div>
    ${existing.archivedAt == null ? '' : `<button class="btn btn-glass btn-block btn-sm mt-2" data-op="restore">${icon('archive-restore', 'icon-xs')} بازگردانی</button>`}
    <button class="btn btn-danger-soft btn-block btn-sm mt-2" data-op="delete">${icon('trash-2', 'icon-xs')} حذف کامل رکورد</button>
    ` : ''}
  </div>`;

  openBottomSheet({ title: isEdit ? `دارایی «${existing.name}»` : 'دارایی جدید', html, onOpen: (wrap) => init(wrap) });

  function init(wrap) {
    const sheet = wrap.querySelector('#asset-sheet');

    if (!isEdit) {
      let valuation = 'total';
      const segBtns = sheet.querySelectorAll('#as-valuation .seg-btn');
      segBtns.forEach((b) => b.addEventListener('click', () => {
        valuation = b.dataset.val;
        segBtns.forEach((x) => x.classList.toggle('active', x === b));
        sheet.querySelector('#as-total-wrap').classList.toggle('hidden', valuation !== 'total');
        sheet.querySelector('#as-quantity-wrap').classList.toggle('hidden', valuation !== 'quantity_unit');
      }));
      const payCheck = sheet.querySelector('#as-pay-check');
      payCheck.addEventListener('change', () => {
        sheet.querySelector('#as-pay-fields').classList.toggle('hidden', !payCheck.checked);
      });
      sheet.querySelector('#as-save').addEventListener('click', async () => {
        clearFieldErrors(sheet);
        const name = sheet.querySelector('#as-name').value.trim();
        if (!name) return showFieldError(sheet, 'as-name', 'نام دارایی را وارد کنید.');
        const assetType = sheet.querySelector('#as-type').value;
        if (!assetType) return showFieldError(sheet, 'as-type', 'نوع دارایی را انتخاب کنید.');
        const currency = sheet.querySelector('#as-currency').value;
        let currentValueMinor = null, quantity = null, unitPriceMinor = null;
        if (valuation === 'quantity_unit') {
          const q = parseAmountInput(sheet.querySelector('#as-quantity').value);
          const u = parseAmountInput(sheet.querySelector('#as-unit').value);
          if (q == null || q <= 0) return showFieldError(sheet, 'as-quantity', 'مقدار را وارد کنید.');
          if (u == null || u < 0) return showFieldError(sheet, 'as-unit', 'قیمت واحد را وارد کنید.');
          quantity = q;
          unitPriceMinor = currency === 'USD' ? Math.round(u * 100) : Math.round(u);
          currentValueMinor = Math.round(q * unitPriceMinor);
        } else {
          const v = parseAmountInput(sheet.querySelector('#as-value').value);
          if (v == null || v <= 0) return showFieldError(sheet, 'as-value', 'ارزش فعلی را وارد کنید.');
          currentValueMinor = currency === 'USD' ? Math.round(v * 100) : Math.round(v);
        }
        const payCheck = sheet.querySelector('#as-pay-check').checked;
        const payAccountId = payCheck ? sheet.querySelector('#as-pay-account').value : null;
        const payRaw = payCheck ? parseAmountInput(sheet.querySelector('#as-pay-amount').value) : null;
        const paidMinor = payCheck && payRaw > 0 ? (currency === 'USD' ? Math.round(payRaw * 100) : Math.round(payRaw)) : null;
        if (payCheck && (payRaw == null || payRaw <= 0)) return showFieldError(sheet, 'as-pay-amount', 'مبلغ پرداختی را وارد کنید.');
        const purchaseRaw = parseAmountInput(sheet.querySelector('#as-purchase').value);
        const purchasePriceMinor = purchaseRaw != null && purchaseRaw > 0 ? (currency === 'USD' ? Math.round(purchaseRaw * 100) : Math.round(purchaseRaw)) : null;
        const res = await runAction(() => createAsset({
          name, assetType, currency, valuationMode: valuation,
          currentValueMinor, quantity, unitPriceMinor,
          purchasePriceMinor, note: sheet.querySelector('#as-note').value.trim() || null,
          payAccountId, paidMinor
        }), { successMessage: 'دارایی ثبت شد' });
        if (res.ok) { closeBottomSheet(); onDone(); }
      });
    } else {
      // ویرایش ارزش + نقدشوندگی
      const liqSeg = sheet.querySelectorAll('#as-liquidity .seg-btn');
      let liquidity = existing.liquidity;
      liqSeg.forEach((b) => b.addEventListener('click', () => {
        liquidity = b.dataset.liquidity;
        liqSeg.forEach((x) => x.classList.toggle('active', x === b));
      }));
      sheet.querySelector('#as-save').addEventListener('click', async () => {
        const raw = sheet.querySelector('#as-edit-value').value.trim();
        const patch = { note: sheet.querySelector('#as-note').value.trim() || null, liquidity };
        if (raw !== '') {
          const v = parseAmountInput(raw);
          if (v == null || v < 0) return showFieldError(sheet, 'as-edit-value', 'ارزش نامعتبر است.');
          patch.currentValueMinor = existing.currency === 'USD' ? Math.round(v * 100) : Math.round(v);
        }
        const res = await runAction(() => updateAsset(existing.id, patch), { successMessage: 'دارایی به‌روزرسانی شد' });
        if (res.ok) { closeBottomSheet(); onDone(); }
      });

      sheet.querySelectorAll('[data-op]').forEach((btn) => btn.addEventListener('click', async () => {
        const op = btn.dataset.op;
        if (op === 'sell') return openSellSheet(existing, accounts, onDone);
        if (op === 'restore') {
          const res = await runAction(() => restoreAsset(existing.id), { successMessage: 'دارایی بازگردانی شد' });
          if (res.ok) { closeBottomSheet(); onDone(); }
          return;
        }
        if (op === 'transfer') {
          const ok = await confirmDialog({
            title: 'واگذاری دارایی',
            message: `«${escapeHtml(existing.name)}» واگذار شود؟ دارایی از فهرست فعال خارج می‌شود بدون جریان وجه (تغییر مالکیت).`,
            confirmText: 'واگذاری'
          });
          if (!ok) return;
          const res = await runAction(() => transferAsset(existing.id), { successMessage: 'دارایی واگذار شد' });
          if (res.ok) { closeBottomSheet(); onDone(); }
          return;
        }
        if (op === 'lose') {
          const ok = await confirmDialog({
            title: 'از دست رفتن دارایی',
            message: `«${escapeHtml(existing.name)}» از دست رفته است؟ دارایی بدون وجه دریافتی خارج می‌شود.`,
            confirmText: 'ثبت از دست رفتن', danger: true
          });
          if (!ok) return;
          const res = await runAction(() => loseAsset(existing.id), { successMessage: 'ثبت شد' });
          if (res.ok) { closeBottomSheet(); onDone(); }
          return;
        }
        if (op === 'archive') {
          const res = await runAction(() => archiveAsset(existing.id), { successMessage: 'دارایی بایگانی شد' });
          if (res.ok) { closeBottomSheet(); onDone(); }
          return;
        }
        if (op === 'delete') {
          const ok = await confirmDialog({
            title: 'حذف کامل رکورد دارایی',
            message: 'فقط برای رکورد اشتباهِ بدون اثر مالی. اگر دارایی پرداخت/دریافت داشته باشد حذف انجام نمی‌شود.',
            confirmText: 'حذف کامل', danger: true, requireText: 'حذف'
          });
          if (!ok) return;
          const res = await runAction(() => deleteAsset(existing.id), { successMessage: 'رکورد حذف شد' });
          if (res.ok) { closeBottomSheet(); onDone(); }
        }
      }));
    }
  }
}

/* ---------- فروش: وجه دریافتی + حساب مقصد (PRD §9.8) ---------- */
function openSellSheet(asset, accounts, onDone) {
  const base = state.profile?.baseCurrency || 'IRR';
  const html = `
  <div id="sell-sheet">
    <p class="text-[12px/1.6] text-fg-muted mb-3">فروش دارایی «درآمد» نیست؛ وجه دریافتی به حساب واریز می‌شود و دارایی از فهرست خارج می‌گردد.</p>
    ${moneyField({ id: 'sell-amount', label: 'وجه دریافتی', currency: asset.currency, required: true, hint: 'ارزش فعلی ثبت‌شده به‌عنوان پیشنهاد' })}
    ${selectField({
      id: 'sell-account', label: 'واریز به حساب (اختیاری)',
      options: accounts.map((a) => ({ value: a.id, label: `${a.name} · ${a.currency === 'IRR' ? 'تومان' : 'دلار'}` })),
      empty: 'بدون واریز به حساب',
      hint: 'با انتخاب حساب، موجودی آن افزایش می‌یابد'
    })}
    <button class="btn btn-primary btn-block mt-4" id="sell-save">${icon('check', 'icon-sm')} ثبت فروش</button>
  </div>`;
  openBottomSheet({ title: 'فروش دارایی', html, onOpen: (wrap) => {
    const sheet = wrap.querySelector('#sell-sheet');
    sheet.querySelector('#sell-amount').value = asset.currentValueMinor != null
      ? formatInputNumber(asset.currency === 'USD' ? asset.currentValueMinor / 100 : asset.currentValueMinor) : '';
    sheet.querySelector('#sell-save').addEventListener('click', async () => {
      clearFieldErrors(sheet);
      const raw = parseAmountInput(sheet.querySelector('#sell-amount').value);
      if (raw == null || raw <= 0) return showFieldError(sheet, 'sell-amount', 'وجه دریافتی را وارد کنید.');
      const receivedMinor = asset.currency === 'USD' ? Math.round(raw * 100) : Math.round(raw);
      const toAccountId = sheet.querySelector('#sell-account').value || null;
      const res = await runAction(() => sellAsset(asset.id, { receivedMinor, toAccountId }), { successMessage: 'فروش ثبت شد' });
      if (res.ok) { closeBottomSheet(); onDone(); }
    });
  } });
}

  HM.Pages = HM.Pages || {};
  HM.Pages.Assets = HM.Pages.Assets || {};
  HM.Pages.Assets = { mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Pages.Assets;
})(typeof window !== 'undefined' ? window : globalThis);
