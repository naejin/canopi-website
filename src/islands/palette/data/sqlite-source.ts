// The PlantSource over the opened SQLite database (stream S1; design check §4; canopi-data
// docs/consortium-export-v2.md, format 4, schema 4.7 or later). It reads plain records with SQL and hands them to
// the core, which computes the matrix, site fit and reason counts itself. No sqlite-wasm import here:
// it takes any database with OO1's selectObjects and selectArrays, so the tests run it on the package's Node build.
// Photos come from the index's {uuid: path} map (design check A4), never the export's remote URLs.
// Search runs in JavaScript over folded names (A6, `fold`): lower case, Latin/Greek/Cyrillic marks
// stripped, ß/œ/æ written out, word prefix;
// never SQL LIKE (ASCII-only folding, a substring match, % and _ unescaped).
// Schema 4's tables, 4.5's light columns and 4.6/4.7's kind columns are read unconditionally: the
// installer refuses an export below 4.7 (scripts/palette-schema.mjs MIN_SCHEMA_MINOR,
// REQUIRED_ADDITIONS; PP-C 0b and 0c, no backward compatibility). Open vocabularies: a row whose value the reader does not know is skipped, never the plant.
import type {
  ClimateRange, ClimateZone, Details, Dispute, DisputeField, EstimateKind, ExtremeStat, FrostFact, FunctionId, FunctionMethod, Image, Interaction, InvasiveAreaCode, InvasiveRecord, InvasiveScope, InvasiveSource, KoppenShare, Labels, LayerScope, LightNiche, LayerValue, Locale, Month, Placement,
  PlantId, PlantNames, RangeBasis, RangeVariable, Reason, SchemaVersion, Severity, Source, SourceInfo, Stratum, Taxon, TaxonAreas, TaxonClimate, TaxonClimateExtremes, Text, ToxicCondition, ToxicityAudience, ToxicityLevel, ToxicityPart, ToxicPart, TraitSource, Traits,
} from '../../../lib/palette/index.ts';
import { defaultPlacementOf, firstPlaced, invasiveAreaCodes, invasiveSources, layerKinds, months, NEAREST_LISTS, phases, RANGE_VARIABLES, READ_ONLY_VARIABLES, severities, strata, toxicityLevels, traitFields } from '../../../lib/palette/index.ts';
import type { PlantSource } from '../../../lib/palette/source.ts';

type Row = Record<string, unknown>;
// What the adapter needs of an OO1 database.
// (OO1's DB.selectObjects and selectArrays take a BindingSpec; the adapter only passes arrays of
// strings and numbers.)
export interface Db { selectObjects(sql: string, bind?: (string | number)[]): Row[]; selectArrays(sql: string, bind?: (string | number)[]): unknown[][] }
export type GalleryMap = Record<string, Record<string, string>>;
export interface SourceOptions {
  images: Record<string, string>;
  gallery?: GalleryMap | (() => Promise<GalleryMap>);
}

