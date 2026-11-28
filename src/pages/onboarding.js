/* eslint-disable */
// pages/onboarding.js — classic script (بدون ES Module)؛ namespace: HM.Pages.Onboarding
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../components/icons.js');
    require('../components/ui.js');
    require('../app/app-state.js');
    require('../services/profile-service.js');
    require('../services/liability-service.js');
    require('../services/account-service.js');
    require('../services/asset-service.js');
    require('../services/goal-service.js');
    require('../utils/formatters.js');
    require('../app/router.js');
  }
  const { icon } = HM.Components.Icons;
  const { escapeHtml, moneyField, selectField, textField, showFieldError, clearFieldErrors, runAction, toast, formatInputNumber, wireEnterNavigation } = HM.Components.UI;
  const { state } = HM.AppState;
  const { getProfile, createProfile, updateProfile, getInitialAssessment, saveInitialAssessment } = HM.Services.Profile;
  const { createLiability } = HM.Services.Liability;
  const { createAccount } = HM.Services.Account;
  const { createAsset, ASSET_DISCOVERY_GUIDE } = HM.Services.Asset;
  const { ensureEmergencyGoal } = HM.Services.Goal;
  const { parseAmountInput } = HM.Utils.Formatters;
  const { navigate } = HM.App.Router;
  const { infoDialog } = HM.Components.UI;

// Onboarding مرحله‌ای (فاز ۵) — خوش‌آمد، پروفایل، ارزیابی اولیه، تعویق‌پذیر











const STEPS = ['welcome', 'profile', 'income', 'expense', 'debt', 'assets', 'done'];

