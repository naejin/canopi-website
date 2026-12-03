import test from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../src/lib/palette/index.ts';
import * as store from '../src/islands/palette/store.ts';
import { currentFragment } from '../src/islands/palette/state/persist.ts';
import { drainageChoiceLabel } from '../src/islands/palette/rules/soil-labels.ts';
import {
  addPlantToPalette,
  effectiveOverrides,
  ensureAllCatalogLoaded,
  nsCheckedIds,
  nsGuestZoneById,
  nsOverrides,
  nsPathPct,
  nsQtyById,
  nsReport,
  removePlantFromPalette,
  resetAllSiteOverrides,
  setPathPct,
  stepQty,
  swapPlantInPalette,
  toggleChecked,
  toggleExisting,
  updateOverrides,
} from '../src/islands/palette/views/north-star/ns-state.ts';

function fixtureTaxon(opts = {}) {
  return {
    id: opts.id ?? 'audit-taxon-1',
    canonical_name: opts.canonical_name ?? 'Malus domestica',
    family: 'family' in opts ? opts.family : 'Rosaceae',
    names: { en: opts.en ?? 'Apple' },
    stratum: { value: 'high', accepted: true },
    phases: { start: 'secondary1', end: 'climax', accepted: true },
    light: { preferred: 'full', sunniest: 'full', shadiest: 'part' },
    role: 'crop',
    functions: [{ function: 'pollinator_forage' }],
    frost: [],
    warnings: { toxicity: null, cautions: [], allergens: [] },
    native_l3: [],
    introduced_l3: [],
    traits: {
      is_annual: false, grown_as_annual: false, habit: 'tree',
      height_m: { min: 4, max: 8 }, width_max_m: 6, edibility_rating: 5,
      soil_ph: { min: 6.0, max: 7.0 }, root_depth_min_cm: 60, taproot_persistent: false,
      drought_tolerance: 'low', moisture_use: 'medium', well_drained: true, nitrogen_fixer: false,
      ...(opts.traits ?? {}),
    },
    climate: {
      cells: 900,
      dryMonths: { low: 0, high: 4 },
      aridity: { low: 0.6, high: 2.0 },
      precip: { low: 500, high: 1500 },
      tmeanWarm: { low: 14, high: 28 },
      tmeanYear: { low: 6, high: 20 },
      tmaxWarm: { low: 15, high: 36 },
      tminCold: { low: -15, high: 8 },
    },
    extremes: {
      tminExtreme: { low: -10, high: 5, weak: false }, tmaxExtreme: { low: 20, high: 40, weak: false },
      coldTailC: -10, heatDomeC: 40,
    },
  };
}

function fixtureLookup(lat = 45.5) {
  const slot = (period, scenario, koppen, d) => ({
    period, scenario, koppen, koppenTemperatureMarginC: 2,
    tminColdC: -1 + d, tmaxWarmC: 27 + d, tmeanColdC: 2 + d, tmeanWarmC: 21 + d,
    precipMm: 900 - d * 25, dryMonths: 1 + Math.max(0, Math.floor(d / 2)), aridityIndex: 0.64 - d * 0.03,
  });
  return {
    lat, lon: 5.5,
    climate: { cellLat: lat, cellLon: 5.55, periods: [slot('1991-2020', 'historical', 'Cfb', 0), slot('2041-2070', 'ssp245', 'Cfa', 2)] },
    soil: { phH2o: 6.5, sandPct: 35, clayPct: 20, filled: false, fillDistanceCells: 0, distanceCells: 0 },
    v07: {
      extremes: { tminExtremeC: -8, tmaxExtremeC: 35, futureTminExtremeC: -6, futureTmaxExtremeC: 38 },
      extremesTail: { coldTail10yrC: -10, heatDome10yrC: 38, tminP10GapC: -2, tmaxP90GapC: 3 },
      monthly: {
        tmeanTodayC: [2, 3, 7, 11, 15, 19, 21, 21, 17, 12, 6, 3],
        precipTodayMm: [60, 55, 65, 70, 80, 75, 60, 65, 80, 90, 85, 70],
        tmean2050C: [4, 5, 9, 13, 17, 21, 23, 23, 19, 14, 8, 5],
        precip2050Mm: [62, 56, 64, 68, 76, 70, 52, 58, 76, 88, 86, 72],
        tmean2080C: [5, 6, 10, 14, 18, 22, 24, 24, 20, 15, 9, 6],
        precip2080Mm: [64, 58, 63, 66, 72, 65, 48, 54, 72, 86, 88, 74],
      },
    },
  };
}

