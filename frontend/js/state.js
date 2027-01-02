/**
 * دار سَرَّة — Central State Store, Privacy Scoping & Formatting Helpers
 */
window.DarState = (function () {
  const SESSION_KEY = 'darSarrahSession_v4';
  const CACHE_KEY = 'darSarrahCache_v4';
  const SUPA_OVERRIDE_KEY = 'darSarrahSupabaseOverride_v4';
  const EXTRA_LOCAL_KEY = 'darSarrahExtraStore_v4';

  const state = {
    currentUser: null,
    activeTab: 'home',
    engine: 'gas', // 'supabase' | 'gas'
    loading: false,
    soundMuted: false,
    adminShowAllQattat: false, // Allows admin to toggle "My Qattat" vs "All Platform Qattat"
    adminPreviewMomMode: false, // Allows admin to live-preview Mom's dedicated senior UI
    onlineUsers: [], // Live Supabase Realtime Presence list: [{ name, role, isMom, isAdmin, tab, onlineAt }]
    data: {
      members: [],
      qattat: [],
      payments: [],
      games: [],
      momRequests: [],
      memories: [],
      gatherings: [],
      polls: [],
      gameRooms: { tahadi: { status: 'idle', state: {} }, salfa: { status: 'idle', state: {} }, insan: { status: 'idle', state: {} } },
      settings: Object.assign({}, window.DAR_CONFIG.DEFAULTS)
    }
  };

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function num(val) {
    return parseFloat(String(val ?? '0').replace(/[^\d.-]/g, '')) || 0;
  }

  function formatMoney(val) {
    const n = num(val);
    return Number.isInteger(n) ? n.toLocaleString('en-US') : n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function formatDateAr(isoStr) {
    if (!isoStr) return '';
    try {
      const d = new Date(isoStr);
      if (isNaN(d.getTime())) return String(isoStr).slice(0, 10);
      return d.toLocaleDateString('ar-SA', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch (e) {
      return String(isoStr).slice(0, 10);
    }
  }

  function formatDateTimeAr(isoStr) {
    if (!isoStr) return '';
    try {
      const d = new Date(isoStr);
      if (isNaN(d.getTime())) return String(isoStr);
      return d.toLocaleDateString('ar-SA', { weekday: 'long', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
    } catch (e) {
      return String(isoStr);
    }
  }

  const NOTIF_SEEN_KEY = 'darSarrahNotifSeen_v1';
  const MOM_META_MARKER = '\n__DAR_META__:';
  const MOM_DEFAULT_NAMES = ['أمي', 'امي', 'الوالدة', 'سرة', 'سَرَّة', 'ام بسام', 'أم بسام', 'ماما', 'يمه', 'يمّه', 'امنا', 'أمنا'];

  function formatRelativeAr(isoStr) {
    if (!isoStr) return '';
    try {
      const ms = new Date(isoStr).getTime();
      if (isNaN(ms)) return formatDateAr(isoStr);
      const diffSec = Math.floor((Date.now() - ms) / 1000);
      if (diffSec < 60) return 'الآن';
      const diffMin = Math.floor(diffSec / 60);
      if (diffMin < 60) return `منذ ${diffMin} د`;
      const diffHr = Math.floor(diffMin / 60);
      if (diffHr < 24) return `منذ ${diffHr} س`;
      const diffDays = Math.floor(diffHr / 24);
      if (diffDays === 1) return 'أمس';
      if (diffDays < 7) return `منذ ${diffDays} أيام`;
      return formatDateAr(isoStr);
    } catch (e) {
      return formatDateAr(isoStr);
    }
  }

  function isPrimaryAdmin(user = state.currentUser) {
    if (!user) return false;
    return user.role === 'أدمن' || user.name === 'بسام';
  }

  function isAdmin(user = state.currentUser) {
    if (!user) return false;
    if (isPrimaryAdmin(user)) return true;
    return getMemberProfile(user.name).adminLevel === 'admin';
  }

  function isDeputyAdmin(user = state.currentUser) {
    if (!user || isAdmin(user)) return false;
    return getMemberProfile(user.name).adminLevel === 'deputy';
  }

  function isStaff(user = state.currentUser) {
    return isAdmin(user) || isDeputyAdmin(user);
  }

  function isMomAccount(user = state.currentUser) {
    if (!user || !user.name) return false;
    const configured = getSetting('حساب_الوالدة', '').trim();
    const clean = String(user.name).trim();
    if (configured && clean === configured) return true;
    const norm = clean.replace(/[ًٌٍَُِّْـ]/g, '');
    return MOM_DEFAULT_NAMES.some(n => norm === n.replace(/[ًٌٍَُِّْـ]/g, '') || norm.includes('الوالدة') || norm.includes('سرة'));
  }

  function isMomViewMode(user = state.currentUser) {
    if (!user) return false;
    if (isMomAccount(user)) return true;
    return isAdmin(user) && Boolean(state.adminPreviewMomMode);
  }

  function canCloseMomRequest(user = state.currentUser) {
    if (!user) return false;
    return isStaff(user) || isMomAccount(user);
  }

  function canCreateMomRequest(user = state.currentUser) {
    if (!user) return false;
    return isStaff(user) || isMomAccount(user);
  }

  function canCreateQatta(user = state.currentUser) {
    return isStaff(user);
  }

  function canManageMemberProfiles(user = state.currentUser) {
    return isStaff(user);
  }

  function canManageDailyPhotos(user = state.currentUser) {
    return isStaff(user);
  }

  function getRoleBadgeLabel(user = state.currentUser) {
    if (!user) return '';
    if (isMomAccount(user)) return '👑 سيدة الدار';
    if (isAdmin(user)) return 'أدمن';
    if (isDeputyAdmin(user)) {
      return getMemberGender(user.name) === 'female' ? 'مشرفة' : 'مشرف';
    }
    return user.category || 'عضو';
  }

  function encodeMomDetails(plainNotes, meta) {
    const clean = String(plainNotes || '').split('__DAR_META__:')[0].trim();
    const payload = JSON.stringify(meta || {});
    return clean ? `${clean}${MOM_META_MARKER}${payload}` : `${MOM_META_MARKER}${payload}`;
  }

  const MEM_META_MARKER = '\n__DAR_MEM__:';

  function encodeMemoryBody(plainBody, meta = {}) {
    const clean = String(plainBody || '').split('__DAR_MEM__:')[0].trim();
    const majlis = ['all', 'male', 'female'].includes(meta.majlis) ? meta.majlis : 'all';
    const pinned = Boolean(meta.pinned);
    const metaObj = { majlis, pinned };
    if (meta.audioUrl) metaObj.audioUrl = String(meta.audioUrl);
    if (meta.audioDuration) metaObj.audioDuration = Number(meta.audioDuration) || 0;
    if (meta.editedAt) metaObj.editedAt = String(meta.editedAt);
    const payload = JSON.stringify(metaObj);
    return clean ? `${clean}${MEM_META_MARKER}${payload}` : `${MEM_META_MARKER}${payload}`;
  }

  function parseMemory(raw) {
    if (!raw) return raw;
    const rawBody = String(raw.body || '');
    let cleanBody = rawBody;
    let meta = {};
    const idx = rawBody.indexOf('__DAR_MEM__:');
    if (idx !== -1) {
      cleanBody = rawBody.slice(0, idx).trim();
      try {
        meta = JSON.parse(rawBody.slice(idx + '__DAR_MEM__:'.length).trim()) || {};
      } catch (e) {
        meta = {};
      }
    }
    const majlis = ['all', 'male', 'female'].includes(meta.majlis || raw.majlis)
      ? (meta.majlis || raw.majlis)
      : 'all';
    const pinned = Boolean(meta.pinned !== undefined ? meta.pinned : raw.pinned);
    return Object.assign({}, raw, {
      body: cleanBody,
      majlis,
      pinned,
      audioUrl: meta.audioUrl || raw.audioUrl || '',
      audioDuration: Number(meta.audioDuration || raw.audioDuration || 0),
      editedAt: meta.editedAt || raw.editedAt || ''
    });
  }

  function canEditMemory(mem, user = state.currentUser) {
    if (!user || !mem) return false;
    if (isAdmin(user)) return true;
    return String(mem.authorName || '').trim() === String(user.name || '').trim();
  }

  function getVisibleMemories(majlisFilter = '', user = state.currentUser) {
    const list = (state.data.memories || []).map(parseMemory);
    return list
      .filter(m => {
        if (!canAccessMajlis(m.majlis, user)) return false;
        if (majlisFilter && m.majlis !== majlisFilter) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return new Date(b.createdAt || b.eventDate || 0).getTime() - new Date(a.createdAt || a.eventDate || 0).getTime();
      });
  }

  const PRESET_BLESSINGS = [
    'ألف مبروك 💐',
    'ما شاء الله تبارك الله ✨',
    'الله يبارك لكم 🤲',
    'تستاهل كل خير 👏',
    'بالعافية 💛',
    'الله يحفظكم 🌿'
  ];

  const DEFAULT_CELEBRATION = {
    id: 'cel_mazen_shooq',
    enabled: true,
    visibility: 'admin_only', // 'admin_only' | 'all' | 'hidden'
    theme: 'royal', // 'royal' | 'emerald' | 'gold'
    badge: 'فرحة دار سَرَّة المنتظرة ✨',
    title: 'مازن 💍 شوق',
    subtitle: 'نعدّ الأيام لليلة العمر • ﴿وَمِنْ آيَاتِهِ أَنْ خَلَقَ لَكُم مِّنْ أَنفُسِكُمْ أَزْوَاجًا﴾',
    targetDate: '2027-07-26T20:00:00+03:00',
    dateConfirmed: false,
    location: '',
    imageUrl: '../assets/wedding-mazen-shooq.jpg?v=20261224v49',
    portraitUrl: '',
    portraitLabel: '👑 العريس مازن',
    portraitStyle: 'medallion', // 'medallion' | 'side'
    portraitPosY: 20,
    portraitZoom: 100,
    titleFont: 'ruqaa', // 'ruqaa' | 'amiri' | 'kufi' | 'modern'
    blessings: [],
    guestbook: []
  };

  function getNewsV40Mode() {
    const raw = String(getSetting('وضع_تحديث_الأخبار_v40', 'admin_only') || 'admin_only').trim();
    if (raw === 'live' || raw === 'off' || raw === 'admin_only') return raw;
    return 'admin_only';
  }

  function isNewsV40EnabledForUser(user = state.currentUser) {
    if (!user) return false;
    const mode = getNewsV40Mode();
    if (mode === 'live') return true;
    if (mode === 'admin_only') return isPrimaryAdmin(user);
    return false;
  }

  function normalizeCelebrationItem(rawItem, idx = 0) {
    const base = idx === 0
      ? DEFAULT_CELEBRATION
      : {
          id: 'cel_' + (idx + 1),
          enabled: true,
          visibility: 'admin_only',
          theme: 'emerald',
          badge: 'مناسبة عائلية ✨',
          title: 'مناسبة في دار سَرَّة',
          subtitle: '',
          targetDate: new Date(Date.now() + 30 * 86400000).toISOString(),
          dateConfirmed: false,
          location: '',
          imageUrl: '',
          portraitUrl: '',
          portraitLabel: '',
          portraitStyle: 'medallion',
          portraitPosY: 20,
          portraitZoom: 100,
          titleFont: 'ruqaa',
          blessings: [],
          guestbook: []
        };
    const merged = Object.assign({}, base, rawItem || {});
    if (!merged.id) merged.id = idx === 0 ? DEFAULT_CELEBRATION.id : ('cel_' + (idx + 1));
    if (!['royal', 'emerald', 'gold'].includes(merged.theme)) merged.theme = 'royal';
    if (!['medallion', 'side'].includes(merged.portraitStyle)) merged.portraitStyle = 'medallion';
    if (!['ruqaa', 'amiri', 'kufi', 'modern'].includes(merged.titleFont)) merged.titleFont = 'ruqaa';
    merged.portraitPosY = Math.max(0, Math.min(100, Number(merged.portraitPosY ?? 20)));
    merged.portraitZoom = Math.max(100, Math.min(170, Number(merged.portraitZoom ?? 100)));
    if (!['admin_only', 'all', 'hidden'].includes(merged.visibility)) merged.visibility = 'admin_only';
    if (!Array.isArray(merged.blessings)) merged.blessings = [];
    if (!Array.isArray(merged.guestbook)) merged.guestbook = [];
    if (merged.id === DEFAULT_CELEBRATION.id && !merged.imageUrl) {
      merged.imageUrl = DEFAULT_CELEBRATION.imageUrl;
    }
    return merged;
  }

  function getCelebrationsList() {
    const raw = getSetting('مناسبة_مميزة', '');
    if (!raw) return [normalizeCelebrationItem(DEFAULT_CELEBRATION, 0)];
    let parsed = null;
    try {
      parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    } catch (e) {
      parsed = null;
    }
    if (!parsed) return [normalizeCelebrationItem(DEFAULT_CELEBRATION, 0)];
    if (Array.isArray(parsed)) {
      return parsed.length ? parsed.map((item, i) => normalizeCelebrationItem(item, i)) : [];
    }
    if (Array.isArray(parsed.items)) {
      return parsed.items.map((item, i) => normalizeCelebrationItem(item, i));
    }
    // Legacy single celebration object -> wrap cleanly
    return [normalizeCelebrationItem(parsed, 0)];
  }

  function getCelebrationById(celId) {
    const list = getCelebrationsList();
    if (!celId) return list[0] || null;
    return list.find(c => String(c.id) === String(celId)) || list[0] || null;
  }

  function getCelebrationConfig(celId = '') {
    return getCelebrationById(celId) || normalizeCelebrationItem(DEFAULT_CELEBRATION, 0);
  }

  function getVisibleCelebrations(user = state.currentUser) {
    if (!user) return [];
    const list = getCelebrationsList().filter(cfg => {
      if (!cfg.enabled || cfg.visibility === 'hidden') return false;
      if (cfg.visibility === 'admin_only') return isPrimaryAdmin(user);
      return true;
    });
    // Sort upcoming soonest first (with past events after upcoming)
    const now = Date.now();
    return list.slice().sort((a, b) => {
      const ta = new Date(a.targetDate || 0).getTime() || 0;
      const tb = new Date(b.targetDate || 0).getTime() || 0;
      const aFuture = ta >= now;
      const bFuture = tb >= now;
      if (aFuture !== bFuture) return aFuture ? -1 : 1;
      return ta - tb;
    });
  }

  function getVisibleCelebration(user = state.currentUser) {
    const list = getVisibleCelebrations(user);
    return list.length ? list[0] : null;
  }

  function canPostInMajlis(majlis, user = state.currentUser) {
    if (!user) return false;
    if (majlis === 'all') return true;
    if (majlis === 'male' || majlis === 'female') return canAccessMajlis(majlis, user);
    return false;
  }

  function canCommentOnMemory(mem, user = state.currentUser) {
    if (!mem || !user) return false;
    const parsed = parseMemory(mem);
    // Mom (سرة) can always leave a voice comment on ANY family post across all spaces!
    if (isMomAccount(user) || isMomViewMode(user)) return true;
    // General Dar space uses emoji + preset blessings only (no mixed open comments!)
    if (parsed.majlis === 'all') return false;
    return canAccessMajlis(parsed.majlis, user);
  }

  function canDeleteMemory(mem, user = state.currentUser) {
    if (!mem || !user) return false;
    const parsed = parseMemory(mem);
    if (!canAccessMajlis(parsed.majlis, user)) return false;
    return isStaff(user) || parsed.authorName === user.name;
  }

  function parseMomRequest(raw) {
    if (!raw) return raw;
    const rawDetails = String(raw.details || '');
    let notes = rawDetails;
    let meta = {};
    const idx = rawDetails.indexOf('__DAR_META__:');
    if (idx !== -1) {
      notes = rawDetails.slice(0, idx).trim();
      try {
        meta = JSON.parse(rawDetails.slice(idx + '__DAR_META__:'.length).trim()) || {};
      } catch (e) {
        meta = {};
      }
    }
    const durationHours = Math.max(1, Number(meta.durationHours || raw.durationHours || 24));
    const kind = meta.kind || raw.kind || (raw.category === 'قطة' || raw.hasQatta ? 'قطة' : 'خفيف');
    return Object.assign({}, raw, {
      notes,
      kind,
      durationHours,
      claimedAt: meta.claimedAt || raw.claimedAt || '',
      expiresAt: meta.expiresAt || raw.expiresAt || '',
      reopenedCount: Number(meta.reopenedCount || raw.reopenedCount || 0),
      lastExpiredClaimer: meta.lastExpiredClaimer || raw.lastExpiredClaimer || '',
      reopenedAt: meta.reopenedAt || raw.reopenedAt || '',
      proofImageUrl: meta.proofImageUrl || raw.proofImageUrl || '',
      proofNote: meta.proofNote || raw.proofNote || '',
      audioUrl: meta.audioUrl || raw.audioUrl || '',
      audioDuration: Number(meta.audioDuration || raw.audioDuration || 0),
      comments: Array.isArray(meta.comments) ? meta.comments : []
    });
  }

  function formatDurationLabelAr(hours) {
    const h = Math.max(1, Number(hours || 24));
    if (h === 1) return 'ساعة واحدة';
    if (h === 2) return 'ساعتين';
    if (h < 24) return `${h} ساعات`;
    if (h === 24) return 'يوم واحد';
    if (h === 48) return 'يومين';
    if (h % 24 === 0) return `${h / 24} أيام`;
    const d = Math.floor(h / 24);
    const rem = h % 24;
    return `${d === 1 ? 'يوم' : d === 2 ? 'يومين' : d + ' أيام'} و${rem} س`;
  }

  function formatRemainingTimeAr(expiresAtIso) {
    if (!expiresAtIso) return '';
    const diffMs = new Date(expiresAtIso).getTime() - Date.now();
    if (isNaN(diffMs)) return '';
    if (diffMs <= 0) return 'انتهت المهلة';
    const mins = Math.ceil(diffMs / 60000);
    if (mins < 60) return `متبقي ${mins} دقيقة`;
    const hrs = Math.floor(mins / 60);
    const remMin = mins % 60;
    if (hrs < 24) return remMin >= 15 ? `متبقي ${hrs} س و${remMin} د` : `متبقي ${hrs} ساعة`;
    const days = Math.floor(hrs / 24);
    const remHrs = hrs % 24;
    const dStr = days === 1 ? 'يوم' : days === 2 ? 'يومين' : `${days} أيام`;
    return remHrs > 0 ? `متبقي ${dStr} و${remHrs} س` : `متبقي ${dStr}`;
  }

  function getSetting(key, fallback = '') {
    const val = state.data.settings[key];
    if (val !== undefined && val !== null && String(val).trim() !== '') return String(val).trim();
    if (window.DAR_CONFIG.DEFAULTS[key] !== undefined) return window.DAR_CONFIG.DEFAULTS[key];
    return fallback;
  }

  function getCoordinatorName() {
    return getSetting('منسق_الالعاب', 'بسام') || 'بسام';
  }

  function canManageGames() {
    if (!state.currentUser) return false;
    return isStaff() || state.currentUser.name === getCoordinatorName();
  }

  function getQattaParticipants(q) {
    if (!q) return [];
    if (Array.isArray(q.participants) && q.participants.length > 0) {
      return q.participants.map(s => String(s).trim()).filter(Boolean);
    }
    const raw = String(q['المشاركون'] || '').trim();
    if (raw) return raw.split(',').map(s => s.trim()).filter(Boolean);
    return window.DAR_CONFIG.CORE_MEMBERS.slice();
  }

  function getMemberShare(q, memberName) {
    const custom = q.customShares || q.custom_shares || {};
    if (custom && custom[memberName] !== undefined && num(custom[memberName]) > 0) {
      return num(custom[memberName]);
    }
    return num(q.amount ?? q['المبلغ']);
  }

  function isParticipantInQatta(q, user = state.currentUser) {
    if (!user || !q) return false;
    const parts = getQattaParticipants(q);
    if (parts.includes(user.name)) return true;
    const owner = String(q.createdBy || q.created_by_name || '').trim();
    if (owner && owner === user.name) return true;
    return false;
  }

  function canManageQatta(q, user = state.currentUser) {
    if (!user || !q) return false;
    if (isAdmin(user)) return true;
    const owner = String(q.createdBy || q.created_by_name || '').trim();
    return Boolean(owner && owner === user.name);
  }

  function getVisibleQattat(includeAllForAdmin = true) {
    const all = state.data.qattat || [];
    if (!state.currentUser) return [];
    if (isAdmin() && includeAllForAdmin && state.adminShowAllQattat) return all;
    if (isAdmin() && includeAllForAdmin) {
      // Admin sees all open/closed qattat by default if adminShowAllQattat or participating;
      // keep admin full visibility while letting them filter cleanly in Qattat view.
      return all;
    }
    return all.filter(q => isParticipantInQatta(q, state.currentUser));
  }

  function getQattaPayments(qattaCode) {
    const code = String(qattaCode || '').trim();
    return (state.data.payments || []).filter(p => String(p.qattaCode || p['رقم_القطة'] || '').trim() === code);
  }

  function getMemberPaymentStatus(qattaCode, memberName) {
    const pays = getQattaPayments(qattaCode).filter(p => String(p.memberName || p['اسم_العضو'] || '').trim() === memberName);
    const approved = pays.find(p => String(p.status || p['الحالة']).trim() === 'معتمد');
    if (approved) return { status: 'معتمد', payment: approved };
    const pending = pays.find(p => String(p.status || p['الحالة']).trim() === 'قيد المراجعة');
    if (pending) return { status: 'قيد المراجعة', payment: pending };
    return { status: 'لم يُسدد بعد', payment: pays[0] || null };
  }

  function getMemberBadges(memberName) {
    const badges = [];
    const approved = (state.data.payments || []).filter(
      p => String(p.memberName || p['اسم_العضو']).trim() === memberName && String(p.status || p['الحالة']).trim() === 'معتمد'
    );
    if (approved.length >= 10) badges.push({ label: 'عمود الدار', tone: 'gold' });
    else if (approved.length >= 3) badges.push({ label: 'مبادر بالخير', tone: 'success' });

    const scores = state.data.games || [];
    const topGames = ['تحدي الدار', 'لعبة 2048', 'الكلمة اليومية', 'إنسان حيوان نبات'];
    topGames.forEach(gk => {
      const sorted = scores.filter(g => g.game === gk).sort((a, b) => num(b.score) - num(a.score));
      if (sorted.length && sorted[0].memberName === memberName && num(sorted[0].score) > 0) {
        badges.push({ label: 'بطل ' + gk, tone: 'navy' });
      }
    });

    const myMemories = (state.data.memories || []).filter(m => m.authorName === memberName);
    if (myMemories.length >= 1) badges.push({ label: 'صاحب الذكريات', tone: 'info' });
    return badges.slice(0, 3);
  }

  function saveSession(userObj) {
    state.currentUser = userObj;
    try {
      if (userObj) localStorage.setItem(SESSION_KEY, JSON.stringify(userObj));
      else localStorage.removeItem(SESSION_KEY);
    } catch (e) {}
  }

  function loadSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY) || localStorage.getItem('darSarrahSession_v3');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.name) return parsed;
      }
    } catch (e) {}
    return null;
  }

  function saveCache() {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({
        ts: Date.now(),
        data: state.data
      }));
    } catch (e) {}
  }

  function loadCache() {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.data) {
        state.data = Object.assign({}, state.data, parsed.data);
        state.data.settings = Object.assign({}, window.DAR_CONFIG.DEFAULTS, state.data.settings || {});
        return true;
      }
    } catch (e) {}
    return false;
  }

  function getSupabaseConfig() {
    try {
      const raw = localStorage.getItem(SUPA_OVERRIDE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.url && parsed.anonKey) return parsed;
      }
    } catch (e) {}
    if (window.DAR_CONFIG.SUPABASE_URL && window.DAR_CONFIG.SUPABASE_ANON_KEY) {
      return { url: window.DAR_CONFIG.SUPABASE_URL, anonKey: window.DAR_CONFIG.SUPABASE_ANON_KEY };
    }
    return null;
  }

  function setSupabaseConfig(url, anonKey) {
    try {
      if (url && anonKey) {
        localStorage.setItem(SUPA_OVERRIDE_KEY, JSON.stringify({ url: url.trim(), anonKey: anonKey.trim() }));
      } else {
        localStorage.removeItem(SUPA_OVERRIDE_KEY);
      }
    } catch (e) {}
  }

  function loadExtraLocal() {
    const defaults = {
      momRequests: [
        {
          id: 101,
          title: 'تشييك فلاتر المياه في بيت الوالدة',
          details: 'تغيير الشمعات الدورية لمطبخ الوالدة حفظها الله',
          category: 'صيانة',
          priority: 'عادي',
          status: 'مفتوح',
          createdByName: 'بسام',
          claimedByName: '',
          hasQatta: false,
          linkedQattaCode: '',
          createdAt: new Date().toISOString()
        }
      ],
      memories: [
        {
          id: 201,
          kind: 'ذكريات',
          title: 'انطلاقة النسخة المطوّرة من دار سَرَّة',
          body: 'اللهم اجعل دار سَرَّة عامرة بالخير والبر والأُلفة بيننا جميعاً.',
          eventDate: '2026-12-24',
          isAnnual: false,
          imageUrl: '',
          authorName: 'بسام',
          reactions: { '❤️': ['بسام'], '🤲': ['بسام'] },
          comments: [],
          createdAt: new Date().toISOString()
        }
      ],
      gatherings: [
        {
          id: 301,
          title: 'جمعة نهاية الأسبوع في بيت الوالدة',
          location: 'بيت الوالدة حفظها الله',
          eventDatetime: new Date(Date.now() + 3 * 86400000).toISOString(),
          notes: 'حياكم الله جميعاً بعد صلاة العشاء — احجزوا أصناف الضيافة بالأسفل',
          rsvps: { 'بسام': 'yes' },
          hospitality: [
            { id: 'h1', item: 'القهوة والتمر', claimedBy: '' },
            { id: 'h2', item: 'الحلى', claimedBy: '' },
            { id: 'h3', item: 'العشاء', claimedBy: '' },
            { id: 'h4', item: 'الفاكهة والعصائر', claimedBy: '' }
          ],
          isActive: true,
          createdByName: 'بسام'
        }
      ],
      polls: [
        {
          id: 401,
          question: 'وين ودكم تكون جمعة الأسبوع الجاي؟',
          options: [
            { id: 'o1', label: 'بيت الوالدة حفظها الله' },
            { id: 'o2', label: 'استراحة عائلية' },
            { id: 'o3', label: 'كشتة برية خفيفة' }
          ],
          votes: {},
          isActive: true,
          createdByName: 'بسام'
        }
      ],
      privateQattat: [],
      gameRooms: { tahadi: { status: 'idle', state: {} }, salfa: { status: 'idle', state: {} }, insan: { status: 'idle', state: {} } },
      localSettings: {}
    };
    try {
      const raw = localStorage.getItem(EXTRA_LOCAL_KEY);
      if (raw) return Object.assign({}, defaults, JSON.parse(raw));
    } catch (e) {}
    return defaults;
  }

  function saveExtraLocal(obj) {
    try {
      localStorage.setItem(EXTRA_LOCAL_KEY, JSON.stringify(obj));
    } catch (e) {}
  }

  function compressImage(file, maxDim = 960, quality = 0.74) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          const effMax = Math.min(Number(maxDim) || 960, 960);
          const effQ = Math.min(Number(quality) || 0.74, 0.76);
          let w = img.width;
          let h = img.height;
          if (w > effMax || h > effMax) {
            if (w > h) { h = Math.round((h * effMax) / w); w = effMax; }
            else { w = Math.round((w * effMax) / h); h = effMax; }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          if (file.type === 'image/png' && effMax <= 420) {
            resolve({ dataUrl: canvas.toDataURL('image/png'), mime: 'image/png' });
            return;
          }
          const webpUrl = canvas.toDataURL('image/webp', effQ);
          if (webpUrl && webpUrl.startsWith('data:image/webp')) {
            resolve({ dataUrl: webpUrl, mime: 'image/webp' });
            return;
          }
          const jpegUrl = canvas.toDataURL('image/jpeg', effQ);
          resolve({ dataUrl: jpegUrl, mime: 'image/jpeg' });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function getNotifSeenAt() {
    try {
      const raw = localStorage.getItem(NOTIF_SEEN_KEY);
      if (raw) return Number(raw) || 0;
    } catch (e) {}
    return 0;
  }

  function markNotifsSeen() {
    try {
      localStorage.setItem(NOTIF_SEEN_KEY, String(Date.now()));
    } catch (e) {}
  }

  function getNotifPrefsKey() {
    const u = state.currentUser && state.currentUser.name ? state.currentUser.name : 'guest';
    return `darNotifPrefs_v1_${u}`;
  }

  function getNotifPrefs() {
    const def = { momQattat: true, social: true, games: true };
    try {
      const raw = localStorage.getItem(getNotifPrefsKey());
      if (raw) return Object.assign(def, JSON.parse(raw) || {});
    } catch (e) {}
    return def;
  }

  function saveNotifPrefs(patch) {
    const next = Object.assign(getNotifPrefs(), patch || {});
    try { localStorage.setItem(getNotifPrefsKey(), JSON.stringify(next)); } catch (e) {}
    return next;
  }

  function getReadNotifIdsKey() {
    const u = state.currentUser && state.currentUser.name ? state.currentUser.name : 'guest';
    return `darNotifReadIds_v1_${u}`;
  }

  function getReadNotifIds() {
    try {
      const raw = localStorage.getItem(getReadNotifIdsKey());
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return new Set(arr);
      }
    } catch (e) {}
    return new Set();
  }

  function markNotifRead(id) {
    if (!id) return;
    const set = getReadNotifIds();
    set.add(String(id));
    const trimmed = Array.from(set).slice(-140);
    try { localStorage.setItem(getReadNotifIdsKey(), JSON.stringify(trimmed)); } catch (e) {}
  }

  // ================= Unread News / Memory Highlight Tracking (v51) =================
  function getReadMemoriesKey() {
    const u = state.currentUser && state.currentUser.name ? state.currentUser.name : 'guest';
    return `darReadMemories_v1_${u}`;
  }

  function getReadMemoryIds() {
    try {
      const raw = localStorage.getItem(getReadMemoriesKey());
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return new Set(arr.map(String));
      }
    } catch (e) {}
    return new Set();
  }

  function markMemoryRead(memoryId) {
    if (memoryId === undefined || memoryId === null || memoryId === '') return;
    const set = getReadMemoryIds();
    set.add(String(memoryId));
    const trimmed = Array.from(set).slice(-200);
    try { localStorage.setItem(getReadMemoriesKey(), JSON.stringify(trimmed)); } catch (e) {}
  }

  function markAllVisibleMemoriesRead(majlisFilter = '') {
    const list = getVisibleMemories(majlisFilter, state.currentUser);
    if (!list.length) return;
    const set = getReadMemoryIds();
    list.forEach(m => { if (m && m.id !== undefined) set.add(String(m.id)); });
    const trimmed = Array.from(set).slice(-200);
    try { localStorage.setItem(getReadMemoriesKey(), JSON.stringify(trimmed)); } catch (e) {}
  }

  function isMemoryUnread(mem, readSetOverride = null) {
    if (!mem || !state.currentUser) return false;
    const me = String(state.currentUser.name || '').trim();
    if (String(mem.authorName || '').trim() === me) return false;
    const readSet = readSetOverride || getReadMemoryIds();
    if (readSet.has(String(mem.id))) return false;
    // Highlight posts published within the last 7 days as unread until opened
    const ts = new Date(mem.createdAt || mem.eventDate || 0).getTime();
    if (!ts) return false;
    return (Date.now() - ts) < (7 * 86400000);
  }

  function getUnreadMemoriesCount(majlisFilter = '') {
    const list = getVisibleMemories(majlisFilter, state.currentUser);
    const readSet = getReadMemoryIds();
    return list.filter(m => isMemoryUnread(m, readSet)).length;
  }

  function isNotifEnabledForItem(item, prefsOverride = null) {
    if (!item) return false;
    const prefs = prefsOverride || getNotifPrefs();
    if (item.category === 'mom_qatta') return Boolean(prefs.momQattat);
    if (item.category === 'social') return Boolean(prefs.social);
    if (item.category === 'games') return Boolean(prefs.games);
    return true;
  }

  function isNotifUnread(item, seenAtOverride = null, readSetOverride = null) {
    if (!item || item.quiet) return false;
    const readSet = readSetOverride || getReadNotifIds();
    if (readSet.has(String(item.id))) return false;
    const seenAt = seenAtOverride !== null ? seenAtOverride : getNotifSeenAt();
    if (!seenAt) {
      return Boolean(item.personal || item.type === 'mom_new' || item.type === 'mom_reopen' || item.type === 'game_live' || (Date.now() - (item.ts || 0) < 86400000));
    }
    return (item.ts || 0) > seenAt;
  }

  function buildActivityFeed() {
    const items = [];
    const user = state.currentUser;
    if (!user) return items;
    const me = user.name;
    const admin = isAdmin();
    const mom = isMomAccount();

    // 1) طلبات الوالدة (المفتوحة + المُعاد فتحها + المتكفّل بها + التعليقات/الصور عليها)
    const momReqs = (state.data.momRequests || []).map(parseMomRequest);
    momReqs.forEach(r => {
      if (r.status === 'تم التنفيذ') return;
      if (r.reopenedCount > 0 && r.status === 'مفتوح') {
        const ts = new Date(r.reopenedAt || r.createdAt || Date.now()).getTime();
        items.push({
          id: `mom_reopen_${r.id}_${r.reopenedCount}`,
          type: 'mom_reopen',
          category: 'mom_qatta',
          personal: true,
          icon: '⏰',
          tone: 'urgent',
          tag: 'أُعيد فتحه',
          text: `انفتح طلب الوالدة «${r.title}» من جديد لانتهاء المهلة — مين يبشّرها؟`,
          ts,
          tab: 'mom'
        });
      } else if (r.status === 'مفتوح') {
        const ts = new Date(r.createdAt || Date.now()).getTime();
        items.push({
          id: `mom_new_${r.id}`,
          type: 'mom_new',
          category: 'mom_qatta',
          personal: true,
          icon: r.kind === 'قطة' ? '💰' : '🛍️',
          tone: 'gold',
          tag: 'طلب للوالدة',
          text: `طلب جديد للوالدة: «${r.title}» (${r.kind === 'قطة' ? 'يحتاج قطة' : 'من سبق لبق'})`,
          ts,
          tab: 'mom'
        });
      } else if (r.claimedByName && !r.hasQatta) {
        const ts = new Date(r.claimedAt || r.createdAt || Date.now()).getTime();
        const rem = formatRemainingTimeAr(r.expiresAt);
        items.push({
          id: `mom_claim_${r.id}_${r.claimedByName}`,
          type: 'mom_claim',
          category: 'mom_qatta',
          personal: r.claimedByName === me || admin || mom,
          quiet: r.claimedByName === me,
          icon: '✋',
          tone: 'success',
          tag: 'قيد التوصيل',
          text: `تكفّل بها ${r.claimedByName}: «${r.title}»${rem ? ' • ' + rem : ''}`,
          ts,
          tab: 'mom'
        });
      }

      // تعليقات وصور جديدة على طلب الوالدة (للأدمن والوالدة والمتكفل بالطلب)
      if (Array.isArray(r.comments) && r.comments.length) {
        const latestC = r.comments[r.comments.length - 1];
        if (latestC && latestC.author && latestC.author !== me && (admin || mom || r.claimedByName === me || r.createdByName === me)) {
          const cTs = new Date(latestC.at || r.createdAt || Date.now()).getTime();
          items.push({
            id: `mom_cmt_${r.id}_${r.comments.length}`,
            type: 'mom_comment',
            category: 'mom_qatta',
            personal: true,
            icon: latestC.imageUrl ? '📸' : '💬',
            tone: 'gold',
            tag: 'تحديث طلب الوالدة',
            text: `${latestC.author} ${latestC.imageUrl ? 'أرفق صورة' : 'علّق'} على طلب «${r.title}»${latestC.text ? `: «${String(latestC.text).slice(0, 42)}»` : ''}`,
            ts: cTs,
            tab: 'mom'
          });
        }
      }
    });

    // 2) القطات المفتوحة المسموح للمستخدم رؤيتها فقط + إيصالات السداد (اعتماد / مراجعة)
    const visibleOpenQattat = getVisibleQattat(admin).filter(q => q.status === 'مفتوحة');
    visibleOpenQattat.slice(0, 5).forEach(q => {
      const ts = new Date(q.date || Date.now()).getTime();
      const mySt = getMemberPaymentStatus(q.code, me);
      const isMineUnpaid = isParticipantInQatta(q, me) && mySt.status === 'لم يُسدد بعد';
      items.push({
        id: `qatta_${q.code}`,
        type: 'qatta',
        category: 'mom_qatta',
        personal: isParticipantInQatta(q, me) || admin,
        quiet: !isMineUnpaid && !admin,
        icon: '💳',
        tone: 'navy',
        tag: isMineUnpaid ? 'قطة بانتظارك' : 'قطة مفتوحة',
        text: `قطة «${q.title}»${isParticipantInQatta(q, me) ? ` — سهمك ${formatMoney(getMemberShare(q, me))} ريال` : ''}`,
        ts,
        tab: 'qattat',
        qattaCode: q.code
      });
    });

    const payments = state.data.payments || [];
    if (admin) {
      payments.filter(p => p.status === 'قيد المراجعة').slice(0, 5).forEach(p => {
        const q = (state.data.qattat || []).find(x => x.code === p.qattaCode);
        items.push({
          id: `pay_pending_${p.id}`,
          type: 'pay_pending',
          category: 'mom_qatta',
          personal: true,
          icon: '🧾',
          tone: 'urgent',
          tag: 'إيصال للاعتماد',
          text: `${p.memberName} رفع إيصال ${formatMoney(p.amount)} ريال${q ? ` لقطة «${q.title}»` : ''}`,
          ts: new Date(p.paidAt || Date.now()).getTime(),
          tab: 'qattat',
          qattaCode: p.qattaCode
        });
      });
    } else {
      payments
        .filter(p => p.memberName === me && (p.status === 'معتمد' || p.status === 'مرفوض'))
        .slice(0, 3)
        .forEach(p => {
          const pTs = new Date(p.paidAt || 0).getTime();
          if (Date.now() - pTs > 7 * 86400000) return;
          const q = (state.data.qattat || []).find(x => x.code === p.qattaCode);
          items.push({
            id: `pay_rev_${p.id}_${p.status}`,
            type: 'pay_reviewed',
            category: 'mom_qatta',
            personal: true,
            icon: p.status === 'معتمد' ? '✅' : '⚠️',
            tone: p.status === 'معتمد' ? 'success' : 'urgent',
            tag: p.status === 'معتمد' ? 'تم اعتماد سدادك' : 'مراجعة إيصال',
            text: `${p.status === 'معتمد' ? 'تم اعتماد سدادك' : 'يحتاج إيصالك مراجعة'} (${formatMoney(p.amount)} ر.س)${q ? ` — ${q.title}` : ''}`,
            ts: pTs,
            tab: 'qattat',
            qattaCode: p.qattaCode
          });
        });
    }

    // 3) الأخبار والمناسبات (بالتزام تام بخصوصية المجالس!) + التعليقات + المنشن + التفاعلات
    const memories = getVisibleMemories('', user);
    const myShown = displayName(me);
    const escRe = s => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const meMentionRe = new RegExp(`@(?:${escRe(me)}${myShown && myShown !== me ? '|' + escRe(myShown) : ''})(?:\\s|$|[،.!؟])`);

    memories.slice(0, 12).forEach((m, idx) => {
      const mTs = new Date(m.createdAt || m.eventDate || Date.now()).getTime();
      const iconMap = { 'مولود': '🍼', 'ذكرى زواج': '💍', 'تخرج': '🎓', 'ذكريات': '📸', 'خبر': '📰' };
      const majlisTag = m.majlis === 'male' ? 'مجلس الرجال' : m.majlis === 'female' ? 'مجلس البنات' : (m.kind === 'خبر' ? 'ساحة الدار' : (m.kind || 'ساحة الدار'));
      if (idx < 6) {
        items.push({
          id: `mem_${m.id}`,
          type: 'memory',
          category: 'social',
          personal: false,
          quiet: m.authorName === me,
          icon: iconMap[m.kind] || '✨',
          tone: 'blue',
          tag: majlisTag,
          text: `${m.title} — بواسطة ${displayName(m.authorName)}`,
          ts: mTs,
          tab: 'news'
        });
      }

      // تعليقات ومنشنات تخصني فقط (داخل المجالس المسموحة فقط)
      const comments = Array.isArray(m.comments) ? m.comments : [];
      const iParticipated = m.authorName === me || comments.some(c => c && c.author === me);
      comments.forEach((c, cIdx) => {
        if (!c || !c.author || c.author === me) return;
        const txt = String(c.text || '').trim();
        const isDirectReply = Boolean(c.replyTo && (c.replyTo.author === me || (myShown && c.replyTo.displayName === myShown)));
        const isMention = isDirectReply || meMentionRe.test(txt);
        if (!isMention && !iParticipated) return;
        const cTs = new Date(c.at || m.createdAt || Date.now()).getTime();
        items.push({
          id: `mem_cmt_${m.id}_${cIdx}_${c.author}`,
          type: isMention ? 'mention' : 'memory_comment',
          category: 'social',
          personal: true,
          icon: isMention ? '📣' : '💬',
          tone: isMention ? 'urgent' : 'blue',
          tag: isDirectReply ? 'رد على تعليقك' : (isMention ? 'منشن لك' : (m.authorName === me ? 'تعليق على منشورك' : 'رد في نقاشك')),
          text: `${displayName(c.author)} ${isDirectReply ? 'رد عليك' : 'علّق'} على «${String(m.title || '').slice(0, 26)}»: «${txt.slice(0, 48)}»`,
          ts: cTs,
          tab: 'news'
        });
      });

      // لايكات على تعليقاتي
      comments.forEach((c, cIdx) => {
        if (!c || c.author !== me || !Array.isArray(c.likes)) return;
        const likers = c.likes.filter(n => n && n !== me).map(n => displayName(n));
        if (!likers.length) return;
        const preview = likers.length <= 2 ? likers.join(' و') : `${likers[0]} و${likers.length - 1} آخرون`;
        items.push({
          id: `mem_cmt_like_${m.id}_${cIdx}_${likers.length}`,
          type: 'comment_like',
          category: 'social',
          personal: true,
          icon: '❤️',
          tone: 'gold',
          tag: 'إعجاب بتعليقك',
          text: `${preview} أعجب بتعليقك على «${String(m.title || '').slice(0, 24)}»`,
          ts: new Date(c.likedAt || c.at || m.createdAt || Date.now()).getTime(),
          tab: 'news'
        });
      });

      // تجميع اللايكات والتفاعلات على منشوراتي بسطر واحد لطيف (بدون إزعاج)
      if (m.authorName === me && m.reactions && typeof m.reactions === 'object') {
        const reactorSet = new Set();
        Object.values(m.reactions).forEach(arr => {
          if (Array.isArray(arr)) arr.forEach(n => { if (n && n !== me) reactorSet.add(displayName(n)); });
        });
        if (reactorSet.size > 0) {
          const names = Array.from(reactorSet);
          const preview = names.length <= 2
            ? names.join(' و')
            : `${names[0]} و${names.length - 1} آخرون`;
          items.push({
            id: `mem_react_${m.id}_${reactorSet.size}`,
            type: 'memory_reactions',
            category: 'social',
            personal: true,
            quiet: true,
            icon: '❤️',
            tone: 'blue',
            tag: 'تفاعل مع منشورك',
            text: `تفاعل ${preview} مع منشورك «${String(m.title || '').slice(0, 30)}»`,
            ts: mTs + 1000,
            tab: 'news'
          });
        }
      }
    });

    // 4) الألعاب: تنبيه حماس لو أحد متقدم عليك هذا الأسبوع + غرفة جماعية حية + آخر جولة (صامتة)
    const games = (state.data.games || []).slice();
    const wk = (window.DarAPI && window.DarAPI.getSaudiFridayWeekKey) ? window.DarAPI.getSaudiFridayWeekKey().weekKey : '';
    if (wk) {
      const dailyKeys = ['الكلمة اليومية', 'بازل اليوم', 'روابط الدار', 'تحدي 60 ثانية', 'ذاكرة اليوم'];
      dailyKeys.forEach(gk => {
        const dbKey = `${wk}::${gk}`;
        const list = games
          .filter(g => g.game === dbKey && num(g.score) > 0)
          .sort((a, b) => num(b.score) - num(a.score));
        const myIdx = list.findIndex(g => g.memberName === me);
        if (myIdx > 0) {
          const ahead = list[myIdx - 1];
          const diff = num(ahead.score) - num(list[myIdx].score);
          if (diff > 0) {
            const aTs = new Date(ahead.date || Date.now()).getTime();
            items.push({
              id: `game_over_${gk}_${ahead.memberName}_${ahead.score}`,
              type: 'game_overtaken',
              category: 'games',
              personal: true,
              icon: '🔥',
              tone: 'gold',
              tag: 'تحدي الصدارة',
              text: `${ahead.memberName} متقدم عليك في «${gk}» بفارق ${diff} نقطة — تقدر تسبقه!`,
              ts: aTs,
              tab: 'games'
            });
          }
        }
      });
    }

    const recentPlayed = games
      .filter(g => g.date && !/^(w_|d_)/.test(String(g.game || '')))
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];
    if (recentPlayed) {
      items.push({
        id: `game_last_${recentPlayed.game}_${recentPlayed.memberName}_${recentPlayed.score}`,
        type: 'game_last',
        category: 'games',
        personal: false,
        quiet: true,
        icon: '🎮',
        tone: 'cyan',
        tag: 'آخر جولة',
        text: `${recentPlayed.memberName} لعب «${recentPlayed.game}» وحقق ${recentPlayed.score} نقطة`,
        ts: new Date(recentPlayed.date).getTime(),
        tab: 'games'
      });
    }

    ['لعبة 2048', 'الثعبان', 'تحدي الدار'].forEach(gk => {
      const top = games.filter(g => g.game === gk).sort((a, b) => num(b.score) - num(a.score))[0];
      if (top) {
        items.push({
          id: `game_top_${gk}_${top.memberName}_${top.score}`,
          type: 'game_top',
          category: 'games',
          personal: false,
          quiet: true,
          icon: '🏆',
          tone: 'gold',
          tag: 'أعلى سكور',
          text: `${top.memberName} يتصدر «${gk}» بـ ${top.score} نقطة`,
          ts: new Date(top.date || 0).getTime() || 1,
          tab: 'games'
        });
      }
    });

    // 5) غرفة لعب جماعية شغالة الآن
    const rooms = state.data.gameRooms || {};
    const liveEntry = Object.entries(rooms).find(([, r]) => r && r.status && r.status !== 'idle' && r.status !== 'finished');
    if (liveEntry) {
      const roomLabels = { tahadi: 'تحدي الدار المباشر', salfa: 'برا السالفة', insan: 'إنسان حيوان نبات' };
      items.push({
        id: `room_live_${liveEntry[0]}`,
        type: 'game_live',
        category: 'games',
        personal: true,
        icon: '🟢',
        tone: 'success',
        tag: 'مباشر الآن',
        text: `جولة جماعية شغالة الآن في «${roomLabels[liveEntry[0]] || liveEntry[0]}» — انضم الآن!`,
        ts: Date.now(),
        tab: 'games'
      });
    }

    // 6) طلبات تغيير الأسماء بانتظار اعتماد الأدمن أو المشرف
    if (canManageMemberProfiles(user)) {
      getPendingNameRequests().forEach(req => {
        items.push({
          id: `name_req_${req.rawName}_${req.pendingName}`,
          type: 'name_req',
          category: 'mom_qatta',
          personal: true,
          icon: '🪪',
          tone: 'urgent',
          tag: 'طلب تعديل اسم',
          text: `${req.currentDisplay} يطلب تغيير اسمه إلى «${req.pendingName}» — بانتظار الاعتماد`,
          ts: new Date(req.pendingAt || Date.now()).getTime(),
          tab: 'more'
        });
      });
    }

    return items.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  }

  // ================= Member Profiles: Approved Display Names, Role & Majlis Scope =================
  function getMemberProfilesMap() {
    try {
      const raw = state.data && state.data.settings && state.data.settings['ملفات_الأعضاء'];
      if (!raw) return {};
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function getMemberProfile(rawName) {
    const key = String(rawName || '').trim();
    if (!key) return { displayName: '', gender: '', adminLevel: '', majlisScope: '', pendingName: '', pendingAt: '' };
    const map = getMemberProfilesMap();
    const p = map[key];
    return {
      displayName: p && p.displayName ? String(p.displayName).trim() : '',
      gender: p && (p.gender === 'male' || p.gender === 'female') ? p.gender : '',
      adminLevel: p && (p.adminLevel === 'admin' || p.adminLevel === 'deputy') ? p.adminLevel : '',
      majlisScope: p && p.majlisScope === 'both' ? 'both' : '',
      pendingName: p && p.pendingName ? String(p.pendingName).trim() : '',
      pendingAt: p && p.pendingAt ? String(p.pendingAt) : ''
    };
  }

  function displayName(rawName) {
    const clean = String(rawName || '').trim();
    if (!clean) return '';
    const p = getMemberProfile(clean);
    return p.displayName || clean;
  }

  function getMemberGender(rawName) {
    return getMemberProfile(rawName).gender;
  }

  function getMemberMajlisScope(rawName) {
    const key = String(rawName || '').trim();
    if (!key) return '';
    if (isMomAccount({ name: key }) || isPrimaryAdmin({ name: key })) return 'both';
    const p = getMemberProfile(key);
    if (p.majlisScope === 'both') return 'both';
    return p.gender || '';
  }

  function canAccessMajlis(majlis, user = state.currentUser) {
    if (!majlis || majlis === 'all') return true;
    if (!user || !user.name) return false;
    const scope = getMemberMajlisScope(user.name);
    if (scope === 'both') return true;
    return scope === majlis;
  }

  function getMajlisLabel(gender, short = false) {
    if (gender === 'male') return short ? '👨 الرجال' : '👨 مجلس الرجال';
    if (gender === 'female') return short ? '👩 البنات والسيدات' : '👩 مجلس البنات والسيدات';
    return short ? 'غير محدد' : '⏳ لم يحدد المجلس بعد';
  }

  function isHiddenTestAccount(rawName) {
    return String(rawName || '').trim().toLowerCase() === 'test';
  }

  function formatOnlineCountAr(count, gender = 'male') {
    const n = Math.max(0, Number(count) || 0);
    if (gender === 'female') {
      if (n === 0) return 'لا توجد متصلات الآن';
      if (n === 1) return 'متصلة واحدة الآن';
      if (n === 2) return 'متصلتان الآن';
      if (n >= 3 && n <= 10) return `${n} متصلات الآن`;
      return `${n} متصلة الآن`;
    }
    if (n === 0) return 'لا يوجد متصلون الآن';
    if (n === 1) return 'متصل واحد الآن';
    if (n === 2) return 'متصلان الآن';
    if (n >= 3 && n <= 10) return `${n} متصلين الآن`;
    return `${n} متصل الآن`;
  }

  /**
   * Majlis-aware Online/Offline privacy view:
   * - Dual-Majlis accounts (بسام، نهوله، سرة): see everyone grouped cleanly by Majlis.
   * - Regular male/female members:
   *     • Always see Mom (سرة) by name + themselves + same-gender members by name.
   *     • Opposite gender appears ONLY as a live count (both online & offline — prevents deduction!).
   *     • Members without a chosen gender yet appear ONLY as a count (protects privacy).
   * - `test` account is hidden from non-primary-admin users (unless viewing as `test`).
   */
  function getOnlinePrivacyView(user = state.currentUser) {
    const me = user && user.name ? String(user.name).trim() : '';
    const canSeeTest = isPrimaryAdmin(user) || isHiddenTestAccount(me);
    const scope = me ? getMemberMajlisScope(me) : '';
    const canSeeBoth = scope === 'both';

    const rawOnline = (state.onlineUsers || []).filter(u => {
      if (!u || !u.name) return false;
      if (!canSeeTest && isHiddenTestAccount(u.name)) return false;
      return true;
    });

    const onlineWithMeta = rawOnline.map(u => {
      const mom = Boolean(u.isMom || isMomAccount({ name: u.name }));
      const gender = getMemberGender(u.name);
      return Object.assign({}, u, { isMom: mom, gender });
    });

    // Keep deterministic order: Mom -> self -> rest
    onlineWithMeta.sort((a, b) => {
      if (a.isMom !== b.isMom) return a.isMom ? -1 : 1;
      if ((a.name === me) !== (b.name === me)) return a.name === me ? -1 : 1;
      return 0;
    });

    const onlineNames = new Set(onlineWithMeta.map(u => u.name));
    const rawOffline = (state.data.members || []).filter(m => {
      if (!m || !m.name) return false;
      if (onlineNames.has(m.name)) return false;
      if (!canSeeTest && isHiddenTestAccount(m.name)) return false;
      return true;
    }).map(m => ({
      name: m.name,
      isMom: isMomAccount(m),
      gender: getMemberGender(m.name)
    }));

    const totalOnlineCount = onlineWithMeta.length;

    if (canSeeBoth) {
      const momOnline = onlineWithMeta.filter(u => u.isMom);
      const maleOnline = onlineWithMeta.filter(u => !u.isMom && u.gender === 'male');
      const femaleOnline = onlineWithMeta.filter(u => !u.isMom && u.gender === 'female');
      const unassignedOnline = onlineWithMeta.filter(u => !u.isMom && !u.gender);
      return {
        scope,
        canSeeBoth: true,
        otherGender: '',
        totalOnlineCount,
        visibleOnline: onlineWithMeta,
        momOnline,
        maleOnline,
        femaleOnline,
        unassignedOnline,
        otherGenderOnlineCount: 0,
        unassignedOnlineCount: 0,
        visibleOffline: rawOffline,
        otherGenderOfflineCount: 0,
        unassignedOfflineCount: 0
      };
    }

    if (scope === 'male' || scope === 'female') {
      const otherGender = scope === 'male' ? 'female' : 'male';
      const visibleOnline = [];
      let otherGenderOnlineCount = 0;
      let unassignedOnlineCount = 0;

      onlineWithMeta.forEach(u => {
        if (u.name === me || u.isMom || u.gender === scope) {
          visibleOnline.push(u);
        } else if (u.gender === otherGender) {
          otherGenderOnlineCount++;
        } else {
          unassignedOnlineCount++;
        }
      });

      const visibleOffline = [];
      let otherGenderOfflineCount = 0;
      let unassignedOfflineCount = 0;

      rawOffline.forEach(m => {
        if (m.isMom || m.gender === scope) {
          visibleOffline.push(m);
        } else if (m.gender === otherGender) {
          otherGenderOfflineCount++;
        } else {
          unassignedOfflineCount++;
        }
      });

      return {
        scope,
        canSeeBoth: false,
        otherGender,
        totalOnlineCount,
        visibleOnline,
        momOnline: visibleOnline.filter(u => u.isMom),
        maleOnline: scope === 'male' ? visibleOnline.filter(u => !u.isMom) : [],
        femaleOnline: scope === 'female' ? visibleOnline.filter(u => !u.isMom) : [],
        unassignedOnline: [],
        otherGenderOnlineCount,
        unassignedOnlineCount,
        visibleOffline,
        otherGenderOfflineCount,
        unassignedOfflineCount
      };
    }

    // Member hasn't picked a Majlis yet: show only Mom & self by name, everyone else as count
    const visibleOnline = onlineWithMeta.filter(u => u.name === me || u.isMom);
    const visibleOffline = rawOffline.filter(m => m.isMom);
    return {
      scope: '',
      canSeeBoth: false,
      otherGender: '',
      totalOnlineCount,
      visibleOnline,
      momOnline: visibleOnline.filter(u => u.isMom),
      maleOnline: [],
      femaleOnline: [],
      unassignedOnline: [],
      otherGenderOnlineCount: 0,
      unassignedOnlineCount: Math.max(0, totalOnlineCount - visibleOnline.length),
      visibleOffline,
      otherGenderOfflineCount: 0,
      unassignedOfflineCount: Math.max(0, rawOffline.length - visibleOffline.length)
    };
  }

  function isCleanMemberName(name) {
    const s = String(name || '').trim().replace(/\s+/g, ' ');
    if (s.length < 2 || s.length > 24) return false;
    // Allow Arabic letters, Latin letters, digits, spaces, and Arabic diacritics — block decorative symbols & emojis
    return /^[\u0621-\u064A\u064B-\u065F\u0670a-zA-Z0-9\s]+$/.test(s) && /[\u0621-\u064Aa-zA-Z]/.test(s);
  }

  function hasWeirdSymbolsInName(name) {
    const s = String(name || '').trim();
    if (!s) return false;
    return !isCleanMemberName(s);
  }

  function getPendingNameRequests() {
    const map = getMemberProfilesMap();
    const out = [];
    Object.entries(map).forEach(([rawName, p]) => {
      if (p && p.pendingName && String(p.pendingName).trim()) {
        out.push({
          rawName,
          currentDisplay: (p.displayName && String(p.displayName).trim()) || rawName,
          pendingName: String(p.pendingName).trim(),
          pendingAt: p.pendingAt || '',
          gender: p.gender || ''
        });
      }
    });
    return out.sort((a, b) => new Date(b.pendingAt || 0).getTime() - new Date(a.pendingAt || 0).getTime());
  }

  function getUnreadNotifCount() {
    const seenAt = getNotifSeenAt();
    const readSet = getReadNotifIds();
    const prefs = getNotifPrefs();
    return buildActivityFeed()
      .filter(i => isNotifEnabledForItem(i, prefs) && isNotifUnread(i, seenAt, readSet))
      .length;
  }

  function isAudioUrl(url) {
    const u = String(url || '').trim();
    if (!u) return false;
    return u.includes('/audio/') || /\.(m4a|mp3|ogg|wav|aac|opus)(\?|$)/i.test(u) || /^data:audio\//i.test(u);
  }

  function isVideoUrl(url) {
    const u = String(url || '').trim();
    if (!u || isAudioUrl(u)) return false;
    return /\.(mp4|mov|webm|m4v|ogv|3gp)(\?|$)/i.test(u) || /^data:video\//i.test(u) || u.includes('/videos/');
  }

  function renderMediaHtml(url, alt = '', imgClass = 'feed-photo', extraStyle = '') {
    const u = String(url || '').trim();
    if (!u) return '';
    if (isAudioUrl(u)) {
      return `<div class="feed-audio-wrap"><audio class="feed-audio" src="${esc(u)}" controls playsinline preload="none"></audio></div>`;
    }
    if (isVideoUrl(u)) {
      return `<video class="feed-video" src="${esc(u)}" controls playsinline preload="none"${extraStyle ? ` style="${extraStyle}"` : ''}></video>`;
    }
    return `<img src="${esc(u)}" alt="${esc(alt)}" class="${imgClass}"${extraStyle ? ` style="${extraStyle}"` : ''} loading="lazy" decoding="async" onclick="if(window.DarUI&&DarUI.openPhotoLightbox)DarUI.openPhotoLightbox(this.src,this.alt)" />`;
  }

  return {
    state,
    esc,
    num,
    formatMoney,
    formatDateAr,
    formatDateTimeAr,
    formatRelativeAr,
    isPrimaryAdmin,
    isAdmin,
    isDeputyAdmin,
    isStaff,
    isMomAccount,
    isMomViewMode,
    canCreateMomRequest,
    canCloseMomRequest,
    canCreateQatta,
    canManageMemberProfiles,
    canManageDailyPhotos,
    getRoleBadgeLabel,
    encodeMomDetails,
    parseMomRequest,
    encodeMemoryBody,
    parseMemory,
    canEditMemory,
    getVisibleMemories,
    PRESET_BLESSINGS,
    DEFAULT_CELEBRATION,
    getNewsV40Mode,
    isNewsV40EnabledForUser,
    getCelebrationsList,
    getCelebrationById,
    getCelebrationConfig,
    getVisibleCelebrations,
    getVisibleCelebration,
    canPostInMajlis,
    canCommentOnMemory,
    canDeleteMemory,
    formatDurationLabelAr,
    formatRemainingTimeAr,
    getSetting,
    getCoordinatorName,
    canManageGames,
    getQattaParticipants,
    getMemberShare,
    isParticipantInQatta,
    canManageQatta,
    getVisibleQattat,
    getQattaPayments,
    getMemberPaymentStatus,
    getMemberBadges,
    buildActivityFeed,
    getNotifSeenAt,
    markNotifsSeen,
    getNotifPrefs,
    saveNotifPrefs,
    getReadNotifIds,
    markNotifRead,
    getReadMemoryIds,
    markMemoryRead,
    markAllVisibleMemoriesRead,
    isMemoryUnread,
    getUnreadMemoriesCount,
    isNotifEnabledForItem,
    isNotifUnread,
    getUnreadNotifCount,
    getMemberProfilesMap,
    getMemberProfile,
    displayName,
    getMemberGender,
    getMemberMajlisScope,
    canAccessMajlis,
    getMajlisLabel,
    isHiddenTestAccount,
    formatOnlineCountAr,
    getOnlinePrivacyView,
    isCleanMemberName,
    hasWeirdSymbolsInName,
    getPendingNameRequests,
    saveSession,
    loadSession,
    saveCache,
    loadCache,
    getSupabaseConfig,
    setSupabaseConfig,
    loadExtraLocal,
    saveExtraLocal,
    compressImage,
    isAudioUrl,
    isVideoUrl,
    renderMediaHtml
  };
})();
