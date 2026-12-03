// Single Source of Truth report engine for Plant Palette Builder.
// Pure, DOM-free, deterministic module inside src/lib/palette/.
// Delegates all 5 temperature bounds to range.ts (slotCheck / RANGE_BOUNDS — one verdict owner).
import type {
  ClimateZone,
  Drainage,
  FrostFact,
  InputWind,
  Interaction,
  JobId,
  LayerValue,
  Month,
  Phase,
  PlantId,
  Room,
  SiteLookup,
  SitePeriod,
  Taxon,
  ToxicityLevel,
  Watering,
} from './types.ts';
import { jobIds, months as MONTHS } from './types.ts';
import { jobsOf } from './jobs.ts';
import { slotCheck } from './range.ts';
import { ROOM_LIMIT_M } from './site.ts';

// ---- 10 Climate Scenarios (Today + 6 shipped canopi-climate v0.7.0 SSPs + 3 what-ifs) ----

export type ReportHorizonId =
  | 'today'
  | 'y2050_ssp126'
  | 'y2050'
  | 'y2050_ssp370'
  | 'y2050_ssp585'
  | 'y2080_ssp245'
  | 'y2080_ssp585'
  | 'freeze'
  | 'heat'
  | 'drought';

export interface ReportScenarioMeta {
  id: ReportHorizonId;
  label: string;
  short: string;
  period: string;
  scenario: string;
  kind: 'today' | 'ssp' | 'whatif';
}

export const REPORT_SCENARIOS: readonly ReportScenarioMeta[] = [
  { id: 'today', label: 'Today (1991–2020)', short: 'Today', period: '1991-2020', scenario: 'historical', kind: 'today' },
  { id: 'y2050', label: '2050s · SSP2-4.5 (middle road)', short: '2050s SSP2-4.5', period: '2041-2070', scenario: 'ssp245', kind: 'ssp' },
  { id: 'y2050_ssp126', label: '2050s · SSP1-2.6 (low emissions)', short: '2050s SSP1-2.6', period: '2041-2070', scenario: 'ssp126', kind: 'ssp' },
  { id: 'y2050_ssp370', label: '2050s · SSP3-7.0 (high emissions)', short: '2050s SSP3-7.0', period: '2041-2070', scenario: 'ssp370', kind: 'ssp' },
  { id: 'y2050_ssp585', label: '2050s · SSP5-8.5 (very high emissions)', short: '2050s SSP5-8.5', period: '2041-2070', scenario: 'ssp585', kind: 'ssp' },
  { id: 'y2080_ssp245', label: '2080s · SSP2-4.5 (middle road)', short: '2080s SSP2-4.5', period: '2071-2099', scenario: 'ssp245', kind: 'ssp' },
  { id: 'y2080_ssp585', label: '2080s · SSP5-8.5 (very high emissions)', short: '2080s SSP5-8.5', period: '2071-2099', scenario: 'ssp585', kind: 'ssp' },
  { id: 'freeze', label: '−4 °C colder what-if', short: '−4 °C what-if', period: '1991-2020', scenario: 'historical', kind: 'whatif' },
  { id: 'heat', label: '+4 °C hotter what-if', short: '+4 °C what-if', period: '1991-2020', scenario: 'historical', kind: 'whatif' },
  { id: 'drought', label: '+20 d drought what-if', short: 'Drought what-if', period: '1991-2020', scenario: 'historical', kind: 'whatif' },
];

export const CORE_SHOCK_HORIZONS: readonly ReportHorizonId[] = ['today', 'y2050', 'freeze', 'heat', 'drought'];

export type SiteAspect = 'neutral' | 'south' | 'north';
export type SiteColdAir = 'normal' | 'hollow' | 'higher';
export type SiteLightChoice = 'full_sun' | 'part_shade' | 'shade';
export type ReportDrainage = Drainage | 'sandy' | 'clay';

export interface ReportSiteOverrides {
  soilPh?: number | null;
  drainage?: ReportDrainage | null;
  watering?: Watering | null;
  room?: Room | null;
  plotM2?: number | null;
  wind?: InputWind | 'moderate' | null;
  siteLight?: SiteLightChoice | null;
  clayPct?: number | null;
  stonesPct?: number | null;
  elevM?: number | null;
  slopeDeg?: number | null;
  aspect?: SiteAspect | null;
  coldAir?: SiteColdAir | null;
  freeze10?: number | null;
  heat10?: number | null;
  cddDays?: number | null;
  nightsShiftC?: number | null;
  daysShiftC?: number | null;
}

export interface EffectiveSiteClimate {
  horizon: ReportHorizonId;
  meta: ReportScenarioMeta;
  hasClimate: boolean;
  lat: number | null;
  lon: number | null;
  hemisphere: 'N' | 'S';
  country: string | null;
  wgsrpdL3: string | null;
  koppen: string;
  usdaZone: string | null;
  tminColdC: number | null;
  tmaxWarmC: number | null;
  tmeanColdC: number | null;
  tmeanWarmC: number | null;
  tmeanYearC: number | null;
  aridityIndex: number | null;
  precipMm: number | null;
  dryMonths: number | null;
  freeze10C: number | null;
  heat10C: number | null;
  extremesEst: boolean;
  monthlyT: readonly number[] | null;
  monthlyP: readonly number[] | null;
  monthlyEst: boolean;
  isMildWinter: boolean;
  soilPh: number | null;
  subsoilPh: number | null;
  clayPct: number | null;
  stonesPct: number | null;
  tankDays: number | null;
  cddDays: number | null;
  drainage: ReportDrainage | null;
  watering: Watering;
  wind: InputWind | 'moderate' | null;
  siteLight: SiteLightChoice;
  elevBase: number | null;
  elevEff: number | null;
  elevDeltaC: number;
  slopeDeg: number | null;
  aspect: SiteAspect;
  aspectDeltaC: number;
  coldAir: SiteColdAir;
  hollowDeltaC: number;
  room: Room;
  roomLimitM: number | null;
  plotM2: number;
  netPlotM2: number;
}

const roomLimitOf = (room: Room): number | null => {
  const lim = ROOM_LIMIT_M[room];
  return Number.isFinite(lim) ? lim : null;
};

function findPeriod(periods: readonly SitePeriod[] | undefined, period: string, scenario: string): SitePeriod | null {
  if (!periods?.length) return null;
  return periods.find((p) => p.period === period && p.scenario === scenario) ?? null;
}

const finiteNum = (v: number | null | undefined): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null;
const round1 = (n: number): number => (Math.round(n * 10) / 10) || 0;
const round3 = (n: number): number => (Math.round(n * 1000) / 1000) || 0;
const cents = (n: number): number => Math.round(n * 100);

