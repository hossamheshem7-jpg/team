// =====================================================================
//  لوحة التيم — Supabase Edge Function: telegram-webhook
// ---------------------------------------------------------------------
//  فيها مسارين:
//   1) webhook تليجرام  ← Telegram بيبعت هنا رسايل الجروب
//   2) notify           ← الموقع بينادي عليها بعد أي تعديل عشان تبعت رسالة للجروب
//
//  النشر:
//    supabase functions deploy telegram-webhook --no-verify-jwt
//  الأسرار المطلوبة (supabase secrets set ...):
//    TELEGRAM_BOT_TOKEN
//    TELEGRAM_GROUP_ID
//    TELEGRAM_WEBHOOK_SECRET
//  (SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY موجودين جاهزين في الدالة)
// =====================================================================

import { createClient } from "npm:@supabase/supabase-js@2";
import {
  LOCATIONS,
  STATUSES,
  NAME_OK,
  closestPeople,
  parseMessage,
  rankPeople,
  type Person,
} from "./parse.ts";

// ---------------------------------------------------------------------
// ثوابت
// ---------------------------------------------------------------------

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// ---------------------------------------------------------------------
// تليجرام
// ---------------------------------------------------------------------

async function tgSend(chatId: string | number, text: string, replyTo?: number): Promise<void> {
  const token = Deno.env.get("TELEGRAM_BOT_TOKEN");
  if (!token) {
    console.error("TELEGRAM_BOT_TOKEN مش متظبط");
    return;
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        reply_to_message_id: replyTo,
        allow_sending_without_reply: true,
        disable_web_page_preview: true,
      }),
    });
    if (!res.ok) console.error("telegram send failed", res.status, await res.text());
  } catch (e) {
    console.error("telegram send error", e);
  }
}

function admin() {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    {
      auth: { persistSession: false },
      // الـ trigger بيقرأ الهيدر ده ويسجّل الحركة كـ telegram
      global: { headers: { "x-source": "telegram" } },
    },
  );
}

async function loadPeople(): Promise<Person[]> {
  const { data, error } = await admin()
    .from("people")
    .select("id, name, location, status")
    .eq("active", true)
    .order("name");
  if (error) throw new Error(error.message);
  return (data ?? []) as Person[];
}

const HELP = [
  "👋 اكتب اسم الشخص وبعده الحالة أو المكان:",
  "• محمد علي طالع بريمة",
  "• محمد علي نازل إجازة",
  "• محمد علي رايح أبو رديس",
  "• محمد علي رجع يارد",
  "",
  `الحالات: ${STATUSES.join(" · ")}`,
  `الأماكن: ${LOCATIONS.join(" · ")}`,
].join("\n");

// ---------------------------------------------------------------------
// مسار تليجرام
// ---------------------------------------------------------------------

