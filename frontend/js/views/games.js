/**
 * دار سَرَّة — Modern Game Hub & Live Multiplayer + Solo Games
 * 1) تحدي الدار Live (Kahoot-style Realtime Quiz)
 * 2) برا السالفة العائلية (Online Realtime + وضع المجلس جوال واحد)
 * 3) إنسان حيوان نبات (45s Synchronized Sprint)
 * 4) تحدي الكلمة اليومي (Arabic 5-letter Wordle + WhatsApp Share Grid)
 * 5) لعبة 2048 المطوّرة (Full Touch Swipe + Auto-Save)
 */
window.DarViews = window.DarViews || {};

window.DarViews.Games = (function () {
  let activeGame = 'hub'; // 'hub' | 'tahadi' | 'salfa' | 'insan' | 'wordle' | 'g2048' | 'board'
  let countdownTimer = null;
  let roomSyncInterval = null;
  let lastSyncedRoomSnap = '';

  // Tahadi host preferences
  let tahadiCount = 5;
  let tahadiDuration = 20;
  let tahadiCustomTopicVal = '';
  let tahadiGenerating = false;

  // Insan host preferences & auto-submit guard
  let insanDuration = 60;
  let insanAutoSubmittedRound = '';
  let insanGradingInFlight = false;

  const GAME_GUIDES = {
    wordle: {
      title: 'تحدي الكلمة اليومي',
      guide:
        'فكرة لعبة «تحدي الكلمة اليومي»:\n' +
        '1. يوجد كلمة عربية سرية مكونة من 5 حروف تتجدد يومياً لكل العائلة.\n' +
        '2. لديك 6 محاولات فقط لاكتشافها باستخدام الكيبورد العربي بالأسفل ثم الضغط على «إدخال».\n' +
        '3. بعد كل محاولة تتلون الحروف لمساعدتك:\n' +
        '   • الأخضر: الحرف موجود وفي مكانه الصحيح تماماً.\n' +
        '   • الفيروزي/الذهبي: الحرف موجود في الكلمة لكن في مكان مختلف.\n' +
        '   • الرمادي: الحرف غير موجود في كلمة اليوم.\n' +
        '4. عند الفوز يُحفظ سكورك وتقدر تشارك نتيجتك كمربعات ملونة في قروب الواتساب بدون حرق الكلمة!'
    },
    tahadi: {
      title: 'تحدي الدار المباشر',
      guide:
        'فكرة لعبة «تحدي الدار المباشر» (مثل كاهوت):\n' +
        '1. المنسق يختار عدد الأسئلة (5 إلى 20) والوقت وأي موضوع (أو يكتب موضوعاً مخصصاً) فيولّد BSM Ai الأسئلة ويفتح غرفة الانتظار.\n' +
        '2. يدخل أفراد العائلة ويضغطون «انضم للتحدي الآن» وتظهر أسماؤهم لحظياً للجميع.\n' +
        '3. يطلق المنسق السؤال — كلما أسرعت بالإجابة الصحيحة زادت نقاطك (حتى 150 نقطة)، وتُكشف الإجابة تلقائياً بمجرد ما يجاوب آخر لاعب!\n' +
        '4. في النهاية تظهر منصة التتويج والنتائج النهائية وتُحفظ نقاط جميع اللاعبين في لوحة الصدارة.'
    },
    salfa: {
      title: 'برا السالفة العائلية',
      guide:
        'فكرة لعبة «برا السالفة»:\n' +
        '1. اختاروا التصنيف واللاعبين (3 على الأقل) واختر «أونلاين» (كل شخص من جواله) أو «وضع المجلس» (بتمرير جوال واحد).\n' +
        '2. يظهر لكل اللاعبين اسم «السالفة» السرية ما عدا شخص واحد فقط يظهر له «أنت برا السالفة»!\n' +
        '3. اسألوا بعض أسئلة ذكية دون حرق السالفة — واللي برا السالفة يحاول يمثّل إنه فاهم ويخمّنها.\n' +
        '4. في النهاية صوّتوا مين تتوقعون إنه برا السالفة ثم اكشفوا النتيجة!'
    },
    insan: {
      title: 'إنسان حيوان نبات جماد بلاد (لايف)',
      guide:
        'فكرة لعبة «إنسان حيوان نبات» الجماعية المباشرة:\n' +
        '1. المنسق يفتح غرفة الانتظار وينضم الجميع معاً ثم يُطلق حرفاً عشوائياً وعداداً متزامناً للكل.\n' +
        '2. اكتب بسرعة (إنسان، حيوان، نبات، جماد، بلاد) بنفس الحرف — أول شخص يخلص الـ 5 خانات ويضغط «خلصت! 🏁» يوقف الوقت على 10 ثواني للباقين ويكسب بونص سرعة (+10)!\n' +
        '3. يصحّح BSM Ai الإجابات ذكياً: 10 نقاط للكلمة الصحيحة الفريدة، 5 للمكررة بين لاعبين، و0 للخطأ!'
    },
    snake: {
      title: 'لعبة الثعبان',
      guide:
        'فكرة لعبة «الثعبان»:\n' +
        '1. اضغط «ابدأ / إعادة اللعب» وتحكّم باتجاه الثعبان بالسحب بإصبعك مباشرة فوق اللوحة في أي اتجاه (فوق، تحت، يمين، يسار).\n' +
        '2. اجمع النقاط المضيئة لزيادة السكور وطول الثعبان (+10 نقاط لكل نقطة).\n' +
        '3. تجنّب الاصطدام بالجدران أو بجسم الثعبان، وعند نهاية الجولة يُحفظ رقمك القياسي تلقائياً في لوحة صدارة العائلة!'
    },
    g2048: {
      title: 'تحدي الأرقام 2048',
      guide:
        'فكرة لعبة «2048»:\n' +
        '1. اسحب بإصبعك فوق اللوحة (يمين، يسار، فوق، تحت) أو استخدم الأسهم في الكمبيوتر.\n' +
        '2. كل مربعين يحملان نفس الرقم يندمجان معاً ويتضاعف الرقم (2+2=4، 4+4=8... حتى تصل إلى 2048!).\n' +
        '3. تقدمك محفوظ تلقائياً، واضغط «حفظ السكور» لتسجيل رقمك القياسي في لوحة صدارة العائلة.'
    },
    baby_runner: {
      title: 'مغامرات عبدالرحمن و جود',
      guide:
        'فكرة لعبة «مغامرات عبدالرحمن و جود» في غرفة الوالدة:\n' +
        '1. اختر بطلك (عبدالرحمن 🔵 أو جود 🩷) وانطلق على سجادة الصالة بـ 3 مسارات!\n' +
        '2. اسحب يمين ويسار لتغيير المسار، لفوق ⬆️ للقفز فوق المخدات والكرة وصندوق الألعاب، ولتحت ⬇️ للزحف تحت طاولة الخدمة السوداء.\n' +
        '3. اجمع اللهايات 👶 والرضّاعات 🍼 والحفاظات 🧷 ودرع الحماية الذهبي 🛡️ والخشخاشة السحرية 🧲 لرفع المضاعف وتتجاوز أرقام العائلة في لوحة الصدارة!'
    },
    mystery_duel: {
      title: 'ميدان التحدي المجهول ⚔️🎭',
      guide:
        'فكرة «ميدان التحدي المجهول» (1 ضد 1 لايف):\n' +
        '1. اضغط «ابحث عن خصم مجهول» — يوصل إشعار فوري للعائلة، وأول شخص يقبل يدخل ضدك بقناع مجهول!\n' +
        '2. طوال المباراة ما تعرف ضد مين تلعب، ومعك 15 ثانية لكل حركة و4 أزرار إيموجي صامت فقط (😂 🔥 👀 🤯).\n' +
        '3. في «❌⭕ إكس أو المتلاشية»: لكل لاعب 3 علامات فقط — الرابعة تمسح أقدم علامة (اللي عليها ⏳)، ومستحيل تنتهي تعادل!\n' +
        '4. بعد نهاية المباراة مباشرة تبدأ لحظة «🎭 كشف القناع» ويطلع مين كان خصمك وتقدر تشارك النتيجة في واتساب العائلة!'
    },
    daily_puzzle: {
      title: 'بازل دار سَرَّة اليومي',
      guide:
        'فكرة «بازل اليوم»:\n' +
        '1. صورة واحدة يومياً للجميع مقطّعة إلى 9 مربعات (3×3) بنفس الترتيب المبعثر.\n' +
        '2. المس أي قطعتين لتبديل مكانهما — والقطعة التي تجلس في مكانها الصحيح تظهر عليها علامة ✓ خضراء.\n' +
        '3. أنهِ البازل بأقل عدد حركات وأسرع وقت وشارك نتيجتك في قروب العائلة بدون حرق!'
    },
    daily_connections: {
      title: 'روابط الدار اليومية',
      guide:
        'فكرة «روابط الدار»:\n' +
        '1. أمامك 16 كلمة مخلوطة بدون أي كتابة — باللمس فقط!\n' +
        '2. اختر 4 كلمات تشعر أنها تنتمي لمجموعة واحدة واضغط «تأكيد المجموعة».\n' +
        '3. لديك 4 فرص خطأ فقط لكشف المجموعات الأربع كلها، وإذا اخترت 3 صح وواحدة غلط بنعطيك تلميح «قريب جداً»!'
    },
    daily_sprint: {
      title: 'تحدي الـ 60 ثانية اليومي',
      guide:
        'فكرة «تحدي الـ 60 ثانية»:\n' +
        '1. 5 أسئلة جديدة ومتنوعة كل يوم للجميع بدون تكرار (دينية وثقافية وسعودية وعلمية).\n' +
        '2. لديك محاولة واحدة فقط يومياً و60 ثانية لحلها بأسرع وقت.'
    },
    daily_memory: {
      title: 'ذاكرة اليوم',
      guide:
        'فكرة «ذاكرة اليوم»:\n' +
        '1. 12 بطاقة مقلوبة بنفس الترتيب بالضبط لكل أفراد العائلة اليوم.\n' +
        '2. اقلب بطاقتين كل مرة واكشف الـ 6 أزواج المتطابقة بأقل عدد قلبات وأسرع وقت!'
    }
  };

  function getActiveGame() { return activeGame; }
  function getGameGuide(key) { return GAME_GUIDES[key] || null; }

  function isTypingInInsan() {
    if (activeGame !== 'insan') return false;
    const room = (DarState.state.data.gameRooms || {}).insan;
    const me = DarState.state.currentUser ? DarState.state.currentUser.name : '';
    const hasSubmitted = Boolean(room && room.state && room.state.entries && room.state.entries[me]);
    return Boolean(room && room.status === 'playing' && !hasSubmitted && document.getElementById('ins_human'));
  }

  function openHelpSheet() {
    const g = GAME_GUIDES[activeGame];
    if (!g) return;
    DarUI.openSheet({
      title: `كيف تلعب «${g.title}»؟`,
      subtitle: 'شرح مبسط وسريع',
      html: `<div class="card card-compact" style="background:var(--bg-muted);white-space:pre-line;font-size:13.5px;line-height:1.8;">${DarState.esc(g.guide)}</div>
             <button class="btn btn-primary btn-block" onclick="DarUI.closeSheet()">فهمت، يلا نلعب!</button>`
    });
  }

  // ================= Hub & Router =================
  const MULTIPLAYER_GAMES = ['tahadi', 'salfa', 'insan'];
  const DAILY_PREVIEW_GAMES = ['daily_puzzle', 'daily_connections', 'daily_sprint', 'daily_memory'];

  function isMultiplayerRoomLive(gameKey) {
    const r = (DarState.state.data.gameRooms || {})[gameKey];
    return Boolean(r && r.status && r.status !== 'idle');
  }

  function stopRoomSync() {
    if (roomSyncInterval) { clearInterval(roomSyncInterval); roomSyncInterval = null; }
  }

  function startRoomSyncIfNeeded() {
    stopRoomSync();
    if (!MULTIPLAYER_GAMES.includes(activeGame) || DarState.state.activeTab !== 'games') return;
    const roomKey = activeGame;
    lastSyncedRoomSnap = JSON.stringify((DarState.state.data.gameRooms || {})[roomKey] || {});

    roomSyncInterval = setInterval(async () => {
      if (!DarState.state.currentUser || DarState.state.activeTab !== 'games' || activeGame !== roomKey) {
        stopRoomSync();
        return;
      }
      if (document.visibilityState === 'hidden') return;
      try {
        const latest = await DarAPI.fetchGameRoom(roomKey);
        const snap = JSON.stringify(latest || {});
        if (snap === lastSyncedRoomSnap) return;
        lastSyncedRoomSnap = snap;

        // Protect user typing in Insan! Update only live meta banner & countdown without wiping inputs
        if (roomKey === 'insan' && latest && latest.status === 'playing' && isTypingInInsan()) {
          updateInsanLiveMetaInPlace(latest.state || {});
          startInsanCountdownIfNeeded();
          return;
        }
        render();
      } catch (e) {}
    }, 2000);
  }

  function getBackTarget(name = activeGame) {
    if (!name || name === 'hub') return '';
    if (['wordle', 'daily_puzzle', 'daily_connections', 'daily_sprint', 'daily_memory'].includes(name)) return 'cat_daily';
    if (['snake', 'g2048', 'baby_runner'].includes(name)) return 'cat_solo';
    if (['tahadi', 'salfa', 'insan'].includes(name)) return 'cat_multi';
    return 'hub';
  }

  function canAccessBabyRunner() {
    return Boolean(window.DarBabyRunner && DarBabyRunner.canAccess());
  }

  function canAccessMysteryDuel() {
    return Boolean(window.DarMysteryDuel && DarMysteryDuel.canAccess());
  }

  function openGame(name, opts = {}) {
    if (name === 'baby_runner' && !canAccessBabyRunner()) {
      DarUI.toast('🔒 هذه اللعبة حالياً في وضع التجربة الخاصة بإشراف بسّام');
      return;
    }
    if (name === 'mystery_duel' && !canAccessMysteryDuel()) {
      DarUI.toast('🔒 ميدان التحدي المجهول حالياً في وضع التجربة الخاصة بإشراف بسّام');
      return;
    }
    if (DAILY_PREVIEW_GAMES.includes(name) && window.DarDailyGames && !DarDailyGames.canAccessDaily()) {
      DarUI.toast('⏳ قريباً في دار سَرَّة — يجهّزها لكم بسّام الآن 🔥');
      return;
    }
    if (MULTIPLAYER_GAMES.includes(name) && !DarState.canManageGames() && !isMultiplayerRoomLive(name)) {
      DarUI.toast(`🔒 الألعاب الجماعية لا تفتح إلا بواسطة المنسق (${DarState.getCoordinatorName()})`);
      return;
    }
    clearTimers();
    activeGame = name || 'hub';
    if (window.DarApp && DarApp.syncRoute) {
      DarApp.syncRoute('games', activeGame, !opts.skipHistory);
    }
    render();
    if (MULTIPLAYER_GAMES.includes(activeGame)) {
      DarAPI.fetchGameRoom(activeGame).then(() => {
        if (activeGame === name && !isTypingInInsan()) render();
      }).catch(() => {});
      startRoomSyncIfNeeded();
    } else if (activeGame === 'mystery_duel' && window.DarMysteryDuel && DarMysteryDuel.syncRooms) {
      DarMysteryDuel.syncRooms().then(() => {
        if (activeGame === 'mystery_duel') render();
      }).catch(() => {});
    }
    if (!opts.noScroll && typeof window !== 'undefined' && window.scrollTo) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  const PLAYABLE_FULLSCREEN_GAMES = [
    'snake', 'g2048', 'baby_runner', 'mystery_duel',
    'wordle', 'daily_puzzle', 'daily_connections', 'daily_sprint', 'daily_memory',
    'tahadi', 'salfa', 'insan'
  ];
  const LOCKED_SCROLL_GAMES = ['snake', 'g2048', 'baby_runner'];

  function syncGameFullscreenMode(forceOff = false) {
    if (typeof document === 'undefined' || !document.body) return;
    const isGamesTab = !forceOff && DarState.state.activeTab === 'games' && Boolean(DarState.state.currentUser);
    const fsOn = isGamesTab && PLAYABLE_FULLSCREEN_GAMES.includes(activeGame);
    const lockOn = fsOn && LOCKED_SCROLL_GAMES.includes(activeGame);
    document.body.classList.toggle('game-fs-active', fsOn);
    document.documentElement.classList.toggle('game-fs-active', fsOn);
    document.body.classList.toggle('game-fs-locked', lockOn);
    document.documentElement.classList.toggle('game-fs-locked', lockOn);
    if (lockOn && typeof window !== 'undefined' && window.scrollTo) {
      window.scrollTo(0, 0);
    }
  }

  function getTodayDateLabel() {
    return (window.DarAPI && DarAPI.getSaudiDateKey) ? DarAPI.getSaudiDateKey(0) : new Date().toISOString().slice(0, 10);
  }

  function getScopedPlaysMeta(gameKey, entry, scopeMode = 'all') {
    const base = parseScoreMeta(entry && entry.details);
    if (scopeMode === 'today') {
      return { cleanDetail: base.cleanDetail, playsCount: 1, playsLabel: '', playsShort: '' };
    }
    if (scopeMode === 'weekly' && window.DarAPI && DarAPI.getMemberWeeklyGamePlays && entry && entry.memberName) {
      const wkCount = DarAPI.getMemberWeeklyGamePlays(entry.memberName, gameKey, 0);
      if (wkCount > 0) {
        return {
          cleanDetail: base.cleanDetail,
          playsCount: wkCount,
          playsLabel: DarAPI.formatPlaysAr ? DarAPI.formatPlaysAr(wkCount, false) : base.playsLabel,
          playsShort: DarAPI.formatPlaysAr ? DarAPI.formatPlaysAr(wkCount, true) : base.playsShort
        };
      }
    }
    return base;
  }

  function getActiveGamePodiumMeta() {
    const map = {
      snake: ['الثعبان', 'متصدرو لعبة الثعبان', 'all'],
      g2048: ['لعبة 2048', 'متصدرو لعبة 2048', 'all'],
      baby_runner: [window.DarBabyRunner ? DarBabyRunner.GAME_KEY : 'مغامرات عبدالرحمن و جود', 'متصدرو مغامرات عبدالرحمن و جود', 'all'],
      wordle: ['الكلمة اليومية', 'صدارة الكلمة اليومية (هذا الأسبوع)', 'weekly'],
      daily_puzzle: ['بازل اليوم', 'صدارة بازل اليوم (هذا الأسبوع)', 'weekly'],
      daily_connections: ['روابط الدار', 'صدارة روابط الدار (هذا الأسبوع)', 'weekly'],
      daily_sprint: ['تحدي 60 ثانية', 'صدارة تحدي 60 ثانية (هذا الأسبوع)', 'weekly'],
      daily_memory: ['ذاكرة اليوم', 'صدارة ذاكرة اليوم (هذا الأسبوع)', 'weekly']
    };
    return map[activeGame] || null;
  }

  function openActiveGamePodiumSheet() {
    const meta = getActiveGamePodiumMeta();
    if (!meta) return;
    const [gameKey, titleText, scopeMode] = meta;
    const list = topNOf(gameKey, 200, scopeMode);
    const medals = ['🥇', '🥈', '🥉'];
    const me = DarState.state.currentUser ? DarState.state.currentUser.name : '';
    const wk = (scopeMode === 'weekly' && window.DarAPI && DarAPI.getSaudiFridayWeekKey)
      ? DarAPI.getSaudiFridayWeekKey()
      : null;
    const html = list.length ? `
      <div class="stack-sm">
        ${list.map((e, i) => {
          const isMe = e.memberName === me;
          const m = getScopedPlaysMeta(gameKey, e, scopeMode);
          return `
            <div class="leader-row" style="${isMe ? 'background:var(--se-blue-50);border-color:#93C5FD;' : ''}">
              <div style="min-width:0;">
                <span style="font-weight:700;">${medals[i] || `#${i + 1}`} ${DarState.esc(DarState.displayName(e.memberName))}${isMe ? ' <span class="badge badge-navy" style="font-size:9.5px;padding:1px 6px;">أنت</span>' : ''}</span>
                <div style="font-size:11px;color:var(--se-ink-500);margin-top:2px;">${DarState.esc(m.cleanDetail || 'نتيجة مسجلة')}</div>
              </div>
              <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;flex-wrap:wrap;justify-content:flex-end;">
                <span class="badge ${i === 0 ? 'badge-gold' : 'badge-navy'}">${DarState.num(e.score)} نقطة</span>
                ${m.playsLabel ? `<span class="score-plays-pill">${DarState.esc(m.playsLabel)}</span>` : ''}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    ` : `<div class="empty-state" style="padding:20px 12px;"><p style="margin:0;">لا توجد نتائج مسجلة بعد — كن أول المتصدرين! 🏆</p></div>`;
    DarUI.openSheet({
      title: `🏆 ${titleText}`,
      subtitle: wk
        ? `${list.length} لاعب هذا الأسبوع (${wk.labelAr})`
        : `${list.length} لاعب في الصدارة`,
      html
    });
  }

  function clearTimers() {
    if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; }
    if (snakeInterval) { clearInterval(snakeInterval); snakeInterval = null; }
    stopRoomSync();
    if (window.DarDailyGames && DarDailyGames.clearDailyTimers) DarDailyGames.clearDailyTimers();
    if (window.DarBabyRunner && DarBabyRunner.cleanup) DarBabyRunner.cleanup();
    if (window.DarMysteryDuel && DarMysteryDuel.cleanup) DarMysteryDuel.cleanup();
    syncGameFullscreenMode(true);
  }

  function render() {
    const el = document.getElementById('view-games');
    if (!el || !DarState.state.currentUser) return;

    // Never wipe out an active Snake session on background Realtime refreshes!
    if (activeGame === 'snake' && snakeInterval !== null && document.getElementById('snakeCanvas')) {
      syncGameFullscreenMode();
      const top = topOf('الثعبان');
      const bestEl = document.getElementById('snakeTopScoreVal');
      if (bestEl) bestEl.textContent = top ? String(DarState.num(top.score)) : '—';
      return;
    }

    // Never wipe out an active Baby Runner session on background Realtime refreshes!
    if (activeGame === 'baby_runner' && window.DarBabyRunner && DarBabyRunner.isRunning()) {
      syncGameFullscreenMode();
      return;
    }

    // Never wipe out active Insan typing inputs during background refreshes!
    if (activeGame === 'insan' && isTypingInInsan()) {
      syncGameFullscreenMode();
      const room = (DarState.state.data.gameRooms || {}).insan;
      if (room && room.status === 'playing') {
        updateInsanLiveMetaInPlace(room.state || {});
        startInsanCountdownIfNeeded();
        return;
      }
    }

    // Preserve typed Tahadi custom topic before re-render
    const existingTopicInput = document.getElementById('tahadiCustomTopic');
    if (existingTopicInput) tahadiCustomTopicVal = existingTopicInput.value;

    // If a non-coordinator is in a multiplayer game that is no longer active/open, return to hub
    if (MULTIPLAYER_GAMES.includes(activeGame) && !DarState.canManageGames() && !isMultiplayerRoomLive(activeGame)) {
      clearTimers();
      activeGame = 'hub';
    }
    if (DAILY_PREVIEW_GAMES.includes(activeGame) && window.DarDailyGames && !DarDailyGames.canAccessDaily()) {
      activeGame = 'hub';
    }
    if (activeGame === 'baby_runner' && !canAccessBabyRunner()) {
      clearTimers();
      activeGame = 'hub';
    }
    if (activeGame === 'mystery_duel' && !canAccessMysteryDuel()) {
      clearTimers();
      activeGame = 'hub';
    }

    syncGameFullscreenMode();

    if (activeGame === 'hub') {
      stopRoomSync();
      el.innerHTML = renderHub();
      return;
    }

    const hasGuide = Boolean(GAME_GUIDES[activeGame]);
    const isDailyChild = ['wordle', 'daily_puzzle', 'daily_connections', 'daily_sprint', 'daily_memory'].includes(activeGame);
    const isSoloChild = ['snake', 'g2048', 'baby_runner'].includes(activeGame);
    const isMultiChild = ['tahadi', 'salfa', 'insan'].includes(activeGame);
    const backTarget = getBackTarget(activeGame) || 'hub';
    const backLabel = isDailyChild ? '→ التحديات' : isSoloChild ? '→ الفردية' : isMultiChild ? '→ الجماعية' : '→ الألعاب';
    const isCategoryPage = activeGame === 'cat_daily' || activeGame === 'cat_solo' || activeGame === 'cat_multi';
    const hasPodiumSheet = Boolean(getActiveGamePodiumMeta());
    const showBabyAdminBtn = activeGame === 'baby_runner' && DarState.isPrimaryAdmin() && window.DarBabyRunner;
    const showMysteryAdminBtn = activeGame === 'mystery_duel' && DarState.isPrimaryAdmin() && window.DarMysteryDuel;
    const showMysteryBoardBtn = activeGame === 'mystery_duel' && window.DarMysteryDuel;
    const todayLbl = getTodayDateLabel();

    const backBar = `
      <div class="games-sticky-backbar">
        <button type="button" class="games-back-btn" onclick="DarViews.Games.openGame('${backTarget}')">${backLabel}</button>
        <div style="display:flex;gap:5px;flex-shrink:0;align-items:center;">
          ${showBabyAdminBtn ? `<button type="button" class="btn btn-primary btn-xs" onclick="DarBabyRunner.openAccessSheet()" title="صلاحية التجربة">👥 الإتاحة</button>` : ''}
          ${showMysteryAdminBtn ? `<button type="button" class="btn btn-primary btn-xs" onclick="DarMysteryDuel.openAccessSheet()" title="الإتاحة والتدشين">👑 الإتاحة</button>` : ''}
          ${showMysteryBoardBtn ? `<button type="button" class="btn btn-soft btn-xs" onclick="DarMysteryDuel.openLeaderboardSheet()" title="فرسان الميدان">🏆 الفرسان</button>` : ''}
          ${hasPodiumSheet ? `<button type="button" class="btn btn-soft btn-xs" onclick="DarViews.Games.openActiveGamePodiumSheet()" title="${isDailyChild ? 'صدارة هذا الأسبوع للعبة' : 'لوحة الصدارة'}">${isDailyChild ? '🏆 صدارة الأسبوع' : '🏆 الصدارة'}</button>` : ''}
          ${hasGuide ? `<button type="button" class="btn btn-gold btn-xs" onclick="DarViews.Games.openHelpSheet()">${DarIcons.get('help', 13)} الشرح</button>` : ''}
          ${!isCategoryPage ? `
            <button type="button" id="gamesSoundToggleBtn" class="btn btn-soft btn-xs" onclick="DarViews.Games.toggleSound()" aria-label="الصوت">
              ${DarState.state.soundMuted ? '🔇' : '🔊'}
            </button>
          ` : `
            <button type="button" class="btn btn-primary btn-xs" onclick="DarViews.Games.openGame('board')">
              ${DarIcons.get('trophy', 13)} الصدارة
            </button>
          `}
        </div>
      </div>
    `;

    if (activeGame === 'cat_daily' && window.DarDailyGames) {
      el.innerHTML = backBar + DarDailyGames.renderDailyCategoryScreen(k => renderCardTop3(k, true));
    } else if (activeGame === 'cat_solo') {
      el.innerHTML = backBar + renderSoloCategory();
    } else if (activeGame === 'cat_multi') {
      el.innerHTML = backBar + renderMultiCategory();
    } else if (activeGame === 'mystery_duel' && window.DarMysteryDuel) {
      el.innerHTML = backBar + DarMysteryDuel.render();
      DarMysteryDuel.mount();
    } else if (activeGame === 'daily_puzzle' && window.DarDailyGames) {
      el.innerHTML = backBar + DarDailyGames.renderPuzzle() + `<div class="card card-compact">${renderGamePodium('بازل اليوم', `صدارة بازل اليوم (اليوم • ${todayLbl})`, 'activeGamePodiumSlot', 'today')}</div>`;
      DarDailyGames.startPuzzleClockIfNeeded();
    } else if (activeGame === 'daily_connections' && window.DarDailyGames) {
      el.innerHTML = backBar + DarDailyGames.renderConnections() + `<div class="card card-compact">${renderGamePodium('روابط الدار', `صدارة روابط الدار (اليوم • ${todayLbl})`, 'activeGamePodiumSlot', 'today')}</div>`;
    } else if (activeGame === 'daily_sprint' && window.DarDailyGames) {
      el.innerHTML = backBar + DarDailyGames.renderSprint() + `<div class="card card-compact">${renderGamePodium('تحدي 60 ثانية', `صدارة تحدي 60 ثانية (اليوم • ${todayLbl})`, 'activeGamePodiumSlot', 'today')}</div>`;
      DarDailyGames.startSprintClockIfNeeded();
    } else if (activeGame === 'daily_memory' && window.DarDailyGames) {
      el.innerHTML = backBar + DarDailyGames.renderMemory() + `<div class="card card-compact">${renderGamePodium('ذاكرة اليوم', `صدارة ذاكرة اليوم (اليوم • ${todayLbl})`, 'activeGamePodiumSlot', 'today')}</div>`;
      DarDailyGames.startMemoryClockIfNeeded();
    } else if (activeGame === 'tahadi') {
      el.innerHTML = backBar + renderTahadi();
      startTahadiCountdownIfNeeded();
      if (!roomSyncInterval && DarState.state.activeTab === 'games') startRoomSyncIfNeeded();
    } else if (activeGame === 'snake') {
      el.innerHTML = backBar + renderSnake();
      drawSnakeFrame(false);
      bindSnakeSwipe();
    } else if (activeGame === 'baby_runner' && window.DarBabyRunner) {
      el.innerHTML = backBar + DarBabyRunner.render();
      DarBabyRunner.mount();
    } else if (activeGame === 'salfa') {
      el.innerHTML = backBar + renderSalfa();
      if (!roomSyncInterval && DarState.state.activeTab === 'games') startRoomSyncIfNeeded();
    } else if (activeGame === 'insan') {
      el.innerHTML = backBar + renderInsan();
      startInsanCountdownIfNeeded();
      if (!roomSyncInterval && DarState.state.activeTab === 'games') startRoomSyncIfNeeded();
    } else if (activeGame === 'wordle') {
      el.innerHTML = backBar + renderWordle();
    } else if (activeGame === 'g2048') {
      el.innerHTML = backBar + render2048();
      bind2048Swipe();
    } else if (activeGame === 'board') {
      el.innerHTML = backBar + renderLeaderboard();
    }
  }

  function toggleSound() {
    DarState.state.soundMuted = !DarState.state.soundMuted;
    if ((activeGame === 'snake' && snakeInterval !== null) || (activeGame === 'baby_runner' && window.DarBabyRunner && DarBabyRunner.isRunning())) {
      const btn = document.getElementById('gamesSoundToggleBtn');
      if (btn) btn.textContent = DarState.state.soundMuted ? '🔇' : '🔊';
      return;
    }
    render();
  }

  function resolveScopedGameKey(gameKey, useWeekly = false) {
    if (!useWeekly) return gameKey;
    const wk = (window.DarAPI && DarAPI.getSaudiFridayWeekKey) ? DarAPI.getSaudiFridayWeekKey().weekKey : '';
    return wk ? `${wk}::${gameKey}` : gameKey;
  }

  function parseScoreMeta(detailsStr) {
    if (window.DarAPI && DarAPI.parseScoreDetails) return DarAPI.parseScoreDetails(detailsStr);
    return { cleanDetail: String(detailsStr || '').trim(), playsCount: 0, playsLabel: '', playsShort: '' };
  }

  function refreshVisiblePodium() {
    if (!DarState.state.currentUser || DarState.state.activeTab !== 'games') return;
    const todayLbl = getTodayDateLabel();
    const podiumMap = {
      daily_puzzle: ['بازل اليوم', `صدارة بازل اليوم (اليوم • ${todayLbl})`, 'today'],
      daily_connections: ['روابط الدار', `صدارة روابط الدار (اليوم • ${todayLbl})`, 'today'],
      daily_sprint: ['تحدي 60 ثانية', `صدارة تحدي 60 ثانية (اليوم • ${todayLbl})`, 'today'],
      daily_memory: ['ذاكرة اليوم', `صدارة ذاكرة اليوم (اليوم • ${todayLbl})`, 'today'],
      wordle: ['الكلمة اليومية', `صدارة الكلمة اليومية (اليوم • ${todayLbl})`, 'today']
    };
    if (podiumMap[activeGame]) {
      const slot = document.getElementById('activeGamePodiumSlot');
      if (slot) {
        const [gk, title, sc] = podiumMap[activeGame];
        slot.outerHTML = renderGamePodium(gk, title, 'activeGamePodiumSlot', sc);
        return;
      }
    }
    if (activeGame === 'snake') {
      const top = topOf('الثعبان');
      const bestEl = document.getElementById('snakeTopScoreVal');
      if (bestEl) bestEl.textContent = top ? String(DarState.num(top.score)) : '—';
      return;
    }
    if (activeGame === 'g2048') {
      const top = topOf('لعبة 2048');
      const bestEl = document.getElementById('top2048Val');
      if (bestEl) bestEl.textContent = top ? String(DarState.num(top.score)) : '—';
      return;
    }
    if (activeGame === 'baby_runner' && window.DarBabyRunner) {
      return;
    }
    if (['hub', 'cat_daily', 'cat_solo', 'cat_multi', 'board'].includes(activeGame)) {
      render();
    }
  }

  function topOf(gameKey, scope = false) {
    return topNOf(gameKey, 1, scope)[0] || null;
  }

  function topNOf(gameKey, limit = 3, scope = false) {
    const scopeMode = scope === 'today' ? 'today' : (scope === 'weekly' || scope === true ? 'weekly' : 'all');
    if (scopeMode === 'today') {
      const list = (window.DarAPI && DarAPI.getDailyScoresForDate)
        ? DarAPI.getDailyScoresForDate(gameKey)
        : [];
      return list.slice(0, limit);
    }
    const dbKey = resolveScopedGameKey(gameKey, scopeMode === 'weekly');
    return (DarState.state.data.games || [])
      .filter(g => g.game === dbKey && DarState.num(g.score) > 0)
      .sort((a, b) => DarState.num(b.score) - DarState.num(a.score))
      .slice(0, limit);
  }

  function renderCardTop3(gameKey, useWeekly = false) {
    const scopeMode = useWeekly === 'today' ? 'today' : (useWeekly ? 'weekly' : 'all');
    const list = topNOf(gameKey, 3, scopeMode);
    const medals = ['🥇', '🥈', '🥉'];
    if (!list.length) {
      return `<div class="game-top3-strip"><div class="game-top3-line" style="justify-content:center;opacity:0.8;"><span>لا توجد نتائج هذا الأسبوع — كن الأول!</span></div></div>`;
    }
    return `
      <div class="game-top3-strip">
        ${list.map((e, i) => {
          const meta = getScopedPlaysMeta(gameKey, e, scopeMode);
          return `
            <div class="game-top3-line">
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${medals[i]} ${DarState.esc(DarState.displayName(e.memberName))}</span>
              <span style="display:inline-flex;align-items:center;gap:4px;flex-shrink:0;white-space:nowrap;">
                <strong>${DarState.num(e.score)}</strong>
                ${meta.playsShort ? `<span style="opacity:0.84;font-size:9.5px;font-weight:700;">(${DarState.esc(meta.playsShort)})</span>` : ''}
              </span>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  const expandedBoardSections = {};

  function toggleBoardSection(secId) {
    if (!secId) return;
    expandedBoardSections[secId] = !expandedBoardSections[secId];
    render();
  }

  function renderGamePodium(gameKey, titleText, containerId = '', scope = false) {
    const scopeMode = scope === 'today' ? 'today' : (scope === 'weekly' || scope === true ? 'weekly' : 'all');
    const list = topNOf(gameKey, 200, scopeMode);
    const medals = ['🥇', '🥈', '🥉'];
    const secId = `podium_${gameKey}_${scopeMode}`;
    const isExpanded = Boolean(expandedBoardSections[secId]);
    const visible = isExpanded ? list : list.slice(0, 3);
    const remaining = list.length - visible.length;
    const me = DarState.state.currentUser ? DarState.state.currentUser.name : '';
    const myIdx = list.findIndex(e => e.memberName === me);
    const showPinnedMe = !isExpanded && myIdx >= 3;

    const renderRow = (e, i) => {
      const meta = getScopedPlaysMeta(gameKey, e, scopeMode);
      const isMe = e.memberName === me;
      return `
        <div class="game-podium-row ${i === 0 ? 'rank-1' : ''} ${isMe ? 'is-me-row' : ''}">
          <div style="min-width:0;">
            <div style="font-weight:700;color:var(--se-navy-900);display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
              <span>${medals[i] || `<span class="rank-num-chip">${i + 1}</span>`}</span>
              <span>${DarState.esc(DarState.displayName(e.memberName))}</span>
              ${isMe ? '<span class="badge badge-info" style="font-size:9.5px;padding:1px 6px;">أنت</span>' : ''}
            </div>
            ${meta.cleanDetail ? `<div class="text-xs text-muted" style="font-size:10.5px;margin-top:1px;">${DarState.esc(meta.cleanDetail)}</div>` : ''}
          </div>
          <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;flex-wrap:wrap;justify-content:flex-end;">
            <span class="badge ${i === 0 ? 'badge-royal' : 'badge-navy'}">${DarState.num(e.score)} نقطة</span>
            ${meta.playsLabel ? `<span class="score-plays-pill">${DarState.esc(meta.playsLabel)}</span>` : ''}
          </div>
        </div>
      `;
    };

    const emptyMsg = scopeMode === 'today'
      ? 'لا توجد نتائج لليوم بعد — كن أول من يفتتح صدارة اليوم! 🔥'
      : 'لا توجد نتائج مسجلة بعد — كن أول المتصدرين!';

    return `
      <div ${containerId ? `id="${containerId}"` : ''} class="stack-sm" style="padding-top:4px;">
        <div class="row-between">
          <span class="text-xs font-bold" style="color:var(--se-navy-900);">🏆 ${DarState.esc(titleText)}</span>
          <span class="text-xs text-muted">${list.length ? `${list.length} ${list.length === 1 ? 'لاعب' : 'لاعبين'}` : 'ابدأ التسجيل'}</span>
        </div>
        ${list.length
          ? `<div class="game-podium-list">
               ${visible.map((e, i) => renderRow(e, i)).join('')}
               ${showPinnedMe ? `
                 <div class="podium-me-divider">ترتيبك الحالي</div>
                 ${renderRow(list[myIdx], myIdx)}
               ` : ''}
             </div>
             ${list.length > 3 ? `
               <button type="button" class="board-expand-btn" onclick="DarViews.Games.toggleBoardSection('${DarState.esc(secId)}')">
                 <span>${isExpanded ? 'إخفاء القائمة ▴' : `عرض باقي الترتيب (+${remaining}) ▾`}</span>
               </button>
             ` : ''}`
          : `<div class="text-xs text-muted" style="text-align:center;padding:8px;">${emptyMsg}</div>`}
      </div>
    `;
  }

  function renderHub() {
    const tahadiLive = isMultiplayerRoomLive('tahadi');
    const salfaLive = isMultiplayerRoomLive('salfa');
    const insanLive = isMultiplayerRoomLive('insan');
    const anyMultiLive = tahadiLive || salfaLive || insanLive;
    const coord = DarState.getCoordinatorName();
    const lastPlayed = (DarState.state.data.games || [])
      .filter(g => g.date && !/^(w_|d_)/.test(String(g.game || '')))
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];

    const streakInfo = window.DarDailyGames ? DarDailyGames.getStreakInfo() : { streak: 0, doneToday: {} };
    const dailyPublic = window.DarDailyGames ? DarDailyGames.isPublicLive() : false;
    const isAdmin = DarState.isAdmin();

    return `
      <div class="row-between" style="gap:8px;">
        <div>
          <h2 style="margin:0;font-size:19px;font-weight:800;color:var(--se-navy-900);">ألعاب دار سَرَّة</h2>
          <p class="text-xs text-muted" style="margin:2px 0 0;">اختر القسم اللي يناسب مزاجك الآن 🎮</p>
        </div>
        <div style="display:flex;gap:6px;flex-shrink:0;">
          ${isAdmin && window.DarWeeklyCrown ? `
            <button type="button" class="btn btn-gold btn-sm" onclick="DarWeeklyCrown.openAdminStudioSheet(0)" title="معاينة ونشر بوستر أبطال الأسبوع">
              👑 التتويج
            </button>
          ` : ''}
          <button class="btn btn-primary btn-sm" onclick="DarViews.Games.openGame('board')">
            ${DarIcons.get('trophy', 15)}
            <span>الصدارة</span>
          </button>
        </div>
      </div>

      ${window.DarWeeklyCrown ? DarWeeklyCrown.renderHubChampionBanner() : ''}

      ${lastPlayed ? `
        <div class="template-strip no-scrollbar">
          <span class="template-pill">🎮 آخر من لعب: <strong>${DarState.esc(lastPlayed.memberName)}</strong> (${DarState.esc(lastPlayed.game)}: ${lastPlayed.score})</span>
        </div>
      ` : ''}

      <div class="stack-md">
        <!-- 1. بوابة التحديات اليومية (ستريك + 5 ألعاب يومية) -->
        <button class="game-portal-card tone-daily" onclick="DarViews.Games.openGame('cat_daily')">
          <div class="row-between" style="width:100%;">
            <span class="badge" style="background:rgba(255,255,255,0.2);color:#FDE68A;">🔥 5 تحديات يومية</span>
            ${streakInfo.streak > 0
              ? `<span class="badge badge-success">🔥 ستريك ${streakInfo.streak} ${streakInfo.streak === 1 ? 'يوم' : 'أيام'}</span>`
              : isAdmin && !dailyPublic
                ? '<span class="badge" style="background:rgba(0,255,134,0.22);color:#A7F3D0;">👑 وضع التجربة</span>'
                : '<span class="badge" style="background:rgba(255,255,255,0.2);color:#FFFFFF;">تتجدد 12 ص</span>'}
          </div>
          <div style="text-align:right;width:100%;">
            <h3 class="portal-title">🔥 التحديات اليومية</h3>
            <p class="portal-desc">تحدي واحد باليوم + ستريك أيام متواصلة 🔥 + مشاركة واتساب بدون حرق!</p>
          </div>
          <div class="portal-tags">
            <span>🔤 الكلمة اليومية</span>
            <span>🧩 بازل العائلة</span>
            <span>🔗 روابط الدار</span>
            <span>⚡ 60 ثانية</span>
            <span>🃏 الذاكرة</span>
          </div>
          <div class="portal-cta">ادخل تحديات اليوم ←</div>
        </button>

        ${canAccessMysteryDuel() ? (() => {
          const mdWaitCnt = DarMysteryDuel.getWaitingCount ? DarMysteryDuel.getWaitingCount() : (DarMysteryDuel.isWaitingRoomLive() ? 1 : 0);
          const mdPlayCnt = DarMysteryDuel.getLivePlayingCount ? DarMysteryDuel.getLivePlayingCount() : 0;
          const mdBadge = mdWaitCnt > 0
            ? `<span class="badge badge-success">● ${mdWaitCnt > 1 ? `${mdWaitCnt} خصوم ينتظرون الآن!` : 'خصم مجهول ينتظر الآن!'}</span>`
            : mdPlayCnt > 0
              ? `<span class="badge" style="background:rgba(0,255,134,0.22);color:#A7F3D0;">🔥 ${mdPlayCnt === 1 ? 'مبارزة شغّالة الآن' : `${mdPlayCnt} مبارزات شغّالة`}</span>`
              : DarMysteryDuel.getMode() !== 'live'
                ? '<span class="badge" style="background:rgba(0,255,134,0.22);color:#A7F3D0;">👑 تجربة خاصة</span>'
                : '<span class="badge" style="background:rgba(0,255,134,0.2);color:#A7F3D0;">🎭 لايف الآن</span>';
          return `
          <!-- 1.5 بوابة ميدان التحدي المجهول (1 ضد 1 لايف • حلبات متعددة) -->
          <button class="game-portal-card tone-mystery" onclick="DarViews.Games.openGame('mystery_duel')">
            <div class="row-between" style="width:100%;">
              <span class="badge" style="background:rgba(255,255,255,0.18);color:#57CEFB;">⚔️ 1 ضد 1 • حلبات متعددة</span>
              ${mdBadge}
            </div>
            <div style="text-align:right;width:100%;">
              <h3 class="portal-title">⚔️ ميدان التحدي المجهول</h3>
              <p class="portal-desc">تحدّ شخصاً من العائلة لايف بدون ما تدري من هو… ولحظة «🎭 كشف القناع» بعد النهاية!</p>
            </div>
            <div class="portal-tags">
              <span>❌⭕ إكس أو المتلاشية</span>
              ${DarMysteryDuel.canAccessC4() ? `<span>🔵🟡 أربع في صف${DarMysteryDuel.getC4Mode() !== 'live' ? ' 🧪' : ''}</span>` : '<span>🔵🟡 أربع في صف (قريباً)</span>'}
              <span>🎭 كشف القناع</span>
            </div>
            <div class="portal-cta">${mdWaitCnt > 0 ? '⚔️ اقبل التحدي المجهول الآن ←' : 'ادخل الميدان ←'}</div>
          </button>`;
        })() : ''}

        <!-- 2. بوابة الألعاب الفردية -->
        <button class="game-portal-card tone-solo" onclick="DarViews.Games.openGame('cat_solo')">
          <div class="row-between" style="width:100%;">
            <span class="badge" style="background:rgba(255,255,255,0.18);color:#FFFFFF;">${canAccessBabyRunner() ? '🎯 3 ألعاب فردية' : '🎯 لعبتان'}</span>
            <span class="badge" style="background:rgba(0,255,134,0.2);color:#A7F3D0;">${canAccessBabyRunner() && window.DarBabyRunner && DarBabyRunner.getMode() !== 'live' ? '👑 تجربة خاصة' : 'متاحة بأي وقت'}</span>
          </div>
          <div style="text-align:right;width:100%;">
            <h3 class="portal-title">🎯 الألعاب الفردية</h3>
            <p class="portal-desc">اكسر الرقم القياسي وتصدّر لوحة شرف العائلة بأي وقت يناسبك.</p>
          </div>
          <div class="portal-tags">
            ${canAccessBabyRunner() ? '<span>👶 مغامرات عبدالرحمن و جود</span>' : ''}
            <span>🐍 لعبة الثعبان</span>
            <span>🔢 تحدي 2048</span>
          </div>
          <div class="portal-cta">افتح الألعاب الفردية ←</div>
        </button>

        <!-- 3. بوابة الألعاب الجماعية -->
        <button class="game-portal-card tone-multi" onclick="DarViews.Games.openGame('cat_multi')">
          <div class="row-between" style="width:100%;">
            <span class="badge" style="background:rgba(255,255,255,0.16);color:#FFFFFF;">👥 3 ألعاب جماعية</span>
            ${anyMultiLive
              ? '<span class="badge badge-success">● جولة مفتوحة الآن!</span>'
              : `<span class="badge" style="background:rgba(0,0,0,0.3);color:#E2E8F0;">🔒 بإشراف ${DarState.esc(coord)}</span>`}
          </div>
          <div style="text-align:right;width:100%;">
            <h3 class="portal-title">👥 الألعاب الجماعية</h3>
            <p class="portal-desc">حماس الجمعات العائلية المباشر — تفتح بإشارة المنسق (${DarState.esc(coord)}) فقط.</p>
          </div>
          <div class="portal-tags">
            <span>🏆 تحدي الدار</span>
            <span>🕵️ برا السالفة</span>
            <span>✍️ إنسان حيوان نبات</span>
          </div>
          <div class="portal-cta">عرض الألعاب الجماعية ←</div>
        </button>
      </div>
    `;
  }

  function renderSoloCategory() {
    const showBaby = canAccessBabyRunner();
    const brMode = (window.DarBabyRunner && DarBabyRunner.getMode) ? DarBabyRunner.getMode() : 'admin_only';
    const brTestersCount = (window.DarBabyRunner && DarBabyRunner.getTesters) ? DarBabyRunner.getTesters().length : 0;
    const isPrimAdmin = DarState.isPrimaryAdmin();

    return `
      <section class="games-section-box">
        <div class="games-section-head">
          <h3 class="section-title">🎯 الألعاب الفردية</h3>
          ${showBaby && isPrimAdmin
            ? `<button type="button" class="btn btn-gold btn-xs" onclick="DarBabyRunner.openAccessSheet()">👑 صلاحية لعبة النونو (${brMode === 'live' ? 'للجميع' : (brTestersCount ? `+${brTestersCount}` : 'أدمن فقط')})</button>`
            : '<span class="badge badge-success">متاحة بأي وقت</span>'}
        </div>

        <div class="game-hub-grid">
          ${showBaby ? `
            <button class="game-cover wide" style="background:linear-gradient(135deg,#0B1D4D 0%,#1E3A8A 55%,#B45309 100%);border:1.5px solid rgba(253,230,138,0.55);" onclick="DarViews.Games.openGame('baby_runner')">
              <div class="row-between">
                <span class="badge" style="background:rgba(253,230,138,0.22);color:#FEF08A;white-space:nowrap;">✨ 3D غرفة الوالدة</span>
                <span class="badge" style="background:${brMode === 'live' ? 'rgba(0,255,134,0.22);color:#A7F3D0' : 'rgba(245,158,11,0.28);color:#FEF08A'};white-space:nowrap;">
                  ${brMode === 'live' ? '🔥 جديدة' : (isPrimAdmin ? `🔒 تجربة خاصة${brTestersCount ? ` (+${brTestersCount})` : ''}` : '🧪 دعوة تجربة خاصة')}
                </span>
              </div>
              <div>
                <h3 style="margin:6px 0 4px;font-size:18px;font-weight:800;">👶 مغامرات عبدالرحمن و جود</h3>
                <p style="margin:0;font-size:12px;color:rgba(255,255,255,0.88);">سباق الحبو على سجادة صالة الوالدة! اجمع اللهايات والرضّاعات والحفاظات وتجاوز أرقام العائلة!</p>
              </div>
              ${renderCardTop3(DarBabyRunner.GAME_KEY)}
            </button>
          ` : ''}

          <button class="game-cover" style="background:linear-gradient(135deg,#001F5E 0%,#0066CC 100%);" onclick="DarViews.Games.openGame('snake')">
            <div class="row-between">
              <span class="badge" style="background:rgba(0,255,134,0.2);color:#A7F3D0;white-space:nowrap;">لمس فقط</span>
            </div>
            <div>
              <h3 style="margin:6px 0 4px;font-size:16px;font-weight:700;">🐍 لعبة الثعبان</h3>
              <p style="margin:0;font-size:11.5px;color:rgba(255,255,255,0.84);">اسحب بإصبعك وتصدّر الصدارة</p>
            </div>
            ${renderCardTop3('الثعبان')}
          </button>

          <button class="game-cover" style="background:linear-gradient(135deg,#00369E 0%,#00B5E2 100%);" onclick="DarViews.Games.openGame('g2048')">
            <div class="row-between">
              <span class="badge" style="background:rgba(255,255,255,0.18);color:#FFFFFF;white-space:nowrap;">ذكاء</span>
            </div>
            <div>
              <h3 style="margin:6px 0 4px;font-size:16px;font-weight:700;">🔢 تحدي 2048</h3>
              <p style="margin:0;font-size:11.5px;color:rgba(255,255,255,0.84);">ادمج الأرقام بالسحب باللمس</p>
            </div>
            ${renderCardTop3('لعبة 2048')}
          </button>
        </div>
      </section>
    `;
  }

  function renderMultiCategory() {
    const tahadiLive = isMultiplayerRoomLive('tahadi');
    const salfaLive = isMultiplayerRoomLive('salfa');
    const insanLive = isMultiplayerRoomLive('insan');
    const isCoord = DarState.canManageGames();
    const coord = DarState.getCoordinatorName();

    const mpBadge = (live) => live
      ? '<span class="badge badge-success" style="white-space:nowrap;">● مفتوحة</span>'
      : isCoord
        ? '<span class="badge" style="background:rgba(0,255,134,0.22);color:#A7F3D0;white-space:nowrap;">👑 ابدأ</span>'
        : `<span class="badge" style="background:rgba(0,0,0,0.34);color:#E2E8F0;white-space:nowrap;">🔒 ${DarState.esc(coord)}</span>`;

    return `
      <section class="games-section-box">
        <div class="games-section-head">
          <h3 class="section-title">👥 الألعاب الجماعية</h3>
          <span class="games-coordinator-pill">🔒 بإشراف: ${DarState.esc(coord)}</span>
        </div>

        <div class="game-hub-grid">
          <button class="game-cover wide ${!isCoord && !tahadiLive ? 'mp-locked' : ''}" style="background:var(--se-grad-hero);" onclick="DarViews.Games.openGame('tahadi')">
            <div class="row-between">
              <span class="badge" style="background:rgba(255,255,255,0.16);color:#FFFFFF;white-space:nowrap;">جماعية حية</span>
              ${mpBadge(tahadiLive)}
            </div>
            <div>
              <h3 style="margin:6px 0 4px;font-size:18.5px;font-weight:700;">🏆 تحدي الدار المباشر</h3>
              <p style="margin:0;font-size:12px;color:rgba(255,255,255,0.84);">حتى 20 سؤالاً بأي موضوع تختاره مع BSM Ai ومنصة تتويج حية</p>
            </div>
            ${renderCardTop3('تحدي الدار')}
          </button>

          <button class="game-cover ${!isCoord && !salfaLive ? 'mp-locked' : ''}" style="background:linear-gradient(135deg,#004D99 0%,#00A896 100%);" onclick="DarViews.Games.openGame('salfa')">
            <div class="row-between">
              <span class="badge" style="background:rgba(255,255,255,0.18);color:#FFFFFF;white-space:nowrap;">جماعية</span>
              ${mpBadge(salfaLive)}
            </div>
            <div>
              <h3 style="margin:6px 0 4px;font-size:16px;font-weight:700;">🕵️ برا السالفة</h3>
              <p style="margin:0;font-size:11.5px;color:rgba(255,255,255,0.84);">تفتح عندما يطلقها ${DarState.esc(coord)}</p>
            </div>
          </button>

          <button class="game-cover ${!isCoord && !insanLive ? 'mp-locked' : ''}" style="background:linear-gradient(135deg,#002B7A 0%,#1D4ED8 100%);" onclick="DarViews.Games.openGame('insan')">
            <div class="row-between">
              <span class="badge" style="background:rgba(255,255,255,0.18);color:#FFFFFF;white-space:nowrap;">لايف + AI</span>
              ${mpBadge(insanLive)}
            </div>
            <div>
              <h3 style="margin:6px 0 4px;font-size:16px;font-weight:700;">✍️ إنسان حيوان نبات</h3>
              <p style="margin:0;font-size:11.5px;color:rgba(255,255,255,0.84);">غرفة لايف + إيقاف وقت + تصحيح BSM Ai</p>
            </div>
            ${renderCardTop3('إنسان حيوان نبات')}
          </button>
        </div>
      </section>
    `;
  }

  // =========================================================================
  // 1) تحدي الدار Live (Kahoot-style Realtime Quiz — Upgraded v17)
  // =========================================================================
  const TAHADI_QUICK_TOPICS = [
    { label: '🕌 ديني وسيرة', topic: 'أسئلة دينية وسيرة نبوية وقصص الأنبياء' },
    { label: '📚 ثقافة وتاريخ', topic: 'ثقافة عامة وتاريخ وأدب ومعلومات مفيدة' },
    { label: '🧩 أمثال وألغاز', topic: 'أمثال شعبية سعودية وألغاز ذكية وممتعة' },
    { label: '🇸🇦 السعودية وتراثها', topic: 'تاريخ المملكة العربية السعودية ومدنها وتراثها ومناطقها' },
    { label: '⚽ رياضة وكورة', topic: 'كرة القدم والرياضة العالمية والسعودية' },
    { label: '🌍 علوم وجغرافيا', topic: 'علوم شيقة وعواصم وعجائب العالم' }
  ];

  function setTahadiCount(n) { tahadiCount = Number(n) || 5; render(); }
  function setTahadiDuration(sec) { tahadiDuration = Number(sec) || 20; render(); }

  const ROOM_META = {
    tahadi: { title: 'تحدي الدار المباشر', icon: '🏆' },
    salfa: { title: 'برا السالفة', icon: '🕵️' },
    insan: { title: 'إنسان حيوان نبات', icon: '✍️' }
  };

  function buildRoomDeepLink(roomKey) {
    const base = String((window.DAR_CONFIG && window.DAR_CONFIG.APP_URL) || (window.location.origin + window.location.pathname)).replace(/\/+$/, '');
    return `${base}/#games/${encodeURIComponent(String(roomKey || 'hub'))}`;
  }

  function shareRoomInviteWhatsapp(roomKey) {
    const meta = ROOM_META[roomKey] || { title: 'غرفة الألعاب', icon: '🎮' };
    const room = (DarState.state.data.gameRooms || {})[roomKey] || {};
    const st = room.state || {};
    const players = Array.isArray(st.players) ? st.players : [];
    const coord = DarState.displayName(DarState.getCoordinatorName());
    const topicLine = roomKey === 'tahadi' && st.topic ? `\n📌 الموضوع: ${st.topic}` : (roomKey === 'salfa' && st.pack ? `\n📌 الفئة: ${st.pack}` : '');
    const link = buildRoomDeepLink(roomKey);
    const msg = `${meta.icon} حيّاكم في غرفة *${meta.title}* على دار سَرَّة! 🔥\nفتحها المنسق (${coord})${topicLine}${players.length ? `\n👥 داخل الغرفة الآن: ${players.length} لاعب` : ''}\n\n🔗 ادخل الغرفة مباشرة من الرابط:\n${link}`;
    DarUI.openWhatsappShare(msg);
  }

  async function copyRoomInviteLink(roomKey) {
    const link = buildRoomDeepLink(roomKey);
    try {
      if (DarUI.copy) {
        DarUI.copy(link, 'تم نسخ رابط الغرفة 🔗');
      } else if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(link);
        DarUI.toast('تم نسخ رابط الغرفة 🔗');
      }
    } catch (e) {
      DarUI.toast('الرابط: ' + link);
    }
  }

  function renderRoomInviteBarHtml(roomKey) {
    return `
      <div class="room-invite-bar">
        <button type="button" class="btn btn-whatsapp btn-xs" style="flex:1;" onclick="DarViews.Games.shareRoomInviteWhatsapp('${roomKey}')">
          ${DarIcons.get('whatsapp', 14)} دعوة العائلة للغرفة (واتساب)
        </button>
        <button type="button" class="btn btn-soft btn-xs" onclick="DarViews.Games.copyRoomInviteLink('${roomKey}')" title="نسخ رابط الغرفة">
          🔗 نسخ الرابط
        </button>
      </div>
    `;
  }

  function getLiveMultiplayerRooms() {
    const rooms = (DarState.state.data && DarState.state.data.gameRooms) || {};
    const out = [];
    ['tahadi', 'salfa', 'insan'].forEach(key => {
      const r = rooms[key];
      if (!r || !r.status || r.status === 'idle' || r.status === 'finished') return;
      if (key === 'salfa' && r.state && r.state.mode === 'majlis') return;
      const meta = ROOM_META[key];
      const players = Array.isArray(r.state && r.state.players) ? r.state.players : [];
      out.push({
        key,
        title: meta.title,
        icon: meta.icon,
        status: r.status,
        playersCount: players.length,
        hostName: DarState.displayName(r.hostName || DarState.getCoordinatorName())
      });
    });
    return out;
  }

  function renderTahadi() {
    const me = DarState.state.currentUser.name;
    const isMgr = DarState.canManageGames();
    const coord = DarState.getCoordinatorName();
    const room = (DarState.state.data.gameRooms || {}).tahadi || { status: 'idle', state: {} };
    const st = room.state || {};
    const status = room.status || (st.active ? 'playing' : 'idle');
    const players = Array.isArray(st.players) ? st.players : [];
    const questions = Array.isArray(st.questions) ? st.questions : [];
    const idx = Number(st.currentIndex || 0);
    const answers = st.answers || {};
    const scores = st.scores || {};

    const qAnswers = answers[idx] || {};
    const allParticipants = Array.from(new Set(players.concat(Object.keys(qAnswers))));
    const unansweredPlayers = allParticipants.filter(p => !qAnswers[p]);
    const isLastQuestion = questions.length > 0 && idx >= questions.length - 1;

    const hostControls = isMgr ? `
      <div class="card stack-sm" style="background:#FFFDF5;border:1.5px solid #F59E0B;">
        <div class="row-between">
          <span class="text-xs font-extrabold" style="color:#92400E;">👑 لوحة تحكم المنسق (${DarState.esc(coord)})</span>
          <span class="badge badge-navy">${status === 'idle' ? 'جاهز للإنشاء' : `${questions.length} سؤال • ${players.length} لاعب`}</span>
        </div>

        ${status === 'idle' || status === 'finished' ? `
          <div class="stack-sm">
            <div class="row-between" style="flex-wrap:wrap;gap:6px;">
              <span class="text-xs font-bold" style="color:var(--se-navy-900);">عدد الأسئلة:</span>
              <div style="display:flex;gap:5px;">
                ${[5, 10, 15, 20].map(n => `
                  <button type="button" class="duration-chip ${tahadiCount === n ? 'active' : ''}" style="padding:5px 11px;font-size:12px;" onclick="DarViews.Games.setTahadiCount(${n})">${n}</button>
                `).join('')}
              </div>
            </div>

            <div class="row-between" style="flex-wrap:wrap;gap:6px;">
              <span class="text-xs font-bold" style="color:var(--se-navy-900);">وقت السؤال:</span>
              <div style="display:flex;gap:5px;">
                ${[15, 20, 30].map(s => `
                  <button type="button" class="duration-chip ${tahadiDuration === s ? 'active' : ''}" style="padding:5px 11px;font-size:12px;" onclick="DarViews.Games.setTahadiDuration(${s})">${s} ث</button>
                `).join('')}
              </div>
            </div>

            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${TAHADI_QUICK_TOPICS.map(t => `
                <button type="button" class="btn btn-primary btn-xs" ${tahadiGenerating ? 'disabled' : ''} onclick="DarViews.Games.tahadiGenerate('${DarState.esc(t.topic)}')">${t.label}</button>
              `).join('')}
            </div>

            <div style="display:flex;gap:6px;align-items:center;">
              <input id="tahadiCustomTopic" class="input" style="flex:1;padding:10px 12px;font-size:13px;" value="${DarState.esc(tahadiCustomTopicVal)}" placeholder="أو اكتب أي موضوع مخصص (مثلاً: سيارات، مسلسلات زمان...)" />
              <button type="button" class="btn btn-gold btn-sm" ${tahadiGenerating ? 'disabled' : ''} onclick="DarViews.Games.tahadiGenerateCustom()">
                ${tahadiGenerating ? '⏳...' : '✨ توليد'}
              </button>
            </div>
          </div>
        ` : `
          ${renderRoomInviteBarHtml('tahadi')}
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${status === 'lobby' ? `
              <button class="btn btn-success btn-sm" style="flex:1;" onclick="DarViews.Games.tahadiLaunchNext()">🚀 إطلاق السؤال الأول</button>
            ` : ''}
            ${status === 'playing' ? `
              <button class="btn btn-gold btn-sm" style="flex:1;" onclick="DarViews.Games.tahadiReveal(false)">
                👁️ كشف الإجابة الآن ${unansweredPlayers.length ? `(متبقي ${unansweredPlayers.length})` : ''}
              </button>
            ` : ''}
            ${status === 'reveal' ? `
              <button class="btn btn-success btn-sm" style="flex:1;" onclick="DarViews.Games.tahadiLaunchNext()">
                ${isLastQuestion ? '🏆 إعلان النتائج النهائية' : `السؤال التالي (${idx + 2}/${questions.length}) ←`}
              </button>
            ` : ''}
            <button class="btn btn-danger-soft btn-xs" onclick="DarViews.Games.tahadiEnd()">🏁 إنهاء واعتماد</button>
          </div>
        `}
      </div>
    ` : '';

    let stage = '';
    if (status === 'idle') {
      stage = `
        <div class="card stack-sm" style="text-align:center;padding:28px 18px;">
          <h3 style="margin:0;font-size:18px;color:var(--se-navy-900);">🏆 غرفة «تحدي الدار» بانتظار المنسق</h3>
          <p class="text-xs text-muted" style="margin:0;line-height:1.6;">المنسق (${DarState.esc(coord)}) يختار عدد الأسئلة والموضوع ويطلق الغرفة لتظهر للجميع لحظياً!</p>
        </div>
      `;
    } else if (status === 'lobby') {
      const joined = players.includes(me);
      stage = `
        <div class="card stack-md" style="text-align:center;">
          <div class="row-between">
            <span class="badge badge-success">● غرفة الانتظار مفتوحة</span>
            <span class="badge badge-navy">${questions.length} سؤال • ${st.durationSec || 20} ث</span>
          </div>
          <div>
            <h3 style="margin:0 0 4px;font-size:18px;color:var(--se-navy-900);">الموضوع: ${DarState.esc(st.topic || 'ثقافة عامة')}</h3>
            <p class="text-xs text-muted" style="margin:0;">تتحدث قائمة المنضمين تلقائياً كل ثانيتين 🟢</p>
          </div>
          <div class="stack-sm">
            <div class="text-xs font-bold" style="color:var(--se-navy-900);">المنضمون الآن (${players.length}):</div>
            <div class="avatar-chip-grid" style="justify-content:center;">
              ${players.map(p => `<span class="avatar-chip selected"><span class="avatar-dot">✓</span>${DarState.esc(p)}</span>`).join('') || '<span class="text-xs text-muted">كن أول المنضمين!</span>'}
            </div>
          </div>
          ${!joined
            ? `<button class="btn btn-gold btn-block" onclick="DarViews.Games.tahadiJoin()">✋ انضم للتحدي الآن</button>`
            : `<p class="text-xs font-bold" style="color:var(--success-700);margin:0;">أنت داخل الغرفة ✓ بانتظار ${DarState.esc(coord)} يضغط «إطلاق السؤال الأول»</p>`}
        </div>
      `;
    } else if (status === 'playing' || status === 'reveal') {
      const qObj = questions[idx];
      const myAns = qAnswers[me];
      const isReveal = status === 'reveal';
      const duration = Number(st.durationSec || 20);
      const elapsed = Math.floor((Date.now() - Number(st.startedAtMs || Date.now())) / 1000);
      const rem = Math.max(0, duration - elapsed);
      const sortedBoard = Object.entries(scores).sort((a, b) => b[1] - a[1]);

      stage = qObj ? `
        <div class="card stack-md">
          <div class="row-between">
            <span class="badge badge-navy">السؤال ${idx + 1} من ${questions.length}</span>
            <span id="tahadiTimer" class="badge ${isReveal ? 'badge-success' : rem <= 5 ? 'badge-danger' : 'badge-warning'}">${isReveal ? '✓ تم الكشف' : `⏱ ${rem} ث`}</span>
          </div>

          <h3 style="margin:0;font-size:17.5px;line-height:1.55;color:var(--se-navy-900);">${DarState.esc(qObj.q)}</h3>

          <div class="stack-sm">
            ${(qObj.options || []).map((opt, oIdx) => {
              const isCorrect = oIdx === Number(qObj.answerIndex);
              const isChosen = myAns && myAns.chosenIdx === oIdx;
              let style = 'background:var(--bg-subtle);border:1.5px solid var(--border-subtle);color:var(--se-navy-900);';
              if (isReveal && isCorrect) style = 'background:var(--success-100);border:2px solid var(--success-600);color:var(--success-700);';
              else if (isReveal && isChosen && !isCorrect) style = 'background:var(--danger-100);border:2px solid var(--danger-600);color:var(--danger-700);';
              else if (isChosen) style = 'background:var(--se-navy-900);border:2px solid var(--se-navy-900);color:#FFFFFF;';
              return `
                <button ${myAns || isReveal || rem === 0 ? 'disabled' : ''} onclick="DarViews.Games.tahadiAnswer(${idx}, ${oIdx}, ${Number(qObj.answerIndex)}, ${duration})"
                  style="width:100%;text-align:right;padding:13px 15px;border-radius:14px;font-weight:700;font-size:14px;${style}">
                  ${DarState.esc(opt)} ${isReveal && isCorrect ? ' ✓' : ''}
                </button>
              `;
            }).join('')}
          </div>

          <!-- حالة إجابات كل لاعب لحظياً -->
          <div class="stack-sm" style="padding-top:6px;border-top:1px solid var(--border-subtle);">
            <div class="row-between text-xs">
              <span class="font-bold" style="color:var(--se-navy-900);">حالة اللاعبين (${Object.keys(qAnswers).length}/${allParticipants.length}):</span>
              ${!isReveal && unansweredPlayers.length > 0
                ? `<span style="color:#B45309;font-weight:700;">⏳ بانتظار ${unansweredPlayers.length}</span>`
                : `<span style="color:var(--success-700);font-weight:700;">الكل جاوب ✓</span>`}
            </div>
            <div class="avatar-chip-grid">
              ${allParticipants.map(p => {
                const ans = qAnswers[p];
                const badgeCls = ans ? (isReveal ? (ans.points > 0 ? 'badge-success' : 'badge-danger') : 'badge-success') : 'badge-navy';
                const icon = ans ? (isReveal ? (ans.points > 0 ? `✅ +${ans.points}` : '❌') : '✅ جاوب') : '⏳ ينتظر';
                return `<span class="badge ${badgeCls}" style="font-size:11px;padding:4px 9px;">${DarState.esc(p)} (${icon})</span>`;
              }).join('')}
            </div>
          </div>

          ${isReveal ? `
            <div class="card card-compact stack-sm" style="background:#FFFBEB;border:1.5px solid #F59E0B;">
              <p class="text-xs font-extrabold" style="margin:0;color:#92400E;">🏆 الترتيب المباشر بعد السؤال ${idx + 1}:</p>
              <div class="game-podium-list">
                ${sortedBoard.map(([n, sc], i) => `
                  <div class="game-podium-row ${i === 0 ? 'rank-1' : ''}">
                    <span style="font-weight:800;color:var(--se-navy-900);">${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`} ${DarState.esc(n)}</span>
                    <span class="badge ${i === 0 ? 'badge-royal' : 'badge-navy'}">${sc} نقطة</span>
                  </div>
                `).join('') || '<span class="text-xs text-muted">لا نقاط بعد</span>'}
              </div>
            </div>
          ` : ''}
        </div>
      ` : '';
    } else if (status === 'finished') {
      const allRanked = Array.from(new Set(players.concat(Object.keys(scores))))
        .map(n => [n, Number(scores[n] || 0)])
        .sort((a, b) => b[1] - a[1]);
      const medals = ['🥇', '🥈', '🥉'];
      stage = `
        <div class="card stack-md tahadi-podium">
          <div style="text-align:center;">
            <span class="badge badge-royal" style="margin-bottom:6px;">🏆 انتهت الجولة — النتائج النهائية</span>
            <h3 style="margin:4px 0;font-size:21px;color:var(--se-navy-900);">
              ${allRanked[0] ? `مبروك لبطل الجولة: ${DarState.esc(allRanked[0][0])} 🎉` : 'انتهت الجولة!'}
            </h3>
            <p class="text-xs text-muted" style="margin:0;">الموضوع: ${DarState.esc(st.topic || 'تحدي الدار')} • تم حفظ نقاط جميع اللاعبين في الصدارة ✓</p>
          </div>
          <div class="game-podium-list">
            ${allRanked.map(([n, sc], i) => `
              <div class="game-podium-row ${i === 0 ? 'rank-1' : ''}">
                <span style="font-weight:800;font-size:14.5px;color:var(--se-navy-900);">${medals[i] || `${i + 1}.`} ${DarState.esc(n)}</span>
                <span class="badge ${i === 0 ? 'badge-royal' : 'badge-navy'}" style="font-size:13px;">${sc} نقطة</span>
              </div>
            `).join('')}
          </div>
          ${isMgr ? `<button class="btn btn-soft btn-block" onclick="DarViews.Games.tahadiCloseRoom()">🔄 إغلاق الغرفة وتجهيز جولة جديدة</button>` : ''}
        </div>
      `;
    }

    return `<div class="stack-md">${hostControls}${stage}</div>`;
  }

  function startTahadiCountdownIfNeeded() {
    if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; }
    const room = (DarState.state.data.gameRooms || {}).tahadi;
    if (!room || room.status !== 'playing') return;
    const st = room.state || {};
    const duration = Number(st.durationSec || 20);
    const startedAt = Number(st.startedAtMs || Date.now());
    const qIdxAtStart = Number(st.currentIndex || 0);

    countdownTimer = setInterval(() => {
      if (activeGame !== 'tahadi') { clearInterval(countdownTimer); countdownTimer = null; return; }
      const rem = Math.max(0, duration - Math.floor((Date.now() - startedAt) / 1000));
      const badge = document.getElementById('tahadiTimer');
      if (badge) {
        badge.textContent = `⏱ ${rem} ث`;
        badge.className = `badge ${rem <= 5 ? 'badge-danger' : 'badge-warning'}`;
      }
      if (rem <= 0) {
        clearInterval(countdownTimer);
        countdownTimer = null;
        if (DarState.canManageGames()) {
          const curRoom = (DarState.state.data.gameRooms || {}).tahadi;
          if (curRoom && curRoom.status === 'playing' && Number(curRoom.state?.currentIndex) === qIdxAtStart) {
            tahadiReveal(true);
          }
        }
      }
    }, 400);
  }

  function tahadiGenerateCustom() {
    const inp = document.getElementById('tahadiCustomTopic');
    const custom = (inp ? inp.value : tahadiCustomTopicVal).trim();
    if (!custom) { DarUI.toast('اكتب الموضوع اللي تبيه أولاً أو اختر من الأزرار فوق'); return; }
    tahadiCustomTopicVal = custom;
    tahadiGenerate(custom);
  }

  async function tahadiGenerate(topic) {
    if (tahadiGenerating) return;
    tahadiGenerating = true;
    render();
    DarUI.toast(`BSM Ai يجهّز ${tahadiCount} أسئلة عن «${topic.slice(0, 24)}»...`);
    try {
      const res = await DarAPI.askBsmAi({ mode: 'quizGen', topic, count: tahadiCount });
      const qs = res && res.quiz && res.quiz.questions;
      if (!Array.isArray(qs) || !qs.length) { DarUI.toast('تعذر توليد الأسئلة، جرّب مرة ثانية'); return; }
      const me = DarState.state.currentUser.name;
      await DarAPI.saveGameRoom('tahadi', 'lobby', {
        topic,
        questions: qs,
        players: [me],
        currentIndex: -1,
        durationSec: tahadiDuration,
        answers: {},
        scores: { [me]: 0 }
      });
      lastSyncedRoomSnap = JSON.stringify((DarState.state.data.gameRooms || {}).tahadi || {});
      if (window.DarAPI && DarAPI.sendWebPush) {
        DarAPI.sendWebPush({
          title: '🏆 غرفة «تحدي الدار» مفتوحة الآن!',
          body: `فتحها ${DarState.displayName(me)} (${qs.length} سؤال عن ${topic.slice(0, 24)}) — ادخل الآن!`,
          tab: 'games',
          excludeMember: me
        });
      }
      DarUI.playSound('correct');
      DarUI.toast(`الغرفة مفتوحة (${qs.length} سؤال)! خلّ العائلة ينضمون ثم أطلق السؤال الأول`);
    } finally {
      tahadiGenerating = false;
      render();
    }
  }

  async function tahadiJoin() {
    const me = DarState.state.currentUser.name;
    await DarAPI.mutateGameRoom('tahadi', room => {
      const st = room.state || {};
      const players = Array.isArray(st.players) ? st.players.slice() : [];
      if (!players.includes(me)) players.push(me);
      st.players = players;
      st.scores = Object.assign({}, st.scores || {});
      if (st.scores[me] === undefined) st.scores[me] = 0;
      return { status: room.status || 'lobby', state: st };
    });
    lastSyncedRoomSnap = JSON.stringify((DarState.state.data.gameRooms || {}).tahadi || {});
    DarUI.playSound('point');
    DarUI.toast('انضممت لغرفة التحدي بنجاح ✓');
    render();
  }

  async function tahadiLaunchNext() {
    const latest = await DarAPI.fetchGameRoom('tahadi');
    const st = JSON.parse(JSON.stringify((latest && latest.state) || {}));
    const nextIdx = Number(st.currentIndex ?? -1) + 1;
    if (nextIdx >= (st.questions || []).length) {
      await tahadiEnd();
      return;
    }
    st.currentIndex = nextIdx;
    st.startedAtMs = Date.now();
    st.active = true;
    await DarAPI.saveGameRoom('tahadi', 'playing', st);
    lastSyncedRoomSnap = JSON.stringify((DarState.state.data.gameRooms || {}).tahadi || {});
    DarUI.playSound('fanfare');
    render();
  }

  async function tahadiAnswer(qIdx, chosenIdx, correctIdx, durationSec) {
    const me = DarState.state.currentUser.name;
    let earnedPts = 0;
    let alreadyAnswered = false;
    let autoRevealed = false;

    await DarAPI.mutateGameRoom('tahadi', room => {
      if (!room || room.status !== 'playing') return null;
      const st = room.state || {};
      if (Number(st.currentIndex) !== Number(qIdx)) return null;
      const players = Array.isArray(st.players) ? st.players.slice() : [];
      if (!players.includes(me)) players.push(me);
      st.players = players;

      const answers = Object.assign({}, st.answers || {});
      const qMap = Object.assign({}, answers[qIdx] || {});
      if (qMap[me]) { alreadyAnswered = true; return null; }

      const rem = Math.max(0, Number(durationSec || 20) - Math.floor((Date.now() - Number(st.startedAtMs || Date.now())) / 1000));
      earnedPts = chosenIdx === correctIdx ? 100 + Math.round((rem / Math.max(1, Number(durationSec || 20))) * 50) : 0;
      qMap[me] = { chosenIdx, points: earnedPts };
      answers[qIdx] = qMap;

      const scores = Object.assign({}, st.scores || {});
      scores[me] = Number(scores[me] || 0) + earnedPts;
      st.answers = answers;
      st.scores = scores;

      // Auto-reveal immediately when ALL players in the room have answered!
      const everyoneAnswered = players.length > 0 && players.every(p => Boolean(qMap[p]));
      autoRevealed = everyoneAnswered;
      return { status: everyoneAnswered ? 'reveal' : 'playing', state: st };
    });

    if (alreadyAnswered) return;
    lastSyncedRoomSnap = JSON.stringify((DarState.state.data.gameRooms || {}).tahadi || {});
    DarUI.playSound(earnedPts > 0 ? 'correct' : 'wrong');
    DarUI.toast(
      autoRevealed
        ? (earnedPts > 0 ? `الكل جاوب! إجابتك صحيحة +${earnedPts} نقطة 🎉` : 'الكل جاوب! تم كشف الإجابة')
        : (earnedPts > 0 ? `إجابة صحيحة! +${earnedPts} نقطة — بانتظار الباقين` : 'تم تسجيل إجابتك — بانتظار الباقين')
    );
    render();
  }

  async function tahadiReveal(isAuto = false) {
    await DarAPI.mutateGameRoom('tahadi', room => {
      if (!room || room.status !== 'playing') return null;
      return { status: 'reveal', state: room.state || {} };
    });
    lastSyncedRoomSnap = JSON.stringify((DarState.state.data.gameRooms || {}).tahadi || {});
    if (!isAuto) DarUI.playSound('fanfare');
    render();
  }

  async function tahadiEnd() {
    const latest = await DarAPI.fetchGameRoom('tahadi');
    const st = (latest && latest.state) || {};
    const scores = st.scores || {};
    const topicLabel = st.topic ? String(st.topic).slice(0, 28) : 'جولة جماعية';

    // Save EVERY participating player's score to Supabase game_scores!
    const entries = Object.entries(scores).filter(([, pts]) => Number(pts) > 0);
    await Promise.all(entries.map(([name, pts]) =>
      DarAPI.saveGameScoreForMember('تحدي الدار', name, Number(pts), topicLabel).catch(() => {})
    ));

    await DarAPI.saveGameRoom('tahadi', 'finished', {
      topic: st.topic || 'تحدي الدار',
      players: st.players || Object.keys(scores),
      scores,
      questionsCount: (st.questions || []).length,
      active: false
    });
    lastSyncedRoomSnap = JSON.stringify((DarState.state.data.gameRooms || {}).tahadi || {});
    DarUI.celebrate();
    DarUI.toast('انتهت جولة «تحدي الدار» وتم حفظ نقاط الجميع في الصدارة! 🏆');
    await DarApp.refreshData(false);
    render();
  }

  async function tahadiCloseRoom() {
    if (!DarState.canManageGames()) return;
    await DarAPI.saveGameRoom('tahadi', 'idle', { active: false });
    lastSyncedRoomSnap = JSON.stringify((DarState.state.data.gameRooms || {}).tahadi || {});
    render();
  }

  // =========================================================================
  // 2) لعبة «برا السالفة» العائلية (Online Realtime + وضع المجلس جوال واحد)
  // =========================================================================
  const SALFA_PACKS = {
    'أكلات شعبية': ['كبسة حاشي', 'جريش', 'مرقوق', 'قرصان', 'مندي لحم', 'مقلقل', 'معصوب', 'عريكة', 'كليجا', 'مطازيز'],
    'أشياء بالبيت': ['دلة القهوة', 'المبخرة', 'المكيف', 'ثلاجة المطبخ', 'الكنبة', 'الريموت', 'السجادة', 'الفرن'],
    'أماكن وطلعات': ['البر والكشتة', 'الكورنيش', 'الاستراحة', 'السوق الشعبي', 'مكة المكرمة', 'أبها', 'العلا'],
    'أجواء العائلة': ['عيد الفطر', 'ليلة رمضان', 'القهوة بعد المغرب', 'عزيمة الخميس', 'القطة الشهرية', 'تجهيز السفر']
  };
  let majlisRevealIdx = -1;
  let majlisSecretShown = false;

  function renderSalfa() {
    const me = DarState.state.currentUser.name;
    const isMgr = DarState.canManageGames();
    const coord = DarState.getCoordinatorName();
    const room = (DarState.state.data.gameRooms || {}).salfa || { status: 'idle', state: {} };
    const st = room.state || {};
    const status = room.status || 'idle';

    if (status === 'idle') {
      if (!isMgr) {
        return `
          <div class="card stack-sm" style="text-align:center;padding:28px 18px;">
            <span class="games-coordinator-pill" style="margin:0 auto;">👑 المنسق: ${DarState.esc(coord)}</span>
            <h3 style="margin:6px 0 4px;font-size:18px;">غرفة «برا السالفة» بانتظار المنسق</h3>
            <p class="text-xs text-muted" style="margin:0;line-height:1.6;">أول ما يبدأ <strong>${DarState.esc(coord)}</strong> الجولة، بتظهر لك بطاقتك السرية وخيارات التصويت هنا تلقائياً!</p>
          </div>
        `;
      }
      const members = (DarState.state.data.members || []).length
        ? DarState.state.data.members.map(m => m.name)
        : window.DAR_CONFIG.CORE_MEMBERS;
      const onlineSet = new Set((DarState.state.onlineUsers || []).map(u => u.name));
      const onlineInList = members.filter(n => onlineSet.has(n));
      const defaultSelected = onlineInList.length >= 3 ? new Set(onlineInList) : new Set(members.slice(0, Math.min(4, members.length)));

      return `
        <div class="card stack-md">
          <div>
            <span class="badge badge-gold">👑 تحكم المنسق (${DarState.esc(coord)}) • برا السالفة</span>
            <h3 style="margin:8px 0 4px;font-size:18px;color:var(--se-navy-900);">ابدأ جولة «برا السالفة»</h3>
            <p class="text-xs text-muted" style="margin:0;line-height:1.5;">واحد منكم ما يعرف السالفة والباقين يسألون بعض عشان يكشفونه!</p>
          </div>

          <div class="field">
            <label class="field-label">اختر التصنيف</label>
            <select id="salfaPackSelect" class="select">
              ${Object.keys(SALFA_PACKS).map(k => `<option value="${DarState.esc(k)}">${DarState.esc(k)}</option>`).join('')}
            </select>
          </div>

          <div class="field">
            <div class="row-between" style="flex-wrap:wrap;gap:6px;margin-bottom:6px;">
              <label class="field-label" style="margin:0;">اللاعبون المشاركون (3 على الأقل)</label>
              <div style="display:flex;gap:5px;flex-wrap:wrap;">
                <button type="button" class="btn btn-soft btn-xs" onclick="DarViews.Games.salfaSelectOnline()">🟢 أونلاين (${onlineInList.length})</button>
                <button type="button" class="btn btn-soft btn-xs" onclick="DarViews.Games.salfaSelectAll()">الكل</button>
                <button type="button" class="btn btn-soft btn-xs" onclick="DarViews.Games.salfaClearAll()">مسح</button>
              </div>
            </div>
            <div class="salfa-players-grid" id="salfaPlayersBox">
              ${members.map(n => {
                const isOn = onlineSet.has(n);
                const checked = defaultSelected.has(n);
                return `
                  <label class="salfa-player-chip ${checked ? 'selected' : ''}" data-online="${isOn ? '1' : '0'}">
                    <input type="checkbox" class="salfa-cb hidden" value="${DarState.esc(n)}" ${checked ? 'checked' : ''} onchange="this.parentElement.classList.toggle('selected', this.checked)" />
                    <span class="salfa-dot ${isOn ? 'online' : ''}"></span>
                    <span class="salfa-player-name">${DarState.esc(n)}</span>
                  </label>
                `;
              }).join('')}
            </div>
          </div>

          <div class="stack-sm">
            <button class="btn btn-primary btn-block" onclick="DarViews.Games.startSalfa('online')">📱 بدء أونلاين (كل شخص بجواله)</button>
            <button class="btn btn-gold btn-block" onclick="DarViews.Games.startSalfa('majlis')">🛋️ وضع المجلس (تمرير جوال واحد)</button>
          </div>
        </div>
      `;
    }

    // Majlis Pass-the-Phone Mode
    if (st.mode === 'majlis') {
      const players = st.players || [];
      if (majlisRevealIdx >= 0 && majlisRevealIdx < players.length) {
        const curPlayer = players[majlisRevealIdx];
        const isOut = curPlayer === st.outsider;
        return `
          <div class="card stack-md" style="text-align:center;padding:28px 18px;">
            <span class="badge badge-gold" style="margin:0 auto;">مرّر الجوال إلى (${majlisRevealIdx + 1}/${players.length})</span>
            <h2 style="margin:0;font-size:24px;">${DarState.esc(curPlayer)}</h2>
            ${majlisSecretShown
              ? `<div class="card" style="background:${isOut ? 'var(--danger-100)' : 'var(--success-100)'};">
                   <p style="margin:0;font-size:18px;font-weight:800;color:${isOut ? 'var(--danger-700)' : 'var(--success-700)'};">
                     ${isOut ? 'أنت برا السالفة! 🤫 مثّل إنك فاهم!' : `السالفة هي: «${DarState.esc(st.word)}»`}
                   </p>
                 </div>
                 <button class="btn btn-primary btn-block" onclick="DarViews.Games.nextMajlisPlayer()">أخفِ ومرّر للي بعده ←</button>`
              : `<button class="btn btn-gold btn-block" onclick="DarViews.Games.showMajlisSecret()">أنا ${DarState.esc(curPlayer)} — اكشف بطاقتي</button>`}
          </div>
        `;
      }

      return `
        <div class="card stack-md" style="text-align:center;">
          <span class="badge badge-success" style="margin:0 auto;">بدأ وقت الأسئلة في المجلس!</span>
          <p class="text-sm" style="margin:0;">التصنيف: <strong>${DarState.esc(st.pack)}</strong></p>
          <p class="text-xs text-muted" style="margin:0;">كل شخص يسأل اللي جنبه سؤال ذكي بدون ما يحرق السالفة، ثم صوّتوا مين برا السالفة!</p>
          ${status === 'reveal'
            ? `<div class="card" style="background:var(--gold-100);border-color:var(--border-gold);">
                 <p class="font-extrabold" style="margin:0 0 4px;font-size:17px;">اللي برا السالفة هو: ${DarState.esc(st.outsider)} 🕵️</p>
                 <p class="text-sm" style="margin:0;">والسالفة كانت: <strong>«${DarState.esc(st.word)}»</strong></p>
               </div>`
            : isMgr ? `<button class="btn btn-gold btn-block" onclick="DarViews.Games.revealSalfa()">كشف مين برا السالفة!</button>` : `<p class="text-xs text-muted">بانتظار المنسق (${DarState.esc(coord)}) يكشف النتيجة</p>`}
          ${isMgr ? `<button class="btn btn-soft btn-block" onclick="DarViews.Games.endSalfa()">جولة جديدة</button>` : ''}
        </div>
      `;
    }

    // Online Realtime Mode (each member sees ONLY their own secret card!)
    const isOut = me === st.outsider;
    const inGame = (st.players || []).includes(me);
    const votes = st.votes || {};
    const myVote = votes[me] || '';

    return `
      <div class="card stack-md">
        <div class="row-between">
          <span class="badge badge-gold">برا السالفة • أونلاين</span>
          <span class="badge badge-navy">${DarState.esc(st.pack)}</span>
        </div>
        ${isMgr ? renderRoomInviteBarHtml('salfa') : ''}

        ${inGame ? `
          <div class="card card-compact" style="text-align:center;background:${isOut ? 'var(--danger-100)' : 'var(--success-100)'};">
            <p class="text-xs font-bold" style="margin:0 0 4px;">بطاقتك السرية (لا تظهر لغيرك):</p>
            <p style="margin:0;font-size:18px;font-weight:800;color:${isOut ? 'var(--danger-700)' : 'var(--success-700)'};">
              ${isOut ? 'أنت «برا السالفة»! 🤫 اسأل وحاول تخمّنها!' : `السالفة: «${DarState.esc(st.word)}»`}
            </p>
          </div>
        ` : '<p class="text-xs text-muted">أنت مشاهد في هذه الجولة.</p>'}

        <div class="stack-sm">
          <span class="text-xs font-bold text-muted">التصويت (من تتوقع أنه برا السالفة؟):</span>
          <div class="salfa-players-grid">
            ${(st.players || []).map(p => {
              const vCount = Object.values(votes).filter(v => v === p).length;
              return `
                <button class="salfa-player-chip ${myVote === p ? 'selected' : ''}" onclick="DarViews.Games.voteSalfa('${DarState.esc(p)}')">
                  <span class="badge badge-navy" style="padding:1px 6px;font-size:10px;">${vCount}</span>
                  <span class="salfa-player-name">${DarState.esc(p)}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        ${status === 'reveal' ? `
          <div class="card card-compact" style="text-align:center;background:var(--gold-100);border-color:var(--border-gold);">
            <p class="font-extrabold" style="margin:0 0 4px;font-size:17px;">اللي برا السالفة هو: ${DarState.esc(st.outsider)} 🕵️</p>
            <p class="text-sm" style="margin:0;">السالفة كانت: <strong>«${DarState.esc(st.word)}»</strong></p>
          </div>
        ` : isMgr
          ? `<button class="btn btn-gold btn-block" onclick="DarViews.Games.revealSalfa()">كشف النتيجة واللي برا السالفة</button>`
          : `<p class="text-xs text-muted" style="text-align:center;margin:0;">بانتظار المنسق (${DarState.esc(coord)}) يكشف النتيجة</p>`}

        ${isMgr ? `<button class="btn btn-soft btn-block" onclick="DarViews.Games.endSalfa()">إنهاء وبدء جولة جديدة</button>` : ''}
      </div>
    `;
  }

  function salfaSelectOnline() {
    let cnt = 0;
    document.querySelectorAll('#salfaPlayersBox .salfa-player-chip').forEach(lbl => {
      const isOn = lbl.getAttribute('data-online') === '1';
      const cb = lbl.querySelector('.salfa-cb');
      if (cb) cb.checked = isOn;
      lbl.classList.toggle('selected', isOn);
      if (isOn) cnt++;
    });
    if (cnt < 3) DarUI.toast(`المتواجدون حالياً ${cnt} — يمكنك إضافة لاعبين آخرين باللمس`);
  }

  function salfaSelectAll() {
    document.querySelectorAll('#salfaPlayersBox .salfa-player-chip').forEach(lbl => {
      const cb = lbl.querySelector('.salfa-cb');
      if (cb) cb.checked = true;
      lbl.classList.add('selected');
    });
  }

  function salfaClearAll() {
    document.querySelectorAll('#salfaPlayersBox .salfa-player-chip').forEach(lbl => {
      const cb = lbl.querySelector('.salfa-cb');
      if (cb) cb.checked = false;
      lbl.classList.remove('selected');
    });
  }

  async function startSalfa(mode) {
    if (!DarState.canManageGames()) { DarUI.toast('بدء الألعاب الجماعية مخصص للمنسق فقط'); return; }
    const pack = document.getElementById('salfaPackSelect').value;
    const players = Array.from(document.querySelectorAll('.salfa-cb:checked')).map(cb => cb.value);
    if (players.length < 3) { DarUI.toast('اختر 3 لاعبين على الأقل'); return; }
    const words = SALFA_PACKS[pack] || SALFA_PACKS['أكلات شعبية'];
    const word = words[Math.floor(Math.random() * words.length)];
    const outsider = players[Math.floor(Math.random() * players.length)];
    majlisRevealIdx = mode === 'majlis' ? 0 : -1;
    majlisSecretShown = false;
    await DarAPI.saveGameRoom('salfa', 'playing', { mode, pack, word, outsider, players, votes: {} });
    lastSyncedRoomSnap = JSON.stringify((DarState.state.data.gameRooms || {}).salfa || {});
    if (mode === 'online' && window.DarAPI && DarAPI.sendWebPush) {
      const meName = DarState.state.currentUser ? DarState.state.currentUser.name : '';
      DarAPI.sendWebPush({
        title: '🕵️ بدأت جولة «برا السالفة»!',
        body: `فئة «${pack}» — افتح الغرفة وشوف بطاقتك السرية 🤫`,
        tab: 'games',
        excludeMember: meName,
        targetMembers: players
      });
    }
    DarUI.playSound('fanfare');
    render();
  }

  function showMajlisSecret() { majlisSecretShown = true; render(); }
  function nextMajlisPlayer() { majlisSecretShown = false; majlisRevealIdx++; render(); }

  async function voteSalfa(targetName) {
    const me = DarState.state.currentUser.name;
    await DarAPI.mutateGameRoom('salfa', room => {
      if (!room || room.status === 'idle') return null;
      const st = room.state || {};
      st.votes = Object.assign({}, st.votes || {}, { [me]: targetName });
      return { status: room.status, state: st };
    });
    lastSyncedRoomSnap = JSON.stringify((DarState.state.data.gameRooms || {}).salfa || {});
    DarUI.playSound('point');
    render();
  }

  async function revealSalfa() {
    if (!DarState.canManageGames()) { DarUI.toast('التحكم بالجولة مخصص للمنسق فقط'); return; }
    await DarAPI.mutateGameRoom('salfa', room => ({ status: 'reveal', state: room.state || {} }));
    lastSyncedRoomSnap = JSON.stringify((DarState.state.data.gameRooms || {}).salfa || {});
    DarUI.celebrate();
    render();
  }

  async function endSalfa() {
    if (!DarState.canManageGames()) { DarUI.toast('التحكم بالجولة مخصص للمنسق فقط'); return; }
    majlisRevealIdx = -1;
    await DarAPI.saveGameRoom('salfa', 'idle', {});
    lastSyncedRoomSnap = JSON.stringify((DarState.state.data.gameRooms || {}).salfa || {});
    render();
  }

  // =========================================================================
  // 3) إنسان حيوان نبات جماد بلاد (Live Multiplayer Lobby + Stop-Clock + AI Grader!)
  // =========================================================================
  const INSAN_LETTERS = ['أ', 'ب', 'ت', 'ج', 'ح', 'خ', 'د', 'ر', 'س', 'ش', 'ص', 'ع', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و'];
  const INSAN_FIELD_LABELS = { human: 'إنسان', animal: 'حيوان', plant: 'نبات', object: 'جماد', country: 'بلاد' };

  function setInsanDuration(sec) { insanDuration = Number(sec) || 60; render(); }

  function buildInsanLiveMetaHtml(st) {
    const players = Array.isArray(st.players) ? st.players : [];
    const entries = st.entries || {};
    const allP = Array.from(new Set(players.concat(Object.keys(entries))));
    const stopBanner = st.finishedFirstBy
      ? `<div class="insan-stop-alert">🏁 <strong>${DarState.esc(st.finishedFirstBy)}</strong> خلّص أول واحد! أسرع — باقي ثواني معدودة للجميع!</div>`
      : '';
    const chips = allP.map(p =>
      `<span class="badge ${entries[p] ? 'badge-success' : 'badge-navy'}" style="font-size:11px;padding:3px 8px;">${entries[p] ? '✅' : '⏳'} ${DarState.esc(p)}</span>`
    ).join('');
    return `${stopBanner}<div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:4px;">${chips}</div>`;
  }

  function updateInsanLiveMetaInPlace(st) {
    const metaEl = document.getElementById('insanLiveMeta');
    if (metaEl) metaEl.innerHTML = buildInsanLiveMetaHtml(st);
  }

  function renderInsan() {
    const me = DarState.state.currentUser.name;
    const isMgr = DarState.canManageGames();
    const coord = DarState.getCoordinatorName();
    const room = (DarState.state.data.gameRooms || {}).insan || { status: 'idle', state: {} };
    const st = room.state || {};
    const status = room.status || 'idle';

    if (status === 'idle') {
      return `
        <div class="card stack-md" style="text-align:center;padding:24px 18px;">
          <span class="games-coordinator-pill" style="margin:0 auto;">👑 المنسق: ${DarState.esc(coord)}</span>
          <h3 style="margin:0;font-size:20px;color:var(--se-navy-900);">✍️ إنسان • حيوان • نبات • جماد • بلاد</h3>
          <p class="text-xs text-muted" style="margin:0;line-height:1.6;">
            لعبة جماعية لايف! الكل يدخل الغرفة معاً، وأول شخص يخلص يضغط «خلصت! 🏁» ويوقف الوقت، و<strong>BSM Ai</strong> يصحّح الإجابات ذكياً!
          </p>
          ${isMgr ? `
            <div class="row-between" style="justify-content:center;gap:8px;">
              <span class="text-xs font-bold" style="color:var(--se-navy-900);">مدة الجولة:</span>
              ${[45, 60, 90].map(s => `
                <button type="button" class="duration-chip ${insanDuration === s ? 'active' : ''}" style="padding:6px 12px;" onclick="DarViews.Games.setInsanDuration(${s})">${s} ثانية</button>
              `).join('')}
            </div>
            <button class="btn btn-primary btn-block" onclick="DarViews.Games.openInsanLobby()">🚪 افتح غرفة الانتظار (لايف)</button>
          ` : `<p class="text-xs font-bold" style="color:var(--se-blue-600);margin:0;">بانتظار المنسق (${DarState.esc(coord)}) يفتح الغرفة...</p>`}
        </div>
      `;
    }

    if (status === 'lobby') {
      const players = Array.isArray(st.players) ? st.players : [];
      const joined = players.includes(me);
      return `
        <div class="card stack-md" style="text-align:center;">
          <div class="row-between">
            <span class="badge badge-success">● غرفة الانتظار مفتوحة</span>
            <span class="badge badge-navy">⏱ ${Number(st.durationSec || 60)} ثانية</span>
          </div>
          <div>
            <h3 style="margin:0 0 4px;font-size:19px;color:var(--se-navy-900);">استعدوا للسباق العائلي! 🔥</h3>
            <p class="text-xs text-muted" style="margin:0;">تتحدث قائمة اللاعبين تلقائياً كل ثانيتين</p>
          </div>
          <div class="stack-sm">
            <div class="text-xs font-bold" style="color:var(--se-navy-900);">المتواجدون في الغرفة (${players.length}):</div>
            <div class="avatar-chip-grid" style="justify-content:center;">
              ${players.map(p => `<span class="avatar-chip selected"><span class="avatar-dot">✓</span>${DarState.esc(p)}</span>`).join('')}
            </div>
          </div>
          ${!joined
            ? `<button class="btn btn-gold btn-block" onclick="DarViews.Games.insanJoin()">✋ انضم للسباق الآن</button>`
            : `<p class="text-xs font-bold" style="color:var(--success-700);margin:0;">أنت داخل الغرفة ✓ جاهز للحرف العشوائي!</p>`}
          ${isMgr ? `
            <div class="stack-sm" style="padding-top:8px;border-top:1px solid var(--border-subtle);">
              ${renderRoomInviteBarHtml('insan')}
              <button class="btn btn-success btn-block" onclick="DarViews.Games.launchInsanRound()">🚀 إطلاق الجولة بحرف عشوائي الآن!</button>
              <button class="btn btn-soft btn-xs" onclick="DarViews.Games.closeInsanRoom()">إغلاق الغرفة</button>
            </div>
          ` : ''}
        </div>
      `;
    }

    if (status === 'grading') {
      return `
        <div class="card stack-md" style="text-align:center;padding:30px 18px;">
          <div style="font-size:40px;">🤖</div>
          <h3 style="margin:0;font-size:19px;color:var(--se-navy-900);">BSM Ai يصحّح الإجابات الآن...</h3>
          <p class="text-xs text-muted" style="margin:0;">يتحقق من صحة كل كلمة بحرف «${DarState.esc(st.letter)}» والتصنيف وعدم التكرار</p>
        </div>
      `;
    }

    if (status === 'results') {
      const entries = st.entries || {};
      const graded = st.graded || {};
      const speedWinner = st.speedWinner || '';
      const ranked = Object.keys(entries)
        .map(name => ({
          name,
          entry: entries[name] || {},
          g: graded[name] || { fields: {}, total: 0 },
          bonus: speedWinner === name ? 10 : 0,
          finalTotal: Number((graded[name]?.total) || 0) + (speedWinner === name ? 10 : 0)
        }))
        .sort((a, b) => b.finalTotal - a.finalTotal);
      const medals = ['🥇', '🥈', '🥉'];

      return `
        <div class="card stack-md">
          <div class="row-between">
            <span class="badge badge-royal" style="font-size:14px;">🏆 نتائج حرف «${DarState.esc(st.letter)}»</span>
            <span class="badge badge-navy">${st.gradeEngine === 'gemini-ai' ? '🤖 تصحيح BSM Ai' : '✓ تصحيح تلقائي'}</span>
          </div>

          ${ranked.length ? `
            <div class="stack-md">
              ${ranked.map((r, i) => `
                <div class="insan-grade-card ${i === 0 ? 'rank-1' : ''}">
                  <div class="row-between" style="margin-bottom:8px;">
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                      <strong style="font-size:15px;color:var(--se-navy-900);">${medals[i] || `${i + 1}.`} ${DarState.esc(r.name)}</strong>
                      ${r.bonus > 0 ? '<span class="badge badge-success" style="font-size:10px;padding:2px 7px;">⚡ أسرع واحد +10</span>' : ''}
                    </div>
                    <span class="badge ${i === 0 ? 'badge-royal' : 'badge-navy'}" style="font-size:13px;">${r.finalTotal} نقطة</span>
                  </div>
                  <div class="insan-fields-breakdown">
                    ${['human', 'animal', 'plant', 'object', 'country'].map(fk => {
                      const fr = (r.g.fields && r.g.fields[fk]) || { valid: false, pts: 0, note: 'فارغ' };
                      const raw = r.entry[fk] || '—';
                      return `
                        <div class="insan-grade-row ${fr.valid ? 'ok' : 'bad'}">
                          <span class="insan-cat-lbl">${INSAN_FIELD_LABELS[fk]}:</span>
                          <strong class="insan-val-txt">${DarState.esc(raw)}</strong>
                          <span class="insan-pts-pill">${fr.valid ? `✅ +${fr.pts}` : `❌ 0`}</span>
                        </div>
                      `;
                    }).join('')}
                  </div>
                </div>
              `).join('')}
            </div>
          ` : '<p class="text-xs text-muted" style="text-align:center;">لم يُرسل أحد إجابات في هذه الجولة</p>'}

          ${isMgr ? `
            <div class="stack-sm">
              <button class="btn btn-primary btn-block" onclick="DarViews.Games.launchInsanRound()">🔄 جولة جديدة مباشرة بحرف آخر</button>
              <button class="btn btn-soft btn-block" onclick="DarViews.Games.closeInsanRoom()">إغلاق الغرفة</button>
            </div>
          ` : `<p class="text-xs text-muted" style="text-align:center;margin:0;">بانتظار المنسق (${DarState.esc(coord)}) يطلق الجولة التالية</p>`}
        </div>
      `;
    }

    // status === 'playing'
    const endsAt = Number(st.endsAtMs || (Number(st.startedAtMs || Date.now()) + Number(st.durationSec || 60) * 1000));
    const rem = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
    const entries = st.entries || {};
    const myEntry = entries[me];

    if (!myEntry && rem > 0) {
      return `
        <form onsubmit="DarViews.Games.submitInsan(event)" class="card stack-md">
          <div class="row-between">
            <span class="badge badge-royal" style="font-size:17px;padding:6px 16px;">الحرف: ${DarState.esc(st.letter)}</span>
            <span id="insanTimer" class="badge ${rem <= 10 ? 'badge-danger' : 'badge-warning'}" style="font-size:14px;">⏱ ${rem} ث</span>
          </div>

          <div id="insanLiveMeta">${buildInsanLiveMetaHtml(st)}</div>

          <div class="field"><label class="field-label">👤 إنسان</label><input id="ins_human" class="input" autocomplete="off" placeholder="اسم بحرف ${DarState.esc(st.letter)}..." /></div>
          <div class="field"><label class="field-label">🦁 حيوان</label><input id="ins_animal" class="input" autocomplete="off" placeholder="حيوان بحرف ${DarState.esc(st.letter)}..." /></div>
          <div class="field"><label class="field-label">🌿 نبات</label><input id="ins_plant" class="input" autocomplete="off" placeholder="نبات أو فاكهة بحرف ${DarState.esc(st.letter)}..." /></div>
          <div class="field"><label class="field-label">🪑 جماد</label><input id="ins_object" class="input" autocomplete="off" placeholder="جماد بحرف ${DarState.esc(st.letter)}..." /></div>
          <div class="field"><label class="field-label">🌍 بلاد</label><input id="ins_country" class="input" autocomplete="off" placeholder="دولة أو مدينة بحرف ${DarState.esc(st.letter)}..." /></div>

          <button type="submit" class="btn btn-success btn-block">🏁 خلصت! أرسل إجاباتي</button>
        </form>
      `;
    }

    // Submitted OR time up -> Waiting for remaining players / AI grading
    const allSubmitted = Object.keys(entries);
    return `
      <div class="card stack-md" style="text-align:center;">
        <div class="row-between">
          <span class="badge badge-royal">الحرف: ${DarState.esc(st.letter)}</span>
          <span id="insanTimer" class="badge ${rem <= 0 ? 'badge-success' : 'badge-warning'}">${rem <= 0 ? 'انتهى الوقت!' : `⏱ ${rem} ث`}</span>
        </div>
        <h3 style="margin:0;font-size:18px;color:var(--se-navy-900);">
          ${myEntry ? '✅ تم إرسال إجاباتك بنجاح!' : '⏰ انتهى وقت الجولة!'}
        </h3>
        <div id="insanLiveMeta">${buildInsanLiveMetaHtml(st)}</div>
        <p class="text-xs text-muted" style="margin:0;">أرسل حتى الآن ${allSubmitted.length} لاعب — بانتظار التصحيح الذكي من BSM Ai</p>
        ${isMgr ? `
          <button class="btn btn-gold btn-block" onclick="DarViews.Games.gradeInsanRound()">
            🤖 إنهاء الوقت والتصحيح بـ BSM Ai الآن
          </button>
        ` : ''}
      </div>
    `;
  }

  function startInsanCountdownIfNeeded() {
    if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; }
    const room = (DarState.state.data.gameRooms || {}).insan;
    if (!room || room.status !== 'playing') return;
    const st = room.state || {};
    const roundId = String(st.roundId || st.startedAtMs || '');

    countdownTimer = setInterval(() => {
      if (activeGame !== 'insan') { clearInterval(countdownTimer); countdownTimer = null; return; }
      const curRoom = (DarState.state.data.gameRooms || {}).insan;
      if (!curRoom || curRoom.status !== 'playing') { clearInterval(countdownTimer); countdownTimer = null; return; }
      const curSt = curRoom.state || {};
      const endsAt = Number(curSt.endsAtMs || (Number(curSt.startedAtMs || Date.now()) + Number(curSt.durationSec || 60) * 1000));
      const rem = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      const el = document.getElementById('insanTimer');
      if (el) {
        el.textContent = rem > 0 ? `⏱ ${rem} ث` : 'انتهى الوقت!';
        el.className = `badge ${rem <= 10 ? 'badge-danger' : 'badge-warning'}`;
      }
      if (rem <= 0) {
        clearInterval(countdownTimer);
        countdownTimer = null;
        handleInsanTimeout(roundId);
      }
    }, 400);
  }

  async function handleInsanTimeout(roundId) {
    const me = DarState.state.currentUser.name;
    // Auto-submit whatever the user has typed before locking out!
    if (isTypingInInsan() && insanAutoSubmittedRound !== roundId) {
      insanAutoSubmittedRound = roundId;
      await submitInsanEntry(true);
    } else {
      render();
    }
    if (DarState.canManageGames()) {
      setTimeout(() => {
        const latest = (DarState.state.data.gameRooms || {}).insan;
        if (latest && latest.status === 'playing' && String(latest.state?.roundId || latest.state?.startedAtMs || '') === roundId) {
          gradeInsanRound();
        }
      }, 1800);
    }
  }

  async function openInsanLobby() {
    if (!DarState.canManageGames()) { DarUI.toast('بدء الألعاب الجماعية مخصص للمنسق فقط'); return; }
    const me = DarState.state.currentUser.name;
    await DarAPI.saveGameRoom('insan', 'lobby', {
      players: [me],
      durationSec: insanDuration,
      entries: {},
      graded: null
    });
    lastSyncedRoomSnap = JSON.stringify((DarState.state.data.gameRooms || {}).insan || {});
    if (window.DarAPI && DarAPI.sendWebPush) {
      DarAPI.sendWebPush({
        title: '✍️ غرفة «إنسان حيوان نبات» مفتوحة الآن!',
        body: `فتحها ${DarState.displayName(me)} — ادخل غرفة الانتظار قبل إطلاق الحرف 🔥`,
        tab: 'games',
        excludeMember: me
      });
    }
    DarUI.playSound('correct');
    DarUI.toast('غرفة الانتظار مفتوحة الآن! خلّ العائلة ينضمون ثم أطلق الجولة');
    render();
  }

  async function insanJoin() {
    const me = DarState.state.currentUser.name;
    await DarAPI.mutateGameRoom('insan', room => {
      const st = room.state || {};
      const players = Array.isArray(st.players) ? st.players.slice() : [];
      if (!players.includes(me)) players.push(me);
      st.players = players;
      return { status: room.status || 'lobby', state: st };
    });
    lastSyncedRoomSnap = JSON.stringify((DarState.state.data.gameRooms || {}).insan || {});
    DarUI.playSound('point');
    DarUI.toast('انضممت لغرفة السباق ✓');
    render();
  }

  async function launchInsanRound() {
    if (!DarState.canManageGames()) { DarUI.toast('بدء الألعاب الجماعية مخصص للمنسق فقط'); return; }
    const latest = await DarAPI.fetchGameRoom('insan');
    const prevPlayers = Array.isArray(latest?.state?.players) && latest.state.players.length
      ? latest.state.players
      : [DarState.state.currentUser.name];
    const dur = Number(latest?.state?.durationSec || insanDuration || 60);
    const letter = INSAN_LETTERS[Math.floor(Math.random() * INSAN_LETTERS.length)];
    const now = Date.now();
    insanAutoSubmittedRound = '';
    insanGradingInFlight = false;
    await DarAPI.saveGameRoom('insan', 'playing', {
      roundId: String(now),
      letter,
      durationSec: dur,
      startedAtMs: now,
      endsAtMs: now + dur * 1000,
      players: prevPlayers,
      entries: {},
      submittedAt: {},
      finishedFirstBy: '',
      graded: null
    });
    lastSyncedRoomSnap = JSON.stringify((DarState.state.data.gameRooms || {}).insan || {});
    DarUI.playSound('fanfare');
    DarUI.toast(`انطلقت الجولة بحرف «${letter}»! 🏁`);
    render();
  }

  async function submitInsan(e) {
    if (e && e.preventDefault) e.preventDefault();
    await submitInsanEntry(false);
  }

  async function submitInsanEntry(isTimeoutAuto = false) {
    const me = DarState.state.currentUser.name;
    const entry = {
      human: (document.getElementById('ins_human')?.value || '').trim(),
      animal: (document.getElementById('ins_animal')?.value || '').trim(),
      plant: (document.getElementById('ins_plant')?.value || '').trim(),
      object: (document.getElementById('ins_object')?.value || '').trim(),
      country: (document.getElementById('ins_country')?.value || '').trim()
    };
    const filledAll5 = ['human', 'animal', 'plant', 'object', 'country'].every(k => entry[k].length >= 2);
    let stoppedClock = false;
    let everyoneDone = false;

    await DarAPI.mutateGameRoom('insan', room => {
      if (!room || room.status !== 'playing') return null;
      const st = room.state || {};
      const players = Array.isArray(st.players) ? st.players.slice() : [];
      if (!players.includes(me)) players.push(me);
      st.players = players;

      st.entries = Object.assign({}, st.entries || {}, { [me]: entry });
      st.submittedAt = Object.assign({}, st.submittedAt || {}, { [me]: Date.now() });

      // First player who completes all 5 fields stops the clock to a 10s final sprint!
      if (!isTimeoutAuto && filledAll5 && !st.finishedFirstBy) {
        st.finishedFirstBy = me;
        const capEnds = Date.now() + 10000;
        st.endsAtMs = Math.min(Number(st.endsAtMs || capEnds), capEnds);
        stoppedClock = true;
      }

      everyoneDone = players.length > 0 && players.every(p => Boolean(st.entries[p]));
      return { status: 'playing', state: st };
    });

    lastSyncedRoomSnap = JSON.stringify((DarState.state.data.gameRooms || {}).insan || {});
    DarUI.playSound('correct');
    if (stoppedClock) {
      DarUI.toast('🏁 كفو! أوقفت الوقت على 10 ثواني للباقين!');
    } else if (!isTimeoutAuto) {
      DarUI.toast('تم إرسال إجاباتك ✓ بانتظار تصحيح BSM Ai');
    }
    render();

    if (everyoneDone && DarState.canManageGames()) {
      gradeInsanRound();
    }
  }

  async function gradeInsanRound() {
    if (!DarState.canManageGames() || insanGradingInFlight) return;
    insanGradingInFlight = true;
    try {
      const latest = await DarAPI.fetchGameRoom('insan');
      const st = JSON.parse(JSON.stringify((latest && latest.state) || {}));
      if (!st.letter) return;

      await DarAPI.saveGameRoom('insan', 'grading', st);
      lastSyncedRoomSnap = JSON.stringify((DarState.state.data.gameRooms || {}).insan || {});
      render();

      const { graded, engine } = await DarAPI.gradeInsanWithAI(st.letter, st.entries || {});

      // Award +10 speed bonus to first finisher if they got at least 3 valid answers
      let speedWinner = '';
      if (st.finishedFirstBy && graded[st.finishedFirstBy]) {
        const validCount = Object.values(graded[st.finishedFirstBy].fields || {}).filter(f => f.valid).length;
        if (validCount >= 3) speedWinner = st.finishedFirstBy;
      }

      // Save all players' scores to Supabase game_scores
      const saves = Object.keys(graded).map(name => {
        const finalPts = Number(graded[name].total || 0) + (speedWinner === name ? 10 : 0);
        if (finalPts > 0) {
          return DarAPI.saveGameScoreForMember('إنسان حيوان نبات', name, finalPts, `حرف ${st.letter}`).catch(() => {});
        }
        return Promise.resolve();
      });
      await Promise.all(saves);

      st.graded = graded;
      st.gradeEngine = engine;
      st.speedWinner = speedWinner;
      await DarAPI.saveGameRoom('insan', 'results', st);
      lastSyncedRoomSnap = JSON.stringify((DarState.state.data.gameRooms || {}).insan || {});
      DarUI.celebrate();
      DarUI.toast(engine === 'gemini-ai' ? '🤖 تم التصحيح بـ BSM Ai وحفظ نقاط الجميع!' : '✓ تم التصحيح وحفظ نقاط الجميع!');
      await DarApp.refreshData(false);
      render();
    } finally {
      insanGradingInFlight = false;
    }
  }

  async function closeInsanRoom() {
    if (!DarState.canManageGames()) return;
    await DarAPI.saveGameRoom('insan', 'idle', {});
    lastSyncedRoomSnap = JSON.stringify((DarState.state.data.gameRooms || {}).insan || {});
    render();
  }

  // =========================================================================
  // 4) تحدي الكلمة اليومي — v54 Anti-Cheat Per-Member Wordle + Admin Word Bank
  // =========================================================================
  const WORDLE_BANK_B64 = '2LnYp9im2YTYqXzYp9mE2K/Yp9ixfNin2YTYrtmK2LF82LPYudin2K/YqXzZhdio2LHZiNmDfNiq2YHYp9ik2YR82YPYsdmK2YXYqXzYsdit2YTYp9iqfNi22YrYp9mB2Kl82KrZiNin2LXZhHzYrNmF2LnYp9iqfNmH2K/Yp9mK2Kd82KfZhNmI2LfZhnzYs9mE2KfZhdipfNi02KzYp9i52Kl82YXYsdmI2KHYqXzYs9it2KfYqNipfNio2LTYp9ix2Kl82YPYsdin2YXYqXzYo9mF2KfZhtipfNio2LPYp9i32Kl82YXZhtin2LLZhHzZhdis2KfZhNizfNmB2YbYrNin2YZ82YXYqNiu2LHYqXzYs9mB2YrZhtipfNit2K/ZitmC2Kl82YXYr9ix2LPYqXzZhdmD2KrYqNipfNi12K3Ysdin2KF82YbYrtmK2YTYqXzYp9io2KrYs9mFfNiq2LnYp9mI2YZ82LXYr9in2YLYqXzYo9i12KfZhNipfNmI2YTZitmF2Kl82LnYstmK2YXYqXzYstmK2KfYsdipfNil2K3Ys9in2YZ82YXYutmB2LHYqXzZh9iv2KfZitipfNi52KjYp9iv2Kl82KrZhNin2YjYqXzYsdmF2LbYp9mGfNin2YTYudmK2K982YHYp9mG2YjYs3zZhtiz2KfYptmFfNi02KrZiNmK2Kl82LXZitmB2YrYqXzYp9mE2LTZhdizfNin2YTZgtmF2LF82KfZhNio2K3YsXzYp9mE2YbZh9ixfNin2YTYs9mK2YR82KfZhNmF2LfYsXzYp9mE2KjYsdmCfNin2YTYsdi52K982KfZhNi62YrZhXzYp9mE2YHYrNixfNin2YTYuNmH2LF82KfZhNi52LXYsXzYp9mE2YTZitmEfNin2YTYtdio2K182KfZhNi22K3ZiXzYp9mE2LnZhdixfNin2YTZgtmE2Kh82KfZhNix2YjYrXzYp9mE2LnZgtmEfNin2YTYrdmE2YV82KfZhNij2YXZhHzYp9mE2YHYsditfNin2YTZhtmI2LF82KfZhNi52YTZhXzYp9mE2KPYr9iofNin2YTYtNi52LF82KfZhNi12KjYsXzYp9mE2LTZg9ixfNin2YTYrdmF2K982KfZhNiw2YPYsXzYp9mE2YbYtdixfNin2YTZgdmI2LJ82KXZhtis2KfYsnzYpdio2K/Yp9i5fNiq2LfZiNmK2LF82KrZgtmG2YrYqXzYqNix2YXYrNipfNmF2YbYtdin2Kp82KrYt9io2YrZgnzYsdiz2KfZhNipfNin2K3YqtmB2YR82KrZh9mG2KbYqXzZhdio2KfYsdmDfNij2YHYsdin2K182LPYudmI2K/ZinzYp9mE2K7YqNixfNis2YrYstin2YZ82KrZhdix2KfYqnzZg9mE2YrYrNinfNit2YbZitmG2Yp82LnYuNmK2YXYqXzZhti42KfZgdipfNmF2YbYuNmI2LF82YXYrdi42YjYuHzYuNin2YfYsdipfNi32KjZiti52Kl82LfYp9im2LHYqXzYs9mK2KfYsdipfNmB2YbYp9iv2YJ82KPYs9mI2KfZgnzZhdiq2KfYrNixfNmF2LnYp9ix2LZ82YXZgtmE2YLZhHzZhdix2YLZiNmCfNmG2LnZhtin2Ll82YTZitmF2YjZhnzYsdmF2KfZhtipfNiq2YHYp9it2Kl82YXYstix2LnYqXzYqNiz2KrYp9mGfNix2YrYrdin2YZ82K7Ystin2YXZiXzZhNik2YTYpNipfNmF2LHYrNin2YZ82YrYp9mC2YjYqnzYp9mE2YXYp9izfNi52KjYp9mK2Kl82K3ZgtmK2KjYqXzZhti42KfYsdipfNmF2YHYqtin2K182LPYrNin2K/YqXzZiNiz2KfYr9ipfNiz2KrYp9ix2Kl82YXYtdio2KfYrXzYt9in2YjZhNipfNij2LHZitmD2Kl82KjZiNin2KjYqXzZhtin2YHYsNipfNmF2YTYp9i52Kh82KjYt9mI2YTYqXzYrNin2KbYstipfNi12K/Yp9ix2Kl82LLZhdmE2KfYoXzYo9it2KjYp9iofNil2K7ZiNin2YZ82KPYrtmI2KfYqnzYo9io2YbYp9ihfNij2K3Zgdin2K982YjYp9mE2K/YqXzYo9i52YXYp9mFfNij2K7ZiNin2YR82KzZitix2KfZhnzYs9mF2KfYsdipfNmI2YbYp9iz2Kl82LbYrdmD2KfYqnzYqNiz2YXYp9iqfNix2YjYp9mK2Kl82K3Zg9in2YrYqXzYo9mF2KvYp9mEfNij2YTYutin2LJ82YHYstmI2LHYqXzYsNin2YPYsdipfNiz2KfYudin2Kp82LPZhtmI2KfYqnzYtdin2LHZiNiufNmF2YrZhtin2KF82KzYstmK2LHYqXzZg9ir2KjYp9mGfNij2LTYrNin2LF82KPYuti12KfZhnzYo9mI2LHYp9mCfNij2LLZh9in2LF82K3Zhdin2YXYqXzYqNmE2KfYqNmEfNmB2LHYp9i02Kl82LrYstmE2KfZhnzYo9ix2KfZhtiofNiv2YTZgdmK2YZ82K3Zitiq2KfZhnzZhdik2KrZhdixfNmF2LTYsdmI2Ll82KPZh9iv2KfZgXzYqtin2LHZitiufNit2LbYp9ix2Kl82KvZgtin2YHYqXzZhdi52LHZgdipfNmF2YfYp9ix2Kl82YLYr9ix2KfYqnzYpdix2KfYr9ipfNil2K7ZhNin2LV82KrZgtiv2YrYsXzYs9mD2YrZhtipfNi52KfZgdmK2Kl82KjYsdmD2KfYqnzYrtmK2LHYp9iqfNiq2YjZgdmK2YJ82KrZitiz2YrYsXzYsdi22YjYp9mGfNmB2LHYr9mI2LN82K/YudmI2KfYqnzYtdmE2YjYp9iqfNiq2LPYqNmK2K182KrZh9mE2YrZhHzYqtmD2KjZitixfNiq2LPYp9mF2K182KrYsNmD2LHYqXzZhdmG2KrYrNi5fNmF2LfYp9i52YV82YXZgtin2YfZinzZhdiu2KfYqNiyfNmB2LfZitix2Kl82KjYs9mD2YjYqnzZhNin2KrZitmHfNmF2LTYsdmI2Kh82LnYs9mK2LHZinzZhtis2LHYp9mGfNin2YTYudmE2Kd82K/Ysdi52YrYqXzZhdmI2KfYs9mFfNix2KjZiti52Yp82YbYs9mG2KfYs3zYrNmF2LHZitipfNmF2LbYutmI2Ld82YXYudi12YjYqHzYs9mF2KjZiNizfNmD2YbYp9mB2Kl82YfYsdmK2LPYqXzYrNix2YrYtNipfNmC2LHYtdin2YZ82YXYrdmB2YjZgXzZhdiz2KfZgdixfNi32LHZitmC2YN82YXZhtin2LjYsXzYo9mG2YfYp9ixfNiz2YjYp9it2YR82YXZiNin2YbYpnzZhdi52KfZhNmFfNmF2KrYp9it2YF82YXYs9in2KzYr3zZhdmG2KfYsdipfNmF2K3Ysdin2Kh82YXYptiw2YbYqXzYo9iw2YPYp9ixfNij2YjYsdin2K982YXZiNmH2KjYqXzZhNio2KfZgtipfNij2YbYp9mC2Kl82YHYrtin2YXYqXzYsdmK2KfYr9ipfNmC2YrYp9iv2Kl82KXYr9in2LHYqXzYqtmG2LjZitmFfNiq2LHYqtmK2Kh82KXYqtmC2KfZhnzYrdmF2KfZitipfNix2LnYp9mK2Kl82LnZhtin2YrYqXzYqtix2KfYqNi3fNiq2YTYp9it2YV82YHYp9im2K/YqXzZhdmG2YHYudipfNiq2KzYp9ix2Kl82LXZhtin2LnYqXzYstix2KfYudipfNiv2LHYp9iz2Kl82KzYp9mF2LnYqXzYtNmH2KfYr9ipfNiq2LHZgtmK2Kl82YjYuNmK2YHYqXzYr9mK2YjYp9mG';
  let decodedWordleBankCache = null;

  function decodeB64Utf8(b64) {
    try {
      const bin = atob(String(b64 || ''));
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder('utf-8').decode(bytes);
    } catch (e) {
      return '';
    }
  }

  function encodeB64Utf8(str) {
    try {
      const bytes = new TextEncoder().encode(String(str || ''));
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return btoa(bin);
    } catch (e) {
      return '';
    }
  }

  function getBuiltInWordleBank() {
    if (decodedWordleBankCache) return decodedWordleBankCache;
    const raw = decodeB64Utf8(WORDLE_BANK_B64);
    const list = raw ? raw.split('|').filter(w => w.length === 5) : ['عائلة', 'الدار', 'الخير', 'سعادة', 'مبروك'];
    decodedWordleBankCache = list;
    return list;
  }

  function getWordleConfig() {
    const def = { mode: 'per_member', salt: 'ds54', todayDate: '', todayWord: '', customWords: [], customOnly: false };
    try {
      const raw = DarState.getSetting('اعدادات_ووردل', '');
      if (!raw) return def;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return def;
      let customWords = [];
      if (parsed.cwB64) {
        customWords = decodeB64Utf8(parsed.cwB64).split('|').filter(w => /^[\u0621-\u064A]{5}$/.test(w));
      } else if (Array.isArray(parsed.customWords)) {
        customWords = parsed.customWords.filter(w => /^[\u0621-\u064A]{5}$/.test(w));
      }
      const todayWord = parsed.twB64 ? decodeB64Utf8(parsed.twB64).trim() : String(parsed.todayWord || '').trim();
      return {
        mode: parsed.mode === 'unified' ? 'unified' : 'per_member',
        salt: String(parsed.salt || 'ds54'),
        todayDate: String(parsed.todayDate || ''),
        todayWord: /^[\u0621-\u064A]{5}$/.test(todayWord) ? todayWord : '',
        customWords: Array.from(new Set(customWords)),
        customOnly: Boolean(parsed.customOnly)
      };
    } catch (e) {
      return def;
    }
  }

  function fnv1aHash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function getTodayKey() {
    if (window.DarAPI && DarAPI.getSaudiDateKey) return DarAPI.getSaudiDateKey(0);
    return new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);
  }

  function getWordlePool(cfg = getWordleConfig()) {
    const builtIn = getBuiltInWordleBank();
    if (cfg.customWords.length) {
      if (cfg.customOnly) return cfg.customWords;
      return Array.from(new Set(cfg.customWords.concat(builtIn)));
    }
    return builtIn;
  }

  function getWordlePlayDate() {
    if (window.DarDailyGames && DarDailyGames.getActivePlayDateKey) {
      return DarDailyGames.getActivePlayDateKey('wordle');
    }
    return getTodayKey();
  }

  function getTodayWord(memberOverride = '', dateKeyOverride = '') {
    const today = String(dateKeyOverride || '').trim() || getWordlePlayDate();
    const cfg = getWordleConfig();
    // 1) Admin explicit override word for today (takes priority for special days!)
    if (cfg.todayDate === today && cfg.todayWord && cfg.todayWord.length === 5) {
      return cfg.todayWord;
    }
    const pool = getWordlePool(cfg);
    const parts = today.split('-').map(Number);
    const dayNum = Math.floor(Date.UTC(parts[0], parts[1] - 1, parts[2]) / 86400000);

    // 2) Unified mode (if Admin explicitly switches everyone to same word)
    if (cfg.mode === 'unified') {
      const idx = fnv1aHash(`${dayNum}|${cfg.salt}|all`) % pool.length;
      return pool[idx];
    }

    // 3) Default Anti-Cheat Per-Member Mode: unique daily word per member with no consecutive repeats
    const member = String(memberOverride || (DarState.state.currentUser ? DarState.state.currentUser.name : 'guest')).trim();
    const base = fnv1aHash(`${member}|${cfg.salt}`);
    let step = 37;
    while (pool.length > 1 && (pool.length % step === 0)) step += 2;
    const idx = (base + Math.abs(dayNum) * step) % pool.length;
    return pool[idx];
  }

  function wordleStorageKey() {
    const u = DarState.state.currentUser ? DarState.state.currentUser.name : 'guest';
    const playDate = getWordlePlayDate();
    const wHash = (fnv1aHash(getTodayWord('', playDate)) % 9973).toString(36);
    return `darWordle_${u}_${playDate}_${wHash}`;
  }
  function wordleDailyFallbackKey() {
    const u = DarState.state.currentUser ? DarState.state.currentUser.name : 'guest';
    return `darWordle_day_${u}_${getWordlePlayDate()}`;
  }
  function loadWordleState() {
    const key = wordleStorageKey();
    try {
      const raw = localStorage.getItem(key) || localStorage.getItem(wordleDailyFallbackKey());
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.guesses)) return parsed;
      }
    } catch (e) {}
    return { guesses: [], current: '', status: 'playing' };
  }
  function saveWordleState(ws) {
    try {
      const data = JSON.stringify(ws);
      localStorage.setItem(wordleStorageKey(), data);
      localStorage.setItem(wordleDailyFallbackKey(), data);
    } catch (e) {}
  }
  function getTodayWordleCloudEntry() {
    const me = DarState.state.currentUser ? DarState.state.currentUser.name : '';
    if (!me) return null;
    const today = getTodayKey();
    const list = (DarState.state.data && DarState.state.data.gameScores) || [];
    const mine = list
      .filter(s => s && s.gameName === 'الكلمة اليومية' && s.memberName === me)
      .filter(s => {
        const meta = parseScoreMeta(s.details);
        if (meta && meta.dateKey) return meta.dateKey === today;
        const created = String(s.createdAt || '');
        if (!created) return false;
        try {
          return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date(created)) === today;
        } catch (e) {
          return created.slice(0, 10) === today;
        }
      })
      .sort((a, b) => Number(b.score || 0) - Number(a.score || 0));
    if (!mine.length) return null;
    const best = mine[0];
    const meta = parseScoreMeta(best.details);
    const score = DarState.num(best.score);
    const triesMatch = String((meta && meta.cleanDetail) || best.details || '').match(/(\d+)\s*\/\s*6/);
    const tries = triesMatch ? Number(triesMatch[1]) : (score > 0 ? Math.max(1, Math.min(6, 7 - Math.round(score / 100))) : 0);
    return { score, tries, triesLabel: tries ? `${tries}/6` : '', detail: (meta && meta.cleanDetail) || '' };
  }
  function normAr(ch) { return ch.replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي'); }
  function evalGuess(guess, target) {
    const res = ['absent', 'absent', 'absent', 'absent', 'absent'];
    const tChars = target.split('').map(normAr);
    const gChars = guess.split('').map(normAr);
    const used = [false, false, false, false, false];
    for (let i = 0; i < 5; i++) {
      if (gChars[i] === tChars[i]) { res[i] = 'correct'; used[i] = true; }
    }
    for (let i = 0; i < 5; i++) {
      if (res[i] === 'correct') continue;
      const j = tChars.findIndex((c, idx) => !used[idx] && c === gChars[i]);
      if (j > -1) { res[i] = 'present'; used[j] = true; }
    }
    return res;
  }

  function openWordleAdminSheet() {
    if (!DarState.isAdmin()) return;
    const cfg = getWordleConfig();
    const today = getTodayKey();
    const isTodayOverrideActive = cfg.todayDate === today && Boolean(cfg.todayWord);
    const pool = getWordlePool(cfg);
    DarUI.openSheet({
      title: '⚙️ إدارة كلمات «تحدي الكلمة اليومي»',
      subtitle: 'تحكّم بمنع الغش + بنك كلماتك الخاص (5 حروف)',
      html: `
        <div class="stack-md">
          <div class="card card-compact stack-sm" style="background:#EFF6FF;border-color:#BFDBFE;">
            <div class="text-xs font-extrabold" style="color:var(--se-navy-900);">🔒 وضع توزيع الكلمات اليومي</div>
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:13px;font-weight:700;">
              <input type="radio" name="wMode" value="per_member" ${cfg.mode === 'per_member' ? 'checked' : ''} />
              <span>🔒 كلمة مختلفة لكل عضو يومياً (مانع للغش — موصى به)</span>
            </label>
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:13px;font-weight:700;">
              <input type="radio" name="wMode" value="unified" ${cfg.mode === 'unified' ? 'checked' : ''} />
              <span>🎯 كلمة موحّدة لجميع العائلة يومياً</span>
            </label>
          </div>

          <div class="field">
            <label class="field-label">🎯 تحديد كلمة خاصة لليوم فقط (${today}) — اختياري</label>
            <div style="display:flex;gap:6px;">
              <input id="wTodayOverride" class="input" maxlength="5" placeholder="مثال: سعادة (5 حروف)" value="${isTodayOverrideActive ? DarState.esc(cfg.todayWord) : ''}" style="flex:1;" />
              ${isTodayOverrideActive ? `<button type="button" class="btn btn-soft btn-sm" onclick="document.getElementById('wTodayOverride').value=''">مسح</button>` : ''}
            </div>
            <div class="text-xs text-muted" style="margin-top:3px;">إذا كتبت كلمة هنا بتصير هي كلمة اليوم للجميع (مناسبة للمناسبات الخاصة)، وإذا تركتها فاضية يمشي التوزيع التلقائي.</div>
          </div>

          <div class="field">
            <label class="field-label">📝 بنك كلمات بسام الخاص (كلمات من 5 حروف — افصلها بمسافة أو سطر)</label>
            <textarea id="wCustomWords" class="textarea" rows="4" placeholder="مثال: سعادة، مبروك، ضيافة، كليجا، حنيني...">${DarState.esc(cfg.customWords.join('، '))}</textarea>
            <label style="display:flex;align-items:center;gap:7px;margin-top:6px;cursor:pointer;font-size:12.5px;font-weight:700;color:var(--se-navy-900);">
              <input type="checkbox" id="wCustomOnly" ${cfg.customOnly ? 'checked' : ''} />
              <span>السحب من كلماتي الخاصة فقط (بدل دمجها مع البنك الأساسي ${getBuiltInWordleBank().length} كلمة)</span>
            </label>
            <div class="text-xs text-muted" style="margin-top:4px;">حجم البنك النشط حالياً: <strong>${pool.length} كلمة</strong> • كلماتك المضافة: <strong>${cfg.customWords.length}</strong></div>
          </div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary" style="flex:1;" onclick="DarViews.Games.saveWordleAdminConfig(false)">💾 حفظ الإعدادات</button>
            <button type="button" class="btn btn-soft btn-sm" onclick="DarViews.Games.saveWordleAdminConfig(true)" title="تغيير مفتاح التوزيع لتبديل الكلمات فوراً">🔀 خلط التوزيع</button>
          </div>
        </div>
      `
    });
  }

  async function saveWordleAdminConfig(reshuffle = false) {
    if (!DarState.isAdmin()) return;
    const prev = getWordleConfig();
    const modeEl = document.querySelector('input[name="wMode"]:checked');
    const mode = modeEl ? modeEl.value : prev.mode;
    const todayRaw = String((document.getElementById('wTodayOverride') || {}).value || '').trim().replace(/[\u064B-\u065F\u0670\s]/g, '');
    if (todayRaw && !/^[\u0621-\u064A]{5}$/.test(todayRaw)) {
      DarUI.toast('كلمة اليوم الخاصة يجب أن تتكون من 5 حروف عربية بالضبط');
      return;
    }
    const customText = String((document.getElementById('wCustomWords') || {}).value || '');
    const tokens = customText
      .split(/[\s،,;|\/\n\r]+/)
      .map(w => w.trim().replace(/[\u064B-\u065F\u0670]/g, ''))
      .filter(Boolean);
    const validCustom = Array.from(new Set(tokens.filter(w => /^[\u0621-\u064A]{5}$/.test(w))));
    const skipped = tokens.filter(w => !/^[\u0621-\u064A]{5}$/.test(w));
    const customOnly = Boolean((document.getElementById('wCustomOnly') || {}).checked);
    if (customOnly && !validCustom.length) {
      DarUI.toast('أضف كلمة واحدة من 5 حروف على الأقل لتفعيل «كلماتي الخاصة فقط»');
      return;
    }

    const nextPayload = {
      mode,
      salt: reshuffle ? ('ds' + Date.now().toString(36).slice(-4)) : prev.salt,
      todayDate: todayRaw ? getTodayKey() : '',
      twB64: todayRaw ? encodeB64Utf8(todayRaw) : '',
      cwB64: validCustom.length ? encodeB64Utf8(validCustom.join('|')) : '',
      customOnly
    };
    try {
      await DarAPI.saveSettings({ 'اعدادات_ووردل': JSON.stringify(nextPayload) });
      DarUI.closeSheet();
      DarUI.playSound('correct');
      DarUI.toast(skipped.length
        ? `✓ تم الحفظ (${validCustom.length} كلمة مخصصة — تم تجاهل ${skipped.length} ليست من 5 حروف)`
        : (reshuffle ? '🔀 تم خلط توزيع الكلمات وحفظ الإعدادات ✓' : '✓ تم حفظ إعدادات تحدي الكلمة اليومي'));
      render();
    } catch (e) {
      DarUI.toast(e.message || 'تعذر حفظ إعدادات الكلمات');
    }
  }

  function renderWordle() {
    const cfg = getWordleConfig();
    const target = getTodayWord();
    const ws = loadWordleState();
    const isAdmin = DarState.isAdmin();
    const isPerMember = cfg.mode === 'per_member' && !(cfg.todayDate === getTodayKey() && cfg.todayWord);
    const keyStatus = {};
    ws.guesses.forEach(g => {
      const ev = evalGuess(g, target);
      g.split('').forEach((ch, idx) => {
        const cur = keyStatus[ch];
        if (ev[idx] === 'correct' || (ev[idx] === 'present' && cur !== 'correct') || (!cur && ev[idx] === 'absent')) {
          keyStatus[ch] = ev[idx];
        }
      });
    });

    let rowsHtml = '';
    for (let r = 0; r < 6; r++) {
      const word = ws.guesses[r] || (r === ws.guesses.length ? ws.current : '');
      const isSubmitted = r < ws.guesses.length;
      const ev = isSubmitted ? evalGuess(word, target) : [];
      rowsHtml += '<div class="wordle-row">';
      for (let c = 0; c < 5; c++) {
        const ch = word[c] || '';
        const cls = isSubmitted ? ev[c] : (ch ? 'filled' : '');
        rowsHtml += `<div class="wordle-cell ${cls}">${DarState.esc(ch)}</div>`;
      }
      rowsHtml += '</div>';
    }

    const kbRows = [
      ['ض', 'ص', 'ث', 'ق', 'ف', 'غ', 'ع', 'ه', 'خ', 'ح', 'ج'],
      ['ش', 'س', 'ي', 'ب', 'ل', 'ا', 'ت', 'ن', 'م', 'ك', 'ة'],
      ['ئ', 'ء', 'ؤ', 'ر', 'ى', 'ز', 'و', 'د', 'ط', 'ظ', 'ذ']
    ];

    const playDate = getWordlePlayDate();
    const isCatchupWordle = Boolean(window.DarDailyGames && DarDailyGames.isCatchupActive && DarDailyGames.isCatchupActive('wordle'));
    const cloudDoneWordle = !isAdmin && !isCatchupWordle && ws.status === 'playing' && window.DarAPI && DarAPI.hasCompletedDailyInCloud && DarAPI.hasCompletedDailyInCloud('wordle');
    const cloudEntry = cloudDoneWordle ? getTodayWordleCloudEntry() : null;
    const catchupBannerHtml = (window.DarDailyGames && DarDailyGames.renderCatchupBannerHtml) ? DarDailyGames.renderCatchupBannerHtml('wordle') : '';
    const revealedWordTiles = `
      <div class="wordle-board" style="margin:4px auto;">
        <div class="wordle-row">
          ${target.split('').map(ch => `<div class="wordle-cell correct">${DarState.esc(ch)}</div>`).join('')}
        </div>
      </div>
    `;

    return `
      ${catchupBannerHtml}
      <div class="card stack-md">
        <div class="row-between" style="flex-wrap:wrap;gap:6px;">
          <div>
            <h3 style="margin:0;font-size:17px;font-weight:800;">تحدي الكلمة اليومي</h3>
            <p class="text-xs text-muted" style="margin:2px 0 0;">
              ${isPerMember ? '🔒 كلمتك اليوم خاصة بك (تختلف عن باقي الأعضاء منعاً للغش!)' : 'خمن كلمة اليوم من 5 حروف في 6 محاولات'}
            </p>
          </div>
          <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
            ${isAdmin ? `<button type="button" class="btn btn-soft btn-xs" onclick="DarViews.Games.openWordleAdminSheet()">⚙️ إدارة الكلمات</button>` : ''}
            <span class="badge ${isCatchupWordle ? 'badge-warning' : 'badge-gold'}">${isCatchupWordle ? `⏳ أمس ${playDate}` : playDate}</span>
          </div>
        </div>

        ${cloudDoneWordle ? `
          <div class="stack-sm" style="text-align:center;">
            <div class="text-xs text-muted font-bold">كلمتك اليوم كانت:</div>
            ${revealedWordTiles}
            ${cloudEntry && cloudEntry.score > 0 ? `
              <div style="display:flex;justify-content:center;gap:6px;flex-wrap:wrap;">
                <span class="badge badge-gold">🏆 ${cloudEntry.score} نقطة</span>
                ${cloudEntry.triesLabel ? `<span class="badge badge-navy">المحاولات: ${cloudEntry.triesLabel}</span>` : ''}
              </div>
            ` : ''}
            <div class="card card-compact stack-sm" style="text-align:center;background:var(--success-100);border-color:#A7F3D0;">
              <p class="font-bold text-sm" style="margin:0;color:var(--success-700);">
                ✅ أتممت «تحدي الكلمة اليومي» اليوم بالفعل وسُجّلت نقاطك — نراك غداً الساعة 12:00 ص! 🔥
              </p>
              <button type="button" class="btn btn-whatsapp btn-sm btn-block" onclick="DarViews.Games.shareWordleWhatsapp()">
                ${DarIcons.get('whatsapp', 15)} شارك نتيجتك في قروب العائلة (بدون حرق!)
              </button>
            </div>
          </div>
        ` : `
          <div class="wordle-board">${rowsHtml}</div>

          ${ws.status !== 'playing' ? `
            <div class="card card-compact stack-sm" style="text-align:center;background:${ws.status === 'won' ? 'var(--success-100)' : 'var(--warning-100)'};border-color:${ws.status === 'won' ? '#A7F3D0' : '#FCD34D'};">
              <p class="font-extrabold text-sm" style="margin:0;color:${ws.status === 'won' ? 'var(--success-700)' : '#92400E'};">
                ${ws.status === 'won'
                  ? `✅ كفو! كشفت كلمتك اليوم «${DarState.esc(target)}» في ${ws.guesses.length}/6 محاولات وسُجّلت نقاطك — نراك غداً الساعة 12:00 ص! 🔥`
                  : `حظ أوفر غداً! كلمتك اليوم كانت: «${DarState.esc(target)}» — نراك غداً الساعة 12:00 ص!`}
              </p>
              <button type="button" class="btn btn-whatsapp btn-sm btn-block" onclick="DarViews.Games.shareWordleWhatsapp()">
                ${DarIcons.get('whatsapp', 15)} شارك نتيجتك في قروب العائلة (بدون حرق!)
              </button>
            </div>
          ` : `
            <div class="ar-kb">
              ${kbRows.map(row => `
                <div class="ar-kb-row">
                  ${row.filter(k => k !== 'لا').map(k => `<button class="ar-key ${keyStatus[k] || ''}" onclick="DarViews.Games.wordleKey('${k}')">${k}</button>`).join('')}
                </div>
              `).join('')}
              <div class="ar-kb-actions">
                <button class="ar-key action-submit" onclick="DarViews.Games.wordleKey('إدخال')">✓ إدخال الكلمة</button>
                <button class="ar-key action-del" onclick="DarViews.Games.wordleKey('حذف')">⌫ حذف</button>
              </div>
            </div>
          `}
        `}
      </div>
      <div class="card card-compact">${renderGamePodium('الكلمة اليومية', `صدارة الكلمة اليومية (اليوم • ${getTodayDateLabel()})`, 'activeGamePodiumSlot', 'today')}</div>
    `;
  }

  async function wordleKey(k) {
    const ws = loadWordleState();
    if (ws.status !== 'playing') return;
    const playDate = getWordlePlayDate();
    const isCatchup = Boolean(window.DarDailyGames && DarDailyGames.isCatchupActive && DarDailyGames.isCatchupActive('wordle'));
    const target = getTodayWord('', playDate);

    if (k === 'حذف') {
      ws.current = ws.current.slice(0, -1);
    } else if (k === 'إدخال') {
      if (ws.current.length < 5) { DarUI.toast('أكمل 5 حروف أولاً'); return; }
      ws.guesses.push(ws.current);
      const ev = evalGuess(ws.current, target);
      ws.current = '';
      if (ev.every(x => x === 'correct')) {
        ws.status = 'won';
        const score = (7 - ws.guesses.length) * 100;
        saveWordleState(ws);
        if (window.DarDailyGames && DarDailyGames.markDailyDone) DarDailyGames.markDailyDone('wordle', { isCatchup });
        DarUI.celebrate();
        await DarAPI.saveGameScore('الكلمة اليومية', score, `${ws.guesses.length}/6`, isCatchup ? { dateOverride: playDate } : {});
        DarApp.refreshData(false);
        render();
        return;
      } else if (ws.guesses.length >= 6) {
        ws.status = 'lost';
        saveWordleState(ws);
        if (window.DarDailyGames && DarDailyGames.markDailyDone) DarDailyGames.markDailyDone('wordle', { isCatchup });
        DarUI.playSound('wrong');
        render();
        return;
      } else {
        DarUI.playSound('point');
      }
    } else if (ws.current.length < 5) {
      ws.current += k;
    }
    saveWordleState(ws);
    render();
  }

  function shareWordleWhatsapp() {
    const target = getTodayWord();
    const ws = loadWordleState();
    if (ws.guesses && ws.guesses.length > 0 && ws.status !== 'playing') {
      const grid = ws.guesses.map(g =>
        evalGuess(g, target).map(x => x === 'correct' ? '🟩' : x === 'present' ? '🟨' : '⬜').join('')
      ).join('\n');
      const score = ws.status === 'won' ? (7 - ws.guesses.length) * 100 : 0;
      const ptsLine = score > 0 ? ` • ${score} نقطة 🏆` : '';
      const msg = `تحدي الكلمة اليومي — دار سَرَّة 🌿\nالنتيجة: ${ws.status === 'won' ? ws.guesses.length : 'X'}/6${ptsLine}\n${grid}\nجرّب تتفوق عليّ (لكل عضو كلمته الخاصة!):\n${window.DAR_CONFIG.APP_URL}`;
      DarUI.openWhatsappShare(msg);
      return;
    }
    const cloudEntry = getTodayWordleCloudEntry();
    const resLine = cloudEntry && cloudEntry.triesLabel
      ? `النتيجة: ${cloudEntry.triesLabel}${cloudEntry.score ? ` • ${cloudEntry.score} نقطة 🏆` : ''}`
      : (cloudEntry && cloudEntry.score ? `النتيجة: ${cloudEntry.score} نقطة 🏆` : 'أتممت تحدي اليوم بنجاح ✅');
    const msg = `تحدي الكلمة اليومي — دار سَرَّة 🌿\n${resLine}\n🟩🟩🟩🟩🟩\nجرّب تتفوق عليّ (لكل عضو كلمته الخاصة!):\n${window.DAR_CONFIG.APP_URL}`;
    DarUI.openWhatsappShare(msg);
  }

  // =========================================================================
  // 5) لعبة 2048 المطورة (Full Touch Swipe + Auto-Save)
  // =========================================================================
  const KEY_2048 = 'darSarrah2048Save_v3';
  let b2048 = [];
  let s2048 = 0;

  function load2048() {
    try {
      const raw = localStorage.getItem(KEY_2048);
      if (raw) {
        const p = JSON.parse(raw);
        if (Array.isArray(p.board) && p.board.length === 4) { b2048 = p.board; s2048 = Number(p.score || 0); return; }
      }
    } catch (e) {}
    reset2048(false);
  }

  function reset2048(rerender = true) {
    b2048 = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
    s2048 = 0;
    addTile2048(); addTile2048();
    localStorage.setItem(KEY_2048, JSON.stringify({ board: b2048, score: s2048 }));
    if (rerender) render();
  }

  function addTile2048() {
    const empty = [];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) if (b2048[r][c] === 0) empty.push([r, c]);
    if (!empty.length) return;
    const [r, c] = empty[Math.floor(Math.random() * empty.length)];
    b2048[r][c] = Math.random() < 0.85 ? 2 : 4;
  }

  function tileColors(v) {
    const map = {
      0: 'background:rgba(255,255,255,0.08);color:transparent;',
      2: 'background:#F6F5F1;color:#0E223A;',
      4: 'background:#F3E7CC;color:#0E223A;',
      8: 'background:#DCB96B;color:#0E223A;',
      16: 'background:#C69B46;color:#FFFFFF;',
      32: 'background:#9A7225;color:#FFFFFF;',
      64: 'background:#1F456E;color:#FFFFFF;',
      128: 'background:#15804D;color:#FFFFFF;',
      256: 'background:#116A40;color:#FFFFFF;'
    };
    return map[v] || 'background:#B4233B;color:#FFFFFF;';
  }

  function render2048() {
    if (!b2048.length) load2048();
    const top = topOf('لعبة 2048');
    return `
      <div id="swipeBoard2048Zone" class="game-fs-stage">
        <div class="game-fs-hud">
          <div style="min-width:0;">
            <h3 style="margin:0;font-size:17px;font-weight:800;color:var(--se-navy-900);">🔢 تحدي 2048</h3>
            <p class="text-xs text-muted" style="margin:2px 0 0;">اسحب في أي مكان على الشاشة</p>
          </div>
          <div class="game-fs-score-group">
            <div class="game-fs-score-pill">
              <small>السكور</small>
              <strong id="score2048Val">${s2048}</strong>
            </div>
            <button type="button" class="game-fs-score-pill gold" onclick="DarViews.Games.openActiveGamePodiumSheet()" title="عرض المتصدرين">
              <small>🏆 الأعلى</small>
              <strong id="top2048Val">${top ? DarState.num(top.score) : '—'}</strong>
            </button>
          </div>
        </div>

        <div class="game-fs-board-area">
          <div id="swipeBoard2048" class="board-2048">
            ${b2048.flat().map(v => `<div class="tile-2048" style="${tileColors(v)}">${v || ''}</div>`).join('')}
          </div>
        </div>

        <div class="game-fs-footer">
          <div class="grid-2">
            <button type="button" class="btn btn-soft btn-sm" onclick="DarViews.Games.reset2048(true)">↺ بداية جديدة</button>
            <button type="button" class="btn btn-success btn-sm" onclick="DarViews.Games.save2048Score()">🏆 حفظ في الصدارة</button>
          </div>
        </div>
      </div>
    `;
  }

  function slide2048(row) {
    const f = row.filter(v => v !== 0);
    let merged = false;
    for (let i = 0; i < f.length - 1; i++) {
      if (f[i] === f[i + 1]) { f[i] *= 2; s2048 += f[i]; f[i + 1] = 0; merged = true; }
    }
    if (merged) DarUI.playSound('point');
    const out = f.filter(v => v !== 0);
    while (out.length < 4) out.push(0);
    return out;
  }

  function paint2048InPlace() {
    const boardEl = document.getElementById('swipeBoard2048');
    const scoreEl = document.getElementById('score2048Val');
    if (boardEl) {
      boardEl.innerHTML = b2048.flat().map(v => `<div class="tile-2048" style="${tileColors(v)}">${v || ''}</div>`).join('');
    }
    if (scoreEl) scoreEl.textContent = String(s2048);
  }

  function move2048(dir) {
    const before = JSON.stringify(b2048);
    if (dir === 'left') for (let r = 0; r < 4; r++) b2048[r] = slide2048(b2048[r]);
    else if (dir === 'right') for (let r = 0; r < 4; r++) b2048[r] = slide2048(b2048[r].slice().reverse()).reverse();
    else if (dir === 'up') {
      for (let c = 0; c < 4; c++) {
        const next = slide2048([b2048[0][c], b2048[1][c], b2048[2][c], b2048[3][c]]);
        for (let r = 0; r < 4; r++) b2048[r][c] = next[r];
      }
    } else if (dir === 'down') {
      for (let c = 0; c < 4; c++) {
        const next = slide2048([b2048[3][c], b2048[2][c], b2048[1][c], b2048[0][c]]);
        for (let r = 0; r < 4; r++) b2048[3 - r][c] = next[r];
      }
    }
    if (JSON.stringify(b2048) !== before) {
      addTile2048();
      localStorage.setItem(KEY_2048, JSON.stringify({ board: b2048, score: s2048 }));
      paint2048InPlace();
    }
  }

  function bind2048Swipe() {
    const el = document.getElementById('swipeBoard2048Zone') || document.getElementById('swipeBoard2048');
    if (!el) return;
    let sx = 0, sy = 0, active = false, consumed = false;
    el.addEventListener('touchstart', e => {
      if (e.target.closest('button') || !e.touches || !e.touches[0]) return;
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
      active = true;
      consumed = false;
    }, { passive: true });
    el.addEventListener('touchmove', e => {
      if (!active || !e.touches || !e.touches[0]) return;
      e.preventDefault(); // Block page scroll & pull-to-refresh completely!
      if (consumed) return;
      const dx = e.touches[0].clientX - sx;
      const dy = e.touches[0].clientY - sy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      consumed = true;
      if (Math.abs(dx) > Math.abs(dy)) move2048(dx > 0 ? 'right' : 'left');
      else move2048(dy > 0 ? 'down' : 'up');
    }, { passive: false });
    el.addEventListener('touchend', e => {
      if (active && !consumed && e.changedTouches && e.changedTouches[0]) {
        const dx = e.changedTouches[0].clientX - sx;
        const dy = e.changedTouches[0].clientY - sy;
        if (Math.max(Math.abs(dx), Math.abs(dy)) >= 20) {
          if (Math.abs(dx) > Math.abs(dy)) move2048(dx > 0 ? 'right' : 'left');
          else move2048(dy > 0 ? 'down' : 'up');
        }
      }
      active = false;
      consumed = false;
    }, { passive: true });
  }

  async function save2048Score() {
    if (s2048 <= 0) { DarUI.toast('العب أولاً لتسجيل سكور'); return; }
    await DarAPI.saveGameScore('لعبة 2048', s2048, 'حفظ نتيجة');
    DarUI.playSound('correct');
    DarUI.toast(`تم حفظ سكورك (${s2048}) في لوحة الصدارة ✓`);
    await DarApp.refreshData(false);
    render();
  }

  // =========================================================================
  // 6) Unified Family Leaderboard (Weekly Friday Season + All-Time + Scoring Guide)
  // =========================================================================
  let leaderboardScope = 'weekly'; // 'weekly' | 'all'

  function setLeaderboardScope(scope) {
    leaderboardScope = scope === 'all' ? 'all' : 'weekly';
    render();
  }

  function openScoringGuideSheet() {
    DarUI.openSheet({
      title: 'ℹ️ كيف تُحسب النقاط والصدارة؟',
      subtitle: 'نظام عادل يجمع بين حماس المنافسة الأسبوعية وتاريخ الدار',
      html: `
        <div class="stack-md">
          <div class="card card-compact stack-sm" style="background:#FFFDF5;border:1.5px solid #F59E0B;font-size:13px;line-height:1.7;">
            <strong style="color:#92400E;">🗓️ تتويج بطل الأسبوع (كل جمعة) vs الترتيب العام:</strong>
            <div>• <strong>👑 بطل الأسبوع (بوستر التتويج):</strong> يُحسب من مجموع <strong>التحديات اليومية الخمس فقط</strong> (من الجمعة إلى الخميس) لضمان العدالة التامة للجميع، ويتجدد كل جمعة الساعة 12:00 ص بتوقيت السعودية!</div>
            <div>• <strong>🎮 ملوك الأرقام القياسية (الفردية):</strong> يُكرَّم أصحاب أعلى رقم قياسي في الثعبان و2048 داخل بوستر التتويج الأسبوعي!</div>
            <div>• <strong>📊 الترتيب العام:</strong> يحفظ مجموع نقاطك التراكمي طوال السنة بدون ما يضيع جهدك.</div>
          </div>

          <div class="card card-compact stack-sm" style="background:var(--bg-subtle);font-size:12.5px;line-height:1.75;">
            <strong style="color:var(--se-navy-900);font-size:13.5px;">🔥 التحديات اليومية (نقاط تراكمية + ستريك مستقل لكل لعبة):</strong>
            <div>🔤 <strong>الكلمة اليومية:</strong> المحاولة 1 = <strong>600</strong> • 2 = <strong>500</strong> • 3 = <strong>400</strong> • 4 = <strong>300</strong> • 5 = <strong>200</strong> • 6 = <strong>100</strong> نقطة.</div>
            <div>🧩 <strong>بازل اليوم:</strong> تبدأ من <strong>1000</strong> وتنقص 18 لكل حركة و3 لكل ثانية (أدنى حد 150).</div>
            <div>🔗 <strong>روابط الدار:</strong> <strong>1000</strong> بدون أخطاء، وتنقص 150 لكل خطأ (أدنى حد 200).</div>
            <div>⚡ <strong>تحدي 60 ثانية:</strong> <strong>150</strong> لكل سؤال صح (5 أسئلة) + <strong>5</strong> نقاط لكل ثانية متبقية.</div>
            <div>🃏 <strong>ذاكرة اليوم:</strong> تبدأ من <strong>1000</strong> وتنقص 28 لكل قلبة و4 لكل ثانية (أدنى حد 150).</div>
          </div>

          <div class="card card-compact stack-sm" style="background:var(--bg-subtle);font-size:12.5px;line-height:1.75;">
            <strong style="color:var(--se-navy-900);font-size:13.5px;">👥 الألعاب الجماعية & 🎯 الفردية:</strong>
            <div>🏆 <strong>تحدي الدار:</strong> <strong>100</strong> نقطة للإجابة الصحيحة + حتى <strong>50</strong> نقطة بونص سرعة (تراكمي).</div>
            <div>✍️ <strong>إنسان حيوان نبات:</strong> <strong>10</strong> للكلمة الفريدة، <strong>5</strong> للمكررة، و<strong>+10</strong> بونص لأسرع لاعب يخلّص (تراكمي).</div>
            <div>🐍 <strong>الثعبان & 🔢 2048:</strong> يُحفظ <strong>أعلى رقم قياسي</strong> تحققه.</div>
          </div>

          <button class="btn btn-primary btn-block" onclick="DarUI.closeSheet()">واضح، يلا نتنافس! 🏆</button>
        </div>
      `
    });
  }

  function renderLeaderboard() {
    const games = DarState.state.data.games || [];
    const wk = (window.DarAPI && DarAPI.getSaudiFridayWeekKey)
      ? DarAPI.getSaudiFridayWeekKey()
      : { weekKey: 'w_current', startDate: '', daysLeft: 7 };
    const isWeekly = leaderboardScope === 'weekly';

    const defs = [
      { key: 'الكلمة اليومية', mode: 'تراكمي 🔥', cum: true },
      { key: 'بازل اليوم', mode: 'تراكمي 🔥', cum: true },
      { key: 'روابط الدار', mode: 'تراكمي 🔥', cum: true },
      { key: 'تحدي 60 ثانية', mode: 'تراكمي 🔥', cum: true },
      { key: 'ذاكرة اليوم', mode: 'تراكمي 🔥', cum: true },
      { key: 'تحدي الدار', mode: 'تراكمي 🔥', cum: true },
      { key: 'إنسان حيوان نبات', mode: 'تراكمي 🔥', cum: true },
      ...(canAccessBabyRunner() && window.DarBabyRunner ? [{ key: DarBabyRunner.GAME_KEY, mode: 'أعلى رقم', cum: false }] : []),
      { key: 'الثعبان', mode: 'أعلى رقم', cum: false },
      { key: 'لعبة 2048', mode: 'أعلى رقم', cum: false }
    ];
    const medals = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣'];

    // Overall champion across the 5 Daily Challenges (Weekly: this week only | All-Time: cumulative history)
    const DAILY_FIVE_KEYS = ['الكلمة اليومية', 'بازل اليوم', 'روابط الدار', 'تحدي 60 ثانية', 'ذاكرة اليوم'];
    let overallChampionHtml = '';
    {
      const totals = {};
      const totalPlaysMap = {};
      DAILY_FIVE_KEYS.forEach(key => {
        const dbKey = isWeekly ? `${wk.weekKey}::${key}` : key;
        games.filter(g => g.game === dbKey && DarState.num(g.score) > 0).forEach(g => {
          totals[g.memberName] = (totals[g.memberName] || 0) + DarState.num(g.score);
          const playsForGame = isWeekly
            ? ((window.DarAPI && DarAPI.getMemberWeeklyGamePlays)
                ? DarAPI.getMemberWeeklyGamePlays(g.memberName, key, 0)
                : (parseScoreMeta(g.details).playsCount || 1))
            : (parseScoreMeta(g.details).playsCount > 0 ? parseScoreMeta(g.details).playsCount : 1);
          totalPlaysMap[g.memberName] = (totalPlaysMap[g.memberName] || 0) + Math.max(1, playsForGame);
        });
      });
      const rankedOverall = Object.entries(totals).sort((a, b) => b[1] - a[1]);
      if (rankedOverall.length) {
        const ovSecId = isWeekly ? 'board_weekly_overall' : 'board_all_overall';
        const ovExpanded = Boolean(expandedBoardSections[ovSecId]);
        const ovVisible = ovExpanded ? rankedOverall : rankedOverall.slice(0, 5);
        const ovRem = rankedOverall.length - ovVisible.length;
        const me = DarState.state.currentUser ? DarState.state.currentUser.name : '';
        const myOvIdx = rankedOverall.findIndex(([name]) => name === me);
        const showPinnedOvMe = !ovExpanded && myOvIdx >= 5;

        const renderOvRow = ([name, pts], i) => {
          const pCount = totalPlaysMap[name] || 0;
          const pLabel = (window.DarAPI && DarAPI.formatPlaysAr) ? DarAPI.formatPlaysAr(pCount, false) : '';
          const isMe = name === me;
          const hasCrown = window.DarWeeklyCrown && DarWeeklyCrown.isCurrentWeeklyChampion(name);
          return `
            <div class="row-between" style="background:${isMe ? 'rgba(252,211,77,0.22)' : 'rgba(255,255,255,0.12)'};padding:7px 11px;border-radius:11px;gap:6px;${isMe ? 'border:1px solid rgba(252,211,77,0.55);' : ''}">
              <strong style="font-size:13.5px;display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                <span>${medals[i] || `<span class="rank-num-chip-light">${i + 1}</span>`}</span>
                <span>${DarState.esc(DarState.displayName(name))}</span>
                ${hasCrown ? '<span class="weekly-crown-chip">👑 حامل اللقب</span>' : ''}
                ${isMe ? '<span style="font-size:10px;background:rgba(255,255,255,0.22);padding:1px 6px;border-radius:99px;">أنت</span>' : ''}
              </strong>
              <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;flex-wrap:wrap;justify-content:flex-end;">
                <span style="font-weight:800;color:#00FF86;font-size:13px;">${DarState.formatMoney(pts)} نقطة</span>
                ${pLabel ? `<span class="score-plays-pill-light">${DarState.esc(pLabel)}</span>` : ''}
              </div>
            </div>
          `;
        };

        const daysElapsed = Number(wk.daysElapsed || 1);
        overallChampionHtml = `
          <div class="card card-compact stack-sm" style="background:linear-gradient(135deg,#001F5E 0%,#0052B4 100%);color:#FFFFFF;border:1.5px solid #FCD34D;">
            <div class="row-between" style="flex-wrap:wrap;gap:6px;">
              <span class="badge" style="background:rgba(252,211,77,0.22);color:#FDE68A;">
                ${isWeekly
                  ? `👑 نجوم الأسبوع (التحديات اليومية الـ 5 • ${rankedOverall.length})`
                  : `🏆 نجوم الترتيب العام (التحديات اليومية الـ 5 • ${rankedOverall.length})`}
              </span>
              <span class="text-xs" style="color:rgba(255,255,255,0.85);">
                ${isWeekly
                  ? `اليوم ${daysElapsed}/7 • باقي ${wk.daysLeft} ${wk.daysLeft === 1 ? 'يوم' : 'أيام'}`
                  : 'السجل التاريخي الكامل'}
              </span>
            </div>
            <div class="stack-sm">
              ${ovVisible.map((row, i) => renderOvRow(row, i)).join('')}
              ${showPinnedOvMe ? `
                <div class="podium-me-divider-light">ترتيبك الحالي</div>
                ${renderOvRow(rankedOverall[myOvIdx], myOvIdx)}
              ` : ''}
            </div>
            ${rankedOverall.length > 5 ? `
              <button type="button" class="board-expand-btn-light" onclick="DarViews.Games.toggleBoardSection('${ovSecId}')">
                <span>${ovExpanded ? 'إخفاء القائمة ▴' : `عرض باقي الترتيب (+${ovRem}) ▾`}</span>
              </button>
            ` : ''}
            ${isWeekly && DarState.isAdmin() && window.DarWeeklyCrown ? `
              <button type="button" class="btn btn-gold btn-sm btn-block" onclick="DarWeeklyCrown.openAdminStudioSheet(0)">
                🏆 معاينة ونشر بوستر أبطال الأسبوع
              </button>
            ` : ''}
          </div>
        `;
      }
    }

    const meName = DarState.state.currentUser ? DarState.state.currentUser.name : '';
    const sections = defs.map(({ key: gk, mode }) => {
      const dbKey = isWeekly ? `${wk.weekKey}::${gk}` : gk;
      const entries = games.filter(g => g.game === dbKey && DarState.num(g.score) > 0).sort((a, b) => DarState.num(b.score) - DarState.num(a.score));
      if (!entries.length) return '';
      const secId = `board_${isWeekly ? 'w' : 'a'}_${gk}`;
      const isExpanded = Boolean(expandedBoardSections[secId]);
      const visible = isExpanded ? entries : entries.slice(0, 3);
      const remaining = entries.length - visible.length;
      const myIdx = entries.findIndex(e => e.memberName === meName);
      const showPinnedMe = !isExpanded && myIdx >= 3;

      const renderEntryRow = (e, i) => {
        const meta = getScopedPlaysMeta(gk, e, isWeekly ? 'weekly' : 'all');
        const isMe = e.memberName === meName;
        return `
          <div class="game-podium-row ${i === 0 ? 'rank-1' : ''} ${isMe ? 'is-me-row' : ''}">
            <div style="min-width:0;">
              <div style="font-weight:700;color:var(--se-navy-900);display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                <span>${medals[i] || `<span class="rank-num-chip">${i + 1}</span>`}</span>
                <span>${DarState.esc(DarState.displayName(e.memberName))}</span>
                ${isMe ? '<span class="badge badge-info" style="font-size:9.5px;padding:1px 6px;">أنت</span>' : ''}
              </div>
              ${meta.cleanDetail ? `<div class="text-xs text-muted" style="font-size:10.5px;margin-top:1px;">آخر جولة: ${DarState.esc(meta.cleanDetail)}</div>` : ''}
            </div>
            <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;flex-wrap:wrap;justify-content:flex-end;">
              <span class="badge ${i === 0 ? 'badge-royal' : 'badge-navy'}">${DarState.num(e.score)} نقطة</span>
              ${meta.playsLabel ? `<span class="score-plays-pill">${DarState.esc(meta.playsLabel)}</span>` : ''}
            </div>
          </div>
        `;
      };

      return `
        <div class="card card-compact stack-sm">
          <div class="row-between">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <h4 style="margin:0;font-size:15px;font-weight:700;color:var(--se-navy-900);">${DarState.esc(gk)}</h4>
              <span class="text-xs text-muted">(${mode} • ${entries.length})</span>
            </div>
            <span class="badge badge-royal">🥇 ${DarState.esc(DarState.displayName(entries[0].memberName))}</span>
          </div>
          <div class="game-podium-list">
            ${visible.map((e, i) => renderEntryRow(e, i)).join('')}
            ${showPinnedMe ? `
              <div class="podium-me-divider">ترتيبك الحالي</div>
              ${renderEntryRow(entries[myIdx], myIdx)}
            ` : ''}
          </div>
          ${entries.length > 3 ? `
            <button type="button" class="board-expand-btn" onclick="DarViews.Games.toggleBoardSection('${DarState.esc(secId)}')">
              <span>${isExpanded ? 'إخفاء القائمة ▴' : `عرض باقي الترتيب (+${remaining}) ▾`}</span>
            </button>
          ` : ''}
        </div>
      `;
    }).filter(Boolean).join('');

    const familyStreaksHtml = (window.DarDailyGames && DarDailyGames.renderFamilyStreaksCard)
      ? DarDailyGames.renderFamilyStreaksCard('board_streaks')
      : '';

    return `
      <div class="stack-md">
        <div class="row-between" style="gap:8px;">
          <h3 style="margin:0;font-size:18px;font-weight:800;color:var(--se-navy-900);">🏆 لوحة صدارة دار سَرَّة</h3>
          <button class="btn btn-gold btn-xs" onclick="DarViews.Games.openScoringGuideSheet()">ℹ️ حساب النقاط</button>
        </div>

        <div class="segmented">
          <button type="button" class="segmented-btn ${isWeekly ? 'active' : ''}" onclick="DarViews.Games.setLeaderboardScope('weekly')">🔥 صدارة الأسبوع</button>
          <button type="button" class="segmented-btn ${!isWeekly ? 'active' : ''}" onclick="DarViews.Games.setLeaderboardScope('all')">👑 الترتيب العام</button>
        </div>

        <div class="card card-compact text-xs" style="background:#EFF6FF;border-color:#BFDBFE;color:var(--se-navy-900);line-height:1.55;">
          ${isWeekly
            ? `🗓️ <strong>موسم أسبوع الجمعة (${DarState.esc(wk.startDate)})</strong> — تُحسب النقاط والجولات للأسبوع الحالي فقط (5 تحديات يومياً)، وتتصفّر تلقائياً كل <strong>جمعة 12:00 ص</strong>!`
            : `👑 <strong>السجل العام التاريخي</strong> — مجموع نقاطك وجولاتك التراكمية في جميع الأسابيع وأعلى أرقامك القياسية.`}
        </div>

        ${overallChampionHtml}
        ${familyStreaksHtml}
        ${sections || `<div class="card" style="text-align:center;">${isWeekly ? 'بانتظار أول نتيجة في موسم هذا الأسبوع — ابدأ اللعب الآن وتصدّر! 🔥' : 'لا توجد نتائج مسجلة بعد — ابدأ اللعب الآن!'}</div>`}
      </div>
    `;
  }

  // =========================================================================
  // 6) لعبة الثعبان المطوّرة (Touch-Swipe Only — بدون أسهم، استجابة فورية باللمس)
  // =========================================================================
  let snakeInterval = null;
  let snakeBody = [{ x: 7, y: 7 }, { x: 6, y: 7 }, { x: 5, y: 7 }];
  let snakeDir = { x: 1, y: 0 };
  let snakeNextDir = { x: 1, y: 0 };
  let snakeFood = { x: 11, y: 7 };
  let snakeScore = 0;

  function renderSnake() {
    const top = topOf('الثعبان');
    return `
      <div id="snakeTouchZone" class="game-fs-stage">
        <div class="game-fs-hud">
          <div style="min-width:0;">
            <h3 style="margin:0;font-size:17px;font-weight:800;color:var(--se-navy-900);">🐍 لعبة الثعبان</h3>
            <p class="text-xs text-muted" style="margin:2px 0 0;">اسحب في أي مكان على الشاشة للتحكم</p>
          </div>
          <div class="game-fs-score-group">
            <div class="game-fs-score-pill">
              <small>السكور</small>
              <strong id="snakeLiveScore">${snakeScore}</strong>
            </div>
            <button type="button" class="game-fs-score-pill gold" onclick="DarViews.Games.openActiveGamePodiumSheet()" title="عرض المتصدرين">
              <small>🏆 الأعلى</small>
              <strong id="snakeTopScoreVal">${top ? DarState.num(top.score) : '—'}</strong>
            </button>
          </div>
        </div>

        <div class="game-fs-board-area">
          <canvas id="snakeCanvas" width="360" height="360" class="game-fs-canvas"></canvas>
        </div>

        <div class="game-fs-footer">
          <button type="button" class="btn btn-primary btn-block" onclick="DarViews.Games.startSnake()">ابدأ / إعادة اللعب</button>
          <p class="text-xs text-muted" style="text-align:center;margin:0;">👆 اسحب بإصبعك في أي اتجاه (فوق • تحت • يمين • يسار)</p>
        </div>
      </div>
    `;
  }

  function setSnakeDir(dx, dy) {
    if (snakeDir.x === -dx && snakeDir.y === -dy) return;
    snakeNextDir = { x: dx, y: dy };
  }

  function drawSnakeFrame(isRunning = true) {
    const canvas = document.getElementById('snakeCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const grid = 15;
    const cell = canvas.width / grid; // 24px cells on 360x360 canvas
    ctx.fillStyle = '#001338';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle energy grid
    ctx.strokeStyle = 'rgba(0, 181, 226, 0.09)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= grid; i++) {
      ctx.beginPath(); ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, canvas.height); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * cell); ctx.lineTo(canvas.width, i * cell); ctx.stroke();
    }

    if (!isRunning) {
      ctx.fillStyle = '#00FF86';
      ctx.font = 'bold 18px "GE SS Two", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('المس المربع أو اضغط «ابدأ اللعب»', canvas.width / 2, canvas.height / 2 - 6);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = '14px "GE SS Two", sans-serif';
      ctx.fillText('اسحب بإصبعك لتوجيه الثعبان', canvas.width / 2, canvas.height / 2 + 24);
      return;
    }

    // Food orb
    ctx.fillStyle = '#00FF86';
    ctx.beginPath();
    ctx.arc(snakeFood.x * cell + cell / 2, snakeFood.y * cell + cell / 2, cell * 0.36, 0, Math.PI * 2);
    ctx.fill();

    // Snake segments
    snakeBody.forEach((seg, i) => {
      ctx.fillStyle = i === 0 ? '#FFFFFF' : (i % 2 === 0 ? '#00B5E2' : '#0080FF');
      ctx.fillRect(seg.x * cell + 2, seg.y * cell + 2, cell - 4, cell - 4);
    });
  }

  function startSnake() {
    if (snakeInterval) clearInterval(snakeInterval);
    const grid = 15;
    snakeBody = [{ x: 7, y: 7 }, { x: 6, y: 7 }, { x: 5, y: 7 }];
    snakeDir = { x: 1, y: 0 };
    snakeNextDir = { x: 1, y: 0 };
    snakeFood = { x: 11, y: 7 };
    snakeScore = 0;
    const scEl = document.getElementById('snakeLiveScore');
    if (scEl) scEl.textContent = '0';
    drawSnakeFrame(true);

    snakeInterval = setInterval(async () => {
      snakeDir = snakeNextDir;
      const head = { x: snakeBody[0].x + snakeDir.x, y: snakeBody[0].y + snakeDir.y };
      const hitWall = head.x < 0 || head.y < 0 || head.x >= grid || head.y >= grid;
      const hitSelf = snakeBody.some(s => s.x === head.x && s.y === head.y);
      if (hitWall || hitSelf) {
        clearInterval(snakeInterval);
        snakeInterval = null;
        DarUI.playSound('wrong');
        DarUI.toast(`انتهت الجولة! السكور: ${snakeScore}`);
        if (snakeScore > 0) {
          await DarAPI.saveGameScore('الثعبان', snakeScore, 'نهاية جولة');
          await DarApp.refreshData(false);
        }
        return;
      }

      snakeBody.unshift(head);
      if (head.x === snakeFood.x && head.y === snakeFood.y) {
        snakeScore += 10;
        DarUI.playSound('point');
        const el = document.getElementById('snakeLiveScore');
        if (el) el.textContent = String(snakeScore);
        snakeFood = { x: Math.floor(Math.random() * grid), y: Math.floor(Math.random() * grid) };
      } else {
        snakeBody.pop();
      }
      drawSnakeFrame(true);
    }, 155);
  }

  function bindSnakeSwipe() {
    const zone = document.getElementById('snakeTouchZone') || document.getElementById('snakeCanvas');
    if (!zone) return;
    let sx = 0, sy = 0;
    let active = false;
    let moved = false;

    zone.addEventListener('touchstart', e => {
      if (e.target.closest('button') || !e.touches || !e.touches[0]) return;
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
      active = true;
      moved = false;
    }, { passive: true });

    zone.addEventListener('touchmove', e => {
      if (!active || !e.touches || !e.touches[0]) return;
      e.preventDefault();
      const dx = e.touches[0].clientX - sx;
      const dy = e.touches[0].clientY - sy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
      if (Math.abs(dx) > Math.abs(dy)) setSnakeDir(dx > 0 ? 1 : -1, 0);
      else setSnakeDir(0, dy > 0 ? 1 : -1);
      // Reset anchor so user can chain turns smoothly without lifting finger!
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
      moved = true;
    }, { passive: false });

    zone.addEventListener('touchend', () => {
      if (active && !moved && !snakeInterval) startSnake();
      active = false;
    }, { passive: true });

    const canvas = document.getElementById('snakeCanvas');
    if (canvas) {
      canvas.addEventListener('click', () => {
        if (!snakeInterval) startSnake();
      });
    }
  }

  // Keyboard support for 2048 & Snake
  window.addEventListener('keydown', e => {
    if (DarState.state.activeTab !== 'games') return;
    if (activeGame === 'g2048' && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      move2048(e.key.replace('Arrow', '').toLowerCase());
    } else if (activeGame === 'snake' && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      if (e.key === 'ArrowUp') setSnakeDir(0, -1);
      else if (e.key === 'ArrowDown') setSnakeDir(0, 1);
      else if (e.key === 'ArrowLeft') setSnakeDir(-1, 0);
      else if (e.key === 'ArrowRight') setSnakeDir(1, 0);
    }
  });

  return {
    getActiveGame,
    getBackTarget,
    getGameGuide,
    isTypingInInsan,
    clearTimers,
    openHelpSheet,
    openScoringGuideSheet,
    openActiveGamePodiumSheet,
    setLeaderboardScope,
    toggleBoardSection,
    openGame,
    render,
    refreshVisiblePodium,
    toggleSound,
    setTahadiCount,
    setTahadiDuration,
    tahadiGenerate,
    tahadiGenerateCustom,
    tahadiJoin,
    tahadiLaunchNext,
    tahadiAnswer,
    tahadiReveal,
    tahadiEnd,
    tahadiCloseRoom,
    salfaSelectOnline,
    salfaSelectAll,
    salfaClearAll,
    startSalfa,
    showMajlisSecret,
    nextMajlisPlayer,
    voteSalfa,
    revealSalfa,
    endSalfa,
    setInsanDuration,
    openInsanLobby,
    insanJoin,
    launchInsanRound,
    submitInsan,
    gradeInsanRound,
    closeInsanRoom,
    shareRoomInviteWhatsapp,
    copyRoomInviteLink,
    getLiveMultiplayerRooms,
    wordleKey,
    shareWordleWhatsapp,
    openWordleAdminSheet,
    saveWordleAdminConfig,
    getTodayWord,
    reset2048,
    save2048Score,
    startSnake,
    setSnakeDir
  };
})();
