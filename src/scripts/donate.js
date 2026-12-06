// The donation dialog's steps (src/components/DonateDialog.astro): amount, payment in HelloAsso's
// iframe, thanks. HelloAsso's iframe is created when the dialog first opens, so the page loads
// nothing from HelloAsso before a visitor wants to give.
// The amount reaches the form by postMessage, which HelloAsso accepts only on the form's first
// step: going back to change it starts a fresh form. HelloAsso posts { height } / { frameHeight }
// to resize the iframe dynamically, and posts `payment_completed` / `purchase` when complete.
import { openDialog } from './dialogs.js';
import { text, textOr } from './page-data.js';

const HELLOASSO = 'https://www.helloasso.com';
const SLOW_MS = 10000;
const MIN_FRAME_HEIGHT = 360;
const MAX_FRAME_HEIGHT = 2400;

let openDonateImpl = null;

function normalizeFreq(value) {
  return value === 'monthly' ? 'monthly' : 'once';
}

function updateTaxReadout(el, amount, suffix) {
  if (!el) return;
  if (amount === null) {
    el.textContent = textOr('support.taxNoAmount', '66% tax deductible in France · HelloAsso emails your receipt');
    return;
  }
  const net = (amount * 0.34).toFixed(2);
  const strong = document.createElement('strong');
  strong.textContent = `€${net}${suffix}`;
  const tail = textOr('support.taxAfter', 'after 66% French tax deduction · HelloAsso emails your receipt');
  el.replaceChildren(strong, ` ${tail}`);
}

