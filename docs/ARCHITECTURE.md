# معمارية منصة دار سَرَّة (Current Architecture)

## نظرة عامة
تعتمد النسخة المنقولة حالياً (Baseline v1) على بنية خفيفة بدون خوادم تقليدية (Serverless):

```text
[المتصفح / الجوال]
        │  HTTPS (GitHub Pages: https://eng-bsm.github.io/dar-sarrah/)
        ▼
[frontend/index.html]  (HTML5 + Tailwind CSS + Vanilla JS + LocalStorage Cache)
        │  GET / POST (JSON / Query Params)
        ▼
[gas/Code.gs]          (Google Apps Script Web App)
        ├──► Google Sheets (منصة قطات العائلة)
        │      ├── الأعضاء
        │      ├── القطات
        │      ├── المدفوعات
        │      ├── الألعاب_والفعاليات
        │      └── الإعدادات (شاملة حالة جلسة تحدي الدار JSON)
        ├──► Google Drive (مجلد: دار سرة - الشعارات والإيصالات)
        └──► Gemini API (عبر GEMINI_API_KEY في Script Properties)
               ├── parseQatta  (تحليل أوامر إنشاء القطات + رسالة واتساب)
               ├── quizGen     (توليد أسئلة تحدي الدار)
               └── memberChat  (مساعد ذكي مقيد بصلاحيات العضو/الأدمن)
```

## نقاط النهاية في `gas/Code.gs` (`action`)
| العملية (`action`) | الوصف |
| --- | --- |
| `getData` | جلب البيانات حسب نطاق صلاحية المستخدم (`viewerName`) |
| `login` / `authenticate` | التحقق من دخول العضو |
| `register` | تسجيل عضو جديد وتحديد فئته ودوره |
| `saveSettings` | تحديث مفاتيح ورقة `الإعدادات` |
| `uploadLogo` / `deleteLogo` | رفع/حذف الشعار في Google Drive وتحديث `رابط_اللوقو` |
| `createQatta` | إنشاء قطة جديدة (`Q#`) وتحديد المشاركين |
| `toggleQattaStatus` | فتح أو إغلاق القطة يدوياً |
| `deleteQatta` | حذف القطة مع كافة مدفوعاتها المرتبطة |
| `uploadPayment` | رفع إيصال سداد عضو بحالة «قيد المراجعة» |
| `reviewPayment` | اعتماد/رفض دفعة مع إغلاق تلقائي للقطة عند اكتمال السداد |
| `manualMarkPaid` | اعتماد سداد مباشر من الأدمن مع إغلاق تلقائي عند الاكتمال |
| `saveGameScore` | حفظ/تحديث أعلى سكور لألعاب السولو (الثعبان، 2048) |
| `saveDarChallengeState` | حفظ حالة جلسة «تحدي الدار» الجماعية |
| `submitDarChallengeAnswer` | تجميع نقاط إجابات «تحدي الدار» |
| `geminiAssist` | تشغيل قدرات Gemini (`parseQatta`, `quizGen`, `memberChat`) |
