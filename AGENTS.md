# AGENTS.md — دليل المشروع لأدوات البرمجة (OpenCode)

> اقرأ الملف ده قبل أي تعديل. المشروع صغير ومقصود إنه يفضل بسيط.

## المشروع ده إيه

**لوحة التيم** — صفحة ويب واحدة عربية (RTL) بتعرض فريق شغل (~١٢٠ شخص) على ٣ مواقع
(أبو رديس / القاهرة / رأس غارب)، وكل شخص ليه حالة (يارد / بريمة / إجازة / شركة / كاجوال).
١٠ مشرفين بيدخلوا ويعدّلوا من الموبايل، والباقي مجرد صفوف. فيه عدّ أيام شهري تلقائي،
ألوان تحذير (أحمر/أصفر)، وتكامل مع جروب تليجرام (البوت بيقرا «فلان طالع بريمة» ويحدّث الموقع،
وأي تعديل من الموقع بيتبعت رسالة للجروب).

A static Arabic (RTL) attendance/movement board for a ~120-person field team across 3 sites,
with monthly day counting, warning colours, Supabase auth/DB/realtime, and a Telegram bot.

**المستخدم:** حسام — بيشتغل على ويندوز في `C:\Users\Mirage`، بيستخدم OpenCode،
ومستوى البرمجة بتاعه متوسط. أي حاجة تسلّمها لازم تكون بسيطة وقابلة للتشغيل من غير خطوات مخفية.

---

## القواعد الثابتة (ما تكسرهاش)

1. **بدون build step وبدون فريمورك.** HTML + CSS + JS عادي. مفيش React/Vue/Vite/Webpack.
   الملفات اللي في الريبو هي اللي بتشتغل على GitHub Pages زي ما هي.
2. **مفيش CDN.** مفيش خطوط أو مكتبات من الإنترنت. Supabase JS محفوظ محليًا في `vendor/supabase.js`.
   (لو حد طلب تحديثه: نزّل `@supabase/supabase-js@2` UMD وحطه مكانه.)
3. **عربي RTL، موبايل أولًا.** لازم يشتغل على شاشة ٣٦٠ بكسل بدون قص أو تراكب.
4. **مفيش أسرار في العميل.** `service_role` ممنوع يتحط في `config.js` أو أي ملف بيتنشر.
   الـ `anon key` عادي ينشر (الحماية في RLS).
5. **ممنوع تخترع أسماء أشخاص حقيقية** في أي ملف تسليم. أسماء العينة `مثال ١ ... مثال ١٢٠` بس.

---

## تشغيل المشروع محليًا («شغّل المشروع»)

من فولدر المشروع (جذر الريبو، اللي فيه `index.html`):

```powershell
py -m http.server 8080
```

لو `py` مش موجود: `python -m http.server 8080` أو `npx serve -l 8080`.
بعدين افتح <http://localhost:8080>.

> لازم سيرفر HTTP. فتح `index.html` بالدبل كليك (`file://`) بيكسر حاجات في المتصفح.

**وضع تجريبي:** لو `config.js` فاضي (مفيش `SUPABASE_URL`)، الموقع بيشتغل ببيانات تجريبية
في `localStorage` (١٢٠ شخص بأسماء «مثال ١..١٢٠» + حركات الشهر). الدخول:

```
demo@team.local / demo1234
```

وضع التجربة بيظهر شريط أصفر فوق. عشان تربطه بـ Supabase: املأ `config.js`.

---

## خريطة الملفات

| الملف | وظيفته |
|---|---|
| `index.html` | الهيكل بس. مفيش منطق. |
| `styles.css` | كل الستايل (متغيرات CSS في `:root`). |
| `app.js` | التطبيق كله: التوجيه، الشاشات، الحسابات، طبقة البيانات، وضع التجربة. |
| `config.js` | **الملف الوحيد اللي المستخدم بيعدّله**: رابط Supabase والمفتاح العام. |
| `vendor/supabase.js` | Supabase JS v2 (UMD) محفوظ محليًا. |
| `assets/icon.svg` | أيقونة الموقع. |
| `supabase/schema.sql` | الجداول + الـ triggers + RLS + Realtime + الإعدادات الافتراضية. |
| `supabase/functions/telegram-webhook/index.ts` | Edge Function: webhook تليجرام + إشعار «الموقع عدّل». |
| `supabase/functions/telegram-webhook/parse.ts` | تحليل رسايل تليجرام (منطق خالص، سهل الاختبار). |
| `people-template.csv` | ١٢٠ صف مكان شاغر للاستيراد في جدول `people`. |
| `SETUP-AR.md` | دليل الإعداد للمستخدم (عربي). |
| `AGENTS.md` | الملف ده. |

