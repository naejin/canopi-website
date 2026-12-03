// Pure display & formatting helpers for North Star Plant Palette Studio.
// L4 compliant: imports only from lib/palette/index.ts. Zero raw hex colours; zero PFAF strings.
import type {
  EffectiveSiteClimate,
  FrostFact,
  JobId,
  PaletteReport,
  Phase,
  ReportHorizonId,
  ReportVerdictLevel,
  ReportVerdictReason,
  Stratum,
  Taxon,
} from '../../../../lib/palette/index.ts';
import { jobsOf, toxicityStatusOf } from '../../../../lib/palette/index.ts';
import { formatNumber } from '../../format.ts';
import { nameOf, pageLang, T } from '../../strings.ts';

const PFAF_RE = /pfaf|plants for a future/i;

export function sanitizeSourceLabel(id: string | null | undefined, label?: string | null): string {
  const lowId = (id ?? '').toLowerCase();
  if (lowId === 'llm-knowledge' || lowId === 'curated' || lowId === 'canopi' || lowId === 'canopi-curator') {
    return T('ns.dossier.sourceCurated');
  }
  const raw = (label ?? id ?? '').trim();
  if (!raw) return T('ns.sourceRef');
  if (lowId === 'pfaf' || PFAF_RE.test(raw)) return T('ns.sourceRef');
  if (/curator knowledge/i.test(raw)) return T('ns.dossier.sourceCurated');
  return raw;
}

export function frostSourceLabel(kind: FrostFact['kind'], rawSource?: string): string {
  if (kind === 'ktmpr') return T('ns.dossier.frostDormant');
  if (kind === 'ktmp') return T('ns.dossier.frostActive');
  if (kind === 'class') return T('ns.dossier.frostClass');
  return sanitizeSourceLabel(rawSource, rawSource);
}

export function traitFieldLabel(field: string): string {
  switch (field) {
    case 'sun_exposure_sunniest': return T('ns.field.sunSunniest');
    case 'sun_exposure_shadiest': return T('ns.field.sunShadiest');
    case 'sun_exposure_preferred': return T('ns.field.sunPreferred');
    case 'habit': return T('ns.field.habit');
    case 'frost_tender': return T('ns.field.frostTender');
    case 'height_min_m':
    case 'height_max_m': return T('ns.field.height');
    case 'width_max_m': return T('ns.field.width');
    case 'soil_ph_min':
    case 'soil_ph_max': return T('ns.field.soilPh');
    case 'drought_tolerance':
    case 'moisture_use':
    case 'well_drained': return T('ns.field.water');
    case 'toxicity': return T('ns.field.toxicity');
    default: return T('ns.field.other');
  }
}

export type LightKey = 'full_sun' | 'mostly_sun' | 'part_shade' | 'shade' | 'unknown';
export const SUN_ORDER: readonly LightKey[] = ['full_sun', 'mostly_sun', 'part_shade', 'shade'];

function stratumToLightKey(s: Stratum | null | undefined): LightKey {
  if (s === 'emergent') return 'full_sun';
  if (s === 'high') return 'mostly_sun';
  if (s === 'medium') return 'part_shade';
  if (s === 'low') return 'shade';
  return 'unknown';
}

export function plantLightKey(t: Taxon): LightKey {
  const pref = t.light.preferred ?? t.light.sunniest ?? t.stratum?.value ?? null;
  if (pref) return stratumToLightKey(pref);
  if (t.traits.sun) return 'full_sun';
  if (t.traits.semi_shade) return 'part_shade';
  if (t.traits.full_shade) return 'shade';
  return 'unknown';
}

/**
 * Ecological niche light stratum for A5 Sun × Succession Matrix.
 * Places each plant by its ecological guild stratum (`placements.stratum` → `plants.default_stratum`),
 * falling back to physiological light preference only when stratum is unrecorded.
 */
export function plantNicheLightKey(t: Taxon): LightKey {
  if (t.stratum?.value) return stratumToLightKey(t.stratum.value);
  return plantLightKey(t);
}

/** True when a plant occupies a shaded ecological niche but physiologically prefers full/mostly sun. */
export function prefersFullSunNote(t: Taxon, niche: LightKey): boolean {
  if (niche !== 'part_shade' && niche !== 'shade') return false;
  return t.light.preferred === 'emergent' || t.light.preferred === 'high';
}

