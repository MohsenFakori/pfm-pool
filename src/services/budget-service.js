/* eslint-disable */
// services/budget-service.js — classic script (بدون ES Module)؛ namespace: HM.Services.Budget
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../repositories/index.js');
    require('../infrastructure/errors.js');
    require('../utils/validators.js');
    require('../domain/jalali.js');
    require('../domain/calculations.js');
    require('./transaction-service.js');
    require('./category-service.js');
    require('./profile-service.js');
    require('../app/app-state.js');
  }
  const { repos, newId } = HM.Repos;
  const { ValidationError, DomainConflictError } = HM.Infra.Errors;
  const { validateAmount } = HM.Utils.Validators;
  const { currentMonthKey, addJalaliMonths, jalaliMonthRange } = HM.Domain.Jalali;
  const { cashFlowTotals, monthlyTotals, monthlyAverages, categoryBreakdown, budgetStatus: budgetStatusCalc } = HM.Domain.Calcs;
  const { listTransactions } = HM.Services.Transaction;
  const { listCategories } = HM.Services.Category;
  const { getProfile, getInitialAssessment } = HM.Services.Profile;
  const { bumpData } = HM.AppState;

// سرویس بودجه (فاز ۸، P1) — کلی/دسته‌ای، هشدار، انتقال مانده با تأیید









async function budgetsForMonth(periodKey) {
  const all = await repos.budgets.findByIndex('periodKey', periodKey);
  return all.sort((a, b) => (a.scope === 'overall' ? -1 : 1) - (b.scope === 'overall' ? -1 : 1));
}

async function setBudget({ periodKey, scope, categoryId = null, plannedAmountMinor, carryForwardAmountMinor = 0 }) {
  if (!/^\d{4}-\d{2}$/.test(periodKey)) {
    throw new ValidationError('کلید ماه نامعتبر است.', 'periodKey');
  }
  if (scope === 'category' && !categoryId) throw new ValidationError('دسته بودجه الزامی است.', 'categoryId');
  validateAmount(plannedAmountMinor / 1, { label: 'مبلغ بودجه', currency: 'IRT' });
  const existing = (await budgetsForMonth(periodKey))
    .find((b) => b.scope === scope && (b.categoryId || null) === (categoryId || null));
  const now = new Date().toISOString();
  if (existing) {
    await repos.budgets.update(existing.id, (rec) => {
      rec.plannedAmountMinor = plannedAmountMinor;
      rec.updatedAt = now;
      return rec;
    });
    return existing;
  }
  const budget = {
    id: newId('bd'),
    periodKey,
    scope,
    categoryId: categoryId || null,
    plannedAmountMinor,
    currency: (await getProfile())?.baseCurrency || 'IRT',
    carryForwardAmountMinor,
    createdAt: now,
    updatedAt: now
  };
  await repos.budgets.create(budget);
  bumpData('budget:set');
  return budget;
}

async function deleteBudget(id) {
  await repos.budgets.remove(id);
  bumpData('budget:delete');
}

/** وضعیت بودجه ماه: مصرف واقعی از تراکنش‌های همان ماه (PRD §10.9) */
async function budgetStatusForMonth(periodKey) {
  const budgets = await budgetsForMonth(periodKey);
  if (budgets.length === 0) return { budgets: [], overall: null };
  const transactions = await listTransactions({ monthKey: periodKey });
  const totals = cashFlowTotals(transactions);
  const cats = await listCategories({});
  const breakdown = categoryBreakdown(transactions, { monthKey: periodKey, type: 'expense', categories: cats });
  const catSpent = new Map(breakdown.rows.map((r) => [r.categoryId, r.amount]));

  const rows = budgets.map((b) => {
    const spent = b.scope === 'overall' ? totals.expense : (catSpent.get(b.categoryId) || 0);
    return { budget: b, ...budgetStatusCalc({ plannedAmountMinor: b.plannedAmountMinor, carryForwardAmountMinor: b.carryForwardAmountMinor || 0, spentMinor: spent }) };
  });
  const overallRow = rows.find((r) => r.budget.scope === 'overall') || null;
  return { budgets: rows, overall: overallRow, monthExpense: totals.expense };
}

