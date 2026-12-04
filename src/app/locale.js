// The site's language (F-01, DEC-071): one address for every language. The first
// visit follows the browser (Dutch browser → Dutch); a choice made with the
// EN | NL switch is remembered in this browser. Switching re-renders the text in
// place, so the 3D view and the open section stay where they are.
import { chooseLocale, getLocale, onLocaleChange, setLocale, t } from '../content/index.js';

export const LOCALE_KEY = 'locale';

/** localStorage can be missing or blocked (private mode, strict settings): then the choice just isn't remembered. */
const storage = {
  get(key) { try { return globalThis.localStorage?.getItem(key) ?? null; } catch { return null; } },
  set(key, value) { try { globalThis.localStorage?.setItem(key, value); } catch { /* not remembered */ } },
};

/**
 * Picks the language for this visit and keeps the page's own language, title and
 * description in step with it.
 * @param {{ doc?: Document, languages?: readonly string[], stored?: string | null }} [options]
 * @returns {string} the chosen language code
 */
export function initLocale({ doc = document, languages = browserLanguages(), stored = storage.get(LOCALE_KEY) } = {}) {
  setLocale(chooseLocale({ stored, languages }));
  applyToDocument(doc);
  onLocaleChange(() => applyToDocument(doc));
  return getLocale();
}

/**
 * The visitor picked a language: switch and remember it.
 * @param {string} code
 */
export function switchLocale(code) {
  storage.set(LOCALE_KEY, code);
  setLocale(code);
}

function applyToDocument(doc) {
  doc.documentElement.lang = getLocale();
  doc.title = t('meta.title');
  doc.querySelector('meta[name="description"]')?.setAttribute('content', t('meta.description'));
}

function browserLanguages() {
  if (typeof navigator === 'undefined') return [];
  return navigator.languages?.length ? navigator.languages : [navigator.language].filter(Boolean);
}
