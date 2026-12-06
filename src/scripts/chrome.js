// What every page shares: dialogs, donations, downloads, support forms, guides index filter,
// language and phone menus, theme toggle and the reader's climate.
import { initDialogs } from './dialogs.js';
import { initDonate } from './donate.js';
import { initDownloads } from './downloads.js';
import { initSupportForms } from './support-form.js';
import { initClimate } from './climate.js';
import { text } from './page-data.js';

const root = document.documentElement;
const isDark = () => root.dataset.theme === 'dark' || (!root.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches);

function initGuidesIndex() {
  const toc = document.getElementById('guides-toc');
  const tabs = [...document.querySelectorAll('.topic-tabs [data-topic-filter]')];
  if (!toc || !tabs.length || toc.dataset.guidesInit === '1') return;
  toc.dataset.guidesInit = '1';
  const rows = [...toc.querySelectorAll('.toc-row')];

  function applyFilter(topic, syncUrl) {
    const active = tabs.some((tab) => tab.dataset.topicFilter === topic) ? topic : 'all';
    for (const tab of tabs) {
      tab.setAttribute('aria-pressed', String(tab.dataset.topicFilter === active));
    }
    for (const row of rows) {
      const topics = (row.dataset.topic || '').split(/\s+/);
      row.hidden = active !== 'all' && !topics.includes(active);
    }
    if (syncUrl) {
      const url = new URL(location.href);
      if (active === 'all') url.searchParams.delete('topic');
      else url.searchParams.set('topic', active);
      history.replaceState(null, '', url);
    }
  }

  for (const tab of tabs) {
    tab.addEventListener('click', () => applyFilter(tab.dataset.topicFilter || 'all', true));
  }
  const initial = new URLSearchParams(location.search).get('topic') || 'all';
  applyFilter(initial, false);
}

// onThemeChange runs now and after every theme change, for canvases that draw with the tokens.
export function initChrome({ onThemeChange = () => {} } = {}) {
  initDialogs();
  initDonate();
  initDownloads();
  initSupportForms();
  initGuidesIndex();
  initClimate();

  // The language menu and the phone Menu close on outside click, Escape, focusout, and item activation.
  const menus = [...document.querySelectorAll('[data-lang-menu], [data-nav-menu]')];
  document.addEventListener('click', (event) => {
    for (const menu of menus) if (!menu.contains(event.target)) menu.open = false;
  });
  for (const menu of menus) {
    const summary = menu.querySelector('summary');
    menu.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && menu.open) { menu.open = false; summary?.focus(); }
    });
    menu.addEventListener('focusout', (event) => {
      if (event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false;
    });
    menu.addEventListener('click', (event) => {
      if (event.target.closest('a, button')) menu.open = false;
    });
  }

  const toggle = document.querySelector('[data-theme-toggle]');
  const apply = () => {
    toggle?.setAttribute('aria-label', text(isDark() ? 'header.themeLight' : 'header.themeDark'));
    onThemeChange();
  };
  toggle?.addEventListener('click', () => {
    root.dataset.theme = isDark() ? 'light' : 'dark';
    try { localStorage.setItem('canopi-theme', root.dataset.theme); } catch {}
    apply();
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (!root.dataset.theme) apply(); });
  apply();
}
