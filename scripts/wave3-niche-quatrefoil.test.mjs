import assert from 'node:assert/strict';
import test from 'node:test';
import { GLYPH_PRIMITIVES } from '../src/lib/glyphs.ts';
import { resolveEffectiveSite, selectStarterPalette } from '../src/lib/palette/index.ts';

function makeTaxon(id, stratum, lightPref, job, heightM = 2) {
  return {
    id,
    canonical_name: `Species ${id}`,
    family: `Fam_${id}`,
    genus: `Gen_${id}`,
    common_names: { en: `Plant ${id}` },
    stratum: stratum ? { value: stratum, source: 'placements' } : null,
    light: { preferred: lightPref, sunniest: lightPref, shadiest: lightPref },
    phases: { start: 'placenta_i', end: 'secondary_iii' },
    traits: {
      habit: heightM >= 6 ? 'tree' : heightM >= 2 ? 'shrub' : 'herb',
      height_m: { min: heightM * 0.6, max: heightM },
      width_max_m: Math.min(3, heightM * 0.6),
      edibility_rating: job === 'feeds_you' ? 4 : 0,
      nitrogen_fixer: job === 'feeds_soil',
      is_annual: false,
      soil_ph: { min: 5.5, max: 8.0 },
    },
    role: job === 'feeds_you' ? 'crop' : 'support',
    functions: job === 'feeds_soil'
      ? [{ function: 'nitrogen_fixer' }]
      : job === 'helpers'
        ? [{ function: 'pollinator_forage' }]
        : job === 'mulch'
          ? [{ function: 'mulch' }]
          : job === 'ground'
            ? [{ function: 'ground_cover' }]
            : job === 'shelter'
              ? [{ function: 'windbreak' }]
              : [],
    warnings: { toxicity: { level: 'None' }, weed_potential: false, allelopathic: false },
    climate: {
      tminCold: { low: -15, high: 15 },
      tmaxWarm: { low: 15, high: 40 },
      tmeanYear: { low: 5, high: 25 },
      tmeanWarm: { low: 12, high: 35 },
      cells: 1000,
    },
    extremes: { tminExtreme: { low: -20, high: 10 }, tmaxExtreme: { low: 20, high: 45 } },
    image: null,
  };
}

test('Wave 3 phase habit glyphs exist on the shared 16x16 grid', () => {
  for (const name of ['phase-seedling', 'phase-shrub', 'phase-young-tree', 'phase-canopy']) {
    assert.ok(Array.isArray(GLYPH_PRIMITIVES[name]) && GLYPH_PRIMITIVES[name].length >= 2, `missing glyph ${name}`);
  }
});

test('selectStarterPalette spreads across multiple ecological light strata', () => {
  const eff = resolveEffectiveSite(
    {
      lat: 43.6,
      lon: 3.88,
      climate: {
        periods: [
          { period: '1991-2020', scenario: 'historical', koppen: 'Csa', tminColdC: 3, tmaxWarmC: 29, tmeanColdC: 7, tmeanWarmC: 24, precipMm: 650, aridityIndex: 0.7, dryMonths: 2 },
        ],
      },
      soil: { phH2o: 6.8, clayPct: 22, texture: 'loam' },
      regions: { isoA2: 'FR', wgsrpdL3: 'FRA' },
    },
    'today',
    { plotM2: 200 },
  );

  // Pool has emergent, high, medium, and low candidates for the same jobs
  const pool = [
    makeTaxon('t1', 'emergent', 'emergent', 'feeds_you', 8),
    makeTaxon('t2', 'emergent', 'emergent', 'feeds_soil', 4),
    makeTaxon('s1', 'high', 'emergent', 'helpers', 2.5),
    makeTaxon('s2', 'medium', 'emergent', 'mulch', 1.2),
    makeTaxon('g1', 'low', 'medium', 'ground', 0.4),
    makeTaxon('sh1', 'emergent', 'emergent', 'shelter', 6),
    makeTaxon('f2', 'medium', 'high', 'feeds_you', 1.5),
    makeTaxon('h2', 'low', 'low', 'helpers', 0.5),
  ];

  const chosen = selectStarterPalette(pool, eff, { maxPlants: 8 });
  const strata = new Set(chosen.map((t) => t.stratum?.value).filter(Boolean));
  assert.ok(strata.size >= 3, `expected >= 3 ecological strata in starter guild, got ${[...strata].join(', ')}`);
});

test('quatrefoilPetalScale is area-proportional (sqrt) with zero floor', async () => {
  const { quatrefoilPetalScale } = await import('../src/islands/palette/views/north-star/ns-helpers.ts');
  assert.equal(quatrefoilPetalScale(0), 0);
  assert.equal(quatrefoilPetalScale(-0.2), 0);
  assert.equal(quatrefoilPetalScale(0.25), 0.5);
  assert.equal(quatrefoilPetalScale(1), 1);
  assert.equal(quatrefoilPetalScale(1.4), 1);
});

