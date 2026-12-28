// UI translations: one JSON file per language in web/i18n/.
const LANGS = { en: 'English', ru: 'Русский' };
const narrow = matchMedia('(max-width: 640px)');
let lang = 'en', dict = {};

export const t = key => dict[key] ?? key;
export const getLang = () => lang;
export const fmt = n => new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(n);

async function setLang(code) {
  lang = code in LANGS ? code : 'en';
  dict = await (await fetch(`i18n/${lang}.json`)).json();
  localStorage.setItem('lang', lang);
  document.documentElement.lang = lang;
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
}

/** Fills the language switcher and loads the saved or browser language. onChange runs after each switch. */
export async function initI18n(select, onChange) {
  const name = code => narrow.matches ? code.toUpperCase() : LANGS[code];
  const label = () => { for (const o of select.options) o.textContent = name(o.value); };
  for (const code in LANGS) select.add(new Option('', code));
  label();
  narrow.addEventListener('change', label);
  select.addEventListener('change', async () => { await setLang(select.value); onChange(); });
  await setLang(localStorage.getItem('lang') ?? navigator.language.slice(0, 2));
  select.value = lang;
}
