// Reads localized site navigation, language links, and theme state from the static Astro shell
// (Header.astro + #page-data) so the unified Studio Top Bar stays the single source of truth
// without duplicating URLs or bloating #ct-data.

interface SiteNavLink {
  href: string;
  label: string;
}

interface SiteLangLink {
  href: string;
  lang: string;
  hreflang: string;
  label: string;
  current: boolean;
}

interface SiteChromeInfo {
  home: SiteNavLink;
  navLinks: SiteNavLink[];
  donateLabel: string | null;
  langHeading: string;
  languages: SiteLangLink[];
  themeLabels: { dark: string; light: string };
}

export function readIsDark(): boolean {
  if (typeof document === 'undefined') return false;
  const theme = document.documentElement.dataset.theme;
  if (theme === 'dark') return true;
  if (theme === 'light') return false;
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)').matches
    : false;
}

export function toggleSiteTheme(): boolean {
  if (typeof document === 'undefined') return false;
  const headerToggle = document.querySelector<HTMLButtonElement>('.site-header [data-theme-toggle]');
  if (headerToggle) {
    headerToggle.click();
    return readIsDark();
  }
  const next = readIsDark() ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('canopi-theme', next); } catch { /* ignore private storage */ }
  return next === 'dark';
}

export function subscribeThemeChange(onChange: (dark: boolean) => void): () => void {
  if (typeof document === 'undefined') return () => {};
  const notify = () => onChange(readIsDark());
  const mo = typeof MutationObserver !== 'undefined'
    ? new MutationObserver(notify)
    : null;
  mo?.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  const mq = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null;
  mq?.addEventListener('change', notify);
  return () => {
    mo?.disconnect();
    mq?.removeEventListener('change', notify);
  };
}

export function readSiteChrome(): SiteChromeInfo {
  const fallback: SiteChromeInfo = {
    home: { href: '/', label: 'Canopi' },
    navLinks: [],
    donateLabel: null,
    langHeading: 'Language',
    languages: [],
    themeLabels: { dark: 'Switch to dark theme', light: 'Switch to light theme' },
  };
  if (typeof document === 'undefined') return fallback;

  const brand = document.querySelector<HTMLAnchorElement>('.site-header .brand');
  const home: SiteNavLink = {
    href: brand?.getAttribute('href') || '/',
    label: brand?.getAttribute('aria-label') || brand?.textContent?.trim() || 'Canopi',
  };

  const navLinks: SiteNavLink[] = [];
  const seen = new Set<string>();
  const pushLink = (a: HTMLAnchorElement | null) => {
    if (!a) return;
    const href = a.getAttribute('href');
    const label = a.textContent?.trim();
    if (!href || !label || a.getAttribute('aria-current') === 'page' || seen.has(href)) return;
    seen.add(href);
    navLinks.push({ href, label });
  };
  for (const a of document.querySelectorAll<HTMLAnchorElement>('.site-header .nav-panel-links a[href]')) {
    pushLink(a);
  }
  pushLink(document.querySelector<HTMLAnchorElement>('.tool-head-links a[href*="data-sources"]'));

  const donateBtn = document.querySelector<HTMLButtonElement>('.site-header .nav-panel-links button[data-open-donate]');
  const donateLabel = donateBtn?.textContent?.trim() || null;

  const langHeading = document.querySelector('#nav-panel-languages')?.textContent?.trim() || 'Language';
  const languages: SiteLangLink[] = [];
  for (const a of document.querySelectorAll<HTMLAnchorElement>('.site-header [data-lang-menu] a[href]')) {
    const href = a.getAttribute('href');
    const label = a.textContent?.trim();
    const lang = a.getAttribute('lang') || '';
    const hreflang = a.getAttribute('hreflang') || lang;
    if (!href || !label) continue;
    languages.push({ href, lang, hreflang, label, current: a.getAttribute('aria-current') === 'true' });
  }

  let themeLabels = fallback.themeLabels;
  try {
    const raw = document.getElementById('page-data')?.textContent;
    if (raw) {
      const parsed = JSON.parse(raw) as { strings?: Record<string, string> };
      themeLabels = {
        dark: parsed.strings?.['header.themeDark'] || fallback.themeLabels.dark,
        light: parsed.strings?.['header.themeLight'] || fallback.themeLabels.light,
      };
    }
  } catch { /* keep fallback labels */ }

  return { home, navLinks, donateLabel, langHeading, languages, themeLabels };
}
