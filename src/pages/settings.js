/* eslint-disable */
// pages/settings.js — classic script (بدون ES Module)؛ namespace: HM.Pages.Settings
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../components/icons.js');
    require('../components/shell.js');
    require('../components/ui.js');
    require('../app/app-state.js');
    require('../services/profile-service.js');
    require('../services/category-service.js');
    require('../services/rate-service.js');
    require('../services/backup-service.js');
    require('../utils/formatters.js');
    require('../app/router.js');
    require('../infrastructure/migrations.js');
  }
  const { icon } = HM.Components.Icons;
  const { pageHeader, wirePageHeader } = HM.Components.Shell;
  const { escapeHtml, toast, openBottomSheet, closeBottomSheet, confirmDialog, infoDialog, moneyField, selectField, textField, showFieldError, clearFieldErrors, runAction, badge, formatInputNumber, moneyNum } = HM.Components.UI;
  const { state, setProfile, updateSettings } = HM.AppState;
  const { getProfile, updateProfile, getSettingsMeta } = HM.Services.Profile;
  const { listCategories, createCategory, updateCategory, archiveCategory, restoreCategory, categoryInUse } = HM.Services.Category;
  const { getCurrentRate, setRate, rateHistory } = HM.Services.Rate;
  const { exportBackupJson, inspectBackupJson, restoreBackup, deleteAllData, downloadBackupFile, markBackupTaken } = HM.Services.Backup;
  const { formatMoney, formatDateTime } = HM.Utils.Formatters;
  const { navigate } = HM.App.Router;
  const { SCHEMA_VERSION } = HM.Infra.Migrations;

// تنظیمات و پشتیبان (فاز ۱۱) — ارز/تقویم/ارقام، دسته‌ها، نرخ، Backup، حذف امن











