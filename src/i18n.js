// Lightweight i18n utility for SantaNote
const DEFAULT_LANG = 'en';
const SUPPORTED_LANGS = ['en', 'de', 'it', 'es'];

class I18n {
  constructor() {
    this.locale = localStorage.getItem('preferred_lang') || DEFAULT_LANG;
    if (!SUPPORTED_LANGS.includes(this.locale)) {
      this.locale = DEFAULT_LANG;
    }
    this.translations = {};
  }

  async init() {
    await this.loadTranslations(this.locale);
    this.translatePage();
  }

  async loadTranslations(lang) {
    try {
      const response = await fetch(`/locales/${lang}.json`);
      if (!response.ok) throw new Error(`Failed to load ${lang} translations`);
      this.translations = await response.json();
      this.locale = lang;
      localStorage.setItem('preferred_lang', lang);
      document.documentElement.lang = lang;
    } catch (error) {
      console.error('i18n load error:', error);
      // Fallback to English if not already there
      if (lang !== DEFAULT_LANG) {
        await this.loadTranslations(DEFAULT_LANG);
      }
    }
  }

  t(key, variables = {}) {
    const keys = key.split('.');
    let value = this.translations;
    
    for (const k of keys) {
      if (value && value[k]) {
        value = value[k];
      } else {
        return key; // Return key if translation not found
      }
    }

    if (typeof value !== 'string') return key;

    // Replace variables like {name}
    Object.keys(variables).forEach(v => {
      value = value.replace(new RegExp(`{${v}}`, 'g'), variables[v]);
    });

    return value;
  }

  resolvePlaceholders(key, text, wrapGradient = false) {
    const parent = key.includes('.') ? key.slice(0, key.lastIndexOf('.')) : '';
    return text.replace(/\{([a-z_]+)\}/g, (match, varName) => {
      let resolved = null;
      if (parent) {
        const siblingKey = `${parent}.${varName}`;
        const candidate = this.t(siblingKey);
        if (candidate !== siblingKey) resolved = candidate;
      }
      if (!resolved && varName === 'product') {
        const productName = this.t('common.product_name');
        if (productName !== 'common.product_name') resolved = productName;
      }
      if (!resolved) return match;
      if (!wrapGradient) return resolved;
      const cls = varName === 'instant_client' ? 'gradient-text-alt' : 'gradient-text';
      return `<span class="${cls}">${resolved}</span>`;
    });
  }

  translatePage() {
    const elements = document.querySelectorAll('[data-i18n]');
    elements.forEach(el => {
      const key = el.getAttribute('data-i18n');
      const attr = el.getAttribute('data-i18n-attr');
      const canRenderHtml = !attr && el.tagName !== 'TITLE' && el.tagName !== 'OPTION';

      const raw = this.t(key);
      const translation = this.resolvePlaceholders(key, raw, canRenderHtml);

      if (attr) {
        el.setAttribute(attr, translation);
      } else if (canRenderHtml && translation.includes('<') && translation.includes('>')) {
        // Special case: handle HTML tags in translations (like <strong> or gradient spans)
        el.innerHTML = translation;
      } else {
        el.textContent = translation;
      }
    });

    // Special handling for dynamic elements or placeholders if needed
  }

  async setLanguage(lang) {
    if (SUPPORTED_LANGS.includes(lang) && lang !== this.locale) {
      await this.loadTranslations(lang);
      this.translatePage();
      // Dispatch event so other components can respond
      window.dispatchEvent(new CustomEvent('languageChanged', { detail: lang }));
    }
  }
}

const i18n = new I18n();
export default i18n;
