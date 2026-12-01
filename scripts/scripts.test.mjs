import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildPart, parts, release } from './build.mjs';
import { check, sync } from './sync.mjs';

const temp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'goh-parts-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };

test('each build is one file with its licence and no imports', async () => {
  for (const part of parts()) {
    const js = (await buildPart(part)).toString();
    assert.match(js, /^\/\*! goh-parts [a-z-]+ \d+\.\d+\.\d+\nMIT License/);
    assert.doesNotMatch(js.replace(/\/\*[\s\S]*?\*\//g, ''), /\bimport\b/);
  }
});
test('a released version cannot change', (t) => {
  const part = { name: 'p', version: '1.0.0' }, dir = temp(t);
  release(part, Buffer.from('a'), dir);
  release(part, Buffer.from('a'), dir);
  assert.throws(() => release(part, Buffer.from('b'), dir), /already released/);
  assert.equal(fs.readFileSync(path.join(dir, 'p-1.0.0.js'), 'utf8'), 'a');
});
test('sync pins a copy, check notices a change, and nothing edited is overwritten', (t) => {
  const lib = temp(t), site = temp(t), dir = path.join(lib, 'parts/p/releases');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'p-1.0.0.js'), 'one');
  fs.writeFileSync(path.join(dir, 'p-1.1.0.js'), 'two');
  assert.equal(check(site).length, 1);
  assert.equal(sync('p@1.0.0', 'js', site, lib).file, 'js/p-1.0.0.js');
  assert.deepEqual(check(site), []);
  fs.appendFileSync(path.join(site, 'js/p-1.0.0.js'), '!');
  assert.deepEqual(check(site), ['p: js/p-1.0.0.js was changed']);
  assert.throws(() => sync('p@1.1.0', 'js', site, lib), /was changed/);
  fs.rmSync(path.join(site, 'js/p-1.0.0.js'));
  assert.match(check(site)[0], /missing/);
  sync('p@1.1.0', 'js', site, lib);
  assert.deepEqual(check(site), []);
  for (const bad of [['p', 'js'], ['p@9.9.9', 'js'], ['../p@1.0.0', 'js'], ['p@1.0.0', '../out'], ['p@1.0.0']]) assert.throws(() => sync(...bad, ...(bad.length < 2 ? [undefined] : []), site, lib));
});
