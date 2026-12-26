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
  let momDraftKind = 'خفيف';
  let momDraftHours = 24;
  let momCustomMode = false;

  const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB (full Supabase Free tier limit)

  // Live In-Platform Video Camera Recorder state
  let recStream = null;
  let recMedia = null;
  let recChunks = [];
  let recTimer = null;
  let recSeconds = 0;
  let recFacing = 'environment';
  let recTarget = 'memory'; // 'memory' | 'mom'

  const KIND_META = {
    'مولود': { cls: 'kind-baby', icon: '🍼', badge: 'بشارة مولود', group: 'celebration' },
    'ذكرى زواج': { cls: 'kind-wedding', icon: '💍', badge: 'ذكرى زواج', group: 'celebration' },
    'تخرج': { cls: 'kind-grad', icon: '🎓', badge: 'تخرج وإنجاز', group: 'celebration' },
    'ذكريات': { cls: 'kind-memory', icon: '📸', badge: 'ذكريات الدار', group: 'memory' },
    'خبر': { cls: 'kind-news', icon: '📰', badge: 'خبر جديد', group: 'news' }
  };

  function setSubTab(tab) {
    subTab = tab || 'mom';
    render();
  }

  function setMemoryFilter(f) {
    memoryFilter = f || 'all';
    render();
  }

  function render() {
    if (!DarState.state.currentUser) return;
    const momEl = document.getElementById('view-mom');
    if (momEl) momEl.innerHTML = renderMomRequests();
    const newsEl = document.getElementById('view-news');
    if (newsEl) newsEl.innerHTML = renderMemories();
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
        ` : `
          <div class="stack-sm">
            ${ranked.slice(0, 5).map((item, idx) => {
              const pct = Math.max(14, Math.round(((item.done * 2 + item.active) / maxScore) * 100));
              const badgeTxt = item.done > 0
                ? `${item.done} ${item.done === 1 ? 'طلب مُنجز' : item.done === 2 ? 'طلبان مُنجزان' : 'طلبات مُنجزة'}`
                : `${item.active} قيد التوصيل`;
              return `
                <div class="birr-row ${idx === 0 ? 'top1' : ''}">
                  <div class="birr-medal">${medals[idx] || (idx + 1)}</div>
                  <div style="flex:1;min-width:0;">
                    <div class="row-between">
                      <strong class="text-sm" style="color:var(--se-navy-900);">${DarState.esc(item.name)}</strong>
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
        `}
      </section>
    `;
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

  function openNewMomRequestSheet() {
    if (!DarState.canCreateMomRequest()) {
      DarUI.toast('إضافة طلبات الوالدة مخصصة للوالدة (سَرَّة) والأدمن فقط');
      return;
    }
    const isMom = DarState.isMomAccount();
    momDraftKind = 'خفيف';
    momDraftHours = 24;
    momCustomMode = false;

    DarUI.openSheet({
      title: isMom ? 'اطلبي اللي تبغينه يا أمي 💛' : 'طلب جديد للوالدة حفظها الله',
      subtitle: 'اضغطي المايك وتكلمي بصوتك، ثم اضغطي إرسال',
      html: `
        <form onsubmit="DarViews.DarHub.submitMomRequest(event)" class="stack-md">
          <!-- زر الصوت العملاق والسهل للوالدة -->
          <button type="button" id="momVoiceHeroBtn" onclick="DarUI.toggleSpeech('momReqTitle','momVoiceHeroBtn')" class="mom-hero-mic-btn" style="${isMom ? 'padding:20px;font-size:20px;border-radius:20px;' : ''}">
            ${DarIcons.get('mic', isMom ? 30 : 24)}
            <span>اضغطي هنا وتكلمي بصوتك 🎙️</span>
          </button>

          <div class="field">
            <label class="field-label" style="font-size:${isMom ? '18px' : '14px'};">إيش الطلب؟ (يتعبّأ بالصوت أو بالكتابة)</label>
            <textarea id="momReqTitle" class="textarea" required style="font-size:${isMom ? '22px' : '18px'};min-height:${isMom ? '108px' : '92px'};line-height:1.6;" placeholder="مثال: مناديل وعصير برتقال، أو مشتهية حلى..."></textarea>
          </div>

          <div class="field">
            <label class="field-label" style="font-size:${isMom ? '18px' : '13.5px'};">نوع الطلب</label>
            <div class="mom-kind-grid">
              <button type="button" id="momKindLight" class="mom-kind-card active" onclick="DarViews.DarHub.selectMomKind('خفيف')" style="${isMom ? 'padding:18px 12px;' : ''}">
                <span style="font-size:${isMom ? '32px' : '24px'};">🛍️</span>
                <strong style="font-size:${isMom ? '18px' : '14px'};color:var(--se-navy-900);">طلب خفيف وسريع</strong>
                <span class="${isMom ? 'text-sm' : 'text-xs'} text-muted">من سبق لبق</span>
              </button>
              <button type="button" id="momKindQatta" class="mom-kind-card" onclick="DarViews.DarHub.selectMomKind('قطة')" style="${isMom ? 'padding:18px 12px;' : ''}">
                <span style="font-size:${isMom ? '32px' : '24px'};">💰</span>
                <strong style="font-size:${isMom ? '18px' : '14px'};color:var(--se-navy-900);">يحتاج قطة</strong>
                <span class="${isMom ? 'text-sm' : 'text-xs'} text-muted">يفتح لها بسّام قطة</span>
              </button>
            </div>
          </div>

          <div id="momDurationSection" class="field">
            <label class="field-label" style="font-size:${isMom ? '18px' : '13px'};">
              <span>متى تحتاجينه؟</span>
              ${!isMom ? '<span class="text-xs text-muted">الافتراضي: يوم واحد</span>' : ''}
            </label>
            ${isMom ? `
              <div class="grid-2" id="momDurationChips">
                <button type="button" class="duration-chip active" data-hrs="24" style="padding:16px 10px;font-size:17px;" onclick="DarViews.DarHub.selectMomDuration(24)">عادي (اليوم)</button>
                <button type="button" class="duration-chip" data-hrs="3" style="padding:16px 10px;font-size:17px;" onclick="DarViews.DarHub.selectMomDuration(3)">مستعجل (3 ساعات)</button>
              </div>
              <div id="momCustomDurRow" class="hidden"></div>
            ` : `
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
            `}
          </div>

          <button type="submit" class="btn btn-success btn-block" style="padding:${isMom ? '20px' : '16px'};font-size:${isMom ? '21px' : '16.5px'};border-radius:18px;">
            ${isMom ? '✅ إرسال الطلب للعيال الآن' : 'إرسال الطلب الآن ✓'}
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
    const title = document.getElementById('momReqTitle').value.trim();
    if (!title) return;

    let durationHours = momDraftHours;
    if (momDraftKind === 'خفيف' && momCustomMode) {
      const n = Math.max(1, parseInt(document.getElementById('momCustomVal')?.value || '1', 10) || 1);
      const unit = document.getElementById('momCustomUnit')?.value || 'hours';
      durationHours = unit === 'days' ? n * 24 : n;
    }

    await DarAPI.addMomRequest({
      title,
      details: '',
      kind: momDraftKind,
      durationHours
    });
    DarUI.closeSheet();
    DarUI.playSound('correct');
    DarUI.toast('أبشري! تم إرسال الطلب وإشعار العائلة ✓');
    await DarApp.refreshData(false);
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
            <div id="momProofImgLbl" class="text-xs font-bold text-muted" style="text-align:center;">اختياري — الفيديو حتى 50 م.ب (التصوير المباشر يُضغط تلقائياً)</div>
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
        if (lbl) lbl.textContent = '⚠️ الفيديو أكبر من 50 م.ب — صوّر من داخل المنصة ليُضغط تلقائياً';
        if (prev) { prev.innerHTML = ''; prev.classList.add('hidden'); }
        DarUI.toast('حجم الفيديو أكبر من 50 ميقابايت — استخدم «تصوير فيديو» داخل المنصة للضغط التلقائي');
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

  function renderMemories() {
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

    const list = DarState.getVisibleMemories(activeMajlisTab);
    const canPostHere = DarState.canPostInMajlis(activeMajlisTab);

    const heroMeta = {
      all: {
        title: '🌿 ساحة الدار (العام)',
        sub: 'بشارات المواليد والزواج والتخرج وأخبار العائلة الرسمية — تفاعلات فقط بدون تعليقات',
        btn: 'نشر بشارة / خبر',
        emptyTitle: 'لا توجد أخبار أو بشارات رسمية بعد',
        emptySub: DarState.isStaff()
          ? 'انشر أول بشارة أو خبر رسمي ليصل لجميع أفراد دار سَرَّة 🌿'
          : 'تظهر هنا الأخبار الرسمية والبشارات التي تنشرها الإدارة لجميع العائلة 🌿'
      },
      male: {
        title: '👨 مجلس الرجال',
        sub: '🔒 خاص بأبناء وأحفاد الدار فقط — صور الكشتات والجمعات وسوالف العيال',
        btn: 'نشر بمجلس الرجال',
        emptyTitle: 'مجلس الرجال بانتظار أول مشاركة!',
        emptySub: 'شارك صورك وفيديوهاتك وسوالفك مع العيال بخصوصية تامة 🔒'
      },
      female: {
        title: '👩 مجلس البنات والسيدات',
        sub: '🔒 خاص ببنات وحفيدات الدار فقط — صوركم وتجمعاتكم وسوالفكم بخصوصية',
        btn: 'نشر بمجلس البنات',
        emptyTitle: 'مجلس البنات والسيدات بانتظار أول مشاركة!',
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

      ${countdownHtml}

      ${list.length === 0
        ? `<div class="card" style="text-align:center;padding:30px 16px;">
             <div style="font-size:32px;margin-bottom:8px;">${activeMajlisTab === 'female' ? '🌸' : activeMajlisTab === 'male' ? '☕' : '🌿'}</div>
             <p class="font-bold" style="margin:0 0 6px;color:var(--se-navy-900);">${heroMeta.emptyTitle}</p>
             <p class="text-xs text-muted" style="margin:0 0 14px;">${heroMeta.emptySub}</p>
             ${canPostHere ? `<button type="button" class="btn btn-primary btn-sm" onclick="DarViews.DarHub.openNewMemorySheet('${activeMajlisTab}')">+ ${heroMeta.btn}</button>` : ''}
           </div>`
        : `<div class="stack-md">${list.map(m => renderMemoryCardHtml(m)).join('')}</div>`}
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

  function renderMemoryCardHtml(rawM) {
    const m = DarState.parseMemory(rawM);
    const meta = KIND_META[m.kind] || KIND_META['ذكريات'];
    const me = DarState.state.currentUser.name;
    const reactions = m.reactions || {};
    const emojis = ['❤️', '🤲', '🎉', '👏'];
    const comments = m.comments || [];
    const whenText = DarState.formatRelativeAr(m.createdAt) || DarState.formatDateAr(m.eventDate);
    const canComment = DarState.canCommentOnMemory(m);
    const isStaff = DarState.isStaff();
    const canDel = DarState.canDeleteMemory(m);

    return `
      <article class="feed-card ${m.pinned ? 'is-pinned' : ''}">
        <div class="feed-card-accent ${meta.cls}"></div>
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
              <div class="text-xs text-muted">${DarState.esc(whenText)}${m.eventDate ? ' • ' + DarState.formatDateAr(m.eventDate) : ''}</div>
            </div>
          </div>
          <div style="display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end;">
            <span class="badge badge-navy" style="font-size:10.5px;">${meta.icon} ${meta.badge}</span>
            ${m.isAnnual ? '<span class="badge badge-gold" style="font-size:10px;">سنوية</span>' : ''}
          </div>
        </div>

        ${m.imageUrl ? `
          <div class="feed-photo-wrap">
            ${DarState.renderMediaHtml(m.imageUrl, m.title, 'feed-photo')}
          </div>
        ` : ''}

        <div class="feed-card-body">
          <h3 class="feed-card-title">${DarState.esc(m.title)}</h3>
          ${m.body ? `<p class="feed-card-text">${DarState.esc(m.body)}</p>` : ''}
        </div>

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

          ${canComment ? `
            <button class="feed-comment-btn" onclick="DarViews.DarHub.openCommentsSheet('${m.id}')">
              ${DarIcons.get('message', 14)}
              <span>التعليقات (${comments.length})</span>
            </button>
          ` : `
            <span class="text-xs text-muted" style="font-weight:700;padding:4px 8px;">🌿 تفاعلات فقط</span>
          `}
        </div>
        ${buildReactionWhoBarHtml(m, emojis)}
        ${(isStaff || canDel) ? `
          <div class="feed-mod-bar">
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
      banner: '🌿 ساحة الدار (العام): يظهر لجميع أفراد العائلة — تفاعلات بالإيموجي فقط بدون تعليقات',
      btn: 'نشر في ساحة الدار للجميع ✓',
      toast: 'تم النشر في ساحة الدار (العام) وإشعار العائلة ✓'
    };
  }

  function openReactionsSheet(memoryId, filterEmoji = 'all') {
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
      DarUI.toast('🌿 ساحة الدار للتفاعلات فقط — التعليقات داخل كل مجلس لحاله');
      return;
    }
    const comments = m.comments || [];

    DarUI.openSheet({
      title: m.majlis === 'female' ? 'تعليقات مجلس البنات والسيدات' : 'تعليقات مجلس الرجال',
      subtitle: m.title,
      html: `
        <div class="stack-md">
          ${comments.length === 0
            ? '<div class="card card-compact text-xs text-muted" style="text-align:center;">كن أول من يكتب تهنئة أو تعليقاً جميلاً ✨</div>'
            : `<div class="stack-sm">
                 ${comments.map(c => `
                   <div class="card card-compact" style="background:var(--bg-subtle);padding:10px 12px;">
                     <div class="row-between" style="margin-bottom:3px;">
                       <strong class="text-xs" style="color:var(--se-navy-900);">${DarState.esc(DarState.displayName(c.author))}</strong>
                       <span class="text-xs text-muted">${DarState.formatRelativeAr(c.at)}</span>
                     </div>
                     <div class="text-sm" style="line-height:1.5;">${DarState.esc(c.text)}</div>
                   </div>
                 `).join('')}
               </div>`}

          <form onsubmit="DarViews.DarHub.comment(event, '${m.id}')" style="display:flex;gap:8px;">
            <input id="memSheetCmtInput" class="input" required placeholder="اكتب تعليقك أو تهنئتك..." />
            <button type="submit" class="btn btn-primary btn-sm">إرسال</button>
          </form>
        </div>
      `
    });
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
    const postable = [
      { id: 'all', label: '🌿 ساحة الدار (العام — للجميع)' },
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

    DarUI.openSheet({
      title: targetMajlis === 'all'
        ? 'نشر بشارة أو خبر في ساحة الدار 🌿'
        : targetMajlis === 'female'
          ? 'نشر جديد في مجلس البنات والسيدات 👩'
          : 'نشر جديد في مجلس الرجال 👨',
      subtitle: 'يدعم الصور والفيديو المباشر بخصوصية كاملة حسب المجلس المختار',
      html: `
        <form onsubmit="DarViews.DarHub.submitMemory(event)" class="stack-md">
          <div id="memMajlisBanner" class="majlis-privacy-banner tone-${bMeta.tone}">
            ${bMeta.banner}
          </div>

          ${postable.length > 1 ? `
            <div class="field">
              <label class="field-label">مكان النشر (المجلس)</label>
              <select id="memMajlis" class="select" onchange="DarViews.DarHub.onChangeMemMajlis()">
                ${postable.map(opt => `
                  <option value="${opt.id}" ${opt.id === targetMajlis ? 'selected' : ''}>${opt.label}</option>
                `).join('')}
              </select>
            </div>
          ` : `<input id="memMajlis" type="hidden" value="${targetMajlis}" />`}

          <div class="grid-2">
            <div class="field">
              <label class="field-label">التصنيف</label>
              <select id="memKind" class="select">
                <option value="خبر" ${targetMajlis === 'all' ? 'selected' : ''}>📰 خبر جديد</option>
                <option value="مولود">🍼 بشارة مولود</option>
                <option value="ذكرى زواج">💍 ذكرى زواج</option>
                <option value="تخرج">🎓 تخرج / إنجاز</option>
                <option value="ذكريات" ${targetMajlis !== 'all' ? 'selected' : ''}>📸 ذكريات وجمعة</option>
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
            <label class="field-label" style="margin:0;">إرفاق صورة أو فيديو (اختياري — حتى 50 م.ب)</label>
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
    if (lbl) lbl.textContent = 'اختياري — الفيديو حتى 50 م.ب (التصوير المباشر يُضغط تلقائياً)';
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
        if (lbl) lbl.textContent = '⚠️ الفيديو أكبر من 50 م.ب — صوّر من داخل المنصة ليُضغط تلقائياً';
        if (prev) { prev.innerHTML = ''; prev.classList.add('hidden'); }
        DarUI.toast('حجم الفيديو أكبر من 50 ميقابايت — استخدم «تصوير فيديو» داخل المنصة للضغط التلقائي');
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
    try {
      await DarAPI.addMemoryComment(memoryId, text);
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

  return {
    setSubTab,
    setMemoryFilter,
    setMajlisTab,
    onChangeMemMajlis,
    render,
    renderMemoryCardHtml,
    openNewMomRequestSheet,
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
    openCommentsSheet,
    openReactionsSheet,
    openNewMemorySheet,
    togglePinMemory,
    openMoveMemorySheet,
    submitMoveMemory,
    confirmDeleteMemory,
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
    openNewGatheringSheet,
    submitGathering
  };
})();
