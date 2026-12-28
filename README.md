# لوحة التيم

لوحة حضور وحركة فريق (~١٢٠ شخص على ٣ مواقع) — عربي، RTL، موبايل أولًا.
مبنية كصفحة ثابتة (HTML/CSS/JS بدون build) + Supabase للدخول والبيانات والتحديث اللحظي + بوت تليجرام.

## ابدأ من هنا

- **الإعداد الكامل خطوة بخطوة:** [`SETUP-AR.md`](SETUP-AR.md)
- **تعليمات أدوات البرمجة (OpenCode):** [`AGENTS.md`](AGENTS.md)
- **أسماء الفريق:** [`people-template.csv`](people-template.csv) (١٢٠ صف مكان شاغر — بدّلهم بأسمائك)

## تشغيل سريع (وضع تجريبي)

```bash
python -m http.server 8080
```

افتح <http://localhost:8080> — دخول: `demo@team.local` / `demo1234`.
عشان يشتغل بجد: املأ `config.js` بمفاتيح مشروع Supabase بتاعك.