export function resolveEffectiveSite(
  lookup: SiteLookup | null,
  horizon: ReportHorizonId = 'today',
  overrides: ReportSiteOverrides = {},
): EffectiveSiteClimate {
  const meta = REPORT_SCENARIOS.find((s) => s.id === horizon) ?? REPORT_SCENARIOS[0];
  const periods = lookup?.climate?.periods;
  const todaySlot = findPeriod(periods, '1991-2020', 'historical');
  // Never silently fall back to Today when a requested SSP slot is missing from the tile.
  const activeSlot = meta.kind === 'whatif' ? todaySlot : findPeriod(periods, meta.period, meta.scenario);
  const v07 = lookup?.v07 ?? null;

  const ovElevM = finiteNum(overrides.elevM);
  const ovNightsShiftC = finiteNum(overrides.nightsShiftC) ?? 0;
  const ovDaysShiftC = finiteNum(overrides.daysShiftC) ?? 0;
  const ovFreeze10 = finiteNum(overrides.freeze10);
  const ovHeat10 = finiteNum(overrides.heat10);
  const ovPlotM2 = finiteNum(overrides.plotM2);
  const ovCddDays = finiteNum(overrides.cddDays);
  const ovSlopeDeg = finiteNum(overrides.slopeDeg);
  const ovSoilPh = finiteNum(overrides.soilPh);
  const ovClayPct = finiteNum(overrides.clayPct);
  const ovStonesPct = finiteNum(overrides.stonesPct);

  const isSouthHem = (lookup?.lat ?? 1) < 0;
  const elevBase = v07?.terrain?.elevM ?? null;
  const elevEff = ovElevM !== null ? ovElevM : elevBase;
  const elevDeltaC = elevBase != null && elevEff != null ? round1(((elevBase - elevEff) / 100) * 0.65) : 0;
  const aspect: SiteAspect = overrides.aspect ?? 'neutral';
  const aspectDeltaC = aspect === 'south'
    ? (isSouthHem ? -1.0 : 1.0)
    : aspect === 'north'
      ? (isSouthHem ? 1.0 : -1.0)
      : 0;
  const coldAir: SiteColdAir = overrides.coldAir ?? 'normal';
  const hollowDeltaC = coldAir === 'hollow' ? -2.5 : coldAir === 'higher' ? -1.5 : 0;
  const coldTerrainShift = round1(elevDeltaC + hollowDeltaC + aspectDeltaC);
  const warmTerrainShift = round1(elevDeltaC + aspectDeltaC);

  const nightsShift = ovNightsShiftC + coldTerrainShift;
  const daysShift = ovDaysShiftC + warmTerrainShift;
  const freezeDelta = horizon === 'freeze' ? -4 : 0;
  const heatDelta = horizon === 'heat' ? 4 : 0;
  const droughtExtraDays = horizon === 'drought' ? 20 : 0;
  const precipFactor = horizon === 'drought' ? 0.7 : 1;

  // 1-in-10 extremes: use real v0.7.0 per-slot Tier-1 extremes + Today's P10/P90 gap (marked est. for futures).
  // Never fall back to monthly-mean tminColdC/tmaxWarmC or invent gap=0; return null (unknown) if extreme tiles or gaps are absent.
  const tminGap = v07?.extremesTail?.tminP10GapC ?? null;
  const tmaxGap = v07?.extremesTail?.tmaxP90GapC ?? null;
  const todayFreeze10 = v07?.extremesTail?.coldTail10yrC
    ?? (v07?.extremes?.tminExtremeC != null && tminGap !== null ? v07.extremes.tminExtremeC + tminGap : null);
  const todayHeat10 = v07?.extremesTail?.heatDome10yrC
    ?? (v07?.extremes?.tmaxExtremeC != null && tmaxGap !== null ? v07.extremes.tmaxExtremeC + tmaxGap : null);

  const freezeOverrideShift = ovFreeze10 !== null && todayFreeze10 !== null ? round1(ovFreeze10 - todayFreeze10) : 0;
  const heatOverrideShift = ovHeat10 !== null && todayHeat10 !== null ? round1(ovHeat10 - todayHeat10) : 0;
  const effectiveColdShift = ovFreeze10 !== null ? freezeOverrideShift : nightsShift;
  const effectiveWarmShift = ovHeat10 !== null ? heatOverrideShift : daysShift;

  const tminColdC = activeSlot ? round1(activeSlot.tminColdC + effectiveColdShift + freezeDelta) : null;
  const tmaxWarmC = activeSlot ? round1(activeSlot.tmaxWarmC + effectiveWarmShift + heatDelta) : null;
  const tmeanColdC = activeSlot ? round1(activeSlot.tmeanColdC + effectiveColdShift + freezeDelta) : null;
  const tmeanWarmC = activeSlot ? round1(activeSlot.tmeanWarmC + effectiveWarmShift + heatDelta) : null;
  const precipMm = activeSlot ? Math.round(activeSlot.precipMm * precipFactor) : null;
  const aridityIndex = activeSlot?.aridityIndex != null ? round3(activeSlot.aridityIndex * precipFactor) : null;
  const dryMonths = activeSlot ? Math.min(12, activeSlot.dryMonths + (horizon === 'drought' ? 2 : 0)) : null;

  let freeze10C: number | null = null;
  let heat10C: number | null = null;
  let extremesEst = false;

  if (activeSlot !== null) {
    if (horizon === 'today' || meta.kind === 'whatif') {
      freeze10C = ovFreeze10 !== null
        ? round1(ovFreeze10 + freezeDelta)
        : (todayFreeze10 !== null ? round1(todayFreeze10 + nightsShift + freezeDelta) : null);
      heat10C = ovHeat10 !== null
        ? round1(ovHeat10 + heatDelta)
        : (todayHeat10 !== null ? round1(todayHeat10 + daysShift + heatDelta) : null);
      extremesEst = meta.kind === 'whatif';
    } else {
      const slotExt = v07?.extremes?.periods?.find((p) => p.period === meta.period && p.scenario === meta.scenario) ?? null;
      const slotTmin = slotExt?.tminExtremeC
        ?? (horizon === 'y2050' ? (v07?.extremes?.futureTminExtremeC ?? null)
          : horizon === 'y2080_ssp245' ? (v07?.extremes?.lateTminExtremeC ?? null) : null);
      const slotTmax = slotExt?.tmaxExtremeC
        ?? (horizon === 'y2050' ? (v07?.extremes?.futureTmaxExtremeC ?? null)
          : horizon === 'y2080_ssp245' ? (v07?.extremes?.lateTmaxExtremeC ?? null) : null);
      freeze10C = ovFreeze10 !== null
        ? (slotTmin !== null && tminGap !== null && todayFreeze10 !== null
          ? round1(slotTmin + tminGap + freezeOverrideShift)
          : round1(ovFreeze10))
        : (slotTmin !== null && tminGap !== null ? round1(slotTmin + tminGap + nightsShift) : null);
      heat10C = ovHeat10 !== null
        ? (slotTmax !== null && tmaxGap !== null && todayHeat10 !== null
          ? round1(slotTmax + tmaxGap + heatOverrideShift)
          : round1(ovHeat10))
        : (slotTmax !== null && tmaxGap !== null ? round1(slotTmax + tmaxGap + daysShift) : null);
      extremesEst = freeze10C !== null || heat10C !== null;
    }
  }

  // Monthly T/P curves: real tiles for Today, 2050s & 2080s SSP2-4.5; delta-shifted for other SSPs/what-ifs; null if slot missing
  const meanTempShift = (effectiveColdShift + effectiveWarmShift) / 2;
  let monthlyT: readonly number[] | null = null;
  let monthlyP: readonly number[] | null = null;
  let monthlyEst = false;
  if (activeSlot !== null && v07?.monthly) {
    if (horizon === 'today') {
      monthlyT = v07.monthly.tmeanTodayC.map((t) => round1(t + meanTempShift));
      monthlyP = v07.monthly.precipTodayMm;
      monthlyEst = false;
    } else if (horizon === 'y2050') {
      monthlyT = v07.monthly.tmean2050C.map((t) => round1(t + meanTempShift));
      monthlyP = v07.monthly.precip2050Mm;
      monthlyEst = false;
    } else if (horizon === 'y2080_ssp245' && v07.monthly.tmean2080C.length === 12) {
      monthlyT = v07.monthly.tmean2080C.map((t) => round1(t + meanTempShift));
      monthlyP = v07.monthly.precip2080Mm?.length === 12 ? v07.monthly.precip2080Mm : v07.monthly.precip2050Mm;
      monthlyEst = v07.monthly.precip2080Mm?.length !== 12;
    } else {
      const meanDelta = todaySlot
        ? ((activeSlot.tmeanColdC - todaySlot.tmeanColdC) + (activeSlot.tmeanWarmC - todaySlot.tmeanWarmC)) / 2
        : 0;
      const shiftT = meanDelta + meanTempShift + (freezeDelta + heatDelta) / 2;
      const pRatio = todaySlot && todaySlot.precipMm > 0
        ? (activeSlot.precipMm / todaySlot.precipMm) * precipFactor
        : precipFactor;
      monthlyT = v07.monthly.tmeanTodayC.map((t) => round1(t + shiftT));
      monthlyP = v07.monthly.precipTodayMm.map((p) => Math.max(0, Math.round(p * pRatio)));
      monthlyEst = true;
    }
  }

  const tmeanYearC = monthlyT && monthlyT.length === 12
    ? round1(monthlyT.reduce((sum, t) => sum + t, 0) / 12)
    : (tmeanColdC !== null && tmeanWarmC !== null ? round1((tmeanColdC + tmeanWarmC) / 2) : null);

  const room: Room = overrides.room ?? 'unsure';
  const plotM2 = Math.max(1, Math.round(ovPlotM2 ?? 150));
  const netPlotM2 = Math.max(1, Math.round(plotM2 * 0.8));
  const baseCdd = ovCddDays !== null ? ovCddDays : (v07?.waterBalance?.cddDays ?? null);
  const cddDays = baseCdd !== null ? Math.round(baseCdd + droughtExtraDays) : null;
  const rawTankDays = v07?.soilPlus?.dryDaysReserve ?? null;
  const tankDays = rawTankDays != null
    ? Math.max(1, Math.round(rawTankDays * (overrides.drainage === 'sandy' ? 0.65 : overrides.drainage === 'clay' ? 1.15 : 1)))
    : null;
  const slopeDeg = ovSlopeDeg !== null ? ovSlopeDeg : (v07?.terrain?.slopeDeg ?? null);
  const siteLight: SiteLightChoice = overrides.siteLight ?? 'full_sun';

  return {
    horizon,
    meta,
    hasClimate: activeSlot !== null,
    lat: lookup?.lat ?? null,
    lon: lookup?.lon ?? null,
    hemisphere: isSouthHem ? 'S' : 'N',
    country: lookup?.regions?.isoA2 ?? null,
    wgsrpdL3: lookup?.regions?.wgsrpdL3 ?? null,
    koppen: activeSlot?.koppen ?? '',
    usdaZone: v07?.extremes?.usdaZone ?? null,
    tminColdC,
    tmaxWarmC,
    tmeanColdC,
    tmeanWarmC,
    tmeanYearC,
    aridityIndex,
    precipMm,
    dryMonths,
    freeze10C,
    heat10C,
    extremesEst,
    monthlyT,
    monthlyP,
    monthlyEst,
    isMildWinter: tminColdC !== null && tminColdC >= 2,
    soilPh: ovSoilPh ?? lookup?.soil?.phH2o ?? null,
    subsoilPh: v07?.soilPlus?.ph30_100 ?? null,
    clayPct: ovClayPct ?? lookup?.soil?.clayPct ?? null,
    stonesPct: ovStonesPct ?? v07?.soilPlus?.cfvo0_30 ?? null,
    tankDays,
    cddDays,
    drainage: overrides.drainage ?? null,
    watering: overrides.watering ?? 'rain',
    wind: overrides.wind ?? null,
    siteLight,
    elevBase,
    elevEff,
    elevDeltaC,
    slopeDeg,
    aspect,
    aspectDeltaC,
    coldAir,
    hollowDeltaC,
    room,
    roomLimitM: roomLimitOf(room),
    plotM2,
    netPlotM2,
  };
}

