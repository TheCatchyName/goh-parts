import test from 'node:test';
import assert from 'node:assert/strict';
import { box, crop, merge, move, place, zoomAt } from '../src/math.js';

const wide = { W: 300, H: 300, nw: 1200, nh: 800 }, mid = { x: 0.5, y: 0.5, zoom: 1 };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

test('merge keeps good numbers, holds the range and ignores junk', () => {
  assert.deepEqual(merge(mid, { x: -1, y: 2, zoom: 9 }, 4), { x: 0, y: 1, zoom: 4 });
  assert.deepEqual(merge(mid, { x: NaN, y: '0.2', zoom: undefined }, 4), mid);
  assert.deepEqual(merge(mid, null, 4), mid);
  assert.equal(merge({ ...mid, zoom: 4 }, {}, 2).zoom, 2);
});
test('box covers the frame and lines up with object-position', () => {
  const b = box({ x: 0.25, y: 0.5, zoom: 1 }, wide);
  assert.deepEqual([b.width, b.height, b.left, b.top + 0], [450, 300, -37.5, 0]);
  assert.equal(box(mid, { ...wide, nw: 0 }), null);
  assert.equal(box(mid, { ...wide, H: 0 }), null);
});
test('move follows the finger, stops at the edge and keeps an axis with no room', () => {
  near(box(move(mid, wide, 30, 0), wide).left, -45);
  assert.equal(move(mid, wide, 9999, 0).x, 0);
  assert.equal(move(mid, wide, -9999, 0).x, 1);
  assert.equal(move({ ...mid, y: 0.3 }, wide, 10, 50).y, 0.3);
});
test('zoomAt holds the point still, and at the limits changes nothing', () => {
  const s = zoomAt(mid, wide, 2, 100, 120, 4), a = box(mid, wide), b = box(s, wide);
  near((100 - a.left) / a.width, (100 - b.left) / b.width);
  near((120 - a.top) / a.height, (120 - b.top) / b.height);
  const top = zoomAt({ ...mid, zoom: 4 }, wide, 2, 10, 10, 4);
  assert.equal(top.zoom, 4);
  near(top.x, 0.5);
  assert.equal(zoomAt(mid, wide, 0.1, 10, 10, 4).zoom, 1);
});
test('crop is the visible part in photo pixels and never leaves the photo', () => {
  assert.deepEqual(crop(mid, wide), { x: 200, y: 0, width: 800, height: 800 });
  for (const s of [{ x: 0, y: 0, zoom: 1 }, { x: 1, y: 1, zoom: 4 }, { x: 0.3, y: 0.9, zoom: 2.2 }]) {
    const c = crop(s, wide);
    assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.width <= 1200 + 1e-9 && c.y + c.height <= 800 + 1e-9);
  }
  assert.equal(crop(mid, { ...wide, W: 0 }), null);
});
test('place then box is a round trip', () => {
  const s = place({ ...mid, zoom: 2 }, wide, -120, -70), b = box(s, wide);
  near(b.left, -120);
  near(b.top, -70);
});
