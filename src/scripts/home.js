// Home page entry: shared chrome, hero watercolor reveal, scroll-cue & reveal choreography,
// and interactive Plate 1 (6-strata elevation) & Plate 2 (top-down planting plan).
import { initChrome } from './chrome.js';
import { initHeroReveal } from './hero-reveal.js';
import { text } from './page-data.js';

const params = new URLSearchParams(location.search);
const hero = initHeroReveal();
initChrome({ onThemeChange: () => hero.refresh() });

// Fade botanical scroll cue gently on scroll
const scrollCue = document.getElementById('scroll-cue');
if (scrollCue) {
  const updateScrollCue = () => scrollCue.classList.toggle('is-hidden', window.scrollY > 40);
  window.addEventListener('scroll', updateScrollCue, { passive: true });
  updateScrollCue();
}

// Scroll reveal for hairlines & ink SVGs
const reveals = [...document.querySelectorAll('[data-reveal]')];
function revealEl(el) {
  el.classList.add('is-in');
}
if (params.get('static') === '1' || !('IntersectionObserver' in window)) {
  reveals.forEach(revealEl);
} else {
  const pending = new Set(reveals);
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        revealEl(entry.target);
        pending.delete(entry.target);
        io.unobserve(entry.target);
      }
    }
  }, { rootMargin: '250px 0px 250px 0px', threshold: 0.01 });

  for (const el of reveals) {
    if (el.getBoundingClientRect().top <= window.innerHeight + 250) {
      revealEl(el);
      pending.delete(el);
    } else {
      io.observe(el);
    }
  }

  const checkPending = () => {
    if (!pending.size) return;
    for (const el of pending) {
      if (el.getBoundingClientRect().top <= window.innerHeight + 250) {
        revealEl(el);
        pending.delete(el);
        io.unobserve(el);
      }
    }
  };
  window.addEventListener('scroll', checkPending, { passive: true });
}

function setCaption(el, { color, title, latin, note }) {
  const parts = [];
  if (color) {
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = color;
    parts.push(dot);
  }
  const strong = document.createElement('strong');
  strong.textContent = title;
  parts.push(strong);
  if (latin) {
    parts.push(document.createTextNode(' · '));
    const em = document.createElement('span');
    em.className = 'latin';
    em.textContent = latin;
    parts.push(em);
  }
  if (note) {
    parts.push(document.createTextNode(` · ${note}`));
  }
  el.replaceChildren(...parts);
}

// Plate 1: 6-Strata Botanical Engraving
const STRATA_INFO = {
  all: { title: text('spread.strata.allTitle'), note: text('spread.strata.allNote') },
  canopy: { color: 'var(--plant-canopy)', title: text('spread.strata.canopy'), latin: 'Castanea sativa', note: text('spread.strata.canopyNote') },
  sub: { color: 'var(--plant-sub)', title: text('spread.strata.sub'), latin: 'Ficus carica', note: text('spread.strata.subNote') },
  shrub: { color: 'var(--plant-shrub)', title: text('spread.strata.nfixerFull'), latin: 'Elaeagnus umbellata', note: text('spread.strata.nfixerNote') },
  herb: { color: 'var(--plant-herb)', title: text('spread.strata.pollinator'), latin: 'Lavandula angustifolia', note: text('spread.strata.pollinatorNote') },
  ground: { color: 'var(--plant-ground)', title: text('spread.strata.groundFull'), latin: 'Fragaria vesca', note: text('spread.strata.groundNote') },
  root: { color: 'var(--plant-root)', title: text('spread.strata.rootsFull'), latin: 'Mycorrhizae', note: text('spread.strata.rootsNote') },
};

const strataSvg = document.getElementById('strata-svg');
const strataCaption = document.getElementById('strata-caption');
const strataGroups = [...document.querySelectorAll('.stratum-group')];
const strataPills = [...document.querySelectorAll('[data-pick-stratum]')];

function setStratum(key) {
  const info = STRATA_INFO[key];
  if (!info || !strataSvg || !strataCaption) return;
  const isAll = key === 'all';
  strataSvg.classList.toggle('has-active', !isAll);
  for (const g of strataGroups) g.classList.toggle('is-active', !isAll && g.dataset.stratum === key);
  for (const p of strataPills) p.classList.toggle('is-active', p.dataset.pickStratum === key);
  setCaption(strataCaption, info);
}

