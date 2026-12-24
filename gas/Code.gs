const SPREADSHEET_ID = '1Xishmx-IyakBvLRK6UWt858xBtgpCrSDSo_21bi6FKw';
const LOGO_FOLDER_NAME = 'دار سرة - الشعارات والإيصالات';
const GEMINI_MODEL = 'gemini-2.5-flash';
const DEFAULT_CORE_MEMBERS = ['علي', 'حسين', 'سعد', 'سلطان', 'فهد', 'محمد', 'بسام'];
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const PUBLIC_SETTING_KEYS = [
  'عنوان_المنصة',
  'الوصف_الفرعي',
  'نص_الترحيب',
  'الدعاء',
  'رابط_اللوقو'
];

const WRITE_ACTIONS = new Set([
  'register',
  'saveSettings',
  'uploadLogo',
  'deleteLogo',
  'uploadPayment',
  'reviewPayment',
  'manualMarkPaid',
  'createQatta',
  'toggleQattaStatus',
  'deleteQatta',
  'saveGameScore',
  'saveDarChallengeState',
  'submitDarChallengeAnswer'
]);

function testGeminiPermission() {
  const res = UrlFetchApp.fetch('https://www.google.com', { muteHttpExceptions: true });
  Logger.log('Permission granted. Status: ' + res.getResponseCode());
}

function doGet(e) {
  return handleRequest(e);
}

function doPost(e) {
  return handleRequest(e);
}

function parseBody(e) {
  let body = {};
  if (e && e.postData && e.postData.contents) {
    const raw = String(e.postData.contents).trim();
    try {
      body = JSON.parse(raw);
    } catch (err) {
      raw.split('&').forEach(pair => {
        const idx = pair.indexOf('=');
        if (idx > -1) {
          const k = decodeURIComponent(pair.slice(0, idx).replace(/\+/g, ' '));
          const v = decodeURIComponent(pair.slice(idx + 1).replace(/\+/g, ' '));
          body[k] = v;
        }
      });
    }
  }
  const p = (e && e.parameter) ? e.parameter : {};
  return Object.assign({}, p, body);
}

// ================= Session & RBAC Helpers =================

function sanitizeMember(memberObj) {
  if (!memberObj) return null;
  return {
    ID: memberObj.ID || '',
    'الاسم': String(memberObj['الاسم'] || '').trim(),
    'الدور': String(memberObj['الدور'] || 'عضو').trim(),
    'الفئة': String(memberObj['الفئة'] || 'أساسي').trim()
  };
}

function isMemberAdmin(memberObj) {
  if (!memberObj) return false;
  const name = String(memberObj['الاسم'] || memberObj.name || '').trim();
  const role = String(memberObj['الدور'] || memberObj.role || '').trim();
  return name === 'بسام' || role === 'أدمن';
}

function loadSessionsMap() {
  const props = PropertiesService.getScriptProperties();
  const raw = props.getProperty('DAR_SESSIONS_V1');
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    const now = Date.now();
    const cleaned = {};
    Object.keys(parsed).forEach(tok => {
      if (parsed[tok] && Number(parsed[tok].expiresAt || 0) > now) {
        cleaned[tok] = parsed[tok];
      }
    });
    return cleaned;
  } catch (e) {
    return {};
  }
}

function saveSessionsMap(map) {
  const props = PropertiesService.getScriptProperties();
  // Keep at most 80 most recent sessions to stay well within ScriptProperties size limits
  const entries = Object.entries(map)
    .sort((a, b) => Number(b[1].expiresAt || 0) - Number(a[1].expiresAt || 0))
    .slice(0, 80);
  const compact = {};
  entries.forEach(([k, v]) => { compact[k] = v; });
  props.setProperty('DAR_SESSIONS_V1', JSON.stringify(compact));
}

function createSessionForMember(memberObj) {
  const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  const sessionData = {
    name: String(memberObj['الاسم'] || '').trim(),
    role: String(memberObj['الدور'] || 'عضو').trim(),
    category: String(memberObj['الفئة'] || 'أساسي').trim(),
    expiresAt: Date.now() + SESSION_TTL_MS
  };
  const map = loadSessionsMap();
  map[token] = sessionData;
  saveSessionsMap(map);
  try {
    CacheService.getScriptCache().put('sess_' + token, JSON.stringify(sessionData), 21600);
  } catch (e) {}
  return token;
}

function verifySession(token) {
  const cleanToken = String(token || '').trim();
  if (!cleanToken) return null;
  try {
    const cached = CacheService.getScriptCache().get('sess_' + cleanToken);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed && Number(parsed.expiresAt || 0) > Date.now()) return parsed;
    }
  } catch (e) {}
  const map = loadSessionsMap();
  const sess = map[cleanToken];
  if (!sess || Number(sess.expiresAt || 0) <= Date.now()) return null;
  try {
    CacheService.getScriptCache().put('sess_' + cleanToken, JSON.stringify(sess), 21600);
  } catch (e) {}
  return sess;
}

function revokeSession(token) {
  const cleanToken = String(token || '').trim();
  if (!cleanToken) return { loggedOut: true };
  try { CacheService.getScriptCache().remove('sess_' + cleanToken); } catch (e) {}
  const map = loadSessionsMap();
  if (map[cleanToken]) {
    delete map[cleanToken];
    saveSessionsMap(map);
  }
  return { loggedOut: true };
}