// ---- Frost, Toxicity, and Lifecycle Helpers ----

/** Prefer dormant ktmpr over growing-season ktmp when both are present. */
export function preferredFrostC(frost: readonly FrostFact[] | null | undefined): { valueC: number; kind: 'ktmpr' | 'ktmp'; coarse: boolean } | null {
  if (!frost?.length) return null;
  const dormant = frost.find((f) => f.kind === 'ktmpr' && f.valueC !== null && !f.variety);
  if (dormant && dormant.valueC !== null) return { valueC: dormant.valueC, kind: 'ktmpr', coarse: dormant.coarse };
  const growing = frost.find((f) => f.kind === 'ktmp' && f.valueC !== null && !f.variety && !f.coarse);
  if (growing && growing.valueC !== null) return { valueC: growing.valueC, kind: 'ktmp', coarse: false };
  const anyKtmp = frost.find((f) => (f.kind === 'ktmpr' || f.kind === 'ktmp') && f.valueC !== null);
  if (anyKtmp && anyKtmp.valueC !== null) return { valueC: anyKtmp.valueC, kind: anyKtmp.kind as 'ktmpr' | 'ktmp', coarse: anyKtmp.coarse };
  return null;
}

export type ToxicityStatus = 'not_toxic' | 'toxic' | 'unknown';

export function toxicityStatusOf(taxon: Taxon): { status: ToxicityStatus; level: ToxicityLevel | null } {
  const level = taxon.warnings.toxicity?.level ?? null;
  if (level === null) return { status: 'unknown', level: null };
  if (level === 'None') return { status: 'not_toxic', level: 'None' };
  return { status: 'toxic', level };
}

export function isAnnualTaxon(taxon: Taxon): boolean {
  return taxon.traits.is_annual === true || taxon.traits.grown_as_annual === true;
}

// ---- Single Verdict Engine ----

export type ReportVerdictLevel = 'fits' | 'check' | 'at_risk' | 'unknown';

export type ReportVerdictNote =
  | 'cool_season'
  | 'few_records'
  | 'room_tall'
  | 'heavy_clay_prep'
  | 'subsoil_ph_trap'
  | 'already_on_site'
  | 'may_need_summer_water'
  | 'stage_unknown';

export interface ReportVerdictReason {
  code: string;
  severity: 'ok' | 'note' | 'check' | 'at_risk';
  detail: string;
}

export interface ReportPlantVerdict {
  id: PlantId;
  level: ReportVerdictLevel;
  reasons: ReportVerdictReason[];
  notes: ReportVerdictNote[];
  subsoilPhTrap: boolean;
  toxicityStatus: ToxicityStatus;
  toxicityLevel: ToxicityLevel | null;
  preferredFrostC: number | null;
  stageLabel: Phase | 'stage_unknown';
  alreadyOnSite: boolean;
}

const EDGE_MARGIN_C = 2.0;
const SEVERITY_RANK: Record<ReportVerdictLevel, number> = { unknown: 0, fits: 1, check: 2, at_risk: 3 };

function elevate(current: ReportVerdictLevel, next: ReportVerdictLevel): ReportVerdictLevel {
  return SEVERITY_RANK[next] > SEVERITY_RANK[current] ? next : current;
}

/** Site hints (pH, waterlogged, wind, light) refine a judged climate verdict but never lift 'unknown' to 'check'. */
function elevateSite(current: ReportVerdictLevel, next: ReportVerdictLevel): ReportVerdictLevel {
  return current === 'unknown' ? 'unknown' : elevate(current, next);
}

const CLIMATE_BREAK_CODES = new Set([
  'cold_monthly', 'cold_monthly_edge',
  'mild_winter', 'mild_winter_edge',
  'cool_year', 'cool_year_edge',
  'cool_summer', 'cool_summer_edge',
  'heat_monthly', 'heat_monthly_edge',
  'extreme_freeze', 'extreme_freeze_edge',
  'extreme_heat', 'extreme_heat_edge',
  'water_needs_irrigation', 'water_wet_drainage', 'dry_spell_water',
]);

