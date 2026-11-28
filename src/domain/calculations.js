/* eslint-disable */
// domain/calculations.js — classic script (بدون ES Module)؛ namespace: HM.Domain.Calcs
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('./currency.js');
  }
  const { toBaseMinor } = HM.Domain.Currency;

// محاسبات دامنه (PRD §9) — توابع خالص روی آرایه رکوردها؛ بدون DOM/DB

const CALCULATION_VERSION = 1;

/* ---------- ارزش خالص (قاعده ۹.۱) ---------- */
function netWorthBreakdown({ accounts = [], assets = [], liabilities = [], baseCurrency = 'IRR', usdRateToman = null }) {
  let assetsMinor = 0;
  let liabilitiesMinor = 0;
  const unvalued = [];
  let mirrorsExcluded = 0;
  let accountsCounted = 0;

  // حساب‌های فعال با موجودی مشخص — یک‌بار شمارش
  for (const acc of accounts) {
    if (!acc.isActive || acc.archivedAt) continue;
    if (acc.currentBalanceMinor == null) {
      if (acc.openingBalanceMinor != null) {
        const v = toBaseMinor(acc.openingBalanceMinor, acc.currency, baseCurrency, usdRateToman);
        if (v != null) { assetsMinor += v; accountsCounted += 1; }
        else unvalued.push({ kind: 'account', id: acc.id, name: acc.name, currency: acc.currency });
      }
      continue;
    }
    const v = toBaseMinor(acc.currentBalanceMinor, acc.currency, baseCurrency, usdRateToman);
    if (v != null) { assetsMinor += v; accountsCounted += 1; }
    else unvalued.push({ kind: 'account', id: acc.id, name: acc.name, currency: acc.currency });
  }

  // دارایی‌های فعال
  for (const a of assets) {
    if (!a.isActive || a.archivedAt) continue;
    if (a.assetType === 'account') { mirrorsExcluded += 1; continue; } // آینه حساب؛ دوباره‌شماری ممنوع
    if (a.currentValueMinor == null) { unvalued.push({ kind: 'asset', id: a.id, name: a.name, currency: a.currency }); continue; }
    const v = toBaseMinor(a.currentValueMinor, a.currency, baseCurrency, usdRateToman);
    if (v != null) assetsMinor += v;
    else unvalued.push({ kind: 'asset', id: a.id, name: a.name, currency: a.currency });
  }

  // بدهی‌های لحاظ‌شده: active یا archived با مانده مثبت؛ settled/forgiven هرگز
  for (const li of liabilities) {
    const outstanding = li.outstandingAmountMinor ?? 0;
    if (li.status === 'settled' || li.status === 'forgiven') continue;
    if (li.status === 'archived' && outstanding <= 0) continue;
    const v = toBaseMinor(outstanding > 0 ? outstanding : (li.originalAmountMinor ?? 0), li.currency, baseCurrency, usdRateToman);
    if (v != null && v > 0) liabilitiesMinor += v;
  }

  return { assetsMinor, liabilitiesMinor, netWorthMinor: assetsMinor - liabilitiesMinor, unvalued, mirrorsExcluded, accountsCounted };
}

/* ---------- جریان نقدی (قاعده ۹.۲) — از baseAmountMinor ذخیره‌شده ---------- */
function cashFlowTotals(transactions) {
  let income = 0, expense = 0, incomeCount = 0, expenseCount = 0;
  const unvalued = [];
  for (const t of transactions) {
    if (t.archivedAt) continue;
    const base = t.baseAmountMinor;
    if (base == null) { unvalued.push(t); continue; }
    if (t.type === 'income') { income += base; incomeCount += 1; }
    else if (t.type === 'expense') { expense += base; expenseCount += 1; }
  }
  return { income, expense, net: income - expense, incomeCount, expenseCount, unvaluedCount: unvalued.length };
}

