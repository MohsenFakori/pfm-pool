/* eslint-disable */
// services/snapshot-service.js — classic script (بدون ES Module)؛ namespace: HM.Services.Snapshot
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../repositories/index.js');
    require('../domain/calculations.js');
    require('../domain/jalali.js');
    require('./account-service.js');
    require('./asset-service.js');
    require('./liability-service.js');
    require('./transaction-service.js');
    require('./goal-service.js');
    require('./profile-service.js');
    require('./rate-service.js');
    require('../domain/currency.js');
  }
  const { repos, newId } = HM.Repos;
  const { CALCULATION_VERSION, netWorthBreakdown, monthlyTotals, monthsWithData } = HM.Domain.Calcs;
  const { currentMonthKey, addJalaliMonths, compareMonthKeys, monthsBetween } = HM.Domain.Jalali;
  const { listAccounts } = HM.Services.Account;
  const { listAssets } = HM.Services.Asset;
  const { listLiabilities } = HM.Services.Liability;
  const { listTransactions } = HM.Services.Transaction;
  const { listGoals, goalProgress } = HM.Services.Goal;
  const { getProfile } = HM.Services.Profile;
  const { getCurrentRate } = HM.Services.Rate;
  const { toBaseMinor } = HM.Domain.Currency;

// سرویس Snapshot ماهانه (فاز ۱۰) — یک Snapshot فعال در هر ماه + بازسازی











const SNAPSHOT_MIN_VERSION = CALCULATION_VERSION;

/** محاسبه Snapshot یک ماه (ماه جاری: بازپرخ; ماه گذشته: بازسازی) */
async function computeSnapshotFor(monthKey, { isFinal = false } = {}) {
  const profile = await getProfile();
  const base = profile?.baseCurrency || 'IRR';
  const rate = await getCurrentRate();

  const accounts = await listAccounts({ activeOnly: true });
  const assets = await listAssets({ activeOnly: true });
  const liabilities = await listLiabilities({});
  const transactions = await listTransactions({ monthKey });
  const totals = monthlyTotals(transactions, monthKey);
  const nw = netWorthBreakdown({ accounts, assets, liabilities, baseCurrency: base, usdRateToman: rate?.rate ?? null });

  const goals = await listGoals({ status: null });
  const goalStates = [];
  for (const g of goals.filter((x) => x.status === 'active' || x.status === 'completed')) {
    const p = await goalProgress(g);
    goalStates.push({ id: g.id, title: g.title, targetAmountMinor: g.targetAmountMinor, total: p.total, pct: Math.round(p.pct * 100), status: g.status });
  }

  const pyramidStage = await repos.metadata.get('pyramidDisplayedStage', null);

  return {
    monthKey,
    snapshotAt: new Date().toISOString(),
    baseCurrency: base,
    totalAssetsMinor: nw.assetsMinor,
    totalLiabilitiesMinor: nw.liabilitiesMinor,
    netWorthMinor: nw.netWorthMinor,
    incomeMinor: totals.income,
    expenseMinor: totals.expense,
    savingsMinor: totals.net,
    incomeCount: totals.incomeCount,
    expenseCount: totals.expenseCount,
    goalStates,
    pyramidStage: pyramidStage ?? null,
    exchangeRates: rate ? { USD_IRR: rate.rate, effectiveAt: rate.effectiveAt } : {},
    unvaluedCount: nw.unvalued.length,
    calculationVersion: CALCULATION_VERSION,
    isFinal
  };
}

/** upsert اتمیک Snapshot ماه — حداکثر یک رکورد در هر monthKey */
async function saveSnapshot(monthKey, { isFinal = false } = {}) {
  const data = await computeSnapshotFor(monthKey, { isFinal });
  const existing = await repos.monthlySnapshots.findByIndex('monthKey', monthKey);
  if (existing.length > 0) {
    const rec = existing[0];
    const merged = { ...rec, ...data, id: rec.id, createdAt: rec.createdAt };
    return repos.monthlySnapshots.put(merged);
  }
  return repos.monthlySnapshots.create({ id: newId('ms'), ...data, createdAt: new Date().toISOString() });
}

/**
 * Snapshot جاری را به‌روز کن — با هر تغییر داده (bootstrap + پس از bumpData).
 * ماه‌های گذشته‌ای که هنوز isFinal نیستند را نهایی کن.
 */
async function refreshSnapshots() {
  const current = currentMonthKey();
  // ماه‌های دارای داده/داشته Snapshot که گذشته‌اند → نهایی/بازسازی
  const txMonths = monthsWithData(await listTransactions({}));
  const snapshots = await repos.monthlySnapshots.list();
  const snapMonths = snapshots.map((s) => s.monthKey);
  const pastMonths = [...new Set([...txMonths, ...snapMonths])].filter((m) => compareMonthKeys(m, current) < 0);
  for (const m of pastMonths) {
    await saveSnapshot(m, { isFinal: true });
  }
  // Snapshot جاری (ناقص، بازپرخ با داده)
  await saveSnapshot(current, { isFinal: false });
}

/** اصلاح داده گذشته → بازسازی از قدیمی‌ترین ماه متأثر (PRD §12 فاز ۱۰) */
async function rebuildFrom(changedMonthKey) {
  const current = currentMonthKey();
  const txMonths = monthsWithData(await listTransactions({}));
  const snapshots = await repos.monthlySnapshots.list();
  const allMonths = [...new Set([...txMonths, ...snapshots.map((s) => s.monthKey), changedMonthKey])].sort();
  const affected = allMonths.filter((m) => compareMonthKeys(m, changedMonthKey) >= 0);
  let rebuilt = 0;
  for (const m of affected) {
    await saveSnapshot(m, { isFinal: compareMonthKeys(m, current) < 0 });
    rebuilt += 1;
  }
  await repos.metadata.set('lastCalcRebuildAt', new Date().toISOString());
  return rebuilt;
}

async function listSnapshotsDesc(limit = 24) {
  const all = await repos.monthlySnapshots.list();
  return all.sort((a, b) => compareMonthKeys(b.monthKey, a.monthKey)).slice(0, limit);
}

async function snapshotFor(monthKey) {
  const rows = await repos.monthlySnapshots.findByIndex('monthKey', monthKey);
  return rows[0] || null;
}

/** روند Snapshot‌ها برای نمودار (ارزش خالص/درآمد/هزینه) */
async function snapshotTrends(limit = 6) {
  const snaps = await listSnapshotsDesc(limit);
  return snaps.reverse();
}

  HM.Services = HM.Services || {};
  HM.Services.Snapshot = HM.Services.Snapshot || {};
  HM.Services.Snapshot = { computeSnapshotFor, saveSnapshot, refreshSnapshots, rebuildFrom, listSnapshotsDesc, snapshotFor, snapshotTrends };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Services.Snapshot;
})(typeof window !== 'undefined' ? window : globalThis);