test('P1 #13: Southern Hemisphere aspect microclimate flips sign (north +1°C, south -1°C)', () => {
  const northSite = fixtureLookup(45.5);
  const southSite = fixtureLookup(-33.9);

  assert.equal(core.resolveEffectiveSite(northSite, 'today', { aspect: 'south' }).aspectDeltaC, 1.0);
  assert.equal(core.resolveEffectiveSite(northSite, 'today', { aspect: 'north' }).aspectDeltaC, -1.0);
  assert.equal(core.resolveEffectiveSite(northSite, 'today', { aspect: 'neutral' }).aspectDeltaC, 0);

  assert.equal(core.resolveEffectiveSite(southSite, 'today', { aspect: 'north' }).aspectDeltaC, 1.0);
  assert.equal(core.resolveEffectiveSite(southSite, 'today', { aspect: 'south' }).aspectDeltaC, -1.0);
  assert.equal(core.resolveEffectiveSite(southSite, 'today', { aspect: 'neutral' }).aspectDeltaC, 0);
});

test('P1 #15: freeze10 and heat10 overrides shift monthlyT and tmeanYearC', () => {
  const lookup = fixtureLookup(45.5);
  const base = core.resolveEffectiveSite(lookup, 'today', {});
  // Override freeze10 from -10 to -16 (-6°C shift) and heat10 from 38 to 40 (+2°C shift) => mean shift -2°C
  const shifted = core.resolveEffectiveSite(lookup, 'today', { freeze10: -16, heat10: 40 });
  assert.ok(base.monthlyT && shifted.monthlyT);
  assert.equal(shifted.monthlyT[0], base.monthlyT[0] - 2);
  assert.equal(shifted.monthlyT[6], base.monthlyT[6] - 2);
  assert.equal(shifted.tmeanYearC, Math.round((base.tmeanYearC - 2) * 10) / 10);
});

test('P1 #8: isSoilPhOutside enforces ±0.3 tolerance identically to verdict engine', () => {
  const ph = { min: 6.0, max: 7.0 };
  assert.equal(core.isSoilPhOutside(ph, 5.7), false, '6.0 - 5.7 = 0.3 is within tolerance');
  assert.equal(core.isSoilPhOutside(ph, 5.6), true, '6.0 - 5.6 = 0.4 is outside tolerance');
  assert.equal(core.isSoilPhOutside(ph, 7.3), false, '7.3 - 7.0 = 0.3 is within tolerance');
  assert.equal(core.isSoilPhOutside(ph, 7.4), true, '7.4 - 7.0 = 0.4 is outside tolerance');
  assert.equal(core.isSoilPhOutside(null, 5.0), false);
});

test('P1 #11: familyDiversityOk is false when all plants have null family', () => {
  const unknownFamA = fixtureTaxon({ id: 'a1', canonical_name: 'Plantus alpha', family: null });
  const unknownFamB = fixtureTaxon({ id: 'a2', canonical_name: 'Plantus beta', family: null });
  const rep = core.computeReport({
    taxa: [unknownFamA, unknownFamB],
    lookup: fixtureLookup(45.5),
    climateZone: 'Temperate',
  });
  assert.equal(rep.robustness.familyCount, 0);
  assert.equal(rep.robustness.unknownFamilyCount, 2);
  assert.equal(rep.robustness.familyDiversityOk, false);
});

test('P1 #17a: computeCrownBudget respects qtyById and pathPct', () => {
  const tree = fixtureTaxon({ id: 'tree-1', traits: { width_max_m: 4 } }); // area = pi * 2^2 = 12.566 m²
  const base = core.computeCrownBudget([tree], 100);
  assert.equal(base.netPlotM2, 80); // default 20% paths
  assert.equal(base.totalCrownM2, 12.6);

  const scaled = core.computeCrownBudget([tree], 100, { qtyById: { 'tree-1': 3 }, pathPct: 40 });
  assert.equal(scaled.netPlotM2, 60); // 40% paths
  assert.equal(scaled.totalCrownM2, 37.7); // 3 * 12.566 = 37.7
  assert.equal(scaled.budgetPct, 63);
});

