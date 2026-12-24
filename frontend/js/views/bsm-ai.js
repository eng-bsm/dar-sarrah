/**
 * دار سَرَّة — BSM Ai Smart Assistant (Live Supabase Intelligence + Game & Platform Brain)
 * Answers ANY question about Qattat, member balances, Mom's requests, Birr stats, Games,
 * Members, Memories/News, Gatherings, Polls, Bank IBANs & Game Guides instantly from live data,
 * while strictly respecting Qatta privacy rules.
 */
window.DarViews = window.DarViews || {};

window.DarViews.BsmAi = (function () {
  const history = [];

  function syncFabBranding() {
    const name = DarState.getSetting('اسم_المساعد', 'BSM Ai');
    let sub = DarState.getSetting('وصف_المساعد', 'مساعد دار سَرَّة');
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

  // ================= Arabic Smart Normalization & Fuzzy Matching =================
  function normAr(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // strip tashkeel & tatweel
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/[^\u0621-\u064Aa-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function collapseRepeats(str) {
    return normAr(str).replace(/(.)\1+/g, '$1');
  }

  function findMentionedMember(query) {
    const qNorm = normAr(query);
    const qFlat = collapseRepeats(query);
    const members = DarState.state.data.members || [];
    const viewer = DarState.state.currentUser;

    // Sort longest name first to avoid partial collisions
    const sorted = members.slice().sort((a, b) => normAr(b.name).length - normAr(a.name).length);

    for (const m of sorted) {
      const mNorm = normAr(m.name);
      const mFlat = collapseRepeats(m.name);
      if (!mNorm || mNorm.length < 2) continue;

      // Exact or token match on normalized Arabic
      const tokens = qNorm.split(' ');
      if (tokens.includes(mNorm) || qNorm.includes(' ' + mNorm + ' ') || qNorm.endsWith(' ' + mNorm) || qNorm.startsWith(mNorm + ' ') || qNorm === mNorm) {
        return m;
      }
      // Prefix-stripped token match (e.g. "لامجاد" / "بامجاد" / "وامجاد" -> "امجاد")
      if (tokens.some(t => t.length >= 3 && (t === mNorm || (t.length === mNorm.length + 1 && /^[لوبف]/.test(t) && t.slice(1) === mNorm)))) {
        return m;
      }
      // Fuzzy collapsed match for stylized names like "نهوووله #" -> "نهوله"
      if (mFlat.length >= 3 && (qFlat.includes(mFlat) || collapseRepeats(query).split(' ').some(t => t === mFlat || (t.length === mFlat.length + 1 && /^[لوبف]/.test(t) && t.slice(1) === mFlat)))) {
        return m;
      }
      // Common transliteration alias for Razan / Wwedd
      if (mNorm === 'razan' && /رزان/.test(qNorm)) return m;
      if (mNorm.includes('wwedd') && /(^|\s)(ود|ابو ود|ام ود)(\s|$)/.test(qNorm)) return m;
    }

    // Mom aliases when asking specifically about Mom as a member
    if (/(^|\s)(امي|الوالده|سره|ماما)(\s|$)/.test(qNorm)) {
      const mom = members.find(m => DarState.isMomAccount(m));
      if (mom && !/طلبات|طلب|راتب|خادمه|حمام/.test(qNorm)) return mom;
    }

    return null;
  }

  function findMentionedQatta(query) {
    const qNorm = normAr(query);
    const visible = DarState.getVisibleQattat(DarState.isAdmin());
    // 1. Match by Qatta code (Q19, H16, etc.)
    const codeMatch = query.match(/\b([qhQH]\d+)\b/);
    if (codeMatch) {
      const found = visible.find(q => String(q.code || '').toUpperCase() === codeMatch[1].toUpperCase());
      if (found) return found;
    }
    // 2. Match by significant words in Qatta title (newest first)
    const sorted = visible.slice().reverse();
    const stopWords = new Set(['قطه', 'القطه', 'قطات', 'القطات', 'ايش', 'وش', 'كم', 'علي', 'على', 'في', 'من', 'مين', 'هل', 'سدد', 'دفع', 'مفتوحه', 'مفتوح', 'تفاصيل', 'عن', 'حاله', 'وضع', 'الي', 'اللي']);
    for (const q of sorted) {
      const tWords = normAr(q.title).split(' ').filter(w => w.length >= 3 && !stopWords.has(w));
      if (tWords.some(w => qNorm.includes(w))) return q;
    }
    return null;
  }

  function findMentionedGame(query) {
    const qNorm = normAr(query);
    const map = [
      { key: 'snake', dbKey: 'الثعبان', re: /ثعبان|الثعبان|الحيه|snake/i },
      { key: 'g2048', dbKey: 'لعبة 2048', re: /2048|٢٠٤٨/i },
      { key: 'tahadi', dbKey: 'تحدي الدار', re: /تحدي الدار|كاهوت|المسابقه|مسابقه/i },
      { key: 'salfa', dbKey: 'برا السالفة', re: /برا السالفه|السالفه|سالفه/i },
      { key: 'insan', dbKey: 'إنسان حيوان نبات', re: /انسان|حيوان|نبات|جماد/i },
      { key: 'wordle', dbKey: 'الكلمة اليومية', re: /الكلمه|كلمه اليوم|ووردل|wordle|حروف/i }
    ];
    return map.find(item => item.re.test(qNorm)) || null;
  }

  // ================= Live Supabase Smart Brain =================
  function buildMemberQattatReport(targetMember, viewerIsAdmin, viewer) {
    const isSelf = viewer && targetMember.name === viewer.name;
    const allQattat = DarState.state.data.qattat || [];

    // Privacy filter: Admin or self sees all Qattat involving targetMember;
    // another member only sees Qattat where BOTH are participants.
    const relevant = allQattat.filter(q => {
      const parts = DarState.getQattaParticipants(q);
      if (!parts.includes(targetMember.name)) return false;
      if (viewerIsAdmin || isSelf) return true;
      return viewer && parts.includes(viewer.name);
    });

    const openList = relevant.filter(q => q.status === 'مفتوحة');
    const approvedPays = (DarState.state.data.payments || []).filter(p =>
      p.memberName === targetMember.name && p.status === 'معتمد' &&
      (viewerIsAdmin || isSelf || relevant.some(q => q.code === p.qattaCode))
    );
    const totalPaid = approvedPays.reduce((s, p) => s + DarState.num(p.amount), 0);

    let remainingDue = 0;
    const openLines = openList.map(q => {
      const share = DarState.getMemberShare(q, targetMember.name);
      const st = DarState.getMemberPaymentStatus(q.code, targetMember.name);
      const icon = st.status === 'معتمد' ? '✅' : st.status === 'قيد المراجعة' ? '⏳' : '🔴';
      if (st.status === 'لم يُسدد بعد') remainingDue += share;
      return `${icon} ${q.title} — ${DarState.formatMoney(share)} ريال (${st.status})`;
    });

    const heading = isSelf
      ? `ملخص قطاتك يا ${targetMember.name} 💳:`
      : `ملخص قطات «${targetMember.name}» 💳:`;

    const parts = [heading];
    if (openList.length) {
      parts.push(`\n📌 القطات المفتوحة (${openList.length}):\n` + openLines.join('\n'));
      parts.push(remainingDue > 0
        ? `\n💰 المتبقي للسداد: ${DarState.formatMoney(remainingDue)} ريال.`
        : `\n✅ ما شاء الله! جميع القطات المفتوحة مسددة أو قيد المراجعة.`);
    } else {
      parts.push(`\n✅ لا توجد قطات مفتوحة حالياً${!viewerIsAdmin && !isSelf ? ' مشتركة بينكما' : ''}.`);
    }

    if (viewerIsAdmin || isSelf) {
      parts.push(`📊 إجمالي المدفوعات المعتمدة في 2026: ${DarState.formatMoney(totalPaid)} ريال (${approvedPays.length} دفعة).`);
    } else {
      parts.push(`🔒 ملاحظة: القطات الخاصة تظهر فقط للمشاركين فيها والأدمن.`);
    }
    return parts.join('\n');
  }

  function buildQattaDetailReport(q, viewerIsAdmin, viewer) {
    const parts = DarState.getQattaParticipants(q);
    const paid = [];
    const pending = [];
    const unpaid = [];
    let collected = 0;
    let expected = 0;

    parts.forEach(name => {
      const share = DarState.getMemberShare(q, name);
      expected += share;
      const st = DarState.getMemberPaymentStatus(q.code, name);
      if (st.status === 'معتمد') { paid.push(name); collected += share; }
      else if (st.status === 'قيد المراجعة') pending.push(name);
      else unpaid.push(name);
    });

    const lines = [
      `💳 تفاصيل قطة «${q.title}» (${q.status}):`,
      `• نصيب الفرد: ${DarState.formatMoney(q.amount)} ريال • العدد: ${parts.length} مشاركين`,
      `• المحصّل المعتمد: ${DarState.formatMoney(collected)} من ${DarState.formatMoney(expected)} ريال`
    ];
    if (paid.length) lines.push(`✅ سددوا (${paid.length}): ${paid.join('، ')}`);
    if (pending.length) lines.push(`⏳ قيد المراجعة (${pending.length}): ${pending.join('، ')}`);
    if (unpaid.length) lines.push(`🔴 لم يسددوا بعد (${unpaid.length}): ${unpaid.join('، ')}`);
    else lines.push(`🎉 اكتمل سداد جميع المشاركين!`);
    return lines.join('\n');
  }

  function answerFromLiveSupabase(text) {
    const q = String(text || '').trim();
    const qNorm = normAr(q);
    const user = DarState.state.currentUser;
    if (!user) return null;

    const isAdmin = DarState.isAdmin();
    const isMom = DarState.isMomAccount();
    const activeGameKey = getActiveGameKey();
    const asksExplain = /اشرح|شرح|كيف|طريق|فكر|قواعد|العبها|العب|استخدم/.test(qNorm);
    const mentionedGame = findMentionedGame(q);
    const mentionedMember = findMentionedMember(q);
    const mentionedQatta = findMentionedQatta(q);

    // 1. Greetings / Identity / Help
    if (/^(هلا|اهلا|اهلين|مرحبا|السلام عليكم|سلام|صباح الخير|مساء الخير|هاي|hi|hello)(\s.*)?$/.test(qNorm) && qNorm.split(' ').length <= 4) {
      return isMom
        ? `يا هلا وغلا بأمنا الغالية سَرَّة 👑💛\nأنا BSM Ai، تحت أمرك في أي وقت! تقدرين تسأليني عن طلباتك، مين تكفّل فيها، أخبار العائلة، أو أي شيء في الدار.`
        : `حياك الله يا ${user.name} 🌿\nأنا BSM Ai مساعد دار سَرَّة الذكي! اسألني عن قطاتك، مين سدد ومين باقي، طلبات الوالدة، متصدري الألعاب، أخبار العائلة، أو مواعيد الجمعات.`;
    }
    if (/من انت|وش تقدر|ايش تقدر|ساعدني|مساعده|وش تعرف/.test(qNorm)) {
      return `أنا BSM Ai — مساعد دار سَرَّة الذكي ⚡\nأقدر أجاوبك لحظياً من بيانات المنصة عن:\n• 💳 قطاتك المفتوحة والمبلغ المستحق عليك أو على أي عضو${isAdmin ? ' (مع صلاحياتك كأدمن)' : ''}\n• 💛 طلبات الوالدة (سَرَّة) ومن تكفّل بها وإحصائية فرسان البرّ\n• 🏆 متصدري الألعاب، آخر واحد لعب، وشرح أي لعبة\n• 📰 آخر أخبار وذكريات الدار وموعد الجمعة القادمة وحسابات التحويل!`;
    }

    // 2. Game Guides & Feature Explanations
    if (mentionedGame && (asksExplain || /وش هي|ما هي|ايش هي/.test(qNorm))) {
      const g = DarViews.Games.getGameGuide(mentionedGame.key);
      if (g) return g.guide;
    }
    if (activeGameKey && asksExplain && !/قط|دفع|الوالد|ذكر|جمع/.test(qNorm)) {
      const g = DarViews.Games.getGameGuide(activeGameKey);
      if (g) return g.guide;
    }
    if (asksExplain && /الوالده|امي|طلبات/.test(qNorm)) {
      return 'ركن «طلبات الوالدة (سَرَّة) حفظها الله»:\n• إنشاء الطلبات وإقفالها حصري للوالدة (سَرَّة) والأدمن (بسام).\n• الطلبات الخفيفة بنظام «من سبق لبق»: أول عضو يضغط «أبشر.. عليّ» يُحجز باسمه، وإذا عدّت المهلة (الافتراضي يوم واحد) ولم يُقفل ينفتح تلقائياً لغيره.\n• الطلبات التي تحتاج قطة يفتح لها بسام قطة، وتظهر للكل علامة «تم فتح قطة ✓» مع إخفاء التفاصيل عن غير المشاركين.';
    }
    if (asksExplain && /قطه|قطات|انشاء|اسوي/.test(qNorm)) {
      return 'نظام القطات في دار سَرَّة:\n• إنشاء القطات وتعديلها مخصص للأدمن (بسام) حالياً.\n• كل قطة تظهر فقط للمشاركين المختارين فيها + الأدمن.\n• للسداد: اضغط على القطة ← «رفع إيصال السداد» ← اختر البنك وارفع صورة الإيصال.';
    }

    // 3. Specific Member Query (e.g. "ايش القطات اللي على امجاد" / "كم سكور غلا" / "امجاد سددت؟")
    if (mentionedMember) {
      const asksScore = /سكور|نقاط|لعبه|العاب|ثعبان|2048|تحدي|صداره/.test(qNorm);
      const asksMomHelp = /بر|طلبات الوالده|نفذ|تكفل/.test(qNorm);
      if (asksScore) {
        const scores = (DarState.state.data.games || []).filter(g => g.memberName === mentionedMember.name && DarState.num(g.score) > 0);
        if (!scores.length) return `لا توجد نتائج ألعاب مسجلة باسم «${mentionedMember.name}» حتى الآن 🎮`;
        return `🎮 نتائج «${mentionedMember.name}» في ألعاب دار سَرَّة:\n` +
          scores.sort((a, b) => DarState.num(b.score) - DarState.num(a.score))
            .map(s => `• ${s.game}: ${DarState.num(s.score)} نقطة`).join('\n');
      }
      if (asksMomHelp) {
        const reqs = (DarState.state.data.momRequests || []).map(DarState.parseMomRequest).filter(r => r.claimedByName === mentionedMember.name);
        const done = reqs.filter(r => r.status === 'تم التنفيذ').length;
        const active = reqs.filter(r => r.status === 'قيد التنفيذ').length;
        return `💛 مبادرات «${mentionedMember.name}» لطلبات الوالدة:\n• طلبات مُنجزة: ${done}\n• طلبات قيد التوصيل حالياً: ${active}`;
      }
      // Default for mentioned member -> Full Qattat & Payment report!
      return buildMemberQattatReport(mentionedMember, isAdmin, user);
    }

    // 4. Specific Qatta Query (e.g. "مين ما سدد في قطة عشاء" / "تفاصيل قطة عشاء")
    if (mentionedQatta && /قط|سدد|دفع|باقي|مشارك|تفاصيل|كم|مين|من|وضع|حاله/.test(qNorm)) {
      return buildQattaDetailReport(mentionedQatta, isAdmin, user);
    }

    // 5. Who hasn't paid? / Open Qattat / My Qattat
    if (/مين ما سدد|من ما سدد|المتبقين|لم يسدد|ما سددوا|باقي ما دفع/.test(qNorm)) {
      const visibleOpen = DarState.getVisibleQattat(isAdmin).filter(q => q.status === 'مفتوحة');
      if (!visibleOpen.length) return 'ما شاء الله! لا توجد أي قطات مفتوحة حالياً 🎉';
      return visibleOpen.map(q => buildQattaDetailReport(q, isAdmin, user)).join('\n\n');
    }

    if (/قطاتي|قطات|قطه|مفتوح|مستحق|وش علي|ايش علي|كم علي|علي شي|باقي علي|سددت/.test(qNorm)) {
      if (isAdmin && /الكل|الدار|المفتوحه|الجميع|كل القطات/.test(qNorm) && !/علي|قطاتي/.test(qNorm)) {
        const allOpen = (DarState.state.data.qattat || []).filter(q => q.status === 'مفتوحة');
        if (!allOpen.length) return 'لا توجد أي قطات مفتوحة في دار سَرَّة حالياً ✓';
        return `💳 القطات المفتوحة في دار سَرَّة (${allOpen.length}):\n\n` +
          allOpen.map(q => buildQattaDetailReport(q, true, user)).join('\n\n');
      }
      return buildMemberQattatReport(user, isAdmin, user);
    }

    // 6. Payments & 2026 Financial Totals
    if (/كم دفع|مدفوعات|اجمالي|مجموع|حصاد|تقرير|اكثر واحد دفع|اكثر دافع/.test(qNorm)) {
      const allApproved = (DarState.state.data.payments || []).filter(p => p.status === 'معتمد');
      const myPays = allApproved.filter(p => p.memberName === user.name);
      const myTotal = myPays.reduce((s, p) => s + DarState.num(p.amount), 0);

      if (isAdmin && /الدار|الكل|الجميع|العائله|2026|اكثر/.test(qNorm)) {
        const grand = allApproved.reduce((s, p) => s + DarState.num(p.amount), 0);
        const byMember = {};
        allApproved.forEach(p => { byMember[p.memberName] = (byMember[p.memberName] || 0) + DarState.num(p.amount); });
        const topList = Object.entries(byMember).sort((a, b) => b[1] - a[1]).slice(0, 5);
        return `📊 الحصاد المالي لدار سَرَّة (2026):\n` +
          `• الإجمالي المعتمد للدار: ${DarState.formatMoney(grand)} ريال (${allApproved.length} دفعة)\n` +
          `• إجمالي مدفوعاتك يا ${user.name}: ${DarState.formatMoney(myTotal)} ريال\n\n` +
          `أعلى المساهمين:\n` +
          topList.map(([n, v], i) => `${i + 1}. ${n}: ${DarState.formatMoney(v)} ريال`).join('\n');
      }
      return `💰 إجمالي مدفوعاتك المعتمدة في دار سَرَّة يا ${user.name}:\n• المبلغ: ${DarState.formatMoney(myTotal)} ريال\n• عدد الدفعات المعتمدة: ${myPays.length} دفعة\n• جزاك الله خيراً وبارك في رزقك 🌿`;
    }

    // 7. Mom's Requests & Birr Leaderboard
    if (/الوالده|امي|سره|فرسان البر|البر|طلبات|محتاج|مشتهيه/.test(qNorm)) {
      const reqs = (DarState.state.data.momRequests || []).map(DarState.parseMomRequest);
      const active = reqs.filter(r => r.status !== 'تم التنفيذ');
      const done = reqs.filter(r => r.status === 'تم التنفيذ');

      if (/فرسان|اكثر|احصائيه|تفاعل|مبادر/.test(qNorm)) {
        const counts = {};
        reqs.forEach(r => {
          if (r.status === 'تم التنفيذ' && r.claimedByName) {
            counts[r.claimedByName] = (counts[r.claimedByName] || 0) + 1;
          }
        });
        const ranked = Object.entries(counts).sort((a, b) => b[1] - a[1]);
        if (!ranked.length) return `🏆 إحصائية فرسان البرّ:\nإجمالي الطلبات المُنجزة حتى الآن: ${done.length}. سارعوا بالمبادرة على طلبات الوالدة! 💛`;
        const medals = ['🥇', '🥈', '🥉'];
        return `🏆 أكثر المتفاعلين في تنفيذ طلبات الوالدة (فرسان البرّ):\n` +
          ranked.slice(0, 5).map(([n, c], i) => `${medals[i] || '•'} ${n}: ${c} طلبات مُنجزة`).join('\n');
      }

      if (!active.length) {
        return `💛 لا توجد طلبات مفتوحة للوالدة (سَرَّة) حفظها الله حالياً (تم إنجاز ${done.length} طلب سابقاً).`;
      }
      const lines = active.map(r => {
        if (r.hasQatta) return `• 💰 ${r.title} — تم فتح قطة للتكفّل به ✓`;
        if (r.claimedByName) {
          const rem = r.expiresAt ? ` (${DarState.formatRemainingTimeAr(r.expiresAt)})` : '';
          return `• ✋ ${r.title} — تكفّل به: ${r.claimedByName}${rem}`;
        }
        return `• ${r.kind === 'قطة' ? '💰' : '🛍️'} ${r.title} — مفتوح الآن (${r.kind === 'قطة' ? 'يحتاج قطة' : 'من سبق لبق'})`;
      });
      return `💛 طلبات الوالدة حفظها الله النشطة (${active.length}):\n` + lines.join('\n');
    }

    // 8. Games Leaderboard, Scores & Latest Player
    if (mentionedGame || /متصدر|صداره|سكور|العاب|لعبه|اخر من لعب|اخر واحد لعب|الاول|المركز/.test(qNorm)) {
      const games = (DarState.state.data.games || []).filter(g => DarState.num(g.score) > 0);
      if (/اخر من لعب|اخر واحد لعب|مين لعب/.test(qNorm)) {
        const recent = games.filter(g => g.date).sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 3);
        if (!recent.length) return 'لم تُسجّل جولات ألعاب بعد 🎮';
        return '🎮 آخر الجولات المسجلة في صالة الألعاب:\n' +
          recent.map(g => `• ${g.memberName} — ${g.game}: ${DarState.num(g.score)} نقطة (${DarState.formatRelativeAr(g.date)})`).join('\n');
      }
      if (/سكوري|نقاطي|نتائجي/.test(qNorm)) {
        const mine = games.filter(g => g.memberName === user.name);
        if (!mine.length) return `لم تُسجّل سكور في الألعاب بعد يا ${user.name} — جرّب الثعبان أو 2048! 🎮`;
        return `🎮 نتائجك يا ${user.name}:\n` + mine.map(g => `• ${g.game}: ${DarState.num(g.score)} نقطة`).join('\n');
      }
      if (mentionedGame) {
        const list = games.filter(g => g.game === mentionedGame.dbKey).sort((a, b) => DarState.num(b.score) - DarState.num(a.score)).slice(0, 5);
        if (!list.length) return `لا توجد نتائج مسجلة بعد في «${mentionedGame.dbKey}» — كن أول المتصدرين! 🏆`;
        const medals = ['🥇', '🥈', '🥉', '4.', '5.'];
        return `🏆 متصدرو «${mentionedGame.dbKey}»:\n` + list.map((e, i) => `${medals[i]} ${e.memberName}: ${DarState.num(e.score)} نقطة`).join('\n');
      }
      // Overall top 3 per main game
      const keys = ['الثعبان', 'لعبة 2048', 'تحدي الدار', 'الكلمة اليومية'];
      const blocks = keys.map(gk => {
        const top3 = games.filter(g => g.game === gk).sort((a, b) => DarState.num(b.score) - DarState.num(a.score)).slice(0, 3);
        if (!top3.length) return '';
        const medals = ['🥇', '🥈', '🥉'];
        return `• ${gk}: ` + top3.map((e, i) => `${medals[i]} ${e.memberName} (${DarState.num(e.score)})`).join(' • ');
      }).filter(Boolean);
      return blocks.length
        ? `🏆 صدارة ألعاب دار سَرَّة:\n${blocks.join('\n')}`
        : 'لا توجد نتائج ألعاب مسجلة بعد 🎮';
    }

    // 9. Members, Coordinator & Roles
    if (/اعضاء|الاعضاء|كم عضو|مين مسجل|المسجلين|المنسق|منسق|الادمن|ادمن|سيده الدار/.test(qNorm)) {
      const members = DarState.state.data.members || [];
      const coord = DarState.getCoordinatorName();
      if (/منسق/.test(qNorm)) return `👑 منسق الألعاب الجماعية حالياً هو: ${coord}.`;
      if (/ادمن/.test(qNorm)) return `🛡️ أدمن منصة دار سَرَّة هو: بسام (ويدير القطات والإعدادات).`;
      return `👥 عدد أعضاء دار سَرَّة المسجلين الآن: ${members.length} عضو\n` +
        `• سيدة الدار: 👑 سرة\n` +
        `• الأدمن ومنسق الألعاب: ${coord}\n` +
        `• الأعضاء: ${members.map(m => m.name).join('، ')}`;
    }

    // 10. Memories & News
    if (/اخبار|خبر|ذكريات|ذكرى|مناسب|مولود|زواج|تخرج|جديد الدار/.test(qNorm)) {
      const mems = DarState.state.data.memories || [];
      if (!mems.length) return 'لا توجد أخبار أو ذكريات منشورة بعد — شاركنا أول خبر من ركن «الدار ← الأخبار والذكريات» ✨';
      return `📰 آخر الأخبار والذكريات في دار سَرَّة:\n` +
        mems.slice(0, 4).map(m => `• [${m.kind}] ${m.title} — بواسطة ${m.authorName} (${DarState.formatDateAr(m.eventDate)})`).join('\n');
    }

    // 11. Gatherings & Hospitality
    if (/جمعه|الجمعه|ضيافه|الضيافه|قهوه|حلى|عزيمه|موعد|متى/.test(qNorm)) {
      const g = (DarState.state.data.gatherings || []).find(x => x.isActive) || (DarState.state.data.gatherings || [])[0];
      if (!g) return 'لا توجد جمعة مجدولة حالياً في ركن الجمعات 📅';
      const yes = Object.entries(g.rsvps || {}).filter(([, v]) => v === 'yes').map(([k]) => k);
      const hosp = (g.hospitality || []).map(h => `• ${h.item}: ${h.claimedBy ? `عليّ ${h.claimedBy} ✓` : 'متاح للحجز'}`);
      return `📅 الجمعة القادمة: ${g.title}\n• المكان: ${g.location}\n• الموعد: ${DarState.formatDateTimeAr(g.eventDatetime)}\n• المؤكدين (${yes.length}): ${yes.join('، ') || '—'}\n\nالضيافة:\n${hosp.join('\n')}`;
    }

    // 12. Polls
    if (/تصويت|التصويت|استفتاء|راي/.test(qNorm)) {
      const p = (DarState.state.data.polls || []).find(x => x.isActive) || (DarState.state.data.polls || [])[0];
      if (!p) return 'لا يوجد تصويت نشط حالياً 🗳️';
      const votes = p.votes || {};
      const total = Object.keys(votes).length;
      const opts = (p.options || []).map(o => {
        const cnt = Object.values(votes).filter(v => v === o.id).length;
        return `• ${o.label}: ${cnt} أصوات`;
      });
      return `🗳️ التصويت الحالي: «${p.question}»\n${opts.join('\n')}\nإجمالي الأصوات: ${total}`;
    }

    // 13. Bank IBAN & Transfer Info
    if (/ايبان|حساب|تحويل|بنك|الرياض|الاهلي|سريع|احول/.test(qNorm)) {
      const iban1 = DarState.getSetting('آيبان_الرياض', 'غير مسجل');
      const iban2 = DarState.getSetting('آيبان_الأهلي', 'غير مسجل');
      const phone = DarState.getSetting('جوال_سريع', '');
      return `🏦 بيانات التحويل في دار سَرَّة:\n• بنك الرياض: ${iban1}\n• البنك الأهلي: ${iban2}${phone ? `\n• التحويل السريع (جوال): ${phone}` : ''}\n\nوتقدر تضغط أيقونة البنك 🏦 أعلى الشاشة للنسخ بضغطة زر!`;
    }

    // 14. Thanks / Warm closing
    if (/شكرا|يعطيك العافيه|تسلم|ممتاز|كفو|جزاك الله/.test(qNorm)) {
      return `العفو يا ${user.name}، حاضرين وتحت أمرك دائماً! 🌿💛`;
    }

    return null;
  }

  function open() {
    const aiName = DarState.getSetting('اسم_المساعد', 'BSM Ai');
    let aiSub = DarState.getSetting('وصف_المساعد', 'مساعد دار سَرَّة الذكي');
    if (/آخر العنقود/.test(aiSub)) aiSub = 'مساعد دار سَرَّة الذكي';
    const user = DarState.state.currentUser;
    const isAdmin = DarState.isAdmin();
    const activeGameKey = getActiveGameKey();
    const activeGuide = activeGameKey && DarViews.Games.getGameGuide ? DarViews.Games.getGameGuide(activeGameKey) : null;

    if (history.length === 0) {
      history.push({
        role: 'ai',
        text: DarState.isMomAccount()
          ? `يا هلا وغلا بأمنا سَرَّة 👑💛\nأنا ${aiName} — اسأليني عن أي طلب، مين تكفّل فيه، أو أي خبر في الدار!`
          : `حياك الله يا ${user ? user.name : 'غالي'} في ${aiName}! ⚡\nاسألني عن قطاتك${isAdmin ? ' أو قطات أي عضو' : ''}، مين سدد، طلبات الوالدة، متصدري الألعاب، أو أي شيء داخل المنصة.`
      });
    }

    DarUI.openSheet({
      title: aiName,
      subtitle: aiSub,
      html: `
        <div class="template-strip no-scrollbar">
          ${activeGuide ? `<button class="template-pill" onclick="DarViews.BsmAi.quickAsk('اشرح لي لعبة ${DarState.esc(activeGuide.title)}')">اشرح هذه اللعبة</button>` : ''}
          <button class="template-pill" onclick="DarViews.BsmAi.quickAsk('وش القطات المفتوحة علي؟')">قطاتي المفتوحة</button>
          ${isAdmin ? `<button class="template-pill" onclick="DarViews.BsmAi.quickAsk('مين ما سدد في القطات المفتوحة؟')">مين ما سدد؟</button>` : ''}
          <button class="template-pill" onclick="DarViews.BsmAi.quickAsk('كم إجمالي مدفوعاتي؟')">كم دفعت؟</button>
          <button class="template-pill" onclick="DarViews.BsmAi.quickAsk('وش طلبات الوالدة حالياً؟')">طلبات الوالدة</button>
          <button class="template-pill" onclick="DarViews.BsmAi.quickAsk('من متصدر الألعاب حالياً؟')">متصدر الألعاب</button>
          <button class="template-pill" onclick="DarViews.BsmAi.quickAsk('وين حسابات التحويل والآيبان؟')">حسابات التحويل</button>
        </div>

        <div id="bsmChatStream" class="chat-stream"></div>

        <form onsubmit="DarViews.BsmAi.send(event)" style="display:flex;gap:8px;align-items:center;padding-top:8px;border-top:1px solid var(--border-subtle);">
          <input id="bsmChatInput" class="input" style="padding:11px 13px;font-size:13.5px;" placeholder="اسأل عن أي عضو، قطة، لعبة، أو طلب..." autocomplete="off" />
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

    // 1. Instant 100%-accurate Live Supabase Brain!
    const liveReply = answerFromLiveSupabase(text);
    if (liveReply) {
      history.push({ role: 'ai', text: liveReply });
      renderMessages();
      return;
    }

    // 2. Open-ended conversational question -> ask Gemini with LIVE Supabase context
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
      let reply = (res && (res.reply || res.error)) || '';
      // Never show stubborn legacy GAS refusal — give a genuinely helpful response instead!
      if (!reply || /خارج اختصاص المنصة/.test(reply)) {
        reply = `أهلاً يا ${DarState.state.currentUser ? DarState.state.currentUser.name : 'غالي'} 🌿\nما فهمت قصدك بالضبط، لكن أقدر أجاوبك فوراً لو سألتني مثل:\n• «ايش القطات اللي على أمجاد؟» أو «قطاتي المفتوحة»\n• «مين ما سدد في قطة عشاء؟»\n• «وش طلبات الوالدة؟» أو «من أكثر واحد ينفذ طلبات الوالدة؟»\n• «من متصدر الثعبان؟» أو «كم سكور غلا؟»\n• «وش آخر الأخبار؟» أو «متى الجمعة الجاية؟»`;
      }
      history[history.length - 1] = { role: 'ai', text: reply };
    } catch (err) {
      history[history.length - 1] = { role: 'ai', text: 'تعذر الاتصال حالياً، جرّب تسألني عن قطاتك أو طلبات الوالدة أو الألعاب وسأجاوبك فوراً!' };
    } finally {
      if (btn) btn.disabled = false;
      renderMessages();
    }
  }

  return { syncFabBranding, open, quickAsk, send, answerFromLiveSupabase };
})();
