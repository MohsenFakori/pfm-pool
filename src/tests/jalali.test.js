// تست تقویم شمسی — لنگرهای تاریخی معروف + رفت‌وبرگشت + مرز ماه/سال
const { test, assert, assertEqual, assertThrows } = require('./framework.js');
const {
  toJalali, toGregorian, isJalaliLeapYear, jalaliMonthLength,
  monthKeyOfISO, isoToJalali, jalaliToISO, parseISO, todayISO,
  jalaliMonthRange, addJalaliMonths, monthsBetween, currentMonthKey, daysBetweenISO
} = require('../domain/jalali.js');

test('لنگر: ۲۲ بهمن ۱۳۵۷ = ۱۹۷۹-۰۲-۱۱', () => {
  assertEqual(toJalali(1979, 2, 11).jy, 1357);
  assertEqual(toJalali(1979, 2, 11).jm, 11);
  assertEqual(toJalali(1979, 2, 11).jd, 22);
});

test('لنگر: ۱ فروردین ۱۴۰۴ = ۲۰۲۵-۰۳-۲۱', () => {
  const g = toGregorian(1404, 1, 1);
  assertEqual(`${g.gy}-${g.gm}-${g.gd}`, '2025-3-21');
});

test('لنگر: ۱۴۰۳ کبیسه است، ۱۴۰۴ نیست', () => {
  assertEqual(isJalaliLeapYear(1403), true);
  assertEqual(isJalaliLeapYear(1404), false);
  assertEqual(jalaliMonthLength(1403, 12), 30);
  assertEqual(jalaliMonthLength(1404, 12), 29);
});

test('لنگر: اسفند ۱۳۰۴ کبیسه (۲۹ اسفند ۱۳۰۳ = ۲۱ مارس ۱۹۲۵)', () => {
  assertEqual(isJalaliLeapYear(1304), true);
  assertEqual(isJalaliLeapYear(1303), false);
  assertEqual(jalaliMonthLength(1304, 12), 30);
  assertEqual(jalaliToISO(1304, 1, 1), '1925-03-21');
});

test('لنگر: ۷ آذر ۱۴۰۴ = ۲۰۲۵-۱۱-۲۸ (امروز سند)', () => {
  const j = toJalali(2025, 11, 28);
  assertEqual(j.jy, 1404); assertEqual(j.jm, 9); assertEqual(j.jd, 7);
});

test('رفت‌وبرگشت شمسی↔میلادی روی ۲۰۰۰ روز پخش‌شده', () => {
  // از ۱۹۲۵ تا ۲۰۲۵ (کامل بودن چرخه‌های ۳۳ ساله)
  const base = new Date(1925, 0, 1).getTime();
  const end = new Date(2025, 11, 31).getTime();
  const step = (end - base) / 2000;
  for (let i = 0; i < 2000; i++) {
    const d = new Date(Math.floor(base + i * step));
    const gy = d.getFullYear(), gm = d.getMonth() + 1, gd = d.getDate();
    const j = toJalali(gy, gm, gd);
    const g = toGregorian(j.jy, j.jm, j.jd);
    if (g.gy !== gy || g.gm !== gm || g.gd !== gd) {
      throw new Error(`رفت‌وبرگشت خراب: ${gy}-${gm}-${gd} → ${j.jy}/${j.jm}/${j.jd} → ${g.gy}-${g.gm}-${g.gd}`);
    }
  }
});

test('کلید ماه ISO', () => {
  assertEqual(monthKeyOfISO('2025-11-28'), '1404-09');
  assertEqual(monthKeyOfISO('2025-03-21'), '1404-01');
  assertEqual(monthKeyOfISO('2025-03-20'), '1403-12');
  assertEqual(monthKeyOfISO('2026-01-01'), '1404-10');
});

test('بازه ماه شمسی: آذر ۱۴۰۴', () => {
  const r = jalaliMonthRange('1404-09');
  assertEqual(r.start, '2025-11-22');
  assertEqual(r.end, '2025-12-21');
});

test('بازه ماه: فروردین ۱۴۰۴ (۳۱ روز)', () => {
  const r = jalaliMonthRange('1404-01');
  assertEqual(daysBetweenISO(r.start, r.end), 30);
});

test('بازه ماه: اسفند کبیسه ۱۴۰۳ (۳۰ روز)', () => {
  const r = jalaliMonthRange('1403-12');
  assertEqual(daysBetweenISO(r.start, r.end), 29);
  assertEqual(r.start, '2025-02-19');
  assertEqual(r.end, '2025-03-20');
});

test('جابه‌جایی ماه (مرز سال)', () => {
  assertEqual(addJalaliMonths('1404-12', 1), '1405-01');
  assertEqual(addJalaliMonths('1405-01', -1), '1404-12');
  assertEqual(addJalaliMonths('1404-06', 7), '1405-01');
  assertEqual(addJalaliMonths('1404-01', -13), '1402-12');
});

test('فاصله ماه‌ها', () => {
  assertEqual(monthsBetween('1404-01', '1404-09'), 8);
  assertEqual(monthsBetween('1404-09', '1404-01'), -8);
  assertEqual(monthsBetween('1404-12', '1405-01'), 1);
});

test('ISO نامعتبر رد می‌شود', () => {
  assertEqual(parseISO('2025-02-30'), null);
  assertEqual(parseISO('2025-13-01'), null);
  assertEqual(parseISO('1404/09/07'), null);
  assertEqual(isoToJalali('not-a-date'), null);
});

test('امروز ISO با تاریخ دستگاه برابر است', () => {
  const d = new Date();
  assertEqual(todayISO(), `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
  assert(/^\d{4}-\d{2}$/.test(currentMonthKey()), 'کلید ماه باید jYYYY-jMM عددی باشد');
});

test('سال خارج از بازه الگوریتم → خطا', () => {
  assertThrows(() => toGregorian(3300, 1, 1));
  assertThrows(() => toGregorian(-100, 1, 1));
  assert(toGregorian(1100, 1, 1).gy > 0); // سال تاریخی معتبر در بازه
});

test('jalaliToISO رفت‌وبرگشت', () => {
  assertEqual(jalaliToISO(1404, 9, 7), '2025-11-28');
  assertEqual(jalaliToISO(1403, 12, 30), '2025-03-20');
  assertEqual(jalaliToISO(1404, 1, 1), '2025-03-21');
});
