/**
 * دار سَرَّة — Daily Challenges Engine («🔥 تحديات اليوم»)
 * Once-a-day family magnet games with Saudi-time daily seed, Daily Streak 🔥,
 * Preview Lock («قريباً» for members, open for Admin بسام to test),
 * and Admin Family Photo Album for Daily Jigsaw Puzzle!
 *
 * Games:
 * 1) بازل دار سَرَّة اليومي (3×3 Tap-to-Swap Jigsaw + Admin Family Photos + Built-in Saudi Art)
 * 2) روابط الدار (Arabic 4×4 Connections — 16 words -> 4 categories, 4 mistakes)
 * 3) تحدي الـ 60 ثانية اليومي (3 curated daily questions, 1 attempt/day)
 * 4) ذاكرة اليوم (12 cards seeded daily, fewest flips + fastest time)
 */
window.DarDailyGames = (function () {
  let puzzleSelected = -1;
  let puzzlePeeking = false;
  let puzzleTimer = null;

  let sprintTimer = null;
  let memLock = false;
  let memTimer = null;

  // Unified Admin Photo Library Sheet UI state
  let libTab = 'puzzle';        // 'puzzle' | 'memory' | 'upload'
  let libDate = '';             // YYYY-MM-DD (defaults to Saudi today)
  let libFilter = 'all';        // 'all' | 'new'
  let libMemDraft = [];         // Selected up to 6 photo IDs for Memory
  let libUploadBusy = false;

  // ================= Saudi Date & Deterministic Seeded PRNG =================
  function getDateKeyOffset(offsetDays = 0) {
    if (window.DarAPI && DarAPI.getSaudiDateKey) return DarAPI.getSaudiDateKey(offsetDays);
    return new Date(Date.now() + (3 * 3600000) + offsetDays * 86400000).toISOString().slice(0, 10);
  }

  function getTodayKey() {
    return getDateKeyOffset(0);
  }

  function getTomorrowKey() {
    return getDateKeyOffset(1);
  }

  function getYesterdayKey() {
    return getDateKeyOffset(-1);
  }

  function getTwoDaysAgoKey() {
    return getDateKeyOffset(-2);
  }

  let activeCatchupGame = '';

  function isCatchupActive(gameId) {
    return Boolean(gameId && activeCatchupGame === gameId);
  }

  function getActivePlayDateKey(gameId) {
    return isCatchupActive(gameId) ? getYesterdayKey() : getTodayKey();
  }

  function hashSeed(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function makeRng(seedStr) {
    let s = hashSeed(seedStr) || 123456789;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function seededShuffle(arr, seedStr) {
    const out = arr.slice();
    const rng = makeRng(seedStr);
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  function dayIndex(dateKeyOverride = '') {
    const k = String(dateKeyOverride || '').trim() || getTodayKey();
    const parts = k.split('-').map(Number);
    return Math.floor(Date.UTC(parts[0], parts[1] - 1, parts[2]) / 86400000);
  }

  // ================= Preview Lock & Daily Streak =================
  function isPublicLive() {
    return DarState.getSetting('حالة_التحديات_اليومية', 'preview') === 'live';
  }

  function canAccessDaily() {
    return isPublicLive() || DarState.isAdmin();
  }

  function userKeyPrefix() {
    const u = DarState.state.currentUser ? DarState.state.currentUser.name : 'guest';
    return `darDaily_${u}`;
  }

  const DAILY_GAME_IDS = ['wordle', 'puzzle', 'connections', 'sprint', 'memory'];
  const CATCHUP_MIN_STREAK = 7;
  const CATCHUP_COOLDOWN_DAYS = 7;

  function dateDiffDays(d1, d2) {
    if (!d1 || !d2) return 999;
    const p1 = String(d1).split('-').map(Number);
    const p2 = String(d2).split('-').map(Number);
    if (p1.length !== 3 || p2.length !== 3) return 999;
    return Math.round((Date.UTC(p2[0], p2[1] - 1, p2[2]) - Date.UTC(p1[0], p1[1] - 1, p1[2])) / 86400000);
  }

  function pickRawNewerRecord(a, b) {
    const clean = (r) => ({
      streak: Number(r && r.streak || 0),
      best: Number(r && r.best || 0),
      lastDate: String((r && r.lastDate) || '')
    });
    const na = clean(a);
    const nb = clean(b);
    if (nb.lastDate > na.lastDate) return nb;
    if (na.lastDate > nb.lastDate) return na;
    return {
      streak: Math.max(na.streak, nb.streak),
      best: Math.max(na.best, nb.best),
      lastDate: na.lastDate || nb.lastDate
    };
  }

  function getRawMergedStreaks() {
    const today = getTodayKey();
    let localObj = null;
    try {
      const raw = localStorage.getItem(`${userKeyPrefix()}_streak`);
      if (raw) localObj = JSON.parse(raw);
    } catch (e) {}
    const remoteObj = (window.DarAPI && DarAPI.getMemberStreaks) ? DarAPI.getMemberStreaks() : null;
    const overall = pickRawNewerRecord(localObj, remoteObj);
    const games = {};
    DAILY_GAME_IDS.forEach(gid => {
      const locG = (localObj && localObj.games && localObj.games[gid])
        || (localObj && localObj.doneDate === today && localObj.doneToday && localObj.doneToday[gid] ? { streak: 1, best: 1, lastDate: today } : null);
      const remG = remoteObj && remoteObj.games && remoteObj.games[gid];
      games[gid] = pickRawNewerRecord(locG, remG);
    });
    const locUsed = String((localObj && localObj.catchupUsedDate) || '');
    const remUsed = String((remoteObj && remoteObj.catchupUsedDate) || '');
    const catchupUsedDate = remUsed > locUsed ? remUsed : locUsed;
    return {
      streak: overall.streak,
      best: overall.best,
      lastDate: overall.lastDate,
      catchupUsedDate,
      games
    };
  }

  function getCatchupEligibility(gameId) {
    const today = getTodayKey();
    const yest = getYesterdayKey();
    const twoDaysAgo = getTwoDaysAgoKey();
    const raw = getRawMergedStreaks();
    const g = (raw.games && raw.games[gameId]) || { streak: 0, best: 0, lastDate: '' };
    const prevStreak = Number(g.streak || 0);
    const usedDate = raw.catchupUsedDate || '';
    const daysSinceUsed = usedDate ? dateDiffDays(usedDate, today) : 999;
    const cooldownDaysLeft = daysSinceUsed < CATCHUP_COOLDOWN_DAYS ? (CATCHUP_COOLDOWN_DAYS - daysSinceUsed) : 0;
    const doneYesterdayInCloud = Boolean(window.DarAPI && DarAPI.hasCompletedDailyInCloud && DarAPI.hasCompletedDailyInCloud(gameId, '', yest));
    const eligible = Boolean(
      g.lastDate === twoDaysAgo &&
      prevStreak >= CATCHUP_MIN_STREAK &&
      cooldownDaysLeft === 0 &&
      !doneYesterdayInCloud
    );
    return {
      eligible,
      prevStreak,
      yest,
      twoDaysAgo,
      cooldownDaysLeft,
      usedDate
    };
  }

  function startCatchupMode(gameId) {
    if (!gameId) return;
    const elig = getCatchupEligibility(gameId);
    if (!elig.eligible) {
      DarUI.toast('درع التعويض غير متاح لهذه اللعبة حالياً');
      return;
    }
    clearDailyTimers();
    activeCatchupGame = gameId;
    DarUI.playSound('point');
    DarUI.toast(`⏳ فُتحت جولة أمس (${elig.yest}) — أنجزها لرفع ستريكك إلى ${elig.prevStreak + 1} ثم العب جولة اليوم! 🔥`);
    if (window.DarViews && DarViews.Games) DarViews.Games.render();
  }

  function exitCatchupMode() {
    clearDailyTimers();
    activeCatchupGame = '';
    if (window.DarViews && DarViews.Games) DarViews.Games.render();
  }

  function renderCatchupBannerHtml(gameId) {
    if (isCatchupActive(gameId)) {
      const elig = getCatchupEligibility(gameId);
      const yest = getYesterdayKey();
      return `
        <div class="card card-compact" style="background:linear-gradient(135deg,#FEF3C7 0%,#FFFBEB 100%);border:1.5px solid #F59E0B;margin-bottom:10px;">
          <div class="row-between" style="gap:8px;flex-wrap:wrap;">
            <div style="min-width:0;flex:1;">
              <div class="font-extrabold text-sm" style="color:#92400E;">🛡️ وضع درع التعويض — جولة أمس (${yest})</div>
              <div class="text-xs" style="color:#B45309;margin-top:2px;">أكمل هذه الجولة لرفع ستريكك من <strong>${elig.prevStreak}</strong> إلى <strong>${elig.prevStreak + 1}</strong>، ثم تنفتح لك جولة اليوم تلقائياً!</div>
            </div>
            <button type="button" class="btn btn-soft btn-xs" onclick="DarDailyGames.exitCatchupMode()">إلغاء</button>
          </div>
        </div>
      `;
    }
    const elig = getCatchupEligibility(gameId);
    if (!elig.eligible) return '';
    return `
      <div class="card card-compact stack-sm" style="background:linear-gradient(135deg,#FFFBEB 0%,#FEF3C7 100%);border:1.5px solid #F59E0B;margin-bottom:10px;text-align:center;">
        <div class="font-extrabold text-sm" style="color:#92400E;">
          🛡️ درع التعويض جاهز! فاتك أمس فقط وستريكك (${elig.prevStreak} أيام) محمي
        </div>
        <p class="text-xs" style="margin:0;color:#78350F;line-height:1.6;">
          بما إنك وصلت <strong>${elig.prevStreak} أيام متتالية</strong>، لك فرصة أسبوعية تلعب فيها <strong>جولة أمس (${elig.yest})</strong> بمجهودك لترفع ستريكك إلى <strong>${elig.prevStreak + 1}</strong> ثم تلعب جولة اليوم لتصل إلى <strong>${elig.prevStreak + 2}</strong> بدون أي تأخير! 🔥
        </p>
        <button type="button" class="btn btn-gold btn-sm btn-block" style="font-weight:800;" onclick="DarDailyGames.startCatchupMode('${DarState.esc(gameId)}')">
          ⏳ العب جولة أمس الفائتة (${elig.yest}) الآن
        </button>
      </div>
    `;
  }

  function normalizeStreakRecord(rec, today, yest, catchupEligible = false) {
    const twoDaysAgo = getTwoDaysAgoKey();
    const base = {
      streak: Number(rec && rec.streak || 0),
      best: Number(rec && rec.best || 0),
      lastDate: String((rec && rec.lastDate) || '')
    };
    if (base.lastDate && base.lastDate !== today && base.lastDate !== yest) {
      if (!(catchupEligible && base.lastDate === twoDaysAgo && base.streak >= CATCHUP_MIN_STREAK)) {
        base.streak = 0;
      }
    }
    if (base.streak > base.best) base.best = base.streak;
    return base;
  }

  function getStreakInfo() {
    const today = getTodayKey();
    const yest = getYesterdayKey();
    const raw = getRawMergedStreaks();
    const overall = normalizeStreakRecord(raw, today, yest, false);
    const games = {};
    const doneToday = {};
    DAILY_GAME_IDS.forEach(gid => {
      const elig = getCatchupEligibility(gid);
      const merged = normalizeStreakRecord(raw.games[gid], today, yest, elig.eligible);
      merged.catchupEligible = elig.eligible;
      games[gid] = merged;
      if (merged.lastDate === today) doneToday[gid] = true;
    });

    return {
      streak: overall.streak,
      best: overall.best,
      lastDate: overall.lastDate,
      catchupUsedDate: raw.catchupUsedDate || '',
      doneDate: today,
      doneToday,
      games
    };
  }

  function getGameStreak(gameId) {
    const info = getStreakInfo();
    const today = getTodayKey();
    const g = (info.games && info.games[gameId]) || { streak: 0, best: 0, lastDate: '' };
    const doneToday = g.lastDate === today;
    return {
      streak: Number(g.streak || 0),
      best: Number(g.best || 0),
      doneToday,
      catchupEligible: Boolean(g.catchupEligible),
      atRisk: Number(g.streak || 0) > 0 && !doneToday
    };
  }

  function markDailyDone(gameId, opts = {}) {
    const today = getTodayKey();
    const yest = getYesterdayKey();
    const twoDaysAgo = getTwoDaysAgoKey();
    const isCatchup = Boolean((opts && opts.isCatchup) || activeCatchupGame === gameId);
    const raw = getRawMergedStreaks();

    if (isCatchup) {
      // Yesterday catch-up completion: bridge gameId from twoDaysAgo -> yest (+1) and record weekly shield usage
      raw.games = raw.games || {};
      const prevG = raw.games[gameId] || { streak: 0, best: 0, lastDate: '' };
      let nextGameStreak = Number(prevG.streak || 0);
      if (prevG.lastDate === twoDaysAgo && nextGameStreak >= CATCHUP_MIN_STREAK) {
        nextGameStreak += 1;
        raw.games[gameId] = {
          streak: nextGameStreak,
          best: Math.max(Number(prevG.best || 0), nextGameStreak),
          lastDate: yest
        };
      }
      if (raw.lastDate === twoDaysAgo && Number(raw.streak || 0) >= CATCHUP_MIN_STREAK) {
        raw.streak = Number(raw.streak || 0) + 1;
        raw.lastDate = yest;
        if (raw.streak > raw.best) raw.best = raw.streak;
      }
      raw.catchupUsedDate = today;
      activeCatchupGame = '';

      const savePayload = {
        streak: raw.streak,
        best: raw.best,
        lastDate: raw.lastDate,
        catchupUsedDate: raw.catchupUsedDate,
        games: raw.games
      };
      try {
        const localSave = Object.assign({ doneDate: today, doneToday: {} }, savePayload);
        DAILY_GAME_IDS.forEach(gid => {
          if (raw.games[gid] && raw.games[gid].lastDate === today) localSave.doneToday[gid] = true;
        });
        localStorage.setItem(`${userKeyPrefix()}_streak`, JSON.stringify(localSave));
      } catch (e) {}
      if (window.DarAPI && DarAPI.saveMemberStreaks) {
        DarAPI.saveMemberStreaks(savePayload).catch(() => {});
      }
      DarUI.toast(`🛡️ كفو! أنقذت ستريكك (${nextGameStreak} أيام 🔥) — والآن العب جولة اليوم لتصل إلى ${nextGameStreak + 1}!`);
      return getStreakInfo();
    }

    const info = getStreakInfo();

    // 1) Update overall streak
    if (info.lastDate !== today) {
      info.streak = (info.lastDate === yest ? info.streak : 0) + 1;
      info.lastDate = today;
      if (info.streak > info.best) info.best = info.streak;
    }

    // 2) Update individual per-game streak!
    info.games = info.games || {};
    const prevG = info.games[gameId] || { streak: 0, best: 0, lastDate: '' };
    if (prevG.lastDate !== today) {
      const nextStreak = (prevG.lastDate === yest ? prevG.streak : 0) + 1;
      info.games[gameId] = {
        streak: nextStreak,
        best: Math.max(Number(prevG.best || 0), nextStreak),
        lastDate: today
      };
    }

    info.doneDate = today;
    info.doneToday = Object.assign({}, info.doneToday || {}, { [gameId]: true });

    const cleanGames = {};
    DAILY_GAME_IDS.forEach(gid => {
      const g = info.games[gid] || { streak: 0, best: 0, lastDate: '' };
      cleanGames[gid] = { streak: Number(g.streak || 0), best: Number(g.best || 0), lastDate: String(g.lastDate || '') };
    });

    const savePayload = {
      streak: info.streak,
      best: info.best,
      lastDate: info.lastDate,
      catchupUsedDate: raw.catchupUsedDate || info.catchupUsedDate || '',
      games: cleanGames
    };

    try { localStorage.setItem(`${userKeyPrefix()}_streak`, JSON.stringify(Object.assign({}, info, savePayload))); } catch (e) {}
    if (window.DarAPI && DarAPI.saveMemberStreaks) {
      DarAPI.saveMemberStreaks(savePayload).catch(() => {});
    }
    return info;
  }

  function clearDailyTimers() {
    if (puzzleTimer) { clearInterval(puzzleTimer); puzzleTimer = null; }
    if (sprintTimer) { clearInterval(sprintTimer); sprintTimer = null; }
    if (memTimer) { clearInterval(memTimer); memTimer = null; }
  }

  function resetTodayForAdminTest(gameId) {
    if (!DarState.isAdmin()) return;
    try {
      localStorage.removeItem(`${userKeyPrefix()}_${gameId}_${getTodayKey()}`);
      const info = getStreakInfo();
      if (info.doneToday) delete info.doneToday[gameId];
      if (info.games && info.games[gameId] && info.games[gameId].lastDate === getTodayKey()) {
        info.games[gameId].lastDate = '';
        info.games[gameId].streak = Math.max(0, info.games[gameId].streak - 1);
      }
      localStorage.setItem(`${userKeyPrefix()}_streak`, JSON.stringify(info));
    } catch (e) {}
    puzzleSelected = -1;
    puzzlePeeking = false;
    memLock = false;
    clearDailyTimers();
    DarUI.toast('تمت إعادة الجولة للتجربة ✓');
    if (window.DarViews && DarViews.Games) DarViews.Games.render();
  }

  // ================= Unified Family Photo Library & Date Schedule (v26) =================
  const ALBUM_SETTING_KEY = 'ألبوم_صور_العائلة';
  const LEGACY_ALBUM_KEY = 'صور_بازل_اليوم';
  const SCHEDULE_SETTING_KEY = 'جدول_صور_الألعاب';

  function getUnifiedPhotoAlbum() {
    try {
      const raw = DarState.getSetting(ALBUM_SETTING_KEY, '');
      if (raw) {
        const list = JSON.parse(raw);
        if (Array.isArray(list)) return list.filter(x => x && x.id && x.url);
      }
      // Graceful migration read from legacy key (never auto-displays!)
      const legacyRaw = DarState.getSetting(LEGACY_ALBUM_KEY, '');
      if (legacyRaw) {
        const legacy = JSON.parse(legacyRaw);
        if (Array.isArray(legacy)) {
          return legacy
            .filter(x => x && x.id && x.url)
            .map(x => ({
              id: String(x.id),
              title: String(x.title || '').trim(),
              url: String(x.url),
              uploadedAt: x.uploadedAt || ''
            }));
        }
      }
    } catch (e) {}
    return [];
  }

  function getGamePhotoSchedule() {
    try {
      const raw = DarState.getSetting(SCHEDULE_SETTING_KEY, '');
      const parsed = raw ? JSON.parse(raw) : {};
      return {
        puzzle: (parsed && parsed.puzzle && typeof parsed.puzzle === 'object') ? parsed.puzzle : {},
        memory: (parsed && parsed.memory && typeof parsed.memory === 'object') ? parsed.memory : {}
      };
    } catch (e) {
      return { puzzle: {}, memory: {} };
    }
  }

  async function saveUnifiedAlbumAndSchedule(album, schedule) {
    const payload = {};
    if (album !== undefined) payload[ALBUM_SETTING_KEY] = JSON.stringify(album);
    if (schedule !== undefined) payload[SCHEDULE_SETTING_KEY] = JSON.stringify(schedule);
    await DarAPI.saveSettings(payload);
  }

  function getPhotoUsageInfo(photoId, schedule = null) {
    const sch = schedule || getGamePhotoSchedule();
    const today = getTodayKey();
    const puzzleDates = [];
    const memoryDates = [];
    Object.entries(sch.puzzle || {}).forEach(([d, pid]) => {
      if (pid === photoId) puzzleDates.push(d);
    });
    Object.entries(sch.memory || {}).forEach(([d, ids]) => {
      if (Array.isArray(ids) && ids.includes(photoId)) memoryDates.push(d);
    });
    puzzleDates.sort();
    memoryDates.sort();

    const allDates = Array.from(new Set(puzzleDates.concat(memoryDates))).sort();
    const pastDates = allDates.filter(d => d < today);
    const futureDates = allDates.filter(d => d > today);
    const isPuzzleToday = sch.puzzle && sch.puzzle[today] === photoId;
    const isMemoryToday = Array.isArray(sch.memory && sch.memory[today]) && sch.memory[today].includes(photoId);

    return {
      isNew: allDates.length === 0,
      isPuzzleToday,
      isMemoryToday,
      puzzleDates,
      memoryDates,
      pastDates,
      futureDates,
      lastShownDate: pastDates.length ? pastDates[pastDates.length - 1] : ''
    };
  }

  function compressSquareImage(file, size = 720, quality = 0.82) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          const minSide = Math.min(img.width, img.height);
          const sx = Math.floor((img.width - minSide) / 2);
          const sy = Math.floor((img.height - minSide) / 2);
          const outDim = Math.min(size, minSide);
          const canvas = document.createElement('canvas');
          canvas.width = outDim;
          canvas.height = outDim;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, outDim, outDim);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  // ================= 1) بازل دار سَرَّة اليومي (Daily Jigsaw + Explicit Family Photo Schedule) =================
  function makeSvgArt(bg1, bg2, accent, title, emoji, sub) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 360">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${bg1}"/>
          <stop offset="100%" stop-color="${bg2}"/>
        </linearGradient>
      </defs>
      <rect width="360" height="360" fill="url(#g)"/>
      <circle cx="290" cy="75" r="105" fill="${accent}" opacity="0.18"/>
      <circle cx="65" cy="295" r="120" fill="${accent}" opacity="0.14"/>
      <circle cx="110" cy="90" r="55" fill="#FFFFFF" opacity="0.06"/>
      <path d="M0,255 C90,215 190,295 360,235 L360,360 L0,360 Z" fill="${accent}" opacity="0.22"/>
      <path d="M0,120 C110,165 230,75 360,130 L360,0 L0,0 Z" fill="#FFFFFF" opacity="0.06"/>
      <text x="180" y="168" font-size="96" text-anchor="middle" dominant-baseline="middle">${emoji}</text>
      <text x="180" y="252" font-family="sans-serif" font-size="28" font-weight="800" fill="#FFFFFF" text-anchor="middle">${title}</text>
      <text x="180" y="288" font-family="sans-serif" font-size="16" font-weight="600" fill="${accent}" text-anchor="middle">${sub}</text>
    </svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  const BUILTIN_PUZZLES = [
    { id: 'b1', title: 'القهوة السعودية والتمر', url: makeSvgArt('#001F5E', '#0055A4', '#FCD34D', 'القهوة السعودية', '☕', 'كرم وضيافة دار سَرَّة') },
    { id: 'b2', title: 'بوابة الدرعية التاريخية', url: makeSvgArt('#451A03', '#92400E', '#FDE68A', 'الدرعية العريقة', '🏰', 'أصالة وتاريخ المملكة') },
    { id: 'b3', title: 'نخيل الخير والبركة', url: makeSvgArt('#064E3B', '#047857', '#6EE7B7', 'نخيل الخير', '🌴', 'رمز العطاء والبركة') },
    { id: 'b4', title: 'هلال الخير والسكينة', url: makeSvgArt('#0F172A', '#1E3A8A', '#FCD34D', 'ليالي الدار', '🌙', 'جمعتنا على الخير') },
    { id: 'b5', title: 'سفينة الصحراء الأصيلة', url: makeSvgArt('#78350F', '#B45309', '#FEF3C7', 'أصالة الصحراء', '🐪', 'فخر التراث السعودي') },
    { id: 'b6', title: 'صقر العز والشموخ', url: makeSvgArt('#00143D', '#0066CC', '#00FF86', 'صقر العز', '🦅', 'همة حتى القمة') },
    { id: 'b7', title: 'ورد الطائف العطر', url: makeSvgArt('#831843', '#BE185D', '#FBCFE8', 'ورد الطائف', '🌹', 'عبق وجمال') }
  ];

  // STRICT RULE: Never auto-pick from Admin album! Only display a family photo if explicitly scheduled for todayKey.
  function getTodayPuzzleItem(dateKey = null) {
    const dk = dateKey || getTodayKey();
    const schedule = getGamePhotoSchedule();
    const chosenId = schedule.puzzle && schedule.puzzle[dk];
    if (chosenId) {
      const album = getUnifiedPhotoAlbum();
      const found = album.find(x => x.id === chosenId && x.url);
      if (found) {
        return {
          id: found.id,
          title: found.title || 'صورة من ذكريات دار سَرَّة',
          url: found.url,
          isFamily: true
        };
      }
    }
    const parts = dk.split('-').map(Number);
    const idx = Math.floor(Date.UTC(parts[0], parts[1] - 1, parts[2]) / 86400000);
    const fallback = BUILTIN_PUZZLES[Math.abs(idx) % BUILTIN_PUZZLES.length];
    return Object.assign({}, fallback, { isFamily: false });
  }

  function loadPuzzleState() {
    const playDate = getActivePlayDateKey('puzzle');
    const key = `${userKeyPrefix()}_puzzle_${playDate}`;
    const item = getTodayPuzzleItem(playDate);
    try {
      const saved = JSON.parse(localStorage.getItem(key) || 'null');
      if (saved && saved.puzzleId === item.id && Array.isArray(saved.order) && saved.order.length === 9) {
        return saved;
      }
    } catch (e) {}

    let order = seededShuffle([0, 1, 2, 3, 4, 5, 6, 7, 8], `puzzle_${playDate}_${item.id}`);
    if (order.every((v, i) => v === i)) {
      [order[0], order[8]] = [order[8], order[0]];
    }
    const init = { puzzleId: item.id, order, moves: 0, seconds: 0, startedAtMs: 0, status: 'playing', started: false };
    try { localStorage.setItem(key, JSON.stringify(init)); } catch (e) {}
    return init;
  }

  function savePuzzleState(st) {
    const playDate = getActivePlayDateKey('puzzle');
    try { localStorage.setItem(`${userKeyPrefix()}_puzzle_${playDate}`, JSON.stringify(st)); } catch (e) {}
  }

  function getLivePuzzleSeconds(st) {
    if (!st) return 0;
    if (st.status === 'won') return Math.max(0, Number(st.seconds || 0));
    if (st.started && st.startedAtMs) {
      return Math.max(0, Math.floor((Date.now() - Number(st.startedAtMs)) / 1000));
    }
    return Math.max(0, Number(st.seconds || 0));
  }

  function startPuzzleClockIfNeeded() {
    if (puzzleTimer) clearInterval(puzzleTimer);
    const st = loadPuzzleState();
    if (st.status !== 'playing' || !st.started) return;
    if (!st.startedAtMs) {
      st.startedAtMs = Date.now() - (Number(st.seconds || 0) * 1000);
      savePuzzleState(st);
    }
    const updateDom = () => {
      const cur = loadPuzzleState();
      if (cur.status !== 'playing') { clearInterval(puzzleTimer); puzzleTimer = null; return; }
      const sec = getLivePuzzleSeconds(cur);
      const el = document.getElementById('dailyPuzzleTimer');
      if (el) el.textContent = formatSec(sec);
    };
    updateDom();
    puzzleTimer = setInterval(updateDom, 250);
  }

  function formatSec(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function getCloudDoneShareInfo(gameId, title) {
    const gameNameMap = {
      puzzle: 'بازل اليوم',
      connections: 'روابط الدار',
      sprint: 'تحدي 60 ثانية',
      memory: 'ذاكرة اليوم'
    };
    const gName = gameNameMap[gameId] || '';
    const me = DarState.state.currentUser ? DarState.state.currentUser.name : '';
    const today = getTodayKey();
    const list = (DarState.state.data && DarState.state.data.gameScores) || [];
    const mine = gName && me ? list.filter(s => {
      if (!s || s.gameName !== gName || s.memberName !== me) return false;
      const d = String(s.details || '');
      if (d.includes(today)) return true;
      const created = String(s.createdAt || '');
      if (!created) return false;
      try {
        return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date(created)) === today;
      } catch (e) {
        return created.slice(0, 10) === today;
      }
    }).sort((a, b) => Number(b.score || 0) - Number(a.score || 0)) : [];
    const score = mine.length ? DarState.num(mine[0].score) : 0;
    return { gName, score, title };
  }

  function shareCloudDoneWhatsapp(gameId, title) {
    const info = getCloudDoneShareInfo(gameId, title);
    const scoreLine = info.score > 0 ? `النتيجة: ${info.score} نقطة 🏆` : 'أتممت تحدي اليوم بنجاح ✅';
    const msg = `${info.title} — دار سَرَّة 🌿\n${scoreLine}\nتحدّني اليوم:\n${window.DAR_CONFIG.APP_URL}`;
    DarUI.openWhatsappShare(msg);
  }

  function renderCloudDoneIfLocked(gameId, title) {
    if (DarState.isAdmin() || isCatchupActive(gameId)) return '';
    if (!(window.DarAPI && DarAPI.hasCompletedDailyInCloud && DarAPI.hasCompletedDailyInCloud(gameId))) return '';
    const info = getCloudDoneShareInfo(gameId, title);
    return `
      ${renderCatchupBannerHtml(gameId)}
      <div class="card stack-md" style="text-align:center;">
        <div style="font-size:44px;">✅</div>
        <h3 style="margin:0;font-size:18px;font-weight:800;color:var(--se-navy-900);">${DarState.esc(title)}</h3>
        ${info.score > 0 ? `<div><span class="badge badge-gold">🏆 نتيجتك اليوم: ${info.score} نقطة</span></div>` : ''}
        <div class="card card-compact stack-sm" style="background:var(--success-100);border-color:#A7F3D0;">
          <p class="font-bold text-sm" style="margin:0;color:var(--success-700);">
            أتممت تحدي اليوم بالفعل وسُجّلت نقاطك وحُسب ستريكك — نراك غداً الساعة 12:00 ص! 🔥
          </p>
          <button type="button" class="btn btn-whatsapp btn-sm btn-block" onclick="DarDailyGames.shareCloudDoneWhatsapp('${DarState.esc(gameId)}', '${DarState.esc(title)}')">
            ${DarIcons.get('whatsapp', 15)} شارك نتيجتك في قروب العائلة
          </button>
        </div>
      </div>
    `;
  }

  function renderPuzzle() {
    const playDate = getActivePlayDateKey('puzzle');
    const isCatchup = isCatchupActive('puzzle');
    const item = getTodayPuzzleItem(playDate);
    const st = loadPuzzleState();
    const isAdmin = DarState.isAdmin();
    const solved = st.status === 'won';
    if (!solved && !isCatchup) {
      const lockedHtml = renderCloudDoneIfLocked('puzzle', '🧩 بازل دار سَرَّة اليومي');
      if (lockedHtml) return lockedHtml;
    }
    const albumCount = getUnifiedPhotoAlbum().length;

    const tilesHtml = st.order.map((origIdx, slotIdx) => {
      const col = origIdx % 3;
      const row = Math.floor(origIdx / 3);
      const isRight = origIdx === slotIdx;
      const isSel = puzzleSelected === slotIdx;
      return `
        <button type="button"
          class="puzzle-tile ${isSel ? 'selected' : ''} ${isRight && !solved ? 'right-spot' : ''}"
          style="background-image:url('${DarState.esc(item.url)}');background-position:${col * 50}% ${row * 50}%;"
          onclick="DarDailyGames.tapPuzzleTile(${slotIdx})"
          aria-label="قطعة ${slotIdx + 1}">
          ${isRight && !solved ? '<span class="puzzle-check-dot">✓</span>' : ''}
        </button>
      `;
    }).join('');

    return `
      ${renderCatchupBannerHtml('puzzle')}
      <div class="card stack-md">
        <div class="row-between">
          <div>
            <h3 style="margin:0;font-size:17.5px;font-weight:800;color:var(--se-navy-900);">🧩 بازل دار سَرَّة اليومي</h3>
            <p class="text-xs text-muted" style="margin:2px 0 0;">المس قطعتين لتبديل مكانهما حتى تكتمل صورة اليوم</p>
          </div>
          <span class="badge ${isCatchup ? 'badge-warning' : 'badge-gold'}" style="white-space:nowrap;flex-shrink:0;">${isCatchup ? `⏳ أمس ${playDate}` : playDate}</span>
        </div>

        ${item.isFamily ? `
          <div class="family-edition-pill">📸 صورة عائلية خاصة اليوم — ركّبها واكتشفها!</div>
        ` : ''}

        <div class="row-between" style="background:var(--bg-subtle);padding:9px 12px;border-radius:12px;">
          <span class="text-xs font-bold" style="color:var(--se-navy-900);">الحركات: <strong>${st.moves}</strong></span>
          <span class="text-xs font-bold" style="color:var(--se-blue-600);">⏱ <strong id="dailyPuzzleTimer">${formatSec(getLivePuzzleSeconds(st))}</strong></span>
          <button type="button" class="btn btn-soft btn-xs" onclick="DarDailyGames.peekPuzzle()" ${solved ? 'disabled' : ''}>👁️ معاينة</button>
        </div>

        ${solved || puzzlePeeking ? `
          <div class="puzzle-reveal-box">
            <img src="${DarState.esc(item.url)}" alt="${DarState.esc(item.title)}" class="puzzle-reveal-img" />
            ${solved ? `<div class="puzzle-reveal-caption">🎉 ${DarState.esc(item.title || 'صورة اليوم')}</div>` : '<div class="puzzle-reveal-caption">👁️ معاينة سريعة...</div>'}
          </div>
        ` : `
          <div class="puzzle-grid-3x3">${tilesHtml}</div>
        `}

        ${solved ? `
          <div class="card card-compact stack-sm" style="text-align:center;background:var(--success-100);border-color:#A7F3D0;">
            <p class="font-bold text-sm" style="margin:0;color:var(--success-700);">
              كفو! ركّبت صورة اليوم في ${st.moves} حركة و${formatSec(st.seconds)} 🏆
            </p>
            <button class="btn btn-whatsapp btn-sm btn-block" onclick="DarDailyGames.sharePuzzleWhatsapp()">
              ${DarIcons.get('whatsapp', 15)} شارك نتيجتك في قروب العائلة (بدون حرق!)
            </button>
          </div>
        ` : ''}

        ${isAdmin ? `
          <div style="display:flex;gap:8px;flex-wrap:wrap;padding-top:6px;border-top:1px dashed var(--border-strong);">
            <button class="btn btn-primary btn-xs" style="flex:1;" onclick="DarDailyGames.openPhotoLibrarySheet('puzzle')">
              📸 مكتبة صور الألعاب (${albumCount})
            </button>
            <button class="btn btn-soft btn-xs" onclick="DarDailyGames.resetTodayForAdminTest('puzzle')">
              ↺ إعادة للتجربة
            </button>
          </div>
        ` : ''}
      </div>
    `;
  }

  async function tapPuzzleTile(slotIdx) {
    const st = loadPuzzleState();
    if (st.status === 'won' || puzzlePeeking) return;
    if (!st.started) {
      st.started = true;
      st.startedAtMs = Date.now();
      savePuzzleState(st);
      startPuzzleClockIfNeeded();
    } else if (!st.startedAtMs) {
      st.startedAtMs = Date.now() - (Number(st.seconds || 0) * 1000);
    }
    if (puzzleSelected === -1) {
      puzzleSelected = slotIdx;
      DarUI.playSound('point');
      DarViews.Games.render();
      return;
    }
    if (puzzleSelected === slotIdx) {
      puzzleSelected = -1;
      DarViews.Games.render();
      return;
    }
    [st.order[puzzleSelected], st.order[slotIdx]] = [st.order[slotIdx], st.order[puzzleSelected]];
    st.moves += 1;
    puzzleSelected = -1;

    if (st.order.every((v, i) => v === i)) {
      const wasCatchup = isCatchupActive('puzzle');
      const playDate = getActivePlayDateKey('puzzle');
      st.status = 'won';
      st.seconds = st.startedAtMs
        ? Math.max(1, Math.round((Date.now() - Number(st.startedAtMs)) / 1000))
        : Math.max(1, Number(st.seconds || 1));
      clearDailyTimers();
      const score = Math.max(150, 1000 - st.moves * 18 - st.seconds * 3);
      savePuzzleState(st);
      markDailyDone('puzzle', { isCatchup: wasCatchup });
      DarUI.celebrate();
      DarAPI.saveGameScore('بازل اليوم', score, `${st.moves} حركة • ${formatSec(st.seconds)}`, wasCatchup ? { dateOverride: playDate } : {})
        .then(() => {
          if (window.DarViews && DarViews.Games) DarViews.Games.render();
          if (window.DarApp && DarApp.refreshData) DarApp.refreshData(false);
        })
        .catch(() => {});
    } else {
      st.seconds = getLivePuzzleSeconds(st);
      savePuzzleState(st);
      DarUI.playSound('point');
    }
    DarViews.Games.render();
  }

  function peekPuzzle() {
    puzzlePeeking = true;
    DarViews.Games.render();
    setTimeout(() => {
      puzzlePeeking = false;
      DarViews.Games.render();
    }, 1800);
  }

  function sharePuzzleWhatsapp() {
    const st = loadPuzzleState();
    const streak = getStreakInfo().streak;
    const msg = `🧩 بازل دار سَرَّة اليومي (${getTodayKey()})\n✅ ركّبت صورة اليوم!\n• الحركات: ${st.moves} حركة\n• الوقت: ${formatSec(st.seconds)}\n🔥 سلسلة التزامي: ${streak} ${streak === 1 ? 'يوم' : 'أيام'}\nتحدّوني في دار سَرَّة:\n${window.DAR_CONFIG.APP_URL}`;
    DarUI.openWhatsappShare(msg);
  }

  // ================= Unified Admin Family Photo Library Sheet (Puzzle + Memory + Scheduling) =================
  function syncMemDraftForDate(dateKey) {
    const album = getUnifiedPhotoAlbum();
    const validIds = new Set(album.map(x => x.id));
    const sch = getGamePhotoSchedule();
    const existing = Array.isArray(sch.memory && sch.memory[dateKey]) ? sch.memory[dateKey] : [];
    libMemDraft = existing.filter(id => validIds.has(id)).slice(0, 6);
  }

  function openPhotoLibrarySheet(initialTab = 'puzzle', dateKey = '') {
    if (!DarState.canManageDailyPhotos()) return;
    libTab = ['puzzle', 'memory', 'upload'].includes(initialTab) ? initialTab : 'puzzle';
    libDate = dateKey || getTodayKey();
    syncMemDraftForDate(libDate);
    renderPhotoLibrarySheet();
  }

  function openPuzzleAlbumSheet() {
    openPhotoLibrarySheet('puzzle');
  }

  function formatDateBadgeAr(dk) {
    if (dk === getTodayKey()) return `اليوم (${dk})`;
    if (dk === getTomorrowKey()) return `غداً (${dk})`;
    return dk;
  }

  function renderPhotoLibrarySheet() {
    if (!DarState.canManageDailyPhotos()) return;
    const album = getUnifiedPhotoAlbum();
    const schedule = getGamePhotoSchedule();
    const today = getTodayKey();
    const tomorrow = getTomorrowKey();
    if (!libDate) libDate = today;

    const albumMap = new Map(album.map(p => [p.id, p]));
    const assignedPuzzleId = schedule.puzzle && schedule.puzzle[libDate];
    const assignedPuzzlePhoto = assignedPuzzleId ? albumMap.get(assignedPuzzleId) : null;
    const assignedMemIds = Array.isArray(schedule.memory && schedule.memory[libDate])
      ? schedule.memory[libDate].filter(id => albumMap.has(id))
      : [];
    const hasActiveMemForDate = assignedMemIds.length === 6;

    // Build upcoming scheduled summary (today and future)
    const upcomingDates = Array.from(new Set(
      Object.keys(schedule.puzzle || {}).concat(Object.keys(schedule.memory || {}))
    )).filter(d => d >= today).sort();

    const filteredAlbum = album.filter(p => {
      if (libFilter === 'new') return getPhotoUsageInfo(p.id, schedule).isNew;
      return true;
    });

    const newCount = album.filter(p => getPhotoUsageInfo(p.id, schedule).isNew).length;

    const dateBarHtml = libTab === 'upload' ? '' : `
      <div class="album-date-bar">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;width:100%;">
          <button type="button" class="btn ${libDate === today ? 'btn-primary' : 'btn-soft'} btn-xs" onclick="DarDailyGames.setLibDate('${today}')">اليوم</button>
          <button type="button" class="btn ${libDate === tomorrow ? 'btn-primary' : 'btn-soft'} btn-xs" onclick="DarDailyGames.setLibDate('${tomorrow}')">غداً</button>
          <input type="date" class="input album-date-input" value="${DarState.esc(libDate)}" min="${today}" onchange="DarDailyGames.setLibDate(this.value)" />
        </div>
        <div class="text-xs text-muted" style="margin-top:4px;">
          ⏰ ينتهي العرض تلقائياً الساعة 12:00 ص بتوقيت السعودية ويرجع لوضع النظام ما لم تختر لليوم التالي.
        </div>
      </div>
    `;

    let tabBodyHtml = '';

    if (libTab === 'upload') {
      tabBodyHtml = `
        <div class="card card-compact stack-md" style="background:var(--bg-subtle);">
          <div>
            <strong class="text-sm" style="color:var(--se-navy-900);">⬆️ رفع دفعة صور عائلية للألبوم الموحّد</strong>
            <p class="text-xs text-muted" style="margin:3px 0 0;line-height:1.6;">
              اختر صورة واحدة أو <strong>مجموعة صور دفعة واحدة</strong> من جوالك. تُحفظ في ألبومك الخاص فقط (مقصوصة بشكل مربع احترافي) <strong>ولا تظهر في أي لعبة إلا إذا اخترتها بنفسك ليوم محدد 🔒</strong>.
            </p>
          </div>
          <label class="album-upload-dropzone">
            <span style="font-size:30px;">📸</span>
            <strong class="text-sm" style="color:var(--se-navy-900);">${libUploadBusy ? 'جاري الرفع...' : 'اضغط لاختيار صورة أو عدة صور من جوالك'}</strong>
            <span class="text-xs text-muted">يدعم اختيار عدة صور معاً • تُجهّز تلقائياً للبازل والذاكرة</span>
            <input id="libMultiFileInput" type="file" accept="image/*" multiple class="hidden" ${libUploadBusy ? 'disabled' : ''} onchange="DarDailyGames.uploadAlbumPhotos(event)" />
          </label>
          <div id="libUploadProgress" class="hidden text-xs font-bold" style="text-align:center;color:var(--se-blue-600);padding:6px 10px;background:#EFF6FF;border-radius:10px;"></div>
        </div>
      `;
    } else {
      const statusBoxHtml = libTab === 'puzzle'
        ? (assignedPuzzlePhoto ? `
            <div class="album-status-card active">
              <img src="${DarState.esc(assignedPuzzlePhoto.url)}" alt="" class="album-status-thumb" />
              <div style="flex:1;min-width:0;">
                <div class="text-xs font-bold" style="color:var(--success-700);">⭐ بازل ${formatDateBadgeAr(libDate)}</div>
                <div class="text-sm font-bold" style="color:var(--se-navy-900);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${DarState.esc(assignedPuzzlePhoto.title || 'صورة من ذكريات دار سَرَّة')}</div>
                <div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap;">
                  <button type="button" class="btn btn-soft btn-xs" onclick="DarDailyGames.editAlbumPhotoTitle('${DarState.esc(assignedPuzzlePhoto.id)}')">✏️ عنوان المفاجأة</button>
                  <button type="button" class="btn btn-danger-soft btn-xs" onclick="DarDailyGames.clearPuzzleDate('${DarState.esc(libDate)}')">🔄 رجوع للوضع التلقائي</button>
                </div>
              </div>
            </div>
          ` : `
            <div class="album-status-card auto">
              <div class="text-sm font-bold" style="color:var(--se-navy-900);">⚙️ الوضع التلقائي مفعّل — بازل ${formatDateBadgeAr(libDate)}</div>
              <p class="text-xs text-muted" style="margin:2px 0 0;">ستظهر صورة سعودية جاهزة (مثل الدرعية أو القهوة السعودية). المس أي صورة بالأسفل لتعيينها لهذا اليوم!</p>
            </div>
          `)
        : `
            <div class="album-status-card ${hasActiveMemForDate ? 'active' : 'auto'}">
              <div style="width:100%;">
                <div class="row-between" style="gap:6px;">
                  <strong class="text-xs" style="color:${hasActiveMemForDate ? 'var(--success-700)' : 'var(--se-navy-900)'};">
                    ${hasActiveMemForDate ? `⭐ ذاكرة ${formatDateBadgeAr(libDate)} (6 صور عائلية مفعّلة)` : `⚙️ ذاكرة ${formatDateBadgeAr(libDate)} — الوضع التلقائي (رموز النظام)`}
                  </strong>
                  <span class="badge ${libMemDraft.length === 6 ? 'badge-success' : 'badge-navy'}">${libMemDraft.length} / 6</span>
                </div>
                ${libMemDraft.length > 0 ? `
                  <div class="album-mem-strip">
                    ${libMemDraft.map((pid, idx) => {
                      const ph = albumMap.get(pid);
                      return ph ? `<div class="album-mem-mini" onclick="DarDailyGames.toggleMemoryDraftPhoto('${DarState.esc(pid)}')" title="إزالة"><img src="${DarState.esc(ph.url)}" alt="" /><span>${idx + 1}</span></div>` : '';
                    }).join('')}
                  </div>
                ` : '<p class="text-xs text-muted" style="margin:4px 0 0;">اختر <strong>6 صور بالضبط</strong> من الألبوم بالأسفل لتتحول بطاقات الذاكرة الـ 12 إلى صور عائلية!</p>'}
                <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap;">
                  <button type="button" class="btn btn-primary btn-xs" style="flex:1;" ${libMemDraft.length !== 6 ? 'disabled' : ''} onclick="DarDailyGames.saveMemorySchedule()">
                    ✅ اعتماد الـ 6 صور (${libMemDraft.length}/6)
                  </button>
                  ${libMemDraft.length > 0 ? `<button type="button" class="btn btn-soft btn-xs" onclick="DarDailyGames.clearMemoryDraft()">مسح الاختيار</button>` : ''}
                  ${hasActiveMemForDate ? `<button type="button" class="btn btn-danger-soft btn-xs" onclick="DarDailyGames.clearMemoryDate('${DarState.esc(libDate)}')">🔄 رجوع للرموز</button>` : ''}
                </div>
              </div>
            </div>
          `;

      const gridHtml = album.length === 0 ? `
        <div class="card card-compact stack-sm" style="text-align:center;padding:18px 14px;background:var(--bg-subtle);">
          <div style="font-size:32px;">🖼️</div>
          <strong class="text-sm" style="color:var(--se-navy-900);">ألبوم صور العائلة فارغ حالياً</strong>
          <p class="text-xs text-muted" style="margin:0;">ارفع دفعة صور الآن لتختار منها للبازل أو ذاكرة البطاقات متى ما حبيت.</p>
          <button type="button" class="btn btn-primary btn-sm" onclick="DarDailyGames.setLibTab('upload')">⬆️ رفع صور الآن</button>
        </div>
      ` : `
        <div class="row-between" style="gap:6px;">
          <div style="display:flex;gap:5px;">
            <button type="button" class="btn ${libFilter === 'all' ? 'btn-primary' : 'btn-soft'} btn-xs" onclick="DarDailyGames.setLibFilter('all')">الكل (${album.length})</button>
            <button type="button" class="btn ${libFilter === 'new' ? 'btn-primary' : 'btn-soft'} btn-xs" onclick="DarDailyGames.setLibFilter('new')">🆕 جديدة (${newCount})</button>
          </div>
          <button type="button" class="btn btn-soft btn-xs" onclick="DarDailyGames.setLibTab('upload')">➕ رفع المزيد</button>
        </div>

        ${filteredAlbum.length === 0
          ? '<p class="text-xs text-muted" style="text-align:center;padding:12px 0;margin:0;">كل الصور في الألبوم سبق استخدامها أو جدولتها — اضغط «الكل» لعرضها.</p>'
          : `<div class="album-photo-grid">
              ${filteredAlbum.map(p => {
                const usage = getPhotoUsageInfo(p.id, schedule);
                const isSelPuzzle = libTab === 'puzzle' && assignedPuzzleId === p.id;
                const memIdx = libTab === 'memory' ? libMemDraft.indexOf(p.id) : -1;
                const isSel = isSelPuzzle || memIdx > -1;

                let statusBadge = '<span class="album-tag tag-new">🆕 جديدة</span>';
                if (usage.isPuzzleToday && usage.isMemoryToday) statusBadge = '<span class="album-tag tag-live">⭐ اليوم ×2</span>';
                else if (usage.isPuzzleToday) statusBadge = '<span class="album-tag tag-live">🧩 اليوم</span>';
                else if (usage.isMemoryToday) statusBadge = '<span class="album-tag tag-live">🃏 اليوم</span>';
                else if (usage.futureDates.length) statusBadge = `<span class="album-tag tag-sched">📅 ${usage.futureDates[0].slice(5)}</span>`;
                else if (usage.lastShownDate) statusBadge = `<span class="album-tag tag-used">✓ ${usage.lastShownDate.slice(5)}</span>`;

                const tapAction = libTab === 'puzzle'
                  ? `DarDailyGames.assignPuzzlePhoto('${DarState.esc(p.id)}')`
                  : `DarDailyGames.toggleMemoryDraftPhoto('${DarState.esc(p.id)}')`;

                return `
                  <div class="album-photo-tile ${isSel ? 'selected' : ''}">
                    <button type="button" class="album-photo-tap" onclick="${tapAction}">
                      <img src="${DarState.esc(p.url)}" alt="${DarState.esc(p.title || '')}" loading="lazy" />
                      ${statusBadge}
                      ${isSelPuzzle ? '<span class="album-sel-badge">✓</span>' : ''}
                      ${memIdx > -1 ? `<span class="album-sel-badge">${memIdx + 1}</span>` : ''}
                    </button>
                    <div class="album-tile-actions">
                      <button type="button" title="تعديل العنوان" onclick="DarDailyGames.editAlbumPhotoTitle('${DarState.esc(p.id)}')">✏️</button>
                      <button type="button" title="حذف الصورة" onclick="DarDailyGames.deleteAlbumPhoto('${DarState.esc(p.id)}')">🗑️</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>`}
      `;

      tabBodyHtml = `
        ${statusBoxHtml}
        ${gridHtml}
      `;
    }

    const upcomingHtml = upcomingDates.length ? `
      <div class="stack-sm" style="padding-top:8px;border-top:1px dashed var(--border-strong);">
        <strong class="text-xs text-muted">📅 الأيام المجدولة حالياً (اضغط للتعديل):</strong>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${upcomingDates.map(d => {
            const hasP = Boolean(schedule.puzzle && schedule.puzzle[d] && albumMap.has(schedule.puzzle[d]));
            const hasM = Array.isArray(schedule.memory && schedule.memory[d]) && schedule.memory[d].filter(id => albumMap.has(id)).length === 6;
            if (!hasP && !hasM) return '';
            const icons = (hasP ? '🧩' : '') + (hasM ? '🃏' : '');
            return `<button type="button" class="btn ${d === libDate ? 'btn-primary' : 'btn-soft'} btn-xs" onclick="DarDailyGames.jumpToScheduledDate('${d}', '${hasP ? 'puzzle' : 'memory'}')">${icons} ${d === today ? 'اليوم' : d === tomorrow ? 'غداً' : d}</button>`;
          }).join('')}
        </div>
      </div>
    ` : '';

    DarUI.openSheet({
      title: 'مكتبة صور العائلة للألعاب 📸',
      subtitle: 'ألبوم موحّد خاص بالأدمن — لا تُعرض أي صورة إلا إذا اخترتها بنفسك ليوم محدد',
      html: `
        <div class="stack-md">
          <div class="album-mode-tabs">
            <button type="button" class="album-mode-tab ${libTab === 'puzzle' ? 'active' : ''}" onclick="DarDailyGames.setLibTab('puzzle')">🧩 بازل اليوم</button>
            <button type="button" class="album-mode-tab ${libTab === 'memory' ? 'active' : ''}" onclick="DarDailyGames.setLibTab('memory')">🃏 ذاكرة اليوم</button>
            <button type="button" class="album-mode-tab ${libTab === 'upload' ? 'active' : ''}" onclick="DarDailyGames.setLibTab('upload')">⬆️ رفع صور</button>
          </div>

          ${dateBarHtml}
          ${tabBodyHtml}
          ${upcomingHtml}
        </div>
      `
    });
  }

  function setLibTab(tab) {
    libTab = ['puzzle', 'memory', 'upload'].includes(tab) ? tab : 'puzzle';
    if (libTab === 'memory') syncMemDraftForDate(libDate || getTodayKey());
    renderPhotoLibrarySheet();
  }

  function setLibDate(dateKey) {
    if (!dateKey) return;
    libDate = dateKey;
    syncMemDraftForDate(libDate);
    renderPhotoLibrarySheet();
  }

  function setLibFilter(filter) {
    libFilter = filter === 'new' ? 'new' : 'all';
    renderPhotoLibrarySheet();
  }

  function jumpToScheduledDate(dateKey, targetTab) {
    libDate = dateKey;
    libTab = targetTab === 'memory' ? 'memory' : 'puzzle';
    syncMemDraftForDate(libDate);
    renderPhotoLibrarySheet();
  }

  async function uploadAlbumPhotos(e) {
    const files = Array.from((e.target && e.target.files) || []);
    if (!files.length || libUploadBusy) return;
    libUploadBusy = true;
    const progEl = document.getElementById('libUploadProgress');
    if (progEl) {
      progEl.classList.remove('hidden');
      progEl.textContent = `جاري تجهيز ورفع 1 من ${files.length}...`;
    }

    const album = getUnifiedPhotoAlbum().slice();
    let uploadedCount = 0;
    const baseTs = Date.now();

    try {
      for (let i = 0; i < files.length; i++) {
        if (progEl) progEl.textContent = `جاري تجهيز ورفع ${i + 1} من ${files.length}...`;
        const dataUrl = await compressSquareImage(files[i], 720, 0.82);
        const uid = `alb_${baseTs}_${i}_${Math.random().toString(36).slice(2, 6)}`;
        const url = await DarAPI.uploadMedia(dataUrl, 'daily-album', `${uid}.jpg`);
        album.unshift({
          id: uid,
          title: '',
          url,
          uploadedAt: new Date().toISOString()
        });
        uploadedCount += 1;
      }

      if (uploadedCount > 0) {
        await saveUnifiedAlbumAndSchedule(album, undefined);
        DarUI.toast(`✅ تم رفع ${uploadedCount} ${uploadedCount === 1 ? 'صورة' : 'صور'} للألبوم (غير معروضة حتى تختارها)`);
        libTab = 'puzzle';
      }
    } catch (err) {
      if (uploadedCount > 0) {
        await saveUnifiedAlbumAndSchedule(album, undefined).catch(() => {});
      }
      DarUI.toast(err.message || 'تعذر رفع بعض الصور — حاول مرة أخرى');
    } finally {
      libUploadBusy = false;
      renderPhotoLibrarySheet();
      if (window.DarViews && DarViews.Games) DarViews.Games.render();
    }
  }

  async function assignPuzzlePhoto(photoId) {
    if (!DarState.canManageDailyPhotos()) return;
    const dk = libDate || getTodayKey();
    const schedule = getGamePhotoSchedule();
    schedule.puzzle = Object.assign({}, schedule.puzzle, { [dk]: photoId });
    await saveUnifiedAlbumAndSchedule(undefined, schedule);
    DarUI.toast(`✅ تم تعيين الصورة لـ 🧩 بازل ${formatDateBadgeAr(dk)}`);
    renderPhotoLibrarySheet();
    if (window.DarViews && DarViews.Games) DarViews.Games.render();
  }

  async function clearPuzzleDate(dateKey) {
    if (!DarState.canManageDailyPhotos()) return;
    const dk = dateKey || libDate || getTodayKey();
    const schedule = getGamePhotoSchedule();
    if (schedule.puzzle) delete schedule.puzzle[dk];
    await saveUnifiedAlbumAndSchedule(undefined, schedule);
    DarUI.toast(`🔄 عاد بازل ${formatDateBadgeAr(dk)} لصور النظام التلقائية ✓`);
    renderPhotoLibrarySheet();
    if (window.DarViews && DarViews.Games) DarViews.Games.render();
  }

  function toggleMemoryDraftPhoto(photoId) {
    const idx = libMemDraft.indexOf(photoId);
    if (idx > -1) {
      libMemDraft.splice(idx, 1);
    } else {
      if (libMemDraft.length >= 6) {
        DarUI.toast('اكتملت الـ 6 صور! اضغط «اعتماد» أو أزل صورة لاختيار بديلة');
        return;
      }
      libMemDraft.push(photoId);
    }
    renderPhotoLibrarySheet();
  }

  function clearMemoryDraft() {
    libMemDraft = [];
    renderPhotoLibrarySheet();
  }

  async function saveMemorySchedule() {
    if (!DarState.canManageDailyPhotos()) return;
    if (libMemDraft.length !== 6) {
      DarUI.toast('يجب اختيار 6 صور بالضبط لتفعيل بطاقات الذاكرة');
      return;
    }
    const dk = libDate || getTodayKey();
    const schedule = getGamePhotoSchedule();
    schedule.memory = Object.assign({}, schedule.memory, { [dk]: libMemDraft.slice() });
    await saveUnifiedAlbumAndSchedule(undefined, schedule);
    DarUI.toast(`✅ تم اعتماد الـ 6 صور لـ 🃏 ذاكرة ${formatDateBadgeAr(dk)}`);
    renderPhotoLibrarySheet();
    if (window.DarViews && DarViews.Games) DarViews.Games.render();
  }

  async function clearMemoryDate(dateKey) {
    if (!DarState.canManageDailyPhotos()) return;
    const dk = dateKey || libDate || getTodayKey();
    const schedule = getGamePhotoSchedule();
    if (schedule.memory) delete schedule.memory[dk];
    libMemDraft = [];
    await saveUnifiedAlbumAndSchedule(undefined, schedule);
    DarUI.toast(`🔄 عادت ذاكرة ${formatDateBadgeAr(dk)} للرموز التلقائية ✓`);
    renderPhotoLibrarySheet();
    if (window.DarViews && DarViews.Games) DarViews.Games.render();
  }

  async function editAlbumPhotoTitle(photoId) {
    if (!DarState.canManageDailyPhotos()) return;
    const album = getUnifiedPhotoAlbum().slice();
    const item = album.find(x => x.id === photoId);
    if (!item) return;
    const next = window.prompt('اكتب عنوان المفاجأة الذي يظهر بعد حل البازل (اتركه فارغاً للافتراضي):', item.title || '');
    if (next === null) return;
    item.title = next.trim();
    await saveUnifiedAlbumAndSchedule(album, undefined);
    DarUI.toast('تم تحديث عنوان الصورة ✓');
    renderPhotoLibrarySheet();
    if (window.DarViews && DarViews.Games) DarViews.Games.render();
  }

  async function deleteAlbumPhoto(photoId) {
    if (!DarState.canManageDailyPhotos()) return;
    if (!window.confirm('هل تريد حذف هذه الصورة نهائياً من الألبوم؟')) return;
    const album = getUnifiedPhotoAlbum().filter(x => x.id !== photoId);
    const schedule = getGamePhotoSchedule();
    // Clean any puzzle/memory schedule references to deleted photo
    Object.keys(schedule.puzzle || {}).forEach(d => {
      if (schedule.puzzle[d] === photoId) delete schedule.puzzle[d];
    });
    Object.keys(schedule.memory || {}).forEach(d => {
      const arr = schedule.memory[d];
      if (Array.isArray(arr) && arr.includes(photoId)) {
        const cleaned = arr.filter(id => id !== photoId);
        if (cleaned.length < 6) delete schedule.memory[d];
        else schedule.memory[d] = cleaned;
      }
    });
    libMemDraft = libMemDraft.filter(id => id !== photoId);
    await saveUnifiedAlbumAndSchedule(album, schedule);
    DarUI.toast('تم حذف الصورة من الألبوم ✓');
    renderPhotoLibrarySheet();
    if (window.DarViews && DarViews.Games) DarViews.Games.render();
  }

  // ================= 2) روابط الدار (Arabic 4×4 Connections) =================
  const CONNECTIONS_BANK = [
    {
      id: 'c1',
      groups: [
        { title: 'أكلات شعبية سعودية', color: 'green', words: ['كبسة', 'جريش', 'مرقوق', 'قرصان'] },
        { title: 'بهارات القهوة السعودية', color: 'yellow', words: ['هيل', 'قرنفل', 'زعفران', 'زنجبيل'] },
        { title: 'أندية كرة قدم سعودية', color: 'blue', words: ['الهلال', 'النصر', 'الاتحاد', 'الأهلي'] },
        { title: 'وجهات ومدن سعودية', color: 'purple', words: ['العلا', 'الدرعية', 'أبها', 'الجبيل'] }
      ]
    },
    {
      id: 'c2',
      groups: [
        { title: 'أنواع التمور السعودية', color: 'green', words: ['سكري', 'عجوة', 'خلاص', 'صقعي'] },
        { title: 'أدوات المجلس والضيافة', color: 'yellow', words: ['دلة', 'فنجال', 'مبخرة', 'مسند'] },
        { title: 'شهور هجرية', color: 'blue', words: ['رمضان', 'شوال', 'محرم', 'رجب'] },
        { title: 'حيوانات الصحراء العربية', color: 'purple', words: ['جمل', 'صقر', 'مها', 'غزال'] }
      ]
    },
    {
      id: 'c3',
      groups: [
        { title: 'حلويات شعبية', color: 'green', words: ['كليجا', 'حنيني', 'لقيمات', 'معصوب'] },
        { title: 'ملابس سعودية تقليدية', color: 'yellow', words: ['شماغ', 'عقال', 'بشت', 'ثوب'] },
        { title: 'مدن ساحلية سعودية', color: 'blue', words: ['جدة', 'الخبر', 'ينبع', 'جازان'] },
        { title: 'أوقات من اليوم', color: 'purple', words: ['فجر', 'ضحى', 'عصر', 'مغرب'] }
      ]
    },
    {
      id: 'c4',
      groups: [
        { title: 'عواصم خليجية', color: 'green', words: ['الرياض', 'الدوحة', 'المنامة', 'مسقط'] },
        { title: 'مشروبات ساخنة بالمجلس', color: 'yellow', words: ['قهوة', 'شاي', 'كرك', 'نعناع'] },
        { title: 'ألعاب جلسات شعبية', color: 'blue', words: ['بلوت', 'كيرم', 'ضومنة', 'شطرنج'] },
        { title: 'صفات الكرم والنخوة', color: 'purple', words: ['سخاء', 'جود', 'ضيافة', 'فزعة'] }
      ]
    },
    {
      id: 'c5',
      groups: [
        { title: 'عطور وبخور فاخر', color: 'green', words: ['عود', 'مسك', 'عنبر', 'ورد'] },
        { title: 'مأكولات فطور مشهورة', color: 'yellow', words: ['فول', 'تميس', 'شكشوكة', 'كبدة'] },
        { title: 'الجهات الأربع', color: 'blue', words: ['شمال', 'جنوب', 'شرق', 'غرب'] },
        { title: 'معادن وأحجار كريمة', color: 'purple', words: ['ذهب', 'فضة', 'ألماس', 'لؤلؤ'] }
      ]
    },
    {
      id: 'c6',
      groups: [
        { title: 'سور قصيرة في القرآن', color: 'green', words: ['الإخلاص', 'الفلق', 'الناس', 'الكوثر'] },
        { title: 'فصول السنة الأربعة', color: 'yellow', words: ['شتاء', 'ربيع', 'صيف', 'خريف'] },
        { title: 'مكسرات الضيافة', color: 'blue', words: ['فستق', 'لوز', 'كاجو', 'جوز'] },
        { title: 'بحار عربية', color: 'purple', words: ['الأحمر', 'العربي', 'المتوسط', 'الخليج'] }
      ]
    }
  ];

  function getCustomConnectionsBank() {
    try {
      const raw = DarState.state.data && DarState.state.data.settings && DarState.state.data.settings.custom_connections_bank;
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr.filter(p => p && p.id && Array.isArray(p.groups) && p.groups.length === 4) : [];
    } catch (e) {
      return [];
    }
  }

  function getTodayConnections(dateKeyOverride = '') {
    const pool = CONNECTIONS_BANK.concat(getCustomConnectionsBank());
    const dk = String(dateKeyOverride || '').trim() || getActivePlayDateKey('connections');
    return pool[Math.abs(dayIndex(dk)) % pool.length];
  }

  function openConnectionsAiStudio() {
    if (!DarState.isAdmin()) { DarUI.toast('هذه الميزة للأدمن فقط'); return; }
    const saved = getCustomConnectionsBank();
    const html = `
      <div class="stack-md">
        <div class="card card-compact" style="background:#EFF6FF;border-color:#BFDBFE;font-size:12.5px;line-height:1.65;">
          🤖 <strong>مولّد ألغاز «روابط الدار» بـ Gemini 3.5 Flash-Lite</strong><br/>
          لديك حالياً <strong>${CONNECTIONS_BANK.length}</strong> ألغاز أساسية + <strong>${saved.length}</strong> ألغاز مولّدة بالذكاء الاصطناعي (المجموع: <strong>${CONNECTIONS_BANK.length + saved.length}</strong> يوم بدون تكرار!).
        </div>

        <div class="field">
          <label class="field-label" for="aiConnTopic">الموضوع أو الطابع المطلوب (اختياري)</label>
          <input id="aiConnTopic" class="input" type="text" placeholder="مثلاً: القهوة السعودية، مدن المملكة، رمضان، أمثال شعبية، العائلة..." />
        </div>

        <div class="grid-2" style="gap:8px;">
          <button type="button" id="aiConnGen3Btn" class="btn btn-primary btn-sm" onclick="DarDailyGames.generateConnectionsBatch(3)">
            ✨ توليد 3 ألغاز جديدة
          </button>
          <button type="button" id="aiConnGen5Btn" class="btn btn-gold btn-sm" onclick="DarDailyGames.generateConnectionsBatch(5)">
            🔥 توليد 5 ألغاز جديدة
          </button>
        </div>

        <div id="aiConnStatusMsg" class="text-xs text-muted" style="text-align:center;"></div>

        ${saved.length ? `
          <div class="stack-sm">
            <div class="text-xs font-bold" style="color:var(--se-navy-900);">الألغاز المولّدة المحفوظة (${saved.length}):</div>
            ${saved.slice().reverse().map(p => `
              <div class="card card-compact stack-sm" style="background:var(--bg-subtle);padding:10px 12px;">
                <div class="row-between">
                  <strong class="text-xs" style="color:var(--se-navy-900);">${p.groups.map(g => DarState.esc(g.title)).join(' • ')}</strong>
                  <button type="button" class="btn btn-soft btn-xs" onclick="DarDailyGames.deleteCustomConnection('${DarState.esc(p.id)}')">🗑️</button>
                </div>
                <div class="text-xs text-muted">${p.groups.flatMap(g => g.words).map(w => DarState.esc(w)).join('، ')}</div>
              </div>
            `).join('')}
          </div>
        ` : `<p class="text-xs text-muted" style="text-align:center;margin:0;">لم تُولّد ألغاز إضافية بعد — اضغط الزر أعلاه لتوليد أول دفعة!</p>`}
      </div>
    `;
    DarUI.openSheet({
      title: '✨ مولّد ألغاز «روابط الدار» (BSM Ai)',
      subtitle: 'توليد ألغاز عربية متجددة تلقائياً عبر Gemini 3.5 Flash-Lite',
      html
    });
  }

  async function generateConnectionsBatch(count = 3) {
    if (!DarState.isAdmin()) return;
    const topicEl = document.getElementById('aiConnTopic');
    const topic = topicEl ? topicEl.value.trim() : '';
    const b3 = document.getElementById('aiConnGen3Btn');
    const b5 = document.getElementById('aiConnGen5Btn');
    const msg = document.getElementById('aiConnStatusMsg');
    if (b3) b3.disabled = true;
    if (b5) b5.disabled = true;
    if (msg) msg.textContent = '⏳ جارٍ تأليف ألغاز جديدة بـ Gemini 3.5 Flash-Lite...';
    try {
      const res = await DarAPI.generateConnectionsWithAI(topic, count);
      const current = getCustomConnectionsBank();
      const next = current.concat(res.puzzles || []).slice(-60);
      await DarAPI.saveSettings({ custom_connections_bank: JSON.stringify(next) });
      DarUI.playSound('correct');
      DarUI.toast(`✨ تم توليد وحفظ ${res.puzzles.length} ألغاز جديدة في روابط الدار!`);
      openConnectionsAiStudio();
    } catch (e) {
      if (msg) msg.textContent = '⚠️ ' + (e.message || 'تعذر التوليد');
      DarUI.toast(e.message || 'تعذر توليد الألغاز');
      if (b3) b3.disabled = false;
      if (b5) b5.disabled = false;
    }
  }

  async function deleteCustomConnection(id) {
    if (!DarState.isAdmin() || !id) return;
    const next = getCustomConnectionsBank().filter(p => p.id !== id);
    await DarAPI.saveSettings({ custom_connections_bank: JSON.stringify(next) });
    DarUI.toast('تم حذف اللغز ✓');
    openConnectionsAiStudio();
  }

  function loadConnectionsState() {
    const playDate = getActivePlayDateKey('connections');
    const key = `${userKeyPrefix()}_connections_${playDate}`;
    const puz = getTodayConnections(playDate);
    try {
      const saved = JSON.parse(localStorage.getItem(key) || 'null');
      if (saved && saved.id === puz.id && Array.isArray(saved.remaining)) return saved;
    } catch (e) {}
    const allWords = puz.groups.flatMap(g => g.words);
    const init = {
      id: puz.id,
      remaining: seededShuffle(allWords, `conn_${playDate}`),
      selected: [],
      solved: [],
      mistakes: 0,
      historyColors: [],
      status: 'playing'
    };
    try { localStorage.setItem(key, JSON.stringify(init)); } catch (e) {}
    return init;
  }

  function saveConnectionsState(st) {
    const playDate = getActivePlayDateKey('connections');
    try { localStorage.setItem(`${userKeyPrefix()}_connections_${playDate}`, JSON.stringify(st)); } catch (e) {}
  }

  function renderConnections() {
    const playDate = getActivePlayDateKey('connections');
    const isCatchup = isCatchupActive('connections');
    const puz = getTodayConnections(playDate);
    const st = loadConnectionsState();
    if (st.status === 'playing' && !isCatchup) {
      const lockedHtml = renderCloudDoneIfLocked('connections', '🔗 روابط الدار اليومية');
      if (lockedHtml) return lockedHtml;
    }
    const isAdmin = DarState.isAdmin();
    const lives = Math.max(0, 4 - st.mistakes);

    const solvedHtml = st.solved.map(idx => {
      const g = puz.groups[idx];
      return `
        <div class="conn-solved-banner tone-${g.color}">
          <strong>${DarState.esc(g.title)}</strong>
          <span>${g.words.join(' • ')}</span>
        </div>
      `;
    }).join('');

    return `
      ${renderCatchupBannerHtml('connections')}
      <div class="card stack-md">
        <div class="row-between" style="flex-wrap:wrap;gap:6px;">
          <div>
            <h3 style="margin:0;font-size:17.5px;font-weight:800;color:var(--se-navy-900);">🔗 روابط الدار اليومية</h3>
            <p class="text-xs text-muted" style="margin:2px 0 0;">اختر 4 كلمات مترابطة ثم اضغط «تأكيد» (بدون كتابة!)</p>
          </div>
          <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;">
            ${isAdmin ? `<button type="button" class="btn btn-soft btn-xs" onclick="DarDailyGames.openConnectionsAiStudio()">✨ توليد AI</button>` : ''}
            <span class="badge ${isCatchup ? 'badge-warning' : 'badge-gold'}" style="white-space:nowrap;">${isCatchup ? `⏳ أمس ${playDate}` : playDate}</span>
          </div>
        </div>

        <div class="row-between" style="background:var(--bg-subtle);padding:8px 12px;border-radius:12px;">
          <span class="text-xs font-bold" style="color:var(--se-navy-900);">المحاولات المتبقية: ${'❤️'.repeat(lives)}${'🤍'.repeat(4 - lives)}</span>
          <span class="text-xs font-bold" style="color:var(--se-blue-600);">المجموعات: ${st.solved.length} / 4</span>
        </div>

        ${solvedHtml ? `<div class="stack-sm">${solvedHtml}</div>` : ''}

        ${st.status === 'playing' ? `
          <div class="conn-grid-4x4">
            ${st.remaining.map(w => {
              const isSel = st.selected.includes(w);
              return `<button type="button" class="conn-tile ${isSel ? 'selected' : ''}" onclick="DarDailyGames.toggleConnWord('${DarState.esc(w)}')">${DarState.esc(w)}</button>`;
            }).join('')}
          </div>

          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-primary btn-sm" style="flex:1.4;" onclick="DarDailyGames.submitConnGroup()" ${st.selected.length !== 4 ? 'disabled' : ''}>
              ✓ تأكيد المجموعة (${st.selected.length}/4)
            </button>
            <button type="button" class="btn btn-soft btn-sm" onclick="DarDailyGames.shuffleConn()">🔀 خلط</button>
            <button type="button" class="btn btn-soft btn-sm" onclick="DarDailyGames.clearConnSelection()">مسح</button>
          </div>
        ` : `
          <div class="card card-compact stack-sm" style="text-align:center;background:${st.status === 'won' ? 'var(--success-100)' : 'var(--warning-100)'};">
            <p class="font-bold text-sm" style="margin:0;">
              ${st.status === 'won' ? `عبقري! كشفت الـ 4 مجموعات بـ ${st.mistakes} أخطاء فقط 🎉` : 'انتهت المحاولات اليوم — شاهد المجموعات الصحيحة أعلاه وحظاً أوفر غداً!'}
            </p>
            <button class="btn btn-whatsapp btn-sm btn-block" onclick="DarDailyGames.shareConnWhatsapp()">
              ${DarIcons.get('whatsapp', 15)} شارك نتيجتك في قروب العائلة (بدون حرق!)
            </button>
          </div>
        `}

        ${isAdmin ? `
          <div style="padding-top:6px;border-top:1px dashed var(--border-strong);text-align:center;">
            <button class="btn btn-soft btn-xs" onclick="DarDailyGames.resetTodayForAdminTest('connections')">↺ إعادة للتجربة (أدمن)</button>
          </div>
        ` : ''}
      </div>
    `;
  }

  function toggleConnWord(word) {
    const st = loadConnectionsState();
    if (st.status !== 'playing') return;
    const idx = st.selected.indexOf(word);
    if (idx > -1) st.selected.splice(idx, 1);
    else if (st.selected.length < 4) st.selected.push(word);
    saveConnectionsState(st);
    DarUI.playSound('point');
    DarViews.Games.render();
  }

  function clearConnSelection() {
    const st = loadConnectionsState();
    st.selected = [];
    saveConnectionsState(st);
    DarViews.Games.render();
  }

  function shuffleConn() {
    const st = loadConnectionsState();
    st.remaining = st.remaining.slice().sort(() => Math.random() - 0.5);
    saveConnectionsState(st);
    DarViews.Games.render();
  }

  function submitConnGroup() {
    const playDate = getActivePlayDateKey('connections');
    const wasCatchup = isCatchupActive('connections');
    const puz = getTodayConnections(playDate);
    const st = loadConnectionsState();
    if (st.status !== 'playing' || st.selected.length !== 4) return;

    const colorMap = { green: '🟢', yellow: '🟡', blue: '🔵', purple: '🟣' };
    const guessEmoji = st.selected.map(w => {
      const grp = puz.groups.find(g => g.words.includes(w));
      return grp ? colorMap[grp.color] : '⬜';
    }).join('');
    st.historyColors.push(guessEmoji);

    const exactIdx = puz.groups.findIndex((g, idx) => !st.solved.includes(idx) && g.words.every(w => st.selected.includes(w)));
    if (exactIdx > -1) {
      st.solved.push(exactIdx);
      const solvedSet = new Set(puz.groups[exactIdx].words);
      st.remaining = st.remaining.filter(w => !solvedSet.has(w));
      st.selected = [];
      DarUI.playSound('correct');
      DarUI.toast(`ممتاز! مجموعة: ${puz.groups[exactIdx].title} ✓`);

      if (st.solved.length === 4) {
        st.status = 'won';
        const score = Math.max(200, 1000 - st.mistakes * 150);
        saveConnectionsState(st);
        markDailyDone('connections', { isCatchup: wasCatchup });
        DarUI.celebrate();
        DarAPI.saveGameScore('روابط الدار', score, `${4 - st.mistakes}/4`, wasCatchup ? { dateOverride: playDate } : {})
          .then(() => {
            if (window.DarViews && DarViews.Games) DarViews.Games.render();
            if (window.DarApp && DarApp.refreshData) DarApp.refreshData(false);
          })
          .catch(() => {});
        DarViews.Games.render();
        return;
      }
      saveConnectionsState(st);
      DarViews.Games.render();
      return;
    }

    // Check "One Away" (3 out of 4 right!)
    const oneAway = puz.groups.some((g, idx) => !st.solved.includes(idx) && st.selected.filter(w => g.words.includes(w)).length === 3);
    st.mistakes += 1;
    DarUI.playSound('wrong');
    if (st.mistakes >= 4) {
      st.status = 'lost';
      st.selected = [];
      st.solved = [0, 1, 2, 3];
      st.remaining = [];
      saveConnectionsState(st);
      markDailyDone('connections', { isCatchup: wasCatchup });
      DarViews.Games.render();
      return;
    } else {
      DarUI.toast(oneAway ? '🔥 قريب جداً! 3 كلمات صح وباقي واحدة بس!' : 'المجموعة غير مترابطة — حاول مرة ثانية!');
    }
    saveConnectionsState(st);
    DarViews.Games.render();
  }

  function shareConnWhatsapp() {
    const st = loadConnectionsState();
    const streak = getStreakInfo().streak;
    const grid = (st.historyColors || []).join('\n');
    const msg = `🔗 روابط دار سَرَّة (${getTodayKey()})\n${st.status === 'won' ? '✅ حلّيتها!' : '❌ حظ أوفر غداً'}\n${grid}\n🔥 سلسلة التزامي: ${streak} ${streak === 1 ? 'يوم' : 'أيام'}\n${window.DAR_CONFIG.APP_URL}`;
    DarUI.openWhatsappShare(msg);
  }

  // ================= 3) تحدي الـ 60 ثانية اليومي (5 Daily Questions, 210-Question Non-Repeating Deck) =================
  const SPRINT_DAILY_COUNT = 5;
  const SPRINT_BANK = [
    // --- قرآن وسيرة وثقافة إسلامية (35) ---
    { q: 'ما هي السورة التي تُعرف بقلب القرآن؟', opts: ['البقرة', 'يس', 'الرحمن', 'الملك'], ans: 1 },
    { q: 'كم عدد أركان الإسلام؟', opts: ['4', '5', '6', '7'], ans: 1 },
    { q: 'ما هي السورة التي تعدل ثلث القرآن؟', opts: ['الفاتحة', 'الإخلاص', 'الكوثر', 'الناس'], ans: 1 },
    { q: 'كم عدد أيام السنة الهجرية تقريباً؟', opts: ['354 يوماً', '365 يوماً', '340 يوماً', '360 يوماً'], ans: 0 },
    { q: 'من هو أول الخلفاء الراشدين؟', opts: ['عمر بن الخطاب', 'أبو بكر الصديق', 'عثمان بن عفان', 'علي بن أبي طالب'], ans: 1 },
    { q: 'ما اسم الشهر الهجري الذي يلي رمضان مباشرة؟', opts: ['شعبان', 'شوال', 'ذو القعدة', 'محرم'], ans: 1 },
    { q: 'كم عدد سور القرآن الكريم؟', opts: ['110', '112', '114', '116'], ans: 2 },
    { q: 'ما هي أطول سورة في القرآن الكريم؟', opts: ['آل عمران', 'النساء', 'البقرة', 'الأعراف'], ans: 2 },
    { q: 'ما هي أقصر سورة في القرآن الكريم؟', opts: ['العصر', 'الكوثر', 'الإخلاص', 'النصر'], ans: 1 },
    { q: 'ما هي السورة التي تبدأ بدون البسملة؟', opts: ['الأنفال', 'التوبة', 'يونس', 'الأحزاب'], ans: 1 },
    { q: 'ما هي السورة التي ذُكرت فيها البسملة مرتين؟', opts: ['النمل', 'النحل', 'سبأ', 'القصص'], ans: 0 },
    { q: 'كم عدد أجزاء القرآن الكريم؟', opts: ['20 جزءاً', '25 جزءاً', '30 جزءاً', '40 جزءاً'], ans: 2 },
    { q: 'من هو مؤذن الرسول ﷺ الأول؟', opts: ['أبو ذر الغفاري', 'بلال بن رباح', 'سلمان الفارسي', 'زيد بن حارثة'], ans: 1 },
    { q: 'في أي غار نزل الوحي لأول مرة على النبي ﷺ؟', opts: ['غار ثور', 'غار حراء', 'غار أحد', 'غار بدر'], ans: 1 },
    { q: 'من هو الصحابي الذي لُقّب بالفاروق؟', opts: ['أبو بكر الصديق', 'عثمان بن عفان', 'عمر بن الخطاب', 'خالد بن الوليد'], ans: 2 },
    { q: 'من هو الصحابي الذي لُقّب بذي النورين؟', opts: ['علي بن أبي طالب', 'عثمان بن عفان', 'طلحة بن عبيد الله', 'سعد بن أبي وقاص'], ans: 1 },
    { q: 'من هو الصحابي الذي لُقّب بسيف الله المسلول؟', opts: ['عمرو بن العاص', 'أبو عبيدة بن الجراح', 'خالد بن الوليد', 'حمزة بن عبدالمطلب'], ans: 2 },
    { q: 'في أي شهر هجري تقع مناسك الحج؟', opts: ['ذو القعدة', 'ذو الحجة', 'محرم', 'رجب'], ans: 1 },
    { q: 'كم عدد أركان الإيمان؟', opts: ['4', '5', '6', '7'], ans: 2 },
    { q: 'ما هي أول سورة نزلت آياتها على النبي ﷺ؟', opts: ['الفاتحة', 'المدثر', 'العلق', 'المزمل'], ans: 2 },
    { q: 'من هو النبي الذي ابتلعه الحوت؟', opts: ['موسى عليه السلام', 'يونس عليه السلام', 'أيوب عليه السلام', 'نوح عليه السلام'], ans: 1 },
    { q: 'من هو النبي الذي لُقّب بكليم الله؟', opts: ['إبراهيم عليه السلام', 'موسى عليه السلام', 'عيسى عليه السلام', 'داود عليه السلام'], ans: 1 },
    { q: 'من هو النبي الذي لُقّب بخليل الرحمن؟', opts: ['إبراهيم عليه السلام', 'إسماعيل عليه السلام', 'يوسف عليه السلام', 'سليمان عليه السلام'], ans: 0 },
    { q: 'كم عدد الصلوات المفروضة في اليوم والليلة؟', opts: ['3 صلوات', '4 صلوات', '5 صلوات', '6 صلوات'], ans: 2 },
    { q: 'ما هي القبلة الأولى للمسلمين قبل الكعبة المشرفة؟', opts: ['المسجد النبوي', 'المسجد الأقصى', 'مسجد قباء', 'مسجد الخيف'], ans: 1 },
    { q: 'ما هو أول مسجد بُني في الإسلام؟', opts: ['المسجد النبوي', 'مسجد قباء', 'مسجد القبلتين', 'مسجد الغمامة'], ans: 1 },
    { q: 'في أي عام هجري وقعت غزوة بدر الكبرى؟', opts: ['السنة الأولى للهجرة', 'السنة الثانية للهجرة', 'السنة الثالثة للهجرة', 'السنة الخامسة للهجرة'], ans: 1 },
    { q: 'من هو الصحابي الذي أشار بحفر الخندق في غزوة الأحزاب؟', opts: ['سعد بن معاذ', 'سلمان الفارسي', 'حذيفة بن اليمان', 'أبو أيوب الأنصاري'], ans: 1 },
    { q: 'ما هي السورة التي تُسمى سنام القرآن؟', opts: ['آل عمران', 'البقرة', 'الكهف', 'الأنعام'], ans: 1 },
    { q: 'كم عدد السنين التي استمر فيها نزول القرآن الكريم؟', opts: ['13 سنة', '20 سنة', '23 سنة', '30 سنة'], ans: 2 },
    { q: 'ما هو أول شهر في التقويم الهجري؟', opts: ['صفر', 'محرم', 'رجب', 'رمضان'], ans: 1 },
    { q: 'كم عدد الأشهر الحرم في السنة الهجرية؟', opts: ['2', '3', '4', '5'], ans: 2 },
    { q: 'ما هي السورة التي يُستحب قراءتها كل يوم جمعة؟', opts: ['الواقعة', 'الكهف', 'الفتح', 'الدخان'], ans: 1 },
    { q: 'في أي مدينة يقع المسجد النبوي الشريف؟', opts: ['مكة المكرمة', 'المدينة المنورة', 'الطائف', 'تبوك'], ans: 1 },
    { q: 'من هو النبي الذي سُخّرت له الريح والجن وتكلّم مع الطير؟', opts: ['داود عليه السلام', 'سليمان عليه السلام', 'يوسف عليه السلام', 'إدريس عليه السلام'], ans: 1 },

    // --- السعودية: مدن، مناطق، تاريخ، وتراث (40) ---
    { q: 'في أي عام تأسست الدولة السعودية الأولى (يوم التأسيس)؟', opts: ['1727م', '1932م', '1818م', '1902م'], ans: 0 },
    { q: 'ما هي أكبر مدينة في المملكة العربية السعودية من حيث المساحة؟', opts: ['جدة', 'الدمام', 'الرياض', 'المدينة المنورة'], ans: 2 },
    { q: 'في أي منطقة تقع محافظة العُلا؟', opts: ['الرياض', 'القصيم', 'المدينة المنورة', 'عسير'], ans: 2 },
    { q: 'أين تقع الدرعية التاريخية؟', opts: ['شمال غرب الرياض', 'جنوب جدة', 'شرق الدمام', 'شمال أبها'], ans: 0 },
    { q: 'بماذا تشتهر مدينة الطائف؟', opts: ['الورد الطائفي والفواكه', 'النخيل فقط', 'النفط', 'اللؤلؤ'], ans: 0 },
    { q: 'ما هي أعلى قمة جبلية في السعودية؟', opts: ['جبل أحد', 'جبل السودة', 'جبل اللوز', 'جبل طويق'], ans: 1 },
    { q: 'في أي يوم يُحتفل باليوم الوطني السعودي؟', opts: ['22 فبراير', '23 سبتمبر', '11 مارس', '15 أكتوبر'], ans: 1 },
    { q: 'في أي يوم يُحتفل بيوم التأسيس السعودي؟', opts: ['22 فبراير', '23 سبتمبر', '11 مارس', '1 يناير'], ans: 0 },
    { q: 'في أي يوم يُحتفل بيوم العلم السعودي؟', opts: ['22 فبراير', '11 مارس', '23 سبتمبر', '30 نوفمبر'], ans: 1 },
    { q: 'كم عدد المناطق الإدارية في المملكة العربية السعودية؟', opts: ['11 منطقة', '12 منطقة', '13 منطقة', '15 منطقة'], ans: 2 },
    { q: 'ما هي أكبر منطقة إدارية في السعودية من حيث المساحة؟', opts: ['منطقة الرياض', 'المنطقة الشرقية', 'منطقة مكة المكرمة', 'منطقة عسير'], ans: 1 },
    { q: 'ما هي عاصمة منطقة عسير؟', opts: ['خميس مشيط', 'أبها', 'النماص', 'بيشة'], ans: 1 },
    { q: 'ما هي عاصمة منطقة القصيم؟', opts: ['عنيزة', 'الرس', 'بريدة', 'البكيرية'], ans: 2 },
    { q: 'ما هي أكبر صحراء رملية متصلة في العالم وتقع في جنوب السعودية؟', opts: ['الدهناء', 'النفود الكبير', 'الربع الخالي', 'صحراء حسمى'], ans: 2 },
    { q: 'في أي عام أُعلن توحيد المملكة العربية السعودية باسمها الحالي؟', opts: ['1902م', '1926م', '1932م', '1938م'], ans: 2 },
    { q: 'بأي مدينة يقع قصر المصمك التاريخي؟', opts: ['جدة', 'الرياض', 'حائل', 'الأحساء'], ans: 1 },
    { q: 'ما هو اللقب الشهير لمدينة جدة؟', opts: ['عروس المصائف', 'عروس البحر الأحمر', 'لؤلؤة الخليج', 'جوهرة الشمال'], ans: 1 },
    { q: 'ما هي المدينة السعودية المُلقّبة بعروس المصائف؟', opts: ['أبها', 'الباحة', 'الطائف', 'النماص'], ans: 2 },
    { q: 'في أي منطقة تقع واحة الأحساء المُدرجة في اليونسكو؟', opts: ['الرياض', 'المنطقة الشرقية', 'القصيم', 'نجران'], ans: 1 },
    { q: 'في أي منطقة يقع جبل اللوز الشهير بتساقط الثلوج شتاءً؟', opts: ['حائل', 'الجوف', 'تبوك', 'الحدود الشمالية'], ans: 2 },
    { q: 'ما اسم الحي التاريخي المُدرج في اليونسكو بمدينة الدرعية؟', opts: ['حي البلد', 'حي الطريف', 'حي المربع', 'حي الديرة'], ans: 1 },
    { q: 'ما اسم المنطقة التاريخية الشهيرة برواشينها في جدة؟', opts: ['جدة التاريخية (البلد)', 'الحمراء', 'أبحر', 'الكورنيش'], ans: 0 },
    { q: 'أي مدينة سعودية تُعد أكبر مصدر لزيت الزيتون في المملكة؟', opts: ['القصيم', 'الجوف', 'الباحة', 'جازان'], ans: 1 },
    { q: 'في أي منطقة تقع جزر فرسان الساحرة؟', opts: ['عسير', 'مكة المكرمة', 'جازان', 'تبوك'], ans: 2 },
    { q: 'ما اسم المشروع المستقبلي العملاق الواقع شمال غرب المملكة؟', opts: ['القدية', 'نيوم', 'المربع الجديد', 'بوابة الدرعية'], ans: 1 },
    { q: 'ما اسم أطول نافورة في العالم والواقعة على ساحل جدة؟', opts: ['نافورة السلام', 'نافورة الملك فهد', 'نافورة البحر الأحمر', 'نافورة الأندلس'], ans: 1 },
    { q: 'في أي منطقة تقع قرية ذي عين التراثية؟', opts: ['عسير', 'الباحة', 'الطائف', 'نجران'], ans: 1 },
    { q: 'ما اسم الوادي الشهير الذي يخترق مدينة الرياض؟', opts: ['وادي الرمة', 'وادي حنيفة', 'وادي فاطمة', 'وادي بيشة'], ans: 1 },
    { q: 'ما هو أطول وادٍ في شبه الجزيرة العربية؟', opts: ['وادي حنيفة', 'وادي الدواسر', 'وادي الرمة', 'وادي نجران'], ans: 2 },
    { q: 'بأي منطقة تشتهر أكلة «الكليجا» التراثية؟', opts: ['القصيم', 'جازان', 'الشرقية', 'تبوك'], ans: 0 },
    { q: 'ما هو الجبل الشهير في منطقة حائل؟', opts: ['جبل أجا وسلمى', 'جبل شدا', 'جبل فيفاء', 'جبل القارة'], ans: 0 },
    { q: 'في أي محافظة يقع جبل القارة المعروف بكهوفه الباردة صيفاً؟', opts: ['الجبيل', 'الأحساء', 'القطيف', 'حفر الباطن'], ans: 1 },
    { q: 'في أي مدينة يقع برج المملكة الشهير بجسره المعلق؟', opts: ['جدة', 'الخبر', 'الرياض', 'مكة'], ans: 2 },
    { q: 'ما اسم الجسر الذي يربط بين السعودية ومملكة البحرين؟', opts: ['جسر الملك سلمان', 'جسر الملك فهد', 'جسر الخليج', 'جسر الملك خالد'], ans: 1 },
    { q: 'في أي عام تم إطلاق رؤية السعودية 2030؟', opts: ['2014م', '2016م', '2018م', '2020م'], ans: 1 },
    { q: 'ما اسم السلسلة الجبلية الشهيرة التي تمتد في قلب نجد؟', opts: ['جبال السروات', 'جبال طويق', 'جبال الحجاز', 'جبال مدين'], ans: 1 },
    { q: 'في أي منطقة تقع قرية رجال ألمع التراثية؟', opts: ['الباحة', 'عسير', 'جازان', 'نجران'], ans: 1 },
    { q: 'ما اسم القلعة التاريخية الشهيرة بمدينة تبوك؟', opts: ['قلعة زعبل', 'قلعة تبوك', 'قلعة عيرف', 'قلعة مارد'], ans: 1 },
    { q: 'بماذا تشتهر مدينة ينبع على ساحل البحر الأحمر؟', opts: ['الصناعة والغوص والشواطئ', 'التزلج على الجليد', 'زراعة التفاح فقط', 'الأنهار الجارية'], ans: 0 },
    { q: 'ما هي العملة الرسمية للمملكة العربية السعودية؟', opts: ['الدينار السعودي', 'الدرهم السعودي', 'الريال السعودي', 'الجنيه السعودي'], ans: 2 },

    // --- أمثال شعبية ولغة عربية وأدب (25) ---
    { q: 'ما معنى المثل الشعبي «اللي ما يعرف الصقر يشويه»؟', opts: ['جهل قيمة الشيء الثمين', 'حب الصيد', 'كرم الضيافة', 'سرعة الغضب'], ans: 0 },
    { q: 'كم عدد حروف اللغة العربية؟', opts: ['26 حرفاً', '28 حرفاً', '29 حرفاً', '30 حرفاً'], ans: 1 },
    { q: 'بماذا تُلقّب اللغة العربية لتميّزها بحرف فريد؟', opts: ['لغة الضاد', 'لغة العين', 'لغة القاف', 'لغة النون'], ans: 0 },
    { q: 'ما جمع كلمة «دليل» في اللغة العربية؟', opts: ['دلالات', 'أدلة', 'دلائيل', 'مداليل'], ans: 1 },
    { q: 'ما مفرد كلمة «أيام»؟', opts: ['يومية', 'يوم', 'أيم', 'ميم'], ans: 1 },
    { q: 'ما هو الاسم الذي يُطلق على صوت الأسد؟', opts: ['صهيل', 'زئير', 'عواء', 'نهيق'], ans: 1 },
    { q: 'ما هو الاسم الذي يُطلق على صوت الحصان؟', opts: ['صهيل', 'خوار', 'رغاء', 'زئير'], ans: 0 },
    { q: 'ما هو الاسم الذي يُطلق على صوت الإبل؟', opts: ['مواء', 'رغاء', 'ثغاء', 'هديل'], ans: 1 },
    { q: 'ما هو الاسم الذي يُطلق على صوت الحمام؟', opts: ['زقزقة', 'هديل', 'نعيق', 'صفير'], ans: 1 },
    { q: 'ما هو الاسم الذي يُطلق على بيت النمل؟', opts: ['عرين', 'قرية', 'وجار', 'كناس'], ans: 1 },
    { q: 'ما هو الاسم الذي يُطلق على بيت الأسد؟', opts: ['عش', 'عرين', 'جحر', 'وكر'], ans: 1 },
    { q: 'ما المقصود بـ «الضَيغم» في اللغة العربية؟', opts: ['الذئب', 'الأسد', 'النمر', 'الصقر'], ans: 1 },
    { q: 'ما معنى المثل «الجار قبل الدار»؟', opts: ['حُسن الجوار أهم من البيت', 'البناء بسرعة', 'توسعة المنزل', 'السكن في الأدوار العليا'], ans: 0 },
    { q: 'ما معنى المثل «مد رجولك على قد لحافك»؟', opts: ['العيش وفق إمكانياتك', 'النوم مبكراً', 'شراء لحاف كبير', 'المشي طويلاً'], ans: 0 },
    { q: 'ما معنى المثل «من سبق لبق»؟', opts: ['المبادرة تجلب الأفضلية', 'التأني في السفر', 'حفظ الأسرار', 'الجلوس في الخلف'], ans: 0 },
    { q: 'من هو الشاعر العربي صاحب البيت «على قدر أهل العزم تأتي العزائم»؟', opts: ['عنترة بن شداد', 'المتنبي', 'أبو تمام', 'البحتري'], ans: 1 },
    { q: 'ما اسم أول معجم لغوي في تاريخ اللغة العربية (للخليل بن أحمد)؟', opts: ['لسان العرب', 'القاموس المحيط', 'كتاب العين', 'الصحاح'], ans: 2 },
    { q: 'ما ضد كلمة «الشجاعة»؟', opts: ['القوة', 'الجُبن', 'الكرم', 'الحكمة'], ans: 1 },
    { q: 'ما هو الاسم الذي يُطلق على أول ساعات الصباح؟', opts: ['الغسق', 'البكور', 'العتمة', 'الهاجرة'], ans: 1 },
    { q: 'ما معنى كلمة «الهاجرة» في العربية؟', opts: ['نسمة الفجر', 'شدة الحر وقت الظهيرة', 'أول الليل', 'المطر الخفيف'], ans: 1 },
    { q: 'من هو الشاعر الجاهلي المعروف بـ «الملك الضليل» وصاحب أشهر المعلقات؟', opts: ['امرؤ القيس', 'زهير بن أبي سلمى', 'عنترة بن شداد', 'لبيد بن ربيعة'], ans: 0 },
    { q: 'ما معنى المثل «إذا فات الفوت ما ينفع الصوت»؟', opts: ['الندم لا يفيد بعد فوات الأوان', 'الصوت العالي مفيد دائماً', 'الانتظار يجلب الحظ', 'الصمت عند الفرح'], ans: 0 },
    { q: 'ما هو الاسم الذي يُطلق على صغير الناقة؟', opts: ['مُهر', 'حوار', 'شبل', 'جدي'], ans: 1 },
    { q: 'ما هو الاسم الذي يُطلق على صغير الأسد؟', opts: ['شبل', 'فرخ', 'حمل', 'جرو'], ans: 0 },
    { q: 'ما هو الاسم الذي يُطلق على صغير الحصان؟', opts: ['عجل', 'مُهر', 'فصيل', 'ظبي'], ans: 1 },

    // --- جغرافيا عربية وعالمية (35) ---
    { q: 'ما هو أطول نهر في العالم؟', opts: ['الفرات', 'دجلة', 'النيل', 'الأمازون'], ans: 2 },
    { q: 'ما هي عاصمة سلطنة عُمان؟', opts: ['صلالة', 'مسقط', 'صحار', 'نزوى'], ans: 1 },
    { q: 'ما هي أكبر قارة في العالم؟', opts: ['أفريقيا', 'أوروبا', 'آسيا', 'أمريكا الشمالية'], ans: 2 },
    { q: 'ما هي أصغر قارة في العالم من حيث المساحة؟', opts: ['أوروبا', 'أستراليا', 'أمريكا الجنوبية', 'القارة القطبية'], ans: 1 },
    { q: 'ما هو أكبر محيط في العالم؟', opts: ['المحيط الأطلسي', 'المحيط الهندي', 'المحيط الهادئ', 'المحيط المتجمد الشمالي'], ans: 2 },
    { q: 'ما هي عاصمة المملكة الأردنية الهاشمية؟', opts: ['إربد', 'عمّان', 'العقبة', 'الزرقاء'], ans: 1 },
    { q: 'ما هي عاصمة دولة الإمارات العربية المتحدة؟', opts: ['دبي', 'أبوظبي', 'الشارقة', 'العين'], ans: 1 },
    { q: 'ما هي عاصمة دولة قطر؟', opts: ['الوكرة', 'الخور', 'الدوحة', 'لوسيل'], ans: 2 },
    { q: 'ما هي عاصمة مملكة البحرين؟', opts: ['المحرق', 'المنامة', 'الرفاع', 'سترة'], ans: 1 },
    { q: 'ما هي عاصمة دولة الكويت؟', opts: ['الأحمدي', 'الجهراء', 'مدينة الكويت', 'السالمية'], ans: 2 },
    { q: 'ما هي عاصمة المملكة المغربية؟', opts: ['الدار البيضاء', 'مراكش', 'الرباط', 'فاس'], ans: 2 },
    { q: 'ما هي عاصمة الجمهورية التونسية؟', opts: ['سوسة', 'صفاقس', 'تونس', 'القيروان'], ans: 2 },
    { q: 'ما هي أكبر دولة عربية من حيث المساحة؟', opts: ['السعودية', 'الجزائر', 'السودان', 'ليبيا'], ans: 1 },
    { q: 'ما هي أكبر دولة في العالم من حيث المساحة؟', opts: ['كندا', 'الصين', 'روسيا', 'الولايات المتحدة'], ans: 2 },
    { q: 'ما هي أعلى قمة جبلية في العالم؟', opts: ['كليمنجارو', 'إيفرست', 'الألب', 'فوجي'], ans: 1 },
    { q: 'ما هي عاصمة اليابان؟', opts: ['أوساكا', 'كيوتو', 'طوكيو', 'هيروشيما'], ans: 2 },
    { q: 'ما هي عاصمة تركيا؟', opts: ['إسطنبول', 'أنقرة', 'إزمير', 'أنطاليا'], ans: 1 },
    { q: 'ما هي عاصمة إيطاليا؟', opts: ['ميلانو', 'فينيسيا', 'روما', 'نابولي'], ans: 2 },
    { q: 'ما هي عاصمة إسبانيا؟', opts: ['برشلونة', 'مدريد', 'إشبيلية', 'فالنسيا'], ans: 1 },
    { q: 'ما هي عاصمة سويسرا؟', opts: ['زيورخ', 'جنيف', 'برن', 'بازل'], ans: 2 },
    { q: 'ما هي عاصمة أستراليا؟', opts: ['سيدني', 'ملبورن', 'كانبرا', 'بريزبن'], ans: 2 },
    { q: 'ما هي عاصمة كندا؟', opts: ['تورونتو', 'فانكوفر', 'أوتاوا', 'مونتريال'], ans: 2 },
    { q: 'ما هي عاصمة البرازيل؟', opts: ['ريو دي جانيرو', 'ساو باولو', 'برازيليا', 'سلفادور'], ans: 2 },
    { q: 'ما اسم المضيق الذي يربط بين البحر الأحمر وخليج عدن؟', opts: ['مضيق هرمز', 'مضيق باب المندب', 'مضيق جبل طارق', 'مضيق البوسفور'], ans: 1 },
    { q: 'ما اسم المضيق الذي يربط الخليج العربي ببحر عُمان؟', opts: ['مضيق باب المندب', 'مضيق هرمز', 'مضيق تيران', 'مضيق ملقا'], ans: 1 },
    { q: 'ما اسم القناة التي تربط بين البحر الأبيض المتوسط والبحر الأحمر؟', opts: ['قناة بنما', 'قناة السويس', 'قناة كييل', 'قناة كورنث'], ans: 1 },
    { q: 'في أي دولة تقع مدينة البتراء الوردية الأثرية؟', opts: ['مصر', 'الأردن', 'سوريا', 'لبنان'], ans: 1 },
    { q: 'في أي دولة تقع أهرامات الجيزة؟', opts: ['السودان', 'مصر', 'ليبيا', 'تونس'], ans: 1 },
    { q: 'ما هي أكثر قارة تضم دولاً في العالم؟', opts: ['آسيا', 'أوروبا', 'أفريقيا', 'أمريكا الشمالية'], ans: 2 },
    { q: 'ما هو البحر الذي لا يعيش فيه السمك بسبب ملوحته العالية جداً؟', opts: ['البحر الأحمر', 'البحر الأسود', 'البحر الميت', 'بحر العرب'], ans: 2 },
    { q: 'ما هي الدولة المُلقّبة بأرض الشمس المشرقة؟', opts: ['الصين', 'اليابان', 'كوريا الجنوبية', 'تايلاند'], ans: 1 },
    { q: 'في أي قارة تقع غابات الأمازون؟', opts: ['أفريقيا', 'آسيا', 'أمريكا الجنوبية', 'أستراليا'], ans: 2 },
    { q: 'ما هي الدولة التي تقع في قارتين (آسيا وأوروبا) معاً؟', opts: ['اليونان', 'تركيا', 'إيطاليا', 'المغرب'], ans: 1 },
    { q: 'ما هي عاصمة ماليزيا؟', opts: ['جاكرتا', 'كوالالمبور', 'بانكوك', 'سنغافورة'], ans: 1 },
    { q: 'ما هي عاصمة إندونيسيا؟', opts: ['مانيلا', 'هانوي', 'جاكرتا', 'كوالالمبور'], ans: 2 },

    // --- علوم وجسم الإنسان والفضاء (35) ---
    { q: 'ما هو أكبر كوكب في المجموعة الشمسية؟', opts: ['الأرض', 'زحل', 'المشتري', 'المريخ'], ans: 2 },
    { q: 'ما هو أقرب كوكب إلى الشمس؟', opts: ['الزهرة', 'عطارد', 'المريخ', 'الأرض'], ans: 1 },
    { q: 'أي كوكب يُعرف بالكوكب الأحمر؟', opts: ['زحل', 'المريخ', 'الزهرة', 'نبتون'], ans: 1 },
    { q: 'أي كوكب يشتهر بحلقاته الواضحة والجميلة؟', opts: ['المشتري', 'زحل', 'أورانوس', 'عطارد'], ans: 1 },
    { q: 'كم عدد كواكب المجموعة الشمسية؟', opts: ['7 كواكب', '8 كواكب', '9 كواكب', '10 كواكب'], ans: 1 },
    { q: 'ما هي الصيغة الكيميائية للماء؟', opts: ['CO2', 'H2O', 'O2', 'NaCl'], ans: 1 },
    { q: 'ما هو الغاز الذي نتنفسه ويحتاجه الجسم للحياة؟', opts: ['النيتروجين', 'الأكسجين', 'ثاني أكسيد الكربون', 'الهيليوم'], ans: 1 },
    { q: 'ما هو أكثر غاز وفرةً في الغلاف الجوي للأرض؟', opts: ['الأكسجين', 'النيتروجين', 'الهيدروجين', 'الأرجون'], ans: 1 },
    { q: 'ما هو العضو الذي يضخ الدم إلى جميع أنحاء جسم الإنسان؟', opts: ['الكبد', 'الرئتان', 'القلب', 'المعدة'], ans: 2 },
    { q: 'كم عدد العظام في جسم الإنسان البالغ؟', opts: ['180 عظمة', '206 عظمات', '250 عظمة', '300 عظمة'], ans: 1 },
    { q: 'ما هو أكبر عضو في جسم الإنسان؟', opts: ['الكبد', 'الدماغ', 'الجلد', 'الرئتان'], ans: 2 },
    { q: 'ما هو الفيتامين الذي يصنعه الجسم عند التعرض لأشعة الشمس؟', opts: ['فيتامين A', 'فيتامين C', 'فيتامين D', 'فيتامين K'], ans: 2 },
    { q: 'في أي درجة مئوية يغلي الماء النقي عند مستوى سطح البحر؟', opts: ['80 درجة', '90 درجة', '100 درجة', '120 درجة'], ans: 2 },
    { q: 'في أي درجة مئوية يتجمد الماء النقي؟', opts: ['صفر مئوي', '5 درجات', '-10 درجات', '10 درجات'], ans: 0 },
    { q: 'ما هو المعدن السائل الوحيد في درجة حرارة الغرفة؟', opts: ['الحديد', 'الزئبق', 'الألمنيوم', 'النحاس'], ans: 1 },
    { q: 'ما هو الرمز الكيميائي للذهب؟', opts: ['Ag', 'Au', 'Fe', 'Cu'], ans: 1 },
    { q: 'ما هو الرمز الكيميائي للحديد؟', opts: ['Fe', 'Hg', 'Zn', 'Pb'], ans: 0 },
    { q: 'ما هو أقسى مادة طبيعية معروفة على وجه الأرض؟', opts: ['الحديد', 'الألماس', 'الجرانيت', 'الذهب'], ans: 1 },
    { q: 'كم تستغرق الأرض لإتمام دورة كاملة حول محورها؟', opts: ['12 ساعة', '24 ساعة', '7 أيام', '365 يوماً'], ans: 1 },
    { q: 'كم تستغرق الأرض لإتمام دورة كاملة حول الشمس؟', opts: ['30 يوماً', '180 يوماً', '365 يوماً وربع', '400 يوم'], ans: 2 },
    { q: 'ما هي الظاهرة التي تحدث عندما يقع القمر بين الأرض والشمس؟', opts: ['خسوف القمر', 'كسوف الشمس', 'المد والجزر', 'الشفق القطبي'], ans: 1 },
    { q: 'ما هي فصيلة الدم التي تُعرف بالمانح العام (لخلايا الدم الحمراء)؟', opts: ['AB+', 'O-', 'A+', 'B-'], ans: 1 },
    { q: 'ما هو العضو المسؤول عن تنقية الدم وإنتاج البول؟', opts: ['الطحال', 'الكليتان', 'البنكرياس', 'المرارة'], ans: 1 },
    { q: 'كم عدد الأسنان الدائمة في فم الإنسان البالغ عادةً؟', opts: ['24 سناً', '28 سناً', '32 سناً', '36 سناً'], ans: 2 },
    { q: 'ما هي العملية التي يصنع بها النبات غذاءه باستخدام ضوء الشمس؟', opts: ['التبخر', 'البناء الضوئي', 'التنفس الخلوي', 'التقطير'], ans: 1 },
    { q: 'ما هو العضو المسؤول عن حاسة التوازن في جسم الإنسان؟', opts: ['الأذن الداخلية', 'الأنف', 'اللسان', 'المعدة'], ans: 0 },
    { q: 'ما هي وحدة قياس شدة التيار الكهربائي؟', opts: ['الفولت', 'الأمبير', 'الأوم', 'الواط'], ans: 1 },
    { q: 'ما هو أسرع شيء في الكون؟', opts: ['الصوت', 'الضوء', 'الرياح', 'الصاروخ'], ans: 1 },
    { q: 'أي جزء من العين يتحكم في كمية الضوء الداخلة إليها؟', opts: ['القرنية', 'القزحية والبؤبؤ', 'العصب البصري', 'الجفن'], ans: 1 },
    { q: 'ما هو الغاز الذي تستخدمه النباتات في عملية البناء الضوئي؟', opts: ['الأكسجين', 'ثاني أكسيد الكربون', 'النيتروجين', 'الميثان'], ans: 1 },
    { q: 'ما اسم المجرة التي ينتمي إليها كوكب الأرض؟', opts: ['أندروميدا', 'درب التبانة', 'المثلث', 'السديم الأعظم'], ans: 1 },
    { q: 'أي عضو في جسم الإنسان يفرز هرمون الإنسولين؟', opts: ['الكبد', 'البنكرياس', 'المعدة', 'الكلى'], ans: 1 },
    { q: 'ما هو الجزء الذي يربط العضلات بالعظام؟', opts: ['الغضروف', 'الوتر', 'الوريد', 'الجلد'], ans: 1 },
    { q: 'ما هو الملح الشائع المستخدم في الطعام كيميائياً؟', opts: ['كلوريد الصوديوم', 'كربونات الكالسيوم', 'كبريتات النحاس', 'نترات البوتاسيوم'], ans: 0 },
    { q: 'ما هي درجة حرارة جسم الإنسان الطبيعية تقريباً؟', opts: ['35 درجة مئوية', '37 درجة مئوية', '39 درجة مئوية', '40 درجة مئوية'], ans: 1 },

    // --- حيوانات وطبيعة ونباتات (20) ---
    { q: 'ما هو أسرع حيوان بري في العالم؟', opts: ['الأسد', 'الفهد الصياد', 'الغزال', 'الحصان'], ans: 1 },
    { q: 'ما هو أضخم حيوان عاش على كوكب الأرض؟', opts: ['الفيل الأفريقي', 'الحوت الأزرق', 'القرش الأبيض', 'الزرافة'], ans: 1 },
    { q: 'ما هو أطول حيوان بري في العالم؟', opts: ['الفيل', 'الجمل', 'الزرافة', 'النعامة'], ans: 2 },
    { q: 'ما هو الحيوان المُلقّب بسفينة الصحراء؟', opts: ['الحصان', 'الجمل', 'المها', 'الوعل'], ans: 1 },
    { q: 'ما هو الطائر الذي لا يستطيع الطيران ولكنه أسرع طائر جرياً على الأرض؟', opts: ['البطريق', 'النعامة', 'الطاووس', 'النسر'], ans: 1 },
    { q: 'كم عدد قلوب الأخطبوط؟', opts: ['قلب واحد', 'قلبان', '3 قلوب', '4 قلوب'], ans: 2 },
    { q: 'ما هي الحشرة التي تنتج العسل؟', opts: ['الفراشة', 'النحلة', 'الدبور', 'النملة'], ans: 1 },
    { q: 'أي طائر يستطيع الطيران للخلف؟', opts: ['الصقر', 'الطنان', 'البومة', 'الهدهد'], ans: 1 },
    { q: 'كم عدد أرجل العنكبوت؟', opts: ['6 أرجل', '8 أرجل', '10 أرجل', '12 رجلاً'], ans: 1 },
    { q: 'كم عدد أرجل النملة (والحشرات عموماً)؟', opts: ['4 أرجل', '6 أرجل', '8 أرجل', '10 أرجل'], ans: 1 },
    { q: 'ما هو الحيوان الثديي الوحيد القادر على الطيران الحقيقي؟', opts: ['السنجاب الطائر', 'الخفاش', 'البطريق', 'البومة'], ans: 1 },
    { q: 'ما هي الشجرة التي تُنتج التمر؟', opts: ['الزيتون', 'النخيل', 'السدر', 'الرمان'], ans: 1 },
    { q: 'ما هو الحيوان البري الوطني الرمزي في الجزيرة العربية المعروف بجماله وقرونه الطويلة؟', opts: ['المها العربي', 'الكنغر', 'الباندا', 'الدب القطبي'], ans: 0 },
    { q: 'بأي عضو يتنفس السمك تحت الماء؟', opts: ['الرئتان', 'الخياشيم', 'الزعانف', 'الذيل'], ans: 1 },
    { q: 'أي حيوان يغيّر لون جلده للتمويه والتواصل؟', opts: ['السلحفاة', 'الحرباء', 'الضب', 'القنفذ'], ans: 1 },
    { q: 'ما هو أكبر طائر جارح في العالم من حيث باع الجناحين؟', opts: ['البومة', 'كندور الأنديز', 'العصفور الدوري', 'الهدهد'], ans: 1 },
    { q: 'أي طائر يُعد رمزاً عالمياً للسلام؟', opts: ['الحمامة البيضاء', 'الغراب', 'الصقر', 'البومة'], ans: 0 },
    { q: 'ما هي الفاكهة التي تُعرف بـ «ملك الفواكه» في جنوب شرق آسيا؟', opts: ['التفاح', 'الدوريان', 'العنب', 'التين'], ans: 1 },
    { q: 'أي حيوان بحري يُعتبر من الثدييات وليس من الأسماك؟', opts: ['القرش', 'الدلفين', 'التونة', 'السلمون'], ans: 1 },
    { q: 'كم مدة حمل أنثى الفيل تقريباً (الأطول بين الثدييات البرية)؟', opts: ['9 أشهر', '12 شهراً', '22 شهراً', '36 شهراً'], ans: 2 },

    // --- تاريخ عام وتقنية ورياضة وثقافة عامة (20) ---
    { q: 'كم عدد لاعبي فريق كرة القدم الواحد داخل الملعب؟', opts: ['9 لاعبين', '10 لاعبين', '11 لاعباً', '12 لاعباً'], ans: 2 },
    { q: 'كم مدة شوط واحد في مباراة كرة القدم الرسمية (بدون الوقت الإضافي)؟', opts: ['30 دقيقة', '40 دقيقة', '45 دقيقة', '60 دقيقة'], ans: 2 },
    { q: 'في أي عام ستستضيف المملكة العربية السعودية بطولة كأس العالم FIFA؟', opts: ['2026م', '2030م', '2034م', '2038م'], ans: 2 },
    { q: 'كم عدد مربعات رقعة الشطرنج؟', opts: ['36 مربعاً', '49 مربعاً', '64 مربعاً', '81 مربعاً'], ans: 2 },
    { q: 'كل كم سنة تُقام بطولة كأس العالم لكرة القدم؟', opts: ['كل سنتين', 'كل 3 سنوات', 'كل 4 سنوات', 'كل 5 سنوات'], ans: 2 },
    { q: 'كم عدد ألوان قوس قزح الأساسية؟', opts: ['5 ألوان', '6 ألوان', '7 ألوان', '8 ألوان'], ans: 2 },
    { q: 'ما هو اللون الناتج عن خلط اللونين الأزرق والأصفر؟', opts: ['البنفسجي', 'البرتقالي', 'الأخضر', 'البني'], ans: 2 },
    { q: 'ما هو اللون الناتج عن خلط اللونين الأحمر والأصفر؟', opts: ['الأخضر', 'البرتقالي', 'البنفسجي', 'الرمادي'], ans: 1 },
    { q: 'كم ثانية في الساعة الواحدة؟', opts: ['600 ثانية', '1800 ثانية', '3600 ثانية', '7200 ثانية'], ans: 2 },
    { q: 'كم يوماً في السنة الكبيسة الميلادية؟', opts: ['364 يوماً', '365 يوماً', '366 يوماً', '367 يوماً'], ans: 2 },
    { q: 'ما هو الشهر الميلادي الوحيد الذي يقل عدد أيامه عن 30 يوماً؟', opts: ['يناير', 'فبراير', 'أبريل', 'يونيو'], ans: 1 },
    { q: 'كم زاوية قائمة في المربع؟', opts: ['زاويتان', '3 زوايا', '4 زوايا', '6 زوايا'], ans: 2 },
    { q: 'ما هو مجموع زوايا المثلث الداخلية بالدرجات؟', opts: ['90 درجة', '180 درجة', '270 درجة', '360 درجة'], ans: 1 },
    { q: 'كم متراً في الكيلومتر الواحد؟', opts: ['100 متر', '500 متر', '1000 متر', '10000 متر'], ans: 2 },
    { q: 'كم غراماً في الكيلوغرام الواحد؟', opts: ['100 غرام', '500 غرام', '1000 غرام', '2000 غرام'], ans: 2 },
    { q: 'من هو العالم المسلم الشهير الذي أُسّس على يديه علم الجبر؟', opts: ['ابن سينا', 'الخوارزمي', 'ابن الهيثم', 'الرازي'], ans: 1 },
    { q: 'من هو العالم المسلم الذي يُعد مؤسس علم البصريات الحديث؟', opts: ['ابن الهيثم', 'جابر بن حيان', 'الإدريسي', 'الفارابي'], ans: 0 },
    { q: 'ما اسم الاختراع الذي يُستخدم لقياس درجة الحرارة؟', opts: ['البارومتر', 'الترمومتر', 'البوصلة', 'المنظار'], ans: 1 },
    { q: 'إلى أي اتجاه تشير إبرة البوصلة المغناطيسية دائماً؟', opts: ['الشرق', 'الغرب', 'الشمال', 'الجنوب'], ans: 2 },
    { q: 'كم عدد الحلقات في شعار الألعاب الأولمبية؟', opts: ['4 حلقات', '5 حلقات', '6 حلقات', '7 حلقات'], ans: 1 }
  ];

  function getSprintDayIndex(dateKey) {
    const parts = String(dateKey || getTodayKey()).split('-').map(Number);
    const utc = Date.UTC(parts[0] || 2026, (parts[1] || 1) - 1, parts[2] || 1);
    const epoch = Date.UTC(2026, 11, 31); // 2026-12-31
    const diff = Math.floor((utc - epoch) / 86400000);
    return diff >= 0 ? diff : Math.abs(diff);
  }

  // Non-repeating 3-band cyclic deck:
  // - All 210 questions appear once per 42-day cycle (0 repeats within any cycle)
  // - Even across cycle boundaries, 3 disjoint 70-question bands guarantee >= 29 days minimum gap forever!
  function getTodaySprintQuestions(dateKey = null) {
    const dk = dateKey || getTodayKey();
    const master = seededShuffle(SPRINT_BANK, 'sprint_master_v61');
    const bandSize = Math.floor(master.length / 3); // 70 questions (14 days per band)
    const usable = bandSize * 3; // 210
    const daysPerCycle = Math.max(1, Math.floor(usable / SPRINT_DAILY_COUNT)); // 42 days
    const dayIdx = getSprintDayIndex(dk);
    const cycle = Math.floor(dayIdx / daysPerCycle);
    const slot = dayIdx % daysPerCycle;
    const deck = [
      ...seededShuffle(master.slice(0, bandSize), `sprint_v61_c${cycle}_b0`),
      ...seededShuffle(master.slice(bandSize, bandSize * 2), `sprint_v61_c${cycle}_b1`),
      ...seededShuffle(master.slice(bandSize * 2, usable), `sprint_v61_c${cycle}_b2`)
    ];
    const start = slot * SPRINT_DAILY_COUNT;
    return deck.slice(start, start + SPRINT_DAILY_COUNT).map((item, i) => {
      const indexed = item.opts.map((text, idx) => ({ text, isAns: idx === item.ans }));
      const shOpts = seededShuffle(indexed, `sprint_opts_v61_${dk}_${i}`);
      return {
        q: item.q,
        opts: shOpts.map(o => o.text),
        ans: shOpts.findIndex(o => o.isAns)
      };
    });
  }

  function loadSprintState() {
    const playDate = getActivePlayDateKey('sprint');
    const key = `${userKeyPrefix()}_sprint_${playDate}`;
    try {
      const saved = JSON.parse(localStorage.getItem(key) || 'null');
      if (saved && saved.date === playDate) return saved;
    } catch (e) {}
    const init = { date: playDate, status: 'ready', idx: 0, correct: 0, total: SPRINT_DAILY_COUNT, timeLeft: 60, elapsed: 0, results: [] };
    try { localStorage.setItem(key, JSON.stringify(init)); } catch (e) {}
    return init;
  }

  function saveSprintState(st) {
    const playDate = (st && st.date) || getActivePlayDateKey('sprint');
    try { localStorage.setItem(`${userKeyPrefix()}_sprint_${playDate}`, JSON.stringify(st)); } catch (e) {}
  }

  function getLiveSprintTiming(st) {
    if (!st) return { elapsed: 0, timeLeft: 60 };
    if (st.status === 'done') {
      const el = Math.min(60, Math.max(0, Number(st.elapsed || 0)));
      return { elapsed: el, timeLeft: Math.max(0, 60 - el) };
    }
    if (st.status === 'playing' && st.startedAtMs) {
      const el = Math.min(60, Math.max(0, Math.floor((Date.now() - Number(st.startedAtMs)) / 1000)));
      return { elapsed: el, timeLeft: Math.max(0, 60 - el) };
    }
    const tl = Math.max(0, Math.min(60, Number(st.timeLeft ?? 60)));
    return { elapsed: Math.max(0, 60 - tl), timeLeft: tl };
  }

  function startSprintClockIfNeeded() {
    if (sprintTimer) clearInterval(sprintTimer);
    const st = loadSprintState();
    if (st.status !== 'playing') return;
    if (!st.startedAtMs) {
      st.startedAtMs = Date.now() - (Number(st.elapsed || 0) * 1000);
      saveSprintState(st);
    }
    const updateDom = () => {
      const cur = loadSprintState();
      if (cur.status !== 'playing') { clearInterval(sprintTimer); sprintTimer = null; return; }
      const t = getLiveSprintTiming(cur);
      if (t.timeLeft <= 0) {
        cur.timeLeft = 0;
        cur.elapsed = 60;
        finishSprint(cur);
        return;
      }
      const tEl = document.getElementById('dailySprintTime');
      if (tEl) tEl.textContent = t.timeLeft + ' ث';
    };
    updateDom();
    sprintTimer = setInterval(updateDom, 250);
  }

  function finishSprint(st) {
    clearDailyTimers();
    const wasCatchup = isCatchupActive('sprint');
    const playDate = (st && st.date) || getActivePlayDateKey('sprint');
    const totalQ = Number(st.total) || SPRINT_DAILY_COUNT;
    st.total = totalQ;
    if (st.startedAtMs) {
      st.elapsed = Math.min(60, Math.max(1, Math.round((Date.now() - Number(st.startedAtMs)) / 1000)));
      st.timeLeft = Math.max(0, 60 - st.elapsed);
    } else {
      st.elapsed = Math.min(60, Math.max(1, Number(st.elapsed || 1)));
      st.timeLeft = Math.max(0, 60 - st.elapsed);
    }
    st.status = 'done';
    saveSprintState(st);
    markDailyDone('sprint', { isCatchup: wasCatchup });
    const ptsPerQ = Math.round(750 / totalQ);
    const score = st.correct * ptsPerQ + (st.correct > 0 ? st.timeLeft * 5 : 0);
    if (st.correct === totalQ) DarUI.celebrate();
    if (score > 0) {
      DarAPI.saveGameScore('تحدي 60 ثانية', score, `${st.correct}/${totalQ} في ${st.elapsed}ث`, wasCatchup ? { dateOverride: playDate } : {})
        .then(() => {
          if (window.DarViews && DarViews.Games) DarViews.Games.render();
          if (window.DarApp && DarApp.refreshData) DarApp.refreshData(false);
        })
        .catch(() => {});
    }
    DarViews.Games.render();
  }

  function startSprint() {
    const st = loadSprintState();
    if (st.status !== 'ready') return;
    st.status = 'playing';
    st.total = SPRINT_DAILY_COUNT;
    st.startedAtMs = Date.now();
    st.timeLeft = 60;
    st.elapsed = 0;
    saveSprintState(st);
    startSprintClockIfNeeded();
    DarViews.Games.render();
  }

  function answerSprint(choiceIdx) {
    const st = loadSprintState();
    if (st.status !== 'playing') return;
    if (!st.startedAtMs) st.startedAtMs = Date.now() - (Number(st.elapsed || 0) * 1000);
    const qs = getTodaySprintQuestions(st.date || getActivePlayDateKey('sprint'));
    st.total = qs.length;
    const curQ = qs[st.idx];
    if (!curQ) return;
    const isRight = choiceIdx === curQ.ans;
    if (isRight) {
      st.correct += 1;
      DarUI.playSound('correct');
    } else {
      DarUI.playSound('wrong');
    }
    st.results.push(isRight ? '✅' : '❌');
    st.idx += 1;
    const live = getLiveSprintTiming(st);
    st.elapsed = live.elapsed;
    st.timeLeft = live.timeLeft;
    if (st.idx >= qs.length) {
      finishSprint(st);
    } else {
      saveSprintState(st);
      DarViews.Games.render();
    }
  }

  function renderSprint() {
    const playDate = getActivePlayDateKey('sprint');
    const isCatchup = isCatchupActive('sprint');
    const st = loadSprintState();
    if (st.status !== 'done' && !isCatchup) {
      const lockedHtml = renderCloudDoneIfLocked('sprint', '⚡ تحدي الـ 60 ثانية اليومي');
      if (lockedHtml) return lockedHtml;
    }
    const qs = getTodaySprintQuestions(playDate);
    const isAdmin = DarState.isAdmin();

    if (st.status === 'ready') {
      return `
        ${renderCatchupBannerHtml('sprint')}
        <div class="card stack-md" style="text-align:center;">
          <div style="font-size:48px;">⚡</div>
          <h3 style="margin:0;font-size:19px;font-weight:800;color:var(--se-navy-900);">
            ${isCatchup ? `تحدي الـ 60 ثانية — جولة أمس (${playDate})` : 'تحدي الـ 60 ثانية اليومي'}
          </h3>
          <p class="text-sm text-muted" style="margin:0;line-height:1.7;">
            ${SPRINT_DAILY_COUNT} أسئلة جديدة ومتنوعة كل يوم للجميع — لديك <strong>محاولة واحدة فقط</strong> في 60 ثانية!<br/>
            كلما جاوبت صح وأسرع، أخذت تاج اليوم 👑
          </p>
          <button class="btn btn-primary btn-block" style="padding:14px;font-size:15.5px;" onclick="DarDailyGames.startSprint()">
            ${isCatchup ? '⏳ ابدأ جولة أمس الآن!' : '⚡ ابدأ التحدي الآن!'}
          </button>
        </div>
      `;
    }

    if (st.status === 'playing') {
      const curQ = qs[st.idx];
      const liveT = getLiveSprintTiming(st);
      return `
        ${renderCatchupBannerHtml('sprint')}
        <div class="card stack-md">
          <div class="row-between">
            <span class="badge badge-navy">السؤال ${st.idx + 1} من ${qs.length}</span>
            <span class="badge badge-danger" style="font-size:13px;">⏱ <strong id="dailySprintTime">${liveT.timeLeft} ث</strong></span>
          </div>
          <h3 style="margin:4px 0;font-size:17.5px;font-weight:800;color:var(--se-navy-900);line-height:1.55;">
            ${DarState.esc(curQ.q)}
          </h3>
          <div class="stack-sm">
            ${curQ.opts.map((opt, idx) => `
              <button type="button" class="btn btn-soft btn-block" style="justify-content:flex-start;padding:13px 15px;font-size:14.5px;text-align:right;" onclick="DarDailyGames.answerSprint(${idx})">
                <span class="badge badge-navy" style="min-width:24px;justify-content:center;">${idx + 1}</span>
                <span>${DarState.esc(opt)}</span>
              </button>
            `).join('')}
          </div>
        </div>
      `;
    }

    const totalQ = Number(st.total) || (Array.isArray(st.results) && st.results.length ? st.results.length : SPRINT_DAILY_COUNT);
    return `
      ${renderCatchupBannerHtml('sprint')}
      <div class="card stack-md" style="text-align:center;">
        <div style="font-size:48px;">${st.correct === totalQ ? '👑' : st.correct >= Math.ceil(totalQ * 0.6) ? '🎉' : '💪'}</div>
        <h3 style="margin:0;font-size:19px;font-weight:800;color:var(--se-navy-900);">
          نتيجتك اليوم: ${st.correct} من ${totalQ}
        </h3>
        <p class="text-sm text-muted" style="margin:0;">
          ${st.results.join('  ')} • الوقت: <strong>${st.elapsed} ثانية</strong>
        </p>
        <button class="btn btn-whatsapp btn-block" onclick="DarDailyGames.shareSprintWhatsapp()">
          ${DarIcons.get('whatsapp', 16)} شارك نتيجتك في قروب العائلة
        </button>
        ${isAdmin ? `<button class="btn btn-soft btn-xs" onclick="DarDailyGames.resetTodayForAdminTest('sprint')">↺ إعادة للتجربة (أدمن)</button>` : ''}
      </div>
    `;
  }

  function shareSprintWhatsapp() {
    const st = loadSprintState();
    const totalQ = Number(st.total) || (Array.isArray(st.results) && st.results.length ? st.results.length : SPRINT_DAILY_COUNT);
    const streak = getStreakInfo().streak;
    const msg = `⚡ تحدي الـ 60 ثانية — دار سَرَّة (${getTodayKey()})\nالنتيجة: ${st.correct}/${totalQ} ${st.results.join('')}\n⏱ الوقت: ${st.elapsed} ثانية\n🔥 سلسلة التزامي: ${streak} ${streak === 1 ? 'يوم' : 'أيام'}\n${window.DAR_CONFIG.APP_URL}`;
    DarUI.openWhatsappShare(msg);
  }

  // ================= 4) ذاكرة اليوم (Daily Seeded 12-Card Memory Match + 6 Family Photos Option) =================
  const MEMORY_SETS = [
    ['☕', '🌴', '🐪', '🏰', '🌙', '🦅'],
    ['🌹', '🎁', '🏆', '💎', '⭐', '🍉'],
    ['🍯', '🫖', '🧭', '⛺', '🌅', '🦁']
  ];

  // STRICT RULE: Only use family photos if Admin explicitly scheduled exact 6 valid photos for dateKey!
  function getTodayMemoryDeck(dateKey = null) {
    const dk = dateKey || getTodayKey();
    const schedule = getGamePhotoSchedule();
    const chosenIds = Array.isArray(schedule.memory && schedule.memory[dk]) ? schedule.memory[dk] : [];
    if (chosenIds.length === 6) {
      const album = getUnifiedPhotoAlbum();
      const albumMap = new Map(album.map(p => [p.id, p]));
      const uniqueValid = [];
      const seen = new Set();
      chosenIds.forEach(id => {
        if (!seen.has(id) && albumMap.has(id) && albumMap.get(id).url) {
          seen.add(id);
          uniqueValid.push(albumMap.get(id));
        }
      });
      if (uniqueValid.length === 6) {
        const items = uniqueValid.map(p => ({ key: p.id, type: 'photo', url: p.url, title: p.title || '' }));
        return {
          mode: 'photo',
          sig: 'photo:' + uniqueValid.map(p => p.id).join(','),
          items
        };
      }
    }
    const parts = dk.split('-').map(Number);
    const idx = Math.floor(Date.UTC(parts[0], parts[1] - 1, parts[2]) / 86400000);
    const setIdx = Math.abs(idx) % MEMORY_SETS.length;
    const icons = MEMORY_SETS[setIdx];
    return {
      mode: 'emoji',
      sig: 'emoji:' + setIdx,
      items: icons.map(ico => ({ key: ico, type: 'emoji', icon: ico }))
    };
  }

  function loadMemoryState() {
    const playDate = getActivePlayDateKey('memory');
    const key = `${userKeyPrefix()}_memory_${playDate}`;
    const todayDeck = getTodayMemoryDeck(playDate);
    try {
      const saved = JSON.parse(localStorage.getItem(key) || 'null');
      if (
        saved &&
        saved.date === playDate &&
        saved.deckSig === todayDeck.sig &&
        Array.isArray(saved.deck) &&
        saved.deck.length === 12 &&
        saved.deck[0] &&
        typeof saved.deck[0] === 'object' &&
        saved.deck[0].key
      ) {
        return saved;
      }
    } catch (e) {}

    const pairs = todayDeck.items.concat(todayDeck.items).map(c => Object.assign({}, c));
    const deck = seededShuffle(pairs, `mem_${playDate}_${todayDeck.sig}`);
    const init = {
      date: playDate,
      deckMode: todayDeck.mode,
      deckSig: todayDeck.sig,
      deck,
      matched: [],
      flipped: [],
      flips: 0,
      seconds: 0,
      startedAtMs: 0,
      started: false,
      status: 'playing'
    };
    try { localStorage.setItem(key, JSON.stringify(init)); } catch (e) {}
    return init;
  }

  function saveMemoryState(st) {
    const playDate = (st && st.date) || getActivePlayDateKey('memory');
    try { localStorage.setItem(`${userKeyPrefix()}_memory_${playDate}`, JSON.stringify(st)); } catch (e) {}
  }

  function getLiveMemorySeconds(st) {
    if (!st) return 0;
    if (st.status === 'won') return Math.max(0, Number(st.seconds || 0));
    if (st.started && st.startedAtMs) {
      return Math.max(0, Math.floor((Date.now() - Number(st.startedAtMs)) / 1000));
    }
    return Math.max(0, Number(st.seconds || 0));
  }

  function startMemoryClockIfNeeded() {
    if (memTimer) clearInterval(memTimer);
    const st = loadMemoryState();
    if (st.status !== 'playing' || !st.started) return;
    if (!st.startedAtMs) {
      st.startedAtMs = Date.now() - (Number(st.seconds || 0) * 1000);
      saveMemoryState(st);
    }
    const updateDom = () => {
      const cur = loadMemoryState();
      if (cur.status !== 'playing') { clearInterval(memTimer); memTimer = null; return; }
      const sec = getLiveMemorySeconds(cur);
      const el = document.getElementById('dailyMemTimer');
      if (el) el.textContent = formatSec(sec);
    };
    updateDom();
    memTimer = setInterval(updateDom, 250);
  }

  function flipMemoryCard(idx) {
    if (memLock) return;
    const st = loadMemoryState();
    if (st.status !== 'playing') return;
    if (st.matched.includes(idx) || st.flipped.includes(idx)) return;

    if (!st.started) {
      st.started = true;
      st.startedAtMs = Date.now();
      saveMemoryState(st);
      startMemoryClockIfNeeded();
    } else if (!st.startedAtMs) {
      st.startedAtMs = Date.now() - (Number(st.seconds || 0) * 1000);
    }

    st.flipped.push(idx);
    if (st.flipped.length < 2) {
      st.seconds = getLiveMemorySeconds(st);
      saveMemoryState(st);
      DarUI.playSound('point');
      DarViews.Games.render();
      return;
    }

    st.flips += 1;
    const [a, b] = st.flipped;
    const keyA = st.deck[a] && st.deck[a].key;
    const keyB = st.deck[b] && st.deck[b].key;
    if (keyA && keyA === keyB) {
      st.matched.push(a, b);
      st.flipped = [];
      DarUI.playSound('correct');
      if (st.matched.length === 12) {
        const wasCatchup = isCatchupActive('memory');
        const playDate = (st && st.date) || getActivePlayDateKey('memory');
        st.status = 'won';
        st.seconds = st.startedAtMs
          ? Math.max(1, Math.round((Date.now() - Number(st.startedAtMs)) / 1000))
          : Math.max(1, Number(st.seconds || 1));
        clearDailyTimers();
        const score = Math.max(150, 1000 - st.flips * 28 - st.seconds * 4);
        saveMemoryState(st);
        markDailyDone('memory', { isCatchup: wasCatchup });
        DarUI.celebrate();
        DarAPI.saveGameScore('ذاكرة اليوم', score, `${st.flips} قلبة • ${formatSec(st.seconds)}`, wasCatchup ? { dateOverride: playDate } : {})
          .then(() => {
            if (window.DarViews && DarViews.Games) DarViews.Games.render();
            if (window.DarApp && DarApp.refreshData) DarApp.refreshData(false);
          })
          .catch(() => {});
        DarViews.Games.render();
        return;
      } else {
        st.seconds = getLiveMemorySeconds(st);
      }
      saveMemoryState(st);
      DarViews.Games.render();
    } else {
      st.seconds = getLiveMemorySeconds(st);
      saveMemoryState(st);
      memLock = true;
      DarViews.Games.render();
      setTimeout(() => {
        const cur = loadMemoryState();
        cur.flipped = [];
        cur.seconds = getLiveMemorySeconds(cur);
        saveMemoryState(cur);
        memLock = false;
        DarViews.Games.render();
      }, 680);
    }
  }

  function renderMemory() {
    const playDate = getActivePlayDateKey('memory');
    const isCatchup = isCatchupActive('memory');
    const st = loadMemoryState();
    if (st.status !== 'won' && !isCatchup) {
      const lockedHtml = renderCloudDoneIfLocked('memory', '🃏 ذاكرة اليوم');
      if (lockedHtml) return lockedHtml;
    }
    const isAdmin = DarState.isAdmin();
    const isPhotoMode = st.deckMode === 'photo';
    const albumCount = getUnifiedPhotoAlbum().length;

    // Preload unique family photo URLs invisibly for zero-flicker card flips
    const preloadHtml = isPhotoMode
      ? `<div class="hidden" aria-hidden="true">${Array.from(new Set(st.deck.map(c => c.url).filter(Boolean))).map(u => `<img src="${DarState.esc(u)}" alt="" />`).join('')}</div>`
      : '';

    return `
      ${renderCatchupBannerHtml('memory')}
      <div class="card stack-md">
        <div class="row-between">
          <div>
            <h3 style="margin:0;font-size:17.5px;font-weight:800;color:var(--se-navy-900);">🃏 ذاكرة اليوم (12 بطاقة)</h3>
            <p class="text-xs text-muted" style="margin:2px 0 0;">نفس الترتيب لكل العائلة اليوم — اكشف الأزواج بأقل قلبات!</p>
          </div>
          <span class="badge ${isCatchup ? 'badge-warning' : 'badge-gold'}" style="white-space:nowrap;flex-shrink:0;">${isCatchup ? `⏳ أمس ${playDate}` : playDate}</span>
        </div>

        ${isPhotoMode ? `
          <div class="family-edition-pill">📸 بطاقات صور عائلية خاصة اليوم — اختبر ذاكرتك!</div>
        ` : ''}

        <div class="row-between" style="background:var(--bg-subtle);padding:9px 12px;border-radius:12px;">
          <span class="text-xs font-bold" style="color:var(--se-navy-900);">القلبات: <strong>${st.flips}</strong></span>
          <span class="text-xs font-bold" style="color:var(--se-blue-600);">⏱ <strong id="dailyMemTimer">${formatSec(getLiveMemorySeconds(st))}</strong></span>
          <span class="text-xs font-bold" style="color:var(--success-700);">الأزواج: ${st.matched.length / 2}/6</span>
        </div>

        ${preloadHtml}

        <div class="mem-grid-4x3">
          ${st.deck.map((card, idx) => {
            const isMatched = st.matched.includes(idx);
            const isOpen = isMatched || st.flipped.includes(idx);
            const isPhotoCard = card && card.type === 'photo' && card.url;
            const innerHtml = isOpen
              ? (isPhotoCard
                  ? `<img src="${DarState.esc(card.url)}" alt="" class="mem-card-img" />`
                  : `<span>${DarState.esc(card.icon || card.key)}</span>`)
              : '<span>✦</span>';
            return `
              <button type="button" class="mem-card ${isOpen ? 'open' : ''} ${isMatched ? 'matched' : ''} ${isOpen && isPhotoCard ? 'has-photo' : ''}" onclick="DarDailyGames.flipMemoryCard(${idx})">
                ${innerHtml}
              </button>
            `;
          }).join('')}
        </div>

        ${st.status === 'won' ? `
          <div class="card card-compact stack-sm" style="text-align:center;background:var(--success-100);border-color:#A7F3D0;">
            <p class="font-bold text-sm" style="margin:0;color:var(--success-700);">
              ذاكرة حديدية! أنهيتها في ${st.flips} قلبة و${formatSec(st.seconds)} 🏆
            </p>
            <button class="btn btn-whatsapp btn-sm btn-block" onclick="DarDailyGames.shareMemoryWhatsapp()">
              ${DarIcons.get('whatsapp', 15)} شارك نتيجتك في قروب العائلة
            </button>
          </div>
        ` : ''}

        ${isAdmin ? `
          <div style="display:flex;gap:8px;flex-wrap:wrap;padding-top:6px;border-top:1px dashed var(--border-strong);">
            <button class="btn btn-primary btn-xs" style="flex:1;" onclick="DarDailyGames.openPhotoLibrarySheet('memory')">
              📸 مكتبة صور الألعاب (${albumCount})
            </button>
            <button class="btn btn-soft btn-xs" onclick="DarDailyGames.resetTodayForAdminTest('memory')">
              ↺ إعادة للتجربة
            </button>
          </div>
        ` : ''}
      </div>
    `;
  }

  function shareMemoryWhatsapp() {
    const st = loadMemoryState();
    const streak = getStreakInfo().streak;
    const msg = `🃏 ذاكرة اليوم — دار سَرَّة (${getTodayKey()})\n✅ كشفت كل الأزواج!\n• القلبات: ${st.flips} قلبة\n• الوقت: ${formatSec(st.seconds)}\n🔥 سلسلة التزامي: ${streak} ${streak === 1 ? 'يوم' : 'أيام'}\n${window.DAR_CONFIG.APP_URL}`;
    DarUI.openWhatsappShare(msg);
  }

  // ================= Dedicated «🔥 التحديات اليومية» Screen (5 Daily Games + Per-Game Streaks + Top 3) =================
  function renderDailyCategoryScreen(top3Provider = null) {
    const getTop3 = typeof top3Provider === 'function'
      ? top3Provider
      : (k => (k === 'الكلمة اليومية' ? String(top3Provider || '') : ''));
    const unlocked = canAccessDaily();
    const livePublic = isPublicLive();
    const isAdmin = DarState.isAdmin();
    const streakInfo = getStreakInfo();
    const done = streakInfo.doneToday || {};
    const doneCount = DAILY_GAME_IDS.filter(k => done[k]).length;

    const badgeFor = (id, alwaysOpen = false) => {
      if (!alwaysOpen && !unlocked) return '<span class="badge" style="background:rgba(0,0,0,0.36);color:#FDE68A;white-space:nowrap;">⏳ قريباً</span>';
      if (done[id]) return '<span class="badge badge-success" style="white-space:nowrap;">✅ أُنجز</span>';
      return '<span class="badge" style="background:rgba(255,255,255,0.22);color:#FFFFFF;white-space:nowrap;">العب الآن</span>';
    };

    const gameStreakPill = (id) => {
      const gs = getGameStreak(id);
      const unit = gs.streak === 1 ? 'يوم' : 'أيام';
      if (gs.catchupEligible) {
        return `<div class="daily-game-streak risk" style="background:rgba(245,158,11,0.28);border-color:rgba(253,230,138,0.65);color:#FEF3C7;">🛡️ ستريك: <strong>${gs.streak} ${unit}</strong> • درع تعويض أمس متاح!</div>`;
      }
      if (gs.streak > 0 && gs.doneToday) {
        return `<div class="daily-game-streak active">🔥 ستريك: <strong>${gs.streak} ${unit}</strong>${gs.best > gs.streak ? ` <span style="opacity:0.8;">(أعلى ${gs.best})</span>` : ''}</div>`;
      }
      if (gs.atRisk) {
        return `<div class="daily-game-streak risk">🔥 ستريك: <strong>${gs.streak} ${unit}</strong> • العب لتحافظ عليه!</div>`;
      }
      return `<div class="daily-game-streak zero">🔥 ستريك: 0 — ابدأ اليوم!</div>`;
    };

    return `
      <div class="stack-md">
        <!-- بطاقة الستريك وحماس التحديات اليومية -->
        <section class="streak-banner-card">
          <div class="row-between" style="position:relative;z-index:2;gap:6px;flex-wrap:wrap;">
            <span class="badge" style="background:rgba(255,255,255,0.18);color:#FDE68A;">🔥 تتجدد 12:00 ص يومياً</span>
            <div style="display:flex;gap:6px;align-items:center;">
              ${isAdmin && !livePublic
                ? '<span class="badge" style="background:rgba(0,255,134,0.2);color:#A7F3D0;">👑 وضع التجربة</span>'
                : `<span class="badge" style="background:rgba(0,255,134,0.22);color:#A7F3D0;">أنجزت ${doneCount} / 5 اليوم</span>`}
              <button type="button" onclick="DarViews.Games.openScoringGuideSheet()" style="background:rgba(255,255,255,0.2);color:#FFFFFF;border:1px solid rgba(255,255,255,0.35);border-radius:999px;padding:3px 9px;font-size:11px;font-weight:700;cursor:pointer;">ℹ️ النقاط</button>
            </div>
          </div>
          <div style="position:relative;z-index:2;margin-top:8px;">
            <h2 style="margin:0 0 4px;font-size:20px;font-weight:800;">
              ${streakInfo.streak > 0 ? `🔥 ستريكك العام: ${streakInfo.streak} ${streakInfo.streak === 1 ? 'يوم' : 'أيام'} متتالية!` : '🔥 ابدأ ستريكك اليومي الآن!'}
            </h2>
            <p style="margin:0;font-size:12px;color:rgba(255,255,255,0.9);line-height:1.6;">
              كل لعبة يومية لها ستريك مستقل خاص فيها — والنتائج أدناه هي صدارة هذا الأسبوع (تتجدد كل جمعة)! 🏆
            </p>
          </div>
        </section>

        <!-- التحديات الـ 5 (كل لعبة بستريكها المستقل + أفضل 3 لاعبين هذا الأسبوع) -->
        <div class="game-hub-grid">
          <!-- 1) تحدي الكلمة اليومي (مفتوح للجميع) -->
          <button class="game-cover wide" style="background:linear-gradient(135deg,#001338 0%,#004D99 100%);" onclick="DarViews.Games.openGame('wordle')">
            <div class="row-between">
              <span class="badge" style="background:rgba(0,255,134,0.2);color:#A7F3D0;white-space:nowrap;">🔤 كلمة اليوم</span>
              ${badgeFor('wordle', true)}
            </div>
            <div>
              <h3 style="margin:6px 0 4px;font-size:17px;font-weight:700;">تحدي الكلمة اليومي</h3>
              <p style="margin:0;font-size:11.5px;color:rgba(255,255,255,0.84);">خمّن كلمة اليوم من 5 حروف وشارك مربعاتك بالواتساب</p>
            </div>
            ${gameStreakPill('wordle')}
            ${getTop3('الكلمة اليومية')}
          </button>

          <!-- 2) بازل اليوم -->
          <button class="game-cover ${!unlocked ? 'mp-locked' : ''}" style="background:linear-gradient(135deg,#001F5E 0%,#0077C8 100%);" onclick="DarViews.Games.openGame('daily_puzzle')">
            <div class="row-between">
              <span class="badge" style="background:rgba(255,255,255,0.16);color:#FFFFFF;white-space:nowrap;">بازل 3×3</span>
              ${badgeFor('puzzle')}
            </div>
            <div>
              <h3 style="margin:6px 0 4px;font-size:15.5px;font-weight:700;">🧩 بازل اليوم</h3>
              <p style="margin:0;font-size:11px;color:rgba(255,255,255,0.85);">ركّب صورة اليوم بأقل حركات</p>
            </div>
            ${gameStreakPill('puzzle')}
            ${getTop3('بازل اليوم')}
          </button>

          <!-- 3) روابط الدار -->
          <button class="game-cover ${!unlocked ? 'mp-locked' : ''}" style="background:linear-gradient(135deg,#0F766E 0%,#0D9488 100%);" onclick="DarViews.Games.openGame('daily_connections')">
            <div class="row-between">
              <span class="badge" style="background:rgba(255,255,255,0.16);color:#FFFFFF;white-space:nowrap;">4 مجموعات</span>
              ${badgeFor('connections')}
            </div>
            <div>
              <h3 style="margin:6px 0 4px;font-size:15.5px;font-weight:700;">🔗 روابط الدار</h3>
              <p style="margin:0;font-size:11px;color:rgba(255,255,255,0.85);">جمّع 16 كلمة في 4 مجموعات</p>
            </div>
            ${gameStreakPill('connections')}
            ${getTop3('روابط الدار')}
          </button>

          <!-- 4) تحدي 60 ثانية -->
          <button class="game-cover ${!unlocked ? 'mp-locked' : ''}" style="background:linear-gradient(135deg,#92400E 0%,#D97706 100%);" onclick="DarViews.Games.openGame('daily_sprint')">
            <div class="row-between">
              <span class="badge" style="background:rgba(255,255,255,0.16);color:#FFFFFF;white-space:nowrap;">5 أسئلة</span>
              ${badgeFor('sprint')}
            </div>
            <div>
              <h3 style="margin:6px 0 4px;font-size:15.5px;font-weight:700;">⚡ تحدي 60 ثانية</h3>
              <p style="margin:0;font-size:11px;color:rgba(255,255,255,0.85);">محاولة واحدة يومياً للجميع</p>
            </div>
            ${gameStreakPill('sprint')}
            ${getTop3('تحدي 60 ثانية')}
          </button>

          <!-- 5) ذاكرة اليوم -->
          <button class="game-cover ${!unlocked ? 'mp-locked' : ''}" style="background:linear-gradient(135deg,#3730A3 0%,#6366F1 100%);" onclick="DarViews.Games.openGame('daily_memory')">
            <div class="row-between">
              <span class="badge" style="background:rgba(255,255,255,0.16);color:#FFFFFF;white-space:nowrap;">12 بطاقة</span>
              ${badgeFor('memory')}
            </div>
            <div>
              <h3 style="margin:6px 0 4px;font-size:15.5px;font-weight:700;">🃏 ذاكرة اليوم</h3>
              <p style="margin:0;font-size:11px;color:rgba(255,255,255,0.85);">نفس الترتيب لكل العائلة اليوم</p>
            </div>
            ${gameStreakPill('memory')}
            ${getTop3('ذاكرة اليوم')}
          </button>
        </div>

        ${renderFamilyStreaksCard('daily_streaks')}
      </div>
    `;
  }

  // ================= Family Streaks Board (v51 — Active, Pending Today & Broken!) =================
  const expandedStreakCards = {};

  function daysBetweenDateKeys(d1, d2) {
    if (!d1 || !d2) return 999;
    const p1 = String(d1).split('-').map(Number);
    const p2 = String(d2).split('-').map(Number);
    if (p1.length !== 3 || p2.length !== 3) return 999;
    const t1 = Date.UTC(p1[0], p1[1] - 1, p1[2]);
    const t2 = Date.UTC(p2[0], p2[1] - 1, p2[2]);
    return Math.round((t2 - t1) / 86400000);
  }

  function getAllMembersStreaks() {
    const settings = (DarState.state.data && DarState.state.data.settings) || {};
    const today = getTodayKey();
    const yest = getYesterdayKey();
    const rows = [];

    Object.entries(settings).forEach(([k, val]) => {
      if (!k.startsWith('streak_') || !val) return;
      const memberName = k.slice('streak_'.length).trim();
      if (!memberName) return;
      if (DarState.isHiddenTestAccount && DarState.isHiddenTestAccount(memberName) && !DarState.isAdmin()) return;
      try {
        const parsed = typeof val === 'string' ? JSON.parse(val) : val;
        if (!parsed || typeof parsed !== 'object') return;
        const lastDate = String(parsed.lastDate || '');
        const rawStreak = Number(parsed.streak || 0);
        const best = Math.max(Number(parsed.best || 0), rawStreak);
        if (!lastDate && best <= 0) return;

        let status = 'broken'; // 'active_today' | 'pending_today' | 'broken'
        let current = 0;
        let missedDays = 0;
        if (lastDate === today) {
          status = 'active_today';
          current = Math.max(1, rawStreak);
        } else if (lastDate === yest) {
          status = 'pending_today';
          current = Math.max(1, rawStreak);
        } else {
          status = 'broken';
          current = 0;
          missedDays = Math.max(1, daysBetweenDateKeys(lastDate, today) - 1);
        }

        // Count how many daily games completed today
        const gamesMap = (parsed.games && typeof parsed.games === 'object') ? parsed.games : {};
        const doneTodayCount = DAILY_GAME_IDS.filter(gid => gamesMap[gid] && gamesMap[gid].lastDate === today).length;

        rows.push({
          memberName,
          displayName: DarState.displayName(memberName),
          status,
          current,
          best,
          lastDate,
          missedDays,
          doneTodayCount
        });
      } catch (e) {}
    });

    const rankOrder = { active_today: 0, pending_today: 1, broken: 2 };
    rows.sort((a, b) => {
      if (rankOrder[a.status] !== rankOrder[b.status]) return rankOrder[a.status] - rankOrder[b.status];
      if (a.status === 'active_today') {
        const aFull = a.doneTodayCount >= 5 ? 1 : 0;
        const bFull = b.doneTodayCount >= 5 ? 1 : 0;
        if (bFull !== aFull) return bFull - aFull;
      }
      if (b.current !== a.current) return b.current - a.current;
      if (b.doneTodayCount !== a.doneTodayCount) return b.doneTodayCount - a.doneTodayCount;
      if (a.status === 'broken' && a.missedDays !== b.missedDays) return a.missedDays - b.missedDays;
      return b.best - a.best;
    });
    return rows;
  }

  function toggleStreaksExpand(sectionId = 'daily_streaks') {
    expandedStreakCards[sectionId] = !expandedStreakCards[sectionId];
    if (window.DarViews && DarViews.Games && DarViews.Games.render) {
      DarViews.Games.render();
    }
  }

  function renderFamilyStreaksCard(sectionId = 'daily_streaks') {
    const rows = getAllMembersStreaks();
    if (!rows.length) return '';

    const crownCount = rows.filter(r => r.status === 'active_today' && r.doneTodayCount >= 5).length;
    const activeCount = rows.filter(r => r.status === 'active_today').length;
    const pendingCount = rows.filter(r => r.status === 'pending_today').length;
    const brokenCount = rows.filter(r => r.status === 'broken').length;
    const isExpanded = Boolean(expandedStreakCards[sectionId]);
    const visible = isExpanded ? rows : rows.slice(0, 3);
    const remaining = rows.length - visible.length;
    const me = DarState.state.currentUser ? DarState.state.currentUser.name : '';
    const myIdx = rows.findIndex(r => r.memberName === me);
    const showPinnedMe = !isExpanded && myIdx >= 3;

    const renderDots = (count, isCrown) => {
      let dots = '';
      for (let i = 0; i < 5; i++) {
        const cls = i < count ? (isCrown ? 'is-crown' : 'is-done') : 'is-empty';
        dots += `<span class="streak-dot ${cls}"></span>`;
      }
      return dots;
    };

    const renderRow = (r, idx) => {
      const isMe = r.memberName === me;
      const isCrown = r.status === 'active_today' && r.doneTodayCount >= 5;
      let statusBadge = '';
      let progressBadge = '';
      let subText = '';
      let dotsHtml = '';

      if (r.status === 'active_today') {
        statusBadge = `<span class="streak-pill-active">🔥 ${r.current} ${r.current === 1 ? 'يوم' : r.current === 2 ? 'يومان' : 'أيام'}</span>`;
        if (isCrown) {
          progressBadge = `<span class="streak-crown-badge">👑 5/5 كامل</span>`;
          subText = `أكمل كل التحديات اليوم • أعلى ستريك: ${r.best}`;
        } else {
          const left = Math.max(0, 5 - r.doneTodayCount);
          progressBadge = `<span class="streak-progress-badge">${r.doneTodayCount}/5 اليوم</span>`;
          subText = r.doneTodayCount === 1
            ? `حفظ ستريكه بلعبة واحدة • باقي ${left} للتاج 👑`
            : `باقي ${left === 1 ? 'لعبة واحدة' : left === 2 ? 'لعبتين' : left + ' ألعاب'} لتاج اليوم 👑`;
        }
        dotsHtml = `<div class="streak-dots-row">${renderDots(r.doneTodayCount, isCrown)}<span class="text-xs text-muted" style="font-size:10.5px;margin-right:3px;">${subText}</span></div>`;
      } else if (r.status === 'pending_today') {
        statusBadge = `<span class="streak-pill-pending">⏳ ${r.current} ${r.current === 1 ? 'يوم' : 'أيام'}</span>`;
        progressBadge = `<span class="badge badge-info" style="font-size:9.5px;padding:1px 6px;">0/5 اليوم</span>`;
        dotsHtml = `<div class="streak-dots-row">${renderDots(0, false)}<span class="text-xs text-muted" style="font-size:10.5px;margin-right:3px;">ما لعب اليوم بعد (قبل 12 ص) • الأعلى: ${r.best}</span></div>`;
      } else {
        const missLbl = r.missedDays === 1 ? 'قطع يوم واحد' : r.missedDays === 2 ? 'قطع يومين' : `قطع ${r.missedDays} أيام`;
        statusBadge = `<span class="streak-pill-broken">💔 انقطع (${missLbl})</span>`;
        dotsHtml = `<div class="text-xs text-muted" style="font-size:10.5px;margin-top:3px;">آخر لعب: ${DarState.formatDateAr(r.lastDate)} • أعلى ستريك: ${r.best}</div>`;
      }

      return `
        <div class="game-podium-row ${isCrown ? 'streak-row-crown' : (r.status === 'active_today' && idx === 0 ? 'rank-1' : '')} ${isMe ? 'is-me-row' : ''}">
          <div style="min-width:0;flex:1;">
            <div style="font-weight:700;color:var(--se-navy-900);display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
              <span class="rank-num-chip">${idx + 1}</span>
              <span>${DarState.esc(r.displayName)}</span>
              ${progressBadge}
              ${isMe ? '<span class="badge badge-info" style="font-size:9.5px;padding:1px 6px;">أنت</span>' : ''}
            </div>
            ${dotsHtml}
          </div>
          <div style="flex-shrink:0;">${statusBadge}</div>
        </div>
      `;
    };

    return `
      <div class="dar-section-band band-warm">
        <div class="row-between" style="flex-wrap:wrap;gap:6px;">
          <div>
            <h4 style="margin:0;font-size:15px;font-weight:800;color:var(--se-navy-900);">🔥 ستريك العائلة اليومي</h4>
            <p class="text-xs" style="margin:2px 0 0;color:#78350F;line-height:1.45;">لعبة يومية واحدة تحفظ ستريكك • وأكمل الـ 5 ألعاب لتحصل على <strong>👑 تاج اليوم الكامل</strong></p>
          </div>
          <div style="display:flex;gap:4px;flex-wrap:wrap;">
            ${crownCount ? `<span class="streak-mini-stat crown">👑 ${crownCount}</span>` : ''}
            <span class="streak-mini-stat active">🔥 ${activeCount}</span>
            ${pendingCount ? `<span class="streak-mini-stat pending">⏳ ${pendingCount}</span>` : ''}
            ${brokenCount ? `<span class="streak-mini-stat broken">💔 ${brokenCount}</span>` : ''}
          </div>
        </div>

        <div class="game-podium-list">
          ${visible.map((r, i) => renderRow(r, i)).join('')}
          ${showPinnedMe ? `
            <div class="podium-me-divider">ترتيبك الحالي</div>
            ${renderRow(rows[myIdx], myIdx)}
          ` : ''}
        </div>

        ${rows.length > 3 ? `
          <button type="button" class="board-expand-btn" onclick="DarDailyGames.toggleStreaksExpand('${sectionId}')">
            <span>${isExpanded ? 'إخفاء القائمة ▴' : `عرض باقي الأعضاء (+${remaining}) ▾`}</span>
          </button>
        ` : ''}
      </div>
    `;
  }

  return {
    isPublicLive,
    canAccessDaily,
    getStreakInfo,
    getGameStreak,
    getAllMembersStreaks,
    renderFamilyStreaksCard,
    toggleStreaksExpand,
    markDailyDone,
    clearDailyTimers,
    resetTodayForAdminTest,
    getUnifiedPhotoAlbum,
    getGamePhotoSchedule,
    getPhotoUsageInfo,
    getTodayPuzzleItem,
    getTodayMemoryDeck,
    renderDailyCategoryScreen,
    renderPuzzle,
    startPuzzleClockIfNeeded,
    tapPuzzleTile,
    peekPuzzle,
    sharePuzzleWhatsapp,
    openPhotoLibrarySheet,
    openPuzzleAlbumSheet,
    setLibTab,
    setLibDate,
    setLibFilter,
    jumpToScheduledDate,
    uploadAlbumPhotos,
    assignPuzzlePhoto,
    clearPuzzleDate,
    toggleMemoryDraftPhoto,
    clearMemoryDraft,
    saveMemorySchedule,
    clearMemoryDate,
    editAlbumPhotoTitle,
    deleteAlbumPhoto,
    renderConnections,
    openConnectionsAiStudio,
    generateConnectionsBatch,
    deleteCustomConnection,
    toggleConnWord,
    clearConnSelection,
    shuffleConn,
    submitConnGroup,
    shareConnWhatsapp,
    renderSprint,
    startSprintClockIfNeeded,
    startSprint,
    answerSprint,
    shareSprintWhatsapp,
    renderMemory,
    startMemoryClockIfNeeded,
    flipMemoryCard,
    shareMemoryWhatsapp,
    shareCloudDoneWhatsapp,
    getActivePlayDateKey,
    isCatchupActive,
    getCatchupEligibility,
    startCatchupMode,
    exitCatchupMode,
    renderCatchupBannerHtml
  };
})();