/* ---------- تجمیع ماهانه (ماه شمسی) ---------- */
function transactionsOfMonth(transactions, monthKey) {
  return transactions.filter((t) => !t.archivedAt && t.monthKey === monthKey);
}

function monthlyTotals(transactions, monthKey) {
  return cashFlowTotals(transactionsOfMonth(transactions, monthKey));
}

/** ماه‌های دارای داده (کلیدهای یکتا) به‌ترتیب */
function monthsWithData(transactions) {
  const set = new Set();
  for (const t of transactions) if (!t.archivedAt && t.monthKey) set.add(t.monthKey);
  return [...set].sort();
}

/** میانگین ماهانه بر اساس ماه‌های کاملِ دارای داده (قاعده ۹.۷) — ماه جاری کنار گذاشته می‌شود */
function monthlyAverages(transactions, { currentMonthKey, maxMonths = 6 }) {
  const full = monthsWithData(transactions).filter((k) => k < currentMonthKey).slice(-maxMonths);
  if (full.length === 0) return { monthsCount: 0, incomeAvg: null, expenseAvg: null, keys: [] };
  let income = 0, expense = 0;
  for (const k of full) {
    const tot = monthlyTotals(transactions, k);
    income += tot.income;
    expense += tot.expense;
  }
  return {
    monthsCount: full.length,
    incomeAvg: Math.round(income / full.length),
    expenseAvg: Math.round(expense / full.length),
    keys: full
  };
}

/* ---------- تفکیک دسته‌ای هزینه/درآمد ---------- */
function categoryBreakdown(transactions, { monthKey = null, type = 'expense', categories = [] }) {
  const catName = new Map(categories.map((c) => [c.id, c]));
  const totals = new Map();
  let sum = 0;
  for (const t of transactions) {
    if (t.archivedAt || t.type !== type) continue;
    if (monthKey && t.monthKey !== monthKey) continue;
    if (t.baseAmountMinor == null) continue;
    const cid = t.categoryId || null;
    const cur = totals.get(cid) || 0;
    totals.set(cid, cur + t.baseAmountMinor);
    sum += t.baseAmountMinor;
  }
  const rows = [...totals.entries()]
    .map(([cid, amount]) => {
      const cat = catName.get(cid);
      return { categoryId: cid, name: cat?.name || 'بدون دسته', icon: cat?.icon || 'tag', amount, pct: sum > 0 ? amount / sum : 0 };
    })
    .sort((a, b) => b.amount - a.amount);
  return { rows, total: sum };
}

/* ---------- نقدشونده و ضربه‌گیر (قاعده ۱۰) ---------- */
const HIGH_LIQUIDITY_TYPES = new Set(['cash', 'gold', 'currency', 'investment']);

/** دارایی/حساب‌های نقدشونده: حساب‌ها + دارایی با نقدشوندگی بالا (بدون ملک/خودرو) */
function liquidSources({ accounts = [], assets = [], baseCurrency = 'IRR', usdRateToman = null }) {
  const sources = [];
  for (const acc of accounts) {
    if (!acc.isActive || acc.archivedAt) continue;
    const v = acc.currentBalanceMinor == null ? null : toBaseMinor(acc.currentBalanceMinor, acc.currency, baseCurrency, usdRateToman);
    sources.push({ sourceType: 'account', sourceId: acc.id, name: acc.name, valueMinor: v, currency: acc.currency });
  }
  for (const a of assets) {
    if (!a.isActive || a.archivedAt) continue;
    if (a.liquidity !== 'high' || !HIGH_LIQUIDITY_TYPES.has(a.assetType)) continue;
    const v = a.currentValueMinor == null ? null : toBaseMinor(a.currentValueMinor, a.currency, baseCurrency, usdRateToman);
    sources.push({ sourceType: 'asset', sourceId: a.id, name: a.name, valueMinor: v, currency: a.currency });
  }
  return sources;
}

