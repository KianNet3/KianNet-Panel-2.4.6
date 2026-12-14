# پنل مدیریت KianNet VPN 2.4.6

پنل فارسی و راست‌چین مدیریت دستگاه‌ها و سهمیه روزانه ۷۰ دقیقه‌ای نسخه ۲.۴.۶.

## اجزای مخزن
- `index.html` و `assets/`: رابط کاربری پنل
- `worker/src/index.ts`: API روی Cloudflare Workers
- `worker/schema.sql`: ساخت جدول دستگاه‌ها در Cloudflare D1
- `worker/wrangler.toml`: تنظیم اولیه انتشار Worker

## انتشار API روی Cloudflare
1. یک دیتابیس D1 با نام `kiannet-246-quota` بساز.
2. محتوای `worker/schema.sql` را در کنسول D1 اجرا کن.
3. مقدار واقعی `database_id` را در `worker/wrangler.toml` قرار بده.
4. در تنظیمات Worker دو Secret بساز:
   - `DEVICE_HASH_SECRET`: یک رشته تصادفی طولانی و محرمانه.
   - `ADMIN_API_KEY`: کلید محرمانه ورود پنل.
5. پوشه `worker` را به‌عنوان Worker منتشر کن.

**هیچ‌کدام از Secretها را در GitHub یا فایل‌های سمت مرورگر قرار نده.**

## مسیرهای API
- `POST /api/v1/quota/register` بدنه: `{"androidId":"..."}`
- `GET /api/v1/admin/devices` هدر: `x-admin-key`
- `POST /api/v1/admin/quota` هدر: `x-admin-key`، بدنه: `{"deviceCode":"KN-XXXXXX","minutes":70}`
- `POST /api/v1/quota/status`
- `POST /api/v1/quota/start`
- `POST /api/v1/quota/heartbeat`
- `POST /api/v1/quota/stop`

درخواست‌های دستگاه (به‌جز ثبت اولیه) باید هدرهای `Authorization: Bearer <token>` و `x-android-id` داشته باشند.

## انتشار رابط پنل با GitHub Pages
در Settings → Pages گزینه **GitHub Actions** را انتخاب کن. Workflow مخزن، محتوای ریشه را منتشر می‌کند.

پس از انتشار، آدرس پنل در بخش Pages نمایش داده می‌شود. در صفحه تنظیمات پنل، آدرس Worker و کلید مدیریت را وارد کن.

## نکته امنیتی و وضعیت یکپارچه‌سازی
رابط پنل و API مدیریت سهمیه در این مخزن قرار دارند؛ اما برنامه اندروید ۲.۴.۶ هنوز به این API متصل نشده است. تا زمان تکمیل اتصال اپ و آزمایش واقعی، سهمیه سمت سرور را قابلیت فعال‌شده در APK تلقی نکن.
