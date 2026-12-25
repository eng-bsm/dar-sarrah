/**
 * دار سَرَّة — «💛 نادِ بسام» Live Co-Browsing Pointer & Voice Assist (Inside Dar Sarrah)
 * - Private, consent-based live assistance exclusively between Mom (سرة) and Admin (بسام)
 * - Uses Supabase Realtime Broadcast for sub-50ms live pointer (👆 بسام), ripples, tab sync & remote tap
 * - Uses WebRTC 2-way audio (signaled via Broadcast) so Mom hears Bassam live inside the platform
 * - Zero SQL migrations: persists session state in app_settings['جلسة_مساعدة_بسام'] for wake-up reliability
 */
window.DarAssist = (function () {
  const CHANNEL_NAME = 'dar-assist-live';
  const SETTING_KEY = 'جلسة_مساعدة_بسام';
  const RTC_CONFIG = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ]
  };

  let channel = null;
  let subscribed = false;

  // Session state
  let sessionId = '';
  let status = 'idle';          // 'idle' | 'ringing' | 'active'
  let role = '';                // 'mom' | 'helper' | ''
  let helperName = 'بسام';
  let momName = 'سرة';
  let helperMode = 'pointer';   // 'pointer' (guide) | 'remote' (pointer + remote click)
  let momState = { tab: 'home', scrollRatio: 0, sheetOpen: false, sheetTitle: '' };
  let lastPointerPos = { xPct: 50, yPct: 50 };
  let lastPointerSentAt = 0;
  let pointerHideTimer = null;
  let stateSyncTimer = null;
  let ringingSession = null;    // Incoming ringing payload for Admin

  // WebRTC Voice state
  let pc = null;
  let localStream = null;
  let remoteStream = null;
  let voiceStatus = 'off';      // 'off' | 'connecting' | 'connected' | 'unavailable'
  let micMuted = false;
  let pendingIceCandidates = [];
  let pointerPadBound = false;

  function isEligibleUser() {
    if (!window.DarState || !DarState.state.currentUser) return false;
    return DarState.isMomAccount() || DarState.isAdmin();
  }

  function isActive() {
    return status === 'ringing' || status === 'active';
  }

  function getStatus() {
    return { status, role, sessionId, voiceStatus, micMuted, helperMode, momState };
  }

  // ================= Channel Lifecycle =================
  function init() {
    if (!isEligibleUser()) {
      destroy();
      return;
    }
    ensureOverlayDom();
    const sb = window.DarAPI && DarAPI.getSupabaseClient ? DarAPI.getSupabaseClient() : null;
    if (!sb) return;
    if (channel) {
      checkPersistedSession();
      return;
    }

    channel = sb.channel(CHANNEL_NAME, {
      config: { broadcast: { self: false } }
    });

    channel
      .on('broadcast', { event: 'assist' }, ({ payload }) => {
        if (payload) handleBroadcast(payload);
      })
      .subscribe((st) => {
        subscribed = st === 'SUBSCRIBED';
        if (subscribed) {
          checkPersistedSession();
        }
      });
  }

  function destroy() {
    cleanupRtc();
    stopMomStateWatcher();
    unbindHelperPointerPad();
    status = 'idle';
    role = '';
    sessionId = '';
    ringingSession = null;
    if (channel) {
      const sb = window.DarAPI && DarAPI.getSupabaseClient ? DarAPI.getSupabaseClient() : null;
      if (sb) {
        try { sb.removeChannel(channel); } catch (e) {}
      }
      channel = null;
      subscribed = false;
    }
    renderOverlay();
  }

  function sendSignal(type, data = {}) {
    if (!channel) return;
    const me = DarState.state.currentUser ? DarState.state.currentUser.name : '';
    try {
      channel.send({
        type: 'broadcast',
        event: 'assist',
        payload: Object.assign({ type, sessionId, from: me, ts: Date.now() }, data)
      });
    } catch (e) {}
  }

  async function saveSessionSetting(obj) {
    if (!window.DarAPI || !DarAPI.saveSettings) return;
    try {
      await DarAPI.saveSettings({ [SETTING_KEY]: JSON.stringify(obj) });
    } catch (e) {}
  }

  function checkPersistedSession() {
    const raw = DarState.getSetting(SETTING_KEY, '');
    if (!raw) return;
    onSessionSettingUpdate(raw);
  }

  function onSessionSettingUpdate(rawVal) {
    if (!isEligibleUser()) return;
    let data = null;
    try { data = typeof rawVal === 'string' ? JSON.parse(rawVal) : rawVal; } catch (e) {}
    if (!data || !data.status) return;

    // Ignore stale sessions older than 8 minutes
    const ageMs = Date.now() - Number(data.updatedAt || data.startedAt || 0);
    if (data.status !== 'idle' && ageMs > 8 * 60 * 1000) return;

    if (DarState.isAdmin()) {
      if (data.status === 'ringing' && status === 'idle') {
        ringingSession = data;
        renderOverlay();
        notifyAdminIncoming(data);
      } else if (data.status === 'idle') {
        if (ringingSession && (!data.sessionId || ringingSession.sessionId === data.sessionId)) {
          ringingSession = null;
        }
        if (status !== 'idle' && (!data.sessionId || sessionId === data.sessionId)) {
          endSessionLocally('تم إنهاء جلسة المساعدة ✓');
        } else {
          renderOverlay();
        }
      }
    } else if (DarState.isMomAccount()) {
      if (data.status === 'idle' && status !== 'idle' && (!data.sessionId || sessionId === data.sessionId)) {
        endSessionLocally('انتهت جلسة المساعدة — الله يحفظكِ يا أمي 💛');
      }
    }
  }

  let lastNotifiedSessionId = '';
  function notifyAdminIncoming(data) {
    if (!data || !data.sessionId || data.sessionId === lastNotifiedSessionId) return;
    lastNotifiedSessionId = data.sessionId;
    if (window.DarUI && DarUI.playSound) DarUI.playSound('fanfare');
    if (window.DarApp && DarApp.showLiveAlert) {
      DarApp.showLiveAlert({
        key: `assist_${data.sessionId}`,
        icon: '💛',
        title: 'الوالدة تناديك للمساعدة الآن!',
        text: 'اضغط «دخول» لتساعدها بالصوت والمؤشر الحي',
        urgent: true,
        tab: 'home'
      });
    }
  }

  // ================= Mom Initiates «💛 نادِ بسام» =================
  async function requestHelpFromMom() {
    if (!DarState.isMomAccount()) return;
    if (!DarAPI.isSupabase()) {
      DarUI.toast('المساعدة الحية تتطلب الاتصال المباشر بالإنترنت');
      return;
    }
    init();

    sessionId = 'ast_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    status = 'ringing';
    role = 'mom';
    momName = DarState.state.currentUser ? DarState.state.currentUser.name : 'سرة';
    helperName = 'بسام';
    voiceStatus = 'connecting';
    micMuted = false;

    // Request mic inside Mom's direct tap gesture so mobile Safari/Chrome allows audio!
    await acquireMicrophone(true);

    const payload = {
      sessionId,
      status: 'ringing',
      momName,
      startedAt: Date.now(),
      updatedAt: Date.now(),
      tab: DarState.state.activeTab || 'home'
    };

    sendSignal('ring', payload);
    saveSessionSetting(payload);
    if (window.DarUI && DarUI.playSound) DarUI.playSound('correct');
    renderOverlay();
  }

  // ================= Admin Joins Live Session =================
  async function acceptHelpAsAdmin(targetSessionId = '') {
    if (!DarState.isAdmin()) return;
    init();

    const sid = targetSessionId || (ringingSession && ringingSession.sessionId) || ('ast_' + Date.now());
    sessionId = sid;
    status = 'active';
    role = 'helper';
    helperMode = 'pointer';
    helperName = DarState.state.currentUser ? DarState.state.currentUser.name : 'بسام';
    momName = (ringingSession && ringingSession.momName) || 'سرة';
    ringingSession = null;
    voiceStatus = 'connecting';
    micMuted = false;

    await acquireMicrophone(true);

    const payload = {
      sessionId,
      status: 'active',
      helperName,
      momName,
      updatedAt: Date.now()
    };

    sendSignal('helper_joined', payload);
    saveSessionSetting(payload);
    bindHelperPointerPad();
    renderOverlay();

    // Start WebRTC voice offer from Helper -> Mom
    startVoiceOffer().catch(() => {
      voiceStatus = 'unavailable';
      renderOverlay();
    });
  }

  function dismissIncomingRing() {
    ringingSession = null;
    renderOverlay();
  }

  // Admin can proactively start a session if Mom is online
  async function startHelpFromAdmin() {
    if (!DarState.isAdmin()) return;
    init();
    sessionId = 'ast_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    status = 'active';
    role = 'helper';
    helperMode = 'pointer';
    helperName = DarState.state.currentUser ? DarState.state.currentUser.name : 'بسام';
    voiceStatus = 'connecting';
    micMuted = false;

    await acquireMicrophone(true);
    sendSignal('helper_invite', { helperName });
    saveSessionSetting({ sessionId, status: 'active', helperName, updatedAt: Date.now() });
    bindHelperPointerPad();
    renderOverlay();
    DarUI.toast('تم إرسال دعوة المساعدة المباشرة لصفحة الوالدة 💛');
  }

  async function acceptAdminInviteAsMom(sid, hName) {
    if (!DarState.isMomAccount()) return;
    sessionId = sid;
    status = 'active';
    role = 'mom';
    helperName = hName || 'بسام';
    voiceStatus = 'connecting';
    micMuted = false;
    await acquireMicrophone(true);
    sendSignal('mom_ready', { momName: DarState.state.currentUser?.name || 'سرة' });
    startMomStateWatcher();
    broadcastMomState();
    renderOverlay();
  }

  // ================= End Session =================
  async function endSession() {
    const sid = sessionId;
    sendSignal('end', { sessionId: sid });
    await saveSessionSetting({ sessionId: sid, status: 'idle', updatedAt: Date.now() });
    endSessionLocally('تم إنهاء جلسة المساعدة ✓');
  }

  function endSessionLocally(msg = '') {
    cleanupRtc();
    stopMomStateWatcher();
    unbindHelperPointerPad();
    status = 'idle';
    role = '';
    sessionId = '';
    ringingSession = null;
    voiceStatus = 'off';
    micMuted = false;
    hideMomPointer();
    renderOverlay();
    if (msg && window.DarUI) DarUI.toast(msg);
  }

  // ================= Broadcast Message Router =================
  async function handleBroadcast(msg) {
    if (!msg || !msg.type) return;

    // 1) Mom -> Admin incoming help ring
    if (msg.type === 'ring' && DarState.isAdmin()) {
      if (status === 'active' && sessionId === msg.sessionId) return;
      ringingSession = msg;
      renderOverlay();
      notifyAdminIncoming(msg);
      return;
    }

    // 2) Admin -> Mom proactive invite
    if (msg.type === 'helper_invite' && DarState.isMomAccount() && status === 'idle') {
      ringingSession = msg;
      if (window.DarUI && DarUI.playSound) DarUI.playSound('fanfare');
      renderOverlay();
      return;
    }

    // 3) Admin joined Mom's ringing session
    if (msg.type === 'helper_joined' && DarState.isMomAccount() && status === 'ringing' && (!msg.sessionId || msg.sessionId === sessionId)) {
      status = 'active';
      helperName = msg.helperName || 'بسام';
      if (window.DarUI && DarUI.playSound) DarUI.playSound('correct');
      startMomStateWatcher();
      broadcastMomState();
      renderOverlay();
      return;
    }

    // 4) Mom accepted Admin's proactive invite -> Admin sends voice offer
    if (msg.type === 'mom_ready' && role === 'helper' && msg.sessionId === sessionId) {
      startVoiceOffer().catch(() => {});
      renderOverlay();
      return;
    }

    // All remaining events require matching active session
    if (sessionId && msg.sessionId && msg.sessionId !== sessionId) return;

    if (msg.type === 'end') {
      endSessionLocally(role === 'mom' ? 'انتهت جلسة المساعدة — الله يحفظكِ يا أمي 💛' : 'أنهت الوالدة جلسة المساعدة ✓');
      return;
    }

    // 5) Helper -> Mom live pointer movement (👆 بسام)
    if (msg.type === 'pointer' && role === 'mom') {
      showMomPointer(Number(msg.xPct || 50), Number(msg.yPct || 50), Boolean(msg.tap));
      return;
    }

    // 6) Helper -> Mom remote tap / highlight / navigation / scroll
    if (msg.type === 'remote_click' && role === 'mom') {
      performRemoteClickOnMom(Number(msg.xPct || 50), Number(msg.yPct || 50));
      return;
    }

    if (msg.type === 'remote_nav' && role === 'mom') {
      executeRemoteNavOnMom(msg.action, msg.arg);
      return;
    }

    if (msg.type === 'remote_scroll' && role === 'mom') {
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      window.scrollTo({ top: Math.round(maxScroll * Number(msg.ratio || 0)), behavior: 'smooth' });
      return;
    }

    // 7) Mom -> Helper state mirror (what tab / sheet / scroll Mom is on)
    if (msg.type === 'mom_state' && role === 'helper') {
      momState = {
        tab: msg.tab || 'home',
        scrollRatio: Number(msg.scrollRatio || 0),
        sheetOpen: Boolean(msg.sheetOpen),
        sheetTitle: String(msg.sheetTitle || '')
      };
      renderOverlay();
      return;
    }

    // 8) WebRTC Voice Signaling
    if (msg.type === 'rtc_offer' && role === 'mom' && msg.sdp) {
      await handleVoiceOffer(msg.sdp);
      return;
    }
    if (msg.type === 'rtc_answer' && role === 'helper' && msg.sdp) {
      await handleVoiceAnswer(msg.sdp);
      return;
    }
    if (msg.type === 'rtc_ice' && msg.candidate) {
      await handleVoiceIce(msg.candidate);
    }
  }

  // ================= WebRTC 2-Way Live Voice =================
  async function acquireMicrophone(silentFail = true) {
    if (localStream) return localStream;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      voiceStatus = 'unavailable';
      return null;
    }
    try {
      localStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false
      });
      return localStream;
    } catch (e) {
      voiceStatus = 'unavailable';
      if (!silentFail && window.DarUI) DarUI.toast('لم يُسمح بالميكروفون — الإشارة الحيّة مستمرة بدون صوت');
      return null;
    }
  }

  function createPeerConnection() {
    cleanupPeerOnly();
    const RTCPeer = window.RTCPeerConnection || window.webkitRTCPeerConnection;
    if (!RTCPeer) {
      voiceStatus = 'unavailable';
      return null;
    }
    pc = new RTCPeer(RTC_CONFIG);

    if (localStream) {
      localStream.getTracks().forEach(tr => pc.addTrack(tr, localStream));
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        sendSignal('rtc_ice', { candidate: ev.candidate.toJSON ? ev.candidate.toJSON() : ev.candidate });
      }
    };

    pc.ontrack = (ev) => {
      remoteStream = (ev.streams && ev.streams[0]) || new MediaStream([ev.track]);
      const audioEl = document.getElementById('darAssistAudio');
      if (audioEl) {
        audioEl.srcObject = remoteStream;
        audioEl.play().catch(() => {});
      }
      voiceStatus = 'connected';
      renderOverlay();
    };

    pc.onconnectionstatechange = () => {
      if (!pc) return;
      const cs = pc.connectionState;
      if (cs === 'connected') {
        voiceStatus = 'connected';
        renderOverlay();
      } else if (cs === 'failed' || cs === 'disconnected') {
        voiceStatus = 'unavailable';
        renderOverlay();
      }
    };

    return pc;
  }

  async function startVoiceOffer() {
    const peer = createPeerConnection();
    if (!peer) return;
    const offer = await peer.createOffer({ offerToReceiveAudio: true });
    await peer.setLocalDescription(offer);
    sendSignal('rtc_offer', { sdp: offer });
  }

  async function handleVoiceOffer(sdp) {
    try {
      if (!localStream) await acquireMicrophone(true);
      const peer = createPeerConnection();
      if (!peer) return;
      await peer.setRemoteDescription(new RTCSessionDescription(sdp));
      await flushPendingIce();
      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);
      sendSignal('rtc_answer', { sdp: answer });
    } catch (e) {
      voiceStatus = 'unavailable';
      renderOverlay();
    }
  }

  async function handleVoiceAnswer(sdp) {
    if (!pc) return;
    try {
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      await flushPendingIce();
    } catch (e) {}
  }

  async function handleVoiceIce(cand) {
    if (!pc || !pc.remoteDescription) {
      pendingIceCandidates.push(cand);
      return;
    }
    try {
      await pc.addIceCandidate(new RTCIceCandidate(cand));
    } catch (e) {}
  }

  async function flushPendingIce() {
    if (!pc || !pendingIceCandidates.length) return;
    const list = pendingIceCandidates.slice();
    pendingIceCandidates = [];
    for (const c of list) {
      try { await pc.addIceCandidate(new RTCIceCandidate(c)); } catch (e) {}
    }
  }

  function toggleMute() {
    micMuted = !micMuted;
    if (localStream) {
      localStream.getAudioTracks().forEach(t => { t.enabled = !micMuted; });
    }
    renderOverlay();
  }

  async function retryVoice() {
    voiceStatus = 'connecting';
    renderOverlay();
    await acquireMicrophone(false);
    if (role === 'helper') {
      await startVoiceOffer().catch(() => { voiceStatus = 'unavailable'; });
    } else if (role === 'mom') {
      sendSignal('mom_ready', { momName });
    }
    renderOverlay();
  }

  function cleanupPeerOnly() {
    pendingIceCandidates = [];
    if (pc) {
      try { pc.close(); } catch (e) {}
      pc = null;
    }
  }

  function cleanupRtc() {
    cleanupPeerOnly();
    if (localStream) {
      try { localStream.getTracks().forEach(t => t.stop()); } catch (e) {}
      localStream = null;
    }
    remoteStream = null;
    const audioEl = document.getElementById('darAssistAudio');
    if (audioEl) audioEl.srcObject = null;
  }

  // ================= Mom Live Pointer & Remote Execution =================
  function showMomPointer(xPct, yPct, isTap) {
    const ptr = document.getElementById('darAssistPointer');
    if (!ptr) return;
    const px = Math.max(4, Math.min(96, xPct));
    const py = Math.max(4, Math.min(96, yPct));
    ptr.style.left = px + 'vw';
    ptr.style.top = py + 'vh';
    ptr.classList.remove('hidden');
    ptr.classList.add('visible');

    if (isTap) {
      spawnRippleAt(px, py);
      if (window.DarUI && DarUI.playSound) DarUI.playSound('point');
    }

    clearTimeout(pointerHideTimer);
    pointerHideTimer = setTimeout(() => {
      if (status !== 'active') hideMomPointer();
    }, 10000);
  }

  function hideMomPointer() {
    const ptr = document.getElementById('darAssistPointer');
    if (ptr) {
      ptr.classList.remove('visible');
      ptr.classList.add('hidden');
    }
  }

  function spawnRippleAt(xPct, yPct) {
    const r = document.createElement('div');
    r.className = 'assist-tap-ripple';
    r.style.left = xPct + 'vw';
    r.style.top = yPct + 'vh';
    document.body.appendChild(r);
    setTimeout(() => r.remove(), 850);
  }

  function performRemoteClickOnMom(xPct, yPct) {
    showMomPointer(xPct, yPct, true);
    const x = Math.round((xPct / 100) * window.innerWidth);
    const y = Math.round((yPct / 100) * window.innerHeight);
    const el = document.elementFromPoint(x, y);
    if (!el) return;
    // Never allow remote click to click the assist bar's own controls
    if (el.closest && el.closest('#darAssistBar')) return;
    const target = el.closest ? (el.closest('button, a, input, select, textarea, [onclick]') || el) : el;
    target.classList.add('assist-highlight-pulse');
    setTimeout(() => target.classList.remove('assist-highlight-pulse'), 1100);
    try {
      target.click();
      if (target.focus) target.focus();
    } catch (e) {}
    setTimeout(broadcastMomState, 220);
  }

  function executeRemoteNavOnMom(action, arg) {
    if (action === 'tab' && window.DarApp && DarApp.switchTab) {
      if (window.DarUI && DarUI.closeSheet) DarUI.closeSheet();
      DarApp.switchTab(arg || 'home');
      DarUI.toast(`💛 نقلكِ ${helperName} إلى هذه الصفحة`);
    } else if (action === 'new_mom_req' && window.DarViews && DarViews.DarHub) {
      DarViews.DarHub.openNewMomRequestSheet();
      DarUI.toast(`💛 فتح لكِ ${helperName} شاشة الطلب الجديد`);
    } else if (action === 'close_sheet' && window.DarUI) {
      DarUI.closeSheet();
    }
    setTimeout(broadcastMomState, 220);
  }

  function broadcastMomState() {
    if (role !== 'mom' || status !== 'active') return;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const sheet = document.getElementById('bottomSheetBackdrop');
    const sheetOpen = Boolean(sheet && sheet.classList.contains('open'));
    const sheetTitle = sheetOpen ? (document.getElementById('sheetTitle')?.textContent || '') : '';
    sendSignal('mom_state', {
      tab: DarState.state.activeTab || 'home',
      scrollRatio: Math.min(1, Math.max(0, window.scrollY / maxScroll)),
      sheetOpen,
      sheetTitle
    });
  }

  function startMomStateWatcher() {
    stopMomStateWatcher();
    stateSyncTimer = setInterval(broadcastMomState, 1800);
  }

  function stopMomStateWatcher() {
    if (stateSyncTimer) { clearInterval(stateSyncTimer); stateSyncTimer = null; }
  }

  // ================= Helper Live Pointer Pad & Remote Controls =================
  function onHelperPointerMove(ev) {
    if (role !== 'helper' || status !== 'active') return;
    if (ev.target && ev.target.closest && ev.target.closest('#darAssistBar')) return;
    const now = Date.now();
    if (now - lastPointerSentAt < 45) return;
    lastPointerSentAt = now;

    const pt = ev.touches && ev.touches[0] ? ev.touches[0] : ev;
    const xPct = Math.round(((pt.clientX / Math.max(1, window.innerWidth)) * 100) * 10) / 10;
    const yPct = Math.round(((pt.clientY / Math.max(1, window.innerHeight)) * 100) * 10) / 10;
    lastPointerPos = { xPct, yPct };
    sendSignal('pointer', { xPct, yPct, tap: false });
  }

  function onHelperPointerDown(ev) {
    if (role !== 'helper' || status !== 'active') return;
    if (ev.target && ev.target.closest && ev.target.closest('#darAssistBar')) return;
    const pt = ev.touches && ev.touches[0] ? ev.touches[0] : ev;
    const xPct = Math.round(((pt.clientX / Math.max(1, window.innerWidth)) * 100) * 10) / 10;
    const yPct = Math.round(((pt.clientY / Math.max(1, window.innerHeight)) * 100) * 10) / 10;
    lastPointerPos = { xPct, yPct };

    if (helperMode === 'remote') {
      sendSignal('remote_click', { xPct, yPct });
      spawnRippleAt(xPct, yPct);
    } else {
      sendSignal('pointer', { xPct, yPct, tap: true });
      spawnRippleAt(xPct, yPct);
    }
  }

  function bindHelperPointerPad() {
    if (pointerPadBound) return;
    pointerPadBound = true;
    document.addEventListener('pointermove', onHelperPointerMove, { passive: true });
    document.addEventListener('pointerdown', onHelperPointerDown, { passive: true });
  }

  function unbindHelperPointerPad() {
    if (!pointerPadBound) return;
    pointerPadBound = false;
    document.removeEventListener('pointermove', onHelperPointerMove);
    document.removeEventListener('pointerdown', onHelperPointerDown);
  }

  function setHelperMode(mode) {
    helperMode = mode === 'remote' ? 'remote' : 'pointer';
    renderOverlay();
    DarUI.toast(helperMode === 'remote'
      ? '⚡ وضع الضغط عن بُعد: أي لمسة على الشاشة تضغط نفس المكان عند الوالدة'
      : '👆 وضع الإشارة فقط: يظهر مؤشر «👆 بسام» عند الوالدة بدون ضغط');
  }

  function sendRemoteNav(action, arg = '') {
    if (role !== 'helper' || status !== 'active') return;
    sendSignal('remote_nav', { action, arg });
    if (action === 'tab' && window.DarApp && DarApp.switchTab) {
      DarApp.switchTab(arg || 'home');
    }
  }

  // ================= Floating UI Overlays (Mom + Admin) =================
  function ensureOverlayDom() {
    if (!document.getElementById('darAssistBar')) {
      const bar = document.createElement('div');
      bar.id = 'darAssistBar';
      bar.className = 'assist-bar-root';
      document.body.appendChild(bar);
    }
    if (!document.getElementById('darAssistPointer')) {
      const ptr = document.createElement('div');
      ptr.id = 'darAssistPointer';
      ptr.className = 'assist-pointer hidden';
      ptr.innerHTML = `<span class="assist-pointer-hand">👆</span><span class="assist-pointer-lbl">بسام</span>`;
      document.body.appendChild(ptr);
    }
    if (!document.getElementById('darAssistAudio')) {
      const aud = document.createElement('audio');
      aud.id = 'darAssistAudio';
      aud.autoplay = true;
      aud.playsInline = true;
      aud.className = 'hidden';
      document.body.appendChild(aud);
    }
  }

  function renderOverlay() {
    ensureOverlayDom();
    const root = document.getElementById('darAssistBar');
    if (!root) return;

    const ptrLbl = document.querySelector('#darAssistPointer .assist-pointer-lbl');
    if (ptrLbl) ptrLbl.textContent = helperName || 'بسام';

    // Case 1: Admin sees incoming call from Mom!
    if (DarState.isAdmin() && status === 'idle' && ringingSession) {
      root.innerHTML = `
        <div class="assist-incoming-card">
          <div style="display:flex;align-items:center;gap:10px;">
            <div class="assist-ring-icon">💛</div>
            <div style="flex:1;min-width:0;">
              <div style="font-size:14.5px;font-weight:800;color:#FFFFFF;">أمنا الغالية ${DarState.esc(ringingSession.momName || 'سرة')} تناديك للمساعدة!</div>
              <div style="font-size:11.5px;color:rgba(255,255,255,0.88);margin-top:2px;">ادخل الآن لتظهر لها إشارتك «👆 بسام» وتسمع صوتك لايف</div>
            </div>
          </div>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-block" style="background:#00FF86;color:#001233;font-weight:800;flex:1.4;" onclick="DarAssist.acceptHelpAsAdmin('${DarState.esc(ringingSession.sessionId)}')">
              🟢 دخول ومساعدتها الآن 👆🎙️
            </button>
            <button type="button" class="btn" style="background:rgba(255,255,255,0.16);color:#FFFFFF;" onclick="DarAssist.dismissIncomingRing()">
              تجاهل
            </button>
          </div>
        </div>
      `;
      return;
    }

    // Case 2: Mom sees proactive invite from Bassam
    if (DarState.isMomAccount() && status === 'idle' && ringingSession) {
      root.innerHTML = `
        <div class="assist-incoming-card mom-invite">
          <div style="font-size:18px;font-weight:800;color:#FFFFFF;text-align:center;">
            💛 ${DarState.esc(ringingSession.helperName || 'بسام')} يبغى يساعدكِ على الشاشة الآن
          </div>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-block" style="background:#00FF86;color:#001233;font-size:17px;font-weight:800;padding:13px;" onclick="DarAssist.acceptAdminInviteAsMom('${DarState.esc(ringingSession.sessionId)}','${DarState.esc(ringingSession.helperName || 'بسام')}')">
              ✅ موافقة — ادخل يا بسام
            </button>
            <button type="button" class="btn" style="background:rgba(255,255,255,0.2);color:#FFFFFF;font-size:15px;" onclick="DarAssist.dismissIncomingRing()">
              لا
            </button>
          </div>
        </div>
      `;
      return;
    }

    // Case 3: Mom waiting for Bassam (ringing)
    if (role === 'mom' && status === 'ringing') {
      root.innerHTML = `
        <div class="assist-live-dock mom-dock ringing">
          <div class="row-between" style="gap:8px;width:100%;">
            <div style="display:flex;align-items:center;gap:9px;">
              <span class="assist-live-dot"></span>
              <div>
                <div style="font-size:16.5px;font-weight:800;color:#FFFFFF;">📞 جاري مناداة بسام يا أمي...</div>
                <div style="font-size:13px;color:rgba(255,255,255,0.88);">ثواني ويدخل معكِ على الشاشة 💛</div>
              </div>
            </div>
            <button type="button" class="btn btn-danger-soft btn-sm" style="font-size:14px;font-weight:800;" onclick="DarAssist.endSession()">إلغاء</button>
          </div>
        </div>
      `;
      return;
    }

    // Case 4: Mom in ACTIVE live session with Bassam
    if (role === 'mom' && status === 'active') {
      const voiceBadge = voiceStatus === 'connected'
        ? (micMuted ? '🔇 المايك مكتوم' : '🎙️ الصوت شغّال')
        : voiceStatus === 'connecting' ? '⏳ جاري ربط الصوت...' : '👆 إشارة بدون صوت';

      root.innerHTML = `
        <div class="assist-live-dock mom-dock active">
          <div class="row-between" style="gap:8px;width:100%;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:8px;">
              <span class="assist-live-dot"></span>
              <div>
                <div style="font-size:16.5px;font-weight:800;color:#FFFFFF;">🟢 ${DarState.esc(helperName)} معكِ الآن 💛</div>
                <div style="font-size:13px;color:#A7F3D0;font-weight:700;">${voiceBadge}</div>
              </div>
            </div>
            <div style="display:flex;gap:6px;">
              ${voiceStatus === 'unavailable'
                ? `<button type="button" class="btn btn-sm" style="background:rgba(255,255,255,0.2);color:#FFFFFF;font-size:13.5px;" onclick="DarAssist.retryVoice()">🎙️ تفعيل الصوت</button>`
                : `<button type="button" class="btn btn-sm" style="background:${micMuted ? '#F59E0B' : 'rgba(255,255,255,0.2)'};color:#FFFFFF;font-size:13.5px;" onclick="DarAssist.toggleMute()">${micMuted ? '🔇 افتح' : '🎙️ كتم'}</button>`}
              <button type="button" class="btn btn-sm" style="background:#DC2626;color:#FFFFFF;font-size:14px;font-weight:800;" onclick="DarAssist.endSession()">إنهاء</button>
            </div>
          </div>
        </div>
      `;
      return;
    }

    // Case 5: Admin (Bassam) in ACTIVE helper control dock
    if (role === 'helper' && status === 'active') {
      const tabLbl = window.DarApp && DarApp.getTabLabelAr ? DarApp.getTabLabelAr(momState.tab) : (momState.tab || 'الرئيسية');
      const voiceLbl = voiceStatus === 'connected'
        ? (micMuted ? '🔇 مكتوم' : '🎙️ صوت لايف')
        : voiceStatus === 'connecting' ? '⏳ ربط الصوت...' : '⚠️ بدون صوت';

      root.innerHTML = `
        <div class="assist-live-dock helper-dock">
          <div class="row-between" style="gap:6px;width:100%;">
            <div style="display:flex;align-items:center;gap:7px;min-width:0;">
              <span class="assist-live-dot"></span>
              <div style="min-width:0;">
                <div style="font-size:13px;font-weight:800;color:#FFFFFF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                  🟢 تساعد الوالدة الآن • 📍 ${DarState.esc(tabLbl)}${momState.sheetOpen ? ` (${DarState.esc(momState.sheetTitle || 'نافذة')})` : ''}
                </div>
                <div style="font-size:11px;color:#A7F3D0;font-weight:700;">
                  ${voiceLbl} • ${helperMode === 'remote' ? '⚡ اللمس يضغط عندها' : '👆 اللمس يُظهر مؤشرك فقط'}
                </div>
              </div>
            </div>
            <button type="button" class="btn btn-xs" style="background:#DC2626;color:#FFFFFF;font-weight:800;flex-shrink:0;" onclick="DarAssist.endSession()">إنهاء ✕</button>
          </div>

          <div class="assist-helper-controls">
            <button type="button" class="assist-ctrl-btn ${helperMode === 'pointer' ? 'active' : ''}" onclick="DarAssist.setHelperMode('pointer')">👆 إشارة فقط</button>
            <button type="button" class="assist-ctrl-btn ${helperMode === 'remote' ? 'active' : ''}" onclick="DarAssist.setHelperMode('remote')">⚡ اضغط عنها</button>
            ${voiceStatus === 'unavailable'
              ? `<button type="button" class="assist-ctrl-btn" onclick="DarAssist.retryVoice()">🎙️ أعد الصوت</button>`
              : `<button type="button" class="assist-ctrl-btn ${micMuted ? 'warn' : ''}" onclick="DarAssist.toggleMute()">${micMuted ? '🔇 افتح المايك' : '🎙️ كتم المايك'}</button>`}
          </div>

          <div class="assist-quick-nav">
            <span style="font-size:10.5px;color:rgba(255,255,255,0.75);white-space:nowrap;">انقلها إلى:</span>
            <button type="button" onclick="DarAssist.sendRemoteNav('tab','home')">🏠 الرئيسية</button>
            <button type="button" onclick="DarAssist.sendRemoteNav('new_mom_req')">🎙️ طلب جديد</button>
            <button type="button" onclick="DarAssist.sendRemoteNav('tab','mom')">💛 طلباتها</button>
            <button type="button" onclick="DarAssist.sendRemoteNav('tab','news')">📰 الأخبار</button>
            ${momState.sheetOpen ? `<button type="button" onclick="DarAssist.sendRemoteNav('close_sheet')">✕ أغلق النافذة</button>` : ''}
          </div>
        </div>
      `;
      return;
    }

    root.innerHTML = '';
  }

  return {
    init,
    destroy,
    isActive,
    getStatus,
    onSessionSettingUpdate,
    requestHelpFromMom,
    acceptHelpAsAdmin,
    dismissIncomingRing,
    startHelpFromAdmin,
    acceptAdminInviteAsMom,
    endSession,
    setHelperMode,
    sendRemoteNav,
    toggleMute,
    retryVoice,
    broadcastMomState
  };
})();