/**
 * نقدشوندهٔ در دسترس برای ضربه‌گیر:
 * کل نقدشونده − تخصیص‌های فعال به اهداف «غیر از ضربه‌گیر» (تخصیص به خود ضربه‌گیر جزء ذخیره است)
 */
function emergencyFundAvailability({ accounts, assets, allocations = [], emergencyGoalId = null, baseCurrency = 'IRR', usdRateToman = null }) {
  const sources = liquidSources({ accounts, assets, baseCurrency, usdRateToman });
  const byKey = new Map(sources.map((s) => [`${s.sourceType}:${s.sourceId}`, s]));
  let total = 0, valuedCount = 0, unvaluedCount = 0;
  for (const s of sources) {
    if (s.valueMinor == null) { unvaluedCount += 1; continue; }
    total += s.valueMinor; valuedCount += 1;
  }
  let allocatedToOthers = 0;
  let allocatedToEmergency = 0;
  for (const al of allocations) {
    if (al.isActive === false) continue;
    const src = byKey.get(`${al.sourceType}:${al.sourceId}`);
    if (!src || src.valueMinor == null) continue;
    if (emergencyGoalId && al.goalId === emergencyGoalId) allocatedToEmergency += al.allocatedAmountMinor;
    else allocatedToOthers += al.allocatedAmountMinor;
  }
  const available = Math.max(total - allocatedToOthers, 0);
  return { total, allocatedToEmergency, allocatedToOthers, available, sourcesCount: sources.length, valuedCount, unvaluedCount };
}

/** پوشش ضربه‌گیر بر حسب ماه (null = پایه محاسبه نیست) */
function emergencyCoverageMonths(availableMinor, monthlyExpenseAvg) {
  if (monthlyExpenseAvg == null || monthlyExpenseAvg <= 0 || availableMinor == null) return null;
  return availableMinor / monthlyExpenseAvg;
}

/* ---------- تخصیص (قاعده ۹.۴) ---------- */
function allocationSummaryForSource(allocations, { sourceType, sourceId, valueMinor }) {
  const active = allocations.filter((a) => a.isActive !== false && a.sourceType === sourceType && a.sourceId === sourceId);
  const allocated = active.reduce((s, a) => s + a.allocatedAmountMinor, 0);
  const over = valueMinor != null && allocated > valueMinor;
  return { allocated, free: valueMinor == null ? null : Math.max(valueMinor - allocated, 0), over, active };
}

/* ---------- بودجه (قاعده ۱۳) ---------- */
function budgetStatus({ plannedAmountMinor, carryForwardAmountMinor = 0, spentMinor }) {
  const cap = plannedAmountMinor + carryForwardAmountMinor;
  const remaining = cap - spentMinor;
  const pct = cap > 0 ? spentMinor / cap : (spentMinor > 0 ? Infinity : 0);
  let level = 'ok';
  if (pct >= 1) level = 'over';
  else if (pct >= 0.8) level = 'warning';
  return { cap, spent: spentMinor, remaining, pct, level };
}

/* ---------- نسبت بدهی (ورودی هرم) ---------- */
function debtToAnnualIncomeRatio(totalDebtMinor, avgMonthlyIncomeMinor) {
  if (totalDebtMinor == null || avgMonthlyIncomeMinor == null || avgMonthlyIncomeMinor <= 0) return null;
  return totalDebtMinor / (avgMonthlyIncomeMinor * 12);
}

  HM.Domain = HM.Domain || {};
  HM.Domain.Calcs = HM.Domain.Calcs || {};
  HM.Domain.Calcs = { CALCULATION_VERSION, netWorthBreakdown, cashFlowTotals, transactionsOfMonth, monthlyTotals, monthsWithData, monthlyAverages, categoryBreakdown, liquidSources, emergencyFundAvailability, emergencyCoverageMonths, allocationSummaryForSource, budgetStatus, debtToAnnualIncomeRatio };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Domain.Calcs;
})(typeof window !== 'undefined' ? window : globalThis);
