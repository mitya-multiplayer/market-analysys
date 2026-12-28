// Venue pins, thinned to at most one per grid cell so they fit the view; zooming in reveals more.
const CELL = 80;  // px between pins

const text = string => Object.assign(document.createElement('span'), { textContent: string });

/** Returns a layer group of pins kept in sync with the map view. popup(venue) builds the popup element. */
export function createPins(map, venues, popup) {
  const group = L.layerGroup(), shown = new Map();
  const ranked = [...venues].sort((a, b) => (b.rating_count ?? -1) - (a.rating_count ?? -1));

  function update() {
    const bounds = map.getBounds(), zoom = map.getZoom(), taken = new Set(), keep = new Set();
    for (const v of ranked) {
      if (!bounds.contains(v.latlng)) continue;
      // The grid is in world pixels, so panning never reshuffles pins and each cell splits in four per zoom step.
      const p = map.project(v.latlng, zoom), cell = `${Math.floor(p.x / CELL)}:${Math.floor(p.y / CELL)}`;
      if (taken.has(cell)) continue;
      taken.add(cell);
      keep.add(v);
      if (!shown.has(v)) {
        const marker = L.marker(v.latlng).bindTooltip(text(v.name)).bindPopup(() => popup(v), { maxWidth: 240 });
        shown.set(v, marker.addTo(group));
      }
    }
    for (const [v, marker] of shown) if (!keep.has(v)) { group.removeLayer(marker); shown.delete(v); }
  }

  map.on('moveend', update);
  update();
  return group;
}
