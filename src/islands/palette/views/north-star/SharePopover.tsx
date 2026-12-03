/** @jsxImportSource preact */
// Compact non-dimming Share Popover:
// - Anchored under the top-bar Share button on desktop (>= 640px)
// - Compact non-dimming bottom sheet on mobile (<= 639px)
// - Dismisses on outside click, Escape, or Close button without closing Left/Right wings
import { useEffect, useRef, useState } from 'preact/hooks';
import { cellCentre, isLongLink } from '../../../../lib/palette/index.ts';
import * as store from '../../store.ts';
import { currentFragment, linkName, shareUrl, shownFragment } from '../../state/persist.ts';
import { T } from '../../strings.ts';
import { nsFileName, nsNonSpeciesEntries, nsUnrecognizedPlants, saveCanopiFile } from './ns-file.ts';
import { nsShareOpen, showNsToast } from './ns-state.ts';

export function SharePopover({ onClose }: { onClose: () => void }) {
  const [withPlace, setWithPlace] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  const shown = shownFragment.value;
  const loc = store.location.value;
  const origin = cellCentre(loc?.lookup ?? null);
  const c = store.country.value;
  const hasSiteEdits = Object.keys(store.siteEdits.value).length > 0;
  const hasPlace = origin !== null || (c.code !== null && c.source !== 'guess') || hasSiteEdits;
  const fragment = withPlace && hasPlace
    ? (currentFragment({ origin, place: true, name: linkName(loc) }) ?? shown)
    : shown;
  const href = typeof window !== 'undefined' ? window.location.href : 'https://projectcanopi.com/palette/';
  const url = fragment ? shareUrl(href, fragment) : href;
  const isCopied = copiedUrl === url;
  const longLink = isLongLink(url);
  const unrecCount = nsUnrecognizedPlants.value.length;
  const nonSpeciesCount = nsNonSpeciesEntries.value.length;
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  async function onCopy() {
    setCopyFailed(false);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      showNsToast(T('ns.plan.linkCopied'));
    } catch {
      inputRef.current?.select();
      setCopyFailed(true);
    }
  }

  async function onNativeShare() {
    try {
      await navigator.share({ title: T('ns.share.title'), url });
    } catch { /* user cancelled */ }
  }

  async function onSaveFromShare() {
    const ok = await saveCanopiFile();
    if (ok) {
      const savedName = nsFileName.peek();
      showNsToast(savedName ? T('ns.file.savedTo', { name: savedName }) : T('ns.file.saved'));
    }
  }

  return (
    <div
      class="share-popover"
      role="dialog"
      aria-modal="false"
      aria-label={T('ns.share.title')}
    >
      <div class="share-popover-head">
        <div class="share-popover-title-wrap">
          <p class="pulse-kicker">{T('ns.share.kicker')}</p>
          <h2>{T('ns.share.title')}</h2>
        </div>
        <button
          ref={closeRef}
          type="button"
          class="btn-ghost btn-sm share-popover-close"
          aria-label={T('ns.close')}
          onClick={() => {
            nsShareOpen.value = false;
            onClose();
          }}
        >
          ×
        </button>
      </div>

      <div class="share-popover-body">
        <p class="small muted">{T('ns.share.lede')}</p>

        <div class="share-url-row">
          <label class="sr-only" for="ns-share-url">{T('ns.share.urlLabel')}</label>
          <input
            id="ns-share-url"
            ref={inputRef}
            class="place-input share-url-input"
            type="text"
            readOnly
            value={url}
            onFocus={(e) => (e.currentTarget as HTMLInputElement).select()}
          />
          <button type="button" class="btn-primary" onClick={() => void onCopy()}>
            {isCopied ? `✓ ${T('ns.plan.linkCopied')}` : T('ns.share.copyBtn')}
          </button>
        </div>

        {copyFailed && (
          <p class="small muted" role="status">{T('ns.share.copyManual')}</p>
        )}

        {canNativeShare && (
          <div>
            <button type="button" class="btn-ghost btn-sm" onClick={() => void onNativeShare()}>
              {T('ns.share.nativeBtn')}
            </button>
          </div>
        )}

        {hasPlace && (
          <label class="share-place-toggle">
            <input
              type="checkbox"
              checked={withPlace}
              onChange={(e) => setWithPlace((e.currentTarget as HTMLInputElement).checked)}
            />
            <span>
              <strong>{T('ns.share.includePlace')}</strong>
              <span class="small muted share-toggle-sub">
                {withPlace ? T('ns.share.includePlaceOn') : T('ns.share.includePlaceOff')}
              </span>
            </span>
          </label>
        )}

        {longLink && (
          <div class="land-alert">
            <span>{T('ns.share.longWarn')}</span>
            <button type="button" class="btn-ghost btn-sm" onClick={() => void onSaveFromShare()}>
              {T('ns.file.saveCanopi')}
            </button>
          </div>
        )}

        {(unrecCount > 0 || nonSpeciesCount > 0) && (
          <div class="land-alert">
            <span>{T('ns.share.unrecWarn', { n: unrecCount + nonSpeciesCount })}</span>
            <button type="button" class="btn-ghost btn-sm" onClick={() => void onSaveFromShare()}>
              {T('ns.file.saveCanopi')}
            </button>
          </div>
        )}

        <p class="small muted">{T('ns.share.privacyFoot')}</p>
      </div>
    </div>
  );
}
