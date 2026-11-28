/* eslint-disable */
// domain/completeness.js — classic script (بدون ES Module)؛ namespace: HM.Domain.Completeness
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است

// ارزیابی کامل بودن داده (PRD §10.3، §10.10) — درصد، موارد باقی‌مانده و لینک مستقیم
function evaluateCompleteness({
  profile, initialAssessment, accounts, assets, liabilities,
  transactionsCount, hasEmergencyGoal, exchangeRateNeeded, hasUsableRate
}) {
  const items = [
    {
      key: 'profile', label: 'پروفایل پایه (نام و ارز)',
      done: !!(profile && profile.displayName && profile.baseCurrency),
      link: '#/settings'
    },
    {
      key: 'income', label: 'میانگین درآمد ماهانه',
      done: !!(initialAssessment && initialAssessment.avgMonthlyIncomeMinor != null) || transactionsCount > 0,
      link: '#/onboarding?step=assessment'
    },
    {
      key: 'expense', label: 'هزینه ماهانه',
      done: !!(initialAssessment && initialAssessment.monthlyExpenseEstimateMinor != null) || transactionsCount > 0,
      link: '#/transactions'
    },
    {
      key: 'accounts', label: 'ثبت حساب‌های بانکی/نقدی',
      done: Array.isArray(accounts) && accounts.some((a) => a.isActive && a.currentBalanceMinor != null),
      link: '#/accounts'
    },
    {
      key: 'assets', label: 'ثبت دارایی‌ها (غیرنقدی)',
      done: (Array.isArray(assets) && assets.some((a) => a.isActive)) || (Array.isArray(accounts) && accounts.some((a) => a.isActive && a.currentBalanceMinor != null)),
      link: '#/assets'
    },
    {
      key: 'liabilities', label: 'تعیین تکلیف بدهی‌ها (ثبت یا «بدون بدهی»)',
      done: Array.isArray(liabilities) && (liabilities.length > 0 || (initialAssessment && initialAssessment.debtChecked === true)),
      link: '#/liabilities'
    },
    {
      key: 'emergency', label: 'هدف ضربه‌گیر اقتصادی',
      done: !!hasEmergencyGoal,
      link: '#/goals'
    }
  ];
  if (exchangeRateNeeded) {
    items.push({ key: 'rate', label: 'نرخ دلار/تومان', done: !!hasUsableRate, link: '#/settings' });
  }
  const doneCount = items.filter((i) => i.done).length;
  const pct = Math.round((doneCount / items.length) * 100);
  const remaining = items.filter((i) => !i.done);
  return { pct, doneCount, total: items.length, items, remaining };
}

  HM.Domain = HM.Domain || {};
  HM.Domain.Completeness = HM.Domain.Completeness || {};
  HM.Domain.Completeness = { evaluateCompleteness };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Domain.Completeness;
})(typeof window !== 'undefined' ? window : globalThis);
