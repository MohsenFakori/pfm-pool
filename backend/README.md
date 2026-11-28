# Backend — Hamrah Mali

Backend مستقل محصول با Laravel 13، PHP 8.3+، MySQL و Laravel Sanctum.

## وضعیت فعلی

- اسکلت Laravel 13 و تنظیمات MySQL آماده شده است.
- Sanctum برای احراز هویت SPA با نشست Cookie و CSRF پیکربندی شده است.
- endpoint سلامت، ثبت‌نام، ورود، نشست جاری، خروج و ارسال مجدد تأیید ایمیل پیاده‌سازی شده‌اند.
- ثبت‌نام با ایمیل و گذرواژه انجام می‌شود؛ گذرواژه حداقل ۱۲ کاراکتر دارد و با cast امن Laravel هش می‌شود.
- ایمیل‌ها در محیط محلی با mailer نوع `log` در فایل `storage/logs/laravel.log` ثبت می‌شوند.
- موتور اولیه Sync سمت سرور پیاده‌سازی شده، اما Outbox کلاینت هنوز به مخازن IndexedDB متصل نیست؛ تا آن زمان Sync عملیاتی چنددستگاهی در UI فعال نیست.
- payloadهای مالی در این فاز در `sync_records` به‌صورت JSON نسخه‌دار ذخیره می‌شوند؛ validation دقیق هر aggregate و side effectهای مالی سروری هنوز باقی است.

## نیازمندی‌ها

- PHP 8.3 یا بالاتر
- Composer 2
- MySQL 8+
- افزونه‌های PHP مورد نیاز Laravel، به‌خصوص PDO MySQL، OpenSSL، Mbstring، Ctype، Fileinfo، Tokenizer و XML

## راه‌اندازی در Laragon (Windows)

از ریشه مخزن:

```powershell
cd backend
composer install
# اگر composer.lock برای اولین بار ساخته شد، آن را به Git اضافه و commit کن.
Copy-Item .env.example .env
```

در MySQL یک دیتابیس خالی با نام `hamrah_mali` بساز. سپس مقادیر اتصال را در `.env` بررسی کن. تنظیم پیش‌فرض برای Laragon با کاربر `root` و رمز خالی است؛ اگر تنظیم تو متفاوت است، فقط همان مقادیر را اصلاح کن.

```powershell
php artisan key:generate
php artisan migrate
php artisan serve --host=127.0.0.1 --port=8000
```

فرانت‌اند فعلی را از ریشه مخزن، طبق دستورهای فعلی پروژه، با `npm start` روی `http://127.0.0.1:4020` اجرا کن. سپس در `src/app/runtime-config.js` مقدار `authMode` را از `local` به `server` تغییر بده تا فرم ورود/ثبت‌نام فعال شود. API به‌صورت خودکار روی پورت ۸۰۰۰ شناسایی می‌شود. در این مرحله فقط هویت و نشست سروری‌اند؛ داده‌های مالی هنوز محلی‌اند و Sync چنددستگاهی بعداً پیاده‌سازی می‌شود. اگر پورت یا host متفاوت است، هر دو مقدار `FRONTEND_ORIGINS` و `SANCTUM_STATEFUL_DOMAINS` در فایل `.env` را با آن هماهنگ کن.

برای اجرای تست‌ها:

```powershell
composer test
```

## Endpointهای آماده

| Method | Path | دسترسی |
|---|---|---|
| GET | `/api/v1/health` | عمومی |
| POST | `/api/v1/auth/register` | عمومی + CSRF |
| POST | `/api/v1/auth/login` | عمومی + CSRF |
| GET | `/api/v1/auth/me` | نشست معتبر |
| POST | `/api/v1/auth/logout` | نشست معتبر + CSRF |
| POST | `/api/v1/auth/email/verification-notification` | نشست معتبر + CSRF |
| POST | `/api/v1/devices/register` | ثبت دستگاه نشست معتبر |
| GET | `/api/v1/devices` | فهرست دستگاه‌های حساب |
| DELETE | `/api/v1/devices/{deviceId}` | لغو دسترسی دستگاه |
| POST | `/api/v1/sync/push` | دریافت batch عملیات؛ دستگاه باید ثبت شده باشد |
| GET | `/api/v1/sync/pull` | دریافت تغییرات با cursor رمزنگاری‌شده |
| GET | `/api/v1/sync/status` | وضعیت sequence و تعارض‌ها |
| POST | `/api/v1/sync/conflicts/{conflictId}/resolve` | انتخاب نسخه سرور یا ثبت مجدد نسخه محلی |
| GET | `/api/v1/auth/email/verify/{id}/{hash}` | لینک امضاشده ایمیل |

پیش از درخواست‌های تغییردهنده، کلاینت باید `GET /sanctum/csrf-cookie` را صدا بزند و مقدار decode‌شده کوکی `XSRF-TOKEN` را در هدر `X-XSRF-TOKEN` بفرستد.

## تصمیم‌های امنیتی

- فرانت‌اند first-party از session cookie استفاده می‌کند؛ Bearer token در LocalStorage ذخیره نمی‌شود.
- `statefulApi()` و `auth:sanctum` مسیر SPA را محافظت می‌کنند.
- ایمیل در زمان ثبت‌نام normalize و lowercase می‌شود.
- ثبت‌نام، کاربر را وارد نشست می‌کند اما هنوز entitlement مالی ایجاد نمی‌کند.
- دسترسی مالی به تأیید ایمیل و entitlement سمت سرور وابسته خواهد بود.
- CORS فقط originهای مشخص فرانت‌اند را با credentials می‌پذیرد؛ wildcard مجاز نیست.

## گام‌های بعدی

1. تست یکپارچه ثبت‌نام/ورود با مرورگر واقعی و Cookie/CSRF.
2. تکمیل بازیابی گذرواژه و مدیریت دستگاه‌ها.
3. ساخت مدل Profile و لایه مالکیت/tenant.
4. ایجاد مدل پلن، سفارش و entitlement.
5. ساخت جداول مالی و قرارداد Sync؛ منطق مالی از فرمول‌های فعلی بدون بازبینی کپی نمی‌شود.
