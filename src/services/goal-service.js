/* eslint-disable */
// services/goal-service.js — classic script (بدون ES Module)؛ namespace: HM.Services.Goal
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
    require('../app/app-state.js');
    require('./account-service.js');
    require('./asset-service.js');
    require('./rate-service.js');
    require('./profile-service.js');
    require('./transaction-service.js');
  }
  const { repos, newId } = HM.Repos;
  const { ValidationError, DomainConflictError, NotFoundError } = HM.Infra.Errors;
  const { validateRequiredName, validateAmount } = HM.Utils.Validators;
  const { todayISO, monthsBetween, currentMonthKey } = HM.Domain.Jalali;
  const { allocationSummaryForSource, emergencyFundAvailability } = HM.Domain.Calcs;
  const { bumpData } = HM.AppState;
  const { listAccounts } = HM.Services.Account;
  const { listAssets } = HM.Services.Asset;
  const { getCurrentRate } = HM.Services.Rate;
  const { monthlyAverages } = HM.Domain.Calcs;
  const { getInitialAssessment, getProfile } = HM.Services.Profile;
  const { listTransactions } = HM.Services.Transaction;

// سرویس اهداف + ضربه‌گیر + تخصیص (فاز ۸) — تخصیص فقط برچسب است، دارایی مصنوعی نیست












const GOAL_STATUS_LABELS = {
  active: 'فعال', completed: 'محقق‌شده', paused: 'متوقف', archived: 'بایگانی'
};

async function listGoals({ status = null } = {}) {
  const all = await repos.goals.list();
  return all
    .filter((g) => (status ? g.status === status : true))
    .sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99) || (a.createdAt || '').localeCompare(b.createdAt || ''));
}

/** هدف ضربه‌گیر — پیشنهاد ۳ ماه پایه / ۶ ماه تکمیلی بر اساس هزینه ماهانه (PRD §10.8) */
async function emergencyFundTarget() {
  const estimate = await getInitialAssessment();
  const transactions = await listTransactions({});
  const avg = monthlyAverages(transactions, { currentMonthKey: currentMonthKey() });
  const expenseAvg = avg.monthsCount > 0 ? avg.expenseAvg : estimate.monthlyExpenseEstimateMinor;
  return {
    monthlyExpense: expenseAvg,
    monthlyExpenseSource: avg.monthsCount > 0 ? 'real' : (estimate.monthlyExpenseEstimateMinor != null ? 'estimate' : null),
    target3: expenseAvg != null ? expenseAvg * 3 : null,
    target6: expenseAvg != null ? expenseAvg * 6 : null
  };
}

async function ensureEmergencyGoal() {
  const goals = await repos.goals.list();
  const existing = goals.find((g) => g.goalType === 'emergency_fund' && g.status !== 'archived');
  if (existing) return existing;
  const { target3 } = await emergencyFundTarget();
  const now = new Date().toISOString();
  const goal = {
    id: newId('gl'),
    title: 'ضربه‌گیر اقتصادی (۳ ماه هزینه)',
    goalType: 'emergency_fund',
    targetAmountMinor: target3 ?? 0, // اگر هزینه نامشخص: ۳ ماه با ثبت هزینه به‌روز می‌شود
    currency: (await getProfile())?.baseCurrency || 'IRR',
    fundedAmountMinor: 0,
    targetDate: null,
    priority: 1,
    status: 'active',
    note: 'هدف پیشنهادی پیش‌فرض؛ حداقل سه ماه هزینه زندگی. ملک و خودرو به‌طور خودکار منبع آن نیستند.',
    createdAt: now,
    updatedAt: now,
    completedAt: null,
    archivedAt: null
  };
  await repos.goals.create(goal);
  bumpData('goal:create-emergency');
  return goal;
}

async function createGoal({ title, targetAmountMinor, currency, targetDate = null, priority = 5, note = null, fundedAmountMinor = 0 }) {
  const clean = validateRequiredName(title, { label: 'عنوان هدف', field: 'title', max: 80 });
  validateAmount(targetAmountMinor / (currency === 'USD' ? 100 : 1), { label: 'مبلغ هدف', currency });
  if (targetDate != null && targetDate < todayISO()) {
    throw new ValidationError('موعد هدف نمی‌تواند در گذشته باشد.', 'targetDate');
  }
  if (fundedAmountMinor > 0) {
    validateAmount(fundedAmountMinor / (currency === 'USD' ? 100 : 1), { label: 'مبلغ تأمین‌شده', currency, allowZero: true });
  }
  const now = new Date().toISOString();
  const goal = {
    id: newId('gl'),
    title: clean,
    goalType: 'custom',
    targetAmountMinor,
    currency,
    fundedAmountMinor: fundedAmountMinor || 0,
    targetDate: targetDate || null,
    priority: Number.isInteger(priority) ? priority : 5,
    status: 'active',
    note: note ?? null,
    createdAt: now,
    updatedAt: now,
    completedAt: null,
    archivedAt: null
  };
  await repos.goals.create(goal);
  bumpData('goal:create');
  return goal;
}

