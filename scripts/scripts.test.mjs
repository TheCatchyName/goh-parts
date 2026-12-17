import test from 'node:test';
import { spawnSync } from 'node:child_process';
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
    assert.match(js, /^\/\*! goh-parts [a-z-]+ \d+\.\d+\.\d+(-rc\.\d+)?\nMIT License/);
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
  release({ name: 'p', version: '1.0.0' }, Buffer.from('one'), dir);
  release({ name: 'p', version: '1.1.0' }, Buffer.from('two'), dir);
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
  fs.writeFileSync(path.join(site, 'goh-parts.lock.json'), '{}');
  assert.equal(check(site).length, 1, 'an empty lock is not a pass');
  const tampered = path.join(dir, 'p-1.0.0.js');
  fs.writeFileSync(tampered, 'oops');
  assert.throws(() => sync('p@1.0.0', 'js', site, lib), /does not match its release/);
  const bad = [['p', 'js', /^use:/], ['p@1.1.0', undefined, /^use:/], ['../p@1.0.0', 'js', /^use:/], ['p@9.9.9', 'js', /no release/], ['p@1.1.0', '../out', /inside the site/]];
  for (const [spec, folder, why] of bad) assert.throws(() => sync(spec, folder, site, lib), { message: why });
});
test('types are released beside the file, frozen too, and sync copies them', (t) => {
  const lib = temp(t), site = temp(t), dir = path.join(lib, 'parts/p/releases');
  fs.mkdirSync(dir, { recursive: true });
  release({ name: 'p', version: '1.0.0' }, Buffer.from('a'), dir, 'export const a: 1;');
  release({ name: 'p', version: '1.0.0' }, Buffer.from('a'), dir, 'export const a: 1;');
  assert.throws(() => release({ name: 'p', version: '1.0.0' }, Buffer.from('a'), dir, 'export const a: 2;'), /already released/);
  fs.rmSync(path.join(dir, 'p-1.0.0.d.ts'));
  assert.throws(() => release({ name: 'p', version: '1.0.0' }, Buffer.from('a'), dir, 'export const a: 2;'), /already released/, 'deleted types stay frozen');
  release({ name: 'p', version: '1.0.0' }, Buffer.from('a'), dir, 'export const a: 1;');
  sync('p@1.0.0', 'js', site, lib);
  assert.equal(fs.readFileSync(path.join(site, 'js/p-1.0.0.d.ts'), 'utf8'), 'export const a: 1;');
  assert.deepEqual(check(site), []);
});
test('a deleted release cannot be rebuilt with different bytes', (t) => {
  const part = { name: 'p', version: '1.0.0' }, dir = temp(t);
  fs.rmSync(release(part, Buffer.from('a'), dir));
  assert.throws(() => release(part, Buffer.from('b'), dir), /already released/);
  release(part, Buffer.from('a'), dir);
});
test('--check fails even when the library is reached through a link', (t) => {
  const site = temp(t), link = path.join(temp(t), 'lib');
  fs.symlinkSync(path.resolve(import.meta.dirname, '..'), link, 'junction');
  assert.equal(spawnSync(process.execPath, [path.join(link, 'scripts/sync.mjs'), '--check'], { cwd: site }).status, 1);
});