function requireSession(body) {
  const sess = verifySession(body.sessionToken || body.token);
  if (!sess) {
    const err = new Error('انتهت الجلسة أو يلزم تسجيل الدخول أولاً');
    err.authRequired = true;
    throw err;
  }
  return sess;
}

function requireAdmin(body) {
  const sess = requireSession(body);
  if (!isMemberAdmin(sess)) {
    throw new Error('هذه العملية مخصصة للأدمن فقط');
  }
  return sess;
}

function requireChallengeCoordinator(ss, body) {
  const sess = requireSession(body);
  if (isMemberAdmin(sess)) return sess;
  const settings = readSettingsMap(ss);
  const coordName = String(settings['منسق_الالعاب'] || 'بسام').trim();
  if (sess.name !== coordName) {
    throw new Error('إدارة «تحدي الدار» مخصصة للأدمن أو المنسق المعتمد (' + coordName + ') فقط');
  }
  return sess;
}

// ================= Request Router =================

function handleRequest(e) {
  let lock = null;
  try {
    const body = parseBody(e);
    const action = String(body.action || 'getData').trim();

    if (WRITE_ACTIONS.has(action)) {
      lock = LockService.getScriptLock();
      if (!lock.tryLock(15000)) {
        return jsonResponse({
          ok: false,
          status: 'error',
          error: 'النظام مشغول بعملية أخرى، حاول مرة أخرى بعد لحظة',
          message: 'النظام مشغول بعملية أخرى، حاول مرة أخرى بعد لحظة'
        });
      }
    }

    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    let result = {};

    switch (action) {
      case 'getData': {
        const sess = verifySession(body.sessionToken || body.token);
        result = getScopedData(ss, sess);
        break;
      }
      case 'login':
      case 'authenticate':
        result = loginMember(ss, body);
        break;
      case 'logout':
        result = revokeSession(body.sessionToken || body.token);
        break;
      case 'register':
        result = registerMember(ss, body);
        break;
      case 'saveSettings':
        requireAdmin(body);
        result = saveSettings(ss, body.settings || {});
        break;
      case 'uploadLogo':
        requireAdmin(body);
        result = uploadLogo(ss, body);
        break;
      case 'deleteLogo':
        requireAdmin(body);
        result = deleteLogo(ss);
        break;
      case 'uploadPayment': {
        const sess = requireSession(body);
        result = uploadPayment(ss, body, sess);
        break;
      }
      case 'reviewPayment':
        requireAdmin(body);
        result = reviewPayment(ss, body);
        break;
      case 'manualMarkPaid':
        requireAdmin(body);
        result = manualMarkPaid(ss, body);
        break;
      case 'createQatta':
        requireAdmin(body);
        result = createQatta(ss, body);
        break;
      case 'toggleQattaStatus':
        requireAdmin(body);
        result = toggleQattaStatus(ss, body);
        break;
      case 'deleteQatta':
        requireAdmin(body);
        result = deleteQattaWithPayments(ss, body);
        break;
      case 'saveGameScore': {
        const sess = requireSession(body);
        result = saveGameScore(ss, body, sess);
        break;
      }
      case 'saveDarChallengeState':
        requireChallengeCoordinator(ss, body);
        result = saveDarChallengeState(ss, body);
        break;
      case 'submitDarChallengeAnswer': {
        const sess = requireSession(body);
        result = submitDarChallengeAnswer(ss, body, sess);
        break;
      }
      case 'geminiAssist': {
        const mode = String(body.mode || 'parseQatta').trim();
        let sess;
        if (mode === 'parseQatta') {
          sess = requireAdmin(body);
        } else if (mode === 'quizGen') {
          sess = requireChallengeCoordinator(ss, body);
        } else {
          sess = requireSession(body);
        }
        result = geminiAssist(ss, body, sess);
        break;
      }
      default:
        return jsonResponse({
          ok: false,
          status: 'error',
          error: 'طلب غير معروف: ' + action,
          message: 'طلب غير معروف: ' + action
        });
    }

    return jsonResponse({ ok: true, status: 'ok', ...result });
  } catch (err) {
    const msg = err.message || String(err);
    return jsonResponse({
      ok: false,
      status: 'error',
      authRequired: Boolean(err.authRequired),
      error: msg,
      message: msg
    });
  } finally {
    if (lock) {
      try { lock.releaseLock(); } catch (e) {}
    }
  }
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function readSettingsMap(ss) {
  const settingsSheet = ss.getSheetByName('الإعدادات');
  const settings = {};
  if (settingsSheet && settingsSheet.getLastRow() > 1) {
    const rows = settingsSheet.getRange(2, 1, settingsSheet.getLastRow() - 1, 2).getValues();
    rows.forEach(r => {
      const key = String(r[0] || '').trim();
      if (key) {
        settings[key] = r[1] !== undefined && r[1] !== null ? String(r[1]) : '';
      }
    });
  }
  return settings;
}

function getNextNumericId(sheet) {
  const rows = sheetToObjects(sheet);
  let maxId = 0;
  rows.forEach(r => {
    const n = parseInt(String(r.ID || '').replace(/[^\d]/g, ''), 10);
    if (!isNaN(n) && n > maxId) maxId = n;
  });
  return maxId + 1;
}

function getOrCreateGamesSheet(ss) {
  let sheet = ss.getSheetByName('الألعاب_والفعاليات');
  if (!sheet) {
    sheet = ss.insertSheet('الألعاب_والفعاليات');
    sheet.appendRow(['ID', 'اللعبة', 'اسم_العضو', 'السكور', 'التفاصيل', 'التاريخ']);
  }
  return sheet;
}

function deduplicateGamesRows(rawGames) {
  const bestMap = {};
  (rawGames || []).forEach(g => {
    const gameName = String(g['اللعبة'] || '').trim();
    const memberName = String(g['اسم_العضو'] || '').trim();
    const score = Number(String(g['السكور'] || '0').replace(/[^\d.]/g, '')) || 0;
    if (!gameName || !memberName) return;
    const key = gameName + '__' + memberName;
    if (!bestMap[key] || score > Number(bestMap[key]['السكور'] || 0)) {
      bestMap[key] = {
        ID: g.ID || '',
        'اللعبة': gameName,
        'اسم_العضو': memberName,
        'السكور': String(score),
        'التفاصيل': String(g['التفاصيل'] || '').trim(),
        'التاريخ': String(g['التاريخ'] || '').trim()
      };
    }
  });
  return Object.values(bestMap);
}

function isParticipantInQatta(q, memberName, memberCategory) {
  const rawList = String(q['المشاركون'] || '').trim();
  if (!rawList) {
    return String(q['النوع'] || '').trim() === 'مجدولة' &&
      (memberCategory === 'أساسي' || !memberCategory);
  }
  const names = rawList.split(',').map(s => s.trim()).filter(Boolean);
  return names.includes(memberName);
}

function getScopedData(ss, sessionObj) {
  const settings = readSettingsMap(ss);

  // Unauthenticated callers receive ONLY public branding settings (no IBANs, no members, no financial data)
  if (!sessionObj || !sessionObj.name) {
    const publicSettings = {};
    PUBLIC_SETTING_KEYS.forEach(k => {
      if (settings[k] !== undefined) publicSettings[k] = settings[k];
    });
    return {
      authenticated: false,
      members: [],
      qattat: [],
      payments: [],
      games: [],
      settings: publicSettings
    };
  }

  const membersAll = sheetToObjects(ss.getSheetByName('الأعضاء'));
  const cleanViewer = String(sessionObj.name || '').trim();
  const viewerObj = membersAll.find(m => String(m['الاسم'] || '').trim() === cleanViewer);
  if (!viewerObj) {
    const err = new Error('الحساب غير موجود، يرجى إعادة تسجيل الدخول');
    err.authRequired = true;
    throw err;
  }

  const qattatAll = sheetToObjects(ss.getSheetByName('القطات'));
  const paymentsAll = sheetToObjects(ss.getSheetByName('المدفوعات'));
  const gamesSheet = ss.getSheetByName('الألعاب_والفعاليات');
  const games = gamesSheet ? deduplicateGamesRows(sheetToObjects(gamesSheet)) : [];
  const isAdmin = isMemberAdmin(viewerObj);

  const safeMembers = membersAll.map(m => ({
    ID: m.ID,
    'الاسم': m['الاسم'],
    'الدور': m['الدور'],
    'الفئة': m['الفئة'],
    ...(isAdmin ? { 'رقم_الجوال': m['رقم_الجوال'] || '' } : {})
  }));

  if (isAdmin) {
    return {
      authenticated: true,
      members: safeMembers,
      qattat: qattatAll,
      payments: paymentsAll,
      games,
      settings
    };
  }

  const viewerCategory = String(viewerObj['الفئة'] || 'أساسي').trim();
  const allowedQattat = qattatAll.filter(q => isParticipantInQatta(q, cleanViewer, viewerCategory));
  const allowedIds = new Set(allowedQattat.map(q => String(q.ID || '').trim()));

  const scopedPayments = paymentsAll.filter(p =>
    String(p['اسم_العضو'] || '').trim() === cleanViewer ||
    allowedIds.has(String(p['رقم_القطة'] || '').trim())
  );

  return {
    authenticated: true,
    members: safeMembers,
    qattat: allowedQattat,
    payments: scopedPayments,
    games,
    settings
  };
}

function sheetToObjects(sheet) {
  if (!sheet || sheet.getLastRow() < 2) return [];
  const data = sheet.getDataRange().getValues();
  const headers = data[0].map(h => String(h || '').trim());
  const rows = [];
  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    if (row.every(cell => cell === '' || cell === null || cell === undefined)) continue;
    const obj = {};
    headers.forEach((h, idx) => {
      if (h) {
        const val = row[idx];
        if (val instanceof Date) {
          obj[h] = Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
        } else {
          obj[h] = val !== undefined && val !== null ? String(val).trim() : '';
        }
      }
    });
    rows.push(obj);
  }
  return rows;
}

