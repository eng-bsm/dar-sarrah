/**
 * دار سَرَّة — ميدان التحدي المجهول ⚔️🎭 (v78)
 * - 1 ضد 1 لايف بدون كشف هوية الخصم حتى نهاية المباراة (لحظة «🎭 كشف القناع!»)
 * - لعبتان في ميدان واحد بإطلاق مرحلي:
 *   1) ❌⭕ إكس أو المتلاشية (Infinite X-O) — تُدشّن أولاً للعائلة
 *   2) 🔵🟡 أربع في صف (Connect 4) — متاحة للتجربة أولاً وتُدشّن لاحقاً بضغطة زر
 * - نفس نظام الإتاحة والتدشين الرسمي للعائلة (أدمن + مختبرين + إشعار فوري + منشور ساحة الدار)
 * - مؤقت 15 ثانية لكل حركة + إيموجي صامت (😂 🔥 👀 🤯) + وضع تدريب سريع
 */
window.DarMysteryDuel = (() => {
  const ROOM_PREFIX = 'mystery_duel';
  const ROOM_KEY = 'mystery_duel';
  const ROOM_KEYS = [
    'mystery_duel',
    'mystery_duel_2',
    'mystery_duel_3',
    'mystery_duel_4',
    'mystery_duel_5',
    'mystery_duel_6',
    'mystery_duel_7',
    'mystery_duel_8',
    'mystery_duel_9',
    'mystery_duel_10'
  ];
  const GAME_KEY = 'التحدي المجهول';
  const MODE_SETTING_KEY = 'وضع_التحدي_المجهول';
  const C4_MODE_SETTING_KEY = 'وضع_اربع_في_صف';
  const TESTERS_SETTING_KEY = 'مختبرو_التحدي_المجهول';
  const LAUNCH_AT_KEY = 'تاريخ_تدشين_التحدي_المجهول';
  const C4_LAUNCH_AT_KEY = 'تاريخ_تدشين_اربع_في_صف';
  const LAST_PUSH_KEY = 'آخر_إشعار_تحدي_مجهول';

  const WAIT_LIMIT_MS = 60000;
  const TURN_LIMIT_MS = 15000;
  const PLAYING_STALE_MS = 4 * 60 * 1000; // Auto-recycle abandoned live tables after 4 min
  const FINISHED_RECYCLE_MS = 2 * 60 * 1000; // Finished tables free to recycle after 2 min (or once both players leave)
  const FINISHED_SHOW_MS = 5 * 60 * 1000;
  const PUSH_COOLDOWN_MS = 2 * 60 * 1000; // 2 min cooldown to prevent push spam
  const C4_ROWS = 6;
  const C4_COLS = 7;

  const MASK_PERSONAS = [
    '🎭 المقنّع الذهبي',
    '🥷 الشبح الغامض',
    '🦅 الصقر المقنّع',
    '🦊 الثعلب المجهول',
    '👑 فارس الظل',
    '⚡ المتحدي الخفي'
  ];

  const XO_LINES = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6]
  ];

  let selectedGame = 'xo'; // 'xo' | 'c4'
  let clockInterval = null;
  let pollInterval = null;
  let lastSeenEmojiTs = 0;
  let lastSeenMatchId = '';
  let finaleStageByMatch = {}; // matchId -> 'board_win' | 'unmask' | 'revealed'
  let revealAnimatedMatchIds = new Set();
  let showFinalBoardMatchIds = new Set();
  let dismissedMatchIds = new Set();
  let revealTimer = null;
  let pendingMoveLock = false;
  let pendingMoveRoomKey = '';
  let lastPollSnap = '';
  let tempSelectedTesters = new Set();

  // Practice mode (local AI warmup, zero live room mutations)
  let practice = null;
  let practiceAiTimer = null;

  function normName(s) {
    return String(s || '').trim().toLowerCase();
  }

  function getMe() {
    return (DarState.state.currentUser && DarState.state.currentUser.name) || '';
  }

  // ================= ACCESS CONTROL & PHASED LAUNCH =================
  function getMode() {
    const settings = (DarState.state.data && DarState.state.data.settings) || {};
    const raw = String(settings[MODE_SETTING_KEY] || 'admin_only').trim().toLowerCase();
    return raw === 'live' ? 'live' : 'admin_only';
  }

  function getC4Mode() {
    const settings = (DarState.state.data && DarState.state.data.settings) || {};
    const raw = String(settings[C4_MODE_SETTING_KEY] || 'admin_only').trim().toLowerCase();
    return raw === 'live' ? 'live' : 'admin_only';
  }

  function getTesters() {
    const settings = (DarState.state.data && DarState.state.data.settings) || {};
    const raw = settings[TESTERS_SETTING_KEY];
    if (!raw) return [];
    if (Array.isArray(raw)) return raw.map(x => String(x || '').trim()).filter(Boolean);
    try {
      const parsed = JSON.parse(String(raw));
      if (Array.isArray(parsed)) return parsed.map(x => String(x || '').trim()).filter(Boolean);
    } catch (_) {}
    return String(raw).split(/[,،\n]+/).map(s => s.trim()).filter(Boolean);
  }

  function isTester(user = DarState.state.currentUser) {
    if (!user) return false;
    const me = normName(user.name);
    return getTesters().some(t => normName(t) === me);
  }

  function canAccess(user = DarState.state.currentUser) {
    if (!user) return false;
    if (DarState.isPrimaryAdmin && DarState.isPrimaryAdmin(user)) return true;
    if (DarState.isMomAccount && DarState.isMomAccount(user)) return false;
    if (getMode() === 'live') return true;
    return isTester(user);
  }

  function canAccessC4(user = DarState.state.currentUser) {
    if (!canAccess(user)) return false;
    if (DarState.isPrimaryAdmin && DarState.isPrimaryAdmin(user)) return true;
    if (getC4Mode() === 'live') return true;
    return isTester(user);
  }

  function isInvitedTesterOnly() {
    return Boolean(
      DarState.state.currentUser &&
      !DarState.isPrimaryAdmin() &&
      getMode() !== 'live' &&
      canAccess()
    );
  }

  function getGameTitleAr(gType) {
    return gType === 'c4' ? 'أربع في صف 🔵🟡' : 'إكس أو المتلاشية ❌⭕';
  }

  function getMyWinsCount() {
    const me = normName(getMe());
    const row = (DarState.state.data.games || []).find(g => g.game === GAME_KEY && normName(g.memberName) === me);
    return row ? Math.max(0, Math.round(DarState.num(row.score))) : 0;
  }

  // ================= ADMIN ACCESS & 2-STAGE OFFICIAL LAUNCH SHEET =================
  function openAccessSheet() {
    if (!DarState.isPrimaryAdmin()) {
      DarUI.toast('صلاحيات الإتاحة والتدشين مخصصة للأدمن الرئيسي فقط');
      return;
    }
    const mode = getMode();
    const c4Mode = getC4Mode();
    const testers = getTesters();
    tempSelectedTesters = new Set(testers.map(normName));
    const allMembers = (DarState.state.data.members || []).filter(m => !DarState.isPrimaryAdmin(m) && !DarState.isMomAccount(m));

    const renderListHtml = (filterStr = '') => {
      const q = normName(filterStr);
      const list = allMembers.filter(m => {
        if (!q) return true;
        return normName(m.name).includes(q) || normName(DarState.displayName(m.name)).includes(q);
      });
      if (!list.length) return '<div class="text-xs text-muted" style="text-align:center;padding:10px;">لا توجد نتائج مطابقة</div>';
      return list.map(m => {
        const key = normName(m.name);
        const checked = tempSelectedTesters.has(key);
        const dName = DarState.displayName(m.name);
        const safeJsArg = String(m.name).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
        return `
          <label style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:14px;border:1.5px solid ${checked ? '#0066CC' : 'rgba(0,31,94,0.12)'};background:${checked ? 'rgba(0,102,204,0.08)' : '#FFFFFF'};cursor:pointer;">
            <div style="display:flex;align-items:center;gap:9px;min-width:0;">
              <input type="checkbox" ${checked ? 'checked' : ''} onchange="DarMysteryDuel.toggleTesterCheck('${safeJsArg}', this.checked)" style="width:19px;height:19px;accent-color:#0066CC;cursor:pointer;" />
              <div style="min-width:0;">
                <div style="font-size:14px;font-weight:800;color:var(--se-navy-900);">${DarState.esc(dName)}</div>
                ${dName !== m.name ? `<div style="font-size:11px;color:var(--se-ink-500);">${DarState.esc(m.name)}</div>` : ''}
              </div>
            </div>
            <span class="badge ${checked ? 'badge-success' : 'badge-muted'}" style="font-size:10.5px;">${checked ? '✓ يشوف الميدان' : 'مخفي عنه'}</span>
          </label>
        `;
      }).join('');
    };

    const launchBlockHtml = mode !== 'live' ? `
      <div class="stack-xs" style="background:rgba(255,255,255,0.82);padding:10px;border-radius:12px;border:1px solid rgba(0,31,94,0.1);margin-bottom:9px;">
        <div style="font-size:12px;font-weight:800;color:#001F5E;">🎉 المرحلة 1 — تدشين الميدان بـ «❌⭕ إكس أو المتلاشية»:</div>
        <div style="font-size:11px;color:#4A608B;">(ستبقى «🔵🟡 أربع في صف» مخفية كـ «قريباً» إلى أن تدشّنها لاحقاً بضغطة زر!)</div>
        <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:700;color:#1E293B;cursor:pointer;">
          <input type="checkbox" id="mdLaunchPushChk" checked style="width:17px;height:17px;accent-color:#0066CC;" />
          <span>🔔 إرسال إشعار فوري لجوالات العائلة</span>
        </label>
        <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:700;color:#1E293B;cursor:pointer;">
          <input type="checkbox" id="mdLaunchPostChk" checked style="width:17px;height:17px;accent-color:#0066CC;" />
          <span>📣 نشر منشور تدشين في ساحة الدار (تقدر تعدّله بأي وقت)</span>
        </label>
        <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:700;color:#1E293B;cursor:pointer;">
          <input type="checkbox" id="mdLaunchResetChk" checked style="width:17px;height:17px;accent-color:#DC2626;" />
          <span>🧹 تصفير انتصارات التجربة قبل التدشين</span>
        </label>
      </div>
      <button type="button" id="mdLaunchOfficialBtn" class="btn btn-gold btn-block btn-sm" style="font-weight:900;" onclick="DarMysteryDuel.launchOfficial()">
        🚀 تدشين «التحدي المجهول — إكس أو» للجميع الآن
      </button>
    ` : (c4Mode !== 'live' ? `
      <div class="stack-xs" style="background:rgba(255,255,255,0.85);padding:10px;border-radius:12px;border:1px solid rgba(0,31,94,0.1);margin-bottom:9px;">
        <div style="font-size:12.5px;font-weight:800;color:#047857;">✅ إكس أو المتلاشية مفتوحة الآن لجميع العائلة</div>
        <div style="font-size:12px;font-weight:800;color:#001F5E;margin-top:4px;">🎉 المرحلة 2 — تدشين «🔵🟡 أربع في صف» للجميع:</div>
        <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:700;color:#1E293B;cursor:pointer;">
          <input type="checkbox" id="mdC4PushChk" checked style="width:17px;height:17px;accent-color:#0066CC;" />
          <span>🔔 إرسال إشعار فوري بوصول «أربع في صف»</span>
        </label>
        <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:700;color:#1E293B;cursor:pointer;">
          <input type="checkbox" id="mdC4PostChk" checked style="width:17px;height:17px;accent-color:#0066CC;" />
          <span>📣 نشر منشور تدشين في ساحة الدار</span>
        </label>
      </div>
      <div class="stack-xs">
        <button type="button" id="mdLaunchC4Btn" class="btn btn-gold btn-block btn-sm" style="font-weight:900;" onclick="DarMysteryDuel.launchC4Official()">
          🚀 تدشين «أربع في صف 🔵🟡» للجميع الآن
        </button>
        <button type="button" class="btn btn-soft btn-xs" onclick="DarMysteryDuel.setMode('admin_only')">🔒 إرجاع الميدان بالكامل لوضع التجربة</button>
      </div>
    ` : `
      <div style="font-size:12.5px;font-weight:800;color:#047857;margin-bottom:8px;">
        ✅ «إكس أو المتلاشية» + «أربع في صف» مفتوحتان الآن لجميع العائلة 🚀
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button type="button" class="btn btn-soft btn-xs" onclick="DarMysteryDuel.setC4Mode('admin_only')">🔒 إخفاء «أربع في صف» فقط</button>
        <button type="button" class="btn btn-soft btn-xs" onclick="DarMysteryDuel.setMode('admin_only')">🔒 إرجاع الميدان لوضع التجربة</button>
      </div>
    `);

    const html = `
      <div class="stack-md">
        <div style="padding:12px 13px;border-radius:16px;background:linear-gradient(135deg,rgba(0,31,94,0.07),rgba(0,181,226,0.13));border:1.5px solid rgba(0,102,204,0.32);">
          <div style="font-size:13.5px;font-weight:800;color:var(--se-navy-900);margin-bottom:8px;">
            ${mode === 'live'
              ? (c4Mode === 'live' ? '🚀 الوضع الحالي: الميدان كامل مفتوح للعائلة' : '🚀 الوضع الحالي: إكس أو مفتوحة للجميع (أربع في صف قريباً)')
              : '🔒 الوضع الحالي: وضع التجربة الخاص (الأدمن + المختبرين فقط)'}
          </div>
          ${launchBlockHtml}
        </div>

        <div class="stack-xs">
          <div class="row-between">
            <strong style="font-size:13.5px;color:var(--se-navy-900);">👥 اختر من يجرّب معك لايف الآن:</strong>
            <span class="badge badge-info" id="mdTestersCountBadge">${tempSelectedTesters.size} مختبر</span>
          </div>
          <input type="search" id="mdTesterSearch" class="input" placeholder="ابحث باسم العضو..." oninput="DarMysteryDuel.filterTesterList(this.value)" />
        </div>

        <div id="mdTestersList" class="stack-xs" style="max-height:32vh;overflow-y:auto;padding-left:2px;">
          ${renderListHtml('')}
        </div>

        <div style="display:flex;gap:8px;">
          <button type="button" class="btn btn-primary" style="flex:1;" onclick="DarMysteryDuel.saveTesters()">💾 حفظ المختبرين الآن</button>
          <button type="button" class="btn btn-soft" onclick="DarUI.closeSheet()">إغلاق</button>
        </div>
      </div>
    `;

    DarMysteryDuel._renderTesterListFn = renderListHtml;
    DarUI.openSheet({
      title: '👑 صلاحيات وتدشين «ميدان التحدي المجهول»',
      subtitle: 'جرّب مع مختبرين الآن، ثم دشّن «إكس أو» أولاً و«أربع في صف» متى ما بغيت 🚀',
      html
    });
  }

  function toggleTesterCheck(memberName, isChecked) {
    const key = normName(memberName);
    if (isChecked) tempSelectedTesters.add(key);
    else tempSelectedTesters.delete(key);
    const badge = document.getElementById('mdTestersCountBadge');
    if (badge) badge.textContent = `${tempSelectedTesters.size} مختبر`;
    const searchEl = document.getElementById('mdTesterSearch');
    filterTesterList(searchEl ? searchEl.value : '');
  }

  function filterTesterList(q) {
    const box = document.getElementById('mdTestersList');
    if (box && DarMysteryDuel._renderTesterListFn) {
      box.innerHTML = DarMysteryDuel._renderTesterListFn(q || '');
    }
  }

  async function saveTesters() {
    if (!DarState.isPrimaryAdmin()) return;
    const allMembers = DarState.state.data.members || [];
    const exactNames = [];
    tempSelectedTesters.forEach(k => {
      const m = allMembers.find(x => normName(x.name) === k);
      if (m) exactNames.push(m.name);
    });
    try {
      await DarAPI.saveSettings({ [TESTERS_SETTING_KEY]: JSON.stringify(exactNames) });
      DarUI.closeSheet();
      DarUI.toast(exactNames.length
        ? `✅ تم منح صلاحية تجربة التحدي المجهول لـ ${exactNames.length} عضو — يظهر لهم الآن فوراً!`
        : '🔒 تم حصر الميدان على الأدمن فقط ✓');
      if (window.DarViews && DarViews.Games) DarViews.Games.render();
    } catch (err) {
      DarUI.toast(err.message || 'تعذر حفظ الصلاحيات');
    }
  }

  async function launchOfficial() {
    if (!DarState.isPrimaryAdmin()) return;
    const sendPush = Boolean(document.getElementById('mdLaunchPushChk')?.checked);
    const publishPost = Boolean(document.getElementById('mdLaunchPostChk')?.checked);
    const resetScores = Boolean(document.getElementById('mdLaunchResetChk')?.checked);
    if (!confirm('تأكيد تدشين «ميدان التحدي المجهول — إكس أو المتلاشية» لجميع أفراد العائلة الآن؟ 🚀')) return;

    const btn = document.getElementById('mdLaunchOfficialBtn');
    if (btn) { btn.disabled = true; btn.textContent = 'جاري التدشين الرسمي...'; }
    try {
      if (resetScores && DarAPI.isSupabase && DarAPI.isSupabase()) {
        const sb = DarAPI.getSupabaseClient();
        if (sb) await sb.from('game_scores').delete().eq('game_key', GAME_KEY);
      }
      await DarAPI.saveSettings({
        [MODE_SETTING_KEY]: 'live',
        [C4_MODE_SETTING_KEY]: 'admin_only',
        [LAUNCH_AT_KEY]: new Date().toISOString()
      });

      if (publishPost && DarAPI.addMemory) {
        await DarAPI.addMemory({
          kind: 'خبر',
          title: '⚔️🎭 وصل «ميدان التحدي المجهول» في دار سَرَّة!',
          body: 'بشرى حلوة لكل العائلة 🔥\nدشّنا اليوم تحدي 1 ضد 1 لايف بدون كشف هوية الخصم — نبدأ بلعبة «❌⭕ إكس أو المتلاشية» (3 علامات فقط والرابعة تمسح أقدم علامة، مستحيل تعادل!).\nادخل واضغط «ابحث عن خصم مجهول»… وما راح تدري مين يلعب ضدك إلا بلحظة «🎭 كشف القناع» بعد نهاية المباراة! 👀😂',
          eventDate: new Date().toISOString().slice(0, 10),
          isAnnual: false,
          majlis: 'all',
          skipPush: true
        });
      }

      if (sendPush && DarAPI.sendWebPush) {
        DarAPI.sendWebPush({
          title: '⚔️🎭 تحدي جديد وصل لدار سَرَّة!',
          body: 'انفتح «ميدان التحدي المجهول — إكس أو المتلاشية» لايف! ادخل والعب ضد خصم مجهول واكشف القناع بعد الفوز 🔥',
          tab: 'games',
          excludeMember: getMe(),
          targetMembers: DarAPI.getEligiblePushTargetsForMajlis ? DarAPI.getEligiblePushTargetsForMajlis('all') : []
        });
      }

      DarUI.closeSheet();
      if (window.DarUI && DarUI.playSound) DarUI.playSound('fanfare');
      DarUI.toast('🚀 تم تدشين «ميدان التحدي المجهول — إكس أو» لجميع العائلة! 🎉');
      if (window.DarApp && DarApp.refreshData) await DarApp.refreshData(false);
      else if (window.DarViews && DarViews.Games) DarViews.Games.render();
    } catch (err) {
      DarUI.toast(err.message || 'تعذر إتمام التدشين، حاول مرة أخرى');
      if (btn) { btn.disabled = false; btn.textContent = '🚀 تدشين «التحدي المجهول — إكس أو» للجميع الآن'; }
    }
  }

  async function launchC4Official() {
    if (!DarState.isPrimaryAdmin()) return;
    const sendPush = Boolean(document.getElementById('mdC4PushChk')?.checked);
    const publishPost = Boolean(document.getElementById('mdC4PostChk')?.checked);
    if (!confirm('تأكيد تدشين لعبة «🔵🟡 أربع في صف» داخل ميدان التحدي المجهول لجميع العائلة الآن؟ 🚀')) return;

    const btn = document.getElementById('mdLaunchC4Btn');
    if (btn) { btn.disabled = true; btn.textContent = 'جاري تدشين أربع في صف...'; }
    try {
      await DarAPI.saveSettings({
        [MODE_SETTING_KEY]: 'live',
        [C4_MODE_SETTING_KEY]: 'live',
        [C4_LAUNCH_AT_KEY]: new Date().toISOString()
      });

      if (publishPost && DarAPI.addMemory) {
        await DarAPI.addMemory({
          kind: 'خبر',
          title: '🔵🟡 وصلت لعبة «أربع في صف» في ميدان التحدي المجهول!',
          body: 'أضفنا اليوم اللعبة الثانية في «⚔️ ميدان التحدي المجهول»: لعبة «🔵🟡 أربع في صف» لايف 1 ضد 1 ضد خصم مجهول!\nاختر العمود الصح، اصنع 4 متتالية، واكشف قناع خصمك بعد النهاية 🎭🔥',
          eventDate: new Date().toISOString().slice(0, 10),
          isAnnual: false,
          majlis: 'all',
          skipPush: true
        });
      }

      if (sendPush && DarAPI.sendWebPush) {
        DarAPI.sendWebPush({
          title: '🔵🟡 لعبة «أربع في صف» انفتحت في الميدان!',
          body: 'ادخل «ميدان التحدي المجهول» وجرّب أربع في صف لايف ضد خصم مجهول من العائلة 🎭⚔️',
          tab: 'games',
          excludeMember: getMe(),
          targetMembers: DarAPI.getEligiblePushTargetsForMajlis ? DarAPI.getEligiblePushTargetsForMajlis('all') : []
        });
      }

      DarUI.closeSheet();
      if (window.DarUI && DarUI.playSound) DarUI.playSound('fanfare');
      DarUI.toast('🚀 تم تدشين «أربع في صف 🔵🟡» لجميع العائلة! 🎉');
      if (window.DarApp && DarApp.refreshData) await DarApp.refreshData(false);
      else if (window.DarViews && DarViews.Games) DarViews.Games.render();
    } catch (err) {
      DarUI.toast(err.message || 'تعذر إتمام تدشين أربع في صف');
      if (btn) { btn.disabled = false; btn.textContent = '🚀 تدشين «أربع في صف 🔵🟡» للجميع الآن'; }
    }
  }

  async function setMode(nextMode) {
    if (!DarState.isPrimaryAdmin()) return;
    const clean = nextMode === 'live' ? 'live' : 'admin_only';
    try {
      await DarAPI.saveSettings({ [MODE_SETTING_KEY]: clean });
      DarUI.closeSheet();
      DarUI.toast(clean === 'live' ? '🚀 تم فتح الميدان للجميع' : '🔒 تم إرجاع الميدان لوضع التجربة الخاص');
      if (window.DarViews && DarViews.Games) DarViews.Games.render();
    } catch (err) {
      DarUI.toast(err.message || 'تعذر حفظ الإعداد');
    }
  }

  async function setC4Mode(nextMode) {
    if (!DarState.isPrimaryAdmin()) return;
    const clean = nextMode === 'live' ? 'live' : 'admin_only';
    try {
      await DarAPI.saveSettings({ [C4_MODE_SETTING_KEY]: clean });
      DarUI.closeSheet();
      DarUI.toast(clean === 'live' ? '🚀 تم فتح «أربع في صف» للجميع' : '🔒 تم إرجاع «أربع في صف» لوضع التجربة (قريباً)');
      if (window.DarViews && DarViews.Games) DarViews.Games.render();
    } catch (err) {
      DarUI.toast(err.message || 'تعذر حفظ الإعداد');
    }
  }

  // ================= MULTI-TABLE LIVE ROOM HELPERS =================
  function getRoomByKey(roomKey) {
    const rooms = (DarState.state.data && DarState.state.data.gameRooms) || {};
    return rooms[roomKey] || { status: 'idle', state: {} };
  }

  function isDismissedByMe(st) {
    const me = normName(getMe());
    if (!me || !st) return false;
    if (st.matchId && dismissedMatchIds.has(st.matchId)) return true;
    const arr = Array.isArray(st.dismissedBy) ? st.dismissedBy : [];
    return arr.some(n => normName(n) === me);
  }

  function isRoomWaitingFresh(r) {
    if (!r || r.status !== 'waiting') return false;
    const st = r.state || {};
    const createdAt = Number(st.createdAt || 0);
    if (!st.p1 || !createdAt) return false;
    return (Date.now() - createdAt) <= (WAIT_LIMIT_MS + 5000);
  }

  function isRoomPlayingFresh(r) {
    if (!r || r.status !== 'playing') return false;
    const st = r.state || {};
    const startedAt = Number(st.startedAt || 0);
    if (!st.p1 || !st.p2 || !startedAt) return false;
    return (Date.now() - startedAt) < PLAYING_STALE_MS;
  }

  function isRoomFinishedForMe(r) {
    if (!r || r.status !== 'finished') return false;
    const st = r.state || {};
    if (!st.matchId || getMySlot(st) === 0) return false;
    if (isDismissedByMe(st)) return false;
    const finishedAt = Number(st.finishedAt || 0);
    if (finishedAt && (Date.now() - finishedAt) > FINISHED_SHOW_MS) return false;
    return true;
  }

  function areBothPlayersDismissed(st) {
    if (!st || !st.p1 || !st.p2) return true;
    const arr = Array.isArray(st.dismissedBy) ? st.dismissedBy.map(normName) : [];
    return arr.includes(normName(st.p1)) && arr.includes(normName(st.p2));
  }

  function isRoomFreeToReuse(r, allowRecentFinished = false) {
    if (!r || !r.status || r.status === 'idle') return true;
    if (r.status === 'waiting') return !isRoomWaitingFresh(r);
    if (r.status === 'playing') return !isRoomPlayingFresh(r);
    if (r.status === 'finished') {
      const st = r.state || {};
      if (areBothPlayersDismissed(st)) return true;
      const finishedAt = Number(st.finishedAt || 0);
      if (!finishedAt || (Date.now() - finishedAt) > FINISHED_RECYCLE_MS) return true;
      return Boolean(allowRecentFinished);
    }
    return true;
  }

  function getMySlot(st) {
    const me = normName(getMe());
    if (!me || !st) return 0;
    if (normName(st.p1) === me) return 1;
    if (normName(st.p2) === me) return 2;
    return 0;
  }

  function getMyActiveContext() {
    let waitingHit = null;
    let finishedHit = null;
    for (let i = 0; i < ROOM_KEYS.length; i++) {
      const rk = ROOM_KEYS[i];
      const r = getRoomByKey(rk);
      const st = r.state || {};
      if (isRoomPlayingFresh(r) && getMySlot(st) > 0) {
        return { roomKey: rk, room: r, state: st, phase: 'playing', mySlot: getMySlot(st) };
      }
      if (!waitingHit && isRoomWaitingFresh(r) && getMySlot(st) === 1) {
        waitingHit = { roomKey: rk, room: r, state: st, phase: 'waiting', mySlot: 1 };
      }
      if (isRoomFinishedForMe(r)) {
        const finAt = Number(st.finishedAt || 0);
        if (!finishedHit || finAt > Number(finishedHit.state.finishedAt || 0)) {
          finishedHit = { roomKey: rk, room: r, state: st, phase: 'finished', mySlot: getMySlot(st) };
        }
      }
    }
    return waitingHit || finishedHit || null;
  }

  function getJoinableWaitingRooms(preferredGame = '') {
    const me = normName(getMe());
    const list = [];
    for (let i = 0; i < ROOM_KEYS.length; i++) {
      const rk = ROOM_KEYS[i];
      const r = getRoomByKey(rk);
      if (!isRoomWaitingFresh(r)) continue;
      const st = r.state || {};
      if (normName(st.p1) === me) continue;
      if (st.gameType === 'c4' && !canAccessC4()) continue;
      if (preferredGame && st.gameType !== preferredGame) continue;
      list.push({ roomKey: rk, room: r, state: st });
    }
    list.sort((a, b) => Number(a.state.createdAt || 0) - Number(b.state.createdAt || 0));
    return list;
  }

  function getLivePlayingCount() {
    let count = 0;
    for (let i = 0; i < ROOM_KEYS.length; i++) {
      if (isRoomPlayingFresh(getRoomByKey(ROOM_KEYS[i]))) count++;
    }
    return count;
  }

  function getWaitingCount() {
    return getJoinableWaitingRooms().length;
  }

  function isWaitingRoomLive() {
    return getJoinableWaitingRooms().length > 0;
  }

  function isInActiveMatch() {
    const ctx = getMyActiveContext();
    return Boolean(ctx && (ctx.phase === 'playing' || ctx.phase === 'waiting'));
  }

  async function syncRooms() {
    if (window.DarAPI && DarAPI.fetchGameRoomsByPrefix) {
      return DarAPI.fetchGameRoomsByPrefix(ROOM_PREFIX);
    }
    if (window.DarAPI && DarAPI.fetchGameRoom) {
      return DarAPI.fetchGameRoom(ROOM_KEY);
    }
    return {};
  }

  function pickMask(exclude = '') {
    const pool = MASK_PERSONAS.filter(m => m !== exclude);
    return pool[Math.floor(Math.random() * pool.length)] || MASK_PERSONAS[0];
  }

  function createEmptyC4() {
    return Array.from({ length: C4_ROWS }, () => Array(C4_COLS).fill(0));
  }

  function checkXOWin(board) {
    for (let i = 0; i < XO_LINES.length; i++) {
      const [a, b, c] = XO_LINES[i];
      if (board[a] && board[a] === board[b] && board[a] === board[c]) {
        return { winner: board[a], line: XO_LINES[i] };
      }
    }
    return null;
  }

  function getC4DropRow(board, col) {
    for (let r = C4_ROWS - 1; r >= 0; r--) {
      if (board[r] && board[r][col] === 0) return r;
    }
    return -1;
  }

  function checkC4Win(board) {
    const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
    for (let r = 0; r < C4_ROWS; r++) {
      for (let c = 0; c < C4_COLS; c++) {
        const p = board[r][c];
        if (!p) continue;
        for (let d = 0; d < dirs.length; d++) {
          const [dr, dc] = dirs[d];
          const cells = [[r, c]];
          for (let k = 1; k < 4; k++) {
            const nr = r + dr * k;
            const nc = c + dc * k;
            if (nr >= 0 && nr < C4_ROWS && nc >= 0 && nc < C4_COLS && board[nr][nc] === p) {
              cells.push([nr, nc]);
            }
          }
          if (cells.length === 4) return { winner: p, cells };
        }
      }
    }
    return null;
  }

  // ================= LIVE MATCHMAKING & GAMEPLAY ACTIONS =================
  function selectGame(gType) {
    if (gType === 'c4' && !canAccessC4()) {
      DarUI.toast('⏳ لعبة «أربع في صف» قادمة قريباً بعد تدشين إكس أو المتلاشية! 🔥');
      return;
    }
    selectedGame = gType === 'c4' ? 'c4' : 'xo';
    if (window.DarUI && DarUI.playSound) DarUI.playSound('tap');
    rerender();
  }

  async function sendAnonymousQueuePush(gType) {
    if (!window.DarAPI || !DarAPI.sendWebPush) return;
    const settings = (DarState.state.data && DarState.state.data.settings) || {};
    const lastPush = Number(settings[LAST_PUSH_KEY] || 0);
    if (lastPush && (Date.now() - lastPush) < PUSH_COOLDOWN_MS) return;

    const me = getMe();
    let targets = [];
    if (getMode() === 'live') {
      targets = DarAPI.getEligiblePushTargetsForMajlis ? DarAPI.getEligiblePushTargetsForMajlis('all') : [];
    } else {
      const testers = getTesters();
      const primAdmin = (DarState.state.data.members || []).find(m => DarState.isPrimaryAdmin(m));
      const set = new Set(testers);
      if (primAdmin && primAdmin.name) set.add(primAdmin.name);
      targets = Array.from(set);
    }

    try {
      DarAPI.saveSettings({ [LAST_PUSH_KEY]: String(Date.now()) }).catch(() => {});
    } catch (e) {}

    DarAPI.sendWebPush({
      title: '⚔️🎭 خصم مجهول ينتظر تحدياً الآن!',
      body: `في شخص من العائلة ينتظر في «${getGameTitleAr(gType)}» — مين قدها يقبل التحدي الآن؟ 🔥`,
      tab: 'games',
      excludeMember: me,
      targetMembers: targets
    });
  }

  function buildNewWaitingState(me, gameType) {
    return {
      matchId: 'md_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      gameType,
      p1: me,
      p2: '',
      p1Mask: pickMask(),
      p2Mask: '',
      turn: 1,
      createdAt: Date.now(),
      startedAt: 0,
      finishedAt: 0,
      turnDeadline: 0,
      moveCount: 0,
      winner: 0,
      winReason: '',
      xoBoard: Array(9).fill(0),
      xoQueue1: [],
      xoQueue2: [],
      xoWinLine: [],
      c4Board: createEmptyC4(),
      c4LastDrop: null,
      c4WinCells: [],
      lastEmoji: null,
      recorded: false,
      dismissedBy: []
    };
  }

  async function dismissFinishedContextQuietly(ctx) {
    if (!ctx || ctx.phase !== 'finished' || !ctx.state || !ctx.state.matchId) return;
    const me = getMe();
    const targetMatchId = ctx.state.matchId;
    dismissedMatchIds.add(targetMatchId);
    try {
      await DarAPI.mutateGameRoom(ctx.roomKey, room => {
        const st = Object.assign({}, room.state || {});
        if (room.status !== 'finished' || st.matchId !== targetMatchId) return null;
        const arr = Array.isArray(st.dismissedBy) ? st.dismissedBy.slice() : [];
        if (!arr.some(n => normName(n) === normName(me))) arr.push(me);
        st.dismissedBy = arr;
        if (areBothPlayersDismissed(st)) {
          return { status: 'idle', state: {}, hostName: 'خصم مجهول 🎭' };
        }
        return { status: 'finished', state: st, hostName: 'خصم مجهول 🎭' };
      });
    } catch (e) {}
  }

  function findFreeRoomKey() {
    // 1) Prefer truly idle / expired / dismissed tables first
    for (let i = 0; i < ROOM_KEYS.length; i++) {
      const rk = ROOM_KEYS[i];
      if (isRoomFreeToReuse(getRoomByKey(rk), false)) return rk;
    }
    // 2) Fallback: recycle oldest finished table if all 10 tables are occupied
    let oldestFinishedKey = '';
    let oldestFinAt = Infinity;
    for (let i = 0; i < ROOM_KEYS.length; i++) {
      const rk = ROOM_KEYS[i];
      const r = getRoomByKey(rk);
      if (r && r.status === 'finished') {
        const t = Number((r.state && r.state.finishedAt) || 0);
        if (t < oldestFinAt) {
          oldestFinAt = t;
          oldestFinishedKey = rk;
        }
      }
    }
    return oldestFinishedKey || '';
  }

  async function startOrJoinLiveMatch() {
    if (!DarAPI.isSupabase || !DarAPI.isSupabase()) {
      DarUI.toast('التحدي المجهول المباشر يتطلب الاتصال بالإنترنت');
      return;
    }
    const me = getMe();
    if (!me) return;
    if (selectedGame === 'c4' && !canAccessC4()) {
      selectedGame = 'xo';
    }
    practice = null;
    clearTimeout(practiceAiTimer);

    // If I'm coming straight from a finished match screen, mark it dismissed so I start fresh
    const curCtx = getMyActiveContext();
    if (curCtx && curCtx.phase === 'finished') {
      await dismissFinishedContextQuietly(curCtx);
    }

    try {
      await syncRooms();

      // If I am ALREADY in a live playing or waiting room, jump right back into it!
      const liveCtx = getMyActiveContext();
      if (liveCtx && (liveCtx.phase === 'playing' || liveCtx.phase === 'waiting')) {
        rerender();
        return;
      }

      // 1) Check if another rival is ALREADY waiting for my chosen game — join immediately!
      const sameGameWaiters = getJoinableWaitingRooms(selectedGame);
      if (sameGameWaiters.length > 0) {
        const ok = await acceptLiveMatch(sameGameWaiters[0].roomKey, true);
        if (ok) return;
        await syncRooms();
      }

      // 2) Otherwise open a brand-new waiting table on the first available arena slot (NEVER blocked by other matches!)
      let createdOrJoined = false;
      for (let attempt = 0; attempt < 3 && !createdOrJoined; attempt++) {
        const freeKey = findFreeRoomKey();
        if (!freeKey) {
          DarUI.toast('🔥 ما شاء الله كل الطاولات الـ 10 مشغولة الآن! جرّب بعد لحظات');
          rerender();
          return;
        }

        let outcome = '';
        await DarAPI.mutateGameRoom(freeKey, room => {
          const st = Object.assign({}, room.state || {});
          // Race-condition magic: if someone ELSE just opened this exact slot for the SAME game, join them immediately!
          if (isRoomWaitingFresh(room) && normName(st.p1) !== normName(me) && st.gameType === selectedGame) {
            st.p2 = me;
            st.p2Mask = pickMask(st.p1Mask);
            st.turn = Math.random() < 0.5 ? 1 : 2;
            st.startedAt = Date.now();
            st.turnDeadline = Date.now() + TURN_LIMIT_MS;
            outcome = 'joined';
            return { status: 'playing', state: st, hostName: 'خصم مجهول 🎭' };
          }
          // If this slot got grabbed by another live match, retry next free slot
          if (!isRoomFreeToReuse(room, attempt >= 1)) {
            outcome = 'retry';
            return null;
          }
          outcome = 'created';
          return {
            status: 'waiting',
            state: buildNewWaitingState(me, selectedGame),
            hostName: 'خصم مجهول 🎭'
          };
        });

        if (outcome === 'joined') {
          createdOrJoined = true;
          if (window.DarUI && DarUI.playSound) DarUI.playSound('fanfare');
          DarUI.toast('⚔️ لقينا لك خصم مجهول فوراً — بدأت المباراة! 🎭');
        } else if (outcome === 'created') {
          createdOrJoined = true;
          if (window.DarUI && DarUI.playSound) DarUI.playSound('point');
          sendAnonymousQueuePush(selectedGame);
          DarUI.toast('🔔 تم إرسال نداء التحدي المجهول — بانتظار قبول خصمك (60 ثانية) ⚔️');
        } else {
          await syncRooms();
        }
      }
      rerender();
    } catch (err) {
      DarUI.toast(err.message || 'تعذر فتح غرفة التحدي');
    }
  }

  async function acceptLiveMatch(targetRoomKey = '', silentIfMissed = false) {
    const me = getMe();
    if (!me) return false;
    practice = null;
    clearTimeout(practiceAiTimer);

    const curCtx = getMyActiveContext();
    if (curCtx && curCtx.phase === 'finished') {
      await dismissFinishedContextQuietly(curCtx);
    }

    try {
      let rk = String(targetRoomKey || '').trim();
      if (!rk) {
        await syncRooms();
        const waiters = getJoinableWaitingRooms();
        if (!waiters.length) {
          if (!silentIfMissed) DarUI.toast('انتهى التحدي أو دخل لاعب آخر قبلك — افتح تحدي جديد فوراً! ⚔️');
          rerender();
          return false;
        }
        rk = waiters[0].roomKey;
      }

      let joined = false;
      await DarAPI.mutateGameRoom(rk, room => {
        const st = Object.assign({}, room.state || {});
        if (room.status !== 'waiting' || !st.p1 || normName(st.p1) === normName(me)) {
          return null;
        }
        if (st.gameType === 'c4' && !canAccessC4()) {
          return null;
        }
        if (st.createdAt && (Date.now() - Number(st.createdAt)) > (WAIT_LIMIT_MS + 5000)) {
          return { status: 'idle', state: {}, hostName: 'خصم مجهول 🎭' };
        }
        joined = true;
        st.p2 = me;
        st.p2Mask = pickMask(st.p1Mask);
        st.turn = Math.random() < 0.5 ? 1 : 2;
        st.startedAt = Date.now();
        st.turnDeadline = Date.now() + TURN_LIMIT_MS;
        return { status: 'playing', state: st, hostName: 'خصم مجهول 🎭' };
      });
      if (joined) {
        if (window.DarUI && DarUI.playSound) DarUI.playSound('fanfare');
        DarUI.toast('⚔️ بدأت المباراة ضد الخصم المجهول — بالتوفيق! 🎭');
        rerender();
        return true;
      }
      if (!silentIfMissed) {
        DarUI.toast('انتهى التحدي أو دخل لاعب آخر قبلك — افتح تحدي جديد فوراً! ⚔️');
        rerender();
      }
      return false;
    } catch (err) {
      if (!silentIfMissed) DarUI.toast(err.message || 'تعذر الانضمام للتحدي');
      return false;
    }
  }

  async function cancelWaiting(targetRoomKey = '') {
    const me = getMe();
    const ctx = getMyActiveContext();
    const rk = targetRoomKey || (ctx && ctx.phase === 'waiting' ? ctx.roomKey : '');
    if (!rk) { rerender(); return; }
    try {
      await DarAPI.mutateGameRoom(rk, room => {
        const st = room.state || {};
        if (room.status === 'waiting' && (normName(st.p1) === normName(me) || DarState.isPrimaryAdmin())) {
          return { status: 'idle', state: {}, hostName: 'خصم مجهول 🎭' };
        }
        return null;
      });
      DarUI.toast('تم إلغاء البحث ✓');
      rerender();
    } catch (e) {}
  }

  async function leaveFinishedMatch() {
    const ctx = getMyActiveContext();
    if (ctx && ctx.phase === 'finished') {
      await dismissFinishedContextQuietly(ctx);
    }
    rerender();
  }

  async function recordWinIfNeeded(st) {
    if (!st || (st.winner !== 1 && st.winner !== 2)) return;
    const winnerName = st.winner === 1 ? st.p1 : st.p2;
    const loserName = st.winner === 1 ? st.p2 : st.p1;
    if (!winnerName || !window.DarAPI || !DarAPI.saveGameScoreForMember) return;
    try {
      await DarAPI.saveGameScoreForMember(
        GAME_KEY,
        winnerName,
        1,
        `فوز على ${DarState.displayName(loserName)} (${st.gameType === 'c4' ? 'أربع في صف' : 'إكس أو'})`
      );
    } catch (e) {}
  }

  function applyOptimisticLocalRoom(roomKey, status, stateObj) {
    if (!DarState.state.data.gameRooms) DarState.state.data.gameRooms = {};
    DarState.state.data.gameRooms[roomKey] = {
      status,
      hostName: 'خصم مجهول 🎭',
      state: stateObj,
      updatedAt: new Date().toISOString()
    };
    lastPollSnap = JSON.stringify(DarState.state.data.gameRooms[roomKey]);
  }

  async function playLiveXO(idx) {
    if (pendingMoveLock) return;
    const ctx = getMyActiveContext();
    if (!ctx || ctx.phase !== 'playing') return;
    const st = ctx.state;
    const mySlot = ctx.mySlot;
    if (st.turn !== mySlot) return;
    if (!Array.isArray(st.xoBoard) || st.xoBoard[idx] !== 0) return;

    // 1) 0ms OPTIMISTIC LOCAL APPLY — instant tactile response with zero lag!
    const optState = JSON.parse(JSON.stringify(st));
    const optBoard = Array.isArray(optState.xoBoard) ? optState.xoBoard.slice() : Array(9).fill(0);
    const optQKey = mySlot === 1 ? 'xoQueue1' : 'xoQueue2';
    const optQ = Array.isArray(optState[optQKey]) ? optState[optQKey].slice() : [];
    if (optQ.length >= 3) {
      const oldest = optQ.shift();
      optBoard[oldest] = 0;
    }
    optBoard[idx] = mySlot;
    optQ.push(idx);
    optState.xoBoard = optBoard;
    optState[optQKey] = optQ;
    optState.moveCount = Number(optState.moveCount || 0) + 1;

    const optWin = checkXOWin(optBoard);
    let optStatus = 'playing';
    if (optWin) {
      optState.xoWinLine = optWin.line;
      optState.winner = optWin.winner;
      optState.finishedAt = Date.now();
      optState.winReason = '';
      optStatus = 'finished';
      if (optState.matchId && !finaleStageByMatch[optState.matchId]) {
        finaleStageByMatch[optState.matchId] = 'board_win';
      }
    } else {
      optState.turn = mySlot === 1 ? 2 : 1;
      optState.turnDeadline = Date.now() + TURN_LIMIT_MS;
    }

    pendingMoveLock = true;
    pendingMoveRoomKey = ctx.roomKey;
    applyOptimisticLocalRoom(ctx.roomKey, optStatus, optState);
    if (window.DarUI && DarUI.playSound) DarUI.playSound(optWin ? 'fanfare' : 'tap');
    rerender();

    // 2) Authoritative Supabase sync in background
    try {
      let finishedState = null;
      await DarAPI.mutateGameRoom(ctx.roomKey, room => {
        const cur = Object.assign({}, room.state || {});
        if (room.status !== 'playing' || cur.matchId !== st.matchId || cur.turn !== mySlot) return null;
        const board = Array.isArray(cur.xoBoard) ? cur.xoBoard.slice() : Array(9).fill(0);
        if (board[idx] !== 0) return null;
        const qKey = mySlot === 1 ? 'xoQueue1' : 'xoQueue2';
        const q = Array.isArray(cur[qKey]) ? cur[qKey].slice() : [];
        if (q.length >= 3) {
          const oldest = q.shift();
          board[oldest] = 0;
        }
        board[idx] = mySlot;
        q.push(idx);
        cur.xoBoard = board;
        cur[qKey] = q;
        cur.moveCount = Number(cur.moveCount || 0) + 1;

        const winRes = checkXOWin(board);
        if (winRes) {
          cur.xoWinLine = winRes.line;
          cur.winner = winRes.winner;
          cur.finishedAt = Date.now();
          cur.winReason = '';
          if (!cur.recorded) {
            cur.recorded = true;
            finishedState = cur;
          }
          return { status: 'finished', state: cur, hostName: 'خصم مجهول 🎭' };
        }
        cur.turn = mySlot === 1 ? 2 : 1;
        cur.turnDeadline = Date.now() + TURN_LIMIT_MS;
        return { status: 'playing', state: cur, hostName: 'خصم مجهول 🎭' };
      });
      if (finishedState) recordWinIfNeeded(finishedState);
    } catch (e) {
      await DarAPI.fetchGameRoom(ctx.roomKey).catch(() => {});
      rerender();
    } finally {
      pendingMoveLock = false;
      pendingMoveRoomKey = '';
    }
  }

  async function playLiveC4(col) {
    if (pendingMoveLock) return;
    const ctx = getMyActiveContext();
    if (!ctx || ctx.phase !== 'playing') return;
    const st = ctx.state;
    const mySlot = ctx.mySlot;
    if (st.turn !== mySlot) return;
    const curBoard = Array.isArray(st.c4Board) ? st.c4Board : createEmptyC4();
    const optDropRow = getC4DropRow(curBoard, col);
    if (optDropRow === -1) return;

    // 1) 0ms OPTIMISTIC LOCAL APPLY — instant disc drop with zero lag!
    const optState = JSON.parse(JSON.stringify(st));
    const optBoard = (Array.isArray(optState.c4Board) ? optState.c4Board : createEmptyC4()).map(row => row.slice());
    optBoard[optDropRow][col] = mySlot;
    optState.c4Board = optBoard;
    optState.c4LastDrop = { r: optDropRow, c: col };
    optState.moveCount = Number(optState.moveCount || 0) + 1;

    const optWin = checkC4Win(optBoard);
    let optStatus = 'playing';
    if (optWin) {
      optState.c4WinCells = optWin.cells;
      optState.winner = optWin.winner;
      optState.finishedAt = Date.now();
      optState.winReason = '';
      optStatus = 'finished';
      if (optState.matchId && !finaleStageByMatch[optState.matchId]) {
        finaleStageByMatch[optState.matchId] = 'board_win';
      }
    } else if (optBoard[0].every(v => v !== 0)) {
      optState.winner = 0;
      optState.finishedAt = Date.now();
      optState.winReason = 'تعادل ناري! 🤝';
      optStatus = 'finished';
      if (optState.matchId && !finaleStageByMatch[optState.matchId]) {
        finaleStageByMatch[optState.matchId] = 'board_win';
      }
    } else {
      optState.turn = mySlot === 1 ? 2 : 1;
      optState.turnDeadline = Date.now() + TURN_LIMIT_MS;
    }

    pendingMoveLock = true;
    pendingMoveRoomKey = ctx.roomKey;
    applyOptimisticLocalRoom(ctx.roomKey, optStatus, optState);
    if (window.DarUI && DarUI.playSound) DarUI.playSound(optWin ? 'fanfare' : 'point');
    rerender();

    // 2) Authoritative Supabase sync in background
    try {
      let finishedState = null;
      await DarAPI.mutateGameRoom(ctx.roomKey, room => {
        const cur = Object.assign({}, room.state || {});
        if (room.status !== 'playing' || cur.matchId !== st.matchId || cur.turn !== mySlot) return null;
        const board = (Array.isArray(cur.c4Board) ? cur.c4Board : createEmptyC4()).map(row => row.slice());
        const dropRow = getC4DropRow(board, col);
        if (dropRow === -1) return null;
        board[dropRow][col] = mySlot;
        cur.c4Board = board;
        cur.c4LastDrop = { r: dropRow, c: col };
        cur.moveCount = Number(cur.moveCount || 0) + 1;

        const winRes = checkC4Win(board);
        if (winRes) {
          cur.c4WinCells = winRes.cells;
          cur.winner = winRes.winner;
          cur.finishedAt = Date.now();
          cur.winReason = '';
          if (!cur.recorded) {
            cur.recorded = true;
            finishedState = cur;
          }
          return { status: 'finished', state: cur, hostName: 'خصم مجهول 🎭' };
        }
        if (board[0].every(v => v !== 0)) {
          cur.winner = 0;
          cur.finishedAt = Date.now();
          cur.winReason = 'تعادل ناري! 🤝';
          return { status: 'finished', state: cur, hostName: 'خصم مجهول 🎭' };
        }
        cur.turn = mySlot === 1 ? 2 : 1;
        cur.turnDeadline = Date.now() + TURN_LIMIT_MS;
        return { status: 'playing', state: cur, hostName: 'خصم مجهول 🎭' };
      });
      if (finishedState) recordWinIfNeeded(finishedState);
    } catch (e) {
      await DarAPI.fetchGameRoom(ctx.roomKey).catch(() => {});
      rerender();
    } finally {
      pendingMoveLock = false;
      pendingMoveRoomKey = '';
    }
  }

  function goToUnmaskStage(matchId) {
    if (!matchId) return;
    clearTimeout(revealTimer);
    revealTimer = null;
    finaleStageByMatch[matchId] = 'unmask';
    if (window.DarUI && DarUI.playSound) DarUI.playSound('point');
    rerender();
  }

  function triggerMaskReveal(matchId) {
    if (!matchId) return;
    clearTimeout(revealTimer);
    revealTimer = null;
    finaleStageByMatch[matchId] = 'revealed';
    const ctx = getMyActiveContext();
    const won = Boolean(ctx && ctx.state && ctx.state.matchId === matchId && ctx.state.winner === ctx.mySlot);
    if (window.DarUI) {
      if (DarUI.playSound) DarUI.playSound(won ? 'fanfare' : 'point');
      if (won && DarUI.celebrate) DarUI.celebrate();
    }
    rerender();
  }

  function toggleFinalBoardPeek(matchId) {
    if (!matchId) return;
    if (showFinalBoardMatchIds.has(matchId)) showFinalBoardMatchIds.delete(matchId);
    else showFinalBoardMatchIds.add(matchId);
    rerender();
  }

  // Instant Realtime fast-path called directly from app.js (~80ms latency, bypassing 750ms full-app debounce!)
  function onRealtimeRoom(row) {
    if (!row || !row.room_key) return;
    const rk = String(row.room_key);
    if (!rk.startsWith(ROOM_PREFIX)) return;
    if (pendingMoveLock && pendingMoveRoomKey === rk) return;

    if (!DarState.state.data.gameRooms) DarState.state.data.gameRooms = {};
    const mapped = {
      status: row.status || 'idle',
      hostName: row.host_name || 'خصم مجهول 🎭',
      state: row.state || {},
      updatedAt: row.updated_at || new Date().toISOString()
    };
    const prevRoom = DarState.state.data.gameRooms[rk];
    const prevSnap = JSON.stringify(prevRoom || {});
    const nextSnap = JSON.stringify(mapped);
    DarState.state.data.gameRooms[rk] = mapped;

    const viewingArena = Boolean(
      DarState.state.activeTab === 'games' &&
      window.DarViews && DarViews.Games && DarViews.Games.getActiveGame &&
      DarViews.Games.getActiveGame() === 'mystery_duel'
    );
    if (!viewingArena || practice) return;

    const myCtx = getMyActiveContext();
    // If I'm viewing my finished match reveal, ignore unrelated table chatter so nothing re-renders/flickers
    if (myCtx && myCtx.phase === 'finished' && myCtx.roomKey !== rk) return;
    if (myCtx && myCtx.phase === 'playing' && myCtx.roomKey !== rk) return;

    if (prevSnap === nextSnap) return;
    lastPollSnap = myCtx && (myCtx.phase === 'playing' || myCtx.phase === 'waiting') ? nextSnap : buildAllTablesSnap();

    const st = mapped.state || {};
    if (mapped.status === 'playing' && st.lastEmoji && Number(st.lastEmoji.ts || 0) > lastSeenEmojiTs) {
      const mySlot = getMySlot(st);
      if (mySlot && st.lastEmoji.from !== mySlot && st.moveCount === ((prevRoom && prevRoom.state && prevRoom.state.moveCount) || 0)) {
        lastSeenEmojiTs = Number(st.lastEmoji.ts);
        spawnEmojiBubble('mdCardOpp', st.lastEmoji.emoji);
        return;
      }
    }

    if (mapped.status === 'playing' && st.moveCount > ((prevRoom && prevRoom.state && prevRoom.state.moveCount) || 0)) {
      if (window.DarUI && DarUI.playSound) DarUI.playSound('tap');
    }
    rerender();
  }

  async function claimTimeoutIfExpired() {
    const ctx = getMyActiveContext();
    if (!ctx || ctx.phase !== 'playing') return;
    const st = ctx.state;
    if (!st.turnDeadline) return;
    if (Date.now() < Number(st.turnDeadline) + 700) return;

    let finishedState = null;
    try {
      await DarAPI.mutateGameRoom(ctx.roomKey, room => {
        const cur = Object.assign({}, room.state || {});
        if (room.status !== 'playing' || cur.matchId !== st.matchId || !cur.turnDeadline || Date.now() < Number(cur.turnDeadline)) return null;
        cur.winner = cur.turn === 1 ? 2 : 1;
        cur.finishedAt = Date.now();
        cur.winReason = 'انتهى وقت الحركة (15 ثانية) ⏱️';
        if (!cur.recorded) {
          cur.recorded = true;
          finishedState = cur;
        }
        return { status: 'finished', state: cur, hostName: 'خصم مجهول 🎭' };
      });
      if (finishedState) recordWinIfNeeded(finishedState);
      rerender();
    } catch (e) {}
  }

  async function sendEmoji(emo) {
    const allowed = ['😂', '🔥', '👀', '🤯'];
    if (!allowed.includes(emo)) return;
    if (practice && !practice.gameOver) {
      spawnEmojiBubble('mdCardMe', emo);
      if (Math.random() < 0.65) {
        const replies = { '😂': '🔥', '🔥': '👀', '👀': '😂', '🤯': '🔥' };
        setTimeout(() => {
          if (practice && !practice.gameOver) spawnEmojiBubble('mdCardOpp', replies[emo] || '😂');
        }, 650);
      }
      return;
    }

    const ctx = getMyActiveContext();
    if (!ctx || ctx.phase !== 'playing') return;
    const mySlot = ctx.mySlot;
    const matchId = ctx.state.matchId;
    const nowTs = Date.now();
    lastSeenEmojiTs = nowTs;
    spawnEmojiBubble('mdCardMe', emo);
    try {
      await DarAPI.mutateGameRoom(ctx.roomKey, room => {
        if (room.status !== 'playing' || !room.state || room.state.matchId !== matchId) return null;
        const cur = Object.assign({}, room.state || {});
        cur.lastEmoji = { from: mySlot, emoji: emo, ts: nowTs };
        return { status: 'playing', state: cur, hostName: 'خصم مجهول 🎭' };
      });
    } catch (e) {}
  }

  function spawnEmojiBubble(cardId, emo) {
    const card = document.getElementById(cardId);
    if (!card) return;
    const b = document.createElement('div');
    b.className = 'md-emoji-bubble';
    b.style.left = cardId === 'mdCardMe' ? '10px' : 'auto';
    b.style.right = cardId === 'mdCardOpp' ? '10px' : 'auto';
    b.textContent = emo;
    card.appendChild(b);
    if (window.DarUI && DarUI.playSound) DarUI.playSound('point');
    setTimeout(() => b.remove(), 1850);
  }

  // ================= PRACTICE MODE (LOCAL AI WARMUP) =================
  function startPractice() {
    clearTimeout(practiceAiTimer);
    if (selectedGame === 'c4' && !canAccessC4()) selectedGame = 'xo';
    practice = {
      gameType: selectedGame,
      oppMask: pickMask(),
      turn: 1,
      turnDeadline: Date.now() + TURN_LIMIT_MS,
      startedAt: Date.now(),
      moveCount: 0,
      gameOver: false,
      winner: 0,
      winReason: '',
      xoBoard: Array(9).fill(0),
      xoQueue1: [],
      xoQueue2: [],
      xoWinLine: [],
      c4Board: createEmptyC4(),
      c4LastDrop: null,
      c4WinCells: []
    };
    if (window.DarUI && DarUI.playSound) DarUI.playSound('tap');
    rerender();
  }

  function exitPractice() {
    clearTimeout(practiceAiTimer);
    practice = null;
    rerender();
  }

  function playPracticeXO(idx) {
    if (!practice || practice.gameOver || practice.turn !== 1 || practice.xoBoard[idx] !== 0) return;
    applyPracticeXO(idx, 1);
  }

  function applyPracticeXO(idx, player) {
    const q = player === 1 ? practice.xoQueue1 : practice.xoQueue2;
    if (q.length >= 3) practice.xoBoard[q.shift()] = 0;
    practice.xoBoard[idx] = player;
    q.push(idx);
    practice.moveCount++;
    if (window.DarUI && DarUI.playSound) DarUI.playSound('tap');
    const res = checkXOWin(practice.xoBoard);
    if (res) {
      practice.xoWinLine = res.line;
      practice.winner = res.winner;
      practice.gameOver = true;
      if (window.DarUI && DarUI.playSound) DarUI.playSound(res.winner === 1 ? 'fanfare' : 'wrong');
      rerender();
      return;
    }
    practice.turn = player === 1 ? 2 : 1;
    practice.turnDeadline = Date.now() + TURN_LIMIT_MS;
    rerender();
    if (practice.turn === 2) {
      practiceAiTimer = setTimeout(() => {
        if (!practice || practice.gameOver || practice.turn !== 2) return;
        const empties = practice.xoBoard.map((v, i) => v === 0 ? i : -1).filter(i => i >= 0);
        if (!empties.length) return;
        const sim = (i, pl) => {
          const nb = practice.xoBoard.slice();
          const nq = (pl === 1 ? practice.xoQueue1 : practice.xoQueue2).slice();
          if (nq.length >= 3) nb[nq.shift()] = 0;
          nb[i] = pl;
          return nb;
        };
        for (const i of empties) if (checkXOWin(sim(i, 2))?.winner === 2) { applyPracticeXO(i, 2); return; }
        if (Math.random() < 0.85) {
          for (const i of empties) if (checkXOWin(sim(i, 1))?.winner === 1) { applyPracticeXO(i, 2); return; }
        }
        const pref = [4, 0, 2, 6, 8, 1, 3, 5, 7].filter(i => empties.includes(i));
        applyPracticeXO(Math.random() < 0.72 ? pref[0] : empties[Math.floor(Math.random() * empties.length)], 2);
      }, 650 + Math.random() * 650);
    }
  }

  function playPracticeC4(col) {
    if (!practice || practice.gameOver || practice.turn !== 1) return;
    if (getC4DropRow(practice.c4Board, col) === -1) return;
    applyPracticeC4(col, 1);
  }

  function applyPracticeC4(col, player) {
    const row = getC4DropRow(practice.c4Board, col);
    if (row === -1) return;
    practice.c4Board[row][col] = player;
    practice.c4LastDrop = { r: row, c: col };
    practice.moveCount++;
    if (window.DarUI && DarUI.playSound) DarUI.playSound('point');
    const res = checkC4Win(practice.c4Board);
    if (res) {
      practice.c4WinCells = res.cells;
      practice.winner = res.winner;
      practice.gameOver = true;
      if (window.DarUI && DarUI.playSound) DarUI.playSound(res.winner === 1 ? 'fanfare' : 'wrong');
      rerender();
      return;
    }
    if (practice.c4Board[0].every(v => v !== 0)) {
      practice.winner = 0;
      practice.winReason = 'تعادل ناري! 🤝';
      practice.gameOver = true;
      rerender();
      return;
    }
    practice.turn = player === 1 ? 2 : 1;
    practice.turnDeadline = Date.now() + TURN_LIMIT_MS;
    rerender();
    if (practice.turn === 2) {
      practiceAiTimer = setTimeout(() => {
        if (!practice || practice.gameOver || practice.turn !== 2) return;
        const valid = [];
        for (let c = 0; c < C4_COLS; c++) if (getC4DropRow(practice.c4Board, c) !== -1) valid.push(c);
        if (!valid.length) return;
        for (const c of valid) {
          const r = getC4DropRow(practice.c4Board, c);
          practice.c4Board[r][c] = 2;
          const w = checkC4Win(practice.c4Board);
          practice.c4Board[r][c] = 0;
          if (w && w.winner === 2) { applyPracticeC4(c, 2); return; }
        }
        for (const c of valid) {
          const r = getC4DropRow(practice.c4Board, c);
          practice.c4Board[r][c] = 1;
          const w = checkC4Win(practice.c4Board);
          practice.c4Board[r][c] = 0;
          if (w && w.winner === 1) { applyPracticeC4(c, 2); return; }
        }
        const safe = valid.filter(c => {
          const r = getC4DropRow(practice.c4Board, c);
          if (r === 0) return true;
          practice.c4Board[r][c] = 2;
          practice.c4Board[r - 1][c] = 1;
          const gives = Boolean(checkC4Win(practice.c4Board));
          practice.c4Board[r - 1][c] = 0;
          practice.c4Board[r][c] = 0;
          return !gives;
        });
        const pool = (safe.length ? safe : valid).sort((a, b) => Math.abs(3 - a) - Math.abs(3 - b));
        applyPracticeC4(Math.random() < 0.72 ? pool[0] : pool[Math.floor(Math.random() * pool.length)], 2);
      }, 650 + Math.random() * 650);
    }
  }

  // ================= LEADERBOARD & WHATSAPP SHARE =================
  function openLeaderboardSheet() {
    const list = (DarState.state.data.games || [])
      .filter(g => g.game === GAME_KEY && DarState.num(g.score) > 0)
      .sort((a, b) => DarState.num(b.score) - DarState.num(a.score));
    const medals = ['🥇', '🥈', '🥉'];
    const me = normName(getMe());
    const html = list.length ? `
      <div class="stack-sm">
        ${list.map((e, i) => {
          const isMe = normName(e.memberName) === me;
          const winsN = Math.round(DarState.num(e.score));
          const winLbl = winsN === 1 ? 'فوز واحد' : winsN === 2 ? 'فوزان' : winsN <= 10 ? `${winsN} انتصارات` : `${winsN} فوز`;
          const det = (window.DarAPI && DarAPI.parseScoreDetails) ? DarAPI.parseScoreDetails(e.details).cleanDetail : '';
          return `
            <div class="leader-row" style="${isMe ? 'background:var(--se-blue-50);border-color:#93C5FD;' : ''}">
              <div style="min-width:0;">
                <span style="font-weight:700;">${medals[i] || `#${i + 1}`} ${DarState.esc(DarState.displayName(e.memberName))}${isMe ? ' <span class="badge badge-navy" style="font-size:9.5px;padding:1px 6px;">أنت</span>' : ''}</span>
                ${det ? `<div style="font-size:11px;color:var(--se-ink-500);margin-top:2px;">${DarState.esc(det)}</div>` : ''}
              </div>
              <span class="badge ${i === 0 ? 'badge-gold' : 'badge-navy'}">⚔️ ${winLbl}</span>
            </div>
          `;
        }).join('')}
      </div>
    ` : `<div class="empty-state" style="padding:20px 12px;"><p style="margin:0;">لا توجد انتصارات مسجلة بعد — كن أول فارس في الميدان! ⚔️</p></div>`;

    DarUI.openSheet({
      title: '⚔️ فرسان ميدان التحدي المجهول',
      subtitle: 'سجل الانتصارات المستقل (منفصل عن بطل الأسبوع)',
      html
    });
  }

  function shareWhatsApp() {
    const ctx = getMyActiveContext();
    if (!ctx || !ctx.state) return;
    const st = ctx.state;
    const mySlot = ctx.mySlot;
    const oppReal = mySlot === 1 ? DarState.displayName(st.p2) : DarState.displayName(st.p1);
    const gTitle = getGameTitleAr(st.gameType);
    const durSec = Math.max(3, Math.round((Number(st.finishedAt || Date.now()) - Number(st.startedAt || Date.now())) / 1000));
    const url = (window.DAR_CONFIG && window.DAR_CONFIG.APP_URL) || 'https://eng-bsm.github.io/dar-sarrah/';
    let msg = '';
    if (st.winner === mySlot) {
      msg = `⚔️🎭 تحدي مجهول في دار سَرَّة!\nلعبت «${gTitle}» ضد خصم مجهول… وبعد النهاية انكشف القناع وطلع (${oppReal}) وفزت عليه في ${durSec} ثانية! 🔥😂\n\nمين قد التحدي الجاي؟ 👇\n${url}`;
    } else if (st.winner && st.winner !== mySlot) {
      msg = `⚔️🎭 تحدي مجهول في دار سَرَّة!\nدخلت «${gTitle}» ضد خصم مجهول وطلع (${oppReal}) وخطف الفوز هالمرة 😂🔥\n\nأبغى خصم جديد الحين أرجّع الهيبة! 👇\n${url}`;
    } else {
      msg = `⚔️🎭 تعادل ناري في «${gTitle}» بدار سَرَّة ضد خصم مجهول طلع (${oppReal})! 🤝🔥\n${url}`;
    }
    window.open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank', 'noopener');
  }

  // ================= CLOCK & LIVE SYNC =================
  function tickClock() {
    if (practice && !practice.gameOver) {
      const rem = Math.max(0, Math.ceil((practice.turnDeadline - Date.now()) / 1000));
      updateTimerDom(rem);
      if (rem <= 0) {
        practice.gameOver = true;
        practice.winner = practice.turn === 1 ? 2 : 1;
        practice.winReason = 'انتهى وقت الحركة (15 ثانية) ⏱️';
        rerender();
      }
      return;
    }

    const ctx = getMyActiveContext();
    if (!ctx) return;
    const st = ctx.state || {};
    if (ctx.phase === 'waiting' && st.createdAt) {
      const rem = Math.max(0, Math.ceil((Number(st.createdAt) + WAIT_LIMIT_MS - Date.now()) / 1000));
      const secEl = document.getElementById('mdQueueSec');
      if (secEl) secEl.textContent = String(rem);
      if (rem <= 0 && ctx.mySlot === 1) {
        cancelWaiting(ctx.roomKey);
      }
    } else if (ctx.phase === 'playing' && st.turnDeadline) {
      const rem = Math.max(0, Math.ceil((Number(st.turnDeadline) - Date.now()) / 1000));
      updateTimerDom(rem);
      if (rem <= 0 && ctx.mySlot > 0) {
        claimTimeoutIfExpired();
      }
    }
  }

  function updateTimerDom(remSec) {
    const numEl = document.getElementById('mdTurnTimerNum');
    const fill = document.getElementById('mdTimerFill');
    if (numEl) {
      numEl.textContent = String(remSec);
      numEl.style.color = remSec <= 4 ? '#DC2626' : (remSec <= 8 ? '#D97706' : '#001F5E');
    }
    if (fill) {
      fill.style.width = `${Math.max(0, Math.min(100, (remSec / 15) * 100))}%`;
      fill.classList.remove('warn', 'danger');
      if (remSec <= 4) fill.classList.add('danger');
      else if (remSec <= 8) fill.classList.add('warn');
    }
  }

  function buildAllTablesSnap() {
    const snapObj = {};
    for (let i = 0; i < ROOM_KEYS.length; i++) {
      const rk = ROOM_KEYS[i];
      const r = getRoomByKey(rk);
      if (r && r.status && r.status !== 'idle') snapObj[rk] = r;
    }
    return JSON.stringify(snapObj);
  }

  function mount() {
    if (clockInterval) { clearInterval(clockInterval); clockInterval = null; }
    if (pollInterval) { clearInterval(pollInterval); pollInterval = null; }
    clearTimeout(revealTimer); revealTimer = null;

    const ctx = getMyActiveContext();
    const curMatchId = (ctx && ctx.state && ctx.state.matchId) || '';
    if (curMatchId !== lastSeenMatchId) {
      lastSeenMatchId = curMatchId;
      lastSeenEmojiTs = Number((ctx && ctx.state && ctx.state.lastEmoji && ctx.state.lastEmoji.ts) || 0);
    }

    const activeMode = Boolean(ctx && (ctx.phase === 'playing' || ctx.phase === 'waiting'));
    const finishedMode = Boolean(ctx && ctx.phase === 'finished');
    lastPollSnap = activeMode ? JSON.stringify(ctx.room || {}) : buildAllTablesSnap();
    clockInterval = setInterval(tickClock, 350);

    // Fallback safety poll (Realtime fast-path delivers moves in ~80ms; poll backs it up seamlessly)
    if (!finishedMode) {
      const pollMs = activeMode ? 1200 : 2500;
      pollInterval = setInterval(async () => {
        if (document.visibilityState === 'hidden') return;
        if (practice) return;
        try {
          if (activeMode && ctx && ctx.roomKey) {
            if (pendingMoveLock && pendingMoveRoomKey === ctx.roomKey) return;
            const latest = await DarAPI.fetchGameRoom(ctx.roomKey);
            const snap = JSON.stringify(latest || {});
            if (snap === lastPollSnap) return;
            lastPollSnap = snap;
            const st = (latest && latest.state) || {};
            if (latest && latest.status === 'playing' && st.lastEmoji && Number(st.lastEmoji.ts || 0) > lastSeenEmojiTs) {
              lastSeenEmojiTs = Number(st.lastEmoji.ts);
              const mySlot = getMySlot(st);
              if (mySlot && st.lastEmoji.from !== mySlot) {
                spawnEmojiBubble('mdCardOpp', st.lastEmoji.emoji);
                return;
              }
            }
            rerender();
          } else {
            await syncRooms();
            const snap = buildAllTablesSnap();
            if (snap === lastPollSnap) return;
            lastPollSnap = snap;
            rerender();
          }
        } catch (e) {}
      }, pollMs);
    }

    // 2-Phase Cinematic Finale:
    // Phase 1 ('board_win'): hold the glowing winning board for 2.1s so both players clearly see HOW the game was won
    // Phase 2 ('unmask'): show interactive Golden Spotlight Mask Medallion for player to tap & reveal
    if (finishedMode && ctx.state && ctx.state.matchId) {
      const mid = ctx.state.matchId;
      const stage = finaleStageByMatch[mid] || 'board_win';
      if (!finaleStageByMatch[mid]) finaleStageByMatch[mid] = 'board_win';
      if (stage === 'board_win') {
        clearTimeout(revealTimer);
        revealTimer = setTimeout(() => {
          if (finaleStageByMatch[mid] === 'board_win') {
            finaleStageByMatch[mid] = 'unmask';
            if (window.DarUI && DarUI.playSound) DarUI.playSound('point');
            rerender();
          }
        }, 2100);
      } else if (stage === 'revealed' && !revealAnimatedMatchIds.has(mid)) {
        // Mark animated right after first painted frame so it never replays on later renders
        setTimeout(() => { revealAnimatedMatchIds.add(mid); }, 600);
      }
    }
    tickClock();
  }

  function cleanup() {
    if (clockInterval) { clearInterval(clockInterval); clockInterval = null; }
    if (pollInterval) { clearInterval(pollInterval); pollInterval = null; }
    clearTimeout(revealTimer); revealTimer = null;
    clearTimeout(practiceAiTimer); practiceAiTimer = null;
  }

  function rerender() {
    if (window.DarViews && DarViews.Games && DarViews.Games.render) {
      DarViews.Games.render();
    }
  }

  // ================= SHARED MATCH HEADER & CLEAR TURN BANNER =================
  function getMarkVisual(isXO, mySlot) {
    if (isXO) {
      if (mySlot === 1) {
        return {
          myTok: '✕', oppTok: '◯',
          myTokCls: 'tok-x', oppTokCls: 'tok-o',
          myPillCls: 'mark-x', myLabel: '✕ الأزرق', oppLabel: '◯ الأحمر'
        };
      }
      return {
        myTok: '◯', oppTok: '✕',
        myTokCls: 'tok-o', oppTokCls: 'tok-x',
        myPillCls: 'mark-o', myLabel: '◯ الأحمر', oppLabel: '✕ الأزرق'
      };
    }
    return {
      myTok: '🔵', oppTok: '🟡',
      myTokCls: 'tok-c4-me', oppTokCls: 'tok-c4-opp',
      myPillCls: 'mark-c4', myLabel: '🔵 الأزرق', oppLabel: '🟡 الذهبي'
    };
  }

  function renderMatchHeaderHtml({ isXO, mySlot, myDisplay, oppMask, turn, remSec, gameOver, isPractice }) {
    const mv = getMarkVisual(isXO, mySlot);
    const myTurn = !gameOver && turn === mySlot;
    const oppTurn = !gameOver && turn !== mySlot;

    return `
      <div class="md-vs-card">
        <div class="md-vs-grid">
          <div id="mdCardMe" class="md-vs-player ${myTurn ? 'active-me' : (oppTurn ? 'dimmed' : '')}">
            <span class="md-vs-token ${mv.myTokCls}">${mv.myTok}</span>
            <div style="min-width:0;">
              <div style="font-size:12px;font-weight:800;color:var(--se-navy-900);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">أنت (${DarState.esc(myDisplay)})</div>
              <div style="font-size:10.5px;font-weight:800;color:${mySlot === 2 && isXO ? '#BE123C' : '#004D99'};">
                ${isXO ? `علامتك: ${mv.myLabel}` : `قطعتك: ${mv.myLabel}`}
              </div>
            </div>
          </div>

          <div style="text-align:center;min-width:34px;">
            <div id="mdTurnTimerNum" style="font-size:18px;font-weight:800;color:${remSec <= 4 ? '#DC2626' : (remSec <= 8 ? '#D97706' : 'var(--se-navy-900)')};line-height:1;">${gameOver ? '✓' : remSec}</div>
            <div style="font-size:9.5px;color:var(--ink-500);font-weight:700;">${gameOver ? 'انتهت' : 'ثانية'}</div>
          </div>

          <div id="mdCardOpp" class="md-vs-player opp ${oppTurn ? 'active-opp' : (myTurn ? 'dimmed' : '')}">
            <div style="min-width:0;text-align:left;">
              <div style="font-size:12px;font-weight:800;color:var(--se-navy-900);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${DarState.esc(oppMask)}</div>
              <div style="font-size:10.5px;font-weight:700;color:${oppTurn ? '#B45309' : '#66799E'};">${isPractice ? 'خصم تدريب' : `علامته: ${mv.oppLabel}`}</div>
            </div>
            <span class="md-vs-token ${mv.oppTokCls}">${mv.oppTok}</span>
          </div>
        </div>
        ${!gameOver ? `<div class="md-timer-track"><div id="mdTimerFill" class="md-timer-fill ${remSec <= 4 ? 'danger' : (remSec <= 8 ? 'warn' : '')}" style="width:${Math.min(100, (remSec / 15) * 100)}%;"></div></div>` : ''}
      </div>

      ${!gameOver ? `
        <div class="md-turn-banner ${myTurn ? 'is-me' : 'is-opp'}">
          <div style="display:flex;align-items:center;gap:8px;min-width:0;">
            <span class="md-turn-dot"></span>
            <span style="font-size:13px;line-height:1.35;">
              ${myTurn
                ? (isXO ? '⚡ دورك الآن! اضغط على أي مربع فاضي' : '⚡ دورك الآن! اضغط على أي عمود')
                : '⏳ انتظر… دور الخصم المجهول يفكّر الآن'}
            </span>
          </div>
          <span class="md-my-mark-pill ${mv.myPillCls}">أنت: ${mv.myTok}</span>
        </div>
      ` : ''}
    `;
  }

  // ================= RENDERERS =================
  function renderXOBoardHtml(board, q1, q2, winLine, turn, mySlot, gameOver, isPractice) {
    const nextVanish1 = (!gameOver && turn === 1 && q1.length === 3) ? q1[0] : -1;
    const nextVanish2 = (!gameOver && turn === 2 && q2.length === 3) ? q2[0] : -1;
    const clickFn = isPractice ? 'DarMysteryDuel.playPracticeXO' : 'DarMysteryDuel.playLiveXO';
    const myQueue = mySlot === 1 ? q1 : q2;
    const isMyTurn = !gameOver && turn === mySlot;
    const boardStateCls = gameOver ? '' : (isMyTurn ? 'is-my-turn' : 'is-waiting-turn');
    return `
      <div class="card card-compact md-board-card ${boardStateCls}">
        <div class="md-xo-grid">
          ${board.map((val, idx) => {
            const isWin = winLine.includes(idx);
            const isFading = !isWin && (idx === nextVanish1 || idx === nextVanish2);
            const canClick = isMyTurn && val === 0;
            // Lock cell color strictly to X (Blue) vs O (Crimson) so it ALWAYS matches the mark & top badge!
            const fillCls = val === 1 ? 'filled filled-x' : (val === 2 ? 'filled filled-o' : '');
            return `
              <button type="button" ${canClick ? `onclick="${clickFn}(${idx})"` : 'disabled'}
                class="md-xo-cell ${fillCls} ${isFading ? 'fading' : ''} ${isWin ? 'win-cell' : ''} ${!canClick ? 'disabled' : ''}">
                ${isFading ? '<span class="md-vanish-pill">⏳ بتختفي</span>' : ''}
                ${val === 1 ? '<span class="md-xo-mark x">✕</span>' : (val === 2 ? '<span class="md-xo-mark o">◯</span>' : '')}
              </button>
            `;
          }).join('')}
        </div>
        <div class="text-xs text-muted" style="text-align:center;margin-top:9px;font-weight:700;">
          ${gameOver
            ? (winLine.length ? '✨ المربعات الخضراء المتوهجة هي خط الفوز!' : 'انتهت الجولة!')
            : (myQueue.length === 3 ? '⏳ علامتك المظللة ستختفي تلقائياً عند حركتك القادمة!' : 'لكل لاعب 3 علامات فقط — الرابعة تمسح الأقدم!')}
        </div>
      </div>
    `;
  }

  function renderC4BoardHtml(board, lastDrop, winCells, turn, mySlot, gameOver, isPractice) {
    const winSet = new Set((winCells || []).map(([r, c]) => `${r},${c}`));
    const clickFn = isPractice ? 'DarMysteryDuel.playPracticeC4' : 'DarMysteryDuel.playLiveC4';
    const isMyTurn = !gameOver && turn === mySlot;
    const boardStateCls = gameOver ? '' : (isMyTurn ? 'is-my-turn' : 'is-waiting-turn');
    let arrows = '';
    for (let c = 0; c < C4_COLS; c++) {
      const canDrop = isMyTurn && getC4DropRow(board, c) !== -1;
      arrows += `<button type="button" class="md-c4-arrow" ${canDrop ? `onclick="${clickFn}(${c})"` : 'disabled'}>⬇</button>`;
    }
    let cells = '';
    for (let r = 0; r < C4_ROWS; r++) {
      for (let c = 0; c < C4_COLS; c++) {
        const val = board[r][c];
        const isNew = lastDrop && lastDrop.r === r && lastDrop.c === c;
        const isWin = winSet.has(`${r},${c}`);
        const discCls = val === mySlot ? 'p1' : 'p2';
        cells += `
          <div class="md-c4-slot" ${isMyTurn ? `onclick="${clickFn}(${c})"` : ''}>
            ${val ? `<div class="md-c4-disc ${discCls} ${isNew ? 'drop-anim' : ''} ${isWin ? 'win-disc' : ''}"></div>` : ''}
          </div>
        `;
      }
    }
    return `
      <div class="card card-compact md-board-card ${boardStateCls}">
        <div class="md-c4-col-bar">${arrows}</div>
        <div class="md-c4-frame">
          <div class="md-c4-grid">${cells}</div>
        </div>
        <div class="text-xs text-muted" style="text-align:center;margin-top:8px;font-weight:700;">
          ${gameOver ? '✨ القطع المتوهجة هي أربع الفوز!' : 'اضغط على أي عمود لإسقاط قطعتك الزرقاء 🔵'}
        </div>
      </div>
    `;
  }

  function renderPracticeView() {
    const p = practice;
    const myName = DarState.displayName(getMe());
    const remSec = Math.max(0, Math.ceil((p.turnDeadline - Date.now()) / 1000));
    const isXO = p.gameType === 'xo';

    return `
      <div class="stack-sm">
        <div class="row-between" style="padding:4px 6px;">
          <span class="badge badge-info">⚡ وضع التدريب السريع (بدون إشعار للعائلة)</span>
          <button type="button" class="btn btn-soft btn-xs" onclick="DarMysteryDuel.exitPractice()">إنهاء التدريب</button>
        </div>

        ${renderMatchHeaderHtml({
          isXO,
          mySlot: 1,
          myDisplay: myName,
          oppMask: p.oppMask,
          turn: p.turn,
          remSec,
          gameOver: p.gameOver,
          isPractice: true
        })}

        ${p.gameOver ? `
          <div class="md-win-hold-banner ${p.winner === 1 ? 'is-win' : (p.winner === 2 ? 'is-loss' : 'is-draw')}">
            <div style="font-size:17px;font-weight:800;">
              ${p.winner === 1 ? '🏆 كفو! فزت في التدريب 🔥' : (p.winner === 2 ? '😅 الخصم الآلي خطفها هالمرة!' : '🤝 تعادل ناري!')}
            </div>
            ${p.winReason ? `<div style="font-size:12px;opacity:0.9;">${DarState.esc(p.winReason)}</div>` : ''}
            <div style="display:flex;gap:8px;margin-top:2px;">
              <button type="button" class="btn btn-soft btn-sm" style="flex:1;background:rgba(255,255,255,0.95);color:#001F5E;font-weight:800;" onclick="DarMysteryDuel.startPractice()">🔄 جولة ثانية</button>
              <button type="button" class="btn btn-gold btn-sm" style="flex:1;font-weight:900;" onclick="DarMysteryDuel.startOrJoinLiveMatch()">⚔️ تحدي خصم حقيقي!</button>
            </div>
          </div>
        ` : ''}

        ${isXO
          ? renderXOBoardHtml(p.xoBoard, p.xoQueue1, p.xoQueue2, p.xoWinLine, p.turn, 1, p.gameOver, true)
          : renderC4BoardHtml(p.c4Board, p.c4LastDrop, p.c4WinCells, p.turn, 1, p.gameOver, true)}

        ${!p.gameOver ? `
          <div class="card card-compact row-between" style="padding:9px 12px;">
            <span class="text-xs font-bold text-muted">إيموجي صامت:</span>
            <div style="display:flex;gap:6px;">
              <button type="button" class="md-emoji-btn" onclick="DarMysteryDuel.sendEmoji('😂')">😂</button>
              <button type="button" class="md-emoji-btn" onclick="DarMysteryDuel.sendEmoji('🔥')">🔥</button>
              <button type="button" class="md-emoji-btn" onclick="DarMysteryDuel.sendEmoji('👀')">👀</button>
              <button type="button" class="md-emoji-btn" onclick="DarMysteryDuel.sendEmoji('🤯')">🤯</button>
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  function render() {
    if (practice) return renderPracticeView();

    const ctx = getMyActiveContext();
    const me = getMe();
    const myDisplay = DarState.displayName(me);
    const c4Allowed = canAccessC4();
    if (selectedGame === 'c4' && !c4Allowed) selectedGame = 'xo';

    // 1) I AM WAITING FOR AN ANONYMOUS RIVAL
    if (ctx && ctx.phase === 'waiting') {
      const st = ctx.state;
      const remSec = Math.max(0, Math.ceil((Number(st.createdAt) + WAIT_LIMIT_MS - Date.now()) / 1000));
      return `
        <div class="stack-md">
          <div class="card card-compact" style="background:#001338;color:#FFFFFF;border-color:#004D99;">
            <div class="row-between" style="font-size:11px;font-weight:700;color:#57CEFB;margin-bottom:5px;">
              <span>🔔 تم إرسال نداء التحدي المجهول</span>
              <span>مباشر الآن</span>
            </div>
            <div style="font-size:12.5px;line-height:1.55;">
              «في شخص من العائلة ينتظر في <strong>${getGameTitleAr(st.gameType)}</strong> — مين قدها يقبل الآن؟ 🔥»
            </div>
          </div>

          <div class="card stack-md" style="padding:26px 16px;text-align:center;">
            <div class="md-radar-wrap">
              <div class="md-radar-ring"></div>
              <div class="md-radar-ring r2"></div>
              <div class="md-radar-core">🎭</div>
            </div>
            <div>
              <h3 style="margin:0;font-size:16px;font-weight:800;color:var(--se-navy-900);">جاري انتظار خصم مجهول...</h3>
              <p class="text-xs text-muted" style="margin:4px 0 0;">مهلة الانتظار: <strong id="mdQueueSec" style="color:var(--se-blue-500);">${remSec}</strong> ثانية • قناعك: <strong>${DarState.esc(st.p1Mask || '🎭 المقنّع')}</strong></p>
            </div>
            <button type="button" class="btn btn-soft btn-sm" style="max-width:190px;margin:0 auto;" onclick="DarMysteryDuel.cancelWaiting('${DarState.esc(ctx.roomKey)}')">
              إلغاء البحث
            </button>
          </div>
        </div>
      `;
    }

    // 2) LIVE MATCH IN PROGRESS FOR ME!
    if (ctx && ctx.phase === 'playing') {
      const st = ctx.state;
      const mySlot = ctx.mySlot;
      const oppMask = mySlot === 1 ? (st.p2Mask || '🎭 الخصم المجهول') : (st.p1Mask || '🎭 الخصم المجهول');
      const isXO = st.gameType !== 'c4';
      const remSec = Math.max(0, Math.ceil((Number(st.turnDeadline || Date.now()) - Date.now()) / 1000));

      return `
        <div class="stack-sm">
          ${renderMatchHeaderHtml({
            isXO,
            mySlot,
            myDisplay,
            oppMask,
            turn: st.turn,
            remSec,
            gameOver: false,
            isPractice: false
          })}

          ${isXO
            ? renderXOBoardHtml(st.xoBoard || Array(9).fill(0), st.xoQueue1 || [], st.xoQueue2 || [], st.xoWinLine || [], st.turn, mySlot, false, false)
            : renderC4BoardHtml(st.c4Board || createEmptyC4(), st.c4LastDrop, st.c4WinCells || [], st.turn, mySlot, false, false)}

          <div class="card card-compact row-between" style="padding:9px 12px;">
            <span class="text-xs font-bold text-muted">إيموجي صامت:</span>
            <div style="display:flex;gap:6px;">
              <button type="button" class="md-emoji-btn" onclick="DarMysteryDuel.sendEmoji('😂')">😂</button>
              <button type="button" class="md-emoji-btn" onclick="DarMysteryDuel.sendEmoji('🔥')">🔥</button>
              <button type="button" class="md-emoji-btn" onclick="DarMysteryDuel.sendEmoji('👀')">👀</button>
              <button type="button" class="md-emoji-btn" onclick="DarMysteryDuel.sendEmoji('🤯')">🤯</button>
            </div>
          </div>
        </div>
      `;
    }

    // 3) 2-PHASE CINEMATIC FINALE (Phase A: Winning Board Hold -> Phase B: Interactive Mask Pull -> Phase C: Clear Winner Spotlight!)
    if (ctx && ctx.phase === 'finished') {
      const st = ctx.state;
      const mySlot = ctx.mySlot;
      const mid = st.matchId || '';
      const stage = finaleStageByMatch[mid] || 'board_win';
      const isXO = st.gameType !== 'c4';
      const oppMask = mySlot === 1 ? (st.p2Mask || '🎭 الخصم المجهول') : (st.p1Mask || '🎭 الخصم المجهول');
      const oppRealName = mySlot === 1 ? DarState.displayName(st.p2) : DarState.displayName(st.p1);
      const won = st.winner === mySlot;
      const lost = st.winner > 0 && st.winner !== mySlot;
      const outcomeCls = won ? 'is-win' : (lost ? 'is-loss' : 'is-draw');
      const durSec = Math.max(3, Math.round((Number(st.finishedAt || Date.now()) - Number(st.startedAt || Date.now())) / 1000));
      const gTitle = getGameTitleAr(st.gameType);
      const finalBoardHtml = isXO
        ? renderXOBoardHtml(st.xoBoard || Array(9).fill(0), st.xoQueue1 || [], st.xoQueue2 || [], st.xoWinLine || [], st.turn, mySlot, true, false)
        : renderC4BoardHtml(st.c4Board || createEmptyC4(), st.c4LastDrop, st.c4WinCells || [], st.turn, mySlot, true, false);

      // PHASE A: Hold the final winning board on screen for ~2.1s so the win NEVER feels abrupt!
      if (stage === 'board_win') {
        return `
          <div class="stack-sm">
            <div class="md-win-hold-banner ${outcomeCls}">
              <div style="font-size:20px;font-weight:900;line-height:1.3;">
                ${won
                  ? '🏆 كفو! أنت الفائز! 🔥'
                  : (lost ? '💥 انتهت الجولة — فاز الخصم المجهول!' : '🤝 تعادل ناري!')}
              </div>
              <div style="font-size:12.5px;opacity:0.95;font-weight:700;">
                ${st.winReason ? DarState.esc(st.winReason) : (isXO ? 'ثلاث علامات متتالية حسمت القيم!' : 'أربع قطع متتالية حسمت القيم!')}
              </div>
              <button type="button" class="btn btn-gold btn-sm" style="max-width:240px;margin:2px auto 0;font-weight:900;" onclick="DarMysteryDuel.goToUnmaskStage('${DarState.esc(mid)}')">
                🎭 ارفع القناع الآن!
              </button>
            </div>

            ${finalBoardHtml}
          </div>
        `;
      }

      // PHASE B: Creative Interactive Mask-Pull Spotlight Stage!
      if (stage === 'unmask') {
        return `
          <div class="stack-md">
            <div class="md-unmask-stage md-reveal-enter">
              <div class="md-unmask-inner stack-sm">
                <div>
                  <span class="md-pill-live" style="${lost ? 'background:rgba(244,63,94,0.24);color:#FECDD3;border-color:rgba(251,113,133,0.5);' : ''}">
                    ${won ? '🏆 أنت الفائز في هذه الجولة!' : (lost ? '😅 الخصم المجهول خطف الجولة' : '🤝 انتهت بالتعادل!')}
                  </span>
                </div>
                <div style="font-size:13px;color:#FDE68A;font-weight:800;">
                  خصمك كان متخفّي خلف قناع «${DarState.esc(oppMask)}»
                </div>

                <button type="button" class="md-mask-medallion" onclick="DarMysteryDuel.triggerMaskReveal('${DarState.esc(mid)}')" aria-label="اضغط لرفع القناع">
                  🎭
                </button>

                <div>
                  <h3 style="margin:0;font-size:18px;font-weight:900;color:#FFFFFF;">مين تتوقع كان يلعب ضدك؟ 👀</h3>
                  <p style="margin:4px 0 0;font-size:12.5px;color:rgba(255,255,255,0.85);">اضغط على القناع الذهبي فوق عشان ترفعه وتكشف هويته!</p>
                </div>

                <button type="button" class="btn btn-gold btn-block" style="margin-top:6px;font-weight:900;font-size:15px;" onclick="DarMysteryDuel.triggerMaskReveal('${DarState.esc(mid)}')">
                  👆 ارفع القناع واكشف خصمك!
                </button>
              </div>
            </div>
          </div>
        `;
      }

      // PHASE C: Crystal-Clear Winner Spotlight Card (NO squashed 3D flip, plays smooth bloom ONCE!)
      const shouldAnimate = !revealAnimatedMatchIds.has(mid);
      const showBoardPeek = showFinalBoardMatchIds.has(mid);

      return `
        <div class="stack-md">
          <div class="md-reveal-hero ${outcomeCls} ${shouldAnimate ? 'md-reveal-enter' : ''}">
            <div class="stack-md">
              <div>
                <div style="font-size:23px;font-weight:900;line-height:1.25;">
                  ${won
                    ? '🏆 كفو! أنت الفائز!'
                    : (lost ? `😅 هاردلك! فاز ${DarState.esc(oppRealName)}` : '🤝 تعادل ناري!')}
                </div>
                <div style="font-size:12.5px;color:rgba(255,255,255,0.9);font-weight:700;margin-top:4px;">
                  ${won
                    ? `🎭 رفعت القناع وطلع خصمك (${DarState.esc(oppRealName)}) وتغلّبت عليه!`
                    : (lost
                        ? `🎭 رفعت القناع وطلع (${DarState.esc(oppRealName)}) هو اللي خطف الفوز!`
                        : `🎭 رفعت القناع وطلع خصمك (${DarState.esc(oppRealName)})!`)}
                </div>
              </div>

              <div class="md-rev-duel-row">
                <div class="md-rev-slot ${won ? 'is-winner' : (lost ? 'is-loser' : '')}">
                  ${won ? '<div class="md-rev-crown">👑</div>' : '<div style="height:24px;"></div>'}
                  <div class="md-rev-avatar" style="background:rgba(0,181,226,0.28);border:2.5px solid ${won ? '#FDE68A' : '#57CEFB'};">${DarState.esc(myDisplay.slice(0, 1))}</div>
                  <div style="font-size:13px;font-weight:800;margin-top:6px;">أنت (${DarState.esc(myDisplay)})</div>
                  <span class="md-rev-role-pill ${won ? 'winner' : 'loser'}">${won ? '🏆 الفائز' : (lost ? 'المنافس' : '🤝 تعادل')}</span>
                </div>

                <div style="font-size:18px;font-weight:900;color:#FDE68A;align-self:center;">VS</div>

                <div class="md-rev-slot ${lost ? 'is-winner' : (won ? 'is-loser' : '')}">
                  ${lost ? '<div class="md-rev-crown">👑</div>' : '<div style="height:24px;"></div>'}
                  <div class="md-rev-avatar" style="background:rgba(245,158,11,0.28);border:2.5px solid ${lost ? '#FDE68A' : '#FDA4AF'};">${DarState.esc(oppRealName.slice(0, 1))}</div>
                  <div style="font-size:13px;font-weight:900;color:#FDE68A;margin-top:6px;">${DarState.esc(oppRealName)}</div>
                  <span class="md-rev-role-pill ${lost ? 'winner' : 'loser'}">${lost ? '🏆 الفائز' : (won ? 'المنافس' : '🤝 تعادل')}</span>
                </div>
              </div>

              <div style="border-radius:14px;padding:9px 12px;background:rgba(0,0,0,0.2);border:1px solid rgba(255,255,255,0.14);font-size:12px;color:rgba(255,255,255,0.92);font-weight:700;">
                ${gTitle} • ${Number(st.moveCount || 0)} حركة • ${durSec} ثانية${st.winReason ? ` • ${DarState.esc(st.winReason)}` : ''}
              </div>
            </div>
          </div>

          <div class="card card-compact stack-sm">
            <button type="button" class="btn btn-primary btn-block" onclick="DarMysteryDuel.startOrJoinLiveMatch()">⚔️ تحدي خصم مجهول جديد فوراً</button>
            <button type="button" class="btn btn-success btn-block" onclick="DarMysteryDuel.shareWhatsApp()">📲 شارك النتيجة في واتساب العائلة</button>
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn btn-soft btn-sm" style="flex:1;" onclick="DarMysteryDuel.toggleFinalBoardPeek('${DarState.esc(mid)}')">
                ${showBoardPeek ? '🙈 إخفاء اللوحة' : '👁️ عرض لوحة النهاية'}
              </button>
              <button type="button" class="btn btn-soft btn-sm" style="flex:1;" onclick="DarMysteryDuel.leaveFinishedMatch()">العودة للميدان</button>
            </div>
          </div>

          ${showBoardPeek ? finalBoardHtml : ''}
        </div>
      `;
    }

    // 4) LOBBY SCREEN (supports unlimited simultaneous duels + instant accept for any waiting rival!)
    const waitingRooms = getJoinableWaitingRooms();
    const livePlayingCount = getLivePlayingCount();
    const myWins = getMyWinsCount();
    const isPrimAdmin = DarState.isPrimaryAdmin();
    const mode = getMode();
    const c4Mode = getC4Mode();
    const livePlayingLbl = livePlayingCount === 1
      ? '🔥 مبارزة حامية شغّالة الآن في الميدان — وتقدر تفتح مبارزتك فوراً بدون انتظار!'
      : (livePlayingCount === 2
          ? '🔥 مبارزتان حاميتان شغّالتان الآن في الميدان — وتقدر تفتح مبارزتك فوراً!'
          : `🔥 ${livePlayingCount} مبارزات حامية شغّالة الآن في الميدان — وتقدر تفتح مبارزتك فوراً!`);

    return `
      <div class="stack-md">
        ${isInvitedTesterOnly() ? `
          <div style="padding:7px 10px;border-radius:12px;background:linear-gradient(135deg,#ECFDF5,#FEF3C7);border:1px solid #F59E0B;text-align:center;">
            <strong style="font-size:11.5px;color:#065F46;">🧪 دعوة تجربة خاصة من بسّام! جرّب «ميدان التحدي المجهول» وعطه ملاحظاتك 🔥</strong>
          </div>
        ` : ''}

        ${waitingRooms.length > 0 ? waitingRooms.slice(0, 3).map((w, idx) => `
          <div class="md-waiting-alert">
            <div class="row-between">
              <span class="badge badge-success">● ${waitingRooms.length > 1 ? `خصم مجهول #${idx + 1} ينتظر الآن!` : 'خصم مجهول ينتظر الآن!'}</span>
              <span class="text-xs font-bold" style="color:#047857;">${getGameTitleAr(w.state.gameType)}</span>
            </div>
            <div style="font-size:13.5px;font-weight:800;color:var(--se-navy-900);">
              🎭 أحد أفراد العائلة فتح تحدياً مجهولاً — مين قدها يقبل الآن؟
            </div>
            <button type="button" class="btn btn-success btn-block" style="font-weight:900;" onclick="DarMysteryDuel.acceptLiveMatch('${DarState.esc(w.roomKey)}')">
              ⚔️ اقبل التحدي وادخل الحلبة فوراً!
            </button>
          </div>
        `).join('') : ''}

        <div class="md-hero stack-sm">
          <div class="row-between">
            <span class="md-pill-live">● تحدي لايف 1 ضد 1 • حلبات متعددة</span>
            <span style="font-size:12px;font-weight:700;color:rgba(255,255,255,0.9);">دار سَرَّة 👑</span>
          </div>
          <div>
            <h2 style="margin:2px 0 4px;font-size:19px;font-weight:800;">⚔️ ميدان التحدي المجهول</h2>
            <p style="margin:0;font-size:12.5px;color:rgba(255,255,255,0.88);line-height:1.6;">
              العب ضد شخص من العائلة بدون ما تدري من هو… وتنكشف الهوية بلحظة نهاية المباراة! 🎭
            </p>
          </div>
          ${livePlayingCount > 0 ? `
            <div style="padding:6px 10px;border-radius:11px;background:rgba(0,255,134,0.14);border:1px solid rgba(0,255,134,0.35);font-size:11.5px;font-weight:700;color:#D1FAE5;">
              ${livePlayingLbl}
            </div>
          ` : ''}
          <div class="row-between" style="padding-top:8px;border-top:1px solid rgba(255,255,255,0.16);font-size:12px;">
            <span>رصيدك في الميدان: <strong style="color:#00FF86;">${myWins} انتصار</strong></span>
            <button type="button" onclick="DarMysteryDuel.openLeaderboardSheet()" style="background:rgba(255,255,255,0.15);color:#FDE68A;border:1px solid rgba(255,255,255,0.28);border-radius:999px;padding:2px 10px;font-size:11.5px;font-weight:700;cursor:pointer;">
              🏆 فرسان الميدان
            </button>
          </div>
        </div>

        <div class="card card-compact stack-md">
          <div class="row-between">
            <span style="font-size:13px;font-weight:800;color:var(--se-navy-900);">اختر اللعبة وادخل فوراً:</span>
            <span class="text-xs text-muted font-bold">15 ثانية للحركة</span>
          </div>

          <div class="segmented">
            <button type="button" class="segmented-btn ${selectedGame === 'xo' ? 'active' : ''}" onclick="DarMysteryDuel.selectGame('xo')">
              ❌⭕ إكس أو المتلاشية
            </button>
            <button type="button" class="segmented-btn ${selectedGame === 'c4' ? 'active' : ''}" onclick="DarMysteryDuel.selectGame('c4')">
              🔵🟡 أربع في صف ${!c4Allowed ? '⏳' : (c4Mode !== 'live' ? '🧪' : '')}
            </button>
          </div>

          <div class="md-game-desc">
            <div class="md-game-ico">${selectedGame === 'c4' ? '🔵🟡' : '❌⭕'}</div>
            <div style="min-width:0;flex:1;">
              <div style="font-size:14px;font-weight:800;color:var(--se-navy-900);">
                ${selectedGame === 'c4' ? 'أربع في صف (Connect 4)' : 'إكس أو المتلاشية (Infinite X-O)'}
              </div>
              <div class="text-xs text-muted" style="margin-top:2px;line-height:1.5;">
                ${selectedGame === 'c4'
                  ? 'اضغط على أي عمود لإسقاط قطعتك — وأول من يرصّ 4 متتالية يفوز على الخصم المجهول!'
                  : 'لكل لاعب 3 علامات فقط — الرابعة تمسح أقدم علامة! سريعة ومستحيل تنتهي تعادل.'}
              </div>
            </div>
          </div>

          <div class="stack-sm">
            <button type="button" class="btn btn-primary btn-block" onclick="DarMysteryDuel.startOrJoinLiveMatch()">
              ⚔️ ابحث عن خصم مجهول الآن (لايف)
            </button>
            <button type="button" class="btn btn-soft btn-block" onclick="DarMysteryDuel.startPractice()">
              ⚡ تدريب سريع على اللوحة (بدون إشعار)
            </button>
          </div>
        </div>

        ${isPrimAdmin ? `
          <div class="card card-compact" style="background:linear-gradient(135deg,rgba(0,31,94,0.05),rgba(0,181,226,0.10));border:1.5px solid rgba(0,102,204,0.32);">
            <div class="row-between" style="gap:8px;flex-wrap:wrap;">
              <div style="font-size:12px;font-weight:800;color:var(--se-navy-900);">
                ${mode === 'live'
                  ? (c4Mode === 'live' ? '🚀 الميدان + اللعبتين مفتوحة للعائلة' : '🚀 إكس أو مفتوحة للجميع • أربع في صف جاهزة للتدشين')
                  : `👑 وضع التجربة الخاص (الأدمن${getTesters().length ? ` + ${getTesters().length} مختبرين` : ' فقط'})`}
              </div>
              <button type="button" class="btn btn-gold btn-xs" onclick="DarMysteryDuel.openAccessSheet()">👑 الإتاحة / التدشين</button>
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  return {
    ROOM_PREFIX,
    ROOM_KEY,
    ROOM_KEYS,
    GAME_KEY,
    canAccess,
    canAccessC4,
    getMode,
    getC4Mode,
    getTesters,
    isInvitedTesterOnly,
    isWaitingRoomLive,
    getWaitingCount,
    getLivePlayingCount,
    isInActiveMatch,
    syncRooms,
    onRealtimeRoom,
    goToUnmaskStage,
    triggerMaskReveal,
    toggleFinalBoardPeek,
    openAccessSheet,
    toggleTesterCheck,
    filterTesterList,
    saveTesters,
    launchOfficial,
    launchC4Official,
    setMode,
    setC4Mode,
    selectGame,
    startOrJoinLiveMatch,
    acceptLiveMatch,
    cancelWaiting,
    leaveFinishedMatch,
    playLiveXO,
    playLiveC4,
    sendEmoji,
    startPractice,
    exitPractice,
    playPracticeXO,
    playPracticeC4,
    openLeaderboardSheet,
    shareWhatsApp,
    mount,
    cleanup,
    render
  };
})();