export function lightKeyLabel(k: LightKey): string {
  switch (k) {
    case 'full_sun': return T('ns.stratum.emergent');
    case 'mostly_sun': return T('ns.stratum.high');
    case 'part_shade': return T('ns.stratum.medium');
    case 'shade': return T('ns.stratum.low');
    default: return T('ns.unknown');
  }
}

export function plantMatchesSunLevel(t: Taxon, lvl: LightKey): boolean {
  const order: readonly LightKey[] = SUN_ORDER;
  const hi = t.light.sunniest ? stratumToLightKey(t.light.sunniest) : plantLightKey(t);
  const lo = t.light.shadiest ? stratumToLightKey(t.light.shadiest) : hi;
  const iHi = order.indexOf(hi);
  const iLo = order.indexOf(lo);
  const iLvl = order.indexOf(lvl);
  if (iHi < 0 || iLo < 0 || iLvl < 0) return false;
  return iLvl >= Math.min(iHi, iLo) && iLvl <= Math.max(iHi, iLo);
}

export function lightSpanLabel(t: Taxon): string {
  const hi = t.light.sunniest ?? t.light.preferred ?? t.stratum?.value ?? null;
  const lo = t.light.shadiest ?? hi;
  if (hi && lo && hi !== lo) return `${stratumLabel(hi)} – ${stratumLabel(lo)}`;
  if (hi) return stratumLabel(hi);
  if (t.traits.sun && t.traits.full_shade) return `${stratumLabel('emergent')} – ${stratumLabel('low')}`;
  if (t.traits.sun && t.traits.semi_shade) return `${stratumLabel('emergent')} – ${stratumLabel('medium')}`;
  if (t.traits.sun) return stratumLabel('emergent');
  if (t.traits.semi_shade) return stratumLabel('medium');
  if (t.traits.full_shade) return stratumLabel('low');
  return T('ns.unknown');
}

export function scenarioShort(id: ReportHorizonId): string {
  switch (id) {
    case 'today': return T('ns.scen.today.short');
    case 'y2050': return T('ns.scen.y2050.short');
    case 'y2050_ssp126': return T('ns.scen.y2050_ssp126.short');
    case 'y2050_ssp370': return T('ns.scen.y2050_ssp370.short');
    case 'y2050_ssp585': return T('ns.scen.y2050_ssp585.short');
    case 'y2080_ssp245': return T('ns.scen.y2080_ssp245.short');
    case 'y2080_ssp585': return T('ns.scen.y2080_ssp585.short');
    case 'freeze': return T('ns.scen.freeze.short');
    case 'heat': return T('ns.scen.heat.short');
    case 'drought': return T('ns.scen.drought.short');
  }
}

export function scenarioLabel(id: ReportHorizonId): string {
  switch (id) {
    case 'today': return T('ns.scen.today.label');
    case 'y2050': return T('ns.scen.y2050.label');
    case 'y2050_ssp126': return T('ns.scen.y2050_ssp126.label');
    case 'y2050_ssp370': return T('ns.scen.y2050_ssp370.label');
    case 'y2050_ssp585': return T('ns.scen.y2050_ssp585.label');
    case 'y2080_ssp245': return T('ns.scen.y2080_ssp245.label');
    case 'y2080_ssp585': return T('ns.scen.y2080_ssp585.label');
    case 'freeze': return T('ns.scen.freeze.label');
    case 'heat': return T('ns.scen.heat.label');
    case 'drought': return T('ns.scen.drought.label');
  }
}

