# همراه مالی — اپلیکیشن مدیریت مالی شخصی و راهنمای رشد مالی

پیاده‌سازی MVP مطابق سند `docs/PRD.md` (نسخه ۱.۰) و مرجع طراحی `docs/ui-kit-reference.html`.

> **بدون هیچ فریمورک جاوااسکریپت و بدون ES Module** (مطابق دستور کارفرما — ADR-001):
> Vanilla JavaScript خالص با **اسکریپت‌های کلاسیک** (IIFE + namespace سراسری `HM`) و
> **Tailwind CSS v4 از npm** (مطابق الزام PRD §7.1) — بدون React/Vue، بدون Vite، بدون CDN.
> فونت Vazirmatn و آیکن‌های Lucide به‌صورت محلی vendored شده‌اند.

## اجرا

IndexedDB روی `file://` کار نمی‌کند؛ اپ باید روی یک static server ساده اجرا شود:

```bash
npm start          # → http://127.0.0.1:4020  (سرور بدون وابستگی: server.js)
# یا
python3 -m http.server 4020
```

سپس در مرورگر (Chrome/Edge/Firefox مدرن) به `http://127.0.0.1:4020` بروید.
خروجی Tailwind (`public/styles/app.css`) از قبل build و ثبت شده است؛ اجرا به build نیازی ندارد.

## CSS — Tailwind v4 (فقط برای تغییر استایل)

```bash
npm install        # نصب devDependencies (فقط @tailwindcss/cli + tailwindcss)
npm run build:css  # build minified: src/styles/input.css → public/styles/app.css
npm run watch:css  # حالت watch برای توسعه
```

- توکن‌ها (`@theme`) عیناً از `ui-kit.html` هستند؛ کامپوننت‌های تکرارشونده (btn، card، toast و…)
  در `@layer components` و ابزارهای اختصاصی (`icon-*`، `animate-*` و…) با `@utility` — هر دو روش
  رسمی Tailwind v4 برای design system.
- کلاس‌های قالب‌ها utilityهای بومی Tailwind هستند (`flex items-center gap-3 text-fg-muted`).

## تست‌ها (دامنه — مستقل از مرورگر)

```bash
npm test           # node src/tests/run-tests.js  (CJS)
```

پوشش: Money/ارز/نرخ، تقویم شمسی (مرز ماه/سال/کبیسه)، ارزش خالص، جریان نقدی،
تخصیص، هرم (داده ناقص/آستانه‌ها/هیسترزیس)، مربی، بودجه، Snapshot و Backup.

## ساختار

```
personal-finance-app/
├── index.html            # قالب ریشه (RTL، فارسی) + ترتیب اسکریپت‌های کلاسیک
├── server.js             # سرور استاتیک بدون وابستگی (CJS)
├── package.json          # build:css / watch:css / start / test
├── public/               # فونت‌های vendored + styles/app.css (خروجی build Tailwind)
├── docs/                 # PRD، قواعد دامنه، مدل داده، موتور مالی، ADRها، نقشه راه، backlog
├── backend/              # Backend مستقل Laravel 13 + MySQL + Sanctum (راهنما: backend/README.md)
└── src/
    ├── main.js           # نقطه ورود (آخرین اسکریپت)
    ├── app/              # bootstrap، router، app-state (pub/sub)
    ├── styles/           # input.css (منبع Tailwind: @theme/@layer/@utility) + fonts.css
    ├── components/       # shell، ui (Toast/Sheet/Dialog/فرم‌ها)، charts، icons
    ├── pages/            # صفحات ماژول‌های محصول (شروع مستقیم از داشبورد)
    ├── domain/           # Money، تقویم شمسی، ارز، محاسبات، قواعد هرم و مربی
    ├── services/         # Application Services (هماهنگی Domain + Repository)
    ├── repositories/     # قراردادها + آداپتور IndexedDB
    ├── infrastructure/   # database، migrations، ids، errors
    ├── utils/            # formatters، validators
    └── tests/            # تست‌های دامنه (Node/CJS)
```

هر فایل JS یک IIFE است که به namespace سراسری `HM` می‌چسبد (مثلاً `HM.Domain.Money`،
`HM.Services.Transaction`، `HM.Pages.Dashboard`) و برای اجرای تست در Node با `module.exports`
هم export می‌شود. ترتیب `<script>` در `index.html` همان ترتیب وابستگی لایه‌هاست (PRD §7.4):
`UI/Pages → Services → Domain → Repository → IndexedDB`. Domain نه DOM را می‌شناسد نه IndexedDB؛
UI محاسبه مالی انجام نمی‌دهد.