const verdictMemo = new WeakMap<Taxon, Map<string, ReportPlantVerdict>>();

function effVerdictKey(eff: EffectiveSiteClimate, alreadyOnSite: boolean): string {
  return [
    eff.hasClimate ? 1 : 0,
    eff.meta.period, eff.meta.scenario, eff.meta.kind,
    eff.koppen, eff.tminColdC, eff.tmaxWarmC, eff.tmeanColdC, eff.tmeanWarmC, eff.tmeanYearC,
    eff.precipMm, eff.dryMonths, eff.aridityIndex,
    eff.freeze10C, eff.heat10C, eff.soilPh, eff.subsoilPh,
    eff.cddDays, eff.tankDays, eff.clayPct, eff.stonesPct,
    eff.watering, eff.drainage, eff.wind, eff.siteLight, eff.roomLimitM,
    alreadyOnSite ? 1 : 0,
  ].join('|');
}

export function evaluatePlantVerdict(
  taxon: Taxon,
  eff: EffectiveSiteClimate,
  existingIds?: ReadonlySet<PlantId>,
): ReportPlantVerdict {
  const alreadyOnSite = !!existingIds?.has(taxon.id);
  const key = effVerdictKey(eff, alreadyOnSite);
  let perTaxon = verdictMemo.get(taxon);
  const hit = perTaxon?.get(key);
  if (hit) return hit;
  const out = evaluatePlantVerdictUncached(taxon, eff, alreadyOnSite);
  if (!perTaxon) {
    perTaxon = new Map();
    verdictMemo.set(taxon, perTaxon);
  } else if (perTaxon.size > 64) {
    perTaxon.clear();
  }
  perTaxon.set(key, out);
  return out;
}