export function initDonate() {
  const dialog = document.querySelector('[data-donate-dialog]');
  if (!dialog) return;
  if (dialog.dataset.donateBound === 'true') return;
  dialog.dataset.donateBound = 'true';

  const form = dialog.querySelector('[data-donate-amount]');
  const frame = dialog.querySelector('[data-donate-frame]');
  const status = frame?.querySelector('[data-donate-status]') ?? null;
  const loadingText = status?.textContent || text('donate.loading');
  const freqTabs = [...dialog.querySelectorAll('[data-dfreq]')];
  const freqInd = dialog.querySelector('[data-d-freq-ind]');
  const amtBtns = [...dialog.querySelectorAll('[data-damt]')];
  const customWrap = dialog.querySelector('[data-d-custom-wrap]');
  const customInput = dialog.querySelector('[data-d-custom]');
  const cta = dialog.querySelector('[data-d-cta]');
  const taxReadout = dialog.querySelector('[data-d-tax]');
  const haSummary = dialog.querySelector('[data-ha-summary]');
  const backBtn = dialog.querySelector('[data-donate-back]');
  const thanksBox = dialog.querySelector('[data-donate-thanks]');

  let dFreq = normalizeFreq(freqTabs.find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.dfreq);
  let dAmt = amtBtns.find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.damt || '15';
  let iframe = null;
  let selectedAmount = null;
  let sending = 0;
  let slowTimer = 0;

  function step(name, focusEl) {
    dialog.dataset.step = name;
    focusEl?.focus?.({ preventScroll: true });
  }

  function activeFreqBtn() {
    return freqTabs.find((b) => b.dataset.dfreq === dFreq) ?? freqTabs[0] ?? null;
  }

  function moveInd(btn) {
    if (!freqInd || !btn) return;
    freqInd.style.width = `${btn.offsetWidth}px`;
    freqInd.style.transform = `translateX(${btn.offsetLeft}px)`;
  }

  function activeAmount() {
    if (dAmt !== 'other') {
      const n = Number(dAmt);
      return Number.isFinite(n) && n >= 1 ? Math.round(n * 100) / 100 : null;
    }
    const raw = customInput?.value?.trim() ?? '';
    if (!raw) return null;
    const typed = Number(raw);
    return Number.isFinite(typed) && typed >= 1 ? Math.round(typed * 100) / 100 : null;
  }

  function syncDonate() {
    dialog.dataset.frequency = dFreq;
    if (customWrap) customWrap.hidden = dAmt !== 'other';
    const n = activeAmount();
    const suffix = dFreq === 'monthly' ? textOr('support.perMonth', '/month') : '';
    if (cta) {
      cta.textContent = n !== null
        ? textOr('donate.continueAmount', 'Continue to HelloAsso · €{amount}{suffix} →', { amount: n, suffix })
        : textOr('donate.continueDefault', 'Continue to HelloAsso →');
    }
    updateTaxReadout(taxReadout, n, suffix);
    if (haSummary) {
      const label = dFreq === 'monthly'
        ? textOr('donate.summaryMonthly', 'Monthly gift')
        : textOr('donate.summaryOnce', 'One-time gift');
      haSummary.textContent = n !== null
        ? textOr('donate.summaryAmount', '{label} of €{amount}{suffix} to Canopi', { label, amount: n, suffix })
        : textOr('donate.summaryDefault', '{label} to Canopi', { label });
    }
  }

  function setFrequency(next) {
    dFreq = normalizeFreq(next);
    for (const b of freqTabs) b.setAttribute('aria-pressed', String(b.dataset.dfreq === dFreq));
    syncDonate();
    moveInd(activeFreqBtn());
  }

  function setAmount(nextAmount) {
    if (nextAmount === undefined || nextAmount === null || nextAmount === '') return;
    const key = String(nextAmount);
    const preset = amtBtns.find((b) => b.dataset.damt === key && key !== 'other');
    if (preset) {
      dAmt = key;
      if (customInput) customInput.value = '';
    } else {
      const num = Number(nextAmount);
      if (Number.isFinite(num) && num >= 1) {
        dAmt = 'other';
        if (customInput) customInput.value = String(Math.round(num * 100) / 100);
      }
    }
    for (const b of amtBtns) b.setAttribute('aria-pressed', String(b.dataset.damt === dAmt));
    syncDonate();
  }

  function createFrame() {
    if (!frame) return;
    clearTimeout(slowTimer);
    iframe?.remove();
    if (status) {
      status.textContent = loadingText;
      status.hidden = false;
    }
    iframe = document.createElement('iframe');
    iframe.title = text('donate.frameTitle');
    iframe.src = frame.dataset.src;
    iframe.allow = "payment 'self' https://paymenthub.helloassopay.com https://helloasso.com";
    iframe.hidden = true;
    slowTimer = setTimeout(() => {
      if (!status) return;
      status.textContent = `${text('donate.slow')} `;
      const openLink = dialog.querySelector('.donate-open');
      if (openLink) status.append(openLink.cloneNode(true));
      status.hidden = false;
    }, SLOW_MS);
    iframe.addEventListener('load', () => {
      clearTimeout(slowTimer);
      if (status) status.hidden = true;
      iframe.hidden = false;
      send();
    });
    frame.append(iframe);
  }

  function send() {
    if (selectedAmount === null || !iframe) return;
    clearInterval(sending);
    let left = 8;
    const post = () => {
      iframe?.contentWindow?.postMessage({ amount: selectedAmount }, HELLOASSO);
      if (--left <= 0) clearInterval(sending);
    };
    post();
    sending = setInterval(post, 500);
  }

  for (const btn of freqTabs) {
    btn.addEventListener('click', () => setFrequency(btn.dataset.dfreq));
  }
  for (const btn of amtBtns) {
    btn.addEventListener('click', () => {
      dAmt = btn.dataset.damt || '15';
      for (const x of amtBtns) x.setAttribute('aria-pressed', String(x === btn));
      syncDonate();
      if (dAmt === 'other') customInput?.focus();
    });
  }
  customInput?.addEventListener('input', syncDonate);

  form?.addEventListener('submit', (event) => {
    event.preventDefault();
    const n = activeAmount();
    if (n === null) {
      customInput?.focus();
      return;
    }
    if (!iframe) createFrame();
    selectedAmount = n;
    step('pay', backBtn);
    send();
  });

  backBtn?.addEventListener('click', () => {
    clearInterval(sending);
    selectedAmount = null;
    createFrame();
    step('amount', amtBtns.find((b) => b.getAttribute('aria-pressed') === 'true') ?? customInput);
    requestAnimationFrame(() => moveInd(activeFreqBtn()));
  });

  window.addEventListener('message', (event) => {
    if (event.origin !== HELLOASSO || event.source !== iframe?.contentWindow) return;
    let payload = event.data;
    if (typeof payload === 'string') {
      try {
        payload = JSON.parse(payload);
      } catch {
        return;
      }
    }
    if (!payload || typeof payload !== 'object') return;

    const rawHeight = payload.height ?? payload.frameHeight;
    const parsedHeight = typeof rawHeight === 'number'
      ? rawHeight
      : typeof rawHeight === 'string' && rawHeight.trim() !== ''
        ? Number(rawHeight)
        : NaN;
    if (Number.isFinite(parsedHeight) && parsedHeight > 0 && iframe) {
      const clamped = Math.max(MIN_FRAME_HEIGHT, Math.min(MAX_FRAME_HEIGHT, Math.round(parsedHeight)));
      iframe.style.height = `${clamped}px`;
    }

    const kind = payload.event;
    if (kind === 'payment_completed' || kind === 'purchase') {
      clearInterval(sending);
      step('thanks', thanksBox);
    }
  });

  window.addEventListener('resize', () => {
    if (dialog.open && dialog.dataset.step === 'amount') moveInd(activeFreqBtn());
  });

  dialog.addEventListener('close', () => {
    clearInterval(sending);
    if (location.hash === '#donate') history.replaceState(null, '', location.pathname + location.search);
    if (dialog.dataset.step !== 'thanks') return;
    selectedAmount = null;
    createFrame();
    step('amount');
  });

  openDonateImpl = ({ frequency, amount, autoPay } = {}, opener = null) => {
    if (frequency) setFrequency(frequency);
    if (amount !== undefined && amount !== null) setAmount(amount);
    else syncDonate();

    const chosen = activeAmount();
    const goToPay = Boolean(autoPay && chosen !== null);
    if (goToPay) {
      const needsFresh = !iframe || dialog.dataset.step === 'thanks' || (selectedAmount !== null && selectedAmount !== chosen);
      if (needsFresh) createFrame();
      selectedAmount = chosen;
      step('pay', backBtn);
      send();
    } else {
      if (!iframe || dialog.dataset.step === 'thanks') createFrame();
      step('amount');
    }

    openDialog(dialog, opener?.closest?.('[data-nav-menu]')?.querySelector('summary') ?? opener);
    if (dialog.dataset.step === 'amount') {
      requestAnimationFrame(() => moveInd(activeFreqBtn()));
    }
  };

  syncDonate();

  document.addEventListener('click', (event) => {
    const opener = event.target.closest('[data-open-donate]');
    if (!opener) return;
    if (opener.tagName === 'A') {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
    }
    const rawAmt = opener.dataset.donateAmount;
    const hasAmt = rawAmt !== undefined && rawAmt !== '';
    const parsedAmt = hasAmt ? Number(rawAmt) : undefined;
    const validAmt = Number.isFinite(parsedAmt) && parsedAmt >= 1 ? parsedAmt : undefined;
    openDonateImpl(
      {
        frequency: opener.dataset.donateFreq || 'once',
        amount: validAmt,
        autoPay: hasAmt && validAmt !== undefined,
      },
      opener,
    );
  });

  const shownOpener = () => [...document.querySelectorAll('[data-open-donate]')].find((button) => button.getClientRects().length);
  const fromLink = () => {
    if (location.hash === '#donate') openDonateImpl({}, shownOpener());
  };
  window.addEventListener('hashchange', fromLink);
  fromLink();
}

export function openDonate(options = {}, opener = null) {
  if (!openDonateImpl) initDonate();
  openDonateImpl?.(options, opener);
}
