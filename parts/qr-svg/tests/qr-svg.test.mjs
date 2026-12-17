import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { qrSvg, hexColor, contrastOnWhite, eccFloor, qrPng, QR_MAX_CHARS } from '../src/qr-svg.js';
import { buildPart, parts } from '../../../scripts/build.mjs';

const size = (svg) => Number(/viewBox="0 0 (\d+)/.exec(svg)[1]);
const dark = (svg) => [...svg.matchAll(/M(\d+) (\d+)h(\d+)/g)].map((m) => m.slice(1).map(Number));
const sha = (s) => createHash('sha256').update(s).digest('hex');

test('without a logo, the same SVG as gohs.cc drew on 2026-12-16 (colour now lower case)', () => {
  assert.equal(sha(qrSvg('https://example.com/hello')), '146ef64c29114cfa93e932a9af13f8b3b9f2ee33e2b657d8cc29706b94d25038');
  assert.equal(sha(qrSvg('GOHS.CC/AB12CD')), 'a5743f75ea8927622640f16e3076027ab08bcb73e64def4feb2c78ec2471f97c');
  assert.equal(sha(qrSvg('héllo wörld ✓', { color: '213469' })), 'aef11f5d472ba73406c85de178f92cce87bd13607c9942c74fb068dada6bf9c0');
});

test('with a logo, at least version 3 (29 modules), so the hole leaves error correction to spare', () => {
  assert.equal(size(qrSvg('GOHS.CC/AB12CD')), 21 + 8);
  for (const t of ['GOHS.CC/AB12CD', 'a', 'a'.repeat(20)]) assert.match(qrSvg(t, { logo: true }), /viewBox="0 0 37 37"[\s\S]*id="qr-logo" x="16" y="16" width="5"/); // hole round(29 * 0.22) | 1 = 7
  assert.equal(size(qrSvg('a'.repeat(33), { logo: true })), 33 + 8); // past version 3, sized as before
});

test('leaves a 4-module quiet zone on every side', () => {
  const svg = qrSvg('https://example.com/hello'), w = size(svg);
  for (const [x, y, len] of dark(svg)) assert.ok(x >= 4 && y >= 4 && x + len <= w - 4 && y < w - 4, `${x} ${y} ${len}`);
});

test('uses alphanumeric mode for upper-case short links: a smaller code', () => {
  assert.ok(size(qrSvg('GOHS.CC/AB12CD')) < size(qrSvg('https://gohs.cc/ab12cd')));
});

test('cuts a centred logo hole of whole modules, with no module in it', () => {
  const svg = qrSvg('https://example.com/some-link', { logo: true }), w = size(svg);
  const [, x, y, s] = /id="qr-logo" x="(\d+)" y="(\d+)" width="(\d+)"/.exec(svg).map(Number);
  assert.equal(x - 1 + (s + 2) / 2, w / 2); // hole (logo plus 1-module border) centred exactly
  for (const [mx, my, len] of dark(svg)) assert.ok(!(my >= y - 1 && my <= y + s && mx < x + s + 1 && mx + len > x - 1), `${mx} ${my}`);
});

test('no hole from version 7, where an alignment pattern sits at the centre', () => {
  const v6 = qrSvg('a'.repeat(74), { logo: true }), v7 = qrSvg('a'.repeat(75), { logo: true });
  assert.equal(size(v6), 41 + 8);
  assert.match(v6, /id="qr-logo" x="21" y="21" width="7" height="7"/); // hole round(41 * 0.22) | 1 = 9, image 9 - 2
  assert.equal(size(v7), 45 + 8);
  assert.ok(!v7.includes('qr-logo'));
});

test('throws on empty, over-long or non-text input, and on a bad colour, never echoing it', () => {
  for (const t of ['', 'x'.repeat(QR_MAX_CHARS + 1), undefined, 42]) assert.throws(() => qrSvg(t), RangeError);
  assert.throws(() => qrSvg('é'.repeat(QR_MAX_CHARS)), RangeError); // within the limit, too long for a QR code
  for (const color of ['red', '"/><script>', '#12345', '1234567', null]) assert.throws(() => qrSvg('a', { color }), (e) => e instanceof TypeError && !e.message.includes(String(color)));
});

test('the colour is used, with or without "#", in either case', () => {
  for (const color of ['213469', '#213469', '#21346A']) assert.match(qrSvg('a', { color }), new RegExp(`fill="${hexColor(color)}"`));
  assert.match(qrSvg('a'), /fill="#44546a"/);
});

test('ecc picks the error-correction level; left out it is Q, as before', () => {
  const t = 'https://example.com/hello';
  assert.equal(qrSvg(t, { ecc: 'Q' }), qrSvg(t));
  assert.deepEqual(['L', 'M', 'Q', 'H'].map((ecc) => size(qrSvg(t, { ecc }))), [25 + 8, 25 + 8, 29 + 8, 33 + 8]);
  for (const ecc of ['q', 'X', '', null, 3]) assert.throws(() => qrSvg(t, { ecc }), TypeError);
  assert.equal(size(qrSvg('GOHS.CC/AB12CD', { ecc: 'L', logo: true })), 29 + 8); // below the floor is drawn, still version 3 at least
});

// Which codewords the logo hole covers, per Reed-Solomon block (QR spec: placement, interleaving, block table).
const BLOCKS = { 3: { L: [[1, 70, 55]], M: [[1, 70, 44]], Q: [[2, 35, 17]], H: [[2, 35, 13]] },
  4: { L: [[1, 100, 80]], M: [[2, 50, 32]], Q: [[2, 50, 24]], H: [[4, 25, 9]] },
  5: { L: [[1, 134, 108]], M: [[2, 67, 43]], Q: [[2, 33, 15], [2, 34, 16]], H: [[2, 33, 11], [2, 34, 12]] },
  6: { L: [[2, 86, 68]], M: [[4, 43, 27]], Q: [[4, 43, 19]], H: [[4, 43, 15]] } };
function holeUse(v, level) { // the worst block's share of what it can correct, if every covered codeword reads wrong
  const n = 17 + 4 * v, a = n - 7, fixed = (r, c) => (r < 9 && c < 9) || (r < 9 && c >= n - 8) || (r >= n - 8 && c < 9) || r === 6 || c === 6 || (Math.abs(r - a) <= 2 && Math.abs(c - a) <= 2);
  const order = [];
  for (let c = n - 1, up = true; c > 0; c -= 2, up = !up) { if (c === 6) c = 5; for (let i = 0; i < n; i++) { const r = up ? n - 1 - i : i; for (const x of [c, c - 1]) if (!fixed(r, x)) order.push([r, x]); } }
  const blocks = BLOCKS[v][level].flatMap(([k, total, data]) => Array(k).fill({ total, data })), seq = [];
  for (let i = 0; i < Math.max(...blocks.map((b) => b.data)); i++) blocks.forEach((b, j) => i < b.data && seq.push(j));
  for (let i = 0; i < blocks[0].total - blocks[0].data; i++) blocks.forEach((_, j) => seq.push(j));
  const m = Math.round(n * 0.22) | 1, lo = (n - m) / 2, hit = blocks.map(() => new Set());
  order.forEach(([r, c], bit) => { if (bit >> 3 < seq.length && r >= lo && r < lo + m && c >= lo && c < lo + m) hit[seq[bit >> 3]].add(bit >> 3); });
  return Math.max(...hit.map((h, j) => h.size / Math.floor((blocks[j].total - blocks[j].data) / 2)));
}

test('eccFloor: M without a logo; H with one, so the hole leaves at least 45% of the budget for smudges', () => {
  assert.equal(eccFloor(), 'M');
  assert.equal(eccFloor({ logo: false }), 'M');
  assert.equal(eccFloor({ logo: true }), 'H'); // the owner's call: safety first; shorter text gives fewer dots
  assert.equal(Math.round(holeUse(3, 'Q') * 100), 67); // matches the blind review's own count
  assert.deepEqual([3, 4, 5, 6].map((v) => Math.round(holeUse(v, 'H') * 100)), [55, 50, 36, 36]);
  assert.ok(holeUse(3, 'M') > 0.9, 'M at version 3 would leave almost nothing');
});

test('qrPng is for browsers: outside one it says so', async () => {
  await assert.rejects(qrPng(qrSvg('a'), 1024), /browser/);
});

test('hexColor: 6 hex digits with or without "#", else null', () => {
  assert.equal(hexColor('213469'), '#213469');
  assert.equal(hexColor('#ABCDEF'), '#abcdef');
  for (const v of ['', '#', 'abc', '#abc', 'abcdeg', '##abcdef', ' abcdef', 'abcdef\n', 'abcdef0', 0xabcdef, null, undefined, {}]) assert.equal(hexColor(v), null, String(v));
});

test('contrastOnWhite: WCAG ratio, null for a bad colour', () => {
  assert.equal(contrastOnWhite('#000000').toFixed(2), '21.00');
  assert.equal(contrastOnWhite('ffffff'), 1);
  assert.equal(contrastOnWhite('#767676').toFixed(2), '4.54');
  assert.ok(contrastOnWhite('44546A') > 3 && contrastOnWhite('#ffd700') < 3);
  assert.equal(contrastOnWhite('nope'), null);
});

test('the built file stands alone, keeps the library notice and draws the same SVG', async () => {
  const data = (await buildPart(parts().find((p) => p.name === 'qr-svg'))).toString();
  assert.ok(!/\bimport\b[^(]/.test(data.replace(/\/\*[\s\S]*?\*\//g, '')), 'no imports left');
  assert.match(data, /Copyright \(c\) 2009 Kazuhiko Arase[\s\S]*Permission is hereby granted/);
  globalThis.define = Object.assign(() => {}, { amd: true }); // a page with an AMD loader, such as RequireJS
  const built = await import(`data:text/javascript;base64,${Buffer.from(data).toString('base64')}`);
  delete globalThis.define;
  assert.equal(built.qrSvg('GOHS.CC/AB12CD', { logo: true }), qrSvg('GOHS.CC/AB12CD', { logo: true }));
});

test('the types name every export, and only those', async () => {
  const dts = (await import('node:fs')).readFileSync(new URL('../src/qr-svg.d.ts', import.meta.url), 'utf8');
  const named = [...dts.matchAll(/^export (?:function|const) (\w+)/gm)].map((m) => m[1]).sort();
  assert.deepEqual(named, Object.keys(await import('../src/qr-svg.js')).sort());
});
