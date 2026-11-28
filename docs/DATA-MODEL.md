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

---

# الحاقیه 2.0 — مدل داده سروری و چندکاربره

## اصول
MySQL مرجع نهایی داده حساب است و IndexedDB replica/cache و Outbox کلاینت. تمام رکوردهای متعلق به کاربر user_id دارند که فقط از principal احراز‌شده سرور تعیین می‌شود. شناسه‌ها UUID، مبالغ integer تومان، زمان‌ها UTC و عملیات چندمرحله‌ای transaction هستند. رکوردهای sync دارای version و created_at/updated_at و حذف همگام‌شونده دارای deleted_at/tombstone هستند.

## هویت
- users: id, name, email?, phone?, password_hash, verification fields, status, last_login_at, timestamps. روش نهایی شناسه ورود (ایمیل/موبایل) باید قبل از UX ثبت‌نام تثبیت شود.
- user_profiles: id, user_id unique, display_name, base_currency=IRT, calendar_type, digit_style, onboarding_status, version, timestamps.
- user_devices: id, user_id, client_instance_id, device_label?, last_seen_at, last_sync_cursor?, revoked_at?, timestamps.
- نشست/token با سازوکار استاندارد Laravel مدیریت می‌شود؛ secret خام در log یا پنل قابل مشاهده نیست.

## داده مالی سروری
جداول متناظر دامنه فعلی: accounts, categories, transactions, exchange_rates, assets, liabilities, financial_goals, goal_allocations, budgets, coach_recommendations, pyramid_assessments, monthly_snapshots, account_effects و app_settings. تمام آن‌ها user_id دارند. معنای فیلدها و قواعد مالی فعلی حفظ شود؛ تغییر نام/normalize فقط با migration مستند و بدون حذف معنا انجام شود.

## Sync
- sync_operations: id, user_id, device_id, operation_id, aggregate_type, aggregate_id, operation_type, base_version, payload, status, server_sequence, created_at. Unique(user_id, operation_id).
- sync_changes: sequence monotonic, user_id, aggregate_type, aggregate_id, aggregate_version, change_type, changed_at. Index(user_id, sequence).
- sync_conflicts: id, user_id, device_id, aggregate_type, aggregate_id, local_payload, server_payload, local_base_version, server_version, status, resolution, timestamps.
- sync_tombstones: id, user_id, aggregate_type, aggregate_id, deleted_version, deleted_at.

## فروش و دسترسی
- plans: id, code unique, name, description, billing_type(lifetime|recurring_period), period_unit?, period_count?, price_amount, currency=IRT, is_active, is_listed, sort_order, timestamps.
- plan_features: id, plan_id, feature_key, label, value_type, value, timestamps.
- orders: id, user_id, order_number unique, status, subtotal_amount, discount_amount, total_amount, currency=IRT, coupon_id?, created_at, paid_at?, updated_at.
- order_items: id, order_id, plan_id?, plan_code_snapshot, plan_name_snapshot, billing_type_snapshot, period_snapshot?, features_snapshot, unit_price_snapshot, quantity, discount_snapshot, line_total_snapshot, created_at.
- payments: id, order_id, provider_key, environment(test|live), provider_reference?, amount, currency, status, idempotency_key unique, metadata, confirmed_at?, timestamps.
- subscriptions: id, user_id, order_item_id, plan_id?, status, starts_at, ends_at?, is_lifetime, timestamps.
- subscription_events: id, subscription_id, event_type, actor_type, actor_id?, payload, created_at; append-only.
- access_grants: id, user_id, grant_type, scope, starts_at, ends_at?, reason, issued_by_admin_id, revoked_at?, created_at.
- coupons: id, code unique normalized, discount_type(percentage|fixed), discount_value, starts_at?, ends_at?, global_usage_limit?, per_user_usage_limit?, minimum_order_amount?, is_active, allow_stacking=false, timestamps.
- coupon_plan: coupon_id, plan_id.
- coupon_redemptions: id, coupon_id, user_id, order_id, discount_amount, created_at.
- payment_providers: id, provider_key unique, environment, is_active, configuration_reference, timestamps. Secrets خارج DB قابل نمایش و در environment/secret manager هستند.

