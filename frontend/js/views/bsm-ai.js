/**
 * دار سَرَّة — BSM Ai Assistant Sheet (Context-Aware + Game-Aware + Clean Branding)
 */
window.DarViews = window.DarViews || {};

window.DarViews.BsmAi = (function () {
  const history = [];

  function syncFabBranding() {
    const name = DarState.getSetting('اسم_المساعد', 'BSM Ai');
    let sub = DarState.getSetting('وصف_المساعد', 'مساعد دار سَرَّة');
    // Automatically clean legacy phrase if cached from older settings
    if (/آخر العنقود/.test(sub)) sub = 'مساعد دار سَرَّة';
    const emoji = DarState.getSetting('ايموجي_المساعد', '🤖');
    const imgUrl = DarState.getSetting('صورة_المساعد', '');

    const nameEl = document.getElementById('bsmFabName');
    const subEl = document.getElementById('bsmFabSub');
    const avEl = document.getElementById('bsmFabAvatar');
    if (nameEl) nameEl.textContent = name;
    if (subEl) subEl.textContent = sub.length > 18 ? sub.slice(0, 18) : sub;
    if (avEl) {
      avEl.innerHTML = imgUrl
        ? `<img src="${DarState.esc(imgUrl)}" alt="${DarState.esc(name)}" />`
        : DarState.esc(emoji || '🤖');
    }
  }

  function getActiveGameKey() {
    if (DarState.state.activeTab === 'games' && DarViews.Games && DarViews.Games.getActiveGame) {
      const k = DarViews.Games.getActiveGame();
      if (k && k !== 'hub' && k !== 'board') return k;
    }
    return '';
  }

  function tryLocalGuideReply(text) {
    const q = String(text || '').trim();
    const activeGameKey = getActiveGameKey();
    const asksExplain = /اشرح|شرح|كيف|العب|ألعب|طريق|فكر|قواعد|اللعبة|اللعبه|العبها|أستخدم|استخدم/.test(q);

    // 1. Specific game mentioned by name
    const gameMatchMap = [
      { key: 'snake', re: /ثعبان|الثعبان|snake/i },
      { key: 'wordle', re: /الكلمة|كلمة|ووردل|wordle|حروف/i },
      { key: 'salfa', re: /برا السالفة|السالفة|سالفه/i },
      { key: 'insan', re: /انسان|إنسان|حيوان|نبات/i },
      { key: 'tahadi', re: /تحدي الدار|كاهوت|مسابقة/i },
      { key: 'g2048', re: /2048|٢٠٤٨/i }
    ];
    for (const item of gameMatchMap) {
      if (item.re.test(q) && (asksExplain || /وش|ما هي|ايش/.test(q))) {
        const g = DarViews.Games.getGameGuide(item.key);
        if (g) return g.guide;
      }
    }

    // 2. Currently opened game ("اشرح اللعبة هذه" / "كيف ألعبها")
    if (activeGameKey && (asksExplain || /هذي|هذه|ذي|وش/.test(q))) {
      const g = DarViews.Games.getGameGuide(activeGameKey);
      if (g) return g.guide;
    }

    // 3. Platform features help
    if (asksExplain && /الوالدة|الوالده|طلبات/.test(q)) {
      return 'ركن «طلبات الوالدة حفظها الله»:\n• يظهر لجميع أفراد العائلة لإضافة أي احتياج أو موعد للوالدة.\n• يمكن لأي عضو الضغط على «أبشر عليّ» للتكفّل بطلب بسيط مباشرة.\n• عند تحويل الطلب إلى قطة، يظهر للجميع تلميح «تم فتح قطة للتكفّل به ✓» بينما تفاصيل القطة وأسماء المشاركين لا تظهر إلا للمشمولين فيها فقط (والأدمن).';
    }
    if (asksExplain && /قطة|قطات|إنشاء|انشاء/.test(q)) {
      return 'كيف تنشئ قطة جديدة في دار سَرَّة؟\n1. اضغط «+ قطة جديدة» من الرئيسية أو تبويب القطات.\n2. اختر قالباً جاهزاً أو اكتب الاسم والمبلغ (إجمالي يُقسم أو مبلغ لكل فرد).\n3. اختر المشاركين فقط (مثل قطات البنات أو مجموعة معينة) — ولن تظهر القطة إلا لهم فقط!\n4. انشرها وشاركها في قروب الواتساب بضغطة زر.';
    }
    if (asksExplain && /الذكريات|المناسبات|الأخبار|الاخبار/.test(q)) {
      return 'ركن «الذكريات والأخبار»:\nاحفظ فيه بشارات المواليد، ذكرى الزواج، التخرج، وصور الجمعات — مع تفاعلات سريعة وتهاني تبقى محفوظة للعائلة، وإمكانية تفعيل «مناسبة سنوية» للعدّ التنازلي التلقائي كل عام.';
    }
    if (asksExplain && /الجمعة|الجمعه|الضيافة|ضيافة/.test(q)) {
      return 'ركن «الجمعات والضيافة»:\nأكّد حضورك بلمسة (جاي / يمكن / معتذر)، واضغط «أبشر عليّ» بجانب الصنف اللي بتجيبه (قهوة، حلى، عشاء...) فيُحجز باسمك أمام الجميع فوراً.';
    }
    return null;
  }

  function open() {
    const aiName = DarState.getSetting('اسم_المساعد', 'BSM Ai');
    let aiSub = DarState.getSetting('وصف_المساعد', 'مساعد دار سَرَّة الذكي');
    if (/آخر العنقود/.test(aiSub)) aiSub = 'مساعد دار سَرَّة الذكي';
    const user = DarState.state.currentUser;
    const activeGameKey = getActiveGameKey();
    const activeGuide = activeGameKey && DarViews.Games.getGameGuide ? DarViews.Games.getGameGuide(activeGameKey) : null;

    if (history.length === 0) {
      history.push({
        role: 'ai',
        text: `حياك الله يا ${user ? user.name : 'غالي'} في ${aiName}!\nاسألني عن مدفوعاتك، القطات المفتوحة، طلبات الوالدة، أو شرح أي لعبة في المنصة.`
      });
    }

    DarUI.openSheet({
      title: aiName,
      subtitle: aiSub,
      html: `
        <div class="template-strip no-scrollbar">
          ${activeGuide ? `<button class="template-pill" onclick="DarViews.BsmAi.quickAsk('اشرح لي لعبة ${DarState.esc(activeGuide.title)}')">اشرح هذه اللعبة</button>` : ''}
          <button class="template-pill" onclick="DarViews.BsmAi.quickAsk('كم إجمالي مدفوعاتي إلى الآن؟')">كم دفعت؟</button>
          <button class="template-pill" onclick="DarViews.BsmAi.quickAsk('هل عليّ قطات مفتوحة الآن؟')">القطات المفتوحة</button>
          <button class="template-pill" onclick="DarViews.BsmAi.quickAsk('وش طلبات الوالدة المفتوحة حالياً؟')">طلبات الوالدة</button>
          <button class="template-pill" onclick="DarViews.BsmAi.quickAsk('من متصدر الألعاب حالياً؟')">متصدر الألعاب</button>
        </div>

        <div id="bsmChatStream" class="chat-stream"></div>

        <form onsubmit="DarViews.BsmAi.send(event)" style="display:flex;gap:8px;align-items:center;padding-top:8px;border-top:1px solid var(--border-subtle);">
          <input id="bsmChatInput" class="input" style="padding:11px 13px;font-size:13.5px;" placeholder="اكتب سؤالك أو اضغط المايك..." autocomplete="off" />
          <button type="button" id="bsmMicBtn" class="icon-btn" onclick="DarUI.toggleSpeech('bsmChatInput','bsmMicBtn')" aria-label="تحدث بالصوت">${DarIcons.get('mic', 18)}</button>
          <button type="submit" id="bsmSendBtn" class="btn btn-primary btn-sm" style="padding:11px 14px;">${DarIcons.get('send', 16)}</button>
        </form>
      `
    });
    renderMessages();
  }

  function renderMessages() {
    const stream = document.getElementById('bsmChatStream');
    if (!stream) return;
    stream.innerHTML = history.map(m => `
      <div class="chat-bubble ${m.role === 'user' ? 'user' : 'ai'}">${DarState.esc(m.text)}</div>
    `).join('');
    stream.scrollTop = stream.scrollHeight;
  }

  function quickAsk(q) {
    const inp = document.getElementById('bsmChatInput');
    if (inp) inp.value = q;
    send();
  }

  async function send(e) {
    if (e) e.preventDefault();
    const inp = document.getElementById('bsmChatInput');
    const btn = document.getElementById('bsmSendBtn');
    const text = inp ? inp.value.trim() : '';
    if (!text) return;

    inp.value = '';
    history.push({ role: 'user', text });

    // Instant accurate response for any game/platform explanation
    const guideReply = tryLocalGuideReply(text);
    if (guideReply) {
      history.push({ role: 'ai', text: guideReply });
      renderMessages();
      return;
    }

    history.push({ role: 'ai', text: 'جاري تجهيز الرد...' });
    renderMessages();
    if (btn) btn.disabled = true;

    const activeGameKey = getActiveGameKey();
    const activeGuide = activeGameKey && DarViews.Games.getGameGuide ? DarViews.Games.getGameGuide(activeGameKey) : null;
    const enrichedPrompt = activeGuide
      ? `[المستخدم فاتح حالياً شاشة لعبة: ${activeGuide.title}] ${text}`
      : text;

    try {
      const res = await DarAPI.askBsmAi({ mode: 'memberChat', prompt: enrichedPrompt });
      history[history.length - 1] = {
        role: 'ai',
        text: (res && (res.reply || res.error)) || 'لم أتمكن من تجهيز الرد الآن، جرّب مرة أخرى.'
      };
    } catch (err) {
      history[history.length - 1] = { role: 'ai', text: 'تعذر الاتصال حالياً، حاول بعد لحظة.' };
    } finally {
      if (btn) btn.disabled = false;
      renderMessages();
    }
  }

  return { syncFabBranding, open, quickAsk, send };
})();
