/** @jsxImportSource preact */
// Interactive OpenFreeMap (MapLibre GL JS) map picker dialog for Arrival & Studio.
// Lazy-loads maplibre-gl on open so first-run JS stays 0 KB.
import { useEffect, useRef, useState } from 'preact/hooks';
import { loadMapLibreModule } from '../../../../lib/location/maplibre.ts';
import type { SiteLookup } from '../../../../lib/palette/index.ts';
import { resolveEffectiveSite } from '../../../../lib/palette/index.ts';
import { buildTier1V07 } from '../../state/climate-v07.ts';
import * as store from '../../store.ts';
import { T } from '../../strings.ts';
import { coords } from '../kit/names.ts';
import { fmtNum } from './ns-helpers.ts';
import { pickCoordinates } from './ns-state.ts';

const OPENFREEMAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const DEFAULT_LAT = 43.61;
const DEFAULT_LON = 3.88;

interface LiveClimateSummary {
  status: 'loading' | 'land' | 'ocean' | 'error';
  koppen?: string;
  usda?: string;
  soilPh?: number | null;
}

function hasWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

export function MapPickerDialog({
  open,
  onClose,
  onPicked,
}: {
  open: boolean;
  onClose: () => void;
  onPicked?: () => void;
}) {
  const loc = store.location.value;
  const initLat = loc?.lat ?? DEFAULT_LAT;
  const initLon = loc?.lon ?? DEFAULT_LON;

  const dialogRef = useRef<HTMLDialogElement>(null);
  const mapHostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<{ remove(): void; flyTo(o: { center: [number, number]; zoom?: number }): void } | null>(null);
  const lookupSeqRef = useRef(0);

  const [center, setCenter] = useState<{ lat: number; lon: number }>({ lat: initLat, lon: initLon });
  const [summary, setSummary] = useState<LiveClimateSummary>({ status: 'loading' });
  const [mapFailed, setMapFailed] = useState(false);
  const [showCoordsForm, setShowCoordsForm] = useState(false);
  const [latInput, setLatInput] = useState(initLat.toFixed(4));
  const [lonInput, setLonInput] = useState(initLon.toFixed(4));
  const [coordErr, setCoordErr] = useState<string | null>(null);
  const [geoErr, setGeoErr] = useState<string | null>(null);

  async function runLiveLookup(lat: number, lon: number) {
    const seq = ++lookupSeqRef.current;
    setSummary({ status: 'loading' });
    try {
      const rawEl = typeof document !== 'undefined' ? document.getElementById('ct-climate')?.textContent : null;
      if (!rawEl) {
        if (seq === lookupSeqRef.current) setSummary({ status: 'land' });
        return;
      }
      const { createTileSource, lookupSite, siteIndex } = await import('../../../../lib/climate/index.ts');
      if (seq !== lookupSeqRef.current) return;
      const idx = siteIndex(JSON.parse(rawEl));
      const tileSource = createTileSource({ index: idx });
      const raw = await lookupSite(lat, lon, tileSource);
      if (seq !== lookupSeqRef.current) return;
      const period = raw.climate?.periods?.find((p) => p.period === '1991-2020');
      const koppen = period?.koppen;
      if (!koppen) {
        setSummary({ status: 'ocean' });
        return;
      }
      const previewLookup: SiteLookup = {
        lat: raw.lat,
        lon: raw.lon,
        climate: raw.climate,
        soil: raw.soil,
        regions: raw.regions,
        v07: buildTier1V07(raw.tier1),
      };
      const eff = resolveEffectiveSite(previewLookup, 'today', {});
      setSummary({ status: 'land', koppen: eff.koppen ?? koppen, usda: eff.usdaZone ?? undefined, soilPh: eff.soilPh });
    } catch {
      if (seq === lookupSeqRef.current) setSummary({ status: 'error' });
    }
  }

  // Open / close native <dialog>
  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open) {
      const startLat = store.location.value?.lat ?? DEFAULT_LAT;
      const startLon = store.location.value?.lon ?? DEFAULT_LON;
      setCenter({ lat: startLat, lon: startLon });
      setLatInput(startLat.toFixed(4));
      setLonInput(startLon.toFixed(4));
      setCoordErr(null);
      setGeoErr(null);
      setMapFailed(false);
      setShowCoordsForm(false);
      if (!dlg.open) dlg.showModal();
      void runLiveLookup(startLat, startLon);
    } else if (dlg.open) {
      dlg.close();
    }
  }, [open]);

  // Lazy-load MapLibre GL JS when dialog opens
  useEffect(() => {
    if (!open) return;
    if (!hasWebGL()) {
      setMapFailed(true);
      setShowCoordsForm(true);
      return;
    }
    let cancelled = false;
    const startLat = store.location.value?.lat ?? DEFAULT_LAT;
    const startLon = store.location.value?.lon ?? DEFAULT_LON;

    void (async () => {
      try {
        const maplibregl = await loadMapLibreModule();
        if (cancelled || !mapHostRef.current) return;
        const map = new maplibregl.Map({
          container: mapHostRef.current,
          style: OPENFREEMAP_STYLE,
          center: [startLon, startLat],
          zoom: 8,
          attributionControl: { compact: true },
        });
        map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
        requestAnimationFrame(() => {
          if (!cancelled) map.resize();
        });
        map.on('click', (e: { lngLat: { lat: number; lng: number } }) => {
          map.easeTo({ center: [e.lngLat.lng, e.lngLat.lat], duration: 300 });
        });
        map.on('moveend', () => {
          const c = map.getCenter();
          setCenter({ lat: c.lat, lon: c.lng });
          setLatInput(c.lat.toFixed(4));
          setLonInput(c.lng.toFixed(4));
          void runLiveLookup(c.lat, c.lng);
        });
        let mapLoaded = false;
        map.on('load', () => {
          mapLoaded = true;
          map.resize();
        });
        map.on('error', () => {
          // If style/tiles fail before initial load (e.g. offline), clean up and show fallback.
          // If the map already loaded, keep it mounted and just reveal the coordinate fallback.
          setShowCoordsForm(true);
          if (!mapLoaded) {
            if (mapRef.current) {
              mapRef.current.remove();
              mapRef.current = null;
            }
            setMapFailed(true);
          }
        });
        mapRef.current = map;
      } catch {
        if (!cancelled) {
          setMapFailed(true);
          setShowCoordsForm(true);
        }
      }
    })();

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [open]);

  function onMyLocation() {
    setGeoErr(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoErr(T('ns.arrival.geoUnavailable'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setCenter({ lat: latitude, lon: longitude });
        setLatInput(latitude.toFixed(4));
        setLonInput(longitude.toFixed(4));
        if (mapRef.current) {
          mapRef.current.flyTo({ center: [longitude, latitude], zoom: 11 });
        } else {
          void runLiveLookup(latitude, longitude);
        }
      },
      () => setGeoErr(T('ns.arrival.geoDenied')),
      { timeout: 10_000 },
    );
  }

  function onConfirmCenter() {
    if (summary.status === 'ocean') return;
    onPicked?.();
    onClose();
    void pickCoordinates(center.lat, center.lon, coords(center.lat, center.lon), undefined, undefined, false, false);
  }

  function onCoordsSubmit(e: Event) {
    e.preventDefault();
    const lat = Number.parseFloat(latInput);
    const lon = Number.parseFloat(lonInput);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      setCoordErr(T('ns.map.invalidCoords'));
      return;
    }
    setCoordErr(null);
    onPicked?.();
    onClose();
    void pickCoordinates(lat, lon, coords(lat, lon), undefined, undefined, false, false);
  }

  const footerMeta = (() => {
    const coordStr = `${center.lat.toFixed(2)}, ${center.lon.toFixed(2)}`;
    if (summary.status === 'loading') return `${coordStr} · ${T('ns.map.readingClimate')}`;
    if (summary.status === 'ocean') return `${coordStr} · ${T('ns.map.moveOntoLand')}`;
    if (summary.status === 'land') {
      const parts = [coordStr];
      if (summary.koppen) parts.push(summary.koppen);
      if (summary.usda) parts.push(`USDA ${summary.usda}`);
      if (summary.soilPh != null) parts.push(`pH ${fmtNum(summary.soilPh)}`);
      return parts.join(' · ');
    }
    return coordStr;
  })();

  return (
    <dialog
      ref={dialogRef}
      class="map-picker-dialog"
      aria-labelledby="map-picker-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div class="map-picker-shell">
        <header class="map-picker-head">
          <div>
            <h2 id="map-picker-title" class="map-picker-title">{T('ns.map.title')}</h2>
            <p class="small muted map-picker-sub">{T('ns.map.subtitle')}</p>
          </div>
          <div class="map-picker-head-actions">
            <button type="button" class="btn-ghost btn-sm" onClick={onMyLocation}>
              {T('ns.map.myLocation')}
            </button>
            <button
              type="button"
              class="btn-ghost btn-sm"
              aria-expanded={showCoordsForm ? 'true' : 'false'}
              onClick={() => setShowCoordsForm((v) => !v)}
            >
              {T('ns.map.enterCoords')}
            </button>
            <button
              type="button"
              class="btn-ghost btn-sm map-picker-close"
              aria-label={T('ns.map.closeAria')}
              onClick={onClose}
            >
              ×
            </button>
          </div>
        </header>

        {geoErr && <p class="ns-err map-picker-err" role="alert">{geoErr}</p>}

        {!mapFailed && (
          <div class="map-picker-stage">
            <div ref={mapHostRef} class="map-picker-canvas" />
            <div class="map-picker-crosshair" aria-hidden="true" />
          </div>
        )}

        {(mapFailed || showCoordsForm) && (
          <form class="map-picker-coords" onSubmit={onCoordsSubmit}>
            {mapFailed && <p class="small muted map-picker-fallback-note">{T('ns.map.fallbackNote')}</p>}
            <div class="map-picker-coords-row">
              <label class="map-picker-field">
                <span>{T('ns.map.latLabel')}</span>
                <input
                  type="number"
                  step="any"
                  min="-90"
                  max="90"
                  value={latInput}
                  onInput={(e) => setLatInput((e.target as HTMLInputElement).value)}
                  required
                />
              </label>
              <label class="map-picker-field">
                <span>{T('ns.map.lonLabel')}</span>
                <input
                  type="number"
                  step="any"
                  min="-180"
                  max="180"
                  value={lonInput}
                  onInput={(e) => setLonInput((e.target as HTMLInputElement).value)}
                  required
                />
              </label>
              <button type="submit" class="btn-primary map-picker-coords-btn">
                {T('ns.map.useCoords')}
              </button>
            </div>
            {coordErr && <p class="ns-err" role="alert">{coordErr}</p>}
          </form>
        )}

        <footer class="map-picker-foot">
          <p class={summary.status === 'ocean' ? 'map-picker-meta is-ocean tnum' : 'map-picker-meta tnum'} aria-live="polite">
            {footerMeta}
          </p>
          <div class="map-picker-foot-actions">
            <button type="button" class="btn-ghost" onClick={onClose}>
              {T('ns.map.cancel')}
            </button>
            <button
              type="button"
              class="btn-primary"
              disabled={summary.status === 'ocean' || summary.status === 'loading'}
              onClick={onConfirmCenter}
            >
              {T('ns.map.usePlace')}
            </button>
          </div>
        </footer>
      </div>
    </dialog>
  );
}
