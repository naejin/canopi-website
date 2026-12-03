/** @jsxImportSource preact */
// Verbatim 1:1 port of mockup-v73.html Design Board:
// - renderPulse (L2950), renderJobStrip (L3003), renderMiniYear (L3017)
// - renderPlantRow (L3031), renderGrowingYear (L3094), renderDesignBoard (L3141)
import type { JobId, PaletteReport, PlantId, Taxon } from '../../../../lib/palette/index.ts';
import { jobsOf, months as MONTHS, toxicityStatusOf } from '../../../../lib/palette/index.ts';
import { P, T } from '../../strings.ts';
import { Glyph } from '../kit/Glyph.tsx';
import { GuildProfileSvg, PlantThumb } from './GuildVisuals.tsx';
import {
  computeCalendarRuns,
  localizedMonthLabels,
  MiniYearRibbon,
  type CalCellState,
} from './PhenologyRibbon.tsx';
import {
  computeQuatrefoilPillars,
  fmtNum,
  jobGlyphName,
  jobLabel,
  lightKeyLabel,
  lightSpanLabel,
  pairInteractionLabel,
  PHASE_GLYPHS,
  PHASE_LIST,
  phaseOrd,
  phaseSpanText,
  phaseWordLabel,
  phaseYearLabel,
  pillarLabel,
  plantLightKey,
  plantNicheLightKey,
  pollinationShortWarn,
  prefersFullSunNote,
  scenarioLabel,
  scenarioShort,
  taxCommonName,
  toxBadgeInfo,
  verdict2050Suffix,
  verdictGlyphName,
  verdictStampText,
  verdictStampTone,
  verdictSymbolLabel,
  type LightKey,
} from './ns-helpers.ts';
import {
  nsNonSpeciesEntries,
  nsUnrecognizedPlants,
  removeUnrecognizedPlant,
  restoreUnrecognizedPlant,
} from './ns-file.ts';
import {
  focusJobFilter,
  JOB_BATCH_SIZE,
  nsActivePairKey,
  nsCollapsedJobs,
  nsDrawer,
  nsJobFilter,
  nsJobSubFilter,
  nsJobVisibleCount,
  nsKidsPets,
  nsPickerPreview,
  nsRowDensity,
  nsScenario,
  nsSearch,
  nsVerdictDeltaIds,
  nsViewMode,
  openPickerForGenus,
  openRightWing,
  removePlantFromPalette,
  setJobSubFilter,
  showNsToast,
  toggleJobCollapsed,
  toggleJobStripFilter,
  type NsJobSubFilter,
} from './ns-state.ts';

const JOB_TARGETS: Record<JobId, string> = {
  feeds_you: '2+',
  feeds_soil: '2+',
  helpers: '2+',
  mulch: '2+',
  ground: '2+',
  shelter: '1+',
};

function MiniYear({ rep, id }: { rep: PaletteReport; id: PlantId }) {
  const track = rep.growingYear.tracks.get(id);
  return <MiniYearRibbon bloom={track?.bloom ?? []} fruiting={track?.fruiting ?? []} />;
}