function loginMember(ss, body) {
  const name = String(body.name || body.firstName || '').trim();
  const pin = String(body.pin || '').trim();
  if (!name || !pin) throw new Error('يرجى إدخال الاسم والرمز السري');

  const members = sheetToObjects(ss.getSheetByName('الأعضاء'));
  const found = members.find(m =>
    String(m['الاسم'] || '').trim() === name &&
    String(m['الرمز_السري'] || '').trim() === pin
  );

  if (!found) throw new Error('الاسم أو الرمز السري غير صحيح');
  const sessionToken = createSessionForMember(found);
  const safeUser = sanitizeMember(found);
  return { member: safeUser, user: safeUser, sessionToken };
}

function registerMember(ss, body) {
  const name = String(body.name || body.firstName || '').trim();
  const pin = String(body.pin || '').trim();
  const phone = String(body.phone || '').trim();

  if (!name) throw new Error('يرجى إدخال الاسم');
  if (!/^\d{4}$/.test(pin)) throw new Error('الرمز السري يجب أن يتكون من 4 أرقام');

  const sheet = ss.getSheetByName('الأعضاء');
  const existing = sheetToObjects(sheet);
  if (existing.some(m => String(m['الاسم'] || '').trim() === name)) {
    throw new Error('هذا الاسم مسجل مسبقاً');
  }

  const role = name === 'بسام' ? 'أدمن' : 'عضو';
  const category = DEFAULT_CORE_MEMBERS.includes(name) ? 'أساسي' : 'مشارك';
  const nextId = getNextNumericId(sheet);

  // Prefix phone with single quote so Sheets preserves leading zero
  const phoneCell = phone ? "'" + phone : '';
  sheet.appendRow([nextId, name, "'" + pin, role, phoneCell, category]);

  const memberObj = {
    ID: String(nextId),
    'الاسم': name,
    'الدور': role,
    'الفئة': category
  };
  const sessionToken = createSessionForMember(memberObj);
  return { member: memberObj, user: memberObj, sessionToken };
}

