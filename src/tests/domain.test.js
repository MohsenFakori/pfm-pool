// تست مربی، قالب Backup، اعتبارسنجی‌ها و فرمترها
const { test, assert, assertEqual, assertThrows } = require('./framework.js');
const { evaluateCoachRules, coachProgram } = require('../domain/coach-rules.js');
const { validateBackup, buildBackup, BACKUP_FORMAT } = require('../domain/backup-format.js');
const { formatMoney, formatPercent, toFaDigits, toEnDigits, formatDate, parseAmountInput, formatMonths } = require('../utils/formatters.js');
const { validateAmount, validateRangedPeriod, validateUsdRate, validateLiabilityAmounts } = require('../utils/validators.js');
const { monthKeyOfISO } = require('../domain/jalali.js');

/* ---------- مربی ---------- */
const coachInput = (over = {}) => ({
  pyramidEligible: true, pyramidStage: 3, emergencyMonths: 1.5,
  netCashflow: 1000000, debtRatio: 0.1, hasAnyIncome: true,
  hasOverallBudget: true, topExpenseCategory: 'خوراک', lastBackupAt: '2025-11-01',
  overdueGoals: [], incompleteItems: [], hasProductiveAssets: false,
  transactionsCount: 10, ...over
});

test('مربی: با پوشش < ۳ ماه اقدام اصلی ضربه‌گیر است', () => {
  const rs = evaluateCoachRules(coachInput());
  const primary = rs.find((r) => r.priority === 'primary');
  assert(primary.ruleId === 'COACH-02' || primary.ruleId === 'COACH-03');
  assert(rs[0].priority === 'primary');
});

test('مربی: داده ناقص → پیشنهاد COACH-01', () => {
  const rs = evaluateCoachRules(coachInput({ incompleteItems: [{ key: 'income', label: 'درآمد', link: '#/x' }] }));
  assert(rs.some((r) => r.ruleId === 'COACH-01'));
});

test('مربی: جریان منفی → COACH-04 با نام بزرگ‌ترین دسته', () => {
  const rs = evaluateCoachRules(coachInput({ netCashflow: -100, emergencyMonths: 3, pyramidStage: 4 }));
  const r = rs.find((x) => x.ruleId === 'COACH-04');
  assert(r && r.explanation.includes('خوراک'));
});

test('مربی: نسبت بدهی بالا → COACH-05', () => {
  const rs = evaluateCoachRules(coachInput({ debtRatio: 0.6 }));
  assert(rs.some((r) => r.ruleId === 'COACH-05'));
});

test('مربی: بدون Backup → COACH-08', () => {
  const rs = evaluateCoachRules(coachInput({ lastBackupAt: null }));
  assert(rs.some((r) => r.ruleId === 'COACH-08'));
});

test('مربی: امنیت مالی بدون دارایی مولد → COACH-09 اقدام اصلی', () => {
  const rs = evaluateCoachRules(coachInput({ pyramidStage: 4, emergencyMonths: 3.5, hasProductiveAssets: false }));
  assert(rs.some((r) => r.ruleId === 'COACH-09' && r.priority === 'primary'));
});

test('مربی: هدف عقب‌افتاده → COACH-10', () => {
  const rs = evaluateCoachRules(coachInput({ overdueGoals: [{ title: 'سفر' }] }));
  assert(rs.some((r) => r.ruleId === 'COACH-10' && r.explanation.includes('سفر')));
});

test('مربی: حداکثر یک اقدام primary', () => {
  const rs = evaluateCoachRules(coachInput({ netCashflow: -5, emergencyMonths: 0.2 }));
  assertEqual(rs.filter((r) => r.priority === 'primary').length, 1);
});

test('مربی: برنامه بازبینی هفتگی/ماهانه', () => {
  const prog = coachProgram(evaluateCoachRules(coachInput()));
  assert(prog.weekly.every((r) => r.cadence === 'weekly'));
  assert(prog.monthly.every((r) => r.cadence === 'monthly'));
});

/* ---------- Backup ---------- */
test('Backup: ساختار معتبر پاس و خلاصه می‌دهد', () => {
  const b = buildBackup({
    schemaVersion: 2, profile: { displayName: 'علی' }, appVersion: '1.0.0',
    stores: { profiles: [{ id: 'p1', displayName: 'علی', baseCurrency: 'IRR' }], accounts: [{}] }
  });
  const v = validateBackup(b);
  assert(v.ok, v.error);
  assertEqual(v.summary.displayName, 'علی');
  assertEqual(v.summary.counts.accounts, 1);
});

test('Backup: فرمت غلط رد', () => {
  const v = validateBackup({ format: 'other', version: 1, schemaVersion: 2, stores: { profiles: [{}] } });
  assert(!v.ok);
});

test('Backup: بدون پروفایل رد', () => {
  const v = validateBackup({ format: BACKUP_FORMAT, version: 1, schemaVersion: 2, stores: { profiles: [] } });
  assert(!v.ok);
});

