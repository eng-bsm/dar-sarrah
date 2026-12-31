/**
 * دار سَرَّة — مغامرات عبدالرحمن و جود (3D Living Room Endless Runner)
 * v50: غرفة الوالدة الأصلية الواقعية + سجادة 3D هادئة + تلفزيون حي بصورة وعبارات تحفيزية
 *      + استجابة لمس فورية (Native Touch) + زحف حقيقي تحت الطاولة + صلاحيات تجربة للأدمن والمختبرين
 */
window.DarBabyRunner = (() => {
  const GAME_KEY = 'مغامرات عبدالرحمن وجود';
  const MODE_SETTING_KEY = 'وضع_لعبة_النونو';
  const TESTERS_SETTING_KEY = 'مختبرو_لعبة_النونو';
  const ASSET_VER = (window.DAR_CONFIG && window.DAR_CONFIG.APP_VERSION) || '20261224v50';
  const ASSET_BASE = '../assets/baby-runner/';

  const ASSET_FILES = {
    room_bg: 'room_bg.webp',
    carpet_calm: 'carpet_calm.webp',
    portrait_abdulrahman: 'portrait_abdulrahman.webp',
    portrait_joud: 'portrait_joud.webp',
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
    item_magnet: 'item_magnet.webp'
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
        <div style="padding:11px 13px;border-radius:16px;background:linear-gradient(135deg,rgba(0,31,94,0.07),rgba(245,158,11,0.12));border:1px solid rgba(245,158,11,0.35);">
          <div style="font-size:13px;font-weight:800;color:var(--se-navy-900);margin-bottom:6px;">
            ${mode === 'live' ? '🚀 الوضع الحالي: مفتوحة لجميع أفراد العائلة' : '🔒 الوضع الحالي: وضع التجربة (الأدمن + المختبرين المختارين فقط)'}
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${mode === 'live'
              ? `<button type="button" class="btn btn-soft btn-xs" onclick="DarBabyRunner.setMode('admin_only')">🔒 إرجاع لوضع التجربة الخاص</button>`
              : `<button type="button" class="btn btn-gold btn-xs" onclick="DarBabyRunner.setMode('live')">🚀 إطلاق اللعبة لجميع العائلة</button>`}
          </div>
        </div>

        <div class="stack-xs">
          <div class="row-between">
            <strong style="font-size:13.5px;color:var(--se-navy-900);">👥 اختر من يرى اللعبة ويجربها معك:</strong>
            <span class="badge badge-info" id="brTestersCountBadge">${tempSelectedTesters.size} مختبر</span>
          </div>
          <input type="search" id="brTesterSearch" class="input" placeholder="ابحث باسم العضو..." oninput="DarBabyRunner.filterTesterList(this.value)" />
        </div>

        <div id="brTestersList" class="stack-xs" style="max-height:42vh;overflow-y:auto;padding-left:2px;">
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
      title: '👑 صلاحيات «مغامرات عبدالرحمن و جود»',
      subtitle: 'حدد الأشخاص الذين تظهر لهم اللعبة لتجربتها وإعطائك ملاحظاتهم',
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
  const SCALE = [523, 587, 659, 698, 784, 880, 988, 1047];
  const SFX = {
    lane() { playTone(400, 0.055, 'triangle', 0.08, 580); },
    jump() { playTone(350, 0.13, 'sine', 0.12, 840); playTone(560, 0.09, 'triangle', 0.07, 1050, 0.03); },
    fastFall() { playTone(520, 0.10, 'sine', 0.10, 190); },
    slide() { playTone(480, 0.11, 'sine', 0.09, 210); },
    pacifier(i) { const f = SCALE[i % SCALE.length]; playTone(f, 0.085, 'sine', 0.12, f * 1.15); },
    bottle() { playTone(620, 0.08, 'sine', 0.12, 930); playTone(930, 0.11, 'triangle', 0.11, 1240, 0.065); },
    diaper() { playTone(300, 0.07, 'triangle', 0.13, 720); playTone(720, 0.10, 'sine', 0.13, 1180, 0.06); playTone(980, 0.11, 'sine', 0.10, 1420, 0.12); },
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
    { type: 'diaper',   target: 2,  reward: 160, label: 'اجمع حفاظتين 😂🧷' },
    { type: 'bottle',   target: 4,  reward: 150, label: 'اجمع 4 رضّاعات 🍼' },
    { type: 'jump',     target: 4,  reward: 140, label: 'اقفز 4 مخدات 🛋️' }
  ];

  const IDLE_TV_SLOGANS = {
    abdulrahman: [
      'يلا يا عبدالرحمن! 🔥',
      'كفو يا بطل الصالة! 🔵',
      'أسرع على السجادة! 🚀',
      'دار سَرَّة تشجعك! 👑',
      'تقدر تكسر الرقم! 🏆'
    ],
    joud: [
      'كفو يا جود! 🩷✨',
      'أميرة الحبو وصلت! 👑',
      'أسرع يا بطلة! 🚀',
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
      // Pick up to 3 distinct ascending real family targets!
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

    // Friendly starter milestones before the family logs real scores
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
  // Shifts Mom's authentic Pixar living room up slightly (52px) for a longer runway while keeping REAL plush sofas 100% intact!
  const ROOM_SHIFT_Y = 52;
  const HORIZON_Y = 510;
  const BOTTOM_Y = 960;
  const CARPET_TOP_HALF_W = 98;
  const CARPET_BOT_HALF_W = 368;
  const PLAYER_Z = 0.14;

  let canvas = null, ctx = null;
  let selectedHero = 'abdulrahman';
  let padVisible = false;
  let gameState = 'menu'; // 'menu' | 'playing' | 'paused' | 'crashing' | 'gameover'
  let rafId = null, lastTs = 0;

  let score = 0, distancePts = 0, bonusPts = 0, speed = 0.68, worldDist = 0, timeElapsed = 0;
  let streak = 0, multiplier = 1, pacifierNoteIdx = 0;
  let pacifiers = 0, bottles = 0, diapers = 0, magnetTimer = 0;
  let tutorialCount = 0, currentRankIdx = 0, crashTimer = 0;
  let camX = 0, camY = 0, screenShake = 0;

  // Dynamic Live TV Banner state!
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
  let spawnCooldown = 0.42, bannerTimer = null;
  let boundKeyHandler = null;

  function isRunning() {
    return (gameState === 'playing' || gameState === 'crashing' || gameState === 'paused')
      && Boolean(document.getElementById('brGameCanvas'));
  }

  function cleanup() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    clearTimeout(bannerTimer);
    if (boundKeyHandler) {
      window.removeEventListener('keydown', boundKeyHandler);
      boundKeyHandler = null;
    }
    gameState = 'menu';
    canvas = null;
    ctx = null;
  }

  function setTvMessage(msg, holdSec = 2.4) {
    tvMessage = msg;
    tvMsgTimer = holdSec;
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

  // ================= SMART SUBWAY-SURFERS WAVE PATTERNS =================
  function spawnWave() {
    const s = Math.floor(score);
    const phase = s < 300 ? 1 : (s < 800 ? 2 : 3);
    const lanes = [0, 1, 2];
    for (let i = lanes.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
    }

    const patternRoll = Math.random();

    if (patternRoll < 0.28) {
      // Jump over cushions + elevated arc of pacifiers
      const lane = lanes[0];
      obstacles.push({ lane, z: 0.99, type: 'pillows', speedMult: 1.0, rot: 0, passed: false, showHint: tutorialCount < 3 });
      tutorialCount++;
      for (let k = 0; k < 4; k++) {
        items.push({ lane, z: 0.91 + k * 0.065, kind: k === 2 ? 'bottle' : 'pacifier', elev: (k === 1 || k === 2) ? 74 : 24, bobOffset: k * 0.6, collected: false });
      }
      if (phase >= 2) {
        obstacles.push({ lane: lanes[1], z: 1.01, type: Math.random() < 0.5 ? 'crate' : 'ball', speedMult: 1.0, rot: 0, passed: false, showHint: false });
      }
    } else if (patternRoll < 0.58) {
      // Slide under tall black wooden service table + diaper & pacifiers tucked under!
      const lane = lanes[0];
      obstacles.push({ lane, z: 0.99, type: 'table', speedMult: 1.0, rot: 0, passed: false, showHint: tutorialCount < 3 });
      tutorialCount++;
      for (let k = 0; k < 3; k++) {
        items.push({ lane, z: 0.95 + k * 0.072, kind: k === 1 ? 'diaper' : 'pacifier', elev: 14, bobOffset: k * 0.6, collected: false });
      }
      if (phase >= 2) {
        obstacles.push({ lane: lanes[1], z: 1.02, type: 'crate', speedMult: 1.0, rot: 0, passed: false, showHint: false });
      }
    } else {
      const doubleChance = phase === 1 ? 0.28 : (phase === 2 ? 0.66 : 0.84);
      const count = Math.random() < doubleChance ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const lane = lanes[i];
        const r = Math.random();
        let type = 'crate';
        if (phase === 1) type = r < 0.36 ? 'table' : (r < 0.72 ? 'pillows' : 'crate');
        else type = r < 0.28 ? 'table' : (r < 0.54 ? 'ball' : (r < 0.78 ? 'pillows' : 'crate'));
        obstacles.push({
          lane, z: 0.99 + i * 0.03, type,
          speedMult: type === 'ball' ? 1.34 : 1.0,
          rot: 0, passed: false,
          showHint: tutorialCount < 3 && (type === 'table' || type === 'pillows')
        });
        if (type === 'table' || type === 'pillows') tutorialCount++;
      }

      const openLane = lanes[count];
      const spawnMagnet = magnetTimer <= 0 && Math.random() < 0.15;
      const spawnDiaper = !spawnMagnet && Math.random() < 0.30;
      for (let k = 0; k < 4; k++) {
        let kind = 'pacifier';
        if (k === 1 && spawnMagnet) kind = 'magnet';
        else if (k === 2 && spawnDiaper) kind = 'diaper';
        else if (k === 3 && Math.random() < 0.45) kind = 'bottle';
        items.push({ lane: openLane, z: 0.96 + k * 0.075, kind, elev: 18, bobOffset: k * 0.55, collected: false });
      }
    }

    const baseGap = phase === 1 ? 1.12 : (phase === 2 ? 0.86 : 0.68);
    spawnCooldown = Math.max(0.46, baseGap - Math.min(0.20, s / 6500));
  }

  // ================= ZERO-LAG ARCADE INPUT (NATIVE TOUCH + FAST-FALL + GUARANTEED SLIDE) =================
  function performAction(act) {
    if (gameState !== 'playing') return;
    const pPos = project(player.laneX, PLAYER_Z);

    if (act === 'left') {
      if (player.lane > 0) {
        player.lane--;
        player.tilt = -0.22;
        player.squashX = 0.90; player.squashY = 1.08;
        SFX.lane();
        spawnParticles(pPos.x, pPos.y, '#FDE68A', 4);
      }
    } else if (act === 'right') {
      if (player.lane < 2) {
        player.lane++;
        player.tilt = 0.22;
        player.squashX = 0.90; player.squashY = 1.08;
        SFX.lane();
        spawnParticles(pPos.x, pPos.y, '#FDE68A', 4);
      }
    } else if (act === 'up') {
      // Instant jump — cancels any active slide immediately!
      if (!player.isJumping || player.jumpH < 0.12) {
        player.isJumping = true;
        player.jumpH = Math.max(0.03, player.jumpH);
        player.jumpVel = 3.95;
        player.slideTimer = 0;
        player.slideGrace = 0;
        player.squashX = 0.84; player.squashY = 1.20;
        SFX.jump();
        spawnParticles(pPos.x, pPos.y, '#FFFFFF', 7);
      } else {
        player.queuedAction = 'up';
        player.queueTimer = 0.26;
      }
    } else if (act === 'down') {
      if (player.isJumping) {
        // Fast-fall slam straight into a guaranteed slide!
        player.jumpVel = -10.2;
        player.queuedAction = 'down';
        player.queueTimer = 0.40;
        SFX.fastFall();
      } else {
        // Generous 0.95s slide so early swipe-down ALWAYS glides cleanly under the table!
        player.slideTimer = 0.95;
        player.slideGrace = 0.18;
        player.squashX = 1.22; player.squashY = 0.62;
        SFX.slide();
        spawnParticles(pPos.x, pPos.y + 4, '#FDE68A', 8);
        addFloatText(pPos.x, pPos.y - 45, '⬇️ زحف!', '#7DD3FC');
      }
    }
  }

  function bindControls() {
    const frameEl = document.getElementById('brGameFrame');
    const stageEl = document.getElementById('brStageWrap') || frameEl;
    if (!frameEl || !stageEl) return;

    // 1) DEDICATED NATIVE TOUCH HANDLERS (Zero Android/iOS browser scroll hijack delay!)
    let tStartX = 0, tStartY = 0, tActive = false, tConsumed = false;
    stageEl.addEventListener('touchstart', (e) => {
      if (gameState !== 'playing') return;
      if (e.target.closest('button')) return;
      const t = e.touches[0];
      if (!t) return;
      tStartX = t.clientX;
      tStartY = t.clientY;
      tActive = true;
      tConsumed = false;
    }, { passive: true });

    stageEl.addEventListener('touchmove', (e) => {
      if (!tActive || gameState !== 'playing') return;
      e.preventDefault(); // Stops browser scroll immediately for 0ms arcade response!
      if (tConsumed) return;
      const t = e.touches[0];
      if (!t) return;
      const dx = t.clientX - tStartX;
      const dy = t.clientY - tStartY;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 10) return;
      tConsumed = true;
      if (Math.abs(dx) > Math.abs(dy)) performAction(dx > 0 ? 'right' : 'left');
      else performAction(dy < 0 ? 'up' : 'down');
    }, { passive: false });

    stageEl.addEventListener('touchend', (e) => {
      if (tActive && !tConsumed && gameState === 'playing') {
        const t = e.changedTouches && e.changedTouches[0];
        if (t) {
          const dx = t.clientX - tStartX;
          const dy = t.clientY - tStartY;
          if (Math.max(Math.abs(dx), Math.abs(dy)) >= 8) {
            if (Math.abs(dx) > Math.abs(dy)) performAction(dx > 0 ? 'right' : 'left');
            else performAction(dy < 0 ? 'up' : 'down');
          }
        }
      }
      tActive = false;
      tConsumed = false;
    }, { passive: true });

    // 2) Desktop Mouse Drag Support
    let mDown = false, mStartX = 0, mStartY = 0, mConsumed = false;
    frameEl.addEventListener('mousedown', (e) => {
      if (gameState !== 'playing' || e.target.closest('button')) return;
      mDown = true; mStartX = e.clientX; mStartY = e.clientY; mConsumed = false;
    });
    window.addEventListener('mousemove', (e) => {
      if (!mDown || mConsumed || gameState !== 'playing') return;
      const dx = e.clientX - mStartX, dy = e.clientY - mStartY;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 14) return;
      mConsumed = true;
      if (Math.abs(dx) > Math.abs(dy)) performAction(dx > 0 ? 'right' : 'left');
      else performAction(dy < 0 ? 'up' : 'down');
    });
    window.addEventListener('mouseup', () => { mDown = false; mConsumed = false; });

    // 3) Keyboard Arrows / WASD
    if (boundKeyHandler) window.removeEventListener('keydown', boundKeyHandler);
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

  function startGame() {
    ensureAudio();
    gameState = 'playing';
    score = 0; distancePts = 0; bonusPts = 0; speed = 0.68; worldDist = 0; timeElapsed = 0;
    streak = 0; multiplier = 1; pacifierNoteIdx = 0;
    pacifiers = 0; bottles = 0; diapers = 0; magnetTimer = 0;
    tutorialCount = 0; currentRankIdx = 0; crashTimer = 0;
    obstacles = []; items = []; particles = []; floatTexts = []; activeGates = [];
    spawnCooldown = 0.36; screenShake = 0; camX = 0; camY = 0;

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
    if (startOv) startOv.classList.add('hidden');
    if (pauseOv) pauseOv.classList.add('hidden');
    if (goOv) goOv.classList.add('hidden');
    if (hud) hud.style.display = 'flex';
    if (mWrap) mWrap.classList.remove('show');

    const startMsg = selectedHero === 'joud'
      ? '🩷 انطلقي يا جود! اهربي قبل ما يغيرون الحفاظة! 🧷😂'
      : '🔵 انطلق يا عبدالرحمن! سابق على الرضّاعة عند الجدة! 🍼';
    showBanner(startMsg, 1950);
    setTvMessage(selectedHero === 'joud' ? 'انطلقي يا جود! 🩷🔥' : 'انطلق يا عبدالرحمن! 🔵🔥', 3.0);

    updateHUD();
    cancelAnimationFrame(rafId);
    lastTs = performance.now();
    rafId = requestAnimationFrame(loop);
  }

  function togglePause() {
    if (gameState === 'playing') {
      gameState = 'paused';
      cancelAnimationFrame(rafId);
      const pOv = document.getElementById('brPauseOverlay');
      if (pOv) pOv.classList.remove('hidden');
    } else if (gameState === 'paused') {
      gameState = 'playing';
      const pOv = document.getElementById('brPauseOverlay');
      if (pOv) pOv.classList.add('hidden');
      lastTs = performance.now();
      rafId = requestAnimationFrame(loop);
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

  function beginFunnyCrash() {
    gameState = 'crashing';
    crashTimer = 0.72;
    screenShake = 13;
    SFX.crash();
    setTvMessage('أوووبس! 😂💫 حاول ثاني!', 3.0);
    const pPos = project(player.laneX, PLAYER_Z);
    spawnParticles(pPos.x, pPos.y - 50, '#FDE047', 18);
    addFloatText(pPos.x, pPos.y - 110, 'أوووبس! 💫', '#FEF08A');
  }

  function finishGameOver() {
    gameState = 'gameover';
    cancelAnimationFrame(rafId);

    const finalScore = Math.floor(score);
    const prevBest = getMyCloudBest();
    const isNewBest = finalScore > prevBest;
    const rank = getRankForScore(finalScore);
    const heroLabel = selectedHero === 'joud' ? 'جود 🩷' : 'عبدالرحمن 🔵';

    // Save high score directly to Supabase game_scores!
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
    const goSc = document.getElementById('brGoScore');
    if (goSc) goSc.textContent = finalScore.toLocaleString('en-US');
    const goBest = document.getElementById('brGoBest');
    if (goBest) goBest.textContent = Math.max(prevBest, finalScore).toLocaleString('en-US');
    const goLoot = document.getElementById('brGoLoot');
    if (goLoot) goLoot.textContent = `👶${pacifiers} 🍼${bottles} 🧷${diapers}`;
    const goMs = document.getElementById('brGoMilestoneSummary');
    if (goMs) {
      goMs.textContent = passedMilestones === 0
        ? '🎯 الجولة الجاية بتتجاوز أول هدف على السجادة!'
        : `🔥 كفو! تجاوزت ${passedMilestones} ${passedMilestones === 1 ? 'هدف عائلي' : 'أهداف عائلية'} في هالجولة!`;
    }
    if (goOv) goOv.classList.remove('hidden');
  }

  function updateHUD() {
    const s = Math.floor(score);
    const scEl = document.getElementById('brHudScore');
    if (scEl) scEl.textContent = s.toLocaleString('en-US');
    const cbEl = document.getElementById('brHudCombo');
    if (cbEl) cbEl.textContent = `x${multiplier}`;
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
      SFX.mission();
    }
    const rkEl = document.getElementById('brHudRank');
    if (rkEl) rkEl.textContent = rank.label;

    const nextMs = milestones.find(m => !m.passed);
    const pill = document.getElementById('brHudMilestone');
    if (pill) {
      if (nextMs) {
        const rem = Math.max(0, nextMs.score - s);
        pill.textContent = `${nextMs.icon} باقي ${rem} لـ ${nextMs.name}`;
      } else {
        pill.textContent = '👑 متصدر دار سَرَّة!';
      }
    }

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
    timeElapsed += dt;
    if (screenShake > 0) screenShake = Math.max(0, screenShake - dt * 36);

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

    if (gameState === 'crashing') {
      crashTimer -= dt;
      if (crashTimer <= 0) finishGameOver();
      return;
    }

    // Rotate motivational TV messages cleanly every 4.5s when no special event message is showing
    if (tvMsgTimer > 0) {
      tvMsgTimer -= dt;
    } else {
      const pool = IDLE_TV_SLOGANS[selectedHero] || IDLE_TV_SLOGANS.abdulrahman;
      tvRotateIdx = (tvRotateIdx + 1) % pool.length;
      tvMessage = pool[tvRotateIdx];
      tvMsgTimer = 4.2;
    }

    const s = Math.floor(score);
    const targetSpeed = Math.min(1.85, 0.68 + (s / 1350) * 0.70 + (s >= 800 ? 0.22 : 0));
    speed += (targetSpeed - speed) * Math.min(1, dt * 3.0);
    worldDist += speed * dt * 2.1;
    distancePts += speed * dt * 36 * multiplier;
    score = distancePts + bonusPts;

    if (magnetTimer > 0) magnetTimer = Math.max(0, magnetTimer - dt);

    // ULTRA-SNAPPY instant lane snap!
    const laneDiff = player.lane - player.laneX;
    player.laneX += laneDiff * Math.min(1, dt * 30);
    if (Math.abs(laneDiff) < 0.01) player.laneX = player.lane;

    // Gentle 3D camera sway + vertical jump/slide bounce
    camX += ((player.laneX - 1) * 34 - camX) * Math.min(1, dt * 12);
    const targetCamY = player.isJumping ? 22 * player.jumpH : (player.slideTimer > 0 ? -14 : 0);
    camY += (targetCamY - camY) * Math.min(1, dt * 12);

    // Smooth natural baby crawl rhythm (NO strobe flicker!)
    player.animPhase += dt * (4.3 + speed * 2.1);

    // Recover squash/stretch gently (unless currently tucked in a slide!)
    const tgtSX = player.slideTimer > 0 ? 1.18 : 1.0;
    const tgtSY = player.slideTimer > 0 ? 0.62 : 1.0;
    player.squashX += (tgtSX - player.squashX) * Math.min(1, dt * 14);
    player.squashY += (tgtSY - player.squashY) * Math.min(1, dt * 14);
    player.tilt *= Math.max(0, 1 - dt * 13);

    // Jump physics
    if (player.isJumping) {
      player.jumpH += player.jumpVel * dt;
      player.jumpVel -= 14.0 * dt;
      if (player.jumpH <= 0) {
        player.jumpH = 0; player.jumpVel = 0; player.isJumping = false;
        player.squashX = 1.16; player.squashY = 0.85;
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
      if (Math.random() < dt * 14) {
        const pPos = project(player.laneX, PLAYER_Z);
        particles.push({
          x: pPos.x + (Math.random() - 0.5) * 44, y: pPos.y + 4,
          vx: (Math.random() - 0.5) * 35, vy: -15 - Math.random() * 25,
          size: 3.5 + Math.random() * 3, color: '#FEF3C7', life: 0.25, maxLife: 0.25
        });
      }
    } else if (player.slideGrace > 0) {
      player.slideGrace = Math.max(0, player.slideGrace - dt);
    }

    // Family Milestones on carpet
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
        showBanner(`${g.ms.icon} تجاوزت ${g.ms.name} (${g.ms.score})! +50`, 2200);
        setTvMessage(`تجاوزت ${g.ms.name}! 👑🔥`, 3.2);
        const pPos = project(player.laneX, PLAYER_Z);
        spawnParticles(pPos.x, pPos.y - 60, '#FDE047', 24);
      }
      if (g.z < -0.14) activeGates.splice(i, 1);
    }

    spawnCooldown -= dt;
    if (spawnCooldown <= 0) spawnWave();

    // Obstacles + Generous Slide & Jump Hitboxes
    for (let i = obstacles.length - 1; i >= 0; i--) {
      const o = obstacles[i];
      o.z -= speed * o.speedMult * dt * 0.62;
      if (o.type === 'ball') o.rot += dt * 11;

      if (Math.abs(o.z - PLAYER_Z) < 0.044 && Math.abs(o.lane - player.laneX) < 0.35) {
        let dodged = false;
        if ((o.type === 'pillows' || o.type === 'ball') && player.jumpH > 0.22) dodged = true;
        if (o.type === 'table' && (player.slideTimer > 0 || player.slideGrace > 0) && !player.isJumping) dodged = true;
        if (!dodged) {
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
          if (o.type === 'pillows' && player.jumpH > 0.14) {
            advanceMission('jump', 1);
          }
        }
      }
      if (o.z < -0.16) obstacles.splice(i, 1);
    }

    // 100%-Baby Collectibles + Magnet Rattle
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      it.z -= speed * dt * 0.62;

      if (!it.collected && magnetTimer > 0 && it.z < 0.65 && it.z > PLAYER_Z - 0.06) {
        it.lane += (player.laneX - it.lane) * Math.min(1, dt * 15);
        it.z += (PLAYER_Z - it.z) * Math.min(1, dt * 8);
      }

      if (!it.collected && Math.abs(it.z - PLAYER_Z) < 0.075 && Math.abs(it.lane - player.laneX) < 0.48) {
        const needJump = it.elev > 50 && magnetTimer <= 0;
        if (!needJump || player.jumpH > 0.15) {
          it.collected = true;
          const pPos = project(it.lane, Math.max(0.05, it.z));
          if (it.kind === 'pacifier') {
            pacifiers++; streak++;
            const nextMult = Math.min(4, 1 + Math.floor(streak / 5));
            if (nextMult > multiplier) {
              multiplier = nextMult;
              setTvMessage(`ولّعت الصالة! 🔥 x${multiplier}`, 2.4);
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
            spawnParticles(pPos.x, pPos.y - 40, '#FFFFFF', 12);
            addFloatText(pPos.x, pPos.y - 62, `🍼 +${pts}`, '#FEF08A');
            advanceMission('bottle', 1);
          } else if (it.kind === 'diaper') {
            diapers++; streak += 2;
            multiplier = Math.min(4, 1 + Math.floor(streak / 5));
            const pts = 60 * multiplier; bonusPts += pts;
            SFX.diaper();
            spawnParticles(pPos.x, pPos.y - 42, '#FDE68A', 14);
            addFloatText(pPos.x, pPos.y - 66, `🧷 +${pts}!`, '#FDE047');
            setTvMessage('حفاظة دبل! 😂🧷', 2.3);
            advanceMission('diaper', 1);
          } else if (it.kind === 'magnet') {
            magnetTimer = 5.5;
            bonusPts += 40;
            SFX.magnet();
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

  // ================= AUTHENTIC PIXAR LIVING ROOM + 3D CALM CARPET + LIVE TV BROADCAST =================
  function drawRoomAndCarpet() {
    const hy = HORIZON_Y + camY * 0.35;
    const by = BOTTOM_Y + camY * 0.70;
    const bgShiftX = -camX * 0.20;

    // 1) Authentic, realistic Mom's Pixar 3D living room (ZERO pasted flat walls, plush sofas 100% preserved!)
    const bg = IMG.room_bg;
    if (bg && bg.naturalWidth) {
      ctx.drawImage(bg, bgShiftX - 18, -ROOM_SHIFT_Y + camY * 0.35, W + 36, H);
      // Extend clean warm base below shifted 52px margin if visible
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

    // Subtle glowing golden broadcast rim inside the starry TV
    const tvGlow = ctx.createLinearGradient(tvX, tvY, tvX, tvY + tvH);
    tvGlow.addColorStop(0, 'rgba(0, 26, 74, 0.36)');
    tvGlow.addColorStop(1, 'rgba(0, 15, 46, 0.68)');
    ctx.fillStyle = tvGlow;
    ctx.fillRect(tvX, tvY, tvW, tvH);

    // Circular Hero Portrait on the right side of the TV screen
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

    // Top tiny Dar Sarrah channel tag
    ctx.font = '800 9.5px system-ui, Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FDE68A';
    ctx.fillText('👑 دار سَرَّة', tvX + 51, tvY + 18);

    // Live motivational Arabic slogan (wrapped cleanly inside left half of TV!)
    ctx.font = '900 12.5px system-ui, Tahoma, sans-serif';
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

      // Soft warm shadow under TV stand so carpet blends seamlessly into the living room
      const hGrad = ctx.createLinearGradient(0, hy, 0, hy + 72);
      hGrad.addColorStop(0, 'rgba(46, 30, 14, 0.45)');
      hGrad.addColorStop(0.5, 'rgba(46, 30, 14, 0.12)');
      hGrad.addColorStop(1, 'rgba(46, 30, 14, 0)');
      ctx.fillStyle = hGrad;
      ctx.fillRect(0, hy, W, 72);

      // Soft ambient occlusion shadow where the carpet meets the REAL left & right plush sofas!
      ctx.strokeStyle = 'rgba(46, 28, 12, 0.34)';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(topL, hy); ctx.lineTo(botL, by);
      ctx.moveTo(topR, hy); ctx.lineTo(botR, by);
      ctx.stroke();

      // Subtle active lane glow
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
        ctx.font = `900 ${Math.round(13.5 * rp.scale)}px system-ui, Tahoma, sans-serif`;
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

    const baseSize = o.type === 'table' ? 168 : (o.type === 'ball' ? 104 : 142);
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

    if (o.showHint && o.z > 0.24 && o.z < 0.72 && (o.type === 'table' || o.type === 'pillows')) {
      ctx.save();
      const hintY = p.y - drawH - 8 * p.scale;
      const lbl = o.type === 'table' ? '⬇️ اسحب لتحت وازحف' : '⬆️ اسحب لفوق واقفز';
      ctx.font = `800 ${Math.max(10, Math.round(12 * p.scale))}px system-ui, Tahoma, sans-serif`;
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
      : (it.kind === 'diaper' ? 'item_diaper' : 'item_magnet'));
    const im = IMG[spKey];
    if (!im || !im.naturalWidth) return;

    const fadeAlpha = it.z > 0.86 ? Math.max(0, (0.99 - it.z) / 0.13) : 1;
    const bob = Math.sin(timeElapsed * 6.5 + it.bobOffset) * 7 * p.scale;
    const elev = (it.elev || 18) * p.scale;
    const baseW = it.kind === 'magnet' ? 84 : (it.kind === 'diaper' ? 76 : (it.kind === 'bottle' ? 74 : 66));
    const drawW = baseW * p.scale;
    const drawH = drawW * (im.naturalHeight / im.naturalWidth);
    const cy = p.y - elev - drawH / 2 + bob;

    drawShadow(p.x, p.y, drawW * 0.34, Math.max(4, 8 * p.scale), (it.elev > 40 ? 0.16 : 0.30) * fadeAlpha);

    ctx.save();
    ctx.globalAlpha = fadeAlpha;
    const auraR = Math.max(4, drawW * 0.70);
    if (Number.isFinite(p.x) && Number.isFinite(cy) && Number.isFinite(auraR)) {
      const auraGrad = ctx.createRadialGradient(p.x, cy, 2, p.x, cy, auraR);
      const auraCol = it.kind === 'magnet' ? 'rgba(250, 204, 21, 0.75)'
        : (it.kind === 'diaper' ? 'rgba(255, 255, 255, 0.72)'
        : (it.kind === 'bottle' ? 'rgba(254, 240, 138, 0.65)' : 'rgba(56, 189, 248, 0.56)'));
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
      scaleMod = 0.94;
    } else {
      poseKey = (Math.floor(player.animPhase) % 2 === 0) ? `${prefix}_crawl1` : `${prefix}_crawl2`;
    }

    const im = IMG[poseKey];
    if (!im || !im.naturalWidth) return;

    const drawW = 136 * p.scale * scaleMod;
    const drawH = drawW * (im.naturalHeight / im.naturalWidth);
    const shScale = Math.max(0.42, 1 - player.jumpH * 0.56);
    drawShadow(p.x, p.y + 8, drawW * 0.44 * shScale * player.squashX, 15 * shScale, 0.42 * shScale);

    // Smooth, gentle baby crawl bob & shoulder rock (zero jerky flicker!)
    const crawlBob = (gameState === 'playing' && !player.isJumping && player.slideTimer <= 0)
      ? Math.abs(Math.sin(player.animPhase * Math.PI * 0.5)) * 5.5 : 0;
    const crawlWiggle = (gameState === 'playing' && !player.isJumping && player.slideTimer <= 0)
      ? Math.sin(player.animPhase * Math.PI * 0.5) * 0.04 : 0;
    const slideDrop = player.slideTimer > 0 ? 16 : 0;

    ctx.save();
    ctx.translate(p.x, p.y - yLift - crawlBob + 12 + slideDrop);
    ctx.rotate(player.tilt + crawlWiggle);
    ctx.scale(player.squashX, player.squashY);

    if (magnetTimer > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
      ctx.lineWidth = 4;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.ellipse(0, -drawH * 0.45, drawW * 0.65, drawH * 0.56, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (multiplier >= 3 && gameState === 'playing') {
      ctx.strokeStyle = selectedHero === 'joud' ? 'rgba(244, 114, 182, 0.82)' : 'rgba(56, 189, 248, 0.82)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, -4, drawW * 0.48, 15, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.drawImage(im, -drawW / 2, -drawH, drawW, drawH);

    if (gameState === 'crashing') {
      const starY = -drawH - 12;
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.78)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, starY, 44, 13, 0, 0, Math.PI * 2);
      ctx.stroke();
      for (let k = 0; k < 3; k++) {
        const ang = timeElapsed * 11 + k * ((Math.PI * 2) / 3);
        const sx = Math.cos(ang) * 44;
        const sy = starY + Math.sin(ang) * 13;
        ctx.font = '22px system-ui';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('⭐', sx, sy);
      }
    }
    ctx.restore();
  }

  function renderFrame() {
    if (!ctx) return;
    ctx.save();
    if (screenShake > 0) ctx.translate((Math.random() - 0.5) * screenShake, (Math.random() - 0.5) * screenShake);

    drawRoomAndCarpet();

    const drawList = [];
    obstacles.forEach(o => {
      // TRUE SLIDE-UNDER VISUAL DEPTH: When baby is sliding under a black table, draw the table ON TOP of the baby!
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

    if (score >= 800 && gameState === 'playing') {
      ctx.save();
      ctx.strokeStyle = 'rgba(253, 230, 138, 0.28)';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 6; i++) {
        const sx = (i % 2 === 0 ? 18 + i * 14 : W - 18 - i * 14);
        const sy = ((timeElapsed * 1020 + i * 170) % H);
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
      ctx.font = '900 22px system-ui, Tahoma, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(0, 17, 46, 0.90)';
      ctx.lineWidth = 5;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    });

    ctx.restore();
  }

  function drawIdleScene() {
    if (!assetsReady || !ctx) return;
    renderFrame();
  }

  function loop(ts) {
    if (gameState !== 'playing' && gameState !== 'crashing') return;
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;
    update(dt);
    if (gameState === 'playing' || gameState === 'crashing') {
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
          <button type="button" class="btn btn-primary btn-xs" onclick="DarBabyRunner.openAccessSheet()">👥 صلاحية التجربة</button>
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

            <div class="br-magnet-bar" id="brMagnetBarWrap">
              <span>🧲 الخشخاشة السحرية!</span>
              <div class="br-magnet-track"><div class="br-magnet-fill" id="brMagnetFill"></div></div>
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
                <span>👆 سحب فوري ↔️⬆️⬇️</span>
                <span>⬇️ زحف تحت الطاولة</span>
                <span>🧲 خشخاشة مغناطيس</span>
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
              <img id="brGoHeroImg" src="${assetUrl('portrait_abdulrahman')}" alt="البطل" style="width:70px;height:70px;border-radius:50%;object-fit:cover;margin:0 auto;border:3px solid #F59E0B;" />
              <h3 class="br-title" id="brGoHeadline">بطل يا عبدالرحمن! 🔵</h3>
              <div class="br-rank-banner" id="brGoRankBanner">لقبك في الجولة: 👶 بطل الحبو</div>

              <div class="br-go-stats">
                <div class="br-go-box"><small>نقاطك</small><strong id="brGoScore">0</strong></div>
                <div class="br-go-box"><small>أفضل رقم لك</small><strong id="brGoBest">0</strong></div>
                <div class="br-go-box"><small>غنائم النونو</small><strong id="brGoLoot" style="font-size:12.5px;">👶0 🍼0 🧷0</strong></div>
              </div>

              <div class="br-ladder">
                <div class="br-ladder-head" style="justify-content:center;" id="brGoMilestoneSummary">🔥 جولة رائعة!</div>
              </div>

              <button type="button" class="br-btn-play" onclick="DarBabyRunner.startGame()">🔄 جولة ثانية فوراً!</button>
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
    isRunning,
    cleanup,
    render,
    mount,
    selectHero,
    togglePad,
    startGame,
    togglePause,
    showStartScreen,
    performAction
  };
})();
