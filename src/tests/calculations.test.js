// تست محاسبات دامنه — ارزش خالص، جریان، تخصیص، بودجه (پوشش «خطاهای ممنوع» PRD §9.10)
const { test, assert, assertEqual } = require('./framework.js');
const {
  netWorthBreakdown, cashFlowTotals, monthlyTotals, monthlyAverages,
  categoryBreakdown, emergencyFundAvailability, emergencyCoverageMonths,
  allocationSummaryForSource, budgetStatus, debtToAnnualIncomeRatio, liquidSources
} = require('../domain/calculations.js');

const acc = (id, balance, currency = 'IRR', isActive = true) => ({
  id, name: id, currency, isActive, currentBalanceMinor: balance, openingBalanceMinor: null
});
const asset = (id, value, opts = {}) => ({
  id, name: id, assetType: 'gold', liquidity: 'high', currency: 'IRR',
  isActive: true, currentValueMinor: value, ...opts
});
const liab = (id, outstanding, status = 'active') => ({
  id, title: id, originalAmountMinor: outstanding, outstandingAmountMinor: outstanding,
  currency: 'IRR', status, paidAmountMinor: 0
});
const tx = (id, type, base, monthKey, cat = 'c1', opts = {}) => ({
  id, type, amountMinor: base, baseAmountMinor: base, currency: 'IRR',
  monthKey, categoryId: cat, effectiveDate: '2025-11-01', ...opts
});

test('ارزش خالص: جمع حساب + دارایی − بدهی', () => {
  const r = netWorthBreakdown({
    accounts: [acc('a1', 5000000), acc('a2', 3000000)],
    assets: [asset('s1', 20000000)],
    liabilities: [liab('l1', 8000000)]
  });
  assertEqual(r.assetsMinor, 28000000);
  assertEqual(r.liabilitiesMinor, 8000000);
  assertEqual(r.netWorthMinor, 20000000);
});

test('ارزش خالص: دارایی «account» (آینه حساب) دوباره‌شماری نمی‌شود', () => {
  const r = netWorthBreakdown({
    accounts: [acc('a1', 5000000)],
    assets: [asset('s1', 5000000, { assetType: 'account', accountId: 'a1' })]
  });
  assertEqual(r.assetsMinor, 5000000);
  assertEqual(r.mirrorsExcluded, 1);
});

test('ارزش خالص: دارایی نقد (وجه فیزیکی) بدون حساب شمرده می‌شود', () => {
  const r = netWorthBreakdown({
    accounts: [],
    assets: [asset('s1', 2000000, { assetType: 'cash' })]
  });
  assertEqual(r.assetsMinor, 2000000);
});

test('ارزش خالص: بدهی archived با مانده مثبت لحاظ، settled و forgiven حذف', () => {
  const r = netWorthBreakdown({
    liabilities: [
      liab('l1', 5000000, 'archived'),
      liab('l2', 3000000, 'settled'),
      liab('l3', 2000000, 'forgiven')
    ]
  });
  assertEqual(r.liabilitiesMinor, 5000000);
});

test('ارزش خالص: حساب با موجودی null و بدون opening → حذف و unvalued', () => {
  const a = acc('a1', null); a.openingBalanceMinor = null;
  const r = netWorthBreakdown({ accounts: [a], assets: [] });
  assertEqual(r.assetsMinor, 0);
  assertEqual(r.unvalued.length, 0); // نه صفر، نه شمرده — نامشخص
});

test('ارزش خالص: دارایی دلاری با نرخ → معادل؛ بدون نرخ → unvalued', () => {
  const r1 = netWorthBreakdown({
    baseCurrency: 'IRR',
    assets: [asset('s1', 10000, { currency: 'USD' })], // ۱۰۰ دلار
    usdRateToman: 60000
  });
  assertEqual(r1.assetsMinor, 6000000);
  const r2 = netWorthBreakdown({
    baseCurrency: 'IRR',
    assets: [asset('s1', 10000, { currency: 'USD' })],
    usdRateToman: null
  });
  assertEqual(r2.assetsMinor, 0);
  assertEqual(r2.unvalued.length, 1);
});

test('ارزش خالص: ارز ثالث → unvalued و خارج از مجموع', () => {
  const r = netWorthBreakdown({
    baseCurrency: 'IRR',
    assets: [asset('s1', 5000, { currency: 'EUR' })]
  });
  assertEqual(r.assetsMinor, 0);
  assertEqual(r.unvalued.length, 1);
});

test('جریان نقدی: تراکنش بدون baseAmount حذف و شمرده می‌شود (unvalued)', () => {
  const r = cashFlowTotals([
    tx('t1', 'income', 1000000, '1404-09'),
    tx('t2', 'expense', 400000, '1404-09'),
    { ...tx('t3', 'expense', 100000, '1404-09'), baseAmountMinor: null }
  ]);
  assertEqual(r.income, 1000000);
  assertEqual(r.expense, 400000);
  assertEqual(r.unvaluedCount, 1);
});

test('جریان خالص ماهانه با کلید ماه', () => {
  const r = monthlyTotals([
    tx('t1', 'income', 1000000, '1404-09'),
    tx('t2', 'expense', 400000, '1404-09'),
    tx('t3', 'income', 100000, '1404-08')
  ], '1404-09');
  assertEqual(r.income, 1000000);
  assertEqual(r.expense, 400000);
  assertEqual(r.net, 600000);
});

