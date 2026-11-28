# نقشه راه و وضعیت فازها (ROADMAP)

مبنا: PRD §12 (نقشه راه توسعه فازبندی‌شده). قواعد اجرا: ترتیب وابستگی، خروجی قابل مشاهده در هر فاز، منطق مالی در Domain، ارجاع UI Kit در فازهای UI، تغییر Schema فقط با Migration، تحویل فاز بعد فقط پس از پاس شدن تست‌های دامنه، به‌روزرسانی مستندات در پایان هر فاز.

> **به‌روزرسانی v1.1.0:** پس از بازخورد کارفرما، CSS به **Tailwind CSS v4 از npm** (الزام PRD §7.1) مهاجرت کرد و **ES Modules حذف شد** (اسکریپت‌های کلاسیک با namespace سراسری `HM`) — بدون هیچ رگرسیون (صفر تفاوت در اثر انگشت استایل؛ همه تست‌ها پاس). جزئیات: `DECISIONS.md` ADR-001 و `RELEASE-NOTES.md`.

| فاز | عنوان | خروجی کلیدی | وضعیت |
| --- | --- | --- | --- |
| 0 | تثبیت محدوده | مستندات، ADRها، backlog | ✅ انجام شد |
| 1 | اسکلت پروژه | ساختار، README، اجرا روی static server | ✅ انجام شد |
| 2 | مدل داده و ذخیره‌سازی | IndexedDB، Migration، Repository، Seed دسته‌ها | ✅ انجام شد |
| 3 | Design System و App Shell | tokens.css، قاب موبایل، ناوبری، کامپوننت‌ها | ✅ انجام شد |
| 4 | هسته مالی | Money، تقویم شمسی، ارز، فرمتر، محاسبات | ✅ انجام شد |
| 5 | پروفایل و داشبورد اولیه | Onboarding مرحله‌ای، داشبورد اولویت‌محور | ✅ انجام شد |
| 6 | حساب‌ها و تراکنش‌ها | حساب، نرخ ارز، درآمد/هزینه سریع و تفصیلی | ✅ انجام شد |
| 7 | دارایی و بدهی | ارزش خالص، خرید/فروش، پرداخت بدهی | ✅ انجام شد |
| 8 | اهداف و بودجه | ضربه‌گیر، تخصیص، بودجه | ✅ انجام شد |
| 9 | هرم و مربی | ارزیابی شش‌مرحله‌ای، پیشنهاد قاعده‌محور | ✅ انجام شد |
| 10 | گزارش و Snapshot | Snapshot ماهانه + بازسازی، گزارش هفتگی/ماهانه | ✅ انجام شد |
| 11 | تنظیمات و Backup | Export/Import JSON اتمیک | ✅ انجام شد |
| 12 | QA و انتشار | تست‌ها، E2E، Release Notes، تگ | ✅ انجام شد |
| 13 | توسعه پس از MVP | بک‌اند، Sync، PWA و… | ⏸ خارج از MVP (PRD §3.3) |

جزئیات کامل هر فاز (هدف، کارها، موجودیت‌ها، تست‌ها، معیار پذیرش): فصل ۱۲ سند `PRD.md`.

---

# نقشه راه بازنگری‌شده پلتفرم (نسخه 2.0)

این نقشه راه بر فازبندی محلی قبلی تقدم دارد. تکمیل فازهای قبلی به معنی آماده‌بودن محصول برای انتشار چندکاربره نیست.

| فاز | عنوان | خروجی | اولویت |
|---|---|---|---|
| 0 | تثبیت معماری | ADRها، threat model، قرارداد API، تصمیم روش احراز هویت و پروتکل Sync | P0 |
| 1 | Backend foundation | Laravel، MySQL، migration، محیط‌ها، logging، error handling و API versioning | P0 |
| 2 | Identity & tenancy | ثبت‌نام/ورود/خروج، بازیابی دسترسی، نشست امن، نقش‌ها، policy و جداسازی tenant | P0 |
| 3 | Commerce | پلن پویا، سفارش، پرداخت sandbox، provider abstraction، کوپن، اشتراک و AccessGrant | P0 |
| 4 | Financial API | مدل مالی سروری، user_id، validation، transaction و endpointهای دامنه | P0 |
| 5 | Sync engine | IndexedDB replica، Outbox، idempotency، cursor، version، tombstone و تعارض | P0 |
| 6 | Client integration | اتصال Vanilla JS فعلی به API، auth lifecycle، entitlement guard و وضعیت sync | P0 |
| 7 | Admin panel | مدیریت کاربر، پلن، سفارش، پرداخت آزمایشی، اشتراک، کوپن و grants | P0 |
| 8 | Privacy & support | consent scope/expiry/revoke، support read-only و audit log | P0 |
| 9 | FX display | نرخ تاریخ‌دار تومان/دلار، معادل جاری و تاریخی، منبع و زمان نرخ | P1 |
| 10 | QA و انتشار | تست چندکاربره، IDOR، race، recovery، امنیت، backup و انتشار محدود | P0 |
| 11 | توسعه آینده | PWA، WebSocket، اعلان، اتصال بانکی و تحلیل پیشرفته | P2 |

## دروازه‌های انتشار
- Alpha داخلی: هویت، backend مالی و sandbox پرداخت فعال؛ تست جداسازی tenant پاس.
- Private beta: Sync چنددستگاهی، پنل مدیر، رضایت پشتیبانی و audit کامل؛ تست امنیت و بازیابی پاس.
- Public release: خرید و تاریخچه سفارش قابل اتکا، سیاست حریم خصوصی روشن، backup عملیاتی و پایش خطا برقرار.

## وابستگی‌های بحرانی
1. مدل مالکیت و احراز هویت قبل از API مالی.
2. operation protocol، version و conflict policy قبل از Sync کلاینت.
3. entitlement سمت سرور قبل از paywall.
4. consent و audit قبل از support mode.
5. اتصال درگاه واقعی فقط پس از sandbox، idempotency و reconciliation.

PWA، WebSocket، تمدید خودکار، refund خودکار، grace period، اتصال بانکی، AI و مشاوره سرمایه‌گذاری بدون ADR جدید وارد انتشار نخست نمی‌شوند.
