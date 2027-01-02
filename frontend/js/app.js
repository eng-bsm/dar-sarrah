/**
 * دار سَرَّة — Main Application Controller, Live Notifications & Expiry Watcher
 */
window.DarApp = (function () {
  let authMode = 'login';
  let pinVisible = false;
  let realtimeDebounce = null;
  let expiryInterval = null;
  let alertCounter = 0;

  function hydrateIcons() {
    document.querySelectorAll('[data-nav-icon]').forEach(el => {
      el.innerHTML = DarIcons.get(el.getAttribute('data-nav-icon'), 20);
    });
    const setIco = (id, name, sz = 18) => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = DarIcons.get(name, sz);
    };
    setIco('notifBellIcon', 'bell', 18);
    setIco('refreshDataBtn', 'refresh', 18);
    setIco('transferQuickBtn', 'bank', 18);
    setIco('sheetCloseBtn', 'close', 18);
    setIco('authBtnArrow', 'arrowLeft', 16);
    setIco('authUserIcon', 'user', 18);
    setIco('authPhoneIcon', 'phone', 18);
    setIco('authLockIcon', 'lock', 18);
    setIco('togglePinVisBtn', 'eye', 18);
  }

  function setupPinInput() {
    const pinEl = document.getElementById('pinInput');
    if (!pinEl) return;
    pinEl.addEventListener('input', () => {
      pinEl.value = pinEl.value.replace(/[^\d]/g, '').slice(0, 4);
    });
  }

  function togglePinVisibility() {
    const pinEl = document.getElementById('pinInput');
    const btn = document.getElementById('togglePinVisBtn');
    if (!pinEl) return;
    pinVisible = !pinVisible;
    pinEl.type = pinVisible ? 'text' : 'password';
    if (btn) btn.innerHTML = DarIcons.get(pinVisible ? 'eyeOff' : 'eye', 18);
  }

  let selectedAuthGender = '';

  function selectAuthGender(g) {
    selectedAuthGender = (g === 'male' || g === 'female') ? g : '';
    const mBtn = document.getElementById('authGenderMale');
    const fBtn = document.getElementById('authGenderFemale');
    if (mBtn) mBtn.classList.toggle('selected', selectedAuthGender === 'male');
    if (fBtn) fBtn.classList.toggle('selected-female', selectedAuthGender === 'female');
  }

  function switchAuthTab(mode) {
    authMode = mode;
    document.getElementById('tabLogin').classList.toggle('active', mode === 'login');
    document.getElementById('tabRegister').classList.toggle('active', mode === 'register');
    document.getElementById('phoneFieldWrap').classList.toggle('hidden', mode !== 'register');
    const gWrap = document.getElementById('genderFieldWrap');
    if (gWrap) gWrap.classList.toggle('hidden', mode !== 'register');
    document.getElementById('authBtnLabel').textContent = mode === 'login' ? 'دخول إلى الدار' : 'إنشاء حساب جديد';
  }

  async function handleAuthSubmit(e) {
    e.preventDefault();
    const name = document.getElementById('firstNameInput').value.trim();
    const pin = (document.getElementById('pinInput')?.value || '').trim();
    const phone = document.getElementById('phoneInput').value.trim();

    if (!name) { DarUI.toast('يرجى إدخال الاسم'); return; }
    if (!/^\d{4}$/.test(pin)) { DarUI.toast('يرجى إدخال رمز سري من 4 أرقام'); return; }
    if (authMode === 'register') {
      if (!DarState.isCleanMemberName(name)) {
        DarUI.toast('يرجى كتابة اسمك الحقيقي بحروف واضحة بدون رموز أو إيموجي');
        return;
      }
      if (!selectedAuthGender) {
        DarUI.toast('يرجى اختيار مجلسك في دار سَرَّة (الرجال أو البنات والسيدات)');
        return;
      }
    }

    const btn = document.getElementById('authSubmitBtn');
    btn.disabled = true;
    DarUI.toast('جاري التحقق...');
    try {
      const res = authMode === 'login' ? await DarAPI.login(name, pin) : await DarAPI.register(name, pin, phone);
      DarState.saveSession(res.member);
      if (authMode === 'register' && selectedAuthGender && DarAPI.saveMyGenderOnce) {
        try { await DarAPI.saveMyGenderOnce(selectedAuthGender, '', res.member.name); } catch (e) {}
      }
      DarUI.playSound('correct');
      await enterApp();
    } catch (err) {
      DarUI.toast(err.message || 'تأكد من الاسم والرمز السري');
    } finally {
      btn.disabled = false;
    }
  }

  async function enterApp() {
    const user = DarState.state.currentUser;
    if (!user) return;

    document.getElementById('authView').classList.add('hidden');
    document.getElementById('appView').classList.remove('hidden');
    document.getElementById('headerUserName').textContent = DarState.displayName(user.name);
    const roleBadge = document.getElementById('headerRoleBadge');
    if (roleBadge) {
      if (DarState.isMomAccount(user)) {
        roleBadge.textContent = '👑 سيدة الدار';
        roleBadge.className = 'badge badge-royal';
        roleBadge.style.cssText = 'padding:2px 8px;font-size:10px;';
      } else if (DarState.isAdmin(user)) {
        roleBadge.textContent = 'أدمن';
        roleBadge.className = 'badge badge-gold';
        roleBadge.style.cssText = 'padding:2px 7px;font-size:10px;';
      } else {
        roleBadge.classList.add('hidden');
      }
    }
    applyMomModeChrome();

    const isMom = DarState.isMomAccount(user);
    // Initialize self in onlineUsers immediately before WebSocket sync completes
    const ci = DarAPI.getClientInfo ? DarAPI.getClientInfo() : { mode: 'web', platform: 'desktop' };
    DarState.state.onlineUsers = [{
      name: user.name,
      role: user.role || 'عضو',
      isMom,
      isAdmin: DarState.isAdmin(user),
      tab: DarState.state.activeTab || 'home',
      clientMode: ci.mode,
      platform: ci.platform,
      onlineAt: new Date().toISOString()
    }];
    updateOnlineUI();

    if (DarState.loadCache()) {
      applyBranding();
      renderAll();
    } else {
      renderLoadingSkeletons();
    }

    restoreSavedRoute();

    await refreshData(false);
    DarAPI.subscribeRealtime(
      (table, payload) => handleRealtimeEvent(table, payload),
      () => handlePresenceSync()
    );
    if (window.DarAssist && DarAssist.init) DarAssist.init();
    startExpiryWatcher();
    startEngagementTracker();
    if ('Notification' in window && Notification.permission === 'granted') {
      setTimeout(() => { subscribeWebPush().catch(() => {}); }, 1200);
    }
    if (!maybePromptProfileCompletion()) {
      maybeShowWelcomeInstallSheet();
    }
  }

  function getTabLabelAr(tab) {
    const map = {
      home: 'الرئيسية 🏠',
      mom: 'طلبات الوالدة 💛',
      qattat: 'القطات 💳',
      news: 'الأخبار والذكريات 📰',
      games: 'الألعاب 🎮',
      more: 'ملفي والإعدادات ⚙️'
    };
    return map[tab] || 'داخل المنصة';
  }

  function updateOnlineUI() {
    const pv = DarState.getOnlinePrivacyView ? DarState.getOnlinePrivacyView() : { totalOnlineCount: (DarState.state.onlineUsers || []).length };
    const cntEl = document.getElementById('onlineHeaderCount');
    if (cntEl) cntEl.textContent = String(Math.max(1, pv.totalOnlineCount));
    const homeSlot = document.getElementById('homeOnlineStrip');
    if (homeSlot && DarViews.Home && DarViews.Home.renderOnlineInnerHtml) {
      homeSlot.innerHTML = DarViews.Home.renderOnlineInnerHtml();
    }
    // Live-refresh the Online Members bottom sheet if it is currently open!
    const sheet = document.getElementById('bottomSheetBackdrop');
    if (sheet && sheet.classList.contains('open') && document.getElementById('onlineSheetLiveMarker')) {
      openOnlineSheet();
    }
  }

  function handlePresenceSync() {
    updateOnlineUI();
  }

  function renderOnlineSheetRow(u, me, isAdmin, platIcon) {
    const shown = DarState.displayName(u.name);
    const isDep = !u.isAdmin && DarState.isDeputyAdmin({ name: u.name });
    const depLbl = DarState.getMemberGender(u.name) === 'female' ? 'مشرفة' : 'مشرف';
    return `
      <div class="online-sheet-row">
        <div class="online-avatar ${u.isMom ? 'mom' : ''}">
          <span>${u.isMom ? '👑' : DarState.esc((shown || '?').slice(0, 1))}</span>
          <span class="online-avatar-dot"></span>
        </div>
        <div style="flex:1;min-width:0;">
          <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
            <strong class="text-sm" style="color:var(--se-navy-900);">${DarState.esc(shown)}${u.name === me ? ' (أنت)' : ''}</strong>
            ${u.isMom
              ? '<span class="badge badge-royal" style="font-size:10px;padding:2px 7px;">سيدة الدار</span>'
              : u.isAdmin
                ? '<span class="badge badge-gold" style="font-size:10px;padding:2px 7px;">أدمن</span>'
                : isDep
                  ? `<span class="badge badge-info" style="font-size:10px;padding:2px 7px;">${depLbl}</span>`
                  : ''}
            ${isAdmin ? (u.clientMode === 'app'
              ? `<span class="badge badge-success" style="font-size:10px;padding:2px 7px;">📲 تطبيق ${platIcon(u.platform)}</span>`
              : `<span class="badge badge-navy" style="font-size:10px;padding:2px 7px;">🌐 رابط ${platIcon(u.platform)}</span>`) : ''}
          </div>
          <div class="text-xs text-muted" style="margin-top:2px;">يتصفح: ${DarState.esc(getTabLabelAr(u.tab))}</div>
        </div>
        <span class="badge badge-success" style="font-size:10.5px;">أونلاين</span>
      </div>
    `;
  }

  function openOnlineSheet() {
    const pv = DarState.getOnlinePrivacyView();
    const me = DarState.state.currentUser ? DarState.state.currentUser.name : '';
    const isAdmin = DarState.isAdmin();
    const platIcon = p => p === 'ios' ? '🍎' : p === 'android' ? '🤖' : '💻';

    let onlineBodyHtml = '';
    if (pv.totalOnlineCount === 0) {
      onlineBodyHtml = '<div class="card card-compact text-xs text-muted" style="text-align:center;">جاري مزامنة المتصلين...</div>';
    } else if (pv.canSeeBoth) {
      // Dual-Majlis accounts (بسام، نهوله، سرة): grouped cleanly by Majlis
      const groups = [
        { label: '👑 سيدة الدار', tone: 'mom', list: pv.momOnline },
        { label: `👨 متصلون من مجلس الرجال (${pv.maleOnline.length})`, tone: 'male', list: pv.maleOnline },
        { label: `👩 متصلات من مجلس البنات والسيدات (${pv.femaleOnline.length})`, tone: 'female', list: pv.femaleOnline },
        { label: `⏳ لم يحدّدوا مجلسهم بعد (${pv.unassignedOnline.length})`, tone: 'neutral', list: pv.unassignedOnline }
      ].filter(g => g.list && g.list.length > 0);

      onlineBodyHtml = groups.map(g => `
        <div class="stack-sm">
          ${groups.length > 1 ? `<div class="online-group-head tone-${g.tone}">${g.label}</div>` : ''}
          ${g.list.map(u => renderOnlineSheetRow(u, me, isAdmin, platIcon)).join('')}
        </div>
      `).join('');
    } else {
      // Single-Majlis privacy view: Mom + self + same-gender by name; opposite gender & unassigned as count ONLY
      const myGroupLabel = pv.scope === 'male'
        ? `👨 متصلون الآن في مجلس الرجال (${pv.visibleOnline.length})`
        : pv.scope === 'female'
          ? `👩 متصلات الآن في مجلس البنات والسيدات (${pv.visibleOnline.length})`
          : `🟢 المتواجدون (${pv.visibleOnline.length})`;

      const otherTitle = pv.otherGender === 'female' ? '👩 مجلس البنات والسيدات' : '👨 مجلس الرجال';
      const otherTone = pv.otherGender === 'female' ? 'female' : 'male';
      const otherCountTxt = DarState.formatOnlineCountAr(pv.otherGenderOnlineCount, pv.otherGender || 'male');

      onlineBodyHtml = `
        <div class="stack-sm">
          ${pv.scope ? `<div class="online-group-head tone-${pv.scope}">${myGroupLabel}</div>` : ''}
          ${pv.visibleOnline.map(u => renderOnlineSheetRow(u, me, isAdmin, platIcon)).join('')}
        </div>

        ${pv.otherGender ? `
          <div class="online-privacy-card tone-${otherTone}">
            <div style="min-width:0;">
              <div class="font-bold text-sm" style="color:var(--se-navy-900);">${otherTitle}</div>
              <div class="text-xs text-muted" style="margin-top:2px;">🔒 يظهر العدد فقط حفاظاً على الخصوصية</div>
            </div>
            <span class="badge ${pv.otherGenderOnlineCount > 0 ? 'badge-success' : 'badge-navy'}" style="flex-shrink:0;font-size:11.5px;">
              ${pv.otherGenderOnlineCount > 0 ? '🟢 ' : ''}${otherCountTxt}
            </span>
          </div>
        ` : `
          <button type="button" class="online-privacy-card tone-neutral" style="width:100%;text-align:right;cursor:pointer;" onclick="DarUI.closeSheet();DarApp.maybePromptProfileCompletion();">
            <div style="min-width:0;">
              <div class="font-bold text-sm" style="color:var(--se-navy-900);">🔒 حدّد مجلسك لتظهر لك أسماء مجلسك</div>
              <div class="text-xs text-muted" style="margin-top:2px;">اضغط هنا لاختيار مجلس الرجال أو مجلس البنات والسيدات</div>
            </div>
            <span class="badge badge-navy" style="flex-shrink:0;">اختيار ←</span>
          </button>
        `}

        ${pv.unassignedOnlineCount > 0 ? `
          <div class="online-privacy-card tone-neutral">
            <div style="min-width:0;">
              <div class="font-bold text-xs" style="color:var(--se-navy-900);">🔒 أعضاء آخرون متصلون (لم يحدّدوا مجلسهم بعد)</div>
            </div>
            <span class="badge badge-success" style="flex-shrink:0;font-size:11px;">🟢 ${pv.unassignedOnlineCount}</span>
          </div>
        ` : ''}
      `;
    }

    const hiddenOfflineTotal = (pv.otherGenderOfflineCount || 0) + (pv.unassignedOfflineCount || 0);
    const offlineHeading = pv.canSeeBoth
      ? `⚪ غير متصلين حالياً (${pv.visibleOffline.length})`
      : pv.scope === 'male'
        ? `⚪ غير متصلين في مجلس الرجال (${pv.visibleOffline.length})`
        : pv.scope === 'female'
          ? `⚪ غير متصلات في مجلس البنات (${pv.visibleOffline.length})`
          : `⚪ غير متصلين حالياً`;

    DarUI.openSheet({
      title: `المتواجدون الآن في دار سَرَّة (${pv.totalOnlineCount})`,
      subtitle: pv.canSeeBoth
        ? 'تحديث حي ومباشر لجميع المجالس ✨'
        : 'أسماء مجلسك والوالدة حفظها الله • والمجلس الآخر كعدد للخصوصية 🔒',
      html: `
        <div id="onlineSheetLiveMarker" class="stack-md">
          <div class="stack-sm">
            <div class="row-between">
              <strong class="text-sm" style="color:var(--success-700);">🟢 متصلون الآن (${pv.totalOnlineCount})</strong>
              <span class="badge badge-success">مباشر الآن</span>
            </div>
            ${onlineBodyHtml}
          </div>

          ${(pv.visibleOffline.length > 0 || hiddenOfflineTotal > 0) ? `
            <div class="stack-sm" style="padding-top:8px;border-top:1px solid var(--border-subtle);">
              <strong class="text-xs text-muted">${offlineHeading}</strong>
              ${pv.visibleOffline.length ? `
                <div style="display:flex;flex-wrap:wrap;gap:6px;">
                  ${pv.visibleOffline.map(m => `<span class="offline-member-chip">${m.isMom ? '👑 ' : ''}${DarState.esc(DarState.displayName(m.name))}</span>`).join('')}
                </div>
              ` : ''}
              ${!pv.canSeeBoth && hiddenOfflineTotal > 0 ? `
                <div class="text-xs text-muted" style="margin-top:4px;">
                  🔒 وبقية أعضاء الدار الآخرين (${hiddenOfflineTotal} عضو) محفوظون بخصوصية مجلسهم
                </div>
              ` : ''}
            </div>
          ` : ''}
        </div>
      `
    });
  }

  function applyMomModeChrome() {
    const isMomView = DarState.isMomViewMode ? DarState.isMomViewMode() : DarState.isMomAccount();
    const isPreviewing = Boolean(DarState.state.adminPreviewMomMode && !DarState.isMomAccount());
    document.body.classList.toggle('mom-mode', isMomView);
    document.body.classList.remove('mom-xl');

    const navHomeLbl = document.getElementById('navHomeLabel');
    if (navHomeLbl) navHomeLbl.textContent = isMomView ? 'بيتي وطلباتي' : 'الرئيسية';
    const navMomLbl = document.getElementById('navMomLabel');
    if (navMomLbl) navMomLbl.textContent = isMomView ? 'طلباتي' : 'الوالدة';
    const navNewsLbl = document.getElementById('navNewsLabel');
    if (navNewsLbl) navNewsLbl.textContent = isMomView ? 'أخبار العائلة' : 'الأخبار';

    const slot = document.getElementById('momPreviewBannerSlot');
    if (slot) {
      slot.innerHTML = isPreviewing ? `
        <div class="mom-preview-admin-bar">
          <span>👁️ أنت تعاين الآن <strong>شاشة الوالدة سَرَّة</strong> الجديدة</span>
          <button type="button" onclick="DarApp.toggleMomPreviewMode(false)">العودة لشاشة الأدمن ✕</button>
        </div>
      ` : '';
    }
  }

  function toggleMomPreviewMode(forceVal) {
    if (!DarState.isAdmin()) return;
    const next = typeof forceVal === 'boolean' ? forceVal : !DarState.state.adminPreviewMomMode;
    DarState.state.adminPreviewMomMode = next;
    applyMomModeChrome();
    if (next && !['home', 'news'].includes(DarState.state.activeTab)) {
      switchTab('home');
    }
    renderAll();
    DarUI.toast(next ? '👁️ تم فتح معاينة شاشة الوالدة (سَرَّة) 👑' : 'تمت العودة لواجهة الأدمن ✓');
  }

  function toggleMomFontScale() {
    const nowXl = !document.body.classList.contains('mom-xl');
    document.body.classList.toggle('mom-xl', nowXl);
    try { localStorage.setItem('darMomXlFont', nowXl ? '1' : '0'); } catch (e) {}
    applyMomModeChrome();
    renderAll();
    DarUI.toast(nowXl ? 'تم تكبير الخط أكثر يا أمي 💛' : 'تم ضبط الخط على الحجم الكبير المريح 💛');
  }

  let lastAlertKey = '';
  let lastAlertAt = 0;

  const ACTUAL_GAMEPLAY_SCREENS = new Set([
    'snake', 'g2048', 'wordle', 'tahadi', 'salfa', 'insan',
    'daily_puzzle', 'daily_connections', 'daily_sprint', 'daily_memory'
  ]);

  function isActivelyPlayingGame() {
    if (DarState.state.activeTab !== 'games') return false;
    const g = DarViews.Games && DarViews.Games.getActiveGame ? DarViews.Games.getActiveGame() : 'hub';
    return ACTUAL_GAMEPLAY_SCREENS.has(g);
  }

  function startExpiryWatcher() {
    if (expiryInterval) clearInterval(expiryInterval);
    expiryInterval = setInterval(async () => {
      if (!DarState.state.currentUser) return;
      try {
        const reopened = await DarAPI.checkAndReopenExpiredMomRequests();
        if (reopened && reopened.length) {
          reopened.forEach(r => {
            showLiveAlert({
              key: `reopen_${r.id}`,
              icon: '⏰',
              title: 'أُعيد فتح طلب للوالدة',
              text: `«${r.title}» متاح الآن`,
              urgent: true,
              tab: 'dar',
              subTab: 'mom'
            });
          });
          await refreshData(false);
        }
      } catch (e) {}
    }, 60000);
  }

  let engageInterval = null;
  let lastEngageTick = Date.now();

  function flushEngagement(addVisit = 0) {
    if (!DarState.state.currentUser) return;
    const now = Date.now();
    const elapsed = document.visibilityState === 'hidden' ? 0 : Math.min(90, Math.max(0, Math.round((now - lastEngageTick) / 1000)));
    lastEngageTick = now;
    if (addVisit > 0 || elapsed >= 5) {
      DarAPI.recordDailyEngagement({ addVisit, addSeconds: elapsed, activeTab: DarState.state.activeTab || 'home' });
    }
  }

  function startEngagementTracker() {
    stopEngagementTracker();
    lastEngageTick = Date.now();
    const user = DarState.state.currentUser;
    if (!user) return;
    let shouldAddVisit = 1;
    try {
      const visitKey = `darVisitAt_${user.name}`;
      const lastV = Number(sessionStorage.getItem(visitKey) || 0);
      if (Date.now() - lastV < 5 * 60 * 1000) shouldAddVisit = 0;
      else sessionStorage.setItem(visitKey, String(Date.now()));
    } catch (e) {}
    DarAPI.recordDailyEngagement({ addVisit: shouldAddVisit, addSeconds: 1, activeTab: DarState.state.activeTab || 'home' });

    engageInterval = setInterval(() => {
      if (document.visibilityState === 'visible') flushEngagement(0);
    }, 45000);
  }

  function stopEngagementTracker() {
    if (engageInterval) { clearInterval(engageInterval); engageInterval = null; }
  }

  function handleRealtimeEvent(table, payload) {
    const me = DarState.state.currentUser ? DarState.state.currentUser.name : '';
    const ev = payload && payload.eventType;
    const row = payload && payload.new ? payload.new : null;
    const oldRow = payload && payload.old ? payload.old : null;

    // Silently ignore per-member daily engagement, streak & daily_done lock heartbeats so they never trigger refreshes
    if (table === 'app_settings' && row && (String(row.key || '').startsWith('stat_') || String(row.key || '').startsWith('streak_') || String(row.key || '').startsWith('daily_done_'))) {
      DarState.state.data.settings[row.key] = row.value;
      return;
    }

    // Forward live Mom<->Bassam assist session updates directly without re-rendering views
    if (table === 'app_settings' && row && row.key === 'جلسة_مساعدة_بسام') {
      DarState.state.data.settings[row.key] = row.value;
      if (window.DarAssist && DarAssist.onSessionSettingUpdate) {
        DarAssist.onSessionSettingUpdate(row.value);
      }
      return;
    }

    // Live member profiles update (name change requests & Admin approvals)
    if (table === 'app_settings' && row && row.key === 'ملفات_الأعضاء') {
      const prevMap = DarState.getMemberProfilesMap();
      DarState.state.data.settings[row.key] = row.value;
      const nextMap = DarState.getMemberProfilesMap();
      if (DarState.canManageMemberProfiles()) {
        Object.entries(nextMap).forEach(([raw, p]) => {
          const prevPending = prevMap[raw] && prevMap[raw].pendingName ? prevMap[raw].pendingName : '';
          if (p && p.pendingName && p.pendingName !== prevPending && raw !== me) {
            showLiveAlert({
              key: `name_req_${raw}_${p.pendingName}`,
              icon: '🪪',
              title: 'طلب تعديل اسم جديد',
              text: `${(p.displayName || raw)} يطلب تغيير اسمه إلى «${p.pendingName}»`,
              urgent: true,
              tab: 'more'
            });
          }
        });
      }
      if (me && prevMap[me] && prevMap[me].pendingName && nextMap[me] && !nextMap[me].pendingName) {
        if (nextMap[me].displayName && nextMap[me].displayName !== prevMap[me].displayName) {
          DarUI.playSound('correct');
          DarUI.toast(`✨ تم اعتماد اسمك الجديد في دار سَرَّة: ${nextMap[me].displayName} ✓`);
        }
      }
      renderAll();
      return;
    }

    // Live celebration countdown & v40 preview rollout sync
    if (table === 'app_settings' && row && (row.key === 'مناسبة_مميزة' || row.key === 'وضع_تحديث_الأخبار_v40')) {
      DarState.state.data.settings[row.key] = row.value;
      renderAll();
      return;
    }

    // Immediately apply incoming game_scores so podiums & leaderboards update live with 0ms lag!
    if (table === 'game_scores' && row && row.game_key && row.member_name) {
      if (!Array.isArray(DarState.state.data.games)) DarState.state.data.games = [];
      const entry = {
        game: row.game_key,
        memberName: row.member_name,
        score: DarState.num(row.score),
        details: row.details || '',
        date: row.updated_at || new Date().toISOString()
      };
      const idx = DarState.state.data.games.findIndex(g => g.game === entry.game && g.memberName === entry.memberName);
      if (idx > -1) DarState.state.data.games[idx] = entry;
      else DarState.state.data.games.push(entry);
      if (window.DarViews && DarViews.Games && DarViews.Games.refreshVisiblePodium) {
        DarViews.Games.refreshVisiblePodium();
      }
    }

    const prefs = DarState.getNotifPrefs ? DarState.getNotifPrefs() : { momQattat: true, social: true, games: true };

    // Never pop banners for game_scores — those live quietly in the News Ticker & Bell!
    if (table === 'mom_requests' && row && prefs.momQattat) {
      if (ev === 'INSERT' && row.created_by_name !== me) {
        showLiveAlert({
          key: `mom_new_${row.id}`,
          icon: '💛',
          title: 'طلب جديد للوالدة',
          text: row.title,
          urgent: row.priority === 'عاجل',
          tab: 'mom'
        });
      } else if (ev === 'UPDATE' && row.status === 'مفتوح' && !row.claimed_by_name && oldRow && oldRow.claimed_by_name) {
        showLiveAlert({
          key: `mom_reopen_${row.id}`,
          icon: '⏰',
          title: 'أُعيد فتح طلب للوالدة',
          text: row.title,
          urgent: true,
          tab: 'mom'
        });
      } else if (ev === 'UPDATE' && row.details) {
        const parsedNew = DarState.parseMomRequest({ id: row.id, title: row.title, details: row.details, claimedByName: row.claimed_by_name, createdByName: row.created_by_name });
        const prevLocal = (DarState.state.data.momRequests || []).map(DarState.parseMomRequest).find(r => String(r.id) === String(row.id));
        const prevLen = prevLocal && Array.isArray(prevLocal.comments) ? prevLocal.comments.length : 0;
        if (Array.isArray(parsedNew.comments) && parsedNew.comments.length > prevLen) {
          const lastC = parsedNew.comments[parsedNew.comments.length - 1];
          if (lastC && lastC.author && lastC.author !== me && (DarState.isAdmin() || DarState.isMomAccount() || parsedNew.claimedByName === me || parsedNew.createdByName === me)) {
            showLiveAlert({
              key: `mom_cmt_${row.id}_${parsedNew.comments.length}`,
              icon: lastC.imageUrl ? '📸' : '💬',
              title: 'تحديث على طلب الوالدة',
              text: `${lastC.author}: ${lastC.text || 'أرفق صورة للطلب'}`,
              tab: 'mom'
            });
          }
        }
      }
    } else if (table === 'memories' && row && prefs.social) {
      const parsedMem = DarState.parseMemory({ body: row.body || '' });
      if (DarState.canAccessMajlis(parsedMem.majlis)) {
        const majlisBadge = parsedMem.majlis === 'male'
          ? 'مجلس الرجال'
          : parsedMem.majlis === 'female'
            ? 'مجلس البنات'
            : 'ساحة الدار';
        if (ev === 'INSERT' && row.author_name !== me) {
          showLiveAlert({
            key: `mem_${row.id}`,
            icon: row.kind === 'مولود' ? '🍼' : row.kind === 'ذكرى زواج' ? '💍' : parsedMem.majlis === 'female' ? '🌸' : parsedMem.majlis === 'male' ? '☕' : '🌿',
            title: `جديد في ${majlisBadge}`,
            text: row.title,
            tab: 'news'
          });
        } else if (ev === 'UPDATE' && Array.isArray(row.comments) && DarState.canCommentOnMemory(parsedMem)) {
          const prevMem = (DarState.state.data.memories || []).find(m => String(m.id) === String(row.id));
          const prevLen = prevMem && Array.isArray(prevMem.comments) ? prevMem.comments.length : 0;
          if (row.comments.length > prevLen) {
            const lastC = row.comments[row.comments.length - 1];
            if (lastC && lastC.author && lastC.author !== me) {
              const txt = String(lastC.text || '').trim();
              const myShown = DarState.displayName(me);
              const escRe = (s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
              const meMentionRe = new RegExp(`@(?:${escRe(me)}|${escRe(myShown)})(?:\\s|$|[،.!؟])`);
              const isMention = meMentionRe.test(txt);
              const iParticipated = row.author_name === me || row.comments.slice(0, -1).some(c => c && c.author === me);
              if (isMention || iParticipated) {
                const cAuthorShown = DarState.displayName(lastC.author);
                showLiveAlert({
                  key: `mem_cmt_${row.id}_${row.comments.length}`,
                  icon: isMention ? '📣' : '💬',
                  title: isMention ? `${cAuthorShown} منشنك في ${majlisBadge}` : `تعليق جديد من ${cAuthorShown}`,
                  text: `«${txt.slice(0, 52)}»`,
                  urgent: isMention,
                  tab: 'news'
                });
              }
            }
          }
        }
      }
    } else if (table === 'qattat' && ev === 'INSERT' && row && prefs.momQattat) {
      const parts = Array.isArray(row.participants) ? row.participants : [];
      if ((DarState.isAdmin() || parts.includes(me)) && row.created_by_name !== me) {
        showLiveAlert({
          key: `qatta_${row.code}`,
          icon: '💳',
          title: 'قطة جديدة لك',
          text: `${row.title} (${DarState.formatMoney(row.amount)} ر.س)`,
          urgent: true,
          tab: 'qattat',
          qattaCode: row.code
        });
      }
    } else if (table === 'payments' && row && prefs.momQattat) {
      if (ev === 'INSERT' && DarState.isAdmin() && row.member_name !== me) {
        showLiveAlert({
          key: `pay_new_${row.id}`,
          icon: '🧾',
          title: 'إيصال سداد جديد',
          text: `${row.member_name} رفع إيصال ${DarState.formatMoney(row.amount)} ريال`,
          urgent: true,
          tab: 'qattat',
          qattaCode: row.qatta_code
        });
      } else if (ev === 'UPDATE' && row.member_name === me && oldRow && oldRow.status !== row.status && (row.status === 'معتمد' || row.status === 'مرفوض')) {
        showLiveAlert({
          key: `pay_rev_${row.id}_${row.status}`,
          icon: row.status === 'معتمد' ? '✅' : '⚠️',
          title: row.status === 'معتمد' ? 'تم اعتماد سدادك' : 'مراجعة إيصال سداد',
          text: `مبلغ ${DarState.formatMoney(row.amount)} ريال`,
          tab: 'qattat',
          qattaCode: row.qatta_code
        });
      }
    } else if (table === 'game_rooms' && row && String(row.room_key || '').startsWith('mystery_duel')) {
      if (window.DarMysteryDuel && DarMysteryDuel.onRealtimeRoom) {
        DarMysteryDuel.onRealtimeRoom(row);
      }
      updateNavBadges();
      if (DarState.state.activeTab === 'games' && DarViews.Games && DarViews.Games.getActiveGame && DarViews.Games.getActiveGame() === 'hub') {
        DarViews.Games.render();
      }
      if (prefs.games) {
        const st = row.state || {};
        const wasWaiting = oldRow && oldRow.status === 'waiting' && oldRow.state && oldRow.state.matchId === st.matchId;
        const canSeeMd = Boolean(window.DarMysteryDuel && DarMysteryDuel.canAccess && DarMysteryDuel.canAccess());
        const canSeeThisGame = st.gameType !== 'c4' || Boolean(window.DarMysteryDuel && DarMysteryDuel.canAccessC4 && DarMysteryDuel.canAccessC4());
        const alreadyInDuel = Boolean(window.DarMysteryDuel && DarMysteryDuel.isInActiveMatch && DarMysteryDuel.isInActiveMatch());
        const isMeCreator = String(st.p1 || '').trim() === String(me || '').trim();
        if (canSeeMd && canSeeThisGame && !alreadyInDuel && row.status === 'waiting' && !wasWaiting && !isMeCreator) {
          const gLbl = st.gameType === 'c4' ? 'أربع في صف 🔵🟡' : 'إكس أو المتلاشية ❌⭕';
          showLiveAlert({
            key: `md_wait_${st.matchId || row.updated_at || ''}`,
            icon: '⚔️',
            title: 'خصم مجهول ينتظر تحدياً الآن!',
            text: `في شخص من العائلة فتح «${gLbl}» وينتظر مين يقبل — ادخل الآن! 🎭🔥`,
            urgent: true,
            tab: 'games'
          });
        }
      }
      return;
    } else if (table === 'game_rooms' && row && prefs.games) {
      const gameNames = { tahadi: 'تحدي الدار المباشر 🏆', salfa: 'برا السالفة 🕵️', insan: 'إنسان حيوان نبات ✍️' };
      const gLabel = gameNames[row.room_key];
      const wasIdle = !oldRow || !oldRow.status || oldRow.status === 'idle' || oldRow.status === 'finished';
      const nowOpen = row.status === 'lobby' || row.status === 'playing';
      if (gLabel && wasIdle && nowOpen && row.host_name !== me) {
        showLiveAlert({
          key: `game_open_${row.room_key}_${row.updated_at || ''}`,
          icon: '🎮',
          title: 'لعبة جماعية بدأت الآن!',
          text: `${row.host_name || 'المنسق'} فتح غرفة «${gLabel}» — ادخل العب معانا!`,
          urgent: true,
          tab: 'games'
        });
      }
    }

    // In Mom Senior Mode, skip full refreshes triggered by Games/Qattat/Payments so News never stutters or flickers
    if (DarState.isMomViewMode && DarState.isMomViewMode() && ['game_scores', 'game_rooms', 'qattat', 'payments'].includes(table)) {
      return;
    }

    debouncedRealtimeRefresh();
  }

  function showLiveAlert({ key = '', icon = '🔔', title, text, urgent = false, tab = 'home', subTab = '', qattaCode = '' }) {
    const dedupeKey = key || `${title}_${text}`;
    const now = Date.now();
    if (dedupeKey === lastAlertKey && now - lastAlertAt < 10000) return;
    lastAlertKey = dedupeKey;
    lastAlertAt = now;

    // Always fire OS/app-like notification even if user is on another tab/app
    sendBrowserNotification(title, text, { tab, subTab, qattaCode });

    // Never interrupt someone who is currently playing a game with an in-page banner!
    if (isActivelyPlayingGame()) return;

    const slot = document.getElementById('liveAlertSlot');
    if (!slot) return;
    // Always show at most ONE calm slim pill at a time (never stack!)
    slot.innerHTML = '';
    const id = 'liveAlert_' + (++alertCounter);
    const el = document.createElement('div');
    el.id = id;
    el.className = 'live-alert-banner' + (urgent ? ' urgent' : '');
    el.innerHTML = `
      <div class="live-alert-icon">${icon}</div>
      <div style="flex:1;min-width:0;display:flex;align-items:center;gap:6px;overflow:hidden;">
        <strong style="font-size:11.5px;white-space:nowrap;flex-shrink:0;">${DarState.esc(title)}:</strong>
        <span style="font-size:11.5px;color:rgba(255,255,255,0.9);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${DarState.esc(text)}</span>
      </div>
      <button type="button" class="live-alert-close" aria-label="إغلاق" onclick="event.stopPropagation();document.getElementById('${id}')?.remove()">✕</button>
    `;
    el.addEventListener('click', () => {
      el.remove();
      navigateToActivity({ tab, subTab, qattaCode });
    });
    slot.appendChild(el);
    DarUI.playSound('point');
    setTimeout(() => { if (el.parentNode) el.remove(); }, 4200);
  }

  let swReg = null;
  let updateCheckInterval = null;
  let detectedUpdateVersion = '';

  async function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    try {
      const swVer = (window.DAR_CONFIG && window.DAR_CONFIG.APP_VERSION) || '20261231v58';
      swReg = await navigator.serviceWorker.register(`./sw.js?v=${encodeURIComponent(swVer)}`);
      if (swReg && typeof swReg.update === 'function') {
        swReg.update().catch(() => {});
      }
      navigator.serviceWorker.addEventListener('message', ev => {
        if (ev.data && ev.data.type === 'DAR_NOTIF_CLICK' && ev.data.data) {
          navigateToActivity(ev.data.data);
        }
      });
    } catch (e) {}
  }

  function isUserBusyForAutoUpdate() {
    if (isActivelyPlayingGame()) return true;
    if (window.DarAssist && DarAssist.isActive && DarAssist.isActive()) return true;
    const sheet = document.getElementById('bottomSheetBackdrop');
    if (sheet && sheet.classList.contains('open')) return true;
    const active = document.activeElement;
    if (active && ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName)) return true;
    return false;
  }

  function renderAppUpdateBanner(info) {
    const slot = document.getElementById('appUpdateSlot');
    if (!slot || !info || !info.version) return;
    const lbl = info.label || info.version;
    const notes = info.notes || 'تحسينات ومزايا جديدة جاهزة لك';
    slot.innerHTML = `
      <div class="app-update-banner">
        <div style="min-width:0;flex:1;">
          <div style="font-size:13px;font-weight:800;line-height:1.3;">✨ يتوفر تحديث جديد لدار سَرَّة (${DarState.esc(lbl)})</div>
          <div style="font-size:11px;color:rgba(255,255,255,0.88);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;">${DarState.esc(notes)}</div>
        </div>
        <button type="button" class="app-update-btn" onclick="DarApp.applyAppUpdate('${DarState.esc(info.version)}','${DarState.esc(lbl)}')">🔄 تحديث الآن</button>
      </div>
    `;
  }

  async function checkAppUpdate(manual = false) {
    try {
      const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('version fetch failed');
      const remote = await res.json();
      const current = (window.DAR_CONFIG && window.DAR_CONFIG.APP_VERSION) || '';
      if (remote && remote.version && current && remote.version !== current) {
        const lbl = remote.label || remote.version;
        let lastTried = '';
        try { lastTried = sessionStorage.getItem('darAutoUpdTried') || ''; } catch (e) {}

        // Zero-touch automatic update when user is not mid-game or typing!
        if (manual || (!isUserBusyForAutoUpdate() && lastTried !== remote.version)) {
          try {
            sessionStorage.setItem('darAutoUpdTried', remote.version);
            sessionStorage.setItem('darJustUpdatedLabel', lbl);
          } catch (e) {}
          await applyAppUpdate(remote.version, lbl);
          return true;
        }

        // Fallback banner only if user is currently busy playing/typing
        const isFirstNotice = detectedUpdateVersion !== remote.version;
        detectedUpdateVersion = remote.version;
        renderAppUpdateBanner(remote);
        if (isFirstNotice) DarUI.playSound('point');
        return true;
      }
      if (manual) {
        DarUI.toast(`أنت على أحدث إصدار من دار سَرَّة (${(window.DAR_CONFIG && window.DAR_CONFIG.APP_VERSION_LABEL) || 'الأحدث'}) ✓`);
      }
      return false;
    } catch (e) {
      if (manual) DarUI.toast('تعذر التحقق من التحديثات حالياً — تأكد من الاتصال');
      return false;
    }
  }

  async function applyAppUpdate(targetVersion, targetLabel) {
    DarUI.toast(`جاري التحديث التلقائي إلى ${targetLabel || 'أحدث إصدار'}...`);
    try {
      if (targetLabel) sessionStorage.setItem('darJustUpdatedLabel', targetLabel);
      if (swReg && typeof swReg.update === 'function') await swReg.update();
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map(k => caches.delete(k)));
      }
    } catch (e) {}
    const v = encodeURIComponent(targetVersion || String(Date.now()));
    window.location.replace(`./index.html?v=${v}&upd=${Date.now()}`);
  }

  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
    return outputArray;
  }

  async function subscribeWebPush() {
    try {
      const vapidKey = (DarState.getSetting && DarState.getSetting('VAPID_PUBLIC_KEY', '')) || (window.DAR_CONFIG && window.DAR_CONFIG.VAPID_PUBLIC_KEY) || '';
      if (!vapidKey || !('serviceWorker' in navigator) || !('PushManager' in window)) return { ok: false, error: 'not_configured' };
      if (!('Notification' in window) || Notification.permission !== 'granted') return { ok: false, error: 'no_permission' };
      const reg = await navigator.serviceWorker.ready;
      swReg = reg;
      if (!reg || !reg.pushManager) return { ok: false, error: 'no_push_manager' };
      const expectedKey = urlBase64ToUint8Array(vapidKey.trim());
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: expectedKey
        });
      }
      if (sub && window.DarAPI && DarAPI.savePushSubscription) {
        const saveRes = await DarAPI.savePushSubscription(sub);
        if (saveRes && !saveRes.ok) {
          return { ok: false, error: saveRes.error || 'db_save_failed' };
        }
      }
      return { ok: true, sub };
    } catch (e) {
      return { ok: false, error: e && e.message };
    }
  }

  function sendBrowserNotification(title, body, data = {}) {
    try {
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
      const absIcon = new URL('../assets/dar-sarrah-icon-192.png', window.location.href).href;
      const absBadge = new URL('../assets/dar-sarrah-notif-badge.png', window.location.href).href;
      const uniqTag = data.key || `${data.qattaCode || data.tab || 'dar'}_${Date.now()}`;
      const opts = {
        body,
        icon: absIcon,
        badge: absBadge,
        vibrate: [140, 60, 140],
        dir: 'rtl',
        lang: 'ar',
        tag: uniqTag,
        renotify: true,
        data: Object.assign({ url: './index.html' }, data)
      };
      if (swReg && typeof swReg.showNotification === 'function') {
        swReg.showNotification(title, opts).catch(() => {
          try { new Notification(title, opts); } catch (e) {}
        });
      } else if ('serviceWorker' in navigator && navigator.serviceWorker.ready) {
        navigator.serviceWorker.ready.then(reg => {
          swReg = reg;
          if (reg && reg.showNotification) return reg.showNotification(title, opts);
          new Notification(title, opts);
        }).catch(() => {
          try { new Notification(title, opts); } catch (e) {}
        });
      } else {
        new Notification(title, opts);
      }
    } catch (e) {}
  }

  async function sendTestNotification() {
    if (!('Notification' in window)) {
      DarUI.toast('📱 لتفعيل إشعارات الآيفون: ثبّت دار سَرَّة على الشاشة الرئيسية من Safari أولاً');
      return;
    }
    if (Notification.permission !== 'granted') {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        DarUI.toast('لم يتم السماح بالإشعارات — فعّلها من إعدادات المتصفح أو الجوال');
        return;
      }
    }
    DarUI.toast('جاري تسجيل الجهاز واختبار إشعار الخلفية...');
    const subRes = await subscribeWebPush();
    const me = DarState.state.currentUser ? DarState.state.currentUser.name : '';
    if (subRes && subRes.ok && me && window.DarAPI && DarAPI.sendWebPush) {
      const pushRes = await DarAPI.sendWebPush({
        title: '🔔 إشعار تجريبي من دار سَرَّة',
        body: 'ممتاز! إشعارات الخلفية شغالة بنجاح حتى والتطبيق مقفل ✓',
        tab: 'home',
        targetMembers: [me]
      });
      if (pushRes && pushRes.ok && Number(pushRes.sent || 0) > 0) {
        DarUI.playSound('correct');
        DarUI.toast(`✅ وصل إشعار الخلفية الحقيقي من السيرفر (${pushRes.sent} جهاز)!`);
        return;
      }
      const reason = (pushRes && pushRes.error) ? pushRes.error : `sent=${pushRes ? pushRes.sent : 0}`;
      DarUI.toast(`⚠️ تنبيه السيرفر لم يُرسل (${reason})`);
      return;
    }
    const subErr = (subRes && subRes.error) ? subRes.error : 'unknown';
    sendBrowserNotification('🔔 إشعار محلي من دار سَرَّة', `تعذر حفظ اشتراك الخلفية: ${subErr}`, { tab: 'home', key: `test_${Date.now()}` });
    DarUI.toast(`⚠️ تعذر تسجيل جهازك للخلفية: ${subErr}`);
  }

  let deferredInstallPrompt = null;
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      deferredInstallPrompt = e;
      if (DarState.state.currentUser && DarViews.Home) DarViews.Home.render();
    });
    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      DarUI.playSound('fanfare');
      DarUI.toast('🎉 تم تثبيت تطبيق دار سَرَّة على شاشتك بنجاح!');
      if (DarViews.Home) DarViews.Home.render();
    });
  }

  function canNativeInstall() {
    return Boolean(deferredInstallPrompt);
  }

  async function triggerAppInstall() {
    if (deferredInstallPrompt) {
      try {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          deferredInstallPrompt = null;
          DarUI.closeSheet();
          DarUI.toast('🎉 جاري تثبيت تطبيق دار سَرَّة على شاشة جوالك...');
          if (DarViews.Home) DarViews.Home.render();
          return;
        }
      } catch (e) {}
    }
    openIosNotifGuideSheet();
  }

  function dismissInstallBanner() {
    try { localStorage.setItem('darInstallBannerDismissedAt', String(Date.now())); } catch (e) {}
    if (DarViews.Home) DarViews.Home.render();
  }

  function maybeShowWelcomeInstallSheet() {
    const ci = DarAPI.getClientInfo ? DarAPI.getClientInfo() : { mode: 'web', platform: 'desktop' };
    if (ci.mode === 'app') return;
    if (DarState.isMomAccount()) return;
    try {
      const seenAt = Number(localStorage.getItem('darInstallSheetSeenAt') || 0);
      if (seenAt && Date.now() - seenAt < 3 * 24 * 3600 * 1000) return;
      localStorage.setItem('darInstallSheetSeenAt', String(Date.now()));
    } catch (e) {}

    setTimeout(() => {
      if (!DarState.state.currentUser) return;
      const backdrop = document.getElementById('bottomSheetBackdrop');
      if (backdrop && backdrop.classList.contains('open')) return;
      openWelcomeInstallSheet();
    }, 1500);
  }

  function openWelcomeInstallSheet() {
    const ci = DarAPI.getClientInfo ? DarAPI.getClientInfo() : { mode: 'web', platform: 'desktop' };
    const isIos = ci.platform === 'ios';
    const hasNative = canNativeInstall();
    const ctaText = hasNative
      ? '⬇️ تثبيت تطبيق دار سَرَّة الآن (ضغطة واحدة)'
      : isIos
        ? '🍎 عرض خطوات التثبيت للآيفون (10 ثواني)'
        : '📲 تثبيت تطبيق دار سَرَّة على الشاشة';

    DarUI.openSheet({
      title: '📲 ثبّت دار سَرَّة كتطبيق على جوالك!',
      subtitle: 'بدون App Store ولا Google Play — مجاني وخفيف جداً',
      html: `
        <div class="stack-md" style="text-align:center;">
          <img src="../assets/dar-sarrah-icon-192.png" alt="دار سَرَّة" style="width:76px;height:76px;border-radius:20px;margin:0 auto;box-shadow:0 12px 26px -12px rgba(0,31,94,0.45);border:1px solid var(--border-subtle);" />
          <div class="card card-compact stack-sm" style="text-align:right;background:var(--bg-subtle);font-size:13.5px;line-height:1.75;">
            <div>🚀 <strong>فتح فوري</strong> من شاشة الجوال مثل الواتساب تماماً</div>
            <div>🔔 <strong>إشعارات فورية</strong> للقطات الجديدة وطلبات الوالدة</div>
            <div>🔄 <strong>تحديث تلقائي</strong> لكل الألعاب والمزايا الجديدة بدون روابط</div>
          </div>
          <button type="button" class="btn btn-primary btn-block" style="padding:14px;font-size:15px;" onclick="DarApp.triggerAppInstall()">
            ${ctaText}
          </button>
          <button type="button" class="btn btn-soft btn-block btn-sm" onclick="DarUI.closeSheet()">
            متابعة بالمتصفح حالياً
          </button>
        </div>
      `
    });
  }

  function dismissNotifPrompt() {
    try { localStorage.setItem('darNotifPromptDismissed', '1'); } catch (e) {}
    DarViews.Home.render();
  }

  function getIosBrowserKind() {
    const ua = navigator.userAgent || '';
    const isIos = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (!isIos) return { isIos: false, inApp: false, label: '' };
    if (/WhatsApp/i.test(ua)) return { isIos: true, inApp: true, label: 'متصفح الواتساب الداخلي' };
    if (/Snapchat/i.test(ua)) return { isIos: true, inApp: true, label: 'متصفح سناب شات الداخلي' };
    if (/Instagram|FBAN|FBAV/i.test(ua)) return { isIos: true, inApp: true, label: 'متصفح التطبيق الداخلي' };
    if (/CriOS/i.test(ua)) return { isIos: true, inApp: true, label: 'متصفح Chrome على الآيفون' };
    if (/FxiOS|EdgiOS|OPiOS/i.test(ua)) return { isIos: true, inApp: true, label: 'متصفح غير Safari' };
    const hasSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
    if (!hasSafari) return { isIos: true, inApp: true, label: 'متصفح داخلي على الآيفون' };
    return { isIos: true, inApp: false, label: 'Safari' };
  }

  function openIosNotifGuideSheet() {
    const iosInfo = getIosBrowserKind();
    const appUrl = (window.DAR_CONFIG && window.DAR_CONFIG.APP_URL) || 'https://eng-bsm.github.io/dar-sarrah/';
    const escapedUrl = JSON.stringify(appUrl).replace(/"/g, '&quot;');

    DarUI.openSheet({
      title: '📲 تثبيت دار سَرَّة كتطبيق على الآيفون أو الأندرويد',
      subtitle: 'بدون App Store ولا Google Play — خلال 10 ثواني فقط!',
      html: `
        <div class="stack-md">
          ${iosInfo.inApp ? `
            <div class="card card-compact stack-sm" style="background:#FEF2F2;border:2px solid #EF4444;color:#991B1B;font-size:14px;line-height:1.75;">
              <strong>⚠️ مهم جداً (لهذا السبب ما يطلع لك زر التثبيت الآن!):</strong>
              <div>أنت فاتح الرابط من <strong>${DarState.esc(iosInfo.label)}</strong>، والآيفون يمنع تثبيت التطبيقات إلا من متصفح <strong>سفاري (Safari 🧭)</strong> فقط!</div>
              <div><strong>الحل السريع:</strong> اضغط أيقونة البوصلة <strong>(🧭)</strong> أسفل اليمين لفتحه في Safari، أو انسخ الرابط تحت والصقه في <strong>Safari</strong> مباشرة.</div>
              <button type="button" class="btn btn-primary btn-block btn-sm" onclick="DarUI.copy(${escapedUrl}, 'تم نسخ الرابط ✓ افتح Safari والصقه ثم اضغط المشاركة ⬆️')">
                📋 نسخ رابط دار سَرَّة لفتحه في Safari
              </button>
            </div>
          ` : ''}

          <div class="card card-compact stack-sm" style="background:#EFF6FF;border-color:#93C5FD;font-size:14px;line-height:1.85;">
            <strong style="color:var(--se-navy-900);">🍎 خطوات التثبيت على الآيفون (iPhone):</strong>
            <div><strong>1.</strong> تأكد أن الرابط مفتوح في متصفح <strong>سفاري (Safari 🧭)</strong> — <em>وليس داخل الواتساب أو Chrome</em>.</div>
            <div><strong>2.</strong> اضغط على <strong>الـ 3 شرطات (≡)</strong> بجانب اسم الموقع أسفل الشاشة ثم اختر <strong>«مشاركة» (⬆️)</strong> <em>(أو زر المشاركة ⬆️ مباشرة في الإصدارات الأقدم)</em>.</div>
            <div><strong>3.</strong> اسحب القائمة للأعلى واختر <strong>«إضافة إلى الشاشة الرئيسية» (Add to Home Screen)</strong>.</div>
            <div><strong>4.</strong> تأكد أن خيار <strong>«فتح كتطبيق ويب»</strong> مفعّل (أخضر ✅) ثم اضغط <strong>«إضافة» (Add)</strong> بالأعلى!</div>
            ${!iosInfo.inApp ? `
              <button type="button" class="btn btn-soft btn-block btn-xs" style="margin-top:4px;" onclick="DarUI.copy(${escapedUrl}, 'تم نسخ رابط دار سَرَّة ✓')">
                📋 نسخ الرابط الرسمي
              </button>
            ` : ''}
          </div>
          <div class="card card-compact stack-sm" style="background:var(--bg-subtle);font-size:13px;line-height:1.75;">
            <strong style="color:var(--se-navy-900);">🤖 على سامسونج / أندرويد:</strong>
            <div>افتح الرابط في <strong>Chrome</strong> ← اضغط النقاط الثلاث (⋮) بالأعلى ← اختر <strong>«تثبيت التطبيق»</strong> أو <strong>«الإضافة إلى الشاشة الرئيسية»</strong>.</div>
          </div>
          <button class="btn btn-primary btn-block" onclick="DarUI.closeSheet()">فهمت، ممتاز ✓</button>
        </div>
      `
    });
  }

  async function enableBrowserNotifications() {
    if (!('Notification' in window)) {
      openIosNotifGuideSheet();
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        await subscribeWebPush();
        DarUI.playSound('correct');
        DarUI.toast('تم تفعيل إشعارات الجوال بنجاح ✓');
        sendBrowserNotification('دار سَرَّة 🌿', 'تم تفعيل الإشعارات الفورية للقطات وطلبات الوالدة بنجاح ✓', { tab: 'home' });
        DarViews.Home.render();
        openNotificationsSheet();
      } else {
        DarUI.toast('تم رفض إذن الإشعارات — يمكنك تفعيله من إعدادات المتصفح');
      }
    } catch (e) {
      DarUI.toast('تعذر طلب إذن الإشعارات');
    }
  }

  function navigateToActivity({ tab, subTab, qattaCode }) {
    if (tab) switchTab(tab, subTab || undefined);
    if (qattaCode && DarViews.Qattat && DarViews.Qattat.openDetailSheet) {
      setTimeout(() => DarViews.Qattat.openDetailSheet(qattaCode), 80);
    }
  }

  let activeNotifTab = 'mine'; // 'mine' | 'all' | 'mom_qatta'
  let showNotifPrefsPanel = false;

  function setNotifTab(tab) {
    activeNotifTab = ['mine', 'all', 'mom_qatta'].includes(tab) ? tab : 'mine';
    openNotificationsSheet(true);
  }

  function toggleNotifPrefsPanel() {
    showNotifPrefsPanel = !showNotifPrefsPanel;
    openNotificationsSheet(true);
  }

  function toggleNotifPref(key) {
    const cur = DarState.getNotifPrefs();
    DarState.saveNotifPrefs({ [key]: !cur[key] });
    updateNavBadges();
    openNotificationsSheet(true);
  }

  function markAllNotificationsRead() {
    DarState.markNotifsSeen();
    updateNavBadges();
    DarUI.toast('تم تحديد جميع التنبيهات كمقروءة ✓');
    openNotificationsSheet(true);
  }

  function onNotificationClick(id, tab, subTab, qattaCode) {
    if (id) DarState.markNotifRead(id);
    updateNavBadges();
    DarUI.closeSheet();
    navigateToActivity({ tab, subTab, qattaCode });
  }

  function openNotificationsSheet(fromTabClick = false) {
    const prefs = DarState.getNotifPrefs();
    const seenAt = DarState.getNotifSeenAt();
    const readSet = DarState.getReadNotifIds();
    const allFeed = DarState.buildActivityFeed().filter(i => DarState.isNotifEnabledForItem(i, prefs));
    const mineFeed = allFeed.filter(item => Boolean(item.personal));
    const momQattaFeed = allFeed.filter(item => item.category === 'mom_qatta');

    const unreadAll = allFeed.filter(i => DarState.isNotifUnread(i, seenAt, readSet)).length;
    const unreadMine = mineFeed.filter(i => DarState.isNotifUnread(i, seenAt, readSet)).length;
    const unreadMomQatta = momQattaFeed.filter(i => DarState.isNotifUnread(i, seenAt, readSet)).length;

    // Smart auto-tab: never open an empty "تخصّني" tab while unread items exist in other tabs!
    if (!fromTabClick) {
      if (activeNotifTab === 'mine' && unreadMine === 0 && (mineFeed.length === 0 || unreadAll > 0)) {
        activeNotifTab = unreadMomQatta > 0 ? 'mom_qatta' : 'all';
      } else if (activeNotifTab === 'mom_qatta' && unreadMomQatta === 0 && unreadAll > 0) {
        activeNotifTab = unreadMine > 0 ? 'mine' : 'all';
      }
    }

    const unreadCount = unreadAll;
    const filtered = activeNotifTab === 'mine' ? mineFeed : activeNotifTab === 'mom_qatta' ? momQattaFeed : allFeed;

    const supportsNotif = 'Notification' in window;
    const canAskNotif = supportsNotif && Notification.permission === 'default';
    const notifGranted = supportsNotif && Notification.permission === 'granted';

    DarUI.openSheet({
      title: 'مركز التنبيهات',
      subtitle: unreadCount > 0 ? `لديك ${unreadCount} تنبيه غير مقروء` : 'كل تنبيهاتك مقروءة ✓',
      html: `
        <div id="notifSheetLiveMarker" class="stack-md">
          ${canAskNotif ? `
            <button type="button" class="btn btn-gold btn-block btn-sm" onclick="DarApp.enableBrowserNotifications()">
              ${DarIcons.get('bell', 15)}
              <span>تفعيل إشعارات الجوال الفورية</span>
            </button>
          ` : notifGranted ? `
            <div class="hosp-row text-xs" style="background:var(--success-100);border-color:#A7F3D0;color:var(--success-700);padding:8px 12px;gap:6px;">
              <span class="font-bold">🔔 إشعارات الجوال مفعّلة ✓</span>
              <div style="display:flex;gap:5px;">
                <button type="button" class="btn btn-soft btn-xs" onclick="DarApp.sendTestNotification()">تجربة</button>
                <button type="button" class="btn btn-soft btn-xs" onclick="DarApp.toggleNotifPrefsPanel()">⚙️ التحكم</button>
              </div>
            </div>
          ` : `
            <div class="hosp-row text-xs" style="background:#EFF6FF;border-color:#BFDBFE;color:var(--se-navy-900);padding:8px 12px;gap:6px;">
              <span style="line-height:1.45;">📱 ثبّت التطبيق على الشاشة الرئيسية لتفعيل إشعارات الجوال</span>
              <button type="button" class="btn btn-soft btn-xs" onclick="DarApp.toggleNotifPrefsPanel()">⚙️ التحكم</button>
            </div>
          `}

          ${showNotifPrefsPanel ? `
            <div class="notif-prefs-box">
              <div class="text-xs font-extrabold" style="color:var(--se-navy-900);">🎛️ اختر ما يصلك من تنبيهات (بدون إزعاج):</div>
              <div class="notif-pref-row">
                <span>💛 طلبات الوالدة والقطات والإيصالات</span>
                <button type="button" class="notif-switch ${prefs.momQattat ? 'on' : 'off'}" onclick="DarApp.toggleNotifPref('momQattat')">${prefs.momQattat ? 'مفعّل ✓' : 'صامت'}</button>
              </div>
              <div class="notif-pref-row">
                <span>💬 التعليقات والمنشن والأخبار</span>
                <button type="button" class="notif-switch ${prefs.social ? 'on' : 'off'}" onclick="DarApp.toggleNotifPref('social')">${prefs.social ? 'مفعّل ✓' : 'صامت'}</button>
              </div>
              <div class="notif-pref-row">
                <span>🏆 تحديات الصدارة والألعاب الجماعية</span>
                <button type="button" class="notif-switch ${prefs.games ? 'on' : 'off'}" onclick="DarApp.toggleNotifPref('games')">${prefs.games ? 'مفعّل ✓' : 'صامت'}</button>
              </div>
            </div>
          ` : ''}

          <div class="notif-filter-tabs">
            <button type="button" class="notif-filter-tab ${activeNotifTab === 'mine' ? 'active' : ''}" onclick="DarApp.setNotifTab('mine')">⭐ تخصّني${unreadMine ? ` (${unreadMine})` : ''}</button>
            <button type="button" class="notif-filter-tab ${activeNotifTab === 'mom_qatta' ? 'active' : ''}" onclick="DarApp.setNotifTab('mom_qatta')">💛 الوالدة والقطات${unreadMomQatta ? ` (${unreadMomQatta})` : ''}</button>
            <button type="button" class="notif-filter-tab ${activeNotifTab === 'all' ? 'active' : ''}" onclick="DarApp.setNotifTab('all')">الكل${unreadAll ? ` (${unreadAll})` : ''}</button>
          </div>

          ${unreadCount > 0 ? `
            <div class="row-between" style="margin-top:-4px;">
              <span class="text-xs text-muted">${filtered.length} تنبيه</span>
              <button type="button" class="btn btn-soft btn-xs" onclick="DarApp.markAllNotificationsRead()">✓ تحديد الكل كمقروء</button>
            </div>
          ` : ''}

          ${filtered.length === 0
            ? `<div class="card card-compact text-xs text-muted" style="text-align:center;padding:18px;">لا توجد تنبيهات في هذا القسم حالياً 🌿</div>`
            : `<div class="stack-sm">
                 ${filtered.slice(0, 22).map(item => {
                   const isUnread = DarState.isNotifUnread(item, seenAt, readSet);
                   const safeId = DarState.esc(item.id).replace(/'/g, '');
                   const safeTab = DarState.esc(item.tab || 'home').replace(/'/g, '');
                   const safeSub = DarState.esc(item.subTab || '').replace(/'/g, '');
                   const safeQ = DarState.esc(item.qattaCode || '').replace(/'/g, '');
                   return `
                     <button type="button" class="notif-item ${isUnread ? 'unread' : ''}" onclick="DarApp.onNotificationClick('${safeId}','${safeTab}','${safeSub}','${safeQ}')">
                       <div class="notif-item-ico">${item.icon}</div>
                       <div style="flex:1;min-width:0;">
                         <div class="row-between" style="margin-bottom:3px;gap:6px;">
                           <span class="badge ${item.tone === 'urgent' ? 'badge-danger' : item.tone === 'success' ? 'badge-success' : item.tone === 'gold' ? 'badge-gold' : 'badge-navy'}" style="font-size:10px;padding:2px 8px;">${DarState.esc(item.tag)}</span>
                           <span class="text-xs text-muted" style="white-space:nowrap;">${DarState.formatRelativeAr(item.ts)}</span>
                         </div>
                         <div class="text-sm font-bold" style="color:var(--se-navy-900);line-height:1.45;overflow-wrap:anywhere;">${DarState.esc(item.text)}</div>
                       </div>
                       ${isUnread ? '<span class="notif-unread-dot" aria-label="غير مقروء"></span>' : ''}
                     </button>
                   `;
                 }).join('')}
               </div>`}
        </div>
      `
    });
  }

  function renderLoadingSkeletons() {
    const home = document.getElementById('view-home');
    if (home) {
      home.innerHTML = `
        <div class="skeleton" style="height:50px;"></div>
        <div class="skeleton" style="height:190px;border-radius:26px;"></div>
        <div class="grid-2"><div class="skeleton" style="height:86px;"></div><div class="skeleton" style="height:86px;"></div></div>
      `;
    }
  }

  let promptMajlisChoice = '';

  function selectPromptMajlis(g) {
    promptMajlisChoice = (g === 'male' || g === 'female') ? g : '';
    const mBtn = document.getElementById('promptGenderMale');
    const fBtn = document.getElementById('promptGenderFemale');
    if (mBtn) mBtn.classList.toggle('selected', promptMajlisChoice === 'male');
    if (fBtn) fBtn.classList.toggle('selected-female', promptMajlisChoice === 'female');
  }

  async function submitProfileCompletion(e) {
    if (e && e.preventDefault) e.preventDefault();
    if (!promptMajlisChoice) {
      DarUI.toast('اختر مجلسك أولاً (الرجال أو البنات والسيدات) 🌿');
      return;
    }
    const nameInp = document.getElementById('promptSuggestedName');
    const suggested = nameInp ? nameInp.value.trim() : '';
    const btn = document.getElementById('promptMajlisSaveBtn');
    if (btn) btn.disabled = true;
    try {
      const res = await DarAPI.saveMyGenderOnce(promptMajlisChoice, suggested);
      DarUI.closeSheet(true);
      DarUI.playSound('correct');
      DarUI.toast(
        res && res.pendingName
          ? `تم حفظ مجلسك وإرسال طلب تغيير اسمك إلى «${res.pendingName}» لبسّام للاعتماد ✓`
          : 'تم حفظ مجلسك بنجاح — حياك الله في دار سَرَّة 🌿'
      );
      renderAll();
    } catch (err) {
      DarUI.toast(err.message || 'تعذر الحفظ — تأكد من البيانات');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function maybePromptProfileCompletion() {
    const user = DarState.state.currentUser;
    if (!user || !user.name) return false;
    if (DarState.isMomAccount(user)) return false;
    if (DarState.getMemberGender(user.name)) return false;
    if (isActivelyPlayingGame()) return false;
    const sheet = document.getElementById('bottomSheetBackdrop');
    if (sheet && sheet.classList.contains('open')) return false;

    promptMajlisChoice = '';
    const hasSymbols = DarState.hasWeirdSymbolsInName(user.name);
    const curDisplay = DarState.displayName(user.name);

    DarUI.openSheet({
      title: '🌿 أهلاً بك في دار سَرَّة',
      subtitle: 'استكمال سريع لملفك (لمرة واحدة فقط — ثانيتين!)',
      locked: true,
      force: true,
      html: `
        <form id="mandatoryMajlisMarker" onsubmit="DarApp.submitProfileCompletion(event)" class="stack-md">
          <div class="field">
            <label class="field-label" style="font-size:13.5px;color:var(--se-navy-900);">اختر مجلسك في دار سَرَّة:</label>
            <div class="majlis-choice-grid">
              <button type="button" id="promptGenderMale" class="majlis-choice-card" onclick="DarApp.selectPromptMajlis('male')">
                <span class="majlis-choice-ico">👨</span>
                <strong>مجلس الرجال</strong>
                <small>أبناء وأحفاد الدار</small>
              </button>
              <button type="button" id="promptGenderFemale" class="majlis-choice-card" onclick="DarApp.selectPromptMajlis('female')">
                <span class="majlis-choice-ico">👩</span>
                <strong>مجلس البنات والسيدات</strong>
                <small>بنات وحفيدات الدار</small>
              </button>
            </div>
            <p class="text-xs text-muted" style="margin:4px 0 0;line-height:1.5;">
              لتهيئة خصوصية المجالس العائلية القادمة — يُحفظ اختيارك مرة واحدة فقط.
            </p>
          </div>

          <div class="field" style="${hasSymbols ? 'background:#FFFBEB;border:1.5px solid #F59E0B;border-radius:14px;padding:10px 12px;' : ''}">
            <label class="field-label" for="promptSuggestedName">
              ${hasSymbols ? '✏️ اسمك الحقيقي للعائلة (مُفضّل لأن اسمك الحالي فيه رموز)' : '✏️ اسمك الظاهر للعائلة (اختياري — لو حاب توضّحه)'}
            </label>
            <input id="promptSuggestedName" class="input" maxlength="24" placeholder="اسمك الحالي: ${DarState.esc(curDisplay)}" />
            <span class="text-xs text-muted" style="margin-top:3px;">اكتبه بحروف واضحة بدون رموز (يُرسل لبسّام للاعتماد بدون ما تضيع نقاطك).</span>
          </div>

          <button type="submit" id="promptMajlisSaveBtn" class="btn btn-primary btn-block" style="padding:13px;font-size:14.5px;">
            حفظ والمتابعة ✓
          </button>
          <button type="button" class="btn btn-soft btn-block btn-sm" onclick="DarUI.closeSheet(true);DarApp.logout();">
            تسجيل الخروج وتبديل الحساب
          </button>
        </form>
      `
    });
    return true;
  }

  function applyBranding() {
    const title = DarState.getSetting('عنوان_المنصة', 'دار سَرَّة');
    const sub = DarState.getSetting('الوصف_الفرعي');
    const blessing = DarState.getSetting('الدعاء');

    const setTxt = (id, t) => { const el = document.getElementById(id); if (el && t) el.textContent = t; };
    setTxt('authMainTitle', title);
    setTxt('headerTitle', title);
    setTxt('authMainSub', sub);
    setTxt('authBlessing', blessing);
    if (DarState.state.currentUser && DarState.state.currentUser.name) {
      const curU = DarState.state.currentUser;
      setTxt('headerUserName', DarState.displayName(curU.name));
      const roleBadge = document.getElementById('headerRoleBadge');
      if (roleBadge) {
        if (DarState.isMomAccount(curU)) {
          roleBadge.textContent = '👑 سيدة الدار';
          roleBadge.className = 'badge badge-royal';
          roleBadge.style.cssText = 'padding:2px 8px;font-size:10px;';
        } else if (DarState.isAdmin(curU)) {
          roleBadge.textContent = 'أدمن';
          roleBadge.className = 'badge badge-gold';
          roleBadge.style.cssText = 'padding:2px 7px;font-size:10px;';
        } else if (DarState.isDeputyAdmin(curU)) {
          roleBadge.textContent = DarState.getRoleBadgeLabel(curU);
          roleBadge.className = 'badge badge-royal';
          roleBadge.style.cssText = 'padding:2px 7px;font-size:10px;';
        } else {
          roleBadge.classList.add('hidden');
        }
      }
    }

    const authImg = document.getElementById('authLogoImg');
    if (authImg) authImg.src = '../assets/dar-sarrah-logo-light.png';
    const hdrLogo = document.getElementById('headerLogoSlot');
    if (hdrLogo) hdrLogo.innerHTML = '<img src="../assets/dar-sarrah-mark-se.png" alt="دار سَرَّة" />';

    DarViews.BsmAi.syncFabBranding();
  }

  function updateNavBadges() {
    const user = DarState.state.currentUser;
    if (!user) return;
    const openMine = DarState.getVisibleQattat(false).filter(q => {
      if (q.status !== 'مفتوحة') return false;
      const st = DarState.getMemberPaymentStatus(q.code, user.name);
      return st.status === 'لم يُسدد بعد';
    }).length;
    const openMom = (DarState.state.data.momRequests || []).filter(r => r.status === 'مفتوح').length;
    const pendingPay = DarState.isAdmin() ? (DarState.state.data.payments || []).filter(p => p.status === 'قيد المراجعة').length : 0;
    const pendingNames = DarState.canManageMemberProfiles() ? DarState.getPendingNameRequests().length : 0;
    const pendingAdmin = pendingPay + pendingNames;
    const liveGames = Object.entries(DarState.state.data.gameRooms || {}).some(([k, r]) => {
      if (!r || !r.status || r.status === 'idle' || r.status === 'finished') return false;
      if (String(k || '').startsWith('mystery_duel')) {
        return Boolean(
          window.DarMysteryDuel &&
          DarMysteryDuel.canAccess && DarMysteryDuel.canAccess() &&
          (DarMysteryDuel.isWaitingRoomLive() || DarMysteryDuel.getLivePlayingCount() > 0)
        );
      }
      return true;
    });
    const unreadNotifs = DarState.getUnreadNotifCount();
    const unreadNews = DarState.getUnreadMemoriesCount ? DarState.getUnreadMemoriesCount() : 0;

    const setBadge = (id, count) => {
      const el = document.getElementById(id);
      if (!el) return;
      if (count > 0) { el.textContent = count > 9 ? '9+' : count; el.classList.remove('hidden'); }
      else el.classList.add('hidden');
    };
    setBadge('navBadgeQattat', openMine);
    setBadge('navBadgeDar', openMom);
    setBadge('navBadgeNews', unreadNews);
    setBadge('navBadgeAdmin', pendingAdmin);
    setBadge('notifBellBadge', unreadNotifs);
    const gBadge = document.getElementById('navBadgeGames');
    if (gBadge) gBadge.classList.toggle('hidden', !liveGames);
  }

  const ALL_TABS = ['home', 'mom', 'qattat', 'news', 'games', 'more'];
  const dirtyTabs = new Set(ALL_TABS);
  let refreshInFlight = false;
  let refreshQueued = false;

  function markTabDirty(tabName) {
    if (!tabName || tabName === 'all') {
      ALL_TABS.forEach(t => dirtyTabs.add(t));
      return;
    }
    if (ALL_TABS.includes(tabName)) dirtyTabs.add(tabName);
  }

  function renderTab(tabName) {
    const t = VALID_TABS.has(tabName) ? tabName : 'home';
    if (t === 'home') {
      if (DarViews.Home) DarViews.Home.render();
      dirtyTabs.delete('home');
    } else if (t === 'qattat') {
      if (DarViews.Qattat) DarViews.Qattat.render();
      dirtyTabs.delete('qattat');
    } else if (t === 'mom') {
      if (DarViews.DarHub) DarViews.DarHub.render('mom');
      dirtyTabs.delete('mom');
    } else if (t === 'news') {
      if (DarViews.DarHub) DarViews.DarHub.render('news');
      dirtyTabs.delete('news');
    } else if (t === 'games') {
      const curGame = DarViews.Games && DarViews.Games.getActiveGame ? DarViews.Games.getActiveGame() : 'hub';
      const inSoloGame = DarState.state.activeTab === 'games' && ['snake', 'g2048', 'wordle'].includes(curGame);
      const typingInsan = DarViews.Games && DarViews.Games.isTypingInInsan && DarViews.Games.isTypingInInsan();
      if (!inSoloGame && !typingInsan) {
        if (DarViews.Games) DarViews.Games.render();
        dirtyTabs.delete('games');
      } else if (inSoloGame && DarViews.Games && DarViews.Games.refreshVisiblePodium) {
        DarViews.Games.refreshVisiblePodium();
      }
    } else if (t === 'more') {
      if (DarViews.Admin) DarViews.Admin.render();
      dirtyTabs.delete('more');
    }
  }

  function renderAll() {
    applyBranding();
    updateNavBadges();
    ALL_TABS.forEach(t => dirtyTabs.add(t));
    const active = DarState.state.activeTab || 'home';
    renderTab(active);
    const sheet = document.getElementById('bottomSheetBackdrop');
    if (sheet && sheet.classList.contains('open') && document.getElementById('notifSheetLiveMarker')) {
      openNotificationsSheet();
    }
  }

  function detectAndNotifyNewItems() {
    const user = DarState.state.currentUser;
    if (!user || !user.name) return;
    const me = user.name;
    const momKey = `darSeenAlertMomIds_${me}`;
    const qattaKey = `darSeenAlertQattaCodes_${me}`;

    const openMoms = (DarState.state.data.momRequests || []).filter(r => r.status !== 'تم التنفيذ');
    const visibleOpenQattat = DarState.getVisibleQattat(DarState.isAdmin()).filter(q => q.status === 'مفتوحة');

    try {
      const prevMomRaw = localStorage.getItem(momKey);
      const prevQattaRaw = localStorage.getItem(qattaKey);
      const curMomIds = openMoms.map(r => String(r.id));
      const curQattaCodes = visibleOpenQattat.map(q => String(q.code));

      if (prevMomRaw) {
        const seenMom = new Set(JSON.parse(prevMomRaw));
        const newMom = openMoms.find(r => !seenMom.has(String(r.id)) && r.createdByName !== me);
        if (newMom) {
          showLiveAlert({
            key: `mom_new_${newMom.id}`,
            icon: '💛',
            title: 'طلب جديد للوالدة',
            text: newMom.title,
            urgent: newMom.priority === 'عاجل',
            tab: 'dar',
            subTab: 'mom'
          });
        }
      }

      if (prevQattaRaw) {
        const seenQ = new Set(JSON.parse(prevQattaRaw));
        const newQ = visibleOpenQattat.find(q => !seenQ.has(String(q.code)) && q.createdBy !== me);
        if (newQ) {
          showLiveAlert({
            key: `qatta_${newQ.code}`,
            icon: '💳',
            title: 'قطة جديدة لك',
            text: `${newQ.title} (${DarState.formatMoney(newQ.amount)} ر.س)`,
            urgent: true,
            tab: 'qattat',
            qattaCode: newQ.code
          });
        }
      }

      localStorage.setItem(momKey, JSON.stringify(curMomIds));
      localStorage.setItem(qattaKey, JSON.stringify(curQattaCodes));
    } catch (e) {}
  }

  async function refreshData(notify = false) {
    if (refreshInFlight) {
      refreshQueued = true;
      return;
    }
    refreshInFlight = true;
    const refBtn = document.getElementById('refreshDataBtn');
    if (refBtn) refBtn.classList.add('spinning');
    try {
      await DarAPI.loadAll();
      detectAndNotifyNewItems();
      // Auto-reopen any Mom request whose deadline expired without Mom/Admin closing it
      const reopened = await DarAPI.checkAndReopenExpiredMomRequests();
      if (reopened && reopened.length) {
        await DarAPI.loadAll();
        reopened.forEach(r => {
          showLiveAlert({
            icon: '⏰',
            title: 'أُعيد فتح طلب للوالدة لانتهاء المهلة',
            text: `طلب «${r.title}» انفتح من جديد — مين يبشّرها؟`,
            urgent: true,
            tab: 'dar',
            subTab: 'mom'
          });
        });
      }
      renderAll();
      if (window.DarWeeklyCrown && DarWeeklyCrown.maybeAutoPublishLastWeek) {
        setTimeout(() => DarWeeklyCrown.maybeAutoPublishLastWeek(), 2400);
      }
      if (notify) DarUI.toast('تم تحديث البيانات ✓');
    } catch (err) {
      if (err && err.authRequired) {
        logout();
        DarUI.toast('يرجى تسجيل الدخول مجدداً');
        return;
      }
      if (notify) DarUI.toast('تعذر التحديث حالياً');
    } finally {
      refreshInFlight = false;
      if (refBtn) refBtn.classList.remove('spinning');
      if (refreshQueued) {
        refreshQueued = false;
        debouncedRealtimeRefresh();
      }
    }
  }

  function debouncedRealtimeRefresh() {
    clearTimeout(realtimeDebounce);
    realtimeDebounce = setTimeout(() => { refreshData(false); }, 750);
  }

  const ROUTE_KEY = 'darLastRoute_v1';
  const VALID_TABS = new Set(['home', 'mom', 'qattat', 'news', 'games', 'more']);

  function syncRoute(tab, game = '', pushHistory = false) {
    const cleanTab = VALID_TABS.has(tab) ? tab : 'home';
    const cleanGame = cleanTab === 'games' ? String(game || 'hub') : '';
    try {
      sessionStorage.setItem(ROUTE_KEY, JSON.stringify({ tab: cleanTab, game: cleanGame }));
    } catch (e) {}
    const nextHash = cleanTab === 'games' && cleanGame && cleanGame !== 'hub'
      ? `#games/${cleanGame}`
      : `#${cleanTab}`;
    try {
      if (typeof history !== 'undefined' && history.pushState) {
        if (pushHistory && window.location.hash !== nextHash) {
          history.pushState({ tab: cleanTab, game: cleanGame }, '', nextHash);
        } else {
          history.replaceState({ tab: cleanTab, game: cleanGame }, '', nextHash);
        }
      }
    } catch (e) {}
  }

  function capturePendingDeepHash() {
    try {
      const h = String(window.location.hash || '').replace(/^#/, '');
      if (h && h.includes('/')) {
        sessionStorage.setItem('darPendingDeepHash', h);
      }
    } catch (e) {}
  }
  capturePendingDeepHash();

  function restoreSavedRoute() {
    let tab = 'home';
    let game = 'hub';
    let newsPostId = '';
    try {
      let h = String(window.location.hash || '').replace(/^#/, '');
      if (!h) {
        const pending = sessionStorage.getItem('darPendingDeepHash') || '';
        if (pending) {
          h = pending;
          sessionStorage.removeItem('darPendingDeepHash');
        }
      } else if (h.includes('/')) {
        sessionStorage.removeItem('darPendingDeepHash');
      }
      if (h) {
        const [ht, sub] = h.split('/');
        if (VALID_TABS.has(ht)) {
          tab = ht;
          if (ht === 'games' && sub) game = decodeURIComponent(sub);
          if (ht === 'news' && sub) newsPostId = decodeURIComponent(sub);
        }
      } else {
        const raw = sessionStorage.getItem(ROUTE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && VALID_TABS.has(parsed.tab)) {
            tab = parsed.tab;
            if (tab === 'games' && parsed.game) game = parsed.game;
          }
        }
      }
    } catch (e) {}

    if (tab !== 'home') {
      switchTab(tab, undefined, { skipHistory: true, noScroll: true });
    } else {
      syncRoute('home', '', false);
    }
    if (tab === 'games' && game && game !== 'hub' && DarViews.Games && DarViews.Games.openGame) {
      DarViews.Games.openGame(game, { skipHistory: true, noScroll: true });
    }
    if (tab === 'news' && newsPostId && DarViews.DarHub && DarViews.DarHub.focusMemoryById) {
      setTimeout(() => DarViews.DarHub.focusMemoryById(newsPostId), 180);
    }
  }

  function switchTab(tabName, darSubTab, opts = {}) {
    let resolved = tabName;
    if (tabName === 'dar') {
      resolved = darSubTab === 'memories' ? 'news' : 'mom';
    }
    if (!VALID_TABS.has(resolved)) resolved = 'home';
    const prevTab = DarState.state.activeTab;
    const alreadyOnGames = prevTab === 'games' && resolved === 'games';
    if (prevTab === 'games' && resolved !== 'games' && DarViews.Games && DarViews.Games.clearTimers) {
      DarViews.Games.clearTimers();
    }
    DarState.state.activeTab = resolved;
    document.querySelectorAll('.tab-view').forEach(v => v.classList.add('hidden'));
    const target = document.getElementById('view-' + resolved);
    if (target) target.classList.remove('hidden');

    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === resolved);
    });
    if (alreadyOnGames && DarViews.Games && DarViews.Games.getActiveGame && DarViews.Games.getActiveGame() !== 'hub') {
      DarViews.Games.openGame('hub', { skipHistory: Boolean(opts.skipHistory) });
    } else if (resolved === 'games' && prevTab !== 'games') {
      renderTab('games');
    } else {
      if (resolved === 'news' && DarState.markAllVisibleMemoriesRead) {
        DarState.markAllVisibleMemoriesRead();
        updateNavBadges();
        dirtyTabs.add('home');
      }
      if (dirtyTabs.has(resolved)) {
        renderTab(resolved);
      }
    }
    const curGame = resolved === 'games' && DarViews.Games && DarViews.Games.getActiveGame ? DarViews.Games.getActiveGame() : '';
    syncRoute(resolved, curGame, !opts.skipHistory && prevTab !== resolved);
    DarAPI.updatePresenceTab(resolved);
    if (window.DarAssist && DarAssist.broadcastMomState) DarAssist.broadcastMomState();
    checkAppUpdate(false);
    if (!opts.noScroll) window.scrollTo({ top: 0, behavior: 'smooth' });
    if (resolved !== 'games') {
      setTimeout(() => maybePromptProfileCompletion(), 220);
    }
  }

  // Native mobile Back button / swipe-back support (closes sheet or steps back inside app instead of exiting!)
  window.addEventListener('popstate', ev => {
    if (!DarState.state.currentUser) return;
    const sheet = document.getElementById('bottomSheetBackdrop');
    if (sheet && sheet.classList.contains('open')) {
      DarUI.closeSheet();
      return;
    }
    const st = ev && ev.state ? ev.state : null;
    if (st && VALID_TABS.has(st.tab)) {
      if (st.tab === 'games') {
        if (DarState.state.activeTab !== 'games') switchTab('games', undefined, { skipHistory: true });
        if (DarViews.Games && DarViews.Games.openGame) {
          DarViews.Games.openGame(st.game || 'hub', { skipHistory: true });
        }
      } else {
        switchTab(st.tab, undefined, { skipHistory: true });
      }
      return;
    }
    // Fallback smart step-back if state wasn't populated
    if (DarState.state.activeTab === 'games' && DarViews.Games && DarViews.Games.getBackTarget) {
      const parent = DarViews.Games.getBackTarget();
      if (parent) {
        DarViews.Games.openGame(parent, { skipHistory: true });
        return;
      }
    }
    if (DarState.state.activeTab !== 'home') {
      switchTab('home', undefined, { skipHistory: true });
    }
  });

  function logout() {
    flushEngagement(0);
    stopEngagementTracker();
    if (window.DarAssist && DarAssist.destroy) DarAssist.destroy();
    if (DarViews.Games && DarViews.Games.clearTimers) DarViews.Games.clearTimers();
    if (expiryInterval) { clearInterval(expiryInterval); expiryInterval = null; }
    if (updateCheckInterval) { clearInterval(updateCheckInterval); updateCheckInterval = null; }
    DarAPI.unsubscribeRealtime();
    DarState.state.adminPreviewMomMode = false;
    DarState.saveSession(null);
    try { sessionStorage.removeItem(ROUTE_KEY); } catch (e) {}
    document.body.classList.remove('mom-mode', 'mom-xl');
    const prevSlot = document.getElementById('momPreviewBannerSlot');
    if (prevSlot) prevSlot.innerHTML = '';
    document.getElementById('appView').classList.add('hidden');
    document.getElementById('authView').classList.remove('hidden');
    const pinEl = document.getElementById('pinInput');
    if (pinEl) pinEl.value = '';
  }

  document.addEventListener('visibilitychange', () => {
    if (!DarState.state.currentUser) return;
    if (document.visibilityState === 'visible') {
      lastEngageTick = Date.now();
      DarAPI.updatePresenceTab(DarState.state.activeTab || 'home');
      refreshData(false);
      checkAppUpdate(false);
    } else {
      const now = Date.now();
      const elapsed = Math.min(90, Math.max(0, Math.round((now - lastEngageTick) / 1000)));
      lastEngageTick = now;
      if (elapsed >= 3) {
        DarAPI.recordDailyEngagement({ addVisit: 0, addSeconds: elapsed, activeTab: DarState.state.activeTab || 'home' });
      }
    }
  });

  window.addEventListener('focus', () => {
    if (DarState.state.currentUser) checkAppUpdate(false);
  });

  window.addEventListener('pageshow', (ev) => {
    if (ev && ev.persisted && DarState.state.currentUser) checkAppUpdate(false);
  });

  function onSheetClosed() {
    if (detectedUpdateVersion) {
      setTimeout(() => checkAppUpdate(false), 180);
    }
  }

  async function boot() {
    hydrateIcons();
    setupPinInput();
    DarAPI.initEngine();
    registerServiceWorker();

    const saved = DarState.loadSession();
    if (saved && saved.name) {
      DarState.state.currentUser = saved;
      await enterApp();
    } else {
      DarState.loadCache();
      applyBranding();
      try {
        await DarAPI.loadAll();
        applyBranding();
      } catch (e) {}
    }

    try {
      const updatedLbl = sessionStorage.getItem('darJustUpdatedLabel');
      if (updatedLbl) {
        sessionStorage.removeItem('darJustUpdatedLabel');
        setTimeout(() => DarUI.toast(`✨ تم تحديث دار سَرَّة تلقائياً إلى ${updatedLbl} ✓`), 500);
      }
    } catch (e) {}

    checkAppUpdate(false);
    if (updateCheckInterval) clearInterval(updateCheckInterval);
    updateCheckInterval = setInterval(() => {
      if (document.visibilityState === 'visible') checkAppUpdate(false);
    }, 25 * 1000);
  }

  window.addEventListener('DOMContentLoaded', boot);

  return {
    switchAuthTab,
    selectAuthGender,
    selectPromptMajlis,
    submitProfileCompletion,
    maybePromptProfileCompletion,
    togglePinVisibility,
    handleAuthSubmit,
    switchTab,
    syncRoute,
    refreshData,
    debouncedRealtimeRefresh,
    renderAll,
    markTabDirty,
    updateNavBadges,
    openNotificationsSheet,
    setNotifTab,
    toggleNotifPrefsPanel,
    toggleNotifPref,
    markAllNotificationsRead,
    onNotificationClick,
    openOnlineSheet,
    applyMomModeChrome,
    toggleMomPreviewMode,
    toggleMomFontScale,
    getIosBrowserKind,
    getTabLabelAr,
    enableBrowserNotifications,
    sendTestNotification,
    subscribeWebPush,
    dismissNotifPrompt,
    openIosNotifGuideSheet,
    canNativeInstall,
    triggerAppInstall,
    dismissInstallBanner,
    openWelcomeInstallSheet,
    checkAppUpdate,
    applyAppUpdate,
    onSheetClosed,
    navigateToActivity,
    showLiveAlert,
    logout
  };
})();
