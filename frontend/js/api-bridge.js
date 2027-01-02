/**
 * دار سَرَّة — Dual-Engine API Bridge
 * Engine 1 (Primary): Supabase Realtime (Postgres + Storage + Realtime WebSockets + Edge Function)
 * Engine 2 (Instant Fallback): Live Google Apps Script + Synchronized Local Family Store
 */
window.DarAPI = (function () {
  let sbClient = null;
  let realtimeChannel = null;

  function initEngine() {
    const cfg = DarState.getSupabaseConfig();
    if (cfg && cfg.url && cfg.anonKey && window.supabase && window.supabase.createClient) {
      sbClient = window.supabase.createClient(cfg.url, cfg.anonKey);
      DarState.state.engine = 'supabase';
      return 'supabase';
    }
    sbClient = null;
    DarState.state.engine = 'gas';
    return 'gas';
  }

  function isSupabase() {
    return DarState.state.engine === 'supabase' && Boolean(sbClient);
  }

  // ================= GAS Helpers =================
  async function gasGet(params) {
    const payload = Object.assign({}, params || {});
    if (DarState.state.currentUser && DarState.state.currentUser.token) {
      payload.sessionToken = DarState.state.currentUser.token;
    }
    const qs = new URLSearchParams(payload).toString();
    const res = await fetch(window.DAR_CONFIG.GAS_API_URL + '?' + qs, { method: 'GET', redirect: 'follow' });
    return JSON.parse(await res.text());
  }

  async function gasPost(body) {
    const payload = Object.assign({}, body || {});
    if (DarState.state.currentUser && DarState.state.currentUser.token) {
      payload.sessionToken = DarState.state.currentUser.token;
    }
    const res = await fetch(window.DAR_CONFIG.GAS_API_URL, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    return JSON.parse(await res.text());
  }

  // ================= Normalization Helpers =================
  function normalizeGasData(res) {
    const extra = DarState.loadExtraLocal();
    const members = (res.members || [])
      .filter(m => String(m['الاسم'] || '').trim() && String(m['الاسم']).trim() !== '.')
      .map(m => ({
        id: m.ID || m['الاسم'],
        name: String(m['الاسم'] || '').trim(),
        role: String(m['الدور'] || 'عضو').trim(),
        category: String(m['الفئة'] || 'أساسي').trim(),
        phone: String(m['رقم_الجوال'] || '').trim()
      }));

    const gasQattat = (res.qattat || []).map(q => ({
      code: String(q.ID || '').trim(),
      title: String(q['اسم_القطة'] || '').trim(),
      amount: DarState.num(q['المبلغ']),
      type: String(q['النوع'] || 'غير مجدولة').trim(),
      status: String(q['الحالة'] || 'مغلقة').trim(),
      date: String(q['التاريخ'] || '').trim(),
      createdBy: 'بسام',
      ownerPaymentInfo: '',
      participants: String(q['المشاركون'] || '').trim()
        ? String(q['المشاركون']).split(',').map(s => s.trim()).filter(Boolean)
        : window.DAR_CONFIG.CORE_MEMBERS.slice(),
      customShares: {},
      momRequestId: null
    }));

    const mergedQattat = gasQattat.concat(extra.privateQattat || []);

    const payments = (res.payments || []).map(p => ({
      id: p.ID,
      qattaCode: String(p['رقم_القطة'] || '').trim(),
      memberName: String(p['اسم_العضو'] || '').trim(),
      amount: DarState.num(p['المبلغ']),
      channel: String(p['قناة_الدفع'] || '').trim(),
      receiptUrl: String(p['رابط_الإيصال'] || '').trim(),
      status: String(p['الحالة'] || 'معتمد').trim(),
      paidAt: String(p['التاريخ'] || '').trim()
    }));

    const games = (res.games || []).map(g => ({
      game: String(g['اللعبة'] || '').trim(),
      memberName: String(g['اسم_العضو'] || '').trim(),
      score: DarState.num(g['السكور']),
      details: String(g['التفاصيل'] || '').trim(),
      date: String(g['التاريخ'] || '').trim()
    }));

    const settings = Object.assign({}, window.DAR_CONFIG.DEFAULTS, res.settings || {}, extra.localSettings || {});
    let tahadiRoom = extra.gameRooms.tahadi || { status: 'idle', state: {} };
    if (settings['تحدي_الدار_الجلسة']) {
      try {
        const parsed = JSON.parse(settings['تحدي_الدار_الجلسة']);
        if (parsed && parsed.active) {
          tahadiRoom = { status: 'playing', hostName: settings['منسق_الالعاب'] || 'بسام', state: parsed };
        }
      } catch (e) {}
    }

    return {
      members,
      qattat: mergedQattat,
      payments,
      games,
      momRequests: extra.momRequests || [],
      memories: extra.memories || [],
      gatherings: extra.gatherings || [],
      polls: extra.polls || [],
      gameRooms: {
        tahadi: tahadiRoom,
        salfa: extra.gameRooms.salfa || { status: 'idle', state: {} },
        insan: extra.gameRooms.insan || { status: 'idle', state: {} }
      },
      settings
    };
  }

  // ================= Auth =================
  async function login(name, pin) {
    initEngine();
    if (isSupabase()) {
      let loginName = String(name || '').trim();
      // Allow signing in with either original name OR approved display name!
      try {
        const { data: profRow } = await sbClient
          .from('app_settings')
          .select('value')
          .eq('key', 'ملفات_الأعضاء')
          .maybeSingle();
        if (profRow && profRow.value) {
          const map = JSON.parse(profRow.value) || {};
          const lower = loginName.toLowerCase();
          const matchedRaw = Object.keys(map).find(raw => {
            const dn = map[raw] && map[raw].displayName ? String(map[raw].displayName).trim() : '';
            return dn && dn.toLowerCase() === lower;
          });
          if (matchedRaw) loginName = matchedRaw;
        }
      } catch (e) {}

      const { data, error } = await sbClient.rpc('dar_login', { p_name: loginName, p_pin: pin });
      if (error) throw new Error(error.message);
      if (!data || !data.ok) throw new Error((data && data.error) || 'الاسم أو الرمز السري غير صحيح');
      return { member: data.member, token: '' };
    }
    const res = await gasPost({ action: 'login', name, pin });
    if (!res || (!res.ok && res.status !== 'ok' && !res.member && !res.user)) {
      throw new Error((res && (res.error || res.message)) || 'الاسم أو الرمز السري غير صحيح');
    }
    const m = res.member || res.user;
    return {
      member: {
        id: m.ID || m['الاسم'],
        name: m['الاسم'] || name,
        role: m['الدور'] || (name === 'بسام' ? 'أدمن' : 'عضو'),
        category: m['الفئة'] || 'أساسي',
        phone: m['رقم_الجوال'] || '',
        token: res.sessionToken || ''
      }
    };
  }

  async function register(name, pin, phone) {
    initEngine();
    if (isSupabase()) {
      const { data, error } = await sbClient.rpc('dar_register', { p_name: name, p_pin: pin, p_phone: phone || '' });
      if (error) throw new Error(error.message);
      if (!data || !data.ok) throw new Error((data && data.error) || 'تعذر التسجيل');
      return { member: data.member };
    }
    const res = await gasPost({ action: 'register', name, pin, phone });
    if (!res || (!res.ok && res.status !== 'ok' && !res.member && !res.user)) {
      throw new Error((res && (res.error || res.message)) || 'تعذر التسجيل');
    }
    const m = res.member || res.user;
    return {
      member: {
        id: m.ID || m['الاسم'],
        name: m['الاسم'] || name,
        role: m['الدور'] || 'عضو',
        category: m['الفئة'] || 'مشارك',
        phone: m['رقم_الجوال'] || phone || '',
        token: res.sessionToken || ''
      }
    };
  }

  // ================= Full Dashboard Load =================
  async function loadAll() {
    initEngine();
    if (isSupabase()) {
      const [
        memRes, qRes, payRes, momRes, memryRes, gathRes, pollRes, scoreRes, roomRes, setRes
      ] = await Promise.all([
        sbClient.from('members_public').select('*').order('id'),
        sbClient.from('qattat').select('*').order('id', { ascending: true }),
        sbClient.from('payments').select('*').order('id', { ascending: true }),
        sbClient.from('mom_requests').select('*').order('created_at', { ascending: false }),
        sbClient.from('memories').select('*').order('created_at', { ascending: false }),
        sbClient.from('gatherings').select('*').order('event_datetime', { ascending: true }),
        sbClient.from('polls').select('*').order('created_at', { ascending: false }),
        sbClient.from('game_scores').select('*'),
        sbClient.from('game_rooms').select('*'),
        sbClient.from('app_settings').select('*').not('key', 'like', 'stat_%').not('key', 'like', 'aiqa_%')
      ]);

      const settings = Object.assign({}, window.DAR_CONFIG.DEFAULTS);
      (setRes.data || []).forEach(r => { settings[r.key] = r.value; });

      const rooms = { tahadi: { status: 'idle', state: {} }, salfa: { status: 'idle', state: {} }, insan: { status: 'idle', state: {} } };
      (roomRes.data || []).forEach(r => {
        rooms[r.room_key] = { status: r.status, hostName: r.host_name, state: r.state || {} };
      });

      DarState.state.data = {
        members: (memRes.data || []).map(m => ({ id: m.id, name: m.name, role: m.role, category: m.category, phone: m.phone || '', avatarEmoji: m.avatar_emoji || '' })),
        qattat: (qRes.data || []).map(q => ({
          id: q.id,
          code: q.code,
          title: q.title,
          amount: DarState.num(q.amount),
          type: q.type,
          status: q.status,
          date: q.qatta_date,
          createdBy: q.created_by_name,
          ownerPaymentInfo: q.owner_payment_info || '',
          participants: Array.isArray(q.participants) ? q.participants : [],
          customShares: q.custom_shares || {},
          momRequestId: q.mom_request_id
        })),
        payments: (payRes.data || []).map(p => ({
          id: p.id,
          qattaCode: p.qatta_code,
          memberName: p.member_name,
          amount: DarState.num(p.amount),
          channel: p.channel,
          receiptUrl: p.receipt_url || '',
          status: p.status,
          paidAt: p.paid_at
        })),
        momRequests: (momRes.data || []).map(r => DarState.parseMomRequest({
          id: r.id,
          title: r.title,
          details: r.details || '',
          category: r.category,
          priority: r.priority,
          status: r.status,
          createdByName: r.created_by_name,
          claimedByName: r.claimed_by_name || '',
          hasQatta: Boolean(r.has_qatta),
          linkedQattaCode: r.linked_qatta_code || '',
          createdAt: r.created_at
        })),
        memories: (memryRes.data || []).map(m => DarState.parseMemory({
          id: m.id,
          kind: m.kind,
          title: m.title,
          body: m.body || '',
          eventDate: m.event_date,
          isAnnual: Boolean(m.is_annual),
          imageUrl: m.image_url || '',
          authorName: m.author_name,
          reactions: m.reactions || {},
          comments: Array.isArray(m.comments) ? m.comments : [],
          createdAt: m.created_at
        })),
        gatherings: (gathRes.data || []).map(g => ({
          id: g.id,
          title: g.title,
          location: g.location,
          eventDatetime: g.event_datetime,
          notes: g.notes || '',
          rsvps: g.rsvps || {},
          hospitality: Array.isArray(g.hospitality) ? g.hospitality : [],
          isActive: Boolean(g.is_active),
          createdByName: g.created_by_name
        })),
        polls: (pollRes.data || []).map(p => ({
          id: p.id,
          question: p.question,
          options: Array.isArray(p.options) ? p.options : [],
          votes: p.votes || {},
          isActive: Boolean(p.is_active),
          createdByName: p.created_by_name
        })),
        games: (scoreRes.data || []).map(s => ({
          game: s.game_key,
          memberName: s.member_name,
          score: DarState.num(s.score),
          details: s.details || '',
          date: s.updated_at
        })),
        gameRooms: rooms,
        settings
      };
      DarState.saveCache();
      return DarState.state.data;
    }

    // Fallback: Live Google Apps Script + Extra Local Store
    const viewer = DarState.state.currentUser ? DarState.state.currentUser.name : '';
    const res = await gasGet({ action: 'getData', viewerName: viewer });
    if (res && res.authenticated === false && DarState.state.currentUser) {
      throw Object.assign(new Error('انتهت الجلسة، يرجى تسجيل الدخول'), { authRequired: true });
    }
    DarState.state.data = normalizeGasData(res || {});
    DarState.saveCache();
    return DarState.state.data;
  }

  // ================= Client Mode Detection (Installed App vs Browser Link) =================
  function getClientInfo() {
    const isStandalone = Boolean(
      (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      (typeof window !== 'undefined' && window.navigator && window.navigator.standalone === true)
    );
    const ua = (typeof navigator !== 'undefined' && navigator.userAgent) ? navigator.userAgent : '';
    const platform = /iPad|iPhone|iPod/i.test(ua) ? 'ios' : /Android/i.test(ua) ? 'android' : 'desktop';
    return { isStandalone, mode: isStandalone ? 'app' : 'web', platform };
  }

  // ================= Supabase Realtime Subscription + Live Online Presence =================
  function parsePresenceList(ch) {
    if (!ch || !ch.presenceState) return [];
    const raw = ch.presenceState() || {};
    const byName = new Map();
    Object.values(raw).forEach(entries => {
      (entries || []).forEach(p => {
        const name = String(p.name || '').trim();
        if (!name) return;
        const prev = byName.get(name);
        if (!prev || (p.onlineAt && (!prev.onlineAt || p.onlineAt > prev.onlineAt))) {
          byName.set(name, {
            name,
            role: p.role || 'عضو',
            isMom: Boolean(p.isMom),
            isAdmin: Boolean(p.isAdmin),
            tab: p.tab || 'home',
            clientMode: p.clientMode || 'web',
            platform: p.platform || 'desktop',
            onlineAt: p.onlineAt || new Date().toISOString()
          });
        }
      });
    });
    return Array.from(byName.values()).sort((a, b) => {
      if (a.isMom !== b.isMom) return a.isMom ? -1 : 1;
      if (a.isAdmin !== b.isAdmin) return a.isAdmin ? -1 : 1;
      return a.name.localeCompare(b.name, 'ar');
    });
  }

  function buildPresencePayload(tabOverride) {
    const user = DarState.state.currentUser;
    if (!user || !user.name) return null;
    const ci = getClientInfo();
    return {
      name: user.name,
      role: user.role || 'عضو',
      isMom: DarState.isMomAccount(user),
      isAdmin: DarState.isAdmin(user),
      tab: tabOverride || DarState.state.activeTab || 'home',
      clientMode: ci.mode,
      platform: ci.platform,
      onlineAt: new Date().toISOString()
    };
  }

  function subscribeRealtime(onChange, onPresenceChange) {
    if (!isSupabase() || realtimeChannel) return;
    const user = DarState.state.currentUser;
    const key = user && user.name ? user.name : 'guest_' + Math.random().toString(36).slice(2, 7);
    const tables = ['qattat', 'payments', 'mom_requests', 'memories', 'gatherings', 'polls', 'game_scores', 'game_rooms', 'app_settings'];
    let ch = sbClient.channel('dar-sarrah-live', { config: { presence: { key } } });

    tables.forEach(t => {
      ch = ch.on('postgres_changes', { event: '*', schema: 'public', table: t }, payload => {
        if (typeof onChange === 'function') onChange(t, payload);
      });
    });

    ch = ch.on('presence', { event: 'sync' }, () => {
      const list = parsePresenceList(ch);
      DarState.state.onlineUsers = list;
      if (typeof onPresenceChange === 'function') onPresenceChange(list);
    });

    realtimeChannel = ch.subscribe(async status => {
      if (status === 'SUBSCRIBED') {
        const p = buildPresencePayload();
        if (p) {
          try { await ch.track(p); } catch (e) {}
        }
      }
    });
  }

  async function updatePresenceTab(tab) {
    if (!realtimeChannel || !isSupabase()) return;
    const p = buildPresencePayload(tab);
    if (!p) return;
    try { await realtimeChannel.track(p); } catch (e) {}
  }

  function unsubscribeRealtime() {
    if (sbClient && realtimeChannel) {
      try { realtimeChannel.untrack(); } catch (e) {}
      sbClient.removeChannel(realtimeChannel);
      realtimeChannel = null;
    }
    DarState.state.onlineUsers = [];
  }

  // ================= Storage Upload (Compressed Image & Direct Video) =================
  const MAX_VIDEO_BYTES = 20 * 1024 * 1024; // 20 MB cap to keep Supabase cached egress lean
  const STORAGE_CACHE_CONTROL = '31536000'; // 1 year immutable cache (filenames include Date.now())

  async function uploadMedia(dataUrl, folder, fileName) {
    const cleanUrl = (dataUrl && typeof dataUrl === 'object' && dataUrl.dataUrl) ? dataUrl.dataUrl : String(dataUrl || '');
    if (!cleanUrl || !cleanUrl.startsWith('data:')) {
      throw new Error('تعذر تجهيز الصورة للرفع — يرجى اختيار الصورة مرة أخرى');
    }
    if (isSupabase()) {
      const res = await fetch(cleanUrl);
      const blob = await res.blob();
      const contentType = blob.type || 'image/jpeg';
      let safeName = String(fileName || 'image.jpg');
      if (contentType === 'image/webp') {
        safeName = /\.(jpe?g|png|webp)$/i.test(safeName) ? safeName.replace(/\.(jpe?g|png|webp)$/i, '.webp') : `${safeName}.webp`;
      }
      const path = `${folder}/${Date.now()}_${safeName}`;
      const { error } = await sbClient.storage.from('dar-sarrah-media').upload(path, blob, {
        contentType,
        cacheControl: STORAGE_CACHE_CONTROL,
        upsert: true
      });
      if (error) throw new Error(error.message);
      const { data } = sbClient.storage.from('dar-sarrah-media').getPublicUrl(path);
      return data.publicUrl;
    }
    return cleanUrl; // Stored locally / forwarded to GAS for logo & receipts
  }

  async function uploadMediaFile(file, folder, prefix = 'video') {
    if (!file) throw new Error('لم يتم اختيار ملف');
    if (file.size > MAX_VIDEO_BYTES) {
      throw new Error('حجم الفيديو أكبر من 20 ميقابايت (الحد الأقصى للرفع) — استخدم «تصوير فيديو مباشر» داخل المنصة لأنه يضغط الفيديو تلقائياً!');
    }
    if (!isSupabase()) {
      throw new Error('رفع الفيديو يتطلب الاتصال بقاعدة البيانات المباشرة');
    }
    const nameExt = (String(file.name || '').split('.').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const mimeExt = String(file.type || '').includes('quicktime') ? 'mov'
      : String(file.type || '').includes('webm') ? 'webm'
      : 'mp4';
    const ext = ['mp4', 'mov', 'webm', 'm4v', '3gp'].includes(nameExt) ? nameExt : mimeExt;
    const path = `${folder}/videos/${Date.now()}_${prefix}.${ext}`;
    const { error } = await sbClient.storage.from('dar-sarrah-media').upload(path, file, {
      contentType: file.type || 'video/mp4',
      cacheControl: STORAGE_CACHE_CONTROL,
      upsert: true
    });
    if (error) throw new Error(error.message);
    const { data } = sbClient.storage.from('dar-sarrah-media').getPublicUrl(path);
    return data.publicUrl;
  }

  async function uploadAudioFile(file, folder, prefix = 'voice') {
    if (!file) throw new Error('لم يتم تسجيل صوت');
    const MAX_AUDIO_BYTES = 15 * 1024 * 1024;
    if (file.size > MAX_AUDIO_BYTES) {
      throw new Error('حجم المقطع الصوتي كبير جداً — يُفضل ألا يتجاوز 3 دقائق');
    }
    if (!isSupabase()) {
      // Fallback: data URL for offline/GAS mode
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('تعذر قراءة الملف الصوتي'));
        reader.readAsDataURL(file);
      });
    }
    const rawType = String(file.type || '').toLowerCase();
    const ext = rawType.includes('mp4') || rawType.includes('aac') || rawType.includes('m4a')
      ? 'm4a'
      : rawType.includes('ogg')
        ? 'ogg'
        : rawType.includes('wav')
          ? 'wav'
          : 'webm';
    const contentType = rawType || (ext === 'm4a' ? 'audio/mp4' : 'audio/webm');
    const path = `${folder}/audio/${Date.now()}_${prefix}.${ext}`;
    const { error } = await sbClient.storage.from('dar-sarrah-media').upload(path, file, {
      contentType,
      cacheControl: STORAGE_CACHE_CONTROL,
      upsert: true
    });
    if (error) throw new Error(error.message);
    const { data } = sbClient.storage.from('dar-sarrah-media').getPublicUrl(path);
    return data.publicUrl;
  }

  // ================= Qattat CRUD (Admin Only) =================
  async function createQatta({ title, amount, type, participants, customShares, ownerPaymentInfo, momRequestId }) {
    if (!DarState.canCreateQatta()) {
      throw new Error('إنشاء القطات مخصص للأدمن والمشرفين فقط');
    }
    const creator = DarState.state.currentUser ? DarState.state.currentUser.name : 'بسام';
    if (isSupabase()) {
      const existing = DarState.state.data.qattat || [];
      let maxNum = 18;
      existing.forEach(q => {
        const n = parseInt(String(q.code || '').replace(/[^\d]/g, ''), 10);
        if (!isNaN(n) && n > maxNum) maxNum = n;
      });
      const code = 'Q' + (maxNum + 1);
      const { error } = await sbClient.from('qattat').insert({
        code,
        title,
        amount,
        type,
        status: 'مفتوحة',
        created_by_name: creator,
        owner_payment_info: ownerPaymentInfo || '',
        participants,
        custom_shares: customShares || {},
        mom_request_id: momRequestId || null
      });
      if (error) throw new Error(error.message);
      if (momRequestId) {
        await sbClient.from('mom_requests').update({ has_qatta: true, linked_qatta_code: code, status: 'قيد التنفيذ' }).eq('id', momRequestId);
      }
      sendWebPush({
        title: `💳 قطّة جديدة: ${title}`,
        body: `فتحها ${DarState.displayName(creator)} بمبلغ ${DarState.formatMoney(amount)} ريال`,
        tab: 'qattat',
        excludeMember: creator,
        targetMembers: Array.isArray(participants) && participants.length ? participants : []
      });
      return { ok: true, code };
    }

    // GAS Mode: Admin creates on GAS; non-admin private Qatta saves cleanly in extra store (or GAS if open)
    if (DarState.isAdmin()) {
      const res = await gasPost({ action: 'createQatta', title, amount, type, participants });
      if (res && !res.ok && res.status !== 'ok') throw new Error(res.error || 'تعذر إنشاء القطة');
      if (momRequestId) {
        await linkMomRequestToQatta(momRequestId, res.id || 'Q');
      }
      return { ok: true, code: res.id };
    }
    const extra = DarState.loadExtraLocal();
    const code = 'PQ' + Date.now().toString().slice(-4);
    extra.privateQattat = extra.privateQattat || [];
    extra.privateQattat.push({
      code,
      title,
      amount,
      type,
      status: 'مفتوحة',
      date: new Date().toISOString().slice(0, 10),
      createdBy: creator,
      ownerPaymentInfo: ownerPaymentInfo || '',
      participants,
      customShares: customShares || {},
      momRequestId: momRequestId || null
    });
    DarState.saveExtraLocal(extra);
    if (momRequestId) await linkMomRequestToQatta(momRequestId, code);
    return { ok: true, code };
  }

  async function submitPayment({ qattaCode, memberName, amount, channel, receiptDataUrl, receiptMime, receiptName, directApprove = false }) {
    if (isSupabase()) {
      let receiptUrl = '';
      if (receiptDataUrl) {
        receiptUrl = await uploadMedia(receiptDataUrl, 'receipts', receiptName || 'receipt.jpg');
      }
      const status = directApprove ? 'معتمد' : 'قيد المراجعة';
      // Check existing pending row to update in-place on direct approve
      if (directApprove) {
        const existing = DarState.getQattaPayments(qattaCode).find(p => p.memberName === memberName && p.status === 'قيد المراجعة');
        if (existing) {
          await sbClient.from('payments').update({ status: 'معتمد' }).eq('id', existing.id);
          await checkAutoCloseSupabase(qattaCode);
          return { ok: true };
        }
      }
      const { error } = await sbClient.from('payments').insert({
        qatta_code: qattaCode,
        member_name: memberName,
        amount,
        channel,
        receipt_url: receiptUrl,
        status
      });
      if (error) {
        if (/unique|duplicate/i.test(error.message)) throw new Error('تم تسجيل دفعة لهذا العضو مسبقاً في هذه القطة');
        throw new Error(error.message);
      }
      if (directApprove) await checkAutoCloseSupabase(qattaCode);
      return { ok: true };
    }

    // GAS Mode
    if (directApprove) {
      const res = await gasPost({ action: 'manualMarkPaid', qattaId: qattaCode, memberName, amount, channel: channel || 'اعتماد مباشر (أدمن)' });
      if (res && !res.ok && res.status !== 'ok') throw new Error(res.error || 'تعذر اعتماد السداد');
      return res;
    }
    const res = await gasPost({
      action: 'uploadPayment',
      qattaId: qattaCode,
      memberName,
      amount,
      channel,
      receiptBase64: receiptDataUrl || '',
      receiptMime: receiptMime || 'image/jpeg',
      receiptName: receiptName || 'receipt.jpg'
    });
    if (res && !res.ok && res.status !== 'ok') throw new Error(res.error || 'تعذر رفع الإيصال');
    return res;
  }

  async function reviewPayment(paymentId, qattaCode, status) {
    if (isSupabase()) {
      const { error } = await sbClient.from('payments').update({ status }).eq('id', paymentId);
      if (error) throw new Error(error.message);
      if (status === 'معتمد' && qattaCode) await checkAutoCloseSupabase(qattaCode);
      return { ok: true };
    }
    const res = await gasPost({ action: 'reviewPayment', paymentId, status });
    if (res && !res.ok && res.status !== 'ok') throw new Error(res.error || 'تعذر تحديث الإيصال');
    return res;
  }

  async function checkAutoCloseSupabase(qattaCode) {
    const q = (DarState.state.data.qattat || []).find(x => x.code === qattaCode);
    if (!q) return;
    const parts = DarState.getQattaParticipants(q);
    const { data: pays } = await sbClient.from('payments').select('member_name,status').eq('qatta_code', qattaCode).eq('status', 'معتمد');
    const paidSet = new Set((pays || []).map(p => p.member_name));
    if (parts.length > 0 && parts.every(n => paidSet.has(n))) {
      await sbClient.from('qattat').update({ status: 'مغلقة' }).eq('code', qattaCode);
      if (q.momRequestId) {
        await sbClient.from('mom_requests').update({ status: 'تم التنفيذ' }).eq('id', q.momRequestId);
      }
    }
  }

  async function toggleQattaStatus(qattaCode, status) {
    if (isSupabase()) {
      const { error } = await sbClient.from('qattat').update({ status }).eq('code', qattaCode);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    return gasPost({ action: 'toggleQattaStatus', qattaId: qattaCode, status });
  }

  async function updateQatta(qattaCode, { title, amount, type, participants }) {
    if (!DarState.isAdmin()) throw new Error('تعديل القطة مخصص للأدمن فقط');
    if (isSupabase()) {
      const { error } = await sbClient
        .from('qattat')
        .update({ title, amount, type, participants })
        .eq('code', qattaCode);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    throw new Error('تعديل القطة يتطلب تفعيل Supabase');
  }

  async function deleteQatta(qattaCode) {
    if (!DarState.isAdmin()) {
      throw new Error('إلغاء وحذف القطة مخصص للأدمن فقط');
    }
    if (isSupabase()) {
      // Unlink any Mom request that pointed to this cancelled Qatta
      await sbClient
        .from('mom_requests')
        .update({ has_qatta: false, linked_qatta_code: '', status: 'مفتوح' })
        .eq('linked_qatta_code', qattaCode);
      const { error } = await sbClient.from('qattat').delete().eq('code', qattaCode);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    return gasPost({ action: 'deleteQatta', qattaId: qattaCode });
  }

  async function deleteMomRequest(id) {
    if (!DarState.canCreateMomRequest()) {
      throw new Error('إلغاء طلب الوالدة مخصص للأدمن أو الوالدة فقط');
    }
    if (isSupabase()) {
      const { error } = await sbClient.from('mom_requests').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    const extra = DarState.loadExtraLocal();
    extra.momRequests = (extra.momRequests || []).filter(r => String(r.id) !== String(id));
    DarState.saveExtraLocal(extra);
    return { ok: true };
  }

  // ================= Mom's Requests (طلبات الوالدة حفظها الله) =================
  async function addMomRequest({ title, details, kind = 'خفيف', durationHours = 24, category, priority, audioFile = null, audioDuration = 0 }) {
    if (!DarState.canCreateMomRequest()) {
      throw new Error('إنشاء طلبات الوالدة مخصص للوالدة (سَرَّة) والأدمن فقط');
    }
    const createdByName = DarState.state.currentUser.name;
    let audioUrl = '';
    if (audioFile) {
      audioUrl = await uploadAudioFile(audioFile, 'mom-requests', 'mom_req_voice');
    }
    const cleanKind = kind === 'قطة' ? 'قطة' : 'خفيف';
    const cleanHours = Math.max(1, Number(durationHours || 24));
    const finalCat = category || (cleanKind === 'قطة' ? 'يحتاج قطة' : 'طلب خفيف');
    const finalPriority = priority || (cleanHours <= 6 ? 'عاجل' : 'عادي');
    const encodedDetails = DarState.encodeMomDetails(details || '', {
      kind: cleanKind,
      durationHours: cleanHours,
      claimedAt: '',
      expiresAt: '',
      reopenedCount: 0,
      lastExpiredClaimer: '',
      reopenedAt: '',
      audioUrl,
      audioDuration: Number(audioDuration || 0)
    });

    if (isSupabase()) {
      const { error } = await sbClient.from('mom_requests').insert({
        title,
        details: encodedDetails,
        category: finalCat,
        priority: finalPriority,
        created_by_name: createdByName
      });
      if (error) throw new Error(error.message);
      sendWebPush({
        title: `💛 طلب جديد للوالدة: ${title}`,
        body: `أضافه ${DarState.displayName(createdByName)} — من سبق لبق 🌿`,
        tab: 'mom',
        excludeMember: createdByName
      });
      return { ok: true };
    }
    const extra = DarState.loadExtraLocal();
    extra.momRequests.unshift(DarState.parseMomRequest({
      id: Date.now(),
      title,
      details: encodedDetails,
      category: finalCat,
      priority: finalPriority,
      status: 'مفتوح',
      createdByName,
      claimedByName: '',
      hasQatta: false,
      linkedQattaCode: '',
      createdAt: new Date().toISOString()
    }));
    DarState.saveExtraLocal(extra);
    return { ok: true };
  }

  async function updateMomRequest(id, patch) {
    if (isSupabase()) {
      const mapped = {};
      if (patch.title !== undefined) mapped.title = patch.title;
      if (patch.category !== undefined) mapped.category = patch.category;
      if (patch.priority !== undefined) mapped.priority = patch.priority;
      if (patch.status !== undefined) mapped.status = patch.status;
      if (patch.claimedByName !== undefined) mapped.claimed_by_name = patch.claimedByName;
      if (patch.hasQatta !== undefined) mapped.has_qatta = patch.hasQatta;
      if (patch.linkedQattaCode !== undefined) mapped.linked_qatta_code = patch.linkedQattaCode;
      if (patch.details !== undefined) mapped.details = patch.details;
      const { error } = await sbClient.from('mom_requests').update(mapped).eq('id', id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    const extra = DarState.loadExtraLocal();
    extra.momRequests = (extra.momRequests || []).map(r => String(r.id) === String(id) ? DarState.parseMomRequest(Object.assign({}, r, patch)) : r);
    DarState.saveExtraLocal(extra);
    return { ok: true };
  }

  async function editMomRequestFull(id, { title, notes = '', kind, durationHours, status, claimedByName }) {
    if (!DarState.isStaff()) {
      throw new Error('تعديل تفاصيل وسجل الطلبات مخصص للأدمن والمشرفين فقط');
    }
    const req = (DarState.state.data.momRequests || []).map(DarState.parseMomRequest).find(r => String(r.id) === String(id));
    if (!req) throw new Error('الطلب غير موجود');

    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) throw new Error('يرجى إدخال نص الطلب');

    const cleanKind = kind === 'قطة' ? 'قطة' : 'خفيف';
    const cleanHours = Math.max(1, Number(durationHours || req.durationHours || 24));
    const cleanStatus = ['مفتوح', 'قيد التنفيذ', 'تم التنفيذ'].includes(status) ? status : req.status;
    let finalClaimer = String(claimedByName ?? req.claimedByName ?? '').trim();
    if (cleanStatus === 'مفتوح') {
      finalClaimer = '';
    }

    let claimedAt = req.claimedAt || '';
    let expiresAt = req.expiresAt || '';
    if (cleanStatus === 'مفتوح') {
      claimedAt = '';
      expiresAt = '';
    } else if (cleanStatus === 'قيد التنفيذ' && finalClaimer) {
      if (!claimedAt) claimedAt = new Date().toISOString();
      expiresAt = new Date(Date.now() + cleanHours * 3600000).toISOString();
    }

    const encodedDetails = DarState.encodeMomDetails(String(notes || '').trim(), {
      kind: cleanKind,
      durationHours: cleanHours,
      claimedAt,
      expiresAt,
      reopenedCount: Number(req.reopenedCount || 0),
      lastExpiredClaimer: req.lastExpiredClaimer || '',
      reopenedAt: req.reopenedAt || '',
      proofImageUrl: req.proofImageUrl || '',
      proofNote: req.proofNote || '',
      audioUrl: req.audioUrl || '',
      audioDuration: Number(req.audioDuration || 0),
      comments: Array.isArray(req.comments) ? req.comments : []
    });

    return updateMomRequest(id, {
      title: cleanTitle,
      category: cleanKind === 'قطة' ? 'يحتاج قطة' : 'طلب خفيف',
      priority: cleanHours <= 6 ? 'عاجل' : 'عادي',
      status: cleanStatus,
      claimedByName: finalClaimer,
      details: encodedDetails
    });
  }

  // من سبق لبق — حجز ذري آمن يمنع التضارب
  async function claimMomRequestAtomic(id) {
    const me = DarState.state.currentUser.name;
    const req = (DarState.state.data.momRequests || []).map(DarState.parseMomRequest).find(r => String(r.id) === String(id));
    if (!req) throw new Error('الطلب غير موجود');
    if (req.status === 'تم التنفيذ') throw new Error('تم إغلاق هذا الطلب بالفعل');

    const now = new Date();
    const durationHours = Math.max(1, Number(req.durationHours || 24));
    const expiresAt = new Date(now.getTime() + durationHours * 3600000).toISOString();
    const encodedDetails = DarState.encodeMomDetails(req.notes || '', {
      kind: req.kind || 'خفيف',
      durationHours,
      claimedAt: now.toISOString(),
      expiresAt,
      reopenedCount: Number(req.reopenedCount || 0),
      lastExpiredClaimer: req.lastExpiredClaimer || '',
      reopenedAt: req.reopenedAt || '',
      proofImageUrl: req.proofImageUrl || '',
      proofNote: req.proofNote || '',
      audioUrl: req.audioUrl || '',
      audioDuration: Number(req.audioDuration || 0),
      comments: Array.isArray(req.comments) ? req.comments : []
    });

    if (isSupabase()) {
      const { data, error } = await sbClient
        .from('mom_requests')
        .update({
          claimed_by_name: me,
          status: 'قيد التنفيذ',
          details: encodedDetails
        })
        .eq('id', id)
        .eq('claimed_by_name', '')
        .eq('status', 'مفتوح')
        .select();
      if (error) throw new Error(error.message);
      if (!data || data.length === 0) {
        return { ok: false, alreadyClaimed: true };
      }
      return { ok: true, expiresAt };
    }

    if (req.claimedByName) return { ok: false, alreadyClaimed: true };
    await updateMomRequest(id, { claimedByName: me, status: 'قيد التنفيذ', details: encodedDetails });
    return { ok: true, expiresAt };
  }

  async function releaseMomRequest(id, isExpired = false) {
    const req = (DarState.state.data.momRequests || []).map(DarState.parseMomRequest).find(r => String(r.id) === String(id));
    if (!req || !req.claimedByName) return { ok: false };

    const prevClaimer = req.claimedByName;
    const nowIso = new Date().toISOString();
    const encodedDetails = DarState.encodeMomDetails(req.notes || '', {
      kind: req.kind || 'خفيف',
      durationHours: Math.max(1, Number(req.durationHours || 24)),
      claimedAt: '',
      expiresAt: '',
      reopenedCount: Number(req.reopenedCount || 0) + (isExpired ? 1 : 0),
      lastExpiredClaimer: isExpired ? prevClaimer : (req.lastExpiredClaimer || ''),
      reopenedAt: isExpired ? nowIso : (req.reopenedAt || ''),
      proofImageUrl: req.proofImageUrl || '',
      proofNote: req.proofNote || '',
      audioUrl: req.audioUrl || '',
      audioDuration: Number(req.audioDuration || 0),
      comments: Array.isArray(req.comments) ? req.comments : []
    });

    if (isSupabase()) {
      const { data, error } = await sbClient
        .from('mom_requests')
        .update({
          claimed_by_name: '',
          status: 'مفتوح',
          details: encodedDetails
        })
        .eq('id', id)
        .eq('claimed_by_name', prevClaimer)
        .eq('status', 'قيد التنفيذ')
        .select();
      if (error) throw new Error(error.message);
      return { ok: Boolean(data && data.length > 0), prevClaimer, req };
    }

    await updateMomRequest(id, { claimedByName: '', status: 'مفتوح', details: encodedDetails });
    return { ok: true, prevClaimer, req };
  }

  async function addMomRequestUpdate(id, { text = '', imageDataUrl = '', mediaFile = null }) {
    const me = DarState.state.currentUser.name;
    const req = (DarState.state.data.momRequests || []).map(DarState.parseMomRequest).find(r => String(r.id) === String(id));
    if (!req) throw new Error('الطلب غير موجود');

    let imageUrl = '';
    if (mediaFile) {
      imageUrl = await uploadMediaFile(mediaFile, 'mom-requests', `mom_${id}`);
    } else if (imageDataUrl) {
      imageUrl = await uploadMedia(imageDataUrl, 'mom-requests', `mom_${id}.jpg`);
    }

    const comments = (Array.isArray(req.comments) ? req.comments : []).concat([{
      author: me,
      text: String(text || '').trim(),
      imageUrl,
      at: new Date().toISOString()
    }]);

    const isLead = me === req.claimedByName || DarState.isAdmin() || DarState.isMomAccount();
    const proofImageUrl = (imageUrl && isLead) ? imageUrl : (req.proofImageUrl || imageUrl || '');
    const proofNote = (imageUrl && isLead && text) ? String(text).trim() : (req.proofNote || (isLead && !req.proofNote ? String(text || '').trim() : ''));

    const encodedDetails = DarState.encodeMomDetails(req.notes || '', {
      kind: req.kind || 'خفيف',
      durationHours: Math.max(1, Number(req.durationHours || 24)),
      claimedAt: req.claimedAt || '',
      expiresAt: req.expiresAt || '',
      reopenedCount: Number(req.reopenedCount || 0),
      lastExpiredClaimer: req.lastExpiredClaimer || '',
      reopenedAt: req.reopenedAt || '',
      proofImageUrl,
      proofNote,
      audioUrl: req.audioUrl || '',
      audioDuration: Number(req.audioDuration || 0),
      comments
    });

    await updateMomRequest(id, { details: encodedDetails });
    return { ok: true, imageUrl };
  }

  async function checkAndReopenExpiredMomRequests() {
    const list = (DarState.state.data.momRequests || []).map(DarState.parseMomRequest);
    const nowMs = Date.now();
    const reopened = [];
    for (const r of list) {
      if (r.status === 'قيد التنفيذ' && !r.hasQatta && r.claimedByName && r.expiresAt) {
        const expMs = new Date(r.expiresAt).getTime();
        if (!isNaN(expMs) && expMs <= nowMs) {
          try {
            const res = await releaseMomRequest(r.id, true);
            if (res && res.ok) reopened.push(r);
          } catch (e) {}
        }
      }
    }
    return reopened;
  }

  async function completeMomRequest(id) {
    if (!DarState.canCloseMomRequest()) {
      throw new Error('إقفال الطلب مخصص للوالدة أو الأدمن فقط');
    }
    return updateMomRequest(id, { status: 'تم التنفيذ' });
  }

  async function linkMomRequestToQatta(reqId, qattaCode) {
    return updateMomRequest(reqId, { hasQatta: true, linkedQattaCode: qattaCode, status: 'قيد التنفيذ' });
  }

  // ================= Memories & Celebrations (مجالس وأخبار الدار) =================
  async function addMemory({ kind, title, body, eventDate, isAnnual, imageDataUrl, directImageUrl = '', mediaFile = null, audioFile = null, audioDuration = 0, majlis = 'all', skipPush = false }) {
    const cleanMajlis = ['all', 'male', 'female'].includes(majlis) ? majlis : 'all';
    if (!DarState.canPostInMajlis(cleanMajlis)) {
      throw new Error(cleanMajlis === 'all' ? 'النشر في ساحة الدار (العام) مخصص للأدمن والمشرفين فقط' : 'لا تملك صلاحية النشر في هذا المجلس');
    }
    const authorName = DarState.state.currentUser.name;
    let imageUrl = '';
    let extraAudioUrl = '';
    if (mediaFile) {
      imageUrl = await uploadMediaFile(mediaFile, 'memories', 'memory');
    } else if (directImageUrl) {
      imageUrl = String(directImageUrl);
    } else if (imageDataUrl) {
      imageUrl = await uploadMedia(imageDataUrl, 'memories', 'memory.jpg');
    }
    if (audioFile) {
      const uploadedAudio = await uploadAudioFile(audioFile, 'memories', 'mom_voice');
      if (!imageUrl) {
        imageUrl = uploadedAudio;
      } else {
        extraAudioUrl = uploadedAudio;
      }
    }
    const encodedBody = DarState.encodeMemoryBody(body || '', {
      majlis: cleanMajlis,
      pinned: false,
      audioUrl: extraAudioUrl,
      audioDuration: extraAudioUrl ? Number(audioDuration || 0) : 0
    });
    if (isSupabase()) {
      const { error } = await sbClient.from('memories').insert({
        kind, title, body: encodedBody, event_date: eventDate, is_annual: Boolean(isAnnual), image_url: imageUrl, author_name: authorName
      });
      if (error) throw new Error(error.message);
      if (!skipPush) {
        const majLabel = majlis === 'male' ? 'مجلس الرجال' : majlis === 'female' ? 'مجلس البنات' : 'ساحة الدار';
        sendWebPush({
          title: `📰 خبر جديد في ${majLabel}`,
          body: `${DarState.displayName(authorName)}: ${title}`,
          tab: 'news',
          excludeMember: authorName,
          targetMembers: getEligiblePushTargetsForMajlis(majlis)
        });
      }
      return { ok: true };
    }
    const extra = DarState.loadExtraLocal();
    extra.memories.unshift(DarState.parseMemory({
      id: Date.now(), kind, title, body: encodedBody, eventDate, isAnnual: Boolean(isAnnual), imageUrl, authorName,
      reactions: {}, comments: [], createdAt: new Date().toISOString()
    }));
    DarState.saveExtraLocal(extra);
    return { ok: true };
  }

  async function publishWeeklyChampionsPost({ weekKey, weekLabel, title, body, imageDataUrl, championMeta, forceManual = false }) {
    if (!weekKey) throw new Error('مفتاح الأسبوع غير صالح');
    if (forceManual && !DarState.isAdmin()) {
      throw new Error('النشر اليدوي لبوستر أبطال الأسبوع مخصص للأدمن فقط');
    }
    const lockKey = `weekly_crown_published_${weekKey}`;
    const todayStr = getSaudiDateKey(0);

    if (isSupabase()) {
      if (!forceManual) {
        // Atomic race-free claim: Postgres PK on app_settings.key guarantees ONLY ONE client wins on Friday morning!
        const claimVal = JSON.stringify({ status: 'publishing', weekKey, at: new Date().toISOString() });
        const { error: claimErr } = await sbClient.from('app_settings').insert({
          key: lockKey,
          value: claimVal,
          updated_at: new Date().toISOString()
        });
        if (claimErr) {
          // Unique violation (23505) or already exists -> already published/claimed by another member!
          return { ok: true, alreadyPublished: true };
        }
      }

      let imageUrl = '';
      if (imageDataUrl) {
        imageUrl = await uploadMedia(imageDataUrl, 'memories', `weekly_crown_${weekKey}.jpg`);
      }

      const encodedBody = DarState.encodeMemoryBody(body || '', {
        majlis: 'all',
        pinned: false,
        audioUrl: '',
        audioDuration: 0
      });

      const { data: inserted, error: insErr } = await sbClient
        .from('memories')
        .insert({
          kind: 'تتويج 🏆',
          title: title || `🏆 أبطال الأسبوع — ${weekLabel || weekKey}`,
          body: encodedBody,
          event_date: todayStr,
          is_annual: false,
          image_url: imageUrl,
          author_name: 'منصة دار سَرَّة'
        })
        .select('id')
        .maybeSingle();

      if (insErr) {
        // Release claim on unexpected insert error so auto-publish can retry cleanly
        if (!forceManual) {
          try { await sbClient.from('app_settings').delete().eq('key', lockKey); } catch (e) {}
        }
        throw new Error(insErr.message);
      }

      const postId = inserted && inserted.id ? inserted.id : null;
      const nowIso = new Date().toISOString();
      const publishedInfo = {
        published: true,
        weekKey,
        weekLabel: weekLabel || '',
        postId,
        publishedAt: nowIso,
        mode: forceManual ? 'manual' : 'auto'
      };
      const latestPayload = Object.assign({}, championMeta || {}, {
        weekKey,
        weekLabel: weekLabel || '',
        postId,
        imageUrl,
        publishedAt: nowIso
      });

      await saveSettings({
        [lockKey]: JSON.stringify(publishedInfo),
        weekly_crown_latest: JSON.stringify(latestPayload)
      });

      const topNames = Array.isArray(championMeta && championMeta.top3Names) ? championMeta.top3Names : [];
      const pushBody = topNames.length
        ? `🥇 ${topNames[0]}${topNames[1] ? ` • 🥈 ${topNames[1]}` : ''}${topNames[2] ? ` • 🥉 ${topNames[2]}` : ''} — ادخل بارك لهم وشوف البوستر! 🎉`
        : 'تم تتويج أبطال الأسبوع في دار سَرَّة — ادخل شوف البوستر وبارك لهم! 🎉';

      sendWebPush({
        title: '🏆 تتويج أبطال الأسبوع في دار سَرَّة!',
        body: pushBody,
        tab: 'news',
        targetMembers: getEligiblePushTargetsForMajlis('all')
      });

      return { ok: true, postId, imageUrl, latestPayload };
    }

    // Local/offline fallback
    const extra = DarState.loadExtraLocal();
    const postId = Date.now();
    const encodedBody = DarState.encodeMemoryBody(body || '', { majlis: 'all', pinned: false });
    extra.memories.unshift(DarState.parseMemory({
      id: postId, kind: 'تتويج 🏆', title, body: encodedBody, eventDate: todayStr, isAnnual: false,
      imageUrl: imageDataUrl || '', authorName: 'منصة دار سَرَّة', reactions: {}, comments: [], createdAt: new Date().toISOString()
    }));
    DarState.saveExtraLocal(extra);
    await saveSettings({
      [lockKey]: JSON.stringify({ published: true, weekKey, postId, publishedAt: new Date().toISOString() }),
      weekly_crown_latest: JSON.stringify(Object.assign({}, championMeta || {}, { weekKey, weekLabel, postId, publishedAt: new Date().toISOString() }))
    });
    return { ok: true, postId, imageUrl: imageDataUrl || '' };
  }

  async function updateWeeklyChampionsPosterImage(postId, weekKey, imageDataUrl) {
    if (!DarState.isAdmin()) throw new Error('تحديث البوستر مخصص للأدمن فقط');
    if (!postId || !imageDataUrl) throw new Error('بيانات البوستر غير مكتملة');
    const imageUrl = await uploadMedia(imageDataUrl, 'memories', `weekly_crown_${weekKey || 'fix'}.jpg`);
    if (isSupabase()) {
      const { error } = await sbClient.from('memories').update({ image_url: imageUrl }).eq('id', postId);
      if (error) throw new Error(error.message);
      try {
        const raw = DarState.state.data.settings && DarState.state.data.settings.weekly_crown_latest;
        if (raw) {
          const obj = JSON.parse(raw);
          if (obj && String(obj.postId) === String(postId)) {
            obj.imageUrl = imageUrl;
            await saveSettings({ weekly_crown_latest: JSON.stringify(obj) });
          }
        }
      } catch (e) {}
      return { ok: true, imageUrl };
    }
    return { ok: true, imageUrl };
  }

  async function toggleMemoryReaction(memoryId, emoji) {
    const user = DarState.state.currentUser.name;
    const mem = (DarState.state.data.memories || []).find(m => String(m.id) === String(memoryId));
    if (!mem) return;
    const reactions = Object.assign({}, mem.reactions || {});
    const list = Array.isArray(reactions[emoji]) ? reactions[emoji].slice() : [];
    const idx = list.indexOf(user);
    if (idx > -1) list.splice(idx, 1);
    else list.push(user);
    reactions[emoji] = list;
    mem.reactions = reactions;

    if (isSupabase()) {
      await sbClient.from('memories').update({ reactions }).eq('id', memoryId);
      return;
    }
    const extra = DarState.loadExtraLocal();
    extra.memories = (extra.memories || []).map(m => String(m.id) === String(memoryId) ? Object.assign({}, m, { reactions }) : m);
    DarState.saveExtraLocal(extra);
  }

  async function addMemoryComment(memoryId, text, opts = {}) {
    const user = DarState.state.currentUser.name;
    const mem = (DarState.state.data.memories || []).find(m => String(m.id) === String(memoryId));
    if (!mem) return;
    if (!DarState.canCommentOnMemory(mem)) {
      throw new Error('التعليقات مخصصة لمجلس الرجال ومجلس البنات كلٌ على حدة');
    }
    let audioUrl = '';
    if (opts && opts.audioFile) {
      audioUrl = await uploadAudioFile(opts.audioFile, 'memories', `cmt_${memoryId}`);
    }
    const entry = {
      author: user,
      text: String(text || '').trim(),
      at: new Date().toISOString()
    };
    if (audioUrl) {
      entry.audioUrl = audioUrl;
      entry.audioDuration = Number(opts.audioDuration || 0);
    }
    if ((opts && opts.isMomVoice) || DarState.isMomAccount()) {
      entry.isMom = true;
    }
    if (opts && opts.replyTo && opts.replyTo.author) {
      entry.replyTo = {
        author: String(opts.replyTo.author),
        displayName: String(opts.replyTo.displayName || DarState.displayName(opts.replyTo.author)),
        snippet: String(opts.replyTo.snippet || '').slice(0, 60)
      };
    }
    const comments = (mem.comments || []).concat([entry]);
    mem.comments = comments;
    if (isSupabase()) {
      const { error } = await sbClient.from('memories').update({ comments }).eq('id', memoryId);
      if (error) throw new Error(error.message);
      try {
        const targets = new Set();
        const eligible = new Set(getEligiblePushTargetsForMajlis(mem.majlis || 'all'));
        if (mem.authorName && mem.authorName !== user) targets.add(mem.authorName);
        if (entry.replyTo && entry.replyTo.author && entry.replyTo.author !== user) targets.add(entry.replyTo.author);
        const allMembers = (DarState.state.data && DarState.state.data.members) || [];
        allMembers.forEach(m => {
          if (!m || !m.name || m.name === user) return;
          const dn = DarState.displayName(m.name);
          if ((entry.text.includes('@' + m.name) || (dn && entry.text.includes('@' + dn))) && (!eligible.size || eligible.has(m.name))) {
            targets.add(m.name);
          }
        });
        const filteredTargets = Array.from(targets).filter(n => !eligible.size || eligible.has(n));
        if (filteredTargets.length) {
          const isReply = Boolean(entry.replyTo && entry.replyTo.author);
          sendWebPush({
            title: isReply ? `↩️ رد جديد من ${DarState.displayName(user)}` : `💬 تعليق جديد من ${DarState.displayName(user)}`,
            body: entry.text ? entry.text.slice(0, 90) : (entry.audioUrl ? '🎙️ رسالة صوتية جديدة' : `على «${mem.title}»`),
            tab: 'news',
            excludeMember: user,
            targetMembers: filteredTargets
          });
        }
      } catch (e) {}
      return;
    }
    const extra = DarState.loadExtraLocal();
    extra.memories = (extra.memories || []).map(m => String(m.id) === String(memoryId) ? Object.assign({}, m, { comments }) : m);
    DarState.saveExtraLocal(extra);
  }

  async function updateMemoryMeta(memoryId, { majlis, pinned }) {
    if (!DarState.isStaff()) throw new Error('تعديل أو تثبيت المنشورات مخصص للأدمن والمشرفين فقط');
    const mem = (DarState.state.data.memories || []).map(DarState.parseMemory).find(m => String(m.id) === String(memoryId));
    if (!mem) throw new Error('المنشور غير موجود');
    const nextMajlis = ['all', 'male', 'female'].includes(majlis) ? majlis : mem.majlis;
    const nextPinned = pinned !== undefined ? Boolean(pinned) : Boolean(mem.pinned);
    const encodedBody = DarState.encodeMemoryBody(mem.body || '', {
      majlis: nextMajlis,
      pinned: nextPinned,
      audioUrl: mem.audioUrl || '',
      audioDuration: Number(mem.audioDuration || 0)
    });
    if (isSupabase()) {
      const { error } = await sbClient.from('memories').update({ body: encodedBody }).eq('id', memoryId);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    const extra = DarState.loadExtraLocal();
    extra.memories = (extra.memories || []).map(m => String(m.id) === String(memoryId) ? DarState.parseMemory(Object.assign({}, m, { body: encodedBody })) : m);
    DarState.saveExtraLocal(extra);
    return { ok: true };
  }

  async function deleteMemory(memoryId) {
    const mem = (DarState.state.data.memories || []).map(DarState.parseMemory).find(m => String(m.id) === String(memoryId));
    if (!mem) throw new Error('المنشور غير موجود');
    if (!DarState.canDeleteMemory(mem)) throw new Error('لا تملك صلاحية حذف هذا المنشور');
    if (isSupabase()) {
      const { error } = await sbClient.from('memories').delete().eq('id', memoryId);
      if (error) throw new Error(error.message);
      DarState.state.data.memories = (DarState.state.data.memories || []).filter(m => String(m.id) !== String(memoryId));
      return { ok: true };
    }
    const extra = DarState.loadExtraLocal();
    extra.memories = (extra.memories || []).filter(m => String(m.id) !== String(memoryId));
    DarState.saveExtraLocal(extra);
    return { ok: true };
  }

  async function updateMemory(memoryId, { title, body, kind, eventDate, isAnnual, imageUrl }) {
    const mem = (DarState.state.data.memories || []).map(DarState.parseMemory).find(m => String(m.id) === String(memoryId));
    if (!mem) throw new Error('المنشور غير موجود');
    if (!DarState.canEditMemory(mem)) throw new Error('تعديل المنشور متاح للناشر أو الأدمن فقط');

    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) throw new Error('يرجى كتابة عنوان المنشور');

    const encodedBody = DarState.encodeMemoryBody(body !== undefined ? body : (mem.body || ''), {
      majlis: mem.majlis || 'all',
      pinned: Boolean(mem.pinned),
      audioUrl: mem.audioUrl || '',
      audioDuration: Number(mem.audioDuration || 0),
      editedAt: new Date().toISOString()
    });
    const nextKind = kind || mem.kind || 'ذكريات';
    const nextDate = eventDate || mem.eventDate || new Date().toISOString().slice(0, 10);
    const nextAnnual = isAnnual !== undefined ? Boolean(isAnnual) : Boolean(mem.isAnnual);
    const nextImage = imageUrl !== undefined ? String(imageUrl || '') : String(mem.imageUrl || '');

    if (isSupabase()) {
      const { error } = await sbClient.from('memories').update({
        title: cleanTitle,
        body: encodedBody,
        kind: nextKind,
        event_date: nextDate,
        is_annual: nextAnnual,
        image_url: nextImage
      }).eq('id', memoryId);
      if (error) throw new Error(error.message);
    }

    const applyPatch = m => String(m.id) === String(memoryId)
      ? DarState.parseMemory(Object.assign({}, m, {
        title: cleanTitle,
        body: encodedBody,
        kind: nextKind,
        eventDate: nextDate,
        isAnnual: nextAnnual,
        imageUrl: nextImage
      }))
      : m;
    DarState.state.data.memories = (DarState.state.data.memories || []).map(applyPatch);
    if (!isSupabase()) {
      const extra = DarState.loadExtraLocal();
      extra.memories = (extra.memories || []).map(applyPatch);
      DarState.saveExtraLocal(extra);
    }
    return { ok: true };
  }

  async function toggleCommentLike(memoryId, commentIdx) {
    const me = DarState.state.currentUser ? DarState.state.currentUser.name : '';
    if (!me) throw new Error('يرجى تسجيل الدخول أولاً');
    const mem = (DarState.state.data.memories || []).find(m => String(m.id) === String(memoryId));
    if (!mem) throw new Error('المنشور غير موجود');
    const idx = Number(commentIdx);
    const baseComments = Array.isArray(mem.comments) ? mem.comments.slice() : [];
    if (!Number.isInteger(idx) || idx < 0 || idx >= baseComments.length) {
      throw new Error('التعليق غير موجود');
    }
    const target = Object.assign({}, baseComments[idx]);
    const likes = Array.isArray(target.likes) ? target.likes.slice() : [];
    const pos = likes.indexOf(me);
    let liked = false;
    if (pos >= 0) {
      likes.splice(pos, 1);
    } else {
      likes.push(me);
      liked = true;
      target.likedAt = new Date().toISOString();
    }
    target.likes = likes;
    baseComments[idx] = target;
    mem.comments = baseComments;

    if (isSupabase()) {
      const { error } = await sbClient.from('memories').update({ comments: baseComments }).eq('id', memoryId);
      if (error) throw new Error(error.message);
      return { ok: true, liked, count: likes.length };
    }
    const extra = DarState.loadExtraLocal();
    extra.memories = (extra.memories || []).map(m => String(m.id) === String(memoryId) ? Object.assign({}, m, { comments: baseComments }) : m);
    DarState.saveExtraLocal(extra);
    return { ok: true, liked, count: likes.length };
  }

  async function savePushSubscription(sub) {
    if (!isSupabase() || !sub || !DarState.state.currentUser) return { ok: false };
    try {
      const json = typeof sub.toJSON === 'function' ? sub.toJSON() : sub;
      const endpoint = String(json.endpoint || '');
      if (!endpoint) return { ok: false };
      const { error } = await sbClient.from('push_subscriptions').upsert({
        member_name: DarState.state.currentUser.name,
        endpoint,
        p256dh: (json.keys && json.keys.p256dh) || '',
        auth: (json.keys && json.keys.auth) || '',
        user_agent: navigator.userAgent.slice(0, 180),
        updated_at: new Date().toISOString()
      }, { onConflict: 'endpoint' });
      if (error) return { ok: false, error: error.message };
      return { ok: true };
    } catch (e) {
      return { ok: false };
    }
  }

  function getEligiblePushTargetsForMajlis(majlis = 'all') {
    const clean = String(majlis || 'all');
    if (clean !== 'male' && clean !== 'female') return [];
    const members = (DarState.state.data && DarState.state.data.members) || [];
    const targets = [];
    members.forEach(m => {
      if (!m || !m.name) return;
      const scope = DarState.getMemberMajlisScope ? DarState.getMemberMajlisScope(m.name) : '';
      const prof = DarState.getMemberProfile ? DarState.getMemberProfile(m.name) : {};
      if (scope === 'both' || prof.gender === clean || DarState.isPrimaryAdmin(m) || DarState.isMomAccount(m)) {
        targets.push(m.name);
      }
    });
    return targets;
  }

  async function sendWebPush({ title, body, tab = 'home', excludeMember = '', targetMembers = [] } = {}) {
    try {
      const cfg = DarState.getSupabaseConfig ? DarState.getSupabaseConfig() : null;
      if (!cfg || !cfg.url || !cfg.anonKey || !isSupabase()) return { ok: false, error: 'supabase_offline' };
      const slug = (window.DAR_CONFIG && window.DAR_CONFIG.PUSH_FUNCTION_SLUG) || 'swift-action';
      const endpoint = `${String(cfg.url).replace(/\/+$/, '')}/functions/v1/${slug}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': cfg.anonKey,
          'Authorization': `Bearer ${cfg.anonKey}`
        },
        body: JSON.stringify({
          title: String(title || 'دار سَرَّة 🌿'),
          body: String(body || 'لديك مستجد جديد في دار سَرَّة'),
          tab: String(tab || 'home'),
          excludeMember: String(excludeMember || ''),
          targetMembers: Array.isArray(targetMembers) ? targetMembers : []
        })
      });
      if (!res.ok) return { ok: false, status: res.status, error: `HTTP ${res.status}` };
      return await res.json().catch(() => ({ ok: true }));
    } catch (e) {
      return { ok: false, error: String(e && e.message || e) };
    }
  }

  // ================= v40/v41 Preview Mode & Multi-Celebrations Countdown (مناسبات الدار) =================
  async function readFreshCelebrationsFromCloud() {
    if (isSupabase()) {
      try {
        const { data } = await sbClient.from('app_settings').select('value').eq('key', 'مناسبة_مميزة').maybeSingle();
        if (data && data.value) {
          DarState.state.data.settings['مناسبة_مميزة'] = data.value;
        }
      } catch (e) {}
    }
    return DarState.getCelebrationsList();
  }

  async function persistCelebrationsList(items) {
    const cleanItems = Array.isArray(items) ? items : [];
    const val = JSON.stringify({ items: cleanItems });
    DarState.state.data.settings['مناسبة_مميزة'] = val;
    if (isSupabase()) {
      const { error } = await sbClient.from('app_settings').upsert({
        key: 'مناسبة_مميزة',
        value: val,
        updated_at: new Date().toISOString()
      });
      if (error) throw new Error(error.message);
      return cleanItems;
    }
    const extra = DarState.loadExtraLocal();
    extra.localSettings = Object.assign({}, extra.localSettings || {}, { 'مناسبة_مميزة': val });
    DarState.saveExtraLocal(extra);
    return cleanItems;
  }

  async function setNewsV40Mode(mode) {
    if (!DarState.isPrimaryAdmin()) throw new Error('تبديل وضع التحديث مخصص لبسّام (الأدمن الرئيسي) فقط');
    const cleanMode = ['admin_only', 'live', 'off'].includes(mode) ? mode : 'admin_only';
    await saveSettings({ 'وضع_تحديث_الأخبار_v40': cleanMode });
    // Keep all non-hidden celebrations in sync when toggling preview vs live
    const list = await readFreshCelebrationsFromCloud();
    let changed = false;
    const nextList = list.map(cel => {
      if (cleanMode === 'live' && cel.visibility === 'admin_only') {
        changed = true;
        return Object.assign({}, cel, { visibility: 'all' });
      }
      if (cleanMode === 'admin_only' && cel.visibility === 'all') {
        changed = true;
        return Object.assign({}, cel, { visibility: 'admin_only' });
      }
      return cel;
    });
    if (changed) await persistCelebrationsList(nextList);
    return { ok: true, mode: cleanMode };
  }

  async function saveCelebrationConfig(patch = {}, celId = '') {
    if (!DarState.isStaff()) throw new Error('تعديل بطاقات المناسبات مخصص للأدمن والمشرفين فقط');
    const list = await readFreshCelebrationsFromCloud();
    const targetId = celId || patch.id || '';
    const existingIdx = targetId ? list.findIndex(c => String(c.id) === String(targetId)) : -1;
    const isNew = targetId === '__new__' || (existingIdx === -1 && Boolean(patch.isNew));
    const cur = !isNew && existingIdx > -1
      ? list[existingIdx]
      : (!isNew && !targetId && list[0] ? list[0] : {
          id: 'cel_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
          enabled: true,
          visibility: DarState.getNewsV40Mode() === 'live' ? 'all' : 'admin_only',
          theme: 'emerald',
          badge: 'مناسبة عائلية ✨',
          title: 'مناسبة جديدة في دار سَرَّة',
          subtitle: '',
          targetDate: new Date(Date.now() + 30 * 86400000).toISOString(),
          dateConfirmed: false,
          location: '',
          imageUrl: '',
          blessings: [],
          guestbook: []
        });

    let imageUrl = patch.imageUrl !== undefined ? patch.imageUrl : cur.imageUrl;
    if (patch.imageDataUrl) {
      try {
        imageUrl = await uploadMedia(patch.imageDataUrl, 'celebrations');
      } catch (e) {
        imageUrl = patch.imageDataUrl;
      }
    }

    let portraitUrl = patch.portraitUrl !== undefined ? patch.portraitUrl : (cur.portraitUrl || '');
    if (patch.portraitDataUrl) {
      try {
        portraitUrl = await uploadMedia(patch.portraitDataUrl, 'celebrations');
      } catch (e) {
        portraitUrl = patch.portraitDataUrl;
      }
    }

    const next = Object.assign({}, cur, {
      enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : cur.enabled,
      visibility: ['admin_only', 'all', 'hidden'].includes(patch.visibility) ? patch.visibility : cur.visibility,
      theme: ['royal', 'emerald', 'gold'].includes(patch.theme) ? patch.theme : (cur.theme || 'royal'),
      badge: patch.badge !== undefined ? String(patch.badge).trim() || cur.badge : cur.badge,
      title: patch.title !== undefined ? String(patch.title).trim() || cur.title : cur.title,
      subtitle: patch.subtitle !== undefined ? String(patch.subtitle).trim() : cur.subtitle,
      targetDate: patch.targetDate !== undefined ? String(patch.targetDate).trim() : cur.targetDate,
      dateConfirmed: patch.dateConfirmed !== undefined ? Boolean(patch.dateConfirmed) : cur.dateConfirmed,
      location: patch.location !== undefined ? String(patch.location).trim() : cur.location,
      imageUrl: imageUrl !== undefined ? imageUrl : cur.imageUrl,
      portraitUrl: portraitUrl || '',
      portraitLabel: patch.portraitLabel !== undefined ? String(patch.portraitLabel).trim() : (cur.portraitLabel || ''),
      portraitStyle: ['medallion', 'side'].includes(patch.portraitStyle) ? patch.portraitStyle : (cur.portraitStyle || 'medallion'),
      portraitPosY: patch.portraitPosY !== undefined ? Math.max(0, Math.min(100, Number(patch.portraitPosY))) : (cur.portraitPosY ?? 20),
      portraitZoom: patch.portraitZoom !== undefined ? Math.max(100, Math.min(170, Number(patch.portraitZoom))) : (cur.portraitZoom ?? 100),
      titleFont: ['ruqaa', 'amiri', 'kufi', 'modern'].includes(patch.titleFont) ? patch.titleFont : (cur.titleFont || 'ruqaa')
    });

    const nextList = list.slice();
    if (isNew) {
      nextList.push(next);
    } else if (existingIdx > -1) {
      nextList[existingIdx] = next;
    } else if (!targetId && nextList.length > 0) {
      nextList[0] = next;
    } else {
      nextList.push(next);
    }
    await persistCelebrationsList(nextList);
    return next;
  }

  async function deleteCelebrationItem(celId) {
    if (!DarState.isStaff()) throw new Error('حذف المناسبات مخصص للأدمن والمشرفين فقط');
    const list = await readFreshCelebrationsFromCloud();
    const nextList = list.filter(c => String(c.id) !== String(celId));
    await persistCelebrationsList(nextList);
    return nextList;
  }

  async function toggleCelebrationBlessing(celId = '') {
    const me = DarState.state.currentUser ? DarState.state.currentUser.name : '';
    if (!me) throw new Error('يرجى تسجيل الدخول أولاً');
    const list = await readFreshCelebrationsFromCloud();
    const idx = celId ? list.findIndex(c => String(c.id) === String(celId)) : 0;
    if (idx < 0 || !list[idx]) throw new Error('المناسبة غير موجودة');
    const cur = Object.assign({}, list[idx]);
    const bList = Array.isArray(cur.blessings) ? cur.blessings.slice() : [];
    const pos = bList.indexOf(me);
    const added = pos === -1;
    if (added) bList.push(me);
    else bList.splice(pos, 1);
    cur.blessings = bList;
    list[idx] = cur;
    await persistCelebrationsList(list);
    return { added, count: bList.length, blessings: bList };
  }

  async function addCelebrationWish(text, celId = '') {
    const me = DarState.state.currentUser ? DarState.state.currentUser.name : '';
    const clean = String(text || '').trim();
    if (!me || !clean) throw new Error('اكتب دعوة أو تهنئة أولاً');
    const list = await readFreshCelebrationsFromCloud();
    const idx = celId ? list.findIndex(c => String(c.id) === String(celId)) : 0;
    if (idx < 0 || !list[idx]) throw new Error('المناسبة غير موجودة');
    const cur = Object.assign({}, list[idx]);
    const book = Array.isArray(cur.guestbook) ? cur.guestbook.slice() : [];
    book.unshift({
      id: 'w_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      author: me,
      text: clean.slice(0, 260),
      at: new Date().toISOString()
    });
    cur.guestbook = book.slice(0, 150);
    list[idx] = cur;
    await persistCelebrationsList(list);
    return cur.guestbook;
  }

  async function deleteCelebrationWish(wishId, celId = '') {
    const me = DarState.state.currentUser ? DarState.state.currentUser.name : '';
    const list = await readFreshCelebrationsFromCloud();
    const idx = celId ? list.findIndex(c => String(c.id) === String(celId)) : 0;
    if (idx < 0 || !list[idx]) return [];
    const cur = Object.assign({}, list[idx]);
    const book = Array.isArray(cur.guestbook) ? cur.guestbook : [];
    const target = book.find(w => w.id === wishId);
    if (!target) return book;
    if (!DarState.isStaff() && target.author !== me) {
      throw new Error('لا تملك صلاحية حذف هذه التهنئة');
    }
    cur.guestbook = book.filter(w => w.id !== wishId);
    list[idx] = cur;
    await persistCelebrationsList(list);
    return cur.guestbook;
  }

  // ================= Gatherings & Hospitality (الجمعة القادمة والضيافة) =================
  async function updateGathering(gatheringId, patch) {
    if (isSupabase()) {
      const mapped = {};
      if (patch.rsvps !== undefined) mapped.rsvps = patch.rsvps;
      if (patch.hospitality !== undefined) mapped.hospitality = patch.hospitality;
      if (patch.title !== undefined) mapped.title = patch.title;
      if (patch.location !== undefined) mapped.location = patch.location;
      if (patch.eventDatetime !== undefined) mapped.event_datetime = patch.eventDatetime;
      if (patch.notes !== undefined) mapped.notes = patch.notes;
      await sbClient.from('gatherings').update(mapped).eq('id', gatheringId);
      return;
    }
    const extra = DarState.loadExtraLocal();
    extra.gatherings = (extra.gatherings || []).map(g => String(g.id) === String(gatheringId) ? Object.assign({}, g, patch) : g);
    DarState.saveExtraLocal(extra);
  }

  async function createGathering({ title, location, eventDatetime, notes, items }) {
    const hospitality = (items || ['القهوة والتمر', 'الحلى', 'العشاء']).map((item, idx) => ({ id: 'h' + (idx + 1), item, claimedBy: '' }));
    const rsvps = { [DarState.state.currentUser.name]: 'yes' };
    if (isSupabase()) {
      await sbClient.from('gatherings').update({ is_active: false }).eq('is_active', true);
      await sbClient.from('gatherings').insert({
        title, location, event_datetime: eventDatetime, notes, rsvps, hospitality, is_active: true, created_by_name: DarState.state.currentUser.name
      });
      return;
    }
    const extra = DarState.loadExtraLocal();
    extra.gatherings.forEach(g => { g.isActive = false; });
    extra.gatherings.unshift({ id: Date.now(), title, location, eventDatetime, notes, rsvps, hospitality, isActive: true, createdByName: DarState.state.currentUser.name });
    DarState.saveExtraLocal(extra);
  }

  // ================= Daily Polls (تصويت اليوم السريع) =================
  async function votePoll(pollId, optionId) {
    const user = DarState.state.currentUser.name;
    const poll = (DarState.state.data.polls || []).find(p => String(p.id) === String(pollId));
    if (!poll) return;
    const votes = Object.assign({}, poll.votes || {}, { [user]: optionId });
    poll.votes = votes;
    if (isSupabase()) {
      await sbClient.from('polls').update({ votes }).eq('id', pollId);
      return;
    }
    const extra = DarState.loadExtraLocal();
    extra.polls = (extra.polls || []).map(p => String(p.id) === String(pollId) ? Object.assign({}, p, { votes }) : p);
    DarState.saveExtraLocal(extra);
  }

  async function createPoll(question, optionsLabels) {
    const options = optionsLabels.filter(Boolean).map((lbl, i) => ({ id: 'o' + (i + 1), label: lbl.trim() }));
    if (isSupabase()) {
      await sbClient.from('polls').update({ is_active: false }).eq('is_active', true);
      await sbClient.from('polls').insert({ question, options, votes: {}, is_active: true, created_by_name: DarState.state.currentUser.name });
      return;
    }
    const extra = DarState.loadExtraLocal();
    extra.polls.forEach(p => { p.isActive = false; });
    extra.polls.unshift({ id: Date.now(), question, options, votes: {}, isActive: true, createdByName: DarState.state.currentUser.name });
    DarState.saveExtraLocal(extra);
  }

  // ================= Games & Realtime Rooms =================
  const CUMULATIVE_GAMES = new Set([
    'الكلمة اليومية',
    'بازل اليوم',
    'روابط الدار',
    'تحدي 60 ثانية',
    'ذاكرة اليوم',
    'تحدي الدار',
    'إنسان حيوان نبات',
    'التحدي المجهول'
  ]);

  const DAILY_GAME_META = {
    'الكلمة اليومية': { id: 'wordle', max: 600 },
    'بازل اليوم': { id: 'puzzle', max: 1000 },
    'روابط الدار': { id: 'connections', max: 1000 },
    'تحدي 60 ثانية': { id: 'sprint', max: 1050 },
    'ذاكرة اليوم': { id: 'memory', max: 1000 }
  };

  function hasCompletedDailyInCloud(gameId, memberNameOverride = '', dateKeyOverride = '') {
    const name = String(memberNameOverride || (DarState.state.currentUser && DarState.state.currentUser.name) || '').trim();
    if (!name || !gameId) return false;
    const targetDate = String(dateKeyOverride || '').trim() || getSaudiDateKey(0);
    // 1) Check dedicated cloud daily lock
    try {
      const raw = DarState.state.data.settings[`daily_done_${targetDate}_${name}`];
      if (raw) {
        const obj = JSON.parse(raw);
        if (obj && obj[gameId]) return true;
      }
    } catch (e) {}
    // 2) Check synced per-game streak date
    try {
      const st = getMemberStreaks(name);
      if (st && st.games && st.games[gameId] && st.games[gameId].lastDate === targetDate) return true;
    } catch (e) {}
    return false;
  }

  function getSaudiFridayWeekKey(offsetWeeks = 0, dateStrOverride = '') {
    const todayStr = String(dateStrOverride || '').trim() || getSaudiDateKey(0);
    const [y, m, d] = todayStr.split('-').map(Number);
    const utcMs = Date.UTC(y, m - 1, d);
    const dow = new Date(utcMs).getUTCDay(); // 0=Sun..5=Fri, 6=Sat
    const daysSinceFriday = (dow + 2) % 7; // Fri=0, Sat=1, Sun=2..Thu=6
    const fridayMs = utcMs - daysSinceFriday * 86400000 + (Number(offsetWeeks || 0) * 7 * 86400000);
    const thursdayMs = fridayMs + 6 * 86400000;
    const fridayStr = new Date(fridayMs).toISOString().slice(0, 10);
    const thursdayStr = new Date(thursdayMs).toISOString().slice(0, 10);
    const arMonths = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    const fd = new Date(fridayMs);
    const td = new Date(thursdayMs);
    const labelAr = fd.getUTCMonth() === td.getUTCMonth()
      ? `${fd.getUTCDate()} – ${td.getUTCDate()} ${arMonths[td.getUTCMonth()]}`
      : `${fd.getUTCDate()} ${arMonths[fd.getUTCMonth()]} – ${td.getUTCDate()} ${arMonths[td.getUTCMonth()]}`;
    return {
      weekKey: `w_${fridayStr}`,
      startDate: fridayStr,
      endDate: thursdayStr,
      labelAr,
      daysElapsed: offsetWeeks === 0 ? (daysSinceFriday + 1) : 7,
      daysLeft: Math.max(0, 7 - daysSinceFriday)
    };
  }

  function getWeekDateKeys(offsetWeeks = 0, dateStrOverride = '') {
    const wk = getSaudiFridayWeekKey(offsetWeeks, dateStrOverride);
    const [y, m, d] = wk.startDate.split('-').map(Number);
    const baseMs = Date.UTC(y, m - 1, d);
    const keys = [];
    for (let i = 0; i < 7; i++) {
      keys.push(new Date(baseMs + i * 86400000).toISOString().slice(0, 10));
    }
    return keys;
  }

  function getMemberWeeklyGamePlays(memberName, gameKey, offsetWeeks = 0) {
    const cleanName = String(memberName || '').trim();
    if (!cleanName || !gameKey) return 0;
    const wk = getSaudiFridayWeekKey(offsetWeeks);
    const dailyCfg = DAILY_GAME_META[gameKey] || null;
    if (dailyCfg) {
      const settings = (DarState.state.data && DarState.state.data.settings) || {};
      const weekDates = getWeekDateKeys(offsetWeeks);
      let lockCount = 0;
      for (let i = 0; i < weekDates.length; i++) {
        const raw = settings[`daily_done_${weekDates[i]}_${cleanName}`];
        if (!raw) continue;
        try {
          const obj = JSON.parse(raw);
          if (obj && Number(obj[dailyCfg.id] || 0) > 0) lockCount++;
        } catch (e) {}
      }
      if (lockCount > 0) return Math.min(7, lockCount);
    }
    const dbKey = `${wk.weekKey}::${gameKey}`;
    const row = (DarState.state.data.games || []).find(g => g.game === dbKey && g.memberName === cleanName);
    if (!row || DarState.num(row.score) <= 0) return 0;
    const parsed = parseScoreDetails(row.details);
    const rawCount = parsed.playsCount > 0 ? parsed.playsCount : 1;
    return dailyCfg ? Math.min(7, rawCount) : rawCount;
  }

  function getSaudiDateKeyFromIso(isoStr) {
    if (!isoStr) return '';
    try {
      const dt = new Date(isoStr);
      if (Number.isNaN(dt.getTime())) return '';
      const ksa = new Date(dt.getTime() + 3 * 3600000);
      return ksa.toISOString().slice(0, 10);
    } catch (e) {
      return '';
    }
  }

  function getDailyScoresForDate(gameKey, dateStrOverride = '') {
    const targetDate = String(dateStrOverride || '').trim() || getSaudiDateKey(0);
    const todayDbKey = `d_${targetDate}::${gameKey}`;
    const games = (DarState.state.data && DarState.state.data.games) || [];
    const byMember = new Map();

    // 1) Dedicated per-day score rows (saved with exact score + clean detail)
    games.forEach(g => {
      if (g.game === todayDbKey && DarState.num(g.score) > 0 && g.memberName) {
        const cleanDetail = parseScoreDetails(g.details).cleanDetail;
        byMember.set(g.memberName, {
          game: todayDbKey,
          memberName: g.memberName,
          score: DarState.num(g.score),
          details: cleanDetail,
          date: g.date || ''
        });
      }
    });

    // 2) Seamless backfill from cloud daily_done_YYYY-MM-DD_* locks (already populated for today!)
    const dailyCfg = DAILY_GAME_META[gameKey] || null;
    if (dailyCfg) {
      const settings = (DarState.state.data && DarState.state.data.settings) || {};
      const prefix = `daily_done_${targetDate}_`;
      const wkKey = getSaudiFridayWeekKey(0, targetDate).weekKey;
      const weeklyDbKey = `${wkKey}::${gameKey}`;

      Object.keys(settings).forEach(k => {
        if (!k.startsWith(prefix)) return;
        const memberName = k.slice(prefix.length).trim();
        if (!memberName || byMember.has(memberName)) return;
        try {
          const obj = JSON.parse(settings[k]);
          const sc = Number((obj && obj[dailyCfg.id]) || 0);
          if (sc > 0) {
            // Reuse today's clean detail from weekly row if it was updated on the same Saudi date
            let detail = 'أنهى تحدي اليوم ✓';
            const wRow = games.find(g => g.game === weeklyDbKey && g.memberName === memberName);
            if (wRow && getSaudiDateKeyFromIso(wRow.date) === targetDate) {
              const cd = parseScoreDetails(wRow.details).cleanDetail;
              if (cd) detail = cd;
            }
            byMember.set(memberName, {
              game: todayDbKey,
              memberName,
              score: sc,
              details: detail,
              date: (wRow && wRow.date) || ''
            });
          }
        } catch (e) {}
      });
    }

    return Array.from(byMember.values())
      .sort((a, b) => DarState.num(b.score) - DarState.num(a.score));
  }

  function formatPlaysAr(count, short = false) {
    const n = Math.max(0, Math.floor(Number(count) || 0));
    if (n <= 0) return '';
    if (short) {
      if (n === 1) return 'جولة';
      if (n === 2) return 'جولتين';
      return n <= 10 ? `${n} جولات` : `${n} جولة`;
    }
    if (n === 1) return 'من جولة واحدة';
    if (n === 2) return 'من جولتين';
    return n <= 10 ? `من ${n} جولات` : `من ${n} جولة`;
  }

  function parseScoreDetails(detailsStr) {
    const raw = String(detailsStr || '').trim();
    if (!raw) return { cleanDetail: '', playsCount: 0, playsLabel: '', playsShort: '' };
    const re = /(?:\s*•\s*)?من\s+(?:(جولة\s+واحدة)|(جولتين)|([0-9\u0660-\u0669]+)\s+(?:جولات|جولة))\s*$/;
    const m = raw.match(re);
    let playsCount = 0;
    let cleanDetail = raw;
    if (m) {
      if (m[1]) playsCount = 1;
      else if (m[2]) playsCount = 2;
      else if (m[3]) {
        const ascii = m[3].replace(/[\u0660-\u0669]/g, ch => String(ch.charCodeAt(0) - 0x0660));
        playsCount = Math.max(0, parseInt(ascii, 10) || 0);
      }
      cleanDetail = raw.slice(0, m.index).trim();
    }
    return {
      cleanDetail,
      playsCount,
      playsLabel: formatPlaysAr(playsCount, false),
      playsShort: formatPlaysAr(playsCount, true)
    };
  }

  async function upsertSingleGameScore(dbGameKey, memberName, earned, details, isCumulative) {
    let prevScore = 0;
    let prevDetails = '';
    const localExisting = (DarState.state.data.games || []).find(g => g.game === dbGameKey && g.memberName === memberName);
    if (localExisting) {
      prevScore = DarState.num(localExisting.score);
      prevDetails = String(localExisting.details || '');
    }
    try {
      const { data: remoteRow } = await sbClient
        .from('game_scores')
        .select('score,details')
        .eq('game_key', dbGameKey)
        .eq('member_name', memberName)
        .maybeSingle();
      if (remoteRow && remoteRow.score !== undefined) {
        prevScore = DarState.num(remoteRow.score);
        prevDetails = String(remoteRow.details || '');
      }
    } catch (e) {}

    const nextScore = isCumulative ? (prevScore + earned) : Math.max(earned, prevScore);
    const cleanInputDetail = parseScoreDetails(details).cleanDetail;
    let finalDetails = cleanInputDetail;

    if (isCumulative) {
      const prevParsed = parseScoreDetails(prevDetails);
      const prevPlays = prevParsed.playsCount > 0 ? prevParsed.playsCount : (prevScore > 0 ? 1 : 0);
      const nextPlays = prevPlays + 1;
      const playsLabel = formatPlaysAr(nextPlays, false);
      finalDetails = cleanInputDetail ? `${cleanInputDetail} • ${playsLabel}` : playsLabel;
    } else if (earned < prevScore && prevDetails) {
      finalDetails = prevDetails;
    }

    const nowIso = new Date().toISOString();
    await sbClient.from('game_scores').upsert({
      game_key: dbGameKey,
      member_name: memberName,
      score: nextScore,
      details: finalDetails,
      updated_at: nowIso
    }, { onConflict: 'game_key,member_name' });

    // Immediate in-memory sync so podiums & leaderboards refresh with 0ms delay!
    if (!Array.isArray(DarState.state.data.games)) DarState.state.data.games = [];
    const idx = DarState.state.data.games.findIndex(g => g.game === dbGameKey && g.memberName === memberName);
    const syncedEntry = {
      game: dbGameKey,
      memberName,
      score: nextScore,
      details: finalDetails,
      date: nowIso
    };
    if (idx > -1) DarState.state.data.games[idx] = syncedEntry;
    else DarState.state.data.games.push(syncedEntry);

    return nextScore;
  }

  async function saveGameScoreForMember(gameKey, memberName, score, details = '', opts = {}) {
    const cleanName = String(memberName || '').trim();
    const dailyCfg = DAILY_GAME_META[gameKey] || null;
    let earned = Math.max(0, DarState.num(score));
    if (dailyCfg) earned = Math.min(earned, dailyCfg.max);
    if (!cleanName || earned <= 0) return { ok: false };
    const isCumulative = CUMULATIVE_GAMES.has(gameKey);
    const dateOverride = String((opts && opts.dateOverride) || '').trim();

    if (isSupabase()) {
      const targetDate = dateOverride || getSaudiDateKey(0);
      // STRICT CLOUD ONCE-PER-DAY LOCK for all 5 Daily Challenges (supports yesterday catch-up dateOverride!)
      if (dailyCfg) {
        const lockKey = `daily_done_${targetDate}_${cleanName}`;
        let lockObj = {};
        try {
          const { data: lockRow } = await sbClient
            .from('app_settings')
            .select('value')
            .eq('key', lockKey)
            .maybeSingle();
          if (lockRow && lockRow.value) lockObj = JSON.parse(lockRow.value) || {};
        } catch (e) {}

        if (lockObj[dailyCfg.id]) {
          DarState.state.data.settings[lockKey] = JSON.stringify(lockObj);
          return { ok: false, alreadyCountedToday: true };
        }

        lockObj[dailyCfg.id] = earned;
        const lockVal = JSON.stringify(lockObj);
        DarState.state.data.settings[lockKey] = lockVal;
        try {
          await sbClient.from('app_settings').upsert({ key: lockKey, value: lockVal }, { onConflict: 'key' });
        } catch (e) {}
      }

      const { weekKey } = getSaudiFridayWeekKey(0, dateOverride);
      const weeklyDbKey = `${weekKey}::${gameKey}`;
      const tasks = [
        upsertSingleGameScore(gameKey, cleanName, earned, details, isCumulative),
        upsertSingleGameScore(weeklyDbKey, cleanName, earned, details, isCumulative)
      ];
      if (dailyCfg) {
        const dailyDbKey = `d_${targetDate}::${gameKey}`;
        tasks.push(upsertSingleGameScore(dailyDbKey, cleanName, earned, details, false));
      }
      const [allTimeNext, weeklyNext] = await Promise.all(tasks);
      try { DarState.saveCache(); } catch (e) {}
      return { ok: true, highScore: allTimeNext, weeklyScore: weeklyNext, added: earned, isCumulative };
    }
    return gasPost({ action: 'saveGameScore', game: gameKey, memberName: cleanName, score: earned, details });
  }

  async function saveGameScore(gameKey, score, details = '', opts = {}) {
    return saveGameScoreForMember(gameKey, DarState.state.currentUser.name, score, details, opts);
  }

  async function fetchGameRoom(roomKey) {
    if (isSupabase()) {
      const { data, error } = await sbClient
        .from('game_rooms')
        .select('*')
        .eq('room_key', roomKey)
        .maybeSingle();
      if (!error && data) {
        const mapped = {
          status: data.status || 'idle',
          hostName: data.host_name || 'بسام',
          state: data.state || {},
          updatedAt: data.updated_at || ''
        };
        DarState.state.data.gameRooms[roomKey] = mapped;
        return mapped;
      }
    }
    return (DarState.state.data.gameRooms || {})[roomKey] || { status: 'idle', hostName: 'بسام', state: {} };
  }

  async function fetchGameRoomsByPrefix(prefix) {
    const pref = String(prefix || '').trim();
    if (!pref) return {};
    if (isSupabase()) {
      const { data, error } = await sbClient
        .from('game_rooms')
        .select('*')
        .like('room_key', `${pref}%`);
      if (!error && Array.isArray(data)) {
        const out = {};
        if (!DarState.state.data.gameRooms) DarState.state.data.gameRooms = {};
        data.forEach(r => {
          const mapped = {
            status: r.status || 'idle',
            hostName: r.host_name || 'بسام',
            state: r.state || {},
            updatedAt: r.updated_at || ''
          };
          DarState.state.data.gameRooms[r.room_key] = mapped;
          out[r.room_key] = mapped;
        });
        return out;
      }
    }
    const all = DarState.state.data.gameRooms || {};
    const out = {};
    Object.keys(all).forEach(k => {
      if (k.startsWith(pref)) out[k] = all[k];
    });
    return out;
  }

  async function saveGameRoom(roomKey, status, stateObj, hostOverride) {
    const prevHost = (DarState.state.data.gameRooms[roomKey] || {}).hostName;
    const hostName = hostOverride || prevHost || (DarState.state.currentUser ? DarState.state.currentUser.name : 'بسام');
    const nowIso = new Date().toISOString();
    DarState.state.data.gameRooms[roomKey] = { status, hostName, state: stateObj, updatedAt: nowIso };
    if (isSupabase()) {
      await sbClient.from('game_rooms').upsert({
        room_key: roomKey,
        host_name: hostName,
        status,
        state: stateObj,
        updated_at: nowIso
      }, { onConflict: 'room_key' });
      return DarState.state.data.gameRooms[roomKey];
    }
    const extra = DarState.loadExtraLocal();
    extra.gameRooms[roomKey] = { status, hostName, state: stateObj, updatedAt: nowIso };
    DarState.saveExtraLocal(extra);
    if (roomKey === 'tahadi') {
      gasPost({ action: 'saveDarChallengeState', sessionState: stateObj }).catch(() => {});
    }
    return DarState.state.data.gameRooms[roomKey];
  }

  // Atomic Read-Merge-Write: fetches latest room row from Supabase before applying changes so concurrent joins/answers never overwrite each other!
  async function mutateGameRoom(roomKey, mutatorFn) {
    const latest = await fetchGameRoom(roomKey);
    const clonedState = JSON.parse(JSON.stringify(latest.state || {}));
    const result = mutatorFn({ status: latest.status || 'idle', hostName: latest.hostName || 'بسام', state: clonedState });
    if (!result) return latest;
    return saveGameRoom(roomKey, result.status, result.state, result.hostName || latest.hostName);
  }

  // Real Gemini AI Grader for «إنسان حيوان نبات جماد بلاد» (validates meaning + category + letter + uniqueness!)
  async function gradeInsanWithAI(letter, entries) {
    const cleanLetter = String(letter || '').replace(/[أإآٱ]/g, 'ا').trim();
    const fields = ['human', 'animal', 'plant', 'object', 'country'];
    const playerNames = Object.keys(entries || {});

    const fallbackGrade = () => {
      const normWord = w => String(w || '').trim().replace(/^ال(?=[\u0621-\u064A]{2,})/, '').replace(/[\u064B-\u065F\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه');
      const isPlausible = w => {
        const s = normWord(w);
        if (s.length < 2) return false;
        if (/^(.)\1+$/.test(s)) return false; // reject "كككك"
        return s[0] === cleanLetter;
      };
      const freq = {};
      fields.forEach(f => {
        freq[f] = {};
        playerNames.forEach(p => {
          const nw = normWord(entries[p]?.[f]);
          if (isPlausible(entries[p]?.[f])) freq[f][nw] = (freq[f][nw] || 0) + 1;
        });
      });
      const out = {};
      playerNames.forEach(p => {
        const fRes = {};
        let total = 0;
        fields.forEach(f => {
          const raw = String(entries[p]?.[f] || '').trim();
          const ok = isPlausible(raw);
          const nw = normWord(raw);
          const pts = !ok ? 0 : (freq[f][nw] > 1 ? 5 : 10);
          total += pts;
          fRes[f] = { valid: ok, pts, note: !raw ? 'فارغ' : !ok ? 'لا يطابق الحرف' : pts === 5 ? 'مكرر' : 'صحيح' };
        });
        out[p] = { fields: fRes, total };
      });
      return { graded: out, engine: 'local' };
    };

    try {
      const payloadForAi = playerNames.map(p => ({
        player: p,
        human: String(entries[p]?.human || '').trim(),
        animal: String(entries[p]?.animal || '').trim(),
        plant: String(entries[p]?.plant || '').trim(),
        object: String(entries[p]?.object || '').trim(),
        country: String(entries[p]?.country || '').trim()
      }));

      const prompt = [
        `أنت حَكَم ذكي ودقيق للعبة «إنسان حيوان نبات جماد بلاد» العربية. الحرف المطلوب هو: «${letter}».`,
        `صحّح إجابات اللاعبين التالية بدقة:`,
        `- الكلمة الصحيحة يجب أن تبدأ فعلاً بحرف «${letter}» (تُقبل أ/إ/آ لنفس حرف الألف، ويُتسامح مع الـ التعريف مثل الكتاب لحرف ك) وتكون اسماً حقيقياً ينتمي للتصنيف (إنسان=اسم شخص، حيوان=حيوان حقيقي، نبات=نبات/فاكهة/خضار، جماد=شيء غير حي، بلاد=دولة أو مدينة أو منطقة).`,
        `- ارفض الكلمات العشوائية أو غير الحقيقية أو التي لا تنتمي للتصنيف.`,
        `- أعد JSON فقط بدون أي نص إضافي ولا markdown بهذه الصيغة الدقيقة:`,
        `{"results":{"اسم_اللاعب":{"human":{"valid":true,"note":"صحيح"},"animal":{"valid":false,"note":"ليس حيواناً"},"plant":{"valid":true,"note":"صحيح"},"object":{"valid":true,"note":"صحيح"},"country":{"valid":true,"note":"صحيح"}}}}`,
        `إجابات اللاعبين: ${JSON.stringify(payloadForAi)}`
      ].join('\n');

      let res = await callBsmAiEdge({ mode: 'gradeInsan', prompt }, 12000);
      if (!res || !res.ok || !res.reply) {
        res = await gasPostWithTimeout({
          action: 'geminiAssist',
          mode: 'smartChat',
          memberName: DarState.state.currentUser ? DarState.state.currentUser.name : 'بسام',
          prompt
        }, 15000);
      }

      if (res && (res.ok || res.status === 'ok') && res.reply) {
        const cleaned = String(res.reply).replace(/```json/gi, '').replace(/```/g, '').trim();
        const sIdx = cleaned.indexOf('{');
        const eIdx = cleaned.lastIndexOf('}');
        if (sIdx > -1 && eIdx > sIdx) {
          const parsed = JSON.parse(cleaned.slice(sIdx, eIdx + 1));
          const aiMap = parsed.results || parsed;
          const normWord = w => String(w || '').trim().replace(/^ال/, '').replace(/[\u064B-\u065F\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه');
          const freq = {};
          fields.forEach(f => {
            freq[f] = {};
            playerNames.forEach(p => {
              const ok = Boolean(aiMap[p]?.[f]?.valid) && String(entries[p]?.[f] || '').trim().length >= 2;
              if (ok) {
                const nw = normWord(entries[p][f]);
                freq[f][nw] = (freq[f][nw] || 0) + 1;
              }
            });
          });
          const out = {};
          playerNames.forEach(p => {
            const fRes = {};
            let total = 0;
            fields.forEach(f => {
              const raw = String(entries[p]?.[f] || '').trim();
              const ok = Boolean(aiMap[p]?.[f]?.valid) && raw.length >= 2;
              const nw = normWord(raw);
              const pts = !ok ? 0 : (freq[f][nw] > 1 ? 5 : 10);
              total += pts;
              const aiNote = String(aiMap[p]?.[f]?.note || '').trim();
              fRes[f] = { valid: ok, pts, note: !raw ? 'فارغ' : ok ? (pts === 5 ? 'صحيح ومكرر' : 'صحيح ✓') : (aiNote || 'خطأ') };
            });
            out[p] = { fields: fRes, total };
          });
          return { graded: out, engine: 'gemini-ai' };
        }
      }
    } catch (e) {}

    return fallbackGrade();
  }

  // ================= Settings, Logo & Members Management =================
  async function saveSettings(settingsObj) {
    Object.assign(DarState.state.data.settings, settingsObj);
    if (isSupabase()) {
      const rows = Object.keys(settingsObj).map(k => ({ key: k, value: String(settingsObj[k] ?? ''), updated_at: new Date().toISOString() }));
      const { error } = await sbClient.from('app_settings').upsert(rows, { onConflict: 'key' });
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    const extra = DarState.loadExtraLocal();
    extra.localSettings = Object.assign({}, extra.localSettings || {}, settingsObj);
    DarState.saveExtraLocal(extra);
    gasPost({ action: 'saveSettings', settings: settingsObj }).catch(() => {});
    return { ok: true };
  }

  // ================= Daily Member Engagement Analytics (Zero-Migration, Race-Free per Member) =================
  function getSaudiDateKey(offsetDays = 0) {
    try {
      const d = new Date(Date.now() + offsetDays * 86400000);
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(d);
    } catch (e) {
      const d = new Date(Date.now() + (3 * 3600000) + offsetDays * 86400000);
      return d.toISOString().slice(0, 10);
    }
  }

  const dailyEngagementCache = {};
  let dailyEngagementTableState = 'unknown'; // 'unknown' | 'ready' | 'missing'

  async function recordDailyEngagement({ addVisit = 0, addSeconds = 0, activeTab = 'home' } = {}) {
    const user = DarState.state.currentUser;
    if (!user || !user.name) return;
    const dateKey = getSaudiDateKey(0);
    const key = `stat_${dateKey}_${user.name}`;
    const ci = getClientInfo();
    let prev = { visits: 0, seconds: 0, lastSeen: '', tabs: {}, mode: ci.mode, platform: ci.platform, usedApp: ci.mode === 'app' };

    try {
      const cached = dailyEngagementCache[dateKey] && dailyEngagementCache[dateKey][user.name];
      if (cached) prev = Object.assign(prev, cached);
      const rawExisting = DarState.state.data.settings && DarState.state.data.settings[key];
      if (rawExisting) prev = Object.assign(prev, JSON.parse(rawExisting));

      if (isSupabase()) {
        if (dailyEngagementTableState !== 'missing') {
          const { data, error } = await sbClient
            .from('daily_engagement')
            .select('visits, seconds, tabs, mode, platform, used_app, last_seen')
            .eq('date_key', dateKey)
            .eq('member_name', user.name)
            .maybeSingle();
          if (error && /42P01|does not exist|schema cache/i.test(String(error.message || ''))) {
            dailyEngagementTableState = 'missing';
          } else if (!error) {
            dailyEngagementTableState = 'ready';
            if (data) {
              prev.visits = Math.max(prev.visits, Number(data.visits || 0));
              prev.seconds = Math.max(prev.seconds, Number(data.seconds || 0));
              prev.tabs = Object.assign({}, data.tabs || {}, prev.tabs || {});
              prev.usedApp = Boolean(prev.usedApp || data.used_app || data.mode === 'app');
            }
          }
        }
        if (dailyEngagementTableState === 'missing') {
          const { data } = await sbClient.from('app_settings').select('value').eq('key', key).maybeSingle();
          if (data && data.value) {
            const remote = JSON.parse(data.value);
            prev.visits = Math.max(prev.visits, Number(remote.visits || 0));
            prev.seconds = Math.max(prev.seconds, Number(remote.seconds || 0));
            prev.tabs = Object.assign({}, remote.tabs || {}, prev.tabs || {});
            prev.usedApp = Boolean(prev.usedApp || remote.usedApp || remote.mode === 'app');
          }
        }
      }
    } catch (e) {}

    const nowIso = new Date().toISOString();
    const next = {
      visits: Math.max(1, Number(prev.visits || 0) + Number(addVisit || 0)),
      seconds: Number(prev.seconds || 0) + Math.max(0, Math.round(Number(addSeconds || 0))),
      lastSeen: nowIso,
      tabs: Object.assign({}, prev.tabs || {}),
      mode: ci.mode,
      platform: ci.platform,
      usedApp: Boolean(prev.usedApp || ci.mode === 'app')
    };
    if (activeTab) {
      next.tabs[activeTab] = Number(next.tabs[activeTab] || 0) + Math.max(1, Math.round(Number(addSeconds || 0)));
    }

    dailyEngagementCache[dateKey] = dailyEngagementCache[dateKey] || {};
    dailyEngagementCache[dateKey][user.name] = next;

    if (isSupabase()) {
      if (dailyEngagementTableState !== 'missing') {
        try {
          const { error } = await sbClient.from('daily_engagement').upsert({
            date_key: dateKey,
            member_name: user.name,
            visits: next.visits,
            seconds: next.seconds,
            tabs: next.tabs,
            mode: next.mode,
            platform: next.platform,
            used_app: next.usedApp,
            last_seen: nowIso,
            updated_at: nowIso
          }, { onConflict: 'date_key,member_name' });
          if (error && /42P01|does not exist|schema cache/i.test(String(error.message || ''))) {
            dailyEngagementTableState = 'missing';
          } else if (!error) {
            dailyEngagementTableState = 'ready';
            return;
          }
        } catch (e) {}
      }
      // Graceful fallback until v54_full_setup.sql is executed
      try {
        const serialized = JSON.stringify(next);
        DarState.state.data.settings[key] = serialized;
        await sbClient.from('app_settings').upsert({ key, value: serialized, updated_at: nowIso }, { onConflict: 'key' });
      } catch (e) {}
    } else {
      DarState.state.data.settings[key] = JSON.stringify(next);
    }
  }

  async function fetchDailyEngagement(dateKey = getSaudiDateKey(0)) {
    if (!isSupabase()) return false;
    try {
      if (dailyEngagementTableState !== 'missing') {
        const { data, error } = await sbClient
          .from('daily_engagement')
          .select('*')
          .eq('date_key', dateKey);
        if (error && /42P01|does not exist|schema cache/i.test(String(error.message || ''))) {
          dailyEngagementTableState = 'missing';
        } else if (!error && Array.isArray(data)) {
          dailyEngagementTableState = 'ready';
          const bucket = {};
          data.forEach(r => {
            if (!r || !r.member_name) return;
            bucket[r.member_name] = {
              visits: Number(r.visits || 0),
              seconds: Number(r.seconds || 0),
              lastSeen: r.last_seen || r.updated_at || '',
              tabs: r.tabs || {},
              mode: r.mode || 'web',
              platform: r.platform || 'desktop',
              usedApp: Boolean(r.used_app || r.mode === 'app')
            };
          });
          dailyEngagementCache[dateKey] = bucket;
          return true;
        }
      }
      // Fallback: fetch only that single date's stat_* keys from app_settings
      const prefix = `stat_${dateKey}_`;
      const { data } = await sbClient.from('app_settings').select('key, value').like('key', `${prefix}%`);
      if (Array.isArray(data)) {
        const bucket = {};
        data.forEach(r => {
          if (!r || !r.key || !r.key.startsWith(prefix)) return;
          const memberName = r.key.slice(prefix.length);
          try {
            const parsed = JSON.parse(r.value);
            bucket[memberName] = parsed;
            DarState.state.data.settings[r.key] = r.value;
          } catch (e) {}
        });
        dailyEngagementCache[dateKey] = bucket;
        return true;
      }
    } catch (e) {}
    return false;
  }

  function getDailyEngagementReport(dateKey = getSaudiDateKey(0)) {
    const merged = {};
    const settings = (DarState.state.data && DarState.state.data.settings) || {};
    const prefix = `stat_${dateKey}_`;
    Object.keys(settings).forEach(k => {
      if (!k.startsWith(prefix)) return;
      const memberName = k.slice(prefix.length);
      try { merged[memberName] = JSON.parse(settings[k]); } catch (e) {}
    });
    const cached = dailyEngagementCache[dateKey] || {};
    Object.keys(cached).forEach(memberName => {
      merged[memberName] = cached[memberName];
    });
    const rows = [];
    Object.entries(merged).forEach(([memberName, parsed]) => {
      if (!parsed || typeof parsed !== 'object') return;
      const tabs = parsed.tabs || {};
      const topTab = Object.entries(tabs).sort((a, b) => b[1] - a[1])[0]?.[0] || 'home';
      rows.push({
        memberName,
        visits: Number(parsed.visits || 0),
        seconds: Number(parsed.seconds || 0),
        lastSeen: parsed.lastSeen || '',
        topTab,
        mode: parsed.mode || 'web',
        platform: parsed.platform || 'desktop',
        usedApp: Boolean(parsed.usedApp || parsed.mode === 'app')
      });
    });
    return rows.sort((a, b) => (b.seconds - a.seconds) || (b.visits - a.visits));
  }

  function getMemberStreaks(memberName) {
    const clean = String(memberName || (DarState.state.currentUser && DarState.state.currentUser.name) || '').trim();
    if (!clean) return null;
    try {
      const raw = DarState.state.data.settings && DarState.state.data.settings[`streak_${clean}`];
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  async function saveMemberStreaks(streakObj) {
    const user = DarState.state.currentUser;
    if (!user || !user.name || !streakObj) return;
    const key = `streak_${user.name}`;
    const serialized = JSON.stringify(streakObj);
    DarState.state.data.settings[key] = serialized;
    if (isSupabase()) {
      try {
        await sbClient.from('app_settings').upsert({ key, value: serialized, updated_at: new Date().toISOString() }, { onConflict: 'key' });
      } catch (e) {}
    }
  }

  async function updateMember(memberId, patch) {
    if (isSupabase()) {
      const { error } = await sbClient.rpc('dar_update_member', {
        p_member_id: memberId,
        p_category: patch.category || '',
        p_phone: patch.phone || ''
      });
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    throw new Error('تعديل بيانات الأعضاء المباشر يتفعل فور ربط Supabase');
  }

  async function resetMemberPin(memberId, newPin) {
    if (isSupabase()) {
      const { data, error } = await sbClient.rpc('dar_reset_pin', { p_member_id: memberId, p_new_pin: newPin });
      if (error) throw new Error(error.message);
      if (!data || !data.ok) throw new Error((data && data.error) || 'تعذر تحديث الرمز');
      return { ok: true };
    }
    throw new Error('إعادة تعيين الرمز السري تتفعل فور ربط Supabase');
  }

  // ================= Member Profiles (Approved Display Names + Locked Gender/Majlis) =================
  async function mutateMemberProfiles(mutatorFn) {
    let map = DarState.getMemberProfilesMap();
    if (isSupabase()) {
      try {
        const { data } = await sbClient
          .from('app_settings')
          .select('value')
          .eq('key', 'ملفات_الأعضاء')
          .maybeSingle();
        if (data && data.value) {
          const remote = JSON.parse(data.value);
          if (remote && typeof remote === 'object' && !Array.isArray(remote)) map = remote;
        }
      } catch (e) {}
    }
    const nextMap = mutatorFn(Object.assign({}, map));
    if (!nextMap) return map;
    const serialized = JSON.stringify(nextMap);
    DarState.state.data.settings['ملفات_الأعضاء'] = serialized;
    if (isSupabase()) {
      const { error } = await sbClient
        .from('app_settings')
        .upsert({ key: 'ملفات_الأعضاء', value: serialized }, { onConflict: 'key' });
      if (error) throw new Error(error.message);
    } else {
      await saveSettings({ 'ملفات_الأعضاء': serialized });
    }
    try { DarState.saveCache(); } catch (e) {}
    return nextMap;
  }

  function isNameTakenByAnother(cleanName, myRawName, profilesMap) {
    const lower = cleanName.toLowerCase();
    const members = DarState.state.data.members || [];
    for (const m of members) {
      if (m.name === myRawName) continue;
      if (String(m.name || '').trim().toLowerCase() === lower) return true;
      const p = profilesMap[m.name];
      if (p && p.displayName && String(p.displayName).trim().toLowerCase() === lower) return true;
    }
    return false;
  }

  async function saveMyGenderOnce(gender, optionalSuggestedName = '', targetRawName = '') {
    const rawName = String(targetRawName || (DarState.state.currentUser && DarState.state.currentUser.name) || '').trim();
    if (!rawName) throw new Error('يرجى تسجيل الدخول أولاً');
    if (gender !== 'male' && gender !== 'female') throw new Error('يرجى اختيار مجلسك أولاً');

    const cleanNewName = String(optionalSuggestedName || '').trim().replace(/\s+/g, ' ');
    if (cleanNewName && !DarState.isCleanMemberName(cleanNewName)) {
      throw new Error('اكتب اسمك الحقيقي بحروف واضحة بدون رموز أو إيموجي (من حرفين إلى 24 حرفاً)');
    }

    await mutateMemberProfiles(map => {
      const prev = Object.assign({}, map[rawName] || {});
      // Once locked, only Admin can change gender!
      const finalGender = prev.gender || gender;
      const next = Object.assign({}, prev, { gender: finalGender });
      if (cleanNewName && cleanNewName !== (prev.displayName || rawName)) {
        if (isNameTakenByAnother(cleanNewName, rawName, map)) {
          throw new Error('هذا الاسم مستخدم بالفعل لعضو آخر — أضف اسم الأب أو اللقب للتمييز');
        }
        next.pendingName = cleanNewName;
        next.pendingAt = new Date().toISOString();
      }
      map[rawName] = next;
      return map;
    });
    return { ok: true, pendingName: cleanNewName };
  }

  async function requestNameChange(newName) {
    const rawName = String((DarState.state.currentUser && DarState.state.currentUser.name) || '').trim();
    if (!rawName) throw new Error('يرجى تسجيل الدخول أولاً');
    const clean = String(newName || '').trim().replace(/\s+/g, ' ');
    if (!DarState.isCleanMemberName(clean)) {
      throw new Error('اكتب اسمك الحقيقي بحروف واضحة بدون رموز أو إيموجي (من حرفين إلى 24 حرفاً)');
    }

    await mutateMemberProfiles(map => {
      const prev = Object.assign({}, map[rawName] || {});
      if (clean === (prev.displayName || rawName)) {
        throw new Error('هذا هو اسمك الظاهر حالياً بالفعل');
      }
      if (isNameTakenByAnother(clean, rawName, map)) {
        throw new Error('هذا الاسم مستخدم بالفعل لعضو آخر — أضف اسم الأب أو اللقب للتمييز');
      }
      map[rawName] = Object.assign({}, prev, {
        pendingName: clean,
        pendingAt: new Date().toISOString()
      });
      return map;
    });
    return { ok: true, pendingName: clean };
  }

  async function adminReviewNameRequest(rawName, approve, customDisplayName = '') {
    if (!DarState.canManageMemberProfiles()) throw new Error('اعتماد الأسماء مخصص للأدمن والمشرفين فقط');
    const key = String(rawName || '').trim();
    if (!key) throw new Error('اسم العضو غير محدد');

    let approvedName = '';
    await mutateMemberProfiles(map => {
      const prev = Object.assign({}, map[key] || {});
      const targetName = String(customDisplayName || prev.pendingName || '').trim().replace(/\s+/g, ' ');
      if (approve) {
        if (!DarState.isCleanMemberName(targetName)) {
          throw new Error('الاسم المقترح يجب أن يكون بحروف واضحة بدون رموز');
        }
        if (isNameTakenByAnother(targetName, key, map)) {
          throw new Error('هذا الاسم مستخدم بالفعل لعضو آخر');
        }
        approvedName = targetName;
        prev.displayName = targetName === key ? '' : targetName;
        prev.approvedAt = new Date().toISOString();
      }
      prev.pendingName = '';
      prev.pendingAt = '';
      map[key] = prev;
      return map;
    });
    return { ok: true, approvedName };
  }

  async function adminUpdateMemberProfile(rawName, { displayName, gender, adminLevel, majlisScope }) {
    if (!DarState.canManageMemberProfiles()) throw new Error('تعديل ملفات الأعضاء مخصص للأدمن والمشرفين فقط');
    const key = String(rawName || '').trim();
    if (!key) throw new Error('اسم العضو غير محدد');
    const cleanDn = displayName !== undefined ? String(displayName || '').trim().replace(/\s+/g, ' ') : undefined;
    if (cleanDn && !DarState.isCleanMemberName(cleanDn)) {
      throw new Error('الاسم الظاهر يجب أن يكون بحروف واضحة بدون رموز');
    }

    await mutateMemberProfiles(map => {
      const prev = Object.assign({}, map[key] || {});
      if (cleanDn !== undefined) {
        if (cleanDn && cleanDn !== key && isNameTakenByAnother(cleanDn, key, map)) {
          throw new Error('هذا الاسم مستخدم بالفعل لعضو آخر');
        }
        prev.displayName = cleanDn === key ? '' : cleanDn;
        prev.pendingName = '';
        prev.pendingAt = '';
      }
      if (gender === 'male' || gender === 'female' || gender === '') {
        prev.gender = gender;
      }
      // Strictly Primary Admin (Bassam) can grant/revoke adminLevel & dual-Majlis access!
      if (DarState.isPrimaryAdmin()) {
        if (adminLevel === '' || adminLevel === 'deputy' || adminLevel === 'admin') {
          prev.adminLevel = adminLevel;
        }
        if (majlisScope === '' || majlisScope === 'both') {
          prev.majlisScope = majlisScope;
        }
      }
      map[key] = prev;
      return map;
    });
    return { ok: true };
  }

  // ================= BSM Ai (Live Gemini smartChat Grounded in Supabase -> Smart Local Fallback) =================
  function buildLiveSmartPrompt({ prompt, chatHistory, activeGameGuide }) {
    const user = DarState.state.currentUser;
    const isAdmin = DarState.isAdmin();
    const isMom = DarState.isMomAccount();
    const todayStr = new Date().toISOString().slice(0, 10);
    const members = DarState.state.data.members || [];
    const visibleQattat = DarState.getVisibleQattat(isAdmin);
    const allPayments = DarState.state.data.payments || [];
    const approvedPays = allPayments.filter(p => p.status === 'معتمد');
    const momReqs = (DarState.state.data.momRequests || []).map(DarState.parseMomRequest);
    const games = (DarState.state.data.games || []).filter(g => DarState.num(g.score) > 0);
    const memories = DarState.getVisibleMemories();
    const gatherings = DarState.state.data.gatherings || [];
    const polls = DarState.state.data.polls || [];

    const fmt = n => DarState.formatMoney(n);
    const qExpected = q => DarState.getQattaParticipants(q).reduce((s, n) => s + DarState.getMemberShare(q, n), 0);
    const qApproved = q => DarState.getQattaPayments(q.code).filter(p => p.status === 'معتمد').reduce((s, p) => s + DarState.num(p.amount), 0);

    // 1. Detailed Visible Qattat Ledger
    const qLines = visibleQattat.map(q => {
      const parts = DarState.getQattaParticipants(q);
      const exp = qExpected(q);
      const app = qApproved(q);
      const paid = [];
      const pending = [];
      const unpaid = [];
      parts.forEach(name => {
        const st = DarState.getMemberPaymentStatus(q.code, name);
        if (st.status === 'معتمد') paid.push(name);
        else if (st.status === 'قيد المراجعة') pending.push(name);
        else unpaid.push(name);
      });
      const statusDetail = q.status === 'مفتوحة'
        ? `سددوا(${paid.length}): ${paid.join('، ') || 'لا أحد'} | قيد المراجعة(${pending.length}): ${pending.join('، ') || 'لا أحد'} | لم يسددوا(${unpaid.length}): ${unpaid.join('، ') || 'لا أحد'}`
        : `المشاركون(${parts.length}): ${parts.join('، ')} | المحصّل المعتمد: ${fmt(app)} ريال`;
      return `- [${q.code}] ${q.title} | الحالة: ${q.status} | التاريخ: ${q.date || '-'} | إجمالي القطة: ${fmt(exp)} ريال | نصيب الفرد: ${fmt(q.amount)} ريال | ${statusDetail}`;
    });

    // 2. Pre-computed Exact Topic & Member Summaries (prevents arithmetic mistakes!)
    const topicGroups = [
      { label: 'تأهيل حمّام الوالدة (كل الدفعات)', re: /حمام|تأهيل|تاهيل/ },
      { label: 'رواتب خادمة أمي (كل الأشهر)', re: /راتب.*خادم/ }
    ];
    const topicSummaries = topicGroups.map(tg => {
      const list = visibleQattat.filter(q => tg.re.test(q.title || ''));
      if (!list.length) return '';
      const sumTot = list.reduce((s, q) => s + qExpected(q), 0);
      const sumApp = list.reduce((s, q) => s + qApproved(q), 0);
      const sumPer = list.reduce((s, q) => s + DarState.num(q.amount), 0);
      return `- ${tg.label}: عددها ${list.length} | الإجمالي الكلي: ${fmt(sumTot)} ريال (المعتمد: ${fmt(sumApp)} ريال) | مجموع نصيب الفرد الواحد: ${fmt(sumPer)} ريال`;
    }).filter(Boolean);

    const myPays = approvedPays.filter(p => user && p.memberName === user.name);
    const myTotal = myPays.reduce((s, p) => s + DarState.num(p.amount), 0);
    const grandApproved = approvedPays.reduce((s, p) => s + DarState.num(p.amount), 0);

    let memberTotalsBlock = `- مدفوعات المستخدم الحالي (${user ? user.name : ''}) المعتمدة: ${fmt(myTotal)} ريال (${myPays.length} دفعة).`;
    if (isAdmin) {
      const byMember = {};
      members.forEach(m => { byMember[m.name] = { paid: 0, count: 0, openDue: 0, openQattat: [] }; });
      approvedPays.forEach(p => {
        if (!byMember[p.memberName]) byMember[p.memberName] = { paid: 0, count: 0, openDue: 0, openQattat: [] };
        byMember[p.memberName].paid += DarState.num(p.amount);
        byMember[p.memberName].count += 1;
      });
      visibleQattat.filter(q => q.status === 'مفتوحة').forEach(q => {
        DarState.getQattaParticipants(q).forEach(n => {
          if (!byMember[n]) byMember[n] = { paid: 0, count: 0, openDue: 0, openQattat: [] };
          const st = DarState.getMemberPaymentStatus(q.code, n);
          const share = DarState.getMemberShare(q, n);
          byMember[n].openQattat.push(`${q.title}(${fmt(share)} ر.س - ${st.status})`);
          if (st.status === 'لم يُسدد بعد') byMember[n].openDue += share;
        });
      });
      memberTotalsBlock =
        `- إجمالي مدفوعات دار سَرَّة المعتمدة في 2026: ${fmt(grandApproved)} ريال (${approvedPays.length} دفعة).\n` +
        Object.entries(byMember).map(([name, info]) =>
          `  * ${name}: مدفوع معتمد ${fmt(info.paid)} ريال (${info.count} دفعة)` +
          (info.openQattat.length ? ` | قطات مفتوحة: ${info.openQattat.join('، ')}` : '') +
          (info.openDue > 0 ? ` | متبقي عليه: ${fmt(info.openDue)} ريال` : '')
        ).join('\n');
    }

    // 3. Mom's Requests & Birr Leaderboard
    const activeMom = momReqs.filter(r => r.status !== 'تم التنفيذ');
    const doneMom = momReqs.filter(r => r.status === 'تم التنفيذ');
    const birrCounts = {};
    doneMom.forEach(r => { if (r.claimedByName) birrCounts[r.claimedByName] = (birrCounts[r.claimedByName] || 0) + 1; });
    const birrRank = Object.entries(birrCounts).sort((a, b) => b[1] - a[1]).map(([n, c]) => `${n}(${c})`).join('، ') || 'لا يوجد بعد';
    const momLines = activeMom.map(r => {
      if (r.hasQatta) return `- [قطة] ${r.title} — تم فتح قطة للتكفّل به ✓`;
      const who = r.claimedByName ? `تكفّل بها ${r.claimedByName}${r.expiresAt ? ' (متبقي: ' + DarState.formatRemainingTimeAr(r.expiresAt) + ')' : ''}` : 'مفتوح (من سبق لبق)';
      const notes = (r.comments || []).slice(-2).map(c => `${c.author}: ${c.text}`).join('؛ ');
      return `- [${r.kind || 'طلب خفيف'}] ${r.title} — ${who}${notes ? ' | تعليقات: ' + notes : ''}`;
    });

    // 4. Games Top Scores + Latest Plays
    const gameKeys = ['الثعبان', 'لعبة 2048', 'تحدي الدار', 'الكلمة اليومية'];
    const gameLines = gameKeys.map(gk => {
      const top = games.filter(g => g.game === gk).sort((a, b) => DarState.num(b.score) - DarState.num(a.score)).slice(0, 5);
      return top.length ? `- ${gk}: ${top.map((e, i) => `${i + 1}.${e.memberName}(${DarState.num(e.score)})`).join('، ')}` : '';
    }).filter(Boolean);
    const recentPlays = games.filter(g => g.date).sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 3)
      .map(g => `${g.memberName} في ${g.game} (${DarState.num(g.score)} نقطة)`).join('، ') || 'لا يوجد';

    // 5. Memories, Gatherings, Polls, IBANs
    const memLines = memories.slice(0, 6).map(m => `- [${m.kind}] ${m.title} (${m.authorName} - ${m.eventDate || ''})`);
    const activeGath = gatherings.find(g => g.isActive) || gatherings[0];
    const gathText = activeGath
      ? `${activeGath.title} في ${activeGath.location} (${activeGath.eventDatetime}) | المؤكدين: ${Object.entries(activeGath.rsvps || {}).filter(([, v]) => v === 'yes').map(([k]) => k).join('، ') || 'لا أحد'} | الضيافة: ${(activeGath.hospitality || []).map(h => `${h.item}:${h.claimedBy ? 'تكفّل بها ' + h.claimedBy : 'متاح'}`).join('، ')}`
      : 'لا توجد جمعة مجدولة حالياً';
    const activePoll = polls.find(p => p.isActive) || polls[0];
    const pollText = activePoll
      ? `${activePoll.question} -> ${(activePoll.options || []).map(o => `${o.label}(${Object.values(activePoll.votes || {}).filter(v => v === o.id).length})`).join('، ')}`
      : 'لا يوجد تصويت نشط';

    const historyLines = (chatHistory || []).slice(-8).map(m => `${m.role === 'user' ? 'المستخدم' : 'BSM Ai'}: ${m.text}`).join('\n');

    return [
      `أنت BSM Ai، المساعد الذكي والشخصي لمنصة «دار سَرَّة» العائلية (تاريخ اليوم: ${todayStr}).`,
      `المستخدم المتحدث معك الآن: ${user ? user.name : 'ضيف'} | الصفة: ${isAdmin ? 'أدمن (صلاحية كاملة على كل البيانات)' : isMom ? 'سيدة الدار الوالدة سَرَّة حفظها الله (الآمر والناهي)' : 'عضو في العائلة (يرى قطاته الخاصة والبيانات العامة فقط)'}.`,
      `قواعدك الصارمة:`,
      `1. فكّر وحلّل بدقة قبل الرد، واعتمد حصراً على الأرقام الحقيقية من بيانات دار سَرَّة الحية أدناه، وتأكد من صحة أي جمع أو طرح أو قسمة.`,
      `2. افهم سياق المحادثة السابقة والضمائر والإشارات (مثل «مجموعهم كم»، «وكم على الفرد؟»، «لو شلنا الدفعة الثالثة»، «ومين ما دفع فيها؟») وأجب مباشرة على المقصود بدقة تامة.`,
      `3. افهم الأخطاء الإملائية واللهجة السعودية (مثل: «احمالي» = إجمالي، «امجاد» = أمجاد، «نهوله» = نهوووله #، «حمام امي» = تأهيل حمّام الوالدة، «تكفل بها» بدل «علي»). وانتبه: كلمة «علي» في عبارات مثل «وش القطات المفتوحة علي؟» أو «كم علي؟» أو «اللي علي» تعني حرف الجر «عليّ» (أي المستخدم المتحدث الآن: ${user ? user.name : ''}) وليست العضو «علي»! لا تقصد العضو «علي» إلا إذا قال صراحة «قطات علي» أو «أخوي علي» أو «العضو علي».`,
      `4. عند ذكر أي قطة أو مشروع، اذكر بوضوح «إجمالي القطة» و«نصيب الفرد».`,
      `5. أجب بلهجة سعودية ودودة ومختصرة وذكية، بدون رموز تنسيق مثل ** أو ##. نادِ المستخدم باسمه الحقيقي المذكور أعلاه فقط (${user ? user.name : 'غالي'}) ولا تخترع له كنية أبداً، ولا تكرر الترحيب في كل رسالة داخل نفس المحادثة.`,
      `6. إذا كان المستخدم ليس أدمن وسأل عن قطات خاصة لعضو آخر غير موجودة في القائمة أدناه، اعتذر بلطف وأخبره أن القطات الخاصة تظهر للمشاركين فيها والأدمن فقط.`,
      `7. في الأسئلة العامة أو الاقتراحات العائلية (ألعاب، تنظيم جمعة، حسابات، نصائح)، كن مساعداً ذكياً ومبدعاً ومتفاعلاً ولا ترفض الأسئلة بعبارة «خارج اختصاص المنصة».`,
      activeGameGuide ? `\n[الشاشة المفتوحة حالياً لدى المستخدم — شرح اللعبة]:\n${activeGameGuide}` : '',
      `\n=== الأعضاء المسجلون (${members.length}) ===`,
      members.map(m => `${m.name}(${m.category || 'أساسي'}${m.role === 'أدمن' ? '-أدمن' : ''})`).join('، '),
      (() => {
        const pv = DarState.getOnlinePrivacyView();
        const names = pv.visibleOnline.map(u => DarState.displayName(u.name)).join('، ') || 'لا يوجد';
        const extra = [];
        if (pv.otherGenderOnlineCount > 0) {
          extra.push(`${pv.otherGender === 'female' ? 'مجلس البنات' : 'مجلس الرجال'}: ${DarState.formatOnlineCountAr(pv.otherGenderOnlineCount, pv.otherGender)} (العدد فقط للخصوصية)`);
        }
        if (pv.unassignedOnlineCount > 0) {
          extra.push(`أعضاء آخرون: ${pv.unassignedOnlineCount} (العدد فقط)`);
        }
        return `المتواجدون أونلاين داخل المنصة الآن (${pv.totalOnlineCount}): ${names}${extra.length ? ' | ' + extra.join(' | ') : ''}`;
      })(),
      `منسق الألعاب الجماعية والأدمن: ${DarState.getCoordinatorName()} | سيدة الدار: سرة`,
      `\n=== مجاميع محسوبة بدقة ===`,
      topicSummaries.join('\n') || 'لا يوجد',
      memberTotalsBlock,
      `\n=== سجل القطات المرئية (${visibleQattat.length}) ===`,
      qLines.join('\n') || 'لا توجد قطات مرئية',
      `\n=== طلبات الوالدة (سَرَّة) حفظها الله ===`,
      `النشطة (${activeMom.length}):\n${momLines.join('\n') || 'لا توجد طلبات مفتوحة حالياً'}`,
      `المُنجزة: ${doneMom.length} | فرسان البرّ: ${birrRank}`,
      `\n=== صالة الألعاب ===`,
      gameLines.join('\n') || 'لا توجد نتائج بعد',
      `آخر من لعب: ${recentPlays}`,
      `قواعد سريعة: الألعاب الجماعية (تحدي الدار، برا السالفة، إنسان حيوان نبات) يديرها المنسق ${DarState.getCoordinatorName()}؛ الفردية (الثعبان باللمس والسحب، 2048، الكلمة اليومية).`,
      `\n=== الأخبار والذكريات ===`,
      memLines.join('\n') || 'لا توجد أخبار بعد',
      `\n=== الجمعة القادمة والتصويت والحسابات البنكية ===`,
      `الجمعة: ${gathText}`,
      `التصويت: ${pollText}`,
      `بنك الرياض: ${DarState.getSetting('آيبان_الرياض', 'غير مسجل')} | البنك الأهلي: ${DarState.getSetting('آيبان_الأهلي', 'غير مسجل')}${DarState.getSetting('جوال_سريع', '') ? ' | التحويل السريع: ' + DarState.getSetting('جوال_سريع', '') : ''}`,
      historyLines ? `\n=== المحادثة السابقة ===\n${historyLines}` : '',
      `\n=== سؤال المستخدم الآن ===\n${prompt}`
    ].filter(Boolean).join('\n');
  }

  async function gasPostWithTimeout(body, timeoutMs = 15000) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const payload = Object.assign({}, body || {});
      if (DarState.state.currentUser && DarState.state.currentUser.token) {
        payload.sessionToken = DarState.state.currentUser.token;
      }
      const res = await fetch(window.DAR_CONFIG.GAS_API_URL, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
        signal: controller ? controller.signal : undefined
      });
      return JSON.parse(await res.text());
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function callBsmAiEdge(payload, timeoutMs = 18000) {
    if (!isSupabase()) return null;
    const cfg = window.DAR_CONFIG || {};
    const slug = String(cfg.AI_FUNCTION_SLUG || 'bright-service').trim();
    const url = `${cfg.SUPABASE_URL}/functions/v1/${slug}`;
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: cfg.SUPABASE_ANON_KEY,
          Authorization: `Bearer ${cfg.SUPABASE_ANON_KEY}`
        },
        body: JSON.stringify(payload || {}),
        signal: ctrl ? ctrl.signal : undefined
      });
      if (timer) clearTimeout(timer);
      if (!res.ok) return null;
      return await res.json();
    } catch (e) {
      if (timer) clearTimeout(timer);
      return null;
    }
  }

  async function pingBsmAiEdge() {
    const slug = String((window.DAR_CONFIG && window.DAR_CONFIG.AI_FUNCTION_SLUG) || 'bright-service').trim();
    const res = await callBsmAiEdge({ mode: 'ping' }, 12000);
    if (!res) {
      return {
        ok: false,
        notDeployed: true,
        error: `الدالة السحابية ${slug} غير متاحة في Supabase Edge Functions`
      };
    }
    return res;
  }

  async function transcribeAudioWithAI(audioUrl, cacheKey = '', opts = {}) {
    const cleanUrl = String(audioUrl || '').trim();
    if (!cleanUrl) throw new Error('لا يوجد مقطع صوتي لتفريغه');
    const forceRefresh = Boolean(opts && opts.forceRefresh);
    const contextHint = String((opts && opts.contextHint) || '').trim();
    const settingKey = cacheKey ? `voice_tr_${String(cacheKey).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)}` : '';
    if (!forceRefresh && settingKey && DarState.state.data && DarState.state.data.settings && DarState.state.data.settings[settingKey]) {
      return { ok: true, transcript: String(DarState.state.data.settings[settingKey]), cached: true };
    }
    const res = await callBsmAiEdge({ mode: 'transcribeAudio', audioUrl: cleanUrl, contextHint }, 30000);
    if (!res) {
      throw new Error('تعذر الاتصال بمحرك الذكاء الاصطناعي في Supabase — تأكد من نشر الدالة وضبط GEMINI_API_KEY');
    }
    if (!res.ok || !res.transcript) {
      throw new Error(res.error || 'تعذر تفريغ المقطع الصوتي حالياً');
    }
    const cleanTranscript = String(res.transcript).trim();
    if (settingKey && cleanTranscript) {
      try {
        await saveSettings({ [settingKey]: cleanTranscript });
      } catch (e) {}
    }
    return { ok: true, transcript: cleanTranscript, model: res.model || 'gemini-helium', cached: false };
  }

  async function saveVoiceTranscript(cacheKey, transcriptText) {
    if (!DarState.isAdmin() && !DarState.isDeputyAdmin()) {
      throw new Error('تعديل نص الصوت مخصص للأدمن أو المشرف فقط');
    }
    const settingKey = cacheKey ? `voice_tr_${String(cacheKey).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)}` : '';
    if (!settingKey) throw new Error('مفتاح المقطع الصوتي غير صالح');
    const clean = String(transcriptText || '').trim();
    await saveSettings({ [settingKey]: clean });
    return { ok: true, transcript: clean };
  }

  async function generateConnectionsWithAI(topic = '', count = 3) {
    if (!DarState.isAdmin()) throw new Error('توليد ألغاز روابط الدار مخصص للأدمن فقط');
    const res = await callBsmAiEdge({
      mode: 'generateConnections',
      topic: String(topic || '').trim(),
      count: Math.min(6, Math.max(1, Number(count || 3)))
    }, 28000);
    if (!res) {
      throw new Error('تعذر الاتصال بمحرك الذكاء الاصطناعي في Supabase — تأكد من نشر الدالة وضبط GEMINI_API_KEY');
    }
    if (!res.ok || !Array.isArray(res.puzzles) || !res.puzzles.length) {
      throw new Error(res.error || 'تعذر توليد الألغاز حالياً');
    }
    return res;
  }

  async function askBsmAi({ mode, prompt, topic, count, chatHistory, activeGameGuide }) {
    const user = DarState.state.currentUser;
    const isChat = mode === 'memberChat' || mode === 'smartChat';

    // 1. Primary: Ultra-Fast Supabase Edge Function (bsm-ai -> Gemini 3.5 Flash-Lite)
    try {
      if (mode === 'quizGen') {
        const reqCount = Math.min(20, Math.max(3, Number(count || 5)));
        const cleanTopic = String(topic || 'ثقافة عامة وأسئلة عائلية ممتعة').trim();
        const quizPrompt = [
          `أنشئ ${reqCount} سؤالاً باللغة العربية الفصحى المبسطة لمسابقة عائلية ممتعة حول موضوع: «${cleanTopic}».`,
          `الشروط الصارمة:`,
          `- كل سؤال له 4 خيارات قصيرة وواضحة، وإجابة واحدة صحيحة فقط.`,
          `- نوّع مستوى الصعوبة (سهل ومتوسط وحماسي) وتجنب تكرار الأسئلة.`,
          `- أعد JSON صالح فقط بدون أي مقدمة أو علامات markdown بهذه الصيغة الدقيقة:`,
          `{"questions":[{"q":"نص السؤال؟","options":["خيار 1","خيار 2","خيار 3","خيار 4"],"answerIndex":0}]}`
        ].join('\n');

        let res = await callBsmAiEdge({ mode: 'quizGen', topic: cleanTopic, count: reqCount, prompt: quizPrompt }, 20000);
        if (res && res.ok && res.quiz && Array.isArray(res.quiz.questions)) {
          const validQs = res.quiz.questions
            .filter(item => item && item.q && Array.isArray(item.options) && item.options.length >= 2)
            .map(item => ({
              q: String(item.q).trim(),
              options: item.options.slice(0, 4).map(o => String(o).trim()),
              answerIndex: Math.min(Math.max(0, Number(item.answerIndex || 0)), Math.min(4, item.options.length) - 1)
            }));
          if (validQs.length >= Math.min(3, reqCount)) {
            return { ok: true, quiz: { questions: validQs.slice(0, reqCount) }, engine: 'gemini-live', model: res.model || 'gemini-3.5-flash-lite' };
          }
        }

        // Secondary fallback: Legacy GAS proxy
        res = await gasPostWithTimeout({
          action: 'geminiAssist',
          mode: 'smartChat',
          memberName: user ? user.name : 'بسام',
          prompt: quizPrompt
        }, 22000);

        if (res && (res.ok || res.status === 'ok') && res.reply) {
          const cleaned = String(res.reply).replace(/```json/gi, '').replace(/```/g, '').trim();
          const sIdx = cleaned.indexOf('{');
          const eIdx = cleaned.lastIndexOf('}');
          if (sIdx > -1 && eIdx > sIdx) {
            const parsed = JSON.parse(cleaned.slice(sIdx, eIdx + 1));
            const rawQs = Array.isArray(parsed.questions) ? parsed.questions : [];
            const validQs = rawQs
              .filter(item => item && item.q && Array.isArray(item.options) && item.options.length >= 2)
              .map(item => ({
                q: String(item.q).trim(),
                options: item.options.slice(0, 4).map(o => String(o).trim()),
                answerIndex: Math.min(Math.max(0, Number(item.answerIndex || 0)), Math.min(4, item.options.length) - 1)
              }));
            if (validQs.length >= Math.min(3, reqCount)) {
              return { ok: true, quiz: { questions: validQs.slice(0, reqCount) }, engine: 'gemini-live' };
            }
          }
        }
      } else {
        const gasMode = isChat ? 'smartChat' : mode;
        const finalPrompt = isChat
          ? buildLiveSmartPrompt({ prompt, chatHistory, activeGameGuide })
          : prompt;
        const membersList = (DarState.state.data && DarState.state.data.members || []).map(m => m.name);

        // Try fast Supabase Edge Function first
        const edgeRes = await callBsmAiEdge({
          mode: gasMode,
          prompt: finalPrompt,
          topic,
          count,
          context: { members: membersList }
        }, 16000);

        if (edgeRes && edgeRes.ok) {
          if (isChat && edgeRes.reply) {
            const cleanReply = String(edgeRes.reply).replace(/\*\*/g, '').replace(/^#+\s*/gm, '').trim();
            if (cleanReply) return { ok: true, reply: cleanReply, engine: 'gemini-live', model: edgeRes.model || 'gemini-3.5-flash-lite', latencyMs: Number(edgeRes.latencyMs || 0) };
          } else if (!isChat) {
            return edgeRes;
          }
        }

        // Secondary fallback: Legacy GAS proxy
        const res = await gasPostWithTimeout({
          action: 'geminiAssist',
          mode: gasMode,
          memberName: user ? user.name : '',
          prompt: finalPrompt,
          topic,
          count
        }, 16000);

        if (res && (res.ok || res.status === 'ok')) {
          if (isChat) {
            const cleanReply = String(res.reply || '').replace(/\*\*/g, '').replace(/^#+\s*/gm, '').trim();
            if (cleanReply) return { ok: true, reply: cleanReply, engine: 'gemini-live' };
          } else {
            return res;
          }
        }
      }
    } catch (e) {}

    // 3. Deterministic Smart Local Fallback (only if both Edge Function & GAS are unreachable)
    return localBsmAiFallback(mode, prompt, topic, count);
  }

  function localBsmAiFallback(mode, prompt, topic, count) {
    if (mode === 'quizGen') {
      const bank = [
        { q: 'ما هي السورة التي تُعرف بقلب القرآن؟', options: ['البقرة', 'يس', 'الرحمن', 'الملك'], answerIndex: 1 },
        { q: 'في أي عام تأسست الدولة السعودية الأولى (يوم التأسيس)؟', options: ['1727م', '1932م', '1818م', '1902م'], answerIndex: 0 },
        { q: 'ما معنى المثل الشعبي «اللي ما يعرف الصقر يشويه»؟', options: ['جهل قيمة الشيء الثمين', 'حب الصيد', 'سرعة الغضب', 'كرم الضيافة'], answerIndex: 0 },
        { q: 'ما هو أكبر كوكب في المجموعة الشمسية؟', options: ['زحل', 'الأرض', 'المشتري', 'المريخ'], answerIndex: 2 },
        { q: 'كم عدد سور القرآن الكريم؟', options: ['110 سورة', '114 سورة', '120 سورة', '99 سورة'], answerIndex: 1 },
        { q: 'ما هي عاصمة المملكة العربية السعودية؟', options: ['جدة', 'الرياض', 'الدمام', 'المدينة المنورة'], answerIndex: 1 },
        { q: 'من هو الصحابي الملقّب بـ «الفاروق»؟', options: ['أبو بكر الصديق', 'عمر بن الخطاب', 'عثمان بن عفان', 'علي بن أبي طالب'], answerIndex: 1 },
        { q: 'أي مدينة سعودية تُلقّب بـ «عروس البحر الأحمر»؟', options: ['الخبر', 'جدة', 'ينبع', 'جازان'], answerIndex: 1 },
        { q: 'ما هو الشيء الذي يمشي بلا رجلين ويبكي بلا عينين؟', options: ['السحاب', 'القلم', 'الساعة', 'البحر'], answerIndex: 0 },
        { q: 'ما هي أطول سورة في القرآن الكريم؟', options: ['آل عمران', 'النساء', 'البقرة', 'المائدة'], answerIndex: 2 },
        { q: 'كم عدد أركان الإسلام؟', options: ['4 أركان', '5 أركان', '6 أركان', '7 أركان'], answerIndex: 1 },
        { q: 'ما هو المعدن السائل في درجة حرارة الغرفة؟', options: ['الذهب', 'الفضة', 'الزئبق', 'النحاس'], answerIndex: 2 },
        { q: 'في أي منطقة سعودية تقع «العُلا» ومدائن صالح؟', options: ['الرياض', 'المدينة المنورة', 'عسير', 'القصيم'], answerIndex: 1 },
        { q: 'ما هو أسرع حيوان بري في العالم؟', options: ['الأسد', 'الغزال', 'الفهد', 'الحصان'], answerIndex: 2 },
        { q: 'ما معنى المثل «الجار قبل الدار»؟', options: ['أهمية اختيار الجار الطيب', 'بناء بيت كبير', 'السفر مبكراً', 'توفير المال'], answerIndex: 0 },
        { q: 'من هو أول مؤذن في الإسلام؟', options: ['بلال بن رباح', 'زيد بن حارثة', 'أنس بن مالك', 'سلمان الفارسي'], answerIndex: 0 },
        { q: 'ما هو أكبر محيط في العالم؟', options: ['الأطلسي', 'الهندي', 'الهادئ', 'المتجمد الشمالي'], answerIndex: 2 },
        { q: 'كم عدد أيام السنة الكبيسة؟', options: ['364 يوماً', '365 يوماً', '366 يوماً', '360 يوماً'], answerIndex: 2 },
        { q: 'ما هي الغزوة التي وقعت في السنة الثانية للهجرة؟', options: ['غزوة بدر', 'غزوة أحد', 'غزوة الخندق', 'فتح مكة'], answerIndex: 0 },
        { q: 'ما هو العنصر الذي تتنفسه الكائنات الحية وتنتجه النباتات؟', options: ['النيتروجين', 'الأكسجين', 'الهيدروجين', 'الكربون'], answerIndex: 1 }
      ];
      const shuffled = bank.slice().sort(() => Math.random() - 0.5);
      const reqCount = Math.min(shuffled.length, Math.max(3, Number(count || 5)));
      return { ok: true, quiz: { questions: shuffled.slice(0, reqCount) }, engine: 'local-bank' };
    }
    if (mode === 'parseQatta') {
      const amtMatch = String(prompt).match(/(\d+(?:\.\d+)?)/);
      const amount = amtMatch ? Number(amtMatch[1]) : 100;
      const isCore = /أساسي|الاساسي|الوالدة|خادمة/.test(prompt);
      const parts = isCore ? window.DAR_CONFIG.CORE_MEMBERS : (DarState.state.data.members || []).map(m => m.name);
      return {
        ok: true,
        parsedQatta: {
          title: prompt.slice(0, 42) || 'قطة جديدة',
          type: /شهري|راتب|مجدولة/.test(prompt) ? 'مجدولة' : 'غير مجدولة',
          amountMode: /إجمالي|اجمالي|مجموع|توزع|وزع/.test(prompt) ? 'total' : 'perPerson',
          amount,
          participants: parts,
          message: `حياكم الله في دار سَرَّة 🌿\nتم فتح قطة جديدة: ${prompt.slice(0, 42)}\n${window.DAR_CONFIG.APP_URL}`
        }
      };
    }
    const user = DarState.state.currentUser;
    const myPays = (DarState.state.data.payments || []).filter(p => p.memberName === (user && user.name) && p.status === 'معتمد');
    const total = myPays.reduce((s, p) => s + DarState.num(p.amount), 0);
    const openMine = DarState.getVisibleQattat(false).filter(q => q.status === 'مفتوحة');
    if (/كم|دفع|إجمالي|اجمالي|مدفوع/.test(prompt)) {
      return { ok: true, reply: `أهلاً يا ${user.name} 🌿\nإجمالي مدفوعاتك المعتمدة في دار سَرَّة حتى الآن: ${DarState.formatMoney(total)} ريال عبر ${myPays.length} دفعة معتمدة.` };
    }
    if (/مفتوح|علي|قطة/.test(prompt)) {
      return {
        ok: true,
        reply: openMine.length
          ? `عندك حالياً ${openMine.length} قطة مفتوحة:\n` + openMine.map(q => `• ${q.title} (${DarState.formatMoney(DarState.getMemberShare(q, user.name))} ريال)`).join('\n')
          : `ما شاء الله يا ${user.name}! لا توجد عليك أي قطات مفتوحة حالياً ✓`
      };
    }
    return { ok: true, reply: `أهلاً بك في BSM Ai! يمكنك سؤالي عن إجمالي مدفوعاتك، القطات المفتوحة عليك، أو طلبات الوالدة. (وللأمور خارج المنصة ناقش فيها أبو ود 😄)` };
  }

  // ================= Anonymous BSM Ai QA Telemetry & Flag Reports (Option 1 + 2) =================
  async function logBsmAiQa({ id, q, a, engine = 'unknown', status = 'ok', latencyMs = 0, flagged = false } = {}) {
    const cleanQ = String(q || '').trim().slice(0, 280);
    const cleanA = String(a || '').trim().slice(0, 520);
    if (!cleanQ) return { ok: false };
    const safeId = String(id || `aiqa_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`).replace(/[^a-zA-Z0-9_-]/g, '');
    const key = safeId.startsWith('aiqa_') ? safeId : `aiqa_${safeId}`;
    const payload = {
      id: key,
      ts: new Date().toISOString(),
      q: cleanQ,
      a: cleanA,
      engine: String(engine || 'unknown').slice(0, 48),
      status: ['ok', 'fallback', 'error'].includes(status) ? status : 'ok',
      latencyMs: Math.max(0, Math.round(Number(latencyMs || 0))),
      flagged: Boolean(flagged)
    };
    if (isSupabase()) {
      try {
        await sbClient.from('app_settings').upsert(
          [{ key, value: JSON.stringify(payload), updated_at: payload.ts }],
          { onConflict: 'key' }
        );
        if (payload.flagged) {
          sendWebPush({
            title: '🤖 بلاغ خلل في BSM Ai (مجهول)',
            body: `سؤال: ${cleanQ.slice(0, 85)}`,
            tab: 'more',
            targetMembers: ['بسام']
          });
        }
        return { ok: true, id: key };
      } catch (e) {
        return { ok: false };
      }
    }
    try {
      const list = JSON.parse(localStorage.getItem('dar_aiqa_local') || '[]');
      const idx = list.findIndex(x => x && x.id === key);
      if (idx > -1) list[idx] = payload;
      else list.unshift(payload);
      localStorage.setItem('dar_aiqa_local', JSON.stringify(list.slice(0, 80)));
    } catch (e) {}
    return { ok: true, id: key };
  }

  async function fetchBsmAiQaLogs(limit = 80) {
    if (!DarState.isAdmin()) return [];
    const maxRows = Math.min(120, Math.max(10, Number(limit || 80)));
    if (isSupabase()) {
      try {
        const { data, error } = await sbClient
          .from('app_settings')
          .select('key, value, updated_at')
          .like('key', 'aiqa_%')
          .order('updated_at', { ascending: false })
          .limit(maxRows + 40);
        if (error || !Array.isArray(data)) return [];
        const parsed = [];
        const toPrune = [];
        data.forEach((row, idx) => {
          try {
            const obj = JSON.parse(row.value || '{}');
            if (!obj || !obj.q) return;
            obj.id = row.key;
            obj.ts = obj.ts || row.updated_at || '';
            if (idx < maxRows || obj.flagged) {
              parsed.push(obj);
            } else {
              toPrune.push(row.key);
            }
          } catch (e) {
            toPrune.push(row.key);
          }
        });
        if (toPrune.length) {
          sbClient.from('app_settings').delete().in('key', toPrune.slice(0, 40)).then(() => {}).catch(() => {});
        }
        return parsed.sort((a, b) => String(b.ts || '').localeCompare(String(a.ts || '')));
      } catch (e) {
        return [];
      }
    }
    try {
      return JSON.parse(localStorage.getItem('dar_aiqa_local') || '[]');
    } catch (e) {
      return [];
    }
  }

  async function deleteBsmAiQaLog(id) {
    if (!DarState.isAdmin() || !id) return { ok: false };
    const key = String(id).trim();
    if (!key.startsWith('aiqa_')) return { ok: false };
    if (isSupabase()) {
      const { error } = await sbClient.from('app_settings').delete().eq('key', key);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    try {
      const list = JSON.parse(localStorage.getItem('dar_aiqa_local') || '[]').filter(x => x && x.id !== key);
      localStorage.setItem('dar_aiqa_local', JSON.stringify(list));
    } catch (e) {}
    return { ok: true };
  }

  async function clearBsmAiQaLogs() {
    if (!DarState.isAdmin()) return { ok: false };
    if (isSupabase()) {
      const { error } = await sbClient.from('app_settings').delete().like('key', 'aiqa_%');
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    try { localStorage.removeItem('dar_aiqa_local'); } catch (e) {}
    return { ok: true };
  }

  return {
    initEngine,
    isSupabase,
    getSupabaseClient: () => sbClient,
    getClientInfo,
    login,
    register,
    loadAll,
    subscribeRealtime,
    updatePresenceTab,
    unsubscribeRealtime,
    uploadMedia,
    uploadMediaFile,
    uploadAudioFile,
    createQatta,
    submitPayment,
    reviewPayment,
    toggleQattaStatus,
    updateQatta,
    deleteQatta,
    addMomRequest,
    updateMomRequest,
    editMomRequestFull,
    claimMomRequestAtomic,
    releaseMomRequest,
    addMomRequestUpdate,
    checkAndReopenExpiredMomRequests,
    completeMomRequest,
    deleteMomRequest,
    linkMomRequestToQatta,
    addMemory,
    publishWeeklyChampionsPost,
    updateWeeklyChampionsPosterImage,
    toggleMemoryReaction,
    addMemoryComment,
    toggleCommentLike,
    updateMemory,
    updateMemoryMeta,
    deleteMemory,
    savePushSubscription,
    sendWebPush,
    setNewsV40Mode,
    saveCelebrationConfig,
    deleteCelebrationItem,
    toggleCelebrationBlessing,
    addCelebrationWish,
    deleteCelebrationWish,
    updateGathering,
    createGathering,
    votePoll,
    createPoll,
    saveGameScore,
    saveGameScoreForMember,
    formatPlaysAr,
    parseScoreDetails,
    fetchGameRoom,
    fetchGameRoomsByPrefix,
    saveGameRoom,
    mutateGameRoom,
    gradeInsanWithAI,
    saveSettings,
    getSaudiDateKey,
    getSaudiFridayWeekKey,
    getWeekDateKeys,
    getMemberWeeklyGamePlays,
    getDailyScoresForDate,
    hasCompletedDailyInCloud,
    getMemberStreaks,
    saveMemberStreaks,
    recordDailyEngagement,
    fetchDailyEngagement,
    getDailyEngagementReport,
    updateMember,
    resetMemberPin,
    saveMyGenderOnce,
    requestNameChange,
    adminReviewNameRequest,
    adminUpdateMemberProfile,
    askBsmAi,
    pingBsmAiEdge,
    transcribeAudioWithAI,
    saveVoiceTranscript,
    generateConnectionsWithAI,
    logBsmAiQa,
    fetchBsmAiQaLogs,
    deleteBsmAiQaLog,
    clearBsmAiQaLogs
  };
})();
