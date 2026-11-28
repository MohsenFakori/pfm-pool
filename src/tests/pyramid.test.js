// تست موتور هرم (PRD §10.10) — Gate داده ناکافی، مراحل، آستانه‌ها
const { test, assert, assertEqual } = require('./framework.js');
const { assessPyramid, PYRAMID_STAGES, PYRAMID_THRESHOLDS } = require('../domain/pyramid-rules.js');

const fullInput = (over = {}) => ({
  hasIncomeData: true, avgMonthlyIncome: 10000000,
  hasExpenseData: true, avgMonthlyExpense: 7000000,
  hasDebtData: true, totalDebt: 0,
  hasAssetsData: true, totalAssets: 50000000,
  hasEmergencyData: true, emergencyMonths: 3,
  hasCashflowData: true, netCashflow: 3000000,
  productiveAssetsMinor: 10000000,
  investmentIncomeAvg: null,
  debtRatio: 0, netWorth: 50000000,
  ...over
});

test('شش مرحله تعریف شده و نام‌دار', () => {
  assertEqual(PYRAMID_STAGES.length, 6);
  assertEqual(PYRAMID_STAGES[0].name, 'بی‌درآمدی');
  assertEqual(PYRAMID_STAGES[3].name, 'امنیت مالی');
  assertEqual(PYRAMID_STAGES[5].name, 'آزادی مالی');
});

test('داده ناکافی → unknown و بدون اعلام مرحله (شرط اصلی)', () => {
  const r = assessPyramid(fullInput({ hasEmergencyData: false, emergencyMonths: null }));
  assertEqual(r.isEligible, false);
  assertEqual(r.stage, 'unknown');
  assert(r.missingData.some((m) => m.key === 'emergency'));
});

test('داده ناکافی: نبود درآمد و جریان → دو مورد ناقص', () => {
  const r = assessPyramid(fullInput({ hasIncomeData: false, avgMonthlyIncome: null, hasCashflowData: false, netCashflow: null }));
  assertEqual(r.isEligible, false);
  assertEqual(r.missingData.length, 2);
});

test('درآمد صفر → مرحله ۱ (بی‌درآمدی)', () => {
  const r = assessPyramid(fullInput({ avgMonthlyIncome: 0 }));
  assertEqual(r.isEligible, true);
  assertEqual(r.stage, 1);
});

test('جریان منفی → مرحله ۲ (بدهکاری)', () => {
  const r = assessPyramid(fullInput({ netCashflow: -500000, totalDebt: 0, debtRatio: 0, netWorth: 50000000 }));
  assertEqual(r.stage, 2);
});

test('نسبت بدهی ≥ ۵۰٪ → مرحله ۲ حتی با پوشش ۳ ماه', () => {
  const r = assessPyramid(fullInput({ totalDebt: 80000000, debtRatio: 0.67, emergencyMonths: 3 }));
  assertEqual(r.stage, 2);
  assert(r.reasons.some((x) => String(x).includes('بدهی')));
});

test('ارزش خالص منفی → مرحله ۲', () => {
  const r = assessPyramid(fullInput({ netWorth: -10000000, totalAssets: 5000000, totalDebt: 15000000, debtRatio: 0.1 }));
  assertEqual(r.stage, 2);
});

test('جریان مثبت + پوشش < ۳ ماه → مرحله ۳ (توانایی مالی)', () => {
  const r = assessPyramid(fullInput({ emergencyMonths: 1.5 }));
  assertEqual(r.stage, 3);
});

test('پوشش ۳ ماه + جریان مثبت + بدهی کم → مرحله ۴ (امنیت مالی)', () => {
  const r = assessPyramid(fullInput({ emergencyMonths: 3 }));
  assertEqual(r.stage, 4);
});

test('پوشش ۳ ماه اما جریان منفی → مرحله ۲ (فشار بر جریان، گیت عبور نمی‌کند)', () => {
  const r = assessPyramid(fullInput({ emergencyMonths: 4, netCashflow: -1 }));
  assertEqual(r.stage, 2);
  assert(r.reasons.some((x) => String(x).includes('جریان نقدی')));
});

test('پوشش ۶ ماه + دارایی مولد + جریان مثبت → مرحله ۵ (انباشت)', () => {
  const r = assessPyramid(fullInput({ emergencyMonths: 6.5 }));
  assertEqual(r.stage, 5);
});

test('مرحله ۵ بدون دارایی مولد → نمی‌گیرد (می‌ماند ۴)', () => {
  const r = assessPyramid(fullInput({ emergencyMonths: 6.5, productiveAssetsMinor: 0 }));
  assertEqual(r.stage, 4);
});

test('درآمد دارایی ≥ هزینه → مرحله ۶ (آزادی مالی)', () => {
  const r = assessPyramid(fullInput({ investmentIncomeAvg: 7000000, emergencyMonths: 6.5 }));
  assertEqual(r.stage, 6);
});

test('درآمد دارایی < هزینه → آزادی نمی‌گیرد', () => {
  const r = assessPyramid(fullInput({ investmentIncomeAvg: 6900000, emergencyMonths: 6.5 }));
  assertEqual(r.stage, 5);
});

test('آستانه‌ها و نسخه در خروجی ثبت می‌شوند', () => {
  const r = assessPyramid(fullInput());
  assertEqual(r.ruleSetVersion, 1);
  assertEqual(r.thresholds.emergencyBaseMonths, 3);
  assertEqual(r.thresholds.emergencyExtendedMonths, 6);
});

test('شرایط مرحله بعد ارائه می‌شود', () => {
  const r = assessPyramid(fullInput({ emergencyMonths: 1.5 }));
  assertEqual(r.stage, 3);
  assert(r.nextStageRequirements.some((x) => String(x).includes('۳ ماه')));
});

test('توضیح همیشه موجود است (شفافیت)', () => {
  const r = assessPyramid(fullInput());
  assert(typeof r.explanation === 'string' && r.explanation.length > 10);
});