async function updateGoal(id, patch) {
  return repos.goals.update(id, (rec) => {
    if (patch.title != null) rec.title = validateRequiredName(patch.title, { label: 'عنوان هدف', field: 'title', max: 80 });
    if (patch.targetAmountMinor != null) {
      validateAmount(patch.targetAmountMinor / (rec.currency === 'USD' ? 100 : 1), { label: 'مبلغ هدف', currency: rec.currency });
      rec.targetAmountMinor = patch.targetAmountMinor;
    }
    if (patch.fundedAmountMinor !== undefined) rec.fundedAmountMinor = patch.fundedAmountMinor || 0;
    if (patch.targetDate !== undefined) rec.targetDate = patch.targetDate || null;
    if (patch.priority != null) rec.priority = patch.priority;
    if (patch.note !== undefined) rec.note = patch.note;
    if (patch.status != null) {
      rec.status = patch.status;
      if (patch.status === 'completed') rec.completedAt = new Date().toISOString();
    }
    // تکمیل خودکار وقتی تأمین + تخصیص به هدف به هدف رسید
    rec.updatedAt = new Date().toISOString();
    return rec;
  }).then(async (rec) => {
    await autoCompleteIfFunded(rec);
    return rec;
  });
}

async function autoCompleteIfFunded(goal) {
  if (goal.status !== 'active') return;
  const allocated = await totalAllocatedForGoal(goal.id);
  const total = (goal.fundedAmountMinor || 0) + allocated;
  if (goal.targetAmountMinor > 0 && total >= goal.targetAmountMinor) {
    await repos.goals.update(goal.id, (rec) => {
      rec.status = 'completed';
      rec.completedAt = new Date().toISOString();
      rec.updatedAt = new Date().toISOString();
      return rec;
    });
  }
}

async function pauseGoal(id) { return updateGoal(id, { status: 'paused' }).then(g => g); }
async function resumeGoal(id) { return updateGoal(id, { status: 'active' }); }
async function archiveGoal(id) {
  const allocations = await repos.goalAllocations.findByIndex('goalId', id);
  const active = allocations.filter((a) => a.isActive !== false);
  if (active.length > 0) {
    await Promise.all(active.map((a) => removeAllocation(a.id, { silent: true })));
  }
  return updateGoal(id, { status: 'archived' });
}
async function deleteGoal(id) {
  const allocations = await repos.goalAllocations.findByIndex('goalId', id);
  const active = allocations.filter((a) => a.isActive !== false);
  if (active.length > 0) {
    throw new DomainConflictError('این هدف تخصیص فعال دارد؛ اول تخصیص‌ها را آزاد کنید.');
  }
  await repos.goals.remove(id);
  bumpData('goal:delete');
}

async function goalProgress(goal) {
  const allocated = await totalAllocatedForGoal(goal.id);
  const total = (goal.fundedAmountMinor || 0) + allocated;
  const pct = goal.targetAmountMinor > 0 ? Math.min(total / goal.targetAmountMinor, 1) : 0;
  const overdue = goal.status === 'active' && goal.targetDate != null && goal.targetDate < todayISO() && pct < 1;
  const monthsLeft = goal.targetDate ? monthsBetween(currentMonthKey(), goal.targetDate.slice(0, 7).replace('-', '-')) : null;
  return { allocated, funded: goal.fundedAmountMinor || 0, total, pct, overdue, monthsLeft, remaining: Math.max(goal.targetAmountMinor - total, 0) };
}

/* ---------- تخصیص (PRD §9.4) ---------- */

async function totalAllocatedForGoal(goalId) {
  const allocations = await repos.goalAllocations.findByIndex('goalId', goalId);
  return allocations.filter((a) => a.isActive !== false).reduce((s, a) => s + a.allocatedAmountMinor, 0);
}

/** منابع قابل تخصیص: حساب‌ها + دارایی‌های نقدشونده با مقدار مشخص */
async function allocatableSources() {
  const profile = await getProfile();
  const base = profile?.baseCurrency || 'IRR';
  const rate = await getCurrentRate();
  const { toBaseMinor } = HM.Domain.Currency;
  const accounts = (await listAccounts({ activeOnly: true })).map((a) => ({
    sourceType: 'account', sourceId: a.id, name: a.name, currency: a.currency,
    valueMinor: a.currentBalanceMinor,
    valueInBase: toBaseMinor(a.currentBalanceMinor, a.currency, base, rate?.rate ?? null)
  }));
  const assets = (await listAssets({ activeOnly: true }))
    .filter((a) => a.liquidity === 'high' || a.liquidity === 'medium')
    .map((a) => ({
      sourceType: 'asset', sourceId: a.id, name: a.name, currency: a.currency,
      valueMinor: a.currentValueMinor,
      valueInBase: toBaseMinor(a.currentValueMinor, a.currency, base, rate?.rate ?? null)
    }));
  return { accounts, assets, baseCurrency: base };
}

