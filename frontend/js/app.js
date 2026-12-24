/**
 * دار سَرَّة — Main Application Controller & Bootstrap
 */
window.DarApp = (function () {
  let authMode = 'login';
  let realtimeDebounce = null;

  function hydrateIcons() {
    document.querySelectorAll('[data-nav-icon]').forEach(el => {
      el.innerHTML = DarIcons.get(el.getAttribute('data-nav-icon'), 20);
    });
    const refBtn = document.getElementById('refreshDataBtn');
    if (refBtn) refBtn.innerHTML = DarIcons.get('refresh', 18);
    const trBtn = document.getElementById('transferQuickBtn');
    if (trBtn) trBtn.innerHTML = DarIcons.get('bank', 18);
    const closeBtn = document.getElementById('sheetCloseBtn');
    if (closeBtn) closeBtn.innerHTML = DarIcons.get('close', 18);
    const arrow = document.getElementById('authBtnArrow');
    if (arrow) arrow.innerHTML = DarIcons.get('arrowLeft', 16);
  }

  function setupPinInputs() {
    const boxes = document.querySelectorAll('.pin-box');
    boxes.forEach((box, idx) => {
      box.addEventListener('input', e => {
        const val = e.target.value.replace(/[^\d]/g, '');
        e.target.value = val.slice(-1);
        if (e.target.value && idx < boxes.length - 1) boxes[idx + 1].focus();
      });
      box.addEventListener('keydown', e => {
        if (e.key === 'Backspace' && !e.target.value && idx > 0) boxes[idx - 1].focus();
      });
      box.addEventListener('paste', e => {
        const pasted = (e.clipboardData || window.clipboardData).getData('text').replace(/[^\d]/g, '').slice(0, 4);
        if (pasted.length === 4) {
          e.preventDefault();
          pasted.split('').forEach((d, i) => { if (boxes[i]) boxes[i].value = d; });
        }
      });
    });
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
    const pin = Array.from(document.querySelectorAll('.pin-box')).map(i => i.value.trim()).join('');
    const phone = document.getElementById('phoneInput').value.trim();

    if (!name) { DarUI.toast('يرجى إدخال الاسم'); return; }
    if (!/^\d{4}$/.test(pin)) { DarUI.toast('يرجى إدخال 4 أرقام للرمز السري'); return; }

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

    // Instant paint from cache (< 50ms!) while fresh data syncs silently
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
    const logo = DarState.getSetting('رابط_اللوقو', window.DAR_CONFIG.DEFAULT_LOGO);

    const setTxt = (id, t) => { const el = document.getElementById(id); if (el && t) el.textContent = t; };
    setTxt('authMainTitle', title);
    setTxt('headerTitle', title);
    setTxt('authMainSub', sub);
    setTxt('authBlessing', blessing);

    const authImg = document.getElementById('authLogoImg');
    if (authImg) authImg.src = logo || window.DAR_CONFIG.DEFAULT_LOGO;
    const hdrLogo = document.getElementById('headerLogoSlot');
    if (hdrLogo) hdrLogo.innerHTML = `<img src="${DarState.esc(logo || window.DAR_CONFIG.DEFAULT_LOGO)}" alt="${DarState.esc(title)}" onerror="this.src='${window.DAR_CONFIG.DEFAULT_LOGO}'" />`;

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
    document.querySelectorAll('.pin-box').forEach(b => { b.value = ''; });
  }

  async function boot() {
    hydrateIcons();
    setupPinInputs();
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
    handleAuthSubmit,
    switchTab,
    refreshData,
    debouncedRealtimeRefresh,
    renderAll,
    logout
  };
})();
