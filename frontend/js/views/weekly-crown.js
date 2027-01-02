/**
 * Dar Sarrah — نظام تتويج أبطال الأسبوع (v64)
 * - يحسب أبطال الأسبوع من التحديات اليومية الخمس فقط (عدالة 100% للجميع)
 * - يبرز ملوك الأرقام القياسية في الألعاب الفردية (الثعبان، 2048، ومغامرات عبدالرحمن و جود عند إطلاقها)
 * - يولّد بوستر فخم بدقة 1080×1350 بخط وهوية دار سَرَّة
 * - يدعم النشر التلقائي فجر الجمعة (مع قفل ذري لمنع التكرار) + النشر والمعاينة اليدوية للأدمن بأي وقت
 */
window.DarWeeklyCrown = (function () {
  const DAILY_FIVE_KEYS = [
    'الكلمة اليومية',
    'بازل اليوم',
    'روابط الدار',
    'تحدي 60 ثانية',
    'ذاكرة اليوم'
  ];

  let autoCheckRan = false;
  let studioOffset = 0; // 0 = current week, -1 = previous completed week
  let lastGeneratedDataUrl = '';
  let lastGeneratedSummary = null;

  function formatNum(n) {
    return Number(n || 0).toLocaleString('en-US');
  }

  function isBabyRunnerLiveForAll() {
    return Boolean(window.DarBabyRunner && DarBabyRunner.getMode && DarBabyRunner.getMode() === 'live');
  }

  function computeWeekSummary(offsetWeeks = 0) {
    const games = (DarState.state.data && DarState.state.data.games) || [];
    const wk = (window.DarAPI && DarAPI.getSaudiFridayWeekKey)
      ? DarAPI.getSaudiFridayWeekKey(offsetWeeks)
      : { weekKey: 'w_current', startDate: '', endDate: '', labelAr: 'هذا الأسبوع', daysLeft: 7 };

    const totals = {};
    const playsMap = {};

    DAILY_FIVE_KEYS.forEach(key => {
      const dbKey = `${wk.weekKey}::${key}`;
      games.filter(g => g.game === dbKey && DarState.num(g.score) > 0).forEach(g => {
        const name = g.memberName;
        totals[name] = (totals[name] || 0) + DarState.num(g.score);
        const wkPlays = (window.DarAPI && DarAPI.getMemberWeeklyGamePlays)
          ? DarAPI.getMemberWeeklyGamePlays(name, key, offsetWeeks)
          : ((window.DarAPI && DarAPI.parseScoreDetails)
              ? DarAPI.parseScoreDetails(g.details).playsCount
              : 1);
        playsMap[name] = (playsMap[name] || 0) + (wkPlays > 0 ? wkPlays : 1);
      });
    });

    const ranked = Object.entries(totals)
      .sort((a, b) => b[1] - a[1])
      .map(([memberName, score], idx) => ({
        rank: idx + 1,
        memberName,
        displayName: DarState.displayName(memberName),
        score,
        plays: playsMap[memberName] || 1
      }));

    // Individual (Solo) Record Holders
    const soloDefs = [
      { key: 'الثعبان', label: 'لعبة الثعبان', icon: '🐍' },
      { key: 'لعبة 2048', label: 'لعبة 2048', icon: '🔢' }
    ];
    if (isBabyRunnerLiveForAll() && window.DarBabyRunner) {
      soloDefs.push({ key: DarBabyRunner.GAME_KEY, label: 'عبدالرحمن و جود', icon: '👶' });
    }

    const records = soloDefs.map(def => {
      const top = games
        .filter(g => g.game === def.key && DarState.num(g.score) > 0)
        .sort((a, b) => DarState.num(b.score) - DarState.num(a.score))[0] || null;
      return {
        key: def.key,
        label: def.label,
        icon: def.icon,
        holder: top ? DarState.displayName(top.memberName) : 'بانتظار البطل',
        memberName: top ? top.memberName : '',
        score: top ? DarState.num(top.score) : 0
      };
    });

    // Longest active family streak (supports ties cleanly, e.g. "أمجاد و مالك")
    let streakHero = null;
    try {
      const members = (DarState.state.data && DarState.state.data.members) || [];
      if (window.DarAPI && DarAPI.getMemberStreaks) {
        const todayStr = DarAPI.getSaudiDateKey ? DarAPI.getSaudiDateKey(0) : '';
        const yestStr = DarAPI.getSaudiDateKey ? DarAPI.getSaudiDateKey(-1) : '';
        let bestDays = 0;
        let winners = [];
        members.forEach(m => {
          const info = DarAPI.getMemberStreaks(m.name);
          if (!info) return;
          const s = Number(info.streak ?? (info.overall && info.overall.streak) ?? 0);
          const lastD = String(info.lastDate || (info.overall && info.overall.lastDate) || '');
          if (todayStr && lastD && lastD !== todayStr && lastD !== yestStr) return;
          if (s > bestDays) {
            bestDays = s;
            winners = [DarState.displayName(m.name)];
          } else if (s === bestDays && bestDays >= 2) {
            winners.push(DarState.displayName(m.name));
          }
        });
        if (bestDays >= 2 && winners.length) {
          const labelNames = winners.length <= 2
            ? winners.join(' و ')
            : `${winners.slice(0, 2).join(' و ')} (+${winners.length - 2})`;
          const dayWord = bestDays <= 10 ? 'أيام' : 'يوماً';
          streakHero = { displayName: labelNames, days: bestDays, daysLabel: `${bestDays} ${dayWord}` };
        }
      }
    } catch (e) {}

    const settings = (DarState.state.data && DarState.state.data.settings) || {};
    let publishedInfo = null;
    try {
      const raw = settings[`weekly_crown_published_${wk.weekKey}`];
      if (raw) publishedInfo = JSON.parse(raw);
    } catch (e) {}

    return {
      offsetWeeks,
      weekKey: wk.weekKey,
      startDate: wk.startDate,
      endDate: wk.endDate,
      labelAr: wk.labelAr || wk.startDate,
      ranked,
      top5: ranked.slice(0, 5),
      records,
      streakHero,
      publishedInfo
    };
  }

  function getLatestCrown() {
    try {
      const raw = DarState.state.data && DarState.state.data.settings && DarState.state.data.settings.weekly_crown_latest;
      if (!raw) return null;
      const obj = JSON.parse(raw);
      return obj && obj.championMember ? obj : null;
    } catch (e) {
      return null;
    }
  }

  function isCurrentWeeklyChampion(memberName) {
    const latest = getLatestCrown();
    if (!latest || !memberName) return false;
    // Show crown for up to 8 days after publication so it cleanly spans the full new week
    const pubMs = Date.parse(latest.publishedAt || '');
    if (pubMs && (Date.now() - pubMs) > 8 * 86400000) return false;
    return String(latest.championMember).trim() === String(memberName).trim();
  }

  function buildDefaultCaption(summary) {
    const top = summary.top5 || [];
    const c1 = top[0];
    const c2 = top[1];
    const c3 = top[2];
    const lines = [
      `🎉 تتويج أبطال أسبوع دار سَرَّة (${summary.labelAr})!`,
      ''
    ];
    if (c1) lines.push(`👑 بطل الأسبوع: ${c1.displayName} (${formatNum(c1.score)} نقطة)`);
    if (c2) lines.push(`🥈 المركز الثاني: ${c2.displayName} (${formatNum(c2.score)} نقطة)`);
    if (c3) lines.push(`🥉 المركز الثالث: ${c3.displayName} (${formatNum(c3.score)} نقطة)`);
    if (top[3]) lines.push(`🏅 الرابع: ${top[3].displayName} (${formatNum(top[3].score)} نقطة)`);
    if (top[4]) lines.push(`🏅 الخامس: ${top[4].displayName} (${formatNum(top[4].score)} نقطة)`);

    const activeRecs = (summary.records || []).filter(r => r.score > 0);
    if (activeRecs.length) {
      lines.push('');
      lines.push('🎮 ملوك الأرقام القياسية (الفردية):');
      activeRecs.forEach(r => {
        lines.push(`${r.icon} ${r.label}: ${r.holder} (${formatNum(r.score)} نقطة)`);
      });
    }
    lines.push('');
    lines.push('ألف مبروك لأبطالنا 🔥 ومين بيخطف التاج الجمعة الجاية؟ 👇');
    return lines.join('\n');
  }

  // ================= Royal 1080×1350 Canvas Poster Renderer =================
  function loadImgSafe(src) {
    return new Promise(resolve => {
      try {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        const t = setTimeout(() => resolve(null), 2200);
        img.onload = () => { clearTimeout(t); resolve(img); };
        img.onerror = () => { clearTimeout(t); resolve(null); };
        img.src = src;
      } catch (e) {
        resolve(null);
      }
    });
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function fitText(ctx, text, maxW) {
    const str = String(text || '');
    if (ctx.measureText(str).width <= maxW) return str;
    let out = str;
    while (out.length > 1 && ctx.measureText(out + '…').width > maxW) {
      out = out.slice(0, -1);
    }
    return out + '…';
  }

  async function generatePosterDataUrl(summary) {
    if (typeof document === 'undefined') return '';
    try {
      if (document.fonts) {
        await Promise.race([
          Promise.all([
            document.fonts.load('700 66px "GE SS Two"'),
            document.fonts.load('500 28px "GE SS Two"'),
            document.fonts.load('400 24px "GE SS Two"'),
            document.fonts.ready
          ]),
          new Promise(r => setTimeout(r, 1500))
        ]);
      }
    } catch (e) {}

    const W = 1080;
    const H = 1400;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    // True Arabic RTL rendering + Official Dar Sarrah corporate font (GE SS Two)
    ctx.direction = 'rtl';
    const FONT_UI = '"GE SS Two", "IBM Plex Sans Arabic", "Tajawal", sans-serif';

    // 1) Deep Saudi Energy Royal Navy Backdrop
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#000C26');
    bg.addColorStop(0.45, '#001F5E');
    bg.addColorStop(0.85, '#001645');
    bg.addColorStop(1, '#000D2B');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Ambient Radial Spotlights (Gold top, Turquoise/Emerald bottom corners)
    const goldGlow = ctx.createRadialGradient(W / 2, 165, 20, W / 2, 230, 560);
    goldGlow.addColorStop(0, 'rgba(253, 230, 138, 0.28)');
    goldGlow.addColorStop(0.45, 'rgba(245, 158, 11, 0.08)');
    goldGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = goldGlow;
    ctx.fillRect(0, 0, W, H);

    const cyanGlow = ctx.createRadialGradient(140, H - 150, 10, 140, H - 150, 420);
    cyanGlow.addColorStop(0, 'rgba(0, 181, 226, 0.22)');
    cyanGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = cyanGlow;
    ctx.fillRect(0, 0, W, H);

    const greenGlow = ctx.createRadialGradient(W - 140, H - 160, 10, W - 140, H - 160, 380);
    greenGlow.addColorStop(0, 'rgba(0, 255, 134, 0.14)');
    greenGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = greenGlow;
    ctx.fillRect(0, 0, W, H);

    // Subtle geometric lattice accent in background
    ctx.save();
    ctx.strokeStyle = 'rgba(253, 230, 138, 0.04)';
    ctx.lineWidth = 1.2;
    for (let x = -H; x < W + H; x += 96) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + H, H); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + H, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    ctx.restore();

    // Subtle Gold Sparkles (kept away from text areas)
    const sparkles = [
      [130, 180, 4.5, 0.65], [950, 200, 5.5, 0.7], [150, 370, 3.2, 0.45],
      [930, 360, 3.8, 0.55], [100, 620, 3.5, 0.4], [980, 580, 4, 0.45],
      [250, 125, 3, 0.45], [830, 125, 3.5, 0.5]
    ];
    sparkles.forEach(([sx, sy, sr, op]) => {
      ctx.save();
      ctx.fillStyle = `rgba(253, 230, 138, ${op})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    // Double Royal Gold Frame
    ctx.save();
    roundRectPath(ctx, 28, 28, W - 56, H - 56, 36);
    const frameGrad = ctx.createLinearGradient(0, 28, W, H - 28);
    frameGrad.addColorStop(0, 'rgba(253, 230, 138, 0.62)');
    frameGrad.addColorStop(0.5, 'rgba(245, 158, 11, 0.30)');
    frameGrad.addColorStop(1, 'rgba(0, 181, 226, 0.48)');
    ctx.strokeStyle = frameGrad;
    ctx.lineWidth = 3;
    ctx.stroke();

    roundRectPath(ctx, 42, 42, W - 84, H - 84, 28);
    ctx.strokeStyle = 'rgba(253, 230, 138, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // 2) Top Crest + Dar Sarrah Mark (y: 58..138)
    const markImg = await loadImgSafe('../assets/dar-sarrah-mark-se.png');
    ctx.save();
    ctx.beginPath();
    ctx.arc(W / 2, 98, 40, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.98)';
    ctx.shadowColor = 'rgba(245, 158, 11, 0.45)';
    ctx.shadowBlur = 24;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#FDE68A';
    ctx.stroke();
    ctx.restore();

    if (markImg) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(W / 2, 98, 34, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(markImg, W / 2 - 28, 98 - 28, 56, 56);
      ctx.restore();
    } else {
      ctx.fillStyle = '#001F5E';
      ctx.font = `700 32px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🏆', W / 2, 100);
    }

    // Pill: دار سَرَّة • لوحة الشرف الأسبوعية (y: 154..198)
    ctx.save();
    roundRectPath(ctx, W / 2 - 245, 154, 490, 44, 22);
    ctx.fillStyle = 'rgba(253, 230, 138, 0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(253, 230, 138, 0.50)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#FEF3C7';
    ctx.font = `500 22px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✨  دار سَرَّة  •  لوحة الشرف الأسبوعية  ✨', W / 2, 177);
    ctx.restore();

    // Main Metallic Gold Headline in GE SS Two Bold (y: 248)
    ctx.save();
    const titleGrad = ctx.createLinearGradient(0, 212, 0, 286);
    titleGrad.addColorStop(0, '#FFFBEB');
    titleGrad.addColorStop(0.5, '#FDE68A');
    titleGrad.addColorStop(1, '#F59E0B');
    ctx.fillStyle = titleGrad;
    ctx.font = `700 66px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(245, 158, 11, 0.35)';
    ctx.shadowBlur = 18;
    ctx.fillText('أبطال الأسبوع 🏆', W / 2, 248);
    ctx.restore();

    // Week subtitle with crisp visibility & clear breathing room below (y: 308)
    ctx.fillStyle = '#E2E8F0';
    ctx.font = `500 24px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`أسبوع ${summary.labelAr}  •  مجموع التحديات اليومية الخمس`, W / 2, 308);

    // 3) 3-Step Glowing Royal Podium (#2 Right, #1 Center Elevated, #3 Left) — All end cleanly at y = 824!
    const top = summary.top5 || [];
    const slots = [
      { item: top[1] || null, cx: 836, pedTop: 582, pedH: 242, pedW: 264, avR: 46, medal: '🥈', rankLabel: 'المركز الثاني', style: 'silver' },
      { item: top[0] || null, cx: 540, pedTop: 542, pedH: 282, pedW: 304, avR: 56, medal: '👑', rankLabel: '🥇 بطل الأسبوع', style: 'gold' },
      { item: top[2] || null, cx: 244, pedTop: 600, pedH: 224, pedW: 264, avR: 44, medal: '🥉', rankLabel: 'المركز الثالث', style: 'bronze' }
    ];

    slots.forEach(sl => {
      const px = sl.cx - sl.pedW / 2;
      const avY = sl.pedTop - sl.avR - 16;

      // Pedestal card
      ctx.save();
      roundRectPath(ctx, px, sl.pedTop, sl.pedW, sl.pedH, 26);
      const pGrad = ctx.createLinearGradient(0, sl.pedTop, 0, sl.pedTop + sl.pedH);
      if (sl.style === 'gold') {
        pGrad.addColorStop(0, 'rgba(253, 230, 138, 0.32)');
        pGrad.addColorStop(1, 'rgba(217, 119, 6, 0.18)');
        ctx.shadowColor = 'rgba(245, 158, 11, 0.36)';
        ctx.shadowBlur = 28;
      } else if (sl.style === 'silver') {
        pGrad.addColorStop(0, 'rgba(226, 232, 240, 0.24)');
        pGrad.addColorStop(1, 'rgba(100, 116, 139, 0.14)');
      } else {
        pGrad.addColorStop(0, 'rgba(251, 146, 60, 0.24)');
        pGrad.addColorStop(1, 'rgba(154, 52, 18, 0.15)');
      }
      ctx.fillStyle = pGrad;
      ctx.fill();
      ctx.lineWidth = sl.style === 'gold' ? 2.8 : 2;
      ctx.strokeStyle = sl.style === 'gold' ? 'rgba(253, 230, 138, 0.85)' : sl.style === 'silver' ? 'rgba(226, 232, 240, 0.52)' : 'rgba(253, 186, 116, 0.48)';
      ctx.stroke();
      ctx.restore();

      // Avatar circle
      ctx.save();
      ctx.beginPath();
      ctx.arc(sl.cx, avY, sl.avR, 0, Math.PI * 2);
      const avGrad = ctx.createLinearGradient(sl.cx - sl.avR, avY - sl.avR, sl.cx + sl.avR, avY + sl.avR);
      if (sl.style === 'gold') {
        avGrad.addColorStop(0, '#FFF7D6');
        avGrad.addColorStop(0.5, '#F59E0B');
        avGrad.addColorStop(1, '#B45309');
        ctx.shadowColor = 'rgba(245, 158, 11, 0.65)';
        ctx.shadowBlur = 24;
      } else if (sl.style === 'silver') {
        avGrad.addColorStop(0, '#F8FAFC');
        avGrad.addColorStop(1, '#64748B');
      } else {
        avGrad.addColorStop(0, '#FDBA74');
        avGrad.addColorStop(1, '#9A3412');
      }
      ctx.fillStyle = avGrad;
      ctx.fill();
      ctx.lineWidth = sl.style === 'gold' ? 4 : 3;
      ctx.strokeStyle = sl.style === 'gold' ? '#FEF3C7' : sl.style === 'silver' ? '#E2E8F0' : '#FED7AA';
      ctx.stroke();
      ctx.restore();

      // Crown / Medal floating cleanly ABOVE avatar with generous space below subtitle
      ctx.font = `700 ${sl.style === 'gold' ? 44 : 36}px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(sl.medal, sl.cx, avY - sl.avR - 28);

      // Initial inside avatar (uppercase for Latin letters)
      const rawInit = sl.item ? (Array.from(sl.item.displayName)[0] || '★') : '؟';
      const initial = rawInit.toUpperCase();
      ctx.fillStyle = sl.style === 'gold' ? '#001338' : '#FFFFFF';
      ctx.font = `700 ${sl.style === 'gold' ? 44 : 36}px ${FONT_UI}`;
      ctx.fillText(initial, sl.cx, avY + 3);

      // Rank Label inside pedestal
      ctx.fillStyle = sl.style === 'gold' ? '#FEF3C7' : sl.style === 'silver' ? '#F1F5F9' : '#FFEDD5';
      ctx.font = `500 ${sl.style === 'gold' ? 23 : 20}px ${FONT_UI}`;
      ctx.fillText(sl.rankLabel, sl.cx, sl.pedTop + 38);

      // Member Name (bright crisp white)
      const nameStr = sl.item ? sl.item.displayName : '—';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${sl.style === 'gold' ? 38 : 32}px ${FONT_UI}`;
      ctx.fillText(fitText(ctx, nameStr, sl.pedW - 28), sl.cx, sl.pedTop + (sl.style === 'gold' ? 96 : 84));

      // Score Pill + Sub-meta (all safely inside pedTop + pedH with >= 26px bottom padding!)
      if (sl.item) {
        const pillW = sl.style === 'gold' ? 214 : 184;
        const pillH = sl.style === 'gold' ? 52 : 46;
        const pillY = sl.pedTop + (sl.style === 'gold' ? 138 : (sl.style === 'silver' ? 124 : 118));
        ctx.save();
        roundRectPath(ctx, sl.cx - pillW / 2, pillY, pillW, pillH, 26);
        if (sl.style === 'gold') {
          const sg = ctx.createLinearGradient(sl.cx - pillW / 2, 0, sl.cx + pillW / 2, 0);
          sg.addColorStop(0, '#F59E0B');
          sg.addColorStop(1, '#FDE68A');
          ctx.fillStyle = sg;
        } else {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
        }
        ctx.fill();
        ctx.restore();

        ctx.fillStyle = sl.style === 'gold' ? '#001338' : '#FFFFFF';
        ctx.font = `700 ${sl.style === 'gold' ? 29 : 25}px ${FONT_UI}`;
        ctx.fillText(formatNum(sl.item.score), sl.cx, pillY + pillH / 2 + 2);

        ctx.fillStyle = sl.style === 'gold' ? '#FEF3C7' : '#E2E8F0';
        ctx.font = `500 ${sl.style === 'gold' ? 20 : 18}px ${FONT_UI}`;
        const subMeta = sl.item.plays ? `نقطة  •  ${sl.item.plays} جولة` : 'نقطة';
        ctx.fillText(subMeta, sl.cx, pillY + pillH + 28);
      }
    });

    // 4) Ranks #4 & #5 Honor Chips (y: 850..936)
    let cursorY = 850;
    if (top[3] || top[4]) {
      const chips = [top[3], top[4]].filter(Boolean);
      const chipGap = 24;
      const totalRowW = W - 140;
      const chipW = chips.length === 2 ? (totalRowW - chipGap) / 2 : 500;
      const startX = (W - (chipW * chips.length + chipGap * (chips.length - 1))) / 2;

      chips.forEach((c, idx) => {
        // Put #4 on the right and #5 on the left (natural RTL reading order)
        const drawX = chips.length === 2
          ? (idx === 0 ? startX + chipW + chipGap : startX)
          : startX;
        ctx.save();
        roundRectPath(ctx, drawX, cursorY, chipW, 86, 22);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(253, 230, 138, 0.36)';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.restore();

        // Rank badge on right
        ctx.save();
        roundRectPath(ctx, drawX + chipW - 74, cursorY + 18, 56, 50, 14);
        ctx.fillStyle = 'rgba(253, 230, 138, 0.22)';
        ctx.fill();
        ctx.fillStyle = '#FEF3C7';
        ctx.font = `700 24px ${FONT_UI}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`#${c.rank}`, drawX + chipW - 46, cursorY + 44);
        ctx.restore();

        // Name (right-aligned next to rank badge)
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 28px ${FONT_UI}`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(fitText(ctx, c.displayName, chipW - 250), drawX + chipW - 90, cursorY + 44);

        // Score (left-aligned, proper RTL "23,964 نقطة")
        ctx.fillStyle = '#7DD3FC';
        ctx.font = `700 25px ${FONT_UI}`;
        ctx.textAlign = 'left';
        ctx.fillText(`${formatNum(c.score)} نقطة`, drawX + 24, cursorY + 44);
      });
      cursorY += 114;
    } else {
      cursorY += 20;
    }

    // 5) Individual Games Record Holders Panel («🎮 ملوك الأرقام القياسية», y: 964..1212)
    const recs = summary.records || [];
    if (recs.length) {
      const boxX = 70;
      const boxW = W - 140;
      const boxH = 244;
      ctx.save();
      roundRectPath(ctx, boxX, cursorY, boxW, boxH, 26);
      const rBg = ctx.createLinearGradient(boxX, cursorY, boxX + boxW, cursorY + boxH);
      rBg.addColorStop(0, 'rgba(0, 102, 204, 0.24)');
      rBg.addColorStop(1, 'rgba(0, 19, 56, 0.62)');
      ctx.fillStyle = rBg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 181, 226, 0.48)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      // Section Header
      ctx.fillStyle = '#FEF3C7';
      ctx.font = `700 27px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🎮  ملوك الأرقام القياسية (الألعاب الفردية)', W / 2, cursorY + 42);

      const gap = 22;
      const innerW = boxW - 48;
      const colW = (innerW - gap * (recs.length - 1)) / recs.length;
      const cardY = cursorY + 78;
      const cardH = 142;

      recs.forEach((r, idx) => {
        const revIdx = (recs.length - 1) - idx;
        const cx = boxX + 24 + revIdx * (colW + gap);
        ctx.save();
        roundRectPath(ctx, cx, cardY, colW, cardH, 20);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();

        const midX = cx + colW / 2;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        ctx.fillStyle = '#BAE6FD';
        ctx.font = `500 23px ${FONT_UI}`;
        ctx.fillText(`${r.icon} ${r.label}`, midX, cardY + 34);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 32px ${FONT_UI}`;
        ctx.fillText(fitText(ctx, r.holder, colW - 24), midX, cardY + 78);

        ctx.fillStyle = '#00FF86';
        ctx.font = `700 23px ${FONT_UI}`;
        ctx.fillText(r.score > 0 ? `🏆 ${formatNum(r.score)} نقطة` : '—', midX, cardY + 116);
      });
    }

    // 6) Saudi Energy Signature Wave + Streak Honor Footer (y: 1248..1340)
    const waveY = H - 148;
    ctx.save();
    const waveGrad = ctx.createLinearGradient(80, 0, W - 80, 0);
    waveGrad.addColorStop(0, '#0066CC');
    waveGrad.addColorStop(0.5, '#00B5E2');
    waveGrad.addColorStop(1, '#00FF86');
    ctx.strokeStyle = waveGrad;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(80, waveY);
    ctx.bezierCurveTo(320, waveY - 26, 720, waveY + 26, W - 80, waveY - 8);
    ctx.stroke();
    ctx.restore();

    // Streak Hero + Dar Sarrah brand footer
    ctx.textBaseline = 'middle';
    if (summary.streakHero) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#FEF3C7';
      ctx.font = `700 23px ${FONT_UI}`;
      const dLabel = summary.streakHero.daysLabel || `${summary.streakHero.days} أيام`;
      ctx.fillText(fitText(ctx, `🔥 أطول التزام: ${summary.streakHero.displayName} (${dLabel})`, 580), W - 80, H - 86);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#00FF86';
      ctx.font = `700 23px ${FONT_UI}`;
      ctx.fillText('دار سَرَّة  •  بيت العائلة الرقمي', 80, H - 86);
    } else {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#00FF86';
      ctx.font = `700 25px ${FONT_UI}`;
      ctx.fillText('دار سَرَّة  •  بيت العائلة الرقمي', W / 2, H - 86);
    }

    return canvas.toDataURL('image/jpeg', 0.93);
  }

  function getSaudiClockNow() {
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Riyadh',
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).formatToParts(new Date());
      const wd = (parts.find(p => p.type === 'weekday') || {}).value || '';
      const hr = parseInt((parts.find(p => p.type === 'hour') || {}).value || '12', 10);
      const mn = parseInt((parts.find(p => p.type === 'minute') || {}).value || '1', 10);
      return { isFriday: wd === 'Fri', hour: isNaN(hr) ? 12 : hr, minute: isNaN(mn) ? 1 : mn };
    } catch (e) {
      const d = new Date(Date.now() + 3 * 3600000);
      return { isFriday: d.getUTCDay() === 5, hour: d.getUTCHours(), minute: d.getUTCMinutes() };
    }
  }

  // ================= Automatic Friday Publish (12:01 AM Riyadh Time, Race-Free) =================
  async function maybeAutoPublishLastWeek() {
    if (autoCheckRan) return;
    if (!DarState.state.currentUser || !window.DarAPI || !DarAPI.publishWeeklyChampionsPost) return;

    // Trigger cleanly starting at 12:01 AM Friday Riyadh time (so week rollover completes cleanly)
    const clk = getSaudiClockNow();
    if (clk.isFriday && clk.hour === 0 && clk.minute < 1) return;

    autoCheckRan = true;

    try {
      const prevSummary = computeWeekSummary(-1);
      if (!prevSummary.ranked.length) return; // Nothing played last week
      if (prevSummary.publishedInfo && prevSummary.publishedInfo.published) return; // Already published!

      const dataUrl = await generatePosterDataUrl(prevSummary);
      const top = prevSummary.top5;
      const champion = top[0];
      const res = await DarAPI.publishWeeklyChampionsPost({
        weekKey: prevSummary.weekKey,
        weekLabel: prevSummary.labelAr,
        title: `🏆 تتويج أبطال الأسبوع (${prevSummary.labelAr})`,
        body: buildDefaultCaption(prevSummary),
        imageDataUrl: dataUrl,
        championMeta: {
          championMember: champion.memberName,
          championDisplay: champion.displayName,
          championScore: champion.score,
          top3Names: top.slice(0, 3).map(x => x.displayName),
          records: prevSummary.records
        },
        forceManual: false
      });

      if (res && !res.alreadyPublished && window.DarApp && DarApp.refreshData) {
        DarApp.refreshData(false);
      }
    } catch (e) {
      // Silent fail so member experience is never interrupted
    }
  }

  // ================= Royal Champion Banner in Games Hub =================
  function renderHubChampionBanner() {
    const latest = getLatestCrown();
    if (!latest) return '';
    const pubMs = Date.parse(latest.publishedAt || '');
    if (pubMs && (Date.now() - pubMs) > 8 * 86400000) return '';
    const postId = latest.postId || '';
    return `
      <div class="weekly-crown-hub-banner">
        <div class="weekly-crown-hub-main">
          <div class="weekly-crown-hub-ico">👑</div>
          <div style="min-width:0;flex:1;">
            <div class="weekly-crown-hub-eyebrow">حامل لقب الأسبوع (${DarState.esc(latest.weekLabel || 'الأسبوع الماضي')})</div>
            <div class="weekly-crown-hub-name">
              <span>${DarState.esc(latest.championDisplay || DarState.displayName(latest.championMember))}</span>
              <span class="weekly-crown-hub-pts">${formatNum(latest.championScore)} نقطة</span>
            </div>
            <div class="weekly-crown-hub-sub">هل تقدر تنتزع التاج قبل الجمعة؟ 🔥</div>
          </div>
        </div>
        <button type="button" class="weekly-crown-hub-btn" onclick="DarWeeklyCrown.openCrowningPost('${DarState.esc(String(postId))}')">
          البوستر ↗
        </button>
      </div>
    `;
  }

  function openCrowningPost(postId) {
    if (!window.DarApp || !DarApp.switchTab) return;
    DarApp.switchTab('news');
    if (postId && window.DarViews && DarViews.DarHub && DarViews.DarHub.focusMemoryById) {
      setTimeout(() => DarViews.DarHub.focusMemoryById(postId), 240);
    }
  }

  // ================= Admin Preview & Publish Studio Sheet =================
  async function openAdminStudioSheet(initialOffset = null) {
    if (!DarState.isAdmin()) {
      DarUI.toast('هذه الميزة مخصصة للأدمن فقط');
      return;
    }
    if (initialOffset === -1 || initialOffset === 0) {
      // Smart default: if opening with 0 and current week has 0 players while last week has unpublished players, default to last week!
      if (initialOffset === 0) {
        const cur = computeWeekSummary(0);
        const prev = computeWeekSummary(-1);
        if (!cur.ranked.length && prev.ranked.length && !(prev.publishedInfo && prev.publishedInfo.published)) {
          studioOffset = -1;
        } else {
          studioOffset = 0;
        }
      } else {
        studioOffset = -1;
      }
    } else {
      const prev = computeWeekSummary(-1);
      studioOffset = (prev.ranked.length && !(prev.publishedInfo && prev.publishedInfo.published)) ? -1 : 0;
    }
    renderStudioSheet();
  }

  async function renderStudioSheet() {
    const summary = computeWeekSummary(studioOffset);
    lastGeneratedSummary = summary;
    lastGeneratedDataUrl = '';

    const hasPlayers = summary.ranked.length > 0;
    const isPub = Boolean(summary.publishedInfo && summary.publishedInfo.published);
    const captionText = hasPlayers
      ? buildDefaultCaption(summary)
      : 'لا توجد نقاط مسجلة في التحديات اليومية الخمس لهذا الأسبوع بعد.';

    const html = `
      <div class="stack-md">
        <div class="segmented">
          <button type="button" class="segmented-btn ${studioOffset === 0 ? 'active' : ''}" onclick="DarWeeklyCrown.switchStudioWeek(0)">
            🔥 الأسبوع الحالي (${DarState.esc(computeWeekSummary(0).labelAr)})
          </button>
          <button type="button" class="segmented-btn ${studioOffset === -1 ? 'active' : ''}" onclick="DarWeeklyCrown.switchStudioWeek(-1)">
            🗓️ الأسبوع الماضي (${DarState.esc(computeWeekSummary(-1).labelAr)})
          </button>
        </div>

        <div class="row-between" style="background:var(--bg-subtle);padding:8px 12px;border-radius:12px;font-size:12px;">
          <span>الحساب: <strong>التحديات اليومية الـ 5 + أرقام الفردية</strong></span>
          <span class="badge ${isPub ? 'badge-success' : 'badge-gold'}">${isPub ? '✓ تم نشره سابقاً' : 'لم يُنشر بعد'}</span>
        </div>

        <div id="weeklyCrownPreviewBox" style="width:100%;min-height:220px;border-radius:20px;overflow:hidden;background:#001338;display:flex;align-items:center;justify-content:center;border:1.5px solid rgba(245,158,11,0.45);">
          <div style="color:#FDE68A;font-size:13px;font-weight:700;padding:24px;text-align:center;">✨ جارٍ تصميم البوستر الفخم بدقة عالية...</div>
        </div>

        <div class="field">
          <label class="field-label" for="weeklyCrownCaption">كلمة التهنئة المرفقة في «أخبارنا»</label>
          <textarea id="weeklyCrownCaption" class="textarea" rows="4" style="font-size:13px;line-height:1.65;">${DarState.esc(captionText)}</textarea>
        </div>

        <div class="stack-sm">
          ${isPub && summary.publishedInfo && summary.publishedInfo.postId ? `
            <button type="button" id="weeklyCrownReplaceBtn" class="btn btn-gold btn-block" style="padding:13px;" ${!hasPlayers ? 'disabled' : ''} onclick="DarWeeklyCrown.replacePublishedPosterFromStudio()">
              🔄 تحديث صورة المنشور الحالي بهذه النسخة (بدون تكرار)
            </button>
          ` : ''}
          <button type="button" id="weeklyCrownPubBtn" class="btn btn-primary btn-block" style="padding:13px;" ${!hasPlayers ? 'disabled' : ''} onclick="DarWeeklyCrown.publishFromStudio()">
            🚀 ${isPub ? 'نشر بوست جديد في «أخبارنا» + إشعار' : 'نشر البوستر في «أخبارنا» + إشعار العائلة'}
          </button>
          <button type="button" class="btn btn-whatsapp btn-block" ${!hasPlayers ? 'disabled' : ''} onclick="DarWeeklyCrown.sharePosterFromStudio()">
            📤 حفظ / مشاركة صورة البوستر للواتساب
          </button>
        </div>

        <p class="text-xs text-muted" style="margin:0;text-align:center;line-height:1.6;">
          💡 ملاحظة: إذا لم تنشره يدوياً ليلة الخميس، سيقوم النظام بنشره تلقائياً الساعة 12:01 صباح الجمعة بدون أي تكرار.
        </p>
      </div>
    `;

    DarUI.openSheet({
      title: '🏆 استوديو تتويج أبطال الأسبوع',
      subtitle: `أسبوع ${summary.labelAr} • ${summary.ranked.length} مشارك في التحديات اليومية`,
      html
    });

    try {
      const url = await generatePosterDataUrl(summary);
      lastGeneratedDataUrl = url;
      const box = document.getElementById('weeklyCrownPreviewBox');
      if (box && url) {
        box.innerHTML = `<img src="${url}" alt="بوستر أبطال الأسبوع" style="width:100%;height:auto;display:block;" />`;
      }
    } catch (e) {
      const box = document.getElementById('weeklyCrownPreviewBox');
      if (box) box.innerHTML = `<div style="color:#FCA5A5;font-size:12.5px;padding:18px;text-align:center;">تعذر توليد المعاينة: ${DarState.esc(e.message)}</div>`;
    }
  }

  function switchStudioWeek(offset) {
    studioOffset = Number(offset) === -1 ? -1 : 0;
    renderStudioSheet();
  }

  async function replacePublishedPosterFromStudio() {
    const summary = lastGeneratedSummary || computeWeekSummary(studioOffset);
    const postId = summary && summary.publishedInfo && summary.publishedInfo.postId;
    if (!postId) {
      DarUI.toast('لا يوجد منشور سابق لتحديث صورته');
      return;
    }
    const btn = document.getElementById('weeklyCrownReplaceBtn');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ جارٍ تحديث صورة البوستر...'; }
    try {
      const dataUrl = lastGeneratedDataUrl || await generatePosterDataUrl(summary);
      await DarAPI.updateWeeklyChampionsPosterImage(postId, summary.weekKey, dataUrl);
      DarUI.closeSheet();
      DarUI.playSound('correct');
      DarUI.toast('✓ تم تحديث صورة بوستر التتويج في «أخبارنا» بنجاح!');
      if (window.DarApp && DarApp.refreshData) {
        await DarApp.refreshData(false);
      }
      openCrowningPost(postId);
    } catch (e) {
      DarUI.toast(e.message || 'تعذر تحديث الصورة');
      if (btn) { btn.disabled = false; btn.textContent = '🔄 تحديث صورة المنشور الحالي بهذه النسخة (بدون تكرار)'; }
    }
  }

  async function publishFromStudio() {
    const summary = lastGeneratedSummary || computeWeekSummary(studioOffset);
    if (!summary.ranked.length) {
      DarUI.toast('لا يوجد لاعبون لهذا الأسبوع بعد');
      return;
    }
    const btn = document.getElementById('weeklyCrownPubBtn');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ جارٍ رفع البوستر وإرسال الإشعار...'; }

    try {
      const dataUrl = lastGeneratedDataUrl || await generatePosterDataUrl(summary);
      const captionEl = document.getElementById('weeklyCrownCaption');
      const customBody = captionEl ? captionEl.value.trim() : buildDefaultCaption(summary);
      const top = summary.top5;
      const champion = top[0];

      const res = await DarAPI.publishWeeklyChampionsPost({
        weekKey: summary.weekKey,
        weekLabel: summary.labelAr,
        title: `🏆 تتويج أبطال الأسبوع (${summary.labelAr})`,
        body: customBody || buildDefaultCaption(summary),
        imageDataUrl: dataUrl,
        championMeta: {
          championMember: champion.memberName,
          championDisplay: champion.displayName,
          championScore: champion.score,
          top3Names: top.slice(0, 3).map(x => x.displayName),
          records: summary.records
        },
        forceManual: true
      });

      DarUI.closeSheet();
      DarUI.playSound('correct');
      DarUI.celebrate();
      DarUI.toast('🎉 تم نشر بوستر أبطال الأسبوع في «أخبارنا» وإشعار العائلة!');
      if (window.DarApp && DarApp.refreshData) {
        await DarApp.refreshData(false);
      }
      if (res && res.postId) {
        openCrowningPost(res.postId);
      }
    } catch (e) {
      DarUI.toast(e.message || 'تعذر نشر البوستر');
      if (btn) { btn.disabled = false; btn.textContent = '🚀 نشر البوستر في «أخبارنا» + إشعار العائلة'; }
    }
  }

  async function sharePosterFromStudio() {
    try {
      const summary = lastGeneratedSummary || computeWeekSummary(studioOffset);
      const dataUrl = lastGeneratedDataUrl || await generatePosterDataUrl(summary);
      if (!dataUrl) { DarUI.toast('انتظر ثانية لتجهيز الصورة'); return; }
      const captionEl = document.getElementById('weeklyCrownCaption');
      const caption = captionEl ? captionEl.value.trim() : buildDefaultCaption(summary);

      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const file = new File([blob], `dar-sarrah-champions-${summary.weekKey}.jpg`, { type: 'image/jpeg' });

      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `أبطال أسبوع دار سَرَّة (${summary.labelAr})`,
          text: caption,
          files: [file]
        });
        return;
      }

      // Desktop/fallback: download image + open WhatsApp text share
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `dar-sarrah-champions-${summary.weekKey}.jpg`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      DarUI.toast('تم حفظ صورة البوستر في جهازك ✓');
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      DarUI.toast('تعذر مشاركة الصورة');
    }
  }

  return {
    DAILY_FIVE_KEYS,
    computeWeekSummary,
    getLatestCrown,
    isCurrentWeeklyChampion,
    generatePosterDataUrl,
    maybeAutoPublishLastWeek,
    renderHubChampionBanner,
    openCrowningPost,
    openAdminStudioSheet,
    switchStudioWeek,
    replacePublishedPosterFromStudio,
    publishFromStudio,
    sharePosterFromStudio
  };
})();
