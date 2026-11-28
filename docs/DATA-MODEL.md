# مدل داده (DATA-MODEL)

نسخه Schema: 2 · وضعیت: مبنای اجرای MVP · وابسته به: `PRD.md` فصل ۸

## 1. قواعد مدل‌سازی

- هر رکورد `id` یکتا (ULID-like: `timestamp + random`، مرتب‌شده بر اساس زمان) دارد.
- مبلغ پولی همیشه `Minor` صحیح در کوچک‌ترین واحد تعریف‌شده: تومان → «هزار تومان» به‌عنوان minor؟ **خیر** — برای اجتناب از اعداد نجومی و خطای ممیز شناور، مبنای ذخیره تومانِ صحیح است (`amountMinor` = تعداد تومان صحیح)؛ برای دلار، minor = سنت. تبدیل نمایش فقط در فرمتر.
- `null` یعنی «نامشخص»؛ صفر مقدار واقعی صفر است. این دو هرگز یکی نمی‌شوند.
- تاریخ‌ها به شکل استاندارد ISO 8601 (مثلاً `2025-11-28`) ذخیره و فقط در UI به شمسی/میلادی و ارقام فارسی/لاتین تبدیل می‌شوند.
- سوابق مالی حذف فیزیکی نمی‌شوند؛ آرشیو (`archivedAt`/وضعیت) مبنای خروج از محاسبات است. (حذف کامل فقط برای رکورد اشتباهِ بدون اثر، یا با مسیر اصلاح معکوس.)
- ارتباط‌ها با ID؛ حذف منبع دارای ارجاع فعال ممنوع تا تعیین تکلیف.
- عملیات چندرکوردی در یک تراکنش اتمیک IndexedDB.

## 2. Object Stores و ایندکس‌ها

| Store | کلید | ایندکس‌ها |
| --- | --- | --- |
| `profiles` | `id` | — |
| `accounts` | `id` | `isActive`, `currency`, `by-status-currency[isActive,currency]` |
| `categories` | `id` | `type`, `isActive`, `by-type-active[type,isActive]` |
| `transactions` | `id` | `effectiveDate`, `type`, `categoryId`, `currency`, `accountId`, `by-month[effectiveMonthKey]`, `by-type-month[type,effectiveMonthKey]` |
| `exchangeRates` | `id` | `by-pair-date[baseCurrency,quoteCurrency,effectiveAt]`, `active` |
| `assets` | `id` | `isActive`, `assetType`, `accountId`, `by-status-type[isActive,assetType]` |
| `liabilities` | `id` | `status`, `currency`, `by-status[status,currency]` |
| `goals` | `id` | `status`, `priority`, `targetDate`, `by-status-priority[status,priority]` |
| `goalAllocations` | `id` | `goalId`, `by-source[sourceType,sourceId]`, `by-goal-source[goalId,sourceType,sourceId]` |
| `budgets` | `id` | `by-period-scope[periodKey,scope,categoryId]` |
| `coachRecommendations` | `id` | `status`, `ruleId`, `by-status-created[status,createdAt]`, `by-rule-status[ruleId,status]` |
| `pyramidAssessments` | `id` | `assessedAt`, `stage` |
| `monthlySnapshots` | `id` | `monthKey` (unique) |
| `accountEffects` | `id` | `refId` (unique), `accountId`, `by-account-date[accountId,appliedAt]` |
| `appMetadata` | `key` | — |

> `accountEffects` (v2) برای اثرهای صریح حسابی و Idempotency/اصلاح معکوس است — مستند در `DECISIONS.md` (ADR-007).

`transactions.effectiveMonthKey`: کلید ماه شمسی (`jYYYY-jMM`) که هنگام ثبت/ویرایش محاسبه و ذخیره می‌شود تا فیلتر ماه بدون اسکن کامل باشد.

## 3. موجودیت‌ها (فیلدها)

### UserProfile (`profiles`)
`id, displayName, baseCurrency('IRR'|'USD'), calendarType('jalali'|'gregorian'), digitStyle('fa'|'en'), createdAt, updatedAt, onboardingStatus('welcome'|'profile-done'|'assessment-done'|'skipped'|'completed')`

### Account (`accounts`)
`id, name, currency, openingBalanceMinor|null, currentBalanceMinor|null, balanceMode('manual'), isActive, createdAt, updatedAt, archivedAt|null`
- `currentBalanceMinor=null` یعنی موجودی نامشخص (نه صفر) — در جمع‌ها حذف و در UI «ثبت نشده» نمایش داده می‌شود.
- حذف حساب دارای تخصیص فعال ممنوع.

### Category (`categories`)
`id, name, type('income'|'expense'), icon, isDefault, isActive, createdAt, updatedAt`
- Seed: هزینه (خوراک، حمل‌ونقل، مسکن، قبض‌ها، سلامت، پوشاک، تفریح، آموزش، هدیه، سایر) + درآمد (حقوق، دستمزد، کسب‌وکار، اجاره، سود سرمایه‌گذاری، سایر) + نوع دارایی (نقد، طلا، ارز، ملک، خودرو، سرمایه‌گذاری، دیجیتال، طلب، کالای ارزشمند، سایر).
- دسته استفاده‌شده (دارای تراکنش/دارایی) فقط آرشیو می‌شود.

### Transaction (`transactions`)
`id, type('income'|'expense'), amountMinor, currency, baseAmountMinor|null, exchangeRateId|null, categoryId, accountId|null, source|null, note|null, effectiveDate(ISO), entryMode('quick'|'detailed'|'ranged'), periodStart|null, periodEnd|null, createdAt, updatedAt, archivedAt|null`
- تراکنش با حساب → اثر صریح روی حساب.
- بازه‌ای: فقط در یک ماه شمسی مجاز است.