test('P0 #2 & #3: reactive nsGuestZoneById across climate switches + cleanup on remove/swap', async () => {
  const tempOnly = fixtureTaxon({ id: 'temp-only', canonical_name: 'Malus temp', en: 'Temp Apple' });
  const medOnly = fixtureTaxon({ id: 'med-only', canonical_name: 'Olea med', en: 'Med Olive' });
  const medOnly2 = fixtureTaxon({ id: 'med-only-2', canonical_name: 'Ficus med', en: 'Med Fig' });

  const prevSource = store.source.peek();
  const prevPools = store.pools.peek();
  const prevClimate = store.climate.peek();
  const prevMembers = store.members.peek();
  const prevGuests = store.guests.peek();

  try {
    store.pools.value = {
      Temperate: [tempOnly],
      Mediterranean: [medOnly, medOnly2],
    };
    store.source.value = {
      info: () => ({ climates: ['Temperate', 'Mediterranean'] }),
      pool: async (z) => (z === 'Temperate' ? [tempOnly] : [medOnly, medOnly2]),
      interactions: async () => [],
      layerValues: async () => new Map(),
      names: async () => [],
      details: async () => null,
    };

    // Start in Temperate and load full catalog
    store.climate.value = 'Temperate';
    store.members.value = [];
    store.guests.value = {};
    await ensureAllCatalogLoaded();

    assert.equal(nsGuestZoneById.value.get('temp-only'), undefined, 'own-climate plant is not a guest in Temperate');
    assert.equal(nsGuestZoneById.value.get('med-only'), 'Mediterranean', 'med-only is a guest in Temperate');

    // Switch climate to Mediterranean AFTER catalog was already loaded
    store.climate.value = 'Mediterranean';
    assert.equal(nsGuestZoneById.value.get('med-only'), undefined, 'med-only is own-climate in Mediterranean');
    assert.equal(nsGuestZoneById.value.get('temp-only'), 'Temperate', 'temp-only becomes a guest in Mediterranean');

    // Adding temp-only without explicit guestZone must auto-resolve 'Temperate' so memberTaxa keeps it
    addPlantToPalette('temp-only');
    assert.equal(store.guests.value['temp-only'], 'Temperate');
    assert.ok(store.memberTaxa.value.some((t) => t.id === 'temp-only'));

    // Mark per-plant UI state for temp-only, then remove it — no leaks
    stepQty('temp-only', 2, 1);
    toggleExisting('temp-only');
    toggleChecked('temp-only');
    assert.equal(nsQtyById.value['temp-only'], 3);
    assert.equal(nsCheckedIds.value.has('temp-only'), true);

    removePlantFromPalette('temp-only');
    assert.equal('temp-only' in store.guests.value, false, 'removePlantFromPalette clears store.guests');
    assert.equal('temp-only' in nsQtyById.value, false, 'removePlantFromPalette clears nsQtyById');
    assert.equal(nsCheckedIds.value.has('temp-only'), false, 'removePlantFromPalette clears nsCheckedIds');

    // Add med-only, then swap for temp-only without explicit guestZone — must auto-resolve guestZone and prune old state
    addPlantToPalette('med-only');
    stepQty('med-only', 3, 1);
    toggleChecked('med-only');
    swapPlantInPalette('med-only', 'temp-only');
    assert.deepEqual(store.members.value, ['temp-only']);
    assert.equal(store.guests.value['temp-only'], 'Temperate', 'swapPlantInPalette auto-resolves guestZone');
    assert.equal('med-only' in nsQtyById.value, false, 'swapPlantInPalette prunes old nsQtyById');
    assert.equal(nsCheckedIds.value.has('med-only'), false, 'swapPlantInPalette prunes old nsCheckedIds');

    // Swap guest temp-only back to own-climate med-only-2 — must remove temp-only from store.guests
    swapPlantInPalette('temp-only', 'med-only-2');
    assert.equal('temp-only' in store.guests.value, false, 'swap clears old guest entry');
    assert.equal('med-only-2' in store.guests.value, false, 'own-climate swap target is not marked guest');
  } finally {
    store.source.value = prevSource;
    store.pools.value = prevPools;
    store.climate.value = prevClimate;
    store.members.value = prevMembers;
    store.guests.value = prevGuests;
  }
});

