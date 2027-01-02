/**
 * دار سَرَّة — مغامرات عبدالرحمن و جود (3D Living Room Endless Runner)
 * v50: غرفة الوالدة الأصلية الواقعية + سجادة 3D هادئة + تلفزيون حي بصورة وعبارات تحفيزية
 *      + استجابة لمس فورية (Native Touch) + زحف حقيقي تحت الطاولة + صلاحيات تجربة للأدمن والمختبرين
 */
window.DarBabyRunner = (() => {
  const GAME_KEY = 'مغامرات عبدالرحمن وجود';
  const MODE_SETTING_KEY = 'وضع_لعبة_النونو';
  const TESTERS_SETTING_KEY = 'مختبرو_لعبة_النونو';
  const LAUNCH_AT_KEY = 'تاريخ_تدشين_لعبة_النونو';
  const FONT_AR = '"Tajawal", "IBM Plex Sans Arabic", system-ui, sans-serif';
  const ASSET_VER = (window.DAR_CONFIG && window.DAR_CONFIG.APP_VERSION) || '20270102v76';
  const ASSET_BASE = '../assets/baby-runner/';

  const ASSET_FILES = {
    room_bg: 'room_bg.webp',
    carpet_calm: 'carpet_calm.webp',
    portrait_abdulrahman: 'portrait_abdulrahman.webp',
    portrait_joud: 'portrait_joud.webp',
    cheer_joud: 'cheer_joud.webp',
    cheer_abd: 'cheer_abd.webp',
    abd_crawl1: 'abd_crawl1.webp',
    abd_crawl2: 'abd_crawl2.webp',
    abd_jump: 'abd_jump.webp',
    abd_slide: 'abd_slide.webp',
    joud_crawl1: 'joud_crawl1.webp',
    joud_crawl2: 'joud_crawl2.webp',
    joud_jump: 'joud_jump.webp',
    joud_slide: 'joud_slide.webp',
    obs_table: 'obs_table.webp',
    obs_pillows: 'obs_pillows.webp',
    obs_ball: 'obs_ball.webp',
    obs_crate: 'obs_crate.webp',
    item_pacifier: 'item_pacifier.webp',
    item_bottle: 'item_bottle.webp',
    item_diaper: 'item_diaper.webp',
    item_magnet: 'item_magnet.webp',
    item_shield: 'item_shield.webp'
  };

  const IMG = {};
  let assetsLoading = false;
  let assetsReady = false;

  function assetUrl(name) {
    return `${ASSET_BASE}${ASSET_FILES[name]}?v=${encodeURIComponent(ASSET_VER)}`;
  }

  function preloadAssets(onDone) {
    if (assetsReady) {
      if (onDone) onDone();
      return;
    }
    if (assetsLoading) return;
    assetsLoading = true;
    const keys = Object.keys(ASSET_FILES);
    let loaded = 0;
    keys.forEach((k) => {
      const im = new Image();
      im.onload = im.onerror = () => {
        loaded++;
        if (loaded === keys.length) {
          assetsReady = true;
          assetsLoading = false;
          if (onDone) onDone();
          drawIdleScene();
        }
      };
      im.src = assetUrl(k);
      IMG[k] = im;
    });
  }

  // ================= ACCESS CONTROL (ADMIN + SELECTED TESTERS + LIVE LAUNCH) =================
  function getMode() {
    const settings = (window.DarState && DarState.state && DarState.state.data && DarState.state.data.settings) || {};
    const raw = String(settings[MODE_SETTING_KEY] || 'admin_only').trim().toLowerCase();
    return raw === 'live' ? 'live' : 'admin_only';
  }

  function getTesters() {
    const settings = (window.DarState && DarState.state && DarState.state.data && DarState.state.data.settings) || {};
    const raw = settings[TESTERS_SETTING_KEY];
    if (!raw) return [];
    if (Array.isArray(raw)) return raw.map(x => String(x || '').trim()).filter(Boolean);
    try {
      const parsed = JSON.parse(String(raw));
      if (Array.isArray(parsed)) return parsed.map(x => String(x || '').trim()).filter(Boolean);
    } catch (_) {}
    return String(raw).split(/[,،\n]+/).map(s => s.trim()).filter(Boolean);
  }

  function normName(n) {
    if (window.DarState && DarState.normalizeKey) return DarState.normalizeKey(n);
    return String(n || '').trim().toLowerCase();
  }

  function canAccess(user = null) {
    if (!window.DarState) return false;
    const u = user || DarState.state.currentUser;
    if (!u) return false;
    if (DarState.isPrimaryAdmin(u) || DarState.isAdmin(u)) return true;
    if (getMode() === 'live') return true;
    const me = normName(u.name);
    if (!me) return false;
    return getTesters().some(t => normName(t) === me);
  }

  function isInvitedTesterOnly() {
    if (!window.DarState || !DarState.state.currentUser) return false;
    if (DarState.isAdmin()) return false;
    return getMode() !== 'live' && canAccess();
  }

  // Admin modal to pick exactly who can preview the game & give feedback!
  let tempSelectedTesters = new Set();

  function openAccessSheet() {
    if (!DarState.isPrimaryAdmin()) {
      DarUI.toast('إدارة صلاحية اللعبة مخصصة للأدمن الرئيسي فقط');
      return;
    }
    const mode = getMode();
    tempSelectedTesters = new Set(getTesters().map(normName));
    const allMembers = (DarState.state.data.members || [])
      .filter(m => m && m.name && !DarState.isPrimaryAdmin(m))
      .sort((a, b) => String(DarState.displayName(a.name)).localeCompare(String(DarState.displayName(b.name)), 'ar'));

    const renderListHtml = (filter = '') => {
      const q = normName(filter);
      const list = allMembers.filter(m => !q || normName(m.name).includes(q) || normName(DarState.displayName(m.name)).includes(q));
      if (!list.length) {
        return `<div class="text-xs text-muted" style="text-align:center;padding:16px;">لا يوجد أعضاء مطابقون</div>`;
      }
      return list.map(m => {
        const key = normName(m.name);
        const checked = tempSelectedTesters.has(key);
        const dName = DarState.displayName(m.name);
        const safeJsArg = String(m.name || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');
        return `
          <label style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:14px;border:1.5px solid ${checked ? '#0066CC' : 'rgba(0,31,94,0.12)'};background:${checked ? 'rgba(0,102,204,0.08)' : '#FFFFFF'};cursor:pointer;">
            <div style="display:flex;align-items:center;gap:9px;min-width:0;">
              <input type="checkbox" ${checked ? 'checked' : ''} onchange="DarBabyRunner.toggleTesterCheck('${safeJsArg}', this.checked)" style="width:19px;height:19px;accent-color:#0066CC;cursor:pointer;" />
              <div style="min-width:0;">
                <div style="font-size:14px;font-weight:800;color:var(--se-navy-900);">${DarState.esc(dName)}</div>
                ${dName !== m.name ? `<div style="font-size:11px;color:var(--se-ink-500);">${DarState.esc(m.name)}</div>` : ''}
              </div>
            </div>
            <span class="badge ${checked ? 'badge-success' : 'badge-muted'}" style="font-size:10.5px;">${checked ? '✓ يشوف اللعبة' : 'مخفية عنه'}</span>
          </label>
        `;
      }).join('');
    };

    const html = `
      <div class="stack-md">
        <div style="padding:12px 13px;border-radius:16px;background:linear-gradient(135deg,rgba(0,31,94,0.07),rgba(245,158,11,0.14));border:1.5px solid rgba(245,158,11,0.40);">
          <div style="font-size:13.5px;font-weight:800;color:var(--se-navy-900);margin-bottom:8px;">
            ${mode === 'live' ? '🚀 الوضع الحالي: مفتوحة لجميع أفراد العائلة' : '🔒 الوضع الحالي: وضع التجربة (الأدمن + المختبرين المختارين فقط)'}
          </div>
          ${mode === 'live' ? `
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-soft btn-xs" onclick="DarBabyRunner.setMode('admin_only')">🔒 إرجاع لوضع التجربة الخاص</button>
            </div>
          ` : `
            <div class="stack-xs" style="background:rgba(255,255,255,0.75);padding:10px;border-radius:12px;border:1px solid rgba(0,31,94,0.1);margin-bottom:9px;">
              <div style="font-size:12px;font-weight:800;color:#001F5E;">🎉 خيارات التدشين الرسمي للعائلة:</div>
              <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:700;color:#1E293B;cursor:pointer;">
                <input type="checkbox" id="brLaunchPushChk" checked style="width:17px;height:17px;accent-color:#0066CC;" />
                <span>🔔 إرسال إشعار فوري لجوالات العائلة</span>
              </label>
              <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:700;color:#1E293B;cursor:pointer;">
                <input type="checkbox" id="brLaunchPostChk" checked style="width:17px;height:17px;accent-color:#0066CC;" />
                <span>📣 نشر منشور تدشين في ساحة الدار (تقدر تعدّله بأي وقت)</span>
              </label>
              <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:700;color:#1E293B;cursor:pointer;">
                <input type="checkbox" id="brLaunchResetChk" style="width:17px;height:17px;accent-color:#DC2626;" />
                <span>🧹 تصفير أرقام التجربة قبل التدشين (اتركه فاضي لو تبي رقمك يبقى تحدّي لهم!)</span>
              </label>
            </div>
            <button type="button" id="brLaunchOfficialBtn" class="btn btn-gold btn-block btn-sm" style="font-weight:900;" onclick="DarBabyRunner.launchOfficial()">
              🚀 تدشين اللعبة رسمياً لجميع العائلة الآن
            </button>
          `}
        </div>

        <div class="stack-xs">
          <div class="row-between">
            <strong style="font-size:13.5px;color:var(--se-navy-900);">👥 اختر من يرى اللعبة ويجربها معك:</strong>
            <span class="badge badge-info" id="brTestersCountBadge">${tempSelectedTesters.size} مختبر</span>
          </div>
          <input type="search" id="brTesterSearch" class="input" placeholder="ابحث باسم العضو..." oninput="DarBabyRunner.filterTesterList(this.value)" />
        </div>

        <div id="brTestersList" class="stack-xs" style="max-height:36vh;overflow-y:auto;padding-left:2px;">
          ${renderListHtml('')}
        </div>

        <div style="display:flex;gap:8px;">
          <button type="button" class="btn btn-primary" style="flex:1;" onclick="DarBabyRunner.saveTesters()">💾 حفظ الصلاحيات الآن</button>
          <button type="button" class="btn btn-soft" onclick="DarUI.closeSheet()">إغلاق</button>
        </div>
      </div>
    `;

    DarBabyRunner._renderTesterListFn = renderListHtml;
    DarUI.openSheet({
      title: '👑 صلاحيات وتدشين «مغامرات عبدالرحمن و جود»',
      subtitle: 'حدد المختبرين الآن، أو دشّن اللعبة رسمياً للعائلة يوم تقرر 🚀',
      html
    });
  }

  function toggleTesterCheck(memberName, isChecked) {
    const key = normName(memberName);
    if (isChecked) tempSelectedTesters.add(key);
    else tempSelectedTesters.delete(key);
    const badge = document.getElementById('brTestersCountBadge');
    if (badge) badge.textContent = `${tempSelectedTesters.size} مختبر`;
    const searchEl = document.getElementById('brTesterSearch');
    filterTesterList(searchEl ? searchEl.value : '');
  }

  function filterTesterList(q) {
    const box = document.getElementById('brTestersList');
    if (box && DarBabyRunner._renderTesterListFn) {
      box.innerHTML = DarBabyRunner._renderTesterListFn(q || '');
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
        ? `✅ تم منح صلاحية التجربة لـ ${exactNames.length} عضو — تظهر لهم الآن فوراً!`
        : '🔒 تم حصر اللعبة على الأدمن فقط ✓');
      if (window.DarViews && DarViews.Games) DarViews.Games.render();
    } catch (err) {
      DarUI.toast(err.message || 'تعذر حفظ الصلاحيات');
    }
  }

  async function launchOfficial() {
    if (!DarState.isPrimaryAdmin()) return;
    const sendPush = Boolean(document.getElementById('brLaunchPushChk')?.checked);
    const publishPost = Boolean(document.getElementById('brLaunchPostChk')?.checked);
    const resetScores = Boolean(document.getElementById('brLaunchResetChk')?.checked);
    if (!confirm('تأكيد تدشين لعبة «مغامرات عبدالرحمن و جود» رسمياً لجميع أفراد العائلة الآن؟ 🚀')) return;

    const btn = document.getElementById('brLaunchOfficialBtn');
    if (btn) { btn.disabled = true; btn.textContent = 'جاري التدشين الرسمي...'; }
    try {
      if (resetScores && DarAPI.isSupabase && DarAPI.isSupabase()) {
        const sb = DarAPI.getSupabaseClient();
        if (sb) await sb.from('game_scores').delete().eq('game', GAME_KEY);
      }

      await DarAPI.saveSettings({
        [MODE_SETTING_KEY]: 'live',
        [LAUNCH_AT_KEY]: new Date().toISOString()
      });

      if (publishPost && DarAPI.addMemory) {
        const myBest = resetScores ? 0 : getMyCloudBest();
        const challengeLine = myBest > 0
          ? `\nورقمي القياسي حالياً ${myBest.toLocaleString('en-US')} نقطة — ورّونا من يقدر يتجاوزه! 🔥👑`
          : '\nادخلوا الآن وورّونا من يمسك المركز الأول في الصدارة! 🔥👑';
        await DarAPI.addMemory({
          kind: 'خبر',
          title: '🎉 وصلت لعبة «مغامرات عبدالرحمن و جود» في مجلس الوالدة! 👶🎀',
          body: 'بشرى حلوة لكل العائلة 💛\nدشّنا اليوم لعبة جديدة حصرية لدار سَرَّة داخل مجلس الوالدة الحقيقي! اختاروا عبدالرحمن أو جود، اجمعوا الرضّاعات واللهايات وتفادوا الحواجز وجود وعبدالرحمن يشجّعونكم عند الباب 🍼👏' + challengeLine,
          eventDate: new Date().toISOString().slice(0, 10),
          isAnnual: false,
          directImageUrl: 'https://eng-bsm.github.io/dar-sarrah/assets/baby-runner/room_bg.webp',
          majlis: 'all',
          skipPush: true
        });
      }

      if (sendPush && DarAPI.sendWebPush) {
        const me = DarState.state.currentUser ? DarState.state.currentUser.name : '';
        DarAPI.sendWebPush({
          title: '🎉 مفاجأة دار سَرَّة وصلت!',
          body: 'انفتحت لعبة «مغامرات عبدالرحمن و جود» في مجلس الوالدة 👶🎀🍼 — ادخل وجرّب تتجاوز الرقم القياسي!',
          tab: 'games',
          excludeMember: me,
          targetMembers: DarAPI.getEligiblePushTargetsForMajlis ? DarAPI.getEligiblePushTargetsForMajlis('all') : []
        });
      }

      DarUI.closeSheet();
      if (window.DarUI && DarUI.playSound) DarUI.playSound('fanfare');
      DarUI.toast('🚀 تم تدشين «مغامرات عبدالرحمن و جود» رسمياً لجميع العائلة! 🎉');
      if (window.DarApp && DarApp.refreshData) await DarApp.refreshData(false);
      else if (window.DarViews && DarViews.Games) DarViews.Games.render();
    } catch (err) {
      DarUI.toast(err.message || 'تعذر إتمام التدشين، حاول مرة أخرى');
      if (btn) { btn.disabled = false; btn.textContent = '🚀 تدشين اللعبة رسمياً لجميع العائلة الآن'; }
    }
  }

  async function setMode(nextMode) {
    if (!DarState.isPrimaryAdmin()) return;
    const clean = nextMode === 'live' ? 'live' : 'admin_only';
    if (clean === 'live' && !confirm('هل تريد إطلاق لعبة «مغامرات عبدالرحمن و جود» لجميع أفراد عائلة دار سَرَّة الآن؟')) return;
    try {
      await DarAPI.saveSettings({ [MODE_SETTING_KEY]: clean });
      DarUI.closeSheet();
      DarUI.toast(clean === 'live'
        ? '🚀 تم إطلاق «مغامرات عبدالرحمن و جود» لجميع العائلة!'
        : '🔒 تم إرجاع اللعبة لوضع التجربة (الأدمن + المختبرين فقط) ✓');
      if (window.DarViews && DarViews.Games) DarViews.Games.render();
    } catch (err) {
      DarUI.toast(err.message || 'تعذر تحديث وضع اللعبة');
    }
  }

  // ================= BABY-FRIENDLY SFX (Synced with DarState.state.soundMuted) =================
  let audioCtx = null;
  function isSoundMuted() {
    return Boolean(window.DarState && DarState.state && DarState.state.soundMuted);
  }
  function ensureAudio() {
    if (isSoundMuted()) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  }
  function playTone(freq, dur, type = 'sine', vol = 0.11, endFreq = null, delay = 0) {
    const ac = ensureAudio();
    if (!ac) return;
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(vol, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain); gain.connect(ac.destination);
    osc.start(now); osc.stop(now + dur + 0.02);
  }
  function haptic(pattern) {
    try { if (navigator && navigator.vibrate) navigator.vibrate(pattern); } catch (_) {}
  }

  const SCALE = [523, 587, 659, 698, 784, 880, 988, 1047];
  const SFX = {
    tick(go) { playTone(go ? 880 : 520, go ? 0.16 : 0.08, 'triangle', 0.12, go ? 1180 : 480); },
    lane() { playTone(400, 0.055, 'triangle', 0.08, 580); },
    jump() { playTone(350, 0.13, 'sine', 0.12, 860); playTone(560, 0.09, 'triangle', 0.07, 1080, 0.03); },
    fastFall() { playTone(520, 0.10, 'sine', 0.10, 190); },
    slide() { playTone(480, 0.11, 'sine', 0.09, 210); },
    pacifier(i) { const f = SCALE[i % SCALE.length]; playTone(f, 0.085, 'sine', 0.12, f * 1.15); },
    bottle() { playTone(620, 0.08, 'sine', 0.12, 930); playTone(930, 0.11, 'triangle', 0.11, 1240, 0.065); },
    diaper() { playTone(300, 0.07, 'triangle', 0.13, 720); playTone(720, 0.10, 'sine', 0.13, 1180, 0.06); playTone(980, 0.11, 'sine', 0.10, 1420, 0.12); },
    shield() { [523, 784, 1047, 1568].forEach((f, i) => playTone(f, 0.11, 'triangle', 0.11, f * 1.04, i * 0.045)); },
    shieldBreak() { playTone(740, 0.12, 'sawtooth', 0.11, 240); playTone(980, 0.14, 'triangle', 0.12, 1320, 0.05); },
    nearMiss() { playTone(784, 0.07, 'sine', 0.09, 1180); },
    magnet() { [523, 659, 784, 1047, 1318].forEach((f, i) => playTone(f, 0.10, 'triangle', 0.10, f * 1.06, i * 0.04)); },
    milestone() { [587, 740, 880, 1175, 1397].forEach((f, i) => playTone(f, 0.12, 'sine', 0.12, f * 1.08, i * 0.055)); },
    mission() { [659, 880, 1175].forEach((f, i) => playTone(f, 0.11, 'triangle', 0.12, f * 1.05, i * 0.055)); },
    crash() { playTone(340, 0.15, 'triangle', 0.15, 175); playTone(260, 0.22, 'sine', 0.13, 135, 0.09); playTone(720, 0.08, 'sine', 0.08, 920, 0.20); }
  };

  // ================= RANKS, MISSIONS, LIVE TV SLOGANS & REAL FAMILY MILESTONES =================
  const RANKS = [
    { min: 0,    label: '🐣 نونو يتقلّب' },
    { min: 300,  label: '👶 بطل الحبو' },
    { min: 700,  label: '🚀 صاروخ الصالة' },
    { min: 1200, label: '🍼 ملك الرضّاعات' },
    { min: 2000, label: '🌟 أسطورة دار سَرَّة' }
  ];
  function getRankForScore(sc) {
    let r = RANKS[0];
    for (const rk of RANKS) if (sc >= rk.min) r = rk;
    return r;
  }

  const MISSION_TEMPLATES = [
    { type: 'pacifier', target: 10, reward: 120, label: 'اجمع 10 لهايات 👶' },
    { type: 'slide',    target: 3,  reward: 150, label: 'ازحف تحت 3 طاولات 🪑' },
    { type: 'jump',     target: 4,  reward: 140, label: 'اقفز 4 حواجز ⬆️' },
    { type: 'bottle',   target: 4,  reward: 150, label: 'اجمع 4 رضّاعات 🍼' },
    { type: 'diaper',   target: 2,  reward: 160, label: 'اجمع حفاظتين 😂🧷' }
  ];

  const IDLE_TV_SLOGANS = {
    abdulrahman: [
      'يلا يا عبدالرحمن! 🔥',
      'جود تشجّعك عند الباب! 🍼',
      'كفو يا بطل الصالة! 🔵',
      'دار سَرَّة تشجعك! 👑',
      'تقدر تكسر الرقم! 🏆'
    ],
    joud: [
      'كفو يا جود! 🩷✨',
      'عبدالرحمن يشجّعك! 🍼',
      'أميرة الحبو وصلت! 👑',
      'دار سَرَّة تشجعك! 💛',
      'تقدرين تكسرين الرقم! 🏆'
    ]
  };

  function buildFamilyMilestones() {
    const me = normName(DarState.state.currentUser && DarState.state.currentUser.name);
    const liveScores = (DarState.state.data.games || [])
      .filter(g => g.game === GAME_KEY && DarState.num(g.score) >= 80 && normName(g.memberName) !== me)
      .sort((a, b) => DarState.num(a.score) - DarState.num(b.score));

    if (liveScores.length >= 1) {
      const picked = [];
      const seen = new Set();
      liveScores.forEach(g => {
        const k = normName(g.memberName);
        if (seen.has(k)) return;
        seen.add(k);
        picked.push({
          name: DarState.displayName(g.memberName),
          score: Math.round(DarState.num(g.score)),
          icon: '🔥'
        });
      });
      const chosen = picked.length <= 3 ? picked : [picked[0], picked[Math.floor(picked.length / 2)], picked[picked.length - 1]];
      if (chosen.length) chosen[chosen.length - 1].icon = '👑';
      return chosen.map(m => ({ ...m, spawned: false, passed: false }));
    }

    return [
      { name: 'الهدف الأول', score: 250, icon: '🔥', spawned: false, passed: false },
      { name: 'تحدي الصالة', score: 550, icon: '🚀', spawned: false, passed: false },
      { name: 'الرقم القياسي', score: 900, icon: '👑', spawned: false, passed: false }
    ];
  }

  function getMyCloudBest() {
    const me = normName(DarState.state.currentUser && DarState.state.currentUser.name);
    const row = (DarState.state.data.games || []).find(g => g.game === GAME_KEY && normName(g.memberName) === me);
    return row ? Math.round(DarState.num(row.score)) : 0;
  }

  // ================= ENGINE STATE & REALISTIC ROOM GEOMETRY =================
  const W = 540, H = 960;
  const ROOM_SHIFT_Y = 52;
  const HORIZON_Y = 510;
  const BOTTOM_Y = 960;
  const CARPET_TOP_HALF_W = 98;
  const CARPET_BOT_HALF_W = 368;
  const PLAYER_Z = 0.14;

  let canvas = null, ctx = null;
  let selectedHero = 'abdulrahman';
  let padVisible = false;
  let gameState = 'menu'; // 'menu' | 'countdown' | 'playing' | 'paused' | 'crashing' | 'gameover'
  let rafId = null, lastTs = 0;

  let score = 0, distancePts = 0, bonusPts = 0, speed = 0.64, worldDist = 0, timeElapsed = 0;
  let streak = 0, multiplier = 1, pacifierNoteIdx = 0;
  let pacifiers = 0, bottles = 0, diapers = 0, magnetTimer = 0;
  let hasShield = false, invulnTimer = 0;
  let countdownTimer = 0, lastCountdownStep = 4;
  let cheerExciteTimer = 0, cheerHearts = [];
  let tutorialCount = 0, currentRankIdx = 0, crashTimer = 0;
  let camX = 0, camY = 0, screenShake = 0;
  let lastFinalScore = 0;

  let tvMessage = 'يلا يا عبدالرحمن! 🔥';
  let tvMsgTimer = 0;
  let tvRotateIdx = 0;

  let milestones = [], passedMilestones = 0, activeGates = [];
  let missionIdx = 0, activeMission = null;

  const player = {
    lane: 1, laneX: 1, jumpH: 0, jumpVel: 0, isJumping: false,
    slideTimer: 0, slideGrace: 0, animPhase: 0, tilt: 0,
    squashX: 1, squashY: 1, queuedAction: '', queueTimer: 0
  };

  let obstacles = [], items = [], particles = [], floatTexts = [];
  let spawnCooldown = 0.48, bannerTimer = null;
  let boundKeyHandler = null, boundMouseMove = null, boundMouseUp = null;

  function isRunning() {
    return (gameState === 'playing' || gameState === 'countdown' || gameState === 'crashing' || gameState === 'paused')
      && Boolean(document.getElementById('brGameCanvas'));
  }

  function cleanup() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    clearTimeout(bannerTimer);
    if (boundKeyHandler) { window.removeEventListener('keydown', boundKeyHandler); boundKeyHandler = null; }
    if (boundMouseMove) { window.removeEventListener('mousemove', boundMouseMove); boundMouseMove = null; }
    if (boundMouseUp) { window.removeEventListener('mouseup', boundMouseUp); boundMouseUp = null; }
    gameState = 'menu';
    canvas = null;
    ctx = null;
  }

  function setTvMessage(msg, holdSec = 2.4) {
    tvMessage = msg;
    tvMsgTimer = holdSec;
  }

  function exciteDoorCheerer(dur = 1.6) {
    cheerExciteTimer = Math.max(cheerExciteTimer, dur);
    const bgShiftX = -camX * 0.20;
    const cx = 407 + bgShiftX;
    const cy = 434 + camY * 0.35;
    const icons = selectedHero === 'abdulrahman' ? ['🩷', '✨', '🍼'] : ['💙', '✨', '🍼'];
    for (let i = 0; i < 2; i++) {
      cheerHearts.push({
        x: cx + (Math.random() - 0.5) * 38,
        y: cy - 10,
        vy: -36 - Math.random() * 24,
        vx: (Math.random() - 0.5) * 18,
        txt: icons[Math.floor(Math.random() * icons.length)],
        life: 0.9, maxLife: 0.9
      });
    }
  }

  function project(laneFloat, z) {
    const cz = Math.max(-0.15, Math.min(0.995, z));
    const base = Math.max(0.0001, 1 - Math.max(0, cz));
    const t = Math.pow(base, 1.56);
    const hy = HORIZON_Y + camY * 0.35;
    const by = BOTTOM_Y + camY * 0.70;
    const y = hy + (by - hy) * t;
    const halfW = CARPET_TOP_HALF_W + (CARPET_BOT_HALF_W - CARPET_TOP_HALF_W) * t;
    const parallaxShift = -camX * (0.20 + 0.80 * t);
    const x = W / 2 + parallaxShift + (laneFloat - 1) * (halfW * 0.56);
    const scale = 0.28 + 0.90 * t;
    return { x, y, scale, halfW, t, centerX: W / 2 + parallaxShift };
  }

  function showBanner(text, dur = 1700) {
    const el = document.getElementById('brEventBanner');
    if (!el) return;
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => {
      const b = document.getElementById('brEventBanner');
      if (b) b.classList.remove('show');
    }, dur);
  }

  function spawnParticles(x, y, color, count = 12) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const spd = 65 + Math.random() * 185;
      particles.push({
        x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 55,
        size: 4 + Math.random() * 5, color, life: 0.38 + Math.random() * 0.30, maxLife: 0.68
      });
    }
  }

  function addFloatText(x, y, text, color = '#FDE68A') {
    floatTexts.push({ x, y, text, color, life: 0.76, maxLife: 0.76 });
  }

  function initMission(idx) {
    const tpl = MISSION_TEMPLATES[idx % MISSION_TEMPLATES.length];
    activeMission = { ...tpl, progress: 0 };
    const el = document.getElementById('brHudMission');
    if (el) el.innerHTML = `🎯 ${activeMission.label}: <b>0/${activeMission.target}</b>`;
  }

  function advanceMission(type, amount = 1) {
    if (!activeMission || activeMission.type !== type) return;
    activeMission.progress += amount;
    if (activeMission.progress >= activeMission.target) {
      bonusPts += activeMission.reward;
      SFX.mission();
      showBanner(`🎯 مهمة مكتملة! +${activeMission.reward} نقطة 🌟`, 1850);
      setTvMessage(`كفو! مهمة مكتملة +${activeMission.reward} 🎯`, 2.6);
      const pPos = project(player.laneX, PLAYER_Z);
      spawnParticles(pPos.x, pPos.y - 60, '#38BDF8', 18);
      missionIdx++;
      initMission(missionIdx);
    } else {
      const el = document.getElementById('brHudMission');
      if (el) el.innerHTML = `🎯 ${activeMission.label}: <b>${activeMission.progress}/${activeMission.target}</b>`;
    }
  }

  // ================= GOLDEN SWEET-SPOT WAVE PATTERNS =================
  function spawnWave() {
    const phase = timeElapsed < 18 ? 1 : (timeElapsed < 45 ? 2 : 3);
    const lanes = [0, 1, 2];
    for (let i = lanes.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
    }

    const patternRoll = Math.random();

    if (phase === 3 && patternRoll < 0.24) {
      obstacles.push({ lane: lanes[0], z: 0.99, type: 'table', speedMult: 1.0, rot: 0, passed: false, nearMissed: false, showHint: false });
      obstacles.push({ lane: lanes[1], z: 0.99, type: 'pillows', speedMult: 1.0, rot: 0, passed: false, nearMissed: false, showHint: false });
      obstacles.push({ lane: lanes[2], z: 0.99, type: 'crate', speedMult: 1.0, rot: 0, passed: false, nearMissed: false, showHint: false });
      items.push({ lane: lanes[0], z: 0.99, kind: 'diaper', elev: 14, bobOffset: 0.2, collected: false });
      items.push({ lane: lanes[1], z: 0.99, kind: 'bottle', elev: 72, bobOffset: 0.8, collected: false });
    } else if (patternRoll < 0.29) {
      const lane = lanes[0];
      const jumpObs = Math.random() < 0.55 ? 'pillows' : 'crate';
      obstacles.push({ lane, z: 0.99, type: jumpObs, speedMult: 1.0, rot: 0, passed: false, nearMissed: false, showHint: tutorialCount < 3 });
      tutorialCount++;
      for (let k = 0; k < 4; k++) {
        items.push({ lane, z: 0.91 + k * 0.068, kind: k === 2 ? 'bottle' : 'pacifier', elev: (k === 1 || k === 2) ? 74 : 24, bobOffset: k * 0.6, collected: false });
      }
      if (phase >= 2 || Math.random() < 0.45) {
        obstacles.push({ lane: lanes[1], z: 1.01, type: Math.random() < 0.5 ? 'crate' : 'ball', speedMult: 1.0, rot: 0, passed: false, nearMissed: false, showHint: false });
      }
    } else if (patternRoll < 0.56) {
      const lane = lanes[0];
      obstacles.push({ lane, z: 0.99, type: 'table', speedMult: 1.0, rot: 0, passed: false, nearMissed: false, showHint: tutorialCount < 3 });
      tutorialCount++;
      for (let k = 0; k < 3; k++) {
        items.push({ lane, z: 0.95 + k * 0.074, kind: k === 1 ? 'diaper' : 'pacifier', elev: 14, bobOffset: k * 0.6, collected: false });
      }
      if (phase >= 2 || Math.random() < 0.45) {
        obstacles.push({ lane: lanes[1], z: 1.02, type: Math.random() < 0.55 ? 'crate' : 'pillows', speedMult: 1.0, rot: 0, passed: false, nearMissed: false, showHint: false });
      }
    } else {
      const doubleChance = phase === 1 ? 0.42 : (phase === 2 ? 0.68 : 0.82);
      const count = Math.random() < doubleChance ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const lane = lanes[i];
        const r = Math.random();
        let type = 'crate';
        if (phase === 1) type = r < 0.34 ? 'table' : (r < 0.68 ? 'pillows' : 'crate');
        else type = r < 0.27 ? 'table' : (r < 0.54 ? 'ball' : (r < 0.78 ? 'pillows' : 'crate'));
        obstacles.push({
          lane, z: 0.99 + i * 0.03, type,
          speedMult: type === 'ball' ? 1.20 : 1.0,
          rot: 0, passed: false, nearMissed: false,
          showHint: tutorialCount < 3
        });
        tutorialCount++;
      }

      const openLane = lanes[count];
      const spawnShield = !hasShield && timeElapsed > 18 && Math.random() < 0.09;
      const spawnMagnet = !spawnShield && magnetTimer <= 0 && Math.random() < 0.14;
      const spawnDiaper = !spawnShield && !spawnMagnet && Math.random() < 0.28;
      for (let k = 0; k < 4; k++) {
        let kind = 'pacifier';
        if (k === 1 && spawnShield) kind = 'shield';
        else if (k === 1 && spawnMagnet) kind = 'magnet';
        else if (k === 2 && spawnDiaper) kind = 'diaper';
        else if (k === 3 && Math.random() < 0.45) kind = 'bottle';
        items.push({ lane: openLane, z: 0.96 + k * 0.078, kind, elev: 18, bobOffset: k * 0.55, collected: false });
      }
    }

    const baseGap = phase === 1 ? 1.06 : (phase === 2 ? 0.84 : 0.66);
    spawnCooldown = Math.max(0.56, baseGap - Math.min(0.10, timeElapsed / 520));
  }

  function checkLaneSwapNearMiss(prevLane) {
    const pPos = project(player.laneX, PLAYER_Z);
    for (const o of obstacles) {
      if (!o.nearMissed && o.lane === prevLane && o.z > PLAYER_Z + 0.02 && o.z < PLAYER_Z + 0.18) {
        o.nearMissed = true;
        bonusPts += 25;
        SFX.nearMiss();
        haptic(10);
        exciteDoorCheerer(1.1);
        spawnParticles(pPos.x, pPos.y - 35, '#38BDF8', 10);
        addFloatText(pPos.x, pPos.y - 82, '⚡ تفادي احترافي! +25', '#38BDF8');
        break;
      }
    }
  }

  // ================= ZERO-LAG ARCADE INPUT =================
  function performAction(act) {
    if (gameState !== 'playing') return;
    const pPos = project(player.laneX, PLAYER_Z);

    if (act === 'left') {
      if (player.lane > 0) {
        const prev = player.lane;
        player.lane--;
        player.tilt = -0.22;
        player.squashX = 0.92; player.squashY = 1.06;
        SFX.lane();
        haptic(6);
        spawnParticles(pPos.x, pPos.y, '#FDE68A', 4);
        checkLaneSwapNearMiss(prev);
      }
    } else if (act === 'right') {
      if (player.lane < 2) {
        const prev = player.lane;
        player.lane++;
        player.tilt = 0.22;
        player.squashX = 0.92; player.squashY = 1.06;
        SFX.lane();
        haptic(6);
        spawnParticles(pPos.x, pPos.y, '#FDE68A', 4);
        checkLaneSwapNearMiss(prev);
      }
    } else if (act === 'up') {
      if (!player.isJumping || player.jumpH < 0.14) {
        player.isJumping = true;
        player.jumpH = Math.max(0.04, player.jumpH);
        player.jumpVel = 4.05;
        player.slideTimer = 0;
        player.slideGrace = 0;
        player.squashX = 0.88; player.squashY = 1.14;
        SFX.jump();
        haptic(8);
        spawnParticles(pPos.x, pPos.y, '#FFFFFF', 7);
      } else {
        player.queuedAction = 'up';
        player.queueTimer = 0.26;
      }
    } else if (act === 'down') {
      if (player.isJumping) {
        player.jumpVel = -10.6;
        player.queuedAction = 'down';
        player.queueTimer = 0.40;
        SFX.fastFall();
      } else {
        player.slideTimer = 0.82;
        player.slideGrace = 0.18;
        player.squashX = 1.06; player.squashY = 0.88;
        SFX.slide();
        haptic(8);
        spawnParticles(pPos.x, pPos.y + 4, '#FDE68A', 8);
        addFloatText(pPos.x, pPos.y - 45, '⬇️ زحف!', '#7DD3FC');
      }
    }
  }

  function bindControls() {
    const frameEl = document.getElementById('brGameFrame');
    const stageEl = document.getElementById('brStageWrap') || frameEl;
    if (!frameEl || !stageEl) return;

    let tStartX = 0, tStartY = 0, tActive = false, tConsumed = false;
    stageEl.addEventListener('touchstart', (e) => {
      if (gameState !== 'playing') return;
      if (e.target.closest('button')) return;
      const t = e.touches[0];
      if (!t) return;
      tStartX = t.clientX; tStartY = t.clientY; tActive = true; tConsumed = false;
    }, { passive: true });

    stageEl.addEventListener('touchmove', (e) => {
      if (!tActive || gameState !== 'playing') return;
      e.preventDefault();
      if (tConsumed) return;
      const t = e.touches[0];
      if (!t) return;
      const dx = t.clientX - tStartX, dy = t.clientY - tStartY;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 10) return;
      tConsumed = true;
      if (Math.abs(dx) > Math.abs(dy)) performAction(dx > 0 ? 'right' : 'left');
      else performAction(dy < 0 ? 'up' : 'down');
    }, { passive: false });

    stageEl.addEventListener('touchend', (e) => {
      if (tActive && !tConsumed && gameState === 'playing') {
        const t = e.changedTouches && e.changedTouches[0];
        if (t) {
          const dx = t.clientX - tStartX, dy = t.clientY - tStartY;
          if (Math.max(Math.abs(dx), Math.abs(dy)) >= 8) {
            if (Math.abs(dx) > Math.abs(dy)) performAction(dx > 0 ? 'right' : 'left');
            else performAction(dy < 0 ? 'up' : 'down');
          }
        }
      }
      tActive = false; tConsumed = false;
    }, { passive: true });

    let mDown = false, mStartX = 0, mStartY = 0, mConsumed = false;
    frameEl.addEventListener('mousedown', (e) => {
      if (gameState !== 'playing' || e.target.closest('button')) return;
      mDown = true; mStartX = e.clientX; mStartY = e.clientY; mConsumed = false;
    });

    if (boundMouseMove) window.removeEventListener('mousemove', boundMouseMove);
    if (boundMouseUp) window.removeEventListener('mouseup', boundMouseUp);
    if (boundKeyHandler) window.removeEventListener('keydown', boundKeyHandler);

    boundMouseMove = (e) => {
      if (!mDown || mConsumed || gameState !== 'playing') return;
      const dx = e.clientX - mStartX, dy = e.clientY - mStartY;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 14) return;
      mConsumed = true;
      if (Math.abs(dx) > Math.abs(dy)) performAction(dx > 0 ? 'right' : 'left');
      else performAction(dy < 0 ? 'up' : 'down');
    };
    boundMouseUp = () => { mDown = false; mConsumed = false; };
    boundKeyHandler = (e) => {
      if (!document.getElementById('brGameCanvas')) return;
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (gameState === 'playing' || gameState === 'paused') togglePause();
        return;
      }
      if (gameState !== 'playing') return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { e.preventDefault(); performAction('left'); }
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { e.preventDefault(); performAction('right'); }
      else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') { e.preventDefault(); performAction('up'); }
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { e.preventDefault(); performAction('down'); }
    };
    window.addEventListener('mousemove', boundMouseMove);
    window.addEventListener('mouseup', boundMouseUp);
    window.addEventListener('keydown', boundKeyHandler);
  }

  // ================= GAME LIFECYCLE =================
  function selectHero(hero) {
    selectedHero = hero === 'joud' ? 'joud' : 'abdulrahman';
    const bAbd = document.getElementById('brPickAbd');
    const bJoud = document.getElementById('brPickJoud');
    if (bAbd) bAbd.classList.toggle('selected', selectedHero === 'abdulrahman');
    if (bJoud) bJoud.classList.toggle('selected', selectedHero === 'joud');
    setTvMessage(selectedHero === 'joud' ? 'كفو يا جود! 🩷✨' : 'يلا يا عبدالرحمن! 🔵🔥', 3.0);
    SFX.lane();
    drawIdleScene();
  }

  function togglePad() {
    padVisible = !padVisible;
    const bar = document.getElementById('brPadBar');
    const btn = document.getElementById('brPadToggleBtn');
    if (bar) bar.classList.toggle('show', padVisible);
    if (btn) btn.classList.toggle('active', padVisible);
  }

  function beginCountdown(isResume = false) {
    gameState = 'countdown';
    countdownTimer = 1.56;
    lastCountdownStep = 4;
    if (!isResume) exciteDoorCheerer(2.0);
    cancelAnimationFrame(rafId);
    lastTs = performance.now();
    rafId = requestAnimationFrame(loop);
  }

  function startGame() {
    ensureAudio();
    score = 0; distancePts = 0; bonusPts = 0; speed = 0.64; worldDist = 0; timeElapsed = 0;
    streak = 0; multiplier = 1; pacifierNoteIdx = 0;
    pacifiers = 0; bottles = 0; diapers = 0; magnetTimer = 0;
    hasShield = false; invulnTimer = 0;
    tutorialCount = 0; currentRankIdx = 0; crashTimer = 0;
    obstacles = []; items = []; particles = []; floatTexts = []; activeGates = []; cheerHearts = [];
    spawnCooldown = 0.48; screenShake = 0; camX = 0; camY = 0;

    player.lane = 1; player.laneX = 1; player.jumpH = 0; player.jumpVel = 0;
    player.isJumping = false; player.slideTimer = 0; player.slideGrace = 0;
    player.animPhase = 0; player.tilt = 0; player.squashX = 1; player.squashY = 1;
    player.queuedAction = ''; player.queueTimer = 0;

    milestones = buildFamilyMilestones();
    passedMilestones = 0;
    missionIdx = 0;
    initMission(0);

    const hudImg = document.getElementById('brHudHeroImg');
    if (hudImg) hudImg.src = assetUrl(selectedHero === 'joud' ? 'portrait_joud' : 'portrait_abdulrahman');
    const startOv = document.getElementById('brStartOverlay');
    const pauseOv = document.getElementById('brPauseOverlay');
    const goOv = document.getElementById('brGameOverOverlay');
    const hud = document.getElementById('brHudLayer');
    const mWrap = document.getElementById('brMagnetBarWrap');
    const sPill = document.getElementById('brShieldPill');
    if (startOv) startOv.classList.add('hidden');
    if (pauseOv) pauseOv.classList.add('hidden');
    if (goOv) goOv.classList.add('hidden');
    if (hud) hud.style.display = 'flex';
    if (mWrap) mWrap.classList.remove('show');
    if (sPill) sPill.classList.remove('show');

    setTvMessage(selectedHero === 'joud' ? 'استعدّي يا جود! 🩷🔥' : 'استعد يا عبدالرحمن! 🔵🔥', 2.4);
    updateHUD();
    beginCountdown(false);
  }

  function togglePause() {
    if (gameState === 'playing') {
      gameState = 'paused';
      cancelAnimationFrame(rafId);
      const pOv = document.getElementById('brPauseOverlay');
      if (pOv) pOv.classList.remove('hidden');
    } else if (gameState === 'paused') {
      const pOv = document.getElementById('brPauseOverlay');
      if (pOv) pOv.classList.add('hidden');
      beginCountdown(true);
    }
  }

  function showStartScreen() {
    gameState = 'menu';
    cancelAnimationFrame(rafId);
    const hud = document.getElementById('brHudLayer');
    const pOv = document.getElementById('brPauseOverlay');
    const goOv = document.getElementById('brGameOverOverlay');
    const sOv = document.getElementById('brStartOverlay');
    if (hud) hud.style.display = 'none';
    if (pOv) pOv.classList.add('hidden');
    if (goOv) goOv.classList.add('hidden');
    if (sOv) sOv.classList.remove('hidden');
    const bestEl = document.getElementById('brStartMyBest');
    if (bestEl) bestEl.textContent = getMyCloudBest().toLocaleString('en-US');
    drawIdleScene();
  }

  function smashWithShield(obsIndex) {
    const o = obstacles[obsIndex];
    const oPos = project(o.lane, o.z);
    hasShield = false;
    invulnTimer = 1.15;
    screenShake = 9;
    SFX.shieldBreak();
    haptic([20, 30, 20]);
    spawnParticles(oPos.x, oPos.y - 40, '#38BDF8', 22);
    spawnParticles(oPos.x, oPos.y - 40, '#FDE047', 16);
    addFloatText(oPos.x, oPos.y - 90, '🛡️ درع الحماية أنقذك!', '#7DD3FC');
    showBanner('🛡️ درع الحماية كسر العائق! كمّل السباق 🔥', 1600);
    setTvMessage('درع الحماية أنقذه! 🛡️🔥', 2.5);
    exciteDoorCheerer(2.0);
    obstacles.splice(obsIndex, 1);
  }

  function beginFunnyCrash() {
    gameState = 'crashing';
    crashTimer = 0.72;
    screenShake = 13;
    SFX.crash();
    haptic([35, 30, 45]);
    setTvMessage('أوووبس! 😂💫 حاول ثاني!', 3.0);
    const pPos = project(player.laneX, PLAYER_Z);
    spawnParticles(pPos.x, pPos.y - 50, '#FDE047', 18);
    addFloatText(pPos.x, pPos.y - 110, 'أوووبس! 💫', '#FEF08A');
  }

  function buildRankGapText(finalScore) {
    const me = normName(DarState.state.currentUser && DarState.state.currentUser.name);
    const bestByMember = new Map();
    (DarState.state.data.games || []).forEach(g => {
      if (g.game !== GAME_KEY) return;
      const k = normName(g.memberName);
      if (!k) return;
      const sc = Math.round(DarState.num(g.score));
      if (!bestByMember.has(k) || sc > bestByMember.get(k).score) {
        bestByMember.set(k, { key: k, name: DarState.displayName(g.memberName), score: sc });
      }
    });
    const prevMy = bestByMember.get(me);
    const effectiveMyScore = Math.max(finalScore, prevMy ? prevMy.score : 0);
    if (me) {
      bestByMember.set(me, {
        key: me,
        name: DarState.displayName(DarState.state.currentUser.name),
        score: effectiveMyScore,
        isMe: true
      });
    }
    const sorted = Array.from(bestByMember.values()).sort((a, b) => b.score - a.score);
    const myIdx = sorted.findIndex(x => x.isMe);
    if (myIdx === -1 || sorted.length <= 1) {
      return '👑 سجّلت أول رقم قياسي لك في غرفة الوالدة! 🔥';
    }
    if (myIdx === 0) {
      const diff = Math.max(0, effectiveMyScore - sorted[1].score);
      return diff > 0
        ? `👑 كفو! أنت المركز #١ متصدر العائلة بفارق ${diff.toLocaleString('en-US')} نقطة!`
        : '👑 كفو! أنت المركز #١ متصدر العائلة!';
    }
    const above = sorted[myIdx - 1];
    const gap = Math.max(1, above.score - effectiveMyScore);
    return `🏅 ترتيبك الآن: المركز #${myIdx + 1} — باقي ${gap.toLocaleString('en-US')} نقطة وتعدّي ${above.name}! 🔥`;
  }

  function finishGameOver() {
    gameState = 'gameover';
    cancelAnimationFrame(rafId);

    const finalScore = Math.floor(score);
    lastFinalScore = finalScore;
    const prevBest = getMyCloudBest();
    const isNewBest = finalScore > prevBest;
    const rank = getRankForScore(finalScore);
    const heroLabel = selectedHero === 'joud' ? 'جود 🩷' : 'عبدالرحمن 🔵';

    if (finalScore > 0 && window.DarAPI && DarAPI.saveGameScore) {
      DarAPI.saveGameScore(GAME_KEY, finalScore, `${heroLabel} • ${rank.label}`).then(() => {
        if (window.DarViews && DarViews.Games && DarViews.Games.refreshVisiblePodium) {
          DarViews.Games.refreshVisiblePodium();
        }
      }).catch(() => {});
    }

    const hud = document.getElementById('brHudLayer');
    const goOv = document.getElementById('brGameOverOverlay');
    if (hud) hud.style.display = 'none';
    const goImg = document.getElementById('brGoHeroImg');
    if (goImg) goImg.src = assetUrl(selectedHero === 'joud' ? 'portrait_joud' : 'portrait_abdulrahman');
    const goBadge = document.getElementById('brGoBadge');
    if (goBadge) goBadge.textContent = isNewBest ? '🏆 رقم قياسي جديد مسجّل بدار سَرَّة!' : '💫 أوووبس! انتهت الجولة';
    const goHead = document.getElementById('brGoHeadline');
    if (goHead) goHead.textContent = selectedHero === 'joud'
      ? (isNewBest ? 'خرافية يا جود! 🩷👑' : 'بطلة يا جود! 🩷')
      : (isNewBest ? 'خرافي يا عبدالرحمن! 🔵👑' : 'بطل يا عبدالرحمن! 🔵');
    const goRank = document.getElementById('brGoRankBanner');
    if (goRank) goRank.textContent = `لقبك في الجولة: ${rank.label}`;
    const goGap = document.getElementById('brGoRankGap');
    if (goGap) goGap.textContent = buildRankGapText(finalScore);
    const goSc = document.getElementById('brGoScore');
    if (goSc) goSc.textContent = finalScore.toLocaleString('en-US');
    const goBest = document.getElementById('brGoBest');
    if (goBest) goBest.textContent = Math.max(prevBest, finalScore).toLocaleString('en-US');
    const goLoot = document.getElementById('brGoLoot');
    if (goLoot) goLoot.textContent = `👶${pacifiers} 🍼${bottles} 🧷${diapers}`;
    if (goOv) goOv.classList.remove('hidden');
  }

  function shareWhatsApp() {
    const heroTxt = selectedHero === 'joud' ? 'جود 🩷' : 'عبدالرحمن 🔵';
    const rank = getRankForScore(lastFinalScore);
    const url = (window.DAR_CONFIG && window.DAR_CONFIG.APP_URL) || 'https://eng-bsm.github.io/dar-sarrah/';
    const text =
      `👶🍼 مغامرات عبدالرحمن و جود — دار سَرَّة\n` +
      `سجّلت ${lastFinalScore.toLocaleString('en-US')} نقطة مع ${heroTxt}!\n` +
      `اللقب: ${rank.label}\n` +
      `غنائم الجولة: 👶${pacifiers} 🍼${bottles} 🧷${diapers}\n\n` +
      `من يقدر يتجاوز رقمي في مجلس الوالدة؟ 🔥👇\n` +
      url;
    window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
  }

  function updateHUD() {
    const s = Math.floor(score);
    const scEl = document.getElementById('brHudScore');
    if (scEl) scEl.textContent = s.toLocaleString('en-US');
    const cbEl = document.getElementById('brHudCombo');
    if (cbEl) {
      cbEl.textContent = multiplier >= 4 ? '🔥 x4' : `x${multiplier}`;
      cbEl.classList.toggle('fever', multiplier >= 4);
    }
    const pEl = document.getElementById('brHudPacifiers');
    if (pEl) pEl.textContent = pacifiers;
    const bEl = document.getElementById('brHudBottles');
    if (bEl) bEl.textContent = bottles;
    const dEl = document.getElementById('brHudDiapers');
    if (dEl) dEl.textContent = diapers;

    const rank = getRankForScore(s);
    const rIdx = RANKS.indexOf(rank);
    if (rIdx > currentRankIdx) {
      currentRankIdx = rIdx;
      showBanner(`🎖️ ترقية لقب: ${rank.label}!`, 1850);
      setTvMessage(`ترقية! ${rank.label}`, 2.8);
      exciteDoorCheerer(2.0);
      SFX.mission();
    }
    const rkEl = document.getElementById('brHudRank');
    if (rkEl) rkEl.textContent = rank.label;

    const nextMs = milestones.find(m => !m.passed);
    const pill = document.getElementById('brHudMilestone');
    if (pill) {
      if (nextMs) {
        const rem = Math.max(0, nextMs.score - s);
        pill.textContent = `${nextMs.icon} باقي ${rem} وتعدّي ${nextMs.name}`;
      } else {
        pill.textContent = '👑 متصدر دار سَرَّة!';
      }
    }

    const sPill = document.getElementById('brShieldPill');
    if (sPill) sPill.classList.toggle('show', hasShield);

    const mWrap = document.getElementById('brMagnetBarWrap');
    const mFill = document.getElementById('brMagnetFill');
    if (mWrap && mFill) {
      if (magnetTimer > 0) {
        mWrap.classList.add('show');
        mFill.style.width = `${Math.min(100, (magnetTimer / 5.5) * 100)}%`;
      } else {
        mWrap.classList.remove('show');
      }
    }
  }

  // ================= SIMULATION =================
  function update(dt) {
    if (screenShake > 0) screenShake = Math.max(0, screenShake - dt * 36);
    if (cheerExciteTimer > 0) cheerExciteTimer = Math.max(0, cheerExciteTimer - dt);
    if (invulnTimer > 0) invulnTimer = Math.max(0, invulnTimer - dt);

    for (let i = cheerHearts.length - 1; i >= 0; i--) {
      const h = cheerHearts[i];
      h.x += h.vx * dt; h.y += h.vy * dt; h.life -= dt;
      if (h.life <= 0) cheerHearts.splice(i, 1);
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 400 * dt; pt.life -= dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }
    for (let i = floatTexts.length - 1; i >= 0; i--) {
      const ft = floatTexts[i];
      ft.y -= 74 * dt; ft.life -= dt;
      if (ft.life <= 0) floatTexts.splice(i, 1);
    }

    if (gameState === 'countdown') {
      countdownTimer -= dt;
      const step = Math.ceil(countdownTimer / 0.52);
      if (step !== lastCountdownStep && step >= 1 && step <= 3) {
        lastCountdownStep = step;
        SFX.tick(false);
        haptic(8);
      }
      if (countdownTimer <= 0) {
        gameState = 'playing';
        SFX.tick(true);
        haptic(15);
        const startMsg = selectedHero === 'joud'
          ? '🩷 انطلقي يا جود! عبدالرحمن يشجّعك عند الباب! 🍼'
          : '🔵 انطلق يا عبدالرحمن! جود تشجّعك عند الباب! 🍼';
        showBanner(startMsg, 1750);
        setTvMessage(selectedHero === 'joud' ? 'انطلقي يا جود! 🩷🔥' : 'انطلق يا عبدالرحمن! 🔵🔥', 2.8);
      }
      return;
    }

    if (gameState === 'crashing') {
      crashTimer -= dt;
      if (crashTimer <= 0) finishGameOver();
      return;
    }

    timeElapsed += dt;

    if (tvMsgTimer > 0) tvMsgTimer -= dt;
    else {
      const pool = IDLE_TV_SLOGANS[selectedHero] || IDLE_TV_SLOGANS.abdulrahman;
      tvRotateIdx = (tvRotateIdx + 1) % pool.length;
      tvMessage = pool[tvRotateIdx];
      tvMsgTimer = 4.2;
    }

    const targetSpeed = Math.min(1.52, 0.64 + timeElapsed * 0.0135);
    speed += (targetSpeed - speed) * Math.min(1, dt * 2.8);
    worldDist += speed * dt * 2.05;
    distancePts += speed * dt * 36 * multiplier;
    score = distancePts + bonusPts;

    if (magnetTimer > 0) magnetTimer = Math.max(0, magnetTimer - dt);

    const laneDiff = player.lane - player.laneX;
    player.laneX += laneDiff * Math.min(1, dt * 30);
    if (Math.abs(laneDiff) < 0.01) player.laneX = player.lane;

    camX += ((player.laneX - 1) * 34 - camX) * Math.min(1, dt * 12);
    const targetCamY = player.isJumping ? 20 * player.jumpH : (player.slideTimer > 0 ? -8 : 0);
    camY += (targetCamY - camY) * Math.min(1, dt * 12);

    player.animPhase += dt * (4.3 + speed * 2.1);

    const tgtSX = player.slideTimer > 0 ? 1.04 : 1.0;
    const tgtSY = player.slideTimer > 0 ? 0.90 : 1.0;
    player.squashX += (tgtSX - player.squashX) * Math.min(1, dt * 14);
    player.squashY += (tgtSY - player.squashY) * Math.min(1, dt * 14);
    player.tilt *= Math.max(0, 1 - dt * 13);

    if (player.isJumping) {
      player.jumpH += player.jumpVel * dt;
      player.jumpVel -= 13.8 * dt;
      if (player.jumpH <= 0) {
        player.jumpH = 0; player.jumpVel = 0; player.isJumping = false;
        player.squashX = 1.12; player.squashY = 0.88;
        const pPos = project(player.laneX, PLAYER_Z);
        spawnParticles(pPos.x, pPos.y + 4, '#FDE68A', 5);
        if (player.queuedAction && player.queueTimer > 0) {
          const act = player.queuedAction; player.queuedAction = '';
          performAction(act);
        }
      }
    }
    if (player.queueTimer > 0) player.queueTimer -= dt;

    if (player.slideTimer > 0) {
      player.slideTimer = Math.max(0, player.slideTimer - dt);
      if (Math.random() < dt * 16) {
        const pPos = project(player.laneX, PLAYER_Z);
        particles.push({
          x: pPos.x + (Math.random() - 0.5) * 36, y: pPos.y + 2,
          vx: (Math.random() - 0.5) * 28, vy: -12 - Math.random() * 20,
          size: 3 + Math.random() * 2.5, color: '#FEF3C7', life: 0.22, maxLife: 0.22
        });
      }
    } else if (player.slideGrace > 0) {
      player.slideGrace = Math.max(0, player.slideGrace - dt);
    }

    milestones.forEach(m => {
      if (!m.spawned && score >= Math.max(10, m.score - 55)) {
        m.spawned = true;
        activeGates.push({ ms: m, z: 0.99 });
      }
    });
    for (let i = activeGates.length - 1; i >= 0; i--) {
      const g = activeGates[i];
      g.z -= speed * dt * 0.62;
      if (!g.ms.passed && g.z <= PLAYER_Z) {
        g.ms.passed = true;
        passedMilestones++;
        bonusPts += 50;
        SFX.milestone();
        haptic([15, 25, 15]);
        exciteDoorCheerer(2.4);
        showBanner(`${g.ms.icon} تجاوزت ${g.ms.name} (${g.ms.score})! +50`, 2100);
        setTvMessage(`تجاوزت ${g.ms.name}! 👑🔥`, 3.0);
        const pPos = project(player.laneX, PLAYER_Z);
        spawnParticles(pPos.x, pPos.y - 60, '#FDE047', 24);
      }
      if (g.z < -0.14) activeGates.splice(i, 1);
    }

    spawnCooldown -= dt;
    if (spawnCooldown <= 0) spawnWave();

    for (let i = obstacles.length - 1; i >= 0; i--) {
      const o = obstacles[i];
      o.z -= speed * o.speedMult * dt * 0.62;
      if (o.type === 'ball') o.rot += dt * 11;

      if (invulnTimer <= 0 && Math.abs(o.z - PLAYER_Z) < 0.043 && Math.abs(o.lane - player.laneX) < 0.34) {
        let dodged = false;
        if ((o.type === 'pillows' || o.type === 'ball' || o.type === 'crate') && player.jumpH > 0.16) dodged = true;
        if (o.type === 'table' && (player.slideTimer > 0 || player.slideGrace > 0) && !player.isJumping) dodged = true;
        if (!dodged) {
          if (hasShield) {
            smashWithShield(i);
            continue;
          }
          beginFunnyCrash();
          return;
        }
      }

      if (!o.passed && o.z < PLAYER_Z - 0.045) {
        o.passed = true;
        if (Math.abs(o.lane - player.laneX) < 0.55) {
          if (o.type === 'table' && (player.slideTimer > 0 || player.slideGrace > 0)) {
            advanceMission('slide', 1);
            setTvMessage('زحف احترافي! 🔥⬇️', 2.0);
          }
          if ((o.type === 'pillows' || o.type === 'crate' || o.type === 'ball') && player.jumpH > 0.12) {
            advanceMission('jump', 1);
          }
        }
      }
      if (o.z < -0.16) obstacles.splice(i, 1);
    }

    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      it.z -= speed * dt * 0.62;

      if (!it.collected && magnetTimer > 0 && it.z < 0.65 && it.z > PLAYER_Z - 0.06) {
        it.lane += (player.laneX - it.lane) * Math.min(1, dt * 15);
        it.z += (PLAYER_Z - it.z) * Math.min(1, dt * 8);
      }

      if (!it.collected && Math.abs(it.z - PLAYER_Z) < 0.075 && Math.abs(it.lane - player.laneX) < 0.48) {
        const needJump = it.elev > 50 && magnetTimer <= 0;
        if (!needJump || player.jumpH > 0.12) {
          it.collected = true;
          const pPos = project(it.lane, Math.max(0.05, it.z));
          if (it.kind === 'pacifier') {
            pacifiers++; streak++;
            const nextMult = Math.min(4, 1 + Math.floor(streak / 5));
            if (nextMult > multiplier) {
              multiplier = nextMult;
              if (multiplier === 4) {
                showBanner('🔥 وضع الحماس x4! النقاط مضاعفة ٤ مرات!', 1750);
                setTvMessage('وضع الحماس x4! 🔥🚀', 3.0);
                exciteDoorCheerer(2.5);
              } else {
                setTvMessage(`ولّعت الصالة! 🔥 x${multiplier}`, 2.4);
              }
            }
            const pts = 15 * multiplier; bonusPts += pts;
            SFX.pacifier(pacifierNoteIdx++);
            spawnParticles(pPos.x, pPos.y - 36, '#38BDF8', 8);
            addFloatText(pPos.x, pPos.y - 58, `+${pts}`, '#7DD3FC');
            advanceMission('pacifier', 1);
          } else if (it.kind === 'bottle') {
            bottles++; streak += 2;
            multiplier = Math.min(4, 1 + Math.floor(streak / 5));
            const pts = 35 * multiplier; bonusPts += pts;
            SFX.bottle();
            haptic(10);
            exciteDoorCheerer(1.4);
            spawnParticles(pPos.x, pPos.y - 40, '#FFFFFF', 12);
            addFloatText(pPos.x, pPos.y - 62, `🍼 +${pts}`, '#FEF08A');
            advanceMission('bottle', 1);
          } else if (it.kind === 'diaper') {
            diapers++; streak += 2;
            multiplier = Math.min(4, 1 + Math.floor(streak / 5));
            const pts = 60 * multiplier; bonusPts += pts;
            SFX.diaper();
            haptic(12);
            exciteDoorCheerer(1.5);
            spawnParticles(pPos.x, pPos.y - 42, '#FDE68A', 14);
            addFloatText(pPos.x, pPos.y - 66, `🧷 +${pts}!`, '#FDE047');
            setTvMessage('حفاظة دبل! 😂🧷', 2.3);
            advanceMission('diaper', 1);
          } else if (it.kind === 'shield') {
            hasShield = true;
            bonusPts += 40;
            SFX.shield();
            haptic([12, 20, 12]);
            exciteDoorCheerer(2.0);
            spawnParticles(pPos.x, pPos.y - 44, '#38BDF8', 22);
            showBanner('🛡️ حصلت على درع الحماية! يحميك من صدمة!', 1700);
            setTvMessage('درع الحماية مفعّل! 🛡️✨', 2.8);
          } else if (it.kind === 'magnet') {
            magnetTimer = 5.5;
            bonusPts += 40;
            SFX.magnet();
            haptic(15);
            exciteDoorCheerer(1.8);
            spawnParticles(pPos.x, pPos.y - 44, '#FACC15', 20);
            showBanner('🧲 الخشخاشة السحرية! تسحب كل شي!', 1600);
            setTvMessage('المغناطيس شغّال! 🧲✨', 3.0);
          }
        }
      }
      if (it.z < -0.14 || it.collected) items.splice(i, 1);
    }

    updateHUD();
  }

  function roundRect(c, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
  }

  function drawShadow(x, y, rx, ry, alpha = 0.34) {
    if (rx <= 0 || ry <= 0) return;
    ctx.save();
    ctx.fillStyle = `rgba(24, 14, 5, ${alpha})`;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ================= DOORWAY CHEERER (JOUD / ABDULRAHMAN CHEERING BY THE DOOR) =================
  function drawDoorwayCheerer(bgShiftX) {
    const cheerKey = selectedHero === 'joud' ? 'cheer_abd' : 'cheer_joud';
    const im = IMG[cheerKey];
    if (!im || !im.naturalWidth) return;

    const excited = cheerExciteTimer > 0 || multiplier >= 4;
    const bounceSpeed = excited ? 14 : 6.2;
    const bounceAmp = excited ? 7.5 : 3.2;
    const bob = Math.abs(Math.sin(timeElapsed * bounceSpeed)) * bounceAmp;
    const tilt = Math.sin(timeElapsed * bounceSpeed * 0.5) * (excited ? 0.10 : 0.045);

    const cx = 407 + bgShiftX;
    const cy = 452 + camY * 0.35;
    const drawH = 74;
    const drawW = drawH * (im.naturalWidth / im.naturalHeight);

    drawShadow(cx, cy + 2, drawW * 0.34, 6.5, 0.32);

    ctx.save();
    ctx.translate(cx, cy - bob);
    ctx.rotate(tilt);
    ctx.drawImage(im, -drawW / 2, -drawH, drawW, drawH);

    if (excited) {
      const bubbleY = -drawH - 12;
      const msg = selectedHero === 'joud' ? 'كفو يا جود! 🍼' : 'كفو يا بطل! 🍼';
      ctx.font = `900 10px ${FONT_AR}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tw = ctx.measureText(msg).width + 12;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.strokeStyle = selectedHero === 'joud' ? '#38BDF8' : '#F472B6';
      ctx.lineWidth = 1.6;
      roundRect(ctx, -tw / 2, bubbleY - 10, tw, 19, 999);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#001F5E';
      ctx.fillText(msg, 0, bubbleY - 0.5);
    }
    ctx.restore();

    cheerHearts.forEach(h => {
      const a = Math.max(0, h.life / h.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = `700 ${Math.round(h.size)}px ${FONT_AR}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(h.emoji, h.x + bgShiftX, h.y + camY * 0.35);
      ctx.restore();
    });
  }

  // ================= AUTHENTIC PIXAR LIVING ROOM + 3D CALM CARPET + LIVE TV BROADCAST =================
  function drawRoomAndCarpet() {
    const hy = HORIZON_Y + camY * 0.35;
    const by = BOTTOM_Y + camY * 0.70;
    const bgShiftX = -camX * 0.20;

    // 1) Authentic, realistic Mom's Pixar 3D living room (ZERO pasted flat walls, plush sofas 100% preserved!)
    const bg = IMG.room_bg;
    if (bg && bg.naturalWidth) {
      ctx.drawImage(bg, bgShiftX - 18, -ROOM_SHIFT_Y + camY * 0.35, W + 36, H);
      ctx.fillStyle = '#D5BC94';
      ctx.fillRect(0, H - ROOM_SHIFT_Y + camY * 0.35, W, 90);
    } else {
      ctx.fillStyle = '#2A221A';
      ctx.fillRect(0, 0, W, H);
    }

    // 2) LIVE DYNAMIC TV SCREEN (Hero circular portrait + motivational phrases inside Mom's starry TV!)
    const tvX = 198 + bgShiftX;
    const tvY = 408 - ROOM_SHIFT_Y + camY * 0.35;
    const tvW = 146, tvH = 84;
    ctx.save();
    roundRect(ctx, tvX, tvY, tvW, tvH, 6);
    ctx.clip();

    const tvGlow = ctx.createLinearGradient(tvX, tvY, tvX, tvY + tvH);
    tvGlow.addColorStop(0, 'rgba(0, 26, 74, 0.36)');
    tvGlow.addColorStop(1, 'rgba(0, 15, 46, 0.68)');
    ctx.fillStyle = tvGlow;
    ctx.fillRect(tvX, tvY, tvW, tvH);

    const portKey = selectedHero === 'joud' ? 'portrait_joud' : 'portrait_abdulrahman';
    const portIm = IMG[portKey];
    const pr = 19;
    const px = tvX + tvW - 24;
    const py = tvY + tvH * 0.50;
    if (portIm && portIm.naturalWidth) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(portIm, px - pr, py - pr, pr * 2, pr * 2);
      ctx.restore();
      ctx.strokeStyle = selectedHero === 'joud' ? '#F472B6' : '#38BDF8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.font = `800 9.5px ${FONT_AR}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FDE68A';
    ctx.fillText('👑 دار سَرَّة', tvX + 51, tvY + 18);

    ctx.font = `900 12.5px ${FONT_AR}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.shadowColor = 'rgba(245, 158, 11, 0.85)';
    ctx.shadowBlur = 8;
    const words = String(tvMessage || '').split(' ');
    let line1 = '', line2 = '';
    for (const w of words) {
      if ((line1 + ' ' + w).trim().length <= 12) line1 = (line1 + ' ' + w).trim();
      else line2 = (line2 + ' ' + w).trim();
    }
    if (line2) {
      ctx.fillText(line1, tvX + 52, tvY + 42);
      ctx.fillText(line2, tvX + 52, tvY + 61);
    } else {
      ctx.fillText(line1, tvX + 52, tvY + 50);
    }
    ctx.restore();

    // 2.5) Enthusiastic Doorway Cheerer (Joud / Abdulrahman holding baby bottle & pacifier!)
    drawDoorwayCheerer(bgShiftX);

    // 3) TRUE 3D SCROLLING CALM ARABIC CARPET tucked cleanly along the EXACT real sofa edges!
    const carp = IMG.carpet_calm;
    const topCx = W / 2 + bgShiftX;
    const botCx = W / 2 - camX * 1.00;
    const topL = topCx - CARPET_TOP_HALF_W;
    const topR = topCx + CARPET_TOP_HALF_W;
    const botL = botCx - CARPET_BOT_HALF_W;
    const botR = botCx + CARPET_BOT_HALF_W;

    if (carp && carp.naturalWidth) {
      const texW = carp.naturalWidth;
      const texH = carp.naturalHeight;
      const SLICES = 96;
      const floorH = by - hy;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(topL, hy);
      ctx.lineTo(topR, hy);
      ctx.lineTo(botR, by);
      ctx.lineTo(botL, by);
      ctx.closePath();
      ctx.clip();

      for (let i = 0; i < SLICES; i++) {
        const t0 = i / SLICES;
        const t1 = (i + 1) / SLICES;
        const y0 = hy + floorH * t0;
        const y1 = hy + floorH * t1;
        const sliceH = Math.ceil(y1 - y0) + 1;

        const halfW = CARPET_TOP_HALF_W + (CARPET_BOT_HALF_W - CARPET_TOP_HALF_W) * t0;
        const cx = W / 2 - camX * (0.20 + 0.80 * t0);

        const depthZ = 1.68 / (t0 + 0.17);
        const vNorm = ((depthZ - worldDist) % 1 + 1) % 1;
        const srcY = Math.floor(vNorm * (texH - 2));

        ctx.drawImage(carp, 2, srcY, texW - 4, 2, cx - halfW - 2, y0, (halfW + 2) * 2, sliceH);
      }

      const hGrad = ctx.createLinearGradient(0, hy, 0, hy + 72);
      hGrad.addColorStop(0, 'rgba(46, 30, 14, 0.45)');
      hGrad.addColorStop(0.5, 'rgba(46, 30, 14, 0.12)');
      hGrad.addColorStop(1, 'rgba(46, 30, 14, 0)');
      ctx.fillStyle = hGrad;
      ctx.fillRect(0, hy, W, 72);

      ctx.strokeStyle = 'rgba(46, 28, 12, 0.34)';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(topL, hy); ctx.lineTo(botL, by);
      ctx.moveTo(topR, hy); ctx.lineTo(botR, by);
      ctx.stroke();

      const activeLane = Math.round(player.laneX);
      const lTopA = project(activeLane - 0.5, 0.99);
      const lTopB = project(activeLane + 0.5, 0.99);
      const lBotA = project(activeLane - 0.5, 0.0);
      const lBotB = project(activeLane + 0.5, 0.0);
      const laneGrad = ctx.createLinearGradient(0, hy, 0, by);
      const laneRGB = selectedHero === 'joud' ? '244, 114, 182' : '56, 189, 248';
      laneGrad.addColorStop(0, `rgba(${laneRGB}, 0)`);
      laneGrad.addColorStop(0.65, `rgba(${laneRGB}, 0.09)`);
      laneGrad.addColorStop(1, `rgba(${laneRGB}, 0.18)`);
      ctx.fillStyle = laneGrad;
      ctx.beginPath();
      ctx.moveTo(lTopA.x, lTopA.y); ctx.lineTo(lTopB.x, lTopB.y);
      ctx.lineTo(lBotB.x, lBotB.y); ctx.lineTo(lBotA.x, lBotA.y);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    // 4) Glowing Family Milestone Banners on the carpet
    activeGates.forEach(g => {
      if (g.z < -0.04 || g.z > 0.98) return;
      const rp = project(1, g.z);
      const barH = Math.max(6, 18 * rp.scale);
      ctx.save();
      const grad = ctx.createLinearGradient(rp.centerX - rp.halfW * 0.85, rp.y, rp.centerX + rp.halfW * 0.85, rp.y);
      grad.addColorStop(0, 'rgba(245, 158, 11, 0.16)');
      grad.addColorStop(0.5, 'rgba(253, 224, 71, 0.95)');
      grad.addColorStop(1, 'rgba(245, 158, 11, 0.16)');
      ctx.fillStyle = grad;
      ctx.fillRect(rp.centerX - rp.halfW * 0.85, rp.y - barH / 2, rp.halfW * 1.7, barH);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rp.centerX - rp.halfW * 0.85, rp.y);
      ctx.lineTo(rp.centerX + rp.halfW * 0.85, rp.y);
      ctx.stroke();

      if (rp.scale > 0.34) {
        ctx.font = `900 ${Math.round(13.5 * rp.scale)}px ${FONT_AR}`;
        const lbl = `${g.ms.icon} ${g.ms.name}: ${g.ms.score}`;
        const tw = ctx.measureText(lbl).width + 20, th = 26 * rp.scale;
        ctx.fillStyle = 'rgba(0, 17, 46, 0.92)';
        ctx.strokeStyle = '#FDE68A';
        ctx.lineWidth = 2;
        roundRect(ctx, rp.centerX - tw / 2, rp.y - th - 9, tw, th, 999);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#FDE68A';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(lbl, rp.centerX, rp.y - th / 2 - 9);
      }
      ctx.restore();
    });
  }

  function drawObstacle(o) {
    if (o.z > 0.99 || o.z < -0.12) return;
    const p = project(o.lane, o.z);
    const spKey = o.type === 'table' ? 'obs_table' : (o.type === 'pillows' ? 'obs_pillows' : (o.type === 'ball' ? 'obs_ball' : 'obs_crate'));
    const im = IMG[spKey];
    if (!im || !im.naturalWidth) return;

    const baseSize = o.type === 'table' ? 186 : (o.type === 'ball' ? 106 : 144);
    const drawW = baseSize * p.scale;
    const drawH = drawW * (im.naturalHeight / im.naturalWidth);
    const fadeAlpha = o.z > 0.86 ? Math.max(0, (0.99 - o.z) / 0.13) : 1;

    drawShadow(p.x, p.y + 4 * p.scale, drawW * 0.44, Math.max(5, 13 * p.scale), 0.38 * fadeAlpha);

    ctx.save();
    ctx.globalAlpha = fadeAlpha;
    if (o.type === 'ball') {
      ctx.translate(p.x, p.y - drawH * 0.48);
      ctx.rotate(o.rot);
      ctx.drawImage(im, -drawW / 2, -drawH / 2, drawW, drawH);
    } else {
      ctx.drawImage(im, p.x - drawW / 2, p.y - drawH + 8 * p.scale, drawW, drawH);
    }
    ctx.restore();

    if (o.showHint && o.z > 0.24 && o.z < 0.72 && (o.type === 'table' || o.type === 'pillows' || o.type === 'crate')) {
      ctx.save();
      const hintY = p.y - drawH - 8 * p.scale;
      const lbl = o.type === 'table' ? '⬇️ ازحف تحتها' : '⬆️ اقفز فوقها';
      ctx.font = `800 ${Math.max(10, Math.round(12 * p.scale))}px ${FONT_AR}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = o.type === 'table' ? 'rgba(14, 165, 233, 0.95)' : 'rgba(245, 158, 11, 0.96)';
      const tw = ctx.measureText(lbl).width + 14, th = 22 * p.scale;
      roundRect(ctx, p.x - tw / 2, hintY - th / 2, tw, th, 999);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.textBaseline = 'middle';
      ctx.fillText(lbl, p.x, hintY);
      ctx.restore();
    }
  }

  function drawItem(it) {
    if (it.collected || it.z > 0.99 || it.z < -0.10) return;
    const p = project(it.lane, it.z);
    const spKey = it.kind === 'pacifier' ? 'item_pacifier'
      : (it.kind === 'bottle' ? 'item_bottle'
      : (it.kind === 'diaper' ? 'item_diaper'
      : (it.kind === 'shield' ? 'item_shield' : 'item_magnet')));
    const im = IMG[spKey];
    if (!im || !im.naturalWidth) return;

    const fadeAlpha = it.z > 0.86 ? Math.max(0, (0.99 - it.z) / 0.13) : 1;
    const bob = Math.sin(timeElapsed * 6.5 + it.bobOffset) * 7 * p.scale;
    const elev = (it.elev || 18) * p.scale;
    const baseW = it.kind === 'shield' ? 86 : (it.kind === 'magnet' ? 84 : (it.kind === 'diaper' ? 76 : (it.kind === 'bottle' ? 74 : 66)));
    const drawW = baseW * p.scale;
    const drawH = drawW * (im.naturalHeight / im.naturalWidth);
    const cy = p.y - elev - drawH / 2 + bob;

    drawShadow(p.x, p.y, drawW * 0.34, Math.max(4, 8 * p.scale), (it.elev > 40 ? 0.16 : 0.30) * fadeAlpha);

    ctx.save();
    ctx.globalAlpha = fadeAlpha;
    const auraR = Math.max(4, drawW * 0.72);
    if (Number.isFinite(p.x) && Number.isFinite(cy) && Number.isFinite(auraR)) {
      const auraGrad = ctx.createRadialGradient(p.x, cy, 2, p.x, cy, auraR);
      const auraCol = it.kind === 'shield' ? 'rgba(56, 189, 248, 0.88)'
        : (it.kind === 'magnet' ? 'rgba(250, 204, 21, 0.75)'
        : (it.kind === 'diaper' ? 'rgba(255, 255, 255, 0.72)'
        : (it.kind === 'bottle' ? 'rgba(254, 240, 138, 0.65)' : 'rgba(56, 189, 248, 0.56)')));
      auraGrad.addColorStop(0, auraCol);
      auraGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(p.x, cy, auraR, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.drawImage(im, p.x - drawW / 2, p.y - elev - drawH + bob, drawW, drawH);
    ctx.restore();
  }

  function drawPlayer() {
    const p = project(player.laneX, PLAYER_Z);
    const prefix = selectedHero === 'joud' ? 'joud' : 'abd';
    let poseKey = `${prefix}_crawl1`, yLift = player.jumpH * 155, scaleMod = 1.0;

    if (gameState === 'crashing') {
      poseKey = `${prefix}_slide`;
      scaleMod = 0.96;
    } else if (player.isJumping) {
      poseKey = `${prefix}_jump`;
      scaleMod = 1.05;
    } else if (player.slideTimer > 0) {
      poseKey = `${prefix}_slide`;
      scaleMod = 0.96;
    } else {
      poseKey = (Math.floor(player.animPhase) % 2 === 0) ? `${prefix}_crawl1` : `${prefix}_crawl2`;
    }

    const im = IMG[poseKey];
    if (!im || !im.naturalWidth) return;

    const drawW = 104 * p.scale * scaleMod;
    const drawH = drawW * (im.naturalHeight / im.naturalWidth);
    const shScale = Math.max(0.42, 1 - player.jumpH * 0.56);
    drawShadow(p.x, p.y + 6, drawW * 0.44 * shScale * player.squashX, 12 * shScale, 0.42 * shScale);

    const crawlBob = (gameState === 'playing' && !player.isJumping && player.slideTimer <= 0)
      ? Math.abs(Math.sin(player.animPhase * Math.PI * 0.5)) * 4.8 : 0;
    const crawlWiggle = (gameState === 'playing' && !player.isJumping && player.slideTimer <= 0)
      ? Math.sin(player.animPhase * Math.PI * 0.5) * 0.04 : 0;
    const slideDrop = player.slideTimer > 0 ? 5 : 0;

    ctx.save();
    if (invulnTimer > 0 && Math.floor(invulnTimer * 18) % 2 === 0) {
      ctx.globalAlpha = 0.55;
    }
    ctx.translate(p.x, p.y - yLift - crawlBob + 9 + slideDrop);
    ctx.rotate(player.tilt + crawlWiggle);
    ctx.scale(player.squashX, player.squashY);

    if (player.slideTimer > 0 && gameState === 'playing') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      for (let s = -1; s <= 1; s += 2) {
        const sx = s * (drawW * 0.46);
        ctx.beginPath();
        ctx.moveTo(sx, -drawH * 0.58);
        ctx.lineTo(sx + s * 8, -drawH * 0.22);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (magnetTimer > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
      ctx.lineWidth = 3.5;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.ellipse(0, -drawH * 0.45, drawW * 0.65, drawH * 0.56, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (multiplier >= 4 && gameState === 'playing') {
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.90)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, -3, drawW * 0.52, 14, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (multiplier >= 3 && gameState === 'playing') {
      ctx.strokeStyle = selectedHero === 'joud' ? 'rgba(244, 114, 182, 0.82)' : 'rgba(56, 189, 248, 0.82)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(0, -3, drawW * 0.48, 13, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.drawImage(im, -drawW / 2, -drawH, drawW, drawH);

    if (hasShield) {
      ctx.save();
      const pulse = 1 + Math.sin(timeElapsed * 8) * 0.04;
      const rX = drawW * 0.62 * pulse;
      const rY = drawH * 0.62 * pulse;
      const shGrad = ctx.createRadialGradient(0, -drawH * 0.48, rX * 0.25, 0, -drawH * 0.48, rX);
      shGrad.addColorStop(0, 'rgba(56, 189, 248, 0.06)');
      shGrad.addColorStop(0.75, 'rgba(56, 189, 248, 0.24)');
      shGrad.addColorStop(1, 'rgba(253, 224, 71, 0.68)');
      ctx.fillStyle = shGrad;
      ctx.beginPath();
      ctx.ellipse(0, -drawH * 0.48, rX, rY, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.92)';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.restore();
    }

    if (gameState === 'crashing') {
      const starY = -drawH - 12;
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.78)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, starY, 38, 11, 0, 0, Math.PI * 2);
      ctx.stroke();
      for (let k = 0; k < 3; k++) {
        const ang = timeElapsed * 11 + k * ((Math.PI * 2) / 3);
        const sx = Math.cos(ang) * 38;
        const sy = starY + Math.sin(ang) * 11;
        ctx.font = `20px ${FONT_AR}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('⭐', sx, sy);
      }
    }
    ctx.restore();
  }

  function drawCountdownOverlay() {
    if (gameState !== 'countdown') return;
    const step = Math.max(1, Math.min(3, Math.ceil(countdownTimer / 0.52)));
    const frac = (countdownTimer % 0.52) / 0.52;
    const popScale = 0.85 + Math.sin(frac * Math.PI) * 0.32;
    ctx.save();
    ctx.fillStyle = 'rgba(0, 17, 46, 0.34)';
    ctx.fillRect(0, 0, W, H);
    ctx.translate(W / 2, H * 0.48);
    ctx.scale(popScale, popScale);
    ctx.beginPath();
    ctx.arc(0, 0, 68, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 24, 68, 0.90)';
    ctx.fill();
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = '#FDE047';
    ctx.stroke();
    ctx.font = `900 68px ${FONT_AR}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFFFF';
    ctx.shadowColor = 'rgba(245, 158, 11, 0.85)';
    ctx.shadowBlur = 16;
    ctx.fillText(String(step), 0, 3);
    ctx.restore();
  }

  function renderFrame() {
    if (!ctx) return;
    ctx.save();
    if (screenShake > 0) ctx.translate((Math.random() - 0.5) * screenShake, (Math.random() - 0.5) * screenShake);

    drawRoomAndCarpet();

    const drawList = [];
    obstacles.forEach(o => {
      let sortZ = o.z;
      if (o.type === 'table' && (player.slideTimer > 0 || player.slideGrace > 0) && Math.abs(o.lane - player.laneX) < 0.65 && Math.abs(o.z - PLAYER_Z) < 0.14) {
        sortZ = PLAYER_Z - 0.05;
      }
      drawList.push({ z: sortZ, kind: 'obs', ref: o });
    });
    items.forEach(it => drawList.push({ z: it.z, kind: 'item', ref: it }));
    drawList.push({ z: PLAYER_Z, kind: 'player' });
    drawList.sort((a, b) => b.z - a.z);

    drawList.forEach(entry => {
      if (entry.kind === 'obs') drawObstacle(entry.ref);
      else if (entry.kind === 'item') drawItem(entry.ref);
      else drawPlayer();
    });

    if (multiplier >= 4 && gameState === 'playing') {
      ctx.save();
      const edgeL = ctx.createLinearGradient(0, 0, 44, 0);
      edgeL.addColorStop(0, 'rgba(249, 115, 22, 0.28)');
      edgeL.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = edgeL;
      ctx.fillRect(0, 0, 44, H);

      const edgeR = ctx.createLinearGradient(W, 0, W - 44, 0);
      edgeR.addColorStop(0, 'rgba(249, 115, 22, 0.28)');
      edgeR.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = edgeR;
      ctx.fillRect(W - 44, 0, 44, H);

      ctx.strokeStyle = 'rgba(253, 230, 138, 0.34)';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 6; i++) {
        const sx = (i % 2 === 0 ? 16 + i * 12 : W - 16 - i * 12);
        const sy = ((timeElapsed * 1040 + i * 170) % H);
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy + 64); ctx.stroke();
      }
      ctx.restore();
    }

    particles.forEach(pt => {
      const a = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = a;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size * a, 0, Math.PI * 2); ctx.fill();
    });
    ctx.globalAlpha = 1;

    floatTexts.forEach(ft => {
      const a = Math.max(0, ft.life / ft.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = `900 22px ${FONT_AR}`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(0, 17, 46, 0.90)';
      ctx.lineWidth = 5;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    });

    drawCountdownOverlay();
    ctx.restore();
  }

  function drawIdleScene() {
    if (!assetsReady || !ctx) return;
    renderFrame();
  }

  function loop(ts) {
    if (gameState !== 'playing' && gameState !== 'crashing' && gameState !== 'countdown') return;
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;
    update(dt);
    if (gameState === 'playing' || gameState === 'crashing' || gameState === 'countdown') {
      renderFrame();
      rafId = requestAnimationFrame(loop);
    }
  }

  // ================= VIEW RENDERING & MOUNTING INSIDE DAR SARRAH =================
  function renderAdminBar() {
    if (!DarState.isPrimaryAdmin()) return '';
    const mode = getMode();
    const testers = getTesters();
    const testerNames = testers.slice(0, 4).map(t => DarState.displayName(t)).join('، ');
    const moreTxt = testers.length > 4 ? ` +${testers.length - 4}` : '';
    return `
      <div class="card card-compact" style="background:linear-gradient(135deg,rgba(0,31,94,0.06),rgba(245,158,11,0.12));border:1.5px solid rgba(245,158,11,0.42);margin-bottom:10px;">
        <div class="row-between" style="gap:8px;flex-wrap:wrap;">
          <div>
            <div style="font-size:12.5px;font-weight:800;color:var(--se-navy-900);">
              ${mode === 'live'
                ? '🚀 اللعبة مفتوحة لجميع أفراد العائلة'
                : `👑 وضع التجربة الخاص (الأدمن${testers.length ? ` + ${testers.length} مختبرين` : ' فقط'})`}
            </div>
            ${mode !== 'live' && testers.length ? `<div style="font-size:11px;color:var(--se-ink-600);margin-top:2px;">المختبرون: ${DarState.esc(testerNames + moreTxt)}</div>` : ''}
          </div>
          <button type="button" class="btn btn-primary btn-xs" onclick="DarBabyRunner.openAccessSheet()">👥 صلاحية التجربة / التدشين</button>
        </div>
      </div>
    `;
  }

  function render() {
    const myBest = getMyCloudBest();
    const previewMilestones = buildFamilyMilestones();
    return `
      <div class="br-stage-wrap" id="brStageWrap">
        ${isInvitedTesterOnly() ? `
          <div style="width:100%;padding:5px 10px;border-radius:12px;background:linear-gradient(135deg,#ECFDF5,#FEF3C7);border:1px solid #F59E0B;text-align:center;flex-shrink:0;">
            <strong style="font-size:11.5px;color:#065F46;">🧪 دعوة تجربة خاصة من بسّام! جرّب وعطه ملاحظاتك 🔥</strong>
          </div>
        ` : ''}
        <div class="br-game-frame" id="brGameFrame">
          <canvas id="brGameCanvas" width="540" height="960"></canvas>

          <!-- Slim Single-Row HUD -->
          <div class="br-hud" id="brHudLayer" style="display:none;">
            <div class="br-hud-row">
              <div class="br-score-card">
                <img id="brHudHeroImg" src="${assetUrl(selectedHero === 'joud' ? 'portrait_joud' : 'portrait_abdulrahman')}" alt="البطل" />
                <div class="br-score-meta">
                  <div class="br-score-line">
                    <span class="br-score-val" id="brHudScore">0</span>
                    <span class="br-combo-chip" id="brHudCombo">x1</span>
                  </div>
                  <span class="br-rank-sub" id="brHudRank">🐣 نونو يتقلّب</span>
                </div>
              </div>

              <div class="br-mid-pill">
                <span>👶<b id="brHudPacifiers">0</b></span>
                <span>🍼<b id="brHudBottles">0</b></span>
                <span>🧷<b id="brHudDiapers">0</b></span>
              </div>

              <div class="br-hud-btns">
                <button type="button" class="br-icon-btn ${padVisible ? 'active' : ''}" id="brPadToggleBtn" title="أزرار التحكم" onclick="DarBabyRunner.togglePad()">🎮</button>
                <button type="button" class="br-icon-btn" id="brPauseBtn" title="إيقاف" onclick="DarBabyRunner.togglePause()">⏸️</button>
              </div>
            </div>

            <div class="br-sub-row">
              <div class="br-mission-pill" id="brHudMission">🎯 اجمع 10 لهايات: <b>0/10</b></div>
              <div class="br-milestone-pill" id="brHudMilestone">🔥 هدف قريب</div>
            </div>

            <div class="br-power-row">
              <div class="br-shield-pill" id="brShieldPill">🛡️ درع الحماية مفعّل</div>
              <div class="br-magnet-bar" id="brMagnetBarWrap">
                <span>🧲 مغناطيس!</span>
                <div class="br-magnet-track"><div class="br-magnet-fill" id="brMagnetFill"></div></div>
              </div>
            </div>
          </div>

          <div class="br-event-banner" id="brEventBanner">🔥 كفو!</div>

          <!-- Start Overlay -->
          <div class="br-overlay" id="brStartOverlay">
            <div class="br-modal">
              <div class="br-badge">✨ غرفة الوالدة • دار سَرَّة</div>
              <h2 class="br-title">مغامرات عبدالرحمن و جود</h2>
              <p class="br-story">اهرب قبل ما يغيرون لك الحفاظة! 🧷😂 اجمع اللهايات والرضّاعات وتجاوز أرقام العائلة!</p>

              <div class="br-hero-grid">
                <button type="button" class="br-hero-card blue ${selectedHero === 'abdulrahman' ? 'selected' : ''}" id="brPickAbd" onclick="DarBabyRunner.selectHero('abdulrahman')">
                  <span class="br-hero-check">✓</span>
                  <img src="${assetUrl('portrait_abdulrahman')}" alt="عبدالرحمن" />
                  <span class="br-hero-name">عبدالرحمن 🔵</span>
                  <span class="br-hero-tag">بطل الصالة</span>
                </button>
                <button type="button" class="br-hero-card pink ${selectedHero === 'joud' ? 'selected' : ''}" id="brPickJoud" onclick="DarBabyRunner.selectHero('joud')">
                  <span class="br-hero-check">✓</span>
                  <img src="${assetUrl('portrait_joud')}" alt="جود" />
                  <span class="br-hero-name">جود 🩷</span>
                  <span class="br-hero-tag">أميرة الحبو</span>
                </button>
              </div>

              <div class="br-ladder">
                <div class="br-ladder-head">
                  <span>🏁 أهداف المسار</span>
                  <span>🏆 الأفضل لك: <b id="brStartMyBest">${myBest.toLocaleString('en-US')}</b></span>
                </div>
                <div class="br-ladder-chips">
                  ${previewMilestones.map(m => `<div class="br-ladder-chip">${DarState.esc(m.name)}<b>${m.score}</b></div>`).join('')}
                </div>
              </div>

              <div class="br-hints">
                <span>⬆️ اقفز فوق المخدات والصناديق</span>
                <span>⬇️ ازحف تحت الطاولة</span>
                <span>🛡️ درع الحماية + 🧲 مغناطيس</span>
              </div>

              <button type="button" class="br-btn-play" onclick="DarBabyRunner.startGame()">🚀 ابدأ السباق الآن!</button>
            </div>
          </div>

          <!-- Pause Overlay -->
          <div class="br-overlay centered hidden" id="brPauseOverlay">
            <div class="br-modal">
              <div class="br-badge">⏸️ استراحة نونو</div>
              <h3 class="br-title">خذ رضعة وارجع! 🍼</h3>
              <button type="button" class="br-btn-play" onclick="DarBabyRunner.togglePause()">▶️ متابعة السباق</button>
              <button type="button" class="br-btn-sec" onclick="DarBabyRunner.showStartScreen()">👶 تغيير البطل / القائمة</button>
            </div>
          </div>

          <!-- Game Over Overlay -->
          <div class="br-overlay centered hidden" id="brGameOverOverlay">
            <div class="br-modal">
              <div class="br-badge" id="brGoBadge">💫 أوووبس! انتهت الجولة</div>
              <img id="brGoHeroImg" src="${assetUrl('portrait_abdulrahman')}" alt="البطل" style="width:68px;height:68px;border-radius:50%;object-fit:cover;margin:0 auto;border:3px solid #F59E0B;" />
              <h3 class="br-title" id="brGoHeadline">بطل يا عبدالرحمن! 🔵</h3>
              <div class="br-rank-banner" id="brGoRankBanner">لقبك في الجولة: 👶 بطل الحبو</div>

              <div class="br-go-stats">
                <div class="br-go-box"><small>نقاطك</small><strong id="brGoScore">0</strong></div>
                <div class="br-go-box"><small>أفضل رقم لك</small><strong id="brGoBest">0</strong></div>
                <div class="br-go-box"><small>غنائم النونو</small><strong id="brGoLoot" style="font-size:12.5px;">👶0 🍼0 🧷0</strong></div>
              </div>

              <div class="br-rank-gap" id="brGoRankGap">🏅 جولة رائعة في غرفة الوالدة!</div>

              <button type="button" class="br-btn-play" onclick="DarBabyRunner.startGame()">🔄 جولة ثانية فوراً!</button>
              <button type="button" class="br-btn-wa" onclick="DarBabyRunner.shareWhatsApp()">📲 شارك التحدي في واتساب العائلة</button>
              <button type="button" class="br-btn-sec" onclick="DarBabyRunner.showStartScreen()">👶 تغيير البطل</button>
            </div>
          </div>
        </div>

        <!-- Optional Touch Pad -->
        <div class="br-pad-bar ${padVisible ? 'show' : ''}" id="brPadBar">
          <button type="button" class="br-pad-btn" ontouchstart="event.preventDefault();DarBabyRunner.performAction('left')" onmousedown="DarBabyRunner.performAction('left')">⬅️ يسار</button>
          <button type="button" class="br-pad-btn" ontouchstart="event.preventDefault();DarBabyRunner.performAction('up')" onmousedown="DarBabyRunner.performAction('up')">⬆️ قفز</button>
          <button type="button" class="br-pad-btn" ontouchstart="event.preventDefault();DarBabyRunner.performAction('down')" onmousedown="DarBabyRunner.performAction('down')">⬇️ زحف</button>
          <button type="button" class="br-pad-btn" ontouchstart="event.preventDefault();DarBabyRunner.performAction('right')" onmousedown="DarBabyRunner.performAction('right')">يمين ➡️</button>
        </div>
      </div>
    `;
  }

  function mount() {
    canvas = document.getElementById('brGameCanvas');
    if (!canvas) return;
    ctx = canvas.getContext('2d');
    setTvMessage(selectedHero === 'joud' ? 'كفو يا جود! 🩷✨' : 'يلا يا عبدالرحمن! 🔵🔥', 4.0);
    bindControls();
    preloadAssets(() => drawIdleScene());
    if (assetsReady) drawIdleScene();
  }

  return {
    GAME_KEY,
    canAccess,
    getMode,
    getTesters,
    isInvitedTesterOnly,
    openAccessSheet,
    toggleTesterCheck,
    filterTesterList,
    saveTesters,
    setMode,
    launchOfficial,
    isRunning,
    cleanup,
    render,
    mount,
    selectHero,
    togglePad,
    startGame,
    togglePause,
    showStartScreen,
    shareWhatsApp,
    performAction
  };
})();
