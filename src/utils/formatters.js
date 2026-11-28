/* eslint-disable */
// utils/formatters.js — classic script (بدون ES Module)؛ namespace: HM.Utils.Formatters
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../domain/money.js');
    require('../domain/jalali.js');
  }
  const { CURRENCIES, minorToMajor } = HM.Domain.Money;
  const { JALALI_MONTHS, GREGORIAN_MONTHS_FA, isoToJalali, toJalali, parseISO, relativeDayLabel, monthKeyOf } = HM.Domain.Jalali;

// فرمترها — نمایش فقط این‌جاست؛ مدل همیشه عدد صحیح و ISO می‌ماند (PRD §6.6)


const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

function toFaDigits(value) {
  return String(value).replace(/\d/g, (d) => FA_DIGITS[+d]);
}
function toEnDigits(value) {
  return String(value).replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)));
}

function digitsOf(str, style) { return style === 'en' ? toEnDigits(str) : toFaDigits(str); }
function decimalSep(style) { return style === 'en' ? '.' : '٫'; }

/* ---------- مبلغ ---------- */
function groupThousands(intStr) {
  return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, '٬');
}

/** فرمت مبلغ: amountMinor + currency → رشته نمایش
 * opts: { digitStyle='fa', withUnit=true, sign=false, compact=false } */
function formatMoney(amountMinor, currency, opts = {}) {
  if (amountMinor == null) return 'ثبت نشده';
  const { digitStyle = 'fa', withUnit = true, sign = false, compact = false } = opts;
  const cur = CURRENCIES[currency] || { faName: currency, decimals: 0 };
  const major = minorToMajor(amountMinor, currency);
  const neg = major < 0;
  const abs = Math.abs(major);
  let body;
  if (compact && abs >= 1e9) {
    body = trimNum(abs / 1e9, digitStyle) + ' میلیارد';
  } else if (compact && abs >= 1e6) {
    body = trimNum(abs / 1e6, digitStyle) + 'م';
  } else if (cur.decimals > 0) {
    const fixed = abs.toFixed(cur.decimals);
    const [i, f] = fixed.split('.');
    body = `${groupThousands(i)}${decimalSep(digitStyle)}${f}`;
  } else {
    body = groupThousands(String(Math.round(abs)));
  }
  const s = `${neg ? '−' : sign && !neg ? '+' : ''}${digitsOf(body, digitStyle)}`;
  const unit = withUnit ? (currency === 'IRR' ? ' تومان' : ' دلار') : '';
  return { text: s + unit, num: s, unit: currency === 'IRR' ? 'تومان' : 'دلار' };
}

/** فقط عدد فرمت‌شده (برای span جدا از واحد) */
function formatMoneyNum(amountMinor, currency, opts = {}) {
  return formatMoney(amountMinor, currency, { ...opts, withUnit: false }).num;
}

function trimNum(v, style = 'fa') {
  return String(Math.round(v * 100) / 100).replace('.', decimalSep(style));
}

/** نمایش مبلغ با معادل ارز پایه (وقتی ارز رکورد ≠ پایه) */
function formatMoneyWithBase(amountMinor, currency, baseAmountMinor, baseCurrency, opts = {}) {
  const main = formatMoney(amountMinor, currency, opts).text;
  if (currency === baseCurrency || baseAmountMinor == null) return { text: main, baseText: null };
  const base = formatMoney(baseAmountMinor, baseCurrency, { ...opts, withUnit: true }).text;
  return { text: main, baseText: `≈ ${base}` };
}

/* ---------- درصد و عدد ---------- */
function formatPercent(ratio, { digitStyle = 'fa', digits = 0 } = {}) {
  if (ratio == null || !Number.isFinite(ratio)) return '—';
  const v = (ratio * 100).toFixed(digits);
  return digitsOf(v, digitStyle) + '٪';
}
function formatNumber(n, { digitStyle = 'fa' } = {}) {
  if (n == null || !Number.isFinite(n)) return '—';
  return digitsOf(groupThousands(String(Math.round(n))), digitStyle);
}
function formatMonths(months, { digitStyle = 'fa' } = {}) {
  if (months == null) return '—';
  const v = Math.round(months * 10) / 10;
  return `${digitsOf(String(v).replace('.', decimalSep(digitStyle)), digitStyle)} ماه`;
}

