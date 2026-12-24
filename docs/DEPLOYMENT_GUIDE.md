# دليل النشر والتشغيل (Deployment Guide)

## 1. الواجهة الأمامية (GitHub Pages)
- يتم نشر الواجهة تلقائياً من الفرع `main` (المسار الجذري `/`).
- يقوم ملف `index.html` في الجذر بإعادة التوجيه مباشرة إلى `frontend/index.html`.
- الرابط المباشر للمنصة:
  **https://eng-bsm.github.io/dar-sarrah/**
- أي تحديث يُدفع إلى الفرع `main` يُنشر تلقائياً خلال أقل من دقيقة.

## 2. الخلفية (Google Apps Script)
المصدر الرسمي للخلفية محفوظ في `gas/Code.gs` و `gas/appsscript.json`.

### المتطلبات الأساسية في Google Apps Script
1. **خصائص السكريبت (Script Properties):**
   - `GEMINI_API_KEY`: مفتاح Gemini API (لا يُحفظ أبداً داخل الكود أو GitHub).
2. **النشر كتطبيق ويب (Deploy → Web App):**
   - **Execute as:** Me (`USER_DEPLOYING`)
   - **Who has access:** Anyone (`ANYONE_ANONYMOUS`)
3. عند تحديث رابط Web App في المستقبل، يتم تحديث الثابت `API_URL` في `frontend/index.html`.

### التحديث عبر `clasp` (اختياري)
1. انسخ `.clasp.json.template` إلى `.clasp.json` (متجاهل تلقائياً في `.gitignore`).
2. ضع `scriptId` الخاص بمشروع Google Apps Script.
3. نفّذ:
   ```bash
   clasp push
   ```