function saveSettings(ss, settingsObj) {
  const sheet = ss.getSheetByName('الإعدادات');
  const lastRow = sheet.getLastRow();
  const rowIndexMap = {};

  if (lastRow > 1) {
    const vals = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
    vals.forEach((r, idx) => {
      const k = String(r[0] || '').trim();
      if (k) rowIndexMap[k] = idx + 2;
    });
  }

  Object.keys(settingsObj).forEach(key => {
    const k = String(key || '').trim();
    if (!k) return;
    const val = settingsObj[k] !== undefined && settingsObj[k] !== null ? String(settingsObj[k]) : '';
    if (rowIndexMap[k]) {
      sheet.getRange(rowIndexMap[k], 2).setValue(val);
    } else {
      sheet.appendRow([k, val]);
    }
  });

  return { settings: readSettingsMap(ss) };
}

function getOrCreateFolder(folderName) {
  const folders = DriveApp.getFoldersByName(folderName);
  if (folders.hasNext()) return folders.next();
  return DriveApp.createFolder(folderName);
}

function uploadLogo(ss, body) {
  const base64Data = String(body.base64 || '').trim();
  const mimeType = String(body.mimeType || 'image/png').trim();
  const fileName = String(body.fileName || 'dar-sarrah-logo.png').trim();
  if (!base64Data) throw new Error('لم يتم استلام ملف اللوقو');

  const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
  const blob = Utilities.newBlob(Utilities.base64Decode(cleanBase64), mimeType, fileName);

  const folder = getOrCreateFolder(LOGO_FOLDER_NAME);
  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  const directUrl = 'https://lh3.googleusercontent.com/d/' + file.getId() + '?v=' + Date.now();
  saveSettings(ss, { 'رابط_اللوقو': directUrl });

  return { logoUrl: directUrl, settings: readSettingsMap(ss) };
}

function deleteLogo(ss) {
  saveSettings(ss, { 'رابط_اللوقو': '' });
  return { logoUrl: '', settings: readSettingsMap(ss) };
}

function findActivePaymentForMember(pSheet, qattaId, memberName) {
  const payments = sheetToObjects(pSheet);
  return payments.find(p =>
    String(p['رقم_القطة'] || '').trim() === String(qattaId).trim() &&
    String(p['اسم_العضو'] || '').trim() === String(memberName).trim() &&
    String(p['الحالة'] || '').trim() !== 'مرفوض'
  ) || null;
}

function uploadPayment(ss, body, sess) {
  const qattaId = String(body.qattaId || '').trim();
  // Always trust the authenticated session member name (admins may specify another member if needed)
  const memberName = isMemberAdmin(sess) && body.memberName
    ? String(body.memberName).trim()
    : String(sess.name || '').trim();
  const amount = Number(body.amount || 0);
  const channel = String(body.channel || '').trim();
  const receiptBase64 = String(body.receiptBase64 || '').trim();
  const receiptMime = String(body.receiptMime || 'image/jpeg').trim();
  const receiptName = String(body.receiptName || 'receipt.jpg').trim();

  if (!qattaId || !memberName) throw new Error('بيانات القطة أو العضو غير مكتملة');

  const sheet = ss.getSheetByName('المدفوعات');
  const existing = findActivePaymentForMember(sheet, qattaId, memberName);
  if (existing) {
    const st = String(existing['الحالة'] || '').trim();
    if (st === 'معتمد') {
      throw new Error('تم اعتماد سدادك مسبقاً في هذه القطة');
    }
    throw new Error('لديك إيصال قيد المراجعة بالفعل لهذه القطة');
  }

  let receiptUrl = '';
  if (receiptBase64) {
    const cleanB64 = receiptBase64.includes(',') ? receiptBase64.split(',')[1] : receiptBase64;
    const blob = Utilities.newBlob(Utilities.base64Decode(cleanB64), receiptMime, receiptName);
    const folder = getOrCreateFolder(LOGO_FOLDER_NAME);
    const file = folder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    receiptUrl = 'https://lh3.googleusercontent.com/d/' + file.getId();
  }

  const nextId = getNextNumericId(sheet);
  const nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
  sheet.appendRow([nextId, qattaId, memberName, amount, channel, receiptUrl, 'قيد المراجعة', nowStr]);

  return { id: nextId, receiptUrl };
}

