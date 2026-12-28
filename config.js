/* =====================================================================
   إعدادات لوحة التيم
   ---------------------------------------------------------------------
   SUPABASE_URL متسجل بالفعل (مشروعك: pkzdphfyxaqxhpvjubhq).
   اللي ناقص: المفتاح العام بس.
   Supabase Dashboard → Project Settings → API
     • Project URL        → SUPABASE_URL   (متسجل)
     • anon public key    → SUPABASE_ANON_KEY   (ده مفتاح عام آمن للعرض)
   لو المفتاح فاضي، الموقع يشتغل "وضع تجريبي" ببيانات محفوظة في المتصفح.
   ===================================================================== */

window.TEAM_BOARD_CONFIG = {
  SUPABASE_URL: "https://pkzdphfyxaqxhpvjubhq.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBremRwaGZ5eGFxeGhwdmp1YmhxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg0NjMxNTksImV4cCI6MjExNDAzOTE1OX0.AQkmCB-BJ1_TeT-oAdVwzjG-m6Ki4q7qlvyeIHZ82xA",

  // اسم الـ Edge Function اللي بيبعت رسايل تليجرام (متغيّرهاش إلا لو غيّرت اسمها)
  NOTIFY_FUNCTION: "telegram-webhook"
};
