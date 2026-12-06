// Get Canopi download dialog + Post-Download HelloAsso Gratitude transition.
// Works without JS (all 6 direct installer links are accessible); JS adds OS detection,
// macOS chip row highlight when architecture is hidden (Safari/Firefox), and post-download
// transition to the gratitude view without preventing native download navigation.
import { detectInstaller, isMacDesktop } from '../lib/installer.mjs';
import { getDialogOpener, openDialog } from './dialogs.js';
import { openDonate } from './donate.js';
import { installers, textOr, version } from './page-data.js';

function filenameFromUrl(url) {
  if (!url) return '';
  try {
    return url.split('/').pop() || '';
  } catch {
    return '';
  }
}

function updateGratitudeTax(el, amount) {
  if (!el) return;
  if (amount === null) {
    el.textContent = textOr('support.taxNoAmount', '66% tax deductible in France · HelloAsso emails your receipt');
    return;
  }
  const net = (amount * 0.34).toFixed(2);
  const strong = document.createElement('strong');
  strong.textContent = `€${net}`;
  const tail = textOr('support.taxAfter', 'after 66% French tax deduction · HelloAsso emails your receipt');
  el.replaceChildren(strong, ` ${tail}`);
}

export function initDownloads() {
  const dialog = document.querySelector('[data-downloads-dialog]');
  if (!dialog) return;
  if (dialog.dataset.downloadsBound === 'true') return;
  dialog.dataset.downloadsBound = 'true';

  const downloadPanel = dialog.querySelector('[data-view-panel="download"]');
  const gratitudePanel = dialog.querySelector('[data-view-panel="gratitude"]');
  const recommended = dialog.querySelector('[data-recommended-dl]');
  const macRow = dialog.querySelector('[data-os-row="macos"]');
  const gratFile = dialog.querySelector('#grat-file');
  const gratDirectLink = dialog.querySelector('#grat-direct-link');

  const gratForm = dialog.querySelector('[data-grat-form]');
  const gBtns = gratForm ? [...gratForm.querySelectorAll('[data-gamt]')] : [];
  const gWrap = gratForm?.querySelector('[data-grat-custom-wrap]') ?? null;
  const gInput = gratForm?.querySelector('[data-grat-custom]') ?? null;
  const gCta = gratForm?.querySelector('[data-grat-cta]') ?? null;
  const gTax = gratForm?.querySelector('[data-grat-tax]') ?? null;

  let gAmt = gBtns.find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.gamt || '15';

  function setView(view) {
    const next = view === 'gratitude' ? 'gratitude' : 'download';
    dialog.dataset.view = next;
    if (downloadPanel) downloadPanel.hidden = next !== 'download';
    if (gratitudePanel) gratitudePanel.hidden = next !== 'gratitude';
    dialog.setAttribute('aria-labelledby', next === 'gratitude' ? 'grat-title' : 'downloads-title');
  }

  function renderRecommendation(platform = '', architecture = '', bitness = '') {
    const ua = navigator.userAgent;
    const key = detectInstaller(ua, platform, architecture, navigator.maxTouchPoints, bitness);
    const unsureMac = !key && isMacDesktop(ua, platform, navigator.maxTouchPoints);

    for (const row of dialog.querySelectorAll('[data-os-row]')) delete row.dataset.recommended;
    for (const link of dialog.querySelectorAll('.os-dl[data-installer]')) delete link.dataset.recommended;

    if (key && installers?.[key] && recommended) {
      const item = installers[key];
      recommended.hidden = false;
      recommended.href = item.url;
      recommended.dataset.installer = key;
      recommended.dataset.triggerDl = filenameFromUrl(item.url);
      recommended.textContent = textOr('download.recommendedBtn', '{label} · {name} ↓', {
        label: item.label || 'Download',
        name: item.name || '',
      });
      const matchingLink = dialog.querySelector(`.os-dl[data-installer="${key}"]`);
      if (matchingLink) matchingLink.dataset.recommended = 'true';
    } else if (unsureMac) {
      if (recommended) recommended.hidden = true;
      if (macRow) macRow.dataset.recommended = 'true';
      for (const macKey of ['mac-arm', 'mac-intel']) {
        const link = dialog.querySelector(`.os-dl[data-installer="${macKey}"]`);
        if (link) link.dataset.recommended = 'true';
      }
    } else {
      if (recommended) recommended.hidden = true;
    }
  }

  function activeGratitudeAmount() {
    if (gAmt !== 'other') {
      const n = Number(gAmt);
      return Number.isFinite(n) && n >= 1 ? Math.round(n * 100) / 100 : null;
    }
    const raw = gInput?.value?.trim() ?? '';
    if (!raw) return null;
    const typed = Number(raw);
    return Number.isFinite(typed) && typed >= 1 ? Math.round(typed * 100) / 100 : null;
  }

  function syncGratitude() {
    if (gWrap) gWrap.hidden = gAmt !== 'other';
    const n = activeGratitudeAmount();
    if (gCta) {
      gCta.textContent = n !== null
        ? textOr('support.ctaAmount', 'Give €{amount}{suffix} with HelloAsso →', { amount: n, suffix: '' })
        : textOr('support.ctaChoose', 'Choose amount on HelloAsso →');
    }
    updateGratitudeTax(gTax, n);
  }

  for (const btn of gBtns) {
    btn.addEventListener('click', () => {
      gAmt = btn.dataset.gamt || '15';
      for (const x of gBtns) x.setAttribute('aria-pressed', String(x === btn));
      syncGratitude();
      if (gAmt === 'other') gInput?.focus();
    });
  }
  gInput?.addEventListener('input', syncGratitude);

  gCta?.addEventListener('click', () => {
    const n = activeGratitudeAmount();
    const opener = getDialogOpener(dialog);
    if (dialog.open) dialog.close();
    openDonate({ frequency: 'once', amount: n ?? undefined, autoPay: n !== null }, opener);
  });

  dialog.addEventListener('close', () => setView('download'));

  document.addEventListener('click', (event) => {
    const target = event.target.closest('a, button');
    if (!target || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    if (target.matches('[data-open-downloads]')) {
      event.preventDefault();
      setView('download');
      openDialog(dialog, target);
      return;
    }

    if (target.matches('[data-installer], [data-trigger-dl]')) {
      // Do NOT preventDefault() — allow the native installer download to start immediately.
      const key = target.dataset.installer;
      const href = target.getAttribute('href') || installers?.[key]?.url || '#';
      const filename = target.dataset.triggerDl || filenameFromUrl(href) || installers?.[key]?.name || `Canopi Desktop v${version}`;
      if (gratFile) {
        gratFile.textContent = textOr('download.gratFile', '{filename} is downloading…', { filename });
      }
      if (gratDirectLink) gratDirectLink.href = href;
      setView('gratitude');
      if (!dialog.open) openDialog(dialog, target);
    }
  });

  setView('download');
  syncGratitude();
  renderRecommendation();
  navigator.userAgentData?.getHighEntropyValues?.(['platform', 'architecture', 'bitness'])
    .then((data) => renderRecommendation(data.platform, data.architecture, data.bitness))
    .catch(() => {});
}
