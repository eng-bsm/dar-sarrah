/**
 * دار سَرَّة — Qattat View, 3-Step Creation Wizard (for ANY member), Private Scoping & WhatsApp Flows
 */
window.DarViews = window.DarViews || {};

window.DarViews.Qattat = (function () {
  let activeFilter = 'all'; // 'all' | 'open' | 'مجدولة' | 'غير مجدولة'
  let wizardState = null;
  let pickedReceipt = { dataUrl: '', mime: '', name: '' };

  function render() {
    const el = document.getElementById('view-qattat');
    if (!el || !DarState.state.currentUser) return;

    const isAdmin = DarState.isAdmin();
    const canCreate = DarState.canCreateQatta();
    const allVisible = isAdmin && DarState.state.adminShowAllQattat
      ? (DarState.state.data.qattat || [])
      : DarState.getVisibleQattat(false);

    const openList = allVisible.filter(q => q.status === 'مفتوحة');
    let filtered = allVisible.slice().reverse();
    if (activeFilter === 'open') filtered = filtered.filter(q => q.status === 'مفتوحة');
    else if (activeFilter !== 'all') filtered = filtered.filter(q => q.type === activeFilter);

    el.innerHTML = `
      <div class="row-between">
        <div>
          <h2 style="margin:0;font-size:19px;font-weight:700;">قطات دار سَرَّة</h2>
          <p class="text-xs text-muted" style="margin:2px 0 0;">
            ${isAdmin ? 'إدارة القطات المفتوحة وأرشيف 2026' : 'قطاتك المفتوحة وسجل مدفوعاتك في 2026'}
          </p>
        </div>
        ${canCreate ? `
          <button class="btn btn-primary btn-sm" onclick="DarViews.Qattat.openWizard()">
            ${DarIcons.get('plus', 16)}
            <span>قطة جديدة</span>
          </button>
        ` : `
          <button class="btn btn-soft btn-sm" onclick="DarViews.Qattat.openTransferSheet()">
            ${DarIcons.get('bank', 15)}
            <span>الآيبان</span>
          </button>
        `}
      </div>

      <div class="template-strip no-scrollbar">
        <button class="btn btn-xs ${activeFilter === 'all' ? 'btn-primary' : 'btn-soft'}" onclick="DarViews.Qattat.setFilter('all')">الكل (${allVisible.length})</button>
        <button class="btn btn-xs ${activeFilter === 'open' ? 'btn-primary' : 'btn-soft'}" onclick="DarViews.Qattat.setFilter('open')">المفتوحة (${openList.length})</button>
        <button class="btn btn-xs ${activeFilter === 'مجدولة' ? 'btn-primary' : 'btn-soft'}" onclick="DarViews.Qattat.setFilter('مجدولة')">مجدولة</button>
        <button class="btn btn-xs ${activeFilter === 'غير مجدولة' ? 'btn-primary' : 'btn-soft'}" onclick="DarViews.Qattat.setFilter('غير مجدولة')">غير مجدولة</button>
      </div>

      ${filtered.length === 0
        ? `<div class="card" style="text-align:center;padding:30px 18px;">
             <p class="font-bold" style="margin:0 0 6px;">لا توجد قطات في هذا القسم حالياً</p>
             ${isAdmin ? `<button class="btn btn-primary btn-sm" style="margin-top:8px;" onclick="DarViews.Qattat.openWizard()">+ إنشاء قطة جديدة</button>` : ''}
           </div>`
        : `<div class="stack-sm">${filtered.map(q => renderQattaCardHtml(q)).join('')}</div>`}
    `;
  }

  function renderQattaCardHtml(q) {
    const me = DarState.state.currentUser.name;
    const parts = DarState.getQattaParticipants(q);
    const pays = DarState.getQattaPayments(q.code);
    const approvedSet = new Set(pays.filter(p => p.status === 'معتمد').map(p => p.memberName));
    const pendingCount = pays.filter(p => p.status === 'قيد المراجعة').length;
    const paidCount = parts.filter(n => approvedSet.has(n)).length;
    const pct = parts.length > 0 ? Math.round((paidCount / parts.length) * 100) : 0;

    const myShare = DarState.getMemberShare(q, me);
    const totalExpected = parts.reduce((sum, n) => sum + DarState.getMemberShare(q, n), 0);
    const mySt = DarState.getMemberPaymentStatus(q.code, me);
    const isOwner = DarState.canManageQatta(q);
    const isOpen = q.status === 'مفتوحة';
    const isPrivate = q.createdBy && q.createdBy !== 'بسام';

    const statusBadge = mySt.status === 'معتمد'
      ? '<span class="badge badge-success">سددت ✓</span>'
      : mySt.status === 'قيد المراجعة'
        ? '<span class="badge badge-warning">قيد المراجعة</span>'
        : isOpen && parts.includes(me)
          ? '<span class="badge badge-danger">بانتظار السداد</span>'
          : `<span class="badge ${isOpen ? 'badge-gold' : 'badge-navy'}">${DarState.esc(q.status)}</span>`;

    return `
      <article class="qatta-card clickable" onclick="DarViews.Qattat.openDetailSheet('${DarState.esc(q.code)}')">
        <div class="row-between">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <span class="badge ${isOpen ? 'badge-success' : 'badge-navy'}">${isOpen ? 'مفتوحة' : 'مغلقة'}</span>
            <span class="badge badge-gold">${DarState.esc(q.type)}</span>
            ${isPrivate ? `<span class="badge badge-info">${DarIcons.get('lock', 11)} خاصة • ${DarState.esc(q.createdBy)}</span>` : ''}
          </div>
          <span class="text-xs text-muted">${DarState.formatDateAr(q.date)}</span>
        </div>

        <div class="row-between" style="align-items:flex-start;gap:12px;">
          <div style="min-width:0;flex:1;">
            <h3 style="margin:0 0 6px;font-size:15.5px;font-weight:800;color:var(--navy-900);">${DarState.esc(q.title)}</h3>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              ${statusBadge}
              ${isOwner && pendingCount > 0 ? `<span class="badge badge-warning">${pendingCount} إيصال للمراجعة</span>` : ''}
            </div>
          </div>
          <div style="text-align:left;flex-shrink:0;background:var(--bg-subtle);border:1px solid var(--border-subtle);border-radius:12px;padding:7px 11px;">
            <div style="font-size:10.5px;color:var(--slate-500);font-weight:700;">الإجمالي: <strong style="color:var(--se-navy-900);font-size:13px;">${DarState.formatMoney(totalExpected)}</strong> ر.س</div>
            <div style="font-size:11px;color:var(--se-blue-600);font-weight:700;margin-top:2px;">للفرد: <strong style="font-size:15px;">${DarState.formatMoney(myShare)}</strong> ر.س</div>
          </div>
        </div>

        <div class="stack-sm" style="gap:6px;">
          <div class="row-between text-xs text-muted">
            <span>التحصيل: <strong style="color:var(--navy-900);">${paidCount} من ${parts.length}</strong></span>
            <span>${pct}%</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill ${pct >= 100 ? 'done' : ''}" style="width:${pct}%;"></div>
          </div>
        </div>
      </article>
    `;
  }

  function setFilter(f) {
    activeFilter = f;
    render();
  }

  function setAdminScope(showAll) {
    DarState.state.adminShowAllQattat = showAll;
    render();
  }

  // ================= Qatta Details Bottom Sheet =================
  function openDetailSheet(qattaCode) {
    const q = (DarState.state.data.qattat || []).find(x => x.code === qattaCode);
    if (!q) return;
    const me = DarState.state.currentUser.name;
    const parts = DarState.getQattaParticipants(q);
    const isOwner = DarState.canManageQatta(q);
    const isOpen = q.status === 'مفتوحة';
    const membersMap = {};
    (DarState.state.data.members || []).forEach(m => { membersMap[m.name] = m; });

    const mySt = DarState.getMemberPaymentStatus(q.code, me);
    const canPay = isOpen && parts.includes(me) && mySt.status !== 'معتمد' && mySt.status !== 'قيد المراجعة';
    const totalExpected = parts.reduce((sum, n) => sum + DarState.getMemberShare(q, n), 0);
    const totalCollected = parts.reduce((sum, n) => {
      const st = DarState.getMemberPaymentStatus(q.code, n);
      return st.status === 'معتمد' ? sum + DarState.getMemberShare(q, n) : sum;
    }, 0);

    const rowsHtml = parts.map(name => {
      const st = DarState.getMemberPaymentStatus(q.code, name);
      const share = DarState.getMemberShare(q, name);
      const phone = (membersMap[name] && membersMap[name].phone) || '';
      const badgeCls = st.status === 'معتمد' ? 'badge-success' : st.status === 'قيد المراجعة' ? 'badge-warning' : 'badge-danger';
      return `
        <div class="hosp-row" style="flex-wrap:wrap;">
          <div>
            <div class="font-bold text-sm">${DarState.esc(name)} <span class="text-xs text-muted">(${DarState.formatMoney(share)} ر.س)</span></div>
            <div style="display:flex;align-items:center;gap:6px;margin-top:3px;">
              <span class="badge ${badgeCls}" style="font-size:10.5px;">${DarState.esc(st.status)}</span>
              ${st.payment && st.payment.receiptUrl ? `<a href="${DarState.esc(st.payment.receiptUrl)}" target="_blank" rel="noopener" class="text-xs font-bold" style="color:var(--gold-600);text-decoration:underline;">عرض الإيصال</a>` : ''}
            </div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${isOwner && st.status === 'قيد المراجعة' && st.payment ? `
              <button class="btn btn-success btn-xs" onclick="DarViews.Qattat.review('${st.payment.id}','${DarState.esc(q.code)}','معتمد')">اعتماد</button>
              <button class="btn btn-danger-soft btn-xs" onclick="DarViews.Qattat.review('${st.payment.id}','${DarState.esc(q.code)}','مرفوض')">رفض</button>
            ` : ''}
            ${isOwner && st.status === 'لم يُسدد بعد' && isOpen ? `
              <button class="btn btn-soft btn-xs" onclick="DarViews.Qattat.markPaidDirect('${DarState.esc(q.code)}','${DarState.esc(name)}',${share})">سدد ✓</button>
              <button class="btn btn-whatsapp btn-xs" onclick="DarUI.openWhatsappReminder('${DarState.esc(name)}','${DarState.esc(phone)}','${DarState.esc(q.title)}','${share}')">${DarIcons.get('whatsapp', 13)} تذكير</button>
            ` : ''}
          </div>
        </div>
      `;
    }).join('');

    const shareMsg = `حياكم الله في دار سَرَّة 🌿\nقطة: ${q.title}\nإجمالي القطة: ${DarState.formatMoney(totalExpected)} ريال\nنصيب الفرد: ${DarState.formatMoney(q.amount)} ريال\nالمشاركون (${parts.length}): ${parts.join('، ')}\n${q.ownerPaymentInfo ? 'حساب التحويل: ' + q.ownerPaymentInfo + '\n' : ''}ادخل المنصة لرفع الإيصال:\n${window.DAR_CONFIG.APP_URL}`;

    DarUI.openSheet({
      title: q.title,
      subtitle: `${q.type} • المشرف: ${q.createdBy || 'بسام'} • ${DarState.formatDateAr(q.date)}`,
      html: `
        <div class="grid-2">
          <div class="card card-compact" style="background:var(--se-blue-50);border-color:var(--border-gold);text-align:center;">
            <div class="text-xs text-muted font-bold">إجمالي القطة</div>
            <div style="font-size:19px;font-weight:800;color:var(--se-navy-900);margin-top:2px;">${DarState.formatMoney(totalExpected)} <span class="text-xs">ر.س</span></div>
            <div class="text-xs text-muted" style="margin-top:2px;">المحصّل: ${DarState.formatMoney(totalCollected)} ر.س</div>
          </div>
          <div class="card card-compact" style="background:var(--bg-subtle);text-align:center;">
            <div class="text-xs text-muted font-bold">نصيب الفرد</div>
            <div style="font-size:19px;font-weight:800;color:var(--se-blue-600);margin-top:2px;">${DarState.formatMoney(DarState.getMemberShare(q, me))} <span class="text-xs">ر.س</span></div>
            <div class="text-xs text-muted" style="margin-top:2px;">عدد المشاركين: ${parts.length}</div>
          </div>
        </div>

        ${q.ownerPaymentInfo ? `
          <div class="card card-compact" style="background:var(--gold-100);border-color:var(--border-gold);">
            <div class="row-between">
              <div>
                <div class="text-xs font-bold" style="color:var(--gold-600);">حساب التحويل لهذه القطة</div>
                <div class="text-sm font-extrabold" dir="ltr" style="text-align:right;">${DarState.esc(q.ownerPaymentInfo)}</div>
              </div>
              <button class="btn btn-gold btn-xs" onclick="DarUI.copy('${DarState.esc(q.ownerPaymentInfo)}', 'تم نسخ حساب التحويل')">نسخ</button>
            </div>
          </div>
        ` : ''}

        ${canPay ? `
          <button class="btn btn-primary btn-block" onclick="DarViews.Qattat.openReceiptSheet('${DarState.esc(q.code)}')">
            ${DarIcons.get('upload', 16)}
            <span>رفع إيصال السداد (${DarState.formatMoney(DarState.getMemberShare(q, me))} ريال)</span>
          </button>
        ` : ''}

        <div class="stack-sm">
          <div class="row-between">
            <span class="text-xs font-bold text-muted">المشاركون (${parts.length})</span>
            <button class="btn btn-whatsapp btn-xs" onclick="DarUI.openWhatsappShare(${JSON.stringify(shareMsg).replace(/"/g, '&quot;')})">
              ${DarIcons.get('whatsapp', 13)} مشاركة بالقروب
            </button>
          </div>
          ${rowsHtml}
        </div>

        ${isOwner ? `
          <div class="stack-sm" style="padding-top:8px;border-top:1px solid var(--border-subtle);">
            ${DarState.isAdmin() && DarAPI.isSupabase() ? `
              <button class="btn btn-gold btn-sm btn-block" onclick="DarViews.Qattat.openEditSheet('${DarState.esc(q.code)}')">
                ${DarIcons.get('edit', 14)} تعديل بيانات القطة والمشاركين
              </button>
            ` : ''}
            <div class="grid-2">
              <button class="btn btn-soft btn-sm" onclick="DarViews.Qattat.toggleStatus('${DarState.esc(q.code)}','${isOpen ? 'مغلقة' : 'مفتوحة'}')">
                ${isOpen ? 'إغلاق القطة' : 'إعادة فتح القطة'}
              </button>
              <button class="btn btn-danger-soft btn-sm" onclick="DarViews.Qattat.removeQatta('${DarState.esc(q.code)}','${DarState.esc(q.title)}')">
                إلغاء وحذف القطة
              </button>
            </div>
          </div>
        ` : ''}
      `
    });
  }

  function openEditSheet(qattaCode) {
    if (!DarState.isAdmin()) return;
    const q = (DarState.state.data.qattat || []).find(x => x.code === qattaCode);
    if (!q) return;
    const allMembers = (DarState.state.data.members || []).map(m => m.name);
    const currentParts = DarState.getQattaParticipants(q);
    DarUI.openSheet({
      title: `تعديل قطة: ${q.title}`,
      subtitle: 'تحديث الاسم، المبلغ، أو قائمة المشاركين',
      html: `
        <form onsubmit="DarViews.Qattat.submitEdit(event, '${DarState.esc(q.code)}')" class="stack-md">
          <div class="field">
            <label class="field-label">عنوان القطة</label>
            <input id="eqTitle" class="input" required value="${DarState.esc(q.title)}" />
          </div>
          <div class="grid-2">
            <div class="field">
              <label class="field-label">نصيب الفرد (ريال)</label>
              <input id="eqAmount" class="input" type="number" step="0.01" min="1" required value="${DarState.num(q.amount)}" />
            </div>
            <div class="field">
              <label class="field-label">النوع</label>
              <select id="eqType" class="select">
                <option value="غير مجدولة" ${q.type !== 'مجدولة' ? 'selected' : ''}>غير مجدولة</option>
                <option value="مجدولة" ${q.type === 'مجدولة' ? 'selected' : ''}>مجدولة (شهرية)</option>
              </select>
            </div>
          </div>
          <div class="field">
            <label class="field-label">المشاركون (تظهر القطة لهم فقط + الأدمن)</label>
            <div class="avatar-chip-grid">
              ${allMembers.map(n => {
                const checked = currentParts.includes(n);
                return `
                  <label class="avatar-chip ${checked ? 'selected' : ''}" style="cursor:pointer;">
                    <input type="checkbox" class="eq-part-cb hidden" value="${DarState.esc(n)}" ${checked ? 'checked' : ''} onchange="this.parentElement.classList.toggle('selected', this.checked)" />
                    <span class="avatar-dot">${DarState.esc(n.slice(0, 1))}</span>
                    <span>${DarState.esc(n)}</span>
                  </label>
                `;
              }).join('')}
            </div>
          </div>
          <button type="submit" class="btn btn-primary btn-block">حفظ التعديلات ✓</button>
        </form>
      `
    });
  }

  async function submitEdit(e, qattaCode) {
    e.preventDefault();
    const title = document.getElementById('eqTitle').value.trim();
    const amount = DarState.num(document.getElementById('eqAmount').value);
    const type = document.getElementById('eqType').value;
    const participants = Array.from(document.querySelectorAll('.eq-part-cb:checked')).map(cb => cb.value);
    if (!title || amount <= 0 || !participants.length) {
      DarUI.toast('أكمل العنوان والمبلغ واختر مشاركاً واحداً على الأقل');
      return;
    }
    try {
      await DarAPI.updateQatta(qattaCode, { title, amount, type, participants });
      DarUI.closeSheet();
      DarUI.playSound('correct');
      DarUI.toast('تم تعديل القطة بنجاح ✓');
      await DarApp.refreshData(false);
    } catch (err) {
      DarUI.toast(err.message || 'تعذر تعديل القطة');
    }
  }

  // ================= 3-Step Qatta Creation Wizard (Admin Only) =================
  function openWizard(prefill = {}) {
    if (!DarState.canCreateQatta()) {
      DarUI.toast('إنشاء القطات مخصص للأدمن والمشرفين فقط');
      return;
    }
    const allMembers = (DarState.state.data.members || []).map(m => m.name);
    const defaultList = prefill.participants || window.DAR_CONFIG.CORE_MEMBERS.filter(n => !allMembers.length || allMembers.includes(n));
    wizardState = {
      step: 1,
      title: prefill.title || '',
      type: prefill.type || 'غير مجدولة',
      amountMode: prefill.amountMode || 'total',
      rawAmount: prefill.amount || '',
      participants: defaultList.length ? defaultList : [DarState.state.currentUser.name],
      customShares: {},
      ownerPaymentInfo: '',
      momRequestId: prefill.momRequestId || null,
      aiWhatsappMsg: ''
    };
    renderWizardSheet();
  }

  function applyTemplate(kind) {
    const monthAr = new Date().toLocaleDateString('ar-SA', { month: 'long', year: 'numeric' });
    if (kind === 'maid') {
      wizardState.title = `راتب خادمة أمي - ${monthAr}`;
      wizardState.type = 'مجدولة';
      wizardState.amountMode = 'perPerson';
      wizardState.rawAmount = 285;
      wizardState.participants = window.DAR_CONFIG.CORE_MEMBERS.slice();
    } else if (kind === 'dinner') {
      wizardState.title = 'قطة عشاء / جمعة عائلية';
      wizardState.type = 'غير مجدولة';
      wizardState.amountMode = 'total';
      wizardState.rawAmount = '';
    } else if (kind === 'gift') {
      wizardState.title = 'هدية للوالدة حفظها الله';
      wizardState.type = 'غير مجدولة';
      wizardState.amountMode = 'perPerson';
      wizardState.rawAmount = 500;
    } else if (kind === 'maint') {
      wizardState.title = 'صيانة / طلب لبيت الوالدة';
      wizardState.type = 'غير مجدولة';
      wizardState.amountMode = 'total';
      wizardState.rawAmount = '';
      wizardState.participants = window.DAR_CONFIG.CORE_MEMBERS.slice();
    }
    DarUI.playSound('point');
    renderWizardSheet();
  }

  function calcPerPerson() {
    const raw = DarState.num(wizardState.rawAmount);
    const count = Math.max(1, wizardState.participants.length);
    if (wizardState.amountMode === 'total') return Math.round((raw / count) * 100) / 100;
    return Math.round(raw * 100) / 100;
  }

  function renderWizardSheet() {
    const s = wizardState;
    const perPerson = calcPerPerson();
    const membersList = (DarState.state.data.members || []).length
      ? DarState.state.data.members.map(m => m.name)
      : window.DAR_CONFIG.CORE_MEMBERS;

    const bars = [1, 2, 3].map(n => `<div class="wizard-bar ${s.step === n ? 'active' : (s.step > n ? 'done' : '')}"></div>`).join('');

    let stepHtml = '';
    if (s.step === 1) {
      stepHtml = `
        <div class="template-strip no-scrollbar">
          <button type="button" class="template-pill" onclick="DarViews.Qattat.applyTemplate('maid')">✦ راتب الخادمة (285)</button>
          <button type="button" class="template-pill" onclick="DarViews.Qattat.applyTemplate('dinner')">عشاء / طلعة</button>
          <button type="button" class="template-pill" onclick="DarViews.Qattat.applyTemplate('gift')">هدية</button>
          <button type="button" class="template-pill" onclick="DarViews.Qattat.applyTemplate('maint')">صيانة الوالدة</button>
        </div>

        <div class="card card-compact" style="background:var(--gold-50);border-color:var(--border-gold);">
          <div class="field">
            <label class="field-label" style="color:var(--gold-600);">
              <span>تعبئة ذكية عبر ${DarState.esc(DarState.getSetting('اسم_المساعد', 'BSM Ai'))} (صوت أو نص)</span>
            </label>
            <div style="display:flex;gap:6px;">
              <input id="wizAiPrompt" class="input" style="padding:9px 12px;font-size:12.5px;" placeholder="مثال: قطة عشاء بـ 450 ريال على بسام وفهد وسعد" />
              <button type="button" id="wizMicBtn" class="icon-btn" onclick="DarUI.toggleSpeech('wizAiPrompt','wizMicBtn')">${DarIcons.get('mic', 17)}</button>
              <button type="button" class="btn btn-primary btn-xs" onclick="DarViews.Qattat.parseWithAi()">تحليل</button>
            </div>
          </div>
        </div>

        <div class="field">
          <label class="field-label">اسم القطة</label>
          <input id="wizTitle" class="input" value="${DarState.esc(s.title)}" oninput="DarViews.Qattat.updateWiz('title', this.value)" placeholder="مثال: قطة بنات العائلة / هدية..." />
        </div>

        <div class="grid-2">
          <div class="field">
            <label class="field-label">النوع</label>
            <select class="select" onchange="DarViews.Qattat.updateWiz('type', this.value)">
              <option value="غير مجدولة" ${s.type === 'غير مجدولة' ? 'selected' : ''}>غير مجدولة</option>
              <option value="مجدولة" ${s.type === 'مجدولة' ? 'selected' : ''}>مجدولة (شهرية)</option>
            </select>
          </div>
          <div class="field">
            <label class="field-label">طريقة الحساب</label>
            <select class="select" onchange="DarViews.Qattat.updateWiz('amountMode', this.value, true)">
              <option value="total" ${s.amountMode === 'total' ? 'selected' : ''}>إجمالي يُقسم</option>
              <option value="perPerson" ${s.amountMode === 'perPerson' ? 'selected' : ''}>مبلغ لكل شخص</option>
            </select>
          </div>
        </div>

        <div class="field">
          <label class="field-label">${s.amountMode === 'total' ? 'المبلغ الإجمالي (ريال)' : 'حصة كل مشارك (ريال)'}</label>
          <input id="wizAmount" class="input" type="number" step="0.01" value="${DarState.esc(s.rawAmount)}" oninput="DarViews.Qattat.updateWiz('rawAmount', this.value)" placeholder="0" />
        </div>

        <div class="field">
          <label class="field-label">حساب التحويل الخاص بك (اختياري للقطات الخاصة)</label>
          <input class="input" value="${DarState.esc(s.ownerPaymentInfo)}" oninput="DarViews.Qattat.updateWiz('ownerPaymentInfo', this.value)" placeholder="مثال: آيبان أو جوال سريع لاستلام هذه القطة" />
        </div>

        <button class="btn btn-primary btn-block" onclick="DarViews.Qattat.nextStep(2)">التالي: اختيار المشاركين ←</button>
      `;
    } else if (s.step === 2) {
      stepHtml = `
        <div class="row-between">
          <span class="font-bold text-sm">المشمولون بالقطة (${s.participants.length})</span>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-soft btn-xs" onclick="DarViews.Qattat.presetParts('core')">الأساسيين 7</button>
            <button class="btn btn-soft btn-xs" onclick="DarViews.Qattat.presetParts('all')">الكل</button>
            <button class="btn btn-soft btn-xs" onclick="DarViews.Qattat.presetParts('none')">إلغاء</button>
          </div>
        </div>

        <div class="avatar-chip-grid">
          ${membersList.map(name => {
            const sel = s.participants.includes(name);
            return `
              <button type="button" class="avatar-chip ${sel ? 'selected' : ''}" onclick="DarViews.Qattat.togglePart('${DarState.esc(name)}')">
                <span class="avatar-dot">${DarState.esc(name.slice(0, 1))}</span>
                <span>${DarState.esc(name)}</span>
              </button>
            `;
          }).join('')}
        </div>

        <div class="card card-compact" style="background:var(--gold-100);border-color:var(--border-gold);">
          <div class="row-between">
            <span class="text-xs font-bold" style="color:var(--gold-600);">نصيب الفرد المحسوب</span>
            <span style="font-size:18px;font-weight:800;color:var(--navy-900);">${DarState.formatMoney(perPerson)} ريال</span>
          </div>
          <p class="text-xs text-muted" style="margin:4px 0 0;">هذه القطة ستظهر فقط للمشاركين المختارين أعلاه (والأدمن الرئيسي).</p>
        </div>

        <div class="grid-2">
          <button class="btn btn-soft" onclick="DarViews.Qattat.nextStep(1)">→ السابق</button>
          <button class="btn btn-primary" onclick="DarViews.Qattat.nextStep(3)">معاينة ونشر ←</button>
        </div>
      `;
    } else {
      const shareText = s.aiWhatsappMsg || `حياكم الله في دار سَرَّة 🌿\nقطة جديدة: ${s.title}\nنصيب الفرد: ${DarState.formatMoney(perPerson)} ريال\nالمشاركون: ${s.participants.join('، ')}\n${s.ownerPaymentInfo ? 'التحويل على: ' + s.ownerPaymentInfo + '\n' : ''}للمتابعة ورفع الإيصال:\n${window.DAR_CONFIG.APP_URL}`;
      stepHtml = `
        <div class="card" style="background:var(--bg-subtle);">
          <div class="row-between" style="margin-bottom:8px;">
            <span class="badge badge-gold">${DarState.esc(s.type)}</span>
            <span class="badge badge-navy">${s.participants.length} مشاركين</span>
          </div>
          <h3 style="margin:0 0 6px;font-size:17px;font-weight:800;">${DarState.esc(s.title)}</h3>
          <p style="margin:0 0 8px;font-size:22px;font-weight:800;color:var(--navy-900);">${DarState.formatMoney(perPerson)} <small class="text-xs text-muted">ريال للفرد</small></p>
          <p class="text-xs text-muted" style="margin:0;">المشمولون: <strong style="color:var(--navy-900);">${DarState.esc(s.participants.join('، '))}</strong></p>
          ${s.momRequestId ? `<p class="badge badge-success" style="margin-top:8px;">✓ سيتم إظهار تلميح «تم فتح قطة» أمام طلب الوالدة بخصوصية تامة</p>` : ''}
        </div>

        <div class="stack-sm">
          <button class="btn btn-whatsapp btn-block" onclick="DarViews.Qattat.publishWizard(true, ${JSON.stringify(shareText).replace(/"/g, '&quot;')})">
            ${DarIcons.get('whatsapp', 17)}
            <span>نشر القطة ومشاركة رسالة الواتساب فوراً</span>
          </button>
          <button class="btn btn-primary btn-block" onclick="DarViews.Qattat.publishWizard(false)">نشر القطة فقط</button>
          <button class="btn btn-soft btn-block" onclick="DarViews.Qattat.nextStep(2)">→ تعديل المشاركين</button>
        </div>
      `;
    }

    DarUI.openSheet({
      title: s.momRequestId ? 'فتح قطة لطلب الوالدة' : 'إنشاء قطة جديدة',
      subtitle: `الخطوة ${s.step} من 3`,
      html: `<div class="wizard-steps">${bars}</div>${stepHtml}`
    });
  }

  function updateWiz(field, val, rerender = false) {
    if (!wizardState) return;
    wizardState[field] = val;
    if (rerender) renderWizardSheet();
  }

  function togglePart(name) {
    if (!wizardState) return;
    const idx = wizardState.participants.indexOf(name);
    if (idx > -1) wizardState.participants.splice(idx, 1);
    else wizardState.participants.push(name);
    renderWizardSheet();
  }

  function presetParts(mode) {
    const all = (DarState.state.data.members || []).map(m => m.name);
    if (mode === 'all') wizardState.participants = all.length ? all.slice() : window.DAR_CONFIG.CORE_MEMBERS.slice();
    else if (mode === 'core') wizardState.participants = window.DAR_CONFIG.CORE_MEMBERS.slice();
    else wizardState.participants = [];
    renderWizardSheet();
  }

  function nextStep(step) {
    if (step === 2) {
      if (!wizardState.title.trim()) { DarUI.toast('أدخل اسم القطة أولاً'); return; }
      if (DarState.num(wizardState.rawAmount) <= 0) { DarUI.toast('أدخل مبلغاً صحيحاً'); return; }
    }
    if (step === 3 && wizardState.participants.length === 0) {
      DarUI.toast('اختر مشاركاً واحداً على الأقل');
      return;
    }
    wizardState.step = step;
    renderWizardSheet();
  }

  async function parseWithAi() {
    const input = document.getElementById('wizAiPrompt');
    const prompt = input ? input.value.trim() : '';
    if (!prompt) { DarUI.toast('اكتب أو تحدث بتفاصيل القطة أولاً'); return; }
    DarUI.toast('BSM Ai يحلّل أمرك الآن...');
    try {
      const res = await DarAPI.askBsmAi({ mode: 'parseQatta', prompt });
      const pq = res && res.parsedQatta;
      if (!pq) { DarUI.toast('تعذر تحليل الأمر'); return; }
      if (pq.title) wizardState.title = pq.title;
      if (pq.type === 'مجدولة' || pq.type === 'غير مجدولة') wizardState.type = pq.type;
      if (pq.amountMode === 'total' || pq.amountMode === 'perPerson') wizardState.amountMode = pq.amountMode;
      if (pq.amount) wizardState.rawAmount = pq.amount;
      if (Array.isArray(pq.participants) && pq.participants.length) wizardState.participants = pq.participants;
      wizardState.aiWhatsappMsg = pq.message || '';
      DarUI.playSound('correct');
      DarUI.toast('تمت التعبئة تلقائياً عبر BSM Ai ✓');
      renderWizardSheet();
    } catch (e) {
      DarUI.toast('تعذر الاتصال بـ BSM Ai');
    }
  }

  async function publishWizard(shareWa, waMsg) {
    const perPerson = calcPerPerson();
    if (perPerson <= 0) { DarUI.toast('المبلغ غير صحيح'); return; }
    DarUI.toast('جاري نشر القطة...');
    try {
      await DarAPI.createQatta({
        title: wizardState.title.trim(),
        amount: perPerson,
        type: wizardState.type,
        participants: wizardState.participants,
        customShares: wizardState.customShares,
        ownerPaymentInfo: wizardState.ownerPaymentInfo.trim(),
        momRequestId: wizardState.momRequestId
      });
      DarUI.closeSheet();
      DarUI.celebrate();
      DarUI.toast('تم نشر القطة بنجاح ✓');
      await DarApp.refreshData(false);
      if (shareWa && waMsg) DarUI.openWhatsappShare(waMsg);
    } catch (err) {
      DarUI.toast(err.message || 'تعذر نشر القطة');
    }
  }

  // ================= Receipt Upload Sheet (with Compression) =================
  function openReceiptSheet(qattaCode) {
    const q = (DarState.state.data.qattat || []).find(x => x.code === qattaCode);
    if (!q) return;
    pickedReceipt = { dataUrl: '', mime: '', name: '' };
    const share = DarState.getMemberShare(q, DarState.state.currentUser.name);

    DarUI.openSheet({
      title: 'رفع إيصال السداد',
      subtitle: `${q.title} • ${DarState.formatMoney(share)} ريال`,
      html: `
        <div class="field">
          <label class="field-label">قناة التحويل المستخدمة</label>
          <select id="recChannel" class="select">
            <option value="آيبان الرياض">آيبان الرياض</option>
            <option value="آيبان الأهلي">آيبان الأهلي</option>
            <option value="جوال سريع">جوال سريع</option>
            <option value="تحويل بنكي">تحويل بنكي آخر</option>
          </select>
        </div>

        <label style="display:block;border:2px dashed var(--border-strong);border-radius:18px;padding:24px 16px;text-align:center;cursor:pointer;background:var(--bg-subtle);">
          <div style="color:var(--gold-600);margin-bottom:6px;">${DarIcons.get('upload', 28)}</div>
          <p id="recFileLbl" class="font-bold text-sm" style="margin:0;">اضغط لإرفاق صورة الإيصال (تُضغط تلقائياً للسرعة)</p>
          <input type="file" accept="image/*" class="hidden" onchange="DarViews.Qattat.onPickReceipt(event)" />
        </label>

        <button id="recSubmitBtn" class="btn btn-primary btn-block" onclick="DarViews.Qattat.submitReceipt('${DarState.esc(q.code)}', ${share})">إرسال الإيصال للاعتماد</button>
      `
    });
  }

  async function onPickReceipt(e) {
    const file = e.target.files[0];
    if (!file) return;
    const lbl = document.getElementById('recFileLbl');
    if (lbl) lbl.textContent = 'جاري ضغط الصورة...';
    try {
      const { dataUrl, mime } = await DarState.compressImage(file, 960, 0.78);
      pickedReceipt = { dataUrl, mime, name: file.name.replace(/\.[^.]+$/, '.jpg') };
      if (lbl) lbl.textContent = `✓ جاهز: ${file.name}`;
    } catch (err) {
      DarUI.toast('تعذر قراءة الصورة');
    }
  }

  async function submitReceipt(qattaCode, amount) {
    const btn = document.getElementById('recSubmitBtn');
    if (btn) btn.disabled = true;
    const channel = document.getElementById('recChannel').value;
    DarUI.toast('جاري رفع الإيصال...');
    try {
      await DarAPI.submitPayment({
        qattaCode,
        memberName: DarState.state.currentUser.name,
        amount,
        channel,
        receiptDataUrl: pickedReceipt.dataUrl,
        receiptMime: pickedReceipt.mime,
        receiptName: pickedReceipt.name,
        directApprove: false
      });
      DarUI.closeSheet();
      DarUI.playSound('correct');
      DarUI.toast('تم إرسال الإيصال بنجاح ✓');
      await DarApp.refreshData(false);
    } catch (err) {
      DarUI.toast(err.message || 'تعذر إرسال الإيصال');
      if (btn) btn.disabled = false;
    }
  }

  async function review(paymentId, qattaCode, status) {
    DarUI.toast('جاري تحديث الحالة...');
    try {
      await DarAPI.reviewPayment(paymentId, qattaCode, status);
      DarUI.closeSheet();
      DarUI.playSound('correct');
      DarUI.toast(status === 'معتمد' ? 'تم الاعتماد بنجاح ✓' : 'تم رفض الإيصال');
      await DarApp.refreshData(false);
    } catch (err) {
      DarUI.toast(err.message || 'تعذر التحديث');
    }
  }

  async function markPaidDirect(qattaCode, memberName, amount) {
    DarUI.toast(`جاري اعتماد سداد ${memberName}...`);
    try {
      await DarAPI.submitPayment({ qattaCode, memberName, amount, channel: 'اعتماد مباشر', directApprove: true });
      DarUI.playSound('correct');
      DarUI.toast(`تم اعتماد سداد ${memberName} ✓`);
      await DarApp.refreshData(false);
      openDetailSheet(qattaCode);
    } catch (err) {
      DarUI.toast(err.message || 'تعذر الاعتماد');
    }
  }

  async function toggleStatus(qattaCode, status) {
    await DarAPI.toggleQattaStatus(qattaCode, status);
    DarUI.closeSheet();
    DarUI.toast('تم تحديث حالة القطة');
    await DarApp.refreshData(false);
  }

  async function removeQatta(qattaCode, title) {
    if (!confirm(`هل أنت متأكد من حذف قطة «${title}» ومدفوعاتها؟`)) return;
    await DarAPI.deleteQatta(qattaCode);
    DarUI.closeSheet();
    DarUI.toast('تم حذف القطة');
    await DarApp.refreshData(false);
  }

  function openTransferSheet() {
    const channels = [
      { label: 'مصرف الراجحي / الرياض (آيبان)', val: DarState.getSetting('آيبان_الرياض') },
      { label: 'البنك الأهلي السعودي (آيبان)', val: DarState.getSetting('آيبان_الأهلي') },
      { label: 'التحويل السريع (رقم الجوال)', val: DarState.getSetting('جوال_سريع') }
    ].filter(c => c.val);

    DarUI.openSheet({
      title: 'حسابات صندوق دار سَرَّة',
      subtitle: 'انسخ الحساب بلمسة واحدة ثم ارفع الإيصال',
      html: channels.length
        ? channels.map(c => `
            <div class="hosp-row">
              <div style="min-width:0;">
                <div class="text-xs text-muted font-bold">${DarState.esc(c.label)}</div>
                <div class="text-sm font-extrabold" dir="ltr" style="text-align:right;margin-top:2px;">${DarState.esc(c.val)}</div>
              </div>
              <button class="btn btn-gold btn-xs" onclick="DarUI.copy(${JSON.stringify(c.val).replace(/"/g, '&quot;')}, 'تم النسخ ✓')">${DarIcons.get('copy', 13)} نسخ</button>
            </div>
          `).join('')
        : '<p class="text-sm text-muted" style="text-align:center;">لم يتم إضافة حسابات تحويل بعد في الإعدادات</p>'
    });
  }

  return {
    render,
    renderQattaCardHtml,
    setFilter,
    setAdminScope,
    openDetailSheet,
    openEditSheet,
    submitEdit,
    openWizard,
    applyTemplate,
    updateWiz,
    togglePart,
    presetParts,
    nextStep,
    parseWithAi,
    publishWizard,
    openReceiptSheet,
    onPickReceipt,
    submitReceipt,
    review,
    markPaidDirect,
    toggleStatus,
    removeQatta,
    openTransferSheet
  };
})();