function autoCloseQattaIfComplete(ss, qattaId) {
  const qSheet = ss.getSheetByName('القطات');
  const pSheet = ss.getSheetByName('المدفوعات');
  if (!qSheet || !pSheet || qSheet.getLastRow() < 2) return false;

  const qData = qSheet.getDataRange().getValues();
  const qHeaders = qData[0].map(h => String(h || '').trim());
  const idCol = qHeaders.indexOf('ID');
  const statusCol = qHeaders.indexOf('الحالة');
  const partCol = qHeaders.indexOf('المشاركون');

  if (idCol === -1 || statusCol === -1) return false;

  for (let i = 1; i < qData.length; i++) {
    if (String(qData[i][idCol] || '').trim() === String(qattaId).trim()) {
      const rawPart = partCol > -1 ? String(qData[i][partCol] || '').trim() : '';
      const participants = rawPart
        ? rawPart.split(',').map(s => s.trim()).filter(Boolean)
        : DEFAULT_CORE_MEMBERS;

      if (participants.length === 0) return false;

      const payments = sheetToObjects(pSheet);
      const approvedNames = new Set(
        payments
          .filter(p =>
            String(p['رقم_القطة'] || '').trim() === String(qattaId).trim() &&
            String(p['الحالة'] || '').trim() === 'معتمد'
          )
          .map(p => String(p['اسم_العضو'] || '').trim())
      );

      const allPaid = participants.every(name => approvedNames.has(name));
      if (allPaid) {
        qSheet.getRange(i + 1, statusCol + 1).setValue('مغلقة');
        return true;
      }
      break;
    }
  }
  return false;
}

function reviewPayment(ss, body) {
  const paymentId = String(body.paymentId || '').trim();
  const status = String(body.status || 'معتمد').trim();
  if (!paymentId) throw new Error('رقم الدفعة مطلوب');

  const sheet = ss.getSheetByName('المدفوعات');
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) throw new Error('لا توجد مدفوعات');

  const vals = sheet.getRange(2, 1, lastRow - 1, 8).getValues();
  for (let i = 0; i < vals.length; i++) {
    if (String(vals[i][0]).trim() === paymentId) {
      sheet.getRange(i + 2, 7).setValue(status);
      const qattaId = String(vals[i][1] || '').trim();
      const closed = status === 'معتمد' ? autoCloseQattaIfComplete(ss, qattaId) : false;
      return { paymentId, status, autoClosed: closed };
    }
  }
  throw new Error('لم يتم العثور على الدفعة');
}

function manualMarkPaid(ss, body) {
  const qattaId = String(body.qattaId || '').trim();
  const memberName = String(body.memberName || '').trim();
  const amount = Number(body.amount || 0);
  const channel = String(body.channel || 'اعتماد مباشر (أدمن)').trim();
  if (!qattaId || !memberName) throw new Error('بيانات القطة أو العضو غير مكتملة');

  const sheet = ss.getSheetByName('المدفوعات');
  const existing = findActivePaymentForMember(sheet, qattaId, memberName);
  if (existing && String(existing['الحالة'] || '').trim() === 'معتمد') {
    throw new Error('تم اعتماد سداد ' + memberName + ' مسبقاً في هذه القطة');
  }

  // If there was a pending payment for the same member & qatta, approve it in-place instead of creating a duplicate
  if (existing && String(existing['الحالة'] || '').trim() === 'قيد المراجعة') {
    return reviewPayment(ss, { paymentId: existing.ID, status: 'معتمد' });
  }

  const nextId = getNextNumericId(sheet);
  const nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
  sheet.appendRow([nextId, qattaId, memberName, amount, channel, '', 'معتمد', nowStr]);

  const closed = autoCloseQattaIfComplete(ss, qattaId);
  return { id: nextId, memberName, qattaId, amount, autoClosed: closed };
}

function createQatta(ss, body) {
  const title = String(body.title || '').trim();
  const amount = Number(body.amount || 0);
  const type = String(body.type || 'مجدولة').trim();
  const participants = Array.isArray(body.participants)
    ? body.participants.map(p => String(p || '').trim()).filter(Boolean).join(', ')
    : String(body.participants || '').trim();

  if (!title || amount <= 0) throw new Error('يرجى إدخال اسم القطة ومبلغ صحيح');

  const sheet = ss.getSheetByName('القطات');
  const existing = sheetToObjects(sheet);
  let maxQ = 0;
  existing.forEach(q => {
    const n = parseInt(String(q.ID || '').replace(/[^\d]/g, ''), 10);
    if (!isNaN(n) && n > maxQ) maxQ = n;
  });
  const id = 'Q' + (maxQ + 1);
  const nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');

  const headers = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 7)).getValues()[0].map(h => String(h || '').trim());
  if (headers.indexOf('المشاركون') === -1 && sheet.getLastColumn() >= 6) {
    sheet.getRange(1, 7).setValue('المشاركون');
  }
  sheet.appendRow([id, title, amount, type, 'مفتوحة', nowStr, participants]);

  return { id, participants };
}

