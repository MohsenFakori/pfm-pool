/* eslint-disable */
// services/coach-service.js — classic script (بدون ES Module)؛ namespace: HM.Services.Coach
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../repositories/index.js');
    require('../domain/coach-rules.js');
    require('../domain/jalali.js');
    require('./transaction-service.js');
    require('./goal-service.js');
    require('./budget-service.js');
    require('./profile-service.js');
    require('./pyramid-service.js');
    require('../domain/calculations.js');
    require('./category-service.js');
  }
  const { repos, newId } = HM.Repos;
  const { evaluateCoachRules, coachProgram } = HM.Domain.CoachRules;
  const { currentMonthKey, todayISO } = HM.Domain.Jalali;
  const { listTransactions } = HM.Services.Transaction;
  const { listGoals, goalProgress, emergencyFundStatus } = HM.Services.Goal;
  const { budgetsForMonth } = HM.Services.Budget;
  const { getSettingsMeta, getInitialAssessment } = HM.Services.Profile;
  const { gatherPyramidInputs } = HM.Services.Pyramid;
  const { categoryBreakdown } = HM.Domain.Calcs;
  const { listCategories } = HM.Services.Category;

// سرویس مربی (فاز ۹، P1) — قاعده‌محور، بدون تکرار، بدون اجرای خودکار










/** کلید رد برای جلوگیری از پیشنهاد مجدد تا تغییر داده (PRD §10.11) */
function dismissKey(ruleId, ctx) {
  switch (ruleId) {
    case 'COACH-01': return `01:${ctx.incompleteItems.map((i) => i.key).sort().join(',')}`;
    case 'COACH-02': return `02:${ctx.emergencyMonths != null && ctx.emergencyMonths < 1 ? 'yes' : 'no'}`;
    case 'COACH-03': return `03:${ctx.emergencyMonths != null ? Math.floor(ctx.emergencyMonths) : 'x'}`;
    case 'COACH-04': return `04:${ctx.netCashflow != null && ctx.netCashflow < 0 ? 'neg' : 'pos'}:${ctx.topExpenseCategory || ''}`;
    case 'COACH-05': return `05:${ctx.debtRatio != null && ctx.debtRatio >= 0.5 ? 'high' : 'low'}`;
    case 'COACH-06': return `06:${ctx.transactionsCount === 0 ? 'none' : 'some'}`;
    case 'COACH-07': return `07:${ctx.hasOverallBudget ? 'y' : 'n'}`;
    case 'COACH-08': return `08:${ctx.lastBackupAt ? 'y' : 'n'}`;
    case 'COACH-09': return `09:${ctx.pyramidStage}:${ctx.hasProductiveAssets ? 'y' : 'n'}`;
    case 'COACH-10': return `10:${(ctx.overdueGoals || []).map((g) => g.id).sort().join(',')}`;
    default: return ruleId;
  }
}