async function mount(root, params) {
  const existing = await getProfile();
  const stepOverride = params.step ? STEPS.indexOf(params.step) : null;
  let step = existing ? (stepOverride != null && stepOverride >= 0 ? stepOverride : (existing.onboardingStatus === 'completed' ? 6 : 1)) : 0;
  if (params.step === 'assessment' && existing) step = 2;

  const assessment = existing ? await getInitialAssessment() : null;
  const draft = {
    name: existing?.displayName || '',
    baseCurrency: existing?.baseCurrency || 'IRR',
    calendarType: existing?.calendarType || 'jalali',
    digitStyle: existing?.digitStyle || 'fa',
    income: assessment?.avgMonthlyIncomeMinor != null ? String(assessment.avgMonthlyIncomeMinor) : '',
    expense: assessment?.monthlyExpenseEstimateMinor != null ? String(assessment.monthlyExpenseEstimateMinor) : '',
    debts: [],
    savings: { name: '', balance: '' },
    checkedNoDebt: assessment?.debtChecked ? assessment.hasNoDebt : false
  };

  function render() {
    root.innerHTML = view(step, draft);
    bind(root);
  }

  function next() { step = Math.min(step + 1, STEPS.length - 1); render(); }
  function prev() { step = Math.max(step - 1, 0); render(); }

  function bind(el) {
    el.querySelectorAll('[data-next]').forEach((b) => b.addEventListener('click', next));
    el.querySelectorAll('[data-prev]').forEach((b) => b.addEventListener('click', prev));
    el.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => navigate(b.dataset.nav)));
    el.querySelectorAll('[data-guide]').forEach((b) => b.addEventListener('click', openGuide));
    wireEnterNavigation(el);
    stepBind(el);
  }

  async function ensureProfile() {
    let profile = await getProfile();
    if (!profile) {
      profile = await createProfile({
        displayName: draft.name,
        baseCurrency: draft.baseCurrency,
        calendarType: draft.calendarType,
        digitStyle: draft.digitStyle,
        onboardingStatus: 'profile-done'
      });
    } else {
      profile = await updateProfile(profile.id, {
        displayName: draft.name || undefined,
        baseCurrency: draft.baseCurrency,
        calendarType: draft.calendarType,
        digitStyle: draft.digitStyle
      });
    }
    const { setProfile } = HM.AppState;
    setProfile(profile);
    return profile;
  }

  function stepBind(el) {
    // پروفایل
    const nameInput = el.querySelector('#ob-name');
    if (nameInput) {
      nameInput.value = draft.name;
      nameInput.addEventListener('input', () => { draft.name = nameInput.value; });
    }
    const curSelect = el.querySelector('#ob-currency');
    if (curSelect) {
      curSelect.value = draft.baseCurrency;
      curSelect.addEventListener('change', () => { draft.baseCurrency = curSelect.value; });
    }
    const calSeg = el.querySelectorAll('#ob-calendar .seg-btn');
    calSeg.forEach((b) => b.addEventListener('click', () => {
      draft.calendarType = b.dataset.value;
      calSeg.forEach((x) => x.classList.toggle('active', x === b));
    }));
    const digSeg = el.querySelectorAll('#ob-digits .seg-btn');
    digSeg.forEach((b) => b.addEventListener('click', () => {
      draft.digitStyle = b.dataset.value;
      digSeg.forEach((x) => x.classList.toggle('active', x === b));
    }));
    el.querySelector('[data-act="save-profile"]')?.addEventListener('click', async () => {
      clearFieldErrors(el);
      const name = (el.querySelector('#ob-name').value || '').trim();
      if (!name) return showFieldError(el, 'ob-name', 'نام نمایشی را وارد کنید.');
      draft.name = name;
      const res = await runAction(() => ensureProfile(), { successMessage: 'پروفایل ذخیره شد' });
      if (res.ok) next();
    });

    // درآمد
    const incomeInput = el.querySelector('#ob-income');
    if (incomeInput) {
      const base = draft.baseCurrency === 'USD' ? 100 : 1;
      incomeInput.value = draft.income ? formatInputNumber(Number(draft.income) / base) : '';
      el.querySelector('[data-act="save-income"]')?.addEventListener('click', async () => {
        clearFieldErrors(el);
        const raw = parseAmountInput(incomeInput.value);
        await ensureProfile();
        const minor = raw != null && raw > 0 ? (draft.baseCurrency === 'USD' ? Math.round(raw * 100) : Math.round(raw)) : null;
        await runAction(() => saveInitialAssessment({ avgMonthlyIncomeMinor: minor }));
        draft.income = minor != null ? String(minor) : '';
        next();
      });
    }

    // هزینه
    const expenseInput = el.querySelector('#ob-expense');
    if (expenseInput) {
      const base = draft.baseCurrency === 'USD' ? 100 : 1;
      expenseInput.value = draft.expense ? formatInputNumber(Number(draft.expense) / base) : '';
      el.querySelector('[data-act="save-expense"]')?.addEventListener('click', async () => {
        clearFieldErrors(el);
        const raw = parseAmountInput(expenseInput.value);
        await ensureProfile();
        const minor = raw != null && raw > 0 ? (draft.baseCurrency === 'USD' ? Math.round(raw * 100) : Math.round(raw)) : null;
        await runAction(() => saveInitialAssessment({ monthlyExpenseEstimateMinor: minor }));
        draft.expense = minor != null ? String(minor) : '';
        next();
      });
    }

    // بدهی
    const debtFields = el.querySelector('#ob-debt-fields');
    if (debtFields) {
      const noDebt = el.querySelector('#ob-nodebt');
      const debtBtn = el.querySelector('[data-act="add-debt"]');
      const saveBtn = el.querySelector('[data-act="save-debt"]');
      noDebt.addEventListener('change', () => {
        draft.checkedNoDebt = noDebt.checked;
        debtBtn.classList.toggle('hidden', noDebt.checked);
      });
      debtBtn?.addEventListener('click', () => {
        const title = el.querySelector('#ob-debt-title').value.trim();
        const amount = parseAmountInput(el.querySelector('#ob-debt-amount').value);
        if (!title || amount == null || amount <= 0) {
          toast('عنوان و مبلغ بدهی را کامل وارد کنید.', 'warning');
          return;
        }
        draft.debts.push({ title, amountMinor: draft.baseCurrency === 'USD' ? Math.round(amount * 100) : Math.round(amount) });
        el.querySelector('#ob-debt-title').value = '';
        el.querySelector('#ob-debt-amount').value = '';
        renderDebtList();
      });
      saveBtn?.addEventListener('click', async () => {
        await ensureProfile();
        await runAction(async () => {
          for (const d of draft.debts) {
            await createLiability({ title: d.title, originalAmountMinor: d.amountMinor, currency: draft.baseCurrency });
          }
          await saveInitialAssessment({ debtChecked: true, hasNoDebt: draft.checkedNoDebt && draft.debts.length === 0 });
        }, { successMessage: 'وضعیت بدهی ثبت شد' });
        next();
      });
      function renderDebtList() {
        const listEl = el.querySelector('#ob-debt-list');
        listEl.innerHTML = draft.debts.map((d, i) => `
          <div class="flex items-center gap-2.5 justify-between card card-glass card-pad-sm mb-1.5">
            <span class="text-[12px/1.6]">${escapeHtml(d.title)}</span>
            <span class="flex items-center gap-1.5">
              <span class="text-[12px/1.6] font-semibold tabular-nums">${formatInputNumber(d.amountMinor / (draft.baseCurrency === 'USD' ? 100 : 1))}</span>
              <button class="btn-icon btn-icon-sm" data-del-debt="${i}" aria-label="حذف">${icon('x', 'icon-xs')}</button>
            </span>
          </div>`).join('');
        listEl.querySelectorAll('[data-del-debt]').forEach((b) => b.addEventListener('click', () => {
          draft.debts.splice(Number(b.dataset.delDebt), 1);
          renderDebtList();
        }));
      }
      renderDebtList();
    }

    // دارایی/پس‌انداز اولیه
    const saveBtn2 = el.querySelector('[data-act="save-assets"]');
    if (saveBtn2) {
      el.querySelector('[data-act="add-savings"]')?.addEventListener('click', () => {
        const name = el.querySelector('#ob-acc-name').value.trim();
        const balance = parseAmountInput(el.querySelector('#ob-acc-balance').value);
        if (!name || balance == null) { toast('نام حساب و موجودی را وارد کنید.', 'warning'); return; }
        draft.savings = { name, balance: String(draft.baseCurrency === 'USD' ? Math.round(balance * 100) : Math.round(balance)) };
        el.querySelector('#ob-acc-balance').value = '';
        toast('حساب در انتهای مرحله ثبت می‌شود.', 'info');
        el.querySelector('#ob-acc-name').value = '';
      });
      saveBtn2.addEventListener('click', async () => {
        await ensureProfile();
        await runAction(async () => {
          if (draft.savings.name && draft.savings.balance) {
            await createAccount({
              name: draft.savings.name,
              currency: draft.baseCurrency,
              openingBalanceMinor: Number(draft.savings.balance)
            });
          }
          const profile = await getProfile();
          await updateProfile(profile.id, { onboardingStatus: 'completed' });
          await ensureEmergencyGoal();
          await saveInitialAssessment({});
        }, { successMessage: 'راه‌اندازی کامل شد' });
        next();
      });
    }

    // پایان
    el.querySelector('[data-act="finish"]')?.addEventListener('click', async () => {
      const profile = await getProfile();
      await ensureEmergencyGoal();
      await updateProfile(profile.id, { onboardingStatus: 'completed' });
      navigate('dashboard');
    });
  }

  function openGuide() {
    infoDialog({
      title: 'راهنمای کشف دارایی',
      bodyHtml: `<div class="flex flex-col gap-3">${ASSET_DISCOVERY_GUIDE.map((g) => `
        <div class="flex items-center gap-10" style="text-align:right">
          <div class="stat-icon brand" style="flex-shrink:0">${icon(g.icon, 'icon-sm')}</div>
          <div><p class="text-[13px/1.6] font-semibold" style="margin:0">${escapeHtml(g.title)}</p>
          <p class="text-[11px/1.6] text-fg-muted" style="margin:2px 0 0">${escapeHtml(g.text)}</p></div>
        </div>`).join('')}</div>`
    });
  }

  render();
}