for (const g of strataGroups) {
  const activate = () => setStratum(g.dataset.stratum);
  g.addEventListener('mouseenter', activate);
  g.addEventListener('focus', activate);
  g.addEventListener('click', activate);
  g.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(); }
  });
}
for (const p of strataPills) {
  p.addEventListener('click', () => setStratum(p.dataset.pickStratum));
}
setStratum('all');

// Plate 2: Top-Down Planting Plan + Layer / Role Filter + Crown Inspection
const TREE_INFO = {
  chestnut: { color: 'var(--plant-canopy)', title: text('spread.map.tree.chestnut'), latin: 'Castanea sativa', note: text('spread.map.tree.chestnutNote') },
  fig: { color: 'var(--plant-sub)', title: text('spread.map.tree.fig'), latin: 'Ficus carica', note: text('spread.map.tree.figNote') },
  olive: { color: 'var(--plant-shrub)', title: text('spread.map.tree.olive'), latin: 'Elaeagnus umbellata', note: text('spread.map.tree.oliveNote') },
  hazel: { color: 'var(--plant-sub)', title: text('spread.map.tree.hazel'), latin: 'Corylus avellana', note: text('spread.map.tree.hazelNote') },
  pollinator: { color: 'var(--plant-herb)', title: text('spread.map.tree.pollinator'), latin: 'Lavandula angustifolia', note: text('spread.map.tree.pollinatorNote') },
  ground: { color: 'var(--plant-ground)', title: text('spread.map.tree.ground'), latin: 'Fragaria vesca', note: text('spread.map.tree.groundNote') },
};

const FILTER_INFO = {
  all: { title: text('spread.map.allTitle'), note: text('spread.map.allNote') },
  canopy: { color: 'var(--plant-canopy)', title: text('spread.strata.canopy'), latin: 'Castanea sativa', note: text('spread.map.canopyNote') },
  'fruit-nut': { color: 'var(--plant-sub)', title: text('spread.map.fruitNut'), note: text('spread.map.fruitNutNote') },
  'n-fixer': { color: 'var(--plant-shrub)', title: text('spread.strata.nfixerFull'), latin: 'Elaeagnus umbellata', note: text('spread.map.nfixerNote') },
  pollinator: { color: 'var(--plant-herb)', title: text('spread.strata.pollinator'), note: text('spread.map.pollinatorNote') },
};

const canopySvg = document.getElementById('canopy-svg');
const mapCaption = document.getElementById('map-caption');
const spacingGuide = document.getElementById('spacing-guide');
const crownGroups = [...document.querySelectorAll('.crown-group')];
const mapFilterBtns = [...document.querySelectorAll('[data-map-filter]')];
let currentFilter = 'all';

function setMapFilter(role) {
  currentFilter = FILTER_INFO[role] ? role : 'all';
  if (!canopySvg || !mapCaption) return;
  canopySvg.classList.toggle('has-filter', currentFilter !== 'all');
  for (const g of crownGroups) {
    const roles = (g.dataset.roles || '').split(/\s+/);
    g.classList.toggle('is-match', currentFilter === 'all' || roles.includes(currentFilter));
    g.classList.remove('is-inspected');
  }
  if (spacingGuide) {
    const bothMatch = currentFilter === 'all' || currentFilter === 'fruit-nut';
    spacingGuide.classList.toggle('is-dimmed', !bothMatch);
  }
  for (const b of mapFilterBtns) b.classList.toggle('is-active', b.dataset.mapFilter === currentFilter);
  setCaption(mapCaption, FILTER_INFO[currentFilter]);
}

for (const b of mapFilterBtns) {
  b.addEventListener('click', () => setMapFilter(b.dataset.mapFilter));
}
for (const g of crownGroups) {
  const inspect = () => {
    const info = TREE_INFO[g.dataset.tree];
    if (!info || !mapCaption) return;
    for (const x of crownGroups) x.classList.toggle('is-inspected', x === g);
    setCaption(mapCaption, info);
  };
  const restore = () => {
    g.classList.remove('is-inspected');
    if (mapCaption) setCaption(mapCaption, FILTER_INFO[currentFilter] || FILTER_INFO.all);
  };
  g.addEventListener('mouseenter', inspect);
  g.addEventListener('focus', inspect);
  g.addEventListener('click', inspect);
  g.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inspect(); }
  });
  g.addEventListener('mouseleave', restore);
  g.addEventListener('blur', restore);
}
const initFilter = params.get('filter');
setMapFilter(initFilter && FILTER_INFO[initFilter] ? initFilter : 'all');
