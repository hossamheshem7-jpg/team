/* =====================================================================
   لوحة التيم — تطبيق صفحة واحدة
   ---------------------------------------------------------------------
   • بدون build step، بدون فريمورك.
   • Supabase للدخول والبيانات والتحديث اللحظي (Realtime).
   • لو config.js فاضي → وضع تجريبي ببيانات في المتصفح (localStorage).
   ===================================================================== */
(function () {
  'use strict';

  /* ================= الثوابت ================= */

  var LOCATIONS = ['أبو رديس', 'القاهرة · زهراء المعادي', 'رأس غارب'];
  var STATUSES = ['يارد', 'بريمة', 'إجازة'];
  var KINDS = ['موظف', 'كاجوال'];

  // شكل الحالة كمان مش لون بس (مهم لعمى الألوان)
  var STATUS_GLYPH = { 'يارد': '●', 'بريمة': '▲', 'إجازة': '■' };

  // ألوان اللوكيشن — مختلفة في الدرجة والسطوع
  var LOC_COLOR = {
    'أبو رديس': '#0B3D66',
    'القاهرة · زهراء المعادي': '#7A3E9D',
    'رأس غارب': '#8A4B08'
  };
  var LOC_SHORT = {
    'أبو رديس': 'أبو رديس',
    'القاهرة · زهراء المعادي': 'القاهرة',
    'رأس غارب': 'رأس غارب'
  };

  // ربط الفريق بالمكان (للنقل الدائم)
  var LOC_OF_TEAM = { 'A-R': 'أبو رديس', 'ZM&GH': 'القاهرة · زهراء المعادي' };
  var TEAM_OF_LOC = { 'أبو رديس': 'A-R', 'القاهرة · زهراء المعادي': 'ZM&GH' };

  // النصين
  var TEAMS = [
    { key: 'A-R', tag: 'A\\R', name: 'أبو رديس', cls: 'half-ar' },
    { key: 'ZM&GH', tag: 'Z\\M&GH', name: 'القاهرة', cls: 'half-zm' }
  ];

  var AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
    'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

  var DEFAULT_SETTINGS = {
    colors: {
      'يارد': '#0072B2',
      'بريمة': '#009E73',
      'إجازة': '#CC79A7'
    },
    work: ['يارد', 'بريمة'],
    leave: ['إجازة'],
    workTarget: 20,
    leaveTarget: 10,
    warnThreshold: 3
  };

  var DEMO_EMAIL = 'demo@team.local';
  var DEMO_PASS = 'demo1234';
  var DEMO_KEY = 'tb.demo.v1';

  var CFG = window.TEAM_BOARD_CONFIG || {};
  var SIGNUP_FN = String(CFG.SIGNUP_FUNCTION || 'signup').trim();
  var SB_URL = String(CFG.SUPABASE_URL || '').trim();
  var SB_KEY = String(CFG.SUPABASE_ANON_KEY || '').trim();
  var HAS_SB = !!(window.supabase && window.supabase.createClient);
  var DEMO = !(SB_URL.indexOf('http') === 0 && SB_KEY.length > 30 && HAS_SB);

  var sb = null;
  if (!DEMO) {
    try {
      sb = window.supabase.createClient(SB_URL, SB_KEY);
    } catch (e) {
      console.error('Supabase init failed', e);
      DEMO = true;
    }
  }

  /* ================= أدوات مساعدة ================= */

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function fmtDay(d) { return d.getDate() + ' ' + AR_MONTHS[d.getMonth()]; }

  function fmtDateTime(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.getDate() + ' ' + AR_MONTHS[d.getMonth()] + ' · ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function monthLabel(d) {
    d = d || new Date();
    return AR_MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  }

  var AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  function toArabicDigits(n) {
    return String(n).replace(/[0-9]/g, function (c) { return AR_DIGITS[+c]; });
  }

  // تطبيع عربي: للبحث ومطابقة الأسماء
  function norm(s) {
    return String(s == null ? '' : s)
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/[^\u0621-\u064A0-9a-zA-Z\u0660-\u0669\u06F0-\u06F9 ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  // مفتاح للمقارنة: بيشيل الشرطات والمسافات (C-102 → c102)
  function numKey(v) {
    return norm(String(v == null ? '' : v)).replace(/ /g, '');
  }

  function hexToRgba(hex, a) {
    var h = String(hex || '').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    if (!/^[0-9a-fA-F]{6}$/.test(h)) h = '64748b';
    var r = parseInt(h.slice(0, 2), 16),
      g = parseInt(h.slice(2, 4), 16),
      b = parseInt(h.slice(4, 6), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }

  function el(id) { return document.getElementById(id); }

  function statusColor(st) {
    var c = state.settings.colors && state.settings.colors[st];
    return c || '#64748b';
  }

  /* ================= الوضع الليلي ================= */

  var THEME_KEY = 'tb.theme';

  function themePref() {
    try { return localStorage.getItem(THEME_KEY) || ''; } catch (e) { return ''; }
  }

  function systemTheme() {
    try {
      return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
    } catch (e) { return 'light'; }
  }

  function currentTheme() {
    var t = themePref();
    return (t === 'dark' || t === 'light') ? t : systemTheme();
  }

  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t === 'dark' ? 'dark' : 'light');
  }

  function toggleTheme() {
    var next = currentTheme() === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(THEME_KEY, next); } catch (e) { /* ignore */ }
    applyTheme(next);
    render();
  }

  // أيقونة SVG (مفيش خطوط أو مكتبات خارجية)
  function themeIcon(t) {
    if (t === 'dark') {
      // شمس = اضغط تحوّل لفاتح
      return '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">' +
        '<circle cx="12" cy="12" r="4.1" fill="currentColor"/>' +
        '<g stroke="currentColor" stroke-width="2" stroke-linecap="round">' +
        '<path d="M12 2.4v2.4M12 19.2v2.4M2.4 12h2.4M19.2 12h2.4M5.2 5.2l1.7 1.7M17.1 17.1l1.7 1.7M18.8 5.2l-1.7 1.7M6.9 17.1l-1.7 1.7"/>' +
        '</g></svg>';
    }
    // قمر = اضغط تحوّل لغامق
    return '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">' +
      '<path d="M20.2 14.6A8.6 8.6 0 0 1 9.4 3.8a8.6 8.6 0 1 0 10.8 10.8z" fill="currentColor"/></svg>';
  }

  /* ================= الحالة ================= */

  var state = {
    booting: true,
    session: null,
    people: [],
    movements: [],
    settings: clone(DEFAULT_SETTINGS),
    error: '',
    filters: { q: '', location: '', status: '', level: '' },
    sort: 'level', // level = التحذيرات الأول | name = بالاسم
    route: { name: 'board', id: null },
    move: { personId: null, location: '', status: '', mode: 'temp', team: '', date: '' },
    authTab: 'login',   // login | signup
    role: '',           // admin | member | viewer | pending | '' (مش معروف)
    sheet: null,        // { personId } — قائمة تغيير الحالة السريعة
    month: { y: new Date().getFullYear(), m: new Date().getMonth() }, // الشهر المعروض
    carryIn: {},        // آخر حالة لكل شخص قبل أول الشهر المعروض
    form: null,         // مسودة إضافة/تعديل شخص
    busy: false
  };

  function mergeSettings(data) {
    var s = clone(DEFAULT_SETTINGS);
    if (data && typeof data === 'object') {
      if (data.colors && typeof data.colors === 'object') {
        STATUSES.forEach(function (st) {
          if (typeof data.colors[st] === 'string') s.colors[st] = data.colors[st];
        });
      }
      if (Array.isArray(data.work)) s.work = data.work.filter(function (x) { return STATUSES.indexOf(x) >= 0; });
      if (Array.isArray(data.leave)) s.leave = data.leave.filter(function (x) { return STATUSES.indexOf(x) >= 0; });
      if (Number(data.workTarget) > 0) s.workTarget = Number(data.workTarget);
      if (Number(data.leaveTarget) > 0) s.leaveTarget = Number(data.leaveTarget);
      if (data.warnThreshold !== undefined && !isNaN(Number(data.warnThreshold))) s.warnThreshold = Number(data.warnThreshold);
    }
    return s;
  }

  /* ================= الوضع التجريبي (seed) ================= */

  function buildDemoSeed() {
    var now = new Date();
    var y = now.getFullYear(), m = now.getMonth();
    var daysInMonth = new Date(y, m + 1, 0).getDate();
    var today = now.getDate();
    var daysLeft = daysInMonth - today;
    var tgtW = DEFAULT_SETTINGS.workTarget;
    var tgtL = DEFAULT_SETTINGS.leaveTarget;

    var seed = 20261228;
    function rnd() {
      seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    function at(day, h, min) {
      var d = Math.max(1, Math.min(day, daysInMonth));
      return new Date(y, m, d, h, min, 0, 0).toISOString();
    }
    function pick(arr) { return arr[Math.floor(rnd() * arr.length)]; }

    var people = [];
    var movements = [];

    // أقل أيام ناقصة ممكنة النهارده (لو كل يوم ليه حالة)
    var minMissing = Math.max(0, tgtW + tgtL - today);

    for (var i = 1; i <= 120; i++) {
      var id = 'demo-p' + i;
      var name = 'مثال ' + toArabicDigits(i);
      var curLoc = LOCATIONS[(i - 1) % 3];

      // الموقف: ناقص كام يوم في الإجمالي (شغل + إجازة)
      var r = rnd();
      var missing;
      if (r < 0.58) {
        missing = minMissing;                                   // على المسار
      } else if (r < 0.78) {
        missing = Math.max(minMissing, daysLeft - Math.floor(rnd() * 4)); // قريب
        if (missing < minMissing) missing = minMissing;
      } else {
        missing = Math.max(daysLeft + 1, minMissing) + Math.floor(rnd() * 5); // متأخر
      }
      if (missing > tgtW + tgtL) missing = tgtW + tgtL;

      // قسّم الناقص بين شغل وإجازة
      var work = Math.max(0, tgtW - missing);
      var rest = missing - (tgtW - work);
      var leave = Math.max(0, tgtL - rest);
      if (work + leave > today) {
        var over = work + leave - today;
        var cut = Math.min(over, leave);
        leave -= cut;
        over -= cut;
        work = Math.max(0, work - over);
      }
      var other = Math.max(0, today - work - leave);

      var workStatus = rnd() < 0.3 ? 'بريمة' : 'يارد';
      var offStatus = 'إجازة';

      // تقسيم الشهر لأجزاء: شغل ← إجازة
      var segs = [];
      if (other > 0) segs.push({ status: offStatus, days: other });
      if (work > 0) {
        if (workStatus === 'بريمة' && work >= 4) {
          var half = Math.floor(work / 2);
          segs.push({ status: 'يارد', days: half });
          segs.push({ status: 'بريمة', days: work - half });
        } else {
          segs.push({ status: workStatus, days: work });
        }
      }
      if (leave > 0) segs.push({ status: 'إجازة', days: leave });
      if (!segs.length) segs.push({ status: 'يارد', days: today });

      // ترتيب عشوائي للأجزاء عشان الحالة الحالية تتنوع بين الناس
      for (var si2 = segs.length - 1; si2 > 0; si2--) {
        var jj = Math.floor(rnd() * (si2 + 1));
        var tmp = segs[si2];
        segs[si2] = segs[jj];
        segs[jj] = tmp;
      }

      var day = 1;
      var statusNow = segs[0].status;
      var prevStatus = null;

      segs.forEach(function (seg, si) {
        if (si === 0) {
          movements.push({
            id: 'demo-m' + i + '-0', person_id: id,
            from_location: null, to_location: curLoc,
            from_status: null, to_status: seg.status,
            changed_at: at(1, 8, 5), changed_by_email: null, source: 'import'
          });
        } else {
          movements.push({
            id: 'demo-m' + i + '-s' + si, person_id: id,
            from_location: curLoc, to_location: curLoc,
            from_status: prevStatus, to_status: seg.status,
            changed_at: at(day, 7, 45),
            changed_by_email: 'supervisor' + ((i % 9) + 1) + '@company.com',
            source: i % 5 === 0 ? 'telegram' : 'web'
          });
        }
        prevStatus = seg.status;
        statusNow = seg.status;
        day += seg.days;
      });

      // تغيير مكان لبعض الناس (وسط الشهر)
      if (rnd() < 0.2 && today > 6) {
        var otherLoc = pick(LOCATIONS.filter(function (x) { return x !== curLoc; }));
        movements.push({
          id: 'demo-m' + i + '-loc', person_id: id,
          from_location: curLoc, to_location: otherLoc,
          from_status: statusNow, to_status: statusNow,
          changed_at: at(1 + Math.floor(today / 2), 10, 10),
          changed_by_email: 'supervisor' + ((i % 9) + 1) + '@company.com', source: 'web'
        });
        curLoc = otherLoc;
      }

      // رتّب حركات الشخص بالوقت
      movements.sort(function (a, b) { return new Date(a.changed_at) - new Date(b.changed_at); });

      people.push({
        id: id, name: name,
        emp_no: (i % 3 === 0 ? 'C-' : '') + (900 + i),
        kind: i % 3 === 0 ? 'كاجوال' : 'موظف',
        team: curLoc === 'أبو رديس' ? 'A-R' : 'ZM&GH',
        location: curLoc, status: statusNow,
        sort_order: 100, active: true
      });
    }

    return {
      seedMonth: y + '-' + pad2(m + 1),
      people: people,
      movements: movements,
      settings: clone(DEFAULT_SETTINGS)
    };
  }

  var demoStore = {
    read: function () {
      var raw = null;
      try { raw = localStorage.getItem(DEMO_KEY); } catch (e) { raw = null; }
      var d = null;
      if (raw) { try { d = JSON.parse(raw); } catch (e) { d = null; } }
      var now = new Date();
      var mk = now.getFullYear() + '-' + pad2(now.getMonth() + 1);
      if (!d || !d.people || d.seedMonth !== mk) {
        d = buildDemoSeed();
        this.write(d);
      }
      return d;
    },
    write: function (d) {
      try { localStorage.setItem(DEMO_KEY, JSON.stringify(d)); } catch (e) { /* ignore */ }
    },
    reset: function () {
      try { localStorage.removeItem(DEMO_KEY); } catch (e) { /* ignore */ }
      return this.read();
    }
  };

  /* ================= طبقة البيانات ================= */

  function isCurrentMonth(mo) {
    var n = new Date();
    return mo.y === n.getFullYear() && mo.m === n.getMonth();
  }

  function monthStartISO(mo) {
    return new Date(mo.y, mo.m, 1, 0, 0, 0, 0).toISOString();
  }

  function monthEndISO(mo) {
    return new Date(mo.y, mo.m + 1, 1, 0, 0, 0, 0).toISOString();
  }

  // بنحمّل ١٢٠ يوم قبل الشهر — عشان نعرف حالة كل شخص في أول يوم من الشهر المعروض
  function monthLoadFromISO(mo) {
    return new Date(mo.y, mo.m, 1 - 120, 0, 0, 0, 0).toISOString();
  }

  function localDateStr(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function monthName(mo) {
    return AR_MONTHS[mo.m] + ' ' + mo.y;
  }

  function shiftMonth(delta) {
    var d = new Date(state.month.y, state.month.m + delta, 1);
    state.month = { y: d.getFullYear(), m: d.getMonth() };
    reload().then(function () { render(); });
  }

  function arPeopleError(msg) {
    var m = String(msg || '');
    if (/people_emp_no_key|duplicate key/i.test(m)) return 'الرقم الوظيفي ده مستخدم بالفعل.';
    if (/people_kind_chk/i.test(m)) return 'النوع لازم يكون موظف أو كاجوال.';
    if (/people_location_chk/i.test(m)) return 'المكان مش من الأماكن المعروفة.';
    if (/people_status_chk/i.test(m)) return 'الحالة لازم تكون يارد أو بريمة أو إجازة.';
    if (/people_team_chk/i.test(m)) return 'الفريق لازم يكون A-R أو ZM&GH.';
    if (/row-level security|permission denied/i.test(m)) return 'مش مسموح لك تعدّل — حسابك للعرض بس.';
    if (/position/i.test(m) && /does not exist|could not find|schema cache/i.test(m)) {
      return 'خانة الوظيفة لسه مش موجودة في الداتابيز — شغّل supabase/migration-5.sql الأول.';
    }
    return m;
  }

  function arAuthError(msg) {
    var m = String(msg || '');
    if (/invalid login credentials/i.test(m)) return 'الإيميل أو الباسورد غلط.';
    if (/email not confirmed/i.test(m)) return 'الإيميل لسه مش متأكد منه. فعّله من Supabase.';
    if (/invalid api key/i.test(m)) return 'مفتاح Supabase غلط في config.js.';
    if (/failed to fetch|networkerror|load failed/i.test(m)) return 'مش قادر أوصل للسيرفر. اتأكد من النت ومن رابط Supabase في config.js.';
    if (/rate limit|too many/i.test(m)) return 'محاولات كتير. استنى شوية وجرب تاني.';
    return m;
  }

  var api = {
    demo: DEMO,

    getSession: function () {
      if (DEMO) {
        try {
          var raw = localStorage.getItem('tb.demo.session');
          return Promise.resolve(raw ? JSON.parse(raw) : null);
        } catch (e) { return Promise.resolve(null); }
      }
      return sb.auth.getSession().then(function (res) {
        var s = res && res.data && res.data.session;
        return s ? { email: s.user.email, id: s.user.id } : null;
      });
    },

    // دور الحساب — بيحدد مين يعدّل ومين يشوف بس
    getRole: function () {
      if (DEMO) return Promise.resolve('admin');
      if (!state.session || !sb) return Promise.resolve('');
      return sb.from('profiles').select('role').eq('id', state.session.id).maybeSingle()
        .then(function (r) {
          if (r.error) return '';            // الجدول مش موجود (قبل migration-4)
          return r.data && r.data.role ? r.data.role : 'pending';
        }, function () { return ''; });
    },

    signIn: function (email, password) {
      if (DEMO) {
        if (String(email).trim().toLowerCase() === DEMO_EMAIL && password === DEMO_PASS) {
          var s = { email: DEMO_EMAIL, id: 'demo-user' };
          try { localStorage.setItem('tb.demo.session', JSON.stringify(s)); } catch (e) { /* ignore */ }
          return Promise.resolve(s);
        }
        return Promise.reject(new Error('بيانات الدخول التجريبية: ' + DEMO_EMAIL + ' / ' + DEMO_PASS));
      }
      return sb.auth.signInWithPassword({ email: email, password: password }).then(function (res) {
        if (res.error) throw new Error(arAuthError(res.error.message));
        return { email: res.data.user.email, id: res.data.user.id };
      });
    },

    // تسجيل حساب جديد بكود دعوة — التحقق من الكود على السيرفر (Supabase Edge Function)
    signUp: function (email, password, code) {
      if (DEMO) {
        return Promise.reject(new Error('التسجيل مش متاح في الوضع التجريبي — اربط Supabase الأول.'));
      }
      var url = SB_URL.replace(/\/+$/, '') + '/functions/v1/' + SIGNUP_FN;
      return fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SB_KEY,
          Authorization: 'Bearer ' + SB_KEY
        },
        body: JSON.stringify({ email: email, password: password, code: code })
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) {
          if (!r.ok || !d || d.ok === false) {
            throw new Error((d && (d.message || d.error)) || 'مش قادر أعمل الحساب (' + r.status + ')');
          }
          return d;
        });
      }, function () {
        throw new Error('مش قادر أوصل للسيرفر. اتأكد من النت ومن رابط Supabase في config.js.');
      });
    },

    signOut: function () {
      if (DEMO) {
        try { localStorage.removeItem('tb.demo.session'); } catch (e) { /* ignore */ }
        return Promise.resolve();
      }
      return sb.auth.signOut();
    },

    load: function (fromISO, toISO) {
      var fromMs = new Date(fromISO).getTime();
      var toMs = new Date(toISO).getTime();
      if (DEMO) {
        var d = demoStore.read();
        return Promise.resolve({
          people: d.people.slice(),
          movements: d.movements.filter(function (mv) {
            var t = new Date(mv.changed_at).getTime();
            return t >= fromMs && t < toMs;
          }),
          settings: d.settings
        });
      }
      return Promise.all([
        sb.from('people').select('*').order('sort_order', { ascending: true }).order('name', { ascending: true }),
        sb.from('movements').select('*').gte('changed_at', fromISO).lt('changed_at', toISO).order('changed_at', { ascending: true }),
        sb.from('settings').select('data').eq('id', 1).maybeSingle()
      ]).then(function (res) {
        var p = res[0], mv = res[1], st = res[2];
        if (p.error) throw new Error(p.error.message);
        if (mv.error) throw new Error(mv.error.message);
        return {
          people: p.data || [],
          movements: mv.data || [],
          settings: st && !st.error && st.data ? st.data.data : null
        };
      });
    },

    updatePerson: function (id, patch) {
      if (DEMO) {
        var d = demoStore.read();
        var p = null;
        for (var i = 0; i < d.people.length; i++) { if (d.people[i].id === id) { p = d.people[i]; break; } }
        if (!p) return Promise.reject(new Error('الشخص مش موجود'));
        var fromLoc = p.location, fromStatus = p.status;
        if (patch.location) p.location = patch.location;
        if (patch.status) p.status = patch.status;
        if (patch.team) p.team = patch.team;
        if (fromLoc !== p.location || fromStatus !== p.status) {
          d.movements.push({
            id: 'demo-mv-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
            person_id: id,
            from_location: fromLoc,
            to_location: p.location,
            from_status: fromStatus,
            to_status: p.status,
            changed_at: new Date().toISOString(),
            changed_by_email: state.session ? state.session.email : null,
            source: 'web'
          });
        }
        demoStore.write(d);
        return Promise.resolve({ notified: true });
      }

      return sb.from('people').update(patch).eq('id', id).select('*').single().then(function (res) {
        if (res.error) throw new Error(res.error.message);
        var fnName = CFG.NOTIFY_FUNCTION || 'telegram-webhook';
        return sb.functions.invoke(fnName, { body: { action: 'notify', person_id: id } })
          .then(function (r) { return { notified: !r.error }; })
          .catch(function () { return { notified: false }; });
      });
    },

    createPerson: function (row) {
      if (DEMO) {
        var d = demoStore.read();
        var p = {
          id: 'demo-p-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
          name: row.name,
          emp_no: row.emp_no || null,
          kind: row.kind,
          team: row.team,
          location: row.location,
          status: row.status,
          sort_order: 100,
          active: row.active !== false
        };
        d.people.push(p);
        d.movements.push({
          id: 'demo-mv-' + Date.now() + '-n',
          person_id: p.id,
          from_location: null, to_location: p.location,
          from_status: null, to_status: p.status,
          changed_at: new Date().toISOString(),
          changed_by_email: state.session ? state.session.email : null,
          source: 'import'
        });
        demoStore.write(d);
        return Promise.resolve(p);
      }
      return sb.from('people').insert(row).select('*').single().then(function (res) {
        if (res.error) throw new Error(arPeopleError(res.error.message));
        return res.data;
      });
    },

    savePersonFields: function (id, patch, notify) {
      if (DEMO) {
        var d = demoStore.read();
        var p = null;
        for (var i = 0; i < d.people.length; i++) { if (d.people[i].id === id) { p = d.people[i]; break; } }
        if (!p) return Promise.reject(new Error('الشخص مش موجود'));
        var fromLoc = p.location, fromStatus = p.status;
        Object.keys(patch).forEach(function (k) { p[k] = patch[k]; });
        if (fromLoc !== p.location || fromStatus !== p.status) {
          d.movements.push({
            id: 'demo-mv-' + Date.now() + '-e',
            person_id: id,
            from_location: fromLoc, to_location: p.location,
            from_status: fromStatus, to_status: p.status,
            changed_at: new Date().toISOString(),
            changed_by_email: state.session ? state.session.email : null,
            source: 'web'
          });
        }
        demoStore.write(d);
        return Promise.resolve({ notified: true });
      }
      return sb.from('people').update(patch).eq('id', id).select('*').single().then(function (res) {
        if (res.error) throw new Error(arPeopleError(res.error.message));
        if (!notify) return { notified: true };
        var fnName = CFG.NOTIFY_FUNCTION || 'telegram-webhook';
        return sb.functions.invoke(fnName, { body: { action: 'notify', person_id: id } })
          .then(function (r) { return { notified: !r.error }; })
          .catch(function () { return { notified: false }; });
      });
    },

    // تسجيل تغيير بتاريخ سابق (لما حد ينسى يسجّل يوم)
    changePersonAt: function (id, patch, iso) {
      if (DEMO) {
        var d = demoStore.read();
        var p = null;
        for (var i = 0; i < d.people.length; i++) { if (d.people[i].id === id) { p = d.people[i]; break; } }
        if (!p) return Promise.reject(new Error('الشخص مش موجود'));

        var mine = d.movements.filter(function (m) { return m.person_id === id; })
          .sort(function (a, b) { return new Date(a.changed_at) - new Date(b.changed_at); });
        var at = new Date(iso).getTime();
        var prev = null;
        mine.forEach(function (m) { if (new Date(m.changed_at).getTime() <= at) prev = m; });

        var mv = {
          id: 'demo-mv-' + Date.now() + '-b',
          person_id: id,
          from_location: prev ? prev.to_location : (mine[0] ? mine[0].from_location : null),
          to_location: patch.location || p.location,
          from_status: prev ? prev.to_status : (mine[0] ? mine[0].from_status : null),
          to_status: patch.status || p.status,
          changed_at: iso,
          changed_by_email: state.session ? state.session.email : null,
          source: 'web'
        };
        d.movements.push(mv);

        var next = mine.filter(function (m) { return new Date(m.changed_at).getTime() > at; })[0];
        if (next) { next.from_status = mv.to_status; next.from_location = mv.to_location; }

        var all = d.movements.filter(function (m) { return m.person_id === id; })
          .sort(function (a, b) { return new Date(a.changed_at) - new Date(b.changed_at); });
        var last = all[all.length - 1];

        p.status = last.to_status;
        p.location = last.to_location;
        if (patch.team && last.id === mv.id) p.team = patch.team;

        demoStore.write(d);
        return Promise.resolve({ notified: true, backdated: true });
      }

      return sb.rpc('change_person_at', {
        p_id: id,
        p_status: patch.status || null,
        p_location: patch.location || null,
        p_team: patch.team || null,
        p_at: iso
      }).then(function (res) {
        if (res.error) throw new Error(arPeopleError(res.error.message));
        return { notified: true, backdated: true };
      });
    },

    setActive: function (id, active) {
      if (DEMO) {
        var d = demoStore.read();
        for (var i = 0; i < d.people.length; i++) {
          if (d.people[i].id === id) { d.people[i].active = !!active; break; }
        }
        demoStore.write(d);
        return Promise.resolve();
      }
      return sb.from('people').update({ active: !!active }).eq('id', id).then(function (res) {
        if (res.error) throw new Error(arPeopleError(res.error.message));
      });
    },

    saveSettings: function (data) {
      if (DEMO) {
        var d = demoStore.read();
        d.settings = data;
        demoStore.write(d);
        return Promise.resolve();
      }
      return sb.from('settings').upsert({
        id: 1,
        data: data,
        updated_at: new Date().toISOString(),
        updated_by: state.session ? state.session.id : null
      }).then(function (res) {
        if (res.error) throw new Error(res.error.message);
      });
    },

    onAuthChange: function (cb) {
      if (DEMO) return;
      sb.auth.onAuthStateChange(function (event, session) {
        cb(event, session ? { email: session.user.email, id: session.user.id } : null);
      });
    },

    subscribe: function (cb) {
      if (DEMO || !sb) return;
      try {
        sb.channel('team-board')
          .on('postgres_changes', { event: '*', schema: 'public', table: 'people' }, cb)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'movements' }, cb)
          .subscribe();
      } catch (e) { console.warn('realtime', e); }
    }
  };

  /* ================= حساب الأيام والتحذيرات ================= */

  // القاعدة المجمّعة: أيام الشغل والإجازة بيتنافسوا على نفس أيام الشهر
  // remaining = (هدف الشغل - شغل) + (هدف الإجازة - إجازة)  [كل واحد بحد أدنى صفر]
  function monthVerdict(workDays, leaveDays, settings, daysLeft) {
    var rw = Math.max(0, settings.workTarget - workDays);
    var rl = Math.max(0, settings.leaveTarget - leaveDays);
    var total = rw + rl;
    var level = 'ok';
    if (total > daysLeft) level = 'red';
    else if (total > 0 && (daysLeft - total) <= settings.warnThreshold) level = 'yellow';
    return {
      remainingWork: rw,
      remainingLeave: rl,
      total: total,
      level: level,
      daysLeft: daysLeft
    };
  }

  var LEVEL_RANK = { red: 0, yellow: 1, ok: 2 };
  var ROLE_LABEL = { admin: 'أدمن', member: 'محرّر', viewer: 'مشاهدة', pending: 'لسه مش مفعّل' };

  function computeStats(mo) {
    mo = mo || state.month;
    var now = new Date();
    var y = mo.y, m = mo.m;
    var live = isCurrentMonth(mo);
    var daysInMonth = new Date(y, m + 1, 0).getDate();
    var dayOfMonth = live ? now.getDate() : daysInMonth;
    var daysLeft = live ? daysInMonth - dayOfMonth : 0;
    var monthStartMs = new Date(y, m, 1, 0, 0, 0, 0).getTime();

    var byPerson = {};
    state.movements.forEach(function (mv) {
      var t = new Date(mv.changed_at).getTime();
      if (isNaN(t) || t < monthStartMs) return;
      (byPerson[mv.person_id] = byPerson[mv.person_id] || []).push(mv);
    });

    var out = {};
    state.people.forEach(function (p) {
      var list = (byPerson[p.id] || []).slice().sort(function (a, b) {
        return new Date(a.changed_at) - new Date(b.changed_at);
      });

      var carry = state.carryIn[p.id];
      var cur = list.length ? list[0].from_status : (carry ? carry.to_status : p.status);
      var counts = {};
      var idx = 0;
      for (var d = 1; d <= dayOfMonth; d++) {
        var endMs = new Date(y, m, d, 23, 59, 59, 999).getTime();
        while (idx < list.length && new Date(list[idx].changed_at).getTime() <= endMs) {
          cur = list[idx].to_status;
          idx++;
        }
        if (cur) counts[cur] = (counts[cur] || 0) + 1;
      }

      var work = state.settings.work.reduce(function (s, k) { return s + (counts[k] || 0); }, 0);
      var leave = state.settings.leave.reduce(function (s, k) { return s + (counts[k] || 0); }, 0);

      var verdict = monthVerdict(work, leave, state.settings, daysLeft);

      out[p.id] = {
        counts: counts,
        work: work,
        leave: leave,
        verdict: verdict,
        level: verdict.level,
        daysLeft: daysLeft,
        dayOfMonth: dayOfMonth,
        daysInMonth: daysInMonth
      };
    });

    return {
      byPerson: out,
      daysLeft: daysLeft,
      dayOfMonth: dayOfMonth,
      daysInMonth: daysInMonth,
      isCurrent: live,
      month: mo
    };
  }

  /* ================= عناصر واجهة صغيرة ================= */

  function pill(st) {
    var c = statusColor(st);
    var g = STATUS_GLYPH[st] || '●';
    return '<span class="pill" style="background:' + hexToRgba(c, .14) + ';color:' + c +
      ';border-color:' + hexToRgba(c, .45) + '">' +
      '<span class="glyph" aria-hidden="true">' + g + '</span>' + esc(st) + '</span>';
  }

  // اللون لوحده مش كفاية (عمى الألوان): الشارة علامة + سطوع مختلف، من غير كلام
  function warnBadge(level, needed) {
    if (level === 'red') {
      return '<span class="warn-badge red" title="مش هيلحق يكمل الشهر" aria-label="تحذير: مش هيلحق">×</span>';
    }
    if (level === 'yellow') {
      return '<span class="warn-badge yellow" title="ناقص ' + needed + ' يوم" aria-label="تحذير: ناقص ' + needed + ' يوم">!' + needed + '</span>';
    }
    return '';
  }

  var toastTimer = null;
  function toast(msg, isErr) {
    var t = el('toast');
    if (!t) return;
    t.textContent = msg;
    t.hidden = false;
    t.className = 'toast' + (isErr ? ' err' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 3400);
  }

  /* ================= الشاشات ================= */

  // '' يعني الجدول لسه مش موجود → نسيبه يعدّل (توافق مع النسخة القديمة)
  function canEdit() {
    return state.role !== 'viewer' && state.role !== 'pending';
  }

  async function loadRole() {
    try { state.role = await api.getRole(); } catch (e) { state.role = ''; }
  }

  function viewLogin() {
    var tab = state.authTab === 'signup' ? 'signup' : 'login';

    var tabs = '<div class="seg seg-auth" role="tablist" aria-label="دخول أو حساب جديد">' +
      '<button type="button" role="tab" data-action="auth-tab" data-value="login" aria-selected="' + (tab === 'login') + '">دخول</button>' +
      '<button type="button" role="tab" data-action="auth-tab" data-value="signup" aria-selected="' + (tab === 'signup') + '">حساب جديد</button>' +
      '</div>';

    var loginForm = '<form id="loginForm" novalidate>' +
      '<div class="field">' +
        '<label for="email">الإيميل</label>' +
        '<input id="email" name="email" type="email" inputmode="email" autocomplete="username" dir="ltr" placeholder="name@company.com" value="' + (DEMO ? DEMO_EMAIL : '') + '">' +
      '</div>' +
      '<div class="field">' +
        '<label for="password">الباسورد</label>' +
        '<input id="password" name="password" type="password" autocomplete="current-password" dir="ltr" placeholder="••••••••" value="' + (DEMO ? DEMO_PASS : '') + '">' +
      '</div>' +
      '<button class="btn btn-primary btn-block" type="submit" id="loginBtn">دخول</button>' +
      '<p class="login-error" id="loginError"></p>' +
    '</form>';

    var signupForm = '<form id="signupForm" novalidate>' +
      '<div class="field">' +
        '<label for="suEmail">الإيميل</label>' +
        '<input id="suEmail" name="email" type="email" inputmode="email" autocomplete="username" dir="ltr" placeholder="name@company.com">' +
      '</div>' +
      '<div class="field">' +
        '<label for="suPassword">الباسورد</label>' +
        '<input id="suPassword" name="new-password" type="password" autocomplete="new-password" dir="ltr" placeholder="٨ حروف على الأقل">' +
      '</div>' +
      '<div class="field">' +
        '<label for="suCode">كود الدعوة</label>' +
        '<input id="suCode" name="code" type="text" dir="ltr" inputmode="text" autocomplete="one-time-code" ' +
          'autocapitalize="characters" spellcheck="false" placeholder="TM-XXXX-XXXX">' +
      '</div>' +
      '<button class="btn btn-primary btn-block" type="submit" id="signupBtn">إنشاء الحساب</button>' +
      '<p class="login-error" id="signupError"></p>' +
      '<p class="login-hint">كود الدعوة بتجيبه من مسؤول اللوحة. من غيره الحساب مش هيتعمل.</p>' +
    '</form>';

    return '' +
      '<div class="login-wrap">' +
        '<div class="login-card">' +
          '<div class="brand">' +
            '<img src="assets/icon.svg" alt="" width="44" height="44">' +
            '<div><h1>لوحة التيم</h1><p>متابعة حضور وحركة الفريق</p></div>' +
          '</div>' +
          tabs +
          (tab === 'signup' ? signupForm : loginForm) +
          (DEMO ? '<div class="demo-note"><b>وضع تجريبي</b>البيانات هنا محفوظة في المتصفح بس، ومش مربوطة بـ Supabase.<br>الدخول: <code>' + DEMO_EMAIL + '</code> / <code>' + DEMO_PASS + '</code><br>عشان تشغّله بجد، املأ <code>config.js</code> بمفاتيح مشروعك.</div>' : '') +
        '</div>' +
      '</div>';
  }

  function navBar(route) {
    function a(hash, ico, label, name) {
      return '<a href="' + hash + '"' + (route.name === name ? ' aria-current="page"' : '') + '>' +
        '<span class="ico" aria-hidden="true">' + ico + '</span>' + label + '</a>';
    }
    return '<nav class="nav">' +
      a('#/board', '▦', 'اللوحة', 'board') +
      (canEdit() ? a('#/move', '⇄', 'نقل', 'move') : '') +
      (canEdit()
        ? a('#/people',
            '<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">' +
              '<circle cx="9" cy="8" r="3.2" fill="none" stroke="currentColor" stroke-width="1.9"/>' +
              '<path d="M3.2 20c0-3.2 2.6-5.2 5.8-5.2s5.8 2 5.8 5.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>' +
              '<path d="M16.4 11.2a3 3 0 1 0-1.6-5.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>' +
              '<path d="M17.2 14.9c2.2.4 3.6 2.1 3.6 4.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>' +
            '</svg>',
            'أشخاص', 'people')
        : '') +
      a('#/settings', '⚙', 'الإعدادات', 'settings') +
      '</nav>';
  }

  var TITLES = {
    board: 'لوحة التيم',
    person: 'بيانات الشخص',
    move: 'نقل شخص',
    people: 'إدارة الأشخاص',
    personForm: 'بيانات شخص',
    settings: 'الإعدادات'
  };

  function shell(inner, route) {
    return '<div class="shell">' +
      '<header class="topbar"><div class="topbar-row">' +
        '<h1>' + (TITLES[route.name] || 'لوحة التيم') + '</h1>' +
        '<button class="icon-btn icon-only" data-action="theme" type="button" ' +
          'title="' + (currentTheme() === 'dark' ? 'الوضع الفاتح' : 'الوضع الغامق') + '" ' +
          'aria-label="' + (currentTheme() === 'dark' ? 'تحويل للوضع الفاتح' : 'تحويل للوضع الغامق') + '">' +
          themeIcon(currentTheme()) + '</button>' +
        '<button class="icon-btn" data-action="logout" type="button">خروج</button>' +
      '</div></header>' +
      '<main class="main">' +
        (DEMO ? '<div class="banner">وضع تجريبي — البيانات في المتصفح بس. املأ <b>config.js</b> بمفاتيح Supabase عشان يشتغل بجد.</div>' : '') +
        (state.error ? '<div class="banner err">' + esc(state.error) + '</div>' : '') +
        (state.role === 'pending'
          ? '<div class="banner err">حسابك لسه مش مفعّل. كلّم مسؤول اللوحة عشان يحدد صلاحيتك.</div>'
          : '') +
        inner +
      '</main>' +
      navBar(route) +
      statusSheet() +
    '</div>';
  }

  function viewBoard() {
    var s = computeStats();
    var stats = s.byPerson;
    var locCount = {}, stCount = {}, red = 0, yellow = 0;

    state.people.forEach(function (p) {
      locCount[p.location] = (locCount[p.location] || 0) + 1;
      stCount[p.status] = (stCount[p.status] || 0) + 1;
      var st = stats[p.id];
      if (st && st.level === 'red') red++;
      else if (st && st.level === 'yellow') yellow++;
    });

    function locChip(l) {
      var on = state.filters.location === l;
      return '<button type="button" class="chip sm' + (on ? ' is-active' : '') +
        '" data-action="filter-location" data-value="' + esc(l) + '">' +
        '<span class="dot" style="background:' + (LOC_COLOR[l] || '#64748b') + '"></span>' +
        esc(LOC_SHORT[l] || l) +
        ' <span class="num">' + (locCount[l] || 0) + '</span></button>';
    }

    function stChip(st) {
      var on = state.filters.status === st;
      return '<button type="button" class="chip sm' + (on ? ' is-active' : '') +
        '" data-action="filter-status" data-value="' + esc(st) + '">' +
        '<span class="glyph" style="color:' + statusColor(st) + '">' + (STATUS_GLYPH[st] || '●') + '</span>' +
        esc(st) + ' <span class="num">' + (stCount[st] || 0) + '</span></button>';
    }

    function levelChip(level, glyph, title, n) {
      var on = state.filters.level === level;
      return '<button type="button" class="chip sm warn-' + level + (on ? ' is-active' : '') +
        '" data-action="filter-level" data-value="' + level + '" title="' + title + '" aria-label="' + title + '">' +
        '<span class="glyph">' + glyph + '</span>' +
        ' <span class="num">' + n + '</span></button>';
    }

    var items = filteredPeople(stats);
    var hasFilter = !!(state.filters.q || state.filters.location || state.filters.status || state.filters.level);

    var halves = TEAMS.map(function (t) {
      var team = items.filter(function (p) { return teamOf(p) === t.key; });
      if (!team.length) return '';

      var staff = team.filter(function (p) { return p.kind !== 'كاجوال'; });
      var casual = team.filter(function (p) { return p.kind === 'كاجوال'; });

      function group(label, arr) {
        if (!arr.length) return '';
        return '<div class="group-label">' + label + '<span class="num">' + arr.length + '</span></div>' +
          '<div class="list">' + arr.map(function (p) { return personRow(p, stats[p.id]); }).join('') + '</div>';
      }

      return '<section class="half ' + t.cls + '">' +
        '<header class="half-head">' +
          '<span class="half-tag">' + esc(t.tag) + '</span>' +
          '<span class="half-name">' + esc(t.name) + '</span>' +
          '<span class="half-count">' + team.length + '</span>' +
        '</header>' +
        '<div class="half-body">' +
          group('موظفين', staff) +
          group('كاجوال', casual) +
        '</div>' +
      '</section>';
    }).join('');

    var live = isCurrentMonth(state.month);

    return '' +
      '<div class="card sum-card">' +
        '<div class="month-row">' +
          '<button type="button" class="month-nav" data-action="month-prev" aria-label="الشهر اللي فات">›</button>' +
          '<span class="month-title">' + monthName(state.month) +
            (live ? '' : '<span class="month-tag">أرشيف</span>') + '</span>' +
          '<button type="button" class="month-nav" data-action="month-next" aria-label="الشهر اللي بعده"' +
            (live ? ' disabled' : '') + '>‹</button>' +
        '</div>' +
        '<div class="sum-row"><span class="sum-label">المكان</span><div class="chips">' +
          '<button type="button" class="chip sm' + (state.filters.location ? '' : ' is-active') + '" data-action="filter-location" data-value="">كل الأماكن</button>' +
          LOCATIONS.map(locChip).join('') +
        '</div></div>' +
        '<div class="sum-row"><span class="sum-label">الحالات</span><div class="chips">' +
          '<button type="button" class="chip sm' + (state.filters.status ? '' : ' is-active') + '" data-action="filter-status" data-value="">الكل</button>' +
          STATUSES.map(stChip).join('') +
        '</div></div>' +
        '<div class="sum-row"><span class="sum-label">التحذير</span><div class="chips">' +
          levelChip('red', '×', 'مش هيلحق يكمل الشهر', red) +
          levelChip('yellow', '!', 'لسه محتاج أيام', yellow) +
        '</div></div>' +
      '</div>' +

      '<div class="toolbar">' +
        '<div class="search-row">' +
          '<input class="search-input" id="q" type="search" placeholder="ابحث بالاسم أو الرقم…" value="' + esc(state.filters.q) + '" autocomplete="off">' +
          '<button type="button" class="btn btn-sm btn-ghost" id="clearBtn" data-action="clear-filters"' + (hasFilter ? '' : ' hidden') + '>مسح</button>' +
        '</div>' +
        '<div class="sort-row">' +
          '<span class="sort-label">الترتيب</span>' +
          '<span class="seg seg-sm" role="group" aria-label="ترتيب القائمة">' +
            '<button type="button" data-action="sort" data-value="level" aria-pressed="' + (state.sort === 'level') + '">التحذيرات</button>' +
            '<button type="button" data-action="sort" data-value="name" aria-pressed="' + (state.sort === 'name') + '">الاسم</button>' +
          '</span>' +
          '<button type="button" class="btn btn-sm btn-ghost export-btn" data-action="export" ' +
            'title="تنزيل الشهر كملف Excel" aria-label="تصدير الشهر إلى Excel">' +
            '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">' +
              '<path d="M12 3v11m0 0l-4-4m4 4l4-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
              '<path d="M4 17v2.5A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5V17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
            '</svg>Excel</button>' +
        '</div>' +
      '</div>' +

      (live ? '' : '<div class="banner archive">أرشيف ' + monthName(state.month) + ' — للقراءة بس. الحالة الحالية بتتعدل من الشهر الحالي.</div>') +
      '<div class="count-line" id="countLine">' + items.length + ' من ' + state.people.filter(function (p) { return p.active !== false; }).length + ' شخص</div>' +
      '<div class="board" id="boardList">' +
        (items.length ? halves : '<div class="empty">مفيش حد مطابق للفلتر</div>') +
      '</div>';
  }

  function teamOf(p) {
    if (p.team === 'A-R' || p.team === 'ZM&GH') return p.team;
    return p.location === 'أبو رديس' ? 'A-R' : 'ZM&GH';
  }

  function filteredPeople(stats) {
    var q = norm(state.filters.q);
    var qNum = numKey(state.filters.q);

    var out = state.people.filter(function (p) {
      if (p.active === false) return false;
      if (state.filters.location && p.location !== state.filters.location) return false;
      if (state.filters.status && p.status !== state.filters.status) return false;
      if (state.filters.level) {
        var lv = stats[p.id] ? stats[p.id].level : 'ok';
        if (lv !== state.filters.level) return false;
      }
      if (q) {
        var hitName = norm(p.name).indexOf(q) >= 0;
        var hitNum = qNum && p.emp_no && numKey(p.emp_no).indexOf(qNum) >= 0;
        var hitPos = p.position && norm(p.position).indexOf(q) >= 0;
        if (!hitName && !hitNum && !hitPos) return false;
      }
      return true;
    });

    out.sort(function (a, b) {
      if (state.sort === 'level') {
        var ra = stats[a.id] ? LEVEL_RANK[stats[a.id].level] : 3;
        var rb = stats[b.id] ? LEVEL_RANK[stats[b.id].level] : 3;
        if (ra !== rb) return ra - rb;
      }
      return String(a.name).localeCompare(String(b.name), 'ar');
    });

    return out;
  }

  function personRow(p, st) {
    var level = st ? st.level : 'ok';
    var v = st ? st.verdict : null;
    var locC = LOC_COLOR[p.location] || '#64748b';

    var meta = '<span class="loc-dot" style="background:' + locC + '" aria-hidden="true"></span>' +
      esc(LOC_SHORT[p.location] || p.location) +
      (p.emp_no ? ' · #' + esc(p.emp_no) : '') +
      (p.kind ? ' · ' + esc(p.kind) : '');

    var sub = 'شغل ' + (st ? st.work : 0) + '/' + state.settings.workTarget +
      ' · إجازة ' + (st ? st.leave : 0) + '/' + state.settings.leaveTarget;

    return '<div class="person level-' + level + '">' +
      '<button type="button" class="person-main" data-action="open" data-id="' + esc(p.id) + '">' +
        '<span class="person-name">' + esc(p.name) + '</span>' +
        (p.position ? '<span class="person-pos">' + esc(p.position) + '</span>' : '') +
        '<span class="person-meta">' + meta + '</span>' +
        '<span class="person-sub">' + sub + '</span>' +
      '</button>' +
      '<span class="person-side">' +
        (canEdit() && isCurrentMonth(state.month)
          ? '<button type="button" class="status-btn" data-action="sheet-open" data-id="' + esc(p.id) + '" ' +
              'title="تغيير الحالة" aria-label="تغيير حالة ' + esc(p.name) + ' — الحالية ' + esc(p.status) + '">' +
              pill(p.status) +
              '<svg class="status-caret" viewBox="0 0 24 24" width="12" height="12" aria-hidden="true">' +
                '<path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>' +
              '</svg>' +
            '</button>'
          : pill(p.status)) +
        (level === 'ok' ? '' : warnBadge(level, v ? v.total : 0)) +
      '</span>' +
    '</div>';
  }

  // قائمة تغيير الحالة — بتطلع من تحت على الموبايل، وبتبان في النص على الشاشة الكبيرة
  function statusSheet() {
    if (!state.sheet) return '';
    var p = personById(state.sheet.personId);
    if (!p) return '';

    var opts = STATUSES.map(function (st) {
      var c = statusColor(st);
      var on = p.status === st;
      return '<button type="button" class="sheet-opt' + (on ? ' is-on' : '') + '" ' +
        'data-action="sheet-pick" data-id="' + esc(p.id) + '" data-value="' + esc(st) + '"' +
        (on ? ' aria-current="true"' : '') + '>' +
        '<span class="sheet-glyph" style="color:' + c + '" aria-hidden="true">' + (STATUS_GLYPH[st] || '●') + '</span>' +
        '<span class="sheet-lbl">' + esc(st) + '</span>' +
        (on ? '<span class="sheet-on">الحالية</span>' : '') +
      '</button>';
    }).join('');

    return '<div class="sheet-wrap">' +
      '<div class="sheet-backdrop" data-action="sheet-close"></div>' +
      '<div class="sheet" role="dialog" aria-modal="true" aria-label="تغيير حالة ' + esc(p.name) + '">' +
        '<div class="sheet-grip" aria-hidden="true"></div>' +
        '<div class="sheet-head">' +
          '<b>' + esc(p.name) + '</b>' +
          '<span class="muted">' + esc(LOC_SHORT[p.location] || p.location) +
            (p.emp_no ? ' · #' + esc(p.emp_no) : '') + '</span>' +
        '</div>' +
        '<div class="sheet-opts">' + opts + '</div>' +
        '<button type="button" class="btn btn-ghost btn-block" data-action="sheet-close">إلغاء</button>' +
      '</div>' +
    '</div>';
  }

  function viewPerson(id) {
    var p = personById(id);
    if (!p) return '<div class="card"><p class="muted">الشخص مش موجود.</p><div class="row-actions"><a class="btn btn-ghost" href="#/board">رجوع للوحة</a></div></div>';

    var s = computeStats();
    var st = s.byPerson[p.id] || {
      counts: {}, work: 0, leave: 0,
      verdict: monthVerdict(0, 0, state.settings, s.daysLeft),
      level: 'ok', daysLeft: s.daysLeft
    };
    var v = st.verdict;

    var hist = state.movements.filter(function (mv) { return mv.person_id === p.id; })
      .sort(function (a, b) { return new Date(b.changed_at) - new Date(a.changed_at); });

    var daysRows = STATUSES.map(function (k) {
      var n = st.counts[k] || 0;
      var tags = '';
      if (state.settings.work.indexOf(k) >= 0) tags += '<span class="tag">شغل</span>';
      if (state.settings.leave.indexOf(k) >= 0) tags += '<span class="tag">إجازة</span>';
      return '<tr><td><span class="dot" style="display:inline-block;width:9px;height:9px;border-radius:50%;background:' + statusColor(k) + ';margin-inline-end:6px"></span>' + esc(k) + tags + '</td><td>' + n + '</td></tr>';
    }).join('');

    var verdictText;
    if (v.level === 'red') {
      verdictText = '× محتاج ' + v.total + ' يوم (' + v.remainingWork + ' شغل + ' + v.remainingLeave + ' إجازة) ومتبقي ' + v.daysLeft + ' يوم في الشهر — مش هيلحق.';
    } else if (v.level === 'yellow') {
      verdictText = '! لسه محتاج ' + v.total + ' يوم (' + v.remainingWork + ' شغل + ' + v.remainingLeave + ' إجازة) ومتبقي ' + v.daysLeft + ' — الوقت ضيق.';
    } else if (v.total === 0) {
      verdictText = 'الهدفين اتحققوا — مفيش أيام ناقصة.';
    } else {
      verdictText = 'عادي: محتاج ' + v.total + ' يوم ومتبقي ' + v.daysLeft + ' — في وقت كفاية.';
    }

    return '' +
      '<div class="card">' +
        '<div class="card-head">' +
          '<div class="grow">' +
            '<h2>' + esc(p.name) + '</h2>' +
            '<div class="chips" style="margin-top:6px">' +
              (p.emp_no ? '<span class="chip sm">#' + esc(p.emp_no) + '</span>' : '') +
              (p.kind ? '<span class="chip sm">' + esc(p.kind) + '</span>' : '') +
              (p.position ? '<span class="chip sm">' + esc(p.position) + '</span>' : '') +
              (p.team ? '<span class="chip sm">' + esc(p.team) + '</span>' : '') +
            '</div>' +
            '<div class="muted" style="margin-top:6px">' + esc(p.location) + ' · آخر تحديث ' + (hist[0] ? fmtDateTime(hist[0].changed_at) : '—') + '</div>' +
          '</div>' +
          pill(p.status) +
        '</div>' +
        '<div class="row-actions">' +
          (canEdit() && isCurrentMonth(state.month)
            ? '<button type="button" class="btn btn-primary" data-action="move-for" data-id="' + esc(p.id) + '">نقل / تغيير الحالة</button>'
            : '') +
          '<a class="btn btn-ghost" href="#/board">رجوع</a>' +
        '</div>' +
      '</div>' +

      '<div class="card">' +
        '<h3>عدّ الأيام — ' + monthName(state.month) + '<span class="hint">من أول الشهر لـ ' + s.dayOfMonth + ' يوم</span></h3>' +
        barRow('أيام الشغل', st.work, state.settings.workTarget) +
        barRow('أيام الإجازة', st.leave, state.settings.leaveTarget) +
        '<div class="verdict ' + v.level + '">' + verdictText + '</div>' +
        '<table class="days-table" style="margin-top:12px">' +
          '<thead><tr><th>الحالة</th><th>أيام</th></tr></thead>' +
          '<tbody>' + daysRows + '</tbody>' +
        '</table>' +
      '</div>' +

      '<div class="card">' +
        '<h3>حركة الشهر<span class="hint">' + hist.length + ' حركة</span></h3>' +
        (hist.length ? '<ul class="timeline">' + hist.map(function (mv) {
          var bits = [];
          if (mv.from_status === null || mv.from_status === undefined) {
            bits.push('أول تسجيل: ' + esc(mv.to_status) + ' / ' + esc(mv.to_location));
          } else {
            if (mv.from_status !== mv.to_status) bits.push('الحالة: ' + esc(mv.from_status) + ' ← ' + esc(mv.to_status));
            if (mv.from_location !== mv.to_location) bits.push('المكان: ' + esc(mv.from_location) + ' ← ' + esc(mv.to_location));
          }
          return '<li>' +
            '<div class="when">' + fmtDateTime(mv.changed_at) + '</div>' +
            '<div class="what">' + bits.join(' · ') + '</div>' +
            '<div class="who">' + (mv.source === 'telegram' ? 'من تليجرام' : (mv.changed_by_email ? esc(mv.changed_by_email) : '—')) + '</div>' +
          '</li>';
        }).join('') + '</ul>' : '<p class="muted">مفيش حركة مسجّلة الشهر ده.</p>') +
      '</div>';
  }

  function barRow(title, days, target) {
    var pct = target > 0 ? Math.min(100, Math.round((days / target) * 100)) : 0;
    var left = Math.max(0, target - days);
    return '<div class="bar-block">' +
      '<div class="bar-head"><span class="t">' + title + '</span><span class="v">' + days + ' / ' + target +
        ' · ' + (left > 0 ? 'ناقص ' + left : 'خلص') + '</span></div>' +
      '<div class="bar"><i style="width:' + pct + '%"></i></div>' +
    '</div>';
  }

  function viewMove(preId) {
    if (!state.move.personId || (preId && preId !== state.move.personId)) {
      var p0 = preId ? personById(preId) : personById(state.move.personId);
      if (!p0) p0 = state.people[0];
      if (p0) {
        state.move.personId = p0.id;
        state.move.location = p0.location;
        state.move.status = p0.status;
        state.move.mode = 'temp';
        state.move.team = '';
        state.move.date = '';
      }
    }
    var p = personById(state.move.personId);
    if (!p) return '<div class="card"><p class="muted">مفيش أشخاص. ضيف الأسماء الأول.</p></div>';

    var team = teamOf(p);
    var perm = state.move.mode === 'perm';

    var opts = state.people.filter(function (x) { return x.active !== false; }).map(function (x) {
      return '<option value="' + esc(x.id) + '"' + (x.id === p.id ? ' selected' : '') + '>' + esc(x.name) + ' — ' + esc(x.location) + ' / ' + esc(x.status) + '</option>';
    }).join('');

    var modes = '<div class="seg seg-mode" role="group" aria-label="نوع النقل">' +
      '<button type="button" data-action="move-mode" data-value="temp" aria-pressed="' + (!perm) + '">مؤقت — المكان بس</button>' +
      '<button type="button" data-action="move-mode" data-value="perm" aria-pressed="' + perm + '">دائم — الفريق والمكان</button>' +
    '</div>' +
    '<p class="move-hint">' + (perm
      ? 'النقل الدائم بيغيّر الفريق والمكان مع بعض، فالشخص بيتنقل للعمود التاني.'
      : 'النقل المؤقت بيغيّر المكان بس، والشخص بيفضل في عمود فريقه زي ما هو.') + '</p>';

    var locPicks;
    if (perm) {
      locPicks = TEAMS.map(function (t) {
        var loc = LOC_OF_TEAM[t.key];
        var isCur = t.key === team;
        var on = state.move.team === t.key;
        return '<button type="button" class="pick' + (isCur ? ' is-current' : '') + '" ' +
          'data-action="pick-team" data-value="' + esc(t.key) + '" aria-pressed="' + on + '"' +
          (isCur ? ' disabled' : '') + '>' +
          '<span class="pick-team-tag">' + esc(t.tag) + '</span> ' + esc(t.name) +
          (isCur ? ' <span class="tag-off">الحالي</span>' : '') +
        '</button>';
      }).join('');
    } else {
      locPicks = LOCATIONS.map(function (l) {
        return '<button type="button" class="pick" data-action="pick-location" data-value="' + esc(l) + '" aria-pressed="' + (state.move.location === l) + '">' + esc(l) + '</button>';
      }).join('');
    }

    var stPicks = STATUSES.map(function (st) {
      var c = statusColor(st);
      return '<button type="button" class="pick" data-action="pick-status" data-value="' + esc(st) + '" aria-pressed="' + (state.move.status === st) + '" style="color:' + c + '">' +
        '<span class="dot" style="background:' + c + '"></span>' + esc(st) + '</button>';
    }).join('');

    var todayStr = localDateStr(new Date());
    var minStr = localDateStr(new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1));
    if (!state.move.date) state.move.date = todayStr;
    var backdate = state.move.date !== todayStr;
    var backdateMs = backdate ? new Date(state.move.date + 'T12:00:00').getTime() : 0;

    var targetTeam = perm ? (state.move.team || '') : team;
    var targetLoc = perm ? (targetTeam ? LOC_OF_TEAM[targetTeam] : p.location) : state.move.location;
    var changed = (targetLoc !== p.location) || (targetTeam !== team) || (state.move.status !== p.status);

    var fromLabel = team + ' / ' + p.location + ' / ' + p.status;
    var toLabel = targetTeam + ' / ' + targetLoc + ' / ' + state.move.status;

    var confirmLabel = !changed
      ? 'اختار تغيير الأول'
      : (perm ? 'تأكيد النقل الدائم' : 'تأكيد النقل المؤقت');

    return '' +
      '<div class="card">' +
        '<div class="field">' +
          '<label for="movePerson">الشخص</label>' +
          '<select id="movePerson">' + opts + '</select>' +
        '</div>' +
        '<div class="muted">الحالي: ' + esc(team) + ' · ' + esc(p.location) + ' · ' + esc(p.status) + '</div>' +
      '</div>' +

      '<div class="card">' +
        '<h3>نوع النقل</h3>' +
        modes +

        '<div class="field date-field">' +
          '<label for="moveDate">تاريخ التغيير</label>' +
          '<input id="moveDate" type="date" value="' + esc(state.move.date) + '" min="' + esc(minStr) + '" max="' + esc(todayStr) + '">' +
          '<p class="field-hint">' + (backdate
            ? 'التغيير هيتسجل بتاريخ ' + esc(fmtDay(new Date(backdateMs))) + ' — مش بيغيّر حالة النهاردة لو فيه تغيير بعد التاريخ ده.'
            : 'سيبه على النهاردة. لو حد نسي يسجّل يوم، حطّ التاريخ القديم هنا.') + '</p>' +
        '</div>' +

        '<h3 style="margin-top:14px">' + (perm ? 'الفريق الجديد' : 'المكان الجديد') + '</h3>' +
        '<div class="picker' + (perm ? ' picker-team' : '') + '">' + locPicks + '</div>' +

        '<h3 style="margin-top:14px">الحالة الجديدة</h3>' +
        '<div class="picker">' + stPicks + '</div>' +

        '<div class="diff">' +
          'من <b>' + esc(fromLabel) + '</b><br>' +
          'إلى <b>' + esc(toLabel) + '</b>' +
          (backdate ? '<br><span class="diff-date">هيتسجل بتاريخ ' + esc(fmtDay(new Date(backdateMs))) + '</span>' : '') +
        '</div>' +
        '<button type="button" class="btn btn-primary btn-block" data-action="confirm-move"' + (changed ? '' : ' disabled') + '>' +
          confirmLabel +
        '</button>' +
      '</div>';
  }

  function viewPeople() {
    var rows = state.people.filter(function (p) { return p.active !== false; }).slice().sort(function (a, b) {
      var ao = a.active === false, bo = b.active === false;
      if (ao !== bo) return ao ? 1 : -1;
      return String(a.name).localeCompare(String(b.name), 'ar');
    });
    var on = rows.filter(function (p) { return p.active !== false; }).length;

    var list = rows.map(function (p) {
      var locC = LOC_COLOR[p.location] || '#64748b';
      var off = p.active === false;
      return '<div class="padmin' + (off ? ' is-off' : '') + '">' +
        '<div class="padmin-row">' +
          '<span class="padmin-name">' + esc(p.name) + (off ? '<span class="tag-off">معطّل</span>' : '') + '</span>' +
          pill(p.status) +
        '</div>' +
        (p.position ? '<div class="padmin-row"><span class="person-pos">' + esc(p.position) + '</span></div>' : '') +
        '<div class="padmin-row padmin-sub">' +
          '<span class="person-meta">' +
            '<span class="loc-dot" style="background:' + locC + '"></span>' +
            esc(LOC_SHORT[p.location] || p.location) +
            (p.emp_no ? ' · #' + esc(p.emp_no) : '') +
            (p.kind ? ' · ' + esc(p.kind) : '') +
          '</span>' +
          '<span class="padmin-actions">' +
            '<button type="button" class="btn btn-sm btn-ghost" data-action="person-edit" data-id="' + esc(p.id) + '">تعديل</button>' +
            '<button type="button" class="btn btn-sm btn-ghost" data-action="person-toggle" data-id="' + esc(p.id) + '" data-value="' + (off ? 'on' : 'off') + '">' +
              (off ? 'تفعيل' : 'تعطيل') + '</button>' +
          '</span>' +
        '</div>' +
      '</div>';
    }).join('');

    return '' +
      '<div class="card">' +
        '<div class="card-head">' +
          '<div class="grow">' +
            '<h2>الأشخاص</h2>' +
            '<p class="muted">' + on + ' شغّال · ' + (rows.length - on) + ' معطّل</p>' +
          '</div>' +
          (canEdit() ? '<button type="button" class="btn btn-primary btn-sm padmin-add" data-action="person-new">+ إضافة شخص</button>' : '') +
        '</div>' +
        (canEdit() ? '' : '<p class="muted">حسابك للعرض بس.</p>') +
      '</div>' +
      '<div class="card people-admin">' + (list || '<p class="muted">مفيش أشخاص لسه.</p>') + '</div>';
  }

  function personDraft(id) {
    if (!id) {
      return { id: null, name: '', emp_no: '', position: '', kind: 'موظف', team: 'A-R', location: 'أبو رديس', status: 'يارد', active: true };
    }
    var p = personById(id);
    if (!p) return null;
    return {
      id: p.id,
      name: p.name || '',
      emp_no: p.emp_no || '',
      position: p.position || '',
      kind: p.kind || 'موظف',
      team: teamOf(p),
      location: p.location,
      status: p.status,
      active: p.active !== false
    };
  }

  function viewPersonForm(id) {
    var isNew = !id;
    if (!isNew && !personById(id)) {
      return '<div class="card"><p class="muted">الشخص مش موجود.</p><div class="row-actions"><a class="btn btn-ghost" href="#/people">رجوع</a></div></div>';
    }
    if (!state.form || String(state.form.id || '') !== String(id || '')) {
      state.form = personDraft(id);
    }
    var f = state.form;

    function seg(field, options) {
      return '<span class="seg" role="group">' + options.map(function (o) {
        return '<button type="button" data-action="form-pick" data-field="' + field + '" data-value="' + esc(o) + '" ' +
          'aria-pressed="' + (f[field] === o) + '">' + esc(o) + '</button>';
      }).join('') + '</span>';
    }

    function picks(field, options, colored) {
      return '<div class="picker">' + options.map(function (o) {
        var c = colored ? statusColor(o) : (LOC_COLOR[o] || '#64748b');
        return '<button type="button" class="pick" data-action="form-pick" data-field="' + field + '" data-value="' + esc(o) + '" ' +
          'aria-pressed="' + (f[field] === o) + '">' +
          '<span class="dot" style="background:' + c + '"></span>' + esc(o) + '</button>';
      }).join('') + '</div>';
    }

    return '' +
      '<div class="card">' +
        '<h3>' + (isNew ? 'إضافة شخص' : 'تعديل: ' + esc(f.name)) + '</h3>' +

        '<div class="field">' +
          '<label for="pfName">الاسم</label>' +
          '<input id="pfName" type="text" dir="ltr" autocomplete="off" value="' + esc(f.name) + '" placeholder="Ahmed Samy">' +
        '</div>' +

        '<div class="field">' +
          '<label for="pfEmp">الرقم الوظيفي</label>' +
          '<input id="pfEmp" type="text" dir="ltr" autocomplete="off" inputmode="text" value="' + esc(f.emp_no) + '" placeholder="193 / C-102">' +
        '</div>' +

        '<div class="field">' +
          '<label for="pfPos">الوظيفة <span class="label-opt">(اختياري)</span></label>' +
          '<input id="pfPos" type="text" dir="ltr" autocomplete="off" value="' + esc(f.position || '') + '" placeholder="Service Supervisor 2">' +
        '</div>' +

        '<div class="field">' +
          '<label>النوع</label>' + seg('kind', KINDS) +
        '</div>' +

        '<div class="field">' +
          '<label>الفريق</label>' + seg('team', ['A-R', 'ZM&GH']) +
          '<p class="field-hint">الفريق = العمود اللي بيظهر فيه. للنقل الدائم استخدم تاب «نقل».</p>' +
        '</div>' +

        '<div class="field">' +
          '<label>المكان</label>' + picks('location', LOCATIONS, false) +
        '</div>' +

        '<div class="field">' +
          '<label>الحالة الحالية</label>' + picks('status', STATUSES, true) +
        '</div>' +

        (isNew ? '' :
          '<div class="field">' +
            '<label>الظهور في اللوحة</label>' +
            '<button type="button" class="btn btn-sm btn-ghost" data-action="person-toggle" data-id="' + esc(f.id) + '" data-value="' + (f.active ? 'off' : 'on') + '">' +
              (f.active ? 'الشخص شغّال — اضغط للتعطيل' : 'الشخص معطّل — اضغط للتفعيل') + '</button>' +
          '</div>') +

        '<div class="row-actions">' +
          '<button type="button" class="btn btn-primary" data-action="person-save">' + (isNew ? 'إضافة' : 'حفظ') + '</button>' +
          '<button type="button" class="btn btn-ghost" data-action="person-cancel">إلغاء</button>' +
        '</div>' +
      '</div>';
  }

  function viewSettings() {
    var rows = STATUSES.map(function (st) {
      var isWork = state.settings.work.indexOf(st) >= 0;
      var isLeave = state.settings.leave.indexOf(st) >= 0;
      var none = !isWork && !isLeave;
      return '<div class="setting-row">' +
        '<span class="name">' + esc(st) + '</span>' +
        '<input class="color-input" type="color" data-color="' + esc(st) + '" value="' + esc(statusColor(st)) + '" aria-label="لون ' + esc(st) + '">' +
        '<span class="seg" role="group" aria-label="تصنيف ' + esc(st) + '">' +
          '<button type="button" data-action="seg" data-status="' + esc(st) + '" data-kind="work" aria-pressed="' + isWork + '">شغل</button>' +
          '<button type="button" data-action="seg" data-status="' + esc(st) + '" data-kind="leave" aria-pressed="' + isLeave + '">إجازة</button>' +
          '<button type="button" data-action="seg" data-status="' + esc(st) + '" data-kind="none" aria-pressed="' + none + '">لا شيء</button>' +
        '</span>' +
      '</div>';
    }).join('');

    return '' +
      '<div class="card">' +
        '<h3>الألوان والتصنيف<span class="hint">شغل / إجازة / لا شيء</span></h3>' +
        rows +
      '</div>' +

      '<div class="card">' +
        '<h3>الأهداف والتحذير</h3>' +
        '<div class="num-grid">' +
          '<div class="field"><label for="workTarget">هدف أيام الشغل</label><input id="workTarget" type="number" min="1" max="31" inputmode="numeric" value="' + state.settings.workTarget + '"></div>' +
          '<div class="field"><label for="leaveTarget">هدف أيام الإجازة</label><input id="leaveTarget" type="number" min="1" max="31" inputmode="numeric" value="' + state.settings.leaveTarget + '"></div>' +
          '<div class="field"><label for="warnThreshold">هامش التحذير (أيام)</label><input id="warnThreshold" type="number" min="0" max="30" inputmode="numeric" value="' + state.settings.warnThreshold + '"></div>' +
        '</div>' +
        '<p class="muted">الناقص = (هدف الشغل − أيام الشغل) + (هدف الإجازة − أيام الإجازة). أحمر = الناقص أكتر من الأيام اللي فاضلة في الشهر. أصفر = لسه ناقص أيام والوقت ضيق. عادي = في وقت كفاية.</p>' +
        (canEdit()
          ? '<div class="row-actions">' +
              '<button type="button" class="btn btn-primary" data-action="save-settings">حفظ</button>' +
              '<button type="button" class="btn btn-ghost" data-action="reset-settings">استعادة الافتراضي</button>' +
            '</div>'
          : '<p class="muted">حسابك للعرض بس — مش مسموح تعدّل الأهداف.</p>') +
      '</div>' +

      (DEMO ? '<div class="card"><h3>الوضع التجريبي</h3><p class="muted">البيانات دي تجريبية في المتصفح. تقدر ترجّعها زي ما كانت.</p><div class="row-actions"><button type="button" class="btn btn-ghost" data-action="demo-reset">إعادة توليد البيانات التجريبية</button></div></div>' : '') +

      '<div class="card">' +
        '<h3>معلومات</h3>' +
        '<p class="muted">الحساب: ' + esc(state.session ? state.session.email : '—') +
        (ROLE_LABEL[state.role] ? ' · ' + ROLE_LABEL[state.role] : '') + '<br>' +
        'الوضع: ' + (DEMO ? 'تجريبي (بدون Supabase)' : 'متصل بـ Supabase') + '<br>' +
        'عدد الأشخاص: ' + state.people.length + '</p>' +
      '</div>';
  }

  /* ================= التوجيه والرسم ================= */

  function personById(id) {
    for (var i = 0; i < state.people.length; i++) if (state.people[i].id === id) return state.people[i];
    return null;
  }

  function parseHash() {
    var h = String(location.hash || '').replace(/^#\/?/, '');
    var parts = h.split('/').filter(Boolean);
    var name = parts[0] || 'board';
    if (['board', 'person', 'move', 'people', 'person-form', 'settings', 'login'].indexOf(name) < 0) name = 'board';
    if (name === 'person-form') name = 'personForm';
    return { name: name, id: parts[1] ? decodeURIComponent(parts[1]) : null };
  }

  function render() {
    var app = el('app');
    if (!app) return;

    if (state.booting) {
      app.innerHTML = '<div class="loading"><span class="spinner"></span> بنحمّل…</div>';
      return;
    }

    if (!state.session) {
      app.innerHTML = viewLogin();
      return;
    }

    var route = parseHash();
    if (route.name === 'login') { location.replace('#/board'); return; }
    state.route = route;

    var inner;
    if (route.name === 'person') inner = viewPerson(route.id);
    else if (route.name === 'move') inner = viewMove(route.id);
    else if (route.name === 'people') inner = viewPeople();
    else if (route.name === 'personForm') inner = viewPersonForm(route.id);
    else if (route.name === 'settings') inner = viewSettings();
    else inner = viewBoard();

    app.innerHTML = shell(inner, route);
  }

  function refreshList() {
    var listEl = el('boardList');
    if (!listEl) return;
    var stats = computeStats().byPerson;
    var items = filteredPeople(stats);

    listEl.innerHTML = items.length
      ? TEAMS.map(function (t) {
          var team = items.filter(function (p) { return teamOf(p) === t.key; });
          if (!team.length) return '';
          var staff = team.filter(function (p) { return p.kind !== 'كاجوال'; });
          var casual = team.filter(function (p) { return p.kind === 'كاجوال'; });
          function group(label, arr) {
            if (!arr.length) return '';
            return '<div class="group-label">' + label + '<span class="num">' + arr.length + '</span></div>' +
              '<div class="list">' + arr.map(function (p) { return personRow(p, stats[p.id]); }).join('') + '</div>';
          }
          return '<section class="half ' + t.cls + '">' +
            '<header class="half-head">' +
              '<span class="half-tag">' + esc(t.tag) + '</span>' +
              '<span class="half-name">' + esc(t.name) + '</span>' +
              '<span class="half-count">' + team.length + '</span>' +
            '</header>' +
            '<div class="half-body">' + group('موظفين', staff) + group('كاجوال', casual) + '</div>' +
          '</section>';
        }).join('')
      : '<div class="empty">مفيش حد مطابق للفلتر</div>';

    var cl = el('countLine');
    if (cl) {
      var on = state.people.filter(function (p) { return p.active !== false; }).length;
      cl.textContent = items.length + ' من ' + on + ' شخص';
    }
  }

  /* ================= الأحداث ================= */

  async function doLogin() {
    var email = (el('email') || {}).value || '';
    var pass = (el('password') || {}).value || '';
    var errEl = el('loginError');
    var btn = el('loginBtn');
    if (errEl) errEl.textContent = '';
    if (!email || !pass) {
      if (errEl) errEl.textContent = 'اكتب الإيميل والباسورد.';
      return;
    }
    if (btn) { btn.disabled = true; btn.textContent = 'بيدخل…'; }
    try {
      var s = await api.signIn(email.trim(), pass);
      state.session = s;
      await loadRole();
      await reload();
      startRealtime();
      location.hash = '#/board';
      render();
    } catch (e) {
      if (errEl) errEl.textContent = e.message || String(e);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'دخول'; }
    }
  }

  async function doSignup() {
    var email = ((el('suEmail') || {}).value || '').trim();
    var pass = (el('suPassword') || {}).value || '';
    var code = ((el('suCode') || {}).value || '').trim().toUpperCase();
    var errEl = el('signupError');
    var btn = el('signupBtn');

    function fail(msg) { if (errEl) errEl.textContent = msg; }
    if (errEl) errEl.textContent = '';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { fail('اكتب إيميل صح.'); return; }
    if (pass.length < 8) { fail('الباسورد لازم 8 حروف أو أرقام على الأقل.'); return; }
    if (!code) { fail('اكتب كود الدعوة.'); return; }

    if (btn) { btn.disabled = true; btn.textContent = 'بيعمل الحساب…'; }
    try {
      await api.signUp(email, pass, code);
      var sess = await api.signIn(email, pass);
      state.session = sess;
      await loadRole();
      await reload();
      startRealtime();
      location.hash = '#/board';
      render();
      toast('الحساب اتعمل — أهلاً بيك');
    } catch (e) {
      fail(e.message || String(e));
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'إنشاء الحساب'; }
    }
  }

  // تغيير الحالة بضغطة من كارت الشخص
  async function doQuickStatus(id, st) {
    var p = personById(id);
    if (!p) return;
    if (p.status === st) { state.sheet = null; render(); return; }

    var before = p.status;
    state.sheet = null;
    p.status = st;          // تحديث فوري في الشاشة
    render();

    try {
      var res = await api.updatePerson(id, { status: st });
      await reload();
      render();
      if (res && res.notified === false) toast('اتحفظ، بس إشعار تليجرام فشل', true);
      else toast(p.name + ' → ' + st);
    } catch (e) {
      p.status = before;
      try { await reload(); } catch (e2) { /* ignore */ }
      render();
      toast(e.message || 'مش قادر أحفظ', true);
    }
  }

  // تصدير الشهر لملف Excel
  function doExport() {
    if (!window.MiniXLSX) { toast('ملف التصدير مش متحمّل', true); return; }
    var stats = computeStats().byPerson;

    var rows = state.people.slice().sort(function (a, b) {
      var la = LOCATIONS.indexOf(a.location), lb = LOCATIONS.indexOf(b.location);
      if (la !== lb) return la - lb;
      var ka = a.kind === 'كاجوال' ? 1 : 0, kb = b.kind === 'كاجوال' ? 1 : 0;
      if (ka !== kb) return ka - kb;
      return String(a.name).localeCompare(String(b.name), 'ar');
    }).map(function (p) {
      var st = stats[p.id] || { work: 0, leave: 0 };
      return [
        p.name,
        p.emp_no || '',
        p.position || '',
        p.kind || '',
        p.location,
        p.status,
        st.work || 0,
        st.leave || 0
      ];
    });

    var head = ['الاسم', 'الكود', 'الوظيفة', 'النوع', 'المكان', 'الحالة', 'أيام الشغل', 'أيام الإجازة'];
    var now = new Date();
    // اسم لاتيني بسيط — أسماء الملفات العربي بتتلغبط في التنزيل على بعض المتصفحات
    var fname = 'team-board-' + state.month.y + '-' + pad2(state.month.m + 1) + '.xlsx';

    try {
      window.MiniXLSX.download(fname, 'لوحة التيم', head, rows, [26, 12, 24, 10, 24, 10, 12, 13]);
      toast('نزّل الملف — ' + rows.length + ' شخص');
    } catch (e) {
      console.error('export', e);
      toast('مش قادر أعمل الملف', true);
    }
  }

  async function doLogout() {
    await api.signOut();
    var t = el('toast');
    if (t) t.hidden = true;
    state.session = null;
    state.people = [];
    state.movements = [];
    state.move = { personId: null, location: '', status: '', mode: 'temp', team: '', date: '' };
    location.hash = '#/login';
    render();
  }

  async function doConfirmMove() {
    var p = personById(state.move.personId);
    if (!p) return;

    var team = teamOf(p);
    var perm = state.move.mode === 'perm';
    var targetTeam = perm ? (state.move.team || team) : team;
    var targetLoc = perm ? LOC_OF_TEAM[targetTeam] : state.move.location;

    var patch = {};
    if (targetLoc && targetLoc !== p.location) patch.location = targetLoc;
    if (targetTeam !== team) patch.team = targetTeam;
    if (state.move.status !== p.status) patch.status = state.move.status;
    if (!Object.keys(patch).length) { toast('مفيش تغيير'); return; }

    var todayStr = localDateStr(new Date());
    var backdate = state.move.date && state.move.date !== todayStr;

    var btn = document.querySelector('[data-action="confirm-move"]');
    if (btn) { btn.disabled = true; btn.textContent = 'بيحفظ…'; }
    try {
      var res;
      if (backdate) {
        var dp = state.move.date.split('-').map(Number);
        var when = new Date(dp[0], dp[1] - 1, dp[2], 12, 0, 0, 0);
        res = await api.changePersonAt(p.id, patch, when.toISOString());
      } else {
        res = await api.updatePerson(p.id, patch);
      }
      await reload();
      if (backdate) toast('اتسجل بتاريخ ' + fmtDay(new Date(state.move.date + 'T12:00:00')));
      else toast(res && res.notified === false ? 'اتحفظ، بس إشعار تليجرام فشل' : 'اتحفظ', !!(res && res.notified === false));
      state.move = { personId: null, location: '', status: '', mode: 'temp', team: '', date: '' };
      location.hash = '#/board';
      render();
    } catch (e) {
      toast(e.message || 'حصل خطأ في الحفظ', true);
      if (btn) { btn.disabled = false; btn.textContent = 'تأكيد النقل'; }
    }
  }

  async function doSavePerson() {
    var f = state.form;
    if (!f) return;

    var name = String(f.name || '').trim();
    var emp = String(f.emp_no || '').trim();
    if (!name) { toast('اكتب اسم الشخص الأول', true); return; }

    var pos = String(f.position || '').trim();
    var row = {
      name: name,
      emp_no: emp || null,
      position: pos || null,
      kind: f.kind,
      team: f.team,
      location: f.location,
      status: f.status
    };

    var btn = document.querySelector('[data-action="person-save"]');
    if (btn) { btn.disabled = true; btn.textContent = 'بيحفظ…'; }

    try {
      if (f.id) {
        var before = personById(f.id);
        var notify = !before || before.status !== f.status || before.location !== f.location;
        var res = await api.savePersonFields(f.id, row, notify);
        if (res && res.notified === false) toast('اتحفظ، بس إشعار تليجرام فشل', true);
        else toast('اتحفظ');
      } else {
        await api.createPerson(Object.assign({ sort_order: 100, active: f.active !== false }, row));
        toast('اتضاف ' + name);
      }
      await reload();
      state.form = null;
      location.hash = '#/people';
      render();
    } catch (e) {
      toast(e.message || 'مش قادر أحفظ', true);
      if (btn) { btn.disabled = false; btn.textContent = f.id ? 'حفظ' : 'إضافة'; }
    }
  }

  async function doToggleActive(id, makeActive) {
    var p = personById(id);
    if (!p) return;
    try {
      await api.setActive(id, makeActive);
      await reload();
      if (state.form && state.form.id === id) state.form.active = makeActive;
      render();
      toast(makeActive ? 'الشخص رجع للوحة' : 'اتعطّل — مش هيظهر في اللوحة');
    } catch (e) {
      toast(e.message || 'مش قادر أغيّر الحالة', true);
    }
  }

  async function doSaveSettings() {
    var wt = Number((el('workTarget') || {}).value);
    var lt = Number((el('leaveTarget') || {}).value);
    var th = Number((el('warnThreshold') || {}).value);
    if (!(wt > 0) || !(lt > 0) || isNaN(th) || th < 0) {
      toast('الأرقام مش صح', true);
      return;
    }
    var next = clone(state.settings);
    next.workTarget = Math.round(wt);
    next.leaveTarget = Math.round(lt);
    next.warnThreshold = Math.round(th);
    try {
      await api.saveSettings(next);
      state.settings = mergeSettings(next);
      toast('اتحفظت الإعدادات');
      render();
    } catch (e) {
      toast(e.message || 'مش قادر أحفظ', true);
    }
  }

  document.addEventListener('submit', function (e) {
    if (!e.target) return;
    if (e.target.id === 'loginForm') {
      e.preventDefault();
      doLogin();
    } else if (e.target.id === 'signupForm') {
      e.preventDefault();
      doSignup();
    }
  });

  // Escape يقفل قائمة الحالة
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && state.sheet) {
      state.sheet = null;
      render();
    }
  });

  document.addEventListener('input', function (e) {
    var t = e.target;
    if (!t) return;
    if (t.id === 'q') {
      state.filters.q = t.value;
      refreshList();
      var cb = el('clearBtn');
      if (cb) {
        cb.hidden = !(state.filters.q || state.filters.location || state.filters.status || state.filters.level);
      }
    } else if (t.dataset && t.dataset.color) {
      state.settings.colors[t.dataset.color] = t.value;
    } else if (t.id === 'pfName' && state.form) {
      state.form.name = t.value;
    } else if (t.id === 'pfEmp' && state.form) {
      state.form.emp_no = t.value;
    } else if (t.id === 'pfPos' && state.form) {
      state.form.position = t.value;
    }
  });

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (!t) return;
    if (t.id === 'moveDate') {
      state.move.date = t.value || localDateStr(new Date());
      render();
      return;
    }
    if (t.id === 'movePerson') {
      var p = personById(t.value);
      if (p) {
        state.move.personId = p.id;
        state.move.location = p.location;
        state.move.status = p.status;
        render();
      }
    }
  });

  document.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!btn) return;
    var a = btn.getAttribute('data-action');
    var v = btn.getAttribute('data-value');
    var id = btn.getAttribute('data-id');

    if (a === 'logout') { doLogout(); return; }
    if (a === 'theme') { toggleTheme(); return; }
    if (a === 'auth-tab') {
      state.authTab = v === 'signup' ? 'signup' : 'login';
      render();
      var first = el(state.authTab === 'signup' ? 'suEmail' : 'email');
      if (first) { try { first.focus(); } catch (err) { /* ignore */ } }
      return;
    }
    if (a === 'export') { doExport(); return; }
    if (a === 'month-prev') { shiftMonth(-1); return; }
    if (a === 'month-next') { if (!isCurrentMonth(state.month)) shiftMonth(1); return; }
    if (a === 'person-new') { state.form = null; location.hash = '#/person-form'; render(); return; }
    if (a === 'person-edit') { state.form = null; location.hash = '#/person-form/' + encodeURIComponent(id); render(); return; }
    if (a === 'person-toggle') { doToggleActive(id, v === 'on'); return; }
    if (a === 'person-save') { doSavePerson(); return; }
    if (a === 'person-cancel') { state.form = null; location.hash = '#/people'; render(); return; }
    if (a === 'form-pick') {
      var field = btn.getAttribute('data-field');
      if (state.form && field) { state.form[field] = v; render(); }
      return;
    }
    if (a === 'sheet-open') { state.sheet = { personId: id }; render(); return; }
    if (a === 'sheet-close') { state.sheet = null; render(); return; }
    if (a === 'sheet-pick') { doQuickStatus(id, v); return; }

    if (a === 'open') { location.hash = '#/person/' + encodeURIComponent(id); return; }
    if (a === 'move-for') {
      var p = personById(id);
      if (p) {
        state.move.personId = p.id;
        state.move.location = p.location;
        state.move.status = p.status;
      }
      location.hash = '#/move/' + encodeURIComponent(id);
      return;
    }

    if (a === 'filter-location') { state.filters.location = v || ''; render(); return; }
    if (a === 'filter-status') { state.filters.status = v || ''; render(); return; }
    if (a === 'filter-level') { state.filters.level = state.filters.level === v ? '' : v; render(); return; }
    if (a === 'sort') { state.sort = v === 'name' ? 'name' : 'level'; render(); return; }
    if (a === 'clear-filters') { state.filters = { q: '', location: '', status: '', level: '' }; render(); return; }

    if (a === 'pick-location') { state.move.location = v; render(); return; }
    if (a === 'pick-status') { state.move.status = v; render(); return; }
    if (a === 'move-mode') {
      var pMode = personById(state.move.personId);
      state.move.mode = v === 'perm' ? 'perm' : 'temp';
      if (state.move.mode === 'perm' && pMode) {
        var curTeam = teamOf(pMode);
        state.move.team = curTeam === 'A-R' ? 'ZM&GH' : 'A-R';
        state.move.location = LOC_OF_TEAM[state.move.team];
      } else if (pMode) {
        state.move.location = pMode.location;
      }
      render();
      return;
    }
    if (a === 'pick-team') {
      state.move.team = v;
      state.move.location = LOC_OF_TEAM[v] || state.move.location;
      render();
      return;
    }
    if (a === 'confirm-move') { doConfirmMove(); return; }

    if (a === 'seg') {
      var st = btn.getAttribute('data-status');
      var kind = btn.getAttribute('data-kind');
      var w = state.settings.work.filter(function (x) { return x !== st; });
      var l = state.settings.leave.filter(function (x) { return x !== st; });
      if (kind === 'work') w.push(st);
      if (kind === 'leave') l.push(st);
      state.settings.work = w;
      state.settings.leave = l;
      render();
      return;
    }

    if (a === 'save-settings') { doSaveSettings(); return; }
    if (a === 'reset-settings') {
      state.settings = clone(DEFAULT_SETTINGS);
      api.saveSettings(state.settings).then(function () {
        toast('رجعنا الافتراضي');
        render();
      }).catch(function (err) { toast(err.message || 'مش قادر أحفظ', true); });
      return;
    }
    if (a === 'demo-reset') {
      demoStore.reset();
      reload().then(function () { toast('اتولّدت من جديد'); render(); });
      return;
    }
  });

  window.addEventListener('hashchange', function () {
    if (!state.session) return;
    render();
    window.scrollTo(0, 0);
  });

  /* ================= التحميل والتحديث اللحظي ================= */

  async function reload() {
    try {
      var mo = state.month;
      var data = await api.load(monthLoadFromISO(mo), monthEndISO(mo));
      var startMs = new Date(monthStartISO(mo)).getTime();
      var inMonth = [];
      var carry = {};

      (data.movements || []).forEach(function (mv) {
        var t = new Date(mv.changed_at).getTime();
        if (isNaN(t)) return;
        if (t >= startMs) inMonth.push(mv);
        else carry[mv.person_id] = mv; // مرتب بالوقت → آخر واحد هو الأحدث
      });

      state.people = data.people || [];
      state.settings = mergeSettings(data.settings);
      state.movements = inMonth;
      state.carryIn = carry;
      state.error = '';
    } catch (e) {
      state.error = e.message || String(e);
    }
  }

  var rtTimer = null;
  function startRealtime() {
    api.subscribe(function () {
      clearTimeout(rtTimer);
      rtTimer = setTimeout(async function () {
        var y = window.scrollY;
        await reload();
        render();
        window.scrollTo(0, y);
      }, 400);
    });
  }

  async function boot() {
    state.booting = true;
    render();
    try {
      state.session = await api.getSession();
      if (state.session) { await loadRole(); await reload(); }
    } catch (e) {
      state.error = e.message || String(e);
    }
    state.booting = false;
    if (state.session) {
      startRealtime();
      if (!location.hash || location.hash === '#/login') location.hash = '#/board';
      api.onAuthChange(function (event, s) {
        if (event === 'SIGNED_OUT' || !s) {
          state.session = null;
          location.hash = '#/login';
          render();
        }
      });
    } else if (location.hash && location.hash !== '#/login') {
      location.hash = '#/login';
    }
    render();
  }

  applyTheme(currentTheme());
  boot();
})();
