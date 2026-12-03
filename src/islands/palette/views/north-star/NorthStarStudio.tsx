/** @jsxImportSource preact */
// Wave 7 North Star Studio Shell:
// - Unified ~52px full-bleed Studio Top Bar:
//   Left: [Canopi leaf menu] · [Place ▾]
//   Center: [Design|Plan] · [Today / 2050s]
//   Right: [Why?][+ Add plant][Save][Share][⋯ (incl. theme & language)]
// - Left docked Your Land wing + Right docked desk wing (zero dimming, 0px bar shift)
// - Canonical .canopi v9 Save/Open + linked debounced auto-save + Ctrl/Cmd+S
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ReportHorizonId } from '../../../../lib/palette/index.ts';
import { CANOPI_FILE_VERSION, REPORT_SCENARIOS } from '../../../../lib/palette/index.ts';
import * as store from '../../store.ts';
import { notices } from '../../state/restore.ts';
import { P, pageLang, T } from '../../strings.ts';
import { markFirstView } from '../kit/start-mark.ts';
import { DesignBoard } from './DesignBoard.tsx';
import { Drawers } from './Drawers.tsx';
import { LandPanel } from './LandPanel.tsx';
import { PhotoLightbox } from './PhotoLightbox.tsx';
import { PlanSurface } from './PlanSurface.tsx';
import { SharePopover } from './SharePopover.tsx';
import { readIsDark, readSiteChrome, subscribeThemeChange, toggleSiteTheme } from './ns-chrome.ts';
import { scenarioShort, shortSiteName } from './ns-helpers.ts';
import {
  nsDirty,
  nsFileLinked,
  nsFileName,
  nsFileRelinkNeeded,
  nsFileStatus,
  nsFileWriteGranted,
  nsOpenedVersion,
} from './ns-file.ts';
import {
  closeLeftWing,
  closeRightWing,
  DUAL_WING_MIN_WIDTH,
  effectiveOverrides,
  nsDrawer,
  nsIsMobile,
  nsLandOpen,
  nsLastActiveWing,
  nsLightbox,
  nsMoreOpen,
  nsOverrides,
  nsReport,
  nsScenario,
  nsShareOpen,
  nsSurface,
  nsToast,
  openCanopiAndToast,
  openRightWing,
  saveCanopiAndToast,
  startNsWatchers,
  syncViewportSignals,
  toggleLeftWing,
  toggleRightWing,
} from './ns-state.ts';

