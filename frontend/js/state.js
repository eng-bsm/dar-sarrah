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

  function isAdmin(user = state.currentUser) {
    if (!user) return false;
    return user.role === 'أدمن' || user.name === 'بسام';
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
    return isAdmin() || state.currentUser.name === getCoordinatorName();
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

  function compressImage(file, maxDim = 960, quality = 0.8) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w > h) { h = Math.round((h * maxDim) / w); w = maxDim; }
            else { w = Math.round((w * maxDim) / h); h = maxDim; }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const mime = file.type === 'image/png' && maxDim <= 420 ? 'image/png' : 'image/jpeg';
          const dataUrl = canvas.toDataURL(mime, quality);
          resolve({ dataUrl, mime });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  return {
    state,
    esc,
    num,
    formatMoney,
    formatDateAr,
    formatDateTimeAr,
    isAdmin,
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
    saveSession,
    loadSession,
    saveCache,
    loadCache,
    getSupabaseConfig,
    setSupabaseConfig,
    loadExtraLocal,
    saveExtraLocal,
    compressImage
  };
})();