test('میانگین ماهانه: ماه جاری ناقص کنار گذاشته می‌شود (قاعده ۹.۷)', () => {
  const r = monthlyAverages([
    tx('t1', 'income', 1000000, '1404-09'),
    tx('t2', 'expense', 400000, '1404-09'),
    tx('t3', 'income', 300000, '1404-08'),
    tx('t4', 'expense', 600000, '1404-08')
  ], { currentMonthKey: '1404-09' });
  assertEqual(r.monthsCount, 1);
  assertEqual(r.incomeAvg, 300000);
  assertEqual(r.expenseAvg, 600000);
});

test('میانگین ماهانه: بدون ماه کامل → null (برآورد onboarding جایگزین می‌شود)', () => {
  const r = monthlyAverages([tx('t1', 'income', 100, '1404-09')], { currentMonthKey: '1404-09' });
  assertEqual(r.monthsCount, 0);
  assertEqual(r.expenseAvg, null);
});

test('تفکیک دسته‌ای هزینه با درصد', () => {
  const cats = [{ id: 'c1', name: 'خوراک', icon: 'utensils' }, { id: 'c2', name: 'حمل‌ونقل', icon: 'bus' }];
  const r = categoryBreakdown([
    tx('t1', 'expense', 300000, '1404-09', 'c1'),
    tx('t2', 'expense', 100000, '1404-09', 'c2'),
    tx('t3', 'income', 500000, '1404-09', 'c1')
  ], { monthKey: '1404-09', type: 'expense', categories: cats });
  assertEqual(r.total, 400000);
  assertEqual(r.rows[0].name, 'خوراک');
  assert(Math.abs(r.rows[0].pct - 0.75) < 1e-9);
});

test('نقدشونده: ملک/خودرو منبع ضربه‌گیر نیستند', () => {
  const sources = liquidSources({
    accounts: [acc('a1', 5000000)],
    assets: [
      asset('s1', 100000000, { assetType: 'realestate', liquidity: 'low' }),
      asset('s2', 20000000, { assetType: 'gold', liquidity: 'high' })
    ]
  });
  assertEqual(sources.length, 2);
});

test('ضربه‌گیر: تخصیص به اهداف دیگر از در دسترس کم می‌کند، تخصیص به خود ضربه‌گیر نه', () => {
  const r = emergencyFundAvailability({
    accounts: [acc('a1', 10000000)],
    assets: [],
    allocations: [
      { sourceType: 'account', sourceId: 'a1', goalId: 'g_emergency', allocatedAmountMinor: 4000000, isActive: true },
      { sourceType: 'account', sourceId: 'a1', goalId: 'g_travel', allocatedAmountMinor: 2000000, isActive: true }
    ],
    emergencyGoalId: 'g_emergency'
  });
  assertEqual(r.total, 10000000);
  assertEqual(r.allocatedToEmergency, 4000000);
  assertEqual(r.allocatedToOthers, 2000000);
  assertEqual(r.available, 8000000);
});

test('ضربه‌گیر: تخصیص غیرفعال بی‌اثر', () => {
  const r = emergencyFundAvailability({
    accounts: [acc('a1', 10000000)],
    assets: [],
    allocations: [{ sourceType: 'account', sourceId: 'a1', goalId: 'g1', allocatedAmountMinor: 5000000, isActive: false }],
    emergencyGoalId: 'g_emergency'
  });
  assertEqual(r.available, 10000000);
});

test('پوشش ضربه‌گیر بر حسب ماه', () => {
  assertEqual(emergencyCoverageMonths(9000000, 3000000), 3);
  assertEqual(emergencyCoverageMonths(1000000, 3000000), 1 / 3);
  assertEqual(emergencyCoverageMonths(9000000, null), null);
  assertEqual(emergencyCoverageMonths(9000000, 0), null);
});

test('تخصیص: جمع فعال، آزاد و پرچم بیش‌ازموجودی', () => {
  const s = allocationSummaryForSource(
    [
      { sourceType: 'account', sourceId: 'a1', allocatedAmountMinor: 300, isActive: true },
      { sourceType: 'account', sourceId: 'a1', allocatedAmountMinor: 500, isActive: true },
      { sourceType: 'account', sourceId: 'a1', allocatedAmountMinor: 999, isActive: false }
    ],
    { sourceType: 'account', sourceId: 'a1', valueMinor: 700 }
  );
  assertEqual(s.allocated, 800);
  assertEqual(s.free, 0);
  assertEqual(s.over, true);
});

test('بودجه: سطح‌های ok/warning/over', () => {
  assertEqual(budgetStatus({ plannedAmountMinor: 100000, spentMinor: 50000 }).level, 'ok');
  assertEqual(budgetStatus({ plannedAmountMinor: 100000, spentMinor: 85000 }).level, 'warning');
  assertEqual(budgetStatus({ plannedAmountMinor: 100000, spentMinor: 120000 }).level, 'over');
  assertEqual(budgetStatus({ plannedAmountMinor: 100000, spentMinor: 120000 }).remaining, -20000);
  const withCarry = budgetStatus({ plannedAmountMinor: 100000, carryForwardAmountMinor: 30000, spentMinor: 100000 });
  assertEqual(withCarry.cap, 130000);
  assertEqual(withCarry.level, 'ok');
  assertEqual(withCarry.remaining, 30000);
});

test('نسبت بدهی به درآمد سالانه', () => {
  assertEqual(debtToAnnualIncomeRatio(6000000, 1000000), 0.5);
  assertEqual(debtToAnnualIncomeRatio(6000000, 0), null);
  assertEqual(debtToAnnualIncomeRatio(null, 1000000), null);
});