function evaluatePlantVerdictUncached(
  taxon: Taxon,
  eff: EffectiveSiteClimate,
  alreadyOnSite: boolean,
): ReportPlantVerdict {
  const reasons: ReportVerdictReason[] = [];
  const notes = new Set<ReportVerdictNote>();
  const annual = isAnnualTaxon(taxon);
  let level: ReportVerdictLevel = 'unknown';
  let judgedClimate = false;

  if (taxon.phases === null) notes.add('stage_unknown');
  if (alreadyOnSite) notes.add('already_on_site');

  // 1. Monthly observed climate range checks — delegated to range.ts slotCheck (one verdict owner:
  //    cold, mild/chill < 18 °C, cool year, annual summer heat >= 18 °C, hot).
  const cl = taxon.climate;
  if (eff.hasClimate && cl) {
    if (cl.cells !== null && cl.cells < 300) notes.add('few_records');

    const hasTempData = eff.tminColdC !== null || eff.tmaxWarmC !== null || eff.tmeanYearC !== null || eff.tmeanWarmC !== null;
    if (hasTempData && (cl.tminCold || cl.tmaxWarm || cl.tmeanYear || cl.tmeanWarm)) {
      const tmeanWarmForSlot = eff.tmeanWarmC ?? eff.tmeanYearC ?? 0;
      const tmeanColdForSlot = eff.tmeanYearC !== null
        ? 2 * eff.tmeanYearC - tmeanWarmForSlot
        : (eff.tmeanColdC ?? 0);
      const syntheticSlot: SitePeriod = {
        period: eff.meta.period,
        scenario: eff.meta.scenario,
        koppen: eff.koppen,
        koppenTemperatureMarginC: 0,
        tminColdC: eff.tminColdC ?? 0,
        tmaxWarmC: eff.tmaxWarmC ?? 0,
        tmeanColdC: tmeanColdForSlot,
        tmeanWarmC: tmeanWarmForSlot,
        precipMm: eff.precipMm ?? 0,
        dryMonths: eff.dryMonths ?? 0,
        aridityIndex: eff.aridityIndex,
      };
      // Build a slot-scoped taxon clone masking any bound whose site metric is null on this synthetic eff
      const scopedClimate = {
        ...cl,
        tminCold: eff.tminColdC !== null ? cl.tminCold : null,
        tmaxWarm: eff.tmaxWarmC !== null ? cl.tmaxWarm : null,
        tmeanYear: (eff.tmeanColdC !== null && eff.tmeanWarmC !== null) || eff.tmeanYearC !== null ? cl.tmeanYear : null,
        tmeanWarm: eff.tmeanWarmC !== null ? cl.tmeanWarm : null,
      };
      const scopedTaxon: Taxon = { ...taxon, climate: scopedClimate };
      if (scopedClimate.tminCold || scopedClimate.tmaxWarm || scopedClimate.tmeanYear || scopedClimate.tmeanWarm) {
        judgedClimate = true;
        const sc = slotCheck(scopedTaxon, syntheticSlot);
        if (sc.coolSeason) {
          notes.add('cool_season');
          reasons.push({
            code: 'heat_annual_cool_season',
            severity: 'note',
            detail: `Summer max ${eff.tmaxWarmC}°C above ${cl.tmaxWarm?.high ?? '?'}°C — grow in cool season`,
          });
        }
        for (const side of sc.sides) {
          const isBeyond = sc.beyond.includes(side);
          const sev: ReportVerdictLevel = isBeyond ? 'at_risk' : 'check';
          level = elevate(level, sev);
          if (side === 'cold') {
            reasons.push({ code: isBeyond ? 'cold_monthly' : 'cold_monthly_edge', severity: sev, detail: `Winter min ${eff.tminColdC}°C ${isBeyond ? 'below recorded' : 'near cold edge'} ${cl.tminCold?.low ?? '?'}°C` });
          } else if (side === 'mild') {
            reasons.push({ code: isBeyond ? 'mild_winter' : 'mild_winter_edge', severity: sev, detail: `Winter min ${eff.tminColdC}°C ${isBeyond ? 'too mild for winter chill' : 'near mild-winter edge'} (recorded up to ${cl.tminCold?.high ?? '?'}°C)` });
          } else if (side === 'cool') {
            reasons.push({ code: isBeyond ? 'cool_year' : 'cool_year_edge', severity: sev, detail: `Annual mean ${eff.tmeanYearC ?? ((tmeanColdForSlot + tmeanWarmForSlot) / 2)}°C ${isBeyond ? 'below recorded' : 'near cool edge'} ${cl.tmeanYear?.low ?? '?'}°C` });
          } else if (side === 'summer') {
            reasons.push({ code: isBeyond ? 'cool_summer' : 'cool_summer_edge', severity: sev, detail: `Warmest-month mean ${eff.tmeanWarmC}°C ${isBeyond ? 'below recorded' : 'near cool-summer edge'} ${cl.tmeanWarm?.low ?? '?'}°C` });
          } else if (side === 'hot') {
            reasons.push({ code: isBeyond ? 'heat_monthly' : 'heat_monthly_edge', severity: sev, detail: `Summer max ${eff.tmaxWarmC}°C ${isBeyond ? 'above recorded' : 'near heat edge'} ${cl.tmaxWarm?.high ?? '?'}°C` });
          }
        }
      }
    }

    // 1b. Approved Water-Verdict Rule (owner 2026-11-25, amends 2026-11-11 "aridity is a mark only"):
    //     - Today/what-if rain-fed or occasional & drier (precip < low, aridity < low, or dry_months > high) -> check ("needs watering"), NEVER at_risk
    //     - Regular watering -> note only
    //     - Future SSP horizons (2050s/2080s) drying -> note only (walk-through 2 N3)
    //     - Wetter than range (precip > high) -> note, elevated to check only for drainage-sensitive / high-drought xerophytes (NEVER at_risk)
    const drierPrecip = eff.precipMm !== null && cl.precip?.low != null && eff.precipMm < cl.precip.low;
    const drierAridity = eff.aridityIndex !== null && cl.aridity?.low != null && eff.aridityIndex < cl.aridity.low;
    const drierMonths = !isAnnualTaxon(taxon) && eff.dryMonths !== null && cl.dryMonths?.high != null && eff.dryMonths > cl.dryMonths.high;
    if (drierPrecip || drierAridity || drierMonths) {
      const dryDetail = drierPrecip
        ? `Site rainfall ${eff.precipMm} mm below recorded ${cl.precip?.low} mm — needs watering`
        : drierMonths
          ? `Site dry season (${eff.dryMonths} mo) longer than recorded (${cl.dryMonths?.high} mo) — needs watering`
          : `Site aridity (${eff.aridityIndex}) drier than recorded (${cl.aridity?.low}) — needs watering`;
      if (eff.meta.kind === 'ssp') {
        notes.add('may_need_summer_water');
        reasons.push({ code: 'water_future_dry', severity: 'note', detail: dryDetail });
      } else if (eff.watering === 'all-year') {
        reasons.push({ code: 'water_irrigated', severity: 'note', detail: `${dryDetail} (covered by regular watering)` });
      } else {
        level = elevate(level, 'check');
        reasons.push({ code: 'water_needs_irrigation', severity: 'check', detail: dryDetail });
      }
    }

    const wetterPrecip = eff.precipMm !== null && cl.precip?.high != null && eff.precipMm > cl.precip.high;
    if (wetterPrecip) {
      const droughtTolLow = (taxon.traits.drought_tolerance ?? '').toLowerCase();
      const drainageSensitive =
        (taxon.traits.well_drained === true && (eff.drainage === 'wet' || eff.drainage === 'clay' || (eff.clayPct !== null && eff.clayPct >= 35)))
        || droughtTolLow === 'high';
      const wetDetail = `Site rainfall ${eff.precipMm} mm above recorded ${cl.precip?.high} mm — needs sharp drainage`;
      if (drainageSensitive) {
        level = elevate(level, 'check');
        reasons.push({ code: 'water_wet_drainage', severity: 'check', detail: wetDetail });
      } else {
        reasons.push({ code: 'water_wetter_note', severity: 'note', detail: wetDetail });
      }
    }
  }

  // 2. Apples-to-apples plant_climate_extremes (1-in-10 freeze & heat)
  const ext = taxon.extremes;
  if (eff.hasClimate && ext) {
    const tminStat = ext.tminExtreme;
    const tmaxStat = ext.tmaxExtreme;
    if (tminStat?.weak || tmaxStat?.weak) notes.add('few_records');

    const coldLim = tminStat?.low ?? ext.coldTailC;
    if (!annual && coldLim != null && eff.freeze10C !== null) {
      judgedClimate = true;
      const coldDiff = cents(coldLim - eff.freeze10C);
      if (coldDiff > EDGE_MARGIN_C * 100) {
        level = elevate(level, 'at_risk');
        reasons.push({ code: 'extreme_freeze', severity: 'at_risk', detail: `1-in-10 freeze ${eff.freeze10C}°C below observed extreme ${coldLim}°C` });
      } else if (coldDiff > 0) {
        level = elevate(level, 'check');
        reasons.push({ code: 'extreme_freeze_edge', severity: 'check', detail: `1-in-10 freeze ${eff.freeze10C}°C near observed extreme ${coldLim}°C` });
      }
    }

    const heatLim = tmaxStat?.high ?? ext.heatDomeC;
    if (heatLim != null && eff.heat10C !== null) {
      judgedClimate = true;
      const heatDiff = cents(eff.heat10C - heatLim);
      if (heatDiff > EDGE_MARGIN_C * 100) {
        if (annual) {
          notes.add('cool_season');
        } else {
          level = elevate(level, 'at_risk');
          reasons.push({ code: 'extreme_heat', severity: 'at_risk', detail: `1-in-10 heat ${eff.heat10C}°C above observed extreme ${heatLim}°C` });
        }
      } else if (heatDiff > 0) {
        if (annual) {
          notes.add('cool_season');
        } else {
          level = elevate(level, 'check');
          reasons.push({ code: 'extreme_heat_edge', severity: 'check', detail: `1-in-10 heat ${eff.heat10C}°C near observed extreme ${heatLim}°C` });
        }
      }
    }
  }

  if (judgedClimate && level === 'unknown') level = 'fits';

  // 3. Topsoil pH + Subsoil pH Trap (subsoil ONLY when root_depth_min_cm >= 45 or taproot_persistent)
  const ph = taxon.traits.soil_ph;
  const phOutside = (val: number): boolean => isSoilPhOutside(ph, val);
  let subsoilPhTrap = false;
  if (ph && eff.soilPh !== null && phOutside(eff.soilPh)) {
    level = elevateSite(level, 'check');
    reasons.push({ code: 'topsoil_ph', severity: 'check', detail: `Topsoil pH ${eff.soilPh} outside recorded ${ph.min ?? '?'}–${ph.max ?? '?'}` });
  }
  const isDeepRooted = (taxon.traits.root_depth_min_cm !== null && taxon.traits.root_depth_min_cm >= 45)
    || taxon.traits.taproot_persistent === true;
  if (ph && isDeepRooted && eff.subsoilPh !== null && phOutside(eff.subsoilPh)) {
    subsoilPhTrap = true;
    notes.add('subsoil_ph_trap');
    level = elevateSite(level, 'check');
    reasons.push({ code: 'subsoil_ph_trap', severity: 'check', detail: `Deep roots reach subsoil pH ${eff.subsoilPh} (outside ${ph.min ?? '?'}–${ph.max ?? '?'})` });
  }

  // 4. Water, drought & drainage (heavy clay = site-prep note only; waterlogged = check)
  const droughtTol = (taxon.traits.drought_tolerance ?? '').toLowerCase();
  const moistureUse = (taxon.traits.moisture_use ?? '').toLowerCase();
  const droughtAdapted = droughtTol === 'high' || moistureUse === 'low';
  const dryDeficit = eff.tankDays !== null && eff.cddDays !== null && eff.cddDays > eff.tankDays;
  if (eff.watering !== 'all-year' && dryDeficit) {
    if (!droughtAdapted) {
      if (eff.meta.kind === 'ssp') {
        notes.add('may_need_summer_water');
        reasons.push({ code: 'summer_water_est', severity: 'note', detail: `Dry spell (~${eff.cddDays} d) exceeds soil tank (~${eff.tankDays} d)` });
      } else if (taxon.traits.drought_tolerance === null && taxon.traits.moisture_use === null) {
        notes.add('may_need_summer_water');
        reasons.push({ code: 'summer_water_est', severity: 'note', detail: 'May need summer water (water traits unrecorded)' });
      } else {
        level = elevateSite(level, 'check');
        reasons.push({ code: 'dry_spell_water', severity: 'check', detail: `Dry spell (~${eff.cddDays} d) exceeds soil tank (~${eff.tankDays} d)` });
      }
    }
  }
  if (eff.drainage === 'wet' && taxon.traits.well_drained === true) {
    level = elevateSite(level, 'check');
    reasons.push({ code: 'waterlogged', severity: 'check', detail: 'Requires well-drained soil; site stays waterlogged' });
  }
  if ((eff.drainage === 'clay' || (eff.clayPct !== null && eff.clayPct >= 35)) && taxon.traits.well_drained === true) {
    notes.add('heavy_clay_prep');
    reasons.push({
      code: 'heavy_clay_prep',
      severity: 'note',
      detail: eff.clayPct !== null && eff.clayPct >= 35
        ? `Heavy clay (${eff.clayPct}%) — plant on mound or amend drainage`
        : 'Heavy clay drainage — plant on mound or amend drainage',
    });
  }

  // 5. Wind (UK records tolerates_wind vs windbreak function)
  if (eff.wind === 'windy' || eff.wind === 'sea') {
    const isWindbreak = (taxon.functions ?? []).some((f) => f.function === 'windbreak');
    if (taxon.windTolerant === false && !isWindbreak) {
      level = elevateSite(level, 'check');
      reasons.push({ code: 'wind_sensitive', severity: 'check', detail: 'Recorded as wind-sensitive (UK records)' });
    }
  }

  // 5b. Site light check (mockup-v73.html L2129-2136)
  const prefLight = taxon.light.preferred ?? taxon.light.sunniest ?? taxon.stratum?.value ?? null;
  const sunOnly = prefLight === 'emergent' && (taxon.light.shadiest == null || taxon.light.shadiest === 'emergent');
  if (eff.siteLight === 'shade' && (prefLight === 'emergent' || prefLight === 'high' || (taxon.traits.sun && !taxon.traits.full_shade && !taxon.traits.semi_shade))) {
    level = elevateSite(level, 'check');
    reasons.push({ code: 'site_light', severity: 'check', detail: 'Prefers sunnier exposure (site light: shady)' });
  } else if (eff.siteLight === 'part_shade' && (sunOnly || (taxon.traits.sun && !taxon.traits.semi_shade && !taxon.traits.full_shade))) {
    level = elevateSite(level, 'check');
    reasons.push({ code: 'site_light', severity: 'check', detail: 'Prefers full sun (site light: part shade)' });
  }

  // 5c. Stony soil trap note (mockup-v73.html L2119-2121)
  if (eff.stonesPct !== null && eff.stonesPct >= 25 && isDeepRooted) {
    reasons.push({ code: 'stony_soil', severity: 'note', detail: `Stony soil (${Math.round(eff.stonesPct)}% rock) may restrict deep roots` });
  }

  // 6. Room height (note only, never blocks; climbers are trained to their support/trellis)
  if (eff.roomLimitM !== null && sizeClassOf(taxon) !== 'climber' && taxon.traits.height_m?.max != null && taxon.traits.height_m.max > eff.roomLimitM) {
    notes.add('room_tall');
    reasons.push({ code: 'room_tall', severity: 'note', detail: `Grows to ${taxon.traits.height_m.max} m — prune to fit ${eff.roomLimitM} m room` });
  }

  const tox = toxicityStatusOf(taxon);
  const frostPref = preferredFrostC(taxon.frost);

  return {
    id: taxon.id,
    level,
    reasons,
    notes: [...notes],
    subsoilPhTrap,
    toxicityStatus: tox.status,
    toxicityLevel: tox.level,
    preferredFrostC: frostPref?.valueC ?? null,
    stageLabel: taxon.phases ? taxon.phases.start : 'stage_unknown',
    alreadyOnSite,
  };
}

