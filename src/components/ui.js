/* eslint-disable */
// components/ui.js — classic script (بدون ES Module)؛ namespace: HM.Components.UI
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('./icons.js');
    require('../app/app-state.js');
    require('../utils/formatters.js');
  }
  const { icon } = HM.Components.Icons;
  const { state, fmtOpts } = HM.AppState;
  const { formatMoney, currencyUnitLabel } = HM.Utils.Formatters;

// اجزای UI مشترک (فاز ۳) — Toast، Dialog، Bottom Sheet، فرم‌ها، حالت‌ها
// همه از ui-kit.html الگو گرفته‌اند؛ فقط داخل قاب اپ mount می‌شوند (PRD §6.3)



/* ---------- امنیت رشته ---------- */
function escapeHtml(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function overlaysRoot() {
  return document.querySelector('.app-overlays') || document.body;
}

/* ---------- Toast (ui-kit) ---------- */
const TOAST_CONFIG = {
  success: 'check-circle', error: 'x-circle', warning: 'alert-triangle', info: 'info'
};
function toast(message, type = 'success', duration = 3200) {
  let container = document.querySelector('.toast-container');
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-container';
    overlaysRoot().appendChild(container);
  }
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.setAttribute('role', 'status');
  el.innerHTML = `${icon(TOAST_CONFIG[type] || 'info', 'icon-sm')}<span>${escapeHtml(message)}</span>`;
  container.appendChild(el);
  setTimeout(() => {
    el.classList.add('leaving');
    setTimeout(() => el.remove(), 220);
  }, duration);
}

/* ---------- Dialog تأیید/اطلاع ---------- */
function confirmDialog({ title, message, confirmText = 'تأیید', cancelText = 'انصراف', danger = false, requireText = null }) {
  return new Promise((resolve) => {
    const root = overlaysRoot();
    const wrap = document.createElement('div');
    wrap.className = 'dialog-backdrop';
    wrap.innerHTML = `
      <div class="dialog-panel animate-scale-in" role="alertdialog" aria-modal="true" aria-label="${escapeHtml(title)}">
        <div class="flex items-center gap-3 mb-3">
          <div class="stat-icon ${danger ? 'danger' : 'brand'}">${icon(danger ? 'alert-triangle' : 'help-circle')}</div>
          <h3 class="text-[16px/1.6] font-bold grow">${escapeHtml(title)}</h3>
        </div>
        <p class="text-[13px/1.6] text-fg-muted" style="margin:0 0 16px;line-height:1.8">${message}</p>
        ${requireText ? `
          <div class="field mb-3">
            <label class="field-label">برای تأیید، عبارت «${escapeHtml(requireText)}» را بنویسید:</label>
            <input class="input" id="dlg-require" autocomplete="off" />
          </div>` : ''}
        <div class="flex items-center gap-2">
          <button class="btn btn-glass grow" data-act="cancel">${escapeHtml(cancelText)}</button>
          <button class="btn ${danger ? 'btn-danger' : 'btn-primary'} grow" data-act="ok" ${requireText ? 'disabled' : ''}>${escapeHtml(confirmText)}</button>
        </div>
      </div>`;
    root.appendChild(wrap);
    const okBtn = wrap.querySelector('[data-act="ok"]');
    const reqInput = wrap.querySelector('#dlg-require');
    const close = (val) => { wrap.remove(); resolve(val); };
    wrap.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'ok') close(true);
      if (act === 'cancel') close(false);
      if (e.target === wrap) close(false);
    });
    if (reqInput) {
      reqInput.addEventListener('input', () => {
        okBtn.disabled = reqInput.value.trim() !== requireText;
      });
    }
    const escHandler = (e) => { if (e.key === 'Escape') { close(false); document.removeEventListener('keydown', escHandler); } };
    document.addEventListener('keydown', escHandler);
    (reqInput || okBtn).focus();
  });
}

function infoDialog({ title, bodyHtml, closeText = 'متوجه شدم' }) {
  return new Promise((resolve) => {
    const root = overlaysRoot();
    const wrap = document.createElement('div');
    wrap.className = 'dialog-backdrop';
    wrap.innerHTML = `
      <div class="dialog-panel animate-scale-in" role="dialog" aria-modal="true">
        <div class="flex items-center gap-3 mb-3">
          <div class="stat-icon info">${icon('lightbulb')}</div>
          <h3 class="text-[16px/1.6] font-bold grow">${escapeHtml(title)}</h3>
        </div>
        <div class="text-[13px/1.6] text-fg-muted" style="line-height:1.9">${bodyHtml}</div>
        <button class="btn btn-primary btn-block mt-4" data-act="ok">${escapeHtml(closeText)}</button>
      </div>`;
    root.appendChild(wrap);
    wrap.addEventListener('click', (e) => {
      if (e.target.closest('[data-act="ok"]') || e.target === wrap) { wrap.remove(); resolve(true); }
    });
  });
}

