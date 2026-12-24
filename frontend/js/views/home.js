/**
 * دار سَرَّة — Calm, Focused Home View (Zero Clutter)
 * Shows only the 3 essential things on entry:
 * 1) Saudi Energy Navy Wave Summary Card (your exact financial status at a glance)
 * 2) Your Open Qattat (if any)
 * 3) Mom's Requests Card with big Voice/Text button («طلبات الوالدة حفظها الله»)
 */
window.DarViews = window.DarViews || {};

window.DarViews.Home = (function () {
  function render() {
    const el = document.getElementById('view-home');
    if (!el || !DarState.state.currentUser) return;

    const user = DarState.state.currentUser;
    const isAdmin = DarState.isAdmin();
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

    const openMomReqs = (DarState.state.data.momRequests || []).filter(r => r.status !== 'تم التنفيذ');

    el.innerHTML = `
      <!-- 1. البطاقة الرئيسية الهادئة بهوية السعودية للطاقة -->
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

        <!-- موجة السعودية للطاقة الناعمة أسفل البطاقة -->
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

      <!-- 2. قطاتك المفتوحة (واضحة ومباشرة بدون زحمة) -->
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

      <!-- 3. ركن طلبات الوالدة حفظها الله (بارز وسهل جداً بالصوت والكتابة) -->
      <section class="card stack-md">
        <div class="row-between">
          <div>
            <h2 class="section-title">${DarIcons.get('heart', 18)} طلبات الوالدة حفظها الله</h2>
            <p class="text-xs text-muted" style="margin:2px 0 0;">تظهر للجميع — يمكن تسجيل الطلب بالصوت أو الكتابة</p>
          </div>
          <button class="section-action" onclick="DarApp.switchTab('dar', 'mom')">الكل (${openMomReqs.length})</button>
        </div>

        <button class="btn btn-primary btn-block" style="padding:14px;" onclick="DarViews.DarHub.openNewMomRequestSheet(true)">
          ${DarIcons.get('mic', 18)}
          <span>سجّل طلب للوالدة بالصوت أو الكتابة</span>
        </button>

        ${openMomReqs.length > 0 ? `
          <div class="stack-sm">
            ${openMomReqs.slice(0, 2).map(r => `
              <div class="hosp-row" onclick="DarApp.switchTab('dar', 'mom')" style="cursor:pointer;">
                <div style="min-width:0;">
                  <div class="font-bold text-sm" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${DarState.esc(r.title)}</div>
                  <div class="text-xs text-muted">${DarState.esc(r.category)} • بواسطة ${DarState.esc(r.createdByName)}</div>
                </div>
                ${r.hasQatta
                  ? `<span class="badge badge-gold" style="flex-shrink:0;">تم فتح قطة ✓</span>`
                  : r.claimedByName
                    ? `<span class="badge badge-success" style="flex-shrink:0;">عليّ: ${DarState.esc(r.claimedByName)}</span>`
                    : `<span class="badge ${r.priority === 'عاجل' ? 'badge-danger' : 'badge-navy'}" style="flex-shrink:0;">${DarState.esc(r.priority)}</span>`}
              </div>
            `).join('')}
          </div>
        ` : ''}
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
