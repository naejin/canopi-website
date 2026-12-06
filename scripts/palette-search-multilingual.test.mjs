// Multilingual plant search unit tests (src/islands/palette/data/search.ts):
// verifies accent folding, œ/æ ligatures, Katakana↔Hiragana, Cyrillic ё, multi-word queries,
// alternates & synonyms with whyLines, relevance ordering, and 1-edit typo fallback.
import test from 'node:test';
import assert from 'node:assert/strict';
import { foldSearch, releaseIndex, whyLines } from '../src/islands/palette/data/search.ts';

const SAMPLE = [
  {
    id: 'quercus-robur',
    canonical: 'Quercus robur',
    names: { en: 'English oak', fr: 'Chêne pédonculé', de: 'Stieleiche', es: 'Roble común', pt: 'Carvalho-alvarinho', ru: 'Дуб черешчатый' },
    other: [{ lang: 'fr', text: 'Chêne blanc' }, { lang: 'en', text: 'Pedunculate oak' }],
    synonyms: ['Quercus pedunculata'],
  },
  {
    id: 'quercus-alba',
    canonical: 'Quercus alba',
    names: { en: 'White oak', fr: 'Chêne blanc d’Amérique' },
  },
  {
    id: 'castanea-sativa',
    canonical: 'Castanea sativa',
    names: { en: 'Sweet chestnut', fr: 'Châtaignier commun', es: 'Castaño', pt: 'Castanheiro', ja: 'ヨーロッパグリ' },
    other: [{ lang: 'fr', text: 'Marronnier comestible' }, { lang: 'en', text: 'Spanish chestnut' }],
  },
  {
    id: 'prunus-persica',
    canonical: 'Prunus persica',
    names: { en: 'Peach', fr: 'Pêcher', es: 'Melocotonero' },
  },
  {
    id: 'annona-reticulata',
    canonical: 'Annona reticulata',
    names: { en: 'Custard apple', fr: 'Cœur-de-bœuf' },
  },
  {
    id: 'prunus-avium',
    canonical: 'Prunus avium',
    names: { en: 'Sweet cherry', de: 'Süßkirsche', fr: 'Merisier' },
  },
  {
    id: 'malus-domestica',
    canonical: 'Malus domestica',
    names: { en: 'Apple', pt: 'Maçã', ja: 'リンゴ', fr: 'Pommier' },
  },
  {
    id: 'pinus-pinea',
    canonical: 'Pinus pinea',
    names: { en: 'Stone pine', es: 'Pino piñonero', fr: 'Pin parasol' },
    other: [{ lang: 'es', text: 'Piñón' }],
  },
  {
    id: 'betula-pendula',
    canonical: 'Betula pendula',
    names: { en: 'Silver birch', ru: 'Берёза повислая', fr: 'Bouleau verruqueux' },
  },
  {
    id: 'corylus-avellana',
    canonical: 'Corylus avellana',
    names: { en: 'Hazelnut', fr: 'Noisetier commun' },
    other: [{ lang: 'en', text: 'Filbert' }],
  },
];

test('foldSearch folds accents, œ/æ ligatures, German ß, Cyrillic ё, and Japanese Katakana→Hiragana', () => {
  assert.equal(foldSearch('Chêne pédonculé'), 'chene pedoncule');
  assert.equal(foldSearch('Cœur-de-bœuf'), 'coeur de boeuf');
  assert.equal(foldSearch('Æsculus'), 'aesculus');
  assert.equal(foldSearch('Süßkirsche'), 'susskirsche');
  assert.equal(foldSearch('Maçã'), 'maca');
  assert.equal(foldSearch('Piñón'), 'pinon');
  assert.equal(foldSearch('Берёза'), 'береза');
  assert.equal(foldSearch('リンゴ'), foldSearch('りんご'));
});

test('accent-insensitive search works across FR, DE, PT, ES, RU, and JA', () => {
  const fr = releaseIndex({ names: SAMPLE, lang: 'fr' });
  assert.ok(fr('chene').some((h) => h.id === 'quercus-robur'));
  assert.ok(fr('chataignier').some((h) => h.id === 'castanea-sativa'));
  assert.ok(fr('pecher').some((h) => h.id === 'prunus-persica'));
  assert.ok(fr('coeur').some((h) => h.id === 'annona-reticulata'));

  const de = releaseIndex({ names: SAMPLE, lang: 'de' });
  assert.ok(de('susskirsche').some((h) => h.id === 'prunus-avium'));

  const pt = releaseIndex({ names: SAMPLE, lang: 'pt' });
  assert.ok(pt('maca').some((h) => h.id === 'malus-domestica'));

  const es = releaseIndex({ names: SAMPLE, lang: 'es' });
  assert.ok(es('pinon').some((h) => h.id === 'pinus-pinea'));

  const ru = releaseIndex({ names: SAMPLE, lang: 'ru' });
  assert.ok(ru('береза').some((h) => h.id === 'betula-pendula'));

  const ja = releaseIndex({ names: SAMPLE, lang: 'ja' });
  assert.ok(ja('りんご').some((h) => h.id === 'malus-domestica'));
});

test('multi-word reversed order, alternates, synonyms, and whyLines work as expected', () => {
  const en = releaseIndex({ names: SAMPLE, lang: 'en' });
  assert.equal(en('oak white')[0]?.id, 'quercus-alba');

  const filbert = en('filbert');
  assert.equal(filbert[0]?.id, 'corylus-avellana');
  assert.equal(whyLines(filbert[0])[0]?.key, 'consortium.find.why.alternate');

  const syn = en('Quercus pedunculata');
  assert.equal(syn[0]?.id, 'quercus-robur');
  assert.equal(whyLines(syn[0])[0]?.key, 'consortium.find.why.synonym');

  // Displayed primary name should not emit a redundant why line.
  const direct = en('Hazelnut');
  assert.equal(whyLines(direct[0]).length, 0);
});

test('1-edit typo fallback finds close spellings when exact search returns 0 hits', () => {
  const fr = releaseIndex({ names: SAMPLE, lang: 'fr' });
  assert.equal(fr('chataigner').length, 0);
  const closeFr = fr.close('chataigner', true);
  assert.ok(closeFr.some((h) => h.id === 'castanea-sativa'));

  const en = releaseIndex({ names: SAMPLE, lang: 'en' });
  assert.equal(en('chesnut').length, 0);
  const closeEn = en.close('chesnut', true);
  assert.ok(closeEn.some((h) => h.id === 'castanea-sativa'));
});
