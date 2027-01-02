/**
 * دار سَرَّة — More, Profile, Family Wrapped («حصاد الدار») & Admin Control Center
 */
window.DarViews = window.DarViews || {};

window.DarViews.Admin = (function () {
  let engageOffsetDays = 0;
  let openAccordionId = '';
  let accordionUserInteracted = false;
  let engShowAll = false;
  let memberSearchQuery = '';

  function toggleAccordion(secId) {
    accordionUserInteracted = true;
    openAccordionId = (openAccordionId === secId) ? '' : secId;
    render();
  }

  function toggleEngShowAll() {
    engShowAll = !engShowAll;
    render();
  }

  function filterMembersList(val) {
    memberSearchQuery = String(val || '');
    const q = memberSearchQuery.trim().toLowerCase();
    document.querySelectorAll('[data-admin-member-row]').forEach(row => {
      const hay = (row.getAttribute('data-admin-member-row') || '').toLowerCase();
      row.style.display = (!q || hay.includes(q)) ? '' : 'none';
    });
  }

  function renderAccordionHtml({ id, icon = '', title, badgeHtml = '', tone = '', bodyHtml }) {
    const isOpen = openAccordionId === id;
    return `
      <section class="admin-acc-card ${tone ? 'tone-' + tone : ''} ${isOpen ? 'is-open' : ''}">
        <button type="button" class="admin-acc-head" aria-expanded="${isOpen ? 'true' : 'false'}" onclick="DarViews.Admin.toggleAccordion('${id}')">
          <div class="admin-acc-title-wrap">
            ${icon ? `<span class="admin-acc-ico">${icon}</span>` : ''}
            <span class="admin-acc-title">${title}</span>
          </div>
          <div class="admin-acc-right">
            ${badgeHtml}
            <span class="admin-acc-arrow">${isOpen ? '▴' : '▾'}</span>
          </div>
        </button>
        ${isOpen ? `<div class="admin-acc-body stack-md">${bodyHtml}</div>` : ''}
      </section>
    `;
  }

  function formatDurationBrief(totalSec) {
    const s = Math.max(0, Math.round(Number(totalSec || 0)));
    if (s < 60) return `${s} ث`;
    const m = Math.floor(s / 60);
    const remS = s % 60;
    if (m < 60) return remS >= 10 ? `${m} د ${remS} ث` : `${m} دقيقة`;
    const h = Math.floor(m / 60);
    const remM = m % 60;
    return remM > 0 ? `${h} س ${remM} د` : `${h} ساعة`;
  }

  function render() {
    const el = document.getElementById('view-more');
    if (!el || !DarState.state.currentUser) return;

    const user = DarState.state.currentUser;
    const isAdmin = DarState.isAdmin();
    const isMom = DarState.isMomAccount();

    if (isMom) {
      const isXl = document.body.classList.contains('mom-xl');
      el.innerHTML = `
        <section class="card mom-senior-card stack-md">
          <div style="display:flex;align-items:center;gap:14px;">
            <div style="width:66px;height:66px;border-radius:22px;background:linear-gradient(135deg,#B45309,#F59E0B);color:#FFFFFF;display:flex;align-items:center;justify-content:center;font-size:32px;flex-shrink:0;">
              👑
            </div>
            <div>
              <h2 style="margin:0;font-size:24px;font-weight:800;color:var(--se-navy-900);">أمنا الغالية ${DarState.esc(user.name)}</h2>
              <p class="text-sm text-muted" style="margin:4px 0 0;">سيدة الدار — الآمر والناهي 💛</p>
            </div>
          </div>

          <button class="btn btn-gold btn-block mom-senior-big-btn" onclick="DarViews.Admin.openWrappedSheet()">
            💛 حصاد برّ عيالكِ بكِ (2026)
          </button>

          <button class="btn btn-soft btn-block mom-senior-big-btn" onclick="DarApp.openOnlineSheet()">
            🟢 شوفي مين متواجد من عيالكِ الآن
          </button>

          <button class="btn btn-danger-soft btn-block mom-senior-big-btn" onclick="DarApp.logout()">
            ${DarIcons.get('logout', 20)} تسجيل الخروج
          </button>
        </section>
      `;
      return;
    }

    const badges = DarState.getMemberBadges(user.name);
    const myPays = (DarState.state.data.payments || []).filter(p => p.memberName === user.name && p.status === 'معتمد');
    const myTotal = myPays.reduce((s, p) => s + DarState.num(p.amount), 0);
    const myProfile = DarState.getMemberProfile(user.name);
    const myShownName = DarState.displayName(user.name);

    const profileCard = `
      <section class="card stack-md">
        <div class="row-between">
          <div style="display:flex;align-items:center;gap:12px;min-width:0;flex:1;">
            <div style="width:52px;height:52px;border-radius:18px;background:var(--navy-900);color:var(--gold-400);display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:800;flex-shrink:0;">
              ${DarState.esc(myShownName.slice(0, 1))}
            </div>
            <div style="min-width:0;flex:1;">
              <h2 style="margin:0;font-size:17px;font-weight:800;">${DarState.esc(myShownName)}</h2>
              <p class="text-xs text-muted" style="margin:2px 0 0;">
                ${DarState.esc(DarState.getRoleBadgeLabel(user))} • ${DarState.esc(user.category || 'أساسي')}
                ${myProfile.displayName && myProfile.displayName !== user.name ? ` • الدخول: ${DarState.esc(user.name)}` : ''}
              </p>
              <div style="margin-top:5px;display:flex;gap:5px;flex-wrap:wrap;align-items:center;">
                <span class="badge ${myProfile.gender === 'female' ? 'badge-royal' : myProfile.gender === 'male' ? 'badge-navy' : 'badge-warning'}" style="font-size:10.5px;padding:2px 8px;">
                  ${DarState.esc(DarState.getMajlisLabel(myProfile.gender))}
                </span>
                ${DarState.getMemberMajlisScope(user.name) === 'both' ? `<span class="badge badge-success" style="font-size:10.5px;padding:2px 8px;">✨ صلاحية المجلسين</span>` : ''}
                ${!myProfile.gender ? `<button type="button" class="btn btn-gold btn-xs" onclick="DarApp.maybePromptProfileCompletion()">اختر مجلسك الآن</button>` : ''}
              </div>
            </div>
          </div>
          <button class="btn btn-danger-soft btn-xs" style="flex-shrink:0;" onclick="DarApp.logout()">${DarIcons.get('logout', 14)} خروج</button>
        </div>

        ${myProfile.pendingName ? `
          <div class="card card-compact text-xs" style="background:#FFFBEB;border-color:#F59E0B;color:#92400E;line-height:1.55;">
            ⏳ <strong>طلب تعديل اسمك قيد المراجعة:</strong> طلبت تغييره إلى «<strong>${DarState.esc(myProfile.pendingName)}</strong>» — سيتفعل فور اعتماد الأدمن ✓
          </div>
        ` : `
          <button type="button" class="btn btn-soft btn-sm btn-block" onclick="DarViews.Admin.openRequestNameChangeSheet()">
            ✏️ طلب تعديل الاسم الظاهر للعائلة
          </button>
        `}

        ${badges.length ? `
          <div class="avatar-chip-grid">
            ${badges.map(b => `<span class="badge badge-${b.tone}">✦ ${DarState.esc(b.label)}</span>`).join('')}
          </div>
        ` : ''}

        <div class="grid-2">
          <button class="btn btn-gold btn-sm" onclick="DarViews.Admin.openWrappedSheet()">
            ${DarIcons.get('trophy', 15)} حصاد دار سَرَّة
          </button>
          <button class="btn btn-soft btn-sm" onclick="DarViews.Qattat.openTransferSheet()">
            ${DarIcons.get('bank', 15)} حسابات التحويل
          </button>
        </div>
        <p class="text-xs text-muted" style="margin:0;">إجمالي مشاركاتك المعتمدة في 2026: <strong style="color:var(--navy-900);">${DarState.formatMoney(myTotal)} ريال</strong> (${myPays.length} دفعة)</p>
        ${isAdmin ? `
          <button type="button" class="btn btn-soft btn-sm btn-block" style="border:1.5px dashed #D97706;background:#FFFBEB;color:#92400E;font-weight:800;" onclick="DarApp.toggleMomPreviewMode()">
            👁️ معاينة شاشة الوالدة (سَرَّة) الجديدة 👑
          </button>
        ` : ''}
        <div class="row-between" style="padding-top:8px;border-top:1px solid var(--border-subtle);gap:6px;flex-wrap:wrap;">
          <span class="text-xs text-muted">الإصدار: <strong>${DarState.esc((window.DAR_CONFIG && window.DAR_CONFIG.APP_VERSION_LABEL) || 'v49')}</strong></span>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-soft btn-xs" onclick="DarApp.checkAppUpdate(true)">🔄 تحقق من التحديث</button>
            <button class="btn btn-soft btn-xs" onclick="DarApp.openIosNotifGuideSheet()">📲 تثبيت التطبيق</button>
          </div>
        </div>
      </section>
    `;

    const isDeputy = DarState.isDeputyAdmin();
    const pendingNameReqs = DarState.getPendingNameRequests();
    const members = DarState.state.data.members || [];
    const maleCount = members.filter(m => DarState.getMemberGender(m.name) === 'male').length;
    const femaleCount = members.filter(m => DarState.getMemberGender(m.name) === 'female').length;
    const unsetGenderCount = members.length - maleCount - femaleCount;

    const pendingNamesCardHtml = pendingNameReqs.length ? `
      <section class="card stack-sm" style="background:linear-gradient(135deg,#FFFBEB 0%,#FFFFFF 100%);border:1.5px solid #F59E0B;">
        <div class="row-between">
          <h3 class="section-title">🪪 طلبات تعديل الأسماء</h3>
          <span class="badge badge-danger">${pendingNameReqs.length} بانتظارك</span>
        </div>
        <div class="stack-sm">
          ${pendingNameReqs.map(req => {
            const safeRaw = DarState.esc(req.rawName).replace(/'/g, "\\'");
            return `
              <div class="hosp-row" style="flex-wrap:wrap;gap:8px;background:#FFFFFF;">
                <div style="min-width:0;flex:1;">
                  <div class="text-xs text-muted">الاسم الحالي: <strong>${DarState.esc(req.currentDisplay)}</strong></div>
                  <div class="text-sm font-extrabold" style="color:var(--se-navy-900);margin-top:2px;">الاسم المطلوب: «${DarState.esc(req.pendingName)}»</div>
                </div>
                <div style="display:flex;gap:6px;flex-shrink:0;">
                  <button type="button" class="btn btn-success btn-xs" onclick="DarViews.Admin.reviewNameRequest('${safeRaw}', true)">✓ اعتماد</button>
                  <button type="button" class="btn btn-danger-soft btn-xs" onclick="DarViews.Admin.reviewNameRequest('${safeRaw}', false)">✕ رفض</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>
    ` : '';

    if (!isAdmin && !isDeputy) {
      el.innerHTML = profileCard;
      return;
    }

    if (isDeputy) {
      el.innerHTML = `
        ${profileCard}
        ${pendingNamesCardHtml}

        <section class="card stack-sm" style="background:linear-gradient(135deg,#EFF6FF 0%,#FFFFFF 100%);border-color:#93C5FD;">
          <div class="row-between">
            <div>
              <h3 class="section-title">🛡️ لوحة الإشراف (${DarState.esc(DarState.getRoleBadgeLabel(user))})</h3>
              <p class="text-xs text-muted" style="margin:2px 0 0;">اعتماد الأسماء، مكتبة صور الألعاب، القطات الخاصة، ومتابعة طلبات الوالدة</p>
            </div>
            ${DarState.getMemberMajlisScope(user.name) === 'both' ? '<span class="badge badge-success">✨ المجلسين</span>' : ''}
          </div>
          <div class="grid-2" style="gap:8px;">
            <button type="button" class="btn btn-primary btn-sm" onclick="DarDailyGames.openPhotoLibrarySheet('puzzle')">📸 مكتبة صور الألعاب</button>
            <button type="button" class="btn btn-gold btn-sm" onclick="DarViews.Qattat.openWizard()">➕ إنشاء قطة جديدة</button>
          </div>
        </section>

        <section class="card stack-sm">
          <div class="row-between" style="flex-wrap:wrap;gap:6px;">
            <h3 class="section-title">${DarIcons.get('users', 18)} أعضاء دار سَرَّة (${members.length})</h3>
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              <span class="badge badge-navy" style="font-size:10.5px;">👨 ${maleCount}</span>
              <span class="badge badge-royal" style="font-size:10.5px;">👩 ${femaleCount}</span>
              ${unsetGenderCount > 0 ? `<span class="badge badge-warning" style="font-size:10.5px;">⏳ ${unsetGenderCount}</span>` : ''}
            </div>
          </div>
          <div class="stack-sm">
            ${members.map(m => {
              const isMomRow = DarState.isMomAccount(m);
              const prof = DarState.getMemberProfile(m.name);
              const shown = DarState.displayName(m.name);
              return `
                <div class="hosp-row" style="gap:8px;${isMomRow ? 'background:#FFFBEB;border-color:#F59E0B;' : ''}">
                  <div style="min-width:0;flex:1;">
                    <div class="font-bold text-sm" style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                      <span>${DarState.esc(shown)}</span>
                      <span class="badge ${prof.gender === 'female' ? 'badge-royal' : prof.gender === 'male' ? 'badge-navy' : 'badge-warning'}" style="font-size:10px;padding:2px 7px;">${DarState.esc(DarState.getMajlisLabel(prof.gender, true))}</span>
                    </div>
                    <div class="text-xs text-muted" style="margin-top:2px;">
                      ${prof.displayName && prof.displayName !== m.name ? `الأصلي: ${DarState.esc(m.name)}` : DarState.esc(m.category)}
                      ${prof.pendingName ? ` • <strong style="color:#B45309;">طلب اسم: ${DarState.esc(prof.pendingName)}</strong>` : ''}
                    </div>
                  </div>
                  ${!DarState.isPrimaryAdmin(m) ? `<button class="btn btn-soft btn-xs" style="flex-shrink:0;" onclick="DarViews.Admin.openEditMemberSheet(${m.id})">تعديل</button>` : ''}
                </div>
              `;
            }).join('')}
          </div>
        </section>
      `;
      return;
    }

    const pending = (DarState.state.data.payments || []).filter(p => p.status === 'قيد المراجعة');
    const coord = DarState.getCoordinatorName();
    const supaCfg = DarState.getSupabaseConfig();
    const dailyPublic = window.DarDailyGames ? DarDailyGames.isPublicLive() : false;

    const engDateKey = DarAPI.getSaudiDateKey ? DarAPI.getSaudiDateKey(engageOffsetDays) : new Date().toISOString().slice(0, 10);
    if (DarAPI.fetchDailyEngagement && (!window.__darEngFetched || window.__darEngFetched !== engDateKey)) {
      window.__darEngFetched = engDateKey;
      DarAPI.fetchDailyEngagement(engDateKey).then(loaded => {
        if (loaded && DarState.state.activeTab === 'more') render();
      }).catch(() => {});
    }
    const engRows = DarAPI.getDailyEngagementReport ? DarAPI.getDailyEngagementReport(engDateKey) : [];
    const engActiveNames = new Set(engRows.map(r => r.memberName));
    const engInactive = members.filter(m => !engActiveNames.has(m.name));
    const engTotalVisits = engRows.reduce((s, r) => s + r.visits, 0);
    const engTotalSec = engRows.reduce((s, r) => s + r.seconds, 0);
    const engAppCount = engRows.filter(r => r.usedApp || r.mode === 'app').length;
    const engWebOnlyCount = engRows.length - engAppCount;
    const platIcon = p => p === 'ios' ? '🍎' : p === 'android' ? '🤖' : '💻';

    if (!accordionUserInteracted && pending.length > 0 && !openAccordionId) {
      openAccordionId = 'payments';
    }

    const visibleEngRows = engShowAll ? engRows : engRows.slice(0, 5);
    const hiddenEngCount = Math.max(0, engRows.length - visibleEngRows.length);
    const memQueryNorm = memberSearchQuery.trim().toLowerCase();

    const paymentsBodyHtml = pending.length === 0
      ? '<p class="text-xs text-muted" style="margin:0;">لا توجد دفعات معلقة بانتظار الاعتماد حالياً ✓</p>'
      : pending.map(p => `
          <div class="hosp-row" style="flex-wrap:wrap;">
            <div>
              <div class="font-bold text-sm">${DarState.esc(DarState.displayName(p.memberName))} • ${DarState.formatMoney(p.amount)} ر.س</div>
              <div class="text-xs text-muted">قطة: ${DarState.esc(p.qattaCode)} • ${DarState.esc(p.channel)}</div>
              ${p.receiptUrl ? `<a href="${DarState.esc(p.receiptUrl)}" target="_blank" rel="noopener" class="text-xs font-bold" style="color:var(--gold-600);text-decoration:underline;">عرض المرفق السابق</a>` : ''}
            </div>
            <div style="display:flex;gap:6px;">
              <button class="btn btn-success btn-xs" onclick="DarViews.Qattat.review('${p.id}','${DarState.esc(p.qattaCode)}','معتمد')">اعتماد</button>
              <button class="btn btn-danger-soft btn-xs" onclick="DarViews.Qattat.review('${p.id}','${DarState.esc(p.qattaCode)}','مرفوض')">رفض</button>
            </div>
          </div>
        `).join('');

    const engagementBodyHtml = `
      <div class="row-between" style="flex-wrap:wrap;gap:6px;">
        <p class="text-xs text-muted" style="margin:0;">عدد مرات الدخول والمدة ونوع الاستخدام (${engDateKey})</p>
        <div style="display:flex;gap:4px;">
          <button class="btn ${engageOffsetDays === 0 ? 'btn-primary' : 'btn-soft'} btn-xs" onclick="DarViews.Admin.setEngagementOffset(0)">اليوم</button>
          <button class="btn ${engageOffsetDays === -1 ? 'btn-primary' : 'btn-soft'} btn-xs" onclick="DarViews.Admin.setEngagementOffset(-1)">أمس</button>
        </div>
      </div>

      <div class="grid-3" style="gap:8px;text-align:center;">
        <div class="hosp-row" style="flex-direction:column;gap:2px;padding:10px 6px;">
          <strong style="font-size:18px;color:var(--se-navy-900);">${engRows.length}</strong>
          <span class="text-xs text-muted">عضو نشط</span>
        </div>
        <div class="hosp-row" style="flex-direction:column;gap:2px;padding:10px 6px;">
          <strong style="font-size:18px;color:var(--se-blue-600);">${engTotalVisits}</strong>
          <span class="text-xs text-muted">مرة دخول</span>
        </div>
        <div class="hosp-row" style="flex-direction:column;gap:2px;padding:10px 6px;">
          <strong style="font-size:16px;color:var(--success-700);">${formatDurationBrief(engTotalSec)}</strong>
          <span class="text-xs text-muted">إجمالي المدة</span>
        </div>
      </div>

      ${engRows.length > 0 ? `
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <span class="badge badge-success" style="font-size:11.5px;">📲 بالتطبيق المثبّت: ${engAppCount}</span>
          <span class="badge badge-navy" style="font-size:11.5px;">🌐 بالرابط فقط: ${engWebOnlyCount}</span>
        </div>
      ` : ''}

      ${engRows.length === 0
        ? `<div class="calm-empty-line">لا توجد زيارات مسجلة بتاريخ ${engDateKey} بعد (يبدأ الرصد التلقائي من الآن ✓)</div>`
        : `<div class="stack-sm">
             ${visibleEngRows.map((r, i) => {
               const isApp = Boolean(r.usedApp || r.mode === 'app');
               const modeBadge = isApp
                 ? `<span class="badge badge-success" style="font-size:10px;padding:2px 7px;">📲 تطبيق ${platIcon(r.platform)}</span>`
                 : `<span class="badge badge-navy" style="font-size:10px;padding:2px 7px;">🌐 رابط ${platIcon(r.platform)}</span>`;
               return `
                 <div class="hosp-row" style="gap:8px;">
                   <div style="min-width:0;flex:1;">
                     <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                       <strong class="text-sm" style="color:var(--se-navy-900);">${i + 1}. ${DarState.esc(r.memberName)}</strong>
                       ${modeBadge}
                     </div>
                     <div class="text-xs text-muted" style="margin-top:2px;">
                       آخر تواجد: ${DarState.formatRelativeAr(r.lastSeen) || 'اليوم'} • الأكثر زيارة: ${DarApp.getTabLabelAr ? DarState.esc(DarApp.getTabLabelAr(r.topTab)) : DarState.esc(r.topTab)}
                     </div>
                   </div>
                   <div style="text-align:left;flex-shrink:0;">
                     <div class="badge badge-navy" style="font-size:11px;">${r.visits} ${r.visits === 1 ? 'دخول' : 'مرات'}</div>
                     <div class="text-xs font-bold" style="color:var(--success-700);margin-top:3px;">⏱ ${formatDurationBrief(r.seconds)}</div>
                   </div>
                 </div>
               `;
             }).join('')}
             ${engRows.length > 5 ? `
               <button type="button" class="board-expand-btn" onclick="DarViews.Admin.toggleEngShowAll()">
                 <span>${engShowAll ? 'عرض أول 5 فقط ▴' : `عرض باقي الأعضاء (+${hiddenEngCount}) ▾`}</span>
               </button>
             ` : ''}
           </div>`}

      ${engInactive.length ? `
        <details class="text-xs text-muted">
          <summary style="cursor:pointer;font-weight:700;">⚪ لم يدخلوا في هذا اليوم (${engInactive.length})</summary>
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">
            ${engInactive.map(m => `<span class="offline-member-chip">${DarState.esc(m.name)}</span>`).join('')}
          </div>
        </details>
      ` : ''}

      <button class="btn btn-whatsapp btn-sm btn-block" onclick="DarViews.Admin.shareEngagementWhatsapp()">
        ${DarIcons.get('whatsapp', 15)} إرسال تقرير التفاعل للواتساب الآن
      </button>
    `;

    const challengesBodyHtml = `
      <p class="text-xs text-muted" style="margin:0;">
        حالة التحديات اليومية: <strong>${dailyPublic ? '🚀 مُطلقة لجميع الأعضاء' : '🔒 قريباً للأعضاء (مفتوحة لك للتجربة فقط)'}</strong>
      </p>
      <div class="grid-2" style="gap:8px;">
        <button class="btn ${dailyPublic ? 'btn-soft' : 'btn-success'} btn-sm" onclick="DarViews.Admin.toggleDailyGamesPublic()">
          ${dailyPublic ? '🔒 إعادة لوضع قريباً' : '🚀 إطلاقها للجميع'}
        </button>
        <button class="btn btn-primary btn-sm" onclick="DarDailyGames.openPhotoLibrarySheet('puzzle')">
          📸 مكتبة صور الألعاب
        </button>
        <button class="btn btn-soft btn-sm" onclick="DarViews.Games.openWordleAdminSheet()">
          🔤 إدارة كلمات ووردل
        </button>
        <button class="btn btn-gold btn-sm" onclick="DarViews.DarHub.openCelebrationsManagerSheet()">
          💍 إدارة المناسبات
        </button>
      </div>
      <div class="grid-2" style="gap:8px;margin-top:8px;">
        <button class="btn btn-primary btn-sm" onclick="DarWeeklyCrown.openAdminStudioSheet(0)">
          🏆 بوستر أبطال الأسبوع
        </button>
        <button class="btn btn-soft btn-sm" onclick="DarDailyGames.openConnectionsAiStudio()">
          ✨ توليد روابط الدار (AI)
        </button>
      </div>
      <button type="button" id="adminTestGeminiBtn" class="btn btn-soft btn-sm btn-block" style="margin-top:8px;border:1px solid #93C5FD;color:#1D4ED8;background:#EFF6FF;white-space:normal;line-height:1.45;height:auto;padding:10px 12px;" onclick="DarViews.Admin.testBsmAiConnection()">
        🤖 اختبار اتصال محرك Gemini (BSM Ai)
      </button>
      <button type="button" class="btn btn-soft btn-sm btn-block" style="margin-top:6px;border:1px solid #DDD6FE;color:#5B21B6;background:#F5F3FF;white-space:normal;line-height:1.45;height:auto;padding:10px 12px;" onclick="DarViews.Admin.openBsmAiQaSheet('all')">
        📋 سجل جودة BSM Ai والبلاغات (مجهول 🔒)
      </button>
    `;

    const identityBodyHtml = `
      <div class="hosp-row" style="flex-wrap:wrap;">
        <div>
          <div class="text-sm font-bold">صورة / إيموجي المساعد (BSM Ai)</div>
          <div class="text-xs text-muted">${DarState.getSetting('صورة_المساعد') ? 'صورة مخصصة مفعلة ✓' : 'إيموجي حالي: ' + DarState.esc(DarState.getSetting('ايموجي_المساعد', '🤖'))}</div>
        </div>
        <div style="display:flex;gap:6px;">
          <label class="btn btn-primary btn-xs" style="cursor:pointer;">
            رفع صورة / Memoji
            <input type="file" accept="image/*" class="hidden" onchange="DarViews.Admin.uploadBsmAvatar(event)" />
          </label>
          ${DarState.getSetting('صورة_المساعد') ? `<button class="btn btn-danger-soft btn-xs" onclick="DarViews.Admin.clearBsmAvatar()">حذف</button>` : ''}
        </div>
      </div>

      <div class="grid-2">
        <div class="field">
          <label class="field-label">اسم المساعد</label>
          <input id="adm_ai_name" class="input" value="${DarState.esc(DarState.getSetting('اسم_المساعد', 'BSM Ai'))}" />
        </div>
        <div class="field">
          <label class="field-label">إيموجي المساعد</label>
          <input id="adm_ai_emoji" class="input" value="${DarState.esc(DarState.getSetting('ايموجي_المساعد', '🤖'))}" />
        </div>
      </div>

      <div class="field">
        <label class="field-label">وصف المساعد الفرعي</label>
        <input id="adm_ai_sub" class="input" value="${DarState.esc(DarState.getSetting('وصف_المساعد', 'مساعد دار سَرَّة الذكي').replace(/آخر العنقود.*/, 'مساعد دار سَرَّة الذكي'))}" />
      </div>

      <div class="grid-2">
        <div class="field">
          <label class="field-label">منسق الألعاب الجماعية</label>
          <select id="adm_coord" class="select">
            ${(members.length ? members.map(m => m.name) : window.DAR_CONFIG.CORE_MEMBERS).map(n => `<option value="${DarState.esc(n)}" ${n === coord ? 'selected' : ''}>${DarState.esc(n)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label class="field-label">حساب الوالدة (لإقفال الطلبات)</label>
          <select id="adm_mom_account" class="select">
            <option value="">تلقائي (أمي / سَرَّة / الوالدة)</option>
            ${(members.length ? members.map(m => m.name) : window.DAR_CONFIG.CORE_MEMBERS).map(n => `<option value="${DarState.esc(n)}" ${n === DarState.getSetting('حساب_الوالدة', '') ? 'selected' : ''}>${DarState.esc(n)}</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="field">
        <label class="field-label">جوال التحويل السريع</label>
        <input id="adm_phone" class="input" dir="ltr" style="text-align:right;" value="${DarState.esc(DarState.getSetting('جوال_سريع'))}" />
      </div>

      <div class="field">
        <label class="field-label">دعاء الوالدة</label>
        <input id="adm_blessing" class="input" value="${DarState.esc(DarState.getSetting('الدعاء'))}" />
      </div>

      <div class="grid-2">
        <div class="field">
          <label class="field-label">آيبان الرياض</label>
          <input id="adm_iban1" class="input" dir="ltr" style="text-align:right;" value="${DarState.esc(DarState.getSetting('آيبان_الرياض'))}" />
        </div>
        <div class="field">
          <label class="field-label">آيبان الأهلي</label>
          <input id="adm_iban2" class="input" dir="ltr" style="text-align:right;" value="${DarState.esc(DarState.getSetting('آيبان_الأهلي'))}" />
        </div>
      </div>

      <button class="btn btn-primary btn-block" onclick="DarViews.Admin.saveSettings()">حفظ جميع الإعدادات ✓</button>
    `;

    const membersBodyHtml = `
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;justify-content:space-between;">
        <div style="display:flex;gap:5px;flex-wrap:wrap;">
          <span class="badge badge-navy" style="font-size:10.5px;">👨 ${maleCount}</span>
          <span class="badge badge-royal" style="font-size:10.5px;">👩 ${femaleCount}</span>
          ${unsetGenderCount > 0 ? `<span class="badge badge-warning" style="font-size:10.5px;">⏳ ${unsetGenderCount}</span>` : ''}
        </div>
      </div>
      <input type="search" class="input" placeholder="🔍 ابحث باسم العضو بسرعة..." value="${DarState.esc(memberSearchQuery)}" oninput="DarViews.Admin.filterMembersList(this.value)" />
      <div class="stack-sm">
        ${members.map(m => {
          const isMomRow = DarState.isMomAccount(m);
          const prof = DarState.getMemberProfile(m.name);
          const shown = DarState.displayName(m.name);
          const hasCustomName = Boolean(prof.displayName && prof.displayName !== m.name);
          const scopeBoth = DarState.getMemberMajlisScope(m.name) === 'both';
          const staffBadge = DarState.isAdmin(m)
            ? `<span class="badge badge-gold" style="font-size:10px;padding:2px 7px;">👑 أدمن</span>`
            : DarState.isDeputyAdmin(m)
              ? `<span class="badge badge-royal" style="font-size:10px;padding:2px 7px;">🛡️ ${DarState.esc(DarState.getRoleBadgeLabel(m))}</span>`
              : '';
          const searchKey = `${shown} ${m.name} ${m.category || ''} ${prof.pendingName || ''}`;
          const hiddenStyle = memQueryNorm && !searchKey.toLowerCase().includes(memQueryNorm) ? 'display:none;' : '';
          return `
            <div class="hosp-row" data-admin-member-row="${DarState.esc(searchKey)}" style="gap:8px;${isMomRow ? 'background:#FFFBEB;border-color:#F59E0B;' : ''}${hiddenStyle}">
              <div style="min-width:0;flex:1;">
                <div class="font-bold text-sm" style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                  <span>${DarState.esc(shown)}</span>
                  ${staffBadge}
                  <span class="badge ${isMomRow ? 'badge-royal' : m.category === 'أساسي' ? 'badge-gold' : 'badge-navy'}" style="font-size:10px;padding:2px 7px;">${isMomRow ? '👑 سيدة الدار' : DarState.esc(m.category)}</span>
                  <span class="badge ${prof.gender === 'female' ? 'badge-royal' : prof.gender === 'male' ? 'badge-navy' : 'badge-warning'}" style="font-size:10px;padding:2px 7px;">${DarState.esc(DarState.getMajlisLabel(prof.gender, true))}</span>
                  ${scopeBoth ? `<span class="badge badge-success" style="font-size:10px;padding:2px 7px;">✨ المجلسين</span>` : ''}
                </div>
                <div class="text-xs text-muted" style="margin-top:2px;">
                  ${isMomRow ? 'صاحبة الدار • الآمر والناهي' : DarState.esc(DarState.getRoleBadgeLabel(m))}${hasCustomName ? ` • الأصلي: ${DarState.esc(m.name)}` : ''}${m.phone ? ' • ' + DarState.esc(m.phone) : ''}
                  ${prof.pendingName ? ` • <strong style="color:#B45309;">طلب اسم: ${DarState.esc(prof.pendingName)}</strong>` : ''}
                </div>
              </div>
              ${DarAPI.isSupabase()
                ? `<button class="btn btn-soft btn-xs" style="flex-shrink:0;" onclick="DarViews.Admin.openEditMemberSheet(${m.id})">تعديل</button>`
                : `<span class="text-xs text-muted">${DarState.esc(m.category)}</span>`}
            </div>
          `;
        }).join('')}
      </div>
    `;

    const dbBodyHtml = `
      <p class="text-xs text-muted" style="margin:0;">
        إدارة الربط السحابي وتصدير سجل القطات والمدفوعات لملف Excel:
      </p>
      <div class="field">
        <label class="field-label">Supabase Project URL</label>
        <input id="adm_sb_url" class="input" dir="ltr" style="text-align:left;" value="${DarState.esc(supaCfg ? supaCfg.url : '')}" placeholder="https://xxxx.supabase.co" />
      </div>
      <div class="field">
        <label class="field-label">Supabase Anon Key</label>
        <input id="adm_sb_key" class="input" dir="ltr" style="text-align:left;" value="${DarState.esc(supaCfg ? supaCfg.anonKey : '')}" placeholder="eyJhbGci..." />
      </div>
      <div class="grid-2">
        <button class="btn btn-success btn-sm" onclick="DarViews.Admin.connectSupabase()">حفظ وتفعيل Supabase</button>
        <button class="btn btn-soft btn-sm" onclick="DarViews.Admin.exportCsv()">${DarIcons.get('download', 14)} تصدير Excel</button>
      </div>
    `;

    el.innerHTML = `
      ${profileCard}

      ${pendingNamesCardHtml}

      <!-- مساعدة الوالدة المباشرة — زر سريع مضغوط -->
      <section class="card card-compact row-between" style="background:linear-gradient(135deg,#ECFDF5 0%,#FFFFFF 100%);border-color:#6EE7B7;gap:10px;">
        <div style="min-width:0;flex:1;">
          <div class="font-extrabold text-sm" style="color:var(--se-navy-900);">🤝 مساعدة الوالدة لايف</div>
          <div class="text-xs text-muted" style="font-size:11px;">مؤشر حي «👆 بسام» + صوت مباشر 🎙️</div>
        </div>
        <button class="btn btn-success btn-xs" style="flex-shrink:0;" onclick="DarAssist.startHelpFromAdmin()">
          🟢 ابدأ الآن
        </button>
      </section>

      <!-- أقسام لوحة الأدمن المطوية (Accordion) -->
      <div class="admin-acc-stack">
        ${renderAccordionHtml({
          id: 'payments',
          icon: '🛡️',
          title: 'دفعات بانتظار الاعتماد',
          tone: pending.length ? 'warm' : '',
          badgeHtml: `<span class="badge ${pending.length ? 'badge-warning' : 'badge-success'}">${pending.length}</span>`,
          bodyHtml: paymentsBodyHtml
        })}

        ${renderAccordionHtml({
          id: 'engagement',
          icon: '📊',
          title: 'تفاعل الأعضاء اليومي',
          tone: 'sky',
          badgeHtml: `<span class="badge badge-navy" style="font-size:10.5px;">${engRows.length} عضو • ${formatDurationBrief(engTotalSec)}</span>`,
          bodyHtml: engagementBodyHtml
        })}

        ${renderAccordionHtml({
          id: 'challenges',
          icon: '🔥',
          title: 'التحديات، كلمات ووردل، والمناسبات',
          tone: 'warm',
          badgeHtml: `<span class="badge ${dailyPublic ? 'badge-success' : 'badge-gold'}" style="font-size:10.5px;">${dailyPublic ? 'مفتوح' : 'قريباً'}</span>`,
          bodyHtml: challengesBodyHtml
        })}

        ${renderAccordionHtml({
          id: 'identity',
          icon: '🎨',
          title: 'هوية «دار سَرَّة» والمساعد BSM Ai',
          badgeHtml: `<span class="badge badge-gold" style="font-size:10.5px;">تخصيص</span>`,
          bodyHtml: identityBodyHtml
        })}

        ${renderAccordionHtml({
          id: 'members',
          icon: '👥',
          title: 'أعضاء دار سَرَّة',
          tone: 'sky',
          badgeHtml: `<span class="badge badge-navy" style="font-size:10.5px;">${members.length} عضو</span>`,
          bodyHtml: membersBodyHtml
        })}

        ${renderAccordionHtml({
          id: 'database',
          icon: '⚙️',
          title: 'قاعدة البيانات والتصدير',
          badgeHtml: `<span class="badge ${DarAPI.isSupabase() ? 'badge-success' : 'badge-gold'}" style="font-size:10.5px;">${DarAPI.isSupabase() ? 'متصل ✓' : 'Sheets'}</span>`,
          bodyHtml: dbBodyHtml
        })}
      </div>
    `;
  }

  function openRequestNameChangeSheet() {
    const user = DarState.state.currentUser;
    if (!user) return;
    const curShown = DarState.displayName(user.name);
    DarUI.openSheet({
      title: '✏️ طلب تعديل الاسم الظاهر',
      subtitle: 'يُرسل طلبك لبسّام للاعتماد بدون ما تضيع نقاطك أو قطاتك',
      html: `
        <form onsubmit="DarViews.Admin.submitNameChangeRequest(event)" class="stack-md">
          <div class="card card-compact text-xs" style="background:var(--bg-subtle);line-height:1.6;">
            اسمك الظاهر حالياً: <strong>${DarState.esc(curShown)}</strong><br/>
            اكتب اسمك الحقيقي الواضح بحروف عربية أو إنجليزية بدون رموز أو إيموجي.
          </div>
          <div class="field">
            <label class="field-label" for="reqNewNameInput">الاسم الجديد المقترح</label>
            <input id="reqNewNameInput" class="input" required maxlength="24" placeholder="مثال: ود أو أبو خالد" />
          </div>
          <button type="submit" id="reqNewNameBtn" class="btn btn-primary btn-block">إرسال الطلب للاعتماد ✓</button>
        </form>
      `
    });
  }

  async function submitNameChangeRequest(e) {
    if (e && e.preventDefault) e.preventDefault();
    const val = (document.getElementById('reqNewNameInput')?.value || '').trim();
    const btn = document.getElementById('reqNewNameBtn');
    if (btn) btn.disabled = true;
    try {
      const res = await DarAPI.requestNameChange(val);
      DarUI.closeSheet();
      DarUI.playSound('correct');
      DarUI.toast(`تم إرسال طلب تغيير اسمك إلى «${res.pendingName}» لبسّام للاعتماد ✓`);
      render();
    } catch (err) {
      DarUI.toast(err.message || 'تعذر إرسال الطلب');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function reviewNameRequest(rawName, approve) {
    if (!DarState.isAdmin()) return;
    try {
      const res = await DarAPI.adminReviewNameRequest(rawName, approve);
      DarUI.playSound(approve ? 'correct' : 'point');
      DarUI.toast(approve ? `تم اعتماد الاسم الجديد «${res.approvedName}» بنجاح ✓` : 'تم رفض طلب تغيير الاسم');
      DarApp.renderAll();
    } catch (err) {
      DarUI.toast(err.message || 'تعذر تنفيذ الإجراء');
    }
  }

  async function uploadBsmAvatar(e) {
    const file = e.target.files[0];
    if (!file) return;
    DarUI.toast('جاري تجهيز أفاتار BSM Ai...');
    try {
      const { dataUrl } = await DarState.compressImage(file, 256, 0.85);
      const url = await DarAPI.uploadMedia(dataUrl, 'avatars', 'bsm-ai-avatar.jpg');
      await DarAPI.saveSettings({ 'صورة_المساعد': url });
      DarViews.BsmAi.syncFabBranding();
      render();
      DarUI.toast('تم تحديث صورة BSM Ai بنجاح ✓');
    } catch (err) {
      DarUI.toast('تعذر رفع الصورة');
    }
  }

  async function clearBsmAvatar() {
    await DarAPI.saveSettings({ 'صورة_المساعد': '' });
    DarViews.BsmAi.syncFabBranding();
    render();
    DarUI.toast('تمت العودة للإيموجي');
  }

  async function saveSettings() {
    const payload = {
      'اسم_المساعد': (document.getElementById('adm_ai_name')?.value || 'BSM Ai').trim(),
      'ايموجي_المساعد': (document.getElementById('adm_ai_emoji')?.value || '🤖').trim(),
      'وصف_المساعد': (document.getElementById('adm_ai_sub')?.value || '').trim(),
      'منسق_الالعاب': (document.getElementById('adm_coord')?.value || 'بسام').trim(),
      'حساب_الوالدة': (document.getElementById('adm_mom_account')?.value || '').trim(),
      'جوال_سريع': (document.getElementById('adm_phone')?.value || '').trim(),
      'الدعاء': (document.getElementById('adm_blessing')?.value || '').trim(),
      'آيبان_الرياض': (document.getElementById('adm_iban1')?.value || '').trim(),
      'آيبان_الأهلي': (document.getElementById('adm_iban2')?.value || '').trim()
    };
    await DarAPI.saveSettings(payload);
    DarViews.BsmAi.syncFabBranding();
    DarUI.playSound('correct');
    DarUI.toast('تم حفظ الإعدادات بنجاح ✓');
    DarApp.renderAll();
  }

  function openEditMemberSheet(memberId) {
    const m = (DarState.state.data.members || []).find(x => String(x.id) === String(memberId));
    if (!m) return;
    const prof = DarState.getMemberProfile(m.name);
    const isFullAdmin = DarState.isAdmin();
    const isPrimary = DarState.isPrimaryAdmin();
    const isTargetPrimary = DarState.isPrimaryAdmin(m);
    DarUI.openSheet({
      title: `تعديل ملف ${DarState.displayName(m.name)}`,
      subtitle: `اسم الدخول الأصلي: ${m.name}`,
      html: `
        <div class="stack-md">
          <div class="field">
            <label class="field-label">الاسم الظاهر في دار سَرَّة (اعتماد مباشر)</label>
            <input id="em_display" class="input" maxlength="24" value="${DarState.esc(prof.displayName || m.name)}" placeholder="اسم واضح بدون رموز" />
            <span class="text-xs text-muted">يظهر في كل المنصة ويمكنه الدخول به بدون ما تضيع نقاطه.</span>
          </div>
          <div class="field">
            <label class="field-label">المجلس (الجنس)</label>
            <select id="em_gender" class="select">
              <option value="" ${!prof.gender ? 'selected' : ''}>⏳ غير محدد بعد (سيُسأل العضو)</option>
              <option value="male" ${prof.gender === 'male' ? 'selected' : ''}>👨 مجلس الرجال (ذكر)</option>
              <option value="female" ${prof.gender === 'female' ? 'selected' : ''}>👩 مجلس البنات والسيدات (أنثى)</option>
            </select>
          </div>
          ${isPrimary && !isTargetPrimary ? `
            <div class="card card-compact stack-sm" style="background:#EFF6FF;border-color:#93C5FD;">
              <div class="text-xs font-extrabold" style="color:var(--se-navy-900);">🛡️ صلاحيات الإدارة والمجالس (بيد المؤسس فقط)</div>
              <div class="field">
                <label class="field-label">الصلاحية الإدارية</label>
                <select id="em_admin_level" class="select">
                  <option value="" ${!prof.adminLevel ? 'selected' : ''}>عضو عادي</option>
                  <option value="deputy" ${prof.adminLevel === 'deputy' ? 'selected' : ''}>🛡️ مشرف / نائب أدمن (أسماء + الوالدة + الألعاب + قطاته)</option>
                  <option value="admin" ${prof.adminLevel === 'admin' ? 'selected' : ''}>👑 أدمن كامل (جميع الصلاحيات)</option>
                </select>
              </div>
              <div class="field">
                <label class="field-label">نطاق رؤية المجالس</label>
                <select id="em_majlis_scope" class="select">
                  <option value="" ${prof.majlisScope !== 'both' ? 'selected' : ''}>حسب مجلسه فقط</option>
                  <option value="both" ${prof.majlisScope === 'both' ? 'selected' : ''}>✨ المجلسين معاً (الرجال + البنات والسيدات)</option>
                </select>
              </div>
            </div>
          ` : ''}
          ${isFullAdmin ? `
            <div class="grid-2">
              <div class="field">
                <label class="field-label">الفئة</label>
                <select id="em_cat" class="select">
                  <option value="أساسي" ${m.category === 'أساسي' ? 'selected' : ''}>أساسي</option>
                  <option value="مشارك" ${m.category === 'مشارك' ? 'selected' : ''}>مشارك</option>
                </select>
              </div>
              <div class="field">
                <label class="field-label">رقم الجوال</label>
                <input id="em_phone" class="input" dir="ltr" style="text-align:right;" value="${DarState.esc(m.phone || '')}" placeholder="05xxxxxxxx" />
              </div>
            </div>
            <div class="field">
              <label class="field-label">تغيير الرمز السري (اختياري — 4 أرقام)</label>
              <input id="em_pin" class="input" type="password" inputmode="numeric" maxlength="4" placeholder="اتركه فارغاً للإبقاء على الحالي" />
            </div>
          ` : ''}
          <button class="btn btn-primary btn-block" onclick="DarViews.Admin.saveMemberEdit(${m.id})">حفظ التعديلات ✓</button>
        </div>
      `
    });
  }

  async function saveMemberEdit(memberId) {
    const m = (DarState.state.data.members || []).find(x => String(x.id) === String(memberId));
    const displayName = (document.getElementById('em_display')?.value || '').trim();
    const gender = document.getElementById('em_gender')?.value || '';
    const adminLevelEl = document.getElementById('em_admin_level');
    const majlisScopeEl = document.getElementById('em_majlis_scope');
    const catEl = document.getElementById('em_cat');
    const phoneEl = document.getElementById('em_phone');
    const pinEl = document.getElementById('em_pin');
    try {
      if (m) {
        const patch = { displayName, gender };
        if (adminLevelEl) patch.adminLevel = adminLevelEl.value;
        if (majlisScopeEl) patch.majlisScope = majlisScopeEl.value;
        await DarAPI.adminUpdateMemberProfile(m.name, patch);
      }
      if (DarState.isAdmin() && catEl && phoneEl) {
        await DarAPI.updateMember(memberId, { category: catEl.value, phone: phoneEl.value.trim() });
        const newPin = pinEl ? pinEl.value.trim() : '';
        if (newPin) await DarAPI.resetMemberPin(memberId, newPin);
      }
      DarUI.closeSheet();
      DarUI.playSound('correct');
      DarUI.toast('تم تحديث بيانات العضو ✓');
      await DarApp.refreshData(false);
    } catch (err) {
      DarUI.toast(err.message || 'تعذر التحديث');
    }
  }

  async function connectSupabase() {
    const url = (document.getElementById('adm_sb_url')?.value || '').trim();
    const key = (document.getElementById('adm_sb_key')?.value || '').trim();
    if (!url || !key) {
      DarState.setSupabaseConfig('', '');
      DarAPI.unsubscribeRealtime();
      DarAPI.initEngine();
      DarUI.toast('تمت العودة لوضع Google Sheets');
      await DarApp.refreshData(false);
      return;
    }
    DarState.setSupabaseConfig(url, key);
    DarAPI.initEngine();
    DarUI.toast('جاري الاتصال بـ Supabase Realtime...');
    try {
      await DarApp.refreshData(false);
      DarAPI.subscribeRealtime(() => DarApp.debouncedRealtimeRefresh());
      DarUI.celebrate();
      DarUI.toast('تم التفعيل بنجاح! المنصة الآن تعمل بـ Supabase Realtime 🚀');
    } catch (err) {
      DarState.setSupabaseConfig('', '');
      DarAPI.initEngine();
      DarUI.toast('تعذر الاتصال، تأكد من الرابط والمفتاح وتشغيل schema.sql');
    }
  }

  function exportCsv() {
    const pays = DarState.state.data.payments || [];
    const qMap = {};
    (DarState.state.data.qattat || []).forEach(q => { qMap[q.code] = q.title; });
    const rows = [['القطة', 'اسم القطة', 'العضو', 'المبلغ', 'القناة', 'الحالة', 'التاريخ']];
    pays.forEach(p => {
      rows.push([p.qattaCode, qMap[p.qattaCode] || '', p.memberName, p.amount, p.channel, p.status, p.paidAt]);
    });
    const csv = '\uFEFF' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `dar-sarrah-2026-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    DarUI.toast('تم تصدير ملف Excel (CSV) بنجاح ✓');
  }

  function openWrappedSheet() {
    const user = DarState.state.currentUser;
    const isAdmin = DarState.isAdmin(user);
    const isMom = DarState.isMomAccount(user);
    const isCore = String(user.category || '').trim() === 'أساسي';
    const canSeeFamilyTotal = isAdmin || isCore || isMom;

    const allPays = (DarState.state.data.payments || []).filter(p => p.status === 'معتمد');
    const grandTotal = allPays.reduce((s, p) => s + DarState.num(p.amount), 0);
    const myPays = allPays.filter(p => p.memberName === user.name);
    const myTotal = myPays.reduce((s, p) => s + DarState.num(p.amount), 0);
    const qCount = (DarState.state.data.qattat || []).length;
    const badges = DarState.getMemberBadges(user.name);
    const topGamer = (DarState.state.data.games || []).filter(g => DarState.num(g.score) > 0 && !/^(w_|d_)/.test(String(g.game || ''))).sort((a, b) => DarState.num(b.score) - DarState.num(a.score))[0];
    const memoriesCount = (DarState.state.data.memories || []).length;

    const momReqs = (DarState.state.data.momRequests || []).map(DarState.parseMomRequest);
    const doneMomReqs = momReqs.filter(r => r.status === 'تم التنفيذ');
    const birrCounts = {};
    doneMomReqs.forEach(r => {
      if (r.claimedByName) birrCounts[r.claimedByName] = (birrCounts[r.claimedByName] || 0) + 1;
    });
    const birrRanked = Object.entries(birrCounts).sort((a, b) => b[1] - a[1]);
    const topBirr = birrRanked[0] ? `${birrRanked[0][0]} (${birrRanked[0][1]})` : '—';

    // 1. Special Heartwarming Large-Font Wrapped for Mom (سرة) — gathers EVERYTHING to bring her joy!
    if (isMom) {
      const medals = ['🥇', '🥈', '🥉'];
      DarUI.openSheet({
        title: 'حصاد برّ عيالكِ بكِ • 2026 💛👑',
        subtitle: 'كل خير ومبادرة جمعها عيالكِ لخدمتكِ وإسعادكِ',
        html: `
          <div class="stack-md">
            <div class="hero-wallet" style="text-align:center;padding:22px 18px;">
              <p style="margin:0 0 8px;font-size:17px;color:#FDE68A;font-weight:700;">✨ حصاد برّ عيالكِ بكِ يا أمنا سَرَّة ✨</p>
              <h2 style="margin:0 0 6px;font-size:32px;font-weight:800;">${DarState.formatMoney(grandTotal)} <small style="font-size:18px;">ريال</small></h2>
              <p style="margin:0 0 16px;font-size:16px;color:rgba(255,255,255,0.92);">إجمالي قطات الخير والبر عبر ${qCount} قطة لعيالكِ 🌿</p>
              <div class="grid-2" style="gap:10px;">
                <div class="hero-metric" style="background:rgba(255,255,255,0.12);padding:12px;border-radius:14px;">
                  <span class="hero-metric-lbl" style="font-size:14px;">طلباتكِ المُنجزة</span>
                  <span class="hero-metric-val" style="font-size:22px;">${doneMomReqs.length} ✓</span>
                </div>
                <div class="hero-metric" style="background:rgba(255,255,255,0.12);padding:12px;border-radius:14px;">
                  <span class="hero-metric-lbl" style="font-size:14px;">ذكريات وأخبار الدار</span>
                  <span class="hero-metric-val" style="font-size:22px;">${memoriesCount} 📰</span>
                </div>
              </div>
            </div>

            <div class="card mom-senior-card stack-sm" style="border:2px solid #F59E0B;background:#FFFDF5;">
              <h3 style="margin:0;font-size:20px;font-weight:800;color:var(--se-navy-900);">🏆 فرسان البرّ من عيالكِ</h3>
              ${birrRanked.length
                ? birrRanked.slice(0, 5).map(([name, cnt], i) => `
                    <div class="row-between" style="padding:10px 12px;background:#FFFFFF;border-radius:14px;border:1px solid #FDE68A;">
                      <strong style="font-size:19px;color:var(--se-navy-900);">${medals[i] || '💛'} ${DarState.esc(name)}</strong>
                      <span class="badge badge-success">${cnt} ${cnt === 1 ? 'طلب' : 'طلبات'}</span>
                    </div>
                  `).join('')
                : `<p class="text-sm text-muted" style="margin:0;">عيالكِ كلهم تحت أمركِ وفي خدمتكِ دايماً 💛</p>`}
            </div>

            ${topGamer ? `
              <div class="card mom-senior-card" style="text-align:center;">
                <div style="font-size:17px;color:var(--ink-500);">🎮 نجم ألعاب العائلة الآن</div>
                <div style="font-size:22px;font-weight:800;color:var(--se-navy-900);margin-top:4px;">🏆 ${DarState.esc(topGamer.memberName)} (${DarState.num(topGamer.score)} نقطة)</div>
              </div>
            ` : ''}

            <div style="text-align:center;padding:12px;font-size:17px;font-weight:700;color:var(--se-navy-900);background:#F0FDF4;border-radius:16px;border:1.5px solid #86EFAC;">
              الله يطوّل بعمركِ يا أمي ويجمع عيالكِ دايماً على برّكِ ورضاكِ 💛🌿
            </div>
          </div>
        `
      });
      return;
    }

    // 2. Admin & Core Members (الأساسيين): Full Family Financial + Community Wrapped
    if (canSeeFamilyTotal) {
      const shareText = `✨ حصاد دار سَرَّة 2026 ✨\nأنجزنا ${qCount} قطة عائلية بإجمالي ${DarState.formatMoney(grandTotal)} ريال للبر والتكافل 🌿\nمساهمتي (${user.name}): ${DarState.formatMoney(myTotal)} ريال\nاللهم احفظ الوالدة وبارك في عمرها\n${window.DAR_CONFIG.APP_URL}`;

      DarUI.openSheet({
        title: 'حصاد دار سَرَّة • 2026',
        subtitle: 'ملخص إنجازات العائلة في البر والتواصل (خاص بالأدمن والأساسيين)',
        html: `
          <div class="hero-wallet" style="text-align:center;">
            <p class="hero-blessing" style="margin-bottom:8px;">✨ حصاد دار سَرَّة السنوي ✨</p>
            <h2 style="margin:0 0 6px;font-size:28px;font-weight:800;">${DarState.formatMoney(grandTotal)} <small style="font-size:14px;">ريال</small></h2>
            <p style="margin:0 0 16px;font-size:12.5px;color:rgba(255,255,255,0.78);">إجمالي قطات الخير والبر عبر ${qCount} قطة • ${doneMomReqs.length} طلب مُنجز للوالدة</p>
            <div class="hero-metrics">
              <div class="hero-metric">
                <span class="hero-metric-lbl">مساهمتك</span>
                <span class="hero-metric-val">${DarState.formatMoney(myTotal)}</span>
              </div>
              <div class="hero-metric">
                <span class="hero-metric-lbl">فارس البرّ</span>
                <span class="hero-metric-val">${DarState.esc(topBirr)}</span>
              </div>
              <div class="hero-metric">
                <span class="hero-metric-lbl">نجم الألعاب</span>
                <span class="hero-metric-val">${topGamer ? DarState.esc(topGamer.memberName) : '—'}</span>
              </div>
            </div>
            ${badges.length ? `<div style="display:flex;justify-content:center;flex-wrap:wrap;gap:6px;margin-top:14px;">${badges.map(b => `<span class="badge" style="background:rgba(198,155,70,0.22);color:var(--gold-400);">✦ ${DarState.esc(b.label)}</span>`).join('')}</div>` : ''}
          </div>

          <button class="btn btn-whatsapp btn-block" onclick="DarUI.openWhatsappShare(${JSON.stringify(shareText).replace(/"/g, '&quot;')})">
            ${DarIcons.get('whatsapp', 16)} مشاركة بطاقة الحصاد في قروب العائلة
          </button>
        `
      });
      return;
    }

    // 3. Regular / Participant Members: Strictly Personal Summary + Public Community Highlights (NO private family grand total!)
    const myDoneBirr = doneMomReqs.filter(r => r.claimedByName === user.name).length;
    DarUI.openSheet({
      title: `حصادك في دار سَرَّة • 2026`,
      subtitle: 'ملخص مشاركاتك الشخصية ونشاطك في الدار',
      html: `
        <div class="hero-wallet" style="text-align:center;">
          <p class="hero-blessing" style="margin-bottom:8px;">✨ حصادك الشخصي يا ${DarState.esc(user.name)} ✨</p>
          <h2 style="margin:0 0 6px;font-size:28px;font-weight:800;">${DarState.formatMoney(myTotal)} <small style="font-size:14px;">ريال</small></h2>
          <p style="margin:0 0 16px;font-size:12.5px;color:rgba(255,255,255,0.78);">إجمالي مشاركاتك المعتمدة عبر ${myPays.length} دفعة في 2026</p>
          <div class="hero-metrics">
            <div class="hero-metric">
              <span class="hero-metric-lbl">مبادراتك للوالدة</span>
              <span class="hero-metric-val">${myDoneBirr} ✓</span>
            </div>
            <div class="hero-metric">
              <span class="hero-metric-lbl">فارس البرّ</span>
              <span class="hero-metric-val">${DarState.esc(topBirr)}</span>
            </div>
            <div class="hero-metric">
              <span class="hero-metric-lbl">نجم الألعاب</span>
              <span class="hero-metric-val">${topGamer ? DarState.esc(topGamer.memberName) : '—'}</span>
            </div>
          </div>
          ${badges.length ? `<div style="display:flex;justify-content:center;flex-wrap:wrap;gap:6px;margin-top:14px;">${badges.map(b => `<span class="badge" style="background:rgba(198,155,70,0.22);color:var(--gold-400);">✦ ${DarState.esc(b.label)}</span>`).join('')}</div>` : ''}
        </div>
      `
    });
  }

  function setEngagementOffset(days) {
    engageOffsetDays = Number(days || 0);
    render();
  }

  function shareEngagementWhatsapp() {
    const dateKey = DarAPI.getSaudiDateKey ? DarAPI.getSaudiDateKey(engageOffsetDays) : new Date().toISOString().slice(0, 10);
    const rows = DarAPI.getDailyEngagementReport ? DarAPI.getDailyEngagementReport(dateKey) : [];
    const totalVisits = rows.reduce((s, r) => s + r.visits, 0);
    const totalSec = rows.reduce((s, r) => s + r.seconds, 0);
    const appCnt = rows.filter(r => r.usedApp || r.mode === 'app').length;
    const webCnt = rows.length - appCnt;
    const lines = rows.map((r, i) => `${i + 1}. ${r.memberName} (${(r.usedApp || r.mode === 'app') ? '📲 تطبيق' : '🌐 رابط'}): ${r.visits} دخول • ${formatDurationBrief(r.seconds)}`);
    const msg = [
      `📊 تقرير تفاعل دار سَرَّة (${dateKey})`,
      `• الأعضاء النشطون: ${rows.length} عضو (📲 بالتطبيق: ${appCnt} | 🌐 بالرابط: ${webCnt})`,
      `• إجمالي الدخول: ${totalVisits} مرة • إجمالي المدة: ${formatDurationBrief(totalSec)}`,
      lines.length ? `\nالتفاصيل:\n${lines.join('\n')}` : '\nلا توجد زيارات مسجلة في هذا اليوم بعد.'
    ].join('\n');
    DarUI.openWhatsappShare(msg);
  }

  async function toggleDailyGamesPublic() {
    if (!DarState.isAdmin()) return;
    const isCurrentlyLive = window.DarDailyGames && DarDailyGames.isPublicLive();
    const nextVal = isCurrentlyLive ? 'preview' : 'live';
    await DarAPI.saveSettings({ 'حالة_التحديات_اليومية': nextVal });
    DarUI.toast(nextVal === 'live' ? '🚀 تم إطلاق تحديات اليوم لجميع الأعضاء!' : '🔒 تم إرجاع تحديات اليوم لوضع «قريباً» (للتجربة)');
    render();
    if (window.DarViews && DarViews.Games) DarViews.Games.render();
  }

  async function testBsmAiConnection() {
    const btn = document.getElementById('adminTestGeminiBtn');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ جارٍ فحص اتصال Gemini 3.5 Flash-Lite...'; }
    try {
      const res = await DarAPI.pingBsmAiEdge();
      if (res && res.ok) {
        DarUI.playSound('correct');
        const msg = `✅ Gemini متصل بنجاح! (${res.model || 'gemini-3.5-flash-lite'} • ${res.latencyMs || 0}ms)`;
        DarUI.toast(msg);
        if (btn) btn.textContent = msg;
      } else {
        const errTxt = (res && res.error) ? res.error : 'تأكد من نشر الدالة السحابية وضبط GEMINI_API_KEY في Supabase';
        DarUI.toast('⚠️ ' + errTxt);
        if (btn) btn.textContent = '⚠️ ' + errTxt;
      }
    } catch (e) {
      DarUI.toast('تعذر الفحص: ' + (e.message || e));
      if (btn) btn.textContent = '🤖 اختبار اتصال محرك Gemini (BSM Ai)';
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  let cachedQaLogs = [];
  let qaActiveFilter = 'all';

  function renderBsmAiQaSheetBody() {
    const all = cachedQaLogs || [];
    const flaggedCount = all.filter(x => x.flagged).length;
    const issueCount = all.filter(x => x.flagged || x.status === 'error' || x.status === 'fallback').length;
    const okGemini = all.filter(x => x.status === 'ok' && Number(x.latencyMs) > 0);
    const avgMs = okGemini.length ? Math.round(okGemini.reduce((s, x) => s + Number(x.latencyMs || 0), 0) / okGemini.length) : 0;

    const filtered = qaActiveFilter === 'issues'
      ? all.filter(x => x.flagged || x.status === 'error' || x.status === 'fallback')
      : qaActiveFilter === 'ok'
        ? all.filter(x => !x.flagged && x.status === 'ok')
        : all;

    return `
      <div class="stack-md">
        <div class="ai-privacy-note" style="margin-bottom:0;">
          🔒 <strong>سجل مجهول الهوية 100%</strong> — لا تُحفظ أسماء الأعضاء؛ يعرض فقط الاستفسارات والأعطال وبلاغات 👎 لتحسين BSM Ai.
        </div>

        <div class="grid-2" style="gap:8px;">
          <div class="card card-compact" style="text-align:center;background:#F8FAFC;">
            <div class="text-xs text-muted">إجمالي الاستفسارات</div>
            <div style="font-size:20px;font-weight:800;color:var(--se-navy-900);margin-top:2px;">${all.length}</div>
          </div>
          <div class="card card-compact" style="text-align:center;background:${flaggedCount ? '#FEF2F2' : '#F8FAFC'};border-color:${flaggedCount ? '#FCA5A5' : 'var(--border-subtle)'};">
            <div class="text-xs text-muted">🚨 بلاغات الأعضاء (👎)</div>
            <div style="font-size:20px;font-weight:800;color:${flaggedCount ? '#B91C1C' : 'var(--se-navy-900)'};margin-top:2px;">${flaggedCount}</div>
          </div>
          <div class="card card-compact" style="text-align:center;background:${issueCount - flaggedCount > 0 ? '#FFFBEB' : '#F8FAFC'};">
            <div class="text-xs text-muted">⚠️ أعطال / تحويل للمحلي</div>
            <div style="font-size:18px;font-weight:800;color:#B45309;margin-top:2px;">${all.filter(x => x.status !== 'ok').length}</div>
          </div>
          <div class="card card-compact" style="text-align:center;background:#ECFDF5;border-color:#A7F3D0;">
            <div class="text-xs text-muted">⚡ متوسط سرعة Gemini</div>
            <div style="font-size:18px;font-weight:800;color:#047857;margin-top:2px;">${avgMs ? `${avgMs}ms` : '—'}</div>
          </div>
        </div>

        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;justify-content:space-between;">
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn ${qaActiveFilter === 'all' ? 'btn-primary' : 'btn-soft'} btn-xs" onclick="DarViews.Admin.setBsmAiQaFilter('all')">الكل (${all.length})</button>
            <button type="button" class="btn ${qaActiveFilter === 'issues' ? 'btn-danger-soft' : 'btn-soft'} btn-xs" onclick="DarViews.Admin.setBsmAiQaFilter('issues')">🚨 بلاغات وأعطال (${issueCount})</button>
            <button type="button" class="btn ${qaActiveFilter === 'ok' ? 'btn-success' : 'btn-soft'} btn-xs" onclick="DarViews.Admin.setBsmAiQaFilter('ok')">✅ ناجحة (${all.length - issueCount})</button>
          </div>
          <div style="display:flex;gap:5px;">
            <button type="button" class="btn btn-soft btn-xs" onclick="DarViews.Admin.openBsmAiQaSheet('${qaActiveFilter}')">🔄</button>
            ${all.length ? `<button type="button" class="btn btn-danger-soft btn-xs" onclick="DarViews.Admin.clearAllBsmAiQaLogs()">🧹 مسح</button>` : ''}
          </div>
        </div>

        ${filtered.length === 0 ? `
          <div class="calm-empty-line">لا توجد سجلات في هذا التصنيف حالياً ✓</div>
        ` : `
          <div class="stack-sm">
            ${filtered.map(item => {
              const badge = item.flagged
                ? `<span class="badge badge-danger" style="font-size:10px;padding:2px 7px;">🚨 بلاغ 👎</span>`
                : item.status === 'error'
                  ? `<span class="badge badge-danger" style="font-size:10px;padding:2px 7px;">❌ خطأ</span>`
                  : item.status === 'fallback'
                    ? `<span class="badge badge-warning" style="font-size:10px;padding:2px 7px;">⚠️ محلي</span>`
                    : `<span class="badge badge-success" style="font-size:10px;padding:2px 7px;">✅ ${DarState.esc(item.engine || 'Gemini')}</span>`;
              const cardCls = item.flagged ? 'is-flagged' : (item.status !== 'ok' ? 'is-error' : '');
              return `
                <div class="qa-log-card ${cardCls}">
                  <div class="row-between" style="gap:6px;flex-wrap:wrap;">
                    <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                      ${badge}
                      ${item.latencyMs ? `<span class="text-xs text-muted">${item.latencyMs}ms</span>` : ''}
                      <span class="text-xs text-muted">• ${DarState.esc(DarState.formatRelativeAr(item.ts) || 'الآن')}</span>
                    </div>
                    <button type="button" class="btn btn-soft btn-xs" style="padding:2px 7px;min-height:24px;" onclick="DarViews.Admin.deleteBsmAiQaItem('${DarState.esc(item.id)}')">🗑️</button>
                  </div>
                  <div class="text-xs" style="color:var(--se-navy-900);line-height:1.55;">
                    <strong>سؤال مجهول:</strong> ${DarState.esc(item.q || '')}
                  </div>
                  <div class="text-xs text-muted" style="background:#F8FAFC;border-radius:10px;padding:7px 9px;line-height:1.6;white-space:pre-line;">
                    <strong style="color:var(--ink-700);">رد BSM Ai:</strong>\n${DarState.esc(item.a || '')}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `;
  }

  function setBsmAiQaFilter(filter = 'all') {
    qaActiveFilter = filter;
    DarUI.openSheet({
      title: '📋 سجل جودة BSM Ai والبلاغات',
      subtitle: 'مراقبة مجهولة الهوية لاكتشاف الأعطال وتحسين دقة المساعد',
      html: renderBsmAiQaSheetBody()
    });
  }

  async function openBsmAiQaSheet(filter = 'all') {
    if (!DarState.isAdmin()) return;
    qaActiveFilter = filter || 'all';
    DarUI.openSheet({
      title: '📋 سجل جودة BSM Ai والبلاغات',
      subtitle: 'مراقبة مجهولة الهوية لاكتشاف الأعطال وتحسين دقة المساعد',
      html: `<div class="calm-empty-line">⏳ جارٍ تحميل سجل جودة BSM Ai...</div>`
    });
    cachedQaLogs = await DarAPI.fetchBsmAiQaLogs(80);
    DarUI.openSheet({
      title: '📋 سجل جودة BSM Ai والبلاغات',
      subtitle: 'مراقبة مجهولة الهوية لاكتشاف الأعطال وتحسين دقة المساعد',
      html: renderBsmAiQaSheetBody()
    });
  }

  async function deleteBsmAiQaItem(id) {
    if (!DarState.isAdmin() || !id) return;
    try {
      await DarAPI.deleteBsmAiQaLog(id);
      cachedQaLogs = cachedQaLogs.filter(x => x.id !== id);
      DarUI.toast('تم حذف السجل ✓');
      setBsmAiQaFilter(qaActiveFilter);
    } catch (e) {
      DarUI.toast('تعذر حذف السجل');
    }
  }

  async function clearAllBsmAiQaLogs() {
    if (!DarState.isAdmin()) return;
    if (!confirm('هل تريد مسح جميع سجلات جودة BSM Ai؟')) return;
    try {
      await DarAPI.clearBsmAiQaLogs();
      cachedQaLogs = [];
      DarUI.toast('تم مسح السجل بالكامل ✓');
      setBsmAiQaFilter('all');
    } catch (e) {
      DarUI.toast('تعذر مسح السجل');
    }
  }

  return {
    render,
    uploadBsmAvatar,
    clearBsmAvatar,
    saveSettings,
    openEditMemberSheet,
    saveMemberEdit,
    openRequestNameChangeSheet,
    submitNameChangeRequest,
    reviewNameRequest,
    connectSupabase,
    exportCsv,
    openWrappedSheet,
    setEngagementOffset,
    toggleAccordion,
    toggleEngShowAll,
    filterMembersList,
    shareEngagementWhatsapp,
    toggleDailyGamesPublic,
    testBsmAiConnection,
    openBsmAiQaSheet,
    setBsmAiQaFilter,
    deleteBsmAiQaItem,
    clearAllBsmAiQaLogs
  };
})();