export function localizedReason(r: ReportVerdictReason, eff: EffectiveSiteClimate, t: Taxon): string {
  const cl = t.climate;
  const ext = t.extremes;
  const ph = t.traits.soil_ph;
  const phRange = ph && (ph.min != null || ph.max != null)
    ? `${ph.min != null ? fmtNum(ph.min, 1) : T('ns.unknown')}–${ph.max != null ? fmtNum(ph.max, 1) : T('ns.unknown')}`
    : T('ns.unknown');
  const dUnit = T('ns.unit.dayShort');
  const mUnit = T('ns.unit.m');
  switch (r.code) {
    case 'cold_monthly': return T('ns.reason.coldMonthly', { site: fmtC(eff.tminColdC), lim: fmtC(cl?.tminCold?.low) });
    case 'cold_monthly_edge': return T('ns.reason.coldMonthlyEdge', { site: fmtC(eff.tminColdC), lim: fmtC(cl?.tminCold?.low) });
    case 'mild_winter': return T('ns.reason.mildWinter', { site: fmtC(eff.tminColdC), lim: fmtC(cl?.tminCold?.high) });
    case 'mild_winter_edge': return T('ns.reason.mildWinterEdge', { site: fmtC(eff.tminColdC), lim: fmtC(cl?.tminCold?.high) });
    case 'heat_annual_cool_season': return T('ns.reason.heatAnnual', { site: fmtC(eff.tmaxWarmC), lim: fmtC(cl?.tmaxWarm?.high) });
    case 'heat_monthly': return T('ns.reason.heatMonthly', { site: fmtC(eff.tmaxWarmC), lim: fmtC(cl?.tmaxWarm?.high) });
    case 'heat_monthly_edge': return T('ns.reason.heatMonthlyEdge', { site: fmtC(eff.tmaxWarmC), lim: fmtC(cl?.tmaxWarm?.high) });
    case 'cool_year': return T('ns.reason.coolYear', { site: fmtC(eff.tmeanYearC), lim: fmtC(cl?.tmeanYear?.low) });
    case 'cool_year_edge': return T('ns.reason.coolYearEdge', { site: fmtC(eff.tmeanYearC), lim: fmtC(cl?.tmeanYear?.low) });
    case 'cool_summer': return T('ns.reason.coolSummer', { site: fmtC(eff.tmeanWarmC), lim: fmtC(cl?.tmeanWarm?.low) });
    case 'cool_summer_edge': return T('ns.reason.coolSummerEdge', { site: fmtC(eff.tmeanWarmC), lim: fmtC(cl?.tmeanWarm?.low) });
    case 'water_needs_irrigation': return T('ns.reason.waterNeedsIrrigation');
    case 'water_irrigated': return T('ns.reason.waterIrrigated');
    case 'water_future_dry': return T('ns.reason.waterFutureDry');
    case 'water_wetter_note': return T('ns.reason.waterWetterNote');
    case 'water_wet_drainage': return T('ns.reason.waterWetDrainage');
    case 'extreme_freeze': return T('ns.reason.extremeFreeze', { site: fmtC(eff.freeze10C), lim: fmtC(ext?.tminExtreme?.low ?? ext?.coldTailC) });
    case 'extreme_freeze_edge': return T('ns.reason.extremeFreezeEdge', { site: fmtC(eff.freeze10C), lim: fmtC(ext?.tminExtreme?.low ?? ext?.coldTailC) });
    case 'extreme_heat': return T('ns.reason.extremeHeat', { site: fmtC(eff.heat10C), lim: fmtC(ext?.tmaxExtreme?.high ?? ext?.heatDomeC) });
    case 'extreme_heat_edge': return T('ns.reason.extremeHeatEdge', { site: fmtC(eff.heat10C), lim: fmtC(ext?.tmaxExtreme?.high ?? ext?.heatDomeC) });
    case 'topsoil_ph': return T('ns.reason.topsoilPh', { site: eff.soilPh != null ? fmtNum(eff.soilPh, 1) : T('ns.unknown'), lim: phRange });
    case 'subsoil_ph_trap': return T('ns.reason.subsoilPh', { site: eff.subsoilPh != null ? fmtNum(eff.subsoilPh, 1) : T('ns.unknown'), lim: phRange });
    case 'summer_water_est': return T('ns.reason.summerWaterEst');
    case 'dry_spell_water': return T('ns.reason.drySpell', {
      cdd: eff.cddDays != null ? `~${Math.round(eff.cddDays)} ${dUnit}` : T('ns.unknown'),
      tank: eff.tankDays != null ? `~${Math.round(eff.tankDays)} ${dUnit}` : T('ns.unknown'),
    });
    case 'waterlogged': return T('ns.reason.waterlogged');
    case 'heavy_clay_prep': return T('ns.reason.heavyClay', {
      clay: eff.clayPct != null ? `${Math.round(eff.clayPct)}%` : T('ns.unknown'),
    });
    case 'wind_sensitive': return T('ns.reason.windSensitive');
    case 'site_light': return T('ns.reason.siteLight', {
      pref: lightKeyLabel(plantLightKey(t)),
      site: lightKeyLabel(eff.siteLight),
    });
    case 'stony_soil': return T('ns.reason.stonySoil', {
      pct: eff.stonesPct != null ? `${Math.round(eff.stonesPct)}%` : T('ns.unknown'),
    });
    case 'room_tall': return T('ns.reason.roomTall', {
      maxH: `${fmtNum(t.traits.height_m?.max, 1)} ${mUnit}`,
      limitH: `${fmtNum(eff.roomLimitM, 1)} ${mUnit}`,
    });
    default: return r.detail;
  }
}

