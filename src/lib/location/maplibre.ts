// Copyright (C) 2026 Canopi contributors. Licensed under the GNU Affero General Public License,
// version 3 or (at your option) any later version (THIRD_PARTY_NOTICES.md).
// Owner of the MapLibre worker setup: MapLibre's worker script is chosen and its URL set only here.

type MapLibre = typeof import('./maplibre-entry.ts');

let mapLibreModulePromise: Promise<MapLibre> | null = null;

export function loadMapLibreModule(): Promise<MapLibre> {
  if (!mapLibreModulePromise) {
    mapLibreModulePromise = Promise.all([
      import('./maplibre-entry.ts'),
      import('./maplibre-worker.ts'),
    ])
      .then(([module, worker]) => {
        module.setWorkerUrl(worker.workerUrl);
        return module;
      })
      .catch((error: unknown) => {
        mapLibreModulePromise = null;
        throw error;
      });
  }
  return mapLibreModulePromise;
}