async function mount(root) {
  root.innerHTML = `<div class="page"><div class="flex flex-col gap-3" id="settings-root"></div></div>`;
  const holder = root.querySelector('#settings-root');

  async function refresh() {
    const [profile, rate, meta] = await Promise.all([getProfile(), getCurrentRate(), getSettingsMeta()]);
    const categories = await listCategories({});

    holder.innerHTML = `
    ${pageHeader({ title: 'تنظیمات', backRoute: 'dashboard' })}

    <div class="card card-glass card-pad-lg">
      <p class="section-title mb-2.5">پروفایل</p>
      ${textField({ id: 'st-name', label: 'نام نمایشی', value: profile?.displayName || '', required: true, icon: 'user' })}
      <div class="mt-2">
        ${selectField({
          id: 'st-currency', label: 'ارز پایه',
          options: [{ value: 'IRR', label: 'تومان' }, { value: 'USD', label: 'دلار' }],
          value: profile?.baseCurrency || 'IRR',
          hint: 'Snapshotهای تاریخی ثابت می‌مانند؛ نمایش معادل فعلی جداگانه است'
        })}
      </div>
      <div class="field mt-2">
        <label class="field-label">تقویم نمایشی</label>
        <div class="seg" id="st-calendar">
          <button type="button" class="seg-btn ${profile?.calendarType !== 'gregorian' ? 'active' : ''}" data-cal="jalali">شمسی</button>
          <button type="button" class="seg-btn ${profile?.calendarType === 'gregorian' ? 'active' : ''}" data-cal="gregorian">میلادی</button>
        </div>
        <p class="field-hint">ماه مالی همیشه شمسی است</p>
      </div>
      <div class="field mt-2">
        <label class="field-label">ارقام</label>
        <div class="seg" id="st-digits">
          <button type="button" class="seg-btn ${profile?.digitStyle !== 'en' ? 'active' : ''}" data-dig="fa">فارسی ۱۲۳</button>
          <button type="button" class="seg-btn ${profile?.digitStyle === 'en' ? 'active' : ''}" data-dig="en">لاتین 123</button>
        </div>
      </div>
      <button class="btn btn-primary btn-block mt-3" id="st-save">${icon('save', 'icon-sm')} ذخیره پروفایل</button>
    </div>

    <!-- نرخ ارز -->
    <div class="card card-glass card-pad-lg">
      <div class="flex items-center gap-2.5 justify-between mb-2.5">
        <p class="section-title">نرخ دلار/تومان</p>
        ${rate ? badge(`فعال: ${formatMoney(Math.round(rate.rate * 100) / 100, 'IRR', { digitStyle: state.settings.digitStyle }).num.replace(' تومان', '')} تومان`, 'brand') : badge('ثبت نشده', 'warning')}
      </div>
      ${moneyField({ id: 'st-rate', label: 'نرخ (۱ دلار = X تومان)', currency: 'IRR', value: rate ? formatInputNumber(Math.round(rate.rate)) : '', hint: 'اعمال فقط به ثبت‌های جدید؛ نرخ تراکنش‌های قدیمی بازنویسی نمی‌شود' })}
      <button class="btn btn-primary btn-block mt-2" id="st-rate-save">${icon('check', 'icon-sm')} ثبت نرخ</button>
    </div>

    <!-- دسته‌ها -->
    <div class="card card-glass card-pad-lg">
      <div class="flex items-center gap-2.5 justify-between mb-2.5">
        <p class="section-title">دسته‌ها</p>
        <button class="link-btn" id="cat-add">${icon('plus', 'icon-xs')} دسته جدید</button>
      </div>
      <div class="list">
        ${categories.filter((c) => c.isActive).map((c) => `
        <div class="list-row static">
          <div class="stat-icon ${c.type === 'income' ? 'success' : 'danger'}">${icon(c.icon || 'tag', 'icon-sm')}</div>
          <div class="flex flex-col grow" style="min-width:0">
            <span class="text-[12px/1.6] font-medium">${escapeHtml(c.name)}</span>
            <span class="text-[10px/1.5] text-fg-muted">${c.type === 'income' ? 'درآمد' : 'هزینه'}</span>
          </div>
          <button class="btn btn-ghost btn-sm" data-edit-cat="${c.id}">${icon('pencil', 'icon-xs')}</button>
        </div>`).join('')}
        ${categories.filter((c) => !c.isActive).length > 0 ? `
        <div class="list-row static">
          <span class="text-[10px/1.5] text-fg-subtle grow">آرشیو (${categories.filter((c) => !c.isActive).length}):</span>
          <span class="flex items-center gap-1.5 flex-wrap">
            ${categories.filter((c) => !c.isActive).slice(0, 6).map((c) => `
            <button class="tag-pill" data-restore-cat="${c.id}" style="background:rgba(255,255,255,.05);color:var(--fg-muted)">${escapeHtml(c.name)} ${icon('archive-restore', 'icon-xs')}</button>`).join('')}
          </span>
        </div>` : ''}
      </div>
    </div>

    <!-- Backup -->
    <div class="card card-glass card-pad-lg">
      <p class="section-title mb-2.5">پشتیبان‌گیری و بازیابی</p>
      <div class="note warning mb-3">${icon('alert-triangle', 'icon-sm')}<span>داده‌ها فقط در همین مرورگر ذخیره می‌شوند. پاک‌شدن داده مرورگر می‌تواند اطلاعات را برای همیشه از بین ببرد — به‌طور منظم Backup بگیرید.</span></div>
      <div class="flex flex-col gap-2">
        <div class="flex items-center gap-2.5 justify-between">
          <span class="text-[11px/1.6] text-fg-muted">آخرین Backup</span>
          <span class="text-[11px/1.6] font-semibold">${meta?.lastBackupAt ? escapeHtml(formatDateTime(meta.lastBackupAt)) : 'هیچ‌وقت'}</span>
        </div>
        <button class="btn btn-primary btn-block mt-2" id="bk-export">${icon('download', 'icon-sm')} خروجی Backup (JSON)</button>
        <button class="btn btn-glass btn-block" id="bk-import">${icon('upload', 'icon-sm')} بازیابی از فایل</button>
        <input type="file" id="bk-file" accept="application/json,.json" class="hidden" />
      </div>
    </div>

    <!-- حذف همه -->
    <div class="card card-glass card-pad-lg">
      <p class="section-title mb-2.5">منطقه خطر</p>
      <button class="btn btn-danger-soft btn-block" id="wipe-all">${icon('trash-2', 'icon-sm')} حذف همه اطلاعات</button>
      <p class="text-[10px/1.5] text-fg-subtle mt-2 mb-0" style="margin:0">پس از تأیید دومرحله‌ای، تمام داده‌ها پاک و اپ از نو شروع می‌شود.</p>
    </div>

    <div class="flex flex-col gap-1 mb-2">
      <span class="text-[10px/1.5] text-fg-subtle text-center">همراه مالی · نسخه ۱٫۰٫۰</span>
      <span class="text-[10px/1.5] text-fg-subtle text-center">Schema نسخه ${escapeHtml(String(SCHEMA_VERSION))} · بدون فریمورک · Vanilla JS</span>
      <span class="text-[10px/1.5] text-fg-subtle text-center">داده‌ها فقط در همین دستگاه (IndexedDB) ذخیره می‌شوند</span>
    </div>`;

    wirePageHeader(holder);
    bindProfile(holder, profile);
    bindRate(holder);
    bindCategories(holder, categories);
    bindBackup(holder);
    holder.querySelector('#wipe-all').addEventListener('click', wipeAll);
  }

  async function bindProfile(holder, profile) {
    holder.querySelectorAll('#st-calendar .seg-btn').forEach((b) => b.addEventListener('click', () => {
      holder.querySelectorAll('#st-calendar .seg-btn').forEach((x) => x.classList.toggle('active', x === b));
    }));
    holder.querySelectorAll('#st-digits .seg-btn').forEach((b) => b.addEventListener('click', () => {
      holder.querySelectorAll('#st-digits .seg-btn').forEach((x) => x.classList.toggle('active', x === b));
    }));
    holder.querySelector('#st-save').addEventListener('click', async () => {
      clearFieldErrors(holder);
      const name = holder.querySelector('#st-name').value.trim();
      if (!name) return showFieldError(holder, 'st-name', 'نام را وارد کنید.');
      const newCurrency = holder.querySelector('#st-currency').value;
      let proceed = true;
      if (profile && newCurrency !== profile.baseCurrency) {
        proceed = await confirmDialog({
          title: 'تغییر ارز پایه',
          message: 'مبالغ ذخیره‌شده تغییر نمی‌کنند؛ فقط معادل‌ها و جمع‌های ارزی دوباره با نرخ جاری محاسبه می‌شوند. Snapshotهای تاریخی ثابت می‌مانند. ادامه می‌دهید؟',
          confirmText: 'تغییر بده'
        });
      }
      if (!proceed) return;
      const calendar = holder.querySelector('#st-calendar .seg-btn.active')?.dataset.cal || 'jalali';
      const digits = holder.querySelector('#st-digits .seg-btn.active')?.dataset.dig || 'fa';
      const res = await runAction(() => updateProfile(profile.id, {
        displayName: name, baseCurrency: newCurrency, calendarType: calendar, digitStyle: digits
      }), { successMessage: 'پروفایل ذخیره شد' });
      if (res.ok) {
        setProfile(res.result);
        updateSettings({ calendar, digitStyle: digits });
      }
    });
  }

  async function bindRate(holder) {
    holder.querySelector('#st-rate-save').addEventListener('click', async () => {
      clearFieldErrors(holder);
      const raw = holder.querySelector('#st-rate').value.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٬,\s]/g, '');
      const n = Number(raw);
      if (!Number.isFinite(n) || n <= 0) return showFieldError(holder, 'st-rate', 'نرخ معتبر وارد کنید (۱ دلار = X تومان).');
      const res = await runAction(() => setRate(n), { successMessage: 'نرخ ثبت شد' });
      if (res.ok) refresh();
    });
  }

  function bindCategories(holder, categories) {
    holder.querySelector('#cat-add').addEventListener('click', () => openCategorySheet(null, refresh));
    holder.querySelectorAll('[data-edit-cat]').forEach((b) => b.addEventListener('click', () => {
      const cat = categories.find((c) => c.id === b.dataset.editCat);
      if (cat) openCategorySheet(cat, refresh);
    }));
    holder.querySelectorAll('[data-restore-cat]').forEach((b) => b.addEventListener('click', () => {
      runAction(() => restoreCategory(b.dataset.restoreCat), { successMessage: 'دسته فعال شد' }).then((r) => r.ok && refresh());
    }));
  }

  function bindBackup(holder) {
    holder.querySelector('#bk-export').addEventListener('click', async () => {
      const res = await runAction(async () => {
        const json = await exportBackupJson();
        downloadBackupFile(json);
        await markBackupTaken();
        return json.length;
      }, { successMessage: 'فایل Backup ساخته و دانلود شد' });
      if (res.ok) refresh();
    });

    const fileInput = holder.querySelector('#bk-file');
    holder.querySelector('#bk-import').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files[0];
      fileInput.value = '';
      if (!file) return;
      try {
        const text = await file.text();
        const inspect = inspectBackupJson(text);
        if (!inspect.ok) {
          toast(inspect.error, 'error', 4500);
          return;
        }
        // خلاصه فایل + تأیید جایگزینی (PRD §10.13)
        const s = inspect.summary;
        const counts = s.counts;
        const ok = await confirmDialog({
          title: 'بازیابی Backup',
          message: `
            <div class="flex flex-col gap-1.5 ta-r" style="text-align:right">
              <span>پروفایل: <b>${escapeHtml(s.displayName)}</b></span>
              <span>تاریخ خروجی: ${escapeHtml(formatDateTime(s.exportedAt))}</span>
              <span>نسخه schema: ${escapeHtml(String(s.schemaVersion))} (فعلی: ${SCHEMA_VERSION})</span>
              <span>تراکنش‌ها: ${escapeHtml(String(counts.transactions || 0))} · حساب‌ها: ${escapeHtml(String(counts.accounts || 0))} · دارایی‌ها: ${escapeHtml(String(counts.assets || 0))} · بدهی‌ها: ${escapeHtml(String(counts.liabilities || 0))}</span>
              <span class="text-danger">⚠ داده فعلی کامل جایگزین می‌شود (عملیات اتمیک).</span>
            </div>`,
          confirmText: 'جایگزینی و بازیابی',
          danger: true,
          requireText: 'بازیابی'
        });
        if (!ok) return;
        const data = JSON.parse(text);
        const res = await runAction(() => restoreBackup(data), { successMessage: 'بازیابی کامل شد' });
        if (res.ok) {
          setTimeout(() => { location.hash = '#/dashboard'; location.reload(); }, 600);
        }
      } catch (err) {
        toast(err?.message || 'خواندن فایل ناموفق بود.', 'error');
      }
    });
  }

  async function wipeAll() {
    const ok1 = await confirmDialog({
      title: 'حذف همه اطلاعات',
      message: 'همه حساب‌ها، تراکنش‌ها، دارایی‌ها، بدهی‌ها، اهداف و تنظیمات برای همیشه پاک می‌شوند. قبل از ادامه Backup بگیرید.',
      confirmText: 'ادامه', danger: true
    });
    if (!ok1) return;
    const ok2 = await confirmDialog({
      title: 'تأیید نهایی',
      message: 'این عمل برگشت‌پذیر نیست. برای تأیید، کلمه «حذف» را بنویسید.',
      confirmText: 'حذف همه داده‌ها',
      danger: true,
      requireText: 'حذف'
    });
    if (!ok2) return;
    const res = await runAction(() => deleteAllData(), { successMessage: 'همه داده‌ها پاک شد' });
    if (res.ok) {
      setTimeout(() => { location.hash = '#/onboarding'; location.reload(); }, 600);
    }
  }

  refresh();
}