export function habitLabel(raw: string | null | undefined): string {
  const s = (raw ?? '').trim().toLowerCase();
  if (!s) return T('ns.unknown');
  if (s === 'tree' || s.includes('tree')) return T('ns.habit.tree');
  if (s === 'shrub' || s.includes('shrub')) return T('ns.habit.shrub');
  if (s === 'vine' || s.includes('climber') || s.includes('vine') || s.includes('liana')) return T('ns.habit.vine');
  if (s === 'ground' || s.includes('ground') || s.includes('carpet') || s.includes('creeping')) return T('ns.habit.ground');
  if (s === 'herb' || s.includes('herb') || s.includes('perennial') || s.includes('annual') || s.includes('fern') || s.includes('grass') || s.includes('bamboo')) return T('ns.habit.herb');
  return raw!.trim();
}

export function rootSystemLabel(raw: string | null | undefined): string {
  const s = (raw ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (!s) return '';
  if (s.includes('tap')) return T('ns.root.taproot');
  if (s.includes('fibrous')) return T('ns.root.fibrous');
  if (s.includes('rhizom')) return T('ns.root.rhizomatous');
  if (s.includes('stolon')) return T('ns.root.stoloniferous');
  if (s.includes('tuber')) return T('ns.root.tuberous');
  if (s.includes('bulb')) return T('ns.root.bulbous');
  if (s.includes('shallow') || s.includes('surface')) return T('ns.root.shallow');
  if (s.includes('deep')) return T('ns.root.deep');
  if (s.includes('heart')) return T('ns.root.heart');
  return raw!.trim();
}

export function taxCommonName(t: Taxon): string {
  return nameOf(t);
}

export function photoUrlOf(t: Taxon): string | null {
  return t.image?.url ?? null;
}

export function shortSiteName(label: string | null | undefined): string {
  const raw = (label ?? '').trim();
  if (!raw) return '';
  return raw.split(',')[0].trim();
}

const decimalSepCache = new Map<string, string>();
function localeDecimalSep(locale: string): string {
  const cached = decimalSepCache.get(locale);
  if (cached) return cached;
  const sep = formatNumber(1.1, locale || 'en', 1).includes(',') ? ',' : '.';
  decimalSepCache.set(locale, sep);
  return sep;
}

export function normalizeNumericInput(raw: string, locale: string, allowDecimal: boolean): string {
  const cleaned = raw.trim().replace(/[\s\u00A0\u202F_]/g, '').replace(/−/g, '-');
  if (!cleaned) return '';
  const decSep = localeDecimalSep(locale);
  if (!allowDecimal) {
    return decSep === ',' ? cleaned.replace(/[.,]/g, '') : cleaned.replace(/,/g, '');
  }
  if (decSep === ',') {
    if (cleaned.includes(',')) {
      return cleaned.replace(/\./g, '').replace(/,/g, '.');
    }
    return /^-?\d{1,3}(?:\.\d{3})+$/.test(cleaned) ? cleaned.replace(/\./g, '') : cleaned;
  }
  return cleaned.replace(/,/g, '');
}

export function fmtNum(v: number | null | undefined, dec = 1): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  const rounded = dec === 0 ? Math.round(v) : Number(v.toFixed(dec));
  return String(rounded).replace('-', '−');
}

