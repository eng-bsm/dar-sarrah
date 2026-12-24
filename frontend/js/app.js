/**
 * دار سَرَّة — Main Application Controller & Bootstrap
 */
window.DarApp = (function () {
  let authMode = 'login';
  let pinVisible = false;
  let realtimeDebounce = null;

  const DEFAULT_HEADER_SVG = `
    <svg width="24" height="24" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M9 40V22C9 14 15.8 7.5 24 5C32.2 7.5 39 14 39 22V40" stroke="#FFFFFF" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M16.5 40V26.5C16.5 22.3 19.9 19 24 19C28.1 19 31.5 22.3 31.5 26.5V40" stroke="#99F6E4" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M6 40H42" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round"/>
    </svg>`;

  function hydrateIcons() {
    document.querySelectorAll('[data-nav-icon]').forEach(el => {
      el.innerHTML = DarIcons.get(el.getAttribute('data-nav-icon'), 20);
    });
    const setIco = (id, name, sz = 18) => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = DarIcons.get(name, sz);
    };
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

  function switchAuthTab(mode) {
    authMode = mode;
    document.getElementById('tabLogin').classList.toggle('active', mode === 'login');
    document.getElementById('tabRegister').classList.toggle('active', mode === 'register');
    document.getElementById('phoneFieldWrap').classList.toggle('hidden', mode !== 'register');
    document.getElementById('authBtnLabel').textContent = mode === 'login' ? 'دخول إلى الدار' : 'إنشاء حساب جديد';
  }

  async function handleAuthSubmit(e) {
    e.preventDefault();
    const name = document.getElementById('firstNameInput').value.trim();
    const pin = (document.getElementById('pinInput')?.value || '').trim();
    const phone = document.getElementById('phoneInput').value.trim();

    if (!name) { DarUI.toast('يرجى إدخال الاسم'); return; }
    if (!/^\d{4}$/.test(pin)) { DarUI.toast('يرجى إدخال رمز سري من 4 أرقام'); return; }

    const btn = document.getElementById('authSubmitBtn');
    btn.disabled = true;
    DarUI.toast('جاري التحقق...');
    try {
      const res = authMode === 'login' ? await DarAPI.login(name, pin) : await DarAPI.register(name, pin, phone);
      DarState.saveSession(res.member);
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
    document.getElementById('headerUserName').textContent = user.name;
    document.getElementById('headerRoleBadge').classList.toggle('hidden', !DarState.isAdmin());
    document.getElementById('navMoreLabel').textContent = DarState.isAdmin() ? 'الأدمن' : 'ملفي';

    if (DarState.loadCache()) {
      applyBranding();
      renderAll();
    } else {
      renderLoadingSkeletons();
    }

    await refreshData(false);
    DarAPI.subscribeRealtime(() => debouncedRealtimeRefresh());
  }

  function renderLoadingSkeletons() {
    const home = document.getElementById('view-home');
    if (home) {
      home.innerHTML = `
        <div class="skeleton" style="height:68px;"></div>
        <div class="skeleton" style="height:190px;border-radius:26px;"></div>
        <div class="grid-2"><div class="skeleton" style="height:86px;"></div><div class="skeleton" style="height:86px;"></div></div>
      `;
    }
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

    // Use the new crisp SVG emblem cleanly everywhere (avoids old mismatched square logo box)
    const authSvg = document.getElementById('authDefaultSvg');
    const authImg = document.getElementById('authLogoImg');
    if (authSvg) authSvg.classList.remove('hidden');
    if (authImg) authImg.classList.add('hidden');
    const hdrLogo = document.getElementById('headerLogoSlot');
    if (hdrLogo) hdrLogo.innerHTML = DEFAULT_HEADER_SVG;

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
    const pendingAdmin = DarState.isAdmin() ? (DarState.state.data.payments || []).filter(p => p.status === 'قيد المراجعة').length : 0;
    const liveGames = Object.values(DarState.state.data.gameRooms || {}).some(r => r && r.status && r.status !== 'idle' && r.status !== 'finished');

    const setBadge = (id, count) => {
      const el = document.getElementById(id);
      if (!el) return;
      if (count > 0) { el.textContent = count; el.classList.remove('hidden'); }
      else el.classList.add('hidden');
    };
    setBadge('navBadgeQattat', openMine);
    setBadge('navBadgeDar', openMom);
    setBadge('navBadgeAdmin', pendingAdmin);
    const gBadge = document.getElementById('navBadgeGames');
    if (gBadge) gBadge.classList.toggle('hidden', !liveGames);
  }

  function renderAll() {
    applyBranding();
    updateNavBadges();
    DarViews.Home.render();
    DarViews.Qattat.render();
    DarViews.DarHub.render();
    DarViews.Games.render();
    DarViews.Admin.render();
  }

  async function refreshData(notify = false) {
    const refBtn = document.getElementById('refreshDataBtn');
    if (refBtn) refBtn.classList.add('spinning');
    try {
      await DarAPI.loadAll();
      renderAll();
      if (notify) DarUI.toast('تم تحديث البيانات ✓');
    } catch (err) {
      if (err && err.authRequired) {
        logout();
        DarUI.toast('يرجى تسجيل الدخول مجدداً');
        return;
      }
      if (notify) DarUI.toast('تعذر التحديث حالياً');
    } finally {
      if (refBtn) refBtn.classList.remove('spinning');
    }
  }

  function debouncedRealtimeRefresh() {
    clearTimeout(realtimeDebounce);
    realtimeDebounce = setTimeout(() => { refreshData(false); }, 180);
  }

  function switchTab(tabName, darSubTab) {
    DarState.state.activeTab = tabName;
    if (tabName === 'dar' && darSubTab) {
      DarViews.DarHub.setSubTab(darSubTab);
    }
    document.querySelectorAll('.tab-view').forEach(v => v.classList.add('hidden'));
    const target = document.getElementById('view-' + tabName);
    if (target) target.classList.remove('hidden');

    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === tabName);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function logout() {
    DarAPI.unsubscribeRealtime();
    DarState.saveSession(null);
    document.getElementById('appView').classList.add('hidden');
    document.getElementById('authView').classList.remove('hidden');
    const pinEl = document.getElementById('pinInput');
    if (pinEl) pinEl.value = '';
  }

  async function boot() {
    hydrateIcons();
    setupPinInput();
    DarAPI.initEngine();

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
  }

  window.addEventListener('DOMContentLoaded', boot);

  return {
    switchAuthTab,
    togglePinVisibility,
    handleAuthSubmit,
    switchTab,
    refreshData,
    debouncedRealtimeRefresh,
    renderAll,
    logout
  };
})();
