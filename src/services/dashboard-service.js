/* eslint-disable */
// services/dashboard-service.js — classic script (بدون ES Module)؛ namespace: HM.Services.Dashboard
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../domain/completeness.js');
    require('../domain/calculations.js');
    require('../domain/jalali.js');
    require('./profile-service.js');
    require('./account-service.js');
    require('./asset-service.js');
    require('./liability-service.js');
    require('./transaction-service.js');
    require('./goal-service.js');
    require('./rate-service.js');
    require('./pyramid-service.js');
    require('./coach-service.js');
    require('./budget-service.js');
    require('../domain/currency.js');
    require('./report-service.js');
  }
  const { evaluateCompleteness } = HM.Domain.Completeness;
  const { netWorthBreakdown, monthlyTotals, monthlyAverages, monthsWithData } = HM.Domain.Calcs;
  const { currentMonthKey } = HM.Domain.Jalali;
  const { getProfile, getInitialAssessment } = HM.Services.Profile;
  const { listAccounts } = HM.Services.Account;
  const { listAssets } = HM.Services.Asset;
  const { listLiabilities } = HM.Services.Liability;
  const { listTransactions } = HM.Services.Transaction;
  const { listGoals, goalProgress, emergencyFundStatus } = HM.Services.Goal;
  const { getCurrentRate } = HM.Services.Rate;
  const { assessAndStore, stageInfo, PYRAMID_STAGES } = HM.Services.Pyramid;
  const { generateRecommendations } = HM.Services.Coach;
  const { currentMonthBudgetAlerts } = HM.Services.Budget;
  const { toBaseMinor } = HM.Domain.Currency;
  const { trendReport } = HM.Services.Report;

// سرویس داشبورد (فاز ۵) — همه داده داشبورد با اولویت PRD §10.3 در یک فراخوان















async function loadDashboard() {
  const profile = await getProfile();
  const base = profile?.baseCurrency || 'IRR';
  const rate = (await getCurrentRate())?.rate ?? null;
  const monthKey = currentMonthKey();

  const [accounts, assets, liabilities, transactions, estimate, goals] = await Promise.all([
    listAccounts({ activeOnly: true }),
    listAssets({ activeOnly: true }),
    listLiabilities({}),
    listTransactions({}),
    getInitialAssessment(),
    listGoals({ status: 'active' })
  ]);
  const activeTx = transactions.filter((t) => !t.archivedAt);

  // ۱) هرم یا پیام تکمیل اطلاعات
  const pyramid = await assessAndStore({ persist: true });
  const completeness = evaluateCompleteness({
    profile,
    initialAssessment: estimate,
    accounts, assets, liabilities,
    transactionsCount: activeTx.length,
    hasEmergencyGoal: goals.some((g) => g.goalType === 'emergency_fund'),
    exchangeRateNeeded: base === 'IRR' && (assets.some((a) => a.currency === 'USD') || accounts.some((a) => a.currency === 'USD')),
    hasUsableRate: rate != null
  });

  // ۳) یک اقدام اصلی مربی
  const coach = await generateRecommendations({ persist: true });
  const primaryAction = coach.recommendations.find((r) => r.priority === 'primary') || null;

  // ۴) ضربه‌گیر و اهداف
  const emergency = await emergencyFundStatus();
  const goalRows = [];
  for (const g of goals.slice(0, 3)) {
    goalRows.push({ goal: g, progress: await goalProgress(g) });
  }

  // ۵) خلاصه مالی
  const monthTotals = monthlyTotals(activeTx, monthKey);
  const nw = netWorthBreakdown({ accounts, assets, liabilities, baseCurrency: base, usdRateToman: rate });
  const averages = monthlyAverages(activeTx, { currentMonthKey: monthKey });
  const budgets = await currentMonthBudgetAlerts();

  // ۶) نمودار ساده (روند) + تراکنش‌های اخیر
  const trends = await trendReport();
  const recent = activeTx.slice(0, 4);

  return {
    profile, base, rate, monthKey,
    pyramid: {
      result: pyramid.result,
      displayedStage: pyramid.displayedStage,
      displayedInfo: stageInfo(pyramid.displayedStage),
      pendingConfirmation: pyramid.pendingConfirmation,
      stages: PYRAMID_STAGES
    },
    completeness,
    coach: { primaryAction, all: coach.recommendations, program: coach.program },
    emergency, goals: goalRows,
    monthTotals, netWorth: nw, averages, estimate, budgets, trends, recent,
    monthsWithData: monthsWithData(activeTx),
    counts: { transactions: activeTx.length, accounts: accounts.length, assets: assets.length, liabilities: liabilities.length }
  };
}

  HM.Services = HM.Services || {};
  HM.Services.Dashboard = HM.Services.Dashboard || {};
  HM.Services.Dashboard = { loadDashboard };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Services.Dashboard;
})(typeof window !== 'undefined' ? window : globalThis);