## مدیریت و رضایت پشتیبانی
- admin_users: id, name, email unique, password_hash, role(super_admin|admin|support), status, last_login_at?, timestamps.
- support_consents: id, user_id, scope, purpose, starts_at, expires_at, revoked_at?, created_at. Scope باید منابع/فیلدهای مجاز را مشخص کند.
- support_access_logs: id, consent_id, admin_user_id, user_id, reason, resource_type, resource_id?, fields_accessed, accessed_at, result. Append-only.
- audit_logs: id, actor_type, actor_id, action, resource_type, resource_id, user_id?, metadata, ip_hash?, created_at. credential و اطلاعات مالی حساس در metadata ثبت نشود.

## قیود
- تمام عملیات مالی، سفارش، پرداخت، تخفیف، اشتراک و grant با transaction انجام می‌شوند.
- snapshot سفارش و رویدادهای پرداخت/اشتراک append-only هستند؛ اصلاح با رویداد جبرانی انجام می‌شود.
- غیرفعال‌شدن پلن، اشتراک فعال یا سفارش قبلی را حذف نمی‌کند.
- lifetime دارای ends_at=null است؛ اشتراک مدت‌دار باید ends_at معتبر داشته باشد.
- entitlement از subscription یا AccessGrant معتبر محاسبه می‌شود؛ نه از state کلاینت.
- مالکیت باید در query/service/policy بررسی شود؛ FK به‌تنهایی جلوی IDOR را نمی‌گیرد.
- schema سرور و schema محلی مستقل version می‌خورند. UUIDهای IndexedDB حفظ می‌شوند. user_id ارسالی کلاینت مرجع اعتماد نیست.
- Backup/Restore شخصی می‌تواند حفظ شود، اما migration wizard کاربران قدیمی لازم نیست.


## 6. ملاحظات تکمیلی برای تکامل منطق مالی

- مدل داده، داده‌های ثبت‌شده کاربر را از خروجی‌های محاسباتی جدا می‌کند؛ خروجی‌هایی مانند net worth، نسبت بدهی، پوشش ضربه‌گیر، مرحله هرم و توصیه مربی باید قابل بازسازی باشند.
- موجودیت‌های مشتق‌شده باید `calculation_version` یا `ruleset_version`، زمان محاسبه و در صورت نیاز شناسه/نسخه ورودی مبنا را نگه دارند.
- نسخه قواعد مالی با نسخه schema یا API یکی نیست؛ تغییر فرمول لزوماً به migration ساختاری دیتابیس نیاز ندارد.
- هر تغییر فرمولی باید تصمیم بگیرد که فقط روی داده جدید اثر دارد یا Snapshotهای گذشته را بازسازی می‌کند. بازنویسی بی‌اعلان تاریخچه ممنوع است.
- ساختار ذخیره‌سازی نباید آستانه‌های هرم، فرمول‌های نسبت یا اولویت‌های مربی را به enum/constraint سخت و غیرقابل‌تغییر تبدیل کند، مگر آنکه آن محدودیت واقعاً invariant داده باشد.
- قرارداد سروری مبلغ تومان را با `IRT` ذخیره/منتقل می‌کند. ناسازگاری فعلی کلاینت (`IRR` با برچسب تومان) باید قبل از اتصال به API اصلاح شود؛ تبدیل عددی ۱۰ برابری مجاز نیست.


---

# الحاقیه نسخه 2.1 — واحد پول و تفکیک داده منبع/مشتق‌شده

این الحاقیه بر تعاریف قدیمی‌تر همین سند درباره ارز پایه، ارز تراکنش و جهت نرخ تقدم دارد.