---

## المعمارية في سطور

- **صفحة واحدة + hash routing**: `#/board` (الافتراضي)، `#/person/<id>`، `#/move[/<id>]`، `#/settings`.
  كل الشاشات دوال `view*()` في `app.js` وبترجّع HTML نصي، و`render()` بتحطهم في `#app`.
- **الأحداث**: مستمع واحد على `document` لكل من `click` / `input` / `change` / `submit`،
  والعناصر بتتكلم بأتريبيوت `data-action` (و`data-value` / `data-id`).
  **لو ضفت زرار جديد، ضيف الحالة بتاعته في الـ click handler الموجود — مفيش listeners متفرقة.**
- **طبقة البيانات**: كائن `api` فيه تنفيذين — Supabase و وضع تجريبي (`demoStore`).
  أي شاشة بتتكلم مع `api` بس، ما بتلمسش `sb` مباشرة.
- **التحديث اللحظي**: `api.subscribe()` بيعمل قناة Realtime على `people` و `movements`،
  وأي تغيير بيستدعي `reload()` + `render()` بعد ٤٠٠ مللي.

### نموذج البيانات

- `people` — الحالة الحالية لكل شخص (`name`, `location`, `status`, `sort_order`, `active`).
- `movements` — **تاريخ** كل تغيير (`from_*`, `to_*`, `changed_at`, `changed_by_email`, `source`).
  الحالة الحالية = آخر حركة. الحركة بتتسجل تلقائيًا من trigger على `people`
  (`log_person_change`) — **متعملش insert في `movements` من العميل**، والـ RLS بيمنع ده أصلًا.
- `settings` — صف واحد (`id = 1`) فيه `data jsonb`: `colors`, `work[]`, `leave[]`,
  `workTarget`, `leaveTarget`, `warnThreshold`.

### حساب الأيام (في `computeStats()`)

لكل شخص ولكل يوم من أول الشهر لحد النهارده: الحالة السارية في آخر اليوم =
آخر حركة `changed_at <= نهاية اليوم`. الحالة قبل أول حركة في الشهر = `from_status` بتاع أول حركة
(ولو مفيش حركات خالص = الحالة الحالية). الأيام بتتحسب لكل حالة، وبعدها:

```
workDays  = مجموع أيام الحالات اللي في settings.work
leaveDays = مجموع أيام الحالات اللي في settings.leave
```

### التحذير (في `monthVerdict()`)

أيام الشغل والإجازة بيتنافسوا على نفس أيام الشهر (اليوم الواحد ليه حالة واحدة،
و20 شغل + 10 إجازة = 30 يوم في شهر 31 يوم). فمينفعش نحكم على كل هدف لوحده:

```
remaining_work  = max(0, work_target  - work_days)
remaining_leave = max(0, leave_target - leave_days)
remaining_total = remaining_work + remaining_leave
daysLeft        = أيام الشهر - تاريخ اليوم

remaining_total > daysLeft                         → أحمر  (مش مكمل)
remaining_total > 0 و daysLeft - total <= warnThreshold → أصفر (لسه محتاج أيام، والوقت ضيق)
غير كده                                            → عادي
```

الشارة على الصف بتعرض `remaining_total` (أو «مش مكمل» للأحمر).
الأرقام لكل هدف (شغل ١٣/٢٠ · إجازة ٧/١٠) بتفضل ظاهرة في الصف وفي شاشة الشخص،
وشاشة الشخص فيها بانر «الموقف» بالتفصيل (كام شغل + كام إجازة).

> نتيجة طبيعية للأهداف الافتراضية (20 + 10 = 30 في شهر 31 يوم): «عادي» مش ممكن
> غير في آخر يوم أو اتنين من الشهر لما الشخص يكون خلّص الهدفين. باقي الشهر الناس
> يا إما أصفر (على المسار) يا أحمر (متأخر يومين أو أكتر). لو عايز مجال أوسع،
> قلّل الأهداف من شاشة الإعدادات.

> خُد بالك من المنطق ده بالظبط — المستخدم اختاره بنفسه وممكن يكون حساس للتغيير.

---

## المتغيرات والإعدادات

### في المتصفح (`config.js`)

