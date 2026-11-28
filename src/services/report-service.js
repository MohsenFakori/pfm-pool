/* eslint-disable */
// services/report-service.js — classic script (بدون ES Module)؛ namespace: HM.Services.Report
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../domain/calculations.js');
    require('../domain/jalali.js');
    require('./account-service.js');
    require('./asset-service.js');
    require('./liability-service.js');
    require('./transaction-service.js');
    require('./category-service.js');
    require('./goal-service.js');
    require('./profile-service.js');
    require('./rate-service.js');
    require('./snapshot-service.js');
    require('./budget-service.js');
  }
  const { netWorthBreakdown, cashFlowTotals, monthlyTotals, monthlyAverages, categoryBreakdown, monthsWithData } = HM.Domain.Calcs;
  const { currentMonthKey, addJalaliMonths, jalaliMonthRange, compareMonthKeys, todayISO, isoToLocalDate, daysBetweenISO } = HM.Domain.Jalali;
  const { listAccounts } = HM.Services.Account;
  const { listAssets } = HM.Services.Asset;
  const { listLiabilities } = HM.Services.Liability;
  const { listTransactions } = HM.Services.Transaction;
  const { listCategories } = HM.Services.Category;
  const { listGoals, goalProgress, emergencyFundStatus } = HM.Services.Goal;
  const { getProfile, getInitialAssessment } = HM.Services.Profile;
  const { getCurrentRate } = HM.Services.Rate;
  const { snapshotTrends } = HM.Services.Snapshot;
  const { budgetStatusForMonth } = HM.Services.Budget;

// سرویس گزارش‌ها (فاز ۱۰) — خلاصه، ماهانه، هفتگی، تحلیل ساده












/** خلاصه وضعیت: درآمد/هزینه ماه، دارایی، بدهی، ارزش خالص، ضربه‌گیر */
async function summary() {
  const profile = await getProfile();
  const base = profile?.baseCurrency || 'IRR';
  const rate = (await getCurrentRate())?.rate ?? null;
  const monthKey = currentMonthKey();

  const accounts = await listAccounts({ activeOnly: true });
  const assets = await listAssets({ activeOnly: true });
  const liabilities = await listLiabilities({});
  const transactions = await listTransactions({});
  const monthTotals = monthlyTotals(transactions, monthKey);
  const nw = netWorthBreakdown({ accounts, assets, liabilities, baseCurrency: base, usdRateToman: rate });
  const emergency = await emergencyFundStatus();
  const averages = monthlyAverages(transactions, { currentMonthKey: monthKey });
  const estimate = await getInitialAssessment();

  return {
    monthKey, base, rate,
    monthTotals,
    netWorth: nw,
    emergency,
    averages,
    estimate,
    totals: cashFlowTotals(transactions),
    counts: { accounts: accounts.length, assets: assets.length, liabilities: liabilities.length, transactions: transactions.filter((t) => !t.archivedAt).length }
  };
}