/* ---------- Bottom Sheet (ui-kit) ---------- */
let activeSheet = null;
function openBottomSheet({ title, html, onOpen = null, full = false }) {
  closeBottomSheet();
  const root = overlaysRoot();
  const wrap = document.createElement('div');
  wrap.className = 'sheet-host';
  wrap.innerHTML = `
    <div class="sheet-backdrop"></div>
    <div class="sheet-panel" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
      <div class="sheet-grip"></div>
      <div class="sheet-body">
        <div class="flex items-center gap-2.5 justify-between mb-3">
          <h3 class="text-[16px/1.6] font-bold">${escapeHtml(title)}</h3>
          <button class="btn-icon btn-icon-sm" data-act="sheet-close" aria-label="بستن">${icon('x', 'icon-sm')}</button>
        </div>
        <div class="sheet-content ${full ? '' : ''}">${html}</div>
      </div>
    </div>`;
  root.appendChild(wrap);
  activeSheet = { wrap, onOpen };
  wrap.querySelector('[data-act="sheet-close"]').addEventListener('click', () => closeBottomSheet());
  wrap.querySelector('.sheet-backdrop').addEventListener('click', () => closeBottomSheet());
  document.body.style.overflow = 'hidden';
  const escHandler = (e) => { if (e.key === 'Escape') closeBottomSheet(); };
  document.addEventListener('keydown', escHandler, { once: false });
  activeSheet.escHandler = escHandler;
  if (onOpen) onOpen(wrap);
  return { close: closeBottomSheet, el: wrap };
}

function closeBottomSheet() {
  if (!activeSheet) return;
  const { wrap, escHandler } = activeSheet;
  if (escHandler) document.removeEventListener('keydown', escHandler);
  wrap.remove();
  activeSheet = null;
  document.body.style.overflow = '';
}

/* ---------- فرم‌سازها (ui-kit: Inputs) ---------- */
function fieldLabel(label, { required = false, for: forId } = {}) {
  return `<label class="field-label" ${forId ? `for="${forId}"` : ''}>${escapeHtml(label)}${required ? ' <span class="text-danger">*</span>' : ''}</label>`;
}

function textField({ id, label, placeholder = '', value = '', icon: ic = null, hint = '', type = 'text', required = false, inputmode = null, autocomplete = 'off', maxlength = null, disabled = false }) {
  return `
  <div class="field">
    ${fieldLabel(label, { required, for: id })}
    <div class="input-wrap">
      ${ic ? `<span class="lead-icon">${icon(ic, 'icon-sm')}</span>` : ''}
      <input id="${id}" name="${id}" type="${type}" class="input ${ic ? 'has-lead' : ''}" placeholder="${escapeHtml(placeholder)}"
        value="${escapeHtml(value)}" autocomplete="${autocomplete}" ${inputmode ? `inputmode="${inputmode}"` : ''}
        ${maxlength ? `maxlength="${maxlength}"` : ''} ${disabled ? 'disabled' : ''} />
    </div>
    ${hint ? `<p class="field-hint">${escapeHtml(hint)}</p>` : ''}
    <p class="field-error hidden" id="${id}-error" role="alert"></p>
  </div>`;
}

function moneyField({ id, label, currency = 'IRT', value = '', placeholder = '۰', hint = '', required = false, quickAmounts = null }) {
  const quick = quickAmounts
    ? `<div class="flex items-center gap-1.5 mt-2">${quickAmounts.map((q) => `<button type="button" class="quick-amount grow" data-quick="${q.minor}" data-target="${id}">${escapeHtml(q.label)}</button>`).join('')}</div>`
    : '';
  return `
  <div class="field">
    ${fieldLabel(label, { required, for: id })}
    <div class="input-wrap">
      <input id="${id}" name="${id}" type="text" class="input tabular-nums" placeholder="${escapeHtml(placeholder)}" value="${escapeHtml(value)}"
        inputmode="decimal" autocomplete="off" style="padding-left:70px" />
      <span class="money-unit">${escapeHtml(currencyUnitLabel(currency))}</span>
    </div>
    ${quick}
    ${hint ? `<p class="field-hint">${escapeHtml(hint)}</p>` : ''}
    <p class="field-error hidden" id="${id}-error" role="alert"></p>
  </div>`;
}

