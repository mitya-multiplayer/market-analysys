// Canvas heat layer: color = weighted mean value around a cell, opacity = venue density there.
const CELL = 4;          // px per grid cell
const RADIUS = 40;       // px reach of one venue
const DENSE = 6;         // venues' worth of weight that counts as "a lot"
const EDGE = 0.25;       // weight below which a blob fades out
const ALPHA_MIN = 0.5, ALPHA_MAX = 0.85;
export const STOPS = ['#3b1c8c', '#b5367a', '#f08a2c', '#f7e03c'];  // low → high, shared with the legend

const R = RADIUS / CELL, SIDE = 2 * R + 1, KERNEL = new Float32Array(SIDE * SIDE);
for (let y = -R; y <= R; y++) {
  for (let x = -R; x <= R; x++) KERNEL[(y + R) * SIDE + x + R] = Math.exp(-4.5 * (x * x + y * y) / (R * R));
}

/** 256 RGBA colors along STOPS. */
function palette() {
  const ctx = Object.assign(document.createElement('canvas'), { width: 256, height: 1 }).getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 256, 0);
  STOPS.forEach((color, i) => gradient.addColorStop(i / (STOPS.length - 1), color));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 1);
  return ctx.getImageData(0, 0, 256, 1).data;
}
const PALETTE = palette();

export const HeatLayer = L.Layer.extend({
  /** points: [[latlng, value], ...]; lo and hi are the values drawn as the first and last color. */
  setData(points, lo, hi) {
    Object.assign(this, { _points: points, _lo: lo, _hi: hi });
    if (this._map) this._draw();
    return this;
  },

  onAdd(map) {
    this._canvas = L.DomUtil.create('canvas', 'leaflet-zoom-hide', map.getPanes().overlayPane);
    map.on('moveend', this._draw, this);
    this._draw();
  },

  onRemove(map) {
    this._canvas.remove();
    map.off('moveend', this._draw, this);
  },

  _draw() {
    const map = this._map, size = map.getSize(), w = Math.ceil(size.x / CELL), h = Math.ceil(size.y / CELL);
    const canvas = this._canvas, density = new Float32Array(w * h), sum = new Float32Array(w * h);
    Object.assign(canvas, { width: w, height: h });
    Object.assign(canvas.style, { width: `${w * CELL}px`, height: `${h * CELL}px` });
    L.DomUtil.setPosition(canvas, map.containerPointToLayerPoint([0, 0]));

    for (const [latlng, value] of this._points) {
      const p = map.latLngToContainerPoint(latlng), cx = Math.round(p.x / CELL), cy = Math.round(p.y / CELL);
      if (cx < -R || cy < -R || cx >= w + R || cy >= h + R) continue;
      for (let y = Math.max(0, cy - R); y <= Math.min(h - 1, cy + R); y++) {
        for (let x = Math.max(0, cx - R); x <= Math.min(w - 1, cx + R); x++) {
          const weight = KERNEL[(y - cy + R) * SIDE + x - cx + R];
          density[y * w + x] += weight;
          sum[y * w + x] += weight * value;
        }
      }
    }

    const ctx = canvas.getContext('2d'), image = ctx.createImageData(w, h), px = image.data;
    const span = this._hi - this._lo || 1;
    for (let i = 0; i < density.length; i++) {
      const n = density[i];
      if (!n) continue;
      const t = Math.min(1, Math.max(0, (sum[i] / n - this._lo) / span)), c = Math.round(t * 255) * 4;
      const alpha = n < EDGE ? ALPHA_MIN * n / EDGE
        : ALPHA_MIN + (ALPHA_MAX - ALPHA_MIN) * Math.min(1, (n - EDGE) / (DENSE - EDGE));
      px.set([PALETTE[c], PALETTE[c + 1], PALETTE[c + 2], alpha * 255], i * 4);
    }
    ctx.putImageData(image, 0, 0);
  },
});
