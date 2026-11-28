/* eslint-disable */
// services/pyramid-service.js — classic script (بدون ES Module)؛ namespace: HM.Services.Pyramid
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../repositories/index.js');
    require('../domain/pyramid-rules.js');
    require('../domain/calculations.js');
    require('../domain/jalali.js');
    require('./account-service.js');
    require('./asset-service.js');
    require('./liability-service.js');
    require('./transaction-service.js');
    require('./category-service.js');
    require('./profile-service.js');
    require('./rate-service.js');
    require('./goal-service.js');
    require('../domain/currency.js');
  }
  const { repos, newId } = HM.Repos;
  const { assessPyramid, PYRAMID_STAGES } = HM.Domain.PyramidRules;
  const { netWorthBreakdown, monthlyAverages, debtToAnnualIncomeRatio, emergencyFundAvailability, liquidSources, monthsWithData } = HM.Domain.Calcs;
  const { currentMonthKey } = HM.Domain.Jalali;
  const { listAccounts } = HM.Services.Account;
  const { listAssets } = HM.Services.Asset;
  const { listLiabilities } = HM.Services.Liability;
  const { listTransactions } = HM.Services.Transaction;
  const { listCategories } = HM.Services.Category;
  const { getProfile, getInitialAssessment } = HM.Services.Profile;
  const { getCurrentRate } = HM.Services.Rate;
  const { emergencyFundStatus } = HM.Services.Goal;
  const { toBaseMinor } = HM.Domain.Currency;

// سرویس هرم (فاز ۹) — جمع‌آوری ورودی، ارزیابی، هیسترزیس، تاریخچه













const INVESTMENT_INCOME_CATEGORY = 'سود سرمایه‌گذاری';

/** جمع‌آوری ورودی موتور هرم از کل داده */
async function gatherPyramidInputs() {
  const profile = await getProfile();
  const base = profile?.baseCurrency || 'IRR';
  const rate = (await getCurrentRate())?.rate ?? null;
  const estimate = await getInitialAssessment();

  const accounts = await listAccounts({ activeOnly: true });
  const assets = await listAssets({ activeOnly: true });
  const liabilities = await listLiabilities({});
  const transactions = await listTransactions({});
  const allocations = (await repos.goalAllocations.list()).filter((a) => a.isActive !== false);
  const emergencyGoal = (await repos.goals.list()).find((g) => g.goalType === 'emergency_fund' && g.status !== 'archived');

  // میانگین درآمد/هزینه — واقعی اگر ماه کامل باشد، وگرنه برآورد (هرگز جمع نمی‌شوند: قاعده ۹.۷)
  const avg = monthlyAverages(transactions, { currentMonthKey: currentMonthKey() });
  const hasReal = avg.monthsCount > 0;
  const avgIncome = hasReal ? avg.incomeAvg : estimate.avgMonthlyIncomeMinor;
  const avgExpense = hasReal ? avg.expenseAvg : estimate.monthlyExpenseEstimateMinor;

  const nw = netWorthBreakdown({ accounts, assets, liabilities, baseCurrency: base, usdRateToman: rate });
  const countedDebt = liabilities.filter((l) => (l.status === 'active' || (l.status === 'archived' && (l.outstandingAmountMinor ?? 0) > 0)) && l.status !== 'forgiven' && l.status !== 'settled');
  let totalDebt = 0;
  let debtUnvalued = false;
  for (const l of countedDebt) {
    const v = toBaseMinor(l.outstandingAmountMinor ?? l.originalAmountMinor ?? 0, l.currency, base, rate);
    if (v == null) debtUnvalued = true; else totalDebt += v;
  }

  const emergency = await emergencyFundStatus();
  const coverage = emergency.coverage;

  // جریان نقدی: میانگین ماه‌های کامل اخیر (واقعی)؛ وگرنه برآورد (درآمد − هزینه) با برچسب منبع
  const netCashflow = hasReal
    ? Math.round(avg.incomeAvg - avg.expenseAvg)
    : (estimate.avgMonthlyIncomeMinor != null && estimate.monthlyExpenseEstimateMinor != null
        ? estimate.avgMonthlyIncomeMinor - estimate.monthlyExpenseEstimateMinor
        : null);
  const cashflowSource = hasReal ? 'real' : (netCashflow != null ? 'estimate' : null);

  // دارایی مولد: سرمایه‌گذاری + دیجیتال (طبق نوع) به پایه
  let productive = 0;
  for (const a of assets) {
    if (!['investment', 'digital'].includes(a.assetType)) continue;
    const v = toBaseMinor(a.currentValueMinor, a.currency, base, rate);
    if (v != null) productive += v;
  }

  // درآمد دارایی‌ها: میانگین درآمد با دسته «سود سرمایه‌گذاری»
  const cats = await listCategories({});
  const invCat = cats.find((c) => c.name === INVESTMENT_INCOME_CATEGORY && c.type === 'income');
  let investmentIncomeAvg = null;
  if (invCat && hasReal) {
    const invTx = transactions.filter((t) => t.type === 'income' && t.categoryId === invCat.id && t.baseAmountMinor != null);
    if (invTx.length > 0) {
      const fullKeys = avg.keys || [];
      const relevant = invTx.filter((t) => fullKeys.includes(t.monthKey));
      if (relevant.length > 0) {
        investmentIncomeAvg = Math.round(relevant.reduce((s, t) => s + t.baseAmountMinor, 0) / fullKeys.length);
      }
    }
  }

  const debtRatio = debtToAnnualIncomeRatio(totalDebt, avgIncome);
  const hasDebtData = (estimate.debtChecked === true) || liabilities.length > 0 || countedDebt.length > 0;

  const input = {
    hasIncomeData: avgIncome != null,
    avgMonthlyIncome: avgIncome ?? null,
    hasExpenseData: avgExpense != null,
    avgMonthlyExpense: avgExpense ?? null,
    hasDebtData,
    totalDebt,
    hasAssetsData: accounts.length > 0 || assets.length > 0,
    totalAssets: nw.assetsMinor,
    hasEmergencyData: coverage != null,
    emergencyMonths: coverage,
    hasCashflowData: netCashflow != null,
    netCashflow,
    productiveAssetsMinor: productive,
    investmentIncomeAvg,
    debtRatio,
    netWorth: nw.netWorthMinor
  };
  return { input, extra: { base, rate, avgReal: hasReal, cashflowSource, months: avg.monthsCount, nw, debtUnvalued, emergency } };
}