// ---- Site-Scoped Growing Year (reuses bloom.ts holdsPlace semantics; 0 fabricated months, 0 blind +6 flip) ----

export interface ScopedPlace {
  lat: number | null;
  country: string | null;
  zone: ClimateZone | null;
}

export function holdsLayerPlace(v: Pick<LayerValue, 'climate' | 'scope'>, at: ScopedPlace, anyLat = false): boolean {
  if (v.climate !== null && at.zone !== null && v.climate !== at.zone) return false;
  const s = v.scope;
  if (!s) return true;
  if (s.climate && at.zone !== null && s.climate !== at.zone) return false;
  if (anyLat && at.lat === null) return !!(s.hemisphere || s.latitude);
  if (s.country && s.country.toUpperCase() !== (at.country ?? '').toUpperCase()) return false;
  if (s.hemisphere) {
    if (at.lat === null) return false;
    if ((s.hemisphere === 'S') !== (at.lat < 0)) return false;
  }
  if (s.latitude) {
    if (at.lat === null) return false;
    let [a, b] = s.latitude.split('..').map(Number);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
    if (s.hemisphere === 'S' && a >= 0 && b >= 0) [a, b] = [-b, -a];
    if (at.lat < Math.min(a, b) || at.lat > Math.max(a, b)) return false;
  }
  return true;
}

export interface PlantGrowingYearTrack {
  id: PlantId;
  sowing: Month[];
  bloom: Month[];
  fruiting: Month[];
  estimate: boolean;
  hasAny: boolean;
  winterCrop: boolean;
}

export interface GrowingYearReport {
  tracks: Map<PlantId, PlantGrowingYearTrack>;
  activeMonths: Month[];
  unknownCount: number;
  winterActiveCount: number;
}

const NH_AUTUMN_WINTER: ReadonlySet<Month> = new Set(['Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb']);
const SH_AUTUMN_WINTER: ReadonlySet<Month> = new Set(['Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug']);

/**
 * Winter / cool-season crop detection:
 * - active_growth_period includes 'Winter' or 'Year Round' (explicitly NOT warm-season 'Fall' alone!)
 * - OR scoped autumn/winter sowing months
 * - OR annual soil-feeder (cover crop / green manure)
 */
export function isWinterCrop(
  taxon: Taxon,
  scopedSowing: readonly Month[],
  hemisphere: 'N' | 'S',
): boolean {
  if (taxon.traits.frost_tender === true) return false;
  const agp = (taxon.traits.active_growth_period ?? '').toLowerCase();
  if (agp.includes('winter') || agp.includes('year round')) return true;
  const awSet = hemisphere === 'S' ? SH_AUTUMN_WINTER : NH_AUTUMN_WINTER;
  if (scopedSowing.some((m) => awSet.has(m))) return true;
  if (isAnnualTaxon(taxon) && jobsOf(taxon).includes('feeds_soil')) return true;
  return false;
}

export function computeGrowingYear(
  taxa: readonly Taxon[],
  layerValuesByPlant: ReadonlyMap<PlantId, readonly LayerValue[]> | undefined,
  place: ScopedPlace,
  hemisphere: 'N' | 'S',
): GrowingYearReport {
  const tracks = new Map<PlantId, PlantGrowingYearTrack>();
  const activeSet = new Set<Month>();
  let unknownCount = 0;
  let winterActiveCount = 0;

  for (const t of taxa) {
    const raw = layerValuesByPlant?.get(t.id) ?? [];
    const scoped = raw.filter((lv) => lv.months?.length && holdsLayerPlace(lv, place));
    const sowSet = new Set<Month>();
    const bloomSet = new Set<Month>();
    const fruitSet = new Set<Month>();
    let estimate = false;

    for (const lv of scoped) {
      if (lv.kind !== 'recorded') estimate = true;
      for (const m of lv.months ?? []) {
        if (lv.field === 'sowing_months') sowSet.add(m);
        else if (lv.field === 'bloom_months') bloomSet.add(m);
        else if (lv.field === 'ripening_or_fruit_seen_months') fruitSet.add(m);
      }
    }

    const sowing = MONTHS.filter((m) => sowSet.has(m));
    const bloom = MONTHS.filter((m) => bloomSet.has(m));
    const fruiting = MONTHS.filter((m) => fruitSet.has(m));
    const hasAny = sowing.length > 0 || bloom.length > 0 || fruiting.length > 0;
    if (!hasAny) unknownCount++;

    for (const m of [...sowing, ...bloom, ...fruiting]) activeSet.add(m);
    const winterCrop = isWinterCrop(t, sowing, hemisphere);
    if (winterCrop) winterActiveCount++;

    tracks.set(t.id, { id: t.id, sowing, bloom, fruiting, estimate, hasAny, winterCrop });
  }

  return {
    tracks,
    activeMonths: MONTHS.filter((m) => activeSet.has(m)),
    unknownCount,
    winterActiveCount,
  };
}

// ---- Honest Crown-Area Budget ----

