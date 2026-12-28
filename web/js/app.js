import { t, fmt, getLang, initI18n } from './i18n.js';
import { HeatLayer, STOPS } from './heat.js';
import { createPins } from './pins.js';

const PRIOR_VOTES = 50;      // ratings needed to weigh as much as the file's mean rating
const QUALITY_WEIGHT = 0.5;  // share of popularity from rating; the rest comes from rating count
const LAYERS = [
  { id: 'rating', value: v => v.rating },
  { id: 'ratingCount', value: v => v.rating_count ?? 0 },
  { id: 'popularity', value: v => v.popularity },
];
const $ = id => document.getElementById(id);
let render = () => {};  // re-applies translated texts; replaced once the map exists

/** 5th and 95th percentile of the non-null values. */
function range(values) {
  const sorted = values.filter(v => v != null).sort((a, b) => a - b);
  return [0.05, 0.95].map(p => sorted[Math.round(p * (sorted.length - 1))]);
}
const unit = (v, [lo, hi]) => Math.min(1, Math.max(0, (v - lo) / (hi - lo || 1)));

/** Adds a 0–100 popularity score to every venue; the formula is explained in README. */
function addPopularity(venues) {
  const rated = venues.filter(v => v.rating != null), mean = rated.reduce((s, v) => s + v.rating, 0) / rated.length;
  for (const v of venues) {
    const n = v.rating == null ? 0 : v.rating_count ?? 0;
    v.trusted = (n * (v.rating ?? mean) + PRIOR_VOTES * mean) / (n + PRIOR_VOTES);
    v.volume = Math.log10(1 + n);
  }
  const quality = range(rated.map(v => v.trusted)), volume = range(rated.map(v => v.volume));
  for (const v of venues) {
    v.popularity = 100 * (QUALITY_WEIGHT * unit(v.trusted, quality) + (1 - QUALITY_WEIGHT) * unit(v.volume, volume));
  }
}

/** Popup content as text nodes only: names and categories come from scraped data. */
function popup(v) {
  const div = props => Object.assign(document.createElement('div'), props), el = div({ className: 'venue' });
  const row = (label, value) => el.appendChild(div({ textContent: `${label}: ${value}` }));
  el.appendChild(div({ className: 'name', textContent: v.name }));
  row(t('rating'), v.rating == null ? '—' : fmt(v.rating));
  row(t('ratingCount'), v.rating_count == null ? '—' : fmt(v.rating_count));
  row(t('categories'), v.categories.join(', '));
  if (v.awards.length) row(t('awards'), v.awards.join(', '));
  return el;
}

async function main() {
  const config = await (await fetch('config.json')).json(), response = await fetch('venues.jsonl');
  if (!response.ok) throw new Error(`venues.jsonl: ${response.status}`);
  const venues = (await response.text()).split('\n').filter(line => line.trim()).map(line => JSON.parse(line));
  if (!venues.length) throw new Error('venues.jsonl is empty');
  for (const v of venues) v.latlng = L.latLng(v.coordinates[1], v.coordinates[0]);
  addPopularity(venues);

  const map = L.map('map');
  const attribution = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, '
    + '&copy; <a href="https://carto.com/attributions/">CARTO</a>';
  const key = (await (await fetch('carto.key')).text()).trim();
  const tiles = (style, options) => L.tileLayer(
    `https://basemaps.cartocdn.com/rastertiles/${style}/{z}/{x}/{y}{r}.png?key=${key}`,
    { maxNativeZoom: 18, maxZoom: 19, ...options }).addTo(map);
  map.createPane('labels').style.cssText = 'z-index: 450; pointer-events: none';  // above the heat, below the pins
  tiles('light_nolabels', { attribution });
  tiles('light_only_labels', { pane: 'labels' });
  map.fitBounds(L.latLngBounds(venues.map(v => v.latlng)), { padding: [16, 16] });

  const heat = new HeatLayer(), pins = createPins(map, venues, popup), layerSelect = $('layer');
  for (const id of [...LAYERS.map(layer => layer.id), 'none']) layerSelect.add(new Option('', id));
  $('bar').style.background = `linear-gradient(to right, ${STOPS})`;

  const showLayer = () => {
    const layer = LAYERS.find(l => l.id === layerSelect.value);
    $('legend').hidden = !layer;
    if (!layer) return heat.remove();
    const points = venues.map(v => [v.latlng, layer.value(v)]).filter(p => p[1] != null);
    const [lo, hi] = range(points.map(p => p[1]));
    heat.setData(points, lo, hi).addTo(map);
    $('lo').textContent = fmt(lo);
    $('hi').textContent = fmt(hi);
  };
  const showPins = () => $('pins').checked ? pins.addTo(map) : pins.remove();
  render = () => {
    document.title = $('title').textContent = `${t('title')} (${config.market[getLang()] ?? config.market.en})`;
    for (const option of layerSelect.options) option.textContent = t(option.value);
    map.closePopup();
    showLayer();
  };

  layerSelect.addEventListener('change', showLayer);
  $('pins').addEventListener('change', showPins);
  showPins();
  render();
}

await initI18n($('lang'), () => render());
try { await main(); } catch (error) { console.error(error); $('error').hidden = false; }
