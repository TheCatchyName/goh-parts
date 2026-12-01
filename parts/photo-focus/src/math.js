// The sums, with no DOM. A state is {x, y, zoom}; a size is {W, H, nw, nh}: the frame, and the photo's own pixels.
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** next over prev, each number kept only if it is finite, then held in range. */
export function merge(prev, next, max) {
  const n = (k, lo, hi) => clamp(Number.isFinite(next?.[k]) ? next[k] : prev[k], lo, hi);
  return { x: n('x', 0, 1), y: n('y', 0, 1), zoom: n('zoom', 1, max) };
}

/** Where the photo sits in the frame, in CSS pixels, or null before both have a size. */
export function box({ x, y, zoom }, { W, H, nw, nh }) {
  if (!(W > 0 && H > 0 && nw > 0 && nh > 0)) return null;
  const scale = Math.max(W / nw, H / nh) * zoom, width = nw * scale, height = nh * scale;
  return { left: (W - width) * x, top: (H - height) * y, width, height, scale };
}

/** The state that puts the photo at left, top. An axis with no room to move keeps its stored number. */
export function place(state, size, left, top) {
  const b = box(state, size);
  const at = (pos, room, was) => (room > -0.5 ? was : clamp(pos / room, 0, 1));
  return { ...state, x: at(left, size.W - b.width, state.x), y: at(top, size.H - b.height, state.y) };
}

export function move(state, size, dx, dy) {
  const b = box(state, size);
  return place(state, size, b.left + dx, b.top + dy);
}

/** Zoom by a factor, keeping the photo still under the point px, py of the frame. */
export function zoomAt(state, size, factor, px, py, max) {
  const b = box(state, size), zoom = clamp(state.zoom * factor, 1, max), k = zoom / state.zoom;
  return place({ ...state, zoom }, size, px - (px - b.left) * k, py - (py - b.top) * k);
}

/** The visible part of the photo, in its own pixels. */
export function crop(state, size) {
  const b = box(state, size);
  return b && { x: -b.left / b.scale || 0, y: -b.top / b.scale || 0, width: size.W / b.scale, height: size.H / b.scale };
}