### ExchangeRate (`exchangeRates`)
`id, baseCurrency, quoteCurrency, rate(عدد > 0), effectiveAt, createdAt, isCurrent`
- جهت یکتا: `baseCurrency='USD', quoteCurrency='IRR'` یعنی ۱ دلار = X تومان.

### Asset (`assets`)
`id, name, categoryId|null, assetType('cash'|'gold'|'currency'|'realestate'|'vehicle'|'investment'|'digital'|'receivable'|'valuable'|'other'|'account'), valuationMode('total'|'quantity_unit'), currency, currentValueMinor|null, quantity|null, unitPriceMinor|null, purchasePriceMinor|null, purchaseDate|null, accountId|null, liquidity('high'|'medium'|'low'), isActive, archivedReason|null('sold'|'transferred'|'lost'|'other'), createdAt, updatedAt, archivedAt|null`
- `assetType='account'`: آینه حساب؛ از جمع دارایی حذف (جلوگیری از دوباره‌شماری).
- `assetType='cash'` بدون حساب: وجه فیزیکی؛ شمرده می‌شود.
- ارز ثالث: `currentValueMinor` با آن ارز می‌ماند تا نرخ معتبر ثبت شود؛ در مجموع پایه «ارزش‌گذاری‌نشده».

### Liability (`liabilities`)
`id, title, originalAmountMinor, currency, paidAmountMinor, outstandingAmountMinor, receivedAccountId|null, status('active'|'settled'|'archived'|'forgiven'), note|null, createdAt, updatedAt, settledAt|null, archivedAt|null`

### FinancialGoal (`goals`)
`id, title, goalType('emergency_fund'|'custom'), targetAmountMinor, currency, fundedAmountMinor, targetDate|null, priority(int), status('active'|'completed'|'paused'|'archived'), note|null, createdAt, updatedAt, completedAt|null, archivedAt|null`

### GoalAllocation (`goalAllocations`)
`id, goalId, sourceType('account'|'asset'), sourceId, allocatedAmountMinor, currency, isActive, createdAt, updatedAt`
- اعتبارسنجی: Σ تخصیص فعال هر منبع ≤ مقدار فعلی منبع.

### Budget (`budgets`)
`id, periodKey('jYYYY-jMM'), scope('overall'|'category'), categoryId|null, plannedAmountMinor, currency, carryForwardAmountMinor, createdAt, updatedAt`

### CoachRecommendation (`coachRecommendations`)
`id, ruleId, priority('primary'|'supporting'), title, explanation, expectedImpact, status('active'|'accepted'|'dismissed'|'postponed'|'completed'), suggestedAction{page, params}, userAction|null, postponeUntil|null, createdAt, updatedAt`

### PyramidAssessment (`pyramidAssessments`)
`id, assessedAt, stage(1..6|'unknown'), isEligible, missingData[], inputSummary{}, ruleSetVersion, explanation, nextStageRequirements[], createdAt`

### MonthlySnapshot (`monthlySnapshots`)
`id, monthKey(unique), snapshotAt, baseCurrency, totalAssetsMinor, totalLiabilitiesMinor, netWorthMinor, incomeMinor, expenseMinor, savingsMinor, goalStates[], pyramidStage|null, exchangeRates{}, calculationVersion, isFinal`
- `isFinal=true` برای ماه‌های گذشته؛ Snapshot ماه جاری با تغییر داده بازسازی می‌شود.

### AccountEffect (`accountEffects`) — v2
`id, accountId, refId(unique — شناسه عملیات مالی), refType('transaction'|'asset_buy'|'asset_sell'|'liability_payment'|'liability_received'|'correction'), deltaMinor (±), currency, reversalOf|null, appliedAt, note|null`

### AppMetadata (`appMetadata`)
کلیدهای شناخته‌شده:
- `settings`: تنظیمات UI سبک (همچنین آینه در LocalStorage برای boot سریع).
- `initialAssessment`: `{avgMonthlyIncomeMinor|null, monthlyExpenseEstimateMinor|null, capturedAt, source:'onboarding'}`.
- `schemaVersion`, `lastBackupAt`, `lastCalcRebuildAt`, `pyramidDisplayedStage` (مرحله پایدارشده برای هیسترزیس).

## 4. Value Objectها (لایه Domain، بدون ذخیره‌سازی)

- `Money {amountMinor, currency}` — جمع دو ارز متمایز بدون تبدیل صریح → خطای دامنه.
- `ExchangeRateValue {base, quote, rate}`.
- `DateRange`, `JalaliMonthKey`.
- `NetWorthBreakdown {assetsMinor, liabilitiesMinor, netWorthMinor, unvalued[], excludedMirrors[]}`.
- `AllocationSummary {allocatedMinor, freeMinor, sources[]}`.
- `CalculationResult {value, components, version}`.

## 5. Migration

- v1 → v2: افزودن `accountEffects` + ایندکس‌های مرکب (بدون تخریب داده).
- v2 → v3: بازسازی ایندکس‌های یکتای `monthlySnapshots.monthKey` و `accountEffects.refId` (در v1/v2 با keyPath نامعتبر ساخته شده بودند) + حذف رکوردهای تکراری Snapshot. این ایندکس‌ها برای «یک Snapshot در هر ماه» و Idempotency اثرهای حسابی حیاتی‌اند.
- Runner: `infrastructure/migrations.js` با تست ارتقا/شکست؛ نسخه فعلی در `appMetadata.schemaVersion`.
- محدوده قابل بازیابی Backup: schema نسخه ۱ تا ۳.