/** پیشنهاد بودجه: (الف) میانگین ۳ ماه اخیر (پ) ۷۰٪ درآمد (PRD §10.9) */
async function proposeBudget(periodKey = currentMonthKey()) {
  const transactions = await listTransactions({});
  const avg = monthlyAverages(transactions, { currentMonthKey: periodKey, maxMonths: 3 });
  const estimate = await getInitialAssessment();
  const cats = await listCategories({ type: 'expense', activeOnly: true });
  const base = (await getProfile())?.baseCurrency || 'IRT';

  let incomeBase = null;
  if (avg.monthsCount > 0) incomeBase = avg.incomeAvg;
  else if (estimate.avgMonthlyIncomeMinor != null) incomeBase = estimate.avgMonthlyIncomeMinor;

  let overallFromAvg = null;
  if (avg.monthsCount > 0) overallFromAvg = avg.expenseAvg;
  else if (estimate.monthlyExpenseEstimateMinor != null) overallFromAvg = estimate.monthlyExpenseEstimateMinor;

  const overallFromIncome = incomeBase != null ? Math.round(incomeBase * 0.7) : null;

  // تفکیک دسته‌ای: نسبت سهم هر دسته از ۳ ماه اخیر
  const breakdown = categoryBreakdown(transactions, { type: 'expense', categories: cats });
  const perCategory = breakdown.rows.map((r) => ({
    categoryId: r.categoryId, name: r.name, icon: r.icon,
    avg: Math.round(r.amount / Math.max(avg.monthsCount, 1))
  })).filter((r) => r.avg > 0).slice(0, 8);

  return { base, avg, incomeBase, overallFromAvg, overallFromIncome, perCategory, source: avg.monthsCount > 0 ? 'real' : 'estimate' };
}

/** انتقال مانده به ماه بعد — فقط با تأیید کاربر (UI) و برای هر دسته/کلی مستقل */
async function carryForward(budgetId, toMonthKey = null) {
  const budget = await repos.budgets.getById(budgetId);
  const status = await budgetStatusForMonth(budget.periodKey);
  const row = status.budgets.find((r) => r.budget.id === budgetId);
  if (!row) throw new ValidationError('بودجه یافت نشد.');
  const remaining = Math.max(row.remaining, 0);
  if (remaining <= 0) throw new DomainConflictError('مانده‌ای برای انتقال وجود ندارد.');
  const target = toMonthKey || addJalaliMonths(budget.periodKey, 1);
  const existing = (await budgetsForMonth(target))
    .find((b) => b.scope === budget.scope && (b.categoryId || null) === (budget.categoryId || null));
  const now = new Date().toISOString();
  if (existing) {
    await repos.budgets.update(existing.id, (rec) => {
      rec.carryForwardAmountMinor = (rec.carryForwardAmountMinor || 0) + remaining;
      rec.updatedAt = now;
      return rec;
    });
  } else {
    await repos.budgets.create({
      id: newId('bd'), periodKey: target, scope: budget.scope, categoryId: budget.categoryId || null,
      plannedAmountMinor: 0, currency: budget.currency,
      carryForwardAmountMinor: remaining, createdAt: now, updatedAt: now
    });
  }
  bumpData('budget:carry');
  return { target, amount: remaining };
}

/** خلاصه وضعیت هشدار بودجه ماه جاری (برای داشبورد) */
async function currentMonthBudgetAlerts() {
  const monthKey = currentMonthKey();
  const { budgets } = await budgetStatusForMonth(monthKey);
  return {
    monthKey,
    warnings: budgets.filter((r) => r.level === 'warning').map((r) => r),
    overs: budgets.filter((r) => r.level === 'over').map((r) => r),
    hasBudget: budgets.length > 0
  };
}

/** بودجه ماه‌های اخیر برای گزارش */
async function recentMonthsStatus(count = 3) {
  const monthKey = currentMonthKey();
  const out = [];
  for (let i = 0; i < count; i++) {
    const mk = addJalaliMonths(monthKey, -i);
    const st = await budgetStatusForMonth(mk);
    const range = jalaliMonthRange(mk);
    const transactions = await listTransactions({ monthKey: mk });
    const totals = monthlyTotals(transactions, mk);
    out.push({ monthKey: mk, range, budgets: st.budgets, totals });
  }
  return out;
}

  HM.Services = HM.Services || {};
  HM.Services.Budget = HM.Services.Budget || {};
  HM.Services.Budget = { budgetsForMonth, setBudget, deleteBudget, budgetStatusForMonth, proposeBudget, carryForward, currentMonthBudgetAlerts, recentMonthsStatus };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Services.Budget;
})(typeof window !== 'undefined' ? window : globalThis);