function toggleQattaStatus(ss, body) {
  const qattaId = String(body.qattaId || '').trim();
  const newStatus = String(body.status || '').trim();
  if (!qattaId || !newStatus) throw new Error('معرف القطة والحالة مطلوبان');

  const sheet = ss.getSheetByName('القطات');
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) throw new Error('لا توجد قطات');

  const vals = sheet.getRange(2, 1, lastRow - 1, 6).getValues();
  for (let i = 0; i < vals.length; i++) {
    if (String(vals[i][0]).trim() === qattaId) {
      sheet.getRange(i + 2, 5).setValue(newStatus);
      return { qattaId, status: newStatus };
    }
  }
  throw new Error('لم يتم العثور على القطة');
}

function deleteQattaWithPayments(ss, body) {
  const qattaId = String(body.qattaId || '').trim();
  if (!qattaId) throw new Error('معرف القطة مطلوب');

  const qSheet = ss.getSheetByName('القطات');
  if (!qSheet || qSheet.getLastRow() < 2) throw new Error('لا توجد قطات');

  let deletedQatta = false;
  const qVals = qSheet.getRange(2, 1, qSheet.getLastRow() - 1, 1).getValues();
  for (let i = qVals.length - 1; i >= 0; i--) {
    if (String(qVals[i][0]).trim() === qattaId) {
      qSheet.deleteRow(i + 2);
      deletedQatta = true;
    }
  }
  if (!deletedQatta) throw new Error('لم يتم العثور على القطة');

  let deletedPaymentsCount = 0;
  const pSheet = ss.getSheetByName('المدفوعات');
  if (pSheet && pSheet.getLastRow() >= 2) {
    const pVals = pSheet.getRange(2, 1, pSheet.getLastRow() - 1, 2).getValues();
    for (let j = pVals.length - 1; j >= 0; j--) {
      if (String(pVals[j][1]).trim() === qattaId) {
        pSheet.deleteRow(j + 2);
        deletedPaymentsCount++;
      }
    }
  }

  return { qattaId, deletedPaymentsCount };
}

function saveGameScore(ss, body, sess) {
  const gameName = String(body.game || '').trim();
  const memberName = String(sess.name || '').trim();
  const score = Number(body.score || 0);
  const details = String(body.details || '').trim();

  if (!gameName || !memberName) throw new Error('اسم اللعبة والعضو مطلوبان');

  const sheet = getOrCreateGamesSheet(ss);
  const nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');
  const lastRow = sheet.getLastRow();

  if (lastRow >= 2) {
    const vals = sheet.getRange(2, 1, lastRow - 1, 6).getValues();
    let bestRowIndex = -1;
    let maxExistingScore = -1;

    for (let i = 0; i < vals.length; i++) {
      if (String(vals[i][1]).trim() === gameName && String(vals[i][2]).trim() === memberName) {
        const sVal = Number(vals[i][3] || 0);
        if (bestRowIndex === -1) bestRowIndex = i + 2;
        if (sVal > maxExistingScore) {
          maxExistingScore = sVal;
          bestRowIndex = i + 2;
        }
      }
    }

    if (bestRowIndex > -1) {
      if (score > maxExistingScore) {
        sheet.getRange(bestRowIndex, 4).setValue(score);
        sheet.getRange(bestRowIndex, 5).setValue(details);
        sheet.getRange(bestRowIndex, 6).setValue(nowStr);
        return { updated: true, highScore: score };
      }
      return { updated: false, highScore: maxExistingScore };
    }
  }

  const nextId = getNextNumericId(sheet);
  sheet.appendRow([nextId, gameName, memberName, score, details, nowStr]);
  return { updated: true, highScore: score };
}

function saveDarChallengeState(ss, body) {
  const sessionState = body.sessionState || {};
  saveSettings(ss, { 'تحدي_الدار_الجلسة': JSON.stringify(sessionState) });
  return { sessionState };
}

