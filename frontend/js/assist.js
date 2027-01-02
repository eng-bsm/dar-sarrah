/**
 * دار سَرَّة — «💛 نادِ بسام» Lag-Free Mom Screen Mirror, Element Spotlight & Two-Way Live Voice (v76)
 * - Multi-STUN + OpenRelay TURN (UDP/TCP 80 & 443) for Saudi 4G/5G/WiFi NAT traversal
 * - Visible offscreen 1x1 <audio playsinline autoplay> + synchronous iOS user-gesture audio priming
 * - Reliable Supabase Realtime subscribe wait + mom_ready -> rtc_offer -> rtc_answer handshake with auto-retry
 * - Explicit { type, sdp } serialization for Safari/WebKit compatibility
 * - Audio unlock button on BOTH Mom's dock and Bassam's dock
 */
window.DarAssist = (function () {
  const CHANNEL_NAME = 'dar-assist-live';
  const SETTING_KEY = 'جلسة_مساعدة_بسام';
  const RTC_CONFIG = {
    iceCandidatePoolSize: 4,
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun.cloudflare.com:3478' },
      {
        urls: [
          'turn:openrelay.metered.ca:80',
          'turn:openrelay.metered.ca:80?transport=tcp',
          'turn:openrelay.metered.ca:443',
          'turn:openrelay.metered.ca:443?transport=tcp',
          'turns:openrelay.metered.ca:443?transport=tcp'
        ],
        username: 'openrelayproject',
        credential: 'openrelayproject'
      }
    ]
  };
  const SILENT_WAV_DATA_URI = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

  let channel = null;
  let subscribed = false;
  let subscribeWaiters = [];

  // Session state
  let sessionId = '';
  let status = 'idle';          // 'idle' | 'ringing' | 'active'
  let role = '';                // 'mom' | 'helper' | ''
  let helperName = 'بسام';
  let momName = 'سرة';
  let helperMode = 'pointer';   // 'pointer' (guide) | 'remote' (spotlight + click)
  let momState = { tab: 'home', sheetOpen: false, sheetTitle: '' };
  let mirrorExpanded = true;
  let lastSpotlightId = '';
  let lastDockSig = '';
  let pointerHideTimer = null;
  let spotlightClearTimer = null;
  let stateSyncTimer = null;
  let ringingSession = null;

  // WebRTC Voice state
  let pc = null;
  let localStream = null;
  let remoteStream = null;
  let voiceStatus = 'off';      // 'off' | 'connecting' | 'connected' | 'unavailable'
  let micMuted = false;
  let audioNeedsUnlock = false;
  let pendingIceCandidates = [];
  let offerRetryTimer = null;
  let offerRetryCount = 0;
  let iceRestartTried = false;
  let micErrorMsg = '';

  const MIRROR_ACTIONS = [
    { id: 'voice_req', tab: 'home', icon: '🎙️', title: 'اطلبي أي شي بصوتك', desc: 'يفتح للوالدة الطلب الصوتي بخطوتين' },
    { id: 'done_req', tab: 'home', icon: '✅', title: 'وصلني الطلب', desc: 'يؤكد استلام أول طلب نشط' },
    { id: 'news_tab', tab: '', icon: '📰', title: 'تبويب: أخبار العائلة', desc: 'ينقلها لمجلة أخبار وصور العائلة' },
    { id: 'voice_msg', tab: 'news', icon: '🎤', title: 'أرسلي صوت أو صورة أو فيديو', desc: 'مشاركة صوت أو صورة أو فيديو لكل العائلة' },
    { id: 'voice_comment', tab: 'news', icon: '💬', title: 'علّقي بصوتك على الخبر', desc: 'تسجيل تعليق صوتي تحت أول صورة/خبر' },
    { id: 'home_tab', tab: '', icon: '🏠', title: 'تبويب: بيتي وطلباتي', desc: 'يرجعها لشاشة بيتها وطلباتها' }
  ];

  function isEligibleUser() {
    if (!window.DarState || !DarState.state.currentUser) return false;
    return DarState.isMomAccount() || DarState.isAdmin();
  }

  function isActive() {
    return status === 'ringing' || status === 'active';
  }

  function getStatus() {
    return { status, role, sessionId, voiceStatus, micMuted, audioNeedsUnlock, helperMode, momState };
  }

  function primeAudioElement() {
    ensureOverlayDom();
    const audioEl = document.getElementById('darAssistAudio');
    if (audioEl) {
      try {
        audioEl.muted = false;
        audioEl.volume = 1;
        if (!audioEl.srcObject) {
          audioEl.src = SILENT_WAV_DATA_URI;
          const p = audioEl.play();
          if (p && p.catch) p.catch(() => {});
        }
      } catch (e) {}
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        const ctx = new AC();
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        setTimeout(() => { try { ctx.close(); } catch (e) {} }, 250);
      }
    } catch (e) {}
  }

  function waitForSubscribed(timeoutMs = 3500) {
    if (subscribed && channel) return Promise.resolve(true);
    return new Promise((resolve) => {
      let done = false;
      const finish = (ok) => {
        if (done) return;
        done = true;
        clearTimeout(t);
        resolve(ok);
      };
      const t = setTimeout(() => finish(Boolean(subscribed)), timeoutMs);
      subscribeWaiters.push(() => finish(true));
    });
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
          const waiters = subscribeWaiters.slice();
          subscribeWaiters = [];
          waiters.forEach(fn => { try { fn(); } catch (e) {} });
          checkPersistedSession();
        }
      });
  }

  function destroy() {
    cleanupRtc();
    stopMomStateWatcher();
    clearMomSpotlight();
    status = 'idle';
    role = '';
    sessionId = '';
    ringingSession = null;
    lastDockSig = '';
    if (channel) {
      const sb = window.DarAPI && DarAPI.getSupabaseClient ? DarAPI.getSupabaseClient() : null;
      if (sb) {
        try { sb.removeChannel(channel); } catch (e) {}
      }
      channel = null;
      subscribed = false;
      subscribeWaiters = [];
    }
    renderOverlay(true);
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

    if (DarState.isAdmin() && !DarState.isMomAccount()) {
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
        text: 'اضغط «دخول» لتفتح مرآة شاشتها وتساعدها بالصوت واليد المضيئة',
        urgent: true,
        tab: 'home'
      });
    }
  }

  // ================= Mom Initiates «💛 نادِ بسام» =================
  async function requestHelpFromMom() {
    if (!DarState.isMomAccount()) {
      if (DarState.isAdmin() && DarState.state.adminPreviewMomMode) {
        DarUI.toast('👁️ وضع المعاينة: عندما تضغط الوالدة هنا يصلك تنبيه فوري وتفتح مرآة شاشتها 💛');
      }
      return;
    }
    if (!DarAPI.isSupabase()) {
      DarUI.toast('المساعدة الحية تتطلب الاتصال المباشر بالإنترنت');
      return;
    }
    // Unlock audio element synchronously inside Mom's tap gesture for iOS Safari!
    primeAudioElement();
    init();

    sessionId = 'ast_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    status = 'ringing';
    role = 'mom';
    momName = DarState.state.currentUser ? DarState.state.currentUser.name : 'سرة';
    helperName = 'بسام';
    voiceStatus = 'connecting';
    micMuted = false;
    audioNeedsUnlock = false;
    micErrorMsg = '';
    renderOverlay(true);

    // Request mic inside Mom's tap gesture + wait for realtime channel before broadcasting
    await Promise.all([
      acquireMicrophone(false),
      waitForSubscribed(3500)
    ]);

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
    if (window.DarAPI && DarAPI.sendWebPush) {
      DarAPI.sendWebPush({
        title: '💛 الوالدة تناديك الآن!',
        body: 'اضغط لفتح مرآة شاشتها ومساعدتها بالصوت واليد المضيئة',
        tab: 'home',
        targetMembers: ['بسام']
      });
    }
    if (window.DarUI && DarUI.playSound) DarUI.playSound('correct');
    renderOverlay(true);
  }

  // ================= Admin Joins Live Session =================
  async function acceptHelpAsAdmin(targetSessionId = '') {
    if (!DarState.isAdmin()) return;
    // Unlock audio element synchronously inside Bassam's tap gesture for iOS Safari!
    primeAudioElement();
    init();

    const sid = targetSessionId || (ringingSession && ringingSession.sessionId) || ('ast_' + Date.now());
    sessionId = sid;
    status = 'active';
    role = 'helper';
    helperMode = 'pointer';
    mirrorExpanded = true;
    lastSpotlightId = '';
    helperName = DarState.state.currentUser ? DarState.state.currentUser.name : 'بسام';
    momName = (ringingSession && ringingSession.momName) || 'سرة';
    ringingSession = null;
    voiceStatus = 'connecting';
    micMuted = false;
    audioNeedsUnlock = false;
    offerRetryCount = 0;
    iceRestartTried = false;
    micErrorMsg = '';
    renderOverlay(true);

    await Promise.all([
      acquireMicrophone(false),
      waitForSubscribed(3500)
    ]);

    const payload = {
      sessionId,
      status: 'active',
      helperName,
      momName,
      updatedAt: Date.now()
    };

    sendSignal('helper_joined', payload);
    saveSessionSetting(payload);
    renderOverlay(true);

    // Wait briefly for Mom's `mom_ready` reply; if Mom already replied or is slow, trigger offer cleanly
    clearTimeout(offerRetryTimer);
    offerRetryTimer = setTimeout(() => {
      if (role === 'helper' && status === 'active' && voiceStatus !== 'connected' && (!pc || pc.signalingState === 'stable')) {
        startVoiceOffer(false).catch(() => {
          voiceStatus = 'unavailable';
          renderOverlay();
        });
      }
    }, 1100);
  }

  function dismissIncomingRing() {
    ringingSession = null;
    renderOverlay(true);
  }

  // Admin can proactively start a session if Mom is online
  async function startHelpFromAdmin() {
    if (!DarState.isAdmin()) return;
    primeAudioElement();
    init();
    sessionId = 'ast_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    status = 'active';
    role = 'helper';
    helperMode = 'pointer';
    mirrorExpanded = true;
    lastSpotlightId = '';
    helperName = DarState.state.currentUser ? DarState.state.currentUser.name : 'بسام';
    voiceStatus = 'connecting';
    micMuted = false;
    audioNeedsUnlock = false;
    offerRetryCount = 0;
    iceRestartTried = false;
    micErrorMsg = '';
    renderOverlay(true);

    await Promise.all([
      acquireMicrophone(false),
      waitForSubscribed(3500)
    ]);
    sendSignal('helper_invite', { helperName });
    saveSessionSetting({ sessionId, status: 'active', helperName, updatedAt: Date.now() });
    renderOverlay(true);
    DarUI.toast('تم إرسال دعوة المساعدة المباشرة لصفحة الوالدة 💛');
  }

  async function acceptAdminInviteAsMom(sid, hName) {
    if (!DarState.isMomAccount()) return;
    primeAudioElement();
    init();
    sessionId = sid;
    status = 'active';
    role = 'mom';
    helperName = hName || 'بسام';
    voiceStatus = 'connecting';
    micMuted = false;
    audioNeedsUnlock = false;
    micErrorMsg = '';
    ringingSession = null;
    renderOverlay(true);

    await Promise.all([
      acquireMicrophone(false),
      waitForSubscribed(3500)
    ]);
    sendSignal('mom_ready', { momName: DarState.state.currentUser?.name || 'سرة' });
    startMomStateWatcher();
    broadcastMomState();
    renderOverlay(true);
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
    clearMomSpotlight();
    status = 'idle';
    role = '';
    sessionId = '';
    ringingSession = null;
    voiceStatus = 'off';
    micMuted = false;
    audioNeedsUnlock = false;
    micErrorMsg = '';
    lastSpotlightId = '';
    hideMomPointer();
    renderOverlay(true);
    if (msg && window.DarUI) DarUI.toast(msg);
  }

  // ================= Broadcast Message Router =================
  async function handleBroadcast(msg) {
    if (!msg || !msg.type) return;

    // 1) Mom -> Admin incoming help ring
    if (msg.type === 'ring' && DarState.isAdmin() && !DarState.isMomAccount()) {
      if (status === 'active' && sessionId === msg.sessionId) return;
      ringingSession = msg;
      renderOverlay(true);
      notifyAdminIncoming(msg);
      return;
    }

    // 2) Admin -> Mom proactive invite
    if (msg.type === 'helper_invite' && DarState.isMomAccount() && status === 'idle') {
      ringingSession = msg;
      if (window.DarUI && DarUI.playSound) DarUI.playSound('fanfare');
      renderOverlay(true);
      return;
    }

    // 3) Admin joined Mom's ringing session -> Mom verifies mic and sends `mom_ready`!
    if (msg.type === 'helper_joined' && DarState.isMomAccount() && (status === 'ringing' || status === 'active') && (!msg.sessionId || msg.sessionId === sessionId)) {
      status = 'active';
      role = 'mom';
      helperName = msg.helperName || 'بسام';
      voiceStatus = 'connecting';
      if (window.DarUI && DarUI.playSound) DarUI.playSound('correct');
      startMomStateWatcher();
      broadcastMomState();
      renderOverlay(true);
      if (!localStream) await acquireMicrophone(true);
      sendSignal('mom_ready', { momName: DarState.state.currentUser?.name || momName || 'سرة' });
      return;
    }

    // 4) Mom is ready -> Admin starts WebRTC Voice Offer cleanly!
    if (msg.type === 'mom_ready' && role === 'helper' && (!msg.sessionId || msg.sessionId === sessionId)) {
      clearTimeout(offerRetryTimer);
      offerRetryCount = 0;
      iceRestartTried = false;
      startVoiceOffer(false).catch(() => {
        voiceStatus = 'unavailable';
        renderOverlay();
      });
      renderOverlay();
      return;
    }

    if (sessionId && msg.sessionId && msg.sessionId !== sessionId) return;

    if (msg.type === 'end') {
      endSessionLocally(role === 'mom' ? 'انتهت جلسة المساعدة — الله يحفظكِ يا أمي 💛' : 'أنهت الوالدة جلسة المساعدة ✓');
      return;
    }

    // 5) Element-targeted Spotlight & Optional Click
    if (msg.type === 'target_assist' && role === 'mom') {
      handleTargetAssistOnMom(msg.targetId, msg.expectedTab, Boolean(msg.execute));
      return;
    }

    if (msg.type === 'remote_nav' && role === 'mom') {
      executeRemoteNavOnMom(msg.action, msg.arg);
      return;
    }

    // 6) Mom -> Helper state mirror
    if (msg.type === 'mom_state' && role === 'helper') {
      const nextTab = msg.tab || 'home';
      const nextSheetOpen = Boolean(msg.sheetOpen);
      const nextSheetTitle = String(msg.sheetTitle || '');
      if (momState.tab !== nextTab || momState.sheetOpen !== nextSheetOpen || momState.sheetTitle !== nextSheetTitle) {
        momState = { tab: nextTab, sheetOpen: nextSheetOpen, sheetTitle: nextSheetTitle };
        renderOverlay();
      }
      return;
    }

    // 7) WebRTC Voice Signaling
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
    if (localStream && localStream.getAudioTracks().some(t => t.readyState === 'live')) {
      return localStream;
    }
    if (localStream) {
      try { localStream.getTracks().forEach(t => t.stop()); } catch (e) {}
      localStream = null;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      micErrorMsg = 'المتصفح لا يدعم الميكروفون المباشر';
      if (!silentFail && window.DarUI) DarUI.toast('⚠️ المتصفح لا يدعم الميكروفون المباشر');
      return null;
    }
    try {
      localStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        },
        video: false
      });
      localStream.getAudioTracks().forEach(t => { t.enabled = !micMuted; });
      micErrorMsg = '';
      return localStream;
    } catch (e) {
      micErrorMsg = 'لم يُسمح بالميكروفون';
      if (!silentFail && window.DarUI) {
        DarUI.toast('⚠️ اسمح بصلاحية الميكروفون في المتصفح ليصل صوتك — ستبقى قادر تسمع الطرف الآخر 🔊');
      }
      return null;
    }
  }

  function attachAndPlayRemoteAudio(stream) {
    ensureOverlayDom();
    remoteStream = stream;
    const audioEl = document.getElementById('darAssistAudio');
    if (!audioEl) return;
    try {
      audioEl.removeAttribute('src');
      audioEl.srcObject = stream;
      audioEl.muted = false;
      audioEl.volume = 1;
      const p = audioEl.play();
      if (p && p.then) {
        p.then(() => {
          audioNeedsUnlock = false;
          renderOverlay();
        }).catch(() => {
          audioNeedsUnlock = true;
          renderOverlay();
        });
      }
    } catch (e) {
      audioNeedsUnlock = true;
      renderOverlay();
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

    if (localStream && localStream.getAudioTracks().length) {
      localStream.getAudioTracks().forEach(tr => pc.addTrack(tr, localStream));
    } else if (pc.addTransceiver) {
      // Even if local mic permission was denied, still receive the other party's audio!
      try { pc.addTransceiver('audio', { direction: 'recvonly' }); } catch (e) {}
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        const cand = ev.candidate.toJSON ? ev.candidate.toJSON() : {
          candidate: ev.candidate.candidate,
          sdpMid: ev.candidate.sdpMid,
          sdpMLineIndex: ev.candidate.sdpMLineIndex
        };
        sendSignal('rtc_ice', { candidate: cand });
      }
    };

    pc.ontrack = (ev) => {
      const stream = (ev.streams && ev.streams[0]) || new MediaStream([ev.track]);
      if (ev.track) ev.track.enabled = true;
      attachAndPlayRemoteAudio(stream);
      voiceStatus = 'connected';
      clearTimeout(offerRetryTimer);
      renderOverlay();
    };

    const handleStateCheck = () => {
      if (!pc) return;
      const cs = pc.connectionState || '';
      const ics = pc.iceConnectionState || '';
      if (cs === 'connected' || ics === 'connected' || ics === 'completed') {
        voiceStatus = 'connected';
        iceRestartTried = false;
        clearTimeout(offerRetryTimer);
        renderOverlay();
      } else if (cs === 'failed' || ics === 'failed') {
        if (role === 'helper' && !iceRestartTried && status === 'active') {
          iceRestartTried = true;
          voiceStatus = 'connecting';
          renderOverlay();
          startVoiceOffer(true).catch(() => {
            voiceStatus = 'unavailable';
            renderOverlay();
          });
        } else {
          voiceStatus = 'unavailable';
          renderOverlay();
        }
      } else if (cs === 'disconnected' || ics === 'disconnected') {
        setTimeout(() => {
          if (!pc) return;
          if ((pc.connectionState === 'disconnected' || pc.iceConnectionState === 'disconnected') && status === 'active') {
            if (role === 'helper' && !iceRestartTried) {
              iceRestartTried = true;
              startVoiceOffer(true).catch(() => {});
            } else {
              voiceStatus = 'unavailable';
              renderOverlay();
            }
          }
        }, 3500);
      }
    };

    pc.onconnectionstatechange = handleStateCheck;
    pc.oniceconnectionstatechange = handleStateCheck;

    return pc;
  }

  async function startVoiceOffer(iceRestart = false) {
    await waitForSubscribed(2500);
    if (!localStream) await acquireMicrophone(true);
    const peer = createPeerConnection();
    if (!peer) return;
    voiceStatus = 'connecting';
    renderOverlay();
    const offer = await peer.createOffer({ offerToReceiveAudio: true, iceRestart: Boolean(iceRestart) });
    await peer.setLocalDescription(offer);
    // Explicit plain object for iOS Safari / WebKit serialization compatibility
    sendSignal('rtc_offer', { sdp: { type: offer.type, sdp: offer.sdp } });

    clearTimeout(offerRetryTimer);
    offerRetryTimer = setTimeout(() => {
      if (role === 'helper' && status === 'active' && voiceStatus !== 'connected' && offerRetryCount < 2) {
        offerRetryCount++;
        startVoiceOffer(true).catch(() => {});
      }
    }, 4000);
  }

  async function handleVoiceOffer(sdp) {
    try {
      await waitForSubscribed(2500);
      if (!localStream) await acquireMicrophone(true);
      const peer = createPeerConnection();
      if (!peer) return;
      voiceStatus = 'connecting';
      renderOverlay();
      const desc = typeof sdp === 'object' ? { type: sdp.type || 'offer', sdp: sdp.sdp } : sdp;
      await peer.setRemoteDescription(new RTCSessionDescription(desc));
      await flushPendingIce();
      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);
      sendSignal('rtc_answer', { sdp: { type: answer.type, sdp: answer.sdp } });
    } catch (e) {
      voiceStatus = 'unavailable';
      renderOverlay();
    }
  }

  async function handleVoiceAnswer(sdp) {
    if (!pc) return;
    try {
      clearTimeout(offerRetryTimer);
      const desc = typeof sdp === 'object' ? { type: sdp.type || 'answer', sdp: sdp.sdp } : sdp;
      if (pc.signalingState === 'have-local-offer') {
        await pc.setRemoteDescription(new RTCSessionDescription(desc));
        await flushPendingIce();
      }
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

  function unlockAudioPlayback() {
    primeAudioElement();
    const audioEl = document.getElementById('darAssistAudio');
    if (audioEl && remoteStream) {
      audioEl.removeAttribute('src');
      audioEl.srcObject = remoteStream;
      audioEl.muted = false;
      audioEl.volume = 1;
      audioEl.play().then(() => {
        audioNeedsUnlock = false;
        DarUI.toast(role === 'mom' ? '🔊 تم فتح صوت بسّام بوضوح يا أمي 💛' : '🔊 تم فتح صوت الوالدة بوضوح 💛');
        renderOverlay(true);
      }).catch(() => {
        retryVoice();
      });
    } else {
      retryVoice();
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
    primeAudioElement();
    voiceStatus = 'connecting';
    offerRetryCount = 0;
    iceRestartTried = false;
    renderOverlay(true);
    await acquireMicrophone(false);
    await waitForSubscribed(2500);
    if (role === 'helper') {
      await startVoiceOffer(true).catch(() => { voiceStatus = 'unavailable'; });
    } else if (role === 'mom') {
      sendSignal('mom_ready', { momName });
    }
    renderOverlay(true);
  }

  function cleanupPeerOnly() {
    clearTimeout(offerRetryTimer);
    offerRetryTimer = null;
    pendingIceCandidates = [];
    if (pc) {
      try {
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.onconnectionstatechange = null;
        pc.oniceconnectionstatechange = null;
        pc.close();
      } catch (e) {}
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
    if (audioEl) {
      try {
        audioEl.pause();
        audioEl.srcObject = null;
        audioEl.removeAttribute('src');
      } catch (e) {}
    }
  }

  // ================= Mom Element Spotlight & Glowing Hand =================
  function clearMomSpotlight() {
    clearTimeout(spotlightClearTimer);
    document.querySelectorAll('.mom-assist-spotlight').forEach(el => {
      el.classList.remove('mom-assist-spotlight');
    });
  }

  function findMomTargetElement(targetId) {
    if (!targetId) return null;
    if (targetId === 'mom_rec_btn') return document.getElementById('momVoiceRecBtn');
    if (targetId === 'mom_submit_btn') return document.getElementById('momVoiceSubmitBtn');
    // Prefer visible element matching data-mom-assist
    const matches = Array.from(document.querySelectorAll(`[data-mom-assist="${targetId}"]`));
    return matches.find(el => el.offsetParent !== null) || matches[0] || null;
  }

  function positionPointerOnElement(el) {
    const ptr = document.getElementById('darAssistPointer');
    if (!ptr || !el) return;
    const rect = el.getBoundingClientRect();
    const cx = Math.max(80, Math.min(window.innerWidth - 80, rect.left + rect.width / 2));
    const cy = Math.max(76, Math.min(window.innerHeight - 54, rect.top - 12));
    ptr.style.left = cx + 'px';
    ptr.style.top = cy + 'px';
    ptr.classList.remove('hidden');
    ptr.classList.add('visible');

    spawnRippleAtPx(rect.left + rect.width / 2, rect.top + rect.height / 2);
    if (window.DarUI && DarUI.playSound) DarUI.playSound('point');

    clearTimeout(pointerHideTimer);
    pointerHideTimer = setTimeout(() => {
      hideMomPointer();
      clearMomSpotlight();
    }, 8500);
  }

  function hideMomPointer() {
    const ptr = document.getElementById('darAssistPointer');
    if (ptr) {
      ptr.classList.remove('visible');
      ptr.classList.add('hidden');
    }
  }

  function spawnRippleAtPx(x, y) {
    const r = document.createElement('div');
    r.className = 'assist-tap-ripple';
    r.style.left = Math.round(x) + 'px';
    r.style.top = Math.round(y) + 'px';
    document.body.appendChild(r);
    setTimeout(() => r.remove(), 850);
  }

  function handleTargetAssistOnMom(targetId, expectedTab, executeClick) {
    // 1) If target lives on another tab and no sheet is open, switch Mom smoothly first
    if (expectedTab && DarState.state.activeTab !== expectedTab && window.DarApp && DarApp.switchTab) {
      if (window.DarUI && DarUI.closeSheet) DarUI.closeSheet();
      DarApp.switchTab(expectedTab);
    }

    setTimeout(() => {
      const target = findMomTargetElement(targetId);
      if (!target) {
        if (window.DarUI) DarUI.toast(`💛 ${helperName} يشير لكِ على الشاشة الآن`);
        return;
      }

      clearMomSpotlight();
      try { target.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}

      setTimeout(() => {
        target.classList.add('mom-assist-spotlight');
        positionPointerOnElement(target);

        clearTimeout(spotlightClearTimer);
        spotlightClearTimer = setTimeout(() => {
          target.classList.remove('mom-assist-spotlight');
        }, 8000);

        if (executeClick) {
          // Show glowing hand for 600ms BEFORE clicking so Mom sees exactly what Bassam pressed!
          setTimeout(() => {
            try {
              target.click();
              if (target.focus) target.focus();
            } catch (e) {}
            setTimeout(broadcastMomState, 260);
          }, 600);
        }
      }, 240);
    }, expectedTab && DarState.state.activeTab !== expectedTab ? 180 : 20);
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
    setTimeout(broadcastMomState, 250);
  }

  function broadcastMomState() {
    if (role !== 'mom' || status !== 'active') return;
    const sheet = document.getElementById('bottomSheetBackdrop');
    const sheetOpen = Boolean(sheet && sheet.classList.contains('open'));
    const sheetTitle = sheetOpen ? (document.getElementById('sheetTitle')?.textContent || '') : '';
    sendSignal('mom_state', {
      tab: DarState.state.activeTab || 'home',
      sheetOpen,
      sheetTitle
    });
  }

  function startMomStateWatcher() {
    stopMomStateWatcher();
    stateSyncTimer = setInterval(broadcastMomState, 3500);
  }

  function stopMomStateWatcher() {
    if (stateSyncTimer) { clearInterval(stateSyncTimer); stateSyncTimer = null; }
  }

  // ================= Helper Mirror Controls =================
  function setHelperMode(mode) {
    helperMode = mode === 'remote' ? 'remote' : 'pointer';
    renderOverlay(true);
    DarUI.toast(helperMode === 'remote'
      ? '⚡ وضع الضغط: تطلع يدك المضيئة على الزر عند أمك ثم ينضغط عنها'
      : '👆 وضع الإشارة: يضيء الزر بالذهبي وتطلع يد «👆 بسام يقول: اضغطي هنا»');
  }

  function toggleMirrorExpand() {
    mirrorExpanded = !mirrorExpanded;
    renderOverlay(true);
  }

  function sendTargetAssist(targetId, expectedTab = '') {
    if (role !== 'helper' || status !== 'active') return;
    lastSpotlightId = targetId;
    sendSignal('target_assist', {
      targetId,
      expectedTab,
      execute: helperMode === 'remote',
      helperName
    });
    if (window.DarUI && DarUI.playSound) DarUI.playSound('point');
    DarUI.toast(helperMode === 'remote'
      ? '⚡ أضاء الزر عند الوالدة وتم الضغط عنه ✓'
      : '👆 أضاء الزر بالذهبي عند الوالدة مع يد «اضغطي هنا» ✓');
    renderOverlay(true);
  }

  function sendRemoteNav(action, arg = '') {
    if (role !== 'helper' || status !== 'active') return;
    sendSignal('remote_nav', { action, arg });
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
      ptr.innerHTML = `<span class="assist-pointer-hand">👆</span><span class="assist-pointer-lbl">بسام يقول: اضغطي هنا</span>`;
      document.body.appendChild(ptr);
    }
    if (!document.getElementById('darAssistAudio')) {
      const aud = document.createElement('audio');
      aud.id = 'darAssistAudio';
      aud.autoplay = true;
      aud.playsInline = true;
      aud.muted = false;
      aud.volume = 1;
      aud.setAttribute('autoplay', '');
      aud.setAttribute('playsinline', '');
      aud.setAttribute('webkit-playsinline', '');
      // IMPORTANT: NEVER use display:none (.hidden) — iOS Safari blocks WebRTC audio on display:none elements!
      aud.style.cssText = 'position:fixed;bottom:0;left:0;width:1px;height:1px;opacity:0.001;pointer-events:none;z-index:-1;';
      document.body.appendChild(aud);
    }
  }

  function computeDockSignature() {
    return [
      status,
      role,
      voiceStatus,
      micMuted ? '1' : '0',
      audioNeedsUnlock ? '1' : '0',
      micErrorMsg,
      helperMode,
      mirrorExpanded ? '1' : '0',
      lastSpotlightId,
      momState.tab,
      momState.sheetOpen ? '1' : '0',
      momState.sheetTitle,
      ringingSession ? ringingSession.sessionId : ''
    ].join('|');
  }

  function renderOverlay(force = false) {
    ensureOverlayDom();
    const root = document.getElementById('darAssistBar');
    if (!root) return;

    const sig = computeDockSignature();
    if (!force && sig === lastDockSig) return;
    lastDockSig = sig;

    const ptrLbl = document.querySelector('#darAssistPointer .assist-pointer-lbl');
    if (ptrLbl) ptrLbl.textContent = `${helperName || 'بسام'} يقول: اضغطي هنا`;

    // Case 1: Admin sees incoming call from Mom!
    if (DarState.isAdmin() && !DarState.isMomAccount() && status === 'idle' && ringingSession) {
      root.innerHTML = `
        <div class="assist-incoming-card">
          <div style="display:flex;align-items:center;gap:10px;">
            <div class="assist-ring-icon">💛</div>
            <div style="flex:1;min-width:0;">
              <div style="font-size:15px;font-weight:800;color:#FFFFFF;">أمنا الغالية ${DarState.esc(ringingSession.momName || 'سرة')} تناديك للمساعدة!</div>
              <div style="font-size:12px;color:rgba(255,255,255,0.9);margin-top:2px;">ادخل الآن لتفتح مرآة شاشتها وتساعدها بالصوت واليد المضيئة 👆</div>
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
          <div style="font-size:19px;font-weight:800;color:#FFFFFF;text-align:center;">
            💛 ${DarState.esc(ringingSession.helperName || 'بسام')} يبغى يساعدكِ على الشاشة الآن
          </div>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-block" style="background:#00FF86;color:#001233;font-size:18px;font-weight:800;padding:14px;" onclick="DarAssist.acceptAdminInviteAsMom('${DarState.esc(ringingSession.sessionId)}','${DarState.esc(ringingSession.helperName || 'بسام')}')">
              ✅ موافقة — ادخل يا بسام
            </button>
            <button type="button" class="btn" style="background:rgba(255,255,255,0.2);color:#FFFFFF;font-size:16px;" onclick="DarAssist.dismissIncomingRing()">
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
                <div style="font-size:17px;font-weight:800;color:#FFFFFF;">📞 جاري مناداة بسام يا أمي...</div>
                <div style="font-size:13.5px;color:rgba(255,255,255,0.9);">ثواني ويدخل معكِ على الشاشة 💛</div>
              </div>
            </div>
            <button type="button" class="btn btn-danger-soft btn-sm" style="font-size:15px;font-weight:800;" onclick="DarAssist.endSession()">إلغاء</button>
          </div>
        </div>
      `;
      return;
    }

    // Case 4: Mom in ACTIVE live session with Bassam
    if (role === 'mom' && status === 'active') {
      const voiceBadge = audioNeedsUnlock
        ? '🔊 اضغطي الزر الأصفر لسماع صوت بسام'
        : voiceStatus === 'connected'
          ? (micMuted ? '🔇 المايك مكتوم' : (micErrorMsg ? '🔊 تسمعين بسام الآن (المايك مغلق)' : '🎙️ الصوت شغّال — انظري للمربع الذهبي 👆'))
          : voiceStatus === 'connecting'
            ? '⏳ جاري ربط الصوت المباشر...'
            : '⚠️ تعذر ربط الصوت — اضغطي الزر الأصفر';

      root.innerHTML = `
        <div class="assist-live-dock mom-dock active">
          <div class="row-between" style="gap:8px;width:100%;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:8px;">
              <span class="assist-live-dot"></span>
              <div>
                <div style="font-size:17px;font-weight:800;color:#FFFFFF;">🟢 ${DarState.esc(helperName)} معكِ الآن 💛</div>
                <div style="font-size:13px;color:${audioNeedsUnlock ? '#FDE047' : '#A7F3D0'};font-weight:700;">${voiceBadge}</div>
              </div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="btn btn-sm" style="background:${audioNeedsUnlock ? '#FACC15' : '#F59E0B'};color:#001233;font-size:14.5px;font-weight:800;${audioNeedsUnlock ? 'box-shadow:0 0 0 3px rgba(250,204,21,0.45);' : ''}" onclick="DarAssist.unlockAudioPlayback()">
                ${voiceStatus === 'unavailable' ? '🔄 أعيدي الصوت' : '🔊 افتحي الصوت'}
              </button>
              <button type="button" class="btn btn-sm" style="background:#DC2626;color:#FFFFFF;font-size:14px;font-weight:800;" onclick="DarAssist.endSession()">إنهاء</button>
            </div>
          </div>
        </div>
      `;
      return;
    }

    // Case 5: Admin (Bassam) in ACTIVE Mom Screen Mirror Dock (Zero lag!)
    if (role === 'helper' && status === 'active') {
      const tabLbl = momState.tab === 'news' ? '📰 أخبار العائلة' : '🏠 بيتي وطلباتي';
      const voiceLbl = audioNeedsUnlock
        ? '🔊 اضغط «افتح الصوت» لسماع الوالدة'
        : voiceStatus === 'connected'
          ? (micMuted ? '🔇 المايك مكتوم' : (micErrorMsg ? '🔊 تسمع الوالدة (اسمح بالمايك للتحدث)' : '🎙️ صوت مباشر شغّال'))
          : voiceStatus === 'connecting'
            ? '⏳ جاري ربط الصوت المباشر...'
            : '⚠️ الصوت غير متصل — اضغط أعد الصوت';

      root.innerHTML = `
        <div class="assist-live-dock helper-dock">
          <div class="row-between" style="gap:6px;width:100%;">
            <div style="display:flex;align-items:center;gap:7px;min-width:0;">
              <span class="assist-live-dot"></span>
              <div style="min-width:0;">
                <div style="font-size:13px;font-weight:800;color:#FFFFFF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                  🟢 مرآة شاشة الوالدة • ${DarState.esc(tabLbl)}
                </div>
                <div style="font-size:11px;color:${audioNeedsUnlock ? '#FDE047' : '#A7F3D0'};font-weight:700;">
                  ${voiceLbl}${momState.sheetOpen ? ` • نافذة مفتوحة: ${DarState.esc(momState.sheetTitle || 'تسجيل')}` : ''}
                </div>
              </div>
            </div>
            <div style="display:flex;gap:5px;flex-shrink:0;">
              <button type="button" class="btn btn-xs" style="background:rgba(255,255,255,0.16);color:#FFFFFF;font-weight:800;" onclick="DarAssist.toggleMirrorExpand()">
                ${mirrorExpanded ? 'تصغير ▴' : 'الأزرار ▾'}
              </button>
              <button type="button" class="btn btn-xs" style="background:#DC2626;color:#FFFFFF;font-weight:800;" onclick="DarAssist.endSession()">إنهاء ✕</button>
            </div>
          </div>

          <div class="assist-helper-controls">
            <button type="button" class="assist-ctrl-btn ${helperMode === 'pointer' ? 'active' : ''}" onclick="DarAssist.setHelperMode('pointer')">👆 أشر لها فقط</button>
            <button type="button" class="assist-ctrl-btn ${helperMode === 'remote' ? 'active' : ''}" onclick="DarAssist.setHelperMode('remote')">⚡ أشر واضغط عنها</button>
            ${audioNeedsUnlock
              ? `<button type="button" class="assist-ctrl-btn" style="background:#FACC15;color:#001233;border-color:#FDE047;" onclick="DarAssist.unlockAudioPlayback()">🔊 افتح الصوت</button>`
              : voiceStatus === 'unavailable'
                ? `<button type="button" class="assist-ctrl-btn" style="background:#F59E0B;color:#001233;" onclick="DarAssist.retryVoice()">🔄 أعد الصوت</button>`
                : `<button type="button" class="assist-ctrl-btn ${micMuted ? 'warn' : ''}" onclick="DarAssist.toggleMute()">${micMuted ? '🔇 افتح المايك' : '🎙️ كتم المايك'}</button>`}
            ${voiceStatus === 'connected' && !audioNeedsUnlock
              ? `<button type="button" class="assist-ctrl-btn" onclick="DarAssist.unlockAudioPlayback()" title="تفعيل مكبر الصوت">🔊 السماعة</button>`
              : ''}
          </div>

          ${mirrorExpanded ? `
            <div class="assist-mirror-panel">
              ${momState.sheetOpen ? `
                <div class="assist-mirror-sheet-row">
                  <button type="button" class="assist-mirror-btn highlight" onclick="DarAssist.sendTargetAssist('mom_rec_btn','')">
                    <span>🎙️ زر التسجيل الصوتي</span>
                    <span class="assist-mirror-act">${helperMode === 'remote' ? '⚡ اضغط' : '👆 أشر'}</span>
                  </button>
                  <button type="button" class="assist-mirror-btn highlight" onclick="DarAssist.sendTargetAssist('mom_submit_btn','')">
                    <span>✅ زر الإرسال الأخضر</span>
                    <span class="assist-mirror-act">${helperMode === 'remote' ? '⚡ اضغط' : '👆 أشر'}</span>
                  </button>
                  <button type="button" class="assist-mirror-btn" onclick="DarAssist.sendRemoteNav('close_sheet')">
                    <span>✕ إغلاق النافذة المفتوحة</span>
                    <span class="assist-mirror-act">إغلاق</span>
                  </button>
                </div>
              ` : ''}

              <div class="assist-mirror-list">
                ${MIRROR_ACTIONS.map(b => `
                  <button type="button" class="assist-mirror-btn ${lastSpotlightId === b.id ? 'active' : ''}" onclick="DarAssist.sendTargetAssist('${b.id}','${b.tab}')">
                    <span class="assist-mirror-ico">${b.icon}</span>
                    <span style="flex:1;min-width:0;text-align:right;">
                      <strong>${b.title}</strong>
                      <small>${b.desc}</small>
                    </span>
                    <span class="assist-mirror-act">${helperMode === 'remote' ? '⚡ اضغط' : '👆 أشر'}</span>
                  </button>
                `).join('')}
              </div>
            </div>
          ` : ''}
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
    toggleMirrorExpand,
    sendTargetAssist,
    sendRemoteNav,
    unlockAudioPlayback,
    toggleMute,
    retryVoice,
    broadcastMomState
  };
})();
