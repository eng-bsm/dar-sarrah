/**
 * دار سَرَّة — Central Configuration
 * لتفعيل Supabase في دقيقتين: ضع SUPABASE_URL و SUPABASE_ANON_KEY أدناه (أو من لوحة الأدمن).
 */
window.DAR_CONFIG = {
  APP_URL: 'https://eng-bsm.github.io/dar-sarrah/',
  DEFAULT_LOGO: '../assets/dar-sarrah-logo.png',
  CORE_MEMBERS: ['علي', 'حسين', 'سعد', 'سلطان', 'فهد', 'محمد', 'بسام'],

  // 1) Supabase (Primary Realtime Engine — leave empty until ready to connect)
  SUPABASE_URL: '',
  SUPABASE_ANON_KEY: '',

  // 2) Existing Google Apps Script Fallback (keeps live 2026 Sheet working right now)
  GAS_API_URL: 'https://script.google.com/macros/s/AKfycby7QBRznFzT4G6MLcHkOyGgXZu06MorTT22NaFHEzuI_ZX6wFAFDVKe_ZQ--_EeNzS0/exec',

  // Default Brand & BSM Ai Identity
  DEFAULTS: {
    'عنوان_المنصة': 'دار سَرَّة',
    'الوصف_الفرعي': 'بيت العائلة الرقمي للقطات، التواصل، وصناعة الذكريات',
    'نص_الترحيب': 'حياكم الله في دار سَرَّة',
    'الدعاء': 'اللهم احفظ الوالدة وبارك في عمرها واجمعنا على الخير',
    'اسم_المساعد': 'BSM Ai',
    'وصف_المساعد': 'آخر العنقود في خدمتكم',
    'ايموجي_المساعد': '🤖',
    'صورة_المساعد': ''
  }
};
