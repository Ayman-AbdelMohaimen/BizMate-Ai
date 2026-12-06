# دليل النشر الكامل على Vercel والتحديث التلقائي — BizMate AI

**آخر تحديث:** 2026-12-06 · **المستودع:** `https://github.com/Ayman-AbdelMohaimen/BizMate-Ai` (`main`)

هذا الدليل يشرح خطوة بخطوة كيفية رفع **BizMate AI** على **Vercel** وتشغيله مع قاعدة بيانات **Supabase PostgreSQL** وتفعيل **التحديث التلقائي (Auto-Deploy)** مع كل `git push` على فرع `main`.

---

## 1. المتطلبات المسبقة قبل الربط

1. **حساب Vercel** مربوط بحساب GitHub الخاص بك (`Ayman-AbdelMohaimen`).
2. **قاعدة بيانات PostgreSQL سحابية** (موصى به: **Supabase** مجاني أو **Neon**):
   - > **تنبيه مهم:** في التطوير المحلي يعمل المشروع على `@electric-sql/pglite` داخل `./.local/pgdata`، لكن بيئة **Vercel Serverless** لا تحتفظ بالملفات المحلية بين الطلبات؛ لذلك يفرض الكود في [src/db/index.ts](../src/db/index.ts) وجود `DATABASE_URL` عند التشغيل على Vercel.
3. **(اختياري للذكاء الاصطناعي التوليدي):** مفتاح `GEMINI_API_KEY` من Google AI Studio. بدونه يعمل النظام بأمان عبر Fallback حتمي من قاعدة البيانات بدون اختلاق أسعار أو مخزون.

---

## 2. تجهيز قاعدة البيانات (Supabase PostgreSQL)

1. أنشئ مشروعًا جديدًا على **Supabase** (أو Neon).
2. انسخ **Connection String (Transaction / Session Pooler URI)** بصيغة PostgreSQL:
   ```text
   postgresql://postgres.<project-ref>:<PASSWORD>@aws-0-<region>.pooler.supabase.com:6543/postgres
   ```
3. لا تحتاج لتشغيل الجداول يدويًا: عند أول طلب يصل إلى `/api/*` على Vercel، يقوم [api/index.ts](../api/index.ts) تلقائيًا باستدعاء `ensureMigrations()` لتطبيق:
   - [drizzle/0001_initial_schema.sql](../drizzle/0001_initial_schema.sql) (الجداول الـ 20 والفهارس والقيود).
   - [drizzle/0002_rls_and_immutability.sql](../drizzle/0002_rls_and_immutability.sql) (دور `bizmate_app`، سياسات `FORCE ROW LEVEL SECURITY`، وTrigger منع تعديل `audit_events`).
   *(أو يمكنك تشغيلها محليًا لمرة واحدة عبر `DATABASE_URL="..." npm run db:migrate`).*

---

## 3. ربط المستودع على Vercel (خطوة بخطوة)

1. افتح **Vercel Dashboard** ← اضغط **Add New...** ← **Project**.
2. اختر مستودع **`Ayman-AbdelMohaimen/BizMate-Ai`** واضغط **Import**.
3. في إعدادات **Build and Output Settings**، تأكد أن القيم مطابقة لما في [vercel.json](../vercel.json):
   - **Framework Preset:** `Other` (أو اتركه كما يتعرف عليه Vercel، لأن `vercel.json` يفرض الإعدادات التالية تلقائيًا)
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
   - **Install Command:** `npm install`

4. قبل الضغط على **Deploy**، افتح قسم **Environment Variables** وأضف المتغيرات التالية لبيئة **Production** (و**Preview** إذا أردت):

### المتغيرات الإلزامية على Vercel

| المتغير | القيمة / الوصف | مثال |
|---|---|---|
| `NODE_ENV` | وضع الإنتاج | `production` |
| `DATABASE_URL` | رابط PostgreSQL / Supabase | `postgresql://postgres....` |
| `AUTH_SESSION_SECRET` | مفتاح توقيع جلسات JWT (**≥ 32 حرفًا عشوائيًا**) | ناتج `openssl rand -hex 32` |
| `WEBHOOK_SIGNING_SALT` | مفتاح اشتقاق HMAC للويب هوك (**≥ 32 حرفًا**) | ناتج `openssl rand -hex 32` |

### المتغيرات الاختيارية (تُفعل الميزات المتقدمة)

