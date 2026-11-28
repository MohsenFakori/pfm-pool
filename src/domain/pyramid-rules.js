/* eslint-disable */
// domain/pyramid-rules.js — classic script (بدون ES Module)؛ namespace: HM.Domain.PyramidRules
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است

// موتور قواعد هرم درآمدی (PRD §10.10) — نسخه‌دار، شفاف، آستانه‌های اولیه قابل تنظیم
// هیچ مرحله‌ای با داده ناکافی اعلام نمی‌شود (Completeness Gate).
const PYRAMID_RULESET_VERSION = 1;

const PYRAMID_STAGES = [
  {
    stage: 1, key: 'no_income', name: 'بی‌درآمدی',
    short: 'نبود درآمد مستقل قابل اتکا',
    description: 'درآمد مستمری برای پوشش هزینه‌های زندگی ثبت نشده و وضعیت مالی به منابع بیرونی (حمایت دیگران، پس‌انداز قبلی یا قرض) وابسته است. اولین گام رشد مالی، ایجاد و تثبیت یک منبع درآمد است.',
    exitCondition: 'داشتن درآمد ماهانه مستقل و ثبت آن در اپ',
    weakness: 'وابستگی کامل به منابع بیرونی',
    actions: ['ثبت هر منبع درآمد حتی کوچک', 'برآورد هزینه ماهانه برای شناخت حداقل لازم', 'برنامه‌ریزی برای ایجاد درآمد پایدار']
  },
  {
    stage: 2, key: 'debt_burden', name: 'بدهکاری',
    short: 'تعهدات، فشار قابل توجه وارد می‌کنند',
    description: 'درآمدی وجود دارد اما بدهی‌ها یا جریان نقدی منفی، فشار قابل توجهی روی مالیات زندگی وارد می‌کنند و امکان پس‌انداز جدی را می‌گیرند.',
    exitCondition: 'کنترل بدهی پرریسک (نسبت بدهی به درآمد سالانه زیر ۵۰٪) و مثبت شدن جریان نقدی',
    weakness: 'خروج نقدی بیشتر از ورودی یا تعهد سنگین',
    actions: ['فهرست کامل بدهی‌ها و نرخ‌ها', 'برنامه پرداخت اولویت‌دار', 'توقف بدهی جدید', 'ثبت روزانه هزینه‌ها برای شناخت نشتی']
  },
  {
    stage: 3, key: 'capability', name: 'توانایی مالی',
    short: 'درآمد هزینه‌ها را می‌پوشاند؛ ذخیره کافی نیست',
    description: 'درآمد هزینه زندگی را پوشش می‌دهد و امکان پس‌انداز هست، اما ذخیره اضطراری کافی (حداقل ۳ ماه هزینه) هنوز ساخته نشده است؛ یک اتفاق پیش‌بینی‌نشده می‌تواند جایگاه را به عقب برگرداند.',
    exitCondition: 'ذخیره نقدشونده ≥ ۳ ماه هزینه زندگی',
    weakness: 'نبود ضربه‌گیر اقتصادی کافی',
    actions: ['تعیین هدف ضربه‌گیر ۳ ماهه', 'تخصیص خودکار بخشی از پس‌انداز به ضربه‌گیر', 'ثبت منظم هزینه‌ها']
  },
  {
    stage: 4, key: 'security', name: 'امنیت مالی',
    short: 'درآمد پایدار، بدهی کنترل‌شده، ضربه‌گیر کامل',
    description: 'درآمد نسبتاً پایدار است، بدهی پرریسک کنترل شده و ذخیره اضطراری حداقل سه‌ماهه دارید. شوک‌های متداول مالی دیگر تهدید وجودی نیستند.',
    exitCondition: 'ذخیره ≥ ۶ ماه + شروع انباشت دارایی مولد با جریان نقدی مثبت پایدار',
    weakness: 'رشد دارایی مولد هنوز آغاز نشده',
    actions: ['تکمیل ضربه‌گیر ۶ ماهه', 'شروع سرمایه‌گذاری منظم', 'بازبینی بیمه‌ها و پوشش ریسک']
  },
  {
    stage: 5, key: 'wealth_building', name: 'انباشت ثروت',
    short: 'امنیت + رشد مستمر دارایی مولد',
    description: 'علاوه بر امنیت مالی، دارایی‌های مولد و سرمایه‌گذاری با روند صعودی دارید و بخشی از درآمد به‌صورت مستمر به دارایی تبدیل می‌شود.',
    exitCondition: 'درآمد ماهانه دارایی‌ها ≥ هزینه ماهانه زندگی',
    weakness: 'وابستگی هنوز به کار فعال برای هزینه‌های معمول',
    actions: ['افزایش سهم سرمایه‌گذاری از درآمد', 'تنوع‌بخشی دارایی‌ها', 'پایش منظم بازده', 'ثبت درآمد سرمایه‌گذاری در اپ']
  },
  {
    stage: 6, key: 'freedom', name: 'آزادی مالی',
    short: 'دارایی‌ها هزینه زندگی را می‌پوشانند',
    description: 'درآمد دارایی‌ها و سرمایه‌گذاری‌ها هزینه زندگی را می‌پوشاند و وابستگی به کار فعال برای هزینه‌های معمول به‌شدت کاهش یافته است.',
    exitCondition: '—',
    weakness: 'حفظ و مدیریت دارایی و پایش تورم هزینه‌ها',
    actions: ['پایش سالانه نسبت درآمد دارایی به هزینه', 'بازبینی تخصیص دارایی‌ها', 'مدیریت سبک زندگی متناسب با بازده']
  }
];