/* ---------- تاریخ ---------- */
function formatDate(iso, { calendar = 'jalali', digitStyle = 'fa', style = 'long' } = {}) {
  const p = parseISO(iso);
  if (!p) return '—';
  if (calendar === 'jalali') {
    const j = toJalali(p.gy, p.gm, p.gd);
    if (style === 'long') return `${digitsOf(j.jd, digitStyle)} ${JALALI_MONTHS[j.jm - 1]} ${digitsOf(j.jy, digitStyle)}`;
    if (style === 'short') return digitsOf(`${j.jy}/${String(j.jm).padStart(2, '0')}/${String(j.jd).padStart(2, '0')}`, digitStyle);
    if (style === 'monthYear') return `${JALALI_MONTHS[j.jm - 1]} ${digitsOf(j.jy, digitStyle)}`;
    if (style === 'dayMonth') return `${digitsOf(j.jd, digitStyle)} ${JALALI_MONTHS[j.jm - 1]}`;
  }
  if (style === 'long') return `${digitsOf(p.gd, digitStyle)} ${GREGORIAN_MONTHS_FA[p.gm - 1]} ${digitsOf(p.gy, digitStyle)}`;
  if (style === 'short') return digitsOf(`${p.gy}-${String(p.gm).padStart(2, '0')}-${String(p.gd).padStart(2, '0')}`, digitStyle);
  if (style === 'monthYear') return `${GREGORIAN_MONTHS_FA[p.gm - 1]} ${digitsOf(p.gy, digitStyle)}`;
  if (style === 'dayMonth') return `${digitsOf(p.gd, digitStyle)} ${GREGORIAN_MONTHS_FA[p.gm - 1]}`;
  return iso;
}

/** برچسب تاریخ تراکنش: امروز/دیروز/… وگرنه تاریخ کامل */
function formatRelativeDate(iso, opts = {}) {
  const rel = relativeDayLabel(iso);
  if (rel) return rel;
  return formatDate(iso, opts);
}

/** نام ماه شمسی از monthKey */
function monthKeyLabel(monthKey, { digitStyle = 'fa' } = {}) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(monthKey || ''));
  if (!m) return '—';
  return `${JALALI_MONTHS[+m[2] - 1]} ${digitsOf(m[1], digitStyle)}`;
}

/** تاریخ و زمان ISO کامل (createdAt) → نمایش خلاصه */
function formatDateTime(isoDateTime, opts = {}) {
  if (!isoDateTime) return '—';
  const d = new Date(isoDateTime);
  if (Number.isNaN(d.getTime())) return '—';
  const date = formatDate(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, opts);
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return `${date} · ${digitsOf(time, opts.digitStyle || 'fa')}`;
}

/** برچسب واحد کوچک ارز برای فرم‌ها */
function currencyUnitLabel(currency) {
  return currency === 'IRR' ? 'تومان' : 'دلار';
}

/** فرمت مبلغ در ورودی‌های عددی (بدون جداکننده) */
function parseAmountInput(raw) {
  if (raw == null) return null;
  let s = String(raw).trim();
  s = s.replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d))); // ارقام فارسی → لاتین
  s = s.replace(/[٬,\s]/g, '');                                   // جداکننده هزارگان
  s = s.replace(/٫/g, '.');                                       // ممیز فارسی
  if (s === '' || s === '-') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

  HM.Utils = HM.Utils || {};
  HM.Utils.Formatters = HM.Utils.Formatters || {};
  HM.Utils.Formatters = { toFaDigits, toEnDigits, formatMoney, formatMoneyNum, formatMoneyWithBase, formatPercent, formatNumber, formatMonths, formatDate, formatRelativeDate, monthKeyLabel, formatDateTime, currencyUnitLabel, parseAmountInput };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Utils.Formatters;
})(typeof window !== 'undefined' ? window : globalThis);