function selectField({ id, label, options, value = '', required = false, empty = null, hint = '' }) {
  const opts = [
    empty !== null ? `<option value="" ${value === '' ? 'selected' : ''}>${escapeHtml(empty)}</option>` : '',
    ...options.map((o) => `<option value="${escapeHtml(o.value)}" ${String(o.value) === String(value) ? 'selected' : ''}>${escapeHtml(o.label)}</option>`)
  ].join('');
  return `
  <div class="field">
    ${fieldLabel(label, { required, for: id })}
    <select id="${id}" name="${id}" class="select">${opts}</select>
    ${hint ? `<p class="field-hint">${escapeHtml(hint)}</p>` : ''}
    <p class="field-error hidden" id="${id}-error" role="alert"></p>
  </div>`;
}

function textareaField({ id, label, placeholder = '', value = '', hint = '', maxlength = 280 }) {
  return `
  <div class="field">
    ${fieldLabel(label, { for: id })}
    <textarea id="${id}" name="${id}" class="textarea" placeholder="${escapeHtml(placeholder)}" maxlength="${maxlength}">${escapeHtml(value)}</textarea>
    ${hint ? `<p class="field-hint">${escapeHtml(hint)}</p>` : ''}
    <p class="field-error hidden" id="${id}-error" role="alert"></p>
  </div>`;
}

/** تاریخ هوشمند — ورودی متنی jYYYY/jMM/jDD (یا ISO در تقویم میلادی) + دکمه امروز */
function dateField({ id, label, value, required = false, hint = '' }) {
  return `
  <div class="field">
    ${fieldLabel(label, { required, for: id })}
    <div class="flex items-center gap-1.5">
      <div class="input-wrap grow">
        <span class="lead-icon">${icon('calendar', 'icon-sm')}</span>
        <input id="${id}" name="${id}" type="text" class="input has-lead tabular-nums" inputmode="numeric" autocomplete="off" />
      </div>
      <button type="button" class="btn btn-glass btn-sm" data-today="${id}" style="height:44px">امروز</button>
    </div>
    ${hint ? `<p class="field-hint">${escapeHtml(hint)}</p>` : ''}
    <p class="field-error hidden" id="${id}-error" role="alert"></p>
  </div>`;
}

function segControl({ id, options, value }) {
  return `
  <div class="seg" id="${id}" role="tablist">
    ${options.map((o) => `<button type="button" class="seg-btn ${o.value === value ? 'active' : ''} ${o.cls || ''}" data-value="${escapeHtml(String(o.value))}" role="tab" aria-selected="${o.value === value}">${o.icon ? icon(o.icon, 'icon-sm') : ''}<span>${escapeHtml(o.label)}</span></button>`).join('')}
  </div>`;
}

/** نمایش خطای فیلد (PRD §6.5: خطا کنار فیلد) */
function showFieldError(root, fieldId, message) {
  const el = root.querySelector(`#${fieldId}-error`);
  const input = root.querySelector(`#${fieldId}`);
  if (el) {
    el.textContent = message || '';
    el.classList.toggle('hidden', !message);
    el.innerHTML = `${icon('alert-circle', 'icon-xs')}<span>${escapeHtml(message)}</span>`;
  }
  if (input) input.classList.toggle('invalid', !!message);
}
function clearFieldErrors(root) {
  root.querySelectorAll('.field-error').forEach((e) => { e.classList.add('hidden'); e.textContent = ''; });
  root.querySelectorAll('.input.invalid, .select.invalid').forEach((e) => e.classList.remove('invalid'));
}

/* ---------- حالت‌ها (ui-kit: Empty/Skeleton/Error) ---------- */
function emptyState({ icon: ic = 'inbox', title, message, actionHtml = '' }) {
  return `
  <div class="empty-state">
    <div class="empty-icon">${icon(ic, 'icon-lg')}</div>
    <h4 class="text-[15px/1.6] font-bold">${escapeHtml(title)}</h4>
    ${message ? `<p class="text-[12px/1.6] text-fg-muted" style="max-width:250px">${escapeHtml(message)}</p>` : ''}
    ${actionHtml}
  </div>`;
}

function errorState({ title = 'خطایی رخ داد', message, retryHtml = '' }) {
  return `
  <div class="empty-state">
    <div class="empty-icon" style="background:var(--danger-soft);color:var(--danger)">${icon('alert-triangle', 'icon-lg')}</div>
    <h4 class="text-[15px/1.6] font-bold">${escapeHtml(title)}</h4>
    <p class="text-[12px/1.6] text-fg-muted" style="max-width:260px">${escapeHtml(message || 'خطای ذخیره‌سازی یا پردازش رخ داد. دوباره تلاش کنید.')}</p>
    ${retryHtml}
  </div>`;
}

