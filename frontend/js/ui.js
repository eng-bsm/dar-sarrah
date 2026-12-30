/**
 * دار سَرَّة — UI Helpers (Bottom Sheets, Toast, Audio, Confetti, Speech, WhatsApp)
 */
window.DarUI = (function () {
  let toastTimer = null;
  let activeRecognition = null;

  function toast(msg) {
    const el = document.getElementById('toast');
    const txt = document.getElementById('toastMsg');
    if (!el || !txt) return;
    const text = String(msg || '');
    const isErr = /غير صحيح|تعذر|خطأ|فشل|مطلوب|يرجى|أكمل|لا تفتح|🔒|مخصص/.test(text);
    el.classList.toggle('toast-error', isErr);
    txt.textContent = text;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
  }

  function openSheet({ title, subtitle = '', html = '', locked = false, force = false }) {
    const backdrop = document.getElementById('bottomSheetBackdrop');
    const titleEl = document.getElementById('sheetTitle');
    const subEl = document.getElementById('sheetSubtitle');
    const bodyEl = document.getElementById('sheetBody');
    const closeBtn = document.getElementById('sheetCloseBtn');
    if (!backdrop) return;

    if (!force && !locked && backdrop.classList.contains('open') && document.getElementById('mandatoryMajlisMarker')) {
      toast('اختر مجلسك أولاً في ثانيتين للمتابعة 🌿');
      return;
    }

    titleEl.textContent = title || '';
    if (subtitle) {
      subEl.textContent = subtitle;
      subEl.classList.remove('hidden');
    } else {
      subEl.classList.add('hidden');
    }
    if (closeBtn) closeBtn.classList.toggle('hidden', Boolean(locked));
    bodyEl.innerHTML = html;
    backdrop.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function closeSheet(force = false) {
    const backdrop = document.getElementById('bottomSheetBackdrop');
    if (!backdrop) return;
    if (!force && document.getElementById('mandatoryMajlisMarker')) {
      toast('اختر مجلسك أولاً في ثانيتين للمتابعة 🌿');
      return;
    }
    const closeBtn = document.getElementById('sheetCloseBtn');
    if (closeBtn) closeBtn.classList.remove('hidden');
    backdrop.classList.remove('open');
    document.body.style.overflow = '';
    if (window.DarViews && DarViews.DarHub && DarViews.DarHub.stopInlineRecorder) {
      DarViews.DarHub.stopInlineRecorder(true);
    }
    resetAudioRecorder();
    stopSpeech();
    if (window.DarApp && DarApp.onSheetClosed) DarApp.onSheetClosed();
  }

  function onBackdropClick(e) {
    if (e.target && e.target.id === 'bottomSheetBackdrop') {
      closeSheet(false);
    }
  }

  function copy(text, label = 'تم النسخ') {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => toast(label)).catch(() => fallbackCopy(text, label));
    } else {
      fallbackCopy(text, label);
    }
  }

  function fallbackCopy(text, label) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); toast(label); } catch (e) {}
    document.body.removeChild(ta);
  }

  function normalizeSaudiPhone(phone) {
    const digits = String(phone || '').replace(/[^\d]/g, '');
    if (!digits) return '';
    if (digits.startsWith('966')) return digits;
    if (digits.startsWith('05') && digits.length === 10) return '966' + digits.slice(1);
    if (digits.startsWith('5') && digits.length === 9) return '966' + digits;
    return digits;
  }

  function openWhatsappShare(message) {
    const url = 'https://wa.me/?text=' + encodeURIComponent(message);
    window.open(url, '_blank', 'noopener');
  }

  function openWhatsappReminder(memberName, phone, qattaTitle, amount) {
    const cleanPhone = normalizeSaudiPhone(phone);
    const msg = `حياك الله يا ${memberName} 🌿\nتذكير لطيف بقطة «${qattaTitle}» في دار سَرَّة\nالمبلغ: ${amount} ريال\nادخل المنصة لرفع الإيصال:\n${window.DAR_CONFIG.APP_URL}`;
    const url = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank', 'noopener');
  }

  function playTone(freq, duration, type = 'sine', volume = 0.08) {
    if (DarState.state.soundMuted) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(volume, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch (e) {}
  }

  function playSound(kind) {
    if (DarState.state.soundMuted) return;
    if (kind === 'point') playTone(740, 0.11, 'triangle', 0.08);
    else if (kind === 'correct') { playTone(587, 0.1, 'sine', 0.09); setTimeout(() => playTone(880, 0.18, 'sine', 0.09), 90); }
    else if (kind === 'wrong') playTone(210, 0.2, 'sawtooth', 0.06);
    else if (kind === 'fanfare') {
      [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => playTone(f, 0.16, 'triangle', 0.08), i * 85));
    }
  }

  function celebrate() {
    playSound('fanfare');
    const colors = ['#C69B46', '#0E223A', '#15804D', '#DCB96B', '#D92D4A'];
    for (let i = 0; i < 28; i++) {
      const dot = document.createElement('span');
      dot.style.cssText = `
        position:fixed;top:-12px;left:${Math.random() * 100}vw;width:${6 + Math.random() * 6}px;height:${6 + Math.random() * 6}px;
        background:${colors[i % colors.length]};border-radius:${Math.random() > 0.5 ? '50%' : '2px'};
        z-index:200;pointer-events:none;transition:transform ${1.1 + Math.random() * 0.9}s cubic-bezier(0.2,0.7,0.3,1), opacity 1.6s ease;
      `;
      document.body.appendChild(dot);
      requestAnimationFrame(() => {
        dot.style.transform = `translateY(${75 + Math.random() * 25}vh) translateX(${(Math.random() - 0.5) * 140}px) rotate(${Math.random() * 540}deg)`;
        dot.style.opacity = '0';
      });
      setTimeout(() => dot.remove(), 2200);
    }
  }

  let speechWatchdog = null;
  let speechBtnRef = null;

  function stopSpeech() {
    clearTimeout(speechWatchdog);
    speechWatchdog = null;
    if (activeRecognition) {
      try { activeRecognition.onend = null; activeRecognition.onerror = null; activeRecognition.stop(); } catch (e) {}
      activeRecognition = null;
    }
    if (speechBtnRef) {
      speechBtnRef.classList.remove('mic-pulse');
      speechBtnRef = null;
    }
  }

  function isIosStandalonePwa() {
    const ua = navigator.userAgent || '';
    const isIos = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const standalone = Boolean(window.navigator.standalone) || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
    return isIos && standalone;
  }

  function toggleSpeech(inputId, btnId) {
    const btn = document.getElementById(btnId);
    const input = document.getElementById(inputId);
    if (!input) return;

    // Apple iOS Standalone PWAs expose webkitSpeechRecognition but silently hang without firing events!
    // Focus the input so iOS opens the native keyboard with its built-in Apple Dictation mic (🎙️) instead.
    if (isIosStandalonePwa()) {
      stopSpeech();
      input.focus();
      const hintEl = document.getElementById('momDictateHint');
      if (hintEl) hintEl.classList.remove('hidden');
      toast('🎙️ اضغطي علامة المايك أسفل يمين الكيبورد وتكلمي ليكتب كلامكِ فوراً!');
      return;
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      input.focus();
      toast('استخدمي مايك الكيبورد أسفل الشاشة للإملاء الصوتي 🎙️');
      return;
    }

    if (activeRecognition) {
      stopSpeech();
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'ar-SA';
      rec.interimResults = true;
      rec.continuous = false;
      activeRecognition = rec;
      speechBtnRef = btn;
      const base = input.value ? input.value.trim() + ' ' : '';
      let gotAnyResult = false;
      if (btn) btn.classList.add('mic-pulse');
      toast('تكلمي الآن...');

      // Safety watchdog: never allow the mic button to stay stuck red if browser stalls
      clearTimeout(speechWatchdog);
      speechWatchdog = setTimeout(() => {
        if (!gotAnyResult && activeRecognition === rec) {
          stopSpeech();
          input.focus();
          const hintEl = document.getElementById('momDictateHint');
          if (hintEl) hintEl.classList.remove('hidden');
          toast('🎙️ اضغطي مايك الكيبورد أسفل الشاشة للكتابة بالصوت أو استخدمي الزر الأزرق للتسجيل');
        }
      }, 6500);

      rec.onresult = (ev) => {
        gotAnyResult = true;
        clearTimeout(speechWatchdog);
        let interim = '';
        let finalStr = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const piece = ev.results[i][0].transcript;
          if (ev.results[i].isFinal) finalStr += piece;
          else interim += piece;
        }
        input.value = (base + finalStr + interim).trim();
      };
      rec.onerror = () => {
        stopSpeech();
        input.focus();
        toast('استخدمي مايك الكيبورد أسفل الشاشة أو الزر الأزرق للتسجيل الصوتي 🎙️');
      };
      rec.onend = () => {
        stopSpeech();
      };
      rec.start();
    } catch (e) {
      stopSpeech();
      input.focus();
      toast('استخدمي مايك الكيبورد أسفل الشاشة للكتابة بالصوت 🎙️');
    }
  }

  // ================= iOS-Safari-Safe Voice Note Recorder =================
  let audioRec = null;
  let audioStream = null;
  let audioChunks = [];
  let audioFile = null;
  let audioObjectUrl = '';
  let audioTimer = null;
  let audioSeconds = 0;
  let audioIsRecording = false;
  let audioOnUpdate = null;

  function pickBestAudioMime() {
    if (typeof MediaRecorder === 'undefined') return '';
    const candidates = [
      'audio/mp4',
      'audio/aac',
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/ogg;codecs=opus'
    ];
    for (const mime of candidates) {
      try {
        if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(mime)) return mime;
      } catch (e) {}
    }
    return '';
  }

  function stopAudioTracks() {
    if (audioTimer) { clearInterval(audioTimer); audioTimer = null; }
    if (audioStream) {
      try { audioStream.getTracks().forEach(t => t.stop()); } catch (e) {}
      audioStream = null;
    }
  }

  function resetAudioRecorder() {
    audioIsRecording = false;
    if (audioRec && audioRec.state !== 'inactive') {
      try { audioRec.onstop = null; audioRec.stop(); } catch (e) {}
    }
    audioRec = null;
    stopAudioTracks();
    audioChunks = [];
    audioFile = null;
    audioSeconds = 0;
    if (audioObjectUrl) {
      try { URL.revokeObjectURL(audioObjectUrl); } catch (e) {}
      audioObjectUrl = '';
    }
    audioOnUpdate = null;
  }

  function getRecordedAudio() {
    return {
      isRecording: audioIsRecording,
      file: audioFile,
      url: audioObjectUrl,
      seconds: audioSeconds
    };
  }

  async function toggleAudioRecorder(onUpdate) {
    if (typeof onUpdate === 'function') audioOnUpdate = onUpdate;

    // Stop if currently recording
    if (audioIsRecording && audioRec && audioRec.state !== 'inactive') {
      audioIsRecording = false;
      if (audioTimer) { clearInterval(audioTimer); audioTimer = null; }
      try { audioRec.stop(); } catch (e) {}
      if (audioOnUpdate) audioOnUpdate(getRecordedAudio());
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      toast('تعذر فتح التسجيل الصوتي في هذا المتصفح — يمكنك الكتابة بالأسفل');
      return;
    }

    // Clear previous take cleanly
    if (audioObjectUrl) {
      try { URL.revokeObjectURL(audioObjectUrl); } catch (e) {}
      audioObjectUrl = '';
    }
    audioFile = null;
    audioChunks = [];
    audioSeconds = 0;

    try {
      audioStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false
      });
    } catch (e) {
      toast('يرجى السماح بالميكروفون لتسجيل صوتك 🎙️');
      return;
    }

    const mime = pickBestAudioMime();
    try {
      audioRec = mime ? new MediaRecorder(audioStream, { mimeType: mime }) : new MediaRecorder(audioStream);
    } catch (e) {
      audioRec = new MediaRecorder(audioStream);
    }

    audioRec.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) audioChunks.push(ev.data);
    };

    audioRec.onstop = () => {
      stopAudioTracks();
      audioIsRecording = false;
      const finalMime = (audioRec && audioRec.mimeType) || mime || 'audio/mp4';
      const ext = finalMime.includes('webm') ? 'webm' : finalMime.includes('ogg') ? 'ogg' : 'm4a';
      const blob = new Blob(audioChunks, { type: finalMime });
      if (blob.size > 0) {
        audioFile = new File([blob], `voice_${Date.now()}.${ext}`, { type: finalMime });
        audioObjectUrl = URL.createObjectURL(blob);
        playSound('correct');
      }
      if (audioOnUpdate) audioOnUpdate(getRecordedAudio());
    };

    audioIsRecording = true;
    audioRec.start(250);
    playSound('point');
    if (audioOnUpdate) audioOnUpdate(getRecordedAudio());

    audioTimer = setInterval(() => {
      audioSeconds++;
      if (audioSeconds >= 180) {
        toggleAudioRecorder(audioOnUpdate);
        return;
      }
      if (audioOnUpdate) audioOnUpdate(getRecordedAudio());
    }, 1000);
  }

  function openPhotoLightbox(url, caption = '') {
    if (!url) return;
    closePhotoLightbox();
    const wrap = document.createElement('div');
    wrap.id = 'darPhotoLightbox';
    wrap.className = 'dar-lightbox';
    wrap.onclick = e => { if (e.target === wrap) closePhotoLightbox(); };

    const top = document.createElement('div');
    top.className = 'dar-lightbox-top';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'dar-lightbox-close';
    closeBtn.textContent = '✕ إغلاق';
    closeBtn.onclick = closePhotoLightbox;
    top.appendChild(closeBtn);
    wrap.appendChild(top);

    const img = document.createElement('img');
    img.className = 'dar-lightbox-img';
    img.src = url;
    img.alt = caption || '';
    wrap.appendChild(img);

    if (caption) {
      const cap = document.createElement('div');
      cap.className = 'dar-lightbox-cap';
      cap.textContent = caption;
      wrap.appendChild(cap);
    }

    document.body.appendChild(wrap);
    document.body.style.overflow = 'hidden';
  }

  function closePhotoLightbox() {
    const el = document.getElementById('darPhotoLightbox');
    if (el) el.remove();
    const sheetOpen = document.getElementById('bottomSheetBackdrop')?.classList.contains('open');
    if (!sheetOpen) document.body.style.overflow = '';
  }

  return {
    toast,
    openSheet,
    closeSheet,
    onBackdropClick,
    openPhotoLightbox,
    closePhotoLightbox,
    copy,
    openWhatsappShare,
    openWhatsappReminder,
    playSound,
    celebrate,
    toggleSpeech,
    toggleAudioRecorder,
    getRecordedAudio,
    resetAudioRecorder
  };
})();
