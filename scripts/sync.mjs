// Run from the site:
//   node <goh-parts>/scripts/sync.mjs photo-focus@1.0.0 path/in/site   copy that release and pin it
//   node <goh-parts>/scripts/sync.mjs --check                          fail if a pinned copy was changed or is missing
// The pin is goh-parts.lock.json in the folder you run it from: commit it with the copied file.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const LOCK = 'goh-parts.lock.json';
const sha256 = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const read = (site) => { const f = path.join(site, LOCK); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {}; };

/** A list of what is wrong with a site's copies; empty means all good. */
export function check(site) {
  if (!fs.existsSync(path.join(site, LOCK))) return [`no ${LOCK} in ${site}`];
  const pins = Object.entries(read(site));
  if (!pins.length) return [`${LOCK} pins nothing`];
  return pins.flatMap(([name, p]) => {
    const file = path.join(site, p.file);
    if (!fs.existsSync(file)) return [`${name}: ${p.file} is missing`];
    return sha256(file) === p.sha256 ? [] : [`${name}: ${p.file} was changed`];
  });
}

export function sync(spec, folder, site, library = path.resolve(import.meta.dirname, '..')) {
  const [, name, version] = /^([a-z][a-z0-9-]*)@(\d+\.\d+\.\d+)$/.exec(spec ?? '') ?? [];
  if (!name || !folder) throw new Error('use: sync.mjs <part>@<version> <folder in the site>');
  const from = path.join(library, 'parts', name, 'releases', `${name}-${version}.js`);
  if (!fs.existsSync(from)) throw new Error(`${name} ${version} has no release`);
  const sums = JSON.parse(fs.readFileSync(path.join(path.dirname(from), 'checksums.json'), 'utf8'));
  if (sums[version] !== sha256(from)) throw new Error(`${name} ${version} does not match its release`);
  const to = path.resolve(site, folder, path.basename(from)), inside = path.relative(site, to);
  if (inside.startsWith('..') || path.isAbsolute(inside)) throw new Error('the folder must be inside the site');
  const pins = read(site), old = pins[name], sum = sha256(from);
  if (old && fs.existsSync(path.join(site, old.file)) && sha256(path.join(site, old.file)) !== old.sha256) throw new Error(`${old.file} was changed in the site. Sort that out first.`);
  if (fs.existsSync(to) && sha256(to) !== sum) throw new Error(`${inside} is already there and is not this release`);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
  const dts = from.replace(/\.js$/, '.d.ts'); // types: copied beside it, not pinned, as they never run
  if (fs.existsSync(dts)) fs.copyFileSync(dts, to.replace(/\.js$/, '.d.ts'));
  pins[name] = { version, file: inside.replaceAll('\\', '/'), sha256: sum };
  fs.writeFileSync(path.join(site, LOCK), `${JSON.stringify(pins, null, 2)}\n`);
  return pins[name];
}

// Real paths, so a linked library still runs (and --check can't pass by doing nothing).
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  try {
    const site = process.cwd();
    if (process.argv[2] === '--check') {
      const bad = check(site);
      console.log(bad.length ? bad.join('\n') : 'goh-parts copies match their pins');
      process.exitCode = bad.length ? 1 : 0;
    } else {
      const pin = sync(process.argv[2], process.argv[3], site);
      console.log(`${pin.file} pinned. Mark it -text in .gitattributes so line endings never change it.`);
    }
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