test('P0 #4 & P1 #17: Your Land edits sync to v5 share fragment and incoming v5 edits flow into effectiveOverrides', () => {
  const prevClimate = store.climate.peek();
  const prevPools = store.pools.peek();
  const prevMembers = store.members.peek();
  const prevEdits = store.siteEdits.peek();
  const prevOv = nsOverrides.peek();
  const prevQty = nsQtyById.peek();
  const prevPath = nsPathPct.peek();

  try {
    const t1 = fixtureTaxon({ id: 'p-1', traits: { width_max_m: 4 } });
    store.climate.value = 'Temperate';
    store.pools.value = { Temperate: [t1] };
    store.members.value = ['p-1'];
    nsOverrides.value = {};
    store.siteEdits.value = core.NO_EDITS;

    // 1. Editing Your Land updates store.siteEdits so share fragment (place: true) encodes b=, d=, i=
    updateOverrides({ soilPh: 6.2, drainage: 'wet', watering: 'rain' });
    assert.equal(store.siteEdits.value.soilPh, 6.2);
    assert.equal(store.siteEdits.value.drainage, 'wet');
    assert.equal(store.siteEdits.value.watering, 'rain');
    const frag = currentFragment({ place: true });
    assert.ok(frag && frag.includes('b=62'), `expected b=62 in fragment: ${frag}`);
    assert.ok(frag && frag.includes('d=wet'), `expected d=wet in fragment: ${frag}`);
    assert.ok(frag && frag.includes('i=r'), `expected i=r in fragment: ${frag}`);

    // 2. Resetting overrides clears soilPh/drainage from store.siteEdits while preserving watering
    resetAllSiteOverrides();
    assert.equal(store.siteEdits.value.soilPh, undefined);
    assert.equal(store.siteEdits.value.drainage, undefined);
    assert.equal(store.siteEdits.value.watering, 'rain');

    // 3. Incoming v5 link sets store.siteEdits directly -> effectiveOverrides picks up all 4 fields
    nsOverrides.value = {};
    store.siteEdits.value = { soilPh: 5.8, drainage: 'drains', nightsShiftC: -2.5, daysShiftC: 1.5, watering: 'all-year' };
    const effOv = effectiveOverrides.value;
    assert.equal(effOv.soilPh, 5.8);
    assert.equal(effOv.drainage, 'drains');
    assert.equal(effOv.nightsShiftC, -2.5);
    assert.equal(effOv.daysShiftC, 1.5);
    assert.equal(effOv.watering, 'all-year');
    assert.equal(
      drainageChoiceLabel('drains', (k) => k),
      'studio.tuner.drain.drains',
      'drainageChoiceLabel formats drains as drains (never Waterlogged/wet)',
    );

    // 3b. Even after per-field null reset in nsOverrides, a subsequent incoming v5 link still flows through
    updateOverrides({ soilPh: null, drainage: null, nightsShiftC: null, daysShiftC: null });
    assert.equal(effectiveOverrides.value.soilPh, null);
    store.siteEdits.value = { soilPh: 6.4, drainage: 'wet', nightsShiftC: -1.5, daysShiftC: 1.0 };
    assert.equal(effectiveOverrides.value.soilPh, 6.4);
    assert.equal(effectiveOverrides.value.drainage, 'wet');
    assert.equal(effectiveOverrides.value.nightsShiftC, -1.5);
    assert.equal(effectiveOverrides.value.daysShiftC, 1.0);

    // 4. nsReport.crownBudget reacts to nsQtyById and nsPathPct
    updateOverrides({ plotM2: 100 });
    setPathPct(30);
    stepQty('p-1', 2, 1); // qty = 3
    assert.equal(nsReport.value.crownBudget.netPlotM2, 70);
    assert.equal(nsReport.value.crownBudget.totalCrownM2, 37.7);
  } finally {
    store.climate.value = prevClimate;
    store.pools.value = prevPools;
    store.members.value = prevMembers;
    store.siteEdits.value = prevEdits;
    nsOverrides.value = prevOv;
    nsQtyById.value = prevQty;
    nsPathPct.value = prevPath;
  }
});