| المتغير | إجباري | معناه |
|---|---|---|
| `SUPABASE_URL` | آه | `https://<ref>.supabase.co` |
| `SUPABASE_ANON_KEY` | آه | المفتاح العام (anon) |
| `NOTIFY_FUNCTION` | لا | اسم الدالة اللي بتبعت لتليجرام (افتراضي `telegram-webhook`) |

### في Supabase (أسرار Edge Function)

| السر | إجباري | معناه |
|---|---|---|
| `TELEGRAM_BOT_TOKEN` | آه | توكن البوت من @BotFather |
| `TELEGRAM_GROUP_ID` | آه | id الجروب (`-100...`)، ممكن أكتر من واحد مفصولين بفاصلة |
| `TELEGRAM_WEBHOOK_SECRET` | آه | نفس القيمة اللي في `setWebhook?secret_token=` |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | تلقائي | Supabase بيوفرهم للدالة |

---

## ترتيب الإعداد (نفس ترتيب `SETUP-AR.md`)

1. مشروع Supabase → 2. تشغيل `supabase/schema.sql` → 3. تعبئة `config.js` →
4. إنشاء المستخدمين + قفل التسجيل → 5. استيراد `people-template.csv` →
6. `supabase link` → 7. `supabase functions deploy telegram-webhook --no-verify-jwt` →
8. `supabase secrets set ...` → 9. بوت تليجرام + `/setprivacy` Disable → 10. `setWebhook` →
11. GitHub Pages (ريبو اسمه `team`، و`index.html` في الجذر).

---

## مهام شائعة (وإزاي تعملها صح)

**تغيير الألوان الافتراضية** — `DEFAULT_SETTINGS.colors` في `app.js` + `supabase/schema.sql`
(جزء `insert into public.settings`). الألوان الحالية للمستخدم بتتغير من شاشة الإعدادات.

**تغيير الحالات أو المواقع** — ٤ أماكن لازم تتغير مع بعض:
`STATUSES`/`LOCATIONS` في `app.js`، الـ `check` constraints و`insert ... settings` في `schema.sql`،
و`KEYWORDS` في `parse.ts`. لو نسيت واحدة، البيانات هتترفض من قاعدة البيانات أو البوت مش هيفهمها.

**تعديل صياغات البوت** — كلها في `parse.ts` (`KEYWORDS` للكلمات، `VERBS` للأفعال).
اختبرها بـ:

```powershell
npx tsx -e "import {parseMessage,rankPeople} from './supabase/functions/telegram-webhook/parse.ts'; console.log(parseMessage('محمد علي طالع بريمة'))"
```

**إضافة شاشة جديدة** — دالة `viewX()` + حالة في `parseHash()` + سطر في `TITLES` + زرار في `navBar()`.

**الاستعلام من قاعدة البيانات** — اقرأ بس (`select`). ممنوع `insert/update` في `movements`
من العميل (الـ RLS بيمنعه، والـ trigger هو المسؤول).

---

## اختبار يدوي قبل أي تسليم

1. شغّل السيرفر المحلي، وادخل بـ `demo@team.local` / `demo1234` (وضع تجريبي).
2. اللوحة: فيه صف أحمر وصف أصفر، البحث بيلاقي اسم، فلاتر المكان/الحالة/التحذير شغالة.
3. افتح شخص → الأيام والحركات ظاهرة.
4. نقل شخص: اختار حالة جديدة → تأكيد → ظهر toast، واللوحة اتحدثت، والحركة اتسجلت.
5. الإعدادات: غيّر لون + احفظ → اللوحة أخدت اللون الجديد.
6. صغّر الشاشة لـ ٣٦٠ بكسل: مفيش نص مقصوص أو متراكب.

**اختبار البوت** (من غير تليجرام): استخدم `parse.ts` زي المثال فوق، وتأكد إن:
اسم مبهم بيرجّع أكتر من مرشح، واسم مش موجود بيرجّع `[]`.

---

## حاجات متعمّدة إنها مش موجودة

- مفيش أدمن/صلاحيات مختلفة: **كل المستخدمين المسجلين ليهم نفس الصلاحيات** (ده طلب المستخدم).
- مفيش صفحة لإضافة/حذف أشخاص (الاستيراد من Supabase Table Editor أو CSV).
- مفيش offline / PWA.
- مفيش سجل حركات لأكتر من الشهر الحالي في الواجهة (البيانات كلها موجودة في `movements`،
  بس الشاشة بتقرا الشهر الحالي).
