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

  function openSheet({ title, subtitle = '', html = '' }) {
    const backdrop = document.getElementById('bottomSheetBackdrop');
    const titleEl = document.getElementById('sheetTitle');
    const subEl = document.getElementById('sheetSubtitle');
    const bodyEl = document.getElementById('sheetBody');
    if (!backdrop) return;

    titleEl.textContent = title || '';
    if (subtitle) {
      subEl.textContent = subtitle;
      subEl.classList.remove('hidden');
    } else {
      subEl.classList.add('hidden');
    }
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
    backdrop.classList.remove('open');
    document.body.style.overflow = '';
    if (window.DarViews && DarViews.DarHub && DarViews.DarHub.stopInlineRecorder) {
      DarViews.DarHub.stopInlineRecorder(true);
    }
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

  function toggleSpeech(inputId, btnId) {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      toast('المتصفح لا يدعم الإملاء الصوتي المباشر، استخدم مايك الكيبورد');
      return;
    }
    const btn = document.getElementById(btnId);
    const input = document.getElementById(inputId);
    if (!input) return;

    if (activeRecognition) {
      activeRecognition.stop();
      activeRecognition = null;
      if (btn) btn.classList.remove('mic-pulse');
      return;
    }

    const rec = new SpeechRec();
    rec.lang = 'ar-SA';
    rec.interimResults = true;
    rec.continuous = false;
    activeRecognition = rec;
    const base = input.value ? input.value.trim() + ' ' : '';
    if (btn) btn.classList.add('mic-pulse');
    toast('تحدث الآن...');

    rec.onresult = (ev) => {
      let interim = '';
      let finalStr = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const piece = ev.results[i][0].transcript;
        if (ev.results[i].isFinal) finalStr += piece;
        else interim += piece;
      }
      input.value = (base + finalStr + interim).trim();
    };
    rec.onerror = () => toast('تعذر التقاط الصوت، جرّب مرة أخرى');
    rec.onend = () => {
      activeRecognition = null;
      if (btn) btn.classList.remove('mic-pulse');
    };
    rec.start();
  }

  return {
    toast,
    openSheet,
    closeSheet,
    onBackdropClick,
    copy,
    openWhatsappShare,
    openWhatsappReminder,
    playSound,
    celebrate,
    toggleSpeech
  };
})();