async function handleTelegram(req: Request, update: any): Promise<Response> {
  const secret = Deno.env.get("TELEGRAM_WEBHOOK_SECRET");
  if (secret) {
    const got = req.headers.get("x-telegram-bot-api-secret-token");
    if (got !== secret) {
      console.warn("secret mismatch");
      return new Response("forbidden", { status: 401 });
    }
  }

  const msg = update?.message ?? update?.channel_post ?? null;
  if (!msg || typeof msg.text !== "string") return ok();

  const chatId = String(msg.chat?.id ?? "");
  const groupIds = String(Deno.env.get("TELEGRAM_GROUP_ID") ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

  // الجروب بس. أي شات تاني يتجاهل تمامًا.
  if (!groupIds.length || !groupIds.includes(chatId)) return ok();

  const text = msg.text.trim();
  const from = msg.from?.first_name || msg.from?.username || "";

  if (/^\/(start|help)\b/i.test(text)) {
    await tgSend(chatId, HELP);
    return ok();
  }

  if (text.startsWith("/")) return ok(); // أوامر تانية مش بتاعتنا

  const { nameQuery, target } = parseMessage(text);

  if (!target) {
    await tgSend(
      chatId,
      `مش فاهم الحالة أو المكان في: «${text}»\nجرب: محمد علي طالع بريمة`,
      msg.message_id,
    );
    return ok();
  }

  if (!nameQuery) {
    await tgSend(chatId, "اكتب اسم الشخص الأول، مثال: محمد علي طالع بريمة", msg.message_id);
    return ok();
  }

  const people = await loadPeople();
  const ranked = rankPeople(nameQuery, people);

  if (!ranked.length) {
    const near = closestPeople(nameQuery, people, 3)
      .map((m) => `• ${m.person.name} — ${m.person.location}`)
      .join("\n");
    await tgSend(
      chatId,
      `مش لاقي حد بالاسم: «${nameQuery}»\n` +
        (near ? `أقرب ناس:\n${near}\n` : "") +
        "مفيش تغيير.",
      msg.message_id,
    );
    return ok();
  }

  const top = ranked[0];

  // اسم مش واضح
  if (top.score < NAME_OK) {
    const near = ranked.slice(0, 4).map((m) => `• ${m.person.name} — ${m.person.location}`);
    await tgSend(
      chatId,
      `الاسم «${nameQuery}» مش واضح. أقرب ناس:\n${near.join("\n")}\nمفيش تغيير.`,
      msg.message_id,
    );
    return ok();
  }

  // أكتر من شخص بنفس الاسم
  const ties = ranked.filter((m) => top.score - m.score <= 30 && m.score >= NAME_OK);
  if (ties.length > 1) {
    const list = ties.slice(0, 5).map((m) => `• ${m.person.name} — ${m.person.location} / ${m.person.status}`);
    await tgSend(
      chatId,
      `الاسم «${nameQuery}» ينطبق على أكتر من شخص:\n${list.join("\n")}\nاكتب اسم أوضح. مفيش تغيير.`,
      msg.message_id,
    );
    return ok();
  }

  const person = top.person;
  const patch: Record<string, string> = {};
  if (target.type === "status" && target.value !== person.status) patch.status = target.value;
  if (target.type === "location" && target.value !== person.location) patch.location = target.value;

  if (!Object.keys(patch).length) {
    const current = target.type === "status" ? person.status : person.location;
    await tgSend(chatId, `ℹ️ ${person.name} بالفعل ${current}. مفيش تغيير.`, msg.message_id);
    return ok();
  }

  const { error } = await admin().from("people").update(patch).eq("id", person.id);
  if (error) {
    console.error("update failed", error);
    await tgSend(chatId, "حصل خطأ في الحفظ. جرب تاني.", msg.message_id);
    return ok();
  }

  const status = patch.status ?? person.status;
  const location = patch.location ?? person.location;
  const line = patch.status
    ? `✅ ${person.name} — ${status} · ${location}`
    : `✅ ${person.name} — راح ${location} (${status})`;

  await tgSend(chatId, from ? `${line}\n👤 ${from}` : line, msg.message_id);
  return ok();
}

// ---------------------------------------------------------------------
// مسار الإشعار من الموقع (بعد أي تعديل)
// ---------------------------------------------------------------------

async function handleNotify(req: Request, body: any): Promise<Response> {
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return json({ ok: false, error: "missing token" }, 401);

  // لازم يكون مستخدم مسجّل فعلاً (مش أي حد عنده anon key)
  const asUser = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } },
  );
  const { data: userData, error: userErr } = await asUser.auth.getUser(token);
  if (userErr || !userData?.user) return json({ ok: false, error: "unauthorized" }, 401);

  const personId = String(body?.person_id ?? "");
  if (!personId) return json({ ok: false, error: "missing person_id" }, 400);

  const db = admin();
  const { data: person, error: pErr } = await db
    .from("people")
    .select("id, name, location, status")
    .eq("id", personId)
    .maybeSingle();
  if (pErr || !person) return json({ ok: false, error: "person not found" }, 404);

  const { data: lastMove } = await db
    .from("movements")
    .select("from_status, to_status, from_location, to_location, changed_at")
    .eq("person_id", personId)
    .order("changed_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  // لو آخر حركة قديمة، يبقى في حد نادى الدالة من غير تغيير — منبعتش تكرار
  if (lastMove?.changed_at) {
    const ageMs = Date.now() - new Date(lastMove.changed_at).getTime();
    if (ageMs > 90_000) return json({ ok: true, skipped: "stale" });
  }

  const groupId = String(Deno.env.get("TELEGRAM_GROUP_ID") ?? "").split(",")[0].trim();
  if (!groupId) return json({ ok: false, error: "no group configured" }, 500);

  const email = userData.user.email ?? "";
  const lines = [`📱 ${person.name} — ${person.status} · ${person.location}`];
  const changes: string[] = [];
  if (lastMove && lastMove.from_status !== lastMove.to_status) {
    changes.push(`الحالة: ${lastMove.from_status} → ${lastMove.to_status}`);
  }
  if (lastMove && lastMove.from_location !== lastMove.to_location) {
    changes.push(`المكان: ${lastMove.from_location} → ${lastMove.to_location}`);
  }
  if (changes.length) lines.push(changes.join("\n"));
  if (email) lines.push(`👤 ${email}`);

  await tgSend(groupId, lines.join("\n"));
  return json({ ok: true });
}

// ---------------------------------------------------------------------
// نقطة الدخول
// ---------------------------------------------------------------------

function ok() { return new Response("ok", { status: 200 }); }

function json(obj: unknown, status = 200): Response {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, error: "POST only" }, 405);

  let body: any = null;
  const raw = await req.text();
  try {
    body = raw ? JSON.parse(raw) : null;
  } catch {
    body = null;
  }

  try {
    if (body && body.action === "notify") return await handleNotify(req, body);
    if (body && (body.message || body.channel_post || body.update_id)) {
      return await handleTelegram(req, body);
    }
    return json({ ok: true, note: "nothing to do" });
  } catch (e) {
    console.error("handler error", e);
    return json({ ok: false, error: String(e) }, 500);
  }
});