/**
 * ارزیابی و ثبت — با هیسترزیس (ADR-008):
 * مرحله نمایش‌داده‌شده فقط با دو ارزیابی متوالی هم‌نتیجه تغییر می‌کند.
 */
async function assessAndStore({ persist = true } = {}) {
  const { input, extra } = await gatherPyramidInputs();
  const result = assessPyramid(input);

  let displayedStage = await repos.metadata.get('pyramidDisplayedStage', null);
  let changed = false;
  let pendingConfirmation = false;

  if (result.isEligible) {
    const now = new Date().toISOString();
    // ارزیابی قبلی (برای هیسترزیس)
    const history = await historyDesc(2);
    const prevAssessment = history.find((h) => h.id) || null;

    if (displayedStage == null) {
      displayedStage = result.stage; // اولین تعیین
      changed = true;
    } else if (result.stage !== displayedStage) {
      // نوسان کوچک (±۱۰٪ آستانه) → تغییر فوری نه؛ دو ارزیابی متوالی لازم است
      const prevSame = prevAssessment && prevAssessment.isEligible && prevAssessment.stage === result.stage;
      if (prevSame) {
        displayedStage = result.stage;
        changed = true;
      } else {
        pendingConfirmation = true;
      }
    }
    if (persist) {
      const record = {
        id: newId('pa'),
        assessedAt: now,
        stage: result.stage,
        isEligible: result.isEligible,
        missingData: result.missingData,
        inputSummary: result.inputSummary,
        reasons: result.reasons || [],
        ruleSetVersion: result.ruleSetVersion,
        explanation: result.explanation,
        nextStageRequirements: result.nextStageRequirements,
        thresholds: result.thresholds,
        createdAt: now
      };
      await repos.pyramidAssessments.create(record);
      if (changed) await repos.metadata.set('pyramidDisplayedStage', displayedStage);
    }
  }

  return { result, displayedStage, changed, pendingConfirmation, extra };
}

async function historyDesc(limit = 50) {
  const all = await repos.pyramidAssessments.list();
  return all.sort((a, b) => (b.assessedAt || '').localeCompare(a.assessedAt || '')).slice(0, limit);
}

function stageInfo(stage) {
  if (stage === 'unknown' || stage == null) return null;
  return PYRAMID_STAGES.find((s) => s.stage === stage) || null;
}

  HM.Services = HM.Services || {};
  HM.Services.Pyramid = HM.Services.Pyramid || {};
  HM.Services.Pyramid = { gatherPyramidInputs, assessAndStore, historyDesc, stageInfo, PYRAMID_STAGES };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Services.Pyramid;
})(typeof window !== 'undefined' ? window : globalThis);
