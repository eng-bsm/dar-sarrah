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
    const online = DarState.state.onlineUsers || [];
    const me = DarState.state.currentUser ? DarState.state.currentUser.name : '';
    const isMom = DarState.isMomAccount();
    const list = online.length ? online : (me ? [{ name: me, isMom, isAdmin: DarState.isAdmin(), tab: DarState.state.activeTab || 'home' }] : []);

    if (isMom) {
      return `
        <div class="row-between" style="margin-bottom:10px;">
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="online-dot lg"></span>
            <strong class="mom-section-heading">المتواجدون من عيالكِ الآن (${list.length})</strong>
          </div>
          <button class="btn btn-soft btn-sm" onclick="DarApp.openOnlineSheet()">عرض الكل</button>
        </div>
        <div class="online-chips-wrap">
          ${list.map(u => `
            <button class="online-chip mom-big-chip ${u.isMom ? 'is-mom' : ''}" onclick="DarApp.openOnlineSheet()">
              <span class="online-dot sm"></span>
              <span>${u.isMom ? '👑 ' : ''}${DarState.esc(u.name)}</span>
            </button>
          `).join('')}
        </div>
      `;
    }

    return `
      <div class="online-strip-head" onclick="DarApp.openOnlineSheet()" style="cursor:pointer;">
        <div style="display:flex;align-items:center;gap:8px;">
          <span class="online-dot"></span>
          <strong class="text-sm" style="color:var(--se-navy-900);">متواجدون الآن في الدار</strong>
          <span class="badge badge-success" style="font-size:11px;padding:2px 8px;">${list.length} أونلاين</span>
        </div>
        <span class="text-xs font-bold" style="color:var(--se-blue-600);">التفاصيل ←</span>
      </div>
      <div class="online-chips-wrap no-scrollbar">
        ${list.map(u => `
          <button class="online-chip ${u.isMom ? 'is-mom' : ''}" onclick="DarApp.openOnlineSheet()">
            <span class="online-dot sm"></span>
            <span>${u.isMom ? '👑 ' : ''}${DarState.esc(u.name)}${u.name === me ? ' (أنت)' : ''}</span>
          </button>
        `).join('')}
      </div>
    `;
  }

  function renderMomSeniorHome(user, openMomReqs) {
    const isXl = document.body.classList.contains('mom-xl');
    const memoriesCount = (DarState.state.data.memories || []).length;

    return `
      <!-- 1. بطاقة ترحيب الوالدة + زر الطلب الصوتي العملاق -->
      <section class="hero-wallet mom-senior-hero">
        <div class="row-between" style="position:relative;z-index:2;margin-bottom:10px;">
          <span class="badge badge-royal" style="font-size:14.5px;padding:6px 14px;">👑 سيدة الدار — الآمر والناهي</span>
          <button type="button" class="mom-font-toggle-btn" onclick="DarApp.toggleMomFontScale()">
            ${isXl ? 'أ خط كبير' : 'أ+ تكبير الخط'}
          </button>
        </div>

        <h2 class="mom-hero-greeting">حياكِ الله يا أمنا الغالية سَرَّة 💛</h2>
        <p class="mom-hero-sub">${DarState.esc(DarState.getSetting('الدعاء'))}</p>

        <button class="mom-giant-voice-btn" onclick="DarViews.DarHub.openNewMomRequestSheet()">
          <span class="mom-giant-mic-circle">${DarIcons.get('mic', 30)}</span>
          <span style="text-align:right;">
            <strong style="display:block;font-size:21px;line-height:1.3;">اضغطي هنا واطلبي بصوتك 🎙️</strong>
            <span style="display:block;font-size:14.5px;font-weight:500;opacity:0.8;margin-top:2px;">أو اكتبي أي طلب يوصل لعيالكِ فوراً</span>
          </span>
        </button>

        <svg viewBox="0 0 800 44" preserveAspectRatio="none" aria-hidden="true"
             style="position:absolute;bottom:0;left:0;width:100%;height:26px;pointer-events:none;opacity:0.45;">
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

      <!-- 2. طلبات الوالدة الحالية بخط كبير وواضح جداً -->
      <section class="spotlight-mom-card mom-senior-card">
        <div class="row-between" style="margin-bottom:6px;">
          <h2 class="mom-section-heading">💛 طلباتكِ الحالية يا أمي (${openMomReqs.length})</h2>
        </div>

        ${openMomReqs.length > 0 ? `
          <div class="stack-md">
            ${openMomReqs.map(r => `
              <article class="mom-senior-req-item">
                <div class="mom-senior-req-title">
                  ${r.kind === 'قطة' || r.hasQatta ? '💰' : '🛍️'} ${DarState.esc(r.title)}
                </div>

                ${r.hasQatta ? `
                  <div class="mom-senior-status done-like">💰 العيال فتحوا لها قطة وأبشري بها ✓</div>
                ` : r.claimedByName ? `
                  <div class="mom-senior-status claimed">✋ تكفّل بها ${DarState.esc(r.claimedByName)} — في الطريق لكِ 💛</div>
                ` : `
                  <div class="mom-senior-status waiting">⏳ مفتوح الآن — بانتظار أحد عيالكِ يتكفّل بها</div>
                `}

                ${r.proofImageUrl ? `
                  <div style="border-radius:16px;overflow:hidden;border:2px solid var(--border-subtle);margin-top:8px;">
                    <img src="${DarState.esc(r.proofImageUrl)}" alt="${DarState.esc(r.title)}" style="width:100%;max-height:240px;object-fit:cover;display:block;" loading="lazy" />
                    ${r.proofNote ? `<div style="padding:10px 14px;font-size:17px;font-weight:700;color:var(--se-navy-900);background:#F8FAFC;">💬 ${DarState.esc(r.proofNote)}</div>` : ''}
                  </div>
                ` : ''}

                <div class="mom-senior-actions">
                  <button class="btn btn-success mom-senior-big-btn" onclick="DarViews.DarHub.completeMomRequest(${r.id})">
                    ✅ وصلني الطلب (إقفال)
                  </button>
                  <button class="btn btn-danger-soft mom-senior-cancel-btn" onclick="DarViews.DarHub.deleteMomRequest(${r.id}, ${JSON.stringify(r.title).replace(/"/g, '&quot;')})">
                    إلغاء
                  </button>
                </div>
              </article>
            `).join('')}
          </div>
        ` : `
          <div class="mom-senior-empty">
            ما فيه طلبات حالياً يا أمي 🌿<br/>
            اضغطي الزر الأبيض فوق في أي وقت وتأمّرين أمر 💛
          </div>
        `}
      </section>

      <!-- 3. المتواجدون من عيالكِ الآن -->
      <section id="homeOnlineStrip" class="online-strip-card mom-senior-card">
        ${renderOnlineInnerHtml()}
      </section>

      <!-- 4. أزرار سريعة كبيرة -->
      <div class="grid-2">
        <button class="mom-shortcut-card" onclick="DarApp.switchTab('dar', 'memories')">
          <span style="font-size:32px;">📰</span>
          <strong>أخبار وصور العائلة</strong>
          <span>${memoriesCount > 0 ? `${memoriesCount} خبر وذكرى` : 'شاهدي الجديد'}</span>
        </button>
        <button class="mom-shortcut-card" onclick="DarViews.BsmAi.open()">
          <span style="font-size:32px;">🤖</span>
          <strong>اسألي BSM Ai</strong>
          <span>يجاوبك بالصوت</span>
        </button>
      </div>
    `;
  }

  function render() {
    const el = document.getElementById('view-home');
    if (!el || !DarState.state.currentUser) return;

    const user = DarState.state.currentUser;
    const isAdmin = DarState.isAdmin();
    const isMom = DarState.isMomAccount();
    const canCreateMomReq = DarState.canCreateMomRequest();

    const openMomReqs = (DarState.state.data.momRequests || [])
      .map(DarState.parseMomRequest)
      .filter(r => r.status !== 'تم التنفيذ');

    // Dedicated Ultra-Simple Senior Home for Mom (سرة)
    if (isMom) {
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

    const heroCardHtml = `
      <section class="hero-wallet">
        <div class="hero-wallet-top">
          <span class="badge" style="background:rgba(255,255,255,0.14);color:#FFFFFF;">
            حياك الله يا ${DarState.esc(user.name)}
          </span>
          ${isAdmin
            ? `<button class="btn btn-xs" style="background:rgba(0,255,134,0.18);color:#A7F3D0;border:1px solid rgba(0,255,134,0.35);" onclick="DarViews.Qattat.openWizard()">
                 ${DarIcons.get('plus', 13)} قطة جديدة
               </button>`
            : `<span class="badge" style="background:rgba(0,181,226,0.22);color:#B3F5FF;">${DarState.esc(user.category || 'أساسي')}</span>`}
        </div>

        <p class="hero-blessing">${DarState.esc(DarState.getSetting('الدعاء'))}</p>

        <div class="hero-status-row" style="position:relative;z-index:2;">
          <div>
            <p style="margin:0 0 3px;font-size:12px;color:rgba(255,255,255,0.75);">
              ${dueCount > 0 ? `مستحق عليك في ${dueCount} قطة مفتوحة` : 'وضعك المالي في الدار'}
            </p>
            <p class="hero-amount">
              ${dueCount > 0
                ? `${DarState.formatMoney(dueAmount)} <small>ريال</small>`
                : `لا مستحقات عليك <small style="color:#00FF86;">✓</small>`}
            </p>
          </div>

          ${firstDueQatta ? `
            <button class="btn btn-sm" style="background:#FFFFFF;color:var(--se-navy-900);" onclick="DarViews.Qattat.openReceiptSheet('${DarState.esc(firstDueQatta.code)}')">
              ${DarIcons.get('upload', 15)}
              <span>ارفع الإيصال</span>
            </button>
          ` : ''}
        </div>

        <div class="grid-2" style="position:relative;z-index:2;padding-top:12px;border-top:1px solid rgba(255,255,255,0.12);">
          <div class="hero-metric">
            <span class="hero-metric-lbl">مدفوعاتك في 2026</span>
            <span class="hero-metric-val">${DarState.formatMoney(myApprovedTotal)} ريال</span>
          </div>
          <div class="hero-metric">
            <span class="hero-metric-lbl">${isAdmin ? 'إجمالي قطات الدار' : 'قطاتك المفتوحة'}</span>
            <span class="hero-metric-val">${isAdmin ? DarState.formatMoney(allApprovedTotal) + ' ريال' : myOpenQattat.length}</span>
          </div>
        </div>

        <svg viewBox="0 0 800 44" preserveAspectRatio="none" aria-hidden="true"
             style="position:absolute;bottom:0;left:0;width:100%;height:26px;pointer-events:none;opacity:0.45;">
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
    `;

    el.innerHTML = `
      <!-- 0. شريط أخبار ومستجدات دار سَرَّة الحي -->
      ${renderTickerHtml()}

      <!-- 1. المتواجدون الآن أونلاين داخل المنصة -->
      <section id="homeOnlineStrip" class="online-strip-card">
        ${renderOnlineInnerHtml()}
      </section>

      <!-- 2. البطاقة الرئيسية بهوية السعودية للطاقة -->
      ${heroCardHtml}

      <!-- 3. إبراز خاص: طلبات الوالدة حفظها الله -->
      <section class="spotlight-mom-card ${openMomReqs.length > 0 ? 'has-active' : ''}">
        <div class="spotlight-head">
          <div style="display:flex;align-items:center;gap:10px;min-width:0;">
            <div class="spotlight-icon mom">💛</div>
            <div style="min-width:0;">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <h2 class="section-title" style="font-size:16.5px;">طلبات الوالدة (سَرَّة)</h2>
                ${openMomReqs.length > 0
                  ? `<span class="spotlight-pulse-badge ${unclaimedMomCount > 0 ? 'urgent' : 'warm'}">${unclaimedMomCount > 0 ? `⚡ ${unclaimedMomCount} بانتظار المبادرة` : `${openMomReqs.length} نشط`}</span>`
                  : ''}
              </div>
              <p class="text-xs text-muted" style="margin:2px 0 0;">${canCreateMomReq ? 'الأولوية القصوى — سارع بخدمة الوالدة' : 'من سبق لبق — بادر بخدمة الوالدة 💛'}</p>
            </div>
          </div>
          <button class="section-action" onclick="DarApp.switchTab('dar', 'mom')">الكل (${openMomReqs.length})</button>
        </div>

        ${canCreateMomReq ? `
          <button class="mom-hero-mic-btn" onclick="DarViews.DarHub.openNewMomRequestSheet()">
            ${DarIcons.get('mic', 20)}
            <span>سجّل طلب جديد للوالدة بالصوت أو الكتابة</span>
          </button>
        ` : ''}

        ${openMomReqs.length > 0 ? `
          <div class="stack-sm">
            ${openMomReqs.slice(0, 4).map(r => {
              const rem = r.claimedByName && r.expiresAt ? DarState.formatRemainingTimeAr(r.expiresAt) : '';
              const isLightOpen = !r.hasQatta && !r.claimedByName && r.kind !== 'قطة';
              return `
                <div class="spotlight-mom-item ${isLightOpen ? 'unclaimed' : ''}">
                  <div class="row-between" style="gap:8px;align-items:flex-start;" onclick="DarApp.switchTab('dar', 'mom')">
                    <div style="min-width:0;flex:1;cursor:pointer;">
                      <div class="font-bold" style="font-size:15px;color:var(--se-navy-900);line-height:1.4;">
                        ${r.reopenedCount > 0 && r.status === 'مفتوح' ? '⏰ ' : r.kind === 'قطة' || r.hasQatta ? '💰 ' : '🛍️ '}${DarState.esc(r.title)}${r.proofImageUrl ? ' 📸' : ''}
                      </div>
                      <div class="text-xs text-muted" style="margin-top:3px;">
                        ${r.claimedByName && !r.hasQatta
                          ? `${rem ? '⏱ ' + rem + ' • ' : ''}بواسطة ${DarState.esc(r.createdByName)}${r.comments && r.comments.length ? ` • 💬 ${r.comments.length}` : ''}`
                          : `المهلة: ${DarState.formatDurationLabelAr(r.durationHours)} • بواسطة ${DarState.esc(r.createdByName)}`}
                      </div>
                    </div>
                    ${r.hasQatta
                      ? `<span class="badge badge-gold" style="flex-shrink:0;">تم فتح قطة ✓</span>`
                      : r.claimedByName
                        ? `<span class="badge badge-success" style="flex-shrink:0;">تكفّل بها ${DarState.esc(r.claimedByName)}</span>`
                        : r.reopenedCount > 0
                          ? `<span class="badge badge-danger" style="flex-shrink:0;">أُعيد فتحه!</span>`
                          : `<span class="badge badge-navy" style="flex-shrink:0;">من سبق لبق</span>`}
                  </div>

                  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
                    ${isLightOpen ? `
                      <button class="btn btn-primary btn-sm" style="flex:1;" onclick="DarViews.DarHub.claimMomRequest(${r.id})">
                        ✋ أبشر.. تكفّل بها
                      </button>
                    ` : `
                      <button class="btn btn-soft btn-xs" onclick="DarViews.DarHub.openMomUpdateSheet(${r.id})">
                        ${DarIcons.get('camera', 13)} صورة / تعليق${r.comments && r.comments.length ? ` (${r.comments.length})` : ''}
                      </button>
                    `}
                    ${isAdmin ? `
                      <button class="btn btn-success btn-xs" onclick="DarViews.DarHub.completeMomRequest(${r.id})">
                        ✓ تم الاستلام
                      </button>
                    ` : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        ` : `<div class="text-xs text-muted" style="text-align:center;padding:10px 6px;background:rgba(255,255,255,0.75);border-radius:12px;">لا توجد طلبات مفتوحة للوالدة حالياً 🌿</div>`}
      </section>

      <!-- 4. إبراز خاص: القطات المفتوحة الآن -->
      <section class="spotlight-qattat-card ${visibleOpenQattat.length > 0 ? 'has-active' : ''}">
        <div class="spotlight-head">
          <div style="display:flex;align-items:center;gap:10px;min-width:0;">
            <div class="spotlight-icon qatta">💳</div>
            <div style="min-width:0;">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <h2 class="section-title" style="font-size:16.5px;">${isAdmin ? 'القطات المفتوحة الآن' : 'قطاتك المفتوحة'}</h2>
                ${visibleOpenQattat.length > 0
                  ? `<span class="spotlight-pulse-badge ${dueCount > 0 ? 'urgent' : 'blue'}">${dueCount > 0 ? `⚠️ عليك ${DarState.formatMoney(dueAmount)} ر.س` : `${visibleOpenQattat.length} مفتوحة`}</span>`
                  : ''}
              </div>
              <p class="text-xs text-muted" style="margin:2px 0 0;">إجمالي القطة ونصيب الفرد مع السداد الفوري</p>
            </div>
          </div>
          <button class="section-action" onclick="DarApp.switchTab('qattat')">السجل الكامل ${DarIcons.get('arrowLeft', 14)}</button>
        </div>

        ${visibleOpenQattat.length > 0
          ? `<div class="stack-sm">${visibleOpenQattat.map(q => DarViews.Qattat.renderQattaCardHtml(q)).join('')}</div>`
          : `<div class="card card-compact" style="display:flex;align-items:center;gap:12px;background:rgba(255,255,255,0.85);">
               <div style="width:40px;height:40px;border-radius:12px;background:var(--success-100);color:var(--success-700);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                 ${DarIcons.get('check', 20)}
               </div>
               <div>
                 <div class="font-bold text-sm">لا توجد قطات مفتوحة حالياً</div>
                 <div class="text-xs text-muted">جميع الالتزامات مسددة — الله يبارك فيكم</div>
               </div>
             </div>`}
      </section>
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