function skeletonList(n = 4) {
  return `<div class="flex flex-col gap-3">${Array.from({ length: n }, () => `
    <div class="card card-glass card-pad-sm">
      <div class="flex items-center gap-3">
        <div class="skeleton" style="width:36px;height:36px;border-radius:10px"></div>
        <div class="flex flex-col gap-1 grow">
          <div class="skeleton skeleton-line" style="width:45%"></div>
          <div class="skeleton skeleton-line" style="width:25%;height:9px"></div>
        </div>
      </div>
    </div>`).join('')}</div>`;
}

function skeletonDashboard() {
  return `<div class="flex flex-col gap-3">
    <div class="skeleton" style="height:120px;border-radius:22px"></div>
    <div class="grid grid-cols-2 gap-3">
      <div class="skeleton" style="height:74px;border-radius:16px"></div>
      <div class="skeleton" style="height:74px;border-radius:16px"></div>
    </div>
    <div class="skeleton" style="height:180px;border-radius:16px"></div>
  </div>`;
}

/* ---------- بج و برچسب وضعیت ---------- */
function badge(text, kind = 'neutral', ic = null) {
  return `<span class="badge badge-${kind}">${ic ? icon(ic, 'icon-xs') : ''}${escapeHtml(text)}</span>`;
}

/* ---------- نمایش مبلغ مطابق تنظیمات ---------- */
function moneyText(amountMinor, currency, opts = {}) {
  return escapeHtml(formatMoney(amountMinor, currency, { ...opts, ...fmtOpts() }).text);
}
function moneyNum(amountMinor, currency, opts = {}) {
  return escapeHtml(formatMoney(amountMinor, currency, { ...opts, ...fmtOpts(), withUnit: false }).num);
}
function baseCurrency() {
  return state.profile?.baseCurrency || 'IRT';
}

/* ---------- Enter → فیلد بعدی (PRD §6.5) ---------- */
function wireEnterNavigation(root) {
  const fields = [...root.querySelectorAll('.input, .select')];
  fields.forEach((f, i) => {
    f.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && i < fields.length - 1) {
        e.preventDefault();
        fields[i + 1].focus();
      }
    });
  });
}

/** دکمه‌های مقدار سریع و «امروز» و رفتار عمومی sheet */
function wireCommonBehaviors(root, { getDigitStyle }) {
  root.querySelectorAll('[data-quick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = root.querySelector(`#${btn.dataset.target}`);
      if (!target) return;
      const cur = parseNum(target.value);
      const add = Number(btn.dataset.quick);
      target.value = formatInputNumber((cur || 0) + add, getDigitStyle?.() === 'en');
      target.dispatchEvent(new Event('input', { bubbles: true }));
    });
  });
  root.querySelectorAll('[data-today]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = root.querySelector(`#${btn.dataset.today}`);
      if (target) target.dispatchEvent(new CustomEvent('set-today', { bubbles: true }));
    });
  });
}

function parseNum(v) {
  const s = String(v).replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٬,]/g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function formatInputNumber(n, en = false) {
  const s = groupTh(String(Math.round(n * 100) / 100));
  return en ? s : s.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[+d]);
}
function groupTh(s) {
  const [i, f] = s.split('.');
  const g = i.replace(/\B(?=(\d{3})+(?!\d))/g, '٬');
  return f ? `${g}٫${f}` : g;
}

/** اجرای عملیات با نمایش خطا (مدیریت در مرز سرویس، PRD §11.1) */
async function runAction(fn, { successMessage = null, errorMessage = null } = {}) {
  try {
    const result = await fn();
    if (successMessage) toast(successMessage, 'success');
    return { ok: true, result };
  } catch (err) {
    console.error('[action]', err);
    toast(errorMessage || err?.message || 'خطای غیرمنتظره رخ داد.', 'error', 4200);
    return { ok: false, error: err };
  }
}

  HM.Components = HM.Components || {};
  HM.Components.UI = HM.Components.UI || {};
  HM.Components.UI = { escapeHtml, overlaysRoot, toast, confirmDialog, infoDialog, openBottomSheet, closeBottomSheet, fieldLabel, textField, moneyField, selectField, textareaField, dateField, segControl, showFieldError, clearFieldErrors, emptyState, errorState, skeletonList, skeletonDashboard, badge, moneyText, moneyNum, baseCurrency, wireEnterNavigation, wireCommonBehaviors, formatInputNumber, runAction };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Components.UI;
})(typeof window !== 'undefined' ? window : globalThis);