function submitDarChallengeAnswer(ss, body, sess) {
  const memberName = String(sess.name || '').trim();
  const pointsEarned = Math.max(0, Math.min(200, Number(body.points || 0)));
  const questionIndex = Number(body.questionIndex || 0);
  const questionKey = String(body.questionKey || ('q_' + questionIndex)).trim();
  if (!memberName) throw new Error('اسم العضو مطلوب');

  // Prevent duplicate point submission for the same question key
  const dedupKey = 'ch_ans_' + memberName + '_' + questionKey;
  const cache = CacheService.getScriptCache();
  if (cache.get(dedupKey)) {
    return { memberName, duplicate: true };
  }
  cache.put(dedupKey, '1', 3600);

  const sheet = getOrCreateGamesSheet(ss);
  const nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');
  const lastRow = sheet.getLastRow();

  let newTotal = pointsEarned;
  if (lastRow >= 2) {
    const vals = sheet.getRange(2, 1, lastRow - 1, 6).getValues();
    for (let i = 0; i < vals.length; i++) {
      if (String(vals[i][1]).trim() === 'تحدي الدار' && String(vals[i][2]).trim() === memberName) {
        newTotal = Number(vals[i][3] || 0) + pointsEarned;
        sheet.getRange(i + 2, 4).setValue(newTotal);
        sheet.getRange(i + 2, 5).setValue('سؤال ' + (questionIndex + 1));
        sheet.getRange(i + 2, 6).setValue(nowStr);
        return { memberName, totalScore: newTotal };
      }
    }
  }

  const nextId = getNextNumericId(sheet);
  sheet.appendRow([nextId, 'تحدي الدار', memberName, newTotal, 'سؤال ' + (questionIndex + 1), nowStr]);
  return { memberName, totalScore: newTotal };
}