/**
 * ثبت/به‌روزرسانی تخصیص منبع به هدف.
 * قاعده سخت: مجموع تخصیص فعال هر منبع ≤ مقدار فعلی منبع.
 */
async function setAllocation({ goalId, sourceType, sourceId, amountMinor }) {
  validateAmount(amountMinor / 1, { label: 'مبلغ تخصیص', currency: 'IRR', allowZero: true });
  if (!['account', 'asset'].includes(sourceType)) throw new ValidationError('نوع منبع نامعتبر است.', 'sourceType');
  const goal = await repos.goals.getById(goalId);
  if (goal.status !== 'active' && goal.status !== 'paused') {
    throw new DomainConflictError('تخصیص فقط برای هدف فعال/متوقف ممکن است.');
  }
  // مقدار منبع
  const sourceValue = await sourceValueMinor(sourceType, sourceId);
  if (sourceValue == null) throw new DomainConflictError('مقدار این منبع ثبت نشده است؛ اول ارزش آن را مشخص کنید.');
  const existing = await repos.goalAllocations.findByIndex('by-source', [sourceType, sourceId]);
  const others = existing.filter((a) => a.isActive !== false && a.goalId !== goalId);
  const otherSum = others.reduce((s, a) => s + a.allocatedAmountMinor, 0);
  if (otherSum + amountMinor > sourceValue) {
    throw new DomainConflictError(`مجموع تخصیص این منبع از مقدار فعلی آن بیشتر می‌شود (آزاد: ${sourceValue - otherSum}).`);
  }
  const current = existing.find((a) => a.goalId === goalId && a.isActive !== false);
  const now = new Date().toISOString();
  if (current) {
    await repos.goalAllocations.update(current.id, (rec) => {
      rec.allocatedAmountMinor = amountMinor;
      rec.updatedAt = now;
      rec.isActive = amountMinor > 0;
      return rec;
    });
  } else if (amountMinor > 0) {
    await repos.goalAllocations.create({
      id: newId('ga'), goalId, sourceType, sourceId,
      allocatedAmountMinor: amountMinor, currency: goal.currency,
      isActive: true, createdAt: now, updatedAt: now
    });
  }
  bumpData('allocation:set');
  await autoCompleteIfFunded(goal);
  return { ok: true };
}

/** برداشت تخصیص — با هشدار در UI قبل از فراخوانی (PRD §9.4) */
async function removeAllocation(allocationId, { silent = false } = {}) {
  const rec = await repos.goalAllocations.find(allocationId);
  if (!rec) throw new NotFoundError('goalAllocations', allocationId);
  await repos.goalAllocations.update(allocationId, (r) => {
    r.isActive = false;
    r.updatedAt = new Date().toISOString();
    return r;
  });
  if (!silent) bumpData('allocation:remove');
  return { ok: true };
}

async function sourceValueMinor(sourceType, sourceId) {
  if (sourceType === 'account') {
    const acc = await repos.accounts.find(sourceId);
    return acc ? acc.currentBalanceMinor : null;
  }
  const asset = await repos.assets.find(sourceId);
  return asset ? asset.currentValueMinor : null;
}

/** وضعیت ضربه‌گیر برای داشبورد/هرم */
async function emergencyFundStatus() {
  const goals = await repos.goals.list();
  const emergency = goals.find((g) => g.goalType === 'emergency_fund' && g.status !== 'archived') || null;
  const profile = await getProfile();
  const base = profile?.baseCurrency || 'IRR';
  const rate = (await getCurrentRate())?.rate ?? null;
  const accounts = await listAccounts({ activeOnly: true });
  const assets = await listAssets({ activeOnly: true });
  const allocations = (await repos.goalAllocations.list()).filter((a) => a.isActive !== false);
  const availability = emergencyFundAvailability({
    accounts, assets, allocations, emergencyGoalId: emergency?.id ?? null, baseCurrency: base, usdRateToman: rate
  });
  const { monthlyExpense, monthlyExpenseSource, target3, target6 } = await emergencyFundTarget();
  const coverage = emergencyCoverageMonthsSafe(availability.available, monthlyExpense);
  return { emergency, availability, coverage, monthlyExpense, monthlyExpenseSource, target3, target6, baseCurrency: base };
}

function emergencyCoverageMonthsSafe(available, monthlyExpense) {
  if (available == null || monthlyExpense == null || monthlyExpense <= 0) return null;
  return available / monthlyExpense;
}

  HM.Services = HM.Services || {};
  HM.Services.Goal = HM.Services.Goal || {};
  HM.Services.Goal = { GOAL_STATUS_LABELS, listGoals, emergencyFundTarget, ensureEmergencyGoal, createGoal, updateGoal, pauseGoal, resumeGoal, archiveGoal, deleteGoal, goalProgress, totalAllocatedForGoal, allocatableSources, setAllocation, removeAllocation, emergencyFundStatus };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Services.Goal;
})(typeof window !== 'undefined' ? window : globalThis);