## ذخیره‌سازی و حریم خصوصی

- تمام داده‌ها فقط در **IndexedDB مرورگر همین دستگاه** ذخیره می‌شوند (Local-first).
- پاک‌کردن داده مرورگر می‌تواند اطلاعات را حذف کند — از **تنظیمات ← پشتیبان‌گیری** خروجی JSON بگیرید.
- هیچ داده‌ای به سرور بیرونی ارسال نمی‌شود؛ لاگین/ثبت‌نام وجود ندارد.
- شماره کارت/رمز/اطلاعات حساس بانکی دریافت نمی‌شود.

## نکته درباره معماری

- Schema پایگاه داده نسخه‌دار است و فقط از طریق Migration تغییر می‌کند.
- منطق مالی (ارزش خالص، جریان نقدی، تخصیص، هرم و…) کامل در `src/domain` است و در Node تست می‌شود.
- تغییر ارز پایه، تقویم نمایشی (شمسی/میلادی) و ارقام (فارسی/لاتین) از تنظیمات در دسترس است؛
  ماه مالی همیشه شمسی است.

---

## وضعیت معماری محصول — پلتفرم چندکاربره

این بخش وضعیت هدف محصول را ثبت می‌کند و بر توضیحات Local-only قدیمی در همین README تقدم دارد. وجود تصمیم یا سند به معنی پیاده‌سازی‌شدن قابلیت نیست.

### معماری هدف
- Frontend: HTML، Tailwind CSS v4 از npm و Vanilla JavaScript خام؛ بدون فریم‌ورک JS و بدون ES Modules؛ IIFE و namespace سراسری HM.
- Backend: Laravel + MySQL، معماری Modular Monolith و API نسخه‌دار.
- Local data: IndexedDB به‌عنوان replica/cache و Outbox؛ سرور مرجع نهایی داده حساب.
- Sync: چنددستگاهی با UUID، version، operation idempotency، cursor، tombstone و conflict detection.
- Commerce: پلن lifetime/اشتراکی، سفارش، پرداخت آزمایشی، کوپن و AccessGrant؛ entitlement سمت سرور.
- Privacy: پشتیبانی فقط با رضایت صریح، محدود، زمان‌دار و read-only؛ هر مشاهده audit می‌شود.
- Currency: ورود مبالغ فقط تومان؛ معادل دلار با نرخ تاریخ‌دار برای نمایش.

### وضعیت انتشار
Backend، ثبت‌نام/ورود، فروش و اشتراک، پنل مدیر، Sync و امنیت چندکاربره باید طبق docs/ROADMAP.md پیاده‌سازی و آزمون شوند. نسخه فعلی کلاینت و منطق مالی پایه است، نه نسخه آماده عرضه عمومی.

### اسناد مرجع
- docs/PRD.md — نیازمندی‌ها و محدوده محصول.
- docs/DATA-MODEL.md — مدل محلی و سروری.
- docs/DOMAIN-RULES.md — قواعد مالی، Sync، entitlement و حریم خصوصی.
- docs/DECISIONS.md — تصمیم‌های معماری و محصول.
- docs/API-CONTRACT.md — قرارداد نسخه‌دار ارتباط کلاینت و Backend.
- docs/SYNC-PROTOCOL.md — پروتکل Outbox، Push/Pull، تعارض و Tombstone.
- docs/ROADMAP.md — ترتیب فازها و دروازه‌های انتشار.
- docs/BACKLOG.md — کارهای اجرایی.


## اتصال آزمایشی به Backend

Backend در پوشه `backend/` قرار دارد. برای فعال‌کردن ورود/ثبت‌نام سروری، ابتدا طبق `backend/README.md` سرور Laravel را روی پورت ۸۰۰۰ اجرا کن؛ سپس در `src/app/runtime-config.js` مقدار `authMode` را از `local` به `server` تغییر بده. سرور فرانت‌اند با `npm start` روی پورت ۴۰۲۰ اجرا می‌شود و API به‌صورت خودکار شناسایی خواهد شد. تا زمان تکمیل Sync، داده‌های مالی همچنان در IndexedDB همین دستگاه می‌مانند و برنامه این محدودیت را به کاربر نشان می‌دهد.
