/**
 * دار سَرَّة — BSM Ai Assistant Sheet
 * Personalized AI Assistant for Bassam (أصغر أبناء سَرَّة حفظها الله) with custom avatar/emoji & voice
 */
window.DarViews = window.DarViews || {};

window.DarViews.BsmAi = (function () {
  const history = [];

  function syncFabBranding() {
    const name = DarState.getSetting('اسم_المساعد', 'BSM Ai');
    const sub = DarState.getSetting('وصف_المساعد', 'آخر العنقود في خدمتكم');
    const emoji = DarState.getSetting('ايموجي_المساعد', '🤖');
    const imgUrl = DarState.getSetting('صورة_المساعد', '');

    const nameEl = document.getElementById('bsmFabName');
    const subEl = document.getElementById('bsmFabSub');
    const avEl = document.getElementById('bsmFabAvatar');
    if (nameEl) nameEl.textContent = name;
    if (subEl) subEl.textContent = sub.length > 16 ? sub.slice(0, 16) : sub;
    if (avEl) {
      avEl.innerHTML = imgUrl
        ? `<img src="${DarState.esc(imgUrl)}" alt="${DarState.esc(name)}" />`
        : DarState.esc(emoji || '🤖');
    }
  }

  function open() {
    const aiName = DarState.getSetting('اسم_المساعد', 'BSM Ai');
    const aiSub = DarState.getSetting('وصف_المساعد', 'آخر العنقود في خدمتكم');
    const user = DarState.state.currentUser;

    if (history.length === 0) {
      history.push({
        role: 'ai',
        text: `حياك الله يا ${user ? user.name : 'غالي'} في ${aiName}!\nاسألني عن مدفوعاتك، القطات المفتوحة عليك، طلبات الوالدة، أو متصدر الألعاب.`
      });
    }

    DarUI.openSheet({
      title: aiName,
      subtitle: aiSub,
      html: `
        <div class="template-strip no-scrollbar">
          <button class="template-pill" onclick="DarViews.BsmAi.quickAsk('كم إجمالي مدفوعاتي إلى الآن؟')">كم دفعت؟</button>
          <button class="template-pill" onclick="DarViews.BsmAi.quickAsk('هل عليّ قطات مفتوحة الآن؟')">القطات المفتوحة</button>
          <button class="template-pill" onclick="DarViews.BsmAi.quickAsk('وش طلبات الوالدة المفتوحة حالياً؟')">طلبات الوالدة</button>
          <button class="template-pill" onclick="DarViews.BsmAi.quickAsk('من متصدر الألعاب حالياً؟')">متصدر الألعاب</button>
        </div>

        <div id="bsmChatStream" class="chat-stream"></div>

        <form onsubmit="DarViews.BsmAi.send(event)" style="display:flex;gap:8px;align-items:center;padding-top:6px;border-top:1px solid var(--border-subtle);">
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
    history.push({ role: 'ai', text: 'لحظة واحدة...' });
    renderMessages();
    if (btn) btn.disabled = true;

    try {
      const res = await DarAPI.askBsmAi({ mode: 'memberChat', prompt: text });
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
