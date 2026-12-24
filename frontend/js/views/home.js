/**
 * دار سَرَّة — Home View
 * Pulse Stories («نبض الدار») + Hero Wallet Card + Quick Actions + Open Qattat + Next Gathering + Daily Poll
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

    // Compute what current user still owes across open Qattat
    let dueAmount = 0;
    let dueCount = 0;
    let firstDueQatta = null;
    openMine.forEach(q => {
      const st = DarState.getMemberPaymentStatus(q.code, user.name);
      if (st.status !== 'معتمد' && st.status !== 'قيد المراجعة') {
        const share = DarState.getMemberShare(q, user.name);
        dueAmount += share;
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
    const urgentMom = openMomReqs.some(r => r.priority === 'عاجل');
    const memories = DarState.state.data.memories || [];
    const activeGathering = (DarState.state.data.gatherings || []).find(g => g.isActive) || (DarState.state.data.gatherings || [])[0];
    const activePoll = (DarState.state.data.polls || []).find(p => p.isActive) || (DarState.state.data.polls || [])[0];
    const liveGameActive = Object.values(DarState.state.data.gameRooms || {}).some(r => r && r.status && r.status !== 'idle' && r.status !== 'finished');
    const badges = DarState.getMemberBadges(user.name);

    el.innerHTML = `
      <!-- 1. شريط نبض الدار (Pulse Stories) -->
      <section aria-label="نبض الدار">
        <div class="pulse-strip no-scrollbar">
          <button class="pulse-item" onclick="DarApp.switchTab('dar', 'mom')">
            <div class="pulse-ring ${urgentMom ? 'urgent' : (openMomReqs.length ? '' : 'muted')}">
              <div class="pulse-inner">
                ${DarIcons.get('heart', 24)}
                ${openMomReqs.length ? `<span class="pulse-count">${openMomReqs.length}</span>` : ''}
              </div>
            </div>
            <span class="pulse-label">طلبات الوالدة</span>
          </button>

          <button class="pulse-item" onclick="DarApp.switchTab('qattat')">
            <div class="pulse-ring ${dueCount > 0 ? 'urgent' : 'muted'}">
              <div class="pulse-inner">
                ${DarIcons.get('wallet', 24)}
                ${openMine.length ? `<span class="pulse-count">${openMine.length}</span>` : ''}
              </div>
            </div>
            <span class="pulse-label">القطات</span>
          </button>

          <button class="pulse-item" onclick="DarApp.switchTab('games')">
            <div class="pulse-ring ${liveGameActive ? 'live' : ''}">
              <div class="pulse-inner">
                ${DarIcons.get('gamepad', 24)}
                ${liveGameActive ? `<span class="pulse-count">حي</span>` : ''}
              </div>
            </div>
            <span class="pulse-label">تحدي الدار</span>
          </button>

          <button class="pulse-item" onclick="DarApp.switchTab('dar', 'memories')">
            <div class="pulse-ring">
              <div class="pulse-inner">
                ${DarIcons.get('camera', 24)}
                ${memories.length ? `<span class="pulse-count">${memories.length}</span>` : ''}
              </div>
            </div>
            <span class="pulse-label">الذكريات</span>
          </button>

          <button class="pulse-item" onclick="DarApp.switchTab('dar', 'gathering')">
            <div class="pulse-ring ${activeGathering ? 'live' : 'muted'}">
              <div class="pulse-inner">
                ${DarIcons.get('calendar', 24)}
              </div>
            </div>
            <span class="pulse-label">الجمعة</span>
          </button>

          <button class="pulse-item" onclick="DarViews.Admin.openWrappedSheet()">
            <div class="pulse-ring">
              <div class="pulse-inner">
                ${DarIcons.get('trophy', 24)}
              </div>
            </div>
            <span class="pulse-label">حصاد الدار</span>
          </button>
        </div>
      </section>

      <!-- 2. بطاقة المحفظة الرئيسية (Hero Wallet Card) -->
      <section class="hero-wallet">
        <div class="hero-wallet-top">
          <span class="badge" style="background:rgba(255,255,255,0.12);color:#FFFFFF;">
            ${DarState.esc(user.category || 'أساسي')} • ${(DarState.state.data.members || []).length || 10} أعضاء
          </span>
          <span class="badge" style="background:rgba(198,155,70,0.2);color:var(--gold-400);">
            ${DarAPI.isSupabase() ? 'متصل لحظياً' : 'سحابي نشط'}
          </span>
        </div>

        <p class="hero-blessing">${DarState.esc(DarState.getSetting('الدعاء'))}</p>

        <div class="hero-status-row">
          <div>
            <p style="margin:0 0 4px;font-size:12px;color:rgba(255,255,255,0.72);">
              ${dueCount > 0 ? `مستحق عليك في ${dueCount} قطة مفتوحة` : 'حالتك المالية في الدار'}
            </p>
            <p class="hero-amount">
              ${dueCount > 0
                ? `${DarState.formatMoney(dueAmount)} <small>ريال</small>`
                : `وضعك سليم <small style="color:#4ADE80;">✓</small>`}
            </p>
          </div>

          ${firstDueQatta
            ? `<button class="btn btn-gold btn-sm" onclick="DarViews.Qattat.openReceiptSheet('${DarState.esc(firstDueQatta.code)}')">
                 ${DarIcons.get('upload', 15)}
                 <span>ارفع إيصال</span>
               </button>`
            : `<button class="btn btn-sm" style="background:rgba(255,255,255,0.14);color:#FFFFFF;" onclick="DarViews.Qattat.openWizard()">
                 ${DarIcons.get('plus', 15)}
                 <span>قطة جديدة</span>
               </button>`}
        </div>

        ${badges.length ? `
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px;">
            ${badges.map(b => `<span class="badge" style="background:rgba(255,255,255,0.1);color:var(--gold-400);font-size:10.5px;">✦ ${DarState.esc(b.label)}</span>`).join('')}
          </div>` : ''}

        <div class="hero-metrics">
          <div class="hero-metric">
            <span class="hero-metric-lbl">مدفوعاتك 2026</span>
            <span class="hero-metric-val">${DarState.formatMoney(myApprovedTotal)} ر.س</span>
          </div>
          <div class="hero-metric">
            <span class="hero-metric-lbl">${isAdmin ? 'إجمالي الدار' : 'قطاتك المفتوحة'}</span>
            <span class="hero-metric-val">${isAdmin ? DarState.formatMoney(allApprovedTotal) + ' ر.س' : openMine.length}</span>
          </div>
          <div class="hero-metric">
            <span class="hero-metric-lbl">طلبات الوالدة</span>
            <span class="hero-metric-val">${openMomReqs.length} نشط</span>
          </div>
        </div>
      </section>

      <!-- 3. شريط الإجراءات السريعة (Quick Actions) -->
      <section class="quick-grid" aria-label="إجراءات سريعة">
        <button class="quick-tile" onclick="DarViews.Qattat.openWizard()">
          <span class="quick-tile-ico gold">${DarIcons.get('plus', 20)}</span>
          <span class="quick-tile-lbl">قطة جديدة</span>
        </button>
        <button class="quick-tile" onclick="DarViews.DarHub.openNewMomRequestSheet()">
          <span class="quick-tile-ico rose">${DarIcons.get('heart', 20)}</span>
          <span class="quick-tile-lbl">طلب للوالدة</span>
        </button>
        <button class="quick-tile" onclick="DarViews.Qattat.openTransferSheet()">
          <span class="quick-tile-ico navy">${DarIcons.get('bank', 20)}</span>
          <span class="quick-tile-lbl">حسابات التحويل</span>
        </button>
        <button class="quick-tile" onclick="DarViews.DarHub.openNewMemorySheet()">
          <span class="quick-tile-ico emerald">${DarIcons.get('camera', 20)}</span>
          <span class="quick-tile-lbl">ذكرى / بشارة</span>
        </button>
      </section>

      <!-- 4. القطات المفتوحة لك الآن -->
      ${openMine.length > 0 ? `
        <section>
          <div class="section-head">
            <h2 class="section-title">${DarIcons.get('wallet', 18)} قطاتك المفتوحة</h2>
            <button class="section-action" onclick="DarApp.switchTab('qattat')">عرض الكل ${DarIcons.get('arrowLeft', 14)}</button>
          </div>
          <div class="stack-sm">
            ${openMine.slice(0, 3).map(q => DarViews.Qattat.renderQattaCardHtml(q)).join('')}
          </div>
        </section>
      ` : ''}

      <!-- 5. بطاقة الجمعة القادمة والضيافة -->
      ${activeGathering ? renderGatheringWidget(activeGathering) : ''}

      <!-- 6. تصويت اليوم السريع -->
      ${activePoll ? renderPollWidget(activePoll) : ''}

      <!-- 7. آخر خبر أو ذكرى في الدار -->
      ${memories.length > 0 ? `
        <section>
          <div class="section-head">
            <h2 class="section-title">${DarIcons.get('sparkle', 18)} آخر أخبار وذكريات الدار</h2>
            <button class="section-action" onclick="DarApp.switchTab('dar', 'memories')">المزيد ${DarIcons.get('arrowLeft', 14)}</button>
          </div>
          ${DarViews.DarHub.renderMemoryCardHtml(memories[0], true)}
        </section>
      ` : ''}
    `;
  }

  function renderGatheringWidget(g) {
    const user = DarState.state.currentUser.name;
    const myRsvp = (g.rsvps || {})[user] || '';
    const yesNames = Object.entries(g.rsvps || {}).filter(([, v]) => v === 'yes').map(([k]) => k);
    const hosp = g.hospitality || [];

    return `
      <section class="card stack-md">
        <div class="row-between">
          <div>
            <span class="badge badge-success" style="margin-bottom:6px;">الجمعة القادمة</span>
            <h2 class="section-title" style="font-size:15.5px;">${DarState.esc(g.title)}</h2>
            <p class="text-xs text-muted" style="margin:3px 0 0;">${DarState.esc(g.location)} • ${DarState.formatDateTimeAr(g.eventDatetime)}</p>
          </div>
          <button class="btn btn-soft btn-xs" onclick="DarApp.switchTab('dar', 'gathering')">التفاصيل</button>
        </div>

        <div class="rsvp-bar">
          <button class="rsvp-btn ${myRsvp === 'yes' ? 'active-yes' : ''}" onclick="DarViews.Home.rsvp('${g.id}', 'yes')">جاي ✓</button>
          <button class="rsvp-btn ${myRsvp === 'maybe' ? 'active-maybe' : ''}" onclick="DarViews.Home.rsvp('${g.id}', 'maybe')">يمكن</button>
          <button class="rsvp-btn ${myRsvp === 'no' ? 'active-no' : ''}" onclick="DarViews.Home.rsvp('${g.id}', 'no')">معتذر</button>
        </div>

        ${yesNames.length ? `<p class="text-xs text-muted" style="margin:0;">المؤكدون (${yesNames.length}): <strong style="color:var(--navy-900);">${DarState.esc(yesNames.join('، '))}</strong></p>` : ''}

        ${hosp.length ? `
          <div class="stack-sm">
            <span class="text-xs font-bold text-muted">قائمة الضيافة (اضغط لحجز الصنف باسمك):</span>
            <div class="hosp-list">
              ${hosp.slice(0, 4).map(h => `
                <div class="hosp-row">
                  <span class="text-sm font-bold">${DarState.esc(h.item)}</span>
                  ${h.claimedBy
                    ? `<button class="badge badge-success" onclick="DarViews.Home.toggleHospitality('${g.id}', '${DarState.esc(h.id)}')">عليّ: ${DarState.esc(h.claimedBy)}${h.claimedBy === user ? ' ✕' : ''}</button>`
                    : `<button class="btn btn-outline btn-xs" onclick="DarViews.Home.toggleHospitality('${g.id}', '${DarState.esc(h.id)}')">أبشر عليّ</button>`}
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </section>
    `;
  }

  function renderPollWidget(poll) {
    const user = DarState.state.currentUser.name;
    const votes = poll.votes || {};
    const myVote = votes[user] || '';
    const totalVotes = Object.keys(votes).length;

    return `
      <section class="card stack-sm">
        <div class="row-between">
          <span class="badge badge-gold">تصويت اليوم السريع</span>
          <button class="section-action" onclick="DarViews.Home.openNewPollSheet()">+ تصويت جديد</button>
        </div>
        <h2 style="margin:2px 0 4px;font-size:15px;font-weight:800;">${DarState.esc(poll.question)}</h2>
        <div class="stack-sm">
          ${(poll.options || []).map(opt => {
            const count = Object.values(votes).filter(v => v === opt.id).length;
            const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
            const isMine = myVote === opt.id;
            return `
              <button class="poll-option ${isMine ? 'voted' : ''}" onclick="DarViews.Home.vote('${poll.id}', '${DarState.esc(opt.id)}')">
                <div class="poll-fill" style="width:${totalVotes > 0 ? pct : 0}%;"></div>
                <div class="poll-option-inner">
                  <span>${isMine ? '✓ ' : ''}${DarState.esc(opt.label)}</span>
                  <span class="text-xs text-muted">${totalVotes > 0 ? `${pct}% (${count})` : ''}</span>
                </div>
              </button>
            `;
          }).join('')}
        </div>
        <p class="text-xs text-muted" style="margin:2px 0 0;">إجمالي الأصوات: ${totalVotes}</p>
      </section>
    `;
  }

  async function rsvp(gatheringId, status) {
    const g = (DarState.state.data.gatherings || []).find(x => String(x.id) === String(gatheringId));
    if (!g) return;
    const rsvps = Object.assign({}, g.rsvps || {}, { [DarState.state.currentUser.name]: status });
    g.rsvps = rsvps;
    render();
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
    render();
    DarViews.DarHub.render();
    await DarAPI.updateGathering(g.id, { hospitality: hosp });
    DarUI.playSound('point');
  }

  async function vote(pollId, optionId) {
    await DarAPI.votePoll(pollId, optionId);
    DarUI.playSound('point');
    render();
    DarUI.toast('تم تسجيل صوتك ✓');
  }

  function openNewPollSheet() {
    DarUI.openSheet({
      title: 'إنشاء تصويت عائلي سريع',
      subtitle: 'يظهر للجميع في الصفحة الرئيسية فوراً',
      html: `
        <form onsubmit="DarViews.Home.submitNewPoll(event)" class="stack-md">
          <div class="field">
            <label class="field-label">السؤال</label>
            <input id="pollQInput" class="input" required placeholder="مثال: وش نطلب عشا الليلة؟" />
          </div>
          <div class="field">
            <label class="field-label">الخيارات (خيار في كل سطر)</label>
            <textarea id="pollOptsInput" class="textarea" required placeholder="مشويات\nبخاري\nبرجر"></textarea>
          </div>
          <button type="submit" class="btn btn-primary btn-block">نشر التصويت الآن</button>
        </form>
      `
    });
  }

  async function submitNewPoll(e) {
    e.preventDefault();
    const q = document.getElementById('pollQInput').value.trim();
    const opts = document.getElementById('pollOptsInput').value.split('\n').map(s => s.trim()).filter(Boolean);
    if (!q || opts.length < 2) {
      DarUI.toast('أدخل سؤالاً وخيارين على الأقل');
      return;
    }
    await DarAPI.createPoll(q, opts);
    DarUI.closeSheet();
    await DarApp.refreshData(false);
    DarUI.toast('تم نشر التصويت للجميع ✓');
  }

  return { render, rsvp, toggleHospitality, vote, openNewPollSheet, submitNewPoll };
})();