| المتغير | الغرض |
|---|---|
| `GEMINI_API_KEY` | تفعيل ردود وكلاء الذكاء الاصطناعي التوليدية والـ Embeddings |
| `BIZMATE_AI_MODEL` | اسم نموذج Gemini (الافتراضي: `gemini-2.5-flash`) |
| `SUPABASE_JWT_SECRET` | إذا رغبت بقبول توكنات Supabase Auth مباشرةً |
| `VITE_FIREBASE_CONFIG_JSON` و `FIREBASE_SERVICE_ACCOUNT_JSON` | لتفعيل زر "المتابعة باستخدام Google" عبر Firebase |
| `WHATSAPP_VERIFY_TOKEN` و `WHATSAPP_ACCESS_TOKEN` و `WHATSAPP_PHONE_NUMBER_ID` | لربط قناة WhatsApp Business الرسمية |

> لتوليد مفتاح عشوائي آمن من PowerShell بسرعة:
> ```powershell
> node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
> ```

5. اضغط **Deploy**.

---

## 4. التحقق بعد النشر (Post-Deploy Smoke Check)

بعد انتهاء البناء وظهور رابطك (مثل `https://bizmate-ai.vercel.app`):

1. افتح `https://<your-domain>/api/health`:
   - المتوقع: `{"status":"ok","service":"bizmate-ai","db":"connected"}`.
2. افتح `https://<your-domain>/api/auth/providers`:
   - المتوقع: `{"native":true,"firebase":false,"geminiConfigured":true}` (حسب وجود `GEMINI_API_KEY`).
3. افتح الصفحة الرئيسية `https://<your-domain>/`:
   - اضغط **Create Account** وأنشئ حساب المالك الأول ← سيُنشئ تلقائيًا متجري Pilot معزولين (`Nile Tech Electronics` و`Delta Smart Store`).
   - اختبر التبديل بين **العربية RTL / الإنجليزية LTR** و**Dark / Light** واختصار **`Ctrl+K`**.

---

## 5. كيف يعمل التحديث التلقائي (Auto-Deploy & CI/CD)؟

تم تجهيز المشروع بمسارين متكاملين للتحديث التلقائي بدون أي تدخل يدوي:

### أ) التحديث التلقائي المباشر من Vercel (Git Integration)
بمجرد ربط الريبو بـ Vercel:
- **كل `git push origin main`:** يشغّل Vercel نشر **Production** تلقائيًا خلال ~30–60 ثانية ويحدّث الرابط الرئيسي فورًا.
- **كل فرع جديد أو Pull Request:** ينشئ Vercel رابط **Preview Deployment** منفصل لاختبار التعديلات قبل دمجها في `main`.
- تأكد من تفعيل خيار **Git → Ignored Build Step** كافتراضي في Vercel، وعدم إيقاف **Auto-deploy** من `Project Settings → Git`.

### ب) بوابة فحص الجودة التلقائية عبر GitHub Actions
تمت إضافة ملف [.github/workflows/ci.yml](../.github/workflows/ci.yml) بحيث يقوم GitHub تلقائيًا مع كل `push` أو `pull_request` على `main` بتشغيل:
1. `npm ci`
2. `npm run typecheck` (`tsc --noEmit`)
3. `npm test` (كل اختبارات الوحدة والتكامل وعزل PostgreSQL RLS)
4. `npm run build` (`vite build`)

### ج) دورة التحديث اليومية للمطور
```bash
# 1. عدّل الكود وتحقق محليًا قبل الرفع
npm run typecheck
npm test
npm run build

# 2. ارفع التعديل على main — وVercel يحدّث الموقع تلقائيًا
git add -A
git commit -m "feat: your change"
git push origin main
```

---

## 6. استكشاف الأخطاء الشائعة على Vercel

| المشكلة | السبب | الحل |
|---|---|---|
| `500` في `/api/health` أو رسالة `DATABASE_URL` | لم يتم ضبط `DATABASE_URL` في Vercel أو كلمة المرور تحتوي رموزًا خاصة غير مشفرة بـ URL | أضف `DATABASE_URL` في Vercel Environment Variables ثم أعد **Redeploy** |
| خطأ TLS/SSL عند الاتصال بـ Supabase | تفعيل SSL إجباري في السحابة | مدعوم تلقائيًا في [src/db/index.ts](../src/db/index.ts) (`ssl: { rejectUnauthorized: false }` لأي مضيف غير `localhost`) |
| `401` بعد إعادة التشغيل على بيئة التطوير | عدم تثبيت `AUTH_SESSION_SECRET` | ثبّت `AUTH_SESSION_SECRET` (32+ حرف) في متغيرات Vercel |
| ردود AI تعرض رسالة `GEMINI_API_KEY is not configured` | لم يُضف `GEMINI_API_KEY` | أضف `GEMINI_API_KEY` في Vercel Environment Variables ثم أعد **Redeploy** |