test('Backup: schema نامعتبر رد', () => {
  const v = validateBackup({ format: BACKUP_FORMAT, version: 1, schemaVersion: 99, stores: { profiles: [{}] } });
  assert(!v.ok);
});

/* ---------- اعتبارسنجی ---------- */
test('اعتبارسنجی مبلغ: رشته فارسی با جداکننده', () => {
  assertEqual(validateAmount('۱۲٬۳۴۵', { currency: 'IRR' }), 12345);
  assertEqual(validateAmount('12,345', { currency: 'IRR' }), 12345);
});

test('اعتبارسنجی مبلغ: صفر/منفی/خالی رد', () => {
  assertThrows(() => validateAmount('0'));
  assertThrows(() => validateAmount('-5'));
  assertThrows(() => validateAmount(''));
  assertThrows(() => validateAmount(null));
});

test('اعتبارسنجی مبلغ دلار: سنت', () => {
  assertEqual(validateAmount('12.34', { currency: 'USD' }), 1234);
});

test('اعتبارسنجی بازه: عبور از مرز دو ماه شمسی رد (قاعده ۹.۶)', () => {
  // ۲۰ نوامبر = آخر آبان، ۲۵ نوامبر = آذر → مرز ماه
  assertThrows(() => validateRangedPeriod('2025-11-20', '2025-11-25', { monthKeyOfISO }), 'تفکیک');
});

test('اعتبارسنجی بازه: درون یک ماه قبول', () => {
  const r = validateRangedPeriod('2025-11-25', '2025-11-30', { monthKeyOfISO });
  assertEqual(r.monthKey, '1404-09');
});

test('اعتبارسنجی نرخ دلار', () => {
  assertThrows(() => validateUsdRate(0));
  assertThrows(() => validateUsdRate('abc'));
  assertThrows(() => validateUsdRate(-100));
  assertEqual(validateUsdRate('61250'), 61250);
});

test('اعتبارسنجی بدهی: پرداخت بیش از اصل رد', () => {
  assertThrows(() => validateLiabilityAmounts(1000, 1500));
  assertEqual(validateLiabilityAmounts(1000, 400), 600);
});

/* ---------- فرمترها ---------- */
test('فرمتر: ارقام فارسی/لاتین رفت‌وبرگشت', () => {
  assertEqual(toFaDigits('1404/09/07'), '۱۴۰۴/۰۹/۰۷');
  assertEqual(toEnDigits('۱۴۰۴/۰۹/۰۷'), '1404/09/07');
});

test('فرمتر مبلغ تومان با جداکننده هزارگان', () => {
  assertEqual(formatMoney(84500000, 'IRR').text, '۸۴٬۵۰۰٬۰۰۰ تومان');
  assertEqual(formatMoney(-2500000, 'IRR').num, '−۲٬۵۰۰٬۰۰۰');
  assertEqual(formatMoney(8500000, 'IRR', { sign: true }).num, '+۸٬۵۰۰٬۰۰۰');
});

test('فرمتر مبلغ دلار با سنت', () => {
  assertEqual(formatMoney(1234, 'USD').text, '۱۲٫۳۴ دلار');
  assertEqual(formatMoney(100, 'USD').text, '۱٫۰۰ دلار');
});

test('فرمتر: compact میلیون/میلیارد', () => {
  assertEqual(formatMoney(84500000, 'IRR', { compact: true }).num, '۸۴٫۵م');
  assertEqual(formatMoney(1500000000, 'IRR', { compact: true }).num, '۱٫۵ میلیارد');
});

test('فرمتر: null → «ثبت نشده» نه صفر (PRD §10.3)', () => {
  assertEqual(formatMoney(null, 'IRR'), 'ثبت نشده');
  assertEqual(formatMoney(null, 'IRR', { compact: true }), 'ثبت نشده');
});

test('فرمتر درصد و ماه', () => {
  assertEqual(formatPercent(0.123), '۱۲٪');
  assertEqual(formatMonths(2.5), '۲٫۵ ماه');
  assertEqual(formatPercent(null), '—');
});

test('فرمتر تاریخ شمسی', () => {
  assertEqual(formatDate('2025-11-28', { calendar: 'jalali', digitStyle: 'fa' }), '۷ آذر ۱۴۰۴');
  assertEqual(formatDate('2025-11-28', { calendar: 'jalali', digitStyle: 'en' }), '7 آذر 1404');
  assertEqual(formatDate('2025-11-28', { calendar: 'gregorian', digitStyle: 'fa', style: 'long' }), '۲۸ نوامبر ۲۰۲۵');
});

test('parseAmountInput: ورودی‌های واقعی', () => {
  assertEqual(parseAmountInput('۲۵۰۰۰۰'), 250000);
  assertEqual(parseAmountInput('25,000'), 25000);
  assertEqual(parseAmountInput('۱۲٫۵'), 12.5);
  assertEqual(parseAmountInput(''), null);
  assertEqual(parseAmountInput('abc'), null);
});
