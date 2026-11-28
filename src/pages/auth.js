/* eslint-disable */
// pages/auth.js — login and registration (not an onboarding wizard).
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  const { textField, toast, showFieldError, clearFieldErrors } = HM.Components.UI;
  const { state } = HM.AppState;
  const { navigate } = HM.App.Router;
  const { login, register, isServerMode } = HM.Services.Auth;

  async function mount(root) {
    if (!isServerMode()) {
      root.innerHTML = '<div class="page"><div class="empty-state"><h3 class="t-16 w-bold">ورود سروری فعال نیست</h3><p class="t-12 c-muted">برای استفاده از حساب کاربری، authMode را در runtime-config.js روی server قرار دهید.</p></div></div>';
      return;
    }

    const isRegister = state.route.name === 'register';
    root.innerHTML = `
      <div class="page" style="min-height:100%;display:grid;align-items:center">
        <div class="card card-glass card-pad-lg" style="width:100%;max-width:440px;margin:0 auto">
          <div class="flex flex-col items-center gap-2 mb-5">
            <div class="avatar" style="width:52px;height:52px;font-size:22px">هـ</div>
            <span class="t-18 w-bold">همراه مالی</span>
            <span class="t-12 c-muted">${isRegister ? 'ساخت حساب کاربری' : 'ورود به حساب کاربری'}</span>
          </div>
          <form id="auth-form" class="flex flex-col gap-3" novalidate>
            ${isRegister ? textField({ id: 'auth-name', label: 'نام نمایشی', placeholder: 'نام شما', autocomplete: 'name', required: true, maxlength: 80 }) : ''}
            ${textField({ id: 'auth-email', label: 'ایمیل', placeholder: 'name@example.com', type: 'email', autocomplete: 'username', required: true })}
            ${textField({ id: 'auth-password', label: 'گذرواژه', placeholder: isRegister ? 'حداقل ۱۲ کاراکتر' : 'گذرواژه حساب', type: 'password', autocomplete: isRegister ? 'new-password' : 'current-password', required: true })}
            ${isRegister ? textField({ id: 'auth-password-confirmation', label: 'تکرار گذرواژه', placeholder: 'گذرواژه را دوباره وارد کنید', type: 'password', autocomplete: 'new-password', required: true }) : ''}
            <button type="submit" id="auth-submit" class="btn btn-primary btn-block mt-2">${isRegister ? 'ساخت حساب' : 'ورود'}</button>
          </form>
          <div class="flex items-center justify-center gap-1 mt-4 text-[12px/1.7]">
            <span class="c-muted">${isRegister ? 'قبلاً حساب ساخته‌اید؟' : 'حساب کاربری ندارید؟'}</span>
            <button type="button" id="auth-switch" class="link-btn">${isRegister ? 'ورود' : 'ثبت‌نام'}</button>
          </div>
          <p class="text-[10px/1.7] c-muted text-center mt-4 mb-0">اطلاعات ورود از طریق نشست امن سرور مدیریت می‌شود؛ گذرواژه در مرورگر ذخیره نمی‌شود.</p>
          <div class="flex flex-col items-center gap-2 mt-4" id="local-data-tools">
            <button type="button" id="auth-backup-local" class="link-btn">دریافت فایل پشتیبان از اطلاعات این دستگاه</button>
            <button type="button" id="auth-clear-local" class="link-btn c-danger">پاک‌کردن اطلاعات محلی برای ورود با حساب دیگر</button>
          </div>
        </div>
      </div>`;

    if (state.authError) {
      toast(state.authError, 'error', 6000);
      state.authError = null;
    }

    root.querySelector('#auth-backup-local')?.addEventListener('click', async () => {
      try {
        const json = await HM.Services.Backup.exportBackupJson();
        HM.Services.Backup.downloadBackupFile(json);
        toast('فایل پشتیبان آماده شد.', 'success');
      } catch (error) {
        toast(error?.message || 'تهیه پشتیبان انجام نشد.', 'error');
      }
    });

    root.querySelector('#auth-clear-local')?.addEventListener('click', async () => {
      const accepted = await HM.Components.UI.confirmDialog({
        title: 'پاک‌کردن اطلاعات این دستگاه',
        message: 'تمام حساب‌ها، تراکنش‌ها، دارایی‌ها، بدهی‌ها، اهداف و اطلاعات محلی این دستگاه حذف می‌شوند. این کار برگشت‌پذیر نیست؛ اگر به داده‌ها نیاز دارید ابتدا فایل پشتیبان بگیرید.',
        confirmText: 'پاک‌کردن اطلاعات',
        cancelText: 'انصراف'
      });
      if (!accepted) return;
      try {
        await HM.Services.Backup.deleteAllData();
        toast('اطلاعات محلی پاک شد. اکنون می‌توانید با حساب دیگر وارد شوید.', 'success');
        location.reload();
      } catch (error) {
        toast(error?.message || 'پاک‌سازی انجام نشد.', 'error');
      }
    });

    root.querySelector('#auth-switch').addEventListener('click', () => {
      navigate(isRegister ? 'login' : 'register');
    });

    root.querySelector('#auth-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      clearFieldErrors(root);
      const email = root.querySelector('#auth-email').value.trim().toLowerCase();
      const password = root.querySelector('#auth-password').value;
      const submit = root.querySelector('#auth-submit');

      if (!email) return showFieldError(root, 'auth-email', 'ایمیل را وارد کنید.');
      if (!password) return showFieldError(root, 'auth-password', 'گذرواژه را وارد کنید.');

      let payload;
      if (isRegister) {
        const name = root.querySelector('#auth-name').value.trim();
        const passwordConfirmation = root.querySelector('#auth-password-confirmation').value;
        if (!name) return showFieldError(root, 'auth-name', 'نام نمایشی را وارد کنید.');
        if (password.length < 12) return showFieldError(root, 'auth-password', 'گذرواژه باید حداقل ۱۲ کاراکتر باشد.');
        if (password !== passwordConfirmation) return showFieldError(root, 'auth-password-confirmation', 'تکرار گذرواژه مطابقت ندارد.');
        payload = { name, email, password, passwordConfirmation };
      } else {
        payload = { email, password };
      }

      submit.disabled = true;
      submit.textContent = 'در حال بررسی...';
      try {
        const user = isRegister ? await register(payload) : await login(payload);
        if (!user) throw new Error('پاسخ حساب کاربری از سرور دریافت نشد.');
        toast(isRegister ? 'حساب ساخته شد؛ لینک تأیید به ایمیل شما ارسال شده است.' : 'با موفقیت وارد شدید.', 'success');
        navigate('dashboard');
      } catch (error) {
        const details = error?.details || {};
        const fields = { name: 'auth-name', email: 'auth-email', password: 'auth-password', password_confirmation: 'auth-password-confirmation' };
        for (const [field, messages] of Object.entries(details)) {
          if (fields[field] && root.querySelector(`#${fields[field]}`)) {
            showFieldError(root, fields[field], Array.isArray(messages) ? messages[0] : String(messages));
          }
        }
        toast(error?.message || 'ورود یا ثبت‌نام انجام نشد.', 'error', 4500);
      } finally {
        submit.disabled = false;
        submit.textContent = isRegister ? 'ساخت حساب' : 'ورود';
      }
    });
  }

  HM.Pages = HM.Pages || {};
  HM.Pages.Auth = { mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Pages.Auth;
})(typeof window !== 'undefined' ? window : globalThis);
