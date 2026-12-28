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

  var LOCATIONS = ['أبو رديس', 'القاهرة', 'رأس غارب'];
  var STATUSES = ['يارد', 'بريمة', 'إجازة', 'شركة', 'كاجوال'];

  var AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
    'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

  var DEFAULT_SETTINGS = {
    colors: {
      'يارد': '#1d4ed8',
      'بريمة': '#0f766e',
      'إجازة': '#7c3aed',
      'شركة': '#475569',
      'كاجوال': '#be123c'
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
    move: { personId: null, location: '', status: '' },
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
      var offStatus = pick(['شركة', 'كاجوال']);

      // تقسيم الشهر لأجزاء: (شركة/كاجوال) ← شغل ← إجازة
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
        id: id, name: name, location: curLoc, status: statusNow,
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

  function monthStartISO() {
    var n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1, 0, 0, 0, 0).toISOString();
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

    signOut: function () {
      if (DEMO) {
        try { localStorage.removeItem('tb.demo.session'); } catch (e) { /* ignore */ }
        return Promise.resolve();
      }
      return sb.auth.signOut();
    },

    load: function () {
      if (DEMO) {
        var d = demoStore.read();
        return Promise.resolve({
          people: d.people.slice(),
          movements: d.movements.filter(function (mv) {
            return new Date(mv.changed_at).getTime() >= new Date(monthStartISO()).getTime();
          }),
          settings: d.settings
        });
      }
      return Promise.all([
        sb.from('people').select('*').eq('active', true).order('sort_order', { ascending: true }).order('name', { ascending: true }),
        sb.from('movements').select('*').gte('changed_at', monthStartISO()).order('changed_at', { ascending: true }),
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

  function computeStats() {
    var now = new Date();
    var y = now.getFullYear(), m = now.getMonth();
    var daysInMonth = new Date(y, m + 1, 0).getDate();
    var dayOfMonth = now.getDate();
    var daysLeft = daysInMonth - dayOfMonth;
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

      var cur = list.length ? list[0].from_status : p.status;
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

    return { byPerson: out, daysLeft: daysLeft, dayOfMonth: dayOfMonth, daysInMonth: daysInMonth };
  }

  /* ================= عناصر واجهة صغيرة ================= */

  function pill(st) {
    var c = statusColor(st);
    return '<span class="pill" style="background:' + hexToRgba(c, .12) + ';color:' + c +
      ';border-color:' + hexToRgba(c, .3) + '">' + esc(st) + '</span>';
  }

  function warnBadge(level, needed) {
    if (level === 'red') return '<span class="warn-badge red">مش مكمل</span>';
    if (level === 'yellow') return '<span class="warn-badge yellow">ناقص ' + needed + '</span>';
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

  function viewLogin() {
    return '' +
      '<div class="login-wrap">' +
        '<div class="login-card">' +
          '<div class="brand">' +
            '<img src="assets/icon.svg" alt="" width="44" height="44">' +
            '<div><h1>لوحة التيم</h1><p>متابعة حضور وحركة الفريق</p></div>' +
          '</div>' +
          '<form id="loginForm" novalidate>' +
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
          '</form>' +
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
      a('#/move', '⇄', 'نقل', 'move') +
      a('#/settings', '⚙', 'الإعدادات', 'settings') +
      '</nav>';
  }

  var TITLES = { board: 'لوحة التيم', person: 'بيانات الشخص', move: 'نقل شخص', settings: 'الإعدادات' };

  function shell(inner, route) {
    return '<div class="shell">' +
      '<header class="topbar"><div class="topbar-row">' +
        '<h1>' + (TITLES[route.name] || 'لوحة التيم') + '</h1>' +
        '<span class="sub">' + monthLabel() + '</span>' +
        '<button class="icon-btn" data-action="logout" type="button">خروج</button>' +
      '</div></header>' +
      '<main class="main">' +
        (DEMO ? '<div class="banner">وضع تجريبي — البيانات في المتصفح بس. املأ <b>config.js</b> بمفاتيح Supabase عشان يشتغل بجد.</div>' : '') +
        (state.error ? '<div class="banner err">' + esc(state.error) + '</div>' : '') +
        inner +
      '</main>' +
      navBar(route) +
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
        '" data-action="filter-location" data-value="' + esc(l) + '">' + esc(l) +
        ' <span class="num">' + (locCount[l] || 0) + '</span></button>';
    }

    function stChip(st) {
      var on = state.filters.status === st;
      return '<button type="button" class="chip sm' + (on ? ' is-active' : '') +
        '" data-action="filter-status" data-value="' + esc(st) + '">' +
        '<span class="dot" style="background:' + statusColor(st) + '"></span>' + esc(st) +
        ' <span class="num">' + (stCount[st] || 0) + '</span></button>';
    }

    function levelChip(level, label, color, n) {
      var on = state.filters.level === level;
      return '<button type="button" class="chip sm warn-' + level + (on ? ' is-active' : '') +
        '" data-action="filter-level" data-value="' + level + '">' +
        '<span class="dot" style="background:' + color + '"></span>' + label +
        ' <span class="num">' + n + '</span></button>';
    }

    var items = filteredPeople(stats);
    var hasFilter = !!(state.filters.q || state.filters.location || state.filters.status || state.filters.level);

    return '' +
      '<div class="card sum-card">' +
        '<div class="sum-row"><span class="sum-label">المواقع</span><div class="chips">' +
          '<button type="button" class="chip sm' + (state.filters.location ? '' : ' is-active') + '" data-action="filter-location" data-value="">الكل</button>' +
          LOCATIONS.map(locChip).join('') +
        '</div></div>' +
        '<div class="sum-row"><span class="sum-label">الحالات</span><div class="chips">' +
          '<button type="button" class="chip sm' + (state.filters.status ? '' : ' is-active') + '" data-action="filter-status" data-value="">الكل</button>' +
          STATUSES.map(stChip).join('') +
        '</div></div>' +
        '<div class="sum-row"><span class="sum-label">التحذير</span><div class="chips">' +
          levelChip('red', 'مش مكمل', '#dc2626', red) +
          levelChip('yellow', 'لسه محتاج', '#d97706', yellow) +
        '</div></div>' +
      '</div>' +

      '<div class="toolbar">' +
        '<div class="search-row">' +
          '<input class="search-input" id="q" type="search" placeholder="ابحث بالاسم…" value="' + esc(state.filters.q) + '" autocomplete="off">' +
          (hasFilter ? '<button type="button" class="btn btn-sm btn-ghost" data-action="clear-filters">مسح</button>' : '') +
        '</div>' +
        '<div class="sort-row">' +
          '<span class="sort-label">الترتيب</span>' +
          '<span class="seg seg-sm" role="group" aria-label="ترتيب القائمة">' +
            '<button type="button" data-action="sort" data-value="level" aria-pressed="' + (state.sort === 'level') + '">التحذيرات</button>' +
            '<button type="button" data-action="sort" data-value="name" aria-pressed="' + (state.sort === 'name') + '">الاسم</button>' +
          '</span>' +
        '</div>' +
      '</div>' +

      '<div class="count-line" id="countLine">' + items.length + ' من ' + state.people.length + ' شخص</div>' +
      '<div class="list" id="boardList">' +
        (items.length ? items.map(function (p) { return personRow(p, stats[p.id]); }).join('') : '<div class="empty">مفيش حد مطابق للفلتر</div>') +
      '</div>';
  }

  function filteredPeople(stats) {
    var q = norm(state.filters.q);
    var out = state.people.filter(function (p) {
      if (state.filters.location && p.location !== state.filters.location) return false;
      if (state.filters.status && p.status !== state.filters.status) return false;
      if (state.filters.level) {
        var lv = stats[p.id] ? stats[p.id].level : 'ok';
        if (lv !== state.filters.level) return false;
      }
      if (q && norm(p.name).indexOf(q) < 0) return false;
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
    var sub = esc(p.location) + ' · شغل ' + (st ? st.work : 0) + '/' + state.settings.workTarget +
      ' · إجازة ' + (st ? st.leave : 0) + '/' + state.settings.leaveTarget;
    return '<button type="button" class="person level-' + level + '" data-action="open" data-id="' + esc(p.id) + '">' +
      '<span class="person-main">' +
        '<span class="person-name">' + esc(p.name) + '</span>' +
        '<span class="person-sub">' + sub + '</span>' +
      '</span>' +
      '<span class="person-side">' +
        pill(p.status) +
        (level === 'ok' ? '' : warnBadge(level, v ? v.total : 0)) +
      '</span>' +
    '</button>';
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
      verdictText = 'مش مكمل: محتاج ' + v.total + ' يوم (' + v.remainingWork + ' شغل + ' + v.remainingLeave + ' إجازة) ومتبقي ' + v.daysLeft + ' يوم في الشهر.';
    } else if (v.level === 'yellow') {
      verdictText = 'لسه محتاج ' + v.total + ' يوم (' + v.remainingWork + ' شغل + ' + v.remainingLeave + ' إجازة) ومتبقي ' + v.daysLeft + ' — الوقت ضيق.';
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
            '<div class="muted">' + esc(p.location) + ' · آخر تحديث ' + (hist[0] ? fmtDateTime(hist[0].changed_at) : '—') + '</div>' +
          '</div>' +
          pill(p.status) +
        '</div>' +
        '<div class="row-actions">' +
          '<button type="button" class="btn btn-primary" data-action="move-for" data-id="' + esc(p.id) + '">نقل / تغيير الحالة</button>' +
          '<a class="btn btn-ghost" href="#/board">رجوع</a>' +
        '</div>' +
      '</div>' +

      '<div class="card">' +
        '<h3>عدّ الأيام — ' + monthLabel() + '<span class="hint">من أول الشهر لليوم (' + s.dayOfMonth + ' يوم)</span></h3>' +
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
      }
    }
    var p = personById(state.move.personId);
    if (!p) return '<div class="card"><p class="muted">مفيش أشخاص. ضيف الأسماء الأول.</p></div>';

    var opts = state.people.map(function (x) {
      return '<option value="' + esc(x.id) + '"' + (x.id === p.id ? ' selected' : '') + '>' + esc(x.name) + ' — ' + esc(x.location) + ' / ' + esc(x.status) + '</option>';
    }).join('');

    var locPicks = LOCATIONS.map(function (l) {
      return '<button type="button" class="pick" data-action="pick-location" data-value="' + esc(l) + '" aria-pressed="' + (state.move.location === l) + '">' + esc(l) + '</button>';
    }).join('');

    var stPicks = STATUSES.map(function (st) {
      var c = statusColor(st);
      return '<button type="button" class="pick" data-action="pick-status" data-value="' + esc(st) + '" aria-pressed="' + (state.move.status === st) + '" style="color:' + c + '">' +
        '<span class="dot" style="background:' + c + '"></span>' + esc(st) + '</button>';
    }).join('');

    var changed = (state.move.location !== p.location) || (state.move.status !== p.status);

    return '' +
      '<div class="card">' +
        '<div class="field">' +
          '<label for="movePerson">الشخص</label>' +
          '<select id="movePerson">' + opts + '</select>' +
        '</div>' +
        '<div class="muted">الحالي: ' + esc(p.location) + ' · ' + esc(p.status) + '</div>' +
      '</div>' +

      '<div class="card">' +
        '<h3>المكان الجديد</h3>' +
        '<div class="picker">' + locPicks + '</div>' +
        '<h3 style="margin-top:14px">الحالة الجديدة</h3>' +
        '<div class="picker">' + stPicks + '</div>' +
        '<div class="diff">' +
          'من <b>' + esc(p.location) + ' / ' + esc(p.status) + '</b><br>' +
          'إلى <b>' + esc(state.move.location) + ' / ' + esc(state.move.status) + '</b>' +
        '</div>' +
        '<button type="button" class="btn btn-primary btn-block" data-action="confirm-move"' + (changed ? '' : ' disabled') + '>' +
          (changed ? 'تأكيد النقل' : 'اختار تغيير الأول') +
        '</button>' +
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
        '<div class="row-actions">' +
          '<button type="button" class="btn btn-primary" data-action="save-settings">حفظ</button>' +
          '<button type="button" class="btn btn-ghost" data-action="reset-settings">استعادة الافتراضي</button>' +
        '</div>' +
      '</div>' +

      (DEMO ? '<div class="card"><h3>الوضع التجريبي</h3><p class="muted">البيانات دي تجريبية في المتصفح. تقدر ترجّعها زي ما كانت.</p><div class="row-actions"><button type="button" class="btn btn-ghost" data-action="demo-reset">إعادة توليد البيانات التجريبية</button></div></div>' : '') +

      '<div class="card">' +
        '<h3>معلومات</h3>' +
        '<p class="muted">الحساب: ' + esc(state.session ? state.session.email : '—') + '<br>' +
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
    if (['board', 'person', 'move', 'settings', 'login'].indexOf(name) < 0) name = 'board';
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
      ? items.map(function (p) { return personRow(p, stats[p.id]); }).join('')
      : '<div class="empty">مفيش حد مطابق للفلتر</div>';
    var cl = el('countLine');
    if (cl) cl.textContent = items.length + ' من ' + state.people.length + ' شخص';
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

  async function doLogout() {
    await api.signOut();
    var t = el('toast');
    if (t) t.hidden = true;
    state.session = null;
    state.people = [];
    state.movements = [];
    state.move = { personId: null, location: '', status: '' };
    location.hash = '#/login';
    render();
  }

  async function doConfirmMove() {
    var p = personById(state.move.personId);
    if (!p) return;
    var patch = {};
    if (state.move.location !== p.location) patch.location = state.move.location;
    if (state.move.status !== p.status) patch.status = state.move.status;
    if (!Object.keys(patch).length) { toast('مفيش تغيير'); return; }

    var btn = document.querySelector('[data-action="confirm-move"]');
    if (btn) { btn.disabled = true; btn.textContent = 'بيحفظ…'; }
    try {
      var res = await api.updatePerson(p.id, patch);
      await reload();
      toast(res && res.notified === false ? 'اتحفظ، بس إشعار تليجرام فشل' : 'اتحفظ', !!(res && res.notified === false));
      state.move = { personId: null, location: '', status: '' };
      location.hash = '#/board';
      render();
    } catch (e) {
      toast(e.message || 'حصل خطأ في الحفظ', true);
      if (btn) { btn.disabled = false; btn.textContent = 'تأكيد النقل'; }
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
    if (e.target && e.target.id === 'loginForm') {
      e.preventDefault();
      doLogin();
    }
  });

  document.addEventListener('input', function (e) {
    var t = e.target;
    if (!t) return;
    if (t.id === 'q') {
      state.filters.q = t.value;
      refreshList();
    } else if (t.dataset && t.dataset.color) {
      state.settings.colors[t.dataset.color] = t.value;
    }
  });

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (!t) return;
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
      var data = await api.load();
      state.people = data.people || [];
      state.movements = data.movements || [];
      state.settings = mergeSettings(data.settings);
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
      if (state.session) await reload();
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

  boot();
})();