const PYRAMID_THRESHOLDS = {
  emergencyBaseMonths: 3,
  emergencyExtendedMonths: 6,
  debtRatioHigh: 0.5,       // نسبت بدهی به درآمد سالانه
  smallFluctuation: 0.1     // نوسان ±۱۰٪ آستانه مرحله را فوری عوض نمی‌کند (هیسترزیس)
};

/** ورودی موتور — همه مبالغ minor ارز پایه */
function assessPyramid(input) {
  const {
    avgMonthlyIncome, hasIncomeData,
    avgMonthlyExpense, hasExpenseData,
    totalDebt, hasDebtData,
    totalAssets, hasAssetsData,
    emergencyMonths, hasEmergencyData,
    netCashflow, hasCashflowData,
    productiveAssetsMinor, investmentIncomeAvg
  } = input;

  // ---- Completeness Gate ----
  const missing = [];
  if (!hasIncomeData || avgMonthlyIncome == null) missing.push({ key: 'income', label: 'میانگین درآمد ماهانه', link: '#/onboarding?step=assessment' });
  if (!hasExpenseData || avgMonthlyExpense == null) missing.push({ key: 'expense', label: 'هزینه ماهانه (برآورد یا تراکنش)', link: '#/transactions' });
  if (!hasDebtData || totalDebt == null) missing.push({ key: 'debt', label: 'مجموع بدهی', link: '#/liabilities' });
  if (!hasAssetsData || totalAssets == null) missing.push({ key: 'assets', label: 'دارایی‌ها و حساب‌ها', link: '#/assets' });
  if (!hasEmergencyData || emergencyMonths == null) missing.push({ key: 'emergency', label: 'ذخیره نقدشونده', link: '#/goals' });
  if (!hasCashflowData || netCashflow == null) missing.push({ key: 'cashflow', label: 'جریان نقدی ماه‌های اخیر', link: '#/transactions' });

  const inputSummary = {
    avgMonthlyIncome, avgMonthlyExpense, totalDebt, totalAssets,
    emergencyMonths, netCashflow, productiveAssetsMinor, investmentIncomeAvg,
    debtRatio: input.debtRatio ?? null, netWorth: input.netWorth ?? null
  };

  if (missing.length > 0) {
    return {
      stage: 'unknown', isEligible: false, missingData: missing, inputSummary,
      explanation: 'برای اعلام جایگاه هرم، داده‌های لازم کافی نیست. با تکمیل موارد زیر ارزیابی دقیق‌تر می‌شود.',
      nextStageRequirements: missing.map((m) => m.label),
      ruleSetVersion: PYRAMID_RULESET_VERSION,
      thresholds: PYRAMID_THRESHOLDS
    };
  }

  // ---- شاخص‌ها ----
  const income = avgMonthlyIncome;
  const expense = avgMonthlyExpense;
  const debtRatio = input.debtRatio ?? (income > 0 ? totalDebt / (income * 12) : null);
  const netWorth = input.netWorth ?? (totalAssets - totalDebt);
  const coverage = emergencyMonths;
  const th = PYRAMID_THRESHOLDS;

  const reasons = [];
  const reqFor = (stage) => {
    switch (stage) {
      case 2: return ['کنترل نسبت بدهی به درآمد سالانه زیر ۵۰٪', 'مثبت شدن جریان نقدی ماهانه'];
      case 3: return ['جریان نقدی مثبت (درآمد بیشتر از هزینه)', 'کنترل بدهی و مثبت شدن ارزش خالص'];
      case 4: return ['رسیدن ذخیره نقدشونده به ۳ ماه هزینه', 'حفظ جریان نقدی مثبت', 'نسبت بدهی زیر ۵۰٪'];
      case 5: return ['رسیدن ذخیره به ۶ ماه هزینه', 'داشتن دارایی مولد/سرمایه‌گذاری', 'جریان نقدی مثبت پایدار'];
      case 6: return ['درآمد ماهانه دارایی‌ها ≥ هزینه ماهانه زندگی'];
      default: return ['ایجاد و ثبت درآمد مستقل'];
    }
  };

  let stage = 1;
  let explanation = '';

  if (income <= 0) {
    stage = 1;
    explanation = 'درآمد مستقل قابل اتکایی ثبت نشده است؛ طبق تعریف مرحله اول، جایگاه شما «بی‌درآمدی» است. با ثبت هر منبع درآمد، ارزیابی به‌روز می‌شود.';
  } else {
    // گیت مرحله ۲ (بدهکاری): فشار قابل توجه بر جریان مالی — قبل از هر مرحله بالاتر بررسی می‌شود
    // (پیش‌نیاز پیشرفت: خروج از زیر فشار بدهی/جریان منفی)
    const debtPressure = (debtRatio != null && debtRatio >= th.debtRatioHigh) || netWorth < 0 || netCashflow < 0;

    const invIncomeOk = investmentIncomeAvg != null && expense > 0 && investmentIncomeAvg >= expense;
    const s5ok = coverage >= th.emergencyExtendedMonths
      && (productiveAssetsMinor ?? 0) > 0
      && netCashflow > 0
      && !debtPressure
      && coverage >= th.emergencyBaseMonths;
    const s4ok = !debtPressure
      && coverage >= th.emergencyBaseMonths
      && netCashflow >= 0;
    const s3ok = !debtPressure;

    if (invIncomeOk && s4ok) {
      stage = 6;
      explanation = 'میانگین درآمد ماهانه دارایی‌ها و سرمایه‌گذاری‌ها هزینه زندگی را پوشش می‌دهد؛ مشخصه مرحله «آزادی مالی».';
    } else if (s5ok) {
      stage = 5;
      explanation = 'ضربه‌گیر شش‌ماهه کامل، دارایی مولد و جریان نقدی مثبت دارید؛ مشخصه مرحله «انباشت ثروت».';
    } else if (s4ok) {
      stage = 4;
      explanation = 'درآمد هزینه‌ها را پوشش می‌دهد، بدهی کنترل‌شده است و ذخیره اضطراری حداقل سه‌ماهه دارید؛ مشخصه مرحله «امنیت مالی».';
    } else if (s3ok) {
      stage = 3;
      reasons.push(`ذخیره نقدشونده فعلی ${fmtM(coverage)} ماه هزینه است (کمتر از ۳ ماه)`);
      explanation = 'درآمد هزینه زندگی را می‌پوشاند و امکان پس‌انداز هست، اما ذخیره اضطراری کافی نیست؛ مشخصه مرحله «توانایی مالی».';
    } else {
      stage = 2;
      if (debtRatio != null && debtRatio >= th.debtRatioHigh) reasons.push(`نسبت بدهی به درآمد سالانه ${Math.round(debtRatio * 100)}٪ است (≥۵۰٪)`);
      if (netWorth < 0) reasons.push('ارزش خالص منفی است (بدهی بیش از دارایی)');
      if (netCashflow < 0) reasons.push('جریان نقدی ماه‌های اخیر منفی است');
      explanation = 'درآمدی دارید اما تعهدات یا جریان نقدی منفی فشار قابل توجه وارد می‌کنند؛ مشخصه مرحله «بدهکاری».';
    }
  }

  const nextStageRequirements = stage < 6 ? reqFor(stage + 1) : ['حفظ و مدیریت جایگاه فعلی'];
  return {
    stage, isEligible: true, missingData: [], inputSummary, reasons,
    explanation, nextStageRequirements,
    ruleSetVersion: PYRAMID_RULESET_VERSION,
    thresholds: PYRAMID_THRESHOLDS
  };
}

function fmtM(months) {
  const v = Math.round(months * 10) / 10;
  return String(v);
}

  HM.Domain = HM.Domain || {};
  HM.Domain.PyramidRules = HM.Domain.PyramidRules || {};
  HM.Domain.PyramidRules = { PYRAMID_RULESET_VERSION, PYRAMID_STAGES, PYRAMID_THRESHOLDS, assessPyramid };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Domain.PyramidRules;
})(typeof window !== 'undefined' ? window : globalThis);