- در نسخه چندکاربره، `IRT` کد canonical تومان و `IRR` کد ریال است. همه مبالغ ورودی و ذخیره‌شده مالی نسخه نخست فقط تومان صحیح با `currency='IRT'` هستند.
- گزینه قدیمی `baseCurrency('IRR'|'USD')` در تعریف UserProfile برای محصول چندکاربره معتبر نیست؛ پروفایل مالی از `baseCurrency='IRT'` استفاده می‌کند. دلار ارز ثبت تراکنش یا دارایی در نسخه نخست نیست و فقط معادل نمایشی است.
- ExchangeRate نسخه جدید نرخ «تومان به ازای یک دلار» را با منبع، زمان دریافت و زمان اعتبار نگه می‌دارد؛ نام‌گذاری جفت ارز باید با معنای `USD → IRT` سازگار باشد. هیچ نرخ یا داده قدیمی با تغییر نام واحد، خودکار ۱۰ برابر نمی‌شود.
- فیلدهای مشتق‌شده مانند `baseAmountMinor`، ارزش خالص، نسبت‌ها، پوشش ضربه‌گیر و مرحله هرم حقیقت ورودی Sync نیستند؛ از Source Facts و نسخه قواعد بازسازی می‌شوند یا به‌عنوان read model نسخه‌دار ارائه می‌شوند.
- مدل محلی فعلی که برای دلار/ارزهای متعدد طراحی شده، baseline تاریخی کلاینت است؛ پیش از اتصال API باید محدودیت IRT-only برای مبالغ ورودی اعمال شود و تست‌های سازگاری به‌روز شوند.
- جزئیات سیاست تغییر قواعد، نسخه‌بندی موتور و آزمون‌های تطبیقی در `FINANCIAL-ENGINE.md` است.


---

## الحاقیه نسخه 2.3 — واحد پول canonical و سازگاری داده قدیمی

- مقدار canonical فیلدهای `currency`، `baseCurrency` و `quoteCurrency` برای تومان برابر `IRT` است.
- `IRR` فقط در مسیر سازگاری داده قدیمی/Backup شناخته می‌شود و هنگام Restore یا ساخت شیء دامنه‌ای به `IRT` نرمال می‌شود.
- Schema نسخه 4 تمام storeها را cursor-based پیمایش می‌کند و کد ارز را تغییر می‌دهد؛ مقادیر `amountMinor`، `baseAmountMinor`، نرخ و سایر اعداد دست‌نخورده‌اند.
- در Snapshotها کلید `USD_IRR` به `USD_IRT` تغییر نام می‌دهد.
- نرخ جدید با `baseCurrency: USD` و `quoteCurrency: IRT` ذخیره می‌شود؛ یعنی مقدار نرخ همچنان «تومان برای هر دلار» است.
- رکوردهای دلاری قدیمی حفظ می‌شوند؛ ایجاد حساب، دارایی، بدهی و تراکنش جدید با IRT محدود شده است.


---

## الحاقیه نسخه 2.4 — جداول Sync سروری

جداول زیر برای دریافت و همگرایی داده‌های چنددستگاهی اضافه شده‌اند:

| جدول | نقش |
|---|---|
| `sync_devices` | دستگاه‌های ثبت‌شده هر کاربر و وضعیت لغو دسترسی |
| `sync_records` | آخرین نسخه هر aggregate با کلید مالک + نوع + شناسه؛ payload خام JSON |
| `sync_operations` | idempotency و نتیجه هر operation در محدوده کاربر |
| `sync_changes` | دفتر تغییرات append-only با sequence افزایشی |
| `sync_conflicts` | snapshot سرور و payload محلی برای حل آگاهانه تعارض |

- `aggregate_id` همان شناسه prefixed ULID-like فعلی کلاینت است؛ `operation_id` و `device_id` UUID هستند.
- تمام queryهای Sync با `user_id` نشست جاری scope می‌شوند؛ شناسه مالک از payload دریافت نمی‌شود.
- `sync_records.payload` در این فاز لایه دریافت و نسخه‌بندی داده خام است؛ جداول relational مالی و read modelهای قابل‌محاسبه جداگانه توسعه می‌یابند.
- `sync_changes.id` sequence سروری است؛ cursor با Laravel Crypt رمزنگاری و به user scope می‌شود.
- حذف با tombstone و version جدید ثبت می‌شود؛ رکورد tombstone با upsert قدیمی احیا نمی‌شود.
