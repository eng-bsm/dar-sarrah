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

  function render() {
    const el = document.getElementById('view-home');
    if (!el || !DarState.state.currentUser) return;

    const user = DarState.state.currentUser;
    const isAdmin = DarState.isAdmin();
    const isMom = DarState.isMomAccount();
    const canCreateMomReq = DarState.canCreateMomRequest();
    const myQattat = DarState.getVisibleQattat(false);
    const openMine = myQattat.filter(q => q.status === 'مفتوحة');

    let dueAmount = 0;
    let dueCount = 0;
    let firstDueQatta = null;
    openMine.forEach(q => {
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

    const openMomReqs = (DarState.state.data.momRequests || [])
      .map(DarState.parseMomRequest)
      .filter(r => r.status !== 'تم التنفيذ');

    const heroCardHtml = isMom ? `
      <section class="hero-wallet" style="padding:22px 20px 26px;">
        <div class="hero-wallet-top">
          <span class="badge badge-royal" style="font-size:11.5px;padding:5px 12px;">👑 سيدة الدار — الآمر والناهي</span>
        </div>
        <h2 style="margin:10px 0 6px;font-size:22px;font-weight:700;position:relative;z-index:2;">حياكِ الله يا الغالية أمنا سَرَّة 💛</h2>
        <p class="hero-blessing" style="margin:0 0 16px;">${DarState.esc(DarState.getSetting('الدعاء'))}</p>
        <button class="btn btn-block" style="position:relative;z-index:2;background:#FFFFFF;color:var(--se-navy-900);padding:18px;font-size:17px;border-radius:18px;box-shadow:0 10px 24px -10px rgba(0,0,0,0.35);" onclick="DarViews.DarHub.openNewMomRequestSheet()">
          ${DarIcons.get('mic', 24)}
          <span>اضغطي هنا واطلبي بصوتك 🎙️</span>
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
    ` : `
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
            <span class="hero-metric-val">${isAdmin ? DarState.formatMoney(allApprovedTotal) + ' ريال' : openMine.length}</span>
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
      <!-- 0. شريط أخبار ومستجدات دار سَرَّة الحي (يتحرك بسلاسة وهدوء) -->
      ${renderTickerHtml()}

      <!-- 1. البطاقة الرئيسية بهوية السعودية للطاقة -->
      ${heroCardHtml}

      <!-- 2. ركن طلبات الوالدة حفظها الله -->
      <section class="card stack-md">
        <div class="row-between">
          <div>
            <h2 class="section-title">${DarIcons.get('heart', 18)} طلبات الوالدة حفظها الله</h2>
            <p class="text-xs text-muted" style="margin:2px 0 0;">${canCreateMomReq ? 'تسجيل الطلبات مخصص للوالدة (سَرَّة) والأدمن' : 'سارع بخدمة الوالدة — من سبق لبق 💛'}</p>
          </div>
          <button class="section-action" onclick="DarApp.switchTab('dar', 'mom')">الكل (${openMomReqs.length})</button>
        </div>

        ${canCreateMomReq && !isMom ? `
          <button class="mom-hero-mic-btn" onclick="DarViews.DarHub.openNewMomRequestSheet()">
            ${DarIcons.get('mic', 22)}
            <span>سجّل طلب جديد للوالدة بالصوت أو الكتابة</span>
          </button>
        ` : ''}

        ${openMomReqs.length > 0 ? `
          <div class="stack-sm">
            ${openMomReqs.slice(0, 3).map(r => {
              const rem = r.claimedByName && r.expiresAt ? DarState.formatRemainingTimeAr(r.expiresAt) : '';
              return `
                <div class="hosp-row" onclick="DarApp.switchTab('dar', 'mom')" style="cursor:pointer;">
                  <div style="min-width:0;">
                    <div class="font-bold text-sm" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                      ${r.reopenedCount > 0 && r.status === 'مفتوح' ? '⏰ ' : r.kind === 'قطة' ? '💰 ' : '🛍️ '}${DarState.esc(r.title)}${r.proofImageUrl ? ' 📸' : ''}
                    </div>
                    <div class="text-xs text-muted">
                      ${r.claimedByName && !r.hasQatta
                        ? `${rem ? rem + ' • ' : ''}بواسطة ${DarState.esc(r.createdByName)}${r.comments && r.comments.length ? ` • 💬 ${r.comments.length}` : ''}`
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
              `;
            }).join('')}
          </div>
        ` : `<p class="text-xs text-muted" style="margin:0;text-align:center;padding:6px 0;">لا توجد طلبات مفتوحة للوالدة حالياً</p>`}
      </section>

      <!-- 3. قطاتك المفتوحة -->
      <section>
        <div class="section-head">
          <h2 class="section-title">${DarIcons.get('wallet', 18)} قطاتك المفتوحة</h2>
          <button class="section-action" onclick="DarApp.switchTab('qattat')">السجل الكامل ${DarIcons.get('arrowLeft', 14)}</button>
        </div>
        ${openMine.length > 0
          ? `<div class="stack-sm">${openMine.map(q => DarViews.Qattat.renderQattaCardHtml(q)).join('')}</div>`
          : `<div class="card card-compact" style="display:flex;align-items:center;gap:12px;">
               <div style="width:40px;height:40px;border-radius:12px;background:var(--success-100);color:var(--success-700);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                 ${DarIcons.get('check', 20)}
               </div>
               <div>
                 <div class="font-bold text-sm">لا توجد قطات مفتوحة عليك حالياً</div>
                 <div class="text-xs text-muted">جميع التزاماتك مسددة — الله يبارك فيك</div>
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

  return { render, rsvp, toggleHospitality, vote, openNewPollSheet, submitNewPoll };
})();
