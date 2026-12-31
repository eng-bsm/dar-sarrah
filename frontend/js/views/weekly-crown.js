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
        const meta = (window.DarAPI && DarAPI.parseScoreDetails)
          ? DarAPI.parseScoreDetails(g.details)
          : { playsCount: 1 };
        playsMap[name] = (playsMap[name] || 0) + (meta.playsCount > 0 ? meta.playsCount : 1);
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
      if (document.fonts && document.fonts.ready) {
        await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 900))]);
      }
    } catch (e) {}

    const W = 1080;
    const H = 1350;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    const FONT_UI = '"IBM Plex Sans Arabic", "Tajawal", sans-serif';
    const FONT_ROYAL = '"Amiri", "IBM Plex Sans Arabic", serif';

    // 1) Deep Saudi Energy Royal Navy Backdrop
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#000C26');
    bg.addColorStop(0.45, '#001F5E');
    bg.addColorStop(0.85, '#001645');
    bg.addColorStop(1, '#000D2B');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Ambient Radial Spotlights (Gold top, Turquoise/Emerald bottom corners)
    const goldGlow = ctx.createRadialGradient(W / 2, 170, 20, W / 2, 230, 560);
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
    ctx.strokeStyle = 'rgba(253, 230, 138, 0.045)';
    ctx.lineWidth = 1.2;
    for (let x = -H; x < W + H; x += 96) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + H, H); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + H, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    ctx.restore();

    // Subtle Gold Sparkles
    const sparkles = [
      [140, 190, 4.5, 0.65], [935, 220, 5.5, 0.7], [240, 330, 3.2, 0.45],
      [830, 310, 3.8, 0.55], [105, 590, 3.5, 0.4], [970, 540, 4, 0.45],
      [350, 145, 3, 0.5], [730, 135, 3.5, 0.55], [540, 305, 4, 0.5]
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
    frameGrad.addColorStop(0, 'rgba(253, 230, 138, 0.58)');
    frameGrad.addColorStop(0.5, 'rgba(245, 158, 11, 0.28)');
    frameGrad.addColorStop(1, 'rgba(0, 181, 226, 0.45)');
    ctx.strokeStyle = frameGrad;
    ctx.lineWidth = 3;
    ctx.stroke();

    roundRectPath(ctx, 42, 42, W - 84, H - 84, 28);
    ctx.strokeStyle = 'rgba(253, 230, 138, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // 2) Top Crest + Dar Sarrah Mark
    const markImg = await loadImgSafe('../assets/dar-sarrah-mark-se.png');
    ctx.save();
    ctx.beginPath();
    ctx.arc(W / 2, 108, 42, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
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
      ctx.arc(W / 2, 108, 36, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(markImg, W / 2 - 30, 108 - 30, 60, 60);
      ctx.restore();
    } else {
      ctx.fillStyle = '#001F5E';
      ctx.font = `700 34px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🏆', W / 2, 110);
    }

    // Pill: دار سَرَّة • لوحة الشرف الأسبوعية
    ctx.save();
    roundRectPath(ctx, W / 2 - 225, 166, 450, 44, 22);
    ctx.fillStyle = 'rgba(253, 230, 138, 0.13)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(253, 230, 138, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#FDE68A';
    ctx.font = `700 22px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✨  دار سَرَّة  •  لوحة الشرف الأسبوعية  ✨', W / 2, 189);
    ctx.restore();

    // Main Metallic Gold Headline
    ctx.save();
    const titleGrad = ctx.createLinearGradient(0, 220, 0, 295);
    titleGrad.addColorStop(0, '#FFFBEB');
    titleGrad.addColorStop(0.5, '#FDE68A');
    titleGrad.addColorStop(1, '#F59E0B');
    ctx.fillStyle = titleGrad;
    ctx.font = `700 72px ${FONT_ROYAL}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(245, 158, 11, 0.35)';
    ctx.shadowBlur = 18;
    ctx.fillText('أبطال الأسبوع 🏆', W / 2, 260);
    ctx.restore();

    // Week subtitle
    ctx.fillStyle = 'rgba(226, 232, 240, 0.86)';
    ctx.font = `500 24px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`أسبوع ${summary.labelAr}  •  مجموع التحديات اليومية الخمس`, W / 2, 316);

    // 3) 3-Step Glowing Royal Podium (#2 Right, #1 Center Elevated, #3 Left)
    const top = summary.top5 || [];
    const slots = [
      { item: top[1] || null, cx: 830, pedTop: 520, pedH: 235, pedW: 266, avR: 50, medal: '🥈', rankLabel: 'المركز الثاني', style: 'silver' },
      { item: top[0] || null, cx: 540, pedTop: 455, pedH: 300, pedW: 300, avR: 62, medal: '👑', rankLabel: '🥇 بطل الأسبوع', style: 'gold' },
      { item: top[2] || null, cx: 250, pedTop: 552, pedH: 203, pedW: 266, avR: 48, medal: '🥉', rankLabel: 'المركز الثالث', style: 'bronze' }
    ];

    slots.forEach(sl => {
      const px = sl.cx - sl.pedW / 2;
      const avY = sl.pedTop - sl.avR - 18;

      // Pedestal card
      ctx.save();
      roundRectPath(ctx, px, sl.pedTop, sl.pedW, sl.pedH, 26);
      const pGrad = ctx.createLinearGradient(0, sl.pedTop, 0, sl.pedTop + sl.pedH);
      if (sl.style === 'gold') {
        pGrad.addColorStop(0, 'rgba(253, 230, 138, 0.34)');
        pGrad.addColorStop(1, 'rgba(217, 119, 6, 0.18)');
        ctx.shadowColor = 'rgba(245, 158, 11, 0.35)';
        ctx.shadowBlur = 28;
      } else if (sl.style === 'silver') {
        pGrad.addColorStop(0, 'rgba(226, 232, 240, 0.22)');
        pGrad.addColorStop(1, 'rgba(100, 116, 139, 0.12)');
      } else {
        pGrad.addColorStop(0, 'rgba(251, 146, 60, 0.22)');
        pGrad.addColorStop(1, 'rgba(154, 52, 18, 0.13)');
      }
      ctx.fillStyle = pGrad;
      ctx.fill();
      ctx.lineWidth = sl.style === 'gold' ? 2.8 : 2;
      ctx.strokeStyle = sl.style === 'gold' ? 'rgba(253, 230, 138, 0.82)' : sl.style === 'silver' ? 'rgba(226, 232, 240, 0.45)' : 'rgba(253, 186, 116, 0.42)';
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
        avGrad.addColorStop(0, '#F1F5F9');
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

      // Crown / Medal floating above avatar
      ctx.font = `700 ${sl.style === 'gold' ? 46 : 36}px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(sl.medal, sl.cx, avY - sl.avR - 26);

      // Initial inside avatar
      const initial = sl.item ? Array.from(sl.item.displayName)[0] || '★' : '؟';
      ctx.fillStyle = sl.style === 'gold' ? '#001338' : '#FFFFFF';
      ctx.font = `700 ${sl.style === 'gold' ? 46 : 36}px ${FONT_UI}`;
      ctx.fillText(initial, sl.cx, avY + 3);

      // Rank Label inside pedestal
      ctx.fillStyle = sl.style === 'gold' ? '#FDE68A' : sl.style === 'silver' ? '#E2E8F0' : '#FED7AA';
      ctx.font = `700 ${sl.style === 'gold' ? 23 : 20}px ${FONT_UI}`;
      ctx.fillText(sl.rankLabel, sl.cx, sl.pedTop + 42);

      // Member Name
      const nameStr = sl.item ? sl.item.displayName : '—';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${sl.style === 'gold' ? 38 : 31}px ${FONT_UI}`;
      ctx.fillText(fitText(ctx, nameStr, sl.pedW - 28), sl.cx, sl.pedTop + (sl.style === 'gold' ? 102 : 90));

      // Score Pill
      if (sl.item) {
        const pillW = sl.style === 'gold' ? 200 : 168;
        const pillH = sl.style === 'gold' ? 50 : 44;
        const pillY = sl.pedTop + (sl.style === 'gold' ? 148 : 128);
        ctx.save();
        roundRectPath(ctx, sl.cx - pillW / 2, pillY, pillW, pillH, 25);
        if (sl.style === 'gold') {
          const sg = ctx.createLinearGradient(sl.cx - pillW / 2, 0, sl.cx + pillW / 2, 0);
          sg.addColorStop(0, '#F59E0B');
          sg.addColorStop(1, '#FDE68A');
          ctx.fillStyle = sg;
        } else {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        }
        ctx.fill();
        ctx.restore();

        ctx.fillStyle = sl.style === 'gold' ? '#001338' : '#FFFFFF';
        ctx.font = `700 ${sl.style === 'gold' ? 28 : 24}px ${FONT_UI}`;
        ctx.fillText(`${formatNum(sl.item.score)}`, sl.cx, pillY + pillH / 2 + 1);

        ctx.fillStyle = sl.style === 'gold' ? '#FDE68A' : 'rgba(226, 232, 240, 0.78)';
        ctx.font = `600 ${sl.style === 'gold' ? 20 : 18}px ${FONT_UI}`;
        const subMeta = sl.style === 'gold' ? `نقطة  •  ${sl.item.plays} جولة` : 'نقطة';
        ctx.fillText(subMeta, sl.cx, pillY + pillH + 26);
      }
    });

    // 4) Ranks #4 & #5 Honor Chips (if present)
    let cursorY = 786;
    if (top[3] || top[4]) {
      const chips = [top[3], top[4]].filter(Boolean);
      const chipGap = 24;
      const totalRowW = W - 140;
      const chipW = chips.length === 2 ? (totalRowW - chipGap) / 2 : 480;
      const startX = (W - (chipW * chips.length + chipGap * (chips.length - 1))) / 2;

      chips.forEach((c, idx) => {
        // In RTL visually put #4 on the right and #5 on the left
        const drawX = chips.length === 2
          ? (idx === 0 ? startX + chipW + chipGap : startX)
          : startX;
        ctx.save();
        roundRectPath(ctx, drawX, cursorY, chipW, 82, 20);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(253, 230, 138, 0.28)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();

        // Rank badge on right
        ctx.save();
        roundRectPath(ctx, drawX + chipW - 72, cursorY + 17, 54, 48, 14);
        ctx.fillStyle = 'rgba(253, 230, 138, 0.18)';
        ctx.fill();
        ctx.fillStyle = '#FDE68A';
        ctx.font = `700 24px ${FONT_UI}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`#${c.rank}`, drawX + chipW - 45, cursorY + 42);
        ctx.restore();

        // Name (right-aligned next to rank badge)
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 28px ${FONT_UI}`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(fitText(ctx, c.displayName, chipW - 230), drawX + chipW - 88, cursorY + 42);

        // Score (left-aligned)
        ctx.fillStyle = '#7DD3FC';
        ctx.font = `700 26px ${FONT_UI}`;
        ctx.textAlign = 'left';
        ctx.fillText(`${formatNum(c.score)} نقطة`, drawX + 24, cursorY + 42);
      });
      cursorY += 108;
    } else {
      cursorY += 20;
    }

    // 5) Individual Games Record Holders Panel («🎮 ملوك الأرقام القياسية»)
    const recs = summary.records || [];
    if (recs.length) {
      const boxX = 70;
      const boxW = W - 140;
      const boxH = 228;
      ctx.save();
      roundRectPath(ctx, boxX, cursorY, boxW, boxH, 26);
      const rBg = ctx.createLinearGradient(boxX, cursorY, boxX + boxW, cursorY + boxH);
      rBg.addColorStop(0, 'rgba(0, 102, 204, 0.20)');
      rBg.addColorStop(1, 'rgba(0, 19, 56, 0.55)');
      ctx.fillStyle = rBg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 181, 226, 0.42)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      // Section Header
      ctx.fillStyle = '#FDE68A';
      ctx.font = `700 26px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🎮  ملوك الأرقام القياسية (الألعاب الفردية)', W / 2, cursorY + 40);

      const gap = 20;
      const innerW = boxW - 48;
      const colW = (innerW - gap * (recs.length - 1)) / recs.length;
      const cardY = cursorY + 74;
      const cardH = 132;

      recs.forEach((r, idx) => {
        // Draw right-to-left order
        const revIdx = (recs.length - 1) - idx;
        const cx = boxX + 24 + revIdx * (colW + gap);
        ctx.save();
        roundRectPath(ctx, cx, cardY, colW, cardH, 20);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();

        const midX = cx + colW / 2;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        ctx.fillStyle = '#7DD3FC';
        ctx.font = `700 22px ${FONT_UI}`;
        ctx.fillText(`${r.icon} ${r.label}`, midX, cardY + 32);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 30px ${FONT_UI}`;
        ctx.fillText(fitText(ctx, r.holder, colW - 24), midX, cardY + 72);

        ctx.fillStyle = '#00FF86';
        ctx.font = `700 22px ${FONT_UI}`;
        ctx.fillText(r.score > 0 ? `🏆 ${formatNum(r.score)} نقطة` : '—', midX, cardY + 108);
      });
    }

    // 6) Saudi Energy Signature Wave + Streak Honor Footer
    const waveY = H - 140;
    ctx.save();
    const waveGrad = ctx.createLinearGradient(80, 0, W - 80, 0);
    waveGrad.addColorStop(0, '#0066CC');
    waveGrad.addColorStop(0.5, '#00B5E2');
    waveGrad.addColorStop(1, '#00FF86');
    ctx.strokeStyle = waveGrad;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(80, waveY);
    ctx.bezierCurveTo(320, waveY - 26, 720, waveY + 26, W - 80, waveY - 8);
    ctx.stroke();
    ctx.restore();

    // Streak Hero + Dar Sarrah brand footer
    ctx.textBaseline = 'middle';
    if (summary.streakHero) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#FDE68A';
      ctx.font = `700 22px ${FONT_UI}`;
      const dLabel = summary.streakHero.daysLabel || `${summary.streakHero.days} أيام`;
      ctx.fillText(fitText(ctx, `🔥 أطول التزام: ${summary.streakHero.displayName} (${dLabel})`, 560), W - 80, H - 84);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#00FF86';
      ctx.font = `700 22px ${FONT_UI}`;
      ctx.fillText('دار سَرَّة  •  بيت العائلة الرقمي', 80, H - 84);
    } else {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#00FF86';
      ctx.font = `700 24px ${FONT_UI}`;
      ctx.fillText('دار سَرَّة  •  بيت العائلة الرقمي', W / 2, H - 84);
    }

    return canvas.toDataURL('image/jpeg', 0.92);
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
          <button type="button" id="weeklyCrownPubBtn" class="btn btn-primary btn-block" style="padding:13px;" ${!hasPlayers ? 'disabled' : ''} onclick="DarWeeklyCrown.publishFromStudio()">
            🚀 ${isPub ? 'إعادة نشر البوستر في «أخبارنا» + إشعار' : 'نشر البوستر في «أخبارنا» + إشعار العائلة'}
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
    publishFromStudio,
    sharePosterFromStudio
  };
})();
