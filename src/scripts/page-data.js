// The page's language, release and strings, written by src/components/PageData.astro.
const raw = document.getElementById('page-data')?.textContent;
const data = raw ? JSON.parse(raw) : { lang: 'en', version: '', installers: {}, strings: {} };

export const { lang, version, installers } = data;

function interpolate(template, replacements = {}) {
  return String(template).replace(/\{(\w+)\}/g, (match, name) => (name in replacements ? String(replacements[name]) : match));
}

// The same placeholder rule as src/i18n/utils.ts: {name} is replaced, unknown ones stay.
export function text(key, replacements = {}) {
  const value = data.strings?.[key] ?? key;
  return interpolate(value, replacements);
}

// Stage 1 fallback helper until Stage 2 (M2.1) adds new keys to all 11 locale JSON files.
export function textOr(key, fallback, replacements = {}) {
  const value = data.strings?.[key];
  const resolved = value && value !== key ? value : fallback;
  return interpolate(resolved, replacements);
}
