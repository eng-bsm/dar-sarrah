/**
 * دار سَرَّة — Central Configuration
 * لتفعيل Supabase في دقيقتين: ضع SUPABASE_URL و SUPABASE_ANON_KEY أدناه (أو من لوحة الأدمن).
 */
window.DAR_CONFIG = {
  APP_VERSION: '20261230v53',
  APP_VERSION_LABEL: 'v53',
  APP_URL: 'https://eng-bsm.github.io/dar-sarrah/',
  DEFAULT_LOGO: '',
  CORE_MEMBERS: ['علي', 'حسين', 'سعد', 'سلطان', 'فهد', 'محمد', 'بسام'],

  // 1) Supabase (Primary Realtime Engine)
  SUPABASE_URL: 'https://ttrqnhtwciumkzfpcvan.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable__beCXatvX-z-yxWe9A8iEg_X88IHJhS',
  // Web Push VAPID Public Key (ضع المفتاح العام هنا بعد تفعيل دالة send-push في Supabase)
  VAPID_PUBLIC_KEY: '',

  // 2) Existing Google Apps Script Fallback (keeps live 2026 Sheet working right now)
  GAS_API_URL: 'https://script.google.com/macros/s/AKfycby7QBRznFzT4G6MLcHkOyGgXZu06MorTT22NaFHEzuI_ZX6wFAFDVKe_ZQ--_EeNzS0/exec',

  // Default Brand & BSM Ai Identity
  DEFAULTS: {
    'عنوان_المنصة': 'دار سَرَّة',
    'الوصف_الفرعي': 'بيت العائلة الرقمي للقطات، التواصل، وصناعة الذكريات',
    'نص_الترحيب': 'حياكم الله في دار سَرَّة',
    'الدعاء': 'اللهم احفظ الوالدة وبارك في عمرها واجمعنا على الخير',
    'اسم_المساعد': 'BSM Ai',
    'وصف_المساعد': 'مساعد دار سَرَّة الذكي',
    'ايموجي_المساعد': '🤖',
    'صورة_المساعد': ''
  }
};
