/* eslint-disable */
// domain/coach-rules.js — classic script (بدون ES Module)؛ namespace: HM.Domain.CoachRules
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است

// کاتالوگ قواعد مربی مالی (PRD §10.11) — نسخه‌دار؛ یک اقدام اصلی + چند تکمیلی
const COACH_RULESET_VERSION = 1;

/**
 * ورودی: وضعیت مالی خلاصه‌شده (همان ورودی هرم + داده‌های تکمیلی)
 * خروجی: فهرست پیشنهادها به‌ترتیب اولویت؛ اولین مورد primary است.
 */
function evaluateCoachRules(input) {
  const out = [];
  const {
    pyramidEligible, pyramidStage, emergencyMonths,
    netCashflow, debtRatio, hasAnyIncome,
    hasOverallBudget, topExpenseCategory, lastBackupAt,
    overdueGoals = [], incompleteItems = [], hasProductiveAssets,
    transactionsCount
  } = input;

  // COACH-01: داده ناقص — همیشه مقدم بر هر توصیه عملیاتی (شفافیت)
  if (incompleteItems.length > 0) {
    out.push({
      ruleId: 'COACH-01', priority: 'supporting',
      title: 'تکمیل اطلاعات مالی',
      explanation: `برای ارزیابی دقیق جایگاه و پیشنهادهای متناسب، این موارد هنوز ثبت نشده‌اند: ${incompleteItems.map((i) => i.label).join('، ')}.`,
      expectedImpact: 'با تکمیل داده، ارزیابی هرم و پیشنهادها دقیق‌تر می‌شود.',
      suggestedAction: { page: '#/onboarding?step=assessment', label: 'تکمیل اطلاعات' },
      cadence: 'monthly'
    });
  }

  // COACH-02/03: ضربه‌گیر — اقدام اصلی تا رسیدن به ۳ ماه
  if (emergencyMonths != null && pyramidStage !== 'unknown' && pyramidStage < 4) {
    if (emergencyMonths < 1) {
      out.push({
        ruleId: 'COACH-02', priority: 'primary',
        title: 'ایجاد ضربه‌گیر اقتصادی',
        explanation: 'هیچ ذخیره نقدشونده‌ای برای شرایط اضطراری ندارید. کوچک‌ترین اتفاق پیش‌بینی‌نشده می‌تواند به بدهی جدید بینجامد.',
        expectedImpact: 'حتی یک ماه هزینه ذخیره، ریسک ورود به چرخه بدهی را به‌طور محسوس کاهش می‌دهد.',
        suggestedAction: { page: '#/goals', label: 'تعریف هدف ضربه‌گیر' },
        cadence: 'weekly'
      });
    } else if (emergencyMonths < 3) {
      out.push({
        ruleId: 'COACH-03', priority: 'primary',
        title: `ادامه تقویت ضربه‌گیر (فعلاً ${Math.round(emergencyMonths * 10) / 10} ماه)`,
        explanation: 'شرط اصلی ورود به مرحله «امنیت مالی»، ذخیره نقدشونده حداقل سه‌ماهه است؛ به پوشش فعلی ${Math.floor(emergencyMonths)} ماه نرسیده‌اید.',
        expectedImpact: 'رسیدن به پوشش ۳ ماهه، تاب‌آوری مالی در برابر شوک‌های متداول را کامل می‌کند.',
        suggestedAction: { page: '#/goals', label: 'مشاهده هدف ضربه‌گیر' },
        cadence: 'weekly'
      });
    }
  }

  // COACH-04: جریان نقدی منفی — اقدام اصلی جایگزین
  if (netCashflow != null && netCashflow < 0 && !(emergencyMonths != null && emergencyMonths < 1)) {
    out.push({
      ruleId: 'COACH-04', priority: 'primary',
      title: 'بازبینی الگوی هزینه‌ها',
      explanation: `خروجی ماه‌های اخیر از ورودی بیشتر است. بزرگ‌ترین دسته هزینه${topExpenseCategory ? ` «${topExpenseCategory}»` : ''} نقطه شروع خوبی برای بازبینی است.`,
      expectedImpact: 'کاهش حتی ۱۰٪ در بزرگ‌ترین دسته هزینه، جریان نقدی را به سمت مثبت حرکت می‌دهد.',
      suggestedAction: { page: '#/reports', label: 'گزارش دسته‌بندی هزینه' },
      cadence: 'weekly'
    });
  }

  // COACH-05: فشار بدهی
  if (debtRatio != null && debtRatio >= 0.5) {
    out.push({
      ruleId: 'COACH-05', priority: 'supporting',
      title: 'برنامه پرداخت بدهی',
      explanation: `نسبت بدهی به درآمد سالانه ${Math.round(debtRatio * 100)}٪ است؛ بالای ۵۰٪ معمولاً یعنی تعهدات جریان مالی را تحت فشار قرار داده‌اند.`,
      expectedImpact: 'پرداخت اولویت‌دار بدهی‌ها، بار بهره و ریسک را کاهش می‌دهد و مسیر رسیدن به توانایی مالی را باز می‌کند.',
      suggestedAction: { page: '#/liabilities', label: 'فهرست بدهی‌ها' },
      cadence: 'monthly'
    });
  }

  // COACH-06: درآمد ثبت‌نشده
  if (!hasAnyIncome && transactionsCount === 0) {
    out.push({
      ruleId: 'COACH-06', priority: 'primary',
      title: 'ثبت منبع درآمد',
      explanation: 'هنوز هیچ درآمدی ثبت نشده است. بدون تصویر درآمد، هیچ ارزیابی رشد مالی دقیقی ممکن نیست.',
      expectedImpact: 'ثبت درآمد، پایه تمام محاسبات مسیر رشد است.',
      suggestedAction: { page: '#/transactions?add=income', label: 'ثبت درآمد' },
      cadence: 'weekly'
    });
  }

  // COACH-07: نبود بودجه
  if (!hasOverallBudget && transactionsCount > 0) {
    out.push({
      ruleId: 'COACH-07', priority: 'supporting',
      title: 'تعریف بودجه ماهانه',
      explanation: 'برای ماه جاری بودجه‌ای تعریف نشده است. بودجه ساده، تصمیم‌گیری روزمره را آسان‌تر می‌کند.',
      expectedImpact: 'بودجه‌بندی معمولاً جلوی نشتی‌های هزینه‌ای بی‌توجه را می‌گیرد.',
      suggestedAction: { page: '#/budget', label: 'تعریف بودجه' },
      cadence: 'monthly'
    });
  }

  // COACH-08: Backup
  if (!lastBackupAt) {
    out.push({
      ruleId: 'COACH-08', priority: 'supporting',
      title: 'گرفتن پشتیبان از داده‌ها',
      explanation: 'داده‌ها فقط در همین مرورگر ذخیره می‌شوند و پاک‌شدن داده مرورگر می‌تواند آن‌ها را از بین ببرد. هنوز Backup‌ای گرفته نشده است.',
      expectedImpact: 'یک فایل JSON کوچک، کل اطلاعات مالی شما را نجات‌پذیر می‌کند.',
      suggestedAction: { page: '#/settings', label: 'خروجی Backup' },
      cadence: 'monthly'
    });
  }

  // COACH-09: بعد از امنیت، شروع انباشت
  if (pyramidEligible && pyramidStage === 4 && !hasProductiveAssets) {
    out.push({
      ruleId: 'COACH-09', priority: 'primary',
      title: 'شروع انباشت دارایی مولد',
      explanation: 'امنیت مالی رسیدید؛ مرحله بعد «انباشت ثروت» است که به داشتن دارایی مولد و سرمایه‌گذاری نیاز دارد.',
      expectedImpact: 'شروع سرمایه‌گذاری منظم حتی کوچک، پایه رشد compound در بلندمدت است.',
      suggestedAction: { page: '#/assets?add=investment', label: 'ثبت سرمایه‌گذاری' },
      cadence: 'monthly'
    });
  }

  // COACH-10: هدف عقب‌افتاده
  if (overdueGoals.length > 0) {
    const g = overdueGoals[0];
    out.push({
      ruleId: 'COACH-10', priority: 'supporting',
      title: `بازبینی هدف «${g.title}»`,
      explanation: `هدف «${g.title}» از موعدش گذشته اما همچنان فعال است؛ تعیین تکلیف آن (تمدید، توقف یا بایگانی) تصویر اهداف را واقعی نگه می‌دارد.`,
      expectedImpact: 'اهداف واقع‌بینانه، انگیزه و دقت برنامه‌ریزی را حفظ می‌کنند.',
      suggestedAction: { page: '#/goals', label: 'مشاهده اهداف' },
      cadence: 'monthly'
    });
  }

  // فقط یک اقدام اصلی
  const primary = out.find((r) => r.priority === 'primary');
  const supporting = out.filter((r) => r !== primary);
  if (primary) { supporting.unshift(primary); }
  return supporting.map((r, i) => ({ ...r, order: i }));
}

/** برنامه بازبینی: دسته‌بندی بر اساس دوره */
function coachProgram(recommendations) {
  return {
    daily: [], // ثبت سریع هزینه — از طریق دکمه + (قاعده سادگی)
    weekly: recommendations.filter((r) => r.cadence === 'weekly'),
    monthly: recommendations.filter((r) => r.cadence === 'monthly')
  };
}

  HM.Domain = HM.Domain || {};
  HM.Domain.CoachRules = HM.Domain.CoachRules || {};
  HM.Domain.CoachRules = { COACH_RULESET_VERSION, evaluateCoachRules, coachProgram };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Domain.CoachRules;
})(typeof window !== 'undefined' ? window : globalThis);