const str = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));
const num = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));
const bool = (v: unknown): boolean | null => (v === null || v === undefined ? null : Number(v) === 1);
// Thumbnail-friendly remote URL for Schema 4.10 plant_gallery role photos (leaf, flower, fruit, cone, sori):
// Wikimedia Commons originals -> 960px standard thumbnail; iNaturalist originals -> 500px medium.
export function galleryDisplayUrl(url: string): string {
  const inat = /^https?:\/\/inaturalist-open-data\.s3\.amazonaws\.com\/photos\/(\d+)\/original\.([A-Za-z]+)$/.exec(url);
  if (inat) return `https://inaturalist-open-data.s3.amazonaws.com/photos/${inat[1]}/medium.${inat[2]}`;
  const wm = /^https?:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/([0-9a-f])\/(\1[0-9a-f])\/([^/?#]+)$/.exec(url);
  if (!wm) return url;
  const [, h, hh, file] = wm;
  const ext = file.split('.').pop()?.toLowerCase() ?? '';
  const suffix = ext === 'svg' ? '.png' : ext === 'tif' || ext === 'tiff' ? '.jpg' : '';
  return `https://upload.wikimedia.org/wikipedia/commons/thumb/${h}/${hh}/${file}/960px-${file}${suffix}`;
}
const range = (min: unknown, max: unknown) => (min === null && max === null ? null : { min: num(min), max: num(max) });
const oneOf = <T extends string>(list: readonly T[], v: unknown): T | null => (list as readonly unknown[]).includes(v) ? (v as T) : null;
// Schemas 4.6 and 4.7: functions.kind and plant_names.kind, 'llm' or NULL (the CHECK allows nothing else).
const estimateOf = (v: unknown): EstimateKind | null => (v === 'llm' ? 'llm' : null);
// Schema 4.5's light niche (canopi-data docs/website-handoff/2026-11-17-light-span.md): both ends or
// neither (a half span reads as none), and the preferred level; each null is unknown.
function lightOf(r: Row): LightNiche {
  const sunniest = oneOf(strata, r.sun_exposure_sunniest), shadiest = oneOf(strata, r.sun_exposure_shadiest);
  const span = sunniest !== null && shadiest !== null;
  return { sunniest: span ? sunniest : null, shadiest: span ? shadiest : null, preferred: oneOf(strata, r.sun_exposure_preferred) };
}

// Schema 4's known values (format note; 4.2 toxicity-parts note). A later value is declared by the
// export and skipped here until the reader knows it.
const DISPUTE_FIELDS: readonly DisputeField[] = ['tmin_cold.low', 'tmean_year.low', 'toxicity', 'plant_invasive', 'weed_potential', 'allelopathic'];
const AUDIENCES = ['livestock', 'pets'] as const;
const FROST_KINDS = ['ktmp', 'ktmpr', 'class'] as const;
const FROST_CLASSES = ['tender', 'light', 'hard'] as const;
const LAYER_FIELDS: readonly LayerValue['field'][] = ['bloom_months', 'ripening_or_fruit_seen_months', 'sowing_months', 'tolerates_wind'];
const TOXIC_PARTS: readonly ToxicPart[] = ['whole_plant', 'leaves', 'stems', 'shoots', 'bark', 'sap', 'flowers', 'fruits', 'berries', 'seeds', 'pods', 'nuts', 'roots', 'bulbs', 'tubers', 'essential_oil'];
const TOXIC_CONDITIONS: readonly ToxicCondition[] = ['raw', 'unripe', 'immature', 'wilted', 'sprouted', 'large_amounts', 'prolonged_use', 'skin_contact', 'pregnancy'];

const disputeOf = (r: Row): Dispute[] => {
  const field = oneOf(DISPUTE_FIELDS, r.field), kind = oneOf(['range', 'queue'] as const, r.kind);
  if (!field || !kind || (r.unit !== null && r.unit !== 'C')) return [];
  return [{ field, kind, value: str(r.other_value), unit: r.unit === 'C' ? 'C' : null, derived: Number(r.derived) === 1, scope: str(r.scope), source: String(r.source) }];
};
const audienceOf = (r: Row): ToxicityAudience[] => {
  const who = oneOf(AUDIENCES, r.who), level = r.level === null ? null : oneOf(toxicityLevels, r.level);
  return who && (r.level === null || level) ? [{ who, level, source: String(r.source) }] : [];
};
// A field this reader has no words for (open vocabulary) is skipped (review c0-4).
// Schema 4.11 adds optional quote and source_url columns on trait_sources.
const traitSourceOf = (r: Row): TraitSource[] => {
  const kind = oneOf(layerKinds, r.kind), field = oneOf(traitFields, r.field);
  if (!kind || !field) return [];
  const quote = str(r.quote);
  const sourceUrl = str(r.source_url);
  return [{
    field,
    source: String(r.source),
    scope: str(r.scope_country),
    kind,
    ...(quote ? { quote } : {}),
    ...(sourceUrl ? { sourceUrl } : {}),
  }];
};
const frostOf = (r: Row): FrostFact[] => {
  const kind = oneOf(FROST_KINDS, r.kind), frostClass = r.class === null ? null : oneOf(FROST_CLASSES, r.class);
  return kind && (r.class === null || frostClass) ? [{ kind, valueC: num(r.value_c), frostClass, variety: str(r.variety), coarse: Number(r.coarse) === 1, source: String(r.source), scopeCountry: str(r.scope_country) }] : [];
};
const partOf = (r: Row): ToxicityPart[] => {
  const part = oneOf(TOXIC_PARTS, r.part), condition = r.condition === null ? null : oneOf(TOXIC_CONDITIONS, r.condition);
  const who = r.who === null ? null : oneOf(AUDIENCES, r.who);
  return part && (r.condition === null || condition) && (r.who === null || who) ? [{ who, part, condition, genusWide: Number(r.genus_wide) === 1, source: String(r.source) }] : [];
};
// 4.3 plant_invasive_areas rows of one plant (ordered by country, source, area) → one scope per
// (country, source). A country whose rows hold an area or a source outside the closed lists is left out
// whole: it then reads at country level from plant_invasive, less precise but never wrong (format note).
const scopesOf = (rows: Row[]): InvasiveScope[] => [...group(rows, (r) => String(r.country))].flatMap(([country, list]) => {
  const known = list.every((r) => (invasiveAreaCodes as readonly string[]).includes(String(r.area)) && (invasiveSources as readonly string[]).includes(String(r.source)));
  if (!known) return [];
  return [...group(list, (r) => String(r.source))].map(([source, of]) => ({ country, source: source as InvasiveSource, areas: of.map((r) => String(r.area) as InvasiveAreaCode) }));
});

function group<K>(rows: Row[], key: (r: Row) => K): Map<K, Row[]> {
  const out = new Map<K, Row[]>();
  for (const r of rows) { const k = key(r); let list = out.get(k); if (!list) out.set(k, (list = [])); list.push(r); }
  return out;
}

function extremeStatOf(r: Row): ExtremeStat {
  return {
    low: num(r.low),
    median: num(r.median),
    high: num(r.high),
    nCells: num(r.n_cells) ?? 0,
    nBlocks: num(r.n_blocks) ?? 0,
    weak: Number(r.weak) === 1,
    source: str(r.source) ?? 'gbif_occurrences',
  };
}

function extremesFromRows(rows: Row[] | undefined): TaxonClimateExtremes | null {
  if (!rows?.length) return null;
  // Schema 4.10/4.11 per-variable rows: variable IN ('tmin_extreme', 'tmax_extreme')
  if (rows.some((r) => typeof r.variable === 'string')) {
    let tminExtreme: ExtremeStat | null = null;
    let tmaxExtreme: ExtremeStat | null = null;
    for (const r of rows) {
      if (r.variable === 'tmin_extreme') tminExtreme = extremeStatOf(r);
      else if (r.variable === 'tmax_extreme') tmaxExtreme = extremeStatOf(r);
    }
    if (!tminExtreme && !tmaxExtreme) return null;
    return {
      coldTailC: tminExtreme?.low ?? null,
      heatDomeC: tmaxExtreme?.high ?? null,
      maxDryDays: null,
      chillMinCP: null,
      source: tminExtreme?.source ?? tmaxExtreme?.source ?? null,
      tminExtreme,
      tmaxExtreme,
    };
  }
  // Legacy single-row fallback (4.9 fixture shape)
  const er = rows[0];
  return {
    coldTailC: num(er.cold_tail_c ?? er.cold_limit_c),
    heatDomeC: num(er.heat_dome_c ?? er.heat_limit_c),
    maxDryDays: num(er.max_dry_days ?? er.cdd_max),
    chillMinCP: num(er.chill_min_cp ?? er.chill_portions_min),
    source: str(er.source),
  };
}

function areasFromRows(rows: Row[] | undefined): TaxonAreas | null {
  if (!rows?.length) return null;
  const native: string[] = [];
  const introduced: string[] = [];
  for (const r of rows) {
    const code = str(r.area);
    if (!code) continue;
    if (Number(r.introduced) === 1) introduced.push(code);
    else native.push(code);
  }
  return { native, introduced };
}

function layerValueFromRow(r: Row, hasMonthsBasis: boolean, hasMonthsSeen: boolean): LayerValue {
  const scope: LayerScope = {};
  if (r.scope_climate !== null && r.scope_climate !== undefined) scope.climate = r.scope_climate as ClimateZone;
  if (r.scope_country !== null && r.scope_country !== undefined) scope.country = String(r.scope_country);
  if (r.scope_hemisphere !== null && r.scope_hemisphere !== undefined) scope.hemisphere = r.scope_hemisphere as 'N' | 'S';
  if (r.scope_latitude !== null && r.scope_latitude !== undefined) scope.latitude = String(r.scope_latitude);
  if (r.scope_region !== null && r.scope_region !== undefined) scope.region = r.scope_region as LayerScope['region'];
  return {
    field: r.field as LayerValue['field'],
    months: r.months === null ? null : monthsOf(Number(r.months), Number(r.months_from ?? 0)),
    flag: bool(r.flag),
    climate: (r.climate_zone ?? null) as ClimateZone | null,
    scope: Object.keys(scope).length ? scope : null,
    source: String(r.source),
    kind: r.kind as LayerValue['kind'],
    ...(hasMonthsBasis ? { monthsBasis: str(r.months_basis) } : {}),
    ...(hasMonthsSeen ? { monthsSeen: r.months_seen == null ? null : monthsOf(Number(r.months_seen), Number(r.months_from ?? 0)) } : {}),
  };
}

function traitsOf(r: Row): Traits {
  return {
    height_m: range(r.height_min_m, r.height_max_m),
    width_max_m: num(r.width_max_m),
    sun: bool(r.tolerates_full_sun),
    semi_shade: bool(r.tolerates_semi_shade),
    full_shade: bool(r.tolerates_full_shade),
    hardiness_zone: range(r.hardiness_zone_min, r.hardiness_zone_max),
    frost_tender: bool(r.frost_tender),
    soil_ph: range(r.soil_ph_min, r.soil_ph_max),
    well_drained: bool(r.well_drained),
    moisture_use: str(r.moisture_use),
    drought_tolerance: str(r.drought_tolerance),
    fertility_requirement: str(r.fertility_requirement),
    deciduous_evergreen: str(r.deciduous_evergreen),
    active_growth_period: str(r.active_growth_period),
    bloom_period: str(r.bloom_period),
    harvest_period: str(r.harvest_period),
    lifespan: str(r.lifespan),
    growth_rate: str(r.growth_rate),
    age_of_maturity_years: num(r.age_of_maturity_years),
    root_depth_min_cm: num(r.root_depth_min_cm),
    taproot_persistent: bool(r.taproot_persistent),
    root_system_type: str(r.root_system_type),
    mycorrhizal_type: str(r.mycorrhizal_type),
    nitrogen_fixer: bool(r.nitrogen_fixer),
    edibility_rating: num(r.edibility_rating),
    self_fertile: bool(r.self_fertile),
    sexual_system: str(r.sexual_system),
    pollinators: r.pollinators === null || r.pollinators === undefined ? null : String(r.pollinators).split(', ').filter(Boolean),
    vegetative_spread_rate: str(r.vegetative_spread_rate),
    clonal_growth_form: str(r.clonal_growth_form),
    is_annual: bool(r.is_annual),
    grown_as_annual: bool(r.grown_as_annual),
    is_perennial: bool(r.is_perennial),
    habit: str(r.habit),
  };
}

const placementOf = (r: Row): Placement => ({
  role: r.role as Placement['role'],
  stratum: (r.stratum ?? null) as Stratum | null,
  start: r.phase_start === null ? null : phases[Number(r.phase_start)],
  end: r.phase_end === null ? null : phases[Number(r.phase_end)],
  source: str(r.source),
});

// A 12-bit month mask read round the year from its first month (canopi-data months_of), so a run
// over the new year (Nov–Mar) keeps its order.
function monthsOf(mask: number, from: number): Month[] {
  const out: Month[] = [];
  for (let k = 0; k < 12; k++) { const m = (from + k) % 12; if (mask & (1 << m)) out.push(months[m]); }
  return out;
}

function textOf(rows: Row[] | undefined): Text | null {
  if (!rows?.length) return null;
  const t: Partial<Record<Locale, string>> = {};
  for (const r of rows) t[r.locale as Locale] = String(r.text);
  return t.en === undefined ? null : (t as Text);
}

// Schemas 2 and 3: the observed climate of a climate's plants, in one query of arrays (the pool is read
// before the matrix draws; objects for every row cost ~0.1 s at 4× CPU). A plant without a
// range_source is absent: "range not recorded" (Taxon.climate null).
// The variables: types.ts RANGE_VARIABLES, the one list, and READ_ONLY_VARIABLES (precip, M23: read, never
// checked) (fixed strings, so the query stays a constant).
const CLIMATE_ROWS = `SELECT s.plant, s.range_source, s.gbif_cells, s.native_share, c.variable, c.low, c.median, c.high, c.count, c.basis,
  c.blocks, c.low_source, c.high_source, c.weak
  FROM plant_climate_status s LEFT JOIN plant_climate c ON c.plant = s.plant AND c.variable IN (${[...Object.keys(RANGE_VARIABLES), ...Object.keys(READ_ONLY_VARIABLES)].map((v) => `'${v}'`).join(', ')})
  WHERE s.range_source IS NOT NULL AND s.plant IN (SELECT plant FROM placements WHERE climate_zone = ?1)`;
function climatesOf(rows: unknown[][]): Map<number, TaxonClimate> {
  const out = new Map<number, TaxonClimate>();
  for (const [plant, source, cells, share, variable, low, median, high, count, basis, blocks, lowSource, highSource, weak] of rows) {
    let t = out.get(Number(plant));
    if (!t) out.set(Number(plant), t = { source: String(source), precip: null, dryMonths: null, tminCold: null, tmaxWarm: null, tmeanYear: null, tmeanWarm: null, aridity: null, cells: num(cells), nativeShare: num(share) });
    const field = variable === 'precip' ? 'precip' : variable === 'dry_months' ? 'dryMonths' : RANGE_VARIABLES[variable as RangeVariable];
    if (field) t[field] = { low: num(low), median: num(median), high: num(high), count: num(count), basis: basis as RangeBasis,
      blocks: num(blocks), lowSource: lowSource == null ? null : String(lowSource), highSource: highSource == null ? null : String(highSource), weak: Number(weak) === 1 } satisfies ClimateRange;
  }
  return out;
}

const IN_CLIMATE = 'plant IN (SELECT plant FROM placements WHERE climate_zone = ?1)';
// The interactions a climate reads: the general rows and those of the lists its plants come from (its
// own, or for a borrowed climate the curated lists of its nearest-list order, P5 S5c).
const interactionsIn = (zones: readonly ClimateZone[]): string =>
  `SELECT interaction FROM interactions WHERE climate_zone IS NULL${zones.length ? ` OR climate_zone IN (${zones.map((_, i) => `?${i + 1}`).join(', ')})` : ''}`;

export function createSqliteSource(db: Db, options: SourceOptions): PlantSource {
  const meta = new Map(db.selectObjects('SELECT key, value FROM meta').map((r) => [String(r.key), String(r.value)]));
  // The rows of a schema-4 table for one plant.
  const rowsOf = <T>(table: string, plant: number, read: (r: Row) => T[], order: string): T[] =>
    db.selectObjects(`SELECT * FROM ${table} WHERE plant = ?1 ORDER BY ${order}`, [plant]).flatMap(read);
  // plant_aliases (a declared schema-4 table) is accepted and never read: old links need not survive a
  // data change (owner 2026-11-17, "No backward compatibility work"); an unreadable token is unknown.
  const frostRecorded = db.selectObjects('SELECT 1 FROM plant_frost LIMIT 1').length > 0;
  // Schema 4.8/4.9/4.10 additive feature detection (graceful on 4.7/4.9 exports and 4.10+ alike).
  const hasExtremesTable = db.selectObjects("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'plant_climate_extremes'").length > 0;
  const hasGalleryTable = db.selectObjects("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'plant_gallery'").length > 0;
  const layerCols = new Set(db.selectObjects('PRAGMA table_info(layer_values)').map((r) => String(r.name)));
  const hasMonthsBasis = layerCols.has('months_basis');
  const hasMonthsSeen = layerCols.has('months_seen');
  const info: SourceInfo = {
    releaseId: meta.get('release_id') ?? '',
    // load.ts opened it only at a schema the reader knows.
    schemaVersion: Number(meta.get('schema_version')) as SchemaVersion,
    builtAt: meta.get('built_at') ?? '',
    climates: db.selectObjects('SELECT id FROM climates ORDER BY ord').map((r) => r.id as ClimateZone),
    griisAvailable: meta.get('griis_available') === '1',
    climateGrid: meta.get('climate_grid_manifest_sha256') || null,
    rangesReview: meta.get('ranges_review') || null,
    frostRecorded,
  };
  const countries: ReadonlyMap<string, { invasiveChecked: boolean }> = new Map(
    db.selectObjects('SELECT code, invasive_checked FROM countries ORDER BY code').map((r) => [String(r.code), { invasiveChecked: Number(r.invasive_checked) === 1 }]));
  const imageOf = (id: PlantId, r: Row | undefined): Image | null => {
    const url = options.images[id];
    return r && url ? { url, credit: str(r.credit), licence: str(r.licence), source_page_url: str(r.source_page_url) } : null;
  };
  const invasiveOf = (rows: Row[] | undefined): InvasiveRecord[] | null => {
    if (!info.griisAvailable) return null;
    const byCountry = group(rows ?? [], (r) => String(r.country));
    return [...byCountry].map(([country, list]) => ({ country, sources: list.map((r) => String(r.source)) }));
  };

  // Pools are read once per climate and kept: the same objects every time, so the core's per-plant
  // caches hold across recomputes.
  const pools = new Map<ClimateZone, Taxon[]>();
  function readPool(c: ClimateZone): Taxon[] {
    const rows = db.selectObjects(`SELECT p.*, x.role, x.stratum, x.phase_start, x.phase_end, x.source psrc
      FROM placements x JOIN plants p USING (plant) WHERE x.climate_zone = ?1 ORDER BY p.canonical_name`, [c]);
    const names = group(db.selectObjects(`SELECT plant, locale, name FROM plant_names WHERE ${IN_CLIMATE}`, [c]), (r) => Number(r.plant));
    const fns = group(db.selectObjects(`SELECT f.function_id, f.plant, f.function, f.method, f.kind, s.source FROM functions f
      LEFT JOIN function_sources s USING (function_id) WHERE f.${IN_CLIMATE} ORDER BY f.function_id, s.source`, [c]), (r) => Number(r.plant));
    const invasive = group(db.selectObjects(`SELECT plant, country, source FROM plant_invasive WHERE ${IN_CLIMATE} ORDER BY country, source`, [c]), (r) => Number(r.plant));
    const images = new Map(db.selectObjects(`SELECT * FROM plant_images WHERE ${IN_CLIMATE}`, [c]).map((r) => [Number(r.plant), r]));
    const tox = group(db.selectObjects(`SELECT plant, source FROM toxicity_sources WHERE ${IN_CLIMATE} ORDER BY plant, ord`, [c]), (r) => Number(r.plant));
    const climates = climatesOf(db.selectArrays(CLIMATE_ROWS, [c]));
    const extremesByPlant = hasExtremesTable
      ? group(db.selectObjects(`SELECT * FROM plant_climate_extremes WHERE ${IN_CLIMATE}`, [c]), (r) => Number(r.plant))
      : new Map<number, Row[]>();
    const frostByPlant = frostRecorded
      ? group(db.selectObjects(`SELECT * FROM plant_frost WHERE ${IN_CLIMATE} ORDER BY kind, variety, source`, [c]), (r) => Number(r.plant))
      : new Map<number, Row[]>();
    const areasByPlant = group(db.selectObjects(`SELECT plant, area, introduced FROM plant_areas WHERE ${IN_CLIMATE} ORDER BY area`, [c]), (r) => Number(r.plant));
    const koppenByPlant = group(db.selectObjects(`SELECT plant, koppen, share, cells FROM plant_koppen WHERE ${IN_CLIMATE} ORDER BY share DESC, koppen`, [c]), (r) => Number(r.plant));
    const windByPlant = new Map<number, boolean>();
    for (const wr of db.selectObjects(`SELECT plant, flag FROM layer_values WHERE field = 'tolerates_wind' AND flag IS NOT NULL AND (climate_zone IS NULL OR climate_zone = ?1) AND ${IN_CLIMATE}`, [c])) {
      const pNum = Number(wr.plant);
      if (!windByPlant.has(pNum) || Number(wr.flag) === 1) windByPlant.set(pNum, Number(wr.flag) === 1);
    }
    return rows.map((r): Taxon => {
      const plant = Number(r.plant), id = String(r.id);
      const own = Object.fromEntries((names.get(plant) ?? []).map((n) => [n.locale, String(n.name)])) as Partial<Record<Locale, string>>;
      const fnRows = group(fns.get(plant) ?? [], (f) => Number(f.function_id));
      const functions = fnRows.size
        ? [...fnRows.values()].map((list) => ({ function: list[0].function as FunctionId, method: list[0].method as FunctionMethod, sources: list.flatMap((f) => (f.source === null ? [] : [String(f.source)])), kind: estimateOf(list[0].kind) }))
        : null;
      const src = str(r.psrc);
      const traits = traitsOf(r);
      const light = lightOf(r);
      const role = (r.role ?? oneOf(['crop', 'support'] as const, r.default_role)) as Taxon['role'];
      // Schema 4.8 curated plant-level defaults (plants.default_stratum, default_role, default_phase_start/end, default_from)
      // take precedence over JS defaultPlacementOf() whenever climate-specific placement fields are null.
      const curatedStratum = oneOf(strata, r.default_stratum);
      const curatedStart = r.default_phase_start != null ? (phases[Number(r.default_phase_start)] ?? null) : null;
      const curatedEnd = r.default_phase_end != null ? (phases[Number(r.default_phase_end)] ?? null) : null;
      const defaultFrom = str(r.default_from);
      const curatedSrc = defaultFrom ? `default_${defaultFrom}` : 'curated_default';
      const needsStratumFallback = r.stratum === null && curatedStratum === null;
      const needsPhaseFallback = (r.phase_start === null || r.phase_end === null) && !(curatedStart && curatedEnd);
      const fallback = needsStratumFallback || needsPhaseFallback
        ? defaultPlacementOf({ role, light, traits })
        : null;
      const extremes = hasExtremesTable ? extremesFromRows(extremesByPlant.get(plant)) : undefined;
      const frost = frostRecorded ? (frostByPlant.get(plant) ?? []).flatMap(frostOf) : undefined;
      const areas = areasFromRows(areasByPlant.get(plant));
      const koppen: KoppenShare[] = (koppenByPlant.get(plant) ?? []).map((kr) => ({ code: String(kr.koppen), share: Number(kr.share), cells: Number(kr.cells) }));
      const windTolerant = windByPlant.has(plant) ? windByPlant.get(plant)! : null;
      return {
        id,
        canonical_name: String(r.canonical_name),
        genus: String(r.genus),
        family: str(r.family),
        names: own,
        image: imageOf(id, images.get(plant)),
        role,
        stratum: r.stratum !== null ? { value: r.stratum as Stratum, sources: src ? [src] : [] }
          : curatedStratum ? { value: curatedStratum, sources: [curatedSrc] }
          : fallback?.stratum ? { value: fallback.stratum, sources: [fallback.source ?? 'q10_default'] } : null,
        phases: r.phase_start !== null && r.phase_end !== null ? { start: phases[Number(r.phase_start)], end: phases[Number(r.phase_end)], sources: src ? [src] : [] }
          : curatedStart && curatedEnd ? { start: curatedStart, end: curatedEnd, sources: [curatedSrc] }
          : fallback?.start && fallback?.end ? { start: fallback.start, end: fallback.end, sources: [fallback.source ?? 'q10_default'] } : null,
        functions,
        traits,
        warnings: {
          toxicity: r.toxicity === null ? null : { level: r.toxicity as ToxicityLevel, sources: (tox.get(plant) ?? []).map((t) => String(t.source)) },
          invasive_in: invasiveOf(invasive.get(plant)),
          allelopathic: bool(r.allelopathic),
          weed_potential: bool(r.weed_potential),
        },
        climate: climates.get(plant) ?? null,
        areasKnown: r.wcvp_match !== null && r.wcvp_match !== undefined,
        // Schema 4.5 (light span): each end and the preferred level, null when unknown (never "no light needs").
        light,
        ...(extremes !== undefined ? { extremes } : {}),
        ...(frost !== undefined ? { frost } : {}),
        ...(areas ? { areas } : {}),
        ...(koppen.length ? { koppen } : {}),
        ...(windTolerant !== null ? { windTolerant } : {}),
      };
    });
  }

  function placementsOf(ids: PlantId[]): Map<PlantId, Partial<Record<ClimateZone, Placement>>> {
    const out = new Map<PlantId, Partial<Record<ClimateZone, Placement>>>();
    for (let i = 0; i < ids.length; i += 500) {
      const chunk = ids.slice(i, i + 500);
      if (!chunk.length) continue;
      const rows = db.selectObjects(`SELECT p.id, x.* FROM placements x JOIN plants p USING (plant) WHERE p.id IN (${chunk.map(() => '?').join(',')}) ORDER BY p.id`, chunk);
      for (const r of rows) {
        const id = String(r.id);
        if (!out.has(id)) out.set(id, {});
        out.get(id)![r.climate_zone as ClimateZone] = placementOf(r);
      }
    }
    return out;
  }

  return {
    info: () => info,
    countries: () => countries,
    async pool(c) {
      // A climate the export does not curate borrows its nearest lists (P5, S5c's borrowed below).
      if (!info.climates.includes(c)) return this.borrowed(c, NEAREST_LISTS[c]);
      let p = pools.get(c);
      if (!p) pools.set(c, (p = readPool(c)));
      return p;
    },
    // P5 seam (commit 0): stream S5c owns this method's body and nobody else edits it. The plants of a
    // climate the export does not curate, each placed from the first list of `order` that places it
    // (core placement.ts placeFor), with Taxon.origin { list: that list, kind: 'borrowed' }. Read once
    // per climate and kept (the same objects every time), in the curated pools' order (by name). An
    // order naming no curated climate gives nothing: "Not covered yet".
    async borrowed(zone, order) {
      let p = pools.get(zone);
      if (p) return p;
      const own = (z: ClimateZone): Taxon[] => {
        let list = pools.get(z);
        if (!list) pools.set(z, (list = readPool(z)));
        return list;
      };
      // Each plant in every curated list of the order: zone → its record there.
      const records = new Map<PlantId, Partial<Record<ClimateZone, Taxon>>>();
      for (const z of order.filter((x) => info.climates.includes(x))) {
        for (const t of own(z)) { let r = records.get(t.id); if (!r) records.set(t.id, (r = {})); r[z] = t; }
      }
      // The first list of the order that places it (placement.ts firstPlaced, placeFor's one rule; zone is uncurated).
      p = [...records.values()].flatMap((r): Taxon[] => {
        const hit = firstPlaced(r, zone, order);
        return hit ? [{ ...hit.value, origin: { list: hit.zone, kind: 'borrowed' } }] : [];
      }).sort((a, b) => (a.canonical_name < b.canonical_name ? -1 : a.canonical_name > b.canonical_name ? 1 : 0));
      pools.set(zone, p);
      return p;
    },
    async interactions(c) {
      const zones = info.climates.includes(c) ? [c] : NEAREST_LISTS[c].filter((z) => info.climates.includes(z));
      const inZones = interactionsIn(zones);
      const all = db.selectObjects(`SELECT * FROM interactions WHERE interaction IN (${inZones}) ORDER BY interaction`, zones);
      // A borrowed climate may read the same pairing from several lists: one row per (subject, object,
      // type, agent), so conflicts() and pairings() see each once. The highest severity wins, so a
      // conflict warning never gets milder; then the general row, then the first list of the
      // NEAREST_LISTS order. A curated climate's rows are unique already.
      const rank = (r: Row) => (r.climate_zone == null ? 0 : 1 + zones.indexOf(r.climate_zone as ClimateZone));
      const weight = (r: Row) => (r.severity == null ? -1 : severities.indexOf(r.severity as Severity));
      const seen = new Set<string>(), kept = new Set<Row>();
      for (const r of [...all].sort((x, y) => weight(y) - weight(x) || rank(x) - rank(y))) {
        const key = [r.subject_rank, r.subject, r.object_rank, r.object, r.type, r.agent ?? ''].join('\u0000');
        if (!seen.has(key)) { seen.add(key); kept.add(r); }
      }
      const rows = all.filter((r) => kept.has(r));
      const notes = group(db.selectObjects(`SELECT interaction, locale, text FROM interaction_notes WHERE interaction IN (${inZones})`, zones), (r) => Number(r.interaction));
      const sources = group(db.selectObjects(`SELECT interaction, source FROM interaction_sources WHERE interaction IN (${inZones}) ORDER BY interaction, ord`, zones), (r) => Number(r.interaction));
      const agentNames = group(db.selectObjects('SELECT agent, locale, name FROM agent_names'), (r) => String(r.agent));
      const agentSources = group(db.selectObjects('SELECT agent, source FROM agent_name_sources ORDER BY agent, ord'), (r) => String(r.agent));
      return rows.map((r): Interaction => {
        const agent = str(r.agent);
        const named = agent ? agentNames.get(agent) : undefined;
        return {
          subject: { name: String(r.subject), rank: r.subject_rank as Interaction['subject']['rank'] },
          object: { name: String(r.object), rank: r.object_rank as Interaction['object']['rank'] },
          type: r.type as Interaction['type'],
          climate_zone: (r.climate_zone ?? null) as ClimateZone | null,
          agent,
          agent_names: named?.length
            ? { names: Object.fromEntries(named.map((n) => [n.locale, String(n.name)])), sources: (agentSources.get(agent!) ?? []).map((s) => String(s.source)) }
            : null,
          severity: (r.severity ?? null) as Interaction['severity'],
          note: textOf(notes.get(Number(r.interaction))),
          sources: (sources.get(Number(r.interaction)) ?? []).map((s) => String(s.source)),
        };
      });
    },
    async placements(ids) { return placementsOf(ids); },
    // The release-wide reader (PP-C commit 0): every plant, whatever list places it, with the lists.
    async names(l): Promise<PlantNames[]> {
      const rows = db.selectObjects(`SELECT p.plant, p.id, p.canonical_name, n.locale, n.name FROM plants p
        LEFT JOIN plant_names n ON n.plant = p.plant AND n.locale IN ('en', ?1) ORDER BY p.canonical_name, p.plant`, [l]);
      const lists = group(db.selectObjects('SELECT x.plant, x.climate_zone FROM placements x JOIN climates c ON c.id = x.climate_zone ORDER BY x.plant, c.ord'), (r) => Number(r.plant));
      return [...group(rows, (r) => Number(r.plant))].map(([plant, list]) => ({
        plant,
        id: String(list[0].id),
        canonical: String(list[0].canonical_name),
        names: Object.fromEntries(list.filter((r) => r.locale !== null).map((r) => [r.locale, String(r.name)])) as Partial<Record<Locale, string>>,
        lists: (lists.get(plant) ?? []).map((r) => r.climate_zone as ClimateZone),
      }));
    },
    async details(id, c, l): Promise<Details> {
      const found = db.selectObjects('SELECT plant FROM plants WHERE id = ?1', [id])[0]?.plant;
      if (found === undefined) throw new Error(`no plant ${id}`);
      const plant = Number(found);
      const reasonRows = db.selectObjects(`SELECT r.reason, r.region, r.source, t.locale, t.text FROM placement_reasons r JOIN reason_texts t USING (reason)
        WHERE r.plant = ?1 AND r.climate_zone = ?2 AND t.locale IN ('en', ?3) ORDER BY r.reason`, [plant, c, l]);
      const reasons: Reason[] = [...group(reasonRows, (r) => Number(r.reason)).values()].flatMap((list) => {
        const text = textOf(list);
        return text ? [{ region: list[0].region as Reason['region'], text, source: String(list[0].source) }] : [];
      });
      // Schema 4: layer_values.field is an open vocabulary; a field the reader does not know is skipped.
      const layerValues: LayerValue[] = db.selectObjects('SELECT * FROM layer_values WHERE plant = ?1 AND (climate_zone IS NULL OR climate_zone = ?2) ORDER BY layer_value', [plant, c])
        .filter((r) => oneOf(LAYER_FIELDS, r.field))
        .map((r) => layerValueFromRow(r, hasMonthsBasis, hasMonthsSeen));
      const imageRow = db.selectObjects('SELECT * FROM plant_images WHERE plant = ?1', [plant])[0];
      const invasiveIn = invasiveOf(db.selectObjects('SELECT country, source FROM plant_invasive WHERE plant = ?1 ORDER BY country, source', [plant]));
      const toxicitySources = db.selectObjects('SELECT source FROM toxicity_sources WHERE plant = ?1 ORDER BY ord', [plant]).map((r) => String(r.source));
      const placements = placementsOf([id]).get(id) ?? {};
      const koppen: KoppenShare[] = db.selectObjects('SELECT koppen, share, cells FROM plant_koppen WHERE plant = ?1 ORDER BY share DESC, koppen', [plant])
        .map((r) => ({ code: String(r.koppen), share: Number(r.share), cells: Number(r.cells) }));
      const status = db.selectObjects('SELECT range_source, gbif_records FROM plant_climate_status WHERE plant = ?1', [plant])[0];
      const rangeSource = status && status.range_source !== null ? [String(status.range_source)] : [];
      const gbifRecords = status ? num(status.gbif_records) : null;
      // Schema 4's tables ([] for a plant without rows). Frost: null when the release has no row at all.
      const disputes = rowsOf('plant_disputes', plant, disputeOf, 'field, source, scope');
      const audiences = rowsOf('plant_toxicity_audience', plant, audienceOf, 'who, source');
      const traitSources = rowsOf('trait_sources', plant, traitSourceOf, 'field');
      const frost = frostRecorded ? rowsOf('plant_frost', plant, frostOf, 'kind, variety, source') : null;
      const toxicityParts = rowsOf('plant_toxicity_parts', plant, partOf, "who IS NOT NULL, who, part <> 'whole_plant', part, condition IS NOT NULL, condition, source");
      const invasiveAreas = scopesOf(db.selectObjects('SELECT country, source, area FROM plant_invasive_areas WHERE plant = ?1 ORDER BY country, source, area', [plant]));
      const nameKinds: Details['nameKinds'] = Object.fromEntries(db.selectObjects("SELECT locale, kind FROM plant_names WHERE plant = ?1 AND kind IS NOT NULL ORDER BY locale", [plant])
        .flatMap((r) => { const kind = estimateOf(r.kind); return kind ? [[String(r.locale), kind]] : []; }));
      const fnSources = db.selectObjects('SELECT s.source FROM functions f JOIN function_sources s USING (function_id) WHERE f.plant = ?1', [plant]).map((r) => String(r.source));
      let extremes: TaxonClimateExtremes | null = null;
      if (hasExtremesTable) {
        extremes = extremesFromRows(db.selectObjects('SELECT * FROM plant_climate_extremes WHERE plant = ?1', [plant]));
      }
      const areas = areasFromRows(db.selectObjects('SELECT area, introduced FROM plant_areas WHERE plant = ?1 ORDER BY area', [plant]));
      let gallery: Details['gallery'];
      if (hasGalleryTable) {
        const localHero = options.images[id];
        const galleryMap = typeof options.gallery === 'function' ? await options.gallery() : options.gallery;
        const localGallery = galleryMap?.[id];
        const usedLocalRoles = new Set<string>();
        const heroRemoteUrl = imageRow ? str(imageRow.url) : null;
        gallery = db
          .selectObjects(
            `SELECT role, rank, url, width, height, quality, setting, credit, licence, source_page_url
             FROM plant_gallery
             WHERE plant = ?1
             ORDER BY CASE role
               WHEN 'overall' THEN 0 WHEN 'leaf' THEN 1 WHEN 'flower' THEN 2
               WHEN 'cone' THEN 3 WHEN 'sori' THEN 4 WHEN 'fruit' THEN 5
               ELSE 6 END, rank ASC`,
            [plant],
          )
          .flatMap((gr) => {
            const rawUrl = str(gr.url);
            if (!rawUrl) return [];
            const role = str(gr.role) ?? 'overall';
            const localRoleUrl = !usedLocalRoles.has(role) ? localGallery?.[role] : undefined;
            if (localRoleUrl) usedLocalRoles.add(role);
            const url = localRoleUrl
              ?? (localHero && heroRemoteUrl && rawUrl === heroRemoteUrl ? localHero : galleryDisplayUrl(rawUrl));
            return [{
              url,
              role,
              rank: num(gr.rank) ?? 1,
              width: num(gr.width),
              height: num(gr.height),
              quality: str(gr.quality),
              setting: str(gr.setting),
              credit: str(gr.credit),
              licence: str(gr.licence),
              source_page_url: str(gr.source_page_url),
            }];
          });
      }
      const cited = new Set<string>([
        ...reasons.map((r) => r.source), ...layerValues.map((v) => v.source), ...toxicitySources, ...fnSources,
        ...(invasiveIn ?? []).flatMap((r) => r.sources), ...Object.values(placements).flatMap((p) => (p?.source ? [p.source] : [])), ...rangeSource,
        ...(extremes?.source ? [extremes.source] : []),
        ...[disputes, audiences, traitSources, frost, toxicityParts, invasiveAreas].flatMap((list) => (list ?? []).map((x) => x.source)),
      ]);
      const list = [...cited];
      const sources: Record<string, Source> = {};
      if (list.length) {
        for (const r of db.selectObjects(`SELECT * FROM sources WHERE id IN (${list.map(() => '?').join(',')})`, list)) {
          sources[String(r.id)] = { label: String(r.label), url: str(r.url), licence: str(r.licence), attribution: str(r.attribution) };
        }
      }
      return {
        id, climate: c, reasons, layerValues, image: imageOf(id, imageRow), invasiveIn, toxicitySources, sources, placements, koppen, disputes, audiences, traitSources, frost, toxicityParts, invasiveAreas, gbifRecords, nameKinds,
        ...(hasExtremesTable ? { extremes } : {}),
        ...(hasGalleryTable ? { gallery } : {}),
        ...(areas ? { areas } : {}),
      };
    },
    async labels(l) {
      const out: Labels = {};
      for (const r of db.selectObjects('SELECT field, value_en, label FROM labels WHERE locale = ?1', [l])) {
        const field = String(r.field), value = String(r.value_en);
        ((out[field] ??= {})[value] ??= {})[l] = String(r.label);
      }
      return out;
    },
    async layerValues(ids, c) {
      const out = new Map<PlantId, LayerValue[]>();
      for (let i = 0; i < ids.length; i += 400) {
        const chunk = ids.slice(i, i + 400);
        if (!chunk.length) continue;
        const rows = db.selectObjects(
          `SELECT p.id AS pid, lv.* FROM layer_values lv JOIN plants p USING (plant)
           WHERE p.id IN (${chunk.map(() => '?').join(',')}) AND (lv.climate_zone IS NULL OR lv.climate_zone = ?)
           ORDER BY p.id, lv.layer_value`,
          [...chunk, c],
        );
        for (const r of rows) {
          if (!oneOf(LAYER_FIELDS, r.field)) continue;
          const pid = String(r.pid);
          let list = out.get(pid);
          if (!list) out.set(pid, (list = []));
          list.push(layerValueFromRow(r, hasMonthsBasis, hasMonthsSeen));
        }
      }
      return out;
    },
  };
}