function PlantRow({
  taxon,
  rep,
  activeJobId,
  compact,
}: {
  taxon: Taxon;
  rep: PaletteReport;
  activeJobId: JobId;
  compact: boolean;
}) {
  const v = rep.verdicts.get(taxon.id);
  const tox = toxBadgeInfo(taxon);
  const toxWord = tox ? tox.text : null;
  const txStatus = toxicityStatusOf(taxon);
  const toxFocus = nsKidsPets.value && txStatus.status === 'toxic' ? 'toxic' : 'normal';
  const pairKey = nsActivePairKey.value;
  const isPairHl = !!(pairKey && pairKey.split('|').includes(taxon.id));
  const otherJobs = jobsOf(taxon).filter((j) => j !== activeJobId);
  const fullName = taxCommonName(taxon);
  const vTone = v ? verdictStampTone(v.level) : 'unk';
  const isInspected = nsDrawer.value?.kind === 'dossier' && nsDrawer.value.id === taxon.id;
  const deltaSeq = nsVerdictDeltaIds.value.get(taxon.id) ?? 0;
  const deltaAttrs = deltaSeq
    ? { 'data-verdict-delta': 'true', 'data-verdict-delta-pulse': deltaSeq % 2 === 0 ? 'b' : 'a' }
    : {};

  if (compact) {
    return (
      <div
        class="plant-row"
        data-plant-id={taxon.id}
        data-compact="true"
        data-tox-focus={toxFocus}
        data-pair-hl={isPairHl ? 'true' : 'false'}
        data-inspected={isInspected ? 'true' : 'false'}
        {...deltaAttrs}
      >
        <button
          class="plant-open"
          type="button"
          aria-current={isInspected ? 'true' : undefined}
          onClick={() => openRightWing({ kind: 'dossier', id: taxon.id })}
        >
          <PlantThumb taxon={taxon} size={32} />
          <div class="plant-main">
            <span class="plant-name">{fullName}</span>
            {v && (
              <span class={`stamp stamp-${vTone}`}>
                {v.level !== 'unknown' && <Glyph name={verdictGlyphName(v.level)} size={14} />}
                {verdictStampText(v.level)}
              </span>
            )}
            <span class="meta-plain compact-light">{lightSpanLabel(taxon)}</span>
            {otherJobs.length > 0 && (
              <span class="meta-plain compact-roles tnum" title={otherJobs.map(jobLabel).join(' · ')}>
                +{otherJobs.length}
              </span>
            )}
            {toxWord && <span class="tox-flag">{toxWord}</span>}
          </div>
        </button>
        <button
          class="rm-btn"
          type="button"
          aria-label={T('ns.removePlant', { name: fullName })}
          onClick={() => removePlantFromPalette(taxon.id)}
        >
          ×
        </button>
      </div>
    );
  }

  const v50 = rep.verdicts2050.get(taxon.id);
  const hMax = taxon.traits.height_m?.max ?? null;
  const hStr = hMax != null ? `${fmtNum(hMax)} m` : '';
  const pollWarn = pollinationShortWarn(taxon);
  const onSite = v?.alreadyOnSite ?? false;
  const byId = new Map(rep.taxa.map((t) => [t.id, t]));
  const ints = rep.interactions.filter((it) => it.a === taxon.id || it.b === taxon.id);
  const roomReason = v?.reasons.find((r) => r.code === 'room_tall');
  const waterReason = v?.reasons.find((r) => r.code === 'dry_spell_water' || r.code === 'summer_water_est');
  const v50Tone = v50 ? verdictStampTone(v50.level) : 'unk';

  return (
    <div
      class="plant-row"
      data-plant-id={taxon.id}
      data-compact="false"
      data-tox-focus={toxFocus}
      data-pair-hl={isPairHl ? 'true' : 'false'}
      data-inspected={isInspected ? 'true' : 'false'}
      {...deltaAttrs}
    >
      <button
        class="plant-open"
        type="button"
        aria-current={isInspected ? 'true' : undefined}
        onClick={() => openRightWing({ kind: 'dossier', id: taxon.id })}
      >
        <PlantThumb taxon={taxon} size={40} />
        <div class="plant-main">
          <div class="plant-title-line">
            <span class="plant-name">{fullName}</span>
            <span class="plant-bot">{taxon.canonical_name}</span>
          </div>
          <div class="plant-status-line">
            {v && (
              <span class="stamp-group">
                <span class={`stamp stamp-${vTone}`}>
                  {v.level !== 'unknown' && <Glyph name={verdictGlyphName(v.level)} size={15} />}
                  {verdictStampText(v.level)}
                </span>
              </span>
            )}
            {v50 && v50.level !== 'unknown' && (
              <span class={`suffix-2050 ${v50Tone === 'warn' || v50Tone === 'bad' ? v50Tone : ''}`.trim()}>
                · {verdict2050Suffix(v50.level)}
              </span>
            )}
            <span class="meta-plain tnum">{lightSpanLabel(taxon)}{hStr ? ` · ${hStr}` : ''}</span>
            {toxWord && <span class="tox-flag">{toxWord}</span>}
            {pollWarn && <span class="note-plain">{pollWarn}</span>}
            {onSite && <span class="note-ok">{T('ns.alreadyOnSite')}</span>}
            {roomReason && rep.eff.roomLimitM != null && hMax != null && (
              <span class="note-plain">
                {T('ns.board.pruneTag', { h: `${fmtNum(hMax, 0)} m`, lim: `${Math.max(2, Math.round(rep.eff.roomLimitM - 1))} m` })}
              </span>
            )}
            {waterReason && rep.eff.watering === 'rain' && v?.level !== 'fits' && (
              <span class="note-plain">{T('ns.board.summerWaterTag')}</span>
            )}
            {v?.subsoilPhTrap && <span class="note-plain">{T('ns.board.rootCheckTag')}</span>}
            {isPairHl && <span class="note-plain">↔ {T('ns.pair.highlighted')}</span>}
            {ints.slice(0, 2).map((it, idx) => {
              const other = byId.get(it.a === taxon.id ? it.b : it.a);
              const otherName = other ? taxCommonName(other) : '';
              return (
                <span key={idx} class="note-plain">
                  {pairInteractionLabel(it.positive)}{otherName ? `: ${otherName}` : ''}
                </span>
              );
            })}
          </div>
          {otherJobs.length > 0 && (
            <div class="sec-jobs">
              {otherJobs.map((j, idx) => (
                <span key={j} class="sec-job-item">
                  <span aria-hidden="true">{idx === 0 ? '+' : '·'}</span>
                  <Glyph name={jobGlyphName(j)} size={14} />
                  <span>{jobLabel(j)}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      </button>
      <div class="plant-right">
        <MiniYear rep={rep} id={taxon.id} />
      </div>
      <button
        class="rm-btn"
        type="button"
        aria-label={T('ns.removePlant', { name: fullName })}
        onClick={() => removePlantFromPalette(taxon.id)}
      >
        ×
      </button>
    </div>
  );
}

function PulseCard({ rep }: { rep: PaletteReport }) {
  const { counts, coveredJobs, missingJobs, noBackupJobs, crownBudget, robustness, interactions, eff, subsoilTrapCount } = rep;
  const activeScenShort = scenarioShort(nsScenario.value);
  const activeScenLabel = scenarioLabel(nsScenario.value);
  const waterWord = eff.watering === 'rain' ? T('ns.water.rainShort') : eff.watering === 'first-years' ? T('ns.water.firstYears') : T('ns.water.allYear');

  const backupPart = missingJobs.length > 0
    ? P('ns.pulse.jobGaps', missingJobs.length)
    : noBackupJobs.length > 0
      ? T('ns.pulse.noBackup', { n: noBackupJobs.length })
      : T('ns.pulse.allBackedUp');

  const breaksLine = counts.atRisk > 0
    ? `${counts.atRisk} ${T('ns.verdict.atRisk')} (${activeScenShort})`
    : counts.check > 0
      ? `${counts.check} ${T('ns.verdict.check')} (${activeScenShort})`
      : T('ns.pulse.allThrive', { scen: activeScenShort });

  const budgetPill = crownBudget.budgetPct > 300
    ? T('ns.pulse.crownOver', { x: Math.round(crownBudget.budgetPct / 100) })
    : T('ns.pulse.crownBudget', { pct: Math.round(crownBudget.budgetPct), m2: `${Math.round(crownBudget.netPlotM2)} m²` });

  const { weakestPillar } = computeQuatrefoilPillars(rep);
  const weakestLabel = weakestPillar ? pillarLabel(weakestPillar) : null;

  const lightCounts: Record<LightKey, number> = { full_sun: 0, mostly_sun: 0, part_shade: 0, shade: 0, unknown: 0 };
  for (const t of rep.taxa) lightCounts[plantLightKey(t)]++;

  const firstPair = interactions[0];
  const firstPairKey = firstPair ? `${firstPair.a}|${firstPair.b}` : null;
  const pairActive = firstPairKey != null && nsActivePairKey.value === firstPairKey;

  return (
    <section class="pulse-card" aria-label={T('ns.pulse.title')}>
      <div class="pulse-kicker">
        {T('ns.pulse.title')} · {activeScenLabel} · {waterWord}
      </div>
      <h1 class="pulse-h1">
        {T('ns.pulse.headline', { fits: counts.fits, total: counts.total, jobs: coveredJobs, backup: backupPart })}
      </h1>
      <div class="pulse-chips">
        <span class={`pill ${counts.atRisk > 0 ? 'pill-bad' : counts.check > 0 ? 'pill-warn' : 'pill-ok'}`}>
          {breaksLine}
        </span>
        <span class="pill">{budgetPill}</span>
        <button
          type="button"
          class={`pill pill-btn ${robustness.strongPillars < 4 ? 'pill-warn' : 'pill-ok'}`}
          data-weakest-pillar={weakestPillar ?? ''}
          onClick={() => openRightWing({ kind: 'atlas', tab: 'climate' })}
        >
          {T('ns.pulse.robustness', { strong: robustness.strongPillars })}
          {weakestLabel ? ` · ${T('ns.pulse.weakest', { what: weakestLabel })}` : ''} →
        </button>
        {firstPairKey && (
          <button
            type="button"
            class="pill pill-btn pill-warn"
            aria-pressed={pairActive ? 'true' : 'false'}
            onClick={() => { nsActivePairKey.value = pairActive ? null : firstPairKey; }}
          >
            ↔ {interactions.length} {T('ns.pulse.interactions')}
          </button>
        )}
        {subsoilTrapCount > 0 && (
          <span class="pill pill-warn">{T('ns.pulse.subsoilChecks', { n: subsoilTrapCount })}</span>
        )}
        {missingJobs.map((j) => (
          <button
            key={j}
            type="button"
            class="pill pill-btn pill-warn"
            onClick={() => openRightWing({ kind: 'picker', job: j })}
          >
            {T('ns.pulse.gapCta', { job: jobLabel(j) })}
          </button>
        ))}
        {noBackupJobs.map((j) => (
          <button
            key={j}
            type="button"
            class="pill pill-btn pill-warn"
            onClick={() => openRightWing({ kind: 'picker', job: j })}
          >
            {T('ns.pulse.backupCta', { job: jobLabel(j) })}
          </button>
        ))}
      </div>

      <p class="light-summary">
        {T('ns.pulse.prefLight')}: {lightCounts.full_sun} {lightKeyLabel('full_sun').toLowerCase()} · {lightCounts.mostly_sun} {lightKeyLabel('mostly_sun').toLowerCase()} · {lightCounts.part_shade} {lightKeyLabel('part_shade').toLowerCase()} · {lightCounts.shade} {lightKeyLabel('shade').toLowerCase()}
        {lightCounts.unknown > 0 ? ` · ${lightCounts.unknown} ${T('ns.unknown').toLowerCase()}` : ''}
      </p>

      <GuildProfileSvg rep={rep} />

      <div class="job-strip" role="region" aria-label={T('ns.jobs.stripAria')}>
        {rep.jobStats.map((js) => {
          const preview = nsPickerPreview.value;
          const isPreviewJob = preview !== null && preview.jobs.includes(js.job);
          const isActive = nsViewMode.value === 'job' && nsJobFilter.value === js.job;
          const isGapOrNoBackup = js.status !== 'backed_up';
          const sub = js.total === 0
            ? T('ns.jobs.gap')
            : js.total === 1
              ? T('ns.jobs.oneNoBackup')
              : P('ns.jobs.backedUp', js.total);
          return (
            <div
              key={js.job}
              class="job-cell"
              data-job={js.job}
              data-status={js.status === 'backed_up' ? 'ok' : 'gap'}
              data-active={isActive ? 'true' : undefined}
              data-preview-job={isPreviewJob ? 'true' : undefined}
            >
              <button
                type="button"
                class="job-cell-btn"
                aria-pressed={isActive ? 'true' : 'false'}
                onClick={() => toggleJobStripFilter(js.job)}
              >
                <span class="job-cell-name">{jobLabel(js.job)}</span>
                <span class="job-cell-count">{sub}</span>
              </button>
              {isGapOrNoBackup && (
                <button
                  type="button"
                  class="job-cell-add"
                  aria-label={`${T('ns.add')} (${jobLabel(js.job)})`}
                  onClick={() => openRightWing({ kind: 'picker', job: js.job })}
                >
                  + {T('ns.add')}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function GrowingYearCard({ rep }: { rep: PaletteReport }) {
  const rows = rep.taxa.slice(0, 24);
  if (!rows.length) return null;
  const monthLabels = localizedMonthLabels();
  const isSouth = rep.eff.hemisphere === 'S';
  const rng = (a: number, b: number) => `${monthLabels[a]}\u2060–\u2060${monthLabels[b]}`;
  const yearRange = rng(0, 11);
  const seasonLabel = isSouth
    ? T('ns.cal.seasonSouth', {
        year: yearRange,
        summer: rng(11, 1),
        winter: rng(5, 7),
      })
    : T('ns.cal.seasonNorth', {
        year: yearRange,
        spring: rng(2, 4),
        autumn: rng(8, 10),
      });
  const winMonthIdxs = new Set(isSouth ? [4, 5, 6, 7] : [10, 11, 0, 1]);
  const showMildWinter = rep.eff.isMildWinter;
  const mwRangeText = isSouth
    ? `${monthLabels[4]}–${monthLabels[7]}`
    : `${monthLabels[10]}–${monthLabels[1]}`;
  const nowIdx = new Date().getMonth();

  const bloomCnt = Array<number>(12).fill(0);
  const fruitCnt = Array<number>(12).fill(0);
  let unknownCount = 0;
  for (const t of rows) {
    const tr = rep.growingYear.tracks.get(t.id);
    const hasB = (tr?.bloom.length ?? 0) > 0;
    const hasF = (tr?.fruiting.length ?? 0) > 0;
    if (!hasB && !hasF) {
      unknownCount++;
      continue;
    }
    if (tr?.bloom) {
      for (const m of tr.bloom) {
        const idx = MONTHS.indexOf(m);
        if (idx >= 0) bloomCnt[idx]++;
      }
    }
    if (tr?.fruiting) {
      for (const m of tr.fruiting) {
        const idx = MONTHS.indexOf(m);
        if (idx >= 0) fruitCnt[idx]++;
      }
    }
  }
  const maxCnt = Math.max(1, ...bloomCnt, ...fruitCnt);
  const preview = nsPickerPreview.value;
  const previewBloom = preview ? new Set(preview.bloom) : null;
  const previewFruit = preview ? new Set(preview.fruiting) : null;
  const previewPhenoOf = (m: (typeof MONTHS)[number]): 'both' | 'bloom' | 'fruit' | undefined => {
    if (!previewBloom && !previewFruit) return undefined;
    const pb = previewBloom?.has(m) ?? false;
    const pf = previewFruit?.has(m) ?? false;
    return pb && pf ? 'both' : pf ? 'fruit' : pb ? 'bloom' : undefined;
  };

  return (
    <section class="year-card" aria-label={T('ns.cal.title')}>
      <div class="cal-head">
        <div>
          <p class="pulse-kicker">{T('ns.cal.growingYear')} · {seasonLabel}</p>
          <h2 style={{ fontSize: '22px', marginTop: '4px' }}>{T('ns.cal.title')}</h2>
        </div>
        {showMildWinter && (
          <div class="cal-meta">
            <span class="cal-mw-note">
              <span class="cal-mw-swatch" aria-hidden="true" />
              {T('ns.cal.mildWinterWindow', { months: mwRangeText })}
            </span>
          </div>
        )}
      </div>

      <div class="cal-legend">
        <span class="cal-legend-item">
          <Glyph name="bloom" size={16} class="yr-c-bloom" /> {T('ns.cal.bloom')}
        </span>
        <span class="cal-legend-item">
          <Glyph name="fruit" size={16} class="yr-c-fruit" /> {T('ns.cal.fruit')}
        </span>
        <span class="cal-legend-item">
          <Glyph name="bloom-fruit" size={16} /> {T('ns.cal.both')}
        </span>
      </div>

      <p class="cal-scroll-hint">{T('ns.cal.scrollHint')}</p>

      <div class="year-scroll" tabIndex={0} role="region" aria-label={T('ns.cal.title')}>
        <table class="year-table">
          <colgroup>
            <col class="col-species" />
            {MONTHS.map((m) => <col key={m} class="col-month" />)}
          </colgroup>
          <thead>
            <tr>
              <th scope="col" class="col-sp-head">{T('ns.cal.speciesCol')}</th>
              {MONTHS.map((m, idx) => {
                const isMw = showMildWinter && winMonthIdxs.has(idx);
                const isNow = idx === nowIdx;
                const cls = [isMw ? 'yr-mw' : '', isNow ? 'yr-now' : ''].filter(Boolean).join(' ') || undefined;
                return (
                  <th
                    key={m}
                    scope="col"
                    class={cls}
                    data-preview-pheno={previewPhenoOf(m)}
                    aria-current={isNow ? 'date' : undefined}
                  >
                    {isNow && <span class="yr-now-tag">{T('ns.cal.thisMonth')}</span>}
                    {monthLabels[idx]}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            <tr class="yr-summary-row">
              <th scope="row">
                {T('ns.cal.seasonSummary')}
                <div class="yr-sum-legend">
                  <span class="yr-c-bloom">
                    <Glyph name="bloom" size={14} class="yr-c-bloom" /> {T('ns.cal.bloom')}
                  </span>
                  <span class="yr-c-fruit">
                    <Glyph name="fruit" size={14} class="yr-c-fruit" /> {T('ns.cal.fruit')}
                  </span>
                </div>
                {unknownCount > 0 && (
                  <span class="yr-sum-unrec">{P('ns.cal.speciesUnknown', unknownCount)}</span>
                )}
              </th>
              {MONTHS.map((m, idx) => {
                const b = bloomCnt[idx];
                const f = fruitCnt[idx];
                const bh = b > 0 ? Math.max(4, Math.round((b / maxCnt) * 20)) : 1;
                const fh = f > 0 ? Math.max(4, Math.round((f / maxCnt) * 20)) : 1;
                const sumText = `${b} ${T('ns.cal.bloom').toLowerCase()}, ${f} ${T('ns.cal.fruit').toLowerCase()}`;
                return (
                  <td key={m} class="yr-sum-cell" data-preview-pheno={previewPhenoOf(m)}>
                    <div class="yr-sum-bars" aria-hidden="true">
                      <span class={b === 0 ? 'yr-sum-bar bloom zero' : 'yr-sum-bar bloom'} style={{ height: `${bh}px` }} />
                      <span class={f === 0 ? 'yr-sum-bar fruit zero' : 'yr-sum-bar fruit'} style={{ height: `${fh}px` }} />
                    </div>
                    <div class="yr-sum-counts" aria-hidden="true">
                      <span class={b > 0 ? 'cnt cnt-bloom' : 'cnt cnt-zero'}>{b}</span>
                      <span class={f > 0 ? 'cnt cnt-fruit' : 'cnt cnt-zero'}>{f}</span>
                    </div>
                    <span class="sr-only">{sumText}</span>
                  </td>
                );
              })}
            </tr>

            {rows.map((p) => {
              const tr = rep.growingYear.tracks.get(p.id);
              const b = new Set(tr?.bloom ?? []);
              const f = new Set(tr?.fruiting ?? []);
              const hasB = b.size > 0;
              const hasF = f.size > 0;
              const spName = taxCommonName(p);

              if (!hasB && !hasF) {
                return (
                  <tr key={p.id} class="yr-species-row">
                    <th scope="row">{spName}</th>
                    <td colSpan={12} class="yr-unrec-cell">
                      {T('ns.cal.bloomFruitUnknown')}
                    </td>
                  </tr>
                );
              }

              const states: CalCellState[] = MONTHS.map((m) =>
                b.has(m) && f.has(m) ? 'both' : f.has(m) ? 'fruit' : b.has(m) ? 'bloom' : '',
              );
              const runs = computeCalendarRuns(states);
              const partialNote = !hasB ? T('ns.cal.bloomUnknown') : !hasF ? T('ns.cal.fruitUnknown') : null;

              return (
                <tr key={p.id} class="yr-species-row">
                  <th scope="row">
                    {spName}
                    {partialNote && <span class="yr-sp-note">{partialNote}</span>}
                  </th>
                  {states.map((st, idx) => {
                    const isMw = showMildWinter && winMonthIdxs.has(idx);
                    const isNow = idx === nowIdx;
                    const r = runs[idx];
                    const gName = st === 'both' ? 'bloom-fruit' : st || null;
                    const stateWord = st === 'both' ? T('ns.cal.both') : st === 'fruit' ? T('ns.cal.fruit') : st === 'bloom' ? T('ns.cal.bloom') : '';
                    const cellCls = ['yr-cell', isMw ? 'yr-mw' : '', isNow ? 'yr-now' : ''].filter(Boolean).join(' ');
                    return (
                      <td key={MONTHS[idx]} class={cellCls} data-k={st || 'none'}>
                        {st && <span class={`yr-ribbon ${st} ${r.seg}`.trim()} aria-hidden="true" />}
                        {gName && r.peak && (
                          <span class="yr-peak-glyph" aria-hidden="true">
                            <Glyph
                              name={gName}
                              size={14}
                              class={st === 'bloom' ? 'yr-c-bloom' : st === 'fruit' ? 'yr-c-fruit' : undefined}
                            />
                          </span>
                        )}
                        {stateWord && <span class="sr-only">{stateWord}</span>}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

const ALL_JOBS_PREVIEW_CAP = 6;

function needsAttentionFor(rep: PaletteReport, id: PlantId): boolean {
  const lvl = rep.verdicts.get(id)?.level;
  return lvl === 'at_risk' || lvl === 'check';
}

function sortJobMembers(arr: readonly Taxon[], rep: PaletteReport, kidsPets: boolean): Taxon[] {
  const toxRank = (p: Taxon) => {
    const s = toxicityStatusOf(p).status;
    return s === 'toxic' ? 0 : s === 'unknown' ? 1 : 2;
  };
  const attnRank = (p: Taxon) => {
    const lvl = rep.verdicts.get(p.id)?.level;
    return lvl === 'at_risk' ? 0 : lvl === 'check' ? 1 : 2;
  };
  return [...arr].sort((a, b) => {
    if (kidsPets) {
      const td = toxRank(a) - toxRank(b);
      if (td !== 0) return td;
    }
    const ad = attnRank(a) - attnRank(b);
    if (ad !== 0) return ad;
    const jd = jobsOf(a).length - jobsOf(b).length;
    if (jd !== 0) return jd;
    return taxCommonName(a).localeCompare(taxCommonName(b));
  });
}

function FocusedJobSection({
  job,
  rep,
  q,
  filterFn,
  kidsPets,
  isCompact,
}: {
  job: JobId;
  rep: PaletteReport;
  q: string;
  filterFn: (p: Taxon) => boolean;
  kidsPets: boolean;
  isCompact: boolean;
}) {
  const allInJob = rep.taxa.filter((t) => jobsOf(t).includes(job));
  const jobMatching = sortJobMembers(allInJob.filter(filterFn), rep, kidsPets);
  const isFoodJob = job === 'feeds_you';
  const attentionCount = jobMatching.filter((p) => needsAttentionFor(rep, p.id)).length;
  const multiRoleCount = jobMatching.filter((p) => jobsOf(p).length > 1).length;
  const foodOnlyCount = jobMatching.filter((p) => jobsOf(p).length === 1).length;
  const alsoEdibleCount = jobMatching.filter((p) => jobsOf(p).includes('feeds_you')).length;
  const supportOnlyCount = jobMatching.filter((p) => !jobsOf(p).includes('feeds_you')).length;

  const rawSub = nsJobSubFilter.value;
  const subFilter: NsJobSubFilter =
    rawSub === 'needs_attention' && attentionCount === 0
      ? 'all'
      : isFoodJob && (rawSub === 'also_edible' || rawSub === 'support_only')
        ? 'all'
        : !isFoodJob && (rawSub === 'multi_role' || rawSub === 'food_only')
          ? 'all'
          : rawSub;

  const subFiltered = jobMatching.filter((p) => {
    if (subFilter === 'all') return true;
    if (subFilter === 'needs_attention') return needsAttentionFor(rep, p.id);
    if (subFilter === 'multi_role') return jobsOf(p).length > 1;
    if (subFilter === 'food_only') return jobsOf(p).length === 1;
    if (subFilter === 'also_edible') return jobsOf(p).includes('feeds_you');
    return !jobsOf(p).includes('feeds_you');
  });

  const visibleCount = nsJobVisibleCount.value;
  const visibleRows = subFiltered.slice(0, visibleCount);
  const remaining = Math.max(0, subFiltered.length - visibleRows.length);
  const nextBatch = Math.min(JOB_BATCH_SIZE, remaining);

  const chips: { id: NsJobSubFilter; label: string }[] = isFoodJob
    ? [
        { id: 'all', label: T('ns.jobs.subAll', { n: jobMatching.length }) },
        { id: 'multi_role', label: T('ns.jobs.subMultiRole', { n: multiRoleCount }) },
        { id: 'food_only', label: T('ns.jobs.subFoodOnly', { n: foodOnlyCount }) },
      ]
    : [
        { id: 'all', label: T('ns.jobs.subAll', { n: jobMatching.length }) },
        { id: 'also_edible', label: T('ns.jobs.subAlsoEdible', { n: alsoEdibleCount }) },
        { id: 'support_only', label: T('ns.jobs.subSupportOnly', { n: supportOnlyCount }) },
      ];
  if (attentionCount > 0) {
    chips.push({ id: 'needs_attention', label: T('ns.jobs.subNeedsAttention', { n: attentionCount }) });
  }

  return (
    <section class="job-group job-group-focused" id={`job-${job}`} data-job={job}>
      <div class="job-focus-head">
        <div class="job-focus-left">
          <button
            type="button"
            class="btn-ghost btn-sm job-back-btn"
            onClick={() => focusJobFilter(null)}
          >
            ← {T('ns.jobs.allJobs')}
          </button>
          <div class="job-focus-title-wrap">
            <h2>
              <Glyph name={jobGlyphName(job)} size={17} />
              <span>{jobLabel(job)}</span>
            </h2>
            <span class="job-group-meta tnum">
              {T('ns.jobs.sectionMeta', {
                count: P('ns.board.speciesCount', subFiltered.length),
                target: JOB_TARGETS[job],
              })}
            </span>
          </div>
        </div>
        <button
          type="button"
          class="btn-ghost btn-sm job-focus-add"
          onClick={() => openRightWing({ kind: 'picker', job })}
        >
          + {T('ns.add')}
        </button>
      </div>

      {jobMatching.length > 0 && (
        <div class="job-subfilters" role="group" aria-label={T('ns.jobs.subFilterAria')}>
          {chips.map((c) => (
            <button
              key={c.id}
              type="button"
              class="job-subchip tnum"
              data-subfilter={c.id}
              aria-pressed={subFilter === c.id ? 'true' : 'false'}
              onClick={() => setJobSubFilter(c.id)}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}

      {allInJob.length === 0 ? (
        <div class="land-alert" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
          <span>{T('ns.jobs.noneYet')}</span>
          <button
            type="button"
            class="btn-ghost"
            onClick={() => openRightWing({ kind: 'picker', job })}
          >
            + {T('ns.add')} ({jobLabel(job)})
          </button>
        </div>
      ) : jobMatching.length === 0 && q ? (
        <div class="arrival-card" style={{ textAlign: 'center', justifyItems: 'center' }} role="status">
          <p>{T('ns.board.noFilterMatch', { q: nsSearch.value.trim() })}</p>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
            <button
              type="button"
              class="btn-ghost"
              onClick={() => {
                nsSearch.value = '';
                nsJobVisibleCount.value = JOB_BATCH_SIZE;
              }}
            >
              {T('ns.board.clearFilter')}
            </button>
            <button type="button" class="btn-ghost" onClick={() => focusJobFilter(null)}>
              ← {T('ns.jobs.allJobs')}
            </button>
          </div>
        </div>
      ) : subFiltered.length === 0 ? (
        <div class="land-alert" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }} role="status">
          <span>{T('ns.jobs.subEmpty', { job: jobLabel(job) })}</span>
          <button type="button" class="btn-ghost btn-sm" onClick={() => setJobSubFilter('all')}>
            {T('ns.jobs.showAllInJob')}
          </button>
        </div>
      ) : (
        <>
          {visibleRows.map((p) => (
            <PlantRow key={`${job}-${p.id}`} taxon={p} rep={rep} activeJobId={job} compact={isCompact} />
          ))}
          {remaining > 0 && (
            <div class="job-load-more">
              <span class="small muted tnum">
                {T('ns.jobs.showingOf', { shown: visibleRows.length, total: subFiltered.length })}
              </span>
              <button
                type="button"
                class="btn-ghost job-load-more-btn"
                onClick={() => { nsJobVisibleCount.value += JOB_BATCH_SIZE; }}
              >
                {T('ns.jobs.showMore', { n: nextBatch })}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export function DesignBoard({ rep }: { rep: PaletteReport }) {
  const viewMode = nsViewMode.value;
  const kidsPets = nsKidsPets.value;
  const activeJob = nsJobFilter.value;
  const collapsedJobs = nsCollapsedJobs.value;
  const densityPref = nsRowDensity.value;
  const q = nsSearch.value.trim().toLowerCase();
  const unrecognized = nsUnrecognizedPlants.value;
  const nonSpecies = nsNonSpeciesEntries.value;

  const filterFn = (p: Taxon) => !q || taxCommonName(p).toLowerCase().includes(q) || p.canonical_name.toLowerCase().includes(q);
  const toxSort = (arr: readonly Taxon[]) => {
    if (!kidsPets) return [...arr];
    const rank = (p: Taxon) => {
      const s = toxicityStatusOf(p).status;
      return s === 'toxic' ? 0 : s === 'unknown' ? 1 : 2;
    };
    return [...arr].sort((a, b) => rank(a) - rank(b));
  };

  const filtered = toxSort(rep.taxa.filter(filterFn));
  const isCompact = rep.taxa.length >= 10 && (densityPref === 'compact' || (densityPref === 'auto' && rep.taxa.length >= 20));
  const showDensityToggle = viewMode === 'job' && rep.taxa.length >= 10;
  const cardStateAttrs = (id: PlantId) => {
    const inspected = nsDrawer.value?.kind === 'dossier' && nsDrawer.value.id === id;
    const deltaSeq = nsVerdictDeltaIds.value.get(id) ?? 0;
    return {
      'data-inspected': inspected ? 'true' : 'false',
      'data-verdict-delta': deltaSeq ? 'true' : undefined,
      'data-verdict-delta-pulse': deltaSeq ? (deltaSeq % 2 === 0 ? 'b' : 'a') : undefined,
      'aria-current': inspected ? ('true' as const) : undefined,
    };
  };
  const toxCount = rep.taxa.filter((p) => toxicityStatusOf(p).status === 'toxic').length;
  const unkToxCount = rep.taxa.filter((p) => toxicityStatusOf(p).status === 'unknown').length;
  const safeToxCount = rep.taxa.filter((p) => toxicityStatusOf(p).status === 'not_toxic').length;

  // A5 Sun x Succession grouping — placed by ecological niche stratum (placements.stratum -> plants.default_stratum; light fallback)
  const byLight: Record<LightKey, Taxon[]> = { full_sun: [], mostly_sun: [], part_shade: [], shade: [], unknown: [] };
  for (const t of filtered) byLight[plantNicheLightKey(t)].push(t);
  const activeLights: LightKey[] = ['full_sun', 'mostly_sun', 'part_shade', 'shade'];
  if (byLight.unknown.length > 0) activeLights.push('unknown');

  const stratumInkVar = (l: LightKey): string => {
    if (l === 'full_sun') return 'var(--sun-full-ink)';
    if (l === 'mostly_sun') return 'var(--sun-mostly-ink)';
    if (l === 'part_shade') return 'var(--sun-part-ink)';
    if (l === 'shade') return 'var(--sun-shade-ink)';
    return 'var(--text-secondary)';
  };
  const stratumBgVar = (l: LightKey): string => {
    if (l === 'full_sun') return 'var(--sun-full-bg)';
    if (l === 'mostly_sun') return 'var(--sun-mostly-bg)';
    if (l === 'part_shade') return 'var(--sun-part-bg)';
    if (l === 'shade') return 'var(--sun-shade-bg)';
    return 'var(--surface-alt)';
  };

  return (
    <>
      <PulseCard rep={rep} />

      {kidsPets && (
        <div class="return-banner" style={{ margin: 0 }}>
          <span>
            {T('ns.board.toxLensBanner', { tox: toxCount, unk: unkToxCount, safe: safeToxCount })}
          </span>
          <button type="button" class="proto-btn" onClick={() => { nsKidsPets.value = false; }}>
            {T('ns.board.toxLensOff')}
          </button>
        </div>
      )}

      <div class="board-bar">
        <div class="seg" role="group" aria-label={T('ns.view.label')}>
          <button type="button" aria-pressed={viewMode === 'job' ? 'true' : 'false'} onClick={() => { nsViewMode.value = 'job'; }}>
            {T('ns.view.job')}
          </button>
          <button type="button" aria-pressed={viewMode === 'matrix' ? 'true' : 'false'} onClick={() => { nsViewMode.value = 'matrix'; }}>
            {T('ns.view.matrix')}
          </button>
          <button type="button" aria-pressed={viewMode === 'grid' ? 'true' : 'false'} onClick={() => { nsViewMode.value = 'grid'; }}>
            {T('ns.view.grid')}
          </button>
        </div>

        <div class="board-filters">
          <label class="sr-only" for="palette-filter">{T('ns.board.filterPlaceholder')}</label>
          <input
            id="palette-filter"
            class="filter-input"
            type="search"
            placeholder={T('ns.board.filterPlaceholder')}
            value={nsSearch.value}
            onInput={(e) => {
              nsSearch.value = (e.target as HTMLInputElement).value;
              nsJobVisibleCount.value = JOB_BATCH_SIZE;
            }}
          />
          {showDensityToggle && (
            <div class="seg density-seg" role="group" aria-label={T('ns.board.densityLabel')}>
              <button
                type="button"
                aria-pressed={isCompact ? 'true' : 'false'}
                onClick={() => { nsRowDensity.value = 'compact'; }}
              >
                {T('ns.board.densityCompact')}
              </button>
              <button
                type="button"
                aria-pressed={!isCompact ? 'true' : 'false'}
                onClick={() => { nsRowDensity.value = 'detailed'; }}
              >
                {T('ns.board.densityDetailed')}
              </button>
            </div>
          )}
          <button
            type="button"
            class="btn-ghost"
            aria-pressed={kidsPets ? 'true' : 'false'}
            onClick={() => { nsKidsPets.value = !kidsPets; }}
          >
            {kidsPets ? T('ns.board.toxLensOn') : T('ns.kidsPets')}
          </button>
        </div>
      </div>

      {(unrecognized.length > 0 || nonSpecies.length > 0) && (
        <section class="unrec-card" aria-label={T('ns.unrec.cardAria')}>
          <div class="unrec-head">
            <h2 class="unrec-title">
              {unrecognized.length > 0
                ? P('ns.unrec.heading', unrecognized.length)
                : T('ns.unrec.nonSpeciesOnlyHeading', { n: nonSpecies.length })}
            </h2>
            <p class="small muted">{T('ns.unrec.sub')}</p>
          </div>
          {unrecognized.length > 0 && (
            <ul class="unrec-list">
              {unrecognized.map((u) => (
                <li key={u.canonical_name} class="unrec-row">
                  <div class="unrec-main">
                    <span class="unrec-bot">{u.canonical_name}</span>
                    {u.common_name && <span class="small muted">({u.common_name})</span>}
                    <span class="stamp stamp-unk">{T('ns.unrec.badge')}</span>
                  </div>
                  <div class="unrec-acts">
                    <button
                      type="button"
                      class="btn-ghost btn-sm"
                      onClick={() => void openPickerForGenus(u.canonical_name)}
                    >
                      {T('ns.unrec.findSimilar')}
                    </button>
                    <button
                      type="button"
                      class="rm-btn"
                      aria-label={T('ns.removePlant', { name: u.canonical_name })}
                      onClick={() => {
                        const removed = removeUnrecognizedPlant(u.canonical_name);
                        if (removed) {
                          showNsToast(
                            T('ns.dossier.removedToast', { plant: removed.canonical_name }),
                            () => restoreUnrecognizedPlant(removed),
                          );
                        }
                      }}
                    >
                      ×
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {nonSpecies.length > 0 && (
            <p class="small muted unrec-nonspecies">
              {T('ns.unrec.nonSpeciesNote', { n: nonSpecies.length })}
            </p>
          )}
        </section>
      )}

      {rep.taxa.length === 0 ? (
        <div class="arrival-card" style={{ textAlign: 'center', justifyItems: 'center' }}>
          <p>{T('ns.emptyPalette')}</p>
          <button type="button" class="btn-primary" onClick={() => openRightWing({ kind: 'picker', job: 'all' })}>
            + {T('ns.addPlant')}
          </button>
        </div>
      ) : q && filtered.length === 0 && (viewMode === 'job' || viewMode === 'grid') ? (
        <div class="arrival-card" style={{ textAlign: 'center', justifyItems: 'center' }} role="status">
          <p>{T('ns.board.noFilterMatch', { q: nsSearch.value.trim() })}</p>
          <button type="button" class="btn-ghost" onClick={() => { nsSearch.value = ''; }}>
            {T('ns.board.clearFilter')}
          </button>
        </div>
      ) : viewMode === 'job' ? (
        activeJob !== null ? (
          <FocusedJobSection
            job={activeJob}
            rep={rep}
            q={q}
            filterFn={filterFn}
            kidsPets={kidsPets}
            isCompact={isCompact}
          />
        ) : (
          <>
            {rep.jobStats.map((js) => {
              const allInJob = rep.taxa.filter((t) => jobsOf(t).includes(js.job));
              const list = sortJobMembers(allInJob.filter(filterFn), rep, kidsPets);
              if (list.length === 0 && q) return null;
              const isCollapsed = !q && collapsedJobs.has(js.job);
              const previewCap = q ? list.length : ALL_JOBS_PREVIEW_CAP;
              const visible = list.slice(0, previewCap);
              const hasMore = !q && list.length > previewCap;
              return (
                <section
                  key={js.job}
                  class="job-group"
                  id={`job-${js.job}`}
                  data-job={js.job}
                  data-collapsed={isCollapsed ? 'true' : 'false'}
                >
                  <div class="job-group-head">
                    <h2>
                      {q ? (
                        <span class="job-group-heading">
                          <Glyph name={jobGlyphName(js.job)} size={16} />
                          <span>{jobLabel(js.job)}</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          class="job-group-toggle"
                          aria-expanded={isCollapsed ? 'false' : 'true'}
                          aria-controls={!isCollapsed ? `job-body-${js.job}` : undefined}
                          onClick={() => toggleJobCollapsed(js.job)}
                        >
                          <span class="job-chevron" aria-hidden="true">{isCollapsed ? '▸' : '▾'}</span>
                          <Glyph name={jobGlyphName(js.job)} size={16} />
                          <span>{jobLabel(js.job)}</span>
                        </button>
                      )}
                    </h2>
                    <span class="job-group-meta tnum">
                      {T('ns.jobs.sectionMeta', {
                        count: P('ns.board.speciesCount', list.length),
                        target: JOB_TARGETS[js.job],
                      })}
                    </span>
                  </div>
                  {!isCollapsed && (
                    <div class="job-group-body" id={`job-body-${js.job}`}>
                      {visible.length > 0 ? (
                        <>
                          {visible.map((p) => (
                            <PlantRow key={`${js.job}-${p.id}`} taxon={p} rep={rep} activeJobId={js.job} compact={isCompact} />
                          ))}
                          {hasMore && (
                            <button
                              type="button"
                              class="job-view-all-btn"
                              onClick={() => focusJobFilter(js.job)}
                            >
                              {T('ns.jobs.viewAll', { n: list.length })}
                            </button>
                          )}
                        </>
                      ) : (
                        <div class="land-alert" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
                          <span>{T('ns.jobs.noneYet')}</span>
                          <button
                            type="button"
                            class="btn-ghost"
                            onClick={() => openRightWing({ kind: 'picker', job: js.job })}
                          >
                            + {T('ns.add')} ({jobLabel(js.job)})
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </section>
              );
            })}
          </>
        )
      ) : viewMode === 'matrix' ? (
        <section class="matrix-wrap" aria-label={T('ns.view.matrix')}>
          <div>
            <p class="pulse-kicker">{T('ns.matrix.kicker')}</p>
            <p class="small muted">{T('ns.matrix.sub')}</p>
          </div>
          <p class="cal-scroll-hint">{T('ns.matrix.scrollHint')}</p>
          <div class="matrix-scroll" tabIndex={0} role="region" aria-label={T('ns.view.matrix')}>
            <div class="matrix-grid">
              <div class="matrix-head">
                <div class="m-hcell first">{T('ns.matrix.nicheCol')}</div>
                {PHASE_LIST.map((ph, i) => (
                  <div key={ph} class="m-hcell">
                    <Glyph name={PHASE_GLYPHS[i]} size={16} />
                    <span class="tnum">{phaseYearLabel(ph)}</span>
                    <span class="m-hsub">{phaseWordLabel(ph)}</span>
                  </div>
                ))}
              </div>
              {activeLights.map((l) => {
                const list = byLight[l];
                const known = list
                  .filter((p) => p.phases != null)
                  .sort((a, b) => phaseOrd(a.phases!.start) - phaseOrd(b.phases!.start) || phaseOrd(b.phases!.end) - phaseOrd(a.phases!.end) || taxCommonName(a).localeCompare(taxCommonName(b)));
                const unk = list.filter((p) => p.phases == null);
                const inkCol = stratumInkVar(l);
                const bgCol = stratumBgVar(l);
                return (
                  <div key={l} class="m-row">
                    <div class="m-stratum">
                      <span class="m-stratum-lbl" style={{ color: inkCol }}>{lightKeyLabel(l)}</span>
                      <span class="m-stratum-sub tnum">{P('ns.board.speciesCount', list.length)}</span>
                    </div>
                    <div class="m-lanes">
                      {known.length === 0 && unk.length === 0 && (
                        <span class="small muted" style={{ gridColumn: '1 / 8', padding: '6px 4px' }}>
                          {T('ns.board.openNiche')}
                        </span>
                      )}
                      {known.slice(0, 24).map((p, idx) => {
                        const v = rep.verdicts.get(p.id);
                        const cStart = phaseOrd(p.phases!.start) + 1;
                        const cEnd = Math.max(cStart + 1, phaseOrd(p.phases!.end) + 2);
                        const fullName = taxCommonName(p);
                        const spanStr = phaseSpanText(p);
                        const showPrefSun = prefersFullSunNote(p, l);
                        const vTone = v ? verdictStampTone(v.level) : 'unk';
                        return (
                          <button
                            key={p.id}
                            type="button"
                            class="ribbon-btn"
                            {...cardStateAttrs(p.id)}
                            style={{ gridColumn: `${cStart} / ${cEnd}`, gridRow: idx + 1 }}
                            aria-label={`${fullName} · ${spanStr} · ${v ? verdictStampText(v.level) : ''}`}
                            onClick={() => openRightWing({ kind: 'dossier', id: p.id })}
                          >
                            <div class="ribbon-head">
                              {v && v.level !== 'unknown' && (
                                <Glyph
                                  name={verdictGlyphName(v.level)}
                                  size={14}
                                  class={`stamp-${vTone}`}
                                />
                              )}
                              <span class="ribbon-name">{fullName}</span>
                              {showPrefSun && <span class="ribbon-note">{T('ns.matrix.prefersFullSun')}</span>}
                              <span class="ribbon-span tnum">{spanStr}</span>
                            </div>
                            <svg class="ribbon-wedge" viewBox="0 0 100 11" preserveAspectRatio="none" aria-hidden="true">
                              <polygon
                                points="0,4.5 100,1 100,10 0,6.5"
                                fill={bgCol}
                                stroke={inkCol}
                                stroke-opacity="0.5"
                                stroke-width="1"
                                vector-effect="non-scaling-stroke"
                              />
                            </svg>
                          </button>
                        );
                      })}
                      {unk.length > 0 && (
                        <div class="matrix-unk-row">
                          <span class="small muted" style={{ alignSelf: 'center', fontWeight: 600 }}>
                            {T('ns.board.stageUnknown')}:
                          </span>
                          {unk.slice(0, 12).map((p) => {
                            const v = rep.verdicts.get(p.id);
                            return (
                              <button
                                key={p.id}
                                type="button"
                                class="proto-btn"
                                onClick={() => openRightWing({ kind: 'dossier', id: p.id })}
                              >
                                {taxCommonName(p)}{v ? ` · ${verdictStampText(v.level)}` : ''}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      ) : (
        <div class="photo-grid">
          {filtered.slice(0, 48).map((p) => {
            const v = rep.verdicts.get(p.id);
            const url = p.image?.url ?? null;
            return (
              <button
                key={p.id}
                type="button"
                class="photo-card"
                {...cardStateAttrs(p.id)}
                onClick={() => openRightWing({ kind: 'dossier', id: p.id })}
              >
                {url ? (
                  <img src={url} width={200} height={150} alt="" loading="lazy" />
                ) : (
                  <div style={{ width: '100%', height: '140px', background: 'var(--surface-alt)', display: 'grid', placeItems: 'center', fontWeight: 600, color: 'var(--text-muted)' }}>
                    {(taxCommonName(p)[0] ?? '?').toUpperCase()}
                  </div>
                )}
                <div class="photo-card-body">
                  <strong>{taxCommonName(p)}</strong>
                  <span class="small muted" style={{ fontStyle: 'italic' }}>{p.canonical_name}</span>
                  {v && (
                    <span class={`stamp stamp-${verdictStampTone(v.level)}`} style={{ justifySelf: 'start' }}>
                      {v.level !== 'unknown' && <Glyph name={verdictGlyphName(v.level)} size={14} />}
                      {verdictStampText(v.level)}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      <GrowingYearCard rep={rep} />
    </>
  );
}
