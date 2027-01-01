/**
 * دار سَرَّة — BSM Ai Smart Assistant v3.0
 * Deep Live-Supabase Analytical Brain:
 * - Multi-Qatta Topic Scoring & Aggregation (e.g. "إجمالي اللي اندفع في حمام أمي" -> sums all 3 installments accurately!)
 * - Month Filtering, Expense Breakdown, Largest Qatta, Follow-up Memory
 * - Fuzzy Arabic Member Matching (امجاد -> أمجاد, نهوله -> نهوووله #) with Strict Privacy Scoping
 * - Live Mom Requests, Birr Leaderboard, Games Top Scores, News, Gatherings, Polls & Bank IBANs
 * - Full-Ledger Context-Aware Gemini Fallback for open-ended reasoning
 */
window.DarViews = window.DarViews || {};

window.DarViews.BsmAi = (function () {
  const history = [];
  let lastContext = { qattat: [], member: null };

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

  // ================= Arabic Smart Normalization =================
  function normAr(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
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

  function stripAl(word) {
    return word.length >= 4 && word.startsWith('ال') ? word.slice(2) : word;
  }

  function qattaTotalExpected(q) {
    const parts = DarState.getQattaParticipants(q);
    return parts.reduce((sum, n) => sum + DarState.getMemberShare(q, n), 0);
  }

  function qattaTotalApproved(q) {
    return DarState.getQattaPayments(q.code)
      .filter(p => p.status === 'معتمد')
      .reduce((sum, p) => sum + DarState.num(p.amount), 0);
  }

  // ================= Smart Topic & Multi-Qatta Matcher =================
  const GENERIC_STOP = new Set([
    'قطه', 'القطه', 'قطات', 'القطات', 'امي', 'الوالده', 'الام', 'ام', 'دار', 'سره',
    'دفعه', 'الدفعه', 'دفعات', '2026', '٢٠٢٦', 'اجمالي', 'احمالي', 'مجموع', 'كم',
    'اندفع', 'دفع', 'دفعنا', 'مدفوع', 'كلف', 'كلفنا', 'طلع', 'صرفنا', 'مصاريف',
    'وش', 'ايش', 'الي', 'اللي', 'في', 'علي', 'على', 'من', 'مين', 'عن', 'هل',
    'سدد', 'سددت', 'سددوا', 'مفتوحه', 'مفتوح', 'مغلقه', 'تفاصيل', 'حاله', 'وضع',
    'شهر', 'كل', 'جميع', 'كم', 'ريال', 'قيمة', 'قيمه', 'نصيب', 'الفرد', 'واحد'
  ]);

  const TOPIC_SYNONYMS = [
    { id: 'bathroom', qRe: /حمام|تاهيل|دوره مياه|مغسله/, titleRe: /حمام|تاهيل/ },
    { id: 'maid_salary', qRe: /راتب|رواتب|خادمه|شغاله|عامله/, titleRe: /راتب|خادمه/ },
    { id: 'maid_med', qRe: /علاج|دواء|مستشفي|طبي/, titleRe: /علاج/ },
    { id: 'resthouse', qRe: /استراحه|بيت جدي|جدي/, titleRe: /استراحه|جدي/ },
    { id: 'dinner', qRe: /عشاء|عشا|عشوه/, titleRe: /عشاء|عشا/ },
    { id: 'gift', qRe: /هديه|هدايا/, titleRe: /هديه/ }
  ];

  const MONTHS_MAP = [
    { num: '01', re: /يناير|شهر 1\b|شهر ١\b/ },
    { num: '02', re: /فبراير|شهر 2\b|شهر ٢\b/ },
    { num: '03', re: /مارس|شهر 3\b|شهر ٣\b/ },
    { num: '04', re: /ابريل|أبريل|شهر 4\b|شهر ٤\b/ },
    { num: '05', re: /مايو|شهر 5\b|شهر ٥\b/ },
    { num: '06', re: /يونيو|شهر 6\b|شهر ٦\b/ },
    { num: '07', re: /يوليو|شهر 7\b|شهر ٧\b/ },
    { num: '08', re: /اغسطس|أغسطس|شهر 8\b|شهر ٨\b/ },
    { num: '09', re: /سبتمبر|شهر 9\b|شهر ٩\b/ },
    { num: '10', re: /اكتوبر|أكتوبر|شهر 10|شهر ١٠/ },
    { num: '11', re: /نوفمبر|شهر 11|شهر ١١/ },
    { num: '12', re: /ديسمبر|شهر 12|شهر ١٢/ }
  ];

  function findMatchingQattat(query) {
    const qNorm = normAr(query);
    const visible = DarState.getVisibleQattat(DarState.isAdmin());

    // 1. Exact Qatta code (Q19, H7, etc.)
    const codeMatch = query.match(/\b([qhQH]\d+)\b/);
    if (codeMatch) {
      const found = visible.find(q => String(q.code || '').toUpperCase() === codeMatch[1].toUpperCase());
      if (found) return [found];
    }

    // 2. Check specific topic synonym match (returns ALL matching Qattat for aggregation!)
    const matchedTopics = TOPIC_SYNONYMS.filter(t => t.qRe.test(qNorm));
    if (matchedTopics.length) {
      let pool = visible.filter(q => {
        const tn = normAr(q.title);
        // If user asked specifically about "علاج الخادمة", prioritize علاج
        if (matchedTopics.some(t => t.id === 'maid_med')) return /علاج/.test(tn);
        // If user asked about "راتب/رواتب الخادمة", exclude علاج unless asked about كل مصاريف الخادمة
        if (matchedTopics.some(t => t.id === 'maid_salary') && /راتب|رواتب/.test(qNorm)) {
          return /راتب/.test(tn);
        }
        return matchedTopics.some(t => t.titleRe.test(tn));
      });

      // Narrow down by installment number if specified (الأولى / الثانية / الثالثة)
      if (/الاولي|الاول|دفعه 1|دفعه ١/.test(qNorm)) {
        const sub = pool.filter(q => /الاولي/.test(normAr(q.title)));
        if (sub.length) pool = sub;
      } else if (/الثانيه|الثاني|دفعه 2|دفعه ٢/.test(qNorm)) {
        const sub = pool.filter(q => /الثانيه/.test(normAr(q.title)));
        if (sub.length) pool = sub;
      } else if (/الثالثه|الثالث|دفعه 3|دفعه ٣/.test(qNorm)) {
        const sub = pool.filter(q => /الثالثه/.test(normAr(q.title)));
        if (sub.length) pool = sub;
      }

      // Narrow down by month if specified
      const mObj = MONTHS_MAP.find(m => m.re.test(qNorm));
      if (mObj) {
        const sub = pool.filter(q => String(q.date || '').includes('-' + mObj.num + '-') || mObj.re.test(normAr(q.title)));
        if (sub.length) pool = sub;
      }

      // If user asked about "قطة عشاء" and one is open while old one is closed, prefer open unless asking about إجمالي/كل
      if (pool.length > 1 && matchedTopics.some(t => t.id === 'dinner') && !/اجمالي|احمالي|مجموع|كل|جميع/.test(qNorm)) {
        const openOnes = pool.filter(q => q.status === 'مفتوحة');
        if (openOnes.length) pool = openOnes;
      }

      if (pool.length) return pool;
    }

    // 3. Specific non-generic keyword overlap scoring (never match on stop words like "امي"!)
    const qTokens = qNorm.split(' ').map(stripAl).filter(w => w.length >= 3 && !GENERIC_STOP.has(w) && !GENERIC_STOP.has('ال' + w));
    if (qTokens.length) {
      const scored = visible.map(q => {
        const tTokens = normAr(q.title).split(' ').map(stripAl).filter(w => w.length >= 3 && !GENERIC_STOP.has(w));
        let score = 0;
        tTokens.forEach(tw => {
          if (qTokens.some(qw => qw === tw || (qw.length >= 4 && tw.includes(qw)) || (tw.length >= 4 && qw.includes(tw)))) {
            score += 3;
          }
        });
        return { q, score };
      }).filter(x => x.score > 0);

      if (scored.length) {
        const maxScore = Math.max(...scored.map(x => x.score));
        return scored.filter(x => x.score === maxScore).map(x => x.q);
      }
    }

    // 4. Month-only query (e.g. "كم اندفع في شهر مايو؟")
    const monthOnly = MONTHS_MAP.find(m => m.re.test(qNorm));
    if (monthOnly && /قط|دفع|اندفع|مجموع|اجمالي|احمالي|صرف|شهر/.test(qNorm)) {
      const pool = visible.filter(q => String(q.date || '').includes('-' + monthOnly.num + '-') || monthOnly.re.test(normAr(q.title)));
      if (pool.length) return pool;
    }

    return [];
  }

  function findMentionedMember(query) {
    const qNorm = normAr(query);
    const qFlat = collapseRepeats(query);
    const members = DarState.state.data.members || [];
    const sorted = members.slice().sort((a, b) => normAr(b.name).length - normAr(a.name).length);

    for (const m of sorted) {
      const mNorm = normAr(m.name);
      const mFlat = collapseRepeats(m.name);
      if (!mNorm || mNorm.length < 2) continue;

      // Never treat Mom's name as a member-balance query if the question is about a Qatta topic like حمام أمي or راتب خادمة أمي
      if (DarState.isMomAccount(m) && /حمام|تاهيل|خادمه|راتب|طلبات|طلب|هديه/.test(qNorm)) continue;

      // Never misread the Saudi preposition "عليّ" ("وش القطات المفتوحة علي؟" / "كم علي؟" / "اللي علي") as member "علي"!
      if (mNorm === 'علي' && /(مفتوحه|مفتوح|وش|ايش|كم|اللي|الي|باقي|هل|متبقي|مستحق|قطاتي)\s+علي(\s|$)|^علي\s+(شي|قطات|قطه|مبلغ|كم)/.test(qNorm)) {
        continue;
      }

      const tokens = qNorm.split(' ');
      if (tokens.includes(mNorm) || qNorm === mNorm) return m;
      if (tokens.some(t => t.length >= 3 && (t === mNorm || (t.length === mNorm.length + 1 && /^[لوبف]/.test(t) && t.slice(1) === mNorm)))) {
        return m;
      }
      if (mFlat.length >= 3 && collapseRepeats(query).split(' ').some(t => t === mFlat || (t.length === mFlat.length + 1 && /^[لوبف]/.test(t) && t.slice(1) === mFlat))) {
        return m;
      }
      if (mNorm === 'razan' && /رزان/.test(qNorm)) return m;
      if (mNorm.includes('wwedd') && /(^|\s)(ود|ابو ود|ام ود)(\s|$)/.test(qNorm)) return m;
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

  // ================= Report Builders =================
  function buildMemberQattatReport(targetMember, viewerIsAdmin, viewer) {
    const isSelf = viewer && targetMember.name === viewer.name;
    const allQattat = DarState.state.data.qattat || [];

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
      const qTotal = qattaTotalExpected(q);
      const st = DarState.getMemberPaymentStatus(q.code, targetMember.name);
      const icon = st.status === 'معتمد' ? '✅' : st.status === 'قيد المراجعة' ? '⏳' : '🔴';
      if (st.status === 'لم يُسدد بعد') remainingDue += share;
      return `${icon} ${q.title} — نصيب الفرد: ${DarState.formatMoney(share)} ريال (الإجمالي: ${DarState.formatMoney(qTotal)} ريال) • ${st.status}`;
    });

    lastContext = { qattat: openList, member: targetMember };
    const heading = isSelf
      ? `ملخص قطاتك يا ${targetMember.name} 💳:`
      : `ملخص قطات «${targetMember.name}» 💳:`;

    const out = [heading];
    if (openList.length) {
      out.push(`\n📌 القطات المفتوحة (${openList.length}):\n` + openLines.join('\n'));
      out.push(remainingDue > 0
        ? `\n💰 المتبقي للسداد: ${DarState.formatMoney(remainingDue)} ريال.`
        : `\n✅ ما شاء الله! جميع القطات المفتوحة مسددة أو قيد المراجعة.`);
    } else {
      out.push(`\n✅ لا توجد قطات مفتوحة حالياً${!viewerIsAdmin && !isSelf ? ' مشتركة بينكما' : ''}.`);
    }

    if (viewerIsAdmin || isSelf) {
      out.push(`📊 إجمالي المدفوعات المعتمدة في 2026: ${DarState.formatMoney(totalPaid)} ريال (${approvedPays.length} دفعة).`);
    } else {
      out.push(`🔒 ملاحظة: القطات الخاصة تظهر فقط للمشاركين فيها والأدمن.`);
    }
    return out.join('\n');
  }

  function buildQattaDetailReport(q) {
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

    lastContext = { qattat: [q], member: null };
    const lines = [
      `💳 تفاصيل قطة «${q.title}» (${q.status}):`,
      `• إجمالي القطة: ${DarState.formatMoney(expected)} ريال`,
      `• نصيب الفرد: ${DarState.formatMoney(q.amount)} ريال • العدد: ${parts.length} مشاركين`,
      `• المحصّل المعتمد: ${DarState.formatMoney(collected)} من ${DarState.formatMoney(expected)} ريال`
    ];
    if (paid.length) lines.push(`✅ سددوا (${paid.length}): ${paid.join('، ')}`);
    if (pending.length) lines.push(`⏳ قيد المراجعة (${pending.length}): ${pending.join('، ')}`);
    if (unpaid.length) lines.push(`🔴 لم يسددوا بعد (${unpaid.length}): ${unpaid.join('، ')}`);
    else lines.push(`🎉 اكتمل سداد جميع المشاركين!`);
    return lines.join('\n');
  }

  function buildMultiQattatReport(matches) {
    lastContext = { qattat: matches, member: null };
    if (matches.length === 1) return buildQattaDetailReport(matches[0]);

    let grandExpected = 0;
    let grandApproved = 0;
    let sumPerPerson = 0;

    const lines = matches.map(q => {
      const exp = qattaTotalExpected(q);
      const app = qattaTotalApproved(q);
      grandExpected += exp;
      grandApproved += app;
      sumPerPerson += DarState.num(q.amount);
      return `• ${q.title}:\n  الإجمالي: ${DarState.formatMoney(exp)} ريال (للفرد: ${DarState.formatMoney(q.amount)} ريال) — ${q.status}`;
    });

    return [
      `📊 إجمالي القطات المطابقة (${matches.length} قطات):`,
      `💰 الإجمالي المدفوع والمعتمد: ${DarState.formatMoney(grandApproved)} ريال${grandApproved !== grandExpected ? ` (من أصل ${DarState.formatMoney(grandExpected)} ريال)` : ''}`,
      `👤 مجموع نصيب الفرد الواحد: ${DarState.formatMoney(sumPerPerson)} ريال`,
      `\nالتفاصيل:`,
      ...lines
    ].join('\n');
  }

  // ================= Main Live Intelligence Router =================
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

    // 1. Greetings / Identity
    if (/^(هلا|اهلا|اهلين|مرحبا|السلام عليكم|سلام|صباح الخير|مساء الخير|هاي|hi|hello)(\s.*)?$/.test(qNorm) && qNorm.split(' ').length <= 4) {
      return isMom
        ? `يا هلا وغلا بأمنا الغالية سَرَّة 👑💛\nأنا BSM Ai، تحت أمرك! اسأليني عن طلباتك، مين تكفّل بها، أو أي خبر في الدار.`
        : `حياك الله يا ${user.name} 🌿\nأنا BSM Ai مساعد دار سَرَّة الذكي! اسألني عن أي قطة أو مشروع (مثل إجمالي حمام أمي أو رواتب الخادمة)، قطاتك، طلبات الوالدة، أو متصدري الألعاب.`;
    }
    if (/من انت|وش تقدر|ايش تقدر|ساعدني|مساعده|وش تعرف/.test(qNorm)) {
      return `أنا BSM Ai — مساعد دار سَرَّة الذكي ⚡\nأحلّل بيانات المنصة الحية وأجاوبك فوراً عن:\n• 💳 إجمالي أي مشروع أو مجموعة قطات (مثل: «كم اندفع في حمام أمي؟» أو «إجمالي رواتب الخادمة»)\n• 👤 قطاتك أو قطات أي عضو ومين سدد ومين باقي\n• 💛 طلبات الوالدة (سَرَّة) وفرسان البرّ\n• 🏆 متصدري الألعاب، آخر واحد لعب، وشرح أي لعبة\n• 📰 الأخبار، الجمعات، التصويت، وحسابات التحويل!`;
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
      return 'ركن «طلبات الوالدة (سَرَّة) حفظها الله»:\n• إنشاء الطلبات وإقفالها حصري للوالدة (سَرَّة) والأدمن (بسام).\n• الطلبات الخفيفة بنظام «من سبق لبق» مع إمكانية إرفاق صورة وتعليق، وإذا عدّت المهلة ينفتح الطلب تلقائياً.\n• الطلبات التي تحتاج قطة يفتح لها بسام قطة وتبقى تفاصيلها خاصة بالمشاركين والأدمن.';
    }
    if (asksExplain && /قطه|قطات|انشاء|اسوي/.test(qNorm)) {
      return 'نظام القطات في دار سَرَّة:\n• إنشاء وتعديل وإلغاء القطات مخصص للأدمن (بسام) حالياً.\n• تظهر كل قطة للمشاركين المختارين فيها + الأدمن فقط، مع عرض الإجمالي ونصيب الفرد.\n• للسداد: افتح القطة ← «رفع إيصال السداد» ← اختر البنك وارفع الصورة.';
    }

    // 3. Follow-up on previous Qattat context (e.g. "مجموعهم كم" / "طيب كم على الفرد؟" / "مين شارك فيها؟")
    if (lastContext.qattat && lastContext.qattat.length && qNorm.split(' ').length <= 7) {
      if (/مجموعهم|اجماليهم|احماليهم|كلهم|المجموع|كم طلع|توتال/.test(qNorm) && !/مدفوعاتي|دفعت/.test(qNorm)) {
        const sumTot = lastContext.qattat.reduce((s, x) => s + qattaTotalExpected(x), 0);
        const sumPer = lastContext.qattat.reduce((s, x) => s + DarState.num(x.amount), 0);
        return `💰 مجموع ${lastContext.qattat.length === 1 ? `«${lastContext.qattat[0].title}»` : `هذه الـ ${lastContext.qattat.length} قطات`}:\n• الإجمالي الكلي: ${DarState.formatMoney(sumTot)} ريال\n• مجموع نصيب الفرد الواحد: ${DarState.formatMoney(sumPer)} ريال`;
      }
      if (/^(طيب|و)?\s*(كم|مين|من).*(الفرد|الشخص|شارك|فيها|سدد)/.test(qNorm)) {
        if (/الفرد|الشخص/.test(qNorm)) {
          const sumShare = lastContext.qattat.reduce((s, x) => s + DarState.num(x.amount), 0);
          return `👤 مجموع نصيب الفرد الواحد في ${lastContext.qattat.length === 1 ? `«${lastContext.qattat[0].title}»` : `هذه الـ ${lastContext.qattat.length} قطات`}: ${DarState.formatMoney(sumShare)} ريال.`;
        }
        if (/شارك|سدد/.test(qNorm)) {
          return lastContext.qattat.map(buildQattaDetailReport).join('\n\n');
        }
      }
    }

    // 4. Specific Qatta OR Multi-Qatta Topic Match (CHECK BEFORE member match so "حمام أمي" sums all 3 bathroom installments!)
    const matchedQattat = findMatchingQattat(q);
    if (matchedQattat.length > 0 && !/طلبات الوالده|طلب للوالده|ايس شوكليت|مناديل/.test(qNorm)) {
      return buildMultiQattatReport(matchedQattat);
    }

    // 5. Largest / Most Expensive Qatta
    if (/اغلي|أغلى|اكبر قطه|أكبر قطة|اعلي قطه|أعلى قطة|اكثر شي كلف/.test(qNorm)) {
      const visible = DarState.getVisibleQattat(isAdmin);
      if (!visible.length) return 'لا توجد قطات مسجلة حالياً.';
      const ranked = visible.slice().sort((a, b) => qattaTotalExpected(b) - qattaTotalExpected(a)).slice(0, 3);
      return `🏆 أكبر القطات في دار سَرَّة:\n` +
        ranked.map((x, i) => `${i + 1}. ${x.title}\n   الإجمالي: ${DarState.formatMoney(qattaTotalExpected(x))} ريال (للفرد: ${DarState.formatMoney(x.amount)} ريال)`).join('\n');
    }

    // 6. Specific Member Query (e.g. "ايش القطات اللي على امجاد" / "كم سكور غلا" / "نهوله عليها قطات؟")
    const mentionedMember = findMentionedMember(q);
    if (mentionedMember) {
      const asksScore = /سكور|نقاط|لعبه|العاب|ثعبان|2048|تحدي|صداره/.test(qNorm);
      const asksMomHelp = /بر|طلبات|نفذ|تكفل/.test(qNorm);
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
      return buildMemberQattatReport(mentionedMember, isAdmin, user);
    }

    // 7. Who hasn't paid? / Open Qattat / My Qattat
    if (/مين ما سدد|من ما سدد|المتبقين|لم يسدد|ما سددوا|باقي ما دفع/.test(qNorm)) {
      const visibleOpen = DarState.getVisibleQattat(isAdmin).filter(qItem => qItem.status === 'مفتوحة');
      if (!visibleOpen.length) return 'ما شاء الله! لا توجد أي قطات مفتوحة حالياً 🎉';
      return visibleOpen.map(buildQattaDetailReport).join('\n\n');
    }

    if (/قطاتي|قطات|قطه|مفتوح|مستحق|وش علي|ايش علي|كم علي|علي شي|باقي علي|سددت/.test(qNorm)) {
      if (isAdmin && /الكل|الدار|المفتوحه|الجميع|كل القطات/.test(qNorm) && !/علي|قطاتي/.test(qNorm)) {
        const allOpen = (DarState.state.data.qattat || []).filter(qItem => qItem.status === 'مفتوحة');
        if (!allOpen.length) return 'لا توجد أي قطات مفتوحة في دار سَرَّة حالياً ✓';
        return `💳 القطات المفتوحة في دار سَرَّة (${allOpen.length}):\n\n` +
          allOpen.map(buildQattaDetailReport).join('\n\n');
      }
      return buildMemberQattatReport(user, isAdmin, user);
    }

    // 8. Financial Totals & Executive 2026 Breakdown
    if (/كم دفع|مدفوعات|اجمالي|احمالي|مجموع|حصاد|تقرير|مصاريف|صرفنا|اندفع|اكثر واحد دفع/.test(qNorm)) {
      const allApproved = (DarState.state.data.payments || []).filter(p => p.status === 'معتمد');
      const myPays = allApproved.filter(p => p.memberName === user.name);
      const myTotal = myPays.reduce((s, p) => s + DarState.num(p.amount), 0);

      if (isAdmin && /الدار|الكل|الجميع|العائله|2026|اكثر|مصاريف|صرفنا|تقرير|حصاد/.test(qNorm)) {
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

    // 9. Mom's Requests & Birr Leaderboard
    if (/الوالده|امي|سره|فرسان البر|البر|طلبات|محتاج|مشتهيه|ايس شوكليت/.test(qNorm)) {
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
          return `• ✋ ${r.title} — تكفّل بها ${r.claimedByName}${rem}`;
        }
        return `• ${r.kind === 'قطة' ? '💰' : '🛍️'} ${r.title} — مفتوح الآن (${r.kind === 'قطة' ? 'يحتاج قطة' : 'من سبق لبق'})`;
      });
      return `💛 طلبات الوالدة حفظها الله النشطة (${active.length}):\n` + lines.join('\n');
    }

    // 10. Games Leaderboard, Scores & Latest Player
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

    // 11. Members, Coordinator & Roles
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

    // 12. Memories & News (respects Majlis privacy)
    if (/اخبار|خبر|ذكريات|ذكرى|مناسب|مولود|زواج|تخرج|جديد الدار|مجلس/.test(qNorm)) {
      const mems = DarState.getVisibleMemories();
      if (!mems.length) return 'لا توجد أخبار أو منشورات متاحة لك حالياً — تقدر تتابع جديد ساحة الدار والمجالس من تبويب «الأخبار» ✨';
      return `📰 آخر الأخبار والمنشورات المتاحة لك في دار سَرَّة:\n` +
        mems.slice(0, 4).map(m => {
          const scopeLbl = m.majlis === 'male' ? 'مجلس الرجال' : m.majlis === 'female' ? 'مجلس البنات' : 'ساحة الدار';
          return `• [${scopeLbl} • ${m.kind}] ${m.title} — بواسطة ${DarState.displayName(m.authorName)} (${DarState.formatDateAr(m.eventDate)})`;
        }).join('\n');
    }

    // 13. Gatherings & Hospitality
    if (/جمعه|الجمعه|ضيافه|الضيافه|قهوه|حلى|عزيمه|موعد|متى/.test(qNorm)) {
      const g = (DarState.state.data.gatherings || []).find(x => x.isActive) || (DarState.state.data.gatherings || [])[0];
      if (!g) return 'لا توجد جمعة مجدولة حالياً في ركن الجمعات 📅';
      const yes = Object.entries(g.rsvps || {}).filter(([, v]) => v === 'yes').map(([k]) => k);
      const hosp = (g.hospitality || []).map(h => `• ${h.item}: ${h.claimedBy ? `تكفّل بها ${h.claimedBy} ✓` : 'متاح للحجز'}`);
      return `📅 الجمعة القادمة: ${g.title}\n• المكان: ${g.location}\n• الموعد: ${DarState.formatDateTimeAr(g.eventDatetime)}\n• المؤكدين (${yes.length}): ${yes.join('، ') || '—'}\n\nالضيافة:\n${hosp.join('\n')}`;
    }

    // 14. Polls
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

    // 15. Bank IBAN & Transfer Info
    if (/ايبان|حساب|تحويل|بنك|الرياض|الاهلي|سريع|احول/.test(qNorm)) {
      const iban1 = DarState.getSetting('آيبان_الرياض', 'غير مسجل');
      const iban2 = DarState.getSetting('آيبان_الأهلي', 'غير مسجل');
      const phone = DarState.getSetting('جوال_سريع', '');
      return `🏦 بيانات التحويل في دار سَرَّة:\n• بنك الرياض: ${iban1}\n• البنك الأهلي: ${iban2}${phone ? `\n• التحويل السريع (جوال): ${phone}` : ''}\n\nوتقدر تضغط أيقونة البنك 🏦 أعلى الشاشة للنسخ بضغطة زر!`;
    }

    // 16. Thanks / Warm closing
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

    const canSeeBathroom = isAdmin || DarState.getVisibleQattat(false).some(q => /حمام|تأهيل|تاهيل/.test(q.title || ''));

    if (history.length === 0) {
      history.push({
        role: 'ai',
        text: DarState.isMomAccount()
          ? `يا هلا وغلا بأمنا سَرَّة 👑💛\nأنا ${aiName} — اسأليني عن أي طلب، مين تكفّل بها، أو أي خبر في الدار!`
          : `حياك الله يا ${user ? user.name : 'غالي'} في ${aiName}! ⚡\nاسألني عن قطاتك المفتوحة، طلبات الوالدة، متصدري الألعاب، مين أونلاين الآن، أو أي خبر في الدار.`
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
          ${canSeeBathroom ? `<button class="template-pill" onclick="DarViews.BsmAi.quickAsk('إجمالي اللي اندفع في حمام أمي؟')">تكلفة حمام أمي</button>` : ''}
          <button class="template-pill" onclick="DarViews.BsmAi.quickAsk('وش طلبات الوالدة حالياً؟')">طلبات الوالدة</button>
          <button class="template-pill" onclick="DarViews.BsmAi.quickAsk('مين أونلاين الآن في الدار؟')">مين أونلاين؟</button>
          <button class="template-pill" onclick="DarViews.BsmAi.quickAsk('من متصدر الألعاب حالياً؟')">متصدر الألعاب</button>
          <button class="template-pill" onclick="DarViews.BsmAi.clearChat()">محادثة جديدة ↺</button>
        </div>

        <div class="ai-privacy-note">🔒 محادثاتك بدون اسمك — تُراجع الاستفسارات بشكل مجهول لتحسين دقة المساعد</div>
        <div id="bsmChatStream" class="chat-stream"></div>

        <form onsubmit="DarViews.BsmAi.send(event)" style="display:flex;gap:8px;align-items:center;padding-top:8px;border-top:1px solid var(--border-subtle);">
          <input id="bsmChatInput" class="input" style="padding:11px 13px;font-size:13.5px;" placeholder="اسأل عن قطاتك، طلبات الوالدة، الألعاب، أو مين أونلاين..." autocomplete="off" />
          <button type="button" id="bsmMicBtn" class="icon-btn" onclick="DarUI.toggleSpeech('bsmChatInput','bsmMicBtn')" aria-label="تحدث بالصوت">${DarIcons.get('mic', 18)}</button>
          <button type="submit" id="bsmSendBtn" class="btn btn-primary btn-sm" style="padding:11px 14px;" aria-label="إرسال الرسالة">${DarIcons.get('send', 16)}</button>
        </form>
      `
    });
    renderMessages();
  }

  function clearChat() {
    history.length = 0;
    lastContext = { qattat: [], member: null };
    open();
  }

  function renderMessages() {
    const stream = document.getElementById('bsmChatStream');
    if (!stream) return;
    stream.innerHTML = history.map(m => {
      if (m.role === 'user') {
        return `<div class="chat-bubble user">${DarState.esc(m.text)}</div>`;
      }
      const canFlag = Boolean(m.qaId && !m.thinking);
      return `
        <div class="ai-msg-wrap">
          <div class="chat-bubble ai${m.thinking ? ' thinking' : ''}">${DarState.esc(m.text)}</div>
          ${canFlag ? (m.flagged
            ? `<div class="ai-flag-row"><span class="ai-flag-done">✅ تم إبلاغ بسام لتحسين الرد (مجهول الهوية)</span></div>`
            : `<div class="ai-flag-row"><button type="button" class="ai-flag-btn" onclick="DarViews.BsmAi.flagReply('${DarState.esc(m.qaId)}')">👎 فيه خطأ؟ بلّغ بسام</button></div>`
          ) : ''}
        </div>
      `;
    }).join('');

    const bubbles = stream.querySelectorAll('.chat-bubble');
    const lastBubble = bubbles[bubbles.length - 1];
    if (lastBubble && lastBubble.classList.contains('ai') && !lastBubble.classList.contains('thinking') && lastBubble.offsetHeight > stream.clientHeight * 0.78) {
      stream.scrollTop = Math.max(0, lastBubble.offsetTop - stream.offsetTop - 8);
    } else {
      stream.scrollTop = stream.scrollHeight;
    }
  }

  function quickAsk(q) {
    const inp = document.getElementById('bsmChatInput');
    if (inp) inp.value = q;
    send();
  }

  async function flagReply(qaId) {
    if (!qaId) return;
    const item = history.find(m => m.qaId === qaId);
    if (!item || item.flagged) return;
    item.flagged = true;
    renderMessages();
    DarUI.playSound('point');
    DarUI.toast('شكراً لك! تم إرسال بلاغ مجهول لبسام لتحسين BSM Ai ✓');
    try {
      if (DarAPI.logBsmAiQa) {
        await DarAPI.logBsmAiQa({
          id: item.qaId,
          q: item.q || '',
          a: item.text || '',
          engine: item.engine || 'unknown',
          status: item.status || 'ok',
          latencyMs: item.latencyMs || 0,
          flagged: true
        });
      }
    } catch (e) {}
  }

  async function send(e) {
    if (e) e.preventDefault();
    const inp = document.getElementById('bsmChatInput');
    const btn = document.getElementById('bsmSendBtn');
    const text = inp ? inp.value.trim() : '';
    if (!text) return;

    const priorHistory = history.filter(m => !m.thinking).slice(-8);
    const t0 = Date.now();
    const qaId = `aiqa_${t0}_${Math.random().toString(36).slice(2, 6)}`;

    inp.value = '';
    history.push({ role: 'user', text });
    history.push({ role: 'ai', text: '✨ BSM Ai يفكّر ويحلّل بيانات دار سَرَّة...', thinking: true });
    renderMessages();
    if (btn) btn.disabled = true;

    const activeGameKey = getActiveGameKey();
    const activeGuide = activeGameKey && DarViews.Games.getGameGuide ? DarViews.Games.getGameGuide(activeGameKey) : null;

    // 1. Primary Brain: Live Gemini smartChat with COMPLETE live Supabase snapshot + conversation memory!
    try {
      const res = await DarAPI.askBsmAi({
        mode: 'smartChat',
        prompt: text,
        chatHistory: priorHistory,
        activeGameGuide: activeGuide ? `${activeGuide.title}: ${activeGuide.guide}` : ''
      });
      const isLiveGemini = Boolean(res && res.ok && res.reply && (res.engine === 'gemini-live' || String(res.engine || '').toLowerCase().startsWith('gemini')));
      if (isLiveGemini) {
        // Also update local follow-up context quietly for offline resilience
        try { answerFromLiveSupabase(text); } catch (err) {}
        const latencyMs = Number(res.latencyMs || (Date.now() - t0));
        const engineLabel = String(res.model || res.engine || 'gemini-3.5-flash-lite');
        history[history.length - 1] = {
          role: 'ai',
          text: res.reply,
          qaId,
          q: text,
          engine: engineLabel,
          status: 'ok',
          latencyMs,
          flagged: false
        };
        if (btn) btn.disabled = false;
        renderMessages();
        if (DarAPI.logBsmAiQa) {
          DarAPI.logBsmAiQa({ id: qaId, q: text, a: res.reply, engine: engineLabel, status: 'ok', latencyMs, flagged: false }).catch(() => {});
        }
        return;
      }
    } catch (err) {}

    // 2. Fallback only if Gemini is temporarily unreachable/offline: Local Live-Supabase Analytical Brain
    const liveReply = answerFromLiveSupabase(text);
    const latencyMs = Date.now() - t0;
    const isFallbackOk = Boolean(liveReply);
    const finalReply = liveReply || `أهلاً يا ${DarState.state.currentUser ? DarState.state.currentUser.name : 'غالي'} 🌿\nتعذّر الوصول لمحرك الذكاء الاصطناعي حالياً، جرّب إعادة الإرسال بعد لحظات أو اسألني عن أي قطة أو عضو أو طلب وسأجيبك فوراً!`;
    const status = isFallbackOk ? 'fallback' : 'error';
    const engineLabel = isFallbackOk ? 'local-live' : 'offline-error';
    history[history.length - 1] = {
      role: 'ai',
      text: finalReply,
      qaId,
      q: text,
      engine: engineLabel,
      status,
      latencyMs,
      flagged: false
    };
    if (btn) btn.disabled = false;
    renderMessages();
    if (DarAPI.logBsmAiQa) {
      DarAPI.logBsmAiQa({ id: qaId, q: text, a: finalReply, engine: engineLabel, status, latencyMs, flagged: false }).catch(() => {});
    }
  }

  return { syncFabBranding, open, clearChat, quickAsk, send, flagReply, answerFromLiveSupabase };
})();