/** تولید پیشنهادها: رد/تعویق قبلی با همین کلید → تکرار نشود */
async function generateRecommendations({ persist = true } = {}) {
  const { input, extra } = await gatherPyramidInputs();

  // داده‌های تکمیلی
  const transactions = await listTransactions({});
  const transactionsCount = transactions.length;
  const budgets = await budgetsForMonth(currentMonthKey());
  const hasOverallBudget = budgets.some((b) => b.scope === 'overall');
  const meta = await getSettingsMeta();
  const lastBackupAt = meta?.lastBackupAt || null;
  const goals = await listGoals({ status: 'active' });
  const overdueGoals = [];
  for (const g of goals) {
    const p = await goalProgress(g);
    if (p.overdue) overdueGoals.push(g);
  }
  const cats = await listCategories({});
  const breakdown = categoryBreakdown(transactions, { type: 'expense', categories: cats });
  const topExpenseCategory = breakdown.rows[0]?.name || null;
  const estimate = await getInitialAssessment();

  const ctx = {
    pyramidEligible: input.hasIncomeData && input.hasExpenseData && input.hasDebtData && input.hasAssetsData && input.hasEmergencyData && input.hasCashflowData,
    pyramidStage: (await repos.metadata.get('pyramidDisplayedStage', 'unknown')),
    emergencyMonths: input.emergencyMonths,
    netCashflow: input.netCashflow,
    debtRatio: input.debtRatio,
    hasAnyIncome: input.hasIncomeData,
    hasOverallBudget,
    topExpenseCategory,
    lastBackupAt,
    overdueGoals,
    incompleteItems: input.hasIncomeData && input.hasExpenseData && input.hasDebtData && input.hasAssetsData && input.hasEmergencyData && input.hasCashflowData ? [] : buildIncomplete(input, extra),
    hasProductiveAssets: (input.productiveAssetsMinor ?? 0) > 0,
    transactionsCount
  };

  const proposals = evaluateCoachRules(ctx);
  const existing = await repos.coachRecommendations.list();

  const out = [];
  for (const p of proposals) {
    const key = dismissKey(p.ruleId, ctx);
    const dismissedMatch = existing.find((r) => r.ruleId === p.ruleId && r.status === 'dismissed' && r.dismissKey === key);
    if (dismissedMatch) continue;
    const activeMatch = existing.find((r) => r.ruleId === p.ruleId && ['active', 'accepted', 'postponed'].includes(r.status));
    if (activeMatch) { out.push(activeMatch); continue; }
    if (!persist) { out.push({ ...p, dismissKey: key }); continue; }
    const now = new Date().toISOString();
    const rec = {
      id: newId('cr'),
      ruleId: p.ruleId,
      priority: p.priority,
      order: p.order ?? 99,
      title: p.title,
      explanation: p.explanation,
      expectedImpact: p.expectedImpact,
      status: 'active',
      suggestedAction: p.suggestedAction,
      cadence: p.cadence,
      userAction: null,
      dismissKey: key,
      postponeUntil: null,
      createdAt: now,
      updatedAt: now
    };
    await repos.coachRecommendations.create(rec);
    out.push(rec);
  }
  return { recommendations: out, program: coachProgram(out), ctx };
}

function buildIncomplete(input, extra) {
  const items = [];
  if (!input.hasIncomeData) items.push({ key: 'income', label: 'میانگین درآمد ماهانه', link: '#/onboarding?step=assessment' });
  if (!input.hasExpenseData) items.push({ key: 'expense', label: 'هزینه ماهانه', link: '#/onboarding?step=assessment' });
  if (!input.hasDebtData) items.push({ key: 'debt', label: 'وضعیت بدهی', link: '#/liabilities' });
  if (!input.hasAssetsData) items.push({ key: 'assets', label: 'دارایی‌ها', link: '#/assets' });
  if (!input.hasEmergencyData) items.push({ key: 'emergency', label: 'ذخیره نقدشونده', link: '#/goals' });
  if (!input.hasCashflowData) items.push({ key: 'cashflow', label: 'جریان نقدی ماه‌ها', link: '#/transactions' });
  return items;
}

async function listRecommendations() {
  const all = await repos.coachRecommendations.list();
  return all.sort((a, b) => ((a.priority === 'primary' ? 0 : 1) - (b.priority === 'primary' ? 0 : 1)) || (a.order ?? 99) - (b.order ?? 99));
}

async function listActiveRecommendations() {
  const all = await listRecommendations();
  const now = new Date().toISOString();
  return all.filter((r) => {
    if (r.status === 'active') return true;
    if (r.status === 'postponed') return r.postponeUntil != null && r.postponeUntil <= now;
    return false;
  });
}

/** تصمیم کاربر: قبول/رد/تعویق/تکمیل (PRD §10.11) */
async function actOnRecommendation(id, action, { postponeDays = 7 } = {}) {
  const now = new Date().toISOString();
  return repos.coachRecommendations.update(id, (rec) => {
    if (action === 'accept') { rec.status = 'accepted'; rec.userAction = 'accept'; }
    if (action === 'dismiss') { rec.status = 'dismissed'; rec.userAction = 'dismiss'; }
    if (action === 'postpone') {
      rec.status = 'postponed';
      rec.postponeUntil = new Date(Date.now() + postponeDays * 86400000).toISOString();
      rec.userAction = 'postpone';
    }
    if (action === 'complete') { rec.status = 'completed'; rec.userAction = 'complete'; }
    if (action === 'reset') { rec.status = 'active'; rec.userAction = null; }
    rec.updatedAt = now;
    return rec;
  });
}

async function recommendationById(id) {
  return repos.coachRecommendations.getById(id);
}

  HM.Services = HM.Services || {};
  HM.Services.Coach = HM.Services.Coach || {};
  HM.Services.Coach = { generateRecommendations, listRecommendations, listActiveRecommendations, actOnRecommendation, recommendationById };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Services.Coach;
})(typeof window !== 'undefined' ? window : globalThis);