/** گزارش ماهانه کامل‌تر (PRD §10.12) */
async function monthlyReport(monthKey = currentMonthKey()) {
  const range = jalaliMonthRange(monthKey);
  const transactions = await listTransactions({ monthKey });
  const totals = cashFlowTotals(transactions);
  const cats = await listCategories({});
  const expenseBreakdown = categoryBreakdown(transactions, { monthKey, type: 'expense', categories: cats });
  const incomeBreakdown = categoryBreakdown(transactions, { monthKey, type: 'income', categories: cats });
  const budget = await budgetStatusForMonth(monthKey);
  const goals = await listGoals({});
  const goalStates = [];
  for (const g of goals.filter((x) => ['active', 'completed'].includes(x.status))) {
    goalStates.push({ goal: g, progress: await goalProgress(g) });
  }
  const emergency = await emergencyFundStatus();

  // تحلیل: هزینه غیرعادی قاعدی (تک‌مصرف > ۲× میانگین همان دسته در ماه‌های قبل)
  const prevTransactions = (await listTransactions({})).filter((t) => compareMonthKeys(t.monthKey, monthKey) < 0 && t.type === 'expense');
  const prevAvgByCat = new Map();
  for (const t of prevTransactions) {
    const cur = prevAvgByCat.get(t.categoryId) || { sum: 0, n: 0 };
    cur.sum += t.baseAmountMinor || 0;
    cur.n += 1;
    prevAvgByCat.set(t.categoryId, cur);
  }
  const unusual = transactions
    .filter((t) => t.type === 'expense' && t.baseAmountMinor != null)
    .map((t) => {
      const avg = prevAvgByCat.get(t.categoryId);
      if (!avg || avg.n === 0) return null;
      const mean = avg.sum / avg.n;
      if (mean > 0 && t.baseAmountMinor >= 2 * mean) {
        return { tx: t, mean, catName: cats.find((c) => c.id === t.categoryId)?.name || '—' };
      }
      return null;
    })
    .filter(Boolean)
    .sort((a, b) => b.tx.baseAmountMinor - a.tx.baseAmountMinor)
    .slice(0, 5);

  // روزهای بدون ثبت در ماه
  const daysWithTx = new Set(transactions.map((t) => t.effectiveDate));
  const daysInMonth = daysBetweenISO(range.start, range.end) + 1;
  const today = todayISO();
  const daysElapsed = Math.min(Math.max(daysBetweenISO(range.start, today) + 1, 1), daysInMonth);

  return {
    monthKey, range, totals, expenseBreakdown, incomeBreakdown, budget, goalStates, emergency, unusual,
    transactionsCount: transactions.length,
    days: { inMonth: daysInMonth, elapsed: daysElapsed, withTx: daysWithTx.size }
  };
}

/** خلاصه هفتگی — در حد داشبورد (PRD §10.12) */
async function weeklySummary() {
  const today = todayISO();
  const start = isoToLocalDate(today);
  start.setDate(start.getDate() - 6);
  const startISO = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
  const transactions = (await listTransactions({})).filter((t) => t.effectiveDate >= startISO && t.effectiveDate <= today);
  const totals = cashFlowTotals(transactions);
  const cats = await listCategories({});
  const breakdown = categoryBreakdown(transactions, { type: 'expense', categories: cats });
  return { startISO, endISO: today, totals, breakdown: breakdown.rows.slice(0, 3) };
}

/** روند ۶ ماه اخیر (از Snapshotها + ماه جاری) */
async function trendReport() {
  const trends = await snapshotTrends(6);
  const rows = trends.map((s) => ({
    monthKey: s.monthKey,
    income: s.incomeMinor,
    expense: s.expenseMinor,
    netWorth: s.netWorthMinor
  }));
  const current = currentMonthKey();
  if (!rows.some((r) => r.monthKey === current)) {
    const transactions = await listTransactions({});
    const totals = monthlyTotals(transactions, current);
    const profile = await getProfile();
    const rate = (await getCurrentRate())?.rate ?? null;
    const nw = netWorthBreakdown({
      accounts: await listAccounts({ activeOnly: true }),
      assets: await listAssets({ activeOnly: true }),
      liabilities: await listLiabilities({}),
      baseCurrency: profile?.baseCurrency || 'IRR',
      usdRateToman: rate
    });
    rows.push({ monthKey: current, income: totals.income, expense: totals.expense, netWorth: nw.netWorthMinor });
  }
  return rows;
}

async function monthOptions(count = 12) {
  const current = currentMonthKey();
  const txMonths = monthsWithData(await listTransactions({}));
  const out = [];
  for (let i = 0; i < count; i++) {
    const mk = addJalaliMonths(current, -i);
    out.push({ monthKey: mk, hasData: txMonths.includes(mk) });
  }
  return out;
}

  HM.Services = HM.Services || {};
  HM.Services.Report = HM.Services.Report || {};
  HM.Services.Report = { summary, monthlyReport, weeklySummary, trendReport, monthOptions };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Services.Report;
})(typeof window !== 'undefined' ? window : globalThis);
