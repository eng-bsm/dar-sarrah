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
        '1. المنسق يضغط توليد 5 أسئلة جديدة (ديني / ثقافي / أمثال) فتُفتح غرفة الانتظار للجميع.\n' +
        '2. يدخل أفراد العائلة ويضغطون «انضم للتحدي الآن».\n' +
        '3. يطلق المنسق السؤال الأول بمؤقت 20 ثانية — كلما أسرعت بالإجابة الصحيحة زادت نقاطك (حتى 150 نقطة للسؤال).\n' +
        '4. بعد كل سؤال يكشف المنسق الإجابة الصحيحة وترتيب المتصدرين حتى نهاية الجولة!'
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
      title: 'إنسان حيوان نبات',
      guide:
        'فكرة لعبة «إنسان حيوان نبات»:\n' +
        '1. يختار النظام حرفاً عربياً عشوائياً ويبدأ عداد 45 ثانية.\n' +
        '2. اكتب بسرعة اسماً يبدأ بنفس الحرف لكل خانة (إنسان، حيوان، نبات، جماد، بلاد) واضغط إرسال.\n' +
        '3. كل إجابة صحيحة تبدأ بالحرف تعطيك 10 نقاط وتُعرض إجابات الجميع للمقارنة!'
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
        '1. 3 أسئلة جديدة كل يوم للجميع (دينية وثقافية وسعودية).\n' +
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
    return Boolean(r && r.status && r.status !== 'idle' && r.status !== 'finished');
  }

  function openGame(name) {
    if (DAILY_PREVIEW_GAMES.includes(name) && window.DarDailyGames && !DarDailyGames.canAccessDaily()) {
      DarUI.toast('⏳ قريباً في دار سَرَّة — يجهّزها لكم بسّام الآن 🔥');
      return;
    }
    if (MULTIPLAYER_GAMES.includes(name) && !DarState.canManageGames() && !isMultiplayerRoomLive(name)) {
      DarUI.toast(`🔒 الألعاب الجماعية لا تفتح إلا بواسطة المنسق (${DarState.getCoordinatorName()})`);
      return;
    }
    clearTimers();
    activeGame = name;
    render();
    if (typeof window !== 'undefined' && window.scrollTo) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function clearTimers() {
    if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; }
    if (snakeInterval) { clearInterval(snakeInterval); snakeInterval = null; }
    if (window.DarDailyGames && DarDailyGames.clearDailyTimers) DarDailyGames.clearDailyTimers();
  }

  function render() {
    const el = document.getElementById('view-games');
    if (!el || !DarState.state.currentUser) return;

    // Never wipe out an active Snake session on background Realtime refreshes!
    if (activeGame === 'snake' && snakeInterval !== null && document.getElementById('snakeCanvas')) {
      const listEl = document.getElementById('snakeTopList');
      if (listEl) listEl.outerHTML = renderGamePodium('الثعبان', 'متصدرو لعبة الثعبان', 'snakeTopList');
      return;
    }

    // If a non-coordinator is in a multiplayer game that is no longer active/open, return to hub
    if (MULTIPLAYER_GAMES.includes(activeGame) && !DarState.canManageGames() && !isMultiplayerRoomLive(activeGame)) {
      activeGame = 'hub';
    }
    if (DAILY_PREVIEW_GAMES.includes(activeGame) && window.DarDailyGames && !DarDailyGames.canAccessDaily()) {
      activeGame = 'hub';
    }

    if (activeGame === 'hub') {
      el.innerHTML = renderHub();
      return;
    }

    const hasGuide = Boolean(GAME_GUIDES[activeGame]);
    const isDailyChild = ['wordle', 'daily_puzzle', 'daily_connections', 'daily_sprint', 'daily_memory'].includes(activeGame);
    const isSoloChild = ['snake', 'g2048'].includes(activeGame);
    const isMultiChild = ['tahadi', 'salfa', 'insan'].includes(activeGame);
    const backTarget = isDailyChild ? 'cat_daily' : isSoloChild ? 'cat_solo' : isMultiChild ? 'cat_multi' : 'hub';
    const backLabel = isDailyChild ? '→ التحديات اليومية' : isSoloChild ? '→ الألعاب الفردية' : isMultiChild ? '→ الألعاب الجماعية' : '→ صالة الألعاب';
    const isCategoryPage = activeGame === 'cat_daily' || activeGame === 'cat_solo' || activeGame === 'cat_multi';

    const backBar = `
      <div class="row-between">
        <button class="btn btn-soft btn-sm" onclick="DarViews.Games.openGame('${backTarget}')">${backLabel}</button>
        <div style="display:flex;gap:6px;">
          ${hasGuide ? `<button class="btn btn-gold btn-xs" onclick="DarViews.Games.openHelpSheet()">${DarIcons.get('help', 14)} شرح اللعبة</button>` : ''}
          ${!isCategoryPage ? `
            <button id="gamesSoundToggleBtn" class="btn btn-soft btn-xs" onclick="DarViews.Games.toggleSound()">
              ${DarState.state.soundMuted ? '🔇 صامت' : '🔊 الصوت'}
            </button>
          ` : `
            <button class="btn btn-primary btn-xs" onclick="DarViews.Games.openGame('board')">
              ${DarIcons.get('trophy', 13)} الصدارة
            </button>
          `}
        </div>
      </div>
    `;

    if (activeGame === 'cat_daily' && window.DarDailyGames) {
      el.innerHTML = backBar + DarDailyGames.renderDailyCategoryScreen(renderCardTop3('الكلمة اليومية'));
    } else if (activeGame === 'cat_solo') {
      el.innerHTML = backBar + renderSoloCategory();
    } else if (activeGame === 'cat_multi') {
      el.innerHTML = backBar + renderMultiCategory();
    } else if (activeGame === 'daily_puzzle' && window.DarDailyGames) {
      el.innerHTML = backBar + DarDailyGames.renderPuzzle();
      DarDailyGames.startPuzzleClockIfNeeded();
    } else if (activeGame === 'daily_connections' && window.DarDailyGames) {
      el.innerHTML = backBar + DarDailyGames.renderConnections();
    } else if (activeGame === 'daily_sprint' && window.DarDailyGames) {
      el.innerHTML = backBar + DarDailyGames.renderSprint();
      DarDailyGames.startSprintClockIfNeeded();
    } else if (activeGame === 'daily_memory' && window.DarDailyGames) {
      el.innerHTML = backBar + DarDailyGames.renderMemory();
      DarDailyGames.startMemoryClockIfNeeded();
    } else if (activeGame === 'tahadi') {
      el.innerHTML = backBar + renderTahadi();
      startTahadiCountdownIfNeeded();
    } else if (activeGame === 'snake') {
      el.innerHTML = backBar + renderSnake();
      drawSnakeFrame(false);
      bindSnakeSwipe();
    } else if (activeGame === 'salfa') {
      el.innerHTML = backBar + renderSalfa();
    } else if (activeGame === 'insan') {
      el.innerHTML = backBar + renderInsan();
      startInsanCountdownIfNeeded();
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
    if (activeGame === 'snake' && snakeInterval !== null) {
      const btn = document.getElementById('gamesSoundToggleBtn');
      if (btn) btn.textContent = DarState.state.soundMuted ? '🔇 صامت' : '🔊 الصوت';
      return;
    }
    render();
  }

  function topOf(gameKey) {
    return topNOf(gameKey, 1)[0] || null;
  }

  function topNOf(gameKey, limit = 3) {
    return (DarState.state.data.games || [])
      .filter(g => g.game === gameKey && DarState.num(g.score) > 0)
      .sort((a, b) => DarState.num(b.score) - DarState.num(a.score))
      .slice(0, limit);
  }

  function renderCardTop3(gameKey) {
    const list = topNOf(gameKey, 3);
    const medals = ['🥇', '🥈', '🥉'];
    if (!list.length) {
      return `<div class="game-top3-strip"><div class="game-top3-line" style="justify-content:center;opacity:0.8;"><span>لا توجد نتائج بعد — كن الأول!</span></div></div>`;
    }
    return `
      <div class="game-top3-strip">
        ${list.map((e, i) => `
          <div class="game-top3-line">
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${medals[i]} ${DarState.esc(e.memberName)}</span>
            <strong>${DarState.num(e.score)}</strong>
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderGamePodium(gameKey, titleText, containerId = '') {
    const list = topNOf(gameKey, 5);
    const medals = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣'];
    return `
      <div ${containerId ? `id="${containerId}"` : ''} class="stack-sm" style="padding-top:4px;">
        <div class="row-between">
          <span class="text-xs font-bold" style="color:var(--se-navy-900);">🏆 ${DarState.esc(titleText)}</span>
          <span class="text-xs text-muted">${list.length ? `أفضل ${Math.min(list.length, 5)} لاعبين` : 'ابدأ التسجيل'}</span>
        </div>
        ${list.length
          ? `<div class="game-podium-list">
               ${list.map((e, i) => `
                 <div class="game-podium-row ${i === 0 ? 'rank-1' : ''}">
                   <span style="font-weight:700;color:var(--se-navy-900);">${medals[i] || (i + 1)} ${DarState.esc(e.memberName)}</span>
                   <span class="badge ${i === 0 ? 'badge-royal' : 'badge-navy'}">${DarState.num(e.score)} نقطة</span>
                 </div>
               `).join('')}
             </div>`
          : `<div class="text-xs text-muted" style="text-align:center;padding:8px;">لا توجد نتائج مسجلة بعد — كن أول المتصدرين!</div>`}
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
      .filter(g => g.date)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];

    const streakInfo = window.DarDailyGames ? DarDailyGames.getStreakInfo() : { streak: 0, doneToday: {} };
    const dailyPublic = window.DarDailyGames ? DarDailyGames.isPublicLive() : false;
    const isAdmin = DarState.isAdmin();

    return `
      <div class="row-between">
        <div>
          <h2 style="margin:0;font-size:19px;font-weight:800;color:var(--se-navy-900);">ألعاب دار سَرَّة</h2>
          <p class="text-xs text-muted" style="margin:2px 0 0;">اختر القسم اللي يناسب مزاجك الآن 🎮</p>
        </div>
        <button class="btn btn-primary btn-sm" onclick="DarViews.Games.openGame('board')">
          ${DarIcons.get('trophy', 15)}
          <span>الصدارة</span>
        </button>
      </div>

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

        <!-- 2. بوابة الألعاب الفردية -->
        <button class="game-portal-card tone-solo" onclick="DarViews.Games.openGame('cat_solo')">
          <div class="row-between" style="width:100%;">
            <span class="badge" style="background:rgba(255,255,255,0.18);color:#FFFFFF;">🎯 لعبتان</span>
            <span class="badge" style="background:rgba(0,255,134,0.2);color:#A7F3D0;">متاحة بأي وقت</span>
          </div>
          <div style="text-align:right;width:100%;">
            <h3 class="portal-title">🎯 الألعاب الفردية</h3>
            <p class="portal-desc">اكسر الرقم القياسي وتصدّر لوحة شرف العائلة بأي وقت يناسبك.</p>
          </div>
          <div class="portal-tags">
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
    return `
      <section class="games-section-box">
        <div class="games-section-head">
          <h3 class="section-title">🎯 الألعاب الفردية</h3>
          <span class="badge badge-success">متاحة بأي وقت</span>
        </div>

        <div class="game-hub-grid">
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
              <h3 style="margin:6px 0 4px;font-size:18.5px;font-weight:700;">تحدي الدار المباشر</h3>
              <p style="margin:0;font-size:12px;color:rgba(255,255,255,0.84);">مسابقة عائلية حماسية بأسئلة متجددة من BSM Ai</p>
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
              <span class="badge" style="background:rgba(255,255,255,0.18);color:#FFFFFF;white-space:nowrap;">45 ثانية</span>
              ${mpBadge(insanLive)}
            </div>
            <div>
              <h3 style="margin:6px 0 4px;font-size:16px;font-weight:700;">✍️ إنسان حيوان نبات</h3>
              <p style="margin:0;font-size:11.5px;color:rgba(255,255,255,0.84);">سباق سرعة بإشراف ${DarState.esc(coord)}</p>
            </div>
            ${renderCardTop3('إنسان حيوان نبات')}
          </button>
        </div>
      </section>
    `;
  }

  // =========================================================================
  // 1) تحدي الدار Live (Kahoot-style Realtime Quiz)
  // =========================================================================
  function renderTahadi() {
    const me = DarState.state.currentUser.name;
    const isMgr = DarState.canManageGames();
    const room = (DarState.state.data.gameRooms || {}).tahadi || { status: 'idle', state: {} };
    const st = room.state || {};
    const status = room.status || (st.active ? 'playing' : 'idle');
    const players = Array.isArray(st.players) ? st.players : [];
    const questions = Array.isArray(st.questions) ? st.questions : [];
    const idx = Number(st.currentIndex || 0);
    const answers = st.answers || {}; // { qIdx: { memberName: { chosenIdx, points } } }
    const scores = st.scores || {}; // { memberName: totalPoints }

    const hostControls = isMgr ? `
      <div class="card stack-sm" style="background:var(--gold-50);border-color:var(--border-gold);">
        <div class="row-between">
          <span class="text-xs font-extrabold" style="color:var(--gold-600);">لوحة تحكم المنسق (${DarState.esc(DarState.getCoordinatorName())})</span>
          <span class="badge badge-navy">${questions.length} أسئلة جاهزة</span>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn btn-primary btn-xs" onclick="DarViews.Games.tahadiGenerate('أسئلة دينية وسيرة نبوية')">توليد ديني</button>
          <button class="btn btn-primary btn-xs" onclick="DarViews.Games.tahadiGenerate('ثقافة عامة وتاريخ وأدب')">توليد ثقافي</button>
          <button class="btn btn-primary btn-xs" onclick="DarViews.Games.tahadiGenerate('أمثال شعبية سعودية وألغاز ذكية')">أمثال وألغاز</button>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${questions.length ? `<button class="btn btn-success btn-xs" onclick="DarViews.Games.tahadiLaunchNext()">${status === 'playing' || status === 'reveal' ? 'السؤال التالي ←' : 'إطلاق الجولة الآن'}</button>` : ''}
          ${status === 'playing' ? `<button class="btn btn-gold btn-xs" onclick="DarViews.Games.tahadiReveal()">كشف الإجابة والترتيب</button>` : ''}
          ${status !== 'idle' ? `<button class="btn btn-danger-soft btn-xs" onclick="DarViews.Games.tahadiEnd()">إنهاء واعتماد النقاط</button>` : ''}
        </div>
      </div>
    ` : '';

    let stage = '';
    if (status === 'idle') {
      stage = `
        <div class="card" style="text-align:center;padding:28px 18px;">
          <h3 style="margin:0 0 6px;font-size:17px;">غرفة «تحدي الدار» بانتظار المنسق</h3>
          <p class="text-xs text-muted" style="margin:0;">المنسق (${DarState.esc(DarState.getCoordinatorName())}) يولّد الأسئلة ويطلق الغرفة لتظهر للجميع لحظياً!</p>
        </div>
      `;
    } else if (status === 'lobby') {
      const joined = players.includes(me);
      stage = `
        <div class="card stack-md" style="text-align:center;">
          <span class="badge badge-success" style="margin:0 auto;">غرفة الانتظار مفتوحة 🟢</span>
          <h3 style="margin:0;font-size:18px;">الأسئلة جاهزة (${questions.length} أسئلة)</h3>
          <div class="avatar-chip-grid" style="justify-content:center;">
            ${players.map(p => `<span class="avatar-chip selected"><span class="avatar-dot">${DarState.esc(p.slice(0, 1))}</span>${DarState.esc(p)}</span>`).join('') || '<span class="text-xs text-muted">كن أول المنضمين!</span>'}
          </div>
          ${!joined
            ? `<button class="btn btn-gold btn-block" onclick="DarViews.Games.tahadiJoin()">انضم للتحدي الآن ✓</button>`
            : `<p class="text-xs font-bold" style="color:var(--success-700);margin:0;">أنت داخل الغرفة ✓ بانتظار المنسق يضغط «إطلاق الجولة»</p>`}
        </div>
      `;
    } else if (status === 'playing' || status === 'reveal') {
      const qObj = questions[idx];
      const qAnswers = answers[idx] || {};
      const myAns = qAnswers[me];
      const isReveal = status === 'reveal';
      const duration = Number(st.durationSec || 20);
      const elapsed = Math.floor((Date.now() - Number(st.startedAtMs || Date.now())) / 1000);
      const rem = Math.max(0, duration - elapsed);
      const answeredCount = Object.keys(qAnswers).length;

      const sortedBoard = Object.entries(scores).sort((a, b) => b[1] - a[1]);

      stage = qObj ? `
        <div class="card stack-md">
          <div class="row-between">
            <span class="badge badge-navy">السؤال ${idx + 1} من ${questions.length}</span>
            <span id="tahadiTimer" class="badge ${isReveal ? 'badge-success' : 'badge-warning'}">${isReveal ? 'تم كشف الإجابة' : `⏱ ${rem} ث`}</span>
          </div>

          <h3 style="margin:0;font-size:17px;line-height:1.5;">${DarState.esc(qObj.q)}</h3>

          <div class="stack-sm">
            ${(qObj.options || []).map((opt, oIdx) => {
              const isCorrect = oIdx === Number(qObj.answerIndex);
              const isChosen = myAns && myAns.chosenIdx === oIdx;
              let style = 'background:var(--bg-subtle);border:1.5px solid var(--border-subtle);color:var(--navy-900);';
              if (isReveal && isCorrect) style = 'background:var(--success-100);border:2px solid var(--success-600);color:var(--success-700);';
              else if (isReveal && isChosen && !isCorrect) style = 'background:var(--danger-100);border:2px solid var(--danger-600);color:var(--danger-700);';
              else if (isChosen) style = 'background:var(--navy-900);border:2px solid var(--navy-900);color:#FFFFFF;';
              return `
                <button ${myAns || isReveal || rem === 0 ? 'disabled' : ''} onclick="DarViews.Games.tahadiAnswer(${idx}, ${oIdx}, ${Number(qObj.answerIndex)}, ${duration})"
                  style="width:100%;text-align:right;padding:13px 15px;border-radius:14px;font-weight:700;font-size:13.5px;${style}">
                  ${DarState.esc(opt)} ${isReveal && isCorrect ? ' ✓' : ''}
                </button>
              `;
            }).join('')}
          </div>

          <div class="row-between text-xs text-muted">
            <span>أجاب الآن: <strong style="color:var(--navy-900);">${answeredCount}</strong> لاعب</span>
            ${myAns ? `<span style="color:var(--success-700);font-weight:700;">تم تسجيل إجابتك ✓</span>` : ''}
          </div>

          ${isReveal ? `
            <div class="card card-compact" style="background:var(--gold-100);border-color:var(--border-gold);">
              <p class="text-xs font-extrabold" style="margin:0 0 8px;color:var(--gold-600);">ترتيب الجولة حتى الآن:</p>
              <div class="avatar-chip-grid">
                ${sortedBoard.map(([n, sc], i) => `<span class="badge ${i === 0 ? 'badge-gold' : 'badge-navy'}">${i === 0 ? '🥇' : i === 1 ? '🥈' : '•'} ${DarState.esc(n)}: ${sc}</span>`).join('') || '<span class="text-xs text-muted">لا نقاط بعد</span>'}
              </div>
            </div>
          ` : ''}
        </div>
      ` : '';
    }

    return `<div class="stack-md">${hostControls}${stage}</div>`;
  }

  function startTahadiCountdownIfNeeded() {
    const room = (DarState.state.data.gameRooms || {}).tahadi;
    if (!room || room.status !== 'playing') return;
    const st = room.state || {};
    const duration = Number(st.durationSec || 20);
    countdownTimer = setInterval(() => {
      const rem = Math.max(0, duration - Math.floor((Date.now() - Number(st.startedAtMs || Date.now())) / 1000));
      const badge = document.getElementById('tahadiTimer');
      if (badge) badge.textContent = `⏱ ${rem} ث`;
      if (rem <= 0) clearTimers();
    }, 500);
  }

  async function tahadiGenerate(topic) {
    DarUI.toast('BSM Ai يجهّز 5 أسئلة جديدة...');
    const res = await DarAPI.askBsmAi({ mode: 'quizGen', topic, count: 5 });
    const qs = res && res.quiz && res.quiz.questions;
    if (!Array.isArray(qs) || !qs.length) { DarUI.toast('تعذر توليد الأسئلة'); return; }
    await DarAPI.saveGameRoom('tahadi', 'lobby', {
      topic,
      questions: qs,
      players: [DarState.state.currentUser.name],
      currentIndex: -1,
      durationSec: 20,
      answers: {},
      scores: {}
    });
    DarUI.playSound('correct');
    DarUI.toast('الغرفة مفتوحة الآن! خلّ العائلة ينضمون ثم اضغط «إطلاق الجولة»');
    render();
  }

  async function tahadiJoin() {
    const room = (DarState.state.data.gameRooms || {}).tahadi || { status: 'lobby', state: {} };
    const st = Object.assign({}, room.state || {});
    const players = Array.isArray(st.players) ? st.players.slice() : [];
    const me = DarState.state.currentUser.name;
    if (!players.includes(me)) players.push(me);
    st.players = players;
    await DarAPI.saveGameRoom('tahadi', room.status || 'lobby', st);
    DarUI.playSound('point');
    render();
  }

  async function tahadiLaunchNext() {
    const room = (DarState.state.data.gameRooms || {}).tahadi || { state: {} };
    const st = Object.assign({}, room.state || {});
    const nextIdx = Number(st.currentIndex ?? -1) + 1;
    if (nextIdx >= (st.questions || []).length) {
      await tahadiEnd();
      return;
    }
    st.currentIndex = nextIdx;
    st.startedAtMs = Date.now();
    st.active = true;
    await DarAPI.saveGameRoom('tahadi', 'playing', st);
    DarUI.playSound('fanfare');
    render();
  }

  async function tahadiAnswer(qIdx, chosenIdx, correctIdx, durationSec) {
    const room = (DarState.state.data.gameRooms || {}).tahadi;
    if (!room) return;
    const st = Object.assign({}, room.state || {});
    const me = DarState.state.currentUser.name;
    const answers = Object.assign({}, st.answers || {});
    const qMap = Object.assign({}, answers[qIdx] || {});
    if (qMap[me]) return;

    const rem = Math.max(0, durationSec - Math.floor((Date.now() - Number(st.startedAtMs || Date.now())) / 1000));
    const pts = chosenIdx === correctIdx ? 100 + Math.round((rem / Math.max(1, durationSec)) * 50) : 0;
    qMap[me] = { chosenIdx, points: pts };
    answers[qIdx] = qMap;
    const scores = Object.assign({}, st.scores || {});
    scores[me] = Number(scores[me] || 0) + pts;

    st.answers = answers;
    st.scores = scores;
    await DarAPI.saveGameRoom('tahadi', 'playing', st);
    DarUI.playSound(pts > 0 ? 'correct' : 'wrong');
    DarUI.toast(pts > 0 ? `إجابة صحيحة! +${pts} نقطة` : 'تم تسجيل إجابتك — انتظر الكشف');
    render();
  }

  async function tahadiReveal() {
    const room = (DarState.state.data.gameRooms || {}).tahadi;
    if (!room) return;
    await DarAPI.saveGameRoom('tahadi', 'reveal', room.state || {});
    DarUI.playSound('fanfare');
    render();
  }

  async function tahadiEnd() {
    const room = (DarState.state.data.gameRooms || {}).tahadi;
    const scores = (room && room.state && room.state.scores) || {};
    const me = DarState.state.currentUser.name;
    if (scores[me] > 0) {
      await DarAPI.saveGameScore('تحدي الدار', scores[me], 'جولة جماعية');
    }
    await DarAPI.saveGameRoom('tahadi', 'idle', { active: false });
    DarUI.celebrate();
    DarUI.toast('انتهت جولة «تحدي الدار» وتم حفظ النتائج!');
    await DarApp.refreshData(false);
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
      return `
        <div class="card stack-md">
          <div>
            <span class="badge badge-gold">تحكم المنسق (${DarState.esc(coord)}) • برا السالفة</span>
            <h3 style="margin:6px 0 4px;font-size:18px;">ابدأ جولة «برا السالفة»</h3>
            <p class="text-xs text-muted" style="margin:0;">واحد منكم ما يعرف السالفة والباقين يسألون بعض عشان يكشفونه!</p>
          </div>

          <div class="field">
            <label class="field-label">اختر التصنيف</label>
            <select id="salfaPackSelect" class="select">
              ${Object.keys(SALFA_PACKS).map(k => `<option value="${DarState.esc(k)}">${DarState.esc(k)}</option>`).join('')}
            </select>
          </div>

          <div class="field">
            <label class="field-label">اللاعبون المشاركون (اختر 3 على الأقل)</label>
            <div class="avatar-chip-grid" id="salfaPlayersBox">
              ${members.map(n => `
                <label class="avatar-chip selected" style="cursor:pointer;">
                  <input type="checkbox" class="salfa-cb hidden" value="${DarState.esc(n)}" checked onchange="this.parentElement.classList.toggle('selected', this.checked)" />
                  <span class="avatar-dot">${DarState.esc(n.slice(0, 1))}</span>
                  <span>${DarState.esc(n)}</span>
                </label>
              `).join('')}
            </div>
          </div>

          <div class="grid-2">
            <button class="btn btn-primary" onclick="DarViews.Games.startSalfa('online')">بدء أونلاين (كلٍ بجواله)</button>
            <button class="btn btn-gold" onclick="DarViews.Games.startSalfa('majlis')">وضع المجلس (جوال واحد)</button>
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
          <div class="avatar-chip-grid">
            ${(st.players || []).map(p => {
              const vCount = Object.values(votes).filter(v => v === p).length;
              return `
                <button class="avatar-chip ${myVote === p ? 'selected' : ''}" onclick="DarViews.Games.voteSalfa('${DarState.esc(p)}')">
                  <span class="avatar-dot">${vCount}</span>
                  <span>${DarState.esc(p)}</span>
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
    DarUI.playSound('fanfare');
    render();
  }

  function showMajlisSecret() { majlisSecretShown = true; render(); }
  function nextMajlisPlayer() { majlisSecretShown = false; majlisRevealIdx++; render(); }

  async function voteSalfa(targetName) {
    const room = (DarState.state.data.gameRooms || {}).salfa;
    if (!room) return;
    const st = Object.assign({}, room.state || {});
    st.votes = Object.assign({}, st.votes || {}, { [DarState.state.currentUser.name]: targetName });
    await DarAPI.saveGameRoom('salfa', room.status, st);
    DarUI.playSound('point');
    render();
  }

  async function revealSalfa() {
    if (!DarState.canManageGames()) { DarUI.toast('التحكم بالجولة مخصص للمنسق فقط'); return; }
    const room = (DarState.state.data.gameRooms || {}).salfa;
    if (!room) return;
    await DarAPI.saveGameRoom('salfa', 'reveal', room.state || {});
    DarUI.celebrate();
    render();
  }

  async function endSalfa() {
    if (!DarState.canManageGames()) { DarUI.toast('التحكم بالجولة مخصص للمنسق فقط'); return; }
    majlisRevealIdx = -1;
    await DarAPI.saveGameRoom('salfa', 'idle', {});
    render();
  }

  // =========================================================================
  // 3) إنسان حيوان نبات (45-Second Family Sprint — Coordinator Controlled)
  // =========================================================================
  const INSAN_LETTERS = ['أ', 'ب', 'ت', 'ج', 'ح', 'خ', 'د', 'ر', 'س', 'ش', 'ص', 'ع', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و'];

  function renderInsan() {
    const me = DarState.state.currentUser.name;
    const isMgr = DarState.canManageGames();
    const coord = DarState.getCoordinatorName();
    const room = (DarState.state.data.gameRooms || {}).insan || { status: 'idle', state: {} };
    const st = room.state || {};
    const status = room.status || 'idle';

    if (status === 'idle') {
      return `
        <div class="card stack-md" style="text-align:center;padding:28px 18px;">
          <span class="games-coordinator-pill" style="margin:0 auto;">👑 المنسق: ${DarState.esc(coord)}</span>
          <h3 style="margin:0;font-size:20px;">إنسان • حيوان • نبات • جماد • بلاد</h3>
          ${isMgr
            ? `<p class="text-xs text-muted" style="margin:0;">يختار النظام حرفاً عشوائياً وتبدأ جولة 45 ثانية متزامنة للجميع!</p>
               <button class="btn btn-primary btn-block" onclick="DarViews.Games.startInsan()">ابدأ جولة جديدة بحرف عشوائي</button>`
            : `<p class="text-xs text-muted" style="margin:0;line-height:1.6;">غرفة السباق بانتظار المنسق (<strong>${DarState.esc(coord)}</strong>) يطلق الحرف العشوائي — استعد!</p>`}
        </div>
      `;
    }

    const duration = Number(st.durationSec || 45);
    const rem = Math.max(0, duration - Math.floor((Date.now() - Number(st.startedAtMs || Date.now())) / 1000));
    const entries = st.entries || {};
    const myEntry = entries[me];

    if (status === 'playing' && !myEntry && rem > 0) {
      return `
        <form onsubmit="DarViews.Games.submitInsan(event)" class="card stack-md">
          <div class="row-between">
            <span class="badge badge-gold" style="font-size:15px;padding:6px 14px;">الحرف: ${DarState.esc(st.letter)}</span>
            <span id="insanTimer" class="badge badge-warning">⏱ ${rem} ث</span>
          </div>
          <div class="field"><label class="field-label">إنسان</label><input id="ins_human" class="input" placeholder="اسم بحرف ${DarState.esc(st.letter)}..." /></div>
          <div class="field"><label class="field-label">حيوان</label><input id="ins_animal" class="input" placeholder="حيوان بحرف ${DarState.esc(st.letter)}..." /></div>
          <div class="field"><label class="field-label">نبات</label><input id="ins_plant" class="input" placeholder="نبات بحرف ${DarState.esc(st.letter)}..." /></div>
          <div class="field"><label class="field-label">جماد</label><input id="ins_object" class="input" placeholder="جماد بحرف ${DarState.esc(st.letter)}..." /></div>
          <div class="field"><label class="field-label">بلاد</label><input id="ins_country" class="input" placeholder="دولة أو مدينة بحرف ${DarState.esc(st.letter)}..." /></div>
          <button type="submit" class="btn btn-success btn-block">أرسلت! احسب نقاطي ✓</button>
        </form>
      `;
    }

    // Score & Compare all entries
    const allNames = Object.keys(entries);
    const resultsHtml = allNames.map(name => {
      const e = entries[name] || {};
      const pts = calcInsanScore(e, st.letter);
      return `
        <div class="card card-compact stack-sm" style="background:var(--bg-subtle);">
          <div class="row-between">
            <strong>${DarState.esc(name)}</strong>
            <span class="badge badge-gold">${pts} نقطة</span>
          </div>
          <div class="text-xs text-muted">
            إنسان: ${DarState.esc(e.human || '—')} • حيوان: ${DarState.esc(e.animal || '—')} • نبات: ${DarState.esc(e.plant || '—')} • جماد: ${DarState.esc(e.object || '—')} • بلاد: ${DarState.esc(e.country || '—')}
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="card stack-md">
        <div class="row-between">
          <span class="badge badge-gold">نتائج حرف «${DarState.esc(st.letter)}»</span>
          <span class="text-xs text-muted">${allNames.length} مشاركين</span>
        </div>
        ${resultsHtml || '<p class="text-xs text-muted">بانتظار إجابات اللاعبين...</p>'}
        ${isMgr
          ? `<button class="btn btn-primary btn-block" onclick="DarViews.Games.startInsan()">جولة جديدة بحرف آخر</button>`
          : `<p class="text-xs text-muted" style="text-align:center;margin:0;">بانتظار المنسق (${DarState.esc(coord)}) يبدأ الجولة التالية</p>`}
      </div>
    `;
  }

  function calcInsanScore(entry, letter) {
    const cleanLetter = letter.replace(/[أإآ]/g, 'ا');
    let pts = 0;
    ['human', 'animal', 'plant', 'object', 'country'].forEach(k => {
      const val = String(entry[k] || '').trim();
      if (val.length >= 2) {
        const first = val[0].replace(/[أإآ]/g, 'ا');
        if (first === cleanLetter) pts += 10;
      }
    });
    return pts;
  }

  function startInsanCountdownIfNeeded() {
    const room = (DarState.state.data.gameRooms || {}).insan;
    if (!room || room.status !== 'playing') return;
    const st = room.state || {};
    const dur = Number(st.durationSec || 45);
    countdownTimer = setInterval(() => {
      const rem = Math.max(0, dur - Math.floor((Date.now() - Number(st.startedAtMs || Date.now())) / 1000));
      const el = document.getElementById('insanTimer');
      if (el) el.textContent = `⏱ ${rem} ث`;
      if (rem <= 0) { clearTimers(); render(); }
    }, 500);
  }

  async function startInsan() {
    if (!DarState.canManageGames()) { DarUI.toast('بدء الألعاب الجماعية مخصص للمنسق فقط'); return; }
    const letter = INSAN_LETTERS[Math.floor(Math.random() * INSAN_LETTERS.length)];
    await DarAPI.saveGameRoom('insan', 'playing', { letter, durationSec: 45, startedAtMs: Date.now(), entries: {} });
    DarUI.playSound('fanfare');
    render();
  }

  async function submitInsan(e) {
    e.preventDefault();
    const room = (DarState.state.data.gameRooms || {}).insan;
    if (!room) return;
    const st = Object.assign({}, room.state || {});
    const entry = {
      human: (document.getElementById('ins_human')?.value || '').trim(),
      animal: (document.getElementById('ins_animal')?.value || '').trim(),
      plant: (document.getElementById('ins_plant')?.value || '').trim(),
      object: (document.getElementById('ins_object')?.value || '').trim(),
      country: (document.getElementById('ins_country')?.value || '').trim()
    };
    const pts = calcInsanScore(entry, st.letter);
    st.entries = Object.assign({}, st.entries || {}, { [DarState.state.currentUser.name]: entry });
    await DarAPI.saveGameRoom('insan', 'playing', st);
    if (pts > 0) await DarAPI.saveGameScore('إنسان حيوان نبات', pts, `حرف ${st.letter}`);
    DarUI.playSound('correct');
    DarUI.toast(`أحسنت! حققت ${pts} نقطة`);
    render();
  }

  // =========================================================================
  // 4) تحدي الكلمة اليومي (Arabic 5-Letter Wordle + WhatsApp Grid Share!)
  // =========================================================================
  const DAILY_WORDS = [
    'عائلة', 'الدار', 'الخير', 'البركة', 'سعادة', 'مبروك', 'تفاؤل', 'محبةة', 'كريمة',
    'رحلات', 'قهوةة', 'ضيافة', 'تواصل', 'جمعات', 'هدايا', 'ذكريا', 'الوالد', 'الوطن',
    'الرياض', 'سلامة', 'نجاحا', 'تحديا', 'امانة', 'وفاءا', 'حكمةة', 'شجاعة', 'مروءة',
    'نخيلن', 'سحابة', 'نجوما', 'قمرنا', 'شمسنا'
  ].map(w => w.replace(/ةة/g, 'ات').slice(0, 5)).filter(w => w.length === 5);

  const CLEAN_5_WORDS = [
    'عائلة', 'الدار', 'الخير', 'سعادة', 'مبروك', 'تفاؤل', 'كريمة', 'رحلات',
    'ضيافة', 'تواصل', 'جمعات', 'هدايا', 'الوطن', 'سلامة', 'شجاعة', 'مروءة',
    'سحابة', 'فرحةة'.slice(0, 5), 'مودةة'.slice(0, 5), 'بشارة', 'صحبةة'.slice(0, 5),
    'بركةة'.slice(0, 5), 'كرامة', 'أمانة', 'بساطة', 'منازل', 'مجالس', 'فنجان', 'مبخرة', 'استرح'
  ].filter(w => w.length === 5 && !w.includes('ةة'));

  function getTodayKey() { return new Date().toISOString().slice(0, 10); }
  function getTodayWord() {
    const dayNum = Math.floor(Date.now() / 86400000);
    return CLEAN_5_WORDS[dayNum % CLEAN_5_WORDS.length];
  }
  function loadWordleState() {
    const key = 'darWordle_' + getTodayKey();
    try {
      const raw = localStorage.getItem(key);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return { guesses: [], current: '', status: 'playing' };
  }
  function saveWordleState(ws) {
    try { localStorage.setItem('darWordle_' + getTodayKey(), JSON.stringify(ws)); } catch (e) {}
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

  function renderWordle() {
    const target = getTodayWord();
    const ws = loadWordleState();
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
      ['ئ', 'ء', 'ؤ', 'ر', 'لا', 'ى', 'ز', 'و', 'د', 'ط', 'ذ']
    ];

    return `
      <div class="card stack-md">
        <div class="row-between">
          <div>
            <h3 style="margin:0;font-size:17px;font-weight:800;">تحدي الكلمة اليومي</h3>
            <p class="text-xs text-muted" style="margin:2px 0 0;">خمن كلمة اليوم من 5 حروف في 6 محاولات</p>
          </div>
          <span class="badge badge-gold">${getTodayKey()}</span>
        </div>

        <div class="wordle-board">${rowsHtml}</div>

        ${ws.status !== 'playing' ? `
          <div class="card card-compact stack-sm" style="text-align:center;background:${ws.status === 'won' ? 'var(--success-100)' : 'var(--warning-100)'};">
            <p class="font-extrabold" style="margin:0;">
              ${ws.status === 'won' ? `كفو! كشفت كلمة اليوم في ${ws.guesses.length} محاولات 🎉` : `حظ أوفر غداً! كلمة اليوم كانت: «${target}»`}
            </p>
            <button class="btn btn-whatsapp btn-sm btn-block" onclick="DarViews.Games.shareWordleWhatsapp()">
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
      </div>
    `;
  }

  async function wordleKey(k) {
    const ws = loadWordleState();
    if (ws.status !== 'playing') return;
    const target = getTodayWord();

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
        if (window.DarDailyGames && DarDailyGames.markDailyDone) DarDailyGames.markDailyDone('wordle');
        DarUI.celebrate();
        await DarAPI.saveGameScore('الكلمة اليومية', score, `${ws.guesses.length}/6`);
      } else if (ws.guesses.length >= 6) {
        ws.status = 'lost';
        if (window.DarDailyGames && DarDailyGames.markDailyDone) DarDailyGames.markDailyDone('wordle');
        DarUI.playSound('wrong');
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
    const grid = ws.guesses.map(g =>
      evalGuess(g, target).map(x => x === 'correct' ? '🟩' : x === 'present' ? '🟨' : '⬜').join('')
    ).join('\n');
    const msg = `تحدي الكلمة اليومي — دار سَرَّة 🌿\nالنتيجة: ${ws.status === 'won' ? ws.guesses.length : 'X'}/6\n${grid}\nجرّب تتفوق عليّ:\n${window.DAR_CONFIG.APP_URL}`;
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
      <div class="card stack-md">
        <div class="row-between">
          <div>
            <h3 style="margin:0;font-size:17px;font-weight:800;">تحدي الأرقام 2048</h3>
            <p class="text-xs text-muted" style="margin:2px 0 0;">اسحب بإصبعك فوق اللوحة في أي اتجاه (محفوظ تلقائياً)</p>
          </div>
          <div style="text-align:left;">
            <div class="text-xs text-muted">السكور</div>
            <div style="font-size:20px;font-weight:800;color:var(--navy-900);">${s2048}</div>
          </div>
        </div>

        <div id="swipeBoard2048" class="board-2048">
          ${b2048.flat().map(v => `<div class="tile-2048" style="${tileColors(v)}">${v || 0}</div>`).join('')}
        </div>

        <div class="grid-2">
          <button class="btn btn-soft btn-sm" onclick="DarViews.Games.reset2048(true)">بداية جديدة</button>
          <button class="btn btn-success btn-sm" onclick="DarViews.Games.save2048Score()">حفظ السكور في الصدارة</button>
        </div>

        ${renderGamePodium('لعبة 2048', 'متصدرو لعبة 2048')}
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
      render();
    }
  }

  function bind2048Swipe() {
    const el = document.getElementById('swipeBoard2048');
    if (!el) return;
    let sx = 0, sy = 0;
    el.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    el.addEventListener('touchend', e => {
      const dx = e.changedTouches[0].clientX - sx;
      const dy = e.changedTouches[0].clientY - sy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      if (Math.abs(dx) > Math.abs(dy)) move2048(dx > 0 ? 'right' : 'left');
      else move2048(dy > 0 ? 'down' : 'up');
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
  // 6) Unified Family Leaderboard
  // =========================================================================
  function renderLeaderboard() {
    const games = DarState.state.data.games || [];
    const keys = ['الثعبان', 'لعبة 2048', 'تحدي الدار', 'الكلمة اليومية', 'إنسان حيوان نبات'];
    const medals = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣'];
    const sections = keys.map(gk => {
      const entries = games.filter(g => g.game === gk && DarState.num(g.score) > 0).sort((a, b) => DarState.num(b.score) - DarState.num(a.score));
      if (!entries.length) return '';
      return `
        <div class="card card-compact stack-sm">
          <div class="row-between">
            <h4 style="margin:0;font-size:15px;font-weight:700;color:var(--se-navy-900);">${DarState.esc(gk)}</h4>
            <span class="badge badge-royal">🥇 ${DarState.esc(entries[0].memberName)}</span>
          </div>
          <div class="game-podium-list">
            ${entries.slice(0, 5).map((e, i) => `
              <div class="game-podium-row ${i === 0 ? 'rank-1' : ''}">
                <span style="font-weight:700;color:var(--se-navy-900);">${medals[i] || (i + 1)} ${DarState.esc(e.memberName)}</span>
                <span class="badge ${i === 0 ? 'badge-royal' : 'badge-navy'}">${DarState.num(e.score)} نقطة</span>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }).filter(Boolean).join('');

    return `
      <div class="stack-md">
        <h3 style="margin:0;font-size:18px;font-weight:800;">🏆 لوحة صدارة عائلة دار سَرَّة</h3>
        ${sections || '<div class="card" style="text-align:center;">لا توجد نتائج مسجلة بعد — ابدأ اللعب الآن!</div>'}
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
    return `
      <div class="card stack-md" style="padding:14px 12px;">
        <div class="row-between" style="padding:0 4px;">
          <div>
            <h3 style="margin:0;font-size:17px;font-weight:700;">🐍 لعبة الثعبان</h3>
            <p class="text-xs text-muted" style="margin:2px 0 0;">تحكم بالسحب باللمس مباشرة في أي اتجاه على اللوحة</p>
          </div>
          <div style="text-align:left;">
            <div class="text-xs text-muted">السكور</div>
            <div id="snakeLiveScore" style="font-size:22px;font-weight:700;color:var(--se-navy-900);">${snakeScore}</div>
          </div>
        </div>

        <div id="snakeTouchZone" style="display:flex;justify-content:center;width:100%;touch-action:none;user-select:none;">
          <canvas id="snakeCanvas" width="360" height="360"
            style="width:100%;max-width:360px;aspect-ratio:1/1;border-radius:20px;background:#001338;border:2.5px solid #0066CC;box-shadow:0 14px 30px -12px rgba(0,31,94,0.58);touch-action:none;cursor:pointer;display:block;"></canvas>
        </div>

        <button class="btn btn-primary btn-block" onclick="DarViews.Games.startSnake()">ابدأ / إعادة اللعب</button>

        <p class="text-xs text-muted" style="text-align:center;margin:-4px 0 0;">👆 اسحب بإصبعك فوق المربع (فوق • تحت • يمين • يسار)</p>

        ${renderGamePodium('الثعبان', 'متصدرو لعبة الثعبان', 'snakeTopList')}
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
    let moved = false;

    zone.addEventListener('touchstart', e => {
      if (!e.touches || !e.touches[0]) return;
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
      moved = false;
    }, { passive: true });

    zone.addEventListener('touchmove', e => {
      if (!e.touches || !e.touches[0]) return;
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
      if (!moved && !snakeInterval) startSnake();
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
    getGameGuide,
    openHelpSheet,
    openGame,
    render,
    toggleSound,
    tahadiGenerate,
    tahadiJoin,
    tahadiLaunchNext,
    tahadiAnswer,
    tahadiReveal,
    tahadiEnd,
    startSalfa,
    showMajlisSecret,
    nextMajlisPlayer,
    voteSalfa,
    revealSalfa,
    endSalfa,
    startInsan,
    submitInsan,
    wordleKey,
    shareWordleWhatsapp,
    reset2048,
    save2048Score,
    startSnake,
    setSnakeDir
  };
})();