function geminiAssist(ss, body, sess) {
  const apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!apiKey) {
    throw new Error('لم يتم ضبط GEMINI_API_KEY في خصائص السكريبت (Script Properties)');
  }

  const mode = String(body.mode || 'parseQatta').trim();
  const promptText = String(body.prompt || '').trim();
  const allData = getScopedData(ss, sess);
  const todayStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');

  const qattaMap = {};
  allData.qattat.forEach(q => {
    const qId = String(q.ID || '').trim();
    if (qId) {
      qattaMap[qId] = {
        id: qId,
        title: String(q['اسم_القطة'] || '').trim(),
        amount: parseFloat(String(q['المبلغ'] || '0').replace(/[^\d.]/g, '')) || 0,
        type: String(q['النوع'] || '').trim(),
        status: String(q['الحالة'] || '').trim(),
        date: String(q['التاريخ'] || '').trim(),
        participants: String(q['المشاركون'] || '').trim()
      };
    }
  });

  let instruction = '';
  if (mode === 'parseQatta') {
    const membersList = allData.members.map(m => String(m['الاسم'] || '').trim()).filter(Boolean);
    instruction = [
      'أنت مساعد ذكي لمنصة قطات عائلية. حلل طلب المستخدم واستخرج بيانات القطة وأعد النتيجة بصيغة JSON فقط بدون أي نص إضافي أو علامات markdown أو أسطر جديدة داخل القيم النصية.',
      'قائمة الأعضاء المسجلين في النظام: [' + membersList.join(', ') + '].',
      'الحقول المطلوبة في JSON:',
      '{"title": "اسم القطة مختصر وواضح", "type": "مجدولة أو غير مجدولة", "amountMode": "total إذا ذكر مبلغاً إجمالياً أو perPerson إذا ذكر مبلغاً لكل شخص", "amount": رقم_فقط, "participants": ["أسماء الأعضاء المختارين من القائمة المسجلة فقط"], "message": "رسالة واتساب عائلية ودودة ومختصرة بسطر واحد واضح لإعلان القطة"}',
      'ملاحظات: إذا قال "الأساسيين" اختر الأساسيين (' + DEFAULT_CORE_MEMBERS.join('، ') + ') الموجودين في القائمة. إذا قال "الكل" اختر جميع المسجلين.',
      'طلب المستخدم: ' + promptText
    ].join('\n');
  } else if (mode === 'quizGen') {
    const topic = String(body.topic || 'متنوع ديني وثقافي').trim();
    const count = Number(body.count || 5);
    instruction = [
      'أنت صانع أسئلة لمسابقة «تحدي الدار» العائلية. أنشئ ' + count + ' أسئلة جديدة وممتعة باللغة العربية حول: ' + topic + '.',
      'أعد النتيجة بصيغة JSON فقط بدون أي نص خارجي أو markdown كالتالي:',
      '{"questions":[{"q":"نص السؤال","options":["خيار 1","خيار 2","خيار 3","خيار 4"],"answerIndex":0}]}',
      'حيث answerIndex هو رقم الخيار الصحيح من 0 إلى 3. اجعل الأسئلة واضحة ومناسبة للعائلة.'
    ].join('\n');
  } else if (mode === 'memberChat') {
    const memberName = String(sess.name || '').trim();
    const isAdmin = isMemberAdmin(sess);

    const enrichedPayments = allData.payments.map(p => {
      const qId = String(p['رقم_القطة'] || '').trim();
      const qInfo = qattaMap[qId] || {};
      const payDate = String(p['التاريخ'] || '').trim() || qInfo.date || '';
      return {
        member: String(p['اسم_العضو'] || '').trim(),
        qattaId: qId,
        qattaName: qInfo.title || qId,
        qattaType: qInfo.type || '',
        qattaDate: qInfo.date || '',
        amount: parseFloat(String(p['المبلغ'] || '0').replace(/[^\d.]/g, '')) || 0,
        status: String(p['الحالة'] || '').trim(),
        channel: String(p['قناة_الدفع'] || '').trim(),
        paidDate: payDate
      };
    });

    const gamesSummary = allData.games.map(g => ({
      game: g['اللعبة'],
      member: g['اسم_العضو'],
      highScore: Number(g['السكور'] || 0),
      date: g['التاريخ']
    }));

    let contextJson = '';
    if (isAdmin) {
      contextJson = JSON.stringify({
        today: todayStr,
        viewerRole: 'أدمن (صلاحية كاملة على كل المنصة)',
        viewerName: memberName,
        members: allData.members.map(m => ({ name: m['الاسم'], role: m['الدور'], category: m['الفئة'] })),
        allQattat: Object.values(qattaMap),
        allPayments: enrichedPayments,
        gamesLeaderboard: gamesSummary
      });
    } else {
      const myPayments = enrichedPayments.filter(p => p.member === memberName);
      const myOpenQattat = Object.values(qattaMap).filter(q => {
        if (q.status !== 'مفتوحة') return false;
        const list = q.participants;
        if (!list) return q.type === 'مجدولة';
        return list.split(',').map(s => s.trim()).includes(memberName);
      }).map(q => {
        const paid = myPayments.some(p => p.qattaId === q.id && p.status !== 'مرفوض');
        return { name: q.title, amount: q.amount, date: q.date, paid };
      });

      contextJson = JSON.stringify({
        today: todayStr,
        viewerRole: 'عضو (بياناته الشخصية + لوحة صدارة الألعاب العامة فقط)',
        memberName,
        myPayments,
        myOpenQattat,
        gamesLeaderboard: gamesSummary
      });
    }

    instruction = [
      'أنت BSM Ai، المساعد الذكي لمنصة «دار سَرَّة» العائلية. تاريخ اليوم هو: ' + todayStr + '.',
      'ميزات وألعاب المنصة التي يمكنك شرحها ومساعدة الأعضاء فيها: القطات (العامة والخاصة)، المدفوعات والإيصالات، طلبات الوالدة، الذكريات والمناسبات، الجمعات والضيافة، التصويت السريع، وصالة الألعاب (تحدي الدار، برا السالفة، إنسان حيوان نبات، تحدي الكلمة اليومي من 5 حروف، ولعبة 2048).',
      'قواعد الرد:',
      '1. أجب على سؤال المستخدم مباشرة وبطريقة طبيعية وذكية ومختصرة دون حشو.',
      '2. إذا سأل عن شرح أي لعبة أو قسم في المنصة، اشرح له الطريقة بوضوح وبساطة.',
      '3. إذا سأل عن فترة زمنية فاحسب المجموع والعدد بدقة من التواريخ الفعلية للدفعات المعتمدة (paidDate أو qattaDate) حتى تاريخ اليوم (' + todayStr + ').',
      '4. اذكر دائماً اسم القطة الحقيقي (qattaName) والمبلغ عند الحديث عن أي قطة.',
      '5. إذا كان المستخدم عضواً عادياً وسأل عن مدفوعات عضو آخر، اعتذر بلطف واذكر أنك تعرض له بياناته الخاصة فقط.',
      '6. فقط إذا سأل المستخدم سؤالاً بعيداً تماماً عن المنصة وعن الألعاب والقطات والعائلة (مثل السياسة أو الكورة أو مواضيع عشوائية)، رد بخفة: "هذا الموضوع خارج اختصاص المنصة، ناقش فيه أبو ود".',
      '7. لا تستخدم رموز تنسيق مثل ** أو # في الرد.',
      'البيانات المتاحة: ' + contextJson,
      'سؤال المستخدم: ' + promptText
    ].join('\n');
  } else {
    instruction = 'أنت مساعد منصة «دار سَرَّة» العائلية. أجب باختصار ولطف: ' + promptText;
  }

  const modelsToTry = [GEMINI_MODEL, 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];
  let parsed = null;
  let lastErrorMsg = '';

  for (let i = 0; i < modelsToTry.length; i++) {
    const modelName = modelsToTry[i];
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + modelName + ':generateContent?key=' + encodeURIComponent(apiKey);
    const response = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({
        contents: [{ parts: [{ text: instruction }] }]
      }),
      muteHttpExceptions: true
    });

    const data = JSON.parse(response.getContentText());
    if (!data.error) {
      parsed = data;
      break;
    }
    lastErrorMsg = data.error.message || 'خطأ من Gemini API';
    if (!/high demand|overloaded|not found|503|429|404/i.test(lastErrorMsg)) {
      throw new Error(lastErrorMsg);
    }
  }

  if (!parsed) {
    throw new Error('الخادم مزدحم حالياً، حاول مرة أخرى بعد ثوانٍ: ' + lastErrorMsg);
  }

  const replyParts = (((parsed.candidates || [])[0] || {}).content || {}).parts || [];
  const textOut = replyParts.map(p => p.text || '').join('\n').trim();

  if (mode === 'parseQatta' || mode === 'quizGen') {
    const cleaned = textOut
      .replace(/```json/gi, '')
      .replace(/```/g, '')
      .replace(/[\u0000-\u001F]+/g, ' ')
      .trim();

    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    const jsonSlice = (firstBrace > -1 && lastBrace > firstBrace)
      ? cleaned.slice(firstBrace, lastBrace + 1)
      : cleaned;

    const structured = JSON.parse(jsonSlice);
    if (mode === 'parseQatta') {
      return { parsedQatta: structured, reply: structured.message || textOut };
    }
    return { quiz: structured };
  }

  return { reply: textOut.replace(/\*\*/g, '') };
}