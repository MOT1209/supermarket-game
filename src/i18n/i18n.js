import en from './en.js';
import ar from './ar.js';

// Tiny translation helper. Strings use {name} placeholders.
const DICTS = { en, ar };
let lang = 'en';
const listeners = [];

export function detectLang() {
  const nav = (navigator.language || 'en').toLowerCase();
  return nav.startsWith('ar') ? 'ar' : 'en';
}

export function getLang() { return lang; }

export function t(key, params = {}) {
  const s = DICTS[lang][key] ?? DICTS.en[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (m, k) => (params[k] !== undefined ? params[k] : m));
}

export const productName = pid => t('product.' + pid);

// Fills every element tagged data-i18n (text) or data-i18n-html (markup).
export function applyStaticText(root = document) {
  root.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-html]').forEach(el => { el.innerHTML = t(el.dataset.i18nHtml); });
  root.querySelectorAll('[data-i18n-placeholder]').forEach(el => { el.placeholder = t(el.dataset.i18nPlaceholder); });
}

export function setLang(next) {
  lang = DICTS[next] ? next : 'en';
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  applyStaticText();
  listeners.forEach(fn => fn(lang));
}

export function onLangChange(fn) { listeners.push(fn); }