/* ---------- شیت دسته ---------- */
function openCategorySheet(existing, onDone) {
  const html = `
  <div id="cat-sheet">
    ${selectField({
      id: 'ct-type', label: 'نوع', required: true,
      options: [{ value: 'expense', label: 'هزینه' }, { value: 'income', label: 'درآمد' }],
      value: existing?.type || 'expense'
    })}
    ${textField({ id: 'ct-name', label: 'نام دسته', placeholder: 'مثلاً: خوراک', required: true, value: existing?.name || '' })}
    <button class="btn btn-primary btn-block mt-3" id="ct-save">${icon('check', 'icon-sm')} ${existing ? 'ذخیره' : 'افزودن'}</button>
    ${existing ? `
    <button class="btn btn-danger-soft btn-block mt-2" id="ct-archive">${icon('archive', 'icon-sm')} آرشیو دسته (حذف نرم)</button>` : ''}
  </div>`;
  openBottomSheet({ title: existing ? 'ویرایش دسته' : 'دسته جدید', html, onOpen: (wrap) => {
    const sheet = wrap.querySelector('#cat-sheet');
    sheet.querySelector('#ct-save').addEventListener('click', async () => {
      clearFieldErrors(sheet);
      const name = sheet.querySelector('#ct-name').value.trim();
      if (!name) return showFieldError(sheet, 'ct-name', 'نام دسته را وارد کنید.');
      const type = sheet.querySelector('#ct-type').value;
      const res = existing
        ? await runAction(() => updateCategory(existing.id, { name }), { successMessage: 'دسته ذخیره شد' })
        : await runAction(() => createCategory({ name, type }), { successMessage: 'دسته اضافه شد' });
      if (res.ok) { closeBottomSheet(); onDone(); }
    });
    sheet.querySelector('#ct-archive')?.addEventListener('click', async () => {
      const inUse = await categoryInUse(existing.id);
      const ok = await confirmDialog({
        title: 'آرشیو دسته',
        message: inUse
          ? 'این دسته در تراکنش‌ها استفاده شده؛ با آرشیو از فرم‌های جدید حذف می‌شود اما در سوابق باقی می‌ماند.'
          : 'دسته آرشیو شود؟',
        confirmText: 'آرشیو'
      });
      if (!ok) return;
      const res = await runAction(() => archiveCategory(existing.id), { successMessage: 'دسته آرشیو شد' });
      if (res.ok) { closeBottomSheet(); onDone(); }
    });
  } });
}

  HM.Pages = HM.Pages || {};
  HM.Pages.Settings = HM.Pages.Settings || {};
  HM.Pages.Settings = { mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Pages.Settings;
})(typeof window !== 'undefined' ? window : globalThis);