export function doyToDateLabel(doy: number | null | undefined): string | null {
  if (doy == null || !Number.isFinite(doy) || doy <= 0 || doy >= 366) return null;
  const d = new Date(Date.UTC(2025, 0, Math.round(doy)));
  try {
    return new Intl.DateTimeFormat(pageLang() || 'en', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(d);
  } catch {
    return d.toISOString().slice(5, 10);
  }
}

function fmtC(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return T('ns.unknown');
  return `${fmtNum(v, 1)} °C`;
}

export function freezeText(eff: EffectiveSiteClimate): string {
  if (eff.freeze10C === null) return T('ns.unknown');
  return `${fmtC(eff.freeze10C)}${eff.extremesEst ? ` (${T('ns.est')})` : ''}`;
}

export function heatText(eff: EffectiveSiteClimate): string {
  if (eff.heat10C === null) return T('ns.unknown');
  return `${fmtC(eff.heat10C)}${eff.extremesEst ? ` (${T('ns.est')})` : ''}`;
}

export function jobLabel(job: JobId): string {
  switch (job) {
    case 'feeds_you': return T('ns.job.feeds_you');
    case 'feeds_soil': return T('ns.job.feeds_soil');
    case 'helpers': return T('ns.job.attracts_helpers');
    case 'mulch': return T('ns.job.mulch');
    case 'ground': return T('ns.job.ground');
    case 'shelter': return T('ns.job.shelter');
  }
}

export function jobGlyphName(job: JobId): 'job-food' | 'job-soil' | 'job-helpers' | 'job-mulch' | 'job-ground' | 'job-shelter' {
  switch (job) {
    case 'feeds_you': return 'job-food';
    case 'feeds_soil': return 'job-soil';
    case 'helpers': return 'job-helpers';
    case 'mulch': return 'job-mulch';
    case 'ground': return 'job-ground';
    case 'shelter': return 'job-shelter';
  }
}

export function pairInteractionLabel(positive: boolean): string {
  return positive ? T('ns.pair.yieldGain') : T('ns.pair.sharedPest');
}


export function primaryJobOf(t: Taxon): JobId {
  const js = jobsOf(t);
  if (js.includes('feeds_you')) return 'feeds_you';
  return js[0] ?? 'feeds_you';
}

function stratumLabel(s: Stratum | null | undefined): string {
  switch (s) {
    case 'emergent': return T('ns.stratum.emergent');
    case 'high': return T('ns.stratum.high');
    case 'medium': return T('ns.stratum.medium');
    case 'low': return T('ns.stratum.low');
    default: return T('ns.unknown');
  }
}

export const PHASE_LIST: readonly Phase[] = [
  'placenta_i',
  'placenta_ii',
  'placenta_iii',
  'secondary_i',
  'secondary_ii',
  'secondary_iii',
  'climax',
];

export function phaseOrd(phase: Phase): number {
  return Math.max(0, PHASE_LIST.indexOf(phase));
}

export function plantCoversPhase(t: Taxon, ord: number): boolean {
  if (!t.phases) return false;
  return ord >= phaseOrd(t.phases.start) && ord <= phaseOrd(t.phases.end);
}

export function phaseLabel(phase: Phase): string {
  switch (phase) {
    case 'placenta_i': return T('ns.phase.0');
    case 'placenta_ii': return T('ns.phase.1');
    case 'placenta_iii': return T('ns.phase.2');
    case 'secondary_i': return T('ns.phase.3');
    case 'secondary_ii': return T('ns.phase.4');
    case 'secondary_iii': return T('ns.phase.5');
    case 'climax': return T('ns.phase.6');
  }
}

export const PHASE_GLYPHS: readonly ('phase-seedling' | 'phase-shrub' | 'phase-young-tree' | 'phase-canopy')[] = [
  'phase-seedling',
  'phase-seedling',
  'phase-shrub',
  'phase-young-tree',
  'phase-young-tree',
  'phase-canopy',
  'phase-canopy',
];

export function phaseYearLabel(phase: Phase): string {
  return T(`ns.phaseYr.${phaseOrd(phase)}`);
}

export function phaseWordLabel(phase: Phase): string {
  return T(`ns.phaseWord.${phaseOrd(phase)}`);
}

export function phaseSpanText(t: Taxon): string {
  if (!t.phases) return T('ns.board.stageUnknown');
  if (t.phases.start === t.phases.end) return phaseYearLabel(t.phases.start);
  return `${phaseYearLabel(t.phases.start)} → ${phaseYearLabel(t.phases.end)}`;
}

export function verdictStampText(level: ReportVerdictLevel): string {
  if (level === 'fits') return T('ns.stamp.fits');
  if (level === 'check') return T('ns.stamp.check');
  if (level === 'at_risk') return T('ns.stamp.atRisk');
  return T('ns.unknown');
}

export function verdictStampTone(level: ReportVerdictLevel): 'ok' | 'warn' | 'bad' | 'unk' {
  if (level === 'fits') return 'ok';
  if (level === 'check') return 'warn';
  if (level === 'at_risk') return 'bad';
  return 'unk';
}

export function verdictGlyphName(level: ReportVerdictLevel): 'fits' | 'check' | 'risk' {
  if (level === 'fits') return 'fits';
  if (level === 'check') return 'check';
  return 'risk';
}

export function verdict2050Suffix(level: ReportVerdictLevel): string {
  if (level === 'fits') return T('ns.stamp.suffix2050Fits');
  if (level === 'check') return T('ns.stamp.suffix2050Check');
  if (level === 'at_risk') return T('ns.stamp.suffix2050AtRisk');
  return T('ns.unknown');
}

export function verdictSymbolLabel(level: ReportVerdictLevel): string {
  if (level === 'fits') return `✓ ${T('ns.verdict.fits')}`;
  if (level === 'check') return `▲ ${T('ns.verdict.check')}`;
  if (level === 'at_risk') return `✕ ${T('ns.verdict.atRisk')}`;
  return T('ns.verdict.unknown');
}

export function verdictBadgeClass(level: ReportVerdictLevel): string {
  if (level === 'fits') return 'badge-ok';
  if (level === 'check') return 'badge-warn';
  if (level === 'at_risk') return 'badge-bad';
  return '';
}

export function toxBadgeInfo(t: Taxon): { cls: string; text: string } | null {
  const tx = toxicityStatusOf(t);
  if (tx.status === 'toxic') {
    const lvl = (tx.level ?? '').toLowerCase();
    const isSevere = lvl === 'severe' || lvl === 'high';
    const label = lvl === 'slight'
      ? T('ns.tox.level.slight')
      : lvl === 'moderate'
        ? T('ns.tox.level.moderate')
        : isSevere
          ? T('ns.tox.level.severe')
          : T('ns.tox.caution');
    return { cls: isSevere ? 'badge-bad' : 'badge-warn', text: `⚠ ${label}` };
  }
  return null;
}

export function quatrefoilPetalScale(score01: number): number {
  const clamped = Math.max(0, Math.min(1, score01));
  return clamped <= 0 ? 0 : Math.sqrt(clamped);
}

export type QuatrefoilPillarKey = 'jobs' | 'families' | 'shocks' | 'months';

interface QuatrefoilPillar {
  key: QuatrefoilPillarKey;
  num: 1 | 2 | 3 | 4;
  ok: boolean;
  scale: number;
}

interface QuatrefoilSummary {
  pillars: readonly [QuatrefoilPillar, QuatrefoilPillar, QuatrefoilPillar, QuatrefoilPillar];
  strongCount: number;
  backedUpJobs: number;
  weakestPillar: QuatrefoilPillarKey | null;
}

// Calibrated around the pass threshold so a failing ('Check') petal (<= 0.70 radius)
// never looks fuller than a passing ('Fits') petal (>= 0.80 radius).
const QF_FAIL_MAX_SCORE = 0.49;
const QF_PASS_MIN_SCORE = 0.64;

function calibratedPillarScale(ok: boolean, progress01: number): number {
  const clamped = Math.max(0, Math.min(1, progress01));
  if (ok) {
    return quatrefoilPetalScale(QF_PASS_MIN_SCORE + (1 - QF_PASS_MIN_SCORE) * clamped);
  }
  if (clamped <= 0) return 0;
  return quatrefoilPetalScale(clamped * QF_FAIL_MAX_SCORE);
}

export function computeQuatrefoilPillars(rep: PaletteReport): QuatrefoilSummary {
  const rob = rep.robustness;
  const backedUpJobs = Math.max(0, 6 - rep.missingJobs.length - rep.noBackupJobs.length);

  const jobsProgress = rob.redundancyOk ? 1 : (rep.coveredJobs + backedUpJobs) / 12;
  const famProgress = rep.taxa.length === 0
    ? 0
    : rob.familyDiversityOk
      ? Math.min(1, rob.familyCount / Math.min(rep.taxa.length, 6))
      : Math.min(1, rob.familyCount / Math.max(1, rep.taxa.length));
  const shockProgress = rep.taxa.length === 0 ? 0 : rob.survivesAllCore / rep.taxa.length;
  const monthProgress = rob.seasonalityOk
    ? (rep.growingYear.activeMonths.length - 6) / 6
    : rep.growingYear.activeMonths.length / 6;

  const pillars: [QuatrefoilPillar, QuatrefoilPillar, QuatrefoilPillar, QuatrefoilPillar] = [
    { key: 'jobs', num: 1, ok: rob.redundancyOk, scale: calibratedPillarScale(rob.redundancyOk, jobsProgress) },
    { key: 'families', num: 2, ok: rob.familyDiversityOk, scale: calibratedPillarScale(rob.familyDiversityOk, famProgress) },
    { key: 'shocks', num: 3, ok: rob.shockSurvivalOk, scale: calibratedPillarScale(rob.shockSurvivalOk, shockProgress) },
    { key: 'months', num: 4, ok: rob.seasonalityOk, scale: calibratedPillarScale(rob.seasonalityOk, monthProgress) },
  ];

  const strongCount = rob.strongPillars;
  const weakestPillar: QuatrefoilPillarKey | null = strongCount >= 4
    ? null
    : ([...pillars].filter((p) => !p.ok).sort((a, b) => a.scale - b.scale)[0]?.key ?? null);

  return { pillars, strongCount, backedUpJobs, weakestPillar };
}

export function pillarLabel(key: QuatrefoilPillarKey): string {
  switch (key) {
    case 'jobs': return T('ns.pillar.jobs');
    case 'families': return T('ns.pillar.families');
    case 'shocks': return T('ns.pillar.shocks');
    case 'months': return T('ns.pillar.months');
  }
}

// A6: Non-fruit/seed-harvested (leaf, root, flower, fodder, fibre, clonal) & parthenocarpic genera
// that must not show "Needs a pollination partner" / "Needs male & female plants".
const NON_POLLINATION_CROPS = new Set([
  'Camellia', 'Aloe', 'Hemerocallis', 'Rumex', 'Origanum',
  'Allium', 'Mentha', 'Thymus', 'Salvia', 'Rosmarinus',
  'Asparagus', 'Rheum', 'Spinacia', 'Lactuca', 'Brassica',
  'Cynara', 'Zingiber', 'Curcuma', 'Colocasia', 'Manihot', 'Ipomoea',
  'Ananas', 'Musa', 'Ficus', 'Diospyros',
]);

export function pollinationNote(t: Taxon): string | null {
  if (t.genus === 'Humulus') return T('ns.poll.hopsFemaleOnly');
  const sys = (t.traits.sexual_system ?? '').toLowerCase();
  if (jobsOf(t).includes('feeds_you') && !NON_POLLINATION_CROPS.has(t.genus)) {
    if (sys.includes('dioec')) return T('ns.poll.dioecious');
    if (t.traits.self_fertile === false) return T('ns.poll.needsPartner');
  }
  if (t.traits.self_fertile === true) return T('ns.poll.selfFertile');
  return null;
}

export function pollinationShortWarn(t: Taxon): string | null {
  if (t.genus === 'Humulus') return T('ns.poll.hopsFemaleOnly');
  if (!jobsOf(t).includes('feeds_you') || NON_POLLINATION_CROPS.has(t.genus)) return null;
  const sys = (t.traits.sexual_system ?? '').toLowerCase();
  if (sys.includes('dioec')) return T('ns.poll.dioecious');
  if (t.traits.self_fertile === false) return T('ns.poll.needsPartner');
  return null;
}

export function defaultQtyFor(t: Taxon): number {
  const hab = (t.traits.habit ?? '').toLowerCase();
  if (hab.includes('tree')) return 1;
  if (hab.includes('shrub') || hab.includes('bush')) return 2;
  return 3;
}

export function roomOptions(): readonly { id: 'small' | 'large' | 'field'; label: () => string }[] {
  return [
    { id: 'small', label: () => T('ns.room.small') },
    { id: 'large', label: () => T('ns.room.large') },
    { id: 'field', label: () => T('ns.room.field') },
  ];
}