export interface CrownBudget {
  plotM2: number;
  netPlotM2: number;
  totalCrownM2: number;
  budgetPct: number;
  overBudget: boolean;
  measuredCount: number;
  unrecordedWidthCount: number;
}

export function crownAreaM2(taxon: Taxon): number | null {
  const w = taxon.traits.width_max_m;
  if (w === null || !Number.isFinite(w) || w <= 0) return null;
  const r = w / 2;
  const area = Math.PI * r * r;
  // Climbers/vines grow vertically on a tree or trellis rather than occupying a flat horizontal circle of their vine length.
  return sizeClassOf(taxon) === 'climber' ? Math.min(area, 2.5) : area;
}

export function isSoilPhOutside(
  ph: { min: number | null; max: number | null } | null | undefined,
  sitePh: number,
): boolean {
  return Boolean(
    ph && ((ph.min !== null && cents(ph.min - sitePh) > 30) || (ph.max !== null && cents(sitePh - ph.max) > 30)),
  );
}

export interface CrownBudgetOptions {
  qtyById?: Readonly<Record<string, number>>;
  pathPct?: number;
}

export function computeCrownBudget(
  taxa: readonly Taxon[],
  plotM2: number,
  options?: CrownBudgetOptions,
): CrownBudget {
  const safePlot = Math.max(1, Math.round(Number.isFinite(plotM2) ? plotM2 : 150));
  const rawPathPct = options?.pathPct;
  const safePathPct = typeof rawPathPct === 'number' && Number.isFinite(rawPathPct)
    ? Math.max(0, Math.min(50, Math.round(rawPathPct)))
    : 20;
  const netPlotM2 = Math.max(1, Math.round(safePlot * (1 - safePathPct / 100)));
  const qtyById = options?.qtyById;
  let total = 0;
  let measuredCount = 0;
  let unrecordedWidthCount = 0;
  for (const t of taxa) {
    const a = crownAreaM2(t);
    if (a === null) unrecordedWidthCount++;
    else {
      const rawQty = qtyById?.[t.id];
      const qty = typeof rawQty === 'number' && Number.isFinite(rawQty) && rawQty >= 1 ? Math.round(rawQty) : 1;
      total += a * qty;
      measuredCount++;
    }
  }
  const totalCrownM2 = round1(total);
  const budgetPct = Math.round((total / netPlotM2) * 100);
  return {
    plotM2: safePlot,
    netPlotM2,
    totalCrownM2,
    budgetPct,
    overBudget: budgetPct > 100,
    measuredCount,
    unrecordedWidthCount,
  };
}

// ---- Habit / Size Class & Like-for-Like Swap Engine ----

export type SizeClass = 'tree' | 'shrub' | 'climber' | 'herb' | 'groundcover';

export function sizeClassOf(taxon: Taxon): SizeClass {
  const h = (taxon.traits.habit ?? '').toLowerCase();
  if (h.includes('tree')) return 'tree';
  if (h.includes('shrub') || h.includes('subshrub')) return 'shrub';
  if (h.includes('vine') || h.includes('climb') || h.includes('liana')) return 'climber';
  const maxH = taxon.traits.height_m?.max ?? null;
  if (jobsOf(taxon).includes('ground') && maxH !== null && maxH <= 0.6) return 'groundcover';
  return 'herb';
}

const TRAILING_GROUND_GENERA = new Set(['Ipomoea', 'Cucurbita', 'Citrullus', 'Cucumis']);

/** True for structural perennial climbing vines (excludes trailing ground crops and annual beans like Tepary bean). */
export function isStructuralVine(taxon: Taxon): boolean {
  if (sizeClassOf(taxon) !== 'climber') return false;
  if (TRAILING_GROUND_GENERA.has(taxon.genus)) return false;
  if (isAnnualTaxon(taxon)) return false;
  return true;
}

/** Returns the canopy tree a vine can climb in the guild (excludes palms and trees < 2 m), or null when it needs a trellis. */
export function vineSupportTree(taxon: Taxon, guild: readonly Taxon[]): Taxon | null {
  if (!isStructuralVine(taxon)) return null;
  return guild.find((t) =>
    t.id !== taxon.id
    && sizeClassOf(t) === 'tree'
    && (t.family ?? '').toLowerCase() !== 'arecaceae'
    && (t.traits.height_m?.max ?? 0) >= 2,
  ) ?? null;
}

// ---- Interactions Matcher ----

export interface PalettePairInteraction {
  a: PlantId;
  b: PlantId;
  interaction: Interaction;
  positive: boolean;
}

