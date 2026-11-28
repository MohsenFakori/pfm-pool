/* eslint-disable */
// domain/jalali.js — classic script (بدون ES Module)؛ namespace: HM.Domain.Jalali
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است

// تقویم شمسی (جلالی) — الگوریتم استاندارد jalaali (مبتنی بر Birashk/jalaali-js)
// تاریخ داده همیشه ISO (YYYY-MM-DD) محلی است؛ کلید ماه: jYYYY-jMM (PRD §6.6, ADR-006).
const div = (a, b) => Math.trunc(a / b);
const mod = (a, b) => a - Math.trunc(a / b) * b;

const BREAKS = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];

function jalCal(jy) {
  let bl = BREAKS.length;
  const gy = jy + 621;
  let leapJ = -14;
  let jp = BREAKS[0];
  let jm = 0, jump = 0;
  if (jy < jp || jy >= BREAKS[bl - 1]) throw new RangeError(`سال شمسی نامعتبر: ${jy}`);
  for (let i = 1; i < bl; i += 1) {
    jm = BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
    jp = jm;
  }
  let n = jy - jp;
  leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;
  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;
  if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
  let leap = mod(mod(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;
  return { leap, gy, march };
}

function g2d(gy, gm, gd) {
  let d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4) + div(153 * mod(gm + 9, 12) + 2, 5) + gd - 34840408;
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}

function d2g(jdn) {
  let j = 4 * jdn + 139361631;
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const gd = div(mod(i, 153), 5) + 1;
  const gm = mod(div(i, 153), 12) + 1;
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { gy, gm, gd };
}

/** میلادی → شمسی */
function toJalali(gy, gm, gd) {
  const jdn = g2d(gy, gm, gd);
  const gyy = d2g(jdn).gy;
  let jy = gyy - 621;
  const r = jalCal(jy);
  const jdn1f = g2d(gyy, 3, r.march);
  let k = jdn - jdn1f;
  if (k >= 0) {
    if (k <= 185) return { jy, jm: 1 + div(k, 31), jd: mod(k, 31) + 1 };
    k -= 186;
  } else {
    jy -= 1;
    k += 179;
    if (jalCal(jy).leap === 0) k += 1;
  }
  return { jy, jm: 7 + div(k, 30), jd: mod(k, 30) + 1 };
}

/** شمسی → میلادی */
function toGregorian(jy, jm, jd) {
  const r = jalCal(jy);
  return d2g(g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1);
}

function isJalaliLeapYear(jy) { return jalCal(jy).leap === 0; }

function jalaliMonthLength(jy, jm) {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isJalaliLeapYear(jy) ? 30 : 29;
}

const JALALI_MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
const GREGORIAN_MONTHS_FA = ['ژانویه', 'فوریه', 'مارس', 'آوریل', 'مه', 'ژوئن', 'ژوئیه', 'اوت', 'سپتامبر', 'اکتبر', 'نوامبر', 'دسامبر'];
const WEEKDAYS_FA = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'];

/* ---------- ISO helpers (منطقه زمانی محلی) ---------- */
const pad = (n) => String(n).padStart(2, '0');

function toISO(gy, gm, gd) { return `${gy}-${pad(gm)}-${pad(gd)}`; }

/** تاریخ امروز دستگاه به ISO */
function todayISO() {
  const d = new Date();
  return toISO(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

/** ISO → {gy, gm, gd} با اعتبارسنجی تاریخ واقعی */
function parseISO(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return null;
  const gy = +m[1], gm = +m[2], gd = +m[3];
  const dt = new Date(gy, gm - 1, gd);
  if (dt.getFullYear() !== gy || dt.getMonth() !== gm - 1 || dt.getDate() !== gd) return null;
  return { gy, gm, gd };
}

function isValidISO(iso) { return parseISO(iso) !== null; }

/** ISO → شمسی */
function isoToJalali(iso) {
  const p = parseISO(iso);
  if (!p) return null;
  return toJalali(p.gy, p.gm, p.gd);
}

/** شمسی → ISO */
function jalaliToISO(jy, jm, jd) {
  const g = toGregorian(jy, jm, jd);
  return toISO(g.gy, g.gm, g.gd);
}

/** کلید ماه شمسی: 'jYYYY-jMM' */
function monthKeyOf(jy, jm) { return `${String(jy).padStart(4, '0')}-${pad(jm)}`; }
function monthKeyOfISO(iso) {
  const j = isoToJalali(iso);
  return j ? monthKeyOf(j.jy, j.jm) : null;
}
function parseMonthKey(key) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(key || ''));
  if (!m) return null;
  const jy = +m[1], jm = +m[2];
  if (jm < 1 || jm > 12) return null;
  return { jy, jm };
}

/** بازه شمسی ماه [startISO, endISO] */
function jalaliMonthRange(monthKey) {
  const p = parseMonthKey(monthKey);
  if (!p) return null;
  const start = jalaliToISO(p.jy, p.jm, 1);
  const end = jalaliToISO(p.jy, p.jm, jalaliMonthLength(p.jy, p.jm));
  return { start, end, ...p };
}

/** ماه بعدی/قبلی */
function addJalaliMonths(monthKey, delta) {
  const p = parseMonthKey(monthKey);
  if (!p) return null;
  let total = p.jy * 12 + (p.jm - 1) + delta;
  const jy = Math.floor(total / 12);
  const jm = total - jy * 12 + 1;
  return monthKeyOf(jy, jm);
}

/** مقایسه دو کلید ماه */
function compareMonthKeys(a, b) { return a < b ? -1 : a > b ? 1 : 0; }

/** فاصله ماه‌ها (b - a) */
function monthsBetween(a, b) {
  const pa = parseMonthKey(a), pb = parseMonthKey(b);
  if (!pa || !pb) return null;
  return (pb.jy - pa.jy) * 12 + (pb.jm - pa.jm);
}

/** ماه جاری (بر اساس امروز دستگاه) */
function currentMonthKey() { return monthKeyOfISO(todayISO()); }

/** تعداد روزهای سپری‌شده از ماه جاری (برای تشخیص ماه کامل) */
function daysIntoMonth() {
  const j = isoToJalali(todayISO());
  return j.jd;
}

/** ISO به Date محلی (بدون جابه‌جایی UTC) */
function isoToLocalDate(iso) {
  const p = parseISO(iso);
  return p ? new Date(p.gy, p.gm - 1, p.gd) : null;
}

/** فاصله روز بین دو ISO */
function daysBetweenISO(a, b) {
  const da = isoToLocalDate(a), db = isoToLocalDate(b);
  if (!da || !db) return null;
  return Math.round((db - da) / 86400000);
}

/** امروز/دیروز/روزها پیش — برچسب نسبی */
function relativeDayLabel(iso) {
  const d = daysBetweenISO(iso, todayISO());
  if (d === null) return '';
  if (d === 0) return 'امروز';
  if (d === 1) return 'دیروز';
  if (d > 1 && d < 7) return `${d} روز پیش`;
  return null; // فرمت کامل توسط فرمتر
}

  HM.Domain = HM.Domain || {};
  HM.Domain.Jalali = HM.Domain.Jalali || {};
  HM.Domain.Jalali = { toJalali, toGregorian, isJalaliLeapYear, jalaliMonthLength, JALALI_MONTHS, GREGORIAN_MONTHS_FA, WEEKDAYS_FA, toISO, todayISO, parseISO, isValidISO, isoToJalali, jalaliToISO, monthKeyOf, monthKeyOfISO, parseMonthKey, jalaliMonthRange, addJalaliMonths, compareMonthKeys, monthsBetween, currentMonthKey, daysIntoMonth, isoToLocalDate, daysBetweenISO, relativeDayLabel };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Domain.Jalali;
})(typeof window !== 'undefined' ? window : globalThis);