function makeMockReport({
  taxaCount = 10,
  coveredJobs = 6,
  missingJobs = [],
  noBackupJobs = [],
  familyCount = 6,
  monocultureWarn = false,
  survivesAllCore = taxaCount,
  activeMonthCount = 8,
} = {}) {
  const redundancyOk = missingJobs.length === 0 && noBackupJobs.length === 0;
  const familyDiversityOk = !monocultureWarn && taxaCount > 0;
  const shockSurvivalOk = taxaCount > 0 && survivesAllCore === taxaCount;
  const seasonalityOk = activeMonthCount >= 6;
  const strongPillars = [redundancyOk, familyDiversityOk, shockSurvivalOk, seasonalityOk].filter(Boolean).length;
  return {
    taxa: Array.from({ length: taxaCount }, (_, i) => ({ id: `p${i}` })),
    coveredJobs,
    missingJobs,
    noBackupJobs,
    growingYear: { activeMonths: Array.from({ length: activeMonthCount }, (_, i) => `M${i}`) },
    robustness: {
      strongPillars,
      redundancyOk,
      familyDiversityOk,
      shockSurvivalOk,
      seasonalityOk,
      familyCount,
      monocultureWarn,
      survivesAllCore,
    },
  };
}

test('computeQuatrefoilPillars separates failing and passing scales and agrees on weakestPillar', async () => {
  const { computeQuatrefoilPillars } = await import('../src/islands/palette/views/north-star/ns-helpers.ts');

  // 1. Scale calibration: failing Jobs (6/6 covered, 5/6 backed up) & failing Shocks (9/10)
  //    must NEVER look fuller than passing Months (6/12) or passing Families (3/6).
  const mixed = computeQuatrefoilPillars(makeMockReport({
    taxaCount: 10,
    coveredJobs: 6,
    missingJobs: [],
    noBackupJobs: ['shelter'],
    familyCount: 3,
    monocultureWarn: false,
    survivesAllCore: 9,
    activeMonthCount: 6,
  }));
  assert.equal(mixed.strongCount, 2);
  assert.deepEqual(
    mixed.pillars.map((p) => [p.num, p.key]),
    [[1, 'jobs'], [2, 'families'], [3, 'shocks'], [4, 'months']],
  );
  const passingScales = mixed.pillars.filter((p) => p.ok).map((p) => p.scale);
  const failingScales = mixed.pillars.filter((p) => !p.ok).map((p) => p.scale);
  assert.equal(passingScales.length, 2);
  assert.equal(failingScales.length, 2);
  assert.ok(
    Math.max(...failingScales) < Math.min(...passingScales),
    `failing petals (${failingScales.join(', ')}) must stay smaller than passing petals (${passingScales.join(', ')})`,
  );
  assert.equal(mixed.weakestPillar, 'shocks', '9/10 shocks (0.90) is weaker than 11/12 jobs (0.917)');

  // 2. noBackupJobs-only failure still identifies 'jobs' as weakestPillar
  const noBackupOnly = computeQuatrefoilPillars(makeMockReport({
    taxaCount: 8,
    coveredJobs: 6,
    missingJobs: [],
    noBackupJobs: ['mulch'],
    familyCount: 6,
    survivesAllCore: 8,
    activeMonthCount: 6,
  }));
  assert.equal(noBackupOnly.strongCount, 3);
  assert.equal(noBackupOnly.weakestPillar, 'jobs');
  const [jobsP, , , monthsP] = noBackupOnly.pillars;
  assert.ok(jobsP.scale < monthsP.scale, `failing jobs (${jobsP.scale}) < passing 6/12 months (${monthsP.scale})`);

  // 3. All 4 strong -> weakestPillar is null, all scales >= 0.8
  const allStrong = computeQuatrefoilPillars(makeMockReport({
    taxaCount: 10,
    coveredJobs: 6,
    familyCount: 6,
    survivesAllCore: 10,
    activeMonthCount: 12,
  }));
  assert.equal(allStrong.strongCount, 4);
  assert.equal(allStrong.weakestPillar, null);
  assert.ok(allStrong.pillars.every((p) => p.ok && p.scale === 1));

  // 4. Empty palette -> 0 strong, all 0 scale, deterministic weakestPillar
  const empty = computeQuatrefoilPillars(makeMockReport({
    taxaCount: 0,
    coveredJobs: 0,
    missingJobs: ['feeds_you', 'feeds_soil', 'helpers', 'mulch', 'ground', 'shelter'],
    familyCount: 0,
    survivesAllCore: 0,
    activeMonthCount: 0,
  }));
  assert.equal(empty.strongCount, 0);
  assert.ok(empty.pillars.every((p) => !p.ok && p.scale === 0));
  assert.equal(empty.weakestPillar, 'jobs');

  // 5. Monoculture failure stays below passing threshold and beats higher-progress failing pillars
  const mono = computeQuatrefoilPillars(makeMockReport({
    taxaCount: 5,
    coveredJobs: 6,
    noBackupJobs: ['shelter'],
    familyCount: 2,
    monocultureWarn: true,
    survivesAllCore: 5,
    activeMonthCount: 6,
  }));
  assert.equal(mono.strongCount, 2);
  assert.equal(mono.weakestPillar, 'families');
  const famP = mono.pillars[1];
  assert.ok(!famP.ok && famP.scale > 0 && famP.scale <= 0.7);
});