export function NorthStarStudio() {
  const studioRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const brandWrapRef = useRef<HTMLDivElement>(null);
  const brandBtnRef = useRef<HTMLButtonElement>(null);
  const moreWrapRef = useRef<HTMLDivElement>(null);
  const moreBtnRef = useRef<HTMLButtonElement>(null);
  const shareWrapRef = useRef<HTMLDivElement>(null);
  const shareBtnRef = useRef<HTMLButtonElement>(null);
  const placePillRef = useRef<HTMLButtonElement>(null);

  const [siteMenuOpen, setSiteMenuOpen] = useState(false);
  const siteMenuOpenRef = useRef(false);
  siteMenuOpenRef.current = siteMenuOpen;
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [isDark, setIsDark] = useState(readIsDark);
  const chrome = useMemo(() => readSiteChrome(), []);
  const currentLangCode = (chrome.languages.find((l) => l.current)?.lang || pageLang() || 'en').toUpperCase();

  const focusShareReturn = () => {
    if (shareBtnRef.current && shareBtnRef.current.offsetParent !== null) {
      shareBtnRef.current.focus();
      return;
    }
    moreBtnRef.current?.focus();
  };

  useEffect(() => {
    startNsWatchers();
    markFirstView();
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'instant' });
    if (typeof document !== 'undefined') document.body.dataset.studioActive = 'true';
    const unsubTheme = subscribeThemeChange(setIsDark);
    return () => {
      unsubTheme();
      if (typeof document !== 'undefined') delete document.body.dataset.studioActive;
    };
  }, []);

  useEffect(() => {
    const bar = barRef.current;
    const root = studioRef.current;
    if (!bar || !root) return;
    const syncBarH = () => {
      root.style.setProperty('--studio-bar-h', `${Math.ceil(bar.getBoundingClientRect().height)}px`);
    };
    syncBarH();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(syncBarH);
    ro.observe(bar);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mqDual = window.matchMedia(`(min-width: ${DUAL_WING_MIN_WIDTH}px)`);
    const mqMob = window.matchMedia('(max-width: 639px)');
    let rafId = 0;
    const onMediaChange = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        syncViewportSignals();
      });
    };
    syncViewportSignals();
    mqDual.addEventListener('change', onMediaChange);
    mqMob.addEventListener('change', onMediaChange);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      mqDual.removeEventListener('change', onMediaChange);
      mqMob.removeEventListener('change', onMediaChange);
    };
  }, []);

  const rep = nsReport.value;
  const surface = nsSurface.value;
  const scenario = nsScenario.value;
  const landOpen = nsLandOpen.value;
  const drawer = nsDrawer.value;
  const rightOpen = drawer !== null;
  const moreOpen = nsMoreOpen.value;
  useEffect(() => {
    if (!moreOpen) setLangMenuOpen(false);
  }, [moreOpen]);
  const shareOpen = nsShareOpen.value;
  const isMobile = nsIsMobile.value;
  const lightbox = nsLightbox.value;
  const toast = nsToast.value;
  const dirty = nsDirty.value;
  const fileName = nsFileName.value;
  const linked = nsFileLinked.value;
  const writeGranted = nsFileWriteGranted.value;
  const relinkNeeded = nsFileRelinkNeeded.value;
  const openedVersion = nsOpenedVersion.value;
  const fileStatus = nsFileStatus.value;

  const rawOv = nsOverrides.value;
  const effOv = effectiveOverrides.value;
  const loc = store.location.value;
  const basePh = loc?.lookup?.soil?.phH2o ?? null;
  const baseStones = loc?.lookup?.v07?.soilPlus?.cfvo0_30 ?? null;
  const baseCdd = loc?.lookup?.v07?.waterBalance?.cddDays ?? null;
  const terrain = loc?.lookup?.v07?.terrain ?? null;
  const editCount = [
    effOv.soilPh != null && effOv.soilPh !== basePh,
    effOv.drainage != null,
    rawOv.stonesPct != null && rawOv.stonesPct !== baseStones,
    rawOv.freeze10 != null || (effOv.nightsShiftC != null && effOv.nightsShiftC !== 0),
    rawOv.heat10 != null || (effOv.daysShiftC != null && effOv.daysShiftC !== 0),
    rawOv.cddDays != null && rawOv.cddDays !== baseCdd,
    rawOv.wind != null && rawOv.wind !== 'moderate',
    rawOv.siteLight != null && rawOv.siteLight !== 'full_sun',
    rawOv.elevM != null && rawOv.elevM !== rep.eff.elevBase,
    rawOv.slopeDeg != null && rawOv.slopeDeg !== (terrain?.slopeDeg ?? null),
    rawOv.aspect != null && rawOv.aspect !== 'neutral',
    rawOv.coldAir != null && rawOv.coldAir !== 'normal',
  ].filter(Boolean).length;

  useEffect(() => {
    function isEditableTarget(el: EventTarget | null): boolean {
      if (!(el instanceof Element)) return false;
      const tag = el.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
      if (el instanceof HTMLElement && el.isContentEditable) return true;
      return Boolean(el.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])'));
    }
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSave(false);
        return;
      }
      if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.isComposing && (e.key === '[' || e.key === ']' || e.key === '/')) {
        if (
          nsLightbox.peek()
          || document.querySelector('.photo-lightbox-backdrop')
          || document.querySelector('dialog[open]')
          || isEditableTarget(document.activeElement)
          || isEditableTarget(e.target)
        ) return;
        e.preventDefault();
        if (e.key === '[') {
          toggleLeftWing();
        } else if (e.key === ']') {
          toggleRightWing();
        } else {
          openRightWing({ kind: 'picker', job: 'all' });
          requestAnimationFrame(() => {
            const input = document.getElementById('picker-search') as HTMLInputElement | null;
            input?.focus();
          });
        }
        return;
      }
      if (e.key !== 'Escape') return;
      if (
        nsLightbox.peek()
        || document.querySelector('.photo-lightbox-backdrop')
        || document.querySelector('dialog[open]')
      ) return;
      if (nsShareOpen.value) {
        e.preventDefault();
        nsShareOpen.value = false;
        focusShareReturn();
        return;
      }
      if (siteMenuOpenRef.current) {
        e.preventDefault();
        setSiteMenuOpen(false);
        brandBtnRef.current?.focus();
        return;
      }
      if (nsMoreOpen.value) {
        e.preventDefault();
        nsMoreOpen.value = false;
        moreBtnRef.current?.focus();
        return;
      }
      const active = document.activeElement;
      const inLeft = active instanceof HTMLElement && Boolean(active.closest('.land-panel'));
      const inRight = active instanceof HTMLElement && Boolean(active.closest('.right-wing'));
      const dismissRight = () => {
        const cur = nsDrawer.peek();
        if ((cur?.kind === 'dossier' || cur?.kind === 'compare') && cur.returnTo) {
          openRightWing(cur.returnTo);
        } else {
          closeRightWing();
        }
      };
      if (inLeft && nsLandOpen.peek()) {
        e.preventDefault();
        closeLeftWing();
        placePillRef.current?.focus();
        return;
      }
      if (inRight && nsDrawer.peek()) {
        e.preventDefault();
        dismissRight();
        return;
      }
      if (nsLastActiveWing.peek() === 'left' && nsLandOpen.peek()) {
        e.preventDefault();
        closeLeftWing();
        placePillRef.current?.focus();
      } else if (nsDrawer.peek()) {
        e.preventDefault();
        dismissRight();
      } else if (nsLandOpen.peek()) {
        e.preventDefault();
        closeLeftWing();
        placePillRef.current?.focus();
      }
    }
    function onPointer(e: MouseEvent) {
      const target = e.target as HTMLElement | null;
      if (siteMenuOpenRef.current && brandWrapRef.current && target && !brandWrapRef.current.contains(target)) {
        setSiteMenuOpen(false);
      }
      if (nsMoreOpen.value && moreWrapRef.current && target && !moreWrapRef.current.contains(target)) {
        nsMoreOpen.value = false;
      }
      if (
        nsShareOpen.value
        && target
        && !shareWrapRef.current?.contains(target)
        && !target.closest('.share-popover')
        && !target.closest('[data-share-trigger="true"]')
      ) {
        nsShareOpen.value = false;
      }
    }
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onPointer);
    };
  }, []);

  const siteLabel = loc?.label ?? store.climate.value ?? T('ns.land.title');
  const shortName = shortSiteName(siteLabel) || siteLabel;

  function cycleScenario() {
    const idx = REPORT_SCENARIOS.findIndex((s) => s.id === scenario);
    const next = REPORT_SCENARIOS[(idx + 1) % REPORT_SCENARIOS.length];
    nsScenario.value = next.id;
    nsMoreOpen.value = false;
  }

  async function handleSave(saveAs: boolean) {
    nsMoreOpen.value = false;
    await saveCanopiAndToast(saveAs);
  }

  async function handleOpen() {
    nsMoreOpen.value = false;
    await openCanopiAndToast();
  }

  const fileDirty = linked && dirty;

  const saveStatusText = fileStatus.kind === 'saving'
    ? T('ns.file.saving')
    : fileStatus.kind === 'error'
      ? T('ns.file.notSaved', { reason: fileStatus.reason })
      : openedVersion !== null && openedVersion < CANOPI_FILE_VERSION
        ? T('ns.file.olderVersion', { v: openedVersion })
        : relinkNeeded && fileName
          ? T('ns.file.relinkNeeded', { name: fileName })
          : linked && !writeGranted && fileName
            ? T('ns.file.readOnlyOpened', { name: fileName })
            : linked && fileStatus.kind === 'saved' && !dirty && fileName
              ? T('ns.file.savedTo', { name: fileName })
              : null;

  function handleOpenDonate() {
    setSiteMenuOpen(false);
    const dialog = document.querySelector<HTMLDialogElement>('[data-donate-dialog]');
    if (dialog) {
      dialog.addEventListener('close', () => { brandBtnRef.current?.focus({ preventScroll: true }); }, { once: true });
    }
  }

  function handleToggleTheme() {
    setIsDark(toggleSiteTheme());
  }

  return (
    <div class="ns-studio" ref={studioRef}>
      {/* Unified ~52px full-bleed Studio Top Bar (0px button shift when wings open/close) */}
      <div
        ref={barRef}
        class="studio-bar"
        data-wings-open={landOpen || rightOpen ? 'true' : 'false'}
        role="region"
        aria-label={T('ns.bar.aria')}
      >
        <div class="studio-bar-in">
          <div class="studio-left">
            <div class="studio-brand-wrap" ref={brandWrapRef}>
              <button
                ref={brandBtnRef}
                class="studio-brand-btn"
                type="button"
                aria-expanded={siteMenuOpen ? 'true' : 'false'}
                aria-haspopup="menu"
                aria-label={T('ns.bar.siteMenu')}
                onClick={() => {
                  nsMoreOpen.value = false;
                  nsShareOpen.value = false;
                  setSiteMenuOpen((open) => !open);
                }}
              >
                <img src="/canopi-logo.svg" width="22" height="22" alt="" />
                <span class="studio-brand-caret" aria-hidden="true">▾</span>
              </button>
              {siteMenuOpen && (
                <div class="studio-site-menu" role="menu">
                  <a
                    class="studio-site-home"
                    role="menuitem"
                    href={chrome.home.href}
                    onClick={() => setSiteMenuOpen(false)}
                  >
                    <img src="/canopi-logo.svg" width="18" height="18" alt="" />
                    <span>{chrome.home.label}</span>
                  </a>
                  {chrome.navLinks.length > 0 && <hr class="more-menu-sep" />}
                  {chrome.navLinks.map((link) => (
                    <a
                      key={link.href}
                      role="menuitem"
                      href={link.href}
                      onClick={() => setSiteMenuOpen(false)}
                    >
                      {link.label}
                    </a>
                  ))}
                  {chrome.donateLabel && (
                    <button
                      type="button"
                      role="menuitem"
                      data-open-donate
                      onClick={handleOpenDonate}
                    >
                      {chrome.donateLabel}
                    </button>
                  )}
                </div>
              )}
            </div>
            <span class="studio-bar-sep" aria-hidden="true" />
            <button
              ref={placePillRef}
              class="place-pill"
              type="button"
              title={`${T('ns.land.title')} ([)`}
              aria-expanded={landOpen ? 'true' : 'false'}
              onClick={toggleLeftWing}
            >
              <span class="sr-only">{T('ns.land.title')}: </span>
              <span class="place-pill-txt">{shortName}</span>
              {editCount > 0 && <span class="place-edit-count tnum">{editCount}</span>}
              <span aria-hidden="true">{landOpen ? '▾' : '▸'}</span>
            </button>
          </div>

          <div class="studio-center">
            <div class="seg" role="group" aria-label={T('ns.bar.surfacesAria')}>
              <button
                type="button"
                aria-pressed={surface === 'design' ? 'true' : 'false'}
                onClick={() => { nsSurface.value = 'design'; }}
              >
                {T('ns.bar.design')}
              </button>
              <button
                type="button"
                aria-pressed={surface === 'plan' ? 'true' : 'false'}
                onClick={() => { nsSurface.value = 'plan'; }}
              >
                {T('ns.bar.plan')}
              </button>
            </div>
            <label class="sr-only" for="bar-scenario">{T('ns.bar.scenarioAria')}</label>
            <select
              id="bar-scenario"
              class="scenario-select bar-desktop-only"
              aria-label={T('ns.bar.scenarioAria')}
              value={scenario}
              onChange={(e) => { nsScenario.value = (e.target as HTMLSelectElement).value as ReportHorizonId; }}
            >
              {REPORT_SCENARIOS.map((sc) => (
                <option key={sc.id} value={sc.id}>{scenarioShort(sc.id)}</option>
              ))}
            </select>
          </div>

          <div class="studio-right">
            <button
              class="bar-btn bar-desktop-only"
              type="button"
              title={`${T('ns.wing.atlas')} (])`}
              aria-pressed={drawer?.kind === 'atlas' ? 'true' : 'false'}
              onClick={() => {
                if (drawer?.kind === 'atlas') {
                  closeRightWing();
                } else {
                  openRightWing({ kind: 'atlas', tab: 'climate' });
                }
              }}
            >
              {T('ns.wing.atlas')}
            </button>
            <button
              class="bar-btn bar-btn-add bar-desktop-only"
              type="button"
              title={`${T('ns.addPlant')} (/)`}
              aria-pressed={drawer?.kind === 'picker' ? 'true' : 'false'}
              onClick={() => {
                if (drawer?.kind === 'picker') {
                  closeRightWing();
                } else {
                  openRightWing({ kind: 'picker', job: 'all' });
                }
              }}
            >
              + {T('ns.addPlant')}
            </button>
            <div class="share-popover-wrap" ref={shareWrapRef}>
              <button
                ref={shareBtnRef}
                class="bar-btn bar-desktop-only"
                type="button"
                aria-expanded={shareOpen ? 'true' : 'false'}
                aria-haspopup="dialog"
                onClick={() => {
                  setSiteMenuOpen(false);
                  nsMoreOpen.value = false;
                  nsShareOpen.value = !shareOpen;
                }}
              >
                {T('ns.share.btn')}
              </button>
              {shareOpen && !isMobile && <SharePopover onClose={focusShareReturn} />}
            </div>
            <div class="more-menu-wrap" ref={moreWrapRef}>
              <button
                ref={moreBtnRef}
                class={`bar-btn bar-btn-more${fileDirty ? ' bar-btn-dirty' : ''}`}
                type="button"
                aria-expanded={moreOpen ? 'true' : 'false'}
                aria-haspopup="menu"
                aria-label={fileDirty ? `${T('ns.bar.moreOptions')} (${T('ns.file.unsaved')})` : T('ns.bar.moreOptions')}
                onClick={() => {
                  setSiteMenuOpen(false);
                  nsShareOpen.value = false;
                  nsMoreOpen.value = !moreOpen;
                }}
              >
                ⋯{fileDirty && <span class="bar-dirty-dot" aria-hidden="true" />}
              </button>
              {moreOpen && (
                <div class="more-menu" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleSave(false)}
                  >
                    {T('ns.file.saveCanopi')}{fileDirty ? ' •' : ''}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleSave(true)}
                  >
                    {T('ns.file.saveAs')}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleOpen()}
                  >
                    {T('ns.file.openCanopi')}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    class="bar-mobile-only"
                    onClick={() => {
                      nsMoreOpen.value = false;
                      nsShareOpen.value = true;
                    }}
                  >
                    {T('ns.plan.share')}
                  </button>
                  <button type="button" role="menuitem" class="bar-mobile-only" onClick={cycleScenario}>
                    {T('ns.bar.scenarioSwitch', { scen: scenarioShort(scenario) })}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    class="bar-mobile-only"
                    onClick={() => {
                      nsMoreOpen.value = false;
                      openRightWing({ kind: 'atlas', tab: 'climate' });
                    }}
                  >
                    {T('ns.wing.atlas')}
                  </button>
                  <hr class="more-menu-sep" />
                  <button
                    type="button"
                    role="menuitem"
                    class="more-menu-theme"
                    onClick={handleToggleTheme}
                  >
                    {isDark ? (
                      <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
                        <circle cx="10" cy="10" r="3.6" fill="none" stroke="currentColor" stroke-width="1.5" />
                        <path d="M10 1.8v2.2M10 16v2.2M1.8 10H4M16 10h2.2M4.2 4.2l1.6 1.6M14.2 14.2l1.6 1.6M4.2 15.8l1.6-1.6M14.2 5.8l1.6-1.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
                      </svg>
                    ) : (
                      <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
                        <path d="M15.5 12.6A6.5 6.5 0 0 1 7.4 4.5a6.5 6.5 0 1 0 8.1 8.1Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
                      </svg>
                    )}
                    <span>{isDark ? chrome.themeLabels.light : chrome.themeLabels.dark}</span>
                  </button>
                  {chrome.languages.length > 0 && (
                    <div class="more-lang-wrap" role="group" aria-label={chrome.langHeading} data-lang-menu>
                      <button
                        type="button"
                        role="menuitem"
                        class="more-lang-summary"
                        aria-expanded={langMenuOpen ? 'true' : 'false'}
                        onClick={() => setLangMenuOpen((open) => !open)}
                      >
                        <span>{chrome.langHeading}</span>
                        <span class="more-lang-code">{currentLangCode}</span>
                      </button>
                      {langMenuOpen && (
                        <div class="more-lang-grid" role="group" aria-label={chrome.langHeading}>
                          {chrome.languages.map((item) => (
                            <a
                              key={item.lang}
                              role="menuitem"
                              href={item.href}
                              lang={item.lang}
                              hreflang={item.hreflang}
                              aria-current={item.current ? 'true' : undefined}
                              onClick={() => { nsMoreOpen.value = false; }}
                            >
                              {item.label}
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
        {saveStatusText && (
          <div class="studio-file-status" role="status" aria-live="polite">
            {saveStatusText}
          </div>
        )}
      </div>

      {/* Mobile Floating Action Button (<= 639px) */}
      <button
        class="mobile-fab"
        type="button"
        onClick={() => openRightWing({ kind: 'picker', job: 'all' })}
      >
        + {T('ns.add')}
      </button>

      {/* Main 3-Zone Docked Workbench — zero dimming, push/reflow on desktop, full-screen sheets on mobile */}
      <div
        class="studio-shell studio-workbench"
        data-left-open={landOpen ? 'true' : 'false'}
        data-right-open={rightOpen ? 'true' : 'false'}
        data-both-open={landOpen && rightOpen ? 'true' : 'false'}
      >
        {landOpen && <LandPanel rep={rep} returnFocusTo={placePillRef.current} />}
        <div class="studio-main-wrap">
          <div class="studio-main">
            {(notices.value.unknownCount > 0 || notices.value.pasted) && (
              <div class="land-alert" role="status" style={{ marginBottom: '12px' }}>
                <span>
                  {notices.value.pasted ? T(`share.pasted.${notices.value.pasted}`) : ''}
                  {notices.value.pasted && notices.value.unknownCount > 0 ? ' · ' : ''}
                  {notices.value.unknownCount > 0 ? P('share.unknown', notices.value.unknownCount) : ''}
                </span>
                <button
                  type="button"
                  class="btn-ghost"
                  onClick={() => { notices.value = { ...notices.peek(), unknownCount: 0, cut: false, pasted: null }; }}
                >
                  {T('share.close')}
                </button>
              </div>
            )}
            {surface === 'design' ? <DesignBoard rep={rep} /> : <PlanSurface rep={rep} />}
          </div>
        </div>
        {rightOpen && <Drawers rep={rep} />}
      </div>

      {shareOpen && isMobile && <SharePopover onClose={focusShareReturn} />}

      {lightbox && (
        <PhotoLightbox
          items={lightbox.items}
          initialIdx={lightbox.initialIdx}
          taxonName={lightbox.taxonName}
          canonicalName={lightbox.canonicalName}
          onClose={() => { nsLightbox.value = null; }}
          returnFocusTo={lightbox.returnFocusTo}
        />
      )}

      {toast && (
        <div class="ns-toast" role="status" aria-live="polite">
          <span>{toast.message}</span>
          {toast.undo && (
            <button
              type="button"
              class="ns-toast-undo"
              onClick={() => {
                const fn = toast.undo;
                nsToast.value = null;
                fn?.();
              }}
            >
              {T('undo')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
