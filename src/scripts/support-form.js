// Shared inline support form for Homepage Band 4 (#support) and Tutorials (SupportInset.astro).
// Queries are scoped inside each [data-support-form] container — never uses global getElementById.
import { openDonate } from './donate.js';
import { textOr } from './page-data.js';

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

export function initSupportForms() {
  const forms = [...document.querySelectorAll('[data-support-form]')];
  if (!forms.length) return;

  for (const form of forms) {
    if (form.dataset.supportBound === 'true') continue;
    form.dataset.supportBound = 'true';

    const freqTabs = [...form.querySelectorAll('[data-freq]')];
    const freqInd = form.querySelector('[data-freq-indicator]');
    const amtBtns = [...form.querySelectorAll('[data-amt]')];
    const customWrap = form.querySelector('[data-custom-wrap]');
    const customInput = form.querySelector('[data-custom-input]');
    const cta = form.querySelector('[data-support-cta]');
    const taxReadout = form.querySelector('[data-tax-readout]');
    const isInset = form.dataset.supportVariant === 'inset';

    let freq = normalizeFreq(freqTabs.find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.freq);
    let amt = amtBtns.find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.amt || '15';

    const activeFreqBtn = () => freqTabs.find((b) => normalizeFreq(b.dataset.freq) === freq) ?? freqTabs[0] ?? null;

    function moveFreqIndicator(btn) {
      if (!freqInd || !btn) return;
      freqInd.style.width = `${btn.offsetWidth}px`;
      freqInd.style.transform = `translateX(${btn.offsetLeft}px)`;
    }

    function activeAmount() {
      if (amt !== 'other') {
        const n = Number(amt);
        return Number.isFinite(n) && n >= 1 ? Math.round(n * 100) / 100 : null;
      }
      const raw = customInput?.value?.trim() ?? '';
      if (!raw) return null;
      const val = Number(raw);
      return Number.isFinite(val) && val >= 1 ? Math.round(val * 100) / 100 : null;
    }

    function sync() {
      const n = activeAmount();
      const suffix = freq === 'monthly' ? textOr('support.perMonth', '/month') : '';
      if (customWrap) customWrap.hidden = amt !== 'other';
      if (cta) {
        if (n !== null) {
          cta.textContent = isInset
            ? textOr('support.ctaInsetAmount', 'Give €{amount}{suffix} →', { amount: n, suffix })
            : textOr('support.ctaAmount', 'Give €{amount}{suffix} with HelloAsso →', { amount: n, suffix });
        } else if (freq === 'monthly') {
          cta.textContent = textOr('support.ctaMonthly', 'Give monthly with HelloAsso →');
        } else {
          cta.textContent = isInset
            ? textOr('support.ctaInsetDefault', 'Give via HelloAsso →')
            : textOr('support.ctaChoose', 'Choose amount on HelloAsso →');
        }
      }
      updateTaxReadout(taxReadout, n, suffix);
    }

    for (const btn of freqTabs) {
      btn.addEventListener('click', () => {
        freq = normalizeFreq(btn.dataset.freq);
        for (const x of freqTabs) x.setAttribute('aria-pressed', String(x === btn));
        moveFreqIndicator(btn);
        sync();
      });
    }

    for (const btn of amtBtns) {
      btn.addEventListener('click', () => {
        amt = btn.dataset.amt || '15';
        for (const x of amtBtns) x.setAttribute('aria-pressed', String(x === btn));
        sync();
        if (amt === 'other') customInput?.focus();
      });
    }

    customInput?.addEventListener('input', sync);

    cta?.addEventListener('click', (event) => {
      if (cta.tagName === 'A') {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
      }
      const n = activeAmount();
      openDonate({ frequency: freq, amount: n ?? undefined, autoPay: n !== null }, cta);
    });

    sync();
    requestAnimationFrame(() => moveFreqIndicator(activeFreqBtn()));
    window.addEventListener('resize', () => moveFreqIndicator(activeFreqBtn()));
  }
}
