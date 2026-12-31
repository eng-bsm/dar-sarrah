/**
 * دار سَرَّة — Home View
 * Clean, Focused & Alive:
 * 1) Live Saudi Energy News & Activity Ticker («جديد الدار») — latest Mom requests, news, visible Qattat, latest player & top game scores
 * 2) Saudi Energy Navy Wave Wallet Summary Card
 * 3) Open Qattat (strictly privacy-scoped)
 * 4) Ultra-Simple Mom's Requests Card («طلبات الوالدة حفظها الله») with giant Voice CTA
 */
window.DarViews = window.DarViews || {};

window.DarViews.Home = (function () {
  function renderTickerHtml() {
    const feed = DarState.buildActivityFeed().slice(0, 10);
    if (!feed.length) return '';

    const chipsHtml = feed.map(item => `
      <button class="ticker-chip tone-${DarState.esc(item.tone || 'navy')}"
        onclick="DarApp.navigateToActivity({tab:'${DarState.esc(item.tab)}',subTab:'${DarState.esc(item.subTab || '')}',qattaCode:'${DarState.esc(item.qattaCode || '')}'})">
        <span>${item.icon}</span>
        <span class="ticker-chip-tag">${DarState.esc(item.tag)}</span>
        <span>${DarState.esc(item.text)}</span>
      </button>
    `).join('');

    const durSec = Math.max(30, feed.length * 7);

    return `
      <section class="news-ticker-shell" aria-label="شريط مستجدات دار سَرَّة">
        <button class="news-ticker-badge" onclick="DarApp.openNotificationsSheet()" title="عرض كل المستجدات">
          <span class="news-ticker-dot"></span>
          <span>جديد الدار</span>
        </button>
        <div class="news-ticker-viewport">
          <div class="news-ticker-track" style="--ticker-dur:${durSec}s;">
            <div class="news-ticker-group">${chipsHtml}</div>
            <div class="news-ticker-group" aria-hidden="true">${chipsHtml}</div>
          </div>
        </div>
      </section>
    `;
  }

  function renderOnlineInnerHtml() {
    const pv = DarState.getOnlinePrivacyView();
    const me = DarState.state.currentUser ? DarState.state.currentUser.name : '';
    const isMom = DarState.isMomAccount();
    const list = pv.visibleOnline.length
      ? pv.visibleOnline
      : (me ? [{ name: me, isMom, isAdmin: DarState.isAdmin(), tab: DarState.state.activeTab || 'home' }] : []);
    const totalCount = Math.max(list.length, pv.totalOnlineCount);

    if (isMom) {
      return `
        <div class="row-between" style="margin-bottom:10px;">
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="online-dot lg"></span>
            <strong class="mom-section-heading">المتواجدون من عيالكِ الآن (${totalCount})</strong>
          </div>
          <button class="btn btn-soft btn-sm" onclick="DarApp.openOnlineSheet()">عرض الكل</button>
        </div>
        <div class="online-chips-wrap">
          ${list.map(u => `
            <button class="online-chip mom-big-chip ${u.isMom ? 'is-mom' : ''}" onclick="DarApp.openOnlineSheet()">
              <span class="online-dot sm"></span>
              <span>${u.isMom ? '👑 ' : ''}${DarState.esc(DarState.displayName(u.name))}</span>
            </button>
          `).join('')}
        </div>
      `;
    }

    const otherChipHtml = !pv.canSeeBoth && pv.otherGenderOnlineCount > 0 ? `
      <button class="online-chip" style="background:${pv.otherGender === 'female' ? '#FDF2F8' : '#EFF6FF'};border-color:${pv.otherGender === 'female' ? '#FBCFE8' : '#BFDBFE'};color:var(--se-navy-900);" onclick="DarApp.openOnlineSheet()">
        <span class="online-dot sm"></span>
        <span>${pv.otherGender === 'female' ? '👩 مجلس البنات' : '👨 مجلس الرجال'}: ${pv.otherGenderOnlineCount}</span>
      </button>
    ` : '';

    const unassignedChipHtml = !pv.canSeeBoth && pv.unassignedOnlineCount > 0 ? `
      <button class="online-chip" style="background:#F8FAFC;border-color:#CBD5E1;color:#475569;" onclick="DarApp.openOnlineSheet()">
        <span>🔒 +${pv.unassignedOnlineCount} آخرين</span>
      </button>
    ` : '';

    return `
      <div class="online-strip-head" onclick="DarApp.openOnlineSheet()" style="cursor:pointer;">
        <div style="display:flex;align-items:center;gap:8px;">
          <span class="online-dot"></span>
          <strong class="text-sm" style="color:var(--se-navy-900);">متواجدون الآن في الدار</strong>
          <span class="badge badge-success" style="font-size:11px;padding:2px 8px;">${totalCount} أونلاين</span>
        </div>
        <span class="text-xs font-bold" style="color:var(--se-blue-600);">التفاصيل ←</span>
      </div>
      <div class="online-chips-wrap no-scrollbar">
        ${list.map(u => `
          <button class="online-chip ${u.isMom ? 'is-mom' : ''}" onclick="DarApp.openOnlineSheet()">
            <span class="online-dot sm"></span>
            <span>${u.isMom ? '👑 ' : ''}${DarState.esc(DarState.displayName(u.name))}${u.name === me ? ' (أنت)' : ''}</span>
          </button>
        `).join('')}
        ${otherChipHtml}
        ${unassignedChipHtml}
      </div>
    `;
  }

  function renderMomSeniorHome(user, openMomReqs) {
    const momFirst = DarState.isMomAccount(user) ? DarState.displayName(user.name) : 'سَرَّة';

    return `
      <!-- 1. البطاقة الترحيبية الهادئة + الزر العملاق الأول -->
      <section class="hero-wallet mom-senior-hero">
        <div class="row-between" style="position:relative;z-index:2;margin-bottom:8px;flex-wrap:wrap;gap:8px;">
          <span class="badge badge-royal" style="font-size:15px;padding:6px 14px;font-weight:800;">👑 سيدة الدار</span>
        </div>

        <h2 class="mom-hero-greeting">حياكِ الله يا أمي ${DarState.esc(momFirst)} 💛</h2>

        <button type="button" class="mom-giant-voice-btn" data-mom-assist="voice_req" onclick="DarViews.DarHub.openNewMomRequestSheet()">
          <span class="mom-giant-mic-circle">${DarIcons.get('mic', 30)}</span>
          <span style="text-align:right;flex:1;min-width:0;">
            <strong class="mom-cta-main">اطلبي أي شي بصوتك 🎙️</strong>
            <span class="mom-cta-sub">اضغطي وتكلمي ويوصل لعيالكِ فوراً</span>
          </span>
        </button>

        <svg viewBox="0 0 800 44" preserveAspectRatio="none" aria-hidden="true"
             style="position:absolute;bottom:0;left:0;width:100%;height:24px;pointer-events:none;opacity:0.4;">
          <defs>
            <linearGradient id="cardWaveG" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="#0066CC" />
              <stop offset="55%" stop-color="#00B5E2" />
              <stop offset="100%" stop-color="#00FF86" />
            </linearGradient>
          </defs>
          <path d="M0,26 C200,2 420,46 800,12 L800,44 L0,44 Z" fill="url(#cardWaveG)" />
        </svg>
      </section>

      <!-- 2. طلبات الوالدة الحالية فقط — واضحة وكبيرة بدون تشتيت -->
      <section class="spotlight-mom-card mom-senior-card">
        <div class="row-between" style="margin-bottom:8px;">
          <h2 class="mom-section-heading">💛 طلباتكِ الآن (${openMomReqs.length})</h2>
        </div>

        ${openMomReqs.length > 0 ? `
          <div class="stack-md">
            ${openMomReqs.map((r, idx) => `
              <article class="mom-senior-req-item">
                <div class="mom-senior-req-title">
                  ${r.audioUrl ? '🎙️' : (r.kind === 'قطة' || r.hasQatta ? '💰' : '🛍️')} ${DarState.esc(r.title)}
                </div>

                ${r.audioUrl ? `
                  <div class="mom-audio-box">
                    <div class="mom-audio-label">🔊 اسمعي صوتكِ المسجّل:</div>
                    <audio class="feed-audio" src="${DarState.esc(r.audioUrl)}" controls playsinline preload="metadata"></audio>
                  </div>
                ` : ''}

                ${r.hasQatta ? `
                  <div class="mom-senior-status done-like">💰 أبشري.. العيال فتحوا لها قطة وجاهزة لكِ 💛</div>
                ` : r.claimedByName ? `
                  <div class="mom-senior-status claimed">✋ أبشري.. ${DarState.esc(DarState.displayName(r.claimedByName))} تكفّل بها وجايبها بالطريق 💛</div>
                ` : `
                  <div class="mom-senior-status waiting">⏳ وصل طلبكِ لعيالكِ — وبانتظار أحدهم يتكفّل به الآن</div>
                `}

                ${r.proofImageUrl ? `
                  <div style="border-radius:16px;overflow:hidden;border:2px solid var(--border-subtle);margin-top:4px;">
                    ${DarState.renderMediaHtml(r.proofImageUrl, r.title, '', 'width:100%;max-height:260px;object-fit:cover;display:block;')}
                    ${r.proofNote ? `<div style="padding:10px 14px;font-size:18px;font-weight:800;color:#001233;background:#F8FAFC;">💬 ${DarState.esc(r.proofNote)}</div>` : ''}
                  </div>
                ` : ''}

                <!-- زر واحد أخضر عريض فقط بدون زر إلغاء مربك -->
                <div class="mom-senior-actions">
                  <button type="button" class="btn btn-success mom-senior-big-btn" ${idx === 0 ? 'data-mom-assist="done_req"' : ''} onclick="DarViews.DarHub.completeMomRequest(${r.id})">
                    ✅ وصلني الطلب
                  </button>
                </div>
              </article>
            `).join('')}
          </div>
        ` : `
          <div class="mom-senior-empty">
            ما فيه طلبات حالياً يا أمي 🌿<br/>
            اضغطي الزر الأبيض فوق في أي وقت وتكلمي بصوتكِ 💛
          </div>
        `}
      </section>

      <!-- 3. الزر العملاق الثاني: نادِ بسام للمساعدة -->
      <button type="button" class="mom-call-bassam-btn" data-mom-assist="call_bassam" onclick="DarAssist.requestHelpFromMom()">
        <span class="mom-call-bassam-ico">🤝</span>
        <span style="text-align:right;flex:1;min-width:0;">
          <strong class="mom-call-main">نادِ بسّام يساعدك</strong>
          <span class="mom-call-sub">يدخل معكِ بالصوت ويدلّك على الشاشة 👆</span>
        </span>
      </button>
    `;
  }

  function render() {
    const el = document.getElementById('view-home');
    if (!el || !DarState.state.currentUser) return;

    const user = DarState.state.currentUser;
    const isAdmin = DarState.isAdmin();
    const isMomView = DarState.isMomViewMode ? DarState.isMomViewMode() : DarState.isMomAccount();
    const canCreateMomReq = DarState.canCreateMomRequest();

    const openMomReqs = (DarState.state.data.momRequests || [])
      .map(DarState.parseMomRequest)
      .filter(r => r.status !== 'تم التنفيذ');

    // Dedicated Ultra-Simple Senior Home for Mom (سرة) & Admin Preview
    if (isMomView) {
      el.innerHTML = renderMomSeniorHome(user, openMomReqs);
      return;
    }

    // For Admin: show all open platform Qattat prominently; for members: show their own open Qattat
    const visibleOpenQattat = DarState.getVisibleQattat(isAdmin).filter(q => q.status === 'مفتوحة');
    const myOpenQattat = DarState.getVisibleQattat(false).filter(q => q.status === 'مفتوحة');

    let dueAmount = 0;
    let dueCount = 0;
    let firstDueQatta = null;
    myOpenQattat.forEach(q => {
      const st = DarState.getMemberPaymentStatus(q.code, user.name);
      if (st.status !== 'معتمد' && st.status !== 'قيد المراجعة') {
        dueAmount += DarState.getMemberShare(q, user.name);
        dueCount++;
        if (!firstDueQatta) firstDueQatta = q;
      }
    });

    const myApprovedTotal = (DarState.state.data.payments || [])
      .filter(p => p.memberName === user.name && p.status === 'معتمد')
      .reduce((s, p) => s + DarState.num(p.amount), 0);

    const allApprovedTotal = (DarState.state.data.payments || [])
      .filter(p => p.status === 'معتمد')
      .reduce((s, p) => s + DarState.num(p.amount), 0);

    const unclaimedMomCount = openMomReqs.filter(r => !r.hasQatta && !r.claimedByName && r.kind !== 'قطة').length;
    const allVisNews = DarState.getVisibleMemories().slice().sort((a, b) => new Date(b.createdAt || b.eventDate || 0).getTime() - new Date(a.createdAt || a.eventDate || 0).getTime());
    const unreadNewsList = allVisNews.filter(m => DarState.isMemoryUnread(m));
    const latestNews = unreadNewsList[0] || allVisNews[0] || null;
    const isLatestNewsUnread = Boolean(latestNews && DarState.isMemoryUnread(latestNews));
    const unreadNewsCount = unreadNewsList.length;

    const compactHeroHtml = `
      <section class="hero-compact-strip">
        <div class="hero-compact-main">
          <div style="min-width:0;">
            <div class="hero-compact-label">
              ${dueCount > 0 ? `مستحق عليك (${dueCount} قطة مفتوحة)` : 'وضعك المالي في دار سَرَّة'}
            </div>
            <div class="hero-compact-amount">
              ${dueCount > 0
                ? `${DarState.formatMoney(dueAmount)} <small>ريال</small>`
                : `لا مستحقات عليك <small style="color:#00FF86;">✓</small>`}
            </div>
          </div>

          <div style="display:flex;gap:6px;flex-shrink:0;">
            ${firstDueQatta ? `
              <button class="btn btn-sm" style="background:#FFFFFF;color:var(--se-navy-900);padding:9px 13px;" onclick="DarViews.Qattat.openReceiptSheet('${DarState.esc(firstDueQatta.code)}')">
                ${DarIcons.get('upload', 14)}
                <span>سداد</span>
              </button>
            ` : ''}
            ${DarState.canCreateQatta() ? `
              <button class="btn btn-sm" style="background:rgba(0,255,134,0.18);color:#A7F3D0;border:1px solid rgba(0,255,134,0.35);padding:9px 12px;" onclick="DarViews.Qattat.openWizard()">
                ${DarIcons.get('plus', 14)}
                <span>قطة</span>
              </button>
            ` : ''}
          </div>
        </div>

        <div class="hero-compact-foot">
          <span>مدفوعاتك 2026: <strong>${DarState.formatMoney(myApprovedTotal)} ر.س</strong></span>
          <span>•</span>
          <span>${isAdmin ? `إجمالي الدار: <strong>${DarState.formatMoney(allApprovedTotal)} ر.س</strong>` : `قطاتك المفتوحة: <strong>${myOpenQattat.length}</strong>`}</span>
        </div>
      </section>
    `;

    const clientInfo = DarAPI.getClientInfo ? DarAPI.getClientInfo() : { mode: 'web', platform: 'desktop' };

    const installBannerHtml = (function () {
      if (clientInfo.mode === 'app') return '';
      try {
        const dismissedAt = Number(localStorage.getItem('darInstallBannerDismissedAt') || 0);
        if (dismissedAt && Date.now() - dismissedAt < 24 * 3600 * 1000) return '';
      } catch (e) {}

      const isIos = clientInfo.platform === 'ios';
      const hasNative = DarApp.canNativeInstall && DarApp.canNativeInstall();
      const ctaLabel = hasNative
        ? '⬇️ تثبيت التطبيق الآن (ضغطة واحدة)'
        : isIos
          ? '🍎 طريقة التثبيت على الآيفون (3 خطوات)'
          : '📲 تثبيت دار سَرَّة كتطبيق الآن';

      return `
        <section class="install-app-card">
          <div style="display:flex;align-items:center;gap:11px;">
            <img src="../assets/dar-sarrah-icon-192.png" alt="تطبيق دار سَرَّة" class="install-app-ico" />
            <div style="flex:1;min-width:0;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                <strong style="font-size:14.5px;color:#FFFFFF;">📲 دار سَرَّة متوفّر كتطبيق لجوالك!</strong>
                <button type="button" onclick="DarApp.dismissInstallBanner()" aria-label="لاحقاً" style="background:rgba(255,255,255,0.16);color:#FFFFFF;border:none;border-radius:999px;padding:3px 9px;font-size:11px;font-weight:700;cursor:pointer;">لاحقاً</button>
              </div>
              <p style="margin:3px 0 0;font-size:11.5px;color:rgba(255,255,255,0.88);line-height:1.45;">
                ثبّته على شاشتك بدون متجر — فتح أسرع، تحديث تلقائي، وإشعارات فورية للقطات وطلبات الوالدة 🔔
              </p>
            </div>
          </div>
          <button type="button" class="install-app-cta" onclick="DarApp.triggerAppInstall()">
            ${ctaLabel}
          </button>
        </section>
      `;
    })();

    const notifPromptHtml = (function () {
      if (clientInfo.mode !== 'app') return ''; // On web, installBannerHtml already guides them cleanly
      try {
        if (localStorage.getItem('darNotifPromptDismissed') === '1') return '';
      } catch (e) {}
      const hasNotifApi = typeof window !== 'undefined' && 'Notification' in window;
      if (hasNotifApi && Notification.permission === 'default') {
        return `
          <div class="card card-compact row-between" style="background:#FFFBEB;border:1.5px solid #F59E0B;gap:8px;padding:10px 12px;">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;">
              <span style="font-size:19px;">🔔</span>
              <div style="min-width:0;">
                <div class="text-xs font-extrabold" style="color:#92400E;">فعّل إشعارات التطبيق الفورية</div>
                <div class="text-xs text-muted" style="font-size:11px;">تصلك فور نزول قطة جديدة أو طلب للوالدة</div>
              </div>
            </div>
            <div style="display:flex;gap:5px;flex-shrink:0;">
              <button class="btn btn-gold btn-xs" onclick="DarApp.enableBrowserNotifications()">تفعيل الآن</button>
              <button class="btn btn-soft btn-xs" aria-label="إخفاء" onclick="DarApp.dismissNotifPrompt()">✕</button>
            </div>
          </div>
        `;
      }
      return '';
    })();

    const topCelHtml = (window.DarViews && DarViews.DarHub && DarViews.DarHub.renderHomeCelebrationCarouselHtml)
      ? DarViews.DarHub.renderHomeCelebrationCarouselHtml()
      : '';

    const liveRooms = (window.DarViews && DarViews.Games && DarViews.Games.getLiveMultiplayerRooms)
      ? DarViews.Games.getLiveMultiplayerRooms()
      : [];
    const liveRoomsHtml = liveRooms.map(r => `
      <button type="button" class="live-room-home-banner" onclick="DarApp.switchTab('games');DarViews.Games.openGame('${DarState.esc(r.key)}');">
        <span class="live-room-pulse"></span>
        <div style="min-width:0;flex:1;text-align:right;">
          <div class="text-xs font-extrabold" style="color:#065F46;">${r.icon} غرفة «${DarState.esc(r.title)}» مفتوحة الآن!</div>
          <div class="text-xs" style="color:#047857;font-size:11px;">فتحها ${DarState.esc(r.hostName)}${r.playersCount ? ` • ${r.playersCount} داخل الغرفة` : ''} — انضم الآن</div>
        </div>
        <span class="badge badge-success" style="flex-shrink:0;">ادخل ←</span>
      </button>
    `).join('');

    el.innerHTML = `
      ${installBannerHtml}
      ${notifPromptHtml}
      ${liveRoomsHtml}

      <!-- 0. الخيار الأول (أ): تاج فرحة ومناسبات الدار في أعلى الرئيسية (مع السحب لتعدد المناسبات) -->
      ${topCelHtml}

      <!-- 1. ملخص مالي مضغوط وأنيق بهوية السعودية للطاقة -->
      ${compactHeroHtml}

      <!-- 2. الأولوية الأولى: طلبات الوالدة (سَرَّة) حفظها الله -->
      <section class="calm-focus-card tone-mom">
        <div class="calm-focus-head">
          <div style="display:flex;align-items:center;gap:8px;min-width:0;">
            <span class="calm-focus-emoji">💛</span>
            <h2 class="section-title" style="font-size:16px;">طلبات الوالدة (سَرَّة)</h2>
            ${openMomReqs.length > 0
              ? `<span class="badge ${unclaimedMomCount > 0 ? 'badge-danger' : 'badge-gold'}" style="font-size:11px;">${unclaimedMomCount > 0 ? `${unclaimedMomCount} بانتظار المبادرة` : `${openMomReqs.length} نشط`}</span>`
              : ''}
          </div>
          <button class="section-action" onclick="DarApp.switchTab('mom')">عرض الكل ←</button>
        </div>

        ${canCreateMomReq ? `
          <button class="btn btn-soft btn-block btn-sm" style="justify-content:center;border:1px dashed var(--se-blue-600);color:var(--se-navy-900);" onclick="DarViews.DarHub.openNewMomRequestSheet()">
            ${DarIcons.get('mic', 16)}
            <span>تسجيل طلب جديد للوالدة (صوت أو كتابة)</span>
          </button>
        ` : ''}

        ${openMomReqs.length > 0 ? `
          <div class="stack-sm">
            ${openMomReqs.slice(0, 3).map(r => {
              const rem = r.claimedByName && r.expiresAt ? DarState.formatRemainingTimeAr(r.expiresAt) : '';
              const isLightOpen = !r.hasQatta && !r.claimedByName && r.kind !== 'قطة';
              return `
                <div class="calm-mom-row ${isLightOpen ? 'is-open' : ''}">
                  <div class="row-between" style="gap:8px;align-items:flex-start;" onclick="DarApp.switchTab('mom')">
                    <div style="min-width:0;flex:1;cursor:pointer;">
                      <div class="font-bold" style="font-size:14.5px;color:var(--se-navy-900);line-height:1.45;">
                        ${r.kind === 'قطة' || r.hasQatta ? '💰 ' : '🛍️ '}${DarState.esc(r.title)}${r.proofImageUrl ? ' 📸' : ''}
                      </div>
                      <div class="text-xs text-muted" style="margin-top:2px;">
                        ${r.claimedByName && !r.hasQatta
                          ? `${rem ? '⏱ ' + rem + ' • ' : ''}بواسطة ${DarState.esc(DarState.displayName(r.createdByName))}${r.comments && r.comments.length ? ` • 💬 ${r.comments.length}` : ''}`
                          : `بواسطة ${DarState.esc(DarState.displayName(r.createdByName))} • المهلة ${DarState.formatDurationLabelAr(r.durationHours)}`}
                      </div>
                    </div>
                    ${r.hasQatta
                      ? `<span class="badge badge-gold" style="flex-shrink:0;">تم فتح قطة ✓</span>`
                      : r.claimedByName
                        ? `<span class="badge badge-success" style="flex-shrink:0;">تكفّل بها ${DarState.esc(DarState.displayName(r.claimedByName))}</span>`
                        : `<span class="badge badge-navy" style="flex-shrink:0;">من سبق لبق</span>`}
                  </div>

                  <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
                    ${isLightOpen ? `
                      <button class="btn btn-primary btn-sm" style="flex:1;" onclick="DarViews.DarHub.claimMomRequest(${r.id})">
                        ✋ أبشر.. تكفّل بها
                      </button>
                    ` : `
                      <button class="btn btn-soft btn-xs" onclick="DarViews.DarHub.openMomUpdateSheet(${r.id})">
                        ${DarIcons.get('camera', 13)} صورة / تعليق${r.comments && r.comments.length ? ` (${r.comments.length})` : ''}
                      </button>
                    `}
                    ${DarState.isStaff() ? `
                      <button class="btn btn-soft btn-xs" onclick="DarViews.DarHub.openEditMomRequestSheet(${r.id})">
                        ✏️ تعديل
                      </button>
                      <button class="btn btn-success btn-xs" onclick="DarViews.DarHub.completeMomRequest(${r.id})">
                        ✓ تم الاستلام
                      </button>
                    ` : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        ` : `<div class="calm-empty-line">لا توجد طلبات مفتوحة للوالدة حالياً 🌿</div>`}
      </section>

      <!-- 3. الأولوية الثانية: القطات المفتوحة الآن -->
      <section class="calm-focus-card tone-qatta">
        <div class="calm-focus-head">
          <div style="display:flex;align-items:center;gap:8px;min-width:0;">
            <span class="calm-focus-emoji">💳</span>
            <h2 class="section-title" style="font-size:16px;">${isAdmin ? 'القطات المفتوحة' : 'قطاتك المفتوحة'}</h2>
            ${visibleOpenQattat.length > 0
              ? `<span class="badge badge-navy" style="font-size:11px;">${visibleOpenQattat.length}</span>`
              : ''}
          </div>
          <button class="section-action" onclick="DarApp.switchTab('qattat')">السجل الكامل ←</button>
        </div>

        ${visibleOpenQattat.length > 0
          ? `<div class="stack-sm">${visibleOpenQattat.map(q => DarViews.Qattat.renderQattaCardHtml(q)).join('')}</div>`
          : `<div class="calm-empty-line">✅ لا توجد قطات مفتوحة حالياً — جميع الالتزامات مسددة</div>`}
      </section>

      <!-- 4. بوابة آخر خبر متاح لك حسب مجلسك داخل قسم مستقل هادئ -->
      ${latestNews ? `
        <section class="calm-focus-card tone-news">
          <div class="calm-focus-head">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;">
              <span class="calm-focus-emoji">📰</span>
              <h2 class="section-title" style="font-size:16px;">أحدث أخبار الدار</h2>
              ${unreadNewsCount > 0 ? `<span class="badge badge-gold" style="font-size:11px;">+${unreadNewsCount} جديد</span>` : ''}
            </div>
            <button class="section-action" onclick="DarApp.switchTab('news')">المجالس ←</button>
          </div>
          <button class="calm-news-strip ${isLatestNewsUnread ? 'is-unread' : ''}" onclick="DarState.markMemoryRead('${DarState.esc(latestNews.id)}');DarApp.updateNavBadges();DarViews.DarHub.setMajlisTab('${DarState.esc(latestNews.majlis || 'all')}');DarApp.switchTab('news');">
            <span class="calm-news-ico" style="font-size:19px;flex-shrink:0;">${latestNews.kind === 'مولود' ? '🍼' : latestNews.kind === 'ذكرى زواج' ? '💍' : latestNews.kind === 'تخرج' ? '🎓' : latestNews.majlis === 'female' ? '🌸' : latestNews.majlis === 'male' ? '☕' : '🌿'}</span>
            <div style="flex:1;min-width:0;text-align:right;">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:2px;">
                ${isLatestNewsUnread ? `<span class="news-unread-pill">✨ خبر جديد${unreadNewsCount > 1 ? ` (+${unreadNewsCount - 1})` : ''}</span>` : ''}
                <span class="text-xs ${isLatestNewsUnread ? 'news-unread-meta' : 'text-muted'}">${latestNews.majlis === 'male' ? 'مجلس الرجال' : latestNews.majlis === 'female' ? 'مجلس البنات' : 'ساحة الدار'} • ${DarState.esc(DarState.displayName(latestNews.authorName))}</span>
              </div>
              <div class="text-sm font-bold ${isLatestNewsUnread ? 'news-unread-title' : ''}" style="color:${isLatestNewsUnread ? '#78350F' : 'var(--se-navy-900)'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${DarState.esc(latestNews.title)}</div>
            </div>
            <span class="text-xs font-bold" style="color:${isLatestNewsUnread ? '#B45309' : 'var(--se-blue-600)'};flex-shrink:0;">${isLatestNewsUnread ? 'اقرأ الآن ←' : 'المجالس ←'}</span>
          </button>
        </section>
      ` : ''}
    `;
  }

  // Keep RSVP/Hospitality/Poll actions accessible from Dar Hub
  async function rsvp(gatheringId, status) {
    const g = (DarState.state.data.gatherings || []).find(x => String(x.id) === String(gatheringId));
    if (!g) return;
    const rsvps = Object.assign({}, g.rsvps || {}, { [DarState.state.currentUser.name]: status });
    g.rsvps = rsvps;
    DarViews.DarHub.render();
    await DarAPI.updateGathering(g.id, { rsvps });
    DarUI.toast(status === 'yes' ? 'يا هلا والله! تم تأكيد حضورك' : status === 'maybe' ? 'تم تسجيلك كـ «يمكن»' : 'تم تسجيل اعتذارك');
  }

  async function toggleHospitality(gatheringId, itemId) {
    const g = (DarState.state.data.gatherings || []).find(x => String(x.id) === String(gatheringId));
    if (!g) return;
    const me = DarState.state.currentUser.name;
    const hosp = (g.hospitality || []).map(h => {
      if (h.id !== itemId) return h;
      if (!h.claimedBy) return Object.assign({}, h, { claimedBy: me });
      if (h.claimedBy === me || DarState.isAdmin()) return Object.assign({}, h, { claimedBy: '' });
      DarUI.toast(`محجوز باسم ${h.claimedBy} بالفعل`);
      return h;
    });
    g.hospitality = hosp;
    DarViews.DarHub.render();
    await DarAPI.updateGathering(g.id, { hospitality: hosp });
    DarUI.playSound('point');
  }

  async function vote(pollId, optionId) {
    await DarAPI.votePoll(pollId, optionId);
    DarUI.playSound('point');
    DarViews.DarHub.render();
    DarUI.toast('تم تسجيل صوتك ✓');
  }

  function openNewPollSheet() {
    DarUI.openSheet({
      title: 'إنشاء تصويت عائلي سريع',
      subtitle: 'يظهر في ركن الدار ليصوّت الجميع',
      html: `
        <form onsubmit="DarViews.Home.submitNewPoll(event)" class="stack-md">
          <div class="field">
            <label class="field-label">السؤال</label>
            <input id="pollQInput" class="input" required placeholder="مثال: وين تكون جمعة الخميس؟" />
          </div>
          <div class="field">
            <label class="field-label">الخيارات (خيار في كل سطر)</label>
            <textarea id="pollOptsInput" class="textarea" required placeholder="بيت الوالدة\nاستراحة\nكشتة"></textarea>
          </div>
          <button type="submit" class="btn btn-primary btn-block">نشر التصويت</button>
        </form>
      `
    });
  }

  async function submitNewPoll(e) {
    e.preventDefault();
    const q = document.getElementById('pollQInput').value.trim();
    const opts = document.getElementById('pollOptsInput').value.split('\n').map(s => s.trim()).filter(Boolean);
    if (!q || opts.length < 2) { DarUI.toast('أدخل سؤالاً وخيارين على الأقل'); return; }
    await DarAPI.createPoll(q, opts);
    DarUI.closeSheet();
    await DarApp.refreshData(false);
    DarUI.toast('تم نشر التصويت ✓');
  }

  return { render, renderOnlineInnerHtml, rsvp, toggleHospitality, vote, openNewPollSheet, submitNewPoll };
})();