export function matchPaletteInteractions(
  taxa: readonly Taxon[],
  interactions: readonly Interaction[],
): PalettePairInteraction[] {
  if (taxa.length < 2 || interactions.length === 0) return [];
  const byKey = new Map<string, number[]>();
  const add = (k: string, idx: number) => {
    const arr = byKey.get(k);
    if (arr) arr.push(idx);
    else byKey.set(k, [idx]);
  };
  for (let i = 0; i < taxa.length; i++) {
    const t = taxa[i];
    add(`species:${t.canonical_name}`, i);
    if (t.genus) add(`genus:${t.genus}`, i);
    if (t.family) add(`family:${t.family}`, i);
  }
  const out: PalettePairInteraction[] = [];
  const seen = new Set<string>();
  for (const inter of interactions) {
    const subIdx = byKey.get(`${inter.subject.rank}:${inter.subject.name}`);
    if (!subIdx) continue;
    const objIdx = byKey.get(`${inter.object.rank}:${inter.object.name}`);
    if (!objIdx) continue;
    const positive = inter.type === 'intercropped_yield_gain' || inter.type === 'allelopathy_tolerant';
    for (const si of subIdx) {
      for (const oi of objIdx) {
        if (si === oi) continue;
        const i = si < oi ? si : oi;
        const j = si < oi ? oi : si;
        const ta = taxa[i];
        const tb = taxa[j];
        const key = `${ta.id}|${tb.id}|${inter.type}|${inter.agent ?? ''}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ a: ta.id, b: tb.id, interaction: inter, positive });
      }
    }
  }
  return out;
}

// ---- Full Palette Report (Single Source of Truth) ----

export interface JobStat {
  job: JobId;
  members: PlantId[];
  total: number;
  status: 'missing' | 'no_backup' | 'backed_up';
}

export interface ScenarioBreakStat {
  id: ReportHorizonId;
  short: string;
  label: string;
  fitsCount: number;
  brokenCount: number;
}

export interface RobustnessReport {
  strongPillars: number;
  redundancyOk: boolean;
  familyDiversityOk: boolean;
  shockSurvivalOk: boolean;
  seasonalityOk: boolean;
  familyCount: number;
  unknownFamilyCount: number;
  familiesSorted: readonly [string, number][];
  monocultureWarn: boolean;
  survivesAllCore: number;
  unknownCoreCount: number;
  coreScenarioBreaks: ScenarioBreakStat[];
  allScenarioBreaks: ScenarioBreakStat[];
  worstScenario: ScenarioBreakStat | null;
}

export interface PaletteReportInput {
  taxa: readonly Taxon[];
  lookup: SiteLookup | null;
  climateZone: ClimateZone | null;
  horizon?: ReportHorizonId;
  overrides?: ReportSiteOverrides;
  interactions?: readonly Interaction[];
  layerValuesByPlant?: ReadonlyMap<PlantId, readonly LayerValue[]>;
  existingIds?: ReadonlySet<PlantId>;
  plantsPerJob?: number;
  qtyById?: Readonly<Record<string, number>>;
  pathPct?: number;
}

export interface PaletteReport {
  horizon: ReportHorizonId;
  eff: EffectiveSiteClimate;
  effToday: EffectiveSiteClimate;
  eff2050: EffectiveSiteClimate;
  taxa: readonly Taxon[];
  nurseryList: readonly Taxon[];
  verdicts: Map<PlantId, ReportPlantVerdict>;
  verdicts2050: Map<PlantId, ReportPlantVerdict>;
  counts: { total: number; fits: number; check: number; atRisk: number; unknown: number };
  jobStats: JobStat[];
  coveredJobs: number;
  missingJobs: JobId[];
  noBackupJobs: JobId[];
  interactions: PalettePairInteraction[];
  goodPairings: PalettePairInteraction[];
  conflicts: PalettePairInteraction[];
  robustness: RobustnessReport;
  growingYear: GrowingYearReport;
  crownBudget: CrownBudget;
  subsoilTrapCount: number;
}

export function computeReport(input: PaletteReportInput): PaletteReport {
  const horizon: ReportHorizonId = input.horizon ?? 'today';
  const overrides = input.overrides ?? {};
  const existingIds = input.existingIds ?? new Set<PlantId>();
  const targetPerJob = Math.max(1, input.plantsPerJob ?? 2);

  const effToday = resolveEffectiveSite(input.lookup, 'today', overrides);
  const eff2050 = resolveEffectiveSite(input.lookup, 'y2050', overrides);
  const eff = horizon === 'today' ? effToday : horizon === 'y2050' ? eff2050 : resolveEffectiveSite(input.lookup, horizon, overrides);

  const verdicts = new Map<PlantId, ReportPlantVerdict>();
  const verdicts2050 = new Map<PlantId, ReportPlantVerdict>();
  let fits = 0, check = 0, atRisk = 0, unknown = 0, subsoilTrapCount = 0;

  for (const t of input.taxa) {
    const v = evaluatePlantVerdict(t, eff, existingIds);
    verdicts.set(t.id, v);
    verdicts2050.set(t.id, horizon === 'y2050' ? v : evaluatePlantVerdict(t, eff2050, existingIds));
    if (v.level === 'fits') fits++;
    else if (v.level === 'check') check++;
    else if (v.level === 'at_risk') atRisk++;
    else unknown++;
    if (v.subsoilPhTrap) subsoilTrapCount++;
  }

  // Jobs redundancy (all 6 canonical jobs)
  const jobStats: JobStat[] = jobIds.map((job) => {
    const members = input.taxa.filter((t) => jobsOf(t).includes(job)).map((t) => t.id);
    const total = members.length;
    const status: JobStat['status'] = total === 0 ? 'missing' : total < targetPerJob ? 'no_backup' : 'backed_up';
    return { job, members, total, status };
  });
  const missingJobs = jobStats.filter((j) => j.status === 'missing').map((j) => j.job);
  const noBackupJobs = jobStats.filter((j) => j.status === 'no_backup').map((j) => j.job);
  const coveredJobs = jobIds.length - missingJobs.length;

  // Family diversity (exclude NULL families from monoculture/familyCount; count them separately)
  const famCounts = new Map<string, number>();
  let unknownFamilyCount = 0;
  for (const t of input.taxa) {
    if (!t.family) {
      unknownFamilyCount++;
      continue;
    }
    famCounts.set(t.family, (famCounts.get(t.family) ?? 0) + 1);
  }
  const familiesSorted = [...famCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const knownFamilyPlants = input.taxa.length - unknownFamilyCount;
  const topFamilyCount = familiesSorted[0]?.[1] ?? 0;
  const monocultureWarn = knownFamilyPlants >= 4 && topFamilyCount / knownFamilyPlants >= 0.4;

  // All 10 scenario breaks + 5 core shock survival (unknown verdicts are tracked separately, never counted as survivors)
  const perPlantCoreBroken = new Map<PlantId, boolean>();
  const perPlantCoreUnknown = new Map<PlantId, boolean>();
  const allScenarioBreaks: ScenarioBreakStat[] = REPORT_SCENARIOS.map((sc) => {
    const scEff = sc.id === horizon ? eff : sc.id === 'today' ? effToday : sc.id === 'y2050' ? eff2050 : resolveEffectiveSite(input.lookup, sc.id, overrides);
    let brokenCount = 0;
    let fitsCount = 0;
    const isCore = CORE_SHOCK_HORIZONS.includes(sc.id);
    for (const t of input.taxa) {
      const sv = sc.id === horizon ? verdicts.get(t.id)! : evaluatePlantVerdict(t, scEff, existingIds);
      if (sv.level === 'unknown') {
        if (isCore) perPlantCoreUnknown.set(t.id, true);
      } else {
        const climateBroken = sv.reasons.some(
          (r) => (r.severity === 'check' || r.severity === 'at_risk') && CLIMATE_BREAK_CODES.has(r.code),
        );
        if (climateBroken) {
          brokenCount++;
          if (isCore) perPlantCoreBroken.set(t.id, true);
        } else {
          fitsCount++;
        }
      }
    }
    return { id: sc.id, short: sc.short, label: sc.label, fitsCount, brokenCount };
  });

  const coreScenarioBreaks = allScenarioBreaks.filter((s) => CORE_SHOCK_HORIZONS.includes(s.id));
  const survivesAllCore = input.taxa.filter((t) => !perPlantCoreBroken.get(t.id) && !perPlantCoreUnknown.get(t.id)).length;
  const unknownCoreCount = input.taxa.filter((t) => !perPlantCoreBroken.get(t.id) && perPlantCoreUnknown.get(t.id)).length;
  const worstScenario = [...coreScenarioBreaks].sort((a, b) => b.brokenCount - a.brokenCount)[0] ?? null;

  // Growing Year (real site-scoped LayerValues; 0 fabricated months)
  const growingYear = computeGrowingYear(
    input.taxa,
    input.layerValuesByPlant,
    { lat: eff.lat, country: eff.country, zone: input.climateZone },
    eff.hemisphere,
  );

  const redundancyOk = missingJobs.length === 0 && noBackupJobs.length === 0;
  const familyDiversityOk = !monocultureWarn && knownFamilyPlants > 0;
  const shockSurvivalOk = input.taxa.length > 0 && survivesAllCore === input.taxa.length;
  const seasonalityOk = growingYear.activeMonths.length >= 6;
  const strongPillars = [redundancyOk, familyDiversityOk, shockSurvivalOk, seasonalityOk].filter(Boolean).length;

  const matchedInteractions = matchPaletteInteractions(input.taxa, input.interactions ?? []);
  const goodPairings = matchedInteractions.filter((x) => x.positive);
  const conflicts = matchedInteractions.filter((x) => !x.positive);

  return {
    horizon,
    eff,
    effToday,
    eff2050,
    taxa: input.taxa,
    nurseryList: input.taxa.filter((t) => !existingIds.has(t.id)),
    verdicts,
    verdicts2050,
    counts: { total: input.taxa.length, fits, check, atRisk, unknown },
    jobStats,
    coveredJobs,
    missingJobs,
    noBackupJobs,
    interactions: matchedInteractions,
    goodPairings,
    conflicts,
    robustness: {
      strongPillars,
      redundancyOk,
      familyDiversityOk,
      shockSurvivalOk,
      seasonalityOk,
      familyCount: famCounts.size,
      unknownFamilyCount,
      familiesSorted,
      monocultureWarn,
      survivesAllCore,
      unknownCoreCount,
      coreScenarioBreaks,
      allScenarioBreaks,
      worstScenario: worstScenario && worstScenario.brokenCount > 0 ? worstScenario : null,
    },
    growingYear,
    crownBudget: computeCrownBudget(input.taxa, eff.plotM2, { qtyById: input.qtyById, pathPct: input.pathPct }),
    subsoilTrapCount,
  };
}
