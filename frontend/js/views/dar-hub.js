/**
 * دار سَرَّة — Dar Hub View
 * 1) طلبات الوالدة حفظها الله — Ultra-simple for Mom, split Light ("من سبق لبق" + auto-reopen timer + Mom/Admin-only close) vs Qatta
 * 2) الأخبار والذكريات والمناسبات — Redesigned clean editorial feed with category filters & Bottom Sheet comments
 * 3) الجمعات والضيافة والتصويت
 */
window.DarViews = window.DarViews || {};

window.DarViews.DarHub = (function () {
  let subTab = 'mom'; // 'mom' | 'memories' | 'gathering'
  let memoryFilter = 'all'; // 'all' | 'news' | 'celebration' | 'memory'
  let pickedMemoryImg = '';
  let pickedMemoryVideo = null;
  let pickedMomProofVideo = null;
  let pickedMomShareImg = '';
  let pickedMomShareVideoFile = null;
  let pickedMomShareVideoUrl = '';
  let lastMomHtml = '';
  let lastNewsHtml = '';
  let momDraftKind = 'خفيف';
  let momDraftHours = 24;
  let momCustomMode = false;

  const MAX_VIDEO_BYTES = 20 * 1024 * 1024; // 20 MB cap to keep Supabase cached egress lean
  const NEWS_PAGE_SIZE = 10;
  const newsPageLimits = {}; // scopeKey -> visible post count

  function getNewsLimit(scopeKey) {
    return newsPageLimits[scopeKey] || NEWS_PAGE_SIZE;
  }

  function loadMoreNews(scopeKey) {
    const k = String(scopeKey || 'all:all');
    newsPageLimits[k] = getNewsLimit(k) + NEWS_PAGE_SIZE;
    lastNewsHtml = '';
    render('news');
  }

  // Live In-Platform Video Camera Recorder state
  let recStream = null;
  let recMedia = null;
  let recChunks = [];
  let recTimer = null;
  let recSeconds = 0;
  let recFacing = 'environment';
  let recTarget = 'memory'; // 'memory' | 'mom'

  const KIND_META = {
    'صوت الوالدة': { cls: 'kind-mom', icon: '👑', badge: 'صوت الوالدة سَرَّة', group: 'mom' },
    'فرحة ومناسبة': { cls: 'kind-baby', icon: '🎉', badge: 'فرحة ومناسبة', group: 'celebration' },
    'فخر وإنجاز': { cls: 'kind-grad', icon: '🎓', badge: 'فخر وإنجاز', group: 'achievement' },
    'لحظات مع الوالدة': { cls: 'kind-mom', icon: '💛', badge: 'لحظات مع الوالدة', group: 'mom' },
    'رحلات وكشتات': { cls: 'kind-trip', icon: '🏕️', badge: 'رحلات وكشتات', group: 'trips' },
    'أرشيف الذكريات': { cls: 'kind-memory', icon: '🕰️', badge: 'أرشيف الذكريات', group: 'archive' },
    'إعلانات الدار': { cls: 'kind-news', icon: '📢', badge: 'إعلان الدار', group: 'announcements' },
    // Legacy kinds mapped seamlessly
    'مولود': { cls: 'kind-baby', icon: '🍼', badge: 'بشارة مولود', group: 'celebration' },
    'ذكرى زواج': { cls: 'kind-wedding', icon: '💍', badge: 'ذكرى زواج', group: 'celebration' },
    'تخرج': { cls: 'kind-grad', icon: '🎓', badge: 'تخرج وإنجاز', group: 'achievement' },
    'ذكريات': { cls: 'kind-memory', icon: '📸', badge: 'ذكريات الدار', group: 'archive' },
    'تتويج 🏆': { cls: 'kind-grad', icon: '🏆', badge: 'تتويج أبطال الأسبوع', group: 'achievement' },
    'خبر': { cls: 'kind-news', icon: '📰', badge: 'خبر جديد', group: 'announcements' }
  };

  const EDITORIAL_CATEGORIES = [
    { id: 'all', icon: '✨', label: 'الكل' },
    { id: 'celebration', icon: '🎉', label: 'فرحة ومناسبة' },
    { id: 'achievement', icon: '🎓', label: 'فخر وإنجاز' },
    { id: 'mom', icon: '💛', label: 'مع الوالدة' },
    { id: 'trips', icon: '🏕️', label: 'رحلات وكشتات' },
    { id: 'archive', icon: '🕰️', label: 'أرشيف الذكريات' },
    { id: 'announcements', icon: '📢', label: 'إعلانات الدار' }
  ];

  let celCountdownInterval = null;
  let pickedCelImgDataUrl = '';
  let pickedCelPortraitDataUrl = '';
  let activeCelSlide = 0;
  let celCollapsedInNews = false;
  let celTouchStartX = 0;

  function computeCountdownParts(isoStr) {
    const targetMs = new Date(isoStr || '').getTime();
    if (!Number.isFinite(targetMs)) {
      return { valid: false, arrived: false, days: 0, hours: 0, mins: 0, secs: 0 };
    }
    const diff = targetMs - Date.now();
    if (diff <= 0) {
      return { valid: true, arrived: true, days: 0, hours: 0, mins: 0, secs: 0 };
    }
    const totalSec = Math.floor(diff / 1000);
    const days = Math.floor(totalSec / 86400);
    const hours = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    return { valid: true, arrived: false, days, hours, mins, secs };
  }

  function tickCelebrationCountdowns() {
    const list = DarState.getVisibleCelebrations ? DarState.getVisibleCelebrations() : [];
    if (!list.length) return;
    const nodes = document.querySelectorAll('[data-cel-cd]');
    if (!nodes.length) return;
    const byId = new Map(list.map(c => [String(c.id), c]));
    nodes.forEach(el => {
      const cid = el.getAttribute('data-cel-id') || '';
      const cel = (cid && byId.get(cid)) || list[0];
      if (!cel) return;
      const p = computeCountdownParts(cel.targetDate);
      const k = el.getAttribute('data-cel-cd');
      if (k === 'days') el.textContent = String(p.days);
      else if (k === 'hours') el.textContent = String(p.hours).padStart(2, '0');
      else if (k === 'mins') el.textContent = String(p.mins).padStart(2, '0');
      else if (k === 'secs') el.textContent = String(p.secs).padStart(2, '0');
    });
  }

  function ensureCelebrationTicker() {
    if (celCountdownInterval) return;
    celCountdownInterval = setInterval(tickCelebrationCountdowns, 1000);
  }

  function setSubTab(tab) {
    subTab = tab || 'mom';
    render();
  }

  function setMemoryFilter(f) {
    memoryFilter = f || 'all';
    render('news');
  }

  function hasPlayingMediaIn(container) {
    if (!container) return false;
    const media = container.querySelectorAll('audio, video');
    for (let i = 0; i < media.length; i++) {
      if (!media[i].paused && !media[i].ended) return true;
    }
    return false;
  }

  function render(onlyTarget = '') {
    if (!DarState.state.currentUser) return;
    const isMomView = DarState.isMomViewMode && DarState.isMomViewMode();
    const activeTab = DarState.state.activeTab || 'home';
    const wantMom = onlyTarget ? onlyTarget === 'mom' : (activeTab === 'mom');
    const wantNews = onlyTarget ? onlyTarget === 'news' : (activeTab === 'news');

    // If called from another tab (e.g. Home modal), mark inactive Mom/News tabs dirty instead of rendering hidden media DOM
    if (!onlyTarget) {
      if (!wantMom) {
        lastMomHtml = '';
        if (window.DarApp && DarApp.markTabDirty) DarApp.markTabDirty('mom');
      }
      if (!wantNews) {
        lastNewsHtml = '';
        if (window.DarApp && DarApp.markTabDirty) DarApp.markTabDirty('news');
      }
    }

    const momEl = document.getElementById('view-mom');
    if (wantMom && momEl && !isMomView) {
      const nextMomHtml = renderMomRequests();
      if (nextMomHtml !== lastMomHtml && !hasPlayingMediaIn(momEl)) {
        lastMomHtml = nextMomHtml;
        momEl.innerHTML = nextMomHtml;
      }
    }
    const newsEl = document.getElementById('view-news');
    if (wantNews && newsEl) {
      const nextNewsHtml = renderMemories();
      if (nextNewsHtml !== lastNewsHtml && !hasPlayingMediaIn(newsEl)) {
        lastNewsHtml = nextNewsHtml;
        newsEl.innerHTML = nextNewsHtml;
      }
    }
    if (!isMomView && DarState.getVisibleCelebrations && DarState.getVisibleCelebrations().length > 0) {
      ensureCelebrationTicker();
      tickCelebrationCountdowns();
    }
  }

  // ================= 1. طلبات الوالدة حفظها الله =================
  function renderMomCard(r) {
    const me = DarState.state.currentUser.name;
    const isAdmin = DarState.isAdmin();
    const canClose = DarState.canCloseMomRequest();
    const isDone = r.status === 'تم التنفيذ';
    const isQattaKind = r.kind === 'قطة' || r.hasQatta;
    const linkedQatta = r.linkedQattaCode
      ? (DarState.state.data.qattat || []).find(q => q.code === r.linkedQattaCode)
      : null;
    const canSeeLinkedQatta = Boolean(linkedQatta && (isAdmin || DarState.isParticipantInQatta(linkedQatta)));
    const isReopened = !isDone && r.status === 'مفتوح' && r.reopenedCount > 0;
    const remText = r.claimedByName && r.expiresAt ? DarState.formatRemainingTimeAr(r.expiresAt) : '';

    return `
      <article class="mom-req-card ${isReopened ? 'reopened' : ''}">
        ${isReopened ? `
          <div class="mom-reopened-alert">
            <span>⏰</span>
            <span>أُعيد فتح الطلب لانتهاء المهلة${r.lastExpiredClaimer ? ` (كان باسم ${DarState.esc(r.lastExpiredClaimer)})` : ''} — مين يبشّرها؟</span>
          </div>
        ` : ''}

        <div class="row-between">
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <span class="badge ${isQattaKind ? 'badge-gold' : 'badge-info'}">${isQattaKind ? '💰 يحتاج قطة' : '🛍️ طلب خفيف'}</span>
            ${!isQattaKind && !isDone ? `<span class="badge badge-navy">${DarIcons.get('clock', 11)} المهلة: ${DarState.formatDurationLabelAr(r.durationHours)}</span>` : ''}
            ${isDone ? '<span class="badge badge-success">تم التنفيذ ✓</span>' : ''}
          </div>
          <span class="text-xs text-muted">${DarState.formatRelativeAr(r.createdAt) || DarState.esc(r.createdByName)}</span>
        </div>

        <div>
          <h3 style="margin:0 0 4px;font-size:17px;font-weight:700;color:var(--se-navy-900);line-height:1.45;${isDone ? 'text-decoration:line-through;opacity:0.65;' : ''}">
            ${DarState.esc(r.title)}
          </h3>
          ${r.notes ? `<p class="text-xs text-muted" style="margin:0;line-height:1.55;">${DarState.esc(r.notes)}</p>` : ''}
          <p class="text-xs text-muted" style="margin:4px 0 0;">
            بواسطة: <strong>${DarState.esc(r.createdByName)}</strong>${isDone && r.claimedByName ? ` • <strong style="color:var(--success-700);">✓ تكفّل بها ${DarState.esc(r.claimedByName)}</strong>` : (isDone && isAdmin ? ` • <strong style="color:#B45309;">⚠️ غير مسند لأحد (اضغط تعديل)</strong>` : '')}
          </p>
        </div>

        ${r.audioUrl ? `
          <div class="mom-voice-card-strip">
            <div class="mom-voice-strip-head">
              <span>👑 استمع لطلب الوالدة بصوتها</span>
              ${r.audioDuration ? `<span>0:${String(r.audioDuration).padStart(2, '0')}</span>` : ''}
            </div>
            <audio class="feed-audio" src="${DarState.esc(r.audioUrl)}" controls playsinline preload="none"></audio>
          </div>
        ` : ''}

        ${r.hasQatta ? `
          <div class="hosp-row" style="background:var(--se-blue-50);border-color:var(--border-gold);">
            <div style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:var(--se-blue-600);">
              ${DarIcons.get('shield', 15)}
              <span>تم فتح قطة للتكفّل بهذا الطلب ✓</span>
            </div>
            ${canSeeLinkedQatta
              ? `<button class="btn btn-primary btn-xs" onclick="DarViews.Qattat.openDetailSheet('${DarState.esc(linkedQatta.code)}')">عرض القطة</button>`
              : `<span class="text-xs text-muted">${DarIcons.get('lock', 12)} خاص بالمعنيين</span>`}
          </div>
        ` : ''}

        ${r.claimedByName && !r.hasQatta && !isDone ? `
          <div class="mom-claim-box">
            <div>
              <div class="font-bold text-sm" style="color:var(--success-700);">✋ تكفّل بها ${DarState.esc(r.claimedByName)}</div>
              <div class="text-xs text-muted" style="margin-top:2px;">بانتظار تأكيد الاستلام من الوالدة أو الأدمن</div>
            </div>
            ${remText ? `<span class="mom-timer-pill">${DarIcons.get('clock', 12)} ${DarState.esc(remText)}</span>` : ''}
          </div>
        ` : ''}

        ${r.proofImageUrl ? `
          <div style="border-radius:14px;overflow:hidden;border:1px solid var(--border-subtle);background:var(--bg-subtle);">
            ${DarState.renderMediaHtml(r.proofImageUrl, r.title, '', 'width:100%;max-height:260px;object-fit:cover;display:block;')}
            ${r.proofNote ? `<div class="text-xs font-bold" style="padding:8px 12px;color:var(--se-navy-900);">💬 ${DarState.esc(r.proofNote)}</div>` : ''}
          </div>
        ` : ''}

        ${!isDone ? `
          <div style="display:flex;gap:8px;flex-wrap:wrap;padding-top:2px;">
            ${!isQattaKind && !r.hasQatta && !r.claimedByName ? `
              <button class="btn btn-primary" style="flex:1;padding:12px 16px;font-size:14.5px;" onclick="DarViews.DarHub.claimMomRequest(${r.id})">
                ✋ أبشر.. عليّ (من سبق لبق)
              </button>
            ` : ''}

            <button class="btn btn-soft btn-xs" onclick="DarViews.DarHub.openMomUpdateSheet(${r.id})">
              ${DarIcons.get('camera', 14)}
              <span>صورة / تعليق${r.comments && r.comments.length ? ` (${r.comments.length})` : ''}</span>
            </button>

            ${isAdmin ? `
              <button class="btn btn-soft btn-xs" title="تعديل نص الطلب أو حالته أو المُنفّذ" onclick="DarViews.DarHub.openEditMomRequestSheet(${r.id})">
                ✏️ تعديل
              </button>
            ` : ''}

            ${!r.hasQatta && r.claimedByName && (r.claimedByName === me || isAdmin) ? `
              <button class="btn btn-soft btn-xs" onclick="DarViews.DarHub.releaseMomRequest(${r.id})">
                اعتذار وإتاحة لغيري
              </button>
            ` : ''}

            ${isAdmin && !r.hasQatta ? `
              <button class="btn btn-gold btn-xs" onclick="DarViews.Qattat.openWizard({ title: ${JSON.stringify(r.title).replace(/"/g, '&quot;')}, type: 'غير مجدولة', momRequestId: ${r.id} })">
                ${DarIcons.get('wallet', 13)} فتح قطة لهذا الطلب
              </button>
            ` : ''}

            ${canClose ? `
              <button class="btn btn-success btn-sm" style="${!r.claimedByName && isQattaKind ? '' : 'flex:1;'}" onclick="DarViews.DarHub.completeMomRequest(${r.id})">
                ✓ تم الاستلام (إقفال الطلب)
              </button>
            ` : ''}

            <button class="btn btn-outline btn-xs" title="تنبيه العائلة بالواتساب" onclick="DarViews.DarHub.shareMomRequestWhatsapp(${r.id})">
              ${DarIcons.get('whatsapp', 14)}
            </button>

            ${canClose ? `
              <button class="btn btn-danger-soft btn-xs" title="إلغاء وحذف الطلب" onclick="DarViews.DarHub.deleteMomRequest(${r.id}, ${JSON.stringify(r.title).replace(/"/g, '&quot;')})">
                إلغاء وحذف
              </button>
            ` : ''}
          </div>
        ` : `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;padding-top:2px;">
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn btn-soft btn-xs" onclick="DarViews.DarHub.openMomUpdateSheet(${r.id})">
                ${DarIcons.get('camera', 14)}
                <span>الصور والتعليقات (${(r.comments || []).length})</span>
              </button>
              ${isAdmin ? `
                <button class="btn btn-gold btn-xs" onclick="DarViews.DarHub.openEditMomRequestSheet(${r.id})">
                  ✏️ تعديل السجل
                </button>
              ` : ''}
            </div>
            ${canClose ? `
              <button class="btn btn-danger-soft btn-xs" onclick="DarViews.DarHub.deleteMomRequest(${r.id}, ${JSON.stringify(r.title).replace(/"/g, '&quot;')})">
                حذف من السجل
              </button>
            ` : ''}
          </div>
        `}
      </article>
    `;
  }

  function renderBirrStatsHtml(reqs) {
    const counts = {};
    let totalDone = 0;
    reqs.forEach(r => {
      const who = String(r.claimedByName || '').trim();
      if (r.status === 'تم التنفيذ') {
        totalDone++;
        if (who) {
          counts[who] = counts[who] || { name: who, done: 0, active: 0 };
          counts[who].done++;
        }
      } else if (r.status === 'قيد التنفيذ' && who && !r.hasQatta) {
        counts[who] = counts[who] || { name: who, done: 0, active: 0 };
        counts[who].active++;
      }
    });

    const ranked = Object.values(counts)
      .sort((a, b) => (b.done - a.done) || (b.active - a.active));
    const maxScore = Math.max(1, ...ranked.map(x => x.done * 2 + x.active));
    const medals = ['🥇', '🥈', '🥉'];

    return `
      <section class="birr-card">
        <div class="row-between">
          <div>
            <h3 class="section-title" style="font-size:15.5px;">🏆 فرسان البرّ — الأكثر تفاعلاً</h3>
            <p class="text-xs text-muted" style="margin:2px 0 0;">التنافس المحمود على برّ الوالدة — وفي ذلك فليتنافس المتنافسون 💛</p>
          </div>
          <span class="badge badge-success" style="white-space:nowrap;flex-shrink:0;">${totalDone} مُنجز ✓</span>
        </div>

        ${ranked.length === 0 ? `
          <div class="text-xs text-muted" style="text-align:center;padding:10px 6px;background:#FFFFFF;border-radius:12px;border:1px dashed var(--border-strong);">
            بانتظار أول مبادرة — سارع بالضغط على «أبشر.. عليّ» وتصدّر قائمة فرسان البرّ 💛
          </div>
        ` : (() => {
          const birrVisible = birrExpanded ? ranked : ranked.slice(0, 3);
          const birrRem = ranked.length - birrVisible.length;
          return `
            <div class="stack-sm">
              ${birrVisible.map((item, idx) => {
                const pct = Math.max(14, Math.round(((item.done * 2 + item.active) / maxScore) * 100));
                const badgeTxt = item.done > 0
                  ? `${item.done} ${item.done === 1 ? 'طلب مُنجز' : item.done === 2 ? 'طلبان مُنجزان' : 'طلبات مُنجزة'}`
                  : `${item.active} قيد التوصيل`;
                return `
                  <div class="birr-row ${idx === 0 ? 'top1' : ''}">
                    <div class="birr-medal">${medals[idx] || (idx + 1)}</div>
                    <div style="flex:1;min-width:0;">
                      <div class="row-between">
                        <strong class="text-sm" style="color:var(--se-navy-900);">${DarState.esc(DarState.displayName(item.name))}</strong>
                        <div style="display:flex;gap:5px;align-items:center;">
                          <span class="badge ${idx === 0 ? 'badge-royal' : 'badge-navy'}" style="font-size:10.5px;">${badgeTxt}</span>
                          ${item.done > 0 && item.active > 0 ? `<span class="badge badge-info" style="font-size:10px;">+${item.active} جاري</span>` : ''}
                        </div>
                      </div>
                      <div class="birr-bar-bg"><div class="birr-bar-fill" style="width:${pct}%;"></div></div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
            ${ranked.length > 3 ? `
              <button type="button" class="board-expand-btn" onclick="DarViews.DarHub.toggleBirrExpand()">
                <span>${birrExpanded ? 'إخفاء القائمة ▴' : `عرض باقي الترتيب (+${birrRem}) ▾`}</span>
              </button>
            ` : ''}
          `;
        })()}
      </section>
    `;
  }

  let birrExpanded = false;
  function toggleBirrExpand() {
    birrExpanded = !birrExpanded;
    render();
  }

  function renderMomRequests() {
    const reqs = (DarState.state.data.momRequests || []).map(DarState.parseMomRequest);
    const activeLight = reqs.filter(r => r.status !== 'تم التنفيذ' && r.kind !== 'قطة' && !r.hasQatta);
    const activeQatta = reqs.filter(r => r.status !== 'تم التنفيذ' && (r.kind === 'قطة' || r.hasQatta));
    const doneReqs = reqs.filter(r => r.status === 'تم التنفيذ');
    const canCreate = DarState.canCreateMomRequest();

    return `
      <!-- بطاقة الوالدة حفظها الله -->
      <div class="hero-wallet" style="padding:18px 18px 20px;">
        <p style="margin:0 0 4px;font-size:12px;color:#B3F5FF;font-weight:700;">ركن البرّ وخدمة الوالدة حفظها الله</p>
        <h2 style="margin:0 0 6px;font-size:19px;font-weight:700;">طلبات الوالدة (سَرَّة) 👑</h2>
        ${canCreate ? `
          <p style="margin:0 0 14px;font-size:12.5px;color:rgba(255,255,255,0.88);line-height:1.6;">
            اضغطي الزر الأبيض وتكلمي بصوتك — ويُقفل الطلب فقط من الوالدة أو بسّام عند وصوله
          </p>
          <button class="btn btn-block" style="background:#FFFFFF;color:var(--se-navy-900);padding:16px;font-size:16px;border-radius:16px;" onclick="DarViews.DarHub.openNewMomRequestSheet()">
            ${DarIcons.get('mic', 22)}
            <span>اضغطي هنا وتكلمي بطلبك 🎙️</span>
          </button>
        ` : `
          <p style="margin:0;font-size:12.5px;color:rgba(255,255,255,0.88);line-height:1.6;">
            هنا تظهر طلبات الوالدة حفظها الله — سارع بخدمتها بالضغط على «أبشر.. عليّ» 💛
          </p>
        `}
      </div>

      <!-- القسم 1: الطلبات الخفيفة والسريعة (من سبق لبق) -->
      <section class="stack-sm">
        <div class="section-head" style="margin-bottom:2px;">
          <h3 class="section-title">🛍️ طلبات خفيفة («من سبق لبق»)</h3>
          <span class="badge badge-info">${activeLight.length} نشط</span>
        </div>
        ${activeLight.length
          ? activeLight.map(renderMomCard).join('')
          : `<div class="card card-compact text-xs text-muted" style="text-align:center;padding:20px;">
               لا توجد طلبات خفيفة حالياً — الله يحفظ الوالدة ويطوّل بعمرها 💛
             </div>`}
      </section>

      <!-- القسم 2: طلبات تحتاج قطة -->
      <section class="stack-sm">
        <div class="section-head" style="margin-bottom:2px;">
          <h3 class="section-title">💰 طلبات تحتاج قطة</h3>
          <span class="badge badge-gold">${activeQatta.length} نشط</span>
        </div>
        ${activeQatta.length
          ? activeQatta.map(renderMomCard).join('')
          : `<div class="card card-compact text-xs text-muted" style="text-align:center;padding:18px;">
               لا توجد طلبات تحتاج قطة حالياً
             </div>`}
      </section>

      <!-- إحصائية فرسان البرّ (الأكثر تفاعلاً في تنفيذ طلبات الوالدة) -->
      ${renderBirrStatsHtml(reqs)}

      <!-- الطلبات المنجزة -->
      ${doneReqs.length ? `
        <details class="card card-compact">
          <summary class="font-bold text-sm" style="cursor:pointer;color:var(--se-navy-900);">
            ✅ الطلبات المُنجزة سابقاً (${doneReqs.length})
          </summary>
          <div class="stack-sm" style="margin-top:12px;">
            ${doneReqs.slice(0, 30).map(renderMomCard).join('')}
          </div>
        </details>
      ` : ''}
    `;
  }

  function updateMomVoiceRecUi(rec) {
    const btn = document.getElementById('momVoiceRecBtn');
    const preview = document.getElementById('momVoiceRecPreview');
    const st = rec || DarUI.getRecordedAudio();
    if (btn) {
      btn.classList.toggle('is-recording', Boolean(st.isRecording));
      if (st.isRecording) {
        const mm = String(Math.floor((st.seconds || 0) / 60)).padStart(2, '0');
        const ss = String((st.seconds || 0) % 60).padStart(2, '0');
        btn.innerHTML = `<span class="mom-rec-emoji">⏹️</span><span class="mom-rec-main">اضغطي هنا إذا خلّصتي</span><span class="mom-rec-timer">${mm}:${ss}</span>`;
      } else if (st.file) {
        btn.innerHTML = `<span class="mom-rec-emoji">🔄</span><span class="mom-rec-main">أعيدي التسجيل إذا حبيتِ</span>`;
      } else {
        btn.innerHTML = `<span class="mom-rec-emoji">🎙️</span><span class="mom-rec-main">اضغطي هنا وتكلمي بصوتكِ</span>`;
      }
    }
    if (preview) {
      if (st.url && !st.isRecording) {
        const secs = Math.max(1, Number(st.seconds || 1));
        preview.innerHTML = `
          <div class="mom-rec-done-box">
            <div class="mom-rec-done-title">✅ تم تسجيل صوتكِ بنجاح (${secs} ثانية) — جاهز للإرسال 💛</div>
            <audio class="feed-audio" src="${st.url}" controls playsinline></audio>
          </div>
        `;
        preview.classList.remove('hidden');
      } else {
        preview.innerHTML = '';
        preview.classList.add('hidden');
      }
    }
  }

  function toggleMomVoiceRec() {
    DarUI.toggleAudioRecorder(updateMomVoiceRecUi);
  }

  function renderMomSimpleVoiceForm({ onsubmitFn, textPlaceholder, submitLabel, inputId = 'momReqTitle' }) {
    return `
      <form onsubmit="${onsubmitFn}" class="stack-md">
        <button type="button" id="momVoiceRecBtn" class="mom-rec-hero-btn" onclick="DarViews.DarHub.toggleMomVoiceRec()">
          <span class="mom-rec-emoji">🎙️</span>
          <span class="mom-rec-main">اضغطي هنا وتكلمي بصوتكِ</span>
        </button>

        <div id="momVoiceRecPreview" class="hidden"></div>

        <div class="field">
          <label class="field-label" style="font-size:18px;color:#001233;font-weight:800;">أو اكتبي هنا (اختياري):</label>
          <textarea id="${inputId}" class="textarea" style="font-size:21px;min-height:84px;line-height:1.55;color:#001233;border-width:2px;" placeholder="${textPlaceholder}"></textarea>
        </div>

        <button type="submit" id="momVoiceSubmitBtn" class="btn btn-success btn-block" style="padding:20px;font-size:22px;font-weight:800;border-radius:18px;min-height:66px;">
          ${submitLabel}
        </button>
      </form>
    `;
  }

  function openNewMomRequestSheet() {
    if (!DarState.canCreateMomRequest()) {
      DarUI.toast('إضافة طلبات الوالدة مخصصة للوالدة (سَرَّة) والأدمن فقط');
      return;
    }
    const isMomView = DarState.isMomViewMode ? DarState.isMomViewMode() : DarState.isMomAccount();
    momDraftKind = 'خفيف';
    momDraftHours = 24;
    momCustomMode = false;
    DarUI.resetAudioRecorder();

    // Ultra-simple 2-Step Voice Request for Mom (NO Qatta / NO Duration clutter!)
    if (isMomView) {
      DarUI.openSheet({
        title: '🎙️ اطلبي اللي تبغينه يا أمي 💛',
        subtitle: 'اضغطي الزر الأزرق وتكلمي، ثم اضغطي الأخضر للإرسال',
        html: renderMomSimpleVoiceForm({
          onsubmitFn: 'DarViews.DarHub.submitMomRequest(event)',
          textPlaceholder: 'مثال: مناديل وعصير برتقال...',
          submitLabel: '✅ أرسلي الآن للعيال',
          inputId: 'momReqTitle'
        })
      });
      return;
    }

    // Full Admin / Staff Request Sheet (with Kind + Duration controls)
    DarUI.openSheet({
      title: 'طلب جديد للوالدة حفظها الله',
      subtitle: 'حدّد تفاصيل الطلب ونوعه والمهلة الزمنية',
      html: `
        <form onsubmit="DarViews.DarHub.submitMomRequest(event)" class="stack-md">
          <button type="button" id="momVoiceHeroBtn" onclick="DarUI.toggleSpeech('momReqTitle','momVoiceHeroBtn')" class="mom-hero-mic-btn">
            ${DarIcons.get('mic', 24)}
            <span>إملاء سريع بالصوت 🎙️</span>
          </button>

          <div class="field">
            <label class="field-label" style="font-size:14px;">إيش الطلب؟ (بالصوت أو بالكتابة)</label>
            <textarea id="momReqTitle" class="textarea" required style="font-size:18px;min-height:92px;line-height:1.6;" placeholder="مثال: مناديل وعصير برتقال، أو مشتهية حلى..."></textarea>
          </div>

          <div class="field">
            <label class="field-label" style="font-size:13.5px;">نوع الطلب</label>
            <div class="mom-kind-grid">
              <button type="button" id="momKindLight" class="mom-kind-card active" onclick="DarViews.DarHub.selectMomKind('خفيف')">
                <span style="font-size:24px;">🛍️</span>
                <strong style="font-size:14px;color:var(--se-navy-900);">طلب خفيف وسريع</strong>
                <span class="text-xs text-muted">من سبق لبق</span>
              </button>
              <button type="button" id="momKindQatta" class="mom-kind-card" onclick="DarViews.DarHub.selectMomKind('قطة')">
                <span style="font-size:24px;">💰</span>
                <strong style="font-size:14px;color:var(--se-navy-900);">يحتاج قطة</strong>
                <span class="text-xs text-muted">يفتح لها بسّام قطة</span>
              </button>
            </div>
          </div>

          <div id="momDurationSection" class="field">
            <label class="field-label" style="font-size:13px;">
              <span>متى تحتاجينه؟</span>
              <span class="text-xs text-muted">الافتراضي: يوم واحد</span>
            </label>
            <div class="duration-chip-grid" id="momDurationChips">
              <button type="button" class="duration-chip active" data-hrs="24" onclick="DarViews.DarHub.selectMomDuration(24)">يوم واحد (عادي)</button>
              <button type="button" class="duration-chip" data-hrs="3" onclick="DarViews.DarHub.selectMomDuration(3)">3 ساعات (مستعجل)</button>
              <button type="button" class="duration-chip" data-hrs="6" onclick="DarViews.DarHub.selectMomDuration(6)">6 ساعات</button>
              <button type="button" class="duration-chip" data-hrs="48" onclick="DarViews.DarHub.selectMomDuration(48)">يومين</button>
              <button type="button" class="duration-chip" data-hrs="72" onclick="DarViews.DarHub.selectMomDuration(72)">3 أيام</button>
              <button type="button" class="duration-chip" data-hrs="custom" onclick="DarViews.DarHub.selectMomDuration('custom')">وقت آخر...</button>
            </div>
            <div id="momCustomDurRow" class="grid-2 hidden" style="margin-top:8px;">
              <input id="momCustomVal" class="input" type="number" min="1" max="30" value="4" placeholder="العدد" />
              <select id="momCustomUnit" class="select">
                <option value="hours">ساعات</option>
                <option value="days">أيام</option>
              </select>
            </div>
            <p class="text-xs text-muted" style="margin:4px 0 0;">إذا عدّت المدة ولم يصل الطلب، ينفتح تلقائياً لباقي العائلة مع إشعار فوري.</p>
          </div>

          <button type="submit" id="momVoiceSubmitBtn" class="btn btn-success btn-block" style="padding:16px;font-size:16.5px;border-radius:18px;">
            إرسال الطلب الآن ✓
          </button>
        </form>
      `
    });
  }

  function selectMomKind(kind) {
    momDraftKind = kind === 'قطة' ? 'قطة' : 'خفيف';
    document.getElementById('momKindLight')?.classList.toggle('active', momDraftKind === 'خفيف');
    document.getElementById('momKindQatta')?.classList.toggle('active', momDraftKind === 'قطة');
    const durSec = document.getElementById('momDurationSection');
    if (durSec) durSec.classList.toggle('hidden', momDraftKind === 'قطة');
  }

  function selectMomDuration(val) {
    momCustomMode = val === 'custom';
    if (!momCustomMode) momDraftHours = Number(val) || 24;
    document.querySelectorAll('#momDurationChips .duration-chip').forEach(btn => {
      btn.classList.toggle('active', String(btn.getAttribute('data-hrs')) === String(val));
    });
    const customRow = document.getElementById('momCustomDurRow');
    if (customRow) customRow.classList.toggle('hidden', !momCustomMode);
  }

  async function submitMomRequest(e) {
    e.preventDefault();
    const rec = DarUI.getRecordedAudio();
    if (rec.isRecording) {
      DarUI.toast('اضغطي أولاً «اضغطي هنا إذا خلّصتي» لإيقاف التسجيل ثم أرسلي 🎙️');
      return;
    }
    const rawTitle = (document.getElementById('momReqTitle')?.value || '').trim();
    if (!rawTitle && !rec.file) {
      DarUI.toast('سجّلي طلبكِ بالصوت أو اكتبيه أولاً يا أمي 💛');
      return;
    }
    const title = rawTitle || 'طلب صوتي من الوالدة سَرَّة 🎙️';

    let durationHours = momDraftHours;
    if (momDraftKind === 'خفيف' && momCustomMode) {
      const n = Math.max(1, parseInt(document.getElementById('momCustomVal')?.value || '1', 10) || 1);
      const unit = document.getElementById('momCustomUnit')?.value || 'hours';
      durationHours = unit === 'days' ? n * 24 : n;
    }

    const btn = document.getElementById('momVoiceSubmitBtn');
    if (btn) { btn.disabled = true; btn.textContent = rec.file ? 'جاري رفع صوتكِ وإرسال الطلب...' : 'جاري الإرسال...'; }
    try {
      await DarAPI.addMomRequest({
        title,
        details: '',
        kind: momDraftKind,
        durationHours,
        audioFile: rec.file || null,
        audioDuration: rec.seconds || 0
      });
      DarUI.closeSheet();
      DarUI.playSound('correct');
      DarUI.toast('أبشري يا أمي! تم إرسال طلبكِ وإشعار العائلة 💛');
      await DarApp.refreshData(false);
    } catch (err) {
      DarUI.toast(err.message || 'تعذر إرسال الطلب، حاولي مرة أخرى');
      if (btn) { btn.disabled = false; btn.textContent = '✅ أرسلي الآن للعيال'; }
    }
  }

  function revokeMomShareVideoUrl() {
    if (pickedMomShareVideoUrl) {
      try { URL.revokeObjectURL(pickedMomShareVideoUrl); } catch (e) {}
      pickedMomShareVideoUrl = '';
    }
  }

  async function onPickMomSharePhoto(input) {
    const file = input && input.files && input.files[0];
    if (!file) return;
    const isVideo = Boolean(
      (file.type && file.type.startsWith('video/')) ||
      /\.(mp4|mov|m4v|webm|3gp|mkv)$/i.test(file.name || '')
    );
    const wrap = document.getElementById('momSharePhotoPreview');

    if (isVideo) {
      if (file.size > MAX_VIDEO_BYTES) {
        if (input) input.value = '';
        DarUI.toast('الفيديو كبير شوي يا أمي، اختاري مقطع أصغر من 20 ميجا 🎬');
        return;
      }
      revokeMomShareVideoUrl();
      pickedMomShareImg = '';
      pickedMomShareVideoFile = file;
      pickedMomShareVideoUrl = URL.createObjectURL(file);
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
      if (wrap) {
        wrap.innerHTML = `
          <div class="mom-photo-preview-box">
            <video src="${pickedMomShareVideoUrl}" controls playsinline preload="metadata" style="width:100%;max-height:260px;border-radius:14px;background:#000;"></video>
            <div style="font-size:15px;font-weight:800;color:#065F46;text-align:center;">✅ الفيديو جاهز (${sizeMb} ميجا)! تقدرين ترسلينه الآن أو تضيفين كلام أو صوتكِ عليه 🎬💛</div>
            <button type="button" class="btn btn-danger-soft btn-block btn-sm" onclick="DarViews.DarHub.clearMomSharePhoto()">
              ✕ إزالة الفيديو واختيار غيره
            </button>
          </div>
        `;
        wrap.classList.remove('hidden');
      }
      DarUI.playSound('point');
      DarUI.toast('✅ تم تجهيز الفيديو يا أمي — اضغطي أرسلي الآن 🎬💛');
      return;
    }

    try {
      DarUI.toast('جاري تجهيز الصورة...');
      revokeMomShareVideoUrl();
      pickedMomShareVideoFile = null;
      const compressed = await DarState.compressImage(file, 1100, 0.82);
      pickedMomShareImg = (compressed && compressed.dataUrl) ? compressed.dataUrl : String(compressed || '');
      if (!pickedMomShareImg.startsWith('data:image/')) {
        throw new Error('invalid image');
      }
      if (wrap) {
        wrap.innerHTML = `
          <div class="mom-photo-preview-box">
            <img src="${pickedMomShareImg}" alt="معاينة الصورة" />
            <div style="font-size:15px;font-weight:800;color:#065F46;text-align:center;">✅ الصورة جاهزة! تقدرين الآن تضغطين الزر الأزرق تحت وتضيفين صوتكِ عليها أيضاً 🎙️</div>
            <button type="button" class="btn btn-danger-soft btn-block btn-sm" onclick="DarViews.DarHub.clearMomSharePhoto()">
              ✕ إزالة الصورة واختيار غيرها
            </button>
          </div>
        `;
        wrap.classList.remove('hidden');
      }
      DarUI.playSound('point');
      DarUI.toast('✅ تم تجهيز الصورة يا أمي — تقدرين تضيفين صوتكِ عليها أو ترسلينها الآن 💛');
    } catch (err) {
      pickedMomShareImg = '';
      DarUI.toast('تعذر قراءة الصورة، جرّبي صورة أو فيديو آخر');
    }
  }

  function clearMomSharePhoto() {
    pickedMomShareImg = '';
    pickedMomShareVideoFile = null;
    revokeMomShareVideoUrl();
    const inp = document.getElementById('momSharePhotoInput');
    if (inp) inp.value = '';
    const wrap = document.getElementById('momSharePhotoPreview');
    if (wrap) { wrap.innerHTML = ''; wrap.classList.add('hidden'); }
  }

  function openMomVoiceMessageSheet() {
    DarUI.resetAudioRecorder();
    pickedMomShareImg = '';
    pickedMomShareVideoFile = null;
    revokeMomShareVideoUrl();
    DarUI.openSheet({
      title: '🎤📸🎬 أرسلي صوت أو صورة أو فيديو لعيالكِ',
      subtitle: 'تقدرين تختارين صورة أو فيديو من جوالكِ + تسجّلين صوتكِ عليها في نفس الوقت 💛',
      html: `
        <form onsubmit="DarViews.DarHub.submitMomVoiceMessage(event)" class="stack-md">
          <!-- خيار 1: اختيار صورة أو فيديو من الجوال -->
          <label class="mom-photo-pick-btn">
            <input type="file" id="momSharePhotoInput" accept="image/*,video/*" class="hidden" onchange="DarViews.DarHub.onPickMomSharePhoto(this)" />
            <span style="font-size:32px;line-height:1;">📸🎬</span>
            <span style="text-align:right;flex:1;">
              <strong style="display:block;font-size:20px;color:#78350F;">1) اختاري صورة أو فيديو من جوالكِ</strong>
              <span style="display:block;font-size:14.5px;font-weight:700;color:#92400E;margin-top:2px;">من الألبوم أو الكاميرا — صور وفيديوهات (اختياري)</span>
            </span>
          </label>

          <div id="momSharePhotoPreview" class="hidden"></div>

          <!-- خيار 2: تسجيل مقطع صوتي (يُرفق مع الصورة/الفيديو أو لحاله!) -->
          <button type="button" id="momVoiceRecBtn" class="mom-rec-hero-btn" onclick="DarViews.DarHub.toggleMomVoiceRec()">
            <span class="mom-rec-emoji">🎙️</span>
            <span class="mom-rec-main">2) سجّلي صوتكِ (مع الصورة/الفيديو أو لحاله)</span>
          </button>

          <div id="momVoiceRecPreview" class="hidden"></div>

          <!-- خيار 3: كتابة أو إملاء صوتي يتحول لنص مكتوب -->
          <div class="field">
            <div class="row-between" style="margin-bottom:6px;gap:8px;flex-wrap:wrap;">
              <label class="field-label" style="font-size:18px;color:#001233;font-weight:800;margin:0;">أو اكتبي كلام مع المشاركة (اختياري):</label>
              <button type="button" id="momDictateBtn" class="btn btn-soft btn-xs" style="border:2px solid #0066CC;color:#001F5E;font-size:15px;font-weight:800;padding:6px 12px;" onclick="DarUI.toggleSpeech('momVoiceMsgText','momDictateBtn')">
                🗣️ اكتبي بصوتكِ
              </button>
            </div>
            <textarea id="momVoiceMsgText" class="textarea" style="font-size:21px;min-height:80px;line-height:1.55;color:#001233;border-width:2px;" placeholder="مثال: صباح الخير يا عيالي، الله يحفظكم..."></textarea>
            <div id="momDictateHint" class="hidden" style="margin-top:6px;padding:10px 12px;border-radius:14px;background:#EFF6FF;border:1.5px solid #93C5FD;color:#001F5E;font-size:15px;font-weight:800;line-height:1.55;">
              💡 في الآيفون: اضغطي علامة المايك <strong>(🎙️)</strong> أسفل يمين الكيبورد وتكلمي ليكتب كلامكِ فوراً — أو اضغطي الزر الأزرق فوق لتسجيل صوتكِ الحقيقي!
            </div>
          </div>

          <button type="submit" id="momVoiceSubmitBtn" class="btn btn-success btn-block" style="padding:20px;font-size:22px;font-weight:800;border-radius:18px;min-height:66px;">
            ✅ أرسلي الآن لكل العائلة
          </button>
        </form>
      `
    });
  }

  async function submitMomVoiceMessage(e) {
    e.preventDefault();
    const rec = DarUI.getRecordedAudio();
    if (rec.isRecording) {
      DarUI.toast('اضغطي «اضغطي هنا إذا خلّصتي» أولاً لإيقاف التسجيل 🎙️');
      return;
    }
    const text = (document.getElementById('momVoiceMsgText')?.value || '').trim();
    const hasPhoto = Boolean(pickedMomShareImg);
    const hasVideo = Boolean(pickedMomShareVideoFile);
    const hasAudio = Boolean(rec.file);
    if (!hasAudio && !hasPhoto && !hasVideo && !text) {
      DarUI.toast('سجّلي صوتكِ أو اختاري صورة أو فيديو من جوالكِ أولاً يا أمي 💛');
      return;
    }
    const btn = document.getElementById('momVoiceSubmitBtn');
    if (btn) {
      btn.disabled = true;
      btn.textContent = hasVideo ? 'جاري رفع الفيديو لكل العائلة... انتظري لحظات 🎬' : 'جاري الإرسال لكل العائلة...';
    }
    try {
      const kind = hasAudio ? 'صوت الوالدة' : 'لحظات مع الوالدة';
      const fallbackTitle = hasVideo && hasAudio
        ? 'فيديو ورسالة صوتية من الوالدة سَرَّة 👑🎬'
        : hasVideo
          ? 'فيديو من الوالدة سَرَّة 👑🎬'
          : hasPhoto && hasAudio
            ? 'صورة ورسالة صوتية من الوالدة سَرَّة 👑💛'
            : hasPhoto
              ? 'صورة من الوالدة سَرَّة 👑💛'
              : 'رسالة صوتية من الوالدة سَرَّة 👑💛';

      await DarAPI.addMemory({
        kind,
        title: text ? text.slice(0, 80) : fallbackTitle,
        body: text,
        eventDate: new Date().toISOString().slice(0, 10),
        isAnnual: false,
        imageDataUrl: pickedMomShareImg || '',
        mediaFile: pickedMomShareVideoFile || null,
        audioFile: rec.file || null,
        audioDuration: rec.seconds || 0,
        majlis: 'all'
      });
      pickedMomShareImg = '';
      pickedMomShareVideoFile = null;
      revokeMomShareVideoUrl();
      DarUI.closeSheet();
      DarUI.playSound('fanfare');
      DarUI.toast(hasVideo ? '👑 تم إرسال الفيديو لجميع العائلة 🎬💛' : (hasPhoto && !hasAudio ? '👑 تم إرسال صورتكِ لجميع العائلة 💛' : '👑 تم إرسال مشاركتكِ لجميع العائلة 💛'));
      await DarApp.refreshData(false);
    } catch (err) {
      DarUI.toast(err.message || 'تعذر إرسال المشاركة');
      if (btn) { btn.disabled = false; btn.textContent = '✅ أرسلي الآن لكل العائلة'; }
    }
  }

  function openMomVoiceCommentSheet(memoryId) {
    const raw = (DarState.state.data.memories || []).find(x => String(x.id) === String(memoryId));
    if (!raw) return;
    const m = DarState.parseMemory(raw);
    DarUI.resetAudioRecorder();
    DarUI.openSheet({
      title: '🎤 علّقي بصوتكِ على هذا الخبر',
      subtitle: m.title || 'خبر عائلي',
      html: renderMomSimpleVoiceForm({
        onsubmitFn: `DarViews.DarHub.submitMomVoiceComment(event, '${DarState.esc(String(m.id))}')`,
        textPlaceholder: 'أو اكتبي دعوة قصيرة (اختياري)...',
        submitLabel: '✅ أرسلي تعليقكِ الصوتي',
        inputId: 'momVoiceCmtText'
      })
    });
  }

  async function submitMomVoiceComment(e, memoryId) {
    e.preventDefault();
    const rec = DarUI.getRecordedAudio();
    if (rec.isRecording) {
      DarUI.toast('اضغطي «اضغطي هنا إذا خلّصتي» أولاً لإيقاف التسجيل 🎙️');
      return;
    }
    const text = (document.getElementById('momVoiceCmtText')?.value || '').trim();
    if (!rec.file && !text) {
      DarUI.toast('اضغطي الزر الأزرق وسجّلي تعليقكِ بصوتكِ أولاً يا أمي 💛');
      return;
    }
    const btn = document.getElementById('momVoiceSubmitBtn');
    if (btn) { btn.disabled = true; btn.textContent = 'جاري رفع تعليقكِ الصوتي...'; }
    try {
      await DarAPI.addMemoryComment(memoryId, text, {
        audioFile: rec.file || null,
        audioDuration: rec.seconds || 0,
        isMomVoice: true
      });
      DarUI.closeSheet();
      DarUI.playSound('correct');
      DarUI.toast('👑 تم إضافة تعليقكِ الصوتي على الصورة وسيسمعه العائلة 💛');
      await DarApp.refreshData(false);
    } catch (err) {
      DarUI.toast(err.message || 'تعذر إرسال التعليق الصوتي');
      if (btn) { btn.disabled = false; btn.textContent = '✅ أرسلي تعليقكِ الصوتي'; }
    }
  }

  async function claimMomRequest(id) {
    try {
      const res = await DarAPI.claimMomRequestAtomic(id);
      if (res && res.alreadyClaimed) {
        DarUI.playSound('wrong');
        DarUI.toast('سبقك بها أحد أفراد العائلة! يعطيك العافية 🙌');
      } else {
        DarUI.playSound('correct');
        DarUI.toast('كفو! تم حجز الطلب باسمك — يُقفل عند استلام الوالدة ✓');
      }
      await DarApp.refreshData(false);
    } catch (err) {
      DarUI.toast(err.message || 'تعذر حجز الطلب');
    }
  }

  async function releaseMomRequest(id) {
    if (!confirm('هل تريد إتاحة الطلب لباقي أفراد العائلة؟')) return;
    await DarAPI.releaseMomRequest(id, false);
    DarUI.toast('تم إتاحة الطلب من جديد لباقي العائلة ✓');
    await DarApp.refreshData(false);
  }

  async function completeMomRequest(id) {
    if (!DarState.canCloseMomRequest()) {
      DarUI.toast('إقفال الطلب مخصص للوالدة أو الأدمن فقط');
      return;
    }
    const r = (DarState.state.data.momRequests || []).map(DarState.parseMomRequest).find(x => String(x.id) === String(id));
    if (r) {
      const msg = r.claimedByName
        ? `هل تأكّدين استلام «${r.title}» من ${r.claimedByName} وإقفال الطلب؟`
        : `تنبيه: لم يتكفّل أحد بطلب «${r.title}» في المنصة بعد.\nهل وصلكِ الطلب فعلاً وتريدين إقفاله؟`;
      if (!confirm(msg)) return;
    }
    try {
      await DarAPI.completeMomRequest(id);
      DarUI.celebrate();
      DarUI.toast('الله يكتب أجركم! تم تأكيد الاستلام وإقفال الطلب ✓');
      await DarApp.refreshData(false);
    } catch (err) {
      DarUI.toast(err.message || 'تعذر إقفال الطلب');
    }
  }

  function openEditMomRequestSheet(id) {
    if (!DarState.isStaff()) {
      DarUI.toast('تعديل الطلبات والسجل مخصص للأدمن والمشرفين فقط');
      return;
    }
    const r = (DarState.state.data.momRequests || []).map(DarState.parseMomRequest).find(x => String(x.id) === String(id));
    if (!r) return;

    const members = (DarState.state.data.members || []).map(m => m.name);
    if (r.claimedByName && !members.includes(r.claimedByName)) members.unshift(r.claimedByName);

    DarUI.openSheet({
      title: '✏️ تعديل طلب الوالدة / السجل',
      subtitle: 'تعديل النص والوصف والحالة ومن تكفّل بالطلب',
      html: `
        <form onsubmit="DarViews.DarHub.submitEditMomRequest(event, ${r.id})" class="stack-md">
          <div class="field">
            <label class="field-label">نص الطلب (العنوان)</label>
            <textarea id="editMomTitle" class="textarea" required style="min-height:80px;font-size:15px;line-height:1.6;">${DarState.esc(r.title)}</textarea>
          </div>

          <div class="field">
            <label class="field-label">وصف أو ملاحظات إضافية (اختياري)</label>
            <textarea id="editMomNotes" class="textarea" style="min-height:60px;font-size:13.5px;" placeholder="مثال: نوع محدد أو تفاصيل إضافية...">${DarState.esc(r.notes || '')}</textarea>
          </div>

          <div class="grid-2">
            <div class="field">
              <label class="field-label">نوع الطلب</label>
              <select id="editMomKind" class="select">
                <option value="خفيف" ${r.kind !== 'قطة' ? 'selected' : ''}>🛍️ طلب خفيف</option>
                <option value="قطة" ${r.kind === 'قطة' ? 'selected' : ''}>💰 يحتاج قطة</option>
              </select>
            </div>
            <div class="field">
              <label class="field-label">مدة المهلة</label>
              <select id="editMomHours" class="select">
                ${[3, 6, 12, 24, 48, 72].map(h => `
                  <option value="${h}" ${Number(r.durationHours || 24) === h ? 'selected' : ''}>${DarState.formatDurationLabelAr(h)}</option>
                `).join('')}
              </select>
            </div>
          </div>

          <div class="field">
            <label class="field-label">حالة الطلب</label>
            <select id="editMomStatus" class="select">
              <option value="مفتوح" ${r.status === 'مفتوح' ? 'selected' : ''}>⏳ مفتوح (إعادة فتح للجميع)</option>
              <option value="قيد التنفيذ" ${r.status === 'قيد التنفيذ' ? 'selected' : ''}>✋ قيد التنفيذ (تكفّل به عضو)</option>
              <option value="تم التنفيذ" ${r.status === 'تم التنفيذ' ? 'selected' : ''}>✅ تم التنفيذ (مُنجز ومُقفل)</option>
            </select>
          </div>

          <div class="field">
            <label class="field-label">من تكفّل بالطلب؟ (يُحسب في فرسان البرّ)</label>
            <select id="editMomClaimer" class="select">
              <option value="">— غير محدد —</option>
              ${members.map(n => `<option value="${DarState.esc(n)}" ${r.claimedByName === n ? 'selected' : ''}>${DarState.esc(n)}</option>`).join('')}
            </select>
            <p class="text-xs text-muted" style="margin:4px 0 0;">ملاحظة: اختيار الحالة «مفتوح» يمسح الحجز تلقائياً ليتاح للجميع من جديد.</p>
          </div>

          <button type="submit" class="btn btn-primary btn-block">💾 حفظ التعديلات</button>
        </form>
      `
    });
  }

  async function submitEditMomRequest(e, id) {
    e.preventDefault();
    const title = document.getElementById('editMomTitle')?.value.trim() || '';
    const notes = document.getElementById('editMomNotes')?.value.trim() || '';
    const kind = document.getElementById('editMomKind')?.value || 'خفيف';
    const durationHours = Number(document.getElementById('editMomHours')?.value || 24);
    const status = document.getElementById('editMomStatus')?.value || 'مفتوح';
    const claimedByName = document.getElementById('editMomClaimer')?.value || '';

    if (!title) { DarUI.toast('يرجى كتابة نص الطلب'); return; }
    try {
      await DarAPI.editMomRequestFull(id, { title, notes, kind, durationHours, status, claimedByName });
      DarUI.closeSheet();
      DarUI.playSound('correct');
      DarUI.toast('تم حفظ تعديلات الطلب وتحديث فرسان البرّ ✓');
      await DarApp.refreshData(false);
    } catch (err) {
      DarUI.toast(err.message || 'تعذر حفظ التعديلات');
    }
  }

  async function deleteMomRequest(id, title) {
    if (!DarState.canCreateMomRequest()) {
      DarUI.toast('إلغاء الطلب مخصص للوالدة أو الأدمن فقط');
      return;
    }
    if (!confirm(`هل أنت متأكد من إلغاء وحذف الطلب «${title}» نهائياً؟`)) return;
    try {
      await DarAPI.deleteMomRequest(id);
      DarUI.toast('تم إلغاء وحذف الطلب بنجاح ✓');
      await DarApp.refreshData(false);
    } catch (err) {
      DarUI.toast(err.message || 'تعذر حذف الطلب');
    }
  }

  let pickedMomProofImg = '';

  function openMomUpdateSheet(id) {
    const r = (DarState.state.data.momRequests || []).map(DarState.parseMomRequest).find(x => String(x.id) === String(id));
    if (!r) return;
    pickedMomProofImg = '';
    pickedMomProofVideo = null;
    const comments = Array.isArray(r.comments) ? r.comments : [];

    DarUI.openSheet({
      title: 'صورة أو فيديو وتعليقات الطلب 📸🎬',
      subtitle: r.title,
      html: `
        <div class="stack-md">
          ${comments.length === 0 ? `
            <div class="card card-compact text-xs text-muted" style="text-align:center;">
              لا توجد صور أو فيديوهات أو تعليقات بعد — أرفق صورة أو فيديو قصير للطلب أو اكتب تعليقك الجميل!
            </div>
          ` : `
            <div class="stack-sm">
              ${comments.map(c => `
                <div class="card card-compact stack-sm" style="background:var(--bg-subtle);padding:10px 12px;">
                  <div class="row-between">
                    <strong class="text-xs" style="color:var(--se-navy-900);">${DarState.esc(c.author)}</strong>
                    <span class="text-xs text-muted">${DarState.formatRelativeAr(c.at)}</span>
                  </div>
                  ${c.imageUrl ? DarState.renderMediaHtml(c.imageUrl, 'مرفق الطلب', '', 'width:100%;max-height:240px;object-fit:cover;border-radius:12px;') : ''}
                  ${c.text ? `<div class="text-sm" style="line-height:1.55;">${DarState.esc(c.text)}</div>` : ''}
                </div>
              `).join('')}
            </div>
          `}

          <form onsubmit="DarViews.DarHub.submitMomUpdate(event, ${r.id})" class="stack-sm" style="padding-top:8px;border-top:1px solid var(--border-subtle);">
            <div class="media-pick-grid">
              <button type="button" class="media-pick-btn tone-rec" onclick="DarViews.DarHub.openInlineRecorder('mom')">
                <span>🎥</span>
                <strong>تصوير فيديو</strong>
              </button>
              <label class="media-pick-btn">
                <span>📸</span>
                <strong>تصوير صورة</strong>
                <input type="file" accept="image/*" capture="environment" class="hidden" onchange="DarViews.DarHub.onPickMomProofImg(event)" />
              </label>
              <label class="media-pick-btn">
                <span>🖼️</span>
                <strong>الاستوديو</strong>
                <input type="file" accept="image/*,video/*" class="hidden" onchange="DarViews.DarHub.onPickMomProofImg(event)" />
              </label>
            </div>
            <input id="nativeVidCap_mom" type="file" accept="video/*" capture="environment" class="hidden" onchange="DarViews.DarHub.onPickMomProofImg(event)" />
            <div id="inlineRecBox_mom" class="hidden"></div>
            <div id="momProofImgLbl" class="text-xs font-bold text-muted" style="text-align:center;">اختياري — الفيديو حتى 20 م.ب (التصوير المباشر يُضغط تلقائياً)</div>
            <div id="momMediaPreview" class="hidden" style="text-align:center;"></div>
            <div style="display:flex;gap:8px;">
              <input id="momUpdateText" class="input" placeholder="اكتب تعليقك (مثلاً: بالعافية يا أمي ☕)..." />
              <button type="submit" id="momUpdateSendBtn" class="btn btn-primary btn-sm">إرسال</button>
            </div>
          </form>
        </div>
      `
    });
  }

  async function onPickMomProofImg(e) {
    const file = e && e.target && e.target.files ? e.target.files[0] : e;
    if (!file) return;
    stopInlineRecorder(true);
    const lbl = document.getElementById('momProofImgLbl');
    const prev = document.getElementById('momMediaPreview');
    if (isVideoFile(file)) {
      if (file.size > MAX_VIDEO_BYTES) {
        pickedMomProofVideo = null;
        if (lbl) lbl.textContent = '⚠️ الفيديو أكبر من 20 م.ب — صوّر من داخل المنصة ليُضغط تلقائياً';
        if (prev) { prev.innerHTML = ''; prev.classList.add('hidden'); }
        DarUI.toast('حجم الفيديو أكبر من 20 ميقابايت — استخدم «تصوير فيديو» داخل المنصة للضغط التلقائي');
        return;
      }
      pickedMomProofImg = '';
      pickedMomProofVideo = file;
      const mb = (file.size / (1024 * 1024)).toFixed(1);
      if (lbl) lbl.textContent = `🎬 تم تجهيز الفيديو (${mb} م.ب) — يمكنك مشاهدته بالأسفل قبل الإرسال ✓`;
      renderVideoPreviewInBox(prev, file, 'mom');
      return;
    }
    pickedMomProofVideo = null;
    if (lbl) lbl.textContent = 'جاري تجهيز الصورة...';
    const { dataUrl } = await DarState.compressImage(file, 960, 0.8);
    pickedMomProofImg = dataUrl;
    if (lbl) lbl.textContent = `✓ تم تجهيز الصورة`;
    if (prev) {
      prev.innerHTML = `<img src="${dataUrl}" alt="" style="max-height:160px;max-width:100%;border-radius:12px;object-fit:cover;" />`;
      prev.classList.remove('hidden');
    }
  }

  async function submitMomUpdate(e, id) {
    e.preventDefault();
    const inp = document.getElementById('momUpdateText');
    const btn = document.getElementById('momUpdateSendBtn');
    const text = inp ? inp.value.trim() : '';
    if (!text && !pickedMomProofImg && !pickedMomProofVideo) {
      DarUI.toast('أضف صورة أو فيديو أو اكتب تعليقاً أولاً');
      return;
    }
    if (btn) btn.disabled = true;
    DarUI.toast(pickedMomProofVideo ? 'جاري رفع الفيديو وإرسال التعليق... ⏳' : pickedMomProofImg ? 'جاري رفع الصورة وإرسال التعليق...' : 'جاري إرسال التعليق...');
    try {
      await DarAPI.addMomRequestUpdate(id, { text, imageDataUrl: pickedMomProofImg, mediaFile: pickedMomProofVideo });
      pickedMomProofImg = '';
      pickedMomProofVideo = null;
      DarUI.playSound('correct');
      await DarApp.refreshData(false);
      openMomUpdateSheet(id);
      DarUI.toast('تمت الإضافة بنجاح ✓');
    } catch (err) {
      DarUI.toast(err.message || 'تعذر الإرسال');
      if (btn) btn.disabled = false;
    }
  }

  function shareMomRequestWhatsapp(id) {
    const r = (DarState.state.data.momRequests || []).map(DarState.parseMomRequest).find(x => String(x.id) === String(id));
    if (!r) return;
    const statusLine = r.claimedByName
      ? `تكفّل به حالياً: ${r.claimedByName}`
      : r.kind === 'قطة'
        ? 'طلب يحتاج قطة'
        : `من سبق لبق (المهلة: ${DarState.formatDurationLabelAr(r.durationHours)})`;
    const msg = `💛 طلب جديد للوالدة حفظها الله في دار سَرَّة:\n«${r.title}»\n${statusLine}\n\nللتفاصيل والرد:\n${window.DAR_CONFIG.APP_URL}`;
    DarUI.openWhatsappShare(msg);
  }

  // ================= 2. المجالس والأخبار (ساحة الدار العام + مجلس الرجال + مجلس البنات والسيدات) =================
  let activeMajlisTab = ''; // '' -> auto-resolve to 'all' (or user's selected accessible Majlis)

  function getAccessibleMajlisTabs() {
    const tabs = [{ id: 'all', label: '🌿 ساحة الدار', short: '🌿 العام', tone: 'all' }];
    if (DarState.canAccessMajlis('male')) {
      tabs.push({ id: 'male', label: '👨 مجلس الرجال', short: '👨 الرجال', tone: 'male' });
    }
    if (DarState.canAccessMajlis('female')) {
      tabs.push({ id: 'female', label: '👩 مجلس البنات', short: '👩 البنات', tone: 'female' });
    }
    return tabs;
  }

  function setMajlisTab(tabId) {
    const allowed = getAccessibleMajlisTabs().map(t => t.id);
    activeMajlisTab = allowed.includes(tabId) ? tabId : 'all';
    render();
  }

  function renderV40PreviewBannerHtml() {
    if (!DarState.isPrimaryAdmin()) return '';
    const mode = DarState.getNewsV40Mode();
    const celCnt = (DarState.getCelebrationsList ? DarState.getCelebrationsList() : []).length;
    if (mode === 'admin_only') {
      return `
        <div class="v40-preview-banner">
          <div class="row-between" style="gap:8px;flex-wrap:wrap;">
            <strong class="text-xs" style="color:#92400E;">🧪 وضع المعاينة للأدمن فقط (v41)</strong>
            <span class="badge badge-gold" style="font-size:10px;">مخفي عن الأعضاء</span>
          </div>
          <p class="text-xs" style="margin:0;color:#78350F;line-height:1.55;">
            التحديث الجديد (<strong>تاج المناسبات أعلى الرئيسية بالسحب + 6 فئات + التهاني السريعة + عدّاد زواج مازن وشوق</strong>) يظهر حالياً <strong>لك فقط يا بسام</strong> حتى تتأكد وتضبط التاريخ.
          </p>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn btn-soft btn-xs" style="background:#FFFFFF;" onclick="DarViews.DarHub.openCelebrationsManagerSheet()">📅 إدارة المناسبات (${celCnt})</button>
            <button type="button" class="btn btn-primary btn-xs" onclick="DarViews.DarHub.toggleV40PreviewMode('live')">🚀 تعميم التحديث للجميع الآن</button>
          </div>
        </div>
      `;
    }
    if (mode === 'live') {
      return `
        <div class="v40-preview-banner is-live">
          <div class="row-between" style="gap:8px;flex-wrap:wrap;">
            <strong class="text-xs" style="color:#065F46;">✅ التحديث الجديد مُعمَّم لجميع العائلة</strong>
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              <button type="button" class="btn btn-soft btn-xs" style="background:#FFFFFF;" onclick="DarViews.DarHub.openCelebrationsManagerSheet()">📅 المناسبات (${celCnt})</button>
              <button type="button" class="btn btn-soft btn-xs" style="background:#FFFFFF;" onclick="DarViews.DarHub.toggleV40PreviewMode('admin_only')">🔒 إرجاع للمعاينة فقط</button>
            </div>
          </div>
        </div>
      `;
    }
    return '';
  }

  function getCelThemeClass(theme) {
    if (theme === 'emerald') return 'cel-theme-emerald';
    if (theme === 'gold') return 'cel-theme-gold';
    return '';
  }

  function getCelFontClass(font) {
    if (font === 'amiri') return 'cel-font-amiri';
    if (font === 'kufi') return 'cel-font-kufi';
    if (font === 'modern') return 'cel-font-modern';
    return 'cel-font-ruqaa';
  }

  function getCelPortraitImgStyle(cel) {
    const posY = Math.max(0, Math.min(100, Number(cel && cel.portraitPosY !== undefined ? cel.portraitPosY : 20)));
    const zoom = Math.max(100, Math.min(170, Number(cel && cel.portraitZoom !== undefined ? cel.portraitZoom : 100)));
    const scale = (zoom / 100).toFixed(2);
    return `object-position:50% ${posY}%;transform:scale(${scale});transform-origin:50% ${posY}%;`;
  }

  function setCelSlide(idx) {
    const list = DarState.getVisibleCelebrations ? DarState.getVisibleCelebrations() : [];
    if (!list.length) return;
    activeCelSlide = ((idx % list.length) + list.length) % list.length;
    render();
    if (DarViews.Home && DarViews.Home.render) DarViews.Home.render();
  }

  function stepCelSlide(delta) {
    setCelSlide(activeCelSlide + delta);
  }

  function onCelSwipeStart(e) {
    celTouchStartX = e && e.touches && e.touches[0] ? e.touches[0].clientX : 0;
  }

  function onCelSwipeEnd(e) {
    const list = DarState.getVisibleCelebrations ? DarState.getVisibleCelebrations() : [];
    if (list.length < 2) return;
    const endX = e && e.changedTouches && e.changedTouches[0] ? e.changedTouches[0].clientX : 0;
    const dx = endX - celTouchStartX;
    if (Math.abs(dx) > 36) {
      if (dx > 0) stepCelSlide(-1);
      else stepCelSlide(1);
    }
  }

  function toggleCelNewsCollapse() {
    celCollapsedInNews = !celCollapsedInNews;
    render();
  }

  function renderCarouselNavHtml(list) {
    if (!list || list.length <= 1) return '';
    return `
      <div class="cel-carousel-nav">
        <button type="button" class="cel-nav-arrow" onclick="DarViews.DarHub.stepCelSlide(-1)">‹ السابق</button>
        <div class="cel-dots-row">
          ${list.map((_, i) => `
            <button type="button" class="cel-dot ${i === activeCelSlide ? 'active' : ''}" onclick="DarViews.DarHub.setCelSlide(${i})" aria-label="مناسبة ${i + 1}"></button>
          `).join('')}
        </div>
        <button type="button" class="cel-nav-arrow" onclick="DarViews.DarHub.stepCelSlide(1)">التالي ›</button>
      </div>
    `;
  }

  // Option (أ) — Royal Luxury Compact Countdown Card at top of Home (Admin-only while in preview)
  function renderHomeCelebrationCarouselHtml() {
    const list = DarState.getVisibleCelebrations ? DarState.getVisibleCelebrations() : [];
    if (!list.length) return '';
    if (activeCelSlide >= list.length) activeCelSlide = 0;
    const cel = list[activeCelSlide];
    const p = computeCountdownParts(cel.targetDate);
    const isPreview = cel.visibility === 'admin_only' || (DarState.getNewsV40Mode && DarState.getNewsV40Mode() === 'admin_only');
    const isAdmin = DarState.isPrimaryAdmin && DarState.isPrimaryAdmin();
    const themeCls = getCelThemeClass(cel.theme);
    const fontCls = getCelFontClass(cel.titleFont);
    const isCalFont = cel.titleFont === 'ruqaa' || cel.titleFont === 'amiri';
    const cid = DarState.esc(cel.id);
    const blessingsCount = Array.isArray(cel.blessings) ? cel.blessings.length : 0;
    const guestbookCount = Array.isArray(cel.guestbook) ? cel.guestbook.length : 0;

    ensureCelebrationTicker();

    return `
      <div class="cel-carousel-wrap">
        <div class="cel-home-royal-optA ${themeCls}" role="button" tabindex="0"
          ontouchstart="DarViews.DarHub.onCelSwipeStart(event)"
          ontouchend="DarViews.DarHub.onCelSwipeEnd(event)"
          onclick="DarViews.DarHub.openCelebrationModal('${cid}')">
          ${cel.imageUrl ? `<img src="${DarState.esc(cel.imageUrl)}" alt="" class="cel-hero-bg" loading="lazy" />` : ''}
          <div class="cel-home-royal-overlay"></div>
          <div class="cel-home-royal-body">
            <div class="cel-home-royal-top">
              <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                <span class="cel-royal-pill">${DarState.esc(cel.badge)}${list.length > 1 ? ` • ${activeCelSlide + 1}/${list.length}` : ''}</span>
                ${isPreview ? '<span class="cel-royal-pill" style="background:rgba(245,158,11,0.30);color:#FEF3C7;border-color:rgba(253,224,71,0.6);">🧪 معاينة لك فقط</span>' : ''}
              </div>
              <div style="display:flex;align-items:center;gap:5px;">
                ${isAdmin ? `<button type="button" class="cel-edit-pill" onclick="event.stopPropagation();DarViews.DarHub.openCelebrationsManagerSheet()" title="إدارة المناسبات">⚙️ إدارة</button>` : ''}
                <span class="cel-royal-cta">التهاني ${blessingsCount + guestbookCount > 0 ? `(${blessingsCount + guestbookCount})` : ''} ←</span>
              </div>
            </div>

            <div class="cel-home-royal-head">
              ${cel.portraitUrl ? `
                <div class="cel-portrait-medallion sm">
                  <img src="${DarState.esc(cel.portraitUrl)}" alt="${DarState.esc(cel.portraitLabel || cel.title)}" style="${getCelPortraitImgStyle(cel)}" />
                </div>
              ` : ''}
              <div style="min-width:0;flex:1;text-align:right;">
                <div class="cel-home-royal-title ${fontCls}" style="${isCalFont ? 'font-size:23px;' : ''}">${DarState.esc(cel.title)}</div>
                <div class="cel-home-royal-sub">
                  ${cel.dateConfirmed && cel.targetDate
                    ? `📅 ${DarState.esc(DarState.formatDateAr(cel.targetDate))}${cel.location ? ' • 📍 ' + DarState.esc(cel.location) : ''}`
                    : DarState.esc(cel.subtitle || 'بارك الله لهما وبارك عليهما وجمع بينهما في خير 💛')}
                </div>
              </div>
            </div>

            ${p.arrived ? `
              <div class="cel-royal-pill" style="justify-content:center;width:100%;font-size:13px;padding:8px 12px;">
                🎉 حان موعد الفرحة — بارك الله لهما وبارك عليهما 💍
              </div>
            ` : `
              <div class="cel-home-cd-grid" aria-label="العد التنازلي للمناسبة">
                <div class="cel-home-cd-cell">
                  <span class="cel-home-cd-num" data-cel-cd="days" data-cel-id="${cid}">${p.days}</span>
                  <span class="cel-home-cd-lbl">يوم</span>
                </div>
                <div class="cel-home-cd-cell">
                  <span class="cel-home-cd-num" data-cel-cd="hours" data-cel-id="${cid}">${String(p.hours).padStart(2, '0')}</span>
                  <span class="cel-home-cd-lbl">ساعة</span>
                </div>
                <div class="cel-home-cd-cell">
                  <span class="cel-home-cd-num" data-cel-cd="mins" data-cel-id="${cid}">${String(p.mins).padStart(2, '0')}</span>
                  <span class="cel-home-cd-lbl">دقيقة</span>
                </div>
                <div class="cel-home-cd-cell">
                  <span class="cel-home-cd-num" data-cel-cd="secs" data-cel-id="${cid}">${String(p.secs).padStart(2, '0')}</span>
                  <span class="cel-home-cd-lbl">ثانية</span>
                </div>
              </div>
            `}
          </div>
        </div>
        ${renderCarouselNavHtml(list)}
      </div>
    `;
  }

  function buildCelebrationHeroInnerHtml(cel, inModal = false, totalCount = 1) {
    const me = DarState.state.currentUser ? DarState.state.currentUser.name : '';
    const isStaff = DarState.isStaff();
    const p = computeCountdownParts(cel.targetDate);
    const blessings = Array.isArray(cel.blessings) ? cel.blessings : [];
    const guestbook = Array.isArray(cel.guestbook) ? cel.guestbook : [];
    const iBlessed = blessings.includes(me);
    const dateLabel = cel.targetDate ? DarState.formatDateAr(cel.targetDate) : '';
    const themeCls = getCelThemeClass(cel.theme);
    const fontCls = getCelFontClass(cel.titleFont);
    const isCalFont = cel.titleFont === 'ruqaa' || cel.titleFont === 'amiri';
    const cid = DarState.esc(cel.id);
    const hasPortrait = Boolean(cel.portraitUrl);
    const isSidePortrait = hasPortrait && cel.portraitStyle === 'side';
    const pImgStyle = getCelPortraitImgStyle(cel);

    const titleVisualHtml = isSidePortrait ? `
      <div class="cel-portrait-side-row">
        <div class="cel-portrait-side">
          <img src="${DarState.esc(cel.portraitUrl)}" alt="${DarState.esc(cel.portraitLabel || cel.title)}" style="${pImgStyle}" />
        </div>
        <div style="min-width:0;flex:1;">
          ${cel.portraitLabel ? `<span class="cel-mini-badge" style="margin-bottom:5px;">${DarState.esc(cel.portraitLabel)}</span>` : ''}
          <h2 class="cel-hero-title ${fontCls}" style="margin:2px 0 4px;font-size:${isCalFont ? '25px' : '21px'};text-align:right;">${DarState.esc(cel.title)}</h2>
          ${cel.subtitle ? `<p class="cel-hero-verse ${fontCls}" style="text-align:right;max-width:100%;font-size:${isCalFont ? '14px' : '12.5px'};">${DarState.esc(cel.subtitle)}</p>` : ''}
        </div>
      </div>
    ` : hasPortrait ? `
      <div class="cel-portrait-medallion">
        <img src="${DarState.esc(cel.portraitUrl)}" alt="${DarState.esc(cel.portraitLabel || cel.title)}" style="${pImgStyle}" />
        ${cel.portraitLabel ? `<span class="cel-portrait-tag">${DarState.esc(cel.portraitLabel)}</span>` : ''}
      </div>
      <h2 class="cel-hero-title ${fontCls}" style="margin-top:8px;${isCalFont ? 'font-size:29px;' : ''}">${DarState.esc(cel.title)}</h2>
      ${cel.subtitle ? `<p class="cel-hero-verse ${fontCls}" style="${isCalFont ? 'font-size:14.5px;' : ''}">${DarState.esc(cel.subtitle)}</p>` : ''}
    ` : `
      <h2 class="cel-hero-title ${fontCls}" style="${cel.imageUrl ? '' : 'margin-top:14px;'}${isCalFont ? 'font-size:30px;' : ''}">${DarState.esc(cel.title)}</h2>
      ${cel.subtitle ? `<p class="cel-hero-verse ${fontCls}" style="${isCalFont ? 'font-size:14.5px;' : ''}">${DarState.esc(cel.subtitle)}</p>` : ''}
    `;

    return `
      <section class="cel-hero-card ${themeCls}"
        ${!inModal && totalCount > 1 ? 'ontouchstart="DarViews.DarHub.onCelSwipeStart(event)" ontouchend="DarViews.DarHub.onCelSwipeEnd(event)"' : ''}>
        ${cel.imageUrl ? `<img src="${DarState.esc(cel.imageUrl)}" alt="${DarState.esc(cel.title)}" class="cel-hero-bg" />` : ''}
        <div class="cel-hero-overlay"></div>
        <div class="cel-hero-content">
          <div class="cel-hero-top">
            <span class="cel-royal-pill">${DarState.esc(cel.badge)}${!inModal && totalCount > 1 ? ` • ${activeCelSlide + 1}/${totalCount}` : ''}</span>
            <div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap;">
              ${cel.visibility === 'admin_only' ? '<span class="cel-royal-pill" style="background:rgba(245,158,11,0.3);color:#FEF3C7;">🧪 معاينة لك فقط</span>' : ''}
              ${isStaff ? `<button type="button" class="cel-edit-pill" onclick="DarViews.DarHub.openCelebrationEditorSheet('${cid}')">⚙️ تعديل</button>` : ''}
              ${isStaff ? `<button type="button" class="cel-edit-pill" onclick="DarViews.DarHub.openCelebrationsManagerSheet()">📅 المناسبات</button>` : ''}
              ${!inModal ? `<button type="button" class="cel-edit-pill" onclick="DarViews.DarHub.toggleCelNewsCollapse()">تصغير ▴</button>` : ''}
            </div>
          </div>

          ${titleVisualHtml}

          <div class="cel-meta-line">
            ${cel.dateConfirmed && dateLabel
              ? `📅 ${DarState.esc(dateLabel)}${cel.location ? ' • 📍 ' + DarState.esc(cel.location) : ''}`
              : isStaff
                ? `📅 موعد تقديري (${DarState.esc(dateLabel)}) — اضغط «تعديل» لتحديد اليوم الدقيق`
                : (cel.location ? `📍 ${DarState.esc(cel.location)}` : 'نسأل الله أن يتمم الفرحة على خير وبارك لهما 💛')}
          </div>

          ${p.arrived ? `
            <div class="cel-royal-pill" style="font-size:14px;padding:8px 18px;margin:4px 0;">
              🎉 حان موعد الفرحة — بارك الله لهما وبارك عليهما وجمع بينهما في خير 💍
            </div>
          ` : `
            <div class="cel-countdown-grid" aria-label="العد التنازلي للمناسبة">
              <div class="cel-cd-box">
                <span class="cel-cd-num" data-cel-cd="days" data-cel-id="${cid}">${p.days}</span>
                <span class="cel-cd-lbl">يوم</span>
              </div>
              <div class="cel-cd-box">
                <span class="cel-cd-num" data-cel-cd="hours" data-cel-id="${cid}">${String(p.hours).padStart(2, '0')}</span>
                <span class="cel-cd-lbl">ساعة</span>
              </div>
              <div class="cel-cd-box">
                <span class="cel-cd-num" data-cel-cd="mins" data-cel-id="${cid}">${String(p.mins).padStart(2, '0')}</span>
                <span class="cel-cd-lbl">دقيقة</span>
              </div>
              <div class="cel-cd-box">
                <span class="cel-cd-num" data-cel-cd="secs" data-cel-id="${cid}">${String(p.secs).padStart(2, '0')}</span>
                <span class="cel-cd-lbl">ثانية</span>
              </div>
            </div>
          `}

          <div class="cel-actions-row">
            <button type="button" class="cel-action-btn ${iBlessed ? 'blessed' : ''}" onclick="DarViews.DarHub.toggleCelebrationBlessing('${cid}', ${inModal ? 'true' : 'false'})">
              <span>🤲</span>
              <span>بارك الله لهما${blessings.length ? ` (${blessings.length})` : ''}</span>
            </button>
            <button type="button" class="cel-action-btn book" onclick="DarViews.DarHub.openCelebrationGuestbookSheet('${cid}')">
              <span>💌</span>
              <span>دفتر التهاني (${guestbook.length})</span>
            </button>
          </div>
        </div>
      </section>
    `;
  }

  function openCelebrationModal(celId = '') {
    const cel = DarState.getCelebrationById ? DarState.getCelebrationById(celId) : DarState.getVisibleCelebration();
    if (!cel) return;
    ensureCelebrationTicker();
    DarUI.openSheet({
      title: cel.badge || 'فرحة دار سَرَّة 💍',
      subtitle: cel.title,
      html: `
        <div class="stack-md">
          ${buildCelebrationHeroInnerHtml(cel, true, 1)}
          <div style="display:flex;gap:8px;justify-content:center;">
            <button type="button" class="btn btn-soft btn-sm" style="flex:1;" onclick="DarUI.closeSheet();DarViews.DarHub.setMajlisTab('all');DarApp.switchTab('news');">
              🌿 الذهاب لساحة الدار والأخبار
            </button>
          </div>
        </div>
      `
    });
    tickCelebrationCountdowns();
  }

  function renderCelebrationHeroHtml() {
    const list = DarState.getVisibleCelebrations ? DarState.getVisibleCelebrations() : [];
    if (!list.length) return '';
    if (activeCelSlide >= list.length) activeCelSlide = 0;
    const cel = list[activeCelSlide];
    const p = computeCountdownParts(cel.targetDate);
    const cid = DarState.esc(cel.id);

    if (celCollapsedInNews) {
      return `
        <button type="button" class="cel-collapsed-bar ${getCelThemeClass(cel.theme)}" onclick="DarViews.DarHub.toggleCelNewsCollapse()">
          <div style="display:flex;align-items:center;gap:8px;min-width:0;">
            <span class="cel-mini-badge">${DarState.esc(cel.badge)}</span>
            <strong class="text-sm" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${DarState.esc(cel.title)}</strong>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
            <span class="cel-mini-badge" data-cel-cd="days" data-cel-id="${cid}">${p.days}</span>
            <span style="font-size:11px;font-weight:800;color:#FDE68A;">يوم • توسيع ▾</span>
          </div>
        </button>
      `;
    }

    return `
      <div class="cel-carousel-wrap">
        ${buildCelebrationHeroInnerHtml(cel, false, list.length)}
        ${renderCarouselNavHtml(list)}
      </div>
    `;
  }

  async function toggleV40PreviewMode(nextMode) {
    if (!DarState.isPrimaryAdmin()) return;
    if (nextMode === 'live') {
      const list = DarState.getCelebrationsList ? DarState.getCelebrationsList() : [];
      const anyUnconfirmed = list.some(c => c.enabled && c.visibility !== 'hidden' && !c.dateConfirmed);
      const dateWarn = anyUnconfirmed
        ? '\n\nملاحظة: ما زال هناك مناسبة بتاريخ «تقديري» — تقدر تعدّله في أي وقت من «إدارة المناسبات».'
        : '';
      if (!confirm('هل تريد تعميم التحديث الجديد (تاج المناسبات أعلى الرئيسية + ساحة الدار المنضبطة بـ 6 فئات + التهاني السريعة) لجميع أفراد العائلة الآن؟' + dateWarn)) {
        return;
      }
    }
    try {
      await DarAPI.setNewsV40Mode(nextMode);
      DarUI.playSound('correct');
      DarUI.toast(nextMode === 'live'
        ? '🚀 تم تعميم التحديث الجديد وعدّاد الفرحة لجميع أفراد العائلة ✓'
        : '🔒 تم إرجاع التحديث لوضع معاينة الأدمن فقط ✓');
      await DarApp.refreshData(false);
    } catch (err) {
      DarUI.toast(err.message || 'تعذر تغيير وضع التحديث');
    }
  }

  async function toggleCelebrationBlessing(celId = '', reopenModal = false) {
    try {
      const res = await DarAPI.toggleCelebrationBlessing(celId);
      DarUI.playSound(res.added ? 'correct' : 'point');
      DarUI.toast(res.added ? '🤲 بارك الله لهما وبارك عليهما — تم تسجيل دعوتك 💛' : 'تم إلغاء الدعوة');
      render();
      if (DarViews.Home && DarViews.Home.render) DarViews.Home.render();
      if (reopenModal) openCelebrationModal(celId);
    } catch (err) {
      DarUI.toast(err.message || 'تعذر تسجيل الدعوة');
    }
  }

  function openCelebrationGuestbookSheet(celId = '') {
    const cel = DarState.getCelebrationById ? DarState.getCelebrationById(celId) : DarState.getVisibleCelebration();
    if (!cel) return;
    const me = DarState.state.currentUser ? DarState.state.currentUser.name : '';
    const isStaff = DarState.isStaff();
    const blessings = Array.isArray(cel.blessings) ? cel.blessings : [];
    const guestbook = Array.isArray(cel.guestbook) ? cel.guestbook : [];
    const cid = DarState.esc(cel.id);

    DarUI.openSheet({
      title: `💌 دفتر تهاني ${cel.title}`,
      subtitle: 'كلمات ودعوات جميلة من العائلة تبقى ذكرى غالية يوم الفرح 💛',
      html: `
        <div class="stack-md">
          ${blessings.length ? `
            <div class="card card-compact" style="background:#FFFBEB;border-color:#FDE68A;">
              <div class="text-xs font-bold" style="color:#92400E;margin-bottom:4px;">🤲 دعا بالبركة (${blessings.length}):</div>
              <div class="text-xs" style="color:#78350F;line-height:1.6;">
                ${blessings.map(n => DarState.esc(DarState.displayName(n))).join(' • ')}
              </div>
            </div>
          ` : ''}

          <form onsubmit="DarViews.DarHub.submitCelebrationWish(event, '${cid}')" class="stack-sm">
            <textarea id="celWishInput" class="textarea" required style="min-height:74px;" placeholder="اكتب دعوة أو تهنئة جميلة تبقى ذكرى غالية..."></textarea>
            <button type="submit" id="celWishSubmitBtn" class="btn btn-primary btn-block">💌 إضافة التهنئة لدفتر الفرح</button>
          </form>

          ${guestbook.length === 0 ? `
            <div class="card card-compact text-xs text-muted" style="text-align:center;padding:18px;">
              كن أول من يكتب دعوة جميلة في دفتر فرح ${DarState.esc(cel.title)} 💐
            </div>
          ` : `
            <div class="stack-sm">
              ${guestbook.map(w => `
                <div class="card card-compact" style="background:var(--bg-subtle);padding:11px 13px;">
                  <div class="row-between" style="margin-bottom:4px;gap:8px;">
                    <strong class="text-xs" style="color:var(--se-navy-900);">💛 ${DarState.esc(DarState.displayName(w.author))}</strong>
                    <div style="display:flex;align-items:center;gap:6px;">
                      <span class="text-xs text-muted">${DarState.formatRelativeAr(w.at)}</span>
                      ${(isStaff || w.author === me) ? `<button type="button" class="btn btn-danger-soft btn-xs" style="padding:2px 6px;font-size:10px;" onclick="DarViews.DarHub.deleteCelebrationWish('${DarState.esc(w.id)}', '${cid}')">✕</button>` : ''}
                    </div>
                  </div>
                  <div class="text-sm" style="line-height:1.6;">${DarState.esc(w.text)}</div>
                </div>
              `).join('')}
            </div>
          `}
        </div>
      `
    });
  }

  async function submitCelebrationWish(e, celId = '') {
    e.preventDefault();
    const inp = document.getElementById('celWishInput');
    const btn = document.getElementById('celWishSubmitBtn');
    const txt = inp ? inp.value.trim() : '';
    if (!txt) return;
    if (btn) btn.disabled = true;
    try {
      await DarAPI.addCelebrationWish(txt, celId);
      DarUI.celebrate();
      DarUI.toast('💌 تمت إضافة تهنئتك إلى دفتر الفرح بنجاح ✓');
      render();
      openCelebrationGuestbookSheet(celId);
    } catch (err) {
      DarUI.toast(err.message || 'تعذر حفظ التهنئة');
      if (btn) btn.disabled = false;
    }
  }

  async function deleteCelebrationWish(wishId, celId = '') {
    if (!confirm('هل تريد حذف هذه التهنئة من الدفتر؟')) return;
    try {
      await DarAPI.deleteCelebrationWish(wishId, celId);
      DarUI.toast('تم حذف التهنئة ✓');
      render();
      openCelebrationGuestbookSheet(celId);
    } catch (err) {
      DarUI.toast(err.message || 'تعذر الحذف');
    }
  }

  function openCelebrationsManagerSheet() {
    if (!DarState.isStaff()) return;
    const list = DarState.getCelebrationsList ? DarState.getCelebrationsList() : [];
    const visLbl = v => v === 'all' ? '🌍 للجميع' : v === 'hidden' ? '🙈 مخفية' : '🧪 معاينة للأدمن';

    DarUI.openSheet({
      title: `📅 إدارة مناسبات وعدّادات الدار (${list.length})`,
      subtitle: 'عند إضافة أكثر من مناسبة تظهر تلقائياً كبطاقة قابلة للسحب (Carousel) أعلى الرئيسية',
      html: `
        <div class="stack-md">
          <button type="button" class="btn btn-primary btn-block" onclick="DarViews.DarHub.openCelebrationEditorSheet('__new__')">
            ➕ إضافة مناسبة جديدة بعدّاد
          </button>

          ${list.length === 0 ? `
            <div class="card card-compact text-xs text-muted" style="text-align:center;padding:20px;">
              لا توجد مناسبات حالياً — أضف أول مناسبة عائلية من الزر أعلاه 💍
            </div>
          ` : `
            <div class="stack-sm">
              ${list.map(c => {
                const p = computeCountdownParts(c.targetDate);
                const cid = DarState.esc(c.id);
                return `
                  <div class="card card-compact stack-sm">
                    <div class="row-between" style="gap:8px;align-items:flex-start;">
                      <div style="min-width:0;">
                        <div class="text-xs font-bold" style="color:var(--se-blue-600);">${DarState.esc(c.badge)}</div>
                        <div class="font-bold text-sm" style="color:var(--se-navy-900);margin-top:2px;">${DarState.esc(c.title)}</div>
                        <div class="text-xs text-muted" style="margin-top:2px;">
                          📅 ${DarState.formatDateAr(c.targetDate)} • ${p.arrived ? 'حان الموعد 🎉' : `باقي ${p.days} يوم`} • ${visLbl(c.visibility)}
                        </div>
                      </div>
                      <span class="badge badge-gold" style="flex-shrink:0;">💌 ${(c.guestbook || []).length}</span>
                    </div>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                      <button type="button" class="btn btn-soft btn-xs" style="flex:1;" onclick="DarViews.DarHub.openCelebrationEditorSheet('${cid}')">⚙️ تعديل التاريخ والصورة</button>
                      <button type="button" class="btn btn-danger-soft btn-xs" onclick="DarViews.DarHub.confirmDeleteCelebration('${cid}', ${JSON.stringify(c.title).replace(/"/g, '&quot;')})">🗑️ حذف</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>
      `
    });
  }

  async function confirmDeleteCelebration(celId, title) {
    if (!DarState.isStaff()) return;
    if (!confirm(`هل أنت متأكد من حذف مناسبة «${title}» ودفتر تهانيها نهائياً؟`)) return;
    try {
      await DarAPI.deleteCelebrationItem(celId);
      activeCelSlide = 0;
      DarUI.toast('🗑️ تم حذف المناسبة بنجاح ✓');
      await DarApp.refreshData(false);
      openCelebrationsManagerSheet();
    } catch (err) {
      DarUI.toast(err.message || 'تعذر الحذف');
    }
  }

  function toDatetimeLocalValue(isoStr) {
    try {
      const d = new Date(isoStr);
      if (Number.isNaN(d.getTime())) return '2027-07-26T20:00';
      const pad = n => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    } catch (e) {
      return '2027-07-26T20:00';
    }
  }

  function openCelebrationEditorSheet(celId = '') {
    if (!DarState.isStaff()) return;
    const isNew = celId === '__new__';
    const cel = isNew
      ? {
          id: '__new__',
          visibility: DarState.getNewsV40Mode() === 'live' ? 'all' : 'admin_only',
          theme: 'emerald',
          badge: 'مناسبة عائلية ✨',
          title: '',
          subtitle: '',
          targetDate: new Date(Date.now() + 45 * 86400000).toISOString(),
          dateConfirmed: true,
          location: '',
          imageUrl: ''
        }
      : DarState.getCelebrationConfig(celId);

    pickedCelImgDataUrl = '';
    pickedCelPortraitDataUrl = '';
    const cid = DarState.esc(isNew ? '__new__' : cel.id);
    const curFont = cel.titleFont || 'ruqaa';
    const curPosY = Number(cel.portraitPosY ?? 20);
    const curZoom = Number(cel.portraitZoom ?? 100);

    DarUI.openSheet({
      title: isNew ? '➕ إضافة مناسبة جديدة بعدّاد' : '⚙️ استوديو تعديل بطاقة المناسبة',
      subtitle: 'عدّل الكلام، الخط العربي، وصورة العريس وشوف النتيجة مباشرة فوق قبل الحفظ',
      html: `
        <form onsubmit="DarViews.DarHub.submitCelebrationConfig(event, '${cid}')" class="stack-md">
          <!-- معاينة حية فورية للبطاقة قبل الحفظ -->
          <div id="celEdLivePreview"></div>

          <div class="field">
            <label class="field-label">عنوان المناسبة (تقدر تعدّله بأي عبارة تحبها)</label>
            <input id="celEdTitle" class="input" required value="${DarState.esc(cel.title)}" oninput="DarViews.DarHub.refreshCelEditorPreview()" placeholder="مثال: مازن 💍 شوق / ليلة عمر مازن وشوق" />
          </div>

          <div class="grid-2">
            <div class="field">
              <label class="field-label">نوع الخط العربي</label>
              <select id="celEdFont" class="select" onchange="DarViews.DarHub.refreshCelEditorPreview()">
                <option value="ruqaa" ${curFont === 'ruqaa' ? 'selected' : ''}>✒️ خط الرقعة الملكي</option>
                <option value="amiri" ${curFont === 'amiri' ? 'selected' : ''}>📜 الخط الأميري الكلاسيكي</option>
                <option value="kufi" ${curFont === 'kufi' ? 'selected' : ''}>🕌 الخط الكوفي الأنيق</option>
                <option value="modern" ${curFont === 'modern' ? 'selected' : ''}>✨ خط دار سَرَّة الحديث</option>
              </select>
            </div>
            <div class="field">
              <label class="field-label">لون البطاقة</label>
              <select id="celEdTheme" class="select" onchange="DarViews.DarHub.refreshCelEditorPreview()">
                <option value="royal" ${cel.theme === 'royal' ? 'selected' : ''}>👑 كحلي ملكي وذهبي</option>
                <option value="emerald" ${cel.theme === 'emerald' ? 'selected' : ''}>🌙 زمردي فاخر (عيد/رمضان)</option>
                <option value="gold" ${cel.theme === 'gold' ? 'selected' : ''}>✨ ذهبي دافئ</option>
              </select>
            </div>
          </div>

          <div class="grid-2">
            <div class="field">
              <label class="field-label">الشارة العلوية</label>
              <input id="celEdBadge" class="input" value="${DarState.esc(cel.badge)}" oninput="DarViews.DarHub.refreshCelEditorPreview()" placeholder="فرحة دار سَرَّة المنتظرة ✨" />
            </div>
            <div class="field">
              <label class="field-label">المدينة / القاعة (اختياري)</label>
              <input id="celEdLoc" class="input" value="${DarState.esc(cel.location || '')}" placeholder="مثال: الرياض" />
            </div>
          </div>

          <div class="field">
            <label class="field-label">الآية أو العبارة أسفل العنوان (اختياري)</label>
            <input id="celEdSub" class="input" value="${DarState.esc(cel.subtitle || '')}" oninput="DarViews.DarHub.refreshCelEditorPreview()" placeholder="مثال: نعدّ الأيام لليلة العمر..." />
          </div>

          <div class="grid-2">
            <div class="field">
              <label class="field-label">تاريخ ووقت المناسبة</label>
              <input id="celEdDate" class="input" type="datetime-local" required value="${toDatetimeLocalValue(cel.targetDate)}" onchange="DarViews.DarHub.refreshCelEditorPreview()" />
            </div>
            <div class="field">
              <label class="field-label">من يشاهد البطاقة؟</label>
              <select id="celEdVis" class="select">
                <option value="admin_only" ${cel.visibility === 'admin_only' ? 'selected' : ''}>🧪 للأدمن (بسام) فقط</option>
                <option value="all" ${cel.visibility === 'all' ? 'selected' : ''}>🌍 لجميع العائلة</option>
                <option value="hidden" ${cel.visibility === 'hidden' ? 'selected' : ''}>🙈 مخفية مؤقتاً</option>
              </select>
            </div>
          </div>

          <label style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;cursor:pointer;">
            <input id="celEdConfirmed" type="checkbox" style="width:18px;height:18px;" ${cel.dateConfirmed ? 'checked' : ''} />
            <span>التاريخ مؤكد رسمياً (يُظهر التاريخ بوضوح تحت العنوان)</span>
          </label>

          <!-- خيار صورة العريس / الشخصية بإطار ذهبي أنيق مع ضبط التموضع والتكبير -->
          <div class="card card-compact stack-sm" style="background:#FFFDF5;border-color:#FDE68A;">
            <label class="field-label" style="margin:0;color:#92400E;">👑 صورة العريس / صاحب المناسبة (اختياري)</label>
            <div style="display:flex;align-items:center;gap:12px;">
              <div class="cel-portrait-medallion sm" style="width:56px;height:56px;flex-shrink:0;">
                <img id="celEdPortraitPreview" src="${DarState.esc(cel.portraitUrl || '')}" alt="" class="${cel.portraitUrl ? '' : 'hidden'}" />
                <div id="celEdPortraitPlaceholder" class="${cel.portraitUrl ? 'hidden' : ''}" style="width:100%;height:100%;border-radius:50%;background:#001B4E;display:flex;align-items:center;justify-content:center;font-size:20px;">🤵</div>
              </div>
              <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:6px;">
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <label class="btn btn-primary btn-xs" style="cursor:pointer;flex:1;">
                    📸 رفع صورة العريس
                    <input type="file" accept="image/*" class="hidden" onchange="DarViews.DarHub.onPickCelPortrait(event)" />
                  </label>
                  <button type="button" class="btn btn-danger-soft btn-xs" onclick="DarViews.DarHub.clearCelPortrait()">إزالة</button>
                </div>
                <span class="text-xs text-muted">إذا تركتها فاضية تظهر البطاقة الملكية الصافية بدون صورة</span>
              </div>
            </div>
            <div class="grid-2">
              <div class="field" style="margin:0;">
                <label class="field-label" style="font-size:11.5px;">شكل الإطار الذهبي</label>
                <select id="celEdPortraitStyle" class="select" onchange="DarViews.DarHub.refreshCelEditorPreview()">
                  <option value="medallion" ${(cel.portraitStyle || 'medallion') === 'medallion' ? 'selected' : ''}>👑 ميدالية دائرية بالمنتصف</option>
                  <option value="side" ${cel.portraitStyle === 'side' ? 'selected' : ''}>🖼️ إطار جانبي أنيق</option>
                </select>
              </div>
              <div class="field" style="margin:0;">
                <label class="field-label" style="font-size:11.5px;">الوسم تحت الصورة (اختياري)</label>
                <input id="celEdPortraitLabel" class="input" value="${DarState.esc(cel.portraitLabel || '')}" oninput="DarViews.DarHub.refreshCelEditorPreview()" placeholder="مثال: 👑 العريس مازن" />
              </div>
            </div>
            <div class="grid-2" style="padding-top:4px;">
              <div class="field" style="margin:0;">
                <label class="field-label" style="font-size:11px;">تحريك الوجه لأعلى/أسفل: <strong id="celEdPosLbl">${curPosY}%</strong></label>
                <input id="celEdPortraitPosY" type="range" min="0" max="100" value="${curPosY}" oninput="DarViews.DarHub.refreshCelEditorPreview()" style="width:100%;accent-color:#D97706;" />
              </div>
              <div class="field" style="margin:0;">
                <label class="field-label" style="font-size:11px;">تقريب / تكبير: <strong id="celEdZoomLbl">${curZoom}%</strong></label>
                <input id="celEdPortraitZoom" type="range" min="100" max="170" value="${curZoom}" oninput="DarViews.DarHub.refreshCelEditorPreview()" style="width:100%;accent-color:#D97706;" />
              </div>
            </div>
            <input id="celEdPortraitClearFlag" type="hidden" value="0" />
            <input id="celEdOrigPortrait" type="hidden" value="${DarState.esc(cel.portraitUrl || '')}" />
          </div>

          <div class="stack-sm">
            <label class="field-label" style="margin:0;">صورة خلفية البطاقة (اختياري)</label>
            <div id="celEdPreviewWrap" style="border-radius:14px;overflow:hidden;border:1.5px solid var(--border-subtle);position:relative;height:90px;background:#001B4E;display:flex;align-items:center;justify-content:center;color:#FDE68A;font-size:12px;font-weight:700;">
              ${cel.imageUrl
                ? `<img id="celEdPreviewImg" src="${DarState.esc(cel.imageUrl)}" alt="" style="width:100%;height:100%;object-fit:cover;" />`
                : `<img id="celEdPreviewImg" src="" alt="" class="hidden" style="width:100%;height:100%;object-fit:cover;" /><span id="celEdNoImgLbl">خلفية ملكية متدرجة بدون صورة</span>`}
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <label class="btn btn-soft btn-xs" style="cursor:pointer;flex:1;">
                🖼️ رفع صورة خلفية
                <input type="file" accept="image/*" class="hidden" onchange="DarViews.DarHub.onPickCelImg(event)" />
              </label>
              <button type="button" class="btn btn-soft btn-xs" onclick="DarViews.DarHub.resetCelDefaultImg('royal')">💍 لوحة الدبلتين</button>
              <button type="button" class="btn btn-soft btn-xs" onclick="DarViews.DarHub.resetCelDefaultImg('none')">بدون صورة</button>
            </div>
            <input id="celEdResetFlag" type="hidden" value="0" />
            <input id="celEdOrigBg" type="hidden" value="${DarState.esc(cel.imageUrl || '')}" />
          </div>

          <button type="submit" id="celEdSaveBtn" class="btn btn-primary btn-block" style="padding:13px;">💾 ${isNew ? 'إضافة المناسبة الآن' : 'حفظ التعديلات'}</button>
        </form>
      `
    });
    refreshCelEditorPreview();
  }

  function refreshCelEditorPreview() {
    const slot = document.getElementById('celEdLivePreview');
    if (!slot) return;
    const title = (document.getElementById('celEdTitle')?.value || '').trim() || 'مازن 💍 شوق';
    const badge = (document.getElementById('celEdBadge')?.value || '').trim() || 'فرحة دار سَرَّة ✨';
    const subtitle = (document.getElementById('celEdSub')?.value || '').trim();
    const theme = document.getElementById('celEdTheme')?.value || 'royal';
    const titleFont = document.getElementById('celEdFont')?.value || 'ruqaa';
    const dtVal = document.getElementById('celEdDate')?.value || '';
    const portraitStyle = document.getElementById('celEdPortraitStyle')?.value || 'medallion';
    const portraitLabel = (document.getElementById('celEdPortraitLabel')?.value || '').trim();
    const portraitPosY = Number(document.getElementById('celEdPortraitPosY')?.value ?? 20);
    const portraitZoom = Number(document.getElementById('celEdPortraitZoom')?.value ?? 100);
    const pLbl = document.getElementById('celEdPosLbl');
    const zLbl = document.getElementById('celEdZoomLbl');
    if (pLbl) pLbl.textContent = portraitPosY + '%';
    if (zLbl) zLbl.textContent = portraitZoom + '%';

    const portraitClear = document.getElementById('celEdPortraitClearFlag')?.value === '1';
    const origPortrait = document.getElementById('celEdOrigPortrait')?.value || '';
    const portraitUrl = pickedCelPortraitDataUrl || (portraitClear ? '' : origPortrait);

    const resetFlag = document.getElementById('celEdResetFlag')?.value || '0';
    const origBg = document.getElementById('celEdOrigBg')?.value || '';
    const imageUrl = pickedCelImgDataUrl || (resetFlag === 'royal' ? DarState.DEFAULT_CELEBRATION.imageUrl : resetFlag === 'none' ? '' : origBg);

    const mockCel = {
      id: 'preview',
      title, badge, subtitle, theme, titleFont,
      portraitUrl, portraitStyle, portraitLabel, portraitPosY, portraitZoom,
      imageUrl,
      targetDate: dtVal ? new Date(dtVal).toISOString() : DarState.DEFAULT_CELEBRATION.targetDate
    };
    const p = computeCountdownParts(mockCel.targetDate);
    const fontCls = getCelFontClass(titleFont);
    const isCalFont = titleFont === 'ruqaa' || titleFont === 'amiri';
    const pImgStyle = getCelPortraitImgStyle(mockCel);

    const innerVisual = portraitUrl && portraitStyle === 'side' ? `
      <div class="cel-portrait-side-row" style="margin-top:6px;">
        <div class="cel-portrait-side" style="width:74px;height:92px;">
          <img src="${DarState.esc(portraitUrl)}" alt="" style="${pImgStyle}" />
        </div>
        <div style="min-width:0;flex:1;">
          ${portraitLabel ? `<span class="cel-mini-badge">${DarState.esc(portraitLabel)}</span>` : ''}
          <div class="${fontCls}" style="font-size:${isCalFont ? '22px' : '18px'};color:#FFFFFF;margin-top:3px;text-align:right;">${DarState.esc(title)}</div>
          ${subtitle ? `<div class="${fontCls}" style="font-size:${isCalFont ? '13px' : '11.5px'};color:#FDE68A;text-align:right;margin-top:2px;">${DarState.esc(subtitle)}</div>` : ''}
        </div>
      </div>
    ` : portraitUrl ? `
      <div class="cel-portrait-medallion" style="width:82px;height:82px;margin-top:4px;">
        <img src="${DarState.esc(portraitUrl)}" alt="" style="${pImgStyle}" />
        ${portraitLabel ? `<span class="cel-portrait-tag">${DarState.esc(portraitLabel)}</span>` : ''}
      </div>
      <div class="${fontCls}" style="font-size:${isCalFont ? '25px' : '20px'};color:#FFFFFF;margin-top:6px;">${DarState.esc(title)}</div>
      ${subtitle ? `<div class="${fontCls}" style="font-size:${isCalFont ? '13px' : '11.5px'};color:#FDE68A;">${DarState.esc(subtitle)}</div>` : ''}
    ` : `
      <div class="${fontCls}" style="font-size:${isCalFont ? '26px' : '21px'};color:#FFFFFF;margin-top:16px;">${DarState.esc(title)}</div>
      ${subtitle ? `<div class="${fontCls}" style="font-size:${isCalFont ? '13px' : '11.5px'};color:#FDE68A;">${DarState.esc(subtitle)}</div>` : ''}
    `;

    slot.innerHTML = `
      <div class="cel-hero-card ${getCelThemeClass(theme)}" style="min-height:170px;">
        ${imageUrl ? `<img src="${DarState.esc(imageUrl)}" alt="" class="cel-hero-bg" />` : ''}
        <div class="cel-hero-overlay"></div>
        <div class="cel-hero-content" style="padding:12px 13px 14px;gap:6px;">
          <div class="cel-hero-top">
            <span class="cel-royal-pill" style="font-size:10.5px;">${DarState.esc(badge)}</span>
            <span class="cel-royal-pill" style="font-size:10px;background:rgba(16,185,129,0.28);color:#D1FAE5;border-color:#6EE7B7;">👁️ معاينة فورية • ${p.days} يوم</span>
          </div>
          ${innerVisual}
        </div>
      </div>
    `;
  }

  async function onPickCelPortrait(e) {
    const file = e && e.target && e.target.files ? e.target.files[0] : null;
    if (!file) return;
    try {
      const { dataUrl } = await DarState.compressImage(file, 640, 0.86);
      pickedCelPortraitDataUrl = dataUrl;
      const img = document.getElementById('celEdPortraitPreview');
      const ph = document.getElementById('celEdPortraitPlaceholder');
      if (img) { img.src = dataUrl; img.classList.remove('hidden'); }
      if (ph) ph.classList.add('hidden');
      const cf = document.getElementById('celEdPortraitClearFlag');
      if (cf) cf.value = '0';
      refreshCelEditorPreview();
      DarUI.toast('تم تجهيز صورة العريس — حرّك شريط التموضع للتوسيط ✓');
    } catch (err) {
      DarUI.toast('تعذر قراءة الصورة');
    }
  }

  function clearCelPortrait() {
    pickedCelPortraitDataUrl = '';
    const cf = document.getElementById('celEdPortraitClearFlag');
    if (cf) cf.value = '1';
    const img = document.getElementById('celEdPortraitPreview');
    const ph = document.getElementById('celEdPortraitPlaceholder');
    if (img) { img.src = ''; img.classList.add('hidden'); }
    if (ph) ph.classList.remove('hidden');
    refreshCelEditorPreview();
    DarUI.toast('تمت إزالة الصورة الشخصية ✓');
  }

  async function onPickCelImg(e) {
    const file = e && e.target && e.target.files ? e.target.files[0] : null;
    if (!file) return;
    try {
      const { dataUrl } = await DarState.compressImage(file, 1280, 0.84);
      pickedCelImgDataUrl = dataUrl;
      const img = document.getElementById('celEdPreviewImg');
      const lbl = document.getElementById('celEdNoImgLbl');
      if (img) { img.src = dataUrl; img.classList.remove('hidden'); }
      if (lbl) lbl.classList.add('hidden');
      const rf = document.getElementById('celEdResetFlag');
      if (rf) rf.value = '0';
      refreshCelEditorPreview();
      DarUI.toast('تم تجهيز الصورة الجديدة ✓');
    } catch (err) {
      DarUI.toast('تعذر قراءة الصورة');
    }
  }

  function resetCelDefaultImg(mode = 'royal') {
    pickedCelImgDataUrl = '';
    const rf = document.getElementById('celEdResetFlag');
    const img = document.getElementById('celEdPreviewImg');
    const lbl = document.getElementById('celEdNoImgLbl');
    if (mode === 'none') {
      if (rf) rf.value = 'none';
      if (img) { img.src = ''; img.classList.add('hidden'); }
      if (lbl) lbl.classList.remove('hidden');
      refreshCelEditorPreview();
      DarUI.toast('تم اختيار خلفية متدرجة بدون صورة ✓');
      return;
    }
    if (rf) rf.value = 'royal';
    if (img) { img.src = DarState.DEFAULT_CELEBRATION.imageUrl; img.classList.remove('hidden'); }
    if (lbl) lbl.classList.add('hidden');
    refreshCelEditorPreview();
    DarUI.toast('تم اختيار اللوحة الملكية الافتراضية ✨');
  }

  async function submitCelebrationConfig(e, celId = '') {
    e.preventDefault();
    const btn = document.getElementById('celEdSaveBtn');
    if (btn) btn.disabled = true;
    try {
      const title = document.getElementById('celEdTitle').value.trim();
      const badge = document.getElementById('celEdBadge').value.trim();
      const theme = document.getElementById('celEdTheme').value;
      const titleFont = document.getElementById('celEdFont')?.value || 'ruqaa';
      const location = document.getElementById('celEdLoc').value.trim();
      const subtitle = document.getElementById('celEdSub').value.trim();
      const dtVal = document.getElementById('celEdDate').value;
      const dateConfirmed = Boolean(document.getElementById('celEdConfirmed').checked);
      const visibility = document.getElementById('celEdVis').value;
      const resetFlag = document.getElementById('celEdResetFlag')?.value || '0';
      const portraitStyle = document.getElementById('celEdPortraitStyle')?.value || 'medallion';
      const portraitLabel = document.getElementById('celEdPortraitLabel')?.value.trim() || '';
      const portraitPosY = Number(document.getElementById('celEdPortraitPosY')?.value ?? 20);
      const portraitZoom = Number(document.getElementById('celEdPortraitZoom')?.value ?? 100);
      const portraitClear = document.getElementById('celEdPortraitClearFlag')?.value === '1';

      const targetDate = dtVal ? new Date(dtVal).toISOString() : DarState.DEFAULT_CELEBRATION.targetDate;
      const patch = {
        enabled: true, title, badge, theme, titleFont, location, subtitle,
        targetDate, dateConfirmed, visibility, portraitStyle, portraitLabel,
        portraitPosY, portraitZoom,
        isNew: celId === '__new__'
      };
      if (pickedCelImgDataUrl) patch.imageDataUrl = pickedCelImgDataUrl;
      else if (resetFlag === 'royal') patch.imageUrl = DarState.DEFAULT_CELEBRATION.imageUrl;
      else if (resetFlag === 'none') patch.imageUrl = '';

      if (pickedCelPortraitDataUrl) patch.portraitDataUrl = pickedCelPortraitDataUrl;
      else if (portraitClear) patch.portraitUrl = '';

      await DarAPI.saveCelebrationConfig(patch, celId);
      pickedCelImgDataUrl = '';
      pickedCelPortraitDataUrl = '';
      DarUI.closeSheet();
      DarUI.playSound('correct');
      DarUI.toast(celId === '__new__' ? '🎉 تمت إضافة المناسبة الجديدة للعدّاد بنجاح ✓' : '💾 تم تحديث بطاقة المناسبة والعدّاد بنجاح ✓');
      await DarApp.refreshData(false);
    } catch (err) {
      DarUI.toast(err.message || 'تعذر حفظ التعديلات');
      if (btn) btn.disabled = false;
    }
  }

  function renderMomVoiceCommentBubbleHtml(c, isSenior = false) {
    const who = DarState.displayName(c.author || 'سَرَّة');
    const isMomCmt = Boolean(c.isMom || DarState.isMomAccount({ name: c.author }));
    const durTxt = c.audioDuration ? `0:${String(c.audioDuration).padStart(2, '0')}` : '';
    return `
      <div class="mom-voice-cmt-card ${isSenior ? 'senior' : ''}">
        <div class="mom-voice-cmt-head">
          <span class="mom-voice-cmt-badge">${isMomCmt ? '👑 تعليق صوتي — الوالدة سَرَّة' : `🎙️ تعليق صوتي — ${DarState.esc(who)}`}</span>
          <span class="mom-voice-cmt-time">${DarState.esc(DarState.formatRelativeAr(c.at))}${durTxt ? ` • ${durTxt}` : ''}</span>
        </div>
        ${c.text ? `<div class="mom-voice-cmt-text">${DarState.esc(c.text)}</div>` : ''}
        ${c.audioUrl ? `<audio class="feed-audio" src="${DarState.esc(c.audioUrl)}" controls playsinline preload="none"></audio>` : ''}
      </div>
    `;
  }

  function renderMomSeniorNews() {
    const me = DarState.state.currentUser ? DarState.state.currentUser.name : '';
    const allMemories = DarState.getVisibleMemories();
    const momScopeKey = 'mom_senior';
    const momLimit = getNewsLimit(momScopeKey);
    const visibleMemories = allMemories.slice(0, momLimit);
    const remainingCount = Math.max(0, allMemories.length - visibleMemories.length);

    return `
      <div class="stack-md">
        <!-- 1. زر عملاق ذهبي لإرسال صوت أو صورة أو فيديو من الوالدة للعائلة -->
        <button type="button" class="mom-voice-msg-cta" data-mom-assist="voice_msg" onclick="DarViews.DarHub.openMomVoiceMessageSheet()">
          <span class="mom-voice-msg-ico">🎤</span>
          <span style="text-align:right;flex:1;min-width:0;">
            <strong class="mom-voice-msg-title">أرسلي صوت أو صورة أو فيديو لعيالكِ 📸🎬</strong>
            <span class="mom-voice-msg-sub">سجّلي صوتكِ أو اختاري صورة أو فيديو من جوالكِ للكل 💛</span>
          </span>
        </button>

        ${allMemories.length === 0 ? `
          <div class="mom-senior-empty">
            ما فيه أخبار جديدة حالياً يا أمي 🌿<br/>
            اضغطي الزر الذهبي فوق وسجّلي سلام لعيالكِ 💛
          </div>
        ` : visibleMemories.map((rawM, idx) => {
          const m = DarState.parseMemory(rawM);
          const meta = KIND_META[m.kind] || KIND_META['ذكريات'];
          const isMomPost = m.kind === 'صوت الوالدة' || DarState.isMomAccount({ name: m.authorName });
          const canEditPost = Boolean(DarState.canEditMemory && DarState.canEditMemory(m));
          const canDeletePost = Boolean(DarState.canDeleteMemory && DarState.canDeleteMemory(m));
          const reactions = m.reactions || {};
          const comments = Array.isArray(m.comments) ? m.comments : [];
          const whenText = DarState.formatRelativeAr(m.createdAt) || DarState.formatDateAr(m.eventDate);
          const authorDisplay = DarState.displayName(m.authorName);

          const momReactions = [
            { em: '❤️', lbl: 'أحببته', cls: 'tone-love' },
            { em: '🤲', lbl: 'الله يحفظكم', cls: 'tone-dua' },
            { em: '👏', lbl: 'ما شاء الله', cls: 'tone-masha' }
          ];

          const allReactors = new Set();
          Object.values(reactions).forEach(arr => {
            if (Array.isArray(arr)) arr.forEach(n => allReactors.add(DarState.displayName(n)));
          });
          const reactorList = Array.from(allReactors);
          const reactorSummary = reactorList.length
            ? (DarState.isPrimaryAdmin()
                ? (reactorList.length <= 3 ? reactorList.join('، ') : `${reactorList.slice(0, 3).join('، ')} و ${reactorList.length - 3} من العائلة`)
                : `${reactorList.length} من العائلة`)
            : '';

          const audioLabel = m.imageUrl
            ? (DarState.isVideoUrl(m.imageUrl) ? '🔊 صوت الوالدة المرفق مع الفيديو' : '🔊 صوت الوالدة المرفق مع الصورة')
            : '🔊 رسالة صوتية من الوالدة';

          return `
            <article id="memCard_${DarState.esc(m.id)}" class="mom-news-card ${isMomPost ? 'is-mom-voice' : ''}">
              <div class="mom-news-head">
                ${isMomPost ? `
                  <span class="mom-news-vip-pill">👑 صوت الوالدة سَرَّة</span>
                ` : `
                  <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                    <div class="mom-news-avatar">${DarState.esc(String(authorDisplay || 'د').slice(0, 1))}</div>
                    <div style="min-width:0;">
                      <div class="mom-news-author">${DarState.esc(authorDisplay)}</div>
                      <div class="mom-news-meta">${DarState.esc(whenText)} • ${meta.icon} ${DarState.esc(meta.badge)}</div>
                    </div>
                  </div>
                `}
                ${isMomPost ? `<span class="mom-news-meta">${DarState.esc(whenText)}</span>` : ''}
              </div>

              ${m.imageUrl ? `
                <div class="mom-news-media">
                  ${DarState.renderMediaHtml(m.imageUrl, m.title, 'mom-news-photo')}
                </div>
              ` : ''}

              ${m.audioUrl ? `
                <div class="mom-audio-box">
                  <div class="mom-audio-label"><span>${audioLabel}</span>${m.audioDuration ? `<span>0:${String(m.audioDuration).padStart(2, '0')}</span>` : ''}</div>
                  <audio class="feed-audio" src="${DarState.esc(m.audioUrl)}" controls playsinline preload="none"></audio>
                </div>
              ` : ''}

              ${m.title ? `<h3 class="mom-news-title">${DarState.esc(m.title)}</h3>` : ''}
              ${m.body && m.body !== m.title ? `<p class="mom-news-body">${DarState.esc(m.body)}</p>` : ''}

              ${(canEditPost || canDeletePost) ? `
                <div class="mom-post-manage-row">
                  ${canEditPost ? `<button type="button" class="mom-post-manage-btn" onclick="DarViews.DarHub.openEditMemorySheet('${m.id}')">✏️ تعديل المنشور</button>` : ''}
                  ${canDeletePost ? `<button type="button" class="mom-post-manage-btn is-danger" onclick="DarViews.DarHub.confirmDeleteMemory('${m.id}')">🗑️ حذف</button>` : ''}
                </div>
              ` : ''}

              ${reactorSummary ? `
                <div class="mom-news-reactors">❤️ تفاعل معها: <strong>${DarState.esc(reactorSummary)}</strong></div>
              ` : ''}

              <!-- 3 أزرار تفاعل عملاقة بالكلام الواضح بدل الأيقونات الصغيرة -->
              <div class="mom-news-react-grid">
                ${momReactions.map(item => {
                  const list = Array.isArray(reactions[item.em]) ? reactions[item.em] : [];
                  const active = list.includes(me);
                  return `
                    <button type="button" class="mom-news-react-btn ${item.cls} ${active ? 'active' : ''}" onclick="DarViews.DarHub.react('${m.id}', '${item.em}')">
                      <span class="mom-react-emo">${item.em}</span>
                      <span class="mom-react-lbl">${item.lbl}</span>
                    </button>
                  `;
                }).join('')}
              </div>

              <!-- زر عملاق للوالدة للتعليق بمقطع صوتي مباشرة على الصورة/الخبر -->
              <button type="button" class="mom-voice-cmt-cta" ${idx === 0 ? 'data-mom-assist="voice_comment"' : ''} onclick="DarViews.DarHub.openMomVoiceCommentSheet('${m.id}')">
                <span style="font-size:24px;">🎤</span>
                <span>علّقي بصوتكِ على هذا الخبر</span>
              </button>

              <!-- التعليقات واضحة وكبيرة للوالدة -->
              ${comments.length > 0 ? `
                <div class="mom-news-comments">
                  <div class="mom-news-cmt-heading">💬 التعليقات (${comments.length})</div>
                  <div class="stack-sm">
                    ${comments.map(c => {
                      if (c.audioUrl || c.isMom) return renderMomVoiceCommentBubbleHtml(c, true);
                      return `
                        <div class="mom-news-text-cmt">
                          <div class="mom-news-cmt-author">${DarState.esc(DarState.displayName(c.author))} <span>• ${DarState.esc(DarState.formatRelativeAr(c.at))}</span></div>
                          <div class="mom-news-cmt-body">${DarState.esc(c.text)}</div>
                        </div>
                      `;
                    }).join('')}
                  </div>
                </div>
              ` : ''}
            </article>
          `;
        }).join('')}

        ${remainingCount > 0 ? `
          <button type="button" class="btn btn-soft btn-block" style="padding:18px;font-size:19px;font-weight:800;border-radius:18px;" onclick="DarViews.DarHub.loadMoreNews('${momScopeKey}')">
            عرض المزيد من الأخبار (+${remainingCount}) ▾
          </button>
        ` : ''}
      </div>
    `;
  }

  function renderMemories() {
    if (DarState.isMomViewMode && DarState.isMomViewMode()) {
      return renderMomSeniorNews();
    }
    const isV40 = DarState.isNewsV40EnabledForUser ? DarState.isNewsV40EnabledForUser() : false;
    const tabs = getAccessibleMajlisTabs();
    const allowedIds = tabs.map(t => t.id);
    if (!activeMajlisTab || !allowedIds.includes(activeMajlisTab)) {
      activeMajlisTab = 'all';
    }

    const counts = {
      all: DarState.getVisibleMemories('all').length,
      male: DarState.canAccessMajlis('male') ? DarState.getVisibleMemories('male').length : 0,
      female: DarState.canAccessMajlis('female') ? DarState.getVisibleMemories('female').length : 0
    };

    const allInTab = DarState.getVisibleMemories(activeMajlisTab);
    const list = (isV40 && memoryFilter && memoryFilter !== 'all')
      ? allInTab.filter(m => ((KIND_META[m.kind] || KIND_META['ذكريات']).group) === memoryFilter)
      : allInTab;
    const scopeKey = `${activeMajlisTab}:${isV40 ? (memoryFilter || 'all') : 'all'}`;
    const pageLimit = getNewsLimit(scopeKey);
    const visibleList = list.slice(0, pageLimit);
    const remainingCount = Math.max(0, list.length - visibleList.length);
    const canPostHere = DarState.canPostInMajlis(activeMajlisTab);

    const heroMeta = {
      all: isV40 ? {
        title: '🌿 ساحة الدار (المشتركة المنضبطة)',
        sub: 'فرحتنا وإنجازاتنا وأرشيفنا العائلي للجميع — تفاعلات وتهاني سريعة بدون دردشة مفتوحة',
        btn: 'مشاركة في الدار',
        emptyTitle: memoryFilter !== 'all' ? 'لا توجد منشورات في هذه الفئة بعد' : 'ساحة الدار بانتظار أول مشاركة!',
        emptySub: 'شارك العائلة بشارة أو إنجاز أو صورة ذكرى جميلة بضوابط راقية 🌿'
      } : {
        title: '🌿 ساحة الدار (العام)',
        sub: 'بشارات المواليد والزواج والتخرج وأخبار العائلة للجميع — تفاعلات فقط بدون تعليقات',
        btn: 'نشر بشارة / خبر',
        emptyTitle: 'لا توجد أخبار أو بشارات بعد',
        emptySub: 'شارك العائلة بشارة أو خبر جميل ليصل لجميع أفراد دار سَرَّة 🌿'
      },
      male: {
        title: '👨 مجلس الرجال (خاص)',
        sub: '🔒 للخصوصية والسوالف المفتوحة — خاص بأبناء وأحفاد الدار فقط',
        btn: 'نشر بمجلس الرجال',
        emptyTitle: memoryFilter !== 'all' ? 'لا توجد منشورات في هذه الفئة هنا' : 'مجلس الرجال بانتظار أول مشاركة!',
        emptySub: 'شارك صورك وفيديوهاتك وسوالفك مع العيال بخصوصية تامة 🔒'
      },
      female: {
        title: '👩 مجلس البنات والسيدات (خاص)',
        sub: '🔒 للخصوصية والسوالف المفتوحة — خاص ببنات وحفيدات الدار فقط',
        btn: 'نشر بمجلس البنات',
        emptyTitle: memoryFilter !== 'all' ? 'لا توجد منشورات في هذه الفئة هنا' : 'مجلس البنات والسيدات بانتظار أول مشاركة!',
        emptySub: 'شاركي صورك وفيديوهاتك وذكرياتك بكل راحة وخصوصية 🔒'
      }
    }[activeMajlisTab];

    const annuals = activeMajlisTab === 'all'
      ? DarState.getVisibleMemories('all').filter(m => m.isAnnual && m.eventDate)
      : [];

    const countdownHtml = annuals.length ? `
      <div class="template-strip no-scrollbar">
        ${annuals.map(m => {
          const daysLeft = getDaysUntilAnnual(m.eventDate);
          return `<span class="template-pill">${(KIND_META[m.kind] || KIND_META['ذكريات']).icon} ${DarState.esc(m.title)} • بعد ${daysLeft} يوم</span>`;
        }).join('')}
      </div>
    ` : '';

    const catCounts = {};
    allInTab.forEach(m => {
      const grp = (KIND_META[m.kind] || KIND_META['ذكريات']).group;
      catCounts[grp] = (catCounts[grp] || 0) + 1;
    });

    const catFilterHtml = isV40 ? `
      <div class="ed-cat-strip no-scrollbar" role="tablist" aria-label="فئات الأخبار والمناسبات">
        ${EDITORIAL_CATEGORIES.map(c => {
          const cnt = c.id === 'all' ? allInTab.length : (catCounts[c.id] || 0);
          return `
            <button type="button" class="ed-cat-pill ${memoryFilter === c.id ? 'active' : ''}" onclick="DarViews.DarHub.setMemoryFilter('${c.id}')">
              <span>${c.icon}</span>
              <span>${c.label}</span>
              ${cnt > 0 ? `<span class="ed-cat-cnt">(${cnt})</span>` : ''}
            </button>
          `;
        }).join('')}
      </div>
    ` : '';

    return `
      <!-- شريط التبديل بين المجالس المسموحة فقط -->
      <div class="majlis-tabs-bar" role="tablist" aria-label="مجالس وأخبار دار سَرَّة">
        ${tabs.map(t => `
          <button type="button" role="tab" aria-selected="${activeMajlisTab === t.id ? 'true' : 'false'}"
            class="majlis-tab-btn tone-${t.tone} ${activeMajlisTab === t.id ? 'active' : ''}"
            onclick="DarViews.DarHub.setMajlisTab('${t.id}')">
            <span>${tabs.length >= 3 ? t.short : t.label}</span>
            <span class="majlis-tab-cnt">${counts[t.id] || 0}</span>
          </button>
        `).join('')}
      </div>

      <!-- بطاقة تعريف المجلس + زر النشر -->
      <div class="majlis-hero-card tone-${activeMajlisTab}">
        <div style="min-width:0;flex:1;">
          <h2 style="margin:0;font-size:17px;font-weight:800;color:var(--se-navy-900);">${heroMeta.title}</h2>
          <p class="text-xs text-muted" style="margin:3px 0 0;line-height:1.5;">${heroMeta.sub}</p>
        </div>
        ${canPostHere ? `
          <button type="button" class="btn btn-primary btn-sm" style="flex-shrink:0;" onclick="DarViews.DarHub.openNewMemorySheet('${activeMajlisTab}')">
            ${DarIcons.get('plus', 15)}
            <span>${heroMeta.btn}</span>
          </button>
        ` : `
          <span class="badge badge-navy" style="flex-shrink:0;font-size:11px;">📢 للإدارة فقط</span>
        `}
      </div>

      ${catFilterHtml}
      ${countdownHtml}

      ${list.length === 0
        ? `<div class="card" style="text-align:center;padding:30px 16px;">
             <div style="font-size:32px;margin-bottom:8px;">${activeMajlisTab === 'female' ? '🌸' : activeMajlisTab === 'male' ? '☕' : '🌿'}</div>
             <p class="font-bold" style="margin:0 0 6px;color:var(--se-navy-900);">${heroMeta.emptyTitle}</p>
             <p class="text-xs text-muted" style="margin:0 0 14px;">${heroMeta.emptySub}</p>
             ${memoryFilter !== 'all'
               ? `<button type="button" class="btn btn-soft btn-sm" onclick="DarViews.DarHub.setMemoryFilter('all')">عرض جميع الفئات</button>`
               : (canPostHere ? `<button type="button" class="btn btn-primary btn-sm" onclick="DarViews.DarHub.openNewMemorySheet('${activeMajlisTab}')">+ ${heroMeta.btn}</button>` : '')}
           </div>`
        : `<div class="stack-md">
             ${visibleList.map(m => renderMemoryCardHtml(m)).join('')}
             ${remainingCount > 0 ? `
               <button type="button" class="btn btn-soft btn-block" style="padding:13px 16px;font-weight:800;" onclick="DarViews.DarHub.loadMoreNews('${DarState.esc(scopeKey)}')">
                 عرض المزيد من الأخبار (+${remainingCount}) ▾
               </button>
             ` : ''}
           </div>`}
    `;
  }

  function getDaysUntilAnnual(dateStr) {
    try {
      const d = new Date(dateStr);
      const now = new Date();
      let next = new Date(now.getFullYear(), d.getMonth(), d.getDate());
      if (next < now) next = new Date(now.getFullYear() + 1, d.getMonth(), d.getDate());
      return Math.ceil((next - now) / 86400000);
    } catch (e) {
      return 0;
    }
  }

  function getMemoryBlessingsSummary(m) {
    const reactions = m.reactions || {};
    const presets = DarState.PRESET_BLESSINGS || [];
    const active = [];
    let total = 0;
    presets.forEach(lbl => {
      const key = 'b:' + lbl;
      const list = Array.isArray(reactions[key]) ? reactions[key] : [];
      if (list.length > 0) {
        total += list.length;
        active.push({ key, label: lbl, list });
      }
    });
    return { total, active };
  }

  function openBlessingsSheet(memoryId) {
    const raw = (DarState.state.data.memories || []).find(x => String(x.id) === String(memoryId));
    if (!raw) return;
    const m = DarState.parseMemory(raw);
    if (!DarState.canAccessMajlis(m.majlis)) return;
    const me = DarState.state.currentUser.name;
    const reactions = m.reactions || {};
    const presets = DarState.PRESET_BLESSINGS || [];

    DarUI.openSheet({
      title: '💐 تهاني ودعوات سريعة',
      subtitle: `${m.title} • اختر دعوة بضغطة زر (بدون تعليقات مفتوحة)`,
      html: `
        <div class="stack-md">
          <div class="stack-sm">
            ${presets.map(lbl => {
              const key = 'b:' + lbl;
              const list = Array.isArray(reactions[key]) ? reactions[key] : [];
              const mine = list.includes(me);
              const showWho = DarState.isPrimaryAdmin();
              const who = showWho && list.length
                ? (list.slice(0, 4).map(n => DarState.displayName(n)).join('، ') + (list.length > 4 ? ` و${list.length - 4} آخرين` : ''))
                : '';
              return `
                <button type="button" class="blessing-pick-btn ${mine ? 'active' : ''}" onclick="DarViews.DarHub.togglePresetBlessing('${m.id}', ${JSON.stringify(key).replace(/"/g, '&quot;')})">
                  <div style="text-align:right;min-width:0;">
                    <div>${mine ? '✓ ' : ''}${DarState.esc(lbl)}</div>
                    ${who ? `<div class="text-xs text-muted" style="font-weight:600;margin-top:2px;">${DarState.esc(who)}</div>` : ''}
                  </div>
                  <span class="badge ${mine ? 'badge-gold' : 'badge-navy'}" style="flex-shrink:0;">${list.length || 'إرسال'}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>
      `
    });
  }

  async function togglePresetBlessing(memoryId, key) {
    await DarAPI.toggleMemoryReaction(memoryId, key);
    DarUI.playSound('point');
    render('news');
    openBlessingsSheet(memoryId);
  }

  function renderMemoryCardHtml(rawM) {
    const m = DarState.parseMemory(rawM);
    const meta = KIND_META[m.kind] || KIND_META['ذكريات'];
    const me = DarState.state.currentUser.name;
    const reactions = m.reactions || {};
    const emojis = ['❤️', '🤲', '🎉', '👏'];
    const comments = m.comments || [];
    const whenText = DarState.formatRelativeAr(m.createdAt) || DarState.formatDateAr(m.eventDate);
    const canComment = DarState.canCommentOnMemory(m);
    const isV40 = DarState.isNewsV40EnabledForUser ? DarState.isNewsV40EnabledForUser() : false;
    const isStaff = DarState.isStaff();
    const canDel = DarState.canDeleteMemory(m);
    const canEdit = DarState.canEditMemory ? DarState.canEditMemory(m) : false;
    const blessInfo = (!canComment && isV40) ? getMemoryBlessingsSummary(m) : { total: 0, active: [] };
    const isMomVoicePost = m.kind === 'صوت الوالدة' || (DarState.isMomAccount({ name: m.authorName }) && DarState.isAudioUrl(m.imageUrl));
    const voiceComments = comments.filter(c => c && (c.audioUrl || c.isMom));

    return `
      <article id="memCard_${DarState.esc(m.id)}" class="feed-card ${m.pinned ? 'is-pinned' : ''} ${isMomVoicePost ? 'is-mom-voice-post' : ''}">
        <div class="feed-card-accent ${meta.cls}"></div>
        ${isMomVoicePost ? `
          <div class="feed-mom-voice-banner">
            <span>👑 رسالة صوتية من الوالدة سَرَّة حفظها الله 💛</span>
          </div>
        ` : ''}
        ${m.pinned ? `
          <div class="feed-pinned-strip">
            <span>📌 منشور مثبّت في ${m.majlis === 'male' ? 'مجلس الرجال' : m.majlis === 'female' ? 'مجلس البنات والسيدات' : 'ساحة الدار'}</span>
          </div>
        ` : ''}

        <div class="feed-card-head">
          <div class="feed-author">
            <div class="feed-avatar">${DarState.esc(String(DarState.displayName(m.authorName) || 'د').slice(0, 1))}</div>
            <div style="min-width:0;">
              <div class="font-bold text-sm" style="color:var(--se-navy-900);">${DarState.esc(DarState.displayName(m.authorName))}</div>
              <div class="text-xs text-muted">${DarState.esc(whenText)}${m.eventDate ? ' • ' + DarState.formatDateAr(m.eventDate) : ''}${m.editedAt ? ' <span class="edited-tag">• معدّل</span>' : ''}</div>
            </div>
          </div>
          <div style="display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end;">
            <span class="badge ${isMomVoicePost ? 'badge-gold' : 'badge-navy'}" style="font-size:10.5px;">${meta.icon} ${meta.badge}</span>
            ${m.isAnnual ? '<span class="badge badge-gold" style="font-size:10px;">سنوية</span>' : ''}
          </div>
        </div>

        ${m.imageUrl ? `
          <div class="feed-photo-wrap">
            ${DarState.renderMediaHtml(m.imageUrl, m.title, 'feed-photo')}
          </div>
        ` : ''}

        ${m.audioUrl ? `
          <div style="padding:10px 14px 0;">
            <div class="mom-voice-card-strip">
              <div class="mom-voice-strip-head">
                <span>👑 صوت الوالدة سَرَّة المرفق</span>
                ${m.audioDuration ? `<span>0:${String(m.audioDuration).padStart(2, '0')}</span>` : ''}
              </div>
              <audio class="feed-audio" src="${DarState.esc(m.audioUrl)}" controls playsinline preload="none"></audio>
            </div>
          </div>
        ` : ''}

        ${(() => {
          const postAudioUrl = m.audioUrl || (DarState.isAudioUrl(m.imageUrl) ? m.imageUrl : '');
          return postAudioUrl ? renderVoiceTranscriptHtml(postAudioUrl, `mem_${m.id}`) : '';
        })()}

        <div class="feed-card-body">
          <h3 class="feed-card-title">${DarState.esc(m.title)}</h3>
          ${m.body && m.body !== m.title ? `<p class="feed-card-text">${DarState.esc(m.body)}</p>` : ''}
        </div>

        ${voiceComments.length > 0 ? `
          <div class="feed-mom-voice-comments">
            ${voiceComments.map(c => renderMomVoiceCommentBubbleHtml(c, false)).join('')}
          </div>
        ` : ''}

        <div class="feed-card-footer">
          <div class="reaction-row">
            ${emojis.map(em => {
              const list = Array.isArray(reactions[em]) ? reactions[em] : [];
              const active = list.includes(me);
              return `
                <button class="reaction-pill ${active ? 'active' : ''}" onclick="DarViews.DarHub.react('${m.id}', '${em}')">
                  <span>${em}</span>
                  ${list.length ? `<span>${list.length}</span>` : ''}
                </button>
              `;
            }).join('')}
          </div>

          <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
            ${canComment ? `
              <button class="feed-comment-btn" onclick="DarViews.DarHub.openCommentsSheet('${m.id}')">
                ${DarIcons.get('message', 14)}
                <span>التعليقات (${comments.length})</span>
              </button>
            ` : isV40 ? `
              <button class="feed-comment-btn" onclick="DarViews.DarHub.openBlessingsSheet('${m.id}')">
                <span>💐</span>
                <span>تهنئة سريعة${blessInfo.total ? ` (${blessInfo.total})` : ''}</span>
              </button>
            ` : `
              <span class="text-xs text-muted" style="font-weight:700;padding:4px 6px;">🌿 تفاعلات فقط</span>
            `}
            <button type="button" class="feed-share-wa-btn" onclick="DarViews.DarHub.shareMemoryWhatsapp('${m.id}')" title="مشاركة في واتساب">
              ${DarIcons.get('whatsapp', 13)}
              <span>مشاركة</span>
            </button>
            <button type="button" class="feed-copy-link-btn" onclick="DarViews.DarHub.copyMemoryLink('${m.id}')" title="نسخ رابط المنشور">
              🔗
            </button>
          </div>
        </div>

        ${blessInfo.active.length ? `
          <div class="feed-blessings-strip">
            ${blessInfo.active.map(b => {
              const mine = b.list.includes(me);
              return `
                <button type="button" class="blessing-chip ${mine ? 'active' : ''}" onclick="DarViews.DarHub.openBlessingsSheet('${m.id}')">
                  <span>${DarState.esc(b.label)}</span>
                  <span>(${b.list.length})</span>
                </button>
              `;
            }).join('')}
          </div>
        ` : ''}

        ${buildReactionWhoBarHtml(m, emojis)}
        ${(isStaff || canDel || canEdit) ? `
          <div class="feed-mod-bar">
            ${canEdit ? `
              <button type="button" class="btn btn-soft btn-xs" onclick="DarViews.DarHub.openEditMemorySheet('${m.id}')">
                ✏️ تعديل
              </button>
            ` : ''}
            ${isStaff ? `
              <button type="button" class="btn btn-soft btn-xs" onclick="DarViews.DarHub.togglePinMemory('${m.id}', ${!m.pinned})">
                ${m.pinned ? '📌 إلغاء التثبيت' : '📌 تثبيت'}
              </button>
              <button type="button" class="btn btn-soft btn-xs" onclick="DarViews.DarHub.openMoveMemorySheet('${m.id}')">
                🔄 نقل لمجلس
              </button>
            ` : ''}
            ${canDel ? `
              <button type="button" class="btn btn-danger-soft btn-xs" onclick="DarViews.DarHub.confirmDeleteMemory('${m.id}')">
                🗑️ حذف
              </button>
            ` : ''}
          </div>
        ` : ''}
      </article>
    `;
  }

  function buildReactionWhoBarHtml(m, emojis) {
    if (!DarState.isPrimaryAdmin()) return '';
    const reactions = m.reactions || {};
    const byPerson = new Map();
    const activeEmojis = [];
    emojis.forEach(em => {
      const list = Array.isArray(reactions[em]) ? reactions[em] : [];
      if (list.length > 0) activeEmojis.push(em);
      list.forEach(name => {
        const clean = String(name || '').trim();
        if (!clean) return;
        if (!byPerson.has(clean)) byPerson.set(clean, []);
        if (!byPerson.get(clean).includes(em)) byPerson.get(clean).push(em);
      });
    });
    const names = Array.from(byPerson.keys()).map(n => DarState.displayName(n));
    if (names.length === 0) return '';

    const summary = names.length <= 3
      ? names.join('، ')
      : `${names.slice(0, 2).join('، ')} و ${names.length - 2} آخرين`;

    return `
      <button type="button" class="reaction-who-bar" onclick="DarViews.DarHub.openReactionsSheet('${m.id}', 'all')">
        <span class="reaction-who-text">
          <span class="reaction-who-emojis">${activeEmojis.join('')}</span>
          <span>تفاعل: <strong>${DarState.esc(summary)}</strong></span>
        </span>
        <span class="reaction-who-more">عرض الكل ←</span>
      </button>
    `;
  }

  function getMajlisBannerMeta(majlis) {
    const isV40 = DarState.isNewsV40EnabledForUser ? DarState.isNewsV40EnabledForUser() : false;
    if (majlis === 'male') {
      return {
        tone: 'male',
        banner: '🔒 خصوصية مضمونة: سيظهر هذا المنشور في «مجلس الرجال» فقط — لا يظهر في مجلس البنات',
        btn: 'نشر في مجلس الرجال ✓',
        toast: 'تم النشر في مجلس الرجال بخصوصية ✓'
      };
    }
    if (majlis === 'female') {
      return {
        tone: 'female',
        banner: '🔒 خصوصية مضمونة: سيظهر هذا المنشور في «مجلس البنات والسيدات» فقط — لا يظهر في مجلس الرجال',
        btn: 'نشر في مجلس البنات ✓',
        toast: 'تم النشر في مجلس البنات والسيدات بخصوصية ✓'
      };
    }
    return {
      tone: 'all',
      banner: isV40
        ? '🌿 ساحة الدار (المشتركة): يظهر لجميع أفراد العائلة — تفاعلات وتهاني سريعة فقط بدون تعليقات مفتوحة'
        : '🌿 ساحة الدار (العام): يظهر لجميع أفراد العائلة — تفاعلات بالإيموجي فقط بدون تعليقات',
      btn: 'نشر في ساحة الدار للجميع ✓',
      toast: 'تم النشر في ساحة الدار وإشعار العائلة ✓'
    };
  }

  function openReactionsSheet(memoryId, filterEmoji = 'all') {
    if (!DarState.isPrimaryAdmin()) return;
    const raw = (DarState.state.data.memories || []).find(x => String(x.id) === String(memoryId));
    if (!raw) return;
    const m = DarState.parseMemory(raw);
    if (!DarState.canAccessMajlis(m.majlis)) return;
    const reactions = m.reactions || {};
    const emojis = ['❤️', '🤲', '🎉', '👏'];

    // Build per-person map for "all" view
    const personMap = new Map();
    let totalCount = 0;
    emojis.forEach(em => {
      const list = Array.isArray(reactions[em]) ? reactions[em] : [];
      totalCount += list.length;
      list.forEach(name => {
        const clean = String(name || '').trim();
        if (!clean) return;
        if (!personMap.has(clean)) personMap.set(clean, []);
        if (!personMap.get(clean).includes(em)) personMap.get(clean).push(em);
      });
    });

    const rows = filterEmoji === 'all'
      ? Array.from(personMap.entries()).map(([name, emList]) => ({ name, emojis: emList }))
      : (Array.isArray(reactions[filterEmoji]) ? reactions[filterEmoji] : []).map(name => ({ name, emojis: [filterEmoji] }));

    DarUI.openSheet({
      title: `المتفاعلون على المنشور (${personMap.size})`,
      subtitle: m.title,
      html: `
        <div class="stack-md">
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn ${filterEmoji === 'all' ? 'btn-primary' : 'btn-soft'} btn-xs" onclick="DarViews.DarHub.openReactionsSheet('${m.id}', 'all')">
              الكل (${totalCount})
            </button>
            ${emojis.map(em => {
              const cnt = Array.isArray(reactions[em]) ? reactions[em].length : 0;
              if (!cnt) return '';
              return `
                <button type="button" class="btn ${filterEmoji === em ? 'btn-primary' : 'btn-soft'} btn-xs" onclick="DarViews.DarHub.openReactionsSheet('${m.id}', '${em}')">
                  ${em} ${cnt}
                </button>
              `;
            }).join('')}
          </div>

          ${rows.length === 0
            ? '<p class="text-xs text-muted" style="text-align:center;margin:8px 0;">لا يوجد متفاعلون هنا بعد</p>'
            : `<div class="stack-sm">
                 ${rows.map(r => {
                   const shown = DarState.displayName(r.name);
                   return `
                   <div class="hosp-row" style="gap:10px;">
                     <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                       <div class="feed-avatar" style="width:34px;height:34px;font-size:13px;">${DarState.esc(String(shown).slice(0, 1))}</div>
                       <strong class="text-sm" style="color:var(--se-navy-900);">${DarState.esc(shown)}</strong>
                     </div>
                     <span style="font-size:16px;letter-spacing:2px;flex-shrink:0;">${r.emojis.join(' ')}</span>
                   </div>
                 `; }).join('')}
               </div>`}
        </div>
      `
    });
  }

  function openCommentsSheet(memoryId) {
    const raw = (DarState.state.data.memories || []).find(x => String(x.id) === String(memoryId));
    if (!raw) return;
    const m = DarState.parseMemory(raw);
    if (!DarState.canAccessMajlis(m.majlis)) {
      DarUI.toast('لا تملك صلاحية عرض هذا المنشور');
      return;
    }
    if (!DarState.canCommentOnMemory(m)) {
      DarUI.toast('🌿 ساحة الدار للتفاعلات والتهاني السريعة فقط — التعليقات المفتوحة داخل كل مجلس لحاله');
      return;
    }
    if (DarState.markMemoryRead) {
      DarState.markMemoryRead(m.id);
      if (window.DarApp && DarApp.updateNavBadges) DarApp.updateNavBadges();
    }
    if (activeCommentReply && String(activeCommentReply.memoryId) !== String(m.id)) {
      activeCommentReply = null;
    }
    const comments = m.comments || [];
    const me = DarState.state.currentUser ? DarState.state.currentUser.name : '';

    DarUI.openSheet({
      title: m.majlis === 'female' ? 'تعليقات مجلس البنات والسيدات' : 'تعليقات مجلس الرجال',
      subtitle: m.title,
      html: `
        <div class="stack-md">
          ${comments.length === 0
            ? '<div class="card card-compact text-xs text-muted" style="text-align:center;">كن أول من يكتب تهنئة أو تعليقاً جميلاً ✨</div>'
            : `<div class="stack-sm">
                 ${comments.map((c, cIdx) => {
                   const likes = Array.isArray(c.likes) ? c.likes : [];
                   const iLiked = likes.includes(me);
                   const likerNames = likes.map(n => DarState.displayName(n));
                   const likerSummary = likerNames.length <= 3
                     ? likerNames.join('، ')
                     : `${likerNames.slice(0, 2).join('، ')} و${likerNames.length - 2} آخرين`;
                   const replyQuoteHtml = (c.replyTo && c.replyTo.author) ? `
                     <div class="cmt-reply-quote">
                       <span class="cmt-reply-quote-author">↩️ رد على ${DarState.esc(c.replyTo.displayName || DarState.displayName(c.replyTo.author))}</span>
                       ${c.replyTo.snippet ? `<span class="cmt-reply-quote-snip">«${DarState.esc(c.replyTo.snippet)}»</span>` : ''}
                     </div>
                   ` : '';
                   const actionsRowHtml = `
                     <div class="cmt-actions-row">
                       <button type="button" class="cmt-like-btn ${iLiked ? 'active' : ''}" onclick="DarViews.DarHub.toggleCommentLike('${m.id}', ${cIdx})">
                         <span>${iLiked ? '❤️' : '🤍'}</span>
                         <span>${likes.length ? likes.length : 'إعجاب'}</span>
                       </button>
                       <button type="button" class="cmt-reply-btn" onclick="DarViews.DarHub.replyToComment('${m.id}', ${cIdx})">
                         <span>↩️</span>
                         <span>رد</span>
                       </button>
                       ${DarState.isPrimaryAdmin() && likerNames.length ? `<span class="cmt-likers-line">أعجب به: ${DarState.esc(likerSummary)}</span>` : ''}
                     </div>
                   `;
                   if (c.audioUrl || c.isMom) {
                     return `<div class="stack-xs">${replyQuoteHtml}${renderMomVoiceCommentBubbleHtml(c, false)}${actionsRowHtml}</div>`;
                   }
                   return `
                   <div class="card card-compact" style="background:var(--bg-subtle);padding:10px 12px;">
                     ${replyQuoteHtml}
                     <div class="row-between" style="margin-bottom:3px;">
                       <strong class="text-xs" style="color:var(--se-navy-900);">${DarState.esc(DarState.displayName(c.author))}</strong>
                       <span class="text-xs text-muted">${DarState.formatRelativeAr(c.at)}</span>
                     </div>
                     <div class="text-sm" style="line-height:1.6;">${formatCommentTextHtml(c.text)}</div>
                     ${actionsRowHtml}
                   </div>
                 `; }).join('')}
               </div>`}

          <div class="stack-xs">
            <div id="memReplyBanner" class="cmt-reply-banner ${activeCommentReply ? '' : 'hidden'}">
              ${activeCommentReply ? renderReplyBannerInnerHtml(activeCommentReply) : ''}
            </div>
            <div id="memMentionSuggest" class="cmt-mention-suggest hidden"></div>
            <form onsubmit="DarViews.DarHub.comment(event, '${m.id}')" style="display:flex;gap:8px;">
              <input id="memSheetCmtInput" class="input" required autocomplete="off" placeholder="اكتب تعليقك أو استخدم @ للمنشن..." oninput="DarViews.DarHub.onCommentInput(this, '${m.id}')" />
              <button type="submit" class="btn btn-primary btn-sm">إرسال</button>
            </form>
          </div>
        </div>
      `
    });
  }

  let activeCommentReply = null;

  function renderReplyBannerInnerHtml(rep) {
    if (!rep) return '';
    return `
      <div style="flex:1;min-width:0;">
        <div class="text-xs font-extrabold" style="color:var(--se-blue-600);">↩️ الرد على @${DarState.esc(rep.displayName)}</div>
        ${rep.snippet ? `<div class="text-xs text-muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">«${DarState.esc(rep.snippet)}»</div>` : ''}
      </div>
      <button type="button" class="cmt-reply-cancel" onclick="DarViews.DarHub.cancelCommentReply()" aria-label="إلغاء الرد">✕</button>
    `;
  }

  function formatCommentTextHtml(rawText) {
    const escaped = DarState.esc(String(rawText || ''));
    // Gather known display names & raw names sorted longest-first so multi-word mentions highlight cleanly
    const namesSet = new Set();
    (DarState.state.data.members || []).forEach(mem => {
      if (!mem || !mem.name) return;
      const dn = DarState.displayName(mem.name);
      if (dn) namesSet.add(DarState.esc(dn));
      namesSet.add(DarState.esc(mem.name));
    });
    const known = Array.from(namesSet).filter(Boolean).sort((a, b) => b.length - a.length);
    const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const knownPattern = known.length ? known.map(escRe).join('|') + '|' : '';
    const re = new RegExp(`@(?:${knownPattern}[\\u0600-\\u06FF\\w_]+)`, 'g');
    return escaped.replace(re, match => `<span class="cmt-mention-chip">${match}</span>`);
  }

  function getMentionCandidates(memoryId) {
    const m = (DarState.state.data.memories || []).map(DarState.parseMemory).find(x => String(x.id) === String(memoryId));
    const majlis = m ? (m.majlis || 'all') : 'all';
    const me = DarState.state.currentUser ? DarState.state.currentUser.name : '';
    const map = new Map();

    // Prioritize people who already commented on or authored this post
    const priority = [];
    if (m && m.authorName && m.authorName !== me) priority.push(m.authorName);
    (m && Array.isArray(m.comments) ? m.comments : []).forEach(c => {
      if (c && c.author && c.author !== me) priority.push(c.author);
    });
    priority.forEach(rawName => {
      if (!map.has(rawName)) map.set(rawName, DarState.displayName(rawName));
    });

    // Add accessible family members in the same majlis (respecting privacy)
    (DarState.state.data.members || []).forEach(mem => {
      if (!mem || !mem.name || mem.name === me) return;
      if (DarState.isHiddenTestAccount && DarState.isHiddenTestAccount(mem.name) && !DarState.isAdmin()) return;
      if (majlis === 'male' || majlis === 'female') {
        const g = DarState.getMemberGender ? DarState.getMemberGender(mem.name) : '';
        const isMom = DarState.isMomAccount({ name: mem.name });
        const isAdm = DarState.isAdmin(mem);
        if (g && g !== majlis && !isMom && !isAdm) return;
      }
      if (!map.has(mem.name)) map.set(mem.name, DarState.displayName(mem.name));
    });

    return Array.from(map.entries()).map(([rawName, displayName]) => ({ rawName, displayName }));
  }

  function replyToComment(memoryId, commentIdx) {
    const m = (DarState.state.data.memories || []).map(DarState.parseMemory).find(x => String(x.id) === String(memoryId));
    if (!m) return;
    const c = (m.comments || [])[Number(commentIdx)];
    if (!c || !c.author) return;
    const disp = DarState.displayName(c.author);
    const snippet = c.text ? String(c.text).trim().slice(0, 56) : (c.audioUrl ? '🎙️ رسالة صوتية' : '');
    activeCommentReply = { memoryId: String(memoryId), author: c.author, displayName: disp, snippet };

    const banner = document.getElementById('memReplyBanner');
    if (banner) {
      banner.innerHTML = renderReplyBannerInnerHtml(activeCommentReply);
      banner.classList.remove('hidden');
    }
    const inp = document.getElementById('memSheetCmtInput');
    if (inp) {
      const mentionPrefix = `@${disp} `;
      const cur = inp.value || '';
      if (!cur.includes(`@${disp}`)) {
        // Strip any previous leading @mention from a previous reply click
        const cleaned = cur.replace(/^@[^\s]+\s+/, '');
        inp.value = mentionPrefix + cleaned;
      }
      inp.focus();
      try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) {}
    }
    const sug = document.getElementById('memMentionSuggest');
    if (sug) sug.classList.add('hidden');
    DarUI.playSound('tap');
  }

  function cancelCommentReply() {
    const prevDisp = activeCommentReply ? activeCommentReply.displayName : '';
    activeCommentReply = null;
    const banner = document.getElementById('memReplyBanner');
    if (banner) {
      banner.innerHTML = '';
      banner.classList.add('hidden');
    }
    const inp = document.getElementById('memSheetCmtInput');
    if (inp && prevDisp && inp.value.trim() === `@${prevDisp}`) {
      inp.value = '';
    }
  }

  function onCommentInput(inputEl, memoryId) {
    const sug = document.getElementById('memMentionSuggest');
    if (!sug || !inputEl) return;
    const val = inputEl.value || '';
    const pos = typeof inputEl.selectionStart === 'number' ? inputEl.selectionStart : val.length;
    const before = val.slice(0, pos);
    const match = before.match(/(?:^|\s)@([^\s@]{0,20})$/);
    if (!match) {
      sug.classList.add('hidden');
      sug.innerHTML = '';
      return;
    }
    const q = (match[1] || '').trim().toLowerCase();
    const candidates = getMentionCandidates(memoryId).filter(item => {
      if (!q) return true;
      return item.displayName.toLowerCase().includes(q) || item.rawName.toLowerCase().includes(q);
    }).slice(0, 8);

    if (!candidates.length) {
      sug.classList.add('hidden');
      sug.innerHTML = '';
      return;
    }
    sug.innerHTML = `
      <div class="cmt-mention-suggest-lbl">📣 اختر شخصاً للمنشن:</div>
      <div class="cmt-mention-suggest-list">
        ${candidates.map(c => {
          const safeName = DarState.esc(c.displayName).replace(/'/g, "\\'");
          return `<button type="button" class="cmt-mention-pick" onclick="DarViews.DarHub.pickMention('${safeName}')">@${DarState.esc(c.displayName)}</button>`;
        }).join('')}
      </div>
    `;
    sug.classList.remove('hidden');
  }

  function pickMention(displayName) {
    const inp = document.getElementById('memSheetCmtInput');
    const sug = document.getElementById('memMentionSuggest');
    if (!inp) return;
    const val = inp.value || '';
    const pos = typeof inp.selectionStart === 'number' ? inp.selectionStart : val.length;
    const before = val.slice(0, pos);
    const after = val.slice(pos);
    const nextBefore = before.replace(/(^|\s)@[^\s@]{0,20}$/, `$1@${displayName} `);
    inp.value = nextBefore + after;
    inp.focus();
    try { inp.setSelectionRange(nextBefore.length, nextBefore.length); } catch (e) {}
    if (sug) {
      sug.classList.add('hidden');
      sug.innerHTML = '';
    }
    DarUI.playSound('tap');
  }

  async function toggleCommentLike(memoryId, commentIdx) {
    try {
      const res = await DarAPI.toggleCommentLike(memoryId, commentIdx);
      DarUI.playSound(res && res.liked ? 'point' : 'tap');
      openCommentsSheet(memoryId);
      render();
    } catch (err) {
      DarUI.toast(err.message || 'تعذر تحديث الإعجاب');
    }
  }

  let editMemMediaState = { mode: 'keep', url: '', file: null, previewUrl: '' };

  function revokeEditMemPreviewUrl() {
    if (editMemMediaState && editMemMediaState.previewUrl) {
      try { URL.revokeObjectURL(editMemMediaState.previewUrl); } catch (e) {}
      editMemMediaState.previewUrl = '';
    }
  }

  function openEditMemorySheet(memoryId) {
    const m = (DarState.state.data.memories || []).map(DarState.parseMemory).find(x => String(x.id) === String(memoryId));
    if (!m) { DarUI.toast('المنشور غير موجود'); return; }
    if (!DarState.canEditMemory || !DarState.canEditMemory(m)) {
      DarUI.toast('تعديل المنشور متاح للناشر أو الأدمن فقط');
      return;
    }
    revokeEditMemPreviewUrl();
    editMemMediaState = { mode: 'keep', url: m.imageUrl || '', file: null, previewUrl: '' };
    const isMomMode = Boolean(DarState.isMomViewMode && DarState.isMomViewMode());
    const kinds = ['خبر', 'تتويج 🏆', 'ذكريات', 'مولود', 'ذكرى زواج', 'تخرج'];
    if (m.kind && !kinds.includes(m.kind)) kinds.unshift(m.kind);
    const hasCurrentVideo = Boolean(m.imageUrl && DarState.isVideoUrl(m.imageUrl));
    const hasCurrentImage = Boolean(m.imageUrl && !hasCurrentVideo && !DarState.isAudioUrl(m.imageUrl));
    const lblStyle = isMomMode ? 'style="font-size:18px;font-weight:800;color:#001233;"' : '';
    const inpStyle = isMomMode ? 'style="font-size:20px;line-height:1.5;min-height:54px;"' : '';

    DarUI.openSheet({
      title: isMomMode ? '✏️ تعديل منشوركِ' : '✏️ تعديل المنشور',
      subtitle: isMomMode
        ? 'عدّلي الكلام أو بدّلي الصورة/الفيديو ثم اضغطي حفظ 💛'
        : `نُشر في ${m.majlis === 'male' ? 'مجلس الرجال' : m.majlis === 'female' ? 'مجلس البنات والسيدات' : 'ساحة الدار'}`,
      html: `
        <form onsubmit="DarViews.DarHub.submitEditMemory(event, '${m.id}')" class="stack-md">
          ${isMomMode ? `
            <input type="hidden" id="editMemKind" value="${DarState.esc(m.kind || 'لحظات مع الوالدة')}" />
            <input type="hidden" id="editMemDate" value="${DarState.esc(String(m.eventDate || '').slice(0, 10))}" />
          ` : `
            <div class="field">
              <label class="field-label" for="editMemKind">التصنيف</label>
              <select id="editMemKind" class="select">
                ${kinds.map(k => `<option value="${k}" ${m.kind === k ? 'selected' : ''}>${k}</option>`).join('')}
              </select>
            </div>
          `}
          <div class="field">
            <label class="field-label" for="editMemTitle" ${lblStyle}>${isMomMode ? 'العنوان أو الكلام الرئيسي' : 'العنوان'}</label>
            <input id="editMemTitle" class="input" ${inpStyle} required maxlength="120" value="${DarState.esc(m.title || '')}" />
          </div>
          <div class="field">
            <label class="field-label" for="editMemBody" ${lblStyle}>${isMomMode ? 'تفاصيل إضافية (اختياري)' : 'التفاصيل'}</label>
            <textarea id="editMemBody" class="textarea" rows="3" ${isMomMode ? 'style="font-size:20px;line-height:1.55;min-height:92px;"' : ''} placeholder="أضف تفاصيل أو نص المنشور...">${DarState.esc(m.body || '')}</textarea>
          </div>
          ${isMomMode ? '' : `
            <div class="field">
              <label class="field-label" for="editMemDate">تاريخ المناسبة</label>
              <input id="editMemDate" class="input" type="date" value="${DarState.esc(String(m.eventDate || '').slice(0, 10))}" />
            </div>
          `}
          <div class="field">
            <label class="field-label" ${lblStyle}>الصورة أو الفيديو المرفق (اختياري)</label>
            <div id="editMemImgPreview" style="margin-bottom:8px;">
              ${hasCurrentImage ? `
                <div style="display:flex;align-items:center;gap:10px;background:var(--bg-subtle);padding:8px 10px;border-radius:12px;">
                  <img src="${DarState.esc(m.imageUrl)}" style="width:58px;height:58px;object-fit:cover;border-radius:10px;" alt="" />
                  <span class="text-xs text-muted" style="flex:1;${isMomMode ? 'font-size:15px;font-weight:700;' : ''}">الصورة الحالية محفوظة</span>
                  <button type="button" class="btn btn-danger-soft btn-xs" onclick="DarViews.DarHub.clearEditMemoryImg()">🗑️ إزالة</button>
                </div>
              ` : hasCurrentVideo ? `
                <div style="background:var(--bg-subtle);padding:8px 10px;border-radius:12px;display:grid;gap:8px;">
                  <video src="${DarState.esc(m.imageUrl)}" controls playsinline preload="none" style="width:100%;max-height:180px;border-radius:10px;background:#000;"></video>
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                    <span class="text-xs text-muted" style="${isMomMode ? 'font-size:15px;font-weight:700;' : ''}">🎬 الفيديو الحالي محفوظ</span>
                    <button type="button" class="btn btn-danger-soft btn-xs" onclick="DarViews.DarHub.clearEditMemoryImg()">🗑️ إزالة</button>
                  </div>
                </div>
              ` : m.imageUrl ? `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;background:var(--bg-subtle);padding:8px 10px;border-radius:12px;">
                  <span class="text-xs text-muted">مرفق وسائط حالي محفوظ</span>
                  <button type="button" class="btn btn-danger-soft btn-xs" onclick="DarViews.DarHub.clearEditMemoryImg()">🗑️ إزالة</button>
                </div>
              ` : ''}
            </div>
            ${isMomMode ? `
              <label class="mom-photo-pick-btn" style="padding:12px 14px;">
                <input id="editMemImgInput" type="file" accept="image/*,video/*" class="hidden" onchange="DarViews.DarHub.onPickEditMemoryImg(this)" />
                <span style="font-size:26px;line-height:1;">📸🎬</span>
                <span style="text-align:right;flex:1;">
                  <strong style="display:block;font-size:17px;color:#78350F;">تغيير أو إضافة صورة أو فيديو</strong>
                  <span style="display:block;font-size:13px;font-weight:700;color:#92400E;">من الألبوم أو الكاميرا</span>
                </span>
              </label>
            ` : `
              <input id="editMemImgInput" type="file" accept="image/*,video/*" class="input" onchange="DarViews.DarHub.onPickEditMemoryImg(this)" />
            `}
          </div>
          <div style="display:flex;gap:8px;">
            <button type="submit" id="editMemSaveBtn" class="btn btn-primary" style="flex:1;${isMomMode ? 'padding:16px;font-size:20px;font-weight:800;border-radius:16px;' : ''}">حفظ التعديلات ✓</button>
            <button type="button" class="btn btn-soft" style="${isMomMode ? 'padding:16px;font-size:18px;font-weight:800;border-radius:16px;' : ''}" onclick="DarUI.closeSheet()">إلغاء</button>
          </div>
        </form>
      `
    });
  }

  async function onPickEditMemoryImg(input) {
    const file = input && input.files && input.files[0];
    if (!file) return;
    const isVideo = Boolean(
      (file.type && file.type.startsWith('video/')) ||
      /\.(mp4|mov|m4v|webm|3gp|mkv)$/i.test(file.name || '')
    );
    const prev = document.getElementById('editMemImgPreview');

    if (isVideo) {
      if (file.size > MAX_VIDEO_BYTES) {
        if (input) input.value = '';
        DarUI.toast('حجم الفيديو يتجاوز 20 ميجا، اختر مقطعاً أقصر 🎬');
        return;
      }
      revokeEditMemPreviewUrl();
      const previewUrl = URL.createObjectURL(file);
      editMemMediaState = { mode: 'replace_video', url: '', file, previewUrl };
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
      if (prev) {
        prev.innerHTML = `
          <div style="background:#ECFDF5;padding:8px 10px;border-radius:12px;border:1px solid #A7F3D0;display:grid;gap:8px;">
            <video src="${previewUrl}" controls playsinline preload="metadata" style="width:100%;max-height:180px;border-radius:10px;background:#000;"></video>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <span class="text-xs font-bold" style="color:#065F46;">🎬 تم تجهيز الفيديو الجديد (${sizeMb} ميجا) ✓</span>
              <button type="button" class="btn btn-danger-soft btn-xs" onclick="DarViews.DarHub.clearEditMemoryImg()">🗑️ إزالة</button>
            </div>
          </div>
        `;
      }
      return;
    }

    try {
      revokeEditMemPreviewUrl();
      const res = await DarState.compressImage(file, 1200, 0.82);
      const dataUrl = (res && typeof res === 'object' && res.dataUrl) ? res.dataUrl : String(res || '');
      editMemMediaState = { mode: 'replace', url: dataUrl, file: null, previewUrl: '' };
      if (prev) {
        prev.innerHTML = `
          <div style="display:flex;align-items:center;gap:10px;background:#ECFDF5;padding:8px 10px;border-radius:12px;border:1px solid #A7F3D0;">
            <img src="${dataUrl}" style="width:52px;height:52px;object-fit:cover;border-radius:10px;" alt="" />
            <span class="text-xs font-bold" style="color:#065F46;flex:1;">تم تجهيز الصورة الجديدة ✓</span>
            <button type="button" class="btn btn-danger-soft btn-xs" onclick="DarViews.DarHub.clearEditMemoryImg()">🗑️ إزالة</button>
          </div>
        `;
      }
    } catch (e) {
      DarUI.toast('تعذر قراءة الملف المختار');
    }
  }

  function clearEditMemoryImg() {
    revokeEditMemPreviewUrl();
    editMemMediaState = { mode: 'remove', url: '', file: null, previewUrl: '' };
    const prev = document.getElementById('editMemImgPreview');
    if (prev) prev.innerHTML = '<div class="text-xs text-muted">سيتم إزالة المرفق عند الحفظ</div>';
    const inp = document.getElementById('editMemImgInput');
    if (inp) inp.value = '';
  }

  async function submitEditMemory(e, memoryId) {
    e.preventDefault();
    const btn = document.getElementById('editMemSaveBtn');
    const isVideoUpload = editMemMediaState.mode === 'replace_video' && editMemMediaState.file;
    if (btn) { btn.disabled = true; btn.textContent = isVideoUpload ? 'جاري رفع الفيديو وحفظ التعديل...' : 'جاري الحفظ...'; }
    try {
      const title = document.getElementById('editMemTitle')?.value.trim() || '';
      const body = document.getElementById('editMemBody')?.value.trim() || '';
      const kind = document.getElementById('editMemKind')?.value || 'ذكريات';
      const eventDate = document.getElementById('editMemDate')?.value || '';
      let imageUrl;
      if (editMemMediaState.mode === 'remove') {
        imageUrl = '';
      } else if (isVideoUpload) {
        imageUrl = await DarAPI.uploadMediaFile(editMemMediaState.file, 'memories', 'memory_edit');
      } else if (editMemMediaState.mode === 'replace' && editMemMediaState.url) {
        imageUrl = await DarAPI.uploadMedia(editMemMediaState.url, 'memories', 'memory_edit.jpg');
      }
      await DarAPI.updateMemory(memoryId, { title, body, kind, eventDate, imageUrl });
      revokeEditMemPreviewUrl();
      editMemMediaState = { mode: 'keep', url: '', file: null, previewUrl: '' };
      DarUI.closeSheet();
      DarUI.playSound('correct');
      DarUI.toast('تم حفظ تعديل المنشور ✓');
      await DarApp.refreshData(false);
    } catch (err) {
      DarUI.toast(err.message || 'تعذر حفظ التعديلات');
      if (btn) { btn.disabled = false; btn.textContent = 'حفظ التعديلات ✓'; }
    }
  }

  function onChangeMemMajlis() {
    const sel = document.getElementById('memMajlis');
    const majlis = sel ? sel.value : 'all';
    const meta = getMajlisBannerMeta(majlis);
    const banner = document.getElementById('memMajlisBanner');
    const btn = document.getElementById('memPublishBtn');
    if (banner) {
      banner.className = `majlis-privacy-banner tone-${meta.tone}`;
      banner.textContent = meta.banner;
    }
    if (btn && !btn.disabled) {
      btn.textContent = meta.btn;
    }
  }

  function openNewMemorySheet(forcedMajlis = '') {
    const isV40 = DarState.isNewsV40EnabledForUser ? DarState.isNewsV40EnabledForUser() : false;
    const isStaff = DarState.isStaff();
    const postable = [
      { id: 'all', label: '🌿 ساحة الدار (مشتركة للجميع — تهاني بدون دردشة)' },
      { id: 'male', label: '👨 مجلس الرجال (خاص بالرجال)' },
      { id: 'female', label: '👩 مجلس البنات والسيدات (خاص بالبنات)' }
    ].filter(x => DarState.canPostInMajlis(x.id));

    if (!postable.length) {
      DarUI.toast('اختر مجلسك أولاً (رجال أو بنات) لتتمكن من النشر 🔒');
      if (window.DarApp && DarApp.maybePromptProfileCompletion) {
        DarApp.maybePromptProfileCompletion();
      }
      return;
    }

    const allowedIds = postable.map(x => x.id);
    const targetMajlis = allowedIds.includes(forcedMajlis)
      ? forcedMajlis
      : (allowedIds.includes(activeMajlisTab) ? activeMajlisTab : postable[0].id);

    const bMeta = getMajlisBannerMeta(targetMajlis);
    pickedMemoryImg = '';
    pickedMemoryVideo = null;

    const kindOptionsHtml = isV40 ? `
      <option value="فرحة ومناسبة" ${targetMajlis === 'all' ? 'selected' : ''}>🎉 فرحة ومناسبة</option>
      <option value="فخر وإنجاز">🎓 فخر وإنجاز</option>
      <option value="لحظات مع الوالدة">💛 لحظات مع الوالدة</option>
      <option value="رحلات وكشتات" ${targetMajlis !== 'all' ? 'selected' : ''}>🏕️ رحلات وكشتات</option>
      <option value="أرشيف الذكريات">🕰️ أرشيف الذكريات</option>
      ${isStaff ? '<option value="إعلانات الدار">📢 إعلانات الدار (للإدارة)</option>' : ''}
    ` : `
      <option value="خبر" ${targetMajlis === 'all' ? 'selected' : ''}>📰 خبر جديد</option>
      <option value="مولود">🍼 بشارة مولود</option>
      <option value="ذكرى زواج">💍 ذكرى زواج</option>
      <option value="تخرج">🎓 تخرج / إنجاز</option>
      <option value="ذكريات" ${targetMajlis !== 'all' ? 'selected' : ''}>📸 ذكريات وجمعة</option>
    `;

    DarUI.openSheet({
      title: targetMajlis === 'all'
        ? 'مشاركة جديدة في ساحة الدار 🌿'
        : targetMajlis === 'female'
          ? 'نشر جديد في مجلس البنات والسيدات 👩'
          : 'نشر جديد في مجلس الرجال 👨',
      subtitle: 'يدعم الصور والفيديو المباشر بخصوصية كاملة حسب اختيارك',
      html: `
        <form onsubmit="DarViews.DarHub.submitMemory(event)" class="stack-md">
          <div id="memMajlisBanner" class="majlis-privacy-banner tone-${bMeta.tone}">
            ${bMeta.banner}
          </div>

          ${postable.length > 1 ? `
            <div class="field">
              <label class="field-label">مكان النشر (الخصوصية)</label>
              <select id="memMajlis" class="select" onchange="DarViews.DarHub.onChangeMemMajlis()">
                ${postable.map(opt => `
                  <option value="${opt.id}" ${opt.id === targetMajlis ? 'selected' : ''}>${opt.label}</option>
                `).join('')}
              </select>
            </div>
          ` : `<input id="memMajlis" type="hidden" value="${targetMajlis}" />`}

          <div class="grid-2">
            <div class="field">
              <label class="field-label">الفئة</label>
              <select id="memKind" class="select">
                ${kindOptionsHtml}
              </select>
            </div>
            <div class="field">
              <label class="field-label">التاريخ</label>
              <input id="memDate" class="input" type="date" value="${new Date().toISOString().slice(0, 10)}" />
            </div>
          </div>

          <div class="field">
            <label class="field-label">العنوان</label>
            <input id="memTitle" class="input" required placeholder="مثال: ألف مبروك المولود الجديد..." />
          </div>

          <div class="field">
            <label class="field-label">التفاصيل والتهنئة</label>
            <textarea id="memBody" class="textarea" placeholder="اكتب التفاصيل أو الدعاء..."></textarea>
          </div>

          ${targetMajlis === 'all' || postable.some(p => p.id === 'all') ? `
            <label style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;cursor:pointer;">
              <input id="memAnnual" type="checkbox" style="width:18px;height:18px;" />
              <span>حفظها كمناسبة سنوية (تظهر في شريط العدّ التنازلي بساحة الدار)</span>
            </label>
          ` : `<input id="memAnnual" type="checkbox" class="hidden" />`}

          <div class="stack-sm">
            <label class="field-label" style="margin:0;">إرفاق صورة أو فيديو (اختياري — حتى 20 م.ب)</label>
            <div class="media-pick-grid">
              <button type="button" class="media-pick-btn tone-rec" onclick="DarViews.DarHub.openInlineRecorder('memory')">
                <span>🎥</span>
                <strong>تصوير فيديو</strong>
              </button>
              <label class="media-pick-btn">
                <span>📸</span>
                <strong>تصوير صورة</strong>
                <input type="file" accept="image/*" capture="environment" class="hidden" onchange="DarViews.DarHub.onPickMemoryImg(event)" />
              </label>
              <label class="media-pick-btn">
                <span>🖼️</span>
                <strong>الاستوديو</strong>
                <input type="file" accept="image/*,video/*" class="hidden" onchange="DarViews.DarHub.onPickMemoryImg(event)" />
              </label>
            </div>
            <input id="nativeVidCap_memory" type="file" accept="video/*" capture="environment" class="hidden" onchange="DarViews.DarHub.onPickMemoryImg(event)" />
            <div id="inlineRecBox_memory" class="hidden"></div>
            <p id="memImgLbl" class="text-xs font-bold text-muted" style="margin:0;text-align:center;">💡 التصوير من داخل المنصة يضغط الفيديو تلقائياً بجودة عالية ليرتفع بسرعة</p>
            <div id="memMediaPreview" class="hidden" style="text-align:center;"></div>
          </div>

          <button type="submit" id="memPublishBtn" class="btn btn-primary btn-block" style="padding:14px;">${bMeta.btn}</button>
        </form>
      `
    });
  }

  // ================= In-Platform Live Camera Video Recorder (MediaRecorder + Native Fallback) =================
  function formatRecTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function isVideoFile(file) {
    if (!file) return false;
    if (String(file.type || '').toLowerCase().startsWith('video/')) return true;
    return /\.(mp4|mov|webm|m4v|3gp|mkv|ogv)$/i.test(String(file.name || ''));
  }

  let lastPreviewObjUrl = '';
  function makePreviewObjUrl(file) {
    if (lastPreviewObjUrl) {
      try { URL.revokeObjectURL(lastPreviewObjUrl); } catch (e) {}
    }
    lastPreviewObjUrl = URL.createObjectURL(file);
    return lastPreviewObjUrl;
  }

  function pickRecorderMime() {
    if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return '';
    const isApple = /iPad|iPhone|iPod|Macintosh/i.test(navigator.userAgent || '') && !/Chrome|Android/i.test(navigator.userAgent || '');
    // Prefer WebM on Android/Chrome (rock-solid seeking & preview) and MP4 on Apple Safari
    const candidates = isApple
      ? ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm']
      : ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
    return candidates.find(m => MediaRecorder.isTypeSupported(m)) || '';
  }

  async function openInlineRecorder(target = 'memory', facing = null) {
    stopInlineRecorder(true);
    recTarget = target === 'mom' ? 'mom' : 'memory';
    if (facing) recFacing = facing;
    const box = document.getElementById(`inlineRecBox_${recTarget}`);
    if (!box) return;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      const fallbackInp = document.getElementById(`nativeVidCap_${recTarget}`);
      if (fallbackInp) fallbackInp.click();
      return;
    }

    try {
      recStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: recFacing }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: true
      });
    } catch (err) {
      // Fallback cleanly to native mobile video camera picker
      const fallbackInp = document.getElementById(`nativeVidCap_${recTarget}`);
      if (fallbackInp) {
        DarUI.toast('جاري فتح كاميرا الفيديو بالجوال...');
        fallbackInp.click();
      } else {
        DarUI.toast('يرجى السماح بصلاحية الكاميرا والميكروفون للتصوير');
      }
      return;
    }

    box.className = 'rec-camera-box';
    box.innerHTML = `
      <div class="rec-video-wrap">
        <video id="inlineRecLive" class="rec-live-video" autoplay muted playsinline></video>
        <div id="inlineRecBadge" class="rec-timer-badge hidden">
          <span class="rec-red-dot"></span>
          <span id="inlineRecTimer">00:00</span>
        </div>
        <button type="button" class="rec-flip-btn" onclick="DarViews.DarHub.flipInlineCamera()" title="تبديل الكاميرا">🔄</button>
      </div>
      <div class="rec-controls-row">
        <button type="button" id="inlineRecToggleBtn" class="btn btn-danger btn-sm" style="flex:1;font-weight:800;" onclick="DarViews.DarHub.toggleInlineRecording()">
          🔴 ابدأ التصوير الآن
        </button>
        <button type="button" class="btn btn-soft btn-sm" onclick="DarViews.DarHub.stopInlineRecorder(true)">إلغاء</button>
      </div>
    `;
    const vidEl = document.getElementById('inlineRecLive');
    if (vidEl) {
      vidEl.srcObject = recStream;
      vidEl.play().catch(() => {});
    }
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function flipInlineCamera() {
    if (recMedia && recMedia.state === 'recording') {
      DarUI.toast('أوقف التسجيل أولاً قبل تبديل الكاميرا');
      return;
    }
    const nextFacing = recFacing === 'environment' ? 'user' : 'environment';
    openInlineRecorder(recTarget, nextFacing);
  }

  function toggleInlineRecording() {
    if (recMedia && recMedia.state === 'recording') {
      stopInlineRecorder(false);
      return;
    }
    if (!recStream) return;
    recChunks = [];
    recSeconds = 0;
    const mimeType = pickRecorderMime();
    const opts = { videoBitsPerSecond: 1800000, audioBitsPerSecond: 96000 };
    if (mimeType) opts.mimeType = mimeType;

    try {
      recMedia = new MediaRecorder(recStream, opts);
    } catch (e) {
      recMedia = new MediaRecorder(recStream);
    }

    recMedia.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) recChunks.push(ev.data);
    };

    recMedia.onstop = () => {
      const savedTarget = recTarget;
      const chunks = recChunks.slice();
      const rawMime = (recMedia && recMedia.mimeType) || mimeType || 'video/webm';
      const baseMime = rawMime.split(';')[0].trim() || 'video/webm';
      releaseRecResources();
      if (!chunks.length) {
        DarUI.toast('لم يتم التقاط الفيديو — جرّب التصوير لمدة ثانيتين على الأقل');
        return;
      }
      const blob = new Blob(chunks, { type: baseMime });
      const ext = baseMime.includes('mp4') ? 'mp4' : 'webm';
      const file = new File([blob], `dar_video_${Date.now()}.${ext}`, { type: baseMime });
      if (savedTarget === 'mom') onPickMomProofImg(file);
      else onPickMemoryImg(file);
    };

    // Single contiguous recording produces clean duration/metadata for immediate preview playback
    recMedia.start();
    const badge = document.getElementById('inlineRecBadge');
    const tEl = document.getElementById('inlineRecTimer');
    const btn = document.getElementById('inlineRecToggleBtn');
    if (badge) badge.classList.remove('hidden');
    if (tEl) tEl.textContent = '00:00';
    if (btn) {
      btn.className = 'btn btn-success btn-sm';
      btn.textContent = '⏹️ إيقاف ومعاينة الفيديو';
    }
    if (recTimer) clearInterval(recTimer);
    recTimer = setInterval(() => {
      recSeconds += 1;
      const el = document.getElementById('inlineRecTimer');
      if (el) el.textContent = formatRecTime(recSeconds);
      // Soft safety stop around 3.5 minutes (~45 MB at 1.8 Mbps)
      if (recSeconds >= 210) {
        stopInlineRecorder(false);
      }
    }, 1000);
  }

  function releaseRecResources() {
    if (recTimer) { clearInterval(recTimer); recTimer = null; }
    if (recStream) {
      try { recStream.getTracks().forEach(t => t.stop()); } catch (e) {}
      recStream = null;
    }
    recMedia = null;
    recChunks = [];
    ['memory', 'mom'].forEach(k => {
      const box = document.getElementById(`inlineRecBox_${k}`);
      if (box) { box.innerHTML = ''; box.className = 'hidden'; }
    });
  }

  function stopInlineRecorder(discard = true) {
    if (recMedia && recMedia.state === 'recording') {
      if (discard) {
        recMedia.onstop = null;
        try { recMedia.stop(); } catch (e) {}
        releaseRecResources();
      } else {
        try { recMedia.stop(); } catch (e) { releaseRecResources(); }
      }
      return;
    }
    releaseRecResources();
  }

  function clearPickedMemoryMedia() {
    pickedMemoryImg = '';
    pickedMemoryVideo = null;
    const lbl = document.getElementById('memImgLbl');
    const prev = document.getElementById('memMediaPreview');
    if (lbl) lbl.textContent = '💡 التصوير من داخل المنصة يضغط الفيديو تلقائياً بجودة عالية ليرتفع بسرعة';
    if (prev) { prev.innerHTML = ''; prev.classList.add('hidden'); }
  }

  function renderVideoPreviewInBox(containerEl, file, target) {
    if (!containerEl) return;
    const objUrl = makePreviewObjUrl(file);
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    const vidId = `darPrevVid_${target}`;
    containerEl.innerHTML = `
      <div class="card card-compact stack-sm" style="background:#0B1222;border-color:var(--se-blue-600);padding:10px;">
        <div class="row-between" style="color:#FFFFFF;">
          <strong class="text-xs">🎬 معاينة الفيديو قبل الإرسال (${mb} م.ب)</strong>
          <span class="badge badge-success" style="font-size:10px;">جاهز للمشاهدة</span>
        </div>
        <video id="${vidId}" class="feed-video" style="max-height:240px;" controls playsinline preload="auto"></video>
        <div style="display:flex;gap:6px;">
          <button type="button" class="btn btn-soft btn-xs" style="flex:1;" onclick="DarViews.DarHub.openInlineRecorder('${target}')">🔄 إعادة التصوير</button>
          <button type="button" class="btn btn-danger-soft btn-xs" onclick="DarViews.DarHub.${target === 'mom' ? 'clearPickedMomMedia' : 'clearPickedMemoryMedia'}()">🗑️ إزالة</button>
        </div>
      </div>
    `;
    containerEl.classList.remove('hidden');
    const v = document.getElementById(vidId);
    if (v) {
      v.src = objUrl;
      v.load();
      v.addEventListener('loadedmetadata', () => {
        try { if (v.currentTime === 0) v.currentTime = 0.05; } catch (e) {}
      }, { once: true });
    }
    setTimeout(() => {
      try { containerEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
    }, 80);
  }

  function clearPickedMomMedia() {
    pickedMomProofImg = '';
    pickedMomProofVideo = null;
    const lbl = document.getElementById('momProofImgLbl');
    const prev = document.getElementById('momMediaPreview');
    if (lbl) lbl.textContent = 'اختياري — الفيديو حتى 20 م.ب (التصوير المباشر يُضغط تلقائياً)';
    if (prev) { prev.innerHTML = ''; prev.classList.add('hidden'); }
  }

  async function onPickMemoryImg(e) {
    const file = e && e.target && e.target.files ? e.target.files[0] : e;
    if (!file) return;
    stopInlineRecorder(true);
    const lbl = document.getElementById('memImgLbl');
    const prev = document.getElementById('memMediaPreview');

    if (isVideoFile(file)) {
      if (file.size > MAX_VIDEO_BYTES) {
        pickedMemoryVideo = null;
        if (lbl) lbl.textContent = '⚠️ الفيديو أكبر من 20 م.ب — صوّر من داخل المنصة ليُضغط تلقائياً';
        if (prev) { prev.innerHTML = ''; prev.classList.add('hidden'); }
        DarUI.toast('حجم الفيديو أكبر من 20 ميقابايت — استخدم «تصوير فيديو» داخل المنصة للضغط التلقائي');
        return;
      }
      pickedMemoryImg = '';
      pickedMemoryVideo = file;
      const mb = (file.size / (1024 * 1024)).toFixed(1);
      if (lbl) lbl.textContent = `🎬 تم تجهيز الفيديو (${mb} م.ب) — يمكنك مشاهدته بالأسفل قبل النشر ✓`;
      renderVideoPreviewInBox(prev, file, 'memory');
      return;
    }

    pickedMemoryVideo = null;
    if (lbl) lbl.textContent = 'جاري ضغط الصورة...';
    const { dataUrl } = await DarState.compressImage(file, 1080, 0.78);
    pickedMemoryImg = dataUrl;
    if (lbl) lbl.textContent = `✓ تم تجهيز الصورة`;
    if (prev) {
      prev.innerHTML = `
        <div class="stack-sm" style="align-items:center;">
          <img src="${dataUrl}" alt="" style="max-height:180px;max-width:100%;border-radius:14px;object-fit:cover;" />
          <button type="button" class="btn btn-danger-soft btn-xs" onclick="DarViews.DarHub.clearPickedMemoryMedia()">🗑️ إزالة الصورة</button>
        </div>
      `;
      prev.classList.remove('hidden');
    }
  }

  async function submitMemory(e) {
    e.preventDefault();
    const majlisEl = document.getElementById('memMajlis');
    const majlis = majlisEl ? majlisEl.value : 'all';
    const kind = document.getElementById('memKind').value;
    const title = document.getElementById('memTitle').value.trim();
    const body = document.getElementById('memBody').value.trim();
    const eventDate = document.getElementById('memDate').value || new Date().toISOString().slice(0, 10);
    const isAnnualEl = document.getElementById('memAnnual');
    const isAnnual = Boolean(isAnnualEl && isAnnualEl.checked && majlis === 'all');
    if (!title) return;
    const bMeta = getMajlisBannerMeta(majlis);
    const btn = document.getElementById('memPublishBtn');
    if (btn) {
      btn.disabled = true;
      btn.textContent = pickedMemoryVideo ? 'جاري رفع الفيديو ونشره... ⏳' : 'جاري النشر...';
    }
    try {
      await DarAPI.addMemory({ kind, title, body, eventDate, isAnnual, majlis, imageDataUrl: pickedMemoryImg, mediaFile: pickedMemoryVideo });
      pickedMemoryImg = '';
      pickedMemoryVideo = null;
      activeMajlisTab = majlis;
      DarUI.closeSheet();
      if (kind === 'مولود' || kind === 'تخرج' || kind === 'ذكرى زواج') DarUI.celebrate();
      else DarUI.playSound('correct');
      DarUI.toast(bMeta.toast);
      await DarApp.refreshData(false);
    } catch (err) {
      DarUI.toast(err.message || 'تعذر النشر — حاول مرة ثانية');
      if (btn) {
        btn.disabled = false;
        btn.textContent = bMeta.btn;
      }
    }
  }

  async function togglePinMemory(memoryId, nextPinned) {
    if (!DarState.isStaff()) {
      DarUI.toast('تثبيت المنشورات مخصص للأدمن والمشرفين فقط');
      return;
    }
    try {
      await DarAPI.updateMemoryMeta(memoryId, { pinned: Boolean(nextPinned) });
      DarUI.playSound('point');
      DarUI.toast(nextPinned ? '📌 تم تثبيت المنشور في أعلى المجلس ✓' : 'تم إلغاء تثبيت المنشور ✓');
      await DarApp.refreshData(false);
    } catch (err) {
      DarUI.toast(err.message || 'تعذر تحديث التثبيت');
    }
  }

  function openMoveMemorySheet(memoryId) {
    if (!DarState.isStaff()) {
      DarUI.toast('نقل المنشورات بين المجالس مخصص للأدمن والمشرفين فقط');
      return;
    }
    const raw = (DarState.state.data.memories || []).find(x => String(x.id) === String(memoryId));
    if (!raw) return;
    const m = DarState.parseMemory(raw);
    const options = [
      { id: 'all', icon: '🌿', title: 'ساحة الدار (العام)', sub: 'يظهر للجميع — تفاعلات فقط بدون تعليقات' },
      { id: 'male', icon: '👨', title: 'مجلس الرجال', sub: 'يظهر للرجال ومن لديه صلاحية المجلسين فقط' },
      { id: 'female', icon: '👩', title: 'مجلس البنات والسيدات', sub: 'يظهر للبنات والسيدات ومن لديه صلاحية المجلسين فقط' }
    ];

    DarUI.openSheet({
      title: '🔄 نقل المنشور لمجلس آخر',
      subtitle: m.title,
      html: `
        <div class="stack-sm">
          ${options.map(opt => {
            const isCur = m.majlis === opt.id;
            return `
              <button type="button" class="card card-compact" style="text-align:right;cursor:pointer;display:flex;align-items:center;gap:12px;border:2px solid ${isCur ? 'var(--se-blue-600)' : 'var(--border-subtle)'};background:${isCur ? '#EFF6FF' : '#FFFFFF'};"
                onclick="DarViews.DarHub.submitMoveMemory('${m.id}', '${opt.id}')">
                <span style="font-size:24px;flex-shrink:0;">${opt.icon}</span>
                <div style="flex:1;min-width:0;">
                  <div class="font-bold text-sm" style="color:var(--se-navy-900);">${opt.title}${isCur ? ' (الحالي)' : ''}</div>
                  <div class="text-xs text-muted">${opt.sub}</div>
                </div>
                ${isCur ? '<span class="badge badge-navy">حالي</span>' : '<span class="text-xs font-bold" style="color:var(--se-blue-600);">نقل ←</span>'}
              </button>
            `;
          }).join('')}
        </div>
      `
    });
  }

  async function submitMoveMemory(memoryId, newMajlis) {
    if (!DarState.isStaff()) return;
    try {
      await DarAPI.updateMemoryMeta(memoryId, { majlis: newMajlis });
      DarUI.closeSheet();
      DarUI.playSound('correct');
      const lbl = newMajlis === 'male' ? 'مجلس الرجال' : newMajlis === 'female' ? 'مجلس البنات والسيدات' : 'ساحة الدار (العام)';
      DarUI.toast(`🔄 تم نقل المنشور إلى «${lbl}» ✓`);
      activeMajlisTab = newMajlis;
      await DarApp.refreshData(false);
    } catch (err) {
      DarUI.toast(err.message || 'تعذر نقل المنشور');
    }
  }

  async function confirmDeleteMemory(memoryId) {
    const raw = (DarState.state.data.memories || []).find(x => String(x.id) === String(memoryId));
    if (!raw) return;
    const m = DarState.parseMemory(raw);
    if (!DarState.canDeleteMemory(m)) {
      DarUI.toast('لا تملك صلاحية حذف هذا المنشور');
      return;
    }
    if (!confirm(`هل أنت متأكد من حذف المنشور «${m.title}» نهائياً؟`)) return;
    try {
      await DarAPI.deleteMemory(memoryId);
      DarUI.toast('🗑️ تم حذف المنشور بنجاح ✓');
      await DarApp.refreshData(false);
    } catch (err) {
      DarUI.toast(err.message || 'تعذر حذف المنشور');
    }
  }

  async function react(memoryId, emoji) {
    await DarAPI.toggleMemoryReaction(memoryId, emoji);
    DarUI.playSound('point');
    render();
  }

  async function comment(e, memoryId) {
    e.preventDefault();
    const inp = document.getElementById('memSheetCmtInput');
    const text = inp ? inp.value.trim() : '';
    if (!text) return;
    const replyTo = (activeCommentReply && String(activeCommentReply.memoryId) === String(memoryId))
      ? {
        author: activeCommentReply.author,
        displayName: activeCommentReply.displayName,
        snippet: activeCommentReply.snippet
      }
      : null;
    try {
      await DarAPI.addMemoryComment(memoryId, text, replyTo ? { replyTo } : {});
      activeCommentReply = null;
      DarUI.playSound('point');
      render();
      openCommentsSheet(memoryId);
    } catch (err) {
      DarUI.toast(err.message || 'تعذر إضافة التعليق');
    }
  }

  // ================= 3. الجمعات العائلية والضيافة والتصويت =================
  function renderGatherings() {
    const list = DarState.state.data.gatherings || [];
    const me = DarState.state.currentUser.name;
    const activePoll = (DarState.state.data.polls || []).find(p => p.isActive) || (DarState.state.data.polls || [])[0];

    const pollHtml = activePoll ? (() => {
      const votes = activePoll.votes || {};
      const myVote = votes[me] || '';
      const total = Object.keys(votes).length;
      return `
        <section class="card stack-sm">
          <div class="row-between">
            <span class="badge badge-gold">تصويت عائلي سريع</span>
            <button class="section-action" onclick="DarViews.Home.openNewPollSheet()">+ تصويت جديد</button>
          </div>
          <h3 style="margin:2px 0 4px;font-size:15px;font-weight:700;">${DarState.esc(activePoll.question)}</h3>
          <div class="stack-sm">
            ${(activePoll.options || []).map(opt => {
              const cnt = Object.values(votes).filter(v => v === opt.id).length;
              const pct = total > 0 ? Math.round((cnt / total) * 100) : 0;
              const isMine = myVote === opt.id;
              return `
                <button class="poll-option ${isMine ? 'voted' : ''}" onclick="DarViews.Home.vote('${activePoll.id}','${DarState.esc(opt.id)}')">
                  <div class="poll-fill" style="width:${total > 0 ? pct : 0}%;"></div>
                  <div class="poll-option-inner">
                    <span>${isMine ? '✓ ' : ''}${DarState.esc(opt.label)}</span>
                    <span class="text-xs text-muted">${total > 0 ? `${pct}% (${cnt})` : ''}</span>
                  </div>
                </button>`;
            }).join('')}
          </div>
          <p class="text-xs text-muted" style="margin:0;">إجمالي الأصوات: ${total}</p>
        </section>`;
    })() : '';

    return `
      ${pollHtml}
      <div class="row-between">
        <div>
          <h2 style="margin:0;font-size:18px;font-weight:800;">الجمعات والضيافة</h2>
          <p class="text-xs text-muted" style="margin:2px 0 0;">تأكيد الحضور وحجز أصناف الضيافة بلمسة</p>
        </div>
        <button class="btn btn-primary btn-sm" onclick="DarViews.DarHub.openNewGatheringSheet()">
          ${DarIcons.get('plus', 15)}
          <span>جمعة جديدة</span>
        </button>
      </div>

      ${list.length === 0
        ? '<div class="card" style="text-align:center;padding:28px;">لا توجد جمعة مجدولة حالياً</div>'
        : list.map(g => {
            const myRsvp = (g.rsvps || {})[me] || '';
            const yes = Object.entries(g.rsvps || {}).filter(([, v]) => v === 'yes').map(([k]) => k);
            const maybe = Object.entries(g.rsvps || {}).filter(([, v]) => v === 'maybe').map(([k]) => k);
            return `
              <article class="card stack-md">
                <div>
                  <span class="badge ${g.isActive ? 'badge-success' : 'badge-navy'}">${g.isActive ? 'الجمعة القادمة' : 'أرشيف'}</span>
                  <h3 style="margin:6px 0 3px;font-size:16px;font-weight:800;">${DarState.esc(g.title)}</h3>
                  <p class="text-xs text-muted" style="margin:0;">${DarState.esc(g.location)} • ${DarState.formatDateTimeAr(g.eventDatetime)}</p>
                  ${g.notes ? `<p class="text-xs" style="margin:6px 0 0;">${DarState.esc(g.notes)}</p>` : ''}
                </div>

                <div class="rsvp-bar">
                  <button class="rsvp-btn ${myRsvp === 'yes' ? 'active-yes' : ''}" onclick="DarViews.Home.rsvp('${g.id}', 'yes')">جاي ✓</button>
                  <button class="rsvp-btn ${myRsvp === 'maybe' ? 'active-maybe' : ''}" onclick="DarViews.Home.rsvp('${g.id}', 'maybe')">يمكن</button>
                  <button class="rsvp-btn ${myRsvp === 'no' ? 'active-no' : ''}" onclick="DarViews.Home.rsvp('${g.id}', 'no')">معتذر</button>
                </div>

                <div class="text-xs text-muted">
                  <div>جايين (${yes.length}): <strong style="color:var(--navy-900);">${DarState.esc(yes.join('، ') || '—')}</strong></div>
                  ${maybe.length ? `<div>يمكن (${maybe.length}): ${DarState.esc(maybe.join('، '))}</div>` : ''}
                </div>

                <div class="hosp-list">
                  ${(g.hospitality || []).map(h => `
                    <div class="hosp-row">
                      <span class="text-sm font-bold">${DarState.esc(h.item)}</span>
                      ${h.claimedBy
                        ? `<button class="badge badge-success" onclick="DarViews.Home.toggleHospitality('${g.id}','${DarState.esc(h.id)}')">تكفّل بها ${DarState.esc(h.claimedBy)}${h.claimedBy === me ? ' ✕' : ''}</button>`
                        : `<button class="btn btn-outline btn-xs" onclick="DarViews.Home.toggleHospitality('${g.id}','${DarState.esc(h.id)}')">أبشر عليّ</button>`}
                    </div>
                  `).join('')}
                </div>
              </article>
            `;
          }).join('')}
    `;
  }

  function openNewGatheringSheet() {
    const dtDefault = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 16);
    DarUI.openSheet({
      title: 'تحديد موعد جمعة عائلية',
      subtitle: 'تظهر في ركن الجمعات ليؤكد الكل حضوره',
      html: `
        <form onsubmit="DarViews.DarHub.submitGathering(event)" class="stack-md">
          <div class="field">
            <label class="field-label">عنوان الجمعة</label>
            <input id="gathTitle" class="input" required placeholder="مثال: جمعة الخميس في بيت الوالدة" />
          </div>
          <div class="grid-2">
            <div class="field">
              <label class="field-label">المكان</label>
              <input id="gathLoc" class="input" value="بيت الوالدة حفظها الله" />
            </div>
            <div class="field">
              <label class="field-label">الموعد</label>
              <input id="gathDt" class="input" type="datetime-local" value="${dtDefault}" />
            </div>
          </div>
          <div class="field">
            <label class="field-label">أصناف الضيافة (صنف في كل سطر)</label>
            <textarea id="gathItems" class="textarea">القهوة والتمر\nالحلى\nالعشاء\nالفاكهة والعصائر</textarea>
          </div>
          <div class="field">
            <label class="field-label">ملاحظة (اختياري)</label>
            <input id="gathNotes" class="input" placeholder="مثال: حياكم الله بعد صلاة المغرب" />
          </div>
          <button type="submit" class="btn btn-primary btn-block">نشر موعد الجمعة</button>
        </form>
      `
    });
  }

  async function submitGathering(e) {
    e.preventDefault();
    const title = document.getElementById('gathTitle').value.trim();
    const location = document.getElementById('gathLoc').value.trim() || 'بيت الوالدة حفظها الله';
    const dtVal = document.getElementById('gathDt').value;
    const notes = document.getElementById('gathNotes').value.trim();
    const items = document.getElementById('gathItems').value.split('\n').map(s => s.trim()).filter(Boolean);
    if (!title) return;
    await DarAPI.createGathering({ title, location, eventDatetime: dtVal ? new Date(dtVal).toISOString() : new Date().toISOString(), notes, items });
    DarUI.closeSheet();
    DarUI.playSound('correct');
    DarUI.toast('تم نشر موعد الجمعة بنجاح ✓');
    await DarApp.refreshData(false);
  }

  function buildMemoryDeepLink(memoryId) {
    const base = String((window.DAR_CONFIG && window.DAR_CONFIG.APP_URL) || (window.location.origin + window.location.pathname)).replace(/\/+$/, '');
    return `${base}/#news/${encodeURIComponent(String(memoryId))}`;
  }

  function shareMemoryWhatsapp(memoryId) {
    const m = (DarState.state.data.memories || []).map(DarState.parseMemory).find(x => String(x.id) === String(memoryId));
    if (!m || !DarState.canAccessMajlis(m.majlis || 'all')) {
      DarUI.toast('تعذر العثور على المنشور');
      return;
    }
    const majLbl = m.majlis === 'male' ? 'مجلس الرجال ☕' : m.majlis === 'female' ? 'مجلس البنات 🌸' : 'ساحة الدار 🌿';
    const author = DarState.displayName(m.authorName);
    const snippet = m.body && m.body !== m.title ? `\n${String(m.body).trim().slice(0, 140)}${m.body.length > 140 ? '...' : ''}` : '';
    const link = buildMemoryDeepLink(m.id);
    const msg = `🌿 منشور من دار سَرَّة (${majLbl})\n*${m.title}* — بواسطة ${author}${snippet}\n\n🔗 افتح المنشور مباشرة في دار سَرَّة:\n${link}`;
    DarUI.openWhatsappShare(msg);
  }

  async function copyMemoryLink(memoryId) {
    const link = buildMemoryDeepLink(memoryId);
    try {
      if (DarUI.copy) {
        DarUI.copy(link, 'تم نسخ رابط المنشور 🔗');
      } else if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(link);
        DarUI.toast('تم نسخ رابط المنشور 🔗');
      }
    } catch (e) {
      DarUI.toast('الرابط: ' + link);
    }
  }

  function focusMemoryById(memoryId) {
    const m = (DarState.state.data.memories || []).map(DarState.parseMemory).find(x => String(x.id) === String(memoryId));
    if (!m) return;
    if (!DarState.canAccessMajlis(m.majlis || 'all')) {
      DarUI.toast('🔒 هذا المنشور خاص بمجلس آخر');
      return;
    }
    activeMajlisTab = m.majlis || 'all';
    memoryFilter = 'all';
    const isMomMode = Boolean(DarState.isMomViewMode && DarState.isMomViewMode());
    const fullList = isMomMode ? DarState.getVisibleMemories() : DarState.getVisibleMemories(activeMajlisTab);
    const targetIdx = fullList.findIndex(x => String(x.id) === String(m.id));
    const scopeKey = isMomMode ? 'mom_senior' : `${activeMajlisTab}:all`;
    if (targetIdx >= getNewsLimit(scopeKey)) {
      newsPageLimits[scopeKey] = targetIdx + 5;
      lastNewsHtml = '';
    }
    if (DarState.markMemoryRead) DarState.markMemoryRead(m.id);
    if (window.DarApp && DarApp.updateNavBadges) DarApp.updateNavBadges();
    render('news');
    setTimeout(() => {
      const card = document.getElementById('memCard_' + m.id);
      if (card) {
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        card.classList.add('feed-card-highlight');
        setTimeout(() => card.classList.remove('feed-card-highlight'), 3200);
      }
    }, 120);
  }

  const voiceTransPending = {};

  function getCachedVoiceTranscript(cacheKey) {
    const cleanKey = `voice_tr_${String(cacheKey || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)}`;
    return (DarState.state.data && DarState.state.data.settings && DarState.state.data.settings[cleanKey]) || '';
  }

  function renderVoiceTranscriptHtml(audioUrl, cacheKey) {
    if (!audioUrl || !cacheKey) return '';
    const cached = getCachedVoiceTranscript(cacheKey);
    const safeKey = DarState.esc(cacheKey);
    const safeUrl = encodeURIComponent(audioUrl);
    const busy = Boolean(voiceTransPending[cacheKey]);
    const canEdit = DarState.isAdmin() || DarState.isDeputyAdmin();
    if (cached) {
      return `
        <div class="voice-transcript-wrap">
          <div class="voice-transcript-box">
            <div class="voice-transcript-head">
              <span>📝 نص الصوت</span>
              <div style="display:flex;align-items:center;gap:5px;">
                ${canEdit ? `
                  <button type="button" class="btn btn-soft btn-xs" style="padding:2px 7px;font-size:10.5px;min-height:24px;" onclick="DarViews.DarHub.openEditVoiceTranscriptSheet('${safeKey}')">✏️ تعديل</button>
                  <button type="button" class="btn btn-soft btn-xs" style="padding:2px 7px;font-size:10.5px;min-height:24px;" ${busy ? 'disabled' : ''} title="إعادة التفريغ بالذكاء الاصطناعي" onclick="DarViews.DarHub.transcribePostAudio('${safeKey}', '${safeUrl}', true)">${busy ? '⏳' : '🔄'}</button>
                ` : ''}
                <span class="badge badge-navy" style="font-size:9.5px;padding:1px 6px;">BSM Ai</span>
              </div>
            </div>
            <p class="voice-transcript-text">${DarState.esc(cached)}</p>
          </div>
        </div>
      `;
    }
    return `
      <div class="voice-transcript-wrap">
        <button type="button" class="voice-transcript-btn" ${busy ? 'disabled' : ''} onclick="DarViews.DarHub.transcribePostAudio('${safeKey}', '${safeUrl}', false)">
          ${busy ? '⏳ جارٍ تفريغ الصوت بالذكاء الاصطناعي...' : '📝 اقرأ الصوت كنص (BSM Ai)'}
        </button>
      </div>
    `;
  }

  async function transcribePostAudio(cacheKey, encodedUrl, forceRefresh = false) {
    if (!cacheKey || !encodedUrl || voiceTransPending[cacheKey]) return;
    const audioUrl = decodeURIComponent(encodedUrl);
    voiceTransPending[cacheKey] = true;
    render();
    try {
      const res = await DarAPI.transcribeAudioWithAI(audioUrl, cacheKey, { forceRefresh: Boolean(forceRefresh) });
      if (res && res.transcript) {
        DarUI.playSound('point');
        DarUI.toast(res.cached ? 'تم عرض نص الصوت ✓' : 'تم تفريغ الصوت وحفظه للعائلة ✓');
      }
    } catch (err) {
      DarUI.toast(err.message || 'تعذر تفريغ الصوت حالياً');
    } finally {
      delete voiceTransPending[cacheKey];
      render();
    }
  }

  function openEditVoiceTranscriptSheet(cacheKey) {
    if (!DarState.isAdmin() && !DarState.isDeputyAdmin()) return;
    const current = getCachedVoiceTranscript(cacheKey);
    const safeKey = DarState.esc(cacheKey);
    DarUI.openSheet({
      title: '✏️ تعديل نص المقطع الصوتي',
      subtitle: 'النص المعدّل يظهر فوراً لجميع أفراد العائلة تحت المقطع الصوتي',
      html: `
        <div class="stack-md">
          <div class="field">
            <label class="field-label">النص الصحيح للمقطع الصوتي</label>
            <textarea id="editVoiceTranscriptInput" class="textarea" rows="4" placeholder="اكتب الكلام الصحيح هنا...">${DarState.esc(current)}</textarea>
          </div>
          <div class="grid-2" style="gap:8px;">
            <button type="button" class="btn btn-primary" onclick="DarViews.DarHub.saveEditedVoiceTranscript('${safeKey}')">حفظ التعديل ✓</button>
            <button type="button" class="btn btn-soft" onclick="DarUI.closeSheet()">إلغاء</button>
          </div>
        </div>
      `
    });
  }

  async function saveEditedVoiceTranscript(cacheKey) {
    const inp = document.getElementById('editVoiceTranscriptInput');
    if (!inp) return;
    const val = String(inp.value || '').trim();
    try {
      await DarAPI.saveVoiceTranscript(cacheKey, val);
      DarUI.closeSheet();
      DarUI.playSound('correct');
      DarUI.toast(val ? 'تم حفظ النص المعدّل للعائلة ✓' : 'تم حذف نص الصوت ✓');
      render();
    } catch (err) {
      DarUI.toast(err.message || 'تعذر حفظ التعديل');
    }
  }

  return {
    setSubTab,
    setMemoryFilter,
    setMajlisTab,
    loadMoreNews,
    onChangeMemMajlis,
    render,
    transcribePostAudio,
    openEditVoiceTranscriptSheet,
    saveEditedVoiceTranscript,
    renderMemoryCardHtml,
    openNewMomRequestSheet,
    toggleMomVoiceRec,
    openMomVoiceMessageSheet,
    onPickMomSharePhoto,
    clearMomSharePhoto,
    submitMomVoiceMessage,
    openMomVoiceCommentSheet,
    submitMomVoiceComment,
    selectMomKind,
    selectMomDuration,
    submitMomRequest,
    claimMomRequest,
    releaseMomRequest,
    completeMomRequest,
    openEditMomRequestSheet,
    submitEditMomRequest,
    deleteMomRequest,
    openMomUpdateSheet,
    onPickMomProofImg,
    submitMomUpdate,
    shareMomRequestWhatsapp,
    shareMemoryWhatsapp,
    copyMemoryLink,
    focusMemoryById,
    openCommentsSheet,
    openReactionsSheet,
    openBlessingsSheet,
    togglePresetBlessing,
    openNewMemorySheet,
    toggleV40PreviewMode,
    renderHomeCelebrationCarouselHtml,
    openCelebrationModal,
    setCelSlide,
    stepCelSlide,
    onCelSwipeStart,
    onCelSwipeEnd,
    toggleCelNewsCollapse,
    toggleCelebrationBlessing,
    openCelebrationGuestbookSheet,
    submitCelebrationWish,
    deleteCelebrationWish,
    openCelebrationsManagerSheet,
    confirmDeleteCelebration,
    openCelebrationEditorSheet,
    refreshCelEditorPreview,
    onPickCelPortrait,
    clearCelPortrait,
    onPickCelImg,
    resetCelDefaultImg,
    submitCelebrationConfig,
    togglePinMemory,
    openMoveMemorySheet,
    submitMoveMemory,
    openEditMemorySheet,
    onPickEditMemoryImg,
    clearEditMemoryImg,
    submitEditMemory,
    confirmDeleteMemory,
    toggleBirrExpand,
    openInlineRecorder,
    flipInlineCamera,
    toggleInlineRecording,
    stopInlineRecorder,
    clearPickedMemoryMedia,
    clearPickedMomMedia,
    onPickMemoryImg,
    submitMemory,
    react,
    comment,
    toggleCommentLike,
    replyToComment,
    cancelCommentReply,
    onCommentInput,
    pickMention,
    openNewGatheringSheet,
    submitGathering
  };
})();
