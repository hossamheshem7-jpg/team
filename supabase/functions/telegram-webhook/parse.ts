// =====================================================================
//  تحليل رسايل تليجرام — منطق مستقل عن Deno/Supabase (سهل اختباره)
// =====================================================================

export const LOCATIONS = ["أبو رديس", "القاهرة", "رأس غارب"] as const;
export const STATUSES = ["يارد", "بريمة", "إجازة", "شركة", "كاجوال"] as const;

export type Target = { type: "status" | "location"; value: string };
export type Person = { id: string; name: string; location: string; status: string };
export type Match = { person: Person; score: number };
export type Parsed = { nameQuery: string; target: Target | null };

// الشكل المطبَّع للكلمة → الحالة/المكان الرسمي
export const KEYWORDS: Array<{ k: string; type: "status" | "location"; value: string }> = [
  { k: "يارد", type: "status", value: "يارد" },
  { k: "اليارد", type: "status", value: "يارد" },

  { k: "بريمه", type: "status", value: "بريمة" },
  { k: "البريمه", type: "status", value: "بريمة" },

  { k: "اجازه", type: "status", value: "إجازة" },
  { k: "الاجازه", type: "status", value: "إجازة" },

  { k: "شركه", type: "status", value: "شركة" },
  { k: "الشركه", type: "status", value: "شركة" },

  { k: "كاجوال", type: "status", value: "كاجوال" },
  { k: "الكاجوال", type: "status", value: "كاجوال" },
  { k: "كاجول", type: "status", value: "كاجوال" },

  { k: "ابو رديس", type: "location", value: "أبو رديس" },
  { k: "ابورديس", type: "location", value: "أبو رديس" },

  { k: "القاهره", type: "location", value: "القاهرة" },
  { k: "قاهره", type: "location", value: "القاهرة" },
  { k: "كايرو", type: "location", value: "القاهرة" },

  { k: "راس غارب", type: "location", value: "رأس غارب" },
  { k: "راسغارب", type: "location", value: "رأس غارب" },
  { k: "غارب", type: "location", value: "رأس غارب" },
];

// أفعال الحركة المصرية — بتتشال من الجزء اللي قبل الهدف
export const VERBS = new Set([
  "طالع", "نازل", "رايح", "راجع", "رجع", "طلع", "نزل", "راح",
  "اتنقل", "نقل", "حول", "في", "بقى", "بقا", "اصبح", "رجعوا",
  "خرج", "داخل", "مسافر", "سافر", "ورايح", "ونازل", "وطالع",
]);

const AR_LETTER = /[\u0621-\u064A0-9a-zA-Z\u0660-\u0669\u06F0-\u06F9]/;

export function normalize(input: string): string {
  return (input || "")
    .replace(/[\u064B-\u0652\u0670\u0640]/g, "") // تشكيل وتطويل
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[^\u0621-\u064A0-9a-zA-Z\u0660-\u0669\u06F0-\u06F9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function lastBoundaryIndex(text: string, kw: string): number {
  let from = 0;
  let last = -1;
  while (from <= text.length) {
    const i = text.indexOf(kw, from);
    if (i < 0) break;
    const before = i > 0 ? text[i - 1] : " ";
    const after = i + kw.length < text.length ? text[i + kw.length] : " ";
    if (!AR_LETTER.test(before) && !AR_LETTER.test(after)) last = i;
    from = i + 1;
  }
  return last;
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev: number[] = new Array(n + 1).fill(0).map((_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur: number[] = [i];
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = cur;
  }
  return prev[n];
}

export function similarity(a: string, b: string): number {
  if (!a || !b) return 0;
  return 1 - levenshtein(a, b) / Math.max(a.length, b.length);
}

/** "محمد علي طالع بريمة" → { nameQuery: "محمد علي", target: {status: "بريمة"} } */
export function parseMessage(rawText: string): Parsed {
  const text = normalize(rawText);

  // الهدف = الكلمة اللي بتخلص في أقصى اليمين (آخر حاجة اتقالت)،
  // ولو أكتر من كلمة بتخلص في نفس المكان نختار الأطول ("راس غارب" مش "غارب")
  let best: { index: number; len: number; target: Target } | null = null;
  for (const kw of KEYWORDS) {
    const idx = lastBoundaryIndex(text, kw.k);
    if (idx < 0) continue;
    const endIdx = idx + kw.k.length;
    const bestEnd = best ? best.index + best.len : -1;
    if (!best || endIdx > bestEnd || (endIdx === bestEnd && kw.k.length > best.len)) {
      best = { index: idx, len: kw.k.length, target: { type: kw.type, value: kw.value } };
    }
  }

  if (!best) return { nameQuery: text, target: null };

  let namePart = text.slice(0, best.index).trim();
  if (!namePart) namePart = text.slice(best.index + best.len).trim();

  const tokens = namePart.split(" ").filter(Boolean);
  while (tokens.length) {
    const t = tokens[tokens.length - 1];
    if (VERBS.has(t) || t === "ال" || t === "و" || t === "يا") tokens.pop();
    else break;
  }

  return { nameQuery: tokens.join(" ").trim(), target: best.target };
}

export function scoreName(query: string, personName: string): number {
  const q = query;
  const n = normalize(personName);
  if (!q || !n) return 0;
  if (q === n) return 1000;

  const qTokens = q.split(" ").filter(Boolean);
  const nTokens = n.split(" ").filter(Boolean);

  if (n.startsWith(q)) return 900 - Math.min(100, n.length - q.length);
  if (n.includes(q)) return 800;
  if (q.includes(n)) return 760;

  const matched = qTokens.filter((t) => nTokens.some((x) => x === t)).length;
  if (matched > 0) {
    return 500 + Math.round((matched / Math.max(qTokens.length, nTokens.length)) * 200);
  }

  return Math.round(similarity(q, n) * 400);
}

export const NAME_OK = 620; // أقل من كده = مش متأكد

export function rankPeople(query: string, people: Person[]): Match[] {
  const q = normalize(query);
  if (!q) return [];
  return people
    .map((person) => ({ person, score: scoreName(q, person.name) }))
    .filter((m) => m.score >= 220)
    .sort((a, b) => b.score - a.score || a.person.name.localeCompare(b.person.name, "ar"));
}

/** أقرب الناس لأي اسم — حتى لو المطابقة ضعيفة (للرد "مش لاقي حد") */
export function closestPeople(query: string, people: Person[], n = 3): Match[] {
  const q = normalize(query);
  if (!q) return [];
  return people
    .map((person) => ({ person, score: scoreName(q, person.name) }))
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, n);
}
