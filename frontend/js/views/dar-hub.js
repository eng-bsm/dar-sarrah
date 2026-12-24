/**
 * دار سَرَّة — Dar Hub View
 * 1) طلبات الوالدة حفظها الله (with private Qatta indicator)
 * 2) الذكريات والمناسبات وأخبار الدار (Baby, Wedding, Graduation, Photos, Reactions, Comments)
 * 3) الجمعات والضيافة (RSVP + Hospitality Checklist)
 */
window.DarViews = window.DarViews || {};

window.DarViews.DarHub = (function () {
  let subTab = 'mom'; // 'mom' | 'memories' | 'gathering'
  let pickedMemoryImg = '';

  const KIND_META = {
    'مولود': { cls: 'kind-baby', icon: '🍼', badge: 'بشارة مولود' },
    'ذكرى زواج': { cls: 'kind-wedding', icon: '💍', badge: 'ذكرى زواج' },
    'تخرج': { cls: 'kind-grad', icon: '🎓', badge: 'تخرج وإنجاز' },
    'ذكريات': { cls: 'kind-memory', icon: '📸', badge: 'ذكريات الدار' },
    'خبر': { cls: 'kind-news', icon: '🌿', badge: 'خبر ودعاء' }
  };

  function setSubTab(tab) {
    subTab = tab || 'mom';
    render();
  }

  function render() {
    const el = document.getElementById('view-dar');
    if (!el || !DarState.state.currentUser) return;

    el.innerHTML = `
      <div class="segmented">
        <button class="segmented-btn ${subTab === 'mom' ? 'active' : ''}" onclick="DarViews.DarHub.setSubTab('mom')">طلبات الوالدة</button>
        <button class="segmented-btn ${subTab === 'memories' ? 'active' : ''}" onclick="DarViews.DarHub.setSubTab('memories')">الذكريات والأخبار</button>
        <button class="segmented-btn ${subTab === 'gathering' ? 'active' : ''}" onclick="DarViews.DarHub.setSubTab('gathering')">الجمعات</button>
      </div>

      ${subTab === 'mom' ? renderMomRequests() : subTab === 'memories' ? renderMemories() : renderGatherings()}
    `;
  }

  // ================= 1. طلبات الوالدة حفظها الله =================
  function renderMomRequests() {
    const reqs = DarState.state.data.momRequests || [];
    const me = DarState.state.currentUser.name;
    const isAdmin = DarState.isAdmin();

    return `
      <div class="hero-wallet" style="padding:18px 18px 20px;">
        <p style="margin:0 0 4px;font-size:11.5px;color:#B3F5FF;font-weight:600;">ركن البرّ وخدمة الوالدة</p>
        <h2 style="margin:0 0 5px;font-size:18px;font-weight:700;">طلبات الوالدة (سَرَّة) حفظها الله</h2>
        <p style="margin:0 0 14px;font-size:12px;color:rgba(255,255,255,0.82);">تظهر للجميع — تقدر الوالدة أو أي عضو يسجّل الطلب بالصوت أو الكتابة</p>
        <button class="btn btn-block" style="background:#FFFFFF;color:var(--se-navy-900);padding:13px;" onclick="DarViews.DarHub.openNewMomRequestSheet(true)">
          ${DarIcons.get('mic', 18)}
          <span>سجّل طلب للوالدة بالصوت أو الكتابة</span>
        </button>
      </div>

      ${reqs.length === 0
        ? `<div class="card" style="text-align:center;padding:28px 16px;">
             <p class="font-bold" style="margin:0 0 4px;">لا توجد طلبات مسجلة حالياً</p>
             <p class="text-xs text-muted" style="margin:0;">أضف أي احتياج أو موعد للوالدة بالصوت أو الكتابة ليراه الجميع</p>
           </div>`
        : `<div class="stack-sm">
             ${reqs.map(r => {
               const linkedQatta = r.linkedQattaCode
                 ? (DarState.state.data.qattat || []).find(q => q.code === r.linkedQattaCode)
                 : null;
               const canSeeLinkedQatta = Boolean(linkedQatta && (isAdmin || DarState.isParticipantInQatta(linkedQatta)));
               const isDone = r.status === 'تم التنفيذ';

               return `
                 <article class="card card-compact stack-sm">
                   <div class="row-between">
                     <div style="display:flex;gap:6px;flex-wrap:wrap;">
                       <span class="badge ${r.priority === 'عاجل' ? 'badge-danger' : 'badge-navy'}">${DarState.esc(r.priority)} • ${DarState.esc(r.category)}</span>
                       <span class="badge ${isDone ? 'badge-success' : r.hasQatta ? 'badge-gold' : 'badge-warning'}">${DarState.esc(r.status)}</span>
                     </div>
                     <span class="text-xs text-muted">بواسطة ${DarState.esc(r.createdByName)}</span>
                   </div>

                   <div>
                     <h3 style="margin:0 0 3px;font-size:15.5px;font-weight:700;${isDone ? 'text-decoration:line-through;opacity:0.65;' : ''}">${DarState.esc(r.title)}</h3>
                     ${r.details ? `<p class="text-xs text-muted" style="margin:0;">${DarState.esc(r.details)}</p>` : ''}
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

                   ${r.claimedByName && !r.hasQatta ? `
                     <div class="badge badge-success" style="align-self:flex-start;">
                       ✓ تكفّل به: ${DarState.esc(r.claimedByName)}
                     </div>
                   ` : ''}

                   ${!isDone ? `
                     <div style="display:flex;gap:8px;flex-wrap:wrap;padding-top:4px;">
                       ${!r.hasQatta && !r.claimedByName ? `
                         <button class="btn btn-soft btn-xs" onclick="DarViews.DarHub.claimMomRequest(${r.id})">أبشر عليّ (بدون قطة)</button>
                       ` : ''}
                       ${isAdmin && !r.hasQatta ? `
                         <button class="btn btn-primary btn-xs" onclick="DarViews.Qattat.openWizard({ title: ${JSON.stringify(r.title).replace(/"/g, '&quot;')}, type: 'غير مجدولة', momRequestId: ${r.id} })">
                           ${DarIcons.get('wallet', 13)} فتح قطة لهذا الطلب
                         </button>
                       ` : ''}
                       ${(isAdmin || r.claimedByName === me || r.createdByName === me) ? `
                         <button class="btn btn-success btn-xs" onclick="DarViews.DarHub.completeMomRequest(${r.id})">تم التنفيذ ✓</button>
                       ` : ''}
                     </div>
                   ` : ''}
                 </article>
               `;
             }).join('')}
           </div>`}
    `;
  }

  function openNewMomRequestSheet() {
    DarUI.openSheet({
      title: 'تسجيل طلب للوالدة حفظها الله',
      subtitle: 'اضغطي زر المايك وتكلمي بصوتك، أو اكتبي الطلب مباشرة',
      html: `
        <form onsubmit="DarViews.DarHub.submitMomRequest(event)" class="stack-md">
          <button type="button" id="momVoiceHeroBtn" onclick="DarUI.toggleSpeech('momReqTitle','momVoiceHeroBtn')"
            class="btn btn-primary btn-block" style="padding:18px;font-size:15px;border-radius:18px;">
            ${DarIcons.get('mic', 22)}
            <span>اضغط هنا وتكلم بالطلب بصوتك</span>
          </button>

          <div class="field">
            <label class="field-label">نص الطلب (يتعبّأ تلقائياً بالصوت أو اكتبه هنا)</label>
            <textarea id="momReqTitle" class="textarea" required style="font-size:16px;min-height:84px;" placeholder="مثال: نحتاج نغير فلتر الماء أو موعد مستشفى يوم الثلاثاء..."></textarea>
          </div>

          <div class="grid-2">
            <div class="field">
              <label class="field-label">التصنيف</label>
              <select id="momReqCat" class="select">
                <option value="مشتريات">مشتريات وأغراض</option>
                <option value="صيانة">صيانة وتأهيل</option>
                <option value="موعد وتوصيل">موعد وتوصيل</option>
                <option value="أخرى">أخرى</option>
              </select>
            </div>
            <div class="field">
              <label class="field-label">الأولوية</label>
              <select id="momReqPri" class="select">
                <option value="عادي">عادي</option>
                <option value="عاجل">عاجل</option>
              </select>
            </div>
          </div>

          <div class="field">
            <label class="field-label">ملاحظة إضافية (اختياري)</label>
            <input id="momReqDetails" class="input" placeholder="أي تفاصيل إضافية..." />
          </div>

          <button type="submit" class="btn btn-success btn-block" style="padding:14px;font-size:15px;">إرسال الطلب ليراه الجميع ✓</button>
        </form>
      `
    });
  }

  async function submitMomRequest(e) {
    e.preventDefault();
    const title = document.getElementById('momReqTitle').value.trim();
    const category = document.getElementById('momReqCat').value;
    const priority = document.getElementById('momReqPri').value;
    const details = document.getElementById('momReqDetails').value.trim();
    if (!title) return;
    await DarAPI.addMomRequest({ title, details, category, priority });
    DarUI.closeSheet();
    DarUI.playSound('correct');
    DarUI.toast('تمت إضافة طلب الوالدة بنجاح ✓');
    await DarApp.refreshData(false);
  }

  async function claimMomRequest(id) {
    await DarAPI.updateMomRequest(id, { claimedByName: DarState.state.currentUser.name, status: 'قيد التنفيذ' });
    DarUI.playSound('correct');
    DarUI.toast('جزاك الله خيراً! تم تسجيل الطلب باسمك ✓');
    await DarApp.refreshData(false);
  }

  async function completeMomRequest(id) {
    await DarAPI.updateMomRequest(id, { status: 'تم التنفيذ' });
    DarUI.celebrate();
    DarUI.toast('الله يكتب أجركم! تم إغلاق الطلب كمُنفَّذ ✓');
    await DarApp.refreshData(false);
  }

  // ================= 2. الذكريات والمناسبات وأخبار الدار =================
  function renderMemories() {
    const memories = DarState.state.data.memories || [];
    const annuals = memories.filter(m => m.isAnnual && m.eventDate);

    const countdownHtml = annuals.length ? `
      <div class="template-strip no-scrollbar">
        ${annuals.map(m => {
          const daysLeft = getDaysUntilAnnual(m.eventDate);
          return `<span class="template-pill">${(KIND_META[m.kind] || KIND_META['ذكريات']).icon} ${DarState.esc(m.title)} • بعد ${daysLeft} يوم</span>`;
        }).join('')}
      </div>
    ` : '';

    return `
      <div class="row-between">
        <div>
          <h2 style="margin:0;font-size:18px;font-weight:800;">أخبار وذكريات الدار</h2>
          <p class="text-xs text-muted" style="margin:2px 0 0;">بشارات المواليد، ذكرى الزواج، التخرج، ولحظاتنا الحلوة</p>
        </div>
        <button class="btn btn-primary btn-sm" onclick="DarViews.DarHub.openNewMemorySheet()">
          ${DarIcons.get('plus', 15)}
          <span>إضافة</span>
        </button>
      </div>

      ${countdownHtml}

      ${memories.length === 0
        ? `<div class="card" style="text-align:center;padding:28px 16px;">
             <p class="font-bold" style="margin:0 0 6px;">ابدأ ألبوم وأخبار دار سَرَّة</p>
             <button class="btn btn-gold btn-sm" onclick="DarViews.DarHub.openNewMemorySheet()">+ أول ذكرى أو بشارة</button>
           </div>`
        : `<div class="stack-md">${memories.map(m => renderMemoryCardHtml(m, false)).join('')}</div>`}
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

  function renderMemoryCardHtml(m, compact = false) {
    const meta = KIND_META[m.kind] || KIND_META['ذكريات'];
    const me = DarState.state.currentUser.name;
    const reactions = m.reactions || {};
    const emojis = ['❤️', '🎉', '🤲', '👏'];
    const comments = m.comments || [];

    return `
      <article class="memory-card">
        <div class="memory-banner ${meta.cls}">
          <div style="display:flex;align-items:center;gap:8px;">
            <span style="font-size:22px;">${meta.icon}</span>
            <div>
              <span class="badge badge-navy" style="font-size:10.5px;">${meta.badge}</span>
              <div class="text-xs text-muted" style="margin-top:2px;">بواسطة ${DarState.esc(m.authorName)} • ${DarState.formatDateAr(m.eventDate)}</div>
            </div>
          </div>
          ${m.isAnnual ? '<span class="badge badge-gold">ذكرى سنوية</span>' : ''}
        </div>

        ${m.imageUrl ? `<img src="${DarState.esc(m.imageUrl)}" alt="${DarState.esc(m.title)}" class="memory-photo" loading="lazy" />` : ''}

        <div style="padding:14px 16px;" class="stack-sm">
          <h3 style="margin:0;font-size:15.5px;font-weight:800;">${DarState.esc(m.title)}</h3>
          ${m.body ? `<p class="text-sm text-muted" style="margin:0;line-height:1.6;">${DarState.esc(m.body)}</p>` : ''}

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

          ${!compact ? `
            ${comments.length ? `
              <div class="stack-sm" style="padding-top:6px;border-top:1px solid var(--border-subtle);">
                ${comments.slice(-5).map(c => `
                  <div class="text-xs" style="background:var(--bg-subtle);padding:8px 10px;border-radius:12px;">
                    <strong style="color:var(--navy-900);">${DarState.esc(c.author)}:</strong> ${DarState.esc(c.text)}
                  </div>
                `).join('')}
              </div>
            ` : ''}

            <form onsubmit="DarViews.DarHub.comment(event, '${m.id}')" style="display:flex;gap:6px;margin-top:4px;">
              <input id="memCmt_${m.id}" class="input" style="padding:9px 12px;font-size:12.5px;" placeholder="اكتب تهنئة أو دعوة جميلة..." />
              <button type="submit" class="btn btn-primary btn-xs">إرسال</button>
            </form>
          ` : ''}
        </div>
      </article>
    `;
  }

  function openNewMemorySheet() {
    pickedMemoryImg = '';
    DarUI.openSheet({
      title: 'نشر خبر، مناسبة، أو ذكرى',
      subtitle: 'تُحفظ للجميع في ألبوم وسجل دار سَرَّة',
      html: `
        <form onsubmit="DarViews.DarHub.submitMemory(event)" class="stack-md">
          <div class="grid-2">
            <div class="field">
              <label class="field-label">نوع المناسبة</label>
              <select id="memKind" class="select">
                <option value="مولود">🍼 بشارة مولود</option>
                <option value="ذكرى زواج">💍 ذكرى زواج</option>
                <option value="تخرج">🎓 تخرج / إنجاز</option>
                <option value="ذكريات" selected>📸 ذكريات جمعة</option>
                <option value="خبر">🌿 خبر / دعاء</option>
              </select>
            </div>
            <div class="field">
              <label class="field-label">تاريخ المناسبة</label>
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

          <label style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;cursor:pointer;">
            <input id="memAnnual" type="checkbox" style="width:18px;height:18px;" />
            <span>حفظها كمناسبة سنوية (تظهر في شريط العدّ التنازلي كل عام)</span>
          </label>

          <label style="display:block;border:2px dashed var(--border-strong);border-radius:16px;padding:16px;text-align:center;cursor:pointer;background:var(--bg-subtle);">
            <p id="memImgLbl" class="text-xs font-bold" style="margin:0;">إرفاق صورة (اختياري — تُضغط تلقائياً)</p>
            <input type="file" accept="image/*" class="hidden" onchange="DarViews.DarHub.onPickMemoryImg(event)" />
          </label>

          <button type="submit" class="btn btn-primary btn-block">نشر في دار سَرَّة</button>
        </form>
      `
    });
  }

  async function onPickMemoryImg(e) {
    const file = e.target.files[0];
    if (!file) return;
    const lbl = document.getElementById('memImgLbl');
    if (lbl) lbl.textContent = 'جاري ضغط الصورة...';
    const { dataUrl } = await DarState.compressImage(file, 1080, 0.78);
    pickedMemoryImg = dataUrl;
    if (lbl) lbl.textContent = `✓ تم تجهيز الصورة: ${file.name}`;
  }

  async function submitMemory(e) {
    e.preventDefault();
    const kind = document.getElementById('memKind').value;
    const title = document.getElementById('memTitle').value.trim();
    const body = document.getElementById('memBody').value.trim();
    const eventDate = document.getElementById('memDate').value || new Date().toISOString().slice(0, 10);
    const isAnnual = document.getElementById('memAnnual').checked;
    if (!title) return;
    await DarAPI.addMemory({ kind, title, body, eventDate, isAnnual, imageDataUrl: pickedMemoryImg });
    DarUI.closeSheet();
    if (kind === 'مولود' || kind === 'تخرج' || kind === 'ذكرى زواج') DarUI.celebrate();
    else DarUI.playSound('correct');
    DarUI.toast('تم النشر في أخبار وذكريات الدار ✓');
    await DarApp.refreshData(false);
  }

  async function react(memoryId, emoji) {
    await DarAPI.toggleMemoryReaction(memoryId, emoji);
    DarUI.playSound('point');
    render();
    DarViews.Home.render();
  }

  async function comment(e, memoryId) {
    e.preventDefault();
    const inp = document.getElementById('memCmt_' + memoryId);
    const text = inp ? inp.value.trim() : '';
    if (!text) return;
    await DarAPI.addMemoryComment(memoryId, text);
    DarUI.playSound('point');
    render();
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
                        ? `<button class="badge badge-success" onclick="DarViews.Home.toggleHospitality('${g.id}','${DarState.esc(h.id)}')">عليّ: ${DarState.esc(h.claimedBy)}${h.claimedBy === me ? ' ✕' : ''}</button>`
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
      subtitle: 'تظهر في الصفحة الرئيسية ليؤكد الكل حضوره',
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
    render,
    renderMemoryCardHtml,
    openNewMomRequestSheet,
    submitMomRequest,
    claimMomRequest,
    completeMomRequest,
    openNewMemorySheet,
    onPickMemoryImg,
    submitMemory,
    react,
    comment,
    openNewGatheringSheet,
    submitGathering
  };
})();