/* ---------- Views ---------- */
function view(step, draft) {
  const head = (title, sub) => `
    <div class="text-center">
      <div class="avatar avatar-lg mx-auto mb-3" style="background:linear-gradient(135deg,var(--brand),var(--cta))">${icon('wallet', 'icon-hero')}</div>
      <h1 class="text-[24px/1.35] font-extrabold" style="margin:0">همراه مالی</h1>
      <p class="text-[13px/1.6] text-fg-muted mt-1" style="margin:0">${escapeHtml(title)}</p>
      ${sub ? `<p class="text-[11px/1.6] text-fg-subtle mt-2" style="max-width:280px;margin-inline:auto">${escapeHtml(sub)}</p>` : ''}
    </div>`;

  const progress = (i) => `
    <div class="onboarding-progress flex items-center justify-center gap-1.5">
      ${STEPS.slice(1, 6).map((_, idx) => `<span style="width:${idx === i - 1 ? 22 : 8}px;height:6px;border-radius:99px;background:${idx <= i - 1 ? 'var(--brand)' : 'rgba(255,255,255,0.12)'};display:inline-block;transition:all .3s"></span>`).join('')}
    </div>`;

  const page = (inner) => `<div class="page onboarding-page onboarding-page-${STEPS[step]} ${['profile', 'income', 'expense', 'debt', 'assets'].includes(STEPS[step]) ? 'onboarding-page-form' : ''}"><div class="animate-slide-up">${inner}</div></div>`;
  const why = (text) => `<div class="note mt-2">${icon('lightbulb', 'icon-sm')}<span>${escapeHtml(text)}</span></div>`;
  const skipBtn = (label) => `<button class="btn btn-ghost btn-block btn-sm mt-2" data-next>${icon('skip-forward', 'icon-xs')} ${escapeHtml(label)}</button>`;

  switch (STEPS[step]) {
    case 'welcome':
      return page(`
        ${head('مدیریت مالی شخصی و راهنمای رشد', 'تصویر روشنی از درآمد، هزینه، دارایی، بدهی، اهداف و ارزش خالص خود داشته باشید و مسیر رشد مالی‌تان را دنبال کنید.')}
        <div class="onboarding-feature-list flex flex-col gap-3 mt-6">
          ${[
            ['wallet', 'ثبت ساده', 'هزینه‌های روزمره را با چند تعامل ثبت کنید.'],
            ['layers', 'هرم درآمدی', 'جایگاه خود را در شش مرحله رشد مالی ببینید.'],
            ['lightbulb', 'مربی قاعده‌محور', 'پیشنهاد شفاف و قابل توضیح، بدون وعده غیرواقعی.'],
            ['lock', 'حریم خصوصی', 'همه داده‌ها فقط در همین مرورگر ذخیره می‌شوند.']
          ].map(([ic, t, d]) => `
            <div class="flex items-center gap-3 card card-glass card-pad-sm">
              <div class="stat-icon brand">${icon(ic, 'icon-sm')}</div>
              <div class="grow"><p class="text-[13px/1.6] font-semibold" style="margin:0">${t}</p>
              <p class="text-[11px/1.6] text-fg-muted" style="margin:2px 0 0">${d}</p></div>
            </div>`).join('')}
        </div>
        <div class="flex justify-center mt-5">
          <button class="btn btn-cta btn-lg" data-next>${icon('arrow-left', 'icon-sm')} شروع کنیم</button>
        </div>
        <p class="text-[10px/1.5] text-fg-subtle text-center mt-2">حساب کاربری، ثبت‌نام یا ارسال داده به سرور وجود ندارد</p>
      `);

    case 'profile':
      return page(`
        ${head('پروفایل پایه', 'فقط نام و ارز پایه الزامی است؛ بقیه را بعداً از تنظیمات تغییر دهید.')}
        ${progress(1)}
        ${textField({ id: 'ob-name', label: 'نام نمایشی', placeholder: 'مثلاً: مریم احمدی', required: true, icon: 'user' })}
        <div class="mt-2">
          ${selectField({
            id: 'ob-currency', label: 'ارز پایه', required: true,
            options: [
              { value: 'IRR', label: 'تومان (ایران)' },
              { value: 'USD', label: 'دلار آمریکا' }
            ], value: draft.baseCurrency
          })}
        </div>
        <div class="field mt-2">
          <label class="field-label">تقویم نمایشی</label>
          <div class="seg" id="ob-calendar">
            <button type="button" class="seg-btn ${draft.calendarType === 'jalali' ? 'active' : ''}" data-value="jalali">شمسی</button>
            <button type="button" class="seg-btn ${draft.calendarType === 'gregorian' ? 'active' : ''}" data-value="gregorian">میلادی</button>
          </div>
          <p class="field-hint">ماه مالی همیشه شمسی است</p>
        </div>
        <div class="field mt-2">
          <label class="field-label">ارقام</label>
          <div class="seg" id="ob-digits">
            <button type="button" class="seg-btn ${draft.digitStyle === 'fa' ? 'active' : ''}" data-value="fa">فارسی ۱۲۳</button>
            <button type="button" class="seg-btn ${draft.digitStyle === 'en' ? 'active' : ''}" data-value="en">لاتین 123</button>
          </div>
        </div>
        ${why('چرا می‌پرسیم؟ ارز پایه مبنای همه جمع‌ها و گزارش‌هاست؛ تقویم و ارقام فقط نمایش را تغییر می‌دهند.')}
        <button class="btn btn-primary btn-block mt-4" data-act="save-profile">${icon('check', 'icon-sm')} ذخیره و ادامه</button>
        ${state.profile ? skipBtn('رد این مرحله') : ''}
      `);

    case 'income':
      return page(`
        ${head('میانگین درآمد ماهانه', 'یک برآورد کلی کافی است؛ بعداً با ثبت تراکنش‌های واقعی، میانگین دقیق جایگزین می‌شود.')}
        ${progress(2)}
        ${moneyField({ id: 'ob-income', label: 'میانگین درآمد ماهانه (برآورد)', currency: draft.baseCurrency, required: false, placeholder: 'مثلاً ۲۵٬۰۰۰٬۰۰۰' })}
        ${why('این عدد فقط برآورد است و به‌عنوان تراکنش ثبت نمی‌شود؛ با رسیدن ماه‌های کاملِ دارای داده، میانگین واقعی محاسبه و نمایش داده می‌شود.')}
        <button class="btn btn-primary btn-block mt-4" data-act="save-income">${icon('check', 'icon-sm')} ذخیره و ادامه</button>
        ${skipBtn('الان نمی‌دانم — بعداً تکمیل می‌کنم')}
        <button class="btn btn-ghost btn-block btn-sm" data-prev>${icon('chevron-right', 'icon-xs')} مرحله قبل</button>
      `);

    case 'expense':
      return page(`
        ${head('هزینه ماهانه زندگی', 'مجموع هزینه‌های معمول یک ماه؛ برای محاسبه ضربه‌گیر اقتصادی استفاده می‌شود.')}
        ${progress(3)}
        ${moneyField({ id: 'ob-expense', label: 'مجموع هزینه ماهانه (برآورد)', currency: draft.baseCurrency, placeholder: 'مثلاً ۱۲٬۰۰۰٬۰۰۰' })}
        ${why('برآورد هزینه مبنای هدف ضربه‌گیر (۳ و ۶ ماه) است. این عدد هرگز با تراکنش‌های واقعی جمع نمی‌شود؛ منبع هر عدد در برنامه برچسب دارد.')}
        <button class="btn btn-primary btn-block mt-4" data-act="save-expense">${icon('check', 'icon-sm')} ذخیره و ادامه</button>
        ${skipBtn('الان نمی‌دانم — بعداً تکمیل می‌کنم')}
        <button class="btn btn-ghost btn-block btn-sm" data-prev>${icon('chevron-right', 'icon-xs')} مرحله قبل</button>
      `);

    case 'debt':
      return page(`
        ${head('بدهی‌ها', 'وام‌ها، قرض‌ها و اقساط پرداخت‌نشده. دریافت وام درآمد محسوب نمی‌شود و گزارش‌ها را خراب نمی‌کند.')}
        ${progress(4)}
        <div id="ob-debt-fields">
          <label class="flex items-center gap-2 card card-glass card-pad-sm mb-3" style="cursor:pointer">
            <input type="checkbox" id="ob-nodebt" ${draft.checkedNoDebt ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--brand)" />
            <span class="text-[13px/1.6]">فعلاً بدهی ندارم</span>
          </label>
          <div class="grid grid-cols-2 gap-3" style="gap:8px">
            ${textField({ id: 'ob-debt-title', label: 'عنوان بدهی', placeholder: 'مثلاً: وام مسکن', icon: 'credit-card' })}
            ${moneyField({ id: 'ob-debt-amount', label: 'مبلغ باقیمانده', currency: draft.baseCurrency })}
          </div>
          <button class="btn btn-glass btn-block btn-sm mt-2" data-act="add-debt">${icon('plus', 'icon-xs')} افزودن به فهرست</button>
          <div id="ob-debt-list" class="mt-2"></div>
        </div>
        ${why('بدهی‌ها در ارزش خالص لحاظ می‌شوند؛ پرداخت آن‌ها «هزینه مصرفی» نیست تا تصویر درآمد/هزینه واقعی شما را مخدوش نکند.')}
        <button class="btn btn-primary btn-block mt-4" data-act="save-debt">${icon('check', 'icon-sm')} ذخیره و ادامه</button>
        ${skipBtn('فعلاً رد می‌کنم')}
        <button class="btn btn-ghost btn-block btn-sm" data-prev>${icon('chevron-right', 'icon-xs')} مرحله قبل</button>
      `);

    case 'assets':
      return page(`
        ${head('دارایی‌ها و پس‌انداز اولیه', 'موجودی حساب‌ها و دارایی‌های اصلی؛ با راهنمای کشف دارایی چیزی از قلم نیفتد.')}
        ${progress(5)}
        <div class="grid grid-cols-2 gap-3" style="gap:8px">
          ${textField({ id: 'ob-acc-name', label: 'نام حساب/دارایی', placeholder: 'مثلاً: حساب بانک ملت', icon: 'landmark' })}
          ${moneyField({ id: 'ob-acc-balance', label: 'موجودی', currency: draft.baseCurrency })}
        </div>
        <button class="btn btn-glass btn-block btn-sm mt-2" data-act="add-savings">${icon('plus', 'icon-xs')} افزودن به فهرست</button>
        <button class="btn btn-ghost btn-block btn-sm mt-1" data-guide>${icon('book-open', 'icon-xs')} راهنمای جامع کشف دارایی</button>
        ${why('حساب با موجودی ثبت‌شده به‌عنوان دارایی نقدی شمرده می‌شود — فقط یک‌بار! شماره کارت یا اطلاعات بانکی حساس گرفته نمی‌شود.')}
        <button class="btn btn-primary btn-block mt-4" data-act="save-assets">${icon('check', 'icon-sm')} پایان و ورود به داشبورد</button>
        ${skipBtn('فعلاً رد می‌کنم — بعداً ثبت می‌کنم')}
        <button class="btn btn-ghost btn-block btn-sm" data-prev>${icon('chevron-right', 'icon-xs')} مرحله قبل</button>
      `);

    case 'done':
      return page(`
        ${head('آماده‌ای!', 'از این‌جا به بعد: ثبت سریع با دکمه +، تکمیل تدریجی اطلاعات از داشبورد، و مسیر رشد در هرم.')}
        <div class="onboarding-feature-list flex flex-col gap-3 mt-6">
          ${[
            ['zap', 'ثبت سریع', 'دکمه نارنجی پایین صفحه؛ هزینه معمولی در چند ثانیه.'],
            ['chart-pie', 'گزارش شفاف', 'منبع هر عدد مشخص است؛ برآورد و واقعی جدا نمایش داده می‌شوند.'],
            ['database', 'پشتیبان‌گیری', 'از تنظیمات، خروجی JSON بگیرید؛ داده مرورگر ممکن است پاک شود.']
          ].map(([ic, t, d]) => `
            <div class="flex items-center gap-3 card card-glass card-pad-sm">
              <div class="stat-icon cta">${icon(ic, 'icon-sm')}</div>
              <div class="grow"><p class="text-[13px/1.6] font-semibold" style="margin:0">${t}</p>
              <p class="text-[11px/1.6] text-fg-muted" style="margin:2px 0 0">${d}</p></div>
            </div>`).join('')}
        </div>
        <button class="btn btn-cta btn-block btn-lg mt-5" data-act="finish">${icon('arrow-left', 'icon-sm')} ورود به داشبورد</button>
      `);
  }
  return page(head(''));
}

  HM.Pages = HM.Pages || {};
  HM.Pages.Onboarding = HM.Pages.Onboarding || {};
  HM.Pages.Onboarding = { mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Pages.Onboarding;
})(typeof window !== 'undefined' ? window : globalThis);
